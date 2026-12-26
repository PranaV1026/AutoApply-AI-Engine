'use strict';
require('./env');
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
  max: 12,
});
pool.on('error', (e) => console.error('Portal database error', e.code));
async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const result = await fn(c);
    await c.query('COMMIT');
    return result;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
async function rows(c, sql, values = []) {
  return (await c.query(sql, values)).rows;
}
async function one(c, sql, values = []) {
  return (await rows(c, sql, values))[0];
}
function fail(message, status = 400) {
  throw Object.assign(Error(message), { status, public: true });
}
async function event(c, id, kind, message, item = null, metadata = {}) {
  await c.query('INSERT INTO portal.events(owner,kind,message,item,metadata) VALUES ($1,$2,$3,$4,$5)', [
    id,
    kind,
    message,
    item,
    metadata,
  ]);
}
const { plans, limit } = require('./billing');
async function charge(c, user, kind, count = 1) {
  const allowed =
    kind === 'applications'
      ? Math.min(+user.preferences.daily || 10, limit(user.plan))
      : limit(user.plan);
  const used = await one(
    c,
    `INSERT INTO portal.usage(owner,kind,amount) VALUES ($1,$2,$3)
    ON CONFLICT(owner,day,kind) DO UPDATE SET amount=portal.usage.amount+EXCLUDED.amount RETURNING amount`,
    [user.id, kind, count],
  );
  if (used.amount > allowed)
    fail('Daily ' + kind + ' limit reached. Try fewer jobs or come back tomorrow.', 429);
}
module.exports = { pool, tx, rows, one, fail, event, plans, limit, charge };
