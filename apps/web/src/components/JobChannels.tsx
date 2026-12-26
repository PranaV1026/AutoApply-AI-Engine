'use client';
import { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { useWorkspace } from '@/lib/client';
import { Button, Modal } from './ui/common';
import { LivePulse, SpotlightCard } from './ui/motion';
import { ImportJob } from './Jobs';

type PortalDef = {
  id: string;
  name: string;
  tagline: string;
  color: string;
  kind: 'api' | 'search';
  profileKey?: string;
  buildUrl?: (q: string, loc: string, remote: boolean) => string;
  apiSource?: string;
};

function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const portals: PortalDef[] = [
  {
    id: 'linkedin',
    name: 'LinkedIn',
    tagline: 'Personalized search using your titles, location & remote filter.',
    color: '#0A66C2',
    kind: 'search',
    profileKey: 'linkedin',
    buildUrl: (q, loc, remote) => {
      const params = new URLSearchParams();
      if (q) params.set('keywords', q);
      if (loc) params.set('location', loc);
      if (remote) params.set('f_WT', '2');
      params.set('sortBy', 'DD');
      return 'https://www.linkedin.com/jobs/search/?' + params.toString();
    },
  },
  {
    id: 'naukri',
    name: 'Naukri',
    tagline: 'India-focused roles pre-filtered by your skills & city.',
    color: '#2563EB',
    kind: 'search',
    profileKey: 'naukri',
    buildUrl: (q, loc, remote) => {
      const qSlug = slugify(q || 'software-developer');
      const lSlug = slugify(remote ? 'remote' : loc || 'india');
      const params = new URLSearchParams({ k: q || 'software developer' });
      if (loc && !remote) params.set('l', loc);
      if (remote) params.set('wfhType', '2');
      return `https://www.naukri.com/${qSlug}-jobs-in-${lSlug}?${params.toString()}`;
    },
  },
  {
    id: 'glassdoor',
    name: 'Glassdoor',
    tagline: 'Jobs with salary estimates & company reviews.',
    color: '#0CAA41',
    kind: 'search',
    profileKey: 'glassdoor',
    buildUrl: (q, loc) => {
      const params = new URLSearchParams();
      params.set('sc.keyword', q || 'software engineer');
      if (loc) params.set('locKeyword', loc);
      return 'https://www.glassdoor.co.in/Job/jobs.htm?' + params.toString();
    },
  },
  {
    id: 'indeed',
    name: 'Indeed',
    tagline: 'High-volume job listings with quick apply links.',
    color: '#2164F3',
    kind: 'search',
    buildUrl: (q, loc, remote) => {
      const params = new URLSearchParams();
      params.set('q', q || 'software developer');
      params.set('l', remote ? 'Remote' : loc || 'India');
      return 'https://in.indeed.com/jobs?' + params.toString();
    },
  },
  {
    id: 'wellfound',
    name: 'Wellfound',
    tagline: 'Startup engineering & product roles with direct hiring teams.',
    color: '#E11D48',
    kind: 'search',
    buildUrl: (q) =>
      `https://wellfound.com/jobs?query=${encodeURIComponent(q || 'software engineer')}`,
  },
  {
    id: 'instahyre',
    name: 'Instahyre',
    tagline: 'Curated tech openings across Indian startups & MNCs.',
    color: '#7C3AED',
    kind: 'search',
    buildUrl: (q, loc) => {
      const params = new URLSearchParams();
      if (q) params.set('skills', q);
      if (loc) params.set('location', loc);
      return 'https://www.instahyre.com/search-jobs/?' + params.toString();
    },
  },
  {
    id: 'google',
    name: 'Google Jobs',
    tagline: 'Aggregates listings across company career pages & portals.',
    color: '#EA4335',
    kind: 'search',
    buildUrl: (q, loc, remote) => {
      const term = [q || 'software developer', remote ? 'remote' : '', loc ? 'in ' + loc : '']
        .filter(Boolean)
        .join(' ') + ' jobs';
      return 'https://www.google.com/search?ibp=htl;jobs&q=' + encodeURIComponent(term);
    },
  },
  {
    id: 'remotive',
    name: 'Remotive',
    tagline: 'Live public remote-jobs API — fetches real roles & apply links.',
    color: '#059669',
    kind: 'api',
    apiSource: 'Remotive',
  },
  {
    id: 'arbeitnow',
    name: 'Arbeitnow',
    tagline: 'Live public tech-jobs API — fetches real roles & apply links.',
    color: '#4F46E5',
    kind: 'api',
    apiSource: 'Arbeitnow',
  },
];

export function JobChannels({ compact = false }: { compact?: boolean }) {
  const { s, mutate, busy } = useWorkspace();
  const defaultQuery =
    s.user.preferences.titles?.split(',')[0]?.trim() ||
    s.user.profile.skills?.split(',').slice(0, 2).join(' ').trim() ||
    'Software Engineer';
  const defaultLoc =
    s.user.preferences.locations?.split(',')[0]?.trim() ||
    s.user.profile.location?.split(',')[0]?.trim() ||
    '';

  const [query, setQuery] = useState(defaultQuery);
  const [location, setLocation] = useState(defaultLoc);
  const [remote, setRemote] = useState(s.user.preferences.mode === 'Remote');
  const [fetching, setFetching] = useState('');
  const [importing, setImporting] = useState(false);

  async function fetchLive(sourceName: string) {
    if (s.user.demo) {
      toast.info('Live external feeds are off in demo mode. Register an account to fetch live public roles.');
      return;
    }
    setFetching(sourceName);
    try {
      const r = await mutate<{ added: number }>('discover', { source: sourceName });
      toast.success(
        r.added
          ? `${r.added} new live jobs fetched from ${sourceName}!`
          : `No new matching roles from ${sourceName} right now.`,
      );
    } catch {
      // toast shown by mutate
    } finally {
      setFetching('');
    }
  }

  return (
    <section className="stack" style={{ gap: 14 }}>
      <div className="panel inset stack" style={{ gap: 12 }}>
        <div className="row between wrapline">
          <div>
            <h2 className="row" style={{ gap: 9 }}>
              <Globe size={19} style={{ color: 'var(--primary-ink)' }} />
              Connected Job Portals &amp; Live Fetch
            </h2>
            <small>
              Fetch real roles from open APIs, or jump straight into pre-filled searches on LinkedIn,
              Naukri, Glassdoor &amp; more with your profile already applied.
            </small>
          </div>
          {!compact && (
            <Button variant="outline" size="sm" onClick={() => setImporting(true)}>
              <Plus size={15} /> Quick import URL / JD
            </Button>
          )}
        </div>

        <div className="row wrapline" style={{ gap: 10 }}>
          <input
            className="grow"
            aria-label="Portal search role or skill"
            placeholder="Role or skill (e.g. Node.js Developer)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ minWidth: 180 }}
          />
          <input
            aria-label="Portal search location"
            placeholder="Location (e.g. Pune, Bengaluru)"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            style={{ minWidth: 160 }}
          />
          <button
            type="button"
            className={'chip ' + (remote ? 'active' : '')}
            onClick={() => setRemote((v) => !v)}
          >
            Remote only
          </button>
        </div>

        <div
          className="jobs-grid"
          style={{
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(265px, 100%), 1fr))',
            gap: 12,
          }}
        >
          {portals.map((p) => {
            const profileUrl = p.profileKey ? s.user.profile[p.profileKey] : '';
            const href = p.buildUrl ? p.buildUrl(query, location, remote) : '';
            const isApiLive = p.kind === 'api' && !s.user.demo;
            return (
              <SpotlightCard
                key={p.id}
                as="article"
                className="pad stack"
              >
                <div className="row between" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 9 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: p.color,
                        flexShrink: 0,
                      }}
                    />
                    <strong style={{ fontSize: 14 }}>{p.name}</strong>
                  </div>
                  {p.kind === 'api' ? (
                    <span className={'pill ' + (isApiLive ? 'green' : 'violet')} style={{ fontSize: 10.5, padding: '3px 8px' }}>
                      <LivePulse tone={isApiLive ? 'green' : 'violet'} size={5} />
                      {isApiLive ? 'Live API' : 'Live mode'}
                    </span>
                  ) : profileUrl ? (
                    <span className="pill green" style={{ fontSize: 10.5, padding: '3px 8px' }}>
                      <CheckCircle2 size={11} /> Profile linked
                    </span>
                  ) : (
                    <span className="pill violet" style={{ fontSize: 10.5, padding: '3px 8px' }}>
                      Search link
                    </span>
                  )}
                </div>
                <small style={{ fontSize: 12 }}>{p.tagline}</small>
                <div className="row wrapline" style={{ gap: 8, marginTop: 'auto' }}>
                  {p.kind === 'api' ? (
                    <Button
                      size="sm"
                      variant={isApiLive ? 'primary' : 'outline'}
                      disabled={busy || fetching === p.apiSource}
                      onClick={() => fetchLive(p.apiSource!)}
                    >
                      <RefreshCw size={13} className={fetching === p.apiSource ? 'spin' : ''} />
                      {fetching === p.apiSource ? 'Fetching…' : 'Fetch live jobs'}
                    </Button>
                  ) : (
                    <Button size="sm" asChild>
                      <a href={href} target="_blank" rel="noreferrer noopener">
                        Search &amp; Apply <ExternalLink size={13} />
                      </a>
                    </Button>
                  )}
                  {p.profileKey && (
                    <Link
                      href="/settings"
                      className="text-btn"
                      style={{ fontSize: 11.5 }}
                    >
                      <Link2 size={12} /> {profileUrl ? 'Edit link' : 'Link profile'}
                    </Link>
                  )}
                </div>
              </SpotlightCard>
            );
          })}
        </div>

        <div className="row wrapline between" style={{ paddingTop: 6, borderTop: '1px solid var(--line)', gap: 10 }}>
          <small className="row" style={{ gap: 6 }}>
            <ShieldCheck size={14} style={{ color: 'var(--green)' }} />
            For your security, we never ask for LinkedIn, Naukri, or Glassdoor passwords. Use your own
            logged-in browser tab + the{' '}
            <Link href="/copilot">AutoApply Copilot extension</Link> for assisted form-filling.
          </small>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/companies">
              <Sparkles size={13} /> Explore company boards
            </Link>
          </Button>
        </div>
      </div>

      {importing && (
        <Modal title="Import a job from LinkedIn, Naukri or Glassdoor" close={() => setImporting(false)}>
          <ImportJob close={() => setImporting(false)} />
        </Modal>
      )}
    </section>
  );
}
