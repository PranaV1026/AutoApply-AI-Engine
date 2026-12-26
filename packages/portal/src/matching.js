'use strict';
const { generateDedupKey } = require('../../../services/normalizer/src/dedup');
const { analyzeJobDescription } = require('../../../services/jd-analyzer/src/analyzeJobDescription');
const { charge, fail } = require('./db');
const list = (x) =>
  String(x || '')
    .split(/[,;\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
const { extract, contains } = require('./skills');
function match(profile, prefs, job, ai = {}) {
  const text = [profile.skills, profile.experience, profile.projects, profile.summary].join(' ');
  const needed = ai.skills?.length ? ai.skills : job.skills || extract(job.description);
  const tools = ai.tools || [];
  const hits = (arr) => arr.filter((k) => contains(text, k));
  const percent = (arr) => (arr.length ? Math.round((100 * hits(arr).length) / arr.length) : null);
  const goals = list(prefs.titles);
  const notice = String(prefs.notice || '')
    .trim()
    .match(/^(\d+)\s*(?:days?)?$/i);
  const pay = Number(prefs.salaryMin);
  const parts = {
    'Target role':
      goals.length && job.title
        ? Math.max(
            ...goals.map((t) => {
              const words = t.toLowerCase().split(/\s+/);
              return Math.round(
                (100 * words.filter((w) => contains(job.title, w)).length) / words.length,
              );
            }),
          )
        : null,
    'Annual pay':
      pay > 0 && job.salary != null && (prefs.currency || 'INR') === (job.currency || 'INR')
        ? job.salary * 100000 >= pay
          ? 100
          : 0
        : null,
    'Notice period': notice && job.noticeDays != null ? (+notice[1] <= job.noticeDays ? 100 : 0) : null,
    'Work arrangement':
      prefs.mode && prefs.mode !== 'Any' && job.mode ? (prefs.mode === job.mode ? 100 : 0) : null,
    Skills: percent(needed),
    Tools: percent(tools),
    Experience:
      job.years != null && profile.years !== '' && profile.years != null
        ? Math.min(100, Math.round((100 * Number(profile.years)) / Math.max(1, job.years)))
        : null,
    Location:
      job.location && prefs.locations
        ? job.mode === 'Remote' ||
          list(prefs.locations).some((l) => job.location.toLowerCase().includes(l.toLowerCase()))
          ? 100
          : 0
        : null,
    Education:
      /degree|bachelor|master/i.test(job.description) && profile.education
        ? /degree|bachelor|master|B\.?Tech/i.test(profile.education)
          ? 100
          : null
        : null,
  };
  const values = Object.values(parts).filter((x) => x !== null);
  const missing = needed.filter((k) => !contains(text, k));
  return {
    score: values.length ? Math.round(values.reduce((s, v) => s + v, 0) / values.length) : null,
    parts,
    matched: hits([...needed, ...tools]),
    missing,
    optional: tools.filter((k) => !contains(text, k)),
    relevant: list(profile.experience)
      .filter((line) => needed.some((k) => contains(line, k)))
      .slice(0, 3),
    advice: missing.length
      ? 'If you have experience with ' + missing.slice(0, 3).join(', ') + ', include a specific example.'
      : 'Lead with a project that demonstrates the skills in this role.',
  };
}
async function analyze(c, u, job) {
  if (job.stale || (job.data.closes && job.data.closes < new Date().toISOString().slice(0, 10)))
    fail('This listing is closed.', 409);
  if (list(u.preferences?.blocked).some((x) => x.toLowerCase() === job.data.company.toLowerCase()))
    fail('Company excluded by your preferences.');
  if (job.analysis && job.version === u.profile_version) return job.analysis;
  await charge(c, u, 'analyses');
  if (
    !u.demo &&
    process.env.LOCAL_DRAFTS !== 'true' &&
    (!process.env.OPENAI_API_KEY || /placeholder|your[_-]/i.test(process.env.OPENAI_API_KEY))
  )
    fail('AI analysis is not configured. Ask the workspace administrator to connect OpenAI.', 503);
  const ai =
    u.demo || process.env.LOCAL_DRAFTS === 'true'
      ? {}
      : await analyzeJobDescription(job.data.description, {
          onUsage: require('./meter').meter(c, u, 'analysis'),
        });
  const result = match(u.profile, u.preferences, job.data, ai);
  await c.query('UPDATE portal.user_jobs SET version=$1,analysis=$2 WHERE id=$3 AND owner=$4', [
    u.profile_version,
    result,
    job.id,
    u.id,
  ]);
  return result;
}
function fingerprint(job) {
  return generateDedupKey({
    title: job.title.trim(),
    company: job.company.trim(),
    location: (job.location || '').trim(),
  });
}
module.exports = { match, list, extract, analyze, fingerprint };
