# BookEase AWS and Vercel Architecture

```mermaid
flowchart LR
    U[Users and administrators] --> V[Vercel\nReact/Vite SPA]
    V -->|HTTPS, Bearer JWT, refresh cookie| N[Nginx\nTLS reverse proxy]
    N --> G[Gunicorn\nDjango REST Framework]
    G --> R[(Amazon RDS\nMySQL)]
    G -->|AWS IAM role| S[Amazon S3\nprivate service images]
    S --> C[CloudFront\norigin access control]
    C --> V
    G --> E[SMTP provider]

    subgraph AWS
      SGEC2[EC2 security group]
      SGRDS[RDS security group]
      SGEC2 --> N
      G --> SGEC2
      SGRDS --> R
      SGEC2 --> SGRDS
    end
```

## Component boundaries

- Vercel serves static frontend assets and rewrites unknown SPA routes to `index.html`.
- EC2 runs Nginx, Gunicorn, and Django. Nginx is the only public TLS entry point.
- RDS MySQL accepts connections only from the EC2 security group.
- S3 stores uploads privately. CloudFront serves public read URLs through Origin Access Control.
- The EC2 instance uses an attached IAM role; application and source files do not contain AWS access keys.
- DNS points the frontend domain to Vercel and `api.<domain>` to the EC2 Elastic IP.
