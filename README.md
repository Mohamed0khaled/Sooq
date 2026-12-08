# Sooq — Ready-to-Use Online Store

A complete online store that runs without any external libraries. It includes a product catalog, individual product pages, a shopping cart, order management, and an admin dashboard.

---

## Get started in 3 steps

1. Install **Node.js** (version 18 or later) from [nodejs.org](https://nodejs.org).
2. Open the project folder:
   - **Windows:** Double-click `start.bat`.
   - **macOS / Linux:** Run `npm start` in a terminal.
3. Open **http://localhost:3000** in your browser.

Admin dashboard: **http://localhost:3000/admin.html**

Default password: `admin1234` (change it immediately from the Settings tab).

---

## What's included

**For customers**
- Home page with all products, search, and categories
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
- The admin dashboard is password-protected, with 12-hour sessions

---

## Update these settings before launch

In **Admin Dashboard → Settings**:

| Setting | Current temporary value |
|---|---|
| Store name | `sooq` |
| WhatsApp number | 201227277205 |
| InstaPay account | `sooq@instapay` |
| Vodafone Cash number | `010 0000 0000` |
| Shipping fee | EGP 50 (free above EGP 1,500) |
| Admin password | `admin1234` |

In **Admin Dashboard → Products**, delete the 12 demo products and add your own.

> The included products are **examples** with temporary SVG illustrations. Upload your own product photos to replace them.

---

## Data and backups

- All store data (products, orders, and settings) is stored in **`data/db.json`**.
- Uploaded product images are stored in **`data/uploads/`**.
- To back up the store, copy both of these.
- If you delete `data/db.json`, the server will create a new file containing the demo products.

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

## Payments

The site does **not** include an online card-payment gateway (Visa / Mastercard). Available methods are:

1. **Cash on delivery** — The customer pays the courier.
2. **InstaPay / Vodafone Cash** — The customer transfers the payment. After verifying the transfer, update the order status to Confirmed.

To add card payments later, you will need a merchant account with **Paymob** or **Fawry** (Egypt) and an API integration.

---

## Deploy online

See **`DEPLOY.md`** for instructions on deploying to Render, Railway, or a private server. Most importantly, use a **persistent disk** so your data and images are not lost.
