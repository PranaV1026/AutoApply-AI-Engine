'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  FileText,
  Mail,
  Plus,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { request, useWorkspace } from '@/lib/client';
import { type Doc, templates, tones, when } from '@/lib/types';
import { Upload } from './Profile';
import { Button, Field } from './ui/common';
import { AnimatedBar, SpotlightCard } from './ui/motion';

type Revision = { body: string; date: string; template: string };

export function Editor({ doc, close }: { doc: Partial<Doc>; close: () => void }) {
  const { s, mutate, busy } = useWorkspace();
  const letter = doc.kind === 'letter';
  const [body, write] = useState(doc.body || ''),
    [title, name] = useState(doc.title || ''),
    [template, choose] = useState(doc.template || templates[0]),
    [zoom, scale] = useState(1),
    [history, versions] = useState<Revision[]>([]),
    [old, compare] = useState(''),
    [tone, setTone] = useState(tones[0]),
    [instruction, setInstruction] = useState(''),
    [length, setLength] = useState('Standard');
  const locked =
    !!doc.id &&
    s.items.some(
      (i) =>
        (i.resume === doc.id || i.letter === doc.id) &&
        !['Cancelled', 'Pending Review'].includes(i.status),
    );
  useEffect(() => {
    if (doc.id && doc.revisions)
      request<Revision[]>('versions/' + doc.id)
        .then(versions)
        .catch((e) => toast.error(e.message));
  }, [doc.id, doc.revisions]);
  const job = s.jobs.find((j) => j.id === doc.job);
  async function save(copy = false) {
    try {
      await mutate(
        'document',
        {
          id: copy ? undefined : doc.id,
          kind: doc.kind,
          title: copy ? title + ' copy' : title,
          body,
          template,
          job: doc.job,
        },
        'Document saved',
      );
      close();
    } catch {}
  }
  const [page, turn] = useState(0);
  const version = history[parseInt(old) - 1]?.body;
  const display = (version ?? body).split('\n');
  const sections = body.split(/(?=^(?:Skills|Projects|Experience|Education|Summary|Certifications)$)/gm);
  const move = (i: number, offset: number) => {
    const parts = sections.map((t) => t.trim());
    const a = parts[i];
    parts[i] = parts[i + offset];
    parts[i + offset] = a;
    write(parts.join('\n\n'));
    turn(0);
  };
  const dirty = body !== doc.body || title !== doc.title || template !== doc.template;

  // Live ATS keyword coverage against target job
  const targetKeywords = job?.analysis
    ? [...new Set([...(job.analysis.matched || []), ...(job.analysis.missing || [])])]
    : [];
  const lower = body.toLowerCase();
  const hitKeywords = targetKeywords.filter((k) => lower.includes(k.toLowerCase()));
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  return (
    <div className="stack">
      {locked && <p className="notice">Approved copy · Duplicate this document to make changes.</p>}
      <div className="row wrapline">
        <div className="grow">
          <Field name="Document name" value={title} onChange={name} />
        </div>
        {history.length > 0 && (
          <Field
            name="Compare versions"
            value={old}
            options={['Choose a version', ...history.map((r, i) => i + 1 + ' · ' + when(r.date))]}
            onChange={(v) => {
              compare(v);
              turn(0);
            }}
          />
        )}
      </div>

      <div className="template-grid" role="group" aria-label="Choose template">
        {templates.map((tpl, i) => (
          <button
            key={tpl}
            type="button"
            className={'template-card ' + (template === tpl ? 'active' : '')}
            onClick={() => choose(tpl)}
          >
            <div className={'template-mini t' + i}>
              <i />
              <i />
              <i />
            </div>
            <div className="row between">
              <strong style={{ fontSize: 12.5 }}>{tpl}</strong>
              {template === tpl && <Check size={14} style={{ color: 'var(--primary-ink)' }} />}
            </div>
          </button>
        ))}
      </div>

      {targetKeywords.length > 0 && (
        <div className="panel pad stack" style={{ gap: 8, background: 'var(--sub)' }}>
          <div className="row between" style={{ fontSize: 12.5 }}>
            <strong>Live keyword coverage for {job?.data.company}</strong>
            <span className="tabular-nums">
              {hitKeywords.length}/{targetKeywords.length} keywords
            </span>
          </div>
          <AnimatedBar
            value={hitKeywords.length}
            max={targetKeywords.length}
            tone={hitKeywords.length / targetKeywords.length >= 0.75 ? 'green' : 'violet'}
            height={7}
          />
          <div className="tags">
            {targetKeywords.map((kw) => {
              const present = lower.includes(kw.toLowerCase());
              return (
                <span key={kw} className={present ? 'green' : 'amber'}>
                  {present ? <Check size={11} /> : '+'} {kw}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {job && !locked && (
        <div className="row wrapline">
          {letter && (
            <>
              <Field name="Tone" value={tone} options={tones} onChange={setTone} />
              <Field name="Length" value={length} options={['Standard', 'Short']} onChange={setLength} />
              <Field name="Personal closing" value={instruction} onChange={setInstruction} />
            </>
          )}
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () => {
              try {
                const r = await mutate<{ id: string }>('generate', {
                  job: doc.job,
                  kind: doc.kind,
                  tone: length === 'Short' ? 'Concise' : tone,
                });
                const latest = await request<import('@/lib/types').State>('state');
                const fresh = latest.documents.find((d) => d.id === r.id);
                if (fresh) write(fresh.body + (instruction ? '\n' + instruction : ''));
              } catch {}
            }}
          >
            <Sparkles />
            Regenerate
          </Button>
        </div>
      )}

      {!letter && !locked && sections.length > 2 && (
        <div className="row wrapline" style={{ gap: 8 }}>
          <small style={{ marginRight: 4 }}>Reorder sections:</small>
          {sections.slice(1).map((section, n) => (
            <span key={n} className="chip" style={{ padding: '4px 8px' }}>
              {section.split('\n')[0]}
              <button
                type="button"
                aria-label={`Move ${section.split('\n')[0]} up`}
                disabled={n === 0}
                onClick={() => move(n + 1, -1)}
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                aria-label={`Move ${section.split('\n')[0]} down`}
                disabled={n === sections.length - 2}
                onClick={() => move(n + 1, 1)}
              >
                <ArrowDown size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="split editor">
        <div className="stack" style={{ gap: 6 }}>
          <label className="field">
            Document text
            <textarea
              aria-label="Document text"
              value={body}
              readOnly={locked}
              onChange={(e) => {
                write(e.target.value);
                turn(0);
              }}
              placeholder="Start writing…"
            />
          </label>
          <div className="row between" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
            <span className="tabular-nums">
              {words} words · {body.length} chars
            </span>
            <span>{Math.max(1, Math.round(words / 220))} min read</span>
          </div>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <div className="row between">
            <b>{parseInt(old) ? 'Earlier version diff' : 'Live preview'}</b>
            <span className="row">
              <button
                className="icon"
                aria-label="Zoom out"
                onClick={() => scale(Math.max(0.7, zoom - 0.1))}
              >
                <ZoomOut />
              </button>
              <span className="tabular-nums" style={{ fontSize: 12 }}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                className="icon"
                aria-label="Zoom in"
                onClick={() => scale(Math.min(2, zoom + 0.1))}
              >
                <ZoomIn />
              </button>
            </span>
          </div>
          <div className="paper-wrap">
            <div className={'paper t' + templates.indexOf(template)} style={{ fontSize: 13 * zoom }}>
              {display.slice(page * 32, (page + 1) * 32).map((line, i) => (
                <div
                  className={
                    !i || /^(Skills|Projects|Experience|Education|Summary|Certifications)$/.test(line)
                      ? 'heading'
                      : ''
                  }
                  key={i}
                >
                  {version && !body.includes(line) ? <mark>{line}</mark> : line || '\u00a0'}
                </div>
              ))}
            </div>
          </div>
          {display.length > 32 && (
            <div className="row between">
              <Button variant="outline" size="sm" disabled={!page} onClick={() => turn(page - 1)}>
                Previous
              </Button>
              <small>
                Text preview · {page + 1} / {Math.ceil(display.length / 32)}
              </small>
              <Button
                variant="outline"
                size="sm"
                disabled={(page + 1) * 32 >= display.length}
                onClick={() => turn(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </div>
      {job && <p style={{ margin: 0 }}>{job.analysis?.advice}</p>}
      <div className="row between wrapline">
        <div className="row wrapline">
          {doc.id && !dirty && (
            <Button asChild variant="outline">
              <a href={'/api/portal/pdf/' + doc.id}>
                <Download />
                Download PDF
              </a>
            </Button>
          )}
          <Button
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(body);
              toast.success('Copied');
            }}
          >
            <Copy />
            Copy
          </Button>
          {doc.id && (
            <Button variant="outline" onClick={() => save(true)}>
              {letter ? 'Save as template' : 'Duplicate'}
            </Button>
          )}
        </div>
        {!locked && (
          <Button disabled={busy || !title.trim() || !body.trim()} onClick={() => save()}>
            Save changes
          </Button>
        )}
      </div>
    </div>
  );
}

export function Studio({ letter }: { letter: boolean }) {
  const { s, edit, mutate, busy } = useWorkspace();
  const [base, selectBase] = useState(''),
    [instructions, guide] = useState('');
  const requested = useSearchParams().get('doc');
  const [job, target] = useState(s.jobs[0]?.id || ''),
    [tone, style] = useState(s.user.preferences.tone || tones[0]);
  const kind = letter ? 'letter' : 'resume',
    docs = s.documents
      .filter((d) => d.kind === kind)
      .sort((a, b) => Number(b.id === requested) - Number(a.id === requested));
  const Icon = letter ? Mail : FileText;
  return (
    <div className="stack">
      <SpotlightCard as="div" className="inset stack">
        <h2>{letter ? 'Create a cover letter' : 'Tailor a résumé'}</h2>
        <p style={{ margin: 0 }}>
          We use the facts in your approved profile. Review generated content before approving.
        </p>
        <div className="row wrapline">
          <select
            aria-label="Target job"
            className="grow"
            value={job}
            onChange={(e) => target(e.target.value)}
          >
            {s.jobs.map((j) => (
              <option value={j.id} key={j.id}>
                {j.data.title} · {j.data.company}
              </option>
            ))}
          </select>
          {letter && (
            <select aria-label="Tone" value={tone} onChange={(e) => style(e.target.value)}>
              {tones.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          {letter && (
            <select
              aria-label="Résumé version"
              value={base}
              onChange={(e) => selectBase(e.target.value)}
            >
              <option value="">Profile facts</option>
              {s.documents
                .filter((d) => d.kind === 'resume')
                .map((d) => (
                  <option value={d.id} key={d.id}>
                    {d.title}
                  </option>
                ))}
            </select>
          )}
          {letter && !s.user.demo && (
            <Field name="Additional style instructions" value={instructions} onChange={guide} />
          )}
          <Button
            disabled={busy || !job}
            onClick={() =>
              mutate('generate', { job, kind, tone, base, instructions }, 'New draft saved below')
            }
          >
            <Sparkles />
            Generate
          </Button>
        </div>
      </SpotlightCard>
      {!letter && <Upload onDone={(_, text, title) => edit({ title, kind, body: text })} />}
      <div className="row between">
        <h2>My {letter ? 'cover letters' : 'résumés'}</h2>
        <Button variant="outline" onClick={() => edit({ kind })}>
          <Plus />
          New document
        </Button>
      </div>
      <div className="card-grid">
        {docs.map((d) => (
          <SpotlightCard as="article" key={d.id} className="inset stack">
            <div className="row between">
              <i className="tile violet">
                <Icon />
              </i>
              <span className="pill violet">{d.template}</span>
            </div>
            <strong>{d.title}</strong>
            <small>
              {when(d.updated_at)} · Version {d.revisions + 1}
            </small>
            <div className="row">
              <Button variant="outline" onClick={() => edit(d)}>
                Preview &amp; edit
              </Button>
              <a className="icon" aria-label="Download PDF" href={'/api/portal/pdf/' + d.id}>
                <Download />
              </a>
            </div>
          </SpotlightCard>
        ))}
      </div>
      {!docs.length && <p className="empty">Your drafts and tailored documents will appear here.</p>}
    </div>
  );
}
