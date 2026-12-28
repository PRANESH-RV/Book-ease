from decimal import Decimal

from django.test import TestCase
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
    ServiceImage,
)


class ServiceCatalogApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        category = Category.objects.create(
            code=Category.Code.BARBER_SHOP,
            name='Barber Shop',
        )
        cls.service = Service.objects.create(
            category=category,
            business_name='Northstar Studio',
            description='A neighborhood barber shop.',
            address='10 Main Street',
            city='Portland',
            price=Decimal('25.00'),
        )
        details = BarberDetails.objects.create(
            service=cls.service,
            working_days=list(range(7)),
            opening_time='09:00',
            closing_time='18:00',
        )
        BarberOffering.objects.create(
            details=details,
            name='Classic cut',
            duration_minutes=30,
            price=Decimal('25.00'),
        )
        BarberStaff.objects.create(details=details, full_name='Alex Morgan')
        ServiceImage.objects.create(
            service=cls.service,
            storage_key='barber/northstar/cover.jpg',
            alt_text='Northstar studio',
        )
        cls.client = APIClient()

    def test_public_category_catalog_returns_categories_from_database(self):
        Category.objects.create(code=Category.Code.HOTEL, name='Hotel')

        response = self.client.get('/api/services/categories/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [category['code'] for category in response.data],
            ['barber_shop', 'hotel'],
        )

    def test_security_headers_and_cors_allow_only_configured_origins(self):
        allowed_origin = self.client.get(
            '/api/health/',
            HTTP_ORIGIN='http://localhost:5173',
        )
        rejected_origin = self.client.get(
            '/api/health/',
            HTTP_ORIGIN='https://untrusted.example',
        )

        self.assertEqual(allowed_origin.get('X-Content-Type-Options'), 'nosniff')
        self.assertEqual(allowed_origin.get('X-Frame-Options'), 'DENY')
        self.assertEqual(
            allowed_origin.get('Access-Control-Allow-Origin'),
            'http://localhost:5173',
        )
        self.assertIsNone(rejected_origin.get('Access-Control-Allow-Origin'))

    def test_catalog_returns_hotel_and_function_hall_details(self):
        hotel_category = Category.objects.create(
            code=Category.Code.HOTEL,
            name='Hotel',
        )
        hotel = Service.objects.create(
            category=hotel_category,
            business_name='Northstar Hotel',
            description='A small city hotel.',
            address='20 Harbor Avenue',
            city='Portland',
            price=Decimal('100.00'),
        )
        hotel_details = HotelDetails.objects.create(service=hotel)
        HotelRoomType.objects.create(
            details=hotel_details,
            room_type='Queen Room',
            room_capacity=2,
            price_per_night=Decimal('100.00'),
            total_rooms=4,
        )
        hall_category = Category.objects.create(
            code=Category.Code.FUNCTION_HALL,
            name='Function Hall',
        )
        hall = Service.objects.create(
            category=hall_category,
            business_name='Northstar Hall',
            description='A gathering venue.',
            address='30 Garden Lane',
            city='Portland',
            price=Decimal('800.00'),
        )
        FunctionHallDetails.objects.create(
            service=hall,
            capacity=120,
            event_types=['Wedding'],
            price_per_event=Decimal('800.00'),
            facilities=['Parking'],
        )

        hotel_response = self.client.get('/api/services/', {'category': 'hotel'})
        hall_response = self.client.get('/api/services/', {'category': 'function_hall'})

        self.assertEqual(hotel_response.status_code, 200)
        self.assertEqual(hotel_response.data['results'][0]['hotel']['room_types'][0]['room_type'], 'Queen Room')
        self.assertEqual(hall_response.status_code, 200)
        self.assertEqual(hall_response.data['results'][0]['function_hall']['capacity'], 120)

    def test_public_catalog_filters_and_serializes_category_details(self):
        response = self.client.get('/api/services/', {'category': 'barber_shop', 'city': 'land'})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['results']), 1)
        service = response.data['results'][0]
        self.assertEqual(service['business_name'], 'Northstar Studio')
        self.assertEqual(service['category']['code'], 'barber_shop')
        self.assertEqual(service['barber']['offerings'][0]['name'], 'Classic cut')
        self.assertEqual(service['barber']['staff'][0]['full_name'], 'Alex Morgan')
        self.assertEqual(service['images'][0]['storage_key'], 'barber/northstar/cover.jpg')

    def test_catalog_search_hides_unavailable_services(self):
        self.service.availability_status = Service.AvailabilityStatus.INACTIVE
        self.service.save(update_fields=['availability_status', 'updated_at'])

        response = self.client.get('/api/services/', {'search': 'Northstar'})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['results'], [])

    def test_catalog_filters_prices_and_returns_stable_pages(self):
        for index in range(49):
            Service.objects.create(
                category=self.service.category,
                business_name=f'Catalog place {index:02}',
                description='A catalog listing.',
                address='1 Catalog Road',
                city='Portland',
                price=Decimal('40.00'),
            )

        first_page = self.client.get('/api/services/', {'min_price': '30', 'max_price': '50'})
        second_page = self.client.get('/api/services/', {
            'min_price': '30',
            'max_price': '50',
            'page': 2,
        })
        invalid_range = self.client.get('/api/services/', {'min_price': '100', 'max_price': '50'})
        invalid_filter = self.client.get('/api/services/', {'min_rating': '6'})

        self.assertEqual(first_page.status_code, 200)
        self.assertEqual(first_page.data['count'], 49)
        self.assertEqual(len(first_page.data['results']), 48)
        self.assertIsNone(first_page.data['previous'])
        self.assertEqual(second_page.status_code, 200)
        self.assertEqual(len(second_page.data['results']), 1)
        self.assertEqual(invalid_range.status_code, 400)
        self.assertEqual(invalid_filter.status_code, 400)

    def test_catalog_price_filters_and_sort_use_category_starting_prices(self):
        self.service.price = Decimal('100.00')
        self.service.save(update_fields=['price', 'updated_at'])

        hotel_category = Category.objects.create(
            code=Category.Code.HOTEL,
            name='Hotel',
        )
        hotel = Service.objects.create(
            category=hotel_category,
            business_name='Price Test Hotel',
            description='A hotel with room pricing.',
            address='20 Harbor Avenue',
            city='Portland',
            price=Decimal('5.00'),
        )
        hotel_details = HotelDetails.objects.create(service=hotel)
        HotelRoomType.objects.create(
            details=hotel_details,
            room_type='Queen Room',
            room_capacity=2,
            price_per_night=Decimal('145.00'),
            total_rooms=4,
        )

        hall_category = Category.objects.create(
            code=Category.Code.FUNCTION_HALL,
            name='Function Hall',
        )
        hall = Service.objects.create(
            category=hall_category,
            business_name='Price Test Hall',
            description='A hall with event pricing.',
            address='30 Garden Lane',
            city='Portland',
            price=Decimal('10000.00'),
        )
        FunctionHallDetails.objects.create(
            service=hall,
            capacity=120,
            event_types=['Wedding'],
            price_per_event=Decimal('2400.00'),
            facilities=['Parking'],
        )

        barber_filter = self.client.get('/api/services/', {
            'min_price': '25.00',
            'max_price': '30.00',
        })
        hotel_filter = self.client.get('/api/services/', {
            'min_price': '140.00',
            'max_price': '150.00',
        })
        price_sorted = self.client.get('/api/services/', {
            'sort': 'price_asc',
            'page_size': 48,
        })

        self.assertEqual(
            [item['id'] for item in barber_filter.data['results']],
            [self.service.pk],
        )
        self.assertEqual(
            [item['id'] for item in hotel_filter.data['results']],
            [hotel.pk],
        )
        self.assertEqual(
            [item['id'] for item in price_sorted.data['results']],
            [self.service.pk, hotel.pk, hall.pk],
        )

    def test_customer_reviews_require_completed_booking_and_update_catalog_rating(self):
        customer = User.objects.create_user(
            'review.customer@example.test',
            'Review Customer',
            password='Secure-test-password-2026!',
        )
        url = f'/api/services/{self.service.pk}/reviews/'
        api_client = APIClient()

        anonymous_response = api_client.post(url, {'rating': 5, 'review': 'Great.'}, format='json')
        self.assertEqual(anonymous_response.status_code, 401)
        api_client.force_authenticate(customer)
        premature_review = api_client.post(url, {'rating': 5, 'review': 'Great.'}, format='json')
        self.assertEqual(premature_review.status_code, 400)

        Booking.objects.create(
            customer=customer,
            service=self.service,
            booking_category=Category.Code.BARBER_SHOP,
            start_date='2030-01-01',
            end_date='2030-01-01',
            start_time='10:00',
            end_time='10:30',
            barber_offering=self.service.barber_details.offerings.first(),
            barber_staff=self.service.barber_details.staff.first(),
            total_price=Decimal('25.00'),
            status=Booking.Status.COMPLETED,
        )
        created = api_client.post(url, {'rating': 5, 'review': 'Excellent service.'}, format='json')
        duplicate = api_client.post(url, {'rating': 4, 'review': 'Second review.'}, format='json')
        listing = api_client.get(url)
        catalog = api_client.get('/api/services/', {'min_rating': '4.5'})

        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data['reviewer_name'], 'Review')
        self.assertEqual(duplicate.status_code, 400)
        self.assertTrue(listing.data['has_reviewed'])
        self.assertEqual(listing.data['count'], 1)
        self.assertEqual(catalog.data['count'], 1)

    def test_service_detail_returns_available_listing(self):
        response = self.client.get(f'/api/services/{self.service.pk}/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['id'], self.service.pk)
        self.assertEqual(response.data['business_name'], 'Northstar Studio')

    def test_service_detail_returns_not_found_for_unavailable_listing(self):
        self.service.availability_status = Service.AvailabilityStatus.UNAVAILABLE
        self.service.save(update_fields=['availability_status', 'updated_at'])

        response = self.client.get(f'/api/services/{self.service.pk}/')

        self.assertEqual(response.status_code, 404)
