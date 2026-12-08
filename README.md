# 🛒 Smart Grocery List & Inventory Manager

A full-stack web app that tracks pantry inventory, predicts restocks, auto-generates
grocery lists from recipes and usage, resolves barcodes/receipts, monitors expiries,
and syncs a shared list across family members — available as a responsive PWA with
offline support.

## Screenshots

### Home dashboard
![Smart Grocery home dashboard](screenshots/home.png)

### Pantry
![Smart Grocery pantry](screenshots/pantry.png)

### Recipes
![Smart Grocery recipes](screenshots/recipes.png)

### Price tracker
![Smart Grocery price tracker](screenshots/prices.png)

Built as a modular monorepo:

```
├── apps/
│   ├── api/        Node.js + Express REST API  (Prisma ORM, JWT auth, SQLite by default)
│   ├── web/        Next.js (App Router) + Tailwind PWA frontend
│   └── ingest/     FastAPI microservice (receipt OCR + barcode lookup stubs)
├── infra/docker-compose.yml   Production-style Compose (Postgres + Redis + all services)
└── scripts/        utility scripts (icon generator, API smoke test)
```

## Quick start

Requires Node.js ≥ 18 and `npm`. No database or Redis setup needed for local dev —
the API uses **SQLite** by default so everything runs with zero external services.

```bash
# 1. Install all workspaces (API + web)
npm install

# 2. Create the SQLite database and load demo data
npm run db:setup        # prisma db push
npm run db:seed         # demo user: demo@example.com / demo1234

# 3. Start the API (http://localhost:3001)
npm run dev:api

# 4. In another terminal, start the web app (http://localhost:3000)
npm run dev:web
```

Open http://localhost:3000, log in with `demo@example.com` / `demo1234`, and explore.

> 💡 If port `3001`/`3000` is already taken on your machine, run the API with
> `PORT=3200` and start the web app with
> `NEXT_PUBLIC_API_URL=http://localhost:3200 npm run dev:web`
> (or set `NEXT_PUBLIC_API_URL` in your environment).

## Features

| Area | What you get |
| --- | --- |
| **Auth & Households** | Register/login with JWT; create households; invite members (shared list sync) |
| **Inventory/Pantry** | Items with units, categories & aisles; per-lot stock with expiry dates; consume stock; expiry heat badges (expired / ≤3 days / ok) |
| **Grocery List** | Current list with checkable entries, add items (catalog or custom text), group by aisle for fast shopping |
| **Recipes** | Create recipes with structured ingredients; one-click "add all ingredients to list" |
| **Suggestions** | Low-stock + expiring-item recommendations, persisted as smart notifications |
| **Prices** | Record price history per item/store; last-5 history with trend arrows |
| **Import** | Receipt OCR import (`POST /import/receipt`) and barcode lookup (`GET /import/barcode/:code`) via the ingest microservice (with built-in fallback stubs) |
| **Jobs** | In-process scheduler scans households for expiry/low-stock alerts (swap for BullMQ in production) |
| **PWA** | Installable manifest, service worker app-shell + offline caching, generated icons |

## The "smart" logic

- **Low-stock**: when `Σ(lot.qty - consumedQty) < minStock`, a restock suggestion is generated.
- **Expiry**: lots expiring within 3 days produce a "consume soon" alert.
- **Recipes**: picking a recipe automatically adds its missing ingredients to your list.
- **Aisles**: each item has a preferred aisle; the list groups by aisle to speed up shopping.

## API overview

All routes except `POST /auth/register`, `POST /auth/login` and `/health` require
`Authorization: Bearer <jwt>`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` `/auth/login` | create account / login |
| GET | `/auth/me` | current user + households |
| GET/POST | `/households` | list / create households |
| GET | `/households/:id` | household detail + stats + notifications |
| POST | `/households/:id/invite` | add a member by email |
| POST | `/inventory/items` | create an item |
| GET | `/inventory/items?householdId=` | items with live stock |
| GET | `/inventory/overview?householdId=` | flattened lots with expiry heat |
| POST | `/inventory/lots` | add stock (lot), optional expiry |
| POST | `/inventory/consume` | consume from a lot |
| GET | `/list/current?householdId=` | current main list |
| POST | `/list/:listId/add` | add an entry |
| PATCH | `/list/entry/:id/check` `/quantity` | toggle / edit |
| GET | `/list/aisles?householdId=` | list grouped by aisle |
| GET/POST | `/recipes` | list / create recipes |
| POST | `/recipes/:id/to-list` | push recipe ingredients to list |
| GET | `/prices/item/:itemId/history` | last 5 prices |
| POST | `/prices` | record a price |
| POST | `/suggest/restock` | run suggestions + create notifications |
| GET/PATCH | `/notifications` (`/suggest/notifications`) | read / mark read |
| POST | `/import/receipt` | multipart receipt → items/lots/prices |
| GET | `/import/barcode/:code` | resolve a barcode |

## Configuration (apps/api)

The API ships sensible defaults, so it runs without a `.env` file. To customise,
create `apps/api/.env` (see `.env.example` contents):

```dotenv
DATABASE_URL="file:./dev.db"               # or postgresql://... for production
JWT_SECRET="dev-secret-change-me"
PORT=3001
INGEST_URL="http://localhost:8000"
```

> Local dev uses SQLite. For production/Postgres, switch the `provider` in
> `apps/api/prisma/schema.prisma` to `postgresql` (and the `DATABASE_URL`), then
> run `npm run db:migrate -w @grocery/api`.

## Ingest microservice (optional)

```bash
python -m venv apps/ingest/.venv
apps/ingest/.venv/Scripts/python -m pip install -r apps/ingest/requirements.txt
apps/ingest/.venv/Scripts/python -m uvicorn app.main:app --port 8000
```

The API falls back to local stub responses when `INGEST_URL` is unreachable, so the
app works even without it.

## Production / Docker

`infra/docker-compose.yml` wires Postgres, Redis, ingest, API and web together
(edit the Prisma provider to `postgresql` first). Each app has its own `Dockerfile`.

## PWA / offline

- `apps/web/public/manifest.webmanifest` + generated icons (`scripts/make-icons.mjs`).
- `apps/web/public/sw.js` caches the app shell and serves it offline; API calls are
  never cached (network-first with cache fallback).
- Regenerate icons anytime with `node scripts/make-icons.mjs`.

## Testing

- `scripts/smoke.mjs` runs an end-to-end API smoke test (login → households → list →
  inventory → suggestions → prices → aisles → recipes) against a running API
  (`node scripts/smoke.mjs`; logs to `scripts/smoke.log`).
- `npm run build -w @grocery/api` and `npm run build -w @grocery/web` type-check and
  build both apps.

## Project structure

```
apps/api/
  prisma/schema.prisma     data model (users, households, items, lots, lists, recipes, prices, notifications)
  prisma/seed.ts           demo data
  src/                     config, db, auth, households, inventory, list, recipes, prices, suggestions, import, jobs
apps/web/
  app/                     Next.js pages (Home, List, Pantry, Recipes, Prices, Household, Login, Register)
  components/              Navigation, PWA register
  lib/                     API client + auth/household hooks
  public/                  manifest, service worker, icons
apps/ingest/
  app/main.py              FastAPI OCR/barcode stubs
```
