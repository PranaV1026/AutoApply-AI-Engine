'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { migrate } = require('../../automation/scripts/migrate');
const { Client } = require('pg');
const base = 'http://localhost:3101';
const secret = () => randomBytes(32).toString('hex');
const env = {
  ...process.env,
  DEMO_MODE: 'true',
  LOCAL_MAIL: 'true',
  INTERNAL_TOKEN: secret(),
  NEXTAUTH_SECRET: secret(),
  NEXTAUTH_URL: base,
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  BIND_HOST: '127.0.0.1',
  PORT: '3100',
  GATEWAY_PORT: '8180',
  GATEWAY_URL: 'http://127.0.0.1:8180',
  ORCHESTRATOR_URL: 'http://127.0.0.1:3100',
  NODE_ENV: 'production',
  NEXT_TELEMETRY_DISABLED: '1',
};
const children = [];
function run(args, cwd = process.cwd()) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'ignore', 'inherit'] });
  children.push(child);
  return child;
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function ready(url) {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await delay(700);
  }
  throw Error('Failed to start ' + url);
}
async function database() {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  const db = new Client({ connectionString: url.href });
  await db.connect();
  try {
    const name = 'autoapply_test_ui_' + Date.now();
    await db.query('CREATE DATABASE ' + name);
    url.pathname = '/' + name;
    env.DATABASE_URL = url.href;
    await migrate(url.href);
    return name;
  } finally {
    await db.end();
  }
}
async function test() {
  fs.mkdirSync('.runtime', { recursive: true });
  const name = await database();
  console.log('Isolated database', name);
  run(['apps/orchestrator/src/server.js']);
  run(['services/api-gateway/src/index.js']);
  const worker = run(['apps/worker/src/index.js']);
  const web = run(
    [require.resolve('next/dist/bin/next'), 'start', '-p', '3101', '-H', '127.0.0.1'],
    path.resolve('apps/web'),
  );
  await Promise.all([ready(base), ready(env.GATEWAY_URL + '/ready')]);
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => {
    console.error('Browser error', e.message);
    errors.push(e.message);
  });
  p.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type()))
      console.log('Console', msg.type(), msg.text().slice(0, 220));
  });
  p.on('response', async (r) => {
    if (r.status() >= 400 && r.url().includes('/api/'))
      console.log('HTTP', r.status(), new URL(r.url()).pathname);
  });
  const btn = (name) => p.getByRole('button', { name, exact: true }).first();
  const field = (name) => p.getByLabel(name, { exact: true }).first();
  const shot = async (n) => {
    await p.waitForTimeout(550);
    await p.screenshot({ path: '.runtime/' + n + '.png' });
  };
  p.setDefaultTimeout(24000);
  const visible = (v) => p.getByText(v, { exact: false }).first().waitFor();
  async function fit() {
    const width = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(width <= 2, 'Page overflow ' + width + ' at ' + new URL(p.url()).pathname);
  }
  try {
    await p.goto(base);
    await shot('home');
    await fit();
    assert.equal((await ctx.request.get(base + '/api/portal/state')).status(), 401);
    await p.goto(base + '/beta');
    await visible('Privacy notice');
    await p.goto(base + '/register');
    const email = secret().slice(0, 12) + '@example.test',
      password = secret().slice(0, 20);
    const login = async () => {
      await field('Email address').fill(email);
      await field('Password').fill(password);
      await btn('Sign in').click();
    };
    await field('Full name').fill('Alex Morgan');
    await field('Email address').fill(email);
    await field('Password').fill(password);
    await btn('Create account').click();
    await p.getByText('Open demo verification link').click();
    await btn('Verify email').click();
    await p.getByRole('link', { name: 'Sign in', exact: true }).click();
    await login();
    await visible('Upload your résumé');
    const { compile } = require('../../packages/portal/src/documents');
    const upload = await compile(
      'Alex Morgan\nalex@example.test\nSkills\nNode.js, React, TypeScript, SQL, Git, PostgreSQL\nExperience\nCreated accessible reporting tools for local shops.\nEducation\nBTech in Computer Science',
      'Classic ATS',
    );
    await p
      .locator('input[type=file]')
      .setInputFiles({ name: 'profile.pdf', mimeType: 'application/pdf', buffer: upload });
    await visible('Extracted text');
    await btn('Continue').click();
    await visible('Review your profile');
    await field('Full name').fill('Alex Morgan');
    await field('Contact email').fill(email);
    await field('Skills, separated by commas').fill(
      'Node.js, React, TypeScript, SQL, Git, AWS, PostgreSQL',
    );
    await btn('Continue').click();
    await visible('Job preferences');
    await btn('Continue').click();
    await visible('Application preferences');
    await btn('Continue').click();
    await btn('Find my first jobs').click();
    await p.waitForURL('**/jobs');
    await visible('40 jobs');
    await shot('jobs');
    await fit();
    console.log('PASS registration, verification, login, PDF upload, profile, discovery');
    await p.goto(base + '/dashboard');
    await visible('Welcome back, Alex');
    await shot('dashboard');
    await p.locator('.job-row input').first().check();
    await btn('Prepare applications').waitFor();
    for (let i = 1; i < 5; i++) await p.locator('.job-row input').nth(i).check();
    await btn('Prepare applications').click();
    await visible('5 total');
    await p.getByText('Pending review · 5', { exact: true }).waitFor({ timeout: 70000 });
    await shot('review');
    await btn('Preview résumé').click();
    const text = field('Document text');
    await text.fill((await text.inputValue()) + '\nReviewed application');
    await btn('Save changes').click();
    await text.waitFor({ state: 'hidden' });
    await field('Select all ready applications').check();
    await btn('Approve 5 applications').click();
    await btn('Confirm simulation').click();
    await visible('Submitted · 5');
    await p.reload();
    await visible('Submitted · 5');
    const state = await (await ctx.request.get(base + '/api/portal/state')).json();
    assert.equal(state.items.filter((x) => x.receipt?.startsWith('simulated-')).length, 5);
    const doc = state.documents.find((d) => d.body.includes('Reviewed application'));
    assert.ok(doc);
    const download = await ctx.request.get(base + '/api/portal/pdf/' + doc.id);
    assert.equal((await download.body()).subarray(0, 5).toString(), '%PDF-');
    console.log('PASS five-job preparation, review, editing, confirmation, PDF and persistence');
    await p.goto(base + '/jobs');
    await btn('Import job').click();
    await field('Job title').fill('SDE - Customer Experience (L1)');
    await field('Company').fill('Zinier');
    await field('Location').fill('Bangalore');
    await field('Original listing URL (optional)').fill(
      'https://job-boards.greenhouse.io/zinier/jobs/4430603009',
    );
    await field('Job description').fill(
      'A customer experience software engineering role supporting field work technology in Bangalore.',
    );
    await btn('Add job').click();
    await p.waitForURL('**/jobs?job=*');
    await field('Filter jobs').fill('Zinier');
    await btn('Save search').click();
    await visible('Search saved');
    await btn('Analyze').click();
    await visible('Analysis complete');
    await p.goto(base + '/interviews');
    await btn('Schedule interview').click();
    await field('Company').fill('Test Studio');
    await field('Date and time (local)').fill('2031-06-05T10:00');
    await btn('Save interview').click();
    await visible('Interview saved');
    const calendar = p.waitForEvent('download');
    await btn('Download calendar file (1 hour)').click();
    const file = await calendar;
    assert.match(
      require('node:fs').readFileSync(await file.path(), 'utf8'),
      /SUMMARY:Interview with Test Studio/,
    );
    await p.goto(base + '/assistant');
    await field('Career question').fill('How do I practice interviewing?');
    await btn('Get suggestion').click();
    await visible('Suggested next step');
    await btn('Remove entry').click();
    await visible('Entry removed');
    await p.goto(base + '/outreach');
    await field('Hiring email').fill('hiring@example.org');
    await field('Public source').fill('https://example.org/jobs');
    await field('I verified this address is published for hiring').check();
    await btn('Save draft').click();
    await visible('Draft saved');
    await p.reload();
    await visible('hiring@example.org');
    p.once('dialog', (d) => d.accept());
    await btn('Block contact').click();
    await visible('Do not contact');
    console.log('PASS local career suggestion, removal, outreach draft, suppression');
    await p.goto(base + '/feedback');
    await field('Share usage analytics').check();
    await visible('Privacy preference saved');
    await btn('Rate 4 of 5').click();
    await field('Comment (optional)').fill('Please add additional filters');
    await btn('Send feedback').click();
    await visible('Feedback received');
    assert.equal(
      (await (await ctx.request.get(base + '/api/portal/state')).json()).user.analytics_consent,
      true,
    );
    await p.reload();
    await visible('Please add additional filters');
    const post = (path, data) =>
      ctx.request.post(base + '/api/portal/' + path, { headers: { Origin: base }, data });
    assert.equal(
      (
        await post('automation', {
          frequency: 'Every 6 hours',
          prepare: false,
          enabled: true,
          maximum: 2,
          analyze: false,
          source: 'Demo',
        })
      ).status(),
      403,
    );
    assert.equal((await post('triage', {})).status(), 403);
    const db = new Client({ connectionString: env.DATABASE_URL });
    await db.connect();
    try {
      assert.equal(new URL(env.DATABASE_URL).pathname, '/' + name);
      assert.equal(
        (await db.query("UPDATE portal.users SET role='admin' WHERE email=$1 AND demo", [email]))
          .rowCount,
        1,
      );
    } finally {
      await db.end();
    }
    await p.goto(base + '/admin');
    await visible('Feedback review');
    await visible('Analytics participants');
    await p.getByRole('combobox', { name: 'Review status' }).first().selectOption('Reviewing');
    await visible('Administration updated');
    await shot('admin');
    await p.goto(base + '/feedback');
    await visible('4/5 · Reviewing');
    await field('Share usage analytics').uncheck();
    await visible('Privacy preference saved');
    assert.equal(
      (await (await ctx.request.get(base + '/api/portal/state')).json()).user.analytics_consent,
      false,
    );
    console.log(
      'PASS manual public listing import, search, match, interview, consent, feedback, role denial, founder metrics and triage',
    );
    await p.goto(base + '/analytics');
    await visible('Average match');
    await fit();
    await btn('Log out').click();
    await p.waitForURL('**/login');
    await login();
    await visible('Welcome back, Alex');
    await p.goto(base + '/applications');
    await visible('Kanban');
    assert.equal(await p.locator('button.app-row').count(), 5);
    console.log('PASS logout and sign-in');
    await p.goto(base);
    await btn('Try the demo').click();
    await p.waitForURL(base + '/dashboard');
    await p.getByRole('heading', { level: 1, name: 'Welcome back, Pranav' }).waitFor();
    await shot('demo');
    await p.goto(base + '/companies');
    await field('Search companies').fill('Orbitly');
    await btn('Follow').click();
    await btn('Following').waitFor();
    await p.reload();
    await btn('Following').waitFor();
    await shot('companies');
    await p.goto(base + '/inbox');
    await btn('Preview sample messages').click();
    await btn('Track message').click();
    await visible('Tracked · 1');
    await p.reload();
    await visible('Tracked · 1');
    await shot('inbox');
    await p.goto(base + '/copilot');
    await visible('Copy details for extension');
    assert.equal((await ctx.request.get(base + '/autoapply-copilot.zip')).status(), 200);
    console.log('PASS company follows, inbox persistence and extension download');
    assert.equal((await ctx.request.get(base + '/api/portal/pdf/' + doc.id)).status(), 404);
    assert.equal((await ctx.request.get(base + '/api/portal/admin')).status(), 403);
    await p.setViewportSize({ width: 390, height: 844 });
    for (const [page, heading] of [
      ['dashboard', 'Welcome back, Pranav'],
      ['jobs', 'Filter'],
      ['companies', 'Explore employers'],
      ['feedback', 'Help improve AutoApply'],
      ['inbox', 'Tracked · 1'],
      ['copilot', 'Copy details for extension'],
      ['applications', 'Kanban'],
      ['resumes', 'Tailor a résumé'],
      ['cover-letters', 'Create a cover letter'],
      ['analytics', 'Average match'],
      ['settings', 'Review your profile'],
      ['automation', 'Run history'],
      ['interviews', 'Schedule interview'],
      ['notifications', 'Mark all read'],
      ['help', 'Start your search'],
      ['', 'Find better jobs.'],
    ]) {
      await p.goto(base + '/' + page);
      await visible(heading);
      await p.waitForTimeout(200);
      await fit();
      if (['dashboard', 'jobs', ''].includes(page)) await shot('mobile-' + (page || 'home'));
    }
    await p.goto(base + '/dashboard');
    await visible('Welcome back, Pranav');
    await btn('Open menu').click();
    await p.getByRole('link', { name: 'Saved Jobs', exact: false }).first().click();
    await visible('Filter');
    await btn('Switch theme').click();
    await shot('dark');
    assert.equal(errors.length, 0);
    await p.setViewportSize({ width: 1366, height: 880 });
    await p.goto(base + '/jobs');
    await visible('Filters');
    await btn('Filters').click();
    await field('Company').fill('missing-company-abcd');
    await btn('Show 0 results').click();
    await visible('No matches here');
    await p.goto(base + '/resumes');
    await visible('Tailor a résumé');
    await p
      .locator('input[type=file]')
      .setInputFiles({ name: 'bad.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invalid') });
    await visible('Check the file format');
    worker.kill('SIGTERM');
    await p.goto(base + '/dashboard');
    await visible('Welcome back, Pranav');
    await p.locator('.job-row input').first().check();
    await btn('Prepare applications').click();
    await visible('1 total');
    await btn('Pause').click();
    await visible('Paused');
    run(['apps/worker/src/index.js']);
    await btn('Resume').click();
    // Allow a cold Node process and TeX to start on a Windows drive mounted in WSL.
    await p.getByText('Pending review · 1').first().waitFor({ timeout: 120000 });
    await btn('Cancel pending').click();
    await btn('Confirm cancellation').click();
    await visible('Cancelled · 1');
    await p.reload();
    await visible('Cancelled · 1');
    assert.equal(errors.length, 0);
    console.log(
      'PASS isolation, admin denial, browser console, mobile navigation, invalid upload, empty search, worker restart, cancellation',
    );
  } catch (e) {
    console.error(
      'Failed on',
      new URL(p.url()).pathname,
      await p
        .locator('body')
        .innerText()
        .then((s) => s.slice(-600))
        .catch(() => ''),
    );
    await shot('failure').catch(() => {});
    throw e;
  } finally {
    await browser.close();
    worker.kill();
    web.kill();
  }
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => children.forEach((c) => c.kill()));
