from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def validate_weekdays(value):
    if not isinstance(value, list) or any(
        isinstance(day, bool) or not isinstance(day, int) or day not in range(7)
        for day in value
    ):
        raise ValidationError('Working days must be a list of weekday numbers from 0 to 6.')
    if len(value) != len(set(value)):
        raise ValidationError('Working days cannot contain duplicates.')


def validate_time_zone(value):
    try:
        ZoneInfo(value)
    except (TypeError, ZoneInfoNotFoundError) as exc:
        raise ValidationError('Use a valid IANA time-zone name.') from exc


class Category(models.Model):
    class Code(models.TextChoices):
        BARBER_SHOP = 'barber_shop', 'Barber Shop'
        HOTEL = 'hotel', 'Hotel'
        FUNCTION_HALL = 'function_hall', 'Function Hall'

    code = models.CharField(max_length=24, choices=Code.choices, unique=True)
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        constraints = [
            models.CheckConstraint(
                condition=Q(code__in=['barber_shop', 'hotel', 'function_hall']),
                name='category_code_valid',
            ),
        ]

    def __str__(self):
        return self.name


class Service(models.Model):
    class AvailabilityStatus(models.TextChoices):
        AVAILABLE = 'AVAILABLE', 'Available'
        UNAVAILABLE = 'UNAVAILABLE', 'Unavailable'
        INACTIVE = 'INACTIVE', 'Inactive'

    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='services',
    )
    business_name = models.CharField(max_length=180)
    description = models.TextField()
    address = models.CharField(max_length=255)
    city = models.CharField(max_length=100, db_index=True)
    time_zone = models.CharField(max_length=64, default='UTC', validators=[validate_time_zone])
    price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    currency = models.CharField(max_length=3, default='USD')
    contact_name = models.CharField(max_length=160, blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=32, blank=True)
    availability_status = models.CharField(
        max_length=12,
        choices=AvailabilityStatus.choices,
        default=AvailabilityStatus.AVAILABLE,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['business_name']
        indexes = [
            models.Index(
                fields=['category', 'city', 'availability_status'],
                name='service_catalog_idx',
            ),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(price__gte=0), name='service_price_nonnegative'),
            models.CheckConstraint(
                condition=Q(
                    availability_status__in=['AVAILABLE', 'UNAVAILABLE', 'INACTIVE'],
                ),
                name='service_status_valid',
            ),
            models.UniqueConstraint(
                fields=['category', 'business_name', 'city'],
                name='service_business_city_unique',
            ),
        ]

    def clean(self):
        super().clean()
        if self.currency and (len(self.currency) != 3 or not self.currency.isalpha()):
            raise ValidationError({'currency': 'Use a three-letter currency code.'})
        if self.currency:
            self.currency = self.currency.upper()
    def __str__(self):
        return self.business_name


class ServiceImage(models.Model):
    service = models.ForeignKey(Service, on_delete=models.CASCADE, related_name='images')
    storage_key = models.CharField(max_length=512, unique=True)
    image_file = models.ImageField(upload_to='service-images/', blank=True)
    alt_text = models.CharField(max_length=255, blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['sort_order', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['service', 'sort_order'],
                name='service_image_order_unique',
            ),
        ]

    def __str__(self):
        return self.storage_key


class BarberDetails(models.Model):
    service = models.OneToOneField(
        Service,
        on_delete=models.CASCADE,
        related_name='barber_details',
    )
    working_days = models.JSONField(default=list, validators=[validate_weekdays])
    opening_time = models.TimeField()
    closing_time = models.TimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(opening_time__lt=F('closing_time')),
                name='barber_open_before_close',
            ),
        ]

    def clean(self):
        super().clean()
        validate_weekdays(self.working_days)
        if self.service_id and self.service.category.code != Category.Code.BARBER_SHOP:
            raise ValidationError({'service': 'Barber details require a barber-shop service.'})

    def __str__(self):
        return f'Barber details: {self.service}'


class BarberOffering(models.Model):
    details = models.ForeignKey(
        BarberDetails,
        on_delete=models.CASCADE,
        related_name='offerings',
    )
    name = models.CharField(max_length=120)
    description = models.CharField(max_length=255, blank=True)
    duration_minutes = models.PositiveSmallIntegerField()
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(
                fields=['details', 'name'],
                name='barber_offering_name_unique',
            ),
            models.CheckConstraint(
                condition=Q(duration_minutes__gt=0),
                name='barber_duration_positive',
            ),
            models.CheckConstraint(
                condition=Q(price__gte=0),
                name='barber_price_nonnegative',
            ),
        ]

    def clean(self):
        super().clean()
        if self.duration_minutes <= 0:
            raise ValidationError({'duration_minutes': 'Duration must be greater than zero.'})

    def __str__(self):
        return f'{self.name} ({self.duration_minutes} min)'


class BarberStaff(models.Model):
    details = models.ForeignKey(
        BarberDetails,
        on_delete=models.CASCADE,
        related_name='staff',
    )
    full_name = models.CharField(max_length=160)
    is_available = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['full_name']
        constraints = [
            models.UniqueConstraint(
                fields=['details', 'full_name'],
                name='barber_staff_name_unique',
            ),
        ]

    def __str__(self):
        return self.full_name


class HotelDetails(models.Model):
    service = models.OneToOneField(
        Service,
        on_delete=models.CASCADE,
        related_name='hotel_details',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        super().clean()
        if self.service_id and self.service.category.code != Category.Code.HOTEL:
            raise ValidationError({'service': 'Hotel details require a hotel service.'})

    def __str__(self):
        return f'Hotel details: {self.service}'


class HotelRoomType(models.Model):
    details = models.ForeignKey(
        HotelDetails,
        on_delete=models.CASCADE,
        related_name='room_types',
    )
    room_type = models.CharField(max_length=120)
    room_capacity = models.PositiveSmallIntegerField()
    price_per_night = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    total_rooms = models.PositiveSmallIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['room_type']
        constraints = [
            models.UniqueConstraint(
                fields=['details', 'room_type'],
                name='hotel_room_type_unique',
            ),
            models.CheckConstraint(
                condition=Q(room_capacity__gt=0),
                name='hotel_room_capacity_positive',
            ),
            models.CheckConstraint(
                condition=Q(price_per_night__gte=0),
                name='hotel_room_price_nonnegative',
            ),
            models.CheckConstraint(
                condition=Q(total_rooms__gt=0),
                name='hotel_total_rooms_positive',
            ),
        ]

    def clean(self):
        super().clean()
        if self.details_id and self.details.service.category.code != Category.Code.HOTEL:
            raise ValidationError({'details': 'Room types require a hotel service.'})

    def __str__(self):
        return f'{self.details.service}: {self.room_type}'


class FunctionHallDetails(models.Model):
    service = models.OneToOneField(
        Service,
        on_delete=models.CASCADE,
        related_name='function_hall_details',
    )
    capacity = models.PositiveIntegerField()
    event_types = models.JSONField(default=list)
    price_per_event = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    facilities = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(capacity__gt=0),
                name='hall_capacity_positive',
            ),
            models.CheckConstraint(
                condition=Q(price_per_event__gte=0),
                name='hall_price_nonnegative',
            ),
        ]

    def clean(self):
        super().clean()
        if self.service_id and self.service.category.code != Category.Code.FUNCTION_HALL:
            raise ValidationError({'service': 'Hall details require a function-hall service.'})

    def __str__(self):
        return f'Function hall details: {self.service}'
