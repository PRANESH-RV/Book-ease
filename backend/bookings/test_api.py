from datetime import date, time, timedelta
from decimal import Decimal

from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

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


class CustomerBookingApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.customer = User.objects.create_user(
            'booking.customer@example.test',
            'Booking Customer',
            password='Secure-test-password-2026!',
        )
        cls.other_customer = User.objects.create_user(
            'other.customer@example.test',
            'Other Customer',
            password='Secure-test-password-2026!',
        )
        category = Category.objects.create(
            code=Category.Code.BARBER_SHOP,
            name='Barber Shop',
        )
        cls.service = Service.objects.create(
            category=category,
            business_name='API Test Barber',
            description='A test barber shop.',
            address='5 Test Avenue',
            city='Test City',
            price=Decimal('20.00'),
        )
        details = BarberDetails.objects.create(
            service=cls.service,
            working_days=list(range(7)),
            opening_time=time(9),
            closing_time=time(18),
        )
        cls.offering = BarberOffering.objects.create(
            details=details,
            name='Haircut',
            duration_minutes=30,
            price=Decimal('20.00'),
        )
        cls.staff = BarberStaff.objects.create(details=details, full_name='Taylor Reed')
        hotel_category = Category.objects.create(
            code=Category.Code.HOTEL,
            name='Hotel',
        )
        cls.hotel_service = Service.objects.create(
            category=hotel_category,
            business_name='API Test Hotel',
            description='A test hotel.',
            address='6 Test Avenue',
            city='Test City',
            price=Decimal('100.00'),
        )
        hotel_details = HotelDetails.objects.create(service=cls.hotel_service)
        cls.room_type = HotelRoomType.objects.create(
            details=hotel_details,
            room_type='Standard',
            room_capacity=2,
            price_per_night=Decimal('100.00'),
            total_rooms=1,
        )
        hall_category = Category.objects.create(
            code=Category.Code.FUNCTION_HALL,
            name='Function Hall',
        )
        cls.hall_service = Service.objects.create(
            category=hall_category,
            business_name='API Test Hall',
            description='A test event hall.',
            address='7 Test Avenue',
            city='Test City',
            price=Decimal('500.00'),
        )
        FunctionHallDetails.objects.create(
            service=cls.hall_service,
            capacity=50,
            event_types=['Wedding'],
            price_per_event=Decimal('500.00'),
            facilities=['Parking'],
        )

    def setUp(self):
        self.client = APIClient()

    def test_booking_list_and_create_require_customer_authentication(self):
        response = self.client.get('/api/bookings/')
        self.assertEqual(response.status_code, 401)

        self.client.force_authenticate(self.customer)
        response = self.client.post(
            '/api/bookings/',
            {**self.booking_payload(), 'total_price': '0.01'},
            format='json',
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['status'], Booking.Status.CONFIRMED)
        self.assertEqual(response.data['total_price'], '20.00')
        self.assertTrue(response.data['reference'])
        self.assertEqual(self.customer.bookings.count(), 1)

    @override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_booking_confirmation_email_is_sent_after_commit(self):
        self.client.force_authenticate(self.customer)

        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                '/api/bookings/',
                self.booking_payload(),
                format='json',
            )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(str(response.data['reference']), mail.outbox[0].subject)
        self.assertIn(str(response.data['reference']), mail.outbox[0].body)

    def test_barber_slots_are_available_and_confirmed_booking_removes_slot(self):
        start_date = date.today() + timedelta(days=21)
        query = {
            'service': self.service.pk,
            'booking_category': Category.Code.BARBER_SHOP,
            'start_date': start_date.isoformat(),
            'barber_offering': self.offering.pk,
        }
        available = self.client.get('/api/bookings/availability/', query)

        self.assertEqual(available.status_code, 200)
        self.assertTrue(any(slot['start_time'] == '10:00' for slot in available.data['available_slots']))

        self.client.force_authenticate(self.customer)
        created = self.client.post(
            '/api/bookings/',
            {**self.booking_payload(), 'start_date': start_date.isoformat()},
            format='json',
        )
        self.assertEqual(created.status_code, 201)
        refreshed = self.client.get('/api/bookings/availability/', query)
        self.assertFalse(any(slot['start_time'] == '10:00' for slot in refreshed.data['available_slots']))

    def test_hotel_quote_and_reservation_use_nights_and_inventory(self):
        check_in = date.today() + timedelta(days=21)
        check_out = check_in + timedelta(days=2)
        query = {
            'service': self.hotel_service.pk,
            'booking_category': Category.Code.HOTEL,
            'start_date': check_in.isoformat(),
            'end_date': check_out.isoformat(),
            'hotel_room_type': self.room_type.pk,
            'rooms_reserved': 1,
            'number_of_guests': 2,
        }
        quote = self.client.get('/api/bookings/availability/', query)
        self.assertEqual(quote.status_code, 200)
        self.assertEqual(quote.data['nights'], 2)
        self.assertEqual(quote.data['total_price'], '200.00')

        self.client.force_authenticate(self.customer)
        created = self.client.post(
            '/api/bookings/',
            {
                'service': self.hotel_service.pk,
                'booking_category': Category.Code.HOTEL,
                'start_date': check_in.isoformat(),
                'end_date': check_out.isoformat(),
                'hotel_room_type': self.room_type.pk,
                'rooms_reserved': 1,
                'number_of_guests': 2,
                'total_price': '1.00',
            },
            format='json',
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data['status'], Booking.Status.CONFIRMED)
        self.assertEqual(created.data['total_price'], '200.00')
        self.assertFalse(self.client.get('/api/bookings/availability/', query).data['available'])

    def test_hall_quote_and_reservation_use_duration_capacity_and_event_price(self):
        event_date = date.today() + timedelta(days=21)
        query = {
            'service': self.hall_service.pk,
            'booking_category': Category.Code.FUNCTION_HALL,
            'start_date': event_date.isoformat(),
            'start_time': '17:00',
            'duration_minutes': 180,
            'number_of_guests': 40,
            'event_type': 'Wedding',
        }
        quote = self.client.get('/api/bookings/availability/', query)
        self.assertEqual(quote.status_code, 200)
        self.assertTrue(quote.data['available'])
        self.assertEqual(quote.data['capacity'], 50)
        self.assertEqual(quote.data['end_time'], '20:00')
        self.assertEqual(quote.data['total_price'], '500.00')

        self.client.force_authenticate(self.customer)
        created = self.client.post(
            '/api/bookings/',
            {
                'service': self.hall_service.pk,
                'booking_category': Category.Code.FUNCTION_HALL,
                'start_date': event_date.isoformat(),
                'end_date': event_date.isoformat(),
                'start_time': '17:00',
                'end_time': '20:00',
                'number_of_guests': 40,
                'event_type': 'Wedding',
            },
            format='json',
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data['status'], Booking.Status.CONFIRMED)
        self.assertEqual(created.data['total_price'], '500.00')
        self.assertFalse(self.client.get('/api/bookings/availability/', query).data['available'])

    def test_booking_category_must_match_service(self):
        self.client.force_authenticate(self.customer)

        response = self.client.post(
            '/api/bookings/',
            {**self.booking_payload(), 'booking_category': Category.Code.HOTEL},
            format='json',
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn('booking_category', response.data)

    def test_customer_can_only_see_and_cancel_their_future_bookings(self):
        self.client.force_authenticate(self.customer)
        create_response = self.client.post('/api/bookings/', self.booking_payload(), format='json')
        self.assertEqual(create_response.status_code, 201)

        self.client.force_authenticate(self.other_customer)
        list_response = self.client.get('/api/bookings/')
        cancel_response = self.client.post(
            f"/api/bookings/{create_response.data['id']}/cancel/",
        )
        self.assertEqual(list_response.data, [])
        self.assertEqual(cancel_response.status_code, 400)

        self.client.force_authenticate(self.customer)
        cancel_response = self.client.post(
            f"/api/bookings/{create_response.data['id']}/cancel/",
        )
        self.assertEqual(cancel_response.status_code, 200)
        self.assertEqual(cancel_response.data['status'], Booking.Status.CANCELLED)
        available = self.client.get('/api/bookings/availability/', {
            'service': self.service.pk,
            'booking_category': Category.Code.BARBER_SHOP,
            'start_date': self.booking_payload()['start_date'],
            'barber_offering': self.offering.pk,
        })
        self.assertTrue(any(slot['start_time'] == '10:00' for slot in available.data['available_slots']))

    def booking_payload(self):
        return {
            'service': self.service.pk,
            'booking_category': Category.Code.BARBER_SHOP,
            'start_date': (date.today() + timedelta(days=21)).isoformat(),
            'start_time': '10:00',
            'barber_offering': self.offering.pk,
            'barber_staff': self.staff.pk,
        }
