'use client';
import { useState } from 'react';
import { useWorkspace } from '@/lib/client';
import { when, type FeedbackEntry } from '@/lib/types';
import {
  Activity,
  AlertCircle,
  Check,
  Copy,
  Download,
  Inbox,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Server,
  Star,
  Ticket,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Field } from './ui/common';

const categories = [
  'Suggestion',
  'Bug',
  'Satisfaction',
  'Job recommendations',
  'Résumé quality',
  'Application workflow',
  'Support',
];
const severities = ['Low', 'Medium', 'High', 'Critical'];
const triageStatuses = [
  'New',
  'Under review',
  'Reviewing',
  'Planned',
  'In progress',
  'Resolved',
  'Closed',
];
const waitlistStatuses = ['Pending', 'Invited', 'Joined'];
const cohortsList = ['Cohort 1', 'Cohort 2', 'Cohort 3'];

function csvCell(value: unknown) {
  const s = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const content = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export function Feedback({
  compact = false,
  defaultRoute = '/feedback',
  onDone,
}: {
  compact?: boolean;
  defaultRoute?: string;
  onDone?: () => void;
}) {
  const { s, mutate, busy } = useWorkspace();
  const [consent, setConsent] = useState(s.user.analytics_consent);
  const [category, choose] = useState('Suggestion'),
    [severity, setSeverity] = useState('Medium'),
    [rating, rate] = useState(0),
    [comment, write] = useState(''),
    [minutes, report] = useState(''),
    [contactOk, setContactOk] = useState(false),
    [key, renew] = useState('');

  const version = s.version || '1.0.0-beta.1';

  return (
    <div className="stack">
      <section className="panel inset stack">
        {!compact && <h2>Help improve AutoApply</h2>}
        <p style={{ margin: 0 }}>
          Share an idea, report a problem or rate your experience. Administrators can read your feedback.
          Leave out contact details, private documents and messages.
        </p>
        <div className="form-grid">
          <Field name="Feedback category" options={categories} value={category} onChange={choose} />
          <Field name="Severity" options={severities} value={severity} onChange={setSeverity} />
        </div>
        <fieldset>
          <legend>How satisfied are you? Select 1 for very dissatisfied or 5 for very satisfied.</legend>
          <div className="row wrapline">
            {[1, 2, 3, 4, 5].map((i) => (
              <Button
                key={i}
                type="button"
                className="rate-btn"
                aria-label={'Rate ' + i + ' of 5'}
                aria-pressed={rating === i}
                variant={rating >= i && rating > 0 ? 'primary' : 'outline'}
                onClick={() => rate(i)}
              >
                <Star size={14} fill={rating >= i && rating > 0 ? 'currentColor' : 'none'} />
                {i}
              </Button>
            ))}
          </div>
        </fieldset>
        <Field name="Description" area value={comment} onChange={write} />
        {!compact && (
          <Field
            name="Minutes saved today (optional)"
            type="number"
            value={minutes}
            onChange={report}
          />
        )}
        <label className="row" style={{ fontSize: 13 }}>
          <input
            type="checkbox"
            checked={contactOk}
            onChange={(e) => setContactOk(e.target.checked)}
          />
          Okay for the founder to follow up regarding this feedback
        </label>
        <small style={{ color: 'var(--muted)' }}>
          Safe context attached: route <code>{defaultRoute}</code> · version <code>{version}</code>. No
          résumé, email, or credential data is included.
        </small>
        <Button
          disabled={busy || !rating || comment.length > 1500}
          onClick={async () => {
            const id = key || crypto.randomUUID();
            renew(id);
            try {
              await mutate(
                'feedback',
                {
                  key: id,
                  category,
                  rating,
                  comment,
                  minutes: minutes === '' ? null : Number(minutes),
                  severity,
                  pageRoute: defaultRoute,
                  contactOk,
                },
                'Feedback received — thank you!',
              );
              if (s.user.analytics_consent) {
                void mutate('track', { name: 'feedback_submitted', route: defaultRoute }).catch(() => {});
              }
              renew('');
              write('');
              rate(0);
              report('');
              setSeverity('Medium');
              setContactOk(false);
              onDone?.();
            } catch {
              renew('');
            }
          }}
        >
          Send feedback
        </Button>
      </section>
      {!compact && (
        <>
          <section className="panel inset stack">
            <h2>Optional product analytics</h2>
            <p>
              Allow aggregate reporting on usage days, application outcomes and ratings. No message
              contents or documents are collected for analytics. Turning this off removes recorded usage
              days and excludes you from participant metrics. Submitted feedback stays available for
              support.
            </p>
            <label className="row">
              <input
                type="checkbox"
                disabled={busy}
                checked={consent}
                onChange={(e) => {
                  const active = e.target.checked;
                  setConsent(active);
                  void mutate('consent', { analytics: active }, 'Privacy preference saved').catch(() =>
                    setConsent(!active),
                  );
                }}
              />
              Share usage analytics
            </label>
          </section>
          <section className="panel inset stack">
            <h2>Your feedback</h2>
            {!s.feedback.length && <p>No feedback submitted yet.</p>}
            {s.feedback.map((f) => (
              <article key={f.id}>
                <div className="row wrapline" style={{ gap: 8 }}>
                  <strong>
                    {f.category} · {f.rating}/5
                  </strong>
                  <Badge value={f.status} />
                  {f.severity && <span className="pill">{f.severity}</span>}
                  {f.route && <small>{f.route}</small>}
                </div>
                <p style={{ overflowWrap: 'anywhere' }}>{f.comment}</p>
                <small>{when(f.created_at)}</small>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

type InviteRow = {
  id: string;
  code: string;
  cohort: string;
  max_uses: number;
  uses: number;
  expires_at?: string | null;
  revoked: boolean;
  note: string;
  created_at: string;
};

type WaitlistRow = {
  id: string;
  name: string;
  role_target: string;
  experience_years: string;
  status: string;
  created_at: string;
};

const TOGGLEABLE_FEATURES: [string, string, string][] = [
  ['jobs', 'Discover Jobs', 'Main job discovery, search, and manual import'],
  ['today', 'Power Session', '15-minute daily focused workflow'],
  ['companies', 'Companies', 'Company directory & follow alerts'],
  ['inbox', 'Career Inbox', 'Recruiter emails & follow-ups'],
  ['copilot', 'Application Copilot', 'Assisted application workspace'],
  ['resumes', 'Resume Studio', 'Tailored résumé editing & PDFs'],
  ['cover-letters', 'Cover Letters', 'Cover letter generator & history'],
  ['matcher', 'AI Job Matcher', 'Match scoring breakdown view'],
  ['automation', 'Automation', 'Scheduled background discovery'],
  ['interviews', 'Interviews', 'Interview calendar & practice questions'],
  ['analytics', 'Analytics', 'Charts & conversion funnel'],
  ['assistant', 'Career assistant', 'AI Q&A chat workspace'],
  ['outreach', 'Outreach', 'Personalized email & follow-up drafts'],
];

export function Founder({
  feedback,
  metrics,
  invites = [],
  waitlist = [],
  cohorts = [],
  eventCounts = [],
  version,
  flags = {},
  users = [],
  queue = [],
  usage = [],
  audit = [],
  ai = 'Simulated',
  reload,
}: {
  feedback: FeedbackEntry[];
  metrics: Record<string, string | null>;
  invites?: InviteRow[];
  waitlist?: WaitlistRow[];
  cohorts?: { cohort: string; count: number }[];
  eventCounts?: { name: string; count: number }[];
  version?: string;
  flags?: Record<string, boolean>;
  users?: {
    id: string;
    email?: string;
    name?: string | null;
    cohort?: string | null;
    guest?: boolean;
    created_at?: string;
    plan: string;
    role: string;
    active: boolean;
    total: number;
    disabled: boolean;
  }[];
  queue?: { status: string; count: number }[];
  usage?: { kind: string; amount: number }[];
  audit?: { kind: string; created_at: string }[];
  ai?: string;
  reload: () => void;
}) {
  const { s, mutate, busy } = useWorkspace();
  const [cohort, setCohort] = useState('Cohort 2');
  const [maxUses, setMaxUses] = useState('1');
  const [daysValid, setDaysValid] = useState('30');
  const [note, setNote] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [tab, setTab] = useState<'pulse' | 'feedback' | 'features' | 'access' | 'system'>('pulse');
  const [fbFilter, setFbFilter] = useState<'All' | 'New' | 'Bug' | 'Suggestion' | 'Resolved'>('All');

  const newFeedbackCount = feedback.filter((f) => f.status === 'New').length;
  const pendingWaitlistCount = waitlist.filter((w) => w.status === 'Pending').length;
  const failedTasksCount = queue
    .filter((q) => q.status === 'Failed')
    .reduce((sum, q) => sum + Number(q.count || 0), 0);
  const activeUsersCount = users.filter((u) => u.active).length;
  const disabledFeaturesCount = TOGGLEABLE_FEATURES.filter(([k]) => flags[k] === false).length;

  const filteredFeedback = feedback.filter((f) => {
    if (fbFilter === 'All') return true;
    if (fbFilter === 'New') return f.status === 'New';
    if (fbFilter === 'Resolved') return f.status === 'Resolved' || f.status === 'Closed';
    return f.category === fbFilter;
  });

  async function change(route: string, value: unknown, message = 'Updated') {
    try {
      await mutate(route, value, message);
      reload();
    } catch {}
  }

  function exportSummaryCsv() {
    const out: unknown[][] = [
      ['Section', 'Metric / Label', 'Value', 'Extra', 'Timestamp'],
      ['Release', 'App version', version || s.version || '1.0.0-beta.1', s.user.demo ? 'Demo' : 'Live', new Date().toISOString()],
    ];
    for (const [k, v] of Object.entries(metrics)) out.push(['Metric', k, v ?? '', '', '']);
    for (const c of cohorts) out.push(['Cohort', c.cohort, c.count, '', '']);
    for (const e of eventCounts) out.push(['Event (30d)', e.name, e.count, '', '']);
    for (const f of feedback) {
      out.push(['Feedback', `${f.category} (${f.severity || 'Medium'})`, f.rating, f.status, f.created_at]);
    }
    downloadCsv('autoapply-beta-summary.csv', out);
    toast.success('Aggregated CSV exported (no private emails or documents).');
  }

  function copyInviteLink(inv: InviteRow) {
    const url = `${window.location.origin}/register?invite=${encodeURIComponent(inv.code)}`;
    void navigator.clipboard
      .writeText(url)
      .then(() => {
        setCopiedId(inv.id);
        toast.success('Invite link copied');
        setTimeout(() => setCopiedId(''), 2000);
      })
      .catch(() => toast.error('Could not copy link'));
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      {/* Top Health & Control Bar */}
      <section className="panel inset row between wrapline" style={{ gap: 12 }}>
        <div className="row wrapline" style={{ gap: 8 }}>
          <span className={'pill ' + (s.online ? 'green' : 'red')}>
            <i /> Worker: {s.online ? 'Online' : 'Offline'}
          </span>
          <span className="pill violet">
            <i /> AI: {ai}
          </span>
          <span className={'pill ' + (s.paused ? 'amber' : 'green')}>
            <i /> Queue: {s.paused ? 'Paused' : 'Running'}
          </span>
          <span className="pill">Auto-refresh: 10s</span>
          {(version || s.version) && <span className="pill">{version || s.version}</span>}
        </div>
        <div className="row wrapline" style={{ gap: 8 }}>
          <Button type="button" variant="outline" onClick={() => { reload(); toast.success('Refreshed'); }}>
            <RefreshCw size={14} /> Refresh
          </Button>
          <Button type="button" variant="outline" onClick={exportSummaryCsv}>
            <Download size={14} /> Export CSV
          </Button>
          <Button
            disabled={busy}
            variant={s.paused ? 'primary' : 'outline'}
            onClick={() => {
              if (confirm('Change processing for all accounts in this environment?')) {
                void change('pause', { paused: !s.paused }, s.paused ? 'Processing resumed' : 'Processing paused');
              }
            }}
          >
            {s.paused ? <Play size={14} /> : <Pause size={14} />}
            {s.paused ? 'Resume' : 'Pause All'}
          </Button>
        </div>
      </section>

      {/* Clean 5-Tab Navigation */}
      <div className="tabs" role="tablist" aria-label="Founder console sections">
        {(
          [
            ['pulse', 'Pulse', Activity],
            ['feedback', `Feedback (${newFeedbackCount > 0 ? newFeedbackCount + ' new' : feedback.length})`, Inbox],
            ['features', `Features${disabledFeaturesCount > 0 ? ' (' + disabledFeaturesCount + ' off)' : ''}`, Server],
            ['access', `Users & Access (${activeUsersCount} live)`, Users],
            ['system', 'System & Logs', AlertCircle],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {/* TAB 1: PULSE (30-Second Daily Check) */}
      {tab === 'pulse' && (
        <div className="stack" style={{ gap: 16 }}>
          <div className="metrics">
            <div className="panel inset">
              <small>Total Accounts</small>
              <h2>{users.length}</h2>
            </div>
            <div className="panel inset">
              <small>Active Now</small>
              <h2>{activeUsersCount}</h2>
            </div>
            <div className="panel inset">
              <small>Feedback Received</small>
              <h2>{feedback.length}</h2>
            </div>
            <div className="panel inset">
              <small>Features Off</small>
              <h2>{disabledFeaturesCount}</h2>
            </div>
            <div className="panel inset">
              <small>Failed Tasks</small>
              <h2>{failedTasksCount}</h2>
            </div>
          </div>

          <section className="panel inset stack">
            <div className="row" style={{ gap: 8 }}>
              <AlertCircle size={18} style={{ color: 'var(--primary)' }} />
              <h2 style={{ margin: 0 }}>Needs Your Attention</h2>
            </div>
            <div className="form-grid">
              <button
                type="button"
                className="panel pad row between"
                style={{ textAlign: 'left', cursor: 'pointer' }}
                onClick={() => { setFbFilter('New'); setTab('feedback'); }}
              >
                <div>
                  <strong>{newFeedbackCount} new feedback</strong>
                  <br />
                  <small>From friends & testers</small>
                </div>
                <span className={'pill ' + (newFeedbackCount > 0 ? 'violet' : 'green')}>
                  {newFeedbackCount > 0 ? 'Review' : 'Clear'}
                </span>
              </button>
              <button
                type="button"
                className="panel pad row between"
                style={{ textAlign: 'left', cursor: 'pointer' }}
                onClick={() => setTab('access')}
              >
                <div>
                  <strong>{activeUsersCount} users active right now</strong>
                  <br />
                  <small>{pendingWaitlistCount} pending waitlist</small>
                </div>
                <span className="pill green">View live</span>
              </button>
              <button
                type="button"
                className="panel pad row between"
                style={{ textAlign: 'left', cursor: 'pointer' }}
                onClick={() => setTab('features')}
              >
                <div>
                  <strong>{disabledFeaturesCount} features disabled</strong>
                  <br />
                  <small>Instant on/off switches</small>
                </div>
                <span className={'pill ' + (disabledFeaturesCount > 0 ? 'amber' : 'green')}>
                  Manage
                </span>
              </button>
            </div>
          </section>

          <div className="form-grid">
            <section className="panel inset stack">
              <h3 style={{ margin: 0 }}>Cohorts</h3>
              {!cohorts.length && <p style={{ margin: 0 }}>No registered accounts yet.</p>}
              {cohorts.map((c) => (
                <div className="row between" key={c.cohort}>
                  <strong>{c.cohort}</strong>
                  <span className="pill tabular-nums">{c.count} users</span>
                </div>
              ))}
            </section>
            <section className="panel inset stack">
              <h3 style={{ margin: 0 }}>Top Events (30d)</h3>
              {!eventCounts.length && <p style={{ margin: 0 }}>No consented events recorded yet.</p>}
              <div className="tags">
                {eventCounts.slice(0, 12).map((e) => (
                  <span key={e.name} className="tabular-nums">
                    {e.name} · {e.count}
                  </span>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: FEEDBACK INBOX */}
      {tab === 'feedback' && (
        <section className="panel inset stack">
          <div className="row between wrapline" style={{ gap: 8 }}>
            <h2 style={{ margin: 0 }}>Feedback Inbox</h2>
            <div className="row wrapline" style={{ gap: 6 }}>
              {(['All', 'New', 'Bug', 'Suggestion', 'Resolved'] as const).map((f) => (
                <Button
                  key={f}
                  type="button"
                  variant={fbFilter === f ? 'primary' : 'outline'}
                  onClick={() => setFbFilter(f)}
                >
                  {f}
                </Button>
              ))}
            </div>
          </div>
          {!filteredFeedback.length && <p className="empty">No feedback matching this filter.</p>}
          {filteredFeedback.map((f) => (
            <article className="panel pad stack" key={f.id}>
              <div className="row between wrapline" style={{ gap: 8 }}>
                <div className="row wrapline" style={{ gap: 8 }}>
                  <strong>{'★'.repeat(f.rating)}{'☆'.repeat(Math.max(0, 5 - f.rating))}</strong>
                  <Badge value={f.status} />
                  {f.severity && <span className="pill">{f.severity}</span>}
                  {f.route && <code>{f.route}</code>}
                </div>
                <small>{when(f.created_at)}</small>
              </div>
              <p style={{ overflowWrap: 'anywhere', margin: 0 }}>{f.comment || '(No comment text)'}</p>
              <div className="form-grid">
                <Field
                  name="Category"
                  options={categories}
                  value={f.category}
                  onChange={(category) => change('triage', { id: f.id, status: f.status, category })}
                />
                <Field
                  name="Status"
                  options={triageStatuses}
                  value={f.status}
                  onChange={(status) => change('triage', { id: f.id, status, category: f.category })}
                />
              </div>
            </article>
          ))}
        </section>
      )}

      {/* TAB 3: LIVE FEATURE FLAGS */}
      {tab === 'features' && (
        <section className="panel inset stack">
          <div>
            <h2 style={{ margin: 0 }}>Live Feature Controls</h2>
            <p style={{ margin: '4px 0 0' }}>
              Disable any feature instantly for non-admin users. Admins always keep access with an <strong>Off</strong> badge so you can test safely.
            </p>
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {TOGGLEABLE_FEATURES.map(([key, label, desc]) => {
              const isOn = flags[key] !== false;
              return (
                <div className="panel pad row between wrapline" key={key} style={{ gap: 10 }}>
                  <div>
                    <strong>{label}</strong>
                    <br />
                    <small>{desc}</small>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <span className={'pill ' + (isOn ? 'green' : 'amber')}>
                      <i /> {isOn ? 'Live' : 'Disabled'}
                    </span>
                    <Button
                      type="button"
                      variant={isOn ? 'outline' : 'primary'}
                      disabled={busy}
                      onClick={() =>
                        void change(
                          'feature-flag',
                          { key, enabled: !isOn },
                          `${label} ${!isOn ? 'enabled' : 'disabled'}`,
                        )
                      }
                    >
                      {isOn ? 'Disable' : 'Enable'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 4: USERS & ACCESS */}
      {tab === 'access' && (
        <div className="stack" style={{ gap: 16 }}>
          <section className="panel inset stack">
            <div className="row between wrapline">
              <h2 style={{ margin: 0 }}>Logged-In Users & Members ({users.length})</h2>
              <span className="pill green"><i /> {activeUsersCount} active right now</span>
            </div>
            {!users.length && <p style={{ margin: 0 }}>No accounts yet.</p>}
            {users.map((u) => (
              <div className="panel pad row between wrapline" key={u.id} style={{ gap: 10 }}>
                <div className="stack" style={{ gap: 2 }}>
                  <div className="row wrapline" style={{ gap: 8 }}>
                    <strong>{u.guest ? 'Guest Demo' : u.name || 'Member'}</strong>
                    <span className={'pill ' + (u.active ? 'green' : '')}>
                      <i /> {u.active ? 'Active' : 'Idle'}
                    </span>
                    {u.cohort && <span className="pill">{u.cohort}</span>}
                    {u.disabled && <Badge value="Disabled" />}
                  </div>
                  <small>
                    {u.guest ? `Anonymous (${u.id.slice(0, 8)})` : u.email || u.id.slice(0, 8)} · {u.total} apps · Joined {when(u.created_at)}
                  </small>
                </div>
                {u.role === 'admin' ? (
                  <Badge value="Admin" />
                ) : (
                  <div className="row" style={{ gap: 8 }}>
                    <select
                      aria-label="Plan"
                      value={u.plan}
                      onChange={(e) => void change('admin', { ...u, plan: e.target.value }, 'Plan updated')}
                    >
                      <option>Free</option>
                      <option>Pro</option>
                      <option>Premium</option>
                      <option>Autopilot</option>
                    </select>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        if (confirm('Change account access?')) {
                          void change('admin', { ...u, disabled: !u.disabled }, u.disabled ? 'Account enabled' : 'Account disabled');
                        }
                      }}
                    >
                      {u.disabled ? 'Enable' : 'Disable'}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </section>

          <section className="panel inset stack">
            <div className="row between wrapline">
              <div className="row" style={{ gap: 8 }}>
                <Ticket size={18} />
                <h2 style={{ margin: 0 }}>Invite Codes</h2>
              </div>
              <small>{invites.filter((i) => !i.revoked).length} active</small>
            </div>
            <form
              className="form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const created = await mutate<InviteRow>(
                    'invite-create',
                    {
                      cohort,
                      maxUses: Number(maxUses) || 1,
                      daysValid: Number(daysValid) || 30,
                      note,
                    },
                    'Invite code generated',
                  );
                  setNote('');
                  reload();
                  if (created?.code) copyInviteLink(created);
                } catch {}
              }}
            >
              <Field name="Cohort" options={cohortsList} value={cohort} onChange={setCohort} />
              <Field name="Max uses" type="number" value={maxUses} onChange={setMaxUses} />
              <Field name="Valid days" type="number" value={daysValid} onChange={setDaysValid} />
              <Field name="Note (optional)" value={note} onChange={setNote} />
              <div className="row" style={{ alignItems: 'end' }}>
                <Button disabled={busy}>
                  <Plus size={14} /> Create invite
                </Button>
              </div>
            </form>
            {!invites.length && <p style={{ margin: 0 }}>No invite codes yet.</p>}
            {invites.map((inv) => {
              const expired = !!(inv.expires_at && Date.parse(inv.expires_at) < Date.now());
              const exhausted = inv.uses >= inv.max_uses;
              return (
                <div className="panel pad row between wrapline" key={inv.id} style={{ gap: 8 }}>
                  <div className="row wrapline" style={{ gap: 8 }}>
                    <code>{inv.code}</code>
                    <span className="pill">{inv.cohort}</span>
                    <small>{inv.uses}/{inv.max_uses} used</small>
                    {inv.revoked ? (
                      <Badge value="Revoked" />
                    ) : expired ? (
                      <Badge value="Expired" />
                    ) : exhausted ? (
                      <Badge value="Exhausted" />
                    ) : (
                      <Badge value="Active" />
                    )}
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <Button type="button" variant="outline" onClick={() => copyInviteLink(inv)}>
                      {copiedId === inv.id ? <Check size={14} /> : <Copy size={14} />}
                      Copy link
                    </Button>
                    {!inv.revoked && (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          if (confirm('Revoke invite code ' + inv.code + '?')) {
                            void change('invite-revoke', { id: inv.id }, 'Invite revoked');
                          }
                        }}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>

          <section className="panel inset stack">
            <h2 style={{ margin: 0 }}>Waitlist ({waitlist.length})</h2>
            <p style={{ margin: 0, fontSize: 12.5 }}>Private emails are hidden for privacy.</p>
            {!waitlist.length && <p style={{ margin: 0 }}>No waitlist requests yet.</p>}
            {waitlist.map((w) => (
              <div className="panel pad row between wrapline" key={w.id} style={{ gap: 10 }}>
                <div>
                  <strong>{w.name}</strong>
                  <br />
                  <small>
                    {w.role_target || 'Role unspecified'} · {w.experience_years ? `${w.experience_years} yrs` : 'Exp unspecified'} · {when(w.created_at)}
                  </small>
                </div>
                <Field
                  name="Status"
                  options={waitlistStatuses}
                  value={w.status}
                  onChange={(status) => change('waitlist-status', { id: w.id, status }, 'Waitlist updated')}
                />
              </div>
            ))}
          </section>
        </div>
      )}

      {/* TAB 5: SYSTEM & LOGS */}
      {tab === 'system' && (
        <div className="stack" style={{ gap: 16 }}>
          <div className="form-grid">
            <section className="panel inset stack">
              <h3 style={{ margin: 0 }}>Queue Status</h3>
              {!queue.length && <p style={{ margin: 0 }}>Queue is empty.</p>}
              {queue.map((q) => (
                <div className="row between" key={q.status}>
                  <span>{q.status}</span>
                  <strong className="tabular-nums">{q.count}</strong>
                </div>
              ))}
            </section>
            <section className="panel inset stack">
              <h3 style={{ margin: 0 }}>Usage Totals</h3>
              {!usage.length && <p style={{ margin: 0 }}>No usage recorded yet.</p>}
              {usage.map((u) => (
                <div className="row between" key={u.kind}>
                  <span>{u.kind}</span>
                  <strong className="tabular-nums">{u.amount}</strong>
                </div>
              ))}
            </section>
          </div>

          <section className="panel inset stack">
            <h3 style={{ margin: 0 }}>Provider Configuration</h3>
            {s.connectors.map((x) => (
              <div className="panel pad row between wrapline" key={x.name} style={{ gap: 8 }}>
                <div>
                  <strong>{x.name}</strong>
                  <br />
                  <small>{x.action}</small>
                </div>
                <span className={'pill ' + (x.status === 'Configured' || x.status === 'Available' ? 'green' : '')}>
                  {x.status}
                </span>
              </div>
            ))}
          </section>

          <section className="panel inset stack">
            <h3 style={{ margin: 0 }}>Recent Audit Log</h3>
            {!audit.length && <p style={{ margin: 0 }}>No recent events.</p>}
            {audit.map((a, i) => (
              <div className="row between" key={i} style={{ fontSize: 13 }}>
                <span>{a.kind}</span>
                <small>{when(a.created_at)}</small>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
