'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudOff,
  Coins,
  FlaskConical,
  MessageCircle,
  Phone,
  Pill,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  ClinicBookingSettings,
  ExternalDestination,
  QueueItem,
  QueueVisitType,
} from '@/types/logos';

interface ClinicBookingDeskProps {
  queue: QueueItem[];
  onUpdateQueue: (nextQueue: QueueItem[]) => void;
  clinicSettings: ClinicBookingSettings;
  onSelectPatientForDoctor: (item: QueueItem) => void;
  accentHex?: string;
}

type QueueFilterTab = 'active' | 'awaiting-labs' | 'completed';
type PaymentMode = 'full' | 'installment';

interface TriageVitalsDraft {
  bp: string;
  hr: string;
  temp: string;
  spo2: string;
  weight: string;
}

type ExtendedQueueItem = QueueItem & {
  totalAgreedFee?: number;
  paidAmount?: number;
  installmentNote?: string;
  triageVitals?: TriageVitalsDraft;
};

const EMPTY_TRIAGE_VITALS: TriageVitalsDraft = {
  bp: '',
  hr: '',
  temp: '',
  spo2: '',
  weight: '',
};

const VISIT_TYPE_LABELS: Record<QueueVisitType, string> = {
  new: 'كشف جديد',
  'follow-up': 'مراجعة',
  'lab-return': 'عودة لتفسير التحاليل',
  'radiology-return': 'عودة لتفسير الأشعة / السونار',
  'med-explanation': 'عودة لتفسير طريقة أخذ الأدوية',
  waitlist: 'قائمة انتظار',
  emergency: 'حالة مستعجلة',
};

const DESTINATION_LABELS: Record<ExternalDestination, string> = {
  lab: 'المختبر',
  radiology: 'مختبر الأشعة',
  pharmacy: 'الصيدلية',
};

const DESTINATION_RETURN_VISIT_TYPE: Record<
  ExternalDestination,
  QueueVisitType
> = {
  lab: 'lab-return',
  radiology: 'radiology-return',
  pharmacy: 'med-explanation',
};

function normalizeArabicSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesPatientQuery(item: QueueItem, rawQuery: string): boolean {
  const query = normalizeArabicSearch(rawQuery);
  if (!query) return true;

  const normalizedName = normalizeArabicSearch(item.patientName || '');
  const tokens = query.split(' ').filter(Boolean);
  const nameMatchesAllTokens = tokens.every((token) =>
    normalizedName.includes(token)
  );

  return (
    nameMatchesAllTokens ||
    (item.patientPhone || '').includes(query) ||
    String(item.ticketNumber).includes(query)
  );
}

export default function ClinicBookingDesk({
  queue,
  onUpdateQueue,
  clinicSettings,
  onSelectPatientForDoctor,
  accentHex = '#0F766E',
}: ClinicBookingDeskProps) {
  const typedQueue = queue as ExtendedQueueItem[];

  // حالة الاتصال والمزامنة الأوفلاين
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(window.navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // حقول تسجيل مراجع جديد
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [visitType, setVisitType] = useState<QueueVisitType>('new');
  const [newEntryPriority, setNewEntryPriority] = useState(false);
  const [initialNotes, setInitialNotes] = useState('');

  // الفرز الأولي والعلامات الحيوية الاختيارية
  const [showTriagePanel, setShowTriagePanel] = useState(false);
  const [triageVitals, setTriageVitals] =
    useState<TriageVitalsDraft>(EMPTY_TRIAGE_VITALS);

  // نظام الدفعات والأقساط عند التسجيل
  const [showPaymentPanel, setShowPaymentPanel] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('full');
  const [customTotalFee, setCustomTotalFee] = useState<string>('');
  const [initialPaidInput, setInitialPaidInput] = useState<string>('');
  const [installmentNote, setInstallmentNote] = useState<string>('');

  // البحث السريع عن مراجع عائد من المختبر / الأشعة / الصيدلية
  const [returningSearchQuery, setReturningSearchQuery] = useState('');
  const [prioritySelections, setPrioritySelections] = useState<
    Record<string, boolean>
  >({});

  // تصفية وبحث الطابور العام
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<QueueFilterTab>('active');

  // حساب الكشفية الافتراضية حسب نوع الزيارة
  const resolveDefaultFee = (type: QueueVisitType): number => {
    if (
      type === 'lab-return' ||
      type === 'radiology-return' ||
      type === 'med-explanation'
    ) {
      return 0;
    }
    if (type === 'follow-up') return Number(clinicSettings.followUpFee) || 0;
    return Number(clinicSettings.newVisitFee) || 0;
  };

  const effectiveTotalFee = useMemo(() => {
    if (customTotalFee.trim() !== '') {
      const parsed = Number(customTotalFee);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }
    return resolveDefaultFee(visitType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customTotalFee, visitType, clinicSettings.newVisitFee, clinicSettings.followUpFee]);

  const effectivePaidNow = useMemo(() => {
    if (paymentMode === 'full') return effectiveTotalFee;
    const parsed = Number(initialPaidInput);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(parsed, effectiveTotalFee);
  }, [paymentMode, initialPaidInput, effectiveTotalFee]);

  const remainingBalancePreview = Math.max(
    0,
    effectiveTotalFee - effectivePaidNow
  );

  // إحصائيات الطابور الفورية (مع احتساب الإيراد المحصّل والأقساط المتبقية)
  const stats = useMemo(() => {
    const waitingCount = typedQueue.filter(
      (q) =>
        q.status === 'waiting' ||
        q.status === 'confirmed' ||
        q.status === 'awaiting-confirmation' ||
        q.status === 'in-progress'
    ).length;

    const sentOutCount = typedQueue.filter(
      (q) => q.status === 'awaiting-labs'
    ).length;
    const completedCount = typedQueue.filter(
      (q) => q.status === 'completed'
    ).length;

    let collectedRevenue = 0;
    let pendingInstallments = 0;

    typedQueue
      .filter((q) => q.status !== 'cancelled')
      .forEach((item) => {
        const total =
          item.totalAgreedFee !== undefined
            ? Number(item.totalAgreedFee)
            : Number(item.feeAmount) || 0;
        const paid =
          item.paidAmount !== undefined
            ? Number(item.paidAmount)
            : Number(item.feeAmount) || 0;
        collectedRevenue += paid;
        if (total > paid) {
          pendingInstallments += total - paid;
        }
      });

    return {
      waitingCount,
      sentOutCount,
      completedCount,
      collectedRevenue,
      pendingInstallments,
    };
  }, [typedQueue]);

  // قائمة المراجعين المرسلين خارج العيادة والمطابقين لبحث السكرتير
  const matchingReturningPatients = useMemo(() => {
    const sentOutItems = typedQueue.filter((q) => q.status === 'awaiting-labs');
    if (!returningSearchQuery.trim()) return [];
    return sentOutItems.filter((item) =>
      matchesPatientQuery(item, returningSearchQuery)
    );
  }, [typedQueue, returningSearchQuery]);

  // إضافة مراجع جديد إلى الطابور
  const handleAddPatient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    const maxTicket = typedQueue.reduce(
      (max, item) => Math.max(max, item.ticketNumber || 0),
      0
    );
    const nextTicket = maxTicket + 1;
    const activeAhead = typedQueue.filter(
      (q) =>
        q.status === 'waiting' ||
        q.status === 'confirmed' ||
        q.status === 'in-progress'
    ).length;

    const avgMins = Number(clinicSettings.avgConsultMinutes) || 15;
    const waitMinutes = activeAhead * avgMins;
    const expectedDate = new Date(Date.now() + waitMinutes * 60_000);
    const expectedTimeFormatted = expectedDate.toLocaleTimeString('ar-IQ', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const isFreeReturn =
      visitType === 'lab-return' ||
      visitType === 'radiology-return' ||
      visitType === 'med-explanation';

    // تجميع العلامات الحيوية المسجلة في الفرز الأولي
    const vitalParts = [
      triageVitals.bp.trim() ? `BP: ${triageVitals.bp.trim()}` : '',
      triageVitals.hr.trim() ? `HR: ${triageVitals.hr.trim()}` : '',
      triageVitals.temp.trim() ? `Temp: ${triageVitals.temp.trim()}` : '',
      triageVitals.spo2.trim() ? `SpO2: ${triageVitals.spo2.trim()}%` : '',
      triageVitals.weight.trim() ? `Wt: ${triageVitals.weight.trim()}kg` : '',
    ].filter(Boolean);

    const combinedNotesParts: string[] = [];
    if (initialNotes.trim()) combinedNotesParts.push(initialNotes.trim());
    if (vitalParts.length > 0) {
      combinedNotesParts.push(`[فرز الاستقبال: ${vitalParts.join(' | ')}]`);
    }

    const newItem: ExtendedQueueItem = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clinicId: clinicSettings.clinicId,
      ticketNumber: nextTicket,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      age: patientAge.trim() || undefined,
      visitType,
      status: 'waiting',
      feeAmount: effectivePaidNow,
      totalAgreedFee: effectiveTotalFee,
      paidAmount: effectivePaidNow,
      installmentNote:
        remainingBalancePreview > 0
          ? installmentNote.trim() || 'دفعة أولى — متبقي قسط'
          : undefined,
      triageVitals: vitalParts.length > 0 ? { ...triageVitals } : undefined,
      isFreeReentry: isFreeReturn,
      hasPriority: newEntryPriority || visitType === 'emergency',
      bookedAt: new Date().toISOString(),
      expectedStartTime: expectedDate.toISOString(),
      expectedTimeFormatted,
      estimatedWaitMinutes: waitMinutes,
      source: 'reception',
      initialNotes:
        combinedNotesParts.length > 0
          ? combinedNotesParts.join('\n')
          : undefined,
    };

    onUpdateQueue([...typedQueue, newItem]);

    // إعادة ضبط الحقول
    setPatientName('');
    setPatientPhone('');
    setPatientAge('');
    setInitialNotes('');
    setVisitType('new');
    setNewEntryPriority(false);
    setTriageVitals(EMPTY_TRIAGE_VITALS);
    setPaymentMode('full');
    setCustomTotalFee('');
    setInitialPaidInput('');
    setInstallmentNote('');
    setActiveFilter('active');
  };

  // تسجيل عودة المراجع من (المختبر / الأشعة / الصيدلية) بدون كشفية إضافية مع الحفاظ على إيراده السابق
  const handleProcessReturningPatient = (
    item: ExtendedQueueItem,
    callDirectly: boolean
  ) => {
    const dest: ExternalDestination = item.sentDestination || 'lab';
    const mappedVisitType = DESTINATION_RETURN_VISIT_TYPE[dest];
    const grantPriority = Boolean(prioritySelections[item.id]);

    const updatedItem: ExtendedQueueItem = {
      ...item,
      visitType: mappedVisitType,
      status: callDirectly ? 'in-progress' : 'waiting',
      isFreeReentry: true,
      hasPriority: grantPriority,
    };

    const nextQueue = typedQueue.map((q) =>
      q.id === item.id ? updatedItem : q
    );
    onUpdateQueue(nextQueue);
    setReturningSearchQuery('');
    setActiveFilter('active');

    if (callDirectly) {
      onSelectPatientForDoctor(updatedItem);
    }
  };

  // تسديد المبلغ المتبقي (القسط) بنقرة واحدة
  const handleSettleRemainingInstallment = (id: string) => {
    onUpdateQueue(
      typedQueue.map((q) => {
        if (q.id !== id) return q;
        const total =
          q.totalAgreedFee !== undefined
            ? Number(q.totalAgreedFee)
            : Number(q.feeAmount) || 0;
        return {
          ...q,
          feeAmount: total,
          paidAmount: total,
          installmentNote: 'مسدد بالكامل',
        };
      })
    );
  };

  // تبديل الأولوية لأي مراجع في قائمة الانتظار
  const handleToggleItemPriority = (id: string) => {
    onUpdateQueue(
      typedQueue.map((q) =>
        q.id === id ? { ...q, hasPriority: !q.hasPriority } : q
      )
    );
  };

  // إدخال المريض إلى الطبيب
  const handleCallToDoctor = (item: ExtendedQueueItem) => {
    const updatedItem: ExtendedQueueItem = {
      ...item,
      status: 'in-progress',
    };
    onUpdateQueue(
      typedQueue.map((q) => (q.id === item.id ? updatedItem : q))
    );
    onSelectPatientForDoctor(updatedItem);
  };

  // حذف أو إلغاء دور
  const handleRemoveItem = (id: string) => {
    onUpdateQueue(typedQueue.filter((q) => q.id !== id));
  };

  // إرسال رسالة تذكير بالدور عبر واتساب
  const handleSendWhatsAppTicket = (item: ExtendedQueueItem) => {
    const cleanPhone = (item.patientPhone || '').replace(/\D/g, '');
    if (!cleanPhone) return;

    const intlPhone = cleanPhone.startsWith('0')
      ? `964${cleanPhone.slice(1)}`
      : cleanPhone;

    const msg = `مرحباً ${item.patientName}، تم تثبيت حجزك في *${
      clinicSettings.clinicName || 'العيادة'
    }*.\nنوع الزيارة: *${
      VISIT_TYPE_LABELS[item.visitType] || 'كشف'
    }*\nرقم الدور: *#${item.ticketNumber}*\nالوقت المتوقع للدخول: *${
      item.expectedTimeFormatted
    }*`;

    window.open(
      `https://wa.me/${intlPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  // تصفية وترتيب قائمة الطابور العام
  const filteredQueue = useMemo(() => {
    return typedQueue
      .filter((item) => {
        if (activeFilter === 'awaiting-labs') {
          return item.status === 'awaiting-labs';
        }
        if (activeFilter === 'completed') {
          return item.status === 'completed';
        }
        return (
          item.status !== 'awaiting-labs' &&
          item.status !== 'completed' &&
          item.status !== 'cancelled'
        );
      })
      .filter((item) => matchesPatientQuery(item, searchQuery))
      .sort((a, b) => {
        if (a.status === 'in-progress' && b.status !== 'in-progress') return -1;
        if (b.status === 'in-progress' && a.status !== 'in-progress') return 1;
        if (a.hasPriority && !b.hasPriority) return -1;
        if (b.hasPriority && !a.hasPriority) return 1;
        return a.ticketNumber - b.ticketNumber;
      });
  }, [typedQueue, activeFilter, searchQuery]);

  const renderDestinationIcon = (dest?: ExternalDestination) => {
    if (dest === 'pharmacy')
      return <Pill className="h-3.5 w-3.5 text-emerald-600" />;
    if (dest === 'radiology')
      return <ScanLine className="h-3.5 w-3.5 text-sky-600" />;
    return <FlaskConical className="h-3.5 w-3.5 text-amber-600" />;
  };

  return (
    <div className="relative z-10 mx-auto max-w-5xl space-y-5 pb-16">
      {/* ===================================================================== */}
      {/* 0. شريط حالة الاستقبال والمزامنة الأوفلاين (Offline Sync Status)       */}
      {/* ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/85 bg-white/95 px-4 py-2.5 shadow-2xs backdrop-blur-xs">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: accentHex }}
          />
          <span className="text-xs font-extrabold text-slate-900">
            مكتب الاستقبال وإدارة الطابور —{' '}
            {clinicSettings.clinicName || 'Logos Clinic'}
          </span>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
            isOnline
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          {isOnline ? (
            <>
              <Cloud className="h-3.5 w-3.5 text-emerald-600" />
              <span>متصل • مزامنة فورية</span>
            </>
          ) : (
            <>
              <CloudOff className="h-3.5 w-3.5 text-amber-600" />
              <span>وضع الأوفلاين • محفوظ محلياً بأمان</span>
            </>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 1. بطاقات الإحصاء الفورية (Minimal KPI Strip)                         */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="minimal-card p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">في الانتظار</span>
            <Users className="h-4 w-4" style={{ color: accentHex }} />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {stats.waitingCount}
          </p>
        </div>

        <div className="minimal-card p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">مختبر / أشعة / صيدلية</span>
            <FlaskConical className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {stats.sentOutCount}
          </p>
        </div>

        <div className="minimal-card p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">مكتمل اليوم</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {stats.completedCount}
          </p>
        </div>

        <div className="minimal-card p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">الإيراد المحصّل</span>
            <Wallet className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 text-xl font-black text-slate-900">
            {stats.collectedRevenue.toLocaleString('ar-IQ')}{' '}
            <span className="text-xs font-bold text-slate-400">د.ع</span>
          </p>
          {stats.pendingInstallments > 0 && (
            <p className="mt-0.5 text-[10px] font-bold text-amber-700">
              متبقي أقساط: {stats.pendingInstallments.toLocaleString('ar-IQ')} د.ع
            </p>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. استقبال مراجع عائد (بحث فوري بالاسم الأول أو الثاني بدون كشفية)    */}
      {/* ===================================================================== */}
      <div className="minimal-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4" style={{ color: accentHex }} />
            <h2 className="text-sm font-extrabold text-slate-900">
              تسجيل دخول مراجع عائد (من المختبر / الأشعة / الصيدلية)
            </h2>
          </div>
          {stats.sentOutCount > 0 && (
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
              {stats.sentOutCount} خارج العيادة حالياً
            </span>
          )}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={returningSearchQuery}
            onChange={(e) => setReturningSearchQuery(e.target.value)}
            placeholder="اكتب الاسم الأول أو الثاني للمراجع العائد ليظهر فوراً..."
            className="w-full py-2.5 pr-10 pl-4 text-xs font-bold"
          />
        </div>

        {returningSearchQuery.trim() && (
          <div className="mt-3 space-y-2">
            {matchingReturningPatients.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-3 text-center text-xs text-slate-400">
                لا يوجد مراجع مرسل للمختبر أو الأشعة أو الصيدلية يطابق &quot;
                {returningSearchQuery}&quot;.
              </p>
            ) : (
              matchingReturningPatients.map((item) => {
                const dest: ExternalDestination = item.sentDestination || 'lab';
                const isPriorityChecked = Boolean(prioritySelections[item.id]);

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="rounded-lg px-2 py-0.5 text-xs font-black text-white"
                          style={{ backgroundColor: accentHex }}
                        >
                          #{item.ticketNumber}
                        </span>
                        <span className="text-sm font-extrabold text-slate-900">
                          {item.patientName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                          {renderDestinationIcon(dest)}
                          <span>ذاهب إلى: {DESTINATION_LABELS[dest]}</span>
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                          عودة مجانية (0 د.ع)
                        </span>
                      </div>
                      {item.labOrderSummary && (
                        <p className="text-[11px] text-slate-500">
                          التفاصيل: {item.labOrderSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPrioritySelections((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          isPriorityChecked
                            ? 'border-amber-400 bg-amber-100 text-amber-950'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Zap
                          className={`h-3.5 w-3.5 ${
                            isPriorityChecked
                              ? 'text-amber-600'
                              : 'text-slate-400'
                          }`}
                        />
                        <span>
                          {isPriorityChecked ? 'أولوية مفعّلة' : 'منح أولوية'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleProcessReturningPatient(item, false)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>إعادة للطابور</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleProcessReturningPatient(item, true)
                        }
                        style={{ backgroundColor: accentHex }}
                        className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                      >
                        <ArrowLeftCircle className="h-3.5 w-3.5" />
                        <span>إدخال للطبيب</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 3. نموذج تسجيل مراجع جديد + الفرز الأولي + نظام الدفعات والأقساط      */}
      {/* ===================================================================== */}
      <form onSubmit={handleAddPatient} className="minimal-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4" style={{ color: accentHex }} />
            <h2 className="text-sm font-extrabold text-slate-900">
              تسجيل مراجع جديد في الطابور
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTriagePanel((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                showTriagePanel
                  ? 'border-teal-300 bg-teal-50 text-teal-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="h-3 w-3" style={{ color: accentHex }} />
              <span>فرز وعلامات حيوية</span>
              {showTriagePanel ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowPaymentPanel((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                showPaymentPanel || paymentMode === 'installment'
                  ? 'border-sky-300 bg-sky-50 text-sky-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Coins className="h-3 w-3 text-sky-700" />
              <span>الدفعات والأقساط</span>
              {showPaymentPanel ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setNewEntryPriority((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                newEntryPriority
                  ? 'border-amber-400 bg-amber-100 text-amber-950'
                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800'
              }`}
            >
              <Zap className="h-3 w-3" />
              <span>{newEntryPriority ? 'أولوية: نعم' : 'أولوية: لا'}</span>
            </button>

            <span className="text-xs font-bold text-slate-500">
              المستلم:{' '}
              <strong className="text-slate-900">
                {effectivePaidNow === 0
                  ? '0 د.ع'
                  : `${effectivePaidNow.toLocaleString('ar-IQ')} د.ع`}
              </strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <input
            type="text"
            required
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder="اسم المراجع الثلاثي *"
            className="px-3.5 py-2.5 text-xs font-bold sm:col-span-4"
          />

          <input
            type="tel"
            dir="ltr"
            value={patientPhone}
            onChange={(e) => setPatientPhone(e.target.value)}
            placeholder="رقم الهاتف (0770...)"
            className="px-3.5 py-2.5 text-left text-xs sm:col-span-3"
          />

          <input
            type="text"
            value={patientAge}
            onChange={(e) => setPatientAge(e.target.value)}
            placeholder="العمر (اختياري)"
            className="px-3.5 py-2.5 text-xs sm:col-span-2"
          />

          <select
            value={visitType}
            onChange={(e) => setVisitType(e.target.value as QueueVisitType)}
            className="px-3 py-2.5 text-xs font-bold sm:col-span-3"
          >
            <option value="new">كشف جديد</option>
            <option value="follow-up">مراجعة</option>
            <option value="lab-return">عودة لتفسير التحاليل</option>
            <option value="radiology-return">عودة لتفسير الأشعة / السونار</option>
            <option value="med-explanation">عودة لتفسير طريقة أخذ الأدوية</option>
            <option value="emergency">حالة مستعجلة</option>
          </select>
        </div>

        {/* لوحة الفرز الأولي والعلامات الحيوية الاختيارية */}
        {showTriagePanel && (
          <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:grid-cols-5">
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">
                الضغط (BP)
              </label>
              <input
                type="text"
                dir="ltr"
                value={triageVitals.bp}
                onChange={(e) =>
                  setTriageVitals({ ...triageVitals, bp: e.target.value })
                }
                placeholder="120/80"
                className="w-full px-2.5 py-1.5 text-left text-xs font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">
                النبض (HR)
              </label>
              <input
                type="text"
                dir="ltr"
                value={triageVitals.hr}
                onChange={(e) =>
                  setTriageVitals({ ...triageVitals, hr: e.target.value })
                }
                placeholder="78 bpm"
                className="w-full px-2.5 py-1.5 text-left text-xs font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">
                الحرارة (Temp)
              </label>
              <input
                type="text"
                dir="ltr"
                value={triageVitals.temp}
                onChange={(e) =>
                  setTriageVitals({ ...triageVitals, temp: e.target.value })
                }
                placeholder="37.0 °C"
                className="w-full px-2.5 py-1.5 text-left text-xs font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">
                الأكسجة (SpO2)
              </label>
              <input
                type="text"
                dir="ltr"
                value={triageVitals.spo2}
                onChange={(e) =>
                  setTriageVitals({ ...triageVitals, spo2: e.target.value })
                }
                placeholder="98%"
                className="w-full px-2.5 py-1.5 text-left text-xs font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">
                الوزن (kg)
              </label>
              <input
                type="text"
                dir="ltr"
                value={triageVitals.weight}
                onChange={(e) =>
                  setTriageVitals({ ...triageVitals, weight: e.target.value })
                }
                placeholder="70"
                className="w-full px-2.5 py-1.5 text-left text-xs font-semibold"
              />
            </div>
          </div>
        )}

        {/* لوحة الدفعات والأقساط */}
        {showPaymentPanel && (
          <div className="mt-3 space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaymentMode('full')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    paymentMode === 'full'
                      ? 'text-white shadow-2xs'
                      : 'bg-white text-slate-600'
                  }`}
                  style={
                    paymentMode === 'full'
                      ? { backgroundColor: accentHex }
                      : undefined
                  }
                >
                  دفع كامل
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode('installment')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    paymentMode === 'installment'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'bg-white text-slate-600'
                  }`}
                >
                  دفعة جزئية / تقسيط
                </button>
              </div>

              {remainingBalancePreview > 0 && (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-extrabold text-amber-950">
                  المتبقي بذمة المراجع:{' '}
                  {remainingBalancePreview.toLocaleString('ar-IQ')} د.ع
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-500">
                  إجمالي المبلغ المتفق عليه (د.ع)
                </label>
                <input
                  type="number"
                  min={0}
                  value={customTotalFee}
                  onChange={(e) => setCustomTotalFee(e.target.value)}
                  placeholder={String(resolveDefaultFee(visitType))}
                  className="w-full px-3 py-1.5 text-xs font-bold"
                />
              </div>

              {paymentMode === 'installment' && (
                <>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-slate-500">
                      المبلغ المدفوع حالياً (د.ع)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={initialPaidInput}
                      onChange={(e) => setInitialPaidInput(e.target.value)}
                      placeholder="مثال: 25000"
                      className="w-full px-3 py-1.5 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-slate-500">
                      ملاحظة القسط القادم
                    </label>
                    <input
                      type="text"
                      value={installmentNote}
                      onChange={(e) => setInstallmentNote(e.target.value)}
                      placeholder="مثال: يسدد الباقي الجلسة القادمة"
                      className="w-full px-3 py-1.5 text-xs"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={initialNotes}
            onChange={(e) => setInitialNotes(e.target.value)}
            placeholder="ملاحظة مبدئية للطبيب (اختياري)..."
            className="flex-1 px-3.5 py-2 text-xs"
          />

          <button
            type="submit"
            style={{ backgroundColor: accentHex }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة للطابور</span>
          </button>
        </div>
      </form>

      {/* ===================================================================== */}
      {/* 4. قائمة الطابور التفاعلية وتصفية الحالات                            */}
      {/* ===================================================================== */}
      <div className="minimal-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {/* أزرار التصفية */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setActiveFilter('active')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeFilter === 'active'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              قائمة الانتظار ({stats.waitingCount})
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter('awaiting-labs')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeFilter === 'awaiting-labs'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>خارج العيادة ({stats.sentOutCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter('completed')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeFilter === 'completed'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              المكتملة ({stats.completedCount})
            </button>
          </div>

          {/* مربع البحث السريع */}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم أو رقم الدور..."
              className="w-full py-2 pr-8 pl-3 text-xs"
            />
          </div>
        </div>

        {/* بطاقات المراجعين */}
        {filteredQueue.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
            لا يوجد مراجعون في هذا القسم حالياً.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredQueue.map((item) => {
              const isInProgress = item.status === 'in-progress';
              const isSentOut = item.status === 'awaiting-labs';
              const dest: ExternalDestination = item.sentDestination || 'lab';

              const totalFee =
                item.totalAgreedFee !== undefined
                  ? Number(item.totalAgreedFee)
                  : Number(item.feeAmount) || 0;
              const paidFee =
                item.paidAmount !== undefined
                  ? Number(item.paidAmount)
                  : Number(item.feeAmount) || 0;
              const remainingFee = Math.max(0, totalFee - paidFee);

              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition sm:flex-row sm:items-center ${
                    isInProgress
                      ? 'border-slate-900 bg-slate-50/90'
                      : item.hasPriority
                      ? 'border-amber-300/80 bg-amber-50/25'
                      : 'border-slate-200/85 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black text-white"
                      style={{ backgroundColor: accentHex }}
                    >
                      #{item.ticketNumber}
                    </span>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          {item.patientName}
                        </span>

                        {isInProgress && (
                          <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                            عند الطبيب حالياً
                          </span>
                        )}

                        {item.hasPriority && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                            <Zap className="h-3 w-3" />
                            <span>أولوية</span>
                          </span>
                        )}

                        {isSentOut ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-800">
                            {renderDestinationIcon(dest)}
                            <span>ذاهب إلى: {DESTINATION_LABELS[dest]}</span>
                          </span>
                        ) : (
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                            {VISIT_TYPE_LABELS[item.visitType] || 'كشف'}
                          </span>
                        )}

                        {remainingFee > 0 && (
                          <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                            متبقي قسط: {remainingFee.toLocaleString('ar-IQ')} د.ع
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        {item.patientPhone && (
                          <span
                            dir="ltr"
                            className="inline-flex items-center gap-1"
                          >
                            <Phone className="h-3 w-3" />
                            {item.patientPhone}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          الموعد المتوقع: {item.expectedTimeFormatted}
                        </span>
                        <span>
                          المدفوع:{' '}
                          {item.isFreeReentry && paidFee === 0
                            ? 'عودة مجانية (0 د.ع)'
                            : `${paidFee.toLocaleString('ar-IQ')} د.ع`}
                        </span>
                      </div>

                      {item.labOrderSummary && (
                        <p className="mt-1 text-[11px] font-semibold text-slate-600">
                          {item.labOrderSummary}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* أزرار التحكم بالحالة */}
                  <div className="flex flex-wrap items-center gap-2">
                    {remainingFee > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSettleRemainingInstallment(item.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        <span>تسديد المتبقي</span>
                      </button>
                    )}

                    {item.patientPhone && (
                      <button
                        type="button"
                        onClick={() => handleSendWhatsAppTicket(item)}
                        title="إرسال رقم الدور عبر واتساب"
                        className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 transition hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </button>
                    )}

                    {item.status !== 'completed' && !isSentOut && (
                      <button
                        type="button"
                        onClick={() => handleToggleItemPriority(item.id)}
                        title="تفعيل أو إلغاء الأولوية لهذا المراجع"
                        className={`rounded-xl border p-2 transition ${
                          item.hasPriority
                            ? 'border-amber-300 bg-amber-100 text-amber-800'
                            : 'border-slate-200 bg-slate-50 text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        <Zap className="h-4 w-4" />
                      </button>
                    )}

                    {isSentOut ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleProcessReturningPatient(item, false)
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>إعادة للطابور (0 د.ع)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleProcessReturningPatient(item, true)
                          }
                          style={{ backgroundColor: accentHex }}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-95"
                        >
                          <ArrowLeftCircle className="h-3.5 w-3.5" />
                          <span>إدخال للطبيب فوراً</span>
                        </button>
                      </>
                    ) : (
                      item.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleCallToDoctor(item)}
                          style={{ backgroundColor: accentHex }}
                          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                        >
                          <ArrowLeftCircle className="h-3.5 w-3.5" />
                          <span>إدخال للطبيب</span>
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      title="إزالة من القائمة"
                      className="rounded-xl p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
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
