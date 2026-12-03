// src/components/patient/CleanPatientHeader.tsx
'use client';

import React, { useState } from 'react';
import {
  FileClock,
  ShieldAlert,
  ShieldCheck,
  X,
  Calendar,
  Pill,
  Stethoscope,
  Activity,
} from 'lucide-react';
import { ClinicalVisit, PatientRecord, UiLanguage } from '@/types/logos';

interface CleanPatientHeaderProps {
  activeVisit: ClinicalVisit;
  visits: ClinicalVisit[];
  onSelectVisit: (visitId: string) => void;
  activePatient: PatientRecord | null;
  lang: UiLanguage;
}

export default function CleanPatientHeader({
  activeVisit,
  visits,
  onSelectVisit,
  activePatient,
  lang,
}: CleanPatientHeaderProps) {
  const isArabic = lang === 'ar';
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyViewMode, setHistoryViewMode] = useState<'quick' | 'detailed'>('quick');

  // الزيارات السابقة لنفس المريض في النظام
  const previousVisits = visits.filter(
    (v) =>
      v.id !== activeVisit.id &&
      (v.patientId === activeVisit.patientId ||
        v.patientName.trim() === activeVisit.patientName.trim())
  );

  const hasPriorHistory =
    previousVisits.length > 0 ||
    Boolean(activePatient?.pastSurgeries?.length) ||
    Boolean(activePatient?.currentMedications?.length);

  const allergies = activePatient?.allergies || [];
  const chronicDiseases = activePatient?.chronicDiseases || [];

  return (
    <>
      <div className="rounded-2xl border border-clinic-border bg-clinic-card px-4 py-3.5 shadow-clinical">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* القسم الأيمن: رقم الدور + الاسم + العمر + الجنس */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--specialty-accent)] text-sm font-black text-white shadow-xs">
              #{activeVisit.queueNumber}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={activeVisit.id}
                  onChange={(e) => onSelectVisit(e.target.value)}
                  aria-label={isArabic ? 'اختيار المريض' : 'Select Patient'}
                  className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-1.5 text-sm font-extrabold text-clinic-ink outline-none focus:border-[var(--specialty-accent)]"
                >
                  {visits.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.patientName}
                    </option>
                  ))}
                </select>

                <span className="rounded-lg bg-clinic-subtle px-2.5 py-1 text-xs font-bold text-clinic-secondary">
                  {activeVisit.patientAge} {isArabic ? 'سنة' : 'yrs'} •{' '}
                  {activeVisit.patientGender === 'male'
                    ? isArabic
                      ? 'ذكر'
                      : 'Male'
                    : isArabic
                    ? 'أنثى'
                    : 'Female'}
                </span>
              </div>

              {/* شارات الحساسية الحمراء والأمراض المزمنة فقط */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {allergies.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/50 bg-rose-600/15 px-3 py-0.5 font-extrabold text-rose-600 dark:text-rose-400">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isArabic ? 'حساسية:' : 'Allergy:'} {allergies.join('، ')}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    <span>{isArabic ? 'لا توجد حساسية مسجلة' : 'No Known Allergies'}</span>
                  </span>
                )}

                {chronicDiseases.map((disease, idx) => (
                  <span
                    key={idx}
                    className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300"
                  >
                    {disease}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* القسم الأيسر: زر السجل المرضي السابق فقط (إذا وُجد) */}
          {hasPriorHistory && (
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2 text-xs font-extrabold text-clinic-ink transition hover:border-[var(--specialty-accent)] hover:text-[var(--specialty-accent)]"
            >
              <FileClock className="h-4 w-4 text-[var(--specialty-accent)]" />
              <span>
                {isArabic
                  ? `السجل المرضي (${previousVisits.length})`
                  : `Medical History (${previousVisits.length})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* نافذة المراجعة السريعة / المطولة للسجل المرضي */}
      {historyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-clinic-border bg-clinic-subtle px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-clinic-ink">
                  {isArabic
                    ? `السجل المرضي السابق — ${activeVisit.patientName}`
                    : `Medical Record — ${activeVisit.patientName}`}
                </h3>
                <p className="text-[11px] text-clinic-secondary">
                  {activeVisit.patientAge} {isArabic ? 'سنة' : 'yrs'} •{' '}
                  {allergies.length > 0
                    ? `${isArabic ? 'حساسية:' : 'Allergies:'} ${allergies.join('، ')}`
                    : isArabic
                    ? 'بدون حساسية'
                    : 'NKDA'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-xl border border-clinic-border bg-clinic-card p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setHistoryViewMode('quick')}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      historyViewMode === 'quick'
                        ? 'bg-[var(--specialty-accent)] text-white'
                        : 'text-clinic-secondary'
                    }`}
                  >
                    {isArabic ? 'مراجعة سريعة' : 'Quick Review'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryViewMode('detailed')}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      historyViewMode === 'detailed'
                        ? 'bg-[var(--specialty-accent)] text-white'
                        : 'text-clinic-secondary'
                    }`}
                  >
                    {isArabic ? 'مراجعة مطولة' : 'Detailed Record'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(false)}
                  className="rounded-lg p-1.5 text-clinic-secondary hover:bg-clinic-card hover:text-clinic-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs">
              {previousVisits.length === 0 ? (
                <p className="py-6 text-center text-clinic-secondary">
                  {isArabic
                    ? 'لا توجد زيارات سابقة مسجلة، توجد بيانات أساسية فقط.'
                    : 'No prior visits recorded.'}
                </p>
              ) : (
                previousVisits.map((v) => (
                  <div
                    key={v.id}
                    className="space-y-2 rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3.5"
                  >
                    <div className="flex items-center justify-between border-b border-clinic-border pb-2">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-clinic-ink">
                        <Calendar className="h-3.5 w-3.5 text-[var(--specialty-accent)]" />
                        {v.visitDate}
                      </span>
                      <span className="rounded-md bg-[var(--specialty-accent)]/15 px-2 py-0.5 font-bold text-[var(--specialty-accent)]">
                        {v.diagnosis || v.chiefComplaint || (isArabic ? 'استشارة' : 'Visit')}
                      </span>
                    </div>

                    {historyViewMode === 'quick' ? (
                      <div className="flex flex-wrap gap-3 text-[11px] text-clinic-secondary">
                        <span>
                          <strong>{isArabic ? 'الشكوى:' : 'CC:'}</strong>{' '}
                          {v.chiefComplaint || '-'}
                        </span>
                        <span>
                          <strong>{isArabic ? 'الأدوية:' : 'Rx:'}</strong>{' '}
                          {v.prescriptions.map((p) => p.drugName).join('، ') || '-'}
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {v.vitalSigns && (v.vitalSigns.bp || v.vitalSigns.hr) && (
                          <div className="flex items-center gap-1.5 font-mono text-[11px] text-clinic-secondary">
                            <Activity className="h-3.5 w-3.5 text-teal-600" />
                            <span>
                              BP: {v.vitalSigns.bp || '-'} | HR: {v.vitalSigns.hr || '-'} | Temp:{' '}
                              {v.vitalSigns.temp || '-'} | SpO₂: {v.vitalSigns.spo2 || '-'}
                            </span>
                          </div>
                        )}
                        {v.historyOfPresentIllness && (
                          <p>
                            <strong>{isArabic ? 'القصة المرضية:' : 'HPI:'}</strong>{' '}
                            {v.historyOfPresentIllness}
                          </p>
                        )}
                        {v.examinationFindings && (
                          <p>
                            <Stethoscope className="me-1 inline h-3.5 w-3.5 text-teal-600" />
                            <strong>{isArabic ? 'الفحص:' : 'Exam:'}</strong>{' '}
                            {v.examinationFindings}
                          </p>
                        )}
                        {v.prescriptions.length > 0 && (
                          <div>
                            <Pill className="me-1 inline h-3.5 w-3.5 text-teal-600" />
                            <strong>{isArabic ? 'العلاج المصروف:' : 'Medications:'}</strong>
                            <ul className="mt-1 list-disc ps-5 text-[11px] text-clinic-secondary">
                              {v.prescriptions.map((rx) => (
                                <li key={rx.id}>
                                  <span dir="ltr" className="font-mono font-bold text-clinic-ink">
                                    {rx.drugName}
                                  </span>{' '}
                                  — {rx.dosage} ({rx.frequency} • {rx.duration})
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
