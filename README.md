# BookEase

BookEase is a responsive, full-stack reservation platform for discovering and booking barber shops, hotels, and function halls. It combines a React customer experience with an administrator workspace and a Django REST API backed by MySQL.

## 1. Problem Statement

Customers often use disconnected channels to compare local services, check availability, and manage reservations. Businesses also need one secure place to manage listings, capacity, prices, bookings, customer accounts, and revenue.

BookEase addresses these problems with one searchable catalog, category-specific booking flows, server-validated availability, centralized booking history, and role-protected administration.

## 2. Project Objectives

- Provide a polished and mobile-responsive service discovery experience.
- Centralize barber, hotel, and function-hall reservations.
- Prevent invalid, overlapping, and double bookings.
- Keep prices and availability calculations on the backend.
- Protect customer and administrator operations with authentication and role permissions.
- Store all production service and booking data in MySQL.
- Support private S3 image storage, AWS EC2 hosting, RDS, Vercel, HTTPS, and auditable administration.

## 3. Technology Stack

| Area | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, React Router, Axios, Lucide React |
| Backend | Python, Django 5, Django REST Framework, SimpleJWT, django-environ |
| Database | SQLite for local development/tests; MySQL 8 on Amazon RDS |
| Storage | Local Django media storage for development; Amazon S3 and CloudFront for production |
| Infrastructure | Amazon EC2, Amazon RDS, Amazon S3, CloudFront, Nginx, Gunicorn, systemd |
| Frontend hosting | Vercel |
| TLS | Nginx with Let's Encrypt/Certbot |

## 4. System Architecture

```mermaid
flowchart LR
    User[Customer or Administrator] -->|HTTPS| V[Vercel\nReact/Vite SPA]
    V -->|CORS and CSRF\nBearer JWT + refresh cookie| N[Nginx\nTLS reverse proxy]
    N --> G[Gunicorn\nDjango REST Framework]
    G --> R[(Amazon RDS\nMySQL 8)]
    G -->|EC2 IAM role| S[(Amazon S3\nprivate service images)]
    S --> C[CloudFront\nOrigin Access Control]
    C --> V
    G --> E[SMTP provider]
```

The source diagram is maintained at [deploy/architecture.mmd](./deploy/architecture.mmd).

## 5. Features

### Customer experience

- Searchable catalog and category routes
- Barber shop, hotel, and function-hall listings
- Service details, images, prices, staff, rooms, facilities, and ratings
- Live availability checks
- Atomic server-calculated reservations
- Booking references and booking history
- Cancellation
- Registration, login, refresh, logout, password change/reset, and profile management

### Administrator workspace

- Business metrics and revenue summaries
- Booking analytics and recent activity
- Category management
- Service CRUD and category-specific details
- Validated image uploads and image deletion
- Booking search, filters, confirmation, rejection, cancellation, and completion
- Customer booking history
- Account activation and deactivation
- Administrative audit records

### Booking protections

- Category and service consistency validation
- Past-date and invalid interval rejection
- Hotel night and room calculations
- Barber opening-hours and service-duration validation
- Hall capacity and event-type validation
- Transactional row locking and availability rechecks
- Confirmed, pending, rejected, cancelled, and completed statuses
- UUID booking references

## 6. Folder Structure

```text
BookEase/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   └── utils/
│   └── vercel.json
├── backend/
│   ├── accounts/
│   ├── services_app/
│   ├── bookings/
│   ├── dashboard/
│   ├── config/
│   ├── gunicorn.conf.py
│   └── manage.py
├── deploy/
├── docs/
└── README.md
```

## 7. Database Schema

Core Django models:

- `User`: email, password, full name, phone, role, account status, permissions
- `Category`: supported booking category code, name, and description
- `Service`: business information, location, currency, price, availability, and category
- `ServiceImage`: alt text, sorting, storage key or uploaded S3/file image
- `BarberDetails`, `BarberOffering`, `BarberStaff`
- `HotelDetails`, `HotelRoomType`
- `FunctionHallDetails`
- `Booking`: customer, service, category-specific resources, dates, times, guest count, rooms, server-calculated price, status, and UUID reference
- `Payment`: booking payment amount, currency, and status
- `Review`
- `AdminActionLog`: administrator action, target, actor, details, and timestamp

The detailed model and migration information is in [docs/database.md](./docs/database.md) and [docs/database-migrations.md](./docs/database-migrations.md).

## 8. API Documentation

All API endpoints are under `/api/`.

| Area | Main endpoints |
|---|---|
| Health | `GET /api/health/` |
| Authentication | `GET /api/auth/csrf/`, `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/token/refresh/`, `POST /api/auth/logout/` |
| Profile | `GET/PATCH /api/auth/me/`, `POST /api/auth/password/change/` |
| Password reset | `POST /api/auth/password/reset/`, `POST /api/auth/password/reset/confirm/` |
| Catalog | `GET /api/services/categories/`, `GET /api/services/`, `GET /api/services/{id}/` |
| Reviews | `GET/POST /api/services/{id}/reviews/` |
| Availability | `GET /api/bookings/availability/` |
| Customer bookings | `GET/POST /api/bookings/`, `POST /api/bookings/{id}/cancel/` |
| Administrator | `/api/admin/overview/`, `/api/admin/categories/`, `/api/admin/services/`, `/api/admin/services/{id}/images/`, `/api/admin/bookings/`, `/api/admin/users/` |

See [docs/api.md](./docs/api.md) for filters, payload examples, status codes, authentication, throttles, and error behavior. See [docs/authentication.md](./docs/authentication.md) for token and CSRF behavior.

## 9. Local Installation

### Requirements

- Node.js 20.19+ or 22.12+
- Python 3.10+
- MySQL 8+ for shared or production testing

### Frontend

Windows PowerShell:

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

The frontend runs at `http://localhost:5173`.

### Backend

Windows PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py seed_production_categories
python manage.py test accounts services_app bookings dashboard
python manage.py runserver 127.0.0.1:8000
```

SQLite is used when `DATABASE_URL` is blank. Generate a local Django secret if needed:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

Optional representative development data:

```powershell
python manage.py seed_sample_data
```

Do not use the sample-data command for real production launches.

## 10. Environment Variables

### Frontend

```text
VITE_API_BASE_URL=http://127.0.0.1:8000/api
VITE_SERVICE_IMAGE_BASE_URL=
```

Set `VITE_API_BASE_URL` to `https://api.example.com/api` in Vercel production.

### Backend

The templates are:

- [frontend/.env.example](./frontend/.env.example)
- [frontend/.env.production.example](./frontend/.env.production.example)
- [backend/.env.example](./backend/.env.example)
- [backend/.env.production.example](./backend/.env.production.example)
- [docs/deployment-env.example](./docs/deployment-env.example)

Never commit populated `.env` files or AWS/database credentials.

## 11. AWS Deployment

Follow [docs/deployment.md](./docs/deployment.md) for exact commands covering RDS, EC2, private S3, CloudFront, IAM roles, Gunicorn, systemd, Nginx, DNS, and HTTPS.

Before AWS deployment:

1. Create private RDS MySQL with a restricted application user.
2. Create private S3 storage and attach an EC2 instance-role policy.
3. Launch Ubuntu on EC2 and allocate an Elastic IP.
4. Configure DNS for `api.example.com`.
5. Copy repository and `.env.production.example` to EC2.
6. Run migrations and production-category seeding.
7. Collect static files and create an administrator.
8. Configure HTTPS with Certbot.
9. Test health, CORS, JWT cookies, bookings, MySQL concurrency, and S3 uploads.

## 12. Vercel Deployment

The committed [frontend/vercel.json](./frontend/vercel.json) rewrites unknown routes to `index.html`.

```powershell
cd frontend
npm install
npx vercel login
npx vercel link
npx vercel env add VITE_API_BASE_URL production
npx vercel --prod
```

Set Vercel:

- Root Directory: `frontend`
- Build Command: `npm run build`
- Output Directory: `dist`
- Production variable: `VITE_API_BASE_URL=https://api.example.com/api`

Configure the frontend custom domain and add the exact HTTPS origin to Django CORS and CSRF settings.

## 13. Screenshots

Add final deployment screenshots here:

- [ ] Home page
- [ ] Barber shop catalog
- [ ] Hotel catalog
- [ ] Function-hall catalog
- [ ] Service detail and booking form
- [ ] Customer dashboard
- [ ] Booking history
- [ ] Login and registration
- [ ] Administrator overview
- [ ] Administrator service and booking management
- [ ] Mobile layouts

## 14. Future Enhancements

- Payment gateway integration
- Push notifications and SMS reminders
- Calendar synchronization
- Advanced analytics and exports
- Multi-currency pricing
- Staff schedules and leave management
- Service reviews with moderation
- Redis caching and Celery background jobs
- CI/CD pipelines and infrastructure as code
- Multi-region disaster recovery

## 15. Validation Status

The repository has passed local backend tests and frontend production builds. AWS resources, RDS MySQL, Vercel production deployment, real HTTPS certificates, and cross-cloud end-to-end smoke tests must be checked in the deployment environment before any production-success claim.

For the local release procedure, use [docs/deployment-checklist.md](./docs/deployment-checklist.md) and [docs/troubleshooting.md](./docs/troubleshooting.md). For the final submission record, use [docs/final-submission-checklist.md](./docs/final-submission-checklist.md).
