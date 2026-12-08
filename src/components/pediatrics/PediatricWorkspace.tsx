'use client';

import React, { useMemo, useState } from 'react';
import { Baby, LineChart, Footprints, Lightbulb, Save, Loader2, LayoutGrid, Syringe, Calculator } from 'lucide-react';
import type { GrowthMeasurement, PediatricProfile, UnifiedPatient } from '@/types/clinic-platform';
import { ageInMonths, correctedAgeMonths, formatExactAge } from '@/lib/pediatrics/growth';
import { GrowthStoryteller } from '@/components/pediatrics/GrowthStoryteller';
import { MilestoneExplorer } from '@/components/pediatrics/MilestoneExplorer';
import { WhyThisWorks } from '@/components/pediatrics/why/WhyThisWorks';
import { PediatricOverview } from '@/components/pediatrics/PediatricOverview';
import { VaccinationPanel } from '@/components/pediatrics/VaccinationPanel';
import { DosingPanel, type DosingRxLine } from '@/components/pediatrics/DosingPanel';
import type { SignedVisit } from '@/lib/clinical/visits';
import type { DoseSignOff } from '@/lib/pediatrics/dosing';

export interface PediatricUpdatePayload {
  patientId: string;
  dateOfBirth?: string | null;
  gender?: 'male' | 'female';
  pediatric?: PediatricProfile;
}

interface PediatricWorkspaceProps {
  patient: UnifiedPatient | null;
  language: 'ar' | 'en';
  canEdit: boolean;
  onUpdate: (payload: PediatricUpdatePayload) => Promise<{ ok: boolean; error?: string }>;
  /** This child's signed visits, newest first. */
  visits: SignedVisit[];
  doseSignOffs: DoseSignOff[];
  isPhysician: boolean;
  doctorName: string;
  canAddToPrescription: boolean;
  onSignOffDose: (p: { entryId: string; checkedAgainst: string }) => Promise<{ ok: boolean; error?: string }>;
  onWithdrawDose: (p: { entryId: string; reason: string }) => Promise<{ ok: boolean; error?: string }>;
  onAddToPrescription: (line: DosingRxLine) => void;
}

const today = () => new Date().toISOString().slice(0, 10);
const emptyProfile = (): PediatricProfile => ({ measurements: [], milestones: [], updatedAt: new Date().toISOString() });

const inputCls =
  'w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-1.5 text-xs text-[var(--clinic-ink)] focus:border-[var(--clinic-accent)] focus:outline-none';

export function PediatricWorkspace({
  patient,
  language,
  canEdit,
  onUpdate,
  visits,
  doseSignOffs,
  isPhysician,
  doctorName,
  canAddToPrescription,
  onSignOffDose,
  onWithdrawDose,
  onAddToPrescription,
}: PediatricWorkspaceProps) {
  const isAr = language === 'ar';
  const [tab, setTab] = useState<'overview' | 'growth' | 'milestones' | 'vaccinations' | 'dosing' | 'why'>('overview');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dobInput, setDobInput] = useState('');
  const [sexInput, setSexInput] = useState<'male' | 'female' | ''>('');
  const [form, setForm] = useState({ measuredOn: today(), weightKg: '', lengthOrHeightCm: '', headCircumferenceCm: '', note: '' });
  const [birthForm, setBirthForm] = useState<{ ga: string; bw: string } | null>(null);

  const profile = patient?.pediatric ?? emptyProfile();
  const dob = patient?.dateOfBirth;
  const sex = patient?.gender === 'male' || patient?.gender === 'female' ? patient.gender : undefined;

  const ages = useMemo(() => {
    if (!dob) return null;
    const chrono = ageInMonths(dob, today());
    return { chrono, corrected: correctedAgeMonths(chrono, profile.gestationalAgeWeeks) };
  }, [dob, profile.gestationalAgeWeeks]);

  if (!patient) {
    return (
      <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-8 text-center text-sm text-[var(--clinic-secondary)]">
        {isAr ? 'اختر طفلاً من الطابور لفتح ملف النمو والتطور.' : 'Select a child from the queue to open their growth and development record.'}
      </div>
    );
  }

  const save = async (payload: Omit<PediatricUpdatePayload, 'patientId'>): Promise<boolean> => {
    setSaving(true);
    setError(null);
    const res = await onUpdate({ patientId: patient.id, ...payload });
    setSaving(false);
    if (!res.ok) {
      setError(res.error || (isAr ? 'تعذر الحفظ. تحقق من الاتصال بخادم العيادة.' : 'Could not save. Check the connection to the clinic server.'));
      return false;
    }
    return true;
  };

  const measuredAge = dob && form.measuredOn ? ageInMonths(dob, form.measuredOn) : undefined;
  const method: 'length' | 'height' = measuredAge !== undefined && measuredAge >= 24 ? 'height' : 'length';

  const addMeasurement = async () => {
    const toNum = (v: string) => (v.trim() === '' ? undefined : Number(v));
    const m: GrowthMeasurement = {
      id: `gm-${Date.now()}`,
      measuredOn: form.measuredOn,
      weightKg: toNum(form.weightKg),
      lengthOrHeightCm: toNum(form.lengthOrHeightCm),
      lengthOrHeightMethod: form.lengthOrHeightCm.trim() ? method : undefined,
      headCircumferenceCm: toNum(form.headCircumferenceCm),
      note: form.note.trim() || undefined,
    };
    if ([m.weightKg, m.lengthOrHeightCm, m.headCircumferenceCm].every((v) => v === undefined)) {
      setError(isAr ? 'أدخل قيمة واحدة على الأقل.' : 'Enter at least one value.');
      return;
    }
    if ([m.weightKg, m.lengthOrHeightCm, m.headCircumferenceCm].some((v) => v !== undefined && !Number.isFinite(v))) {
      setError(isAr ? 'القيم يجب أن تكون أرقاماً.' : 'Values must be numbers.');
      return;
    }
    const ok = await save({ pediatric: { ...profile, measurements: [...profile.measurements, m] } });
    if (ok) setForm({ measuredOn: today(), weightKg: '', lengthOrHeightCm: '', headCircumferenceCm: '', note: '' });
  };

  const deleteMeasurement = (id: string) => {
    const m = profile.measurements.find((x) => x.id === id);
    if (!m) return;
    const ok = window.confirm(isAr ? `حذف قياس ${m.measuredOn}؟` : `Delete the ${m.measuredOn} measurement?`);
    if (ok) void save({ pediatric: { ...profile, measurements: profile.measurements.filter((x) => x.id !== id) } });
  };

  const recordMilestone = (milestoneId: string, status: 'achieved' | 'not_yet' | null, achievedAtMonths?: number) => {
    const rest = profile.milestones.filter((o) => o.milestoneId !== milestoneId);
    const next = status === null ? rest : [...rest, { milestoneId, status, achievedAtMonths, observedOn: today() }];
    void save({ pediatric: { ...profile, milestones: next } });
  };

  // ---------------------------------------------------------------- setup gate
  if (!dob || !sex) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-6">
        <div className="flex items-center gap-2 text-base font-black text-[var(--clinic-ink)]">
          <Baby className="h-5 w-5 text-[var(--clinic-accent)]" />
          {isAr ? `ملف نمو ${patient.fullName}` : `${patient.fullName}'s growth record`}
        </div>
        <p className="text-xs text-[var(--clinic-secondary)]">
          {isAr
            ? 'تاريخ الميلاد والجنس مطلوبان لحساب العمر الدقيق والمئين حسب معايير منظمة الصحة العالمية. لا يُحسب شيء بدونهما.'
            : 'Date of birth and sex are needed for exact age and WHO percentiles. Nothing is calculated without them.'}
        </p>
        <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
          {isAr ? 'تاريخ الميلاد' : 'Date of birth'}
          <input type="date" max={today()} value={dobInput || dob || ''} onChange={(e) => setDobInput(e.target.value)} className={`${inputCls} mt-1`} disabled={!canEdit} />
        </label>
        <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
          {isAr ? 'الجنس' : 'Sex'}
          <select value={sexInput || sex || ''} onChange={(e) => setSexInput(e.target.value as 'male' | 'female')} className={`${inputCls} mt-1`} disabled={!canEdit}>
            <option value="">{isAr ? 'اختر' : 'Select'}</option>
            <option value="male">{isAr ? 'ذكر' : 'Male'}</option>
            <option value="female">{isAr ? 'أنثى' : 'Female'}</option>
          </select>
        </label>
        {error && <p className="text-xs font-bold text-rose-500">{error}</p>}
        {canEdit ? (
          <button
            type="button"
            disabled={saving || !(dobInput || dob) || !(sexInput || sex)}
            onClick={() => void save({ dateOfBirth: dobInput || dob, gender: (sexInput || sex) as 'male' | 'female' })}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--clinic-accent)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isAr ? 'حفظ وفتح ملف النمو' : 'Save and open growth record'}
          </button>
        ) : (
          <p className="text-xs text-[var(--clinic-secondary)]">{isAr ? 'يحتاج الطبيب لإكمال هذه البيانات.' : 'A doctor needs to complete these details.'}</p>
        )}
      </div>
    );
  }

  const isPremature = !!profile.gestationalAgeWeeks && profile.gestationalAgeWeeks < 37;
  const lastWeighed = [...profile.measurements].reverse().find((m) => m.weightKg !== undefined);
  const latestWeight = lastWeighed?.weightKg !== undefined
    ? { kg: lastWeighed.weightKg, on: lastWeighed.measuredOn }
    : patient.weightKg
      ? { kg: patient.weightKg }
      : undefined;

  return (
    <div className="space-y-4">
      {/* profile header */}
      <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--clinic-accent-soft)]">
              <Baby className="h-6 w-6 text-[var(--clinic-accent)]" />
            </div>
            <div>
              <div className="text-base font-black text-[var(--clinic-ink)]">{patient.fullName}</div>
              <div className="text-xs text-[var(--clinic-secondary)]">
                {sex === 'male' ? (isAr ? 'ذكر' : 'Male') : isAr ? 'أنثى' : 'Female'} · {isAr ? 'مواليد' : 'born'} {dob} · {patient.patientCode}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-xl bg-[var(--clinic-subtle)] px-3 py-2">
              <span className="text-[var(--clinic-secondary)]">{isAr ? 'العمر: ' : 'Age: '}</span>
              <b className="text-[var(--clinic-ink)]">{formatExactAge(dob, today(), isAr)}</b>
            </span>
            {isPremature && ages && ages.corrected !== ages.chrono && (
              <span className="rounded-xl bg-amber-500/10 px-3 py-2 text-amber-700 dark:text-amber-300">
                {isAr ? 'العمر المصحح: ' : 'Corrected age: '}
                <b>{ages.corrected.toFixed(1)} {isAr ? 'شهر' : 'mo'}</b>
              </span>
            )}
            <button
              type="button"
              onClick={() => setBirthForm({ ga: profile.gestationalAgeWeeks?.toString() ?? '', bw: profile.birthWeightKg?.toString() ?? '' })}
              className="rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]"
              disabled={!canEdit}
            >
              {isAr ? 'الولادة: ' : 'Birth: '}
              {profile.gestationalAgeWeeks ? `${profile.gestationalAgeWeeks} ${isAr ? 'أسبوع' : 'wk'}` : isAr ? 'عمر الحمل غير مسجل' : 'GA not recorded'}
              {profile.birthWeightKg ? ` · ${profile.birthWeightKg} ${isAr ? 'كغ' : 'kg'}` : ''}
            </button>
          </div>
        </div>
        {birthForm && (
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-[var(--clinic-border)] pt-3">
            <label className="text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'عمر الحمل عند الولادة (أسبوع)' : 'Gestational age at birth (weeks)'}
              <input type="number" min={22} max={44} value={birthForm.ga} onChange={(e) => setBirthForm({ ...birthForm, ga: e.target.value })} className={`${inputCls} mt-1 w-36`} />
            </label>
            <label className="text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'وزن الولادة (كغ)' : 'Birth weight (kg)'}
              <input type="number" step="0.01" min={0.3} max={7} value={birthForm.bw} onChange={(e) => setBirthForm({ ...birthForm, bw: e.target.value })} className={`${inputCls} mt-1 w-28`} />
            </label>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                const ok = await save({
                  pediatric: {
                    ...profile,
                    gestationalAgeWeeks: birthForm.ga.trim() ? Number(birthForm.ga) : undefined,
                    birthWeightKg: birthForm.bw.trim() ? Number(birthForm.bw) : undefined,
                  },
                });
                if (ok) setBirthForm(null);
              }}
              className="rounded-lg bg-[var(--clinic-accent)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {isAr ? 'حفظ' : 'Save'}
            </button>
            <button type="button" onClick={() => setBirthForm(null)} className="px-2 py-1.5 text-xs text-[var(--clinic-secondary)]">
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        )}
      </div>

      {error && <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-300">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {([
          ['overview', LayoutGrid, isAr ? 'نظرة عامة' : 'Overview'],
          ['growth', LineChart, isAr ? 'قصة النمو' : 'Growth story'],
          ['milestones', Footprints, isAr ? 'مستكشف المعالم' : 'Milestone explorer'],
          ['vaccinations', Syringe, isAr ? 'اللقاحات' : 'Vaccinations'],
          ['dosing', Calculator, isAr ? 'الجرعات حسب الوزن' : 'Weight-based dosing'],
          ['why', Lightbulb, isAr ? 'لماذا ينفع هذا؟' : 'Why this works'],
        ] as const).map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === id ? 'bg-[var(--clinic-accent)] text-white' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <PediatricOverview
          isAr={isAr}
          dateOfBirth={dob}
          sex={sex}
          profile={profile}
          correctedMonths={ages?.corrected ?? 0}
          visits={visits}
          today={today()}
          onOpen={setTab}
        />
      ) : tab === 'vaccinations' ? (
        <VaccinationPanel
          isAr={isAr}
          dateOfBirth={dob}
          records={profile.vaccinations ?? []}
          canEdit={canEdit}
          saving={saving}
          today={today()}
          onSave={(next) => save({ pediatric: { ...profile, vaccinations: next } })}
        />
      ) : tab === 'dosing' ? (
        <DosingPanel
          isAr={isAr}
          ageMonths={ages?.chrono}
          latestWeight={latestWeight}
          signOffs={doseSignOffs}
          isPhysician={isPhysician}
          doctorName={doctorName}
          canAddToPrescription={canAddToPrescription}
          onSignOff={onSignOffDose}
          onWithdraw={onWithdrawDose}
          onAddToPrescription={onAddToPrescription}
        />
      ) : tab === 'growth' ? (
        <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
          <GrowthStoryteller
            isAr={isAr}
            childName={patient.fullName}
            dateOfBirth={dob}
            sex={sex}
            gestationalAgeWeeks={profile.gestationalAgeWeeks}
            measurements={profile.measurements}
            canEdit={canEdit}
            onDeleteMeasurement={deleteMeasurement}
          />
          {canEdit && (
            <div className="h-fit space-y-2 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
              <div className="text-sm font-black text-[var(--clinic-ink)]">{isAr ? 'إضافة قياس' : 'Add measurement'}</div>
              <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'تاريخ القياس' : 'Date measured'}
                <input type="date" min={dob} max={today()} value={form.measuredOn} onChange={(e) => setForm({ ...form, measuredOn: e.target.value })} className={`${inputCls} mt-1`} />
              </label>
              <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'الوزن (كغ)' : 'Weight (kg)'}
                <input type="number" step="0.01" inputMode="decimal" value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} className={`${inputCls} mt-1`} />
              </label>
              <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
                {method === 'length'
                  ? isAr ? 'الطول مستلقياً (سم)' : 'Length, lying (cm)'
                  : isAr ? 'الطول واقفاً (سم)' : 'Height, standing (cm)'}
                <input type="number" step="0.1" inputMode="decimal" value={form.lengthOrHeightCm} onChange={(e) => setForm({ ...form, lengthOrHeightCm: e.target.value })} className={`${inputCls} mt-1`} />
              </label>
              <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'محيط الرأس (سم)' : 'Head circumference (cm)'}
                <input type="number" step="0.1" inputMode="decimal" value={form.headCircumferenceCm} onChange={(e) => setForm({ ...form, headCircumferenceCm: e.target.value })} className={`${inputCls} mt-1`} />
              </label>
              <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'ملاحظة' : 'Note'}
                <input type="text" maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={`${inputCls} mt-1`} />
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={() => void addMeasurement()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--clinic-accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {isAr ? 'حفظ القياس' : 'Save measurement'}
              </button>
            </div>
          )}
        </div>
      ) : tab === 'why' ? (
        <WhyThisWorks isAr={isAr} patient={patient} />
      ) : (
        <MilestoneExplorer
          isAr={isAr}
          ageMonths={ages?.corrected ?? 0}
          observations={profile.milestones}
          canEdit={canEdit}
          saving={saving}
          onRecord={recordMilestone}
        />
      )}
    </div>
  );
}
