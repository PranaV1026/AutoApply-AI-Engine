'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const fs = require('node:fs/promises');
const path = require('node:path');
const { z } = require('zod');
const { one, tx, pool, fail } = require('./db');
const { demo } = require('./env');
const { seed } = require('./demo');
const random = () => crypto.randomBytes(32).toString('hex');
const digest = (token) => crypto.createHash('sha256').update(token).digest('hex');
const derive = async (pwd, salt) =>
  Buffer.from(await promisify(crypto.scrypt)(pwd, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 }));
async function hash(pwd) {
  const salt = random();
  return salt + ':' + (await derive(pwd, salt)).toString('hex');
}
async function token(c, id, kind, hours) {
  const raw = random();
  await c.query(
    `INSERT INTO portal.sessions(owner,digest,kind,expires) VALUES($1,$2,$3,now()+$4*interval '1 hour')`,
    [id, digest(raw), kind, hours],
  );
  return raw;
}
async function userFor(raw, kind = 'session', c = pool, allowDisabled = false) {
  const u =
    raw &&
    (await one(
      c,
      `SELECT u.* FROM portal.users u JOIN portal.sessions s ON s.owner=u.id
    WHERE s.digest=$1 AND s.expires>now() AND s.kind=$2 AND ($4 OR NOT u.disabled) AND u.demo=$3`,
      [digest(raw), kind, demo, allowDisabled],
    ));
  if (!u) fail('Please sign in again or request a fresh link.', 401);
  return u;
}
const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(10).max(150);
async function issue(c, u, kind) {
  await c.query('DELETE FROM portal.sessions WHERE owner=$1 AND kind=$2', [u.id, kind]);
  const code = await token(c, u.id, kind, 0.5);
  const link =
    process.env.NEXTAUTH_URL + (kind === 'verify' ? '/verify-email' : '/reset-password') + '#' + code;
  if (demo && process.env.LOCAL_MAIL === 'true') {
    const dir = path.resolve(__dirname, '../../../.runtime/mail');
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    await fs.writeFile(path.join(dir, digest(u.email) + '.txt'), link, { mode: 0o600 });
    return kind === 'verify' ? { preview: link } : {};
  }
  if (!process.env.SMTP_URL) fail('Email delivery is not configured.', 503);
  await require('nodemailer')
    .createTransport(process.env.SMTP_URL)
    .sendMail({
      from: process.env.MAIL_FROM,
      to: u.email,
      subject: kind === 'verify' ? 'Verify your account' : 'Reset your password',
      text: 'Open this link within 30 minutes to continue.\n' + link,
    });
  return {};
}
async function account(action, b) {
  return tx(async (c) => {
    if (action === 'waitlist') {
      const data = z
        .object({
          name: z.string().trim().min(1).max(120),
          email,
          roleTarget: z.string().trim().max(120).optional(),
          experienceYears: z.string().trim().max(20).optional(),
          note: z.string().trim().max(500).optional(),
        })
        .parse(b);
      await c.query(
        `INSERT INTO portal.beta_waitlist(email,name,role_target,experience_years,note)
         VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,role_target=EXCLUDED.role_target`,
        [data.email, data.name, data.roleTarget || '', data.experienceYears || '', data.note || ''],
      );
      return { ok: true };
    }
    if (action === 'register') {
      const e = email.parse(b.email),
        p = await hash(password.parse(b.password));
      const inviteOnly = process.env.INVITE_ONLY_BETA === 'true' && !demo;
      let cohort = null;
      let usedCode = null;
      const rawCode = String(b.inviteCode || '').trim().toUpperCase();
      if (inviteOnly || rawCode) {
        if (!rawCode) fail('A valid beta invite code is required. Request access on the waitlist.', 403);
        const invite = await one(
          c,
          `UPDATE portal.beta_invites SET uses = uses + 1
           WHERE code = $1 AND NOT revoked AND uses < max_uses
             AND (expires_at IS NULL OR expires_at > now())
           RETURNING code, cohort`,
          [rawCode],
        );
        if (!invite) {
          if (inviteOnly) fail('This beta invite code is invalid, expired, or already used.', 403);
        } else {
          cohort = invite.cohort;
          usedCode = invite.code;
        }
      }
      const u = await one(
        c,
        `INSERT INTO portal.users(email,password_hash,demo,profile,cohort,invite_code) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
        [e, p, demo, { name: z.string().trim().min(1).max(90).parse(b.name), email: e }, cohort, usedCode],
      );
      if (usedCode) {
        await c.query("UPDATE portal.beta_waitlist SET status='Joined' WHERE email=$1", [e]);
      }
      if (demo) await seed(c, u.id, false);
      return issue(c, u, 'verify');
    }
    if (action === 'forgot') {
      const u = await one(c, 'SELECT * FROM portal.users WHERE email=$1 AND demo=$2', [
        email.parse(b.email),
        demo,
      ]);
      if (u?.password_hash) await issue(c, u, 'reset');
      return { ok: true };
    }
    if (['verify', 'reset'].includes(action)) {
      const code = z.string().length(64).parse(b.code);
      const u = await userFor(code, action, c);
      if (!(await c.query('DELETE FROM portal.sessions WHERE digest=$1', [digest(code)])).rowCount)
        fail('This link has expired.');
      if (action === 'verify')
        await c.query('UPDATE portal.users SET verified=true WHERE id=$1', [u.id]);
      else {
        await c.query('UPDATE portal.users SET password_hash=$1,verified=true WHERE id=$2', [
          await hash(password.parse(b.password)),
          u.id,
        ]);
        await c.query('DELETE FROM portal.sessions WHERE owner=$1', [u.id]);
      }
      return { ok: true };
    }
    let u;
    if (action === 'guest' && demo) {
      u = await one(
        c,
        'INSERT INTO portal.users(email,demo,verified) VALUES ($1,true,true) RETURNING *',
        [crypto.randomUUID() + '@guest.invalid'],
      );
      await seed(c, u.id, true);
    } else if (action === 'login') {
      u = await one(c, 'SELECT * FROM portal.users WHERE email=$1 AND demo=$2', [
        email.parse(b.email),
        demo,
      ]);
      const [salt, stored] = (u?.password_hash || random() + ':' + random() + random()).split(':');
      const test = await derive(z.string().max(150).parse(b.password), salt);
      if (!crypto.timingSafeEqual(test, Buffer.from(stored, 'hex')) || !u?.verified)
        fail('Verify your email and check your password.', 401);
    } else if (action === 'google' && process.env.GOOGLE_CLIENT_ID) {
      const e = email.parse(b.email),
        subject = z.string().min(1).parse(b.subject);
      u = await one(
        c,
        `INSERT INTO portal.users(email,google_id,profile,demo,verified) VALUES($1,$2,$3,$4,true)
        ON CONFLICT(email,demo) DO UPDATE SET google_id=EXCLUDED.google_id,verified=true
        WHERE portal.users.verified AND (portal.users.google_id IS NULL OR portal.users.google_id=EXCLUDED.google_id) RETURNING *`,
        [e, subject, { email: e, name: b.name }, demo],
      );
      if (!u || u.disabled) fail('Google sign-in unavailable.', 403);
      if (demo) await seed(c, u.id);
    } else fail('Unknown account action.', 404);
    return { id: u.id, sid: await token(c, u.id, 'session', b.remember === 'true' ? 720 : 12) };
  });
}
module.exports = { account, userFor, digest };
