'use client';
import { useState } from 'react';
import Script from 'next/script';
import { toast } from 'sonner';
import { Building2, Star, Inbox, ArrowUpRight, Check, Clipboard } from 'lucide-react';
import { useWorkspace } from '@/lib/client';
import { gmail, type Header } from '@/lib/gmail';
import { jobOf, when, type State } from '@/lib/types';
import { Button, Field } from './ui/common';

function Companies() {
  const { s, mutate, go, busy, preview } = useWorkspace();
  const [query, search] = useState(''),
    [only, toggle] = useState(false),
    [limit, more] = useState(12);
  const companies = Array.from(
    new Set([...s.boards.map((b) => b.company), ...s.jobs.map((j) => j.data.company), ...s.follows]),
  )
    .map((company) => {
      const board = s.boards.find((b) => b.company === company);
      const jobs = s.jobs
        .filter((j) => j.data.company === company && !j.stale && !j.ignored)
        .sort((a, b) => (b.analysis?.score || 0) - (a.analysis?.score || 0));
      const tags = Array.from(new Set(jobs.flatMap((j) => j.data.skills || [])));
      const places = Array.from(
        new Set(
          jobs.map((j) => (j.data.mode === 'Remote' ? 'Remote' : j.data.location)).filter(Boolean),
        ),
      );
      return { company, board, jobs, tags, places, follow: s.follows.includes(company) };
    })
    .filter(
      (x) =>
        (!only || x.follow) &&
        [x.company, x.board?.type, ...x.places, ...x.tags]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.follow) - Number(a.follow) ||
        (b.jobs[0]?.analysis?.score || 0) - (a.jobs[0]?.analysis?.score || 0),
    );
  return (
    <div className="stack">
      <div className="panel inset stack">
        <div className="row between wrapline">
          <h2>Explore employers</h2>
          <Button variant="outline" onClick={() => go('/automation')}>
            Schedule discovery
          </Button>
        </div>
        <p>Follow companies for alerts when discovery adds new roles. Counts reflect your listings.</p>
        <div className="row wrapline">
          <input
            style={{ flex: 1, minWidth: 160 }}
            type="search"
            aria-label="Search companies"
            placeholder="Company, location, sector or skill"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <Button
            variant={only ? 'primary' : 'outline'}
            aria-pressed={only}
            onClick={() => toggle(!only)}
          >
            <Star /> Following · {s.follows.length}
          </Button>
        </div>
      </div>
      <h3>{companies.length} companies</h3>
      {!companies.length && <p>No matching companies. Try a different search or discover jobs first.</p>}
      <div className="form-grid">
        {companies.slice(0, limit).map(({ company, board, jobs, tags, places, follow }) => (
          <section key={company} className="panel inset stack">
            <div className="row between">
              <h3>
                <Building2 size={17} /> {company}
              </h3>
              <Button
                variant="outline"
                aria-pressed={follow}
                disabled={busy}
                onClick={() => mutate('follow', { company, follow: !follow }).catch(() => {})}
              >
                {follow ? (
                  <>
                    <Check /> Following
                  </>
                ) : (
                  'Follow'
                )}
              </Button>
            </div>
            <small>
              {[board?.type, jobs.length + ' listings', ...places.slice(0, 3)]
                .filter(Boolean)
                .join(' · ')}
            </small>
            <div className="tags">
              {tags.slice(0, 5).map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            {jobs[0] && (
              <Button variant="ghost" onClick={() => preview(jobs[0])}>
                {jobs[0].data.title} · {jobs[0].analysis?.score ?? '—'}% <ArrowUpRight />
              </Button>
            )}
            <div className="row wrapline">
              <Button variant="outline" onClick={() => go('/jobs?q=' + encodeURIComponent(company))}>
                View jobs
              </Button>
              {board && (
                <>
                  <a target="_blank" rel="noreferrer" href={board.link}>
                    Careers ↗
                  </a>
                  <Button
                    disabled={busy}
                    onClick={async () => {
                      try {
                        const r = await mutate<{ added: number }>('discover', { source: board.name });
                        toast.success(r.added + ' new listings');
                      } catch {}
                    }}
                  >
                    Refresh board
                  </Button>
                </>
              )}
            </div>
          </section>
        ))}
      </div>
      {companies.length > limit && (
        <Button variant="outline" onClick={() => more(limit + 12)}>
          Show more
        </Button>
      )}
    </div>
  );
}
function suggest(s: State, h: Header) {
  const text = (h.subject + ' ' + h.sender).toLowerCase();
  const matches = s.items.filter(
    (i) => i.status !== 'Cancelled' && text.includes(jobOf(s, i).data.company.toLowerCase()),
  );
  const exact = matches.filter((i) => text.includes(jobOf(s, i).data.title.toLowerCase()));
  if (exact.length === 1) return exact[0].id;
  return matches.length === 1 ? matches[0].id : '';
}
function MailRow({ header, record }: { header: Header; record?: State['mail'][number] }) {
  const { s, mutate, busy, go } = useWorkspace();
  const [item, pick] = useState(record ? record.item || '' : suggest(s, header));
  const selected = s.items.find((i) => i.id === item);
  const job = selected ? jobOf(s, selected) : undefined;
  const [date, setDate] = useState(record?.follow_up?.slice(0, 10) || '');
  const [draft, write] = useState('');
  return (
    <article className="panel inset stack">
      <div className="row between wrapline">
        <small>
          {record?.kind || 'Preview'} · {when(header.received)}
        </small>
        {record?.follow_up && <strong>Follow up {when(record.follow_up)}</strong>}
      </div>
      <h3>{header.subject}</h3>
      <p>{header.sender}</p>
      <label>
        Linked application
        <select
          aria-label="Linked application"
          value={item}
          onChange={(e) => {
            pick(e.target.value);
            write('');
          }}
        >
          <option value="">Unassigned</option>
          {s.items.map((i) => (
            <option key={i.id} value={i.id}>
              {jobOf(s, i).data.company} · {jobOf(s, i).data.title}
            </option>
          ))}
        </select>
      </label>
      {record && <Field type="date" name="Follow-up date" value={date} onChange={setDate} />}
      <div className="row wrapline">
        <Button
          disabled={busy}
          onClick={() =>
            mutate(
              'mail',
              record
                ? {
                    id: record.id,
                    item,
                    followUp: date ? new Date(date + 'T09:00').toISOString() : null,
                  }
                : { ...header, item },
              'Inbox updated',
            ).catch(() => {})
          }
        >
          {record ? 'Save changes' : 'Track message'}
        </Button>
        {record && job && (
          <Button
            variant="outline"
            onClick={() =>
              write(
                `Hello,\n\nI’m following up on my application for ${job.data.title} at ${job.data.company}. ${job.analysis?.matched.length ? 'My background includes ' + job.analysis.matched.slice(0, 3).join(', ') + '. ' : ''}Could you share any updates on next steps?\n\nThank you,\n${s.user.profile.name}`,
              )
            }
          >
            Draft follow-up
          </Button>
        )}
        {record?.kind === 'Interview' && (
          <Button variant="outline" onClick={() => go('/interviews')}>
            Plan interview
          </Button>
        )}
        {record && (
          <Button
            variant="ghost"
            onClick={() => {
              if (confirm('Remove this saved header from AutoApply? Gmail will be unchanged.'))
                void mutate('mail', { id: record.id, remove: true }).catch(() => {});
            }}
          >
            Remove
          </Button>
        )}
      </div>
      {draft && (
        <>
          <Field area name="Follow-up draft" value={draft} onChange={write} />
          <div className="row wrapline">
            <Button size="sm" asChild>
              <a
                href={
                  'https://mail.google.com/mail/?' +
                  new URLSearchParams({
                    view: 'cm',
                    fs: '1',
                    to: (header.sender.match(/<([^>]+)>/)?.[1] || header.sender).replace(/invalid$/i, ''),
                    su: 'Re: ' + header.subject,
                    body: draft,
                  }).toString()
                }
                target="_blank"
                rel="noreferrer noopener"
              >
                Open in Gmail ↗
              </a>
            </Button>
            <Button variant="outline" size="sm" onClick={() => copy(draft)}>
              Copy draft
            </Button>
          </div>
        </>
      )}
    </article>
  );
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied');
  } catch {
    toast.error('Clipboard unavailable. Select the text to copy it.');
  }
}
function CareerInbox() {
  const { s, mutate, busy } = useWorkspace();
  const [headers, set] = useState<Header[]>([]),
    [loading, load] = useState(false),
    [ready, enable] = useState(false);
  const [sender, from] = useState(''),
    [subject, title] = useState(''),
    [query, search] = useState('');
  const previews = headers.filter((h) => !s.mail.some((m) => m.key === h.key));
  const messages = s.mail.filter((m) =>
    [m.subject, m.sender, m.kind].join(' ').toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="stack">
      <section className="panel inset stack">
        <h2>
          <Inbox size={20} /> Career inbox
        </h2>
        <p>
          Track confirmations, recruiter messages, assessments and interviews. Check suggested links
          before saving. Your application status stays under your control.
        </p>
        {s.user.demo ? (
          <Button
            variant="outline"
            onClick={() =>
              set(
                s.items
                  .slice(0, 3)
                  .map((i, k) => ({
                    key: 'example-' + i.id,
                    sender: 'Hiring team <hiring@example.invalid>',
                    subject:
                      ['Interview invitation', 'Application received', 'Technical assessment'][k] +
                      ' · ' +
                      jobOf(s, i).data.company +
                      ' · ' +
                      jobOf(s, i).data.title,
                    received: new Date().toISOString(),
                  })),
              )
            }
          >
            Preview sample messages
          </Button>
        ) : s.gmailClient ? (
          <>
            <Script
              src="https://accounts.google.com/gsi/client"
              onReady={() => enable(true)}
              onError={() => toast.error('Google sign-in unavailable')}
            />
            <p>
              Google will request read-only Gmail access. Preview up to 15 recent hiring emails from the
              past 30 days. Only the headers you choose are saved here. No email is sent.
            </p>
            <Button
              disabled={!ready || loading}
              onClick={async () => {
                load(true);
                try {
                  const result = await gmail(s.gmailClient);
                  set(result);
                  toast.success(result.length + ' messages found');
                } catch (e) {
                  toast.error((e as Error).message);
                } finally {
                  load(false);
                }
              }}
            >
              {loading ? 'Checking…' : 'Preview Gmail messages'}
            </Button>
          </>
        ) : (
          <p>Gmail has not been configured. Add an update manually below.</p>
        )}
        <details>
          <summary>Add a message manually</summary>
          <div className="stack">
            <Field name="From" value={sender} onChange={from} />
            <Field name="Subject" value={subject} onChange={title} />
            <Button
              disabled={!sender.trim() || !subject.trim() || busy}
              onClick={async () => {
                try {
                  await mutate('mail', {
                    sender,
                    subject,
                    key: crypto.randomUUID(),
                    received: new Date().toISOString(),
                  });
                  from('');
                  title('');
                } catch {}
              }}
            >
              Save message
            </Button>
          </div>
        </details>
      </section>
      {headers.length > 0 && (
        <>
          <div className="row between">
            <h3>Unsaved previews · {previews.length}</h3>
            <Button variant="ghost" onClick={() => set([])}>
              Clear previews
            </Button>
          </div>
          {previews.map((h) => (
            <MailRow key={h.key} header={h} />
          ))}
        </>
      )}
      <input
        type="search"
        aria-label="Search tracked messages"
        placeholder="Search tracked messages"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <h3>Tracked · {messages.length}</h3>
      {!messages.length && <p>No tracked messages here yet.</p>}
      {messages.map((m) => (
        <MailRow key={m.id} header={m} record={m} />
      ))}
    </div>
  );
}
function Copilot() {
  const { s } = useWorkspace();
  const { name, email, phone, linkedin, github, portfolio } = s.user.profile;
  const values = { name, email, phone, linkedin, github, portfolio };
  return (
    <section className="panel inset stack">
      <h2>Application Copilot</h2>
      <p>
        Review your contact details before copying them. Use the AutoApply extension on a supported
        application page to fill empty fields. You review and submit the form yourself.
      </p>
      {Object.entries(values)
        .filter(([, v]) => v)
        .map(([key, value]) => (
          <div className="row between wrapline" key={key}>
            <div>
              <small>{key}</small>
              <p>{value}</p>
            </div>
            <Button variant="ghost" onClick={() => copy(value)}>
              <Clipboard /> Copy
            </Button>
          </div>
        ))}
      <Button onClick={() => copy(JSON.stringify(values))}>Copy details for extension</Button>
      <h3>Use in Chrome or Edge</h3>
      <p>
        Copy the details above. Open the application page on Greenhouse or Lever. Choose the extension,
        paste your details, then select Fill empty fields. Clear your clipboard when finished.
      </p>
      <a href="/autoapply-copilot.zip" download>
        Download extension ZIP ↓
      </a>
      <small>
        Extract the ZIP. In Manage extensions, enable Developer mode and choose Load unpacked. Select the
        extracted folder containing manifest.json.
      </small>
    </section>
  );
}
export function Career({ path }: { path: string }) {
  return (
    <div className="career">
      {path === 'companies' ? <Companies /> : path === 'inbox' ? <CareerInbox /> : <Copilot />}
    </div>
  );
}
