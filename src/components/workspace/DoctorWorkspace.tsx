'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  HardDrive,
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ChevronsLeft,
  ChevronsRight,
  Bell,
  BellRing,
  Boxes,
  CalendarClock,
  Bot,
  Box,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DollarSign,
  Receipt,
  Calculator,
  FileText,
  FlaskConical,
  Languages,
  Lock,
  Cloud,
  CloudOff,
  Menu,
  MessageSquare,
  Moon,
  PauseCircle,
  Phone,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Sun,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
  XCircle,
  Baby,
  FileUp,
  History,
} from 'lucide-react';
import { LogosVisualIdentity } from '@/components/LogosVisualIdentity';
import {
  ClinicalEncounterDraft,
} from '@/lib/lan-sync-store';
import {
  canSwitchToRoom,
  DEFAULT_ACCESS_POLICY,
  hasClinicPermission,
} from '@/lib/rbac';
import { useClinicRealtimeSync } from '@/lib/useClinicRealtimeSync';
import { PediatricWorkspace } from '@/components/pediatrics/PediatricWorkspace';
import { DictationButton, VoiceInputProvider } from '@/components/voice/DictationButton';
import { DocumentImport } from '@/components/import/DocumentImport';
import { ClinicProfileSettings } from '@/components/settings/ClinicProfileSettings';
import { ClinicAiPanel } from '@/components/settings/ClinicAiPanel';
import { ClinicScheduleSettings } from '@/components/settings/ClinicScheduleSettings';
import { BookingSlotPicker, bookingRejectMessage, localToday } from '@/components/scheduling/BookingSlotPicker';
import { BulkPostponeDialog } from '@/components/scheduling/BulkPostponeDialog';
import { InventoryPanel } from '@/components/inventory/InventoryPanel';
import { RecallPanel } from '@/components/retention/RecallPanel';
import { ClinicCalendar, type CalendarScope } from '@/components/calendar/ClinicCalendar';
import { bySeeOrder } from '@/lib/calendar/board';
import { PersonalReminders } from '@/components/calendar/PersonalForms';
import { AppearanceSettings } from '@/components/settings/AppearanceSettings';
import { InterfaceStyleSettings } from '@/components/settings/InterfaceStyleSettings';
import { SURFACE_THEME_STORAGE_KEY } from '@/lib/theme/surfaceThemes';
import { PatientTimelinePanel } from '@/components/clinical/PatientTimelinePanel';
import { ageYears as patientAgeYears, latestVersion, normalizeVisitContent, parseVitals, patientVisits, significantChanges, VITAL_LABEL, type SignedVisit } from '@/lib/clinical/visits';
import { copilotStateStyle } from '@/components/ai/CopilotStateCard';
import type { CopilotSignals, CopilotStatus } from '@/lib/clinical/copilot-state';
import { preRxReview, reviewPatientOf, unacknowledged } from '@/lib/clinical/pre-rx-review';
import { PreRxReviewPanel } from '@/components/clinical/PreRxReviewPanel';
import { QueueInsightsPanel, sourceText, useQueueInsights } from '@/components/scheduling/QueueInsights';
import { isFrequentNoShow } from '@/lib/scheduling/queue-insights';
import { SubscriptionUsagePanel } from '@/components/settings/SubscriptionUsagePanel';
import { TelemetryPanel } from '@/components/settings/TelemetryPanel';
import { PortalPanel } from '@/components/settings/PortalPanel';
import { UsageAlertBanner } from '@/components/settings/UsageAlertBanner';
import { ImportCenter } from '@/components/import/ImportCenter';
import {
  AppointmentQueueStatus,
  PlatformRole,
  RoomMode,
  UnifiedAppointment,
  UnifiedPatient,
} from '@/types/clinic-platform';
import {
  ConsultationStageId,
  ConsultationWorkflowPanel,
} from '@/components/consultation/ConsultationWorkflowPanel';
import { DynamicClinicalCopilot } from '@/components/ai/DynamicClinicalCopilot';
import { FloatingCopilot, robotStateForChat } from '@/components/ai/FloatingCopilot';
import { AgentChat, type AgentChatState } from '@/components/ai/AgentChat';
import type { RobotAnimationState } from '@/components/ai/LogosRobotMascot3D';
import type { AssistantPage } from '@/lib/ai/orchestrator';
import { FinancialPerformanceModule } from '@/components/finance/FinancialPerformanceModule';
import type { CandidatePrescriptionItem, ClinicalInputSnapshot } from '@/lib/clinical-safety-gate';
import {
  applyVisitToEncounter,
  clinicSettingsFromSnapshot,
  encounterToVisit,
  unifiedPatientToRecord,
} from '@/lib/encounter-visit-adapter';
import type { ClinicExpenseRecord, ClinicalVisit, SpecialtyId } from '@/types/logos';
import { Anatomy3DLoader } from '@/components/anatomy/Anatomy3DLoader';
import ClinicFinanceDashboard from '@/components/finance/ClinicFinanceDashboard';
import { BillingPanel } from '@/components/finance/BillingPanel';
import { ProfitInsightsPanel } from '@/components/finance/ProfitInsightsPanel';
import { ExecutiveConsultantPanel } from '@/components/finance/ExecutiveConsultantPanel';
import { MonitoringBell } from '@/components/monitoring/MonitoringBell';
import { PillNav } from '@/components/ui/glass/PillNav';
import { crossFade } from '@/lib/ui/transitions';
import { ClinicOverviewPanel } from '@/components/overview/ClinicOverviewPanel';
import { BenchmarkPanel } from '@/components/overview/BenchmarkPanel';
import { VisitConflictDialog } from '@/components/clinical/VisitConflictDialog';
import { AiTasksPanel } from '@/components/ai/AiTasksPanel';
import { agentEnabled } from '@/lib/clinic-profile';
import { unbilledVisits } from '@/lib/finance/billing';

// Keys used by older builds that kept finance data in the browser only.
const LEGACY_EXPENSES_KEY = 'logos_clinic_expenses_v1';
const LEGACY_STAFF_KEY = 'logos_clinic_staff_payroll_v2';
import { WhatsAppReminderCenter } from '@/components/whatsapp/WhatsAppReminderCenter';
import { useWhatsAppReminders } from '@/hooks/useWhatsAppReminders';
import type { SchedulableAppointment } from '@/lib/whatsapp-reminder-engine';

type WorkspaceSection =
  | 'overview'
  | 'workspace'
  | 'anatomical_models'
  | 'pediatrics'
  | 'financial_overview'
  | 'billing'
  | 'inventory'
  | 'recall'
  | 'my_calendar'
  | 'appointments_calendar'
  | 'profit_insights'
  | 'whatsapp_automation'
  | 'import_legacy'
  | 'settings';

const SPECIALTIES = [
  { id: 'internal_medicine', ar: 'الطب الباطني', en: 'Internal Medicine' },
  { id: 'pediatrics', ar: 'طب الأطفال', en: 'Pediatrics' },
  { id: 'cardiology', ar: 'أمراض القلب', en: 'Cardiology' },
  { id: 'orthopedics', ar: 'جراحة العظام والكسور', en: 'Orthopedics' },
  { id: 'obstetrics_gynecology', ar: 'النسائية والتوليد', en: 'OB/GYN' },
  { id: 'neurology', ar: 'الأمراض العصبية', en: 'Neurology' },
  { id: 'ent', ar: 'الأنف والأذن والحنجرة', en: 'ENT' },
  { id: 'general_surgery', ar: 'الجراحة العامة', en: 'General Surgery' },
];

function emptyEncounter(patientId: string, appointmentId?: string): ClinicalEncounterDraft {
  return {
    patientId,
    appointmentId,
    chiefComplaint: '',
    historyOfPresentIllness: '',
    pastMedicalHistory: '',
    vitals: { bp: '', hr: '', temp: '', spo2: '', weightKg: '' },
    examinationNotes: '',
    investigations: {
      lab: [],
      radiology: [],
      histopathology: [],
      procedures: [],
      notes: '',
    },
    diagnosisPrimary: '',
    diagnosisIcd10: '',
    differentialDiagnosis: '',
    prescriptionItems: [],
    referralTo: '',
    referralUrgency: 'routine',
    referralReason: '',
    updatedAt: new Date().toISOString(),
  };
}

export function DoctorReceptionWorkspace() {
  const {
    snapshot,
    session,
    connectionState,
    pendingCount,
    offlineRejected,
    dismissOfflineRejected,
    heldOffline,
    discardHeldOffline,
    signOut,
    lastError,
    storage,
    clearError,
    refresh,
    registerAndBook,
    editAppointment,
    reorderQueue,
    repeatAppointment,
    updateAppointmentStatus,
    saveEncounter,
    updateClinicSettings,
    addExpense,
    deleteExpense,
    upsertStaff,
    deleteStaff,
    importFinance,
    updatePatientPediatrics,
    importPatients,
    undoPatientImport,
    switchRole,
    createInvoice,
    recordPayment,
    voidInvoice,
    upsertService,
    upsertInventoryItem,
    receiveStock,
    recordInventoryMovement,
    setServiceItemUse,
    setRecallRules,
    setFollowUp,
    signVisit,
    amendVisit,
    addLabResult,
    voidLabResult,
    signOffDoseEntry,
    withdrawDoseSignOff,
    recordRecallContact,
    allowRecallContact,
    upsertCommissionRule,
    updateBranding,
    updateAiPreferences,
    addClinicMemory,
    removeClinicMemory,
    decideAiAction,
    updateSchedule,
    applyPostponement,
    undoPostponement,
    upsertClinicalTemplate,
    deleteClinicalTemplate,
    importDocuments,
    undoDocumentImport,
  } = useClinicRealtimeSync();

  const [language, setLanguage] = useState<'ar' | 'en'>('ar');
  const [importTab, setImportTab] = useState<'patients' | 'documents'>('patients');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  // Live appointments feed the WhatsApp reminder scheduler and event notifications.
  const schedulableAppointments = useMemo<SchedulableAppointment[]>(() => {
    if (!snapshot) return [];
    const consentByPatient = new Map(snapshot.patients.map((p) => [p.id, p]));
    return snapshot.appointments.map((a) => {
      const patient = consentByPatient.get(a.patientId);
      return {
        id: a.id,
        patientId: a.patientId,
        patientName: a.patientName,
        patientPhone: a.patientPhone,
        appointmentDate: a.appointmentDate,
        appointmentTime: a.scheduledTime,
        status: a.status,
        visitKind: a.visitKind,
        queueNumber: a.queueNumber,
        whatsappConsent: patient?.whatsappConsent,
        preferredLanguage: patient?.preferredLanguage,
      };
    });
  }, [snapshot]);
  const { notifyAppointmentChange, mutate: whatsappMutate } = useWhatsAppReminders(schedulableAppointments);

  const [roomMode, setRoomMode] = useState<RoomMode>('doctor');
  const [section, setSectionNow] = useState<WorkspaceSection>('workspace');
  // Section changes cross-fade the content area; the sidebar pill glides on its own.
  const setSection = useCallback((next: React.SetStateAction<WorkspaceSection>) => crossFade(() => setSectionNow(next)), []);
  // Doctors and admins start on the overview once per sign-in; reception starts on the queue.
  const overviewShownFor = useRef<string | null>(null);
  useEffect(() => {
    if (!session.userId || overviewShownFor.current === session.userId) return;
    overviewShownFor.current = session.userId;
    if (session.role === 'doctor' || session.role === 'admin') setSection('overview');
  }, [session.userId, session.role]);
  // Returning from Google's consent page: open My Calendar with the result, then drop it from the URL.
  const [calendarResult, setCalendarResult] = useState<string | null>(null);
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('calendar');
    if (!r || !/^[a-z_]{1,40}$/.test(r)) return;
    setCalendarResult(r);
    setSection('my_calendar');
    const url = new URL(window.location.href);
    url.searchParams.delete('calendar');
    window.history.replaceState(null, '', url.toString());
  }, []);
  // The two calendar entries open one board; "both" belongs to either.
  const [calendarBoth, setCalendarBoth] = useState(false);
  const [panelStage, setPanelStage] = useState<ConsultationStageId>('hx');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  // Desktop sidebar: a slim icon rail (names in hover cards), or pinned open with its toggle.
  const [railPinned, setRailPinned] = useState<boolean>(false);
  useEffect(() => {
    const read = () => {
      try {
        setRailPinned(localStorage.getItem('logos_sidebar_pinned') === '1');
      } catch {
        // storage unavailable: stay a rail
      }
    };
    read();
    // Choosing an interface style in Settings sets the menu too.
    window.addEventListener('logos:theme-changed', read);
    return () => window.removeEventListener('logos:theme-changed', read);
  }, []);
  const toggleRailPinned = () =>
    setRailPinned((p) => {
      try {
        localStorage.setItem('logos_sidebar_pinned', p ? '0' : '1');
      } catch {
        // ignore
      }
      return !p;
    });

  // Selected patient in Doctor Room (preserved across room switches)
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [draftEncounter, setDraftEncounter] = useState<ClinicalEncounterDraft | null>(null);
  // True while the doctor has edits that are not yet saved to the clinic server.
  const [draftDirty, setDraftDirty] = useState(false);
  const hydratedPatientRef = useRef<string>('');
  // Version of the station's notes the editor started from (null: started empty); sent with each save.
  const draftBaseRef = useRef<string | null>(null);
  const [visitConflict, setVisitConflict] = useState<{ mine: ClinicalEncounterDraft; theirs: ClinicalEncounterDraft | null } | null>(null);
  const [conflictBusy, setConflictBusy] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  // Patient timeline and the sign-and-finish step.
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishBusy, setFinishBusy] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [finishFollowUp, setFinishFollowUp] = useState({ date: '', note: '' });
  const [finishReason, setFinishReason] = useState('');
  // Reasons given for critical review findings, by finding id.
  const [finishAcks, setFinishAcks] = useState<Record<string, string>>({});
  const [finishNoKnownAllergies, setFinishNoKnownAllergies] = useState(false);

  // Reception filters & quick registration state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentQueueStatus>('all');
  const [quickForm, setQuickForm] = useState({
    fullName: '',
    phone: '+964',
    age: '',
    gender: 'male' as 'male' | 'female',
    allergies: '',
    whatsappConsent: true,
    visitKind: 'consultation' as UnifiedAppointment['visitKind'],
    feeIqd: '25000',
    scheduledTime: '',
    appointmentDate: localToday(),
  });
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  // Reception list: today's queue by default; upcoming shows future bookings too.
  const [dayFilter, setDayFilter] = useState<'today' | 'upcoming' | 'all'>('today');
  const [bulkPostpone, setBulkPostpone] = useState<'day' | 'stale' | null>(null);

  // Postpone modal state
  const [postponeTarget, setPostponeTarget] = useState<UnifiedAppointment | null>(null);
  const [postponeDate, setPostponeDate] = useState('');
  const [postponeReason, setPostponeReason] = useState('');

  // Role switch PIN modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [targetRole, setTargetRole] = useState<PlatformRole>('secretary');
  const [rolePin, setRolePin] = useState('');
  const [roleError, setRoleError] = useState<string | null>(null);

  const isAr = language === 'ar';
  const policy = snapshot?.accessPolicy ?? DEFAULT_ACCESS_POLICY;

  // Initialize theme from localStorage
  useEffect(() => {
    const savedTheme = localStorage.getItem('logos_theme_mode');
    const isDark = savedTheme === 'dark';
    setDarkMode(isDark);
    document.documentElement.classList.toggle('dark', isDark);

    const savedLang = localStorage.getItem('logos_ui_lang');
    if (savedLang === 'en' || savedLang === 'ar') {
      setLanguage(savedLang);
    }
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('logos_theme_mode', next ? 'dark' : 'light');
    // The quick light/dark switch returns to the standard LOGOS colours.
    localStorage.removeItem(SURFACE_THEME_STORAGE_KEY);
    window.dispatchEvent(new Event('logos:theme-changed'));
  };

  // A screen theme chosen in Settings decides light or dark; keep the switch in step.
  useEffect(() => {
    const sync = () => setDarkMode(localStorage.getItem('logos_theme_mode') === 'dark');
    window.addEventListener('logos:theme-changed', sync);
    return () => window.removeEventListener('logos:theme-changed', sync);
  }, []);

  // The page itself follows the language too: left/right styles look at every direction above them.
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  const toggleLanguage = () => {
    const next = language === 'ar' ? 'en' : 'ar';
    setLanguage(next);
    localStorage.setItem('logos_ui_lang', next);
  };

  // Enforce RBAC if role changes to secretary without doctor room access
  // (only once the server has returned the real session).
  useEffect(() => {
    if (
      session.userId &&
      roomMode === 'doctor' &&
      !canSwitchToRoom(session.role, 'doctor', policy)
    ) {
      setRoomMode('reception');
    }
  }, [policy, roomMode, session.role, session.userId]);

  // Select active in-consultation or first waiting patient automatically
  useEffect(() => {
    if (!snapshot || selectedPatientId) return;
    const inConsult = snapshot.appointments.find(
      (a) => a.status === 'in_consultation'
    );
    const first = inConsult || snapshot.appointments[0];
    if (first) {
      setSelectedPatientId(first.patientId);
    } else if (snapshot.patients[0]) {
      setSelectedPatientId(snapshot.patients[0].id);
    }
  }, [snapshot, selectedPatientId]);

  const activePatient: UnifiedPatient | null = useMemo(() => {
    if (!snapshot || !selectedPatientId) return null;
    return snapshot.patients.find((p) => p.id === selectedPatientId) || null;
  }, [snapshot, selectedPatientId]);

  const activeAppointment: UnifiedAppointment | null = useMemo(() => {
    if (!snapshot || !selectedPatientId) return null;
    return (
      snapshot.appointments.find(
        (a) =>
          a.patientId === selectedPatientId &&
          a.status !== 'completed' &&
          a.status !== 'cancelled'
      ) ||
      snapshot.appointments.find((a) => a.patientId === selectedPatientId) ||
      null
    );
  }, [snapshot, selectedPatientId]);

  // Hydrate the encounter draft when the selected patient changes. Live sync
  // updates for the SAME patient (e.g. a save from another station) are only
  // applied while the doctor has no unsaved edits, so unrelated queue activity
  // never wipes what the doctor is typing.
  const storedEncounter = snapshot && selectedPatientId ? snapshot.encounters[selectedPatientId] : undefined;
  const hasSnapshot = Boolean(snapshot);
  useEffect(() => {
    if (!hasSnapshot || !selectedPatientId) {
      hydratedPatientRef.current = '';
      setDraftEncounter(null);
      setDraftDirty(false);
      return;
    }
    if (hydratedPatientRef.current !== selectedPatientId) {
      hydratedPatientRef.current = selectedPatientId;
      draftBaseRef.current = storedEncounter?.updatedAt ?? null;
      setDraftDirty(false);
      setPanelStage('hx');
      setDraftEncounter(
        storedEncounter
          ? { ...storedEncounter }
          : emptyEncounter(selectedPatientId, activeAppointment?.id)
      );
      return;
    }
    if (!draftDirty) draftBaseRef.current = storedEncounter?.updatedAt ?? null;
    if (!draftDirty && storedEncounter) {
      setDraftEncounter((prev) =>
        prev && prev.updatedAt === storedEncounter.updatedAt ? prev : { ...storedEncounter }
      );
    }
  }, [hasSnapshot, selectedPatientId, storedEncounter, activeAppointment?.id, draftDirty]);

  const updateDraft = useCallback((patch: Partial<ClinicalEncounterDraft>) => {
    setDraftEncounter((prev) => (prev ? { ...prev, ...patch } : prev));
    setDraftDirty(true);
  }, []);

  // Adapter values for the six-step ConsultationWorkflowPanel
  const panelClinicSettings = useMemo(
    () =>
      clinicSettingsFromSnapshot({
        clinicNameAr: snapshot?.clinicNameAr ?? '',
        clinicNameEn: snapshot?.clinicNameEn ?? '',
        specialty: snapshot?.specialty ?? 'internal_medicine',
        branding: snapshot?.branding,
      }),
    [snapshot?.clinicNameAr, snapshot?.clinicNameEn, snapshot?.specialty, snapshot?.branding]
  );

  const panelPatient = useMemo(
    () => (activePatient ? unifiedPatientToRecord(activePatient) : null),
    [activePatient]
  );

  const consultationVisit = useMemo(
    () =>
      draftEncounter && activePatient
        ? encounterToVisit(
            draftEncounter,
            activePatient,
            panelClinicSettings.specialtyId,
            activeAppointment
          )
        : null,
    [draftEncounter, activePatient, panelClinicSettings.specialtyId, activeAppointment]
  );

  const handlePanelVisitChange = useCallback((nextVisit: ClinicalVisit) => {
    setDraftEncounter((prev) => (prev ? applyVisitToEncounter(prev, nextVisit) : prev));
    setDraftDirty(true);
  }, []);

  // ---- Finance: revenue = payments actually collected (slice 4). Completed
  // visits without an invoice are only counted as a reminder.
  const unbilledVisitCount = useMemo(
    () => unbilledVisits(snapshot?.appointments ?? [], snapshot?.invoices ?? []).length,
    [snapshot?.appointments, snapshot?.invoices]
  );

  // Expenses and staff payroll live on the clinic server so every station
  // (doctor + reception) sees the same ledger. The server enforces
  // manage_finances on writes and strips both lists for roles without
  // view_finances.
  const clinicExpenses: ClinicExpenseRecord[] = snapshot?.expenses ?? [];
  const clinicStaffPayroll = snapshot?.staffPayroll ?? [];
  const monthlyPayrollIqd = clinicStaffPayroll.reduce(
    (sum, s) => sum + (Number(s.baseSalary) || 0) + (Number(s.bonusOrDeduction) || 0),
    0
  );
  // Doctor names offered on invoices: from commission rules and earlier invoices.
  const practitionerNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const r of snapshot?.commissionRules ?? []) if (r.active) names.set(r.practitioner.toLowerCase(), r.practitioner);
    for (const i of snapshot?.invoices ?? []) if (i.practitioner) names.set(i.practitioner.toLowerCase(), i.practitioner);
    return Array.from(names.values()).sort();
  }, [snapshot?.commissionRules, snapshot?.invoices]);
  const handleAddExpense = (expense: Omit<ClinicExpenseRecord, 'id'>) => {
    void addExpense({
      title: expense.title,
      category: expense.category,
      amount: expense.amount,
      date: expense.date,
      notes: expense.notes,
    });
  };
  const handleDeleteExpense = (expenseId: string) => {
    void deleteExpense(expenseId);
  };

  // One-time import of finance records kept in this browser by older builds.
  // The local copies are renamed (not deleted) only after the server confirms.
  const canManageFinance = hasClinicPermission(session.role, 'manage_finances', policy);
  const financeMigrationStartedRef = useRef(false);
  useEffect(() => {
    if (!snapshot || !canManageFinance || connectionState !== 'connected') return;
    if (financeMigrationStartedRef.current) return;
    let legacyExpenses: unknown[] = [];
    let legacyStaff: unknown[] = [];
    try {
      const rawExp = localStorage.getItem(LEGACY_EXPENSES_KEY);
      const rawStaff = localStorage.getItem(LEGACY_STAFF_KEY);
      const parsedExp: unknown = rawExp ? JSON.parse(rawExp) : [];
      const parsedStaff: unknown = rawStaff ? JSON.parse(rawStaff) : [];
      if (Array.isArray(parsedExp)) legacyExpenses = parsedExp;
      if (Array.isArray(parsedStaff)) legacyStaff = parsedStaff;
    } catch {
      return; // unreadable storage: leave it untouched
    }
    if (legacyExpenses.length === 0 && legacyStaff.length === 0) return;
    financeMigrationStartedRef.current = true;
    void importFinance({ expenses: legacyExpenses, staff: legacyStaff }).then((result) => {
      if (!result.ok) {
        financeMigrationStartedRef.current = false;
        return;
      }
      try {
        for (const key of [LEGACY_EXPENSES_KEY, LEGACY_STAFF_KEY]) {
          const value = localStorage.getItem(key);
          if (value !== null) {
            localStorage.setItem(`${key}_migrated_backup`, value);
            localStorage.removeItem(key);
          }
        }
      } catch {
        // storage unavailable; the server import is idempotent by id
      }
    });
  }, [snapshot, canManageFinance, connectionState, importFinance]);

  // Patient context for the AI copilot (de-identified on the server before any AI provider sees it)
  const copilotSnapshot: ClinicalInputSnapshot | undefined = useMemo(() => {
    if (!activePatient) return undefined;
    const ageYears =
      activePatient.age === undefined
        ? undefined
        : activePatient.ageUnit === 'months'
        ? activePatient.age / 12
        : activePatient.ageUnit === 'days'
        ? activePatient.age / 365
        : activePatient.age;
    return {
      patientId: activePatient.id,
      ageYears,
      ageMonths: ageYears !== undefined && ageYears < 2 ? Math.round(ageYears * 12) : undefined,
      sex: activePatient.gender === 'male' || activePatient.gender === 'female' ? activePatient.gender : undefined,
      weightKg: activePatient.weightKg,
      allergies: activePatient.allergies ?? [],
      chronicConditions: activePatient.chronicConditions ?? [],
      currentMedications: activePatient.currentMedications ?? [],
      pregnant:
        activePatient.pregnancyStatus === 'pregnant'
          ? true
          : activePatient.pregnancyStatus === 'unknown'
          ? 'unknown'
          : undefined,
      lactating: activePatient.pregnancyStatus === 'lactating' ? true : undefined,
      vitals: draftEncounter
        ? {
            bp: draftEncounter.vitals.bp,
            hr: draftEncounter.vitals.hr,
            temp: draftEncounter.vitals.temp,
            spo2: draftEncounter.vitals.spo2,
            rbs: draftEncounter.vitals.rbs,
            weight: draftEncounter.vitals.weightKg,
          }
        : undefined,
      hx: draftEncounter
        ? [draftEncounter.chiefComplaint, draftEncounter.historyOfPresentIllness, draftEncounter.pastMedicalHistory]
            .filter(Boolean)
            .join('\n')
        : undefined,
      examination: draftEncounter?.examinationNotes,
      diagnosis: draftEncounter?.diagnosisPrimary,
    };
  }, [activePatient, draftEncounter]);

  const copilotPrescriptions: CandidatePrescriptionItem[] = useMemo(
    () =>
      (draftEncounter?.prescriptionItems ?? []).map((rx) => ({
        drugName: rx.drugName,
        genericName: rx.genericName || rx.drugName,
        dose: rx.dosage,
        frequency: rx.frequency,
        duration: rx.duration,
        instructions: rx.instructions,
      })),
    [draftEncounter]
  );

  // Today's queue: bookings dated today, plus the overnight part of a shift that started today.
  const today = localToday();
  const todayAppointments = useMemo(
    () => (snapshot?.appointments ?? []).filter((a) => a.appointmentDate === today || a.shiftDate === today),
    [snapshot?.appointments, today]
  );

  const allAppointments = useMemo(() => snapshot?.appointments ?? [], [snapshot?.appointments]);
  const queueInsights = useQueueInsights(allAppointments, snapshot?.schedule, today);

  // Bookings from earlier days that were never closed: not in today's queue, but never hidden silently.
  const staleOpenCount = useMemo(
    () =>
      (snapshot?.appointments ?? []).filter(
        (a) => (a.shiftDate ?? a.appointmentDate) < today && ['scheduled', 'arrived', 'waiting', 'delayed', 'in_consultation'].includes(a.status)
      ).length,
    [snapshot?.appointments, today]
  );

  // Queue KPIs for Reception Room (today only)
  const kpiCounts = useMemo(() => {
    const list = todayAppointments;
    return {
      waiting: list.filter((a) => a.status === 'waiting' || a.status === 'arrived').length,
      inConsultation: list.filter((a) => a.status === 'in_consultation').length,
      delayed: list.filter((a) => a.status === 'delayed').length,
      postponed: list.filter((a) => a.status === 'postponed').length,
    };
  }, [todayAppointments]);

  const filteredAppointments = useMemo(() => {
    const list =
      dayFilter === 'today'
        ? todayAppointments
        : dayFilter === 'upcoming'
          ? (snapshot?.appointments ?? []).filter((a) => a.appointmentDate >= today || a.shiftDate === today)
          : snapshot?.appointments ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list
      .filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
      .filter((a) => {
        if (!q) return true;
        return (
          a.patientName.toLowerCase().includes(q) ||
          a.patientCode.toLowerCase().includes(q) ||
          a.patientPhone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.shiftDate ?? a.appointmentDate).localeCompare(b.shiftDate ?? b.appointmentDate) || bySeeOrder(a, b));
  }, [snapshot?.appointments, todayAppointments, today, dayFilter, searchQuery, statusFilter]);

  const handleRoomSwitch = (target: RoomMode) => {
    if (!canSwitchToRoom(session.role, target, policy)) {
      setTargetRole('doctor');
      setRolePin('');
      setRoleError(
        isAr
          ? 'صلاحية الطبيب مطلوبة للدخول إلى غرفة الطبيب.'
          : 'Doctor role PIN required to enter Doctor Room.'
      );
      setRoleModalOpen(true);
      return;
    }
    setRoomMode(target);
    setSection('workspace');
    setMobileNavOpen(false);
  };

  const handleSaveEncounter = async () => {
    if (!draftEncounter) return;
    setSavingDraft(true);
    const res = await saveEncounter(draftEncounter, { base: draftBaseRef.current });
    setSavingDraft(false);
    if (!res.ok && res.code === 'VISIT_CONFLICT') {
      setVisitConflict({ mine: draftEncounter, theirs: (res.current as ClinicalEncounterDraft | null | undefined) ?? null });
      return;
    }
    if (res.ok) {
      setDraftDirty(false);
      setSaveFeedback(isAr ? 'تم حفظ السجل السريري ومزامنته' : 'Clinical record saved & synced');
      setTimeout(() => setSaveFeedback(null), 2600);
    }
  };

  // ---- Visit notes changed on another device: the doctor chooses which version stays.
  const keepMyVisitVersion = async () => {
    if (!visitConflict) return;
    setConflictBusy(true);
    const res = await saveEncounter(visitConflict.mine, { base: draftBaseRef.current, force: true });
    setConflictBusy(false);
    if (res.ok) {
      setVisitConflict(null);
      setDraftDirty(false);
      setSaveFeedback(isAr ? 'حُفظت نسختك من ملاحظات الزيارة' : 'Your version of the visit notes was saved');
      setTimeout(() => setSaveFeedback(null), 2600);
    }
  };
  const takeSavedVisitVersion = () => {
    if (!visitConflict) return;
    const theirs = visitConflict.theirs;
    draftBaseRef.current = theirs?.updatedAt ?? null;
    setDraftEncounter(theirs ? { ...theirs } : emptyEncounter(visitConflict.mine.patientId, activeAppointment?.id));
    setDraftDirty(false);
    setVisitConflict(null);
  };
  /** Opens visit notes that were refused on replay (changed elsewhere); saving them shows both versions. */
  const openRefusedDraft = (id: string, draft: ClinicalEncounterDraft) => {
    setRoomMode('doctor');
    setSection('workspace');
    hydratedPatientRef.current = draft.patientId;
    draftBaseRef.current = draft.updatedAt ?? null;
    setSelectedPatientId(draft.patientId);
    setDraftEncounter({ ...draft });
    setDraftDirty(true);
    dismissOfflineRejected(id);
  };

  // ---- Signed visits: finishing turns the draft into a permanent record.
  const clinicVisits = useMemo(() => snapshot?.visits ?? [], [snapshot?.visits]);
  const amendingVisit = draftEncounter?.amendsVisitId ? clinicVisits.find((v) => v.id === draftEncounter.amendsVisitId) : undefined;

  // The 11-point review, recomputed as the doctor edits (the server runs it again on signing).
  const finishReview = useMemo(() => {
    if (!finishOpen || !draftEncounter || !activePatient) return null;
    return preRxReview({
      content: normalizeVisitContent(draftEncounter),
      patient: reviewPatientOf(activePatient),
      today: localToday(),
      followUpDate: amendingVisit ? undefined : finishFollowUp.date || undefined,
      noKnownAllergiesConfirmed: finishNoKnownAllergies,
    });
  }, [finishOpen, draftEncounter, activePatient, amendingVisit, finishFollowUp.date, finishNoKnownAllergies]);
  const openCritical = finishReview ? unacknowledged(finishReview, finishAcks) : [];

  // What the copilot shows, from the rule engines: the same review of the draft as it is
  // typed, and the rule-based changes across this patient's signed visits and labs.
  const copilotRuleSignals = useMemo<Omit<CopilotSignals, 'aiSuggestions'> | undefined>(() => {
    if (!activePatient) return undefined;
    const today = localToday();
    const age = patientAgeYears(activePatient, today);
    const changes = significantChanges(clinicVisits, snapshot?.labResults ?? [], activePatient.id, age !== undefined && age >= 18);
    if (!draftEncounter || draftEncounter.patientId !== activePatient.id) return { changes };
    const content = normalizeVisitContent(draftEncounter);
    return {
      review: preRxReview({ content, patient: reviewPatientOf(activePatient), today }),
      changes,
      hasContent: Boolean(content.chiefComplaint || content.diagnosisPrimary || content.prescriptionItems.length),
    };
  }, [activePatient, draftEncounter, clinicVisits, snapshot?.labResults]);
  const [copilotStatus, setCopilotStatus] = useState<CopilotStatus>({ state: 'neutral', reasons: [] });
  // The floating assistant (every page) and its chat state.
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [financeChatSignal, setFinanceChatSignal] = useState(0);
  const [financeChatState, setFinanceChatState] = useState<AgentChatState>('idle');
  const [assistantChatState, setAssistantChatState] = useState<AgentChatState>('idle');
  const reviewAcks = () =>
    Object.fromEntries((finishReview?.findings ?? []).filter((f) => f.tier === 'critical').map((f) => [f.id, (finishAcks[f.id] ?? '').trim()]));

  const openFinish = () => {
    setFinishError(null);
    setFinishReason('');
    setFinishAcks({});
    setFinishNoKnownAllergies(false);
    setFinishFollowUp({ date: '', note: '' });
    setFinishOpen(true);
  };

  const resetDraftAfterSign = (patientId: string, stored?: ClinicalEncounterDraft) => {
    setDraftEncounter(stored ? { ...stored } : emptyEncounter(patientId));
    setDraftDirty(false);
    setFinishOpen(false);
    setPanelStage('hx');
  };

  const handleSignVisit = async () => {
    if (!draftEncounter || !activePatient) return;
    setFinishBusy(true);
    setFinishError(null);
    if (amendingVisit) {
      const res = await amendVisit({
        visitId: amendingVisit.id,
        draft: draftEncounter,
        reason: finishReason,
        acks: reviewAcks(),
        noKnownAllergiesConfirmed: finishNoKnownAllergies,
      });
      setFinishBusy(false);
      if (!res.ok) {
        setFinishError(res.error || (isAr ? 'تعذر حفظ التصحيح.' : 'Could not save the correction.'));
        return;
      }
      resetDraftAfterSign(activePatient.id, res.snapshot?.encounters[activePatient.id]);
      setSaveFeedback(isAr ? 'حُفظ التصحيح كنسخة جديدة' : 'Correction saved as a new version');
      setTimeout(() => setSaveFeedback(null), 2600);
      return;
    }
    // Link the visit to the patient's open appointment, never to one already signed.
    const apt =
      activeAppointment &&
      activeAppointment.patientId === activePatient.id &&
      activeAppointment.status !== 'cancelled' &&
      !clinicVisits.some((v) => v.appointmentId === activeAppointment.id)
        ? activeAppointment
        : undefined;
    const res = await signVisit({
      draft: { ...draftEncounter, appointmentId: apt?.id },
      followUp: finishFollowUp.date ? { dueDate: finishFollowUp.date, note: finishFollowUp.note.trim() || undefined } : undefined,
      acks: reviewAcks(),
      noKnownAllergiesConfirmed: finishNoKnownAllergies,
    });
    if (!res.ok) {
      setFinishBusy(false);
      setFinishError(res.error || (isAr ? 'تعذر توقيع الزيارة.' : 'Could not sign the visit.'));
      return;
    }
    if (apt && apt.status !== 'completed') {
      await updateAppointmentStatus({ appointmentId: apt.id, status: 'completed' });
    }
    setFinishBusy(false);
    resetDraftAfterSign(activePatient.id);
    setSaveFeedback(isAr ? 'وُقّعت الزيارة وحُفظت في السجل' : 'Visit signed and added to the record');
    setTimeout(() => setSaveFeedback(null), 2600);
  };

  const handleCorrectVisit = (visit: SignedVisit) => {
    if (
      draftDirty &&
      !window.confirm(
        isAr
          ? 'لديك تغييرات غير محفوظة في المعاينة الحالية. تحميل الزيارة للتصحيح سيستبدلها. متابعة؟'
          : 'You have unsaved changes in the current visit. Loading this visit for correction replaces them. Continue?'
      )
    )
      return;
    const v = latestVersion(visit);
    setDraftEncounter({
      ...v.content,
      patientId: visit.patientId,
      appointmentId: visit.appointmentId,
      amendsVisitId: visit.id,
      updatedAt: new Date().toISOString(),
    });
    setDraftDirty(true);
    setTimelineOpen(false);
    setFinishOpen(false);
    setPanelStage('hx');
  };

  const cancelCorrection = () => {
    if (!activePatient) return;
    const stored = snapshot?.encounters[activePatient.id];
    resetDraftAfterSign(activePatient.id, stored && !stored.amendsVisitId ? stored : undefined);
  };

  const handleQuickBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickForm.fullName.trim() || !quickForm.phone.trim()) return;
    setBookingBusy(true);
    const res = await registerAndBook({
      fullName: quickForm.fullName,
      phone: quickForm.phone,
      age: quickForm.age ? Number(quickForm.age) : undefined,
      gender: quickForm.gender,
      allergies: quickForm.allergies
        ? quickForm.allergies.split(',').map((s) => s.trim())
        : [],
      whatsappConsent: quickForm.whatsappConsent,
      visitKind: quickForm.visitKind,
      feeIqd: Number(quickForm.feeIqd) || 25000,
      scheduledTime: quickForm.scheduledTime || undefined,
      appointmentDate: quickForm.appointmentDate || undefined,
    });
    setBookingBusy(false);
    setBookingError(res.ok ? null : bookingRejectMessage(res.code, isAr) + (res.code ? '' : res.error ? ` (${res.error})` : ''));
    if (res.ok) {
      setQuickForm({
        fullName: '',
        phone: '+964',
        age: '',
        gender: 'male',
        allergies: '',
        whatsappConsent: true,
        visitKind: 'consultation',
        feeIqd: '25000',
        scheduledTime: '',
        appointmentDate: localToday(),
      });
    }
  };

  const handleConfirmPostpone = async () => {
    if (!postponeTarget) return;
    await updateAppointmentStatus({
      appointmentId: postponeTarget.id,
      status: 'postponed',
      postponedTo: postponeDate || undefined,
      postponeReason: postponeReason || undefined,
    });
    // Notify the patient over WhatsApp. The server enforces consent, duplicate
    // prevention and staff permissions; a failed send never blocks the postponement.
    if (postponeTarget.patientPhone) {
      try {
        await notifyAppointmentChange({
          appointmentId: postponeTarget.id,
          patientId: postponeTarget.patientId,
          patientName: postponeTarget.patientName,
          patientPhone: postponeTarget.patientPhone,
          appointmentDate: postponeDate || postponeTarget.appointmentDate,
          appointmentTime: postponeTarget.scheduledTime,
          trigger: 'appointment_postponed',
          reason: postponeReason || undefined,
        });
      } catch {
        // Delivery failures are recorded in the WhatsApp delivery log.
      }
    }
    setPostponeTarget(null);
    setPostponeDate('');
    setPostponeReason('');
  };

  const handleRoleSwitchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleError(null);
    const res = await switchRole(targetRole, rolePin);
    if (!res.ok) {
      setRoleError(res.error || (isAr ? 'رمز PIN غير صحيح' : 'Invalid PIN'));
      return;
    }
    setRoleModalOpen(false);
    setRolePin('');
    if (targetRole === 'secretary' && !policy.secretaryCanAccessDoctorWorkspace) {
      setRoomMode('reception');
    } else if (targetRole === 'doctor') {
      setRoomMode('doctor');
    }
  };

  const statusBadgeStyle = (status: AppointmentQueueStatus) => {
    switch (status) {
      case 'in_consultation':
        return 'bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-[var(--clinic-accent)] border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)]';
      case 'waiting':
      case 'arrived':
        return 'bg-[var(--alert-info-soft)] text-[var(--alert-info)] border-[color-mix(in_srgb,var(--alert-info)_30%,transparent)]';
      case 'delayed':
        return 'bg-[var(--alert-warning-soft)] text-[var(--alert-warning)] border-[color-mix(in_srgb,var(--alert-warning)_30%,transparent)]';
      case 'postponed':
        return 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30';
      case 'completed':
        return 'bg-[var(--alert-success-soft)] text-[var(--alert-success)] border-[color-mix(in_srgb,var(--alert-success)_30%,transparent)]';
      case 'cancelled':
      case 'no_show':
        return 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)] border-[color-mix(in_srgb,var(--alert-critical)_30%,transparent)]';
      default:
        return 'bg-slate-500/15 text-[var(--clinic-secondary)] border-slate-500/30';
    }
  };

  const statusLabel = (status: AppointmentQueueStatus) => {
    const map: Record<AppointmentQueueStatus, { ar: string; en: string }> = {
      scheduled: { ar: 'مجدول', en: 'Scheduled' },
      arrived: { ar: 'وصل', en: 'Arrived' },
      waiting: { ar: 'بالانتظار', en: 'Waiting' },
      in_consultation: { ar: 'داخل المعاينة', en: 'In Consultation' },
      delayed: { ar: 'متأخر', en: 'Delayed' },
      postponed: { ar: 'مؤجل', en: 'Postponed' },
      completed: { ar: 'مكتمل', en: 'Completed' },
      cancelled: { ar: 'ملغي', en: 'Cancelled' },
      no_show: { ar: 'لم يحضر', en: 'No-show' },
    };
    return isAr ? map[status].ar : map[status].en;
  };

  const canViewFinance = hasClinicPermission(session.role, 'view_finances', policy);
  const canBill = canViewFinance || hasClinicPermission(session.role, 'manage_appointments', policy);
  const canCallPatients = hasClinicPermission(session.role, 'manage_recall', policy);
  const canPersonalCalendar = hasClinicPermission(session.role, 'manage_personal_calendar', policy);
  const canAppointments = hasClinicPermission(session.role, 'manage_appointments', policy);
  const canManagePermissions = hasClinicPermission(
    session.role,
    'manage_users_permissions',
    policy
  );
  const isPediatrics = snapshot?.specialty === 'pediatrics';
  const activePatientIsChild = (() => {
    if (!activePatient) return false;
    if (activePatient.dateOfBirth) {
      const years = (Date.now() - new Date(`${activePatient.dateOfBirth}T00:00:00Z`).getTime()) / (365.25 * 86_400_000);
      return years < 18;
    }
    if (activePatient.age === undefined) return false;
    return activePatient.ageUnit === 'months' || activePatient.ageUnit === 'days' || activePatient.age < 18;
  })();
  const showPediatrics = isPediatrics || activePatientIsChild;
  const canWritePediatrics = hasClinicPermission(session.role, 'write_clinical_records', policy);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      {/* Scrolls when the window is short, so the section below always stays on screen. */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto">
        {/* Brand Header */}
        <div data-rail-head className="flex items-center justify-between gap-2">
          <div data-rail-brand className="min-w-0">
          <LogosVisualIdentity
            size={38}
            showText
            subtitle={
              snapshot
                ? isAr
                  ? snapshot.clinicNameAr
                  : snapshot.clinicNameEn
                : 'LOGOS Clinic'
            }
          />
          </div>
          <button
            type="button"
            onClick={toggleRailPinned}
            className="hidden h-8 w-8 items-center justify-center rounded-full text-[var(--text-soft)] transition hover:bg-[var(--clinic-subtle)] hover:text-[var(--text-strong)] lg:inline-flex"
            aria-label={railPinned ? (isAr ? 'تصغير القائمة' : 'Collapse the menu') : isAr ? 'توسيع القائمة' : 'Expand the menu'}
            data-tip={railPinned ? (isAr ? 'تصغير القائمة' : 'Collapse the menu') : isAr ? 'توسيع القائمة' : 'Expand the menu'}
            aria-expanded={railPinned}
          >
            {/* The arrows point the way the menu will move. */}
            {railPinned === isAr ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Active Room & Role Pill */}
        <div data-rail="hide" className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--clinic-secondary)]">
            <span>{roomMode === 'doctor' ? (isAr ? 'غرفة الطبيب' : 'Doctor Room') : (isAr ? 'غرفة الاستقبال' : 'Reception Room')}</span>
            <button
              type="button"
              onClick={() => {
                setRolePin('');
                setRoleError(null);
                setRoleModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--clinic-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--clinic-accent)] shadow-sm"
            >
              <Lock className="h-3 w-3" />
              {session.role.toUpperCase()}
            </button>
          </div>
          <p className="mt-1 truncate text-xs font-bold text-[var(--clinic-ink)]">
            {session.displayName}
          </p>
        </div>

        {/* Navigation Links (Print Studio permanently removed; Anatomy strictly named Anatomical Models) */}
        <PillNav className="space-y-1" aria-label={isAr ? 'الأقسام' : 'Sections'}>
          <button
            type="button"
            onClick={() => {
              setSection('overview');
              setMobileNavOpen(false);
            }}
            data-nav-row
            data-tip-sub={isAr ? 'حالة العيادة اليوم على الساعة' : 'Today\'s clinic at a glance'}
            data-active={section === 'overview' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            data-testid="nav-overview"
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>{isAr ? 'نظرة عامة' : 'Overview'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('workspace');
              setMobileNavOpen(false);
            }}
            data-nav-row
            data-tip-sub={roomMode === 'doctor' ? (isAr ? 'العمل مع المريض الحالي وزيارته' : 'Work with the current patient and visit') : isAr ? 'الطابور وتسجيل الوصول' : 'The queue and check-in'}
            data-active={section === 'workspace' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
          >
            {roomMode === 'doctor' ? (
              <Stethoscope className="h-4 w-4 shrink-0" />
            ) : (
              <Users className="h-4 w-4 shrink-0" />
            )}
            <span>
              {roomMode === 'doctor' ? (isAr ? 'المعاينة' : 'Consultation') : isAr ? 'الاستقبال' : 'Reception'}
            </span>
          </button>

          {(canPersonalCalendar || canAppointments) && (
            <div className="space-y-1 pt-1" data-testid="nav-calendar-group">
              <p data-rail="hide" className="micro-label px-3 pt-1">{isAr ? 'التقويم' : 'Calendar'}</p>
              {canPersonalCalendar && (
            <button
              type="button"
              onClick={() => {
                setCalendarBoth(false);
                setSection('my_calendar');
                setMobileNavOpen(false);
              }}
              data-testid="nav-my-calendar"
              data-nav-row
              data-tip-sub={isAr ? 'مواعيدك وتذكيراتك الشخصية' : 'Your own schedule and reminders'}
            data-active={section === 'my_calendar' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <CalendarClock className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'تقويمي' : 'My Calendar'}</span>
            </button>
              )}
              {canAppointments && (
            <button
              type="button"
              onClick={() => {
                setCalendarBoth(false);
                setSection('appointments_calendar');
                setMobileNavOpen(false);
              }}
              data-testid="nav-appointments-calendar"
              data-nav-row
              data-tip-sub={isAr ? 'تقويم العيادة والحجوزات' : 'The clinic calendar and bookings'}
            data-active={section === 'appointments_calendar' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <Calendar className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'المواعيد' : 'Appointments'}</span>
            </button>
              )}
            </div>
          )}

          {roomMode === 'doctor' && (
            <button
              type="button"
              onClick={() => {
                setSection('anatomical_models');
                setMobileNavOpen(false);
              }}
              data-nav-row
              data-tip-sub={isAr ? 'نماذج ثلاثية الأبعاد للشرح للمريض' : '3D models to explain to patients'}
            data-active={section === 'anatomical_models' ? 'true' : 'false'}
            className="flex w-full items-center justify-between gap-2 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <span className="flex items-center gap-2.5">
                <Box className="h-4 w-4 shrink-0" />
                <span>{isAr ? 'النماذج التشريحية' : 'Anatomical Models'}</span>
              </span>
              {isPediatrics && (
                <span className="rounded-full bg-[var(--alert-warning-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--alert-warning)]">
                  {isAr ? 'أطفال' : 'Peds'}
                </span>
              )}
            </button>
          )}

          {roomMode === 'doctor' && showPediatrics && (
            <button
              type="button"
              onClick={() => {
                setSection('pediatrics');
                setMobileNavOpen(false);
              }}
              data-nav-row
              data-tip-sub={isAr ? 'النمو والمراحل والتطعيمات' : 'Growth, milestones and vaccines'}
            data-active={section === 'pediatrics' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <Baby className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'طب الأطفال' : 'Pediatrics'}</span>
            </button>
          )}

          {roomMode === 'reception' && (
            <button
              type="button"
              onClick={() => {
                setSection('whatsapp_automation');
                setMobileNavOpen(false);
              }}
              data-nav-row
              data-tip-sub={isAr ? 'رسائل التذكير للمرضى' : 'Reminder messages to patients'}
            data-active={section === 'whatsapp_automation' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'واتساب' : 'WhatsApp'}</span>
            </button>
          )}

          {canBill && (
            <button
              type="button"
              onClick={() => {
                setSection('billing');
                setMobileNavOpen(false);
              }}
              data-nav-row
              data-tip-sub={isAr ? 'الدفعات والإيصالات' : 'Payments and receipts'}
            data-active={section === 'billing' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <Receipt className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'الفواتير' : 'Billing'}</span>
            </button>
          )}

          {canBill && (
            <button
              type="button"
              onClick={() => {
                setSection('inventory');
                setMobileNavOpen(false);
              }}
              data-nav-row
              data-tip-sub={isAr ? 'الأدوية والمستلزمات' : 'Medicines and supplies'}
            data-active={section === 'inventory' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <Boxes className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'المخزون' : 'Inventory'}</span>
            </button>
          )}

          {canCallPatients && (
            <button
              type="button"
              onClick={() => {
                setSection('recall');
                setMobileNavOpen(false);
              }}
              data-nav-row
              data-tip-sub={isAr ? 'المرضى المستحقون للمتابعة' : 'Patients due for a follow-up'}
            data-active={section === 'recall' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <BellRing className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'الاستدعاء' : 'Recall'}</span>
            </button>
          )}

          {canViewFinance && (
            <button
              type="button"
              onClick={() => {
                setSection('financial_overview');
                setMobileNavOpen(false);
              }}
              data-nav-row
              data-tip-sub={isAr ? 'الدخل والمصاريف والأرباح' : 'Income, costs and profit'}
            data-active={section === 'financial_overview' || section === 'profit_insights' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <DollarSign className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'المالية' : 'Finance'}</span>
            </button>
          )}

          {canWritePediatrics && (
            <button
              type="button"
              onClick={() => {
                setSection('import_legacy');
                setMobileNavOpen(false);
              }}
              data-nav-row
              data-tip-sub={isAr ? 'إدخال بيانات من ملفات' : 'Bring in data from files'}
            data-active={section === 'import_legacy' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
            >
              <FileUp className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'الاستيراد' : 'Import'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSection('settings');
              setMobileNavOpen(false);
            }}
            data-nav-row
            data-tip-sub={isAr ? 'الحساب والمظهر والصلاحيات' : 'Account, look and permissions'}
            data-active={section === 'settings' ? 'true' : 'false'}
            className="flex w-full items-center gap-2.5 min-h-[2.75rem] rounded-xl px-3 py-2.5 text-xs font-semibold"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>{isAr ? 'الإعدادات' : 'Settings'}</span>
          </button>
        </PillNav>

        {/* Doctor Sidebar Live Queue List (matches Doctor Room Reference) */}
        {roomMode === 'doctor' && (
          <div data-rail="hide" className="pt-2">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--clinic-muted)]">
                {isAr ? 'الطابور' : 'Queue'}
              </span>
              <span className="rounded-full bg-[var(--clinic-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--clinic-accent)]">
                {todayAppointments.filter(
                  (a) => a.status !== 'completed' && a.status !== 'cancelled'
                ).length}
              </span>
            </div>
            <div className="space-y-1.5">
              {todayAppointments
                .filter((a) => a.status !== 'cancelled')
                .slice(0, 8)
                .map((apt) => {
                  const selected = apt.patientId === selectedPatientId;
                  return (
                    <button
                      key={apt.id}
                      type="button"
                      onClick={() => {
                        setSelectedPatientId(apt.patientId);
                        setSection('workspace');
                        setMobileNavOpen(false);
                      }}
                      className={`w-full rounded-xl border p-2.5 text-start transition ${
                        selected
                          ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)]'
                          : 'border-[var(--clinic-border)] bg-[var(--clinic-card)] hover:bg-[var(--clinic-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-[var(--clinic-ink)]">
                          #{apt.queueNumber} {apt.patientName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] font-bold text-[var(--clinic-accent)]">
                          {apt.patientCode}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[10px]">
                        <span
                          className={`rounded-full border px-1.5 py-0.5 font-semibold ${statusBadgeStyle(
                            apt.status
                          )}`}
                        >
                          {statusLabel(apt.status)}
                        </span>
                        <span className="text-[var(--clinic-muted)]">{apt.estimatedTime}</span>
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls: Room Switcher + Theme + Language */}
      <div className="mt-4 shrink-0 space-y-2 border-t border-[var(--clinic-border)] pt-3">
        <button
          type="button"
          onClick={() =>
            handleRoomSwitch(roomMode === 'doctor' ? 'reception' : 'doctor')
          }
          className="logos-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold shadow-sm"
        >
          <ArrowLeftRight className="h-4 w-4 shrink-0" />
          <span data-rail="label">
            {roomMode === 'doctor' ? (isAr ? 'إلى الاستقبال' : 'To reception') : isAr ? 'إلى غرفة الطبيب' : 'To doctor room'}
          </span>
        </button>

        <div data-rail-grid className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-2 text-[11px] font-bold text-[var(--clinic-ink)] transition hover:border-[var(--clinic-accent)]"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5 text-[var(--alert-warning)]" /> : <Moon className="h-3.5 w-3.5 text-[var(--alert-info)]" />}
            <span data-rail="label">{darkMode ? (isAr ? 'نهاري' : 'Light') : (isAr ? 'ليلي' : 'Dark')}</span>
          </button>
          <button
            type="button"
            onClick={toggleLanguage}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-2 text-[11px] font-bold text-[var(--clinic-ink)] transition hover:border-[var(--clinic-accent)]"
          >
            <Languages className="h-3.5 w-3.5 text-[var(--clinic-accent)]" />
            <span data-rail="label">{isAr ? 'EN' : 'عربي'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  const inConsultation = roomMode === 'doctor' && section === 'workspace';
  const isFinanceSection = section === 'profit_insights' || section === 'financial_overview';
  const assistantPage: AssistantPage =
    section === 'workspace' ? (roomMode === 'doctor' ? 'workspace' : 'reception') : section === 'profit_insights' || section === 'financial_overview' ? 'overview' : section === 'my_calendar' || section === 'appointments_calendar' ? 'calendar' : section;

  return (
    <VoiceInputProvider enabled={snapshot?.aiPreferences?.browserDictation === true} initialLang={isAr ? 'ar-IQ' : 'en-US'}>
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="flex min-h-screen text-[var(--clinic-ink)]"
    >
      {canPersonalCalendar && <PersonalReminders isAr={isAr} />}
      {/* Desktop Left/Right Sidebar */}
      <aside className={`logos-rail-aside no-print relative z-40 hidden shrink-0 lg:block ${railPinned ? 'w-[288px]' : 'is-rail w-[92px]'}`}>
        <div className="logos-sidebar glass-sidebar">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="logos-sidebar glass-sheet relative z-10 m-3 h-[calc(100%-1.5rem)] w-[280px]">
            {sidebarContent}
          </div>
          <div
            className="glass-backdrop fixed inset-0"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global Slim Status Bar (Mobile menu + Sync Status + Error Toast) */}
        <header className="logos-card no-print sticky top-3 z-30 mx-4 mt-3 flex items-center justify-between gap-3 px-4 py-2.5 lg:mx-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="glass-btn inline-flex h-9 w-9 items-center justify-center !rounded-full lg:hidden"
              aria-label={isAr ? 'فتح القائمة' : 'Open menu'}
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-medium text-[var(--text-strong)]">
              {roomMode === 'doctor'
                ? isAr
                  ? 'غرفة الطبيب'
                  : 'Doctor Room'
                : isAr
                ? 'غرفة الاستقبال'
                : 'Reception Room'}
            </h1>
            <span className="num hidden text-[11px] text-[var(--text-faint)] sm:inline-block">
              {new Date().toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Status pills: short words, the full sentence on hover. */}
            <span
              className="status-pill"
              data-tone={connectionState === 'connected' ? 'live' : connectionState === 'reconnecting' ? 'alert' : 'critical'}
              data-pulse={connectionState === 'connected' ? 'false' : 'true'}
              title={
                connectionState === 'connected'
                  ? isAr
                    ? 'المزامنة الفورية: نشطة'
                    : 'Real-time sync: active'
                  : connectionState === 'reconnecting'
                  ? isAr
                    ? 'جاري إعادة الاتصال...'
                    : 'Reconnecting...'
                  : isAr
                  ? `وضع غير متصل (${pendingCount} بالانتظار)`
                  : `Offline (${pendingCount} queued)`
              }
            >
              <span className="status-pill__dot" aria-hidden="true" />
              {connectionState === 'connected'
                ? isAr
                  ? 'متصل'
                  : 'Live'
                : connectionState === 'reconnecting'
                ? isAr
                  ? 'إعادة الاتصال'
                  : 'Reconnecting'
                : isAr
                ? `غير متصل · ${pendingCount}`
                : `Offline · ${pendingCount}`}
            </span>

            {/* Where data is kept: clinic PC + cloud backup, or the read-only cloud copy */}
            {storage?.readOnly ? (
              <span
                className="status-pill hidden sm:inline-flex"
                data-tone="free"
                title={isAr ? 'نسخة سحابية للقراءة فقط: التعديلات ممكنة فقط من جهاز العيادة' : 'Read-only cloud view: changes can only be made at the clinic'}
              >
                <Lock className="h-3 w-3" />
                {isAr ? 'للقراءة فقط' : 'Read-only'}
              </span>
            ) : storage?.backup ? (
              <span
                className="status-pill hidden sm:inline-flex"
                data-tone={storage.backup.pending === 0 && !storage.backup.failing ? 'live' : 'alert'}
                title={[
                  storage.backup.pending === 0 && !storage.backup.failing
                    ? isAr
                      ? 'النسخ السحابي: محدَّث'
                      : 'Cloud backup: up to date'
                    : storage.backup.failing
                    ? isAr
                      ? `النسخ السحابي: ${storage.backup.pending} بالانتظار (سيُعاد المحاولة)`
                      : `Cloud backup: ${storage.backup.pending} pending, offline (will retry)`
                    : isAr
                    ? `النسخ السحابي: ${storage.backup.pending} بالانتظار`
                    : `Cloud backup: ${storage.backup.pending} pending`,
                  storage.backup.lastSuccessAt
                    ? `${isAr ? 'آخر نسخ احتياطي' : 'Last backup'}: ${new Date(storage.backup.lastSuccessAt).toLocaleString(isAr ? 'ar-IQ' : 'en-GB')}`
                    : isAr
                    ? 'لم يكتمل أي نسخ احتياطي بعد'
                    : 'No backup completed yet',
                ].join(' · ')}
              >
                {storage.backup.pending === 0 && !storage.backup.failing ? <Cloud className="h-3 w-3" /> : <CloudOff className="h-3 w-3" />}
                {storage.backup.pending === 0 && !storage.backup.failing
                  ? isAr
                    ? 'محفوظ'
                    : 'Backed up'
                  : isAr
                  ? `${storage.backup.pending} بالانتظار`
                  : `${storage.backup.pending} pending`}
              </span>
            ) : null}

            {storage?.localBackup && !storage.readOnly && (
              <span
                className="status-pill hidden md:inline-flex"
                data-tone={storage.localBackup.ok ? 'free' : 'alert'}
                title={
                  storage.localBackup.ok
                    ? isAr
                      ? `نسخة يومية: ${storage.localBackup.date} · على هذا الجهاز (${storage.localBackup.files} ملف، آخر 14 يوماً محفوظة)`
                      : `Daily copy: ${storage.localBackup.date} · on this computer (${storage.localBackup.files} files, last 14 days kept)`
                    : storage.localBackup.error ?? ''
                }
                data-testid="local-backup"
              >
                <HardDrive className="h-3 w-3" />
                <span className="num">
                  {storage.localBackup.ok ? storage.localBackup.date.slice(5) : isAr ? 'فشلت النسخة اليومية' : 'Daily copy failed'}
                </span>
              </span>
            )}

            <MonitoringBell isAr={isAr} role={session.role} monitoring={snapshot?.monitoring} onNavigate={(s) => setSection(s)} />

            <button
              type="button"
              onClick={() => void refresh()}
              className="glass-btn inline-flex h-9 w-9 items-center justify-center !rounded-full text-[var(--text-soft)]"
              title={isAr ? 'تحديث المزامنة' : 'Refresh sync'}
              aria-label={isAr ? 'تحديث المزامنة' : 'Refresh sync'}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {lastError && (
          <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-[color-mix(in_srgb,var(--alert-critical)_30%,transparent)] bg-[var(--alert-danger-soft)] px-4 py-2 text-xs font-bold text-[var(--alert-critical)]">
            <span>{lastError}</span>
            <button type="button" onClick={clearError}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* MAIN WORKSPACE BODY */}
        <main className="glass-main flex-1 p-4 lg:p-5">
          <div className="mb-3 empty:hidden">
            <UsageAlertBanner isAr={isAr} onOpenUsage={section === 'settings' ? undefined : () => setSection('settings')} />
          </div>
          {offlineRejected.length > 0 && (
            <div
              role="alert"
              className="mb-3 space-y-2 rounded-2xl border border-[color-mix(in_srgb,var(--alert-critical)_35%,transparent)] bg-[var(--alert-danger-soft)] p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 font-extrabold text-[var(--alert-critical)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {isAr
                      ? 'تغييرات حُفظت أثناء انقطاع الاتصال ورفضها الخادم عند عودته. لم تُسجَّل، يرجى معالجتها يدوياً:'
                      : 'Changes saved while offline were refused when the connection came back. They were not recorded; please handle them by hand:'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissOfflineRejected()}
                  className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
                >
                  {isAr ? 'إخفاء الكل' : 'Dismiss all'}
                </button>
              </div>
              <ul className="space-y-1">
                {offlineRejected.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--clinic-card)] px-2.5 py-1.5">
                    <span className="text-[var(--clinic-ink)]">
                      <span className="font-bold">{r.what[isAr ? 0 : 1]}</span>
                      {' · '}
                      {r.action === 'register_and_book'
                        ? bookingRejectMessage(r.code, isAr)
                        : r.code === 'VISIT_CONFLICT'
                          ? isAr ? 'تغيّرت ملاحظات هذه الزيارة على جهاز آخر أثناء الانقطاع. نسختك محفوظة هنا.' : 'These visit notes changed on another device while you were offline. Your version is kept here.'
                        : r.code === 'FORBIDDEN'
                          ? isAr ? 'لا توجد صلاحية.' : 'No permission.'
                          : r.error || (isAr ? 'رُفض التغيير.' : 'The change was refused.')}
                    </span>
                    {r.code === 'VISIT_CONFLICT' && r.draft && (
                      <button
                        type="button"
                        onClick={() => openRefusedDraft(r.id, r.draft!)}
                        className="shrink-0 rounded-lg border border-[var(--clinic-border)] px-2 py-1 text-[11px] font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)]"
                      >
                        {isAr ? 'فتح نسختي' : 'Open my version'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dismissOfflineRejected(r.id)}
                      aria-label={isAr ? 'إخفاء' : 'Dismiss'}
                      className="rounded p-1 text-[var(--clinic-muted)] hover:bg-[var(--clinic-subtle)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {heldOffline.length > 0 && (
            <div role="status" className="mb-3 space-y-1.5 rounded-2xl border border-[var(--clinic-border)] bg-[var(--alert-warning-soft)] p-3 text-xs" data-testid="held-offline">
              {heldOffline.map((g) => (
                <div key={g.author} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--clinic-ink)]">
                    {isAr
                      ? `${g.count} تغيير حفظه ${g.name} على هذا الجهاز أثناء الانقطاع، ينتظر دخوله ليُرسل باسمه.`
                      : `${g.count} change(s) saved offline on this device by ${g.name} wait for them to sign in, so they are recorded under their name.`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(isAr ? 'حذف هذه التغييرات نهائياً دون إرسالها؟' : 'Delete these changes for good without sending them?')) discardHeldOffline(g.author);
                    }}
                    className="rounded-lg border border-[var(--clinic-border)] px-2 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
                  >
                    {isAr ? 'حذفها' : 'Discard them'}
                  </button>
                </div>
              ))}
            </div>
          )}
          {section === 'overview' ? (
            snapshot ? (
              <div className="space-y-4">
                <ClinicOverviewPanel
                  isAr={isAr}
                  snapshot={snapshot}
                  today={today}
                  canViewFinances={canViewFinance}
                  canSeeRecall={canCallPatients}
                  onNavigate={(t) => setSection(t)}
                />
                {canViewFinance && (session.role === 'doctor' || session.role === 'admin') && <BenchmarkPanel isAr={isAr} />}
              </div>
            ) : (
              <div className="logos-card p-6 text-sm text-[var(--clinic-secondary)]">{isAr ? 'جارٍ تحميل بيانات العيادة…' : 'Loading clinic data…'}</div>
            )
          ) : section === 'settings' ? (
            <div className="mx-auto max-w-3xl space-y-4">
              <SubscriptionUsagePanel isAr={isAr} />
              <InterfaceStyleSettings isAr={isAr} />
              <AppearanceSettings isAr={isAr} />
              <ClinicProfileSettings
                isAr={isAr}
                canManage={canManagePermissions}
                clinicNameAr={snapshot?.clinicNameAr ?? ''}
                clinicNameEn={snapshot?.clinicNameEn ?? ''}
                branding={snapshot?.branding}
                aiPreferences={snapshot?.aiPreferences}
                onSaveBranding={updateBranding}
                onSaveAi={updateAiPreferences}
              />
              {(session.role === 'doctor' || session.role === 'admin') && <TelemetryPanel isAr={isAr} />}
              {(session.role === 'doctor' || session.role === 'admin') && <PortalPanel isAr={isAr} patients={snapshot?.patients ?? []} />}
              {(session.role === 'doctor' || session.role === 'admin') && (
                <ClinicAiPanel
                  isAr={isAr}
                  memory={snapshot?.clinicMemory ?? []}
                  actions={snapshot?.aiActions ?? []}
                  audit={snapshot?.aiAudit ?? []}
                  onAddMemory={addClinicMemory}
                  onRemoveMemory={removeClinicMemory}
                  onDecide={decideAiAction}
                />
              )}
              {(session.role === 'doctor' || session.role === 'admin') && snapshot && (
                <AiTasksPanel
                  isAr={isAr}
                  patients={snapshot.patients.map((p) => ({ id: p.id, fullName: p.fullName, patientCode: p.patientCode }))}
                  openVisits={Object.keys(snapshot.encounters ?? {})}
                  canSendWhatsApp={hasClinicPermission(session.role, 'manage_whatsapp', policy)}
                  canWriteClinical={hasClinicPermission(session.role, 'write_clinical_records', policy)}
                  tasksOn={agentEnabled(snapshot.aiPreferences, 'task_execution')}
                  messagesOn={agentEnabled(snapshot.aiPreferences, 'patient_messages')}
                  onDecide={decideAiAction}
                />
              )}
              <ClinicScheduleSettings
                isAr={isAr}
                canEdit={canManagePermissions}
                schedule={snapshot?.schedule}
                onSave={updateSchedule}
              />
              <div className="logos-card p-5">
                <h2 className="text-base font-black text-[var(--clinic-ink)]">
                  {isAr ? 'إعدادات العيادة والتخصص والصلاحيات' : 'Clinic Profile, Specialty & RBAC'}
                </h2>
                <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
                  {isAr
                    ? 'تحدد صلاحيات السكرتارية من هنا وتُطبق مباشرة على الواجهة والخادم.'
                    : 'Permissions configured here are enforced on both UI and backend API routes.'}
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                      {isAr ? 'التخصص الطبي للعيادة' : 'Clinic Medical Specialty'}
                    </label>
                    <select
                      disabled={!canManagePermissions}
                      value={snapshot?.specialty || 'internal_medicine'}
                      onChange={(e) =>
                        void updateClinicSettings({ specialty: e.target.value })
                      }
                      className="logos-input w-full text-xs font-semibold"
                    >
                      {SPECIALTIES.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {isAr ? sp.ar : sp.en}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                      {isAr ? 'الدور الحالي في هذه الجلسة' : 'Current Session Role'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setRoleModalOpen(true)}
                      className="logos-input flex w-full items-center justify-between text-xs font-bold"
                    >
                      <span>{session.role.toUpperCase()}</span>
                      <span className="text-[var(--clinic-accent)]">
                        {isAr ? 'تبديل الدور (PIN)' : 'Switch Role (PIN)'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-5 space-y-2.5 border-t border-[var(--clinic-border)] pt-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--clinic-muted)]">
                    {isAr ? 'صلاحيات السكرتارية' : 'Secretary Permissions'}
                  </h3>

                  {(
                    [
                      {
                        key: 'secretaryCanAccessDoctorWorkspace',
                        ar: 'السماح للسكرتارية بدخول غرفة الطبيب (قراءة فقط)',
                        en: 'Allow Secretary to view Doctor Room (read-only)',
                      },
                      {
                        key: 'secretaryCanPostponeAppointments',
                        ar: 'السماح بتأجيل المواعيد وإعادة جدولتها',
                        en: 'Allow postponing and rescheduling appointments',
                      },
                      {
                        key: 'secretaryCanSendWhatsApp',
                        ar: 'السماح بإرسال وإدارة تذكيرات واتساب',
                        en: 'Allow managing and sending WhatsApp reminders',
                      },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2.5"
                    >
                      <span className="text-xs font-semibold text-[var(--clinic-ink)]">
                        {isAr ? item.ar : item.en}
                      </span>
                      <input
                        type="checkbox"
                        disabled={!canManagePermissions}
                        checked={Boolean(policy[item.key])}
                        onChange={(e) =>
                          void updateClinicSettings({
                            accessPolicy: { [item.key]: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[var(--clinic-accent)]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          ) : section === 'import_legacy' ? (
            <div className="space-y-3">
              {canWritePediatrics && (
                <div className="logos-card flex gap-1 p-1" role="tablist">
                  {(
                    [
                      ['patients', 'ملفات المرضى (Excel، CSV…)', 'Patient files (Excel, CSV…)'],
                      ['documents', 'التقارير والصور (PDF / DICOM)', 'Reports & scans (PDF / DICOM)'],
                    ] as const
                  ).map(([id, ar, en]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={importTab === id}
                      onClick={() => setImportTab(id)}
                      className={`flex-1 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                        importTab === id ? 'logos-btn-primary' : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]'
                      }`}
                    >
                      {isAr ? ar : en}
                    </button>
                  ))}
                </div>
              )}
              {importTab === 'documents' && canWritePediatrics ? (
                <DocumentImport
                  language={language}
                  patients={snapshot?.patients ?? []}
                  documents={snapshot?.patientDocuments ?? []}
                  onImport={importDocuments}
                  onUndo={undoDocumentImport}
                />
              ) : (
                <ImportCenter
                  language={language}
                  canImport={canWritePediatrics}
                  patients={snapshot?.patients ?? []}
                  batches={snapshot?.importBatches ?? []}
                  onImport={importPatients}
                  onUndo={undoPatientImport}
                />
              )}
            </div>
          ) : section === 'pediatrics' ? (
            <PediatricWorkspace
              key={activePatient?.id ?? 'none'}
              patient={activePatient}
              language={language}
              canEdit={canWritePediatrics}
              onUpdate={updatePatientPediatrics}
              visits={activePatient ? patientVisits(clinicVisits, activePatient.id) : []}
              doseSignOffs={snapshot?.doseSignOffs ?? []}
              isPhysician={session.role === 'doctor' && canWritePediatrics}
              doctorName={session.displayName || 'Doctor'}
              canAddToPrescription={canWritePediatrics && Boolean(draftEncounter && activePatient && draftEncounter.patientId === activePatient.id)}
              onSignOffDose={signOffDoseEntry}
              onWithdrawDose={withdrawDoseSignOff}
              onAddToPrescription={(line) =>
                updateDraft({ prescriptionItems: [...(draftEncounter?.prescriptionItems ?? []), { id: `rx-${Date.now()}`, ...line }] })
              }
            />
          ) : section === 'anatomical_models' ? (
            <div className="space-y-3">
              <div className="logos-card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <h2 className="text-lg font-black text-[var(--clinic-ink)]">
                    {isAr ? 'النماذج التشريحية ثلاثية الأبعاد' : 'Anatomical Models (3D)'}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
                    {activePatient
                      ? isAr
                        ? `الملاحظات التشريحية تُحفظ على ملف المريض: ${activePatient.fullName} (${activePatient.patientCode})`
                        : `Anatomy annotations are saved to: ${activePatient.fullName} (${activePatient.patientCode})`
                      : isAr
                      ? 'اختر مريضاً من الطابور لربط الملاحظات التشريحية بملفه.'
                      : 'Select a patient from the queue to link annotations to their file.'}
                  </p>
                </div>
                {isPediatrics && (
                  <span className="rounded-full bg-[var(--alert-warning-soft)] px-3 py-1 text-xs font-bold text-[var(--alert-warning)]">
                    {isAr ? 'وضع طب الأطفال' : 'Pediatrics mode'}
                  </span>
                )}
              </div>
              <Anatomy3DLoader
                language={language}
                specialtyId={snapshot?.specialty}
                activePatientId={activePatient?.id}
                activePatientName={activePatient?.fullName}
                activeConsultationId={activeAppointment?.id}
              />
            </div>
          ) : section === 'whatsapp_automation' ? (
            <WhatsAppReminderCenter
              appointments={schedulableAppointments}
              language={language}
            />
          ) : section === 'my_calendar' || section === 'appointments_calendar' ? (
            snapshot && (section === 'my_calendar' ? canPersonalCalendar : canAppointments) ? (
              <ClinicCalendar
                isAr={isAr}
                today={today}
                displayName={session.displayName || ''}
                scope={calendarBoth && canPersonalCalendar && canAppointments ? 'both' : section === 'my_calendar' ? 'mine' : 'clinic'}
                onScope={(s: CalendarScope) => {
                  setCalendarBoth(s === 'both');
                  if (s !== 'both') setSection(s === 'mine' ? 'my_calendar' : 'appointments_calendar');
                }}
                canPersonal={canPersonalCalendar}
                canManage={canAppointments}
                canNotify={hasClinicPermission(session.role, 'manage_whatsapp', policy)}
                appointments={snapshot.appointments}
                patients={snapshot.patients}
                visits={snapshot.visits ?? []}
                encounters={snapshot.encounters ?? {}}
                schedule={snapshot.schedule}
                initialResult={calendarResult}
                registerAndBook={registerAndBook}
                editAppointment={editAppointment}
                updateStatus={updateAppointmentStatus}
                reorderQueue={reorderQueue}
                repeatAppointment={repeatAppointment}
                notifyMoved={async (a, to) => {
                  try {
                    const r = await notifyAppointmentChange({
                      appointmentId: a.id,
                      patientId: a.patientId,
                      patientName: a.patientName,
                      patientPhone: a.patientPhone,
                      appointmentDate: to.date,
                      appointmentTime: to.time,
                      trigger: 'appointment_rescheduled',
                    });
                    return { ok: r?.ok !== false, error: r?.error };
                  } catch (err) {
                    return { ok: false, error: err instanceof Error ? err.message : undefined };
                  }
                }}
              />
            ) : (
              <div className="logos-card p-6 text-sm text-[var(--clinic-secondary)]" data-testid="calendar-denied">
                {section === 'my_calendar'
                  ? isAr ? 'التقويم الشخصي للأطباء فقط.' : 'The personal calendar is for doctors only.'
                  : isAr ? 'لا تملك صلاحية إدارة المواعيد.' : 'You do not have permission to manage appointments.'}
              </div>
            )
          ) : section === 'billing' ? (
            canBill && snapshot ? (
              <BillingPanel
                isAr={isAr}
                clinicName={(isAr ? snapshot.clinicNameAr : snapshot.clinicNameEn) || snapshot.clinicNameAr || snapshot.clinicNameEn || 'LOGOS Clinic'}
                patients={snapshot.patients}
                appointments={snapshot.appointments}
                invoices={snapshot.invoices ?? []}
                payments={snapshot.payments ?? []}
                canFinance={canManageFinance}
                services={snapshot.services ?? []}
                practitioners={practitionerNames}
                createInvoice={createInvoice}
                recordPayment={recordPayment}
                voidInvoice={voidInvoice}
              />
            ) : (
              <div className="logos-card p-6 text-sm text-[var(--clinic-secondary)]">
                {isAr ? 'لا تملك صلاحية الفوترة.' : 'You do not have permission to bill.'}
              </div>
            )
          ) : section === 'inventory' ? (
            canBill && snapshot ? (
              <InventoryPanel
                isAr={isAr}
                today={today}
                inventory={snapshot.inventory}
                services={snapshot.services ?? []}
                canManage={canManageFinance}
                canSeeCosts={canViewFinance}
                upsertItem={upsertInventoryItem}
                receive={receiveStock}
                move={recordInventoryMovement}
                setServiceUse={setServiceItemUse}
              />
            ) : (
              <div className="logos-card p-6 text-sm text-[var(--clinic-secondary)]">
                {isAr ? 'لا تملك صلاحية عرض المخزون.' : 'You do not have permission to see the inventory.'}
              </div>
            )
          ) : section === 'recall' ? (
            canCallPatients && snapshot ? (
              <RecallPanel
                isAr={isAr}
                today={today}
                clinicName={(isAr ? snapshot.clinicNameAr : snapshot.clinicNameEn) || snapshot.clinicNameAr || snapshot.clinicNameEn || 'LOGOS Clinic'}
                recall={snapshot.recall}
                patients={snapshot.patients}
                appointments={snapshot.appointments}
                canCall={canCallPatients}
                canEditRules={hasClinicPermission(session.role, 'manage_users_permissions', policy)}
                canWhatsApp={hasClinicPermission(session.role, 'manage_whatsapp', policy)}
                canSeeClinical={hasClinicPermission(session.role, 'read_clinical_records', policy)}
                aiDrafts={agentEnabled(snapshot.aiPreferences, 'patient_messages') && (session.role !== 'secretary' || snapshot.aiPreferences?.secretaryCanUseAi !== false)}
                setRules={setRecallRules}
                setFollowUp={setFollowUp}
                recordContact={recordRecallContact}
                allowContact={allowRecallContact}
                sendWhatsApp={(p) => whatsappMutate({ action: 'send_individual', ...p })}
              />
            ) : (
              <div className="logos-card p-6 text-sm text-[var(--clinic-secondary)]">
                {isAr ? 'لا تملك صلاحية استدعاء المرضى.' : 'You do not have permission to recall patients.'}
              </div>
            )
          ) : section === 'profit_insights' || section === 'financial_overview' ? (
            canViewFinance && snapshot ? (
              <FinancialPerformanceModule
                isAr={isAr}
                tab={section === 'profit_insights' ? 'profit' : 'performance'}
                openChatSignal={financeChatSignal}
                onChatStateChange={setFinanceChatState}
                onTab={(t) => setSection(t === 'profit' ? 'profit_insights' : 'financial_overview')}
                performance={
              <ClinicFinanceDashboard
                invoices={snapshot?.invoices ?? []}
                payments={snapshot?.payments ?? []}
                unbilledCount={unbilledVisitCount}
                expenses={clinicExpenses}
                onAddExpense={handleAddExpense}
                onDeleteExpense={handleDeleteExpense}
                staff={clinicStaffPayroll}
                onUpsertStaff={(record) => void upsertStaff(record)}
                onDeleteStaff={(id) => void deleteStaff(id)}
                canManage={canManageFinance}
                currency="IQD"
                language={language}
              />
                }
                profit={
                  <div className="space-y-4">
                    <ProfitInsightsPanel
                isAr={isAr}
                invoices={snapshot.invoices ?? []}
                payments={snapshot.payments ?? []}
                expenses={clinicExpenses}
                appointments={snapshot.appointments}
                services={snapshot.services ?? []}
                rules={snapshot.commissionRules ?? []}
                monthlyPayrollIqd={monthlyPayrollIqd}
                canManage={canManageFinance}
                upsertService={upsertService}
                upsertCommissionRule={upsertCommissionRule}
              />
                    {(session.role === 'doctor' || session.role === 'admin') && <ExecutiveConsultantPanel isAr={isAr} />}
                  </div>
                }
              />
            ) : (
              <div className="logos-card p-6 text-sm text-[var(--clinic-secondary)]" data-testid="finance-denied">
                {isAr ? 'لا تملك صلاحية عرض البيانات المالية.' : 'You do not have permission to view finances.'}
              </div>
            )
          ) : roomMode === 'doctor' ? (
            /* ================= DOCTOR ROOM (FAITHFUL 3-ZONE LAYOUT) ================= */
            <div className="grid grid-cols-1 gap-4 pb-20 xl:grid-cols-12 xl:pb-0">
              {/* Center Clinical Workspace (8 cols on XL, all 12 while the copilot is minimised) */}
              <div className="space-y-4 xl:col-span-12">
                {/* Active Patient Header Strip */}
                <div className="logos-card p-4">
                  {activePatient ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--clinic-accent-soft)] text-sm font-black text-[var(--clinic-accent)]">
                          {activePatient.fullName.slice(0, 2)}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-black text-[var(--clinic-ink)]">
                              {activePatient.fullName}
                            </h2>
                            <span className="rounded-lg border border-[var(--clinic-accent)]/30 bg-[var(--clinic-accent-soft)] px-2 py-0.5 font-mono text-xs font-extrabold text-[var(--clinic-accent)]">
                              ID: {activePatient.patientCode}
                            </span>
                            {activePatient.allergies.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--alert-critical)_30%,transparent)] bg-[var(--alert-danger-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--alert-critical)]">
                                <AlertTriangle className="h-3 w-3" />
                                {isAr ? 'حساسية: ' : 'Allergy: '}
                                {activePatient.allergies.join(', ')}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--clinic-secondary)]">
                            {activePatient.age && (
                              <span>
                                {activePatient.age} {isAr ? 'سنة' : 'yrs'}
                              </span>
                            )}
                            <span>
                              {activePatient.gender === 'female'
                                ? isAr
                                  ? 'أنثى'
                                  : 'Female'
                                : isAr
                                ? 'ذكر'
                                : 'Male'}
                            </span>
                            <span dir="ltr">{activePatient.phone}</span>
                            {activePatient.chronicConditions.length > 0 && (
                              <span className="text-[var(--alert-warning)]">
                                • {activePatient.chronicConditions.join(' • ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Timeline and sign-and-finish */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setTimelineOpen((o) => !o)}
                          aria-expanded={timelineOpen}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                            timelineOpen ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'
                          }`}
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>{isAr ? 'السجل الزمني' : 'Timeline'}</span>
                        </button>
                        {draftEncounter &&
                          hasClinicPermission(session.role, 'write_clinical_records', policy) &&
                          (amendingVisit || !activeAppointment || activeAppointment.status !== 'completed' || draftDirty) && (
                            <button
                              type="button"
                              onClick={openFinish}
                              className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                {amendingVisit
                                  ? isAr
                                    ? 'حفظ التصحيح'
                                    : 'Save correction'
                                  : isAr
                                    ? 'إنهاء المعاينة وتوقيعها'
                                    : 'Finish & sign visit'}
                              </span>
                            </button>
                          )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-3 text-center text-xs text-[var(--clinic-secondary)]">
                      {isAr
                        ? 'اختر مريضاً من الطابور الحي لبدء التوثيق السريري.'
                        : 'Select a patient from the Live Queue to start clinical documentation.'}
                    </div>
                  )}
                </div>

                {activePatient && amendingVisit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[color-mix(in_srgb,var(--alert-warning)_45%,transparent)] bg-[var(--alert-warning-soft)] px-4 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-2 font-bold text-[var(--clinic-ink)]">
                      <AlertTriangle className="h-4 w-4 text-[var(--alert-warning)]" />
                      {isAr
                        ? `تصحيح زيارة ${amendingVisit.date}. الأصل يبقى محفوظاً، والتصحيح يُحفظ كنسخة جديدة مع السبب.`
                        : `Correcting the visit of ${amendingVisit.date}. The original is kept; the correction is saved as a new version with a reason.`}
                    </span>
                    <button type="button" onClick={cancelCorrection} className="rounded-lg px-2 py-1 font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-card)]">
                      {isAr ? 'إلغاء التصحيح' : 'Cancel correction'}
                    </button>
                  </div>
                )}

                {activePatient && finishOpen && draftEncounter && (
                  <div className="logos-card space-y-3 border-2 border-[var(--clinic-accent)]/40 p-4" role="dialog" aria-label={isAr ? 'توقيع الزيارة' : 'Sign the visit'}>
                    <h4 className="text-sm font-black text-[var(--clinic-ink)]">
                      {amendingVisit ? (isAr ? 'حفظ التصحيح' : 'Save the correction') : isAr ? 'إنهاء المعاينة وتوقيعها' : 'Finish and sign the visit'}
                    </h4>
                    <p className="text-xs text-[var(--clinic-secondary)]">
                      {amendingVisit
                        ? isAr
                          ? 'ستُضاف نسخة جديدة للزيارة باسمك وسبب التصحيح. النسخ السابقة تبقى كما هي.'
                          : 'A new version of the visit is added under your name with the reason. Earlier versions stay as they were.'
                        : isAr
                          ? 'تصبح الزيارة سجلاً دائماً باسمك. أي تغيير لاحق يُحفظ كتصحيح مع السبب.'
                          : 'The visit becomes a permanent record under your name. Any later change is saved as a correction with a reason.'}
                    </p>
                    {finishReview && (
                      <PreRxReviewPanel
                        isAr={isAr}
                        review={finishReview}
                        acks={finishAcks}
                        onAck={(id, reason) => setFinishAcks((a) => ({ ...a, [id]: reason }))}
                        showAllergyConfirm={activePatient.allergies.length === 0}
                        noKnownAllergies={finishNoKnownAllergies}
                        onNoKnownAllergies={setFinishNoKnownAllergies}
                      />
                    )}
                    {(() => {
                      const { invalid } = parseVitals(draftEncounter.vitals);
                      return invalid.length > 0 ? (
                        <p className="text-xs font-bold text-[var(--alert-critical)]">
                          {isAr ? 'قيم غير مقروءة أو غير معقولة، صحّحها قبل التوقيع: ' : 'Unreadable or implausible values, fix them before signing: '}
                          {invalid.map((k) => VITAL_LABEL[k][isAr ? 0 : 1]).join('، ')}
                        </p>
                      ) : null;
                    })()}
                    {amendingVisit ? (
                      <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
                        {isAr ? 'سبب التصحيح (إلزامي)' : 'Reason for the correction (required)'}
                        <textarea
                          rows={2}
                          value={finishReason}
                          onChange={(e) => setFinishReason(e.target.value)}
                          maxLength={500}
                          className="logos-input mt-1 w-full text-sm font-normal"
                        />
                      </label>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-3">
                        <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
                          {isAr ? 'موعد المراجعة (اختياري)' : 'Follow-up date (optional)'}
                          <input
                            type="date"
                            min={localToday()}
                            value={finishFollowUp.date}
                            onChange={(e) => setFinishFollowUp({ ...finishFollowUp, date: e.target.value })}
                            className="logos-input mt-1 w-full text-sm font-normal"
                          />
                        </label>
                        <label className="block text-xs font-bold text-[var(--clinic-secondary)] sm:col-span-2">
                          <span className="flex items-center gap-1">
                            {isAr ? 'ملاحظة للمراجعة' : 'Follow-up note'}
                            <DictationButton value={finishFollowUp.note} onChange={(note) => setFinishFollowUp({ ...finishFollowUp, note: note.slice(0, 200) })} disabled={!finishFollowUp.date} />
                          </span>
                          <input
                            type="text"
                            value={finishFollowUp.note}
                            maxLength={200}
                            disabled={!finishFollowUp.date}
                            onChange={(e) => setFinishFollowUp({ ...finishFollowUp, note: e.target.value })}
                            placeholder={isAr ? 'مثلاً: إعادة HbA1c' : 'e.g. repeat HbA1c'}
                            className="logos-input mt-1 w-full text-sm font-normal disabled:opacity-50"
                          />
                        </label>
                        <p className="text-[11px] text-[var(--clinic-muted)] sm:col-span-3">
                          {isAr ? 'يظهر موعد المراجعة في قائمة الاستدعاء عند حلوله.' : 'The follow-up appears in the recall list when it is due.'}
                        </p>
                      </div>
                    )}
                    {finishError && <p className="text-xs font-bold text-[var(--alert-critical)]">{finishError}</p>}
                    <div className="flex flex-wrap justify-end gap-2">
                      <button type="button" onClick={() => setFinishOpen(false)} className="rounded-xl px-3.5 py-2 text-xs font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]">
                        {isAr ? 'رجوع' : 'Back'}
                      </button>
                      <button
                        type="button"
                        disabled={
                          finishBusy ||
                          openCritical.length > 0 ||
                          parseVitals(draftEncounter.vitals).invalid.length > 0 ||
                          (Boolean(amendingVisit) && finishReason.trim().length < 3)
                        }
                        onClick={() => void handleSignVisit()}
                        className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {finishBusy
                          ? isAr
                            ? 'جاري الحفظ...'
                            : 'Saving...'
                          : amendingVisit
                            ? isAr
                              ? 'حفظ التصحيح'
                              : 'Save correction'
                            : isAr
                              ? 'توقيع وإنهاء'
                              : 'Sign and finish'}
                      </button>
                    </div>
                  </div>
                )}

                {activePatient && timelineOpen && (
                  <PatientTimelinePanel
                    isAr={isAr}
                    patient={activePatient}
                    visits={clinicVisits}
                    labs={snapshot?.labResults ?? []}
                    today={localToday()}
                    canWrite={hasClinicPermission(session.role, 'write_clinical_records', policy)}
                    amendingVisitId={amendingVisit?.id}
                    onCorrect={handleCorrectVisit}
                    onAddLab={addLabResult}
                    onVoidLab={voidLabResult}
                  />
                )}

                {/* SINGLE-ROW 6-STEP HORIZONTAL CLINICAL WORKFLOW (HX → Referral) */}
                {draftEncounter && activePatient && consultationVisit && (
                  <>
                    <ConsultationWorkflowPanel
                      clinicSettings={panelClinicSettings}
                      patient={panelPatient!}
                      visit={consultationVisit}
                      onChangeVisit={handlePanelVisitChange}
                      onActiveFieldChange={(stage) => setPanelStage(stage)}
                      lang={language}
                      showPatientHeader={false}
                      clinicTemplates={snapshot ? snapshot.clinicalTemplates ?? [] : undefined}
                      onSaveTemplate={canWritePediatrics ? upsertClinicalTemplate : undefined}
                      onDeleteTemplate={canWritePediatrics ? deleteClinicalTemplate : undefined}
                    />

                    {/* Fields the workflow panel does not cover, kept so no existing data is lost */}
                    {(panelStage === 'hx' ||
                      panelStage === 'diagnosis' ||
                      panelStage === 'referral') && (
                      <div className="logos-card space-y-3 p-4">
                        <h4 className="text-xs font-black text-[var(--clinic-secondary)]">
                          {isAr ? 'حقول إضافية' : 'Supplementary fields'}
                        </h4>

                        {panelStage === 'hx' && (
                          <div>
                            <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                              {isAr
                                ? 'التاريخ المرضي والجراحي السابق'
                                : 'Past Medical & Surgical History'}
                            </label>
                            <textarea
                              rows={2}
                              value={draftEncounter.pastMedicalHistory}
                              onChange={(e) =>
                                updateDraft({ pastMedicalHistory: e.target.value })
                              }
                              className="logos-input w-full text-sm"
                            />
                          </div>
                        )}

                        {panelStage === 'diagnosis' && (
                          <div className="grid gap-3 sm:grid-cols-3">
                            <div>
                              <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                                ICD-10
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                value={draftEncounter.diagnosisIcd10}
                                onChange={(e) =>
                                  updateDraft({ diagnosisIcd10: e.target.value })
                                }
                                placeholder="e.g., I10"
                                className="logos-input w-full font-mono text-sm"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                                {isAr ? 'التشخيص التفريقي' : 'Differential Diagnosis'}
                              </label>
                              <textarea
                                rows={2}
                                value={draftEncounter.differentialDiagnosis}
                                onChange={(e) =>
                                  updateDraft({ differentialDiagnosis: e.target.value })
                                }
                                className="logos-input w-full text-sm"
                              />
                            </div>
                          </div>
                        )}

                        {panelStage === 'referral' && (
                          <div className="max-w-xs">
                            <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                              {isAr ? 'درجة استعجال الإحالة' : 'Referral Urgency'}
                            </label>
                            <select
                              value={draftEncounter.referralUrgency}
                              onChange={(e) =>
                                updateDraft({
                                  referralUrgency: e.target
                                    .value as ClinicalEncounterDraft['referralUrgency'],
                                })
                              }
                              className="logos-input w-full text-sm"
                            >
                              <option value="routine">{isAr ? 'اعتيادية' : 'Routine'}</option>
                              <option value="urgent">{isAr ? 'عاجلة' : 'Urgent'}</option>
                              <option value="emergency">{isAr ? 'طارئة' : 'Emergency'}</option>
                            </select>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Save Footer */}
                    <div className="logos-card flex flex-wrap items-center justify-between gap-2 p-3">
                      <span className="text-xs font-semibold">
                        {saveFeedback ? (
                          <span className="text-[var(--alert-success)]">{saveFeedback}</span>
                        ) : draftDirty ? (
                          <span className="text-[var(--alert-warning)]">
                            {isAr ? 'تغييرات غير محفوظة' : 'Unsaved changes'}
                          </span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        disabled={
                          savingDraft ||
                          !hasClinicPermission(
                            session.role,
                            'write_clinical_records',
                            policy
                          )
                        }
                        onClick={() => void handleSaveEncounter()}
                        className="logos-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {savingDraft
                            ? isAr
                              ? 'جاري الحفظ...'
                              : 'Saving...'
                            : isAr
                            ? 'حفظ ومزامنة السجل'
                            : 'Save & Sync Record'}
                        </span>
                      </button>
                    </div>
                  </>
                )}
              </div>

            </div>
          ) : (
            /* ================= RECEPTION ROOM (FAITHFUL REFERENCE UI) ================= */
            <div className="space-y-4">
              {/* Top Global Search & Filter Strip */}
              <div className="logos-card flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--clinic-muted)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      isAr
                        ? 'ابحث بالاسم، رقم المريض (LG-xxxxx)، أو رقم الهاتف...'
                        : 'Search by patient name, Patient ID (LG-xxxxx), or phone...'
                    }
                    className="logos-input w-full ps-9 text-xs"
                  />
                </div>
                <select
                  value={dayFilter}
                  onChange={(e) => setDayFilter(e.target.value as 'today' | 'upcoming' | 'all')}
                  aria-label={isAr ? 'الفترة' : 'Period'}
                  className="logos-input w-auto text-xs font-bold"
                >
                  <option value="today">{isAr ? 'مواعيد اليوم' : "Today's queue"}</option>
                  <option value="upcoming">{isAr ? 'اليوم والقادمة' : 'Today and upcoming'}</option>
                  <option value="all">{isAr ? 'كل المواعيد' : 'All appointments'}</option>
                </select>
                {staleOpenCount > 0 && dayFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setDayFilter('all')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[color-mix(in_srgb,var(--alert-warning)_45%,transparent)] bg-[var(--alert-warning-soft)] px-3 py-2 text-xs font-bold text-[var(--alert-warning)]"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {isAr
                      ? `${staleOpenCount} موعد من أيام سابقة لم يُغلق`
                      : `${staleOpenCount} unfinished from earlier days`}
                  </button>
                )}
                {staleOpenCount > 0 && hasClinicPermission(session.role, 'postpone_appointments', policy) && (
                  <button
                    type="button"
                    onClick={() => setBulkPostpone('stale')}
                    className="rounded-xl border border-[color-mix(in_srgb,var(--alert-warning)_45%,transparent)] px-3 py-2 text-xs font-bold text-[var(--alert-warning)]"
                  >
                    {isAr ? 'نقلها إلى مواعيد جديدة' : 'Move them to new times'}
                  </button>
                )}
                {hasClinicPermission(session.role, 'postpone_appointments', policy) && (
                  <button
                    type="button"
                    onClick={() => setBulkPostpone('day')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-xs font-bold text-violet-600 dark:text-violet-300"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    {isAr ? 'تأجيل جماعي' : 'Postpone many'}
                  </button>
                )}
                {statusFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-xs font-bold text-[var(--clinic-accent)]"
                  >
                    {isAr ? 'إظهار الكل' : 'Show All'}
                  </button>
                )}
              </div>

              {/* 4 KPI Cards (Waiting, In Consultation, Delayed, Postponed) */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {(
                  [
                    {
                      key: 'waiting',
                      labelAr: 'بالانتظار',
                      labelEn: 'Waiting',
                      count: kpiCounts.waiting,
                      icon: Users,
                      color: 'text-[var(--alert-info)] bg-[var(--alert-info-soft)]',
                    },
                    {
                      key: 'in_consultation',
                      labelAr: 'داخل المعاينة',
                      labelEn: 'In Consultation',
                      count: kpiCounts.inConsultation,
                      icon: Stethoscope,
                      color: 'text-[var(--clinic-accent)] bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)]',
                    },
                    {
                      key: 'delayed',
                      labelAr: 'متأخر',
                      labelEn: 'Delayed',
                      count: kpiCounts.delayed,
                      icon: Clock,
                      color: 'text-[var(--alert-warning)] bg-[var(--alert-warning-soft)]',
                    },
                    {
                      key: 'postponed',
                      labelAr: 'مؤجل',
                      labelEn: 'Postponed',
                      count: kpiCounts.postponed,
                      icon: PauseCircle,
                      color: 'text-violet-600 dark:text-violet-300 bg-violet-500/15',
                    },
                  ] as const
                ).map((kpi) => {
                  const Icon = kpi.icon;
                  const active = statusFilter === kpi.key;
                  return (
                    <button
                      key={kpi.key}
                      type="button"
                      onClick={() =>
                        setStatusFilter(active ? 'all' : kpi.key)
                      }
                      className={`logos-card flex items-center justify-between p-4 text-start transition ${
                        active ? 'ring-2 ring-[var(--clinic-accent)]' : 'hover:border-[var(--clinic-accent)]/50'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-[var(--clinic-secondary)]">
                          {isAr ? kpi.labelAr : kpi.labelEn}
                        </div>
                        <div className="mt-1 text-2xl font-black text-[var(--clinic-ink)]">
                          {kpi.count}
                        </div>
                      </div>
                      <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${kpi.color}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                    </button>
                  );
                })}
              </div>

              <QueueInsightsPanel
                isAr={isAr}
                today={today}
                schedule={snapshot?.schedule}
                appointments={allAppointments}
                insights={queueInsights}
              />

              {/* 2-Column Split: Dynamic Waiting Queue + Quick Registration & Activity */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                {/* Dynamic Waiting Queue (8 cols) */}
                <div className="logos-card overflow-hidden xl:col-span-8">
                  <div className="flex items-center justify-between border-b border-[var(--clinic-border)] px-4 py-3.5">
                    <h2 className="text-sm font-black text-[var(--clinic-ink)]">
                      {isAr ? 'طابور الانتظار الديناميكي' : 'Dynamic Waiting Queue'}
                    </h2>
                    <span className="text-xs font-bold text-[var(--clinic-secondary)]">
                      {filteredAppointments.length} {isAr ? 'موعد' : 'appointments'}
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--clinic-border)]">
                    {filteredAppointments.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[var(--clinic-muted)]">
                        {isAr ? 'لا توجد مواعيد مطابقة للبحث.' : 'No matching appointments.'}
                      </div>
                    ) : (
                      filteredAppointments.map((apt) => (
                        <div
                          key={apt.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[var(--clinic-subtle)]/60"
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--clinic-accent-soft)] text-sm font-black text-[var(--clinic-accent)]">
                              #{apt.queueNumber}
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold text-[var(--clinic-ink)]">
                                  {apt.patientName}
                                </span>
                                <span className="rounded-md bg-[var(--clinic-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--clinic-accent)]">
                                  {apt.patientCode}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadgeStyle(
                                    apt.status
                                  )}`}
                                >
                                  {statusLabel(apt.status)}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[var(--clinic-secondary)]">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {apt.appointmentDate !== today && <span dir="ltr">{apt.appointmentDate} </span>}{apt.scheduledTime}
                                  {apt.delayMinutes > 0 && (
                                    <span className="font-bold text-[var(--alert-warning)]">
                                      → {apt.estimatedTime} (+{apt.delayMinutes}m)
                                    </span>
                                  )}
                                </span>
                                <span dir="ltr" className="inline-flex items-center gap-1">
                                  <Phone className="h-3 w-3" />
                                  {apt.patientPhone}
                                </span>
                                {(() => {
                                  const w = queueInsights.waits.get(apt.id);
                                  return w ? (
                                    <span
                                      className="font-bold text-[var(--alert-info)]"
                                      title={isAr ? `تقدير ${sourceText(w.source, true)}` : `Estimate ${sourceText(w.source, false)}`}
                                    >
                                      {isAr
                                        ? `الدور ${w.position} · ${w.waitMinutes === 0 ? 'الآن' : `~${w.waitMinutes} د`} (`
                                        : `Next #${w.position} · ${w.waitMinutes === 0 ? 'now' : `~${w.waitMinutes} min`} (`}
                                      <span dir="ltr">{w.expectedTime}</span>)
                                    </span>
                                  ) : null;
                                })()}
                                {!apt.arrivedAt &&
                                  (apt.status === 'scheduled' || apt.status === 'delayed') &&
                                  isFrequentNoShow(queueInsights.noShow, apt.patientId) && (
                                    <span className="rounded-md bg-[var(--alert-warning-soft)] px-1.5 py-0.5 font-bold text-[var(--alert-warning)]">
                                      {(() => {
                                        const p = queueInsights.noShow.byPatient.get(apt.patientId)!;
                                        return isAr ? `غاب عن ${p.noShows} من ${p.settled} مواعيد` : `Missed ${p.noShows} of ${p.settled} bookings`;
                                      })()}
                                    </span>
                                  )}
                                {apt.rescheduledFrom && (
                                  <span className="text-violet-500" title={apt.postponeReason}>
                                    {isAr ? 'نُقل من:' : 'Moved from:'} <span dir="ltr">{apt.rescheduledFrom.date} {apt.rescheduledFrom.time}</span>
                                  </span>
                                )}
                                {apt.postponedTo && (
                                  <span className="text-violet-500">
                                    {isAr ? 'مؤجل إلى:' : 'To:'} {apt.postponedTo}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Queue Action Buttons */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {apt.status !== 'in_consultation' &&
                              apt.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateAppointmentStatus({
                                      appointmentId: apt.id,
                                      status: 'waiting',
                                      notifyDoctor: true,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[color-mix(in_srgb,var(--alert-info)_30%,transparent)] bg-[var(--alert-info-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--alert-info)]"
                                >
                                  <Bell className="h-3 w-3" />
                                  <span>{isAr ? 'تنبيه الطبيب' : 'Notify Dr'}</span>
                                </button>
                              )}

                            {apt.status !== 'in_consultation' &&
                              apt.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void updateAppointmentStatus({
                                      appointmentId: apt.id,
                                      status: 'in_consultation',
                                    });
                                    setSelectedPatientId(apt.patientId);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--clinic-accent)]"
                                >
                                  <Stethoscope className="h-3 w-3" />
                                  <span>{isAr ? 'إدخال للمعاينة' : 'Start'}</span>
                                </button>
                              )}

                            <button
                              type="button"
                              onClick={() =>
                                void updateAppointmentStatus({
                                  appointmentId: apt.id,
                                  status: 'delayed',
                                  delayMinutes: apt.delayMinutes + 15,
                                })
                              }
                              className="rounded-lg border border-[color-mix(in_srgb,var(--alert-warning)_30%,transparent)] bg-[var(--alert-warning-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--alert-warning)]"
                            >
                              +15m
                            </button>

                            {hasClinicPermission(
                              session.role,
                              'postpone_appointments',
                              policy
                            ) && (
                              <button
                                type="button"
                                onClick={() => setPostponeTarget(apt)}
                                className="rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1.5 text-[11px] font-bold text-violet-600 dark:text-violet-300"
                              >
                                {isAr ? 'تأجيل' : 'Postpone'}
                              </button>
                            )}

                            {!apt.arrivedAt &&
                              (apt.status === 'scheduled' || apt.status === 'delayed') &&
                              hasClinicPermission(session.role, 'manage_appointments', policy) && (
                                <button
                                  type="button"
                                  onClick={() => void updateAppointmentStatus({ appointmentId: apt.id, status: 'no_show' })}
                                  className="rounded-lg border border-[color-mix(in_srgb,var(--alert-danger)_30%,transparent)] bg-[var(--alert-danger-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--alert-danger)]"
                                >
                                  {isAr ? 'لم يحضر' : 'No-show'}
                                </button>
                              )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Right Column: Quick Registration/Booking + Live Activity Feed (4 cols) */}
                <div className="space-y-4 xl:col-span-4">
                  <form onSubmit={handleQuickBookSubmit} className="logos-card space-y-3 p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]">
                        <UserPlus className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-black text-[var(--clinic-ink)]">
                          {isAr ? 'تسجيل وحجز سريع' : 'Quick Registration & Booking'}
                        </h3>
                        <p className="text-[10px] text-[var(--clinic-secondary)]">
                          {isAr
                            ? 'يُولّد رقم مريض LG تلقائياً ويدخل الطابور فوراً'
                            : 'Auto-generates LG Patient ID & pushes live to queue'}
                        </p>
                      </div>
                    </div>

                    <div className="relative">
                      <input
                        required
                        type="text"
                        value={quickForm.fullName}
                        onChange={(e) =>
                          setQuickForm({ ...quickForm, fullName: e.target.value })
                        }
                        placeholder={isAr ? 'الاسم الكامل للمريض *' : 'Patient Full Name *'}
                        className="logos-input w-full text-xs"
                      />
                      <DictationButton value={quickForm.fullName} onChange={(v) => setQuickForm((f) => ({ ...f, fullName: v }))} className="absolute end-1 top-1" />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        dir="ltr"
                        type="tel"
                        value={quickForm.phone}
                        onChange={(e) =>
                          setQuickForm({ ...quickForm, phone: e.target.value })
                        }
                        placeholder="+964770..."
                        className="logos-input w-full text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={quickForm.age}
                        onChange={(e) =>
                          setQuickForm({ ...quickForm, age: e.target.value })
                        }
                        placeholder={isAr ? 'العمر' : 'Age'}
                        className="logos-input w-full text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <select
                        value={quickForm.gender}
                        onChange={(e) =>
                          setQuickForm({
                            ...quickForm,
                            gender: e.target.value as 'male' | 'female',
                          })
                        }
                        className="logos-input w-full text-xs"
                      >
                        <option value="male">{isAr ? 'ذكر' : 'Male'}</option>
                        <option value="female">{isAr ? 'أنثى' : 'Female'}</option>
                      </select>
                    </div>

                    <BookingSlotPicker
                      isAr={isAr}
                      schedule={snapshot?.schedule}
                      appointments={snapshot?.appointments ?? []}
                      date={quickForm.appointmentDate}
                      time={quickForm.scheduledTime}
                      onChange={({ date, time }) => {
                        setBookingError(null);
                        setQuickForm({ ...quickForm, appointmentDate: date, scheduledTime: time });
                      }}
                    />

                    <div className="relative">
                    <DictationButton value={quickForm.allergies} onChange={(v) => setQuickForm((f) => ({ ...f, allergies: v }))} className="absolute end-1 top-1 z-10" />
                    <input
                      type="text"
                      value={quickForm.allergies}
                      onChange={(e) =>
                        setQuickForm({ ...quickForm, allergies: e.target.value })
                      }
                      placeholder={
                        isAr
                          ? 'الحساسية الدوائية (اختياري، مفصولة بفاصلة)'
                          : 'Allergies (optional, comma-separated)'
                      }
                      className="logos-input w-full text-xs"
                    />
                    </div>

                    <label className="flex items-center gap-2 text-[11px] font-semibold text-[var(--clinic-secondary)]">
                      <input
                        type="checkbox"
                        checked={quickForm.whatsappConsent}
                        onChange={(e) =>
                          setQuickForm({
                            ...quickForm,
                            whatsappConsent: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-[var(--clinic-accent)]"
                      />
                      <span>
                        {isAr
                          ? 'موافقة المريض على تذكيرات واتساب'
                          : 'Patient consents to WhatsApp reminders'}
                      </span>
                    </label>

                    {bookingError && (
                      <p role="alert" className="rounded-lg bg-[var(--alert-danger-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--alert-critical)]">
                        {bookingError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={bookingBusy}
                      className="logos-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        {bookingBusy
                          ? isAr
                            ? 'جاري التسجيل...'
                            : 'Booking...'
                          : isAr
                          ? 'إضافة للطابور الحي'
                          : 'Add to Live Queue'}
                      </span>
                    </button>
                  </form>

                  {/* Live Activity Feed */}
                  <div className="logos-card p-4">
                    <h3 className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[var(--clinic-muted)]">
                      <Calendar className="h-3.5 w-3.5 text-[var(--clinic-accent)]" />
                      <span>{isAr ? 'النشاط الحي للطابور' : 'Live Queue Activity'}</span>
                    </h3>
                    <div className="max-h-56 space-y-2 overflow-y-auto">
                      {(snapshot?.activityFeed ?? []).slice(0, 8).map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-[11px]"
                        >
                          <p className="font-semibold text-[var(--clinic-ink)]">
                            {isAr ? item.messageAr : item.messageEn}
                          </p>
                          <span className="mt-0.5 block text-[10px] text-[var(--clinic-muted)]">
                            {new Date(item.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {bulkPostpone && snapshot && (
        <BulkPostponeDialog
          isAr={isAr}
          today={today}
          schedule={snapshot.schedule}
          appointments={snapshot.appointments}
          batches={snapshot.postponeBatches ?? []}
          initialScope={bulkPostpone}
          onClose={() => setBulkPostpone(null)}
          apply={applyPostponement}
          undo={undoPostponement}
          notify={notifyAppointmentChange}
        />
      )}

      {/* Postpone Appointment Modal */}
      {postponeTarget && (
        <div className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="logos-card w-full max-w-md p-5">
            <h3 className="text-sm font-black text-[var(--clinic-ink)]">
              {isAr ? 'تأجيل موعد المريض' : 'Postpone Appointment'} — {postponeTarget.patientName}
            </h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'الموعد الجديد المقترح' : 'New Date / Time'}
                </label>
                <input
                  type="datetime-local"
                  value={postponeDate}
                  onChange={(e) => setPostponeDate(e.target.value)}
                  className="logos-input w-full text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'سبب التأجيل' : 'Reason'}
                </label>
                <input
                  type="text"
                  value={postponeReason}
                  onChange={(e) => setPostponeReason(e.target.value)}
                  placeholder={isAr ? 'مثال: بناءً على طلب المريض...' : 'e.g., Patient request...'}
                  className="logos-input w-full text-xs"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPostponeTarget(null)}
                className="rounded-xl border border-[var(--clinic-border)] px-3.5 py-2 text-xs font-bold text-[var(--clinic-secondary)]"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmPostpone()}
                className="logos-btn-primary rounded-xl px-4 py-2 text-xs font-bold"
              >
                {isAr ? 'تأكيد التأجيل' : 'Confirm Postpone'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role Switch (PIN) Modal */}
      {roleModalOpen && (
        <div className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleRoleSwitchSubmit} className="logos-card w-full max-w-sm space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[var(--clinic-ink)]">
                {isAr ? 'تبديل دور المستخدم' : 'Switch Clinic Role'}
              </h3>
              <button type="button" onClick={() => setRoleModalOpen(false)}>
                <X className="h-4 w-4 text-[var(--clinic-secondary)]" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['doctor', 'secretary', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setTargetRole(r)}
                  className={`rounded-xl border py-2 text-xs font-bold capitalize transition ${
                    targetRole === r
                      ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]'
                      : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'رمز الدخول (PIN)' : 'Access PIN'}
              </label>
              <input
                type="password"
                required
                value={rolePin}
                onChange={(e) => setRolePin(e.target.value)}
                placeholder="••••"
                className="logos-input w-full text-center font-mono text-sm tracking-widest"
              />
              <p className="mt-1 text-[10px] text-[var(--clinic-muted)]">
                {isAr
                  ? 'الرموز الافتراضية للتطوير: طبيب 1234 • سكرتارية 0000 • إدارة 9999'
                  : 'Default dev PINs: Doctor 1234 • Secretary 0000 • Admin 9999'}
              </p>
            </div>

            {roleError && (
              <p className="text-xs font-bold text-[var(--alert-critical)]">{roleError}</p>
            )}

            <button
              type="submit"
              className="logos-btn-primary w-full rounded-xl py-2.5 text-xs font-bold"
            >
              {isAr ? 'تأكيد وتفعيل الصلاحيات' : 'Authenticate & Switch'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await signOut();
                if (res.ok) setRoleModalOpen(false);
              }}
              className="w-full rounded-xl border border-[var(--clinic-border)] py-2 text-xs font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
              data-testid="sign-out"
            >
              {isAr ? 'تسجيل الخروج من هذا الجهاز' : 'Sign out on this device'}
            </button>
          </form>
        </div>
      )}
      {/* The LOGOS assistant floats over every page. In the finance module it opens
          the module's own docked finance chat; in the consultation room it holds the
          clinical copilot; elsewhere the general assistant with the page as context. */}
      {isFinanceSection && canViewFinance ? (
        <FloatingCopilot
          isAr={isAr}
          darkMode={darkMode}
          open={false}
          onOpenChange={() => {}}
          onLaunch={() => setFinanceChatSignal((n) => n + 1)}
          state={robotStateForChat(financeChatState)}
          title={isAr ? 'المساعد المالي' : 'Finance assistant'}
        />
      ) : (
        <FloatingCopilot
          isAr={isAr}
          darkMode={darkMode}
          open={assistantOpen}
          onOpenChange={setAssistantOpen}
          wide={inConsultation}
          state={inConsultation ? robotStateForCopilot(copilotStatus.state) : robotStateForChat(assistantChatState)}
          title={inConsultation ? (isAr ? 'المساعد السريري' : 'Clinical copilot') : isAr ? 'مساعد LOGOS' : 'LOGOS assistant'}
          badge={
            inConsultation ? (
              <span
                className="rounded-full border px-1.5 py-px text-[10px] font-extrabold"
                style={{ borderColor: copilotStateStyle(copilotStatus.state).ink, color: copilotStateStyle(copilotStatus.state).ink }}
                data-copilot-state={copilotStatus.state}
              >
                {isAr ? copilotStateStyle(copilotStatus.state).meta.ar : copilotStateStyle(copilotStatus.state).meta.en}
              </span>
            ) : undefined
          }
        >
          {inConsultation ? (
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              <DynamicClinicalCopilot
                          embedded
                          ruleSignals={copilotRuleSignals}
                          onStatusChange={setCopilotStatus}
                          onMinimize={() => setAssistantOpen(false)}
                          darkMode={darkMode}
                          language={language}
                          specialtyId={(snapshot?.specialty as SpecialtyId) || 'internal_medicine'}
                          activeSection={panelStage}
                          patientLabel={
                            activePatient
                              ? `${activePatient.fullName} (${activePatient.patientCode})`
                              : isAr
                              ? 'لا يوجد مريض نشط'
                              : 'No active patient'
                          }
                          clinicalSnapshot={copilotSnapshot}
                          currentPrescriptions={copilotPrescriptions}
                          onStageDiagnosis={(diagnosis) => {
                            if (!draftEncounter) return;
                            if (!draftEncounter.diagnosisPrimary.trim()) {
                              updateDraft({ diagnosisPrimary: diagnosis });
                            } else {
                              const ddx = draftEncounter.differentialDiagnosis.trim();
                              if (!ddx.split(/\n|،|,/).map((x) => x.trim()).includes(diagnosis)) {
                                updateDraft({ differentialDiagnosis: ddx ? `${ddx}\n${diagnosis}` : diagnosis });
                              }
                            }
                          }}
                          onStageInvestigation={(testName) => {
                            if (!draftEncounter) return;
                            const inv = draftEncounter.investigations;
                            const all = [...inv.lab, ...inv.radiology, ...inv.histopathology, ...inv.procedures];
                            if (all.includes(testName)) return;
                            updateDraft({ investigations: { ...inv, lab: [...inv.lab, testName] } });
                          }}
                          onStagePrescription={(alt) => {
                            if (!draftEncounter) return;
                            updateDraft({
                              prescriptionItems: [
                                ...draftEncounter.prescriptionItems,
                                {
                                  id: `rx-${Date.now()}`,
                                  drugName: alt.iraqiBrandNote ? `${alt.genericName} (${alt.iraqiBrandNote})` : alt.genericName,
                                  genericName: alt.genericName,
                                  dosage: [alt.strength, alt.dose, alt.route].filter(Boolean).join(' '),
                                  frequency: alt.frequency,
                                  duration: alt.duration,
                                  instructions: alt.instructions,
                                },
                              ],
                            });
                          }}
                          className="h-full"
                        />
            </div>
          ) : (
            assistantPage === 'anatomical_models' ? (
              <AgentChat
                key="anatomy_studio"
                agent="anatomy_studio"
                isAr={isAr}
                context={{ page: assistantPage }}
                suggestions={assistantSuggestions(assistantPage)}
                storageKey="logos_anatomy_studio_v1"
                placeholder={['اطلب ما تريد رؤيته في النموذج…', 'Ask to show something in the model…']}
                onStateChange={setAssistantChatState}
                className="min-h-0 flex-1"
              />
            ) : (
              <AgentChat
                key="workspace_assistant"
                agent="workspace_assistant"
                isAr={isAr}
                context={{ page: assistantPage, patientId: activePatient?.id }}
                suggestions={assistantSuggestions(assistantPage)}
                storageKey="logos_workspace_assistant_v1"
                placeholder={['اسأل عن هذه الصفحة…', 'Ask about this page…']}
                onStateChange={setAssistantChatState}
                className="min-h-0 flex-1"
              />
            )
          )}
        </FloatingCopilot>
      )}
      {visitConflict && (
        <VisitConflictDialog
          isAr={isAr}
          mine={visitConflict.mine}
          theirs={visitConflict.theirs}
          busy={conflictBusy}
          onKeepMine={() => void keepMyVisitVersion()}
          onUseTheirs={takeSavedVisitVersion}
          onCancel={() => setVisitConflict(null)}
        />
      )}
    </div>
    </VoiceInputProvider>
  );
}

/** The clinical copilot's state shown by the floating robot. */
function robotStateForCopilot(state: CopilotStatus['state']): RobotAnimationState {
  if (state === 'safety_alert') return 'critical';
  if (state === 'important_warning') return 'caution';
  if (state === 'confirmation') return 'success';
  if (state === 'insight' || state === 'suggestion') return 'attention';
  return 'idle';
}

/** Starter questions for the floating assistant, by page. */
function assistantSuggestions(page: AssistantPage): Array<[string, string]> {
  switch (page) {
    case 'anatomical_models':
      return [
        ['اشرح هذا التشريح', 'Explain this anatomy'],
        ['أرني المدخل الجراحي', 'Show the surgical approach'],
        ['قارن بين الإجراءات', 'Compare procedures'],
        ['ابحث عن أبحاث حول هذا', 'Find research on this'],
        ['أرني العصب الفخذي الأيمن', 'Show me the right femoral nerve'],
        ['شغّل نبض القلب وسدّ الشريان الأمامي النازل', 'Start the heartbeat and block the LAD'],
        ['افتح عملية استئصال الزائدة', 'Open the appendectomy'],
        ['أخفِ الجلد واعرض من الخلف', 'Hide the skin and show the back view'],
      ];
    case 'inventory':
      return [
        ['ما الأصناف التي ستنفد قريباً؟', 'Which items will run out soon?'],
        ['هل هناك مواد منتهية الصلاحية؟', 'Is anything expired?'],
      ];
    case 'billing':
      return [
        ['ما أسعار الخدمات؟', 'What are the service prices?'],
        ['كم موعداً اليوم؟', 'How many appointments today?'],
      ];
    case 'reception':
    case 'calendar':
      return [
        ['كم موعداً اليوم وما حالتها؟', 'How many appointments today, and their status?'],
        ['ما متوسط التأخير اليوم؟', 'What is the average delay today?'],
        ['كم موعداً غداً؟', 'How many appointments tomorrow?'],
      ];
    default:
      return [
        ['ماذا لدي اليوم؟', 'What do I have today?'],
        ['هل هناك نقص في المخزون؟', 'Is any stock running low?'],
      ];
  }
}

export default DoctorReceptionWorkspace;
