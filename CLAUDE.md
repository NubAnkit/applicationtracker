# CLAUDE.md

Personal job-application tracker. The full spec — stack, data model, API, look & feel, and build order — is in [SPEC.md](SPEC.md). Read it before making changes, and keep it updated when decisions change.

Key conventions:
- Server is plain JavaScript in a single file, `server/server.js` (Express 5). Dependencies stay minimal: `express`, `@libsql/client`, `@anthropic-ai/sdk`.
- Database schema lives in startup `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE` calls — no ORM or migration tool.
- Frontend is React + TypeScript (Vite) in `client/`.
- Status changes always write a `status_history` row on the server.
- All user data is scoped to the picked profile (`req.user`). Every query on user data — including lookups, updates, and deletes by id — must filter by it.
- Autofill extracts job data for free first (Greenhouse API, Apple, JSON-LD, page metadata), then falls back to Claude (`claude-haiku-5-5`) for pasted descriptions and partial pages. The API key is only ever used server-side, and `server/.env` must never be committed.
- UI style is original cozy pixel-art farm aesthetic — never copy assets from existing games.
