'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BriefcaseBusiness, CalendarDays, CheckCircle2, ChevronRight, FileText, Flame, Inbox, Search as SearchIcon, Send, Sparkles, Target, Video, Zap, ArrowRight, Bot } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '@/lib/client';
import { type Item, type State, day, jobOf, pending, prospects, sent, when } from '@/lib/types';
import { Badge, Button, Mark } from './ui/common';
import {
  AnimatedBar,
  AnimatedNumber,
  LivePulse,
  ScoreRing,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from './ui/motion';
import { JobRow, Selection } from './Jobs';

const chartColors = ['#4f46e5', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6', '#f43f5e', '#64748b'];

function history(dates: string[], days = 7, end = Date.now()) {
  return Array.from({ length: days }, (_, i) => {
    const dt = new Date(end - (days - 1 - i) * 86400000),
      key = dt.toDateString();
    return {
      day: dt.toLocaleDateString(
        'en-GB',
        days === 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' },
      ),
      Applications: dates.filter((v) => new Date(v).toDateString() === key).length,
    };
  });
}

function Graph({ items, days = 7, end }: { items: Item[]; days?: number; end?: number }) {
  const data = history(
    items.filter(sent).map((i) => i.submitted_at || i.updated_at),
    days,
    end,
  );
  return (
    <div className="graph">
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 280, height: 170 }}
      >
        <AreaChart data={data} margin={{ left: -30, right: 12, top: 10, bottom: 0 }}>
          <defs>
            <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity=".3" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity=".01" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="4 5" stroke="var(--line)" />
          <XAxis
            dataKey="day"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: 'var(--muted)' }}
            tickMargin={10}
            interval="preserveStartEnd"
          />
          <YAxis
            axisLine={false}
            allowDecimals={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: 'var(--muted)' }}
          />
          <Tooltip
            contentStyle={{
              color: 'var(--text)',
              background: 'var(--card)',
              border: '1px solid var(--line-strong)',
              borderRadius: 10,
              boxShadow: 'var(--shadow-hover)',
            }}
          />
          <Area
            dataKey="Applications"
            stroke="#6366f1"
            strokeWidth={2.7}
            type="monotone"
            fill="url(#area)"
            isAnimationActive={true}
            animationDuration={650}
            dot={{ stroke: '#6366f1', strokeWidth: 2, r: 3, fill: 'var(--card)' }}
            activeDot={{ r: 5, fill: '#4f46e5', stroke: '#fff', strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function Stats({ s }: { s: State }) {
  const strongCount = prospects(s).filter((j) => (j.analysis?.score || 0) >= 75).length;
  const pendingCount = pending(s).length;
  const upcomingCount = s.interviews.filter((t) => Date.parse(t.starts_at) > Date.now()).length;
  const data = [
    {
      label: 'Jobs discovered',
      dates: s.jobs.map((j) => j.created_at),
      sub: `${strongCount} strong matches`,
      I: BriefcaseBusiness,
      color: 'violet',
      url: '/jobs',
    },
    {
      label: 'High-match roles',
      dates: prospects(s)
        .filter((j) => (j.analysis?.score || 0) >= 75)
        .map((j) => j.created_at),
      sub: 'Score 75% or higher',
      I: Target,
      color: 'violet',
      url: '/matcher',
    },
    {
      label: 'Applications sent',
      dates: s.items.filter(sent).map((i) => i.submitted_at || i.updated_at),
      sub: `${pendingCount} pending approval`,
      I: Send,
      color: 'green',
      url: '/applications',
    },
    {
      label: 'Interviews',
      dates: s.interviews.map((i) => i.starts_at),
      sub: `${upcomingCount} upcoming`,
      I: CalendarDays,
      color: 'amber',
      url: '/interviews',
    },
  ];

  return (
    <StaggerGrid className="stats-4">
      {data.map(({ label, dates, sub, I, color, url }, idx) => {
        const values = history(dates, 12, idx === 3 ? Date.now() + 7 * 86400000 : Date.now()).map(
          (v) => v.Applications,
        );
        const max = Math.max(...values, 1);
        return (
          <StaggerItem key={label}>
            <Link href={url} style={{ display: 'block', height: '100%' }}>
              <SpotlightCard className="stat-card">
                <div className="row between">
                  <span className="row" style={{ gap: 9, fontSize: 13, color: 'var(--body)', fontWeight: 560 }}>
                    <i className={'tile ' + color}>
                      <I />
                    </i>
                    {label}
                  </span>
                </div>
                <div className="row between" style={{ alignItems: 'flex-end' }}>
                  <span className="stat-value">
                    <AnimatedNumber value={dates.length} />
                  </span>
                  <svg aria-hidden="true" className={color} viewBox="0 0 116 38" style={{ width: 92, height: 32 }}>
                    {values.map((v, k) => (
                      <rect
                        key={k}
                        x={k * 10}
                        width="6"
                        y={36 - (v / max) * 32}
                        height={v ? 3 + (v / max) * 31 : 2}
                        rx="2"
                        fill="currentColor"
                        opacity={v ? 0.45 + k * 0.05 : 0.14}
                      />
                    ))}
                  </svg>
                </div>
                <small>{sub}</small>
              </SpotlightCard>
            </Link>
          </StaggerItem>
        );
      })}
    </StaggerGrid>
  );
}

function Head({ name, href }: { name: string; href: string }) {
  return (
    <div className="row between panel-head">
      <h2>{name}</h2>
      <Link className="text-btn row" href={href}>
        View all <ArrowRight size={15} />
      </Link>
    </div>
  );
}

export function Dashboard() {
  const { s, preview } = useWorkspace();
  const [chartDays, setChartDays] = useState(7);
  const jobs = prospects(s).slice(0, 5),
    upcoming = s.interviews.filter((t) => Date.parse(t.starts_at) > Date.now());
  const complete = [
    'name',
    'email',
    'phone',
    'location',
    'education',
    'skills',
    'projects',
    'experience',
    'summary',
  ].filter((k) => s.user.profile[k]).length;
  const completePct = Math.round((complete / 9) * 100);
  const reviewList = pending(s);
  const review = reviewList[0];
  const open = prospects(s);
  const gaps = new Map<string, number>();
  for (const job of open)
    for (const skill of new Set(job.analysis?.missing || []))
      gaps.set(skill, (gaps.get(skill) || 0) + 1);
  const gap = [...gaps.entries()].sort((a, b) => b[1] - a[1])[0];
  const due = s.mail.filter((m) => m.follow_up && Date.parse(m.follow_up) <= Date.now()).length;
  const preparedCount = s.items.filter((i) => !!i.resume || sent(i)).length;
  const analyzedCount = s.jobs.filter((j) => j.analysis?.score != null).length;
  const estMinutesSaved = preparedCount * 15 + analyzedCount * 5 + s.mail.length * 4;
  const estTimeLabel =
    estMinutesSaved >= 60
      ? `${(estMinutesSaved / 60).toFixed(1)} hrs`
      : `${estMinutesSaved} min`;
  const recentSent = s.items.filter(
    (i) => sent(i) && Date.now() - Date.parse(i.submitted_at || i.updated_at) < chartDays * 86400000,
  ).length;

  const smartAction = review
    ? {
        title: `${reviewList.length} ${reviewList.length === 1 ? 'application is' : 'applications are'} ready for your review`,
        sub: 'Preview tailored résumés & cover letters, then approve the ones you want to proceed.',
        cta: 'Review batch',
        href: '/applications/review?batch=' + review.batch,
      }
    : upcoming[0]
      ? {
          title: `Upcoming interview with ${upcoming[0].data.company}`,
          sub: `${upcoming[0].data.round} · ${when(upcoming[0].starts_at)}. Practice tailored questions now.`,
          cta: 'Prepare interview',
          href: '/interviews',
        }
      : due > 0
        ? {
            title: `${due} follow-up ${due === 1 ? 'reminder is' : 'reminders are'} due`,
            sub: 'Keep momentum strong with a quick check-in message from Career Inbox.',
            cta: 'Open inbox',
            href: '/inbox',
          }
        : {
            title: 'Keep your search moving forward',
            sub: 'Select multiple high-match jobs to prepare tailored résumés and cover letters in one batch.',
            cta: 'Discover jobs',
            href: '/jobs',
          };

  return (
    <div className="stack dashboard">
      <div className="row between page-title wrapline">
        <div>
          <h1>Welcome back, {s.user.profile.name?.split(' ')[0] || 'there'}</h1>
          <p className="row" style={{ gap: 8 }}>
            <LivePulse tone={s.online ? 'green' : 'amber'} size={7} />
            Here&apos;s your job search momentum at a glance.
          </p>
        </div>
        <Button asChild>
          <Link href="/jobs" aria-label="Discover jobs">
            <SearchIcon />
            Discover jobs
          </Link>
        </Button>
      </div>

      <div className="chip-row" aria-label="Quick actions">
        <Link href="/today" className="chip active">
          <Flame /> 15-min Power Session
        </Link>
        <Link href="/jobs" className="chip">
          <BriefcaseBusiness /> Browse roles
        </Link>
        <Link href="/applications/review" className="chip">
          <Sparkles /> Review queue{reviewList.length ? ` (${reviewList.length})` : ''}
        </Link>
        <Link href="/resumes" className="chip">
          <FileText /> Resume Studio
        </Link>
        <Link href="/inbox" className="chip">
          <Inbox /> Inbox{due ? ` (${due} due)` : ''}
        </Link>
        <Link href="/assistant" className="chip">
          <Bot /> Career assistant
        </Link>
      </div>

      <Stats s={s} />

      <div className="smart-banner">
        <div className="row" style={{ gap: 14, flex: 1, minWidth: 220 }}>
          <span className="smart-banner-icon">
            <Sparkles size={20} />
          </span>
          <div>
            <strong style={{ fontSize: 15 }}>{smartAction.title}</strong>
            <small>{smartAction.sub}</small>
          </div>
        </div>
        <Button asChild>
          <Link href={smartAction.href}>
            {smartAction.cta} <ArrowRight />
          </Link>
        </Button>
      </div>

      <div className="dashboard-grid">
        <div className="stack">
          <section className="panel recommendations">
            <Head name="Recommended jobs" href="/jobs" />
            {jobs.map((j) => (
              <JobRow key={j.id} job={j} open={() => preview(j)} />
            ))}
            {!jobs.length && (
              <p className="empty">Import a job from Discover Jobs to see your first match.</p>
            )}
            <Selection />
          </section>

          <SpotlightCard as="section" className="inset stack">
            <div className="row between wrapline">
              <h2>Career insights</h2>
              <Link href="/automation" className="row" style={{ gap: 7, fontSize: 12.5 }}>
                <LivePulse tone={s.user.automation.enabled && s.online ? 'green' : 'amber'} size={6} />
                {s.user.automation.enabled
                  ? s.online
                    ? 'Discovery active'
                    : 'Worker offline'
                  : 'Set up daily discovery'}
              </Link>
            </div>
            {gap ? (
              <p>
                <strong>{gap[0]}</strong> appears in{' '}
                <strong className="tabular-nums">{gap[1]}</strong> of your{' '}
                <strong className="tabular-nums">{open.length}</strong> open roles and is missing from
                your profile. If you have used it, add a specific example in Settings.
              </p>
            ) : (
              <p>Analyze more open roles to spot common skill gaps.</p>
            )}
            <div className="row wrapline" style={{ gap: 10 }}>
              <Link href="/companies" className="chip">
                {s.follows.length} companies followed
              </Link>
              <Link href="/inbox" className="chip">
                {s.mail.length} messages · {due} follow-ups due
              </Link>
            </div>
          </SpotlightCard>

          <section className="panel recent">
            <Head name="Recent applications" href="/applications" />
            <div className="app-row headers">
              <span>Company &amp; role</span>
              <span>Updated</span>
              <span>Status</span>
            </div>
            {s.items
              .filter((i) => !i.archived)
              .slice(0, 5)
              .map((i) => {
                const j = jobOf(s, i);
                return (
                  <Link href={'/applications?item=' + i.id} key={i.id} className="app-row">
                    <div className="row">
                      <Mark company={j.data.company} />
                      <div>
                        <strong>{j.data.company}</strong>
                        <small>{j.data.title}</small>
                      </div>
                    </div>
                    <small>{day(i.updated_at)}</small>
                    <Badge value={i.status} />
                  </Link>
                );
              })}
            {!s.items.length && <p className="empty">Your first batch will appear here.</p>}
          </section>
        </div>

        <div className="stack">
          <SpotlightCard as="section" className="inset stack">
            <div className="row between wrapline">
              <h2>Application activity</h2>
              <div className="seg-toggle" role="group" aria-label="Chart range">
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={chartDays === d ? 'active' : ''}
                    onClick={() => setChartDays(d)}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
            <p className="subtle">
              Last {chartDays} days · <strong className="tabular-nums">{recentSent}</strong> sent
            </p>
            <Graph items={s.items} days={chartDays} />
            <Link href="/analytics" className="text-btn row" style={{ fontSize: 12.5 }}>
              Open full analytics <ChevronRight size={15} />
            </Link>
          </SpotlightCard>

          <SpotlightCard as="section" className="inset">
            <Link href="/settings" className="row between" style={{ gap: 16 }}>
              <div className="stack" style={{ gap: 6 }}>
                <h3>Profile readiness</h3>
                <small>
                  {complete === 9
                    ? 'Every section filled! Ready for tailored résumés.'
                    : `${9 - complete} profile fields left to sharpen your match scores.`}
                </small>
                <span className="text-btn" style={{ width: 'fit-content', fontSize: 12.5 }}>
                  {complete === 9 ? 'Review profile' : 'Complete profile'} <ArrowRight size={14} />
                </span>
              </div>
              <ScoreRing score={completePct} size={78} stroke={7} label={`${complete}/9`} />
            </Link>
          </SpotlightCard>

          <section className="panel">
            <Head name="Upcoming interviews" href="/interviews" />
            {upcoming.slice(0, 3).map((t) => (
              <Link key={t.id} href="/interviews" className="interview-row row">
                <div className="date-box">
                  {day(t.starts_at)
                    .split(' ')
                    .map((v) => (
                      <span key={v}>{v}</span>
                    ))}
                </div>
                <div className="grow">
                  <strong>{t.data.company}</strong>
                  <small>
                    {t.data.round} ·{' '}
                    {new Date(t.starts_at).toLocaleTimeString('en-IN', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </small>
                </div>
                <Video size={17} />
              </Link>
            ))}
            {!upcoming.length && <p className="empty">No interviews scheduled.</p>}
          </section>

          <Link className="panel inset row spotlight-card" href="/automation">
            <Zap size={18} style={{ color: 'var(--primary-ink)' }} />
            <strong className="grow">Automation</strong>
            <Badge value={s.user.automation.enabled ? 'Active' : 'Paused'} />
          </Link>

          <div className="panel inset stack">
            <div className="row between">
              <h3>Estimated time saved</h3>
              <strong className="tabular-nums" style={{ color: 'var(--primary-ink)', fontSize: 18 }}>
                {estTimeLabel}
              </strong>
            </div>
            <small>
              Estimate only: 15 min per prepared application ({preparedCount}), 5 min per analyzed
              role ({analyzedCount}), and 4 min per tracked message ({s.mail.length}).
            </small>
          </div>

          <div className="panel inset stack">
            <h2>Recent activity</h2>
            {s.events.slice(0, 4).map((e) => (
              <div key={e.id} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                <CheckCircle2 size={15} style={{ color: 'var(--primary-ink)', marginTop: 3 }} />
                <div>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--body)' }}>{e.message}</p>
                  <small>{when(e.created_at)}</small>
                </div>
              </div>
            ))}
            {!s.events.length && <p>No recent events.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Breakdown({
  title,
  values,
  tone = 'violet',
}: {
  title: string;
  values: string[];
  tone?: 'violet' | 'green' | 'amber' | 'red';
}) {
  const counts = values.reduce<Record<string, number>>((r, k) => ({ ...r, [k]: (r[k] || 0) + 1 }), {});
  const sorted = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const max = sorted[0]?.[1] || 1;
  return (
    <SpotlightCard as="section" className="inset stack">
      <h3>{title}</h3>
      {!values.length && <p>No data in this range.</p>}
      {sorted.map(([k, n]) => (
        <div key={k} className="stack" style={{ gap: 5 }}>
          <div className="row between" style={{ fontSize: 13 }}>
            <span style={{ color: 'var(--body)' }}>{k}</span>
            <strong className="tabular-nums">{n}</strong>
          </div>
          <AnimatedBar value={n} max={max} tone={tone} height={8} />
        </div>
      ))}
    </SpotlightCard>
  );
}

export function Analytics() {
  const { s } = useWorkspace();
  const [range, set] = useState('30'),
    [start, from] = useState(''),
    [end, to] = useState('');
  const until = range === 'Custom' && end ? Date.parse(end + 'T23:59:59') : Date.now(),
    since =
      range === 'All time'
        ? 0
        : range === 'Custom'
          ? Date.parse(start) || 0
          : until - Number(range) * 86400000;
  const inside = (t: string) => Date.parse(t) >= since && Date.parse(t) <= until;
  const jobs = s.jobs.filter((j) => inside(j.created_at)),
    items = s.items.filter((i) => inside(i.created_at)),
    submitted = items.filter(sent);
  const response = submitted.filter((i) =>
    ['Rejected', 'Offer', 'Interview', 'Under Review'].includes(i.status),
  ).length;
  const interviews = items.filter((i) => ['Interview', 'Offer'].includes(i.status)).length;
  const rate = (n: number) => (submitted.length ? Math.round((100 * n) / submitted.length) + '%' : '—');
  const scores = jobs.map((j) => j.analysis?.score).filter((v): v is number => v != null);
  const values = {
    Discovered: jobs.length,
    Prepared: items.filter((i) => !!i.resume || sent(i)).length,
    Submitted: submitted.length,
    Responses: response,
    Interviews: interviews,
    Offers: items.filter((i) => i.status === 'Offer').length,
    Rejected: items.filter((i) => i.status === 'Rejected').length,
    'Response rate': rate(response),
    'Interview rate': rate(interviews),
    'Average match': scores.length
      ? Math.round(scores.reduce((x, y) => x + y, 0) / scores.length) + '%'
      : '—',
  };

  const statusCounts = Object.entries(
    items.reduce<Record<string, number>>((r, i) => ({ ...r, [i.status]: (r[i.status] || 0) + 1 }), {}),
  )
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 7);

  const matchBuckets = [
    { band: '90–100', count: scores.filter((n) => n >= 90).length },
    { band: '75–89', count: scores.filter((n) => n >= 75 && n < 90).length },
    { band: '60–74', count: scores.filter((n) => n >= 60 && n < 75).length },
    { band: '40–59', count: scores.filter((n) => n >= 40 && n < 60).length },
    { band: '0–39', count: scores.filter((n) => n < 40).length },
  ];

  return (
    <div className="stack">
      <div className="row wrapline between">
        <div className="chip-row">
          {['7', '30', '90', 'All time', 'Custom'].map((t) => (
            <button
              key={t}
              type="button"
              className={'chip ' + (range === t ? 'active' : '')}
              onClick={() => set(t)}
            >
              {Number(t) ? 'Last ' + t + ' days' : t}
            </button>
          ))}
        </div>
        {range === 'Custom' && (
          <div className="row wrapline">
            <input
              aria-label="Start date"
              type="date"
              value={start}
              onChange={(e) => from(e.target.value)}
            />
            <input aria-label="End date" type="date" value={end} onChange={(e) => to(e.target.value)} />
          </div>
        )}
      </div>

      <StaggerGrid className="metrics">
        {Object.entries(values).map(([k, v]) => (
          <StaggerItem key={k}>
            <SpotlightCard className="inset">
              <small>{k}</small>
              <h2 className="tabular-nums">
                {typeof v === 'number' ? <AnimatedNumber value={v} /> : v}
              </h2>
            </SpotlightCard>
          </StaggerItem>
        ))}
      </StaggerGrid>

      <div className="split">
        <SpotlightCard as="section" className="inset stack">
          <h3>Applications over time</h3>
          <Graph
            items={items}
            days={Math.max(
              1,
              Math.min(
                365,
                Math.ceil(
                  (until - (since || Math.min(until, ...items.map((i) => Date.parse(i.created_at))))) /
                    86400000,
                ),
              ),
            )}
            end={until}
          />
        </SpotlightCard>

        <SpotlightCard as="section" className="inset stack">
          <h3>Status distribution</h3>
          {statusCounts.length ? (
            <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
              <div style={{ width: 170, height: 170, flexShrink: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusCounts}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {statusCounts.map((_, idx) => (
                        <Cell key={idx} fill={chartColors[idx % chartColors.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: 'var(--card)',
                        border: '1px solid var(--line)',
                        borderRadius: 10,
                        color: 'var(--text)',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="stack grow" style={{ gap: 7 }}>
                {statusCounts.map((entry, idx) => (
                  <div key={entry.name} className="row between" style={{ fontSize: 12.5 }}>
                    <span className="row" style={{ gap: 8 }}>
                      <i
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 3,
                          background: chartColors[idx % chartColors.length],
                        }}
                      />
                      {entry.name}
                    </span>
                    <strong className="tabular-nums">{entry.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="empty">No applications in this range.</p>
          )}
        </SpotlightCard>
      </div>

      <div className="split">
        <SpotlightCard as="section" className="inset stack">
          <h3>Conversion funnel</h3>
          {(['Prepared', 'Submitted', 'Responses', 'Interviews', 'Offers'] as const).map((label, i) => (
            <div key={label} className="stack" style={{ gap: 5 }}>
              <div className="row between" style={{ fontSize: 13 }}>
                <span>{label}</span>
                <b className="tabular-nums">{values[label]}</b>
              </div>
              <AnimatedBar
                max={Math.max(1, values.Prepared)}
                value={Number(values[label])}
                tone={i >= 3 ? 'green' : 'violet'}
                height={10}
              />
            </div>
          ))}
        </SpotlightCard>

        <SpotlightCard as="section" className="inset stack">
          <h3>Match score distribution</h3>
          <div className="chart-box-sm">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={matchBuckets} margin={{ left: -24, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--line)" />
                <XAxis
                  dataKey="band"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: 'var(--muted)' }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: 'var(--muted)' }}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--card)',
                    border: '1px solid var(--line)',
                    borderRadius: 10,
                    color: 'var(--text)',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} fill="#6366f1" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SpotlightCard>
      </div>

      <div className="form-grid">
        {(['source', 'title', 'company'] as const).map((k) => (
          <Breakdown
            key={k}
            title={'Applications by ' + k}
            values={items.map((i) => jobOf(s, i).data[k])}
          />
        ))}
        <Breakdown
          title="Skills to check"
          values={jobs.flatMap((j) => j.analysis?.missing || [])}
          tone="amber"
        />
      </div>
    </div>
  );
}
