# Decisions

The decisions that shaped this codebase, where a real alternative existed.

## Decision 1: On-hand stock is derived from a ledger, never stored

- **Chose:** an append-only `stock_movements` table. On-hand stock is always calculated through the
  `stock_deltas` view (`SUM(delta)` per item and location).
- **Rejected:** a `quantity` column on items, or a `stock_balances` table updated on each movement.
- **Why:** the brief forbids a stored on-hand number, and a stored number is a second source of truth
  that can drift from the history, which is exactly the spreadsheet problem the brief describes. At
  this data size summing is fast. A balance table is the fix if it ever gets slow (see `schema.md`,
  "What would break first at 100x").

## Decision 2: A transfer is one row, not two

- **Chose:** one `transfer` row with `location_id` (source) and `to_location_id` (destination). The
  view counts it as `-q` at the source and `+q` at the destination.
- **Rejected:** two rows, an "out" at the source and an "in" at the destination.
- **Why:** the brief's main complaint is a transfer recorded at one end but not the other. One row
  cannot be half-recorded. The cost is that per-location sums must count transfers twice, and the
  view does that in one place.

## Decision 3: Refresh tokens live in their own table, rotated, with reuse detection

- **Chose:** a `refresh_tokens` table with one row per login session, storing only a SHA-256 hash.
  Every refresh revokes the old token and issues a new one, which keeps the same absolute expiry
  (7 days after login). If a revoked token is presented again, every session of that user is revoked.
- **Rejected:** a single token column on `users` (one session per user: logging in on a phone would
  log out the warehouse PC); a long-lived stateless JWT (cannot be revoked); a sliding expiry (a
  stolen token could be kept alive forever).
- **Why:** sessions can be revoked one at a time on logout, a leaked database cannot be used to log
  in, and a copied token is detected the moment both copies are used.

## Decision 4: Auth tokens are sent in cookies

- **Chose:** the access token and refresh token are set as cookies by the server. The refresh cookie
  is only sent to `/auth/*` paths.
- **Rejected:** returning the tokens in the JSON response for the browser to keep in `localStorage`.
- **Why:** anything in `localStorage` can be read by any script running on the page, so one XSS bug
  leaks the tokens. An `HttpOnly` cookie cannot be read by scripts at all.
- **Later reversed:** my first version returned the tokens in the JSON body for the browser to keep in localStorage. I reversed that to cookies, because of the XSS risk above, before anything was built on top of it. The cookie flags (HttpOnly, Secure, SameSite) are relaxed for local development over plain http and come from settings; they must be tightened before deployment.

## Decision 5: Assignment endpoints are idempotent, one URL per (user, location) pair

- **Chose:** `PUT` and `DELETE /users/{id}/locations/{location_id}`. Repeating either returns 204 and
  changes nothing more. The insert uses `ON CONFLICT DO NOTHING`.
- **Rejected:** `PUT /users/{id}/locations` with a full list that replaces the set; and "check, then
  insert".
- **Why:** each URL names exactly one row, so a retry after a network failure is safe. A full list
  sent from a stale screen could silently wipe an assignment another manager just made. "Check, then
  insert" fails when two managers click at the same moment; `ON CONFLICT` handles it in one statement.


## Decision 6: Repeating an archive or restore returns 409, unlike assignments

- **Chose:** archiving an archived item, or restoring an active one, returns 409 and writes nothing.
- **Rejected:** treating them as idempotent, like assignments.
- **Why:** archiving is an action recorded in the timeline. A repeat usually comes from a stale screen,
  and it should be reported rather than add a second "archived" row. An assignment is plain state with
  no history, so repeating it is harmless.

## Decision 7: Staff can transfer only between locations they are assigned to

- **Chose:** a staff member can record a transfer only if they are assigned to **both** the source and
  the destination. Otherwise the request returns 403 "You are not assigned to location {code}".
  Managers can transfer between any locations.
- **Rejected:** checking only the source, so staff could send stock from their location to anywhere.
- **Why:** a transfer changes stock at both ends. If only the source were checked, a staff member
  could add stock to a location they have no access to, and the people working there would find
  numbers they cannot explain. Checking both ends keeps the rule simple: staff change stock only
  where they work.

## Decision 8: Stock cannot go negative, enforced with a lock on the item row

- **Chose:** before recording a movement that removes stock, the item's row is locked
  (`SELECT ... FOR UPDATE`), the on-hand quantity at that location is calculated, and the movement is
  refused with 409 if there is not enough. The lock is held until the transaction commits.
- **Rejected:** checking without a lock, and running every transaction at `SERIALIZABLE` isolation.
- **Why:** without the lock, two people issuing the last unit at the same moment both see 1 in stock,
  both pass the check, and stock ends at -1. 

## Decision 9: Only managers can record adjustments

- **Chose:** staff can record receipts, issues and transfers at their locations. An adjustment
  (a correction after a count, which can be positive or negative) is manager-only and must have a
  reason.
- **Rejected:** letting staff record adjustments.
- **Why:** receipts, issues and transfers describe real stock moving. An adjustment changes the number
  without anything moving, so it could hide a loss. Keeping it to managers, with a reason that stays
  in the ledger forever, means every correction can be explained later.
