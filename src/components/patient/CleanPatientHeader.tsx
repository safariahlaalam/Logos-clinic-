'use client';

import React from 'react';
import {
  User,
  AlertOctagon,
  HeartPulse,
  History,
  FileCheck2,
} from 'lucide-react';
import { PatientRecord, ClinicalVisit, UiLanguage } from '@/types/logos';

export interface CleanPatientHeaderProps {
  patient: PatientRecord;
  visit: ClinicalVisit;
  previousVisits?: ClinicalVisit[];
  lang: UiLanguage;
  onEditPatientHistory?: () => void;
}

export function CleanPatientHeader({
  patient,
  visit,
  previousVisits = [],
  lang,
  onEditPatientHistory,
}: CleanPatientHeaderProps) {
  const isAr = lang === 'ar';

  const hasAllergies = (patient.allergies || []).length > 0;
  const hasChronic = (patient.chronicDiseases || []).length > 0;
  const hasSurgeries = (patient.pastSurgeries || []).length > 0;
  const completedPastVisits = previousVisits.filter(
    (v) => v.id !== visit.id && (v.diagnosis || v.chiefComplaint)
  );
  const hasAnyPersonalRecord =
    hasAllergies ||
    hasChronic ||
    hasSurgeries ||
    completedPastVisits.length > 0;

  return (
    <section
      dir={isAr ? 'rtl' : 'ltr'}
      className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical transition-all"
    >
      {/* الصف العلوي: الاسم والعمر والجنس فقط */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-600/15 text-teal-600 dark:text-teal-300">
            <User className="h-5 w-5" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-extrabold text-clinic-ink sm:text-lg">
                {patient.fullName}
              </h1>
              <span className="rounded-lg bg-clinic-subtle px-2.5 py-0.5 text-xs font-bold text-clinic-secondary">
                {patient.age}{' '}
                {patient.ageUnit === 'months'
                  ? isAr
                    ? 'شهر'
                    : 'mo'
                  : isAr
                  ? 'سنة'
                  : 'yrs'}{' '}
                •{' '}
                {patient.gender === 'male'
                  ? isAr
                    ? 'ذكر'
                    : 'Male'
                  : isAr
                  ? 'أنثى'
                  : 'Female'}
              </span>
            </div>

            {patient.fileNumber && (
              <p className="mt-0.5 font-mono text-[11px] text-clinic-muted">
                {isAr ? 'رقم الملف:' : 'File #:'} {patient.fileNumber}
              </p>
            )}
          </div>
        </div>

        {onEditPatientHistory && (
          <button
            type="button"
            onClick={onEditPatientHistory}
            className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-1.5 text-xs font-bold text-clinic-secondary transition hover:border-teal-600/40 hover:text-clinic-ink"
          >
            {isAr ? 'تحديث السجل الشخصي' : 'Update History'}
          </button>
        )}
      </div>

      {/* ملخص السجل الشخصي السابق (يظهر فقط إذا كان للمريض سجل أو سوابق) */}
      {hasAnyPersonalRecord && (
        <div className="mt-3.5 space-y-2 border-t border-clinic-border pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* الحساسية الدوائية */}
            {hasAllergies && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-bold text-rose-700 dark:text-rose-300">
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {isAr ? 'حساسية:' : 'Allergy:'}{' '}
                  {patient.allergies.join(' • ')}
                </span>
              </div>
            )}

            {/* الأمراض المزمنة */}
            {hasChronic && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-800 dark:text-amber-300">
                <HeartPulse className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {isAr ? 'أمراض مزمنة:' : 'Chronic:'}{' '}
                  {patient.chronicDiseases.join(' • ')}
                </span>
              </div>
            )}

            {/* العمليات السابقة */}
            {hasSurgeries && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-800 dark:text-sky-300">
                <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {isAr ? 'عمليات سابقة:' : 'Past Surgeries:'}{' '}
                  {patient.pastSurgeries.join(' • ')}
                </span>
              </div>
            )}
          </div>

          {/* ملخص آخر زيارة سابقة إن وجدت */}
          {completedPastVisits.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl bg-clinic-subtle/70 px-3 py-2 text-xs text-clinic-secondary">
              <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
              <div>
                <span className="font-bold text-clinic-ink">
                  {isAr
                    ? `ملخص السجل السابق (${completedPastVisits.length} زيارات): `
                    : `Previous Record Summary (${completedPastVisits.length} visits): `}
                </span>
                <span>
                  {completedPastVisits[0].visitDate} —{' '}
                  {completedPastVisits[0].diagnosis ||
                    completedPastVisits[0].chiefComplaint}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default CleanPatientHeader;
