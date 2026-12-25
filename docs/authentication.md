# Authentication and sessions

The authentication API is mounted under `/api/auth/`. Registration always
creates a `CUSTOMER`; it never accepts a role from the request. Administrators
use the same login page and API but must be provisioned separately, for example
with Django's `createsuperuser` command. Registration, login, refresh, logout,
password change, and reset endpoints require a CSRF token.

## API

| Method | Endpoint | Access |
|---|---|---|
| `GET` | `/api/auth/csrf/` | Public; sets the CSRF cookie and returns a masked CSRF token |
| `POST` | `/api/auth/register/` | Public; creates a customer and starts a session |
| `POST` | `/api/auth/login/` | Public; starts a customer or administrator session |
| `POST` | `/api/auth/token/refresh/` | Public; rotates the HttpOnly refresh cookie |
| `POST` | `/api/auth/logout/` | Public/idempotent; blacklists the refresh cookie and clears it |
| `GET`, `PATCH` | `/api/auth/me/` | Authenticated; reads or edits the current profile |
| `POST` | `/api/auth/password/change/` | Authenticated; validates current password and changes it |
| `POST` | `/api/auth/password/reset/` | Public; requests reset instructions |
| `POST` | `/api/auth/password/reset/confirm/` | Public; validates the one-time reset token and sets a new password |
| `GET` | `/api/auth/customer/access/` | Active customer only |
| `GET` | `/api/auth/admin/access/` | Active administrator only |

Registration and login return a short-lived `access` token and a safe user
profile. The refresh token is **never returned in JSON**: it is held in an
HttpOnly cookie. The profile serializer does not expose password hashes, role
assignment controls, or staff flags. Unknown and suspended accounts receive
generic credential errors.

## Browser token handling

The React client keeps the five-minute access token in memory only (not
`localStorage` or `sessionStorage`) and sends it as a Bearer token. The
one-day refresh token is a `Secure` in production, `HttpOnly`, `SameSite`
cookie scoped to `/api/auth/`. The Axios client includes credentials and the
CSRF header on unsafe methods. On a protected `401`, it performs one
single-flight refresh and retries the original request; an expired/invalid
refresh token clears the in-memory session and protected routes return to
login.

Logout blacklists the current refresh token and clears its cookie. Since access
JWTs are stateless, an already-issued access token can remain valid for up to
five minutes; the browser discards it immediately. Password change/reset also
blacklists outstanding refresh tokens.

For local development, the Vite app and API both use the `localhost` hostname
and `SameSite=Lax`. For production, use a shared-site custom domain where
possible, enable secure cookies, and allow the exact frontend origin in both
`DJANGO_CORS_ALLOWED_ORIGINS` and `DJANGO_CSRF_TRUSTED_ORIGINS`. If the frontend
and API are cross-site, configure both cookie SameSite values as `None` and
Secure as `True`; browsers may still restrict third-party cookies.

## Password reset email

The default development email backend writes reset links to the Django
server's console. The reset request always returns the same message whether an
email exists or not. Configure `EMAIL_HOST`, `EMAIL_PORT`, TLS, sender, and
credentials through environment variables or a managed secrets store for
production. Never include SMTP credentials in source control.

## Validation

Email addresses are normalized and checked case-insensitively before creation;
the unique database constraint handles concurrent duplicate requests. Phone
numbers accept common international formatting and must contain 7–15 digits.
Django's configured password validators run during registration, password
change, and password reset. API errors are returned as field-level validation
messages where possible.

Run the API tests with `python manage.py test accounts bookings`.
