from rest_framework import serializers

from bookings.models import Review
from services_app.models import (
    BarberDetails,
    BarberOffering,
    BarberStaff,
    Category,
    FunctionHallDetails,
    HotelDetails,
    HotelRoomType,
    Service,
    ServiceImage,
)


class CurrentServiceDefault:
    requires_context = True

    def __call__(self, serializer_field):
        return serializer_field.context['service']


class ReviewSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.SerializerMethodField()
    review = serializers.CharField(max_length=2000, trim_whitespace=True)
    customer = serializers.HiddenField(default=serializers.CurrentUserDefault())
    service = serializers.HiddenField(default=CurrentServiceDefault())

    class Meta:
        model = Review
        fields = ('id', 'reviewer_name', 'rating', 'review', 'created_at', 'customer', 'service')
        read_only_fields = ('id', 'reviewer_name', 'created_at')
        validators = []

    def validate(self, attrs):
        service = self.context['service']
        customer = attrs.get('customer', self.context['request'].user)
        if Review.objects.filter(customer=customer, service=service).exists():
            raise serializers.ValidationError({
                'review': 'You have already reviewed this service.',
            })
        return attrs

    @staticmethod
    def get_reviewer_name(review):
        return review.customer.full_name.split()[0]


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('code', 'name', 'description')


class ServiceImageSerializer(serializers.ModelSerializer):
    storage_key = serializers.SerializerMethodField()

    class Meta:
        model = ServiceImage
        fields = ('id', 'storage_key', 'alt_text', 'sort_order')
        read_only_fields = ('id',)

    def get_storage_key(self, image):
        if image.image_file:
            return image.image_file.url
        return image.storage_key


class BarberOfferingSerializer(serializers.ModelSerializer):
    class Meta:
        model = BarberOffering
        fields = ('id', 'name', 'description', 'duration_minutes', 'price')


class BarberStaffSerializer(serializers.ModelSerializer):
    class Meta:
        model = BarberStaff
        fields = ('id', 'full_name', 'is_available')


class HotelRoomTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = HotelRoomType
        fields = ('id', 'room_type', 'room_capacity', 'price_per_night', 'total_rooms')


class ServiceCatalogSerializer(serializers.ModelSerializer):
    category = CategorySerializer(read_only=True)
    images = ServiceImageSerializer(many=True, read_only=True)
    barber = serializers.SerializerMethodField()
    hotel = serializers.SerializerMethodField()
    function_hall = serializers.SerializerMethodField()
    average_rating = serializers.FloatField(read_only=True, allow_null=True)
    review_count = serializers.IntegerField(read_only=True)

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
            'images',
            'barber',
            'hotel',
            'function_hall',
            'average_rating',
            'review_count',
        )

    def get_barber(self, service):
        try:
            details = service.barber_details
        except BarberDetails.DoesNotExist:
            return None
        return {
            'working_days': details.working_days,
            'opening_time': details.opening_time,
            'closing_time': details.closing_time,
            'offerings': BarberOfferingSerializer(details.offerings.all(), many=True).data,
            'staff': BarberStaffSerializer(details.staff.filter(is_available=True), many=True).data,
        }

    def get_hotel(self, service):
        try:
            details = service.hotel_details
        except HotelDetails.DoesNotExist:
            return None
        return {
            'room_types': HotelRoomTypeSerializer(details.room_types.all(), many=True).data,
        }

    def get_function_hall(self, service):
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
