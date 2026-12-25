import calendar
import uuid
from datetime import date, datetime, time
from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.storage import default_storage
from django.db import IntegrityError, transaction
from django.db.models import Count, Max, Q, Sum
from django.db.models.deletion import ProtectedError
from django.db.models.functions import TruncMonth
from django.utils import timezone
from PIL import Image
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsAdministrator
from accounts.throttles import WriteScopedRateThrottle
from bookings.models import Booking, Payment
from bookings.services import confirm_booking
from dashboard.audit import record_admin_action
from dashboard.models import AdminActionLog
from dashboard.serializers import (
    AdminBookingActionSerializer,
    AdminBookingFilterSerializer,
    AdminBookingSerializer,
    AdminCategoryFilterSerializer,
    AdminCategorySerializer,
    AdminCustomerSerializer,
    AdminCustomerStatusSerializer,
    AdminImageUploadSerializer,
    AdminServiceSerializer,
    AdminUserFilterSerializer,
)
from services_app.models import Category, Service, ServiceImage
from services_app.serializers import ServiceImageSerializer


class AdminPagination(LimitOffsetPagination):
    default_limit = 25
    max_limit = 100


class AdminAPIView(APIView):
    permission_classes = [IsAuthenticated, IsAdministrator]
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = 'admin_sensitive_write'


class AdminListAPIView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]
    pagination_class = AdminPagination
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = 'admin_sensitive_write'


class AdminDashboardOverviewView(AdminAPIView):
    def get(self, request):
        booking_counts = {
            row['status']: row['count']
            for row in Booking.objects.values('status').annotate(count=Count('id'))
        }
        category_counts = {
            row['booking_category']: row['count']
            for row in Booking.objects.values('booking_category').annotate(count=Count('id'))
        }
        monthly_bookings = _monthly_booking_counts()
        revenue = list(
            Payment.objects
            .filter(status=Payment.Status.SUCCEEDED)
            .values('currency')
            .annotate(total=Sum('amount'))
            .order_by('currency')
        )
        recent_bookings = (
            Booking.objects
            .select_related('customer', 'service__category', 'barber_offering', 'barber_staff', 'hotel_room_type')
            .order_by('-created_at')[:6]
        )
        recent_actions = AdminActionLog.objects.select_related('actor').all()[:6]
        return Response({
            'total_users': User.objects.filter(role=User.Role.CUSTOMER).count(),
            'total_services': Service.objects.count(),
            'bookings_by_category': {
                'barber_shop': category_counts.get(Category.Code.BARBER_SHOP, 0),
                'hotel': category_counts.get(Category.Code.HOTEL, 0),
                'function_hall': category_counts.get(Category.Code.FUNCTION_HALL, 0),
            },
            'bookings_by_status': {
                'pending': booking_counts.get(Booking.Status.PENDING, 0),
                'confirmed': booking_counts.get(Booking.Status.CONFIRMED, 0),
                'cancelled': booking_counts.get(Booking.Status.CANCELLED, 0),
                'rejected': booking_counts.get(Booking.Status.REJECTED, 0),
                'completed': booking_counts.get(Booking.Status.COMPLETED, 0),
            },
            'revenue_by_currency': [
                {'currency': item['currency'], 'total': f"{item['total']:.2f}"}
                for item in revenue
            ],
            'monthly_bookings': monthly_bookings,
            'recent_bookings': AdminBookingSerializer(recent_bookings, many=True).data,
            'recent_actions': [
                {
                    'id': action.pk,
                    'action': action.action,
                    'target_type': action.target_type,
                    'target_id': action.target_id,
                    'details': action.details,
                    'actor': action.actor.full_name if action.actor else 'Former administrator',
                    'created_at': action.created_at,
                }
                for action in recent_actions
            ],
        })


class AdminCategoryListCreateView(AdminListAPIView):
    serializer_class = AdminCategorySerializer

    def get_queryset(self):
        return Category.objects.annotate(service_count=Count('services')).order_by('name')

    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                category = serializer.save()
                record_admin_action(
                    request,
                    action='category.created',
                    target_type='category',
                    target_id=category.pk,
                    details={'name': category.name, 'code': category.code},
                )
        except IntegrityError as exc:
            raise ValidationError({'code': 'This category is already configured.'}) from exc
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AdminCategoryDetailView(AdminAPIView):
    def patch(self, request, pk):
        category = generics.get_object_or_404(Category.objects.all(), pk=pk)
        serializer = AdminCategorySerializer(category, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            category = serializer.save()
            record_admin_action(
                request,
                action='category.updated',
                target_type='category',
                target_id=category.pk,
                details={'name': category.name, 'code': category.code},
            )
        return Response(serializer.data)

    def delete(self, request, pk):
        with transaction.atomic():
            category = generics.get_object_or_404(
                Category.objects.select_for_update(),
                pk=pk,
            )
            details = {'name': category.name, 'code': category.code}
            try:
                record_admin_action(
                    request,
                    action='category.deleted',
                    target_type='category',
                    target_id=category.pk,
                    details=details,
                )
                category.delete()
            except ProtectedError as exc:
                raise ValidationError({
                    'category': 'Categories with existing services cannot be deleted.',
                }) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminServiceListCreateView(AdminListAPIView):
    serializer_class = AdminServiceSerializer

    def get_queryset(self):
        serializer = AdminCategoryFilterSerializer(data=self.request.query_params)
        serializer.is_valid(raise_exception=True)
        filters = serializer.validated_data
        queryset = (
            Service.objects
            .select_related('category')
            .prefetch_related(
                'images',
                'barber_details__offerings',
                'barber_details__staff',
                'hotel_details__room_types',
                'function_hall_details',
            )
        )
        if 'category' in filters:
            queryset = queryset.filter(category__code=filters['category'])
        if 'availability_status' in filters:
            queryset = queryset.filter(availability_status=filters['availability_status'])
        if filters.get('search'):
            queryset = queryset.filter(
                Q(business_name__icontains=filters['search'])
                | Q(city__icontains=filters['search'])
                | Q(address__icontains=filters['search'])
            )
        return queryset.order_by('business_name')

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            service = serializer.save()
            record_admin_action(
                request,
                action='service.created',
                target_type='service',
                target_id=service.pk,
                details={'business_name': service.business_name},
            )
        return Response(
            self.get_serializer(service).data,
            status=status.HTTP_201_CREATED,
        )


class AdminServiceDetailView(AdminAPIView):
    def patch(self, request, pk):
        with transaction.atomic():
            service = _get_admin_service(pk, lock=True)
            serializer = AdminServiceSerializer(service, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            service = serializer.save()
            record_admin_action(
                request,
                action='service.updated',
                target_type='service',
                target_id=service.pk,
                details={'business_name': service.business_name},
            )
        return Response(AdminServiceSerializer(service).data)

    def delete(self, request, pk):
        with transaction.atomic():
            service = _get_admin_service(pk, lock=True)
            name = service.business_name
            stored_files = [
                image.image_file.name
                for image in service.images.all()
                if image.image_file
            ]
            record_admin_action(
                request,
                action='service.deleted',
                target_type='service',
                target_id=service.pk,
                details={'business_name': name},
            )
            try:
                service.delete()
            except ProtectedError as exc:
                raise ValidationError({
                    'service': 'Services with booking history cannot be deleted. Mark the service inactive instead.',
                }) from exc
            for name in stored_files:
                transaction.on_commit(lambda stored_name=name: default_storage.delete(stored_name))
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminServiceImageListCreateView(AdminAPIView):
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'admin_image_upload'

    def post(self, request, service_id):
        serializer = AdminImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uploaded_file = serializer.validated_data['image']
        extension = _image_extension(uploaded_file)
        filename = f'{uuid.uuid4().hex}{extension}'
        storage_key = f'service-images/{filename}'
        uploaded_file.name = filename
        image = None
        try:
            with transaction.atomic():
                service = _get_admin_service(service_id, lock=True)
                sort_order = serializer.validated_data.get('sort_order')
                if sort_order is None:
                    last_order = ServiceImage.objects.filter(service=service).aggregate(
                        last_order=Max('sort_order'),
                    )['last_order']
                    sort_order = (last_order if last_order is not None else -1) + 1
                elif ServiceImage.objects.filter(service=service, sort_order=sort_order).exists():
                    raise ValidationError({'sort_order': 'An image already uses that display order.'})
                image = ServiceImage(
                    service=service,
                    storage_key=storage_key,
                    image_file=uploaded_file,
                    alt_text=serializer.validated_data.get('alt_text', ''),
                    sort_order=sort_order,
                )
                image.save()
                record_admin_action(
                    request,
                    action='service.image_uploaded',
                    target_type='service',
                    target_id=service.pk,
                    details={'image_id': image.pk, 'filename': filename},
                )
        except IntegrityError as exc:
            if image:
                default_storage.delete(storage_key)
            raise ValidationError({'image': 'The image could not be saved with this listing.'}) from exc
        return Response(
            ServiceImageSerializer(image).data,
            status=status.HTTP_201_CREATED,
        )


class AdminServiceImageDetailView(AdminAPIView):
    def delete(self, request, service_id, image_id):
        with transaction.atomic():
            image = generics.get_object_or_404(
                ServiceImage.objects.select_for_update(),
                service_id=service_id,
                pk=image_id,
            )
            stored_name = image.image_file.name if image.image_file else None
            image_id_value = image.pk
            image.delete()
            if stored_name:
                transaction.on_commit(lambda: default_storage.delete(stored_name))
            record_admin_action(
                request,
                action='service.image_deleted',
                target_type='service',
                target_id=service_id,
                details={'image_id': image_id_value},
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminBookingListView(AdminListAPIView):
    serializer_class = AdminBookingSerializer

    def get_queryset(self):
        serializer = AdminBookingFilterSerializer(data=self.request.query_params)
        serializer.is_valid(raise_exception=True)
        filters = serializer.validated_data
        queryset = Booking.objects.select_related(
            'customer',
            'service__category',
            'barber_offering',
            'barber_staff',
            'hotel_room_type',
        )
        if 'booking_category' in filters:
            queryset = queryset.filter(booking_category=filters['booking_category'])
        if 'status' in filters:
            queryset = queryset.filter(status=filters['status'])
        search = filters.get('search', '').strip()
        if search:
            query = (
                Q(customer__email__icontains=search)
                | Q(customer__full_name__icontains=search)
                | Q(service__business_name__icontains=search)
                | Q(service__city__icontains=search)
            )
            try:
                query |= Q(reference=uuid.UUID(search))
            except ValueError:
                pass
            queryset = queryset.filter(query)
        return queryset.order_by('-created_at')


class AdminBookingActionView(AdminAPIView):
    def post(self, request, pk):
        serializer = AdminBookingActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data['action']
        with transaction.atomic():
            booking = generics.get_object_or_404(
                Booking.objects.select_for_update().select_related(
                    'customer',
                    'service__category',
                ),
                pk=pk,
            )
            previous_status = booking.status
            if action == 'confirm':
                try:
                    booking = confirm_booking(booking_id=booking.pk, actor=request.user)
                except DjangoValidationError as exc:
                    detail = exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
                    raise ValidationError(detail) from exc
            elif action == 'reject':
                _transition_booking(
                    booking,
                    allowed={Booking.Status.PENDING},
                    target=Booking.Status.REJECTED,
                    error='Only pending bookings can be rejected.',
                )
            elif action == 'cancel':
                _transition_booking(
                    booking,
                    allowed={Booking.Status.PENDING, Booking.Status.CONFIRMED},
                    target=Booking.Status.CANCELLED,
                    error='Only pending or confirmed bookings can be cancelled.',
                )
            else:
                _complete_booking(booking)
            audit_actions = {
                'confirm': 'booking.confirmed',
                'reject': 'booking.rejected',
                'cancel': 'booking.cancelled',
                'complete': 'booking.completed',
            }
            record_admin_action(
                request,
                action=audit_actions[action],
                target_type='booking',
                target_id=booking.pk,
                details={
                    'reference': str(booking.reference),
                    'previous_status': previous_status,
                    'status': booking.status,
                },
            )
        booking.refresh_from_db()
        return Response(AdminBookingSerializer(booking).data)


class AdminUserListView(AdminListAPIView):
    serializer_class = AdminCustomerSerializer

    def get_queryset(self):
        serializer = AdminUserFilterSerializer(data=self.request.query_params)
        serializer.is_valid(raise_exception=True)
        filters = serializer.validated_data
        queryset = User.objects.filter(role=User.Role.CUSTOMER).annotate(
            booking_count=Count('bookings'),
        )
        if 'account_status' in filters:
            queryset = queryset.filter(account_status=filters['account_status'])
        if filters.get('search'):
            queryset = queryset.filter(
                Q(full_name__icontains=filters['search'])
                | Q(email__icontains=filters['search'])
                | Q(phone_number__icontains=filters['search'])
            )
        return queryset.order_by('-created_at')


class AdminUserStatusView(AdminAPIView):
    def post(self, request, pk):
        serializer = AdminCustomerStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        active = serializer.validated_data['active']
        with transaction.atomic():
            customer = generics.get_object_or_404(
                User.objects.select_for_update(),
                pk=pk,
                role=User.Role.CUSTOMER,
            )
            next_status = (
                User.AccountStatus.ACTIVE if active else User.AccountStatus.SUSPENDED
            )
            if customer.account_status != next_status:
                customer.account_status = next_status
                customer.save(update_fields=['account_status', 'updated_at'])
                if not active:
                    _revoke_customer_refresh_tokens(customer)
                record_admin_action(
                    request,
                    action='user.activated' if active else 'user.deactivated',
                    target_type='user',
                    target_id=customer.pk,
                    details={'email': customer.email, 'account_status': customer.account_status},
                )
        return Response(AdminCustomerSerializer(
            User.objects.filter(role=User.Role.CUSTOMER)
            .annotate(booking_count=Count('bookings'))
            .get(pk=pk),
        ).data)


def _get_admin_service(service_id, *, lock=False):
    queryset = Service.objects.select_related('category').prefetch_related('images')
    if lock:
        queryset = queryset.select_for_update()
    return generics.get_object_or_404(queryset, pk=service_id)


def _image_extension(uploaded_file):
    try:
        with Image.open(uploaded_file) as image:
            if image.width * image.height > 40_000_000:
                raise ValidationError({'image': 'Choose an image with fewer than 40 million pixels.'})
            extension = {
                'JPEG': '.jpg',
                'PNG': '.png',
                'WEBP': '.webp',
                'GIF': '.gif',
            }.get(image.format)
    except (Image.DecompressionBombError, Image.UnidentifiedImageError) as exc:
        raise ValidationError({'image': 'Upload a valid, supported image file.'}) from exc
    finally:
        uploaded_file.seek(0)
    if not extension:
        raise ValidationError({'image': 'Use a JPG, PNG, WEBP, or GIF image.'})
    return extension


def _transition_booking(booking, *, allowed, target, error):
    if booking.status not in allowed:
        raise ValidationError({'status': error})
    booking.status = target
    booking.save(update_fields=['status', 'updated_at'])


def _complete_booking(booking):
    if booking.status != Booking.Status.CONFIRMED:
        raise ValidationError({'status': 'Only confirmed bookings can be marked completed.'})
    local_now = timezone.now().astimezone(ZoneInfo(booking.time_zone))
    end_date = booking.end_date or booking.start_date
    if end_date > local_now.date():
        raise ValidationError({'status': 'A booking cannot be completed before its scheduled end.'})
    if booking.booking_category == Category.Code.HOTEL:
        if end_date >= local_now.date():
            raise ValidationError({'status': 'Hotel reservations can be completed after checkout day.'})
    elif end_date == local_now.date() and booking.end_time and booking.end_time > local_now.time().replace(tzinfo=None):
        raise ValidationError({'status': 'A booking cannot be completed before its scheduled end.'})
    booking.status = Booking.Status.COMPLETED
    booking.save(update_fields=['status', 'updated_at'])


def _revoke_customer_refresh_tokens(customer):
    for outstanding in OutstandingToken.objects.filter(user=customer):
        BlacklistedToken.objects.get_or_create(token=outstanding)


def _monthly_booking_counts():
    now = timezone.localtime()
    months = []
    year, month = now.year, now.month
    for _ in range(6):
        months.append((year, month))
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    months.reverse()
    first_year, first_month = months[0]
    first_day = date(first_year, first_month, 1)
    counts = {
        item['month'].strftime('%Y-%m'): item['count']
        for item in Booking.objects
        .filter(created_at__gte=timezone.make_aware(datetime.combine(first_day, time.min)))
        .annotate(month=TruncMonth('created_at'))
        .values('month')
        .annotate(count=Count('id'))
    }
    return [
        {
            'month': f'{year:04d}-{month:02d}',
            'label': calendar.month_abbr[month],
            'count': counts.get(f'{year:04d}-{month:02d}', 0),
        }
        for year, month in months
    ]
