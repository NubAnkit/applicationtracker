# applicationtracker

A cozy job-application tracker. See [SPEC.md](SPEC.md) for the full design.

All commands run from the repo root.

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

