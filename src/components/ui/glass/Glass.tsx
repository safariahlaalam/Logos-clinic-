'use client';

// Small glass building blocks: island, chip, status pill and buttons.
// Styles live in src/styles/glass-ui.css; colours come from the theme.

import React from 'react';

type IconType = React.ComponentType<{ className?: string }>;

export function GlassIsland({
  children,
  className = '',
  primary,
  interactive,
  riseIndex,
  as: Tag = 'section',
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  /** Brighter, with a soft accent glow: the main island of a screen. */
  primary?: boolean;
  /** Lifts slightly on hover. */
  interactive?: boolean;
  /** Rise into place, staggered by this index. */
  riseIndex?: number;
  as?: 'section' | 'div' | 'article' | 'aside';
} & React.HTMLAttributes<HTMLElement>) {
  const style = riseIndex !== undefined ? ({ ...rest.style, ['--rise-index' as string]: riseIndex } as React.CSSProperties) : rest.style;
  return (
    <Tag
      {...rest}
      style={style}
      className={`glass-island ${primary ? 'is-primary' : ''} ${interactive ? 'is-interactive' : ''} ${riseIndex !== undefined ? 'rise-in' : ''} ${className}`}
    >
      {children}
    </Tag>
  );
}

export function Chip({
  selected,
  icon: Icon,
  children,
  className = '',
  ...rest
}: {
  selected?: boolean;
  icon?: IconType;
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={Boolean(selected)} {...rest} className={`glass-chip ${className}`}>
      {Icon && <Icon className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

export type PillTone = 'live' | 'free' | 'alert' | 'critical' | 'accent';

export function GlassStatusPill({
  tone,
  pulse,
  children,
  className = '',
}: {
  tone: PillTone;
  /** Gentle pulse; alerts pulse slightly faster. */
  pulse?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={`status-pill ${className}`} data-tone={tone} data-pulse={pulse ? 'true' : 'false'}>
      <span className="status-pill__dot" aria-hidden="true" />
      {children}
    </span>
  );
}

export function GlassButton({
  variant = 'secondary',
  icon: Icon,
  children,
  className = '',
  ...rest
}: {
  variant?: 'primary' | 'secondary';
  icon?: IconType;
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-[2.5rem] items-center justify-center gap-2 px-4 text-xs font-semibold disabled:opacity-50 ${
        variant === 'primary' ? 'glass-btn-primary' : 'glass-btn'
      } ${className}`}
    >
      {Icon && <Icon className="h-4 w-4" />}
      {children}
    </button>
  );
}
