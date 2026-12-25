from concurrent.futures import ThreadPoolExecutor
from datetime import date, time, timedelta
from decimal import Decimal
from threading import Barrier

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import close_old_connections
from django.test import TestCase, TransactionTestCase, skipUnlessDBFeature

from accounts.models import User
from bookings.models import Booking
from bookings.services import confirm_booking, create_booking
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


class BookingConfirmationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.customer = User.objects.create_user(
            'customer@example.test',
            'Sample Customer',
        )
        cls.admin = User.objects.create_user(
            'admin@example.test',
            'Sample Administrator',
            role=User.Role.ADMIN,
            is_staff=True,
        )

        barber_category = Category.objects.create(
            code=Category.Code.BARBER_SHOP,
            name='Barber Shop',
        )
        cls.barber_service = Service.objects.create(
            category=barber_category,
            business_name='Test Barber',
            description='Test shop',
            address='1 Test Street',
            city='Test City',
            price=Decimal('25.00'),
        )
        cls.barber_details = BarberDetails.objects.create(
            service=cls.barber_service,
            working_days=list(range(7)),
            opening_time=time(9),
            closing_time=time(18),
        )
        cls.offering = BarberOffering.objects.create(
            details=cls.barber_details,
            name='Haircut',
            duration_minutes=30,
            price=Decimal('25.00'),
        )
        cls.staff = BarberStaff.objects.create(
            details=cls.barber_details,
            full_name='Sample Barber',
        )

        hotel_category = Category.objects.create(
            code=Category.Code.HOTEL,
            name='Hotel',
        )
        cls.hotel_service = Service.objects.create(
            category=hotel_category,
            business_name='Test Hotel',
            description='Test hotel',
            address='2 Test Street',
            city='Test City',
            price=Decimal('100.00'),
        )
        hotel_details = HotelDetails.objects.create(service=cls.hotel_service)
        cls.room_type = HotelRoomType.objects.create(
            details=hotel_details,
            room_type='Standard',
            room_capacity=2,
            price_per_night=Decimal('100.00'),
            total_rooms=2,
        )

        hall_category = Category.objects.create(
            code=Category.Code.FUNCTION_HALL,
            name='Function Hall',
        )
        cls.hall_service = Service.objects.create(
            category=hall_category,
            business_name='Test Hall',
            description='Test hall',
            address='3 Test Street',
            city='Test City',
            price=Decimal('500.00'),
        )
        FunctionHallDetails.objects.create(
            service=cls.hall_service,
            capacity=100,
            event_types=['Wedding'],
            price_per_event=Decimal('500.00'),
            facilities=['Parking'],
        )

    def test_creation_confirms_barber_appointment_and_rejects_overlap(self):
        appointment_date = date.today() + timedelta(days=7)
        first = create_booking(
            customer=self.customer,
            service=self.barber_service,
            booking_category=Category.Code.BARBER_SHOP,
            start_date=appointment_date,
            start_time=time(10),
            barber_offering=self.offering,
            barber_staff=self.staff,
        )
        self.assertEqual(first.status, Booking.Status.CONFIRMED)
        self.assertIsNotNone(first.confirmed_at)
        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.barber_service,
                booking_category=Category.Code.BARBER_SHOP,
                start_date=appointment_date,
                start_time=time(10, 15),
                barber_offering=self.offering,
                barber_staff=self.staff,
            )

    def test_creation_enforces_hotel_inventory_and_calculates_night_price(self):
        check_in = date.today() + timedelta(days=10)
        check_out = check_in + timedelta(days=2)
        bookings = [
            create_booking(
                customer=self.customer,
                service=self.hotel_service,
                booking_category=Category.Code.HOTEL,
                start_date=check_in,
                end_date=check_out,
                number_of_guests=2,
                hotel_room_type=self.room_type,
            )
            for _ in range(2)
        ]

        self.assertEqual(bookings[0].total_price, Decimal('200.00'))
        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.hotel_service,
                booking_category=Category.Code.HOTEL,
                start_date=check_in,
                end_date=check_out,
                number_of_guests=2,
                hotel_room_type=self.room_type,
            )

    def test_creation_confirms_hall_event_and_rejects_overlap(self):
        event_date = date.today() + timedelta(days=14)
        first = create_booking(
            customer=self.customer,
            service=self.hall_service,
            booking_category=Category.Code.FUNCTION_HALL,
            start_date=event_date,
            end_date=event_date,
            start_time=time(17),
            end_time=time(22),
            number_of_guests=80,
            event_type='Wedding',
        )
        self.assertEqual(first.total_price, Decimal('500.00'))
        self.assertEqual(first.status, Booking.Status.CONFIRMED)
        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.hall_service,
                booking_category=Category.Code.FUNCTION_HALL,
                start_date=event_date,
                end_date=event_date,
                start_time=time(18),
                end_time=time(23),
                number_of_guests=80,
                event_type='Wedding',
            )

    def test_hotel_check_out_must_follow_check_in(self):
        check_in = date.today() + timedelta(days=20)
        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.hotel_service,
                booking_category=Category.Code.HOTEL,
                start_date=check_in,
                end_date=check_in,
                number_of_guests=1,
                hotel_room_type=self.room_type,
            )

    def test_past_booking_date_is_rejected(self):
        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.hall_service,
                booking_category=Category.Code.FUNCTION_HALL,
                start_date=date.today() - timedelta(days=1),
                end_date=date.today() - timedelta(days=1),
                start_time=time(17),
                end_time=time(18),
                number_of_guests=20,
                event_type='Wedding',
            )

    def test_function_hall_guest_capacity_and_supported_event_are_validated(self):
        event_date = date.today() + timedelta(days=22)
        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.hall_service,
                booking_category=Category.Code.FUNCTION_HALL,
                start_date=event_date,
                end_date=event_date,
                start_time=time(17),
                end_time=time(18),
                number_of_guests=101,
                event_type='Wedding',
            )
        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.hall_service,
                booking_category=Category.Code.FUNCTION_HALL,
                start_date=event_date,
                end_date=event_date,
                start_time=time(17),
                end_time=time(18),
                number_of_guests=20,
                event_type='Unsupported event',
            )

    def test_function_hall_duration_cannot_exceed_24_hours(self):
        event_date = date.today() + timedelta(days=22)
        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.hall_service,
                booking_category=Category.Code.FUNCTION_HALL,
                start_date=event_date,
                end_date=event_date + timedelta(days=1),
                start_time=time(17),
                end_time=time(17, 30),
                number_of_guests=20,
                event_type='Wedding',
            )

    def test_nonexistent_local_clock_time_is_rejected(self):
        self.barber_service.time_zone = 'America/Los_Angeles'
        self.barber_service.save(update_fields=['time_zone', 'updated_at'])

        with self.assertRaises(ValidationError):
            create_booking(
                customer=self.customer,
                service=self.barber_service,
                booking_category=Category.Code.BARBER_SHOP,
                start_date=date(2027, 3, 14),
                start_time=time(2, 30),
                barber_offering=self.offering,
                barber_staff=self.staff,
            )

    def test_only_an_active_administrator_can_confirm(self):
        booking = create_booking(
            customer=self.customer,
            service=self.hall_service,
            booking_category=Category.Code.FUNCTION_HALL,
            start_date=date.today() + timedelta(days=21),
            end_date=date.today() + timedelta(days=21),
            start_time=time(17),
            end_time=time(18),
            number_of_guests=20,
            event_type='Wedding',
        )
        booking.status = Booking.Status.PENDING
        booking.confirmed_at = None
        booking.save(update_fields=['status', 'confirmed_at', 'updated_at'])

        with self.assertRaises(PermissionDenied):
            confirm_booking(booking_id=booking.pk, actor=self.customer)


class ConcurrentBookingTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.customer = User.objects.create_user(
            'concurrent@example.test',
            'Concurrent Customer',
        )
        barber_category = Category.objects.create(
            code=Category.Code.BARBER_SHOP,
            name='Barber Shop',
        )
        self.barber_service = Service.objects.create(
            category=barber_category,
            business_name='Concurrent Barber',
            description='Concurrency test shop',
            address='1 Lock Street',
            city='Test City',
            price=Decimal('30.00'),
        )
        barber_details = BarberDetails.objects.create(
            service=self.barber_service,
            working_days=list(range(7)),
            opening_time=time(9),
            closing_time=time(18),
        )
        self.offering = BarberOffering.objects.create(
            details=barber_details,
            name='Haircut',
            duration_minutes=30,
            price=Decimal('30.00'),
        )
        self.staff = BarberStaff.objects.create(details=barber_details, full_name='Taylor Lock')

        hotel_category = Category.objects.create(code=Category.Code.HOTEL, name='Hotel')
        self.hotel_service = Service.objects.create(
            category=hotel_category,
            business_name='Concurrent Hotel',
            description='Concurrency test hotel',
            address='2 Lock Street',
            city='Test City',
            price=Decimal('100.00'),
        )
        hotel_details = HotelDetails.objects.create(service=self.hotel_service)
        self.room_type = HotelRoomType.objects.create(
            details=hotel_details,
            room_type='Single Room',
            room_capacity=2,
            price_per_night=Decimal('100.00'),
            total_rooms=1,
        )

        hall_category = Category.objects.create(
            code=Category.Code.FUNCTION_HALL,
            name='Function Hall',
        )
        self.hall_service = Service.objects.create(
            category=hall_category,
            business_name='Concurrent Hall',
            description='Concurrency test hall',
            address='3 Lock Street',
            city='Test City',
            price=Decimal('700.00'),
        )
        FunctionHallDetails.objects.create(
            service=self.hall_service,
            capacity=100,
            event_types=['Wedding'],
            price_per_event=Decimal('700.00'),
            facilities=[],
        )

    def _assert_only_one_concurrent_booking_succeeds(self, booking_data):
        barrier = Barrier(2)

        def create():
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                customer = User.objects.get(pk=self.customer.pk)
                payload = dict(booking_data)
                service = Service.objects.get(pk=payload.pop('service'))
                related = {}
                if payload['booking_category'] == Category.Code.BARBER_SHOP:
                    related = {
                        'barber_offering': BarberOffering.objects.get(pk=self.offering.pk),
                        'barber_staff': BarberStaff.objects.get(pk=self.staff.pk),
                    }
                elif payload['booking_category'] == Category.Code.HOTEL:
                    related = {'hotel_room_type': HotelRoomType.objects.get(pk=self.room_type.pk)}
                try:
                    create_booking(customer=customer, service=service, **payload, **related)
                    return True
                except ValidationError:
                    return False
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(lambda _: create(), range(2)))

        self.assertEqual(results.count(True), 1)
        self.assertEqual(
            Booking.objects.filter(
                service_id=booking_data['service'],
                status=Booking.Status.CONFIRMED,
            ).count(),
            1,
        )

    @skipUnlessDBFeature('has_select_for_update')
    def test_concurrent_barber_requests_cannot_book_same_slot(self):
        self._assert_only_one_concurrent_booking_succeeds({
            'service': self.barber_service.pk,
            'booking_category': Category.Code.BARBER_SHOP,
            'start_date': date.today() + timedelta(days=30),
            'start_time': time(10),
        })

    @skipUnlessDBFeature('has_select_for_update')
    def test_concurrent_hotel_requests_cannot_oversell_room_inventory(self):
        check_in = date.today() + timedelta(days=30)
        self._assert_only_one_concurrent_booking_succeeds({
            'service': self.hotel_service.pk,
            'booking_category': Category.Code.HOTEL,
            'start_date': check_in,
            'end_date': check_in + timedelta(days=2),
            'rooms_reserved': 1,
            'number_of_guests': 2,
        })

    @skipUnlessDBFeature('has_select_for_update')
    def test_concurrent_hall_requests_cannot_book_same_interval(self):
        event_date = date.today() + timedelta(days=30)
        self._assert_only_one_concurrent_booking_succeeds({
            'service': self.hall_service.pk,
            'booking_category': Category.Code.FUNCTION_HALL,
            'start_date': event_date,
            'end_date': event_date,
            'start_time': time(17),
            'end_time': time(20),
            'number_of_guests': 80,
            'event_type': 'Wedding',
        })
