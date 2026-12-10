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
- **Later changed:** a token that was replaced less than 10 seconds ago is now treated as a second
  browser tab, not a thief. Testing with realistic internet delay showed that two open tabs can send
  the same token at the same moment, and the second one was ending every session. That second request
  now gets a 15-minute access token, but no new refresh token. The cost is that a stolen token used
  within those 10 seconds is not noticed straight away, but it gives about 15 minutes of access, not
  7 days. A token revoked by signing out gets no such allowance.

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

## Decision 10: Dismissing an alert always succeeds, but a dismissal is saved only for a real alert

- **Chose:** dismissals are stored on the server, in `low_stock_dismissals`. `POST /alerts/{item_id}/dismiss`
  (managers only) returns 204 in every case. Under the item's row lock, the server recalculates the
  stock live from the ledger and saves a dismissal only if the item is really in alert: at or below
  its reorder level, not archived, and not already dismissed. Otherwise it saves nothing. An unknown
  item returns 404, and staff get 403.
- **Rejected:** dismissing only in the browser; returning 409 when there is nothing to dismiss; saving a
  dismissal without checking the stock.
- **Why:** a browser-only dismissal would hide the alert for one person on one device. The badge would
  disagree between users, the server could not enforce that only managers dismiss, and nothing could
  re-arm the alert from movements recorded while that browser was closed. The manager's goal is "stop
  showing this alert", and that is true in every case, so success is the honest answer. They do not
  need to know whether stock was received in the meantime. Saving a dismissal while the item is not
  low would be harmful: it would hide the next low-stock alert instead of the current one. The lock
  stops a receipt from landing between the check and the save.

## Decision 11: A dismissal is cleared as soon as the item stops being low

- **Chose:** after every movement, and after every reorder level edit, the server checks the item in
  the same transaction and under the same lock. If its total on hand is now above the reorder level,
  the active dismissal is cleared (`cleared_at` is set), so the next drop shows the alert again.
  This also covers lowering the reorder level below the current stock.
- **Rejected:** clearing on any increase in stock; working it out from ledger history.
- **Why:** the brief says the alert reappears when stock "rises above the reorder level and then falls
  back". A small receipt that leaves the item still low is the same low period, so the dismissal
  stays and the manager is not asked again after every delivery. Lowering the level below the stock
  also ends the low period, and if stock falls to the new level the alert should show. Working it out
  from history would need a scan of every movement, and gives wrong answers once the reorder level
  has changed, because old levels are not stored.

## Decision 12: Duplicate CSV files are not blocked yet

- **Chose:** we are aware that importing the same receipts file twice counts its stock twice. For now
  the person uploading is responsible for uploading the correct file once.
- **In future, if required:** we will add a feature that blocks duplicates. Each upload would get a
  reference (a signature), for example the filename plus the date it was uploaded, and a file whose
  reference was already imported would be refused.

## Decision 13: Staff can see stock at every location, but change it only at their own

- **Chose:** every signed-in user sees all stock, movement history and low-stock alerts, whichever
  locations they are assigned to. Staff can record movements only at their assigned locations, and
  the server enforces this.
- **Rejected:** showing staff only the stock and alerts of their own locations.
- **Why:** the brief limits what staff can record, not what they can see. Seeing everything also helps
  them: if the retail floor runs out of gloves, staff can see that the warehouse has 40 and ask for a
  transfer. Low-stock alerts cannot be split by location, because the brief says an alert uses the
  stock "summed across every location", and an item has one reorder level, not one per location.
