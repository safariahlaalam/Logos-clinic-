'use client';

import React, { useState, useEffect } from 'react';
import {
  Printer,
  X,
  Pill,
  FileText,
  FileCheck2,
  Send,
  Calendar,
  Phone,
  MapPin,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PrintDocumentMode,
  ReferralLetterData,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

interface PrescriptionPreviewModalProps {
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

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, isOpen]);

  if (!isOpen) return null;

  const specConfig =
    SPECIALTIES_CONFIG[clinicSettings.specialtyId] || SPECIALTIES_CONFIG.general_surgery;
  const activeReferral = referralData || visit.referralLetter;

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const showReportBody =
    mode === 'full_report_without_rx' || mode === 'full_report_with_rx';
  const showPrescriptions =
    mode === 'prescription_only' || mode === 'full_report_with_rx';
  const showReferral = mode === 'referral_letter';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm print:static print:bg-white print:p-0">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:border-none print:shadow-none">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode('prescription_only')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                mode === 'prescription_only'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Pill className="h-3.5 w-3.5" />
              <span>1. الوصفة فقط</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('full_report_without_rx')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                mode === 'full_report_without_rx'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>2. التقرير الطبي بدون الأدوية</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('full_report_with_rx')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                mode === 'full_report_with_rx'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>3. التقرير الطبي + الوصفة معاً</span>
            </button>

            {activeReferral && (
              <button
                type="button"
                onClick={() => setMode('referral_letter')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  mode === 'referral_letter'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                <Send className="h-3.5 w-3.5" />
                <span>ورقة التحويل</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              <span>طباعة الآن (Print)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="flex-1 overflow-y-auto bg-slate-100/70 p-4 sm:p-6 print:overflow-visible print:bg-white print:p-0">
          <div className="mx-auto min-h-[260mm] w-full max-w-[210mm] rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm print:min-h-0 print:max-w-none print:rounded-none print:border-none print:p-4 print:shadow-none">
            {/* Clinic & Doctor Header */}
            {clinicSettings.showHeaderOnPrint !== false && (
              <div
                className="flex flex-wrap items-start justify-between gap-4 border-b-2 pb-4"
                style={{ borderColor: specConfig.accentColor }}
              >
                <div>
                  <h1
                    className="text-xl font-extrabold"
                    style={{ color: specConfig.accentColor }}
                  >
                    {clinicSettings.clinicName || 'عيادة لوغوس التخصصية'}
                  </h1>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {clinicSettings.doctorTitle} {clinicSettings.doctorName}
                  </p>
                  <p className="text-xs font-semibold text-slate-600">
                    {specConfig.nameAr} — {specConfig.nameEn}
                  </p>
                  {clinicSettings.subSpecialty && (
                    <p className="text-[11px] text-slate-500">{clinicSettings.subSpecialty}</p>
                  )}
                </div>

                <div className="text-left text-xs text-slate-600 space-y-1">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                    <Calendar className="h-3.5 w-3.5 text-teal-600" />
                    <span>التاريخ: {visit.visitDate}</span>
                  </div>
                  {clinicSettings.phone && (
                    <div className="flex items-center justify-end gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      <span dir="ltr">{clinicSettings.phone}</span>
                    </div>
                  )}
                  {clinicSettings.address && (
                    <div className="flex items-center justify-end gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        {clinicSettings.city ? `${clinicSettings.city} - ` : ''}
                        {clinicSettings.address}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Patient Metadata Strip */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs sm:grid-cols-4">
              <div>
                <span className="text-slate-500">اسم المريض: </span>
                <strong className="text-slate-900">{visit.patientName}</strong>
              </div>
              <div>
                <span className="text-slate-500">العمر / الجنس: </span>
                <strong className="text-slate-900">
                  {visit.patientAge} سنة ({visit.patientGender === 'male' ? 'ذكر' : 'أنثى'})
                </strong>
              </div>
              <div>
                <span className="text-slate-500">رقم الدور / الملف: </span>
                <strong className="text-slate-900">#{visit.queueNumber}</strong>
              </div>
              <div>
                <span className="text-slate-500">نوع المستند: </span>
                <strong style={{ color: specConfig.accentColor }}>
                  {mode === 'prescription_only'
                    ? 'وصفة طبية (Rx)'
                    : mode === 'full_report_without_rx'
                    ? 'تقرير طبي مفصل'
                    : mode === 'referral_letter'
                    ? 'ورقة تحويل طبي'
                    : 'تقرير طبي + وصفة علاجية'}
                </strong>
              </div>
            </div>

            {/* ============================================================
                SECTION A: ورقة التحويل المنفصلة (Referral Letter)
               ============================================================ */}
            {showReferral && activeReferral && (
              <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-800">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-2">
                    <div>
                      <span className="text-xs text-slate-500">إلى الزميل الدكتور: </span>
                      <strong className="text-base text-indigo-950">
                        {activeReferral.referredToDoctorName || 'المحترم'}
                      </strong>
                    </div>
                    <span className="rounded-lg bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-800">
                      اختصاص: {activeReferral.referredToSpecialty}
                    </span>
                  </div>
                  {activeReferral.referredToHospitalOrClinic && (
                    <p className="mt-1 text-xs text-slate-600">
                      المؤسسة / العيادة: {activeReferral.referredToHospitalOrClinic}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="font-semibold text-slate-900 whitespace-pre-line">
                    {activeReferral.openingGreeting ||
                      `تحية طيبة زميلي العزيز د. ${activeReferral.referredToDoctorName} المحترم،`}
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    تفاصيل الحالة المرضية (Clinical Summary)
                  </h3>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                    {activeReferral.clinicalSummary ||
                      [visit.chiefComplaint, visit.examinationFindings, visit.diagnosis]
                        .filter(Boolean)
                        .join('\n')}
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/30 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    سبب التحويل المطلوب (Reason for Referral)
                  </h3>
                  <p className="whitespace-pre-line text-xs font-semibold leading-relaxed text-slate-900">
                    {activeReferral.reasonForReferral}
                  </p>
                </div>
              </div>
            )}

            {/* ============================================================
                SECTION B: التقرير الطبي الكامل (بدون أو مع الأدوية)
               ============================================================ */}
            {showReportBody && (
              <div className="mt-5 space-y-3.5 text-xs text-slate-800">
                {visit.chiefComplaint && (
                  <div className="rounded-xl border border-slate-200 p-3">
                    <h3 className="font-bold text-slate-900">
                      الشكوى الرئيسية والقصة المرضية (Chief Complaint & History)
                    </h3>
                    <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-700">
                      {visit.chiefComplaint}
                      {visit.historyOfPresentIllness
                        ? `\n${visit.historyOfPresentIllness}`
                        : ''}
                    </p>
                  </div>
                )}

                {visit.examinationFindings && (
                  <div className="rounded-xl border border-slate-200 p-3">
                    <h3 className="font-bold text-slate-900">
                      نتائج الفحص السريري (Clinical Examination)
                    </h3>
                    <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-700">
                      {visit.examinationFindings}
                    </p>
                  </div>
                )}

                {visit.diagnosis && (
                  <div className="rounded-xl border border-teal-200 bg-teal-50/30 p-3">
                    <h3 className="font-bold text-teal-950">
                      التشخيص الطبي (Diagnosis)
                    </h3>
                    <p className="mt-1 font-semibold text-teal-900">{visit.diagnosis}</p>
                  </div>
                )}

                {/* الإجراءات الطبية / الليزر / الحقن */}
                {visit.procedures && visit.procedures.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-3">
                    <h3 className="mb-1.5 font-bold text-slate-900">
                      الإجراءات المنفذة (Procedures & Interventions)
                    </h3>
                    <ul className="space-y-1 text-slate-700">
                      {visit.procedures.map((proc) => (
                        <li key={proc.id} className="flex items-center justify-between">
                          <span>
                            • <strong>{proc.name}</strong>
                            {proc.deviceOrMaterial ? ` — (${proc.deviceOrMaterial})` : ''}
                            {proc.targetArea ? ` [${proc.targetArea}]` : ''}
                            {proc.parameters ? ` • ${proc.parameters}` : ''}
                          </span>
                          {proc.sessionNumber && (
                            <span className="text-[11px] font-semibold text-slate-500">
                              جلسة {proc.sessionNumber}/{proc.totalSessions || proc.sessionNumber}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* التحاليل والأشعة الموحدة */}
                {visit.diagnostics && visit.diagnostics.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-3">
                    <h3 className="mb-1.5 font-bold text-slate-900">
                      التحاليل المختبرية والفحوصات الشعاعية (Labs & Radiology)
                    </h3>
                    <ul className="space-y-1 text-slate-700">
                      {visit.diagnostics.map((dg) => (
                        <li key={dg.id}>
                          • [{dg.type === 'radiology' ? 'أشعة' : 'تحليل'}] {dg.name}
                          {dg.resultSummary ? ` — النتيجة: ${dg.resultSummary}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* بيانات طب الأطفال إن وجدت */}
                {visit.pediatricsData && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3">
                    <h3 className="font-bold text-emerald-950">
                      قياسات النمو وإرشادات طب الأطفال
                    </h3>
                    <p className="mt-1 text-slate-700">
                      الوزن: <strong>{visit.pediatricsData.weightKg} كغم</strong> • الطول:{' '}
                      <strong>{visit.pediatricsData.heightCm} سم</strong> • العمر:{' '}
                      <strong>{visit.pediatricsData.ageMonths} شهر</strong>
                    </p>
                    {visit.pediatricsData.redFlagsChecked.length > 0 && (
                      <div className="mt-2 rounded-lg bg-rose-50 p-2 text-[11px] text-rose-900">
                        <strong>تنبيه للأهل (علامات تستدعي المراجعة الفورية):</strong>
                        <ul className="mt-1 list-disc pr-4">
                          {visit.pediatricsData.redFlagsChecked.map((rf) => (
                            <li key={rf}>{rf}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* لقطات والتأشيرات التشريحية ثلاثية الأبعاد (فقط إذا أُرفقت أو فُعلت في الإعدادات) */}
                {visit.anatomySnapshots && visit.anatomySnapshots.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-3">
                    <h3 className="mb-2 font-bold text-slate-900">
                      المخطط التشريحي التوضيحي
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {visit.anatomySnapshots.map((snap) => (
                        <div key={snap.id} className="rounded-lg border border-slate-100 p-2">
                          {snap.pins.map((p) => (
                            <div key={p.id} className="text-[11px] text-slate-700">
                              • <strong>{p.structureNameAr}</strong>
                              {p.note ? `: ${p.note}` : ''}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ============================================================
                SECTION C: الوصفة العلاجية (Rx)
               ============================================================ */}
            {showPrescriptions && (
              <div className="mt-5">
                <div className="mb-2 flex items-center gap-2 border-b border-slate-200 pb-1.5">
                  <span
                    className="font-serif text-2xl font-black italic"
                    style={{ color: specConfig.accentColor }}
                  >
                    Rx
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    الوصفة العلاجية (Medications & Dosage)
                  </span>
                </div>

                {visit.prescriptions && visit.prescriptions.length > 0 ? (
                  <table className="w-full border-collapse text-right text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="px-2.5 py-2 font-bold">#</th>
                        <th className="px-2.5 py-2 font-bold">اسم الدواء (Drug Name)</th>
                        <th className="px-2.5 py-2 font-bold">الجرعة والتكرار</th>
                        <th className="px-2.5 py-2 font-bold">المدة والتعليمات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visit.prescriptions.map((rx, idx) => (
                        <tr key={rx.id}>
                          <td className="px-2.5 py-2.5 font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-2.5 py-2.5" dir="ltr">
                            <div className="font-bold text-slate-900 text-left">
                              {rx.drugName}
                            </div>
                            {rx.genericName && (
                              <div className="text-[10px] text-slate-400 text-left">
                                ({rx.genericName})
                              </div>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 font-semibold text-slate-800">
                            {rx.dosage} — {rx.frequency}
                          </td>
                          <td className="px-2.5 py-2.5 text-slate-600">
                            {rx.duration}
                            {rx.instructions ? ` (${rx.instructions})` : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    لم يتم إدراج أدوية في هذه الوصفة.
                  </p>
                )}
              </div>
            )}

            {/* Clinical Advice & Doctor Signature Footer */}
            <div className="mt-8 flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 pt-4 text-xs">
              <div className="max-w-md space-y-1 text-slate-600">
                {visit.clinicalAdvice && (
                  <p>
                    <strong className="text-slate-800">ملاحظات وإرشادات: </strong>
                    {visit.clinicalAdvice}
                  </p>
                )}
                {visit.nextFollowUpDate && (
                  <p className="font-semibold text-teal-700">
                    موعد المراجعة القادمة: {visit.nextFollowUpDate}
                  </p>
                )}
              </div>

              <div className="text-center">
                <div className="h-10 w-36 border-b border-dashed border-slate-400" />
                <p className="mt-1 font-bold text-slate-800">
                  {clinicSettings.doctorTitle} {clinicSettings.doctorName}
                </p>
                <p className="text-[10px] text-slate-400">توقيع وختم الطبيب</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
