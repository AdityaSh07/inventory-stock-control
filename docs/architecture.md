# Architecture

## The short version

The app has three main pieces: a **React** website that people click on, a **FastAPI** server that
checks every rule, and a **PostgreSQL** database that keeps the data.

One idea shapes everything else: **nobody ever types in a stock number.** People record what happened
(10 arrived, 5 left, 3 moved), and the app adds those records up. It works like a bank account: the
bank keeps a list of transactions, and the balance is the sum of that list.

## What are the moving pieces, and how do they talk to each other?

```mermaid
flowchart LR
    F["Frontend<br/>React"] -->|"HTTP, JSON"| R
    subgraph B["Backend (FastAPI)"]
        R["Routers<br/>who may call this?"] --> S["Services<br/>business rules"]
        S --> M["Models<br/>tables"]
    end
    M -->|"SQL"| D[("PostgreSQL<br/>tables, checks, triggers, view")]
```

| Piece | Built with | Its job |
|---|---|---|
| **Frontend** (`frontend/`) | React | Shows the pages and forms. It makes no decisions: the backend checks everything again. |
| **Backend** (`backend/`) | Python, FastAPI, SQLAlchemy | Works out who is asking, checks the rules, and reads or saves the data. |
| **Database** | PostgreSQL | Keeps the data, and refuses bad data even if the backend has a bug. |

- **Frontend to backend:** HTTP requests with JSON both ways (CSV files for import and export). When
  something is wrong, the backend answers with an error code and a readable message.
- **Backend to database:** SQL, written with SQLAlchemy. The frontend never reaches the database.

### Backend architecture

#### Three layers

| Layer | Where | The question it answers |
|---|---|---|
| **Routers** | `app/routers/` | Which address is this, and is this person allowed to use it? |
| **Services** | `app/services/` | Do the business rules allow it? For example, is there enough stock? |
| **Models** | `app/models.py` | How is it stored, and what must always be true about it? |

Routers stay thin: they read the request and call a service. All the rules are in services, so they are
easy to find and can be shared. For example, the item page, the alerts, the dashboard and the CSV export
all get their stock numbers from `services/stock.py`, so they can never disagree.

Four files support the layers:

| File | What it does |
|---|---|
| `schemas.py` | Checks the data coming in, with Pydantic, before any of our code runs on it |
| `deps.py` | Gives each request its own database session and works out who is signed in |
| `errors.py` | Turns a broken rule into the right error code (400, 403, 404 or 409) |
| `config.py` | Reads settings, such as the database address, from environment variables |

#### Async

The backend is asynchronous. While one request waits for the database, the server works on other
requests instead of sitting idle. This suits our app, which spends most of its time waiting for SQL.

#### Signing in

Signing in sets two cookies, which the browser sends back by itself:

- The **access token** lasts 15 minutes and says who you are. It is a signed JWT, so nobody can change it
  without the server noticing.
- The **refresh token** lasts 7 days and is used only to get a new access token. The database stores only
  a hash of it, so a leaked database cannot be used to sign in.

Each refresh token is replaced when it is used. If an old one comes back later, someone may have stolen
it, so every session of that user is ended. Passwords are stored only as argon2 hashes.

#### Permissions

There are two checks, both on the server:

1. **Role:** the `require_manager` dependency refuses staff on manager-only addresses.
2. **Location:** before saving a movement, `services/access.py` checks that a staff member is assigned to
   that location. A transfer needs both ends.

### Database architecture

#### The tables

There are nine tables. `schema.md` lists every column.

| Group | Tables | What they hold |
|---|---|---|
| **People** | `users`, `refresh_tokens` | Accounts and sign-in sessions |
| **Places** | `locations`, `user_locations` | Locations, and which staff work at which (many-to-many) |
| **Products** | `categories`, `items` | What we stock. An item says nothing about how many there are. |
| **Ledger** | `stock_movements` | Every receipt, issue, transfer and adjustment |
| **History and alerts** | `item_events`, `low_stock_dismissals` | Each item's timeline, and dismissed alerts |

#### How stock is calculated

There is no quantity column anywhere. A view called `stock_deltas` turns each movement into a plus or a
minus at a location, and stock is the sum:

| Movement | Effect at the location | Example | Warehouse | Retail |
|---|---|---|---|---|
| Receipt | plus | 50 arrive at the warehouse | +50 | |
| Transfer | minus at one end, plus at the other | 20 go from the warehouse to retail | −20 | +20 |
| Issue | minus | 5 are sold at retail | | −5 |
| Adjustment | plus or minus | 2 are found damaged at the warehouse | −2 | |
| **On hand** | | | **28** | **15** |

A view stores nothing. It is a saved query that runs each time, so it can never be out of date. A
transfer is **one row**, so it can never be recorded at one end and forgotten at the other.

#### Rules the database enforces itself

Even a bug in our code, or someone running SQL by hand, cannot break these:

- **Append-only history:** triggers refuse any update or delete on `stock_movements` and `item_events`.
- **Valid rows only:** CHECK constraints refuse, for example, an adjustment without a reason or a
  transfer to the same location.
- **No duplicates:** unique indexes cover emails and SKUs, ignoring upper and lower case.
- **No missing links:** foreign keys refuse deleting anything that other rows point to.

Rules that depend on *who is asking* or on *other rows* (permissions, not enough stock) are in the
services, where we can give a clear message.

#### Transactions and locking

- **All or nothing:** each change runs in one transaction. Editing an item saves the edit and its timeline
  entry together, so the history can never miss a change.
- **One at a time per item:** before recording a movement, the backend locks that item's row with
  `SELECT ... FOR UPDATE`. A second movement on the same item waits, then sees the new stock. This is what
  stops stock going negative when two people act at once. Other items are not held up.
- **No deadlocks:** a CSV import locks many items at once, always in id order, so two imports wait for
  each other instead of getting stuck.

#### Keeping it fast

- **The database does the work:** searching, filtering, sorting, paging and counting all happen in SQL, so
  the backend never loads every row.
- **Indexes** cover the common lookups, such as an item's movements and the dashboard's date ranges.
- **A connection pool** keeps database connections open for reuse, because opening one is slow. Each is
  tested before use, in case the database has closed it.

### How the main features use this

| Feature | How it works | Where |
|---|---|---|
| **Low-stock alerts** | Alerts are not stored. They are worked out each time: is the total stock at or below the reorder level? Only a manager's *dismissal* is stored, and it is cleared once stock goes above the level, so the next drop shows the alert again. | `services/alerts.py` |
| **Item timeline** | Every edit saves "old value, new value, who" in the same transaction as the edit. | `services/items.py` |
| **Item list** | Search, filters, sorting and paging in SQL. Only one page of results is sent. | `services/items.py` |
| **CSV import** | Every row is checked first. The good rows are saved in one transaction, and each bad row is reported with its row number and the reason. | `services/csv_import.py` |
| **Dashboard** | One request, with the counting done in SQL. "Today" and "this week" follow Indian time, and weeks start on Monday. | `services/dashboard.py` |

## Where does each piece run?

| Piece | While developing | Hosted |
|---|---|---|
| Frontend | On my computer | In the user's browser, sent by the backend |
| Backend | On my computer | One Render web service |
| Database | PostgreSQL on my computer | Hosted PostgreSQL (Render) |

- **One server for both:** `server.py` runs the API under `/api` and sends the built React files for every
  other address. One address means the sign-in cookies work with no cross-site setup.
- **Same code, different settings:** the database address, secret key and cookie security come from
  environment variables, so no passwords are in the code.

## What is the request path for one representative user action, end to end?

**The action:** Ravi, a staff member at the warehouse (WH1), issues 5 boxes of gloves. The warehouse has
20 boxes, no other location has any, and the reorder level is 15.

1. **The frontend sends it.** Ravi fills in the form, and React sends `POST /api/items/7/movements` with
   `{"kind": "issue", "quantity": 5, "location_id": 1}`. It does not say who is recording it. The backend
   takes that from the sign-in, so nobody can record under someone else's name.
2. **Who is this?** The router's dependency reads the access-token cookie, checks its signature, and loads
   Ravi from the database. (`deps.py`)
3. **Does the request make sense?** Pydantic checks that the quantity is a whole number above zero.
   (`schemas.py`)
4. **Lock the item.** The router calls the service, which locks the gloves row with
   `SELECT ... FOR UPDATE`. Anyone else recording a gloves movement waits. (`services/movements.py`)
5. **Do the rules allow it?** Does the location exist? Is Ravi assigned to WH1? Is the item active, not
   archived? Is there enough stock? The service adds up `stock_deltas` for gloves at WH1, gets 20, and 5
   is fine.
6. **Save it.** One new row goes into `stock_movements`, and the database checks it against its own rules.
   The commit saves it and releases the lock. If anything fails before that, nothing is saved.
7. **Answer.** The backend replies `201 Created` with the new movement, and React reloads the numbers.

**Nothing set the stock to 15.** The app added the movements up again: 20 − 5 = 15. The item is now at its
reorder level, so it also shows up as a low-stock alert. No code created that alert. It simply became
true.

**If something is wrong**, the request stops at that step and nothing is saved:

| Problem | Answer |
|---|---|
| Not signed in (the website first tries to renew the session) | 401 |
| The quantity is 0 or negative | 422 |
| The item does not exist | 404 |
| The location does not exist | 400 |
| Ravi is not assigned to WH1 | 403 |
| The item is archived, or there is not enough stock | 409 |

**What if two people take the last 5 boxes at the same moment?** Without the lock, both would see 5, both
would succeed, and stock would end at −5. With the lock, the second person waits a moment, sees 0, and is
told "Not enough stock: only 0 left at WH1". Only movements of the *same item* wait for each other, and
viewing pages never waits.

## What did you decide *not* to build, and why?

| Not built | Why |
|---|---|
| **A stored stock number** | A stored number can drift away from the history, which is the problem the client has today. Adding up the movements is fast enough at this size. If it gets slow, a balance table is the first thing to add (see `schema.md`). |
| **Editing or deleting a movement** | The brief forbids it. A mistake is fixed with a new adjustment and a reason, so the history shows both the mistake and the fix. |
| **A permissions system** | There are exactly two roles, so one `role` column on the user is enough. |
| **Separate services, a job queue or a cache** | One backend is easier to run, test and explain. Even the largest CSV we accept (5,000 rows) imports in about half a second, so nothing needs to run in the background. |
| **Database migrations (Alembic)** | There is no real data yet, so the tables can be dropped and rebuilt with one command. Once real data exists, migrations are needed before the next table change. |
| **Blocking a CSV file uploaded twice** | The brief does not ask for it. See Decision 12 in `decisions.md`. |
