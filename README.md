# SwiftJet Express – Logistics Management System

COMP 3500SEF Software Engineering · Group 55

**Live demo: https://swiftjet-express.onrender.com** (free hosting: if nobody has visited for about 15 minutes, the
first page takes up to a minute to load). The demo accounts below work there too.

SwiftJet Express is a web system for a Hong Kong same-city courier. One shipment record is shared by four roles:
**shippers** create and pay for shipments, **recipients** follow and sign for parcels, **drivers** pick up and
deliver, and **administrators** dispatch, run line haul, handle exceptions, after-sales tickets and settlement.
Anyone can track parcels without signing in.

The UI is bilingual (English / 繁體中文) and the server enforces every business rule (roles, order state machine,
freight, privacy), so the behaviour does not depend on the browser.

---

## 1. Quick start

**Requirement:** [Node.js](https://nodejs.org/) **22.13 or newer** (it uses Node's built-in SQLite, so there is no
database server to install). Check with `node -v`.

```bash
git clone <this repository URL>
cd swiftjet-express
npm install
npm start
```

Open **http://localhost:3000**.

`npm start` builds the web client and starts the server. On the first run it creates `data/swiftjet.db` and fills it
with demo data. Stop the server with `Ctrl + C`.

### Demo accounts

Every demo account uses the password **`demo1234`**. On the sign-in page, pick the role and click a demo account chip
to fill it in.

| Role | Name | Phone | What to try |
|------|------|-------|-------------|
| Shipper | Chan Tai Man | 9123 4567 | Create a shipment, print the waybill, cancel a pending order, address book |
| Shipper | Golden Gadget Store | 6123 4567 | A merchant with cash-on-delivery orders |
| Recipient | Wong Suk Fun | 9223 4567 | Incoming parcels, sign for a parcel that is out for delivery |
| Recipient | Cheung Ka Yan | 9333 4444 | A parcel in delivery exception, an open ticket |
| Driver | Lee Mei Wai | 9555 0001 | Hong Kong Island tasks |
| Driver | Ho Chi Keung | 9555 0002 | Kowloon tasks: scan to pick up, scan onto van, proof of delivery, report a problem |
| Driver | Aria Lam | 9555 0003 | New Territories |
| Admin | Operations Admin | 9000 0001 | Dashboard, dispatch, batch scan, exceptions, tickets, settlement, stations & drivers |

Sample tracking numbers for the public **Track** page: `SJ8823449102` (delivered), `SJ4418820037` (out for delivery),
`SJ3345098812` (delivery exception). Up to 20 numbers can be tracked at once.

### Other commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Development mode: API on :3000 with auto-restart, Vite dev server with hot reload on **http://localhost:5173** |
| `npm run seed` | Reset the database to the demo data (stop the server first) |
| `npm test` | Run the automated test suite (83 tests, TC-01 to TC-09) |
| `npm run build` | Build the client into `dist/` only |
| `npm run serve` | Start the server without rebuilding the client |

Use another port with `PORT=4000 npm start` (macOS/Linux) or `$env:PORT=4000; npm start` (Windows PowerShell).
In production set `JWT_SECRET` to a long random value.

### Online demo (Render)

The live demo runs as a free [Render](https://render.com) web service connected to this repository. To host your own
copy, create a Node web service from the repository with these settings:

| Setting | Value |
|---------|-------|
| Build command | `npm install --include=dev && npm run build` |
| Start command | `npm run serve` |
| Environment variable | `JWT_SECRET` = a long random value |

The free plan sleeps after about 15 minutes without visitors, so the first visit afterwards takes up to a minute to
load. The SQLite file is re-created with demo data whenever the service restarts.

---

## 2. Features by role

| Role | Pages | Main functions |
|------|-------|----------------|
| Public | Home, Track | Batch tracking (≤ 20 numbers), privacy-safe results: status, districts and station-level timeline only |
| Shipper | Ship now, My shipments, Address book, My tickets | Live freight quote, inline validation, pay now (FPS, credit/debit card, Octopus, PayMe, AlipayHK or WeChat Pay HK – simulated) or cash on delivery, printable 100×150 mm waybill with barcode, cancel before pickup, default address |
| Recipient | My parcels, My tickets | Parcels matched by phone number, ETA and courier contact, sign for parcel, report an issue |
| Driver | Workbench | Pickup and delivery task lists, scan to confirm (wrong barcode rejected), proof of delivery, report pickup/delivery problems, daily summary |
| Admin | Operations console | Dashboard; order records with filters and CSV export; dispatch pickups/deliveries by area with capacity check; batch scan arrive/line-haul; resolve exceptions (resume or return); tickets; settlement and COD reconciliation; driver payouts; stations and driver accounts |

---

## 3. Architecture

```
Browser (React SPA, EN/繁中)                     client/src
   │  JSON over HTTP, Bearer JWT
   ▼
Express REST API                                server/routes      public · auth · customer · driver · admin
   │  role check (RBAC middleware)              server/middleware/auth.js
   ▼
Service layer (all business rules)              server/services
   │  state machine · freight · validation · orders · tasks · tickets · settlement · stations · tracking log
   ▼
SQLite database (9 tables)                      server/db/schema.sql
```

Three layers, each with one job: the client only displays data and collects input; the routes check who is calling;
the services hold every rule, so the same rule applies whether a request comes from the UI, a test or a script.

### Order state machine (`server/services/stateMachine.js`)

```
pending_pickup ─► picked_up ─► sorting ─► line_haul ─► out_for_delivery ─► delivered
      │                                                     │
      ▼                                                     ▼
  cancelled                                         delivery_exception ─► (resume to previous state)
                                                            │
                                                            ▼
                                                       returning ─► returned
```

- Any other move is rejected with `409 invalid_transition`.
- Only a pending order can be cancelled; cancelling also cancels driver tasks and refunds a prepaid fee.
- Every status change writes an append-only **TrackingLog** row, and uses a compare-and-set update
  (`WHERE status = ?`) so two people cannot move the same parcel at once.

### Freight rules (`server/services/freight.js`)

| Item | Rule |
|------|------|
| Base fare | Standard HK$60 · Same-day HK$90 · Cold chain HK$120 (first 2 kg included) |
| Extra weight | HK$10 per started kg above 2 kg; max 30 kg |
| Cross-district | +25 % when sender and recipient districts differ |
| Insurance | 1 % of declared value, minimum HK$5 |
| ETA | Standard: next day 18:00 · Same-day: today 21:00 if ordered before 14:00, otherwise next day 12:00 · Cold chain: next day 12:00 (HK time) |

The client only shows a quote; the server recalculates the fee when the order is saved.

### Database (`server/db/schema.sql`)

`users`, `addresses`, `stations`, `drivers`, `orders`, `driver_tasks`, `tracking_logs`, `tickets`, `settlements`.
Passwords are stored as bcrypt hashes. Foreign keys are enforced.

---

## 4. Project structure

```
swiftjet-express/
├─ server/
│  ├─ index.js              start the server, seed on first run
│  ├─ app.js                Express app, security headers, error handling, serves the built client
│  ├─ config.js             roles, 18 HK districts, services, prices (shared with the client)
│  ├─ db/                   schema.sql, database.js (SQLite + transactions), seed.js (demo data)
│  ├─ middleware/auth.js    JWT sign-in check and role guard
│  ├─ routes/               REST endpoints per role
│  └─ services/             business logic (state machine, freight, orders, tasks, tickets, settlement …)
├─ client/
│  ├─ index.html
│  └─ src/
│     ├─ App.jsx            routes and role guards
│     ├─ api.js, auth.jsx   API client and session
│     ├─ i18n.jsx, strings.js   English / Traditional Chinese text
│     ├─ components/        layout, timeline, barcode, dialogs, UI kit
│     └─ pages/             public, shipper/, recipient/, driver/, admin/
├─ test/                    TC-01 … TC-09 (node:test + supertest)
└─ data/                    SQLite file (created at run time, not committed)
```

---

## 5. Testing

```bash
npm test
```

Each test file starts the real Express app against a fresh in-memory database seeded through the real services.

| Test case | Covers |
|-----------|--------|
| TC-01 Public tracking | Batch tracking, invalid / unknown numbers, 20-number boundary, no personal data in public results (NFR-02), answer within 2 s (NFR-03) |
| TC-02 Login and RBAC | Sign-in, wrong password/role, bcrypt hashing, missing/tampered token, roles blocked from other consoles, self-registration rules |
| TC-03 Create shipment validation | Required fields, HK phone format, several errors at once, 30 kg boundary, tracking number format, server-side fee, prepaid payment, malformed JSON |
| TC-04 Address book | Single default address, changing the default, promotion on delete, other users blocked, field validation |
| TC-05 Cancel order | Cancel only when pending, refund, driver task cancelled, change visible to every role |
| TC-06 State machine | Happy path, no skipping or moving back, cancel rules, terminal states, exception resume only to previous stage, return path |
| TC-07 Freight calculator | Base fares, extra kg, cross-district, insurance, rounding, ETA in Hong Kong time |
| TC-08 End-to-end lifecycle | One parcel from creation → dispatch → pickup → sorting → line haul → delivery → settlement |
| TC-09 Exceptions and tickets | Driver-reported problems, resume with re-delivery task, return path, failed pickup, tickets need a written resolution |

---

## 6. API overview

| Area | Endpoints |
|------|-----------|
| Public | `GET /api/meta` · `GET /api/track?q=` · `POST /api/quote` |
| Auth | `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me` |
| Shipper | `GET/POST /api/shipper/orders` · `POST /api/shipper/orders/:tn/cancel` · `/api/addresses` (CRUD, `/:id/default`) |
| Recipient | `GET /api/recipient/parcels` · `POST /api/recipient/parcels/:tn/sign` |
| Shared | `GET /api/orders/:tn` · `GET /api/tickets/mine` · `POST /api/tickets` |
| Driver | `GET /api/driver/tasks` · `POST /api/driver/tasks/:id/pickup` · `…/start-delivery` · `…/deliver` · `…/exception` |
| Admin | `/api/admin/stats` · `/orders` (+ `orders.csv`) · `/dispatch` · `/transit` · `/orders/:tn/exception` · `/orders/:tn/returned` · `/drivers` · `/tickets` · `/settlements` · `/stations` |

Errors are returned as JSON `{ "error": "<code>", "message": "…", "fields": { … } }` with a matching HTTP status.

---

## 7. Troubleshooting

| Problem | Fix |
|---------|-----|
| `No such built-in module: node:sqlite` | Upgrade Node.js to 22.13 or newer |
| `EADDRINUSE` (port 3000 in use) | Stop the other program or start with another `PORT` |
| Data looks wrong after experiments | Stop the server and run `npm run seed` |
| An `ExperimentalWarning` about SQLite appears | Harmless; Node marks its built-in SQLite as experimental |
