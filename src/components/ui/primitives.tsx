'use client';

// Shared building blocks for every LOGOS screen: page header, stat card,
// segmented tabs, meter and status pill. They use only the --clinic-* and
// --alert-* tokens, so light/dark and Arabic/English come for free.

import React from 'react';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Info, Minus, XCircle } from 'lucide-react';
import { CountUpText } from './glass/CountUp';
import { PillNav } from './glass/PillNav';
import { diveIn } from '@/lib/ui/transitions';

type IconType = React.ComponentType<{ className?: string }>;

export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  actions,
}: {
  icon?: IconType;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div data-dive-target className="logos-card glass-island is-primary rise-in flex flex-wrap items-start justify-between gap-3 p-5">
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-wash)] text-[var(--accent-text)] shadow-[0_0_24px_-6px_var(--accent-glow)]">
            <Icon className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight tracking-tight text-[var(--text-strong)]">{title}</h2>
          {subtitle && (
            <p className="mt-0.5 line-clamp-1 text-[11.5px] text-[var(--text-faint)]" title={typeof subtitle === 'string' ? subtitle : undefined}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export type Tone = 'neutral' | 'good' | 'bad' | 'warning' | 'info';

const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-[var(--clinic-secondary)]',
  good: 'text-[var(--alert-success)]',
  bad: 'text-[var(--alert-critical)]',
  warning: 'text-[var(--alert-warning)]',
  info: 'text-[var(--alert-info)]',
};
const TONE_SOFT: Record<Tone, string> = {
  neutral: 'bg-[var(--clinic-subtle)]',
  good: 'bg-[var(--alert-success-soft)]',
  bad: 'bg-[var(--alert-danger-soft)]',
  warning: 'bg-[var(--alert-warning-soft)]',
  info: 'bg-[var(--alert-info-soft)]',
};
const TONE_ICON: Record<Tone, IconType> = {
  neutral: Info,
  good: CheckCircle2,
  bad: XCircle,
  warning: AlertTriangle,
  info: Info,
};

/**
 * One figure with its label. The value stays in the main ink; meaning (good,
 * bad, warning) is carried by the hint line with an icon, never by colour alone.
 */
export function StatCard({
  label,
  value,
  hint,
  tone = 'neutral',
  icon: Icon,
  delta,
  onClick,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: Tone;
  icon?: IconType;
  /** Change vs a named period; `good` says whether this direction is good news. */
  delta?: { text: string; direction: 'up' | 'down' | 'flat'; good: boolean };
  onClick?: () => void;
}) {
  const ToneIcon = TONE_ICON[tone];
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="micro-label">{label}</span>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-[var(--text-faint)]" />}
      </div>
      <div className="num-hero mt-3 truncate text-start text-[1.9rem] text-[var(--text-strong)]">
        <span dir="ltr">{typeof value === 'string' || typeof value === 'number' ? <CountUpText text={String(value)} /> : value}</span>
      </div>
      {(hint || delta) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          {delta && (
            <span
              className={`num inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold ${
                delta.direction === 'flat' ? TONE_TEXT.neutral : delta.good ? TONE_TEXT.good : TONE_TEXT.bad
              } ${delta.direction === 'flat' ? TONE_SOFT.neutral : delta.good ? TONE_SOFT.good : TONE_SOFT.bad}`}
              dir="ltr"
            >
              {delta.direction === 'up' ? <ArrowUpRight className="h-3 w-3" /> : delta.direction === 'down' ? <ArrowDownRight className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
              {delta.text}
            </span>
          )}
          {hint && (
            <span className={`inline-flex items-center gap-1 ${tone === 'neutral' ? 'text-[var(--clinic-muted)]' : `font-semibold ${TONE_TEXT[tone]}`}`}>
              {tone !== 'neutral' && <ToneIcon className="h-3 w-3 shrink-0" />}
              {hint}
            </span>
          )}
        </div>
      )}
    </>
  );
  const cls = 'logos-card rise-in block w-full p-4 text-start';
  return onClick ? (
    <button type="button" onClick={(e) => diveIn(e.currentTarget, onClick)} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function StatGrid({ children, cols = 4 }: { children: React.ReactNode; cols?: 2 | 3 | 4 | 5 }) {
  const c = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4', 5: 'sm:grid-cols-3 lg:grid-cols-5' }[cols];
  return <div className={`grid grid-cols-2 gap-[var(--gap-island)] ${c}`}>{children}</div>;
}

export interface TabItem<T extends string> {
  id: T;
  label: React.ReactNode;
  icon?: IconType;
  badge?: number | string;
}

/** One row of tabs. Scrolls sideways on narrow screens instead of wrapping. */
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  stretch,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  stretch?: boolean;
}) {
  return (
    <PillNav as="div" orientation="horizontal" role="tablist" aria-label={ariaLabel} className="logos-card flex gap-1 overflow-x-auto rounded-full p-1">
      {items.map(({ id, label, icon: Icon, badge }) => {
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            data-nav-row
            data-active={active ? 'true' : 'false'}
            onClick={() => onChange(id)}
            className={`inline-flex min-h-[2.5rem] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold ${
              stretch ? 'flex-1' : ''
            }`}
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            {label}
            {badge !== undefined && badge !== 0 && (
              <span className="num rounded-full bg-[var(--accent-wash)] px-1.5 text-[10px] text-[var(--accent-text)]">{badge}</span>
            )}
          </button>
        );
      })}
    </PillNav>
  );
}

/**
 * A filled bar showing part of a whole. Severity (accent → warning → critical)
 * colours the fill; the track is a lighter step of the same colour.
 */
export function Meter({
  label,
  valueText,
  percent,
  warnAt = 80,
  criticalAt = 100,
  invert,
}: {
  label?: React.ReactNode;
  valueText?: React.ReactNode;
  percent: number;
  warnAt?: number;
  criticalAt?: number;
  /** For "progress towards a goal", where a full bar is good news. */
  invert?: boolean;
}) {
  const p = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const fill = invert
    ? p >= 100
      ? 'var(--alert-success)'
      : 'var(--clinic-accent)'
    : p >= criticalAt
      ? 'var(--alert-critical)'
      : p >= warnAt
        ? 'var(--alert-warning)'
        : 'var(--clinic-accent)';
  return (
    <div>
      {(label || valueText) && (
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-[var(--clinic-secondary)]">{label}</span>
          <span className="font-semibold text-[var(--clinic-ink)]" dir="ltr">{valueText}</span>
        </div>
      )}
      <div
        className="h-1.5 overflow-hidden rounded-full"
        style={{ background: 'var(--chart-track)' }}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(p)}
        aria-label={typeof label === 'string' ? label : undefined}
        aria-valuetext={typeof valueText === 'string' ? valueText : undefined}
      >
        <div
          className="h-full origin-[left_center] rounded-full rtl:origin-[right_center]"
          style={{ width: '100%', transform: `scaleX(${p / 100})`, background: fill, boxShadow: `0 0 10px -2px ${fill}`, transition: 'transform var(--dur-draw) var(--ease-settle)' }}
        />
      </div>
    </div>
  );
}

/** Small label for a state. Always text plus icon, never colour alone. */
const PILL_TONE: Record<Tone, string> = { neutral: 'free', good: 'live', bad: 'critical', warning: 'alert', info: 'accent' };

export function StatusPill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className="status-pill" data-tone={PILL_TONE[tone]} data-pulse={tone === 'bad' || tone === 'warning' ? 'true' : 'false'}>
      <span className="status-pill__dot" aria-hidden="true" />
      {children}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, hint }: { icon?: IconType; title: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-inner)] border border-dashed border-[var(--glass-edge)] bg-[var(--glass-fill-quiet)] px-4 py-8 text-center">
      {Icon && <Icon className="h-6 w-6 text-[var(--clinic-muted)]" />}
      <p className="text-sm font-bold text-[var(--clinic-ink)]">{title}</p>
      {hint && <p className="max-w-md text-xs text-[var(--clinic-secondary)]">{hint}</p>}
    </div>
  );
}
