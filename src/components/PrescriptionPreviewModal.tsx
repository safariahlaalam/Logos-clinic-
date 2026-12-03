'use client';

import React, { useEffect, useState } from 'react';
import { FileText, Pill, Printer, X } from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PrintDocumentMode,
} from '@/types/logos';
import { getSpecialtyConfig } from '@/data/specialties';

export interface PrescriptionPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicSettings: ClinicSettings;
  visit: ClinicalVisit;
  initialMode?: PrintDocumentMode;
}

export function PrescriptionPreviewModal({
  isOpen,
  onClose,
  clinicSettings,
  visit,
  initialMode = 'full_report_with_rx',
}: PrescriptionPreviewModalProps) {
  // Tracks which paper format is currently selected in the modal
  const [mode, setMode] = useState<PrintDocumentMode>(initialMode);

  // Syncs the selected print mode whenever the modal opens
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, isOpen]);

  // Do not render anything while the modal is closed
  if (!isOpen) return null;

  const isArabic = (clinicSettings.language || 'ar') === 'ar';
  const specialty = getSpecialtyConfig(clinicSettings.specialtyId);
  const showHeader = clinicSettings.showHeaderOnPrint !== false;
  const isFullReport = mode === 'full_report_with_rx';

  // Triggers the browser print dialog
  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      dir={isArabic ? 'rtl' : 'ltr'}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl">
        {/* Top Toolbar (Hidden automatically when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-clinic-border bg-clinic-subtle px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('prescription_only')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                !isFullReport
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-clinic-card text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              <Pill className="h-3.5 w-3.5" />
              <span>{isArabic ? 'وصفة طبية A5' : 'Prescription A5'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('full_report_with_rx')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isFullReport
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-clinic-card text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{isArabic ? 'تقرير سريري شامل A4' : 'Full Report A4'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700"
            >
              <Printer className="h-4 w-4" />
              <span>{isArabic ? 'طباعة المستند' : 'Print Document'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-clinic-secondary transition hover:bg-clinic-card hover:text-clinic-ink"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Paper Area */}
        <div className="flex-1 overflow-y-auto bg-slate-200/70 p-4 sm:p-6 dark:bg-slate-900/70">
          <div
            className={`mx-auto rounded-2xl border border-slate-300 bg-white p-6 text-slate-900 shadow-lg sm:p-8 ${
              isFullReport ? 'max-w-[210mm]' : 'max-w-[148mm]'
            }`}
          >
            {/* Clinic Letterhead */}
            {showHeader && (
              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-teal-700 pb-4">
                <div>
                  <h1 className="text-lg font-extrabold text-teal-800">
                    {clinicSettings.clinicName}
                  </h1>
                  <p className="text-xs font-bold text-slate-700">
                    {clinicSettings.doctorTitle || 'د.'}{' '}
                    {clinicSettings.doctorName}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-teal-700">
                    {isArabic ? specialty.nameAr : specialty.nameEn}
                  </p>
                </div>

                <div className="text-end text-xs" dir="ltr">
                  {clinicSettings.clinicNameEn && (
                    <div className="font-extrabold text-teal-800">
                      {clinicSettings.clinicNameEn}
                    </div>
                  )}
                  {clinicSettings.doctorNameEn && (
                    <div className="font-bold text-slate-700">
                      {clinicSettings.doctorTitleEn || 'Dr.'}{' '}
                      {clinicSettings.doctorNameEn}
                    </div>
                  )}
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {specialty.nameEn}
                  </div>
                </div>
              </div>
            )}

            {/* Patient Information Bar */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:grid-cols-4">
              <div>
                <span className="text-slate-500">
                  {isArabic ? 'المريض: ' : 'Patient: '}
                </span>
                <strong className="text-slate-900">{visit.patientName}</strong>
              </div>
              <div>
                <span className="text-slate-500">
                  {isArabic ? 'العمر / الجنس: ' : 'Age / Sex: '}
                </span>
                <strong className="text-slate-900">
                  {visit.patientAge} {isArabic ? 'سنة' : 'y'} (
                  {visit.patientGender === 'male'
                    ? isArabic
                      ? 'ذكر'
                      : 'M'
                    : isArabic
                    ? 'أنثى'
                    : 'F'}
                  )
                </strong>
              </div>
              <div>
                <span className="text-slate-500">
                  {isArabic ? 'التاريخ: ' : 'Date: '}
                </span>
                <strong dir="ltr" className="font-mono text-slate-900">
                  {visit.visitDate}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">
                  {isArabic ? 'رقم الدور: ' : 'Queue #: '}
                </span>
                <strong className="font-mono text-teal-700">
                  #{visit.queueNumber}
                </strong>
              </div>
            </div>

            {/* Clinical Examination Details (Shown in A4 Full Report Mode Only) */}
            {isFullReport && (
              <div className="mt-4 space-y-3 border-b border-slate-200 pb-4 text-xs">
                {visit.vitalSigns &&
                  Object.values(visit.vitalSigns).some(Boolean) && (
                    <div className="flex flex-wrap gap-2 rounded-lg bg-teal-50/70 px-3 py-2 font-mono text-[11px] text-slate-800">
                      {visit.vitalSigns.bp && <span>BP: {visit.vitalSigns.bp}</span>}
                      {visit.vitalSigns.hr && <span>| HR: {visit.vitalSigns.hr}</span>}
                      {visit.vitalSigns.temp && (
                        <span>| Temp: {visit.vitalSigns.temp}°C</span>
                      )}
                      {visit.vitalSigns.spo2 && (
                        <span>| SpO₂: {visit.vitalSigns.spo2}%</span>
                      )}
                      {visit.vitalSigns.weight && (
                        <span>| Wt: {visit.vitalSigns.weight}kg</span>
                      )}
                    </div>
                  )}

                {visit.chiefComplaint && (
                  <div>
                    <strong className="text-teal-800">
                      {isArabic ? 'الشكوى الرئيسية: ' : 'Chief Complaint: '}
                    </strong>
                    <span>{visit.chiefComplaint}</span>
                  </div>
                )}

                {visit.examinationFindings && (
                  <div>
                    <strong className="text-teal-800">
                      {isArabic ? 'الفحص السريري: ' : 'Examination Findings: '}
                    </strong>
                    <p className="mt-0.5 whitespace-pre-line text-slate-700">
                      {visit.examinationFindings}
                    </p>
                  </div>
                )}

                {visit.diagnosis && (
                  <div className="rounded-lg bg-slate-100 px-3 py-2">
                    <strong className="text-teal-800">
                      {isArabic ? 'التشخيص: ' : 'Diagnosis: '}
                    </strong>
                    <span className="font-bold">{visit.diagnosis}</span>
                  </div>
                )}
              </div>
            )}

            {/* Prescribed Medications (Rx) */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-serif text-2xl font-black italic text-teal-700">
                  ℞
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {isArabic ? 'العلاج الموصوف' : 'Prescribed Medications'}
                </span>
              </div>

              {(visit.prescriptions || []).length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                  {isArabic
                    ? 'لم يتم إضافة أدوية في هذه الوصفة.'
                    : 'No medications listed in this prescription.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {visit.prescriptions.map((rx, idx) => (
                    <div
                      key={rx.id || idx}
                      className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-xs"
                    >
                      <div dir="ltr" className="font-mono">
                        <span className="font-bold text-teal-700">
                          {idx + 1}.{' '}
                        </span>
                        <strong className="text-sm text-slate-900">
                          {rx.drugName}
                        </strong>
                        {rx.dosage && (
                          <span className="ms-2 text-slate-600">
                            ({rx.dosage})
                          </span>
                        )}
                      </div>
                      <div className="text-slate-700">
                        {rx.frequency} • {rx.duration}
                        {rx.instructions ? ` — ${rx.instructions}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Lab & Diagnostic Orders */}
            {(visit.diagnostics || []).length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-3 text-xs">
                <strong className="text-teal-800">
                  {isArabic
                    ? 'الفحوصات والتحاليل المطلوبة: '
                    : 'Requested Investigations: '}
                </strong>
                <span className="font-mono">
                  {visit.diagnostics.map((d) => d.name).join(' • ')}
                </span>
              </div>
            )}

            {/* Clinical Advice & Next Follow-Up */}
            {(visit.clinicalAdvice || visit.nextFollowUpDate) && (
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                {visit.clinicalAdvice && (
                  <p>
                    <strong>
                      {isArabic ? 'إرشادات الطبيب: ' : 'Clinical Advice: '}
                    </strong>
                    {visit.clinicalAdvice}
                  </p>
                )}
                {visit.nextFollowUpDate && (
                  <p className="mt-1 font-bold text-teal-800">
                    {isArabic ? 'موعد المراجعة القادم: ' : 'Next Follow-Up: '}
                    <span dir="ltr" className="font-mono">
                      {visit.nextFollowUpDate}
                    </span>
                  </p>
                )}
              </div>
            )}

            {/* Footer */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
              <span>
                {clinicSettings.address} • {clinicSettings.phone}
              </span>
              <span className="font-semibold text-teal-700">
                {isArabic ? 'توقيع وختم الطبيب' : 'Doctor Signature & Stamp'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PrescriptionPreviewModal;
