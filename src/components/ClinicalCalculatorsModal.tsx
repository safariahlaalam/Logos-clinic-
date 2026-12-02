'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  Baby,
  Calculator,
  CheckCircle2,
  HeartPulse,
  PlusCircle,
  Scale,
  X,
} from 'lucide-react';
import { SpecialtyId, UiLanguage } from '@/types/logos';

export interface ClinicalCalculatorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  specialtyId?: SpecialtyId;
  lang: UiLanguage;
  patientContext?: {
    patientId?: string;
    age?: number;
    sex?: 'male' | 'female';
    weightKg?: number;
    heightCm?: number;
    sbp?: number;
    dbp?: number;
    hr?: number;
  };
  onInsertResultToNote?: (summary: string) => void;
}

type CalcTab = 'bmi' | 'map' | 'egfr' | 'pediatric';

export default function ClinicalCalculatorsModal({
  isOpen,
  onClose,
  lang,
  patientContext,
  onInsertResultToNote,
}: ClinicalCalculatorsModalProps) {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<CalcTab>('bmi');
  const [insertedToast, setInsertedToast] = useState(false);

  // BMI State
  const [weightKg, setWeightKg] = useState<number>(patientContext?.weightKg || 75);
  const [heightCm, setHeightCm] = useState<number>(patientContext?.heightCm || 170);

  // MAP State
  const [sbp, setSbp] = useState<number>(patientContext?.sbp || 120);
  const [dbp, setDbp] = useState<number>(patientContext?.dbp || 80);

  // Cockcroft-Gault CrCl State
  const [age, setAge] = useState<number>(patientContext?.age || 45);
  const [sex, setSex] = useState<'male' | 'female'>(patientContext?.sex || 'male');
  const [serumCr, setSerumCr] = useState<number>(1.0);

  // Pediatric Weight-Based Dose State
  const [pedWeight, setPedWeight] = useState<number>(patientContext?.weightKg || 14);
  const [doseMgPerKg, setDoseMgPerKg] = useState<number>(15);
  const [dosesPerDay, setDosesPerDay] = useState<number>(3);
  const [syrupMgPer5ml, setSyrupMgPer5ml] = useState<number>(250);

  useEffect(() => {
    if (patientContext?.weightKg) {
      setWeightKg(patientContext.weightKg);
      setPedWeight(patientContext.weightKg);
    }
    if (patientContext?.heightCm) setHeightCm(patientContext.heightCm);
    if (patientContext?.sbp) setSbp(patientContext.sbp);
    if (patientContext?.dbp) setDbp(patientContext.dbp);
    if (patientContext?.age) setAge(patientContext.age);
    if (patientContext?.sex) setSex(patientContext.sex);
  }, [patientContext]);

  if (!isOpen) return null;

  // 1. BMI Calculation
  const heightM = heightCm > 0 ? heightCm / 100 : 1.7;
  const bmi = Number((weightKg / (heightM * heightM)).toFixed(1));
  const bmiCategory =
    bmi < 18.5
      ? isAr
        ? 'نقص الوزن (Underweight)'
        : 'Underweight'
      : bmi < 25
      ? isAr
        ? 'وزن طبيعي (Normal)'
        : 'Normal Weight'
      : bmi < 30
      ? isAr
        ? 'زيادة وزن (Overweight)'
        : 'Overweight'
      : isAr
      ? 'سمنة (Obesity)'
      : 'Obesity';

  // 2. MAP Calculation
  const mapVal = Math.round((sbp + 2 * dbp) / 3);
  const mapStatus =
    mapVal < 65
      ? isAr
        ? 'انخفاض التروية (Low MAP < 65)'
        : 'Hypoperfusion Risk (< 65 mmHg)'
      : mapVal <= 100
      ? isAr
        ? 'ضمن المعدل الطبيعي (65–100)'
        : 'Normal Range (65–100 mmHg)'
      : isAr
      ? 'مرتفع (Elevated > 100)'
      : 'Elevated (> 100 mmHg)';

  // 3. Cockcroft-Gault CrCl
  const rawCrCl =
    serumCr > 0
      ? (((140 - age) * weightKg) / (72 * serumCr)) * (sex === 'female' ? 0.85 : 1)
      : 0;
  const crCl = Number(rawCrCl.toFixed(1));
  const renalStage =
    crCl >= 90
      ? 'Stage 1 (Normal ≥ 90 mL/min)'
      : crCl >= 60
      ? 'Stage 2 (Mildly decreased 60–89)'
      : crCl >= 30
      ? 'Stage 3 (Moderate CKD 30–59 — Adjust Renal Drugs)'
      : 'Stage 4/5 (Severe CKD < 30 — Caution)';

  // 4. Pediatric Dosing
  const singleDoseMg = Math.round(pedWeight * doseMgPerKg);
  const totalDailyMg = singleDoseMg * dosesPerDay;
  const singleDoseMl =
    syrupMgPer5ml > 0 ? Number(((singleDoseMg * 5) / syrupMgPer5ml).toFixed(1)) : 0;

  const handleInsert = (text: string) => {
    onInsertResultToNote?.(text);
    setInsertedToast(true);
    setTimeout(() => setInsertedToast(false), 2000);
  };

  const tabs: { id: CalcTab; labelAr: string; labelEn: string; icon: React.ElementType }[] = [
    { id: 'bmi', labelAr: 'مؤشر الكتلة BMI', labelEn: 'BMI', icon: Scale },
    { id: 'map', labelAr: 'ضغط التروية MAP', labelEn: 'MAP', icon: HeartPulse },
    { id: 'egfr', labelAr: 'وظائف الكلى CrCl', labelEn: 'CrCl / eGFR', icon: Activity },
    { id: 'pediatric', labelAr: 'جرعات الأطفال', labelEn: 'Pediatric Dose', icon: Baby },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-gradient-to-l from-teal-800 to-teal-700 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Calculator className="h-5 w-5" />
            <h2 className="text-base font-extrabold">
              {isAr ? 'الحاسبات السريرية السريعة' : 'Clinical Decision Calculators'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-teal-100 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-clinic-border bg-clinic-subtle p-3 sm:grid-cols-4">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-clinic-card text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{isAr ? t.labelAr : t.labelEn}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="space-y-4 p-6">
          {insertedToast && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {isAr
                  ? 'تم إدراج النتيجة في ملاحظات الفحص السريري'
                  : 'Result inserted into clinical exam notes'}
              </span>
            </div>
          )}

          {activeTab === 'bmi' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'الوزن (kg)' : 'Weight (kg)'}
                  </label>
                  <input
                    type="number"
                    value={weightKg}
                    onChange={(e) => setWeightKg(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-sm font-bold text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'الطول (cm)' : 'Height (cm)'}
                  </label>
                  <input
                    type="number"
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-sm font-bold text-clinic-ink"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-teal-600/30 bg-teal-600/10 p-4 text-center">
                <div className="font-mono text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                  {bmi} kg/m²
                </div>
                <div className="mt-1 text-xs font-bold text-clinic-ink">{bmiCategory}</div>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleInsert(
                    `BMI: ${bmi} kg/m² (${bmiCategory}) [Weight: ${weightKg} kg, Height: ${heightCm} cm]`
                  )
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700"
              >
                <PlusCircle className="h-4 w-4" />
                <span>{isAr ? 'إدراج في سجل الفحص' : 'Insert to Exam Notes'}</span>
              </button>
            </div>
          )}

          {activeTab === 'map' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    Systolic BP (mmHg)
                  </label>
                  <input
                    type="number"
                    value={sbp}
                    onChange={(e) => setSbp(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-sm font-bold text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    Diastolic BP (mmHg)
                  </label>
                  <input
                    type="number"
                    value={dbp}
                    onChange={(e) => setDbp(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-sm font-bold text-clinic-ink"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-teal-600/30 bg-teal-600/10 p-4 text-center">
                <div className="font-mono text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                  MAP = {mapVal} mmHg
                </div>
                <div className="mt-1 text-xs font-bold text-clinic-ink">{mapStatus}</div>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleInsert(`BP: ${sbp}/${dbp} mmHg | MAP: ${mapVal} mmHg (${mapStatus})`)
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700"
              >
                <PlusCircle className="h-4 w-4" />
                <span>{isAr ? 'إدراج في سجل الفحص' : 'Insert to Exam Notes'}</span>
              </button>
            </div>
          )}

          {activeTab === 'egfr' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'العمر' : 'Age'}
                  </label>
                  <input
                    type="number"
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-xs font-bold text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'الوزن (kg)' : 'Weight (kg)'}
                  </label>
                  <input
                    type="number"
                    value={weightKg}
                    onChange={(e) => setWeightKg(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-xs font-bold text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'الجنس' : 'Sex'}
                  </label>
                  <select
                    value={sex}
                    onChange={(e) => setSex(e.target.value as 'male' | 'female')}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink"
                  >
                    <option value="male">{isAr ? 'ذكر' : 'Male'}</option>
                    <option value="female">{isAr ? 'أنثى' : 'Female'}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    Serum Cr (mg/dL)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={serumCr}
                    onChange={(e) => setSerumCr(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-xs font-bold text-clinic-ink"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-teal-600/30 bg-teal-600/10 p-4 text-center">
                <div className="font-mono text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                  CrCl: {crCl} mL/min
                </div>
                <div className="mt-1 text-xs font-bold text-clinic-ink">{renalStage}</div>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleInsert(
                    `Renal Function (Cockcroft-Gault CrCl): ${crCl} mL/min (SCr: ${serumCr} mg/dL) — ${renalStage}`
                  )
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700"
              >
                <PlusCircle className="h-4 w-4" />
                <span>{isAr ? 'إدراج في سجل الفحص' : 'Insert to Exam Notes'}</span>
              </button>
            </div>
          )}

          {activeTab === 'pediatric' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'وزن الطفل (kg)' : 'Weight (kg)'}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={pedWeight}
                    onChange={(e) => setPedWeight(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-xs font-bold text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    Dose (mg/kg/dose)
                  </label>
                  <input
                    type="number"
                    value={doseMgPerKg}
                    onChange={(e) => setDoseMgPerKg(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-xs font-bold text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'مرات يومياً' : 'Doses/Day'}
                  </label>
                  <input
                    type="number"
                    value={dosesPerDay}
                    onChange={(e) => setDosesPerDay(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-xs font-bold text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    Syrup (mg / 5mL)
                  </label>
                  <input
                    type="number"
                    value={syrupMgPer5ml}
                    onChange={(e) => setSyrupMgPer5ml(Number(e.target.value))}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-xs font-bold text-clinic-ink"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-teal-600/30 bg-teal-600/10 p-4 text-center">
                <div className="font-mono text-xl font-extrabold text-teal-700 dark:text-teal-300">
                  {singleDoseMg} mg ({singleDoseMl} mL) / dose
                </div>
                <div className="mt-1 text-xs font-bold text-clinic-ink">
                  Total Daily Dose: {totalDailyMg} mg/day ({dosesPerDay}x daily)
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleInsert(
                    `Pediatric Dose (${pedWeight} kg @ ${doseMgPerKg} mg/kg): ${singleDoseMg} mg (${singleDoseMl} mL of ${syrupMgPer5ml}mg/5mL) x ${dosesPerDay} daily`
                  )
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700"
              >
                <PlusCircle className="h-4 w-4" />
                <span>{isAr ? 'إدراج في سجل الفحص' : 'Insert to Exam Notes'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
