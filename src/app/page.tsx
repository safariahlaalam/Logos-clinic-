'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Stethoscope,
  Plus,
  Trash2,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  UserPlus,
  Search,
  Activity,
  Pill,
  FlaskConical,
  Box,
  Baby,
  DollarSign,
  Upload,
  Save,
  Play,
  QrCode,
  FileText,
  BookOpenCheck,
  Palette,
  Eye,
} from 'lucide-react';
import HighResAnatomy3DViewer, {
  ANATOMY_MODEL_LABELS,
} from '@/components/HighResAnatomy3DViewer';
import {
  LogosBrandLogo,
  LogosSplashScreen,
  MedicalThemeSync,
} from '@/components/LogosSplashAndTheme';
import { SPECIALTIES, getSpecialtyById } from '@/data/specialties';
import {
  EXPANDED_CATALOG_STATS,
  searchClinicalCatalog,
} from '@/data/catalogExpansion';
import {
  Anatomy3DModelType,
  AnatomySnapshot,
  ClinicExpenseRecord,
  ClinicSettings,
  ClinicalVisit,
  CopilotClinicalAlert,
  DiagnosticOrderItem,
  MEDICAL_THEME_PALETTES,
  MedicalThemeColorId,
  PatientRecord,
  PrescriptionItem,
  ProcedureEntry,
  UiLanguage,
  WorkspaceSectionId,
  getMedicalThemePalette,
} from '@/types/logos';

const STORAGE_KEYS = {
  SETTINGS: 'logos_clinic_settings_v2',
  PATIENTS: 'logos_patients_v2',
  VISITS: 'logos_visits_v2',
  EXPENSES: 'logos_expenses_v2',
};

const DEFAULT_SETTINGS: ClinicSettings = {
  clinicName: 'عيادة LOGOS التخصصية',
  clinicNameEn: 'LOGOS Specialty Clinic',
  doctorName: 'د. سيف الدين الكاظمي',
  doctorNameEn: 'Dr. Saif Al-Kadhimi',
  doctorTitle: 'استشاري الطب السريري والتشخيص',
  doctorTitleEn: 'Consultant Specialist',
  specialtyId: 'cardiology',
  phone: '07701234567',
  address: 'بغداد - الكرادة',
  city: 'بغداد',
  currency: 'IQD',
  consultationFee: 25000,
  autoAttach3DToReport: true,
  showHeaderOnPrint: true,
  whatsappBookingEnabled: true,
  workingDays: [0, 1, 2, 3, 4, 6],
  shiftStart: '16:00',
  shiftEnd: '21:00',
  slotDurationMinutes: 15,
  language: 'ar',
  themeColorId: 'clinical_teal',
  clinicLogoDataUrl: '',
  doctorStampDataUrl: '',
  splashEnabled: true,
  copilotEnabled: true,
};

const SEED_PATIENTS: PatientRecord[] = [
  {
    id: 'pat-01',
    fileNumber: 'LG-1001',
    fullName: 'أحمد عبد الله الجبوري',
    age: 54,
    gender: 'male',
    phone: '07712345678',
    bloodGroup: 'O+',
    allergies: ['Penicillin'],
    chronicDiseases: ['Hypertension', 'Type 2 DM'],
    pastSurgeries: [],
    currentMedications: ['Metformin 1000mg'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pat-02',
    fileNumber: 'LG-1002',
    fullName: 'نور الهدى كريم',
    age: 29,
    gender: 'female',
    phone: '07809876543',
    bloodGroup: 'A+',
    isPregnant: true,
    allergies: [],
    chronicDiseases: [],
    pastSurgeries: [],
    currentMedications: ['Folic Acid 5mg'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function compressImageToPngDataUrl(
  file: File,
  maxWidth = 360,
  maxHeight = 360
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Image load error'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

function createEmptyVisit(
  patient: PatientRecord,
  specialtyId: string,
  queueNumber: number,
  fee: number
): ClinicalVisit {
  const now = new Date().toISOString();
  return {
    id: 'vis-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    patientId: patient.id,
    patientName: patient.fullName,
    patientAge: patient.age,
    patientGender: patient.gender,
    patientPhone: patient.phone,
    specialtyId,
    visitKind: 'consultation',
    queueNumber,
    status: 'in_consultation',
    visitDate: now.slice(0, 10),
    feeCharged: fee,
    chiefComplaint: '',
    historyOfPresentIllness: '',
    vitalSigns: { bp: '', hr: '', temp: '', spo2: '', weight: '', rbs: '' },
    examinationFindings: '',
    diagnosis: '',
    procedures: [],
    diagnostics: [],
    prescriptions: [],
    clinicalAdvice: '',
    anatomyPins: [],
    anatomySnapshots: [],
    createdAt: now,
    updatedAt: now,
  };
}

export default function UnifiedDoctorWorkspacePage() {
  const [mounted, setMounted] = useState(false);
  const [lang, setLang] = useState<UiLanguage>('ar');
  const [activeSection, setActiveSection] =
    useState<WorkspaceSectionId>('consultation');
  const [settings, setSettings] = useState<ClinicSettings>(DEFAULT_SETTINGS);
  const [patients, setPatients] = useState<PatientRecord[]>(SEED_PATIENTS);
  const [visits, setVisits] = useState<ClinicalVisit[]>([]);
  const [expenses, setExpenses] = useState<ClinicExpenseRecord[]>([]);
  const [activeVisitId, setActiveVisitId] = useState<string>('');
  const [newPatName, setNewPatName] = useState('');
  const [newPatAge, setNewPatAge] = useState('35');
  const [newPatGender, setNewPatGender] = useState<'male' | 'female'>('male');
  const [newPatPhone, setNewPatPhone] = useState('');
  const [newPatAllergies, setNewPatAllergies] = useState('');
  const [rxDrug, setRxDrug] = useState('');
  const [rxDose, setRxDose] = useState('');
  const [rxFreq, setRxFreq] = useState('مرتين يومياً');
  const [rxDur, setRxDur] = useState('7 أيام');
  const [rxNotes, setRxNotes] = useState('');
  const [diagType, setDiagType] = useState<'lab' | 'radiology' | 'pathology'>(
    'lab'
  );
  const [diagName, setDiagName] = useState('');
  const [focusedCatalogField, setFocusedCatalogField] = useState<
    'complaint' | 'diagnosis' | 'medication' | 'diagnostic' | null
  >(null);
  const [overrideModel, setOverrideModel] =
    useState<Anatomy3DModelType | null>(null);
  const [pedWeightKg, setPedWeightKg] = useState<number>(14);
  const [pedMgPerKg, setPedMgPerKg] = useState<number>(15);
  const [pedConcMgPer5Ml, setPedConcMgPer5Ml] = useState<number>(120);
  const [printPaper, setPrintPaper] = useState<'A5' | 'A4'>('A5');
  const [printIncludeFullReport, setPrintIncludeFullReport] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [importText, setImportText] = useState('');
  const [saveToast, setSaveToast] = useState(false);
  const [previewSplash, setPreviewSplash] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const savedLang = localStorage.getItem(
        'logos_ui_lang'
      ) as UiLanguage | null;
      if (savedLang === 'en' || savedLang === 'ar') setLang(savedLang);

      const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      const parsedSettings: ClinicSettings = rawSettings
        ? { ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) }
        : DEFAULT_SETTINGS;
      setSettings(parsedSettings);

      const rawPatients = localStorage.getItem(STORAGE_KEYS.PATIENTS);
      const parsedPatients = rawPatients ? JSON.parse(rawPatients) : null;
      const loadedPatients: PatientRecord[] =
        Array.isArray(parsedPatients) && parsedPatients.length > 0
          ? parsedPatients
          : SEED_PATIENTS;
      setPatients(loadedPatients);

      const rawVisits = localStorage.getItem(STORAGE_KEYS.VISITS);
      const parsedVisits = rawVisits ? JSON.parse(rawVisits) : null;
      let loadedVisits: ClinicalVisit[] = Array.isArray(parsedVisits)
        ? parsedVisits
        : [];
      if (loadedVisits.length === 0 && loadedPatients.length > 0) {
        const initialVisit = createEmptyVisit(
          loadedPatients[0],
          parsedSettings.specialtyId,
          1,
          parsedSettings.consultationFee
        );
        const queuedSecond: ClinicalVisit = {
          ...createEmptyVisit(
            loadedPatients[1] || loadedPatients[0],
            parsedSettings.specialtyId,
            2,
            parsedSettings.consultationFee
          ),
          status: 'waiting',
        };
        loadedVisits = [initialVisit, queuedSecond];
      }
      setVisits(loadedVisits);
      setActiveVisitId(loadedVisits[0]?.id || '');

      const rawExpenses = localStorage.getItem(STORAGE_KEYS.EXPENSES);
      const parsedExpenses = rawExpenses ? JSON.parse(rawExpenses) : null;
      if (Array.isArray(parsedExpenses)) setExpenses(parsedExpenses);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const onNav = (ev: Event) => {
      const sec = (ev as CustomEvent<{ section: WorkspaceSectionId }>).detail
        ?.section;
      if (sec) setActiveSection(sec);
    };
    const onLang = (ev: Event) => {
      const next = (ev as CustomEvent<{ lang: UiLanguage }>).detail?.lang;
      if (next) setLang(next);
    };
    window.addEventListener('logos:navigate-section', onNav);
    window.addEventListener('logos:lang-changed', onLang);
    return () => {
      window.removeEventListener('logos:navigate-section', onNav);
      window.removeEventListener('logos:lang-changed', onLang);
    };
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
      localStorage.setItem(STORAGE_KEYS.PATIENTS, JSON.stringify(patients));
      localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(visits));
      localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(expenses));
    } catch {
      // ignore
    }
  }, [mounted, settings, patients, visits, expenses]);

  const activeVisit = useMemo(
    () => visits.find((v) => v.id === activeVisitId) || visits[0] || null,
    [visits, activeVisitId]
  );

  const activePatient = useMemo(
    () => patients.find((p) => p.id === activeVisit?.patientId) || null,
    [patients, activeVisit]
  );

  useEffect(() => {
    if (!mounted) return;
    window.dispatchEvent(
      new CustomEvent('logos:workspace-state', {
        detail: {
          section: activeSection,
          clinicName: settings.clinicName,
          patientLabel: activeVisit
            ? activeVisit.patientName + ' (' + activeVisit.patientAge + 'y)'
            : '',
        },
      })
    );
  }, [mounted, activeSection, settings.clinicName, activeVisit]);

  const activeSpecialty = useMemo(
    () => getSpecialtyById(settings.specialtyId),
    [settings.specialtyId]
  );

  const activeThemePalette = useMemo(
    () => getMedicalThemePalette(settings.themeColorId),
    [settings.themeColorId]
  );

  const complaintSuggestions = useMemo(() => {
    if (focusedCatalogField !== 'complaint') return [];
    return searchClinicalCatalog({
      query: activeVisit?.chiefComplaint || '',
      category: 'complaint',
      specialtyId: settings.specialtyId,
      limit: 8,
    });
  }, [focusedCatalogField, activeVisit?.chiefComplaint, settings.specialtyId]);

  const diagnosisSuggestions = useMemo(() => {
    if (focusedCatalogField !== 'diagnosis') return [];
    return searchClinicalCatalog({
      query: activeVisit?.diagnosis || '',
      category: 'diagnosis',
      specialtyId: settings.specialtyId,
      limit: 8,
    });
  }, [focusedCatalogField, activeVisit?.diagnosis, settings.specialtyId]);

  const medicationSuggestions = useMemo(() => {
    if (focusedCatalogField !== 'medication') return [];
    return searchClinicalCatalog({
      query: rxDrug,
      category: 'medication',
      specialtyId: settings.specialtyId,
      limit: 8,
    });
  }, [focusedCatalogField, rxDrug, settings.specialtyId]);

  const diagnosticSuggestions = useMemo(() => {
    if (focusedCatalogField !== 'diagnostic') return [];
    return searchClinicalCatalog({
      query: diagName,
      category: diagType === 'radiology' ? 'radiology' : 'lab',
      specialtyId: settings.specialtyId,
      limit: 8,
    });
  }, [focusedCatalogField, diagName, diagType, settings.specialtyId]);

  const updateActiveVisit = (
    updater: (visit: ClinicalVisit) => ClinicalVisit
  ) => {
    if (!activeVisit) return;
    setVisits((prev) =>
      prev.map((v) =>
        v.id === activeVisit.id
          ? { ...updater(v), updatedAt: new Date().toISOString() }
          : v
      )
    );
  };

  const safetyAlerts = useMemo<CopilotClinicalAlert[]>(() => {
    if (!activeVisit || settings.copilotEnabled === false) return [];
    const alerts: CopilotClinicalAlert[] = [];
    const allergies = (activePatient?.allergies || [])
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);
    const seenDrugs = new Set<string>();

    activeVisit.prescriptions.forEach((rx) => {
      const drugLower = rx.drugName.trim().toLowerCase();
      if (
        allergies.some(
          (al) =>
            (al.includes('penicillin') &&
              (drugLower.includes('amoxicillin') ||
                drugLower.includes('ampicillin') ||
                drugLower.includes('augmentin'))) ||
            drugLower.includes(al)
        )
      ) {
        alerts.push({
          id: 'al-' + rx.id,
          category: 'allergy_conflict',
          severity: 'critical_red',
          titleAr: 'تحذير حساسية دوائية خطيرة',
          titleEn: 'Severe Drug Allergy Conflict',
          messageAr:
            'المريض لديه حساسية مسجلة (' +
            (activePatient?.allergies.join(', ') || '') +
            ') تتعارض مع ' +
            rx.drugName +
            '.',
          messageEn:
            'Patient has documented allergy (' +
            (activePatient?.allergies.join(', ') || '') +
            ') conflicting with ' +
            rx.drugName +
            '.',
          offendingItems: [rx.drugName],
        });
      }

      if (
        activePatient?.isPregnant &&
        (drugLower.includes('ibuprofen') ||
          drugLower.includes('doxycycline') ||
          drugLower.includes('atorvastatin') ||
          drugLower.includes('isotretinoin'))
      ) {
        alerts.push({
          id: 'preg-' + rx.id,
          category: 'pregnancy_lactation_risk',
          severity: 'critical_red',
          titleAr: 'مضاد استطباب أثناء الحمل',
          titleEn: 'Contraindicated in Pregnancy',
          messageAr:
            'الدواء (' +
            rx.drugName +
            ') غير آمن أثناء الحمل. يُنصح باختيار بديل آمن.',
          messageEn:
            rx.drugName +
            ' carries pregnancy risk. Select a pregnancy-safe alternative.',
          offendingItems: [rx.drugName],
        });
      }

      const baseName = drugLower.split(/\s+/)[0];
      if (baseName && seenDrugs.has(baseName)) {
        alerts.push({
          id: 'dup-' + rx.id,
          category: 'duplicate_therapy',
          severity: 'warning',
          titleAr: 'تكرار علاجي محتمل',
          titleEn: 'Duplicate Medication Entry',
          messageAr:
            'تم إدراج (' + rx.drugName + ') أكثر من مرة في نفس الوصفة.',
          messageEn:
            rx.drugName + ' appears multiple times in this prescription.',
          offendingItems: [rx.drugName],
        });
      }
      if (baseName) seenDrugs.add(baseName);
    });

    return alerts;
  }, [activeVisit, activePatient, settings.copilotEnabled]);

  const handleAddPrescription = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxDrug.trim()) return;
    const item: PrescriptionItem = {
      id: 'rx-' + Date.now(),
      drugName: rxDrug.trim(),
      dosage: rxDose.trim() || 'حسب الإرشاد',
      frequency: rxFreq.trim() || 'مرتين يومياً',
      duration: rxDur.trim() || '7 أيام',
      instructions: rxNotes.trim(),
    };
    updateActiveVisit((v) => ({
      ...v,
      prescriptions: [...v.prescriptions, item],
    }));
    setRxDrug('');
    setRxDose('');
    setRxNotes('');
    setFocusedCatalogField(null);
  };

  const handleAddDiagnostic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!diagName.trim()) return;
    const item: DiagnosticOrderItem = {
      id: 'diag-' + Date.now(),
      type: diagType,
      name: diagName.trim(),
      urgency: 'routine',
    };
    updateActiveVisit((v) => ({
      ...v,
      diagnostics: [...v.diagnostics, item],
    }));
    setDiagName('');
    setFocusedCatalogField(null);
  };

  const handleAddProcedure = (proc: {
    name: string;
    nameEn?: string;
    category: ProcedureEntry['category'];
    defaultFee?: number;
  }) => {
    const entry: ProcedureEntry = {
      id: 'proc-' + Date.now(),
      name: proc.name,
      nameEn: proc.nameEn,
      category: proc.category,
      fee: proc.defaultFee || 0,
    };
    updateActiveVisit((v) => ({
      ...v,
      procedures: [...v.procedures, entry],
    }));
  };

  const handleRegisterAndQueuePatient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatName.trim()) return;
    const patient: PatientRecord = {
      id: 'pat-' + Date.now(),
      fileNumber: 'LG-' + (1001 + patients.length),
      fullName: newPatName.trim(),
      age: Number(newPatAge) || 30,
      gender: newPatGender,
      phone: newPatPhone.trim() || '07700000000',
      allergies: newPatAllergies
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      chronicDiseases: [],
      pastSurgeries: [],
      currentMedications: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setPatients((prev) => [patient, ...prev]);
    const nextQueueNum = visits.length + 1;
    const visit = createEmptyVisit(
      patient,
      settings.specialtyId,
      nextQueueNum,
      settings.consultationFee
    );
    setVisits((prev) => [...prev, visit]);
    setActiveVisitId(visit.id);
    setActiveSection('consultation');
    setNewPatName('');
    setNewPatPhone('');
    setNewPatAllergies('');
  };

  const handleCompleteVisit = () => {
    updateActiveVisit((v) => ({ ...v, status: 'completed' }));
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const handleBrandImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'clinicLogoDataUrl' | 'doctorStampDataUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedDataUrl = await compressImageToPngDataUrl(file, 360, 360);
      setSettings((prev) => ({
        ...prev,
        [field]: compressedDataUrl,
      }));
    } catch {
      // ignore invalid image
    }
    e.target.value = '';
  };

  const isArabic = lang === 'ar';

  if (!mounted) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-clinic-secondary">
        {isArabic
          ? 'جاري تهيئة مساحة عمل الطبيب...'
          : 'Loading clinical workspace...'}
      </div>
    );
  }

  const current3DModel: Anatomy3DModelType =
    overrideModel ||
    (activeSpecialty.anatomyModel === 'none'
      ? 'cardiac_heart'
      : activeSpecialty.anatomyModel);

  const calculatedPedMg = Number((pedWeightKg * pedMgPerKg).toFixed(1));
  const calculatedPedMl =
    pedConcMgPer5Ml > 0
      ? Number(((calculatedPedMg / pedConcMgPer5Ml) * 5).toFixed(2))
      : 0;

  return (
    <div className="space-y-4">
      <MedicalThemeSync themeColorId={settings.themeColorId} />
      {(settings.splashEnabled !== false || previewSplash) && (
        <LogosSplashScreen
          language={lang}
          themeColorId={settings.themeColorId}
          forceShow={previewSplash}
          onFinished={() => setPreviewSplash(false)}
        />
      )}

      {activeSection === 'consultation' && activeVisit && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600/10 font-extrabold text-teal-700 dark:text-teal-300">
                #{activeVisit.queueNumber}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base font-extrabold text-clinic-ink">
                    {activeVisit.patientName}
                  </h1>
                  <span className="rounded-full bg-clinic-subtle px-2.5 py-0.5 text-xs font-semibold text-clinic-secondary">
                    {activeVisit.patientAge} {isArabic ? 'سنة' : 'yrs'} •{' '}
                    {activeVisit.patientGender === 'male'
                      ? isArabic
                        ? 'ذكر'
                        : 'Male'
                      : isArabic
                        ? 'أنثى'
                        : 'Female'}
                  </span>
                  {activePatient?.isPregnant && (
                    <span className="rounded-full bg-pink-500/15 px-2.5 py-0.5 text-[11px] font-bold text-pink-600 dark:text-pink-300">
                      {isArabic ? 'حامل' : 'Pregnant'}
                    </span>
                  )}
                  {(activePatient?.allergies || []).map((al) => (
                    <span
                      key={al}
                      className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300"
                    >
                      {isArabic ? 'حساسية: ' + al : 'Allergy: ' + al}
                    </span>
                  ))}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-clinic-secondary">
                  <span>
                    {isArabic ? activeSpecialty.nameAr : activeSpecialty.nameEn}{' '}
                    • {activeVisit.visitDate}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-600/10 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                    <BookOpenCheck className="h-3 w-3" />
                    {isArabic
                      ? `قاموس طبي نشط: ${EXPANDED_CATALOG_STATS.totalTerms.toLocaleString()}+ مصطلح`
                      : `Active Catalog: ${EXPANDED_CATALOG_STATS.totalTerms.toLocaleString()}+ terms`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSection('anatomy_or_pediatrics')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600/50"
              >
                <Box className="h-4 w-4 text-teal-600" />
                <span>{isArabic ? 'التشريح 3D' : '3D Anatomy'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('print_studio')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600/50"
              >
                <Printer className="h-4 w-4 text-indigo-500" />
                <span>{isArabic ? 'معاينة وطباعة' : 'Print Rx'}</span>
              </button>
              <button
                type="button"
                onClick={handleCompleteVisit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isArabic ? 'حفظ وإنهاء الزيارة' : 'Save & Complete'}</span>
              </button>
            </div>
          </div>

          {saveToast && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {isArabic
                ? 'تم حفظ السجل السريري والوصفة الطبية بنجاح.'
                : 'Clinical encounter and prescription saved successfully.'}
            </div>
          )}

          {safetyAlerts.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5">
              {safetyAlerts.map((alert) => (
                <div key={alert.id} className="flex items-start gap-2.5 text-xs">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <div className="font-extrabold text-rose-700 dark:text-rose-300">
                      {isArabic ? alert.titleAr : alert.titleEn}
                    </div>
                    <div className="text-rose-800/90 dark:text-rose-200">
                      {isArabic ? alert.messageAr : alert.messageEn}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="space-y-4 xl:col-span-6">
              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold text-clinic-ink">
                  <Activity className="h-4 w-4 text-teal-600" />
                  <span>
                    {isArabic ? 'العلامات الحيوية (Vitals)' : 'Vital Signs'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                  {[
                    { key: 'bp', label: 'BP', placeholder: '120/80' },
                    { key: 'hr', label: 'HR', placeholder: '78' },
                    { key: 'temp', label: 'Temp', placeholder: '37.0' },
                    { key: 'spo2', label: 'SpO2%', placeholder: '99' },
                    { key: 'weight', label: 'Wt (kg)', placeholder: '75' },
                    { key: 'rbs', label: 'RBS', placeholder: '105' },
                  ].map((vital) => (
                    <div key={vital.key}>
                      <label className="mb-1 block text-[10px] font-bold text-clinic-muted">
                        {vital.label}
                      </label>
                      <input
                        type="text"
                        placeholder={vital.placeholder}
                        value={
                          activeVisit.vitalSigns?.[
                            vital.key as keyof NonNullable<
                              ClinicalVisit['vitalSigns']
                            >
                          ] || ''
                        }
                        onChange={(e) =>
                          updateActiveVisit((v) => ({
                            ...v,
                            vitalSigns: {
                              ...v.vitalSigns,
                              [vital.key]: e.target.value,
                            },
                          }))
                        }
                        className="logos-input w-full text-center font-mono text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-clinic-ink">
                    {isArabic
                      ? 'التقييم السريري والتشخيص (إكمال تلقائي ذكي)'
                      : 'Clinical Assessment & Diagnosis (Smart Autocomplete)'}
                  </span>
                </div>

                <div className="relative">
                  <label className="mb-1 block text-[11px] font-semibold text-clinic-secondary">
                    {isArabic
                      ? 'الشكوى الرئيسية (Chief Complaint)'
                      : 'Chief Complaint'}
                  </label>
                  <input
                    type="text"
                    value={activeVisit.chiefComplaint}
                    onFocus={() => setFocusedCatalogField('complaint')}
                    onBlur={() =>
                      setTimeout(
                        () =>
                          setFocusedCatalogField((curr) =>
                            curr === 'complaint' ? null : curr
                          ),
                        180
                      )
                    }
                    onChange={(e) => {
                      setFocusedCatalogField('complaint');
                      updateActiveVisit((v) => ({
                        ...v,
                        chiefComplaint: e.target.value,
                      }));
                    }}
                    placeholder={
                      isArabic
                        ? 'ابدأ الكتابة للبحث الفوري في آلاف الشكاوى الطبية...'
                        : 'Start typing to search thousands of complaints...'
                    }
                    className="logos-input w-full"
                  />
                  {complaintSuggestions.length > 0 && (
                    <div className="absolute inset-x-0 z-20 mt-1 max-h-48 overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1 shadow-lg">
                      {complaintSuggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            const chosen = isArabic
                              ? item.labelAr
                              : item.labelEn;
                            updateActiveVisit((v) => ({
                              ...v,
                              chiefComplaint: v.chiefComplaint
                                ? v.chiefComplaint + '، ' + chosen
                                : chosen,
                            }));
                            setFocusedCatalogField(null);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-xs hover:bg-clinic-subtle"
                        >
                          <span className="font-semibold text-clinic-ink">
                            {isArabic ? item.labelAr : item.labelEn}
                          </span>
                          <span className="text-[10px] text-clinic-muted">
                            {isArabic ? item.labelEn : item.labelAr}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {(activeSpecialty.quickTemplates?.chiefComplaints || []).map(
                      (cc) => (
                        <button
                          key={cc}
                          type="button"
                          onClick={() =>
                            updateActiveVisit((v) => ({
                              ...v,
                              chiefComplaint: v.chiefComplaint
                                ? v.chiefComplaint + '، ' + cc
                                : cc,
                            }))
                          }
                          className="rounded-lg border border-clinic-border bg-clinic-subtle/70 px-2 py-0.5 text-[11px] text-clinic-secondary transition hover:border-teal-600/40 hover:text-clinic-ink"
                        >
                          + {cc}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-clinic-secondary">
                    {isArabic
                      ? 'الفحص السريري والموجودات (Examination)'
                      : 'Physical Examination'}
                  </label>
                  <textarea
                    rows={2}
                    value={activeVisit.examinationFindings}
                    onChange={(e) =>
                      updateActiveVisit((v) => ({
                        ...v,
                        examinationFindings: e.target.value,
                      }))
                    }
                    className="logos-input w-full"
                  />
                </div>

                <div className="relative">
                  <label className="mb-1 block text-[11px] font-semibold text-clinic-secondary">
                    {isArabic
                      ? 'التشخيص النهائي مع كود ICD-10'
                      : 'Diagnosis & ICD-10 Code'}
                  </label>
                  <input
                    type="text"
                    value={activeVisit.diagnosis}
                    onFocus={() => setFocusedCatalogField('diagnosis')}
                    onBlur={() =>
                      setTimeout(
                        () =>
                          setFocusedCatalogField((curr) =>
                            curr === 'diagnosis' ? null : curr
                          ),
                        180
                      )
                    }
                    onChange={(e) => {
                      setFocusedCatalogField('diagnosis');
                      updateActiveVisit((v) => ({
                        ...v,
                        diagnosis: e.target.value,
                      }));
                    }}
                    placeholder={
                      isArabic
                        ? 'ابحث بالاسم العربي، الإنجليزي، أو كود ICD-10...'
                        : 'Search diagnosis or ICD-10 code...'
                    }
                    className="logos-input w-full font-semibold"
                  />
                  {diagnosisSuggestions.length > 0 && (
                    <div className="absolute inset-x-0 z-20 mt-1 max-h-52 overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1 shadow-lg">
                      {diagnosisSuggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            updateActiveVisit((v) => ({
                              ...v,
                              diagnosis: item.labelEn,
                              icdCode: item.code,
                            }));
                            setFocusedCatalogField(null);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-xs hover:bg-clinic-subtle"
                        >
                          <span className="font-bold text-clinic-ink">
                            {item.labelEn}
                          </span>
                          <span className="text-[11px] text-teal-600">
                            {item.labelAr}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {(activeSpecialty.quickTemplates?.diagnoses || []).map(
                      (dx) => (
                        <button
                          key={dx}
                          type="button"
                          onClick={() =>
                            updateActiveVisit((v) => ({ ...v, diagnosis: dx }))
                          }
                          className="rounded-lg border border-clinic-border bg-clinic-subtle/70 px-2 py-0.5 text-[11px] text-clinic-secondary transition hover:border-teal-600/40 hover:text-clinic-ink"
                        >
                          {dx}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-clinic-ink">
                    {isArabic
                      ? 'الإجراءات والتداخلات السريرية'
                      : 'Clinical Procedures'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(activeSpecialty.defaultProcedures || []).map((proc) => (
                    <button
                      key={proc.name}
                      type="button"
                      onClick={() => handleAddProcedure(proc)}
                      className="inline-flex items-center gap-1 rounded-xl border border-clinic-border bg-clinic-subtle px-2.5 py-1 text-[11px] font-semibold text-clinic-ink transition hover:border-teal-600"
                    >
                      <Plus className="h-3 w-3 text-teal-600" />
                      <span>{proc.name}</span>
                    </button>
                  ))}
                </div>
                {activeVisit.procedures.length > 0 && (
                  <div className="space-y-1.5">
                    {activeVisit.procedures.map((proc) => (
                      <div
                        key={proc.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/60 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-clinic-ink">
                          {proc.name}
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            value={proc.fee || 0}
                            onChange={(e) => {
                              const nextFee = Number(e.target.value) || 0;
                              updateActiveVisit((v) => ({
                                ...v,
                                procedures: v.procedures.map((p) =>
                                  p.id === proc.id ? { ...p, fee: nextFee } : p
                                ),
                              }));
                            }}
                            className="logos-input w-24 py-1 text-left font-mono text-xs"
                          />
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
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4 xl:col-span-6">
              <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-clinic-ink">
                    <Pill className="h-4 w-4 text-teal-600" />
                    <span>
                      {isArabic
                        ? 'الوصفة الطبية الإلكترونية (Rx)'
                        : 'Electronic Prescription (Rx)'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-extrabold text-teal-600">
                    ℞ ({activeVisit.prescriptions.length})
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {(activeSpecialty.quickTemplates?.medications || []).map(
                    (med) => (
                      <button
                        key={med.drugName}
                        type="button"
                        onClick={() =>
                          updateActiveVisit((v) => ({
                            ...v,
                            prescriptions: [
                              ...v.prescriptions,
                              {
                                id:
                                  'rx-' +
                                  Date.now() +
                                  '-' +
                                  Math.floor(Math.random() * 1000),
                                ...med,
                              },
                            ],
                          }))
                        }
                        className="rounded-lg border border-teal-600/25 bg-teal-600/5 px-2 py-1 text-[11px] font-semibold text-teal-700 transition hover:bg-teal-600/15 dark:text-teal-300"
                      >
                        + {med.drugName} {med.dosage}
                      </button>
                    )
                  )}
                </div>

                <form
                  onSubmit={handleAddPrescription}
                  className="relative grid grid-cols-1 gap-2 sm:grid-cols-12"
                >
                  <div className="relative sm:col-span-5">
                    <input
                      type="text"
                      value={rxDrug}
                      onFocus={() => setFocusedCatalogField('medication')}
                      onBlur={() =>
                        setTimeout(
                          () =>
                            setFocusedCatalogField((curr) =>
                              curr === 'medication' ? null : curr
                            ),
                          180
                        )
                      }
                      onChange={(e) => {
                        setFocusedCatalogField('medication');
                        setRxDrug(e.target.value);
                      }}
                      placeholder={
                        isArabic
                          ? 'ابحث في دليل الأدوية (الاسم العلمي/التجاري)...'
                          : 'Search medication formulary...'
                      }
                      className="logos-input w-full"
                    />
                    {medicationSuggestions.length > 0 && (
                      <div className="absolute start-0 z-20 mt-1 max-h-52 w-full max-w-[90vw] overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1 shadow-lg sm:w-80">
                        {medicationSuggestions.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setRxDrug(item.labelEn || item.labelAr);
                              if (item.dosage) setRxDose(item.dosage);
                              if (item.frequency) setRxFreq(item.frequency);
                              if (item.duration) setRxDur(item.duration);
                              if (item.instructions)
                                setRxNotes(item.instructions);
                              setFocusedCatalogField(null);
                            }}
                            className="block w-full rounded-lg px-2.5 py-1.5 text-start text-xs hover:bg-clinic-subtle"
                          >
                            <div className="font-bold text-clinic-ink">
                              {item.labelEn}
                            </div>
                            <div className="text-[10px] text-teal-600">
                              {item.frequency} • {item.duration}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    value={rxDose}
                    onChange={(e) => setRxDose(e.target.value)}
                    placeholder={isArabic ? 'الجرعة (500mg)' : 'Dose'}
                    className="logos-input sm:col-span-2"
                  />
                  <input
                    type="text"
                    value={rxFreq}
                    onChange={(e) => setRxFreq(e.target.value)}
                    placeholder={isArabic ? 'التكرار' : 'Frequency'}
                    className="logos-input sm:col-span-3"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-700 sm:col-span-2"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{isArabic ? 'إضافة' : 'Add'}</span>
                  </button>
                  <input
                    type="text"
                    value={rxDur}
                    onChange={(e) => setRxDur(e.target.value)}
                    placeholder={isArabic ? 'المدة (7 أيام)' : 'Duration'}
                    className="logos-input sm:col-span-4"
                  />
                  <input
                    type="text"
                    value={rxNotes}
                    onChange={(e) => setRxNotes(e.target.value)}
                    placeholder={
                      isArabic
                        ? 'ملاحظات الاستخدام (بعد الطعام...)'
                        : 'Instructions'
                    }
                    className="logos-input sm:col-span-8"
                  />
                </form>

                <div className="space-y-2">
                  {activeVisit.prescriptions.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-clinic-border p-4 text-center text-xs text-clinic-muted">
                      {isArabic
                        ? 'لم تُضف أدوية بعد. أضف دواءً أعلاه أو اختر من القوالب السريعة.'
                        : 'No medications added yet.'}
                    </div>
                  ) : (
                    activeVisit.prescriptions.map((rx, idx) => (
                      <div
                        key={rx.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/60 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-clinic-ink">
                            {idx + 1}. {rx.drugName}{' '}
                            <span className="font-mono text-teal-600">
                              ({rx.dosage})
                            </span>
                          </div>
                          <div className="text-[11px] text-clinic-secondary">
                            {rx.frequency} • {rx.duration}
                            {rx.instructions ? ' — ' + rx.instructions : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveVisit((v) => ({
                              ...v,
                              prescriptions: v.prescriptions.filter(
                                (item) => item.id !== rx.id
                              ),
                            }))
                          }
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                <div className="flex items-center gap-2 text-xs font-bold text-clinic-ink">
                  <FlaskConical className="h-4 w-4 text-indigo-500" />
                  <span>
                    {isArabic
                      ? 'التحاليل المختبرية والأشعة'
                      : 'Laboratory & Radiology Orders'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {[
                    ...(activeSpecialty.quickTemplates?.labs || []).map(
                      (name) => ({
                        name,
                        type: 'lab' as const,
                      })
                    ),
                    ...(activeSpecialty.quickTemplates?.radiology || []).map(
                      (name) => ({
                        name,
                        type: 'radiology' as const,
                      })
                    ),
                  ].map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() =>
                        updateActiveVisit((v) => ({
                          ...v,
                          diagnostics: [
                            ...v.diagnostics,
                            {
                              id:
                                'diag-' +
                                Date.now() +
                                '-' +
                                Math.floor(Math.random() * 1000),
                              type: item.type,
                              name: item.name,
                              urgency: 'routine',
                            },
                          ],
                        }))
                      }
                      className="rounded-lg border border-clinic-border bg-clinic-subtle/70 px-2 py-0.5 text-[11px] text-clinic-secondary transition hover:border-indigo-500/40 hover:text-clinic-ink"
                    >
                      + {item.name}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleAddDiagnostic} className="relative flex gap-2">
                  <select
                    value={diagType}
                    onChange={(e) =>
                      setDiagType(
                        e.target.value as 'lab' | 'radiology' | 'pathology'
                      )
                    }
                    className="logos-input w-28"
                  >
                    <option value="lab">{isArabic ? 'مختبر' : 'Lab'}</option>
                    <option value="radiology">
                      {isArabic ? 'أشعة' : 'Radiology'}
                    </option>
                    <option value="pathology">
                      {isArabic ? 'نسيجي' : 'Pathology'}
                    </option>
                  </select>
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={diagName}
                      onFocus={() => setFocusedCatalogField('diagnostic')}
                      onBlur={() =>
                        setTimeout(
                          () =>
                            setFocusedCatalogField((curr) =>
                              curr === 'diagnostic' ? null : curr
                            ),
                          180
                        )
                      }
                      onChange={(e) => {
                        setFocusedCatalogField('diagnostic');
                        setDiagName(e.target.value);
                      }}
                      placeholder={
                        isArabic
                          ? 'ابحث في مئات التحاليل والأشعة...'
                          : 'Search labs & radiology catalog...'
                      }
                      className="logos-input w-full"
                    />
                    {diagnosticSuggestions.length > 0 && (
                      <div className="absolute inset-x-0 z-20 mt-1 max-h-48 overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1 shadow-lg">
                        {diagnosticSuggestions.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setDiagName(item.labelEn);
                              setFocusedCatalogField(null);
                            }}
                            className="block w-full rounded-lg px-2.5 py-1.5 text-start text-xs hover:bg-clinic-subtle"
                          >
                            <div className="font-bold text-clinic-ink">
                              {item.labelEn}
                            </div>
                            <div className="text-[10px] text-indigo-500">
                              {item.labelAr}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-700"
                  >
                    {isArabic ? 'طلب' : 'Order'}
                  </button>
                </form>

                {activeVisit.diagnostics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeVisit.diagnostics.map((d) => (
                      <span
                        key={d.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-clinic-border bg-clinic-subtle px-3 py-1 text-xs font-semibold text-clinic-ink"
                      >
                        <span>{d.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveVisit((v) => ({
                              ...v,
                              diagnostics: v.diagnostics.filter(
                                (item) => item.id !== d.id
                              ),
                            }))
                          }
                          className="text-rose-500 hover:text-rose-600"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-clinic-secondary">
                    {isArabic
                      ? 'التوصيات وموعد المراجعة'
                      : 'Clinical Advice & Follow-Up'}
                  </label>
                  <input
                    type="text"
                    value={activeVisit.clinicalAdvice}
                    onChange={(e) =>
                      updateActiveVisit((v) => ({
                        ...v,
                        clinicalAdvice: e.target.value,
                      }))
                    }
                    placeholder={
                      isArabic
                        ? 'مثال: المراجعة بعد أسبوع مع نتائج التحاليل...'
                        : 'Follow up in 1 week with results...'
                    }
                    className="logos-input w-full"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'anatomy_or_pediatrics' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-teal-600" />
              <div>
                <h2 className="text-sm font-extrabold text-clinic-ink">
                  {isArabic
                    ? 'استوديو التشريح ثلاثي الأبعاد عالي الدقة (HD PBR)'
                    : 'High-Resolution 3D Anatomy Studio'}
                </h2>
                <p className="text-xs text-clinic-secondary">
                  {isArabic
                    ? 'تدوير حر 360°، إخفاء الطبقات، وتثبيت العلامات السريرية وإرفاقها بالتقرير'
                    : '360° inspection, layer toggles, clinical pinning & HD report snapshots'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={current3DModel}
                onChange={(e) =>
                  setOverrideModel(e.target.value as Anatomy3DModelType)
                }
                className="logos-input text-xs font-bold"
              >
                {Object.entries(ANATOMY_MODEL_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {isArabic ? label.ar : label.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <HighResAnatomy3DViewer
            modelType={current3DModel}
            language={lang}
            pins={activeVisit?.anatomyPins || []}
            onPinsChange={(nextPins) =>
              updateActiveVisit((v) => ({ ...v, anatomyPins: nextPins }))
            }
            onCaptureSnapshot={(snap: AnatomySnapshot) =>
              updateActiveVisit((v) => ({
                ...v,
                anatomySnapshots: [...(v.anatomySnapshots || []), snap],
              }))
            }
          />

          <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-clinic-ink">
              <Baby className="h-4 w-4 text-pink-500" />
              <span>
                {isArabic
                  ? 'حاسبة جرعات الأطفال الدقيقة حسب الوزن (mg/kg → mL)'
                  : 'Pediatric Weight-Based Dose Calculator'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-clinic-secondary">
                  {isArabic ? 'وزن الطفل (كغم)' : 'Weight (kg)'}
                </label>
                <input
                  type="number"
                  value={pedWeightKg}
                  onChange={(e) => setPedWeightKg(Number(e.target.value) || 0)}
                  className="logos-input w-full font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-clinic-secondary">
                  {isArabic ? 'الجرعة (mg/kg)' : 'Dose (mg/kg)'}
                </label>
                <input
                  type="number"
                  value={pedMgPerKg}
                  onChange={(e) => setPedMgPerKg(Number(e.target.value) || 0)}
                  className="logos-input w-full font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-clinic-secondary">
                  {isArabic ? 'تركيز الشراب (mg / 5ml)' : 'Suspension (mg / 5ml)'}
                </label>
                <input
                  type="number"
                  value={pedConcMgPer5Ml}
                  onChange={(e) =>
                    setPedConcMgPer5Ml(Number(e.target.value) || 0)
                  }
                  className="logos-input w-full font-mono"
                />
              </div>
              <div className="flex flex-col justify-center rounded-xl bg-teal-600/10 px-4 py-2">
                <span className="text-[11px] font-semibold text-clinic-secondary">
                  {isArabic ? 'الجرعة المحسوبة:' : 'Calculated Dose:'}
                </span>
                <span className="font-mono text-sm font-extrabold text-teal-700 dark:text-teal-300">
                  {calculatedPedMg} mg ({calculatedPedMl} mL)
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'queue' && (
        <div className="space-y-4">
          <form
            onSubmit={handleRegisterAndQueuePatient}
            className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical"
          >
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-clinic-ink">
              <UserPlus className="h-4 w-4 text-teal-600" />
              <span>
                {isArabic
                  ? 'تسجيل مراجع جديد وإدخاله للطابور'
                  : 'Register & Queue Patient'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
              <input
                type="text"
                required
                value={newPatName}
                onChange={(e) => setNewPatName(e.target.value)}
                placeholder={isArabic ? 'الاسم الكامل للمريض' : 'Full Name'}
                className="logos-input sm:col-span-2"
              />
              <input
                type="number"
                value={newPatAge}
                onChange={(e) => setNewPatAge(e.target.value)}
                placeholder={isArabic ? 'العمر' : 'Age'}
                className="logos-input"
              />
              <select
                value={newPatGender}
                onChange={(e) =>
                  setNewPatGender(e.target.value as 'male' | 'female')
                }
                className="logos-input"
              >
                <option value="male">{isArabic ? 'ذكر' : 'Male'}</option>
                <option value="female">{isArabic ? 'أنثى' : 'Female'}</option>
              </select>
              <input
                type="text"
                value={newPatPhone}
                onChange={(e) => setNewPatPhone(e.target.value)}
                placeholder={isArabic ? 'رقم الهاتف' : 'Phone'}
                className="logos-input"
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
              >
                {isArabic ? 'إضافة وبدء الفحص' : 'Add & Consult'}
              </button>
              <input
                type="text"
                value={newPatAllergies}
                onChange={(e) => setNewPatAllergies(e.target.value)}
                placeholder={
                  isArabic
                    ? 'الحساسية الدوائية (اختياري، مفصولة بفاصلة مثل: Penicillin)'
                    : 'Allergies (optional, comma-separated e.g. Penicillin)'
                }
                className="logos-input sm:col-span-6"
              />
            </div>
          </form>

          <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <h2 className="mb-3 text-sm font-extrabold text-clinic-ink">
              {isArabic ? 'قائمة الانتظار اليومية' : 'Today’s Clinic Queue'} (
              {visits.length})
            </h2>
            <div className="space-y-2">
              {visits.map((v) => {
                const statusBadgeClasses = [
                  'rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                  v.status === 'completed'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                ].join(' ');
                return (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600/15 font-extrabold text-teal-700 dark:text-teal-300">
                        #{v.queueNumber}
                      </span>
                      <div>
                        <div className="font-bold text-clinic-ink">
                          {v.patientName} ({v.patientAge}{' '}
                          {isArabic ? 'سنة' : 'yrs'})
                        </div>
                        <div className="text-[11px] text-clinic-secondary">
                          {v.patientPhone} •{' '}
                          {v.diagnosis ||
                            (isArabic ? 'بانتظار الفحص' : 'Awaiting exam')}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={statusBadgeClasses}>
                        {v.status === 'completed'
                          ? isArabic
                            ? 'مكتمل'
                            : 'Completed'
                          : isArabic
                            ? 'في الانتظار / الفحص'
                            : 'Active'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveVisitId(v.id);
                          setActiveSection('consultation');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-teal-700"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isArabic ? 'فتح الملف' : 'Open'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'patients' && (
        <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold text-clinic-ink">
              {isArabic
                ? 'سجلات المرضى الإلكترونية (EMR)'
                : 'Patients EMR Directory'}
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-clinic-muted" />
              <input
                type="text"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder={
                  isArabic ? 'بحث بالاسم أو الهاتف...' : 'Search patient...'
                }
                className="logos-input w-full ps-9"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {patients
              .filter((p) =>
                [p.fullName, p.phone, p.fileNumber]
                  .join(' ')
                  .toLowerCase()
                  .includes(patientSearch.toLowerCase())
              )
              .map((pat) => (
                <div
                  key={pat.id}
                  className="flex items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-clinic-ink">
                      {pat.fullName}{' '}
                      <span className="font-mono text-[11px] text-teal-600">
                        [{pat.fileNumber}]
                      </span>
                    </div>
                    <div className="mt-0.5 text-clinic-secondary">
                      {pat.age} {isArabic ? 'سنة' : 'yrs'} • {pat.phone}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const existing = visits.find(
                        (v) =>
                          v.patientId === pat.id && v.status !== 'completed'
                      );
                      if (existing) {
                        setActiveVisitId(existing.id);
                      } else {
                        const newVis = createEmptyVisit(
                          pat,
                          settings.specialtyId,
                          visits.length + 1,
                          settings.consultationFee
                        );
                        setVisits((prev) => [newVis, ...prev]);
                        setActiveVisitId(newVis.id);
                      }
                      setActiveSection('consultation');
                    }}
                    className="rounded-xl border border-teal-600/40 bg-teal-600/10 px-3 py-1.5 font-bold text-teal-700 transition hover:bg-teal-600 hover:text-white dark:text-teal-300"
                  >
                    {isArabic ? 'بدء زيارة' : 'Start Visit'}
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {activeSection === 'print_studio' && activeVisit && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <div className="flex items-center gap-2 text-xs font-bold text-clinic-ink">
              <FileText className="h-4 w-4 text-teal-600" />
              <span>
                {isArabic
                  ? 'استوديو الطباعة الطبية (A5 / A4)'
                  : 'Clinical Print Studio'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={printPaper}
                onChange={(e) => setPrintPaper(e.target.value as 'A5' | 'A4')}
                className="logos-input text-xs font-bold"
              >
                <option value="A5">A5 Prescription</option>
                <option value="A4">A4 Full Clinical Report</option>
              </select>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={printIncludeFullReport}
                  onChange={(e) => setPrintIncludeFullReport(e.target.checked)}
                />
                <span>
                  {isArabic
                    ? 'تضمين التشخيص والفحوصات'
                    : 'Include Diagnosis & Labs'}
                </span>
              </label>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
              >
                <Printer className="h-4 w-4" />
                <span>{isArabic ? 'طباعة الآن' : 'Print Now'}</span>
              </button>
            </div>
          </div>

          <div
            className={[
              'mx-auto rounded-2xl border border-slate-300 bg-white p-8 text-slate-900 shadow-lg',
              printPaper === 'A5' ? 'max-w-xl' : 'max-w-3xl',
            ].join(' ')}
          >
            <div
              className="flex items-center justify-between gap-4 border-b-2 pb-4"
              style={{ borderColor: activeThemePalette.primary }}
            >
              <div>
                <h2
                  className="text-lg font-extrabold"
                  style={{ color: activeThemePalette.primary }}
                >
                  {settings.clinicName}
                </h2>
                <p className="text-xs font-bold text-slate-700">
                  {settings.doctorName} — {settings.doctorTitle}
                </p>
                <p className="text-[11px] text-slate-500">
                  {isArabic ? activeSpecialty.nameAr : activeSpecialty.nameEn}
                </p>
              </div>

              {/* Clinic Logo in Center */}
              <div className="flex items-center justify-center">
                {settings.clinicLogoDataUrl ? (
                  <img
                    src={settings.clinicLogoDataUrl}
                    alt="Clinic Logo"
                    className="h-14 w-14 object-contain"
                  />
                ) : (
                  <LogosBrandLogo
                    size={48}
                    primaryColor={activeThemePalette.primary}
                    accentColor={activeThemePalette.accent}
                  />
                )}
              </div>

              <div className="text-left text-[11px] text-slate-600" dir="ltr">
                <div
                  className="font-bold"
                  style={{ color: activeThemePalette.primary }}
                >
                  {settings.clinicNameEn || 'LOGOS Medical Clinic'}
                </div>
                <div>Tel: {settings.phone}</div>
                <div>{settings.address}</div>
              </div>
            </div>

            <div className="my-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-3 text-xs">
              <div>
                <span className="text-slate-500">
                  {isArabic ? 'المريض:' : 'Patient:'}
                </span>{' '}
                <strong className="text-slate-900">
                  {activeVisit.patientName}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">
                  {isArabic ? 'العمر:' : 'Age:'}
                </span>{' '}
                <strong>{activeVisit.patientAge}</strong>
              </div>
              <div>
                <span className="text-slate-500">
                  {isArabic ? 'التاريخ:' : 'Date:'}
                </span>{' '}
                <strong>{activeVisit.visitDate}</strong>
              </div>
            </div>

            {printIncludeFullReport && (
              <div className="mb-4 space-y-2 border-b border-slate-200 pb-4 text-xs">
                {activeVisit.chiefComplaint && (
                  <div>
                    <strong style={{ color: activeThemePalette.primary }}>
                      Chief Complaint:{' '}
                    </strong>
                    {activeVisit.chiefComplaint}
                  </div>
                )}
                {activeVisit.diagnosis && (
                  <div>
                    <strong style={{ color: activeThemePalette.primary }}>
                      Diagnosis:{' '}
                    </strong>
                    {activeVisit.diagnosis}
                  </div>
                )}
                {activeVisit.diagnostics.length > 0 && (
                  <div>
                    <strong style={{ color: activeThemePalette.primary }}>
                      Diagnostics:{' '}
                    </strong>
                    {activeVisit.diagnostics.map((d) => d.name).join(' • ')}
                  </div>
                )}
              </div>
            )}

            <div className="min-h-[240px] space-y-3">
              <div
                className="font-serif text-2xl font-extrabold"
                style={{ color: activeThemePalette.primary }}
              >
                ℞
              </div>
              {activeVisit.prescriptions.map((rx, i) => (
                <div
                  key={rx.id}
                  className="border-b border-dashed border-slate-200 pb-2 text-xs"
                >
                  <div className="font-bold text-slate-900">
                    {i + 1}. {rx.drugName} ({rx.dosage})
                  </div>
                  <div className="text-slate-600">
                    {rx.frequency} — {rx.duration}
                    {rx.instructions ? ' (' + rx.instructions + ')' : ''}
                  </div>
                </div>
              ))}
              {activeVisit.anatomySnapshots &&
                activeVisit.anatomySnapshots.length > 0 && (
                  <div className="pt-3">
                    <div className="mb-1 text-[11px] font-bold text-slate-600">
                      {isArabic
                        ? 'التوضيح التشريحي ثلاثي الأبعاد:'
                        : '3D Anatomical Reference:'}
                    </div>
                    <img
                      src={
                        activeVisit.anatomySnapshots[
                          activeVisit.anatomySnapshots.length - 1
                        ].imageDataUrl
                      }
                      alt="3D Anatomy Snapshot"
                      className="h-40 rounded-xl border border-slate-300 object-contain"
                    />
                  </div>
                )}
            </div>

            <div className="mt-8 flex items-end justify-between border-t border-slate-300 pt-4 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <QrCode className="h-7 w-7 text-slate-700" />
                <span>LOGOS Verified Digital Rx</span>
              </div>
              <div className="flex flex-col items-center text-center">
                {settings.doctorStampDataUrl && (
                  <img
                    src={settings.doctorStampDataUrl}
                    alt="Doctor Stamp"
                    className="mb-1 h-16 w-28 object-contain mix-blend-multiply"
                  />
                )}
                <div className="font-bold text-slate-800">
                  {settings.doctorName}
                </div>
                <div>{isArabic ? 'التوقيع والختم' : 'Signature & Stamp'}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'finance' && (
        <div className="space-y-4">
          {(() => {
            const consultRev = visits.reduce(
              (acc, v) => acc + (v.feeCharged || 0),
              0
            );
            const procRev = visits.reduce(
              (acc, v) =>
                acc +
                v.procedures.reduce((pSum, p) => pSum + (p.fee || 0), 0),
              0
            );
            const totalRev = consultRev + procRev;
            const totalExp = expenses.reduce((acc, e) => acc + e.amount, 0);
            const netProfit = totalRev - totalExp;
            return (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                    <div className="text-xs text-clinic-secondary">
                      {isArabic ? 'إجمالي الإيرادات' : 'Total Revenue'}
                    </div>
                    <div className="mt-1 font-mono text-2xl font-extrabold text-teal-600">
                      {totalRev.toLocaleString()} {settings.currency}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                    <div className="text-xs text-clinic-secondary">
                      {isArabic ? 'إجمالي المصروفات' : 'Total Expenses'}
                    </div>
                    <div className="mt-1 font-mono text-2xl font-extrabold text-rose-500">
                      {totalExp.toLocaleString()} {settings.currency}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                    <div className="text-xs text-clinic-secondary">
                      {isArabic ? 'صافي الربح' : 'Net Profit'}
                    </div>
                    <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-600">
                      {netProfit.toLocaleString()} {settings.currency}
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
                  <div className="mb-3 flex items-center gap-2 text-xs font-bold text-clinic-ink">
                    <DollarSign className="h-4 w-4 text-teal-600" />
                    <span>
                      {isArabic ? 'تسجيل مصروف تشغيلي' : 'Record Clinic Expense'}
                    </span>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!expTitle.trim() || !expAmount) return;
                      setExpenses((prev) => [
                        {
                          id: 'exp-' + Date.now(),
                          title: expTitle.trim(),
                          category: 'consumables',
                          amount: Number(expAmount) || 0,
                          date: new Date().toISOString().slice(0, 10),
                        },
                        ...prev,
                      ]);
                      setExpTitle('');
                      setExpAmount('');
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <input
                      type="text"
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      placeholder={
                        isArabic ? 'بيان المصروف...' : 'Expense title...'
                      }
                      className="logos-input flex-1"
                    />
                    <input
                      type="number"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder={isArabic ? 'المبلغ' : 'Amount'}
                      className="logos-input w-36 font-mono"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
                    >
                      {isArabic ? 'إضافة' : 'Add'}
                    </button>
                  </form>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {activeSection === 'import_legacy' && (
        <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
          <div className="flex items-center gap-2 text-sm font-extrabold text-clinic-ink">
            <Upload className="h-4 w-4 text-teal-600" />
            <span>
              {isArabic
                ? 'استيراد بيانات المرضى السابقة (CSV / سطر لكل مريض)'
                : 'Legacy Patient Data Importer'}
            </span>
          </div>
          <p className="text-xs text-clinic-secondary">
            {isArabic
              ? 'الصق بيانات المرضى بصيغة: الاسم, العمر, الهاتف (كل مريض في سطر مستقل)'
              : 'Paste rows formatted as: Full Name, Age, Phone'}
          </p>
          <textarea
            rows={6}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={
              'علي حسن محمود, 42, 07701112233\nسارة محمد جاسم, 31, 07804445566'
            }
            className="logos-input w-full font-mono text-xs"
          />
          <button
            type="button"
            onClick={() => {
              const lines = importText
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
              const imported: PatientRecord[] = lines.map((line, idx) => {
                const [name, ageStr, phone] = line
                  .split(',')
                  .map((s) => s.trim());
                return {
                  id: 'pat-imp-' + Date.now() + '-' + idx,
                  fileNumber: 'LG-' + (1001 + patients.length + idx),
                  fullName: name || 'مريض مستورد ' + (idx + 1),
                  age: Number(ageStr) || 30,
                  gender: 'male',
                  phone: phone || '-',
                  allergies: [],
                  chronicDiseases: [],
                  pastSurgeries: [],
                  currentMedications: [],
                  importedFromLegacy: true,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                };
              });
              if (imported.length > 0) {
                setPatients((prev) => [...imported, ...prev]);
                setImportText('');
                setActiveSection('patients');
              }
            }}
            className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
          >
            {isArabic ? 'استيراد السجلات الآن' : 'Import Records'}
          </button>
        </div>
      )}

      {activeSection === 'settings' && (
        <div className="space-y-5 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-clinic-ink">
              <Stethoscope className="h-4 w-4 text-teal-600" />
              <span>
                {isArabic
                  ? 'إعدادات العيادة والهوية البصرية والاختصاص'
                  : 'Clinic Identity, Visual Theme & Specialty Settings'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPreviewSplash(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-1.5 text-xs font-bold text-clinic-ink transition hover:border-teal-600"
            >
              <Eye className="h-3.5 w-3.5 text-teal-600" />
              <span>
                {isArabic
                  ? 'معاينة شاشة البداية (3 ثوانٍ)'
                  : 'Preview 3s Splash'}
              </span>
            </button>
          </div>

          {/* Basic Clinic & Specialty Fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                {isArabic ? 'اسم العيادة' : 'Clinic Name'}
              </label>
              <input
                type="text"
                value={settings.clinicName}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, clinicName: e.target.value }))
                }
                className="logos-input w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                {isArabic ? 'اسم الطبيب' : 'Doctor Name'}
              </label>
              <input
                type="text"
                value={settings.doctorName}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, doctorName: e.target.value }))
                }
                className="logos-input w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                {isArabic
                  ? 'الاختصاص السريري (يحدّث القوالب والمجسم 3D تلقائياً)'
                  : 'Clinical Specialty (Auto-updates 3D & Templates)'}
              </label>
              <select
                value={settings.specialtyId}
                onChange={(e) => {
                  setOverrideModel(null);
                  setSettings((s) => ({ ...s, specialtyId: e.target.value }));
                }}
                className="logos-input w-full font-bold"
              >
                {SPECIALTIES.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {isArabic ? sp.nameAr : sp.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                {isArabic ? 'أجور الكشفية الافتراضية' : 'Default Consultation Fee'}
              </label>
              <input
                type="number"
                value={settings.consultationFee}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    consultationFee: Number(e.target.value) || 0,
                  }))
                }
                className="logos-input w-full font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                {isArabic ? 'هاتف العيادة' : 'Clinic Phone'}
              </label>
              <input
                type="text"
                value={settings.phone}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, phone: e.target.value }))
                }
                className="logos-input w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                {isArabic ? 'عنوان العيادة' : 'Clinic Address'}
              </label>
              <input
                type="text"
                value={settings.address}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, address: e.target.value }))
                }
                className="logos-input w-full"
              />
            </div>
          </div>

          {/* Eye-Comfort Medical Color Theme Dropdown (24 Palettes) */}
          <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-extrabold text-clinic-ink">
              <Palette className="h-4 w-4 text-teal-600" />
              <span>
                {isArabic
                  ? 'اللون الطبي للواجهة (24 لوناً مريحاً للعين أثناء العمل الطويل)'
                  : 'Eye-Comfort Medical Interface Color (24 Palettes)'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="h-9 w-9 shrink-0 rounded-xl border border-white/40 shadow-sm"
                style={{ backgroundColor: activeThemePalette.primary }}
              />
              <select
                value={settings.themeColorId || 'clinical_teal'}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    themeColorId: e.target.value as MedicalThemeColorId,
                  }))
                }
                className="logos-input min-w-[260px] flex-1 font-bold"
              >
                {MEDICAL_THEME_PALETTES.map((palette, index) => (
                  <option key={palette.id} value={palette.id}>
                    {index + 1}. {isArabic ? palette.nameAr : palette.nameEn} (
                    {palette.primary})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Clinic Logo & Doctor Stamp Upload */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Clinic Logo Upload Card */}
            <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/40 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-extrabold text-clinic-ink">
                  {isArabic
                    ? 'شعار العيادة (Clinic Logo)'
                    : 'Clinic Logo'}
                </span>
                {settings.clinicLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({ ...s, clinicLogoDataUrl: '' }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isArabic ? 'حذف' : 'Remove'}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-clinic-border bg-white p-1.5">
                  {settings.clinicLogoDataUrl ? (
                    <img
                      src={settings.clinicLogoDataUrl}
                      alt="Clinic Logo Preview"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <LogosBrandLogo
                      size={40}
                      primaryColor={activeThemePalette.primary}
                      accentColor={activeThemePalette.accent}
                    />
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-teal-700">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {isArabic ? 'رفع شعار العيادة' : 'Upload Clinic Logo'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) =>
                        handleBrandImageUpload(e, 'clinicLogoDataUrl')
                      }
                    />
                  </label>
                  <p className="text-[10px] text-clinic-muted">
                    {isArabic
                      ? 'يُحفظ تلقائياً ويظهر في ترويسة الوصفات والتقارير (يفضّل PNG شفاف).'
                      : 'Saved automatically and printed on prescriptions & reports.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Doctor Stamp Upload Card */}
            <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/40 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-extrabold text-clinic-ink">
                  {isArabic
                    ? 'ختم الطبيب الرسمي (Doctor Stamp)'
                    : 'Doctor Official Stamp'}
                </span>
                {settings.doctorStampDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({ ...s, doctorStampDataUrl: '' }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isArabic ? 'حذف' : 'Remove'}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-clinic-border bg-white p-1.5 text-[10px] text-slate-400">
                  {settings.doctorStampDataUrl ? (
                    <img
                      src={settings.doctorStampDataUrl}
                      alt="Doctor Stamp Preview"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span>{isArabic ? 'بدون ختم' : 'No Stamp'}</span>
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-teal-700">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {isArabic ? 'رفع صورة الختم' : 'Upload Doctor Stamp'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) =>
                        handleBrandImageUpload(e, 'doctorStampDataUrl')
                      }
                    />
                  </label>
                  <p className="text-[10px] text-clinic-muted">
                    {isArabic
                      ? 'يُدمج تلقائياً فوق اسم الطبيب في أسفل الوصفة الطبية والتقرير.'
                      : 'Automatically stamped above doctor name on printed documents.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setActiveSection('consultation')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
            >
              <Save className="h-4 w-4" />
              <span>
                {isArabic
                  ? 'حفظ والعودة لغرفة الفحص'
                  : 'Save & Return to Consultation'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
