'use client';

import React, { useMemo, useState } from 'react';
import {
  ClinicBookingSettings,
  OutboundWhatsAppAction,
  QueueItem,
  QueueVisitType,
} from '@/types/logos';
import {
  formatArabicTime12H,
  getNextBaseTicketNumber,
  hhmmToMinutes,
  recalculateDynamicQueue,
} from '@/lib/booking-engine';
import { normalizeIraqWhatsAppPhone } from '@/lib/recovery-store';

interface DynamicQueueBoardProps {
  queue: QueueItem[];
  settings: ClinicBookingSettings;
  onUpdateQueue: (nextQueue: QueueItem[]) => void;
  onUpdateSettings: (nextSettings: ClinicBookingSettings) => void;
  onCallPatientIntoRoom: (item: QueueItem) => void;
  onSendPatientToLabs: (item: QueueItem) => void;
  knownPatients?: Array<{ name: string; phone: string; age?: string; gender?: 'male' | 'female' }>;
}

export default function DynamicQueueBoard({
  queue,
  settings,
  onUpdateQueue,
  onUpdateSettings,
  onCallPatientIntoRoom,
  onSendPatientToLabs,
  knownPatients = [],
}: DynamicQueueBoardProps) {
  const [lane, setLane] = useState<'active' | 'labs' | 'waitlist' | 'latecomers'>('active');

  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [age, setAge] = useState('');
  const [visitType, setVisitType] = useState<QueueVisitType>('new');
  const [quickNote, setQuickNote] = useState('');

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showPostponeModal, setShowPostponeModal] = useState(false);
  const [showBotDrawer, setShowBotDrawer] = useState(false);

  const [postponeMode, setPostponeMode] = useState<'delay-shift' | 'postpone-day'>('delay-shift');
  const [shiftMinutes, setShiftMinutes] = useState<number>(15);
  const [newDayLabel, setNewDayLabel] = useState('غداً');
  const [postponeReason, setPostponeReason] = useState('');
  const [outboundFeed, setOutboundFeed] = useState<OutboundWhatsAppAction[]>([]);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const [simPhone, setSimPhone] = useState('07712345678');
  const [simInput, setSimInput] = useState('');
  const [simChatLog, setSimChatLog] = useState<Array<{ sender: 'patient' | 'bot'; text: string }>>([
    {
      sender: 'bot',
      text: `مرحباً! هذا محاكي واتساب الحي لـ ${settings.clinicName}. أرسل أي رسالة (مثل: مرحبا) لتجربة الحجز الآلي أو التأكيد.`,
    },
  ]);

  const recalculatedQueue = useMemo(
    () => recalculateDynamicQueue(queue, settings),
    [queue, settings]
  );

  const inProgressPatient = recalculatedQueue.find((q) => q.status === 'in-progress');
  const activeList = recalculatedQueue
    .filter((q) => ['waiting', 'awaiting-confirmation', 'confirmed'].includes(q.status))
    .sort((a, b) => {
      if (a.visitType === 'lab-return' && b.visitType !== 'lab-return') return -1;
      if (b.visitType === 'lab-return' && a.visitType !== 'lab-return') return 1;
      return a.ticketNumber - b.ticketNumber;
    });

  const labsList = recalculatedQueue.filter((q) => q.status === 'awaiting-labs');
  const waitlistItems = recalculatedQueue.filter((q) => q.status === 'waitlist');
  const latecomersList = recalculatedQueue.filter((q) => q.status === 'latecomer');

  const nextTicketPreview = useMemo(
    () => getNextBaseTicketNumber(recalculatedQueue),
    [recalculatedQueue]
  );

  const nextTimePreview = useMemo(() => {
    if (visitType === 'waitlist') return 'فوري عند توفر شاغر';
    if (visitType === 'lab-return') {
      const firstActive = activeList[0];
      return firstActive
        ? firstActive.expectedTimeFormatted
        : formatArabicTime12H(hhmmToMinutes(settings.workStartTime));
    }
    const lastActive = activeList[activeList.length - 1];
    if (!lastActive) {
      const now = new Date();
      const base =
        Math.max(now.getHours() * 60 + now.getMinutes(), hhmmToMinutes(settings.workStartTime)) +
        settings.delayOffsetMinutes;
      return formatArabicTime12H(base + (inProgressPatient ? 5 : 0));
    }
    return formatArabicTime12H(
      hhmmToMinutes(lastActive.expectedStartTime) + settings.avgConsultMinutes
    );
  }, [visitType, activeList, settings, inProgressPatient]);

  const matchedKnown = useMemo(() => {
    const q = patientName.trim();
    if (q.length < 2) return [];
    return knownPatients.filter((p) => p.name.includes(q) || p.phone.includes(q)).slice(0, 3);
  }, [patientName, knownPatients]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    const cleanPhone = patientPhone.trim() ? normalizeIraqWhatsAppPhone(patientPhone) : '';
    const isFree = visitType === 'lab-return' || visitType === 'waitlist';
    const fee = isFree
      ? 0
      : visitType === 'follow-up'
      ? settings.followUpFee
      : settings.newVisitFee;

    const newItem: QueueItem = {
      id: `q-${Date.now()}`,
      clinicId: settings.clinicId,
      ticketNumber: nextTicketPreview,
      patientName: patientName.trim(),
      patientPhone: cleanPhone,
      age: age.trim() || undefined,
      visitType,
      status: visitType === 'waitlist' ? 'waitlist' : 'waiting',
      feeAmount: fee,
      isFreeReentry: visitType === 'lab-return',
      bookedAt: new Date().toISOString(),
      expectedStartTime: settings.workStartTime,
      expectedTimeFormatted: nextTimePreview,
      estimatedWaitMinutes: 0,
      source: 'reception',
      notes: quickNote.trim() || undefined,
    };

    const next = recalculateDynamicQueue([...recalculatedQueue, newItem], settings);
    onUpdateQueue(next);
    setPatientName('');
    setPatientPhone('');
    setAge('');
    setQuickNote('');
    setStatusBanner(`تم تثبيت الدور الأساسي #${newItem.ticketNumber} للمراجع ${newItem.patientName}`);

    fetch('/api/whatsapp-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync-queue', clinicId: settings.clinicId, queue: next }),
    }).catch(() => {});
  };

  const handleLabPatientReturned = (item: QueueItem) => {
    const updated = recalculateDynamicQueue(
      recalculatedQueue.map((q) =>
        q.id === item.id
          ? {
              ...q,
              status: 'waiting',
              visitType: 'lab-return',
              isFreeReentry: true,
              feeAmount: 0,
            }
          : q
      ),
      settings
    );
    onUpdateQueue(updated);
    setLane('active');
    setStatusBanner(`تم إدراج ${item.patientName} في أولوية عودة التحاليل (بدون كشفية ثانية)`);
  };

  const handleRunAutomationSweep = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/whatsapp-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'run-sweep',
          clinicId: settings.clinicId,
          queue: recalculatedQueue,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        onUpdateQueue(data.queue);
        if (data.outboundActions?.length) {
          setOutboundFeed((prev) => [...data.outboundActions, ...prev].slice(0, 20));
        }
        setStatusBanner(
          `اكتمل الفحص الآلي: أُرسل ${data.remindedCount} تذكير تأكيد، وتم استبدال ${data.autoReplacedCount} متأخر تلقائياً.`
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExecuteBroadcast = async () => {
    setIsSyncing(true);
    try {
      const payload =
        postponeMode === 'postpone-day'
          ? {
              action: 'postpone-day',
              clinicId: settings.clinicId,
              queue: recalculatedQueue,
              newDayLabel,
              reasonNote: postponeReason,
            }
          : {
              action: 'delay-shift',
              clinicId: settings.clinicId,
              queue: recalculatedQueue,
              shiftMinutes,
              notifyPatients: true,
            };

      const res = await fetch('/api/whatsapp-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.ok) {
        if (data.settings) onUpdateSettings(data.settings);
        if (data.queue) onUpdateQueue(data.queue);
        if (data.outboundActions?.length) {
          setOutboundFeed((prev) => [...data.outboundActions, ...prev].slice(0, 30));
        }
        setShowPostponeModal(false);
        setStatusBanner(
          postponeMode === 'postpone-day'
            ? `تم تجهيز وإرسال إشعار تأجيل اليوم إلى (${newDayLabel}) لـ ${data.outboundActions?.length || 0} مراجع.`
            : `تمت إزاحة الجدول بمقدار +${shiftMinutes} دقيقة وتحديث أوقات الدخول التقديرية.`
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSendSimulatedMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simInput.trim()) return;
    const msgText = simInput.trim();
    setSimInput('');
    setSimChatLog((prev) => [...prev, { sender: 'patient', text: msgText }]);

    const res = await fetch('/api/whatsapp-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'simulate-inbound',
        clinicId: settings.clinicId,
        queue: recalculatedQueue,
        phone: simPhone,
        text: msgText,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      onUpdateQueue(data.queue);
      const replies = (data.outboundActions || []) as OutboundWhatsAppAction[];
      if (replies.length > 0) {
        setSimChatLog((prev) => [
          ...prev,
          ...replies.map((r) => ({ sender: 'bot' as const, text: r.text })),
        ]);
      }
    }
  };

  const renderVisitBadge = (item: QueueItem) => {
    if (item.visitType === 'lab-return') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--alert-warning-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--alert-warning)]">
          🧪 عودة تحاليل • بدون كشفية
        </span>
      );
    }
    if (item.visitType === 'follow-up') {
      return (
        <span className="inline-flex items-center rounded-full bg-[var(--alert-info-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--alert-info)]">
          مراجعة
        </span>
      );
    }
    if (item.visitType === 'waitlist') {
      return (
        <span className="inline-flex items-center rounded-full bg-purple-500/15 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-300">
          ⚡ انتظار سريع
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-[color-mix(in_srgb,var(--clinic-accent)_15%,transparent)] px-2.5 py-0.5 text-xs font-medium text-[var(--clinic-accent)] dark:text-[var(--alert-success)]">
        كشف جديد
      </span>
    );
  };

  const renderStatusPill = (item: QueueItem) => {
    switch (item.status) {
      case 'confirmed':
        return (
          <span className="rounded-md bg-[var(--alert-success-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--alert-success)]">
            ✓ مؤكد واتساب
          </span>
        );
      case 'awaiting-confirmation':
        return (
          <span className="rounded-md bg-[var(--alert-warning-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--alert-warning)]">
            ⏳ بانتظار التثبيت
          </span>
        );
      default:
        return (
          <span className="rounded-md bg-slate-500/10 px-2 py-0.5 text-xs text-slate-600 dark:text-slate-300">
            {item.source === 'whatsapp-bot' ? '🤖 حجز واتساب' : '🏥 استقبال'}
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[var(--clinic-subtle)]">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">داخل غرفة الفحص</p>
            <p className="text-sm font-bold text-[var(--clinic-accent)] dark:text-[var(--alert-success)]">
              {inProgressPatient
                ? `#${inProgressPatient.ticketNumber} — ${inProgressPatient.patientName}`
                : 'الغرفة جاهزة للمراجع التالي'}
            </p>
          </div>
          <div className="h-8 w-px bg-slate-200 dark:bg-slate-700" />
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">في الانتظار الفعلي</p>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {activeList.length} مراجع • متوسط الفحص {settings.avgConsultMinutes} د
            </p>
          </div>
          {settings.delayOffsetMinutes > 0 && (
            <span className="rounded-full bg-[var(--alert-warning-soft)] px-3 py-1 text-xs font-semibold text-[var(--alert-warning)]">
              إزاحة طارئة +{settings.delayOffsetMinutes} دقيقة
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunAutomationSweep}
            disabled={isSyncing}
            className="rounded-xl border border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_10%,transparent)] px-3.5 py-2 text-xs font-semibold text-[var(--clinic-accent)] transition hover:bg-[color-mix(in_srgb,var(--clinic-accent)_20%,transparent)] dark:text-[var(--alert-success)]"
          >
            🔄 فحص التذكيرات والاستبدال الآن
          </button>

          <button
            type="button"
            onClick={() => setShowPostponeModal(true)}
            className="rounded-xl border border-[color-mix(in_srgb,var(--alert-warning)_30%,transparent)] bg-[var(--alert-warning-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--alert-warning)] transition hover:bg-[var(--alert-warning-soft)]"
          >
            📢 تأجيل / إزاحة مواعيد اليوم
          </button>

          <button
            type="button"
            onClick={() => setShowBotDrawer((v) => !v)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            💬 محاكي بوت واتساب
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="rounded-xl bg-[var(--clinic-accent)] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--clinic-accent-hover)]"
          >
            ⚙️ إعدادات واتساب والطابور
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="flex items-center justify-between rounded-xl border border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_10%,transparent)] px-4 py-2.5 text-xs font-medium text-[var(--clinic-accent)] dark:text-[var(--alert-success)]">
          <span>{statusBanner}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="opacity-70 hover:opacity-100">
            ✕
          </button>
        </div>
      )}

      <form
        onSubmit={handleQuickAdd}
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[var(--clinic-subtle)]"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            تسجيل مراجع جديد في الطابور الديناميكي
          </h3>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              الرقم الأساسي القادم: <strong className="text-[var(--clinic-accent)] dark:text-[var(--alert-success)]">#{nextTicketPreview}</strong>
            </span>
            <span className="rounded-lg bg-[color-mix(in_srgb,var(--clinic-accent)_10%,transparent)] px-2.5 py-1 font-semibold text-[var(--clinic-accent)] dark:text-[var(--alert-success)]">
              الدخول التقديري: {nextTimePreview}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              الاسم الثلاثي للمريض *
            </label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="مثال: علي حسين محمد"
              className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[var(--clinic-accent)] focus:bg-white dark:border-slate-700 dark:bg-[var(--clinic-card)] dark:text-white"
            />
            {matchedKnown.length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-[var(--clinic-subtle)]">
                {matchedKnown.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPatientName(p.name);
                      setPatientPhone(p.phone);
                      if (p.age) setAge(p.age);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-right text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{p.name}</span>
                    <span className="text-slate-400" dir="ltr">{p.phone}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              رقم واتساب (للتذكير الآلي)
            </label>
            <input
              type="tel"
              dir="ltr"
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="0770 000 0000"
              className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3.5 py-2.5 text-left text-sm text-slate-900 outline-none transition focus:border-[var(--clinic-accent)] focus:bg-white dark:border-slate-700 dark:bg-[var(--clinic-card)] dark:text-white"
            />
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              نوع الزيارة
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'new', label: 'كشف جديد' },
                  { id: 'follow-up', label: 'مراجعة' },
                  { id: 'lab-return', label: 'عودة تحاليل' },
                  { id: 'waitlist', label: 'انتظار سريع' },
                ] as Array<{ id: QueueVisitType; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVisitType(opt.id)}
                  className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                    visitType === opt.id
                      ? 'bg-[var(--clinic-accent)] text-white shadow-sm'
                      : 'bg-[var(--clinic-subtle)] text-slate-600 hover:bg-slate-200/70 dark:bg-[var(--clinic-card)] dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              className="w-full rounded-xl bg-[var(--clinic-accent)] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--clinic-accent-hover)]"
            >
              + تثبيت الدور
            </button>
          </div>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={showBotDrawer ? 'lg:col-span-8' : 'lg:col-span-12'}>
          <div className="mb-3 flex flex-wrap gap-2">
            {[
              { id: 'active', label: 'الطابور الديناميكي', count: activeList.length },
              { id: 'labs', label: '🧪 في المختبر / الأشعة (عودة مجانية)', count: labsList.length },
              { id: 'waitlist', label: '⚡ قائمة الانتظار السريعة', count: waitlistItems.length },
              { id: 'latecomers', label: '🕒 المتأخرون المرنة', count: latecomersList.length },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLane(tab.id as typeof lane)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  lane === tab.id
                    ? 'bg-[var(--clinic-accent)] text-white shadow-sm'
                    : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-[var(--clinic-subtle)] dark:text-slate-300'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    lane === tab.id
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {lane === 'active' &&
              (activeList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[color-mix(in_srgb,var(--clinic-subtle)_60%,transparent)]">
                  لا يوجد مراجعون في الطابور حالياً. يمكن الحجز من النموذج أعلاه أو عبر واتساب العيادة مباشرة.
                </div>
              ) : (
                activeList.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm transition dark:bg-[var(--clinic-subtle)] ${
                      idx === 0
                        ? 'border-[color-mix(in_srgb,var(--clinic-accent)_50%,transparent)] ring-1 ring-[color-mix(in_srgb,var(--clinic-accent)_20%,transparent)]'
                        : 'border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-12 w-12 flex-col items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--clinic-accent)_10%,transparent)] text-[var(--clinic-accent)] dark:text-[var(--alert-success)]">
                        <span className="text-[10px] font-medium">دور</span>
                        <span className="text-base font-extrabold">#{item.ticketNumber}</span>
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {item.patientName}
                          </span>
                          {renderVisitBadge(item)}
                          {renderStatusPill(item)}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                          {item.patientPhone && <span dir="ltr">{item.patientPhone}</span>}
                          <span>•</span>
                          <span className="font-semibold text-[var(--clinic-accent)] dark:text-[var(--alert-success)]">
                            الدخول التقديري: {item.expectedTimeFormatted}
                          </span>
                          <span>({item.estimatedWaitMinutes} دقيقة)</span>
                          {item.labOrderSummary && (
                            <span className="text-[var(--alert-warning)]">
                              • التحاليل: {item.labOrderSummary}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.status !== 'confirmed' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQueue(
                              recalculateDynamicQueue(
                                recalculatedQueue.map((q) =>
                                  q.id === item.id
                                    ? { ...q, status: 'confirmed', confirmedAt: new Date().toISOString() }
                                    : q
                                ),
                                settings
                              )
                            )
                          }
                          className="rounded-lg border border-[color-mix(in_srgb,var(--alert-success)_30%,transparent)] bg-[var(--alert-success-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--alert-success)] hover:bg-[var(--alert-success-soft)]"
                        >
                          ✓ تأكيد حضور
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onCallPatientIntoRoom(item)}
                        className="rounded-lg bg-[var(--clinic-accent)] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--clinic-accent-hover)]"
                      >
                        🩺 إدخال للطبيب
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQueue(
                            recalculateDynamicQueue(
                              recalculatedQueue.map((q) =>
                                q.id === item.id ? { ...q, status: 'latecomer' } : q
                              ),
                              settings
                            )
                          )
                        }
                        title="نقل إلى قائمة المتأخرين المرنة"
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                      >
                        تأخير
                      </button>
                    </div>
                  </div>
                ))
              ))}

            {lane === 'labs' &&
              (labsList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[color-mix(in_srgb,var(--clinic-subtle)_60%,transparent)]">
                  لا يوجد مراجعون في المختبر حالياً. عند إرسال مراجع من غرفة الفحص لإجراء تحاليل سيظهر هنا ليعود بدون كشفية ثانية.
                </div>
              ) : (
                labsList.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--alert-warning)_40%,transparent)] bg-white p-4 shadow-sm dark:bg-[var(--clinic-subtle)]"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-[var(--alert-warning-soft)] px-2 py-0.5 text-xs font-bold text-[var(--alert-warning)]">
                          #{item.ticketNumber}
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.patientName}
                        </span>
                        <span className="rounded-full bg-[var(--alert-success-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--alert-success)]">
                          عودة مجانية بدون كشفية
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        المطلوب: {item.labOrderSummary || 'تحاليل مختبرية / أشعة'} • محفوظة ملاحظاته وأدويته الأولية
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLabPatientReturned(item)}
                        className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-700"
                      >
                        ⚡ عاد بالنتائج (إدراج سريع)
                      </button>
                      <button
                        type="button"
                        onClick={() => onCallPatientIntoRoom(item)}
                        className="rounded-xl bg-[var(--clinic-accent)] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--clinic-accent-hover)]"
                      >
                        🩺 إدخال مباشر للغرفة
                      </button>
                    </div>
                  </div>
                ))
              ))}

            {lane === 'waitlist' &&
              (waitlistItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[color-mix(in_srgb,var(--clinic-subtle)_60%,transparent)]">
                  قائمة الانتظار السريعة فارغة. عندما يعتذر أو يتأخر أي مراجع يتلقى أول شخص هنا عرضاً آلياً على واتساب.
                </div>
              ) : (
                waitlistItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[var(--clinic-subtle)]"
                  >
                    <div>
                      <span className="ml-2 rounded-md bg-purple-500/15 px-2 py-0.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                        أولوية #{idx + 1}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{item.patientName}</span>
                      <span className="mr-3 text-xs text-slate-500" dir="ltr">{item.patientPhone}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateQueue(
                          recalculateDynamicQueue(
                            recalculatedQueue.map((q) =>
                              q.id === item.id
                                ? { ...q, status: 'confirmed', source: 'waitlist-promoted' }
                                : q
                            ),
                            settings
                          )
                        )
                      }
                      className="rounded-xl bg-[var(--clinic-accent)] px-3.5 py-1.5 text-xs font-bold text-white"
                    >
                      تثبيت في الطابور الآن
                    </button>
                  </div>
                ))
              ))}

            {lane === 'latecomers' &&
              (latecomersList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[color-mix(in_srgb,var(--clinic-subtle)_60%,transparent)]">
                  لا يوجد مراجعون في قائمة المتأخرين المرنة.
                </div>
              ) : (
                latecomersList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[var(--clinic-subtle)]"
                  >
                    <div>
                      <span className="ml-2 font-bold text-slate-500">#{item.ticketNumber}</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{item.patientName}</span>
                      <span className="mr-3 text-xs text-slate-500" dir="ltr">{item.patientPhone}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateQueue(
                          recalculateDynamicQueue(
                            recalculatedQueue.map((q) =>
                              q.id === item.id ? { ...q, status: 'confirmed' } : q
                            ),
                            settings
                          )
                        )
                      }
                      className="rounded-xl bg-[var(--clinic-accent)] px-3.5 py-1.5 text-xs font-bold text-white"
                    >
                      حضر الآن • إعادة إدراج
                    </button>
                  </div>
                ))
              ))}
          </div>
        </div>

        {showBotDrawer && (
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[var(--clinic-subtle)] lg:col-span-4">
            <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="text-xs font-bold text-[var(--clinic-accent)] dark:text-[var(--alert-success)]">
                🤖 محاكي واتساب التفاعلي
              </span>
              <input
                type="text"
                dir="ltr"
                value={simPhone}
                onChange={(e) => setSimPhone(e.target.value)}
                className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-left text-[11px] dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="mb-3 h-72 space-y-2 overflow-y-auto rounded-xl bg-[var(--clinic-subtle)] p-3 dark:bg-[var(--clinic-card)]">
              {simChatLog.map((m, i) => (
                <div
                  key={i}
                  className={`max-w-[88%] whitespace-pre-line rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    m.sender === 'patient'
                      ? 'mr-auto bg-[var(--clinic-accent)] text-white'
                      : 'ml-auto border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-[var(--clinic-subtle)] dark:text-slate-100'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>

            <form onSubmit={handleSendSimulatedMessage} className="flex gap-1.5">
              <input
                type="text"
                value={simInput}
                onChange={(e) => setSimInput(e.target.value)}
                placeholder="اكتب رسالة كمراجع (مرحبا / 1 / دوري)..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-[var(--clinic-accent)] dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="submit"
                className="rounded-xl bg-[var(--clinic-accent)] px-3 py-2 text-xs font-bold text-white"
              >
                إرسال
              </button>
            </form>
          </div>
        )}
      </div>

      {outboundFeed.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[var(--clinic-subtle)]">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
              صندوق رسائل واتساب الصادرة ({outboundFeed.length}) — إرسال آلي / مباشر بضغطة واحدة
            </h4>
            <button
              type="button"
              onClick={() => setOutboundFeed([])}
              className="text-xs text-slate-400 hover:text-slate-600"
            >
              مسح القائمة
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {outboundFeed.map((msg, i) => (
              <div
                key={i}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-[var(--clinic-subtle)] p-3 dark:border-slate-800 dark:bg-[var(--clinic-card)]"
              >
                <div className="text-xs">
                  <p className="font-bold text-slate-800 dark:text-slate-100">
                    {msg.patientName} <span className="font-normal text-slate-400" dir="ltr">({msg.toPhone})</span>
                  </p>
                  <p className="mt-1 line-clamp-2 text-slate-600 dark:text-slate-300">{msg.text}</p>
                </div>
                <a
                  href={msg.waMeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 rounded-lg bg-[var(--clinic-accent)] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[var(--clinic-accent-hover)]"
                >
                  فتح واتساب ↗
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {showSettingsModal && (
        <div className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-[var(--clinic-subtle)]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                إعدادات بوت واتساب والطابور الديناميكي
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  اسم العيادة
                </label>
                <input
                  type="text"
                  value={settings.clinicName}
                  onChange={(e) => onUpdateSettings({ ...settings, clinicName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  رقم واتساب العيادة
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={settings.whatsappNumber}
                  onChange={(e) => onUpdateSettings({ ...settings, whatsappNumber: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-left text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  معرّف الرقم (Phone Number ID)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={settings.phoneNumberId}
                  onChange={(e) => onUpdateSettings({ ...settings, phoneNumberId: e.target.value })}
                  placeholder="لتوجيه الرسائل للعيادة الصحيحة"
                  className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-left text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  وقت بدء استقبال المراجعين
                </label>
                <input
                  type="time"
                  value={settings.workStartTime}
                  onChange={(e) => onUpdateSettings({ ...settings, workStartTime: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  وقت التنبيه المسبق قبل الموعد
                </label>
                <select
                  value={settings.reminderLeadMinutes}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      reminderLeadMinutes: Number(e.target.value) as 120 | 180 | 240,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                >
                  <option value={120}>قبل الموعد بساعتين (2 ساعة)</option>
                  <option value={180}>قبل الموعد بـ 3 ساعات (افتراضي)</option>
                  <option value={240}>قبل الموعد بـ 4 ساعات</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  متوسط مدة الفحص (دقيقة)
                </label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={settings.avgConsultMinutes}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      avgConsultMinutes: Math.max(5, Number(e.target.value) || 10),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  مهلة تأكيد الحضور قبل الاستبدال التلقائي (دقيقة)
                </label>
                <input
                  type="number"
                  min={15}
                  max={120}
                  value={settings.confirmationGraceMinutes}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      confirmationGraceMinutes: Math.max(15, Number(e.target.value) || 40),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                />
              </div>

              <div className="flex items-center gap-2 pt-5">
                <input
                  id="auto-replace-toggle"
                  type="checkbox"
                  checked={settings.autoReplacementEnabled}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, autoReplacementEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-[var(--clinic-accent)]"
                />
                <label
                  htmlFor="auto-replace-toggle"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  تفعيل الاستبدال التلقائي للمتغيبين من قائمة الانتظار
                </label>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/whatsapp-booking', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      action: 'update-settings',
                      clinicId: settings.clinicId,
                      settings,
                    }),
                  }).catch(() => {});
                  setShowSettingsModal(false);
                  setStatusBanner('تم حفظ إعدادات بوت واتساب والطابور الديناميكي ومزامنتها.');
                }}
                className="rounded-xl bg-[var(--clinic-accent)] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--clinic-accent-hover)]"
              >
                حفظ ومزامنة الإعدادات
              </button>
            </div>
          </div>
        </div>
      )}

      {showPostponeModal && (
        <div className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-[var(--clinic-subtle)]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                إشعار جماعي عبر واتساب (تأخير طارئ / تأجيل اليوم)
              </h3>
              <button
                type="button"
                onClick={() => setShowPostponeModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPostponeMode('delay-shift')}
                className={`rounded-xl p-3 text-xs font-bold transition ${
                  postponeMode === 'delay-shift'
                    ? 'bg-[var(--clinic-accent)] text-white'
                    : 'bg-[var(--clinic-subtle)] text-slate-700 dark:bg-[var(--clinic-card)] dark:text-slate-300'
                }`}
              >
                ⏱️ إزاحة مواعيد اليوم (+دقائق)
              </button>
              <button
                type="button"
                onClick={() => setPostponeMode('postpone-day')}
                className={`rounded-xl p-3 text-xs font-bold transition ${
                  postponeMode === 'postpone-day'
                    ? 'bg-amber-600 text-white'
                    : 'bg-[var(--clinic-subtle)] text-slate-700 dark:bg-[var(--clinic-card)] dark:text-slate-300'
                }`}
              >
                📅 تأجيل مواعيد اليوم ليوم آخر
              </button>
            </div>

            {postponeMode === 'delay-shift' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  سيتم تحديث ساعة الدخول التقديرية لجميع المراجعين في الطابور وإرسال رسالة اعتذار وتحديث آلية لهم.
                </p>
                <div className="flex gap-2">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setShiftMinutes(mins)}
                      className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                        shiftMinutes === mins
                          ? 'bg-[var(--clinic-accent)] text-white'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      +{mins} دقيقة
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    اليوم / التاريخ البديل
                  </label>
                  <input
                    type="text"
                    value={newDayLabel}
                    onChange={(e) => setNewDayLabel(e.target.value)}
                    placeholder="مثال: غداً الثلاثاء بنفس أوقاتكم"
                    className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    سبب مختصر (اختياري)
                  </label>
                  <input
                    type="text"
                    value={postponeReason}
                    onChange={(e) => setPostponeReason(e.target.value)}
                    placeholder="مثال: عملية طارئة في المستشفى"
                    className="w-full rounded-xl border border-slate-200 bg-[var(--clinic-subtle)] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[var(--clinic-card)]"
                  />
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPostponeModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={handleExecuteBroadcast}
                className="rounded-xl bg-[var(--clinic-accent)] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--clinic-accent-hover)]"
              >
                إرسال الإشعار الآلي الآن ({activeList.length + waitlistItems.length} مراجع)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
