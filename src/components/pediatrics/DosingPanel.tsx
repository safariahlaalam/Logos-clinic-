'use client';

import React, { useMemo, useState } from 'react';
import { Calculator, Lock, ShieldCheck, AlertTriangle, CheckCircle2, Loader2, PlusCircle } from 'lucide-react';
import {
  DOSE_TABLE,
  DOSE_TABLE_VERSION,
  REFUSAL_TEXT,
  calculateDose,
  entryState,
  prescriptionLine,
  signOffFor,
  type DoseEntry,
  type DoseSignOff,
} from '@/lib/pediatrics/dosing';

const inputCls =
  'w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-1.5 text-xs text-[var(--clinic-ink)] focus:border-[var(--clinic-accent)] focus:outline-none';

export interface DosingRxLine {
  drugName: string;
  genericName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

type Result = { ok: boolean; error?: string };

function entryNumbers(e: DoseEntry, isAr: boolean): string {
  const basis = e.basis === 'per_dose' ? (isAr ? 'ملغ/كغ للجرعة' : 'mg/kg per dose') : isAr ? 'ملغ/كغ يومياً' : 'mg/kg per day';
  const parts = [
    `${e.mgPerKg} ${basis}`,
    `${e.dosesPerDay}× ${isAr ? 'يومياً' : 'a day'}`,
    e.maxSingleMg !== undefined ? `${isAr ? 'أقصى جرعة' : 'max dose'} ${e.maxSingleMg} mg` : '',
    `${isAr ? 'أقصى يومي' : 'max daily'} ${e.maxDailyMg} mg${e.maxDailyMgPerKg ? ` / ${e.maxDailyMgPerKg} mg/kg` : ''}`,
    `${isAr ? 'من عمر' : 'from'} ${e.minAgeMonths} ${isAr ? 'شهر' : 'mo'}`,
    e.minWeightKg ? `${isAr ? 'وزن أدنى' : 'min weight'} ${e.minWeightKg} kg` : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

export function DosingPanel({
  isAr,
  ageMonths,
  latestWeight,
  signOffs,
  isPhysician,
  doctorName,
  canAddToPrescription,
  onSignOff,
  onWithdraw,
  onAddToPrescription,
}: {
  isAr: boolean;
  ageMonths?: number;
  latestWeight?: { kg: number; on?: string };
  signOffs: DoseSignOff[];
  isPhysician: boolean;
  doctorName: string;
  canAddToPrescription: boolean;
  onSignOff: (p: { entryId: string; checkedAgainst: string }) => Promise<Result>;
  onWithdraw: (p: { entryId: string; reason: string }) => Promise<Result>;
  onAddToPrescription: (line: DosingRxLine) => void;
}) {
  const [entryId, setEntryId] = useState(DOSE_TABLE[0]?.id ?? '');
  const [weight, setWeight] = useState(latestWeight ? String(latestWeight.kg) : '');
  const [formId, setFormId] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const [checkedAgainst, setCheckedAgainst] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entry = DOSE_TABLE.find((e) => e.id === entryId) ?? DOSE_TABLE[0];
  const state = entry ? entryState(entry, signOffs) : 'unreviewed';
  const signOff = entry ? signOffFor(entry, signOffs) : undefined;
  const weightKg = weight.trim() === '' ? undefined : Number(weight.replace(',', '.'));
  const outcome = useMemo(
    () => (entry ? calculateDose({ entry, signOffs, weightKg, ageMonths, formId }) : null),
    [entry, signOffs, weightKg, ageMonths, formId]
  );

  if (!entry) return null;

  const pick = (id: string) => {
    setEntryId(id);
    setFormId('');
    setConfirmed(false);
    setAdded(null);
    setError(null);
    setCheckedAgainst('');
    setWithdrawReason('');
  };

  const run = async (fn: () => Promise<Result>) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (!r.ok) setError(r.error || (isAr ? 'تعذر الحفظ.' : 'Could not save.'));
    return r.ok;
  };

  const badge =
    state === 'enabled'
      ? ['bg-[var(--alert-success-soft)] text-[var(--alert-success)]', isAr ? 'معتمد' : 'Signed off']
      : state === 'outdated'
        ? ['bg-[var(--alert-warning-soft)] text-[var(--alert-warning)]', isAr ? 'تغيّر بعد الاعتماد' : 'Changed since sign-off']
        : ['bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]', isAr ? 'معطل: لم يُراجع' : 'Disabled: not reviewed'];

  return (
    <div className="grid gap-4 xl:grid-cols-[260px_1fr]">
      <div className="h-fit space-y-1 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3">
        <div className="mb-1 px-1 text-[10px] font-bold uppercase text-[var(--clinic-secondary)]">
          {isAr ? 'جدول الجرعات' : 'Dose table'} {DOSE_TABLE_VERSION}
        </div>
        {DOSE_TABLE.map((e) => {
          const s = entryState(e, signOffs);
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => pick(e.id)}
              aria-pressed={e.id === entry.id}
              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-xs transition ${
                e.id === entry.id ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-ink)]' : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]'
              }`}
            >
              <span>
                <b className="block text-[var(--clinic-ink)]">{isAr ? e.drugAr : e.drugEn}</b>
                {isAr ? e.indicationAr : e.indicationEn}
              </span>
              {s === 'enabled' ? <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--alert-success)]" /> : <Lock className="h-4 w-4 shrink-0" />}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-base font-black text-[var(--clinic-ink)]">
              {isAr ? entry.drugAr : entry.drugEn} <span className="text-xs font-bold text-[var(--clinic-secondary)]">· {isAr ? entry.indicationAr : entry.indicationEn} · v{entry.version}</span>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${badge[0]}`}>{badge[1]}</span>
          </div>
          <p className="mt-1 text-xs text-[var(--clinic-ink)]">{entryNumbers(entry, isAr)}</p>
          <p className="mt-1 text-[10px] text-[var(--clinic-secondary)]">{isAr ? 'المصدر: ' : 'Source: '}{entry.source}</p>
          {signOff && (
            <p className="mt-1 text-[11px] text-[var(--alert-success)]">
              {isAr ? 'اعتمده' : 'Signed off by'} {signOff.by} · {signOff.on.slice(0, 10)} · {isAr ? 'تمت المراجعة مقابل: ' : 'checked against: '}
              {signOff.checkedAgainst}
            </p>
          )}

          {isPhysician && state !== 'enabled' && (
            <div className="mt-3 space-y-2 border-t border-[var(--clinic-border)] pt-3">
              <p className="text-xs text-[var(--clinic-ink)]">
                {isAr
                  ? 'قارن كل الأرقام أعلاه مع مرجع منشور. إذا كانت صحيحة، اكتب المرجع وطبعته ثم اعتمد. أي تغيير لاحق في الأرقام يلغي الاعتماد.'
                  : 'Compare every number above with a published reference. If they are right, name the reference and edition and sign off. Any later change to the numbers voids the sign-off.'}
              </p>
              <input value={checkedAgainst} maxLength={200} onChange={(e) => setCheckedAgainst(e.target.value)} placeholder={isAr ? 'مثلاً: BNF for Children 2025–26، صفحة ...' : 'e.g. BNF for Children 2025–26, page ...'} className={inputCls} />
              <button
                type="button"
                disabled={busy || checkedAgainst.trim().length < 5}
                onClick={() => void run(() => onSignOff({ entryId: entry.id, checkedAgainst: checkedAgainst.trim() })).then((ok) => ok && setCheckedAgainst(''))}
                className="flex items-center gap-2 rounded-xl bg-[var(--clinic-accent)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {isAr ? `اعتماد باسم ${doctorName}` : `Sign off as ${doctorName}`}
              </button>
            </div>
          )}
          {isPhysician && state === 'enabled' && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--clinic-border)] pt-3">
              <input value={withdrawReason} maxLength={300} onChange={(e) => setWithdrawReason(e.target.value)} placeholder={isAr ? 'سبب سحب الاعتماد' : 'Reason to withdraw the sign-off'} className={`${inputCls} max-w-xs`} />
              <button
                type="button"
                disabled={busy || withdrawReason.trim().length < 3}
                onClick={() => void run(() => onWithdraw({ entryId: entry.id, reason: withdrawReason.trim() })).then((ok) => ok && setWithdrawReason(''))}
                className="rounded-xl border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-secondary)] hover:text-[var(--alert-critical)] disabled:opacity-50"
              >
                {isAr ? 'سحب الاعتماد' : 'Withdraw sign-off'}
              </button>
            </div>
          )}
          {!isPhysician && state !== 'enabled' && (
            <p className="mt-2 text-xs text-[var(--clinic-secondary)]">{isAr ? 'يعتمده حساب طبيب فقط.' : 'Only a physician account can sign it off.'}</p>
          )}
          {error && <p className="mt-2 text-xs font-bold text-[var(--alert-critical)]">{error}</p>}
        </div>

        <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
            <Calculator className="h-4 w-4 text-[var(--clinic-accent)]" />
            {isAr ? 'حساب الجرعة حسب الوزن' : 'Weight-based dose'}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'الوزن (كغ)' : 'Weight (kg)'}
              <input type="text" inputMode="decimal" dir="ltr" value={weight} onChange={(e) => { setWeight(e.target.value); setConfirmed(false); setAdded(null); }} className={`${inputCls} mt-1`} />
              {latestWeight?.on && (
                <span className="mt-0.5 block text-[10px] font-normal">
                  {isAr ? `آخر وزن مسجل: ${latestWeight.kg} كغ (${latestWeight.on})` : `Last recorded: ${latestWeight.kg} kg (${latestWeight.on})`}
                </span>
              )}
            </label>
            <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'العمر' : 'Age'}
              <div className={`${inputCls} mt-1`}>{ageMonths === undefined ? '—' : `${Math.floor(ageMonths)} ${isAr ? 'شهراً' : 'months'}`}</div>
            </label>
            <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'التركيز المتوفر' : 'Available concentration'}
              <select value={formId} onChange={(e) => { setFormId(e.target.value); setConfirmed(false); setAdded(null); }} className={`${inputCls} mt-1`}>
                <option value="">{isAr ? 'اختر' : 'Choose'}</option>
                {entry.forms.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
            </label>
          </div>

          {outcome && !outcome.ok && (
            <ul className="mt-3 space-y-1 rounded-xl bg-[var(--alert-warning-soft)] p-3 text-xs text-[var(--clinic-ink)]">
              {outcome.reasons.map((r) => (
                <li key={r} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--alert-warning)]" />
                  {REFUSAL_TEXT[r][isAr ? 0 : 1]}
                </li>
              ))}
            </ul>
          )}

          {outcome && outcome.ok && (
            <div className="mt-3 space-y-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl bg-[var(--clinic-subtle)] p-3">
                  <div className="text-[10px] font-bold text-[var(--clinic-secondary)]">{isAr ? 'كل جرعة' : 'Each dose'}</div>
                  <div className="text-xl font-black text-[var(--clinic-ink)]" dir="ltr">{outcome.volumeMl} mL</div>
                  <div className="text-xs text-[var(--clinic-secondary)]" dir="ltr">= {outcome.deliveredMgPerDose} mg</div>
                </div>
                <div className="rounded-xl bg-[var(--clinic-subtle)] p-3">
                  <div className="text-[10px] font-bold text-[var(--clinic-secondary)]">{isAr ? 'عدد الجرعات' : 'Doses'}</div>
                  <div className="text-xl font-black text-[var(--clinic-ink)]">{outcome.dosesPerDay}×</div>
                  <div className="text-xs text-[var(--clinic-secondary)]">{isAr ? entry.frequencyAr : entry.frequencyEn}</div>
                </div>
                <div className="rounded-xl bg-[var(--clinic-subtle)] p-3">
                  <div className="text-[10px] font-bold text-[var(--clinic-secondary)]">{isAr ? 'المجموع اليومي' : 'Daily total'}</div>
                  <div className="text-xl font-black text-[var(--clinic-ink)]" dir="ltr">{outcome.deliveredMgPerDay} mg</div>
                </div>
              </div>
              <p className="text-[11px] text-[var(--clinic-secondary)]" dir="ltr">
                {entry.basis === 'per_dose' ? `${entry.mgPerKg} mg/kg × ${outcome.weightKg} kg` : `${entry.mgPerKg} mg/kg/day × ${outcome.weightKg} kg ÷ ${outcome.dosesPerDay}`} = {outcome.calculatedMgPerDose} mg
                {outcome.cappedBy ? ` → ${outcome.mgPerDose} mg (${outcome.cappedBy === 'max_single' ? 'max single dose' : 'max daily dose'})` : ''}
                {` → ${outcome.volumeMl} mL (step ${outcome.stepMl} mL)`}
              </p>
              {outcome.cappedBy && (
                <p className="flex gap-2 text-xs font-bold text-[var(--alert-warning)]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {isAr ? 'الجرعة المحسوبة تجاوزت الحد الأقصى، فخُفضت إليه.' : 'The calculated dose was above the maximum and was reduced to it.'}
                </p>
              )}
              <label className="flex items-start gap-2 text-xs text-[var(--clinic-ink)]">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5" />
                {isAr
                  ? `راجعتُ هذه الجرعة (${outcome.volumeMl} مل = ${outcome.deliveredMgPerDose} ملغ، ${outcome.dosesPerDay} مرات يومياً) لطفل وزنه ${outcome.weightKg} كغ.`
                  : `I have checked this dose (${outcome.volumeMl} mL = ${outcome.deliveredMgPerDose} mg, ${outcome.dosesPerDay} times a day) for a child of ${outcome.weightKg} kg.`}
              </label>
              <button
                type="button"
                disabled={!confirmed || !canAddToPrescription}
                onClick={() => {
                  onAddToPrescription(prescriptionLine(entry, outcome, doctorName, isAr));
                  setAdded(`${outcome.volumeMl} mL`);
                  setConfirmed(false);
                }}
                className="flex items-center gap-2 rounded-xl bg-[var(--clinic-accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                <PlusCircle className="h-4 w-4" />
                {isAr ? 'إضافة إلى الوصفة' : 'Add to prescription'}
              </button>
              {!canAddToPrescription && (
                <p className="text-xs text-[var(--clinic-secondary)]">{isAr ? 'افتح معاينة لهذا الطفل لإضافة الدواء إلى وصفته.' : "Open a consultation for this child to add it to the prescription."}</p>
              )}
              {added && (
                <p className="flex items-center gap-2 text-xs font-bold text-[var(--alert-success)]">
                  <CheckCircle2 className="h-4 w-4" />
                  {isAr ? 'أُضيف إلى الوصفة. احفظ السجل، وستمر الوصفة بمراجعة النقاط الـ11 قبل التوقيع.' : 'Added to the prescription. Save the record; the prescription goes through the 11-point review before signing.'}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
