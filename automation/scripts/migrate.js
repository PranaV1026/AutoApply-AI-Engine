'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ quiet: true });
async function migrate(url) {
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(276383)');
    await db.query(
      'CREATE TABLE IF NOT EXISTS autoapply_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())',
    );
    const dir = path.resolve(__dirname, '../../database/postgres/migrations');
    for (const file of fs
      .readdirSync(dir)
      .filter((f) => /^\d+.*\.sql$/.test(f))
      .sort()) {
      const added = await db.query(
        'INSERT INTO autoapply_migrations(name) VALUES($1) ON CONFLICT DO NOTHING',
        [file],
      );
      if (!added.rowCount) continue;
      const sql = fs.readFileSync(path.join(dir, file), 'utf8').trim();
      if (!sql.startsWith('BEGIN;') || !sql.endsWith('COMMIT;'))
        throw Error('Unexpected migration format ' + file);
      await db.query(sql.slice(6, -7));
      console.log('Applied', file);
    }
    await db.query('COMMIT');
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    await db.end();
  }
}
if (require.main === module)
  migrate(process.env.DATABASE_URL).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { migrate };
