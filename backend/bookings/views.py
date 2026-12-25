from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.permissions import IsCustomer
from accounts.throttles import WriteScopedRateThrottle
from bookings.models import Booking
from bookings.serializers import (
    BookingAvailabilityQuerySerializer,
    BookingCreateSerializer,
    BookingReadSerializer,
)
from bookings.services import (
    get_barber_available_slots,
    get_function_hall_availability,
    get_hotel_availability,
)
from services_app.models import Category


class BookingAvailabilityView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'booking_availability'

    def get(self, request):
        serializer = BookingAvailabilityQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        details = serializer.validated_data
        category = details['booking_category']
        try:
            if category == Category.Code.BARBER_SHOP:
                result = {
                    'available_slots': get_barber_available_slots(
                        service=details['service'],
                        start_date=details['start_date'],
                        barber_offering=details['barber_offering'],
                        barber_staff=details.get('barber_staff'),
                    ),
                }
            elif category == Category.Code.HOTEL:
                result = get_hotel_availability(
                    service=details['service'],
                    start_date=details['start_date'],
                    end_date=details['end_date'],
                    hotel_room_type=details['hotel_room_type'],
                    rooms_reserved=details['rooms_reserved'],
                    number_of_guests=details['number_of_guests'],
                )
            else:
                result = get_function_hall_availability(
                    service=details['service'],
                    start_date=details['start_date'],
                    start_time=details['start_time'],
                    duration_minutes=details['duration_minutes'],
                    number_of_guests=details['number_of_guests'],
                    event_type=details['event_type'],
                )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
            raise ValidationError(detail) from exc
        return Response(result)


class CustomerBookingListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsCustomer]
    serializer_class = BookingReadSerializer
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = 'booking_write'

    def get_queryset(self):
        return (
            Booking.objects
            .filter(customer=self.request.user)
            .select_related(
                'service__category',
                'barber_offering',
                'barber_staff',
                'hotel_room_type',
            )
        )

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return BookingCreateSerializer
        return BookingReadSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = serializer.save()
        return Response(
            BookingReadSerializer(booking).data,
            status=status.HTTP_201_CREATED,
        )


class CustomerBookingCancelView(APIView):
    permission_classes = [IsCustomer]
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = 'booking_cancel'

    def post(self, request, pk):
        with transaction.atomic():
            try:
                booking = (
                    Booking.objects
                    .select_for_update()
                    .get(pk=pk, customer=request.user)
                )
            except Booking.DoesNotExist as exc:
                raise ValidationError({'booking': 'Booking not found.'}) from exc

            local_now = timezone.now().astimezone(ZoneInfo(booking.time_zone))
            if booking.status not in {Booking.Status.PENDING, Booking.Status.CONFIRMED}:
                raise ValidationError({'status': 'This booking can no longer be cancelled.'})
            if booking.start_date <= local_now.date():
                raise ValidationError({'start_date': 'Bookings can only be cancelled before their start date.'})

            booking.status = Booking.Status.CANCELLED
            booking.save(update_fields=['status', 'updated_at'])

        return Response(BookingReadSerializer(booking).data)


