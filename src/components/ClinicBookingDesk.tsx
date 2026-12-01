'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftCircle,
  CheckCircle2,
  Clock,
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

const DESTINATION_RETURN_VISIT_TYPE: Record<ExternalDestination, QueueVisitType> = {
  lab: 'lab-return',
  radiology: 'radiology-return',
  pharmacy: 'med-explanation',
};

/**
 * تطبيع النص العربي لتسهيل البحث بالاسم الأول أو الثاني (أ/إ/آ -> ا ، ة -> ه ، ى -> ي)
 */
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
  accentHex = '#236B58',
}: ClinicBookingDeskProps) {
  // حقول تسجيل مراجع جديد
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [visitType, setVisitType] = useState<QueueVisitType>('new');
  const [newEntryPriority, setNewEntryPriority] = useState(false);
  const [initialNotes, setInitialNotes] = useState('');

  // البحث السريع عن مراجع عائد من المختبر / الأشعة / الصيدلية
  const [returningSearchQuery, setReturningSearchQuery] = useState('');
  const [prioritySelections, setPrioritySelections] = useState<Record<string, boolean>>({});

  // تصفية وبحث الطابور العام
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<QueueFilterTab>('active');

  // إحصائيات الطابور الفورية
  const stats = useMemo(() => {
    const waitingCount = queue.filter(
      (q) =>
        q.status === 'waiting' ||
        q.status === 'confirmed' ||
        q.status === 'awaiting-confirmation' ||
        q.status === 'in-progress'
    ).length;

    const sentOutCount = queue.filter((q) => q.status === 'awaiting-labs').length;
    const completedCount = queue.filter((q) => q.status === 'completed').length;
    const totalRevenue = queue
      .filter((q) => q.status !== 'cancelled')
      .reduce((sum, item) => sum + (Number(item.feeAmount) || 0), 0);

    return { waitingCount, sentOutCount, completedCount, totalRevenue };
  }, [queue]);

  // قائمة المراجعين المرسلين خارج العيادة والمطابقين لبحث السكرتير بالاسم الأول أو الثاني
  const matchingReturningPatients = useMemo(() => {
    const sentOutItems = queue.filter((q) => q.status === 'awaiting-labs');
    if (!returningSearchQuery.trim()) return [];
    return sentOutItems.filter((item) =>
      matchesPatientQuery(item, returningSearchQuery)
    );
  }, [queue, returningSearchQuery]);

  // حساب الكشفية حسب نوع الزيارة
  const resolveFeeAmount = (type: QueueVisitType): number => {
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

  // إضافة مراجع جديد إلى الطابور
  const handleAddPatient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    const maxTicket = queue.reduce(
      (max, item) => Math.max(max, item.ticketNumber || 0),
      0
    );
    const nextTicket = maxTicket + 1;
    const activeAhead = queue.filter(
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

    const newItem: QueueItem = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clinicId: clinicSettings.clinicId,
      ticketNumber: nextTicket,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      age: patientAge.trim() || undefined,
      visitType,
      status: 'waiting',
      feeAmount: resolveFeeAmount(visitType),
      isFreeReentry: isFreeReturn,
      hasPriority: newEntryPriority || visitType === 'emergency',
      bookedAt: new Date().toISOString(),
      expectedStartTime: expectedDate.toISOString(),
      expectedTimeFormatted,
      estimatedWaitMinutes: waitMinutes,
      source: 'reception',
      initialNotes: initialNotes.trim() || undefined,
    };

    onUpdateQueue([...queue, newItem]);

    setPatientName('');
    setPatientPhone('');
    setPatientAge('');
    setInitialNotes('');
    setVisitType('new');
    setNewEntryPriority(false);
    setActiveFilter('active');
  };

  // تسجيل عودة المراجع من (المختبر / مختبر الأشعة / الصيدلية) بدون كشفية ثانية ومع أولوية اختيارية
  const handleProcessReturningPatient = (
    item: QueueItem,
    callDirectly: boolean
  ) => {
    const dest: ExternalDestination = item.sentDestination || 'lab';
    const mappedVisitType = DESTINATION_RETURN_VISIT_TYPE[dest];
    const grantPriority = Boolean(prioritySelections[item.id]);

    const updatedItem: QueueItem = {
      ...item,
      visitType: mappedVisitType,
      status: callDirectly ? 'in-progress' : 'waiting',
      isFreeReentry: true,
      feeAmount: 0,
      hasPriority: grantPriority,
    };

    const nextQueue = queue.map((q) => (q.id === item.id ? updatedItem : q));
    onUpdateQueue(nextQueue);
    setReturningSearchQuery('');
    setActiveFilter('active');

    if (callDirectly) {
      onSelectPatientForDoctor(updatedItem);
    }
  };

  // تبديل الأولوية لأي مراجع في قائمة الانتظار بيد السكرتير
  const handleToggleItemPriority = (id: string) => {
    onUpdateQueue(
      queue.map((q) =>
        q.id === id ? { ...q, hasPriority: !q.hasPriority } : q
      )
    );
  };

  // إدخال المريض إلى الطبيب
  const handleCallToDoctor = (item: QueueItem) => {
    const updatedItem: QueueItem = {
      ...item,
      status: 'in-progress',
    };
    onUpdateQueue(queue.map((q) => (q.id === item.id ? updatedItem : q)));
    onSelectPatientForDoctor(updatedItem);
  };

  // حذف أو إلغاء دور
  const handleRemoveItem = (id: string) => {
    onUpdateQueue(queue.filter((q) => q.id !== id));
  };

  // إرسال رسالة تذكير بالدور عبر واتساب
  const handleSendWhatsAppTicket = (item: QueueItem) => {
    const cleanPhone = (item.patientPhone || '').replace(/\D/g, '');
    if (!cleanPhone) return;

    const intlPhone = cleanPhone.startsWith('0')
      ? `964${cleanPhone.slice(1)}`
      : cleanPhone;

    const msg = `مرحباً ${item.patientName}، تم تثبيت حجزك في *${
      clinicSettings.clinicName || 'العيادة'
    }*.\nنوع الزيارة: *${VISIT_TYPE_LABELS[item.visitType] || 'كشف'}*\nرقم الدور: *#${
      item.ticketNumber
    }*\nالوقت المتوقع للدخول: *${item.expectedTimeFormatted}*`;

    window.open(
      `https://wa.me/${intlPhone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  // تصفية وترتيب قائمة الطابور العام
  const filteredQueue = useMemo(() => {
    return queue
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
        // 1. المريض الموجود عند الطبيب حالياً
        if (a.status === 'in-progress' && b.status !== 'in-progress') return -1;
        if (b.status === 'in-progress' && a.status !== 'in-progress') return 1;
        // 2. الأولوية الاختيارية التي فعّلها السكرتير فقط
        if (a.hasPriority && !b.hasPriority) return -1;
        if (b.hasPriority && !a.hasPriority) return 1;
        // 3. تسلسل رقم الدور الطبيعي
        return a.ticketNumber - b.ticketNumber;
      });
  }, [queue, activeFilter, searchQuery]);

  const renderDestinationIcon = (dest?: ExternalDestination) => {
    if (dest === 'pharmacy') return <Pill className="h-3.5 w-3.5 text-emerald-600" />;
    if (dest === 'radiology') return <ScanLine className="h-3.5 w-3.5 text-indigo-600" />;
    return <FlaskConical className="h-3.5 w-3.5 text-amber-600" />;
  };

  return (
    <div className="relative z-10 mx-auto max-w-5xl space-y-5 pb-16">
      {/* ===================================================================== */}
      {/* 1. بطاقات الإحصاء الفورية (Minimal KPI Strip)                         */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200/90 bg-white/95 p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">في الانتظار</span>
            <Users className="h-4 w-4" style={{ color: accentHex }} />
          </div>
          <p className="mt-2 text-2xl font-black text-zinc-900 dark:text-zinc-50">
            {stats.waitingCount}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/90 bg-white/95 p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">مختبر / أشعة / صيدلية</span>
            <FlaskConical className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-zinc-900 dark:text-zinc-50">
            {stats.sentOutCount}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/90 bg-white/95 p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">مكتمل اليوم</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-zinc-900 dark:text-zinc-50">
            {stats.completedCount}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/90 bg-white/95 p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">إيراد الكشفيات</span>
            <Wallet className="h-4 w-4 text-zinc-500" />
          </div>
          <p className="mt-2 text-xl font-black text-zinc-900 dark:text-zinc-50">
            {stats.totalRevenue.toLocaleString('ar-IQ')}{' '}
            <span className="text-xs font-bold text-zinc-400">د.ع</span>
          </p>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. استقبال مراجع عائد (بحث فوري بالاسم الأول أو الثاني بدون كشفية)    */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white/95 p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4" style={{ color: accentHex }} />
            <h2 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
              تسجيل دخول مراجع عائد (من المختبر / الأشعة / الصيدلية)
            </h2>
          </div>
          {stats.sentOutCount > 0 && (
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
              {stats.sentOutCount} خارج العيادة حالياً
            </span>
          )}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={returningSearchQuery}
            onChange={(e) => setReturningSearchQuery(e.target.value)}
            placeholder="اكتب الاسم الأول أو الثاني للمراجع العائد ليظهر فوراً..."
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pr-10 pl-4 text-xs font-bold text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>

        {/* نتائج المطابقة الفورية للمراجعين العائدين */}
        {returningSearchQuery.trim() && (
          <div className="mt-3 space-y-2">
            {matchingReturningPatients.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 py-3 text-center text-xs text-zinc-400 dark:border-zinc-800">
                لا يوجد مراجع مرسل للمختبر أو الأشعة أو الصيدلية يطابق &quot;{returningSearchQuery}&quot;.
              </p>
            ) : (
              matchingReturningPatients.map((item) => {
                const dest: ExternalDestination = item.sentDestination || 'lab';
                const isPriorityChecked = Boolean(prioritySelections[item.id]);

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-300 bg-zinc-50/90 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/80 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="rounded-lg px-2 py-0.5 text-xs font-black text-white"
                          style={{ backgroundColor: accentHex }}
                        >
                          #{item.ticketNumber}
                        </span>
                        <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                          {item.patientName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                          {renderDestinationIcon(dest)}
                          <span>ذاهب إلى: {DESTINATION_LABELS[dest]}</span>
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          بدون كشفية ثانية (0 د.ع)
                        </span>
                      </div>
                      {item.labOrderSummary && (
                        <p className="text-[11px] text-zinc-500">
                          التفاصيل: {item.labOrderSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* خيار الأولوية الاختيارية بيد السكرتير */}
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
                            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
                        }`}
                      >
                        <Zap
                          className={`h-3.5 w-3.5 ${
                            isPriorityChecked ? 'text-amber-600' : 'text-zinc-400'
                          }`}
                        />
                        <span>{isPriorityChecked ? 'أولوية مفعّلة' : 'منح أولوية'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleProcessReturningPatient(item, false)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-bold text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>إعادة للطابور</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleProcessReturningPatient(item, true)}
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
      {/* 3. نموذج تسجيل مراجع جديد في الاستقبال                              */}
      {/* ===================================================================== */}
      <form
        onSubmit={handleAddPatient}
        className="rounded-2xl border border-zinc-200/90 bg-white/95 p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/95"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4" style={{ color: accentHex }} />
            <h2 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
              تسجيل مراجع جديد في الطابور
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setNewEntryPriority((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                newEntryPriority
                  ? 'border-amber-400 bg-amber-100 text-amber-950'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-500 hover:text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800'
              }`}
            >
              <Zap className="h-3 w-3" />
              <span>{newEntryPriority ? 'أولوية دخول: نعم' : 'أولوية دخول: لا'}</span>
            </button>

            <span className="text-xs font-bold text-zinc-500">
              الكشفية:{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {resolveFeeAmount(visitType) === 0
                  ? 'بدون رسوم (0 د.ع)'
                  : `${resolveFeeAmount(visitType).toLocaleString('ar-IQ')} د.ع`}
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
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-bold text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:col-span-4"
          />

          <input
            type="tel"
            dir="ltr"
            value={patientPhone}
            onChange={(e) => setPatientPhone(e.target.value)}
            placeholder="رقم الهاتف (0770...)"
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-left text-xs outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 sm:col-span-3"
          />

          <input
            type="text"
            value={patientAge}
            onChange={(e) => setPatientAge(e.target.value)}
            placeholder="العمر (اختياري)"
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 sm:col-span-2"
          />

          <select
            value={visitType}
            onChange={(e) => setVisitType(e.target.value as QueueVisitType)}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-bold text-zinc-800 outline-none transition focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:col-span-3"
          >
            <option value="new">كشف جديد</option>
            <option value="follow-up">مراجعة</option>
            <option value="lab-return">عودة لتفسير التحاليل</option>
            <option value="radiology-return">عودة لتفسير الأشعة / السونار</option>
            <option value="med-explanation">عودة لتفسير طريقة أخذ الأدوية</option>
            <option value="emergency">حالة مستعجلة</option>
          </select>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={initialNotes}
            onChange={(e) => setInitialNotes(e.target.value)}
            placeholder="ملاحظة مبدئية للطبيب (اختياري)..."
            className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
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
      <div className="rounded-2xl border border-zinc-200/90 bg-white/95 p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {/* أزرار التصفية */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setActiveFilter('active')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeFilter === 'active'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500 hover:text-zinc-800'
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
                  : 'text-zinc-500 hover:text-zinc-800'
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
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              المكتملة ({stats.completedCount})
            </button>
          </div>

          {/* مربع البحث السريع */}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم أو رقم الدور..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-8 pl-3 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
        </div>

        {/* بطاقات المراجعين */}
        {filteredQueue.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 py-10 text-center text-xs text-zinc-400 dark:border-zinc-800">
            لا يوجد مراجعون في هذا القسم حالياً.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredQueue.map((item) => {
              const isInProgress = item.status === 'in-progress';
              const isSentOut = item.status === 'awaiting-labs';
              const dest: ExternalDestination = item.sentDestination || 'lab';

              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition sm:flex-row sm:items-center ${
                    isInProgress
                      ? 'border-zinc-900 bg-zinc-50/90 dark:border-zinc-500 dark:bg-zinc-800/80'
                      : item.hasPriority
                      ? 'border-amber-300/80 bg-amber-50/25 dark:border-amber-800/50 dark:bg-amber-950/15'
                      : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950'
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
                        <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                          {item.patientName}
                        </span>

                        {isInProgress && (
                          <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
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
                          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                            {renderDestinationIcon(dest)}
                            <span>ذاهب إلى: {DESTINATION_LABELS[dest]}</span>
                          </span>
                        ) : (
                          <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[10px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {VISIT_TYPE_LABELS[item.visitType] || 'كشف'}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
                        {item.patientPhone && (
                          <span dir="ltr" className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {item.patientPhone}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          الموعد المتوقع: {item.expectedTimeFormatted}
                        </span>
                        <span>
                          الرسوم:{' '}
                          {item.feeAmount === 0
                            ? 'بدون رسوم'
                            : `${item.feeAmount.toLocaleString('ar-IQ')} د.ع`}
                        </span>
                      </div>

                      {item.labOrderSummary && (
                        <p className="mt-1 text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                          {item.labOrderSummary}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* أزرار التحكم بالحالة */}
                  <div className="flex flex-wrap items-center gap-2">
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

                    {/* زر تبديل الأولوية بيد السكرتير */}
                    {item.status !== 'completed' && !isSentOut && (
                      <button
                        type="button"
                        onClick={() => handleToggleItemPriority(item.id)}
                        title="تفعيل أو إلغاء الأولوية لهذا المراجع"
                        className={`rounded-xl border p-2 transition ${
                          item.hasPriority
                            ? 'border-amber-300 bg-amber-100 text-amber-800'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-400 hover:text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800'
                        }`}
                      >
                        <Zap className="h-4 w-4" />
                      </button>
                    )}

                    {isSentOut ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleProcessReturningPatient(item, false)}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-bold text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>إعادة للطابور (0 د.ع)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleProcessReturningPatient(item, true)}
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
                      className="rounded-xl p-2 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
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
