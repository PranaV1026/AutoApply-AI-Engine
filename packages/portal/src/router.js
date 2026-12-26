'use strict';
const express = require('express');
const { boards, mailbox } = require('./careers');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { z } = require('zod');
const { rateLimit } = require('express-rate-limit');
const { demo } = require('./env');
const { pool, one, rows, tx, fail, event, plans, charge, limit } = require('./db');
const { userFor, digest, account } = require('./auth');
const { prepare, control, ids } = require('./batches');
const { list, analyze, match } = require('./matching');
const { add, discover, safeLink } = require('./discovery');
const { compile, saveDoc, resume, drafts, templates } = require('./documents');
const beta = require('./beta');
const router = express.Router();
const text = z.string().trim().min(1).max(160);
const fields = z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,30}$/), z.string().max(5000));
const uuid = z.uuid();
const allowed = [
  'Saved',
  'Needs User Action',
  'Under Review',
  'Assessment',
  'Response received',
  'Interview completed',
  'Interview',
  'Offer',
  'Rejected',
  'Withdrawn',
  'Submitted manually',
];
const api = (handler) => async (req, res, next) => {
  try {
    const result = await handler(req, res);
    if (!res.headersSent) res.json(result ?? { ok: true });
  } catch (e) {
    next(e);
  }
};
async function featureFlags(db = pool) {
  const r = await rows(db, 'SELECT key, enabled FROM portal.feature_flags');
  return Object.fromEntries(r.map((x) => [x.key, !!x.enabled]));
}
async function state(id) {
  const user = await one(
    pool,
    `SELECT id,email,profile,preferences,step,plan,role,demo,disabled,automation,next_run,last_run,
    google_id IS NOT NULL AS google,profile_version,analytics_consent,confirmed_profile FROM portal.users WHERE id=$1`,
    [id],
  );
  const entries = await Promise.all(
    [
      'SELECT id,data,saved,ignored,analysis,version,created_at,(stale OR COALESCE(closes_on<CURRENT_DATE,false)) AS stale,last_seen FROM portal.user_jobs WHERE owner=$1 ORDER BY created_at DESC',
      'SELECT id,title,body,kind,template,job,updated_at,created_at,jsonb_array_length(versions) AS revisions FROM portal.documents WHERE owner=$1 ORDER BY updated_at DESC',
      'SELECT id,batch,job,resume,letter,status,notes,answers,method,archived,receipt,submitted_at,manual_at,created_at,updated_at,error,stage,lease IS NOT NULL AS active FROM portal.items WHERE owner=$1 ORDER BY updated_at DESC',
      'SELECT id,paused,created_at FROM portal.batches WHERE owner=$1 ORDER BY created_at DESC',
      'SELECT id,job,data,starts_at FROM portal.interviews WHERE owner=$1 ORDER BY starts_at',
      'SELECT id,kind,message,item,seen,created_at FROM portal.events WHERE owner=$1 ORDER BY id DESC LIMIT 300',
      'SELECT kind,amount FROM portal.usage WHERE owner=$1 AND day=CURRENT_DATE',
    ].map((sql) => rows(pool, sql, [id])),
  );
  const [jobs, documents, items, batches, interviews, events, usage] = entries;
  const health = await one(
    pool,
    `SELECT EXISTS(SELECT 1 FROM portal.workers WHERE beat>now()-interval '45 seconds') AS online`,
  );
  return {
    ...(await beta.member(pool, user)),
    flags: await featureFlags(pool),
    user,
    jobs,
    documents,
    items,
    batches,
    interviews,
    events,
    usage,
    limit: limit(user.plan),
    entitlements: require('./billing').entitlements(user.plan),
    online: health.online,
    follows: (await rows(pool, 'SELECT company FROM portal.follows WHERE owner=$1', [id])).map(
      (x) => x.company,
    ),
    boards: demo ? [] : boards(),
    gmailClient: demo ? '' : process.env.GMAIL_CLIENT_ID || '',
    mail: await rows(
      pool,
      'SELECT id, external_id AS key,subject,sender,received,kind,item,follow_up FROM portal.mail WHERE owner=$1 ORDER BY received DESC',
      [id],
    ),
    sources: demo
      ? ['Demo']
      : [
          'Remotive',
          'Arbeitnow',
          ...(process.env.JOB_FEED_URL ? ['Partner feed'] : []),
          ...(process.env.ENABLE_BROWSER_DISCOVERY === 'true' ? list(process.env.ENABLED_SOURCES) : []),
          ...(boards().length > 1 ? ['All employer boards'] : []),
          ...boards().map((b) => b.name),
        ],
  };
}
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.get('/account/config', (req, res) => {
  res.json({
    demo,
    inviteOnly: process.env.INVITE_ONLY_BETA === 'true' && !demo,
    version: process.env.APP_VERSION || '1.0.0-beta.1',
  });
});
router.post(
  '/account/:action',
  rateLimit({ windowMs: 60000, limit: 36, standardHeaders: true, legacyHeaders: false }),
  api((req) => account(req.params.action, req.body)),
);
router.use(
  api(async (req, res) => {
    const raw = req.get('x-portal-session');
    const route = req.path.slice(1);
    const allowDisabled =
      (req.method === 'GET' && route === 'state') ||
      (req.method === 'POST' && route === 'logout');
    const u = await userFor(raw, 'session', pool, allowDisabled);
    const id = u.id;
    const b = req.body || {};
    if (req.method === 'GET') {
      if (route === 'state') return state(id);
      if (route === 'export') {
        const data = await state(id);
        data.assistance = await rows(pool, 'SELECT id,topic,question,answer,created_at FROM portal.assistance WHERE owner=$1 ORDER BY created_at DESC', [id]);
        data.history = await rows(pool, 'SELECT id,versions FROM portal.documents WHERE owner=$1', [id]);
        data.events = await rows(pool, 'SELECT * FROM portal.events WHERE owner=$1', [id]);
        return res.attachment('autoapply.json').json(data);
      }
      if (route === 'admin') {
        if (u.role !== 'admin') fail('Administrator access required.', 403);
        return {
          ...(await beta.overview(pool, u)),
          flags: await featureFlags(pool),
          users: await rows(
            pool,
            `SELECT u.id,u.email,u.profile->>'name' AS name,u.cohort,u.plan,u.disabled,u.role,u.created_at,
          (u.email LIKE '%@guest.invalid') AS guest,
          (SELECT count(*) FROM portal.items WHERE owner=u.id) AS total,
          EXISTS(SELECT 1 FROM portal.sessions WHERE owner=u.id AND expires>now() AND kind='session') AS active
          FROM portal.users u WHERE demo=$1 ORDER BY active DESC, created_at DESC LIMIT 200`,
            [demo],
          ),
          queue: await rows(
            pool,
            `SELECT status,count(*) FROM portal.items JOIN portal.users u ON u.id=owner WHERE u.demo=$1 GROUP BY status`,
            [demo],
          ),
          usage: await rows(
            pool,
            `SELECT kind,sum(amount) AS amount FROM portal.usage JOIN portal.users u ON u.id=owner WHERE u.demo=$1 GROUP BY kind`,
            [demo],
          ),
          audit: await rows(
            pool,
            `SELECT kind,e.created_at FROM portal.events e JOIN portal.users u ON u.id=owner WHERE u.demo=$1 ORDER BY e.id DESC LIMIT 40`,
            [demo],
          ),
          ai: demo
            ? 'Simulated'
            : process.env.OPENAI_API_KEY && !/your[_-]/i.test(process.env.OPENAI_API_KEY)
              ? 'Configured'
              : 'Missing key',
        };
      }
      if (route.startsWith('pdf/') || route.startsWith('versions/')) {
        const doc = await one(pool, 'SELECT * FROM portal.documents WHERE owner=$1 AND id=$2', [
          id,
          uuid.parse(route.split('/')[1]),
        ]);
        if (!doc) fail('Document not found.', 404);
        if (route.startsWith('versions/')) return doc.versions;
        const bytes = doc.pdf || (await compile(doc.body, doc.template));
        if (!doc.pdf)
          await pool.query(
            'UPDATE portal.documents SET pdf=$1 WHERE owner=$2 AND id=$3 AND body=$4 AND template=$5',
            [bytes, id, doc.id, doc.body, doc.template],
          );
        return res
          .attachment(doc.kind + '.pdf')
          .type('application/pdf')
          .send(bytes);
      }
      fail('Unknown page.', 404);
    }
    if (req.method !== 'POST') fail('Method unavailable.', 405);
    if (route === 'parse') {
      if (!/\.pdf$|\.docx$/i.test(b.name) || typeof b.bytes !== 'string' || b.bytes.length > 7000000)
        fail('Upload a PDF or DOCX under 5 MB.');
      const data = Buffer.from(b.bytes, 'base64');
      if (
        data.length > 5242880 ||
        /\.pdf$/i.test(b.name) !== data.subarray(0, 5).equals(Buffer.from('%PDF-'))
      )
        fail('Check the file format and size.');
      return new Promise((resolve, reject) => {
        const proc = execFile(
          process.execPath,
          ['--max-old-space-size=192', path.join(__dirname, 'parse.js')],
          {
            env: {
              PATH: process.env.PATH,
              ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
              ...(process.env.TEMP ? { TEMP: process.env.TEMP } : {}),
              ...(process.env.TMP ? { TMP: process.env.TMP } : {}),
            },
            timeout: 30000,
            maxBuffer: 512000,
          },
          (err, out, stderr) => {
            try {
              if (err) {
                if (stderr) console.error('Resume parser failed:', stderr.slice(0, 300));
                throw err;
              }
              resolve(JSON.parse(out));
            } catch {
              reject(
                Object.assign(Error('Could not read text. Try a text-based PDF or DOCX.'), {
                  public: true,
                  status: 422,
                }),
              );
            }
          },
        );
        proc.stdin.on('error', () => {});
        proc.stdin.end(data);
      });
    }
    if (route === 'logout') {
      await pool.query('DELETE FROM portal.sessions WHERE digest=$1', [digest(raw)]);
      return;
    }
    return tx(async (c) => {
      const current = await one(
        c,
        'SELECT * FROM portal.users WHERE id=$1 AND NOT disabled FOR UPDATE',
        [id],
      );
      if (!current) fail('Account unavailable.', 401);
      const jobFor = async (key) => {
        const j = await one(c, 'SELECT * FROM portal.user_jobs WHERE owner=$1 AND id=$2', [
          id,
          uuid.parse(key),
        ]);
        if (!j) fail('Job not found.', 404);
        return j;
      };
      switch (route) {
        case 'feature-flag': {
          if (current.role !== 'admin') fail('Administrator access required.', 403);
          const key = z.string().regex(/^[a-z-]+$/).max(40).parse(b.key);
          const enabled = z.boolean().parse(b.enabled);
          await c.query(
            `INSERT INTO portal.feature_flags(key, enabled, updated_at) VALUES($1, $2, now())
             ON CONFLICT(key) DO UPDATE SET enabled=EXCLUDED.enabled, updated_at=now()`,
            [key, enabled],
          );
          await event(c, id, 'Administration', `Feature ${key} ${enabled ? 'enabled' : 'disabled'}`);
          return { key, enabled };
        }
        case 'activity':
        case 'consent':
        case 'feedback':
        case 'triage':
        case 'pause':
        case 'search':
        case 'track':
        case 'invite-create':
        case 'invite-revoke':
        case 'waitlist-status':
          return beta.update(c, current, route, b);
        case 'assistant':
          return require('./assistant').assist(c, current, b);
        case 'outreach':
          return require('./assistant').outreach(c, current, b);
        case 'mail':
          return mailbox(c, current, b);
        case 'follow': {
          const company = text.parse(b.company);
          await c.query(
            z.boolean().parse(b.follow)
              ? 'INSERT INTO portal.follows(owner,company) VALUES($1,$2) ON CONFLICT DO NOTHING'
              : 'DELETE FROM portal.follows WHERE owner=$1 AND company=$2',
            [id, company],
          );
          return;
        }
        case 'profile': {
          const p = fields.parse(b.profile),
            pref = fields.parse(b.preferences);
          if (b.step === 6 && b.reviewed !== true) fail('Please confirm your profile before saving.');
          if (b.step === 6 && (!p.name || !p.skills || !z.email().safeParse(p.email).success))
            fail('Provide a name, email and skills.');
          if (pref.daily) z.coerce.number().int().min(1).max(150).parse(pref.daily);
          if (pref.threshold) z.coerce.number().min(0).max(100).parse(pref.threshold);
          await c.query(
            'UPDATE portal.users SET profile=$1,preferences=$2,step=$3,confirmed_profile=CASE WHEN $3=6 THEN profile_version+1 END,profile_version=profile_version+1 WHERE id=$4',
            [p, pref, z.number().int().min(1).max(6).parse(b.step), id],
          );
          const jobs = await rows(c, 'SELECT * FROM portal.user_jobs WHERE owner=$1', [id]);
          for (const j of jobs)
            await c.query('UPDATE portal.user_jobs SET analysis=$1 WHERE owner=$2 AND id=$3', [
              match(p, pref, j.data),
              id,
              j.id,
            ]);
          if (b.step === 6 && current.step < 6)
            await saveDoc(c, id, 'resume', 'Master résumé', resume(p), pref.template);
          return;
        }
        case 'import': {
          const input = z
            .object({
              title: text,
              company: text,
              description: z.string().trim().min(10).max(24000),
              location: z.string().max(150).optional(),
              url: z.string().max(2000).optional(),
              closes: z.union([z.iso.date(), z.literal('')]).optional(),
              question: z.string().max(500).optional(),
              mode: z.string().max(50).optional(),
            })
            .parse(b);
          const j = await add(c, current, { ...input, source: 'Manual', type: 'Unspecified' });
          if (!j) fail('A matching job already exists.', 409);
          return j;
        }
        case 'discover':
          return discover(c, current, b.source);
        case 'mark': {
          const keys = ids.parse(b.jobs);
          const saved = z.boolean().optional().parse(b.saved),
            ignored = z.boolean().optional().parse(b.ignored);
          const change = await c.query(
            'UPDATE portal.user_jobs SET saved=COALESCE($3,saved),ignored=COALESCE($4,ignored) WHERE owner=$1 AND id=ANY($2)',
            [id, keys, saved, ignored],
          );
          if (change.rowCount !== keys.length) fail('Job unavailable.', 404);
          return;
        }
        case 'analyze': {
          const analyses = [];
          for (const key of ids.parse(b.jobs))
            analyses.push(await analyze(c, current, await jobFor(key)));
          return { analyses };
        }
        case 'generate': {
          const j = await jobFor(b.job);
          const kind = z.enum(['resume', 'letter']).parse(b.kind);
          const info = await analyze(c, current, j);
          await charge(c, current, 'preparations');
          if (b.base) {
            const base = await one(
              c,
              "SELECT body FROM portal.documents WHERE owner=$1 AND id=$2 AND kind='resume'",
              [id, uuid.parse(b.base)],
            );
            if (!base) fail('Résumé unavailable.', 404);
            current.profile = { ...current.profile, approvedResume: base.body };
          }
          const d = await drafts(current, j.data, info, {
            db: c,
            tone: z.string().max(40).optional().parse(b.tone),
            instructions: z.string().max(500).optional().parse(b.instructions),
          });
          return saveDoc(
            c,
            id,
            kind,
            j.data.company + ' · ' + j.data.title,
            d[kind],
            current.preferences.template,
            j.id,
          );
        }
        case 'document': {
          const data = z
            .object({
              title: text,
              kind: z.enum(['resume', 'letter']),
              body: z.string().trim().min(1).max(24000),
              template: z.enum(templates),
            })
            .parse(b);
          if (!b.id)
            return saveDoc(
              c,
              id,
              data.kind,
              data.title,
              data.body,
              data.template,
              b.job ? (await jobFor(b.job)).id : null,
            );
          const key = uuid.parse(b.id);
          if (
            await one(
              c,
              `SELECT 1 FROM portal.items WHERE owner=$1 AND (resume=$2 OR letter=$2) AND approved IS NOT NULL`,
              [id, key],
            )
          )
            fail('Approved documents are locked. Duplicate to make changes.', 409);
          const updated = await one(
            c,
            `UPDATE portal.documents SET title=$1,body=$2,template=$3,pdf=NULL,updated_at=now(),
          versions=jsonb_build_array(jsonb_build_object('body',body,'template',template,'date',updated_at))||versions
          WHERE owner=$4 AND id=$5 AND kind=$6 RETURNING id`,
            [data.title, data.body, data.template, id, key, data.kind],
          );
          if (!updated) fail('Document unavailable.', 404);
          return updated;
        }
        case 'prepare':
          return prepare(c, current, b);
        case 'batch':
          return control(c, current, b);
        case 'item': {
          const item = await one(c, 'SELECT * FROM portal.items WHERE owner=$1 AND id=$2 FOR UPDATE', [
            id,
            uuid.parse(b.id),
          ]);
          if (!item) fail('Application unavailable.', 404);
          const status = b.status ? z.enum(allowed).parse(b.status) : item.status;
          if (
            status !== item.status &&
            ['Preparing', 'Pending Review', 'Applying', 'Cancelled', 'Failed'].includes(item.status)
          )
            fail('Finish the batch before updating this stage.');
          if (status === 'Submitted manually' && item.status !== status && b.confirmed !== true)
            fail('Confirm that you submitted this application.');
          if (b.answers != null && item.status !== 'Pending Review') fail('Answers are locked.');
          await c.query(
            `UPDATE portal.items SET notes=$1,answers=$2,status=$3,archived=$4,manual_at=CASE WHEN $3='Submitted manually' THEN COALESCE(manual_at,now()) ELSE manual_at END,updated_at=now() WHERE owner=$5 AND id=$6`,
            [
              z
                .string()
                .max(5000)
                .parse(b.notes ?? item.notes),
              z
                .string()
                .max(2000)
                .parse(b.answers ?? item.answers),
              status,
              z.boolean().parse(b.archived ?? item.archived),
              id,
              item.id,
            ],
          );
          await event(
            c,
            id,
            'Manual update',
            item.status === status ? 'Application details updated' : 'Manually moved to ' + status,
            item.id,
          );
          return;
        }
        case 'interview': {
          const data = fields.parse(b.data);
          text.parse(data.company);
          text.parse(data.round);
          data.link = safeLink(data.link);
          const job = b.job ? (await jobFor(b.job)).id : null;
          const date = z.iso.datetime().parse(b.date);
          if (b.id)
            await c.query(
              'UPDATE portal.interviews SET starts_at=$1,data=$2,reminded=false WHERE id=$3 AND owner=$4',
              [date, data, uuid.parse(b.id), id],
            );
          else
            await c.query(
              'INSERT INTO portal.interviews(owner,job,starts_at,data) VALUES($1,$2,$3,$4)',
              [id, job, date, data],
            );
          await event(c, id, 'Interview', 'Scheduled with ' + data.company);
          return;
        }
        case 'remove-interview':
          await c.query('DELETE FROM portal.interviews WHERE owner=$1 AND id=$2', [
            id,
            uuid.parse(b.id),
          ]);
          return;
        case 'practice': {
          const j = await jobFor(b.job);
          const m = await analyze(c, current, j);
          const questions = [
            'How would you design a solution using ' + (m.matched[0] || j.data.title) + '?',
            'Describe a disagreement and what you learned.',
            'What would you improve in the first month at ' + j.data.company + '?',
          ];
          const evidence = [
            current.profile.projects,
            current.profile.experience,
            current.profile.summary,
          ];
          if (!demo && process.env.LOCAL_DRAFTS !== 'true') {
            return {
              text: await require('./meter').brief(
                c,
                current,
                'interview',
                'Suggest technical, behavioral and company-specific practice questions and short answer outlines grounded only in the approved facts.',
                { description: j.data.description, evidence },
              ),
            };
          }
          return {
            text: questions
              .map((q, n) => q + '\n' + (evidence[n] || 'Add a relevant example to your profile.'))
              .join('\n\n'),
          };
        }
        case 'automation': {
          const a = z
            .object({
              enabled: z.boolean(),
              frequency: z.enum(['Daily', 'Weekly', 'Every 6 hours']),
              analyze: z.boolean(),
              prepare: z.boolean(),
              maximum: z.coerce.number().int().min(1).max(30),
              source: text,
            })
            .parse(b);
          if (
            a.enabled &&
            a.frequency === 'Every 6 hours' &&
            !require('./billing').entitlements(current.plan).frequent
          )
            fail('Choose daily or weekly discovery on Free.', 403);
          await c.query(
            'UPDATE portal.users SET automation=$1,next_run=CASE WHEN $2 THEN now() ELSE NULL END WHERE id=$3',
            [a, a.enabled, id],
          );
          await event(c, id, 'Automation', a.enabled ? 'Discovery scheduled' : 'Discovery paused');
          return;
        }
        case 'read':
          await c.query('UPDATE portal.events SET seen=true WHERE owner=$1', [id]);
          return;
        case 'disconnect':
          if (!current.password_hash)
            fail('Set up a password before disconnecting your only sign-in method.');
          await c.query('UPDATE portal.users SET google_id=NULL WHERE id=$1', [id]);
          return;
        case 'delete':
          if (b.confirm !== 'DELETE') fail('Type DELETE to confirm.');
          if (await one(c, "SELECT 1 FROM portal.items WHERE owner=$1 AND status='Applying'", [id]))
            fail('Wait for running submissions to finish.');
          await c.query('DELETE FROM portal.users WHERE id=$1', [id]);
          return;
        case 'admin': {
          if (current.role !== 'admin' || id === b.id) fail('Administrator access required.', 403);
          const target = uuid.parse(b.id);
          if (
            !(await one(c, "SELECT id FROM portal.users WHERE id=$1 AND demo=$2 AND role<>'admin'", [
              target,
              demo,
            ]))
          )
            fail('Member unavailable.', 404);
          await c.query(
            'UPDATE portal.users SET disabled=$1,plan=$2 WHERE id=$3 AND demo=$4 AND role<>$5',
            [
              z.boolean().parse(b.disabled),
              z.enum(Object.keys(plans)).parse(b.plan),
              target,
              demo,
              'admin',
            ],
          );
          if (!require('./billing').entitlements(b.plan).frequent)
            await c.query(
              "UPDATE portal.users SET automation=jsonb_set(automation,'{frequency}',to_jsonb('Daily'::text)),next_run=CASE WHEN next_run IS NULL THEN NULL ELSE now()+interval '1 day' END WHERE id=$1 AND automation->>'frequency'='Every 6 hours'",
              [target],
            );
          if (b.disabled) await c.query('DELETE FROM portal.sessions WHERE owner=$1', [target]);
          await event(c, id, 'Administration', 'Updated membership', null, {
            target,
            plan: b.plan,
            disabled: b.disabled,
          });
          return;
        }
        default:
          fail('Unknown action.', 404);
      }
    });
  }),
);
router.use((e, req, res, next) => {
  if (res.headersSent) return next(e);
  if (e instanceof z.ZodError)
    return res.status(400).json({ error: 'Check the required fields and try again.' });
  if (e.code === '23505')
    return res
      .status(409)
      .json({ error: 'Already registered or included in a batch. Check your existing records.' });
  if (!e.public) console.error('Workspace request failed', e.code || e.name);
  res.status(e.public ? e.status : 503).json({
    error: e.public
      ? e.message
      : 'This service is unavailable. Please try again or check service settings.',
  });
});
module.exports = router;
