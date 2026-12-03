'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calculator,
  ClipboardList,
  DatabaseBackup,
  Download,
  FileText,
  FlaskConical,
  ImagePlus,
  Mic,
  Microscope,
  Pill,
  Plus,
  Printer,
  Radio,
  Save,
  Sparkles,
  Stethoscope,
  Syringe,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  SpecialtyId,
  UiLanguage,
  WorkspaceSectionId,
  QueueStatus,
  PrintDocumentMode,
  PrintDocumentDesignConfig,
  AnatomySnapshot,
  AnatomicalPinMark,
  PediatricsVisitData,
} from '@/types/logos';
import { SPECIALTIES, getSpecialtyConfig } from '@/data/specialties';
import LicenseGate from '@/components/LicenseGate';
import {
  LogosSplashScreen,
  MedicalThemeSync,
} from '@/components/LogosSplashAndTheme';
import { CleanPatientHeader } from '@/components/patient/CleanPatientHeader';
import { DynamicClinicalCopilot } from '@/components/ai/DynamicClinicalCopilot';
import HighResAnatomy3DViewer from '@/components/HighResAnatomy3DViewer';
import PediatricsClinicalSuite from '@/components/PediatricsClinicalSuite';
import { ClinicBookingDesk } from '@/components/ClinicBookingDesk';
import ClinicalCalculatorsModal from '@/components/ClinicalCalculatorCard';
import PrescriptionPreviewModal from '@/components/PrescriptionPreviewModal';
import PrintDocumentStudio from '@/components/PrintDocumentStudio';
import VoiceFullReportModal, {
  VoiceFullReportResult,
} from '@/components/VoiceFullReportModal';

// ============================================================================
// 1. محرك القرب الإملائي (Levenshtein Distance & Fuzzy Spelling Matcher)
// ============================================================================
function levenshteinDistance(a: string, b: string): number {
  const s = a.toLowerCase().trim();
  const t = b.toLowerCase().trim();
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const matrix: number[][] = Array.from({ length: s.length + 1 }, () =>
    Array(t.length + 1).fill(0)
  );
  for (let i = 0; i <= s.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= t.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[s.length][t.length];
}

function rankBySpellingSimilarity<T>(
  items: T[],
  query: string,
  getText: (item: T) => string,
  limit = 6
): T[] {
  const q = query.toLowerCase().trim();
  if (q.length < 2) return items.slice(0, limit);

  return items
    .map((item) => {
      const label = getText(item).toLowerCase();
      if (label.startsWith(q)) return { item, score: 0 };
      if (label.includes(q)) return { item, score: 1 };

      const words = label.split(/[\s\-/(),]+/).filter(Boolean);
      const bestWordDist = words.reduce((minDist, w) => {
        const prefix = w.slice(0, Math.max(q.length, 3));
        const d = Math.min(
          levenshteinDistance(q, prefix),
          levenshteinDistance(q, w)
        );
        return Math.min(minDist, d);
      }, 99);

      return { item, score: bestWordDist + 2 };
    })
    .filter((entry) => entry.score <= Math.max(3, Math.ceil(q.length * 0.45)))
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

// ============================================================================
// 2. قوالب الفحوصات المقسمة (مختبر / أشعة / هيستوباثولوجي) والإجراءات الخاصة
// ============================================================================
const LAB_TEMPLATES = [
  'Complete Blood Count (CBC)',
  'C-Reactive Protein (CRP) & ESR',
  'Renal Function Test (Urea, Creatinine, Electrolytes)',
  'Liver Function Tests (ALT, AST, ALP, Bilirubin)',
  'HbA1c & Fasting Blood Glucose',
  'Lipid Profile (Cholesterol, TG, HDL, LDL)',
  'Thyroid Function (TSH, Free T3, Free T4)',
  'CSF Analysis (Cell count, Protein, Glucose, Gram Stain)',
  'Cardiac Troponin I & BNP',
  'Coagulation Profile (PT, PTT, INR)',
  'General Urine Examination (GUE) & Culture',
  'Serum Ferritin, Vitamin D3 & B12',
];

const RADIOLOGY_TEMPLATES = [
  'Brain MRI with Contrast',
  'Brain CT Scan (Non-Contrast)',
  'Cervical / Lumbar Spine MRI',
  'Chest X-Ray (PA & Lateral)',
  'Abdominal & Pelvic Ultrasound',
  'Transthoracic Echocardiography (TTE)',
  'Carotid & Vertebral Doppler Ultrasound',
  'CT Coronary Angiography',
  'High-Resolution Chest CT (HRCT)',
  'Knee / Shoulder Joint MRI',
];

const HISTOPATHOLOGY_TEMPLATES = [
  'Excisional Skin / Soft Tissue Biopsy (Histopathology)',
  'Endoscopic Gastric / Duodenal Mucosa Biopsy',
  'Core Needle Breast / Lymph Node Biopsy',
  'Fine Needle Aspiration Cytology (FNAC)',
  'Bone Marrow Trephine Biopsy & Aspirate',
  'Nerve / Muscle Biopsy for Neuromuscular Pathology',
  'Cervical Pap Smear & Endometrial Biopsy',
  'Immunohistochemistry (IHC) Panel',
];

const SPECIAL_PROCEDURES_BY_SPECIALTY: Record<
  string,
  { name: string; defaultNotes: string }[]
> = {
  neurology: [
    {
      name: 'Lumbar Puncture (LP) & CSF Opening Pressure',
      defaultNotes:
        'Aseptic L3-L4 interspace puncture, clear CSF obtained, opening pressure measured, samples sent for biochemistry, cytology, and culture.',
    },
    {
      name: 'Electroencephalography (EEG)',
      defaultNotes:
        'Routine 20-channel scalp EEG with hyperventilation and photic stimulation.',
    },
    {
      name: 'Nerve Conduction Study & Electromyography (NCS / EMG)',
      defaultNotes:
        'Motor and sensory nerve conduction velocity with needle EMG examination.',
    },
    {
      name: 'Occipital Nerve Block / Botulinum Toxin for Chronic Migraine',
      defaultNotes:
        'Targeted injection performed under sterile technique without immediate complications.',
    },
  ],
  cardiology: [
    {
      name: '12-Lead Electrocardiogram (ECG)',
      defaultNotes: 'Standard 25 mm/s, 10 mm/mV rhythm and ST-segment evaluation.',
    },
    {
      name: 'Transthoracic Echocardiography (TTE)',
      defaultNotes: 'LV ejection fraction, wall motion, and valvular Doppler study.',
    },
    {
      name: '24-Hour Holter ECG Monitoring',
      defaultNotes: 'Ambulatory arrhythmia and heart rate variability recording.',
    },
    {
      name: 'Exercise Stress Test (Treadmill Bruce Protocol)',
      defaultNotes: 'Graded exercise tolerance and ischemic ST-response assessment.',
    },
  ],
  internal_medicine: [
    {
      name: 'Diagnostic / Therapeutic Paracentesis',
      defaultNotes:
        'Ultrasound-guided peritoneal fluid aspiration under strict asepsis.',
    },
    {
      name: 'Thoracentesis (Pleural Effusion Aspiration)',
      defaultNotes:
        'Safe-triangle pleural tap performed; fluid sent for Light criteria.',
    },
    {
      name: 'Arterial Blood Gas (ABG) Sampling',
      defaultNotes: 'Radial artery sample obtained; Allen test positive.',
    },
    {
      name: 'Upper GI Endoscopy (OGD)',
      defaultNotes: 'Esophagus, stomach, and duodenum examined under conscious sedation.',
    },
  ],
  dentistry: [
    {
      name: 'Root Canal Treatment (Endodontic Therapy)',
      defaultNotes:
        'Local anesthesia, rubber dam isolation, biomechanical canal preparation and obturation.',
    },
    {
      name: 'Surgical / Simple Tooth Extraction',
      defaultNotes:
        'Inferior alveolar / infiltration block, atraumatic extraction, hemostasis achieved.',
    },
    {
      name: 'Composite Resin Restoration',
      defaultNotes: 'Caries excavation, acid etching, bonding, and light-cured composite.',
    },
    {
      name: 'Ultrasonic Scaling & Root Planing',
      defaultNotes: 'Full-mouth supragingival and subgingival debridement.',
    },
  ],
  general_surgery: [
    {
      name: 'Incision & Drainage of Abscess',
      defaultNotes: 'Local anesthesia, cruciate incision, loculations broken, sterile packing.',
    },
    {
      name: 'Excisional Biopsy of Subcutaneous Lesion',
      defaultNotes: 'Elliptical incision under local anesthesia, specimen sent for histopathology.',
    },
    {
      name: 'Wound Debridement & Primary Suture Repair',
      defaultNotes: 'Irrigation with normal saline, layered closure.',
    },
  ],
  orthopedics: [
    {
      name: 'Intra-Articular Knee Steroid / Hyaluronic Injection',
      defaultNotes: 'Lateral suprapatellar sterile approach under ultrasound guidance.',
    },
    {
      name: 'Closed Reduction & Splinting / Casting',
      defaultNotes: 'Neurovascular status intact pre- and post-immobilization.',
    },
  ],
  ophthalmology: [
    {
      name: 'Slit-Lamp Biomicroscopy & Goldmann Tonometry',
      defaultNotes: 'Anterior segment evaluation and intraocular pressure measurement.',
    },
    {
      name: 'Dilated Fundus Examination & OCT Macula',
      defaultNotes: 'Optic disc, macula, and retinal vessels evaluated.',
    },
  ],
  dermatology: [
    {
      name: 'Punch Skin Biopsy (4mm)',
      defaultNotes: 'Local lidocaine anesthesia, 4mm punch specimen fixed in formalin.',
    },
    {
      name: 'Cryotherapy (Liquid Nitrogen)',
      defaultNotes: 'Double freeze-thaw cycle applied to lesion.',
    },
  ],
};

// ============================================================================
// 3. المكون التفاعلي للإكمال التلقائي حسب القرب الإملائي
// ============================================================================
function SpellingSmartField({
  label,
  value,
  onChange,
  templates,
  placeholder,
  multiline = false,
  lang,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  templates: string[];
  placeholder?: string;
  multiline?: boolean;
  lang: UiLanguage;
}) {
  const [focused, setFocused] = useState(false);
  const isAr = lang === 'ar';

  const matches = useMemo(() => {
    if (!focused || value.trim().length < 2) return [];
    const lastSegment = value.split(/[\n،,]+/).pop()?.trim() || value.trim();
    if (lastSegment.length < 2) return [];
    return rankBySpellingSimilarity(templates, lastSegment, (t) => t, 5);
  }, [focused, value, templates]);

  const applyTemplate = (chosen: string) => {
    if (!multiline) {
      onChange(chosen);
    } else {
      const parts = value.split('\n');
      parts[parts.length - 1] = chosen;
      onChange(parts.join('\n'));
    }
    setFocused(false);
  };

  return (
    <div className="relative">
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-xs font-extrabold text-clinic-ink">{label}</label>
        <span className="text-[10px] font-semibold text-teal-600">
          {isAr
            ? 'يدوي أو اكتب حرفين للاقتراح الإملائي الذكي'
            : 'Manual or type 2+ chars for spelling AI'}
        </span>
      </div>

      {multiline ? (
        <textarea
          rows={3}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
          onChange={(e) => {
            setFocused(true);
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          className="logos-input w-full leading-relaxed"
        />
      ) : (
        <input
          type="text"
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
          onChange={(e) => {
            setFocused(true);
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          className="logos-input w-full"
        />
      )}

      {matches.length > 0 && (
        <div className="absolute inset-x-0 z-30 mt-1 overflow-hidden rounded-xl border border-teal-600/35 bg-clinic-card shadow-xl">
          <div className="flex items-center gap-1.5 border-b border-clinic-border bg-teal-600/10 px-3 py-1 text-[10px] font-bold text-teal-700 dark:text-teal-300">
            <Sparkles className="h-3 w-3" />
            <span>
              {isAr
                ? 'قوالب مطابقة إملائياً (انقر للإدراج):'
                : 'Closest Spelling Templates (Click to insert):'}
            </span>
          </div>
          {matches.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyTemplate(item);
              }}
              className="flex w-full items-center justify-between px-3 py-2 text-start text-xs font-semibold text-clinic-ink transition hover:bg-teal-600/10"
            >
              <span>{item}</span>
              <span className="rounded bg-clinic-subtle px-1.5 py-0.5 text-[10px] text-teal-600">
                {isAr ? 'إدراج' : 'Insert'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. أنواع وبيانات المحاسبة والاستيراد
// ============================================================================
interface ClinicExpenseRecord {
  id: string;
  title: string;
  category: 'rent' | 'staff' | 'supplies' | 'equipment' | 'other';
  amount: number;
  date: string;
}

const SETTINGS_KEY = 'logos_clinic_settings_v2';
const PATIENTS_KEY = 'logos_clinic_patients_v2';
const VISITS_KEY = 'logos_clinic_visits_v2';
const EXPENSES_KEY = 'logos_clinic_expenses_v2';

type ConsultationStage = 1 | 2 | 3 | 4 | 5;

export default function HomePage() {
  const [mounted, setMounted] = useState(false);
  const [lang, setLang] = useState<UiLanguage>('ar');
  const [activeSection, setActiveSection] =
    useState<WorkspaceSectionId>('consultation');
  const [activeStage, setActiveStage] = useState<ConsultationStage>(1);

  const [clinicSettings, setClinicSettings] = useState<ClinicSettings>({
    clinicName: 'عيادة LOGOS التخصصية',
    clinicNameEn: 'LOGOS Specialty Clinic',
    doctorName: 'د. أحمد عبد الله',
    doctorNameEn: 'Dr. Ahmed Abdullah',
    doctorTitle: 'د.',
    doctorTitleEn: 'Dr.',
    specialtyId: 'neurology',
    phone: '07700000000',
    address: 'بغداد - الحارثية',
    city: 'بغداد',
    consultationFee: 25000,
    currency: 'IQD',
    language: 'ar',
    showHeaderOnPrint: true,
    slotDurationMinutes: 15,
  });

  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [visits, setVisits] = useState<ClinicalVisit[]>([]);
  const [expenses, setExpenses] = useState<ClinicExpenseRecord[]>([]);
  const [activeVisitId, setActiveVisitId] = useState<string>('');

  // حالات النوافذ المنبثقة
  const [calcOpen, setCalcOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printMode, setPrintMode] =
    useState<PrintDocumentMode>('prescription_only');
  const [savedToast, setSavedToast] = useState(false);

  // حقول إضافة الفحوصات المقسمة (مختبر / أشعة / هيستوباثولوجي)
  const [labSearch, setLabSearch] = useState('');
  const [radSearch, setRadSearch] = useState('');
  const [histoSearch, setHistoSearch] = useState('');

  // حقول إضافة الإجراءات الخاصة (Special Procedures)
  const [procSearch, setProcSearch] = useState('');
  const [procNotes, setProcNotes] = useState('');

  // حقول إضافة دواء للوصفة
  const [drugName, setDrugName] = useState('');
  const [drugDosage, setDrugDosage] = useState('');
  const [drugFreq, setDrugFreq] = useState('مرتين يومياً');
  const [drugDuration, setDrugDuration] = useState('7 أيام');
  const [drugInstructions, setDrugInstructions] = useState('بعد الطعام');

  // حقول القسم المالي
  const [financePreset, setFinancePreset] = useState<'30d' | '90d' | '6m' | '1y'>('30d');
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseCategory, setExpenseCategory] =
    useState<ClinicExpenseRecord['category']>('supplies');
  const [expenseAmount, setExpenseAmount] = useState('');

  // حالة استيراد البيانات
  const [importStatus, setImportStatus] = useState<string>('');

  const isAr = lang === 'ar';
  const currencyLabel = clinicSettings.currency === 'USD' ? '$' : 'د.ع';
  const specialty = useMemo(
    () => getSpecialtyConfig(clinicSettings.specialtyId),
    [clinicSettings.specialtyId]
  );

  // تحميل البيانات الأولية من localStorage
  useEffect(() => {
    setMounted(true);
    try {
      const savedLang = localStorage.getItem('logos_ui_lang') as UiLanguage | null;
      if (savedLang === 'en' || savedLang === 'ar') setLang(savedLang);

      const rawSettings = localStorage.getItem(SETTINGS_KEY);
      if (rawSettings) {
        setClinicSettings((prev) => ({ ...prev, ...JSON.parse(rawSettings) }));
      }

      const rawExpenses = localStorage.getItem(EXPENSES_KEY);
      if (rawExpenses) {
        setExpenses(JSON.parse(rawExpenses));
      }

      const today = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();

      const rawPatients = localStorage.getItem(PATIENTS_KEY);
      const rawVisits = localStorage.getItem(VISITS_KEY);

      if (rawPatients && rawVisits) {
        const parsedP: PatientRecord[] = JSON.parse(rawPatients);
        const parsedV: ClinicalVisit[] = JSON.parse(rawVisits);
        setPatients(parsedP);
        setVisits(parsedV);
        if (parsedV[0]) setActiveVisitId(parsedV[0].id);
      } else {
        const seedPatient: PatientRecord = {
          id: 'pat-1',
          fileNumber: 'LC-1001',
          fullName: 'أحمد عبد الله الجبوري',
          age: 54,
          ageUnit: 'years',
          gender: 'male',
          phone: '07712345678',
          allergies: ['Penicillin'],
          chronicDiseases: ['Type 2 DM', 'Hypertension'],
          pastSurgeries: ['Appendectomy (2015)'],
          currentMedications: ['Metformin 850mg', 'Amlodipine 5mg'],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const seedVisit: ClinicalVisit = {
          id: 'vis-1',
          patientId: seedPatient.id,
          patientName: seedPatient.fullName,
          patientAge: seedPatient.age,
          patientGender: seedPatient.gender,
          patientPhone: seedPatient.phone,
          specialtyId: 'neurology',
          visitKind: 'consultation',
          queueNumber: 1,
          status: 'in_consultation',
          visitDate: today,
          feeCharged: 25000,
          chiefComplaint: '',
          historyOfPresentIllness: '',
          examinationFindings: '',
          diagnosis: '',
          vitalSigns: {
            bp: '135/85',
            hr: '78',
            temp: '37.0',
            spo2: '98',
            rr: '16',
            rbs: '115',
            weight: '76',
          },
          procedures: [],
          diagnostics: [],
          prescriptions: [],
          clinicalAdvice: '',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setPatients([seedPatient]);
        setVisits([seedVisit]);
        setActiveVisitId(seedVisit.id);
        localStorage.setItem(PATIENTS_KEY, JSON.stringify([seedPatient]));
        localStorage.setItem(VISITS_KEY, JSON.stringify([seedVisit]));
      }
    } catch {
      // ignore storage errors
    }

    const onNav = (ev: Event) => {
      const sec = (ev as CustomEvent<{ section: WorkspaceSectionId }>).detail
        ?.section;
      if (sec) setActiveSection(sec);
    };
    const onLang = (ev: Event) => {
      const nextLang = (ev as CustomEvent<{ lang: UiLanguage }>).detail?.lang;
      if (nextLang) setLang(nextLang);
    };

    window.addEventListener('logos:navigate-section', onNav);
    window.addEventListener('logos:lang-changed', onLang);
    return () => {
      window.removeEventListener('logos:navigate-section', onNav);
      window.removeEventListener('logos:lang-changed', onLang);
    };
  }, []);

  const activeVisit = useMemo(
    () => visits.find((v) => v.id === activeVisitId) || visits[0],
    [visits, activeVisitId]
  );

  const activePatient = useMemo(
    () =>
      patients.find((p) => p.id === activeVisit?.patientId) ||
      patients[0] || {
        id: 'pat-fallback',
        fileNumber: 'LC-0001',
        fullName: activeVisit?.patientName || 'مراجع العيادة',
        age: activeVisit?.patientAge || 35,
        ageUnit: 'years' as const,
        gender: activeVisit?.patientGender || ('male' as const),
        phone: activeVisit?.patientPhone || '',
        allergies: [],
        chronicDiseases: [],
        pastSurgeries: [],
        currentMedications: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    [patients, activeVisit]
  );

  useEffect(() => {
    if (!mounted) return;
    window.dispatchEvent(
      new CustomEvent('logos:workspace-state', {
        detail: {
          section: activeSection,
          patientLabel: activePatient?.fullName || '',
          clinicName: clinicSettings.clinicName,
        },
      })
    );
  }, [mounted, activeSection, activePatient?.fullName, clinicSettings.clinicName]);

  const updateActiveVisit = (updater: (prev: ClinicalVisit) => ClinicalVisit) => {
    if (!activeVisit) return;
    setVisits((prev) => {
      const next = prev.map((v) =>
        v.id === activeVisit.id
          ? { ...updater(v), updatedAt: new Date().toISOString() }
          : v
      );
      try {
        localStorage.setItem(VISITS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSaveSettings = (nextSettings: ClinicSettings) => {
    setClinicSettings(nextSettings);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(nextSettings));
    } catch {
      // ignore
    }
  };

  const specialtyProcedures = useMemo(() => {
    return (
      SPECIAL_PROCEDURES_BY_SPECIALTY[clinicSettings.specialtyId] ||
      SPECIAL_PROCEDURES_BY_SPECIALTY.internal_medicine
    );
  }, [clinicSettings.specialtyId]);

  const labSuggestions = useMemo(
    () =>
      labSearch.trim().length >= 2
        ? rankBySpellingSimilarity(LAB_TEMPLATES, labSearch, (x) => x, 5)
        : [],
    [labSearch]
  );

  const radSuggestions = useMemo(
    () =>
      radSearch.trim().length >= 2
        ? rankBySpellingSimilarity(RADIOLOGY_TEMPLATES, radSearch, (x) => x, 5)
        : [],
    [radSearch]
  );

  const histoSuggestions = useMemo(
    () =>
      histoSearch.trim().length >= 2
        ? rankBySpellingSimilarity(
            HISTOPATHOLOGY_TEMPLATES,
            histoSearch,
            (x) => x,
            5
          )
        : [],
    [histoSearch]
  );

  const procSuggestions = useMemo(
    () =>
      procSearch.trim().length >= 2
        ? rankBySpellingSimilarity(
            specialtyProcedures,
            procSearch,
            (p) => p.name,
            5
          )
        : specialtyProcedures.slice(0, 4),
    [procSearch, specialtyProcedures]
  );

  const drugSuggestions = useMemo(() => {
    const commonMeds = specialty.commonMedications || [];
    if (drugName.trim().length < 2) return [];
    return rankBySpellingSimilarity(
      commonMeds,
      drugName,
      (m) => `${m.drugName} ${m.genericName || ''}`,
      5
    );
  }, [drugName, specialty.commonMedications]);

  const addDiagnosticOrder = (
    category: 'lab' | 'radiology' | 'histopathology',
    name: string
  ) => {
    const clean = name.trim();
    if (!clean) return;
    updateActiveVisit((v) => ({
      ...v,
      diagnostics: [
        ...(v.diagnostics || []),
        {
          id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          type: category === 'histopathology' ? 'procedure' : category,
          category,
          name:
            category === 'histopathology'
              ? `[Histopathology] ${clean}`
              : clean,
          urgency: 'routine',
        },
      ],
    }));
  };

  const addSpecialProcedure = (name: string, notesText: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    updateActiveVisit((v) => ({
      ...v,
      procedures: [
        ...(v.procedures || []),
        {
          id: `proc-${Date.now()}`,
          name: cleanName,
          notes: notesText.trim(),
          fee: 0,
        },
      ],
    }));
    setProcSearch('');
    setProcNotes('');
  };

  const handleAddPrescription = (e: React.FormEvent) => {
    e.preventDefault();
    if (!drugName.trim()) return;
    updateActiveVisit((v) => ({
      ...v,
      prescriptions: [
        ...(v.prescriptions || []),
        {
          id: `rx-${Date.now()}`,
          drugName: drugName.trim(),
          dosage: drugDosage.trim(),
          frequency: drugFreq.trim(),
          duration: drugDuration.trim(),
          instructions: drugInstructions.trim(),
        },
      ],
    }));
    setDrugName('');
    setDrugDosage('');
  };

  const handleApplyVoiceReport = (report: VoiceFullReportResult) => {
    updateActiveVisit((v) => ({
      ...v,
      chiefComplaint: report.chiefComplaint || v.chiefComplaint,
      historyOfPresentIllness:
        report.historyOfPresentIllness || v.historyOfPresentIllness,
      examinationFindings: report.examinationFindings || v.examinationFindings,
      diagnosis: report.diagnosis || v.diagnosis,
      clinicalAdvice: report.clinicalAdvice || v.clinicalAdvice,
      vitalSigns: {
        ...(v.vitalSigns || {}),
        ...(report.vitalSigns || {}),
      },
      prescriptions: [
        ...(v.prescriptions || []),
        ...(report.prescriptions || []).map((p, idx) => ({
          id: `vrx-${Date.now()}-${idx}`,
          drugName: p.drugName,
          genericName: p.genericName,
          dosage: p.dosage,
          frequency: p.frequency,
          duration: p.duration,
          instructions: p.instructions,
        })),
      ],
      diagnostics: [
        ...(v.diagnostics || []),
        ...(report.diagnostics || []).map((d, idx) => ({
          id: `vdiag-${Date.now()}-${idx}`,
          type: d.type === 'imaging' ? ('radiology' as const) : ('lab' as const),
          name: d.name,
          urgency: d.urgency === 'urgent' ? ('urgent' as const) : ('routine' as const),
        })),
      ],
    }));
  };

  // حسابات التحليل المالي المطابقة لمنطق clinic_finance_engine.py
  const financeMetrics = useMemo(() => {
    const daysMap = { '30d': 30, '90d': 90, '6m': 180, '1y': 365 };
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - daysMap[financePreset]);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    let totalRevenue = 0;
    let totalConsultations = 0;
    let totalProcedures = 0;

    for (const v of visits) {
      if (v.status === 'cancelled' || v.status === 'no_show') continue;
      if (v.visitDate < cutoffStr) continue;

      const procRev = (v.procedures || []).reduce(
        (sum, p) => sum + (Number(p.fee) || 0),
        0
      );
      totalProcedures += (v.procedures || []).length;

      if (v.visitKind === 'lab_radiology_only') {
        totalRevenue += procRev;
      } else {
        const consultFee =
          v.feeCharged !== undefined
            ? Number(v.feeCharged)
            : v.visitKind === 'consultation'
            ? Number(clinicSettings.consultationFee || 0)
            : 0;
        totalRevenue += consultFee + procRev;
        totalConsultations += 1;
      }
    }

    const periodExpenses = expenses.filter((e) => e.date >= cutoffStr);
    const totalExpenses = periodExpenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0
    );
    const netProfit = totalRevenue - totalExpenses;
    const profitMargin =
      totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;

    return {
      totalRevenue,
      totalExpenses,
      netProfit,
      profitMargin,
      totalConsultations,
      totalProcedures,
      periodExpenses,
    };
  }, [visits, expenses, financePreset, clinicSettings.consultationFee]);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expenseAmount);
    if (!expenseTitle.trim() || amt <= 0) return;
    const newExp: ClinicExpenseRecord = {
      id: `exp-${Date.now()}`,
      title: expenseTitle.trim(),
      category: expenseCategory,
      amount: amt,
      date: new Date().toISOString().slice(0, 10),
    };
    const next = [newExp, ...expenses];
    setExpenses(next);
    try {
      localStorage.setItem(EXPENSES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setExpenseTitle('');
    setExpenseAmount('');
  };

  const handleExportBackup = () => {
    const payload = {
      app: 'LOGOS Clinic',
      exportedAt: new Date().toISOString(),
      clinicSettings,
      patients,
      visits,
      expenses,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logos-clinic-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.patients)) {
          setPatients(parsed.patients);
          localStorage.setItem(PATIENTS_KEY, JSON.stringify(parsed.patients));
        }
        if (Array.isArray(parsed.visits)) {
          setVisits(parsed.visits);
          localStorage.setItem(VISITS_KEY, JSON.stringify(parsed.visits));
          if (parsed.visits[0]) setActiveVisitId(parsed.visits[0].id);
        }
        if (Array.isArray(parsed.expenses)) {
          setExpenses(parsed.expenses);
          localStorage.setItem(EXPENSES_KEY, JSON.stringify(parsed.expenses));
        }
        if (parsed.clinicSettings) {
          handleSaveSettings({ ...clinicSettings, ...parsed.clinicSettings });
        }
        setImportStatus(
          isAr
            ? 'تم استيراد السجلات الطبية والمالية بنجاح ✓'
            : 'Medical & financial records imported successfully ✓'
        );
      } catch {
        setImportStatus(
          isAr
            ? 'ملف النسخة الاحتياطية غير صالح.'
            : 'Invalid JSON backup file.'
        );
      }
    };
    reader.readAsText(file);
  };

  const handleLogoUpload = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleSaveSettings({ ...clinicSettings, logoDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  if (!mounted) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-clinic-secondary">
        جاري تحميل مساحة العمل السريرية...
      </div>
    );
  }

  const stagesMeta: {
    num: ConsultationStage;
    titleAr: string;
    titleEn: string;
    icon: React.ElementType;
  }[] = [
    {
      num: 1,
      titleAr: '1. القصة والشكوى',
      titleEn: '1. History & CC',
      icon: ClipboardList,
    },
    {
      num: 2,
      titleAr: '2. الفحص السريري',
      titleEn: '2. Examination',
      icon: Stethoscope,
    },
    {
      num: 3,
      titleAr: '3. الفحوصات (مختبر/أشعة/نسيج)',
      titleEn: '3. Labs / Rad / Histo',
      icon: FlaskConical,
    },
    {
      num: 4,
      titleAr: '4. الإجراءات الخاصة',
      titleEn: '4. Special Procedures',
      icon: Syringe,
    },
    {
      num: 5,
      titleAr: '5. التشخيص والوصفة',
      titleEn: '5. Diagnosis & Rx',
      icon: Pill,
    },
  ];

  const labOrders = (activeVisit?.diagnostics || []).filter(
    (d) =>
      d.type === 'lab' &&
      !d.name.toLowerCase().includes('[histopathology]')
  );
  const radOrders = (activeVisit?.diagnostics || []).filter(
    (d) => d.type === 'radiology'
  );
  const histoOrders = (activeVisit?.diagnostics || []).filter(
    (d) =>
      d.type === 'procedure' ||
      d.name.toLowerCase().includes('[histopathology]')
  );

  return (
    <LicenseGate>
      <MedicalThemeSync themeColorId={clinicSettings.themeColorId} />
      <LogosSplashScreen
        language={lang}
        themeColorId={clinicSettings.themeColorId}
      />

      <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4 pb-24">
        {/* ================================================================
            قسم 1: غرفة الفحص والاستشارة (Consultation Workspace)
           ================================================================ */}
        {activeSection === 'consultation' && activeVisit && (
          <>
            <CleanPatientHeader
              patient={activePatient}
              visit={activeVisit}
              previousVisits={visits.filter(
                (v) => v.patientId === activePatient.id
              )}
              lang={lang}
            />

            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-clinic-border bg-clinic-card p-2.5 shadow-clinical sm:grid-cols-5">
              {stagesMeta.map((st) => {
                const Icon = st.icon;
                const isCurrent = activeStage === st.num;
                return (
                  <button
                    key={st.num}
                    type="button"
                    onClick={() => setActiveStage(st.num)}
                    className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
                      isCurrent
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'bg-clinic-subtle/60 text-clinic-secondary hover:bg-clinic-subtle hover:text-clinic-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {isAr ? st.titleAr : st.titleEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeStage === 1 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-clinic-ink">
                      <Activity className="h-4 w-4 text-teal-600" />
                      <span>
                        {isAr ? 'العلامات الحيوية (Vital Signs)' : 'Vital Signs'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVoiceModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      <span>
                        {isAr
                          ? 'المدوّن الصوتي الذكي (AI Scribe)'
                          : 'AI Voice Scribe'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                    {(
                      [
                        { key: 'bp', label: 'BP (mmHg)', ph: '120/80' },
                        { key: 'hr', label: 'HR (bpm)', ph: '75' },
                        { key: 'spo2', label: 'SpO₂ (%)', ph: '98' },
                        { key: 'temp', label: 'Temp (°C)', ph: '37.0' },
                        { key: 'rbs', label: 'RBS (mg/dL)', ph: '105' },
                        { key: 'rr', label: 'RR (/min)', ph: '16' },
                        { key: 'weight', label: 'Weight (kg)', ph: '75' },
                      ] as const
                    ).map((item) => (
                      <div key={item.key}>
                        <label className="mb-1 block font-mono text-[10px] font-bold text-clinic-secondary">
                          {item.label}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={activeVisit.vitalSigns?.[item.key] || ''}
                          onChange={(e) =>
                            updateActiveVisit((v) => ({
                              ...v,
                              vitalSigns: {
                                ...(v.vitalSigns || {}),
                                [item.key]: e.target.value,
                              },
                            }))
                          }
                          placeholder={item.ph}
                          className="logos-input w-full font-mono text-xs font-bold"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
                  <SpellingSmartField
                    label={
                      isAr
                        ? 'الشكوى الرئيسية (Chief Complaint)'
                        : 'Chief Complaint'
                    }
                    value={activeVisit.chiefComplaint}
                    onChange={(val) =>
                      updateActiveVisit((v) => ({ ...v, chiefComplaint: val }))
                    }
                    templates={[
                      'Severe throbbing headache with photophobia',
                      'Acute chest pain radiating to left arm',
                      'Shortness of breath on exertion',
                      'Lower back pain radiating to right leg (Sciatica)',
                      'Dizziness, vertigo, and unsteady gait',
                      'Numbness and tingling in both hands and feet',
                    ]}
                    placeholder={
                      isAr
                        ? 'اكتب الشكوى الرئيسية يدوياً أو اكتب حرفين للاقتراح الإملائي...'
                        : 'Type chief complaint...'
                    }
                    lang={lang}
                  />

                  <SpellingSmartField
                    label={
                      isAr
                        ? 'تاريخ المرض الحالي (History of Present Illness)'
                        : 'History of Present Illness (HPI)'
                    }
                    value={activeVisit.historyOfPresentIllness}
                    onChange={(val) =>
                      updateActiveVisit((v) => ({
                        ...v,
                        historyOfPresentIllness: val,
                      }))
                    }
                    templates={[
                      'Onset 3 days ago, progressive in severity, associated with nausea.',
                      'No history of trauma, fever, or loss of consciousness.',
                      'Symptoms worsen at night and partially relieved by analgesics.',
                    ]}
                    placeholder={
                      isAr
                        ? 'تفاصيل بداية الأعراض وتطورها...'
                        : 'Onset, duration, severity, relieving factors...'
                    }
                    multiline
                    lang={lang}
                  />
                </div>
              </div>
            )}

            {activeStage === 2 && (
              <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-3">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-clinic-ink">
                    <Stethoscope className="h-4 w-4 text-teal-600" />
                    <span>
                      {isAr
                        ? `الفحص السريري التخصصي (${specialty.nameAr})`
                        : `Focused Clinical Examination (${specialty.nameEn})`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCalcOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/35 bg-teal-600/10 px-3 py-1.5 text-xs font-bold text-teal-700 hover:bg-teal-600/20 dark:text-teal-300"
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    <span>
                      {isAr ? 'الحاسبات السريرية' : 'Clinical Calculators'}
                    </span>
                  </button>
                </div>

                <SpellingSmartField
                  label={
                    isAr
                      ? 'نتائج الفحص السريري (Physical Examination Findings)'
                      : 'Examination Findings'
                  }
                  value={activeVisit.examinationFindings}
                  onChange={(val) =>
                    updateActiveVisit((v) => ({
                      ...v,
                      examinationFindings: val,
                    }))
                  }
                  templates={
                    specialty.examinationTemplates || [
                      'Conscious, alert, oriented x3. Cranial nerves II-XII intact. Normal motor power 5/5 in all four limbs.',
                      'Heart sounds S1+S2 normal, no murmurs. Chest clear to auscultation bilaterally.',
                    ]
                  }
                  placeholder={
                    isAr
                      ? 'اكتب نتائج الفحص السريري أو اختر من القوالب الإملائية...'
                      : 'Document physical examination...'
                  }
                  multiline
                  lang={lang}
                />
              </div>
            )}

            {activeStage === 3 && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* 1. قسم المختبر */}
                <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="flex items-center gap-2 border-b border-clinic-border pb-2.5 text-xs font-extrabold text-teal-700 dark:text-teal-300">
                    <FlaskConical className="h-4 w-4" />
                    <span>
                      {isAr
                        ? 'قسم التحاليل المختبرية (Laboratory)'
                        : 'Laboratory Investigations'}
                    </span>
                  </div>

                  <div className="relative">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={labSearch}
                        onChange={(e) => setLabSearch(e.target.value)}
                        placeholder={
                          isAr
                            ? 'اكتب اسم التحليل (مثلاً: CBC, CSF)...'
                            : 'Type lab test...'
                        }
                        className="logos-input flex-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          addDiagnosticOrder('lab', labSearch);
                          setLabSearch('');
                        }}
                        className="rounded-xl bg-teal-600 px-3 text-white hover:bg-teal-700"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {labSuggestions.length > 0 && (
                      <div className="mt-1 rounded-xl border border-teal-600/30 bg-clinic-subtle p-1">
                        {labSuggestions.map((item, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              addDiagnosticOrder('lab', item);
                              setLabSearch('');
                            }}
                            className="block w-full rounded-lg px-2.5 py-1.5 text-start text-xs font-semibold text-clinic-ink hover:bg-teal-600/15"
                          >
                            + {item}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {labOrders.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-xl bg-clinic-subtle px-3 py-2 text-xs font-semibold text-clinic-ink"
                      >
                        <span>{d.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveVisit((v) => ({
                              ...v,
                              diagnostics: v.diagnostics.filter(
                                (x) => x.id !== d.id
                              ),
                            }))
                          }
                          className="text-rose-500 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. قسم الأشعة */}
                <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="flex items-center gap-2 border-b border-clinic-border pb-2.5 text-xs font-extrabold text-sky-700 dark:text-sky-300">
                    <Radio className="h-4 w-4" />
                    <span>
                      {isAr
                        ? 'قسم الأشعة والتصوير (Radiology)'
                        : 'Radiology & Imaging'}
                    </span>
                  </div>

                  <div className="relative">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={radSearch}
                        onChange={(e) => setRadSearch(e.target.value)}
                        placeholder={
                          isAr
                            ? 'اكتب اسم الفحص الشعاعي (MRI, CT)...'
                            : 'Type radiology scan...'
                        }
                        className="logos-input flex-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          addDiagnosticOrder('radiology', radSearch);
                          setRadSearch('');
                        }}
                        className="rounded-xl bg-sky-600 px-3 text-white hover:bg-sky-700"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {radSuggestions.length > 0 && (
                      <div className="mt-1 rounded-xl border border-sky-600/30 bg-clinic-subtle p-1">
                        {radSuggestions.map((item, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              addDiagnosticOrder('radiology', item);
                              setRadSearch('');
                            }}
                            className="block w-full rounded-lg px-2.5 py-1.5 text-start text-xs font-semibold text-clinic-ink hover:bg-sky-600/15"
                          >
                            + {item}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {radOrders.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-xl bg-clinic-subtle px-3 py-2 text-xs font-semibold text-clinic-ink"
                      >
                        <span>{d.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveVisit((v) => ({
                              ...v,
                              diagnostics: v.diagnostics.filter(
                                (x) => x.id !== d.id
                              ),
                            }))
                          }
                          className="text-rose-500 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. قسم النسيج المرضي */}
                <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="flex items-center gap-2 border-b border-clinic-border pb-2.5 text-xs font-extrabold text-amber-700 dark:text-amber-300">
                    <Microscope className="h-4 w-4" />
                    <span>
                      {isAr
                        ? 'قسم النسيج المرضي (Histopathology)'
                        : 'Histopathology & Biopsy'}
                    </span>
                  </div>

                  <div className="relative">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={histoSearch}
                        onChange={(e) => setHistoSearch(e.target.value)}
                        placeholder={
                          isAr
                            ? 'اكتب نوع الخزعة أو الفحص النسيجي...'
                            : 'Type biopsy / pathology...'
                        }
                        className="logos-input flex-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          addDiagnosticOrder('histopathology', histoSearch);
                          setHistoSearch('');
                        }}
                        className="rounded-xl bg-amber-600 px-3 text-white hover:bg-amber-700"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {histoSuggestions.length > 0 && (
                      <div className="mt-1 rounded-xl border border-amber-600/30 bg-clinic-subtle p-1">
                        {histoSuggestions.map((item, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              addDiagnosticOrder('histopathology', item);
                              setHistoSearch('');
                            }}
                            className="block w-full rounded-lg px-2.5 py-1.5 text-start text-xs font-semibold text-clinic-ink hover:bg-amber-600/15"
                          >
                            + {item}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {histoOrders.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-xl bg-clinic-subtle px-3 py-2 text-xs font-semibold text-clinic-ink"
                      >
                        <span>
                          {d.name.replace(/^\[Histopathology\]\s*/i, '')}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveVisit((v) => ({
                              ...v,
                              diagnostics: v.diagnostics.filter(
                                (x) => x.id !== d.id
                              ),
                            }))
                          }
                          className="text-rose-500 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeStage === 4 && (
              <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-3">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-clinic-ink">
                    <Syringe className="h-4 w-4 text-teal-600" />
                    <span>
                      {isAr
                        ? `الإجراءات الخاصة باختصاص (${specialty.nameAr}) — يدوي + قوالب ذكية`
                        : `Special Procedures (${specialty.nameEn}) — Manual + Smart Templates`}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  <div className="space-y-2 md:col-span-6">
                    <label className="block text-xs font-bold text-clinic-ink">
                      {isAr
                        ? 'اسم الإجراء الخاص (اكتب حرفين مثل Lumb... أو أدخل يدوياً)'
                        : 'Procedure Name (Type 2+ chars e.g. Lumb... or manual)'}
                    </label>
                    <input
                      type="text"
                      value={procSearch}
                      onChange={(e) => setProcSearch(e.target.value)}
                      placeholder={
                        isAr
                          ? 'مثال: Lumbar Puncture, EEG, Endoscopy...'
                          : 'e.g. Lumbar Puncture, EEG, Endoscopy...'
                      }
                      className="logos-input w-full"
                    />

                    <div className="space-y-1 rounded-xl border border-clinic-border bg-clinic-subtle/60 p-2">
                      <div className="text-[10px] font-bold text-teal-600">
                        {isAr
                          ? 'قوالب الإجراءات الخاصة المقترحة:'
                          : 'Suggested Specialty Procedure Templates:'}
                      </div>
                      {procSuggestions.map((tpl, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setProcSearch(tpl.name);
                            setProcNotes(tpl.defaultNotes);
                          }}
                          className="block w-full rounded-lg px-2.5 py-1.5 text-start text-xs font-semibold text-clinic-ink hover:bg-teal-600/15"
                        >
                          {tpl.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between space-y-2 md:col-span-6">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-clinic-ink">
                        {isAr
                          ? 'تفاصيل وملاحظات تنفيذ الإجراء (Procedure Notes)'
                          : 'Procedure Technique & Notes'}
                      </label>
                      <textarea
                        rows={4}
                        value={procNotes}
                        onChange={(e) => setProcNotes(e.target.value)}
                        placeholder={
                          isAr
                            ? 'تفاصيل التعقيم، التخدير، النتائج الفورية، وعدم وجود مضاعفات...'
                            : 'Asepsis, anesthesia, findings, complications...'
                        }
                        className="logos-input w-full"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => addSpecialProcedure(procSearch, procNotes)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        {isAr
                          ? 'إضافة الإجراء الخاص لسجل الزيارة'
                          : 'Add Special Procedure to Visit'}
                      </span>
                    </button>
                  </div>
                </div>

                {(activeVisit.procedures || []).length > 0 && (
                  <div className="space-y-2 border-t border-clinic-border pt-3">
                    <div className="text-xs font-extrabold text-clinic-ink">
                      {isAr
                        ? 'الإجراءات الخاصة المنفذة في هذه الجلسة:'
                        : 'Recorded Procedures:'}
                    </div>
                    {activeVisit.procedures.map((proc) => (
                      <div
                        key={proc.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-teal-600/25 bg-teal-600/5 p-3 text-xs"
                      >
                        <div>
                          <div className="font-extrabold text-teal-800 dark:text-teal-200">
                            {proc.name}
                          </div>
                          {proc.notes && (
                            <p className="mt-1 text-clinic-secondary">
                              {proc.notes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveVisit((v) => ({
                              ...v,
                              procedures: v.procedures.filter(
                                (p) => p.id !== proc.id
                              ),
                            }))
                          }
                          className="text-rose-500 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeStage === 5 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
                  <SpellingSmartField
                    label={
                      isAr
                        ? 'التشخيص النهائي (Final Diagnosis)'
                        : 'Final Diagnosis'
                    }
                    value={activeVisit.diagnosis}
                    onChange={(val) =>
                      updateActiveVisit((v) => ({ ...v, diagnosis: val }))
                    }
                    templates={
                      specialty.diagnosesTemplates || [
                        'Migraine without aura',
                        'Tension-type headache',
                        'Essential Hypertension',
                        'Type 2 Diabetes Mellitus',
                      ]
                    }
                    placeholder={
                      isAr
                        ? 'اكتب التشخيص يدوياً أو اختر من القوالب الإملائية...'
                        : 'Enter diagnosis...'
                    }
                    lang={lang}
                  />
                </div>

                <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-clinic-ink">
                    <Pill className="h-4 w-4 text-teal-600" />
                    <span>
                      {isAr
                        ? 'الوصفة العلاجية (Electronic Prescription — Rx)'
                        : 'Electronic Prescription (Rx)'}
                    </span>
                  </div>

                  <form
                    onSubmit={handleAddPrescription}
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
                  >
                    <div className="relative sm:col-span-4">
                      <input
                        type="text"
                        dir="ltr"
                        value={drugName}
                        onChange={(e) => setDrugName(e.target.value)}
                        placeholder="Drug Name (e.g. Sumatriptan)"
                        className="logos-input w-full font-mono text-xs"
                      />
                      {drugSuggestions.length > 0 && (
                        <div className="absolute inset-x-0 z-30 mt-1 rounded-xl border border-teal-600/35 bg-clinic-card p-1 shadow-xl">
                          {drugSuggestions.map((m, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setDrugName(m.drugName);
                                setDrugDosage(m.dosage);
                                setDrugFreq(m.frequency);
                                setDrugDuration(m.duration);
                                setDrugInstructions(m.instructions || '');
                              }}
                              className="block w-full rounded-lg px-2.5 py-1.5 text-left font-mono text-xs hover:bg-teal-600/15"
                            >
                              <strong>{m.drugName}</strong> ({m.dosage})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <input
                      type="text"
                      dir="ltr"
                      value={drugDosage}
                      onChange={(e) => setDrugDosage(e.target.value)}
                      placeholder="Dose (50mg)"
                      className="logos-input font-mono text-xs sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={drugFreq}
                      onChange={(e) => setDrugFreq(e.target.value)}
                      placeholder="التكرار"
                      className="logos-input text-xs sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={drugDuration}
                      onChange={(e) => setDrugDuration(e.target.value)}
                      placeholder="المدة"
                      className="logos-input text-xs sm:col-span-2"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-teal-700 sm:col-span-2"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{isAr ? 'إضافة' : 'Add'}</span>
                    </button>
                  </form>

                  {(activeVisit.prescriptions || []).length > 0 && (
                    <div className="divide-y divide-clinic-border rounded-xl border border-clinic-border">
                      {activeVisit.prescriptions.map((rx, idx) => (
                        <div
                          key={rx.id}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-mono font-bold text-teal-600">
                              {idx + 1}. {rx.drugName}
                            </span>{' '}
                            <span className="font-mono text-clinic-secondary">
                              ({rx.dosage})
                            </span>{' '}
                            — <span>{rx.frequency}</span> •{' '}
                            <span>{rx.duration}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveVisit((v) => ({
                                ...v,
                                prescriptions: v.prescriptions.filter(
                                  (x) => x.id !== rx.id
                                ),
                              }))
                            }
                            className="text-rose-500 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-bold text-clinic-ink">
                      {isAr
                        ? 'الإرشادات الطبية والمتابعة (Clinical Advice)'
                        : 'Clinical Advice & Follow-Up'}
                    </label>
                    <textarea
                      rows={2}
                      value={activeVisit.clinicalAdvice}
                      onChange={(e) =>
                        updateActiveVisit((v) => ({
                          ...v,
                          clinicalAdvice: e.target.value,
                        }))
                      }
                      className="logos-input w-full text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPrintMode('prescription_only');
                        setPrintPreviewOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-teal-700"
                    >
                      <Printer className="h-4 w-4" />
                      <span>
                        {isAr ? 'طباعة الوصفة A5' : 'Print Prescription A5'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPrintMode('full_report_with_rx');
                        setPrintPreviewOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/40 bg-teal-600/10 px-4 py-2.5 text-xs font-extrabold text-teal-700 hover:bg-teal-600/20 dark:text-teal-300"
                    >
                      <FileText className="h-4 w-4" />
                      <span>
                        {isAr ? 'التقرير الشامل A4' : 'Full Report A4'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      updateActiveVisit((v) => ({ ...v, status: 'completed' }));
                      setSavedToast(true);
                      setTimeout(() => setSavedToast(false), 2500);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
                  >
                    <Save className="h-4 w-4" />
                    <span>
                      {savedToast
                        ? isAr
                          ? 'تم حفظ السجل ✓'
                          : 'Saved ✓'
                        : isAr
                        ? 'حفظ وإتمام الاستشارة'
                        : 'Save & Complete Visit'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* ================================================================
            قسم 2: طابور العيادة اليومي (Daily Queue & Booking Desk)
           ================================================================ */}
        {activeSection === 'queue' && (
          <ClinicBookingDesk
            clinicSettings={clinicSettings}
            patients={patients}
            visits={visits}
            onRegisterVisit={(newPat, newVis) => {
              setPatients((prev) => {
                const exists = prev.some((p) => p.id === newPat.id);
                const next = exists ? prev : [newPat, ...prev];
                localStorage.setItem(PATIENTS_KEY, JSON.stringify(next));
                return next;
              });
              setVisits((prev) => {
                const next = [...prev, newVis];
                localStorage.setItem(VISITS_KEY, JSON.stringify(next));
                return next;
              });
            }}
            onUpdateVisitStatus={(visId, status: QueueStatus) => {
              setVisits((prev) => {
                const next = prev.map((v) =>
                  v.id === visId ? { ...v, status } : v
                );
                localStorage.setItem(VISITS_KEY, JSON.stringify(next));
                return next;
              });
            }}
            onOpenConsultation={(vis) => {
              setActiveVisitId(vis.id);
              setActiveStage(1);
              setActiveSection('consultation');
            }}
            onDeleteVisit={(visId) => {
              setVisits((prev) => {
                const next = prev.filter((v) => v.id !== visId);
                localStorage.setItem(VISITS_KEY, JSON.stringify(next));
                return next;
              });
            }}
          />
        )}

        {/* ================================================================
            قسم 3: التشريح 3D فائق الدقة + طب الأطفال
           ================================================================ */}
        {activeSection === 'anatomy_or_pediatrics' && (
          <div className="space-y-5">
            {clinicSettings.specialtyId === 'pediatrics' && activeVisit ? (
              <PediatricsClinicalSuite
                lang={lang}
                patientName={activePatient.fullName}
                patientPhone={activePatient.phone}
                clinicName={clinicSettings.clinicName}
                pediatricsData={
                  activeVisit.pediatricsData || {
                    ageMonths: activePatient.age * 12,
                    weightKg: Number(activeVisit.vitalSigns?.weight) || 12,
                  }
                }
                onChangePediatricsData={(nextData: PediatricsVisitData) =>
                  updateActiveVisit((v) => ({ ...v, pediatricsData: nextData }))
                }
              />
            ) : null}

            <HighResAnatomy3DViewer
              modelType={specialty.anatomyModel || 'cardiac_heart'}
              language={lang}
              pins={activeVisit?.anatomySnapshots?.[0]?.pins || []}
              onPinsChange={(nextPins: AnatomicalPinMark[]) => {
                if (!activeVisit) return;
                updateActiveVisit((v) => ({
                  ...v,
                  anatomySnapshots: [
                    {
                      id: v.anatomySnapshots?.[0]?.id || `snap-${Date.now()}`,
                      modelType: specialty.anatomyModel || 'cardiac_heart',
                      imageDataUrl: v.anatomySnapshots?.[0]?.imageDataUrl || '',
                      pins: nextPins,
                      layerVisibility: {},
                      createdAt: new Date().toISOString(),
                    },
                  ],
                }));
              }}
              onCaptureSnapshot={(snap: AnatomySnapshot) =>
                updateActiveVisit((v) => ({
                  ...v,
                  anatomySnapshots: [snap, ...(v.anatomySnapshots || [])],
                }))
              }
            />
          </div>
        )}

        {/* ================================================================
            قسم 4: سجلات المرضى (Patients EMR Directory)
           ================================================================ */}
        {activeSection === 'patients' && (
          <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
            <h2 className="text-sm font-extrabold text-clinic-ink">
              {isAr
                ? `سجلات المرضى المحفوظة محلياً (${patients.length})`
                : `Local EMR Patients (${patients.length})`}
            </h2>
            <div className="divide-y divide-clinic-border">
              {patients.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-clinic-ink">{p.fullName}</div>
                    <div className="text-clinic-secondary">
                      {p.age} {isAr ? 'سنة' : 'yrs'} • {p.phone} •{' '}
                      {p.chronicDiseases.join(', ') ||
                        (isAr ? 'لا أمراض مزمنة' : 'No chronic diseases')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const patVisit = visits.find((v) => v.patientId === p.id);
                      if (patVisit) {
                        setActiveVisitId(patVisit.id);
                        setActiveSection('consultation');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 font-bold text-white hover:bg-teal-700"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>{isAr ? 'فتح الملف' : 'Open Record'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================================================================
            قسم 5: استوديو الطباعة (Print Studio)
           ================================================================ */}
        {activeSection === 'print_studio' && activeVisit && (
          <PrintDocumentStudio
            clinicSettings={clinicSettings}
            onUpdatePrintDesign={(design: PrintDocumentDesignConfig) =>
              handleSaveSettings({ ...clinicSettings, printDesign: design })
            }
            activeVisit={activeVisit}
            lang={lang}
          />
        )}

        {/* ================================================================
            قسم 6: التحليل المالي والأرباح (Financial Analytics)
           ================================================================ */}
        {activeSection === 'finance' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
              <div className="flex items-center gap-2.5">
                <BarChart3 className="h-5 w-5 text-teal-600" />
                <div>
                  <h2 className="text-sm font-extrabold text-clinic-ink">
                    {isAr
                      ? 'التحليل المالي والأرباح وصافي الدخل'
                      : 'Clinic Financial Analytics & Net Profit'}
                  </h2>
                  <p className="text-xs text-clinic-secondary">
                    {isAr
                      ? 'يتم استثناء زيارات (تحليل/أشعة فقط) تلقائياً من احتساب كشفيات المراجعين الجدد'
                      : 'Lab/Radiology-only visits are automatically excluded from consultation fees'}
                  </p>
                </div>
              </div>

              <div className="flex gap-1.5">
                {(
                  [
                    { id: '30d', label: isAr ? '30 يوم' : '30D' },
                    { id: '90d', label: isAr ? '90 يوم' : '90D' },
                    { id: '6m', label: isAr ? '6 أشهر' : '6M' },
                    { id: '1y', label: isAr ? 'سنة' : '1Y' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setFinancePreset(p.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      financePreset === p.id
                        ? 'bg-teal-600 text-white'
                        : 'bg-clinic-subtle text-clinic-secondary hover:text-clinic-ink'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="flex items-center justify-between text-xs text-clinic-secondary">
                  <span>{isAr ? 'إجمالي الإيرادات' : 'Total Revenue'}</span>
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                </div>
                <div className="mt-2 font-mono text-xl font-extrabold text-emerald-600">
                  {financeMetrics.totalRevenue.toLocaleString()} {currencyLabel}
                </div>
              </div>

              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="flex items-center justify-between text-xs text-clinic-secondary">
                  <span>{isAr ? 'إجمالي المصروفات' : 'Total Expenses'}</span>
                  <TrendingDown className="h-4 w-4 text-rose-500" />
                </div>
                <div className="mt-2 font-mono text-xl font-extrabold text-rose-600">
                  {financeMetrics.totalExpenses.toLocaleString()} {currencyLabel}
                </div>
              </div>

              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="flex items-center justify-between text-xs text-clinic-secondary">
                  <span>{isAr ? 'صافي الربح' : 'Net Profit'}</span>
                  <Wallet className="h-4 w-4 text-teal-600" />
                </div>
                <div className="mt-2 font-mono text-xl font-extrabold text-teal-600">
                  {financeMetrics.netProfit.toLocaleString()} {currencyLabel}
                </div>
              </div>

              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="text-xs text-clinic-secondary">
                  {isAr ? 'الكشفيات المحتسبة / الهامش' : 'Consultations / Margin'}
                </div>
                <div className="mt-2 font-mono text-xl font-extrabold text-clinic-ink">
                  {financeMetrics.totalConsultations}{' '}
                  <span className="text-xs font-bold text-teal-600">
                    ({financeMetrics.profitMargin}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
              <h3 className="mb-3 text-xs font-extrabold text-clinic-ink">
                {isAr ? 'تسجيل مصروف تشغيلي للعيادة' : 'Record Clinic Expense'}
              </h3>
              <form
                onSubmit={handleAddExpense}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
              >
                <input
                  type="text"
                  required
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  placeholder={
                    isAr ? 'بيان المصروف (مستلزمات، كهرباء، رواتب)...' : 'Expense title...'
                  }
                  className="logos-input sm:col-span-5"
                />
                <select
                  value={expenseCategory}
                  onChange={(e) =>
                    setExpenseCategory(
                      e.target.value as ClinicExpenseRecord['category']
                    )
                  }
                  className="logos-input sm:col-span-3"
                >
                  <option value="supplies">{isAr ? 'مستلزمات طبية' : 'Supplies'}</option>
                  <option value="staff">{isAr ? 'رواتب' : 'Staff'}</option>
                  <option value="rent">{isAr ? 'إيجار وفواتير' : 'Rent & Bills'}</option>
                  <option value="equipment">{isAr ? 'أجهزة وصيانة' : 'Equipment'}</option>
                  <option value="other">{isAr ? 'أخرى' : 'Other'}</option>
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  placeholder={isAr ? 'المبلغ' : 'Amount'}
                  className="logos-input font-mono sm:col-span-2"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 py-2 text-xs font-extrabold text-white hover:bg-teal-700 sm:col-span-2"
                >
                  {isAr ? '+ إضافة' : '+ Add'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ================================================================
            قسم 7: استيراد وتصدير البيانات (Backup & Legacy Import)
           ================================================================ */}
        {activeSection === 'import_legacy' && (
          <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
            <div className="flex items-center gap-2.5">
              <DatabaseBackup className="h-5 w-5 text-teal-600" />
              <div>
                <h2 className="text-sm font-extrabold text-clinic-ink">
                  {isAr
                    ? 'النسخ الاحتياطي واستيراد سجلات العيادة (JSON)'
                    : 'Clinic Backup & Legacy Data Import (JSON)'}
                </h2>
                <p className="text-xs text-clinic-secondary">
                  {isAr
                    ? 'تصدير نسخة كاملة من المرضى والزيارات والحسابات أو استيرادها لجهاز آخر'
                    : 'Export or restore complete local EMR patients, visits, and financial records'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700"
              >
                <Download className="h-4 w-4" />
                <span>
                  {isAr
                    ? 'تنزيل نسخة احتياطية كاملة (JSON)'
                    : 'Download Full Backup (JSON)'}
                </span>
              </button>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-clinic-border bg-clinic-subtle px-4 py-2.5 text-xs font-bold text-clinic-ink hover:border-teal-600">
                <Upload className="h-4 w-4 text-teal-600" />
                <span>
                  {isAr
                    ? 'استيراد ملف بيانات (JSON)'
                    : 'Import Backup File (JSON)'}
                </span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => handleImportBackup(e.target.files?.[0])}
                />
              </label>
            </div>

            {importStatus && (
              <div className="rounded-xl border border-teal-600/30 bg-teal-600/10 px-4 py-2.5 text-xs font-bold text-teal-700 dark:text-teal-300">
                {importStatus}
              </div>
            )}
          </div>
        )}

        {/* ================================================================
            قسم 8: إعدادات العيادة والاختصاص والشعار
           ================================================================ */}
        {activeSection === 'settings' && (
          <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
            <h2 className="text-sm font-extrabold text-clinic-ink">
              {isAr
                ? 'إعدادات العيادة والاختصاص الطبي والهوية البصرية'
                : 'Clinic, Medical Specialty & Visual Identity Settings'}
            </h2>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  {isAr ? 'اسم العيادة (عربي)' : 'Clinic Name (Arabic)'}
                </label>
                <input
                  type="text"
                  value={clinicSettings.clinicName}
                  onChange={(e) =>
                    handleSaveSettings({
                      ...clinicSettings,
                      clinicName: e.target.value,
                    })
                  }
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  {isAr ? 'اسم العيادة (إنكليزي)' : 'Clinic Name (English)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={clinicSettings.clinicNameEn || ''}
                  onChange={(e) =>
                    handleSaveSettings({
                      ...clinicSettings,
                      clinicNameEn: e.target.value,
                    })
                  }
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  {isAr ? 'اسم الطبيب (عربي)' : 'Doctor Name (Arabic)'}
                </label>
                <input
                  type="text"
                  value={clinicSettings.doctorName}
                  onChange={(e) =>
                    handleSaveSettings({
                      ...clinicSettings,
                      doctorName: e.target.value,
                    })
                  }
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  {isAr ? 'اسم الطبيب (إنكليزي)' : 'Doctor Name (English)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={clinicSettings.doctorNameEn || ''}
                  onChange={(e) =>
                    handleSaveSettings({
                      ...clinicSettings,
                      doctorNameEn: e.target.value,
                    })
                  }
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  {isAr
                    ? 'الاختصاص الطبي (يحدد القوالب والإجراءات ونموذج 3D)'
                    : 'Medical Specialty'}
                </label>
                <select
                  value={clinicSettings.specialtyId}
                  onChange={(e) =>
                    handleSaveSettings({
                      ...clinicSettings,
                      specialtyId: e.target.value as SpecialtyId,
                    })
                  }
                  className="logos-input w-full"
                >
                  {SPECIALTIES.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {isAr ? sp.nameAr : sp.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'سعر الكشفية الموحد' : 'Consultation Fee'}
                  </label>
                  <input
                    type="number"
                    value={clinicSettings.consultationFee}
                    onChange={(e) =>
                      handleSaveSettings({
                        ...clinicSettings,
                        consultationFee: Number(e.target.value) || 0,
                      })
                    }
                    className="logos-input w-full font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'العملة' : 'Currency'}
                  </label>
                  <select
                    value={clinicSettings.currency}
                    onChange={(e) =>
                      handleSaveSettings({
                        ...clinicSettings,
                        currency: e.target.value as 'IQD' | 'USD',
                      })
                    }
                    className="logos-input w-full"
                  >
                    <option value="IQD">IQD (د.ع)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  {isAr ? 'عنوان العيادة' : 'Clinic Address'}
                </label>
                <input
                  type="text"
                  value={clinicSettings.address}
                  onChange={(e) =>
                    handleSaveSettings({
                      ...clinicSettings,
                      address: e.target.value,
                    })
                  }
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  {isAr
                    ? 'رابط خرائط جوجل (لتقييمات المرضى بعد التعافي)'
                    : 'Google Maps Review URL'}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={clinicSettings.googleMapsUrl || ''}
                  onChange={(e) =>
                    handleSaveSettings({
                      ...clinicSettings,
                      googleMapsUrl: e.target.value,
                    })
                  }
                  placeholder="https://g.page/r/..."
                  className="logos-input w-full"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                  {isAr
                    ? 'شعار العيادة الخاص (يظهر في ترويسة الوصفات والتقارير)'
                    : 'Custom Clinic Logo (For Prescriptions & Reports)'}
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-clinic-border bg-clinic-subtle px-4 py-2 text-xs font-bold text-clinic-ink hover:border-teal-600">
                    <ImagePlus className="h-4 w-4 text-teal-600" />
                    <span>{isAr ? 'رفع صورة الشعار' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                    />
                  </label>
                  {clinicSettings.logoDataUrl && (
                    <div className="flex items-center gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/50 p-1.5">
                      <img
                        src={clinicSettings.logoDataUrl}
                        alt="Clinic Logo"
                        className="h-10 w-10 rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveSettings({
                            ...clinicSettings,
                            logoDataUrl: undefined,
                          })
                        }
                        className="rounded-lg px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-500/10"
                      >
                        {isAr ? 'إزالة' : 'Remove'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            المساعد الذكي العائم المتحرك (Always-On Animated AI Copilot)
           ================================================================ */}
        {activeVisit && (
          <DynamicClinicalCopilot
            lang={lang}
            specialtyId={clinicSettings.specialtyId}
            patient={activePatient}
            visit={activeVisit}
            onAddSuggestedDiagnostic={(cat, name) =>
              addDiagnosticOrder(cat, name)
            }
            onInsertClinicalText={(target, text) => {
              if (target === 'exam') {
                updateActiveVisit((v) => ({
                  ...v,
                  examinationFindings: `${v.examinationFindings}\n${text}`.trim(),
                }));
              } else if (target === 'diagnosis') {
                updateActiveVisit((v) => ({ ...v, diagnosis: text }));
              } else {
                updateActiveVisit((v) => ({
                  ...v,
                  clinicalAdvice: `${v.clinicalAdvice}\n${text}`.trim(),
                }));
              }
            }}
          />
        )}

        {/* النوافذ المنبثقة المساعدة */}
        <ClinicalCalculatorsModal
          isOpen={calcOpen}
          onClose={() => setCalcOpen(false)}
          specialtyId={clinicSettings.specialtyId}
          lang={lang}
          patientContext={{
            patientId: activePatient.id,
            age: activePatient.age,
            sex: activePatient.gender,
            weightKg: Number(activeVisit?.vitalSigns?.weight) || undefined,
          }}
          onInsertResultToNote={(summary) =>
            updateActiveVisit((v) => ({
              ...v,
              examinationFindings: `${v.examinationFindings}\n${summary}`.trim(),
            }))
          }
        />

        {activeVisit && (
          <>
            <PrescriptionPreviewModal
              isOpen={printPreviewOpen}
              onClose={() => setPrintPreviewOpen(false)}
              clinicSettings={clinicSettings}
              visit={activeVisit}
              initialMode={printMode}
            />

            <VoiceFullReportModal
              isOpen={voiceModalOpen}
              onClose={() => setVoiceModalOpen(false)}
              lang={lang}
              specialtyId={clinicSettings.specialtyId}
              specialtyNameAr={specialty.nameAr}
              specialtyNameEn={specialty.nameEn}
              clinicName={clinicSettings.clinicName}
              doctorName={clinicSettings.doctorName}
              patient={{
                id: activePatient.id,
                fullName: activePatient.fullName,
                age: activePatient.age,
                ageUnit: activePatient.ageUnit,
                gender: activePatient.gender,
                allergies: activePatient.allergies,
                chronicDiseases: activePatient.chronicDiseases,
                currentMedications: activePatient.currentMedications,
              }}
              currentVitals={{
                bp: activeVisit.vitalSigns?.bp || '',
                hr: activeVisit.vitalSigns?.hr || '',
                temp: activeVisit.vitalSigns?.temp || '',
                spo2: activeVisit.vitalSigns?.spo2 || '',
                rr: activeVisit.vitalSigns?.rr || '',
                rbs: activeVisit.vitalSigns?.rbs || '',
                weight: activeVisit.vitalSigns?.weight || '',
                height: '',
              }}
              onApplyFullReport={handleApplyVoiceReport}
            />
          </>
        )}
      </div>
    </LicenseGate>
  );
}
