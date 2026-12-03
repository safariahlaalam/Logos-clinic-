// src/components/workspace/ReferralAndPrintBar.tsx
'use client';

import React from 'react';
import {
  AlertCircle,
  Building2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Forward,
  Printer,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  PrintDocumentMode,
  UiLanguage,
} from '@/types/logos';
import { ConsultationStageId } from './ConsultationStageDock';

/**
 * هيكل بيانات ورقة التحويل الطبي
 */
export interface MedicalReferralData {
  referredToFacility: string; // اسم المستشفى أو المركز الطبي
  referredToDoctorOrDept: string; // اسم الطبيب أو القسم التخصصي
  urgency: 'routine' | 'urgent' | 'emergency'; // درجة الاستعجال
  reasonForReferral: string; // سبب التحويل
  clinicalSummary: string; // الملخص السريري والعلامات الحيوية
  treatmentsGiven: string; // العلاجات أو الإسعافات الأولية المعطاة
}

export const EMPTY_REFERRAL_DATA: MedicalReferralData = {
  referredToFacility: '',
  referredToDoctorOrDept: '',
  urgency: 'routine',
  reasonForReferral: '',
  clinicalSummary: '',
  treatmentsGiven: '',
};

/**
 * دالة مساعدة لفتح نافذة طباعة رسمية منسقة بترويسة العيادة
 */
function openFormattedPrintWindow(htmlBody: string, documentTitle: string) {
  if (typeof window === 'undefined') return;
  const printWin = window.open('', '_blank', 'width=860,height=960');
  if (!printWin) {
    alert('يرجى السماح بالنوافذ المنبثقة (Pop-ups) في المتصفح لإتمام الطباعة.');
    return;
  }

  printWin.document.open();
  printWin.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${documentTitle}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
    body { margin: 0; padding: 0; color: #0f172a; background: #fff; line-height: 1.6; }
    .sheet { border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 20px 24px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0d9488; padding-bottom: 12px; margin-bottom: 16px; }
    .clinic-ar { font-size: 20px; font-weight: 800; color: #0f766e; margin: 0; }
    .doc-ar { font-size: 14px; font-weight: 700; color: #334155; margin: 2px 0 0; }
    .header-en { text-align: left; direction: ltr; }
    .clinic-en { font-size: 16px; font-weight: 800; color: #0f766e; margin: 0; }
    .doc-en { font-size: 12px; font-weight: 600; color: #475569; margin: 2px 0 0; }
    .badge-title { text-align: center; background: #f0fdfa; border: 1px solid #99f6e4; color: #0f766e; font-weight: 800; font-size: 15px; padding: 6px 14px; border-radius: 8px; margin-bottom: 14px; }
    .patient-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; font-size: 12px; margin-bottom: 16px; }
    .section { margin-bottom: 12px; }
    .section-title { font-size: 13px; font-weight: 800; color: #0f766e; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; margin-bottom: 6px; }
    .section-box { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 12px; font-size: 13px; white-space: pre-wrap; }
    .vitals-line { font-family: monospace; font-size: 12px; background: #f1f5f9; padding: 6px 10px; border-radius: 6px; margin-bottom: 12px; direction: ltr; text-align: left; }
    .urgency-pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 800; }
    .urg-routine { background: #e0f2fe; color: #0369a1; }
    .urg-urgent { background: #fef3c7; color: #b45309; }
    .urg-emergency { background: #fee2e2; color: #b91c1c; }
    .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 28px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 12px; color: #475569; }
    .sig-box { text-align: center; min-width: 180px; }
    .sig-line { border-top: 1px solid #64748b; margin-top: 32px; padding-top: 4px; font-weight: 700; color: #0f172a; }
    @media print { .sheet { border: none; padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    ${htmlBody}
  </div>
  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`);
  printWin.document.close();
}

/**
 * بناء HTML ترويسة العيادة وبيانات المريض المشتركة
 */
function buildClinicAndPatientHeaderHtml(
  clinicSettings: ClinicSettings,
  visit: ClinicalVisit,
  documentBadgeTitle: string
): string {
  const genderLabel = visit.patientGender === 'male' ? 'ذكر / Male' : 'أنثى / Female';
  return `
    <div class="header">
      <div>
        <h1 class="clinic-ar">${clinicSettings.clinicName}</h1>
        <p class="doc-ar">${clinicSettings.doctorTitle || 'د.'} ${clinicSettings.doctorName}</p>
        <p style="font-size:11px;color:#64748b;margin:2px 0 0;">${clinicSettings.address || ''} • ${clinicSettings.phone || ''}</p>
      </div>
      <div class="header-en">
        <h2 class="clinic-en">${clinicSettings.clinicNameEn || 'LOGOS Specialty Clinic'}</h2>
        <p class="doc-en">${clinicSettings.doctorTitleEn || 'Dr.'} ${clinicSettings.doctorNameEn || ''}</p>
      </div>
    </div>

    <div class="badge-title">${documentBadgeTitle}</div>

    <div class="patient-grid">
      <div><strong>اسم المريض:</strong> ${visit.patientName}</div>
      <div><strong>العمر:</strong> ${visit.patientAge} سنة</div>
      <div><strong>الجنس:</strong> ${genderLabel}</div>
      <div><strong>التاريخ:</strong> ${visit.visitDate}</div>
    </div>
  `;
}

/**
 * طباعة ورقة المعاينة السريرية (Consultation Summary)
 */
export function printConsultationPreviewSheet(
  clinicSettings: ClinicSettings,
  visit: ClinicalVisit
) {
  const v = visit.vitalSigns || {};
  const vitalsSummary = [
    v.bp ? `BP: ${v.bp}` : '',
    v.hr ? `HR: ${v.hr} bpm` : '',
    v.temp ? `Temp: ${v.temp} °C` : '',
    v.spo2 ? `SpO2: ${v.spo2}%` : '',
    v.rbs ? `RBS: ${v.rbs} mg/dL` : '',
    v.weight ? `Wt: ${v.weight} kg` : '',
  ]
    .filter(Boolean)
    .join('  |  ');

  const diagnosticsList = (visit.diagnostics || [])
    .map((d) => `• [${d.type === 'lab' ? 'مختبر' : 'أشعة'}] ${d.name}`)
    .join('\n');

  const proceduresList = (visit.procedures || [])
    .map((p) => `• ${p.name}`)
    .join('\n');

  const headerHtml = buildClinicAndPatientHeaderHtml(
    clinicSettings,
    visit,
    'ورقة معاينة سريرية — Clinical Consultation Summary'
  );

  const bodyHtml = `
    ${headerHtml}
    ${vitalsSummary ? `<div class="vitals-line"><strong>Vital Signs:</strong> ${vitalsSummary}</div>` : ''}

    ${
      visit.chiefComplaint
        ? `<div class="section"><div class="section-title">الشكوى الرئيسية (Chief Complaint)</div><div class="section-box">${visit.chiefComplaint}</div></div>`
        : ''
    }
    ${
      visit.historyOfPresentIllness
        ? `<div class="section"><div class="section-title">القصة المرضية (History of Present Illness)</div><div class="section-box">${visit.historyOfPresentIllness}</div></div>`
        : ''
    }
    ${
      visit.examinationFindings
        ? `<div class="section"><div class="section-title">نتائج الفحص السريري (Clinical Examination)</div><div class="section-box">${visit.examinationFindings}</div></div>`
        : ''
    }
    ${
      visit.diagnosis
        ? `<div class="section"><div class="section-title">التشخيص (Diagnosis)</div><div class="section-box"><strong>${visit.diagnosis}</strong></div></div>`
        : ''
    }
    ${
      proceduresList
        ? `<div class="section"><div class="section-title">الإجراءات التخصصية المنفّذة (Procedures)</div><div class="section-box">${proceduresList}</div></div>`
        : ''
    }
    ${
      diagnosticsList
        ? `<div class="section"><div class="section-title">الفحوصات المطلوبة (Diagnostics & Orders)</div><div class="section-box">${diagnosticsList}</div></div>`
        : ''
    }

    <div class="footer">
      <div>تاريخ الطباعة: ${new Date().toLocaleDateString('ar-IQ')}</div>
      <div class="sig-box">
        <div class="sig-line">توقيع وختم الطبيب<br/>${clinicSettings.doctorTitle || 'د.'} ${clinicSettings.doctorName}</div>
      </div>
    </div>
  `;

  openFormattedPrintWindow(bodyHtml, `معاينة - ${visit.patientName}`);
}

/**
 * طباعة ورقة التحويل الطبي الرسمية (Medical Referral Letter)
 */
export function printMedicalReferralSheet(
  clinicSettings: ClinicSettings,
  visit: ClinicalVisit,
  referral: MedicalReferralData
) {
  const urgencyBadgeMap: Record<
    MedicalReferralData['urgency'],
    { label: string; cls: string }
  > = {
    routine: { label: 'تحويل اعتيادي — Routine Referral', cls: 'urg-routine' },
    urgent: { label: 'تحويل مستعجل — Urgent Referral', cls: 'urg-urgent' },
    emergency: { label: 'حالة طارئة جداً — Emergency Referral', cls: 'urg-emergency' },
  };

  const urg = urgencyBadgeMap[referral.urgency];
  const headerHtml = buildClinicAndPatientHeaderHtml(
    clinicSettings,
    visit,
    'ورقة تحويل طبي رسمية — Official Medical Referral Form'
  );

  const bodyHtml = `
    ${headerHtml}
    <div style="margin-bottom:12px;">
      <span class="urgency-pill ${urg.cls}">${urg.label}</span>
    </div>

    <div class="section">
      <div class="section-title">الجهة المحوّل إليها (Referred To)</div>
      <div class="section-box">
        <strong>المؤسسة / المستشفى:</strong> ${referral.referredToFacility || 'السيد مدير المستشفى / المركز التخصصي المحترم'}<br/>
        <strong>القسم / الطبيب الاستشاري:</strong> ${referral.referredToDoctorOrDept || 'الطبيب المختص المناوب'}
      </div>
    </div>

    <div class="section">
      <div class="section-title">سبب التحويل والتشخيص المبدئي (Reason for Referral & Diagnosis)</div>
      <div class="section-box">${referral.reasonForReferral || visit.diagnosis || 'يرجى التفضل بتقييم الحالة وإجراء اللازم.'}</div>
    </div>

    <div class="section">
      <div class="section-title">الملخص السريري ونتائج الفحص (Clinical Summary & Findings)</div>
      <div class="section-box">${referral.clinicalSummary || visit.examinationFindings || visit.chiefComplaint || '-'}</div>
    </div>

    ${
      referral.treatmentsGiven
        ? `<div class="section"><div class="section-title">العلاجات والإجراءات المقدمة في العيادة (Treatments Given)</div><div class="section-box">${referral.treatmentsGiven}</div></div>`
        : ''
    }

    <div class="footer">
      <div>نرجو إعلامنا بنتائج الفحص والتوصيات العلاجية للمتابعة.</div>
      <div class="sig-box">
        <div class="sig-line">توقيع وختم الطبيب المحوِّل<br/>${clinicSettings.doctorTitle || 'د.'} ${clinicSettings.doctorName}</div>
      </div>
    </div>
  `;

  openFormattedPrintWindow(bodyHtml, `تحويل طبي - ${visit.patientName}`);
}

// ============================================================================
// 1. شريط أزرار الطباعة التراكمية السياقية (Contextual Cumulative Print Bar)
// ============================================================================
interface ContextualCumulativePrintBarProps {
  activeStage: ConsultationStageId;
  activeVisit: ClinicalVisit;
  clinicSettings: ClinicSettings;
  referralData: MedicalReferralData;
  lang: UiLanguage;
  onOpenPrintModal: (mode: PrintDocumentMode) => void;
}

export function ContextualCumulativePrintBar({
  activeStage,
  activeVisit,
  clinicSettings,
  referralData,
  lang,
  onOpenPrintModal,
}: ContextualCumulativePrintBarProps) {
  const isArabic = lang === 'ar';

  // هل توجد بيانات كافية لتفعيل زر التقرير الشامل التراكمي؟
  const hasReportContent = Boolean(
    activeVisit.diagnosis?.trim() ||
      activeVisit.examinationFindings?.trim() ||
      (activeVisit.diagnostics || []).length > 0 ||
      (activeVisit.procedures || []).length > 0 ||
      (activeVisit.prescriptions || []).length > 0
  );

  // هل وصل الطبيب إلى مرحلة الوصفة أو التحويل أو أضاف أدوية؟
  const showPrescriptionPrint =
    activeStage === 'prescription' ||
    activeStage === 'referral' ||
    (activeVisit.prescriptions || []).length > 0;

  // هل وصل الطبيب إلى مرحلة التحويل أو أدخل بيانات تحويل؟
  const showReferralPrint =
    activeStage === 'referral' ||
    Boolean(
      referralData.referredToFacility.trim() ||
        referralData.reasonForReferral.trim()
    );

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {/* 1. زر طباعة معاينة: متاح دائماً في جميع المراحل */}
      <button
        type="button"
        onClick={() =>
          printConsultationPreviewSheet(clinicSettings, activeVisit)
        }
        className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-extrabold text-clinic-ink transition hover:border-[var(--specialty-accent)] hover:text-[var(--specialty-accent)]"
      >
        <ClipboardCheck className="h-3.5 w-3.5 text-[var(--specialty-accent)]" />
        <span>{isArabic ? 'طباعة معاينة' : 'Print Summary'}</span>
      </button>

      {/* 2. زر طباعة تقرير A4: يظهر تراكمياً عند وجود تشخيص أو فحوصات أو من المرحلة 2 فصاعداً */}
      {(hasReportContent || activeStage !== 'history') && (
        <button
          type="button"
          onClick={() => onOpenPrintModal('full_report_with_rx')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--specialty-accent)]/40 bg-[var(--specialty-accent)]/10 px-3 py-2 text-xs font-extrabold text-[var(--specialty-accent)] transition hover:bg-[var(--specialty-accent)]/20"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>{isArabic ? 'طباعة تقرير' : 'Print Report'}</span>
        </button>
      )}

      {/* 3. زر طباعة الوصفة A5: يظهر تراكمياً عند الوصول لمرحلة الوصفة أو إضافة أدوية */}
      {showPrescriptionPrint && (
        <button
          type="button"
          onClick={() => onOpenPrintModal('prescription_only')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--specialty-accent)] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>{isArabic ? 'طباعة الوصفة' : 'Print Rx'}</span>
        </button>
      )}

      {/* 4. زر طباعة ورقة التحويل: يظهر تراكمياً في مرحلة التحويل */}
      {showReferralPrint && (
        <button
          type="button"
          onClick={() =>
            printMedicalReferralSheet(clinicSettings, activeVisit, referralData)
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Forward className="h-3.5 w-3.5" />
          <span>{isArabic ? 'طباعة ورقة التحويل' : 'Print Referral'}</span>
        </button>
      )}
    </div>
  );
}

// ============================================================================
// 2. لوحة إعداد ورقة التحويل الطبي (Medical Referral Panel - Stage 8)
// ============================================================================
interface MedicalReferralPanelProps {
  referralData: MedicalReferralData;
  onChangeReferral: (patch: Partial<MedicalReferralData>) => void;
  activeVisit: ClinicalVisit;
  activePatient: PatientRecord | null;
  clinicSettings: ClinicSettings;
  lang: UiLanguage;
}

export function MedicalReferralPanel({
  referralData,
  onChangeReferral,
  activeVisit,
  activePatient,
  clinicSettings,
  lang,
}: MedicalReferralPanelProps) {
  const isArabic = lang === 'ar';

  /**
   * تعبئة تلقائية ذكية لورقة التحويل من بيانات الزيارة الحالية
   */
  const handleAutoPopulateFromVisit = () => {
    const v = activeVisit.vitalSigns || {};
    const vitalsText = [
      v.bp ? `BP: ${v.bp}` : '',
      v.hr ? `HR: ${v.hr}` : '',
      v.temp ? `Temp: ${v.temp}` : '',
      v.spo2 ? `SpO2: ${v.spo2}%` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const allergiesText = activePatient?.allergies?.length
      ? `الحساسية الدوائية: ${activePatient.allergies.join('، ')}`
      : '';

    const summaryLines = [
      activeVisit.chiefComplaint
        ? `الشكوى الرئيسية: ${activeVisit.chiefComplaint}`
        : '',
      vitalsText ? `العلامات الحيوية: ${vitalsText}` : '',
      activeVisit.examinationFindings
        ? `الفحص السريري: ${activeVisit.examinationFindings}`
        : '',
      allergiesText,
    ]
      .filter(Boolean)
      .join('\n');

    const medsText = (activeVisit.prescriptions || [])
      .map((rx) => `${rx.drugName} (${rx.dosage})`)
      .join('، ');

    onChangeReferral({
      reasonForReferral:
        referralData.reasonForReferral ||
        activeVisit.diagnosis ||
        activeVisit.chiefComplaint ||
        '',
      clinicalSummary: summaryLines,
      treatmentsGiven: referralData.treatmentsGiven || medsText,
    });
  };

  return (
    <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-400">
            <Forward className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-clinic-ink">
              {isArabic
                ? 'إعداد ورقة التحويل الطبي (Medical Referral Sheet)'
                : 'Medical Referral Letter Builder'}
            </h3>
            <p className="text-[11px] text-clinic-secondary">
              {isArabic
                ? 'تحويل المريض إلى مستشفى تخصصي أو طبيب استشاري مع ملخص حالته'
                : 'Refer patient to a specialist or hospital with clinical summary'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoPopulateFromVisit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-[var(--specialty-accent)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--specialty-accent)]" />
            <span>
              {isArabic
                ? 'تعبئة تلقائية من الفحص الحالي'
                : 'Auto-Fill from Visit'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              printMedicalReferralSheet(
                clinicSettings,
                activeVisit,
                referralData
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-indigo-700"
          >
            <Printer className="h-4 w-4" />
            <span>
              {isArabic ? 'طباعة ورقة التحويل' : 'Print Referral Sheet'}
            </span>
          </button>
        </div>
      </div>

      {/* الحقول الأساسية للتحويل */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-clinic-secondary">
            <Building2 className="h-3.5 w-3.5 text-indigo-500" />
            <span>
              {isArabic
                ? 'المستشفى أو المركز المحوّل إليه'
                : 'Referred To Facility / Hospital'}
            </span>
          </label>
          <input
            type="text"
            value={referralData.referredToFacility}
            onChange={(e) =>
              onChangeReferral({ referredToFacility: e.target.value })
            }
            placeholder={
              isArabic
                ? 'مثال: مستشفى بغداد التعليمي / مركز القلب التخصصي...'
                : 'e.g. Teaching Hospital / Cardiac Center...'
            }
            className="logos-input w-full"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-clinic-secondary">
            <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
            <span>
              {isArabic
                ? 'القسم أو الطبيب الاستشاري'
                : 'Department / Specialist Doctor'}
            </span>
          </label>
          <input
            type="text"
            value={referralData.referredToDoctorOrDept}
            onChange={(e) =>
              onChangeReferral({ referredToDoctorOrDept: e.target.value })
            }
            placeholder={
              isArabic
                ? 'مثال: استشارية الجراحة العامة / د. فلان...'
                : 'e.g. General Surgery / Dr. Name...'
            }
            className="logos-input w-full"
          />
        </div>
      </div>

      {/* درجة الاستعجال */}
      <div>
        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-clinic-secondary">
          <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
          <span>{isArabic ? 'درجة الاستعجال' : 'Referral Urgency'}</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {(
            [
              {
                id: 'routine',
                labelAr: 'اعتيادي (Routine)',
                labelEn: 'Routine',
                activeCls: 'bg-sky-600 text-white border-sky-600',
              },
              {
                id: 'urgent',
                labelAr: 'مستعجل (Urgent)',
                labelEn: 'Urgent',
                activeCls: 'bg-amber-600 text-white border-amber-600',
              },
              {
                id: 'emergency',
                labelAr: 'طارئ جداً (Emergency)',
                labelEn: 'Emergency',
                activeCls: 'bg-rose-600 text-white border-rose-600',
              },
            ] as const
          ).map((item) => {
            const active = referralData.urgency === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeReferral({ urgency: item.id })}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition ${
                  active
                    ? item.activeCls
                    : 'border-clinic-border bg-clinic-subtle text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                {isArabic ? item.labelAr : item.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {/* سبب التحويل */}
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-clinic-secondary">
          <FileCheck2 className="h-3.5 w-3.5 text-teal-600" />
          <span>
            {isArabic
              ? 'سبب التحويل والتشخيص المبدئي'
              : 'Reason for Referral & Provisional Diagnosis'}
          </span>
        </label>
        <input
          type="text"
          value={referralData.reasonForReferral}
          onChange={(e) =>
            onChangeReferral({ reasonForReferral: e.target.value })
          }
          placeholder={
            isArabic
              ? 'اكتب سبب التحويل أو التشخيص المبدئي...'
              : 'Provisional diagnosis or reason for referral...'
          }
          className="logos-input w-full font-bold"
        />
      </div>

      {/* الملخص السريري */}
      <div>
        <label className="mb-1 block text-xs font-bold text-clinic-secondary">
          {isArabic
            ? 'الملخص السريري ونتائج الفحص والعلامات الحيوية'
            : 'Clinical Summary, Examination & Vitals'}
        </label>
        <textarea
          rows={3}
          value={referralData.clinicalSummary}
          onChange={(e) =>
            onChangeReferral({ clinicalSummary: e.target.value })
          }
          placeholder={
            isArabic
              ? 'تفاصيل القصة المرضية والفحص السريري...'
              : 'Relevant clinical findings...'
          }
          className="logos-input w-full"
        />
      </div>

      {/* العلاجات المقدمة */}
      <div>
        <label className="mb-1 block text-xs font-bold text-clinic-secondary">
          {isArabic
            ? 'العلاجات أو الإسعافات المقدمة قبل التحويل'
            : 'Treatments / First Aid Administered'}
        </label>
        <input
          type="text"
          value={referralData.treatmentsGiven}
          onChange={(e) =>
            onChangeReferral({ treatmentsGiven: e.target.value })
          }
          placeholder={
            isArabic
              ? 'الأدوية أو المحاليل التي أُعطيت للمريض في العيادة...'
              : 'Medications or interventions already provided...'
          }
          className="logos-input w-full"
        />
      </div>
    </div>
  );
}
