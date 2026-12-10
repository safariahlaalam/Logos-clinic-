'use client';

// Lightweight SVG charts for LOGOS (no chart library: works offline on clinic
// PCs and keeps the bundle small). Colours come from --chart-* tokens, which
// are validated for colour-blind separation on both the light and dark card
// surface. Every chart has a legend (2+ series), a hover/keyboard readout and
// a table view, so no value depends on colour or on hovering.
//
// Time runs left to right in both languages (dir="ltr" plot), as on printed
// Arabic financial reports; titles, legend and table follow the page direction.

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

export const CHART_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)'] as const;

export interface ChartSeries {
  key: string;
  label: string;
  /** Defaults to the series' slot in CHART_COLORS (fixed order, never cycled). */
  color?: string;
  values: Array<number | null>;
  /** Projection drawn dashed (line charts only). */
  dashed?: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** 0 / 250K / 1.5M style labels for axes. */
export function compactNumber(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e9) return `${sign}${trim(a / 1e9)}B`;
  if (a >= 1e6) return `${sign}${trim(a / 1e6)}M`;
  if (a >= 1e4) return `${sign}${trim(a / 1e3)}K`;
  return `${sign}${a.toLocaleString('en-US', { maximumFractionDigits: a < 10 ? 2 : 0 })}`;
}

function NoData({ isAr, height }: { isAr: boolean; height: number }) {
  return (
    <div className="flex items-center justify-center rounded-xl border border-dashed border-[var(--clinic-border)] text-[11px] text-[var(--clinic-muted)]" style={{ height }}>
      {isAr ? 'لا توجد بيانات لهذه الفترة بعد.' : 'No data for this period yet.'}
    </div>
  );
}
const trim = (v: number) => (v >= 100 ? Math.round(v).toString() : v >= 10 ? (Math.round(v * 10) / 10).toString() : (Math.round(v * 100) / 100).toString());

function niceStep(range: number, count: number): number {
  const raw = range / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const norm = raw / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
}

function niceDomain(values: number[], count = 4): { min: number; max: number; ticks: number[] } {
  let lo = Math.min(0, ...values);
  let hi = Math.max(0, ...values);
  if (lo === hi) hi = lo + 1;
  const step = niceStep(hi - lo, count);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { min: lo, max: hi, ticks };
}

/** Measures an element's width; a callback ref so it also works when the element mounts later. */
function useWidth<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [w, setW] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    setW(el.clientWidth);
    observer.current = new ResizeObserver(() => setW(el.clientWidth));
    observer.current.observe(el);
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);
  return [ref, w];
}

/** Rectangle with 4px rounded data end and a square baseline end. */
function barPath(x: number, y0: number, y1: number, w: number): string {
  const up = y1 < y0;
  const h = Math.abs(y1 - y0);
  if (h < 0.5) return '';
  const r = Math.min(4, w / 2, h);
  if (up) {
    return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 + r} V${y0} Z`;
  }
  return `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 - r} V${y0} Z`;
}

const seriesColor = (s: ChartSeries, i: number) => s.color ?? CHART_COLORS[i % CHART_COLORS.length];

// ---------------------------------------------------------------------------
// Shared chrome: legend, tooltip, table view
// ---------------------------------------------------------------------------

export function ChartLegend({ series, kind }: { series: Array<{ label: string; color: string; dashed?: boolean }>; kind: 'bar' | 'line' }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--clinic-secondary)]">
      {series.map((s) => (
        <li key={s.label} className="inline-flex items-center gap-1.5">
          {kind === 'bar' ? (
            <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: s.color }} />
          ) : (
            <svg width="16" height="6" aria-hidden="true">
              <line x1="1" y1="3" x2="15" y2="3" stroke={s.color} strokeWidth="2" strokeLinecap="round" strokeDasharray={s.dashed ? '3 3' : undefined} />
            </svg>
          )}
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function Tooltip({ x, containerWidth, title, rows }: { x: number; containerWidth: number; title: string; rows: Array<{ label: string; value: string; color: string; dashed?: boolean }> }) {
  // Keep the box inside the chart: flip to the left of the pointer near the right edge.
  const flip = x > containerWidth * 0.6;
  return (
    <div
      className="pointer-events-none absolute top-1 z-10 min-w-[9rem] rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-elevated)] px-3 py-2 text-[11px] shadow-clinical-lg"
      style={flip ? { right: Math.max(4, containerWidth - x + 12) } : { left: x + 12 }}
      role="status"
    >
      <div className="mb-1 font-bold text-[var(--clinic-secondary)]">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[var(--clinic-secondary)]">
            <svg width="12" height="4" aria-hidden="true">
              <line x1="1" y1="2" x2="11" y2="2" stroke={r.color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={r.dashed ? '2 2' : undefined} />
            </svg>
            {r.label}
          </span>
          <span className="font-black text-[var(--clinic-ink)]">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

function TableView({ isAr, categories, series, format, categoryHeader }: { isAr: boolean; categories: string[]; series: ChartSeries[]; format: (n: number) => string; categoryHeader: string }) {
  return (
    <details className="mt-2 text-[11px]">
      <summary className="cursor-pointer select-none font-bold text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]">
        {isAr ? 'عرض الأرقام كجدول' : 'Show as table'}
      </summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-[var(--clinic-border)]">
        <table className="w-full">
          <thead className="sticky top-0 bg-[var(--clinic-subtle)]">
            <tr>
              <th className="px-2 py-1.5 text-start font-bold text-[var(--clinic-secondary)]">{categoryHeader}</th>
              {series.map((s) => (
                <th key={s.key} className="px-2 py-1.5 text-end font-bold text-[var(--clinic-secondary)]">{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {categories.map((c, i) => (
              <tr key={`${c}-${i}`} className="border-t border-[var(--clinic-border)]">
                <td className="px-2 py-1 text-[var(--clinic-ink)]">{c}</td>
                {series.map((s) => (
                  <td key={s.key} className="px-2 py-1 text-end tabular-nums text-[var(--clinic-ink)]" dir="ltr">
                    {s.values[i] === null || s.values[i] === undefined ? '—' : format(s.values[i] as number)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ---------------------------------------------------------------------------
// Column chart (one or more series per category)
// ---------------------------------------------------------------------------

export function ColumnChart({
  categories,
  series,
  format = (n) => n.toLocaleString('en-US'),
  height = 220,
  ariaLabel,
  isAr,
  categoryHeader,
  highlightIndex,
}: {
  categories: string[];
  series: ChartSeries[];
  format?: (n: number) => string;
  height?: number;
  ariaLabel: string;
  isAr: boolean;
  categoryHeader?: string;
  /** e.g. the current month, outlined to stand out. */
  highlightIndex?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  // Bars grow from the baseline on first display.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const gid = useId().replace(/:/g, '');
  const colored = series.map((s, i) => ({ ...s, color: series.length === 1 ? 'var(--clinic-accent)' : seriesColor(s, i) }));
  const single = colored.length === 1;
  const all = colored.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const { min, max, ticks } = useMemo(() => niceDomain(all.length ? all : [0]), [all.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const padL = 44, padR = 8, padT = 10, padB = 24;
  const plotW = Math.max(10, width - padL - padR);
  const plotH = height - padT - padB;
  const y = (v: number) => padT + ((max - v) / (max - min || 1)) * plotH;
  const band = plotW / Math.max(1, categories.length);
  const k = colored.length;
  const barW = Math.max(2, Math.min(24, (band * 0.72 - (k - 1) * 2) / k));
  const groupW = barW * k + (k - 1) * 2;
  const labelEvery = Math.max(1, Math.ceil(categories.length / Math.max(1, plotW / 56)));

  if (!all.some((v) => v !== 0)) return <NoData isAr={isAr} height={height} />;

  return (
    <figure className="m-0" aria-label={ariaLabel}>
      <ChartLegend series={colored} kind="bar" />
      <div ref={ref} className="relative mt-2" dir="ltr" onPointerLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={ariaLabel}>
            {/* One series: soft neutral bars, the highlighted period in the accent. */}
            <defs>
              <linearGradient id={`cb-${gid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-bar-top)" />
                <stop offset="100%" stopColor="var(--chart-bar-bottom)" />
              </linearGradient>
              <linearGradient id={`cbh-${gid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-hi-top)" />
                <stop offset="100%" stopColor="var(--chart-hi-bottom)" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                {t === 0 && <line x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} stroke="var(--chart-baseline)" strokeWidth={1} />}
                <text x={padL - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize="10" fill="var(--clinic-muted)" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {compactNumber(t)}
                </text>
              </g>
            ))}
            {categories.map((c, i) => {
              const gx = padL + band * i + (band - groupW) / 2;
              return (
                <g key={`${c}-${i}`}>
                  {hover === i && <rect x={padL + band * i} y={padT} width={band} height={plotH} fill="var(--chart-hover)" />}
                  <g
                    style={{
                      transformBox: 'view-box',
                      transformOrigin: `0 ${y(0)}px`,
                      transform: `scaleY(${grown ? 1 : 0})`,
                      transition: `transform var(--dur-draw) var(--ease-settle) ${Math.min(i, 24) * 25}ms`,
                    }}
                  >
                    {colored.map((s, si) => {
                      const v = s.values[i];
                      if (v === null || v === undefined || v === 0) return null;
                      const fill = single ? `url(#${highlightIndex === i ? 'cbh' : 'cb'}-${gid})` : s.color;
                      return (
                        <path
                          key={s.key}
                          d={barPath(gx + si * (barW + 2), y(0), y(v), barW)}
                          fill={fill}
                          opacity={hover === null || hover === i ? 1 : 0.55}
                          style={single && highlightIndex === i ? { filter: 'drop-shadow(0 6px 12px var(--accent-glow))' } : undefined}
                        />
                      );
                    })}
                  </g>
                  {!single && highlightIndex === i && <rect x={padL + band * i + 1} y={padT} width={band - 2} height={plotH} fill="none" stroke="var(--chart-baseline)" strokeWidth={1} rx={4} />}
                  {i % labelEvery === 0 && (
                    <text x={padL + band * i + band / 2} y={height - 8} textAnchor="middle" fontSize="10" fill="var(--clinic-muted)">
                      {c}
                    </text>
                  )}
                  {/* Hit target: the whole column band, not just the painted bar. */}
                  <rect
                    x={padL + band * i}
                    y={padT}
                    width={band}
                    height={plotH}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${c}: ${colored.map((s) => `${s.label} ${s.values[i] === null ? '—' : format(s.values[i] as number)}`).join('، ')}`}
                    onPointerEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    style={{ outline: 'none', cursor: 'default' }}
                  />
                </g>
              );
            })}
          </svg>
        )}
        {hover !== null && width > 0 && (
          <Tooltip
            x={padL + band * hover + band / 2}
            containerWidth={width}
            title={categories[hover]}
            rows={colored.map((s) => ({ label: s.label, color: s.color, value: s.values[hover] === null ? '—' : format(s.values[hover] as number) }))}
          />
        )}
      </div>
      <TableView isAr={isAr} categories={categories} series={colored} format={format} categoryHeader={categoryHeader ?? (isAr ? 'الفترة' : 'Period')} />
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Line chart (with optional range band, e.g. a forecast interval)
// ---------------------------------------------------------------------------

export function LineChart({
  labels,
  series,
  band,
  format = (n) => n.toLocaleString('en-US'),
  height = 220,
  ariaLabel,
  isAr,
  categoryHeader,
}: {
  labels: string[];
  series: ChartSeries[];
  band?: { label: string; lower: Array<number | null>; upper: Array<number | null> };
  format?: (n: number) => string;
  height?: number;
  ariaLabel: string;
  isAr: boolean;
  categoryHeader?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gradId = useId();
  const colored = series.map((s, i) => ({ ...s, color: seriesColor(s, i) }));
  const all = [
    ...colored.flatMap((s) => s.values),
    ...(band ? [...band.lower, ...band.upper] : []),
  ].filter((v): v is number => v !== null && v !== undefined);
  const { min, max, ticks } = useMemo(() => niceDomain(all.length ? all : [0]), [all.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const padL = 44, padR = 12, padT = 10, padB = 24;
  const plotW = Math.max(10, width - padL - padR);
  const plotH = height - padT - padB;
  const n = labels.length;
  const x = (i: number) => padL + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => padT + ((max - v) / (max - min || 1)) * plotH;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(1, plotW / 64)));

  const pathFor = (vals: Array<number | null>) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null || v === undefined) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      pen = true;
    });
    return d;
  };
  const bandPath = (() => {
    if (!band) return '';
    const idx = band.lower.map((v, i) => (v !== null && band.upper[i] !== null ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 2) return '';
    const top = idx.map((i, j) => `${j ? 'L' : 'M'}${x(i).toFixed(1)},${y(band.upper[i] as number).toFixed(1)}`).join(' ');
    const bottom = [...idx].reverse().map((i) => `L${x(i).toFixed(1)},${y(band.lower[i] as number).toFixed(1)}`).join(' ');
    return `${top} ${bottom} Z`;
  })();

  const nearest = (clientX: number, rectLeft: number) => {
    const px = clientX - rectLeft;
    if (n <= 1) return 0;
    return Math.max(0, Math.min(n - 1, Math.round(((px - padL) / plotW) * (n - 1))));
  };

  const tableSeries: ChartSeries[] = band
    ? [...colored, { key: '__lo', label: `${band.label} ↓`, values: band.lower }, { key: '__hi', label: `${band.label} ↑`, values: band.upper }]
    : colored;

  if (!all.some((v) => v !== 0)) return <NoData isAr={isAr} height={height} />;

  return (
    <figure className="m-0" aria-label={ariaLabel}>
      <ChartLegend
        series={[...colored.map((s) => ({ label: s.label, color: s.color, dashed: s.dashed })), ...(band ? [{ label: band.label, color: 'var(--chart-band)' }] : [])]}
        kind="line"
      />
      <div ref={ref} className="relative mt-2" dir="ltr">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={ariaLabel}
            tabIndex={0}
            style={{ outline: 'none' }}
            onPointerMove={(e) => setHover(nearest(e.clientX, (e.currentTarget as SVGSVGElement).getBoundingClientRect().left))}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover((h) => h ?? n - 1)}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
              if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? n) - 1));
            }}
          >
            <defs>
              <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={colored[0]?.color ?? 'var(--chart-1)'} stopOpacity="0.12" />
                <stop offset="1" stopColor={colored[0]?.color ?? 'var(--chart-1)'} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--chart-baseline)' : 'var(--chart-grid)'} strokeWidth={1} />
                <text x={padL - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize="10" fill="var(--clinic-muted)" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {compactNumber(t)}
                </text>
              </g>
            ))}
            {bandPath && <path d={bandPath} fill="var(--chart-band)" />}
            {colored[0] && !colored[0].dashed && colored.length === 1 && (
              <path d={`${pathFor(colored[0].values)} L${x(n - 1)},${y(Math.max(min, 0))} L${x(0)},${y(Math.max(min, 0))} Z`} fill={`url(#${gradId})`} />
            )}
            {colored.map((s) => (
              <path key={s.key} d={pathFor(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 4' : undefined} />
            ))}
            {/* End markers with a surface ring. */}
            {colored.map((s) => {
              const last = s.values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0).pop();
              if (last === undefined) return null;
              return <circle key={s.key} cx={x(last)} cy={y(s.values[last] as number)} r={4} fill={s.color} stroke="var(--clinic-card)" strokeWidth={2} />;
            })}
            {labels.map((l, i) =>
              i % labelEvery === 0 || i === n - 1 ? (
                <text key={`${l}-${i}`} x={x(i)} y={height - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fontSize="10" fill="var(--clinic-muted)">
                  {l}
                </text>
              ) : null
            )}
            {hover !== null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + plotH} stroke="var(--chart-baseline)" strokeWidth={1} />
                {colored.map((s) =>
                  s.values[hover] === null || s.values[hover] === undefined ? null : (
                    <circle key={s.key} cx={x(hover)} cy={y(s.values[hover] as number)} r={4} fill={s.color} stroke="var(--clinic-card)" strokeWidth={2} />
                  )
                )}
              </g>
            )}
          </svg>
        )}
        {hover !== null && width > 0 && (
          <Tooltip
            x={x(hover)}
            containerWidth={width}
            title={labels[hover]}
            rows={[
              ...colored
                .filter((s) => s.values[hover] !== null && s.values[hover] !== undefined)
                .map((s) => ({ label: s.label, color: s.color, dashed: s.dashed, value: format(s.values[hover] as number) })),
              ...(band && band.lower[hover] !== null && band.upper[hover] !== null
                ? [{ label: band.label, color: 'var(--chart-1)', value: `${format(band.lower[hover] as number)} – ${format(band.upper[hover] as number)}` }]
                : []),
            ]}
          />
        )}
      </div>
      <TableView isAr={isAr} categories={labels} series={tableSeries} format={format} categoryHeader={categoryHeader ?? (isAr ? 'التاريخ' : 'Date')} />
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Horizontal bars for ranked lists (services, doctors). Signed values diverge
// from a shared zero line: positive in --chart-1, negative in --chart-negative.
// ---------------------------------------------------------------------------

export function BarList({
  rows,
  format = (n) => n.toLocaleString('en-US'),
  ariaLabel,
}: {
  rows: Array<{ key: string; label: React.ReactNode; value: number; hint?: React.ReactNode }>;
  format?: (n: number) => string;
  ariaLabel: string;
}) {
  const hasNeg = rows.some((r) => r.value < 0);
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <ul className="space-y-2" aria-label={ariaLabel}>
      {rows.map((r) => {
        const pct = (Math.abs(r.value) / maxAbs) * (hasNeg ? 50 : 100);
        const neg = r.value < 0;
        return (
          <li key={r.key} className="text-[11px]" title={`${typeof r.label === 'string' ? r.label : ''} ${format(r.value)}`.trim()}>
            <div className="mb-0.5 flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-[var(--clinic-ink)]">{r.label}</span>
              <span className="shrink-0 font-bold text-[var(--clinic-ink)]" dir="ltr">{format(r.value)}</span>
            </div>
            {/* Signed lists keep negative on the left of a centre line; unsigned bars grow from the reading side. */}
            <div className="relative h-2" dir={hasNeg ? 'ltr' : undefined}>
              {hasNeg && <span className="absolute inset-y-[-2px] left-1/2 w-px bg-[var(--chart-baseline)]" />}
              <span
                className="absolute inset-y-0"
                style={{
                  background: neg ? 'var(--chart-negative)' : 'var(--chart-1)',
                  width: `${Math.max(pct, r.value === 0 ? 0 : 0.8)}%`,
                  ...(hasNeg
                    ? neg
                      ? { right: '50%', borderRadius: '4px 0 0 4px' }
                      : { left: '50%', borderRadius: '0 4px 4px 0' }
                    : { insetInlineStart: 0, borderStartEndRadius: 4, borderEndEndRadius: 4 }),
                }}
              />
            </div>
            {r.hint && <div className="mt-0.5 text-[10px] text-[var(--clinic-muted)]">{r.hint}</div>}
          </li>
        );
      })}
    </ul>
  );
}
