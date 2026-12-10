'use client';

// Radial gauge: a thin ring track, a gradient arc that draws on first display
// and sweeps to new values, a big light number in the centre and a small
// legend with dots. Colours come from the theme tokens.

import React, { useEffect, useId, useState } from 'react';
import { CountUp } from './CountUp';

export interface GaugeLegendItem {
  label: React.ReactNode;
  value?: React.ReactNode;
  /** CSS colour, normally a token such as var(--clinic-accent). */
  color: string;
}

export function RadialGauge({
  percent,
  center,
  caption,
  legend,
  size = 168,
  stroke = 9,
  tone = 'accent',
}: {
  /** 0–100 */
  percent: number;
  /** Number shown in the middle (counts up). Defaults to the percentage. */
  center?: number;
  caption?: React.ReactNode;
  legend?: GaugeLegendItem[];
  size?: number;
  stroke?: number;
  tone?: 'accent' | 'alert';
}) {
  const id = useId().replace(/:/g, '');
  // Room around the arc for the dashed outer ring.
  const r = (size - stroke) / 2 - 10;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  // Draw from empty on first display, then sweep between values.
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setDrawn(p));
    return () => cancelAnimationFrame(raf);
  }, [p]);
  const start = tone === 'alert' ? 'var(--status-alert)' : 'var(--clinic-accent)';
  const end = tone === 'alert' ? 'var(--status-critical)' : 'color-mix(in oklab, var(--clinic-accent) 55%, var(--clinic-ink))';

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
          <defs>
            <linearGradient id={`g-${id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={start} />
              <stop offset="100%" stopColor={end} />
            </linearGradient>
          </defs>
          <circle cx={size / 2} cy={size / 2} r={r + stroke / 2 + 7} fill="none" stroke="var(--text-faint)" strokeWidth={1} strokeDasharray="1.5 5" opacity={0.7} />
          <circle cx={size / 2} cy={size / 2} r={r - stroke / 2 - 6} fill="none" stroke="var(--chart-track)" strokeWidth={1} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--chart-track)" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#g-${id})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - drawn / 100)}
            style={{
              transition: 'stroke-dashoffset var(--dur-draw) var(--ease-out)',
              filter: 'drop-shadow(0 0 6px var(--accent-glow))',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <CountUp value={center ?? p} className="num-hero text-4xl text-[var(--text-strong)]" />
          {caption && <span className="micro-label mt-1.5">{caption}</span>}
        </div>
      </div>
      {legend && legend.length > 0 && (
        <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
          {legend.map((item, i) => (
            <li key={i} className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-soft)]">
              <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
              {item.label}
              {item.value !== undefined && <span className="num font-semibold text-[var(--text-strong)]">{item.value}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
