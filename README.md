# Application Tracker 🌱

A cozy, pixel-art job-application tracker. Each application grows like a crop: a seed when you apply, a sprout at the OA, a seedling at the recruiter screen, and (hopefully) a harvest at the offer. It replaced the spreadsheet I was keeping by hand.

![Applications table](docs/screenshots/applications.png)

## Features

- **Applications**: a sortable, searchable table with column filters. You can change a status inline, and every change is logged to a per-application growth timeline.
- **Autofill from a job link**: reads Greenhouse, Lever, Workday, Ashby, Apple and any page with schema.org job data for free. It falls back to Claude (Haiku) for pasted job descriptions or pages the free path can't read.
- **Company logos**: each company's website is guessed from its job link or name, with a letter tile when there's no logo.
- **Dashboard ("Harvest Report")**: response and interview rates, median reply time, a stage funnel built from status history, and applications per week.
- **Upcoming ("Bulletin Board")**: OAs, interviews and deadlines as pinned notes, grouped by urgency, with a due-soon count on the tab.
- **People**: everyone you've reached out to, grouped by company.
- **Practice**: NeetCode tracking fed by log lines from a Claude coaching chat. It tracks pattern-recognition accuracy by topic, schedules redos, and shows mastery as crop growth.
- **Phone-friendly**, behind a single gate password.

| Dashboard | Bulletin board |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Upcoming](docs/screenshots/upcoming.png) |
| **Application detail** | **Adding an application** |
| ![Application detail](docs/screenshots/detail.png) | ![Add application](docs/screenshots/add.png) |
| **People** | **NeetCode practice** |
| ![People](docs/screenshots/people.png) | ![Practice](docs/screenshots/practice.png) |

<p align="center"><img src="docs/screenshots/phone.png" alt="Phone layout" width="300"></p>

*Screenshots use made-up sample data.*

## Tech stack

- **Client**: React + TypeScript (Vite), hand-built SVG/HTML charts, no UI or chart libraries.
- **Server**: a single Express 5 file (`server/server.js`) that serves the API and the built client.
- **Database**: [Turso](https://turso.tech) (hosted SQLite) via `@libsql/client`, or a local SQLite file in development. The schema is plain `CREATE TABLE IF NOT EXISTS` on startup.
- **AI**: Claude API (`@anthropic-ai/sdk`, Haiku) for autofill, called only from the server.
- **Hosting**: Render (Docker), deployed on every push to `main`.

The full design is in [SPEC.md](SPEC.md).

---

All commands below run from the repo root.

## First-time setup

Install dependencies for both halves:

```sh
cd server && npm install && cd ..
cd client && npm install && cd ..
```

Optional — configure secrets (Turso, Claude API key). Without this, data is stored locally in `server/local.db`:

```sh
cp server/.env.example server/.env
```

## Run the app (development)

Use two terminals.

**Terminal 1 — server** (API on http://localhost:3000, restarts on file changes):

```sh
cd server && npm run dev
```

**Terminal 2 — client** (UI on http://localhost:5173, forwards `/api` to the server):

```sh
cd client && npm run dev
```

Then open http://localhost:5173.

## Database

**Seed** — fill an empty database with sample applications:

```sh
cd server && npm run seed
```

**Reset and reseed** — wipe all data and replace it with the samples:

```sh
cd server && npm run seed -- --reset
```

**Look at the data** — print a table from the terminal:

```sh
sqlite3 server/local.db "SELECT * FROM applications;"
sqlite3 server/local.db "SELECT * FROM status_history;"
sqlite3 server/local.db "SELECT * FROM events;"
```

Or install the **SQLite Viewer** VS Code extension (`qwtel.sqlite-viewer`) and click `server/local.db`.

**Start fresh** — delete the local database (it's recreated empty on next server start):

```sh
rm server/local.db
```

## Build & production

**Build the client** — outputs to `client/dist`:

```sh
cd client && npm run build
```

**Run in production mode** — Express serves the built client and the API on http://localhost:3000:

```sh
cd server && npm start
```

**Docker** — build and run the same image Render uses:

```sh
docker build -t applicationtracker .
docker run -p 3000:3000 applicationtracker
```

**Deploy** — Render deploys automatically from `render.yaml` on every push to `main`. See [Deploying](#deploying) for first-time setup.

## Other

**Lint the client:**

```sh
cd client && npm run lint
```

## Deploying

First-time setup (once):

1. **Turso database** — at [app.turso.tech](https://app.turso.tech), create a database. Copy its URL (`libsql://…`) and create a database token.
2. **Render** — at [dashboard.render.com](https://dashboard.render.com), choose **New → Blueprint**, connect the GitHub repo, and it reads `render.yaml`. When asked, fill in:
   - `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` from step 1
   - `ANTHROPIC_API_KEY` (same key as in `server/.env`)
   - `APP_PASSWORD` — the password you'll type to log in

   `SESSION_SECRET` is generated automatically.
3. Open the `onrender.com` URL Render gives you and log in.

After that, every push to `main` redeploys. The free plan sleeps after ~15 minutes idle, so the first load afterwards takes 30–60 seconds.

**Login locally** — set `APP_PASSWORD` in `server/.env` to test the login screen; leave it unset to skip it.

## License

All rights reserved. The code is public to read, but it isn't licensed for reuse.
