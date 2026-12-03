'use client';

import React, { useState, useMemo } from 'react';
import {
  UserPlus,
  Search,
  Phone,
  Clock,
  CheckCircle2,
  Stethoscope,
  FlaskConical,
  RefreshCw,
  Trash2,
  Play,
  Users,
  MessageSquare,
  BellRing,
  TimerReset,
  KeyRound,
  Copy,
  Check,
  Send,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  VisitKind,
  QueueStatus,
  QueueItem,
} from '@/types/logos';
import { searchClinicalCatalog } from '@/data/catalogExpansion';
import {
  issueReceptionInviteToken,
  getStoredLicenseSession,
} from '@/lib/license-guard';

interface ClinicBookingDeskProps {
  clinicSettings: ClinicSettings;
  patients: PatientRecord[];
  visits: ClinicalVisit[];
  onRegisterVisit: (patient: PatientRecord, visit: ClinicalVisit) => void;
  onUpdateVisitStatus: (visitId: string, status: QueueStatus) => void;
  onOpenConsultation: (visit: ClinicalVisit) => void;
  onDeleteVisit: (visitId: string) => void;
}

export function ClinicBookingDesk({
  clinicSettings,
  patients,
  visits,
  onRegisterVisit,
  onUpdateVisitStatus,
  onOpenConsultation,
  onDeleteVisit,
}: ClinicBookingDeskProps) {
  const isArabic = (clinicSettings.language || 'ar') === 'ar';

  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [phone, setPhone] = useState('');
  const [visitKind, setVisitKind] = useState<VisitKind>('consultation');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [complaintFocused, setComplaintFocused] = useState(false);
  const [searchQueue, setSearchQueue] = useState('');
  const [selectedExistingPatientId, setSelectedExistingPatientId] = useState<
    string | null
  >(null);

  const [generatedInvite, setGeneratedInvite] = useState<string>('');
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [waBusy, setWaBusy] = useState(false);
  const [waStatusBanner, setWaStatusBanner] = useState<string | null>(null);
  const [showWaSimulator, setShowWaSimulator] = useState(false);
  const [simPhone, setSimPhone] = useState('9647712345678');
  const [simMessage, setSimMessage] = useState('حجز موعد جديد');
  const [simReply, setSimReply] = useState<string | null>(null);

  const matchingPatients = useMemo(() => {
    const q = fullName.trim().toLowerCase();
    if (q.length < 2) return [];
    return patients
      .filter(
        (p) => p.fullName.toLowerCase().includes(q) || p.phone.includes(q)
      )
      .slice(0, 5);
  }, [fullName, patients]);

  const complaintSuggestions = useMemo(() => {
    if (!complaintFocused || chiefComplaint.trim().length < 2) return [];
    return searchClinicalCatalog({
      query: chiefComplaint,
      category: 'complaint',
      specialtyId: clinicSettings.specialtyId,
      limit: 6,
    });
  }, [complaintFocused, chiefComplaint, clinicSettings.specialtyId]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayVisits = useMemo(() => {
    const q = searchQueue.trim().toLowerCase();
    return visits
      .filter((v) => v.visitDate === todayStr)
      .filter(
        (v) =>
          !q ||
          v.patientName.toLowerCase().includes(q) ||
          v.patientPhone.includes(q) ||
          String(v.queueNumber).includes(q)
      )
      .sort((a, b) => a.queueNumber - b.queueNumber);
  }, [visits, todayStr, searchQueue]);

  const receptionStats = useMemo(() => {
    const countable = todayVisits.filter(
      (v) => v.visitKind !== 'lab_radiology_only'
    );
    const waiting = todayVisits.filter((v) => v.status === 'waiting').length;
    const totalCollected = countable.reduce(
      (sum, v) => sum + Number(v.feeCharged || 0),
      0
    );
    return {
      countableCount: countable.length,
      waitingCount: waiting,
      totalCollected,
    };
  }, [todayVisits]);

  const mapVisitsToQueueItems = (): QueueItem[] => {
    const license = getStoredLicenseSession();
    const clinicId = license?.clinicId || 'clinic-main-01';
    const slotDuration = clinicSettings.slotDurationMinutes || 15;

    return todayVisits.map((v, index) => {
      const waitMins = index * slotDuration;
      const expectedDate = new Date(Date.now() + waitMins * 60_000);
      const formattedTime = `${16 + Math.floor(waitMins / 60)}:${String(
        waitMins % 60
      ).padStart(2, '0')}`;

      return {
        id: v.id,
        clinicId,
        ticketNumber: v.queueNumber,
        queueNumber: v.queueNumber,
        patientId: v.patientId,
        patientName: v.patientName,
        patientPhone: v.patientPhone,
        age: String(v.patientAge),
        patientAge: v.patientAge,
        patientGender: v.patientGender,
        visitType:
          v.visitKind === 'follow_up'
            ? 'follow-up'
            : v.visitKind === 'lab_radiology_only'
            ? 'lab-return'
            : 'new',
        visitKind: v.visitKind,
        status:
          v.status === 'completed'
            ? 'completed'
            : v.status === 'in_consultation'
            ? 'in-progress'
            : 'waiting',
        feeAmount: Number(v.feeCharged || 0),
        bookedAt: v.createdAt,
        scheduledTime: formattedTime,
        expectedStartTime: expectedDate.toISOString(),
        expectedTimeFormatted: formattedTime,
        estimatedWaitMinutes: waitMins,
        source: 'reception',
        notes: v.chiefComplaint,
      };
    });
  };

  const handleWhatsAppAction = async (
    action: 'run-sweep' | 'delay-shift' | 'simulate-inbound',
    extraPayload: Record<string, unknown> = {}
  ) => {
    setWaBusy(true);
    setWaStatusBanner(null);
    try {
      const license = getStoredLicenseSession();
      const res = await fetch('/api/whatsapp-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          clinicId: license?.clinicId || 'clinic-main-01',
          queue: mapVisitsToQueueItems(),
          ...extraPayload,
        }),
      });
      const data = await res.json();
      if (!data?.ok) {
        setWaStatusBanner(
          isArabic
            ? 'تعذر تنفيذ إجراء واتساب حالياً.'
            : 'WhatsApp action failed.'
        );
        return;
      }

      if (action === 'run-sweep') {
        setWaStatusBanner(
          isArabic
            ? `تم فحص الطابور: أُرسل ${data.remindedCount || 0} تذكير واتساب وتم استبدال ${data.autoReplacedCount || 0} متغيبين.`
            : `Sweep completed: ${data.remindedCount || 0} reminders sent, ${data.autoReplacedCount || 0} replaced.`
        );
      } else if (action === 'delay-shift') {
        setWaStatusBanner(
          isArabic
            ? `تمت إزاحة مواعيد الطابور (+${extraPayload.shiftMinutes || 15} دقيقة) وإرسال إشعارات واتساب للمراجعين.`
            : `Queue shifted by +${extraPayload.shiftMinutes || 15} mins and patients notified.`
        );
      } else if (action === 'simulate-inbound') {
        const firstReply =
          data.outboundActions?.[0]?.text ||
          data.outboundActions?.[0]?.messageText ||
          (isArabic
            ? 'تم استلام رسالة الحجز وتحديث قائمة الانتظار.'
            : 'Inbound booking message processed.');
        setSimReply(firstReply);
      }
    } catch {
      setWaStatusBanner(
        isArabic
          ? 'خطأ في الاتصال بخادم حجوزات واتساب.'
          : 'Network error connecting to WhatsApp booking API.'
      );
    } finally {
      setWaBusy(false);
    }
  };

  const handleSelectExistingPatient = (pat: PatientRecord) => {
    setSelectedExistingPatientId(pat.id);
    setFullName(pat.fullName);
    setAge(String(pat.age));
    setGender(pat.gender);
    setPhone(pat.phone);
  };

  const handleCreateBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;

    const nowIso = new Date().toISOString();
    const existing = selectedExistingPatientId
      ? patients.find((p) => p.id === selectedExistingPatientId)
      : patients.find(
          (p) =>
            p.fullName.trim().toLowerCase() === fullName.trim().toLowerCase() &&
            (!phone || p.phone === phone.trim())
        );

    const patientObj: PatientRecord = existing || {
      id: `pat-${Date.now()}`,
      fileNumber: `LC-${1001 + patients.length}`,
      fullName: fullName.trim(),
      age: Math.max(0, Number(age) || 25),
      ageUnit: 'years',
      gender,
      phone: phone.trim() || '07700000000',
      allergies: [],
      chronicDiseases: [],
      pastSurgeries: [],
      currentMedications: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextQueueNum =
      todayVisits.length > 0
        ? Math.max(...todayVisits.map((v) => v.queueNumber)) + 1
        : 1;

    const resolvedFee =
      visitKind === 'lab_radiology_only'
        ? undefined
        : visitKind === 'follow_up'
        ? 0
        : Math.max(0, Number(clinicSettings.consultationFee) || 0);

    const newVisit: ClinicalVisit = {
      id: `vis-${Date.now()}`,
      patientId: patientObj.id,
      patientName: patientObj.fullName,
      patientAge: patientObj.age,
      patientGender: patientObj.gender,
      patientPhone: patientObj.phone,
      specialtyId: clinicSettings.specialtyId,
      visitKind,
      queueNumber: nextQueueNum,
      status: 'waiting',
      visitDate: todayStr,
      feeCharged: resolvedFee,
      chiefComplaint: chiefComplaint.trim(),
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

    onRegisterVisit(patientObj, newVisit);

    setSelectedExistingPatientId(null);
    setFullName('');
    setAge('');
    setPhone('');
    setChiefComplaint('');
    setVisitKind('consultation');
  };

  const handleGenerateInvite = () => {
    const license = getStoredLicenseSession();
    const invite = issueReceptionInviteToken({
      clinicId: license?.clinicId || 'CLN-MAIN-01',
      clinicName: clinicSettings.clinicName,
      doctorName: clinicSettings.doctorName,
      validHours: 72,
    });
    setGeneratedInvite(invite.inviteCode);
    setCopiedInvite(false);
  };

  const currencyLabel = clinicSettings.currency === 'USD' ? '$' : 'د.ع';

  return (
    <div className="space-y-4">
      {/* Top WhatsApp & Receptionist Access Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-3.5 shadow-clinical">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={waBusy}
            onClick={() => handleWhatsAppAction('run-sweep')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            <BellRing className="h-3.5 w-3.5" />
            <span>
              {isArabic
                ? 'إرسال تذكيرات واتساب التلقائية'
                : 'Send WhatsApp Reminders'}
            </span>
          </button>

          <button
            type="button"
            disabled={waBusy}
            onClick={() =>
              handleWhatsAppAction('delay-shift', {
                shiftMinutes: 15,
                notifyPatients: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600"
          >
            <TimerReset className="h-3.5 w-3.5 text-amber-500" />
            <span>
              {isArabic ? 'إزاحة المواعيد +15 د' : 'Shift Queue +15m'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowWaSimulator((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600"
          >
            <MessageSquare className="h-3.5 w-3.5 text-teal-600" />
            <span>
              {isArabic ? 'محاكي حجز واتساب' : 'WhatsApp Simulator'}
            </span>
          </button>
        </div>

        {/* Secretary Invite Code Issuer */}
        <div className="flex flex-wrap items-center gap-2">
          {generatedInvite ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-teal-600/30 bg-teal-600/10 px-3 py-1.5 text-xs font-bold text-teal-700 dark:text-teal-300">
              <span dir="ltr" className="font-mono">
                {generatedInvite}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(generatedInvite).catch(() => {});
                  setCopiedInvite(true);
                }}
                className="rounded-md bg-teal-600 px-2 py-0.5 text-[11px] text-white"
              >
                {copiedInvite ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGenerateInvite}
              className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600"
            >
              <KeyRound className="h-3.5 w-3.5 text-teal-600" />
              <span>
                {isArabic
                  ? 'إصدار رمز دخول للسكرتير'
                  : 'Issue Secretary Invite'}
              </span>
            </button>
          )}
        </div>
      </div>

      {waStatusBanner && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {waStatusBanner}
        </div>
      )}

      {showWaSimulator && (
        <div className="space-y-3 rounded-2xl border border-teal-600/30 bg-clinic-card p-4 shadow-clinical">
          <div className="text-xs font-extrabold text-clinic-ink">
            {isArabic
              ? 'محاكي استقبال رسائل واتساب الفورية للمرضى'
              : 'Live Patient WhatsApp Inbound Simulator'}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              dir="ltr"
              value={simPhone}
              onChange={(e) => setSimPhone(e.target.value)}
              placeholder="96477..."
              className="logos-input w-44 font-mono text-xs"
            />
            <input
              type="text"
              value={simMessage}
              onChange={(e) => setSimMessage(e.target.value)}
              placeholder={
                isArabic
                  ? 'اكتب رسالة المريض (مثل: حجز، تأكيد، إلغاء)...'
                  : 'Patient message...'
              }
              className="logos-input flex-1 text-xs"
            />
            <button
              type="button"
              disabled={waBusy}
              onClick={() =>
                handleWhatsAppAction('simulate-inbound', {
                  phone: simPhone,
                  text: simMessage,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{isArabic ? 'إرسال' : 'Send'}</span>
            </button>
          </div>
          {simReply && (
            <div className="rounded-xl border border-clinic-border bg-clinic-subtle/70 p-3 text-xs text-clinic-ink">
              <strong className="text-teal-600">
                {isArabic ? 'رد النظام الآلي: ' : 'Bot Reply: '}
              </strong>
              {simReply}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Right Column: Quick Reception Registration */}
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical lg:col-span-5">
          <div className="mb-4 flex items-center justify-between border-b border-clinic-border pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600/10 text-teal-600">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-clinic-ink">
                  {isArabic
                    ? 'تسجيل مراجع جديد في قائمة الانتظار'
                    : 'Register New Patient in Queue'}
                </h2>
                <p className="text-[11px] font-semibold text-teal-600">
                  {isArabic
                    ? `الكشفية الواحدة الموحدة: ${clinicSettings.consultationFee.toLocaleString()} ${currencyLabel}`
                    : `Unified Consultation Fee: ${clinicSettings.consultationFee.toLocaleString()} ${currencyLabel}`}
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleCreateBooking} className="space-y-3.5">
            <div className="relative">
              <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                {isArabic ? 'اسم المراجع الثلاثي *' : 'Patient Full Name *'}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setSelectedExistingPatientId(null);
                }}
                placeholder={
                  isArabic ? 'اكتب اسم المراجع...' : 'Enter patient name...'
                }
                className="logos-input w-full"
              />

              {matchingPatients.length > 0 && !selectedExistingPatientId && (
                <div className="mt-1 rounded-xl border border-teal-600/30 bg-teal-600/5 p-2 text-xs">
                  <div className="mb-1 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                    {isArabic
                      ? 'ملفات مطابقة مسجلة مسبقاً (انقر للاستدعاء):'
                      : 'Existing matching records:'}
                  </div>
                  {matchingPatients.map((mp) => (
                    <button
                      key={mp.id}
                      type="button"
                      onClick={() => handleSelectExistingPatient(mp)}
                      className="mb-1 flex w-full items-center justify-between rounded-lg bg-clinic-card px-2.5 py-1.5 text-start hover:bg-teal-600/10"
                    >
                      <span className="font-bold text-clinic-ink">
                        {mp.fullName}
                      </span>
                      <span className="text-[11px] text-clinic-secondary">
                        {mp.age} {isArabic ? 'سنة' : 'y'} • {mp.phone}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                  {isArabic ? 'العمر' : 'Age'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="30"
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                  {isArabic ? 'الجنس' : 'Gender'}
                </label>
                <select
                  value={gender}
                  onChange={(e) =>
                    setGender(e.target.value as 'male' | 'female')
                  }
                  className="logos-input w-full"
                >
                  <option value="male">{isArabic ? 'ذكر' : 'Male'}</option>
                  <option value="female">{isArabic ? 'أنثى' : 'Female'}</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                  {isArabic ? 'رقم الهاتف' : 'Phone'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0770..."
                  className="logos-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-clinic-secondary">
                {isArabic ? 'تصنيف الزيارة' : 'Visit Category'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setVisitKind('consultation')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                    visitKind === 'consultation'
                      ? 'border-teal-600 bg-teal-600/10 text-teal-700 dark:text-teal-300'
                      : 'border-clinic-border bg-clinic-subtle/50 text-clinic-secondary hover:text-clinic-ink'
                  }`}
                >
                  <Stethoscope className="h-4 w-4 text-teal-600" />
                  <span>{isArabic ? 'كشفية عيادة' : 'Consultation'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setVisitKind('follow_up')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                    visitKind === 'follow_up'
                      ? 'border-sky-600 bg-sky-600/10 text-sky-700 dark:text-sky-300'
                      : 'border-clinic-border bg-clinic-subtle/50 text-clinic-secondary hover:text-clinic-ink'
                  }`}
                >
                  <RefreshCw className="h-4 w-4 text-sky-600" />
                  <span>{isArabic ? 'مراجعة' : 'Follow-Up'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setVisitKind('lab_radiology_only')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                    visitKind === 'lab_radiology_only'
                      ? 'border-amber-600 bg-amber-600/10 text-amber-700 dark:text-amber-300'
                      : 'border-clinic-border bg-clinic-subtle/50 text-clinic-secondary hover:text-clinic-ink'
                  }`}
                >
                  <FlaskConical className="h-4 w-4 text-amber-600" />
                  <span>{isArabic ? 'تحليل / أشعة' : 'Lab / Scan'}</span>
                </button>
              </div>
            </div>

            {visitKind === 'consultation' && (
              <div className="flex items-center justify-between rounded-xl border border-teal-600/25 bg-teal-600/5 px-3.5 py-2.5 text-xs">
                <span className="font-bold text-clinic-ink">
                  {isArabic
                    ? 'الكشفية الواحدة الموحدة:'
                    : 'Unified Consultation Fee:'}
                </span>
                <span className="font-mono text-sm font-extrabold text-teal-600">
                  {clinicSettings.consultationFee.toLocaleString()}{' '}
                  {currencyLabel}
                </span>
              </div>
            )}

            <div className="relative">
              <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                {isArabic
                  ? 'السبب / الشكوى الأولية (اختياري)'
                  : 'Chief Complaint (Optional)'}
              </label>
              <input
                type="text"
                value={chiefComplaint}
                onFocus={() => setComplaintFocused(true)}
                onBlur={() => setTimeout(() => setComplaintFocused(false), 180)}
                onChange={(e) => {
                  setComplaintFocused(true);
                  setChiefComplaint(e.target.value);
                }}
                placeholder={
                  isArabic
                    ? 'اكتب أول حرفين للاختيار السريع...'
                    : 'Type to search complaints...'
                }
                className="logos-input w-full"
              />
              {complaintSuggestions.length > 0 && (
                <div className="absolute inset-x-0 z-20 mt-1 max-h-40 overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1 shadow-lg">
                  {complaintSuggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setChiefComplaint(
                          isArabic ? item.labelAr : item.labelEn
                        );
                        setComplaintFocused(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-xs hover:bg-clinic-subtle"
                    >
                      <span className="font-semibold text-clinic-ink">
                        {isArabic ? item.labelAr : item.labelEn}
                      </span>
                      <span className="text-[10px] text-clinic-muted">
                        {isArabic ? item.labelEn : item.labelAr}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
            >
              <UserPlus className="h-4 w-4" />
              <span>
                {isArabic ? 'إضافة إلى قائمة الانتظار' : 'Add to Clinic Queue'}
              </span>
            </button>
          </form>
        </div>

        {/* Left Column: Today's Live Queue Board */}
        <div className="flex flex-col rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-clinic-border pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-teal-600" />
              <h2 className="text-sm font-extrabold text-clinic-ink">
                {isArabic
                  ? `قائمة الانتظار اليومية (${todayStr})`
                  : `Today's Queue (${todayStr})`}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-clinic-subtle px-3 py-1 font-bold text-clinic-ink">
                {isArabic ? 'المراجعون:' : 'Patients:'}{' '}
                {receptionStats.countableCount}
              </span>
              <span className="rounded-full bg-amber-500/15 px-3 py-1 font-bold text-amber-700 dark:text-amber-300">
                {isArabic ? 'بالانتظار:' : 'Waiting:'}{' '}
                {receptionStats.waitingCount}
              </span>
              <span className="rounded-full bg-teal-600/15 px-3 py-1 font-bold text-teal-700 dark:text-teal-300">
                {isArabic ? 'محصّل الكشفيات:' : 'Collected:'}{' '}
                {receptionStats.totalCollected.toLocaleString()} {currencyLabel}
              </span>
            </div>
          </div>

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-clinic-muted" />
            <input
              type="text"
              value={searchQueue}
              onChange={(e) => setSearchQueue(e.target.value)}
              placeholder={
                isArabic
                  ? 'بحث سريع في قائمة اليوم بالاسم أو رقم الدور...'
                  : 'Search today queue by name or number...'
              }
              className="logos-input w-full ps-9 text-xs"
            />
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto">
            {todayVisits.length > 0 ? (
              todayVisits.map((v) => {
                const isLabOnly = v.visitKind === 'lab_radiology_only';
                return (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5 transition hover:border-teal-600/50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-sm font-black text-white">
                        {v.queueNumber}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-xs font-bold text-clinic-ink">
                            {v.patientName}
                          </h3>
                          <span className="text-[11px] text-clinic-secondary">
                            ({v.patientAge} {isArabic ? 'سنة' : 'y'} •{' '}
                            {v.patientGender === 'male'
                              ? isArabic
                                ? 'ذكر'
                                : 'M'
                              : isArabic
                              ? 'أنثى'
                              : 'F'}
                            )
                          </span>

                          {isLabOnly ? (
                            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                              {isArabic ? 'تحليل / أشعة فقط' : 'Lab / Scan'}
                            </span>
                          ) : v.visitKind === 'follow_up' ? (
                            <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                              {isArabic ? 'مراجعة' : 'Follow-up'}
                            </span>
                          ) : (
                            v.feeCharged !== undefined &&
                            v.feeCharged > 0 && (
                              <span className="rounded-md bg-teal-600/15 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                                {isArabic ? 'كشفية:' : 'Fee:'}{' '}
                                {v.feeCharged.toLocaleString()} {currencyLabel}
                              </span>
                            )
                          )}
                        </div>

                        <div className="mt-1 flex items-center gap-3 text-[11px] text-clinic-secondary">
                          <span className="inline-flex items-center gap-1" dir="ltr">
                            <Phone className="h-3 w-3" />
                            {v.patientPhone}
                          </span>
                          {v.chiefComplaint && (
                            <span className="max-w-[220px] truncate">
                              • {v.chiefComplaint}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {v.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{isArabic ? 'مكتملة' : 'Completed'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{isArabic ? 'بالانتظار' : 'Waiting'}</span>
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          onUpdateVisitStatus(v.id, 'in_consultation');
                          onOpenConsultation(v);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>
                          {isArabic ? 'دخول للطبيب' : 'Send to Doctor'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteVisit(v.id)}
                        className="rounded-xl border border-clinic-border bg-clinic-card p-2 text-clinic-secondary transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600"
                        title={isArabic ? 'إلغاء الحجز' : 'Cancel Booking'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-clinic-border py-14 text-center">
                <Users className="h-8 w-8 text-clinic-muted" />
                <p className="mt-2 text-xs font-semibold text-clinic-secondary">
                  {isArabic
                    ? 'لا يوجد مراجعون في قائمة الانتظار حالياً'
                    : 'No patients in today’s queue yet'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
