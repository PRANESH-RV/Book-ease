# BookEase database

The schema uses Django-managed primary keys, foreign keys, `created_at` and
`updated_at` timestamps. Production uses MySQL/InnoDB; local development defaults
to SQLite. `accounts.User` is the authentication model and stores passwords
through Django's password hashers, never as plain text.

## Relationships

```text
User 1 ── * Booking * ── 1 Service * ── 1 Category
  │                       │
  │                       ├── 1 * ServiceImage
  │                       ├── 0..1 BarberDetails ── * BarberOffering
  │                       │                     └── * BarberStaff
  │                       ├── 0..1 HotelDetails ── * HotelRoomType
  │                       └── 0..1 FunctionHallDetails
  │
  ├── * Review * ── 1 Service
  └── 0..1 confirmed_by on Booking

Booking 1 ── * Payment
Booking * ── 0..1 BarberOffering
Booking * ── 0..1 BarberStaff
Booking * ── 0..1 HotelRoomType

User 1 ── * AdminActionLog
```

- **User:** email is the unique login identifier. Role and account status are
  constrained values; `is_active` is derived from account status for Django
  authentication. `confirmed_by` records the administrator who confirmed a
  reservation.
- **Category → Service:** each service belongs to one of the three constrained
  category codes. A category cannot be deleted while services use it.
- **Service:** stores business/contact/location information, a base price,
  currency, IANA time zone, and availability state. The
  `(category, business_name, city)` tuple is unique. Service images can
  reference external storage keys or validated uploaded files managed by
  Django storage.
- **Category details:** a service has at most one matching detail record.
  Barber details own offerings (price/duration) and staff; hotel details own
  room types (capacity, nightly price, inventory); function-hall details store
  capacity, supported event types, event price, and facilities.
- **Booking:** belongs to a customer and service and snapshots its category,
  price, currency, service time zone, requested dates/times, and status.
  Category-specific resource foreign keys select a barber/offering or hotel
  room type. A booking has many payment attempts; a customer can review a
  service once after completing a booking.
- **Payments and reviews:** transaction references are unique when supplied;
  review ratings are constrained to 1–5. Foreign keys protect booking and
  review history from accidental deletion.
- **AdminActionLog:** records the administrator, action, target, request IP,
  timestamp, and non-secret change details. Target IDs are stored without
  foreign keys so deletion actions remain auditable.

## Constraints and indexes

Database checks enforce nonnegative prices, positive capacities/counts, valid
roles/statuses, valid rating bounds, and booking date/time ordering (including
hotel check-out after check-in). Unique constraints cover user email, category
codes, service identity, room/offering/staff names within their parent, image
ordering, payment transaction reference, and one review per customer/service.
Foreign keys use `PROTECT` for booking history and `CASCADE` for dependent
catalog detail/image records.

Indexes support catalog filtering by category/city/status, customer booking
history, service/category booking availability queries, payment status lookup,
and review lists.

Some cross-table rules (for example, that a room type belongs to the selected
hotel service) cannot be expressed as ordinary MySQL check constraints. They
are validated by the booking domain service before persistence and again when
an administrator confirms a booking. Admin service edits also prevent reducing
hall capacity or overlapping hotel inventory below active confirmed
reservations.

## Availability and confirmation

`bookings.services.create_booking()` validates customer/service/category
ownership, business hours, guest/room capacity, and computes prices on the
server. Within one database transaction it locks the service and the
category-specific resource, rechecks availability, and saves the reservation
as confirmed. The browser's availability check is advisory; confirmation
always performs the authoritative check again.

`confirm_booking()` remains available for legacy pending reservations. It uses
`transaction.atomic()` and locks the booking, service, category-specific
resource (`BarberDetails`/`BarberOffering`/`BarberStaff`, `HotelRoomType`, or
`FunctionHallDetails`), and matching confirmed reservations with
`select_for_update()`. It rechecks overlaps while holding those locks, then
records the confirming administrator. Locking the same resource row serializes
competing reservations and prevents double-booking or hotel inventory oversell
on MySQL/InnoDB. Intervals are half-open: a hotel room can
be booked again on its check-out date, and adjacent appointments can meet
exactly at the prior end time.

`GET /api/bookings/availability/` provides barber time slots, hotel inventory
and price quotes, and function-hall availability and event quotes. It does not
reserve inventory; only a successfully committed booking does. Concurrent
locking tests are enabled on database backends that support
`select_for_update()` and should be run against MySQL/InnoDB before deployment.

Barber/hall clock times are interpreted in and snapshot the service's IANA time zone.
Past service dates, nonexistent and ambiguous local times around daylight-saving
clock changes are rejected. Hotel prices use the number of nights, barber
prices use the selected offering, and hall prices use the event rate; booking
totals preserve the quote and currency at request time.

## Migrations and sample records

The initial migrations are in each app's `migrations/` directory. Apply them
and create development examples with:

```powershell
python manage.py migrate
python manage.py seed_sample_data
```

The seed command is idempotent and creates three services with category detail,
images represented by S3 keys, a customer, one pending booking/payment per
category, and a review. The demo customer is assigned an unusable password, so
there is no embedded demo credential.

**Custom user migration note:** `AUTH_USER_MODEL` must be configured before
the first migration in a new database. This workspace's empty scaffold SQLite
database was reset when the custom user model was added. If an existing
deployment already uses Django's default `auth.User`, do not point it at these
migrations as an in-place switch; plan and test a dedicated user-data migration
and backup first.

## Production backup and restore

- For Amazon RDS MySQL, enable automated backups and point-in-time recovery with
  a retention period that meets the service's recovery objectives. Encrypt
  backups with a managed KMS key, and take a manual snapshot before migrations
  or other data-changing releases.
- Keep service images in S3 with bucket versioning and lifecycle rules. Database
  snapshots do not include object data; protect and restore the bucket separately.
- For a self-managed MySQL deployment, schedule encrypted `mysqldump` backups
  using a protected client option file or secrets manager (never put passwords
  on a command line or in source control). Example:

  ```powershell
  mysqldump --defaults-extra-file="C:\secure\bookease-mysql.cnf" --single-transaction --routines --triggers --databases bookease > "C:\backups\bookease.sql"
  ```

- Store copies in a separate account/region, define retention and alert on
  failures, and run periodic restore drills against an isolated database. Verify
  both migrations and application reads after a restore. The local SQLite
  database is for development only and is not a production backup plan.
