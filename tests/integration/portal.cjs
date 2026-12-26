'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { migrate } = require('../../automation/scripts/migrate');
const { pool, tx, one } = require('../../packages/portal/src/db');
const { account, userFor } = require('../../packages/portal/src/auth');
const { prepare, control } = require('../../packages/portal/src/batches');
const { claim, processItem } = require('../../packages/portal/src/worker');
async function test() {
  const url = process.env.DATABASE_URL;
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));
  assert.match(new URL(url).pathname, /^\/autoapply_test_[a-z0-9_]+$/i);
  assert.equal(process.env.DEMO_MODE, 'true');
  await migrate(url);
  await migrate(url);
  await require('./sql.cjs')(pool);
  const a = await account('guest', {}),
    b = await account('guest', {});
  const u = await userFor(a.sid);
  const jobs = (
    await pool.query('SELECT id FROM portal.user_jobs WHERE owner=$1 ORDER BY created_at DESC LIMIT 5', [
      u.id,
    ])
  ).rows.map((r) => r.id);
  const input = { key: randomUUID(), jobs };
  await assert.rejects(
    tx((c) => prepare(c, { ...u, id: b.id }, input)),
    /unavailable/,
  );
  const { update, member } = require('../../packages/portal/src/beta');
  const { assist, outreach } = require('../../packages/portal/src/assistant');
  const other = await userFor(b.sid);
  await assert.rejects(account('login', { email: 'invalid@example.org', password: 'wrong-password' }), {
    status: 401,
  });
  const feedback = {
    key: randomUUID(),
    category: 'Bug',
    rating: 3,
    comment: 'Test record',
    minutes: null,
  };
  for (let i = 0; i < 2; i++) await update(pool, u, 'feedback', feedback);
  assert.equal((await member(pool, u)).feedback.length, 1);
  assert.equal((await member(pool, other)).feedback.length, 0);
  await assert.rejects(
    update(pool, u, 'feedback', { ...feedback, comment: 'test@example.org' }),
    /Remove/,
  );
  await assert.rejects(update(pool, u, 'pause', { paused: true }), { status: 403 });
  await update(pool, u, 'consent', { analytics: true });
  await update(pool, u, 'consent', { analytics: false });
  assert.equal(
    await one(pool, 'SELECT owner FROM portal.activity_days WHERE owner=$1', [u.id]),
    undefined,
  );
  const result = await tx((c) => assist(c, u, { question: 'How should I practice?' }));
  await assist(pool, other, { remove: result.id });
  assert.equal((await member(pool, u)).assistance.length, 1);
  await assert.rejects(outreach(pool, other, { job: jobs[0] }), { status: 404 });
  await pool.query('UPDATE portal.user_jobs SET closes_on=CURRENT_DATE-1 WHERE id=$1', [jobs[0]]);
  await assert.rejects(
    tx((c) => prepare(c, u, input)),
    /unavailable/,
  );
  await pool.query('UPDATE portal.user_jobs SET closes_on=NULL WHERE id=$1', [jobs[0]]);
  const batch = await tx((c) => prepare(c, u, input));
  assert.equal((await tx((c) => prepare(c, u, input))).id, batch.id);
  await assert.rejects(
    tx((c) => prepare(c, u, { ...input, key: randomUUID() })),
    { code: '23505' },
  );
  const part = await one(pool, 'SELECT * FROM portal.items WHERE batch=$1', [batch.id]);
  const { mailbox } = require('../../packages/portal/src/careers');
  const msg = {
    item: part.id,
    key: 'message',
    sender: 'Hiring',
    subject: 'Interview invitation',
    received: new Date().toISOString(),
  };
  await assert.rejects(mailbox(pool, b, msg), /unavailable/);
  const saved = await mailbox(pool, u, msg);
  await assert.rejects(mailbox(pool, u, msg), /already tracked/);
  await assert.rejects(mailbox(pool, b, { id: saved.id, remove: true }), /unavailable/);
  await mailbox(pool, u, { id: saved.id, remove: true });
  const set = (action, extra = {}) => tx((c) => control(c, u, { batch: batch.id, action, ...extra }));
  const admin = { ...u, role: 'admin' };
  await update(pool, admin, 'pause', { paused: true });
  assert.equal(await claim(), undefined);
  await update(pool, admin, 'pause', { paused: false });
  console.log(
    'PASS login denial, feedback isolation, opt out, assistant ownership, expiry and emergency pause',
  );
  await set('pause');
  assert.equal(await claim(), undefined);
  await set('resume');
  await set('cancel', { items: [part.id] });
  const work = await Promise.all(Array.from({ length: 5 }, () => claim()));
  assert.equal(work.filter(Boolean).length, 4);
  assert.equal(new Set(work.filter(Boolean).map((i) => i.id)).size, 4);
  for (const item of work.filter(Boolean)) await processItem(item);
  const review = (
    await pool.query("SELECT * FROM portal.items WHERE batch=$1 AND status='Pending Review'", [batch.id])
  ).rows;
  assert.equal(review.length, 4);
  const rev = (await pool.query('SELECT id,updated_at FROM portal.documents WHERE owner=$1', [u.id]))
    .rows;
  const confirm = {
    items: review.map((r) => r.id),
    revisions: Object.fromEntries(rev.map((d) => [d.id, d.updated_at.toISOString()])),
  };
  await assert.rejects(set('approve', confirm));
  await set('approve', { ...confirm, confirmed: true });
  await assert.rejects(set('approve', { ...confirm, confirmed: true }));
  await set('cancel', { items: [review[0].id] });
  for (let n = 0; n < 3; n++) await processItem(await claim());
  assert.equal(
    (
      await pool.query(
        "SELECT id FROM portal.items WHERE batch=$1 AND status='Submitted' AND receipt LIKE 'simulated-%'",
        [batch.id],
      )
    ).rowCount,
    3,
  );
  assert.equal(await claim(), undefined);
  assert.equal(
    (await one(pool, 'SELECT status FROM portal.items WHERE id=$1', [review[0].id])).status,
    'Cancelled',
  );
  require('node:child_process').execFileSync(process.execPath, [require.resolve('./provider.cjs')], {
    stdio: 'inherit',
  });
  console.log(
    'PASS isolation, migrations, duplicate prevention, parallel claims, pause/cancel, PDF preparation, approval and simulated submission',
  );
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
