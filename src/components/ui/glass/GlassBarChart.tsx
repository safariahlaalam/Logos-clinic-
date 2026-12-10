'use client';

// Rounded bars with a soft gradient (bright at the top, fading down) and one
// highlighted bar in the accent colour. Bars grow from the baseline on first
// display and to their new height when the data changes. Muted axis labels,
// no gridlines. Hover or focus a bar to read its exact value.

import React, { useEffect, useId, useState } from 'react';

export interface GlassBar {
  label: string;
  value: number;
  /** Shown on hover/focus; defaults to the value. */
  valueText?: string;
}

export function GlassBarChart({
  bars,
  highlightIndex,
  height = 140,
  ariaLabel,
}: {
  bars: GlassBar[];
  /** The current or selected period, drawn in the accent colour. */
  highlightIndex?: number;
  height?: number;
  ariaLabel: string;
}) {
  const id = useId().replace(/:/g, '');
  const max = Math.max(1, ...bars.map((b) => b.value));
  const [grown, setGrown] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const hi = highlightIndex ?? bars.length - 1;

  return (
    <figure aria-label={ariaLabel} className="w-full">
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <linearGradient id={`bar-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-bar-top)" />
            <stop offset="100%" stopColor="var(--chart-bar-bottom)" />
          </linearGradient>
          <linearGradient id={`bar-hi-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-hi-top)" />
            <stop offset="100%" stopColor="var(--chart-hi-bottom)" />
          </linearGradient>
        </defs>
      </svg>
      <div className="flex items-end gap-2" style={{ height }} dir="ltr">
        {bars.map((b, i) => {
          const h = Math.max(4, (b.value / max) * (height - 20));
          const isHi = i === hi;
          return (
            <div
              key={b.label + i}
              className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {hover === i && (
                <span className="num absolute -top-1 z-10 -translate-y-full whitespace-nowrap rounded-full border border-[var(--glass-edge)] bg-[var(--glass-fill-strong)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-strong)] backdrop-blur-md">
                  {b.valueText ?? b.value.toLocaleString('en-US')}
                </span>
              )}
              <svg
                width="100%"
                height={h}
                className="block origin-bottom"
                style={{
                  transform: `scaleY(${grown ? 1 : 0})`,
                  transition: `transform var(--dur-draw) var(--ease-settle) ${i * 35}ms, height var(--dur-settle) var(--ease-settle)`,
                  filter: isHi ? 'drop-shadow(0 6px 14px var(--accent-glow))' : undefined,
                }}
                role="img"
                tabIndex={0}
                aria-label={`${b.label}: ${b.valueText ?? b.value}`}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                preserveAspectRatio="none"
                viewBox={`0 0 10 ${h}`}
              >
                <rect x="0" y="0" width="10" height={h} rx="4" ry="4" fill={`url(#${isHi ? 'bar-hi-' : 'bar-'}${id})`} />
              </svg>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2" dir="ltr">
        {bars.map((b, i) => (
          <span key={b.label + i} className={`num min-w-0 flex-1 truncate text-center text-[10px] ${i === hi ? 'font-semibold text-[var(--text-strong)]' : 'text-[var(--text-faint)]'}`}>
            {b.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
