'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  Phone,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  UploadCloud,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalSignal,
  ClinicalVisit,
  ImportedPatientRecord,
  OrbBotMood,
  PatientRecord,
  SpecialtyId,
  UiLanguage,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';
import { LogosCompanionOrb } from '@/components/ai/MedicalAiChatbot';

export type DrawerTabId = 'settings' | 'account' | 'import_legacy' | 'patients_archive';

type RegistryFilterId = 'all' | 'today' | 'waiting' | 'in_consultation' | 'completed' | 'imported';

interface GeminiSlideOutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: DrawerTabId;
  clinicSettings: ClinicSettings;
  onUpdateSettings: (next: ClinicSettings) => void;
  patients: PatientRecord[];
  visits: ClinicalVisit[];
  onImportPatientsBatch: (
    newPatients: PatientRecord[],
    newVisits: ClinicalVisit[]
  ) => void;
  onSelectPatientForVisit?: (patient: PatientRecord) => void;
  /** Optional Phase 3 & Phase 8 synchronized props (100% backward compatible) */
  language?: UiLanguage;
  activeSignals?: ClinicalSignal[];
  onOpenCopilotChat?: () => void;
}

const LOGOS_TARGET_FIELDS = [
  { id: 'auto', labelAr: 'كشف تلقائي (AI Auto)', labelEn: 'AI Auto-Detect' },
  { id: 'fullName', labelAr: 'الاسم الكامل للمريض', labelEn: 'Patient Full Name' },
  { id: 'age', labelAr: 'العمر', labelEn: 'Age' },
  { id: 'gender', labelAr: 'الجنس', labelEn: 'Gender' },
  { id: 'phone', labelAr: 'رقم الهاتف', labelEn: 'Phone Number' },
  { id: 'diagnosis', labelAr: 'التشخيص', labelEn: 'Diagnosis' },
  { id: 'chiefComplaint', labelAr: 'الشكوى الرئيسية', labelEn: 'Chief Complaint' },
  { id: 'medications', labelAr: 'الأدوية / الوصفة', labelEn: 'Medications' },
  { id: 'allergies', labelAr: 'التحسس الدوائي', labelEn: 'Allergies' },
  { id: 'visitDate', labelAr: 'تاريخ الزيارة', labelEn: 'Visit Date' },
  { id: 'ignore', labelAr: 'دمج كملاحظة إضافية', labelEn: 'Append as Note' },
];

export function GeminiSlideOutDrawer({
  isOpen,
  onClose,
  initialTab = 'settings',
  clinicSettings,
  onUpdateSettings,
  patients,
  visits,
  onImportPatientsBatch,
  onSelectPatientForVisit,
  language,
  activeSignals = [],
  onOpenCopilotChat,
}: GeminiSlideOutDrawerProps) {
  const activeLang: UiLanguage = language || clinicSettings.language || 'ar';
  const isAr = activeLang !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';

  const [activeTab, setActiveTab] = useState<DrawerTabId>(initialTab);

  // Settings local draft
  const [draftSettings, setDraftSettings] = useState<ClinicSettings>(clinicSettings);
  const [settingsSavedToast, setSettingsSavedToast] = useState(false);

  // Staged File Import & Migration Center state (Phase 3.2)
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [rawImportText, setRawImportText] = useState('');
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [isMappingAI, setIsMappingAI] = useState(false);
  const [mappedPreview, setMappedPreview] = useState<ImportedPatientRecord[]>([]);
  const [importErrorMsg, setImportErrorMsg] = useState<string | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);
  const [lastImportedIds, setLastImportedIds] = useState<string[]>([]);

  // Patient Registry filters (Phase 3.1)
  const [archiveQuery, setArchiveQuery] = useState('');
  const [registryFilter, setRegistryFilter] = useState<RegistryFilterId>('all');
  const [dateFilter, setDateFilter] = useState('');

  useEffect(() => {
    setDraftSettings(clinicSettings);
  }, [clinicSettings]);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Synchronized Orb-Bot Mood from active clinical signals
  const drawerOrbMood = useMemo<OrbBotMood>(() => {
    if (activeSignals.some((s) => s.severity === 'critical' && !s.acknowledgedAt)) {
      return 'critical';
    }
    if (activeSignals.some((s) => s.severity === 'high' || s.severity === 'caution')) {
      return 'caution';
    }
    if (isMappingAI) return 'thinking';
    if (activeSignals.length > 0) return 'insight';
    return 'idle';
  }, [activeSignals, isMappingAI]);

  const unackCriticalSignals = useMemo(
    () => activeSignals.filter((s) => s.severity === 'critical' && !s.acknowledgedAt),
    [activeSignals]
  );

  const highOrCautionSignals = useMemo(
    () => activeSignals.filter((s) => s.severity === 'high' || s.severity === 'caution'),
    [activeSignals]
  );

  // Parse raw CSV / TSV / JSON rows
  const parsedRawRows = useMemo<Record<string, unknown>[]>(() => {
    const trimmed = rawImportText.trim();
    if (!trimmed) return [];

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // Fallback to CSV
      }
    }

    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return lines.map((line, i) => ({ raw_record: line, row: i + 1 }));
    }

    const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(delimiter).map((h) => h.trim().replace(/^"|"$/g, ''));

    return lines.slice(1).map((line) => {
      const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h || `col_${idx + 1}`] = cols[idx] || '';
      });
      return obj;
    });
  }, [rawImportText]);

  const detectedColumns = useMemo(() => {
    if (parsedRawRows.length === 0) return [];
    return Object.keys(parsedRawRows[0]);
  }, [parsedRawRows]);

  // Duplicate detection against existing clinic patients
  const duplicatePhonesSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of patients) {
      const cleanPhone = String(p.phone || '').replace(/[^\d]/g, '');
      if (cleanPhone.length >= 7) set.add(cleanPhone);
    }
    return set;
  }, [patients]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const filteredPatients = useMemo(() => {
    const q = archiveQuery.trim().toLowerCase();

    return patients.filter((p) => {
      const patVisits = visits.filter((v) => v.patientId === p.id);

      if (registryFilter === 'today') {
        const hasToday =
          patVisits.some((v) => v.visitDate === todayIso) ||
          p.createdAt.slice(0, 10) === todayIso;
        if (!hasToday) return false;
      } else if (registryFilter === 'waiting') {
        if (!patVisits.some((v) => v.status === 'waiting')) return false;
      } else if (registryFilter === 'in_consultation') {
        if (!patVisits.some((v) => v.status === 'in_consultation')) return false;
      } else if (registryFilter === 'completed') {
        if (!patVisits.some((v) => v.status === 'completed')) return false;
      } else if (registryFilter === 'imported') {
        if (!p.importedFromLegacy) return false;
      }

      if (dateFilter) {
        const matchesDate =
          patVisits.some((v) => v.visitDate === dateFilter) ||
          p.createdAt.slice(0, 10) === dateFilter;
        if (!matchesDate) return false;
      }

      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.phone.includes(q) ||
        p.fileNumber.toLowerCase().includes(q) ||
        (p.chronicDiseases || []).some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [patients, visits, archiveQuery, registryFilter, dateFilter, todayIso]);

  if (!isOpen) return null;

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(draftSettings);
    setSettingsSavedToast(true);
    setTimeout(() => setSettingsSavedToast(false), 3000);
  };

  const handleFileImportUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setImportErrorMsg(null);
    setImportSuccessMsg(null);
    setMappedPreview([]);
    setColumnMapping({});

    const reader = new FileReader();
    reader.onload = () => {
      setRawImportText(String(reader.result || ''));
    };
    reader.onerror = () => {
      setImportErrorMsg(
        isAr
          ? 'تعذّر قراءة الملف المحدد. يرجى التأكد من ترميز UTF-8.'
          : 'Unable to read file. Please verify UTF-8 encoding.'
      );
    };
    reader.readAsText(file);
  };

  const handleRunAiMapping = async () => {
    if (parsedRawRows.length === 0) return;

    setIsMappingAI(true);
    setImportSuccessMsg(null);
    setImportErrorMsg(null);

    const activeMapping: Record<string, string> = {};
    Object.entries(columnMapping).forEach(([col, target]) => {
      if (target && target !== 'auto') activeMapping[col] = target;
    });

    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'legacy_patient_import',
          specialtyId: clinicSettings.specialtyId,
          rows: parsedRawRows,
          columnMapping: activeMapping,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.records)) {
          setMappedPreview(data.records);
          setIsMappingAI(false);
          return;
        }
      }
      setImportErrorMsg(
        isAr
          ? 'تعذّر تحليل السجلات عبر الخادم. تحقق من صيغة البيانات.'
          : 'Failed to analyze records on server. Check data format.'
      );
    } catch {
      setImportErrorMsg(
        isAr ? 'حدث خطأ في الشبكة أثناء تحليل الملف.' : 'Network error during file analysis.'
      );
    } finally {
      setIsMappingAI(false);
    }
  };

  const handleConfirmImportIntoSystem = () => {
    if (mappedPreview.length === 0) return;
    const nowIso = new Date().toISOString();

    const createdPatients: PatientRecord[] = mappedPreview.map((item, idx) => ({
      id: item.mappedPatient.id || `pat-imp-${Date.now()}-${idx}`,
      fileNumber: item.mappedPatient.fileNumber || `IMP-${2000 + idx}`,
      fullName:
        item.mappedPatient.fullName ||
        (isAr ? `مراجع مستورد #${idx + 1}` : `Imported Patient #${idx + 1}`),
      age: item.mappedPatient.age || 30,
      ageUnit: 'years',
      gender: item.mappedPatient.gender || 'male',
      phone: item.mappedPatient.phone || '07700000000',
      allergies: item.mappedPatient.allergies || [],
      chronicDiseases: item.mappedPatient.chronicDiseases || [],
      pastSurgeries: item.mappedPatient.pastSurgeries || [],
      currentMedications: item.mappedPatient.currentMedications || [],
      importedFromLegacy: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

    const createdVisits: ClinicalVisit[] = mappedPreview
      .filter((item) => item.mappedLastVisit)
      .map((item, idx) => {
        const pat = createdPatients[idx];
        return {
          id: `vis-imp-${Date.now()}-${idx}`,
          patientId: pat.id,
          patientName: pat.fullName,
          patientAge: pat.age,
          patientGender: pat.gender,
          patientPhone: pat.phone,
          specialtyId: clinicSettings.specialtyId,
          visitKind: 'follow_up',
          queueNumber: 900 + idx,
          status: 'completed',
          visitDate: item.mappedLastVisit?.visitDate || nowIso.slice(0, 10),
          chiefComplaint: item.mappedLastVisit?.chiefComplaint || 'سجل مستورد',
          historyOfPresentIllness: '',
          examinationFindings: '',
          diagnosis: item.mappedLastVisit?.diagnosis || 'متابعة سجل قديم',
          procedures: [],
          diagnostics: [],
          prescriptions: [],
          clinicalAdvice: item.mappedLastVisit?.clinicalAdvice || '',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      });

    onImportPatientsBatch(createdPatients, createdVisits);
    setLastImportedIds(createdPatients.map((p) => p.id));
    setImportSuccessMsg(
      isAr
        ? `تم استيراد ودمج ${createdPatients.length} مراجع و ${createdVisits.length} زيارة في سجل العيادة بنجاح!`
        : `Successfully imported ${createdPatients.length} patients and ${createdVisits.length} visits!`
    );
    setMappedPreview([]);
    setRawImportText('');
    setImportFileName(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      {/* Backdrop click to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Slide-out Drawer */}
      <aside
        dir={dir}
        className="flex h-full w-full max-w-2xl flex-col border-s border-slate-200 bg-[#F7F9F8] shadow-2xl dark:border-slate-800 dark:bg-[#0B1220]"
      >
        {/* Top Drawer Header with Synchronized LOGOS Companion Orb-Bot */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#FFFFFF] px-5 py-3.5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-3 min-w-0">
            <LogosCompanionOrb
              mood={drawerOrbMood}
              size="md"
              reducedMotion={Boolean(clinicSettings.reducedMotion)}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
                  {isAr ? 'مركز إدارة العيادة والسجلات' : 'Clinic Operations & Registry'}
                </h2>
                {unackCriticalSignals.length > 0 && onOpenCopilotChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCopilotChat();
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[#B42318] px-2 py-0.5 text-[10px] font-extrabold text-white"
                  >
                    <AlertOctagon className="h-3 w-3" />
                    <span>
                      {isAr
                        ? `${unackCriticalSignals.length} إنذار سريري`
                        : `${unackCriticalSignals.length} Critical`}
                    </span>
                  </button>
                )}
              </div>
              <p className="truncate text-[11px] text-[#667085] dark:text-slate-400">
                {clinicSettings.clinicName} • {clinicSettings.doctorTitle}{' '}
                {clinicSettings.doctorName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-[#F7F9F8] p-2 text-[#667085] transition hover:bg-slate-200/70 hover:text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            title={isAr ? 'إغلاق القائمة' : 'Close Drawer'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Synchronized Active Clinical Safety Strip (when alerts exist) */}
        {(unackCriticalSignals.length > 0 || highOrCautionSignals.length > 0) && (
          <div
            className={`flex items-center justify-between gap-2 border-b px-5 py-2.5 text-xs ${
              unackCriticalSignals.length > 0
                ? 'border-[#B42318]/30 bg-rose-50/90 text-[#7A271A] dark:bg-rose-950/40 dark:text-rose-200'
                : 'border-[#B45309]/30 bg-amber-50/90 text-amber-950 dark:bg-amber-950/35 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span className="truncate font-bold">
                {isAr
                  ? (unackCriticalSignals[0] || highOrCautionSignals[0]).titleAr
                  : (unackCriticalSignals[0] || highOrCautionSignals[0]).titleEn}
              </span>
            </div>
            {onOpenCopilotChat && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCopilotChat();
                }}
                className="shrink-0 rounded-lg bg-[#0F766E] px-2.5 py-1 text-[10px] font-extrabold text-white transition hover:opacity-95"
              >
                {isAr ? 'مراجعة في المساعد' : 'Review in Assistant'}
              </button>
            )}
          </div>
        )}

        {/* Navigation Pills */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-[#FFFFFF] p-3 dark:border-slate-800 dark:bg-[#111827] sm:grid-cols-4">
          {[
            {
              id: 'patients_archive',
              label: isAr
                ? `سجل المراجعين (${patients.length})`
                : `Patients (${patients.length})`,
              icon: Users,
            },
            {
              id: 'import_legacy',
              label: isAr ? 'استيراد الملفات' : 'Import Center',
              icon: UploadCloud,
            },
            {
              id: 'settings',
              label: isAr ? 'الإعدادات' : 'Settings',
              icon: Settings,
            },
            {
              id: 'account',
              label: isAr ? 'الحساب والترخيص' : 'Account & Plan',
              icon: UserCircle2,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as DrawerTabId)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-extrabold transition ${
                  active
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'bg-[#F7F9F8] text-[#667085] hover:bg-[#E6F4F1]/70 hover:text-[#1F2933] dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Drawer Content Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* ================================================================
              TAB 1: سجل المراجعين المتكامل (Patient Registry & Status Filters)
             ================================================================ */}
          {activeTab === 'patients_archive' && (
            <div className="space-y-3">
              {/* Search & Date Row */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="relative sm:col-span-2">
                  <Search
                    className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085] ${
                      isAr ? 'right-3' : 'left-3'
                    }`}
                  />
                  <input
                    type="text"
                    value={archiveQuery}
                    onChange={(e) => setArchiveQuery(e.target.value)}
                    placeholder={
                      isAr
                        ? 'ابحث بالاسم، الهاتف، رقم الملف، أو الحالة المزمنة...'
                        : 'Search by name, phone, file #, or condition...'
                    }
                    className={`w-full rounded-xl border border-slate-200 bg-[#FFFFFF] py-2.5 text-xs text-[#1F2933] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100 ${
                      isAr ? 'pr-9 pl-3' : 'pl-9 pr-3'
                    }`}
                  />
                </div>

                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-[#FFFFFF] px-3 py-2 text-xs text-[#1F2933] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100"
                />
              </div>

              {/* Status Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all' as RegistryFilterId, label: isAr ? 'الكل' : 'All' },
                  { id: 'today' as RegistryFilterId, label: isAr ? 'اليوم' : 'Today' },
                  { id: 'waiting' as RegistryFilterId, label: isAr ? 'في الانتظار' : 'Waiting' },
                  {
                    id: 'in_consultation' as RegistryFilterId,
                    label: isAr ? 'داخل المعاينة' : 'In Consultation',
                  },
                  { id: 'completed' as RegistryFilterId, label: isAr ? 'مكتملة' : 'Completed' },
                  { id: 'imported' as RegistryFilterId, label: isAr ? 'مستوردة' : 'Imported' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRegistryFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      registryFilter === f.id
                        ? 'bg-[#0F766E] text-white'
                        : 'border border-slate-200 bg-[#FFFFFF] text-[#667085] hover:border-[#0F766E] dark:border-slate-700 dark:bg-[#111827] dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => setDateFilter('')}
                    className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-bold text-[#B42318]"
                  >
                    {isAr ? 'مسح التاريخ ×' : 'Clear Date ×'}
                  </button>
                )}
              </div>

              {/* Patients List */}
              <div className="space-y-2">
                {filteredPatients.length > 0 ? (
                  filteredPatients.map((pat) => {
                    const patVisits = visits.filter((v) => v.patientId === pat.id);
                    const latestVisit = patVisits[patVisits.length - 1];
                    return (
                      <div
                        key={pat.id}
                        className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-3.5 shadow-2xs transition hover:border-[#0F766E]/50 dark:border-slate-800 dark:bg-[#111827]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                                {pat.fullName}
                              </h4>
                              <span className="rounded bg-[#F7F9F8] px-1.5 py-0.5 text-[10px] font-bold text-[#667085] dark:bg-slate-800 dark:text-slate-300">
                                {pat.fileNumber}
                              </span>
                              {pat.importedFromLegacy && (
                                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                  {isAr ? 'مستورد' : 'Imported'}
                                </span>
                              )}
                              {pat.allergies && pat.allergies.length > 0 && (
                                <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-[#B42318] dark:bg-rose-950/60 dark:text-rose-300">
                                  {isAr
                                    ? `تحسس: ${pat.allergies.join('، ')}`
                                    : `Allergy: ${pat.allergies.join(', ')}`}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#667085] dark:text-slate-400">
                              <span>
                                {pat.age} {isAr ? 'سنة' : 'y'} (
                                {pat.gender === 'male'
                                  ? isAr
                                    ? 'ذكر'
                                    : 'M'
                                  : isAr
                                    ? 'أنثى'
                                    : 'F'}
                                )
                              </span>
                              <span className="inline-flex items-center gap-1" dir="ltr">
                                <Phone className="h-3 w-3" />
                                {pat.phone}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {patVisits.length} {isAr ? 'زيارة' : 'visits'}
                              </span>
                            </div>

                            {latestVisit?.diagnosis && (
                              <p className="text-[11px] font-medium text-[#0F766E] dark:text-teal-400">
                                {isAr ? 'آخر تشخيص: ' : 'Latest Dx: '}
                                {latestVisit.diagnosis}
                              </p>
                            )}
                          </div>

                          {onSelectPatientForVisit && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectPatientForVisit(pat);
                                onClose();
                              }}
                              className="shrink-0 rounded-xl bg-[#E6F4F1] px-3 py-1.5 text-[11px] font-extrabold text-[#0F766E] transition hover:bg-[#0F766E] hover:text-white dark:bg-teal-950 dark:text-teal-300"
                            >
                              {isAr ? 'فتح الملف' : 'Open Record'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-[#FFFFFF] py-10 text-center text-xs text-[#667085] dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
                    {isAr
                      ? 'لا توجد سجلات مراجعين مطابقة لمعايير البحث والفلترة الحالية.'
                      : 'No patient records match your current search/filter criteria.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 2: مركز الاستيراد والترحيل الذكي (Staged File Import Center)
             ================================================================ */}
          {activeTab === 'import_legacy' && (
            <div className="space-y-4">
              {/* Step 1: Upload / Paste */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-[#111827]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                    <Sparkles className="h-4 w-4 text-[#0F766E]" />
                    <span>
                      {isAr
                        ? 'المرحلة 1: رفع أو لصق بيانات السجل السابق'
                        : 'Step 1: Upload or Paste Legacy Records'}
                    </span>
                  </div>
                  {parsedRawRows.length > 0 && (
                    <span className="rounded-full bg-[#E6F4F1] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0F766E] dark:bg-teal-950 dark:text-teal-300">
                      {parsedRawRows.length} {isAr ? 'صف مكتشف' : 'rows detected'}
                    </span>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-[#667085] dark:text-slate-400">
                  {isAr
                    ? 'يدعم استيراد ملفات CSV, TSV, JSON أو النسخ المباشر من Excel. يقوم المساعد بمطابقة الأعمدة واكتشاف التكرار تلقائياً قبل الحفظ.'
                    : 'Supports CSV, TSV, JSON, or direct Excel paste. Automatically maps columns and detects duplicates before saving.'}
                </p>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#0F766E]/40 bg-[#E6F4F1]/40 py-3 text-xs font-extrabold text-[#0F766E] transition hover:bg-[#E6F4F1]/70 dark:border-teal-700 dark:bg-teal-950/30 dark:text-teal-300">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>
                    {importFileName
                      ? importFileName
                      : isAr
                        ? 'اختيار ملف (.csv, .tsv, .json, .txt)'
                        : 'Choose File (.csv, .tsv, .json, .txt)'}
                  </span>
                  <input
                    type="file"
                    accept=".csv,.tsv,.json,.txt"
                    onChange={handleFileImportUpload}
                    className="hidden"
                  />
                </label>

                <textarea
                  rows={4}
                  value={rawImportText}
                  onChange={(e) => setRawImportText(e.target.value)}
                  placeholder={
                    isAr
                      ? 'الاسم,العمر,الموبايل,التشخيص,التحسس\nعلي حسن محمود,34,07712345678,التهاب الجيوب الأنفية,بنسلين\nسارة كريم,28,07801112233,متابعة,لا يوجد'
                      : 'Name,Age,Phone,Diagnosis,Allergies\nAli Hassan,34,07712345678,Acute Sinusitis,Penicillin'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] p-3 font-mono text-xs text-[#1F2933] focus:border-[#0F766E] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Step 2: Interactive Column Mapping */}
              {detectedColumns.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                    {isAr
                      ? 'المرحلة 2: مطابقة الأعمدة المكتشفة (Column Mapping)'
                      : 'Step 2: Map Detected Columns'}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {detectedColumns.map((col) => (
                      <div
                        key={col}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/60"
                      >
                        <span className="truncate font-mono font-bold text-[#1F2933] dark:text-slate-200">
                          {col}
                        </span>
                        <select
                          value={columnMapping[col] || 'auto'}
                          onChange={(e) =>
                            setColumnMapping((prev) => ({ ...prev, [col]: e.target.value }))
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#1F2933] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {LOGOS_TARGET_FIELDS.map((tf) => (
                            <option key={tf.id} value={tf.id}>
                              {isAr ? tf.labelAr : tf.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isMappingAI}
                    onClick={handleRunAiMapping}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-95 disabled:opacity-40"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                    <span>
                      {isMappingAI
                        ? isAr
                          ? 'جاري التحقق والمطابقة الذكية...'
                          : 'Validating & Mapping...'
                        : isAr
                          ? 'معاينة وتدقيق السجلات قبل الاستيراد'
                          : 'Validate & Preview Import'}
                    </span>
                  </button>
                </div>
              )}

              {importErrorMsg && (
                <div className="flex items-center gap-2 rounded-xl bg-[#B42318] px-4 py-3 text-xs font-bold text-white">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{importErrorMsg}</span>
                </div>
              )}

              {importSuccessMsg && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#067647] px-4 py-3 text-xs font-bold text-white">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{importSuccessMsg}</span>
                  </div>
                  {lastImportedIds.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[10px]">
                      <RotateCcw className="h-3 w-3" />
                      {lastImportedIds.length}
                    </span>
                  )}
                </div>
              )}

              {/* Step 3: Validation, Duplicate Warning & Dry-Run Preview */}
              {mappedPreview.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                        {isAr
                          ? `المرحلة 3: المعاينة النهائية (${mappedPreview.length} سجل)`
                          : `Step 3: Dry-Run Preview (${mappedPreview.length} records)`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleConfirmImportIntoSystem}
                      className="rounded-xl bg-[#067647] px-4 py-1.5 text-xs font-extrabold text-white transition hover:opacity-95"
                    >
                      {isAr ? 'اعتماد الاستيراد النهائي ✓' : 'Confirm Import ✓'}
                    </button>
                  </div>

                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {mappedPreview.map((rec) => {
                      const cleanPhone = String(rec.mappedPatient.phone || '').replace(/[^\d]/g, '');
                      const isDuplicatePhone =
                        cleanPhone.length >= 7 && duplicatePhonesSet.has(cleanPhone);

                      return (
                        <div
                          key={rec.sourceRowIndex}
                          className={`rounded-xl border p-3 text-xs ${
                            isDuplicatePhone
                              ? 'border-[#B45309]/50 bg-amber-50/70 dark:bg-amber-950/20'
                              : 'border-slate-200 bg-[#F7F9F8] dark:border-slate-700 dark:bg-slate-800/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-[#1F2933] dark:text-slate-100">
                            <div className="flex items-center gap-2">
                              <span>{rec.mappedPatient.fullName}</span>
                              {isDuplicatePhone && (
                                <span className="rounded bg-[#B45309] px-1.5 py-0.5 text-[9px] text-white">
                                  {isAr ? 'رقم هاتف مكرر محتمل' : 'Potential Duplicate Phone'}
                                </span>
                              )}
                            </div>
                            <span className="text-[#0F766E] dark:text-teal-400">
                              {rec.mappedPatient.age} {isAr ? 'سنة' : 'y'} • {rec.mappedPatient.phone}
                            </span>
                          </div>
                          {rec.mappedLastVisit?.diagnosis && (
                            <p className="mt-1 text-[#667085] dark:text-slate-400">
                              {isAr ? 'التشخيص: ' : 'Dx: '}
                              {rec.mappedLastVisit.diagnosis}
                            </p>
                          )}
                          {rec.notes && (
                            <p className="mt-1 text-[11px] text-indigo-700 dark:text-indigo-300">
                              {rec.notes}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              TAB 3: إعدادات العيادة والمساعد التفاعلي (Settings)
             ================================================================ */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-[#111827]">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2 text-xs font-extrabold text-[#1F2933] dark:border-slate-800 dark:text-slate-100">
                  <Sliders className="h-4 w-4 text-[#0F766E]" />
                  <span>
                    {isAr ? 'بيانات العيادة والاختصاص الطبي' : 'Clinic & Specialty Profile'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                      {isAr ? 'اسم العيادة / المركز' : 'Clinic / Center Name'}
                    </label>
                    <input
                      type="text"
                      value={draftSettings.clinicName}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, clinicName: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                      {isAr ? 'اسم الطبيب' : 'Doctor Name'}
                    </label>
                    <input
                      type="text"
                      value={draftSettings.doctorName}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, doctorName: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                      {isAr
                        ? 'الاختصاص الطبي (يُخصص القوالب والـ 3D والإنذارات)'
                        : 'Medical Specialty'}
                    </label>
                    <select
                      value={draftSettings.specialtyId}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          specialtyId: e.target.value as SpecialtyId,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-bold text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {Object.values(SPECIALTIES_CONFIG).map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.nameAr} ({sp.nameEn})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                      {isAr
                        ? `مبلغ الكشفية الموحدة (${draftSettings.currency === 'USD' ? '$' : 'دينار عراقي'})`
                        : `Unified Consultation Fee (${draftSettings.currency})`}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={draftSettings.consultationFee}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          consultationFee: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-extrabold text-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                      {isAr ? 'رقم هاتف العيادة' : 'Clinic Phone'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draftSettings.phone}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, phone: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                      {isAr ? 'العنوان / المحافظة' : 'Address / City'}
                    </label>
                    <input
                      type="text"
                      value={draftSettings.address}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, address: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Clinical Assistant, Motion & Print Preferences */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-[#111827]">
                <h3 className="text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                  {isAr
                    ? 'تفضيلات المساعد السريري، الحركة، والطباعة'
                    : 'Clinical Assistant, Motion & Print Preferences'}
                </h3>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F7F9F8] p-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <div>
                    <div className="text-xs font-bold text-[#1F2933] dark:text-slate-100">
                      {isAr
                        ? 'تفعيل المراقبة السريرية التلقائية (LOGOS Clinical Assistant)'
                        : 'Enable Proactive Clinical Safety Monitoring'}
                    </div>
                    <p className="text-[11px] text-[#667085] dark:text-slate-400">
                      {isAr
                        ? 'فحص فوري للجرعات الدوائية، التحسس، العلامات الحيوية، وعلامات الخطر التخصصية'
                        : 'Real-time checks for medication dosing, allergies, vitals, and specialty red flags'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftSettings.copilotEnabled ?? true}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        copilotEnabled: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F7F9F8] p-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <div>
                    <div className="text-xs font-bold text-[#1F2933] dark:text-slate-100">
                      {isAr
                        ? 'تقليل الحركة والأنيميشن (Reduced Motion)'
                        : 'Reduce Motion & Animations'}
                    </div>
                    <p className="text-[11px] text-[#667085] dark:text-slate-400">
                      {isAr
                        ? 'استبدال الحركات العائمة بتعبيرات ثابتة عالية الوضوح'
                        : 'Replace floating animations with crisp static status indicators'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(draftSettings.reducedMotion)}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        reducedMotion: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F7F9F8] p-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <div>
                    <div className="text-xs font-bold text-[#1F2933] dark:text-slate-100">
                      {isAr
                        ? 'الإرفاق التلقائي للمجسم ثلاثي الأبعاد في التقرير الطبي'
                        : 'Auto-Attach 3D Anatomy Snapshot to Report'}
                    </div>
                    <p className="text-[11px] text-[#667085] dark:text-slate-400">
                      {isAr
                        ? 'عند إيقافه، يُستخدم المجسم للشرح التفاعلي فقط ولا يُطبع إلا بطلب الطبيب'
                        : 'When off, 3D models remain interactive on screen unless manually attached'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftSettings.autoAttach3DToReport}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        autoAttach3DToReport: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F7F9F8] p-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <div>
                    <div className="text-xs font-bold text-[#1F2933] dark:text-slate-100">
                      {isAr
                        ? 'إظهار ترويسة العيادة والطبيب عند الطباعة'
                        : 'Show Clinic & Doctor Header on Print'}
                    </div>
                    <p className="text-[11px] text-[#667085] dark:text-slate-400">
                      {isAr
                        ? 'أوقف هذا الخيار عند الطباعة على أوراق وصفات مطبوعة مسبقاً'
                        : 'Disable when printing onto pre-printed prescription stationery'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftSettings.showHeaderOnPrint}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        showHeaderOnPrint: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                </label>
              </div>

              {settingsSavedToast && (
                <div className="flex items-center gap-2 rounded-xl bg-[#067647] px-4 py-2.5 text-xs font-bold text-white">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isAr
                      ? 'تم حفظ إعدادات العيادة وتحديث النظام بنجاح!'
                      : 'Clinic settings saved and updated!'}
                  </span>
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-[#0F766E] py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-95"
              >
                {isAr ? 'حفظ الإعدادات' : 'Save Settings'}
              </button>
            </form>
          )}

          {/* ================================================================
              TAB 4: الحساب والترخيص (Account, Plan & Role Security)
             ================================================================ */}
          {activeTab === 'account' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-800 dark:bg-[#111827]">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4F1] text-[#0F766E] dark:bg-teal-950 dark:text-teal-300">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
                      {clinicSettings.doctorTitle} {clinicSettings.doctorName}
                    </h3>
                    <p className="text-xs text-[#667085] dark:text-slate-400">
                      {isAr
                        ? SPECIALTIES_CONFIG[clinicSettings.specialtyId]?.nameAr
                        : SPECIALTIES_CONFIG[clinicSettings.specialtyId]?.nameEn}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                  <div className="rounded-xl bg-[#F7F9F8] p-3 dark:bg-slate-800/60">
                    <span className="text-[#667085] dark:text-slate-400">
                      {isAr ? 'الباقة الفعالة' : 'Active Plan'}
                    </span>
                    <div className="mt-1 font-extrabold text-[#0F766E] dark:text-teal-300">
                      LOGOS Pro AI
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F7F9F8] p-3 dark:bg-slate-800/60">
                    <span className="text-[#667085] dark:text-slate-400">
                      {isAr ? 'حالة الترخيص' : 'License Status'}
                    </span>
                    <div className="mt-1 font-extrabold text-[#067647] dark:text-emerald-400">
                      {isAr ? 'نشط ومفعّل ✓' : 'Active ✓'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F7F9F8] p-3 dark:bg-slate-800/60">
                    <span className="text-[#667085] dark:text-slate-400">
                      {isAr ? 'إجمالي المراجعين المسجلين' : 'Registered Patients'}
                    </span>
                    <div className="mt-1 font-extrabold text-[#1F2933] dark:text-slate-100">
                      {patients.length} {isAr ? 'مراجع' : 'patients'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F7F9F8] p-3 dark:bg-slate-800/60">
                    <span className="text-[#667085] dark:text-slate-400">
                      {isAr ? 'إجمالي الزيارات' : 'Total Visits'}
                    </span>
                    <div className="mt-1 font-extrabold text-[#1F2933] dark:text-slate-100">
                      {visits.length} {isAr ? 'زيارة' : 'visits'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
