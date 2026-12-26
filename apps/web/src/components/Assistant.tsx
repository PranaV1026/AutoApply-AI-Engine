'use client';
import { useState } from 'react';
import { ExternalLink, Mail } from 'lucide-react';
import { useWorkspace } from '@/lib/client';
import { when } from '@/lib/types';
import { Button, Field } from './ui/common';
export function Assistant() {
  const { s, busy, mutate } = useWorkspace();
  const [question, set] = useState('');
  return (
    <div className="stack">
      <section className="panel inset stack">
        <h2>Plan your next step</h2>
        <p>
          {s.localDrafts
            ? 'Local coaching uses rules and your current matches.'
            : 'AI coaching shares your question, skills, goals and a summary of your matches and progress with the model provider.'}{' '}
          Suggestions can be wrong. Keep personal details out of your question.
        </p>
        <div className="chip-row" aria-label="Suggested questions">
          {[
            'Which skills should I practice for backend interviews?',
            'How can I improve my résumé summary?',
            'Which roles should I prioritize this week?',
          ].map((prompt) => (
            <button key={prompt} type="button" className="chip" onClick={() => set(prompt)}>
              {prompt}
            </button>
          ))}
        </div>
        <Field
          area
          name="Career question"
          placeholder="Which skills should I practice for backend interviews?"
          value={question}
          onChange={set}
        />
        <Button
          disabled={busy || question.trim().length < 3 || question.length > 800}
          onClick={() =>
            void mutate('assistant', { question }, 'Suggestion saved')
              .then(() => set(''))
              .catch(() => {})
          }
        >
          Get suggestion
        </Button>
      </section>
      {!s.assistance.length && <p>Ask a question to start your history.</p>}
      {s.assistance.map((a) => (
        <article className="panel inset stack" style={{ overflowWrap: 'anywhere' }} key={a.id}>
          <small>{when(a.created_at)}</small>
          <h3>{a.question}</h3>
          <p style={{ whiteSpace: 'pre-wrap' }}>{a.answer}</p>
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => void mutate('assistant', { remove: a.id }, 'Entry removed').catch(() => {})}
          >
            Remove entry
          </Button>
        </article>
      ))}
    </div>
  );
}
const kinds = ['Application', 'Referral request', 'Follow-up'];
export function Outreach() {
  const { s, busy, mutate, go } = useWorkspace();
  const [id, choose] = useState(s.jobs[0]?.id || ''),
    [kind, pick] = useState(kinds[0]),
    [body, edit] = useState(''),
    [email, setEmail] = useState(''),
    [source, setSource] = useState(''),
    [document, attach] = useState(''),
    [due, schedule] = useState(''),
    [confirmed, confirm] = useState(false);
  const job = s.jobs.find((j) => j.id === id);
  if (!job)
    return (
      <section className="panel inset stack">
        <p>Import a job before drafting a message.</p>
        <Button onClick={() => go('jobs')}>Discover jobs</Button>
      </section>
    );
  const line =
    kind === 'Application'
      ? 'I am interested in applying for'
      : kind === 'Referral request'
        ? 'Would you be open to discussing a referral for'
        : 'I am following up about';
  const draft =
    'Hello ' +
    job.data.company +
    ' team,\n\n' +
    line +
    ' the ' +
    job.data.title +
    ' role' +
    (kind === 'Referral request' ? '?' : '.') +
    (s.user.profile.skills
      ? ' My skills include ' + s.user.profile.skills.split(',').slice(0, 3).join(', ') + '.'
      : '') +
    '\n\nThank you for your time,\n' +
    (s.user.profile.name || '');
  return (
    <div className="stack">
      <form
        className="panel inset stack"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await mutate(
              'outreach',
              {
                email,
                source,
                job: id,
                kind,
                body: body || draft,
                document,
                due: due ? new Date(due).toISOString() : null,
                publicContact: confirmed,
              },
              'Draft saved',
            );
            confirm(false);
          } catch {}
        }}
      >
        <h2>Write to a hiring team</h2>
        <p>
          Use a published hiring address and respect contact preferences. Review and send in your own
          mail app. AutoApply saves drafts only. Saving the same message type for this job and contact
          replaces the previous draft.
        </p>
        <label className="field">
          Job
          <select
            value={id}
            onChange={(e) => {
              choose(e.target.value);
              edit('');
              attach('');
              setEmail('');
              setSource('');
              confirm(false);
            }}
          >
            {s.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.data.title} · {j.data.company}
              </option>
            ))}
          </select>
        </label>
        <Field
          name="Message type"
          options={kinds}
          value={kind}
          onChange={(k) => {
            pick(k);
            edit('');
          }}
        />
        <Field
          required
          name="Hiring email"
          type="email"
          value={email}
          onChange={(v) => {
            setEmail(v);
            confirm(false);
          }}
        />
        <Field
          required
          name="Public source"
          type="url"
          value={source}
          onChange={(v) => {
            setSource(v);
            confirm(false);
          }}
        />
        <Field name="Message" area value={body || draft} onChange={edit} />
        <label className="field">
          Résumé to include manually
          <select value={document} onChange={(e) => attach(e.target.value)}>
            <option value="">None</option>
            {s.documents
              .filter((d) => d.kind === 'resume')
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
          </select>
        </label>
        <Field name="Follow-up reminder (local)" type="datetime-local" value={due} onChange={schedule} />
        <label>
          <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} /> I
          verified this address is published for hiring
        </label>
        <Button type="submit" disabled={busy || !confirmed}>
          Save draft
        </Button>
      </form>
      <h2>Saved drafts</h2>
      {!s.outreach.length && <p>No drafts saved yet.</p>}
      {s.outreach.map((d) => {
        const c = s.contacts.find((x) => x.id === d.contact);
        if (!c) return null;
        return (
          <article className="panel inset stack" key={d.id} style={{ overflowWrap: 'anywhere' }}>
            <h3>
              {d.kind} · {c.company}
            </h3>
            <small>
              {c.email} {d.due_at && !c.suppressed && ' · Review ' + when(d.due_at)}
            </small>
            {c.suppressed ? (
              <p>Do not contact</p>
            ) : (
              <>
                <p style={{ whiteSpace: 'pre-wrap' }}>{d.body}</p>
                {d.document && <a href={'/api/portal/pdf/' + d.document}>Download résumé</a>}
                <div className="row wrapline">
                  <Button size="sm" asChild>
                    <a
                      href={
                        'https://mail.google.com/mail/?' +
                        new URLSearchParams({
                          view: 'cm',
                          fs: '1',
                          to: c.email,
                          su: `${d.kind} — ${c.company}`,
                          body: d.body,
                        }).toString()
                      }
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      <Mail size={14} /> Open in Gmail <ExternalLink size={12} />
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <a
                      href={`mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(`${d.kind} — ${c.company}`)}&body=${encodeURIComponent(d.body)}`}
                    >
                      Mail app
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      choose(d.job);
                      pick(d.kind);
                      edit(d.body);
                      setEmail(c.email);
                      setSource(c.source);
                      attach(d.document || '');
                      const date = new Date(d.due_at || 0);
                      schedule(
                        d.due_at
                          ? new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                          : '',
                      );
                      confirm(false);
                      window.scrollTo(0, 0);
                    }}
                  >
                    Edit draft
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('Block all future drafts and reminders for this contact?'))
                        void mutate('outreach', { suppress: c.id }, 'Contact blocked').catch(() => {});
                    }}
                  >
                    Block contact
                  </Button>
                </div>
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}
