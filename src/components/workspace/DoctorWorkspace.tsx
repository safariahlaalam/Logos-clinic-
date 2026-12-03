'use client';

import dynamic from 'next/dynamic';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Stethoscope,
  Sparkles,
  Plus,
  Trash2,
  Printer,
  Send,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Calendar,
  Activity,
  Pill,
  FlaskConical,
  Scan,
  Microscope,
  Scissors,
  Baby,
  Bone,
  Check,
  Save,
  User,
  Clock,
  ClipboardCheck,
  Wand2,
  Calculator,
  Syringe,
  TrendingUp,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  PrescriptionItem,
  DiagnosticOrderItem,
  ProcedureEntry,
  AnatomicalPinMark,
  DentalToothRecord,
  PediatricsVisitData,
  PrintDocumentMode,
  UiLanguage,
  VoiceFullReportResult,
  AutocompleteItem,
  VisitPrintLogItem,
  ReferralLetterData,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';
import { SmartAutocompleteInput } from '@/components/ui/SmartAutocompleteInput';

import { ReferralSheetModal } from '@/components/workspace/ReferralSheetModal';
import { VoiceFullReportModal } from '@/components/ai/VoiceFullReportModal';
import { PrescriptionPreviewModal } from '@/components/print/PrescriptionPreviewModal';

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

// ============================================================================
// 1. Deterministic Clinical Safety & Dose Engine (Real-time Guardrails)
// ============================================================================

interface SafetyWarning {
  id: string;
  severity: 'critical' | 'high' | 'moderate';
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
}

const KNOWN_INTERACTIONS: {
  drugA: string[];
  drugB: string[];
  severity: 'critical' | 'high';
  ar: string;
  en: string;
}[] = [
  {
    drugA: ['aspirin', 'warfarin', 'plavix', 'clopidogrel', 'eliquis', 'xarelto'],
    drugB: ['ibuprofen', 'brufen', 'diclofenac', 'cataflam', 'voltaren', 'celebrex', 'naproxen', 'ketoprofen', 'mobic'],
    severity: 'critical',
    ar: 'تداخل خطير: الجمع بين مميعات الدم ومضادات الالتهاب غير الستيرويدية (NSAIDs) يضاعف خطر النزيف الهضمي.',
    en: 'Critical Interaction: Combining anticoagulants/antiplatelets with NSAIDs significantly increases GI bleeding risk.',
  },
  {
    drugA: ['sildenafil', 'viagra', 'tadalafil', 'cialis'],
    drugB: ['nitroglycerin', 'isosorbide', 'monoket', 'angised'],
    severity: 'critical',
    ar: 'ممنوع قطعي (خطر هبوط ضغط حاد ومهدد للحياة): الجمع بين موسعات الشرايين التاجية (Nitrates) ومثبطات PDE5.',
    en: 'Contraindicated (Life-threatening hypotension): Co-administration of Nitrates and PDE5 inhibitors.',
  },
  {
    drugA: ['ciprofloxacin', 'ciproxin', 'levofloxacin', 'tavanic', 'azithromycin', 'zithromax'],
    drugB: ['amiodarone', 'cordarone', 'escitalopram', 'cipralex', 'domperidone', 'motilium'],
    severity: 'high',
    ar: 'تحذير نظم القلب (QT Prolongation): احتمال تطاول فترة QT واضطراب نظم القلب.',
    en: 'Cardiac Rhythm Warning: Potential additive QT interval prolongation risk.',
  },
  {
    drugA: ['metformin', 'glucophage'],
    drugB: ['contrast', 'iohexol'],
    severity: 'high',
    ar: 'تنبيه كلوي: إيقاف Metformin مؤقتاً قبل وبعد الأشعة بالصبغة لتجنب الحماض اللبني.',
    en: 'Renal Precaution: Hold Metformin around iodinated contrast studies to prevent lactic acidosis.',
  },
  {
    drugA: ['spironolactone', 'aldactone'],
    drugB: ['losartan', 'valsartan', 'lisinopril', 'enalapril', 'captopril', 'ramipril', 'entresto'],
    severity: 'high',
    ar: 'تنبيه فرط بوتاسيوم الدم (Hyperkalemia): مراقبة البوتاسيوم ووظائف الكلى عند الجمع بين ACEi/ARB و Spironolactone.',
    en: 'Hyperkalemia Risk: Monitor serum K+ and renal function when combining ACEi/ARB with Spironolactone.',
  },
];

function parseDoseMg(dosageStr: string): number | null {
  if (!dosageStr) return null;
  const normalized = dosageStr.trim().toLowerCase();
  const numMatch = normalized.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return null;
  const val = parseFloat(numMatch[1]);
  if (Number.isNaN(val)) return null;

  if (/\b(?:mcg|µg|ug)\b/.test(normalized)) {
    return val / 1000;
  }
  if (!/\bmg\b/.test(normalized) && /(?:\d|\s)(?:g|gm|غرام)\b/.test(normalized)) {
    return val * 1000;
  }
  return val;
}

function estimateDailyDosesCount(freqStr: string): number {
  const f = (freqStr || '').toLowerCase();
  if (f.includes('4') || f.includes('كل 6') || f.includes('qid')) return 4;
  if (f.includes('3') || f.includes('ثلاث') || f.includes('كل 8') || f.includes('tid')) return 3;
  if (f.includes('2') || f.includes('مرتين') || f.includes('كل 12') || f.includes('bid')) return 2;
  return 1;
}

function runDeterministicSafetyEngine(
  prescriptions: PrescriptionItem[],
  patient?: PatientRecord,
  specialtyCatalog?: {
    drugName: string;
    maxSingleDoseMg?: number;
    maxDailyDoseMg?: number;
    lethalDoseMg?: number;
    pediatricMgPerKg?: number;
  }[],
  patientWeightKg?: number
): SafetyWarning[] {
  const warnings: SafetyWarning[] = [];
  const allergies = (patient?.allergies || []).map((a) => a.toLowerCase().trim());

  for (const rx of prescriptions) {
    const drugLower = rx.drugName.toLowerCase();

    // 1. Allergy check (require >= 3 chars to avoid spurious single-letter hits)
    for (const allergyLower of allergies) {
      if (allergyLower.length < 3) continue;
      if (
        allergyLower.includes(drugLower) ||
        drugLower.includes(allergyLower) ||
        (allergyLower.includes('penicillin') &&
          (drugLower.includes('amoxicillin') ||
            drugLower.includes('augmentin') ||
            drugLower.includes('ampicillin'))) ||
        (allergyLower.includes('nsaid') &&
          (drugLower.includes('ibuprofen') ||
            drugLower.includes('brufen') ||
            drugLower.includes('diclofenac') ||
            drugLower.includes('cataflam')))
      ) {
        warnings.push({
          id: `allergy-${rx.id}-${allergyLower}`,
          severity: 'critical',
          titleAr: `تنبيه تحسس دوائي: ${rx.drugName}`,
          titleEn: `Drug Allergy Alert: ${rx.drugName}`,
          detailAr: `المريض لديه حساسية مسجلة تجاه (${allergyLower}). يُرجى استبدال الدواء فوراً.`,
          detailEn: `Patient has documented allergy to (${allergyLower}). Replace medication immediately.`,
        });
      }
    }

    // 2. Dose & Lethal Ceiling check against catalog
    const catalogMatch = specialtyCatalog?.find((c) =>
      drugLower.includes(c.drugName.toLowerCase().split(' ')[0])
    );
    const singleMg = parseDoseMg(rx.dosage);
    if (catalogMatch && singleMg !== null) {
      const dailyCount = estimateDailyDosesCount(rx.frequency);
      const totalDailyMg = singleMg * dailyCount;

      if (catalogMatch.lethalDoseMg && totalDailyMg >= catalogMatch.lethalDoseMg * 0.75) {
        warnings.push({
          id: `lethal-${rx.id}`,
          severity: 'critical',
          titleAr: `تحذير جرعة سامة / خطرة: ${rx.drugName}`,
          titleEn: `Toxic / Lethal Dose Threshold Alert: ${rx.drugName}`,
          detailAr: `الجرعة اليومية المحسوبة (${totalDailyMg} mg) تقترب أو تتجاوز الحد السمي المسموح.`,
          detailEn: `Calculated daily dose (${totalDailyMg} mg) approaches/exceeds toxic threshold.`,
        });
      } else if (catalogMatch.maxDailyDoseMg && totalDailyMg > catalogMatch.maxDailyDoseMg) {
        warnings.push({
          id: `maxdose-${rx.id}`,
          severity: 'high',
          titleAr: `تجاوز الجرعة اليومية القصوى: ${rx.drugName}`,
          titleEn: `Max Daily Dose Exceeded: ${rx.drugName}`,
          detailAr: `الجرعة اليومية (${totalDailyMg} mg) أعلى من الحد الأقصى (${catalogMatch.maxDailyDoseMg} mg/day).`,
          detailEn: `Daily dose (${totalDailyMg} mg) exceeds max recommended (${catalogMatch.maxDailyDoseMg} mg/day).`,
        });
      }

      if (
        patient &&
        patient.age < 14 &&
        patientWeightKg &&
        catalogMatch.pediatricMgPerKg
      ) {
        const expectedPedDose = Math.round(catalogMatch.pediatricMgPerKg * patientWeightKg);
        if (singleMg > expectedPedDose * 1.4) {
          warnings.push({
            id: `ped-dose-${rx.id}`,
            severity: 'high',
            titleAr: `تنبيه جرعة أطفال حسب الوزن (${patientWeightKg} كغم): ${rx.drugName}`,
            titleEn: `Pediatric Weight-Based Dose Alert (${patientWeightKg} kg): ${rx.drugName}`,
            detailAr: `الجرعة الموصوفة (${singleMg} mg) أعلى من الجرعة القياسية المحسوبة للوزن (~${expectedPedDose} mg).`,
            detailEn: `Prescribed dose (${singleMg} mg) exceeds standard weight-based dose (~${expectedPedDose} mg).`,
          });
        }
      }
    }
  }

  // 3. Drug-to-Drug Interaction Checks
  for (let i = 0; i < prescriptions.length; i++) {
    for (let j = i + 1; j < prescriptions.length; j++) {
      const d1 = prescriptions[i].drugName.toLowerCase();
      const d2 = prescriptions[j].drugName.toLowerCase();
      for (const rule of KNOWN_INTERACTIONS) {
        const match1 =
          rule.drugA.some((k) => d1.includes(k)) &&
          rule.drugB.some((k) => d2.includes(k));
        const match2 =
          rule.drugB.some((k) => d1.includes(k)) &&
          rule.drugA.some((k) => d2.includes(k));
        if (match1 || match2) {
          warnings.push({
            id: `ddi-${prescriptions[i].id}-${prescriptions[j].id}`,
            severity: rule.severity,
            titleAr: `تداخل دوائي: ${prescriptions[i].drugName} + ${prescriptions[j].drugName}`,
            titleEn: `Drug Interaction: ${prescriptions[i].drugName} + ${prescriptions[j].drugName}`,
            detailAr: rule.ar,
            detailEn: rule.en,
          });
        }
      }
    }
  }

  return warnings;
}

// ============================================================================
// 2. DoctorWorkspace Component
// ============================================================================

export interface DoctorWorkspaceProps {
  clinicSettings: ClinicSettings;
  visit: ClinicalVisit;
  patient?: PatientRecord;
  language?: UiLanguage;
  onSaveVisit: (updatedVisit: ClinicalVisit, markCompleted?: boolean) => void;
  onUpdateSettings?: (next: ClinicSettings) => void;
  onOpen3DModal?: () => void;
  onOpenPediatricTools?: () => void;
}

export function DoctorWorkspace({
  clinicSettings,
  visit,
  patient,
  language = 'ar',
  onSaveVisit,
  onUpdateSettings,
  onOpen3DModal,
  onOpenPediatricTools,
}: DoctorWorkspaceProps) {
  const isAr = language === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';

  const specialtyId = visit.specialtyId || clinicSettings.specialtyId;
  const specialtyConfig =
    SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_CONFIG.general_surgery;

  // Clinical Form State
  const [chiefComplaint, setChiefComplaint] = useState(visit.chiefComplaint || '');
  const [historyOfPresentIllness, setHistoryOfPresentIllness] = useState(
    visit.historyOfPresentIllness || ''
  );
  const [examinationFindings, setExaminationFindings] = useState(
    visit.examinationFindings || ''
  );
  const [diagnosis, setDiagnosis] = useState(visit.diagnosis || '');
  const [icdCode, setIcdCode] = useState(visit.icdCode || '');
  const [clinicalAdvice, setClinicalAdvice] = useState(visit.clinicalAdvice || '');
  const [nextFollowUpDate, setNextFollowUpDate] = useState(
    visit.nextFollowUpDate || ''
  );

  // Vitals
  const [bp, setBp] = useState(visit.vitalSigns?.bp || '');
  const [hr, setHr] = useState(visit.vitalSigns?.hr || '');
  const [temp, setTemp] = useState(visit.vitalSigns?.temp || '');
  const [spo2, setSpo2] = useState(visit.vitalSigns?.spo2 || '');
  const [patientWeightKg, setPatientWeightKg] = useState<number | undefined>(() => {
    if (typeof patient?.latestWeightKg === 'number') return patient.latestWeightKg;
    if (typeof visit.pediatricsData?.weightKg === 'number') {
      return visit.pediatricsData.weightKg;
    }
    const parsed = parseFloat(visit.vitalSigns?.weight || '');
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  });

  // Lists: Prescriptions, Diagnostics, Procedures
  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>(
    visit.prescriptions || []
  );
  const [diagnostics, setDiagnostics] = useState<DiagnosticOrderItem[]>(
    visit.diagnostics || []
  );
  const [procedures, setProcedures] = useState<ProcedureEntry[]>(
    visit.procedures || []
  );

  // Dental & 3D Anatomy State
  const [dentalChart, setDentalChart] = useState<DentalToothRecord[]>(
    visit.dentalChart || []
  );
  const [anatomyPins, setAnatomyPins] = useState<AnatomicalPinMark[]>(
    visit.anatomyPins || []
  );

  // Draft inputs for quick addition
  const [newDrugName, setNewDrugName] = useState('');
  const [newDrugDosage, setNewDrugDosage] = useState('');
  const [newDrugFreq, setNewDrugFreq] = useState('مرتين يومياً (كل 12 ساعة)');
  const [newDrugDuration, setNewDrugDuration] = useState('5 أيام');
  const [newDrugInstructions, setNewDrugInstructions] = useState('بعد الطعام');

  const [newLabInput, setNewLabInput] = useState('');
  const [newRadInput, setNewRadInput] = useState('');
  const [newPathInput, setNewPathInput] = useState('');
  const [newProcInput, setNewProcInput] = useState('');

  // Modals State
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [printPreviewMode, setPrintPreviewMode] =
    useState<PrintDocumentMode | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Sync state when active visit changes
  useEffect(() => {
    setChiefComplaint(visit.chiefComplaint || '');
    setHistoryOfPresentIllness(visit.historyOfPresentIllness || '');
    setExaminationFindings(visit.examinationFindings || '');
    setDiagnosis(visit.diagnosis || '');
    setIcdCode(visit.icdCode || '');
    setClinicalAdvice(visit.clinicalAdvice || '');
    setNextFollowUpDate(visit.nextFollowUpDate || '');
    setBp(visit.vitalSigns?.bp || '');
    setHr(visit.vitalSigns?.hr || '');
    setTemp(visit.vitalSigns?.temp || '');
    setSpo2(visit.vitalSigns?.spo2 || '');

    if (typeof patient?.latestWeightKg === 'number') {
      setPatientWeightKg(patient.latestWeightKg);
    } else if (typeof visit.pediatricsData?.weightKg === 'number') {
      setPatientWeightKg(visit.pediatricsData.weightKg);
    } else {
      const parsed = parseFloat(visit.vitalSigns?.weight || '');
      setPatientWeightKg(Number.isFinite(parsed) && parsed > 0 ? parsed : undefined);
    }

    setPrescriptions(visit.prescriptions || []);
    setDiagnostics(visit.diagnostics || []);
    setProcedures(visit.procedures || []);
    setDentalChart(visit.dentalChart || []);
    setAnatomyPins(visit.anatomyPins || []);
  }, [visit.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real-time Safety Engine Warnings
  const safetyWarnings = useMemo(
    () =>
      runDeterministicSafetyEngine(
        prescriptions,
        patient,
        specialtyConfig.commonMedications,
        patientWeightKg
      ),
    [prescriptions, patient, specialtyConfig.commonMedications, patientWeightKg]
  );

  // Build updated visit payload
  const buildUpdatedVisit = useCallback(
    (markCompleted = false): ClinicalVisit => {
      const updatedPediatricsData: PediatricsVisitData | undefined =
        specialtyConfig.enablePediatricsTools || visit.pediatricsData
          ? {
              ...(visit.pediatricsData || {}),
              ...(patientWeightKg !== undefined
                ? { weightKg: patientWeightKg }
                : {}),
            }
          : undefined;

      return {
        ...visit,
        chiefComplaint,
        historyOfPresentIllness,
        examinationFindings,
        diagnosis,
        icdCode,
        clinicalAdvice,
        nextFollowUpDate,
        vitalSigns: {
          ...visit.vitalSigns,
          bp,
          hr,
          temp,
          spo2,
          ...(patientWeightKg !== undefined
            ? { weight: String(patientWeightKg) }
            : {}),
        },
        prescriptions,
        diagnostics,
        procedures,
        dentalChart,
        anatomyPins,
        ...(updatedPediatricsData
          ? { pediatricsData: updatedPediatricsData }
          : {}),
        status: markCompleted ? 'completed' : visit.status,
        updatedAt: new Date().toISOString(),
      };
    },
    [
      visit,
      specialtyConfig.enablePediatricsTools,
      patientWeightKg,
      chiefComplaint,
      historyOfPresentIllness,
      examinationFindings,
      diagnosis,
      icdCode,
      clinicalAdvice,
      nextFollowUpDate,
      bp,
      hr,
      temp,
      spo2,
      prescriptions,
      diagnostics,
      procedures,
      dentalChart,
      anatomyPins,
    ]
  );

  // Silent Auto-Save (Debounced 2s)
  useEffect(() => {
    const timer = setTimeout(() => {
      onSaveVisit(buildUpdatedVisit(false), false);
    }, 2000);
    return () => clearTimeout(timer);
  }, [
    chiefComplaint,
    historyOfPresentIllness,
    examinationFindings,
    diagnosis,
    clinicalAdvice,
    nextFollowUpDate,
    bp,
    hr,
    temp,
    spo2,
    patientWeightKg,
    prescriptions,
    diagnostics,
    procedures,
    dentalChart,
    anatomyPins,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleManualSave = (markCompleted = false) => {
    const updated = buildUpdatedVisit(markCompleted);
    onSaveVisit(updated, markCompleted);
    setSavedToast(
      markCompleted
        ? isAr
          ? 'تم إنهاء المعاينة وحفظ السجل الطبي بنجاح ✓'
          : 'Consultation completed & saved ✓'
        : isAr
        ? 'تم حفظ التعديلات في السجل الطبي ✓'
        : 'Changes saved ✓'
    );
    setTimeout(() => setSavedToast(null), 3000);
  };

  // Add Medication Handler
  const handleAddMedication = (preset?: {
    drugName: string;
    form?: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
  }) => {
    const name = preset ? preset.drugName : newDrugName.trim();
    if (!name) return;

    const item: PrescriptionItem = {
      id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      drugName: name,
      form: preset?.form || 'Tab',
      dosage: preset ? preset.dosage : newDrugDosage.trim() || '1 Tab',
      frequency: preset ? preset.frequency : newDrugFreq.trim() || 'مرتين يومياً',
      duration: preset ? preset.duration : newDrugDuration.trim() || '5 أيام',
      instructions: preset ? preset.instructions : newDrugInstructions.trim(),
    };
    setPrescriptions((prev) => [...prev, item]);
    if (!preset) {
      setNewDrugName('');
      setNewDrugDosage('');
    }
  };

  // Add Diagnostic Order Handler
  const handleAddDiagnostic = (
    type: 'lab' | 'radiology' | 'pathology',
    nameVal: string,
    urgency: 'routine' | 'urgent' = 'routine'
  ) => {
    const clean = nameVal.trim();
    if (!clean) return;
    if (
      diagnostics.some(
        (d) => d.type === type && d.name.toLowerCase() === clean.toLowerCase()
      )
    ) {
      return;
    }
    setDiagnostics((prev) => [
      ...prev,
      {
        id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        name: clean,
        urgency,
      },
    ]);
    if (type === 'lab') setNewLabInput('');
    if (type === 'radiology') setNewRadInput('');
    if (type === 'pathology') setNewPathInput('');
  };

  // Add Procedure Handler
  const handleAddProcedure = (procTemplate?: Omit<ProcedureEntry, 'id'>) => {
    const name = procTemplate ? procTemplate.name : newProcInput.trim();
    if (!name) return;

    const newProc: ProcedureEntry = {
      id: `proc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      category: procTemplate?.category || 'general_procedure',
      deviceOrMaterial: procTemplate?.deviceOrMaterial,
      targetArea: procTemplate?.targetArea,
      parameters: procTemplate?.parameters,
      fee: procTemplate?.fee,
    };
    setProcedures((prev) => [...prev, newProc]);
    if (!procTemplate) setNewProcInput('');
  };

  // Apply AI Voice-to-Full-Report Output
  const handleApplyVoiceReport = (result: VoiceFullReportResult) => {
    if (result.chiefComplaint) setChiefComplaint(result.chiefComplaint);
    if (result.historyOfPresentIllness) {
      setHistoryOfPresentIllness(result.historyOfPresentIllness);
    }
    if (result.physicalExamination) {
      setExaminationFindings(result.physicalExamination);
    }
    if (result.provisionalDiagnosis) setDiagnosis(result.provisionalDiagnosis);
    if (result.treatmentPlanAndAdvice) {
      setClinicalAdvice(result.treatmentPlanAndAdvice);
    }
    if (result.followUpDate) setNextFollowUpDate(result.followUpDate);

    if (result.medications && result.medications.length > 0) {
      const mappedMeds: PrescriptionItem[] = result.medications.map((m, idx) => ({
        ...m,
        id: m.id || `voice-med-${Date.now()}-${idx}`,
      }));
      setPrescriptions((prev) => [...prev, ...mappedMeds]);
    }
    if (result.diagnosticOrders && result.diagnosticOrders.length > 0) {
      const mappedDiags: DiagnosticOrderItem[] = result.diagnosticOrders.map(
        (d, idx) => ({
          ...d,
          id: d.id || `voice-diag-${Date.now()}-${idx}`,
        })
      );
      setDiagnostics((prev) => [...prev, ...mappedDiags]);
    }
    if (result.proceduresPerformed && result.proceduresPerformed.length > 0) {
      const mappedProcs: ProcedureEntry[] = result.proceduresPerformed.map(
        (p, idx) => ({
          ...p,
          id: p.id || `voice-proc-${Date.now()}-${idx}`,
        })
      );
      setProcedures((prev) => [...prev, ...mappedProcs]);
    }
    setShowVoiceModal(false);
    setSavedToast(
      isAr
        ? 'تم تفريغ التقرير الصوتي الذكي في الحقول السريرية بنجاح ✨'
        : 'AI Voice Report populated into clinical fields ✨'
    );
    setTimeout(() => setSavedToast(null), 3500);
  };

  // Copy Referral Summary to Clipboard
  const handleCopyReferralSummary = () => {
    const clinicName = clinicSettings.clinicName || 'عيادة LOGOS الطبية';
    const doctorName = clinicSettings.doctorName || 'الطبيب';
    const text = [
      `تحويل طبي من: ${clinicName} — ${doctorName}`,
      `المريض: ${visit.patientName} | العمر: ${visit.patientAge} | الجنس: ${
        visit.patientGender === 'male' ? 'ذكر' : 'أنثى'
      }`,
      `الشكوى الرئيسية: ${chiefComplaint || '-'}`,
      `موجودات الفحص: ${examinationFindings || '-'}`,
      `التشخيص الأولي: ${diagnosis || '-'}`,
      diagnostics.length > 0
        ? `الفحوصات المطلوبة: ${diagnostics.map((d) => d.name).join('، ')}`
        : '',
      prescriptions.length > 0
        ? `العلاج الموصوف: ${prescriptions
            .map((p) => `${p.drugName} (${p.dosage})`)
            .join('، ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setSavedToast(
      isAr
        ? 'تم نسخ ملخص التحويل الطبي إلى الحافظة ✓'
        : 'Referral summary copied to clipboard ✓'
    );
    setTimeout(() => setSavedToast(null), 3000);
  };

  // Open Print Preview Modal
  const openPrintStudio = (mode: PrintDocumentMode) => {
    const updated = buildUpdatedVisit(false);
    onSaveVisit(updated, false);
    setPrintPreviewMode(mode);
  };

  const handleUpdateVisitPrintHistory = (
    _visitId: string,
    logItem: VisitPrintLogItem,
    referralDraft?: ReferralLetterData
  ) => {
    const current = buildUpdatedVisit(false);
    const updated: ClinicalVisit = {
      ...current,
      printHistory: [...(current.printHistory || []), logItem],
      ...(referralDraft ? { referralLetter: referralDraft } : {}),
      updatedAt: new Date().toISOString(),
    };
    onSaveVisit(updated, false);
  };

  const labItems = diagnostics.filter((d) => d.type === 'lab');
  const radItems = diagnostics.filter((d) => d.type === 'radiology');
  const pathItems = diagnostics.filter((d) => d.type === 'pathology');

  return (
    <div dir={dir} className="space-y-5 pb-20">
      {/* ===================================================================== */}
      {/* 1. Top Patient Clinical Header & Action Ribbon                        */}
      {/* ===================================================================== */}
      <div className="rounded-3xl border border-slate-200/80 bg-[#FFFFFF] p-4 shadow-sm dark:border-slate-800 dark:bg-[#111827] sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          {/* Patient Identity & Critical Allergies */}
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E6F4F1] text-[#0F766E] dark:bg-teal-950/60 dark:text-teal-300">
              <User className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold text-[#1F2933] dark:text-slate-100">
                  {visit.patientName}
                </h1>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-[#667085] dark:bg-slate-800 dark:text-slate-300">
                  #{patient?.fileNumber || visit.queueNumber}
                </span>
                <span className="rounded-lg bg-[#E6F4F1] px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:bg-teal-950/60 dark:text-teal-300">
                  {visit.patientAge}{' '}
                  {patient?.ageUnit === 'months'
                    ? isAr
                      ? 'شهر'
                      : 'mo'
                    : isAr
                    ? 'سنة'
                    : 'yrs'}{' '}
                  •{' '}
                  {visit.patientGender === 'male'
                    ? isAr
                      ? 'ذكر'
                      : 'Male'
                    : isAr
                    ? 'أنثى'
                    : 'Female'}
                </span>
              </div>

              {/* Allergies & Chronic Badges */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {patient?.allergies && patient.allergies.length > 0 ? (
                  patient.allergies.map((allergy) => (
                    <span
                      key={allergy}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FEF3F2] px-2.5 py-0.5 text-[11px] font-bold text-[#B42318] dark:bg-rose-950/60 dark:text-rose-300"
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {isAr ? `تحسس: ${allergy}` : `Allergy: ${allergy}`}
                    </span>
                  ))
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-[11px] font-semibold text-[#067647] dark:bg-emerald-950/50 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {isAr
                      ? 'لا توجد حساسية دوائية مسجلة (NKDA)'
                      : 'No Known Drug Allergies'}
                  </span>
                )}

                {patient?.chronicDiseases?.map((cd) => (
                  <span
                    key={cd}
                    className="rounded-full bg-[#FFFAEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B54708] dark:bg-amber-950/50 dark:text-amber-300"
                  >
                    {cd}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Primary Clinical Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Voice-to-Full-Report AI */}
            <button
              type="button"
              onClick={() => setShowVoiceModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-[#0F766E] to-[#0284C7] px-3.5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95"
            >
              <Wand2 className="h-4 w-4" />
              <span>{isAr ? 'تقرير صوتي ذكي AI' : 'AI Voice Report'}</span>
            </button>

            {/* 3D Interactive Anatomy Button */}
            {specialtyConfig.primary3DModel !== 'none' && onOpen3DModal && (
              <button
                type="button"
                onClick={onOpen3DModal}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#0284C7]/30 bg-[#0284C7]/10 px-3.5 py-2.5 text-xs font-bold text-[#0284C7] transition hover:bg-[#0284C7]/20 dark:text-sky-300"
              >
                <Bone className="h-4 w-4" />
                <span>{isAr ? 'المجسم التشريحي 3D' : '3D Anatomy'}</span>
              </button>
            )}

            {/* Pediatrics Growth & Dose Suite Button */}
            {specialtyConfig.enablePediatricsTools && onOpenPediatricTools && (
              <button
                type="button"
                onClick={onOpenPediatricTools}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F766E]/30 bg-[#E6F4F1] px-3.5 py-2.5 text-xs font-bold text-[#0F766E] transition hover:bg-[#0F766E]/20 dark:bg-teal-950/60 dark:text-teal-300"
              >
                <Baby className="h-4 w-4" />
                <span>
                  {isAr ? 'مخططات النمو وجرعات الأطفال' : 'Pediatrics Suite'}
                </span>
              </button>
            )}

            {/* Referral Sheet */}
            <button
              type="button"
              onClick={() => setShowReferralModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2.5 text-xs font-bold text-[#1F2933] transition hover:bg-slate-200/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Send className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>{isAr ? 'ورقة تحويل' : 'Referral'}</span>
            </button>

            {/* Save & Complete */}
            <button
              type="button"
              onClick={() => handleManualSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#0D655E]"
            >
              <Check className="h-4 w-4" />
              <span>{isAr ? 'إنهاء وحفظ الزيارة' : 'Complete Visit'}</span>
            </button>
          </div>
        </div>

        {/* Toast feedback */}
        {savedToast && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#ECFDF3] px-3.5 py-2 text-xs font-bold text-[#067647] dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedToast}</span>
          </div>
        )}

        {/* Vitals Quick Bar */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3.5 sm:grid-cols-5 dark:border-slate-800">
          <div className="flex items-center gap-2 rounded-xl bg-[#F7F9F8] px-3 py-2 dark:bg-slate-800/70">
            <Activity className="h-4 w-4 text-rose-500" />
            <div className="w-full">
              <span className="block text-[10px] font-semibold text-[#667085]">
                BP (mmHg)
              </span>
              <input
                type="text"
                value={bp}
                onChange={(e) => setBp(e.target.value)}
                placeholder="120/80"
                className="w-full bg-transparent text-xs font-bold text-[#1F2933] outline-none dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#F7F9F8] px-3 py-2 dark:bg-slate-800/70">
            <Clock className="h-4 w-4 text-amber-500" />
            <div className="w-full">
              <span className="block text-[10px] font-semibold text-[#667085]">
                HR (bpm)
              </span>
              <input
                type="text"
                value={hr}
                onChange={(e) => setHr(e.target.value)}
                placeholder="78"
                className="w-full bg-transparent text-xs font-bold text-[#1F2933] outline-none dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#F7F9F8] px-3 py-2 dark:bg-slate-800/70">
            <Activity className="h-4 w-4 text-orange-500" />
            <div className="w-full">
              <span className="block text-[10px] font-semibold text-[#667085]">
                Temp (°C)
              </span>
              <input
                type="text"
                value={temp}
                onChange={(e) => setTemp(e.target.value)}
                placeholder="37.0"
                className="w-full bg-transparent text-xs font-bold text-[#1F2933] outline-none dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#F7F9F8] px-3 py-2 dark:bg-slate-800/70">
            <Activity className="h-4 w-4 text-sky-500" />
            <div className="w-full">
              <span className="block text-[10px] font-semibold text-[#667085]">
                SpO₂ (%)
              </span>
              <input
                type="text"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                placeholder="98%"
                className="w-full bg-transparent text-xs font-bold text-[#1F2933] outline-none dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#F7F9F8] px-3 py-2 dark:bg-slate-800/70">
            <Calculator className="h-4 w-4 text-[#0F766E]" />
            <div className="w-full">
              <span className="block text-[10px] font-semibold text-[#667085]">
                {isAr ? 'الوزن (kg)' : 'Weight (kg)'}
              </span>
              <input
                type="number"
                step="0.1"
                value={patientWeightKg ?? ''}
                onChange={(e) =>
                  setPatientWeightKg(
                    e.target.value ? Number(e.target.value) : undefined
                  )
                }
                placeholder="70"
                className="w-full bg-transparent text-xs font-bold text-[#1F2933] outline-none dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. Real-time LOGOS Clinical Safety Engine Banner                      */}
      {/* ===================================================================== */}
      {safetyWarnings.length > 0 && (
        <div className="space-y-2 rounded-3xl border border-[#B42318]/30 bg-[#FEF3F2] p-4 shadow-sm dark:border-rose-800/60 dark:bg-rose-950/40">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#B42318] dark:text-rose-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              {isAr
                ? `تنبيهات محرك السلامة الدوائية (${safetyWarnings.length})`
                : `LOGOS Clinical Safety Alerts (${safetyWarnings.length})`}
            </span>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {safetyWarnings.map((w) => (
              <div
                key={w.id}
                className="rounded-2xl border border-[#B42318]/20 bg-white/90 p-3 text-xs dark:border-rose-800/50 dark:bg-slate-900/80"
              >
                <p className="font-extrabold text-[#B42318] dark:text-rose-300">
                  {isAr ? w.titleAr : w.titleEn}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#1F2933] dark:text-slate-300">
                  {isAr ? w.detailAr : w.detailEn}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. Main Two-Column Clinical Consultation Grid                         */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* LEFT/PRIMARY COLUMN (7 cols): Clinical Notes, Diagnosis & Procedures */}
        <div className="space-y-5 xl:col-span-7">
          {/* Card A: Chief Complaint, HPI, Examination & Diagnosis */}
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-[#0F766E]" />
                <h2 className="text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
                  {isAr
                    ? 'التقييم السريري والفحص والتشخيص'
                    : 'Clinical Assessment, Examination & Diagnosis'}
                </h2>
              </div>
              <span className="rounded-lg bg-[#E6F4F1] px-2.5 py-1 text-[11px] font-bold text-[#0F766E] dark:bg-teal-950/60 dark:text-teal-300">
                {isAr ? specialtyConfig.nameAr : specialtyConfig.nameEn}
              </span>
            </div>

            {/* Chief Complaint */}
            <SmartAutocompleteInput
              id="field-chief-complaint"
              label={
                isAr
                  ? 'الشكوى الرئيسية (Chief Complaint)'
                  : 'Chief Complaint'
              }
              field="chiefComplaint"
              specialtyId={specialtyId}
              value={chiefComplaint}
              onChange={setChiefComplaint}
              placeholder={
                isAr
                  ? 'اكتب أو اختر الشكوى الرئيسية للمريض...'
                  : 'Enter or select chief complaint...'
              }
              language={language}
              dir={dir}
            />

            {/* History of Present Illness */}
            <SmartAutocompleteInput
              id="field-hpi"
              label={
                isAr
                  ? 'القصة المرضية المفصلة (History of Present Illness)'
                  : 'History of Present Illness (HPI)'
              }
              field="historyOfPresentIllness"
              specialtyId={specialtyId}
              value={historyOfPresentIllness}
              onChange={setHistoryOfPresentIllness}
              placeholder={
                isAr
                  ? 'تفاصيل بداية الأعراض ومدتها وشدتها...'
                  : 'Onset, duration, course, aggravating/relieving factors...'
              }
              multiline
              rows={2}
              language={language}
              dir={dir}
            />

            {/* Physical Examination */}
            <SmartAutocompleteInput
              id="field-exam"
              label={
                isAr
                  ? 'موجودات الفحص السريري (Physical Examination)'
                  : 'Physical Examination Findings'
              }
              field="examinationFindings"
              specialtyId={specialtyId}
              value={examinationFindings}
              onChange={setExaminationFindings}
              placeholder={
                isAr
                  ? 'نتائج الفحص السريري والعلامات الموضعية...'
                  : 'Systemic and localized physical examination findings...'
              }
              multiline
              rows={2}
              language={language}
              dir={dir}
            />

            {/* Diagnosis & ICD-10 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-3">
                <SmartAutocompleteInput
                  id="field-diagnosis"
                  label={
                    isAr
                      ? 'التشخيص الأولي / النهائي (Diagnosis)'
                      : 'Provisional / Final Diagnosis'
                  }
                  field="diagnosis"
                  specialtyId={specialtyId}
                  value={diagnosis}
                  onChange={setDiagnosis}
                  onSelectItem={(item: AutocompleteItem) => {
                    if (item.icdCode) setIcdCode(item.icdCode);
                  }}
                  placeholder={
                    isAr
                      ? 'ابحث عن التشخيص أو اختر من القائمة...'
                      : 'Search diagnosis or select from templates...'
                  }
                  language={language}
                  dir={dir}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#667085] dark:text-slate-300">
                  ICD-10
                </label>
                <input
                  type="text"
                  value={icdCode}
                  onChange={(e) => setIcdCode(e.target.value)}
                  placeholder="e.g. K04.0"
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2.5 font-mono text-xs font-bold text-[#1F2933] outline-none focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Card B: Interactive 3D Dental Jaw Chart (Automatically shown for Dentistry) */}
          {specialtyId === 'dentistry' && (
            <div className="rounded-3xl border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
              <DentalJaw3D
                records={dentalChart}
                onChangeRecords={setDentalChart}
                language={language}
              />
            </div>
          )}

          {/* Card C: Specialty Procedures, Lasers & Aesthetic Injections */}
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {specialtyConfig.enableLaserAndInjections ? (
                  <Syringe className="h-4 w-4 text-[#0284C7]" />
                ) : (
                  <Scissors className="h-4 w-4 text-[#0F766E]" />
                )}
                <h2 className="text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
                  {specialtyConfig.enableLaserAndInjections
                    ? isAr
                      ? 'الإجراءات، أجهزة الليزر، والحقن التجميلية/العلاجية'
                      : 'Procedures, Laser Devices & Injections'
                    : isAr
                    ? 'الإجراءات الطبية والتداخلات المنفذة'
                    : 'Clinical Procedures & Interventions'}
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#667085]">
                {procedures.length}{' '}
                {isAr ? 'إجراء مسجل' : 'recorded'}
              </span>
            </div>

            {/* One-Click Specialty Procedure Chips */}
            {specialtyConfig.proceduresTemplates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {specialtyConfig.proceduresTemplates.slice(0, 8).map((tpl, i) => (
                  <button
                    key={`${tpl.name}-${i}`}
                    type="button"
                    onClick={() => handleAddProcedure(tpl)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-[#F7F9F8] px-2.5 py-1.5 text-[11px] font-bold text-[#1F2933] transition hover:border-[#0F766E] hover:bg-[#E6F4F1] hover:text-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Plus className="h-3 w-3 text-[#0F766E]" />
                    <span>{tpl.name}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Custom Procedure Autocomplete Input */}
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <SmartAutocompleteInput
                  id="field-procedures"
                  field="procedures"
                  specialtyId={specialtyId}
                  value={newProcInput}
                  onChange={setNewProcInput}
                  onSelectItem={(item) => {
                    handleAddProcedure({
                      name: item.value,
                      category: 'general_procedure',
                      deviceOrMaterial: item.defaultDoseOrDetail,
                    });
                  }}
                  placeholder={
                    isAr
                      ? 'أضف إجراءً أو جهاز ليزر أو جلسة...'
                      : 'Add procedure, laser device, or session...'
                  }
                  language={language}
                  dir={dir}
                />
              </div>
              <button
                type="button"
                onClick={() => handleAddProcedure()}
                className="inline-flex h-[42px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white transition hover:bg-[#0D655E]"
              >
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إضافة' : 'Add'}</span>
              </button>
            </div>

            {/* Recorded Procedures List */}
            {procedures.length > 0 && (
              <div className="space-y-2">
                {procedures.map((proc) => (
                  <div
                    key={proc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-[#F7F9F8] px-3.5 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/70"
                  >
                    <div>
                      <p className="font-extrabold text-[#1F2933] dark:text-slate-100">
                        {proc.name}
                      </p>
                      {(proc.deviceOrMaterial || proc.parameters) && (
                        <p className="mt-0.5 text-[11px] text-[#667085] dark:text-slate-400">
                          {[proc.deviceOrMaterial, proc.parameters]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {typeof proc.fee === 'number' && proc.fee > 0 && (
                        <span className="rounded-lg bg-[#E6F4F1] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0F766E] dark:bg-teal-950/60 dark:text-teal-300">
                          {proc.fee.toLocaleString()} {clinicSettings.currency}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setProcedures((prev) =>
                            prev.filter((p) => p.id !== proc.id)
                          )
                        }
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        title={isAr ? 'حذف' : 'Remove'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card D: Diagnostic Orders (Labs, Radiology & Histopathology) */}
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[#0284C7]" />
                <h2 className="text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
                  {isAr
                    ? 'طلبات التحاليل المختبرية، الأشعة، والفحص النسيجي'
                    : 'Laboratory, Radiology & Histopathology Orders'}
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#667085]">
                {diagnostics.length} {isAr ? 'فحص' : 'orders'}
              </span>
            </div>

            {/* Quick Specialty Diagnostics Chips */}
            {specialtyConfig.commonDiagnostics.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {specialtyConfig.commonDiagnostics.map((d, idx) => (
                  <button
                    key={`${d.name}-${idx}`}
                    type="button"
                    onClick={() =>
                      handleAddDiagnostic(d.type, d.name, d.urgency || 'routine')
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-[#F7F9F8] px-2.5 py-1 text-[11px] font-semibold text-[#1F2933] transition hover:border-[#0284C7] hover:bg-sky-50 hover:text-[#0284C7] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Plus className="h-3 w-3 text-[#0284C7]" />
                    <span>{d.name}</span>
                  </button>
                ))}
              </div>
            )}

            {/* 3 Dedicated Diagnostic Order Inputs */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {/* Labs */}
              <div className="space-y-2 rounded-2xl border border-slate-200/70 bg-[#F7F9F8]/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F766E]">
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>{isAr ? 'التحاليل (Labs)' : 'Laboratory'}</span>
                </div>
                <div className="flex gap-1.5">
                  <div className="flex-1">
                    <SmartAutocompleteInput
                      id="diag-lab-input"
                      field="labs"
                      specialtyId={specialtyId}
                      value={newLabInput}
                      onChange={setNewLabInput}
                      onSelectItem={(item) => handleAddDiagnostic('lab', item.value)}
                      placeholder={isAr ? 'تحليل...' : 'Lab test...'}
                      language={language}
                      dir={dir}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddDiagnostic('lab', newLabInput)}
                    className="flex h-[42px] w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {labItems.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-[#1F2933] shadow-sm dark:bg-slate-800 dark:text-slate-200"
                    >
                      <span>{item.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDiagnostics((prev) =>
                            prev.filter((x) => x.id !== item.id)
                          )
                        }
                        className="text-slate-400 hover:text-rose-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Radiology */}
              <div className="space-y-2 rounded-2xl border border-slate-200/70 bg-[#F7F9F8]/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]">
                  <Scan className="h-3.5 w-3.5" />
                  <span>{isAr ? 'الأشعة والسونار' : 'Radiology'}</span>
                </div>
                <div className="flex gap-1.5">
                  <div className="flex-1">
                    <SmartAutocompleteInput
                      id="diag-rad-input"
                      field="radiology"
                      specialtyId={specialtyId}
                      value={newRadInput}
                      onChange={setNewRadInput}
                      onSelectItem={(item) =>
                        handleAddDiagnostic('radiology', item.value)
                      }
                      placeholder={isAr ? 'أشعة / سونار / MRI...' : 'Imaging...'}
                      language={language}
                      dir={dir}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddDiagnostic('radiology', newRadInput)}
                    className="flex h-[42px] w-9 shrink-0 items-center justify-center rounded-xl bg-[#0284C7] text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {radItems.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-[#1F2933] shadow-sm dark:bg-slate-800 dark:text-slate-200"
                    >
                      <span>{item.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDiagnostics((prev) =>
                            prev.filter((x) => x.id !== item.id)
                          )
                        }
                        className="text-slate-400 hover:text-rose-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Pathology */}
              <div className="space-y-2 rounded-2xl border border-slate-200/70 bg-[#F7F9F8]/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-purple-700 dark:text-purple-300">
                  <Microscope className="h-3.5 w-3.5" />
                  <span>{isAr ? 'الفحص النسيجي / الخزعة' : 'Pathology'}</span>
                </div>
                <div className="flex gap-1.5">
                  <div className="flex-1">
                    <SmartAutocompleteInput
                      id="diag-path-input"
                      field="pathology"
                      specialtyId={specialtyId}
                      value={newPathInput}
                      onChange={setNewPathInput}
                      onSelectItem={(item) =>
                        handleAddDiagnostic('pathology', item.value)
                      }
                      placeholder={isAr ? 'خزعة / زرع...' : 'Biopsy / Path...'}
                      language={language}
                      dir={dir}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddDiagnostic('pathology', newPathInput)}
                    className="flex h-[42px] w-9 shrink-0 items-center justify-center rounded-xl bg-purple-700 text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pathItems.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-[#1F2933] shadow-sm dark:bg-slate-800 dark:text-slate-200"
                    >
                      <span>{item.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDiagnostics((prev) =>
                            prev.filter((x) => x.id !== item.id)
                          )
                        }
                        className="text-slate-400 hover:text-rose-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/* RIGHT/SECONDARY COLUMN (5 cols): Smart Prescription & Print Studio  */}
        {/* =================================================================== */}
        <div className="space-y-5 xl:col-span-5">
          {/* Card E: Prescription Builder */}
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-[#FFFFFF] p-5 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6F4F1] font-serif text-base font-black text-[#0F766E] dark:bg-teal-950/60 dark:text-teal-300">
                  Rx
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
                    {isAr
                      ? 'الوصفة الطبية الذكية (Smart Rx)'
                      : 'Smart Medical Prescription'}
                  </h2>
                  <p className="text-[11px] text-[#667085]">
                    {isAr
                      ? 'فحص تلقائي للتداخلات والجرعات والحساسية'
                      : 'Real-time interaction, allergy & dose guardrails'}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#E6F4F1] px-2.5 py-0.5 text-xs font-extrabold text-[#0F766E] dark:bg-teal-950/60 dark:text-teal-300">
                {prescriptions.length}
              </span>
            </div>

            {/* One-Click Common Specialty Medications */}
            {specialtyConfig.commonMedications.length > 0 && (
              <div>
                <span className="mb-1.5 block text-[11px] font-bold text-[#667085]">
                  {isAr
                    ? 'إضافة سريعة لأدوية الاختصاص الشائعة:'
                    : 'Quick-Add Common Specialty Medications:'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {specialtyConfig.commonMedications.map((med, idx) => (
                    <button
                      key={`${med.drugName}-${idx}`}
                      type="button"
                      onClick={() => handleAddMedication(med)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#0F766E]/25 bg-[#E6F4F1]/60 px-2.5 py-1 text-[11px] font-bold text-[#0F766E] transition hover:bg-[#0F766E] hover:text-white dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-300"
                    >
                      <Pill className="h-3 w-3" />
                      <span>{med.drugName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Add Custom Medication Form */}
            <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-[#F7F9F8] p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
              <SmartAutocompleteInput
                id="rx-drug-name"
                field="medications"
                specialtyId={specialtyId}
                value={newDrugName}
                onChange={setNewDrugName}
                onSelectItem={(item) => {
                  setNewDrugName(item.value);
                  if (item.defaultDoseOrDetail) {
                    setNewDrugDosage(item.defaultDoseOrDetail);
                  }
                }}
                placeholder={
                  isAr
                    ? 'اكتب اسم الدواء التجاري أو العلمي...'
                    : 'Search brand or generic drug name...'
                }
                language={language}
                dir="ltr"
              />

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={newDrugDosage}
                  onChange={(e) => setNewDrugDosage(e.target.value)}
                  placeholder={isAr ? 'الجرعة (500 mg)' : 'Dose (500 mg)'}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-[#1F2933] outline-none focus:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newDrugFreq}
                  onChange={(e) => setNewDrugFreq(e.target.value)}
                  placeholder={isAr ? 'التكرار (مرتين يومياً)' : 'Frequency'}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-[#1F2933] outline-none focus:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newDrugDuration}
                  onChange={(e) => setNewDrugDuration(e.target.value)}
                  placeholder={isAr ? 'المدة (5 أيام)' : 'Duration'}
                  className="col-span-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-[#1F2933] outline-none focus:border-[#0F766E] sm:col-span-1 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDrugInstructions}
                  onChange={(e) => setNewDrugInstructions(e.target.value)}
                  placeholder={
                    isAr
                      ? 'تعليمات الاستخدام (بعد الطعام، صباحاً...)'
                      : 'Instructions (After meals...)'
                  }
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#1F2933] outline-none focus:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => handleAddMedication()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#0D655E]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{isAr ? 'إضافة للوصفة' : 'Add Rx'}</span>
                </button>
              </div>
            </div>

            {/* Active Prescription Items List */}
            {prescriptions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-[#667085] dark:border-slate-800">
                {isAr
                  ? 'لم يتم إضافة أي دواء للوصفة بعد. اختر من الأدوية أعلاه أو اكتب اسم الدواء.'
                  : 'No medications added yet. Select a quick template or type a drug name above.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {prescriptions.map((rx, idx) => (
                  <div
                    key={rx.id}
                    className="group relative rounded-2xl border border-slate-200/90 bg-[#F7F9F8]/60 p-3.5 transition hover:border-[#0F766E]/40 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-[11px] font-extrabold text-white">
                          {idx + 1}
                        </span>
                        <div>
                          <p
                            dir="ltr"
                            className="text-left text-xs font-extrabold text-[#1F2933] dark:text-slate-100"
                          >
                            {rx.drugName}{' '}
                            {rx.dosage && (
                              <span className="font-bold text-[#0F766E] dark:text-teal-400">
                                ({rx.dosage})
                              </span>
                            )}
                          </p>
                          <p className="mt-1 text-[11px] font-semibold text-[#667085] dark:text-slate-300">
                            {rx.frequency} • {rx.duration}
                            {rx.instructions ? ` — ${rx.instructions}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPrescriptions((prev) =>
                            prev.filter((item) => item.id !== rx.id)
                          )
                        }
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                        title={isAr ? 'حذف الدواء' : 'Remove medication'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Clinical Advice & Next Follow-Up */}
            <div className="space-y-3 border-t border-slate-100 pt-3.5 dark:border-slate-800">
              <SmartAutocompleteInput
                id="field-clinical-advice"
                label={
                  isAr
                    ? 'الإرشادات الطبية والتعليمات للمريض'
                    : 'Clinical Advice & Patient Instructions'
                }
                field="clinicalAdvice"
                specialtyId={specialtyId}
                value={clinicalAdvice}
                onChange={setClinicalAdvice}
                placeholder={
                  isAr
                    ? 'تعليمات الحمية، الراحة، وعلامات المراجعة الطارئة...'
                    : 'Lifestyle advice, precautions, and return warnings...'
                }
                multiline
                rows={2}
                language={language}
                dir={dir}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#0F766E]" />
                  <label className="text-xs font-bold text-[#667085]">
                    {isAr ? 'موعد المراجعة القادم:' : 'Next Follow-up:'}
                  </label>
                </div>
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-1.5 text-xs font-bold text-[#1F2933] outline-none focus:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Card F: Unified Print & Export Studio (3 Clear Modes + Referral Copy) */}
          <div className="space-y-3 rounded-3xl border border-[#0F766E]/25 bg-gradient-to-br from-[#E6F4F1]/70 to-white p-5 shadow-sm dark:border-teal-900/60 dark:from-teal-950/30 dark:to-[#111827]">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-[#0F766E]" />
              <h3 className="text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
                {isAr
                  ? 'خيارات الطباعة الفورية والمعاينة'
                  : 'Instant Print & Export Options'}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {/* Mode 1: Prescription Only */}
              <button
                type="button"
                onClick={() => openPrintStudio('prescription_only')}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#0F766E]/30 bg-white p-3 text-center shadow-sm transition hover:border-[#0F766E] hover:bg-[#0F766E] hover:text-white dark:border-teal-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <Pill className="h-5 w-5 text-[#0F766E] group-hover:text-white" />
                <span className="text-xs font-extrabold">
                  {isAr ? 'طباعة الوصفة فقط' : 'Print Rx Only'}
                </span>
                <span className="text-[10px] opacity-75">A5 / A4 Rx</span>
              </button>

              {/* Mode 2: Full Report WITHOUT Rx */}
              <button
                type="button"
                onClick={() => openPrintStudio('full_report_without_rx')}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm transition hover:border-[#0284C7] hover:bg-[#0284C7] hover:text-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <ClipboardCheck className="h-5 w-5 text-[#0284C7]" />
                <span className="text-xs font-extrabold">
                  {isAr ? 'ورقة المعاينة والتقرير' : 'Report Without Rx'}
                </span>
                <span className="text-[10px] opacity-75">
                  {isAr ? 'تقرير طبي بدون وصفة' : 'Clinical Report Only'}
                </span>
              </button>

              {/* Mode 3: Full Report WITH Rx */}
              <button
                type="button"
                onClick={() => openPrintStudio('full_report_with_rx')}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm transition hover:border-[#0F766E] hover:bg-[#0F766E] hover:text-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <Sparkles className="h-5 w-5 text-amber-500" />
                <span className="text-xs font-extrabold">
                  {isAr ? 'التقرير + الوصفة معاً' : 'Full Report + Rx'}
                </span>
                <span className="text-[10px] opacity-75">
                  {isAr ? 'تقرير شامل مع العلاج' : 'Combined A4 Sheet'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyReferralSummary}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-[#1F2933] transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <TrendingUp className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>
                  {isAr
                    ? 'نسخ ملخص التحويل (واتساب / نصي)'
                    : 'Copy Referral Text'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleManualSave(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-[11px] font-bold text-white transition hover:bg-slate-800 dark:bg-slate-700"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isAr ? 'حفظ مسودة' : 'Save Draft'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4. Modals: AI Voice Report, Referral Sheet & Print Preview Studio     */}
      {/* ===================================================================== */}
      {showVoiceModal && (
        <VoiceFullReportModal
          isOpen={showVoiceModal}
          onClose={() => setShowVoiceModal(false)}
          specialtyId={specialtyId}
          language={language}
          onApplyReport={handleApplyVoiceReport}
        />
      )}

      {showReferralModal && (
        <ReferralSheetModal
          isOpen={showReferralModal}
          onClose={() => setShowReferralModal(false)}
          visit={buildUpdatedVisit(false)}
          patient={patient}
          clinicSettings={clinicSettings}
          language={language}
        />
      )}

      {printPreviewMode !== null && (
        <PrescriptionPreviewModal
          isOpen={true}
          onClose={() => setPrintPreviewMode(null)}
          visit={buildUpdatedVisit(false)}
          patient={patient}
          clinicSettings={clinicSettings}
          initialMode={printPreviewMode}
          language={language}
          onUpdateSettings={onUpdateSettings}
          onUpdateVisitPrintHistory={handleUpdateVisitPrintHistory}
        />
      )}
    </div>
  );
}

export default DoctorWorkspace;
