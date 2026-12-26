'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs
  .readFileSync('apps/copilot/popup.js', 'utf8')
  .split("document.querySelector('button').onclick")[0];
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // Intercept every request locally. Never load a real application.
    await page.route('**/*', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<form><input name="first_name"><input name="email" value="keep"><input name="password" type="password"><input name="phone" hidden><button>Submit</button></form>',
      }),
    );
    for (const domain of ['jobs.lever.co', 'job-boards.greenhouse.io', 'example.invalid']) {
      await page.goto('https://' + domain + '/local-fixture');
      await page.addScriptTag({ content: source });
      const count = await page.evaluate(() =>
        fill({
          name: 'Test Candidate',
          email: 'test@example.invalid',
          phone: '0000',
          password: 'never',
        }),
      );
      assert.equal(count, domain === 'example.invalid' ? -1 : 1);
      assert.deepEqual(await page.locator('input').evaluateAll((fields) => fields.map((f) => f.value)), [
        count === 1 ? 'Test' : '',
        'keep',
        '',
        '',
      ]);
    }
    console.log('PASS copilot field allowlist, existing values, hidden inputs and unsupported host');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
