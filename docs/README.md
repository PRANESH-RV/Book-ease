# BookEase documentation

The project is organized as a Vite/React client and a Django REST API. See the root [README](../README.md) for local setup, dependencies, and development commands.
See the [API reference](./api.md) for endpoint methods, query parameters, authentication, CORS, and database configuration.
See [deployment](./deployment.md), [migration instructions](./database-migrations.md), [deployment checklist](./deployment-checklist.md), and [troubleshooting](./troubleshooting.md) for AWS/Vercel production operations.

Planned domain boundaries:

- `accounts`: user identity and profile
- `services_app`: barber shops, hotels, rooms, and function halls
- `bookings`: availability, price snapshots, and booking lifecycle
- `dashboard`: administrator views and statistics

Availability and price checks must be enforced by the backend. Booking creation and confirmation should use database transactions and resource-level locking to prevent overlapping reservations.
