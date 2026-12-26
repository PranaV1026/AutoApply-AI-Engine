'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Mail,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/lib/client';
import { type Item, day, jobOf, when, matches } from '@/lib/types';
import { Button, Badge, Field, Mark, Match, Modal } from './ui/common';
import { AnimatedBar, ConfettiBurst, ScoreRing } from './ui/motion';

const manual = [
  'Saved',
  'Needs User Action',
  'Submitted manually',
  'Under Review',
  'Response received',
  'Assessment',
  'Interview completed',
  'Interview',
  'Offer',
  'Rejected',
  'Withdrawn',
];
const fixed = ['Preparing', 'Pending Review', 'Applying', 'Failed', 'Cancelled'];

export function Review() {
  const { s, go, mutate, busy, edit } = useWorkspace(),
    search = useSearchParams();
  const batch = s.batches.find((b) => b.id === search.get('batch')) || s.batches[0];
  const [checked, set] = useState<string[]>([]),
    [confirm, show] = useState(false),
    [answer, ask] = useState<Item>(),
    [response, write] = useState(''),
    [cancel, remove] = useState<string[]>([]),
    [confetti, setConfetti] = useState(0);

  if (!batch)
    return (
      <div className="panel inset stack">
        <p>Select jobs in Discover Jobs to prepare your first batch.</p>
        <Link href="/jobs">Discover jobs</Link>
      </div>
    );

  const rows = s.items
    .filter((i) => i.batch === batch.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const ready = rows.filter((i) => i.status === 'Pending Review'),
    active = rows.filter((i) => ['Preparing', 'Applying'].includes(i.status)),
    failed = rows.filter((i) => i.status === 'Failed'),
    cancelled = rows.filter((i) => i.status === 'Cancelled'),
    submittedCount = rows.filter((i) => i.receipt || i.submitted_at || i.manual_at).length,
    preparedCount = rows.filter((i) => i.resume).length;
  const chosen = ready.filter((i) => checked.includes(i.id));
  const controls = (action: string, items?: string[], extra?: object) =>
    mutate('batch', { action, batch: batch.id, items, ...extra }, 'Batch updated');
  const doc = (id: string | undefined) => s.documents.find((d) => d.id === id);
  const readyToSubmit = (i: Item) => !jobOf(s, i).data.question || !!i.answers;
  const removable = rows.filter(
    (i) =>
      ['Preparing', 'Pending Review', 'Failed'].includes(i.status) ||
      (i.status === 'Applying' && !i.active),
  );

  const steps = [
    { label: 'Total', count: rows.length, state: 'done' },
    {
      label: 'Preparing',
      count: active.filter((i) => i.status === 'Preparing').length,
      state: active.some((i) => i.status === 'Preparing') ? 'active' : preparedCount > 0 ? 'done' : '',
    },
    {
      label: 'Review',
      count: ready.length,
      state: ready.length > 0 ? 'active' : submittedCount > 0 ? 'done' : '',
    },
    {
      label: 'Sending',
      count: active.filter((i) => i.status === 'Applying').length,
      state: active.some((i) => i.status === 'Applying') ? 'active' : submittedCount > 0 ? 'done' : '',
    },
    {
      label: 'Submitted',
      count: submittedCount,
      state: submittedCount > 0 ? 'done' : '',
    },
  ];

  return (
    <div className="stack">
      <ConfettiBurst trigger={confetti} />
      <div className="row between wrapline">
        <select
          aria-label="Application batch"
          onChange={(e) => {
            set([]);
            go('/applications/review?batch=' + e.target.value);
          }}
          value={batch.id}
        >
          {s.batches.map((b, i) => (
            <option value={b.id} key={b.id}>
              Batch {s.batches.length - i} · {when(b.created_at)}
            </option>
          ))}
        </select>
        <div className="row wrapline">
          {active.length > 0 && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => controls(batch.paused ? 'resume' : 'pause')}
            >
              {batch.paused ? (
                <>
                  <Play />
                  Resume
                </>
              ) : (
                <>
                  <Pause />
                  Pause
                </>
              )}
            </Button>
          )}
          {!!failed.length && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                controls(
                  'retry',
                  failed.map((i) => i.id),
                )
              }
            >
              <RotateCcw />
              Retry failed
            </Button>
          )}
          {!!removable.length && (
            <Button variant="ghost" onClick={() => remove(removable.map((i) => i.id))}>
              Cancel pending
            </Button>
          )}
        </div>
      </div>

      <div className="panel inset stack">
        <div className="row between">
          <h2>
            {batch.paused
              ? 'Paused'
              : active.length
                ? 'Processing applications'
                : ready.length
                  ? 'Review your documents'
                  : 'Batch summary'}
          </h2>
          <strong className="tabular-nums">{rows.length} total</strong>
        </div>
        <div className="pipeline" aria-label="Batch progress stages">
          {steps.map((st) => (
            <div key={st.label} className={'pipeline-step ' + st.state}>
              <b>{st.count}</b>
              <span>{st.label}</span>
            </div>
          ))}
        </div>
        <AnimatedBar
          max={Math.max(1, rows.length)}
          value={rows.length - active.length}
          tone={active.length ? 'violet' : 'green'}
          height={8}
        />
        <div className="tags">
          {Object.entries({
            Processing: active.filter((i) => i.active).length,
            Remaining: active.length,
            Prepared: preparedCount,
            'Pending review': ready.length,
            Submitted: rows.filter((i) => i.receipt).length,
            Manual: rows.filter((i) => i.method === 'Manual').length,
            Failed: failed.length,
            Cancelled: cancelled.length,
          }).map(([k, n]) => (
            <span key={k}>
              {k} · {n}
            </span>
          ))}
        </div>
        {!s.online && !!active.length && <p role="alert">The worker is offline. Your batch is saved.</p>}
        {s.user.demo && (
          <p className="notice">
            Demo mode · Submissions are simulated. No employers will be contacted.
          </p>
        )}
      </div>

      {!!ready.length && (
        <label className="row">
          <input
            type="checkbox"
            checked={chosen.length > 0 && chosen.length === ready.filter(readyToSubmit).length}
            onChange={(e) => set(e.target.checked ? ready.filter(readyToSubmit).map((i) => i.id) : [])}
          />
          Select all ready applications
        </label>
      )}

      <div className="panel">
        {rows.map((i) => {
          const job = jobOf(s, i);
          const r = doc(i.resume),
            l = doc(i.letter);
          return (
            <article className="review-row" key={i.id}>
              <div className="row wrapline">
                <input
                  type="checkbox"
                  aria-label={'Approve ' + job.data.title}
                  checked={chosen.includes(i)}
                  disabled={!ready.includes(i) || !readyToSubmit(i)}
                  onChange={(e) =>
                    set(e.target.checked ? [...checked, i.id] : checked.filter((x) => x !== i.id))
                  }
                />
                <Mark company={job.data.company} />
                <span className="grow">
                  <strong>{job.data.title}</strong>
                  <small>
                    {job.data.company} · {i.method}
                  </small>
                </span>
                <Match score={job.analysis?.score} />
                <Badge value={i.status} />
                {removable.includes(i) && (
                  <button
                    aria-label="Remove application"
                    className="icon"
                    onClick={() => remove([i.id])}
                  >
                    <X />
                  </button>
                )}
              </div>
              {i.error && <p className="error">{i.error}</p>}
              {r && l && (
                <div className="row wrapline docs-row">
                  <Button variant="outline" size="sm" onClick={() => edit(r)}>
                    <FileText />
                    Preview résumé
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => edit(l)}>
                    <Mail />
                    Cover letter
                  </Button>
                  {job.data.question && ready.includes(i) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        ask(i);
                        write(i.answers);
                      }}
                    >
                      {i.answers ? 'Edit answer' : 'Answer required'}
                    </Button>
                  )}
                  {job.data.url && (
                    <Button asChild size="sm" variant={i.status === 'Needs User Action' ? 'primary' : 'outline'}>
                      <a href={job.data.url} target="_blank" rel="noreferrer noopener">
                        {i.status === 'Needs User Action' ? 'Finish on employer site' : 'Apply link'}
                        <ExternalLink size={13} />
                      </a>
                    </Button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="floating row between selection">
        <Link href="/applications">View tracker</Link>
        <Button disabled={!chosen.length || busy || batch.paused} onClick={() => show(true)}>
          Approve {chosen.length} applications <ArrowRight />
        </Button>
      </div>

      {confirm && (
        <Modal
          title={s.user.demo ? 'Confirm simulated submissions' : 'Confirm applications'}
          close={() => show(false)}
        >
          <p>
            {s.user.demo
              ? 'This only updates your demo tracker.'
              : 'Partner submissions send both documents and your answers. Manual listings require completion on the employer website.'}
          </p>
          {chosen.map((i) => (
            <div className="panel pad" key={i.id}>
              <strong>
                {jobOf(s, i).data.company} · {jobOf(s, i).data.title}
              </strong>
              <small>
                {i.method} · Résumé — {doc(i.resume)?.title} · Cover letter — {doc(i.letter)?.title}
              </small>
              {i.answers && <p>{i.answers}</p>}
            </div>
          ))}
          <Button
            disabled={busy || !chosen.length}
            onClick={async () => {
              try {
                await controls(
                  'approve',
                  chosen.map((i) => i.id),
                  {
                    confirmed: true,
                    revisions: Object.fromEntries(
                      chosen
                        .flatMap((i) => [doc(i.resume)!, doc(i.letter)!])
                        .map((d) => [d.id, d.updated_at]),
                    ),
                  },
                );
                setConfetti((c) => c + 1);
                set([]);
                show(false);
              } catch {
                show(false);
              }
            }}
          >
            <CheckCircle2 />
            {s.user.demo ? 'Confirm simulation' : 'Confirm and proceed'}
          </Button>
        </Modal>
      )}
      {cancel.length > 0 && (
        <Modal title="Cancel pending applications?" close={() => remove([])}>
          <p>{cancel.length} selected. Completed submissions will stay in your history.</p>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              await controls('cancel', cancel);
              remove([]);
            }}
          >
            Confirm cancellation
          </Button>
        </Modal>
      )}
      {answer && (
        <Modal title="Application question" close={() => ask(undefined)}>
          <Field name={jobOf(s, answer).data.question!} area value={response} onChange={write} />
          <Button
            disabled={!response.trim()}
            onClick={async () => {
              await mutate('item', { id: answer.id, answers: response });
              ask(undefined);
            }}
          >
            Save answer
          </Button>
        </Modal>
      )}
    </div>
  );
}

export function Applications() {
  const { s, mutate, edit } = useWorkspace(),
    params = useSearchParams();
  const [view, mode] = useState('Table'),
    [q, search] = useState(''),
    [status, filter] = useState('All stages'),
    [archived, archive] = useState(false),
    [active, show] = useState(params.get('item') || ''),
    [notes, write] = useState<string>(),
    [sort, order] = useState('Latest'),
    [dragOver, setDragOver] = useState('');

  const items = s.items
    .filter(
      (i) =>
        i.archived === archived &&
        matches(jobOf(s, i), q) &&
        (status === 'All stages' || i.status === status),
    )
    .sort((a, b) =>
      sort === 'Latest'
        ? b.updated_at.localeCompare(a.updated_at)
        : jobOf(s, a).data.company.localeCompare(jobOf(s, b).data.company),
    );
  const current = s.items.find((i) => i.id === active);
  const stages = [...new Set([...s.items.map((i) => i.status), ...manual])];

  function move(i: Item, v: string) {
    if (fixed.includes(i.status) || !manual.includes(v)) {
      toast.error('Open the batch to manage this stage.');
      return;
    }
    if (
      v === 'Submitted manually' &&
      !confirm('Confirm that you completed this application on the employer site?')
    )
      return;
    void mutate(
      'item',
      { id: i.id, status: v, confirmed: v === 'Submitted manually' },
      'Stage updated manually',
    );
  }

  function csv() {
    const values = [
      ['Company', 'Role', 'Source', 'Status', 'Updated', 'Notes'],
      ...items.map((i) => {
        const j = jobOf(s, i);
        return [j.data.company, j.data.title, j.data.source, i.status, i.updated_at, i.notes];
      }),
    ];
    const file = values
      .map((r) =>
        r.map((v) => '"' + (/^\s*[+=@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"').join(','),
      )
      .join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([file], { type: 'text/csv' }));
    a.download = 'applications.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  const row = (i: Item) => {
    const j = jobOf(s, i);
    return (
      <button
        key={i.id}
        className="app-row"
        onClick={() => {
          show(i.id);
          write(undefined);
        }}
        draggable={!fixed.includes(i.status)}
        onDragStart={(e) => e.dataTransfer.setData('text/plain', i.id)}
      >
        <div className="row">
          <Mark company={j.data.company} />
          <div>
            <strong>{j.data.company}</strong>
            <small>{j.data.title}</small>
          </div>
        </div>
        <small>{day(i.updated_at)}</small>
        <Badge value={i.status} />
      </button>
    );
  };

  return (
    <div className="stack">
      <div className="row between wrapline">
        <div className="tabs">
          {['Table', 'Kanban', 'Timeline'].map((v) => (
            <button key={v} className={v === view ? 'active' : ''} onClick={() => mode(v)}>
              {v}
            </button>
          ))}
        </div>
        <Button variant="outline" onClick={csv}>
          <Download />
          Export CSV
        </Button>
      </div>
      <div className="row wrapline">
        <input
          className="grow"
          aria-label="Search applications"
          placeholder="Search applications"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select value={status} aria-label="Filter by stage" onChange={(e) => filter(e.target.value)}>
          {['All stages', ...stages].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => order(e.target.value)} aria-label="Sort">
          <option>Latest</option>
          <option>Company</option>
        </select>
        <Button variant={archived ? 'primary' : 'outline'} onClick={() => archive(!archived)}>
          <Archive />
          Archived
        </Button>
      </div>
      {!items.length ? (
        <div className="panel empty">No applications match this view.</div>
      ) : view === 'Kanban' ? (
        <div className="kanban">
          {stages.map((k) => {
            const colItems = items.filter((i) => i.status === k);
            return (
              <div
                className={'column ' + (dragOver === k ? 'drop-over' : '')}
                key={k}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(k);
                }}
                onDragLeave={() => setDragOver('')}
                onDrop={(e) => {
                  setDragOver('');
                  const i = items.find((x) => x.id === e.dataTransfer.getData('text/plain'));
                  if (i) move(i, k);
                }}
              >
                <div className="column-head">
                  <h3 style={{ fontSize: 13.5 }}>{k}</h3>
                  <span className="column-count tabular-nums">{colItems.length}</span>
                </div>
                {colItems.map(row)}
                {!colItems.length && (
                  <small style={{ padding: '16px 4px', textAlign: 'center' }}>Drop here</small>
                )}
              </div>
            );
          })}
        </div>
      ) : view === 'Timeline' ? (
        <div className="timeline">
          {s.events
            .filter((e) => items.some((i) => i.id === e.item))
            .map((e) => (
              <button
                key={e.id}
                className="spotlight-card"
                onClick={() => {
                  show(e.item!);
                  write(undefined);
                }}
              >
                <small>{when(e.created_at)}</small>
                <strong>{e.kind}</strong>
                <p style={{ margin: '4px 0 0' }}>{e.message}</p>
              </button>
            ))}
        </div>
      ) : (
        <div className="panel">
          <div className="app-row headers">
            <span>Company &amp; role</span>
            <span>Updated</span>
            <span>Stage</span>
          </div>
          {items.map(row)}
        </div>
      )}
      {current && (
        <Modal title={jobOf(s, current).data.company} close={() => show('')}>
          <div className="row between">
            <div>
              <h3>{jobOf(s, current).data.title}</h3>
              <div className="tags" style={{ marginTop: 8 }}>
                <Badge value={current.status} />
                <span>{jobOf(s, current).data.source}</span>
              </div>
            </div>
            <ScoreRing score={jobOf(s, current).analysis?.score} size={62} stroke={6} />
          </div>
          <small>
            {current.method === 'Demo'
              ? 'Simulation'
              : current.receipt
                ? 'Partner confirmed'
                : current.manual_at
                  ? 'User confirmed'
                  : current.status === 'Submission Unverified'
                    ? 'Check provider receipt'
                    : 'No confirmed submission'}{' '}
            · Created {when(current.created_at)} · Submitted {when(current.submitted_at)}
          </small>
          <div className="row wrapline">
            <Link href={'/applications/review?batch=' + current.batch}>Open batch</Link>
            <Link href={'/interviews?job=' + current.job}>Schedule interview</Link>
            {jobOf(s, current).data.url && (
              <a href={jobOf(s, current).data.url} target="_blank" rel="noreferrer">
                Original listing
              </a>
            )}
            {s.documents
              .filter((d) => [current.letter, current.resume].includes(d.id))
              .map((d) => (
                <button className="text-btn" key={d.id} onClick={() => edit(d)}>
                  {d.kind === 'letter' ? 'Cover letter' : 'Résumé'}
                </button>
              ))}
          </div>
          {!fixed.includes(current.status) && (
            <Field
              name="Update stage manually"
              options={[...new Set([current.status, ...manual])]}
              value={current.status}
              onChange={(v) => move(current, v)}
            />
          )}
          <Field name="Notes" area value={notes ?? current.notes} onChange={write} />
          <div className="row between">
            <Button
              variant="outline"
              onClick={async () => {
                await mutate('item', { id: active, archived: !current.archived });
                show('');
              }}
            >
              {current.archived ? 'Restore' : 'Archive'}
            </Button>
            <Button
              onClick={() =>
                mutate('item', { id: active, notes: notes ?? current.notes }, 'Notes saved')
              }
            >
              Save notes
            </Button>
          </div>
          <h3>Activity history</h3>
          {s.events
            .filter((e) => e.item === active)
            .map((e) => (
              <p key={e.id} style={{ margin: 0 }}>
                {e.message}
                <small>{when(e.created_at)}</small>
              </p>
            ))}
        </Modal>
      )}
    </div>
  );
}
