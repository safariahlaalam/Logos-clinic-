'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import dynamic from 'next/dynamic';
import {
  Stethoscope,
  FlaskConical,
  Pill,
  Mic,
  Send,
  Printer,
  FileText,
  FileCheck2,
  CheckCircle2,
  Plus,
  Trash2,
  ArrowRight,
  Save,
  Sparkles,
  AlertTriangle,
  ShieldAlert,
  Sliders,
  Microscope,
  Building2,
  Copy,
  Check,
  HeartPulse,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  PrescriptionItem,
  DiagnosticOrderItem,
  PrintDocumentMode,
  VoiceFullReportResult,
  ReferralLetterData,
  AnatomicalPinMark,
  AnatomySnapshot,
  BeforeAfterPhotoPair,
  SessionTrackerState,
} from '@/types/logos';
import {
  SPECIALTIES_CONFIG,
  isBeforeAfterAllowedForSpecialty,
  lookupDrugSafetySpec,
} from '@/config/specialties';
import { SmartAutocompleteInput } from '@/components/ui/SmartAutocompleteInput';
import { PediatricsCareTools } from '@/components/specialty/PediatricsCareTools';
import { AestheticBeforeAfterPanel } from '@/components/specialty/AestheticBeforeAfterPanel';
import { VoiceFullReportModal } from '@/components/ai/VoiceFullReportModal';
import { ReferralSheetModal } from '@/components/workspace/ReferralSheetModal';
import { PrescriptionPreviewModal } from '@/components/PrescriptionPreviewModal';

const DentalJaw3D = dynamic(
  () => import('@/components/specialty/DentalJaw3D').then((mod) => mod.DentalJaw3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-[#F7F9F8] text-xs font-semibold text-[#667085]">
        جاري تحميل استوديو التصور التشريحي ثلاثي الأبعاد...
      </div>
    ),
  }
);

interface DoctorWorkspaceProps {
  clinicSettings: ClinicSettings;
  visit: ClinicalVisit;
  patient?: PatientRecord;
  onSaveVisit: (
    updatedVisit: ClinicalVisit,
    updatedPatientPatch?: Partial<PatientRecord>
  ) => void;
  onBackToQueue: () => void;
  /** فتح نافذة مصمم الوصفة والتقرير الطبي المخصص */
  onOpenPrescriptionDesigner?: () => void;
}

type ConsultationStep = 1 | 2 | 3 | 4;

export function DoctorWorkspace({
  clinicSettings,
  visit,
  patient,
  onSaveVisit,
  onBackToQueue,
  onOpenPrescriptionDesigner,
}: DoctorWorkspaceProps) {
  const [step, setStep] = useState<ConsultationStep>(1);
  const [draftVisit, setDraftVisit] = useState<ClinicalVisit>(visit);

  // Patient clinical safety profile (Allergies, Chronic Diseases, Weight)
  const [allergiesText, setAllergiesText] = useState<string>(
    (patient?.allergies || []).join('، ')
  );
  const [chronicConditionsText, setChronicConditionsText] = useState<string>(
    (patient?.chronicConditions || []).join('، ')
  );
  const [patientWeightKg, setPatientWeightKg] = useState<string>(
    visit.pediatricsData?.weightKg
      ? String(visit.pediatricsData.weightKg)
      : (patient as any)?.weightKg
      ? String((patient as any).weightKg)
      : ''
  );

  // Patient aesthetic gallery & session trackers
  const [beforeAfterGallery, setBeforeAfterGallery] = useState<BeforeAfterPhotoPair[]>(
    patient?.beforeAfterGallery || []
  );
  const [sessionTrackers, setSessionTrackers] = useState<SessionTrackerState[]>(
    patient?.sessionTrackers || []
  );

  // Unified Labs, Radiology & Pathology input state
  const [diagType, setDiagType] = useState<'lab' | 'radiology' | 'pathology'>('lab');
  const [diagName, setDiagName] = useState('');
  const [diagUrgency, setDiagUrgency] = useState<'routine' | 'urgent'>('routine');
  const [diagNotes, setDiagNotes] = useState('');

  // Prescription input state
  const [drugName, setDrugName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('مرتين يومياً');
  const [duration, setDuration] = useState('5 أيام');
  const [instructions, setInstructions] = useState('بعد الطعام');

  // Inline Referral Tab state (auto-synced with clinical notes)
  const [refToDoctorOrHospital, setRefToDoctorOrHospital] = useState(
    visit.referralLetter?.referredTo || ''
  );
  const [refTargetSpecialty, setRefTargetSpecialty] = useState(
    visit.referralLetter?.targetSpecialty || ''
  );
  const [refReason, setRefReason] = useState(
    visit.referralLetter?.reasonForReferral || 'للتقييم التخصصي وإجراء اللازم'
  );
  const [refUrgency, setRefUrgency] = useState<'routine' | 'urgent'>(
    (visit.referralLetter?.urgency as 'routine' | 'urgent') || 'routine'
  );
  const [refCustomSummary, setRefCustomSummary] = useState<string>('');
  const [refSummaryManuallyEdited, setRefSummaryManuallyEdited] = useState(false);
  const [copiedReferral, setCopiedReferral] = useState(false);

  // Modals state
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isReferralModalOpen, setIsReferralModalOpen] = useState(false);
  const [printModalState, setPrintModalState] = useState<{
    open: boolean;
    mode: PrintDocumentMode;
  }>({ open: false, mode: 'full_report_with_rx' });

  const [savedFeedback, setSavedFeedback] = useState<'idle' | 'saving' | 'saved'>('idle');
  const isInitialMount = useRef(true);

  useEffect(() => {
    setDraftVisit(visit);
    setRefToDoctorOrHospital(visit.referralLetter?.referredTo || '');
    setRefTargetSpecialty(visit.referralLetter?.targetSpecialty || '');
    setRefReason(
      visit.referralLetter?.reasonForReferral || 'للتقييم التخصصي وإجراء اللازم'
    );
    setRefSummaryManuallyEdited(false);
  }, [visit]);

  useEffect(() => {
    if (patient) {
      setBeforeAfterGallery(patient.beforeAfterGallery || []);
      setSessionTrackers(patient.sessionTrackers || []);
      setAllergiesText((patient.allergies || []).join('، '));
      setChronicConditionsText((patient.chronicConditions || []).join('، '));
    }
  }, [patient]);

  const specConfig =
    SPECIALTIES_CONFIG[clinicSettings.specialtyId] || SPECIALTIES_CONFIG.general_surgery;

  // ==========================================================================
  // Auto-Generated Referral Summary from Doctor's Clinical Notes
  // ==========================================================================
  const autoCompiledClinicalSummary = useMemo(() => {
    const lines: string[] = [];
    if (draftVisit.chiefComplaint?.trim()) {
      lines.push(`• الشكوى الرئيسية (Chief Complaint): ${draftVisit.chiefComplaint.trim()}`);
    }
    if (draftVisit.historyOfPresentIllness?.trim()) {
      lines.push(`• القصة المرضية (HPI): ${draftVisit.historyOfPresentIllness.trim()}`);
    }
    if (draftVisit.examinationFindings?.trim()) {
      lines.push(`• الفحص السريري (Examination): ${draftVisit.examinationFindings.trim()}`);
    }
    if (draftVisit.diagnosis?.trim()) {
      lines.push(`• التشخيص المبدئي (Diagnosis): ${draftVisit.diagnosis.trim()}`);
    }
    if ((draftVisit.procedures || []).length > 0) {
      lines.push(
        `• الإجراءات المنفذة: ${(draftVisit.procedures || []).map((p) => p.name).join('، ')}`
      );
    }
    if ((draftVisit.diagnostics || []).length > 0) {
      lines.push(
        `• التحاليل والأشعة المطلوبة: ${(draftVisit.diagnostics || [])
          .map((d) => d.name)
          .join('، ')}`
      );
    }
    if ((draftVisit.prescriptions || []).length > 0) {
      lines.push(
        `• العلاج الموصوف حالياً: ${(draftVisit.prescriptions || [])
          .map((r) => `${r.drugName} (${r.dosage} - ${r.frequency})`)
          .join('، ')}`
      );
    }
    if (allergiesText.trim()) {
      lines.push(`• الحساسية الدوائية/الغذائية: ${allergiesText.trim()}`);
    }
    if (chronicConditionsText.trim()) {
      lines.push(`• الأمراض المزمنة: ${chronicConditionsText.trim()}`);
    }
    return lines.join('\n');
  }, [
    draftVisit.chiefComplaint,
    draftVisit.historyOfPresentIllness,
    draftVisit.examinationFindings,
    draftVisit.diagnosis,
    draftVisit.procedures,
    draftVisit.diagnostics,
    draftVisit.prescriptions,
    allergiesText,
    chronicConditionsText,
  ]);

  useEffect(() => {
    if (!refSummaryManuallyEdited) {
      setRefCustomSummary(autoCompiledClinicalSummary);
    }
  }, [autoCompiledClinicalSummary, refSummaryManuallyEdited]);

  // ==========================================================================
  // Real-Time Drug Safety & Allergy Check (للتنبيه الفوري أثناء وصف العلاج)
  // ==========================================================================
  const currentDrugSafetyAlert = useMemo(() => {
    if (!drugName.trim()) return null;
    const alerts: { level: 'danger' | 'warning'; message: string }[] = [];

    // 1. Check Patient Allergies
    const allergiesList = allergiesText
      .split(/[,،\n]+/)
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);
    const drugLower = `${drugName} ${genericName}`.toLowerCase();

    for (const allergy of allergiesList) {
      if (
        drugLower.includes(allergy) ||
        (allergy.includes('penicillin') &&
          (drugLower.includes('augmentin') ||
            drugLower.includes('amoxicillin') ||
            drugLower.includes('ampicillin'))) ||
        (allergy.includes('بنسلين') &&
          (drugLower.includes('augmentin') || drugLower.includes('amoxicillin'))) ||
        (allergy.includes('nsaid') &&
          (drugLower.includes('brufen') ||
            drugLower.includes('cataflam') ||
            drugLower.includes('voltaren') ||
            drugLower.includes('arcoxia')))
      ) {
        alerts.push({
          level: 'danger',
          message: `تنبيه حساسية دوائية: المريض لديه حساسية مسجلة تجاه (${allergy})!`,
        });
      }
    }

    // 2. Check Max / Lethal Dose thresholds
    const spec = lookupDrugSafetySpec(drugName);
    const numericMgMatch = dosage.match(/(\d+(?:\.\d+)?)\s*mg/i);
    if (spec && numericMgMatch) {
      const singleMg = parseFloat(numericMgMatch[1]);
      if (spec.lethalDoseMg && singleMg >= spec.lethalDoseMg) {
        alerts.push({
          level: 'danger',
          message: `تحذير حرج (جرعة قاتلة محتملة): الجرعة المدخلة (${singleMg} mg) تتجاوز الحد السمي القاتل لدواء ${spec.drugName}!`,
        });
      } else if (spec.maxSingleDoseMg && singleMg > spec.maxSingleDoseMg) {
        alerts.push({
          level: 'warning',
          message: `تجاوز الجرعة القصوى المفردة: الحد الأقصى الموصى به لـ ${spec.drugName} هو ${spec.maxSingleDoseMg} mg للجرعة الواحدة.`,
        });
      }
    }

    return alerts.length > 0 ? alerts : null;
  }, [drugName, genericName, dosage, allergiesText]);

  // ==========================================================================
  // Live Sync to Logos Copilot & Debounced Auto-Save to IndexedDB
  // ==========================================================================
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('logos:clinical-context', {
          detail: {
            specialtyId: clinicSettings.specialtyId,
            visit: draftVisit,
            allergies: allergiesText
              .split(/[,،\n]+/)
              .map((s) => s.trim())
              .filter(Boolean),
            chronicConditions: chronicConditionsText
              .split(/[,،\n]+/)
              .map((s) => s.trim())
              .filter(Boolean),
            weightKg: patientWeightKg ? parseFloat(patientWeightKg) : undefined,
          },
        })
      );
    }

    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    setSavedFeedback('saving');
    const timer = setTimeout(() => {
      const updated: ClinicalVisit = {
        ...draftVisit,
        updatedAt: new Date().toISOString(),
      };
      onSaveVisit(updated, {
        allergies: allergiesText
          .split(/[,،\n]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        chronicConditions: chronicConditionsText
          .split(/[,،\n]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        beforeAfterGallery,
        sessionTrackers,
        updatedAt: new Date().toISOString(),
      });
      setSavedFeedback('saved');
    }, 750);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftVisit, allergiesText, chronicConditionsText, beforeAfterGallery, sessionTrackers]);

  // ==========================================================================
  // Handlers: 3D Anatomy Pins & Optional Snapshot Attachment
  // ==========================================================================
  const handleAddAnatomyPin = (pin: AnatomicalPinMark) => {
    const nextPins = [...(draftVisit.anatomyPins || []), pin];
    let nextSnapshots = draftVisit.anatomySnapshots || [];

    if (clinicSettings.autoAttach3DToReport) {
      const autoSnap: AnatomySnapshot = {
        id: `auto-snap-${Date.now()}`,
        modelType: pin.modelType,
        imageDataUrl: '',
        pins: nextPins,
        caption: 'تأشير تشريحي تلقائي',
        createdAt: new Date().toISOString(),
      };
      nextSnapshots = [autoSnap];
    }

    setDraftVisit({
      ...draftVisit,
      anatomyPins: nextPins,
      anatomySnapshots: nextSnapshots,
    });
  };

  const handleRemoveAnatomyPin = (pinId: string) => {
    const nextPins = (draftVisit.anatomyPins || []).filter((p) => p.id !== pinId);
    setDraftVisit({
      ...draftVisit,
      anatomyPins: nextPins,
    });
  };

  const handleCaptureAnatomySnapshot = (snapshot: AnatomySnapshot) => {
    setDraftVisit({
      ...draftVisit,
      anatomySnapshots: [...(draftVisit.anatomySnapshots || []), snapshot],
    });
  };

  // ==========================================================================
  // Handlers: Unified Labs, Radiology & Pathology
  // ==========================================================================
  const handleAddDiagnostic = () => {
    if (!diagName.trim()) return;
    const item: DiagnosticOrderItem = {
      id: `dg-${Date.now()}`,
      type: diagType as DiagnosticOrderItem['type'],
      name: diagName.trim(),
      urgency: diagUrgency,
      notes: diagNotes.trim() || undefined,
    };
    setDraftVisit({
      ...draftVisit,
      diagnostics: [...(draftVisit.diagnostics || []), item],
    });
    setDiagName('');
    setDiagNotes('');
  };

  const handleRemoveDiagnostic = (id: string) => {
    setDraftVisit({
      ...draftVisit,
      diagnostics: (draftVisit.diagnostics || []).filter((d) => d.id !== id),
    });
  };

  // ==========================================================================
  // Handlers: Medications / Prescription
  // ==========================================================================
  const handleAddPrescription = () => {
    if (!drugName.trim()) return;
    const rx: PrescriptionItem = {
      id: `rx-${Date.now()}`,
      drugName: drugName.trim(),
      genericName: genericName.trim() || undefined,
      dosage: dosage.trim() || '1 حبة',
      frequency: frequency.trim() || 'مرتين يومياً',
      duration: duration.trim() || '5 أيام',
      instructions: instructions.trim() || undefined,
    };
    setDraftVisit({
      ...draftVisit,
      prescriptions: [...(draftVisit.prescriptions || []), rx],
    });
    setDrugName('');
    setGenericName('');
    setDosage('');
  };

  const handleRemovePrescription = (id: string) => {
    setDraftVisit({
      ...draftVisit,
      prescriptions: (draftVisit.prescriptions || []).filter((r) => r.id !== id),
    });
  };

  // ==========================================================================
  // Handler: Apply Voice-to-Full-Report AI Result
  // ==========================================================================
  const handleApplyVoiceFullReport = (res: VoiceFullReportResult) => {
    setDraftVisit((prev) => ({
      ...prev,
      chiefComplaint: res.chiefComplaint || prev.chiefComplaint,
      historyOfPresentIllness: res.historyOfPresentIllness || prev.historyOfPresentIllness,
      examinationFindings: res.physicalExamination || prev.examinationFindings,
      diagnosis: res.provisionalDiagnosis || prev.diagnosis,
      procedures:
        res.proceduresPerformed.length > 0
          ? [...(prev.procedures || []), ...res.proceduresPerformed]
          : prev.procedures,
      diagnostics:
        res.diagnosticOrders.length > 0
          ? [...(prev.diagnostics || []), ...res.diagnosticOrders]
          : prev.diagnostics,
      prescriptions:
        res.medications.length > 0
          ? [...(prev.prescriptions || []), ...res.medications]
          : prev.prescriptions,
      clinicalAdvice: res.treatmentPlanAndAdvice || prev.clinicalAdvice,
    }));
  };

  // ==========================================================================
  // Handler: Save Visit & Trigger Print
  // ==========================================================================
  const persistCurrentVisit = (markCompleted = false) => {
    const updated: ClinicalVisit = {
      ...draftVisit,
      status: markCompleted ? 'completed' : draftVisit.status,
      updatedAt: new Date().toISOString(),
    };
    setDraftVisit(updated);
    onSaveVisit(updated, {
      allergies: allergiesText
        .split(/[,،\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      chronicConditions: chronicConditionsText
        .split(/[,،\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      beforeAfterGallery,
      sessionTrackers,
      updatedAt: new Date().toISOString(),
    });
    setSavedFeedback('saved');
  };

  const handleOpenPrintMode = (mode: PrintDocumentMode) => {
    persistCurrentVisit(true);
    setPrintModalState({ open: true, mode });
  };

  const handleSaveReferral = (refData: ReferralLetterData, triggerPrint: boolean) => {
    const updated: ClinicalVisit = {
      ...draftVisit,
      referralLetter: refData,
      updatedAt: new Date().toISOString(),
    };
    setDraftVisit(updated);
    onSaveVisit(updated);
    if (triggerPrint) {
      setPrintModalState({ open: true, mode: 'referral_letter' });
    }
  };

  const handlePrintInlineReferral = () => {
    const refData: ReferralLetterData = {
      referredTo: refToDoctorOrHospital.trim() || 'الزميل الاستشاري المحترم / المستشفى التخصصي',
      targetSpecialty: refTargetSpecialty.trim() || 'الاختصاص المعني',
      reasonForReferral: refReason.trim() || 'للتقييم التخصصي وإجراء اللازم',
      clinicalSummary: refCustomSummary.trim() || autoCompiledClinicalSummary,
      urgency: refUrgency,
      referralDate: new Date().toISOString().slice(0, 10),
    };
    handleSaveReferral(refData, true);
  };

  const handleCopyReferralText = () => {
    const fullText = [
      `تحويل طبي من: ${clinicSettings.clinicNameAr} — د. ${clinicSettings.doctorNameAr}`,
      `إلى: ${refToDoctorOrHospital || 'الزميل الاستشاري المحترم'} (${refTargetSpecialty || 'الاختصاص المعني'})`,
      `المريض: ${draftVisit.patientName} (${draftVisit.patientAge} سنة)`,
      `سبب التحويل: ${refReason}`,
      `--- الملخص السريري ---`,
      refCustomSummary || autoCompiledClinicalSummary,
    ].join('\n');
    navigator.clipboard?.writeText(fullText);
    setCopiedReferral(true);
    setTimeout(() => setCopiedReferral(false), 2000);
  };

  return (
    <div className="space-y-3.5">
      {/* ====================================================================
          1. TOP PATIENT HEADER & QUICK ACTIONS (هادئ ومرتب)
         ==================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToQueue}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            title="العودة لقائمة الانتظار"
          >
            <ArrowRight className="h-4 w-4" />
            <span>القائمة</span>
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-teal-600 px-2 py-0.5 text-xs font-black text-white">
                #{draftVisit.queueNumber}
              </span>
              <h2 className="text-sm font-extrabold text-slate-900">
                {draftVisit.patientName}
              </h2>
              <span className="text-xs text-slate-500">
                ({draftVisit.patientAge} سنة •{' '}
                {draftVisit.patientGender === 'male' ? 'ذكر' : 'أنثى'})
              </span>
              {savedFeedback === 'saved' && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  حُفظ تلقائياً ✓
                </span>
              )}
              {savedFeedback === 'saving' && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                  جاري الحفظ...
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              الاختصاص: <strong style={{ color: specConfig.accentColor }}>{specConfig.nameAr}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVoiceModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
          >
            <Mic className="h-3.5 w-3.5" />
            <span>التقرير الصوتي AI</span>
          </button>

          {onOpenPrescriptionDesigner && (
            <button
              type="button"
              onClick={onOpenPrescriptionDesigner}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
              title="تخصيص قالب الوصفة والختم والشعار"
            >
              <Sliders className="h-3.5 w-3.5 text-teal-600" />
              <span className="hidden sm:inline">مصمم الوصفة</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => persistCurrentVisit(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
          >
            <Save className="h-3.5 w-3.5 text-teal-600" />
            <span>حفظ</span>
          </button>
        </div>
      </div>

      {/* ====================================================================
          2. PINNED PATIENT CLINICAL SAFETY BAR (الحساسية والأمراض المزمنة والوزن)
         ==================================================================== */}
      <div
        className={`grid grid-cols-1 gap-2.5 rounded-2xl border px-4 py-2.5 md:grid-cols-12 ${
          allergiesText.trim()
            ? 'border-rose-200 bg-rose-50/60'
            : 'border-slate-200/80 bg-slate-50/70'
        }`}
      >
        <div className="flex items-center gap-2 md:col-span-5">
          <ShieldAlert
            className={`h-4 w-4 shrink-0 ${
              allergiesText.trim() ? 'text-rose-600' : 'text-slate-400'
            }`}
          />
          <input
            type="text"
            value={allergiesText}
            onChange={(e) => setAllergiesText(e.target.value)}
            placeholder="الحساسية الدوائية / الغذائية (مثل: Penicillin, NSAIDs)..."
            className={`w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs focus:outline-none ${
              allergiesText.trim()
                ? 'border-rose-300 font-semibold text-rose-900'
                : 'border-slate-200 text-slate-700'
            }`}
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-5">
          <HeartPulse className="h-4 w-4 shrink-0 text-amber-600" />
          <input
            type="text"
            value={chronicConditionsText}
            onChange={(e) => setChronicConditionsText(e.target.value)}
            placeholder="الأمراض المزمنة (مثل: سكري، ضغط، ربو، قصور كلى)..."
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 md:col-span-2">
          <span className="shrink-0 text-[11px] font-semibold text-slate-500">الوزن:</span>
          <input
            type="number"
            min="1"
            max="300"
            value={patientWeightKg}
            onChange={(e) => setPatientWeightKg(e.target.value)}
            placeholder="كغم"
            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-xs font-bold text-slate-800 focus:border-teal-500 focus:outline-none"
          />
        </div>
      </div>

      {/* ====================================================================
          3. 4-SECTION WORKFLOW BAR:
             الهيستوري والاكزامينيشن | اللابس والأشعة | المديكيشن | التحويل الطبي
         ==================================================================== */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs sm:grid-cols-4">
        {[
          {
            id: 1 as ConsultationStep,
            title: '1. الهيستوري والاكزامينيشن',
            shortTitle: 'الهيستوري والفحص',
            icon: Stethoscope,
            badge: draftVisit.diagnosis ? '✓' : undefined,
          },
          {
            id: 2 as ConsultationStep,
            title: '2. اللابس والأشعة والنسيج',
            shortTitle: 'اللابس والأشعة',
            icon: FlaskConical,
            badge:
              (draftVisit.diagnostics || []).length > 0
                ? String((draftVisit.diagnostics || []).length)
                : undefined,
          },
          {
            id: 3 as ConsultationStep,
            title: '3. المديكيشن والطباعة',
            shortTitle: 'المديكيشن والطباعة',
            icon: Pill,
            badge:
              (draftVisit.prescriptions || []).length > 0
                ? String((draftVisit.prescriptions || []).length)
                : undefined,
          },
          {
            id: 4 as ConsultationStep,
            title: '4. التحويل الطبي (Referral)',
            shortTitle: 'التحويل الطبي',
            icon: Send,
            badge: draftVisit.referralLetter ? '✓' : undefined,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = step === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-all ${
                active
                  ? item.id === 4
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-50/80 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active
                    ? 'text-white'
                    : item.id === 4
                    ? 'text-indigo-600'
                    : 'text-teal-600'
                }`}
              />
              <span className="hidden md:inline">{item.title}</span>
              <span className="md:hidden">{item.shortTitle}</span>
              {item.badge && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                    active ? 'bg-white/20 text-white' : 'bg-teal-100 text-teal-800'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ====================================================================
          STEP 1: الهيستوري والاكزامينيشن والتشخيص والمجسم 3D
         ==================================================================== */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            {/* Row 1: Chief Complaint & History of Present Illness */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SmartAutocompleteInput
                label="الشكوى الرئيسية (Chief Complaint)"
                value={draftVisit.chiefComplaint}
                onChange={(val) => setDraftVisit({ ...draftVisit, chiefComplaint: val })}
                fieldType="chiefComplaint"
                specialtyId={clinicSettings.specialtyId}
                multiline
                rows={2}
                placeholder="اكتب حرفين للاختيار من +200 شكوى سريرية..."
              />

              <SmartAutocompleteInput
                label="القصة المرضية المفصلة (History of Present Illness)"
                value={draftVisit.historyOfPresentIllness || ''}
                onChange={(val) =>
                  setDraftVisit({ ...draftVisit, historyOfPresentIllness: val })
                }
                fieldType="historyOfPresentIllness"
                specialtyId={clinicSettings.specialtyId}
                multiline
                rows={2}
                placeholder="اكتب حرفين لإدراج تفاصيل القصة المرضية..."
              />
            </div>

            {/* Row 2: Clinical Examination & Provisional Diagnosis */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SmartAutocompleteInput
                label="نتائج الفحص السريري (Clinical Examination)"
                value={draftVisit.examinationFindings}
                onChange={(val) =>
                  setDraftVisit({ ...draftVisit, examinationFindings: val })
                }
                fieldType="examinationFindings"
                specialtyId={clinicSettings.specialtyId}
                multiline
                rows={2}
                placeholder="اكتب حرفين لإدراج علامات الفحص السريري..."
              />

              <SmartAutocompleteInput
                label="التشخيص والتشخيص التفريقي (Diagnosis & Differential)"
                value={draftVisit.diagnosis}
                onChange={(val) => setDraftVisit({ ...draftVisit, diagnosis: val })}
                fieldType="diagnosis"
                specialtyId={clinicSettings.specialtyId}
                multiline
                rows={2}
                placeholder="اكتب حرفين للبحث في التشخيصات وأكواد ICD-10..."
              />
            </div>

            {/* Row 3: Clinical Advice & Next Follow-Up */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-9">
                <SmartAutocompleteInput
                  label="التعليمات والإرشادات الطبية للمريض (Clinical Advice)"
                  value={draftVisit.clinicalAdvice}
                  onChange={(val) => setDraftVisit({ ...draftVisit, clinicalAdvice: val })}
                  fieldType="clinicalAdvice"
                  specialtyId={clinicSettings.specialtyId}
                  placeholder="اختر أو اكتب النصائح والتعليمات العلاجية..."
                />
              </div>

              <div className="md:col-span-3">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  موعد المراجعة القادمة
                </label>
                <input
                  type="date"
                  value={draftVisit.nextFollowUpDate || ''}
                  onChange={(e) =>
                    setDraftVisit({ ...draftVisit, nextFollowUpDate: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* 1. لوحة طب الأطفال التفاعلية (بديل الـ 3D لطب الأطفال) */}
          {specConfig.enablePediatricsTools && (
            <PediatricsCareTools
              patientAgeYears={draftVisit.patientAge}
              value={draftVisit.pediatricsData}
              onChange={(pedData) =>
                setDraftVisit({ ...draftVisit, pediatricsData: pedData })
              }
              onAddCalculatedDrugToPrescription={(rx) =>
                setDraftVisit((prev) => ({
                  ...prev,
                  prescriptions: [...(prev.prescriptions || []), rx],
                }))
              }
            />
          )}

          {/* 2. المجسم ثلاثي الأبعاد المخصص للاختصاص (Lazy-Loaded) */}
          {!specConfig.enablePediatricsTools && specConfig.primary3DModel !== 'none' && (
            <DentalJaw3D
              specialtyId={clinicSettings.specialtyId}
              primaryModel={specConfig.primary3DModel}
              secondaryModel={specConfig.secondary3DModel}
              pins={draftVisit.anatomyPins || []}
              onAddPin={handleAddAnatomyPin}
              onRemovePin={handleRemoveAnatomyPin}
              onCaptureSnapshot={handleCaptureAnatomySnapshot}
              autoAttachToReport={clinicSettings.autoAttach3DToReport}
            />
          )}

          {/* 3. معرض قبل وبعد وقسم الليزر والحقن (محصور بالتجميل والأسنان والجلدية فقط) */}
          {isBeforeAfterAllowedForSpecialty(clinicSettings.specialtyId) && (
            <AestheticBeforeAfterPanel
              specialtyId={clinicSettings.specialtyId}
              patientId={draftVisit.patientId}
              visitId={draftVisit.id}
              procedures={draftVisit.procedures || []}
              onChangeProcedures={(procs) =>
                setDraftVisit({ ...draftVisit, procedures: procs })
              }
              beforeAfterGallery={beforeAfterGallery}
              onChangeGallery={setBeforeAfterGallery}
              sessionTrackers={sessionTrackers}
              onChangeSessionTrackers={setSessionTrackers}
            />
          )}

          {/* 4. إجراءات سريرية سريعة لبقية الاختصاصات */}
          {!isBeforeAfterAllowedForSpecialty(clinicSettings.specialtyId) &&
            specConfig.proceduresTemplates.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <h3 className="mb-2.5 text-xs font-bold text-slate-800">
                  الإجراءات السريرية والتشخيصية ({specConfig.nameAr})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {specConfig.proceduresTemplates.map((pt, idx) => {
                    const exists = (draftVisit.procedures || []).some(
                      (p) => p.name === pt.name
                    );
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          if (exists) {
                            setDraftVisit({
                              ...draftVisit,
                              procedures: (draftVisit.procedures || []).filter(
                                (p) => p.name !== pt.name
                              ),
                            });
                          } else {
                            setDraftVisit({
                              ...draftVisit,
                              procedures: [
                                ...(draftVisit.procedures || []),
                                { id: `proc-${Date.now()}-${idx}`, ...pt },
                              ],
                            });
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          exists
                            ? 'bg-teal-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50'
                        }`}
                      >
                        {exists ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        <span>{pt.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-xl bg-teal-600 px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-teal-700"
            >
              التالي: اللابس والأشعة والنسيج ←
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          STEP 2: اللابس والأشعة والفحص النسيجي (Labs, Radiology & Pathology)
         ==================================================================== */}
      {step === 2 && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-sky-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  التحاليل المختبرية والأشعة والفحوصات النسيجية
                </h3>
                <p className="text-xs text-slate-500">
                  اختر نوع الفحص ثم ابحث بالإكمال التلقائي لإضافته فوراً
                </p>
              </div>
            </div>

            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                type="button"
                onClick={() => setDiagType('lab')}
                className={`rounded-lg px-3 py-1 font-bold transition ${
                  diagType === 'lab' ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                تحليل مختبري (Lab)
              </button>
              <button
                type="button"
                onClick={() => setDiagType('radiology')}
                className={`rounded-lg px-3 py-1 font-bold transition ${
                  diagType === 'radiology' ? 'bg-indigo-600 text-white' : 'text-slate-600'
                }`}
              >
                أشعة / سونار / رنين
              </button>
              <button
                type="button"
                onClick={() => setDiagType('pathology')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-bold transition ${
                  diagType === 'pathology' ? 'bg-purple-600 text-white' : 'text-slate-600'
                }`}
              >
                <Microscope className="h-3.5 w-3.5" />
                <span>نسيجي (Histopathology)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <SmartAutocompleteInput
                label={
                  diagType === 'lab'
                    ? 'اسم التحليل المختبري'
                    : diagType === 'radiology'
                    ? 'اسم الفحص الشعاعي'
                    : 'اسم الخزعة أو الفحص النسيجي'
                }
                value={diagName}
                onChange={setDiagName}
                fieldType={
                  diagType === 'lab'
                    ? 'labs'
                    : diagType === 'radiology'
                    ? 'radiology'
                    : 'pathology'
                }
                specialtyId={clinicSettings.specialtyId}
                placeholder={
                  diagType === 'lab'
                    ? 'CBC, HbA1c, Ferritin, LFT, RFT...'
                    : diagType === 'radiology'
                    ? 'Ultrasound, CT Scan, MRI, OPG...'
                    : 'Excisional Biopsy, FNAC, Pap Smear...'
                }
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">الأولوية</label>
              <select
                value={diagUrgency}
                onChange={(e) => setDiagUrgency(e.target.value as 'routine' | 'urgent')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold"
              >
                <option value="routine">اعتيادي (Routine)</option>
                <option value="urgent">مستعجل (Urgent)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">ملاحظة</label>
              <input
                type="text"
                value={diagNotes}
                onChange={(e) => setDiagNotes(e.target.value)}
                placeholder="صائم / مع صبغة..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>

            <div className="flex items-end md:col-span-2">
              <button
                type="button"
                onClick={handleAddDiagnostic}
                className="flex w-full items-center justify-center gap-1 rounded-xl bg-sky-600 py-2.5 text-xs font-bold text-white hover:bg-sky-700"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          {/* Quick One-Click Specialty Diagnostics */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {specConfig.commonDiagnostics.map((cd, i) => (
              <button
                key={i}
                type="button"
                onClick={() =>
                  setDraftVisit({
                    ...draftVisit,
                    diagnostics: [
                      ...(draftVisit.diagnostics || []),
                      {
                        id: `dg-q-${Date.now()}-${i}`,
                        type: cd.type as DiagnosticOrderItem['type'],
                        name: cd.name,
                        urgency: cd.urgency || 'routine',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50"
              >
                <Sparkles className="h-3 w-3 text-sky-600" />
                <span>+ {cd.name}</span>
              </button>
            ))}
          </div>

          {/* Added Diagnostics List */}
          {(draftVisit.diagnostics || []).length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              {(draftVisit.diagnostics || []).map((dg) => {
                const typeStr = String(dg.type);
                return (
                  <div
                    key={dg.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold text-white ${
                          typeStr === 'radiology'
                            ? 'bg-indigo-600'
                            : typeStr === 'pathology'
                            ? 'bg-purple-600'
                            : 'bg-sky-600'
                        }`}
                      >
                        {typeStr === 'radiology'
                          ? 'أشعة'
                          : typeStr === 'pathology'
                          ? 'نسيجي'
                          : 'تحليل'}
                      </span>
                      <span className="font-bold text-slate-900">{dg.name}</span>
                      {dg.urgency === 'urgent' && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                          مستعجل
                        </span>
                      )}
                      {dg.notes && <span className="text-slate-500">({dg.notes})</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveDiagnostic(dg.id)}
                      className="text-rose-500 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
            >
              → السابق: الهيستوري والاكزامينيشن
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="rounded-xl bg-teal-600 px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-teal-700"
            >
              التالي: المديكيشن والطباعة ←
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          STEP 3: المديكيشن + أيقونة الطباعة الثلاثية في النهاية وقبل التحويل
         ==================================================================== */}
      {step === 3 && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Pill className="h-5 w-5 text-teal-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  الوصفة العلاجية (Medications) والطباعة المعتمدة
                </h3>
                <p className="text-xs text-slate-500">
                  أضف الأدوية مع فحص الجرعات والحساسية تلقائياً ثم اختر نمط الطباعة
                </p>
              </div>
            </div>
          </div>

          {/* Add Medication Form */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <SmartAutocompleteInput
                label="اسم الدواء (إكمال تلقائي فوري)"
                value={drugName}
                onChange={setDrugName}
                onSelectSuggestion={(item) => {
                  const matched = specConfig.commonMedications.find(
                    (m) => m.drugName === item.value
                  );
                  if (matched) {
                    setGenericName(matched.genericName || '');
                    setDosage(matched.dosage);
                    setFrequency(matched.frequency);
                    setDuration(matched.duration);
                    setInstructions(matched.instructions || 'بعد الطعام');
                  } else if (item.labelAr) {
                    setGenericName(item.labelAr);
                  }
                }}
                fieldType="medications"
                specialtyId={clinicSettings.specialtyId}
                dir="ltr"
                placeholder="Augmentin, Panadol, Concor..."
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">الجرعة</label>
              <input
                type="text"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="500 mg / 1 حبة"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">التكرار</label>
              <input
                type="text"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="مرتين يومياً"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">المدة</label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="5 أيام"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>

            <div className="flex items-end md:col-span-2">
              <button
                type="button"
                onClick={handleAddPrescription}
                className="flex w-full items-center justify-center gap-1 rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white hover:bg-teal-700"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة دواء</span>
              </button>
            </div>
          </div>

          {/* Instant Drug Safety & Allergy Warning Box */}
          {currentDrugSafetyAlert && (
            <div className="space-y-1.5">
              {currentDrugSafetyAlert.map((al, idx) => (
                <div
                  key={idx}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                    al.level === 'danger'
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : 'border-amber-300 bg-amber-50 text-amber-900'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{al.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Current Prescription Items */}
          {(draftVisit.prescriptions || []).length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              {(draftVisit.prescriptions || []).map((rx, idx) => (
                <div
                  key={rx.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="ml-2 font-black text-teal-700">{idx + 1}.</span>
                    <strong className="text-slate-900" dir="ltr">
                      {rx.drugName}
                    </strong>
                    {rx.genericName && (
                      <span className="mr-1.5 text-[11px] text-slate-400" dir="ltr">
                        ({rx.genericName})
                      </span>
                    )}
                    <span className="mr-2 text-slate-600">
                      — {rx.dosage} • {rx.frequency} • {rx.duration}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePrescription(rx.id)}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* ================================================================
              أيقونة الطباعة الثلاثية في نهاية المديكيشن وقبل التحويل مباشرة
             ================================================================ */}
          <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-2 text-xs font-extrabold text-teal-950">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-600 text-white shadow-xs">
                  <Printer className="h-4 w-4" />
                </span>
                <span>أيقونة الطباعة الثلاثية (اختر وثيقة الطباعة فوراً):</span>
              </h4>

              {onOpenPrescriptionDesigner && (
                <button
                  type="button"
                  onClick={onOpenPrescriptionDesigner}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-50"
                >
                  <Sliders className="h-3 w-3" />
                  <span>تعديل تصميم الوصفة والختم</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => handleOpenPrintMode('prescription_only')}
                className="flex items-center justify-center gap-2 rounded-xl border border-teal-300 bg-white px-4 py-3 text-xs font-bold text-teal-900 shadow-xs transition hover:bg-teal-600 hover:text-white"
              >
                <Pill className="h-4 w-4" />
                <span>1. طباعة الوصفة فقط</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenPrintMode('full_report_without_rx')}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-800 shadow-xs transition hover:bg-slate-800 hover:text-white"
              >
                <FileText className="h-4 w-4" />
                <span>2. طباعة التقرير الطبي فقط</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenPrintMode('full_report_with_rx')}
                className="flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
              >
                <FileCheck2 className="h-4 w-4" />
                <span>3. طباعة التقرير والوصفة معاً</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
            >
              → السابق: اللابس والأشعة
            </button>

            <button
              type="button"
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
            >
              <Send className="h-3.5 w-3.5" />
              <span>التالي: ورقة التحويل الطبي ←</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          STEP 4: التحويل الطبي الذكي (ينسخ تلقائياً كل ما كتبه الطبيب + الختم واللوغو)
         ==================================================================== */}
      {step === 4 && (
        <div className="space-y-4 rounded-2xl border border-indigo-200/80 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  ورقة التحويل الطبي الذكية (Auto-Populated Medical Referral)
                </h3>
                <p className="text-xs text-slate-500">
                  تم نسخ الهيستوري، الفحص، التشخيص، التحاليل، والأدوية تلقائياً مع شعار وختم العيادة
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRefSummaryManuallyEdited(false);
                  setRefCustomSummary(autoCompiledClinicalSummary);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
              >
                إعادة مزامنة الملاحظات
              </button>
              <button
                type="button"
                onClick={() => setIsReferralModalOpen(true)}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
              >
                نافذة التحويل الموسعة
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                الجهة المحوّل إليها (الطبيب / المستشفى)
              </label>
              <input
                type="text"
                value={refToDoctorOrHospital}
                onChange={(e) => setRefToDoctorOrHospital(e.target.value)}
                placeholder="د. ... / مستشفى ... / مركز الأشعة"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="md:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                الاختصاص المطلوب
              </label>
              <input
                type="text"
                value={refTargetSpecialty}
                onChange={(e) => setRefTargetSpecialty(e.target.value)}
                placeholder="الجراحة العامة / القلبية / الرنين..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="md:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                سبب التحويل
              </label>
              <input
                type="text"
                value={refReason}
                onChange={(e) => setRefReason(e.target.value)}
                placeholder="للتقييم التخصصي وإجراء اللازم..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                درجة الاستعجال
              </label>
              <select
                value={refUrgency}
                onChange={(e) => setRefUrgency(e.target.value as 'routine' | 'urgent')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="routine">اعتيادي (Routine)</option>
                <option value="urgent">طارئ / مستعجل (Urgent)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              ملخص الحالة السريرية المنسوخ تلقائياً (قابل للتعديل قبل الطباعة)
            </label>
            <textarea
              rows={6}
              value={refCustomSummary}
              onChange={(e) => {
                setRefSummaryManuallyEdited(true);
                setRefCustomSummary(e.target.value);
              }}
              placeholder="سيظهر هنا تلقائياً كل ما كتبته في الشكوى والقصة والفحص والتشخيص والتحاليل والأدوية..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
            >
              → السابق: المديكيشن
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyReferralText}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {copiedReferral ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>تم نسخ نص التحويل</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>نسخ نص التحويل</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePrintInlineReferral}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
              >
                <Printer className="h-4 w-4" />
                <span>طباعة ورقة التحويل مع الختم والشعار</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <VoiceFullReportModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        specialtyId={clinicSettings.specialtyId}
        patientName={draftVisit.patientName}
        patientAge={draftVisit.patientAge}
        patientGender={draftVisit.patientGender}
        onApplyReport={handleApplyVoiceFullReport}
      />

      <ReferralSheetModal
        isOpen={isReferralModalOpen}
        onClose={() => setIsReferralModalOpen(false)}
        clinicSettings={clinicSettings}
        visit={draftVisit}
        initialReferral={draftVisit.referralLetter}
        onSaveAndPrint={handleSaveReferral}
      />

      <PrescriptionPreviewModal
        isOpen={printModalState.open}
        onClose={() => setPrintModalState({ ...printModalState, open: false })}
        clinicSettings={clinicSettings}
        visit={draftVisit}
        initialMode={printModalState.mode}
        referralData={draftVisit.referralLetter}
      />
    </div>
  );
}
