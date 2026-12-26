'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BriefcaseBusiness,
  CornerDownLeft,
  FileText,
  Mail,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import type { Doc, Job, State } from '@/lib/types';

export type PaletteEntry = {
  id: string;
  group: 'Quick actions' | 'Pages' | 'Jobs' | 'Documents';
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  badge?: string;
  run: () => void;
};

export function CommandPalette({
  open,
  onClose,
  s,
  pages,
  dark,
  onToggleTheme,
  onGo,
  onImport,
  onPreviewJob,
  onEditDoc,
}: {
  open: boolean;
  onClose: () => void;
  s: State;
  pages: readonly (readonly [string, string, LucideIcon])[];
  dark: boolean;
  onToggleTheme: () => void;
  onGo: (url: string) => void;
  onImport: () => void;
  onPreviewJob: (job: Job) => void;
  onEditDoc: (doc: Partial<Doc>) => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const quick: PaletteEntry[] = [
      {
        id: 'qa-import',
        group: 'Quick actions',
        title: 'Import a job description',
        subtitle: 'Paste a role URL or description to match',
        icon: Plus,
        run: () => onImport(),
      },
      {
        id: 'qa-review',
        group: 'Quick actions',
        title: 'Open application review queue',
        subtitle: 'Preview documents & approve pending batches',
        icon: Sparkles,
        run: () => onGo('/applications/review'),
      },
      {
        id: 'qa-theme',
        group: 'Quick actions',
        title: dark ? 'Switch to light mode' : 'Switch to dark mode',
        subtitle: 'Change workspace appearance',
        icon: dark ? Sun : Moon,
        run: () => onToggleTheme(),
      },
      {
        id: 'qa-new-resume',
        group: 'Quick actions',
        title: 'Create a new résumé',
        subtitle: 'Open Resume Studio editor',
        icon: FileText,
        run: () => onEditDoc({ kind: 'resume' }),
      },
    ];

    const pageEntries: PaletteEntry[] = pages
      .filter(([href]) => href !== 'admin' || s.user.role === 'admin')
      .map(([href, label, Icon]) => ({
        id: 'pg-' + href,
        group: 'Pages',
        title: label,
        subtitle: '/' + href,
        icon: Icon,
        run: () => onGo('/' + href),
      }));

    const jobEntries: PaletteEntry[] = s.jobs.slice(0, 40).map((j) => ({
      id: 'job-' + j.id,
      group: 'Jobs',
      title: j.data.title,
      subtitle: `${j.data.company} · ${j.data.location || j.data.mode || 'Unspecified'}`,
      badge: j.analysis?.score != null ? `${j.analysis.score}%` : undefined,
      icon: BriefcaseBusiness,
      run: () => onPreviewJob(j),
    }));

    const docEntries: PaletteEntry[] = s.documents.slice(0, 15).map((d) => ({
      id: 'doc-' + d.id,
      group: 'Documents',
      title: d.title,
      subtitle: `${d.kind === 'letter' ? 'Cover letter' : 'Résumé'} · ${d.template}`,
      icon: d.kind === 'letter' ? Mail : FileText,
      run: () => onEditDoc(d),
    }));

    const q = query.trim().toLowerCase();
    const all = [...quick, ...pageEntries, ...jobEntries, ...docEntries];
    if (!q) {
      return [...quick, ...pageEntries.slice(0, 8), ...jobEntries.slice(0, 4), ...docEntries.slice(0, 3)];
    }
    return all
      .filter((item) =>
        `${item.title} ${item.subtitle || ''} ${item.group}`.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [dark, onEditDoc, onGo, onImport, onPreviewJob, onToggleTheme, pages, query, s.documents, s.jobs, s.user.role]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive((i) => (entries.length ? (i + 1) % entries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0));
      } else if (e.key === 'Enter' && entries[active]) {
        e.preventDefault();
        entries[active].run();
        onClose();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, entries, onClose, open]);

  const groups = ['Quick actions', 'Pages', 'Jobs', 'Documents'] as const;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="cmd-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            className="cmd-dialog"
            initial={{ opacity: 0, y: -14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cmd-input-row">
              <Search size={18} style={{ color: 'var(--primary-ink)' }} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a page, search jobs, or run an action…"
                aria-label="Command palette search"
              />
              <button
                type="button"
                className="btn outline-btn small"
                onClick={onClose}
                style={{ padding: '4px 8px', minHeight: 26, fontSize: 11 }}
              >
                Esc
              </button>
            </div>
            <div className="cmd-list">
              {!entries.length && (
                <p className="empty" style={{ padding: '28px 16px' }}>
                  No matches for &ldquo;{query}&rdquo;. Try searching for a role, company, or page name.
                </p>
              )}
              {groups.map((group) => {
                const items = entries.filter((e) => e.group === group);
                if (!items.length) return null;
                return (
                  <div key={group}>
                    <div className="cmd-group-title">{group}</div>
                    {items.map((item) => {
                      const idx = entries.indexOf(item);
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={'cmd-item ' + (idx === active ? 'selected' : '')}
                          onMouseEnter={() => setActive(idx)}
                          onClick={() => {
                            item.run();
                            onClose();
                          }}
                        >
                          <span className="cmd-item-icon">
                            <Icon size={16} />
                          </span>
                          <span className="cmd-item-meta">
                            <strong>{item.title}</strong>
                            {item.subtitle && <small>{item.subtitle}</small>}
                          </span>
                          {item.badge && <span className="pill green">{item.badge}</span>}
                          {idx === active && <CornerDownLeft size={14} />}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            <div className="cmd-foot">
              <span>
                <kbd>↑</kbd> <kbd>↓</kbd> navigate · <kbd>Enter</kbd> select · <kbd>Esc</kbd> close
              </span>
              <span className="tabular-nums">{entries.length} results</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
