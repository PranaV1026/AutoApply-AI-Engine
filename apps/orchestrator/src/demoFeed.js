'use strict';
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { demo } = require('../../../packages/portal/src/env');

function demoJobs(req, res) {
  if (!demo || req.method !== 'GET' || req.url !== '/api/demo/jobs') {
    res.writeHead(404).end();
    return;
  }
  const { sample } = require('../../../packages/portal/src/demo');
  const jobs = Array.from({ length: 20 }, (_, index) => ({
    id: 'demo-' + (index + 1), demo: true, ...sample(index),
  }));
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(jobs));
}

// Native Linux/WSL only. Expose just the fixture feed on Docker's host gateway.
// The regular API stays bound to loopback. Compose uses the orchestrator DNS name.
if (require.main === module && demo) {
  let address;
  try {
    // Docker's default bridge may be DOWN while Compose uses another network.
    const data = execFileSync('ip', ['-j', '-4', 'addr', 'show', 'dev', 'docker0'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000,
    });
    address = JSON.parse(data)[0]?.addr_info?.find((ip) => ip.family === 'inet')?.local;
  } catch {
    // Docker bridge is optional on native hosts.
  }
  if (address) {
    const server = http.createServer(demoJobs);
    server.on('error', (err) => {
      console.warn('Docker demo feed unavailable', err.code);
    });
    server.listen(Number(process.env.PORT || 3000), address, () => {
      console.log('Demo jobs ready on Docker host gateway', server.address().port);
    });
  }
}
module.exports = { demoJobs };
