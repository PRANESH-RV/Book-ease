from datetime import date, time, timedelta
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import User
from bookings.models import Booking, Payment
from dashboard.models import AdminActionLog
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


class AdminApiTests(TestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            'customer-admin-test@example.test',
            'Customer Test',
            password='test-password-123',
            phone_number='+15551234567',
        )
        self.admin = User.objects.create_user(
            'admin-test@example.test',
            'Admin Test',
            password='test-password-123',
            role=User.Role.ADMIN,
        )
        self.client = APIClient()
        self.client.force_authenticate(self.admin)
        self.barber_category = Category.objects.create(
            code=Category.Code.BARBER_SHOP,
            name='Barber Shop',
        )
        self.hotel_category = Category.objects.create(
            code=Category.Code.HOTEL,
            name='Hotel',
        )
        self.hall_category = Category.objects.create(
            code=Category.Code.FUNCTION_HALL,
            name='Function Hall',
        )

    def make_barber_service(self, name='Test Barber'):
        service = Service.objects.create(
            category=self.barber_category,
            business_name=name,
            description='Administrator API fixture',
            address='1 Main Street',
            city='Portland',
            price=Decimal('30.00'),
        )
        details = BarberDetails.objects.create(
            service=service,
            working_days=list(range(7)),
            opening_time=time(9),
            closing_time=time(18),
        )
        offering = BarberOffering.objects.create(
            details=details,
            name='Classic cut',
            duration_minutes=30,
            price=Decimal('30.00'),
        )
        staff = BarberStaff.objects.create(details=details, full_name='Alex Morgan')
        return service, offering, staff

    def make_booking(self, *, status=Booking.Status.PENDING, start_date=None, category=None):
        service, offering, staff = self.make_barber_service(
            name=f'Test Barber {Service.objects.count() + 1}',
        )
        start_date = start_date or timezone.localdate() + timedelta(days=20)
        return Booking.objects.create(
            customer=self.customer,
            service=service,
            booking_category=category or Category.Code.BARBER_SHOP,
            start_date=start_date,
            end_date=start_date,
            start_time=time(10),
            end_time=time(10, 30),
            barber_offering=offering,
            barber_staff=staff,
            total_price=Decimal('30.00'),
            currency='USD',
            status=status,
            confirmed_at=timezone.now() if status == Booking.Status.CONFIRMED else None,
        )

    def service_payload(self, *, category, name, details):
        return {
            'category': category.pk,
            'business_name': name,
            'description': 'A well reviewed BookEase listing.',
            'address': '20 Market Street',
            'city': 'Portland',
            'time_zone': 'America/Los_Angeles',
            'price': '35.00',
            'currency': 'USD',
            'contact_name': 'Business Contact',
            'contact_email': 'business@example.test',
            'contact_phone': '+15551234567',
            'availability_status': 'AVAILABLE',
            **details,
        }

    def test_admin_endpoints_reject_anonymous_and_customer_accounts(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/admin/overview/').status_code, 401)
        self.client.force_authenticate(self.customer)
        self.assertEqual(self.client.get('/api/admin/overview/').status_code, 403)
        self.assertEqual(self.client.get('/api/admin/users/').status_code, 403)
        self.assertEqual(self.client.post('/api/admin/services/', {}).status_code, 403)

    def test_overview_reports_database_counts_and_successful_payment_revenue(self):
        self.make_booking()
        hotel = Service.objects.create(
            category=self.hotel_category,
            business_name='Test Hotel',
            description='Hotel fixture',
            address='2 Main Street',
            city='Portland',
            price=Decimal('100.00'),
        )
        Booking.objects.create(
            customer=self.customer,
            service=hotel,
            booking_category=Category.Code.HOTEL,
            start_date=timezone.localdate() + timedelta(days=25),
            end_date=timezone.localdate() + timedelta(days=27),
            hotel_room_type=HotelRoomType.objects.create(
                details=HotelDetails.objects.create(service=hotel),
                room_type='Queen Room',
                room_capacity=2,
                price_per_night=Decimal('100.00'),
                total_rooms=2,
            ),
            total_price=Decimal('200.00'),
            currency='USD',
            status=Booking.Status.CONFIRMED,
            confirmed_at=timezone.now(),
        )
        booking = self.make_booking(status=Booking.Status.CANCELLED)
        Payment.objects.create(
            booking=booking,
            amount=Decimal('30.00'),
            currency='USD',
            status=Payment.Status.SUCCEEDED,
        )
        Payment.objects.create(
            booking=booking,
            amount=Decimal('12.00'),
            currency='USD',
            status=Payment.Status.FAILED,
        )

        response = self.client.get('/api/admin/overview/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['total_users'], 1)
        self.assertEqual(response.data['total_services'], 3)
        self.assertEqual(response.data['bookings_by_category']['barber_shop'], 2)
        self.assertEqual(response.data['bookings_by_category']['hotel'], 1)
        self.assertEqual(response.data['bookings_by_status']['confirmed'], 1)
        self.assertEqual(response.data['bookings_by_status']['cancelled'], 1)
        self.assertEqual(response.data['revenue_by_currency'], [{'currency': 'USD', 'total': '30.00'}])
        self.assertEqual(len(response.data['monthly_bookings']), 6)

    def test_admin_can_manage_categories_and_audit_changes(self):
        response = self.client.patch(
            f'/api/admin/categories/{self.hotel_category.pk}/',
            {'name': 'Boutique hotels', 'description': 'Places to stay.'},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['name'], 'Boutique hotels')

        create_response = self.client.post('/api/admin/categories/', {
            'code': 'function_hall',
            'name': 'Another hall category',
            'description': '',
        })
        self.assertEqual(create_response.status_code, 400)
        self.assertTrue(AdminActionLog.objects.filter(action='category.updated').exists())

        self.hall_category.delete()
        add_response = self.client.post('/api/admin/categories/', {
            'code': 'function_hall',
            'name': 'Event venues',
            'description': 'Spaces for celebrations and gatherings.',
        }, format='json')
        self.assertEqual(add_response.status_code, 201, add_response.data)
        self.assertEqual(add_response.data['name'], 'Event venues')

    def test_admin_can_create_update_and_delete_category_specific_services(self):
        response = self.client.post('/api/admin/services/', self.service_payload(
            category=self.barber_category,
            name='Admin-created Barber',
            details={
                'barber': {
                    'working_days': [0, 1, 2, 3, 4, 5],
                    'opening_time': '09:00',
                    'closing_time': '18:00',
                    'offerings': [
                        {'name': 'Classic cut', 'duration_minutes': 30, 'price': '35.00'},
                    ],
                    'staff': [{'full_name': 'Taylor Morgan', 'is_available': True}],
                },
            },
        ), format='json')
        self.assertEqual(response.status_code, 201, response.data)
        service_id = response.data['id']
        offering_id = response.data['barber']['offerings'][0]['id']
        self.assertEqual(response.data['barber']['offerings'][0]['price'], Decimal('35.00'))

        update_response = self.client.patch(
            f'/api/admin/services/{service_id}/',
            {
                'price': '40.00',
                'barber': {
                    'working_days': [0, 1, 2, 3, 4],
                    'opening_time': '10:00',
                    'closing_time': '19:00',
                    'offerings': [
                        {
                            'id': offering_id,
                            'name': 'Classic cut',
                            'duration_minutes': 30,
                            'price': '40.00',
                        },
                    ],
                    'staff': response.data['barber']['staff'],
                },
            },
            format='json',
        )
        self.assertEqual(update_response.status_code, 200, update_response.data)
        self.assertEqual(update_response.data['price'], '40.00')
        self.assertEqual(update_response.data['barber']['offerings'][0]['price'], Decimal('40.00'))

        delete_response = self.client.delete(f'/api/admin/services/{service_id}/')
        self.assertEqual(delete_response.status_code, 204)
        self.assertTrue(AdminActionLog.objects.filter(action='service.deleted').exists())

        hotel_response = self.client.post('/api/admin/services/', self.service_payload(
            category=self.hotel_category,
            name='Admin-created Hotel',
            details={
                'hotel': {
                    'room_types': [{
                        'room_type': 'King room',
                        'room_capacity': 3,
                        'price_per_night': '150.00',
                        'total_rooms': 6,
                    }],
                },
            },
        ), format='json')
        self.assertEqual(hotel_response.status_code, 201, hotel_response.data)
        self.assertEqual(hotel_response.data['hotel']['room_types'][0]['total_rooms'], 6)

        hall_response = self.client.post('/api/admin/services/', self.service_payload(
            category=self.hall_category,
            name='Admin-created Hall',
            details={
                'function_hall': {
                    'capacity': 200,
                    'event_types': ['Wedding', 'Conference'],
                    'price_per_event': '900.00',
                    'facilities': ['Parking', 'Sound system'],
                },
            },
        ), format='json')
        self.assertEqual(hall_response.status_code, 201, hall_response.data)
        self.assertEqual(hall_response.data['function_hall']['capacity'], 200)
        self.assertTrue(AdminActionLog.objects.filter(action='service.created').count() >= 3)

    def test_admin_can_upload_and_delete_valid_service_images(self):
        service, _, _ = self.make_barber_service()
        with TemporaryDirectory() as temp_dir:
            setting = override_settings(MEDIA_ROOT=Path(temp_dir))
            setting.enable()
            self.addCleanup(setting.disable)
            image_buffer = BytesIO()
            Image.new('RGB', (1, 1), 'white').save(image_buffer, format='PNG')
            png = image_buffer.getvalue()
            response = self.client.post(
                f'/api/admin/services/{service.pk}/images/',
                {'image': SimpleUploadedFile('cover.png', png, content_type='image/png')},
                format='multipart',
            )
            self.assertEqual(response.status_code, 201, response.data)
            image = ServiceImage.objects.get(service=service)
            self.assertTrue(image.image_file)
            self.assertTrue(response.data['storage_key'].startswith('/media/'))
            image_path = Path(temp_dir) / image.image_file.name
            self.assertTrue(image_path.exists())
            second_buffer = BytesIO()
            Image.new('RGB', (1, 1), 'black').save(second_buffer, format='PNG')
            second_response = self.client.post(
                f'/api/admin/services/{service.pk}/images/',
                {'image': SimpleUploadedFile('second.png', second_buffer.getvalue(), content_type='image/png')},
                format='multipart',
            )
            self.assertEqual(second_response.status_code, 201, second_response.data)
            self.assertEqual(ServiceImage.objects.filter(service=service).count(), 2)
            self.assertNotEqual(
                ServiceImage.objects.get(pk=second_response.data['id']).sort_order,
                image.sort_order,
            )

            with self.captureOnCommitCallbacks(execute=True):
                delete_response = self.client.delete(
                    f'/api/admin/services/{service.pk}/images/{image.pk}/',
                )
            self.assertEqual(delete_response.status_code, 204)
            self.assertFalse(image_path.exists())
        self.assertTrue(AdminActionLog.objects.filter(action='service.image_uploaded').exists())
        self.assertTrue(AdminActionLog.objects.filter(action='service.image_deleted').exists())

    def test_admin_can_search_filter_and_confirm_booking_with_audit(self):
        booking = self.make_booking()
        response = self.client.get('/api/admin/bookings/', {
            'booking_category': Category.Code.BARBER_SHOP,
            'status': Booking.Status.PENDING,
            'search': self.customer.email,
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 1)
        self.assertEqual(response.data['results'][0]['customer']['phone_number'], self.customer.phone_number)

        action_response = self.client.post(
            f'/api/admin/bookings/{booking.pk}/action/',
            {'action': 'confirm'},
            format='json',
        )
        self.assertEqual(action_response.status_code, 200, action_response.data)
        self.assertEqual(action_response.data['status'], Booking.Status.CONFIRMED)
        self.assertEqual(action_response.data['confirmed_at'] is not None, True)
        self.assertTrue(AdminActionLog.objects.filter(
            action='booking.confirmed',
            target_id=str(booking.pk),
        ).exists())

    @override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_admin_confirmation_sends_confirmation_email_after_commit(self):
        booking = self.make_booking()

        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                f'/api/admin/bookings/{booking.pk}/action/',
                {'action': 'confirm'},
                format='json',
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(str(booking.reference), mail.outbox[0].subject)

    def test_admin_cannot_delete_service_with_booking_history_and_can_cancel_booking(self):
        booking = self.make_booking(status=Booking.Status.CONFIRMED)
        delete_response = self.client.delete(f'/api/admin/services/{booking.service_id}/')
        self.assertEqual(delete_response.status_code, 400)
        self.assertTrue(Service.objects.filter(pk=booking.service_id).exists())
        self.assertFalse(AdminActionLog.objects.filter(
            action='service.deleted',
            target_id=str(booking.service_id),
        ).exists())

        cancel_response = self.client.post(
            f'/api/admin/bookings/{booking.pk}/action/',
            {'action': 'cancel'},
            format='json',
        )
        self.assertEqual(cancel_response.status_code, 200)
        self.assertEqual(cancel_response.data['status'], Booking.Status.CANCELLED)

    def test_admin_cannot_reduce_hall_capacity_or_hotel_inventory_below_confirmed_bookings(self):
        hotel_response = self.client.post('/api/admin/services/', self.service_payload(
            category=self.hotel_category,
            name='Inventory-protected Hotel',
            details={
                'hotel': {
                    'room_types': [{
                        'room_type': 'Double room',
                        'room_capacity': 2,
                        'price_per_night': '100.00',
                        'total_rooms': 3,
                    }],
                },
            },
        ), format='json')
        self.assertEqual(hotel_response.status_code, 201, hotel_response.data)
        room_type = HotelRoomType.objects.get(details__service_id=hotel_response.data['id'])
        for _ in range(2):
            Booking.objects.create(
                customer=self.customer,
                service_id=hotel_response.data['id'],
                booking_category=Category.Code.HOTEL,
                start_date=timezone.localdate() + timedelta(days=30),
                end_date=timezone.localdate() + timedelta(days=32),
                number_of_guests=2,
                rooms_reserved=1,
                hotel_room_type=room_type,
                total_price=Decimal('200.00'),
                currency='USD',
                status=Booking.Status.CONFIRMED,
                confirmed_at=timezone.now(),
            )
        inventory_response = self.client.patch(
            f"/api/admin/services/{hotel_response.data['id']}/",
            {
                'hotel': {
                    'room_types': [{
                        'id': room_type.pk,
                        'room_type': 'Double room',
                        'room_capacity': 2,
                        'price_per_night': '100.00',
                        'total_rooms': 1,
                    }],
                },
            },
            format='json',
        )
        self.assertEqual(inventory_response.status_code, 400)
        self.assertIn('total_rooms', inventory_response.data)

        hall_response = self.client.post('/api/admin/services/', self.service_payload(
            category=self.hall_category,
            name='Capacity-protected Hall',
            details={
                'function_hall': {
                    'capacity': 200,
                    'event_types': ['Wedding'],
                    'price_per_event': '900.00',
                    'facilities': ['Parking'],
                },
            },
        ), format='json')
        self.assertEqual(hall_response.status_code, 201, hall_response.data)
        hall = Service.objects.get(pk=hall_response.data['id'])
        FunctionHallDetails.objects.get(service=hall)
        booking_date = timezone.localdate() + timedelta(days=35)
        Booking.objects.create(
            customer=self.customer,
            service=hall,
            booking_category=Category.Code.FUNCTION_HALL,
            start_date=booking_date,
            end_date=booking_date,
            start_time=time(17),
            end_time=time(18),
            number_of_guests=120,
            event_type='Wedding',
            total_price=Decimal('900.00'),
            currency='USD',
            status=Booking.Status.CONFIRMED,
            confirmed_at=timezone.now(),
        )
        capacity_response = self.client.patch(
            f'/api/admin/services/{hall.pk}/',
            {
                'function_hall': {
                    'capacity': 100,
                    'event_types': ['Wedding'],
                    'price_per_event': '900.00',
                    'facilities': ['Parking'],
                },
            },
            format='json',
        )
        self.assertEqual(capacity_response.status_code, 400)
        self.assertIn('capacity', capacity_response.data)

    def test_admin_booking_actions_validate_transitions_and_past_completion(self):
        pending = self.make_booking()
        reject = self.client.post(
            f'/api/admin/bookings/{pending.pk}/action/',
            {'action': 'reject'},
            format='json',
        )
        self.assertEqual(reject.status_code, 200)
        self.assertEqual(reject.data['status'], Booking.Status.REJECTED)

        completed_booking = self.make_booking(
            status=Booking.Status.CONFIRMED,
            start_date=timezone.localdate() - timedelta(days=2),
        )
        complete = self.client.post(
            f'/api/admin/bookings/{completed_booking.pk}/action/',
            {'action': 'complete'},
            format='json',
        )
        self.assertEqual(complete.status_code, 200, complete.data)
        self.assertEqual(complete.data['status'], Booking.Status.COMPLETED)

        invalid = self.client.post(
            f'/api/admin/bookings/{completed_booking.pk}/action/',
            {'action': 'cancel'},
            format='json',
        )
        self.assertEqual(invalid.status_code, 400)

    def test_admin_can_deactivate_and_reactivate_customer_accounts(self):
        RefreshToken.for_user(self.customer)
        list_response = self.client.get('/api/admin/users/', {'search': 'customer-admin-test'})
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(list_response.data['results'][0]['booking_count'], 0)
        self.assertEqual(len(list_response.data['results']), 1)

        deactivate = self.client.post(
            f'/api/admin/users/{self.customer.pk}/status/',
            {'active': False},
            format='json',
        )
        self.assertEqual(deactivate.status_code, 200)
        self.assertEqual(deactivate.data['account_status'], User.AccountStatus.SUSPENDED)
        activate = self.client.post(
            f'/api/admin/users/{self.customer.pk}/status/',
            {'active': True},
            format='json',
        )
        self.assertEqual(activate.status_code, 200)
        self.assertEqual(activate.data['account_status'], User.AccountStatus.ACTIVE)
        self.assertEqual(AdminActionLog.objects.filter(target_type='user').count(), 2)
        self.assertEqual(BlacklistedToken.objects.filter(token__user=self.customer).count(), 1)
