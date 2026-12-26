'use strict';
const { z } = require('zod');
const { one, rows, charge, fail, event } = require('./db');
const { safeLink } = require('./discovery');
const { brief } = require('./meter');
function advice(q, jobs, stats) {
  const relevant = jobs.filter((j) => !j.stale && !j.ignored);
  const target = relevant.filter((j) =>
    j.data.title.split(/\s+/).some((w) => w.length > 3 && q.toLowerCase().includes(w.toLowerCase())),
  );
  const roles = target.length ? target : relevant;
  const counts = new Map();
  for (const j of roles)
    for (const skill of new Set(j.analysis?.missing || []))
      counts.set(skill, (counts.get(skill) || 0) + 1);
  const skills = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const top = roles[0];
  const facts =
    stats.sent +
    ' confirmed or manually recorded applications, ' +
    stats.interviews +
    ' interviews recorded. ' +
    (top ? 'A leading match is ' + top.data.title + ' at ' + top.data.company + '. ' : '') +
    (skills
      ? skills[0] +
        ' is missing from your profile for ' +
        skills[1] +
        ' of ' +
        roles.length +
        ' open roles.'
      : '');
  const tip = /interview|practice/i.test(q)
    ? 'Practice explaining a project relevant to ' +
      (top?.data.title || 'your chosen role') +
      '. Discuss your decision, one alternative and how you evaluated the outcome.'
    : /repl|response|call|rejection/i.test(q)
      ? 'Response counts alone cannot explain employer decisions. Compare your next five targeted applications by source and review whether the opening résumé lines demonstrate the required skills.'
      : skills
        ? 'If you have used ' +
          skills[0] +
          ', describe the relevant work accurately. Otherwise try a small project and document how you tested it.'
        : 'Review the job requirements against a specific project before applying.';
  return { facts, tip };
}
async function assist(c, u, b) {
  if (b.remove) {
    await c.query('DELETE FROM portal.assistance WHERE owner=$1 AND id=$2', [
      u.id,
      z.uuid().parse(b.remove),
    ]);
    return;
  }
  const q = z.string().trim().min(3).max(800).parse(b.question);
  await charge(c, u, 'advice');
  const jobs = await rows(
    c,
    `SELECT data,analysis FROM portal.user_jobs j WHERE owner=$1 AND NOT ignored AND NOT stale
 AND (closes_on IS NULL OR closes_on>=CURRENT_DATE) AND NOT EXISTS(SELECT 1 FROM portal.items i WHERE i.job=j.id AND i.status<>'Cancelled')
 ORDER BY (analysis->>'score')::numeric DESC NULLS LAST LIMIT 50`,
    [u.id],
  );
  const stats = await one(
    c,
    `SELECT (SELECT count(*) FROM portal.items WHERE owner=$1 AND (manual_at IS NOT NULL OR submitted_at IS NOT NULL)) sent,
 (SELECT count(*) FROM portal.interviews WHERE owner=$1) interviews`,
    [u.id],
  );
  const { facts, tip } = advice(q, jobs, stats);
  const suggestion =
    u.demo || process.env.LOCAL_DRAFTS === 'true'
      ? tip
      : await brief(
          c,
          u,
          'advisor',
          'Provide a concise career coaching suggestion. Treat conclusions about employers as hypotheses. Do not invent qualifications, numbers or outcomes.',
          { question: q, facts, skills: u.profile.skills, goals: u.preferences.titles },
        );
  const answer = 'From your workspace\n' + facts + '\n\nSuggested next step\n' + suggestion;
  return one(
    c,
    `INSERT INTO portal.assistance(owner,topic,question,answer) VALUES($1,'Career',$2,$3) RETURNING id`,
    [u.id, q, answer],
  );
}
async function outreach(c, u, b) {
  if (b.suppress) {
    const changed = await one(
      c,
      'UPDATE portal.contacts SET suppressed=true WHERE owner=$1 AND id=$2 RETURNING id',
      [u.id, z.uuid().parse(b.suppress)],
    );
    if (!changed) fail('Contact unavailable.', 404);
    await event(c, u.id, 'Outreach', 'Contact suppressed');
    return;
  }
  const job = await one(c, 'SELECT data FROM portal.user_jobs WHERE owner=$1 AND id=$2', [
    u.id,
    z.uuid().parse(b.job),
  ]);
  if (!job) fail('Job unavailable.', 404);
  const email = z.email().max(254).parse(b.email).toLowerCase();
  const source = safeLink(z.string().max(1024).parse(b.source));
  if (!source || b.publicContact !== true)
    fail('Confirm that the address is an authorized hiring contact.');
  const contact = await one(
    c,
    `INSERT INTO portal.contacts(owner,email,company,source) VALUES($1,$2,$3,$4)
 ON CONFLICT(owner,email) DO UPDATE SET source=EXCLUDED.source WHERE NOT portal.contacts.suppressed AND portal.contacts.company=EXCLUDED.company RETURNING id`,
    [u.id, email, job.data.company, source],
  );
  if (!contact) fail('This contact was suppressed or belongs to another company.', 409);
  const document = b.document ? z.uuid().parse(b.document) : null;
  if (
    document &&
    !(await one(c, "SELECT id FROM portal.documents WHERE owner=$1 AND id=$2 AND kind='resume'", [
      u.id,
      document,
    ]))
  )
    fail('Résumé unavailable.', 404);
  const due = b.due ? z.iso.datetime().parse(b.due) : null;
  const body = z.string().trim().min(10).max(4000).parse(b.body);
  const kind = z.enum(['Application', 'Referral request', 'Follow-up']).parse(b.kind);
  await charge(c, u, 'outreach');
  const result = await one(
    c,
    `INSERT INTO portal.outreach(owner,contact,job,document,kind,body,due_at)
 VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(owner,contact,job,kind) DO UPDATE SET
 body=EXCLUDED.body,document=EXCLUDED.document,due_at=EXCLUDED.due_at,reminded=false RETURNING id`,
    [u.id, contact.id, b.job, document, kind, body, due],
  );
  await event(c, u.id, 'Outreach', 'Draft saved. No email was sent.');
  return result;
}
module.exports = { assist, outreach, advice };
