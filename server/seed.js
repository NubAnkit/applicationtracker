// Fills a "Sample" profile with sample applications for development.
// Usage: npm run seed            (only if that profile has no applications)
//        npm run seed -- --reset (replaces the Sample profile's applications)

import { db } from './server.js';

// SQLite datetime format, matching datetime('now'), for a date `daysAgo` days in the past.
const ago = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
const day = (daysAgo) => ago(daysAgo).slice(0, 10);

// Each application lists its status path as [status, daysAgo] pairs, oldest first.
const SAMPLE_PROFILE = 'Sample';

const SAMPLES = [
  {
    company: 'Maple & Pine Software', position: 'Software Engineer Intern', location: 'Seattle, WA', work_mode: 'hybrid',
    link: 'https://example.com/jobs/maple-pine', path: [['applied', 30], ['oa', 24], ['screen', 15], ['interviewing', 8]],
    events: [{ type: 'interview', title: 'Final round (virtual)', due: -3 }],
  },
  {
    company: 'Sunflower Analytics', position: 'Data Engineer', location: 'Austin, TX', work_mode: 'onsite',
    link: 'https://example.com/jobs/sunflower', path: [['applied', 21], ['oa', 6]],
    events: [{ type: 'oa', title: 'HackerRank OA', due: -2 }],
  },
  {
    company: 'Hearthstone Bank', position: 'SWE, New Grad', location: 'New York, NY', work_mode: 'onsite',
    link: 'https://example.com/jobs/hearthstone', path: [['applied', 40], ['oa', 35], ['screen', 28], ['interviewing', 20], ['offer', 5]],
    events: [{ type: 'deadline', title: 'Offer decision deadline', due: -10 }],
  },
  {
    company: 'Willow Robotics', position: 'Embedded Software Engineer', location: 'Boston, MA', work_mode: 'onsite',
    link: 'https://example.com/jobs/willow', path: [['applied', 33], ['oa', 27], ['rejected', 18]],
  },
  {
    company: 'Lantern Health', position: 'Backend Engineer', location: 'Remote', work_mode: 'remote',
    link: 'https://example.com/jobs/lantern', path: [['applied', 45], ['oa', 38], ['rejected', 10]],
  },
  {
    company: 'Orchard Games', position: 'Gameplay Programmer', location: 'Los Angeles, CA', work_mode: 'hybrid',
    link: 'https://example.com/jobs/orchard', path: [['applied', 3]],
  },
  {
    company: 'Brookside Cloud', position: 'Site Reliability Engineer', location: 'Denver, CO', work_mode: 'remote',
    link: 'https://example.com/jobs/brookside', path: [['applied', 12], ['screen', 4]],
    events: [{ type: 'interview', title: 'Recruiter call', due: -1 }],
  },
  {
    company: 'Thistle Labs', position: 'ML Engineer', location: 'San Francisco, CA', work_mode: 'onsite',
    link: 'https://example.com/jobs/thistle', path: [['wishlist', 2]],
    events: [{ type: 'deadline', title: 'Application closes', due: -6 }],
  },
  {
    company: 'Copperkettle Fintech', position: 'Full-Stack Engineer', location: 'Chicago, IL', work_mode: 'hybrid',
    link: 'https://example.com/jobs/copperkettle', path: [['applied', 25], ['screen', 9]],
  },
];

const reset = process.argv.includes('--reset');

// Samples live in their own profile so they never mix with real data.
await db.execute({ sql: 'INSERT INTO users (name, default_position) VALUES (?, ?) ON CONFLICT(name) DO NOTHING', args: [SAMPLE_PROFILE, 'SWE'] });
const userId = Number((await db.execute({ sql: 'SELECT id FROM users WHERE name = ?', args: [SAMPLE_PROFILE] })).rows[0].id);

const { rows } = await db.execute({ sql: 'SELECT COUNT(*) AS n FROM applications WHERE user_id = ?', args: [userId] });
if (rows[0].n > 0 && !reset) {
  console.log(`The ${SAMPLE_PROFILE} profile already has ${rows[0].n} applications. Run with --reset to replace them.`);
  process.exit(0);
}

const owned = 'SELECT id FROM applications WHERE user_id = ?';
await db.batch([
  { sql: `DELETE FROM events WHERE application_id IN (${owned})`, args: [userId] },
  { sql: `DELETE FROM status_history WHERE application_id IN (${owned})`, args: [userId] },
  { sql: 'DELETE FROM applications WHERE user_id = ?', args: [userId] },
], 'write');

const tx = await db.transaction('write');
try {
  for (const s of SAMPLES) {
    const [firstStatus, firstDay] = s.path[0];
    const [lastStatus, lastDay] = s.path.at(-1);
    const result = await tx.execute({
      sql: `INSERT INTO applications (user_id, company, position, location, work_mode, link, status, applied_date, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [userId, s.company, s.position, s.location, s.work_mode, s.link, lastStatus,
        firstStatus === 'wishlist' ? null : day(firstDay), ago(firstDay), ago(lastDay)],
    });
    const id = Number(result.lastInsertRowid);
    for (const [status, daysAgo] of s.path) {
      await tx.execute({ sql: 'INSERT INTO status_history (application_id, status, changed_at) VALUES (?, ?, ?)', args: [id, status, ago(daysAgo)] });
    }
    for (const e of s.events ?? []) {
      await tx.execute({ sql: 'INSERT INTO events (application_id, type, title, due_at) VALUES (?, ?, ?, ?)', args: [id, e.type, e.title, day(e.due)] });
    }
  }
  await tx.commit();
} finally {
  tx.close();
}
console.log(`Seeded ${SAMPLES.length} sample applications into the ${SAMPLE_PROFILE} profile.`);
