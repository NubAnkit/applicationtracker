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

const STATUSES = ['wishlist', 'applied', 'oa', 'screen', 'interviewing', 'offer', 'rejected', 'ghosted', 'withdrawn'];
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
