'use strict';
const http = require('node:http');

async function checkFeed(demo, check) {
  jest.resetModules();
  jest.doMock('../../packages/portal/src/env', () => ({ demo }));
  const { demoJobs } = require('../../apps/orchestrator/src/demoFeed');
  const server = http.createServer(demoJobs);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await check('http://127.0.0.1:' + server.address().port);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Docker demo feed returns only fictional jobs and cannot reach private routes', async () => {
  await checkFeed(true, async (origin) => {
    const response = await fetch(origin + '/api/demo/jobs');
    expect(response.status).toBe(200);
    const jobs = await response.json();
    expect(jobs).toHaveLength(20);
    expect(jobs.every((job) => job.demo && job.source === 'Demo')).toBe(true);
    expect((await fetch(origin + '/api/demo/jobs', { method: 'POST' })).status).toBe(404);
    expect((await fetch(origin + '/api/workspace/state')).status).toBe(404);
  });
});

test('demo feed remains disabled in live mode', async () => {
  await checkFeed(false, async (origin) => {
    expect((await fetch(origin + '/api/demo/jobs')).status).toBe(404);
  });
});
