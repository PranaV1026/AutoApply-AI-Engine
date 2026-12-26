'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const net = require('node:net');
require('./setup');
require('../../packages/portal/src/env');
const targets = {
  api: ['apps/orchestrator/src/server.js', +(process.env.PORT || 3000)],
  feed: ['apps/orchestrator/src/demoFeed.js', 0],
  gateway: ['services/api-gateway/src/index.js', +(process.env.GATEWAY_PORT || 8080)],
  worker: ['apps/worker/src/index.js', 0],
  web: ['web', +(process.env.WEB_PORT || 3001)],
};
function listening(port) {
  return new Promise((resolve) => {
    const s = net.createConnection({ host: '127.0.0.1', port });
    s.once('connect', () => {
      s.destroy();
      resolve(true);
    });
    s.once('error', () => resolve(false));
  });
}
async function main() {
  const children = [];
  const stop = () =>
    children.forEach((c) => {
      if (!c.killed) c.kill('SIGTERM');
    });
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(targets)) {
    const [file, port] = targets[name];
    if (name === 'feed' && (process.env.DEMO_MODE !== 'true' || process.platform !== 'linux')) continue;
    if (port && (await listening(port))) {
      console.log('Port in use, skipping', name, port);
      continue;
    }
    if (name === 'worker') {
      const db = new (require('pg').Client)({ connectionString: process.env.DATABASE_URL });
      await db.connect();
      // Allow a previous worker to finish shutdown before trusting its last heartbeat.
      const heartbeat = () => db.query("SELECT 1 FROM portal.workers WHERE beat>now()-interval '15 seconds'");
      let live;
      try {
        live = await heartbeat();
        for (let n = 0; live.rowCount && n < 8; n++) {
          await new Promise(resolve => setTimeout(resolve, 2000));
          live = await heartbeat();
        }
      } finally {
        await db.end();
      }
      if (live.rowCount) {
        console.log('Worker already running');
        continue;
      }
    }
    const built = process.env.SERVE_BUILD === 'true';
    const web = name === 'web';
    const child = spawn(
      process.execPath,
      web
        ? [
            require.resolve('next/dist/bin/next'),
            built ? 'start' : 'dev',
            ...(built ? [] : ['--webpack']),
            '-p',
            String(port),
            '-H',
            '127.0.0.1',
          ]
        : [file],
      {
        cwd: web ? path.resolve('apps/web') : process.cwd(),
        stdio: 'inherit',
        env: {
          ...process.env,
          NODE_ENV: web && built ? 'production' : 'development',
          NEXT_TELEMETRY_DISABLED: '1',
        },
      },
    );
    children.push(child);
    child.once('exit', (code) => {
      if (code) {
        console.error(name, 'exited', code);
        process.exitCode = code;
        stop();
      }
    });
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
