from datetime import date, time, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from accounts.models import User
from bookings.models import Booking, Payment, Review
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


class Command(BaseCommand):
    help = 'Create idempotent development examples for all BookEase service categories.'

    @transaction.atomic
    def handle(self, *args, **options):
        categories = {}
        for code, name, description in [
            (Category.Code.BARBER_SHOP, 'Barber Shop', 'Barber shops and grooming services.'),
            (Category.Code.HOTEL, 'Hotel', 'Hotels and room reservations.'),
            (Category.Code.FUNCTION_HALL, 'Function Hall', 'Event venues and function halls.'),
        ]:
            categories[code], _ = Category.objects.update_or_create(
                code=code,
                defaults={'name': name, 'description': description},
            )

        barber = self._service(
            categories[Category.Code.BARBER_SHOP],
            'Northstar Barber Studio',
            'Appointment-led grooming and barber services.',
            '100 Market Street',
            'Portland',
            Decimal('30.00'),
            'barber/northstar/cover.jpg',
        )
        barber_details, _ = BarberDetails.objects.update_or_create(
            service=barber,
            defaults={
                'working_days': list(range(7)),
                'opening_time': time(9),
                'closing_time': time(18),
            },
        )
        offering, _ = BarberOffering.objects.update_or_create(
            details=barber_details,
            name='Classic haircut',
            defaults={
                'description': 'A consultation and classic haircut.',
                'duration_minutes': 30,
                'price': Decimal('30.00'),
            },
        )
        staff, _ = BarberStaff.objects.update_or_create(
            details=barber_details,
            full_name='Jordan Taylor',
            defaults={'is_available': True},
        )

        hotel = self._service(
            categories[Category.Code.HOTEL],
            'Harborlight Hotel',
            'A comfortable city hotel close to the waterfront.',
            '20 Harbor Avenue',
            'Portland',
            Decimal('145.00'),
            'hotel/harborlight/cover.jpg',
        )
        hotel_details, _ = HotelDetails.objects.get_or_create(service=hotel)
        room_type, _ = HotelRoomType.objects.update_or_create(
            details=hotel_details,
            room_type='Queen Room',
            defaults={
                'room_capacity': 2,
                'price_per_night': Decimal('145.00'),
                'total_rooms': 12,
            },
        )

        hall = self._service(
            categories[Category.Code.FUNCTION_HALL],
            'Willow Garden Hall',
            'An adaptable venue for weddings and private events.',
            '55 Garden Lane',
            'Portland',
            Decimal('2400.00'),
            'hall/willow-garden/cover.jpg',
        )
        hall_details, _ = FunctionHallDetails.objects.update_or_create(
            service=hall,
            defaults={
                'capacity': 180,
                'event_types': ['Wedding', 'Reception', 'Corporate event'],
                'price_per_event': Decimal('2400.00'),
                'facilities': ['Accessible entrance', 'Parking', 'Catering kitchen'],
            },
        )

        customer = User.objects.filter(email='dev.customer@bookease.local').first()
        if customer is None:
            customer = User.objects.create_user(
                email='dev.customer@bookease.local',
                full_name='BookEase Sample Customer',
                phone_number='+1-555-0100',
                role=User.Role.CUSTOMER,
                account_status=User.AccountStatus.ACTIVE,
            )

        today = date.today()
        barber_booking = self._booking(
            customer=customer,
            service=barber,
            category=Category.Code.BARBER_SHOP,
            start_date=today + timedelta(days=1),
            start_time=time(11),
            end_time=time(11, 30),
            number_of_guests=1,
            total_price=offering.price,
            currency=barber.currency,
            barber_offering=offering,
            barber_staff=staff,
        )
        hotel_start = today + timedelta(days=2)
        hotel_booking = self._booking(
            customer=customer,
            service=hotel,
            category=Category.Code.HOTEL,
            start_date=hotel_start,
            end_date=hotel_start + timedelta(days=2),
            number_of_guests=2,
            total_price=room_type.price_per_night * 2,
            currency=hotel.currency,
            hotel_room_type=room_type,
        )
        event_date = today + timedelta(days=7)
        hall_booking = self._booking(
            customer=customer,
            service=hall,
            category=Category.Code.FUNCTION_HALL,
            start_date=event_date,
            end_date=event_date,
            start_time=time(17),
            end_time=time(23),
            number_of_guests=120,
            total_price=hall_details.price_per_event,
            currency=hall.currency,
            event_type='Wedding',
        )

        for booking in [barber_booking, hotel_booking, hall_booking]:
            Payment.objects.get_or_create(
                booking=booking,
                status=Payment.Status.PENDING,
                defaults={
                    'amount': booking.total_price,
                    'currency': booking.currency,
                },
            )

        for service, rating, review_text in [
            (barber, 5, 'Friendly service and an easy appointment experience.'),
            (hotel, 5, 'Comfortable rooms and a smooth, welcoming check-in.'),
            (hall, 4, 'A spacious venue with helpful staff and great event facilities.'),
        ]:
            Review.objects.get_or_create(
                customer=customer,
                service=service,
                defaults={
                    'rating': rating,
                    'review': review_text,
                },
            )

        self.stdout.write(
            self.style.SUCCESS(
                'Sample barber shop, hotel, function hall, customer, bookings, payments, and review are ready.'
            )
        )

    @staticmethod
    def _service(category, name, description, address, city, price, image_key):
        service, _ = Service.objects.update_or_create(
            category=category,
            business_name=name,
            city=city,
            defaults={
                'description': description,
                'address': address,
                'price': price,
                'currency': 'USD',
                'time_zone': 'America/Los_Angeles',
                'contact_name': 'BookEase Demo Team',
                'contact_email': 'hello@example.com',
                'contact_phone': '+1-555-0101',
                'availability_status': Service.AvailabilityStatus.AVAILABLE,
            },
        )
        ServiceImage.objects.get_or_create(
            service=service,
            sort_order=0,
            defaults={
                'storage_key': image_key,
                'alt_text': f'{name} cover image',
            },
        )
        return service

    @staticmethod
    def _booking(
        *,
        customer,
        service,
        category,
        start_date,
        total_price,
        currency,
        number_of_guests,
        end_date=None,
        start_time=None,
        end_time=None,
        barber_offering=None,
        barber_staff=None,
        hotel_room_type=None,
        event_type='',
    ):
        lookup = {
            'customer': customer,
            'service': service,
            'booking_category': category,
            'start_date': start_date,
            'start_time': start_time,
        }
        booking, created = Booking.objects.get_or_create(
            **lookup,
            defaults={
                'end_date': end_date,
                'end_time': end_time,
                'time_zone': service.time_zone,
                'number_of_guests': number_of_guests,
                'total_price': total_price,
                'currency': currency,
                'barber_offering': barber_offering,
                'barber_staff': barber_staff,
                'hotel_room_type': hotel_room_type,
                'event_type': event_type,
            },
        )
        if not created and booking.time_zone != service.time_zone:
            booking.time_zone = service.time_zone
            booking.save(update_fields=['time_zone', 'updated_at'])
        return booking
