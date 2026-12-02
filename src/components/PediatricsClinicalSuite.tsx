'use client';

import React, { useMemo, useState } from 'react';
import {
  Baby,
  Syringe,
  TrendingUp,
  HeartHandshake,
  Printer,
  Send,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  PediatricMilestoneCheck,
  PediatricVaccineRecord,
  PediatricVisualEducationCard,
  PediatricsVisitData,
  UiLanguage,
} from '@/types/logos';
import { buildWhatsAppLink } from '@/lib/clinical-calculators';

interface PediatricsClinicalSuiteProps {
  lang: UiLanguage;
  patientName: string;
  patientPhone: string;
  pediatricsData: PediatricsVisitData;
  onChangePediatricsData: (next: PediatricsVisitData) => void;
  clinicName: string;
}

const DEFAULT_VACCINES: PediatricVaccineRecord[] = [
  { id: 'vac-birth', name: 'BCG + HepB-0 + OPV-0', nameAr: 'لقاح الولادة (السل + الكبد الفيروسي + شلل الأطفال)', recommendedAgeMonths: 0, status: 'given' },
  { id: 'vac-2m', name: 'Hexavalent + Rotavirus + PCV-1', nameAr: 'لقاح الشهرين (السداسي + الروتا + المكورات الرئوية)', recommendedAgeMonths: 2, status: 'given' },
  { id: 'vac-4m', name: 'Hexavalent + Rotavirus + PCV-2', nameAr: 'لقاح 4 أشهر (السداسي + الروتا + المكورات الرئوية)', recommendedAgeMonths: 4, status: 'due_now' },
  { id: 'vac-6m', name: 'Hexavalent + OPV + PCV-3', nameAr: 'لقاح 6 أشهر (السداسي + شلل الأطفال + المكورات)', recommendedAgeMonths: 6, status: 'upcoming' },
  { id: 'vac-9m', name: 'Measles + Vitamin A', nameAr: 'لقاح 9 أشهر (الحصبة المنفردة + فيتامين A)', recommendedAgeMonths: 9, status: 'upcoming' },
  { id: 'vac-12m', name: 'MMR-1 + PCV Booster', nameAr: 'لقاح 12 شهر (الحصبة المختلطة MMR + جرعة منشطة)', recommendedAgeMonths: 12, status: 'upcoming' },
  { id: 'vac-18m', name: 'DTP + OPV + Hib Booster + MMR-2', nameAr: 'لقاح 18 شهر (الجرعة المنشطة الرباعية + MMR)', recommendedAgeMonths: 18, status: 'upcoming' },
];

const DEFAULT_MILESTONES: PediatricMilestoneCheck[] = [
  { id: 'ms-1', domain: 'social', ageMonths: 2, labelAr: 'الابتسامة الاجتماعية ومتابعة الأشياء بالنظر', labelEn: 'Social smile & visual tracking', achieved: true },
  { id: 'ms-2', domain: 'gross_motor', ageMonths: 4, labelAr: 'تثبيت الرأس بثبات عند الرفع', labelEn: 'Steady head control', achieved: true },
  { id: 'ms-3', domain: 'gross_motor', ageMonths: 6, labelAr: 'الجلوس مع دعم خفيف والتقلب', labelEn: 'Sits with support & rolls over', achieved: false },
  { id: 'ms-4', domain: 'language', ageMonths: 9, labelAr: 'المناغاة بمقاطع صوتية (بابا/ماما غير محددة)', labelEn: 'Babbling syllables', achieved: false },
  { id: 'ms-5', domain: 'gross_motor', ageMonths: 12, labelAr: 'الوقوف والمشي بمساعدة أو خطوات مستقلة', labelEn: 'Pulls to stand / early steps', achieved: false },
  { id: 'ms-6', domain: 'language', ageMonths: 18, labelAr: 'نطق 10 كلمات مفهومة والإشارة للحاجات', labelEn: '10+ words & pointing', achieved: false },
];

const VISUAL_EDUCATION_CARDS: PediatricVisualEducationCard[] = [
  {
    id: 'edu-fever',
    category: 'fever_care',
    titleAr: 'دليل التعامل المنزلي الآمن مع ارتفاع الحرارة',
    titleEn: 'Safe Home Fever Management Guide',
    keyStepsAr: [
      'قياس الحرارة بميزان رقمي وتخفيف ملابس الطفل وتهوية الغرفة بشكل معتدل.',
      'إعطاء خافض الحرارة (باراسيتامول) بدقة حسب وزن الطفل بالكيلوغرام وليس العمر.',
      'كمادات ماء فاتر (غير مثلج) على الجبهة وتحت الإبطين وتجنب الكحول أو الأسبرين تماماً.',
      'الإكثار من السوائل والرضاعة ومراجعة الطبيب فوراً إذا استمرت الحرارة أكثر من 48 ساعة.',
    ],
  },
  {
    id: 'edu-ors',
    category: 'ors_hydration',
    titleAr: 'طريقة تحضير وإعطاء محلول الإرواء الفموي (ORS)',
    titleEn: 'Oral Rehydration Salts (ORS) Preparation Guide',
    keyStepsAr: [
      'إذابة كيس واحد من محلول الإرواء في 200 مل (كوب قياسي) من الماء المغلي المبرّد.',
      'إعطاء المحلول بالملعقة أو السرنجة الفموية برشفات صغيرة كل 3–5 دقائق لتجنب التقيؤ.',
      'الاستمرار بالرضاعة الطبيعية أو الحليب وتقديم أطعمة خفيفة (رز، بطاطا مسلوقة، موز).',
      'التوجه للطوارئ فوراً عند جفاف اللسان، غؤور العينين، أو انقطاع البول لأكثر من 6 ساعات.',
    ],
  },
  {
    id: 'edu-inhaler',
    category: 'inhaler_spacer',
    titleAr: 'الطريقة الصحيحة لاستخدام البخاخ مع القمع (Spacer)',
    titleEn: 'Metered-Dose Inhaler + Spacer Technique',
    keyStepsAr: [
      'رج عبوة البخاخ جيداً لمدة 5 ثوانٍ وتركيبها في الفتحة الخلفية للقمع (Spacer).',
      'تثبيت القناع بلطف وبإحكام على أنف وفم الطفل.',
      'الضغط بخة واحدة فقط وترك الطفل يتنفس ببطء داخل القمع 5 إلى 6 أنفاس متتالية.',
      'الانتظار دقيقة واحدة قبل إعطاء البخة الثانية إن وُصفت، وغسل الفم والوجه بالماء بعد بخاخ الكورتيزون.',
    ],
  },
  {
    id: 'edu-danger',
    category: 'danger_signs',
    titleAr: 'علامات الخطر التي تستوجب التوجه الفوري للطوارئ',
    titleEn: 'Pediatric Emergency Red-Flag Signs',
    keyStepsAr: [
      'تسارع شديد في التنفس أو انسحاب الجلد بين الأضلاع أو زرقان حول الشفتين.',
      'خمول غير معتاد، صعوبة إيقاظ الطفل، أو بكاء مستمر عالي النبرة.',
      'ظهور طفح جلدي أحمر داكن لا يختفي عند الضغط عليه بكوب زجاجي.',
      'تقيؤ مستمر لكل السوائل أو حدوث تشنجات حرارية.',
    ],
  },
];

export default function PediatricsClinicalSuite({
  lang,
  patientName,
  patientPhone,
  pediatricsData,
  onChangePediatricsData,
  clinicName,
}: PediatricsClinicalSuiteProps) {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<'growth' | 'vaccines' | 'education'>(
    'growth'
  );

  const vaccines = pediatricsData.vaccineRecords?.length
    ? pediatricsData.vaccineRecords
    : DEFAULT_VACCINES;

  const milestones = pediatricsData.milestoneChecks?.length
    ? pediatricsData.milestoneChecks
    : DEFAULT_MILESTONES;

  // WHO approximate growth percentile estimation
  const growthSummary = useMemo(() => {
    const w = Number(pediatricsData.weightKg || 0);
    const h = Number(pediatricsData.heightCm || 0);
    const ageM = Number(pediatricsData.ageMonths || 12);
    if (w <= 0) return null;

    const expectedMedianW =
      ageM <= 12 ? 3.4 + ageM * 0.55 : 10 + ((ageM - 12) / 12) * 2.1;
    const ratio = w / expectedMedianW;
    const percentile =
      ratio < 0.8
        ? '3rd – 10th Percentile (نقص وزن نسبي)'
        : ratio < 0.95
        ? '25th Percentile (ضمن الطبيعي الأدنى)'
        : ratio <= 1.12
        ? '50th Percentile (مثالي مطابق لمنحنى WHO)'
        : ratio <= 1.25
        ? '85th Percentile (ضمن الطبيعي الأعلى)'
        : '97th Percentile (زيادة وزن)';

    const bmi =
      h > 30 ? Math.round((w / Math.pow(h / 100, 2)) * 10) / 10 : undefined;

    return { percentile, bmi, expectedMedianW: Math.round(expectedMedianW * 10) / 10 };
  }, [pediatricsData.weightKg, pediatricsData.heightCm, pediatricsData.ageMonths]);

  const cycleVaccineStatus = (id: string) => {
    const order: PediatricVaccineRecord['status'][] = [
      'given',
      'due_now',
      'upcoming',
      'overdue',
    ];
    const nextList = vaccines.map((v) => {
      if (v.id !== id) return v;
      const nextStatus = order[(order.indexOf(v.status) + 1) % order.length];
      return {
        ...v,
        status: nextStatus,
        dateGiven:
          nextStatus === 'given'
            ? new Date().toISOString().split('T')[0]
            : undefined,
      };
    });
    onChangePediatricsData({
      ...pediatricsData,
      vaccineRecords: nextList,
    });
  };

  const toggleMilestone = (id: string) => {
    const next = milestones.map((m) =>
      m.id === id ? { ...m, achieved: !m.achieved } : m
    );
    onChangePediatricsData({
      ...pediatricsData,
      milestoneChecks: next,
    });
  };

  const handleShareCardWhatsApp = (card: PediatricVisualEducationCard) => {
    const msg =
      `🩺 *${clinicName}* — بطاقة تثقيف الأهل للطفل *${patientName}*\n` +
      `📌 *${card.titleAr}*\n\n` +
      card.keyStepsAr.map((s, idx) => `${idx + 1}. ${s}`).join('\n') +
      `\n\nمع تمنياتنا لطفلكم بالصحة والعافية 🌿`;
    const url = buildWhatsAppLink(patientPhone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handlePrintCard = (card: PediatricVisualEducationCard) => {
    const win = window.open('', '_blank', 'width=720,height=640');
    if (!win) return;
    win.document.write(`
      <html dir="rtl" lang="ar">
      <head><title>${card.titleAr}</title>
      <style>
        body { font-family: Tahoma, Arial, sans-serif; padding: 32px; color: #0f172a; }
        .box { border: 2px solid #0d9488; border-radius: 16px; padding: 24px; }
        h1 { color: #0f766e; font-size: 20px; margin-bottom: 8px; }
        .sub { color: #475569; font-size: 13px; margin-bottom: 20px; }
        li { margin-bottom: 12px; font-size: 15px; line-height: 1.7; }
      </style></head>
      <body>
        <div class="box">
          <h1>${clinicName} — ${card.titleAr}</h1>
          <div class="sub">اسم الطفل: <strong>${patientName}</strong> | التاريخ: ${new Date().toLocaleDateString('ar-IQ')}</div>
          <ol>${card.keyStepsAr.map((s) => `<li>${s}</li>`).join('')}</ol>
        </div>
        <script>window.onload = function(){ window.print(); }</script>
      </body></html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Baby className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-clinic-ink">
              {isAr
                ? 'منظومة طب الأطفال المتكاملة (WHO Growth & Parent Education)'
                : 'Integrated Pediatrics Suite (WHO Growth, Vaccines & Visual Handouts)'}
            </h3>
            <p className="text-xs text-clinic-secondary">
              {isAr
                ? 'مخططات النمو، جدول اللقاحات، التطور الحركي، وبطاقات التثقيف المرئي للأهل'
                : 'Growth percentiles, immunization tracker, milestones, and printable parent guides'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl bg-clinic-subtle p-1">
          {[
            { id: 'growth', icon: TrendingUp, ar: 'منحنى النمو والتطور', en: 'Growth & Milestones' },
            { id: 'vaccines', icon: Syringe, ar: 'جدول اللقاحات', en: 'Vaccines' },
            { id: 'education', icon: HeartHandshake, ar: 'بطاقات تثقيف الأهل', en: 'Visual Handouts' },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as typeof activeTab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{isAr ? t.ar : t.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Growth & Milestones */}
      {activeTab === 'growth' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm lg:col-span-6">
            <h4 className="text-sm font-bold text-clinic-ink">
              {isAr ? 'القياسات الجسمية للطفل (WHO Standards)' : 'Pediatric Anthropometrics'}
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                  {isAr ? 'العمر (بالأشهر)' : 'Age (Months)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={216}
                  value={pediatricsData.ageMonths ?? ''}
                  onChange={(e) =>
                    onChangePediatricsData({
                      ...pediatricsData,
                      ageMonths: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-sm font-bold text-clinic-ink outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                  {isAr ? 'الوزن (كغم)' : 'Weight (kg)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0.5}
                  max={120}
                  value={pediatricsData.weightKg ?? ''}
                  onChange={(e) =>
                    onChangePediatricsData({
                      ...pediatricsData,
                      weightKg: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-sm font-bold text-clinic-ink outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                  {isAr ? 'الطول (سم)' : 'Height / Length (cm)'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={30}
                  max={200}
                  value={pediatricsData.heightCm ?? ''}
                  onChange={(e) =>
                    onChangePediatricsData({
                      ...pediatricsData,
                      heightCm: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-sm font-bold text-clinic-ink outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                  {isAr ? 'محيط الرأس (سم)' : 'Head Circumference (cm)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={25}
                  max={65}
                  value={pediatricsData.headCircumferenceCm ?? ''}
                  onChange={(e) =>
                    onChangePediatricsData({
                      ...pediatricsData,
                      headCircumferenceCm: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-sm font-bold text-clinic-ink outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            {growthSummary && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                  {isAr ? 'تقييم منحنى النمو (WHO):' : 'WHO Growth Assessment:'}
                </div>
                <div className="mt-1 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                  {growthSummary.percentile}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-clinic-secondary">
                  <span>
                    {isAr
                      ? `الوزن المرجعي للعمر: ${growthSummary.expectedMedianW} كغم`
                      : `Median Weight for Age: ${growthSummary.expectedMedianW} kg`}
                  </span>
                  {growthSummary.bmi && <span>BMI: {growthSummary.bmi} kg/m²</span>}
                </div>
              </div>
            )}
          </div>

          {/* Developmental Milestones */}
          <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm lg:col-span-6">
            <h4 className="text-sm font-bold text-clinic-ink">
              {isAr
                ? 'تقييم التطور الحركي واللغوي (Developmental Milestones)'
                : 'Developmental Milestones Checklist'}
            </h4>
            <div className="space-y-2">
              {milestones.map((ms) => (
                <label
                  key={ms.id}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/50 px-3.5 py-2.5 transition hover:border-emerald-500/50"
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={ms.achieved}
                      onChange={() => toggleMilestone(ms.id)}
                      className="h-4 w-4 rounded border-clinic-border text-emerald-600"
                    />
                    <span className="text-xs font-semibold text-clinic-ink">
                      {isAr ? ms.labelAr : ms.labelEn}
                    </span>
                  </div>
                  <span className="rounded-full bg-clinic-card px-2 py-0.5 text-[10px] font-bold text-clinic-secondary">
                    {ms.ageMonths} {isAr ? 'شهر' : 'mo'}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Immunization Schedule */}
      {activeTab === 'vaccines' && (
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-bold text-clinic-ink">
              {isAr
                ? 'جدول اللقاحات الوطنية ومنظمة الصحة العالمية (اضغط لتغيير الحالة)'
                : 'National & WHO Immunization Schedule (Click to toggle status)'}
            </h4>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {vaccines.map((v) => {
              const badgeMap: Record<
                PediatricVaccineRecord['status'],
                { labelAr: string; labelEn: string; cls: string }
              > = {
                given: {
                  labelAr: '✓ مُعطى',
                  labelEn: '✓ Given',
                  cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
                },
                due_now: {
                  labelAr: 'مستحق الآن',
                  labelEn: 'Due Now',
                  cls: 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300',
                },
                upcoming: {
                  labelAr: 'قادم',
                  labelEn: 'Upcoming',
                  cls: 'bg-slate-500/10 text-clinic-secondary border-clinic-border',
                },
                overdue: {
                  labelAr: 'متأخر!',
                  labelEn: 'Overdue!',
                  cls: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300',
                },
              };
              const st = badgeMap[v.status];
              return (
                <button
                  key={v.id}
                  onClick={() => cycleVaccineStatus(v.id)}
                  className="flex items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/40 p-3.5 text-start transition hover:border-teal-600/40"
                >
                  <div>
                    <div className="text-xs font-bold text-clinic-ink">
                      {isAr ? v.nameAr : v.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-clinic-secondary">
                      {isAr
                        ? `العمر الموصى به: ${v.recommendedAgeMonths === 0 ? 'عند الولادة' : v.recommendedAgeMonths + ' أشهر'}`
                        : `Recommended: ${v.recommendedAgeMonths === 0 ? 'At Birth' : v.recommendedAgeMonths + ' months'}`}
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${st.cls}`}
                  >
                    {isAr ? st.labelAr : st.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Visual Parent Education Cards */}
      {activeTab === 'education' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {VISUAL_EDUCATION_CARDS.map((card) => (
            <div
              key={card.id}
              className="flex flex-col justify-between rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm"
            >
              <div>
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  {card.category === 'danger_signs' ? (
                    <AlertCircle className="h-5 w-5 text-rose-500" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5" />
                  )}
                  <h4 className="text-sm font-bold text-clinic-ink">
                    {isAr ? card.titleAr : card.titleEn}
                  </h4>
                </div>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-clinic-secondary">
                  {card.keyStepsAr.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-teal-600/15 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-clinic-border pt-3">
                <button
                  onClick={() => handlePrintCard(card)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:bg-clinic-card"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>{isAr ? 'طباعة للأهل' : 'Print Handout'}</span>
                </button>
                <button
                  onClick={() => handleShareCardWhatsApp(card)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isAr ? 'إرسال واتساب' : 'Send WhatsApp'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
