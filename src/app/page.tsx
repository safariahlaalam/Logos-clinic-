'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Baby,
  BarChart3,
  Bot,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  Globe,
  HeartPulse,
  KeyRound,
  Layers,
  LogOut,
  MessageSquare,
  Mic,
  Moon,
  Pill,
  Plus,
  Printer,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Sun,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AnatomySnapshot,
  AnatomicalPinMark,
  BeforeAfterPhotoPair,
  ClinicBookingSettings,
  ClinicExpenseRecord,
  ClinicSettings,
  ClinicalVisit,
  DentalToothRecord,
  DiagnosticOrderItem,
  PatientRecord,
  PediatricsVisitData,
  PrescriptionItem,
  ProcedureEntry,
  QueueItem,
  SpecialtyId,
  ThemeMode,
  UiLanguage,
  WorkspaceSectionId,
} from '@/types/logos';
import {
  SPECIALTY_LIST,
  getSmartAutocompleteItems,
  getSpecialtyConfig,
} from '@/data/specialties';
import { evaluateClinicalSafety } from '@/lib/clinicalSafetyEngine';
import {
  DEFAULT_CLINIC_SETTINGS,
  getNextBaseTicketNumber,
  recalculateDynamicQueue,
} from '@/lib/booking-engine';
import {
  ActiveStaffSession,
  StoredLicenseSession,
  UserRole,
  calculatePlanQuotas,
  clearActiveStaffSession,
  getActiveStaffSession,
  getDeviceInfo,
  getStoredLicenseSession,
  hasPermission,
  incrementLocalQuotaUsage,
  issueReceptionInviteToken,
  saveActiveStaffSession,
  saveLicenseSession,
  syncLicenseHeartbeat,
  verifyAndAcceptReceptionInvite,
} from '@/lib/license-guard';
import {
  createFullClinicBackupJson,
  recordAuditLog,
  syncClinicWorkspaceStateToDb,
  toReceptionSafePatient,
  toReceptionSafeVisit,
} from '@/lib/emr-db';
import { buildRecoveryFollowUpMessage, buildWhatsAppLink } from '@/lib/clinical-calculators';
import ClinicalCalculatorsModal from '@/components/ClinicalCalculatorsModal';
import InteractiveAnatomyStudio from '@/components/InteractiveAnatomyStudio';
import PediatricsClinicalSuite from '@/components/PediatricsClinicalSuite';
import PrintDocumentStudio from '@/components/PrintDocumentStudio';
import SuperAdminOwnerModal from '@/components/SuperAdminOwnerModal';
import VoiceFullReportModal, {
  VoiceFullReportResult,
} from '@/components/VoiceFullReportModal';

const INITIAL_CLINIC_SETTINGS: ClinicSettings = {
  clinicName: 'عيادة LOGOS التخصصية',
  clinicNameEn: 'LOGOS Precision Specialty Clinic',
  doctorName: 'د. حيدر الكاظمي',
  doctorNameEn: 'Dr. Haider Al-Kadhimi',
  doctorTitle: 'استشاري اختصاص',
  doctorTitleEn: 'Consultant Specialist',
  specialtyId: 'internal_medicine',
  licenseNumber: 'IQ-MED-2026-8841',
  phone: '07701122334',
  whatsappPhone: '9647701122334',
  address: 'بعقوبة — شارع الأطباء التخصصي',
  city: 'ديالى — العراق',
  currency: 'IQD',
  consultationFee: 25000,
  autoAttach3DToReport: true,
  showHeaderOnPrint: true,
  whatsappBookingEnabled: true,
  workingDays: [0, 1, 2, 3, 4, 6],
  shiftStart: '16:00',
  shiftEnd: '21:00',
  slotDurationMinutes: 10,
  language: 'ar',
  themeMode: 'light',
  copilotEnabled: true,
  copilotAutoSuggest: true,
  enablePediatricVisualEducation: true,
};

const SEED_PATIENTS: PatientRecord[] = [
  {
    id: 'pat-101',
    fileNumber: 'MRN-2026-001',
    fullName: 'علي حسين محمد الجبوري',
    age: 46,
    ageUnit: 'years',
    gender: 'male',
    phone: '07712345678',
    address: 'بعقوبة الجديدة',
    bloodGroup: 'O+',
    latestWeightKg: 84,
    latestEgfr: 78,
    allergies: ['Penicillin', 'Augmentin'],
    chronicDiseases: ['Hypertension', 'Type 2 Diabetes'],
    pastSurgeries: ['Appendectomy (2015)'],
    currentMedications: ['Glucophage XR 500mg', 'Norvasc 5mg'],
    createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pat-102',
    fileNumber: 'MRN-2026-002',
    fullName: 'نور الهدى كريم العبيدي',
    age: 29,
    ageUnit: 'years',
    gender: 'female',
    phone: '07819876543',
    address: 'المنصور — بغداد',
    bloodGroup: 'A+',
    isPregnant: true,
    latestWeightKg: 66,
    allergies: ['NSAIDs', 'Ibuprofen'],
    chronicDiseases: [],
    pastSurgeries: [],
    currentMedications: ['Folic Acid 400mcg'],
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pat-103',
    fileNumber: 'MRN-2026-003',
    fullName: 'الطفل يوسف مصطفى سعد',
    age: 2,
    ageUnit: 'years',
    gender: 'male',
    phone: '07705544332',
    address: 'الكرادة',
    latestWeightKg: 13.5,
    allergies: [],
    chronicDiseases: [],
    pastSurgeries: [],
    currentMedications: [],
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export default function LogosClinicWorkspacePage() {
  // Language & Theme
  const [lang, setLang] = useState<UiLanguage>('ar');
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');

  // Auth, License & RBAC Session
  const [licenseSession, setLicenseSession] = useState<StoredLicenseSession | null>(null);
  const [staffSession, setStaffSession] = useState<ActiveStaffSession | null>(null);
  const [licenseInput, setLicenseInput] = useState('LOGOS-PRO-2026');
  const [loginError, setLoginError] = useState('');
  const [authTab, setAuthTab] = useState<'doctor' | 'receptionist'>('doctor');
  const [receptionNameInput, setReceptionNameInput] = useState('');
  const [receptionInviteInput, setReceptionInviteInput] = useState('');
  const [generatedInviteCode, setGeneratedInviteCode] = useState('');
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);

  // Navigation & Specialty
  const [activeSection, setActiveSection] = useState<WorkspaceSectionId>('queue');
  const [clinicSettings, setClinicSettings] = useState<ClinicSettings>(
    INITIAL_CLINIC_SETTINGS
  );
  const [bookingSettings, setBookingSettings] = useState<ClinicBookingSettings>(
    DEFAULT_CLINIC_SETTINGS
  );

  // Patients, Visits & Smart Queue
  const [patients, setPatients] = useState<PatientRecord[]>(SEED_PATIENTS);
  const [visits, setVisits] = useState<ClinicalVisit[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>(() =>
    recalculateDynamicQueue(
      [
        {
          id: 'q-1',
          ticketNumber: 1,
          patientName: 'علي حسين محمد الجبوري',
          patientPhone: '9647712345678',
          visitType: 'follow-up',
          status: 'in-progress',
          feeAmount: 10000,
          bookedAt: new Date().toISOString(),
          expectedStartTime: '16:00',
          expectedTimeFormatted: 'داخل الغرفة الآن',
          estimatedWaitMinutes: 0,
          source: 'reception',
        },
        {
          id: 'q-2',
          ticketNumber: 2,
          patientName: 'نور الهدى كريم العبيدي',
          patientPhone: '9647819876543',
          visitType: 'new',
          status: 'confirmed',
          feeAmount: 25000,
          bookedAt: new Date().toISOString(),
          expectedStartTime: '16:10',
          expectedTimeFormatted: '4:10 مساءً',
          estimatedWaitMinutes: 10,
          source: 'whatsapp-bot',
        },
        {
          id: 'q-3',
          ticketNumber: 3,
          patientName: 'الطفل يوسف مصطفى سعد',
          patientPhone: '9647705544332',
          visitType: 'new',
          status: 'waiting',
          feeAmount: 25000,
          bookedAt: new Date().toISOString(),
          expectedStartTime: '16:20',
          expectedTimeFormatted: '4:20 مساءً',
          estimatedWaitMinutes: 20,
          source: 'reception',
        },
      ],
      DEFAULT_CLINIC_SETTINGS
    )
  );

  // Active Consultation State
  const [selectedPatientId, setSelectedPatientId] = useState<string>('pat-101');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [hpi, setHpi] = useState('');
  const [examFindings, setExamFindings] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalAdvice, setClinicalAdvice] = useState('');
  const [vitals, setVitals] = useState({
    bp: '130/85',
    hr: '78',
    temp: '37.0',
    spo2: '98',
    rr: '16',
    rbs: '118',
    weight: '84',
    height: '175',
  });
  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticOrderItem[]>([]);
  const [procedures, setProcedures] = useState<ProcedureEntry[]>([]);
  const [anatomyPins, setAnatomyPins] = useState<AnatomicalPinMark[]>([]);
  const [anatomySnapshots, setAnatomySnapshots] = useState<AnatomySnapshot[]>([]);
  const [dentalChart, setDentalChart] = useState<DentalToothRecord[]>([]);
  const [beforeAfterPairs, setBeforeAfterPairs] = useState<BeforeAfterPhotoPair[]>(
    []
  );
  const [pediatricsData, setPediatricsData] = useState<PediatricsVisitData>({
    ageMonths: 24,
    weightKg: 13.5,
    heightCm: 88,
  });
  const [overriddenSignalIds, setOverriddenSignalIds] = useState<string[]>([]);

  // Modals & Notifications
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [calculatorsOpen, setCalculatorsOpen] = useState(false);
  const [saveToast, setSaveToast] = useState('');

  // Quick New Booking Form (Reception / Queue)
  const [newBookingName, setNewBookingName] = useState('');
  const [newBookingPhone, setNewBookingPhone] = useState('');
  const [newBookingType, setNewBookingType] = useState<'new' | 'follow-up' | 'waitlist'>('new');
  const [waSimPhone, setWaSimPhone] = useState('07722334455');
  const [waSimText, setWaSimText] = useState('مرحبا');
  const [waSimReplyLog, setWaSimReplyLog] = useState<string[]>([]);

  // Finance Expenses
  const [expenses, setExpenses] = useState<ClinicExpenseRecord[]>([
    { id: 'exp-1', title: 'إيجار العيادة الشهري', category: 'rent', amount: 850000, date: '2026-12-01' },
    { id: 'exp-2', title: 'رواتب موظف الاستقبال والتمريض', category: 'salaries', amount: 650000, date: '2026-12-01' },
    { id: 'exp-3', title: 'مستلزمات طبية ومعقمات', category: 'consumables', amount: 180000, date: '2026-12-02' },
  ]);

  const isAr = lang === 'ar';
  const specialty = useMemo(
    () => getSpecialtyConfig(clinicSettings.specialtyId),
    [clinicSettings.specialtyId]
  );

  // Hydrate saved sessions & preferences on mount
  useEffect(() => {
    const savedLic = getStoredLicenseSession();
    const savedStaff = getActiveStaffSession();
    if (savedLic) setLicenseSession(savedLic);
    if (savedStaff) setStaffSession(savedStaff);

    const savedLang = localStorage.getItem('logos_ui_lang') as UiLanguage | null;
    if (savedLang === 'en' || savedLang === 'ar') {
      setLang(savedLang);
    }
    const savedTheme = localStorage.getItem('logos_theme_mode') as ThemeMode | null;
    if (savedTheme === 'dark' || savedTheme === 'light') {
      setThemeMode(savedTheme);
    }
  }, []);

  const toggleLanguage = () => {
    const next: UiLanguage = lang === 'ar' ? 'en' : 'ar';
    setLang(next);
    localStorage.setItem('logos_ui_lang', next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  };

  const toggleTheme = () => {
    const next: ThemeMode = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(next);
    localStorage.setItem('logos_theme_mode', next);
    if (next === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  // Active patient object
  const activePatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) || patients[0],
    [patients, selectedPatientId]
  );

  // Real-time Clinical Safety Engine evaluation
  const safetySignals = useMemo(() => {
    if (!activePatient) return [];
    const allSignals = evaluateClinicalSafety({
      specialty,
      patientName: activePatient.fullName,
      patientAgeYears:
        activePatient.ageUnit === 'months'
          ? activePatient.age / 12
          : activePatient.age,
      patientWeightKg: Number(vitals.weight) || activePatient.latestWeightKg,
      patientGender: activePatient.gender,
      isPregnant: activePatient.isPregnant,
      isBreastfeeding: activePatient.isBreastfeeding,
      patientEgfr: activePatient.latestEgfr,
      hasHepaticImpairment: activePatient.hasHepaticImpairment,
      allergiesText: activePatient.allergies.join(', '),
      chronicDiseases: activePatient.chronicDiseases,
      chronicHomeMedications: activePatient.currentMedications,
      chiefComplaint,
      historyOfPresentIllness: hpi,
      examNotes: examFindings,
      currentDiagnosis: diagnosis,
      currentMedications: prescriptions,
      vitalSigns: vitals,
    });
    return allSignals.filter((s) => !overriddenSignalIds.includes(s.id));
  }, [
    activePatient,
    specialty,
    vitals,
    chiefComplaint,
    hpi,
    examFindings,
    diagnosis,
    prescriptions,
    overriddenSignalIds,
  ]);

  // Autocomplete lists for current specialty
  const ccSuggestions = useMemo(
    () => getSmartAutocompleteItems(clinicSettings.specialtyId, 'chiefComplaint', '', 8),
    [clinicSettings.specialtyId]
  );
  const dxSuggestions = useMemo(
    () => getSmartAutocompleteItems(clinicSettings.specialtyId, 'diagnosis', '', 8),
    [clinicSettings.specialtyId]
  );

  // Activation & Login Handlers
  const handleDoctorLogin = async (keyOverride?: string) => {
    const keyToVerify = (keyOverride || licenseInput).trim().toUpperCase();
    if (!keyToVerify) {
      setLoginError('يرجى إدخال مفتاح تفعيل العيادة.');
      return;
    }
    setLoginError('');
    const device = getDeviceInfo();

    try {
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'activate',
          licenseKey: keyToVerify,
          device: {
            deviceId: device.deviceId,
            fingerprint: device.deviceId,
            platform: device.platform,
          },
        }),
      });
      const data = await res.json();
      if (data.valid && data.license) {
        const licSession: StoredLicenseSession = {
          licenseKey: data.license.licenseKey,
          clinicName: data.license.clinicName,
          doctorName: data.license.doctorName,
          specialtyId: data.license.specialtyId,
          tier: data.license.tier,
          status: 'active',
          deviceId: device.deviceId,
          activatedAt: new Date().toISOString(),
          expiresAt: data.license.expiresAt,
          quotas: data.license.quotas || calculatePlanQuotas(data.license.tier),
          voiceMinutesUsed: data.license.voiceMinutesUsed || 0,
          aiScribesUsed: 0,
          whatsappMessagesUsed: data.license.whatsappSentUsed || 0,
        };
        saveLicenseSession(licSession);
        setLicenseSession(licSession);

        const docStaff: ActiveStaffSession = {
          staffId: 'DOC-PRIMARY',
          staffName: data.license.doctorName,
          role: 'doctor',
          clinicId: 'clinic-main-01',
          clinicName: data.license.clinicName,
          specialtyId: data.license.specialtyId,
          sessionToken: `TOK-${Date.now()}`,
          joinedAt: new Date().toISOString(),
        };
        saveActiveStaffSession(docStaff);
        setStaffSession(docStaff);
        setClinicSettings((prev) => ({
          ...prev,
          clinicName: data.license.clinicName,
          doctorName: data.license.doctorName,
        }));
        await syncLicenseHeartbeat(licSession);
        return;
      }
      setLoginError(data.error || 'تعذر التحقق من مفتاح الترخيص.');
    } catch {
      setLoginError('حدث خطأ أثناء الاتصال بخادم التراخيص.');
    }
  };

  const handleReceptionistLogin = () => {
    setLoginError('');
    const result = verifyAndAcceptReceptionInvite({
      inviteCode: receptionInviteInput,
      receptionistName: receptionNameInput || 'موظف الاستقبال',
      fallbackClinicName: clinicSettings.clinicName,
    });
    if (!result.valid || !result.session) {
      setLoginError(result.reason || 'رمز الدعوة غير صالح.');
      return;
    }
    saveActiveStaffSession(result.session);
    setStaffSession(result.session);
    setActiveSection('queue');
  };

  const handleLogout = () => {
    clearActiveStaffSession();
    setStaffSession(null);
  };

  // Apply Structured Report from VoiceFullReportModal
  const handleApplyVoiceFullReport = (report: VoiceFullReportResult) => {
    if (report.chiefComplaint) setChiefComplaint(report.chiefComplaint);
    if (report.historyOfPresentIllness) setHpi(report.historyOfPresentIllness);
    if (report.examinationFindings) setExamFindings(report.examinationFindings);
    if (report.diagnosis) setDiagnosis(report.diagnosis);
    if (report.clinicalAdvice) setClinicalAdvice(report.clinicalAdvice);

    if (report.vitalSigns) {
      setVitals((prev) => ({
        ...prev,
        ...(report.vitalSigns?.bp ? { bp: report.vitalSigns.bp } : {}),
        ...(report.vitalSigns?.hr ? { hr: report.vitalSigns.hr } : {}),
        ...(report.vitalSigns?.temp ? { temp: report.vitalSigns.temp } : {}),
        ...(report.vitalSigns?.spo2 ? { spo2: report.vitalSigns.spo2 } : {}),
        ...(report.vitalSigns?.rr ? { rr: report.vitalSigns.rr } : {}),
        ...(report.vitalSigns?.rbs ? { rbs: report.vitalSigns.rbs } : {}),
        ...(report.vitalSigns?.weight ? { weight: report.vitalSigns.weight } : {}),
      }));
    }

    if (Array.isArray(report.prescriptions) && report.prescriptions.length > 0) {
      setPrescriptions(
        report.prescriptions.map((m, idx) => ({
          id: `rx-voice-${Date.now()}-${idx}`,
          drugName: m.drugName,
          genericName: m.genericName || '',
          dosage: m.dosage || '',
          frequency: m.frequency || '',
          duration: m.duration || '',
          instructions: m.instructions || '',
        }))
      );
    }

    if (Array.isArray(report.diagnostics) && report.diagnostics.length > 0) {
      setDiagnostics(
        report.diagnostics.map((d, idx) => ({
          id: `diag-voice-${Date.now()}-${idx}`,
          type: d.type || 'lab',
          name: d.name,
          urgency: d.urgency || 'routine',
        }))
      );
    }

    incrementLocalQuotaUsage('ai_scribe', 1);
    setSaveToast(
      isAr
        ? '✓ تم استيراد التقرير الصوتي وتعبئة حقول الفحص والوصفة بنجاح'
        : '✓ Voice full report imported into consultation fields'
    );
    setTimeout(() => setSaveToast(''), 3500);
  };

  // Current Visit Snapshot Object (for Print Studio & Saving)
  const currentVisitDraft: ClinicalVisit = useMemo(
    () => ({
      id: `vis-${selectedPatientId}-${new Date().toISOString().split('T')[0]}`,
      patientId: activePatient.id,
      patientName: activePatient.fullName,
      patientAge: activePatient.age,
      patientGender: activePatient.gender,
      patientPhone: activePatient.phone,
      specialtyId: clinicSettings.specialtyId,
      visitKind: 'consultation',
      queueNumber:
        queue.find((q) => q.patientName === activePatient.fullName)?.ticketNumber || 1,
      status: 'in_consultation',
      visitDate: new Date().toISOString().split('T')[0],
      feeCharged: clinicSettings.consultationFee,
      chiefComplaint,
      historyOfPresentIllness: hpi,
      vitalSigns: vitals,
      examinationFindings: examFindings,
      diagnosis,
      procedures,
      diagnostics,
      prescriptions,
      clinicalAdvice,
      anatomyPins,
      anatomySnapshots,
      dentalChart,
      pediatricsData: specialty.enablePediatricsTools ? pediatricsData : undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [
      selectedPatientId,
      activePatient,
      clinicSettings,
      queue,
      chiefComplaint,
      hpi,
      vitals,
      examFindings,
      diagnosis,
      procedures,
      diagnostics,
      prescriptions,
      clinicalAdvice,
      anatomyPins,
      anatomySnapshots,
      dentalChart,
      specialty.enablePediatricsTools,
      pediatricsData,
    ]
  );

  const handleSaveVisit = async () => {
    const completedVisit: ClinicalVisit = {
      ...currentVisitDraft,
      status: 'completed',
      updatedAt: new Date().toISOString(),
    };
    const nextVisits = [
      completedVisit,
      ...visits.filter((v) => v.id !== completedVisit.id),
    ];
    setVisits(nextVisits);
    await syncClinicWorkspaceStateToDb(patients, nextVisits);
    await recordAuditLog({
      id: `aud-${Date.now()}`,
      action: 'visit_saved',
      actorName: staffSession?.staffName || clinicSettings.doctorName,
      targetLabel: activePatient.fullName,
      details: `Diagnosis: ${diagnosis || 'Clinical Consultation'}`,
      createdAt: new Date().toISOString(),
    });
    setSaveToast(
      isAr
        ? '✓ تم حفظ الزيارة السريرية وتحديث السجل الطبي بنجاح'
        : '✓ Clinical visit saved to EMR successfully'
    );
    setTimeout(() => setSaveToast(''), 3000);
  };

  // Queue & WhatsApp Actions
  const handleAddQueuePatient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBookingName.trim() || !newBookingPhone.trim()) return;
    const ticketNumber = getNextBaseTicketNumber(queue);
    const newItem: QueueItem = {
      id: `q-${Date.now()}`,
      ticketNumber,
      patientName: newBookingName.trim(),
      patientPhone: newBookingPhone.trim(),
      visitType: newBookingType,
      status: newBookingType === 'waitlist' ? 'waitlist' : 'waiting',
      feeAmount:
        newBookingType === 'new'
          ? bookingSettings.newVisitFee
          : newBookingType === 'follow-up'
          ? bookingSettings.followUpFee
          : 0,
      bookedAt: new Date().toISOString(),
      expectedStartTime: bookingSettings.workStartTime,
      expectedTimeFormatted: '',
      estimatedWaitMinutes: 0,
      source: 'reception',
    };
    const updated = recalculateDynamicQueue([...queue, newItem], bookingSettings);
    setQueue(updated);
    setNewBookingName('');
    setNewBookingPhone('');
  };

  const handleSimulateWhatsAppInbound = async () => {
    if (!waSimText.trim()) return;
    const res = await fetch('/api/whatsapp-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'simulate-inbound',
        clinicId: bookingSettings.clinicId,
        phone: waSimPhone,
        text: waSimText,
        queue,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      setQueue(data.queue);
      const replies = (data.outboundActions || []).map(
        (a: { text: string }) => a.text
      );
      setWaSimReplyLog((prev) => [...replies, ...prev].slice(0, 6));
      setWaSimText('');
    }
  };

  const handleSendRecoveryWhatsApp = async (item: QueueItem) => {
    const msg = buildRecoveryFollowUpMessage({
      clinicName: clinicSettings.clinicName,
      patientName: item.patientName,
      diagnosis: diagnosis || 'الاستشارة الطبية',
    });
    await fetch('/api/whatsapp-recovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'send_followup',
        clinicName: clinicSettings.clinicName,
        patientName: item.patientName,
        patientPhone: item.patientPhone,
        diagnosis: diagnosis || 'الاستشارة الطبية',
      }),
    });
    window.open(buildWhatsAppLink(item.patientPhone, msg), '_blank', 'noopener,noreferrer');
  };

  const handleExportFullBackup = async () => {
    const jsonStr = await createFullClinicBackupJson(
      clinicSettings.clinicName,
      patients,
      visits
    );
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logos-clinic-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ==========================================================================
  // 1. RBAC & License Activation Gate Screen
  // ==========================================================================
  if (!staffSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-clinic-canvas p-4">
        <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl">
          <div className="bg-gradient-to-l from-teal-800 to-teal-700 px-7 py-6 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
                  <Stethoscope className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold tracking-tight">
                    LOGOS Clinic OS
                  </h1>
                  <p className="text-xs text-teal-100">
                    منظومة إدارة العيادات التخصصية والذكاء السريري الآمن
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOwnerModalOpen(true)}
                className="rounded-xl bg-amber-400/20 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/30"
              >
                غرفة المالك
              </button>
            </div>
          </div>

          <div className="p-7">
            {/* Role Tabs */}
            <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-clinic-subtle p-1.5">
              <button
                onClick={() => {
                  setAuthTab('doctor');
                  setLoginError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                  authTab === 'doctor'
                    ? 'bg-teal-600 text-white shadow'
                    : 'text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                <Stethoscope className="h-4 w-4" />
                <span>دخول الطبيب (مفتاح الترخيص)</span>
              </button>
              <button
                onClick={() => {
                  setAuthTab('receptionist');
                  setLoginError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                  authTab === 'receptionist'
                    ? 'bg-teal-600 text-white shadow'
                    : 'text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                <Users className="h-4 w-4" />
                <span>دخول الاستقبال (رمز الدعوة)</span>
              </button>
            </div>

            {authTab === 'doctor' ? (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                    مفتاح تفعيل العيادة (License Key)
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute start-3.5 top-3 h-4 w-4 text-clinic-muted" />
                    <input
                      type="text"
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value)}
                      placeholder="LOGOS-PRO-2026"
                      className="w-full rounded-xl border border-clinic-border bg-clinic-subtle py-2.5 pe-4 ps-10 font-mono text-sm font-bold uppercase text-clinic-ink outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                {loginError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {loginError}
                  </div>
                )}

                <button
                  onClick={() => handleDoctorLogin()}
                  className="w-full rounded-xl bg-teal-600 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-700"
                >
                  تفعيل والدخول إلى مساحة الطبيب
                </button>

                <div className="border-t border-clinic-border pt-4 text-center">
                  <p className="mb-2 text-xs text-clinic-secondary">
                    أو جرّب النظام فوراً بحساب تجريبي متكامل:
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      onClick={() => handleDoctorLogin('LOGOS-PRO-2026')}
                      className="rounded-xl border border-teal-600/30 bg-teal-600/10 px-3.5 py-2 text-xs font-bold text-teal-700 hover:bg-teal-600/20 dark:text-teal-300"
                    >
                      دخول سريع: طبيب استشاري (Pro AI)
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                    اسم موظف الاستقبال
                  </label>
                  <input
                    type="text"
                    value={receptionNameInput}
                    onChange={(e) => setReceptionNameInput(e.target.value)}
                    placeholder="مثال: سارة أحمد"
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2.5 text-sm text-clinic-ink outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                    رمز الدعوة المُصدر من الطبيب (يبدأ بـ RCP-)
                  </label>
                  <input
                    type="text"
                    value={receptionInviteInput}
                    onChange={(e) => setReceptionInviteInput(e.target.value)}
                    placeholder="RCP-XXXXXX-XXXXXX"
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2.5 font-mono text-sm uppercase text-clinic-ink outline-none focus:border-teal-600"
                  />
                </div>

                {loginError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {loginError}
                  </div>
                )}

                <button
                  onClick={handleReceptionistLogin}
                  className="w-full rounded-xl bg-teal-600 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-700"
                >
                  دخول مكتب الاستقبال والحجوزات
                </button>

                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-[11px] text-amber-800 dark:text-amber-200">
                  <strong>حماية الخصوصية الطبية (RBAC):</strong> حساب الاستقبال مخصص
                  لإدارة الطابور، الحجوزات، ورسائل واتساب فقط، ولا يملك صلاحية الاطلاع على
                  التشخيصات أو الوصفات السريرية.
                </div>
              </div>
            )}
          </div>
        </div>

        <SuperAdminOwnerModal
          isOpen={ownerModalOpen}
          onClose={() => setOwnerModalOpen(false)}
        />
      </div>
    );
  }

  // ==========================================================================
  // 2. Authenticated Clinical & Reception Workspace
  // ==========================================================================
  const currentRole: UserRole = staffSession.role;
  const canViewClinical = hasPermission(currentRole, 'view_clinical_notes');

  const navItems: {
    id: WorkspaceSectionId;
    labelAr: string;
    labelEn: string;
    icon: React.ElementType;
    doctorOnly?: boolean;
  }[] = [
    { id: 'queue', labelAr: 'الطابور الذكي وواتساب', labelEn: 'Smart Queue & WhatsApp', icon: CalendarClock },
    { id: 'consultation', labelAr: 'غرفة الفحص والوصفة', labelEn: 'Consultation & Rx', icon: Stethoscope, doctorOnly: true },
    {
      id: 'anatomy_or_pediatrics',
      labelAr: specialty.enablePediatricsTools ? 'منظومة طب الأطفال' : 'التشريح 3D والأسنان',
      labelEn: specialty.enablePediatricsTools ? 'Pediatrics Suite' : '3D Anatomy & Dental',
      icon: specialty.enablePediatricsTools ? Baby : Layers,
      doctorOnly: true,
    },
    { id: 'patients', labelAr: 'سجلات المرضى (EMR)', labelEn: 'Patient Records', icon: Users },
    { id: 'print_studio', labelAr: 'استوديو الطباعة', labelEn: 'Print Studio', icon: Printer, doctorOnly: true },
    { id: 'finance', labelAr: 'التحليلات المالية', labelEn: 'Finance Analytics', icon: BarChart3, doctorOnly: true },
    { id: 'settings', labelAr: 'إعدادات العيادة والصلاحيات', labelEn: 'Settings & RBAC', icon: Settings, doctorOnly: true },
  ];

  const visibleNavItems = navItems.filter(
    (item) => !item.doctorOnly || canViewClinical
  );

  // Finance calculations
  const totalRevenue =
    visits.reduce((acc, v) => acc + (v.feeCharged || 0), 0) +
    queue
      .filter((q) => q.status === 'completed' || q.status === 'in-progress')
      .reduce((acc, q) => acc + (q.feeAmount || 0), 0);
  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
  const netProfit = totalRevenue - totalExpenses;

  return (
    <div className="min-h-screen bg-clinic-canvas text-clinic-ink">
      {/* Top Clinical Command Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-clinic-border bg-clinic-card/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          {/* Brand & Specialty Selector */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm"
                style={{ backgroundColor: specialty.accentColor }}
              >
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-clinic-ink">
                    {clinicSettings.clinicName}
                  </span>
                  <span className="rounded-full bg-teal-600/10 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                    {currentRole === 'doctor'
                      ? isAr
                        ? 'وضع الطبيب'
                        : 'Doctor Mode'
                      : isAr
                      ? 'مكتب الاستقبال'
                      : 'Reception Desk'}
                  </span>
                </div>
                <div className="text-[11px] text-clinic-secondary">
                  {staffSession.staffName} •{' '}
                  {licenseSession?.quotas.planName || 'Pro AI Clinical'}
                </div>
              </div>
            </div>

            {canViewClinical && (
              <select
                value={clinicSettings.specialtyId}
                onChange={(e) =>
                  setClinicSettings((prev) => ({
                    ...prev,
                    specialtyId: e.target.value as SpecialtyId,
                  }))
                }
                className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink outline-none focus:border-teal-600"
              >
                {SPECIALTY_LIST.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {isAr ? sp.nameAr : sp.nameEn}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-2">
            {canViewClinical && (
              <button
                onClick={() => {
                  setActiveSection('consultation');
                  setVoiceModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
              >
                <Mic className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {isAr ? 'التقرير الصوتي AI' : 'Voice Report AI'}
                </span>
              </button>
            )}

            {canViewClinical && (
              <button
                onClick={() => setCalculatorsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/30 bg-teal-600/10 px-3 py-2 text-xs font-bold text-teal-700 transition hover:bg-teal-600/20 dark:text-teal-300"
              >
                <Calculator className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {isAr ? 'الحاسبات الطبية' : 'Calculators'}
                </span>
              </button>
            )}

            <button
              onClick={() => setOwnerModalOpen(true)}
              className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:bg-clinic-card"
              title="Super Admin"
            >
              <ShieldAlert className="h-4 w-4 text-amber-500" />
            </button>

            <button
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:bg-clinic-card"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            <button
              onClick={toggleTheme}
              className="rounded-xl border border-clinic-border bg-clinic-subtle p-2 text-clinic-ink transition hover:bg-clinic-card"
            >
              {themeMode === 'light' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isAr ? 'خروج' : 'Exit'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="mx-auto mt-3 flex max-w-[1600px] gap-1.5 overflow-x-auto pb-1">
          {visibleNavItems.map((nav) => {
            const Icon = nav.icon;
            const active = activeSection === nav.id;
            return (
              <button
                key={nav.id}
                onClick={() => setActiveSection(nav.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-clinic-subtle/70 text-clinic-secondary hover:bg-clinic-subtle hover:text-clinic-ink'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{isAr ? nav.labelAr : nav.labelEn}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-[1600px] p-4 sm:p-6">
        {saveToast && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-3 text-xs font-bold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4" />
            <span>{saveToast}</span>
          </div>
        )}

        {/* ================================================================
            SECTION 1: SMART QUEUE & WHATSAPP AUTOMATION
            ================================================================ */}
        {activeSection === 'queue' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Queue List & Quick Booking */}
            <div className="space-y-5 lg:col-span-8">
              {/* Quick Add Patient to Queue */}
              <form
                onSubmit={handleAddQueuePatient}
                className="grid grid-cols-1 gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-sm sm:grid-cols-4"
              >
                <input
                  type="text"
                  required
                  value={newBookingName}
                  onChange={(e) => setNewBookingName(e.target.value)}
                  placeholder={isAr ? 'اسم المريض الثلاثي...' : 'Patient Full Name...'}
                  className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
                />
                <input
                  type="text"
                  required
                  value={newBookingPhone}
                  onChange={(e) => setNewBookingPhone(e.target.value)}
                  placeholder={isAr ? 'رقم واتساب (077...)' : 'WhatsApp Phone...'}
                  className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
                />
                <select
                  value={newBookingType}
                  onChange={(e) =>
                    setNewBookingType(e.target.value as typeof newBookingType)
                  }
                  className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink outline-none"
                >
                  <option value="new">{isAr ? 'كشف جديد' : 'New Visit'}</option>
                  <option value="follow-up">{isAr ? 'مراجعة' : 'Follow-up'}</option>
                  <option value="waitlist">{isAr ? 'قائمة انتظار سريعة' : 'Fast Waitlist'}</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{isAr ? 'إضافة للطابور' : 'Add to Queue'}</span>
                </button>
              </form>

              {/* Active Queue Table */}
              <div className="overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border bg-clinic-subtle px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-teal-600" />
                    <h3 className="text-sm font-bold text-clinic-ink">
                      {isAr
                        ? `طابور المراجعين اليوم (${queue.length})`
                        : `Today's Dynamic Queue (${queue.length})`}
                    </h3>
                  </div>
                  <span className="text-xs text-clinic-secondary">
                    {isAr
                      ? `متوسط وقت الفحص: ${bookingSettings.avgConsultMinutes} دقائق`
                      : `Avg Slot: ${bookingSettings.avgConsultMinutes} min`}
                  </span>
                </div>

                <div className="divide-y divide-clinic-border">
                  {queue.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-clinic-subtle/40"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/15 font-mono text-sm font-extrabold text-teal-700 dark:text-teal-300">
                          #{item.ticketNumber}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 text-sm font-bold text-clinic-ink">
                            <span>{item.patientName}</span>
                            <span className="rounded-full bg-clinic-subtle px-2 py-0.5 text-[10px] font-semibold text-clinic-secondary">
                              {item.visitType === 'new'
                                ? 'كشف جديد'
                                : item.visitType === 'follow-up'
                                ? 'مراجعة'
                                : 'انتظار سريع'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-clinic-secondary">
                            {item.patientPhone} •{' '}
                            <strong className="text-teal-600 dark:text-teal-400">
                              {item.expectedTimeFormatted}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canViewClinical && (
                          <button
                            onClick={() => {
                              const found = patients.find(
                                (p) => p.fullName === item.patientName
                              );
                              if (found) setSelectedPatientId(found.id);
                              setActiveSection('consultation');
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                          >
                            <Stethoscope className="h-3.5 w-3.5" />
                            <span>{isAr ? 'بدء الفحص' : 'Consult'}</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleSendRecoveryWhatsApp(item)}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-300"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{isAr ? 'متابعة واتساب' : 'WhatsApp'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* WhatsApp Bot Live Simulator */}
            <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm lg:col-span-4">
              <div className="flex items-center gap-2.5 border-b border-clinic-border pb-3">
                <MessageSquare className="h-5 w-5 text-emerald-600" />
                <div>
                  <h4 className="text-sm font-bold text-clinic-ink">
                    {isAr
                      ? 'محاكي بوت واتساب الذكي للعيادة'
                      : 'Clinic WhatsApp Bot Simulator'}
                  </h4>
                  <p className="text-xs text-clinic-secondary">
                    {isAr
                      ? 'اختبر الحجز الآلي، الاستعلام بكلمة (دوري)، أو التأكيد برقم (1)'
                      : 'Test automated booking, status check, or confirmation'}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <input
                  type="text"
                  value={waSimPhone}
                  onChange={(e) => setWaSimPhone(e.target.value)}
                  placeholder="رقم المراجع (077...)"
                  className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 font-mono text-xs text-clinic-ink"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={waSimText}
                    onChange={(e) => setWaSimText(e.target.value)}
                    placeholder="اكتب رسالة المريض (مثال: مرحبا / دوري / 1)..."
                    className="flex-1 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink"
                  />
                  <button
                    onClick={handleSimulateWhatsAppInbound}
                    className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    إرسال
                  </button>
                </div>
              </div>

              {waSimReplyLog.length > 0 && (
                <div className="space-y-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    رد النظام الآلي عبر WhatsApp Cloud API:
                  </div>
                  {waSimReplyLog.map((msg, i) => (
                    <pre
                      key={i}
                      className="whitespace-pre-wrap rounded-lg bg-clinic-card p-2.5 font-sans text-xs leading-relaxed text-clinic-ink shadow-sm"
                    >
                      {msg}
                    </pre>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================
            SECTION 2: ACTIVE CLINICAL CONSULTATION & SAFETY COPILOT
            ================================================================ */}
        {activeSection === 'consultation' && canViewClinical && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left 8 Columns: Patient Context, Voice Modal Launcher, Notes & Rx */}
            <div className="space-y-5 lg:col-span-8">
              {/* Patient Header & Vitals Bar */}
              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-clinic-border pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600/15 font-bold text-teal-700 dark:text-teal-300">
                      <UserCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <select
                        value={selectedPatientId}
                        onChange={(e) => {
                          setSelectedPatientId(e.target.value);
                          setOverriddenSignalIds([]);
                        }}
                        className="rounded-lg bg-transparent text-base font-extrabold text-clinic-ink outline-none"
                      >
                        {patients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName} ({p.fileNumber})
                          </option>
                        ))}
                      </select>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-clinic-secondary">
                        <span>
                          {activePatient.age}{' '}
                          {activePatient.ageUnit === 'months' ? 'شهر' : 'سنة'} •{' '}
                          {activePatient.gender === 'male' ? 'ذكر' : 'أنثى'}
                        </span>
                        {activePatient.isPregnant && (
                          <span className="rounded-full bg-pink-500/15 px-2 py-0.5 font-bold text-pink-700 dark:text-pink-300">
                            حامل (Pregnant)
                          </span>
                        )}
                        {activePatient.allergies.length > 0 && (
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-bold text-rose-700 dark:text-rose-300">
                            حساسية: {activePatient.allergies.join(', ')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleSaveVisit}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{isAr ? 'حفظ وإنهاء الزيارة' : 'Save & Complete Visit'}</span>
                  </button>
                </div>

                {/* Vitals Inputs */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                  {[
                    { key: 'bp', label: 'BP (mmHg)', placeholder: '120/80' },
                    { key: 'hr', label: 'HR (bpm)', placeholder: '75' },
                    { key: 'temp', label: 'Temp (°C)', placeholder: '37.0' },
                    { key: 'spo2', label: 'SpO₂ (%)', placeholder: '98' },
                    { key: 'rbs', label: 'RBS (mg/dL)', placeholder: '105' },
                    { key: 'weight', label: 'Weight (kg)', placeholder: '70' },
                  ].map((v) => (
                    <div
                      key={v.key}
                      className="rounded-xl border border-clinic-border bg-clinic-subtle/50 p-2"
                    >
                      <label className="block font-mono text-[10px] font-bold text-clinic-secondary">
                        {v.label}
                      </label>
                      <input
                        type="text"
                        value={vitals[v.key as keyof typeof vitals]}
                        onChange={(e) =>
                          setVitals((prev) => ({
                            ...prev,
                            [v.key]: e.target.value,
                          }))
                        }
                        placeholder={v.placeholder}
                        className="mt-0.5 w-full bg-transparent font-mono text-xs font-bold text-clinic-ink outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Voice Full Report Studio Launcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-600/25 bg-gradient-to-l from-teal-600/10 to-clinic-card p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-clinic-ink">
                      {isAr
                        ? 'المساعد الصوتي للتقرير الطبي الشامل (Voice Full Report)'
                        : 'AI Voice-to-Full-Report Studio'}
                    </div>
                    <div className="text-[11px] text-clinic-secondary">
                      {isAr
                        ? 'سجّل المقابلة السريرية لتوليد الشكوى، الفحص، التشخيص، التحاليل، والوصفة تلقائياً'
                        : 'Record consultation to auto-fill HPI, exam, diagnosis, labs & Rx'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setVoiceModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700"
                >
                  <Mic className="h-4 w-4" />
                  <span>{isAr ? 'فتح استوديو التقرير الصوتي' : 'Open Voice Report Studio'}</span>
                </button>
              </div>

              {/* Clinical Documentation Fields */}
              <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-bold text-clinic-ink">
                      {isAr ? 'الشكوى الرئيسية (Chief Complaint)' : 'Chief Complaint'}
                    </label>
                    <select
                      onChange={(e) => {
                        if (e.target.value) setChiefComplaint(e.target.value);
                      }}
                      value=""
                      className="max-w-[240px] rounded-lg border border-clinic-border bg-clinic-subtle px-2 py-1 text-[11px] text-clinic-secondary"
                    >
                      <option value="">
                        {isAr ? '+ قالب سريع للاختصاص' : '+ Quick Template'}
                      </option>
                      {ccSuggestions.map((item) => (
                        <option key={item.id} value={item.value}>
                          {item.value.slice(0, 60)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2.5 text-xs text-clinic-ink outline-none focus:border-teal-600"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                      {isAr
                        ? 'القصة المرضية (History of Present Illness)'
                        : 'History of Present Illness'}
                    </label>
                    <textarea
                      rows={3}
                      value={hpi}
                      onChange={(e) => setHpi(e.target.value)}
                      className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                      {isAr
                        ? 'نتائج الفحص السريري (Examination Findings)'
                        : 'Examination Findings'}
                    </label>
                    <textarea
                      rows={3}
                      value={examFindings}
                      onChange={(e) => setExamFindings(e.target.value)}
                      className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-bold text-clinic-ink">
                        {isAr ? 'التشخيص السريري (Diagnosis / ICD-10)' : 'Diagnosis'}
                      </label>
                      <select
                        onChange={(e) => {
                          if (e.target.value) setDiagnosis(e.target.value);
                        }}
                        value=""
                        className="max-w-[200px] rounded-lg border border-clinic-border bg-clinic-subtle px-2 py-1 text-[11px] text-clinic-secondary"
                      >
                        <option value="">
                          {isAr ? '+ تشخيص شائع' : '+ Common Diagnosis'}
                        </option>
                        {dxSuggestions.map((item) => (
                          <option key={item.id} value={item.value}>
                            {item.value.slice(0, 60)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={diagnosis}
                      onChange={(e) => setDiagnosis(e.target.value)}
                      className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2.5 text-xs font-bold text-clinic-ink outline-none focus:border-teal-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                      {isAr
                        ? 'التوصيات والمتابعة (Clinical Advice & Follow-up)'
                        : 'Clinical Advice & Follow-up'}
                    </label>
                    <input
                      type="text"
                      value={clinicalAdvice}
                      onChange={(e) => setClinicalAdvice(e.target.value)}
                      placeholder={
                        isAr
                          ? 'مثال: الراحة، الإكثار من السوائل، مراجعة بعد 7 أيام...'
                          : 'Rest, hydration, follow-up in 7 days...'
                      }
                      className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2.5 text-xs text-clinic-ink outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              </div>

              {/* Electronic Prescription (Rx) Builder */}
              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Pill className="h-4 w-4 text-teal-600" />
                    <h4 className="text-sm font-bold text-clinic-ink">
                      {isAr
                        ? 'الوصفة العلاجية الإلكترونية (Electronic Rx)'
                        : 'Electronic Prescription (Rx)'}
                    </h4>
                  </div>

                  {/* Quick Specialty Medication Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {specialty.commonMedications.slice(0, 4).map((m, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setPrescriptions((prev) => [
                            ...prev,
                            {
                              id: `rx-${Date.now()}-${idx}`,
                              drugName: m.drugName,
                              genericName: m.genericName,
                              dosage: m.dosage,
                              frequency: m.frequency,
                              duration: m.duration,
                              instructions: m.instructions,
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-clinic-border bg-clinic-subtle px-2.5 py-1 text-[11px] font-semibold text-clinic-ink hover:border-teal-600"
                      >
                        <Plus className="h-3 w-3 text-teal-600" />
                        <span>{m.drugName.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {prescriptions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-clinic-border p-5 text-center text-xs text-clinic-secondary">
                    {isAr
                      ? 'اضغط على أي دواء سريع أعلاه لإضافته إلى الوصفة، وسيقوم محرك الأمان بفحصه فوراً.'
                      : 'Click any quick medication above to add to Rx; the safety engine checks in real time.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {prescriptions.map((med, i) => (
                      <div
                        key={med.id}
                        className="grid grid-cols-1 gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3 sm:grid-cols-12 sm:items-center"
                      >
                        <div className="sm:col-span-4">
                          <input
                            type="text"
                            value={med.drugName}
                            onChange={(e) =>
                              setPrescriptions((prev) =>
                                prev.map((x, idx) =>
                                  idx === i ? { ...x, drugName: e.target.value } : x
                                )
                              )
                            }
                            className="w-full rounded-lg border border-clinic-border bg-clinic-card px-2.5 py-1.5 font-mono text-xs font-bold text-clinic-ink"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <input
                            type="text"
                            value={med.dosage}
                            onChange={(e) =>
                              setPrescriptions((prev) =>
                                prev.map((x, idx) =>
                                  idx === i ? { ...x, dosage: e.target.value } : x
                                )
                              )
                            }
                            className="w-full rounded-lg border border-clinic-border bg-clinic-card px-2.5 py-1.5 text-xs text-clinic-ink"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <input
                            type="text"
                            value={med.frequency}
                            onChange={(e) =>
                              setPrescriptions((prev) =>
                                prev.map((x, idx) =>
                                  idx === i ? { ...x, frequency: e.target.value } : x
                                )
                              )
                            }
                            className="w-full rounded-lg border border-clinic-border bg-clinic-card px-2.5 py-1.5 text-xs text-clinic-ink"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <input
                            type="text"
                            value={med.duration}
                            onChange={(e) =>
                              setPrescriptions((prev) =>
                                prev.map((x, idx) =>
                                  idx === i ? { ...x, duration: e.target.value } : x
                                )
                              )
                            }
                            className="w-full rounded-lg border border-clinic-border bg-clinic-card px-2.5 py-1.5 text-xs text-clinic-ink"
                          />
                        </div>
                        <div className="flex justify-end sm:col-span-1">
                          <button
                            onClick={() =>
                              setPrescriptions((prev) =>
                                prev.filter((_, idx) => idx !== i)
                              )
                            }
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Procedures & Diagnostics Quick Chips */}
                <div className="mt-4 grid grid-cols-1 gap-4 border-t border-clinic-border pt-4 md:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-xs font-bold text-clinic-ink">
                      {isAr ? 'الإجراءات الطبية المنفذة:' : 'Procedures Performed:'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {specialty.proceduresTemplates.slice(0, 4).map((proc, idx) => {
                        const added = procedures.some((p) => p.name === proc.name);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (added) {
                                setProcedures((prev) =>
                                  prev.filter((p) => p.name !== proc.name)
                                );
                              } else {
                                setProcedures((prev) => [
                                  ...prev,
                                  { ...proc, id: `proc-${Date.now()}-${idx}` },
                                ]);
                              }
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              added
                                ? 'border-teal-600 bg-teal-600 text-white'
                                : 'border-clinic-border bg-clinic-subtle text-clinic-ink'
                            }`}
                          >
                            {proc.name.split('(')[0].trim()}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-bold text-clinic-ink">
                      {isAr ? 'التحاليل والأشعة المطلوبة:' : 'Diagnostic Orders:'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {specialty.commonDiagnostics.slice(0, 4).map((diag, idx) => {
                        const added = diagnostics.some((d) => d.name === diag.name);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (added) {
                                setDiagnostics((prev) =>
                                  prev.filter((d) => d.name !== diag.name)
                                );
                              } else {
                                setDiagnostics((prev) => [
                                  ...prev,
                                  {
                                    id: `diag-${Date.now()}-${idx}`,
                                    type: diag.type,
                                    name: diag.name,
                                    urgency: diag.urgency || 'routine',
                                  },
                                ]);
                              }
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              added
                                ? 'border-sky-600 bg-sky-600 text-white'
                                : 'border-clinic-border bg-clinic-subtle text-clinic-ink'
                            }`}
                          >
                            {diag.name.split('(')[0].trim()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 4 Columns: LOGOS Real-Time Clinical Safety Copilot */}
            <div className="space-y-4 lg:col-span-4">
              <div className="sticky top-28 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
                <div className="flex items-center justify-between border-b border-clinic-border pb-3">
                  <div className="flex items-center gap-2">
                    <HeartPulse className="h-5 w-5 text-teal-600" />
                    <div>
                      <h4 className="text-sm font-bold text-clinic-ink">
                        {isAr
                          ? 'مساعد الأمان السريري اللحظي'
                          : 'LOGOS Clinical Safety Copilot'}
                      </h4>
                      <p className="text-[11px] text-clinic-secondary">
                        {isAr
                          ? 'فحص التحسس، الجرعات، الحمل، الكلى، والتداخلات'
                          : 'Allergy, Dose, Pregnancy, Renal & DDI Guard'}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                      safetySignals.some((s) => s.severity === 'critical')
                        ? 'bg-rose-600 text-white'
                        : safetySignals.length > 0
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {safetySignals.length === 0
                      ? isAr
                        ? 'آمن ✓'
                        : 'Clear ✓'
                      : `${safetySignals.length} ${isAr ? 'تنبيه' : 'Alert'}`}
                  </span>
                </div>

                {safetySignals.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-center">
                    <ShieldCheck className="mx-auto h-8 w-8 text-emerald-600" />
                    <p className="mt-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                      {isAr
                        ? 'لا توجد تعارضات دوائية أو تحسسية أو علامات خطر مسجلة حالياً.'
                        : 'No drug interactions, allergy conflicts, or red-flag vitals detected.'}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {safetySignals.map((sig) => {
                      const isCrit = sig.severity === 'critical';
                      return (
                        <div
                          key={sig.id}
                          className={`rounded-2xl border p-3.5 ${
                            isCrit
                              ? 'border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-100'
                              : 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {isCrit ? (
                              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                            ) : (
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                            )}
                            <div className="text-xs font-extrabold">
                              {isAr ? sig.titleAr : sig.titleEn}
                            </div>
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed opacity-90">
                            {isAr ? sig.detailAr : sig.detailEn}
                          </p>

                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            {sig.safeAlternative && (
                              <button
                                onClick={() => {
                                  const offending = sig.involvedItems?.[0] || '';
                                  setPrescriptions((prev) =>
                                    prev.map((m) =>
                                      m.drugName
                                        .toLowerCase()
                                        .includes(offending.toLowerCase())
                                        ? {
                                            ...m,
                                            drugName: sig.safeAlternative!,
                                            dosage: 'حسب البديل الآمن',
                                          }
                                        : m
                                    )
                                  );
                                }}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                {isAr
                                  ? `استبدال بـ ${sig.safeAlternative}`
                                  : `Switch to ${sig.safeAlternative}`}
                              </button>
                            )}

                            <button
                              onClick={() =>
                                setOverriddenSignalIds((prev) => [...prev, sig.id])
                              }
                              className="rounded-lg border border-current/25 px-2.5 py-1 text-[10px] font-semibold opacity-80 hover:opacity-100"
                            >
                              {isAr ? 'تجاوز موثّق' : 'Acknowledge'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            SECTION 3: 3D ANATOMY / DENTAL OR PEDIATRICS SUITE
            ================================================================ */}
        {activeSection === 'anatomy_or_pediatrics' && canViewClinical && (
          <>
            {specialty.enablePediatricsTools ? (
              <PediatricsClinicalSuite
                lang={lang}
                patientName={activePatient.fullName}
                patientPhone={activePatient.phone}
                pediatricsData={pediatricsData}
                onChangePediatricsData={setPediatricsData}
                clinicName={clinicSettings.clinicName}
              />
            ) : (
              <InteractiveAnatomyStudio
                modelType={specialty.primary3DModel}
                specialtyNameAr={specialty.nameAr}
                specialtyNameEn={specialty.nameEn}
                enableBeforeAfter={specialty.enableBeforeAfterGallery}
                lang={lang}
                pins={anatomyPins}
                onChangePins={setAnatomyPins}
                dentalChart={dentalChart}
                onChangeDentalChart={setDentalChart}
                snapshots={anatomySnapshots}
                onAddSnapshot={(snap) =>
                  setAnatomySnapshots((prev) => [snap, ...prev])
                }
                beforeAfterPairs={beforeAfterPairs}
                onAddBeforeAfterPair={(pair) =>
                  setBeforeAfterPairs((prev) => [pair, ...prev])
                }
                patientId={activePatient.id}
                visitId={currentVisitDraft.id}
              />
            )}
          </>
        )}

        {/* ================================================================
            SECTION 4: PATIENT EMR DIRECTORY (STRICT RBAC PROJECTION)
            ================================================================ */}
        {activeSection === 'patients' && (
          <div className="overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-sm">
            <div className="border-b border-clinic-border bg-clinic-subtle px-5 py-4">
              <h3 className="text-sm font-bold text-clinic-ink">
                {canViewClinical
                  ? isAr
                    ? 'سجلات المرضى الإلكترونية الشاملة (EMR)'
                    : 'Complete Electronic Medical Records (EMR)'
                  : isAr
                  ? 'دليل المراجعين الإداري (مقيد بصلاحيات الاستقبال)'
                  : 'Reception Patient Directory (RBAC Filtered)'}
              </h3>
            </div>
            <div className="divide-y divide-clinic-border">
              {patients.map((pat) => {
                const safePat = toReceptionSafePatient(pat);
                return (
                  <div
                    key={pat.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                  >
                    <div>
                      <div className="text-sm font-bold text-clinic-ink">
                        {safePat.fullName}{' '}
                        <span className="font-mono text-xs text-clinic-muted">
                          ({pat.fileNumber})
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-clinic-secondary">
                        {safePat.phone} • {safePat.age}{' '}
                        {pat.ageUnit === 'months' ? 'شهر' : 'سنة'}
                        {canViewClinical && pat.chronicDiseases.length > 0 && (
                          <span className="ms-2 font-semibold text-teal-700 dark:text-teal-300">
                            • الأمراض المزمنة: {pat.chronicDiseases.join(', ')}
                          </span>
                        )}
                      </div>
                    </div>

                    {canViewClinical && (
                      <button
                        onClick={() => {
                          setSelectedPatientId(pat.id);
                          setActiveSection('consultation');
                        }}
                        className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700"
                      >
                        {isAr ? 'فتح الملف السريري' : 'Open Clinical Chart'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {visits.length > 0 && (
              <div className="border-t border-clinic-border bg-clinic-subtle/40 p-5">
                <h4 className="mb-2 text-xs font-bold text-clinic-ink">
                  {isAr ? 'سجل الزيارات المحفوظة حديثاً:' : 'Recently Saved Visits:'}
                </h4>
                <div className="space-y-2">
                  {visits.map((v) => {
                    const safeVisit = toReceptionSafeVisit(
                      v,
                      specialty.nameAr,
                      clinicSettings.doctorName
                    );
                    return (
                      <div
                        key={v.id}
                        className="flex items-center justify-between rounded-xl border border-clinic-border bg-clinic-card px-4 py-2.5 text-xs"
                      >
                        <div>
                          <strong>{safeVisit.patientName}</strong> —{' '}
                          <span>{safeVisit.specialtyNameAr}</span>
                          {canViewClinical && v.diagnosis && (
                            <span className="ms-2 font-bold text-teal-700 dark:text-teal-300">
                              [{v.diagnosis}]
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-clinic-muted">
                          {v.visitDate}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================
            SECTION 5: PRINT STUDIO
            ================================================================ */}
        {activeSection === 'print_studio' && canViewClinical && (
          <PrintDocumentStudio
            clinicSettings={clinicSettings}
            onUpdatePrintDesign={(design) =>
              setClinicSettings((prev) => ({ ...prev, printDesign: design }))
            }
            activeVisit={currentVisitDraft}
            lang={lang}
            onRecordPrintAudit={(mode, paperSize) =>
              recordAuditLog({
                id: `aud-print-${Date.now()}`,
                action:
                  mode === 'prescription_only'
                    ? 'prescription_printed'
                    : 'report_printed',
                actorName: clinicSettings.doctorName,
                targetLabel: activePatient.fullName,
                details: `${mode} (${paperSize})`,
                createdAt: new Date().toISOString(),
              })
            }
          />
        )}

        {/* ================================================================
            SECTION 6: FINANCE ANALYTICS
            ================================================================ */}
        {activeSection === 'finance' && canViewClinical && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
                <div className="text-xs font-semibold text-clinic-secondary">
                  {isAr ? 'إجمالي الإيرادات' : 'Total Revenue'}
                </div>
                <div className="mt-2 font-mono text-2xl font-extrabold text-emerald-600">
                  {totalRevenue.toLocaleString()} {clinicSettings.currency}
                </div>
              </div>
              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
                <div className="text-xs font-semibold text-clinic-secondary">
                  {isAr ? 'إجمالي المصاريف التشغيلية' : 'Total Expenses'}
                </div>
                <div className="mt-2 font-mono text-2xl font-extrabold text-rose-600">
                  {totalExpenses.toLocaleString()} {clinicSettings.currency}
                </div>
              </div>
              <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
                <div className="text-xs font-semibold text-clinic-secondary">
                  {isAr ? 'صافي الربح' : 'Net Profit'}
                </div>
                <div className="mt-2 font-mono text-2xl font-extrabold text-teal-600">
                  {netProfit.toLocaleString()} {clinicSettings.currency}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-sm font-bold text-clinic-ink">
                  {isAr ? 'سجل المصاريف التشغيلية للعيادة' : 'Clinic Expense Ledger'}
                </h4>
                <button
                  onClick={() =>
                    setExpenses((prev) => [
                      ...prev,
                      {
                        id: `exp-${Date.now()}`,
                        title: 'مصاريف تشغيلية إضافية',
                        category: 'other',
                        amount: 50000,
                        date: new Date().toISOString().split('T')[0],
                      },
                    ])
                  }
                  className="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  + إضافة مصروف
                </button>
              </div>
              <div className="divide-y divide-clinic-border text-xs">
                {expenses.map((exp) => (
                  <div key={exp.id} className="flex justify-between py-2.5">
                    <span>{exp.title}</span>
                    <span className="font-mono font-bold text-rose-600">
                      -{exp.amount.toLocaleString()} {clinicSettings.currency}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            SECTION 7: SETTINGS, RECEPTION INVITES & BACKUP
            ================================================================ */}
        {activeSection === 'settings' && canViewClinical && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Clinic Identity */}
            <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
              <h3 className="text-sm font-bold text-clinic-ink">
                {isAr ? 'بيانات العيادة والطبيب' : 'Clinic & Doctor Profile'}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                    اسم العيادة
                  </label>
                  <input
                    type="text"
                    value={clinicSettings.clinicName}
                    onChange={(e) =>
                      setClinicSettings((p) => ({ ...p, clinicName: e.target.value }))
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                    اسم الطبيب
                  </label>
                  <input
                    type="text"
                    value={clinicSettings.doctorName}
                    onChange={(e) =>
                      setClinicSettings((p) => ({ ...p, doctorName: e.target.value }))
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                    العنوان
                  </label>
                  <input
                    type="text"
                    value={clinicSettings.address}
                    onChange={(e) =>
                      setClinicSettings((p) => ({ ...p, address: e.target.value }))
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-clinic-secondary">
                    رقم الهاتف
                  </label>
                  <input
                    type="text"
                    value={clinicSettings.phone}
                    onChange={(e) =>
                      setClinicSettings((p) => ({ ...p, phone: e.target.value }))
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink"
                  />
                </div>
              </div>
            </div>

            {/* Staff RBAC Invite & Backup */}
            <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
              <h3 className="text-sm font-bold text-clinic-ink">
                {isAr
                  ? 'إصدار رمز دخول لموظف الاستقبال والنسخ الاحتياطي'
                  : 'Receptionist RBAC Invite & EMR Backup'}
              </h3>
              <p className="text-xs text-clinic-secondary">
                {isAr
                  ? 'أنشئ رمز دعوة مشفر لموظف الاستقبال لإدارة الحجوزات والطابور دون كشف السجلات الطبية.'
                  : 'Generate a cryptographic invite token for reception staff with strict clinical isolation.'}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    const inv = issueReceptionInviteToken({
                      clinicId: 'clinic-main-01',
                      clinicName: clinicSettings.clinicName,
                      doctorName: clinicSettings.doctorName,
                    });
                    setGeneratedInviteCode(inv.inviteCode);
                  }}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  {isAr ? '+ توليد رمز دعوة استقبال' : '+ Generate Reception Invite'}
                </button>

                {generatedInviteCode && (
                  <span className="rounded-xl border border-teal-600/40 bg-teal-600/10 px-3 py-2 font-mono text-xs font-extrabold text-teal-700 dark:text-teal-300">
                    {generatedInviteCode}
                  </span>
                )}
              </div>

              <div className="border-t border-clinic-border pt-4">
                <button
                  onClick={handleExportFullBackup}
                  className="inline-flex items-center gap-2 rounded-xl border border-clinic-border bg-clinic-subtle px-4 py-2.5 text-xs font-bold text-clinic-ink hover:bg-clinic-card"
                >
                  <Download className="h-4 w-4 text-teal-600" />
                  <span>
                    {isAr
                      ? 'تصدير نسخة احتياطية كاملة للسجلات (JSON)'
                      : 'Export Full EMR JSON Backup'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modals */}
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
          isPregnant: activePatient.isPregnant,
          isBreastfeeding: activePatient.isBreastfeeding,
          allergies: activePatient.allergies,
          chronicDiseases: activePatient.chronicDiseases,
          currentMedications: activePatient.currentMedications,
          latestWeightKg: Number(vitals.weight) || activePatient.latestWeightKg,
          latestEgfr: activePatient.latestEgfr,
        }}
        currentVitals={vitals}
        onApplyFullReport={handleApplyVoiceFullReport}
      />

      <ClinicalCalculatorsModal
        isOpen={calculatorsOpen}
        onClose={() => setCalculatorsOpen(false)}
        specialtyId={clinicSettings.specialtyId}
        lang={lang}
        patientContext={{
          patientId: activePatient.id,
          age: activePatient.age,
          sex: activePatient.gender,
          weightKg: Number(vitals.weight) || activePatient.latestWeightKg,
          heightCm: Number(vitals.height) || 170,
          sbp: Number(vitals.bp.split('/')[0]) || 120,
          dbp: Number(vitals.bp.split('/')[1]) || 80,
          hr: Number(vitals.hr) || 75,
        }}
        onInsertResultToNote={(summary) =>
          setExamFindings((prev) => (prev ? `${prev}\n${summary}` : summary))
        }
      />

      <SuperAdminOwnerModal
        isOpen={ownerModalOpen}
        onClose={() => setOwnerModalOpen(false)}
      />
    </div>
  );
}
