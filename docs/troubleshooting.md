# BookEase Deployment Troubleshooting

Run commands as the environment owner and capture only sanitized output.

## Gunicorn is down

```bash
sudo systemctl status bookease --no-pager
sudo journalctl -u bookease -n 200 --no-pager
sudo ss -ltnp | grep ':8000'
```

Check `.env` permissions and Django startup:

```bash
cd /opt/bookease/backend
sudo -u ubuntu env $(sudo grep -v '^#' .env | xargs) .venv/bin/python manage.py check --deploy
```

Do not output `.env` to terminals or support tickets.

## Nginx 502 or connection refused

```bash
curl -v http://127.0.0.1:8000/api/health/
sudo nginx -t
sudo systemctl status nginx --no-pager
sudo tail -n 100 /var/log/nginx/error.log
```

Confirm Gunicorn is listening and Nginx `proxy_pass` is `http://127.0.0.1:8000`.

## Django reports disallowed host

Set `DJANGO_ALLOWED_HOSTS=api.example.com` or the exact production API hostname, then restart:

```bash
sudo systemctl restart bookease
```

Do not add `*` in production.

## CORS or CSRF failures

Confirm the exact scheme and origin:

```text
Frontend origin: https://bookease.example.com
CORS: https://bookease.example.com
CSRF trusted origin: https://bookease.example.com
```

For cross-site Vercel-to-EC2 cookies, use `Samesite=None`, `Secure=True`, and HTTPS. Vercel preview domains must not be added unless explicitly approved.

Check browser response headers:

```bash
curl -i -H 'Origin: https://bookease.example.com' https://api.example.com/api/health/
```

## Database connection failures

```bash
mysql -h '<rds-endpoint>' -u '<application-user>' -p bookease -e "SELECT 1"
sudo journalctl -u bookease -n 200 --no-pager | grep -iE 'database|mysql|operational'
```

Verify RDS endpoint, VPC routing, security group, TLS settings, database name, and application user grants.

Do not add `0.0.0.0/0` to RDS ingress. RDS should allow only EC2's security group.

## Migration failures

Stop the application from processing new writes, preserve database logs, and restore or inspect from the pre-migration snapshot:

```bash
cd /opt/bookease/backend
source .venv/bin/activate
python manage.py showmigrations
python manage.py migrate --plan
```

Never run migrations as a speculative fix. Review SQL and snapshot before each deployment.

## Image upload failures

1. Confirm EC2 has the correct IAM instance role.
2. Confirm bucket and region.
3. Confirm no public bucket policy is used; CloudFront/OAC should serve public objects.
4. Confirm role policy covers `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` only under `service-images/*`.
5. Inspect Gunicorn logs.

```bash
aws sts get-caller-identity
aws s3 ls "s3://<bucket>/service-images/" --region "<region>"
```

## SSL certificate failures

```bash
sudo certbot certificates
sudo certbot renew --dry-run
sudo nginx -t
sudo systemctl status nginx --no-pager
```

DNS for `api.example.com` must resolve to EC2 before Certbot issuance.

## Static files missing

```bash
cd /opt/bookease/backend
source .venv/bin/activate
python manage.py collectstatic --noinput
sudo nginx -t
sudo tail -n 50 /var/log/nginx/error.log
```

The alias in Nginx must match `DJANGO_STATIC_ROOT`.

## Frontend route 404

Confirm `frontend/vercel.json` is deployed and contains the SPA rewrite. Verify the Vercel project root is `frontend` or that the build command runs from `frontend`.

## Frontend cannot reach API

Verify in browser:

```text
VITE_API_BASE_URL=https://api.example.com/api
```

Rebuild/redeploy Vercel after changing Vite environment variables. Browser environment variables are baked at build time.

## Login refresh loop

Check:

- API is HTTPS.
- Frontend is HTTPS.
- Refresh cookie is Secure and SameSite=None.
- CORS allows exact frontend origin and credentials.
- CSRF cookie and header are present on POST/PUT/PATCH/DELETE requests.
- EC2 clock is synchronized.
