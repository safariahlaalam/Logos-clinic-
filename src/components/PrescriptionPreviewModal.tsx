'use client';

import React, { useEffect, useState } from 'react';
import {
  FileCheck2,
  FileText,
  Pill,
  Printer,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PrintDocumentMode,
  PrintPaperSize,
  ReferralLetterData,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

export interface PrescriptionPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicSettings: ClinicSettings;
  visit: ClinicalVisit;
  initialMode?: PrintDocumentMode;
  referralData?: ReferralLetterData;
}

export function PrescriptionPreviewModal({
  isOpen,
  onClose,
  clinicSettings,
  visit,
  initialMode = 'full_report_with_rx',
  referralData,
}: PrescriptionPreviewModalProps) {
  const [mode, setMode] = useState<PrintDocumentMode>(initialMode);
  const [paperSize, setPaperSize] = useState<PrintPaperSize>(
    initialMode === 'prescription_only'
      ? clinicSettings.printDesign?.prescriptionPaperSize || 'A5'
      : clinicSettings.printDesign?.reportPaperSize || 'A4'
  );

  useEffect(() => {
    setMode(initialMode);
    setPaperSize(
      initialMode === 'prescription_only'
        ? clinicSettings.printDesign?.prescriptionPaperSize || 'A5'
        : clinicSettings.printDesign?.reportPaperSize || 'A4'
    );
  }, [initialMode, clinicSettings.printDesign, isOpen]);

  if (!isOpen) return null;

  const specConfig =
    SPECIALTIES_CONFIG[clinicSettings.specialtyId] || SPECIALTIES_CONFIG.general_surgery;
  const design = clinicSettings.printDesign;
  const primaryColor = design?.primaryColor || specConfig.accentColor || '#0F766E';

  const activeReferral = referralData || visit.referralLetter;
  const showClinicalBody =
    mode === 'full_report_without_rx' || mode === 'full_report_with_rx';
  const showPrescriptionBody =
    mode === 'prescription_only' || mode === 'full_report_with_rx';
  const showReferralBody = mode === 'referral_letter';

  const handleSwitchMode = (nextMode: PrintDocumentMode) => {
    setMode(nextMode);
    setPaperSize(
      nextMode === 'prescription_only'
        ? design?.prescriptionPaperSize || 'A5'
        : design?.reportPaperSize || 'A4'
    );
  };

  const handleBrowserPrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const validSnapshots = (visit.anatomySnapshots || []).filter(
    (snap) => Boolean(snap.imageDataUrl) || (snap.pins && snap.pins.length > 0)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs print:static print:block print:bg-white print:p-0">
      {/* Print-specific CSS isolation */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #logos-printable-sheet,
          #logos-printable-sheet * {
            visibility: visible;
          }
          #logos-printable-sheet {
            position: fixed;
            inset: 0;
            width: 100%;
            margin: 0;
            padding: 12mm;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      <div
        dir="rtl"
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:border-none print:shadow-none"
      >
        {/* Top Modal Controls (Hidden on Print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#F7F9F8] px-4 py-3 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              {
                id: 'prescription_only' as PrintDocumentMode,
                label: 'الوصفة الطبية (A5)',
                icon: Pill,
              },
              {
                id: 'full_report_without_rx' as PrintDocumentMode,
                label: 'التقرير الطبي فقط (A4)',
                icon: FileText,
              },
              {
                id: 'full_report_with_rx' as PrintDocumentMode,
                label: 'التقرير + الوصفة (A4)',
                icon: FileCheck2,
              },
              {
                id: 'referral_letter' as PrintDocumentMode,
                label: 'ورقة التحويل الطبي',
                icon: Send,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSwitchMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    active
                      ? 'bg-[#0F766E] text-white shadow-2xs'
                      : 'bg-white text-[#1F2933] ring-1 ring-slate-200 hover:bg-[#E6F4F1]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs">
              {(['A5', 'A4'] as PrintPaperSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`rounded-lg px-2.5 py-1 font-extrabold transition ${
                    paperSize === sz
                      ? 'bg-slate-900 text-white'
                      : 'text-[#667085] hover:text-[#1F2933]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleBrowserPrint}
              style={{ backgroundColor: primaryColor }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:opacity-95"
            >
              <Printer className="h-4 w-4" />
              <span>طباعة الآن</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white p-2 text-[#667085] hover:text-[#1F2933]"
              title="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Preview Viewport */}
        <div className="flex-1 overflow-y-auto bg-slate-100/80 p-4 sm:p-6 print:overflow-visible print:bg-white print:p-0">
          <div
            id="logos-printable-sheet"
            className={`mx-auto flex flex-col justify-between rounded-xl border border-slate-300 bg-white p-6 text-[#1F2933] shadow-sm print:w-full print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none ${
              paperSize === 'A5' ? 'max-w-[540px] min-h-[720px]' : 'max-w-[794px] min-h-[1050px]'
            }`}
          >
            <div className="space-y-4">
              {/* ============================================================
                  1. CLINIC & DOCTOR OFFICIAL HEADER
                 ============================================================ */}
              {clinicSettings.showHeaderOnPrint !== false && (
                <div
                  style={{ borderColor: primaryColor }}
                  className="flex items-start justify-between gap-4 border-b-2 pb-3.5"
                >
                  <div className="space-y-0.5">
                    <h1
                      style={{ color: primaryColor }}
                      className="text-lg font-black tracking-tight"
                    >
                      {clinicSettings.clinicName}
                    </h1>
                    <p className="text-sm font-extrabold text-[#1F2933]">
                      {clinicSettings.doctorTitle} {clinicSettings.doctorName}
                    </p>
                    <p className="text-xs font-semibold text-[#667085]">
                      {specConfig.nameAr}
                      {clinicSettings.subSpecialty ? ` — ${clinicSettings.subSpecialty}` : ''}
                    </p>
                    {clinicSettings.licenseNumber && (
                      <p className="text-[11px] text-[#667085]">
                        رقم الإجازة الطبية: {clinicSettings.licenseNumber}
                      </p>
                    )}
                  </div>

                  {/* Optional Clinic Logo */}
                  {design?.clinicLogoDataUrl && design.showLogo !== false && (
                    <img
                      src={design.clinicLogoDataUrl}
                      alt="Clinic Logo"
                      className="h-14 w-14 object-contain"
                    />
                  )}

                  <div className="text-left text-xs text-[#667085]" dir="ltr">
                    {clinicSettings.clinicNameEn && (
                      <p className="font-extrabold text-[#1F2933]">
                        {clinicSettings.clinicNameEn}
                      </p>
                    )}
                    {clinicSettings.doctorNameEn && (
                      <p className="font-semibold text-[#1F2933]">
                        {clinicSettings.doctorTitleEn || 'Dr.'} {clinicSettings.doctorNameEn}
                      </p>
                    )}
                    <p className="text-[11px]">{specConfig.nameEn}</p>
                    <p className="mt-1 text-[11px] font-semibold text-[#1F2933]">
                      {clinicSettings.phone}
                    </p>
                  </div>
                </div>
              )}

              {/* ============================================================
                  2. PATIENT DEMOGRAPHICS & VISIT METADATA BAR
                 ============================================================ */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#F7F9F8] px-3.5 py-2.5 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[10px] font-bold text-[#667085]">اسم المراجع: </span>
                  <strong className="block text-[#1F2933]">{visit.patientName}</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#667085]">العمر والجنس: </span>
                  <strong className="block text-[#1F2933]">
                    {visit.patientAge} سنة • {visit.patientGender === 'male' ? 'ذكر' : 'أنثى'}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#667085]">التاريخ: </span>
                  <strong className="block text-[#1F2933]">{visit.visitDate}</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#667085]">رقم الدور / الملف: </span>
                  <strong className="block text-[#1F2933]">#{visit.queueNumber}</strong>
                </div>
              </div>

              {/* Vital Signs Strip (When Recorded) */}
              {visit.vitalSigns &&
                Object.values(visit.vitalSigns).some((val) => Boolean(val?.trim())) && (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200/80 px-3 py-1.5 text-[11px] text-[#1F2933]">
                    <span className="font-extrabold text-[#0F766E]">العلامات الحيوية:</span>
                    {visit.vitalSigns.bp && <span>BP: {visit.vitalSigns.bp} mmHg</span>}
                    {visit.vitalSigns.hr && <span>HR: {visit.vitalSigns.hr} bpm</span>}
                    {visit.vitalSigns.temp && <span>Temp: {visit.vitalSigns.temp} °C</span>}
                    {visit.vitalSigns.spo2 && <span>SpO₂: {visit.vitalSigns.spo2}%</span>}
                    {visit.vitalSigns.weight && <span>Wt: {visit.vitalSigns.weight} kg</span>}
                    {visit.vitalSigns.rbs && <span>RBS: {visit.vitalSigns.rbs} mg/dL</span>}
                  </div>
                )}

              {/* ============================================================
                  3. CLINICAL REPORT SECTION (A4 FULL REPORT)
                 ============================================================ */}
              {showClinicalBody && (
                <div className="space-y-2.5 text-xs leading-relaxed">
                  <div className="border-b border-slate-200 pb-1 text-sm font-black text-[#1F2933]">
                    التقرير الطبي والملخص السريري (Clinical Consultation Report)
                  </div>

                  {visit.chiefComplaint && (
                    <div>
                      <strong className="text-[#0F766E]">الشكوى الرئيسية (Chief Complaint): </strong>
                      <span>{visit.chiefComplaint}</span>
                    </div>
                  )}

                  {visit.historyOfPresentIllness && (
                    <div>
                      <strong className="text-[#0F766E]">القصة المرضية (HPI): </strong>
                      <span>{visit.historyOfPresentIllness}</span>
                    </div>
                  )}

                  {visit.examinationFindings && (
                    <div>
                      <strong className="text-[#0F766E]">الفحص السريري (Examination): </strong>
                      <span>{visit.examinationFindings}</span>
                    </div>
                  )}

                  {visit.diagnosis && (
                    <div className="rounded-lg border border-[#A7C4BC] bg-[#E6F4F1]/50 px-3 py-2">
                      <strong className="text-[#0F766E]">التشخيص السريري (Diagnosis): </strong>
                      <strong className="text-[#1F2933]">{visit.diagnosis}</strong>
                    </div>
                  )}

                  {(visit.procedures || []).length > 0 && (
                    <div>
                      <strong className="text-[#0F766E]">الإجراءات السريرية المنفذة: </strong>
                      <span>
                        {visit.procedures.map((p) => p.name).join(' • ')}
                      </span>
                    </div>
                  )}

                  {(visit.diagnostics || []).length > 0 && (
                    <div>
                      <strong className="text-[#0F766E]">الفحوصات المختبرية والشعاعية المطلوبة: </strong>
                      <ul className="mt-1 list-inside list-disc space-y-0.5">
                        {visit.diagnostics.map((d) => (
                          <li key={d.id}>
                            <strong>{d.name}</strong>
                            {d.urgency === 'urgent' ? ' (مستعجل)' : ''}
                            {d.notes ? ` — ${d.notes}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Pediatrics Counseling & Growth Notes */}
                  {visit.pediatricsData?.counselingNotes && (
                    <div className="rounded-lg border border-slate-200 bg-[#F7F9F8] p-2.5">
                      <strong className="block text-[#0F766E]">
                        إرشادات رعاية الطفل والتثقيف للأهل:
                      </strong>
                      <pre className="mt-1 whitespace-pre-wrap font-sans text-[11px] text-[#1F2933]">
                        {visit.pediatricsData.counselingNotes}
                      </pre>
                    </div>
                  )}

                  {/* Anatomical 3D Studio Snapshots & Clinical Pins */}
                  {validSnapshots.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-[#F7F9F8] p-3">
                      <div className="text-[11px] font-extrabold text-[#0F766E]">
                        التأشير التشريحي التوضيحي (Anatomical Reference Diagram):
                      </div>
                      {validSnapshots.map((snap) => (
                        <div key={snap.id} className="space-y-1.5">
                          {snap.imageDataUrl && (
                            <img
                              src={snap.imageDataUrl}
                              alt={snap.caption || 'Anatomical Diagram'}
                              className="max-h-48 w-full rounded-lg border border-slate-200 object-contain bg-[#0B1220]"
                            />
                          )}
                          {snap.pins.length > 0 && (
                            <ul className="space-y-0.5 text-[11px]">
                              {snap.pins.map((pin) => (
                                <li key={pin.id}>
                                  • <strong>{pin.structureNameAr}</strong>
                                  {pin.note ? `: ${pin.note}` : ''}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ============================================================
                  4. REFERRAL LETTER SECTION
                 ============================================================ */}
              {showReferralBody && (
                <div className="space-y-3 rounded-xl border border-slate-200 p-4 text-xs leading-relaxed">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <h2 className="text-sm font-black text-[#1F2933]">
                      كتاب تحويل طبي (Medical Referral Letter)
                    </h2>
                    {activeReferral?.urgency === 'urgent' && (
                      <span className="rounded bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-[#B42318]">
                        حالة مستعجلة (URGENT)
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <p>
                      <strong>إلى الزميل المحترم / الجهة المحوّل إليها: </strong>
                      {activeReferral?.referredTo ||
                        activeReferral?.referredToDoctorName ||
                        'الاستشاري المختص المحترم'}
                    </p>
                    {activeReferral?.targetSpecialty && (
                      <p>
                        <strong>الاختصاص المطلوب: </strong>
                        {activeReferral.targetSpecialty}
                      </p>
                    )}
                    <p>
                      <strong>سبب التحويل: </strong>
                      {activeReferral?.reasonForReferral ||
                        'للتقييم التخصصي وإجراء اللازم'}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#F7F9F8] p-3">
                    <strong className="mb-1 block text-[#0F766E]">
                      الملخص السريري للحالة:
                    </strong>
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#1F2933]">
                      {activeReferral?.clinicalSummary ||
                        [
                          visit.chiefComplaint && `الشكوى: ${visit.chiefComplaint}`,
                          visit.examinationFindings && `الفحص: ${visit.examinationFindings}`,
                          visit.diagnosis && `التشخيص: ${visit.diagnosis}`,
                        ]
                          .filter(Boolean)
                          .join('\n') ||
                        'مرفق تفاصيل الفحص السريري للمراجع أعلاه.'}
                    </pre>
                  </div>
                </div>
              )}

              {/* ============================================================
                  5. PRESCRIPTION (Rx) SECTION
                 ============================================================ */}
              {showPrescriptionBody && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center gap-2 border-b border-slate-200 pb-1">
                    <span
                      style={{ color: primaryColor }}
                      className="font-serif text-xl font-black italic"
                    >
                      ℞
                    </span>
                    <span className="text-xs font-extrabold text-[#1F2933]">
                      الوصفة العلاجية (Medical Prescription)
                    </span>
                  </div>

                  {(visit.prescriptions || []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#667085]">
                      لا توجد أدوية مضافة في هذه الوصفة حتى الآن.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200">
                      {visit.prescriptions.map((rx, idx) => (
                        <div
                          key={rx.id}
                          className="flex flex-wrap items-baseline justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <span className="ml-2 font-black text-[#0F766E]">{idx + 1}.</span>
                            <strong className="text-sm text-[#1F2933]" dir="ltr">
                              {rx.drugName}
                            </strong>
                            {rx.genericName && (
                              <span className="mr-1.5 text-[11px] text-[#667085]" dir="ltr">
                                ({rx.genericName})
                              </span>
                            )}
                            {rx.instructions && (
                              <p className="mt-0.5 pr-5 text-[11px] text-[#667085]">
                                • {rx.instructions}
                              </p>
                            )}
                          </div>

                          <div className="text-left font-bold text-[#1F2933]">
                            <span>{rx.dosage}</span>
                            <span className="mx-1.5 text-[#667085]">|</span>
                            <span>{rx.frequency}</span>
                            <span className="mx-1.5 text-[#667085]">|</span>
                            <span className="text-[#0F766E]">{rx.duration}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {visit.clinicalAdvice && (
                    <div className="rounded-lg bg-[#F7F9F8] px-3 py-2 text-xs">
                      <strong className="text-[#0F766E]">التعليمات للمريض: </strong>
                      <span>{visit.clinicalAdvice}</span>
                    </div>
                  )}

                  {visit.nextFollowUpDate && (
                    <div className="text-xs font-bold text-[#1F2933]">
                      موعد المراجعة القادمة: <span className="text-[#0F766E]">{visit.nextFollowUpDate}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ==============================================================
                6. SIGNATURE, STAMP & OFFICIAL CLINIC FOOTER
               ============================================================== */}
            <div className="mt-6 border-t border-slate-200 pt-3">
              <div className="flex items-end justify-between gap-4">
                <div className="space-y-0.5 text-[11px] text-[#667085]">
                  <p>
                    <strong>العنوان:</strong> {clinicSettings.city} — {clinicSettings.address}
                  </p>
                  <p>
                    <strong>الهاتف:</strong> {clinicSettings.phone}
                  </p>
                  {visit.copilotOverrides && visit.copilotOverrides.length > 0 && (
                    <p className="inline-flex items-center gap-1 text-[10px] text-[#067647]">
                      <ShieldCheck className="h-3 w-3" />
                      <span>تمت مراجعة وتوثيق تنبيهات السلامة الدوائية سريرياً</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 text-center">
                  {design?.doctorStampDataUrl && design.showDoctorStamp !== false && (
                    <img
                      src={design.doctorStampDataUrl}
                      alt="Doctor Stamp"
                      className="h-14 w-14 object-contain opacity-90"
                    />
                  )}
                  <div className="min-w-[140px]">
                    {design?.doctorSignatureDataUrl &&
                      design.showDoctorSignature !== false && (
                        <img
                          src={design.doctorSignatureDataUrl}
                          alt="Doctor Signature"
                          className="mx-auto mb-1 h-10 object-contain"
                        />
                      )}
                    <div className="border-t border-slate-400 pt-1 text-[11px] font-extrabold text-[#1F2933]">
                      توقيع وختم الطبيب
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
