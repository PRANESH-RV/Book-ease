# Deploy BookEase as one Vercel service

The repository-root [vercel.json](../vercel.json) deploys one Django application. Django handles the API and serves the built React/Vite app for the root path and client-side routes. Vercel serves collected static assets from its CDN.

## Project setup

1. Import the repository into Vercel and set the project root to the repository root, where `vercel.json` and the root `requirements.txt` are located.
2. Configure the environment variables below for Preview and Production. They apply to this one application; keep secret values in Vercel and do not commit them.
3. Build and test a Preview deployment before promoting it to Production.
4. Add the deployment hostname to the Django host, CORS, CSRF, and frontend URL settings.
5. Run database migrations once using a controlled deployment or CI runner. Do not run migrations per request or assume a Vercel function's filesystem is persistent.

The root `requirements.txt` installs the existing backend dependencies. The configured build command installs the frontend dependencies, builds Vite assets, and runs Django `collectstatic`. Django routes `/api/*` to the API and sends other application paths to the built frontend. The frontend uses `/api` for same-origin API requests, so there are no internal service bindings.

## Environment variables

Set values appropriate to the Vercel project and external services:

```text
DJANGO_SECRET_KEY=<unique secret of at least 50 characters>
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=<exact deployed hostname>
DJANGO_CORS_ALLOWED_ORIGINS=https://<exact deployed hostname>
DJANGO_CSRF_TRUSTED_ORIGINS=https://<exact deployed hostname>
FRONTEND_URL=https://<exact deployed hostname>
DATABASE_URL=mysql://<app-user>:<url-encoded-password>@<mysql-host>:3306/<database>
AWS_STORAGE_BUCKET_NAME=<private-image-bucket>
AWS_S3_REGION_NAME=<aws-region>
```

Also configure secure refresh/CSRF cookie settings and production SMTP values as documented in [backend/.env.production.example](../backend/.env.production.example). Use exact origins; do not use wildcard CORS origins.

`DATABASE_URL` must point to durable MySQL. Do not use SQLite for production because function filesystems are ephemeral. Vercel-hosted Django cannot use an EC2 instance profile: configure narrowly scoped AWS access through an approved Vercel/AWS identity integration or another restricted credential mechanism. Never expose AWS credentials in frontend variables.

## Network and persistence requirements

Vercel-hosted functions run outside the EC2 VPC. Before selecting this topology, establish secure, supported connectivity from Vercel to RDS and restrict database ingress to that connectivity. Do not open MySQL port 3306 to `0.0.0.0/0`. If secure Vercel-to-RDS access cannot be provided, keep Django on EC2 and use the separate [AWS deployment guide](./deployment.md) instead.

Uploads must use durable object storage such as the configured S3 backend; local function storage is not durable. Configure bucket permissions and image delivery deliberately.

## Local validation and deployment

For local development, the Vite dev server still proxies `/api` to Django at `127.0.0.1:8000`. From the repository root:

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
python backend/manage.py collectstatic --noinput
python backend/manage.py runserver 127.0.0.1:8000
```

The built frontend is available from Django at `http://127.0.0.1:8000/`. To use the Vite dev server instead, run `npm --prefix frontend run dev` and open `http://localhost:5173`.

Deploy only after configuring production environment variables and database connectivity:

```powershell
npx vercel login
npx vercel link
npx vercel dev --local
npx vercel deploy
npx vercel deploy --prod
```

After deployment, verify `/api/health/`, catalog loading, login/refresh cookies, registration, booking flows, admin authorization, image uploads, and database persistence. Run booking concurrency tests against the production MySQL engine. This configuration has not itself been deployed or validated against a Vercel project.
