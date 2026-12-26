'use strict';
const { providerFetch, boundedJson } = require('./outbound');
const { randomUUID } = require('node:crypto');
const { demo } = require('./env');
const { pool, tx, one, rows, event } = require('./db');
const { analyze } = require('./matching');
const { scheduled, safeLink } = require('./discovery');
const { saveDoc, drafts, compile } = require('./documents');
async function claim() {
  return one(
    pool,
    `UPDATE portal.items t SET locked_at=now(),lease=gen_random_uuid(),attempts=attempts+1
    WHERE id=(SELECT i.id FROM portal.items i JOIN portal.batches b ON b.id=i.batch JOIN portal.users u ON u.id=i.owner
      WHERE NOT (SELECT paused FROM portal.operations WHERE demo=$1) AND NOT b.paused AND NOT u.disabled AND u.demo=$1 AND i.lease IS NULL AND i.status IN ('Preparing','Applying')
      AND i.available_at<=now() AND (i.status='Preparing' OR i.approved IS NOT NULL)
      ORDER BY i.available_at LIMIT 1 FOR UPDATE OF i SKIP LOCKED) RETURNING *`,
    [demo],
  );
}
async function send(u, j, i) {
  if (j.stale || (j.data.closes && j.data.closes < new Date().toISOString().slice(0, 10))) return null;
  if (u.demo && i.method === 'Demo') return 'simulated-' + randomUUID();
  if (
    u.demo ||
    process.env.ALLOW_PARTNER_SEND !== 'true' ||
    i.method !== 'Partner API' ||
    !process.env.PROVIDER_TOKEN ||
    !j.data.providerId
  )
    return null;
  const docs = await rows(pool, 'SELECT * FROM portal.documents WHERE owner=$1 AND id=ANY($2)', [
    u.id,
    [i.resume, i.letter],
  ]);
  if (
    docs.length !== 2 ||
    docs.some(
      (doc) =>
        !i.approved.documents.some(
          (v) => v.id === doc.id && v.updated_at === doc.updated_at.toISOString(),
        ),
    )
  )
    return null;
  const files = await Promise.all(
    docs.map(async (d) => ({
      name: d.kind + '.pdf',
      content: (d.pdf || (await compile(d.body, d.template))).toString('base64'),
    })),
  );
  if (
    !(await one(
      pool,
      `SELECT i.id FROM portal.items i JOIN portal.batches b ON i.batch=b.id
    JOIN portal.users u ON i.owner=u.id JOIN portal.operations o ON o.demo=u.demo
    WHERE i.id=$1 AND i.owner=$2 AND i.lease=$3 AND i.approved IS NOT NULL AND i.status='Applying'
    AND NOT u.disabled AND NOT o.paused AND NOT b.paused`,
      [i.id, u.id, i.lease],
    ))
  )
    return null;
  const response = await providerFetch(safeLink(process.env.SUBMISSION_URL), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': i.id,
      Authorization: 'Bearer ' + process.env.PROVIDER_TOKEN,
    },
    body: JSON.stringify({ id: j.data.providerId, files, answers: i.answers }),
  });
  if (!response.ok) return null;
  const result = await boundedJson(response, 65536);
  return result.confirmed === true &&
    typeof result.receipt === 'string' &&
    result.receipt.trim().length > 0 &&
    result.receipt.length <= 500
    ? result.receipt
    : null;
}
async function processItem(i) {
  const submitting = i.stage === 'submit';
  try {
    const u = await one(pool, 'SELECT * FROM portal.users WHERE id=$1 AND demo=$2 AND NOT disabled', [
      i.owner,
      demo,
    ]);
    if (!u) throw Error();
    const j = await one(pool, 'SELECT * FROM portal.user_jobs WHERE owner=$1 AND id=$2', [u.id, i.job]);
    let prepared, receipt;
    if (submitting) receipt = await send(u, j, i);
    else {
      const analysis = await tx((c) => analyze(c, u, j));
      const draft = await drafts(u, j.data, analysis);
      const template = u.preferences.template || 'Classic ATS';
      prepared = {
        draft,
        template,
        pdfs: await Promise.all([compile(draft.resume, template), compile(draft.letter, template)]),
      };
    }
    await tx(async (c) => {
      if (
        !(await one(c, 'SELECT id FROM portal.items WHERE id=$1 AND lease=$2 FOR UPDATE', [
          i.id,
          i.lease,
        ]))
      )
        return;
      const title = j.data.company + ' · ' + j.data.title;
      let state;
      if (prepared) {
        const { draft, template, pdfs } = prepared;
        const r = await saveDoc(c, u.id, 'resume', title, draft.resume, template, j.id, pdfs[0]);
        const l = await saveDoc(c, u.id, 'letter', title, draft.letter, template, j.id, pdfs[1]);
        state = 'Pending Review';
        await c.query('UPDATE portal.items SET resume=$1,letter=$2 WHERE id=$3', [r.id, l.id, i.id]);
      } else state = receipt ? 'Submitted' : 'Submission Unverified';
      await c.query(
        `UPDATE portal.items SET status=$1,receipt=$2,submitted_at=CASE WHEN $2::text IS NOT NULL THEN now() END,
        lease=NULL,updated_at=now(),error=NULL,stage='done' WHERE id=$3`,
        [state, receipt || null, i.id],
      );
      await event(c, u.id, state, title + ' · ' + state, i.id, { simulated: u.demo });
    });
  } catch (err) {
    const state = submitting
      ? 'Submission Unverified'
      : i.attempts >= 3 || err.public
        ? 'Failed'
        : 'Preparing';
    const msg = submitting
      ? 'Check the provider before taking any further action.'
      : err.public
        ? err.message
        : 'Document preparation failed. Check AI and PDF service health.';
    const changed = await pool.query(
      `UPDATE portal.items SET status=$1,error=$2,lease=NULL,available_at=now()+$3*interval '1 second',
       updated_at=now() WHERE id=$4 AND lease=$5`,
      [state, msg, 2 ** i.attempts, i.id, i.lease],
    );
    if (changed.rowCount && state !== 'Preparing') await event(pool, i.owner, state, msg, i.id);
    console.error('Portal task', i.id, state, err.code || err.name);
  }
}
async function maintain(worker) {
  await pool.query(
    'INSERT INTO portal.workers(id) VALUES($1) ON CONFLICT(id) DO UPDATE SET beat=now()',
    [worker],
  );
  await pool.query(`UPDATE portal.items SET lease=NULL,status=CASE WHEN stage='submit' THEN 'Submission Unverified'
    WHEN attempts>=3 THEN 'Failed' ELSE 'Preparing' END,error='Worker interrupted. Check status before continuing.'
    WHERE lease IS NOT NULL AND locked_at<now()-interval '10 minutes'`);
  await pool.query('DELETE FROM portal.sessions WHERE expires<now()');
  const followups = await rows(
    pool,
    `UPDATE portal.mail SET reminded=true WHERE NOT reminded AND follow_up<=now()
    AND owner IN (SELECT id FROM portal.users WHERE demo=$1 AND NOT disabled) RETURNING owner,item`,
    [demo],
  );
  for (const m of followups)
    await event(pool, m.owner, 'Follow-up', 'Review a follow-up in your career inbox.', m.item);
  const due = await rows(
    pool,
    `UPDATE portal.outreach d SET reminded=true FROM portal.contacts c, portal.users u
    WHERE c.id=d.contact AND NOT c.suppressed AND u.id=d.owner AND NOT u.disabled AND u.demo=$1
    AND d.due_at<=now() AND NOT d.reminded RETURNING d.owner`,
    [demo],
  );
  for (const r of due) await event(pool, r.owner, 'Follow-up', 'Review your outreach draft.');
  const reminders = await rows(
    pool,
    `UPDATE portal.interviews SET reminded=true WHERE NOT reminded AND starts_at BETWEEN now() AND now()+interval '1 day' RETURNING *`,
  );
  for (const r of reminders)
    await event(pool, r.owner, 'Reminder', 'Interview with ' + r.data.company + ' within 24 hours.');
  if (process.env.SCHEDULER_DRIVER !== 'n8n') await tick();
}
async function tick() {
  const u = await one(
    pool,
    `UPDATE portal.users SET last_run=now(),next_run=now()+CASE automation->>'frequency'
    WHEN 'Weekly' THEN interval '7 days' WHEN 'Every 6 hours' THEN interval '6 hours' ELSE interval '1 day' END
    WHERE id=(SELECT id FROM portal.users WHERE demo=$1 AND NOT (SELECT paused FROM portal.operations WHERE demo=$1) AND NOT disabled AND next_run<=now()
      AND automation->>'enabled'='true' ORDER BY next_run LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`,
    [demo],
  );
  if (u)
    try {
      await tx((c) => scheduled(c, u));
    } catch (e) {
      await event(
        pool,
        u.id,
        'Automation failed',
        e.public ? e.message : 'Check source and service settings.',
      );
    }
}
function start() {
  let stopped = false;
  const loop = async (fn, delay) => {
    while (!stopped) {
      try {
        await fn();
      } catch (e) {
        console.error('Portal queue error', e.code || e.name);
      }
      await new Promise((r) => setTimeout(r, delay));
    }
  };
  const worker = randomUUID();
  const loops = [loop(() => maintain(worker), 8000)];
  for (let n = 0; n < Math.min(4, Math.max(1, +process.env.PORTAL_CONCURRENCY || 2)); n++)
    loops.push(
      loop(async () => {
        const i = await claim();
        if (i) await processItem(i);
      }, 450),
    );
  return async () => {
    stopped = true;
    await Promise.all(loops);
    try {
      await pool.query('DELETE FROM portal.workers WHERE id=$1', [worker]);
    } finally {
      await pool.end();
    }
  };
}
module.exports = { start, claim, processItem, maintain, tick };
