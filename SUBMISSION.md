# Submission

## Links

- **GitHub repository:** https://github.com/AdityaSh07/inventory-stock-control
- **Live application:** https://inventory-stock-control-0e8w.onrender.com/

## Notes for the reviewer

- **Free-tier cold start:** Hosted on Render's free plan, which sleeps after 15 minutes of inactivity. The first page load after an idle period can take up to a minute while the service wakes up.

- **Signing up creates staff accounts only.** A manager account cannot be created from the website.
  A new staff member starts with no assigned locations, so they can browse stock but cannot record
  stock movements until a manager assigns them a location. Demo credentials for both roles are
  provided below; the demo staff account already has locations assigned, so you can test staff
  workflows directly without creating a new account.

- **Staff can see stock at every location, but change it ONLY at their own.** The brief
  says where staff can *record* stock, but not whether they should *see* everything. Both are possible
  to build, and this example is what made me choose: in a shoe shop you ask for size 9, and the
  assistant says "we're out, but our other branch has two". They can see the other branch's stock, but
  they can't sell it or change its count. If they couldn't see it, they would have to phone, and phone
  calls in place of records are one of the problems the brief describes. See Decision 13 in
  `docs/decisions.md`.

- **Transfer as Staff:** Before saving a movement, `services/access.py` checks that a staff member is assigned to that location. A transfer needs both ends, so a staff member must be assigned to both the source and destination locations to transfer between them.

- **Demo data & CSV test files:** The live database is seeded with items, categories, locations, movements, notes, and timeline edits. Sample CSV files with valid and invalid rows are in `csv_import_test_files/` for testing Goal 7.

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Manager | manager@example.com | pMO0cNJu6jOc5Bpt |
| Staff | abc@abc.in | asdfghjkl |

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | React 19, Material UI (MUI v9 + MUI X Charts), React Router 7, Vite | Fast to build clean tables, forms, dialogs, and charts; lazy-loaded routes keep initial load small. |
| Backend | Python 3.11, FastAPI, SQLAlchemy 2.0 (async) + asyncpg, Pydantic v2, argon2-cffi, python-jose | Strong request/response validation, async database access, and clean router/service/model separation. |
| Database | PostgreSQL | Enforces core invariants directly in the database: append-only triggers, `CHECK` constraints, `stock_deltas` SQL view, expression/partial indexes, and `FOR UPDATE` row locks. |
| Hosting | Render (single Web Service + managed PostgreSQL) | `backend/app/server.py` serves the built React app and mounts the FastAPI API under `/api` on one origin, so `HttpOnly` auth cookies work without cross-site CORS issues. |

## Goal checklist

Mark each honestly. Partial is fine — say what is partial.

| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts and roles | Done | Email/password sign-in with `HttpOnly` JWT access + rotating refresh cookies (with a 10s grace window for concurrent tabs); manager vs. staff permissions enforced on the server. |
| 2 | Items | Done | SKU, name, description, unit, reorder level, and manager-maintained `categories` table; edit, archive, and restore (archived items block new movements while preserving history). |
| 3 | Stock movements | Done | Receipt, issue, transfer (source + destination), and adjustment tied to one item and authenticated `created_by`; chronological movement history per item. |
| 4 | The stock ledger | Done | Append-only `stock_movements` enforced by PostgreSQL triggers (`UPDATE`/`DELETE`/`TRUNCATE` blocked); on-hand derived via `stock_deltas` view; indivisible single-row transfers; `FOR UPDATE` lock prevents negative stock; adjustments require a reason. |
| 5 | Location assignment | Done | Many-to-many `user_locations` managed by managers; staff restricted to assigned locations (both ends for transfers), managers can act everywhere. |
| 6 | Finding items | Done | Server-side search over name and SKU, filters (category, location, archived status, at-or-below reorder), sorting (name, on-hand, reorder level), and SQL pagination with total match count. |
| 7 | Bulk import and export | Done | `POST /import/items` (manager) and `POST /import/receipts` (role/location validated per row) import valid rows and report per-row errors; `GET /export/stock` exports current on-hand by location as CSV. |
| 8 | A dashboard | Done | Headline metrics (active items, at/below reorder, movements today, distinct items moved this week), stock breakdown by category and location per unit, and 8-week receipt/issue chart. |
| 9 | History you cannot rewrite | Done | Append-only `item_events` table protected by DB triggers; records creation, field changes (old/new values + actor), archive/restore, and notes. |
| 10 | Low-stock alerts | Done | Total on-hand across all locations `<= reorder_level`, nav count badge, manager dismissal stored in `low_stock_dismissals`, and automatic re-arming when stock rises above reorder level. |

## How much time did you actually spend?

Roughly 12–14 hours across 7 days (Dec 4–10):
- **~10 hours** designing the PostgreSQL schema (append-only triggers, `stock_deltas` view, row locking, alert dismissal re-arming) and working through the backend service logic and edge cases for each process.
- **~1–2 hours** on the React + Material UI frontend—most of the UI was generated with AI on top of the finished API, while I directed the layout, workflows, and design.
- **~1.5 hours** on end-to-end verification, fixing production/hosting edge cases (`pool_pre_ping`, the concurrent-tab refresh-token race, and single-server serving via `server.py`), deploying to Render, and writing the docs.

## What would you do next, with another 12 hours?

1. **Introduce Alembic migrations** so schema updates can be applied safely without resetting the database.
2. **Add duplicate CSV import detection:** Today, uploading the same receipts CSV twice records the stock twice. Storing a unique upload signature (such as `filename + upload date` or a file content hash) in a dedicated `import_batches` table lets the server validate each upload up front and refuse duplicates before any movements are inserted (see Decision 12 in `docs/decisions.md`).
3. **Add rate limiting:** Enforce rate limits on authentication endpoints (`/auth/login`, `/auth/register`) to prevent brute-force login attempts and account spam, and on bulk CSV import endpoints (`/import/items`, `/import/receipts`) to protect the backend from repeated heavy uploads.


## What are you least happy with in this codebase, and why?

1. **No rate limiting yet:** Auth endpoints (`/auth/login`, `/auth/register`) and bulk CSV upload endpoints (`/import/items`, `/import/receipts`) currently have no rate limits. Since the app currently runs on a single server, Redis-based rate limiting is not strictly needed right now and an in-memory quick fix like `slowapi` would work; however, Redis-backed rate limiting is the right long-term solution so counters stay shared when scaling horizontally across multiple instances.
2. **Full-ledger aggregation on every read:** Computing on-hand stock from `stock_deltas` on every item-list, alert, and dashboard request guarantees zero drift today, but at 100x data volume it would become the first bottleneck and need a transactionally updated `stock_balances` table.
