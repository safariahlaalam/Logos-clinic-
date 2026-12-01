'use client';

import React, { useState, useEffect } from 'react';
import {
  Menu,
  Stethoscope,
  Users,
  BarChart3,
  Sparkles,
  CalendarClock,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  ClinicExpenseRecord,
  QueueStatus,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';
import { ClinicOnboardingModal } from '@/components/onboarding/ClinicOnboardingModal';
import { ClinicBookingDesk } from '@/components/ClinicBookingDesk';
import { DoctorWorkspace } from '@/components/workspace/DoctorWorkspace';
import {
  GeminiSlideOutDrawer,
  DrawerTabId,
} from '@/components/workspace/GeminiSlideOutDrawer';
import { ClinicFinanceAnalyticsModal } from '@/components/finance/ClinicFinanceAnalyticsModal';
import { AnatomicalWatermark } from '@/components/specialty/AnatomicalWatermark';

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

  // Left Gemini-style Drawer & Finance Modal
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTabId>('settings');
  const [financeOpen, setFinanceOpen] = useState(false);

  // Load persisted data on mount
  useEffect(() => {
    try {
      const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (rawSettings) {
        const parsed: ClinicSettings = JSON.parse(rawSettings);
        setClinicSettings(parsed);
        if (!parsed.doctorName?.trim()) {
          setShowOnboarding(true);
        }
      } else {
        setShowOnboarding(true);
      }

      const rawPatients = localStorage.getItem(STORAGE_KEYS.PATIENTS);
      if (rawPatients) setPatients(JSON.parse(rawPatients));

      const rawVisits = localStorage.getItem(STORAGE_KEYS.VISITS);
      if (rawVisits) setVisits(JSON.parse(rawVisits));

      const rawExpenses = localStorage.getItem(STORAGE_KEYS.EXPENSES);
      if (rawExpenses) setExpenses(JSON.parse(rawExpenses));
    } catch {
      setShowOnboarding(true);
    }
    setHydrated(true);
  }, []);

  // Persist helpers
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
  };

  const saveVisits = (next: ClinicalVisit[]) => {
    setVisits(next);
    try {
      localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(next));
    } catch {
      // ignore
    }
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
    if (!exists) {
      savePatients([patient, ...patients]);
    }
    saveVisits([...visits, visit]);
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
    saveVisits(visits.map((v) => (v.id === updatedVisit.id ? updatedVisit : v)));
    if (updatedPatientPatch) {
      savePatients(
        patients.map((p) =>
          p.id === updatedVisit.patientId ? { ...p, ...updatedPatientPatch } : p
        )
      );
    }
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
    savePatients([...newPatients, ...patients]);
    saveVisits([...newVisits, ...visits]);
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-teal-600 text-lg font-black text-white">
            L
          </div>
          <p className="mt-3 text-xs font-bold text-slate-600">
            جاري تهيئة نظام Logos Clinic...
          </p>
        </div>
      </div>
    );
  }

  const specConfig =
    SPECIALTIES_CONFIG[clinicSettings.specialtyId] || SPECIALTIES_CONFIG.general_surgery;
  const activeVisit = visits.find((v) => v.id === activeVisitId) || null;
  const activePatient = activeVisit
    ? patients.find((p) => p.id === activeVisit.patientId)
    : undefined;

  return (
    <div dir="rtl" className="relative min-h-screen bg-slate-50/95 pb-12">
      {/* العلامة المائية المخصصة لاختصاص الطبيب في الخلفية */}
      <AnatomicalWatermark
        specialtyId={clinicSettings.specialtyId}
        opacity={0.055}
        className="fixed inset-0 z-0"
      />

      {/* ====================================================================
          TOP NAVIGATION BAR (يمين: اسم العيادة والطبيب | يسار: أيقونة القائمة)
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
                <h1 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  {clinicSettings.clinicName}
                </h1>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                  style={{ backgroundColor: specConfig.accentColor }}
                >
                  {specConfig.nameAr}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-500">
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
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarClock className="h-4 w-4 text-teal-600 transition-transform group-hover:scale-110" />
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
                    // فتح معاينة سريعة لغرفة الطبيب
                    const todayStr = new Date().toISOString().slice(0, 10);
                    const demoVisit: ClinicalVisit = {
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
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                    };
                    saveVisits([...visits, demoVisit]);
                    setActiveVisitId(demoVisit.id);
                    setActiveView('doctor');
                  }
                }
              }}
              className={`group inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                activeView === 'doctor'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Stethoscope className="h-4 w-4 transition-transform group-hover:scale-110" />
              <span>غرفة الطبيب</span>
            </button>

            <button
              type="button"
              onClick={() => setFinanceOpen(true)}
              className="group inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 transition-all hover:bg-white hover:text-teal-800"
              title="التحليلات المالية للعيادة"
            >
              <BarChart3 className="h-4 w-4 text-emerald-600 transition-transform group-hover:scale-110" />
              <span className="hidden md:inline">التحليلات المالية</span>
            </button>
          </div>

          {/* Left Side: Gemini-Style Slide-Out Menu Button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDrawerTab('patients_archive');
                setDrawerOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              title="مراجعة سجل المراجعين"
            >
              <Users className="h-4 w-4 text-teal-600" />
              <span>السجل ({patients.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerTab('settings');
                setDrawerOpen(true);
              }}
              className="group inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition-all hover:scale-105 hover:bg-slate-800"
              title="القائمة الجانبية (الإعدادات، الحساب، استيراد السجلات، وسجل المراجعين)"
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

        {activeView === 'doctor' && activeVisit && (
          <DoctorWorkspace
            clinicSettings={clinicSettings}
            visit={activeVisit}
            patient={activePatient}
            onSaveVisit={handleSaveDoctorVisit}
            onBackToQueue={() => setActiveView('reception')}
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

      {/* Left-Side Gemini-Style Slide-Out Drawer */}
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
      />

      {/* Python-Powered Clinic Finance Analytics Modal */}
      <ClinicFinanceAnalyticsModal
        isOpen={financeOpen}
        onClose={() => setFinanceOpen(false)}
        clinicSettings={clinicSettings}
        visits={visits}
        expenses={expenses}
        onAddExpense={(exp) => saveExpenses([exp, ...expenses])}
        onRemoveExpense={(id) => saveExpenses(expenses.filter((e) => e.id !== id))}
      />
    </div>
  );
}
