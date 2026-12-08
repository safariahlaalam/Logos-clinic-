'use client';

import { useMemo, useState } from 'react';
import type { TrendPoint } from '@/lib/clinical/visits';

interface Props {
  points: TrendPoint[];
  unit: string;
  isAr: boolean;
  /** Accessible name, e.g. "HbA1c trend". */
  title: string;
}

const W = 600;
const H = 190;
const PAD = { l: 44, r: 16, t: 14, b: 28 };

function niceStep(span: number): number {
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(Math.abs(n) < 10 ? 1 : 0);
}

function outside(p: TrendPoint): 'high' | 'low' | null {
  if (p.refHigh !== undefined && p.value > p.refHigh) return 'high';
  if (p.refLow !== undefined && p.value < p.refLow) return 'low';
  return null;
}

/** One measure over time: a 2px line, point markers, the reference range as a band, hover details and a table view. */
export function TrendChart({ points, unit, isAr, title }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const geo = useMemo(() => {
    if (points.length === 0) return null;
    const last = points[points.length - 1];
    const band = last.refLow !== undefined || last.refHigh !== undefined ? { low: last.refLow, high: last.refHigh } : null;
    const vals = points.map((p) => p.value).concat(band ? [band.low, band.high].filter((x): x is number => x !== undefined) : []);
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    if (lo === hi) {
      lo -= Math.abs(lo) * 0.1 || 1;
      hi += Math.abs(hi) * 0.1 || 1;
    }
    const step = niceStep(hi - lo);
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    const ticks: number[] = [];
    for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Number(t.toFixed(6)));
    const t0 = Date.parse(points[0].date);
    const t1 = Date.parse(last.date);
    const x = (d: string) =>
      t1 === t0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((Date.parse(d) - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
    const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
    return { band, ticks, x, y, lo, hi };
  }, [points]);

  if (!geo) {
    return <p className="py-6 text-center text-xs text-[var(--clinic-muted)]">{isAr ? 'لا توجد قيم بعد.' : 'No values yet.'}</p>;
  }
  const { band, ticks, x, y, lo, hi } = geo;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const hp = hover !== null ? points[hover] : null;
  const flagText = (p: TrendPoint) => {
    const o = outside(p);
    return o === 'high' ? (isAr ? 'مرتفع' : 'High') : o === 'low' ? (isAr ? 'منخفض' : 'Low') : '';
  };

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i;
    });
    setHover(best);
  };

  return (
    <div className="space-y-2">
      <div className="relative" dir="ltr">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={title}>
          {band && (
            <rect
              x={PAD.l}
              width={W - PAD.l - PAD.r}
              y={y(Math.min(band.high ?? hi, hi))}
              height={Math.max(0, y(Math.max(band.low ?? lo, lo)) - y(Math.min(band.high ?? hi, hi)))}
              fill="var(--alert-success)"
              opacity={0.08}
            />
          )}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--clinic-border)" strokeWidth={1} />
              <text x={PAD.l - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill="var(--clinic-muted)">
                {fmt(t)}
              </text>
            </g>
          ))}
          <text x={PAD.l} y={H - 8} fontSize={10} fill="var(--clinic-muted)">
            {points[0].date}
          </text>
          {points.length > 1 && (
            <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize={10} fill="var(--clinic-muted)">
              {points[points.length - 1].date}
            </text>
          )}
          {hp && <line x1={x(hp.date)} x2={x(hp.date)} y1={PAD.t} y2={H - PAD.b} stroke="var(--clinic-muted)" strokeWidth={1} strokeDasharray="3 3" />}
          {points.length > 1 && <path d={path} fill="none" stroke="var(--clinic-accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {points.map((p, i) => (
            <circle
              key={p.sourceId}
              cx={x(p.date)}
              cy={y(p.value)}
              r={hover === i ? 5.5 : 4}
              fill={outside(p) ? 'var(--alert-critical)' : 'var(--clinic-accent)'}
              stroke="var(--clinic-card)"
              strokeWidth={2}
            />
          ))}
          <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
        </svg>
        {hp && (
          <div
            className="pointer-events-none absolute top-1 rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1 text-[11px] shadow"
            style={{ left: `${Math.min(80, Math.max(0, (x(hp.date) / W) * 100 - 8))}%` }}
          >
            <div className="text-[var(--clinic-muted)]">{hp.date}</div>
            <div className="font-bold text-[var(--clinic-ink)]">
              {fmt(hp.value)} {unit} {flagText(hp) && <span className="text-[var(--alert-critical)]">· {flagText(hp)}</span>}
            </div>
            {(hp.refLow !== undefined || hp.refHigh !== undefined) && (
              <div className="text-[var(--clinic-muted)]">
                {isAr ? 'المدى' : 'Range'} {hp.refLow ?? '…'}–{hp.refHigh ?? '…'}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between text-[11px] text-[var(--clinic-muted)]">
        <span>
          {band ? (isAr ? 'المنطقة المظللة: المدى المرجعي لآخر نتيجة' : 'Shaded: reference range of the latest result') : ''}
        </span>
        <button type="button" onClick={() => setShowTable((s) => !s)} className="font-bold text-[var(--clinic-accent)] hover:underline">
          {showTable ? (isAr ? 'إخفاء الجدول' : 'Hide table') : isAr ? 'عرض كجدول' : 'Show as table'}
        </button>
      </div>
      {showTable && (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-[var(--clinic-muted)]">
              <th className="py-1 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
              <th className="py-1 text-start">{isAr ? 'القيمة' : 'Value'}</th>
              <th className="py-1 text-start">{isAr ? 'ملاحظة' : 'Flag'}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.sourceId} className="border-t border-[var(--clinic-border)]">
                <td className="py-1">{p.date}</td>
                <td className="py-1 font-bold">
                  {fmt(p.value)} {unit}
                </td>
                <td className="py-1 text-[var(--alert-critical)]">{flagText(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
