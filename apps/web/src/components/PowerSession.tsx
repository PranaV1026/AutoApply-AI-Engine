'use client';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Flame, Sparkles, Timer } from 'lucide-react';
import { useWorkspace } from '@/lib/client';
import { pending, prospects, sent } from '@/lib/types';
import { Button, Mark, Match } from './ui/common';

export function PowerSession() {
  const { s, mutate, busy, prepare, go } = useWorkspace();
  const topJobs = prospects(s).slice(0, 5);
  const waitingReview = pending(s);
  const completed = s.items.filter(sent).length;

  return (
    <div className="stack">
      <section className="panel inset stack">
        <div className="row between wrapline" style={{ gap: 12 }}>
          <div className="row" style={{ gap: 10, minWidth: 0, flex: '1 1 220px', alignItems: 'flex-start' }}>
            <Flame size={20} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: 2 }} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <h2 style={{ margin: 0, overflowWrap: 'break-word', wordBreak: 'normal' }}>
                15-Minute Power Session
              </h2>
              <p style={{ margin: '4px 0 0', overflowWrap: 'break-word', wordBreak: 'normal' }}>
                Focused daily workflow: pick top matches, prepare tailored docs, and approve in one sitting.
              </p>
            </div>
          </div>
          <span className="pill violet" style={{ flexShrink: 0 }}>
            <Timer size={13} /> {completed} applied
          </span>
        </div>
      </section>

      <section className="panel inset stack">
        <div className="row between wrapline">
          <h3>1. Top Matches Today ({topJobs.length})</h3>
          {topJobs.length > 0 && (
            <Button
              disabled={busy}
              onClick={() => prepare(topJobs.slice(0, 3).map((j) => j.id))}
            >
              <Sparkles size={15} /> Prepare top {Math.min(3, topJobs.length)}
            </Button>
          )}
        </div>
        {!topJobs.length ? (
          <p className="empty">
            No new matches queued. <Link href="/jobs">Discover or import jobs</Link> to get started.
          </p>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {topJobs.map((j) => (
              <div className="panel pad row between wrapline" key={j.id} style={{ gap: 10 }}>
                <div className="row grow" style={{ gap: 10 }}>
                  <Mark company={j.data.company} />
                  <div className="stack" style={{ gap: 2 }}>
                    <strong>{j.data.title}</strong>
                    <small>
                      {j.data.company} · {j.data.mode === 'Remote' ? 'Remote' : j.data.location || 'Unspecified'}
                    </small>
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <Match score={j.analysis?.score} />
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => mutate('mark', { jobs: [j.id], saved: !j.saved }, j.saved ? 'Removed' : 'Saved')}
                  >
                    {j.saved ? 'Saved' : 'Save'}
                  </Button>
                  <Button disabled={busy} onClick={() => prepare([j.id])}>
                    Prepare <ArrowRight size={14} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel inset stack">
        <div className="row between wrapline">
          <h3>2. Ready for Review ({waitingReview.length})</h3>
          <Button variant="outline" onClick={() => go('/applications/review')}>
            Open review queue <ArrowRight size={14} />
          </Button>
        </div>
        {!waitingReview.length ? (
          <p className="empty">
            <CheckCircle2 size={16} /> No applications waiting for approval right now.
          </p>
        ) : (
          <p style={{ margin: 0 }}>
            You have <strong>{waitingReview.length}</strong> prepared application
            {waitingReview.length === 1 ? '' : 's'} ready to review and approve.
          </p>
        )}
      </section>
    </div>
  );
}
