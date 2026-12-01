'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calculator,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  HeartPulse,
  Pill,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SpecialtyBlueprint } from '@/config/specialties';
import {
  MedicationItem,
  NextSessionPlan,
  SurgicalSiteMark,
} from '@/types/logos';
import { EmrVisitRecord } from '@/lib/emr-db';
import ClinicalCalculatorCard from '@/components/ClinicalCalculatorCard';

export interface ClinicalVitalsInput {
  bp: string;
  hr: string;
  temp: string;
  spo2: string;
  weight: string;
  rbs?: string;
}

interface SpecialtyClinicalPanelProps {
  specialty: SpecialtyBlueprint;
  vitals: ClinicalVitalsInput;
  onChangeVitals: (next: ClinicalVitalsInput) => void;
  specialtyNotes: Record<string, string>;
  onChangeSpecialtyNotes: (next: Record<string, string>) => void;
  surgicalMarks: SurgicalSiteMark[];
  onChangeSurgicalMarks: (next: SurgicalSiteMark[]) => void;
  nextSession: NextSessionPlan;
  onChangeNextSession: (next: NextSessionPlan) => void;
  pastVisits: EmrVisitRecord[];
  onRepeatMedications: (meds: MedicationItem[]) => void;
  patientName: string;
  patientAge: string;
  accentHex?: string;
}

const ANESTHESIA_OPTIONS: Array<{
  id: 'local' | 'regional' | 'general';
  label: string;
}> = [
  { id: 'local', label: 'تخدير موضعي (Local)' },
  { id: 'regional', label: 'تخدير نصفي (Regional)' },
  { id: 'general', label: 'تخدير عام (General)' },
];

const PREOP_CHECKLIST_ITEMS = [
  'صيام 8 ساعات قبل الإجراء',
  'فحوصات الدم والتخثر (CBC / INR) مكتملة',
  'إيقاف مميعات الدم حسب التوجيه',
  'تخطيط قلب واستشارة تخدير',
];

const CARDIO_RISK_CHIPS = [
  'ارتفاع ضغط الدم (HTN)',
  'داء السكري (DM)',
  'تدخين نشط',
  'ارتفاع الدهون',
  'قصة عائلية قلبية',
  'قصور كلوي مزمن',
];

const ANATOMICAL_REGIONS = [
  { label: 'الرأس والرقبة', x: 50, y: 14 },
  { label: 'الصدر الأيمن', x: 40, y: 31 },
  { label: 'الصدر الأيسر', x: 60, y: 31 },
  { label: 'أعلى البطن (Epigastric)', x: 50, y: 43 },
  { label: 'الربع العلوي الأيمن (RUQ)', x: 39, y: 46 },
  { label: 'الربع السفلي الأيمن (RLQ)', x: 39, y: 58 },
  { label: 'الربع السفلي الأيسر (LLQ)', x: 61, y: 58 },
  { label: 'المنطقة الإربية / الحوض', x: 50, y: 66 },
];

export default function SpecialtyClinicalPanel({
  specialty,
  vitals,
  onChangeVitals,
  specialtyNotes,
  onChangeSpecialtyNotes,
  surgicalMarks,
  onChangeSurgicalMarks,
  nextSession,
  onChangeNextSession,
  pastVisits,
  onRepeatMedications,
  patientName,
  patientAge,
  accentHex = '#236B58',
}: SpecialtyClinicalPanelProps) {
  const [selectedAnesthesia, setSelectedAnesthesia] = useState<
    'local' | 'regional' | 'general'
  >('local');
  const [siteLabelInput, setSiteLabelInput] = useState('');
  const [showCalculatorDrawer, setShowCalculatorDrawer] = useState(false);
  const [showExtraDetails, setShowExtraDetails] = useState(false);

  const updateNoteField = (key: string, value: string) => {
    onChangeSpecialtyNotes({
      ...specialtyNotes,
      [key]: value,
    });
  };

  // كشف القيم غير الطبيعية في العلامات الحيوية تلقائياً
  const abnormalAlerts = useMemo(() => {
    const alerts: string[] = [];
    if (vitals.bp.includes('/')) {
      const [sbpStr, dbpStr] = vitals.bp.split('/');
      const sbp = Number(sbpStr);
      const dbp = Number(dbpStr);
      if (sbp >= 140 || dbp >= 90) alerts.push('ضغط الدم مرتفع');
      else if (sbp > 0 && sbp < 90) alerts.push('انخفاض في ضغط الدم');
    }
    const hr = Number(vitals.hr);
    if (hr > 100) alerts.push('تسرع نبض (Tachycardia)');
    else if (hr > 0 && hr < 55) alerts.push('تباطؤ نبض (Bradycardia)');

    const spo2 = Number(vitals.spo2.replace('%', ''));
    if (spo2 > 0 && spo2 < 94) alerts.push('انخفاض تشبع الأكسجين');

    return alerts;
  }, [vitals]);

  // آخر وصفة طبية مسجلة للمريض لتكرارها بنقرة واحدة
  const latestVisitWithMeds = useMemo(
    () =>
      pastVisits.find(
        (v) => Array.isArray(v.prescription?.medications) && v.prescription.medications.length > 0
      ),
    [pastVisits]
  );

  // إضافة علامة موقع جراحي بالنقر على المخطط التشريحي
  const handleAnatomicalMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const yPercent = Math.round(((e.clientY - rect.top) / rect.height) * 100);

    // إيجاد أقرب منطقة تشريحية لتسميتها تلقائياً إن لم يكتب الطبيب اسماً
    let nearestLabel = siteLabelInput.trim();
    if (!nearestLabel) {
      let minDist = Infinity;
      for (const reg of ANATOMICAL_REGIONS) {
        const d = Math.hypot(reg.x - xPercent, reg.y - yPercent);
        if (d < minDist) {
          minDist = d;
          nearestLabel = reg.label;
        }
      }
    }

    const newMark: SurgicalSiteMark = {
      id: `surg-${Date.now()}`,
      label: nearestLabel || 'موقع الإجراء الجراحي',
      xPercent,
      yPercent,
      anesthesiaType: selectedAnesthesia,
    };

    onChangeSurgicalMarks([...surgicalMarks, newMark]);
    setSiteLabelInput('');
  };

  const togglePreopItem = (item: string) => {
    const current = specialtyNotes.preopChecklist || '';
    const list = current ? current.split(' • ').filter(Boolean) : [];
    const exists = list.includes(item);
    const nextList = exists ? list.filter((x) => x !== item) : [...list, item];
    updateNoteField('preopChecklist', nextList.join(' • '));
  };

  const toggleRiskFactor = (risk: string) => {
    const current = specialtyNotes.riskFactors || '';
    const list = current ? current.split('، ').filter(Boolean) : [];
    const exists = list.includes(risk);
    const nextList = exists ? list.filter((x) => x !== risk) : [...list, risk];
    updateNoteField('riskFactors', nextList.join('، '));
  };

  return (
    <div className="space-y-5">
      {/* ===================================================================== */}
      {/* 1. شريط العلامات الحيوية الموجز والذكي (يبرز القيم غير الطبيعية)     */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: accentHex }} />
            <h3 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
              المؤشرات الحيوية والتقييم التخصصي — {specialty.nameAr}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {latestVisitWithMeds && (
              <button
                type="button"
                onClick={() =>
                  onRepeatMedications(latestVisitWithMeds.prescription.medications)
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <RefreshCw className="h-3.5 w-3.5" style={{ color: accentHex }} />
                <span>تكرار الوصفة السابقة</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCalculatorDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            >
              <Calculator className="h-3.5 w-3.5" style={{ color: accentHex }} />
              <span>الحاسبة السريرية</span>
            </button>
          </div>
        </div>

        {/* الحقول الحيوية الأساسية المختصرة */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {[
            { key: 'bp', label: 'الضغط (BP)', placeholder: '120/80' },
            { key: 'hr', label: 'النبض (HR)', placeholder: '76 bpm' },
            { key: 'spo2', label: 'الأكسجين (SpO2)', placeholder: '98%' },
            { key: 'temp', label: 'الحرارة (°C)', placeholder: '37.0' },
            {
              key: specialty.category === 'pediatrics' ? 'weight' : 'rbs',
              label: specialty.category === 'pediatrics' ? 'الوزن (kg)' : 'السكر (RBS)',
              placeholder: specialty.category === 'pediatrics' ? '14.5' : '110',
            },
          ].map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 transition focus-within:border-zinc-900 focus-within:bg-white dark:border-zinc-800 dark:bg-zinc-950"
            >
              <label className="block text-[10px] font-bold text-zinc-500">
                {item.label}
              </label>
              <input
                type="text"
                dir="ltr"
                value={vitals[item.key as keyof ClinicalVitalsInput] || ''}
                onChange={(e) =>
                  onChangeVitals({
                    ...vitals,
                    [item.key]: e.target.value,
                  })
                }
                placeholder={item.placeholder}
                className="mt-0.5 w-full bg-transparent text-left text-xs font-extrabold text-zinc-900 outline-none dark:text-zinc-100"
              />
            </div>
          ))}
        </div>

        {/* تنبيه تلقائي هادئ عند وجود قراءة غير طبيعية */}
        {abnormalAlerts.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-50/80 px-3 py-2 text-xs font-bold text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>ملاحظة حيوية: {abnormalAlerts.join(' • ')}</span>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 2A. واجهة الجراحة العامة: المخطط التشريحي العلمي + التخدير والتحضير */}
      {/* ===================================================================== */}
      {specialty.category === 'surgery' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* المخطط التشريحي العلمي لتحديد موقع الجراحة */}
          <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crosshair className="h-4 w-4" style={{ color: accentHex }} />
                <h4 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-50">
                  تحديد موقع الجراحة (Surgical Site Mapping)
                </h4>
              </div>
              <span className="text-[11px] text-zinc-400">انقر على المخطط للتحديد</span>
            </div>

            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={siteLabelInput}
                onChange={(e) => setSiteLabelInput(e.target.value)}
                placeholder="اسم الموقع أو الإجراء (اختياري قبل النقر)..."
                className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            <div className="relative mx-auto flex h-72 w-full items-center justify-center rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-2 dark:border-zinc-800 dark:bg-zinc-950">
              <svg
                viewBox="0 0 200 260"
                onClick={handleAnatomicalMapClick}
                className="h-full w-auto cursor-crosshair select-none text-zinc-400 dark:text-zinc-600"
              >
                {/* خطوط الإحداثيات الجراحية */}
                <line
                  x1="100"
                  y1="10"
                  x2="100"
                  y2="250"
                  stroke="currentColor"
                  strokeWidth="0.7"
                  strokeDasharray="3 3"
                />
                <line
                  x1="25"
                  y1="120"
                  x2="175"
                  y2="120"
                  stroke="currentColor"
                  strokeWidth="0.7"
                  strokeDasharray="3 3"
                />
                {/* مخطط تشريحي هندسي نظيف للجذع والأطراف */}
                <circle
                  cx="100"
                  cy="30"
                  r="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <path
                  d="M92 46 L92 56 L66 64 L54 134 L64 136 L74 82 L76 154 L72 242 L86 242 L98 164 L102 164 L114 242 L128 242 L124 154 L126 82 L136 136 L146 134 L134 64 L108 56 L108 46"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                {/* القوس الضلعي (Costal Margin) */}
                <path
                  d="M78 96 Q100 80 122 96"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.1"
                  strokeDasharray="2 2"
                />

                {/* العلامات الجراحية المحددة */}
                {surgicalMarks.map((mark) => {
                  const cx = (mark.xPercent / 100) * 200;
                  const cy = (mark.yPercent / 100) * 260;
                  return (
                    <g key={mark.id}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r="7"
                        fill={accentHex}
                        fillOpacity="0.25"
                      />
                      <circle cx={cx} cy={cy} r="3.5" fill={accentHex} />
                    </g>
                  );
                })}
              </svg>
            </div>

            {surgicalMarks.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {surgicalMarks.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <span>{m.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeSurgicalMarks(
                          surgicalMarks.filter((x) => x.id !== m.id)
                        )
                      }
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* خيارات التخدير وقائمة التحضير السريعة قبل العملية */}
          <div className="flex flex-col justify-between rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-6">
            <div className="space-y-4">
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-zinc-900 dark:text-zinc-50">
                  <ShieldCheck className="h-4 w-4" style={{ color: accentHex }} />
                  <span>نوع التخدير المخطط له</span>
                </h4>
                <div className="grid grid-cols-3 gap-2">
                  {ANESTHESIA_OPTIONS.map((opt) => {
                    const isActive = selectedAnesthesia === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedAnesthesia(opt.id);
                          updateNoteField('anesthesiaType', opt.label);
                        }}
                        className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition ${
                          isActive
                            ? 'border-transparent text-white shadow-xs'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                        style={isActive ? { backgroundColor: accentHex } : undefined}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-extrabold text-zinc-900 dark:text-zinc-50">
                  قائمة التحضير السريعة (Pre-Op Toggles)
                </h4>
                <div className="space-y-1.5">
                  {PREOP_CHECKLIST_ITEMS.map((item) => {
                    const checked = (specialtyNotes.preopChecklist || '').includes(
                      item
                    );
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => togglePreopItem(item)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-right text-xs font-semibold transition ${
                          checked
                            ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300'
                        }`}
                      >
                        <span>{item}</span>
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <input
                type="text"
                value={specialtyNotes.postOpInstructions || ''}
                onChange={(e) =>
                  updateNoteField('postOpInstructions', e.target.value)
                }
                placeholder="تعليمات الغيار وموعد رفع الغرز..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2B. واجهة القلبية والباطنية: عوامل الخطورة + ECG / Echo               */}
      {/* ===================================================================== */}
      {specialty.category === 'internal' && (
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-3 flex items-center gap-2">
            <HeartPulse className="h-4 w-4" style={{ color: accentHex }} />
            <h4 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-50">
              عوامل الخطورة والفحوصات التخصصية ({specialty.nameAr})
            </h4>
          </div>

          <div className="mb-4 flex flex-wrap gap-1.5">
            {CARDIO_RISK_CHIPS.map((risk) => {
              const selected = (specialtyNotes.riskFactors || '').includes(risk);
              return (
                <button
                  key={risk}
                  type="button"
                  onClick={() => toggleRiskFactor(risk)}
                  className={`flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    selected
                      ? 'border-transparent text-white'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                  style={selected ? { backgroundColor: accentHex } : undefined}
                >
                  {selected && <Check className="h-3 w-3" />}
                  <span>{risk}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={specialtyNotes.ecgFindings || ''}
              onChange={(e) => updateNoteField('ecgFindings', e.target.value)}
              placeholder="ملاحظات تخطيط القلب (ECG) — مثال: NSR, HR 75, No ST changes..."
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="text"
              value={specialtyNotes.echoOrImaging || ''}
              onChange={(e) => updateNoteField('echoOrImaging', e.target.value)}
              placeholder="ملاحظات الإيكو / السونار (EF%, الصمامات, الموجودات)..."
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2C. بقية الاختصاصات (الأطفال، النسائية، الدقيقة) بواجهة مركّزة         */}
      {/* ===================================================================== */}
      {specialty.category !== 'surgery' && specialty.category !== 'internal' && (
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-extrabold text-zinc-900 dark:text-zinc-50">
              الموجودات السريرية الخاصة بـ {specialty.nameAr}
            </span>
            <button
              type="button"
              onClick={() => setShowExtraDetails((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              <span>{showExtraDetails ? 'إخفاء التفاصيل الإضافية' : '+ تفاصيل إضافية'}</span>
              {showExtraDetails ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={specialtyNotes.primaryFinding || ''}
              onChange={(e) => updateNoteField('primaryFinding', e.target.value)}
              placeholder={
                specialty.category === 'obgyn'
                  ? 'عمر الحمل (أسابيع) ونبض الجنين (FHR)...'
                  : specialty.category === 'pediatrics'
                  ? 'تقييم النمو، التغذية، وحالة التروية...'
                  : 'الموجودات الموضعية بالفحص المباشر...'
              }
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="text"
              value={specialtyNotes.procedureDone || ''}
              onChange={(e) => updateNoteField('procedureDone', e.target.value)}
              placeholder="أي إجراء سريري تم داخل العيادة اليوم..."
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>

          {showExtraDetails && (
            <div className="mt-3">
              <textarea
                rows={2}
                value={specialtyNotes.extraClinicalDetails || ''}
                onChange={(e) =>
                  updateNoteField('extraClinicalDetails', e.target.value)
                }
                placeholder="تفاصيل سريرية إضافية أو قياسات تخصصية..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
          )}
        </div>
      )}

      {/* الحاسبة السريرية عند الطلب (Collapsible) */}
      {showCalculatorDrawer && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <ClinicalCalculatorCard
            patientName={patientName}
            patientAge={patientAge}
            vitals={vitals}
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. خطة الجلسة القادمة / المتابعة (موحّدة وبسيطة)                      */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4" style={{ color: accentHex }} />
            <h4 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-50">
              خطة المتابعة / الجلسة القادمة
            </h4>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-700 dark:bg-zinc-800">
            <span className="px-2 text-[11px] font-semibold text-zinc-500">
              تعديل دوائي في المراجعة:
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeNextSession({ ...nextSession, needsMedication: false })
              }
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                !nextSession.needsMedication
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500'
              }`}
            >
              لا
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeNextSession({ ...nextSession, needsMedication: true })
              }
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                nextSession.needsMedication ? 'text-white' : 'text-zinc-500'
              }`}
              style={nextSession.needsMedication ? { backgroundColor: accentHex } : undefined}
            >
              <Pill className="h-3 w-3" />
              <span>نعم</span>
            </button>
          </div>
        </div>

        <input
          type="text"
          value={nextSession.procedureSummary}
          onChange={(e) =>
            onChangeNextSession({ ...nextSession, procedureSummary: e.target.value })
          }
          placeholder="ما المطلوب في الزيارة القادمة؟ (مثال: تقييم استجابة العلاج، مراجعة نتائج التحاليل)..."
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
        />

        {nextSession.needsMedication && (
          <input
            type="text"
            value={nextSession.medicationNotes || ''}
            onChange={(e) =>
              onChangeNextSession({ ...nextSession, medicationNotes: e.target.value })
            }
            placeholder="ملاحظات الأدوية للجلسة القادمة..."
            className="mt-2.5 w-full rounded-xl border border-amber-300/70 bg-amber-50/50 px-3.5 py-2 text-xs outline-none dark:border-amber-800/50 dark:bg-amber-950/20"
          />
        )}
      </div>
    </div>
  );
}
