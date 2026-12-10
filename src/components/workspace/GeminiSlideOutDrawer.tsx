'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalSignal,
  ClinicalVisit,
  PatientRecord,
  SpecialtyId,
  UiLanguage,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

export type DrawerTabId =
  | 'patients_archive'
  | 'appointments'
  | 'safety_audit'
  | 'settings';

export interface GeminiSlideOutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: DrawerTabId;
  clinicSettings: ClinicSettings;
  onUpdateSettings: (next: ClinicSettings) => void;
  patients: PatientRecord[];
  visits: ClinicalVisit[];
  onImportPatientsBatch?: (
    newPatients: PatientRecord[],
    newVisits: ClinicalVisit[]
  ) => void;
  onSelectPatientForVisit?: (patient: PatientRecord) => void;
  language?: UiLanguage;
  activeSignals?: ClinicalSignal[];
}

export function GeminiSlideOutDrawer({
  isOpen,
  onClose,
  initialTab = 'patients_archive',
  clinicSettings,
  onUpdateSettings,
  patients,
  visits,
  onImportPatientsBatch,
  onSelectPatientForVisit,
  language = 'ar',
  activeSignals = [],
}: GeminiSlideOutDrawerProps) {
  const isAr = language !== 'en';
  const [activeTab, setActiveTab] = useState<DrawerTabId>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.fileNumber.toLowerCase().includes(q) ||
        (p.phone || '').includes(q)
    );
  }, [patients, searchQuery]);

  if (!isOpen) return null;

  const handleBatchCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length <= 1) {
        setImportFeedback(
          isAr
            ? 'الملف فارغ أو لا يحتوي على صفوف بيانات صالحة.'
            : 'File is empty or contains no valid rows.'
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const importedPatients: PatientRecord[] = [];

      // Skip header line 0; format: fullName,age,gender,phone,allergies
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(/[,;]/).map((c) => c.trim());
        const fullName = cols[0];
        if (!fullName) continue;

        const age = parseInt(cols[1] || '30', 10) || 30;
        const genderRaw = (cols[2] || '').toLowerCase();
        const gender: 'male' | 'female' =
          genderRaw === 'female' || genderRaw === 'f' || genderRaw === 'أنثى'
            ? 'female'
            : 'male';
        const phone = cols[3] || '';
        const allergies = cols[4]
          ? cols[4]
              .split('|')
              .map((a) => a.trim())
              .filter(Boolean)
          : [];

        importedPatients.push({
          id: `pat-imp-${Date.now()}-${i}`,
          fileNumber: `LG-${1000 + patients.length + i}`,
          fullName,
          age,
          gender,
          phone,
          allergies,
          chronicDiseases: [],
          pastSurgeries: [],
          currentMedications: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      if (importedPatients.length > 0) {
        onImportPatientsBatch?.(importedPatients, []);
        setImportFeedback(
          isAr
            ? `تم استيراد (${importedPatients.length}) ملف مريض بنجاح ✓`
            : `Successfully imported ${importedPatients.length} patient records ✓`
        );
        setTimeout(() => setImportFeedback(null), 3500);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="glass-backdrop fixed inset-0 z-50 flex justify-end">
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="flex h-full w-full max-w-xl flex-col border-s border-slate-200 bg-[var(--clinic-card)] shadow-2xl dark:border-slate-800 dark:bg-[var(--clinic-card)]"
      >
        {/* Drawer Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-[var(--clinic-subtle)] px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)] dark:bg-teal-950 dark:text-teal-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[var(--clinic-ink)] dark:text-slate-100">
                {isAr ? 'إدارة السجل السريري وإعدادات العيادة' : 'Clinic Registry & Workspace Settings'}
              </h2>
              <p className="text-[11px] text-[var(--clinic-secondary)] dark:text-slate-400">
                {clinicSettings.clinicName} • {clinicSettings.doctorName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white p-2 text-[var(--clinic-secondary)] transition hover:text-[var(--clinic-ink)] dark:border-slate-700 dark:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1 border-b border-slate-100 bg-white p-2 text-[11px] dark:border-slate-800 dark:bg-[var(--clinic-card)]">
          {[
            {
              id: 'patients_archive' as DrawerTabId,
              label: isAr ? `المراجعون (${patients.length})` : `Patients (${patients.length})`,
              icon: Users,
            },
            {
              id: 'appointments' as DrawerTabId,
              label: isAr ? `الزيارات (${visits.length})` : `Visits (${visits.length})`,
              icon: Calendar,
            },
            {
              id: 'safety_audit' as DrawerTabId,
              label: isAr ? `تدقيق الأمان (${activeSignals.length})` : `Safety (${activeSignals.length})`,
              icon: ShieldAlert,
            },
            {
              id: 'settings' as DrawerTabId,
              label: isAr ? 'الإعدادات' : 'Settings',
              icon: Settings,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 font-extrabold transition ${
                  active
                    ? 'bg-[var(--clinic-accent)] text-white shadow-2xs'
                    : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)] dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* ================================================================
              TAB 1: PATIENTS ARCHIVE & CSV BATCH IMPORT
             ================================================================ */}
          {activeTab === 'patients_archive' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-[var(--clinic-secondary)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      isAr
                        ? 'ابحث بالاسم، رقم الملف، أو الهاتف...'
                        : 'Search by name, file number, or phone...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] py-2 pe-3 ps-9 text-xs outline-none focus:border-[var(--clinic-accent)] focus:bg-white dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleBatchCsvUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[color-mix(in_srgb,var(--clinic-accent)_40%,transparent)] bg-[var(--clinic-accent-soft)] px-3 py-2 text-xs font-extrabold text-[var(--clinic-accent)] transition hover:bg-[var(--clinic-accent)] hover:text-white"
                  title="CSV format: fullName,age,gender,phone,allergies"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{isAr ? 'استيراد CSV' : 'Import CSV'}</span>
                </button>
              </div>

              {importFeedback && (
                <div className="flex items-center gap-2 rounded-xl bg-[var(--alert-success)] px-3.5 py-2.5 text-xs font-bold text-white">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>{importFeedback}</span>
                </div>
              )}

              <div className="space-y-2">
                {filteredPatients.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs text-[var(--clinic-secondary)]">
                    {isAr ? 'لا توجد ملفات مطابقة للبحث.' : 'No matching patient records.'}
                  </p>
                ) : (
                  filteredPatients.map((pat) => (
                    <div
                      key={pat.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-[var(--clinic-subtle)] p-3.5 transition hover:border-[var(--clinic-accent)] dark:border-slate-700 dark:bg-slate-800/50"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-[var(--clinic-ink)] dark:text-slate-100">
                            {pat.fullName}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--clinic-secondary)] dark:bg-slate-900">
                            {pat.fileNumber}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--clinic-secondary)] dark:text-slate-400">
                          {pat.age} {isAr ? 'سنة' : 'yrs'} •{' '}
                          {pat.gender === 'male'
                            ? isAr
                              ? 'ذكر'
                              : 'Male'
                            : isAr
                              ? 'أنثى'
                              : 'Female'}
                          {pat.phone ? ` • ${pat.phone}` : ''}
                        </p>
                        {(pat.allergies || []).length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {pat.allergies.map((al) => (
                              <span
                                key={al}
                                className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--alert-critical)]"
                              >
                                {al}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {onSelectPatientForVisit && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectPatientForVisit(pat);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-[var(--clinic-accent)] px-3 py-2 text-xs font-extrabold text-white transition hover:opacity-95"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>{isAr ? 'فتح المعاينة' : 'Open Visit'}</span>
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 2: COMPLETED & RECENT CLINICAL VISITS
             ================================================================ */}
          {activeTab === 'appointments' && (
            <div className="space-y-2.5">
              {visits.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs text-[var(--clinic-secondary)]">
                  {isAr ? 'لا توجد زيارات مسجلة بعد.' : 'No clinical visits recorded yet.'}
                </p>
              ) : (
                visits.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-200 bg-[var(--clinic-subtle)] p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[var(--clinic-ink)] dark:text-slate-100">
                        #{v.queueNumber} — {v.patientName}
                      </span>
                      <span className="rounded-md bg-[var(--clinic-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--clinic-accent)]">
                        {v.visitDate}
                      </span>
                    </div>
                    {v.diagnosis && (
                      <p className="mt-1 font-semibold text-[var(--clinic-accent)]">
                        {isAr ? 'التشخيص: ' : 'Dx: '}
                        {v.diagnosis}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--clinic-secondary)]">
                      <span>
                        {isAr ? 'الأدوية: ' : 'Rx: '}
                        {(v.prescriptions || []).length} •{' '}
                        {isAr ? 'الفحوصات: ' : 'Orders: '}
                        {(v.diagnostics || []).length}
                      </span>
                      <span>
                        {v.feeCharged} {clinicSettings.currency || 'IQD'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ================================================================
              TAB 3: LIVE CLINICAL SAFETY AUDIT
             ================================================================ */}
          {activeTab === 'safety_audit' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[var(--clinic-border-strong)] bg-[color-mix(in_srgb,var(--clinic-accent-soft)_60%,transparent)] p-3.5 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-[var(--clinic-accent)]">
                  <Activity className="h-4 w-4" />
                  <span>
                    {isAr
                      ? 'تقرير الفحص الحتمي الفوري للجلسة الحالية'
                      : 'Active Session Deterministic Safety Audit'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--clinic-ink)]">
                  {isAr
                    ? `إجمالي الإشارات المرصودة حالياً: ${activeSignals.length}`
                    : `Total active clinical signals detected: ${activeSignals.length}`}
                </p>
              </div>

              {activeSignals.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs font-bold text-[var(--alert-success)]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isAr
                      ? 'جميع المعايير الدوائية والحيوية ضمن حدود الأمان.'
                      : 'All medication and vital parameters are within safe thresholds.'}
                  </span>
                </div>
              ) : (
                activeSignals.map((sig) => (
                  <div
                    key={sig.id}
                    className="rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <div className="font-extrabold text-[var(--clinic-ink)] dark:text-slate-100">
                      {isAr ? sig.titleAr : sig.titleEn}
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--clinic-secondary)] dark:text-slate-300">
                      {isAr ? sig.detailAr : sig.detailEn}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ================================================================
              TAB 4: CLINIC & SPECIALTY SETTINGS
             ================================================================ */}
          {activeTab === 'settings' && (
            <div className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'الاختصاص الطبي للعيادة' : 'Clinic Medical Specialty'}
                </label>
                <select
                  value={clinicSettings.specialtyId}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...clinicSettings,
                      specialtyId: e.target.value as SpecialtyId,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2.5 font-bold text-[var(--clinic-ink)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {Object.values(SPECIALTIES_CONFIG).map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {isAr ? sp.nameAr : sp.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-[var(--clinic-secondary)]">
                    {isAr ? 'اسم العيادة' : 'Clinic Name'}
                  </label>
                  <input
                    type="text"
                    value={clinicSettings.clinicName}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...clinicSettings,
                        clinicName: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 font-bold dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold text-[var(--clinic-secondary)]">
                    {isAr ? 'اسم الطبيب' : 'Doctor Name'}
                  </label>
                  <input
                    type="text"
                    value={clinicSettings.doctorName}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...clinicSettings,
                        doctorName: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 font-bold dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-[var(--clinic-secondary)]">
                    {isAr ? 'لغة الواجهة' : 'Workspace Language'}
                  </label>
                  <select
                    value={clinicSettings.language || 'ar'}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...clinicSettings,
                        language: e.target.value as UiLanguage,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 font-bold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="ar">العربية (RTL)</option>
                    <option value="en">English (LTR)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-bold text-[var(--clinic-secondary)]">
                    {isAr ? 'أجور الكشفية' : 'Consultation Fee'}
                  </label>
                  <input
                    type="number"
                    value={clinicSettings.consultationFee}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...clinicSettings,
                        consultationFee: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 font-bold dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-[var(--clinic-subtle)] p-3.5 dark:border-slate-700 dark:bg-slate-800/50">
                <label className="flex cursor-pointer items-center justify-between">
                  <span className="font-bold">
                    {isAr
                      ? 'إرفاق تأشيرات المجسم ثلاثي الأبعاد بالتقرير تلقائياً'
                      : 'Auto-attach 3D anatomical pins to clinical report'}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(clinicSettings.autoAttach3DToReport)}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...clinicSettings,
                        autoAttach3DToReport: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[var(--clinic-accent)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between">
                  <span className="font-bold">
                    {isAr
                      ? 'تقليل الحركة البصرية (Reduced Motion)'
                      : 'Reduced Motion Accessibility'}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(clinicSettings.reducedMotion)}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...clinicSettings,
                        reducedMotion: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[var(--clinic-accent)]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
