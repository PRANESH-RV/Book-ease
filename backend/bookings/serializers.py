from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from bookings.models import Booking
from bookings.services import create_booking
from services_app.models import (
    BarberOffering,
    BarberStaff,
    Category,
    HotelRoomType,
    Service,
)


class BookingAvailabilityQuerySerializer(serializers.Serializer):
    service = serializers.PrimaryKeyRelatedField(queryset=Service.objects.all())
    booking_category = serializers.ChoiceField(choices=Category.Code.choices)
    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)
    start_time = serializers.TimeField(required=False)
    duration_minutes = serializers.IntegerField(required=False, min_value=1, max_value=1440)
    number_of_guests = serializers.IntegerField(required=False, min_value=1, default=1)
    rooms_reserved = serializers.IntegerField(required=False, min_value=1, default=1)
    barber_offering = serializers.PrimaryKeyRelatedField(
        queryset=BarberOffering.objects.all(),
        required=False,
    )
    barber_staff = serializers.PrimaryKeyRelatedField(
        queryset=BarberStaff.objects.all(),
        required=False,
    )
    hotel_room_type = serializers.PrimaryKeyRelatedField(
        queryset=HotelRoomType.objects.all(),
        required=False,
    )
    event_type = serializers.CharField(required=False, allow_blank=True, max_length=100)

    def validate(self, attrs):
        category = attrs['booking_category']
        required_fields = {
            Category.Code.BARBER_SHOP: ('start_date', 'barber_offering'),
            Category.Code.HOTEL: ('start_date', 'end_date', 'hotel_room_type'),
            Category.Code.FUNCTION_HALL: ('start_date', 'start_time', 'duration_minutes', 'event_type'),
        }
        if attrs['service'].category.code != category:
            raise serializers.ValidationError({
                'booking_category': 'Booking category must match the selected service.',
            })
        missing = [field for field in required_fields[category] if field not in attrs]
        if missing:
            raise serializers.ValidationError({
                field: 'This field is required for this booking category.'
                for field in missing
            })
        return attrs


class BookingCreateSerializer(serializers.Serializer):
    service = serializers.PrimaryKeyRelatedField(queryset=Service.objects.all())
    booking_category = serializers.ChoiceField(choices=Category.Code.choices)
    start_date = serializers.DateField()
    end_date = serializers.DateField(required=False, allow_null=True)
    start_time = serializers.TimeField(required=False, allow_null=True)
    end_time = serializers.TimeField(required=False, allow_null=True)
    number_of_guests = serializers.IntegerField(min_value=1, default=1)
    rooms_reserved = serializers.IntegerField(min_value=1, default=1)
    barber_offering = serializers.PrimaryKeyRelatedField(
        queryset=BarberOffering.objects.all(),
        required=False,
        allow_null=True,
    )
    barber_staff = serializers.PrimaryKeyRelatedField(
        queryset=BarberStaff.objects.all(),
        required=False,
        allow_null=True,
    )
    hotel_room_type = serializers.PrimaryKeyRelatedField(
        queryset=HotelRoomType.objects.all(),
        required=False,
        allow_null=True,
    )
    event_type = serializers.CharField(max_length=100, required=False, allow_blank=True)

    def validate(self, attrs):
        if attrs['booking_category'] != attrs['service'].category.code:
            raise serializers.ValidationError({
                'booking_category': 'Booking category must match the selected service.',
            })
        return attrs

    def create(self, validated_data):
        try:
            return create_booking(
                customer=self.context['request'].user,
                **validated_data,
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
            raise serializers.ValidationError(detail) from exc


class BookingServiceSerializer(serializers.ModelSerializer):
    category = serializers.CharField(source='category.name', read_only=True)

    class Meta:
        model = Service
        fields = ('id', 'business_name', 'city', 'category')


class BookingReadSerializer(serializers.ModelSerializer):
    service = BookingServiceSerializer(read_only=True)
    barber_offering_name = serializers.CharField(
        source='barber_offering.name',
        read_only=True,
        allow_null=True,
    )
    barber_staff_name = serializers.CharField(
        source='barber_staff.full_name',
        read_only=True,
        allow_null=True,
    )
    hotel_room_type_name = serializers.CharField(
        source='hotel_room_type.room_type',
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = Booking
        fields = (
            'id',
            'reference',
            'service',
            'booking_category',
            'start_date',
            'end_date',
            'start_time',
            'end_time',
            'time_zone',
            'number_of_guests',
            'rooms_reserved',
            'barber_offering_name',
            'barber_staff_name',
            'hotel_room_type_name',
            'event_type',
            'total_price',
            'currency',
            'status',
            'created_at',
        )
        read_only_fields = fields
