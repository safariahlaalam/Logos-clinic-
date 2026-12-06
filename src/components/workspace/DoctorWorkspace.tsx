'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Bot,
  Box,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DollarSign,
  FileText,
  FlaskConical,
  Languages,
  Lock,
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
import {
  AppointmentQueueStatus,
  ClinicalWorkflowStepId,
  PlatformRole,
  RoomMode,
  UnifiedAppointment,
  UnifiedPatient,
} from '@/types/clinic-platform';
import { ConsultationWorkflowPanel } from '@/components/consultation/ConsultationWorkflowPanel';
import { WhatsAppReminderCenter } from '@/components/whatsapp/WhatsAppReminderCenter';
import { useWhatsAppReminders } from '@/hooks/useWhatsAppReminders';
import type { SchedulableAppointment } from '@/lib/whatsapp-reminder-engine';

type WorkspaceSection =
  | 'workspace'
  | 'anatomical_models'
  | 'financial_overview'
  | 'whatsapp_automation'
  | 'settings';

const WORKFLOW_STEPS: Array<{
  id: ClinicalWorkflowStepId;
  labelEn: string;
  labelAr: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'history', labelEn: 'HX', labelAr: 'القصة المرضية', icon: FileText },
  { id: 'examination', labelEn: 'Exam', labelAr: 'الفحص', icon: Activity },
  { id: 'investigations', labelEn: 'Investigations', labelAr: 'التحقيقات', icon: FlaskConical },
  { id: 'diagnosis', labelEn: 'Diagnosis', labelAr: 'التشخيص', icon: ClipboardCheck },
  { id: 'prescription', labelEn: 'Prescription', labelAr: 'الوصفة', icon: Pill },
  { id: 'referral', labelEn: 'Referral', labelAr: 'الإحالة', icon: Send },
];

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
    lastError,
    clearError,
    refresh,
    registerAndBook,
    updateAppointmentStatus,
    saveEncounter,
    updateClinicSettings,
    switchRole,
  } = useClinicRealtimeSync();

  const [language, setLanguage] = useState<'ar' | 'en'>('ar');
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
  const { notifyAppointmentChange } = useWhatsAppReminders(schedulableAppointments);

  const [roomMode, setRoomMode] = useState<RoomMode>('doctor');
  const [section, setSection] = useState<WorkspaceSection>('workspace');
  const [activeStep, setActiveStep] = useState<ClinicalWorkflowStepId>('history');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  // Selected patient in Doctor Room (preserved across room switches)
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [draftEncounter, setDraftEncounter] = useState<ClinicalEncounterDraft | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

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
  });
  const [bookingBusy, setBookingBusy] = useState(false);

  // Postpone modal state
  const [postponeTarget, setPostponeTarget] = useState<UnifiedAppointment | null>(null);
  const [postponeDate, setPostponeDate] = useState('');
  const [postponeReason, setPostponeReason] = useState('');

  // Role switch PIN modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [targetRole, setTargetRole] = useState<PlatformRole>('secretary');
  const [rolePin, setRolePin] = useState('');
  const [roleError, setRoleError] = useState<string | null>(null);

  // Quick prescription row adder
  const [newRx, setNewRx] = useState({
    drugName: '',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
  });

  // Copilot quick preview chat state (full AI + 3D Robot arrives in Phase 5)
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [copilotMessages, setCopilotMessages] = useState<
    Array<{ id: string; role: 'assistant' | 'user'; text: string }>
  >([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'مرحباً دكتور. أنا مساعد LOGOS السريري — سياق المريض النشط مُزامَن معي لحظياً.',
    },
  ]);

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
    window.dispatchEvent(new Event('logos:theme-changed'));
  };

  const toggleLanguage = () => {
    const next = language === 'ar' ? 'en' : 'ar';
    setLanguage(next);
    localStorage.setItem('logos_ui_lang', next);
  };

  // Enforce RBAC if role changes to secretary without doctor room access
  useEffect(() => {
    if (
      roomMode === 'doctor' &&
      !canSwitchToRoom(session.role, 'doctor', policy)
    ) {
      setRoomMode('reception');
    }
  }, [policy, roomMode, session.role]);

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

  // Hydrate encounter draft when selected patient changes
  useEffect(() => {
    if (!snapshot || !selectedPatientId) {
      setDraftEncounter(null);
      return;
    }
    const existing = snapshot.encounters[selectedPatientId];
    setDraftEncounter(
      existing ? { ...existing } : emptyEncounter(selectedPatientId, activeAppointment?.id)
    );
  }, [snapshot?.encounters, selectedPatientId, activeAppointment?.id, snapshot]);

  // Queue KPIs for Reception Room
  const kpiCounts = useMemo(() => {
    const list = snapshot?.appointments ?? [];
    return {
      waiting: list.filter((a) => a.status === 'waiting' || a.status === 'arrived').length,
      inConsultation: list.filter((a) => a.status === 'in_consultation').length,
      delayed: list.filter((a) => a.status === 'delayed').length,
      postponed: list.filter((a) => a.status === 'postponed').length,
    };
  }, [snapshot?.appointments]);

  const filteredAppointments = useMemo(() => {
    const list = snapshot?.appointments ?? [];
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
      .sort((a, b) => a.queueNumber - b.queueNumber);
  }, [snapshot?.appointments, searchQuery, statusFilter]);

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
    const res = await saveEncounter(draftEncounter);
    setSavingDraft(false);
    if (res.ok) {
      setSaveFeedback(isAr ? 'تم حفظ السجل السريري ومزامنته' : 'Clinical record saved & synced');
      setTimeout(() => setSaveFeedback(null), 2600);
    }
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
    });
    setBookingBusy(false);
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

  const addPrescriptionItem = () => {
    if (!draftEncounter || !newRx.drugName.trim()) return;
    setDraftEncounter({
      ...draftEncounter,
      prescriptionItems: [
        ...draftEncounter.prescriptionItems,
        {
          id: `rx-${Date.now()}`,
          drugName: newRx.drugName.trim(),
          dosage: newRx.dosage.trim() || '1 tab',
          frequency: newRx.frequency.trim() || 'BD',
          duration: newRx.duration.trim() || '7 days',
          instructions: newRx.instructions.trim(),
        },
      ],
    });
    setNewRx({ drugName: '', dosage: '', frequency: '', duration: '', instructions: '' });
  };

  const statusBadgeStyle = (status: AppointmentQueueStatus) => {
    switch (status) {
      case 'in_consultation':
        return 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30';
      case 'waiting':
      case 'arrived':
        return 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30';
      case 'delayed':
        return 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30';
      case 'postponed':
        return 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30';
      case 'completed':
        return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30';
      case 'cancelled':
        return 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30';
      default:
        return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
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
    };
    return isAr ? map[status].ar : map[status].en;
  };

  const canViewFinance = hasClinicPermission(session.role, 'view_finances', policy);
  const canManagePermissions = hasClinicPermission(
    session.role,
    'manage_users_permissions',
    policy
  );
  const isPediatrics = snapshot?.specialty === 'pediatrics';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5 overflow-y-auto">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2">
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
        <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2.5">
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
        <nav className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setSection('workspace');
              setMobileNavOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
              section === 'workspace'
                ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]'
                : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-ink)]'
            }`}
          >
            {roomMode === 'doctor' ? (
              <Stethoscope className="h-4 w-4 shrink-0" />
            ) : (
              <Users className="h-4 w-4 shrink-0" />
            )}
            <span>
              {roomMode === 'doctor'
                ? isAr
                  ? 'مساحة المعاينة السريرية'
                  : 'Clinical Consultation'
                : isAr
                ? 'لوحة الاستقبال والطابور'
                : 'Reception & Queue'}
            </span>
          </button>

          {roomMode === 'doctor' && (
            <button
              type="button"
              onClick={() => {
                setSection('anatomical_models');
                setMobileNavOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                section === 'anatomical_models'
                  ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]'
                  : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-ink)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Box className="h-4 w-4 shrink-0" />
                <span>{isAr ? 'النماذج التشريحية' : 'Anatomical Models'}</span>
              </span>
              {isPediatrics && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                  {isAr ? 'أطفال' : 'Peds'}
                </span>
              )}
            </button>
          )}

          {roomMode === 'reception' && (
            <button
              type="button"
              onClick={() => {
                setSection('whatsapp_automation');
                setMobileNavOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                section === 'whatsapp_automation'
                  ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]'
                  : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-ink)]'
              }`}
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'تذكيرات واتساب' : 'WhatsApp Reminders'}</span>
            </button>
          )}

          {canViewFinance && (
            <button
              type="button"
              onClick={() => {
                setSection('financial_overview');
                setMobileNavOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                section === 'financial_overview'
                  ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]'
                  : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-ink)]'
              }`}
            >
              <DollarSign className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'الإدارة المالية' : 'Financial Overview'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSection('settings');
              setMobileNavOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
              section === 'settings'
                ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]'
                : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-ink)]'
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>{isAr ? 'الإعدادات والصلاحيات' : 'Settings & Access'}</span>
          </button>
        </nav>

        {/* Doctor Sidebar Live Queue List (matches Doctor Room Reference) */}
        {roomMode === 'doctor' && (
          <div className="pt-2">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--clinic-muted)]">
                {isAr ? 'الطابور الحي' : 'Live Queue'}
              </span>
              <span className="rounded-full bg-[var(--clinic-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--clinic-accent)]">
                {(snapshot?.appointments ?? []).filter(
                  (a) => a.status !== 'completed' && a.status !== 'cancelled'
                ).length}
              </span>
            </div>
            <div className="space-y-1.5">
              {(snapshot?.appointments ?? [])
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
      <div className="mt-4 space-y-2 border-t border-[var(--clinic-border)] pt-3">
        <button
          type="button"
          onClick={() =>
            handleRoomSwitch(roomMode === 'doctor' ? 'reception' : 'doctor')
          }
          className="logos-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold shadow-sm"
        >
          <ArrowLeftRight className="h-4 w-4" />
          <span>
            {roomMode === 'doctor'
              ? isAr
                ? 'التبديل إلى غرفة الاستقبال'
                : 'Switch to Reception Room'
              : isAr
              ? 'التبديل إلى غرفة الطبيب'
              : 'Switch to Doctor Room'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-2 text-[11px] font-bold text-[var(--clinic-ink)] transition hover:border-[var(--clinic-accent)]"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-sky-600" />}
            <span>{darkMode ? (isAr ? 'نهاري' : 'Light') : (isAr ? 'ليلي' : 'Dark')}</span>
          </button>
          <button
            type="button"
            onClick={toggleLanguage}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-2 text-[11px] font-bold text-[var(--clinic-ink)] transition hover:border-[var(--clinic-accent)]"
          >
            <Languages className="h-3.5 w-3.5 text-[var(--clinic-accent)]" />
            <span>{isAr ? 'EN' : 'عربي'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="flex min-h-screen bg-[var(--clinic-bg)] text-[var(--clinic-ink)]"
    >
      {/* Desktop Left/Right Sidebar */}
      <aside className="logos-sidebar no-print hidden w-[272px] shrink-0 border-e lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="logos-sidebar relative z-10 h-full w-[280px] border-e shadow-2xl">
            {sidebarContent}
          </div>
          <div
            className="flex-1 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global Slim Status Bar (Mobile menu + Sync Status + Error Toast) */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--clinic-border)] bg-[var(--clinic-card)]/90 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-[var(--clinic-border)] p-1.5 text-[var(--clinic-ink)] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-black tracking-tight text-[var(--clinic-ink)]">
              {roomMode === 'doctor'
                ? isAr
                  ? 'غرفة الطبيب'
                  : 'Doctor Room'
                : isAr
                ? 'غرفة الاستقبال'
                : 'Reception Room'}
            </h1>
            <span className="hidden rounded-full bg-[var(--clinic-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--clinic-secondary)] sm:inline-block">
              {new Date().toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Real-Time Sync Indicator */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                connectionState === 'connected'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                  : connectionState === 'reconnecting'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
              }`}
            >
              {connectionState === 'connected' ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : connectionState === 'reconnecting' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              <span>
                {connectionState === 'connected'
                  ? isAr
                    ? 'المزامنة الفورية: نشطة'
                    : 'Real-Time Sync: Active'
                  : connectionState === 'reconnecting'
                  ? isAr
                    ? 'جاري إعادة الاتصال...'
                    : 'Reconnecting...'
                  : isAr
                  ? `وضع غير متصل (${pendingCount})`
                  : `Offline (${pendingCount} queued)`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-1.5 text-[var(--clinic-secondary)] hover:text-[var(--clinic-accent)]"
              title={isAr ? 'تحديث المزامنة' : 'Refresh sync'}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {lastError && (
          <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-600 dark:text-rose-300">
            <span>{lastError}</span>
            <button type="button" onClick={clearError}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* MAIN WORKSPACE BODY */}
        <main className="flex-1 p-4 lg:p-5">
          {section === 'settings' ? (
            <div className="mx-auto max-w-3xl space-y-4">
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
                      {
                        key: 'secretaryCanViewFinances',
                        ar: 'السماح بالاطلاع على الملخص المالي',
                        en: 'Allow viewing Financial Overview',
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
          ) : section === 'anatomical_models' ? (
            <div className="logos-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-[var(--clinic-ink)]">
                    {isAr ? 'النماذج التشريحية ثلاثية الأبعاد' : 'Anatomical Models (3D Platform)'}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
                    {isPediatrics
                      ? isAr
                        ? 'وضع طب الأطفال مفعّل: يشمل النماذج التشريحية + وحدة التثقيف الطبي للأطفال.'
                        : 'Pediatrics specialty active: includes Anatomical Models + Pediatric Education.'
                      : isAr
                      ? 'منصة التشريح التفاعلي ثلاثي الأبعاد (جاهزة للترقية الكاملة في المرحلة 6).'
                      : 'Interactive 3D Anatomy platform slot (full GLB + CT/MRI + Pathway Explorer ships in Phase 6).'}
                  </p>
                </div>
                <span className="rounded-full bg-[var(--clinic-accent-soft)] px-3 py-1 text-xs font-bold text-[var(--clinic-accent)]">
                  {isAr ? 'المرحلة 6' : 'Phase 6 Module'}
                </span>
              </div>
            </div>
          ) : section === 'whatsapp_automation' ? (
            <div className="logos-card p-6">
              <h2 className="text-lg font-black text-[var(--clinic-ink)]">
                {isAr ? 'أتمتة وتذكيرات واتساب الأعمال' : 'WhatsApp Business Reminders & Templates'}
              </h2>
              <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
                {isAr
                  ? 'سيتم تفعيل القواعد المتعددة (دقائق/ساعات/أيام) وقوالب الرسائل وسجل التوصيل الكامل في المرحلة 4.'
                  : 'Multi-rule scheduling (minutes/hours/days), bilingual templates, and delivery logs activate in Phase 4.'}
              </p>
            </div>
          ) : section === 'financial_overview' ? (
            <div className="logos-card p-6">
              <h2 className="text-lg font-black text-[var(--clinic-ink)]">
                {isAr ? 'الإدارة المالية والمستشار المالي الذكي' : 'Financial Management & Iraqi Clinic AI Consultant'}
              </h2>
              <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
                {isAr
                  ? 'دفتر الإيرادات والمصروفات والرواتب والتدفق النقدي والمستشار المالي العراقي سيكتمل في المرحلة 7.'
                  : 'Full revenue/expenses/payroll ledger, net profit charts, and Iraqi Clinic AI Advisor ship in Phase 7.'}
              </p>
            </div>
          ) : roomMode === 'doctor' ? (
            /* ================= DOCTOR ROOM (FAITHFUL 3-ZONE LAYOUT) ================= */
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              {/* Center Clinical Workspace (8 cols on XL) */}
              <div className="space-y-4 xl:col-span-8">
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
                              <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300">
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
                              <span className="text-amber-600 dark:text-amber-300">
                                • {activePatient.chronicConditions.join(' • ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Contextual Print & Complete Visit Actions */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-xs font-bold text-[var(--clinic-ink)] transition hover:border-[var(--clinic-accent)] hover:text-[var(--clinic-accent)]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>{isAr ? 'طباعة سياقية' : 'Print'}</span>
                        </button>
                        {activeAppointment && activeAppointment.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() =>
                              void updateAppointmentStatus({
                                appointmentId: activeAppointment.id,
                                status: 'completed',
                              })
                            }
                            className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{isAr ? 'إنهاء المعاينة' : 'Finish Visit'}</span>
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

                {/* SINGLE-ROW 6-ICON HORIZONTAL CLINICAL WORKFLOW BAR */}
                <div className="logos-card p-1.5">
                  <div
                    role="tablist"
                    aria-label="Clinical workflow steps"
                    className="flex flex-nowrap items-center gap-1 overflow-x-auto"
                  >
                    {WORKFLOW_STEPS.map((step) => {
                      const Icon = step.icon;
                      const isActive = activeStep === step.id;
                      return (
                        <button
                          key={step.id}
                          role="tab"
                          aria-selected={isActive}
                          type="button"
                          onClick={() => setActiveStep(step.id)}
                          className={`flex min-w-fit flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                            isActive
                              ? 'bg-[var(--clinic-accent)] text-white shadow-sm'
                              : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-ink)]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{isAr ? step.labelAr : step.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Clinical Step Documentation Card */}
                {draftEncounter && (
                  <div className="logos-card p-5">
                    {activeStep === 'history' && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-black text-[var(--clinic-ink)]">
                          {isAr ? 'القصة المرضية (HX)' : 'Patient History (HX)'}
                        </h3>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                            {isAr ? 'الشكوى الرئيسية (Chief Complaint)' : 'Chief Complaint'}
                          </label>
                          <input
                            type="text"
                            value={draftEncounter.chiefComplaint}
                            onChange={(e) =>
                              setDraftEncounter({
                                ...draftEncounter,
                                chiefComplaint: e.target.value,
                              })
                            }
                            placeholder={
                              isAr
                                ? 'مثال: ألم صدري منذ يومين أو صداع متكرر...'
                                : 'e.g., Persistent headache for 3 days...'
                            }
                            className="logos-input w-full text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                            {isAr
                              ? 'تفاصيل المرض الحالي (HPI)'
                              : 'History of Present Illness (HPI)'}
                          </label>
                          <textarea
                            rows={4}
                            value={draftEncounter.historyOfPresentIllness}
                            onChange={(e) =>
                              setDraftEncounter({
                                ...draftEncounter,
                                historyOfPresentIllness: e.target.value,
                              })
                            }
                            className="logos-input w-full text-sm"
                          />
                        </div>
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
                              setDraftEncounter({
                                ...draftEncounter,
                                pastMedicalHistory: e.target.value,
                              })
                            }
                            className="logos-input w-full text-sm"
                          />
                        </div>
                      </div>
                    )}

                    {activeStep === 'examination' && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-black text-[var(--clinic-ink)]">
                          {isAr ? 'العلامات الحيوية والفحص السريري' : 'Vitals & Physical Examination'}
                        </h3>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                          {(
                            [
                              ['bp', 'BP (mmHg)', '120/80'],
                              ['hr', 'HR (bpm)', '76'],
                              ['temp', 'Temp (°C)', '36.8'],
                              ['spo2', 'SpO2 (%)', '98'],
                              ['weightKg', 'Weight (kg)', '75'],
                            ] as const
                          ).map(([field, label, ph]) => (
                            <div key={field}>
                              <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                                {label}
                              </label>
                              <input
                                type="text"
                                value={draftEncounter.vitals[field]}
                                onChange={(e) =>
                                  setDraftEncounter({
                                    ...draftEncounter,
                                    vitals: {
                                      ...draftEncounter.vitals,
                                      [field]: e.target.value,
                                    },
                                  })
                                }
                                placeholder={ph}
                                className="logos-input w-full text-xs font-bold"
                              />
                            </div>
                          ))}
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                            {isAr ? 'ملاحظات الفحص السريري' : 'Systemic Examination Findings'}
                          </label>
                          <textarea
                            rows={5}
                            value={draftEncounter.examinationNotes}
                            onChange={(e) =>
                              setDraftEncounter({
                                ...draftEncounter,
                                examinationNotes: e.target.value,
                              })
                            }
                            className="logos-input w-full text-sm"
                          />
                        </div>
                      </div>
                    )}

                    {activeStep === 'investigations' && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-black text-[var(--clinic-ink)]">
                          {isAr
                            ? 'التحقيقات والفحوصات (مختبر، أشعة، نسيج مرضي، إجراءات)'
                            : 'Investigations (Lab, Radiology, Histopathology, Procedures)'}
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {(
                            [
                              ['lab', isAr ? 'الفحوصات المختبرية (Lab)' : 'Laboratory Tests'],
                              ['radiology', isAr ? 'الأشعة والسونار (Radiology)' : 'Radiology & Imaging'],
                              ['histopathology', isAr ? 'النسيج المرضي (Histopathology)' : 'Histopathology'],
                              ['procedures', isAr ? 'إجراءات خاصة (Procedures)' : 'Special Procedures'],
                            ] as const
                          ).map(([key, title]) => (
                            <div
                              key={key}
                              className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3"
                            >
                              <label className="mb-1.5 block text-xs font-bold text-[var(--clinic-ink)]">
                                {title}
                              </label>
                              <textarea
                                rows={3}
                                value={draftEncounter.investigations[key].join('\n')}
                                onChange={(e) =>
                                  setDraftEncounter({
                                    ...draftEncounter,
                                    investigations: {
                                      ...draftEncounter.investigations,
                                      [key]: e.target.value
                                        .split('\n')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    },
                                  })
                                }
                                placeholder={
                                  isAr ? 'عنصر واحد في كل سطر...' : 'One order per line...'
                                }
                                className="logos-input w-full bg-[var(--clinic-card)] text-xs"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeStep === 'diagnosis' && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-black text-[var(--clinic-ink)]">
                          {isAr ? 'التشخيص السريري ورمز ICD-10' : 'Clinical Diagnosis & ICD-10'}
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                              {isAr ? 'التشخيص الرئيسي' : 'Primary Diagnosis'}
                            </label>
                            <input
                              type="text"
                              value={draftEncounter.diagnosisPrimary}
                              onChange={(e) =>
                                setDraftEncounter({
                                  ...draftEncounter,
                                  diagnosisPrimary: e.target.value,
                                })
                              }
                              className="logos-input w-full text-sm"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                              ICD-10
                            </label>
                            <input
                              type="text"
                              value={draftEncounter.diagnosisIcd10}
                              onChange={(e) =>
                                setDraftEncounter({
                                  ...draftEncounter,
                                  diagnosisIcd10: e.target.value,
                                })
                              }
                              placeholder="e.g., I10"
                              className="logos-input w-full font-mono text-sm"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                            {isAr ? 'التشخيص التفريقي' : 'Differential Diagnosis'}
                          </label>
                          <textarea
                            rows={3}
                            value={draftEncounter.differentialDiagnosis}
                            onChange={(e) =>
                              setDraftEncounter({
                                ...draftEncounter,
                                differentialDiagnosis: e.target.value,
                              })
                            }
                            className="logos-input w-full text-sm"
                          />
                        </div>
                      </div>
                    )}

                    {activeStep === 'prescription' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-black text-[var(--clinic-ink)]">
                            {isAr ? 'الوصفة الطبية (Rx)' : 'Prescription (Rx)'}
                          </h3>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {isAr ? 'فحص الأمان الدوائي مفعّل' : 'Safety Gate Ready'}
                          </span>
                        </div>

                        {/* Add drug bar */}
                        <div className="grid gap-2 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3 sm:grid-cols-12">
                          <input
                            type="text"
                            value={newRx.drugName}
                            onChange={(e) =>
                              setNewRx({ ...newRx, drugName: e.target.value })
                            }
                            placeholder={isAr ? 'اسم الدواء...' : 'Medication name...'}
                            className="logos-input bg-[var(--clinic-card)] text-xs sm:col-span-4"
                          />
                          <input
                            type="text"
                            value={newRx.dosage}
                            onChange={(e) => setNewRx({ ...newRx, dosage: e.target.value })}
                            placeholder={isAr ? 'الجرعة' : 'Dose'}
                            className="logos-input bg-[var(--clinic-card)] text-xs sm:col-span-2"
                          />
                          <input
                            type="text"
                            value={newRx.frequency}
                            onChange={(e) =>
                              setNewRx({ ...newRx, frequency: e.target.value })
                            }
                            placeholder={isAr ? 'التكرار' : 'Freq'}
                            className="logos-input bg-[var(--clinic-card)] text-xs sm:col-span-2"
                          />
                          <input
                            type="text"
                            value={newRx.duration}
                            onChange={(e) =>
                              setNewRx({ ...newRx, duration: e.target.value })
                            }
                            placeholder={isAr ? 'المدة' : 'Duration'}
                            className="logos-input bg-[var(--clinic-card)] text-xs sm:col-span-2"
                          />
                          <button
                            type="button"
                            onClick={addPrescriptionItem}
                            className="logos-btn-primary inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-bold sm:col-span-2"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>{isAr ? 'إضافة' : 'Add'}</span>
                          </button>
                        </div>

                        {/* Rx items list */}
                        <div className="space-y-2">
                          {draftEncounter.prescriptionItems.length === 0 ? (
                            <p className="py-4 text-center text-xs text-[var(--clinic-muted)]">
                              {isAr ? 'لا توجد أدوية مضافة بعد.' : 'No medications added yet.'}
                            </p>
                          ) : (
                            draftEncounter.prescriptionItems.map((item, idx) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2.5"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-[var(--clinic-ink)]">
                                    {idx + 1}. {item.drugName}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-[var(--clinic-secondary)]">
                                    {item.dosage} • {item.frequency} • {item.duration}
                                    {item.instructions ? ` — ${item.instructions}` : ''}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftEncounter({
                                      ...draftEncounter,
                                      prescriptionItems:
                                        draftEncounter.prescriptionItems.filter(
                                          (r) => r.id !== item.id
                                        ),
                                    })
                                  }
                                  className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/10"
                                >
                                  <XCircle className="h-4 w-4" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {activeStep === 'referral' && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-black text-[var(--clinic-ink)]">
                          {isAr ? 'إحالة المريض (Referral)' : 'Patient Referral'}
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                              {isAr ? 'الإحالة إلى (الاختصاص / المستشفى)' : 'Refer To (Specialty / Center)'}
                            </label>
                            <input
                              type="text"
                              value={draftEncounter.referralTo}
                              onChange={(e) =>
                                setDraftEncounter({
                                  ...draftEncounter,
                                  referralTo: e.target.value,
                                })
                              }
                              className="logos-input w-full text-sm"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                              {isAr ? 'درجة الاستعجال' : 'Urgency'}
                            </label>
                            <select
                              value={draftEncounter.referralUrgency}
                              onChange={(e) =>
                                setDraftEncounter({
                                  ...draftEncounter,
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
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                            {isAr ? 'سبب الإحالة والملخص' : 'Reason for Referral & Summary'}
                          </label>
                          <textarea
                            rows={4}
                            value={draftEncounter.referralReason}
                            onChange={(e) =>
                              setDraftEncounter({
                                ...draftEncounter,
                                referralReason: e.target.value,
                              })
                            }
                            className="logos-input w-full text-sm"
                          />
                        </div>
                      </div>
                    )}

                    {/* Save Footer */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--clinic-border)] pt-4">
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {saveFeedback || ''}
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
                  </div>
                )}
              </div>

              {/* Right Column: LOGOS AI Copilot + 3D Robot Chat Island (4 cols on XL) */}
              <aside className="xl:col-span-4">
                <div className="logos-copilot-island sticky top-16 flex h-[calc(100vh-5.5rem)] flex-col overflow-hidden rounded-2xl shadow-lg">
                  {/* Chat Island Header with 3D Robot Stage */}
                  <div className="border-b border-[var(--clinic-border)] p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500/15 text-[var(--clinic-accent)]">
                          <Sparkles className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-xs font-black text-[var(--clinic-ink)]">
                            LOGOS AI Copilot
                          </div>
                          <div className="text-[10px] font-semibold text-emerald-500">
                            ● {isAr ? 'جاهز • سياق المريض نشط' : 'Ready • Patient Context Synced'}
                          </div>
                        </div>
                      </div>
                      <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-600 dark:text-cyan-300">
                        3D Robot
                      </span>
                    </div>

                    {/* Robot Mascot Island Stage (Upgraded to Live Three.js 3D Robot in Phase 5) */}
                    <div className="mt-3 flex h-28 flex-col items-center justify-center rounded-xl border border-teal-500/20 bg-gradient-to-b from-teal-500/10 to-transparent">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-cyan-600 text-white shadow-lg shadow-teal-500/25">
                        <Bot className="h-8 w-8" />
                      </div>
                      <span className="mt-2 text-[10px] font-bold text-[var(--clinic-secondary)]">
                        {activePatient
                          ? `${isAr ? 'المريض النشط:' : 'Active:'} ${activePatient.patientCode}`
                          : isAr
                          ? 'بانتظار اختيار مريض'
                          : 'Awaiting active patient'}
                      </span>
                    </div>
                  </div>

                  {/* Copilot Messages */}
                  <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
                    {copilotMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                          m.role === 'assistant'
                            ? 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-ink)]'
                            : 'ms-6 bg-[var(--clinic-accent)] text-white'
                        }`}
                      >
                        {m.text}
                      </div>
                    ))}
                  </div>

                  {/* Copilot Input */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!copilotPrompt.trim()) return;
                      const userText = copilotPrompt.trim();
                      setCopilotPrompt('');
                      setCopilotMessages((prev) => [
                        ...prev,
                        { id: `u-${Date.now()}`, role: 'user', text: userText },
                        {
                          id: `a-${Date.now() + 1}`,
                          role: 'assistant',
                          text: isAr
                            ? `تم ربط سؤالك بسجل المريض (${activePatient?.patientCode || 'عام'}). سيتم تفعيل التوليد الطبي الموثق وبوابة أمان الوصفات في المرحلة 5.`
                            : `Context linked to ${activePatient?.patientCode || 'current visit'}. Full RAG clinical reasoning & Safety Gate activate in Phase 5.`,
                        },
                      ]);
                    }}
                    className="border-t border-[var(--clinic-border)] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={copilotPrompt}
                        onChange={(e) => setCopilotPrompt(e.target.value)}
                        placeholder={
                          isAr
                            ? 'اسأل المساعد السريري...'
                            : 'Ask LOGOS AI Copilot...'
                        }
                        className="logos-input flex-1 text-xs"
                      />
                      <button
                        type="submit"
                        className="logos-btn-primary rounded-xl p-2.5"
                        aria-label="Send prompt"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </form>
                </div>
              </aside>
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
                      color: 'text-sky-600 dark:text-sky-300 bg-sky-500/15',
                    },
                    {
                      key: 'in_consultation',
                      labelAr: 'داخل المعاينة',
                      labelEn: 'In Consultation',
                      count: kpiCounts.inConsultation,
                      icon: Stethoscope,
                      color: 'text-teal-600 dark:text-teal-300 bg-teal-500/15',
                    },
                    {
                      key: 'delayed',
                      labelAr: 'متأخر',
                      labelEn: 'Delayed',
                      count: kpiCounts.delayed,
                      icon: Clock,
                      color: 'text-amber-600 dark:text-amber-300 bg-amber-500/15',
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
                                  {apt.scheduledTime}
                                  {apt.delayMinutes > 0 && (
                                    <span className="font-bold text-amber-500">
                                      → {apt.estimatedTime} (+{apt.delayMinutes}m)
                                    </span>
                                  )}
                                </span>
                                <span dir="ltr" className="inline-flex items-center gap-1">
                                  <Phone className="h-3 w-3" />
                                  {apt.patientPhone}
                                </span>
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
                                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-bold text-sky-600 dark:text-sky-300"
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
                                  className="inline-flex items-center gap-1 rounded-lg border border-teal-500/30 bg-teal-500/10 px-2.5 py-1.5 text-[11px] font-bold text-teal-600 dark:text-teal-300"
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
                              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-300"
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

                    <div className="grid grid-cols-2 gap-2">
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
                      <input
                        type="time"
                        value={quickForm.scheduledTime}
                        onChange={(e) =>
                          setQuickForm({ ...quickForm, scheduledTime: e.target.value })
                        }
                        className="logos-input w-full text-xs"
                      />
                    </div>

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

      {/* Postpone Appointment Modal */}
      {postponeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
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
              <p className="text-xs font-bold text-rose-500">{roleError}</p>
            )}

            <button
              type="submit"
              className="logos-btn-primary w-full rounded-xl py-2.5 text-xs font-bold"
            >
              {isAr ? 'تأكيد وتفعيل الصلاحيات' : 'Authenticate & Switch'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default DoctorReceptionWorkspace;
