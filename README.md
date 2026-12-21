# The Verandah Kitchen — Full-Stack QR Restaurant Ordering

A modern, mobile-first full-stack QR-based restaurant ordering web application built with **Next.js 14 (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **PostgreSQL**, **Prisma ORM**, and real-time **WebSockets (`ws`)**.

---

## Features

- **Customer QR Ordering App (`/t/[tableNumber]`)**
  - Automatic table identification from QR URL
  - Simulated Phone OTP login (`123456` for localhost testing)
  - First diner becomes **Table Host** and receives a **4-digit table joining code**
  - Additional diners join the same shared table session using the 4-digit code
  - **Individual carts** persisted per diner in PostgreSQL
  - Browse menu by category, search, and filter Vegetarian dishes
  - Submit orders → live status tracker (`Pending → Confirmed → Preparing → Ready → Served` or `Rejected`)
  - **Table Orders view** with one row per dish (`Dish Name | Quantity | Unit Price | Amount`), order status badges, combined Table Total, and automatic exclusion of rejected orders
  - Persistent **Final Itemized Bill** visible to customers even after table closure
  - **Switch Diner** modal for effortless multi-diner testing in the same browser (plus separate tabs/windows work independently via per-tab `sessionStorage` tokens)

- **Staff / Waiter Dashboard (`/staff`)**
  - Incoming `PENDING` order alerts with itemized dishes, quantities, unit prices, and totals
  - **Confirm Order** (forwards directly to Kitchen Display) or **Reject Order** (with reason, excluded from billing)
  - **Mark Served** for dishes ready from the kitchen
  - Active Tables overview (all 20 tables, diner count, joining code, running bill, open order count)
  - **Close Table** enforces business rule: checks that no orders are still open, totals only served orders, excludes rejected orders, saves finalized bill, ends session, and frees table
  - Closed Table Bills history with itemized receipt view, print button, and payment recording (`UPI`, `CARD`, `CASH`)
  - QR code viewer, PNG download, and printable standees for all 20 tables

- **Kitchen Display System (`/kitchen`)**
  - Real-time queue of **Confirmed orders only** (strict staff confirmation gate)
  - Elapsed live timers with warm/urgent visual escalation
  - **Start Preparing** and **Mark Ready** transitions broadcast instantly to Staff & Customers

- **Admin Dashboard (`/admin`)**
  - Sales reports & KPIs (revenue, GST, avg bill, served orders, top dishes, daily revenue, status breakdown)
  - Restaurant profile settings (name, tagline, address, currency symbol, GST %, service charge %)
  - Table management & QR code generation/regeneration
  - Menu category & dish CRUD, price updates, featured badge, and quick Available / Sold Out toggle
  - Staff account management (`WAITER`, `KITCHEN`, `ADMIN`)
  - Filterable Order History log

---

## Architecture

```text
Customer App (/t/[n])   Staff (/staff)   Kitchen (/kitchen)   Admin (/admin)
          \                   |                  |                  /
           +------------------+------------------+-----------------+
                                       |
                        Custom Node.js HTTP Server (server.ts)
                         ├── Next.js App Router & REST API (/api/*)
                         └── WebSocket Server (/ws)
                                       |
                                 Prisma ORM
                                       |
                                  PostgreSQL
```

### Database Tables (`prisma/schema.prisma`)
- `restaurants`
- `restaurant_tables`
- `table_sessions`
- `table_members`
- `customers`
- `otp_codes`
- `staff`
- `menu_categories`
- `menu_items`
- `cart_items`
- `orders`
- `order_items`
- `bills`
- `payments`

---

## Localhost Setup

### Prerequisites
- **Node.js** `18.17+`
- **PostgreSQL** `14+` running locally (default `localhost:5432`)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` (already created for localhost defaults) and update `DATABASE_URL` with your PostgreSQL credentials:
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/verandah_qr?schema=public"
AUTH_SECRET="change-this-secret-in-production"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
DEMO_OTP="123456"
PORT=3000
```

Create the database if it doesn't exist:
```bash
createdb verandah_qr
# or in psql: CREATE DATABASE verandah_qr;
```

### 3. Push schema & seed sample data
This creates **The Verandah Kitchen**, **20 tables**, **5 menu categories (19 dishes)**, **4 staff accounts**, and **1 sample closed bill**:
```bash
npm run db:setup
```
(Runs `prisma db push && tsx prisma/seed.ts`.)

### 4. Start the development server
```bash
npm run dev
```
Open **http://localhost:3000**.
WebSocket server runs on the same port at `ws://localhost:3000/ws`.

---

## Demo Credentials

| Role | URL | Email / Login | Password / OTP |
|------|-----|---------------|----------------|
| **Customer** | `/t/1` … `/t/20` | Any 10-digit phone number | OTP: **`123456`** |
| **Waiter / Staff** | `/staff` | `waiter@verandah.local` | `staff123` |
| **Kitchen Staff** | `/kitchen` | `kitchen@verandah.local` | `kitchen123` |
| **Restaurant Admin** | `/admin` | `admin@verandah.local` | `admin123` |

---

## Testing Multiple Diners

1. Open `http://localhost:3000/t/1` in Window/Tab A.
2. Enter phone `9876543210` (e.g., *Priya*), verify OTP `123456`. You become **Table Host** and see a **4-digit joining code**.
3. Open `http://localhost:3000/t/1` in Window/Tab B (or Incognito, or use **Switch Diner** inside Tab A).
4. Enter phone `9876543211` (e.g., *Arjun*), verify OTP `123456`, then enter Priya's **4-digit joining code**.
5. Both diners now share Table 1's session while keeping **individual carts**.
6. Submit orders from both diners → confirm them in `/staff` → prepare & mark ready in `/kitchen` → mark served in `/staff` → click **Close Table** in `/staff` → verify the itemized final bill appears in both `/staff` and the customer windows!

---

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start custom Next.js + WebSocket dev server on `localhost:3000` |
| `npm run build` | Generate Prisma client and build Next.js production bundle |
| `npm run start` | Start production server with WebSockets |
| `npm run db:push` | Push Prisma schema to PostgreSQL |
| `npm run db:seed` | Seed sample restaurant, 20 tables, menu & staff |
| `npm run db:setup` | Push schema + seed database |
| `npm run db:studio` | Open Prisma Studio GUI |
| `npm run typecheck` | Run TypeScript type check |
