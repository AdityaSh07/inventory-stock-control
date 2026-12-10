# Plan

Answer each of these, in your own words.

- How did you break the work into sessions?

  One feature per session, each ending in its own small commit. Every session followed the same
  steps: read what the brief asks for, decide the design and its edge cases, write the code, then
  test it (including concurrent requests where stock is involved) before committing. The features
  went in this order: database schema, auth, categories and locations, users and location
  assignments, items, item timeline, stock movements, stock per location, then the item list.

- What order did you build in, and why that order?

  Database first, then backend, then frontend.

  - **Database first**, because the most important rules live there: the ledger is append-only, on-hand
    stock is never stored, and history cannot be edited. Getting the tables, constraints and triggers
    right first meant everything built on top could rely on them.
  - **Backend next**, because the brief requires every rule (roles, location assignments, no negative
    stock) to be enforced on the server. Each endpoint was tested on its own before moving on.
  - **Frontend last**, because it only shows what the API allows. Building it on a finished, tested API
    means it never has to be rewritten when a rule changes.

- What did you estimate versus what it actually took?

  Estimated roughly 12 hours following the brief's guide. It actually took about 12–14 hours across
  7 days (Dec 4–10), with most of the time (~10 hours) spent designing the database schema,
  invariants, and how each backend service workflow operates. Very little time (~1–2 hours) was
  spent on the frontend, since the UI was generated with AI and I mainly directed the design and
  reviewed it against the API. The remaining ~1.5 hours went to single-server Render deployment
  (`server.py`, pinning dependencies, `pool_pre_ping`, fixing the concurrent-tab refresh-token race)
  and documentation.

- What did you cut when you ran short?

  To keep all 10 required goals solid and avoid half-finished features, I deliberately deferred:
  - **Alembic migrations** (tables, triggers, and the view are created by `app/init_db.py` for now).
  - **Duplicate CSV upload blocking** (documented as Decision 12 in `docs/decisions.md`).
  - **Extra auth hardening** (`POST /auth/logout-all`, login rate limiting, and scheduled cleanup of expired `refresh_tokens`).
