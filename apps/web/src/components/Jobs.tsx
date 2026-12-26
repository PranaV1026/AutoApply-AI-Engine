'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, Mark, Match, Modal } from './ui/common';
import { AnimatedBar, ScoreRing, SpotlightCard } from './ui/motion';
import { JobChannels } from './JobChannels';
import { JobWorkspace } from './JobWorkspace';
import { useWorkspace } from '@/lib/client';
import { type Fields, type Job, ago, matches, prospects } from '@/lib/types';

function hostLabel(url?: string) {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function ImportJob({ close }: { close: () => void }) {
  const { go, mutate, busy } = useWorkspace();
  const [f, set] = useState<Fields>({});
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const result = await mutate<{ id: string }>('import', f, 'Job added');
          close();
          go('/jobs?job=' + result.id);
        } catch {}
      }}
    >
      <p>Paste the description here. We save the original link for you to open later.</p>
      {Object.entries({
        title: 'Job title',
        company: 'Company',
        location: 'Location',
        mode: 'Work arrangement',
        url: 'Original listing URL (optional)',
        description: 'Job description',
        closes: 'Closing date (optional)',
        question: 'Required question (optional)',
      }).map(([key, name]) => (
        <Field
          key={key}
          name={name}
          type={key === 'closes' ? 'date' : 'text'}
          value={f[key]}
          required={['title', 'company', 'description'].includes(key)}
          options={key === 'mode' ? ['Unspecified', 'Remote', 'Hybrid', 'Onsite'] : undefined}
          area={key === 'description'}
          onChange={(v) => set({ ...f, [key]: v })}
        />
      ))}
      <Button disabled={busy}>Add job</Button>
    </form>
  );
}

export function JobRow({ job, open, active = false }: { job: Job; open: () => void; active?: boolean }) {
  const { s, selected, select, mutate, busy } = useWorkspace();
  const { title, company, mode, location, salary } = job.data;
  const checked = selected.includes(job.id);
  const item = s.items.find((i) => i.job === job.id && i.status !== 'Cancelled');
  return (
    <div className={'job-row row ' + (active ? 'focused ' : '') + (checked ? 'checked' : '')}>
      <input
        aria-label={'Select ' + title}
        type="checkbox"
        disabled={!!item || job.ignored || job.stale}
        checked={checked}
        onChange={() => select(checked ? selected.filter((id) => id !== job.id) : [...selected, job.id])}
      />
      <button className="row grow job-open" onClick={open}>
        <Mark company={company} />
        <span className="grow job-label">
          <strong>{title}</strong>
          <small>
            {company} <b>·</b> {mode === 'Remote' ? mode : location || mode || 'Unspecified'}
            {salary && (
              <span className="salary">
                {' '}
                · ₹{salary}
                {job.data.source === 'Demo' ? '–' + (salary + 5) : ''} LPA
              </span>
            )}
          </small>
        </span>
        {item ? <small>{item.status}</small> : <Match score={job.analysis?.score} />}
      </button>
      <button
        className={'icon bookmark ' + (job.saved ? 'saved' : '')}
        title={job.saved ? 'Remove bookmark' : 'Save job'}
        aria-label={(job.saved ? 'Unsave ' : 'Save ') + title}
        disabled={busy}
        onClick={() =>
          mutate(
            'mark',
            { jobs: [job.id], saved: !job.saved },
            job.saved ? 'Removed from saved jobs' : 'Job saved',
          )
        }
      >
        <Bookmark fill={job.saved ? 'currentColor' : 'none'} />
      </button>
      {job.data.url && (
        <a
          href={job.data.url}
          target="_blank"
          rel="noreferrer noopener"
          className="icon"
          title={'Apply on ' + (hostLabel(job.data.url) || 'site')}
          aria-label={'Apply externally for ' + title}
          onClick={(e) => e.stopPropagation()}
        >
          <ExternalLink size={16} />
        </a>
      )}
    </div>
  );
}

export function Selection({ all }: { all?: string[] }) {
  const { selected, select, prepare, busy, mutate } = useWorkspace();
  return (
    <div className={'selection row between ' + (!selected.length ? 'idle' : '')}>
      <div className="row wrapline">
        {selected.length ? (
          <>
            <button className="icon" aria-label="Clear selection" onClick={() => select([])}>
              <X />
            </button>
            <strong className="tabular-nums">{selected.length} selected</strong>
            {all && (
              <>
                <button className="text-btn" onClick={() => select(all)}>
                  Select all {all.length}
                </button>
                <button
                  className="icon"
                  title="Save selected"
                  aria-label="Save selected"
                  onClick={() => mutate('mark', { jobs: selected, saved: true }, 'Jobs saved')}
                >
                  <Bookmark />
                </button>
                <button
                  className="text-btn"
                  disabled={busy}
                  onClick={() => mutate('analyze', { jobs: selected }, 'Analysis complete')}
                >
                  Analyze
                </button>
              </>
            )}
          </>
        ) : (
          <small>Select jobs to prepare a batch</small>
        )}
      </div>
      <Button disabled={!selected.length || busy} onClick={() => prepare(selected)}>
        <Sparkles />
        Prepare applications
        <ArrowRight className="desktop" />
      </Button>
    </div>
  );
}

export function Details({ job }: { job: Job }) {
  return <JobWorkspace job={job} />;
}

function FocusDeck({
  jobs,
  onOpen,
}: {
  jobs: Job[];
  onOpen: (job: Job) => void;
}) {
  const { selected, select, mutate, busy, prepare } = useWorkspace();
  const [idx, setIdx] = useState(0);
  const safeIdx = Math.min(idx, Math.max(0, jobs.length - 1));
  const current = jobs[safeIdx];

  const next = () => setIdx((i) => Math.min(jobs.length - 1, i + 1));
  const prev = () => setIdx((i) => Math.max(0, i - 1));

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowright') next();
      else if (k === 'arrowleft') prev();
      else if (k === 's')
        void mutate('mark', { jobs: [current.id], saved: !current.saved }, current.saved ? 'Unsaved' : 'Saved');
      else if (k === 'q' && !selected.includes(current.id)) {
        select([...selected, current.id]);
        toast.success('Added to batch');
        next();
      } else if (k === 'i') {
        void mutate('mark', { jobs: [current.id], ignored: true }, 'Skipped job');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!current) return <p className="empty">No roles to triage with the current filters.</p>;

  const j = current.data;
  const queued = selected.includes(current.id);

  return (
    <div className="focus-deck">
      <div className="row between" style={{ fontSize: 12.5, color: 'var(--muted)' }}>
        <span className="tabular-nums">
          Role {safeIdx + 1} of {jobs.length}
        </span>
        <span>Shortcuts: ←/→ browse · S save · Q queue · I skip</span>
      </div>
      <AnimatedBar value={safeIdx + 1} max={jobs.length} height={5} />
      <AnimatePresence mode="wait">
        <motion.article
          key={current.id}
          initial={{ opacity: 0, x: 24, scale: 0.985 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: -24, scale: 0.985 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="focus-card"
        >
          <div className="row between" style={{ gap: 14, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 14 }}>
              <Mark company={j.company} />
              <div>
                <h2 style={{ fontSize: 21 }}>{j.title}</h2>
                <p style={{ margin: 0 }}>{j.company}</p>
              </div>
            </div>
            <ScoreRing score={current.analysis?.score} size={78} stroke={7} label="fit" />
          </div>
          <div className="tags">
            {[
              j.location,
              j.mode,
              j.type,
              j.years && j.years + '+ yrs',
              j.salary && '₹' + j.salary + (j.source === 'Demo' ? '–' + (j.salary + 5) : '') + ' LPA',
              j.source,
            ]
              .filter(Boolean)
              .map((v) => (
                <span key={v}>{v}</span>
              ))}
          </div>
          {current.analysis && (
            <div className="tags">
              {current.analysis.matched.slice(0, 6).map((t) => (
                <span className="green" key={t}>
                  <Check size={12} /> {t}
                </span>
              ))}
              {current.analysis.missing.slice(0, 3).map((t) => (
                <span className="amber" key={t}>
                  Check: {t}
                </span>
              ))}
            </div>
          )}
          <p
            style={{
              margin: 0,
              color: 'var(--body)',
              display: '-webkit-box',
              WebkitLineClamp: 5,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {j.description}
          </p>
          <div className="row between wrapline">
            <button type="button" className="text-btn" onClick={() => onOpen(current)}>
              Read full description →
            </button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => prepare([current.id])}
            >
              Prepare just this role
            </Button>
          </div>
        </motion.article>
      </AnimatePresence>
      <div className="focus-actions">
        <button type="button" className="focus-btn" disabled={!safeIdx} onClick={prev} aria-label="Previous role">
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className="focus-btn skip"
          disabled={busy}
          onClick={() => mutate('mark', { jobs: [current.id], ignored: true }, 'Role skipped')}
        >
          <X size={16} /> Skip <kbd>I</kbd>
        </button>
        <button
          type="button"
          className="focus-btn save"
          disabled={busy}
          onClick={() =>
            mutate('mark', { jobs: [current.id], saved: !current.saved }, current.saved ? 'Unsaved' : 'Saved')
          }
        >
          <Bookmark size={16} fill={current.saved ? 'currentColor' : 'none'} />
          {current.saved ? 'Saved' : 'Save'} <kbd>S</kbd>
        </button>
        <button
          type="button"
          className="focus-btn queue"
          onClick={() => {
            if (queued) {
              select(selected.filter((x) => x !== current.id));
            } else {
              select([...selected, current.id]);
              toast.success('Added to batch');
              next();
            }
          }}
        >
          <Sparkles size={16} /> {queued ? 'Remove from batch' : 'Queue for batch'} <kbd>Q</kbd>
        </button>
        <button
          type="button"
          className="focus-btn"
          disabled={safeIdx >= jobs.length - 1}
          onClick={next}
          aria-label="Next role"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export function Jobs({ mode }: { mode: string }) {
  const { s, mutate, busy, selected, select, preview, go } = useWorkspace(),
    params = useSearchParams();
  const [term, set] = useState<string | null>(null),
    [active, open] = useState(''),
    [filters, show] = useState(false),
    [f, update] = useState<Fields>({}),
    [sort, order] = useState('Best match'),
    [page, turn] = useState(0),
    [layout, setLayout] = useState<'Split' | 'Grid' | 'Focus'>('Split'),
    [quick, setQuick] = useState('All'),
    [showPortals, setShowPortals] = useState(false),
    [source, pick] = useState(s.sources[0] || '');
  const q = term ?? params.get('q') ?? '';
  const eligible = prospects(s);
  const jobs = (
    mode === 'saved'
      ? s.jobs.filter((j) => j.saved)
      : f.visibility === 'Ignored'
        ? s.jobs.filter((j) => j.ignored)
        : f.visibility === 'All jobs'
          ? s.jobs
          : eligible
  )
    .filter((j) => {
      const d = j.data;
      const quickOk =
        quick === 'All' ||
        (quick === '90%+' && (j.analysis?.score || 0) >= 90) ||
        (quick === '75%+' && (j.analysis?.score || 0) >= 75) ||
        (quick === 'Remote' && d.mode === 'Remote') ||
        (quick === 'Saved' && j.saved) ||
        (quick === 'High pay' && (d.salary || 0) >= 18);
      return (
        quickOk &&
        matches(j, q) &&
        (!f.location || d.location?.toLowerCase().includes(f.location.toLowerCase())) &&
        (!f.company || d.company.toLowerCase().includes(f.company.toLowerCase())) &&
        (!f.mode || f.mode === 'Any' || d.mode === f.mode) &&
        (!f.type || f.type === 'Any' || d.type === f.type) &&
        (!f.source || f.source === 'Any' || d.source === f.source) &&
        (!f.min || Number(j.analysis?.score) >= +f.min) &&
        (!f.salary || (d.salary || 0) >= +f.salary) &&
        (!f.years || (d.years || 0) <= +f.years) &&
        (!f.days || Date.now() - Date.parse(j.created_at) <= Number(f.days) * 86400000) &&
        (!f.skills ||
          f.skills
            .split(',')
            .every((k) => d.description.toLowerCase().includes(k.trim().toLowerCase()))) &&
        (!f.exclude ||
          !f.exclude
            .split(',')
            .some((k) => (d.title + ' ' + d.description).toLowerCase().includes(k.trim().toLowerCase())))
      );
    })
    .sort((a, b) =>
      sort === 'Newest'
        ? Date.parse(b.created_at) - Date.parse(a.created_at)
        : sort === 'Salary'
          ? (b.data.salary || 0) - (a.data.salary || 0)
          : (b.analysis?.score || 0) - (a.analysis?.score || 0),
    );
  const perPage = layout === 'Grid' ? 9 : 8;
  const last = Math.max(0, Math.ceil(jobs.length / perPage) - 1),
    index = Math.min(page, last),
    visible = jobs.slice(index * perPage, index * perPage + perPage);
  const current = jobs.find((j) => j.id === (active || params.get('job'))) || visible[0];
  const opts: Record<string, string[]> = {
    visibility: ['Open jobs', 'All jobs', 'Ignored'],
    mode: ['Any', 'Remote', 'Hybrid', 'Onsite'],
    type: ['Any', 'Full-time', 'Contract', 'Part-time', 'Internship'],
    source: ['Any', 'Manual', ...s.sources],
  };

  return (
    <div className="stack">
      {mode === 'jobs' && (
        <>
          <div className="row between wrapline">
            <button
              type="button"
              className={'chip ' + (showPortals ? 'active' : '')}
              onClick={() => setShowPortals((v) => !v)}
            >
              <ExternalLink size={14} />
              {showPortals ? 'Hide' : 'Show'} LinkedIn, Naukri, Glassdoor &amp; Live APIs
            </button>
          </div>
          {showPortals && <JobChannels compact />}
        </>
      )}
      {mode === 'jobs' && (
        <div className="row wrapline between">
          <div className="chip-row" aria-label="Quick filters">
            {['All', '90%+', '75%+', 'Remote', 'Saved', 'High pay'].map((label) => (
              <button
                key={label}
                type="button"
                className={'chip ' + (quick === label ? 'active' : '')}
                onClick={() => {
                  setQuick(label);
                  turn(0);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="seg-toggle" role="group" aria-label="View mode">
            {(
              [
                ['Split', List],
                ['Grid', LayoutGrid],
                ['Focus', Layers],
              ] as const
            ).map(([name, Icon]) => (
              <button
                key={name}
                type="button"
                className={'row ' + (layout === name ? 'active' : '')}
                style={{ gap: 5 }}
                onClick={() => setLayout(name)}
              >
                <Icon size={14} /> {name}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'jobs' && (
        <div className="row wrapline">
          <Button
            variant="outline"
            size="sm"
            disabled={busy || (!q && !Object.values(f).some(Boolean))}
            onClick={() => mutate('search', { query: q, filters: f }, 'Search saved').catch(() => {})}
          >
            Save search
          </Button>
          {s.searches.map((x) => (
            <div key={x.id} className="row" style={{ gap: 4 }}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  update(x.filters);
                  set(x.query);
                  turn(0);
                  open('');
                }}
              >
                {x.query || Object.values(x.filters).filter(Boolean).join(' · ')}
              </Button>
              <button
                aria-label={'Remove saved search ' + x.query}
                onClick={() => mutate('search', { remove: x.id }).catch(() => {})}
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      {mode === 'matcher' && (
        <p>
          Choose a job and analyze it against your profile. Match scores are estimates based on the
          information available.
        </p>
      )}

      {mode === 'jobs' && (
        <section className="panel inset row between wrapline" aria-label="Job discovery information">
          <div className="stack" style={{ gap: 5 }}>
            <strong>Find roles matched to your profile</strong>
            <small>
              {s.user.demo
                ? 'Demo listings are fictional. Live feeds are available only when configured for your workspace.'
                : s.sources.length
                  ? `Enabled sources: ${s.sources.join(' · ')}`
                  : 'No live feeds are configured. Import a job with its public listing URL, or ask your workspace administrator to enable an authorized feed.'}
            </small>
            <small>
              Personal LinkedIn, Naukri and Glassdoor accounts are not connected. Open a listing to
              complete its application on the source site.
            </small>
          </div>
          <Button variant="outline" size="sm" onClick={() => go('/settings')}>
            Update profile
          </Button>
        </section>
      )}

      <div className="row wrapline">
        <div className="search-input row grow">
          <Search />
          <input
            aria-label="Filter jobs"
            placeholder="Job title, company or skill"
            value={q}
            onChange={(e) => {
              set(e.target.value);
              turn(0);
              open('');
            }}
          />
        </div>
        <Button variant="outline" onClick={() => show(true)}>
          <SlidersHorizontal />
          Filters{Object.keys(f).length ? ' · ' + Object.keys(f).length : ''}
        </Button>
        {mode === 'jobs' && s.sources.length > 0 && (
          <>
            <select value={source} aria-label="Discovery source" onChange={(e) => pick(e.target.value)}>
              {s.sources.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <Button
              variant="outline"
              disabled={busy}
              onClick={async () => {
                const r = await mutate<{ added: number }>('discover', { source });
                toast.success(r.added + ' new jobs found');
              }}
            >
              Find jobs
            </Button>
          </>
        )}
      </div>

      {layout === 'Focus' && mode === 'jobs' ? (
        <FocusDeck jobs={jobs.filter((j) => eligible.includes(j))} onOpen={(j) => preview(j)} />
      ) : layout === 'Grid' && mode === 'jobs' ? (
        <div className="stack">
          <div className="row between">
            <strong className="tabular-nums">{jobs.length} jobs</strong>
            <select aria-label="Sort jobs" value={sort} onChange={(e) => order(e.target.value)}>
              {['Best match', 'Newest', 'Salary'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          <div className="jobs-grid">
            {visible.map((j) => {
              const checked = selected.includes(j.id);
              const existing = s.items.find((i) => i.job === j.id && i.status !== 'Cancelled');
              return (
                <SpotlightCard
                  key={j.id}
                  as="article"
                  className={'job-card ' + (checked ? 'checked' : '')}
                  onClick={() => preview(j)}
                >
                  <div className="row between">
                    <div className="row" style={{ gap: 10 }}>
                      <Mark company={j.data.company} />
                      <input
                        aria-label={'Select ' + j.data.title}
                        type="checkbox"
                        disabled={!!existing || j.ignored || j.stale}
                        checked={checked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() =>
                          select(checked ? selected.filter((id) => id !== j.id) : [...selected, j.id])
                        }
                      />
                    </div>
                    <ScoreRing score={j.analysis?.score} size={50} stroke={5} />
                  </div>
                  <div>
                    <strong style={{ fontSize: 15, display: 'block' }}>{j.data.title}</strong>
                    <small>{j.data.company}</small>
                  </div>
                  <div className="tags">
                    {j.data.mode && <span>{j.data.mode}</span>}
                    {j.data.location && <span>{j.data.location}</span>}
                    {j.data.salary && (
                      <span className="violet">
                        ₹{j.data.salary}
                        {j.data.source === 'Demo' ? '–' + (j.data.salary + 5) : ''} LPA
                      </span>
                    )}
                  </div>
                  <div className="row between" style={{ marginTop: 'auto', paddingTop: 6 }}>
                    <small>{existing ? existing.status : ago(j.created_at)}</small>
                    <div className="row" style={{ gap: 4 }}>
                      {j.data.url && (
                        <a
                          href={j.data.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="btn outline-btn small"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Apply <ExternalLink size={12} />
                        </a>
                      )}
                      <button
                        type="button"
                        className={'icon bookmark ' + (j.saved ? 'saved' : '')}
                        aria-label={(j.saved ? 'Unsave ' : 'Save ') + j.data.title}
                        onClick={(e) => {
                          e.stopPropagation();
                          void mutate('mark', { jobs: [j.id], saved: !j.saved });
                        }}
                      >
                        <Bookmark size={16} fill={j.saved ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
          {!visible.length && (
            <p className="empty">No matches here. Adjust your filters or import a job description.</p>
          )}
          <div className="row between pad">
            <button
              className="icon"
              disabled={!index}
              aria-label="Previous page"
              onClick={() => turn(index - 1)}
            >
              <ChevronLeft />
            </button>
            Page {index + 1} of {last + 1}
            <button
              className="icon"
              disabled={index === last}
              aria-label="Next page"
              onClick={() => turn(index + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      ) : (
        <div className="split jobs">
          <section className="panel">
            <div className="panel-head row between">
              <strong className="tabular-nums">{jobs.length} jobs</strong>
              <select aria-label="Sort jobs" value={sort} onChange={(e) => order(e.target.value)}>
                {['Best match', 'Newest', 'Salary'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </div>
            {visible.map((j) => (
              <JobRow
                key={j.id}
                job={j}
                active={current?.id === j.id}
                open={() => {
                  open(j.id);
                  if (innerWidth <= 1240)
                    document.getElementById('job-info')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            ))}
            {!visible.length && (
              <p className="empty">No matches here. Adjust your filters or import a job description.</p>
            )}
            <div className="row between pad">
              <button
                className="icon"
                disabled={!index}
                aria-label="Previous page"
                onClick={() => {
                  turn(index - 1);
                  open('');
                }}
              >
                <ChevronLeft />
              </button>
              Page {index + 1} of {last + 1}
              <button
                className="icon"
                disabled={index === last}
                aria-label="Next page"
                onClick={() => {
                  turn(index + 1);
                  open('');
                }}
              >
                <ChevronRight />
              </button>
            </div>
          </section>
          <section id="job-info" className="panel inset">
            {current ? (
              <Details job={current} />
            ) : (
              <p className="empty">Choose a listing to see job details.</p>
            )}
          </section>
        </div>
      )}

      {selected.length > 0 && (
        <div className="floating">
          <Selection all={jobs.filter((j) => eligible.includes(j)).map((j) => j.id)} />
        </div>
      )}

      {filters && (
        <Modal title="Filter jobs" close={() => show(false)}>
          <div className="form-grid">
            {Object.entries({
              visibility: 'Show',
              company: 'Company',
              location: 'Location',
              mode: 'Work arrangement',
              type: 'Employment',
              source: 'Source',
              min: 'Minimum match %',
              years: 'Maximum experience required',
              salary: 'Minimum pay (₹ LPA)',
              days: 'Posted within days',
              skills: 'Required skills',
              exclude: 'Exclude keywords',
            }).map(([k, v]) => (
              <Field
                key={k}
                name={v}
                value={f[k]}
                onChange={(val) => {
                  update({ ...f, [k]: val });
                  turn(0);
                }}
                options={opts[k]}
                type={['min', 'years', 'salary', 'days'].includes(k) ? 'number' : 'text'}
              />
            ))}
          </div>
          <div className="row between">
            <Button
              variant="ghost"
              onClick={() => {
                set('');
                setQuick('All');
                update({});
              }}
            >
              Clear
            </Button>
            <Button onClick={() => show(false)}>Show {jobs.length} results</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
