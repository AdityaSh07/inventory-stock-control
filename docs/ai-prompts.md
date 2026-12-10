# AI Prompts

The following prompts are listed in the order in which they were used, grouped by their objectives. They document how AI was used during planning, implementation, and code review, along with the corrections made when the output did not fully meet the requirements.

## 1. Designing the Core Architecture and Setting Collaboration Rules

### Prompt

I am building an inventory and stock-control system around some requirements using this stack:
- **Backend:** FastAPI (async)
- **Validation and schemas:** Pydantic
- **Database:** PostgreSQL (SQLAlchemy 2.0 + asyncpg)
- **Frontend:** React (lightweight, fast-loading UI)

Before any code is written, analyze the assignment constraints with me—specifically around enforcing ledger immutability in the database, deriving on-hand stock instead of storing it, and separating roles cleanly—and surface the key architectural risks so I can lock down the design first.

### What you got

Instead of stopping at design analysis, the AI jumped straight into generating implementation files, made several design choices independently, and created an initial commit without sign-off.

### What you corrected

I stopped the unapproved implementation and enforced a strict review-first workflow: all schema, endpoint, and trade-off proposals had to be presented to me for evaluation and explicit approval before any code or commit was written. This kept the database invariants and service boundaries aligned with my design.

## 2. Planning Incremental Milestones

### Prompt

I want to build this in small, verifiable vertical slices—database schema first, then backend services and endpoints, then the React UI—rather than scaffolding everything at once.

Using my build order, break the work into sequential milestones. For each milestone, lay out:
- Implementation options and trade-offs for me to choose between.
- Concurrency, permission, and edge-case risks.
- Dependencies on earlier milestones.

Do not implement a milestone until I review the options and confirm the approach.

### What you got

The AI structured the requirements into sequential backend milestones and outlined candidate approaches (such as `localStorage` vs. `HttpOnly` cookies for auth tokens, and row-level locking vs. `SERIALIZABLE` isolation for stock checks).

## 3. Auditing Staged Backend Changes and Endpoint Behavior

### Prompt

Review my staged backend changes against the assignment invariants without editing any files automatically. Specifically:
1. Inspect the router, service, and model layers for missing validations, permission bypasses, or race conditions.
2. Distinguish clearly between confirmed bugs and potential risks.
3. Propose fixes for me to review and approve.

### What you got

The AI initially focused on unit-testing isolated service functions and missed end-to-end HTTP behavior—such as status codes, cookie/header handling, and how Pydantic validation errors surface to callers.

### What you corrected

I expanded the review criteria to require full endpoint-level verification over HTTP, inspecting actual request/response payloads, `403`/`409`/`422` error paths, and concurrent requests before approving any commit.

## 4. Scaffolding the React UI Around My API Design

### Prompt

I have finished and verified the FastAPI backend and PostgreSQL schema. Now scaffold a lightweight React + Material UI frontend in `frontend/` that wires up to my existing API endpoints and follows my layout structure:
- Keep all business rules, role checks, and location enforcement on the server—the UI must only reflect API responses and surface server error messages cleanly.

### What you got

The AI generated the React + Vite + MUI pages matching the API, along with default Vite template documentation (`frontend/README.md`) and a couple of initial UI/test assumptions that did not match the latest CSV endpoints.

### What you corrected

I reviewed the generated pages against my API contracts, instructed the AI to strip out the unnecessary Vite `README.md` boilerplate.

## 5. Stress-Testing My Production Edge Cases (Concurrency & Idle DB Connections)

### Prompt

I want to verify my implementation against all 10 goals under realistic hosting conditions—specifically network latency, two browser tabs refreshing an expired access token at the same time, and PostgreSQL closing idle pooled connections—without touching any real data. Run the checks in an isolated schema and report any bugs or dependency risks before I deploy.

### What you got

Running my concurrency and connection-drop checks surfaced two production edge cases: 500 errors when PostgreSQL drops an idle pooled connection, and two open tabs triggering refresh-token reuse detection when refreshing simultaneously. When proposing the fix for the two-tab race, the AI initially suggested issuing a **new refresh token** to the second tab inside a 10-second grace window, and its first draft compared timezone-naive and timezone-aware timestamps.

### What you corrected

I rejected issuing a second refresh token during the grace window because a stolen token replayed within 10 seconds could establish a 7-day session undetected; instead, I required the second tab to receive only a 15-minute access token. I also fixed the timestamp comparison in `_was_just_swapped`, enabled `pool_pre_ping=True` in `db.py`, pinned exact tested versions in `backend/requirements.txt`, and recorded the trade-off under Decision 3 in `docs/decisions.md`.

## 6. Consolidating Frontend and Backend Into One Render Service

### Prompt

Rather than managing two separate Render services and cross-site CORS/cookie rules, I want FastAPI to serve the built React `dist/` bundle alongside the `/api` routes on a single origin. Create the production entry point (`backend/app/server.py`) and give me the exact Render build/start configuration while keeping local development unchanged.

### What you got

The AI created `backend/app/server.py` mounting the API under `/api` and serving `frontend/dist` for client routes, plus the Render commands. During deployment, leaving `DATABASE_URL` without `+asyncpg` caused `No module named 'psycopg2'` (and an unnecessary `psycopg2` entry was briefly added), and the fresh Render PostgreSQL instance started empty.

### What you corrected

I removed `psycopg2` from `requirements.txt`, updated `DATABASE_URL` to `postgresql+asyncpg://...?ssl=require`, ran `python -m app.init_db` and `python -m app.create_user` against the hosted database, and verified `/api/health`, login, and session persistence on the live URL.

## 7. Polishing My Design Notes Into Professional Documentation

### Prompt

Here are my plain-English notes, design reasons (such as why staff can view all locations' stock like in a shoe shop while only modifying their assigned locations, and why `slowapi` vs. Redis rate limiting is a single-server trade-off), and my actual time breakdown. Structure and refine these into clear, professional documentation across `docs/architecture.md`, `docs/decisions.md`, `docs/plan.md`, and `SUBMISSION.md` without inventing decisions or claims I did not make.

### What you got

The AI formatted my notes into structured markdown tables and clear reviewer-facing prose, though its early drafts included a few assumptions I had not asked for (such as focusing `docs/architecture.md` on Vite's dev proxy, and suggesting unrequested items like stretch goals or extra test/CI bullets in `SUBMISSION.md`).

### What you corrected

I removed the Vite/proxy focus so `docs/architecture.md` centers on the backend and PostgreSQL internals I designed, stripped out any unrequested points from `SUBMISSION.md` and `docs/plan.md`, and aligned the wording and timelines across all docs so every statement reflects my actual reasoning and work.

---

## Reflection

AI was primarily used as a development assistant for requirement analysis, architectural discussions, implementation guidance, and code review. Its suggestions were reviewed rather than accepted blindly.

**One important learning was that AI-generated code and test results are not sufficient evidence of correctness.**