# Application Tracker — Spec

A personal job-application tracker that replaces a manually maintained spreadsheet. Single user, usable from multiple computers and a phone, with a cozy pixel-art farm-game look.

## Goals

1. Fast data entry — paste a job URL and have the fields filled in.
2. See where every application stands, and how it got there (status history).
3. Summarize progress with charts (later).

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 24 |
| Server | Express 5. One file, `server/server.js`, holds all `/api/*` routes and serves the built frontend as static files — one service runs everything. Plain JavaScript. |
| Database | Turso (hosted SQLite) via `@libsql/client`. If `TURSO_DATABASE_URL` is unset, the same client uses a local SQLite file, so local dev needs no setup. Schema changes are plain `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE` calls run on startup. No ORM, no migration tool. |
| Frontend | React + TypeScript, built with Vite into `client/dist`. Installable as a PWA. |
| AI autofill | Claude API via `@anthropic-ai/sdk`, model `claude-haiku-5-5`. Called only from the server. |
| Hosting | Render free web service, built from a multi-stage Dockerfile (build client → Node runtime), configured in `render.yaml`. Every push to `main` deploys. |
| Secrets | Render dashboard env vars in production; gitignored `server/.env` locally, loaded with `node --env-file=.env`. |

Server dependencies: `express`, `@libsql/client`, `@anthropic-ai/sdk`.

### Environment variables

| Name | Purpose |
|---|---|
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Turso connection (unset locally → local SQLite file) |
| `ANTHROPIC_API_KEY` | Claude API key (from console.anthropic.com — separate from a Claude Pro subscription) |
| `APP_PASSWORD`, `SESSION_SECRET` | Password gate (added before first deploy) |
| `PORT` | Server port (Render sets this) |

## Repo layout

```
client/          Vite React TS app
server/
  server.js      all /api/* routes + static serving of client/dist
  .env           gitignored
Dockerfile
render.yaml
```

In development, Vite's dev server proxies `/api/*` to Express.

## Pipeline stages (crop growth)

Stages are editable later; start with these. Each has a crop-growth metaphor used for its icon.

| Key | Label | Crop metaphor | Open/closed |
|---|---|---|---|
| `wishlist` | Wishlist | Seed packet | open |
| `applied` | Applied | Seed planted | open |
| `oa` | OA | Sprout | open |
| `screen` | Recruiter Screen | Seedling | open |
| `interviewing` | Interviewing | Growing plant | open |
| `offer` | Offer | Harvest 🌾 | closed |
| `rejected` | Rejected | Withered | closed |

## Data model

```
settings       id (always 1), default_position, default_account_email,
               interest_keywords, exclude_keywords, target_locations (job board matching, comma-separated)
applications   id, company, company_domain (logo website override), position, location, work_mode (remote|hybrid|onsite),
               link, salary (display text, e.g. "$150k – $190k" or "$50 – $60/hr"), status, applied_date, notes,
               account_email, created_at, updated_at
status_history id, application_id, status, changed_at
events         id, application_id, type (oa|interview|deadline|other), title,
               due_at, done
practice_problems  id, name (unique, case-insensitive), topic, created_at
practice_attempts  id, problem_id, attempted_on, guessed_pattern, actual_pattern,
                   result (alone|hints|solution), hints, guess_correct (1/0/null), takeaway
saved_links    id, url (normalized, unique), company, position, created_at
resumes        id, filename, mime, size, data (BLOB, the file), uploaded_at
contacts       id, company (required for new contacts), name, role, link (URL or email),
               last_contacted_on, notes, created_at, updated_at
               (older databases also have unused relationship, channel, status,
               follow_up_on, application_id columns)
api_usage      id, created_at, feature (autofill|job-board), model, input_tokens, output_tokens, cost_usd
```

- The application form has no work mode or account email fields. `work_mode` is still saved when autofill detects it (it drives the Remote/Hybrid tag and the Location filter); `account_email` is no longer shown or edited.
- Company logos: the client guesses each company's website from its job link (applicant-tracking slugs like `jobs.lever.co/palantir`, Workday subdomains, or the employer's own careers host) or else its name (`Spotify` → spotify.com), unless `company_domain` is set (edit form only, "Company website (for the logo)"). Logos load through `/api/logo` and appear beside the company in the Applications table and detail; a letter tile shows when there's no logo.
- No passwords are stored. `account_email` records which login was used on a company portal.
- Whenever an application's status changes (including creation), the server inserts a `status_history` row. The client never writes history directly.

## API

```
GET    /api/applications
POST   /api/applications
PATCH  /api/applications/:id
DELETE /api/applications/:id
GET    /api/applications/:id/history
GET    /api/history                    (all status changes, for the dashboard)

GET    /api/events                      (optionally ?application_id=)
POST   /api/events
PATCH  /api/events/:id
DELETE /api/events/:id

GET    /api/saved-links
POST   /api/saved-links                { text } | { links: [{ url, company, position }] }  →  { added, skipped }
POST   /api/job-board                  { url }  →  { company, source, total, ranked: claude|keywords, note, jobs }
POST   /api/job-board/status           { urls }  →  { saved, applied }  (badge refresh for kept results)
DELETE /api/saved-links/:id

GET    /api/contacts
POST   /api/contacts
PATCH  /api/contacts/:id
DELETE /api/contacts/:id

GET    /api/practice                   { problems, attempts }
POST   /api/practice/import            { text }  →  { added, skipped, errors }
PATCH  /api/practice/attempts/:id      guess_correct, result
DELETE /api/practice/attempts/:id      (removes the problem when no attempts remain)

GET    /api/logo?domain=…           company favicon (Google's favicon service, cached in memory; 404 when none)

POST   /api/autofill    { url } | { text }  →  suggested fields
GET    /api/usage       { month_usd, month_calls, total_usd, total_calls, since }  (estimated Claude spend)
POST   /api/login, /api/logout          (password gate, before deploy)
```

### Autofill flow

Free extraction runs first, with no AI and no API key needed:

1. User pastes a job URL in the add form.
2. Server tries, in order:
   - **Greenhouse public API** for `greenhouse.io` job links (their pages don't embed job data), and for company sites whose link carries a Greenhouse job id (`?gh_jid=`, e.g. `pinterestcareers.com`), guessing the board name from the domain. If no guess matches, the page itself is tried.
   - **Apple's embedded router data** for `jobs.apple.com` (no JSON-LD there).
   - **schema.org `JobPosting` JSON-LD** embedded in the page (Lever, Workday, many career sites). Workday's `hiringOrganization` is an internal legal entity, so the company comes from the subdomain instead.
   - **Salary**, alongside the above: Greenhouse's `pay_input_ranges` (`?pay_transparency=true`, first zone), Ashby's published compensation (`posting-api/job-board/{slug}?includeCompensation=true`, matched by job id), JSON-LD `baseSalary` (yearly or hourly), else the first "$X – $Y" range in the posting's text (handles `$272,000 - $320,000`, `$211.4K`, `$150-200k`, LinkedIn's `$120,000.00/yr`, hourly; skips "million" amounts and numbers too small to be pay). Claude's extraction also returns a salary. Shown as editable text like "$272k – $320k".
   - **Page metadata** as a partial last resort, e.g. Oracle HCM: "Apply for a X job at Y" descriptions, then titles with "Jobs" / "Careers at Y" segments stripped.
3. Client prefills the form and says which source was used; the user reviews and saves. Nothing is saved automatically. Postings' closing dates (`validThrough` / `application_deadline`) are not added as events: they're usually just listing expiry, and the user has typically already applied.
   When a page can't be loaded, the error says why if the site's response shows it: rate limited (429/999), blocked (401/403), or gone (404/410).
4. Server-side fetching refuses private/internal addresses on every redirect hop.

**Claude fallback** (`claude-haiku-5-5`, structured JSON output, effort `low`), only when `ANTHROPIC_API_KEY` is set:
- **Link fallback:** if the free path only got a partial result (page-title source, or missing company/position) and the page has readable text, the stripped page text goes to Claude. JS-rendered shells (e.g. Oracle) have no text, so they stay on the free result. If Claude says the page isn't a job posting, title guesses are dropped.
- Page text is untrusted: the system prompt tells Claude to treat it as data only.
- **Usage tracking:** every Claude response's token usage is recorded in `api_usage` with an estimated cost (Haiku 5.5: $0.10 / $0.50 per million input/output tokens; $0.50 / $2.50 above 100K-token prompts). A small footnote below every view shows "Claude usage: $X this month · $Y total (N calls)", refreshed on tab switch. It's an estimate from tracking onward; the Anthropic Console is the real bill.

## Auth

A single shared password (`APP_PASSWORD`). `POST /api/login` sets a signed (HMAC-SHA256 with `SESSION_SECRET`), httpOnly, SameSite=Lax cookie holding its expiry, valid 30 days; `Secure` in production. No server-side sessions. All `/api/*` routes except `/api/health`, `/api/session`, `/api/login`, and `/api/logout` return 401 without it. Failed logins are limited to 10 per IP per 15 minutes. The client shows a login screen on any 401.

Locally, leaving `APP_PASSWORD` unset disables the gate. In production (`NODE_ENV=production`, set by the Dockerfile) the server refuses to start without `APP_PASSWORD`, `SESSION_SECRET`, and `TURSO_DATABASE_URL`.

**Settings:** `GET/PATCH /api/settings` holds the default position prefilled on new applications and the job board matching terms (roles you want, titles to skip, locations) (one row; a `default_account_email` column remains but is no longer used). Per-person profiles existed briefly and were removed; a startup migration converts a profiles-format database back (keeps the first profile's settings, drops `users` and `user_id`, restores globally unique practice problem names).

## Resume

A **Resume** button beside Settings opens "Your resume": the newest upload is the current resume (open in a new tab, Download, Delete), with "Upload a new version" and earlier versions folded below (open, ✕). PDF or Word (.docx), up to 5 MB. Files live in the `resumes` table rather than on disk, since Render's free disk is wiped on every deploy. `POST /api/resumes` takes the raw file as the body with its name in `X-Filename` (URI-encoded); the type is decided by the first bytes (`%PDF` or `PK`), not the browser's claim. `GET /api/resumes` lists them, `GET /api/resumes/:id/file` serves one (PDFs inline unless `?download`, `nosniff`, `no-store`), `DELETE /api/resumes/:id` removes one. All behind the login. Oversized bodies get a 413 with a readable message.

## Views (in build priority)

1. **Table** — columns: Company, Position, Location, Status, Applied, Salary, Link. (Salary replaced Next Deadline; deadlines remain in the detail view and the Upcoming tab. Salary sorts by the low end, hourly × 2080.) Inline status change, sortable headers, search. Filterable columns (Status, Location → work mode) have a funnel icon in the header that turns gold with a count when active; active filters also show as removable chips above the table. Row click opens a detail panel (notes, status timeline, events). "+ Add Application" opens URL autofill or manual entry. On phones, rows become stacked cards.
   - **To Apply** (second plaque tab beside "Your Fields", with a count): paste job links to apply to later, one or many at once. Links are normalized (tracking params, fragment, trailing slash removed; LinkedIn links reduced to their job id, and stored links re-normalized on startup) and deduplicated against saved links and existing applications; company/title come from the free autofill path only (never Claude). If LinkedIn rate-limits a fetch (HTTP 429; it allows about two quick requests), the link is still saved without details, and a toast says how many were affected. A small note under the paste box tells you to paste LinkedIn links a couple at a time. Pasted links whose company and title match something already saved or applied to under another link are still saved, and the confirmation names the likely duplicates. Each link has Open, **Applied ✓** (opens the add form with the link prefilled and autofilled), and ✕. Creating an application whose link matches a saved one removes it from the list, server side. After autofill fills company and position, the add form calls `GET /api/saved-links/similar?company=&position=&link=` and, under the link box, lists To Apply entries with the same company and title under a different link (e.g. saved from LinkedIn, now planted from the company's board), each with "Remove from To Apply". The link being planted is left out, since planting removes it anyway. The same check runs against applications (`GET /api/applications/similar`): a red note above says "You already planted this" for the same link, or "This looks like an application you already have" for the same company and title under another link, with applied date, status and an "Open it" button. It warns only; planting again is allowed, since reapplying later is normal.
   - **Browse a company's job board** (below the saved list): paste an Ashby, Greenhouse, or Lever board link, or a company careers site that runs on Greenhouse (e.g. `pinterestcareers.com`: the board name is guessed from the domain and accepted only if that board's jobs link back to the same domain; filters in the link are ignored, Settings decide); the server reads every role from the board's official public API (`api.ashbyhq.com/posting-api/job-board/{slug}`, `boards-api.greenhouse.io/v1/boards/{slug}/jobs`, `api.lever.co/v0/postings/{slug}`). Keyword rules run first using Settings → Job board matching: roles outside the target locations ("Remote" means US remote; Ashby's `workplaceType` is trusted over `isRemote`) or with an excluded title term are ruled out. Up to 80 remaining roles go to Claude (`claude-haiku-5-5`, structured output) with the interests for a relevant flag, a 1–5 score, and a short reason; without a key, or if Claude fails, interest keywords decide and a note says so. Results list relevant roles by score (checkbox, title link, team · location with the matched location shown first, workplace tag, posted date, reason, Saved/Applied badges; a softer "Maybe saved"/"Maybe applied" badge, with the matching entry on hover, when the same company and title are tracked under a different link, e.g. saved from LinkedIn, titles compared ignoring case, punctuation and bracketed extras like "(Early Career)") and fold the rest under "Show the other N roles" with why each was skipped. "Save selected" adds the chosen roles to the To Apply list with company and title, no fetching. "Remove selected" drops the ticked roles from the current results. The last board browsed (results, removals, link, fetch time) is kept in the browser's localStorage, so reloads and tab switches show it without refetching or re-ranking; on load the client refreshes Saved/Applied badges via `POST /api/job-board/status { urls } → { saved, applied }` (no fetch, no Claude). The summary shows "fetched X ago"; "Find roles" fetches a fresh copy. A ✕ inside the link box clears both the link and the results (and forgets them).
2. **Dashboard** ("Harvest Report") — date-range filter (all / 90 / 30 days) scoping everything; stat tiles (sent, heard back incl. rejections, reached interviews, offers, median reply time, still growing); "How far they got" ranked bars (applications that ever reached each stage, from `status_history`); applications per week (columns by applied date, Monday weeks). Hand-built SVG/HTML, one validated mark color (`--chart-mark`, ≥3:1 on `--paper`), hover/focus tooltips, and a "Show as table" view per chart.
3. **Upcoming** ("Bulletin Board") — open events as pinned paper notes, grouped Overdue / Today / This week / Later / No date and sorted by due date; each shows company, position, status chip, and a Done checkbox (updates instantly, reverts on failure). Done events fold into a collapsible "Done" list. Clicking a note opens the application detail. A "Pin a reminder" form adds an event to any application. The Upcoming tab shows a badge counting open events due within 3 days (overdue included), refreshed on login and on every tab switch.

4. **Practice** ("Practice Plot") — NeetCode tracking fed by the Claude coach Project. Paste the coach's log lines (`| date | problem | guessed | actual | result | takeaway |`, or the whole progress log); the server parses them, skips exact repeats, derives the topic from the actual pattern, and judges the guess with keyword/substring matching (flippable per attempt). Redo rule: solution → 1 day, hints → 3, alone → 14, alone twice in a row → 30. Mastery reuses crop sprites by alone-streak (seed → sprout → seedling → growing → harvested). Shows stat tiles (problems, pattern-spotted %, solved alone on latest try, due), a "Due for a redo" list, a problems table, per-topic pattern accuracy, and a per-problem detail with attempts, a LeetCode link, and "Copy coach prompt" — which includes the attempt history but never the pattern or takeaway.

5. **People** ("Neighbors") — people reached out to, as a list grouped by company. Each person has company (first, required), name, role, profile link or email, last contacted date, and notes. Companies are listed A–Z (case/spacing variants merged, shown with the most common capitalized spelling; legacy entries without a company under "No company", last); each company heading shows its logo, name, person count, and "+ Add person" (company prefilled), and is open by default with a ▸/▾ toggle plus Collapse all / Expand all. Each person is one line — **name** · role — with the last-contact date and a LinkedIn/Email/Profile link in fixed right-hand slots, and notes in italics on a second line when present. No column headers. Search covers name, company, role, and notes, and opens matching companies. Clicking a person opens edit/delete in a modal.

## Look & feel

Cozy farm-game inspired, **original** pixel-art styling — no copied game assets, fonts, or UI.

- Palette: warm wood browns, cream parchment, soft greens, golden accents.
- Chunky pixel-bordered wooden panels drawn in CSS.
- Typography: Pixelify Sans only for display text (site title, panel plaques, tabs, empty-state titles) at 16px and up, where it stays crisp. Everything else — body, buttons, labels, chips, tables — is Nunito, on a five-step scale (`--text-xs` … `--text-2xl`). Small labels and column headers share one style (xs, bold, uppercase, muted).
- One neutral card border (parchment-dark) and 1px solid row dividers; color only where it carries meaning (status chips, overdue/today notes, active filters).
- Crop-growth icons for stages.
- Later: night theme (dark mode) with fireflies.

## Build order

1. ✅ Scaffold: Vite React TS client, Express server, Turso/SQLite schema.
2. ✅ Cozy UI foundation: palette, panels, fonts, crop-stage icons.
3. ✅ Table view: CRUD, status history, detail panel.
4. ✅ Autofill — free extraction from links, plus Claude for partial pages. (A "Paste description" mode existed and was removed as unused; the add form takes a link only, with no mode tabs.)
5. ✅ Password gate → deploy to Render.
6. ✅ Dashboard.
7. ✅ Upcoming.
8. ✅ Practice Plot (NeetCode tracking with coach-log import).
9. ✅ Settings (default position), stored server-side.
10. ✅ People: contacts reached out to, grouped by company.

Note: Render's free tier sleeps after ~15 min idle; first load afterwards takes ~30–60s.
