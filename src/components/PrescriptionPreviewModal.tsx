'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Menu,
  Stethoscope,
  Users,
  BarChart3,
  CalendarClock,
  Download,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  ClinicExpenseRecord,
  QueueStatus,
  PrintDocumentMode,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';
import { ClinicOnboardingModal } from '@/components/onboarding/ClinicOnboardingModal';
import { ClinicBookingDesk } from '@/components/ClinicBookingDesk';
import ConsultationWorkspace from '@/components/workspace/ConsultationWorkspace';
import {
  GeminiSlideOutDrawer,
  DrawerTabId,
} from '@/components/workspace/GeminiSlideOutDrawer';
import { ClinicFinanceAnalyticsModal } from '@/components/finance/ClinicFinanceAnalyticsModal';
import { AnatomicalWatermark } from '@/components/specialty/AnatomicalWatermark';
import { PrescriptionPreviewModal } from '@/components/PrescriptionPreviewModal';
import {
  syncClinicWorkspaceStateToDb,
  recordAuditLog,
  createFullClinicBackupJson,
} from '@/lib/emr-db';

const STORAGE_KEYS = {
  SETTINGS: 'logos_clinic_settings_v2',
  PATIENTS: 'logos_clinic_patients_v2',
  VISITS: 'logos_clinic_visits_v2',
  EXPENSES: 'logos_clinic_expenses_v2',
};

const DEFAULT_SETTINGS: ClinicSettings = {
  clinicName: 'عيادة لوغوس التخصصية',
  doctorName: '',
  doctorTitle: 'الدكتور',
  specialtyId: 'dentistry',
  phone: '07700000000',
  address: 'بغداد',
  city: 'بغداد',
  currency: 'IQD',
  consultationFee: 25000,
  autoAttach3DToReport: false,
  showHeaderOnPrint: true,
  whatsappBookingEnabled: true,
  workingDays: [0, 1, 2, 3, 4, 6],
  shiftStart: '15:00',
  shiftEnd: '21:00',
  slotDurationMinutes: 15,
  language: 'ar',
  themeMode: 'light',
  reducedMotion: false,
  copilotEnabled: true,
  copilotAutoSuggest: true,
};

export default function LogosClinicAppPage() {
  const [hydrated, setHydrated] = useState(false);
  const [clinicSettings, setClinicSettings] = useState<ClinicSettings>(DEFAULT_SETTINGS);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [visits, setVisits] = useState<ClinicalVisit[]>([]);
  const [expenses, setExpenses] = useState<ClinicExpenseRecord[]>([]);

  const [activeView, setActiveView] = useState<'reception' | 'doctor'>('reception');
  const [activeVisitId, setActiveVisitId] = useState<string | null>(null);

  // Slide-out Drawer, Finance Analytics & Print Modal
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTabId>('settings');
  const [financeOpen, setFinanceOpen] = useState(false);
  const [printPreviewState, setPrintPreviewState] = useState<{
    open: boolean;
    visit: ClinicalVisit | null;
    mode: PrintDocumentMode;
  }>({ open: false, visit: null, mode: 'full_report_with_rx' });

  // Load persisted data on mount
  useEffect(() => {
    try {
      const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (rawSettings) {
        const parsed: ClinicSettings = JSON.parse(rawSettings);
        setClinicSettings({ ...DEFAULT_SETTINGS, ...parsed });
        if (!parsed.doctorName?.trim()) {
          setShowOnboarding(true);
        }
      } else {
        setShowOnboarding(true);
      }

      const rawPatients = localStorage.getItem(STORAGE_KEYS.PATIENTS);
      const loadedPatients: PatientRecord[] = rawPatients ? JSON.parse(rawPatients) : [];
      setPatients(loadedPatients);

      const rawVisits = localStorage.getItem(STORAGE_KEYS.VISITS);
      const loadedVisits: ClinicalVisit[] = rawVisits ? JSON.parse(rawVisits) : [];
      setVisits(loadedVisits);

      const rawExpenses = localStorage.getItem(STORAGE_KEYS.EXPENSES);
      if (rawExpenses) setExpenses(JSON.parse(rawExpenses));

      // Mirror state into IndexedDB v2 store
      if (loadedPatients.length > 0 || loadedVisits.length > 0) {
        syncClinicWorkspaceStateToDb(loadedPatients, loadedVisits);
      }
    } catch {
      setShowOnboarding(true);
    }
    setHydrated(true);
  }, []);

  // Dual Persistence Helpers (localStorage + IndexedDB v2)
  const saveSettings = (next: ClinicSettings) => {
    setClinicSettings(next);
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  };

  const savePatients = (next: PatientRecord[]) => {
    setPatients(next);
    try {
      localStorage.setItem(STORAGE_KEYS.PATIENTS, JSON.stringify(next));
    } catch {
      // ignore
    }
    syncClinicWorkspaceStateToDb(next, visits);
  };

  const saveVisits = (next: ClinicalVisit[]) => {
    setVisits(next);
    try {
      localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(next));
    } catch {
      // ignore
    }
    syncClinicWorkspaceStateToDb(patients, next);
  };

  const saveExpenses = (next: ClinicExpenseRecord[]) => {
    setExpenses(next);
    try {
      localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Register a new booking from Reception Desk
  const handleRegisterVisit = (patient: PatientRecord, visit: ClinicalVisit) => {
    const exists = patients.some((p) => p.id === patient.id);
    const nextPatients = exists ? patients : [patient, ...patients];
    const nextVisits = [...visits, visit];

    setPatients(nextPatients);
    setVisits(nextVisits);
    try {
      localStorage.setItem(STORAGE_KEYS.PATIENTS, JSON.stringify(nextPatients));
      localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(nextVisits));
    } catch {
      // ignore
    }
    syncClinicWorkspaceStateToDb(nextPatients, nextVisits);
  };

  const handleUpdateVisitStatus = (visitId: string, status: QueueStatus) => {
    saveVisits(
      visits.map((v) =>
        v.id === visitId ? { ...v, status, updatedAt: new Date().toISOString() } : v
      )
    );
  };

  const handleDeleteVisit = (visitId: string) => {
    saveVisits(visits.filter((v) => v.id !== visitId));
    if (activeVisitId === visitId) {
      setActiveVisitId(null);
      setActiveView('reception');
    }
  };

  const handleOpenConsultation = (visit: ClinicalVisit) => {
    setActiveVisitId(visit.id);
    setActiveView('doctor');
  };

  const handleSaveDoctorVisit = (
    updatedVisit: ClinicalVisit,
    updatedPatientPatch?: Partial<PatientRecord>
  ) => {
    const nextVisits = visits.some((v) => v.id === updatedVisit.id)
      ? visits.map((v) => (v.id === updatedVisit.id ? updatedVisit : v))
      : [...visits, updatedVisit];

    let nextPatients = patients;
    if (updatedPatientPatch) {
      const patExists = patients.some((p) => p.id === updatedVisit.patientId);
      if (patExists) {
        nextPatients = patients.map((p) =>
          p.id === updatedVisit.patientId ? { ...p, ...updatedPatientPatch } : p
        );
      } else if (updatedPatientPatch.id) {
        nextPatients = [updatedPatientPatch as PatientRecord, ...patients];
      }
    }

    setVisits(nextVisits);
    setPatients(nextPatients);
    try {
      localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(nextVisits));
      localStorage.setItem(STORAGE_KEYS.PATIENTS, JSON.stringify(nextPatients));
    } catch {
      // ignore
    }
    syncClinicWorkspaceStateToDb(nextPatients, nextVisits);
  };

  // Start an instant walk-in visit from Archive Drawer
  const handleStartVisitForArchivedPatient = (pat: PatientRecord) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayCount = visits.filter((v) => v.visitDate === todayStr).length;
    const nowIso = new Date().toISOString();
    const newVisit: ClinicalVisit = {
      id: `vis-${Date.now()}`,
      patientId: pat.id,
      patientName: pat.fullName,
      patientAge: pat.age,
      patientGender: pat.gender,
      patientPhone: pat.phone,
      specialtyId: clinicSettings.specialtyId,
      visitKind: 'consultation',
      queueNumber: todayCount + 1,
      status: 'in_consultation',
      visitDate: todayStr,
      feeCharged: clinicSettings.consultationFee,
      chiefComplaint: '',
      historyOfPresentIllness: '',
      examinationFindings: '',
      diagnosis: '',
      procedures: [],
      diagnostics: [],
      prescriptions: [],
      clinicalAdvice: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    saveVisits([...visits, newVisit]);
    setActiveVisitId(newVisit.id);
    setActiveView('doctor');
  };

  const handleImportPatientsBatch = (
    newPatients: PatientRecord[],
    newVisits: ClinicalVisit[]
  ) => {
    const nextPatients = [...newPatients, ...patients];
    const nextVisits = [...newVisits, ...visits];
    setPatients(nextPatients);
    setVisits(nextVisits);
    try {
      localStorage.setItem(STORAGE_KEYS.PATIENTS, JSON.stringify(nextPatients));
      localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(nextVisits));
    } catch {
      // ignore
    }
    syncClinicWorkspaceStateToDb(nextPatients, nextVisits);
  };

  const handleDownloadJsonBackup = async () => {
    const json = await createFullClinicBackupJson(
      clinicSettings.clinicName,
      patients,
      visits
    );
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logos-clinic-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    recordAuditLog({
      id: `aud-bk-${Date.now()}`,
      action: 'backup_exported',
      actorName: clinicSettings.doctorName || 'Doctor',
      targetLabel: clinicSettings.clinicName,
      details: `Exported ${patients.length} patients and ${visits.length} visits`,
      createdAt: new Date().toISOString(),
    });
  };

  const activeVisit = visits.find((v) => v.id === activeVisitId) || null;

  const resolvedActivePatient: PatientRecord = useMemo(() => {
    if (activeVisit) {
      const found = patients.find((p) => p.id === activeVisit.patientId);
      if (found) return found;
      const nowIso = new Date().toISOString();
      return {
        id: activeVisit.patientId,
        fileNumber: `LG-${activeVisit.queueNumber}`,
        fullName: activeVisit.patientName,
        age: activeVisit.patientAge,
        gender: activeVisit.patientGender,
        phone: activeVisit.patientPhone,
        allergies: [],
        chronicDiseases: [],
        pastSurgeries: [],
        currentMedications: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }

    const nowIso = new Date().toISOString();
    return {
      id: 'pat-quick',
      fileNumber: 'LG-1001',
      fullName: 'مراجع معاينة سريعة',
      age: 32,
      gender: 'male',
      phone: '07700000000',
      allergies: [],
      chronicDiseases: [],
      pastSurgeries: [],
      currentMedications: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }, [activeVisit, patients]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9F8]">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-[#0F766E] text-lg font-black text-white">
            L
          </div>
          <p className="mt-3 text-xs font-bold text-[#667085]">
            جاري تهيئة نظام Logos Clinic...
          </p>
        </div>
      </div>
    );
  }

  const specConfig =
    SPECIALTIES_CONFIG[clinicSettings.specialtyId] || SPECIALTIES_CONFIG.general_surgery;

  return (
    <div dir="rtl" className="relative min-h-screen bg-[#F7F9F8] pb-12">
      {/* العلامة المائية المخصصة لاختصاص الطبيب في الخلفية */}
      <AnatomicalWatermark
        specialtyId={clinicSettings.specialtyId}
        opacity={0.05}
        className="fixed inset-0 z-0"
      />

      {/* ====================================================================
          TOP NAVIGATION BAR
         ==================================================================== */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          {/* Right Side: Clinic & Doctor Identity */}
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-base font-black text-white shadow-xs"
              style={{ backgroundColor: specConfig.accentColor }}
            >
              L
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm font-extrabold text-[#1F2933] sm:text-base">
                  {clinicSettings.clinicName}
                </h1>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                  style={{ backgroundColor: specConfig.accentColor }}
                >
                  {specConfig.nameAr}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#667085]">
                {clinicSettings.doctorTitle} {clinicSettings.doctorName || 'إعداد الطبيب'}
              </p>
            </div>
          </div>

          {/* Center Quick Mode Switcher */}
          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={() => setActiveView('reception')}
              className={`group inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                activeView === 'reception'
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarClock className="h-4 w-4 text-[#0F766E] transition-transform group-hover:scale-110" />
              <span>الاستقبال والحجوزات</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeVisit) {
                  setActiveView('doctor');
                } else {
                  const waiting = visits.find(
                    (v) => v.status === 'waiting' || v.status === 'in_consultation'
                  );
                  if (waiting) {
                    setActiveVisitId(waiting.id);
                    setActiveView('doctor');
                  } else {
                    const todayStr = new Date().toISOString().slice(0, 10);
                    const nowIso = new Date().toISOString();
                    const quickVisit: ClinicalVisit = {
                      id: `vis-quick-${Date.now()}`,
                      patientId: 'pat-quick',
                      patientName: 'مراجع معاينة سريعة',
                      patientAge: 32,
                      patientGender: 'male',
                      patientPhone: '07700000000',
                      specialtyId: clinicSettings.specialtyId,
                      visitKind: 'consultation',
                      queueNumber: visits.length + 1,
                      status: 'in_consultation',
                      visitDate: todayStr,
                      feeCharged: clinicSettings.consultationFee,
                      chiefComplaint: '',
                      historyOfPresentIllness: '',
                      examinationFindings: '',
                      diagnosis: '',
                      procedures: [],
                      diagnostics: [],
                      prescriptions: [],
                      clinicalAdvice: '',
                      createdAt: nowIso,
                      updatedAt: nowIso,
                    };
                    saveVisits([...visits, quickVisit]);
                    setActiveVisitId(quickVisit.id);
                    setActiveView('doctor');
                  }
                }
              }}
              className={`group inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                activeView === 'doctor'
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Stethoscope className="h-4 w-4 transition-transform group-hover:scale-110" />
              <span>غرفة الطبيب</span>
            </button>

            <button
              type="button"
              onClick={() => setFinanceOpen(true)}
              className="group inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 transition-all hover:bg-white hover:text-[#0F766E]"
              title="التحليلات المالية للعيادة"
            >
              <BarChart3 className="h-4 w-4 text-[#067647] transition-transform group-hover:scale-110" />
              <span className="hidden md:inline">التحليلات المالية</span>
            </button>
          </div>

          {/* Left Side: Backup, Archive & Slide-Out Menu Button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadJsonBackup}
              className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#667085] transition hover:border-[#0F766E] hover:text-[#0F766E] lg:inline-flex"
              title="تصدير نسخة احتياطية كاملة (JSON)"
            >
              <Download className="h-3.5 w-3.5" />
              <span>نسخة احتياطية</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerTab('patients_archive');
                setDrawerOpen(true);
              }}
              className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 sm:inline-flex"
              title="مراجعة سجل المراجعين"
            >
              <Users className="h-4 w-4 text-[#0F766E]" />
              <span>السجل ({patients.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerTab('settings');
                setDrawerOpen(true);
              }}
              className="group inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#1F2933] px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition-all hover:bg-slate-800"
              title="القائمة الجانبية"
            >
              <Menu className="h-4 w-4 transition-transform group-hover:scale-110" />
              <span className="hidden sm:inline">القائمة</span>
            </button>
          </div>
        </div>
      </header>

      {/* ====================================================================
          MAIN WORKSPACE CONTAINER
         ==================================================================== */}
      <main className="relative z-10 mx-auto max-w-7xl px-4 pt-5">
        {activeView === 'reception' && (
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

        {activeView === 'doctor' && (
          <ConsultationWorkspace
            clinicSettings={clinicSettings}
            onUpdateSettings={saveSettings}
            patients={patients}
            visits={visits}
            activePatient={resolvedActivePatient}
            activeVisit={activeVisit}
            onBackToQueue={() => setActiveView('reception')}
            onUpdatePatient={(updatedPat) => {
              const exists = patients.some((p) => p.id === updatedPat.id);
              const nextPats = exists
                ? patients.map((p) => (p.id === updatedPat.id ? updatedPat : p))
                : [updatedPat, ...patients];
              savePatients(nextPats);
            }}
            onSelectPatient={(pat) => {
              handleStartVisitForArchivedPatient(pat);
            }}
            onImportPatientsBatch={handleImportPatientsBatch}
            onSaveVisit={handleSaveDoctorVisit}
            onPrintDocument={(visitToPrint, mode) => {
              setPrintPreviewState({
                open: true,
                visit: visitToPrint,
                mode,
              });
            }}
            onRecordAuditLog={(entry) => {
              recordAuditLog(entry);
            }}
            accentHex={specConfig.accentColor || '#0F766E'}
          />
        )}
      </main>

      {/* Initial Clinic Setup Modal */}
      <ClinicOnboardingModal
        isOpen={showOnboarding}
        initialSettings={clinicSettings}
        onComplete={(newSettings) => {
          saveSettings(newSettings);
          setShowOnboarding(false);
        }}
      />

      {/* Slide-Out Clinic Registry & Settings Drawer */}
      <GeminiSlideOutDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialTab={drawerTab}
        clinicSettings={clinicSettings}
        onUpdateSettings={saveSettings}
        patients={patients}
        visits={visits}
        onImportPatientsBatch={handleImportPatientsBatch}
        onSelectPatientForVisit={handleStartVisitForArchivedPatient}
        language={clinicSettings.language || 'ar'}
      />

      {/* Clinic Finance Analytics Modal */}
      <ClinicFinanceAnalyticsModal
        isOpen={financeOpen}
        onClose={() => setFinanceOpen(false)}
        clinicSettings={clinicSettings}
        visits={visits}
        expenses={expenses}
        onAddExpense={(exp) => saveExpenses([exp, ...expenses])}
        onRemoveExpense={(id) => saveExpenses(expenses.filter((e) => e.id !== id))}
      />

      {/* Medical Prescription & Clinical Report Print Modal (A5 / A4) */}
      {printPreviewState.visit && (
        <PrescriptionPreviewModal
          isOpen={printPreviewState.open}
          onClose={() =>
            setPrintPreviewState((prev) => ({ ...prev, open: false }))
          }
          clinicSettings={clinicSettings}
          visit={printPreviewState.visit}
          initialMode={printPreviewState.mode}
          referralData={printPreviewState.visit.referralLetter}
        />
      )}
    </div>
  );
}
