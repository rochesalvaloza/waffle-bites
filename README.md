# Waffly Bites

A full-stack snack-shop ordering website starter for waffle hotdogs, cheese waffles, mini donuts, combos, and drinks.

## Project structure

- `src/` — React + TypeScript + Tailwind customer storefront
- `server/` — Express + TypeScript REST API
- `database/schema.sql` — MySQL schema and sample menu seed data
- `public/products/` — sample product images

## Local setup

### 1. Database

Start MySQL (XAMPP is fine), then import `database/schema.sql` using phpMyAdmin or the MySQL command line. It creates the `waffly_bites` database, tables, categories, and sample menu.

### 2. API

Copy `server/.env.example` to `server/.env`, then configure database username/password and a long random JWT secret.

From the project root:

```bash
npm install
npm install --prefix server
npm run admin:create -- admin@example.com 'your-strong-password-at-least-12'
npm run dev:api
```

### 3. Frontend

In a second terminal:

```bash
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`).

### 3. Customer website and admin portal

In a second terminal, run `npm run dev` and open `http://localhost:5173`.

- Customer checkout: add products to the bag, then enter customer name, phone, optional email, pickup/delivery details, and payment method.
- On phones, both the storefront and admin navigation collapse into a hamburger menu (including My Bag for customers and Dashboard/Products/Profile/Log out for admins).
- Admin login: `http://localhost:5173/admin/login`
- Admin dashboard and customer orders: `http://localhost:5173/admin/dashboard`
- Admin products: `http://localhost:5173/admin/products` — add, edit, archive and restore menu items
- Admin profile: `http://localhost:5173/admin/profile` — view the signed-in account and change its email and/or password
- Sign in using the admin email and password created in step 2.
- Select an order in the dashboard to view customer details, address, items, totals, payment reference, and update order/payment status.

## Business choices included in the data model

- Pickup and delivery orders
- GCash and cash on delivery / pickup
- Mini Donuts are sold in piece-count packs with tiered pricing (3–100 pcs); each chosen tier is recorded on the order item
- GCash checkout shows a scannable QR code, the merchant number (with a copy button), the exact amount to send, and a required reference-number field
- Own rider or third-party delivery
- GCash payments require manual verification by an admin
- Order status tracking by order number and customer phone
- Cancelling an order restores its reserved pieces to stock; reopening a cancelled order reserves them again
- The admin dashboard's "Today's sales" figure excludes cancelled orders
- Stock quantity reserved/decremented within the order transaction

## Product management

The **Products** tab in the admin portal manages the menu through the admin API:

- `GET /api/admin/products` lists every product, including archived ones
- `POST /api/admin/products` adds a product
- `PATCH /api/admin/products/:id` edits name, category, price, stock, description, image, badge, availability and active state
- `PATCH /api/admin/products/:id` with `{ "isActive": false }` archives a product; `{ "isActive": true }` restores it

Archived products stay in the database but no longer appear in the public menu.

### Restocking
In the Products table, click **Restock** and enter how many pieces to add. The stock goes up immediately. You can also click **Edit** and type an exact stock quantity if you prefer.

### Stock and cancellations
Stock is reserved when an order is placed. If an admin cancels that order, the reserved pieces are added back to the product stock automatically. If the order is changed from cancelled back to an active status, the pieces are deducted again (the update fails if there is not enough stock). This also works for Mini Donut piece-count tiers.

## Admin profile

The admin portal has a **Profile** tab at `/admin/profile`. It loads the signed-in account with `GET /api/admin/profile` and saves changes with `PATCH /api/admin/profile`.

- Change the login email and/or password from one form.
- Your **current password** is required for every change.
- New passwords must be at least 12 characters and are stored as bcrypt hashes.
- Email addresses are normalized to lowercase and checked against other admin accounts.
- You stay signed in after saving (the session is tied to the admin ID).

## GCash payment details

The checkout is configured with the merchant number **09648725442** and the supplied GCash QR image:

```ts
const GCASH = {
  accountName: "Waffly Bites",
  accountNumber: "09648725442",
  qrImage: "/gcash-qr.png",
};
```

- `public/gcash-qr.png` is the supplied QR image, cropped to the QR itself so it stays scannable on small screens. Replace that file if the merchant QR changes.
- Customers scan the QR or send money to the displayed number, then enter the GCash reference number at checkout. The admin can verify the payment in the dashboard.
- If `qrImage` is ever cleared, the page generates a fallback QR containing the account name, number and the customer's exact total. This generated QR is a convenience code, **not** an official GCash merchant QR.
- `public/qrcode.js` is the MIT-licensed QR generator used for that fallback; no network request is needed.

## Mini donut piece pricing

Mini Donut products show a **Choose pieces** button with these tier prices:

| Pieces | Price | Pieces | Price |
|---:|---:|---:|---:|
| 100 | ₱980 | 12 | ₱120 |
| 75 | ₱730 | 8 | ₱85 |
| 50 | ₱480 | 6 | ₱50 |
| 25 | ₱250 | 3 | ₱25 |

Each selected tier becomes its own bag line, so a customer can order, for example, 25 pcs + 3 pcs as two lines. The chosen piece count and tier price are sent to the API; the server validates them against the same table, stores the correct `unit_price` and product name (e.g. `Mini Donuts (25 pcs)`), and deducts the actual piece count from stock.

To change prices, update both `DONUT_TIERS` in `src/App.tsx` and `DONUT_TIER_PRICES` in `server/src/routes/public.ts`.

## Important before public launch

This is an initial implementation. GCash reference numbers are recorded for manual verification; there is no automatic GCash payment gateway. Delivery fee is currently zero. Configure actual prices, product stock, delivery areas/fees, business phone/address/hours, and privacy/terms information before accepting real customers. Confirm the GCash number and QR shown above still match the merchant account. Use HTTPS in production and keep `.env` private.
