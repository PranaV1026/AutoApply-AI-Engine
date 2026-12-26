'use strict';
const {providerFetch,boundedJson}=require('./outbound');
const { z } = require('zod');
const { fail, one, event } = require('./db');
const board = z.object({
  company: z.string().trim().min(1).max(120),
  type: z.string().max(60).optional(),
  provider: z.enum(['Greenhouse', 'Lever']),
  slug: z.string().regex(/^[\w-]{1,80}$/),
});
function boards() {
  try {
    return z
      .array(board)
      .max(10)
      .parse(JSON.parse(process.env.CAREER_BOARDS || '[]'))
      .map((b) => ({
        ...b,
        name: b.provider + ' · ' + b.company,
        link:
          b.provider === 'Lever'
            ? 'https://jobs.lever.co/' + b.slug
            : 'https://job-boards.greenhouse.io/' + b.slug,
      }));
  } catch {
    return [];
  }
}
function plain(text) {
  return String(text || '')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24000);
}
async function vacancies(b) {
  const lever = b.provider === 'Lever';
  const url = lever
    ? 'https://api.lever.co/v0/postings/' + b.slug + '?mode=json'
    : 'https://boards-api.greenhouse.io/v1/boards/' + b.slug + '/jobs?content=true';
  const res = await providerFetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!res.ok) fail('The company board is unavailable. Try again later.', 503);
  const json = await boundedJson(res);
  const records = lever ? json : json.jobs;
  if (!Array.isArray(records)) fail('Unexpected company feed format.', 503);
  return records.map((j) => ({
    title: plain(lever ? j.text : j.title),
    company: b.company,
    source: b.name,
    boardId: String(j.id),
    url: lever ? j.hostedUrl : j.absolute_url,
    location: plain(lever ? j.categories?.location : j.location?.name),
    type: lever ? j.categories?.commitment : undefined,
    description: plain(lever ? j.descriptionPlain : j.content),
  }));
}
function classify(subject) {
  if (/unfortunately|not selected|rejection|not moving forward|unsuccessful/i.test(subject))
    return 'Rejection';
  if (/offer letter|job offer|employment offer/i.test(subject)) return 'Offer';
  if (/assessment|coding test|challenge/i.test(subject)) return 'Assessment';
  if (/interview|screening call/i.test(subject)) return 'Interview';
  if (/received|thank you for applying|confirmation/i.test(subject)) return 'Confirmation';
  return 'Recruiter message';
}
async function mailbox(c, u, b) {
  const item = b.item ? z.uuid().parse(b.item) : null;
  if (item && !(await one(c, 'SELECT id FROM portal.items WHERE id=$1 AND owner=$2', [item, u.id])))
    fail('Application unavailable.', 404);
  if (b.id) {
    const id = z.uuid().parse(b.id);
    const due = b.followUp ? z.iso.datetime().parse(b.followUp) : null;
    const result = await one(
      c,
      b.remove
        ? 'DELETE FROM portal.mail WHERE owner=$1 AND id=$2 RETURNING id'
        : 'UPDATE portal.mail SET item=$3, follow_up=$4, reminded=false WHERE owner=$1 AND id=$2 RETURNING id',
      b.remove ? [u.id, id] : [u.id, id, item, due],
    );
    if (!result) fail('Message unavailable.', 404);
    return result;
  }
  const data = z
    .object({
      key: z.string().min(1).max(180),
      subject: z.string().trim().min(1).max(400),
      sender: z.string().trim().min(1).max(250),
      received: z.iso.datetime(),
    })
    .parse(b);
  const kind = classify(data.subject);
  const result = await one(
    c,
    `INSERT INTO portal.mail(owner,external_id,sender,subject,received,kind,item)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,
    [u.id, data.key, data.sender, data.subject, data.received, kind, item],
  );
  if (!result) fail('Message already tracked.', 409);
  await event(c, u.id, 'Inbox', kind + ' added to your inbox', item);
  return result;
}
async function remotiveVacancies(query = '') {
  const q = encodeURIComponent(String(query || '').trim().slice(0, 80));
  const url = 'https://remotive.com/api/remote-jobs' + (q ? '?search=' + q : '');
  const res = await providerFetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!res.ok) fail('Remotive feed is unavailable. Try again later.', 503);
  const json = await boundedJson(res);
  const records = json?.jobs;
  if (!Array.isArray(records)) fail('Unexpected Remotive feed format.', 503);
  return records.slice(0, 40).map((j) => ({
    title: plain(j.title),
    company: plain(j.company_name),
    source: 'Remotive',
    boardId: 'remotive-' + String(j.id),
    url: j.url,
    location: plain(j.candidate_required_location || 'Remote'),
    mode: 'Remote',
    type: plain(j.job_type || 'Full-time'),
    description: plain(j.description),
  }));
}
async function arbeitnowVacancies(query = '') {
  const url = 'https://www.arbeitnow.com/api/job-board-api';
  const res = await providerFetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!res.ok) fail('Arbeitnow feed is unavailable. Try again later.', 503);
  const json = await boundedJson(res);
  const records = json?.data;
  if (!Array.isArray(records)) fail('Unexpected Arbeitnow feed format.', 503);
  const needle = String(query || '').trim().toLowerCase();
  const filtered = needle
    ? records.filter((j) =>
        [j.title, j.company_name, j.location, (j.tags || []).join(' ')].join(' ').toLowerCase().includes(needle),
      )
    : records;
  return (filtered.length ? filtered : records).slice(0, 40).map((j) => ({
    title: plain(j.title),
    company: plain(j.company_name),
    source: 'Arbeitnow',
    boardId: 'arbeitnow-' + String(j.slug || j.url),
    url: j.url,
    location: plain(j.location || (j.remote ? 'Remote' : '')),
    mode: j.remote ? 'Remote' : undefined,
    type: Array.isArray(j.job_types) && j.job_types[0] ? plain(j.job_types[0]) : undefined,
    description: plain(j.description),
  }));
}
module.exports = { boards, vacancies, remotiveVacancies, arbeitnowVacancies, mailbox, classify };
