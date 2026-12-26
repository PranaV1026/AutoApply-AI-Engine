'use client';
import { useState } from 'react';
import { ExternalLink, FileText, History, Mail, Sparkles } from 'lucide-react';
import { useWorkspace } from '@/lib/client';
import { type Job, when } from '@/lib/types';
import { Badge, Button, Mark, Match } from './ui/common';

type Tab = 'overview' | 'documents' | 'apply' | 'history';

export function JobWorkspace({ job }: { job: Job }) {
  const { s, mutate, busy, prepare, edit } = useWorkspace();
  const [tab, setTab] = useState<Tab>('overview');

  const item = s.items.find((i) => i.job === job.id && i.status !== 'Cancelled');
  const docs = s.documents.filter((d) => d.job === job.id);
  const events = s.events.filter((e) => item && e.item === item.id);
  const { title, company, location, mode, salary, source, url, description } = job.data;

  const subject = encodeURIComponent(`Application for ${title} — ${s.user.profile.name || ''}`);
  const body = encodeURIComponent(
    `Hello ${company} hiring team,\n\nI am writing to express my interest in the ${title} role.\n\nBest regards,\n${s.user.profile.name || ''}`,
  );
  const mailtoHref = `mailto:?subject=${subject}&body=${body}`;
  const gmailHref = `https://mail.google.com/mail/?view=cm&fs=1&su=${subject}&body=${body}`;

  return (
    <div className="stack" style={{ minWidth: 0, maxWidth: '100%', overflowX: 'hidden' }}>
      <div className="row between wrapline" style={{ gap: 12, minWidth: 0 }}>
        <div className="row" style={{ gap: 12, minWidth: 0, flex: '1 1 220px' }}>
          <Mark company={company} />
          <div className="stack" style={{ gap: 2, minWidth: 0, flex: 1 }}>
            <h2 style={{ margin: 0, overflowWrap: 'anywhere' }}>{title}</h2>
            <small style={{ overflowWrap: 'anywhere' }}>
              {company} · {mode === 'Remote' ? 'Remote' : location || 'Unspecified'}
              {salary ? ` · ₹${salary} LPA` : ''} · {source}
            </small>
          </div>
        </div>
        <div className="row wrapline" style={{ gap: 8, flexShrink: 0 }}>
          {item ? <Badge value={item.status} /> : <Match score={job.analysis?.score} />}
          {url && (
            <Button variant="outline" asChild>
              <a href={url} target="_blank" rel="noreferrer">
                Apply <ExternalLink size={14} />
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="tabs" role="tablist" style={{ flexWrap: 'wrap', maxWidth: '100%' }}>
        {(
          [
            ['overview', 'Overview & Match', Sparkles],
            ['documents', 'Documents', FileText],
            ['apply', 'Apply & Email', Mail],
            ['history', 'History', History],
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

      {tab === 'overview' && (
        <div className="stack">
          {(() => {
            const salaries = s.jobs
              .map((j) => Number(j.data.salary))
              .filter((v) => Number.isFinite(v) && v > 0)
              .sort((a, b) => a - b);
            if (!salaries.length) return null;
            const min = salaries[0];
            const max = salaries[salaries.length - 1];
            const mid = Math.floor(salaries.length / 2);
            const median =
              salaries.length % 2 === 0
                ? Math.round(((salaries[mid - 1] + salaries[mid]) / 2) * 10) / 10
                : salaries[mid];
            const current = Number(salary);
            const hasCurrent = Number.isFinite(current) && current > 0;
            const diff = hasCurrent ? Math.round((current - median) * 10) / 10 : 0;
            const pct =
              hasCurrent && max > min
                ? Math.max(0, Math.min(100, ((current - min) / (max - min)) * 100))
                : 50;
            return (
              <div className="panel inset stack">
                <div className="row between wrapline" style={{ gap: 8 }}>
                  <strong>Salary Insights ({salaries.length} jobs)</strong>
                  {hasCurrent ? (
                    <span className={'pill ' + (diff > 0 ? 'green' : diff < 0 ? 'amber' : 'violet')}>
                      {diff > 0
                        ? `Above median (+₹${diff} LPA)`
                        : diff < 0
                          ? `Below median (-₹${Math.abs(diff)} LPA)`
                          : 'At market median'}
                    </span>
                  ) : (
                    <span className="pill">Salary not listed for this role</span>
                  )}
                </div>
                <div className="row between wrapline" style={{ gap: 12, fontSize: 13 }}>
                  <span>Min: <strong>₹{min} LPA</strong></span>
                  <span>Median: <strong>₹{median} LPA</strong></span>
                  <span>Max: <strong>₹{max} LPA</strong></span>
                </div>
                {hasCurrent && max > min && (
                  <div style={{ position: 'relative', height: 8, borderRadius: 999, background: 'var(--line)' }}>
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: `${pct}%`,
                        borderRadius: 999,
                        background: 'var(--primary)',
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })()}
          {job.analysis ? (
            <div className="panel inset stack">
              <div className="row between">
                <strong>AI Match Breakdown</strong>
                <Match score={job.analysis.score} />
              </div>
              {job.analysis.matched.length > 0 && (
                <div className="tags">
                  {job.analysis.matched.map((sk) => (
                    <span key={sk} className="pill green">
                      {sk}
                    </span>
                  ))}
                </div>
              )}
              {job.analysis.missing.length > 0 && (
                <div className="tags">
                  {job.analysis.missing.map((sk) => (
                    <span key={sk} className="pill amber">
                      Missing: {sk}
                    </span>
                  ))}
                </div>
              )}
              {job.analysis.advice && <p style={{ margin: 0 }}>{job.analysis.advice}</p>}
            </div>
          ) : (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => mutate('analyze', { jobs: [job.id] }, 'Job analyzed')}
            >
              <Sparkles size={14} /> Analyze match
            </Button>
          )}
          <div className="panel inset">
            <h3 style={{ marginTop: 0 }}>Job description</h3>
            <p className="pre" style={{ margin: 0 }}>
              {description}
            </p>
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="stack">
          <div className="row wrapline" style={{ gap: 8 }}>
            <Button
              disabled={busy}
              onClick={() => mutate('generate', { job: job.id, kind: 'resume' }, 'Tailored résumé generated')}
            >
              <FileText size={14} /> Generate tailored résumé
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => mutate('generate', { job: job.id, kind: 'letter' }, 'Cover letter generated')}
            >
              <Mail size={14} /> Generate cover letter
            </Button>
          </div>
          {!docs.length ? (
            <p className="empty">No tailored documents created for this job yet.</p>
          ) : (
            docs.map((d) => (
              <div className="panel pad row between wrapline" key={d.id}>
                <div>
                  <strong>{d.title}</strong>
                  <br />
                  <small>
                    {d.kind === 'letter' ? 'Cover letter' : 'Résumé'} · {d.template} · Updated {when(d.updated_at)}
                  </small>
                </div>
                <Button variant="outline" onClick={() => edit(d)}>
                  Edit &amp; Preview
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'apply' && (
        <div className="panel inset stack">
          <p style={{ margin: 0 }}>
            Review your tailored documents, then prepare a batch or apply directly on the employer site.
          </p>
          <div className="row wrapline" style={{ gap: 8 }}>
            {!item && (
              <Button disabled={busy} onClick={() => prepare([job.id])}>
                Prepare application
              </Button>
            )}
            {url && (
              <Button variant="outline" asChild>
                <a href={url} target="_blank" rel="noreferrer">
                  Open original listing <ExternalLink size={14} />
                </a>
              </Button>
            )}
            <Button variant="outline" asChild>
              <a href={gmailHref} target="_blank" rel="noreferrer">
                Draft in Gmail <ExternalLink size={14} />
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={mailtoHref}>Open mail app</a>
            </Button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="panel inset stack">
          {item ? (
            <p style={{ margin: 0 }}>
              Status: <strong>{item.status}</strong> · Updated {when(item.updated_at)}
            </p>
          ) : (
            <p className="empty">No application activity recorded for this job yet.</p>
          )}
          {events.map((ev) => (
            <div key={ev.id}>
              <strong>{ev.kind}</strong> · <small>{when(ev.created_at)}</small>
              <p style={{ margin: 0 }}>{ev.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
