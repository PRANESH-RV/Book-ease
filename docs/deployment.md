# Deploying BookEase to Vercel and AWS

> This guide describes the split-host topology with a Vercel frontend and Django on AWS EC2. For the single Vercel Django application that serves both the API and built frontend, see [vercel-deployment.md](./vercel-deployment.md). Do not use the EC2-only RDS network assumptions for a Vercel-hosted backend.

The deployment topology is:

- Vercel hosts the React/Vite SPA.
- EC2 runs Django, Gunicorn, and Nginx behind HTTPS.
- RDS MySQL stores application data.
- S3 stores service images.
- An EC2 instance role grants only the required S3 permissions.

See [architecture.mmd](../deploy/architecture.mmd). The repository does not contain deployment credentials.

## 1. Decide names and create DNS records

Choose values before provisioning:

```text
Frontend: https://bookease.example.com
Backend/API: https://api.example.com
AWS region: us-east-1
RDS identifier: bookease-prod
S3 bucket: a globally unique name such as bookease-prod-images-<random>
```

Create DNS later by pointing:

- `bookease.example.com` to Vercel DNS instructions.
- `api.example.com` to the EC2 Elastic IP or load balancer address.

## 2. Provision the RDS MySQL database

Keep RDS private. Do not assign RDS a public IP. Create a database security group that allows TCP 3306 only from the EC2 security group.

Use AWS CLI variables; never paste passwords into shell history when possible:

```powershell
$REGION = "us-east-1"
$DB_ID = "bookease-prod"
$DB_PASS = Read-Host "Enter RDS master password" -AsSecureString
# Convert SecureString to plain text only for AWS CLI stdin/argument; rotate and clear it afterward.
$DB_PASS_PLAIN = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
  [Runtime.InteropServices.Marshal]::SecureStringToBSTR($DB_PASS)
)

aws rds create-db-instance `
  --region $REGION `
  --db-instance-identifier $DB_ID `
  --db-instance-class db.t3.micro `
  --engine mysql `
  --engine-version 8.0 `
  --allocated-storage 20 `
  --storage-type gp3 `
  --storage-encrypted `
  --master-username bookease_admin `
  --master-user-password $DB_PASS_PLAIN `
  --db-name bookease `
  --vpc-security-group-ids sg-RDS_SECURITY_GROUP_ID `
  --db-subnet-group-name bookease-rds-private `
  --backup-retention-period 7 `
  --deletion-protection `
  --publicly-accessible false `
  --multi-az
```

Wait for readiness:

```powershell
aws rds wait db-instance-available --db-instance-identifier $DB_ID --region $REGION
aws rds describe-db-instances --db-instance-identifier $DB_ID --region $REGION `
  --query "DBInstances[0].Endpoint.Address" --output text
```

Create a least-privilege application user inside MySQL after RDS is reachable:

```sql
CREATE USER 'bookease_app'@'%' IDENTIFIED BY '<long-random-password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES,
      DROP, CREATE TEMPORARY TABLES ON bookease.* TO 'bookease_app'@'%';
FLUSH PRIVILEGES;
```

Use `CREATE`, `ALTER`, and `DROP` temporarily until migrations are complete; for a stricter operational role, remove DDL grants after migrations.

## 3. Create the private S3 bucket

Create a unique bucket and enable versioning/block-public-access:

```bash
export AWS_REGION=us-east-1
export BUCKET=bookease-prod-images-<random>

aws s3api create-bucket --bucket "$BUCKET" --region "$AWS_REGION"
aws s3api put-public-access-block \
  --bucket "$BUCKET" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-versioning --bucket "$BUCKET" \
  --versioning-configuration Status=Enabled
```

The application uses object keys under `service-images/`. Put CloudFront in front of S3 if public image delivery is required. A private bucket can be served through CloudFront with an Origin Access Control. Do not create a public S3 bucket.

Attach this policy to the EC2 instance role, replacing the bucket ARN:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:PutObjectAcl"
      ],
      "Resource": "arn:aws:s3:::<bucket>/service-images/*"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::<bucket>"
    }
  ]
}
```

Do not put AWS access keys in `.env`, GitHub, or Vercel. Verify role credentials from EC2:

```bash
curl -fsS http://169.254.169.254/latest/meta-data/iam/security-credentials/
aws sts get-caller-identity
```

## 4. Provision EC2

Launch Ubuntu 24.04 LTS on a private or public subnet. The public subnet is acceptable only behind Nginx with an Elastic IP; place RDS private. Configure its security group:

| Traffic | Source |
| --- | --- |
| SSH 22 | Your current IP only |
| HTTP 80 | 0.0.0.0/0 and ::/0 |
| HTTPS 443 | 0.0.0.0/0 and ::/0 |
| MySQL 3306 outbound | RDS security group |

Attach the least-privilege S3 role. Elastic IP or load balancer public DNS must remain stable.

On EC2:

```bash
sudo apt-get update
sudo apt-get upgrade -y
sudo apt-get install -y python3 python3-venv python3-pip nginx certbot python3-certbot-nginx mysql-client git

sudo mkdir -p /opt/bookease
sudo chown -R ubuntu:ubuntu /opt/bookease
cd /opt/bookease

git clone https://github.com/<org>/<repo>.git .
cd backend

python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

Copy and populate the production environment:

```bash
cp .env.production.example .env
chmod 600 .env
nano .env
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

Set `DJANGO_DEBUG=False`, exact allowed host, exact Vercel HTTPS origin, RDS URL, S3 bucket, and secure cookie settings. URL-encode special characters in `DATABASE_URL` password components.

## 5. Migrate and seed

Before migrations, verify RDS connectivity:

```bash
mysql -h '<rds-endpoint>' -u 'bookease_app' -p bookease -e "SELECT 1"
python manage.py check --deploy
python manage.py makemigrations --check --dry-run
python manage.py migrate --noinput
python manage.py collectstatic --noinput
python manage.py seed_production_categories
python manage.py createsuperuser
```

`createsuperuser` requires the custom user's email and full name, and will create an administrator account.

Initial production data is optional. Do not run the development seed automatically unless business-approved sample records are desired:

```bash
python manage.py seed_sample_data
```

The seed creates sample bookings and a sample user. For a real launch, prefer an admin-managed data import or a separate reviewed fixture.

For a migration rollback, take an RDS snapshot before the migration:

```bash
aws rds create-db-snapshot \
  --db-instance-identifier bookease-prod \
  --db-snapshot-identifier bookease-before-<yyyy-mm-dd>
```

Restore from a snapshot through RDS Console or CLI only after a tested migration plan.

## 6. Configure Gunicorn and systemd

Install the unit file:

```bash
sudo cp /opt/bookease/deploy/bookease.service /etc/systemd/system/bookease.service
sudo systemctl daemon-reload
sudo systemctl enable --now bookease
sudo systemctl status bookease --no-pager
sudo journalctl -u bookease -n 100 --no-pager
```

Test Gunicorn directly:

```bash
curl -i http://127.0.0.1:8000/api/health/
```

## 7. Configure Nginx and HTTPS

Copy and edit the template:

```bash
sudo cp /opt/bookease/deploy/nginx-bookease.conf /etc/nginx/sites-available/bookease
sudo sed -i 's/api.example.com/<actual-api-domain>/g' /etc/nginx/sites-available/bookease
sudo ln -s /etc/nginx/sites-available/bookease /etc/nginx/sites-enabled/bookease
sudo nginx -t
sudo systemctl reload nginx

sudo mkdir -p /var/www/certbot
sudo certbot --nginx -d api.example.com --redirect --agree-tos --no-eff-email -m admin@example.com
sudo nginx -t
sudo systemctl reload nginx
```

Renewal is normally installed by Certbot:

```bash
sudo systemctl status certbot.timer
sudo certbot renew --dry-run
```

## 8. Deploy the Vercel frontend

From the repository root, deploy with CLI or connect the GitHub repository:

```powershell
cd frontend
npm install
npm run build
npx vercel login
npx vercel link
npx vercel env add VITE_API_BASE_URL production
npx vercel --prod
```

Enter `https://api.example.com/api` as the production variable value. Add the same variable for previews only if those preview origins are explicitly allowed in Django.

Confirm `frontend/vercel.json` is committed. Vercel SPA routes such as `/services/1` will rewrite to `index.html`.

Configure custom domain `bookease.example.com` in Vercel and add the exact DNS records shown by Vercel.

## 9. Update production environment after DNS

Set exact origins:

```text
DJANGO_ALLOWED_HOSTS=api.example.com
DJANGO_CORS_ALLOWED_ORIGINS=https://bookease.example.com
DJANGO_CSRF_TRUSTED_ORIGINS=https://bookease.example.com
FRONTEND_URL=https://bookease.example.com
JWT_REFRESH_COOKIE_SAMESITE=None
JWT_REFRESH_COOKIE_SECURE=True
DJANGO_CSRF_COOKIE_SAMESITE=None
DJANGO_CSRF_COOKIE_SECURE=True
```

Restart and verify:

```bash
sudo systemctl restart bookease
sudo systemctl status bookease --no-pager
curl -fsS https://api.example.com/api/health/
```
