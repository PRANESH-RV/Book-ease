from datetime import datetime, time, timedelta, timezone as datetime_timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from bookings.models import Booking
from bookings.notifications import send_booking_confirmation_email
from services_app.models import (
    BarberDetails,
    BarberOffering,
    BarberStaff,
    Category,
    FunctionHallDetails,
    HotelRoomType,
    Service,
)


def _booking_interval(booking):
    if booking.booking_category == Category.Code.HOTEL:
        return (
            _local_time_as_utc(booking, booking.start_date, time.min),
            _local_time_as_utc(booking, booking.end_date, time.min),
        )

    end_date = booking.end_date or booking.start_date
    if not booking.start_time or not booking.end_time:
        raise ValidationError('Timed bookings require start and end times.')
    return (
        _local_time_as_utc(booking, booking.start_date, booking.start_time),
        _local_time_as_utc(booking, end_date, booking.end_time),
    )


def _local_time_as_utc(booking, local_date, local_time):
    local_value = datetime.combine(local_date, local_time)
    zone = ZoneInfo(booking.time_zone)
    valid_values = []
    for fold in (0, 1):
        candidate = local_value.replace(tzinfo=zone, fold=fold)
        round_trip = candidate.astimezone(datetime_timezone.utc).astimezone(zone)
        if round_trip.replace(tzinfo=None) == local_value:
            valid_values.append(candidate)

    offsets = {candidate.utcoffset() for candidate in valid_values}
    if not valid_values:
        raise ValidationError('The selected local time does not exist because of a clock change.')
    if len(offsets) > 1:
        raise ValidationError('The selected local time is ambiguous because of a clock change.')
    return valid_values[0].astimezone(datetime_timezone.utc).replace(tzinfo=None)


def _overlapping_confirmed_bookings(booking, resource_filter, *, lock=False):
    last_date = booking.end_date or booking.start_date
    # Service time zones may change; timezone offsets can differ by up to 26 hours.
    date_margin = timedelta(days=2)
    queryset = Booking.objects.filter(
        status=Booking.Status.CONFIRMED,
        start_date__lte=last_date + date_margin,
    ).filter(
        Q(end_date__isnull=True)
        | Q(end_date__gte=booking.start_date - date_margin),
        **resource_filter,
    )
    if lock:
        queryset = queryset.select_for_update()
    requested_start, requested_end = _booking_interval(booking)
    return [
        existing
        for existing in queryset
        if _intervals_overlap(requested_start, requested_end, *_booking_interval(existing))
    ]


def _intervals_overlap(first_start, first_end, second_start, second_end):
    return first_start < second_end and second_start < first_end


def _validate_barber_booking(booking, *, lock=False):
    try:
        details_query = BarberDetails.objects
        if lock:
            details_query = details_query.select_for_update()
        details = details_query.get(service_id=booking.service_id)
    except BarberDetails.DoesNotExist as exc:
        raise ValidationError('This barber shop has no schedule configured.') from exc

    offering_query = BarberOffering.objects
    staff_query = BarberStaff.objects
    if lock:
        offering_query = offering_query.select_for_update()
        staff_query = staff_query.select_for_update()
    offering = offering_query.get(pk=booking.barber_offering_id)
    staff = staff_query.get(pk=booking.barber_staff_id)
    if offering.details_id != details.pk or staff.details_id != details.pk:
        raise ValidationError('The selected offering and barber must belong to this shop.')
    if not staff.is_available:
        raise ValidationError({'barber_staff': 'The selected barber is unavailable.'})
    if booking.start_date.weekday() not in details.working_days:
        raise ValidationError({'start_date': 'The shop is closed on the selected day.'})
    if (
        booking.start_time < details.opening_time
        or booking.end_time > details.closing_time
    ):
        raise ValidationError('The appointment is outside the shop opening hours.')

    interval_start, interval_end = _booking_interval(booking)
    if (
        interval_end - interval_start != timedelta(minutes=offering.duration_minutes)
        or (booking.end_date and booking.end_date != booking.start_date)
    ):
        raise ValidationError({'end_time': 'Appointment duration must match the selected offering.'})

    conflicts = _overlapping_confirmed_bookings(
        booking,
        {'barber_staff_id': staff.pk},
        lock=lock,
    )
    if conflicts:
        raise ValidationError('The selected barber already has a booking at that time.')
    return offering.price


def _validate_hotel_booking(booking, *, lock=False):
    room_type_query = HotelRoomType.objects
    if lock:
        room_type_query = room_type_query.select_for_update()
    room_type = room_type_query.get(pk=booking.hotel_room_type_id)
    if room_type.details.service_id != booking.service_id:
        raise ValidationError('The selected room type does not belong to this hotel.')
    if booking.number_of_guests > room_type.room_capacity * booking.rooms_reserved:
        raise ValidationError({'number_of_guests': 'Guest count exceeds the selected room capacity.'})

    available_rooms = _available_hotel_rooms(booking, room_type, lock=lock)
    if available_rooms < booking.rooms_reserved:
        raise ValidationError('There are not enough rooms available for those dates.')

    nights = (booking.end_date - booking.start_date).days
    return room_type.price_per_night * nights * booking.rooms_reserved


def _available_hotel_rooms(booking, room_type, *, lock=False):
    conflicts = _overlapping_confirmed_bookings(
        booking,
        {'hotel_room_type_id': room_type.pk},
        lock=lock,
    )
    rooms_in_use = sum(existing.rooms_reserved for existing in conflicts)
    return max(0, room_type.total_rooms - rooms_in_use)


def _validate_hall_booking(booking, *, lock=False):
    _validate_hall_booking_duration(booking)

    try:
        details_query = FunctionHallDetails.objects
        if lock:
            details_query = details_query.select_for_update()
        details = details_query.get(service_id=booking.service_id)
    except FunctionHallDetails.DoesNotExist as exc:
        raise ValidationError('This function hall has no event details configured.') from exc

    if booking.number_of_guests > details.capacity:
        raise ValidationError({'number_of_guests': 'Guest count exceeds hall capacity.'})
    if details.event_types and booking.event_type not in details.event_types:
        raise ValidationError({'event_type': 'This event type is not supported by the hall.'})
    conflicts = _overlapping_confirmed_bookings(
        booking,
        {'service_id': booking.service_id},
        lock=lock,
    )
    if conflicts:
        raise ValidationError('The function hall already has a booking at that time.')
    return details.price_per_event


def _validate_booking_start(booking):
    now_local = timezone.now().astimezone(ZoneInfo(booking.time_zone))
    if booking.start_date < now_local.date():
        raise ValidationError({'start_date': 'Bookings cannot start in the past.'})
    if (
        booking.start_date == now_local.date()
        and booking.start_time
        and booking.start_time <= now_local.time().replace(tzinfo=None)
    ):
        raise ValidationError({'start_time': 'The selected appointment time has passed.'})


def _validate_availability(booking, *, lock=False):
    _validate_booking_start(booking)

    if booking.booking_category == Category.Code.BARBER_SHOP:
        return _validate_barber_booking(booking, lock=lock)
    if booking.booking_category == Category.Code.HOTEL:
        return _validate_hotel_booking(booking, lock=lock)
    if booking.booking_category == Category.Code.FUNCTION_HALL:
        return _validate_hall_booking(booking, lock=lock)
    raise ValidationError({'booking_category': 'Unsupported booking category.'})


def get_barber_available_slots(*, service, start_date, barber_offering, barber_staff=None):
    if service.availability_status != Service.AvailabilityStatus.AVAILABLE:
        raise ValidationError({'service': 'This service is not currently available.'})
    if service.category.code != Category.Code.BARBER_SHOP:
        raise ValidationError({'service': 'Choose a barber shop for appointment slots.'})
    try:
        details = BarberDetails.objects.get(service_id=service.pk)
    except BarberDetails.DoesNotExist as exc:
        raise ValidationError('This barber shop has no schedule configured.') from exc
    if barber_offering.details_id != details.pk:
        raise ValidationError({'barber_offering': 'Choose a service offered by this shop.'})
    if start_date < timezone.now().astimezone(ZoneInfo(service.time_zone)).date():
        raise ValidationError({'start_date': 'Bookings cannot start in the past.'})
    if start_date.weekday() not in details.working_days:
        return []

    staff_members = BarberStaff.objects.filter(details_id=details.pk, is_available=True)
    if barber_staff:
        if barber_staff.details_id != details.pk:
            raise ValidationError({'barber_staff': 'Choose a barber from this shop.'})
        staff_members = staff_members.filter(pk=barber_staff.pk)

    duration = timedelta(minutes=barber_offering.duration_minutes)
    closing = datetime.combine(start_date, details.closing_time)
    slot_start = datetime.combine(start_date, details.opening_time)
    available_slots = []
    while slot_start + duration <= closing:
        slot_end = slot_start + duration
        for staff_member in staff_members:
            booking = Booking(
                service=service,
                booking_category=Category.Code.BARBER_SHOP,
                start_date=start_date,
                end_date=start_date,
                start_time=slot_start.time(),
                end_time=slot_end.time(),
                time_zone=service.time_zone,
                barber_offering=barber_offering,
                barber_staff=staff_member,
            )
            try:
                _validate_availability(booking)
            except ValidationError:
                continue
            available_slots.append({
                'start_time': slot_start.time().isoformat(timespec='minutes'),
                'end_time': slot_end.time().isoformat(timespec='minutes'),
                'barber_staff': staff_member.pk,
                'barber_staff_name': staff_member.full_name,
                'price': str(barber_offering.price),
            })
        slot_start += duration
    return available_slots


def get_hotel_availability(
    *,
    service,
    start_date,
    end_date,
    hotel_room_type,
    rooms_reserved,
    number_of_guests,
):
    if service.availability_status != Service.AvailabilityStatus.AVAILABLE:
        raise ValidationError({'service': 'This service is not currently available.'})
    if service.category.code != Category.Code.HOTEL:
        raise ValidationError({'service': 'Choose a hotel to check room availability.'})
    if hotel_room_type.details.service_id != service.pk:
        raise ValidationError({'hotel_room_type': 'Choose a room type from this hotel.'})
    if end_date <= start_date:
        raise ValidationError({'end_date': 'Check-out must be after check-in.'})
    if number_of_guests > hotel_room_type.room_capacity * rooms_reserved:
        raise ValidationError({'number_of_guests': 'Guest count exceeds the selected room capacity.'})

    booking = Booking(
        service=service,
        booking_category=Category.Code.HOTEL,
        start_date=start_date,
        end_date=end_date,
        time_zone=service.time_zone,
        number_of_guests=number_of_guests,
        rooms_reserved=rooms_reserved,
        hotel_room_type=hotel_room_type,
    )
    _validate_booking_start(booking)
    available_rooms = _available_hotel_rooms(booking, hotel_room_type)
    nights = (end_date - start_date).days
    return {
        'available': available_rooms >= rooms_reserved,
        'available_rooms': available_rooms,
        'nights': nights,
        'total_price': str(hotel_room_type.price_per_night * nights * rooms_reserved),
        'currency': service.currency,
    }


def get_function_hall_availability(
    *,
    service,
    start_date,
    start_time,
    duration_minutes,
    number_of_guests,
    event_type,
):
    if service.availability_status != Service.AvailabilityStatus.AVAILABLE:
        raise ValidationError({'service': 'This service is not currently available.'})
    if service.category.code != Category.Code.FUNCTION_HALL:
        raise ValidationError({'service': 'Choose a function hall to check event availability.'})
    try:
        details = FunctionHallDetails.objects.get(service_id=service.pk)
    except FunctionHallDetails.DoesNotExist as exc:
        raise ValidationError('This function hall has no event details configured.') from exc
    if number_of_guests > details.capacity:
        raise ValidationError({'number_of_guests': 'Guest count exceeds hall capacity.'})
    if details.event_types and event_type not in details.event_types:
        raise ValidationError({'event_type': 'This event type is not supported by the hall.'})

    end = datetime.combine(start_date, start_time) + timedelta(minutes=duration_minutes)
    booking = Booking(
        service=service,
        booking_category=Category.Code.FUNCTION_HALL,
        start_date=start_date,
        end_date=end.date(),
        start_time=start_time,
        end_time=end.time(),
        time_zone=service.time_zone,
        number_of_guests=number_of_guests,
        event_type=event_type,
    )
    _validate_hall_booking_duration(booking)
    _validate_booking_start(booking)
    _booking_interval(booking)
    conflicts = _overlapping_confirmed_bookings(booking, {'service_id': service.pk})
    return {
        'available': not conflicts,
        'capacity': details.capacity,
        'duration_minutes': duration_minutes,
        'end_date': end.date().isoformat(),
        'end_time': end.time().isoformat(timespec='minutes'),
        'total_price': str(details.price_per_event),
        'currency': service.currency,
    }


def _validate_hall_booking_duration(booking):
    event_end_date = booking.end_date or booking.start_date
    duration = (
        datetime.combine(event_end_date, booking.end_time)
        - datetime.combine(booking.start_date, booking.start_time)
    )
    if duration <= timedelta(0) or duration > timedelta(hours=24):
        raise ValidationError({'end_time': 'Event duration must be between 1 minute and 24 hours.'})


@transaction.atomic
def create_booking(
    *,
    customer,
    service,
    booking_category,
    start_date,
    number_of_guests=1,
    end_date=None,
    start_time=None,
    end_time=None,
    barber_offering=None,
    barber_staff=None,
    hotel_room_type=None,
    rooms_reserved=1,
    event_type='',
):
    if customer.role != User.Role.CUSTOMER or not customer.is_active:
        raise PermissionDenied('An active customer account is required to book.')

    try:
        service = Service.objects.select_for_update().select_related('category').get(pk=service.pk)
    except Service.DoesNotExist as exc:
        raise ValidationError({'service': 'This service is no longer available.'}) from exc
    if service.availability_status != Service.AvailabilityStatus.AVAILABLE:
        raise ValidationError({'service': 'This service is not currently available.'})
    if booking_category != service.category.code:
        raise ValidationError({'booking_category': 'Booking category must match the selected service.'})

    booking = Booking(
        customer=customer,
        service=service,
        booking_category=booking_category,
        start_date=start_date,
        end_date=end_date,
        start_time=start_time,
        end_time=end_time,
        number_of_guests=number_of_guests,
        rooms_reserved=rooms_reserved,
        barber_offering=barber_offering,
        barber_staff=barber_staff,
        hotel_room_type=hotel_room_type,
        time_zone=service.time_zone,
        event_type=event_type,
        total_price=Decimal('0.00'),
        currency=service.currency,
    )

    if booking_category == Category.Code.BARBER_SHOP:
        if not barber_offering or not barber_staff or not start_time:
            raise ValidationError('Choose an offering, barber, and appointment start time.')
        try:
            BarberDetails.objects.select_for_update().get(service_id=service.pk)
            barber_offering = BarberOffering.objects.select_for_update().get(pk=barber_offering.pk)
            barber_staff = BarberStaff.objects.select_for_update().get(pk=barber_staff.pk)
        except (BarberDetails.DoesNotExist, BarberOffering.DoesNotExist, BarberStaff.DoesNotExist) as exc:
            raise ValidationError('The selected barber or service is no longer available.') from exc
        booking.barber_offering = barber_offering
        booking.barber_staff = barber_staff
        appointment_start = _local_time_as_utc(booking, start_date, start_time)
        appointment_end = appointment_start + timedelta(
            minutes=barber_offering.duration_minutes,
        )
        local_end = appointment_end.replace(
            tzinfo=datetime_timezone.utc,
        ).astimezone(ZoneInfo(service.time_zone))
        if local_end.date() != start_date:
            raise ValidationError({'start_time': 'This offering cannot extend past closing midnight.'})
        end_time = local_end.time()
        booking.end_date = start_date
        booking.end_time = end_time
    elif booking_category == Category.Code.HOTEL:
        if not hotel_room_type or not end_date:
            raise ValidationError('Choose a room type and check-out date.')
        try:
            hotel_room_type = HotelRoomType.objects.select_for_update().get(pk=hotel_room_type.pk)
        except HotelRoomType.DoesNotExist as exc:
            raise ValidationError({'hotel_room_type': 'The selected room type is no longer available.'}) from exc
        booking.hotel_room_type = hotel_room_type
    elif booking_category == Category.Code.FUNCTION_HALL:
        if not end_date or not start_time or not booking.end_time:
            raise ValidationError('Choose an event date range and start and end times.')
    else:
        raise ValidationError({'booking_category': 'Unsupported booking category.'})

    booking.full_clean()
    booking.total_price = _validate_availability(booking, lock=True)
    booking.status = Booking.Status.CONFIRMED
    booking.confirmed_at = timezone.now()
    booking.full_clean()
    booking.save()
    transaction.on_commit(
        lambda booking_id=booking.pk: send_booking_confirmation_email(booking_id),
    )
    return booking


@transaction.atomic
def confirm_booking(*, booking_id, actor):
    if actor.role != User.Role.ADMIN or not actor.is_active:
        raise PermissionDenied('An active administrator account is required to confirm bookings.')

    booking = Booking.objects.select_for_update().get(pk=booking_id)
    if booking.status != Booking.Status.PENDING:
        raise ValidationError({'status': 'Only pending bookings can be confirmed.'})
    service = Service.objects.select_for_update().get(pk=booking.service_id)
    if service.availability_status != Service.AvailabilityStatus.AVAILABLE:
        raise ValidationError({'service': 'This service is not currently available.'})
    if service.category.code != booking.booking_category:
        raise ValidationError({'service': 'The service category changed after this booking was created.'})
    if not booking.customer.is_active:
        raise ValidationError({'customer': 'The customer account is not active.'})

    _validate_availability(booking, lock=True)
    booking.status = Booking.Status.CONFIRMED
    booking.confirmed_by = actor
    booking.confirmed_at = timezone.now()
    booking.save(update_fields=['status', 'confirmed_by', 'confirmed_at', 'updated_at'])
    transaction.on_commit(
        lambda booking_id=booking.pk: send_booking_confirmation_email(booking_id),
    )
    return booking
