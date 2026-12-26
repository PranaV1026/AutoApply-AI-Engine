'use strict';
const { one, rows, fail, event, charge } = require('./db');
const { list } = require('./matching');
const { z } = require('zod');
const ids = z
  .array(z.uuid())
  .min(1)
  .max(100)
  .transform((a) => [...new Set(a)]);
async function prepare(c, u, b) {
  const key = z.uuid().parse(b.key),
    selected = ids.parse(b.jobs);
  const existing = await one(c, 'SELECT id FROM portal.batches WHERE owner=$1 AND request_key=$2', [
    u.id,
    key,
  ]);
  if (existing) return existing;
  if (u.step != null && u.step !== 6) fail('Confirm your profile first.');
  if (!u.profile.name || !u.profile.skills || !u.profile.email)
    fail('Complete your profile before preparing applications.');
  const jobs = await rows(
    c,
    'SELECT * FROM portal.user_jobs WHERE owner=$1 AND id=ANY($2) AND NOT ignored AND NOT stale AND (closes_on IS NULL OR closes_on>=CURRENT_DATE)',
    [u.id, selected],
  );
  if (jobs.length !== selected.length) fail('Some jobs are unavailable.', 404);
  await charge(c, u, 'preparations', selected.length);
  const batch = await one(
    c,
    'INSERT INTO portal.batches(owner,request_key) VALUES($1,$2) RETURNING id',
    [u.id, key],
  );
  for (const job of jobs) {
    if (list(u.preferences.blocked).some((k) => job.data.company.toLowerCase() === k.toLowerCase()))
      fail('A company is on your blocked list.');
    const method = u.demo
      ? 'Demo'
      : job.data.providerId &&
          process.env.ALLOW_PARTNER_SEND === 'true' &&
          process.env.SUBMISSION_URL &&
          process.env.PROVIDER_TOKEN
        ? 'Partner API'
        : 'Manual';
    const item = await one(
      c,
      'INSERT INTO portal.items(owner,batch,job,method) VALUES($1,$2,$3,$4) RETURNING id',
      [u.id, batch.id, job.id, method],
    );
    await event(c, u.id, 'Preparing', 'Preparing documents for ' + job.data.company, item.id);
  }
  return batch;
}
async function control(c, u, b) {
  const batch = await one(c, 'SELECT * FROM portal.batches WHERE owner=$1 AND id=$2 FOR UPDATE', [
    u.id,
    z.uuid().parse(b.batch),
  ]);
  if (!batch) fail('Batch unavailable.', 404);
  if (['pause', 'resume'].includes(b.action)) {
    await c.query('UPDATE portal.batches SET paused=$1 WHERE id=$2', [b.action === 'pause', batch.id]);
    return { ok: true };
  }
  const selected = ids.parse(b.items);
  const items = await rows(
    c,
    `SELECT i.*,j.data FROM portal.items i JOIN portal.user_jobs j ON i.job=j.id
    WHERE i.owner=$1 AND i.batch=$2 AND i.id=ANY($3) FOR UPDATE OF i`,
    [u.id, batch.id, selected],
  );
  if (items.length !== selected.length) fail('Missing application.', 404);
  for (const i of items) {
    let state,
      stage = 'done',
      approval = null;
    if (
      b.action === 'cancel' &&
      (['Preparing', 'Pending Review', 'Failed'].includes(i.status) ||
        (i.status === 'Applying' && !i.lease))
    ) {
      state = 'Cancelled';
    } else if (b.action === 'retry' && i.status === 'Failed' && i.stage === 'prepare') {
      state = 'Preparing';
      stage = 'prepare';
    } else if (
      b.action === 'approve' &&
      b.confirmed === true &&
      i.status === 'Pending Review' &&
      !batch.paused
    ) {
      const docs = await rows(
        c,
        'SELECT id,updated_at,title FROM portal.documents WHERE owner=$1 AND id=ANY($2) FOR UPDATE',
        [u.id, [i.resume, i.letter]],
      );
      if (docs.length !== 2 || docs.some((d) => b.revisions?.[d.id] !== d.updated_at.toISOString()))
        fail('Documents changed. Review the latest copies before approving.', 409);
      if (
        await one(
          c,
          'SELECT id FROM portal.user_jobs WHERE owner=$1 AND id=$2 AND (stale OR closes_on<CURRENT_DATE)',
          [u.id, i.job],
        )
      )
        fail('This vacancy is no longer on the company board.', 409);
      if (i.data.question && !i.answers.trim()) fail('Answer the required question first.');
      if (list(u.preferences.blocked).some((k) => i.data.company.toLowerCase() === k.toLowerCase()))
        fail('A company is on your blocked list.');
      approval = { documents: docs, at: new Date(), answers: i.answers, job: i.job, method: i.method };
      await charge(c, u, 'applications');
      state = i.method === 'Manual' ? 'Needs User Action' : 'Applying';
      stage = i.method === 'Manual' ? 'done' : 'submit';
    } else fail('This action is no longer available. Refresh the batch.', 409);
    await c.query(
      `UPDATE portal.items SET status=$1,stage=$2,approved=$3,updated_at=now(),lease=NULL,attempts=0,
      error=NULL,available_at=now() WHERE id=$4 AND owner=$5`,
      [state, stage, approval, i.id, u.id],
    );
    await event(
      c,
      u.id,
      approval ? 'Approved' : state,
      i.data.company + ' · ' + state,
      i.id,
      approval || {},
    );
  }
  return { ok: true };
}
module.exports = { ids, prepare, control };
