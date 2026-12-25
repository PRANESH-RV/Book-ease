# BookEase Final Project Submission Checklist

Use this checklist before submission. Mark only items actually tested.

## Source and documentation

- [ ] Final source is in the submission repository.
- [ ] No `.env`, private key, AWS access key, database password, or live token is committed.
- [ ] `README.md` contains setup, architecture, features, database, APIs, deployment, screenshots, and future work.
- [ ] API and database documentation match the current implementation.
- [ ] Deployment and troubleshooting guides are complete.
- [ ] Screenshot placeholders are replaced with real application screenshots.
- [ ] Repository contains no temporary administrator account or sample credential.

## Frontend

- [ ] Home page loads and service/category data comes from the API.
- [ ] Barber, hotel, function-hall, and generic catalog routes load.
- [ ] Service detail route loads directly and from a catalog card.
- [ ] Registration, login, refresh, logout, profile, and password flows work.
- [ ] Customer dashboard and booking history redirect unauthenticated users.
- [ ] Administrator route redirects unauthenticated and non-admin users.
- [ ] Navigation works on desktop and mobile.
- [ ] Responsive layout passes 320, 375, 768, 1024, and desktop widths.
- [ ] Loading, empty, error, timeout, and retry states are visible when applicable.
- [ ] Image fallbacks prevent broken listing/detail images.
- [ ] Browser console has no application errors.
- [ ] Production Vite build succeeds.

## Backend

- [ ] Health endpoint works.
- [ ] Django migrations are complete and migration checks pass.
- [ ] Service category, catalog, search, filter, detail, and review APIs work.
- [ ] Registration, login, refresh, profile, logout, and password reset APIs work.
- [ ] Suspended and closed accounts cannot authenticate or perform customer operations.
- [ ] Customer role is required for customer booking operations.
- [ ] Administrator role is required for every dashboard API.
- [ ] Invalid dates, past dates, wrong resources, and wrong categories are rejected.
- [ ] Barber, hotel, and hall availability calculations are correct.
- [ ] Booking totals are calculated server-side.
- [ ] Concurrent bookings are tested against MySQL/InnoDB.
- [ ] Duplicate and overlapping bookings are rejected.
- [ ] Booking cancellation follows the backend status rules.
- [ ] All backend tests pass or every environment-dependent skip is documented.

## Administrator

- [ ] Overview totals and revenue work.
- [ ] Category names and descriptions update customer-facing labels.
- [ ] Barber, hotel, and hall service CRUD works.
- [ ] Invalid category-specific payloads are rejected.
- [ ] Image upload validates type, dimensions, size, and storage.
- [ ] Booking search and status/category filters work.
- [ ] Confirm, reject, cancel, and complete transitions follow backend rules.
- [ ] Customer list and account activation/deactivation work.
- [ ] Administrative actions create audit records.
- [ ] Customer cannot invoke administrator APIs even by calling the API directly.

## AWS and production

- [ ] RDS is private and reachable only from approved backend infrastructure.
- [ ] RDS connection and migrations were tested.
- [ ] EC2 Gunicorn process is enabled and healthy.
- [ ] Nginx reverse proxy and HTTPS certificate are valid.
- [ ] Certbot renewal is configured.
- [ ] `DJANGO_DEBUG=False`.
- [ ] Allowed hosts, CORS, CSRF, and frontend URL are exact.
- [ ] JWT and CSRF cookies use production-safe settings.
- [ ] S3 blocks public access and EC2 uses an IAM role.
- [ ] CloudFront/OAC serves uploaded image URLs.
- [ ] Static files are collected.
- [ ] Production category data is loaded.
- [ ] Administrator account exists in the secrets-managed environment.
- [ ] AWS backend health endpoint is reachable over HTTPS.
- [ ] RDS concurrency and locking are tested.
- [ ] Logs and recovery procedures are documented.

## Vercel

- [ ] Vercel root directory is `frontend`.
- [ ] `VITE_API_BASE_URL` is set in production.
- [ ] Production build succeeds on Vercel.
- [ ] Custom domain and HTTPS certificate are valid.
- [ ] SPA direct route refreshes work.
- [ ] Frontend can register, authenticate, browse, and book against the deployed API.

## Final sign-off

- [ ] Application owner reviewed the customer experience.
- [ ] Infrastructure owner reviewed AWS security.
- [ ] Database backup and restore procedure were reviewed.
- [ ] Rollback release and database snapshot are identified.
- [ ] Submission date and deployed commit/branch are recorded.
- [ ] Remaining known limitations are listed honestly.
