'use client';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  Bookmark,
  LayoutDashboard,
  LoaderCircle,
  Mail,
  Menu,
  Search,
  Send,
  Sparkles,
  Target,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import { Brand, Button, Mark, Match } from './ui/common';
import { ConfettiBurst, LivePulse, ScoreRing } from './ui/motion';

const roles = [
  'Backend Developer',
  'Full Stack Engineer',
  'Software Developer',
  'Node.js Developer',
  'Cloud Engineer',
];
const names = ['Orbitly', 'Forma Labs', 'Stacklane', 'Northgrid', 'Cloudmint'];
const scores = [96, 93, 91, 87, 82];
const nav = [
  'Dashboard',
  'Discover Jobs',
  'Saved Jobs',
  'Applications',
  'Resume Studio',
  'Cover Letters',
  'AI Job Matcher',
  'Automation',
  'Interviews',
  'Analytics',
];
const icons = [
  LayoutDashboard,
  Search,
  Bookmark,
  BriefcaseBusiness,
  FileText,
  Mail,
  Sparkles,
  Zap,
  CalendarDays,
  ChartNoAxesCombined,
];

const simSkills = [
  { name: 'TypeScript', weight: 20 },
  { name: 'Node.js', weight: 20 },
  { name: 'PostgreSQL', weight: 18 },
  { name: 'React', weight: 14 },
  { name: 'Docker', weight: 12 },
  { name: 'REST APIs', weight: 10 },
  { name: 'AWS', weight: 6 },
];

const previewTabs = ['Dashboard', 'Batch review', 'Resume Studio'] as const;

function Preview() {
  const [tab, setTab] = useState<(typeof previewTabs)[number]>('Dashboard');
  const [picked, set] = useState([0, 1, 2]);
  const [active, choose] = useState(0);
  const [approved, setApproved] = useState(false);
  const [confetti, setConfetti] = useState(0);
  const [tpl, setTpl] = useState(1);

  return (
    <div id="preview">
      <div className="landing-tabs" role="tablist" aria-label="Product preview views">
        {previewTabs.map((name) => (
          <button
            key={name}
            role="tab"
            aria-selected={tab === name}
            className={tab === name ? 'active' : ''}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="product-preview" aria-label="Interactive sample dashboard">
        <aside>
          <Brand />
          {nav.map((name, i) => {
            const Icon = icons[i];
            const isCurrent =
              (tab === 'Dashboard' && i === 0) ||
              (tab === 'Batch review' && i === 3) ||
              (tab === 'Resume Studio' && i === 4);
            return (
              <Link href="/register" key={name} className={isCurrent ? 'current' : ''}>
                <Icon />
                {name}
              </Link>
            );
          })}
        </aside>
        <AnimatePresence mode="wait">
          {tab === 'Dashboard' && (
            <motion.div
              key="dash"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="preview-main"
            >
              <div className="row between">
                <h3>Welcome back, Alex</h3>
                <span className="sample-label">
                  <LivePulse tone="violet" size={6} /> Interactive preview
                </span>
              </div>
              <div className="preview-stats">
                {[
                  [BriefcaseBusiness, 'Jobs discovered', '72'],
                  [Send, 'Applications', '32'],
                  [CalendarDays, 'Interviews', '4'],
                ].map(([Icon, t, n], i) => {
                  const I = Icon as typeof Send;
                  return (
                    <div key={String(t)}>
                      <i className={['violet', 'green', 'amber'][i]}>
                        <I />
                      </i>
                      <div>
                        <span>{String(t)}</span>
                        <strong className="tabular-nums">{String(n)}</strong>
                      </div>
                      <svg viewBox="0 0 105 38" aria-hidden="true">
                        <path
                          d={
                            [
                              'M1 33 16 24 28 27 42 13 57 20 71 7 86 14 103 3',
                              'M1 33 14 30 28 16 43 23 57 15 69 20 82 7 93 12 103 2',
                              'M1 32 13 22 25 26 39 18 53 23 70 10 87 19 103 6',
                            ][i]
                          }
                          stroke={['#635bff', '#0caa87', '#e79b25'][i]}
                          strokeWidth="2.6"
                          fill="none"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  );
                })}
              </div>
              <div className="preview-list panel">
                <div className="row between">
                  <h4>Recommended jobs</h4>
                  <Link href="/register">
                    View all <ArrowUpRight size={14} />
                  </Link>
                </div>
                {roles.map((role, i) => (
                  <div key={role} className="preview-row">
                    <input
                      aria-label={'Select ' + role}
                      type="checkbox"
                      checked={picked.includes(i)}
                      onChange={() =>
                        set(picked.includes(i) ? picked.filter((n) => n !== i) : [...picked, i])
                      }
                    />
                    <Mark company={names[i]} />
                    <button onClick={() => choose(i)}>
                      {role}
                      <small>
                        {names[i]} &middot; {i % 2 ? 'Pune, India' : 'Remote'}
                      </small>
                    </button>
                    <Match score={scores[i]} />
                  </div>
                ))}
                <div className="preview-foot row between">
                  <b className="tabular-nums">{picked.length} selected</b>
                  <Button size="sm" onClick={() => setTab('Batch review')}>
                    Prepare applications <ArrowRight />
                  </Button>
                </div>
              </div>
              <div className="panel preview-side">
                <h4>Match insights</h4>
                <div style={{ display: 'flex', justifyContent: 'center', margin: '26px auto' }}>
                  <ScoreRing score={scores[active]} size={132} stroke={11} label="fit score" />
                </div>
                <strong>{roles[active]}</strong>
                <p>{names[active]}</p>
                <div className="tags">
                  <span className="green">TypeScript</span>
                  <span className="green">SQL</span>
                  <span>Node.js</span>
                </div>
              </div>
            </motion.div>
          )}
          {tab === 'Batch review' && (
            <motion.div
              key="batch"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="preview-main"
              style={{ gridTemplateColumns: 'minmax(0,1fr)' }}
            >
              <div className="row between wrapline">
                <div>
                  <h3>Batch review queue</h3>
                  <small>Preview tailored documents and approve only what you want sent.</small>
                </div>
                <span className="pill green">
                  <CheckCircle2 size={13} /> {approved ? 'Approved (demo)' : 'Ready for review'}
                </span>
              </div>
              <div className="preview-list panel">
                {(picked.length ? picked : [0, 1, 2]).map((idx) => (
                  <div key={idx} className="preview-row between" style={{ flexWrap: 'wrap' }}>
                    <div className="row">
                      <Mark company={names[idx]} />
                      <div>
                        <strong>{roles[idx]}</strong>
                        <small>{names[idx]} · Tailored résumé + cover letter ready</small>
                      </div>
                    </div>
                    <div className="row">
                      <Match score={scores[idx]} />
                      <span className={'pill ' + (approved ? 'green' : 'violet')}>
                        <i /> {approved ? 'Queued' : 'Pending Review'}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="preview-foot row between">
                  <small>{approved ? 'Simulated batch approved!' : 'Try approving this sample batch'}</small>
                  <Button
                    size="sm"
                    onClick={() => {
                      setApproved((v) => !v);
                      if (!approved) setConfetti((c) => c + 1);
                    }}
                  >
                    <CheckCircle2 size={15} />
                    {approved ? 'Reset preview' : 'Approve batch'}
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
          {tab === 'Resume Studio' && (
            <motion.div
              key="studio"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="preview-main"
            >
              <div className="row between">
                <h3>Tailored Resume Studio</h3>
                <span className="sample-label">ATS-friendly PDF</span>
              </div>
              <div className="panel inset stack">
                <h4>Choose layout style</h4>
                <div className="template-grid" style={{ gridTemplateColumns: '1fr' }}>
                  {['Classic ATS', 'Modern Professional', 'Minimal Technical'].map((name, i) => (
                    <button
                      key={name}
                      type="button"
                      className={'template-card ' + (tpl === i ? 'active' : '')}
                      onClick={() => setTpl(i)}
                    >
                      <div className={'template-mini t' + i}>
                        <i />
                        <i />
                        <i />
                      </div>
                      <strong style={{ fontSize: 12.5 }}>{name}</strong>
                    </button>
                  ))}
                </div>
              </div>
              <div className="paper-wrap" style={{ height: 290 }}>
                <div className={'paper t' + tpl} style={{ minHeight: 240, padding: 20, fontSize: 12 }}>
                  <div className="heading">ALEX MORGAN · {roles[active].toUpperCase()}</div>
                  <p style={{ marginTop: 8, color: '#334155' }}>
                    Full-stack engineer focused on TypeScript, Node.js and PostgreSQL systems.
                  </p>
                  <div className="heading" style={{ marginTop: 12 }}>
                    MATCHED SKILLS
                  </div>
                  <p style={{ marginTop: 6, color: '#0f172a' }}>
                    TypeScript · Node.js · PostgreSQL · React · Docker
                  </p>
                  <div className="heading" style={{ marginTop: 12 }}>
                    EXPERIENCE
                  </div>
                  <p style={{ marginTop: 6, color: '#334155' }}>
                    Built API services and automated deployment workflows at Cedar Studio.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <ConfettiBurst trigger={confetti} />
    </div>
  );
}

function MatchSimulator() {
  const [selected, setSelected] = useState<string[]>(['TypeScript', 'Node.js', 'PostgreSQL', 'React']);
  const score = simSkills
    .filter((s) => selected.includes(s.name))
    .reduce((sum, s) => sum + s.weight, 0);
  const toggle = (name: string) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  const missing = simSkills.filter((s) => !selected.includes(s.name)).map((s) => s.name);

  return (
    <div className="sim-box">
      <div className="stack">
        <span className="section-tag" style={{ padding: 0 }}>
          Try it live
        </span>
        <h3 style={{ fontSize: 22 }}>See how explainable matching works</h3>
        <p style={{ margin: 0 }}>
          Toggle skills for a sample <strong>Senior Backend Engineer</strong> role. Every point is
          transparent and grounded in your real profile.
        </p>
        <div className="chip-row" style={{ marginTop: 6 }}>
          {simSkills.map((sk) => {
            const on = selected.includes(sk.name);
            return (
              <button
                key={sk.name}
                type="button"
                className={'sim-chip ' + (on ? 'on' : '')}
                onClick={() => toggle(sk.name)}
              >
                {on ? <Check size={14} /> : <span style={{ width: 14, textAlign: 'center' }}>+</span>}
                {sk.name}
                <small style={{ color: 'inherit', opacity: 0.68 }}>+{sk.weight}</small>
              </button>
            );
          })}
        </div>
        {missing.length > 0 ? (
          <small>
            Skills to check: <strong>{missing.join(', ')}</strong>
          </small>
        ) : (
          <small style={{ color: '#059669' }}>
            <strong>Every listed skill matches!</strong>
          </small>
        )}
      </div>
      <div
        className="panel inset"
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, background: '#fff' }}
      >
        <ScoreRing
          score={score}
          size={146}
          stroke={12}
          label={score >= 85 ? 'Excellent' : score >= 70 ? 'Strong' : score >= 50 ? 'Good' : 'Partial'}
        />
        <div style={{ textAlign: 'center' }}>
          <strong>{score}% compatibility estimate</strong>
          <small>Never a black-box probability — just skill fit.</small>
        </div>
        <Button asChild size="sm">
          <Link href="/register">
            Test with your own résumé <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function DemoButton({ label = 'Try the demo' }: { label?: string }) {
  const [waiting, set] = useState(false);
  return (
    <Button
      variant="outline"
      size="lg"
      disabled={waiting}
      onClick={() => {
        set(true);
        void signIn('credentials', { guest: 'true', callbackUrl: '/dashboard' });
      }}
    >
      {waiting ? <LoaderCircle className="spin" /> : <LayoutDashboard />}
      {label}
    </Button>
  );
}

export default function Landing({ demo }: { demo: boolean }) {
  const [open, set] = useState(false);
  return (
    <div className="marketing">
      <header className="marketing-nav">
        <div className="wrap row between">
          <Brand />
          <nav className={open ? 'open' : ''}>
            {['Features', 'How it works', 'Pricing', 'FAQ'].map((n) => (
              <a key={n} href={'#' + n.split(' ')[0].toLowerCase()} onClick={() => set(false)}>
                {n}
              </a>
            ))}
          </nav>
          <div className="row">
            <Link className="signin" href="/login">
              Sign in
            </Link>
            <Button asChild>
              <Link href="/register">
                Get started free <ArrowRight />
              </Link>
            </Button>
            <button
              className="mobile-only icon"
              aria-label="Toggle navigation"
              onClick={() => set(!open)}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="sky" aria-hidden="true">
            <svg viewBox="0 0 1600 620" preserveAspectRatio="none">
              <path
                d="M-10 56 Q 680 710 1620 100 M-10 135 Q 600 700 1620 210 M-10 230 Q 540 675 1620 280"
                fill="none"
                stroke="#ada9f3"
                strokeWidth="1"
                strokeDasharray="4 7"
              />
            </svg>
            {[Search, FileText, Send, BriefcaseBusiness].map((I, i) => (
              <motion.i
                key={i}
                animate={{ y: [0, i % 2 ? 9 : -9, 0] }}
                transition={{ duration: 4.5 + i * 0.6, repeat: Infinity, ease: 'easeInOut' }}
              >
                <I />
              </motion.i>
            ))}
          </div>
          <motion.div
            initial={{ opacity: 0.75, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="hero-text"
          >
            <span className="eyebrow">
              <Sparkles /> AI-powered job search
            </span>
            <h1>
              Find better jobs.
              <br />
              <em>Apply with confidence.</em>
            </h1>
            <p>
              Discover relevant opportunities, tailor your resume with AI,
              <br className="desktop" /> and manage multiple job applications from one place.
            </p>
            <div className="row center">
              <Button asChild size="lg">
                <Link href="/register">
                  Get started free <ArrowRight />
                </Link>
              </Button>
              {demo ? (
                <DemoButton />
              ) : (
                <Button asChild size="lg" variant="outline">
                  <a href="#how">
                    See how it works <ChevronDown />
                  </a>
                </Button>
              )}
            </div>
            <div className="hero-note">
              <Check /> No credit card required <i /> <ShieldCheck /> Human approval on every batch{' '}
              <i /> <a href="#how">See how it works</a>
            </div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className="showcase wrap"
          >
            <Preview />
          </motion.div>
        </section>

        <section className="wrap marketing-section">
          <span className="section-tag">Why AutoApply AI</span>
          <h2>Stop spending every evening on repetitive portals</h2>
          <div className="form-grid" style={{ textAlign: 'left', marginBottom: 34 }}>
            <article className="panel inset stack" style={{ borderColor: '#fecdd3', background: '#fff5f7' }}>
              <strong style={{ color: '#be123c' }}>Before · Manual job hunting</strong>
              <ul style={{ margin: 0, paddingLeft: 18, color: '#475569', display: 'grid', gap: 6, fontSize: 14 }}>
                <li>Bounce between LinkedIn, Naukri, Glassdoor &amp; career pages</li>
                <li>Re-read long job descriptions to check skill fit</li>
                <li>Edit your résumé manually for every single application</li>
                <li>Lose track of emails, follow-ups &amp; interview rounds</li>
              </ul>
            </article>
            <article className="panel inset stack" style={{ borderColor: '#c7d2fe', background: '#f5f6ff' }}>
              <strong style={{ color: '#4338ca' }}>After · Your Career Operating System</strong>
              <ul style={{ margin: 0, paddingLeft: 18, color: '#334155', display: 'grid', gap: 6, fontSize: 14 }}>
                <li>One 15-minute Power Session covering discovery to emails</li>
                <li>Transparent skill match scores grounded in your real résumé</li>
                <li>Batch-tailored ATS résumés &amp; cover letters you review &amp; approve</li>
                <li>Unified tracker, 1-click Gmail drafts &amp; interview prep</li>
              </ul>
            </article>
          </div>
          <MatchSimulator />
        </section>

        <section id="features" className="wrap marketing-section">
          <span className="section-tag">Features</span>
          <h2>From first match to final interview</h2>
          <div className="bento-grid">
            <article className="bento-card span-4">
              <span className="bento-icon">
                <Target size={22} />
              </span>
              <h3>Explainable AI matching</h3>
              <p>
                Compare every listing with your real skills and experience. Unknown details stay marked
                unknown—never guessed.
              </p>
              <div className="tags" style={{ marginTop: 'auto' }}>
                <span className="green">TypeScript ✓</span>
                <span className="green">PostgreSQL ✓</span>
                <span className="amber">Check: GraphQL</span>
              </div>
            </article>
            <article className="bento-card span-2">
              <span className="bento-icon">
                <Send size={22} />
              </span>
              <h3>Batch review</h3>
              <p>Select multiple jobs, prepare documents together, and approve only what passes your check.</p>
            </article>
            <article className="bento-card span-2">
              <span className="bento-icon">
                <FileText size={22} />
              </span>
              <h3>ATS Resume Studio</h3>
              <p>Three clean LaTeX/PDF styles, live preview, version history, and strict fact grounding.</p>
            </article>
            <article className="bento-card span-2">
              <span className="bento-icon">
                <Mail size={22} />
              </span>
              <h3>Tailored cover letters</h3>
              <p>Choose your tone, reference real projects, and edit every line before exporting.</p>
            </article>
            <article className="bento-card span-2">
              <span className="bento-icon">
                <CalendarDays size={22} />
              </span>
              <h3>Interview hub</h3>
              <p>Track rounds, export .ics calendar files, and practice role-specific questions.</p>
            </article>
          </div>
        </section>

        <section id="how" className="tint">
          <div className="wrap marketing-section">
            <span className="section-tag">How it works</span>
            <h2>Start with your résumé</h2>
            <div className="feature-grid step-connector">
              {[
                'Upload a PDF or DOCX and confirm the details we find.',
                'Choose jobs that fit your goals and prepare tailored documents.',
                'Review each application. Approve supported submissions or finish on the employer’s website.',
              ].map((v, i) => (
                <article key={v} className="panel" style={{ background: '#fff' }}>
                  <span className="pill violet" style={{ marginBottom: 12 }}>
                    Step 0{i + 1}
                  </span>
                  <h3>{['Build your profile', 'Pick your matches', 'Review and apply'][i]}</h3>
                  <p>{v}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="wrap marketing-section">
          <span className="section-tag">Pricing</span>
          <h2>Start for free</h2>
          <div className="feature-grid">
            {['Free', 'Pro', 'Premium'].map((p, i) => (
              <article
                key={p}
                className="panel"
                style={
                  i === 1
                    ? {
                        borderColor: '#4f46e5',
                        boxShadow: '0 16px 40px -12px rgba(79,70,229,0.22)',
                      }
                    : undefined
                }
              >
                <div className="row between">
                  <h3>{p}</h3>
                  {i === 1 && <span className="pill violet">Popular</span>}
                </div>
                <p>
                  <strong style={{ fontSize: 22 }}>{[20, 60, 150][i]}</strong> analyses and document
                  preparations per day.
                </p>
                <p>
                  {
                    [
                      'Job discovery, an application tracker and guided review.',
                      'More capacity for regular searches and larger batches.',
                      'The highest allowance for intensive job searches.',
                    ][i]
                  }
                </p>
                {!i ? (
                  <Button asChild>
                    <Link href="/register">Get started free</Link>
                  </Button>
                ) : (
                  <small>Available by administrator assignment</small>
                )}
              </article>
            ))}
          </div>
        </section>

        <section className="wrap marketing-section">
          <span className="section-tag">Integrations</span>
          <h2>Choose how to bring jobs into your search</h2>
          <p>
            {demo
              ? 'Try fictional listings, import a description and simulate a reviewed application. External providers are off in this demo.'
              : 'Import a job description directly. Configured Greenhouse and Lever boards can provide vacancies. Gmail previews require separate consent. Unsupported sites use manual completion.'}
          </p>
          <Link href="/beta">Explore beta access and privacy →</Link>
        </section>

        <section id="faq" className="wrap marketing-section faq">
          <span className="section-tag">FAQ</span>
          <h2>Before you start</h2>
          {[
            [
              'Will you submit without my permission?',
              'No. Review and approve each batch. Unsupported sites require manual completion.',
            ],
            [
              'Can I try this without an API key?',
              'Yes. A demo workspace uses fictional listings and simulated applications.',
            ],
            [
              'Can I bring my own jobs?',
              'Paste a job description in Discover Jobs. You can also include its HTTPS link.',
            ],
            ['How can I remove my data?', 'Export your records or delete your account from Settings.'],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </section>

        <section className="cta">
          <h2>Ready to find your next role?</h2>
          <Button asChild size="lg">
            <Link href="/register">
              Get started free <ArrowRight />
            </Link>
          </Button>
        </section>
      </main>
      <footer className="wrap row between wrapline">
        <Brand />
        <a href="#faq">Help & FAQ</a>
        <Link href="/beta#privacy">Privacy</Link>
        <Link href="/beta#terms">Terms</Link>
        <Link href="/beta#support">Contact & feedback</Link>
        <Link href="/login">Sign in</Link>
      </footer>
    </div>
  );
}
