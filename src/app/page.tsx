'use client';
import CleanPatientHeader from '@/components/patient/CleanPatientHeader';
import LiveClinicalCopilotWidget from '@/components/ai/LiveClinicalCopilotWidget';
import {
  MEDICAL_THEME_22_COLORS,
  applyMedicalThemeColor,
} from '@/data/medicalThemes';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Baby,
  Box,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  HeartPulse,
  Mic,
  MicOff,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Anatomy3DModelType,
  ClinicSettings,
  ClinicalVisit,
  MedicalThemeColorId,
  PatientRecord,
  PrintDocumentDesignConfig,
  PrintDocumentMode,
  QueueStatus,
  SpecialtyId,
  UiLanguage,
  WorkspaceSectionId,
} from '@/types/logos';
import { SPECIALTIES, getSpecialtyConfig } from '@/data/specialties';
import { searchClinicalCatalog } from '@/data/catalogExpansion';
import {
  StoredLicenseSession,
  getActiveStaffSession,
} from '@/lib/license-guard';
import LicenseGate from '@/components/LicenseGate';
import {
  LogosSplashScreen,
  MedicalThemeSync,
} from '@/components/LogosSplashAndTheme';
import PwaRegistrar from '@/components/PwaRegistrar';
import { ClinicBookingDesk } from '@/components/ClinicBookingDesk';
import { InteractiveAnatomyStudio } from '@/components/InteractiveAnatomyStudio';
import PediatricsClinicalSuite from '@/components/PediatricsClinicalSuite';
import ClinicalCalculatorsModal from '@/components/ClinicalCalculatorsModal';
import PrintDocumentStudio from '@/components/PrintDocumentStudio';
import { PrescriptionPreviewModal } from '@/components/PrescriptionPreviewModal';
import SuperAdminOwnerModal from '@/components/SuperAdminOwnerModal';

// ============================================================================
// مفاتيح التخزين المحلي الموحدة مع بقية مكونات المنظومة
// ============================================================================
const STORAGE_KEYS = {
  SETTINGS: 'logos_clinic_settings_v2',
  PATIENTS: 'logos_patients_v2',
  VISITS: 'logos_visits_v2',
  EXPENSES: 'logos_expenses_v2',
  LANG: 'logos_ui_lang',
} as const;

interface ClinicExpenseRecord {
  id: string;
  title: string;
  category: 'rent' | 'staff' | 'supplies' | 'utilities' | 'other';
  amount: number;
  date: string;
}

interface FinanceReportResult {
  periodLabel: string;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitMarginPercent: number;
  totalConsultationsCount: number;
  totalProceduresCount: number;
  averageRevenuePerPatient: number;
  series: Array<{
    dateLabel: string;
    revenue: number;
    expenses: number;
    netProfit: number;
    patientsCount: number;
  }>;
  topProcedures: Array<{
    name: string;
    count: number;
    revenue: number;
  }>;
  generatedByEngine: string;
}

const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  clinicName: 'عيادة LOGOS التخصصية',
  clinicNameEn: 'LOGOS Specialty Clinic',
  doctorTitle: 'د.',
  doctorTitleEn: 'Dr.',
  doctorName: 'أحمد العبيدي',
  doctorNameEn: 'Ahmed Al-Obaidi',
  specialtyId: 'internal_medicine',
  subSpecialty: '',
  licenseNumber: 'IQ-MED-2026',
  phone: '07700000000',
  city: 'بغداد',
  address: 'المنصور — شارع الأميرات',
  consultationFee: 25000,
  currency: 'IQD',
  language: 'ar',
  themeColorId: 'clinical_teal',
  slotDurationMinutes: 15,
  googleMapsUrl: 'https://g.page/r/logos-clinic-review',
  showHeaderOnPrint: true,
};

function createBlankVisit(
  specialtyId: SpecialtyId,
  patient?: PatientRecord,
  queueNumber = 1
): ClinicalVisit {
  const todayStr = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  return {
    id: `vis-${Date.now()}`,
    patientId: patient?.id || 'pat-walkin',
    patientName: patient?.fullName || 'مراجع جديد',
    patientAge: patient?.age ?? 32,
    patientGender: patient?.gender || 'male',
    patientPhone: patient?.phone || '07700000000',
    specialtyId,
    visitKind: 'consultation',
    queueNumber,
    status: 'in_consultation',
    visitDate: todayStr,
    feeCharged: 25000,
    chiefComplaint: '',
    historyOfPresentIllness: '',
    examinationFindings: '',
    diagnosis: '',
    vitalSigns: {
      bp: '',
      hr: '',
      temp: '',
      spo2: '',
      rr: '',
      rbs: '',
      weight: '',
    },
    procedures: [],
    diagnostics: [],
    prescriptions: [],
    clinicalAdvice: '',
    anatomyPins: [],
    anatomySnapshots: [],
    dentalChart: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

// ============================================================================
// محرك التحليل المالي الاحتياطي (يطابق مخرجات clinic_finance_engine.py تماماً)
// ============================================================================
function computeFinanceFallbackJs(payload: {
  visits: ClinicalVisit[];
  expenses: ClinicExpenseRecord[];
  preset: '30d' | '90d' | '6m' | '1y' | 'custom';
  startDate?: string;
  endDate?: string;
  consultationFee: number;
}): FinanceReportResult {
  const now = new Date();
  const endDt = payload.endDate ? new Date(payload.endDate) : now;
  const daysMap: Record<string, number> = {
    '30d': 30,
    '90d': 90,
    '6m': 180,
    '1y': 365,
  };
  const startDt =
    payload.preset === 'custom' && payload.startDate
      ? new Date(payload.startDate)
      : new Date(
          endDt.getTime() - (daysMap[payload.preset] || 30) * 24 * 60 * 60 * 1000
        );

  const startStr = startDt.toISOString().slice(0, 10);
  const endStr = endDt.toISOString().slice(0, 10);

  const buckets = new Map<
    string,
    { revenue: number; expenses: number; patientsCount: number }
  >();
  const procMap = new Map<string, { count: number; revenue: number }>();

  let totalRevenue = 0;
  let totalConsultations = 0;
  let totalProcedures = 0;

  for (const v of payload.visits) {
    if ((v.status as string) === 'cancelled' || (v.status as string) === 'no_show') {
      continue;
    }
    const vDate = (v.visitDate || '').slice(0, 10);
    if (vDate < startStr || vDate > endStr) continue;

    let procRev = 0;
    for (const p of v.procedures || []) {
      const fee = Number(p.fee || 0);
      procRev += fee;
      totalProcedures += 1;
      const key = p.name || 'إجراء طبي';
      const prev = procMap.get(key) || { count: 0, revenue: 0 };
      procMap.set(key, { count: prev.count + 1, revenue: prev.revenue + fee });
    }

    let visitRev = 0;
    let countable = false;
    if (v.visitKind === 'lab_radiology_only') {
      visitRev = procRev;
    } else {
      const consultRev =
        v.feeCharged !== undefined && v.feeCharged !== null
          ? Number(v.feeCharged)
          : v.visitKind === 'consultation'
          ? payload.consultationFee
          : 0;
      visitRev = consultRev + procRev;
      countable = true;
      totalConsultations += 1;
    }

    totalRevenue += visitRev;
    const bKey = vDate.slice(5); // MM-DD
    const b = buckets.get(bKey) || { revenue: 0, expenses: 0, patientsCount: 0 };
    b.revenue += visitRev;
    if (countable) b.patientsCount += 1;
    buckets.set(bKey, b);
  }

  let totalExpenses = 0;
  for (const exp of payload.expenses) {
    const eDate = (exp.date || '').slice(0, 10);
    if (eDate < startStr || eDate > endStr) continue;
    const amt = Number(exp.amount || 0);
    totalExpenses += amt;
    const bKey = eDate.slice(5);
    const b = buckets.get(bKey) || { revenue: 0, expenses: 0, patientsCount: 0 };
    b.expenses += amt;
    buckets.set(bKey, b);
  }

  const netProfit = totalRevenue - totalExpenses;
  const profitMarginPercent =
    totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : 0;
  const averageRevenuePerPatient =
    totalConsultations > 0 ? Math.round(totalRevenue / totalConsultations) : 0;

  const series = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateLabel, val]) => ({
      dateLabel,
      revenue: Math.round(val.revenue),
      expenses: Math.round(val.expenses),
      netProfit: Math.round(val.revenue - val.expenses),
      patientsCount: val.patientsCount,
    }));

  const topProcedures = Array.from(procMap.entries())
    .map(([name, val]) => ({
      name,
      count: val.count,
      revenue: Math.round(val.revenue),
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  return {
    periodLabel: `${startStr} → ${endStr}`,
    totalRevenue: Math.round(totalRevenue),
    totalExpenses: Math.round(totalExpenses),
    netProfit: Math.round(netProfit),
    profitMarginPercent,
    totalConsultationsCount: totalConsultations,
    totalProceduresCount: totalProcedures,
    averageRevenuePerPatient,
    series,
    topProcedures,
    generatedByEngine: 'typescript_local_engine',
  };
}

// ============================================================================
// المكون الداخلي لمساحة العمل بعد التحقق من الترخيص
// ============================================================================
function LogosClinicalWorkspace({
  licenseSession,
}: {
  licenseSession: StoredLicenseSession;
}) {
  const staffSession = useMemo(() => getActiveStaffSession(), []);
  const isReceptionRole = staffSession?.role === 'reception';

  const [lang, setLang] = useState<UiLanguage>('ar');
  const [activeSection, setActiveSection] = useState<WorkspaceSectionId>(
    isReceptionRole ? 'queue' : 'consultation'
  );

  // بيانات العيادة والمرضى والزيارات والمصاريف
  const [clinicSettings, setClinicSettings] = useState<ClinicSettings>(
    DEFAULT_CLINIC_SETTINGS
  );
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [visits, setVisits] = useState<ClinicalVisit[]>([]);
  const [expenses, setExpenses] = useState<ClinicExpenseRecord[]>([]);
  const [activeVisitId, setActiveVisitId] = useState<string>('');
  const [hydrated, setHydrated] = useState(false);

  // النوافذ المنبثقة
  const [calcModalOpen, setCalcModalOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<PrintDocumentMode>(
    'full_report_with_rx'
  );
  const [superAdminOpen, setSuperAdminOpen] = useState(false);

  // وضع التبويب الفرعي داخل قسم التشريح / طب الأطفال
  const [anatomyOrPedMode, setAnatomyOrPedMode] = useState<
    'anatomy' | 'pediatrics'
  >('anatomy');

  // حالات الإدخال الذكي في غرفة الفحص
  const [medQuery, setMedQuery] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medFreq, setMedFreq] = useState('مرتين يومياً');
  const [medDuration, setMedDuration] = useState('5 أيام');
  const [medInstructions, setMedInstructions] = useState('بعد الطعام');
  const [medDropdownOpen, setMedDropdownOpen] = useState(false);

  const [diagQuery, setDiagQuery] = useState('');
  const [diagType, setDiagType] = useState<'lab' | 'radiology'>('lab');
  const [diagDropdownOpen, setDiagDropdownOpen] = useState(false);

  const [procName, setProcName] = useState('');
  const [procFee, setProcFee] = useState('');

  // المدوّن الصوتي والذكاء السريري (/api/ai-scribe)
  const [scribeTranscript, setScribeTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isScribeLoading, setIsScribeLoading] = useState(false);
  const [scribeFeedback, setScribeFeedback] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  // حالة متابعة واتساب العلاجية (/api/whatsapp-recovery)
  const [waRecoveryBusy, setWaRecoveryBusy] = useState(false);
  const [waRecoveryBanner, setWaRecoveryBanner] = useState<string | null>(null);

  // حالة سجل المرضى EMR
  const [emrSearch, setEmrSearch] = useState('');
  const [selectedEmrPatientId, setSelectedEmrPatientId] = useState<string>('');
  const [newAllergyInput, setNewAllergyInput] = useState('');
  const [newChronicInput, setNewChronicInput] = useState('');

  // حالة التحليل المالي
  const [financePreset, setFinancePreset] = useState<
    '30d' | '90d' | '6m' | '1y' | 'custom'
  >('30d');
  const [financeReport, setFinanceReport] =
    useState<FinanceReportResult | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] =
    useState<ClinicExpenseRecord['category']>('supplies');

  // حالة الاستيراد والتصدير
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const isArabic = lang === 'ar';
  const currencyLabel = clinicSettings.currency === 'USD' ? '$' : 'د.ع';

  // 1. تحميل البيانات المحلية عند بدء التشغيل ومزامنتها مع جلسة الترخيص
  useEffect(() => {
    try {
      const savedLang = localStorage.getItem(
        STORAGE_KEYS.LANG
      ) as UiLanguage | null;
      if (savedLang === 'ar' || savedLang === 'en') {
        setLang(savedLang);
      }

      const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      let resolvedSettings: ClinicSettings = {
        ...DEFAULT_CLINIC_SETTINGS,
        clinicName: licenseSession.clinicName || DEFAULT_CLINIC_SETTINGS.clinicName,
        doctorName: licenseSession.doctorName || DEFAULT_CLINIC_SETTINGS.doctorName,
        specialtyId:
          (licenseSession.specialtyId as SpecialtyId) ||
          DEFAULT_CLINIC_SETTINGS.specialtyId,
      };
      if (rawSettings) {
        resolvedSettings = {
          ...resolvedSettings,
          ...(JSON.parse(rawSettings) as Partial<ClinicSettings>),
        };
      }
      setClinicSettings(resolvedSettings);
      if (resolvedSettings.specialtyId === 'pediatrics') {
        setAnatomyOrPedMode('pediatrics');
      }

      const rawPatients = localStorage.getItem(STORAGE_KEYS.PATIENTS);
      const parsedPatients: PatientRecord[] = rawPatients
        ? JSON.parse(rawPatients)
        : [];

      const rawVisits = localStorage.getItem(STORAGE_KEYS.VISITS);
      const parsedVisits: ClinicalVisit[] = rawVisits
        ? JSON.parse(rawVisits)
        : [];

      const rawExpenses = localStorage.getItem(STORAGE_KEYS.EXPENSES);
      const parsedExpenses: ClinicExpenseRecord[] = rawExpenses
        ? JSON.parse(rawExpenses)
        : [];

      if (parsedPatients.length === 0 && parsedVisits.length === 0) {
        const nowIso = new Date().toISOString();
        const demoPatient: PatientRecord = {
          id: 'pat-demo-1001',
          fileNumber: 'LC-1001',
          fullName: 'علي حسين الكاظمي',
          age: 38,
          ageUnit: 'years',
          gender: 'male',
          phone: '07712345678',
          allergies: ['Penicillin'],
          chronicDiseases: ['Hypertension'],
          pastSurgeries: [],
          currentMedications: ['Amlodipine 5mg'],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const demoVisit = createBlankVisit(
          resolvedSettings.specialtyId,
          demoPatient,
          1
        );
        demoVisit.feeCharged = resolvedSettings.consultationFee;
        setPatients([demoPatient]);
        setVisits([demoVisit]);
        setActiveVisitId(demoVisit.id);
        setSelectedEmrPatientId(demoPatient.id);
      } else {
        setPatients(parsedPatients);
        setVisits(parsedVisits);
        if (parsedVisits.length > 0) {
          const current =
            parsedVisits.find((v) => v.status === 'in_consultation') ||
            parsedVisits[0];
          setActiveVisitId(current.id);
        } else {
          const initialV = createBlankVisit(
            resolvedSettings.specialtyId,
            parsedPatients[0],
            1
          );
          setVisits([initialV]);
          setActiveVisitId(initialV.id);
        }
        if (parsedPatients.length > 0) {
          setSelectedEmrPatientId(parsedPatients[0].id);
        }
      }

      setExpenses(parsedExpenses);
    } catch {
      const fallbackVisit = createBlankVisit(DEFAULT_CLINIC_SETTINGS.specialtyId);
      setVisits([fallbackVisit]);
      setActiveVisitId(fallbackVisit.id);
    } finally {
      setHydrated(true);
    }
  }, [licenseSession]);

  // 2. حفظ التغييرات تلقائياً في localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify(clinicSettings)
      );
      localStorage.setItem(STORAGE_KEYS.PATIENTS, JSON.stringify(patients));
      localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(visits));
      localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(expenses));
    } catch {
      // ignore storage quota limits
    }
  }, [hydrated, clinicSettings, patients, visits, expenses]);

  // 3. الاستماع لأحداث القائمة الجانبية وتبديل اللغة في ClinicShell
  useEffect(() => {
    const onNavigateSection = (ev: Event) => {
      const target = (ev as CustomEvent<{ section?: WorkspaceSectionId }>)
        .detail?.section;
      if (!target) return;
      if (isReceptionRole && target !== 'queue' && target !== 'settings') {
        return;
      }
      setActiveSection(target);
    };

    const onLangChanged = (ev: Event) => {
      const nextLang = (ev as CustomEvent<{ lang?: UiLanguage }>).detail?.lang;
      if (nextLang === 'ar' || nextLang === 'en') {
        setLang(nextLang);
        setClinicSettings((prev) => ({ ...prev, language: nextLang }));
      }
    };

    window.addEventListener('logos:navigate-section', onNavigateSection);
    window.addEventListener('logos:lang-changed', onLangChanged);
    return () => {
      window.removeEventListener('logos:navigate-section', onNavigateSection);
      window.removeEventListener('logos:lang-changed', onLangChanged);
    };
  }, [isReceptionRole]);

  // الزيارة النشطة والمريض المرتبط بها
  const activeVisit = useMemo(() => {
    return (
      visits.find((v) => v.id === activeVisitId) ||
      visits[0] ||
      createBlankVisit(clinicSettings.specialtyId)
    );
  }, [visits, activeVisitId, clinicSettings.specialtyId]);

  const activePatient = useMemo(() => {
    return (
      patients.find((p) => p.id === activeVisit.patientId) ||
      patients.find((p) => p.fullName === activeVisit.patientName) ||
      null
    );
  }, [patients, activeVisit]);

  const specialtyConfig = useMemo(
    () => getSpecialtyConfig(clinicSettings.specialtyId),
    [clinicSettings.specialtyId]
  );

  // 4. بث الحالة الحالية إلى ClinicShell (الشريط العلوي والقائمة الجانبية)
  useEffect(() => {
    if (!hydrated) return;
    window.dispatchEvent(
      new CustomEvent('logos:workspace-state', {
        detail: {
          section: activeSection,
          patientLabel: activeVisit?.patientName
            ? `${activeVisit.patientName} (#${activeVisit.queueNumber})`
            : '',
          clinicName: clinicSettings.clinicName,
        },
      })
    );
  }, [
    hydrated,
    activeSection,
    activeVisit?.patientName,
    activeVisit?.queueNumber,
    clinicSettings.clinicName,
  ]);

  // دوال تحديث الحالة
  const updateClinicSettings = useCallback((patch: Partial<ClinicSettings>) => {
    setClinicSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.specialtyId === 'pediatrics') {
        setAnatomyOrPedMode('pediatrics');
      }
      return next;
    });
  }, []);

  const updateActiveVisit = useCallback(
    (patch: Partial<ClinicalVisit>) => {
      setVisits((prev) => {
        const exists = prev.some((v) => v.id === activeVisit.id);
        const nowIso = new Date().toISOString();
        if (!exists) {
          return [{ ...activeVisit, ...patch, updatedAt: nowIso }, ...prev];
        }
        return prev.map((v) =>
          v.id === activeVisit.id ? { ...v, ...patch, updatedAt: nowIso } : v
        );
      });
    },
    [activeVisit]
  );

  const showToast = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 2600);
  };

  // دوال مكتب الاستقبال والطابور (ClinicBookingDesk)
  const handleRegisterVisit = useCallback(
    (patient: PatientRecord, visit: ClinicalVisit) => {
      setPatients((prev) => {
        const exists = prev.some((p) => p.id === patient.id);
        return exists
          ? prev.map((p) => (p.id === patient.id ? patient : p))
          : [patient, ...prev];
      });
      setVisits((prev) => [visit, ...prev]);
      showToast(
        isArabic
          ? `تم تسجيل ${patient.fullName} في الطابور (#${visit.queueNumber})`
          : `Registered ${patient.fullName} in queue (#${visit.queueNumber})`
      );
    },
    [isArabic]
  );

  const handleUpdateVisitStatus = useCallback(
    (visitId: string, status: QueueStatus) => {
      setVisits((prev) =>
        prev.map((v) =>
          v.id === visitId
            ? { ...v, status, updatedAt: new Date().toISOString() }
            : v
        )
      );
    },
    []
  );

  const handleOpenConsultation = useCallback(
    (visit: ClinicalVisit) => {
      if (isReceptionRole) return;
      setActiveVisitId(visit.id);
      setActiveSection('consultation');
    },
    [isReceptionRole]
  );

  const handleDeleteVisit = useCallback((visitId: string) => {
    setVisits((prev) => prev.filter((v) => v.id !== visitId));
  }, []);

  // الاقتراحات الذكية للأدوية والتحاليل
  const medSuggestions = useMemo(() => {
    if (!medDropdownOpen || medQuery.trim().length < 2) return [];
    return searchClinicalCatalog({
      query: medQuery,
      category: 'medication',
      specialtyId: clinicSettings.specialtyId,
      limit: 6,
    });
  }, [medDropdownOpen, medQuery, clinicSettings.specialtyId]);

  const diagSuggestions = useMemo(() => {
    if (!diagDropdownOpen || diagQuery.trim().length < 2) return [];
    return searchClinicalCatalog({
      query: diagQuery,
      category: 'diagnostic',
      specialtyId: clinicSettings.specialtyId,
      limit: 6,
    });
  }, [diagDropdownOpen, diagQuery, clinicSettings.specialtyId]);

  // فحص السلامة الدوائية والحساسية (Clinical Safety Guard)
  const safetyWarnings = useMemo(() => {
    const warnings: string[] = [];
    const allergies = (activePatient?.allergies || []).map((a) =>
      a.toLowerCase()
    );
    const chronics = (activePatient?.chronicDiseases || []).map((c) =>
      c.toLowerCase()
    );
    const seenDrugs = new Set<string>();

    for (const rx of activeVisit.prescriptions || []) {
      const drugLower = `${rx.drugName} ${rx.genericName || ''}`.toLowerCase();
      const baseKey = rx.drugName.trim().toLowerCase();
      if (seenDrugs.has(baseKey)) {
        warnings.push(
          isArabic
            ? `تنبيه تكرار علاجي: الدواء (${rx.drugName}) مضاف أكثر من مرة في نفس الوصفة.`
            : `Duplicate therapy alert: ${rx.drugName} is listed more than once.`
        );
      }
      seenDrugs.add(baseKey);

      if (
        allergies.some((a) => a.includes('penicillin') || a.includes('بنسلين')) &&
        (drugLower.includes('amoxicillin') ||
          drugLower.includes('augmentin') ||
          drugLower.includes('ampicillin') ||
          drugLower.includes('penicillin'))
      ) {
        warnings.push(
          isArabic
            ? `تحذير حساسية خطير: المريض لديه حساسية مسجلة تجاه البنسلين والدواء (${rx.drugName}) ينتمي لنفس المجموعة!`
            : `CRITICAL ALLERGY ALERT: Patient has Penicillin allergy and ${rx.drugName} is a beta-lactam antibiotic!`
        );
      }

      if (
        (allergies.some((a) => a.includes('nsaid') || a.includes('aspirin')) ||
          chronics.some((c) => c.includes('asthma') || c.includes('ulcer'))) &&
        (drugLower.includes('ibuprofen') ||
          drugLower.includes('diclofenac') ||
          drugLower.includes('ketorolac') ||
          drugLower.includes('aspirin') ||
          drugLower.includes('naproxen'))
      ) {
        warnings.push(
          isArabic
            ? `تنبيه أمان سريري: (${rx.drugName}) من مضادات الالتهاب غير الستيرويدية (NSAID) — يرجى الحذر مع سجل المريض.`
            : `Clinical Caution: ${rx.drugName} (NSAID) requires caution given patient allergies/history.`
        );
      }
    }
    return warnings;
  }, [activeVisit.prescriptions, activePatient, isArabic]);

  // إضافة دواء / فحص / إجراء للزيارة النشطة
  const handleAddPrescription = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medQuery.trim()) return;
    const newRx = {
      id: `rx-${Date.now()}`,
      drugName: medQuery.trim(),
      dosage: medDosage.trim() || '1 tab',
      frequency: medFreq.trim() || 'مرتين يومياً',
      duration: medDuration.trim() || '5 أيام',
      instructions: medInstructions.trim() || undefined,
    };
    updateActiveVisit({
      prescriptions: [...(activeVisit.prescriptions || []), newRx],
    });
    setMedQuery('');
    setMedDosage('');
  };

  const handleAddDiagnostic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!diagQuery.trim()) return;
    const newDiag = {
      id: `diag-${Date.now()}`,
      type: diagType,
      name: diagQuery.trim(),
      urgency: 'routine' as const,
    };
    updateActiveVisit({
      diagnostics: [...(activeVisit.diagnostics || []), newDiag],
    });
    setDiagQuery('');
  };

  const handleAddProcedure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!procName.trim()) return;
    const newProc = {
      id: `proc-${Date.now()}`,
      name: procName.trim(),
      fee: Math.max(0, Number(procFee) || 0),
    };
    updateActiveVisit({
      procedures: [...(activeVisit.procedures || []), newProc],
    });
    setProcName('');
    setProcFee('');
  };

  // تشغيل الإملاء الصوتي والمدوّن الذكي (/api/ai-scribe)
  const toggleVoiceDictation = () => {
    if (isRecording) {
      recognitionRef.current?.stop?.();
      setIsRecording(false);
      return;
    }
    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition ||
          (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      setScribeFeedback(
        isArabic
          ? 'المتصفح لا يدعم الإملاء الصوتي المباشر — يمكنك كتابة الملاحظات السريرية في المربع أدناه وتحليلها بالذكاء الاصطناعي.'
          : 'Browser SpeechRecognition unavailable — type clinical notes below to structure with AI.'
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = isArabic ? 'ar-IQ' : 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalChunk += event.results[i][0].transcript + ' ';
        }
      }
      if (finalChunk) {
        setScribeTranscript((prev) => (prev + ' ' + finalChunk).trim());
      }
    };
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  };

  const handleRunAiScribe = async () => {
    if (!scribeTranscript.trim()) return;
    setIsScribeLoading(true);
    setScribeFeedback(null);
    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: scribeTranscript,
          specialtyId: clinicSettings.specialtyId,
          patient: {
            name: activeVisit.patientName,
            age: activeVisit.patientAge,
            gender: activeVisit.patientGender,
            allergies: activePatient?.allergies || [],
            chronicDiseases: activePatient?.chronicDiseases || [],
          },
          currentVitals: activeVisit.vitalSigns || {},
        }),
      });
      const json = await res.json();
      if (!json?.ok || !json?.report) {
        setScribeFeedback(
          json?.error ||
            (isArabic ? 'تعذر تحليل النص السريري.' : 'Failed to parse notes.')
        );
        return;
      }

      const r = json.report;
      const mappedRx = Array.isArray(r.prescriptions)
        ? r.prescriptions.map((m: any, idx: number) => ({
            id: `rx-ai-${Date.now()}-${idx}`,
            drugName: m.drugName || '',
            genericName: m.genericName,
            dosage: m.dosage || '1 tab',
            frequency: m.frequency || 'مرتين يومياً',
            duration: m.duration || '5 أيام',
            instructions: m.instructions,
          }))
        : [];

      const mappedDiag = Array.isArray(r.diagnostics)
        ? r.diagnostics.map((d: any, idx: number) => ({
            id: `diag-ai-${Date.now()}-${idx}`,
            type: d.type === 'radiology' ? ('radiology' as const) : ('lab' as const),
            name: d.name || '',
            urgency:
              d.urgency === 'urgent' ? ('urgent' as const) : ('routine' as const),
          }))
        : [];

      updateActiveVisit({
        chiefComplaint: r.chiefComplaint || activeVisit.chiefComplaint,
        historyOfPresentIllness:
          r.historyOfPresentIllness || activeVisit.historyOfPresentIllness,
        examinationFindings:
          r.examinationFindings || activeVisit.examinationFindings,
        diagnosis: r.diagnosis || activeVisit.diagnosis,
        clinicalAdvice: r.clinicalAdvice || activeVisit.clinicalAdvice,
        vitalSigns: {
          ...(activeVisit.vitalSigns || {}),
          ...(r.vitalSigns || {}),
        },
        prescriptions: [
          ...(activeVisit.prescriptions || []),
          ...mappedRx,
        ],
        diagnostics: [...(activeVisit.diagnostics || []), ...mappedDiag],
      });

      setScribeFeedback(
        isArabic
          ? `تم تفريغ التقرير الطبي وإضافة ${mappedRx.length} أدوية و ${mappedDiag.length} فحوصات بنجاح (${json.mode === 'ai_cloud' ? 'سحابي AI' : 'هيكلة محلية'}).`
          : `Clinical note structured (${mappedRx.length} meds, ${mappedDiag.length} diagnostics added).`
      );
    } catch {
      setScribeFeedback(
        isArabic
          ? 'خطأ في الاتصال بخدمة المدوّن الذكي.'
          : 'Network error calling AI Scribe.'
      );
    } finally {
      setIsScribeLoading(false);
    }
  };

  // إرسال رسالة متابعة علاجية عبر واتساب (/api/whatsapp-recovery)
  const handleSendRecoveryWhatsApp = async () => {
    setWaRecoveryBusy(true);
    setWaRecoveryBanner(null);
    try {
      const res = await fetch('/api/whatsapp-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_followup',
          visitId: activeVisit.id,
          clinicName: clinicSettings.clinicName,
          patientName: activeVisit.patientName,
          patientPhone: activeVisit.patientPhone,
          diagnosis: activeVisit.diagnosis || activeVisit.chiefComplaint,
          followUpDate:
            activeVisit.nextFollowUpDate ||
            new Date().toISOString().slice(0, 10),
          googleMapsUrl: clinicSettings.googleMapsUrl,
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        if (data.sentViaCloud) {
          setWaRecoveryBanner(
            isArabic
              ? 'تم إرسال رسالة المتابعة العلاجية مباشرة عبر WhatsApp Cloud API.'
              : 'Follow-up sent via WhatsApp Cloud API.'
          );
        } else if (data.fallbackWaUrl) {
          window.open(data.fallbackWaUrl, '_blank', 'noopener,noreferrer');
          setWaRecoveryBanner(
            isArabic
              ? 'تم فتح رابط واتساب الجاهز لإرسال رسالة الاطمئنان للمريض.'
              : 'Opened WhatsApp link for patient follow-up.'
          );
        }
      }
    } catch {
      setWaRecoveryBanner(
        isArabic ? 'تعذر إرسال رسالة المتابعة.' : 'Failed to send follow-up.'
      );
    } finally {
      setWaRecoveryBusy(false);
    }
  };

  // تشغيل محرك التحليل المالي (Pyodide Python + JS Fallback)
  const runFinanceAnalysis = useCallback(async () => {
    setFinanceLoading(true);
    const payloadObj = {
      visits,
      expenses,
      preset: financePreset,
      consultationFee: clinicSettings.consultationFee,
    };
    const payloadJson = JSON.stringify(payloadObj);

    try {
      const win = window as any;
      if (typeof win.loadPyodide === 'function') {
        if (!win.__logosPyodideInstance) {
          win.__logosPyodideInstance = await win.loadPyodide({
            indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/',
          });
          const pyCodeRes = await fetch('/py/clinic_finance_engine.py');
          const pyCode = await pyCodeRes.text();
          await win.__logosPyodideInstance.runPythonAsync(pyCode);
        }
        const pyodide = win.__logosPyodideInstance;
        pyodide.globals.set('__logos_payload', payloadJson);
        const rawOut: string = await pyodide.runPythonAsync(
          'analyze_clinic_finances(__logos_payload)'
        );
        const parsed = JSON.parse(rawOut) as FinanceReportResult;
        setFinanceReport(parsed);
        setFinanceLoading(false);
        return;
      }
    } catch {
      // Fallback to deterministic TS engine when offline
    }

    const fallback = computeFinanceFallbackJs(payloadObj);
    setFinanceReport(fallback);
    setFinanceLoading(false);
  }, [visits, expenses, financePreset, clinicSettings.consultationFee]);

  useEffect(() => {
    if (activeSection === 'finance') {
      void runFinanceAnalysis();
    }
  }, [activeSection, runFinanceAnalysis]);

  // استخراج ضغط الدم للآلات الحاسبة
  const parsedBp = useMemo(() => {
    const raw = activeVisit.vitalSigns?.bp || '';
    const parts = raw.split('/').map((n) => Number(n.trim()));
    return {
      sbp: parts[0] && !Number.isNaN(parts[0]) ? parts[0] : undefined,
      dbp: parts[1] && !Number.isNaN(parts[1]) ? parts[1] : undefined,
    };
  }, [activeVisit.vitalSigns?.bp]);

  const selectedEmrPatient = useMemo(
    () =>
      patients.find((p) => p.id === selectedEmrPatientId) || patients[0] || null,
    [patients, selectedEmrPatientId]
  );

  const filteredEmrPatients = useMemo(() => {
    const q = emrSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.phone.includes(q) ||
        p.fileNumber.toLowerCase().includes(q)
    );
  }, [patients, emrSearch]);

  // تصدير واستيراد البيانات
  const handleExportJsonBackup = () => {
    const bundle = {
      app: 'LOGOS_CLINIC',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      clinicSettings,
      patients,
      visits,
      expenses,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logos-clinic-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed.patients)) setPatients(parsed.patients);
        if (Array.isArray(parsed.visits)) setVisits(parsed.visits);
        if (Array.isArray(parsed.expenses)) setExpenses(parsed.expenses);
        if (parsed.clinicSettings) setClinicSettings(parsed.clinicSettings);
        setImportStatus(
          isArabic
            ? `تم استيراد النسخة الاحتياطية بنجاح (${parsed.patients?.length || 0} مريض و ${parsed.visits?.length || 0} زيارة).`
            : 'JSON backup restored successfully.'
        );
      } else {
        // استيراد CSV بسيط (الاسم، العمر، الجنس، الهاتف)
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const imported: PatientRecord[] = [];
        const nowIso = new Date().toISOString();
        lines.forEach((line, idx) => {
          if (idx === 0 && (line.includes('name') || line.includes('الاسم'))) {
            return;
          }
          const cols = line.split(',').map((c) => c.trim());
          if (!cols[0]) return;
          imported.push({
            id: `pat-imp-${Date.now()}-${idx}`,
            fileNumber: `LC-${2000 + patients.length + idx}`,
            fullName: cols[0],
            age: Number(cols[1]) || 30,
            ageUnit: 'years',
            gender:
              cols[2]?.toLowerCase().startsWith('f') || cols[2] === 'أنثى'
                ? 'female'
                : 'male',
            phone: cols[3] || '07700000000',
            allergies: [],
            chronicDiseases: [],
            pastSurgeries: [],
            currentMedications: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        });
        setPatients((prev) => [...imported, ...prev]);
        setImportStatus(
          isArabic
            ? `تم استيراد ${imported.length} سجل مريض من ملف CSV بنجاح.`
            : `Imported ${imported.length} patients from CSV.`
        );
      }
    } catch {
      setImportStatus(
        isArabic
          ? 'تعذر قراءة الملف. تأكد من سلامة صيغة JSON أو CSV.'
          : 'Failed to parse uploaded file.'
      );
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <MedicalThemeSync themeColorId={clinicSettings.themeColorId} />
      <LogosSplashScreen
        language={lang}
        themeColorId={clinicSettings.themeColorId}
      />
      <PwaRegistrar />

      {saveToast && (
        <div className="fixed bottom-5 start-5 z-50 flex items-center gap-2 rounded-2xl bg-teal-700 px-4 py-3 text-xs font-extrabold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* ====================================================================
          1. قسم غرفة الفحص والوصفة الطبية (CONSULTATION & Rx)
         ==================================================================== */}
      {activeSection === 'consultation' && !isReceptionRole && (
        <div className="space-y-4">
          {/* شريط المريض النشط والتنقل السريع بين مراجعي اليوم */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-600 text-sm font-black text-white">
                #{activeVisit.queueNumber}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeVisit.id}
                    onChange={(e) => setActiveVisitId(e.target.value)}
                    className="logos-input font-extrabold text-clinic-ink"
                    aria-label="اختيار المريض النشط"
                  >
                    {visits.map((v) => (
                      <option key={v.id} value={v.id}>
                        #{v.queueNumber} — {v.patientName} ({v.visitDate})
                      </option>
                    ))}
                  </select>
                  <span className="rounded-lg bg-clinic-subtle px-2.5 py-1 text-xs font-semibold text-clinic-secondary">
                    {activeVisit.patientAge} {isArabic ? 'سنة' : 'yrs'} •{' '}
                    {activeVisit.patientGender === 'male'
                      ? isArabic
                        ? 'ذكر'
                        : 'Male'
                      : isArabic
                      ? 'أنثى'
                      : 'Female'}
                  </span>
                </div>

                {/* شارات الحساسية والأمراض المزمنة */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {activePatient?.allergies?.length ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 font-bold text-rose-700 dark:text-rose-300">
                      <ShieldAlert className="h-3 w-3" />
                      {isArabic ? 'حساسية:' : 'Allergies:'}{' '}
                      {activePatient.allergies.join('، ')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      {isArabic ? 'لا توجد حساسية مسجلة' : 'NKDA'}
                    </span>
                  )}
                  {activePatient?.chronicDiseases?.map((cd, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300"
                    >
                      {cd}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* أزرار الأدوات السريرية والطباعة السريعة */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCalcModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600"
              >
                <Calculator className="h-4 w-4 text-teal-600" />
                <span>{isArabic ? 'الحاسبات السريرية' : 'Calculators'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('anatomy_or_pediatrics')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600"
              >
                <Box className="h-4 w-4 text-indigo-500" />
                <span>
                  {clinicSettings.specialtyId === 'pediatrics'
                    ? isArabic
                      ? 'مخطط الأطفال'
                      : 'Pediatrics Suite'
                    : isArabic
                    ? 'التشريح 3D'
                    : '3D Anatomy'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewMode('prescription_only');
                  setPreviewModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
              >
                <Printer className="h-4 w-4" />
                <span>{isArabic ? 'طباعة الوصفة A5' : 'Print Rx A5'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewMode('full_report_with_rx');
                  setPreviewModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/35 bg-teal-600/10 px-3.5 py-2 text-xs font-bold text-teal-700 transition hover:bg-teal-600/20 dark:text-teal-300"
              >
                <FileText className="h-4 w-4" />
                <span>{isArabic ? 'التقرير الشامل A4' : 'Full Report A4'}</span>
              </button>
            </div>
          </div>

          {/* شريط العلامات الحيوية (Vital Signs) */}
          <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-clinic-border bg-clinic-card p-3.5 shadow-clinical sm:grid-cols-4 lg:grid-cols-7">
            {[
              { key: 'bp', label: 'BP (mmHg)', placeholder: '120/80' },
              { key: 'hr', label: 'HR (bpm)', placeholder: '78' },
              { key: 'temp', label: 'Temp (°C)', placeholder: '37.0' },
              { key: 'spo2', label: 'SpO₂ (%)', placeholder: '98' },
              { key: 'rr', label: 'RR (/min)', placeholder: '16' },
              { key: 'rbs', label: 'RBS (mg/dL)', placeholder: '105' },
              { key: 'weight', label: 'Weight (kg)', placeholder: '72' },
            ].map((item) => (
              <div key={item.key}>
                <label className="mb-1 block font-mono text-[10px] font-bold text-clinic-secondary">
                  {item.label}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={
                    (activeVisit.vitalSigns as Record<string, string>)?.[
                      item.key
                    ] || ''
                  }
                  onChange={(e) =>
                    updateActiveVisit({
                      vitalSigns: {
                        ...(activeVisit.vitalSigns || {}),
                        [item.key]: e.target.value,
                      },
                    })
                  }
                  placeholder={item.placeholder}
                  className="logos-input w-full font-mono text-xs"
                />
              </div>
            ))}
          </div>

          {/* المدوّن الصوتي والذكاء السريري (/api/ai-scribe) */}
          <div className="rounded-2xl border border-teal-600/30 bg-gradient-to-l from-teal-600/5 to-clinic-card p-4 shadow-clinical">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal-600" />
                <h3 className="text-xs font-extrabold text-clinic-ink">
                  {isArabic
                    ? 'المدوّن السريري الذكي (LOGOS AI Scribe — إملاء صوتي أو نصي)'
                    : 'LOGOS AI Clinical Scribe (Voice & Text Structuring)'}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoiceDictation}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    isRecording
                      ? 'animate-pulse bg-rose-600 text-white'
                      : 'border border-clinic-border bg-clinic-card text-clinic-ink hover:border-teal-600'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" />
                      <span>{isArabic ? 'إيقاف التسجيل' : 'Stop Mic'}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 text-teal-600" />
                      <span>{isArabic ? 'إملاء صوتي' : 'Dictate'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isScribeLoading || !scribeTranscript.trim()}
                  onClick={handleRunAiScribe}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-teal-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {isScribeLoading
                      ? isArabic
                        ? 'جاري التحليل...'
                        : 'Structuring...'
                      : isArabic
                      ? 'تفريغ وتعبئة السجل تلقائياً'
                      : 'Auto-Fill Record'}
                  </span>
                </button>
              </div>
            </div>

            <textarea
              rows={2}
              value={scribeTranscript}
              onChange={(e) => setScribeTranscript(e.target.value)}
              placeholder={
                isArabic
                  ? 'تحدث أو اكتب ملخص الحالة باللهجة العراقية أو الإنجليزية الطبية (مثال: مريض يعاني من صداع وضغط مرتفع 160/95 منذ يومين، نطلب تحاليل وظائف كلى ونكتب علاج...)'
                  : 'Dictate or type clinical consultation notes...'
              }
              className="logos-input w-full text-xs"
            />
            {scribeFeedback && (
              <p className="mt-2 text-xs font-bold text-teal-700 dark:text-teal-300">
                {scribeFeedback}
              </p>
            )}
          </div>

          {/* شبكة الفحص السريري (يمين) والوصفة والفحوصات (يسار) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* العمود السريري: الشكوى، القصة، الفحص، التشخيص */}
            <div className="space-y-3.5 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical lg:col-span-6">
              <div className="flex items-center gap-2 border-b border-clinic-border pb-2.5">
                <Stethoscope className="h-4 w-4 text-teal-600" />
                <h3 className="text-sm font-extrabold text-clinic-ink">
                  {isArabic
                    ? 'التوثيق السريري والتشخيص'
                    : 'Clinical Assessment & Diagnosis'}
                </h3>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                  {isArabic ? 'الشكوى الرئيسية (Chief Complaint)' : 'Chief Complaint'}
                </label>
                <input
                  type="text"
                  value={activeVisit.chiefComplaint}
                  onChange={(e) =>
                    updateActiveVisit({ chiefComplaint: e.target.value })
                  }
                  placeholder={
                    isArabic ? 'الشكوى التي حضر لأجلها المريض...' : 'Chief complaint...'
                  }
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                  {isArabic
                    ? 'القصة المرضية (History of Present Illness)'
                    : 'History of Present Illness'}
                </label>
                <textarea
                  rows={2}
                  value={activeVisit.historyOfPresentIllness}
                  onChange={(e) =>
                    updateActiveVisit({
                      historyOfPresentIllness: e.target.value,
                    })
                  }
                  className="logos-input w-full"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-bold text-clinic-secondary">
                    {isArabic
                      ? 'نتائج الفحص السريري (Examination)'
                      : 'Examination Findings'}
                  </label>
                  {specialtyConfig.examinationTemplates?.[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveVisit({
                          examinationFindings:
                            specialtyConfig.examinationTemplates[0],
                        })
                      }
                      className="text-[11px] font-bold text-teal-600 hover:underline"
                    >
                      {isArabic ? '+ قالب فحص طبيعي' : '+ Normal Exam Template'}
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={activeVisit.examinationFindings}
                  onChange={(e) =>
                    updateActiveVisit({ examinationFindings: e.target.value })
                  }
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                  {isArabic ? 'التشخيص النهائي (Diagnosis)' : 'Clinical Diagnosis'}
                </label>
                <input
                  type="text"
                  value={activeVisit.diagnosis}
                  onChange={(e) =>
                    updateActiveVisit({ diagnosis: e.target.value })
                  }
                  placeholder={
                    specialtyConfig.diagnosesTemplates?.[0] ||
                    'Primary diagnosis...'
                  }
                  className="logos-input w-full font-bold"
                />
              </div>

              {/* الإجراءات والعمليات الجراحية / التداخلية */}
              <div className="border-t border-clinic-border pt-3">
                <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                  {isArabic
                    ? 'الإجراءات السريرية / التداخلية (تُحتسب في الإيرادات)'
                    : 'Clinical Procedures (Billed)'}
                </label>
                <form onSubmit={handleAddProcedure} className="flex gap-2">
                  <input
                    type="text"
                    value={procName}
                    onChange={(e) => setProcName(e.target.value)}
                    placeholder={
                      isArabic
                        ? 'اسم الإجراء (تخطيط قلب، سونار، جلسة ليزر...)'
                        : 'Procedure name...'
                    }
                    className="logos-input flex-1"
                  />
                  <input
                    type="number"
                    dir="ltr"
                    value={procFee}
                    onChange={(e) => setProcFee(e.target.value)}
                    placeholder={currencyLabel}
                    className="logos-input w-28 font-mono"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </form>

                {(activeVisit.procedures || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeVisit.procedures.map((p, idx) => (
                      <span
                        key={p.id || idx}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-clinic-border bg-clinic-subtle px-2.5 py-1 text-xs font-semibold"
                      >
                        <span>{p.name}</span>
                        <span className="font-mono text-teal-600">
                          {(p.fee || 0).toLocaleString()} {currencyLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveVisit({
                              procedures: activeVisit.procedures.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="text-rose-500"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* العمود العلاجي: الوصفة الطبية، التحاليل، المتابعة عبر واتساب */}
            <div className="space-y-3.5 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical lg:col-span-6">
              <div className="flex items-center justify-between border-b border-clinic-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Pill className="h-4 w-4 text-teal-600" />
                  <h3 className="text-sm font-extrabold text-clinic-ink">
                    {isArabic
                      ? 'الوصفة العلاجية والفحوصات (Rx & Orders)'
                      : 'Prescription & Diagnostic Orders'}
                  </h3>
                </div>
                <span className="font-serif text-lg font-black italic text-teal-600">
                  ℞
                </span>
              </div>

              {/* تنبيهات الأمان والحساسية الدوائية */}
              {safetyWarnings.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-bold text-rose-700 dark:text-rose-300">
                  {safetyWarnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* إضافة دواء للوصفة */}
              <form onSubmit={handleAddPrescription} className="space-y-2">
                <div className="relative">
                  <input
                    type="text"
                    dir="ltr"
                    value={medQuery}
                    onFocus={() => setMedDropdownOpen(true)}
                    onBlur={() =>
                      setTimeout(() => setMedDropdownOpen(false), 180)
                    }
                    onChange={(e) => {
                      setMedDropdownOpen(true);
                      setMedQuery(e.target.value);
                    }}
                    placeholder="Drug name (e.g. Azithromycin 500mg, Paracetamol...)"
                    className="logos-input w-full font-mono text-xs"
                  />
                  {medSuggestions.length > 0 && (
                    <div className="absolute inset-x-0 z-20 mt-1 max-h-40 overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1 shadow-lg">
                      {medSuggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setMedQuery(item.labelEn);
                            setMedDropdownOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-xs hover:bg-clinic-subtle"
                        >
                          <span className="font-mono font-bold text-clinic-ink">
                            {item.labelEn}
                          </span>
                          <span className="text-[11px] text-clinic-secondary">
                            {item.labelAr}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={medDosage}
                    onChange={(e) => setMedDosage(e.target.value)}
                    placeholder={isArabic ? 'الجرعة (حبة)' : 'Dosage'}
                    className="logos-input"
                  />
                  <input
                    type="text"
                    value={medFreq}
                    onChange={(e) => setMedFreq(e.target.value)}
                    placeholder={isArabic ? 'التكرار' : 'Frequency'}
                    className="logos-input"
                  />
                  <input
                    type="text"
                    value={medDuration}
                    onChange={(e) => setMedDuration(e.target.value)}
                    placeholder={isArabic ? 'المدة' : 'Duration'}
                    className="logos-input"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isArabic ? 'إضافة' : 'Add'}</span>
                  </button>
                </div>
              </form>

              {/* قائمة الأدوية المضافة */}
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {(activeVisit.prescriptions || []).map((rx, idx) => (
                  <div
                    key={rx.id}
                    className="flex items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-teal-600">
                        {idx + 1}.{' '}
                      </span>
                      <strong dir="ltr" className="font-mono text-clinic-ink">
                        {rx.drugName}
                      </strong>
                      <div className="text-[11px] text-clinic-secondary">
                        {rx.dosage} • {rx.frequency} • {rx.duration}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveVisit({
                          prescriptions: activeVisit.prescriptions.filter(
                            (item) => item.id !== rx.id
                          ),
                        })
                      }
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* طلبات التحاليل والأشعة */}
              <div className="border-t border-clinic-border pt-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-clinic-ink">
                  <FlaskConical className="h-3.5 w-3.5 text-amber-600" />
                  <span>
                    {isArabic
                      ? 'الفحوصات المختبرية والشعاعية'
                      : 'Lab & Radiology Orders'}
                  </span>
                </div>
                <form onSubmit={handleAddDiagnostic} className="relative flex gap-2">
                  <select
                    value={diagType}
                    onChange={(e) =>
                      setDiagType(e.target.value as 'lab' | 'radiology')
                    }
                    className="logos-input w-24"
                  >
                    <option value="lab">{isArabic ? 'مختبر' : 'Lab'}</option>
                    <option value="radiology">
                      {isArabic ? 'أشعة' : 'Imaging'}
                    </option>
                  </select>
                  <input
                    type="text"
                    value={diagQuery}
                    onFocus={() => setDiagDropdownOpen(true)}
                    onBlur={() =>
                      setTimeout(() => setDiagDropdownOpen(false), 180)
                    }
                    onChange={(e) => {
                      setDiagDropdownOpen(true);
                      setDiagQuery(e.target.value);
                    }}
                    placeholder="CBC, HbA1c, Chest X-Ray, Ultrasound..."
                    className="logos-input flex-1"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>

                  {diagSuggestions.length > 0 && (
                    <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-36 overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1 shadow-lg">
                      {diagSuggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setDiagQuery(item.labelEn);
                            setDiagDropdownOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-xs hover:bg-clinic-subtle"
                        >
                          <span className="font-bold">{item.labelEn}</span>
                          <span className="text-[11px] text-clinic-secondary">
                            {item.labelAr}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </form>

                {(activeVisit.diagnostics || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeVisit.diagnostics.map((d) => (
                      <span
                        key={d.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-clinic-border bg-clinic-subtle px-2.5 py-1 text-xs font-semibold"
                      >
                        <span className="uppercase text-amber-600">
                          [{d.type}]
                        </span>
                        <span>{d.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveVisit({
                              diagnostics: activeVisit.diagnostics.filter(
                                (item) => item.id !== d.id
                              ),
                            })
                          }
                          className="text-rose-500"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* التعليمات، موعد المراجعة، وإرسال المتابعة العلاجية عبر واتساب */}
              <div className="space-y-2 border-t border-clinic-border pt-3">
                <input
                  type="text"
                  value={activeVisit.clinicalAdvice}
                  onChange={(e) =>
                    updateActiveVisit({ clinicalAdvice: e.target.value })
                  }
                  placeholder={
                    isArabic
                      ? 'إرشادات للمريض (الغذاء، الراحة، علامات الخطر)...'
                      : 'Patient clinical instructions...'
                  }
                  className="logos-input w-full"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-clinic-secondary">
                      {isArabic ? 'المراجعة:' : 'Follow-up:'}
                    </span>
                    <input
                      type="date"
                      value={activeVisit.nextFollowUpDate || ''}
                      onChange={(e) =>
                        updateActiveVisit({ nextFollowUpDate: e.target.value })
                      }
                      className="logos-input text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={waRecoveryBusy}
                      onClick={handleSendRecoveryWhatsApp}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {isArabic
                          ? 'إرسال متابعة واتساب'
                          : 'WhatsApp Follow-Up'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        updateActiveVisit({ status: 'completed' });
                        showToast(
                          isArabic
                            ? 'تم حفظ الزيارة وإغلاق الاستشارة بنجاح.'
                            : 'Consultation saved & marked completed.'
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
                    >
                      <Check className="h-4 w-4" />
                      <span>{isArabic ? 'إنهاء وحفظ' : 'Complete Visit'}</span>
                    </button>
                  </div>
                </div>

                {waRecoveryBanner && (
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    {waRecoveryBanner}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          2. قسم طابور العيادة اليومي ومكتب الاستقبال (QUEUE & BOOKING)
         ==================================================================== */}
      {activeSection === 'queue' && (
        <ClinicBookingDesk
          clinicSettings={clinicSettings}
          patients={patients}
          visits={visits}
          onRegisterVisit={handleRegisterVisit}
          onUpdateVisitStatus={handleUpdateVisitStatus}
          onOpenConsultation={handleOpenConsultation}
          onDeleteVisit={handleDeleteVisit}
        />
      )}

      {/* ====================================================================
          3. قسم التشريح ثلاثي الأبعاد ومنظومة طب الأطفال (3D ANATOMY & PEDIATRICS)
         ==================================================================== */}
      {activeSection === 'anatomy_or_pediatrics' && !isReceptionRole && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clinic-border bg-clinic-card p-3 shadow-clinical">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAnatomyOrPedMode('anatomy')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  anatomyOrPedMode === 'anatomy'
                    ? 'bg-teal-600 text-white'
                    : 'bg-clinic-subtle text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                <Box className="h-4 w-4" />
                <span>
                  {isArabic
                    ? 'استوديو التشريح ثلاثي الأبعاد 3D'
                    : '3D Anatomy Studio'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAnatomyOrPedMode('pediatrics')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  anatomyOrPedMode === 'pediatrics'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-clinic-subtle text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                <Baby className="h-4 w-4" />
                <span>
                  {isArabic
                    ? 'منظومة طب الأطفال واللقاحات'
                    : 'Pediatrics & WHO Growth'}
                </span>
              </button>
            </div>

            <span className="text-xs font-semibold text-clinic-secondary">
              {isArabic ? 'المريض النشط:' : 'Active Patient:'}{' '}
              <strong className="text-clinic-ink">
                {activeVisit.patientName}
              </strong>
            </span>
          </div>

          {anatomyOrPedMode === 'anatomy' ? (
            <InteractiveAnatomyStudio
              specialtyId={clinicSettings.specialtyId}
              initialModelType={
                specialtyConfig.anatomyModel as Anatomy3DModelType
              }
              pins={activeVisit.anatomyPins || []}
              onChangePins={(pins) => updateActiveVisit({ anatomyPins: pins })}
              dentalChart={activeVisit.dentalChart || []}
              onChangeDentalChart={(dentalChart) =>
                updateActiveVisit({ dentalChart })
              }
              snapshots={activeVisit.anatomySnapshots || []}
              onCaptureSnapshot={(snap) => {
                updateActiveVisit({
                  anatomySnapshots: [
                    ...(activeVisit.anatomySnapshots || []),
                    snap,
                  ],
                });
                showToast(
                  isArabic
                    ? 'تم التقاط صورة التشريح وإرفاقها بالتقرير الطبي.'
                    : '3D snapshot attached to medical report.'
                );
              }}
              onDeleteSnapshot={(snapId) =>
                updateActiveVisit({
                  anatomySnapshots: (
                    activeVisit.anatomySnapshots || []
                  ).filter((s) => s.id !== snapId),
                })
              }
              patientName={activeVisit.patientName}
            />
          ) : (
            <PediatricsClinicalSuite
              lang={lang}
              patientName={activeVisit.patientName}
              patientPhone={activeVisit.patientPhone}
              pediatricsData={
                activeVisit.pediatricsData || {
                  ageMonths: (activeVisit.patientAge || 1) * 12,
                  weightKg: Number(activeVisit.vitalSigns?.weight) || 10,
                }
              }
              onChangePediatricsData={(pediatricsData) =>
                updateActiveVisit({ pediatricsData })
              }
              clinicName={clinicSettings.clinicName}
            />
          )}
        </div>
      )}

      {/* ====================================================================
          4. قسم سجلات المرضى الإلكترونية (PATIENTS EMR)
         ==================================================================== */}
      {activeSection === 'patients' && !isReceptionRole && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* قائمة المرضى */}
          <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-extrabold text-clinic-ink">
                <Users className="h-4 w-4 text-teal-600" />
                <span>
                  {isArabic
                    ? `سجلات المرضى (${patients.length})`
                    : `Patients EMR (${patients.length})`}
                </span>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-clinic-muted" />
              <input
                type="text"
                value={emrSearch}
                onChange={(e) => setEmrSearch(e.target.value)}
                placeholder={
                  isArabic
                    ? 'بحث بالاسم، رقم الملف، أو الهاتف...'
                    : 'Search by name, file #, or phone...'
                }
                className="logos-input w-full ps-9"
              />
            </div>

            <div className="max-h-[520px] space-y-2 overflow-y-auto">
              {filteredEmrPatients.map((pat) => {
                const selected = selectedEmrPatient?.id === pat.id;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => setSelectedEmrPatientId(pat.id)}
                    className={`w-full rounded-xl border p-3 text-start transition ${
                      selected
                        ? 'border-teal-600 bg-teal-600/10'
                        : 'border-clinic-border bg-clinic-subtle/50 hover:border-teal-600/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-clinic-ink">
                        {pat.fullName}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-teal-600">
                        {pat.fileNumber}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-clinic-secondary">
                      {pat.age} {isArabic ? 'سنة' : 'y'} • {pat.phone}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* تفاصيل الملف الطبي للمريض المختار */}
          <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical lg:col-span-7">
            {selectedEmrPatient ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-clinic-border pb-3">
                  <div>
                    <h3 className="text-base font-extrabold text-clinic-ink">
                      {selectedEmrPatient.fullName}
                    </h3>
                    <p className="text-xs text-clinic-secondary">
                      {selectedEmrPatient.fileNumber} •{' '}
                      {selectedEmrPatient.age} {isArabic ? 'سنة' : 'yrs'} •{' '}
                      {selectedEmrPatient.phone}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const nextNum = visits.length + 1;
                      const newV = createBlankVisit(
                        clinicSettings.specialtyId,
                        selectedEmrPatient,
                        nextNum
                      );
                      newV.feeCharged = clinicSettings.consultationFee;
                      setVisits((prev) => [newV, ...prev]);
                      setActiveVisitId(newV.id);
                      setActiveSection('consultation');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>
                      {isArabic ? 'فتح استشارة جديدة' : 'Start New Consultation'}
                    </span>
                  </button>
                </div>

                {/* الحساسية والأمراض المزمنة */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3">
                    <div className="mb-2 text-xs font-bold text-rose-600">
                      {isArabic ? 'الحساسية الدوائية والغذائية' : 'Allergies'}
                    </div>
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {selectedEmrPatient.allergies.map((a, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:text-rose-300"
                        >
                          <span>{a}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPatients((prev) =>
                                prev.map((p) =>
                                  p.id === selectedEmrPatient.id
                                    ? {
                                        ...p,
                                        allergies: p.allergies.filter(
                                          (_, i) => i !== idx
                                        ),
                                      }
                                    : p
                                )
                              )
                            }
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newAllergyInput}
                        onChange={(e) => setNewAllergyInput(e.target.value)}
                        placeholder="Penicillin, Sulfa..."
                        className="logos-input flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newAllergyInput.trim()) return;
                          setPatients((prev) =>
                            prev.map((p) =>
                              p.id === selectedEmrPatient.id
                                ? {
                                    ...p,
                                    allergies: [
                                      ...p.allergies,
                                      newAllergyInput.trim(),
                                    ],
                                  }
                                : p
                            )
                          );
                          setNewAllergyInput('');
                        }}
                        className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3">
                    <div className="mb-2 text-xs font-bold text-amber-600">
                      {isArabic ? 'الأمراض المزمنة' : 'Chronic Conditions'}
                    </div>
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {selectedEmrPatient.chronicDiseases.map((c, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300"
                        >
                          <span>{c}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPatients((prev) =>
                                prev.map((p) =>
                                  p.id === selectedEmrPatient.id
                                    ? {
                                        ...p,
                                        chronicDiseases:
                                          p.chronicDiseases.filter(
                                            (_, i) => i !== idx
                                          ),
                                      }
                                    : p
                                )
                              )
                            }
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newChronicInput}
                        onChange={(e) => setNewChronicInput(e.target.value)}
                        placeholder="Diabetes, Hypertension..."
                        className="logos-input flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newChronicInput.trim()) return;
                          setPatients((prev) =>
                            prev.map((p) =>
                              p.id === selectedEmrPatient.id
                                ? {
                                    ...p,
                                    chronicDiseases: [
                                      ...p.chronicDiseases,
                                      newChronicInput.trim(),
                                    ],
                                  }
                                : p
                            )
                          );
                          setNewChronicInput('');
                        }}
                        className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* سجل زيارات المريض */}
                <div>
                  <h4 className="mb-2 text-xs font-extrabold text-clinic-ink">
                    {isArabic
                      ? 'الزيارات السابقة والتقارير'
                      : 'Visit History Timeline'}
                  </h4>
                  <div className="space-y-2">
                    {visits
                      .filter((v) => v.patientId === selectedEmrPatient.id)
                      .map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/40 p-3 text-xs"
                        >
                          <div>
                            <div className="font-bold text-clinic-ink">
                              {v.visitDate} —{' '}
                              {v.diagnosis ||
                                v.chiefComplaint ||
                                (isArabic ? 'استشارة طبية' : 'Consultation')}
                            </div>
                            <div className="text-[11px] text-clinic-secondary">
                              {v.prescriptions.length}{' '}
                              {isArabic ? 'أدوية' : 'meds'} •{' '}
                              {v.diagnostics.length}{' '}
                              {isArabic ? 'فحوصات' : 'orders'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveVisitId(v.id);
                              setActiveSection('consultation');
                            }}
                            className="rounded-lg bg-teal-600/15 px-3 py-1.5 font-bold text-teal-700 hover:bg-teal-600/25 dark:text-teal-300"
                          >
                            {isArabic ? 'فتح الملف' : 'Open'}
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-clinic-secondary">
                {isArabic
                  ? 'اختر مريضاً من القائمة لعرض ملفه الطبي.'
                  : 'Select a patient from the list.'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          5. قسم استوديو الطباعة والوصفات (PRINT STUDIO)
         ==================================================================== */}
      {activeSection === 'print_studio' && !isReceptionRole && (
        <PrintDocumentStudio
          clinicSettings={clinicSettings}
          onUpdatePrintDesign={(printDesign: PrintDocumentDesignConfig) =>
            updateClinicSettings({ printDesign })
          }
          activeVisit={activeVisit}
          lang={lang}
          onRecordPrintAudit={() =>
            showToast(
              isArabic
                ? 'تم توثيق عملية الطباعة في سجل الزيارة.'
                : 'Print event recorded.'
            )
          }
        />
      )}

      {/* ====================================================================
          6. قسم التحليل المالي والأرباح (PYTHON / TS FINANCE ANALYTICS)
         ==================================================================== */}
      {activeSection === 'finance' && !isReceptionRole && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/15 text-teal-600">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-clinic-ink">
                  {isArabic
                    ? 'التحليل المالي وصافي أرباح العيادة'
                    : 'Clinic Financial & Profit Analytics'}
                </h2>
                <p className="text-[11px] text-clinic-secondary">
                  {financeReport?.periodLabel || ''} •{' '}
                  <span className="font-mono text-teal-600">
                    {financeReport?.generatedByEngine || 'engine'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: '30d', label: isArabic ? '30 يوم' : '30D' },
                  { id: '90d', label: isArabic ? '90 يوم' : '90D' },
                  { id: '6m', label: isArabic ? '6 أشهر' : '6M' },
                  { id: '1y', label: isArabic ? 'سنة' : '1Y' },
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
              <button
                type="button"
                onClick={() => void runFinanceAnalysis()}
                className="rounded-xl border border-clinic-border bg-clinic-subtle p-2 text-clinic-ink"
                title="Refresh"
              >
                <RefreshCw
                  className={`h-4 w-4 ${financeLoading ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>

          {financeReport && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="text-xs font-semibold text-clinic-secondary">
                    {isArabic ? 'إجمالي الإيرادات' : 'Total Revenue'}
                  </div>
                  <div className="mt-1 font-mono text-xl font-black text-teal-600">
                    {financeReport.totalRevenue.toLocaleString()}{' '}
                    {currencyLabel}
                  </div>
                </div>

                <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="text-xs font-semibold text-clinic-secondary">
                    {isArabic ? 'المصاريف التشغيلية' : 'Operating Expenses'}
                  </div>
                  <div className="mt-1 font-mono text-xl font-black text-rose-600">
                    {financeReport.totalExpenses.toLocaleString()}{' '}
                    {currencyLabel}
                  </div>
                </div>

                <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="text-xs font-semibold text-clinic-secondary">
                    {isArabic ? 'صافي الربح' : 'Net Profit'}
                  </div>
                  <div className="mt-1 font-mono text-xl font-black text-emerald-600">
                    {financeReport.netProfit.toLocaleString()} {currencyLabel}
                  </div>
                </div>

                <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="text-xs font-semibold text-clinic-secondary">
                    {isArabic
                      ? 'هامش الربح / الكشفيات'
                      : 'Margin / Consultations'}
                  </div>
                  <div className="mt-1 font-mono text-xl font-black text-indigo-600 dark:text-indigo-400">
                    {financeReport.profitMarginPercent}% •{' '}
                    {financeReport.totalConsultationsCount}
                  </div>
                </div>
              </div>

              {/* تسجيل المصاريف اليومية للعيادة */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical lg:col-span-5">
                  <h3 className="text-xs font-extrabold text-clinic-ink">
                    {isArabic
                      ? 'تسجيل مصروف تشغيلي جديد'
                      : 'Record Clinic Expense'}
                  </h3>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!expenseTitle.trim() || !expenseAmount) return;
                      const item: ClinicExpenseRecord = {
                        id: `exp-${Date.now()}`,
                        title: expenseTitle.trim(),
                        category: expenseCategory,
                        amount: Math.max(0, Number(expenseAmount) || 0),
                        date: new Date().toISOString().slice(0, 10),
                      };
                      setExpenses((prev) => [item, ...prev]);
                      setExpenseTitle('');
                      setExpenseAmount('');
                    }}
                    className="space-y-2.5"
                  >
                    <input
                      type="text"
                      required
                      value={expenseTitle}
                      onChange={(e) => setExpenseTitle(e.target.value)}
                      placeholder={
                        isArabic
                          ? 'بيان المصروف (مستلزمات، كهرباء، رواتب...)'
                          : 'Expense description...'
                      }
                      className="logos-input w-full"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={expenseCategory}
                        onChange={(e) =>
                          setExpenseCategory(
                            e.target.value as ClinicExpenseRecord['category']
                          )
                        }
                        className="logos-input"
                      >
                        <option value="supplies">
                          {isArabic ? 'مستلزمات طبية' : 'Supplies'}
                        </option>
                        <option value="staff">
                          {isArabic ? 'رواتب' : 'Staff'}
                        </option>
                        <option value="rent">
                          {isArabic ? 'إيجار' : 'Rent'}
                        </option>
                        <option value="utilities">
                          {isArabic ? 'خدمات' : 'Utilities'}
                        </option>
                      </select>
                      <input
                        type="number"
                        dir="ltr"
                        required
                        value={expenseAmount}
                        onChange={(e) => setExpenseAmount(e.target.value)}
                        placeholder={currencyLabel}
                        className="logos-input font-mono"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-teal-600 py-2 text-xs font-bold text-white hover:bg-teal-700"
                    >
                      {isArabic ? 'إضافة المصروف' : 'Add Expense'}
                    </button>
                  </form>
                </div>

                {/* أعلى الإجراءات إيراداً */}
                <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical lg:col-span-7">
                  <h3 className="text-xs font-extrabold text-clinic-ink">
                    {isArabic
                      ? 'أعلى الإجراءات والخدمات إيراداً'
                      : 'Top Revenue Generating Procedures'}
                  </h3>
                  {financeReport.topProcedures.length === 0 ? (
                    <p className="py-8 text-center text-xs text-clinic-secondary">
                      {isArabic
                        ? 'أضف إجراءات طبية داخل الاستشارات لعرض تحليلها هنا.'
                        : 'Add billed procedures in consultations to view analytics.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {financeReport.topProcedures.map((tp, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/50 px-3.5 py-2 text-xs"
                        >
                          <div>
                            <strong className="text-clinic-ink">{tp.name}</strong>
                            <span className="ms-2 text-[11px] text-clinic-secondary">
                              ({tp.count} {isArabic ? 'مرة' : 'times'})
                            </span>
                          </div>
                          <span className="font-mono font-extrabold text-teal-600">
                            {tp.revenue.toLocaleString()} {currencyLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ====================================================================
          7. قسم استيراد البيانات السابقة والنسخ الاحتياطي (IMPORT & BACKUP)
         ==================================================================== */}
      {activeSection === 'import_legacy' && !isReceptionRole && (
        <div className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-6 shadow-clinical">
          <div className="flex items-center gap-3 border-b border-clinic-border pb-3">
            <FileSpreadsheet className="h-6 w-6 text-teal-600" />
            <div>
              <h2 className="text-base font-extrabold text-clinic-ink">
                {isArabic
                  ? 'النسخ الاحتياطي واستيراد سجلات العيادة السابقة'
                  : 'Clinic Backup & Legacy Data Migration'}
              </h2>
              <p className="text-xs text-clinic-secondary">
                {isArabic
                  ? 'تصدير نسخة احتياطية كاملة بصيغة JSON أو استيراد قوائم المرضى من Excel / CSV'
                  : 'Export full JSON clinic backups or import patient spreadsheets (CSV)'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-teal-600/35 bg-teal-600/5 p-6 text-center transition hover:bg-teal-600/15"
            >
              <Download className="h-7 w-7 text-teal-600" />
              <span className="text-sm font-extrabold text-clinic-ink">
                {isArabic
                  ? 'تنزيل نسخة احتياطية شاملة (JSON)'
                  : 'Download Full JSON Backup'}
              </span>
              <span className="text-xs text-clinic-secondary">
                {patients.length} {isArabic ? 'مريض' : 'patients'} •{' '}
                {visits.length} {isArabic ? 'زيارة' : 'visits'}
              </span>
            </button>

            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-clinic-border bg-clinic-subtle/40 p-6 text-center transition hover:border-teal-600">
              <Upload className="h-7 w-7 text-indigo-500" />
              <span className="text-sm font-extrabold text-clinic-ink">
                {isArabic
                  ? 'رفع ملف بيانات (JSON أو CSV)'
                  : 'Upload Backup / CSV File'}
              </span>
              <span className="text-xs text-clinic-secondary">
                {isArabic
                  ? 'أعمدة CSV: الاسم، العمر، الجنس، الهاتف'
                  : 'CSV columns: Name, Age, Gender, Phone'}
              </span>
              <input
                type="file"
                accept=".json,.csv,text/csv,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
          </div>

          {importStatus && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-center text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {importStatus}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          8. قسم إعدادات العيادة والهوية والتخصص (CLINIC SETTINGS)
         ==================================================================== */}
      {activeSection === 'settings' && (
        <div className="mx-auto max-w-4xl space-y-5 rounded-2xl border border-clinic-border bg-clinic-card p-6 shadow-clinical">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-clinic-border pb-3">
            <div>
              <h2 className="text-base font-extrabold text-clinic-ink">
                {isArabic
                  ? 'إعدادات العيادة والاختصاص والهوية الطبية'
                  : 'Clinic Profile, Specialty & Visual Identity'}
              </h2>
              <p className="text-xs text-clinic-secondary">
                {isArabic
                  ? 'تظهر هذه البيانات تلقائياً في ترويسة الوصفات والتقارير الطبية'
                  : 'Automatically reflected across prescriptions and clinical reports'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSuperAdminOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600"
            >
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              <span>
                {isArabic ? 'إدارة التراخيص والمفاتيح' : 'License Manager'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'اسم العيادة (عربي)' : 'Clinic Name (Arabic)'}
              </label>
              <input
                type="text"
                value={clinicSettings.clinicName}
                onChange={(e) =>
                  updateClinicSettings({ clinicName: e.target.value })
                }
                className="logos-input w-full"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'اسم العيادة (إنجليزي)' : 'Clinic Name (English)'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={clinicSettings.clinicNameEn || ''}
                onChange={(e) =>
                  updateClinicSettings({ clinicNameEn: e.target.value })
                }
                className="logos-input w-full"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'اسم الطبيب (عربي)' : 'Doctor Name (Arabic)'}
              </label>
              <input
                type="text"
                value={clinicSettings.doctorName}
                onChange={(e) =>
                  updateClinicSettings({ doctorName: e.target.value })
                }
                className="logos-input w-full"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'اسم الطبيب (إنجليزي)' : 'Doctor Name (English)'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={clinicSettings.doctorNameEn || ''}
                onChange={(e) =>
                  updateClinicSettings({ doctorNameEn: e.target.value })
                }
                className="logos-input w-full"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'الاختصاص الطبي' : 'Medical Specialty'}
              </label>
              <select
                value={clinicSettings.specialtyId}
                onChange={(e) =>
                  updateClinicSettings({
                    specialtyId: e.target.value as SpecialtyId,
                  })
                }
                className="logos-input w-full"
              >
                {SPECIALTIES.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {isArabic ? sp.nameAr : sp.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'مبلغ الكشفية الموحد' : 'Consultation Fee'}
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  dir="ltr"
                  value={clinicSettings.consultationFee}
                  onChange={(e) =>
                    updateClinicSettings({
                      consultationFee: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="logos-input flex-1 font-mono"
                />
                <select
                  value={clinicSettings.currency}
                  onChange={(e) =>
                    updateClinicSettings({
                      currency: e.target.value as 'IQD' | 'USD',
                    })
                  }
                  className="logos-input w-24"
                >
                  <option value="IQD">IQD</option>
                  <option value="USD">USD</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'هاتف العيادة' : 'Clinic Phone'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={clinicSettings.phone}
                onChange={(e) =>
                  updateClinicSettings({ phone: e.target.value })
                }
                className="logos-input w-full"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'الهوية اللونية للمنظومة' : 'Medical Color Theme'}
              </label>
              <select
                value={clinicSettings.themeColorId || 'clinical_teal'}
                onChange={(e) =>
                  updateClinicSettings({
                    themeColorId: e.target.value as MedicalThemeColorId,
                  })
                }
                className="logos-input w-full"
              >
                <option value="clinical_teal">Clinical Teal (أخضر طبي)</option>
                <option value="cardiac_blue">Cardiac Blue (أزرق قلبي)</option>
                <option value="emerald_care">Emerald Care (زمردي)</option>
                <option value="royal_indigo">Royal Indigo (نيلي ملكي)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                {isArabic ? 'عنوان العيادة' : 'Clinic Address'}
              </label>
              <input
                type="text"
                value={clinicSettings.address}
                onChange={(e) =>
                  updateClinicSettings({ address: e.target.value })
                }
                className="logos-input w-full"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() =>
                showToast(
                  isArabic
                    ? 'تم حفظ إعدادات العيادة وتحديث الهوية بنجاح.'
                    : 'Clinic settings saved successfully.'
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700"
            >
              <Save className="h-4 w-4" />
              <span>{isArabic ? 'حفظ الإعدادات' : 'Save Settings'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          النوافذ المنبثقة المشتركة (Modals)
         ==================================================================== */}
      <ClinicalCalculatorsModal
        isOpen={calcModalOpen}
        onClose={() => setCalcModalOpen(false)}
        specialtyId={clinicSettings.specialtyId}
        lang={lang}
        patientContext={{
          patientId: activePatient?.id,
          age: activeVisit.patientAge,
          sex: activeVisit.patientGender,
          weightKg: Number(activeVisit.vitalSigns?.weight) || undefined,
          sbp: parsedBp.sbp,
          dbp: parsedBp.dbp,
          hr: Number(activeVisit.vitalSigns?.hr) || undefined,
        }}
        onInsertResultToNote={(summary) => {
          updateActiveVisit({
            examinationFindings: activeVisit.examinationFindings
              ? `${activeVisit.examinationFindings}\n${summary}`
              : summary,
          });
          showToast(
            isArabic
              ? 'تم إدراج نتيجة الحاسبة في ملاحظات الفحص.'
              : 'Calculator result inserted.'
          );
        }}
      />

      <PrescriptionPreviewModal
        isOpen={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        clinicSettings={clinicSettings}
        visit={activeVisit}
        initialMode={previewMode}
      />

      <SuperAdminOwnerModal
        isOpen={superAdminOpen}
        onClose={() => setSuperAdminOpen(false)}
        currentClinicName={clinicSettings.clinicName}
      />
    </div>
  );
}

// ============================================================================
// نقطة الدخول الرئيسية للصفحة محمية ببوابة التراخيص
// ============================================================================
export default function HomePage() {
  return (
    <LicenseGate>
      {(session) => <LogosClinicalWorkspace licenseSession={session} />}
    </LicenseGate>
  );
}
