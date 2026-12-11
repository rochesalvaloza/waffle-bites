# Waffly Bites API

## Setup

1. Create the MySQL database and tables by importing `../database/schema.sql` in phpMyAdmin or MySQL.
2. Copy `.env.example` to `.env` and configure the MySQL credentials and a long random `JWT_SECRET`.
3. From the project root, run `npm install` and `npm install --prefix server`.
4. Create the first admin account:

   `npm run --prefix server admin:create -- admin@example.com 'your-strong-password-at-least-12'`

5. Start the API from the project root with `npm run dev:api`.

The API runs at `http://localhost:3001`.

## Endpoints

- `GET /api/health`
- `GET /api/categories`
- `GET /api/products`
- `POST /api/orders`
- `GET /api/orders/:orderNumber/status?phone=...`
- `POST /api/admin/login`
- Authenticated admin: `GET /api/admin/dashboard`, `GET /api/admin/orders`,
  `PATCH /api/admin/orders/:id/status`, `GET /api/admin/categories`,
  `POST /api/admin/products`, `PATCH /api/admin/products/:id`,
  `DELETE /api/admin/products/:id`

GCash orders are created with `pending_verification`; the admin must verify payment manually before marking them paid. No payment gateway is integrated. Delivery fee is initially zero and should be configured before launch.
