'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileText,
  FlaskConical,
  HeartPulse,
  Microscope,
  Pill,
  Plus,
  Printer,
  Save,
  Scan,
  Settings,
  Sparkles,
  Stethoscope,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AnatomicalPinMark,
  AnatomySnapshot,
  Anatomy3DModelType,
  AuditLogEntry,
  ClinicSettings,
  ClinicalSignal,
  ClinicalVisit,
  CopilotOverrideRecord,
  DiagnosticOrderItem,
  PatientRecord,
  PrescriptionItem,
  UiLanguage,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';
import MedicalAiChatbot, { LogosCompanionOrb } from '@/components/ai/MedicalAiChatbot';
import {
  DrawerTabId,
  GeminiSlideOutDrawer,
} from '@/components/workspace/GeminiSlideOutDrawer';
import { PediatricsCareTools } from '@/components/specialty/PediatricsCareTools';

const DentalJaw3D = dynamic(
  () => import('@/components/specialty/DentalJaw3D').then((mod) => mod.DentalJaw3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-[#F7F9F8] text-xs font-semibold text-[#667085] dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
        جاري تحميل استوديو التصور التشريحي ثلاثي الأبعاد...
      </div>
    ),
  }
);

export interface ConsultationWorkspaceProps {
  clinicSettings: ClinicSettings;
  onUpdateSettings: (next: ClinicSettings) => void;
  patients: PatientRecord[];
  visits: ClinicalVisit[];
  activePatient: PatientRecord;
  /** الزيارة النشطة القادمة من قائمة الانتظار (اختياري) */
  activeVisit?: ClinicalVisit | null;
  onBackToQueue?: () => void;
  onUpdatePatient?: (updated: PatientRecord) => void;
  onSelectPatient?: (patient: PatientRecord) => void;
  onImportPatientsBatch?: (
    newPatients: PatientRecord[],
    newVisits: ClinicalVisit[]
  ) => void;
  onSaveVisit?: (visit: ClinicalVisit, updatedPatientPatch?: Partial<PatientRecord>) => void;
  onPrintDocument?: (
    visit: ClinicalVisit,
    mode: 'prescription_only' | 'full_report_with_rx'
  ) => void;
  onRecordAuditLog?: (entry: AuditLogEntry) => void;
  accentHex?: string;
}

export default function ConsultationWorkspace({
  clinicSettings,
  onUpdateSettings,
  patients,
  visits,
  activePatient,
  activeVisit,
  onBackToQueue,
  onUpdatePatient,
  onSelectPatient,
  onImportPatientsBatch,
  onSaveVisit,
  onPrintDocument,
  onRecordAuditLog,
  accentHex = '#0F766E',
}: ConsultationWorkspaceProps) {
  const language: UiLanguage = clinicSettings.language || 'ar';
  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const reducedMotion = Boolean(clinicSettings.reducedMotion);

  const specialty =
    SPECIALTIES_CONFIG[clinicSettings.specialtyId] || SPECIALTIES_CONFIG.general_surgery;

  // ==========================================================================
  // 1. Synchronized Clinical Signals & Drawer State
  // ==========================================================================
  const [activeSignals, setActiveSignals] = useState<ClinicalSignal[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTabId>('patients_archive');
  const [suggestedAlternativeBanner, setSuggestedAlternativeBanner] = useState<string | null>(
    null
  );

  // Critical Safety Gate Override State
  const [showOverridePrompt, setShowOverridePrompt] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [recordedOverrides, setRecordedOverrides] = useState<CopilotOverrideRecord[]>(
    activeVisit?.copilotOverrides || []
  );
  const [saveSuccessBanner, setSaveSuccessBanner] = useState<string | null>(null);

  // ==========================================================================
  // 2. Patient Clinical Safety Indicators (Weight, Pregnancy, eGFR, Hepatic)
  // ==========================================================================
  const [patientState, setPatientState] = useState<PatientRecord>(activePatient);
  const [newAllergyInput, setNewAllergyInput] = useState('');

  useEffect(() => {
    setPatientState(activePatient);
  }, [activePatient]);

  const updatePatientSafetyField = <K extends keyof PatientRecord>(
    key: K,
    value: PatientRecord[K]
  ) => {
    const updated: PatientRecord = {
      ...patientState,
      [key]: value,
      updatedAt: new Date().toISOString(),
    };
    setPatientState(updated);
    onUpdatePatient?.(updated);
  };

  // ==========================================================================
  // 3. Active Consultation Clinical Fields & Anatomical Studio State
  // ==========================================================================
  const [vitalSigns, setVitalSigns] = useState({
    bp: activeVisit?.vitalSigns?.bp || '',
    hr: activeVisit?.vitalSigns?.hr || '',
    temp: activeVisit?.vitalSigns?.temp || '',
    spo2: activeVisit?.vitalSigns?.spo2 || '',
    rr: activeVisit?.vitalSigns?.rr || '',
    rbs: activeVisit?.vitalSigns?.rbs || '',
    weight:
      activeVisit?.vitalSigns?.weight ||
      (activePatient.latestWeightKg ? String(activePatient.latestWeightKg) : ''),
    height: activeVisit?.vitalSigns?.height || '',
  });

  const [chiefComplaint, setChiefComplaint] = useState(activeVisit?.chiefComplaint || '');
  const [historyOfPresentIllness, setHistoryOfPresentIllness] = useState(
    activeVisit?.historyOfPresentIllness || ''
  );
  const [examinationFindings, setExaminationFindings] = useState(
    activeVisit?.examinationFindings || ''
  );
  const [diagnosis, setDiagnosis] = useState(activeVisit?.diagnosis || '');
  const [clinicalAdvice, setClinicalAdvice] = useState(activeVisit?.clinicalAdvice || '');

  const [anatomyPins, setAnatomyPins] = useState<AnatomicalPinMark[]>(
    activeVisit?.anatomyPins || []
  );
  const [anatomySnapshots, setAnatomySnapshots] = useState<AnatomySnapshot[]>(
    activeVisit?.anatomySnapshots || []
  );
  const [pediatricsData, setPediatricsData] = useState<ClinicalVisit['pediatricsData']>(
    activeVisit?.pediatricsData
  );

  const [diagnostics, setDiagnostics] = useState<DiagnosticOrderItem[]>(
    activeVisit?.diagnostics || []
  );
  const [newOrderName, setNewOrderName] = useState('');
  const [newOrderType, setNewOrderType] = useState<'lab' | 'radiology' | 'pathology'>('lab');

  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>(
    activeVisit?.prescriptions || []
  );
  const [rxDraft, setRxDraft] = useState({
    drugName: '',
    dosage: '',
    frequency: isAr ? 'كل 8 ساعات' : 'TID (Every 8h)',
    duration: isAr ? '5 أيام' : '5 days',
    instructions: '',
  });

  // Sync form state whenever switching to a different activeVisit from the queue
  useEffect(() => {
    if (!activeVisit) return;
    setVitalSigns({
      bp: activeVisit.vitalSigns?.bp || '',
      hr: activeVisit.vitalSigns?.hr || '',
      temp: activeVisit.vitalSigns?.temp || '',
      spo2: activeVisit.vitalSigns?.spo2 || '',
      rr: activeVisit.vitalSigns?.rr || '',
      rbs: activeVisit.vitalSigns?.rbs || '',
      weight:
        activeVisit.vitalSigns?.weight ||
        (activePatient.latestWeightKg ? String(activePatient.latestWeightKg) : ''),
      height: activeVisit.vitalSigns?.height || '',
    });
    setChiefComplaint(activeVisit.chiefComplaint || '');
    setHistoryOfPresentIllness(activeVisit.historyOfPresentIllness || '');
    setExaminationFindings(activeVisit.examinationFindings || '');
    setDiagnosis(activeVisit.diagnosis || '');
    setClinicalAdvice(activeVisit.clinicalAdvice || '');
    setDiagnostics(activeVisit.diagnostics || []);
    setPrescriptions(activeVisit.prescriptions || []);
    setAnatomyPins(activeVisit.anatomyPins || []);
    setAnatomySnapshots(activeVisit.anatomySnapshots || []);
    setPediatricsData(activeVisit.pediatricsData);
    setRecordedOverrides(activeVisit.copilotOverrides || []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVisit?.id]);

  // ==========================================================================
  // 4. Derived Safety & Orb-Bot Status
  // ==========================================================================
  const unacknowledgedCriticalSignals = useMemo(
    () =>
      activeSignals.filter(
        (s) =>
          s.severity === 'critical' &&
          !s.acknowledgedAt &&
          !recordedOverrides.some((ov) => ov.alertId === s.id)
      ),
    [activeSignals, recordedOverrides]
  );

  const warningSignalsCount = useMemo(
    () => activeSignals.filter((s) => s.severity === 'high' || s.severity === 'caution').length,
    [activeSignals]
  );

  const workspaceOrbMood = useMemo(() => {
    if (unacknowledgedCriticalSignals.length > 0) return 'critical' as const;
    if (warningSignalsCount > 0) return 'caution' as const;
    if (activeSignals.length > 0) return 'insight' as const;
    return 'idle' as const;
  }, [unacknowledgedCriticalSignals.length, warningSignalsCount, activeSignals.length]);

  // ==========================================================================
  // 5. Handlers for Assistant Callbacks, Anatomy Studio & Clinical Actions
  // ==========================================================================
  const handleAddAnatomyPin = useCallback(
    (pin: AnatomicalPinMark) => {
      setAnatomyPins((prev) => {
        const nextPins = [...prev, pin];
        if (clinicSettings.autoAttach3DToReport) {
          const autoSnap: AnatomySnapshot = {
            id: `auto-snap-${Date.now()}`,
            modelType: pin.modelType,
            imageDataUrl: '',
            pins: nextPins,
            caption: isAr ? 'تأشير تشريحي تلقائي' : 'Auto Anatomical Marker',
            createdAt: new Date().toISOString(),
          };
          setAnatomySnapshots([autoSnap]);
        }
        return nextPins;
      });
    },
    [clinicSettings.autoAttach3DToReport, isAr]
  );

  const handleRemoveAnatomyPin = useCallback((pinId: string) => {
    setAnatomyPins((prev) => prev.filter((p) => p.id !== pinId));
  }, []);

  const handleCaptureAnatomySnapshot = useCallback((snapshot: AnatomySnapshot) => {
    setAnatomySnapshots((prev) => [...prev, snapshot]);
  }, []);

  const handleQuickAddOrderFromCopilot = useCallback(
    (orderName: string, category: 'lab' | 'radiology' | 'histopathology') => {
      const mappedType: DiagnosticOrderItem['type'] =
        category === 'histopathology' ? 'pathology' : category;
      setDiagnostics((prev) => {
        if (prev.some((d) => d.name.toLowerCase() === orderName.toLowerCase())) {
          return prev;
        }
        return [
          ...prev,
          {
            id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: mappedType,
            name: orderName,
            urgency: 'routine',
          },
        ];
      });
    },
    []
  );

  const handleSuggestAlternativeFromCopilot = useCallback((alternativeText: string) => {
    setSuggestedAlternativeBanner(alternativeText);
  }, []);

  const handleAddManualOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOrderName.trim();
    if (!trimmed) return;
    setDiagnostics((prev) => [
      ...prev,
      {
        id: `ord-${Date.now()}`,
        type: newOrderType,
        name: trimmed,
        urgency: 'routine',
      },
    ]);
    setNewOrderName('');
  };

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    const drug = rxDraft.drugName.trim();
    if (!drug) return;

    const numericMatch = rxDraft.dosage.match(/(\d+(?:\.\d+)?)\s*(mg|g|mcg|iu|ml)?/i);
    const dosageValue = numericMatch ? parseFloat(numericMatch[1]) : undefined;
    const dosageUnit = numericMatch?.[2]?.toLowerCase();

    const newItem: PrescriptionItem = {
      id: `rx-${Date.now()}`,
      drugName: drug,
      dosage: rxDraft.dosage.trim(),
      dosageValue,
      dosageUnit,
      frequency: rxDraft.frequency.trim(),
      duration: rxDraft.duration.trim(),
      instructions: rxDraft.instructions.trim() || undefined,
    };

    setPrescriptions((prev) => [...prev, newItem]);
    setRxDraft({
      drugName: '',
      dosage: '',
      frequency: isAr ? 'كل 8 ساعات' : 'TID (Every 8h)',
      duration: isAr ? '5 أيام' : '5 days',
      instructions: '',
    });
  };

  const buildVisitPayload = (): ClinicalVisit => {
    const nowIso = new Date().toISOString();
    return {
      id: activeVisit?.id || `vis-${Date.now()}`,
      patientId: patientState.id,
      patientName: patientState.fullName,
      patientAge: patientState.age,
      patientGender: patientState.gender,
      patientPhone: patientState.phone,
      specialtyId: clinicSettings.specialtyId,
      visitKind: activeVisit?.visitKind || 'consultation',
      queueNumber: activeVisit?.queueNumber || visits.length + 1,
      status: 'completed',
      visitDate: activeVisit?.visitDate || nowIso.slice(0, 10),
      feeCharged: activeVisit?.feeCharged ?? clinicSettings.consultationFee,
      chiefComplaint,
      historyOfPresentIllness,
      vitalSigns,
      examinationFindings,
      diagnosis,
      procedures: activeVisit?.procedures || [],
      diagnostics,
      prescriptions,
      clinicalAdvice,
      anatomyPins,
      anatomySnapshots,
      pediatricsData,
      copilotOverrides: recordedOverrides,
      createdAt: activeVisit?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  };

  const handleFinalizeVisit = (printMode?: 'prescription_only' | 'full_report_with_rx') => {
    if (unacknowledgedCriticalSignals.length > 0) {
      setShowOverridePrompt(true);
      return;
    }

    const visitRecord = buildVisitPayload();
    onSaveVisit?.(visitRecord, patientState);

    onRecordAuditLog?.({
      id: `aud-${Date.now()}`,
      action: printMode
        ? printMode === 'prescription_only'
          ? 'prescription_printed'
          : 'report_printed'
        : 'visit_saved',
      actorName: clinicSettings.doctorName || 'Doctor',
      targetLabel: `${patientState.fullName} (#${visitRecord.queueNumber})`,
      details: diagnosis || chiefComplaint || 'Consultation completed',
      createdAt: new Date().toISOString(),
    });

    if (printMode) {
      onPrintDocument?.(visitRecord, printMode);
    }
    setSaveSuccessBanner(
      isAr
        ? 'تم حفظ المعاينة السريرية وتوثيق فحوصات الأمان بنجاح ✓'
        : 'Clinical consultation saved and safety checks logged ✓'
    );
    setTimeout(() => setSaveSuccessBanner(null), 4000);
  };

  const handleConfirmCriticalOverride = () => {
    if (!overrideReason.trim()) return;
    const nowIso = new Date().toISOString();
    const newOverrides: CopilotOverrideRecord[] = unacknowledgedCriticalSignals.map((sig) => ({
      alertId: sig.id,
      category:
        sig.domain === 'allergy'
          ? 'allergy_conflict'
          : sig.domain === 'drug_interaction'
            ? 'drug_interaction'
            : sig.domain === 'medication_dose'
              ? 'overdose'
              : 'clinical_red_flag',
      severity: 'critical_red',
      offendingItems: sig.involvedItems || [sig.titleEn],
      reason: overrideReason.trim(),
      doctorName: clinicSettings.doctorName,
      overriddenAt: nowIso,
    }));

    setRecordedOverrides((prev) => [...prev, ...newOverrides]);
    onRecordAuditLog?.({
      id: `aud-ov-${Date.now()}`,
      action: 'copilot_alert_overridden',
      actorName: clinicSettings.doctorName || 'Doctor',
      targetLabel: patientState.fullName,
      details: `Override reason: ${overrideReason.trim()}`,
      createdAt: nowIso,
    });
    setShowOverridePrompt(false);
    setOverrideReason('');
  };

  const openDrawerToTab = (tab: DrawerTabId) => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const effectiveWeightKg = useMemo(() => {
    const fromVital = parseFloat(String(vitalSigns.weight || '').replace(/[^\d.]/g, ''));
    if (!Number.isNaN(fromVital) && fromVital > 0) return fromVital;
    if (pediatricsData?.weightKg && pediatricsData.weightKg > 0) return pediatricsData.weightKg;
    return patientState.latestWeightKg;
  }, [vitalSigns.weight, pediatricsData?.weightKg, patientState.latestWeightKg]);

  return (
    <div
      dir={dir}
      className="min-h-screen bg-[#F7F9F8] text-[#1F2933] dark:bg-[#0B1220] dark:text-slate-100"
    >
      {/* ===================================================================== */}
      {/* 1. Calm Clinical Workspace Header Bar                                 */}
      {/* ===================================================================== */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-[#111827]/95 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          {/* Clinic & Patient Identity */}
          <div className="flex items-center gap-3">
            {onBackToQueue && (
              <button
                type="button"
                onClick={onBackToQueue}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-extrabold text-[#1F2933] transition hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {isAr ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
                <span>{isAr ? 'الاستقبال' : 'Queue'}</span>
              </button>
            )}

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F4F1] text-[#0F766E] dark:bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] dark:text-[var(--clinic-accent)]">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {activeVisit?.queueNumber !== undefined && (
                  <span className="rounded-md bg-[#0F766E] px-2 py-0.5 text-[11px] font-black text-white">
                    #{activeVisit.queueNumber}
                  </span>
                )}
                <h1 className="text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
                  {patientState.fullName}
                </h1>
                <span className="rounded-md bg-[#F7F9F8] px-2 py-0.5 text-[11px] font-bold text-[#667085] dark:bg-slate-800 dark:text-slate-300">
                  {patientState.fileNumber}
                </span>
                <span className="rounded-md bg-[#E6F4F1] px-2 py-0.5 text-[11px] font-bold text-[#0F766E] dark:bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] dark:text-[var(--clinic-accent)]">
                  {isAr ? specialty.nameAr : specialty.nameEn}
                </span>
              </div>
              <p className="text-[11px] text-[#667085] dark:text-slate-400">
                {patientState.age} {isAr ? 'سنة' : 'yrs'} •{' '}
                {patientState.gender === 'male'
                  ? isAr
                    ? 'ذكر'
                    : 'Male'
                  : isAr
                    ? 'أنثى'
                    : 'Female'}{' '}
                • {clinicSettings.clinicName}
              </p>
            </div>
          </div>

          {/* Right Operations & Live Orb-Bot Safety Indicator */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                unacknowledgedCriticalSignals.length > 0
                  ? 'border-[#B42318]/40 bg-[var(--alert-danger-soft)] text-[#B42318] dark:text-[var(--alert-critical)]'
                  : warningSignalsCount > 0
                    ? 'border-[#B45309]/40 bg-[var(--alert-warning-soft)] text-[#B45309] dark:text-[var(--alert-warning)]'
                    : 'border-[#A7C4BC]/70 bg-[#E6F4F1]/70 text-[#0F766E] dark:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)] dark:bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] dark:text-[var(--clinic-accent)]'
              }`}
            >
              <LogosCompanionOrb
                mood={workspaceOrbMood}
                size="sm"
                reducedMotion={reducedMotion}
                accentHex={accentHex}
              />
              <span>
                {unacknowledgedCriticalSignals.length > 0
                  ? isAr
                    ? `${unacknowledgedCriticalSignals.length} إنذار سلامة حرج`
                    : `${unacknowledgedCriticalSignals.length} Critical Safety Alert`
                  : warningSignalsCount > 0
                    ? isAr
                      ? `${warningSignalsCount} تحذير سريري`
                      : `${warningSignalsCount} Clinical Warning`
                    : isAr
                      ? 'مراقبة السلامة نشطة'
                      : 'Safety Monitor Active'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => openDrawerToTab('patients_archive')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#1F2933] transition hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Users className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>{isAr ? 'سجل المراجعين' : 'Registry'}</span>
            </button>

            <button
              type="button"
              onClick={() => openDrawerToTab('settings')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#1F2933] transition hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              title={isAr ? 'إعدادات العيادة' : 'Clinic Settings'}
            >
              <Settings className="h-3.5 w-3.5 text-[#667085]" />
            </button>
          </div>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* 2. Main Consultation Bento Grid                                       */}
      {/* ===================================================================== */}
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 pb-28 sm:px-6">
        {/* Patient Clinical Safety Parameters Strip */}
        <section className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 shadow-2xs dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
              <UserCheck className="h-4 w-4 text-[#0F766E]" />
              <span>
                {isAr
                  ? 'محددات السلامة الدوائية للمريض (تُغذّي محرك الفحص الحتمي تلقائياً)'
                  : 'Patient Medication Safety Modifiers (Feeds Deterministic Engine Live)'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Allergies */}
            <div className="rounded-xl border border-slate-200/80 bg-[#F7F9F8] p-2.5 dark:border-slate-700 dark:bg-slate-800/50">
              <label className="mb-1 block text-[10px] font-extrabold text-[#B42318] dark:text-[var(--alert-critical)]">
                {isAr ? 'التحسس الدوائي (Allergies)' : 'Drug Allergies'}
              </label>
              <div className="mb-1.5 flex flex-wrap gap-1">
                {(patientState.allergies || []).map((al) => (
                  <span
                    key={al}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--alert-danger-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[#B42318]"
                  >
                    <span>{al}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updatePatientSafetyField(
                          'allergies',
                          patientState.allergies.filter((item) => item !== al)
                        )
                      }
                      className="hover:opacity-70"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newAllergyInput}
                  onChange={(e) => setNewAllergyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (newAllergyInput.trim()) {
                        updatePatientSafetyField('allergies', [
                          ...(patientState.allergies || []),
                          newAllergyInput.trim(),
                        ]);
                        setNewAllergyInput('');
                      }
                    }
                  }}
                  placeholder={
                    isAr ? 'أضف تحسس (مثل Penicillin)...' : 'Add allergy (e.g. Penicillin)...'
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newAllergyInput.trim()) {
                      updatePatientSafetyField('allergies', [
                        ...(patientState.allergies || []),
                        newAllergyInput.trim(),
                      ]);
                      setNewAllergyInput('');
                    }
                  }}
                  className="rounded-lg bg-[#0F766E] px-2 text-xs font-bold text-white"
                >
                  +
                </button>
              </div>
            </div>

            {/* Renal eGFR & Hepatic Impairment */}
            <div className="rounded-xl border border-slate-200/80 bg-[#F7F9F8] p-2.5 dark:border-slate-700 dark:bg-slate-800/50">
              <label className="mb-1 block text-[10px] font-extrabold text-[#667085] dark:text-slate-400">
                {isAr ? 'وظائف الكلى (eGFR) والكبد' : 'Renal (eGFR) & Hepatic Status'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={160}
                  value={patientState.latestEgfr ?? ''}
                  onChange={(e) =>
                    updatePatientSafetyField(
                      'latestEgfr',
                      e.target.value ? Number(e.target.value) : undefined
                    )
                  }
                  placeholder="eGFR (mL/min)"
                  className="w-28 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                  <input
                    type="checkbox"
                    checked={Boolean(patientState.hasHepaticImpairment)}
                    onChange={(e) =>
                      updatePatientSafetyField('hasHepaticImpairment', e.target.checked)
                    }
                    className="accent-[#0F766E]"
                  />
                  <span>{isAr ? 'قصور كبدي' : 'Hepatic Imp.'}</span>
                </label>
              </div>
            </div>

            {/* Pregnancy & Lactation */}
            <div className="rounded-xl border border-slate-200/80 bg-[#F7F9F8] p-2.5 dark:border-slate-700 dark:bg-slate-800/50">
              <label className="mb-1 block text-[10px] font-extrabold text-[#667085] dark:text-slate-400">
                {isAr ? 'الحمل والإرضاع' : 'Pregnancy & Lactation'}
              </label>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                  <input
                    type="checkbox"
                    disabled={patientState.gender === 'male'}
                    checked={Boolean(patientState.isPregnant)}
                    onChange={(e) =>
                      updatePatientSafetyField('isPregnant', e.target.checked)
                    }
                    className="accent-[#B42318]"
                  />
                  <span>{isAr ? 'حامل (Pregnant)' : 'Pregnant'}</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                  <input
                    type="checkbox"
                    disabled={patientState.gender === 'male'}
                    checked={Boolean(patientState.isBreastfeeding)}
                    onChange={(e) =>
                      updatePatientSafetyField('isBreastfeeding', e.target.checked)
                    }
                    className="accent-[#B45309]"
                  />
                  <span>{isAr ? 'مرضع (Lactating)' : 'Lactating'}</span>
                </label>
              </div>
            </div>

            {/* Chronic Medications Summary */}
            <div className="rounded-xl border border-slate-200/80 bg-[#F7F9F8] p-2.5 dark:border-slate-700 dark:bg-slate-800/50">
              <label className="mb-1 block text-[10px] font-extrabold text-[#667085] dark:text-slate-400">
                {isAr ? 'الأدوية المزمنة الحالية' : 'Chronic Home Medications'}
              </label>
              <input
                type="text"
                value={(patientState.currentMedications || []).join(', ')}
                onChange={(e) =>
                  updatePatientSafetyField(
                    'currentMedications',
                    e.target.value
                      .split(/[,،]+/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                  )
                }
                placeholder={isAr ? 'مثال: Warfarin, Metformin' : 'e.g. Warfarin, Metformin'}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
        </section>

        {/* Row 1: Vital Signs & Clinical Notes */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Vital Signs Card */}
          <section className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 shadow-2xs dark:border-slate-800 dark:bg-[#111827] lg:col-span-5">
            <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5 text-xs font-extrabold text-[#1F2933] dark:border-slate-800 dark:text-slate-100">
              <HeartPulse className="h-4 w-4 text-[#0F766E]" />
              <span>
                {isAr ? 'العلامات الحيوية (Vital Signs)' : 'Vital Signs & Triage'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[
                { key: 'bp', label: 'BP (mmHg)', placeholder: '120/80' },
                { key: 'hr', label: 'HR (bpm)', placeholder: '78' },
                { key: 'temp', label: 'Temp (°C)', placeholder: '37.0' },
                { key: 'spo2', label: 'SpO₂ (%)', placeholder: '98' },
                { key: 'rr', label: 'RR (/min)', placeholder: '16' },
                { key: 'rbs', label: 'RBS (mg/dL)', placeholder: '105' },
                { key: 'weight', label: isAr ? 'الوزن (kg)' : 'Weight (kg)', placeholder: '70' },
                { key: 'height', label: isAr ? 'الطول (cm)' : 'Height (cm)', placeholder: '172' },
              ].map((field) => (
                <div key={field.key}>
                  <label className="mb-1 block text-[10px] font-bold text-[#667085] dark:text-slate-400">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={vitalSigns[field.key as keyof typeof vitalSigns]}
                    onChange={(e) =>
                      setVitalSigns((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-2.5 py-1.5 text-xs font-bold text-[#1F2933] outline-none transition focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Chief Complaint, Examination & Provisional Diagnosis Card */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 shadow-2xs dark:border-slate-800 dark:bg-[#111827] lg:col-span-7">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5 text-xs font-extrabold text-[#1F2933] dark:border-slate-800 dark:text-slate-100">
              <ClipboardList className="h-4 w-4 text-[#0F766E]" />
              <span>
                {isAr
                  ? 'الشكوى الرئيسية، الفحص السريري، والتشخيص'
                  : 'Chief Complaint, Examination & Provisional Diagnosis'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                  {isAr ? 'الشكوى الرئيسية (Chief Complaint)' : 'Chief Complaint'}
                </label>
                <input
                  type="text"
                  value={chiefComplaint}
                  onChange={(e) => setChiefComplaint(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اكتب الشكوى لتفعيل التشخيص التفريقي وعلامات الخطر...'
                      : 'Enter chief complaint to trigger DDx & red-flag checks...'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs text-[#1F2933] outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                  {isAr ? 'التشخيص الأولي (Provisional Diagnosis)' : 'Provisional Diagnosis'}
                </label>
                <input
                  type="text"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اكتب التشخيص لاقتراح الفحوصات والعلاجات...'
                      : 'Enter diagnosis for workup & treatment prompts...'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-bold text-[#0F766E] outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-[var(--clinic-accent)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                  {isAr ? 'القصة المرضية (HPI)' : 'History of Present Illness'}
                </label>
                <textarea
                  rows={2}
                  value={historyOfPresentIllness}
                  onChange={(e) => setHistoryOfPresentIllness(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] p-2.5 text-xs text-[#1F2933] outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                  {isAr ? 'موجودات الفحص السريري (Examination)' : 'Physical Examination'}
                </label>
                <textarea
                  rows={2}
                  value={examinationFindings}
                  onChange={(e) => setExaminationFindings(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] p-2.5 text-xs text-[#1F2933] outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </section>
        </div>

        {/* =================================================================== */}
        {/* Specialty Anatomical 3D Studio OR Pediatric Care Tools              */}
        {/* =================================================================== */}
        {specialty.enablePediatricsTools ? (
          <PediatricsCareTools
            patientAgeYears={patientState.age}
            value={pediatricsData}
            onChange={(nextPed) => {
              setPediatricsData((prev) => ({
                ageMonths: prev?.ageMonths ?? Math.round(patientState.age * 12),
                vaccinesDueOrGiven: prev?.vaccinesDueOrGiven ?? [],
                developmentalMilestonesStatus: prev?.developmentalMilestonesStatus ?? 'on_track',
                redFlagsChecked: prev?.redFlagsChecked ?? [],
                calculatedDoses: prev?.calculatedDoses ?? [],
                ...prev,
                weightKg: nextPed.weightKg ?? prev?.weightKg ?? 0,
                heightCm: nextPed.heightCm ?? prev?.heightCm ?? 0,
                headCircumferenceCm: nextPed.headCircumferenceCm ?? prev?.headCircumferenceCm,
              }));
              if (nextPed.counselingNotes) {
                setClinicalAdvice(nextPed.counselingNotes);
              }
            }}
            onAddCalculatedDrugToPrescription={(rx) =>
              setPrescriptions((prev) => [...prev, rx])
            }
          />
        ) : (
          (specialty.primary3DModel ?? specialty.anatomyModel) !== 'none' && (
            <DentalJaw3D
              specialtyId={clinicSettings.specialtyId}
              primaryModel={(specialty.primary3DModel ?? specialty.anatomyModel) as Anatomy3DModelType}
              secondaryModel={specialty.secondary3DModel}
              pins={anatomyPins}
              onAddPin={handleAddAnatomyPin}
              onRemovePin={handleRemoveAnatomyPin}
              onCaptureSnapshot={handleCaptureAnatomySnapshot}
              autoAttachToReport={Boolean(clinicSettings.autoAttach3DToReport)}
            />
          )
        )}

        {/* Row 2: Diagnostic Orders & Prescription Builder */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Diagnostic Workup Card */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 shadow-2xs dark:border-slate-800 dark:bg-[#111827] lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                <FlaskConical className="h-4 w-4 text-[#0F766E]" />
                <span>
                  {isAr
                    ? `التحاليل والأشعة والباثولوجي (${diagnostics.length})`
                    : `Labs, Radiology & Pathology (${diagnostics.length})`}
                </span>
              </div>
            </div>

            <form onSubmit={handleAddManualOrder} className="flex gap-1.5">
              <select
                value={newOrderType}
                onChange={(e) =>
                  setNewOrderType(e.target.value as 'lab' | 'radiology' | 'pathology')
                }
                className="rounded-xl border border-slate-200 bg-[#F7F9F8] px-2.5 py-2 text-[11px] font-bold text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="lab">{isAr ? 'مختبر' : 'Lab'}</option>
                <option value="radiology">{isAr ? 'أشعة' : 'Radiology'}</option>
                <option value="pathology">{isAr ? 'باثولوجي' : 'Pathology'}</option>
              </select>

              <input
                type="text"
                value={newOrderName}
                onChange={(e) => setNewOrderName(e.target.value)}
                placeholder={isAr ? 'أضف فحصاً...' : 'Add diagnostic order...'}
                className="flex-1 rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800"
              />

              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-xl bg-[#0F766E] px-3 text-white transition hover:opacity-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>

            <div className="space-y-1.5">
              {diagnostics.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-[11px] text-[#667085] dark:border-slate-800 dark:text-slate-400">
                  {isAr
                    ? 'يمكنك إضافة الفحوصات يدوياً أو بنقرة واحدة من بطاقة مساعد LOGOS.'
                    : 'Add orders manually or with one tap from LOGOS Assistant cards.'}
                </p>
              ) : (
                diagnostics.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-[#F7F9F8] px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="flex items-center gap-2">
                      {ord.type === 'radiology' ? (
                        <Scan className="h-3.5 w-3.5 text-[var(--alert-info)]" />
                      ) : ord.type === 'pathology' ? (
                        <Microscope className="h-3.5 w-3.5 text-purple-600" />
                      ) : (
                        <Activity className="h-3.5 w-3.5 text-[#0F766E]" />
                      )}
                      <span className="font-bold">{ord.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDiagnostics((prev) => prev.filter((item) => item.id !== ord.id))
                      }
                      className="text-[#667085] hover:text-[#B42318]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Prescription Builder (Rx) Card */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 shadow-2xs dark:border-slate-800 dark:bg-[#111827] lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                <Pill className="h-4 w-4 text-[#0F766E]" />
                <span>
                  {isAr
                    ? `الوصفة الطبية وفحص الأمان الدوائي الفوري (${prescriptions.length})`
                    : `Prescription Builder & Real-Time Drug Safety (${prescriptions.length})`}
                </span>
              </div>
            </div>

            {suggestedAlternativeBanner && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#067647]/30 bg-[var(--alert-success-soft)] px-3 py-2 text-xs text-[#067647] dark:text-[var(--alert-success)]">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span className="font-bold">
                    {isAr ? 'البديل الآمن المقترح: ' : 'Suggested Safe Alternative: '}
                    {suggestedAlternativeBanner}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRxDraft((prev) => ({
                        ...prev,
                        drugName: suggestedAlternativeBanner,
                      }));
                      setSuggestedAlternativeBanner(null);
                    }}
                    className="rounded-lg bg-[#067647] px-2.5 py-1 text-[10px] font-extrabold text-white"
                  >
                    {isAr ? 'تعبئة في المسودة' : 'Fill Draft'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuggestedAlternativeBanner(null)}
                    className="px-1 text-xs font-bold"
                  >
                    ×
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={handleAddMedication}
              className="grid grid-cols-1 gap-2 sm:grid-cols-12"
            >
              <input
                type="text"
                value={rxDraft.drugName}
                onChange={(e) => setRxDraft({ ...rxDraft, drugName: e.target.value })}
                placeholder={isAr ? 'اسم الدواء العلمي أو التجاري...' : 'Drug name...'}
                className="rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs font-bold outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 sm:col-span-4"
              />
              <input
                type="text"
                value={rxDraft.dosage}
                onChange={(e) => setRxDraft({ ...rxDraft, dosage: e.target.value })}
                placeholder={isAr ? 'الجرعة (500 mg)' : 'Dose (500 mg)'}
                className="rounded-xl border border-slate-200 bg-[#F7F9F8] px-2.5 py-2 text-xs outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 sm:col-span-2"
              />
              <input
                type="text"
                value={rxDraft.frequency}
                onChange={(e) => setRxDraft({ ...rxDraft, frequency: e.target.value })}
                placeholder={isAr ? 'التكرار' : 'Frequency'}
                className="rounded-xl border border-slate-200 bg-[#F7F9F8] px-2.5 py-2 text-xs outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 sm:col-span-3"
              />
              <input
                type="text"
                value={rxDraft.duration}
                onChange={(e) => setRxDraft({ ...rxDraft, duration: e.target.value })}
                placeholder={isAr ? 'المدة' : 'Duration'}
                className="rounded-xl border border-slate-200 bg-[#F7F9F8] px-2.5 py-2 text-xs outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 sm:col-span-2"
              />
              <button
                type="submit"
                className="flex items-center justify-center rounded-xl bg-[#0F766E] py-2 text-xs font-extrabold text-white transition hover:opacity-95 sm:col-span-1"
                title={isAr ? 'إضافة للوصفة' : 'Add Medication'}
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>

            <div className="space-y-1.5">
              {prescriptions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-[11px] text-[#667085] dark:border-slate-800 dark:text-slate-400">
                  {isAr
                    ? 'أضف دواءً للبدء بالتحقق الحتمي من الجرعات القصوى، التحسس، والتداخلات الدوائية.'
                    : 'Add a medication to trigger instant deterministic checks for max dose, allergies & interactions.'}
                </p>
              ) : (
                prescriptions.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-[#F7F9F8] px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div>
                      <span className="font-extrabold text-[#1F2933] dark:text-slate-100">
                        {item.drugName}
                      </span>{' '}
                      <span className="font-bold text-[#0F766E] dark:text-[var(--clinic-accent)]">
                        {item.dosage}
                      </span>
                      <span className="mx-2 text-[#667085] dark:text-slate-400">•</span>
                      <span className="text-[#667085] dark:text-slate-300">
                        {item.frequency} ({item.duration})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPrescriptions((prev) => prev.filter((rx) => rx.id !== item.id))
                      }
                      className="text-[#667085] hover:text-[#B42318]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#667085] dark:text-slate-400">
                {isAr ? 'التعليمات السريرية للمريض' : 'Patient Clinical Advice'}
              </label>
              <input
                type="text"
                value={clinicalAdvice}
                onChange={(e) => setClinicalAdvice(e.target.value)}
                placeholder={
                  isAr
                    ? 'الراحة، الإكثار من السوائل، والمراجعة عند ظهور أي أعراض إنذارية...'
                    : 'Rest, hydration, and return immediately if warning symptoms develop...'
                }
                className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </section>
        </div>

        {/* =================================================================== */}
        {/* 3. Pre-Finalize / Pre-Print Critical Clinical Safety Gate           */}
        {/* =================================================================== */}
        {unacknowledgedCriticalSignals.length > 0 && (
          <section className="rounded-2xl border border-[#B42318]/50 bg-[var(--alert-danger-soft)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#B42318]" />
                <div>
                  <h3 className="text-xs font-extrabold text-[#B42318] dark:text-[var(--alert-critical)]">
                    {isAr
                      ? `بوابة الأمان السريري: يوجد (${unacknowledgedCriticalSignals.length}) إنذار خطر حرج غير مؤكّد`
                      : `Clinical Safety Gate: ${unacknowledgedCriticalSignals.length} Unacknowledged Critical Alert(s)`}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#7A271A] dark:text-[var(--alert-critical)]">
                    {unacknowledgedCriticalSignals
                      .map((s) => (isAr ? s.titleAr : s.titleEn))
                      .join(' • ')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowOverridePrompt((v) => !v)}
                className="rounded-xl border border-[#B42318]/40 bg-white px-3 py-1.5 text-xs font-extrabold text-[#B42318] transition hover:bg-[var(--alert-danger-soft)] dark:bg-slate-900 dark:text-[var(--alert-critical)]"
              >
                {isAr ? 'تسجيل مبرر طبي للتجاوز' : 'Document Clinical Override'}
              </button>
            </div>

            {showOverridePrompt && (
              <div className="mt-3 flex flex-col gap-2 border-t border-[#B42318]/20 pt-3 sm:flex-row">
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اكتب المبرر الطبي لتجاوز التنبيه (مثال: الجرعة محسوبة بدقة تحت إشراف مباشر)...'
                      : 'Enter clinical justification for override...'
                  }
                  className="flex-1 rounded-xl border border-[#B42318]/30 bg-white px-3 py-2 text-xs text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={!overrideReason.trim()}
                  onClick={handleConfirmCriticalOverride}
                  className="rounded-xl bg-[#B42318] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40"
                >
                  {isAr ? 'توثيق التجاوز والمتابعة' : 'Record Override & Proceed'}
                </button>
              </div>
            )}
          </section>
        )}

        {saveSuccessBanner && (
          <div className="flex items-center gap-2 rounded-xl bg-[#067647] px-4 py-3 text-xs font-bold text-white">
            <CheckCircle2 className="h-4 w-4" />
            <span>{saveSuccessBanner}</span>
          </div>
        )}

        {/* Consultation Action Bar */}
        <section className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => handleFinalizeVisit('prescription_only')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#FFFFFF] px-4 py-2.5 text-xs font-extrabold text-[#1F2933] transition hover:border-[#0F766E] dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100"
          >
            <Printer className="h-4 w-4 text-[#0F766E]" />
            <span>{isAr ? 'طباعة الوصفة (A5)' : 'Print Prescription (A5)'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleFinalizeVisit('full_report_with_rx')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#FFFFFF] px-4 py-2.5 text-xs font-extrabold text-[#1F2933] transition hover:border-[#0F766E] dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100"
          >
            <FileText className="h-4 w-4 text-[#0F766E]" />
            <span>{isAr ? 'طباعة التقرير + الوصفة (A4)' : 'Print Report + Rx (A4)'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleFinalizeVisit()}
            style={{ backgroundColor: accentHex }}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-95"
          >
            <Save className="h-4 w-4" />
            <span>{isAr ? 'حفظ وإنهاء المعاينة' : 'Save & Finalize Visit'}</span>
          </button>
        </section>
      </main>

      {/* ===================================================================== */}
      {/* 4. Synchronized LOGOS Clinical Assistant (Orb-Bot) & Slide-Out Drawer */}
      {/* ===================================================================== */}
      <MedicalAiChatbot
        specialtyId={clinicSettings.specialtyId}
        language={language}
        patient={patientState}
        chiefComplaint={chiefComplaint}
        historyOfPresentIllness={historyOfPresentIllness}
        examinationFindings={examinationFindings}
        diagnosis={diagnosis}
        vitalSigns={vitalSigns}
        prescriptions={prescriptions}
        diagnostics={diagnostics}
        onApplyDiagnosis={(dx) => setDiagnosis(dx)}
        onAddDiagnostic={(order) =>
          setDiagnostics((prev) => [
            ...prev,
            { ...order, id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
          ])
        }
        onAddMedication={(med) =>
          setPrescriptions((prev) => [
            ...prev,
            { ...med, id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
          ])
        }
        onReplaceMedication={(targetDrugName, replacement) =>
          setPrescriptions((prev) =>
            prev.map((rx) =>
              rx.drugName === targetDrugName ? { ...replacement, id: rx.id } : rx
            )
          )
        }
        onRemoveMedication={(targetDrugName) =>
          setPrescriptions((prev) => prev.filter((rx) => rx.drugName !== targetDrugName))
        }
      />

      <GeminiSlideOutDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialTab={drawerTab}
        clinicSettings={clinicSettings}
        onUpdateSettings={onUpdateSettings}
        patients={patients}
        visits={visits}
        onImportPatientsBatch={(newPatients, newVisits) => {
          onImportPatientsBatch?.(newPatients, newVisits);
        }}
        onSelectPatientForVisit={(pat) => {
          setPatientState(pat);
          onSelectPatient?.(pat);
        }}
        language={language}
        activeSignals={activeSignals}
      />
    </div>
  );
}
