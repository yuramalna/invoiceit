# Hours

A private work ledger for people with several part-time client engagements. Hours connects time tracking, project rates, unbilled work, and invoice preparation in one deliberately quiet interface.

## What works

- Start, stop, and resume a timer against a client project
- Add, edit, search, filter, export, and remove time entries
- Create, edit, and safely delete clients and projects with historical-record guards
- Create invoice drafts from selected unbilled entries
- Mark invoices as sent or paid and print them to PDF
- Produce a client-format invoice alongside the Hours format: a built-in two-column English / Ukrainian layout with the total in words and a signature, or a custom layout per client
- Remember the last client and project for new entries, and add several entries in a row
- Review weekly, monthly, and per-client reporting
- Persist all application changes in a revisioned SQLite database
- Protect the ledger with a self-hosted username and password
- Adapt the full workflow to desktop, tablet, and mobile layouts

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:4173](http://localhost:4173). On first use, create the single account for this self-hosted instance. Local development stores its database at `.data/hours.sqlite`.

Create a production build with:

```bash
npm run build
npm run preview
```

## Run with Docker

```bash
cp .env.example .env
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080) and create the instance username and password. Later visits use the normal sign-in screen. The container includes a `/health` endpoint for service checks.

Docker writes SQLite data to the named `hours-data` volume mounted at `/data`. Rebuilding or replacing the container does not remove the ledger.

## API and persistence

The server stores one versioned application document in SQLite and uses optimistic revisions to avoid silently overwriting changes from another session. The web app automatically saves changes through the API.

- `GET /api/state` reads the current ledger
- `PUT /api/state` saves a revision
- `POST /api/entries` adds one time entry idempotently for the future macOS tracker
- `GET /api/export` downloads a complete JSON backup
- `GET /api/meta` reports storage and synchronization metadata
- `GET /api/auth/status` reports whether first-run setup or sign-in is required
- `POST /api/auth/setup` creates the single instance account
- `POST /api/auth/login` and `POST /api/auth/logout` manage the signed-in session
- `POST /api/auth/password` changes the password and signs out other sessions

The server stores only a salted `scrypt` password hash. Successful login creates an `HttpOnly`, `SameSite=Lax` session cookie; sessions expire after 30 days by default. Set `HOURS_SESSION_DAYS` to a value from 1 to 365 to change that duration. The health endpoint remains unauthenticated for container monitoring.

Authentication uses separate SQLite tables from the revisioned `app_state` ledger. Upgrading an existing installation therefore preserves all clients, projects, entries, reports, settings, and invoices. On a completely new server, Hours imports existing `hours:v1:*` browser data if present; otherwise it initializes an empty workspace after account setup.

## Design system

The canonical visual source is [Hours Design System](./Hours%20Design%20System). The production application imports its tokens and compiled components directly. Product and visual decisions are captured in [PRODUCT.md](./PRODUCT.md) and [DESIGN.md](./DESIGN.md).
