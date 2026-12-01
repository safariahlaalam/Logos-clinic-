'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  FileText,
  FlaskConical,
  ImagePlus,
  Layers,
  Microscope,
  Pill,
  Plus,
  Printer,
  Radio,
  Send,
  Slash,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import {
  SpecialtyBlueprint,
  getSpecialtyMedPresets,
  getSpecialtyQuickChips,
  getSpecialtySlashTemplates,
} from '@/config/specialties';
import {
  BeforeAfterPhotoPair,
  ClinicBookingSettings,
  DentalToothRecord,
  MedicationItem,
  NextSessionPlan,
  QueueItem,
  StructuredExamRow,
  StructuredPrescription,
  SurgicalSiteMark,
  TreatmentSessionTracker,
} from '@/types/logos';
import { EmrPatientProfile, EmrVisitRecord } from '@/lib/emr-db';
import PatientContextDrawer, {
  ActivePatientDetails,
} from '@/components/patient/PatientContextDrawer';
import SpecialtyClinicalPanel, {
  ClinicalVitalsInput,
} from '@/components/specialty/SpecialtyClinicalPanel';
import PrescriptionPreviewModal from '@/components/PrescriptionPreviewModal';
import MedicalAiChatbot from '@/components/ai/MedicalAiChatbot';
import ClinicalCalculatorCard from '@/components/ClinicalCalculatorCard';
import {
  CommandRailItem,
  LogosBrandMark,
  MinimalCommandRail,
} from '@/components/ui/LogosVisualIdentity';

interface DoctorWorkspaceProps {
  specialty: SpecialtyBlueprint;
  clinicSettings: ClinicBookingSettings;
  activeQueueItem: QueueItem | null;
  emrProfile?: EmrPatientProfile | null;
  pastVisits: EmrVisitRecord[];
  onSaveVisit: (
    prescription: StructuredPrescription,
    patientDetails: ActivePatientDetails,
    options?: { sendToLabs?: boolean; completeQueue?: boolean }
  ) => void;
  onClearActivePatient?: () => void;
  onAiUsageIncrement?: () => void;
}

type ClinicalStep = 1 | 2 | 3;
type OrderTabCategory = 'lab' | 'radiology' | 'histopathology';
type UtilityDrawerMode = 'none' | 'gallery' | 'calculators' | 'templates' | 'a4_report';
type A4ReportTemplateType =
  | 'medical_report'
  | 'diagnostics_request'
  | 'pre_op_sheet'
  | 'post_op_discharge';

type ExtendedSpecialtyWithOrders = SpecialtyBlueprint & {
  quickRadiology?: string[];
  quickHistopathology?: string[];
};

const EMPTY_VITALS: ClinicalVitalsInput = {
  bp: '',
  hr: '',
  temp: '',
  spo2: '',
  weight: '',
  rbs: '',
};

const EMPTY_NEXT_SESSION: NextSessionPlan = {
  procedureSummary: '',
  needsMedication: false,
  medicationNotes: '',
};

const DEFAULT_RADIOLOGY_CHIPS = [
  'Targeted Ultrasound',
  'Chest X-Ray (PA)',
  'Abdominal & Pelvic US',
  'CT Scan with Contrast',
  'MRI Targeted Region',
  'Venous Doppler US',
];

const DEFAULT_HISTOPATHOLOGY_CHIPS = [
  'Excisional Biopsy — Histopathology (H&E)',
  'Incisional Tissue Biopsy',
  'FNAC (Fine Needle Aspiration Cytology)',
  'Pap Smear / Liquid-Based Cytology',
  'Immunohistochemistry (IHC Panel)',
];

export default function DoctorWorkspace({
  specialty,
  clinicSettings,
  activeQueueItem,
  emrProfile,
  pastVisits,
  onSaveVisit,
  onClearActivePatient,
  onAiUsageIncrement,
}: DoctorWorkspaceProps) {
  const accentHex =
    clinicSettings.customAccentHex || specialty.accentHex || '#0F766E';
  const extSpecialty = specialty as ExtendedSpecialtyWithOrders;

  const [currentStep, setCurrentStep] = useState<ClinicalStep>(1);
  const [utilityDrawer, setUtilityDrawer] = useState<UtilityDrawerMode>('none');
  const [a4ReportType, setA4ReportType] =
    useState<A4ReportTemplateType>('medical_report');

  const ordersSectionRef = useRef<HTMLDivElement | null>(null);

  // 1. بيانات المريض
  const [patient, setPatient] = useState<ActivePatientDetails>({
    fullName: '',
    phone: '',
    age: '',
    sex: 'male',
    weightKg: '',
    heightCm: '',
    bloodType: '',
    allergies: '',
    chronicConditions: '',
  });

  // 2. الشكوى الرئيسية والتشخيص والملاحظات
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [showSlashMenu, setShowSlashMenu] = useState(false);

  // 3. بيانات الفحص التخصصي (المجسم 3D + جدول الفحص + الجراحة)
  const [vitals, setVitals] = useState<ClinicalVitalsInput>(EMPTY_VITALS);
  const [dentalRecords, setDentalRecords] = useState<DentalToothRecord[]>([]);
  const [surgicalMarks, setSurgicalMarks] = useState<SurgicalSiteMark[]>([]);
  const [examTableRows, setExamTableRows] = useState<StructuredExamRow[]>([]);
  const [specialtyNotes, setSpecialtyNotes] = useState<Record<string, string>>(
    {}
  );
  const [nextSession, setNextSession] =
    useState<NextSessionPlan>(EMPTY_NEXT_SESSION);

  // 4. الأدوية والاستقصاءات (تحاليل + أشعة + هيستوباثولوجي)
  const [medications, setMedications] = useState<MedicationItem[]>([]);
  const [medNameInput, setMedNameInput] = useState('');
  const [medDosageInput, setMedDosageInput] = useState('');
  const [medFreqInput, setMedFreqInput] = useState('مرتين يومياً بعد الأكل');
  const [medDurationInput, setMedDurationInput] = useState('5 أيام');

  const [activeOrderTab, setActiveOrderTab] = useState<OrderTabCategory>('lab');
  const [requestedLabs, setRequestedLabs] = useState<string[]>([]);
  const [requestedRadiology, setRequestedRadiology] = useState<string[]>([]);
  const [requestedHistopathology, setRequestedHistopathology] = useState<
    string[]
  >([]);
  const [customOrderInput, setCustomOrderInput] = useState('');
  const [followUpDays, setFollowUpDays] = useState<number>(
    specialty.defaultFollowUpDays || 7
  );

  // 5. معرض صور (قبل وبعد) ومتتبع الجلسات العلاجية
  const [beforeAfterPhotos, setBeforeAfterPhotos] = useState<
    BeforeAfterPhotoPair[]
  >([]);
  const [photoTitleInput, setPhotoTitleInput] = useState('');
  const [photoNotesInput, setPhotoNotesInput] = useState('');
  const [draftBeforeImg, setDraftBeforeImg] = useState<string>('');
  const [draftAfterImg, setDraftAfterImg] = useState<string>('');

  const [sessionTracker, setSessionTracker] = useState<TreatmentSessionTracker>(
    {
      courseName: '',
      totalSessions: 4,
      completedSessions: 1,
      nextSessionDate: '',
      sessionNotes: '',
    }
  );

  // 6. نافذة معاينة الوصفة وإشعار الحفظ
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const quickChips = useMemo(
    () => getSpecialtyQuickChips(specialty),
    [specialty]
  );
  const slashTemplates = useMemo(
    () => getSpecialtySlashTemplates(specialty),
    [specialty]
  );
  const medPresets = useMemo(
    () => getSpecialtyMedPresets(specialty),
    [specialty]
  );

  const radiologyPresets = useMemo(
    () =>
      Array.isArray(extSpecialty.quickRadiology) &&
      extSpecialty.quickRadiology.length > 0
        ? extSpecialty.quickRadiology
        : DEFAULT_RADIOLOGY_CHIPS,
    [extSpecialty]
  );

  const histopathologyPresets = useMemo(
    () =>
      Array.isArray(extSpecialty.quickHistopathology) &&
      extSpecialty.quickHistopathology.length > 0
        ? extSpecialty.quickHistopathology
        : DEFAULT_HISTOPATHOLOGY_CHIPS,
    [extSpecialty]
  );

  const totalOrdersCount =
    requestedLabs.length +
    requestedRadiology.length +
    requestedHistopathology.length;

  useEffect(() => {
    setFollowUpDays(specialty.defaultFollowUpDays || 7);
  }, [specialty]);

  // تعبئة بيانات المريض تلقائياً عند استدعائه من الاستقبال
  useEffect(() => {
    if (!activeQueueItem) return;

    setPatient({
      fullName: activeQueueItem.patientName || '',
      phone: activeQueueItem.patientPhone || '',
      age: activeQueueItem.age || emrProfile?.age || '',
      sex: activeQueueItem.gender || emrProfile?.sex || 'male',
      weightKg: emrProfile?.weightKg ? String(emrProfile.weightKg) : '',
      heightCm: emrProfile?.heightCm ? String(emrProfile.heightCm) : '',
      bloodType: emrProfile?.bloodType || '',
      allergies: emrProfile?.allergies || '',
      chronicConditions: emrProfile?.chronicConditions || '',
    });

    if (activeQueueItem.initialPrescription) {
      const prevRx = activeQueueItem.initialPrescription;
      setChiefComplaint(prevRx.chiefComplaint || '');
      setDiagnosis(prevRx.diagnosis || '');
      setClinicalNotes(prevRx.clinicalNotes || '');
      setMedications(prevRx.medications || []);
      setRequestedLabs(prevRx.labs || prevRx.labOrders || []);
      setRequestedRadiology(prevRx.radiologyOrders || []);
      setRequestedHistopathology(prevRx.histopathologyOrders || []);
      setDentalRecords(prevRx.dentalChart || []);
      setSurgicalMarks(prevRx.surgicalMarks || []);
      setExamTableRows(prevRx.examTableRows || []);
      setBeforeAfterPhotos(prevRx.beforeAfterPhotos || []);
      if (prevRx.sessionTracker) setSessionTracker(prevRx.sessionTracker);
      if (prevRx.nextSessionPlan) setNextSession(prevRx.nextSessionPlan);
    } else {
      setChiefComplaint('');
      setDiagnosis('');
      setClinicalNotes(activeQueueItem.initialNotes || '');
      setMedications([]);
      setRequestedLabs([]);
      setRequestedRadiology([]);
      setRequestedHistopathology([]);
      setDentalRecords([]);
      setSurgicalMarks([]);
      setExamTableRows([]);
      setBeforeAfterPhotos([]);
      setSpecialtyNotes({});
      setNextSession(EMPTY_NEXT_SESSION);
      setVitals(EMPTY_VITALS);
    }

    setCurrentStep(1);
  }, [activeQueueItem, emrProfile]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleQuickChipClick = (chip: string) => {
    setClinicalNotes((prev) => {
      if (!prev.trim()) return chip;
      if (prev.includes(chip)) return prev;
      return `${prev.trim()} • ${chip}`;
    });
  };

  const handleNotesChange = (value: string) => {
    setClinicalNotes(value);
    if (value.endsWith('/')) {
      setShowSlashMenu(true);
    } else if (!value.includes('/')) {
      setShowSlashMenu(false);
    }
  };

  const applySlashTemplate = (templateText: string) => {
    setClinicalNotes((prev) => {
      const cleaned = prev.endsWith('/') ? prev.slice(0, -1).trim() : prev.trim();
      return cleaned ? `${cleaned}\n${templateText}` : templateText;
    });
    setShowSlashMenu(false);
    setUtilityDrawer('none');
  };

  // إضافة دواء للوصفة
  const handleAddMedication = (preset?: {
    name: string;
    dosage: string;
    frequency: string;
    duration: string;
  }) => {
    const name = (preset ? preset.name : medNameInput).trim();
    if (!name) return;

    const newItem: MedicationItem = {
      id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      dosage: (preset ? preset.dosage : medDosageInput).trim() || 'حسب الإرشاد',
      frequency:
        (preset ? preset.frequency : medFreqInput).trim() || 'مرتين يومياً',
      duration: (preset ? preset.duration : medDurationInput).trim() || '5 أيام',
    };

    setMedications((prev) => [...prev, newItem]);
    if (!preset) {
      setMedNameInput('');
      setMedDosageInput('');
    }
  };

  const handleRemoveMedication = (index: number) => {
    setMedications((prev) => prev.filter((_, idx) => idx !== index));
  };

  // تبديل فحص حسب الفئة (تحليل / أشعة / هيستوباثولوجي)
  const toggleCategorizedOrder = (
    itemName: string,
    category: OrderTabCategory
  ) => {
    const trimmed = itemName.trim();
