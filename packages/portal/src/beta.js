'use strict';
const { z } = require('zod');
const { one, rows, fail, event } = require('./db');
const categories = z.enum([
  'Suggestion',
  'Bug',
  'Satisfaction',
  'Job recommendations',
  'Résumé quality',
  'Application workflow',
  'Support',
]);
const priorities = z.enum(['New', 'Under review', 'Reviewing', 'Planned', 'In progress', 'Resolved', 'Closed']);
const severities = z.enum(['Low', 'Medium', 'High', 'Critical']);
const APP_VERSION = process.env.APP_VERSION || '1.0.0-beta.1';
const { randomBytes } = require('node:crypto');
function connectors(demo) {
  const { boards } = require('./careers');
  const env = process.env;
  const boardTypes = boards().map((x) => x.provider);
  return [
    ['Manual import', 'Paste a job description and optional HTTPS link', true],
    ['Remotive', 'Live public remote-jobs API with direct apply links', true],
    ['Arbeitnow', 'Live public tech-jobs API with direct apply links', true],
    ['Greenhouse', 'Read authorized employer boards', boardTypes.includes('Greenhouse')],
    ['Lever', 'Read authorized employer boards', boardTypes.includes('Lever')],
    ['Partner feed', 'Fetch listings from an approved HTTPS provider', !!env.JOB_FEED_URL],
    [
      'Partner submission',
      'Send only explicitly approved versions',
      !!(env.SUBMISSION_URL && env.PROVIDER_TOKEN && env.ALLOW_PARTNER_SEND === 'true'),
    ],
    ['Gmail', 'Read selected hiring message headers with consent', !!env.GMAIL_CLIENT_ID],
    ['LinkedIn / Naukri / Glassdoor', 'Smart personalized search links, profile URL & Copilot extension (no passwords stored)', false],
    [
      'Indeed / Wellfound / Instahyre / Cutshort / Hirist',
      'Smart personalized search links & 1-click manual import',
      false,
    ],
    ['Payments', 'Disabled during beta', false],
  ].map(([name, action, enabled]) => ({
    name,
    action,
    status:
      name === 'Manual import'
        ? 'Available'
        : demo
          ? 'Off in demo'
          : enabled
            ? 'Configured'
            : 'Search & Import',
  }));
}
async function member(c, u) {
  const args = [u.id];
  return {
    connectors: connectors(u.demo),
    feedback: await rows(
      c,
      'SELECT id,category,rating,comment,minutes,status,severity,route,created_at FROM portal.feedback WHERE owner=$1 ORDER BY created_at DESC',
      args,
    ),
    version: APP_VERSION,
    searches: await rows(
      c,
      'SELECT id,query,filters FROM portal.bookmarks WHERE owner=$1 ORDER BY query',
      args,
    ),
    contacts: await rows(
      c,
      'SELECT id,email,company,source,suppressed FROM portal.contacts WHERE owner=$1',
      args,
    ),
    outreach: await rows(
      c,
      'SELECT id,job,contact,body,kind,document,due_at FROM portal.outreach WHERE owner=$1 ORDER BY created_at DESC',
      args,
    ),
    assistance: await rows(
      c,
      'SELECT id,topic,question,answer,created_at FROM portal.assistance WHERE owner=$1 ORDER BY created_at DESC LIMIT 20',
      args,
    ),
    paused: (await one(c, 'SELECT paused FROM portal.operations WHERE demo=$1', [u.demo])).paused,
    localDrafts: u.demo || process.env.LOCAL_DRAFTS === 'true',
  };
}
async function registerDay(c, id) {
  await c.query(
    `INSERT INTO portal.activity_days(owner) SELECT id FROM portal.users
  WHERE id=$1 AND analytics_consent AND NOT disabled ON CONFLICT DO NOTHING`,
    [id],
  );
}
async function update(c, u, route, b) {
  if (route === 'consent') {
    const yes = z.boolean().parse(b.analytics);
    await c.query('UPDATE portal.users SET analytics_consent=$2 WHERE id=$1', [u.id, yes]);
    if (!yes) await c.query('DELETE FROM portal.activity_days WHERE owner=$1', [u.id]);
    else await registerDay(c, u.id);
    await event(c, u.id, 'Privacy', yes ? 'Optional analytics enabled' : 'Optional analytics withdrawn');
    return;
  }
  if (route === 'activity') return registerDay(c, u.id);
  if (route === 'search') {
    if (b.remove)
      return void (await c.query('DELETE FROM portal.bookmarks WHERE id=$1 AND owner=$2', [
        z.uuid().parse(b.remove),
        u.id,
      ]));
    const query = z.string().trim().max(150).parse(b.query);
    const filters = z.record(z.string().regex(/^[a-z]+$/), z.string().max(120)).parse(b.filters);
    if (!query && !Object.values(filters).some(Boolean)) fail('Enter a search or filter first.');
    if (Object.keys(filters).length > 15) fail('Too many filters.');
    if ((await one(c, 'SELECT count(*)::int AS n FROM portal.bookmarks WHERE owner=$1', [u.id])).n >= 30)
      fail('Remove a saved search first.');
    await c.query(
      'INSERT INTO portal.bookmarks(owner,query,filters) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      [u.id, query, filters],
    );
    return;
  }
  if (route === 'track') {
    if (!u.analytics_consent) return { recorded: false };
    const name = z.string().regex(/^[a-z0-9_]{2,64}$/).parse(b.name);
    const routePath = z.string().max(120).optional().parse(b.route);
    await c.query(
      `INSERT INTO portal.analytics_events(owner,name,route) VALUES($1,$2,$3)`,
      [u.id, name, routePath || ''],
    );
    return { recorded: true };
  }
  if (route === 'feedback') {
    const { key, category, rating, comment, minutes, severity, pageRoute, contactOk } = z
      .object({
        key: z.uuid(),
        category: categories,
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().max(1500),
        minutes: z.number().int().min(0).max(1440).nullable(),
        severity: severities.optional(),
        pageRoute: z.string().max(120).optional(),
        contactOk: z.boolean().optional(),
      })
      .parse(b);
    if (/https?:\/\/|[\w.-]+@[\w.-]+\.|(?:password|access_token|api_key)\s*[:=]/i.test(comment))
      fail('Remove links, email addresses or credentials from your feedback.');
    await c.query(
      `INSERT INTO portal.feedback(owner,request_key,category,rating,comment,minutes,severity,route,app_version,contact_ok)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING`,
      [u.id, key, category, rating, comment, minutes, severity || 'Medium', pageRoute || '', APP_VERSION, !!contactOk],
    );
    return;
  }
  if (u.role !== 'admin') fail('Administrator access required.', 403);
  if (route === 'invite-create') {
    const data = z
      .object({
        cohort: z.enum(['Cohort 1', 'Cohort 2', 'Cohort 3']).default('Cohort 2'),
        maxUses: z.coerce.number().int().min(1).max(200).default(1),
        daysValid: z.coerce.number().int().min(1).max(365).default(30),
        note: z.string().trim().max(240).optional(),
      })
      .parse(b);
    const code = 'BETA-' + randomBytes(2).toString('hex').toUpperCase() + '-' + randomBytes(2).toString('hex').toUpperCase();
    return one(
      c,
      `INSERT INTO portal.beta_invites(code,cohort,max_uses,expires_at,note,created_by)
       VALUES($1,$2,$3,now()+$4*interval '1 day',$5,$6)
       RETURNING id,code,cohort,max_uses,uses,expires_at,revoked,note,created_at`,
      [code, data.cohort, data.maxUses, data.daysValid, data.note || '', u.id],
    );
  }
  if (route === 'invite-revoke') {
    const target = z.uuid().parse(b.id);
    await c.query('UPDATE portal.beta_invites SET revoked=true WHERE id=$1', [target]);
    return;
  }
  if (route === 'waitlist-status') {
    const target = z.uuid().parse(b.id);
    const st = z.enum(['Pending', 'Invited', 'Joined']).parse(b.status);
    await c.query('UPDATE portal.beta_waitlist SET status=$2 WHERE id=$1', [target, st]);
    return;
  }
  if (route === 'pause') {
    const paused = z.boolean().parse(b.paused);
    await c.query('UPDATE portal.operations SET paused=$1 WHERE demo=$2', [paused, u.demo]);
    await event(c, u.id, 'Administration', paused ? 'Global pause enabled' : 'Global pause lifted');
    return;
  }
  const status = priorities.parse(b.status),
    category = categories.parse(b.category);
  const changed = await one(
    c,
    `UPDATE portal.feedback f SET status=$1,category=$2 FROM portal.users u
 WHERE f.id=$3 AND f.owner=u.id AND u.demo=$4 RETURNING f.id,f.owner`,
    [status, category, z.uuid().parse(b.id), u.demo],
  );
  if (!changed) fail('Feedback unavailable.', 404);
  await event(c, u.id, 'Administration', 'Feedback reviewed', null, {
    id: changed.id,
    status,
    category,
  });
  await event(c, changed.owner, 'Feedback', 'Feedback status updated to ' + status);
}
async function overview(c, u) {
  if (u.role !== 'admin') fail('Administrator access required.', 403);
  const args = [u.demo];
  const metrics = await one(
    c,
    `WITH cohort AS (
 SELECT id,step,created_at FROM portal.users WHERE demo=$1 AND analytics_consent AND email NOT LIKE '%@guest.invalid'
 ), days AS (SELECT d.* FROM portal.activity_days d JOIN cohort c ON d.owner=c.id),
 jobs AS (SELECT j.* FROM portal.user_jobs j JOIN cohort c ON j.owner=c.id),
 items AS (SELECT i.* FROM portal.items i JOIN cohort c ON i.owner=c.id),
 sent AS (SELECT * FROM items WHERE submitted_at IS NOT NULL OR manual_at IS NOT NULL),
 feedback AS (SELECT f.* FROM portal.feedback f JOIN cohort c ON c.id=f.owner)
 SELECT (SELECT count(*) FROM portal.users WHERE demo=$1 AND email NOT LIKE '%@guest.invalid') AS "Registered accounts",
 (SELECT count(*) FROM cohort) AS "Analytics participants",
 (SELECT count(*) FROM cohort WHERE step=6) AS "Onboarded",
 (SELECT count(DISTINCT owner) FROM days WHERE day>=CURRENT_DATE-6) AS "Active in 7 days",
 (SELECT count(DISTINCT d.owner) FROM days d JOIN days prev ON prev.owner=d.owner WHERE d.day>=CURRENT_DATE-6 AND prev.day BETWEEN CURRENT_DATE-13 AND CURRENT_DATE-7) AS "Active both weeks",
 (SELECT count(*) FROM jobs) AS "Listings",
 (SELECT count(*) FROM jobs WHERE (analysis->>'score')::numeric>=75) AS "Matches ≥75%",
 (SELECT count(*) FROM items WHERE resume IS NOT NULL) AS "Prepared",
 (SELECT count(*) FROM sent WHERE receipt IS NOT NULL AND method='Partner API' AND NOT $1) AS "Provider confirmed",
 (SELECT count(*) FROM sent WHERE manual_at IS NOT NULL) AS "User confirmed",
 (SELECT count(*) FROM items WHERE status='Submission Unverified') AS "Unverified",
 (SELECT count(*) FROM items WHERE status='Failed') AS "Failed tasks",
 (SELECT count(*) FROM portal.events e JOIN cohort c ON e.owner=c.id WHERE kind='Automation failed') AS "Schedule failures",
 (SELECT count(*) FROM portal.interviews i JOIN cohort c ON c.id=i.owner) AS "Interviews recorded",
 (SELECT round(100.0*count(*) FILTER(WHERE status IN ('Interview','Offer'))/nullif(count(*),0),1) FROM sent) AS "Interview or offer %",
 (SELECT round(100.0*count(*) FILTER(WHERE EXISTS(SELECT 1 FROM portal.mail m WHERE m.item=sent.id AND m.kind IN ('Recruiter message','Interview','Offer','Assessment')))/nullif(count(*),0),1) FROM sent) AS "Linked replies %",
 (SELECT round(avg(rating),1) FROM feedback WHERE category='Satisfaction') AS "Satisfaction / 5",
 (SELECT round(avg(minutes),1) FROM feedback) AS "Reported minutes saved"`,
    args,
  );
  const feedback = await rows(
    c,
    `SELECT f.id,f.category,f.rating,f.comment,f.status,f.severity,f.route,f.created_at
 FROM portal.feedback f JOIN portal.users u ON u.id=f.owner WHERE u.demo=$1 ORDER BY (f.status IN ('Resolved','Closed')),f.created_at DESC LIMIT 100`,
    args,
  );
  const ai = await one(
    c,
    `WITH cohort AS (SELECT id FROM portal.users WHERE demo=$1 AND analytics_consent AND email NOT LIKE '%@guest.invalid'),
 calls AS (SELECT a.* FROM portal.ai_calls a JOIN cohort c ON c.id=a.owner WHERE a.day>=CURRENT_DATE-6)
 SELECT sum(input_tokens+output_tokens) AS "AI tokens · 7 days",
 CASE WHEN bool_and(cost_usd IS NOT NULL) THEN round(sum(cost_usd),5) END AS "AI cost USD · 7 days",
 CASE WHEN bool_and(cost_usd IS NOT NULL) THEN round(sum(cost_usd)/NULLIF((SELECT count(DISTINCT d.owner) FROM portal.activity_days d JOIN cohort c ON c.id=d.owner WHERE d.day>=CURRENT_DATE-6),0),5) END AS "AI USD per active user",
 CASE WHEN bool_and(cost_usd IS NOT NULL) THEN round(sum(cost_usd)/NULLIF((SELECT count(*) FROM portal.items i JOIN cohort c ON c.id=i.owner WHERE i.resume IS NOT NULL AND i.created_at::date>=CURRENT_DATE-6),0),5) END AS "AI USD per prepared application" FROM calls`,
    args,
  );
  const invites = await rows(
    c,
    'SELECT id,code,cohort,max_uses,uses,expires_at,revoked,note,created_at FROM portal.beta_invites ORDER BY created_at DESC LIMIT 100',
  );
  const waitlist = await rows(
    c,
    'SELECT id,name,role_target,experience_years,status,created_at FROM portal.beta_waitlist ORDER BY created_at DESC LIMIT 100',
  );
  const cohorts = await rows(
    c,
    `SELECT COALESCE(cohort,'Direct') AS cohort, count(*)::int AS count
     FROM portal.users WHERE demo=$1 AND email NOT LIKE '%@guest.invalid' GROUP BY 1 ORDER BY 1`,
    args,
  );
  const eventCounts = await rows(
    c,
    `SELECT name, count(*)::int AS count FROM portal.analytics_events
     WHERE created_at >= now() - interval '30 days' GROUP BY name ORDER BY count DESC LIMIT 30`,
  );
  return { metrics: { ...metrics, ...ai }, feedback, invites, waitlist, cohorts, eventCounts, version: APP_VERSION };
}
module.exports = { update, member, overview, connectors };
