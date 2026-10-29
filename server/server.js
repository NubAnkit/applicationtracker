import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createClient } from '@libsql/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

// Turso in production; a local SQLite file when the env vars aren't set.
const db = createClient(
  process.env.TURSO_DATABASE_URL
    ? { url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN }
    : { url: `file:${path.join(__dirname, 'local.db')}` },
);

const STATUSES = ['wishlist', 'applied', 'oa', 'screen', 'interviewing', 'offer', 'rejected'];
const WORK_MODES = ['remote', 'hybrid', 'onsite'];
const EVENT_TYPES = ['oa', 'interview', 'deadline', 'other'];

// ---------- Schema ----------

async function initSchema() {
  await db.batch([
    `CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT NOT NULL,
      position TEXT NOT NULL,
      location TEXT,
      work_mode TEXT,
      link TEXT,
      status TEXT NOT NULL DEFAULT 'applied',
      applied_date TEXT,
      notes TEXT,
      account_email TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      changed_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      type TEXT NOT NULL DEFAULT 'other',
      title TEXT NOT NULL,
      due_at TEXT,
      done INTEGER NOT NULL DEFAULT 0
    )`,
    'CREATE INDEX IF NOT EXISTS idx_history_app ON status_history(application_id)',
    'CREATE INDEX IF NOT EXISTS idx_events_app ON events(application_id)',
  ], 'write');
}

// ---------- Helpers ----------

const APP_FIELDS = ['company', 'position', 'location', 'work_mode', 'link', 'status', 'applied_date', 'notes', 'account_email'];
const EVENT_FIELDS = ['application_id', 'type', 'title', 'due_at', 'done'];

// Keeps only known fields and validates enums. Returns { data } or { error }.
function pickFields(body, fields) {
  const data = {};
  for (const f of fields) {
    if (body?.[f] !== undefined) data[f] = body[f] === '' ? null : body[f];
  }
  if (data.status !== undefined && !STATUSES.includes(data.status)) return { error: `Invalid status: ${data.status}` };
  if (data.work_mode != null && !WORK_MODES.includes(data.work_mode)) return { error: `Invalid work_mode: ${data.work_mode}` };
  if (data.type !== undefined && !EVENT_TYPES.includes(data.type)) return { error: `Invalid event type: ${data.type}` };
  if (data.done !== undefined) data.done = data.done ? 1 : 0;
  return { data };
}

// Applications with their next open event, for the table's "Next Deadline" column.
const APPLICATION_SELECT = `
  SELECT a.*,
    (SELECT MIN(e.due_at) FROM events e
      WHERE e.application_id = a.id AND e.done = 0 AND e.due_at IS NOT NULL) AS next_due_at
  FROM applications a`;

// ---------- Autofill ----------
// Free extraction from job pages, without AI. Sources, in order:
//   1. Greenhouse's public jobs API (Greenhouse pages don't embed job data)
//   2. Apple's embedded router data (jobs.apple.com)
//   3. schema.org JobPosting JSON-LD embedded in the page (Lever, Workday, many career sites)
//   4. The page's description and title as a last resort

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36';
const MAX_PAGE_BYTES = 5_000_000;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…' };

// Decodes HTML entities, repeatedly, since some sites double-encode ("&amp;amp;").
function decodeEntities(text) {
  let prev;
  let s = text;
  for (let i = 0; i < 3 && s !== prev; i++) {
    prev = s;
    s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
      if (code[0] === '#') return String.fromCodePoint(code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1)));
      return ENTITIES[code.toLowerCase()] ?? m;
    });
  }
  return s.replace(/\s+/g, ' ').trim();
}

const clean = (v) => (typeof v === 'string' && v.trim() ? decodeEntities(v) : null);

function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateAddress(v6.slice(7));
  return v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80');
}

// Fetches a public URL, following redirects manually so every hop is checked
// against private network addresses (the server must not be usable to probe its own network).
async function fetchPublic(startUrl, init = {}) {
  let url = startUrl;
  for (let hop = 0; hop < 5; hop++) {
    const addresses = await dns.lookup(url.hostname, { all: true });
    if (addresses.some((a) => isPrivateAddress(a.address))) throw new Error('Refusing to fetch a private address');

    const res = await fetch(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: { 'user-agent': BROWSER_UA, 'accept-language': 'en-US,en;q=0.9', ...init.headers },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = new URL(res.headers.get('location'), url);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (Number(res.headers.get('content-length')) > MAX_PAGE_BYTES) throw new Error('Page too large');
    return res;
  }
  throw new Error('Too many redirects');
}

// "Bengaluru", "India, Bengaluru" + "India" → "India, Bengaluru" (deduplicated, empty parts dropped).
function joinPlace(...parts) {
  const seen = new Set();
  const out = [];
  for (const piece of parts.flatMap((p) => (clean(p) ?? '').split(','))) {
    const t = piece.trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out.join(', ') || null;
}

function formatJobLocation(jobLocation) {
  const places = [jobLocation].flat().filter(Boolean);
  const names = places.map((place) => {
    const addr = place.address ?? place;
    if (typeof addr === 'string') return clean(addr);
    const country = typeof addr.addressCountry === 'object' ? addr.addressCountry?.name : addr.addressCountry;
    return joinPlace(addr.addressLocality, addr.addressRegion, country) ?? clean(place.name);
  }).filter(Boolean);
  if (names.length === 0) return null;
  return names.length > 1 ? `${names[0]} (+${names.length - 1} more)` : names[0];
}

// Collects every JSON-LD object on the page, flattening arrays and @graph containers.
function jsonLdObjects(html) {
  const objects = [];
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const stack = [JSON.parse(m[1])];
      while (stack.length) {
        const item = stack.pop();
        if (Array.isArray(item)) stack.push(...item);
        else if (item && typeof item === 'object') {
          objects.push(item);
          if (item['@graph']) stack.push(item['@graph']);
        }
      }
    } catch {
      // Ignore malformed blocks.
    }
  }
  return objects;
}

const metaContent = (html, prop) =>
  clean(html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, 'i'))?.[1]);

// "Acme Careers", "JPMC Candidate Experience page" → "Acme", "JPMC"
const stripSiteSuffix = (name) => name?.replace(/\s*[-|–]?\s*(candidate experience page|careers?( site| page)?|jobs?( board)?)$/i, '').trim() || null;

const isoDay = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

async function fromGreenhouse(url) {
  // job-boards.greenhouse.io/{board}/jobs/{id} or boards.greenhouse.io/{board}/jobs/{id}
  const m = url.hostname.match(/(^|\.)greenhouse\.io$/) && url.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/);
  if (!m) return null;
  const res = await fetchPublic(new URL(`https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}`));
  const job = await res.json();
  return {
    source: 'greenhouse',
    fields: { company: clean(job.company_name), position: clean(job.title), location: clean(job.location?.name) },
    deadline: isoDay(job.application_deadline),
  };
}

function fromPage(url, html) {
  const posting = jsonLdObjects(html).find((o) => [o['@type']].flat().includes('JobPosting'));
  if (posting) {
    const org = posting.hiringOrganization;
    let company = clean(typeof org === 'string' ? org : org?.name);
    // Workday reports internal legal entities ("IN01 NVIDIA Graphics Bengaluru"); the subdomain is the company.
    if (url.hostname.endsWith('.myworkdayjobs.com')) {
      const sub = url.hostname.split('.')[0];
      company = sub.charAt(0).toUpperCase() + sub.slice(1);
    }
    const remote = [posting.jobLocationType].flat().includes('TELECOMMUTE');
    return {
      source: 'jobposting',
      fields: {
        company,
        position: clean(posting.title),
        location: formatJobLocation(posting.jobLocation) ?? (remote ? 'Remote' : null),
        work_mode: remote ? 'remote' : null,
      },
      deadline: isoDay(posting.validThrough),
    };
  }

  return { source: 'page-title', fields: fromMetadata(html), deadline: null };
}

// Last resort: guess company and position from the page's description and title.
function fromMetadata(html) {
  // "Apply for a Software Engineer job at Apple."
  const desc = metaContent(html, 'og:description') ?? metaContent(html, 'description');
  const applyFor = desc?.match(/apply (?:for|to) (?:an? |the )?(.+?) (?:job|role|position|opening) at (.+?)(?:[.!]|$)/i);
  if (applyFor) return { position: applyFor[1], company: applyFor[2] };

  const title = metaContent(html, 'og:title') ?? clean(html.match(/<title[^>]*>([^<]*)/i)?.[1]);
  if (!title) return { company: stripSiteSuffix(metaContent(html, 'og:site_name')) };

  // "Job Application for Software Engineer at Discord"
  const jobAppFor = title.match(/^job application for (.+) at (.+)$/i);
  if (jobAppFor) return { position: jobAppFor[1], company: jobAppFor[2] };

  // "Software Engineer - CoreOS - Jobs - Careers at Apple": drop site segments, take the company from "Careers at X".
  let company = stripSiteSuffix(metaContent(html, 'og:site_name'));
  const segments = title.split(/\s+[-|–]\s+/).filter((seg) => {
    const careersAt = seg.match(/^careers? (?:at|@) (.+)$/i);
    if (careersAt) company ??= careersAt[1];
    return !careersAt && !/^(jobs?|careers?|job details|job board)$/i.test(seg);
  });
  // With no other company hint, "Company - Position" is the common two-part form.
  if (!company && segments.length === 2) return { company: segments[0], position: segments[1] };
  return { company, position: segments.join(' - ') || null };
}

// Apple's job pages embed their data as router hydration JSON.
function fromApple(url, html) {
  if (url.hostname !== 'jobs.apple.com') return null;
  const m = html.match(/window\.__staticRouterHydrationData\s*=\s*JSON\.parse\(("(?:[^"\\]|\\.)*")\)/);
  if (!m) return null;
  try {
    const job = JSON.parse(JSON.parse(m[1]))?.loaderData?.jobDetails?.jobsData;
    if (!job?.postingTitle) return null;
    const loc = job.locations?.[0];
    const place = loc && joinPlace(loc.city ?? loc.name, loc.countryName === 'United States' ? loc.stateProvince : loc.countryName);
    return {
      source: 'jobposting',
      fields: {
        company: 'Apple',
        position: clean(job.postingTitle),
        location: place && job.locations.length > 1 ? `${place} (+${job.locations.length - 1} more)` : place,
        work_mode: job.homeOffice ? 'remote' : null,
      },
      deadline: null,
    };
  } catch {
    return null;
  }
}

async function autofill(url) {
  let result = await fromGreenhouse(url);
  if (!result) {
    const html = (await (await fetchPublic(url)).text()).slice(0, MAX_PAGE_BYTES);
    result = fromApple(url, html) ?? fromPage(url, html);
  }
  // Drop empty fields so the client only overwrites what was found.
  result.fields = Object.fromEntries(Object.entries(result.fields).filter(([, v]) => v));
  return result;
}

// ---------- App ----------

const app = express();
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Applications

app.get('/api/applications', async (req, res) => {
  const { rows } = await db.execute(`${APPLICATION_SELECT} ORDER BY a.created_at DESC, a.id DESC`);
  res.json(rows);
});

app.post('/api/applications', async (req, res) => {
  const { data, error } = pickFields(req.body, APP_FIELDS);
  if (error) return res.status(400).json({ error });
  if (!data.company || !data.position) return res.status(400).json({ error: 'company and position are required' });
  data.status ??= 'applied';

  const cols = Object.keys(data);
  const tx = await db.transaction('write');
  try {
    const result = await tx.execute({
      sql: `INSERT INTO applications (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      args: Object.values(data),
    });
    const id = Number(result.lastInsertRowid);
    await tx.execute({ sql: 'INSERT INTO status_history (application_id, status) VALUES (?, ?)', args: [id, data.status] });
    await tx.commit();
    const { rows } = await db.execute({ sql: `${APPLICATION_SELECT} WHERE a.id = ?`, args: [id] });
    res.status(201).json(rows[0]);
  } finally {
    tx.close();
  }
});

app.patch('/api/applications/:id', async (req, res) => {
  const { data, error } = pickFields(req.body, APP_FIELDS);
  if (error) return res.status(400).json({ error });
  if (data.company === null || data.position === null) return res.status(400).json({ error: 'company and position are required' });
  if (Object.keys(data).length === 0) return res.status(400).json({ error: 'No fields to update' });

  const id = Number(req.params.id);
  const tx = await db.transaction('write');
  try {
    const { rows: existing } = await tx.execute({ sql: 'SELECT status FROM applications WHERE id = ?', args: [id] });
    if (existing.length === 0) return res.status(404).json({ error: 'Not found' });

    const cols = Object.keys(data);
    await tx.execute({
      sql: `UPDATE applications SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`,
      args: [...Object.values(data), id],
    });
    if (data.status && data.status !== existing[0].status) {
      await tx.execute({ sql: 'INSERT INTO status_history (application_id, status) VALUES (?, ?)', args: [id, data.status] });
    }
    await tx.commit();
    const { rows } = await db.execute({ sql: `${APPLICATION_SELECT} WHERE a.id = ?`, args: [id] });
    res.json(rows[0]);
  } finally {
    tx.close();
  }
});

app.delete('/api/applications/:id', async (req, res) => {
  // Child rows are deleted explicitly; foreign-key pragmas don't persist across libsql connections.
  const id = Number(req.params.id);
  const [result] = await db.batch([
    { sql: 'DELETE FROM applications WHERE id = ?', args: [id] },
    { sql: 'DELETE FROM status_history WHERE application_id = ?', args: [id] },
    { sql: 'DELETE FROM events WHERE application_id = ?', args: [id] },
  ], 'write');
  if (result.rowsAffected === 0) return res.status(404).json({ error: 'Not found' });
  res.status(204).end();
});

app.get('/api/applications/:id/history', async (req, res) => {
  const { rows } = await db.execute({
    sql: 'SELECT * FROM status_history WHERE application_id = ? ORDER BY changed_at, id',
    args: [Number(req.params.id)],
  });
  res.json(rows);
});

// Events

app.get('/api/events', async (req, res) => {
  const { rows } = req.query.application_id
    ? await db.execute({ sql: 'SELECT * FROM events WHERE application_id = ? ORDER BY due_at', args: [Number(req.query.application_id)] })
    : await db.execute('SELECT * FROM events ORDER BY due_at');
  res.json(rows);
});

app.post('/api/events', async (req, res) => {
  const { data, error } = pickFields(req.body, EVENT_FIELDS);
  if (error) return res.status(400).json({ error });
  if (!data.application_id || !data.title) return res.status(400).json({ error: 'application_id and title are required' });
  const { rows: parent } = await db.execute({ sql: 'SELECT 1 FROM applications WHERE id = ?', args: [data.application_id] });
  if (parent.length === 0) return res.status(400).json({ error: 'Application not found' });

  const cols = Object.keys(data);
  const result = await db.execute({
    sql: `INSERT INTO events (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING *`,
    args: Object.values(data),
  });
  res.status(201).json(result.rows[0]);
});

app.patch('/api/events/:id', async (req, res) => {
  const { data, error } = pickFields(req.body, EVENT_FIELDS);
  if (error) return res.status(400).json({ error });
  delete data.application_id;
  if (Object.keys(data).length === 0) return res.status(400).json({ error: 'No fields to update' });

  const cols = Object.keys(data);
  const result = await db.execute({
    sql: `UPDATE events SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ? RETURNING *`,
    args: [...Object.values(data), Number(req.params.id)],
  });
  if (result.rows.length === 0) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
});

app.delete('/api/events/:id', async (req, res) => {
  const result = await db.execute({ sql: 'DELETE FROM events WHERE id = ?', args: [Number(req.params.id)] });
  if (result.rowsAffected === 0) return res.status(404).json({ error: 'Not found' });
  res.status(204).end();
});

// Autofill

app.post('/api/autofill', async (req, res) => {
  let url;
  try {
    url = new URL(req.body?.url);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
  } catch {
    return res.status(400).json({ error: 'Enter a full job link starting with https://' });
  }

  try {
    const result = await autofill(url);
    if (!result.fields.position && !result.fields.company) {
      return res.status(422).json({ error: "Couldn't find job details on that page. Fill it in by hand." });
    }
    res.json(result);
  } catch (err) {
    console.error('autofill failed:', url.href, err.message);
    res.status(502).json({ error: "Couldn't load that page. Check the link, or fill it in by hand." });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Frontend: serve the built client, with SPA fallback to index.html.
const clientDist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));
app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

await initSchema();

// Only listen when run directly, so scripts like seed.js can import db.
if (import.meta.main) {
  app.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));
}

export { db };
