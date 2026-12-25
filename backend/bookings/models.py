import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from django.db.models import F, Q

from services_app.models import Category, Service, validate_time_zone


class Booking(models.Model):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        CONFIRMED = 'CONFIRMED', 'Confirmed'
        REJECTED = 'REJECTED', 'Rejected'
        CANCELLED = 'CANCELLED', 'Cancelled'
        COMPLETED = 'COMPLETED', 'Completed'

    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='bookings',
    )
    service = models.ForeignKey(Service, on_delete=models.PROTECT, related_name='bookings')
    booking_category = models.CharField(max_length=24, choices=Category.Code.choices)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    time_zone = models.CharField(
        max_length=64,
        default='UTC',
        validators=[validate_time_zone],
    )
    number_of_guests = models.PositiveSmallIntegerField(default=1)
    rooms_reserved = models.PositiveSmallIntegerField(default=1)
    barber_offering = models.ForeignKey(
        'services_app.BarberOffering',
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name='bookings',
    )
    barber_staff = models.ForeignKey(
        'services_app.BarberStaff',
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name='bookings',
    )
    hotel_room_type = models.ForeignKey(
        'services_app.HotelRoomType',
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name='bookings',
    )
    event_type = models.CharField(max_length=100, blank=True)
    total_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    currency = models.CharField(max_length=3, default='USD')
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='confirmed_bookings',
    )
    confirmed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['customer', '-created_at'], name='booking_customer_date_idx'),
            models.Index(
                fields=['service', 'status', 'start_date'],
                name='booking_service_time_idx',
            ),
            models.Index(
                fields=['booking_category', 'status', 'start_date'],
                name='booking_category_time_idx',
            ),
            models.Index(
                fields=['barber_staff', 'status', 'start_date'],
                name='booking_barber_time_idx',
            ),
            models.Index(
                fields=['hotel_room_type', 'status', 'start_date'],
                name='booking_room_time_idx',
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(end_date__isnull=True) | Q(end_date__gte=F('start_date')),
                name='booking_dates_ordered',
            ),
            models.CheckConstraint(
                condition=Q(number_of_guests__gt=0),
                name='booking_guests_positive',
            ),
            models.CheckConstraint(
                condition=Q(rooms_reserved__gt=0),
                name='booking_rooms_positive',
            ),
            models.CheckConstraint(
                condition=Q(total_price__gte=0),
                name='booking_total_nonnegative',
            ),
            models.CheckConstraint(
                condition=Q(
                    booking_category__in=[
                        Category.Code.BARBER_SHOP,
                        Category.Code.HOTEL,
                        Category.Code.FUNCTION_HALL,
                    ],
                ),
                name='booking_category_valid',
            ),
            models.CheckConstraint(
                condition=Q(
                    status__in=['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'],
                ),
                name='booking_status_valid',
            ),
            models.CheckConstraint(
                condition=~Q(booking_category=Category.Code.HOTEL)
                | (
                    Q(end_date__isnull=False)
                    & Q(end_date__gt=F('start_date'))
                    & Q(start_time__isnull=True)
                    & Q(end_time__isnull=True)
                    & Q(barber_offering__isnull=True)
                    & Q(barber_staff__isnull=True)
                    & Q(hotel_room_type__isnull=False)
                ),
                name='hotel_booking_dates_valid',
            ),
            models.CheckConstraint(
                condition=~Q(booking_category=Category.Code.BARBER_SHOP)
                | (
                    Q(start_time__isnull=False)
                    & Q(end_time__isnull=False)
                    & Q(end_time__gt=F('start_time'))
                    & (Q(end_date__isnull=True) | Q(end_date=F('start_date')))
                    & Q(barber_offering__isnull=False)
                    & Q(barber_staff__isnull=False)
                    & Q(hotel_room_type__isnull=True)
                ),
                name='barber_booking_times_valid',
            ),
            models.CheckConstraint(
                condition=~Q(booking_category=Category.Code.BARBER_SHOP)
                | Q(number_of_guests=1),
                name='barber_booking_one_guest',
            ),
            models.CheckConstraint(
                condition=~Q(
                    booking_category__in=[
                        Category.Code.BARBER_SHOP,
                        Category.Code.FUNCTION_HALL,
                    ],
                )
                | Q(rooms_reserved=1),
                name='nonhotel_booking_one_room',
            ),
            models.CheckConstraint(
                condition=~Q(booking_category=Category.Code.FUNCTION_HALL)
                | (
                    Q(end_date__isnull=False)
                    & Q(start_time__isnull=False)
                    & Q(end_time__isnull=False)
                    & Q(barber_offering__isnull=True)
                    & Q(barber_staff__isnull=True)
                    & Q(hotel_room_type__isnull=True)
                    & (
                        Q(end_date__gt=F('start_date'))
                        | (
                            Q(end_date=F('start_date'))
                            & Q(end_time__gt=F('start_time'))
                        )
                    )
                ),
                name='hall_booking_interval_valid',
            ),
        ]

    def clean(self):
        super().clean()
        errors = {}
        if self.service_id and self.booking_category != self.service.category.code:
            errors['booking_category'] = 'Booking category must match the selected service.'
        if self.end_date and self.end_date < self.start_date:
            errors['end_date'] = 'End date cannot be before start date.'
        if (
            self.booking_category != Category.Code.HOTEL
            and self.rooms_reserved != 1
        ):
            errors['rooms_reserved'] = 'Only hotel bookings can reserve multiple rooms.'
        if self.booking_category == Category.Code.BARBER_SHOP:
            if self.number_of_guests != 1:
                errors['number_of_guests'] = 'Create one barber appointment per customer.'
            if self.end_date and self.end_date != self.start_date:
                errors['end_date'] = 'Barber appointments must be on a single day.'
            if not self.start_time or not self.end_time:
                errors['start_time'] = 'Barber appointments require a start and end time.'
            elif self.end_date in (None, self.start_date) and self.end_time <= self.start_time:
                errors['end_time'] = 'End time must be after start time.'
            if not self.barber_offering_id or not self.barber_staff_id:
                errors['barber_staff'] = 'Select a barber and service offering.'
            if self.hotel_room_type_id:
                errors['hotel_room_type'] = 'Barber bookings cannot select a hotel room.'
        elif self.booking_category == Category.Code.HOTEL:
            if not self.end_date or self.end_date <= self.start_date:
                errors['end_date'] = 'Hotel check-out must be after check-in.'
            if self.start_time or self.end_time:
                errors['start_time'] = 'Hotel reservations use dates, not appointment times.'
            if not self.hotel_room_type_id:
                errors['hotel_room_type'] = 'Select a hotel room type.'
            if self.barber_offering_id or self.barber_staff_id:
                errors['barber_staff'] = 'Hotel bookings cannot select barber resources.'
        elif self.booking_category == Category.Code.FUNCTION_HALL:
            if not self.end_date:
                errors['end_date'] = 'Function hall bookings require an end date.'
            if not self.start_time or not self.end_time:
                errors['start_time'] = 'Function hall bookings require start and end times.'
            elif self.end_date and self.end_date == self.start_date and self.end_time <= self.start_time:
                errors['end_time'] = 'End time must be after start time.'
            if self.hotel_room_type_id or self.barber_offering_id or self.barber_staff_id:
                errors['event_type'] = 'Function hall bookings cannot select other category resources.'
        if self.currency and (len(self.currency) != 3 or not self.currency.isalpha()):
            errors['currency'] = 'Use a three-letter currency code.'
        if self.currency:
            self.currency = self.currency.upper()
        if self.time_zone:
            validate_time_zone(self.time_zone)
        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f'{self.reference} ({self.status})'


class Payment(models.Model):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        SUCCEEDED = 'SUCCEEDED', 'Succeeded'
        FAILED = 'FAILED', 'Failed'
        REFUNDED = 'REFUNDED', 'Refunded'

    booking = models.ForeignKey(Booking, on_delete=models.PROTECT, related_name='payments')
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    currency = models.CharField(max_length=3, default='USD')
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    transaction_reference = models.CharField(
        max_length=160,
        unique=True,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['booking', 'status'], name='payment_booking_status_idx'),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gte=0), name='payment_amount_nonnegative'),
            models.CheckConstraint(
                condition=Q(status__in=['PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED']),
                name='payment_status_valid',
            ),
        ]

    def clean(self):
        super().clean()
        if self.currency and (len(self.currency) != 3 or not self.currency.isalpha()):
            raise ValidationError({'currency': 'Use a three-letter currency code.'})
        if self.currency:
            self.currency = self.currency.upper()
        if self.booking_id and self.currency != self.booking.currency:
            raise ValidationError({'currency': 'Payment currency must match the booking currency.'})

    def __str__(self):
        return f'{self.booking.reference}: {self.amount} {self.currency}'


class Review(models.Model):
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='reviews',
    )
    service = models.ForeignKey(Service, on_delete=models.PROTECT, related_name='reviews')
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    review = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['customer', 'service'],
                name='review_customer_service_unique',
            ),
            models.CheckConstraint(
                condition=Q(rating__gte=1) & Q(rating__lte=5),
                name='review_rating_between_1_5',
            ),
        ]
        indexes = [
            models.Index(fields=['service', '-created_at'], name='review_service_date_idx'),
        ]

    def clean(self):
        super().clean()
        if self.customer_id and self.customer.role != 'CUSTOMER':
            raise ValidationError({'customer': 'Only customers can submit reviews.'})

    def __str__(self):
        return f'{self.rating}/5 for {self.service}'
