'use client';
import { Founder } from './Beta';
import type { FeedbackEntry } from '@/lib/types';
import Link from 'next/link';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react';
import { request, useWorkspace } from '@/lib/client';
import { type Automation, type Fields, type Interview, when } from '@/lib/types';
import { Badge, Button, Field, Modal } from './ui/common';
function calendarEntry(t: Interview) {
  const utc = (ms: number) =>
    new Date(ms)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+Z$/, 'Z');
  const start = Date.parse(t.starts_at);
  const label = ('Interview with ' + t.data.company)
    .replace(/\\/g, '\\\\')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[,;]/g, '\\$&');
  const data = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AutoApply//Interviews//EN',
    'BEGIN:VEVENT',
    'UID:' + t.id + '@autoapply',
    'DTSTAMP:' + utc(Date.now()),
    'DTSTART:' + utc(start),
    'DTEND:' + utc(start + 3600000),
    'SUMMARY:' + label,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }));
  a.download = 'interview.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function Schedule() {
  const { s, mutate, busy } = useWorkspace();
  const [a, set] = useState<Automation>({
    enabled: false,
    frequency: 'Daily',
    source: s.sources[0] || '',
    analyze: false,
    prepare: false,
    maximum: 10,
    ...s.user.automation,
  });
  return (
    <div className="stack">
      <div className="panel inset stack">
        <div className="row between">
          <h2>Job discovery</h2>
          <Badge value={s.user.automation.enabled ? 'Active' : 'Paused'} />
        </div>
        <p>Discover jobs on a schedule. You always review and approve before submission.</p>
        <div className="row wrapline">
          <Button
            variant={!a.prepare ? 'primary' : 'outline'}
            aria-pressed={!a.prepare}
            onClick={() => set({ ...a, prepare: false })}
          >
            Discovery
          </Button>
          <Button
            variant={a.prepare ? 'primary' : 'outline'}
            aria-pressed={a.prepare}
            onClick={() => set({ ...a, prepare: true, analyze: true })}
          >
            Copilot
          </Button>
        </div>
        <p>
          {a.prepare
            ? 'Copilot waits for review. Draft limit per run on your plan is ' +
              s.entitlements.draftsPerRun +
              '.'
            : 'Discovery finds jobs for you to review manually.'}
        </p>
        <details>
          <summary>Preview an Autopilot policy</summary>
          <p>Planning only. This policy cannot enable automatic submission.</p>
          <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {JSON.stringify(
              {
                source: a.source,
                frequency: a.frequency,
                maximumPerSearch: a.maximum,
                minimumMatch: Number(s.user.preferences.threshold || 75),
                dailyLimit: Math.min(s.limit, Number(s.user.preferences.daily || 10)),
                minimumAnnualSalary: Number(s.user.preferences.salaryMin) || null,
                currency: s.user.preferences.currency || 'INR',
                prepareDocuments: a.prepare,
                requireApproval: true,
                automaticSubmission: false,
              },
              null,
              2,
            )}
          </pre>
        </details>
        {!s.sources.length ? (
          <p>
            No source configured. Ask an administrator to connect a feed, or import a listing in Discover
            Jobs.
          </p>
        ) : (
          <>
            <div className="form-grid">
              <Field
                name="Source"
                options={s.sources}
                value={a.source}
                onChange={(source) => set({ ...a, source })}
              />
              <Field
                name="Frequency"
                value={a.frequency}
                options={
                  s.entitlements.frequent ? ['Daily', 'Weekly', 'Every 6 hours'] : ['Daily', 'Weekly']
                }
                onChange={(frequency) => set({ ...a, frequency })}
              />
              <Field
                name="Maximum jobs per search"
                value={String(a.maximum)}
                type="number"
                onChange={(v) => set({ ...a, maximum: Number(v) })}
              />
            </div>
            {(['analyze', 'prepare'] as const).map((k) => (
              <label className="row" key={k}>
                <input type="checkbox" checked={a[k]} onChange={() => set({ ...a, [k]: !a[k] })} />
                {k === 'analyze' ? 'Analyze new jobs' : 'Prepare matching applications'}
              </label>
            ))}
            <p>
              Minimum match {s.user.preferences.threshold || 75}% · Daily limit{' '}
              {s.user.preferences.daily || 10} · <Link href="/settings">Edit preferences</Link>
            </p>
            {s.user.automation.enabled && (
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => mutate('automation', { ...a, enabled: true }, 'Schedule updated')}
              >
                Save schedule
              </Button>
            )}
            <Button
              disabled={busy}
              onClick={() =>
                mutate('automation', { ...a, enabled: !s.user.automation.enabled }, 'Schedule updated')
              }
            >
              {s.user.automation.enabled ? 'Pause automation' : 'Start automation'}
            </Button>
          </>
        )}
      </div>
      <div className="panel inset stack">
        <h2>Run history</h2>
        <p>
          Worker {s.online ? 'online' : 'offline'} · Last run {when(s.user.last_run)} · Next{' '}
          {when(s.user.next_run)}
        </p>
        <Link href="/applications/review">View processing queue</Link>
        {s.events
          .filter((e) => /Automation|Discovery|Failed/.test(e.kind))
          .map((e) => (
            <p key={e.id}>
              {e.message} · {when(e.created_at)}
            </p>
          ))}
      </div>
    </div>
  );
}
function Interviews() {
  const { s, mutate, busy } = useWorkspace();
  const job = useSearchParams().get('job'),
    j = s.jobs.find((v) => v.id === job);
  const [editing, open] = useState<Partial<Interview> | null>(job ? { job } : null),
    [data, set] = useState<Fields>({
      company: j?.data.company || '',
      title: j?.data.title || '',
      round: 'Technical interview',
      format: 'Video',
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
    [date, time] = useState(''),
    [practice, show] = useState(''),
    [month, pick] = useState<Date | null>(null);
  const upcoming = s.interviews;
  const days = month ? new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() : 0;
  function add(t?: Interview) {
    set(
      t?.data || {
        round: 'Technical interview',
        format: 'Video',
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    );
    time(
      t
        ? new Date(Date.parse(t.starts_at) - new Date(t.starts_at).getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16)
        : '',
    );
    open(t || {});
  }
  return (
    <div className="stack">
      <div className="row between wrapline">
        <div className="tabs">
          <button className={!month ? 'active' : ''} onClick={() => pick(null)}>
            List
          </button>
          <button className={month ? 'active' : ''} onClick={() => pick(new Date())}>
            Calendar
          </button>
        </div>
        <Button onClick={() => add()}>
          <Plus />
          Schedule interview
        </Button>
      </div>
      {month && (
        <div className="panel inset stack">
          <div className="row between">
            <button
              className="icon"
              aria-label="Previous month"
              onClick={() => pick(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            >
              <ChevronLeft />
            </button>
            <h3>{month.toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</h3>
            <button
              className="icon"
              aria-label="Next month"
              onClick={() => pick(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="calendar">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((v) => (
              <b key={v}>{v}</b>
            ))}
            {Array.from({ length: days }, (_, i) => {
              const dt = new Date(month.getFullYear(), month.getMonth(), i + 1);
              return (
                <div key={i} style={{ gridColumn: dt.getDay() + 1 }}>
                  {i + 1}
                  {upcoming
                    .filter((t) => new Date(t.starts_at).toDateString() === dt.toDateString())
                    .map((t) => (
                      <button key={t.id} onClick={() => add(t)}>
                        {t.data.company}
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {upcoming.map((t) => (
        <div className="panel inset stack" key={t.id}>
          <div className="row between">
            <h3>
              <CalendarDays />
              {t.data.company} · {t.data.round}
            </h3>
            <Button variant="outline" onClick={() => add(t)}>
              Edit
            </Button>
          </div>
          <p>
            {t.data.title} · {when(t.starts_at)} local time · {t.data.format}
          </p>
          <p>{t.data.notes}</p>
          <div className="row wrapline">
            <Button variant="outline" onClick={() => calendarEntry(t)}>
              Download calendar file (1 hour)
            </Button>
            {t.data.link && (
              <a href={t.data.link} target="_blank" rel="noreferrer">
                Join meeting
              </a>
            )}
            {t.job && (
              <Button
                disabled={busy}
                variant="outline"
                onClick={async () =>
                  show((await mutate<{ text: string }>('practice', { job: t.job })).text)
                }
              >
                <Sparkles />
                Prepare questions
              </Button>
            )}
          </div>
        </div>
      ))}
      {!upcoming.length && <p className="empty">Your interviews will appear here.</p>}
      {editing && (
        <Modal title="Interview details" close={() => open(null)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await mutate(
                'interview',
                { id: editing.id, job: editing.job, date: new Date(date).toISOString(), data },
                'Interview saved',
              );
              open(null);
            }}
          >
            <select
              aria-label="Related role"
              value={editing.job || ''}
              onChange={(e) => {
                const j = s.jobs.find((j) => j.id === e.target.value);
                open({ ...editing, job: j?.id });
                if (j) set({ ...data, company: j.data.company, title: j.data.title });
              }}
            >
              <option value="">Choose a related job</option>
              {s.jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.data.company} · {j.data.title}
                </option>
              ))}
            </select>
            <div className="form-grid">
              <Field
                name="Date and time (local)"
                required
                value={date}
                type="datetime-local"
                onChange={time}
              />
              {Object.entries({
                company: 'Company',
                round: 'Round',
                format: 'Format',
                zone: 'Organizer time zone',
                interviewer: 'Interviewer',
                link: 'Meeting link',
                notes: 'Notes',
                checklist: 'Preparation checklist',
                outcome: 'Interview outcome',
                deadline: 'Assessment deadline (local time)',
              }).map(([k, v]) => (
                <Field
                  key={k}
                  name={v}
                  value={data[k]}
                  required={['company', 'round'].includes(k)}
                  type={k === 'deadline' ? 'datetime-local' : 'text'}
                  area={k === 'notes'}
                  onChange={(v) => set({ ...data, [k]: v })}
                />
              ))}
            </div>
            <Button disabled={busy}>Save interview</Button>
            {editing.id && (
              <Button
                type="button"
                variant="ghost"
                onClick={async () => {
                  if (confirm('Remove this interview?')) {
                    await mutate('remove-interview', { id: editing.id });
                    open(null);
                  }
                }}
              >
                Remove
              </Button>
            )}
          </form>
        </Modal>
      )}
      {practice && (
        <Modal title="Interview practice" close={() => show('')}>
          <p className="pre">{practice}</p>
        </Modal>
      )}
    </div>
  );
}
type AdminData = {
  feedback: FeedbackEntry[];
  metrics: Record<string, string | null>;
  invites?: {
    id: string;
    code: string;
    cohort: string;
    max_uses: number;
    uses: number;
    expires_at?: string | null;
    revoked: boolean;
    note: string;
    created_at: string;
  }[];
  waitlist?: {
    id: string;
    name: string;
    role_target: string;
    experience_years: string;
    status: string;
    created_at: string;
  }[];
  cohorts?: { cohort: string; count: number }[];
  eventCounts?: { name: string; count: number }[];
  version?: string;
  flags?: Record<string, boolean>;
  users: {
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
  audit: { kind: string; created_at: string }[];
  queue: { status: string; count: number }[];
  usage: { kind: string; amount: number }[];
  ai: string;
};
function Admin() {
  const {
    data: d,
    refetch,
    error,
  } = useQuery({
    queryKey: ['admin'],
    queryFn: () => request<AdminData>('admin'),
    retry: false,
    refetchInterval: 10000,
  });
  if (!d) return <p>{error?.message || 'Checking administrator access…'}</p>;
  return (
    <Founder
      feedback={d.feedback}
      metrics={d.metrics}
      invites={d.invites}
      waitlist={d.waitlist}
      cohorts={d.cohorts}
      eventCounts={d.eventCounts}
      version={d.version}
      flags={d.flags}
      users={d.users}
      queue={d.queue}
      usage={d.usage}
      audit={d.audit}
      ai={d.ai}
      reload={() => void refetch()}
    />
  );
}
export function Other({ path }: { path: string }) {
  const { s, mutate } = useWorkspace();
  if (path === 'automation') return <Schedule />;
  if (path === 'interviews') return <Interviews />;
  if (path === 'admin')
    return s.user.role === 'admin' ? <Admin /> : <p>Administrator access required.</p>;
  if (path === 'notifications')
    return (
      <div className="panel inset stack">
        <Button variant="outline" onClick={() => mutate('read', {}, 'Notifications marked as read')}>
          Mark all read
        </Button>
        {!s.events.length && <p>You're all caught up.</p>}
        {s.events.map((e) => (
          <div key={e.id}>
            <strong>
              {!e.seen ? '• ' : ''}
              {e.kind}
            </strong>
            <p>{e.message}</p>
            <small>{when(e.created_at)}</small>
          </div>
        ))}
      </div>
    );
  return (
    <div className="panel inset stack">
      <h2>Start your search</h2>
      <p>
        Confirm your profile in Settings. Choose Discover Jobs to import a description or select jobs.
        Prepare a batch, preview your documents and approve the jobs you want to pursue.
      </p>
      <h3>How do I know if a job was submitted?</h3>
      <p>
        Demo receipts are simulated. Manual listings need you to finish on the original site. If a
        submission is unverified, check with the employer before trying again.
      </p>
      <h3>What if a task fails?</h3>
      <p>
        Check worker status in Automation, then retry failed preparation from the review screen. Contact
        your workspace administrator if the service is offline.
      </p>
      <Link href="/applications/review">Open application review</Link>
    </div>
  );
}
