from django.db import IntegrityError, transaction
from django.db.models import Avg, Case, Count, DecimalField, F, Min, Prefetch, Q, When
from django.db.models.functions import Coalesce
from rest_framework import generics, serializers
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated

from accounts.permissions import IsCustomer
from accounts.throttles import WriteScopedRateThrottle
from bookings.models import Booking, Review
from services_app.serializers import ReviewSerializer
from services_app.models import (
    BarberDetails,
    Category,
    HotelDetails,
    Service,
)
from services_app.serializers import CategorySerializer, ServiceCatalogSerializer


class ServiceCatalogPagination(PageNumberPagination):
    page_size = 48
    page_size_query_param = 'page_size'
    max_page_size = 48


class ServiceReviewPagination(PageNumberPagination):
    page_size = 8


class ServiceCatalogFilterSerializer(serializers.Serializer):
    category = serializers.ChoiceField(choices=Category.Code.choices, required=False)
    search = serializers.CharField(max_length=120, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    min_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False)
    max_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False)
    min_rating = serializers.DecimalField(max_digits=2, decimal_places=1, min_value=1, max_value=5, required=False)
    sort = serializers.ChoiceField(
        choices=('recommended', 'price_asc', 'price_desc', 'rating'),
        required=False,
        default='recommended',
    )

    def validate(self, attrs):
        if (
            'min_price' in attrs
            and 'max_price' in attrs
            and attrs['min_price'] > attrs['max_price']
        ):
            raise serializers.ValidationError({
                'max_price': 'Maximum price must be greater than or equal to minimum price.',
            })
        return attrs


class CategoryCatalogView(generics.ListAPIView):
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    queryset = Category.objects.all()


class ServiceCatalogView(generics.ListAPIView):
    serializer_class = ServiceCatalogSerializer
    permission_classes = [AllowAny]
    pagination_class = ServiceCatalogPagination

    def get_queryset(self):
        queryset = _catalog_queryset().annotate(
            starting_price=Case(
                When(
                    category__code=Category.Code.BARBER_SHOP,
                    then=Coalesce(Min('barber_details__offerings__price'), F('price')),
                ),
                When(
                    category__code=Category.Code.HOTEL,
                    then=Coalesce(Min('hotel_details__room_types__price_per_night'), F('price')),
                ),
                When(
                    category__code=Category.Code.FUNCTION_HALL,
                    then=Coalesce(Min('function_hall_details__price_per_event'), F('price')),
                ),
                default=F('price'),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            ),
        )
        filters = ServiceCatalogFilterSerializer(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        params = filters.validated_data
        if params.get('category'):
            queryset = queryset.filter(category__code=params['category'])
        if params.get('city'):
            queryset = queryset.filter(city__icontains=params['city'].strip())
        if params.get('search'):
            search = params['search'].strip()
            queryset = queryset.filter(
                Q(business_name__icontains=search)
                | Q(description__icontains=search)
                | Q(address__icontains=search)
                | Q(city__icontains=search)
            )
        if 'min_price' in params:
            queryset = queryset.filter(starting_price__gte=params['min_price'])
        if 'max_price' in params:
            queryset = queryset.filter(starting_price__lte=params['max_price'])
        if 'min_rating' in params:
            queryset = queryset.filter(average_rating__gte=params['min_rating'])

        sort = params['sort']
        if sort == 'price_asc':
            return queryset.order_by('starting_price', 'business_name')
        if sort == 'price_desc':
            return queryset.order_by('-starting_price', 'business_name')
        if sort == 'rating':
            return queryset.order_by('-average_rating', '-review_count', 'business_name')
        return queryset.order_by('-average_rating', '-review_count', 'business_name')


class ServiceDetailView(generics.RetrieveAPIView):
    serializer_class = ServiceCatalogSerializer
    permission_classes = [AllowAny]
    queryset = None

    def get_queryset(self):
        return _catalog_queryset()


class ServiceReviewListCreateView(generics.ListCreateAPIView):
    serializer_class = ReviewSerializer
    pagination_class = ServiceReviewPagination
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = 'review_write'

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated(), IsCustomer()]
        return [AllowAny()]

    def get_queryset(self):
        return (
            Review.objects
            .filter(service_id=self.kwargs['service_id'])
            .select_related('customer')
        )

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        service_id = self.kwargs['service_id']
        response.data['has_reviewed'] = (
            request.user.is_authenticated
            and Review.objects.filter(
                customer=request.user,
                service_id=service_id,
            ).exists()
        )
        return response

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['service'] = generics.get_object_or_404(
            Service.objects.all(),
            pk=self.kwargs['service_id'],
        )
        return context

    def perform_create(self, serializer):
        service = self.get_serializer_context()['service']
        if not Booking.objects.filter(
            customer=self.request.user,
            service=service,
            status=Booking.Status.COMPLETED,
        ).exists():
            raise serializers.ValidationError({
                'review': 'A completed booking is required before reviewing this service.',
            })
        try:
            with transaction.atomic():
                serializer.save(customer=self.request.user)
        except IntegrityError as exc:
            raise serializers.ValidationError({
                'review': 'You have already reviewed this service.',
            }) from exc


def _catalog_queryset():
    return (
        Service.objects
        .filter(availability_status=Service.AvailabilityStatus.AVAILABLE)
        .select_related(
            'category',
        )
        .prefetch_related(
            'images',
            Prefetch('barber_details', queryset=BarberDetails.objects.prefetch_related('offerings', 'staff')),
            Prefetch('hotel_details', queryset=HotelDetails.objects.prefetch_related('room_types')),
            'function_hall_details',
        )
        .annotate(
            average_rating=Avg('reviews__rating'),
            review_count=Count('reviews', distinct=True),
        )
    )
