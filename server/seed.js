// Fills the database with sample applications for development.
// Usage: npm run seed            (only if the database is empty)
//        npm run seed -- --reset (wipes existing data first)

import { db } from './server.js';

// SQLite datetime format, matching datetime('now'), for a date `daysAgo` days in the past.
const ago = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
const day = (daysAgo) => ago(daysAgo).slice(0, 10);

// Each application lists its status path as [status, daysAgo] pairs, oldest first.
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
const { rows } = await db.execute('SELECT COUNT(*) AS n FROM applications');

if (rows[0].n > 0 && !reset) {
  console.log(`Database already has ${rows[0].n} applications. Run with --reset to replace them.`);
  process.exit(0);
}

const statements = reset
  ? ['DELETE FROM events', 'DELETE FROM status_history', 'DELETE FROM applications', "DELETE FROM sqlite_sequence WHERE name IN ('applications', 'status_history', 'events')"]
  : [];

SAMPLES.forEach((s, i) => {
  const id = i + 1;
  const [firstStatus, firstDay] = s.path[0];
  const [lastStatus, lastDay] = s.path.at(-1);
  statements.push({
    sql: `INSERT INTO applications (id, company, position, location, work_mode, link, status, applied_date, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, s.company, s.position, s.location, s.work_mode, s.link, lastStatus,
      firstStatus === 'wishlist' ? null : day(firstDay), ago(firstDay), ago(lastDay)],
  });
  for (const [status, daysAgo] of s.path) {
    statements.push({ sql: 'INSERT INTO status_history (application_id, status, changed_at) VALUES (?, ?, ?)', args: [id, status, ago(daysAgo)] });
  }
  for (const e of s.events ?? []) {
    statements.push({ sql: 'INSERT INTO events (application_id, type, title, due_at) VALUES (?, ?, ?, ?)', args: [id, e.type, e.title, day(e.due)] });
  }
});

await db.batch(statements, 'write');
console.log(`Seeded ${SAMPLES.length} sample applications.`);
