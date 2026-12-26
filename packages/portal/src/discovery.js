'use strict';
const { providerFetch, boundedJson } = require('./outbound');
const { one, rows, fail, event } = require('./db');
const { fingerprint, match, extract, list } = require('./matching');
const { boards, vacancies, remotiveVacancies, arbeitnowVacancies } = require('./careers');
const { sample } = require('./demo');
const { prepare } = require('./batches');
const { normalizeJob } = require('../../../services/normalizer/src/normalizeJob');
const { randomUUID } = require('node:crypto');
function safeLink(link) {
  if (!link) return '';
  let url;
  try {
    url = new URL(link);
  } catch {
    fail('Enter a complete https link.');
  }
  if (url.protocol !== 'https:' || url.username || url.password)
    fail('Use an HTTPS listing URL without credentials.');
  return url.href;
}
async function add(c, u, input) {
  const url = safeLink(input.url);
  if (input.closes && input.closes < new Date().toISOString().slice(0, 10))
    fail('This job has already closed.', 409);
  const clean = normalizeJob({ ...input, url: url || 'https://manual.invalid' });
  const data = {
    ...input,
    url,
    company: clean.company,
    title: input.title.trim(),
    location: clean.location || '',
    description: input.description.trim(),
    skills: input.skills || extract(input.description),
  };
  const analysis = match(u.profile, u.preferences, data);
  return one(
    c,
    `INSERT INTO portal.user_jobs(owner,fingerprint,data,analysis,closes_on,last_seen) VALUES($1,$2,$3,$4,$5,now())
    ON CONFLICT (owner,fingerprint) DO NOTHING RETURNING id`,
    [u.id, fingerprint(data), data, analysis, input.closes || null],
  );
}
async function source(u, sourceName) {
  if (u.demo) return Array.from({ length: 120 }, (_, index) => sample(index));
  if (sourceName === 'Partner feed' && process.env.JOB_FEED_URL) {
    const res = await providerFetch(safeLink(process.env.JOB_FEED_URL), {
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: process.env.PROVIDER_TOKEN
        ? { Authorization: 'Bearer ' + process.env.PROVIDER_TOKEN }
        : {},
    });
    if (!res.ok) fail('Job feed is unavailable.', 503);
    const feed = await boundedJson(res);
    return feed.slice(0, 100).map((j) => ({
      company: String(j.company),
      title: String(j.title),
      url: j.url,
      description: String(j.description || ''),
      source: 'Partner feed',
      ...(Number.isFinite(j.salaryLpa) && j.salaryLpa > 0
        ? { salary: j.salaryLpa, currency: 'INR' }
        : {}),
      ...(Number.isInteger(j.noticeDays) && j.noticeDays >= 0 ? { noticeDays: j.noticeDays } : {}),
      ...(Number.isInteger(j.years) && j.years >= 0 ? { years: j.years } : {}),
      mode: ['Remote', 'Onsite', 'Hybrid'].includes(j.mode) ? j.mode : undefined,
      location: String(j.location || ''),
      providerId: j.id ? String(j.id) : undefined,
    }));
  }
  const queryHint =
    list(u.preferences?.titles)[0] || list(u.profile?.skills)[0] || '';
  if (sourceName === 'Remotive') return remotiveVacancies(queryHint);
  if (sourceName === 'Arbeitnow') return arbeitnowVacancies(queryHint);
  const board = boards().find((b) => b.name === sourceName);
  if (board) return vacancies(board);
  if (process.env.ENABLE_BROWSER_DISCOVERY !== 'true') fail('This provider is manual only.', 422);
  const linkedin = sourceName === 'LinkedIn',
    host = linkedin ? 'linkedin.com' : 'naukri.com';
  const searchUrl = process.env[linkedin ? 'LINKEDIN_SEARCH_URL' : 'NAUKRI_SEARCH_URL'];
  if (
    !['LinkedIn', 'Naukri'].includes(sourceName) ||
    !list(process.env.ENABLED_SOURCES).includes(sourceName) ||
    !new URL(safeLink(searchUrl)).hostname.endsWith('.' + host)
  )
    fail('This connector is not enabled. Import the job description instead.', 422);
  const Scraper = linkedin
    ? require('../../../services/scraper/linkedin/src/scraper').LinkedInScraper
    : require('../../../services/scraper/naukri/src/scraper').NaukriScraper;
  const scraper = new Scraper({
    searchUrl,
    headless: true,
    maxJobs: 20,
    timeoutMs: 20000,
    maxRetries: 1,
    retryDelayMs: 2000,
    delayMinMs: 800,
    delayMaxMs: 1800,
  });
  await scraper.init();
  try {
    return (await scraper.scrapeJobs()).map((j) => ({
      ...j,
      url: j.url || j.applyLink,
      source: sourceName,
    }));
  } finally {
    await scraper.close();
  }
}
async function discover(c, u, sourceName) {
  const all = !u.demo && sourceName === 'All employer boards';
  const sources = all ? boards().map((b) => b.name) : [sourceName];
  const results = await Promise.allSettled(sources.map((name) => source(u, name)));
  const jobs = [];
  for (const [index, result] of results.entries()) {
    const name = sources[index];
    if (result.status === 'rejected') {
      if (!all || results.every((x) => x.status === 'rejected')) throw result.reason;
      await event(c, u.id, 'Discovery warning', name + ' could not be checked.');
      continue;
    }
    const listings = result.value;
    jobs.push(...listings);
    if (u.demo || !boards().some((b) => b.name === name)) continue;
    const ids = listings.map((j) => j.boardId);
    const prior = await rows(
      c,
      `UPDATE portal.user_jobs SET stale=NOT ((data->>'boardId')=ANY($3::text[])),
      last_seen=CASE WHEN (data->>'boardId')=ANY($3::text[]) THEN now() ELSE last_seen END
      WHERE owner=$1 AND data->>'source'=$2 AND data ? 'boardId' RETURNING data->>'boardId' AS id`,
      [u.id, name, ids],
    );
    const known = new Set(prior.map((r) => r.id));
    for (const j of listings) if (known.has(j.boardId)) j.seen = true;
  }
  let added = 0;
  const scores = new Map(
    jobs
      .filter((j) => !j.seen && j.title && j.description)
      .map((j) => [j, match(u.profile, u.preferences, j).score || 0]),
  );
  jobs.sort((a, b) => (scores.get(b) || 0) - (scores.get(a) || 0));
  for (const j of jobs) {
    if (j.seen || !j.title || !j.company || !j.description || j.description.length > 24000) continue;
    const prefs = u.preferences;
    if (list(prefs.blocked).some((k) => k.toLowerCase() === j.company.toLowerCase())) continue;
    const copy = [j.title, j.description].join(' ').toLowerCase();
    if (
      list(prefs.exclude).some((k) => copy.includes(k.toLowerCase())) ||
      list(prefs.include).some((k) => !copy.includes(k.toLowerCase()))
    )
      continue;
    const created = await add(c, u, j);
    if (created) {
      added++;
      if (j.boardId)
        await c.query('UPDATE portal.user_jobs SET last_seen=now() WHERE id=$1 AND owner=$2', [
          created.id,
          u.id,
        ]);
      if (
        await one(c, 'SELECT company FROM portal.follows WHERE owner=$1 AND company=$2', [
          u.id,
          j.company,
        ])
      )
        await event(c, u.id, 'New vacancy', j.company + ' · ' + j.title);
    }
    if (added >= Math.min(30, Number(u.automation.maximum) || 10)) break;
  }
  await event(c, u.id, 'Discovery', added + ' new jobs discovered');
  return { added };
}
async function scheduled(c, u) {
  const a = u.automation;
  const rights = require('./billing').entitlements(u.plan);
  if (a.frequency === 'Every 6 hours' && !rights.frequent)
    fail('Choose a daily or weekly schedule.', 403);
  await discover(c, u, a.source);
  const jobs = await rows(
    c,
    `SELECT * FROM portal.user_jobs j WHERE owner=$1 AND NOT ignored AND NOT stale AND (closes_on IS NULL OR closes_on>=CURRENT_DATE) AND NOT EXISTS
    (SELECT 1 FROM portal.items i WHERE i.job=j.id AND i.status<>'Cancelled') ORDER BY (analysis->>'score')::numeric DESC NULLS LAST,created_at DESC LIMIT 10`,
    [u.id],
  );
  const eligible = [];
  for (const job of jobs) {
    const m = a.analyze ? await require('./matching').analyze(c, u, job) : job.analysis;
    if (m?.score >= (+u.preferences.threshold || 75)) eligible.push(job.id);
  }
  if (a.prepare && eligible.length)
    await prepare(c, u, {
      jobs: eligible.slice(0, Math.min(rights.draftsPerRun, Number(a.maximum) || 10)),
      key: randomUUID(),
    });
}
module.exports = { add, discover, scheduled, safeLink };
