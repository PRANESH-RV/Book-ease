# Database Migration Instructions

These instructions apply to AWS RDS MySQL. Never migrate a production database from an untested state.

## Before migration

1. Confirm the release commit and migration files.
2. Confirm RDS is private and reachable only from approved backend infrastructure.
3. Confirm EC2 `.env` contains the RDS application URL, not the master account.
4. Back up RDS:

```bash
aws rds create-db-snapshot \
  --db-instance-identifier bookease-prod \
  --db-snapshot-identifier "bookease-before-$(date +%Y%m%d-%H%M%S)"
```

Wait until the snapshot status is `available`.

5. Review generated SQL and migration plan:

```bash
cd /opt/bookease/backend
source .venv/bin/activate
python manage.py check --deploy
python manage.py makemigrations --check --dry-run
python manage.py showmigrations
python manage.py migrate --plan
python manage.py sqlmigrate <app_label> <migration_number>
```

Use the exact app name and migration number shown by `showmigrations`; for example:

```bash
python manage.py sqlmigrate bookings 0005
```

## Apply migrations

Use maintenance mode or stop writes for migrations that are not backward compatible:

```bash
cd /opt/bookease/backend
source .venv/bin/activate
python manage.py migrate --noinput
python manage.py check --deploy
python manage.py showmigrations
```

Restart Gunicorn only after migrations complete:

```bash
sudo systemctl restart bookease
sudo systemctl status bookease --no-pager
curl -fsS https://api.example.com/api/health/
```

## Create initial administrator

Create the owner account interactively and never place its password in source control or shell arguments:

```bash
cd /opt/bookease/backend
source .venv/bin/activate
python manage.py createsuperuser
```

The custom user model requires email and full name. The command creates `ADMIN` role, staff, and superuser permissions.

For a documented break-glass account, store credentials in an approved secrets manager or password manager and limit its use.

## Load initial data

For a real production launch, first create the three supported category records without creating sample services or bookings:

```bash
python manage.py seed_production_categories
```

Only run the sample-data command for a demonstration environment that intentionally needs representative records:

```bash
python manage.py seed_sample_data
```

The command is idempotent but creates demonstrative services, bookings, payments, and a review. Production should use reviewed business data or this command should be skipped.

## Rollback

Application code should be backward compatible with the previous schema when possible. For a migration that cannot safely roll forward or backward:

1. Stop application writes.
2. Restore the pre-migration RDS snapshot to a new RDS instance.
3. Update the database endpoint and credentials or restore through the approved database recovery process.
4. Deploy the matching application release.
5. Run read and write smoke tests.
6. Switch DNS or endpoint routing and monitor.

Do not assume `migrate <app> <older_migration>` safely reverses MySQL destructive migrations. Test it against a restored copy first.

## Application-role least privilege

After migrations are complete, remove unnecessary DDL grants if your operations policy requires it:

```sql
REVOKE CREATE, ALTER, INDEX, REFERENCES, DROP, CREATE TEMPORARY TABLES
ON bookease.* FROM 'bookease_app'@'%';
FLUSH PRIVILEGES;
```

Migrations will then require a separate migration identity with DDL rights, rather than the application runtime identity.
