'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  MessageCircle,
  Plus,
  Stethoscope,
  UserCheck,
  Users,
  CheckCircle2,
  Play,
  Trash2,
} from 'lucide-react';
import {
  DelayInitiator,
  QueueAppointmentItem,
  QueueDelayRecord,
  buildDelayWhatsAppMessage,
  formatIraqiWhatsAppPhone,
  formatSignedMinutesAr,
  getLocalTodayISO,
} from '@/lib/queueDelay';
import { QueueDelayControl } from '@/components/QueueDelayControl';
import { useSafeClinicStorage } from '@/lib/clinicSync';
import { UiLanguage } from '@/types/logos';

const QUEUE_STORAGE_KEY = 'logos_clinic_appointments_v2';

interface ClinicQueueWorkspaceProps {
  clinicName?: string;
  language?: UiLanguage;
  defaultRole?: DelayInitiator;
  onStartConsultation?: (appointment: QueueAppointmentItem) => void;
}

export function ClinicQueueWorkspace({
  clinicName = 'عيادة LOGOS التخصصية',
  language = 'ar',
  defaultRole = 'doctor',
  onStartConsultation,
}: ClinicQueueWorkspaceProps) {
  const isArabic = language === 'ar';
  const [activeRole, setActiveRole] = useState<DelayInitiator>(defaultRole);
  const [appointments, setAppointments] = useSafeClinicStorage<
    QueueAppointmentItem[]
  >(QUEUE_STORAGE_KEY, []);

  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(getLocalTodayISO());
  const [scheduledTime, setScheduledTime] = useState('17:00');
  const [lastShiftBanner, setLastShiftBanner] =
    useState<QueueDelayRecord | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) {
      return;
    }
    const channel = new BroadcastChannel('logos_clinic_queue_sync');
    channel.onmessage = (event) => {
      if (
        event.data?.type === 'QUEUE_DELAYED' &&
        Array.isArray(event.data.updatedAppointments)
      ) {
        setAppointments(event.data.updatedAppointments);
        if (event.data.record) {
          setLastShiftBanner(event.data.record);
        }
      }
    };
    return () => channel.close();
  }, [setAppointments]);

  const handleAddAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    const nextNumber =
      appointments.reduce(
        (max, item) => Math.max(max, Number(item.queueNumber) || 0),
        0
      ) + 1;

    const newItem: QueueAppointmentItem = {
      id: `APT-${Date.now()}`,
      queueNumber: nextNumber,
      patientName: patientName.trim(),
      phone: phone.trim(),
      appointmentDate: appointmentDate || getLocalTodayISO(),
      scheduledTime: scheduledTime || '17:00',
      estimatedTime: scheduledTime || '17:00',
      status: 'waiting',
      delayMinutes: 0,
    };

    setAppointments((prev) => [...prev, newItem]);
    setPatientName('');
    setPhone('');
  };

  const updateStatus = (id: string, nextStatus: string) => {
    setAppointments((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: nextStatus } : item
      )
    );
  };

  const handleEnterRoomAndConsult = (apt: QueueAppointmentItem) => {
    updateStatus(apt.id, 'in_consultation');
    onStartConsultation?.(apt);
  };

  const removeAppointment = (id: string) => {
    setAppointments((prev) => prev.filter((item) => item.id !== id));
  };

  const waitingCount = useMemo(
    () =>
      appointments.filter((a) =>
        ['waiting', 'checked_in', 'confirmed', 'pending', 'scheduled'].includes(
          (a.status || 'waiting').toLowerCase()
        )
      ).length,
    [appointments]
  );

  return (
    <div dir={isArabic ? 'rtl' : 'ltr'} className="space-y-4">
      {/* شريط التحكم العلوي */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-clinic-border bg-clinic-subtle p-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveRole('doctor')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-extrabold transition ${
                activeRole === 'doctor'
                  ? 'logos-btn-primary shadow-xs'
                  : 'text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              <Stethoscope className="h-3.5 w-3.5" />
              <span>{isArabic ? 'وضع الطبيب' : 'Doctor View'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveRole('secretary')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-extrabold transition ${
                activeRole === 'secretary'
                  ? 'logos-btn-primary shadow-xs'
                  : 'text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>{isArabic ? 'وضع السكرتير' : 'Secretary View'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-bold text-clinic-secondary">
            <Users className="logos-accent-text h-4 w-4" />
            <span>
              {isArabic
                ? `المراجعون المنتظرون: ${waitingCount}`
                : `Waiting Patients: ${waitingCount}`}
            </span>
          </div>
        </div>

        <QueueDelayControl
          appointments={appointments}
          initiatedBy={activeRole}
          clinicName={clinicName}
          language={language}
          onApplyAppointments={(updated, record) => {
            setAppointments(updated);
            setLastShiftBanner(record);
          }}
        />
      </div>

      {lastShiftBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs">
          <div className="font-bold text-clinic-ink">
            {lastShiftBanner.totalMinutes >= 0
              ? `تم تأجيل المواعيد بمقدار (${lastShiftBanner.humanLabelAr})`
              : `تم تقديم المواعيد بمقدار (${lastShiftBanner.humanLabelAr})`}{' '}
            بواسطة{' '}
            <span className="underline">
              {lastShiftBanner.initiatedBy === 'doctor' ? 'الطبيب' : 'السكرتير'}
            </span>
            {lastShiftBanner.reason ? ` — السبب: ${lastShiftBanner.reason}` : ''}
          </div>
          <button
            type="button"
            onClick={() => setLastShiftBanner(null)}
            className="text-[11px] font-bold text-clinic-secondary hover:text-clinic-ink"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* إضافة موعد جديد */}
      <form
        onSubmit={handleAddAppointment}
        className="grid grid-cols-1 gap-2.5 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical sm:grid-cols-12"
      >
        <div className="sm:col-span-4">
          <input
            type="text"
            required
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder={
              isArabic ? 'اسم المراجع الكامل...' : 'Patient full name...'
            }
            className="logos-input w-full text-xs"
          />
        </div>

        <div className="sm:col-span-3">
          <input
            type="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0770... (واتساب)"
            className="logos-input w-full text-left font-mono text-xs"
          />
        </div>

        <div className="sm:col-span-2">
          <input
            type="date"
            value={appointmentDate}
            onChange={(e) => setAppointmentDate(e.target.value)}
            className="logos-input w-full font-mono text-xs"
          />
        </div>

        <div className="sm:col-span-1">
          <input
            type="time"
            value={scheduledTime}
            onChange={(e) => setScheduledTime(e.target.value)}
            className="logos-input w-full font-mono text-xs"
          />
        </div>

        <div className="sm:col-span-2">
          <button
            type="submit"
            className="logos-btn-primary flex h-full w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold"
          >
            <Plus className="h-4 w-4" />
            <span>{isArabic ? 'إضافة للحجز' : 'Add'}</span>
          </button>
        </div>
      </form>

      {/* قائمة المواعيد */}
      <div className="overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-clinical">
        {appointments.length === 0 ? (
          <div className="p-8 text-center text-xs text-clinic-muted">
            {isArabic
              ? 'لا توجد مواعيد مسجلة حالياً. أضف مراجعاً جديداً من النموذج أعلاه.'
              : 'No appointments scheduled yet.'}
          </div>
        ) : (
          <div className="divide-y divide-clinic-border">
            {appointments.map((apt) => {
              const status = (apt.status || 'waiting').toLowerCase();
              const isCompleted = status === 'completed';
              const isInRoom = status === 'in_consultation';
              const waPhone = formatIraqiWhatsAppPhone(apt.phone);
              const shiftMins = Number(apt.delayMinutes) || 0;
              const shiftReadable = formatSignedMinutesAr(shiftMins);

              const waMsg = buildDelayWhatsAppMessage({
                patientName: apt.patientName,
                clinicName,
                totalMinutes: shiftMins,
                humanLabelAr:
                  shiftMins !== 0 ? shiftReadable : 'تحديث الموعد',
                newDateLabel: apt.updatedDateLabel || apt.appointmentDate,
                newTime: apt.estimatedTime || apt.scheduledTime,
                reason: apt.delayReason,
              });

              return (
                <div
                  key={apt.id}
                  className={`flex flex-wrap items-center justify-between gap-3 p-4 transition ${
                    isInRoom
                      ? 'logos-badge-soft'
                      : isCompleted
                      ? 'opacity-60'
                      : 'hover:bg-clinic-subtle/40'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-clinic-subtle font-mono text-xs font-extrabold text-clinic-ink">
                      #{apt.queueNumber || '—'}
                    </span>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-clinic-ink">
                          {apt.patientName}
                        </span>

                        {shiftMins !== 0 && (
                          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                            {shiftMins > 0
                              ? `مؤجل (${shiftReadable})`
                              : `مقدّم (${shiftReadable})`}
                          </span>
                        )}

                        {isInRoom && (
                          <span className="logos-btn-primary rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                            داخل الفحص الآن
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-clinic-secondary">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Calendar className="logos-accent-text h-3 w-3" />
                          <span>
                            {apt.updatedDateLabel ||
                              apt.appointmentDate ||
                              getLocalTodayISO()}
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-1 font-mono font-bold">
                          <Clock className="logos-accent-text h-3 w-3" />
                          <span>
                            {apt.estimatedTime || apt.scheduledTime || '—'}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {waPhone && (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                          waMsg
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-300"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>واتساب</span>
                      </a>
                    )}

                    {!isCompleted && (
                      <button
                        type="button"
                        onClick={() => handleEnterRoomAndConsult(apt)}
                        className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        <Play className="h-3 w-3" />
                        <span>
                          {isInRoom ? 'فتح ملف الفحص' : 'إدخال وفتح في الفحص'}
                        </span>
                      </button>
                    )}

                    {!isCompleted && (
                      <button
                        type="button"
                        onClick={() => updateStatus(apt.id, 'completed')}
                        className="inline-flex items-center gap-1 rounded-lg border border-clinic-border bg-clinic-subtle px-2.5 py-1.5 text-[11px] font-bold text-clinic-ink hover:opacity-85"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>إنهاء</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeAppointment(apt.id)}
                      className="rounded-lg p-1.5 text-clinic-muted hover:bg-rose-500/10 hover:text-rose-500"
                      title="حذف الموعد"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default ClinicQueueWorkspace;
