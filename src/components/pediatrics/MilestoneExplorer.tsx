'use client';

// Interactive milestone explorer: every milestone drawn as its normal age window,
// with the child's (corrected) age as a moving line the parent can drag.

import React, { useMemo, useState } from 'react';
import { CheckCircle2, CircleDashed, Clock, HelpCircle, AlertTriangle } from 'lucide-react';
import type { MilestoneObservation } from '@/types/clinic-platform';
import {
  DOMAIN_LABELS,
  MILESTONES,
  MilestoneDefinition,
  MilestoneDomain,
  MilestoneStatusKind,
  milestoneStatus,
  windowStart,
} from '@/lib/pediatrics/milestones';

interface MilestoneExplorerProps {
  isAr: boolean;
  ageMonths: number; // corrected when applicable
  observations: MilestoneObservation[];
  canEdit: boolean;
  saving: boolean;
  onRecord: (milestoneId: string, status: 'achieved' | 'not_yet' | null, achievedAtMonths?: number) => void;
}

const AXIS_MAX = 60;

const STATUS: Record<MilestoneStatusKind, { en: string; ar: string; cls: string; Icon: typeof CheckCircle2 }> = {
  achieved: { en: 'Achieved', ar: 'تحقق', cls: 'text-emerald-600 dark:text-emerald-400', Icon: CheckCircle2 },
  within_window: { en: 'Within normal window', ar: 'ضمن النافذة الطبيعية', cls: 'text-sky-600 dark:text-sky-400', Icon: Clock },
  upcoming: { en: 'Not expected yet', ar: 'لم يحن وقته بعد', cls: 'text-[var(--clinic-secondary)]', Icon: CircleDashed },
  past_window: { en: 'Past the window — discuss', ar: 'تجاوز النافذة — يُناقش', cls: 'text-amber-600 dark:text-amber-400', Icon: AlertTriangle },
  unknown: { en: 'Past the window — not recorded', ar: 'تجاوز النافذة — غير مسجل', cls: 'text-[var(--clinic-secondary)]', Icon: HelpCircle },
};

const DOMAINS = Object.keys(DOMAIN_LABELS) as MilestoneDomain[];

function pos(months: number): string {
  return `${Math.min(100, Math.max(0, (months / AXIS_MAX) * 100))}%`;
}

export function MilestoneExplorer({ isAr, ageMonths, observations, canEdit, saving, onRecord }: MilestoneExplorerProps) {
  const [exploreAge, setExploreAge] = useState<number | null>(null);
  const [domain, setDomain] = useState<MilestoneDomain | 'all'>('all');
  const [showAll, setShowAll] = useState(false);
  const [ageInputs, setAgeInputs] = useState<Record<string, string>>({});
  const age = exploreAge ?? ageMonths;
  const obsById = useMemo(() => new Map(observations.map((o) => [o.milestoneId, o])), [observations]);

  const rows = MILESTONES.filter((m) => domain === 'all' || m.domain === domain)
    .filter((m) => {
      if (showAll) return true;
      // Around the selected age: windows that are open now, just closed, or open soon.
      const start = windowStart(m);
      return age >= start - 3 && age <= m.windowEndMonths + 6;
    })
    .sort((a, b) => a.windowEndMonths - b.windowEndMonths);

  const counts = MILESTONES.reduce(
    (acc, m) => {
      const s = milestoneStatus(m, ageMonths, obsById.get(m.id));
      acc[s] = (acc[s] || 0) + 1;
      return acc;
    },
    {} as Partial<Record<MilestoneStatusKind, number>>
  );

  const windowText = (m: MilestoneDefinition) =>
    m.source === 'WHO-MGRS-2006'
      ? isAr
        ? `النافذة الطبيعية ${m.windowStartMonths}–${m.windowEndMonths} شهر (الوسيط ${m.medianMonths}) · منظمة الصحة العالمية`
        : `Normal window ${m.windowStartMonths}–${m.windowEndMonths} months (median ${m.medianMonths}) · WHO`
      : isAr
      ? `معظم الأطفال (75% أو أكثر) بعمر ${m.windowEndMonths} شهر · CDC/AAP 2022`
      : `Most children (75% or more) by ${m.windowEndMonths} months · CDC/AAP 2022`;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-[var(--clinic-secondary)]">
              {exploreAge === null
                ? isAr ? 'عمر الطفل الآن' : "Child's age now"
                : isAr ? 'استكشاف عمر آخر' : 'Exploring another age'}
            </div>
            <div className="text-lg font-black text-[var(--clinic-ink)]">
              {age.toFixed(1)} {isAr ? 'شهر' : 'months'}
            </div>
          </div>
          {exploreAge !== null && (
            <button type="button" onClick={() => setExploreAge(null)} className="rounded-lg border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]">
              {isAr ? 'رجوع لعمر الطفل' : "Back to child's age"}
            </button>
          )}
        </div>
        <input
          type="range"
          min={0}
          max={AXIS_MAX}
          step={0.5}
          value={age}
          onChange={(e) => setExploreAge(Number(e.target.value))}
          className="mt-3 w-full accent-[var(--clinic-accent)]"
          aria-label={isAr ? 'اسحب لاستكشاف ما يتوقع في كل عمر' : 'Drag to explore what to expect at each age'}
          dir="ltr"
        />
        <p className="mt-1 text-[11px] text-[var(--clinic-secondary)]">
          {isAr
            ? 'اسحب الشريط لترى للأهل ما يُتوقع في كل عمر. المعالم أداة متابعة وليست تشخيصاً.'
            : 'Drag to show parents what to expect at each age. Milestones are a screening aid, not a diagnosis.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          {(['achieved', 'within_window', 'past_window', 'unknown'] as MilestoneStatusKind[]).map((k) => {
            const s = STATUS[k];
            return (
              <span key={k} className={`inline-flex items-center gap-1 rounded-full border border-[var(--clinic-border)] px-2 py-1 font-bold ${s.cls}`}>
                <s.Icon className="h-3 w-3" /> {isAr ? s.ar : s.en}: {counts[k] || 0}
              </span>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['all', ...DOMAINS] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDomain(d)}
            aria-pressed={domain === d}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              domain === d
                ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]'
                : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]'
            }`}
          >
            {d === 'all' ? (isAr ? 'الكل' : 'All') : isAr ? DOMAIN_LABELS[d].ar : DOMAIN_LABELS[d].en}
          </button>
        ))}
        <label className="ms-auto flex items-center gap-1.5 text-xs text-[var(--clinic-secondary)]">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          {isAr ? 'عرض كل المعالم' : 'Show all milestones'}
        </label>
      </div>

      <div className="space-y-2">
        {rows.length === 0 && (
          <p className="rounded-xl border border-[var(--clinic-border)] p-4 text-center text-xs text-[var(--clinic-secondary)]">
            {isAr ? 'لا توجد معالم في هذا العمر لهذا المجال.' : 'No milestones around this age for this domain.'}
          </p>
        )}
        {rows.map((m) => {
          const obs = obsById.get(m.id);
          const kind = milestoneStatus(m, age, obs);
          const s = STATUS[kind];
          return (
            <div key={m.id} className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--clinic-ink)]">{isAr ? m.labelAr : m.labelEn}</div>
                  <div className="text-[11px] text-[var(--clinic-secondary)]">
                    {isAr ? DOMAIN_LABELS[m.domain].ar : DOMAIN_LABELS[m.domain].en} · {windowText(m)}
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${s.cls}`}>
                  <s.Icon className="h-3.5 w-3.5" /> {isAr ? s.ar : s.en}
                  {obs?.status === 'achieved' && obs.achievedAtMonths !== undefined
                    ? isAr ? ` (بعمر ${obs.achievedAtMonths} شهر)` : ` (at ${obs.achievedAtMonths} mo)`
                    : ''}
                </span>
              </div>

              {/* window track */}
              <div className="relative mt-2 h-3 rounded-full bg-[var(--clinic-subtle)]" dir="ltr" aria-hidden>
                {m.source === 'WHO-MGRS-2006' ? (
                  <>
                    <div
                      className="absolute top-0 h-3 rounded-full bg-sky-500/35"
                      style={{ left: pos(m.windowStartMonths!), width: `calc(${pos(m.windowEndMonths)} - ${pos(m.windowStartMonths!)})` }}
                    />
                    <div className="absolute top-0 h-3 w-0.5 bg-sky-600" style={{ left: pos(m.medianMonths!) }} />
                  </>
                ) : (
                  <div
                    className="absolute top-0 h-3 rounded-full"
                    style={{
                      left: pos(windowStart(m)),
                      width: `calc(${pos(m.windowEndMonths)} - ${pos(windowStart(m))})`,
                      background: 'linear-gradient(to right, rgba(14,165,233,0.1), rgba(14,165,233,0.45))',
                    }}
                  />
                )}
                <div className="absolute -top-1 h-5 w-0.5 bg-[var(--clinic-ink)]" style={{ left: pos(age) }} />
                {obs?.achievedAtMonths !== undefined && (
                  <div className="absolute top-0.5 h-2 w-2 -translate-x-1 rounded-full bg-emerald-500" style={{ left: pos(obs.achievedAtMonths) }} />
                )}
              </div>

              {canEdit && exploreAge === null && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      const raw = (ageInputs[m.id] ?? '').trim();
                      const n = raw === '' ? undefined : Number(raw);
                      onRecord(m.id, 'achieved', n !== undefined && Number.isFinite(n) && n >= 0 && n <= 72 ? n : undefined);
                      setAgeInputs((prev) => ({ ...prev, [m.id]: '' }));
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      obs?.status === 'achieved' ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]'
                    }`}
                  >
                    {isAr ? 'تحقق' : 'Achieved'}
                  </button>
                  <label className="flex items-center gap-1 text-[11px] text-[var(--clinic-secondary)]">
                    {isAr ? 'بعمر' : 'at'}
                    <input
                      type="number"
                      min={0}
                      max={72}
                      step={0.5}
                      inputMode="decimal"
                      placeholder={obs?.achievedAtMonths?.toString() ?? '—'}
                      value={ageInputs[m.id] ?? ''}
                      onChange={(e) => setAgeInputs((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      className="w-14 rounded-md border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--clinic-ink)]"
                      aria-label={isAr ? 'العمر عند التحقق بالأشهر (اختياري)' : 'Age achieved in months (optional)'}
                    />
                    {isAr ? 'شهر (اختياري)' : 'mo (optional)'}
                  </label>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onRecord(m.id, 'not_yet')}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      obs?.status === 'not_yet' ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]'
                    }`}
                  >
                    {isAr ? 'لم يتحقق بعد' : 'Not yet'}
                  </button>
                  {obs && (
                    <button type="button" disabled={saving} onClick={() => onRecord(m.id, null)} className="text-[11px] text-[var(--clinic-secondary)] underline hover:text-[var(--clinic-ink)]">
                      {isAr ? 'مسح' : 'Clear'}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
