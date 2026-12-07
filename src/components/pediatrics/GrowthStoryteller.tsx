'use client';

// Interactive growth storyteller: the child's own measurements walk along the real
// WHO curves, one visit ("chapter") at a time, with a plain-language narration.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Info,
  Minus,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import type { GrowthMeasurement } from '@/types/clinic-platform';
import {
  CENTILE_LINES,
  ChartIndicator,
  Sex,
  StoryTone,
  WHO_MAX_MONTHS,
  ageInMonths,
  buildGrowthStory,
  centileCurve,
  correctedAgeMonths,
} from '@/lib/pediatrics/growth';

interface GrowthStorytellerProps {
  isAr: boolean;
  childName: string;
  dateOfBirth: string;
  sex: Sex;
  gestationalAgeWeeks?: number;
  measurements: GrowthMeasurement[];
  canEdit: boolean;
  onDeleteMeasurement: (id: string) => void;
}

const INDICATORS: Array<{ id: ChartIndicator; en: string; ar: string; unit: string }> = [
  { id: 'weight', en: 'Weight', ar: 'الوزن', unit: 'kg' },
  { id: 'lengthHeight', en: 'Length / height', ar: 'الطول', unit: 'cm' },
  { id: 'head', en: 'Head circumference', ar: 'محيط الرأس', unit: 'cm' },
];

const TONE: Record<StoryTone, { en: string; ar: string; cls: string; Icon: typeof Info }> = {
  steady: { en: 'Steady', ar: 'ثابت', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', Icon: Minus },
  rising: { en: 'Rising', ar: 'صاعد', cls: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300', Icon: ArrowUpRight },
  falling: { en: 'Falling', ar: 'نازل', cls: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300', Icon: ArrowDownRight },
  alert: { en: 'Needs review', ar: 'يحتاج مراجعة', cls: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300', Icon: AlertTriangle },
  info: { en: 'Start', ar: 'البداية', cls: 'border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-ink)]', Icon: Info },
};

const W = 640;
const H = 340;
const PAD = { l: 44, r: 40, t: 16, b: 34 };

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function GrowthStoryteller({
  isAr,
  childName,
  dateOfBirth,
  sex,
  gestationalAgeWeeks,
  measurements,
  canEdit,
  onDeleteMeasurement,
}: GrowthStorytellerProps) {
  const [indicator, setIndicator] = useState<ChartIndicator>('weight');
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const { points, chapters } = useMemo(
    () => buildGrowthStory({ measurements, dateOfBirth, sex, indicator, gestationalAgeWeeks, childName }),
    [measurements, dateOfBirth, sex, indicator, gestationalAgeWeeks, childName]
  );

  // Start on the latest visit whenever the data or indicator changes.
  useEffect(() => {
    setChapter(Math.max(0, chapters.length - 1));
    setPlaying(false);
  }, [chapters.length, indicator]);

  useEffect(() => {
    if (!playing) return;
    timer.current = setInterval(() => {
      setChapter((c) => {
        if (c >= chapters.length - 1) {
          setPlaying(false);
          return c;
        }
        return c + 1;
      });
    }, reducedMotion ? 4000 : 2600);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [playing, chapters.length, reducedMotion]);

  const todayAge = correctedAgeMonths(
    ageInMonths(dateOfBirth, new Date().toISOString().slice(0, 10)),
    gestationalAgeWeeks
  );
  const maxAge = Math.min(
    WHO_MAX_MONTHS,
    Math.max(12, Math.ceil(Math.max(todayAge, ...points.map((p) => p.ageMonths)) / 6) * 6 + 6)
  );

  const curves = useMemo(
    () => CENTILE_LINES.map((c) => ({ ...c, pts: centileCurve(indicator, sex, c.z, 0, maxAge) })),
    [indicator, sex, maxAge]
  );

  const allValues = [
    ...curves.flatMap((c) => c.pts.map((p) => p[1])),
    ...points.filter((p) => p.ageMonths <= maxAge).map((p) => p.value),
  ];
  const yMin = Math.floor(Math.min(...allValues) * 0.95);
  const yMax = Math.ceil(Math.max(...allValues) * 1.03);
  const x = (a: number) => PAD.l + (a / maxAge) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - ((v - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b);
  const path = (pts: Array<[number, number]>) => pts.map(([a, v], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const band = (lo: Array<[number, number]>, hi: Array<[number, number]>) =>
    `${path(lo)} ${[...hi].reverse().map(([a, v]) => `L${x(a).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} Z`;

  const visible = points.filter((p) => p.ageMonths <= maxAge);
  const current = chapters[chapter];
  const shownPoints = visible.slice(0, chapter + 1);
  const unit = INDICATORS.find((i) => i.id === indicator)!.unit;
  const xTicks = Array.from({ length: Math.floor(maxAge / (maxAge > 24 ? 6 : 3)) + 1 }, (_, i) => i * (maxAge > 24 ? 6 : 3));
  const yStep = yMax - yMin > 40 ? 10 : yMax - yMin > 16 ? 5 : yMax - yMin > 8 ? 2 : 1;
  const yTicks: number[] = [];
  for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) yTicks.push(v);

  const withValues = measurements.filter((m) =>
    indicator === 'weight' ? m.weightKg !== undefined : indicator === 'head' ? m.headCircumferenceCm !== undefined : m.lengthOrHeightCm !== undefined
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {INDICATORS.map((ind) => (
          <button
            key={ind.id}
            type="button"
            onClick={() => setIndicator(ind.id)}
            aria-pressed={indicator === ind.id}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              indicator === ind.id
                ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]'
                : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]'
            }`}
          >
            {isAr ? ind.ar : ind.en}
          </button>
        ))}
        <span className="ms-auto text-[11px] text-[var(--clinic-secondary)]">
          {isAr ? 'معايير نمو الطفل لمنظمة الصحة العالمية (0–5 سنوات)' : 'WHO Child Growth Standards (0–5 years)'}
          {gestationalAgeWeeks && gestationalAgeWeeks < 37
            ? isAr ? ' · بالعمر المصحح للخداج' : ' · corrected age for prematurity'
            : ''}
        </span>
      </div>

      <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={isAr ? 'منحنى النمو' : 'Growth chart'} style={{ direction: 'ltr' }}>
          {/* centile bands */}
          <path d={band(curves[0].pts, curves[1].pts)} fill="var(--clinic-accent)" opacity="0.07" />
          <path d={band(curves[1].pts, curves[3].pts)} fill="var(--clinic-accent)" opacity="0.14" />
          <path d={band(curves[3].pts, curves[4].pts)} fill="var(--clinic-accent)" opacity="0.07" />
          {yTicks.map((v) => (
            <g key={`y${v}`}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--clinic-border)" strokeWidth="0.5" />
              <text x={PAD.l - 6} y={y(v) + 3} textAnchor="end" fontSize="9" fill="var(--clinic-secondary)">{v}</text>
            </g>
          ))}
          {xTicks.map((a) => (
            <g key={`x${a}`}>
              <line x1={x(a)} x2={x(a)} y1={PAD.t} y2={H - PAD.b} stroke="var(--clinic-border)" strokeWidth="0.5" />
              <text x={x(a)} y={H - PAD.b + 13} textAnchor="middle" fontSize="9" fill="var(--clinic-secondary)">{a}</text>
            </g>
          ))}
          <text x={(W + PAD.l - PAD.r) / 2} y={H - 4} textAnchor="middle" fontSize="9" fill="var(--clinic-secondary)">
            {isAr ? 'العمر (شهر)' : 'Age (months)'}
          </text>
          <text x={10} y={PAD.t + 4} fontSize="9" fill="var(--clinic-secondary)">{unit}</text>
          {curves.map((c) => (
            <g key={c.label}>
              <path
                d={path(c.pts)}
                fill="none"
                stroke="var(--clinic-accent)"
                strokeWidth={c.z === 0 ? 1.6 : 0.9}
                strokeDasharray={Math.abs(c.z) > 1.5 ? '4 3' : undefined}
                opacity={c.z === 0 ? 0.9 : 0.6}
              />
              <text x={W - PAD.r + 4} y={y(c.pts[c.pts.length - 1][1]) + 3} fontSize="9" fill="var(--clinic-secondary)">
                P{c.label}
              </text>
            </g>
          ))}
          {/* today */}
          {todayAge <= maxAge && (
            <g>
              <line x1={x(todayAge)} x2={x(todayAge)} y1={PAD.t} y2={H - PAD.b} stroke="var(--clinic-ink)" strokeWidth="0.8" strokeDasharray="2 3" opacity="0.5" />
              <text x={x(todayAge)} y={PAD.t + 8} textAnchor="middle" fontSize="9" fill="var(--clinic-ink)" opacity="0.7">
                {isAr ? 'اليوم' : 'today'}
              </text>
            </g>
          )}
          {/* the child's journey so far */}
          {shownPoints.length > 1 && (
            <path
              d={path(shownPoints.map((p) => [p.ageMonths, p.value] as [number, number]))}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {visible.map((p, i) => (
            <g key={p.measurement.id} onClick={() => { setChapter(i); setPlaying(false); }} style={{ cursor: 'pointer' }}>
              <circle
                cx={x(p.ageMonths)}
                cy={y(p.value)}
                r={i === chapter ? 7 : 4}
                fill={i <= chapter ? '#f59e0b' : 'var(--clinic-card)'}
                stroke="#f59e0b"
                strokeWidth="2"
                style={{ transition: reducedMotion ? undefined : 'r 0.3s ease' }}
              />
              {i === chapter && !reducedMotion && (
                <circle cx={x(p.ageMonths)} cy={y(p.value)} r="7" fill="none" stroke="#f59e0b" strokeWidth="2" opacity="0.6">
                  <animate attributeName="r" from="7" to="16" dur="1.4s" repeatCount="indefinite" />
                  <animate attributeName="opacity" from="0.6" to="0" dur="1.4s" repeatCount="indefinite" />
                </circle>
              )}
            </g>
          ))}
        </svg>

        {chapters.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-[var(--clinic-secondary)]">
            {isAr
              ? 'لا توجد قياسات لهذا المؤشر بعد. أضف أول قياس لتبدأ قصة النمو.'
              : 'No measurements for this indicator yet. Add the first one to start the growth story.'}
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {current && (() => {
              const tone = TONE[current.tone];
              return (
                <div className={`flex items-start gap-3 rounded-xl border p-3 ${tone.cls}`} aria-live="polite">
                  <tone.Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wide">
                      {isAr ? `الفصل ${chapter + 1} من ${chapters.length}` : `Chapter ${chapter + 1} of ${chapters.length}`} · {isAr ? tone.ar : tone.en}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--clinic-ink)]">
                      {isAr ? current.textAr : current.textEn}
                    </p>
                  </div>
                </div>
              );
            })()}
            <div className="flex items-center gap-2" dir="ltr">
              <button type="button" onClick={() => { setChapter((c) => Math.max(0, c - 1)); setPlaying(false); }} className="rounded-lg border border-[var(--clinic-border)] p-2 text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]" aria-label={isAr ? 'السابق' : 'Previous'}>
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!playing && chapter >= chapters.length - 1) setChapter(0);
                  setPlaying((p) => !p);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--clinic-accent)] px-3 py-2 text-xs font-bold text-white"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {playing ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'احكِ القصة' : 'Tell the story')}
              </button>
              <button type="button" onClick={() => { setChapter((c) => Math.min(chapters.length - 1, c + 1)); setPlaying(false); }} className="rounded-lg border border-[var(--clinic-border)] p-2 text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]" aria-label={isAr ? 'التالي' : 'Next'}>
                <SkipForward className="h-4 w-4" />
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, chapters.length - 1)}
                value={chapter}
                onChange={(e) => { setChapter(Number(e.target.value)); setPlaying(false); }}
                className="flex-1 accent-amber-500"
                aria-label={isAr ? 'التنقل بين الزيارات' : 'Move between visits'}
              />
            </div>
          </div>
        )}
      </div>

      {withValues.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--clinic-border)]">
          <table className="w-full text-xs">
            <thead className="bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]">
              <tr>
                <th className="px-3 py-2 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                <th className="px-3 py-2 text-start">{isAr ? 'العمر (شهر)' : 'Age (mo)'}</th>
                <th className="px-3 py-2 text-start">{isAr ? 'القيمة' : 'Value'}</th>
                <th className="px-3 py-2 text-start">z</th>
                <th className="px-3 py-2 text-start">{isAr ? 'المئين' : 'Percentile'}</th>
                {canEdit && <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.measurement.id} className="border-t border-[var(--clinic-border)]">
                  <td className="px-3 py-2">{p.measurement.measuredOn}</td>
                  <td className="px-3 py-2">{p.ageMonths.toFixed(1)}</td>
                  <td className="px-3 py-2 font-bold"><span dir="ltr">{p.value} {unit}</span></td>
                  <td className="px-3 py-2">{p.z === null ? '—' : p.z.toFixed(2)}</td>
                  <td className="px-3 py-2">{p.percentile === null ? '—' : p.percentile.toFixed(1)}</td>
                  {canEdit && (
                    <td className="px-3 py-2 text-end">
                      <button
                        type="button"
                        onClick={() => onDeleteMeasurement(p.measurement.id)}
                        className="rounded-md p-1 text-[var(--clinic-secondary)] hover:text-rose-500"
                        aria-label={isAr ? 'حذف القياس' : 'Delete measurement'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
