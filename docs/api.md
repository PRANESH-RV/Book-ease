# BookEase API

The React client talks to Django REST Framework through the shared Axios client. Set `VITE_API_BASE_URL` in `frontend/.env.local` to the API root (for example, `http://127.0.0.1:8000/api`). Frontend and backend settings remain in separate environment files.

Public service and category reads come from Django's configured database. Point the backend's `DATABASE_URL` at MySQL for shared and production environments; the SQLite default is intended only for local development and tests.

## Public endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health/` | Backend health check |
| `GET` | `/api/services/categories/` | List categories stored in the database |
| `GET` | `/api/services/` | List available services |
| `GET` | `/api/services/?category=barber_shop` | Filter by category (`barber_shop`, `hotel`, or `function_hall`) |
| `GET` | `/api/services/?search=Portland&city=Portland` | Search business name, description, address, or city and filter by city |
| `GET` | `/api/services/?min_price=20&max_price=100&min_rating=4&sort=price_asc&page=2` | Filter by price and rating; sort by recommendation, rating, or price; page size is 12 (maximum 48) |
| `GET` | `/api/services/{id}/` | Fetch a service and its category-specific details |
| `GET`, `POST` | `/api/services/{id}/reviews/` | List reviews or submit a 1–5-star review after completing a booking |

Service list and detail responses include category, images, availability, ratings, and barber offerings/hours, hotel room types, or function-hall capacity/events/facilities as applicable. Paginated service responses contain `count`, `next`, `previous`, and `results`. Unsupported filters and invalid price ranges return `400`.

## Authentication and profile

Mutating authentication requests must first obtain a CSRF cookie using `GET /api/auth/csrf/`. The client sends the CSRF token on state-changing requests. Login and registration return a short-lived access token and set the refresh token in an HTTP-only cookie; Axios sends the access token as a bearer token and refreshes it after an expired-access `401`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register/` | Create a customer account |
| `POST` | `/api/auth/login/` | Sign in |
| `POST` | `/api/auth/token/refresh/` | Refresh the access token using the refresh cookie |
| `POST` | `/api/auth/logout/` | Revoke the refresh session |
| `GET` | `/api/auth/me/` | Read the authenticated profile |
| `PATCH` | `/api/auth/me/` | Update profile details |
| `POST` | `/api/auth/password/change/` | Change password |
| `POST` | `/api/auth/password/reset/` | Request a password reset |
| `POST` | `/api/auth/password/reset/confirm/` | Confirm a password reset |
| `GET` | `/api/auth/customer/access/` | Check customer-role access |
| `GET` | `/api/auth/admin/access/` | Check administrator-role access |

Registration, login, CSRF, and password-reset endpoints are public. Token refresh and logout use the refresh cookie; profile, password-change, and role-access endpoints require a bearer access token.

## Customer bookings

Booking history, creation, and cancellation require an authenticated customer access token. Creation validates inventory, dates, category-specific details, and pricing on the backend.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/bookings/availability/` | Check barber slots, hotel inventory/price, or hall availability/price using category-specific query parameters |
| `GET` | `/api/bookings/` | List the current customer's booking history |
| `POST` | `/api/bookings/` | Atomically recheck availability and create a confirmed reservation |
| `POST` | `/api/bookings/{id}/cancel/` | Cancel an eligible future booking |

The availability endpoint is public and read-only. Pass `service` and `booking_category`, plus the fields for the selected category:

- Barber: `start_date`, `barber_offering`, and optional `barber_staff`. Returns `available_slots` with local start/end times, barber IDs/names, and server prices.
- Hotel: `start_date`, `end_date`, `hotel_room_type`, `rooms_reserved`, and `number_of_guests`. Returns availability, rooms remaining, nights, total price, and currency.
- Function hall: `start_date`, `start_time`, `duration_minutes` (1-1440), `number_of_guests`, and `event_type`. Returns availability, capacity, computed end time, event price, and currency.

Prices are calculated from database records. Prices sent by clients are ignored. A successful booking response contains a unique UUID `reference` and `CONFIRMED` status. Availability can change between the preflight and submit requests, so booking creation always checks again within its transaction.
Booking references are shown in customer booking history and confirmation emails. Customer cancellation is available only for pending or confirmed bookings before the scheduled start date in the service's local time zone; administrators can cancel pending or confirmed bookings.

## Administrator dashboard

Every `/api/admin/` endpoint requires a bearer access token for an active `ADMIN` account. The server enforces this with `IsAdministrator`; frontend route protection is only a navigation convenience. List endpoints use limit/offset pagination (25 records by default, 100 maximum).

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/overview/` | User/service/booking totals, successful payments by currency, six-month booking chart, recent bookings, and recent admin activity |
| `GET`, `POST` | `/api/admin/categories/` | List categories or add one of the supported booking categories |
| `PATCH`, `DELETE` | `/api/admin/categories/{id}/` | Rename/update a category or delete it when no services use it |
| `GET`, `POST` | `/api/admin/services/` | Search/filter listings or create a category-specific service |
| `PATCH`, `DELETE` | `/api/admin/services/{id}/` | Edit service details/pricing/availability or delete a service without booking history |
| `POST` | `/api/admin/services/{id}/images/` | Upload a JPG, PNG, WEBP, or GIF image (maximum 5 MB) using multipart form data |
| `DELETE` | `/api/admin/services/{id}/images/{image_id}/` | Delete a service image |
| `GET` | `/api/admin/bookings/` | Search bookings; filter by `booking_category` and `status` |
| `POST` | `/api/admin/bookings/{id}/action/` | Change status using `{"action":"confirm"}`, `{"action":"reject"}`, `{"action":"cancel"}`, or `{"action":"complete"}` |
| `GET` | `/api/admin/users/` | Search/filter customer accounts and view booking counts |
| `POST` | `/api/admin/users/{id}/status/` | Activate/deactivate a customer using `{"active":true|false}` |

Service create/update requests include the common service fields, `category` (a category ID), and exactly one matching detail object: `barber` (working days, opening/closing times, offerings, and staff), `hotel` (room types, capacity, nightly price, and inventory), or `function_hall` (capacity, event types, facilities, and event price). Prices are validated and stored from the admin request; booking prices remain server-calculated. Category codes are limited to the three supported booking engines; category names and descriptions are editable.

Booking confirmation repeats availability checks in a database transaction. Rejection applies to pending bookings, cancellation to pending/confirmed bookings, and completion to confirmed bookings after their scheduled end. Service/category, booking, image, and account changes are written to `AdminActionLog`; deactivating a customer also revokes their refresh tokens. Revenue is the sum of successful `Payment` records, grouped by currency, not the value of unpaid reservations.

Uploaded images use Django's configured storage. For local development, `DJANGO_MEDIA_ROOT` defaults to `backend/media` and Django serves `DJANGO_MEDIA_URL` while `DJANGO_DEBUG=True`. For S3, set `AWS_STORAGE_BUCKET_NAME` and `AWS_S3_REGION_NAME`; optionally configure `AWS_S3_CUSTOM_DOMAIN`. Use an IAM role rather than committed/static credentials, and configure the bucket or CDN policy to serve the uploaded images. Set `DATABASE_URL` to MySQL for shared booking and administration data.

Booking creation and administrator confirmation send confirmation email after the database transaction commits. Configure `DJANGO_EMAIL_BACKEND`, SMTP environment values, and `DEFAULT_FROM_EMAIL`; delivery failures are logged without undoing a confirmed reservation. Authentication, booking writes, reviews, and image uploads are rate-limited by DRF throttles.

## Errors, timeout, and CORS

The shared Axios client uses a 15-second request timeout. The interface surfaces timeout and connection errors, DRF validation messages, and authentication/authorization errors; catalog and booking views also expose retry or empty states.

Validation failures use `400`, unauthenticated requests use `401`, insufficient role permissions use `403`, and missing services use `404`. Responses include a DRF `detail` message or field-level validation messages for the client to display. API filtering uses Django ORM query parameters rather than interpolated SQL. Unexpected server errors are logged server-side and are not returned as traceback details when `DEBUG=False`.

Set `DJANGO_CORS_ALLOWED_ORIGINS` and `DJANGO_CSRF_TRUSTED_ORIGINS` in `backend/.env` to the exact frontend origin, including scheme and port. For the default Vite development server, both include `http://localhost:5173`. If Vite is opened through a different hostname or port, add that exact origin to both settings. Keep credentials enabled for refresh and CSRF cookies, and use secure cookies and HTTPS in production.

In production set `DJANGO_DEBUG=False`, secure cookie flags, `DJANGO_SECURE_SSL_REDIRECT=True`, an appropriate HSTS duration, exact allowed hosts, and exact CORS/CSRF origins. Django's security middleware adds content-type, referrer, and cross-origin opener protections. Keep all secrets in the process environment or a secrets manager; `.env` files are ignored by Git.
