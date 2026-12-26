'use client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  ShieldCheck,
  Sparkles,
  Target,
  Ticket,
} from 'lucide-react';
import { request } from '@/lib/client';
import { Brand, Button } from './ui/common';
import { LivePulse, ScoreRing } from './ui/motion';
import { DemoButton } from './Landing';

const titles: Record<string, string> = {
  register: 'Create your account',
  login: 'Welcome back',
  'verify-email': 'Verify your email',
  'forgot-password': 'Find your account',
  'reset-password': 'Set a new password',
};

function strengthOf(pw: string) {
  let score = 0;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}

export default function AuthForm({
  mode,
  demo,
  google,
}: {
  mode: string;
  demo: boolean;
  google: boolean;
}) {
  const router = useRouter();
  const reg = mode === 'register',
    login = mode === 'login',
    verify = mode === 'verify-email',
    reset = mode === 'reset-password',
    forgot = mode === 'forgot-password';
  const schema = z.object({
    name: reg ? z.string().trim().min(1, 'Enter your name') : z.string().optional(),
    email: verify || reset ? z.string().optional() : z.email('Enter a valid email'),
    password:
      verify || forgot
        ? z.string().optional()
        : z.string().min(10, 'Use at least 10 characters').max(150),
    remember: z.boolean().optional(),
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });
  const [done, set] = useState(''),
    [preview, link] = useState(''),
    [problem, error] = useState(''),
    [showPw, setShowPw] = useState(false),
    [pwValue, setPwValue] = useState(''),
    [inviteCode, setInviteCode] = useState(''),
    [inviteOnly, setInviteOnly] = useState(false),
    [version, setVersion] = useState(''),
    [waitlistMode, setWaitlistMode] = useState(false),
    [wlName, setWlName] = useState(''),
    [wlEmail, setWlEmail] = useState(''),
    [wlRole, setWlRole] = useState(''),
    [wlExp, setWlExp] = useState(''),
    [wlNote, setWlNote] = useState(''),
    [wlBusy, setWlBusy] = useState(false);

  useEffect(() => {
    if (!reg) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('invite');
    if (code) setInviteCode(code.trim().toUpperCase());
    fetch('/api/portal/account/config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { inviteOnly?: boolean; version?: string } | null) => {
        if (!cfg) return;
        setInviteOnly(!!cfg.inviteOnly);
        if (cfg.version) setVersion(cfg.version);
      })
      .catch(() => {});
  }, [reg]);

  async function submitWaitlist(e: React.FormEvent) {
    e.preventDefault();
    error('');
    setWlBusy(true);
    try {
      await request('account/waitlist', {
        name: wlName,
        email: wlEmail,
        roleTarget: wlRole,
        experienceYears: wlExp,
        note: wlNote,
      });
      set('You are on the beta waitlist. We will send an invite code as cohorts open.');
    } catch (err) {
      error((err as Error).message);
    } finally {
      setWlBusy(false);
    }
  }

  const pwScore = strengthOf(pwValue);
  const strengthColors = ['#e2e8f0', '#ef4444', '#f59e0b', '#6366f1', '#10b981'];
  const strengthLabels = ['', 'Weak', 'Fair', 'Good', 'Strong'];

  const submit = handleSubmit(async (data) => {
    error('');
    try {
      if (login) {
        const r = await signIn('credentials', {
          ...data,
          remember: String(!!data.remember),
          redirect: false,
        });
        if (!r?.ok) throw Error('Check your password and verify your email before signing in.');
        router.replace('/dashboard');
        return;
      }
      const action = reg ? 'register' : verify ? 'verify' : reset ? 'reset' : 'forgot';
      const result = await request<{ preview?: string }>('account/' + action, {
        ...data,
        ...(reg && inviteCode.trim() ? { inviteCode: inviteCode.trim().toUpperCase() } : {}),
        code: location.hash.slice(1),
      });
      link(result.preview || '');
      set(
        reg
          ? 'Verify your email to start your job search.'
          : verify
            ? 'Email verified. Sign in to continue.'
            : reset
              ? 'Password updated. Sign in again.'
              : 'If the account exists, a reset link was generated. In local demo mode check the private mail folder.',
      );
    } catch (e) {
      error((e as Error).message);
    }
  });

  return (
    <main className="auth-split">
      <section className="auth-hero" aria-hidden="true">
        <Brand />
        <div className="stack" style={{ gap: 20, maxWidth: 460 }}>
          <span
            className="pill"
            style={{ background: 'rgba(129,140,248,0.2)', color: '#c7d2fe', border: '1px solid rgba(129,140,248,0.3)' }}
          >
            <LivePulse tone="green" size={6} /> Human-in-the-loop AI workspace
          </span>
          <h2 style={{ fontSize: 'clamp(28px, 3vw, 38px)', lineHeight: 1.15, letterSpacing: '-0.04em' }}>
            Every application tailored, reviewed, and tracked in one place.
          </h2>
          <p style={{ fontSize: 15, margin: 0 }}>
            Discover relevant openings, inspect transparent skill matches, generate grounded ATS
            résumés, and approve batches before anything is sent.
          </p>
          <div className="auth-hero-card row between" style={{ gap: 16 }}>
            <div className="stack" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 8 }}>
                <Target size={16} style={{ color: '#34d399' }} />
                <strong style={{ fontSize: 13.5 }}>Transparent match breakdown</strong>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <FileText size={16} style={{ color: '#a5b4fc' }} />
                <strong style={{ fontSize: 13.5 }}>Fact-grounded PDF résumés</strong>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <Sparkles size={16} style={{ color: '#fbbf24' }} />
                <strong style={{ fontSize: 13.5 }}>Batch review &amp; approval queue</strong>
              </div>
            </div>
            <ScoreRing score={91} size={78} stroke={7} label="fit" />
          </div>
        </div>
        <small className="row" style={{ gap: 8 }}>
          <ShieldCheck size={16} style={{ color: '#34d399' }} /> Your documents stay private and
          under your control.
        </small>
      </section>

      <section className="auth-panel">
        <div className="mobile-only" style={{ display: 'flex' }}>
          <Brand />
        </div>
        <div className="panel auth-box stack">
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {demo && (
              <span className="pill violet">
                <LivePulse tone="violet" size={6} /> Demo mode
              </span>
            )}
            {reg && inviteOnly && (
              <span className="pill">
                <Ticket size={12} /> Invite-only beta
              </span>
            )}
            {reg && version && <small style={{ color: 'var(--muted)' }}>v{version}</small>}
          </div>
          <h1>{waitlistMode ? 'Request beta access' : titles[mode]}</h1>
          {done ? (
            <>
              <CheckCircle2 className="success" size={32} />
              <p>{done}</p>
              {preview ? (
                <Button asChild>
                  <a href={preview}>Open demo verification link</a>
                </Button>
              ) : (
                <Button asChild>
                  <Link href="/login">Sign in</Link>
                </Button>
              )}
            </>
          ) : waitlistMode ? (
            <>
              <p>
                AutoApply AI is onboarding testers in cohorts. Leave your details to receive an invite
                code.
              </p>
              <form className="stack" onSubmit={submitWaitlist}>
                <label className="field">
                  Full name
                  <input required value={wlName} onChange={(e) => setWlName(e.target.value)} />
                </label>
                <label className="field">
                  Email address
                  <input
                    required
                    type="email"
                    value={wlEmail}
                    onChange={(e) => setWlEmail(e.target.value)}
                  />
                </label>
                <label className="field">
                  Target role (optional)
                  <input
                    placeholder="e.g. Backend Engineer, Data Engineer"
                    value={wlRole}
                    onChange={(e) => setWlRole(e.target.value)}
                  />
                </label>
                <label className="field">
                  Years of experience (optional)
                  <input
                    placeholder="e.g. 3"
                    value={wlExp}
                    onChange={(e) => setWlExp(e.target.value)}
                  />
                </label>
                <label className="field">
                  What slows down your job search most? (optional)
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={wlNote}
                    onChange={(e) => setWlNote(e.target.value)}
                  />
                </label>
                {problem && (
                  <div role="alert" className="error">
                    {problem}
                  </div>
                )}
                <Button size="lg" disabled={wlBusy}>
                  {wlBusy ? 'Submitting…' : 'Join waitlist'} <ArrowRight />
                </Button>
              </form>
              <p className="center">
                Already have an invite code?{' '}
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    error('');
                    setWaitlistMode(false);
                  }}
                >
                  Back to registration
                </button>
              </p>
            </>
          ) : (
            <>
              <p>
                {reg
                  ? 'Save your profile, find matches and review every application.'
                  : login
                    ? 'Sign in to your job search workspace.'
                    : verify
                      ? 'Confirm this email address to activate your account.'
                      : reset
                        ? 'Choose a new password of at least 10 characters.'
                        : 'Enter your email to request a reset link.'}
              </p>
              <form className="stack" onSubmit={submit}>
                {reg && (
                  <label className="field">
                    <span>
                      Beta invite code {inviteOnly ? '*' : '(optional)'}
                    </span>
                    <input
                      autoComplete="off"
                      placeholder="BETA-XXXX-XXXX"
                      required={inviteOnly}
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    />
                  </label>
                )}
                {reg && (
                  <label className="field">
                    Full name
                    <input autoComplete="name" {...register('name')} />
                  </label>
                )}
                {!verify && !reset && (
                  <label className="field">
                    Email address
                    <input autoComplete="email" type="email" {...register('email')} />
                  </label>
                )}
                {!verify && !forgot && (
                  <label className="field">
                    Password
                    <span className="password-wrap">
                      <input
                        type={showPw ? 'text' : 'password'}
                        autoComplete={login ? 'current-password' : 'new-password'}
                        placeholder="At least 10 characters"
                        {...register('password', {
                          onChange: (e) => setPwValue(e.target.value),
                        })}
                      />
                      <button
                        type="button"
                        className="password-eye"
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPw((v) => !v)}
                      >
                        {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                    {(reg || reset) && pwValue.length > 0 && (
                      <>
                        <span className="pw-strength" aria-hidden="true">
                          {[1, 2, 3, 4].map((level) => (
                            <i
                              key={level}
                              style={{
                                background: pwScore >= level ? strengthColors[pwScore] : 'var(--line)',
                              }}
                            />
                          ))}
                        </span>
                        <small style={{ color: strengthColors[pwScore] }}>
                          {strengthLabels[pwScore]} password
                        </small>
                      </>
                    )}
                  </label>
                )}
                {login && (
                  <div className="row between">
                    <label className="row">
                      <input type="checkbox" {...register('remember')} />
                      Remember me
                    </label>
                    <Link href="/forgot-password">Forgot password?</Link>
                  </div>
                )}
                {(problem || Object.keys(errors).length > 0) && (
                  <div role="alert" className="error">
                    {problem || Object.values(errors)[0]?.message}
                  </div>
                )}
                <Button size="lg" disabled={isSubmitting}>
                  {isSubmitting
                    ? 'Please wait…'
                    : login
                      ? 'Sign in'
                      : reg
                        ? 'Create account'
                        : verify
                          ? 'Verify email'
                          : forgot
                            ? 'Send reset link'
                            : 'Save password'}{' '}
                  <ArrowRight />
                </Button>
              </form>
              {(reg || login) && google && (
                <Button variant="outline" onClick={() => signIn('google', { callbackUrl: '/dashboard' })}>
                  Continue with Google
                </Button>
              )}
              {(reg || login) && demo && <DemoButton label="Explore a demo workspace" />}
              {reg && (
                <p style={{ fontSize: 12.5 }}>
                  No invite code?{' '}
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => {
                      error('');
                      setWaitlistMode(true);
                    }}
                  >
                    Request beta access
                  </button>
                  {' · '}Review the <Link href="/beta#privacy">privacy notice</Link> and{' '}
                  <Link href="/beta#terms">beta terms</Link>.
                </p>
              )}
              <p className="center">
                {login ? 'New here? ' : 'Already registered? '}
                <Link href={login ? '/register' : '/login'}>{login ? 'Create account' : 'Sign in'}</Link>
              </p>
            </>
          )}
        </div>
        <small className="row">
          <ShieldCheck size={16} /> You approve every application before submission.
        </small>
      </section>
    </main>
  );
}
