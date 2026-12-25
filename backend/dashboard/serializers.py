from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from rest_framework import serializers

from accounts.models import User
from bookings.models import Booking
from services_app.models import (
    BarberDetails,
    BarberOffering,
    BarberStaff,
    Category,
    FunctionHallDetails,
    HotelDetails,
    HotelRoomType,
    Service,
)
from services_app.serializers import ServiceImageSerializer


class AdminCategorySerializer(serializers.ModelSerializer):
    code = serializers.ChoiceField(choices=Category.Code.choices, required=False)
    service_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ('id', 'code', 'name', 'description', 'service_count')

    def validate(self, attrs):
        if self.instance and 'code' in attrs and attrs['code'] != self.instance.code:
            raise serializers.ValidationError({
                'code': 'Category codes are fixed to the supported booking types.',
            })
        if not self.instance and 'code' not in attrs:
            raise serializers.ValidationError({'code': 'Choose a supported category code.'})
        if not self.instance and Category.objects.filter(code=attrs.get('code')).exists():
            raise serializers.ValidationError({'code': 'This category is already configured.'})
        return attrs


class AdminBarberOfferingSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False)
    name = serializers.CharField(max_length=120)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    duration_minutes = serializers.IntegerField(min_value=1, max_value=1440)
    price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)


class AdminBarberStaffSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False)
    full_name = serializers.CharField(max_length=160)
    is_available = serializers.BooleanField(default=True)


class AdminBarberDetailsSerializer(serializers.Serializer):
    working_days = serializers.ListField(
        child=serializers.IntegerField(min_value=0, max_value=6),
        min_length=1,
        max_length=7,
    )
    opening_time = serializers.TimeField()
    closing_time = serializers.TimeField()
    offerings = AdminBarberOfferingSerializer(many=True, min_length=1)
    staff = AdminBarberStaffSerializer(many=True, min_length=1)

    def validate_working_days(self, value):
        if len(value) != len(set(value)):
            raise serializers.ValidationError('Working days cannot contain duplicates.')
        return value


class AdminHotelRoomTypeSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False)
    room_type = serializers.CharField(max_length=120)
    room_capacity = serializers.IntegerField(min_value=1, max_value=32767)
    price_per_night = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    total_rooms = serializers.IntegerField(min_value=1, max_value=32767)


class AdminHotelDetailsSerializer(serializers.Serializer):
    room_types = AdminHotelRoomTypeSerializer(many=True, min_length=1)


class AdminFunctionHallDetailsSerializer(serializers.Serializer):
    capacity = serializers.IntegerField(min_value=1, max_value=32767)
    event_types = serializers.ListField(
        child=serializers.CharField(max_length=100),
        required=False,
        default=list,
    )
    price_per_event = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    facilities = serializers.ListField(
        child=serializers.CharField(max_length=120),
        required=False,
        default=list,
    )


class AdminServiceSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all())
    barber = AdminBarberDetailsSerializer(required=False, write_only=True)
    hotel = AdminHotelDetailsSerializer(required=False, write_only=True)
    function_hall = AdminFunctionHallDetailsSerializer(required=False, write_only=True)
    images = ServiceImageSerializer(many=True, read_only=True)

    class Meta:
        model = Service
        fields = (
            'id',
            'category',
            'business_name',
            'description',
            'address',
            'city',
            'time_zone',
            'price',
            'currency',
            'contact_name',
            'contact_email',
            'contact_phone',
            'availability_status',
            'barber',
            'hotel',
            'function_hall',
            'images',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'created_at', 'updated_at')

    def validate(self, attrs):
        category = attrs.get('category', self.instance.category if self.instance else None)
        category_key = {
            Category.Code.BARBER_SHOP: 'barber',
            Category.Code.HOTEL: 'hotel',
            Category.Code.FUNCTION_HALL: 'function_hall',
        }.get(category.code if category else None)
        supplied_details = {key for key in ('barber', 'hotel', 'function_hall') if key in attrs}
        if category_key and not self.instance and category_key not in supplied_details:
            raise serializers.ValidationError({category_key: 'Category details are required.'})
        if (
            category_key
            and self.instance
            and category.code != self.instance.category.code
            and category_key not in supplied_details
        ):
            raise serializers.ValidationError({category_key: 'Category details are required.'})
        unexpected_details = supplied_details - ({category_key} if category_key else set())
        if unexpected_details:
            raise serializers.ValidationError({
                key: 'Details must match the selected service category.'
                for key in unexpected_details
            })
        return attrs

    def create(self, validated_data):
        details_data = _pop_details(validated_data)
        try:
            with transaction.atomic():
                service = Service(**validated_data)
                service.full_clean()
                service.save()
                _save_category_details(service, details_data)
                return service
        except DjangoValidationError as exc:
            raise serializers.ValidationError(_validation_messages(exc)) from exc
        except (IntegrityError, ProtectedError) as exc:
            raise serializers.ValidationError(
                'The service could not be saved because it conflicts with existing records.',
            ) from exc

    def update(self, instance, validated_data):
        details_data = _pop_details(validated_data)
        try:
            with transaction.atomic():
                old_category = instance.category.code
                new_category = validated_data.get('category', instance.category).code
                if old_category != new_category and Booking.objects.filter(service=instance).exists():
                    raise serializers.ValidationError({
                        'category': 'A service with booking history cannot change category.',
                    })
                for field, value in validated_data.items():
                    setattr(instance, field, value)
                instance.full_clean()
                instance.save()
                if old_category != new_category:
                    _delete_previous_category_details(instance, new_category)
                _save_category_details(instance, details_data)
                return instance
        except DjangoValidationError as exc:
            raise serializers.ValidationError(_validation_messages(exc)) from exc
        except ProtectedError as exc:
            raise serializers.ValidationError(
                'Remove the category items that have bookings before deleting them.',
            ) from exc
        except IntegrityError as exc:
            raise serializers.ValidationError(
                'The service could not be saved because it conflicts with existing records.',
            ) from exc

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['barber'] = _serialize_barber(instance)
        data['hotel'] = _serialize_hotel(instance)
        data['function_hall'] = _serialize_function_hall(instance)
        return data


class AdminCustomerSerializer(serializers.ModelSerializer):
    booking_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = User
        fields = (
            'id',
            'email',
            'full_name',
            'phone_number',
            'account_status',
            'created_at',
            'booking_count',
        )
        read_only_fields = fields


class AdminBookingSerializer(serializers.ModelSerializer):
    customer = serializers.SerializerMethodField()
    service = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = (
            'id',
            'reference',
            'customer',
            'service',
            'booking_category',
            'start_date',
            'end_date',
            'start_time',
            'end_time',
            'number_of_guests',
            'rooms_reserved',
            'barber_offering_name',
            'barber_staff_name',
            'hotel_room_type_name',
            'event_type',
            'total_price',
            'currency',
            'status',
            'confirmed_at',
            'created_at',
        )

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

    def get_customer(self, booking):
        return {
            'id': booking.customer_id,
            'full_name': booking.customer.full_name,
            'email': booking.customer.email,
            'phone_number': booking.customer.phone_number,
            'account_status': booking.customer.account_status,
        }

    def get_service(self, booking):
        return {
            'id': booking.service_id,
            'business_name': booking.service.business_name,
            'city': booking.service.city,
            'category': booking.service.category.name,
        }


class AdminBookingActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=('confirm', 'reject', 'cancel', 'complete'))


class AdminCustomerStatusSerializer(serializers.Serializer):
    active = serializers.BooleanField()


class AdminCategoryFilterSerializer(serializers.Serializer):
    category = serializers.ChoiceField(choices=Category.Code.choices, required=False)
    availability_status = serializers.ChoiceField(
        choices=Service.AvailabilityStatus.choices,
        required=False,
    )
    search = serializers.CharField(max_length=120, required=False, allow_blank=True)


class AdminBookingFilterSerializer(serializers.Serializer):
    booking_category = serializers.ChoiceField(choices=Category.Code.choices, required=False)
    status = serializers.ChoiceField(choices=Booking.Status.choices, required=False)
    search = serializers.CharField(max_length=120, required=False, allow_blank=True)


class AdminUserFilterSerializer(serializers.Serializer):
    account_status = serializers.ChoiceField(
        choices=User.AccountStatus.choices,
        required=False,
    )
    search = serializers.CharField(max_length=120, required=False, allow_blank=True)


class AdminImageUploadSerializer(serializers.Serializer):
    image = serializers.ImageField()
    alt_text = serializers.CharField(max_length=255, required=False, allow_blank=True)
    sort_order = serializers.IntegerField(min_value=0, max_value=32767, required=False)

    def validate_image(self, image):
        if image.size > 5 * 1024 * 1024:
            raise serializers.ValidationError('Choose an image smaller than 5 MB.')
        return image


def _pop_details(data):
    return {
        key: data.pop(key)
        for key in ('barber', 'hotel', 'function_hall')
        if key in data
    }


def _save_category_details(service, details_by_key):
    details_config = {
        'barber': (
            BarberDetails,
            {'offerings': BarberOffering, 'staff': BarberStaff},
        ),
        'hotel': (HotelDetails, {'room_types': HotelRoomType}),
        'function_hall': (FunctionHallDetails, {}),
    }
    for key, (model, collections) in details_config.items():
        if key not in details_by_key:
            continue
        data = dict(details_by_key[key])
        collection_data = {name: data.pop(name) for name in collections if name in data}
        details, _ = model.objects.get_or_create(service=service, defaults=data)
        for field, value in data.items():
            setattr(details, field, value)
        details.full_clean()
        if key == 'function_hall':
            _validate_hall_booking_compatibility(details)
        details.save()
        for collection, child_model in collections.items():
            if collection in collection_data:
                _sync_related_items(details, collection, child_model, collection_data[collection])


def _sync_related_items(details, relation, model, items):
    existing = model.objects.filter(details=details)
    retained_ids = []
    for item_data in items:
        item_values = dict(item_data)
        item_id = item_values.pop('id', None)
        if item_id:
            item = existing.filter(pk=item_id).first()
            if item is None:
                raise serializers.ValidationError({
                    relation: f'The selected {relation.rstrip("s")} does not belong to this service.',
                })
        else:
            item = model(details=details)
        for field, value in item_values.items():
            setattr(item, field, value)
        item.full_clean()
        if isinstance(item, HotelRoomType):
            _validate_room_booking_compatibility(item)
        item.save()
        retained_ids.append(item.pk)
    existing.exclude(pk__in=retained_ids).delete()


def _validate_hall_booking_compatibility(details):
    active_bookings = Booking.objects.filter(
        service_id=details.service_id,
        status=Booking.Status.CONFIRMED,
        end_date__gte=timezone.localdate(),
    )
    if active_bookings.filter(number_of_guests__gt=details.capacity).exists():
        raise DjangoValidationError({
            'capacity': 'Hall capacity cannot be reduced below confirmed guest counts.',
        })
    if details.event_types and active_bookings.exclude(event_type__in=details.event_types).exists():
        raise DjangoValidationError({
            'event_types': 'Event types used by confirmed bookings must remain supported.',
        })


def _validate_room_booking_compatibility(room_type):
    if not room_type.pk:
        return
    active_bookings = Booking.objects.filter(
        hotel_room_type_id=room_type.pk,
        status=Booking.Status.CONFIRMED,
        end_date__gte=timezone.localdate(),
    )
    for guest_count, rooms_reserved in active_bookings.values_list(
        'number_of_guests',
        'rooms_reserved',
    ):
        if guest_count > room_type.room_capacity * rooms_reserved:
            raise DjangoValidationError({
                'room_capacity': 'Room capacity cannot be reduced below confirmed guest counts.',
            })

    occupancy_changes = {}
    for check_in, check_out, rooms_reserved in active_bookings.values_list(
        'start_date',
        'end_date',
        'rooms_reserved',
    ):
        occupancy_changes[check_in] = occupancy_changes.get(check_in, 0) + rooms_reserved
        occupancy_changes[check_out] = occupancy_changes.get(check_out, 0) - rooms_reserved
    occupied_rooms = 0
    peak_occupancy = 0
    for occupancy_change in (occupancy_changes[key] for key in sorted(occupancy_changes)):
        occupied_rooms += occupancy_change
        peak_occupancy = max(peak_occupancy, occupied_rooms)
    if peak_occupancy > room_type.total_rooms:
        raise DjangoValidationError({
            'total_rooms': 'Room inventory cannot be reduced below confirmed reservations.',
        })


def _delete_previous_category_details(service, keep_category):
    details_by_category = {
        Category.Code.BARBER_SHOP: BarberDetails,
        Category.Code.HOTEL: HotelDetails,
        Category.Code.FUNCTION_HALL: FunctionHallDetails,
    }
    for category, model in details_by_category.items():
        if category != keep_category:
            model.objects.filter(service=service).delete()


def _serialize_barber(service):
    try:
        details = service.barber_details
    except BarberDetails.DoesNotExist:
        return None
    return {
        'working_days': details.working_days,
        'opening_time': details.opening_time,
        'closing_time': details.closing_time,
        'offerings': [
            {
                'id': item.pk,
                'name': item.name,
                'description': item.description,
                'duration_minutes': item.duration_minutes,
                'price': item.price,
            }
            for item in details.offerings.all()
        ],
        'staff': [
            {'id': item.pk, 'full_name': item.full_name, 'is_available': item.is_available}
            for item in details.staff.all()
        ],
    }


def _serialize_hotel(service):
    try:
        details = service.hotel_details
    except HotelDetails.DoesNotExist:
        return None
    return {
        'room_types': [
            {
                'id': item.pk,
                'room_type': item.room_type,
                'room_capacity': item.room_capacity,
                'price_per_night': item.price_per_night,
                'total_rooms': item.total_rooms,
            }
            for item in details.room_types.all()
        ],
    }


def _serialize_function_hall(service):
    try:
        details = service.function_hall_details
    except FunctionHallDetails.DoesNotExist:
        return None
    return {
        'capacity': details.capacity,
        'event_types': details.event_types,
        'price_per_event': details.price_per_event,
        'facilities': details.facilities,
    }


def _validation_messages(exc):
    if hasattr(exc, 'message_dict'):
        return exc.message_dict
    return exc.messages
