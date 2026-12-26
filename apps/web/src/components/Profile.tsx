'use client';
import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  RefreshCw,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useWorkspace } from '@/lib/client';
import { type Fields, templates, tones } from '@/lib/types';
import { Button, Field } from './ui/common';
import { AnimatedBar, ConfettiBurst, ScoreRing } from './ui/motion';
import { JobChannels } from './JobChannels';

const sample = {
  name: 'Alex Morgan',
  email: 'alex@example.test',
  location: 'Pune, India',
  summary: 'I build fast, accessible web applications and reliable APIs.',
  experience: 'Developed a React reporting dashboard and Node.js services at Cedar Studio.',
  projects: 'Built a delivery tracking tool using PostgreSQL.',
  education: 'Bachelor of Technology in Computer Science',
  skills: 'TypeScript, React, Node.js, SQL, PostgreSQL, Docker, Git, AWS, REST, JavaScript',
  years: '4',
};
const profileLabels: Fields = {
  name: 'Full name *',
  email: 'Contact email *',
  phone: 'Phone',
  location: 'Location',
  years: 'Years of experience',
  skills: 'Skills, separated by commas *',
  summary: 'Professional summary',
  experience: 'Work experience',
  projects: 'Projects',
  education: 'Education',
  certifications: 'Certifications',
  linkedin: 'LinkedIn URL',
  naukri: 'Naukri profile URL',
  glassdoor: 'Glassdoor profile URL',
  github: 'GitHub URL',
  portfolio: 'Portfolio URL',
};
const jobCoreLabels: Fields = {
  titles: 'Job titles',
  skills: 'Desired skills',
  locations: 'Locations',
  mode: 'Work arrangement',
  employment: 'Employment type',
  level: 'Experience level',
  salaryMin: 'Minimum yearly salary',
  currency: 'Currency',
};
const jobAdvancedLabels: Fields = {
  currentSalary: 'Current yearly salary (optional)',
  salaryMax: 'Maximum yearly salary',
  notice: 'Notice period (days)',
  industries: 'Industries',
  companies: 'Preferred companies',
  blocked: 'Blocked companies',
  include: 'Required keywords',
  exclude: 'Excluded keywords',
};
const applicationLabels: Fields = {
  threshold: 'Minimum match (%)',
  daily: 'Daily application limit',
  template: 'Résumé template',
  tone: 'Cover letter tone',
  notifications: 'In-app notifications',
  approval: 'Submission approval',
  sources: 'Preferred sources',
};
const options: Record<string, string[]> = {
  mode: ['Any', 'Remote', 'Hybrid', 'Onsite'],
  level: ['Any', 'Entry level', 'Mid level', 'Senior', 'Lead'],
  employment: ['Any', 'Full-time', 'Part-time', 'Contract', 'Internship'],
  currency: ['INR', 'USD', 'EUR', 'GBP'],
  template: templates,
  tone: tones,
  approval: ['Review each batch'],
  notifications: ['All activity', 'Important updates'],
};

function mergeSkills(existing = '', incoming = '') {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of [...existing.split(','), ...incoming.split(',')]) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.join(', ');
}

function SkillChipEditor({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const [draft, setDraft] = useState('');
  const skills = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const addSkill = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !skills.some((x) => x.toLowerCase() === s.toLowerCase()));
    if (!parts.length) return;
    onChange([...skills, ...parts].join(', '));
    setDraft('');
  };
  return (
    <div className="field span">
      <span>Quick skill tags ({skills.length})</span>
      <div className="skill-chips-box">
        {skills.map((sk) => (
          <span key={sk} className="skill-chip">
            {sk}
            <button
              type="button"
              aria-label={`Remove ${sk}`}
              onClick={() => onChange(skills.filter((x) => x !== sk).join(', '))}
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          value={draft}
          placeholder="Type a skill and press Enter…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addSkill(draft);
            }
          }}
        />
      </div>
    </div>
  );
}

function inputs(labels: Fields, values: Fields, change: (v: Fields) => void) {
  return (
    <div className="form-grid">
      {Object.entries(labels).map(([key, name]) => (
        <div key={key} className={['summary', 'experience', 'projects', 'education', 'certifications', 'skills'].includes(key) ? 'span' : ''}>
          <Field
            name={name}
            area={['summary', 'experience', 'projects', 'education', 'certifications'].includes(key)}
            type={
              ['daily', 'threshold', 'salaryMin', 'salaryMax', 'currentSalary', 'years'].includes(key)
                ? 'number'
                : key === 'email'
                  ? 'email'
                  : 'text'
            }
            options={options[key]}
            value={values[key] || options[key]?.[0]}
            onChange={(v) => change({ ...values, [key]: v })}
          />
          {key === 'skills' && (
            <div style={{ marginTop: 10 }}>
              <SkillChipEditor
                value={values.skills || ''}
                onChange={(next) => change({ ...values, skills: next })}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function Upload({ onDone }: { onDone: (p: Fields, body: string, title: string) => void }) {
  const [progress, set] = useState(-1);
  function load(file?: File) {
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name) || file.size > 5242880) {
      toast.error('Choose a PDF or DOCX up to 5 MB.');
      return;
    }
    set(1);
    const reader = new FileReader();
    reader.onerror = () => {
      set(-1);
      toast.error('Unable to read the file.');
    };
    reader.onload = () => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/portal/parse');
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) set(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onloadend = () => {
        set(-1);
        try {
          const result = JSON.parse(xhr.responseText);
          if (!result.text) throw Error(result.error || 'Upload failed.');
          onDone(result.profile, result.text, file.name);
        } catch (e) {
          toast.error((e as Error).message || 'Upload failed.');
        }
      };
      xhr.send(JSON.stringify({ name: file.name, bytes: String(reader.result).split(',')[1] }));
    };
    reader.readAsDataURL(file);
  }
  return (
    <label
      className="drop"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        load(e.dataTransfer.files[0]);
      }}
    >
      <UploadCloud />
      <strong>Drop a résumé or choose a file</strong>
      <small>PDF or DOCX · up to 5 MB</small>
      <input
        type="file"
        accept=".pdf,.docx"
        aria-label="Upload résumé"
        onChange={(e) => load(e.target.files?.[0])}
      />
      {progress >= 0 && (
        <>
          <AnimatedBar value={progress} max={100} height={7} />
          <small>{progress === 100 ? 'Reading your résumé…' : progress + '%'}</small>
        </>
      )}
    </label>
  );
}

const cleanLabel = (key: string) => (profileLabels[key] || key).replace(/\s*\*$/, '');

export function Profile({ setup = false }: { setup?: boolean }) {
  const { s, mutate, busy, logout } = useWorkspace();
  const [p, profile] = useState(s.user.profile),
    [pref, prefs] = useState<Fields>({
      daily: '10',
      threshold: '75',
      template: templates[0],
      tone: tones[0],
      ...s.user.preferences,
    });
  const [step, set] = useState(setup ? Math.min(5, s.user.step) : 2),
    [source, show] = useState(''),
    [confirm, typed] = useState(''),
    [confetti, setConfetti] = useState(0),
    [pendingImport, setPendingImport] = useState<{ fields: Fields; fileName: string; text: string } | null>(
      null,
    );

  const labels = [
    'Upload your résumé',
    'Review your profile',
    'Job preferences',
    'Application preferences',
    'Ready to explore',
  ];
  const shortLabels = ['Upload', 'Profile', 'Jobs', 'Rules', 'Finish'];
  const completedCount = [
    'name',
    'email',
    'phone',
    'location',
    'education',
    'skills',
    'projects',
    'experience',
    'summary',
  ].filter((k) => p[k]).length;
  const pct = Math.round((completedCount / 9) * 100);

  async function save(next: number, person = p) {
    if (next === 3 && (!person.name?.trim() || !person.email?.includes('@') || !person.skills?.trim())) {
      toast.error('Add your name, email and skills.');
      return;
    }
    if (next === 3) {
      // Auto-prefill desired skills & location from profile so user doesn't retype them!
      prefs((prev) => ({
        ...prev,
        skills: prev.skills?.trim() ? prev.skills : person.skills || '',
        locations: prev.locations?.trim() ? prev.locations : person.location || '',
      }));
    }
    if (next === 6 && (!person.name?.trim() || !person.email?.includes('@') || !person.skills?.trim())) {
      toast.error('Add your name, email and skills before saving.');
      return;
    }
    await mutate(
      'profile',
      { profile: person, preferences: pref, step: next, reviewed: next === 6 },
      setup ? undefined : 'Profile updated & job matches refreshed',
    );
    if (next === 5) setConfetti((c) => c + 1);
    if (next !== 6) set(next);
  }

  async function applyResumeImport(mode: 'replace' | 'merge') {
    if (!pendingImport) return;
    const incoming = pendingImport.fields;
    const nextProfile: Fields = { ...p };
    if (mode === 'replace') {
      for (const [k, v] of Object.entries(incoming)) {
        if (v && String(v).trim()) nextProfile[k] = String(v).trim();
      }
    } else {
      for (const [k, v] of Object.entries(incoming)) {
        if (!v || !String(v).trim()) continue;
        if (k === 'skills') nextProfile.skills = mergeSkills(p.skills, String(v));
        else if (!p[k] || !p[k].trim()) nextProfile[k] = String(v).trim();
      }
    }
    profile(nextProfile);
    setPendingImport(null);
    await save(6, nextProfile);
    setConfetti((c) => c + 1);
  }

  const detectedKeys = pendingImport
    ? Object.keys(pendingImport.fields).filter((k) => pendingImport.fields[k]?.trim())
    : [];

  return (
    <div className={'stack ' + (setup ? 'wizard' : '')}>
      <ConfettiBurst trigger={confetti} />
      {setup ? (
        <div className="stack" style={{ gap: 14 }}>
          <div className="row between">
            <span className="section-tag">Your profile</span>
            <span className="tabular-nums" style={{ fontSize: 13, color: 'var(--muted)' }}>
              Step {step} of 5
            </span>
          </div>
          <div className="stepper" aria-label="Onboarding steps">
            {shortLabels.map((label, i) => {
              const idx = i + 1;
              return (
                <div
                  key={label}
                  className={
                    'stepper-node ' + (idx < step ? 'done' : idx === step ? 'active' : '')
                  }
                >
                  <span className="stepper-circle">
                    {idx < step ? <Check size={14} /> : idx}
                  </span>
                  <small>{label}</small>
                </div>
              );
            })}
          </div>
          <AnimatedBar value={step} max={5} height={7} />
        </div>
      ) : (
        <div className="tabs wrapline">
          {[2, 3, 4, 6, 5].map((n) => (
            <button key={n} className={step === n ? 'active' : ''} onClick={() => set(n)}>
              {n === 5
                ? 'Account & privacy'
                : n === 6
                  ? 'Connected platforms'
                  : labels[n - 1].replace('Review your profile', 'Profile')}
            </button>
          ))}
        </div>
      )}
      {!setup && step === 6 ? (
        <JobChannels />
      ) : (
        <div className="panel inset stack">
          <div className="row between wrapline">
            <h2>{!setup && step === 5 ? 'Account & privacy' : labels[step - 1]}</h2>
            {step === 2 && <ScoreRing score={pct} size={52} stroke={5} label="ready" />}
          </div>

          {/* Re-upload new résumé right inside Settings -> Profile */}
          {!setup && step === 2 && (
            <div className="panel pad stack" style={{ background: 'var(--sub)', gap: 12 }}>
              <div className="row between wrapline">
                <div>
                  <h3 style={{ fontSize: 15 }}>
                    <Sparkles size={16} /> Sync profile from a new résumé
                  </h3>
                  <small>
                    Created an updated résumé? Upload it here and we&apos;ll extract your details,
                    categorized skills, experience, education &amp; links automatically—then recalculate
                    your job match scores.
                  </small>
                </div>
              </div>
              <Upload
                onDone={(fields, text, fileName) => {
                  setPendingImport({ fields, text, fileName });
                  show(text);
                  toast.success(`Extracted ${Object.keys(fields).length} fields from ${fileName}`);
                }}
              />
              {pendingImport && (
                <div className="panel inset stack" style={{ gap: 12, borderColor: 'var(--primary)' }}>
                  <div className="row between wrapline">
                    <strong className="row" style={{ gap: 8 }}>
                      <RefreshCw size={15} style={{ color: 'var(--primary-ink)' }} />
                      Preview updates from {pendingImport.fileName}
                    </strong>
                    <button
                      type="button"
                      className="icon"
                      aria-label="Dismiss résumé preview"
                      onClick={() => setPendingImport(null)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="tags">
                    {detectedKeys.map((k) => {
                      const incoming = pendingImport.fields[k] || '';
                      const isNew = !p[k]?.trim();
                      const previewText =
                        k === 'skills'
                          ? `${incoming.split(',').filter(Boolean).length} skills`
                          : incoming.length > 48
                            ? incoming.slice(0, 48) + '…'
                            : incoming;
                      return (
                        <span key={k} className={isNew ? 'green' : 'violet'}>
                          {isNew ? 'New: ' : 'Update: '}
                          {cleanLabel(k)} ({previewText})
                        </span>
                      );
                    })}
                  </div>
                  <div className="row wrapline">
                    <Button disabled={busy} onClick={() => applyResumeImport('replace')}>
                      <Check size={15} /> Replace &amp; save all fields
                    </Button>
                    <Button variant="outline" disabled={busy} onClick={() => applyResumeImport('merge')}>
                      Merge skills &amp; fill empty only
                    </Button>
                    <Button variant="ghost" onClick={() => setPendingImport(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 1 && (
            <>
              <p>We’ll extract the text for you to check. You can also fill in your profile by hand.</p>
              <Upload
                onDone={(v, text) => {
                  profile({ ...p, ...v });
                  show(text);
                  toast.success('Résumé extracted! Review your details next.');
                }}
              />
              {source && (
                <details open>
                  <summary>Extracted text</summary>
                  <pre>{source}</pre>
                </details>
              )}
              {s.user.demo && (
                <Button
                  variant="outline"
                  onClick={() => {
                    profile(sample);
                    show(Object.values(sample).join('\n'));
                    toast.success('Sample résumé loaded');
                  }}
                >
                  <FileText />
                  Use sample résumé
                </Button>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <p>
                Fields marked <strong>*</strong> are mandatory (Full name, Contact email, Skills).
                Adding Phone, Location, Summary, Experience, Education &amp; LinkedIn keeps tailored
                résumés and job match scores accurate.
              </p>
              {inputs(profileLabels, p, profile)}
            </>
          )}
          {step === 3 && (
            <>
              <p>
                We pre-filled your skills and location from your profile so you don&apos;t have to
                retype them. Adjust anything below.
              </p>
              {inputs(jobCoreLabels, pref, prefs)}
              <details style={{ marginTop: 6 }}>
                <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13.5, color: 'var(--primary-ink)' }}>
                  Optional fine-tuning (salary max, notice period, companies, keywords)
                </summary>
                <div style={{ marginTop: 14 }}>
                  {inputs(jobAdvancedLabels, pref, prefs)}
                </div>
              </details>
            </>
          )}
          {step === 4 && (
            <>
              {inputs(applicationLabels, pref, prefs)}
              <p>We always ask you to review and approve a batch before submission.</p>
            </>
          )}
          {step === 5 &&
            (setup ? (
              <div className="row wrapline" style={{ gap: 20, alignItems: 'center' }}>
                <ScoreRing score={pct} size={96} stroke={8} label="ready" />
                <div className="stack grow" style={{ gap: 6 }}>
                  <CheckCircle2 className="success" />
                  <h3>{p.name}</h3>
                  <p style={{ margin: 0 }}>{p.skills}</p>
                  <small>
                    {pref.titles || 'All roles'} · {pref.locations || 'All locations'} · {pref.threshold}%
                    minimum match
                  </small>
                </div>
              </div>
            ) : (
              <>
                <p>{s.user.email.endsWith('@guest.invalid') ? 'Temporary demo account' : s.user.email}</p>
                <h3>Billing &amp; usage</h3>
                <p>
                  {s.user.plan} plan · {s.limit} daily preparations. No payment method on file.
                </p>
                <h3>Connected accounts</h3>
                <p>{s.user.google ? 'Google connected' : 'No external accounts connected'}</p>
                {s.user.google && (
                  <Button
                    variant="outline"
                    onClick={() => mutate('disconnect', {}, 'Google disconnected')}
                  >
                    Disconnect Google
                  </Button>
                )}
                <h3>Security &amp; privacy</h3>
                <div className="row wrapline">
                  <Button asChild variant="outline">
                    <Link href="/forgot-password">Reset password</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <a download href="/api/portal/export">
                      Export my data
                    </a>
                  </Button>
                  <Button variant="outline" onClick={logout}>
                    Sign out
                  </Button>
                </div>
                <details>
                  <summary>Delete my account</summary>
                  <p>
                    Deleting your account permanently removes your profile, jobs, documents and history.
                    Type DELETE to confirm.
                  </p>
                  <Field name="Confirmation" value={confirm} onChange={typed} />
                  <Button
                    variant="danger"
                    disabled={confirm !== 'DELETE' || busy}
                    onClick={async () => {
                      await mutate('delete', { confirm });
                      logout();
                    }}
                  >
                    Permanently delete account
                  </Button>
                </details>
              </>
            ))}
          {((setup && step === 5) || (!setup && step !== 5)) && (
            <p style={{ fontSize: 12.5 }}>
              By saving, you confirm that you reviewed your profile and the facts used for your
              applications.
            </p>
          )}
          {(setup || step !== 5) && (
            <div className="row between">
              <div>
                {setup && step > 1 && (
                  <Button variant="ghost" onClick={() => set(step - 1)}>
                    <ArrowLeft />
                    Back
                  </Button>
                )}
              </div>
              <Button disabled={busy} onClick={() => save(setup ? step + 1 : 6)}>
                {!setup
                  ? 'Save changes'
                  : step === 5
                    ? 'Find my first jobs'
                    : step === 1 && !source
                      ? 'Enter manually'
                      : 'Continue'}
                <ArrowRight />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
