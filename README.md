# applicationtracker

A cozy job-application tracker. See [SPEC.md](SPEC.md) for the full design.

## Local development

Run the server and the client in two terminals:

```sh
cd server && npm install && npm run dev   # API on http://localhost:3000
cd client && npm install && npm run dev   # UI on http://localhost:5173 (proxies /api)
```

With no Turso env vars set, data is stored in `server/local.db`. To fill it with sample applications, run `npm run seed` in `server/` (add `-- --reset` to replace existing data). To configure secrets, copy `server/.env.example` to `server/.env`.

## Production

`docker build -t applicationtracker . && docker run -p 3000:3000 applicationtracker` builds the client and serves everything from Express. Render deploys from `render.yaml` on every push to `main`.
