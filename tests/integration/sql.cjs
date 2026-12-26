'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

// Ask PostgreSQL to plan static SQL literals using the migrated schema. EXPLAIN
// without ANALYZE does not run mutations. Skip dynamically composed statements.
module.exports = async function checkStaticSql(pool) {
  const client = await pool.connect();
  let count = 0;
  try {
    await client.query('BEGIN READ ONLY');
    for (const dir of ['apps/worker/src/processors', 'apps/worker/src', 'services/tracking/src']) {
      for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.js'))) {
        const source = fs.readFileSync(path.join(dir, file), 'utf8');
        const pattern = /([\x60'"])(\s*(?:SELECT|INSERT INTO|UPDATE|DELETE FROM)\s+[\s\S]*?)\1/gi;
        for (const literal of source.matchAll(pattern)) {
          const sql = literal[2].trim();
          if (/\$\{|;|\\n|=>/.test(sql)) continue;
          const n = Math.max(0, ...Array.from(sql.matchAll(/\$(\d+)/g), (m) => Number(m[1])));
          try {
            await client.query('EXPLAIN ' + sql, Array(n).fill(null));
          } catch (error) {
            const line = source.slice(0, literal.index).split('\n').length;
            throw new Error(path.join(dir, file) + ':' + line + ' ' + error.message);
          }
          count++;
        }
      }
    }
    assert.ok(count > 0);
    console.log('PASS PostgreSQL EXPLAIN on', count, 'static worker and tracking statements');
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
};
