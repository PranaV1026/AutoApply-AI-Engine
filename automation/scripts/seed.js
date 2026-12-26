'use strict';
const { demo } = require('../../packages/portal/src/env');
const { account } = require('../../packages/portal/src/auth');
const { pool } = require('../../packages/portal/src/db');
async function main() {
  if (!demo) throw Error('Demo mode required.');
  const { id } = await account('guest', {});
  console.log('Seeded fictional workspace', id);
  console.log('Use Try the demo for your own isolated copy.');
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
