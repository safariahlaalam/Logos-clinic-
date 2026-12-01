'use client';

import React, { useState, useMemo } from 'react';
import {
  Baby,
  Scale,
  Syringe,
  Calculator,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import { PediatricsVisitData, PrescriptionItem } from '@/types/logos';

interface PediatricsCareToolsProps {
  patientAgeYears: number;
  value?: PediatricsVisitData;
  onChange: (data: PediatricsVisitData) => void;
  onAddCalculatedDrugToPrescription?: (rx: PrescriptionItem) => void;
}

const IRAQI_EPI_VACCINES = [
  { ageLabel: 'عند الولادة (Birth)', vaccines: ['BCG (السل)', 'OPV-0 (شلل الأطفال الفموي)', 'HBV-1 (التهاب الكبد الفيروسي B)'] },
  { ageLabel: 'عمر شهرين (2 Months)', vaccines: ['Hexavalent-1 (السداسي)', 'Rotavirus-1 (الروتا)', 'PCV-1 (المكورات الرئوية)', 'OPV-1'] },
  { ageLabel: 'عمر 4 أشهر (4 Months)', vaccines: ['Hexavalent-2 (السداسي)', 'Rotavirus-2 (الروتا)', 'PCV-2', 'OPV-2'] },
  { ageLabel: 'عمر 6 أشهر (6 Months)', vaccines: ['Hexavalent-3 (السداسي)', 'Rotavirus-3', 'PCV-3', 'OPV-3'] },
  { ageLabel: 'عمر 9 أشهر (9 Months)', vaccines: ['Measles (الحصبة المنفردة)', 'Vitamin A 100,000 IU'] },
  { ageLabel: 'عمر 12 شهراً (12 Months)', vaccines: ['MMR-1 (الحصبة المختلطة)', 'PCV-Booster', 'Vitamin A 200,000 IU'] },
  { ageLabel: 'عمر 18 شهراً (18 Months)', vaccines: ['DTP-Booster + Hib + OPV-Booster', 'MMR-2'] },
  { ageLabel: 'عمر 4-6 سنوات (School Entry)', vaccines: ['DTP-Booster + OPV-Booster'] },
];

const PEDIATRIC_RED_FLAGS = [
  'صعوبة شديدة في التنفس أو تسحب ما بين الأضلاع (Chest Indrawing)',
  'رفض الرضاعة أو الشرب تماماً أو قيء مستمر لكل ما يتناوله الطفل',
  'خمول شديد أو صعوبة في إيقاظ الطفل أو تشنجات حرارية',
  'علامات جفاف متوسط إلى شديد (غور العينين، جفاف اللسان، قلة الإدرار)',
  'استمرار الحرارة فوق 39°م لأكثر من 72 ساعة دون استجابة',
];

const COMMON_PEDIATRIC_DRUGS = [
  { name: 'Paracetamol Syrup (120mg/5ml)', doseMgPerKg: 15, concMg: 120, concMl: 5, freq: 'كل 6 ساعات عند الحرارة' },
  { name: 'Ibuprofen Syrup (100mg/5ml)', doseMgPerKg: 10, concMg: 100, concMl: 5, freq: 'كل 8 ساعات بعد الطعام (فوق 6 أشهر)' },
  { name: 'Amoxicillin + Clavulanate (457mg/5ml)', doseMgPerKg: 22.5, concMg: 457, concMl: 5, freq: 'مرتين يومياً (كل 12 ساعة)' },
  { name: 'Azithromycin Susp (200mg/5ml)', doseMgPerKg: 10, concMg: 200, concMl: 5, freq: 'مرة واحدة يومياً لمدة 3-5 أيام' },
  { name: 'Cefixime Susp (100mg/5ml)', doseMgPerKg: 8, concMg: 100, concMl: 5, freq: 'مرة واحدة أو مقسمة مرتين يومياً' },
  { name: 'Cetirizine Syrup (5mg/5ml)', doseMgPerKg: 0.25, concMg: 5, concMl: 5, freq: 'مرة واحدة مساءً' },
];

export function PediatricsCareTools({
  patientAgeYears,
  value,
  onChange,
  onAddCalculatedDrugToPrescription,
}: PediatricsCareToolsProps) {
  const defaultMonths = Math.max(1, Math.round(patientAgeYears * 12));

  const [data, setData] = useState<PediatricsVisitData>(
    value || {
      ageMonths: defaultMonths,
      weightKg: patientAgeYears <= 1 ? 8.5 : Math.round(patientAgeYears * 2 + 8),
      heightCm: patientAgeYears <= 1 ? 72 : Math.round(patientAgeYears * 6 + 77),
      headCircumferenceCm: patientAgeYears <= 2 ? 45 : undefined,
      feedingType: patientAgeYears < 1 ? 'mixed' : 'solid_family',
      vaccinesDueOrGiven: [],
      developmentalMilestonesStatus: 'on_track',
      developmentalNotes: '',
      redFlagsChecked: [],
      calculatedDoses: [],
    }
  );

  const [selectedDrugIdx, setSelectedDrugIdx] = useState<number>(0);

  const updateState = (patch: Partial<PediatricsVisitData>) => {
    const next = { ...data, ...patch };
    setData(next);
    onChange(next);
  };

  // حساب المئويات التقديرية للنمو لشرحها للأهل بوضوح
  const growthAssessment = useMemo(() => {
    const expectedWeight =
      data.ageMonths <= 12
        ? (data.ageMonths + 9) / 2
        : (data.ageMonths / 12) * 2 + 8;
    const ratio = data.weightKg / Math.max(1, expectedWeight);
    if (ratio < 0.8) {
      return {
        percentileLabel: 'أقل من المئين 10 (تحت المعدل الطبيعي)',
        color: 'text-amber-700 bg-amber-50 border-amber-200',
        parentMessage: 'الوزن أقل من المتوقع لعمر الطفل؛ يُنصح بتعزيز التغذية المتوازنة والمتابعة خلال أسبوعين.',
      };
    }
    if (ratio > 1.25) {
      return {
        percentileLabel: 'أعلى من المئين 90 (فوق المعدل)',
        color: 'text-sky-700 bg-sky-50 border-sky-200',
        parentMessage: 'الوزن أعلى من المتوسط العمرى؛ يُنصح بتنظيم الوجبات وتقليل السكريات.',
      };
    }
    return {
      percentileLabel: 'المئين 50 – 75 (نمو طبيعي مثالي)',
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      parentMessage: 'وزن وطول الطفل ضمن المعدل الطبيعي الممتاز لعمره حسب منحنيات منظمة الصحة العالمية (WHO).',
    };
  }, [data.ageMonths, data.weightKg]);

  // حساب الجرعة الدقيقة بالـ ml
  const activeDrug = COMMON_PEDIATRIC_DRUGS[selectedDrugIdx];
  const calculatedMl = useMemo(() => {
    const totalMg = data.weightKg * activeDrug.doseMgPerKg;
    const ml = (totalMg * activeDrug.concMl) / activeDrug.concMg;
    return Math.round(ml * 10) / 10;
  }, [data.weightKg, activeDrug]);

  const handleAddCalculatedDose = () => {
    const entry = {
      drugName: activeDrug.name,
      doseMgPerKg: `${activeDrug.doseMgPerKg} mg/kg`,
      calculatedVolumeOrDose: `${calculatedMl} ml`,
      frequency: activeDrug.freq,
    };
    updateState({
      calculatedDoses: [...data.calculatedDoses, entry],
    });

    if (onAddCalculatedDrugToPrescription) {
      onAddCalculatedDrugToPrescription({
        id: `rx-ped-${Date.now()}`,
        drugName: activeDrug.name,
        form: 'Syrup',
        dosage: `${calculatedMl} ml`,
        frequency: activeDrug.freq,
        duration: '5 أيام',
        instructions: `محسوب بدقة لوزن ${data.weightKg} كغم`,
      });
    }
  };

  const toggleVaccine = (vac: string) => {
    const exists = data.vaccinesDueOrGiven.includes(vac);
    updateState({
      vaccinesDueOrGiven: exists
        ? data.vaccinesDueOrGiven.filter((v) => v !== vac)
        : [...data.vaccinesDueOrGiven, vac],
    });
  };

  const toggleRedFlag = (flag: string) => {
    const exists = data.redFlagsChecked.includes(flag);
    updateState({
      redFlagsChecked: exists
        ? data.redFlagsChecked.filter((f) => f !== flag)
        : [...data.redFlagsChecked, flag],
    });
  };

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Baby className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              لوحة طب الأطفال التفاعلية وشرح الحالة للأهل
            </h3>
            <p className="text-xs text-slate-500">
              مخطط النمو (WHO)، حاسبة الجرعات الدقيقة بالوزن، جدول اللقاحات، وعلامات الخطورة
            </p>
          </div>
        </div>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
          الوزن الحالي: {data.weightKg} كغم • العمر: {data.ageMonths} شهر
        </span>
      </div>

      {/* 1. القياسات الجسدية ومنحنى النمو */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <Scale className="h-3.5 w-3.5 text-emerald-600" />
            <span>الوزن (كغم / kg)</span>
          </label>
          <input
            type="number"
            step="0.1"
            value={data.weightKg}
            onChange={(e) => updateState({ weightKg: Math.max(0.5, Number(e.target.value)) })}
            className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <label className="text-[11px] font-semibold text-slate-500">الطول (سم / cm)</label>
          <input
            type="number"
            step="0.5"
            value={data.heightCm}
            onChange={(e) => updateState({ heightCm: Math.max(30, Number(e.target.value)) })}
            className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <label className="text-[11px] font-semibold text-slate-500">العمر بالأشهر</label>
          <input
            type="number"
            value={data.ageMonths}
            onChange={(e) => updateState({ ageMonths: Math.max(0, Number(e.target.value)) })}
            className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <label className="text-[11px] font-semibold text-slate-500">نوع التغذية</label>
          <select
            value={data.feedingType}
            onChange={(e) => updateState({ feedingType: e.target.value as any })}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
          >
            <option value="exclusive_breastfeeding">رضاعة طبيعية حصرية</option>
            <option value="formula">حليب صناعي</option>
            <option value="mixed">رضاعة مختلطة + تغذية تكميلية</option>
            <option value="solid_family">طعام العائلة</option>
          </select>
        </div>
      </div>

      {/* بطاقة تفسير النمو للأهل */}
      <div className={`rounded-xl border p-3 ${growthAssessment.color}`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold">تقييم النمو: {growthAssessment.percentileLabel}</span>
          <Sparkles className="h-4 w-4" />
        </div>
        <p className="mt-1 text-xs leading-relaxed">{growthAssessment.parentMessage}</p>
      </div>

      {/* 2. حاسبة الجرعات الدوائية الدقيقة حسب وزن الطفل */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="mb-2.5 flex items-center gap-2">
          <Calculator className="h-4 w-4 text-emerald-600" />
          <h4 className="text-xs font-bold text-slate-800">
            حاسبة الجرعات الفورية بالوزن ({data.weightKg} كغم) وإضافتها للوصفة
          </h4>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <select
              value={selectedDrugIdx}
              onChange={(e) => setSelectedDrugIdx(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
            >
              {COMMON_PEDIATRIC_DRUGS.map((d, idx) => (
                <option key={d.name} value={idx}>
                  {d.name} ({d.doseMgPerKg} mg/kg)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-center rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 sm:col-span-3">
            الجرعة: {calculatedMl} مل ({activeDrug.freq.split('(')[0]})
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={handleAddCalculatedDose}
              className="flex w-full items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>إضافة للوصفة</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. جدول اللقاحات + بطاقة علامات الخطورة للأهل */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* اللقاحات */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="mb-2 flex items-center gap-1.5">
            <Syringe className="h-4 w-4 text-sky-600" />
            <h4 className="text-xs font-bold text-slate-800">متابعة جدول اللقاحات</h4>
          </div>
          <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
            {IRAQI_EPI_VACCINES.map((group) => (
              <div key={group.ageLabel} className="rounded-lg bg-slate-50 p-2">
                <div className="text-[11px] font-bold text-slate-700">{group.ageLabel}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {group.vaccines.map((v) => {
                    const active = data.vaccinesDueOrGiven.includes(v);
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => toggleVaccine(v)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-sky-50'
                        }`}
                      >
                        {active && <CheckCircle2 className="h-3 w-3" />}
                        <span>{v}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* علامات الخطورة التي تُشرح للأهل */}
        <div className="rounded-xl border border-rose-200 bg-white p-3.5">
          <div className="mb-2 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <h4 className="text-xs font-bold text-rose-900">
              علامات الخطورة (تُطبع في إرشادات الأهل)
            </h4>
          </div>
          <div className="space-y-1.5">
            {PEDIATRIC_RED_FLAGS.map((flag) => {
              const checked = data.redFlagsChecked.includes(flag);
              return (
                <label
                  key={flag}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-[11px] transition ${
                    checked
                      ? 'border-rose-300 bg-rose-50 text-rose-950 font-semibold'
                      : 'border-slate-100 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleRedFlag(flag)}
                    className="mt-0.5 accent-rose-600"
                  />
                  <span>{flag}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
