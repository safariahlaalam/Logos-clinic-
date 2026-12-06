'use client';

import React, { useMemo } from 'react';
import { AlertTriangle, History, User } from 'lucide-react';
import { PatientRecord } from '@/types/logos';

interface CleanPatientHeaderProps {
  patientName: string;
  onPatientNameChange: (name: string) => void;
  patientsDatabase: PatientRecord[];
  onSelectMatchedPatient: (patient: PatientRecord) => void;
  onOpenPreviousHistoryModal: (patient: PatientRecord) => void;
}

export function CleanPatientHeader({
  patientName,
  onPatientNameChange,
  patientsDatabase,
  onSelectMatchedPatient,
  onOpenPreviousHistoryModal,
}: CleanPatientHeaderProps) {
  const safePatients = Array.isArray(patientsDatabase) ? patientsDatabase : [];

  const matchedPatient = useMemo(() => {
    const normalized = patientName.trim().toLowerCase();
    if (normalized.length < 2) return null;
    return (
      safePatients.find(
        (p) => (p.fullName || '').trim().toLowerCase() === normalized
      ) || null
    );
  }, [patientName, safePatients]);

  const partialMatches = useMemo(() => {
    const normalized = patientName.trim().toLowerCase();
    if (normalized.length < 2 || matchedPatient) return [];
    return safePatients
      .filter((p) =>
        (p.fullName || '').trim().toLowerCase().includes(normalized)
      )
      .slice(0, 5);
  }, [patientName, safePatients, matchedPatient]);

  const allergiesList = useMemo(() => {
    if (!matchedPatient) return [];
    // Older saved records may still hold allergies as a single string.
    const raw: unknown = matchedPatient.allergies;
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (typeof raw === 'string' && raw.trim() && raw.trim() !== 'لا يوجد') {
      return [raw.trim()];
    }
    return [];
  }, [matchedPatient]);

  return (
    <div className="relative rounded-2xl border border-clinic-border bg-clinic-card px-4 py-3 shadow-clinical">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* حقل اسم المريض فقط */}
        <div className="flex min-w-[240px] flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600/10 text-teal-600">
            <User className="h-4 w-4" />
          </div>
          <input
            type="text"
            value={patientName}
            onChange={(e) => onPatientNameChange(e.target.value)}
            placeholder="اسم المريض..."
            className="w-full bg-transparent text-sm font-extrabold text-clinic-ink outline-none placeholder:font-normal placeholder:text-clinic-muted"
          />
        </div>

        {/* مؤشر الحساسية المحتملة + أيقونة السجل القديم عند المطابقة */}
        <div className="flex items-center gap-2">
          {allergiesList.length > 0 && (
            <span
              title={`حساسية مسجلة: ${allergiesList.join('، ')}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 py-1 text-xs font-extrabold text-rose-600 dark:text-rose-300"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>حساسية: {allergiesList.join('، ')}</span>
            </span>
          )}

          {matchedPatient && (
            <button
              type="button"
              onClick={() => onOpenPreviousHistoryModal(matchedPatient)}
              title="عرض السجل الطبي السابق للمريض"
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/35 bg-teal-600/10 px-3 py-1.5 text-xs font-extrabold text-teal-700 transition hover:bg-teal-600 hover:text-white dark:text-teal-300"
            >
              <History className="h-4 w-4" />
              <span>السجل السابق</span>
            </button>
          )}
        </div>
      </div>

      {/* قائمة مطابقة سريعة عند كتابة الاسم */}
      {partialMatches.length > 0 && (
        <div className="absolute inset-x-4 top-full z-30 mt-1 rounded-xl border border-clinic-border bg-clinic-card p-1.5 shadow-xl">
          {partialMatches.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectMatchedPatient(p)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-start text-xs font-bold text-clinic-ink hover:bg-clinic-subtle"
            >
              <span>{p.fullName}</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-teal-600">
                <History className="h-3.5 w-3.5" />
                <span>سجل محفوظ</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
