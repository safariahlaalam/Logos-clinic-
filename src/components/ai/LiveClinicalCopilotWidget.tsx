// src/components/ai/LiveClinicalCopilotWidget.tsx
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ClinicalVisit, PatientRecord, UiLanguage } from '@/types/logos';

export type CopilotAlertLevel = 'normal' | 'suggestion' | 'warning' | 'danger';

export interface CopilotInsight {
  id: string;
  level: CopilotAlertLevel;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
}

interface LiveClinicalCopilotWidgetProps {
  activeVisit: ClinicalVisit;
  activePatient: PatientRecord | null;
  lang: UiLanguage;
  /** النص الجاري كتابته حالياً في أي خانة من خانات الفحص أو الوصفة */
  liveTypingText?: string;
}

export default function LiveClinicalCopilotWidget({
  activeVisit,
  activePatient,
  lang,
  liveTypingText = '',
}: LiveClinicalCopilotWidgetProps) {
  const isArabic = lang === 'ar';
  const [expanded, setExpanded] = useState(false);

  const insights = useMemo<CopilotInsight[]>(() => {
    const list: CopilotInsight[] = [];
    const allergies = (activePatient?.allergies || []).map((a) => a.toLowerCase());
    const vitals = activeVisit.vitalSigns || {};

    // 1. فحص ضغط الدم الحي أثناء الكتابة
    if (vitals.bp && vitals.bp.includes('/')) {
      const [sbpRaw, dbpRaw] = vitals.bp.split('/');
      const sbp = Number(sbpRaw?.trim());
      const dbp = Number(dbpRaw?.trim());
      if (sbp >= 180 || dbp >= 110) {
        list.push({
          id: 'bp-crisis',
          level: 'danger',
          titleAr: `تنبيه حرج: ارتفاع ضغط دم شديد (${vitals.bp})`,
          titleEn: `Critical Alert: Hypertensive Urgency/Emergency (${vitals.bp})`,
          detailAr:
            'يرجى تقييم أعراض تلف الأعضاء المستهدفة (ألم صدر، صداع شديد، اضطراب رؤية) وإعادة قياس الضغط بعد 5 دقائق.',
          detailEn:
            'Assess for end-organ damage symptoms and repeat BP measurement after 5 minutes of rest.',
        });
      } else if (sbp >= 140 || dbp >= 90) {
        list.push({
          id: 'bp-elevated',
          level: 'warning',
          titleAr: `ملاحظة سريرية: ضغط الدم مرتفع (${vitals.bp})`,
          titleEn: `Clinical Note: Elevated Blood Pressure (${vitals.bp})`,
          detailAr:
            'يُنصح بمقارنة القراءة مع القراءات السابقة للمريض والتحقق من التزامه بالعلاج الخافض للضغط.',
          detailEn: 'Compare with baseline readings and verify antihypertensive adherence.',
        });
      }
    }

    // 2. فحص الأكسجة والحرارة والسكر
    const spo2 = Number(vitals.spo2);
    if (vitals.spo2 && !Number.isNaN(spo2) && spo2 < 92) {
      list.push({
        id: 'low-spo2',
        level: 'danger',
        titleAr: `انخفاض تشبع الأوكسجين SpO₂ (${spo2}%)`,
        titleEn: `Hypoxemia Alert: SpO₂ (${spo2}%)`,
        detailAr: 'يستدعي تقييم مجرى التنفس وإعطاء أوكسجين تكميلي فوراً.',
        detailEn: 'Evaluate airway immediately and consider supplemental oxygen.',
      });
    }

    const rbs = Number(vitals.rbs);
    if (vitals.rbs && !Number.isNaN(rbs)) {
      if (rbs < 65) {
        list.push({
          id: 'hypoglycemia',
          level: 'danger',
          titleAr: `هبوط سكر الدم الحاد (${rbs} mg/dL)`,
          titleEn: `Severe Hypoglycemia (${rbs} mg/dL)`,
          detailAr: 'يلزم تصحيح مستوى السكر فوراً قبل مغادرة المريض.',
          detailEn: 'Immediate glucose correction required.',
        });
      } else if (rbs >= 250) {
        list.push({
          id: 'hyperglycemia',
          level: 'warning',
          titleAr: `ارتفاع سكر الدم (${rbs} mg/dL)`,
          titleEn: `Hyperglycemia (${rbs} mg/dL)`,
          detailAr: 'يُقترح طلب فحص HbA1c وفحص الكيتونات إذا وجدت أعراض حادة.',
          detailEn: 'Consider HbA1c and ketone screening if symptomatic.',
        });
      }
    }

    // 3. فحص تعارض الأدوية أو النص المكتوب حالياً مع حساسية المريض
    const combinedMedicationText = [
      liveTypingText,
      ...activeVisit.prescriptions.map((r) => `${r.drugName} ${r.genericName || ''}`),
    ]
      .join(' ')
      .toLowerCase();

    if (
      allergies.some((a) => a.includes('penicillin') || a.includes('بنسلين')) &&
      (combinedMedicationText.includes('amox') ||
        combinedMedicationText.includes('augmentin') ||
        combinedMedicationText.includes('ampicillin') ||
        combinedMedicationText.includes('penicillin'))
    ) {
      list.push({
        id: 'allergy-penicillin',
        level: 'danger',
        titleAr: 'تحذير حساسية دوائية خطير (Penicillin)!',
        titleEn: 'CRITICAL DRUG ALLERGY ALERT (Penicillin)!',
        detailAr:
          'المريض لديه حساسية مسجلة للبنسلين. تجنّب مشتقات البنسلين واستبدلها بمجموعة Macrolides أو بديل آمن.',
        detailEn:
          'Patient has documented Penicillin allergy. Avoid beta-lactams and select a safe alternative.',
      });
    }

    // 4. اقتراحات سريرية ذكية أثناء الكتابة في الشكوى أو القصة المرضية
    const clinicalCorpus = [
      liveTypingText,
      activeVisit.chiefComplaint,
      activeVisit.historyOfPresentIllness,
      activeVisit.diagnosis,
    ]
      .join(' ')
      .toLowerCase();

    if (
      clinicalCorpus.includes('chest pain') ||
      clinicalCorpus.includes('ألم صدر') ||
      clinicalCorpus.includes('الم صدر')
    ) {
      list.push({
        id: 'sug-chest-pain',
        level: 'suggestion',
        titleAr: 'اقتراح سريري: بروتوكول ألم الصدر',
        titleEn: 'Clinical Suggestion: Chest Pain Protocol',
        detailAr:
          'يُقترح إجراء تخطيط قلب 12-Lead ECG فوراً وطلب Troponin لاستبعاد المتلازمة التاجية الحادة.',
        detailEn: 'Recommend immediate 12-Lead ECG and Troponin to rule out ACS.',
      });
    } else if (
      clinicalCorpus.includes('headache') ||
      clinicalCorpus.includes('صداع')
    ) {
      list.push({
        id: 'sug-headache',
        level: 'suggestion',
        titleAr: 'نصيحة توثيق: تحري علامات الخطر للصداع (Red Flags)',
        titleEn: 'Documentation Tip: Headache Red Flags',
        detailAr:
          'تأكد من توثيق عدم وجود تيبس رقبة، اضطراب رؤية، أو ضعف عصبي بؤري.',
        detailEn: 'Document absence of neck stiffness, visual changes, or focal deficits.',
      });
    }

    // 5. الحالة الافتراضية المستقرة
    if (list.length === 0) {
      list.push({
        id: 'copilot-ready',
        level: 'normal',
        titleAr: 'المساعد السريري الذكي نشط ويراقب الجلسة',
        titleEn: 'Clinical AI Copilot Active & Monitoring',
        detailAr:
          'يقوم المساعد بفحص تعارضات الأدوية والحساسية والعلامات الحيوية تلقائياً أثناء كتابتك.',
        detailEn:
          'Continuously checking drug interactions, allergies, and vitals as you type.',
      });
    }

    return list;
  }, [activeVisit, activePatient, liveTypingText]);

  // أعلى مستوى تنبيه حالي يحدد لون وحركة المساعد
  const highestLevel: CopilotAlertLevel = useMemo(() => {
    if (insights.some((i) => i.level === 'danger')) return 'danger';
    if (insights.some((i) => i.level === 'warning')) return 'warning';
    if (insights.some((i) => i.level === 'suggestion')) return 'suggestion';
    return 'normal';
  }, [insights]);

  // فتح البطاقة تلقائياً عند وجود تحذير حرج
  useEffect(() => {
    if (highestLevel === 'danger') {
      setExpanded(true);
    }
  }, [highestLevel]);

  const themeMap: Record<
    CopilotAlertLevel,
    {
      orbClass: string;
      borderClass: string;
      badgeBg: string;
      icon: React.ElementType;
    }
  > = {
    danger: {
      orbClass: 'bg-rose-600 text-white shadow-copilot-danger animate-copilot-danger-pulse',
      borderClass: 'border-[color-mix(in_srgb,var(--alert-critical)_60%,transparent)] bg-rose-950/95 text-rose-50',
      badgeBg: 'bg-[var(--alert-danger-soft)] text-rose-200',
      icon: AlertOctagon,
    },
    warning: {
      orbClass: 'bg-amber-500 text-slate-950 shadow-lg animate-copilot-wave',
      borderClass: 'border-[color-mix(in_srgb,var(--alert-warning)_50%,transparent)] bg-slate-900/95 text-amber-50',
      badgeBg: 'bg-[var(--alert-warning-soft)] text-amber-300',
      icon: AlertTriangle,
    },
    suggestion: {
      orbClass: 'bg-indigo-600 text-white shadow-lg animate-copilot-breathe',
      borderClass: 'border-indigo-500/50 bg-slate-900/95 text-indigo-50',
      badgeBg: 'bg-indigo-500/20 text-indigo-300',
      icon: Lightbulb,
    },
    normal: {
      orbClass: 'bg-[var(--specialty-accent)] text-white shadow-copilot-orb animate-copilot-breathe',
      borderClass: 'border-clinic-border bg-clinic-card/95 text-clinic-ink',
      badgeBg: 'bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-[var(--clinic-accent)]',
      icon: ShieldCheck,
    },
  };

  const activeTheme = themeMap[highestLevel];
  const primaryInsight = insights[0];
  const StatusIcon = activeTheme.icon;

  return (
    <div className="no-print fixed bottom-4 end-4 z-40 flex flex-col items-end gap-2">
      {/* البطاقة التفاعلية المنبثقة */}
      {expanded && (
        <div
          className={`w-[330px] sm:w-[370px] rounded-2xl border p-4 shadow-2xl backdrop-blur-md transition-all duration-200 animate-fade-slide-up ${activeTheme.borderClass}`}
        >
          <div className="mb-2.5 flex items-center justify-between border-b border-current/15 pb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span className="text-xs font-extrabold">
                {isArabic ? 'LOGOS Clinical AI Copilot' : 'LOGOS Clinical AI Copilot'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="rounded-lg p-1 opacity-75 hover:opacity-100"
              aria-label="Collapse Copilot"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-60 space-y-2.5 overflow-y-auto">
            {insights.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-current/15 bg-black/10 p-2.5 text-xs"
              >
                <div className="font-extrabold">
                  {isArabic ? item.titleAr : item.titleEn}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed opacity-90">
                  {isArabic ? item.detailAr : item.detailEn}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* الشريط العائم الدائم التفاعلي */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className={`flex items-center gap-2.5 rounded-full px-4 py-2.5 text-xs font-extrabold transition-all duration-300 ${activeTheme.orbClass}`}
      >
        <StatusIcon className="h-4 w-4 shrink-0" />
        <span className="max-w-[210px] truncate">
          {isArabic ? primaryInsight.titleAr : primaryInsight.titleEn}
        </span>
        {insights.length > 1 && (
          <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">
            {insights.length}
          </span>
        )}
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 opacity-80" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 opacity-80" />
        )}
      </button>
    </div>
  );
}
