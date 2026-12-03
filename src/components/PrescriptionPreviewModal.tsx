'use client';

import React, { useEffect, useState } from 'react';
import {
  FileText,
  Printer,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PrintDocumentMode,
} from '@/types/logos';

interface PrescriptionPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicSettings: ClinicSettings;
  visit: ClinicalVisit;
  initialMode?: PrintDocumentMode;
}

export default function PrescriptionPreviewModal({
  isOpen,
  onClose,
  clinicSettings,
  visit,
  initialMode = 'prescription_only',
}: PrescriptionPreviewModalProps) {
  const [mode, setMode] = useState<PrintDocumentMode>(initialMode);
  const [includeHeader, setIncludeHeader] = useState<boolean>(
    clinicSettings.showHeaderOnPrint !== false
  );
  const [includeVitals, setIncludeVitals] = useState<boolean>(true);
  const [includeAnatomySnapshot, setIncludeAnatomySnapshot] =
    useState<boolean>(true);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, isOpen]);

  useEffect(() => {
    setIncludeHeader(clinicSettings.showHeaderOnPrint !== false);
  }, [clinicSettings.showHeaderOnPrint]);

  if (!isOpen) return null;

  // قراءة إعدادات التصميم المخصصة بأمان مع قيم افتراضية
  const design = (clinicSettings.printDesign || {}) as {
    primaryColor?: string;
    footerNote?: string;
    showQrCode?: boolean;
  };
  const accentColor = design.primaryColor || '#0d9488';
  const isFullReport = mode === 'full_report_with_rx';
  const latestSnapshot = visit.anatomySnapshots?.[0];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm print:static print:bg-white print:p-0"
    >
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        {/* شريط التحكم العلوي (يُخفى تلقائياً أثناء الطباعة) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-clinic-border bg-clinic-subtle/70 px-5 py-3.5 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Printer className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-clinic-ink">
                معاينة الطباعة الطبية الاحترافية
              </h3>
              <p className="text-[11px] text-clinic-secondary">
                اختر تنسيق الورقة (A5 للوصفة أو A4 للتقرير الشامل) قبل الطباعة
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* التبديل بين الوصفة A5 والتقرير الشامل A4 */}
            <div className="flex rounded-xl border border-clinic-border bg-clinic-card p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setMode('prescription_only')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  !isFullReport
                    ? 'bg-teal-600 text-white'
                    : 'text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                وصفة علاجية (A5)
              </button>
              <button
                type="button"
                onClick={() => setMode('full_report_with_rx')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  isFullReport
                    ? 'bg-teal-600 text-white'
                    : 'text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                تقرير سريري شامل (A4)
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-teal-700"
            >
              <Printer className="h-4 w-4" />
              <span>طباعة الآن</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-clinic-border bg-clinic-card p-2 text-clinic-secondary hover:text-rose-600"
              title="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* شريط خيارات التخصيص السريع (يُخفى أثناء الطباعة) */}
        <div className="flex flex-wrap items-center gap-4 border-b border-clinic-border bg-clinic-card px-5 py-2.5 text-xs print:hidden">
          <span className="inline-flex items-center gap-1 font-bold text-clinic-secondary">
            <SlidersHorizontal className="h-3.5 w-3.5 text-teal-600" />
            <span>خيارات الورقة:</span>
          </span>

          <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-clinic-ink">
            <input
              type="checkbox"
              checked={includeHeader}
              onChange={(e) => setIncludeHeader(e.target.checked)}
              className="accent-teal-600"
            />
            <span>إظهار ترويسة العيادة</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-clinic-ink">
            <input
              type="checkbox"
              checked={includeVitals}
              onChange={(e) => setIncludeVitals(e.target.checked)}
              className="accent-teal-600"
            />
            <span>إظهار العلامات الحيوية</span>
          </label>

          {isFullReport && latestSnapshot?.imageDataUrl && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-clinic-ink">
              <input
                type="checkbox"
                checked={includeAnatomySnapshot}
                onChange={(e) => setIncludeAnatomySnapshot(e.target.checked)}
                className="accent-teal-600"
              />
              <span>إرفاق لقطة التشريح 3D</span>
            </label>
          )}
        </div>

        {/* منطقة الورقة القابلة للطباعة */}
        <div className="flex-1 overflow-y-auto bg-slate-200/70 p-4 dark:bg-slate-900/70 print:overflow-visible print:bg-white print:p-0">
          <div
            className={`mx-auto bg-white text-slate-900 shadow-lg print:shadow-none ${
              isFullReport
                ? 'min-h-[275mm] w-full max-w-[210mm] p-8'
                : 'min-h-[195mm] w-full max-w-[148mm] p-6'
            }`}
          >
            {/* 1. ترويسة العيادة */}
            {includeHeader ? (
              <header
                className="mb-5 flex items-center justify-between border-b-2 pb-4"
                style={{ borderColor: accentColor }}
              >
                <div className="space-y-0.5">
                  <h1
                    className="text-lg font-extrabold"
                    style={{ color: accentColor }}
                  >
                    {clinicSettings.clinicName}
                  </h1>
                  <p className="text-xs font-bold text-slate-700">
                    {clinicSettings.doctorName}
                  </p>
                  {clinicSettings.address && (
                    <p className="text-[11px] text-slate-500">
                      {clinicSettings.address}
                      {clinicSettings.phone ? ` • ${clinicSettings.phone}` : ''}
                    </p>
                  )}
                </div>

                {clinicSettings.logoDataUrl && (
                  <img
                    src={clinicSettings.logoDataUrl}
                    alt="Clinic Logo"
                    className="h-14 w-14 object-contain"
                  />
                )}

                <div dir="ltr" className="text-left">
                  <div
                    className="text-sm font-extrabold"
                    style={{ color: accentColor }}
                  >
                    {clinicSettings.clinicNameEn || 'LOGOS Clinic'}
                  </div>
                  <div className="text-xs font-semibold text-slate-700">
                    {clinicSettings.doctorNameEn || ''}
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">
                    Date: {visit.visitDate}
                  </div>
                </div>
              </header>
            ) : (
              /* ترك مسافة فارغة للطباعة على ورق العيادة المطبوع مسبقاً */
              <div className="h-24" />
            )}

            {/* 2. بيانات المراجع */}
            <section className="mb-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <div>
                <span className="text-slate-500">اسم المراجع: </span>
                <strong className="text-slate-900">{visit.patientName}</strong>
              </div>
              <div>
                <span className="text-slate-500">العمر / الجنس: </span>
                <strong className="text-slate-900">
                  {visit.patientAge} سنة •{' '}
                  {visit.patientGender === 'female' ? 'أنثى' : 'ذكر'}
                </strong>
              </div>
              <div className="text-left font-mono">
                <span className="text-slate-500">Visit #: </span>
                <strong>{visit.queueNumber || 1}</strong>
              </div>
            </section>

            {/* 3. العلامات الحيوية */}
            {includeVitals && visit.vitalSigns && (
              <section
                dir="ltr"
                className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-[11px] text-slate-700"
              >
                {visit.vitalSigns.bp && (
                  <span>
                    <strong>BP:</strong> {visit.vitalSigns.bp} mmHg
                  </span>
                )}
                {visit.vitalSigns.hr && (
                  <span>
                    <strong>HR:</strong> {visit.vitalSigns.hr} bpm
                  </span>
                )}
                {visit.vitalSigns.spo2 && (
                  <span>
                    <strong>SpO2:</strong> {visit.vitalSigns.spo2}%
                  </span>
                )}
                {visit.vitalSigns.temp && (
                  <span>
                    <strong>Temp:</strong> {visit.vitalSigns.temp}°C
                  </span>
                )}
                {visit.vitalSigns.rbs && (
                  <span>
                    <strong>RBS:</strong> {visit.vitalSigns.rbs} mg/dL
                  </span>
                )}
                {visit.vitalSigns.weight && (
                  <span>
                    <strong>Wt:</strong> {visit.vitalSigns.weight} kg
                  </span>
                )}
              </section>
            )}

            {/* 4. تفاصيل التقرير الشامل (تظهر في وضع A4 فقط) */}
            {isFullReport && (
              <section className="mb-5 space-y-3 text-xs leading-relaxed">
                {visit.chiefComplaint && (
                  <div>
                    <div className="font-extrabold text-slate-800">
                      الشكوى الرئيسية (Chief Complaint):
                    </div>
                    <p className="text-slate-700">{visit.chiefComplaint}</p>
                  </div>
                )}

                {visit.historyOfPresentIllness && (
                  <div>
                    <div className="font-extrabold text-slate-800">
                      تاريخ المرض الحالي (History of Present Illness):
                    </div>
                    <p className="whitespace-pre-line text-slate-700">
                      {visit.historyOfPresentIllness}
                    </p>
                  </div>
                )}

                {visit.examinationFindings && (
                  <div>
                    <div className="font-extrabold text-slate-800">
                      الفحص السريري (Clinical Examination):
                    </div>
                    <p className="whitespace-pre-line text-slate-700">
                      {visit.examinationFindings}
                    </p>
                  </div>
                )}

                {(visit.diagnostics || []).length > 0 && (
                  <div>
                    <div className="font-extrabold text-slate-800">
                      الفحوصات المطلوبة (Diagnostics & Labs):
                    </div>
                    <ul className="mt-1 list-inside list-disc text-slate-700">
                      {visit.diagnostics.map((d) => (
                        <li key={d.id}>{d.name}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {(visit.procedures || []).length > 0 && (
                  <div>
                    <div className="font-extrabold text-slate-800">
                      الإجراءات الخاصة المنفذة (Special Procedures):
                    </div>
                    <ul className="mt-1 space-y-1 text-slate-700">
                      {visit.procedures.map((p) => (
                        <li key={p.id}>
                          <strong>• {p.name}</strong>
                          {p.notes ? `: ${p.notes}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {includeAnatomySnapshot && latestSnapshot?.imageDataUrl && (
                  <div className="rounded-xl border border-slate-200 p-2.5">
                    <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-slate-600">
                      <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                      <span>التوضيح التشريحي المرفق (3D Clinical Finding)</span>
                    </div>
                    <img
                      src={latestSnapshot.imageDataUrl}
                      alt="3D Anatomy Snapshot"
                      className="mx-auto max-h-48 rounded-lg object-contain"
                    />
                  </div>
                )}
              </section>
            )}

            {/* 5. التشخيص */}
            {visit.diagnosis && (
              <section className="mb-4 rounded-lg border-r-4 bg-slate-50 px-3 py-2 text-xs" style={{ borderColor: accentColor }}>
                <span className="font-extrabold text-slate-800">
                  التشخيص (Diagnosis):{' '}
                </span>
                <span className="font-bold text-slate-900">
                  {visit.diagnosis}
                </span>
              </section>
            )}

            {/* 6. جدول الوصفة العلاجية Rx */}
            <section className="mb-5">
              <div
                dir="ltr"
                className="mb-2 flex items-center gap-1.5 font-serif text-xl font-black italic"
                style={{ color: accentColor }}
              >
                <span>Rx</span>
                <FileText className="h-4 w-4 opacity-60" />
              </div>

              {(visit.prescriptions || []).length === 0 ? (
                <p className="text-xs italic text-slate-400">
                  لا توجد أدوية مضافة في هذه الوصفة.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 border-y border-slate-300">
                  {visit.prescriptions.map((rx, index) => (
                    <div
                      key={rx.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-xs"
                    >
                      <div dir="ltr" className="font-mono">
                        <strong className="text-slate-900">
                          {index + 1}. {rx.drugName}
                        </strong>{' '}
                        {rx.dosage && (
                          <span className="font-bold text-slate-700">
                            ({rx.dosage})
                          </span>
                        )}
                      </div>
                      <div className="text-slate-700">
                        <span>{rx.frequency}</span>
                        {rx.duration ? ` • لمدة ${rx.duration}` : ''}
                        {rx.instructions ? ` (${rx.instructions})` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 7. الإرشادات الطبية والتوقيع */}
            {visit.clinicalAdvice && (
              <section className="mb-6 text-xs text-slate-700">
                <strong className="text-slate-900">إرشادات المتابعة: </strong>
                <span>{visit.clinicalAdvice}</span>
              </section>
            )}

            <footer className="mt-10 flex items-end justify-between border-t border-slate-200 pt-4 text-[11px] text-slate-500">
              <div>
                {design.footerNote ||
                  'نتمنى لكم دوام الصحة والعافية — يُرجى الالتزام بالجرعات المحددة.'}
              </div>
              <div className="text-center font-bold text-slate-800">
                <div>توقيع وختم الطبيب</div>
                <div className="mt-6 border-t border-slate-400 px-8 pt-1">
                  {clinicSettings.doctorName}
                </div>
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
