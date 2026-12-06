'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Pill,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';

type PlatformRole = 'doctor' | 'secretary' | 'admin';

interface LanSession {
  userId: string;
  clinicId: string;
  displayName: string;
  role: PlatformRole;
}

interface PatientRecord {
  id: string;
  fullName: string;
  phone: string;
  age?: number;
  gender?: 'male' | 'female';
  allergies?: string[];
  whatsappConsent?: boolean;
}

interface AppointmentRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  patientPhone?: string;
  queueNumber?: number;
  scheduledTime?: string;
  appointmentDate?: string;
  visitKind?: 'consultation' | 'follow_up' | 'lab_radiology_only' | 'procedure';
  feeIqd?: number;
  status: string;
  notes?: string;
}

interface PrescriptionDraft {
  drugName: string;
  dosage: string;
  frequency: string;
  duration: string;
  route: string;
}

interface EncounterDraft {
  appointmentId: string;
  patientId?: string;
  chiefComplaint?: string;
  hx?: string;
  examination?: string;
  diagnosis?: string;
  notes?: string;
  prescriptions?: PrescriptionDraft[];
}

interface SyncSnapshot {
  version: number;
  clinicId: string;
  clinicNameAr?: string;
  clinicNameEn?: string;
  specialty?: string;
  patients?: PatientRecord[];
  appointments?: AppointmentRecord[];
  encounters?: Record<string, EncounterDraft>;
}

interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  warnings?: string[];
  providerUsed?: string;
  robotState?: 'ready' | 'caution' | 'critical' | 'success';
}

const STATUS_LABELS: Record<string, { ar: string; badge: string }> = {
  waiting: {
    ar: 'في الانتظار',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  in_consultation: {
    ar: 'داخل الفحص',
    badge: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
  },
  completed: {
    ar: 'مكتمل',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  postponed: {
    ar: 'مؤجل',
    badge: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
  cancelled: {
    ar: 'ملغي',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
};

export function DoctorReceptionWorkspace() {
  const [session, setSession] = useState<LanSession | null>(null);
  const [snapshot, setSnapshot] = useState<SyncSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncConnected, setSyncConnected] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'consultation' | 'booking'>('consultation');

  // Booking form state
  const [bookingName, setBookingName] = useState('');
  const [bookingPhone, setBookingPhone] = useState('');
  const [bookingAge, setBookingAge] = useState('');
  const [bookingGender, setBookingGender] = useState<'male' | 'female'>('male');
  const [bookingAllergies, setBookingAllergies] = useState('');
  const [bookingTime, setBookingTime] = useState('17:00');
  const [bookingFee, setBookingFee] = useState('25000');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  // Consultation form state
  const [hx, setHx] = useState('');
  const [examination, setExamination] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [rxList, setRxList] = useState<PrescriptionDraft[]>([]);
  const [rxDrug, setRxDrug] = useState('');
  const [rxDosage, setRxDosage] = useState('');
  const [rxFreq, setRxFreq] = useState('BID');
  const [rxDuration, setRxDuration] = useState('5 days');
  const [savingEncounter, setSavingEncounter] = useState(false);

  // Copilot state
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotMessages, setCopilotMessages] = useState<CopilotMessage[]>([]);

  const showNotice = useCallback((msg: string) => {
    setSuccessBanner(msg);
    setTimeout(() => setSuccessBanner(null), 3500);
  }, []);

  const fetchInitialSync = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/local-sync', { cache: 'no-store' });
      const json = (await res.json()) as {
        ok?: boolean;
        session?: LanSession;
        snapshot?: SyncSnapshot;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.snapshot) {
        throw new Error(json.error || 'تعذر الاتصال بخادم العيادة المحلي.');
      }
      setSession(json.session || null);
      setSnapshot(json.snapshot);
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'خطأ في المزامنة.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchInitialSync();

    const eventSource = new EventSource('/api/local-sync/stream');
    eventSource.onopen = () => setSyncConnected(true);
    eventSource.addEventListener('snapshot', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent<string>).data) as SyncSnapshot;
        setSnapshot(parsed);
        setSyncConnected(true);
      } catch {
        // Ignore malformed event frame
      }
    });
    eventSource.onerror = () => {
      setSyncConnected(false);
    };

    return () => {
      eventSource.close();
    };
  }, [fetchInitialSync]);

  const patientsMap = useMemo(() => {
    const map = new Map<string, PatientRecord>();
    for (const p of snapshot?.patients || []) {
      map.set(p.id, p);
    }
    return map;
  }, [snapshot?.patients]);

  const appointments = useMemo(() => {
    const list = snapshot?.appointments || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((a) => {
      const pat = a.patientId ? patientsMap.get(a.patientId) : undefined;
      const name = (a.patientName || pat?.fullName || '').toLowerCase();
      const phone = (a.patientPhone || pat?.phone || '').toLowerCase();
      return name.includes(q) || phone.includes(q);
    });
  }, [snapshot?.appointments, patientsMap, searchQuery]);

  const selectedAppointment = useMemo(() => {
    if (!appointments.length) return null;
    return (
      appointments.find((a) => a.id === selectedAppointmentId) ||
      appointments.find((a) => a.status === 'in_consultation') ||
      appointments[0]
    );
  }, [appointments, selectedAppointmentId]);

  const selectedPatient = useMemo(() => {
    if (!selectedAppointment?.patientId) return null;
    return patientsMap.get(selectedAppointment.patientId) || null;
  }, [selectedAppointment, patientsMap]);

  // Hydrate encounter draft whenever selected appointment changes
  useEffect(() => {
    if (!selectedAppointment) return;
    setSelectedAppointmentId(selectedAppointment.id);
    const saved = snapshot?.encounters?.[selectedAppointment.id];
    setHx(saved?.hx || saved?.chiefComplaint || '');
    setExamination(saved?.examination || '');
    setDiagnosis(saved?.diagnosis || '');
    setClinicalNotes(saved?.notes || '');
    setRxList(Array.isArray(saved?.prescriptions) ? saved.prescriptions : []);
  }, [selectedAppointment?.id, snapshot?.encounters]);

  const handleBookPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingName.trim() || !bookingPhone.trim()) {
      setErrorBanner('يرجى إدخال اسم المريض ورقم الهاتف.');
      return;
    }

    setBookingSubmitting(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/local-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'register_and_book',
          expectedVersion: snapshot?.version,
          payload: {
            fullName: bookingName.trim(),
            phone: bookingPhone.trim(),
            age: bookingAge ? Number(bookingAge) : undefined,
            gender: bookingGender,
            allergies: bookingAllergies
              .split(/[,،]/)
              .map((s) => s.trim())
              .filter(Boolean),
            whatsappConsent: true,
            visitKind: 'consultation',
            feeIqd: Number(bookingFee) || 25000,
            scheduledTime: bookingTime,
            appointmentDate: new Date().toISOString().slice(0, 10),
          },
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        snapshot?: SyncSnapshot;
        appointment?: AppointmentRecord;
        error?: string;
      };
      if (json.snapshot) setSnapshot(json.snapshot);
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'تعذر تسجيل الحجز.');
      }
      if (json.appointment?.id) {
        setSelectedAppointmentId(json.appointment.id);
      }
      setBookingName('');
      setBookingPhone('');
      setBookingAge('');
      setBookingAllergies('');
      setActiveTab('consultation');
      showNotice('تم تسجيل المريض وإضافته إلى طابور العيادة.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'فشل الحجز.');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleUpdateStatus = async (appointmentId: string, status: string) => {
    try {
      setErrorBanner(null);
      const res = await fetch('/api/local-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_appointment_status',
          expectedVersion: snapshot?.version,
          payload: { appointmentId, status },
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        snapshot?: SyncSnapshot;
        error?: string;
      };
      if (json.snapshot) setSnapshot(json.snapshot);
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'تعذر تحديث حالة الموعد.');
      }
      showNotice('تم تحديث حالة المراجع في الطابور.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'خطأ في تحديث الحالة.');
    }
  };

  const handleAddMedication = () => {
    if (!rxDrug.trim()) return;
    setRxList((prev) => [
      ...prev,
      {
        drugName: rxDrug.trim(),
        dosage: rxDosage.trim() || '1 tab',
        frequency: rxFreq.trim() || 'BID',
        duration: rxDuration.trim() || '5 days',
        route: 'PO',
      },
    ]);
    setRxDrug('');
    setRxDosage('');
  };

  const handleSaveEncounter = async () => {
    if (!selectedAppointment) return;
    setSavingEncounter(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/local-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_encounter',
          expectedVersion: snapshot?.version,
          payload: {
            appointmentId: selectedAppointment.id,
            patientId: selectedAppointment.patientId,
            chiefComplaint: hx.split('\n')[0] || hx,
            hx,
            examination,
            diagnosis,
            notes: clinicalNotes,
            prescriptions: rxList,
          },
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        snapshot?: SyncSnapshot;
        error?: string;
      };
      if (json.snapshot) setSnapshot(json.snapshot);
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'تعذر حفظ السجل السريري.');
      }
      showNotice('تم حفظ الاستشارة والوصفة الطبية بنجاح.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'تعذر الحفظ.');
    } finally {
      setSavingEncounter(false);
    }
  };

  const handleAskCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = copilotInput.trim();
    if (!prompt || copilotLoading) return;

    const userMsg: CopilotMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    setCopilotMessages((prev) => [...prev, userMsg]);
    setCopilotInput('');
    setCopilotLoading(true);

    try {
      const res = await fetch('/api/ai-copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          language: 'ar',
          specialtyId: snapshot?.specialty || 'internal_medicine',
          activeSection: 'diagnosis',
          clinicalSnapshot: {
            age: selectedPatient?.age,
            gender: selectedPatient?.gender,
            allergies: selectedPatient?.allergies || [],
            hx,
            examination,
            diagnosis,
          },
          currentPrescriptions: rxList.map((r) => ({
            drugName: r.drugName,
            genericName: r.drugName,
            dose: r.dosage,
            route: r.route,
            frequency: r.frequency,
            duration: r.duration,
          })),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
          reply: string;
          clinicalWarnings?: string[];
          providerUsed?: string;
          robotState?: 'ready' | 'caution' | 'critical' | 'success';
        };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error || 'تعذر الاتصال بالمساعد الطبي.');
      }
      setCopilotMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: json.data!.reply,
          warnings: json.data!.clinicalWarnings,
          providerUsed: json.data!.providerUsed,
          robotState: json.data!.robotState,
        },
      ]);
    } catch (err) {
      setCopilotMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'حدث خطأ غير متوقع.',
          robotState: 'caution',
        },
      ]);
    } finally {
      setCopilotLoading(false);
    }
  };

  const waitingCount = appointments.filter((a) => a.status === 'waiting').length;
  const completedCount = appointments.filter((a) => a.status === 'completed').length;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 p-4 lg:p-6">
      {/* Top Status Bar */}
      <header className="logos-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <img
            src="/icon.svg"
            alt="LOGOS Clinic Logo"
            className="h-11 w-11 rounded-xl border border-teal-500/30 shadow-sm"
          />
          <div>
            <h1 className="text-base font-extrabold text-ink">
              {snapshot?.clinicNameAr || 'LOGOS Clinic — مساحة الطبيب والاستقبال'}
            </h1>
            <p className="text-xs text-ink-muted">
              {session?.displayName || 'العيادة الرئيسية'} •{' '}
              {syncConnected ? 'المزامنة المباشرة متصلة' : 'جاري الاتصال بالمزامنة...'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="logos-badge-soft inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold">
            <Users className="h-3.5 w-3.5" />
            في الانتظار: {waitingCount}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            مكتمل: {completedCount}
          </span>
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'booking' ? 'consultation' : 'booking')}
            className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <UserPlus className="h-4 w-4" />
            {activeTab === 'booking' ? 'العودة للاستشارة' : 'حجز مريض جديد'}
          </button>
          <button
            type="button"
            onClick={() => void fetchInitialSync()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-clinic-subtle"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            تحديث
          </button>
        </div>
      </header>

      {errorBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {successBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {/* Main 3-Column Clinical Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Column 1: Reception Queue */}
        <aside className="logos-card flex flex-col gap-3 p-4 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Calendar className="h-4 w-4 text-brand" />
              طابور اليوم ({appointments.length})
            </h2>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-ink-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم أو الهاتف..."
              className="logos-input w-full pr-9 text-xs"
            />
          </div>

          <div className="flex max-h-[560px] flex-col gap-2 overflow-y-auto">
            {appointments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-ink-muted">
                لا توجد مواعيد مسجلة حالياً. اضغط على «حجز مريض جديد» لإضافة أول مراجع.
              </div>
            ) : (
              appointments.map((appt, idx) => {
                const pat = appt.patientId ? patientsMap.get(appt.patientId) : undefined;
                const isSelected = selectedAppointment?.id === appt.id;
                const statusMeta = STATUS_LABELS[appt.status] || {
                  ar: appt.status,
                  badge: 'bg-slate-500/15 text-slate-600',
                };

                return (
                  <button
                    key={appt.id}
                    type="button"
                    onClick={() => {
                      setSelectedAppointmentId(appt.id);
                      setActiveTab('consultation');
                    }}
                    className={`flex flex-col gap-1.5 rounded-xl border p-3 text-right transition ${
                      isSelected
                        ? 'border-brand bg-clinic-accentSoft'
                        : 'border-border bg-surface hover:bg-clinic-subtle'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-ink">
                        #{appt.queueNumber ?? idx + 1} — {appt.patientName || pat?.fullName || 'مراجع'}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusMeta.badge}`}>
                        {statusMeta.ar}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <span>{appt.patientPhone || pat?.phone || '—'}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {appt.scheduledTime || '17:00'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Column 2: Active Consultation OR New Patient Booking */}
        <section className="logos-card flex flex-col gap-4 p-4 lg:col-span-6">
          {activeTab === 'booking' ? (
            <form onSubmit={handleBookPatient} className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
                <UserPlus className="h-4 w-4 text-brand" />
                تسجيل مريض جديد وحجز موعد
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-muted">الاسم الكامل</label>
                  <input
                    required
                    value={bookingName}
                    onChange={(e) => setBookingName(e.target.value)}
                    placeholder="مثال: أحمد كريم عبد الله"
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-muted">رقم الهاتف (واتساب)</label>
                  <input
                    required
                    value={bookingPhone}
                    onChange={(e) => setBookingPhone(e.target.value)}
                    placeholder="07701234567"
                    className="logos-input w-full text-xs"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-muted">العمر</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={bookingAge}
                    onChange={(e) => setBookingAge(e.target.value)}
                    placeholder="35"
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-muted">الجنس</label>
                  <select
                    value={bookingGender}
                    onChange={(e) => setBookingGender(e.target.value as 'male' | 'female')}
                    className="logos-input w-full text-xs"
                  >
                    <option value="male">ذكر</option>
                    <option value="female">أنثى</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-muted">وقت الموعد</label>
                  <input
                    type="time"
                    value={bookingTime}
                    onChange={(e) => setBookingTime(e.target.value)}
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-muted">أجر الكشفية (IQD)</label>
                  <input
                    type="number"
                    value={bookingFee}
                    onChange={(e) => setBookingFee(e.target.value)}
                    className="logos-input w-full text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-ink-muted">
                  الحساسية الدوائية (مفصولة بفاصلة)
                </label>
                <input
                  value={bookingAllergies}
                  onChange={(e) => setBookingAllergies(e.target.value)}
                  placeholder="مثال: Penicillin, NSAIDs"
                  className="logos-input w-full text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('consultation')}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-bold text-ink"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={bookingSubmitting}
                  className="logos-btn-primary rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50"
                >
                  {bookingSubmitting ? 'جاري التسجيل...' : 'تأكيد الحجز وإضافة للطابور'}
                </button>
              </div>
            </form>
          ) : !selectedAppointment ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-12 text-center">
              <img
                src="/icon.svg"
                alt="LOGOS Clinic Logo"
                className="h-16 w-16 rounded-2xl border border-teal-500/30 shadow-md"
              />
              <p className="text-sm font-bold text-ink">اختر مريضاً من الطابور لبدء الاستشارة</p>
              <button
                type="button"
                onClick={() => setActiveTab('booking')}
                className="logos-btn-primary rounded-xl px-4 py-2 text-xs font-bold"
              >
                حجز مريض جديد
              </button>
            </div>
          ) : (
            <>
              {/* Patient Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-sm font-extrabold text-ink">
                    {selectedAppointment.patientName || selectedPatient?.fullName || 'مراجع'}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {selectedPatient?.age ? `العمر: ${selectedPatient.age} سنة` : 'العمر غير مسجل'}
                    {selectedPatient?.allergies?.length
                      ? ` • حساسية: ${selectedPatient.allergies.join('، ')}`
                      : ' • لا توجد حساسية مسجلة'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleUpdateStatus(selectedAppointment.id, 'in_consultation')}
                    className="rounded-lg bg-teal-500/15 px-2.5 py-1.5 text-[11px] font-bold text-teal-700 dark:text-teal-300"
                  >
                    بدء الفحص
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUpdateStatus(selectedAppointment.id, 'completed')}
                    className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                  >
                    إنهاء الزيارة
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUpdateStatus(selectedAppointment.id, 'postponed')}
                    className="rounded-lg bg-slate-500/15 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300"
                  >
                    تأجيل
                  </button>
                </div>
              </div>

              {/* Clinical Documentation Fields */}
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-ink">
                    <FileText className="h-3.5 w-3.5 text-brand" />
                    الشكوى والتاريخ المرضي (Hx)
                  </label>
                  <textarea
                    rows={3}
                    value={hx}
                    onChange={(e) => setHx(e.target.value)}
                    placeholder="اكتب الأعراض والمدة والتاريخ المرضي..."
                    className="logos-input w-full text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-ink">
                    <Activity className="h-3.5 w-3.5 text-brand" />
                    الفحص السريري (Examination)
                  </label>
                  <textarea
                    rows={2}
                    value={examination}
                    onChange={(e) => setExamination(e.target.value)}
                    placeholder="العلامات الحيوية وموجودات الفحص السريري..."
                    className="logos-input w-full text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">التشخيص (Diagnosis)</label>
                  <input
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="التشخيص الأولي أو النهائي (ICD-10)..."
                    className="logos-input w-full text-xs"
                  />
                </div>

                {/* Prescription Builder */}
                <div className="rounded-xl border border-border bg-clinic-subtle p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink">
                    <Pill className="h-3.5 w-3.5 text-brand" />
                    الوصفة الطبية (Rx)
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      value={rxDrug}
                      onChange={(e) => setRxDrug(e.target.value)}
                      placeholder="اسم الدواء"
                      className="logos-input text-xs sm:col-span-2"
                    />
                    <input
                      value={rxDosage}
                      onChange={(e) => setRxDosage(e.target.value)}
                      placeholder="الجرعة (500mg)"
                      className="logos-input text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddMedication}
                      className="logos-btn-primary rounded-xl px-3 py-2 text-xs font-bold"
                    >
                      + إضافة
                    </button>
                  </div>

                  {rxList.length > 0 && (
                    <ul className="mt-2.5 space-y-1.5">
                      {rxList.map((med, i) => (
                        <li
                          key={`${med.drugName}-${i}`}
                          className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-1.5 text-xs"
                        >
                          <span className="font-semibold text-ink">
                            {med.drugName} — {med.dosage} ({med.frequency} × {med.duration})
                          </span>
                          <button
                            type="button"
                            onClick={() => setRxList((prev) => prev.filter((_, idx) => idx !== i))}
                            className="text-[11px] font-bold text-rose-600 hover:underline"
                          >
                            حذف
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">ملاحظات وتعليمات المتابعة</label>
                  <input
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    placeholder="تعليمات للمريض أو موعد المراجعة القادمة..."
                    className="logos-input w-full text-xs"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingEncounter}
                    onClick={() => void handleSaveEncounter()}
                    className="logos-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {savingEncounter ? 'جاري الحفظ...' : 'حفظ السجل السريري'}
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Column 3: AI Clinical Copilot */}
        <aside className="logos-copilot-island flex flex-col gap-3 rounded-2xl p-4 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600/15 text-brand">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-extrabold text-ink">مساعد LOGOS السريري</h2>
                <p className="text-[10px] text-ink-muted">فحص الأمان الدوائي والتشخيص التفريقي</p>
              </div>
            </div>
            <Sparkles className="h-4 w-4 text-brand" />
          </div>

          <div className="flex max-h-[460px] flex-1 flex-col gap-2.5 overflow-y-auto">
            {copilotMessages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-ink-muted">
                اسأل المساعد السريري عن التشخيص التفريقي، الفحوصات المقترحة، أو تداخلات الوصفة الحالية.
              </div>
            ) : (
              copilotMessages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-3 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-brand text-white'
                      : 'border border-border bg-surface text-ink'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.warnings && m.warnings.length > 0 && (
                    <div className="mt-2 rounded-lg bg-amber-500/15 p-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                      {m.warnings.join(' • ')}
                    </div>
                  )}
                  {m.providerUsed && (
                    <p className="mt-1.5 text-[10px] text-ink-muted">{m.providerUsed}</p>
                  )}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAskCopilot} className="flex gap-2 pt-1">
            <input
              value={copilotInput}
              onChange={(e) => setCopilotInput(e.target.value)}
              placeholder="اسأل المساعد الطبي..."
              className="logos-input flex-1 text-xs"
            />
            <button
              type="submit"
              disabled={copilotLoading || !copilotInput.trim()}
              className="logos-btn-primary inline-flex items-center justify-center rounded-xl px-3 py-2 disabled:opacity-50"
              aria-label="إرسال"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}

export default DoctorReceptionWorkspace;
