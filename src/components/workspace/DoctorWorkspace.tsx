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
    if (!trimmed) return;

    if (category === 'lab') {
      setRequestedLabs((prev) =>
        prev.includes(trimmed)
          ? prev.filter((x) => x !== trimmed)
          : [...prev, trimmed]
      );
    } else if (category === 'radiology') {
      setRequestedRadiology((prev) =>
        prev.includes(trimmed)
          ? prev.filter((x) => x !== trimmed)
          : [...prev, trimmed]
      );
    } else {
      setRequestedHistopathology((prev) =>
        prev.includes(trimmed)
          ? prev.filter((x) => x !== trimmed)
          : [...prev, trimmed]
      );
    }
  };

  const handleAddCustomOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const val = customOrderInput.trim();
    if (!val) return;
    if (activeOrderTab === 'lab' && !requestedLabs.includes(val)) {
      setRequestedLabs((prev) => [...prev, val]);
    } else if (
      activeOrderTab === 'radiology' &&
      !requestedRadiology.includes(val)
    ) {
      setRequestedRadiology((prev) => [...prev, val]);
    } else if (
      activeOrderTab === 'histopathology' &&
      !requestedHistopathology.includes(val)
    ) {
      setRequestedHistopathology((prev) => [...prev, val]);
    }
    setCustomOrderInput('');
  };

  // رفع صورة لمعرض (قبل وبعد)
  const handleImageFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    slot: 'before' | 'after'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (slot === 'before') setDraftBeforeImg(dataUrl);
      else setDraftAfterImg(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleSavePhotoPair = () => {
    if (!draftBeforeImg && !draftAfterImg) return;
    const newPair: BeforeAfterPhotoPair = {
      id: `ba-${Date.now()}`,
      title: photoTitleInput.trim() || `توثيق سريري #${beforeAfterPhotos.length + 1}`,
      date: new Date().toLocaleDateString('ar-IQ'),
      beforeImageUrl: draftBeforeImg || undefined,
      afterImageUrl: draftAfterImg || undefined,
      notes: photoNotesInput.trim() || undefined,
    };
    setBeforeAfterPhotos((prev) => [newPair, ...prev]);
    setPhotoTitleInput('');
    setPhotoNotesInput('');
    setDraftBeforeImg('');
    setDraftAfterImg('');
    showToast('تمت إضافة صور المقارنة (قبل وبعد) لملف المريض');
  };

  // بناء كائن الوصفة والتقرير النهائي
  const buildStructuredPrescription = (): StructuredPrescription => {
    const compiledNotesParts: string[] = [];
    if (clinicalNotes.trim()) compiledNotesParts.push(clinicalNotes.trim());

    const vitalEntries = [
      vitals.bp ? `BP: ${vitals.bp}` : '',
      vitals.hr ? `HR: ${vitals.hr}` : '',
      vitals.spo2 ? `SpO2: ${vitals.spo2}` : '',
      vitals.temp ? `Temp: ${vitals.temp}` : '',
      vitals.rbs ? `RBS: ${vitals.rbs}` : '',
    ].filter(Boolean);

    if (vitalEntries.length > 0) {
      compiledNotesParts.push(`[Vitals: ${vitalEntries.join(' | ')}]`);
    }

    const allOrdersCombined = [
      ...requestedLabs,
      ...requestedRadiology.map((r) => `[Radiology] ${r}`),
      ...requestedHistopathology.map((h) => `[Histopathology] ${h}`),
    ];

    return {
      patientName: patient.fullName.trim() || 'مراجع',
      patientPhone: patient.phone.trim(),
      age: patient.age.trim(),
      gender: patient.sex,
      chiefComplaint: chiefComplaint.trim() || undefined,
      diagnosis:
        diagnosis.trim() ||
        specialtyNotes.plannedOperationName ||
        (dentalRecords.length > 0
          ? dentalRecords
              .map((r) => `سن #${r.fdiNumber}: ${r.procedureLabelAr}`)
              .join('، ')
          : 'متابعة سريرية'),
      clinicalNotes: compiledNotesParts.join('\n'),
      medications,
      labs: allOrdersCombined,
      labOrders: requestedLabs,
      radiologyOrders: requestedRadiology,
      histopathologyOrders: requestedHistopathology,
      examTableRows: examTableRows.length > 0 ? examTableRows : undefined,
      sessionTracker: sessionTracker.courseName.trim()
        ? sessionTracker
        : undefined,
      beforeAfterPhotos:
        beforeAfterPhotos.length > 0 ? beforeAfterPhotos : undefined,
      operationType: specialtyNotes.plannedOperationName || undefined,
      preOpChecklist: specialtyNotes.preopChecklist
        ? specialtyNotes.preopChecklist.split(' • ').filter(Boolean)
        : undefined,
      suggestedFollowUpDays: followUpDays,
      followUpDays,
      dentalChart: dentalRecords.length > 0 ? dentalRecords : undefined,
      surgicalMarks: surgicalMarks.length > 0 ? surgicalMarks : undefined,
      nextSessionPlan: nextSession.procedureSummary.trim()
        ? nextSession
        : undefined,
      specialtyNotes:
        Object.keys(specialtyNotes).length > 0 ? specialtyNotes : undefined,
      createdAt: new Date().toISOString(),
    };
  };

  const handleCompleteVisit = (sendToLabs = false) => {
    const rx = buildStructuredPrescription();
    onSaveVisit(rx, patient, {
      sendToLabs,
      completeQueue: !sendToLabs,
    });

    setIsPreviewOpen(false);
    showToast(
      sendToLabs
        ? 'تم إرسال طلب الفحوصات وتثبيت أولوية عودة المريض تلقائياً'
        : 'تم حفظ الزيارة والملف السريري بنجاح'
    );

    setChiefComplaint('');
    setDiagnosis('');
    setClinicalNotes('');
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
    setCurrentStep(1);

    if (onClearActivePatient) {
      onClearActivePatient();
    }
  };

  // عناصر شريط الأدوات الجانبي المينيمال (بدون تكدس)
  const primaryRailItems: CommandRailItem[] = [
    {
      id: 'step-1',
      icon: 'consultation',
      label: '1. الشكوى والتشخيص',
      active: currentStep === 1 && utilityDrawer === 'none',
      onClick: () => {
        setUtilityDrawer('none');
        setCurrentStep(1);
      },
    },
    {
      id: 'step-2',
      icon: 'anatomy_3d',
      label:
        specialty.category === 'dentistry'
          ? '2. مخطط الأسنان 3D'
          : '2. الفحص والمجسم 3D',
      badge: dentalRecords.length + surgicalMarks.length,
      active: currentStep === 2 && utilityDrawer === 'none',
      onClick: () => {
        setUtilityDrawer('none');
        setCurrentStep(2);
      },
    },
    {
      id: 'step-3-rx',
      icon: 'prescription',
      label: '3. الوصفة الدوائية (Rx)',
      badge: medications.length,
      active: currentStep === 3 && utilityDrawer === 'none',
      onClick: () => {
        setUtilityDrawer('none');
        setCurrentStep(3);
      },
    },
    {
      id: 'step-3-orders',
      icon: 'orders_lab',
      label: 'التحاليل والأشعة والزرع النسيجي',
      badge: totalOrdersCount,
      active: false,
      onClick: () => {
        setUtilityDrawer('none');
        setCurrentStep(3);
        setTimeout(() => {
          ordersSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      },
    },
    {
      id: 'gallery-ba',
      icon: 'gallery_ba',
      label: 'معرض الصور (قبل وبعد) والجلسات',
      badge: beforeAfterPhotos.length,
      active: utilityDrawer === 'gallery',
      onClick: () =>
        setUtilityDrawer((prev) => (prev === 'gallery' ? 'none' : 'gallery')),
    },
  ];

  const utilityRailItems: CommandRailItem[] = [
    {
      id: 'calculators',
      icon: 'calculators',
      label: 'الحاسبات الطبية السريرية',
      active: utilityDrawer === 'calculators',
      onClick: () =>
        setUtilityDrawer((prev) =>
          prev === 'calculators' ? 'none' : 'calculators'
        ),
    },
    {
      id: 'templates',
      icon: 'templates',
      label: 'القوالب السريرية السريعة (/)',
      active: utilityDrawer === 'templates',
      onClick: () =>
        setUtilityDrawer((prev) =>
          prev === 'templates' ? 'none' : 'templates'
        ),
    },
    {
      id: 'reports-a4',
      icon: 'reports_a4',
      label: 'مولد التقارير الرسمية A4',
      active: utilityDrawer === 'a4_report',
      onClick: () =>
        setUtilityDrawer((prev) =>
          prev === 'a4_report' ? 'none' : 'a4_report'
        ),
    },
  ];

  const STEPS_CONFIG: Array<{
    step: ClinicalStep;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      step: 1,
      title: '1. الشكوى والتشخيص',
      subtitle: 'تدوين الحالة والاختصارات السريعة',
      icon: <Stethoscope className="h-3.5 w-3.5" />,
    },
    {
      step: 2,
      title:
        specialty.category === 'dentistry'
          ? '2. مخطط الأسنان 3D'
          : '2. الفحص التخصصي 3D',
      subtitle:
        specialty.category === 'dentistry'
          ? 'تحديد السن والإجراء والجلسة القادمة'
          : 'المجسم ثلاثي الأبعاد وجدول الفحص',
      icon: <ClipboardList className="h-3.5 w-3.5" />,
    },
    {
      step: 3,
      title: '3. العلاج والفحوصات',
      subtitle: 'الوصفة، التحاليل، والطباعة A4',
      icon: <Pill className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="relative z-10 mx-auto max-w-6xl pb-24">
      {/* إشعار عائم هادئ عند الحفظ */}
      {toastMessage && (
        <div className="no-print fixed top-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-slate-200 bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* الهيدر المينيمال بهوية Logos Clinic الجديدة */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/85 bg-white/95 px-4 py-3 shadow-2xs backdrop-blur-xs">
        <LogosBrandMark
          clinicName={clinicSettings.clinicName || 'Logos Clinic'}
          specialtyName={`${specialty.nameAr} • د. ${clinicSettings.doctorName || ''}`}
          accentHex={accentHex}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUtilityDrawer('a4_report')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
          >
            <FileText className="h-3.5 w-3.5" style={{ color: accentHex }} />
            <span>التقارير الرسمية A4</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            style={{ backgroundColor: accentHex }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>معاينة الوصفة</span>
          </button>
        </div>
      </div>

      {/* الحاوية الرئيسية: شريط الأيقونات المخصص + مساحة العمل السريرية */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <MinimalCommandRail
          primaryItems={primaryRailItems}
          utilityItems={utilityRailItems}
          accentHex={accentHex}
        />

        <div className="min-w-0 flex-1 space-y-4">
          {/* الشريط العلوي المختصر للمريض */}
          <PatientContextDrawer
            patient={patient}
            onChangePatient={setPatient}
            activeQueueItem={activeQueueItem}
            emrProfile={emrProfile}
            pastVisits={pastVisits}
            accentHex={accentHex}
            onRepeatMedications={(meds) => {
              setMedications(meds);
              setCurrentStep(3);
              showToast('تم نسخ أدوية الوصفة السابقة إلى الوصفة الحالية');
            }}
          />

          {/* ================================================================= */}
          {/* اللوحات الجانبية المدمجة (المعرض / الحاسبات / القوالب / التقارير)  */}
          {/* ================================================================= */}
          {utilityDrawer === 'gallery' && (
            <div className="minimal-card space-y-4 p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4" style={{ color: accentHex }} />
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      معرض صور الحالة (قبل وبعد) ومتتبع الجلسات العلاجية
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      توثيق بصري لمراحل العلاج والعمليات التجميلية والجلدية والأسنان
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUtilityDrawer('none')}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* متتبع الجلسات */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    اسم الكورس / خطة الجلسات
                  </label>
                  <input
                    type="text"
                    value={sessionTracker.courseName}
                    onChange={(e) =>
                      setSessionTracker({
                        ...sessionTracker,
                        courseName: e.target.value,
                      })
                    }
                    placeholder="مثال: جلسات ليزر كربوني، تقويم، علاج طبيعي..."
                    className="w-full px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    الجلسة الحالية / الإجمالي
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={sessionTracker.completedSessions}
                      onChange={(e) =>
                        setSessionTracker({
                          ...sessionTracker,
                          completedSessions: Number(e.target.value) || 1,
                        })
                      }
                      className="w-full px-2.5 py-2 text-center text-xs font-bold"
                    />
                    <span className="text-xs font-bold text-slate-400">/</span>
                    <input
                      type="number"
                      min={1}
                      value={sessionTracker.totalSessions}
                      onChange={(e) =>
                        setSessionTracker({
                          ...sessionTracker,
                          totalSessions: Number(e.target.value) || 1,
                        })
                      }
                      className="w-full px-2.5 py-2 text-center text-xs font-bold"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    موعد الجلسة القادمة
                  </label>
                  <input
                    type="date"
                    value={sessionTracker.nextSessionDate || ''}
                    onChange={(e) =>
                      setSessionTracker({
                        ...sessionTracker,
                        nextSessionDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs font-semibold"
                  />
                </div>
              </div>

              {/* إضافة زوج صور جديد (قبل / بعد) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <input
                  type="text"
                  value={photoTitleInput}
                  onChange={(e) => setPhotoTitleInput(e.target.value)}
                  placeholder="عنوان الصورة (مثال: الجلسة الأولى — المنطقة الجبهية)..."
                  className="px-3.5 py-2 text-xs sm:col-span-5"
                />
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:col-span-2">
                  <ImagePlus className="h-3.5 w-3.5" style={{ color: accentHex }} />
                  <span>{draftBeforeImg ? '✓ صورة قبل' : 'صورة قبل'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageFileSelect(e, 'before')}
                    className="hidden"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:col-span-2">
                  <ImagePlus className="h-3.5 w-3.5" style={{ color: accentHex }} />
                  <span>{draftAfterImg ? '✓ صورة بعد' : 'صورة بعد'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageFileSelect(e, 'after')}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleSavePhotoPair}
                  style={{ backgroundColor: accentHex }}
                  className="rounded-xl px-3 py-2 text-xs font-bold text-white transition hover:opacity-90 sm:col-span-3"
                >
                  حفظ في المعرض
                </button>
              </div>

              {beforeAfterPhotos.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {beforeAfterPhotos.map((pair) => (
                    <div
                      key={pair.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-800">
                          {pair.title}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setBeforeAfterPhotos((prev) =>
                              prev.filter((p) => p.id !== pair.id)
                            )
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                          <div className="bg-slate-900/75 px-2 py-0.5 text-center text-[10px] font-bold text-white">
                            قبل (Before)
                          </div>
                          {pair.beforeImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={pair.beforeImageUrl}
                              alt="Before"
                              className="h-32 w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-32 items-center justify-center text-[10px] text-slate-400">
                              لا توجد صورة
                            </div>
                          )}
                        </div>
                        <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                          <div
                            className="px-2 py-0.5 text-center text-[10px] font-bold text-white"
                            style={{ backgroundColor: accentHex }}
                          >
                            بعد (After)
                          </div>
                          {pair.afterImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={pair.afterImageUrl}
                              alt="After"
                              className="h-32 w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-32 items-center justify-center text-[10px] text-slate-400">
                              لا توجد صورة
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {utilityDrawer === 'calculators' && (
            <div className="minimal-card space-y-3 p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-extrabold text-slate-900">
                  الحاسبات الطبية السريرية (Clinical Calculators)
                </h3>
                <button
                  type="button"
                  onClick={() => setUtilityDrawer('none')}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ClinicalCalculatorCard
                patientName={patient.fullName}
                patientAge={patient.age}
                vitals={vitals}
              />
            </div>
          )}

          {utilityDrawer === 'templates' && (
            <div className="minimal-card space-y-3 p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-extrabold text-slate-900">
                  القوالب السريرية الجاهزة — {specialty.nameAr}
                </h3>
                <button
                  type="button"
                  onClick={() => setUtilityDrawer('none')}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {slashTemplates.map((tpl) => (
                  <button
                    key={tpl.command}
                    type="button"
                    onClick={() => applySlashTemplate(tpl.text)}
                    className="flex flex-col items-start rounded-2xl border border-slate-200 bg-slate-50/70 p-3 text-right transition hover:border-slate-400 hover:bg-white"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        dir="ltr"
                        className="rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold text-white"
                        style={{ backgroundColor: accentHex }}
                      >
                        {tpl.command}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900">
                        {tpl.label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                      {tpl.text}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {utilityDrawer === 'a4_report' && (
            <div className="minimal-card space-y-4 p-5">
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'medical_report', label: 'تقرير طبي رسمي' },
                    {
                      id: 'diagnostics_request',
                      label: 'طلب تحاليل وأشعة وزرع نسيجي',
                    },
                    { id: 'pre_op_sheet', label: 'تعليمات ما قبل العملية' },
                    { id: 'post_op_discharge', label: 'بطاقة خروج ما بعد العملية' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setA4ReportType(tab.id as A4ReportTemplateType)
                      }
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        a4ReportType === tab.id
                          ? 'text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                      style={
                        a4ReportType === tab.id
                          ? { backgroundColor: accentHex }
                          : undefined
                      }
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    style={{ backgroundColor: accentHex }}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>طباعة A4</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUtilityDrawer('none')}
                    className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* معاينة ورقة التقرير الرسمية A4 */}
              <div className="print-only-container mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-slate-900 shadow-xs">
                <div
                  className="flex items-start justify-between border-b-2 pb-4"
                  style={{ borderColor: accentHex }}
                >
                  <div>
                    <h2 className="text-lg font-black text-slate-900">
                      {clinicSettings.clinicName || 'Logos Medical Clinic'}
                    </h2>
                    <p className="text-xs font-bold text-slate-600">
                      د. {clinicSettings.doctorName} — {specialty.nameAr}
                    </p>
                  </div>
                  <div className="text-left text-xs text-slate-500">
                    <div className="font-bold text-slate-800">
                      التاريخ: {new Date().toLocaleDateString('ar-IQ')}
                    </div>
                    <div>
                      {a4ReportType === 'medical_report' && 'تقرير طبي رسمي'}
                      {a4ReportType === 'diagnostics_request' &&
                        'استمارة طلب فحوصات وزرع نسيجي'}
                      {a4ReportType === 'pre_op_sheet' &&
                        'ورقة تحضير وتعليمات ما قبل العملية'}
                      {a4ReportType === 'post_op_discharge' &&
                        'بطاقة خروج ومتابعة ما بعد العملية'}
                    </div>
                  </div>
                </div>

                <div className="my-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                  <div>
                    <span className="text-slate-500">اسم المريض: </span>
                    <strong className="text-slate-900">
                      {patient.fullName || 'غير محدد'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">العمر / الجنس: </span>
                    <strong className="text-slate-900">
                      {patient.age || '-'} سنة /{' '}
                      {patient.sex === 'female' ? 'أنثى' : 'ذكر'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">التشخيص: </span>
                    <strong className="text-slate-900">
                      {diagnosis || specialtyNotes.plannedOperationName || '-'}
                    </strong>
                  </div>
                </div>

                {a4ReportType === 'medical_report' && (
                  <div className="space-y-3 text-xs leading-relaxed">
                    {chiefComplaint && (
                      <p>
                        <strong>الشكوى الرئيسية:</strong> {chiefComplaint}
                      </p>
                    )}
                    {clinicalNotes && (
                      <p className="whitespace-pre-wrap">
                        <strong>الموجودات السريرية:</strong> {clinicalNotes}
                      </p>
                    )}
                    {surgicalMarks.length > 0 && (
                      <p>
                        <strong>المواقع التشريحية المحددة:</strong>{' '}
                        {surgicalMarks.map((m) => m.label).join(' • ')}
                      </p>
                    )}
                    {medications.length > 0 && (
                      <div>
                        <strong>الخطة العلاجية:</strong>
                        <ul className="mt-1 list-inside list-disc space-y-1">
                          {medications.map((m, i) => (
                            <li key={i}>
                              <span dir="ltr" className="font-bold">
                                {m.name} {m.dosage}
                              </span>{' '}
                              — {m.frequency} ({m.duration})
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {a4ReportType === 'diagnostics_request' && (
                  <div className="space-y-3 text-xs">
                    {requestedLabs.length > 0 && (
                      <div>
                        <strong className="block text-slate-800">
                          التحاليل المخبرية المطلوبة (Laboratory Tests):
                        </strong>
                        <p dir="ltr" className="mt-1 text-left font-semibold">
                          {requestedLabs.join('  •  ')}
                        </p>
                      </div>
                    )}
                    {requestedRadiology.length > 0 && (
                      <div>
                        <strong className="block text-slate-800">
                          الفحوصات الشعاعية والسونار (Radiology & Imaging):
                        </strong>
                        <p dir="ltr" className="mt-1 text-left font-semibold">
                          {requestedRadiology.join('  •  ')}
                        </p>
                      </div>
                    )}
                    {requestedHistopathology.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <strong className="block text-slate-900">
                          طلب فحص نسيجي / خزعة (Histopathology & Cytology Request):
                        </strong>
                        <p dir="ltr" className="mt-1 text-left font-bold">
                          {requestedHistopathology.join('  •  ')}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {a4ReportType === 'pre_op_sheet' && (
                  <div className="space-y-2.5 text-xs leading-relaxed">
                    <p>
                      <strong>العملية المقررة:</strong>{' '}
                      {specialtyNotes.plannedOperationName || diagnosis || '-'}
                    </p>
                    <p>
                      <strong>تقنية العملية والتخدير:</strong>{' '}
                      {specialtyNotes.surgicalApproach || '-'} |{' '}
                      {specialtyNotes.anesthesiaType || '-'}
                    </p>
                    {surgicalMarks.length > 0 && (
                      <p>
                        <strong>الجزء المستهدف بالعملية:</strong>{' '}
                        {surgicalMarks.map((m) => m.label).join(' • ')}
                      </p>
                    )}
                    <p>
                      <strong>تعليمات التحضير قبل العملية:</strong>{' '}
                      {specialtyNotes.preopChecklist ||
                        'صيام 8 ساعات قبل الموعد وإحضار كافة التحاليل السابقة.'}
                    </p>
                  </div>
                )}

                {a4ReportType === 'post_op_discharge' && (
                  <div className="space-y-2.5 text-xs leading-relaxed">
                    <p>
                      <strong>حالة الجرح الجراحي:</strong>{' '}
                      {specialtyNotes.postOpWoundStatus || 'مستقر'}
                    </p>
                    <p>
                      <strong>الغرز والمفجّر:</strong>{' '}
                      {specialtyNotes.postOpSutureStatus || '-'}
                    </p>
                    {specialtyNotes.histopathologyStatus && (
                      <p>
                        <strong>نتيجة الزرع النسيجي:</strong>{' '}
                        {specialtyNotes.histopathologyStatus}{' '}
                        {specialtyNotes.histopathologySummary
                          ? `(${specialtyNotes.histopathologySummary})`
                          : ''}
                      </p>
                    )}
                    <p>
                      <strong>تعليمات العناية المنزلية:</strong>{' '}
                      {specialtyNotes.postOpInstructions ||
                        'الحفاظ على نظافة وجفاف الضماد ومراجعة العيادة فوراً عند حدوث حمى أو احمرار شديد.'}
                    </p>
                  </div>
                )}

                <div className="mt-8 flex items-end justify-between border-t border-slate-200 pt-4 text-xs">
                  <span className="text-slate-400">
                    صادر عن نظام Logos Clinic الطبي
                  </span>
                  <div className="text-center">
                    {clinicSettings.stampImageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={clinicSettings.stampImageUrl}
                        alt="ختم الطبيب"
                        className="mx-auto mb-1 h-14 object-contain"
                      />
                    )}
                    <div className="font-bold text-slate-800">
                      توقيع وختم الطبيب المعالج
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* شريط التنقل الخطي (3 خطوات منظمة)                                 */}
          {/* ================================================================= */}
          {utilityDrawer === 'none' && (
            <>
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/85 bg-white/95 p-1.5 shadow-2xs backdrop-blur-xs">
                {STEPS_CONFIG.map((item) => {
                  const isActive = currentStep === item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setCurrentStep(item.step)}
                      className={`flex flex-col items-start rounded-xl px-3.5 py-2.5 text-right transition sm:flex-row sm:items-center sm:justify-between ${
                        isActive
                          ? 'text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100/80'
                      }`}
                      style={
                        isActive ? { backgroundColor: accentHex } : undefined
                      }
                    >
                      <div className="flex items-center gap-2">
                        {item.icon}
                        <div>
                          <span className="block text-xs font-extrabold">
                            {item.title}
                          </span>
                          <span
                            className={`hidden text-[10px] sm:block ${
                              isActive ? 'text-white/85' : 'text-slate-400'
                            }`}
                          >
                            {item.subtitle}
                          </span>
                        </div>
                      </div>

                      {item.step === 2 &&
                        dentalRecords.length + surgicalMarks.length > 0 && (
                          <span
                            className={`mt-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold sm:mt-0 ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {dentalRecords.length + surgicalMarks.length}
                          </span>
                        )}

                      {item.step === 3 &&
                        medications.length + totalOrdersCount > 0 && (
                          <span
                            className={`mt-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold sm:mt-0 ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {medications.length + totalOrdersCount}
                          </span>
                        )}
                    </button>
                  );
                })}
              </div>

              {/* ============================================================= */}
              {/* المرحلة 1: الشكوى الرئيسية والتشخيص والاختصارات              */}
              {/* ============================================================= */}
              {currentStep === 1 && (
                <div className="minimal-card space-y-4 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900">
                        الشكوى السريرية والتشخيص — {specialty.nameAr}
                      </h2>
                      <p className="text-xs text-slate-500">
                        اكتب الشكوى الرئيسية ليقوم المساعد الذكي بتحليل التشخيص التفريقي تلقائياً
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowSlashMenu((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                    >
                      <Slash
                        className="h-3.5 w-3.5"
                        style={{ color: accentHex }}
                      />
                      <span>قوالب سريعة (/)</span>
                    </button>
                  </div>

                  {/* حقل الشكوى الرئيسية (Chief Complaint) */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      الشكوى الرئيسية (Chief Complaint)
                    </label>
                    <input
                      type="text"
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      placeholder="مثال: ألم في الربع العلوي الأيمن للبطن منذ يومين، ألم ضرس حاد ليلاً..."
                      className="w-full px-3.5 py-2.5 text-sm font-semibold"
                    />
                  </div>

                  {/* أزرار الاختيار السريع الخاصة بالاختصاص */}
                  <div className="flex flex-wrap gap-1.5">
                    {quickChips.map((chip) => {
                      const isSelected = clinicalNotes.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => handleQuickChipClick(chip)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            isSelected
                              ? 'border-transparent text-white shadow-2xs'
                              : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-400 hover:bg-white'
                          }`}
                          style={
                            isSelected
                              ? { backgroundColor: accentHex }
                              : undefined
                          }
                        >
                          <Sparkles className="h-3 w-3 opacity-75" />
                          <span>{chip}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* قائمة أوامر /Slash المنبثقة */}
                  {showSlashMenu && (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5">
                      <p className="mb-2 text-[11px] font-bold text-slate-500">
                        اختر قالباً لإدراجه فوراً في الملاحظات:
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {slashTemplates.map((tpl) => (
                          <button
                            key={tpl.command}
                            type="button"
                            onClick={() => applySlashTemplate(tpl.text)}
                            className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-2.5 text-right transition hover:border-slate-400"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                dir="ltr"
                                className="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold text-white"
                                style={{ backgroundColor: accentHex }}
                              >
                                {tpl.command}
                              </span>
                              <span className="text-xs font-bold text-slate-900">
                                {tpl.label}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                              {tpl.text}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* حقل الملاحظات السريرية */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      القصة المرضية والموجودات السريرية
                    </label>
                    <textarea
                      rows={4}
                      value={clinicalNotes}
                      onChange={(e) => handleNotesChange(e.target.value)}
                      placeholder="دوّن تفاصيل الحالة أو اكتب ( / ) لاستدعاء القوالب الجاهزة..."
                      className="w-full p-3.5 text-sm leading-relaxed"
                    />
                  </div>

                  {/* حقل التشخيص النهائي / المبدئي */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      التشخيص المبدئي / النهائي (Diagnosis)
                    </label>
                    <input
                      type="text"
                      value={diagnosis}
                      onChange={(e) => setDiagnosis(e.target.value)}
                      placeholder="اكتب التشخيص السريري المعتمد..."
                      className="w-full px-3.5 py-2.5 text-sm font-bold"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(2)}
                      style={{ backgroundColor: accentHex }}
                      className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                    >
                      <span>
                        التالي:{' '}
                        {specialty.category === 'dentistry'
                          ? 'مخطط الأسنان 3D'
                          : 'الفحص التخصصي 3D'}
                      </span>
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* ============================================================= */}
              {/* المرحلة 2: الفحص التخصصي والمجسم ثلاثي الأبعاد                */}
              {/* ============================================================= */}
              {currentStep === 2 && (
                <div className="space-y-4">
                  <SpecialtyClinicalPanel
                    specialty={specialty}
                    vitals={vitals}
                    onChangeVitals={setVitals}
                    specialtyNotes={specialtyNotes}
                    onChangeSpecialtyNotes={setSpecialtyNotes}
                    surgicalMarks={surgicalMarks}
                    onChangeSurgicalMarks={setSurgicalMarks}
                    nextSession={nextSession}
                    onChangeNextSession={setNextSession}
                    pastVisits={pastVisits}
                    onRepeatMedications={(meds) => {
                      setMedications(meds);
                      showToast('تم تكرار الأدوية السابقة');
                    }}
                    patientName={patient.fullName}
                    patientAge={patient.age}
                    accentHex={accentHex}
                    examTableRows={examTableRows}
                    onChangeExamTableRows={setExamTableRows}
                    dentalRecords={dentalRecords}
                    onChangeDentalRecords={setDentalRecords}
                    onQuickAddLabOrder={(labName) => {
                      if (!requestedLabs.includes(labName)) {
                        setRequestedLabs((prev) => [...prev, labName]);
                        showToast(`تمت إضافة (${labName}) إلى قائمة التحاليل`);
                      }
                    }}
                  />

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <ArrowRight className="h-4 w-4" />
                      <span>السابق: التشخيص</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      style={{ backgroundColor: accentHex }}
                      className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                    >
                      <span>التالي: الوصفة والفحوصات</span>
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* ============================================================= */}
              {/* المرحلة 3: العلاج الدوائي، الفحوصات المصنفة، والطباعة        */}
              {/* ============================================================= */}
              {currentStep === 3 && (
                <div className="space-y-5">
                  {/* قسم الأدوية (Rx) */}
                  <div className="minimal-card p-6">
                    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Pill
                          className="h-4 w-4"
                          style={{ color: accentHex }}
                        />
                        <h3 className="text-sm font-extrabold text-slate-900">
                          الوصفة الدوائية (Rx)
                        </h3>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {medPresets.map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => handleAddMedication(preset)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:border-slate-400 hover:bg-white"
                          >
                            <Plus
                              className="h-3 w-3"
                              style={{ color: accentHex }}
                            />
                            <span dir="ltr">{preset.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* حقول إضافة دواء مخصص بتصميم نظيف */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        dir="ltr"
                        value={medNameInput}
                        onChange={(e) => setMedNameInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddMedication();
                          }
                        }}
                        placeholder="اسم الدواء (مثال: Amoxicillin)"
                        className="px-3.5 py-2.5 text-left text-xs font-bold sm:col-span-4"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={medDosageInput}
                        onChange={(e) => setMedDosageInput(e.target.value)}
                        placeholder="الجرعة (500 mg)"
                        className="px-3.5 py-2.5 text-left text-xs font-semibold sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={medFreqInput}
                        onChange={(e) => setMedFreqInput(e.target.value)}
                        placeholder="التكرار (مرتين يومياً)"
                        className="px-3.5 py-2.5 text-xs sm:col-span-3"
                      />
                      <div className="flex gap-2 sm:col-span-3">
                        <input
                          type="text"
                          value={medDurationInput}
                          onChange={(e) => setMedDurationInput(e.target.value)}
                          placeholder="المدة (5 أيام)"
                          className="w-full px-3 py-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddMedication()}
                          style={{ backgroundColor: accentHex }}
                          className="shrink-0 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-2xs transition hover:opacity-90"
                        >
                          إضافة
                        </button>
                      </div>
                    </div>

                    {medications.length > 0 && (
                      <div className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-slate-50/40">
                        {medications.map((med, idx) => (
                          <div
                            key={med.id || idx}
                            className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-slate-400">
                                {idx + 1}.
                              </span>
                              <span
                                dir="ltr"
                                className="font-extrabold text-slate-900"
                              >
                                {med.name}
                              </span>
                              <span
                                dir="ltr"
                                className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700"
                              >
                                {med.dosage}
                              </span>
                              <span className="text-slate-500">
                                — {med.frequency} ({med.duration})
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveMedication(idx)}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* ========================================================= */}
                  {/* مربع التحاليل والأشعة والهيستوباثولوجي المصنف             */}
                  {/* ========================================================= */}
                  <div ref={ordersSectionRef} className="minimal-card p-6">
                    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Layers
                          className="h-4 w-4"
                          style={{ color: accentHex }}
                        />
                        <h3 className="text-sm font-extrabold text-slate-900">
                          الاستقصاءات: التحاليل، الأشعة، والزرع النسيجي
                        </h3>
                      </div>

                      {/* تبويبات الفحوصات الثلاث */}
                      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                        <button
                          type="button"
                          onClick={() => setActiveOrderTab('lab')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            activeOrderTab === 'lab'
                              ? 'text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          style={
                            activeOrderTab === 'lab'
                              ? { backgroundColor: accentHex }
                              : undefined
                          }
                        >
                          <FlaskConical className="h-3 w-3" />
                          <span>التحاليل ({requestedLabs.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveOrderTab('radiology')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            activeOrderTab === 'radiology'
                              ? 'text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          style={
                            activeOrderTab === 'radiology'
                              ? { backgroundColor: accentHex }
                              : undefined
                          }
                        >
                          <Radio className="h-3 w-3" />
                          <span>الأشعة ({requestedRadiology.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveOrderTab('histopathology')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            activeOrderTab === 'histopathology'
                              ? 'text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          style={
                            activeOrderTab === 'histopathology'
                              ? { backgroundColor: accentHex }
                              : undefined
                          }
                        >
                          <Microscope className="h-3 w-3" />
                          <span>
                            الزرع النسيجي ({requestedHistopathology.length})
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* أزرار الفحوصات السريعة حسب التبويب النشط */}
                    <div className="mb-3 flex flex-wrap gap-1.5" dir="ltr">
                      {(activeOrderTab === 'lab'
                        ? specialty.quickLabs
                        : activeOrderTab === 'radiology'
                        ? radiologyPresets
                        : histopathologyPresets
                      ).map((item) => {
                        const isSelected =
                          activeOrderTab === 'lab'
                            ? requestedLabs.includes(item)
                            : activeOrderTab === 'radiology'
                            ? requestedRadiology.includes(item)
                            : requestedHistopathology.includes(item);

                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() =>
                              toggleCategorizedOrder(item, activeOrderTab)
                            }
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                              isSelected
                                ? 'border-transparent text-white shadow-2xs'
                                : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-400 hover:bg-white'
                            }`}
                            style={
                              isSelected
                                ? { backgroundColor: accentHex }
                                : undefined
                            }
                          >
                            {isSelected && <Check className="h-3 w-3" />}
                            <span>{item}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* إدخال فحص مخصص */}
                    <form onSubmit={handleAddCustomOrder} className="flex gap-2">
                      <input
                        type="text"
                        value={customOrderInput}
                        onChange={(e) => setCustomOrderInput(e.target.value)}
                        placeholder={
                          activeOrderTab === 'lab'
                            ? 'أضف تحليلاً مختبرياً مخصصاً (مثال: Serum Ferritin, Vitamin D3)...'
                            : activeOrderTab === 'radiology'
                            ? 'أضف فحص أشعة أو سونار مخصص (مثال: Brain MRI, Carotid Doppler)...'
                            : 'أضف طلب خزعة أو زرع نسيجي (مثال: Thyroid FNA, Skin Punch Biopsy)...'
                        }
                        className="flex-1 px-3.5 py-2.5 text-xs"
                      />
                      <button
                        type="submit"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                      >
                        + إضافة
                      </button>
                    </form>

                    {/* عرض ملخص كافة الاستقصاءات المختارة */}
                    {totalOrdersCount > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                        {requestedLabs.map((lab) => (
                          <span
                            key={`lab-${lab}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-[11px] font-bold text-teal-950"
                          >
                            <span className="text-[9px] font-black text-teal-700">
                              LAB
                            </span>
                            <span dir="ltr">{lab}</span>
                            <button
                              type="button"
                              onClick={() => toggleCategorizedOrder(lab, 'lab')}
                              className="text-teal-500 hover:text-rose-600"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}

                        {requestedRadiology.map((rad) => (
                          <span
                            key={`rad-${rad}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-[11px] font-bold text-sky-950"
                          >
                            <span className="text-[9px] font-black text-sky-700">
                              RAD
                            </span>
                            <span dir="ltr">{rad}</span>
                            <button
                              type="button"
                              onClick={() =>
                                toggleCategorizedOrder(rad, 'radiology')
                              }
                              className="text-sky-500 hover:text-rose-600"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}

                        {requestedHistopathology.map((histo) => (
                          <span
                            key={`histo-${histo}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50/70 px-2.5 py-1 text-[11px] font-bold text-purple-950"
                          >
                            <span className="text-[9px] font-black text-purple-700">
                              HISTO
                            </span>
                            <span dir="ltr">{histo}</span>
                            <button
                              type="button"
                              onClick={() =>
                                toggleCategorizedOrder(histo, 'histopathology')
                              }
                              className="text-purple-500 hover:text-rose-600"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* ========================================================= */}
                  {/* شريط موعد المراجعة وأزرار الاعتماد النهائية               */}
                  {/* ========================================================= */}
                  <div className="minimal-card flex flex-wrap items-center justify-between gap-4 p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-800">
                        المراجعة القادمة بعد:
                      </span>
                      {[3, 5, 7, 14, 30].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => setFollowUpDays(days)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                            followUpDays === days
                              ? 'border-transparent text-white shadow-2xs'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                          style={
                            followUpDays === days
                              ? { backgroundColor: accentHex }
                              : undefined
                          }
                        >
                          {days} يوم
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                        <span>السابق</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsPreviewOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                      >
                        <Printer
                          className="h-3.5 w-3.5"
                          style={{ color: accentHex }}
                        />
                        <span>معاينة وطباعة</span>
                      </button>

                      {totalOrdersCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleCompleteVisit(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
                        >
                          <Send className="h-3.5 w-3.5 text-amber-700" />
                          <span>إرسال للفحوصات (أولوية عودة)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCompleteVisit(false)}
                        style={{ backgroundColor: accentHex }}
                        className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                      >
                        <FileCheck2 className="h-4 w-4" />
                        <span>حفظ وإنهاء الزيارة</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* نافذة معاينة الوصفة الطبية */}
      <PrescriptionPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        prescription={buildStructuredPrescription()}
        clinicSettings={clinicSettings}
        specialty={specialty}
        onSave={() => handleCompleteVisit(false)}
      />

      {/* المساعد الطبي الذكي التفاعلي (Reactive AI Co-Pilot) */}
      <MedicalAiChatbot
        specialty={specialty}
        patientName={patient.fullName}
        patientAge={patient.age}
        allergies={patient.allergies}
        chiefComplaint={chiefComplaint}
        examNotes={clinicalNotes}
        currentDiagnosis={diagnosis}
        currentMedications={medications}
        selectedOrdersCount={totalOrdersCount}
        accentHex={accentHex}
        onAiUsed={onAiUsageIncrement}
        onQuickAddOrder={(orderName, category) => {
          toggleCategorizedOrder(orderName, category);
          showToast(`تمت إضافة (${orderName}) إلى قائمة الفحوصات`);
        }}
        onSuggestAlternativeMed={(altText) => {
          setMedNameInput(altText);
          setCurrentStep(3);
          showToast('تم نقل البديل الدوائي إلى حقل إضافة الدواء');
        }}
      />
    </div>
  );
}
