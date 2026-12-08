# Sooq — Ready-to-Use Online Store

A complete online store that runs without any external libraries. It includes a product catalog, individual product pages, a shopping cart, order management, and an admin dashboard.

---

## Get started in 3 steps

1. Install **Node.js** (version 18 or later) from [nodejs.org](https://nodejs.org).
2. Open a terminal in the project folder, set `ADMIN_PASSWORD` to a unique password of at least 12 characters, then run `npm start`:
   - **Windows PowerShell:** `$env:ADMIN_PASSWORD='your-unique-password'`
   - **macOS / Linux:** `export ADMIN_PASSWORD='your-unique-password'`
3. Open **http://localhost:3000** in your browser.

Admin dashboard: **http://localhost:3000/admin.html**. The dashboard is not linked from customer pages.

The server requires `ADMIN_PASSWORD` on first start and to replace the old `admin1234` default if upgrading an existing database. Keep it private; do not commit it to the repository.
After setup or migration succeeds, the environment variable can be removed; later password changes are saved through the dashboard.
When using a reverse proxy, set `TRUST_PROXY=true` only if the app cannot be reached except through that trusted proxy and it overwrites the `X-Forwarded-For` header.

---

## What's included

**For customers**
- Home page with a single product catalog and search
- Product pages with images, descriptions, prices, discounts, quantity selection, and stock status
- Shopping cart with quantity editing, shipping calculations, and free shipping above a configurable threshold
- Checkout with customer details, address, notes, and payment method selection
- Order confirmation with an order number, payment instructions, and a WhatsApp link
- Order tracking by order number and phone number

**For administrators**
- Add, edit, and delete products; upload an image or provide an image URL
- View orders and update their status: New → Confirmed → Shipped → Delivered (or Cancelled)
- Dashboard statistics for total orders, new orders, sales, and low stock
- Store settings for the name, description, currency, shipping, payment details, WhatsApp number, and available payment methods
- Change the admin password

**Behind the scenes**
- Stock is reduced automatically when an order is placed and restored if the order is cancelled
- Prices and totals are calculated on the server, not in the browser
- Admin sessions expire after 2 hours
- Five failed logins from the same client address are blocked for 15 minutes

---

## Update these settings before launch

In **Admin Dashboard → Settings**, configure:

| Setting | Current temporary value |
|---|---|
| Store name | `sooq` |
| WhatsApp number | 201227277205 |
| InstaPay account | `sooq@instapay` |
| Vodafone Cash number | `010 0000 0000` |
| Shipping fee | EGP 50 (free above EGP 1,500) |
In **Admin Dashboard → Products**, add your products. The catalog starts empty.

The dashboard URL is intentionally omitted from customer navigation and marked `noindex`. This reduces discovery only; `/admin.html` remains directly reachable, and all admin API operations require authentication.

---

## Data and backups

- All store data (products, orders, and settings) is stored in **`data/db.json`**.
- Uploaded product images are stored in **`data/uploads/`**.
- To back up the store, copy both of these.
- If you delete `data/db.json`, the server will create a new file with an empty product catalog.

---

## Project structure

```
store/
├── server.js            ← Node.js server (no external libraries)
├── package.json
├── start.bat            ← Start on Windows
├── start.sh             ← Start on macOS / Linux
├── data/
│   ├── db.json          ← All store data
│   └── uploads/         ← Uploaded product images
└── public/
    ├── index.html       ← Product catalog
    ├── product.html     ← Product page
    ├── cart.html        ← Shopping cart
    ├── checkout.html    ← Checkout
    ├── order.html       ← Order confirmation / tracking
    ├── admin.html       ← Admin dashboard
    └── assets/
        ├── style.css    ← Site colors and styling
        ├── app.js       ← Shared code (cart, prices)
        └── admin.js     ← Admin dashboard code
```

To change the colors, edit the variables at the top of `public/assets/style.css` (for example, `--accent`).

---

## Remaining shortcomings

- Card payments are not integrated; InstaPay and Vodafone Cash transfers require manual verification.
- Customer contact and payment settings contain temporary values that must be replaced before launch.
- Login throttling is in-memory and per server process; it resets on restart and is not shared across multiple server instances.
- Admin session tokens are kept in browser `localStorage`; sessions are in-memory and are lost when the server restarts.
- The mobile navigation is hidden on small screens without a replacement menu.
- Product sorting and automated test/CI workflows are not implemented.
- Deployments require persistent storage and a separate backup routine for `data/`.

## Payments

The site does **not** include an online card-payment gateway (Visa / Mastercard). Available methods are:

1. **Cash on delivery** — The customer pays the courier.
2. **InstaPay / Vodafone Cash** — The customer transfers the payment. After verifying the transfer, update the order status to Confirmed.

To add card payments later, you will need a merchant account with **Paymob** or **Fawry** (Egypt) and an API integration.

---

## Deploy online

See **`DEPLOY.md`** for instructions on deploying to Render, Railway, or a private server. Most importantly, use a **persistent disk** so your data and images are not lost.
