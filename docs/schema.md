# Schema

**Database:** PostgreSQL, accessed with async SQLAlchemy (asyncpg).
**Where it is defined:** `backend/app/models.py`. Tables, constraints and indexes come from the
models; the triggers and the `stock_deltas` view are attached to the same models as `DDL` events, so
a table is never created without its rules. `python -m app.init_db` builds everything. Alembic
migrations will replace this script later.

## The one idea everything is built around

The brief's core rule: *the number on hand is always the sum of what was recorded, never a number
someone typed in.* So:

- **There is no on-hand quantity column anywhere.** On-hand stock is always calculated from `stock_movements`.
- **`stock_movements` is an append-only ledger.** Every receipt, issue, transfer and adjustment is a
  new row. Rows are never edited or deleted, and the database itself refuses to do it.
- **A mistake is fixed by a new adjustment, with a reason.** The wrong row stays, so the history shows
  both the mistake and the fix. That is exactly what the brief says the spreadsheet could not do.

It works like a bank statement: the bank stores transactions, and the balance is the sum of them.

## Entity diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "has sessions"
    refresh_tokens |o--o| refresh_tokens : "replaced by"
    users ||--o{ user_locations : "assigned to"
    locations ||--o{ user_locations : "has staff"
    categories ||--o{ items : groups
    users ||--o{ items : created
    items ||--o{ stock_movements : ledger
    locations ||--o{ stock_movements : "at / from"
    locations ||--o{ stock_movements : "to (transfers)"
    users ||--o{ stock_movements : "recorded by"
    items ||--o{ item_events : timeline
    users ||--o{ item_events : actor
    items ||--o{ low_stock_dismissals : "alert dismissals"
    users ||--o{ low_stock_dismissals : "dismissed by"
```

## Conventions used in every table

| Choice | Why |
|---|---|
| `bigint` identity primary keys, not UUIDs | Smaller and faster indexes, and they sort in insert order. This is an internal tool, so guessable ids are not a concern. |
| `text` + `CHECK` for fixed value lists, not Postgres `ENUM` | Changing a CHECK is one line. Changing an ENUM in a migration is awkward. |
| `timestamptz` for every timestamp, `created_at` defaulting to `now()` | One unambiguous time zone (UTC), and the database sets the time, so a client cannot backdate a row. |
| Every foreign key is `ON DELETE RESTRICT` | Nothing important is hard-deleted (items are archived, users deactivated). RESTRICT turns an accidental delete into an error instead of silently breaking history. |
| Required text has a `btrim(col) <> ''` CHECK | `NOT NULL` still accepts `''` and `'   '`. The API rejects blanks first; the CHECK is the safety net. |
| Named constraints (e.g. `ck_stock_movements_quantity_sign`) | Database errors say which rule failed, and migrations can refer to each constraint by name. |

## Tables

### `users`

| Column | Type | Rules |
|---|---|---|
| id | bigint identity | primary key |
| email | text | not blank; **unique on `lower(email)`** |
| full_name | text | not blank |
| password_hash | text | argon2 hash, never the password |
| role | text | `CHECK (role IN ('manager','staff'))` |
| is_active | boolean | default `true` |
| created_at | timestamptz | default `now()` |

- **Role is a column, not a roles table.** The brief has exactly two fixed roles, and what each may
  do is a rule in code, not data an admin edits. A permissions table would be machinery nobody uses.
- **Email is unique ignoring case**, so `Asha@x.com` and `asha@x.com` cannot both exist. The API also
  trims and lowercases emails before saving; the index guarantees it even if some code path forgets.
- **Users are deactivated, never deleted**, because movements and timeline entries point at them.

### `refresh_tokens`

One row per login session.

| Column | Type | Rules |
|---|---|---|
| id | bigint identity | primary key |
| user_id | bigint → users | indexed |
| token_hash | text | unique; SHA-256 of the token |
| expires_at | timestamptz | 7 days after login |
| revoked_at | timestamptz, null | null = still usable |
| replaced_by_id | bigint → refresh_tokens, null | the token issued when this one was rotated |
| created_at | timestamptz | default `now()` |

- **A table, not a column on `users`.** A single column would allow only one session per user:
  logging in on a phone would log you out of the warehouse PC.
- **Only the hash is stored.** A leaked database or backup cannot be used to log in.
- **SHA-256, not argon2.** Argon2 is slow on purpose to protect guessable passwords. A refresh token is
  32 random bytes and cannot be guessed, so slowness adds nothing. SHA-256 also gives the same output
  every time, so the session can be found with an indexed `WHERE token_hash = ?`. Argon2 cannot do that.
- **Rotation.** Every refresh revokes the used token and issues a new one, linked by `replaced_by_id`.
  The new token copies the old `expires_at`, so a session always ends 7 days after login.
- **Reuse detection.** If an already-revoked token is presented again, someone has a copy of it, so
  every session of that user is revoked.

### `locations`

| Column | Type | Rules |
|---|---|---|
| id | bigint identity | primary key |
| name | text | not blank, unique |
| code | text | not blank, unique; short code such as `WH1`, used in CSV files |
| created_at | timestamptz | default `now()` |

### `user_locations`: the many-to-many link

| Column | Type | Rules |
|---|---|---|
| user_id | bigint → users | part of the primary key |
| location_id | bigint → locations | part of the primary key; also indexed on its own |
| assigned_by | bigint → users | the manager who made the assignment |
| assigned_at | timestamptz | default `now()` |

- **Primary key `(user_id, location_id)`:** the same assignment cannot exist twice.
- **Managers get no rows.** The brief says managers act at every location, so the app treats the
  manager role as "all locations". Otherwise every new location would have to be added to every
  manager, and forgetting one would be a bug.

### `categories`

| Column | Type | Rules |
|---|---|---|
| id | bigint identity | primary key |
| name | text | not blank, unique |
| created_at | timestamptz | default `now()` |

A table rather than free text, because the brief says categories are a short list managers maintain.
A typo cannot create a new category, and a category still used by items cannot be deleted.

### `items`

| Column | Type | Rules |
|---|---|---|
| id | bigint identity | primary key |
| sku | text | not blank; **unique on `upper(sku)`** |
| name | text | not blank |
| description | text | default `''` (optional) |
| unit | text | not blank; e.g. `pcs`, `box`, `kg` |
| reorder_level | integer | `>= 0` |
| category_id | bigint → categories | indexed |
| archived_at | timestamptz, null | null = active |
| created_by | bigint → users | |
| created_at / updated_at | timestamptz | default `now()`; `updated_at` is refreshed by SQLAlchemy on each update |

- **An item is a catalogue entry, not stock.** Creating an item records what the product is. Its
  stock is zero until a receipt is recorded.
- **SKU is unique ignoring case and cannot be changed** (the app has no way to edit it). CSV receipt
  files refer to items by SKU, so a changed SKU could post stock to the wrong item.
- **`archived_at` instead of a boolean or a delete.** It tells us whether the item is archived and
  when. Archiving keeps its movement history, as the brief requires.

### `stock_movements`: the ledger

| Column | Type | Rules |
|---|---|---|
| id | bigint identity | primary key; also orders rows that share a timestamp |
| item_id | bigint → items | every movement belongs to exactly one item |
| kind | text | `receipt`, `issue`, `transfer` or `adjustment` |
| quantity | integer | see the sign rules below |
| location_id | bigint → locations | where it happened; **for a transfer, the source** |
| to_location_id | bigint → locations, null | **transfers only**: the destination |
| reason | text, null | required for adjustments |
| note | text, null | optional |
| created_by | bigint → users | who recorded it (taken from the login, not the request) |
| created_at | timestamptz | default `now()` |

**Sign rules.** People type a positive quantity; the kind decides the direction.

| Kind | Effect | Quantity |
|---|---|---|
| receipt | `+q` at `location_id` | `> 0` |
| issue | `−q` at `location_id` | `> 0` |
| transfer | `−q` at `location_id`, `+q` at `to_location_id` | `> 0` |
| adjustment | `+q` at `location_id` (q may be negative) | `<> 0` |

Storing every kind as positive avoids double negatives like "issue −5". Only an adjustment is signed,
because a correction can go either way.

**A transfer is one row, not two.** The brief's main complaint is a transfer recorded at the sending
end but never at the receiving end. One row cannot be half-recorded, so that bug cannot happen. The
cost is that a transfer must be counted twice when summing per location, which the `stock_deltas`
view handles in one place.

**Four kinds are enough.** They are the only four shapes stock can change in: arrive, leave, move,
correct. A customer return is a receipt with a note; damaged goods are a negative adjustment with a
reason. More kinds would add code without adding any new arithmetic.

**Database checks on this table:**

| Check | Rule |
|---|---|
| `kind_valid` | kind is one of the four |
| `quantity_sign` | adjustments `<> 0`, everything else `> 0` |
| `transfer_shape` | a transfer has a destination different from its source; nothing else has a destination |
| `adjustment_reason` | an adjustment has a non-blank reason |

**Append-only triggers.** A `BEFORE UPDATE OR DELETE ... FOR EACH ROW` trigger calls
`forbid_change()`, which always raises `"stock_movements is append-only"`. `TRUNCATE` skips row
triggers, so a second `BEFORE TRUNCATE` trigger covers it. Inserts are not affected. The API has no
edit or delete endpoints either. The trigger makes the rule a guarantee rather than a promise: it also
stops a future buggy endpoint, a script, or someone running SQL by hand. (A database superuser can
still disable a trigger; this protects against mistakes and the app, not a malicious administrator.)

### The `stock_deltas` view

Turns each movement into one signed change per location it touched:

```sql
CREATE VIEW stock_deltas AS
SELECT item_id, location_id,
       CASE kind WHEN 'receipt'    THEN  quantity
                 WHEN 'issue'      THEN -quantity
                 WHEN 'transfer'   THEN -quantity
                 WHEN 'adjustment' THEN  quantity END AS delta
FROM stock_movements
UNION ALL
SELECT item_id, to_location_id, quantity      -- the arriving side of each transfer
FROM stock_movements
WHERE kind = 'transfer';
```

On hand per location is `SUM(delta) ... GROUP BY item_id, location_id`. Example: receipt 50 at the
warehouse, transfer 20 to retail, issue 5 at retail, adjustment −2 at the warehouse gives
warehouse 50 − 20 − 2 = **28** and retail 20 − 5 = **15**.

- **Why a view:** every on-hand number (item page, item list, alerts, dashboard, export, the
  negative-stock check) reads from it, so the sign rules are written once and cannot drift apart.
- **`UNION ALL`, not `UNION`:** `UNION` removes duplicate rows, so two identical receipts of 10 would
  count as one. `UNION ALL` keeps both.
- **A view is not a cache.** It stores nothing and recalculates from the ledger every time, so it can
  never be out of date.
- **Locations with no movements:** queries that must list every location start from `locations` and
  `LEFT JOIN` the view, with `COALESCE(SUM(delta), 0)`, so an empty location shows 0 instead of
  disappearing.
- **Watch out:** if a fifth kind were ever added to `kind_valid` but not to the `CASE`, the view
  would return `NULL` for it and `SUM` would silently ignore it. The two are defined next to each other
  in `models.py` for that reason.

### `item_events`: the item timeline

| Column | Type | Rules |
|---|---|---|
| id | bigint identity | primary key |
| item_id | bigint → items | |
| kind | text | `created`, `field_changed`, `note`, `archived`, `restored` |
| field | text, null | required for `field_changed` (e.g. `reorder_level`) |
| old_value / new_value | text, null | the values before and after |
| body | text, null | required and non-blank for `note` |
| actor_id | bigint → users | who did it |
| created_at | timestamptz | default `now()` |

- **Why a separate table from `stock_movements`.** They answer different questions. The ledger says
  where the units went; the timeline says who changed the item's details and what they were before. A
  reorder-level change has no quantity or location, so putting it in the ledger would mean fake rows
  that every stock sum would have to filter out.
- **Notes and field changes share one table** because the brief says notes are part of the timeline.
  One table means one ordered query.
- **One row per changed field**, so the timeline can say "reorder level 10 → 25 by Asha". An edit
  that changes three fields writes three rows in the same transaction.
- **Values are text snapshots**, e.g. the category's name at the time rather than its id, so renaming
  a category later does not rewrite history.
- **Append-only**, with the same triggers as the ledger. The brief says nothing here can be edited or
  deleted, including by managers.

### `low_stock_dismissals`

| Column | Type | Rules |
|---|---|---|
| id | bigint identity | primary key |
| item_id | bigint → items | at most one active row per item (partial unique index) |
| dismissed_by | bigint → users | |
| dismissed_at | timestamptz | default `now()` |
| cleared_at | timestamptz, null | null = dismissal still active |

How the alert rule works:

1. An item **is in alert** when its total on hand across all locations is at or below its reorder
   level, it is not archived, and it has no active dismissal.
2. A manager dismisses it: a row is inserted.
3. Only two things can change whether an item is low: recording a movement, and editing the reorder
   level. After both, the app checks: if the total is now above the reorder level, it sets
   `cleared_at` on the active dismissal.
4. If stock later falls back to or below the level, there is no active dismissal, so the alert shows
   again, as the brief requires.

- **Why not a `dismissed` boolean on `items`:** it would lose who dismissed it and when, and mix alert
  state into item data.
- **Why not work it out from ledger history:** that needs a scan of the item's whole history, and it
  gives wrong answers once the reorder level has changed, because old levels are not stored.

## One-to-many vs many-to-many

| Relationship | Type |
|---|---|
| **users ↔ locations** (through `user_locations`) | **many-to-many** |
| user → refresh_tokens | one-to-many |
| category → items | one-to-many |
| item → stock_movements | one-to-many |
| location → stock_movements | one-to-many, **twice** (`location_id` and `to_location_id`) |
| user → stock_movements, items, item_events, dismissals (who did it) | one-to-many |
| item → item_events | one-to-many |
| item → low_stock_dismissals | one-to-many (at most one active at a time) |

## Database vs application: where each rule lives

**The line:** if a rule describes what a *valid row* looks like, the database enforces it, so no code
path (API, CSV import, seed script, a future bug) can save bad data. If a rule depends on *who is
asking* or on *other rows*, the application enforces it, where it can return a clear error message.

| Rule | Where | Why there |
|---|---|---|
| Keys, foreign keys, unique email / SKU / location / category / token hash | Database | basic integrity |
| Allowed values for role, movement kind, event kind | Database (`CHECK`) | |
| Quantity signs, transfer shape, adjustment needs a reason, required text not blank, reorder level ≥ 0 | Database **and** API | the database is the guarantee; the API gives a readable error first |
| Ledger and timeline cannot be changed | Database (triggers), and no endpoints exist | must hold even against a buggy endpoint or a manager |
| One active dismissal per item | Database (partial unique index) | |
| Email trimmed and lowercased | API, backed by the `lower(email)` index | |
| Only managers create items, locations, categories, adjustments and assignments | Application | depends on the logged-in user |
| Staff act only at their assigned locations | Application | depends on the user and on `user_locations` rows |
| Only staff (not managers) get assignment rows | Application | depends on another row (the user's role) |
| No location's stock goes negative | Application, under a row lock | needs a sum over other rows, and a clear "only 4 left at WH1" message |
| No movements on archived items | Application, under the same lock | |
| SKU cannot be changed | Application (the edit request has no SKU field) | |
| Alert re-arm (`cleared_at`) | Application, in the same transaction as the movement or edit | |

**Stopping negative stock when two people act at once.** Two people issuing the last 5 units at the
same moment could both read "5 available" and both succeed. So each movement first runs
`SELECT ... FROM items WHERE id = ? FOR UPDATE`, which locks that item's row. The second request waits
a few milliseconds until the first commits, then reads the new total and is refused.

- Only movements on the **same item** wait for each other. Different items run in parallel, and
  reads (lists, dashboard, export) never wait.
- One lock per item means one lock order, so no deadlocks. The same lock also protects the archived
  check and the alert re-arm.
- *Rejected:* a balance-checking trigger (under Postgres's default isolation two triggers can still
  both see "5 available", and it cannot return a friendly message), and `SERIALIZABLE` isolation with
  retries (more code to get right).

## Indexes

All indexes are B-tree, Postgres's default, which handles equality, ranges and sorting.

| Index | Type | Used by |
|---|---|---|
| `uq_users_email_lower` on `lower(email)` | unique, expression | login lookup; case-insensitive uniqueness |
| `uq_items_sku_upper` on `upper(sku)` | unique, expression | CSV lookup by SKU; case-insensitive uniqueness |
| `refresh_tokens.token_hash` | unique | finding a session on refresh and logout |
| `ix_refresh_tokens_user_id` | single column | revoking all of a user's sessions on token reuse |
| `ix_user_locations_location_id` | single column | "staff at this location" (the primary key already covers "locations of this user") |
| `ix_items_category_id` | single column | category filter; stock by category on the dashboard |
| `ix_stock_movements_item_id_id` | composite | an item's movement history, already in order |
| `ix_stock_movements_item_id_location_id` | composite | on-hand per item and location, e.g. the negative-stock check |
| `ix_stock_movements_item_id_to_location_id` | composite, **partial** (`WHERE kind = 'transfer'`) | the arriving side of transfers; other kinds have no destination, so they are left out |
| `ix_stock_movements_created_at` | single column | dashboard ranges: today, this week, last 8 weeks |
| `ix_item_events_item_id_id` | composite | an item's timeline, already in order |
| `uq_low_stock_dismissals_active_item` | unique, **partial** (`WHERE cleared_at IS NULL`) | enforces one active dismissal per item |

Foreign keys that are never searched by (`created_by`, `actor_id`, `assigned_by`, `dismissed_by`,
`replaced_by_id`) have no index on purpose: every index slows inserts a little, and these lookups
never happen.

## What would break first at 100x the data

1. **Summing the ledger on every request.** The item list (sort and filter by on hand), the alert
   badge shown on every page, and the dashboard all aggregate the whole ledger. With millions of
   movements this is the first thing to slow down.
   **Fix:** add a `stock_balances (item_id, location_id, quantity)` table updated in the *same
   transaction* as each movement, with a nightly job checking it against `SUM(ledger)`. The ledger stays
   the source of truth; the table is only a faster copy of it.
2. **Old refresh-token rows** pile up (about one per user every 15 minutes of activity).
   **Fix:** a scheduled job that deletes expired rows. They are session data, not history.
