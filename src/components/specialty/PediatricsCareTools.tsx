'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Baby,
  Calculator,
  CheckCircle2,
  LineChart,
  Plus,
  Scale,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { PrescriptionItem } from '@/types/logos';
import { PediatricVisualStudio } from './PediatricVisualStudio';

export interface PediatricsCareData {
  weightKg?: number;
  heightCm?: number;
  headCircumferenceCm?: number;
  growthPercentileNote?: string;
  counselingNotes?: string;
}

export interface PediatricsCareToolsProps {
  patientAgeYears: number;
  patientGender?: 'male' | 'female';
  value?: PediatricsCareData;
  onChange?: (next: PediatricsCareData) => void;
  onAddCalculatedDrugToPrescription?: (rx: PrescriptionItem) => void;
}

interface PediatricDrugFormula {
  id: string;
  drugName: string;
  genericName: string;
  doseMgPerKgPerDose: number;
  dosesPerDay: number;
  frequencyLabelAr: string;
  durationLabelAr: string;
  concentrationMgPer5Ml?: number;
  maxSingleDoseMg: number;
  maxDailyDoseMg: number;
  minAgeMonths?: number;
  instructionsAr: string;
}

const PEDIATRIC_FORMULARY: PediatricDrugFormula[] = [
  {
    id: 'paracetamol',
    drugName: 'Paracetamol Suspension (Adol / Panadol)',
    genericName: 'Paracetamol',
    doseMgPerKgPerDose: 15,
    dosesPerDay: 4,
    frequencyLabelAr: 'كل 6 ساعات عند اللزوم',
    durationLabelAr: '3 أيام',
    concentrationMgPer5Ml: 250,
    maxSingleDoseMg: 1000,
    maxDailyDoseMg: 4000,
    instructionsAr: 'خافض للحرارة ومسكن للألم (لا تتجاوز 4 جرعات خلال 24 ساعة)',
  },
  {
    id: 'ibuprofen',
    drugName: 'Ibuprofen Suspension (Brufen)',
    genericName: 'Ibuprofen',
    doseMgPerKgPerDose: 10,
    dosesPerDay: 3,
    frequencyLabelAr: 'كل 8 ساعات بعد الطعام',
    durationLabelAr: '3 أيام',
    concentrationMgPer5Ml: 100,
    maxSingleDoseMg: 400,
    maxDailyDoseMg: 1200,
    minAgeMonths: 6,
    instructionsAr: 'بعد الطعام — يُتجنب في حالات الجفاف الشديد أو عمر أقل من 6 أشهر',
  },
  {
    id: 'amoxicillin',
    drugName: 'Amoxicillin Suspension',
    genericName: 'Amoxicillin',
    doseMgPerKgPerDose: 25,
    dosesPerDay: 2,
    frequencyLabelAr: 'كل 12 ساعة',
    durationLabelAr: '7 أيام',
    concentrationMgPer5Ml: 250,
    maxSingleDoseMg: 1000,
    maxDailyDoseMg: 3000,
    instructionsAr: 'يُرجّ جيداً قبل كل استخدام ويُحفظ في الثلاجة',
  },
  {
    id: 'amox-clav',
    drugName: 'Amoxicillin / Clavulanate (Augmentin ES / 457)',
    genericName: 'Co-Amoxiclav',
    doseMgPerKgPerDose: 22.5,
    dosesPerDay: 2,
    frequencyLabelAr: 'كل 12 ساعة مع الطعام',
    durationLabelAr: '7 أيام',
    concentrationMgPer5Ml: 400,
    maxSingleDoseMg: 875,
    maxDailyDoseMg: 1750,
    instructionsAr: 'يُعطى في بداية الوجبة لتقليل اضطراب المعدة',
  },
  {
    id: 'azithromycin',
    drugName: 'Azithromycin Suspension (Zithromax)',
    genericName: 'Azithromycin',
    doseMgPerKgPerDose: 10,
    dosesPerDay: 1,
    frequencyLabelAr: 'مرة واحدة يومياً',
    durationLabelAr: '3 أيام',
    concentrationMgPer5Ml: 200,
    maxSingleDoseMg: 500,
    maxDailyDoseMg: 500,
    minAgeMonths: 6,
    instructionsAr: 'مرة واحدة يومياً لمدة 3 أيام',
  },
  {
    id: 'cefixime',
    drugName: 'Cefixime Suspension (Suprax)',
    genericName: 'Cefixime',
    doseMgPerKgPerDose: 8,
    dosesPerDay: 1,
    frequencyLabelAr: 'مرة واحدة يومياً',
    durationLabelAr: '5 أيام',
    concentrationMgPer5Ml: 100,
    maxSingleDoseMg: 400,
    maxDailyDoseMg: 400,
    minAgeMonths: 6,
    instructionsAr: 'مرة يومياً (أو مقسمة كل 12 ساعة)',
  },
  {
    id: 'cetirizine',
    drugName: 'Cetirizine Syrup (Zyrtec)',
    genericName: 'Cetirizine',
    doseMgPerKgPerDose: 0.25,
    dosesPerDay: 1,
    frequencyLabelAr: 'مرة واحدة مساءً',
    durationLabelAr: '5 أيام',
    concentrationMgPer5Ml: 5,
    maxSingleDoseMg: 10,
    maxDailyDoseMg: 10,
    minAgeMonths: 6,
    instructionsAr: 'مضاد هيستامين للحساسية والرشح التحسسي',
  },
];

// Simplified WHO Weight-for-Age Reference Points (0 to 60 months)
const WHO_WEIGHT_CURVES_0_60M = [
  { month: 0, p3: 2.5, p50: 3.3, p97: 4.3 },
  { month: 6, p3: 6.4, p50: 7.9, p97: 9.7 },
  { month: 12, p3: 7.8, p50: 9.6, p97: 11.8 },
  { month: 24, p3: 9.7, p50: 12.2, p97: 15.1 },
  { month: 36, p3: 11.4, p50: 14.3, p97: 18.0 },
  { month: 48, p3: 12.9, p50: 16.3, p97: 20.9 },
  { month: 60, p3: 14.3, p50: 18.3, p97: 23.8 },
];

type PediatricsPanelMode = 'visual_studio' | 'dose_calculator' | 'growth_chart';

export function PediatricsCareTools({
  patientAgeYears,
  value,
  onChange,
  onAddCalculatedDrugToPrescription,
}: PediatricsCareToolsProps) {
  const [panelMode, setPanelMode] = useState<PediatricsPanelMode>('visual_studio');

  const estimatedDefaultWeight = useMemo(() => {
    if (value?.weightKg && value.weightKg > 0) return value.weightKg;
    if (patientAgeYears < 1) return 7.5;
    if (patientAgeYears <= 5) return Math.round((patientAgeYears * 2 + 8) * 10) / 10;
    return Math.round((patientAgeYears * 3 + 7) * 10) / 10;
  }, [value?.weightKg, patientAgeYears]);

  const [weightInput, setWeightInput] = useState<string>(String(estimatedDefaultWeight));
  const [heightInput, setHeightInput] = useState<string>(
    value?.heightCm ? String(value.heightCm) : ''
  );
  const [headCircInput, setHeadCircInput] = useState<string>(
    value?.headCircumferenceCm ? String(value.headCircumferenceCm) : ''
  );
  const [selectedDrugId, setSelectedDrugId] = useState<string>('paracetamol');
  const [addedFeedback, setAddedFeedback] = useState(false);

  const numericWeight = useMemo(() => {
    const parsed = parseFloat(weightInput);
    return !Number.isNaN(parsed) && parsed > 0 ? parsed : estimatedDefaultWeight;
  }, [weightInput, estimatedDefaultWeight]);

  const selectedFormula =
    PEDIATRIC_FORMULARY.find((d) => d.id === selectedDrugId) || PEDIATRIC_FORMULARY[0];

  const calculatedDose = useMemo(() => {
    const rawSingleMg = numericWeight * selectedFormula.doseMgPerKgPerDose;
    const isCapped = rawSingleMg > selectedFormula.maxSingleDoseMg;
    const safeSingleMg = Math.min(rawSingleMg, selectedFormula.maxSingleDoseMg);
    const roundedSingleMg = Math.round(safeSingleMg * 10) / 10;

    let volumeMl: number | null = null;
    if (selectedFormula.concentrationMgPer5Ml) {
      volumeMl =
        Math.round(((roundedSingleMg / selectedFormula.concentrationMgPer5Ml) * 5) * 10) /
        10;
    }

    const ageMonths = patientAgeYears * 12;
    const ageContraindication =
      selectedFormula.minAgeMonths !== undefined && ageMonths < selectedFormula.minAgeMonths;

    return {
      rawSingleMg: Math.round(rawSingleMg),
      roundedSingleMg,
      volumeMl,
      isCapped,
      ageContraindication,
    };
  }, [numericWeight, selectedFormula, patientAgeYears]);

  const handleWeightChange = (rawVal: string) => {
    setWeightInput(rawVal);
    const num = parseFloat(rawVal);
    onChange?.({
      ...value,
      weightKg: !Number.isNaN(num) && num > 0 ? num : undefined,
    });
  };

  const handleAddCalculatedToRx = () => {
    if (!onAddCalculatedDrugToPrescription || calculatedDose.ageContraindication) return;

    const dosageStr =
      calculatedDose.volumeMl !== null
        ? `${calculatedDose.volumeMl} mL (${calculatedDose.roundedSingleMg} mg)`
        : `${calculatedDose.roundedSingleMg} mg`;

    const rxItem: PrescriptionItem = {
      id: `ped-rx-${Date.now()}`,
      drugName: selectedFormula.drugName,
      genericName: selectedFormula.genericName,
      dosage: dosageStr,
      dosageValue: calculatedDose.roundedSingleMg,
      dosageUnit: 'mg',
      frequency: selectedFormula.frequencyLabelAr,
      duration: selectedFormula.durationLabelAr,
      instructions: `${selectedFormula.instructionsAr} (محسوبة لوزن ${numericWeight} كغم)`,
    };

    onAddCalculatedDrugToPrescription(rxItem);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2200);
  };

  // Growth Percentile Assessment (0–60 months)
  const growthAssessment = useMemo(() => {
    const months = Math.min(60, Math.max(0, Math.round(patientAgeYears * 12)));
    // Interpolate P3, P50, P97
    let lower = WHO_WEIGHT_CURVES_0_60M[0];
    let upper = WHO_WEIGHT_CURVES_0_60M[WHO_WEIGHT_CURVES_0_60M.length - 1];
    for (let i = 0; i < WHO_WEIGHT_CURVES_0_60M.length - 1; i++) {
      if (
        months >= WHO_WEIGHT_CURVES_0_60M[i].month &&
        months <= WHO_WEIGHT_CURVES_0_60M[i + 1].month
      ) {
        lower = WHO_WEIGHT_CURVES_0_60M[i];
        upper = WHO_WEIGHT_CURVES_0_60M[i + 1];
        break;
      }
    }
    const span = upper.month - lower.month || 1;
    const ratio = (months - lower.month) / span;
    const p3 = lower.p3 + (upper.p3 - lower.p3) * ratio;
    const p50 = lower.p50 + (upper.p50 - lower.p50) * ratio;
    const p97 = lower.p97 + (upper.p97 - lower.p97) * ratio;

    let statusLabel = 'ضمن المعدل الطبيعي للنمو (Between 3rd – 97th Percentile)';
    let statusTone = 'text-[#067647] bg-emerald-50 border-emerald-200';
    if (numericWeight < p3) {
      statusLabel = 'دون المئين الثالث (< 3rd Percentile) — يستوجب تقييم التغذية والنمو';
      statusTone = 'text-[#B42318] bg-rose-50 border-rose-200';
    } else if (numericWeight > p97) {
      statusLabel = 'فوق المئين السابع والتسعين (> 97th Percentile) — متابعة المؤشر الغذائي';
      statusTone = 'text-[#B45309] bg-amber-50 border-amber-200';
    }

    return {
      months,
      p3: p3.toFixed(1),
      p50: p50.toFixed(1),
      p97: p97.toFixed(1),
      statusLabel,
      statusTone,
    };
  }, [patientAgeYears, numericWeight]);

  return (
    <div className="space-y-3">
      {/* Unified Pediatrics Care Top Bar (Weight Sync + Mode Switcher) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-[#FFFFFF] px-4 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl bg-[#E6F4F1] px-3 py-1.5 text-xs font-extrabold text-[#0F766E]">
            <Baby className="h-4 w-4" />
            <span>لوحة رعاية الأطفال ({patientAgeYears} سنة)</span>
          </div>

          {/* Synchronized Weight Input */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F7F9F8] px-2.5 py-1">
            <Scale className="h-3.5 w-3.5 text-[#0F766E]" />
            <span className="text-[11px] font-bold text-[#667085]">الوزن المعتمد:</span>
            <input
              type="number"
              step="0.1"
              min="0.5"
              max="120"
              value={weightInput}
              onChange={(e) => handleWeightChange(e.target.value)}
              className="w-16 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-center text-xs font-black text-[#1F2933] outline-none focus:border-[#0F766E]"
            />
            <span className="text-[11px] font-bold text-[#667085]">كغم</span>
          </div>
        </div>

        {/* Mode Switcher Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPanelMode('visual_studio')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              panelMode === 'visual_studio'
                ? 'bg-[#0F766E] text-white shadow-2xs'
                : 'bg-[#F7F9F8] text-[#1F2933] hover:bg-[#E6F4F1]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>استوديو التثقيف البصري</span>
          </button>

          <button
            type="button"
            onClick={() => setPanelMode('dose_calculator')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              panelMode === 'dose_calculator'
                ? 'bg-[#0F766E] text-white shadow-2xs'
                : 'bg-[#F7F9F8] text-[#1F2933] hover:bg-[#E6F4F1]'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            <span>حاسبة الجرعات (mg/kg)</span>
          </button>

          <button
            type="button"
            onClick={() => setPanelMode('growth_chart')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              panelMode === 'growth_chart'
                ? 'bg-[#0F766E] text-white shadow-2xs'
                : 'bg-[#F7F9F8] text-[#1F2933] hover:bg-[#E6F4F1]'
            }`}
          >
            <LineChart className="h-3.5 w-3.5" />
            <span>منحنيات النمو WHO</span>
          </button>
        </div>
      </div>

      {/* ====================================================================
          MODE 1: PEDIATRIC VISUAL EDUCATION STUDIO
         ==================================================================== */}
      {panelMode === 'visual_studio' && (
        <PediatricVisualStudio
          patientAgeYears={patientAgeYears}
          weightKg={numericWeight}
          onAppendCounselingNote={(noteText) => {
            onChange?.({
              ...value,
              weightKg: numericWeight,
              counselingNotes: value?.counselingNotes
                ? `${value.counselingNotes}\n${noteText}`
                : noteText,
            });
          }}
        />
      )}

      {/* ====================================================================
          MODE 2: SAFE WEIGHT-BASED PEDIATRIC DOSE CALCULATOR
         ==================================================================== */}
      {panelMode === 'dose_calculator' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#0F766E]" />
              <h3 className="text-xs font-extrabold text-[#1F2933]">
                حاسبة الجرعات الدوائية الدقيقة للأطفال (مع سقف الأمان للبالغين)
              </h3>
            </div>
            <span className="text-[11px] font-bold text-[#667085]">
              الوزن المحسوب: {numericWeight} كغم
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
              <label className="mb-1 block text-[11px] font-bold text-[#667085]">
                اختر المستحضر الدوائي للأطفال
              </label>
              <select
                value={selectedDrugId}
                onChange={(e) => setSelectedDrugId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-bold text-[#1F2933] outline-none focus:border-[#0F766E]"
              >
                {PEDIATRIC_FORMULARY.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.drugName} ({item.doseMgPerKgPerDose} mg/kg/dose)
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-[#A7C4BC]/70 bg-[#E6F4F1]/60 p-3 md:col-span-4">
              <div className="text-[10px] font-bold text-[#0F766E]">
                الجرعة الواحدة المحسوبة بدقة
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                {calculatedDose.volumeMl !== null && (
                  <span className="text-lg font-black text-[#0F766E]">
                    {calculatedDose.volumeMl} mL
                  </span>
                )}
                <span className="text-xs font-extrabold text-[#1F2933]">
                  ({calculatedDose.roundedSingleMg} mg)
                </span>
              </div>
              <div className="text-[10px] text-[#667085]">
                {selectedFormula.frequencyLabelAr} • {selectedFormula.durationLabelAr}
              </div>
            </div>

            <div className="flex items-end md:col-span-3">
              <button
                type="button"
                disabled={calculatedDose.ageContraindication}
                onClick={handleAddCalculatedToRx}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#0D655E] disabled:opacity-40"
              >
                {addedFeedback ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>أُضيف للوصفة ✓</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>إضافة للوصفة الطبية</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {calculatedDose.ageContraindication && (
            <div className="flex items-center gap-2 rounded-xl border border-[#B42318]/40 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-[#B42318]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                تنبيه سلامة عمري: لا يُنصح بإعطاء {selectedFormula.genericName} للأطفال دون عمر{' '}
                {selectedFormula.minAgeMonths} أشهر.
              </span>
            </div>
          )}

          {calculatedDose.isCapped && !calculatedDose.ageContraindication && (
            <div className="flex items-center gap-2 rounded-xl border border-[#B45309]/40 bg-amber-50 px-3.5 py-2 text-xs font-bold text-[#B45309]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                تم تطبيق سقف الأمان للجرعة القصوى ({selectedFormula.maxSingleDoseMg} mg) بدلاً من
                الجرعة الخام ({calculatedDose.rawSingleMg} mg).
              </span>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          MODE 3: WHO GROWTH PERCENTILES VISUALIZER
         ==================================================================== */}
      {panelMode === 'growth_chart' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <LineChart className="h-4 w-4 text-[#0F766E]" />
              <h3 className="text-xs font-extrabold text-[#1F2933]">
                تقييم النمو ومنحنيات منظمة الصحة العالمية (WHO Growth Standards)
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#667085]">
                الوزن الحالي (kg)
              </label>
              <input
                type="number"
                step="0.1"
                value={weightInput}
                onChange={(e) => handleWeightChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#667085]">
                الطول / القامة (cm)
              </label>
              <input
                type="number"
                step="0.5"
                value={heightInput}
                onChange={(e) => {
                  setHeightInput(e.target.value);
                  const h = parseFloat(e.target.value);
                  onChange?.({
                    ...value,
                    weightKg: numericWeight,
                    heightCm: !Number.isNaN(h) ? h : undefined,
                  });
                }}
                placeholder="مثال: 86"
                className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#667085]">
                محيط الرأس (cm)
              </label>
              <input
                type="number"
                step="0.1"
                value={headCircInput}
                onChange={(e) => {
                  setHeadCircInput(e.target.value);
                  const hc = parseFloat(e.target.value);
                  onChange?.({
                    ...value,
                    weightKg: numericWeight,
                    headCircumferenceCm: !Number.isNaN(hc) ? hc : undefined,
                  });
                }}
                placeholder="مثال: 46.5"
                className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-bold"
              />
            </div>
          </div>

          {/* Interactive WHO Percentile Curve SVG (0 - 60 Months) */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#F7F9F8] p-3">
            <svg viewBox="0 0 520 180" className="h-[165px] w-full">
              {/* Grid lines */}
              {[30, 70, 110, 150].map((y) => (
                <line
                  key={y}
                  x1="45"
                  y1={y}
                  x2="495"
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
              ))}

              {/* P97 Curve */}
              <polyline
                fill="none"
                stroke="#B45309"
                strokeWidth="1.8"
                strokeDasharray="4 3"
                points={WHO_WEIGHT_CURVES_0_60M.map((pt) => {
                  const x = 45 + (pt.month / 60) * 450;
                  const y = 155 - (pt.p97 / 26) * 130;
                  return `${x},${y}`;
                }).join(' ')}
              />

              {/* P50 Curve */}
              <polyline
                fill="none"
                stroke="#0F766E"
                strokeWidth="2.5"
                points={WHO_WEIGHT_CURVES_0_60M.map((pt) => {
                  const x = 45 + (pt.month / 60) * 450;
                  const y = 155 - (pt.p50 / 26) * 130;
                  return `${x},${y}`;
                }).join(' ')}
              />

              {/* P3 Curve */}
              <polyline
                fill="none"
                stroke="#B42318"
                strokeWidth="1.8"
                strokeDasharray="4 3"
                points={WHO_WEIGHT_CURVES_0_60M.map((pt) => {
                  const x = 45 + (pt.month / 60) * 450;
                  const y = 155 - (pt.p3 / 26) * 130;
                  return `${x},${y}`;
                }).join(' ')}
              />

              {/* Patient Plotted Point */}
              {(() => {
                const px = 45 + (growthAssessment.months / 60) * 450;
                const clampedW = Math.min(26, Math.max(1, numericWeight));
                const py = 155 - (clampedW / 26) * 130;
                return (
                  <g>
                    <circle cx={px} cy={py} r="10" fill="#0F766E" opacity="0.22" />
                    <circle
                      cx={px}
                      cy={py}
                      r="5.5"
                      fill="#0F766E"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={px}
                      y={py - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="bold"
                      fill="#1F2933"
                    >
                      {numericWeight} kg
                    </text>
                  </g>
                );
              })()}

              {/* Axis Labels */}
              <text x="45" y="172" fontSize="10" fill="#667085">
                الولادة (0m)
              </text>
              <text x="270" y="172" textAnchor="middle" fontSize="10" fill="#667085">
                30 شهراً
              </text>
              <text x="495" y="172" textAnchor="end" fontSize="10" fill="#667085">
                5 سنوات (60m)
              </text>
            </svg>

            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-3 text-[#667085]">
                <span>• P3: {growthAssessment.p3} kg</span>
                <span className="font-bold text-[#0F766E]">• P50: {growthAssessment.p50} kg</span>
                <span>• P97: {growthAssessment.p97} kg</span>
              </div>
              <span
                className={`rounded-lg border px-2.5 py-1 font-bold ${growthAssessment.statusTone}`}
              >
                {growthAssessment.statusLabel}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
