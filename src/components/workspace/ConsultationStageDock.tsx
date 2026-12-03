// src/components/workspace/ConsultationStageDock.tsx
'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FlaskConical,
  Forward,
  Microscope,
  Pill,
  ScanLine,
  Stethoscope,
  Syringe,
} from 'lucide-react';
import { ClinicalVisit, UiLanguage } from '@/types/logos';

/**
 * المعرّفات الثمانية لمراحل الاستشارة الطبية
 */
export type ConsultationStageId =
  | 'history'
  | 'examination'
  | 'procedures'
  | 'laboratory'
  | 'radiology'
  | 'histopathology'
  | 'prescription'
  | 'referral';

export interface ConsultationStageMeta {
  id: ConsultationStageId;
  stepNumber: number;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  shortEn: string;
  icon: React.ElementType;
}

/**
 * مصفوفة تعريف المراحل الثمانية بالترتيب السريري المعتمد
 */
export const CONSULTATION_STAGES: ConsultationStageMeta[] = [
  {
    id: 'history',
    stepNumber: 1,
    labelAr: 'القصة المرضية والعلامات الحيوية',
    labelEn: 'History & Vitals',
    shortAr: 'القصة والحيوية',
    shortEn: 'History',
    icon: ClipboardList,
  },
  {
    id: 'examination',
    stepNumber: 2,
    labelAr: 'الفحص السريري والتشخيص',
    labelEn: 'Clinical Examination',
    shortAr: 'الفحص',
    shortEn: 'Exam',
    icon: Stethoscope,
  },
  {
    id: 'procedures',
    stepNumber: 3,
    labelAr: 'الإجراءات التخصصية',
    labelEn: 'Special Procedures',
    shortAr: 'الإجراءات',
    shortEn: 'Procedures',
    icon: Syringe,
  },
  {
    id: 'laboratory',
    stepNumber: 4,
    labelAr: 'الفحوصات المختبرية',
    labelEn: 'Laboratory Orders',
    shortAr: 'المختبر',
    shortEn: 'Lab',
    icon: FlaskConical,
  },
  {
    id: 'radiology',
    stepNumber: 5,
    labelAr: 'الأشعة والسونار',
    labelEn: 'Radiology & Ultrasound',
    shortAr: 'الأشعة',
    shortEn: 'Radiology',
    icon: ScanLine,
  },
  {
    id: 'histopathology',
    stepNumber: 6,
    labelAr: 'الفحص النسيجي',
    labelEn: 'Histopathology',
    shortAr: 'النسيجي',
    shortEn: 'Pathology',
    icon: Microscope,
  },
  {
    id: 'prescription',
    stepNumber: 7,
    labelAr: 'الوصفة العلاجية',
    labelEn: 'Prescription (Rx)',
    shortAr: 'الوصفة',
    shortEn: 'Rx',
    icon: Pill,
  },
  {
    id: 'referral',
    stepNumber: 8,
    labelAr: 'ورقة التحويل الطبي',
    labelEn: 'Medical Referral',
    shortAr: 'التحويل',
    shortEn: 'Referral',
    icon: Forward,
  },
];

interface ConsultationStageDockProps {
  activeStage: ConsultationStageId;
  onSelectStage: (stage: ConsultationStageId) => void;
  activeVisit: ClinicalVisit;
  lang: UiLanguage;
  /** عدد طلبات الفحص النسيجي المضافة في الزيارة */
  histopathologyCount?: number;
  /** هل تم تعبئة بيانات التحويل الطبي */
  hasReferralData?: boolean;
}

export function ConsultationStageDock({
  activeStage,
  onSelectStage,
  activeVisit,
  lang,
  histopathologyCount = 0,
  hasReferralData = false,
}: ConsultationStageDockProps) {
  const isArabic = lang === 'ar';
  // مؤشر الأيقونة التي يمر فوقها الماوس حالياً لحساب درجة التكبير
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const activeIndex = CONSULTATION_STAGES.findIndex(
    (s) => s.id === activeStage
  );
  const currentStageMeta =
    CONSULTATION_STAGES[activeIndex] || CONSULTATION_STAGES[0];

  /**
   * التحقق مما إذا كانت المرحلة تحتوي على بيانات مدخلة لعرض مؤشر الإنجاز
   */
  const isStageCompleted = (stageId: ConsultationStageId): boolean => {
    const vitals = activeVisit.vitalSigns || {};
    const hasVitals = Object.values(vitals).some(
      (val) => typeof val === 'string' && val.trim().length > 0
    );

    switch (stageId) {
      case 'history':
        return Boolean(
          activeVisit.chiefComplaint?.trim() ||
            activeVisit.historyOfPresentIllness?.trim() ||
            hasVitals
        );
      case 'examination':
        return Boolean(
          activeVisit.examinationFindings?.trim() ||
            activeVisit.diagnosis?.trim()
        );
      case 'procedures':
        return (activeVisit.procedures || []).length > 0;
      case 'laboratory':
        return (activeVisit.diagnostics || []).some(
          (d) => d.type === 'lab' && !d.name.startsWith('[Histopathology]')
        );
      case 'radiology':
        return (activeVisit.diagnostics || []).some(
          (d) => d.type === 'radiology'
        );
      case 'histopathology':
        return (
          histopathologyCount > 0 ||
          (activeVisit.diagnostics || []).some((d) =>
            d.name.startsWith('[Histopathology]')
          )
        );
      case 'prescription':
        return (activeVisit.prescriptions || []).length > 0;
      case 'referral':
        return hasReferralData;
      default:
        return false;
    }
  };

  /**
   * حساب معامل التكبير (Scale) والارتفاع بناءً على بُعد الأيقونة عن مؤشر الماوس
   */
  const getMagnificationStyle = (index: number): React.CSSProperties => {
    if (hoveredIndex === null) {
      return {
        transform: 'scale(1) translateY(0px)',
      };
    }
    const distance = Math.abs(hoveredIndex - index);
    if (distance === 0) {
      return {
        transform: 'scale(1.32) translateY(-6px)',
        zIndex: 20,
      };
    }
    if (distance === 1) {
      return {
        transform: 'scale(1.14) translateY(-2px)',
        zIndex: 10,
      };
    }
    return {
      transform: 'scale(1) translateY(0px)',
      zIndex: 1,
    };
  };

  return (
    <div className="rounded-2xl border border-clinic-border bg-clinic-card px-4 py-3 shadow-clinical">
      {/* شريط الأيقونات التفاعلي المكبّر عند مرور الماوس */}
      <div
        onMouseLeave={() => setHoveredIndex(null)}
        className="flex flex-wrap items-end justify-center gap-2 sm:gap-3 pt-2 pb-1"
      >
        {CONSULTATION_STAGES.map((stage, idx) => {
          const IconComponent = stage.icon;
          const isActive = stage.id === activeStage;
          const completed = isStageCompleted(stage.id);

          return (
            <button
              key={stage.id}
              type="button"
              onMouseEnter={() => setHoveredIndex(idx)}
              onClick={() => onSelectStage(stage.id)}
              style={getMagnificationStyle(idx)}
              title={isArabic ? stage.labelAr : stage.labelEn}
              className="group relative flex flex-col items-center gap-1.5 px-1.5 py-1 transition-transform duration-200 ease-out focus:outline-none"
            >
              {/* شارة الإنجاز الخضراء */}
              {completed && (
                <span className="absolute -top-0.5 end-1 z-30 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xs">
                  <CheckCircle2 className="h-2.5 w-2.5" />
                </span>
              )}

              {/* مربع الأيقونة */}
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition-colors duration-200 ${
                  isActive
                    ? 'border-transparent bg-[var(--specialty-accent)] text-white shadow-md'
                    : completed
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-clinic-border bg-clinic-subtle text-clinic-secondary group-hover:border-[var(--specialty-accent)] group-hover:text-[var(--specialty-accent)]'
                }`}
              >
                <IconComponent className="h-5 w-5" />
              </div>

              {/* عنوان المرحلة المختصر */}
              <span
                className={`text-[11px] font-extrabold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'text-[var(--specialty-accent)]'
                    : 'text-clinic-secondary group-hover:text-clinic-ink'
                }`}
              >
                {stage.stepNumber}.{' '}
                {isArabic ? stage.shortAr : stage.shortEn}
              </span>
            </button>
          );
        })}
      </div>

      {/* شريط عنوان المرحلة الحالية */}
      <div className="mt-2.5 flex items-center justify-between border-t border-clinic-border pt-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-[var(--specialty-accent)]/15 px-2.5 py-1 font-mono text-[11px] font-black text-[var(--specialty-accent)]">
            {currentStageMeta.stepNumber} / {CONSULTATION_STAGES.length}
          </span>
          <span className="font-extrabold text-clinic-ink">
            {isArabic ? currentStageMeta.labelAr : currentStageMeta.labelEn}
          </span>
        </div>

        <span className="hidden text-[11px] text-clinic-secondary sm:inline">
          {isArabic
            ? 'مرّر الفأرة للتكبير أو انقر للانتقال المباشر'
            : 'Hover to magnify or click to jump'}
        </span>
      </div>
    </div>
  );
}

/**
 * شريط أزرار التنقل السفلي (المرحلة السابقة / المرحلة التالية)
 */
interface StageNavigationFooterProps {
  activeStage: ConsultationStageId;
  onSelectStage: (stage: ConsultationStageId) => void;
  lang: UiLanguage;
  /** مكان مخصص لإضافة أزرار الطباعة السياقية بجانب أزرار التنقل */
  contextualPrintSlot?: React.ReactNode;
}

export function StageNavigationFooter({
  activeStage,
  onSelectStage,
  lang,
  contextualPrintSlot,
}: StageNavigationFooterProps) {
  const isArabic = lang === 'ar';
  const currentIndex = CONSULTATION_STAGES.findIndex(
    (s) => s.id === activeStage
  );

  const prevStage =
    currentIndex > 0 ? CONSULTATION_STAGES[currentIndex - 1] : null;
  const nextStage =
    currentIndex < CONSULTATION_STAGES.length - 1
      ? CONSULTATION_STAGES[currentIndex + 1]
      : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card px-4 py-3 shadow-clinical">
      {/* زر المرحلة السابقة */}
      <div>
        {prevStage ? (
          <button
            type="button"
            onClick={() => onSelectStage(prevStage.id)}
            className="inline-flex items-center gap-2 rounded-xl border border-clinic-border bg-clinic-subtle px-4 py-2 text-xs font-extrabold text-clinic-ink transition hover:border-[var(--specialty-accent)] hover:text-[var(--specialty-accent)]"
          >
            {isArabic ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
            <span>
              {isArabic
                ? `السابق: ${prevStage.shortAr}`
                : `Previous: ${prevStage.shortEn}`}
            </span>
          </button>
        ) : (
          <span className="text-xs font-semibold text-clinic-muted">
            {isArabic ? 'بداية الاستشارة' : 'Start of Consultation'}
          </span>
        )}
      </div>

      {/* منطقة أزرار الطباعة السياقية التراكمية */}
      {contextualPrintSlot && (
        <div className="flex flex-wrap items-center gap-2">
          {contextualPrintSlot}
        </div>
      )}

      {/* زر المرحلة التالية */}
      <div>
        {nextStage ? (
          <button
            type="button"
            onClick={() => onSelectStage(nextStage.id)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--specialty-accent)] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90"
          >
            <span>
              {isArabic
                ? `التالي: ${nextStage.shortAr}`
                : `Next: ${nextStage.shortEn}`}
            </span>
            {isArabic ? (
              <ChevronLeft className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        ) : (
          <span className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
            {isArabic ? 'المرحلة الختامية (8/8)' : 'Final Stage (8/8)'}
          </span>
        )}
      </div>
    </div>
  );
}
