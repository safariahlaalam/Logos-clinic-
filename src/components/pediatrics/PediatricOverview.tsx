'use client';

import React from 'react';
import { LineChart, Footprints, Syringe, Stethoscope, Activity, AlertTriangle } from 'lucide-react';
import type { PediatricProfile } from '@/types/clinic-platform';
import { ageInMonths, formatExactAge, measurementValue, zScore, zToPercentile, type ChartIndicator, type Sex } from '@/lib/pediatrics/growth';
import { MILESTONES, milestoneStatus } from '@/lib/pediatrics/milestones';
import { childVitalFlags, rangesForAge } from '@/lib/pediatrics/vital-ranges';
import { latestVersion, type SignedVisit } from '@/lib/clinical/visits';
import { sortedRecords } from '@/lib/pediatrics/vaccinations';

const card = 'rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4';

const INDICATORS: Array<[ChartIndicator, string, string, string]> = [
  ['weight', 'الوزن', 'Weight', 'kg'],
  ['lengthHeight', 'الطول', 'Length / height', 'cm'],
  ['head', 'محيط الرأس', 'Head circumference', 'cm'],
];

export function PediatricOverview({
  isAr,
  dateOfBirth,
  sex,
  profile,
  correctedMonths,
  visits,
  today,
  onOpen,
}: {
  isAr: boolean;
  dateOfBirth: string;
  sex: Sex;
  profile: PediatricProfile;
  correctedMonths: number;
  visits: SignedVisit[];
  today: string;
  onOpen: (tab: 'growth' | 'milestones' | 'vaccinations' | 'dosing') => void;
}) {
  const ageMonths = ageInMonths(dateOfBirth, today);

  const latest = INDICATORS.map(([ind, ar, en, unit]) => {
    const m = [...profile.measurements].reverse().find((x) => measurementValue(x, ind) !== undefined);
    if (!m) return { ind, ar, en, unit, value: undefined as number | undefined };
    const value = measurementValue(m, ind)!;
    const age = ageInMonths(dateOfBirth, m.measuredOn);
    const z = zScore(ind, sex, age, value);
    return { ind, ar, en, unit, value, on: m.measuredOn, pct: z === null ? null : zToPercentile(z) };
  });

  const obs = new Map(profile.milestones.map((o) => [o.milestoneId, o]));
  const statuses = MILESTONES.map((d) => milestoneStatus(d, correctedMonths, obs.get(d.id)));
  const achieved = statuses.filter((s) => s === 'achieved').length;
  const pastWindow = statuses.filter((s) => s === 'past_window').length;
  const inWindow = statuses.filter((s) => s === 'within_window').length;

  const vax = sortedRecords(profile.vaccinations);
  const lastVisit = visits[0];
  const lastVersion = lastVisit ? latestVersion(lastVisit) : undefined;
  const lastFlags = lastVersion ? childVitalFlags(ageInMonths(dateOfBirth, lastVisit!.date), lastVersion.vitals) : [];
  const ranges = rangesForAge(ageMonths);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <button type="button" onClick={() => onOpen('growth')} className={`${card} text-start hover:border-[var(--clinic-accent)]`}>
          <div className="mb-2 flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
            <LineChart className="h-4 w-4 text-[var(--clinic-accent)]" /> {isAr ? 'النمو' : 'Growth'}
          </div>
          <ul className="space-y-1 text-xs">
            {latest.map((l) => (
              <li key={l.ind} className="flex justify-between gap-2">
                <span className="text-[var(--clinic-secondary)]">{isAr ? l.ar : l.en}</span>
                <span className="text-[var(--clinic-ink)]" dir="ltr">
                  {l.value === undefined ? '—' : `${l.value} ${l.unit}${l.pct != null ? ` · P${l.pct < 1 ? '<1' : Math.round(l.pct)}` : ''}`}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] text-[var(--clinic-secondary)]">
            {latest.find((l) => l.on)?.on ? `${isAr ? 'آخر قياس' : 'Last measured'} ${latest.find((l) => l.on)!.on} · WHO` : isAr ? 'لا قياسات بعد' : 'No measurements yet'}
          </p>
        </button>

        <button type="button" onClick={() => onOpen('milestones')} className={`${card} text-start hover:border-[var(--clinic-accent)]`}>
          <div className="mb-2 flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
            <Footprints className="h-4 w-4 text-[var(--clinic-accent)]" /> {isAr ? 'المعالم التطورية' : 'Milestones'}
          </div>
          <ul className="space-y-1 text-xs text-[var(--clinic-ink)]">
            <li>{isAr ? `مكتسبة: ${achieved}` : `Achieved: ${achieved}`}</li>
            <li>{isAr ? `ضمن نافذتها الآن: ${inWindow}` : `In their window now: ${inWindow}`}</li>
            <li className={pastWindow ? 'font-bold text-[var(--alert-critical)]' : ''}>
              {isAr ? `تجاوزت نافذتها ولم تتحقق: ${pastWindow}` : `Past the window, not yet: ${pastWindow}`}
            </li>
          </ul>
        </button>

        <button type="button" onClick={() => onOpen('vaccinations')} className={`${card} text-start hover:border-[var(--clinic-accent)]`}>
          <div className="mb-2 flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
            <Syringe className="h-4 w-4 text-[var(--clinic-accent)]" /> {isAr ? 'اللقاحات' : 'Vaccinations'}
          </div>
          <p className="text-xs text-[var(--clinic-ink)]">{isAr ? `${vax.length} مسجلة` : `${vax.length} recorded`}</p>
          {vax[0] && (
            <p className="text-xs text-[var(--clinic-secondary)]">
              {isAr ? 'آخرها' : 'Last'}: {vax[0].vaccine} · {vax[0].givenOn}
            </p>
          )}
          <p className="mt-2 text-[10px] text-[var(--clinic-secondary)]">{isAr ? 'المواعيد المستحقة تظهر بعد ضبط الجدول الوطني.' : 'Due dates appear once the national schedule is set.'}</p>
        </button>

        <div className={card}>
          <div className="mb-2 flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
            <Stethoscope className="h-4 w-4 text-[var(--clinic-accent)]" /> {isAr ? 'الزيارات' : 'Visits'}
          </div>
          <p className="text-xs text-[var(--clinic-ink)]">{isAr ? `${visits.length} زيارة موقعة` : `${visits.length} signed visits`}</p>
          {lastVisit && lastVersion && (
            <p className="text-xs text-[var(--clinic-secondary)]">
              {isAr ? 'آخرها' : 'Last'}: {lastVisit.date}
              {lastVersion.content.diagnosisPrimary ? ` · ${lastVersion.content.diagnosisPrimary}` : ''}
            </p>
          )}
          {lastFlags.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[11px] font-bold text-[var(--alert-critical)]">
              {lastFlags.map((f) => (
                <li key={f.key} className="flex gap-1">
                  <AlertTriangle className="h-3 w-3 shrink-0" /> {isAr ? f.ar : f.en}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {ranges && (
        <div className={card}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
              <Activity className="h-4 w-4 text-[var(--clinic-accent)]" />
              {isAr ? 'المدى الطبيعي للعلامات الحيوية لهذا العمر' : 'Normal vital signs for this age'}
            </div>
            <span className="text-xs text-[var(--clinic-secondary)]">
              {isAr ? ranges.band.ar : ranges.band.en} · {formatExactAge(dateOfBirth, today, isAr)} · v{ranges.version}
            </span>
          </div>
          <table className="w-full text-xs">
            <tbody>
              {ranges.ranges.map((r) => (
                <tr key={r.key} className="border-t border-[var(--clinic-border)]">
                  <td className="py-1.5 font-bold text-[var(--clinic-ink)]">{isAr ? r.ar : r.en}</td>
                  <td className="py-1.5 font-mono text-[var(--clinic-ink)]" dir="ltr">
                    {r.low !== undefined && r.high !== undefined ? `${r.low}–${r.high}` : r.low !== undefined ? `≥ ${r.low}` : `≤ ${r.high}`} {r.unit}
                  </td>
                  <td className="py-1.5 text-[10px] text-[var(--clinic-secondary)]">{r.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[10px] text-[var(--clinic-secondary)]">
            {isAr
              ? 'القيم خارج هذا المدى تظهر كملاحظة في مراجعة النقاط الـ11 عند توقيع الزيارة.'
              : 'Values outside these ranges are flagged in the 11-point review when the visit is signed.'}
          </p>
        </div>
      )}
    </div>
  );
}
