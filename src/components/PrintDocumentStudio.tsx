'use client';

import React, { useState } from 'react';
import {
  Printer,
  FileText,
  Palette,
  QrCode,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PrintDocumentDesignConfig,
  PrintDocumentMode,
  PrintPaperSize,
  PrintTemplateStyle,
  UiLanguage,
} from '@/types/logos';

interface PrintDocumentStudioProps {
  clinicSettings: ClinicSettings;
  onUpdatePrintDesign: (design: PrintDocumentDesignConfig) => void;
  activeVisit: ClinicalVisit;
  lang: UiLanguage;
  onRecordPrintAudit?: (mode: PrintDocumentMode, paperSize: PrintPaperSize) => void;
}

const DEFAULT_PRINT_DESIGN: PrintDocumentDesignConfig = {
  templateStyle: 'executive_teal',
  primaryColor: '#0f766e',
  accentColor: '#0284c7',
  arabicFont: 'IBM Plex Sans Arabic',
  englishFont: 'Inter',
  prescriptionPaperSize: 'A5',
  reportPaperSize: 'A4',
  headerLayout: 'split_bilingual',
  showLogo: true,
  showWatermark: true,
  watermarkOpacity: 0.06,
  showDoctorSignature: true,
  showDoctorStamp: true,
  showQrCode: true,
  showClinicalSafetyBar: true,
  includeAnatomySnapshotOnReport: true,
  bilingualHeaders: true,
  marginPreset: 'standard',
  footerDisclaimerAr:
    'تُصرف هذه الوصفة الطبية بإشراف صيدلي مرخص • نتمنى لكم دوام الصحة والعافية.',
  footerDisclaimerEn:
    'Dispense strictly as prescribed • LOGOS Clinic Verified Digital Medical Record.',
};

export default function PrintDocumentStudio({
  clinicSettings,
  onUpdatePrintDesign,
  activeVisit,
  lang,
  onRecordPrintAudit,
}: PrintDocumentStudioProps) {
  const isAr = lang === 'ar';
  const design: PrintDocumentDesignConfig = {
    ...DEFAULT_PRINT_DESIGN,
    ...(clinicSettings.printDesign || {}),
  };

  const [docMode, setDocMode] = useState<PrintDocumentMode>('prescription_only');
  const [paperSize, setPaperSize] = useState<PrintPaperSize>('A5');
  const [printedNotice, setPrintedNotice] = useState(false);

  const updateField = <K extends keyof PrintDocumentDesignConfig>(
    key: K,
    value: PrintDocumentDesignConfig[K]
  ) => {
    onUpdatePrintDesign({
      ...design,
      [key]: value,
    });
  };

  const handleTriggerPrint = () => {
    onRecordPrintAudit?.(docMode, paperSize);
    setPrintedNotice(true);
    setTimeout(() => setPrintedNotice(false), 3000);
    window.print();
  };

  const templateBannerBg: Record<PrintTemplateStyle, string> = {
    executive_teal: 'from-teal-800 to-teal-700 text-white',
    modern_minimal: 'from-slate-100 to-slate-50 text-slate-900 border-b-2 border-teal-700',
    classic_medical: 'from-sky-900 to-blue-800 text-white',
    royal_slate: 'from-slate-900 to-slate-800 text-white',
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Controls (Hidden on actual print) */}
      <div className="no-print space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm lg:col-span-4">
        <div className="flex items-center gap-2.5 border-b border-clinic-border pb-3">
          <Palette className="h-5 w-5 text-teal-600" />
          <div>
            <h3 className="text-sm font-bold text-clinic-ink">
              {isAr
                ? 'استوديو تصميم وطباعة الوصفات والتقارير'
                : 'Prescription & Clinical Report Print Studio'}
            </h3>
            <p className="text-xs text-clinic-secondary">
              {isAr
                ? 'تخصيص القالب، حجم الورق A4/A5، الختم، ورمز التحقق QR'
                : 'Customize template, A4/A5 paper size, stamp & QR badge'}
            </p>
          </div>
        </div>

        {/* Document Mode */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
            {isAr ? 'نوع المستند المراد طباعته' : 'Document Type'}
          </label>
          <div className="grid grid-cols-1 gap-1.5">
            {(
              [
                { id: 'prescription_only', ar: 'وصفة علاجية (Rx Only)', en: 'Prescription Only (Rx)' },
                { id: 'full_report_with_rx', ar: 'تقرير طبي شامل + الوصفة', en: 'Full Report + Rx' },
                { id: 'full_report_without_rx', ar: 'تقرير طبي سريري فقط', en: 'Clinical Report Only' },
                { id: 'referral_letter', ar: 'كتاب إحالة طبية (Referral)', en: 'Medical Referral Letter' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setDocMode(m.id);
                  setPaperSize(m.id === 'prescription_only' ? 'A5' : 'A4');
                }}
                className={`rounded-xl border px-3 py-2 text-start text-xs font-semibold transition ${
                  docMode === m.id
                    ? 'border-teal-600 bg-teal-600/10 text-teal-700 dark:text-teal-300'
                    : 'border-clinic-border bg-clinic-subtle/50 text-clinic-ink hover:bg-clinic-subtle'
                }`}
              >
                {isAr ? m.ar : m.en}
              </button>
            ))}
          </div>
        </div>

        {/* Paper Size & Template */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-clinic-ink">
              {isAr ? 'قياس الورق' : 'Paper Size'}
            </label>
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as PrintPaperSize)}
              className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink outline-none"
            >
              <option value="A5">A5 (وصفة قياسية)</option>
              <option value="A4">A4 (تقرير كامل)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-clinic-ink">
              {isAr ? 'نمط الترويسة' : 'Header Theme'}
            </label>
            <select
              value={design.templateStyle}
              onChange={(e) =>
                updateField('templateStyle', e.target.value as PrintTemplateStyle)
              }
              className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink outline-none"
            >
              <option value="executive_teal">Executive Teal</option>
              <option value="modern_minimal">Modern Minimal</option>
              <option value="classic_medical">Classic Medical</option>
              <option value="royal_slate">Royal Slate</option>
            </select>
          </div>
        </div>

        {/* Toggles */}
        <div className="space-y-2 rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3">
          {[
            { key: 'showQrCode', ar: 'إظهار رمز التحقق الرقمي (QR)', en: 'Show Digital QR Code' },
            { key: 'showDoctorStamp', ar: 'إظهار ختم وتوقيع الطبيب', en: 'Show Doctor Stamp & Signature' },
            { key: 'showClinicalSafetyBar', ar: 'شريط التحقق من الأمان الدوائي', en: 'Show Safety Verification Badge' },
            { key: 'includeAnatomySnapshotOnReport', ar: 'إرفاق لقطة التشريح بالتقرير', en: 'Include Anatomy Snapshot' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between text-xs font-medium text-clinic-ink"
            >
              <span>{isAr ? item.ar : item.en}</span>
              <input
                type="checkbox"
                checked={Boolean(design[item.key as keyof PrintDocumentDesignConfig])}
                onChange={(e) =>
                  updateField(
                    item.key as keyof PrintDocumentDesignConfig,
                    e.target.checked as never
                  )
                }
                className="h-4 w-4 rounded border-clinic-border text-teal-600"
              />
            </label>
          ))}
        </div>

        <button
          onClick={handleTriggerPrint}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-teal-700"
        >
          <Printer className="h-4 w-4" />
          <span>
            {isAr
              ? `طباعة المستند الآن (${paperSize})`
              : `Print Document Now (${paperSize})`}
          </span>
        </button>

        {printedNotice && (
          <div className="flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {isAr
                ? 'تم تسجيل عملية الطباعة في سجل التدقيق الطبي.'
                : 'Print event recorded in clinical audit log.'}
            </span>
          </div>
        )}
      </div>

      {/* Right Live Paper Preview */}
      <div className="lg:col-span-8">
        <div
          className={`mx-auto overflow-hidden rounded-2xl border border-slate-300 bg-white text-slate-900 shadow-xl transition-all ${
            paperSize === 'A5' ? 'max-w-[560px]' : 'max-w-[794px]'
          }`}
        >
          {/* Letterhead */}
          <div
            className={`bg-gradient-to-l px-6 py-5 ${
              templateBannerBg[design.templateStyle]
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight">
                  {clinicSettings.clinicName}
                </h2>
                {clinicSettings.clinicNameEn && (
                  <p className="text-xs opacity-85">{clinicSettings.clinicNameEn}</p>
                )}
                <p className="mt-1 text-xs font-semibold opacity-95">
                  {clinicSettings.doctorTitle} {clinicSettings.doctorName}
                </p>
              </div>
              <div className="text-end text-xs">
                <div className="font-bold">
                  {clinicSettings.doctorNameEn || 'LOGOS Specialty Clinic'}
                </div>
                <div className="mt-0.5 opacity-85">{clinicSettings.city}</div>
                <div className="mt-0.5 font-mono opacity-85">{clinicSettings.phone}</div>
              </div>
            </div>
          </div>

          {/* Patient Metadata Strip */}
          <div className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 px-6 py-3 text-xs sm:grid-cols-4">
            <div>
              <span className="text-slate-500">المريض: </span>
              <strong className="text-slate-900">{activeVisit.patientName}</strong>
            </div>
            <div>
              <span className="text-slate-500">العمر / الجنس: </span>
              <strong>
                {activeVisit.patientAge} سنة (
                {activeVisit.patientGender === 'male' ? 'ذكر' : 'أنثى'})
              </strong>
            </div>
            <div>
              <span className="text-slate-500">التاريخ: </span>
              <strong className="font-mono">{activeVisit.visitDate}</strong>
            </div>
            <div>
              <span className="text-slate-500">رقم الزيارة: </span>
              <strong className="font-mono">#{activeVisit.queueNumber}</strong>
            </div>
          </div>

          {/* Document Body */}
          <div className="space-y-4 px-6 py-5 text-xs leading-relaxed">
            {docMode === 'referral_letter' ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-teal-800">
                  <FileText className="h-4 w-4" />
                  <span>كتاب إحالة طبية رسمي — Medical Referral Letter</span>
                </div>
                <p>
                  <strong>الجهة المحال إليها:</strong>{' '}
                  {activeVisit.referralLetter?.referredTo ||
                    'الزميل الاستشاري المختص المحترم'}
                </p>
                <p>
                  <strong>سبب الإحالة:</strong>{' '}
                  {activeVisit.referralLetter?.reasonForReferral ||
                    'للتقييم التخصصي المتقدم وإبداء الرأي الطبي.'}
                </p>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <strong>الملخص السريري:</strong>
                  <p className="mt-1">
                    {activeVisit.referralLetter?.clinicalSummary ||
                      activeVisit.historyOfPresentIllness ||
                      activeVisit.chiefComplaint}
                  </p>
                </div>
              </div>
            ) : (
              <>
                {docMode !== 'prescription_only' && (
                  <div className="space-y-2.5 border-b border-slate-200 pb-4">
                    <div>
                      <strong className="text-teal-800">الشكوى الرئيسية (Chief Complaint): </strong>
                      <span>{activeVisit.chiefComplaint || '—'}</span>
                    </div>
                    {activeVisit.examinationFindings && (
                      <div>
                        <strong className="text-teal-800">نتائج الفحص السريري (Examination): </strong>
                        <span>{activeVisit.examinationFindings}</span>
                      </div>
                    )}
                    {activeVisit.diagnosis && (
                      <div>
                        <strong className="text-teal-800">التشخيص السريري (Diagnosis): </strong>
                        <span className="font-bold">{activeVisit.diagnosis}</span>
                      </div>
                    )}
                  </div>
                )}

                {docMode !== 'full_report_without_rx' && (
                  <div>
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="font-serif text-xl font-black italic text-teal-700">
                        ℞
                      </span>
                      {design.showClinicalSafetyBar && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="h-3 w-3" />
                          LOGOS Clinical Safety Verified
                        </span>
                      )}
                    </div>

                    {activeVisit.prescriptions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-slate-400">
                        لا توجد أدوية مضافة في الوصفة الحالية بعد.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                        {activeVisit.prescriptions.map((med, idx) => (
                          <div
                            key={med.id}
                            className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                          >
                            <div>
                              <div className="font-mono text-xs font-bold text-slate-900">
                                {idx + 1}. {med.drugName}{' '}
                                <span className="text-teal-700">({med.dosage})</span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-600">
                                {med.frequency} — لمدة: {med.duration}
                                {med.instructions ? ` (${med.instructions})` : ''}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeVisit.diagnostics.length > 0 && docMode !== 'prescription_only' && (
                  <div className="pt-2">
                    <strong className="text-teal-800">
                      الفحوصات والتحاليل المطلوبة (Diagnostic Orders):
                    </strong>
                    <ul className="mt-1 list-inside list-disc text-slate-700">
                      {activeVisit.diagnostics.map((d) => (
                        <li key={d.id}>
                          [{d.type.toUpperCase()}] {d.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {design.includeAnatomySnapshotOnReport &&
                  activeVisit.anatomySnapshots &&
                  activeVisit.anatomySnapshots.length > 0 &&
                  docMode !== 'prescription_only' && (
                    <div className="pt-2">
                      <img
                        src={activeVisit.anatomySnapshots[0].imageDataUrl}
                        alt="Anatomy Snapshot"
                        className="h-32 w-full rounded-xl border border-slate-200 object-cover"
                      />
                    </div>
                  )}

                {activeVisit.clinicalAdvice && (
                  <div className="rounded-xl bg-teal-50/70 p-3 text-slate-800">
                    <strong className="text-teal-900">الإرشادات الطبية: </strong>
                    <span>{activeVisit.clinicalAdvice}</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer with Stamp & QR */}
          <div className="flex items-end justify-between border-t border-slate-200 bg-slate-50 px-6 py-4 text-[11px] text-slate-600">
            <div className="max-w-xs space-y-1">
              <p>{design.footerDisclaimerAr}</p>
              <p className="text-[10px] text-slate-400">
                {clinicSettings.address} • {clinicSettings.phone}
              </p>
            </div>

            <div className="flex items-center gap-4">
              {design.showDoctorStamp && (
                <div className="rounded-xl border-2 border-dashed border-teal-700/40 px-3 py-2 text-center">
                  <div className="text-[10px] font-bold text-teal-800">
                    {clinicSettings.doctorName}
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {clinicSettings.licenseNumber || 'Licensed Specialist'}
                  </div>
                </div>
              )}

              {design.showQrCode && (
                <div className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-300 bg-white">
                    <QrCode className="h-8 w-8 text-slate-800" />
                  </div>
                  <span className="mt-0.5 font-mono text-[8px] text-slate-400">
                    VERIFIED
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
