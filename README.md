# FreshMarket USA — Supermarket Retail OS (Demo)

Full-stack interactive demo for an independent US supermarket:
- **3 Traditional POS Registers** (`REG-01` – `REG-03`) with US Sales Tax, EBT/SNAP split, GS1 US variable-weight labeling scale (`2-PPPPP-0-MMMM-C`), simulated Stripe S700 EMV/Tap/EBT terminal, 80mm ESC/POS thermal receipt preview with QR code, and blind shift closing.
- **2 Self-Checkout Lanes** (`SCO-01`, `SCO-02`) with bagging scale weight verification, 21+ age-restriction lock, and live Manager override.
- **3 Price Checker Kiosks** (`KIOSK-01` – `KIOSK-03`) with active promos, aisle location, and "Call an Associate" alert.
- **Cashier Manager Console** (`/manager`) with real-time WebSocket authorization (Push, NFC `NFC-MGR-001`, or PIN `1234`), receipt returns, and anti-fraud audit trail.
- **Backoffice ERP** (`/admin`) with departments, lot/FEFO expiry alerts (-30% automated clearance), shrinkage ledger, suppliers & blind dock PO receiving, interactive Stand/Planogram map, Fixed Assets & IoT °F cold-chain sensors, and B2B / Tax-Exempt Invoices.
- **Online Storefront** (`/shop`) & **In-Store Picker / Delivery Driver Ops** (`/ops`) with Curbside Pickup check-in, aisle-sorted picking, live GPS map, and 4-digit PIN proof of delivery.
- **Bilingual ES / EN** toggle in the top bar.

## Quick Start

```bash
# 1. Start both API (port 4000) and Web App (port 5180)
npm run dev
```

Open **http://localhost:5180** in your browser.

### Database Commands
Database is configured in `apps/api/.env` pointing to PostgreSQL (`localhost:5433/supermercado_db`).

```bash
npm run db:push   # Sync Prisma schema to PostgreSQL
npm run db:seed   # Reset and seed demo data
```

### Demo Credentials & Quick Tips
- **Login (`/login`):** Password for all demo accounts is `demo123`, or use fast PIN login:
  - **Admin:** `admin@freshmarketusa.com` / PIN `9999`
  - **Cashier Manager:** `manager@freshmarketusa.com` / PIN `1234` / NFC `NFC-MGR-001`
  - **Cashier:** `carlos@freshmarketusa.com` / PIN `1111` (try opening `/admin` to see RBAC block!)
  - **Picker:** `diego@freshmarketusa.com` / PIN `4444`
  - **Driver:** `liam@freshmarketusa.com` / PIN `5555`
- **Multi-tab Realtime Demo:** Open `/pos` in Tab 1 and `/manager` in Tab 2 to watch real-time void/return/21+ approval locks unlock live over WebSockets.
