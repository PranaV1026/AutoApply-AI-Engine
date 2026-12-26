'use client';
import { useEffect, useState, useRef } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  LayoutDashboard,
  Building2,
  Inbox,
  PanelsTopLeft,
  BriefcaseBusiness,
  Bookmark,
  Files,
  FileText,
  Mail,
  Sparkles,
  Zap,
  Flame,
  CalendarDays,
  ChartNoAxesCombined,
  Bell,
  Settings,
  LifeBuoy,
  Shield,
  PanelLeft,
  LogOut,
  Plus,
  Search,
  Moon,
  Sun,
  Menu,
  X,
  ChevronRight,
  LoaderCircle,
  Bot,
  Send,
  MessageSquareText,
  CheckCheck,
} from 'lucide-react';
import { AppContext, request } from '@/lib/client';
import { type Job, type State, type Doc, when } from '@/lib/types';
import { Brand, Button, Modal } from './ui/common';
import { LivePulse, MotionPage } from './ui/motion';
import { CommandPalette } from './CommandPalette';
import { Profile } from './Profile';
import { Dashboard, Analytics } from './Dashboard';
import { Jobs, Details, ImportJob } from './Jobs';
import { Review, Applications } from './Applications';
import { Studio, Editor } from './Studio';
import { Career } from './Career';
import { Assistant, Outreach } from './Assistant';
import { PowerSession } from './PowerSession';
import { Feedback } from './Beta';
import { Other } from './Other';

const links = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['today', 'Power Session', Flame],
  ['jobs', 'Discover Jobs', BriefcaseBusiness],
  ['companies', 'Companies', Building2],
  ['saved', 'Saved Jobs', Bookmark],
  ['inbox', 'Career Inbox', Inbox],
  ['copilot', 'Application Copilot', PanelsTopLeft],
  ['applications', 'My Applications', Files],
  ['resumes', 'Resume Studio', FileText],
  ['cover-letters', 'Cover Letters', Mail],
  ['automation', 'Auto-Apply Agent', Zap],
  ['interviews', 'Interviews', CalendarDays],
  ['settings', 'Settings', Settings],
  ['assistant', 'Career assistant', Bot],
  ['outreach', 'Outreach', Send],
  ['feedback', 'Feedback', MessageSquareText],
  ['help', 'Help & Support', LifeBuoy],
  ['admin', 'Admin', Shield],
] as const;

const groupLabels: Record<number, string> = {
  0: 'Workspace',
  5: 'Pipeline & AI',
  11: 'Tools & Settings',
};

export default function Workspace({ path }: { path: string }) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Shell path={path} />
    </QueryClientProvider>
  );
}

function Shell({ path }: { path: string }) {
  const router = useRouter();
  const [collapsed, collapse] = useState(false),
    [mobile, drawer] = useState(false),
    [dark, theme] = useState(false);
  const [busy, working] = useState(false),
    [selected, select] = useState<string[]>([]),
    [paletteOpen, setPaletteOpen] = useState(false),
    [notifOpen, setNotifOpen] = useState(false);
  const [doc, edit] = useState<Partial<Doc>>(),
    [job, preview] = useState<Job>(),
    [adding, add] = useState(false),
    [quickFeedback, setQuickFeedback] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const {
    data: s,
    error,
    refetch,
  } = useQuery({
    queryKey: ['workspace'],
    queryFn: () => request<State>('state'),
    retry: 1,
    refetchInterval: (q) =>
      q.state.data?.items.some((i) => ['Preparing', 'Applying'].includes(i.status)) ? 1600 : 30000,
  });

  useEffect(() => {
    if (s?.user.analytics_consent) void request('activity', {}).catch(() => {});
  }, [s?.user.analytics_consent, path]);

  const go = (url: string) => {
    drawer(false);
    setNotifOpen(false);
    router.push(url);
  };

  useEffect(() => {
    theme(localStorage.theme === 'dark');
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        drawer(false);
        setNotifOpen(false);
      }
    };
    const clickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', key);
    window.addEventListener('mousedown', clickOutside);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('mousedown', clickOutside);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    return () => document.documentElement.classList.remove('dark');
  }, [dark]);

  useEffect(() => {
    if (!s) return;
    if (s.user.step < 6 && path !== 'onboarding') router.replace('/onboarding');
    if (s.user.step === 6 && path === 'onboarding') router.replace('/jobs');
  }, [path, router, s]);

  const toggleTheme = () => {
    const next = !dark;
    localStorage.theme = next ? 'dark' : 'light';
    theme(next);
  };

  if (!s)
    return (
      <main className="loading">
        <Brand />
        {error ? (
          <>
            <p role="alert">{error.message}</p>
            <Button onClick={() => refetch()}>Retry</Button>
          </>
        ) : (
          <>
            <div className="skeleton" />
            <div className="skeleton" />
            <p>Opening your workspace…</p>
          </>
        )}
      </main>
    );

  const { user } = s;
  const logout = () => {
    void signOut({ callbackUrl: '/login' });
  };
  if (user.disabled)
    return (
      <main className="loading" style={{ maxWidth: 460, margin: '80px auto', textAlign: 'center' }}>
        <Brand />
        <div className="panel inset stack" style={{ width: '100%' }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>Account disabled</h1>
          <p style={{ margin: 0 }}>
            Your account has been disabled by the administrator. Please contact the administrator if you believe this is a mistake.
          </p>
          <Button variant="outline" onClick={logout}>
            Sign out
          </Button>
        </div>
      </main>
    );
  const mutate = async <T,>(action: string, payload: unknown = {}, message?: string): Promise<T> => {
    working(true);
    try {
      const result = await request<T>(action, payload);
      if (action !== 'delete') await refetch();
      if (message) toast.success(message);
      return result;
    } catch (e) {
      toast.error((e as Error).message);
      throw e;
    } finally {
      working(false);
    }
  };
  async function prepare(ids: string[]) {
    if (!ids.length || busy) return;
    try {
      const result = await mutate<{ id: string }>('prepare', { key: crypto.randomUUID(), jobs: ids });
      select([]);
      preview(undefined);
      go('/applications/review?batch=' + result.id);
    } catch {}
  }

  const title =
    path === 'applications/review' ? 'Application review' : links.find((l) => l[0] === path)?.[1];
  const name = user.profile.name || user.email.split('@')[0];
  const initial = name
    .split(' ')
    .slice(0, 2)
    .map((v) => v[0])
    .join('')
    .toUpperCase();
  const unread = s.events.filter(
    (e) =>
      !e.seen &&
      (user.preferences.notifications !== 'Important updates' ||
        [
          'Failed',
          'Reminder',
          'Submission Unverified',
          'Pending Review',
          'Follow-up',
          'New vacancy',
          'Interview',
        ].includes(e.kind)),
  ).length;
  const usage = s.usage.find((v) => v.kind === 'preparations')?.amount || 0;
  const demo = user.demo ? (
    <span className="pill violet demo-indicator" title="Fictional listings and simulated submissions">
      <LivePulse tone="violet" size={6} /> Demo mode
    </span>
  ) : null;

  return (
    <AppContext.Provider
      value={{ s, mutate, go, selected, select, prepare, edit, preview, busy, logout, refresh: refetch }}
    >
      {path === 'onboarding' ? (
        <main className="onboard">
          <header className="row between">
            <Brand />
            {demo}
            <Button variant="ghost" onClick={logout}>
              Sign out
            </Button>
          </header>
          <Profile setup />
        </main>
      ) : (
        <div className={'shell ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'drawer' : '')}>
          {mobile && (
            <button className="backdrop" aria-label="Close navigation" onClick={() => drawer(false)} />
          )}
          <aside className="sidebar">
            <div className="side-header row between">
              <Brand />
              <button className="icon mobile-only" onClick={() => drawer(false)} aria-label="Close menu">
                <X />
              </button>
            </div>
            <nav>
              {links.map(([href, text, Icon], n) =>
                href === 'admin' && user.role !== 'admin' ? null :
                user.role !== 'admin' && s.flags?.[href] === false ? null : (
                  <div key={href}>
                    {[5, 11].includes(n) && <div className="nav-divider" />}
                    {groupLabels[n] && <span className="nav-group-label">{groupLabels[n]}</span>}
                    <Link
                      href={'/' + href}
                      onClick={() => drawer(false)}
                      title={text}
                      className={path.split('/')[0] === href ? 'current' : ''}
                    >
                      {path.split('/')[0] === href && (
                        <motion.span
                          layoutId="nav-active-pill"
                          className="nav-active-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                      <Icon />
                      <span>{text}</span>
                      {s.flags?.[href] === false && user.role === 'admin' ? (
                        <b className="tabular-nums">Off</b>
                      ) : href === 'saved' && s.jobs.some((j) => j.saved) ? (
                        <b className="tabular-nums">{s.jobs.filter((j) => j.saved).length}</b>
                      ) : href === 'applications' &&
                        s.items.some((i) => i.status === 'Pending Review') ? (
                        <b className="tabular-nums" style={{ background: 'var(--tint)', color: 'var(--primary-ink)' }}>
                          {s.items.filter((i) => i.status === 'Pending Review').length}
                        </b>
                      ) : null}
                    </Link>
                  </div>
                ),
              )}
            </nav>
            <div className="side-bottom">
              <Link href="/settings" className="plan">
                <div className="row between">
                  <strong>{user.plan} plan</strong>
                  <span className="tabular-nums">
                    {usage}/{s.limit}
                  </span>
                </div>
                <progress max={s.limit} value={usage} />
                <div className="row between">
                  <small>Daily preparations</small>
                  <small className="row" style={{ gap: 5 }}>
                    <LivePulse tone={s.online ? 'green' : 'amber'} size={6} />
                    {s.online ? 'Live' : 'Offline'}
                  </small>
                </div>
              </Link>
              <div className="row">
                <Link href="/settings" className="row grow">
                  <span className="avatar">{initial}</span>
                  <span className="account">
                    <strong>{name}</strong>
                    <small>View profile</small>
                  </span>
                </Link>
                <button aria-label="Log out" title="Log out" className="icon logout" onClick={logout}>
                  <LogOut />
                </button>
              </div>
            </div>
          </aside>
          <div className="main-area">
            <header className="topbar row between">
              <div className="row grow">
                <button
                  className="icon desktop"
                  aria-label="Collapse sidebar"
                  onClick={() => collapse(!collapsed)}
                >
                  <PanelLeft />
                </button>
                <button className="icon mobile-only" aria-label="Open menu" onClick={() => drawer(true)}>
                  <Menu />
                </button>
                <button
                  type="button"
                  className="cmd-trigger"
                  onClick={() => setPaletteOpen(true)}
                  aria-label="Open command palette"
                >
                  <Search size={16} />
                  <span>Search jobs, pages, or actions…</span>
                  <kbd>Ctrl K</kbd>
                </button>
              </div>
              <div className="row actions">
                {demo}
                <button
                  className="icon quick"
                  title="Import job"
                  aria-label="Import job"
                  onClick={() => add(true)}
                >
                  <Plus />
                </button>
                <button
                  className="icon"
                  aria-label="Switch theme"
                  title="Switch theme"
                  onClick={toggleTheme}
                >
                  {dark ? <Sun /> : <Moon />}
                </button>
                <div className="notif-wrap" ref={notifRef}>
                  <button
                    type="button"
                    className="icon bell"
                    aria-label="Notifications"
                    onClick={() => setNotifOpen((v) => !v)}
                  >
                    <Bell />
                    {!!unread && <i />}
                  </button>
                  <AnimatePresence>
                    {notifOpen && (
                      <motion.div
                        className="notif-popover"
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ duration: 0.16 }}
                      >
                        <div className="row between" style={{ padding: '12px 16px' }}>
                          <strong style={{ fontSize: 13.5 }}>Notifications</strong>
                          {unread > 0 && (
                            <button
                              type="button"
                              className="text-btn small"
                              onClick={() => mutate('read', {}, 'Notifications marked as read')}
                            >
                              <CheckCheck size={14} /> Mark all read
                            </button>
                          )}
                        </div>
                        {s.events.slice(0, 5).map((e) => (
                          <Link
                            key={e.id}
                            href="/notifications"
                            onClick={() => setNotifOpen(false)}
                            className={'notif-popover-item ' + (!e.seen ? 'unseen' : '')}
                          >
                            <div className="row between">
                              <strong style={{ fontSize: 12.5 }}>{e.kind}</strong>
                              <small>{when(e.created_at)}</small>
                            </div>
                            <small style={{ marginTop: 2 }}>{e.message}</small>
                          </Link>
                        ))}
                        {!s.events.length && (
                          <p className="empty" style={{ padding: '20px 14px', fontSize: 12.5 }}>
                            You&apos;re all caught up.
                          </p>
                        )}
                        <Link
                          href="/notifications"
                          onClick={() => setNotifOpen(false)}
                          className="row center"
                          style={{
                            padding: '10px',
                            borderTop: '1px solid var(--line)',
                            fontSize: 12.5,
                            background: 'var(--sub)',
                          }}
                        >
                          View all activity <ChevronRight size={14} />
                        </Link>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <Link href="/settings" className="avatar" aria-label="My profile">
                  {initial}
                </Link>
              </div>
            </header>
            <main className="content" aria-label={title}>
              {s.paused && (
                <p className="notice" style={{ marginBottom: 16 }}>
                  Processing paused by an administrator. Pending tasks are saved.
                </p>
              )}
              {s.localDrafts && !s.user.demo && (
                <p className="notice" style={{ marginBottom: 16 }}>
                  Local drafting enabled. Recommendations and drafts use profile rules and templates.
                </p>
              )}
              {error && (
                <div className="error" style={{ marginBottom: 16 }}>
                  Disconnected. Showing your last update.{' '}
                  <button onClick={() => refetch()}>Retry</button>
                </div>
              )}
              <AnimatePresence>
                {busy && (
                  <motion.div
                    className="busy"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 12 }}
                    style={{ transform: 'translateX(-50%)' }}
                  >
                    <LoaderCircle className="spin" /> Saving…
                  </motion.div>
                )}
              </AnimatePresence>
              <MotionPage pageKey={path}>
                {path !== 'dashboard' && (
                  <div className="page-title row between">
                    <h1>{title}</h1>
                    {['jobs', 'saved'].includes(path) && (
                      <Button onClick={() => add(true)}>
                        <Plus />
                        Import job
                      </Button>
                    )}
                    {path === 'applications' && (
                      <Button onClick={() => go('/applications/review')}>
                        Review
                        <ChevronRight />
                      </Button>
                    )}
                  </div>
                )}
                {user.role !== 'admin' && s.flags?.[path.split('/')[0]] === false ? (
                  <section className="panel inset stack" style={{ marginTop: 12 }}>
                    <h2>Temporarily unavailable</h2>
                    <p style={{ margin: 0 }}>
                      This feature has been temporarily disabled by the administrator. Please check back soon.
                    </p>
                    <Button variant="outline" onClick={() => go('/dashboard')}>
                      Back to Dashboard
                    </Button>
                  </section>
                ) : path === 'dashboard' ? (
                  <Dashboard />
                ) : path === 'today' ? (
                  <PowerSession />
                ) : path === 'settings' ? (
                  <Profile />
                ) : path === 'analytics' ? (
                  <Analytics />
                ) : ['jobs', 'saved', 'matcher'].includes(path) ? (
                  <Jobs mode={path} />
                ) : ['companies', 'inbox', 'copilot'].includes(path) ? (
                  <Career path={path} />
                ) : path === 'applications' ? (
                  <Applications />
                ) : path === 'applications/review' ? (
                  <Review />
                ) : ['resumes', 'cover-letters'].includes(path) ? (
                  <Studio letter={path === 'cover-letters'} />
                ) : path === 'assistant' ? (
                  <Assistant />
                ) : path === 'outreach' ? (
                  <Outreach />
                ) : path === 'feedback' ? (
                  <Feedback />
                ) : (
                  <Other path={path} />
                )}
              </MotionPage>
            </main>
          </div>
          <nav className="mobile-bottom-nav" aria-label="Quick navigation">
            <Link href="/dashboard" className={path === 'dashboard' ? 'active' : ''}>
              <LayoutDashboard />
              Home
            </Link>
            <Link href="/jobs" className={path === 'jobs' ? 'active' : ''}>
              <BriefcaseBusiness />
              Jobs
            </Link>
            <Link href="/applications" className={path.startsWith('applications') ? 'active' : ''}>
              <Files />
              Apps
            </Link>
            <Link href="/resumes" className={path === 'resumes' ? 'active' : ''}>
              <FileText />
              Studio
            </Link>
            <button type="button" onClick={() => drawer(true)}>
              <Menu />
              More
            </button>
          </nav>
        </div>
      )}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        s={s}
        pages={links}
        dark={dark}
        onToggleTheme={toggleTheme}
        onGo={go}
        onImport={() => add(true)}
        onPreviewJob={(j) => preview(j)}
        onEditDoc={(d) => edit(d)}
      />
      {job && (
        <Modal title="Job details" close={() => preview(undefined)} wide>
          <Details job={s.jobs.find((j) => j.id === job.id) || job} />
        </Modal>
      )}
      {adding && (
        <Modal title="Import a job" close={() => add(false)}>
          <ImportJob close={() => add(false)} />
        </Modal>
      )}
      {doc && (
        <Modal
          title={doc.kind === 'letter' ? 'Cover letter' : 'Résumé editor'}
          close={() => edit(undefined)}
          wide
        >
          <Editor doc={doc} close={() => edit(undefined)} />
        </Modal>
      )}
      {path !== 'feedback' && path !== 'onboarding' && (
        <button
          type="button"
          className="fab-feedback"
          aria-label="Send beta feedback"
          onClick={() => setQuickFeedback(true)}
          style={{
            position: 'fixed',
            right: 20,
            bottom: 76,
            zIndex: 35,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 999,
            border: '1px solid var(--line)',
            background: 'var(--surface)',
            color: 'var(--ink)',
            fontSize: 13,
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
            cursor: 'pointer',
          }}
        >
          <MessageSquareText size={15} />
          <span>Feedback</span>
        </button>
      )}
      {quickFeedback && (
        <Modal title="Send beta feedback" close={() => setQuickFeedback(false)}>
          <Feedback
            compact
            defaultRoute={'/' + path}
            onDone={() => setQuickFeedback(false)}
          />
        </Modal>
      )}
    </AppContext.Provider>
  );
}
