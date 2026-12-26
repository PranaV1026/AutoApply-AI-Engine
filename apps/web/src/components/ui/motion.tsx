'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useSpring, useTransform } from 'framer-motion';

export function AnimatedNumber({ value, suffix = '' }: { value: number; suffix?: string }) {
  const spring = useSpring(0, { stiffness: 90, damping: 20, mass: 0.6 });
  const display = useTransform(spring, (latest) => Math.round(latest).toLocaleString('en-IN') + suffix);
  const [text, setText] = useState(() => Math.round(value).toLocaleString('en-IN') + suffix);

  useEffect(() => {
    spring.set(value);
    const unsub = display.on('change', (v) => setText(v));
    return () => unsub();
  }, [value, spring, display]);

  return <span className="tabular-nums">{text}</span>;
}

export function ScoreRing({
  score,
  size = 64,
  stroke = 6,
  label,
}: {
  score: number | null | undefined;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const val = score == null ? 0 : Math.max(0, Math.min(100, score));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (val / 100) * circ;
  const color =
    score == null
      ? 'var(--line)'
      : val >= 85
        ? '#10b981'
        : val >= 70
          ? '#4f46e5'
          : val >= 50
            ? '#f59e0b'
            : '#f43f5e';
  const track = 'color-mix(in srgb, var(--line) 80%, transparent)';

  return (
    <div
      className="score-ring"
      style={{ width: size, height: size }}
      aria-label={score == null ? 'Unscored' : `${val}% match`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {score != null && (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <span className="score-ring-text">
        <strong className="tabular-nums" style={{ fontSize: size >= 90 ? size * 0.27 : size * 0.26 }}>
          {score == null ? '—' : `${val}%`}
        </strong>
        {label && <small style={{ fontSize: Math.max(9, size * 0.11) }}>{label}</small>}
      </span>
    </div>
  );
}

export function SpotlightCard({
  children,
  className = '',
  as = 'div',
  onClick,
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'article';
  onClick?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ x: 0, y: 0, active: false });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setSpot({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
  };

  const Tag = as as 'div';

  return (
    <Tag
      ref={ref}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={() => setSpot((p) => ({ ...p, active: false }))}
      className={`spotlight-card panel ${className}`}
      style={
        {
          '--mx': `${spot.x}px`,
          '--my': `${spot.y}px`,
          '--mo': spot.active ? 1 : 0,
        } as React.CSSProperties
      }
    >
      {children}
    </Tag>
  );
}

export function MotionPage({ children, pageKey }: { children: ReactNode; pageKey: string }) {
  return (
    <motion.div
      key={pageKey}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      className="motion-page"
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: 0.045 } },
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 12, scale: 0.985 },
        show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } },
      }}
    >
      {children}
    </motion.div>
  );
}

export function LivePulse({ tone = 'green', size = 8 }: { tone?: 'green' | 'violet' | 'amber' | 'red'; size?: number }) {
  const palette = {
    green: '#10b981',
    violet: '#6366f1',
    amber: '#f59e0b',
    red: '#ef4444',
  };
  return (
    <span
      className="live-pulse"
      style={{ '--pulse-color': palette[tone], width: size, height: size } as React.CSSProperties}
      aria-hidden="true"
    />
  );
}

export function AnimatedBar({
  value,
  max = 100,
  tone = 'violet',
  height = 7,
}: {
  value: number;
  max?: number;
  tone?: 'violet' | 'green' | 'amber' | 'red';
  height?: number;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const fill = {
    violet: 'linear-gradient(90deg, #4f46e5, #818cf8)',
    green: 'linear-gradient(90deg, #059669, #34d399)',
    amber: 'linear-gradient(90deg, #d97706, #fbbf24)',
    red: 'linear-gradient(90deg, #e11d48, #fb7185)',
  }[tone];

  return (
    <div className="anim-bar" style={{ height }}>
      <motion.span
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        style={{ background: fill }}
      />
    </div>
  );
}

const confettiColors = ['#4f46e5', '#7c3aed', '#10b981', '#f59e0b', '#06b6d4', '#ec4899'];

export function ConfettiBurst({ trigger }: { trigger: number }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!trigger) return;
    setVisible(true);
    const id = setTimeout(() => setVisible(false), 1200);
    return () => clearTimeout(id);
  }, [trigger]);

  if (!visible) return null;

  return (
    <div className="confetti-burst" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => {
        const angle = (i / 24) * Math.PI * 2;
        const dist = 70 + (i % 4) * 38;
        const tx = Math.cos(angle) * dist;
        const ty = Math.sin(angle) * dist - 40;
        const color = confettiColors[i % confettiColors.length];
        return (
          <motion.i
            key={`${trigger}-${i}`}
            initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 }}
            animate={{ x: tx, y: ty, scale: [0, 1.1, 0.8], rotate: (i % 2 ? 1 : -1) * 260, opacity: 0 }}
            transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
            style={{ background: color }}
          />
        );
      })}
    </div>
  );
}
