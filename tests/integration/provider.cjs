'use strict';
// Exercise the adapter using only fictional test data and an in-process fetch stub.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const url = new URL(process.env.DATABASE_URL);
assert.match(url.pathname, /^\/autoapply_test_[a-z0-9_]+$/i);
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
Object.assign(process.env, {
  DEMO_MODE: 'false',
  ALLOW_PARTNER_SEND: 'true',
  LOCAL_DRAFTS: 'false',
  OPENAI_API_KEY: '',
  JOB_FEED_URL: 'https://feed.example.invalid/jobs',
  SUBMISSION_URL: 'https://partner.example.invalid/receive',
  PROVIDER_TOKEN: randomUUID(),
});
const localFetch = globalThis.fetch;
const requests = [];
globalThis.fetch = async (target, init) => {
  requests.push({ target, init });
  if (target === process.env.JOB_FEED_URL) {
    return Response.json(
      ['confirmed', 'unclear', 'failure'].map((kind) => ({
        id: kind,
        company: 'Fictional ' + kind,
        title: 'Developer',
        description: 'Experience with SQL and JavaScript',
        url: 'https://example.invalid/' + kind,
      })),
    );
  }
  if (target !== process.env.SUBMISSION_URL) throw Error('Unknown destination');
  const data = JSON.parse(init.body);
  if (data.id === 'failure') throw Error('Lost response');
  return Response.json({ confirmed: data.id === 'confirmed', receipt: 'test-receipt' });
};
const { pool, tx, one, rows } = require('../../packages/portal/src/db');
const { prepare, control } = require('../../packages/portal/src/batches');
const { processItem, claim } = require('../../packages/portal/src/worker');
const { add, discover } = require('../../packages/portal/src/discovery');
const { saveDoc } = require('../../packages/portal/src/documents');
const { analyze } = require('../../packages/portal/src/matching');
async function test() {
  const email = randomUUID() + '@example.invalid';
  const u = await one(
    pool,
    'INSERT INTO portal.users(email,demo,profile,step) VALUES($1,false,$2,6) RETURNING *',
    [email, { name: 'Test Candidate', email, skills: 'SQL' }],
  );
  const originalFetch = globalThis.fetch;
  const credential = process.env.PROVIDER_TOKEN;
  delete process.env.PROVIDER_TOKEN;
  globalThis.fetch = async (_url, init) => {
    assert.equal(init.headers.Authorization, undefined);
    return new Response(null, { status: 401 });
  };
  await assert.rejects(discover(pool, u, 'Partner feed'), { status: 503 });
  globalThis.fetch = originalFetch;
  process.env.PROVIDER_TOKEN = credential;
  assert.equal((await discover(pool, u, 'Partner feed')).added, 3);
  await add(pool, u, {
    title: 'Manual role',
    company: 'Example',
    description: 'A job involving SQL',
    source: 'Manual',
  });
  const jobs = await rows(pool, 'SELECT * FROM portal.user_jobs WHERE owner=$1', [u.id]);
  assert.equal(jobs.length, 4);
  await assert.rejects(
    tx((c) => analyze(c, u, jobs[0])),
    /not configured/,
  );
  const batch = await tx((c) => prepare(c, u, { jobs: jobs.map((j) => j.id), key: randomUUID() }));
  const items = await rows(pool, 'SELECT * FROM portal.items WHERE batch=$1', [batch.id]);
  assert.equal(items.filter((i) => i.method === 'Manual').length, 1);
  const revisions = {};
  for (const item of items) {
    const ids = [];
    for (const kind of ['resume', 'letter']) {
      const doc = await saveDoc(
        pool,
        u.id,
        kind,
        kind,
        'Fixture',
        'Classic ATS',
        item.job,
        Buffer.from('fixture'),
      );
      const row = await one(pool, 'SELECT updated_at FROM portal.documents WHERE id=$1', [doc.id]);
      revisions[doc.id] = row.updated_at.toISOString();
      ids.push(doc.id);
    }
    await pool.query(
      "UPDATE portal.items SET resume=$1, letter=$2, status='Pending Review' WHERE id=$3",
      [...ids, item.id],
    );
  }
  const approve = (version) =>
    tx((c) =>
      control(c, u, {
        action: 'approve',
        confirmed: true,
        items: items.map((i) => i.id),
        batch: batch.id,
        revisions: version,
      }),
    );
  await assert.rejects(approve({}), /Documents changed/);
  await approve(revisions);
  assert.equal(requests.length, 1);
  for (let index = 0; index < 3; index++) {
    const work = await claim();
    assert.equal(work.owner, u.id);
    await processItem(work);
  }
  assert.equal(await claim(), undefined);
  assert.equal(requests.length, 4);
  const results = await rows(pool, 'SELECT * FROM portal.items WHERE owner=$1', [u.id]);
  const keys = new Set();
  for (const { target, init } of requests.slice(1)) {
    assert.equal(target, process.env.SUBMISSION_URL);
    assert.equal(init.headers.Authorization, 'Bearer ' + process.env.PROVIDER_TOKEN);
    assert.equal(init.redirect, 'error');
    const key = init.headers['Idempotency-Key'];
    keys.add(key);
    const item = results.find((v) => v.id === key);
    const payload = JSON.parse(init.body);
    assert.equal(payload.files.length, 2);
    assert.equal(item.status, payload.id === 'confirmed' ? 'Submitted' : 'Submission Unverified');
    assert.equal(item.receipt, payload.id === 'confirmed' ? 'test-receipt' : null);
  }
  assert.equal(keys.size, 3);
  assert.equal(results.find((v) => v.method === 'Manual').status, 'Needs User Action');
  const manual = results.find((v) => v.method === 'Manual');
  const sid = randomUUID();
  await pool.query(
    "INSERT INTO portal.sessions(owner,digest,kind,expires) VALUES($1,$2,'session',now()+interval '5 minutes')",
    [u.id, require('../../packages/portal/src/auth').digest(sid)],
  );
  const express = require('express');
  const server = express()
    .use(express.json())
    .use(require('../../packages/portal/src/router'))
    .listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  try {
    const post = async (confirmed, session = sid) =>
      (
        await localFetch('http://127.0.0.1:' + server.address().port + '/item', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-portal-session': session },
          body: JSON.stringify({ id: manual.id, status: 'Submitted manually', confirmed }),
        })
      ).status;
    assert.equal(await post(true, randomUUID()), 401);
    assert.equal(await post(false), 400);
    assert.equal(await post(true), 200);
    const recorded = await one(pool, 'SELECT * FROM portal.items WHERE id=$1', [manual.id]);
    assert.ok(recorded.manual_at);
    assert.equal(recorded.receipt, null);
    console.log(
      'PASS manual status API requires a session and confirmation, records no provider receipt',
    );
  } finally {
    server.close();
  }
  process.env.CAREER_BOARDS = JSON.stringify([
    { company: 'Demo Works', provider: 'Greenhouse', slug: 'demo-works' },
    { company: 'Orbital Lab', provider: 'Lever', slug: 'orbital-lab' },
  ]);
  let closed = false;
  globalThis.fetch = async (target) => {
    if (target.startsWith('https://boards-api.greenhouse.io/'))
      return Response.json({
        jobs: closed
          ? []
          : [
              {
                title: 'SQL specialist',
                id: 42,
                location: { name: 'Pune' },
                absolute_url: 'https://example.invalid/job',
                content: '&lt;p&gt;SQL required&lt;/p&gt;',
              },
            ],
      });
    assert.ok(target.startsWith('https://api.lever.co/'));
    return Response.json([
      {
        text: 'Designer',
        id: 'l',
        categories: { location: 'Delhi' },
        hostedUrl: 'https://example.invalid/design',
        descriptionPlain: 'Build design systems',
      },
    ]);
  };
  assert.equal((await discover(pool, u, 'All employer boards')).added, 2);
  assert.equal((await discover(pool, u, 'All employer boards')).added, 0);
  closed = true;
  await discover(pool, u, 'All employer boards');
  const stale = await rows(pool, 'SELECT * FROM portal.user_jobs WHERE owner=$1 AND stale', [u.id]);
  assert.equal(stale.length, 1);
  assert.equal(stale[0].data.description, 'SQL required');
  await assert.rejects(
    tx((c) => prepare(c, u, { jobs: [stale[0].id], key: randomUUID() })),
    /unavailable/,
  );
  closed = false;
  await discover(pool, u, 'All employer boards');
  assert.equal(
    (await rows(pool, 'SELECT * FROM portal.user_jobs WHERE owner=$1 AND stale', [u.id])).length,
    0,
  );
  console.log('PASS employer feed aggregation, stale vacancies and reopening');
  console.log(
    'PASS stub feed, missing AI key, manual fallback, revision checks, confirmed and uncertain partner responses, no blind retry',
  );
}
test()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
