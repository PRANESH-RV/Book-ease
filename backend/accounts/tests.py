import secrets
from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import User


class UserPasswordTests(TestCase):
    def test_password_is_hashed_by_the_user_manager(self):
        password = secrets.token_urlsafe(32)
        user = User.objects.create_user(
            'hashing@example.test',
            'Password Test',
            password=password,
        )

        self.assertNotEqual(user.password, password)
        self.assertTrue(user.check_password(password))

    def test_missing_password_creates_an_unusable_password(self):
        user = User.objects.create_user(
            'no-password@example.test',
            'Passwordless Test',
        )

        self.assertFalse(user.has_usable_password())


class AuthenticationApiTests(APITestCase):
    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        response = self.client.get('/api/auth/csrf/')
        self.assertEqual(response.status_code, 200)
        self.csrf_token = response.data['csrfToken']

    def post_with_csrf(self, path, data=None):
        return self.client.post(
            path,
            data or {},
            format='json',
            HTTP_X_CSRFTOKEN=self.csrf_token,
        )

    @staticmethod
    def new_password():
        return secrets.token_urlsafe(24)

    def test_registration_validates_email_phone_and_hashes_password(self):
        password = self.new_password()
        payload = {
            'full_name': 'New Customer',
            'email': 'New.Customer@example.test',
            'phone_number': '+1 (555) 123-4567',
            'password': password,
        }
        response = self.post_with_csrf('/api/auth/register/', payload)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['user']['email'], payload['email'].lower())
        self.assertNotIn('password', response.data)
        self.assertNotIn('refresh', response.data)
        self.assertTrue(self.client.cookies['bookease_refresh']['httponly'])
        user = User.objects.get(email=payload['email'].lower())
        self.assertNotEqual(user.password, password)
        self.assertTrue(user.check_password(password))

        duplicate = self.post_with_csrf('/api/auth/register/', payload)
        self.assertEqual(duplicate.status_code, 400)
        self.assertIn('email', duplicate.data)

        invalid_phone = dict(payload, email='other@example.test', phone_number='abc')
        invalid_response = self.post_with_csrf('/api/auth/register/', invalid_phone)
        self.assertEqual(invalid_response.status_code, 400)
        self.assertIn('phone_number', invalid_response.data)

    def test_mutating_auth_endpoints_require_csrf(self):
        client_without_csrf = APIClient(enforce_csrf_checks=True)
        response = client_without_csrf.post(
            '/api/auth/register/',
            {
                'full_name': 'CSRF Test',
                'email': 'csrf@example.test',
                'phone_number': '+15551234567',
                'password': self.new_password(),
            },
            format='json',
        )
        self.assertEqual(response.status_code, 403)

    def test_login_refresh_and_logout_use_refresh_cookie(self):
        password = self.new_password()
        user = User.objects.create_user(
            'login@example.test',
            'Login Customer',
            phone_number='+15551234567',
            password=password,
        )
        login_response = self.post_with_csrf(
            '/api/auth/login/',
            {'email': user.email, 'password': password},
        )

        self.assertEqual(login_response.status_code, 200)
        access = login_response.data['access']
        original_refresh = self.client.cookies['bookease_refresh'].value
        self.assertNotIn('refresh', login_response.data)
        profile = self.client.get(
            '/api/auth/me/',
            HTTP_AUTHORIZATION=f'Bearer {access}',
        )
        self.assertEqual(profile.status_code, 200)
        self.assertNotIn('password', profile.data)

        refresh_response = self.post_with_csrf('/api/auth/token/refresh/')
        self.assertEqual(refresh_response.status_code, 200)
        self.assertIn('access', refresh_response.data)
        self.assertNotIn('refresh', refresh_response.data)
        rotated_refresh = self.client.cookies['bookease_refresh'].value
        self.assertNotEqual(rotated_refresh, original_refresh)

        logout_response = self.post_with_csrf('/api/auth/logout/')
        self.assertEqual(logout_response.status_code, 204)
        self.assertEqual(self.client.cookies['bookease_refresh'].value, '')
        refresh_after_logout = self.post_with_csrf('/api/auth/token/refresh/')
        self.assertEqual(refresh_after_logout.status_code, 401)

    def test_private_profile_and_role_access_are_protected(self):
        user = User.objects.create_user(
            'customer@example.test',
            'Customer',
            phone_number='+15551234567',
            password=self.new_password(),
        )
        unauthenticated = self.client.get('/api/auth/me/')
        self.assertEqual(unauthenticated.status_code, 401)

        access = str(AccessToken.for_user(user))
        headers = {'HTTP_AUTHORIZATION': f'Bearer {access}'}
        self.assertEqual(
            self.client.get('/api/auth/customer/access/', **headers).status_code,
            200,
        )
        self.assertEqual(
            self.client.get('/api/auth/admin/access/', **headers).status_code,
            403,
        )

        admin = User.objects.create_user(
            'admin@example.test',
            'Administrator',
            role=User.Role.ADMIN,
            password=self.new_password(),
        )
        admin_access = str(AccessToken.for_user(admin))
        admin_headers = {'HTTP_AUTHORIZATION': f'Bearer {admin_access}'}
        self.assertEqual(
            self.client.get('/api/auth/admin/access/', **admin_headers).status_code,
            200,
        )
        self.assertEqual(
            self.client.get('/api/auth/customer/access/', **admin_headers).status_code,
            403,
        )

    def test_customer_can_read_and_update_profile(self):
        user = User.objects.create_user(
            'profile@example.test',
            'Original Name',
            phone_number='+15551234567',
            password=self.new_password(),
        )
        self.client.force_authenticate(user)

        profile = self.client.get('/api/auth/me/')
        updated = self.client.patch(
            '/api/auth/me/',
            {'full_name': 'Updated Name', 'phone_number': '+15557654321'},
            format='json',
            HTTP_X_CSRFTOKEN=self.csrf_token,
        )

        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.data['full_name'], 'Original Name')
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data['full_name'], 'Updated Name')
        self.assertEqual(updated.data['phone_number'], '+15557654321')

    def test_expired_access_token_is_unauthorized(self):
        user = User.objects.create_user(
            'expired@example.test',
            'Expired Customer',
            password=self.new_password(),
        )
        token = AccessToken.for_user(user)
        token.set_exp(lifetime=timedelta(seconds=-1))

        response = self.client.get(
            '/api/auth/me/',
            HTTP_AUTHORIZATION=f'Bearer {token}',
        )
        self.assertEqual(response.status_code, 401)

    def test_password_change_revokes_refresh_session(self):
        old_password = self.new_password()
        user = User.objects.create_user(
            'change@example.test',
            'Change Customer',
            password=old_password,
            phone_number='+15551234567',
        )
        login = self.post_with_csrf(
            '/api/auth/login/',
            {'email': user.email, 'password': old_password},
        )
        access = login.data['access']
        new_password = self.new_password()
        changed = self.client.post(
            '/api/auth/password/change/',
            {'old_password': old_password, 'new_password': new_password},
            format='json',
            HTTP_X_CSRFTOKEN=self.csrf_token,
            HTTP_AUTHORIZATION=f'Bearer {access}',
        )

        self.assertEqual(changed.status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password(new_password))
        self.assertEqual(self.client.cookies['bookease_refresh'].value, '')
        refresh = self.post_with_csrf('/api/auth/token/refresh/')
        self.assertEqual(refresh.status_code, 401)

    @override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_password_reset_is_generic_and_resets_password(self):
        old_password = self.new_password()
        user = User.objects.create_user(
            'reset@example.test',
            'Reset Customer',
            phone_number='+15551234567',
            password=old_password,
        )
        response = self.post_with_csrf(
            '/api/auth/password/reset/',
            {'email': user.email},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

        reset_link = next(
            part for part in mail.outbox[0].body.split() if part.startswith('http')
        )
        query = parse_qs(urlsplit(reset_link).query)
        new_password = self.new_password()
        confirm = self.post_with_csrf(
            '/api/auth/password/reset/confirm/',
            {
                'uid': query['uid'][0],
                'token': query['token'][0],
                'new_password': new_password,
            },
        )
        self.assertEqual(confirm.status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password(new_password))

        unknown = self.post_with_csrf(
            '/api/auth/password/reset/',
            {'email': 'unknown@example.test'},
        )
        self.assertEqual(unknown.status_code, 200)
        self.assertEqual(unknown.data, response.data)
        self.assertEqual(len(mail.outbox), 1)
