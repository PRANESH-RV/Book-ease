# Production Deployment Checklist

Do not mark deployment complete until every applicable check passes.

## AWS and network

- [ ] EC2 is current and patched.
- [ ] EC2 uses an IAM instance role; no AWS access keys exist in environment files or Git.
- [ ] SSH is restricted to an approved source.
- [ ] RDS is private, encrypted, and in a private subnet.
- [ ] RDS security group allows 3306 only from the EC2 security group.
- [ ] RDS automated backups and deletion protection are enabled.
- [ ] S3 blocks public access and has versioning enabled.
- [ ] CloudFront/S3 delivery is tested if public image URLs are required.
- [ ] DNS for API and frontend is correct.

## Backend

- [ ] `DJANGO_DEBUG=False`.
- [ ] Secret is unique, at least 50 characters, and stored only on EC2/secrets manager.
- [ ] `ALLOWED_HOSTS` contains only real API hostnames.
- [ ] CORS and CSRF origins are exact HTTPS frontend origins.
- [ ] Refresh and CSRF cookies are Secure and configured for cross-site use.
- [ ] SSL is valid and Certbot renewal is enabled.
- [ ] Gunicorn is enabled in systemd and restarted successfully.
- [ ] Nginx forwards `X-Forwarded-Proto` and runs TLS only for public traffic.
- [ ] Static files are collected.
- [ ] Migrations complete; `makemigrations --check --dry-run` reports no changes.
- [ ] `check --deploy` has no unresolved critical warnings.
- [ ] `seed_production_categories` was run once and category records were reviewed.
- [ ] Confirmation email provider is tested.

## Data and operations

- [ ] RDS application credentials are separate from master credentials.
- [ ] Database backup snapshot exists.
- [ ] Restore procedure was tested on an isolated database.
- [ ] Initial production data decision is documented.
- [ ] Initial administrator account is created with MFA-protected owner controls where available.
- [ ] Database and S3 restore ownership and responsibility are documented.
- [ ] Logs are captured and alerts exist for 5xx and service failure.

## Frontend

- [ ] `VITE_API_BASE_URL` uses `https://api.example.com/api`.
- [ ] Vercel production deployment is from the reviewed branch.
- [ ] `vercel.json` SPA rewrite is active.
- [ ] Custom frontend domain uses HTTPS.
- [ ] Login, refresh, logout, registration, and profile work across the frontend/backend domains.

## End-to-end tests

- [ ] Public catalog loads.
- [ ] Search, filters, sorting, and pagination work.
- [ ] Registration/login/password reset work.
- [ ] Service detail and image loading work.
- [ ] Booking availability and create/cancel work.
- [ ] Booking conflict scenarios pass against RDS.
- [ ] Completed booking review submission works.
- [ ] Admin login and permissions work.
- [ ] Admin CRUD, image upload, booking actions, and charts work.
- [ ] Mobile layouts pass at 320, 375, 768, and 1024 pixel widths.
- [ ] HTTPS, CORS, CSRF, and 401/403/404/429 responses were observed in browser/network tools.
- [ ] No credentials appear in browser, source, logs, or Git history.

## Sign-off

- [ ] Application owner signs off.
- [ ] Infrastructure owner signs off.
- [ ] Deployment date and version recorded.
- [ ] Rollback snapshot and rollback owner recorded.
