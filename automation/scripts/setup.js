'use strict';
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const secret = () => randomBytes(36).toString('base64url');
if (!fs.existsSync('.env.portal')) {
  fs.writeFileSync(
    '.env.portal',
    [
      'DEMO_MODE=true',
      'NEXTAUTH_URL=http://localhost:3001',
      'NEXTAUTH_SECRET=' + secret(),
      'INTERNAL_TOKEN=' + secret(),
      'GATEWAY_URL=http://127.0.0.1:8080',
      'LOCAL_MAIL=true',
      '',
    ].join('\n'),
    { mode: 0o600, flag: 'wx' },
  );
  console.log('Generated local keys in .env.portal');
}
