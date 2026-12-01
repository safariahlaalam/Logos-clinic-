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
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  VisitKind,
  QueueStatus,
} from '@/types/logos';
import { SmartAutocompleteInput } from '@/components/ui/SmartAutocompleteInput';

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
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [phone, setPhone] = useState('');
  const [visitKind, setVisitKind] = useState<VisitKind>('consultation');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [customFee, setCustomFee] = useState<string>(
    String(clinicSettings.consultationFee || 25000)
  );
  const [searchQueue, setSearchQueue] = useState('');
  const [selectedExistingPatientId, setSelectedExistingPatientId] = useState<string | null>(null);

  React.useEffect(() => {
    setCustomFee(String(clinicSettings.consultationFee || 25000));
  }, [clinicSettings.consultationFee]);

  const matchingPatients = useMemo(() => {
    const q = fullName.trim().toLowerCase();
    if (q.length < 2) return [];
    return patients
      .filter((p) => p.fullName.toLowerCase().includes(q) || p.phone.includes(q))
      .slice(0, 5);
  }, [fullName, patients]);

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

  // إحصاءات الاستقبال الدقيقة (تستبعد زيارات التحليل فقط من احتساب المراجعين الجدد)
  const receptionStats = useMemo(() => {
    const countable = todayVisits.filter((v) => v.visitKind !== 'lab_radiology_only');
    const waiting = todayVisits.filter((v) => v.status === 'waiting').length;
    const totalCollected = countable.reduce((sum, v) => sum + Number(v.feeCharged || 0), 0);
    return {
      countableCount: countable.length,
      waitingCount: waiting,
      totalCollected,
    };
  }, [todayVisits]);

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
      todayVisits.length > 0 ? Math.max(...todayVisits.map((v) => v.queueNumber)) + 1 : 1;

    // كشفية واحدة موحدة؛ أما زيارة التحليل/الأشعة فقط فلا تحمل كشفية ولا تُظهر 0 دينار
    const resolvedFee =
      visitKind === 'lab_radiology_only'
        ? undefined
        : visitKind === 'follow_up'
        ? 0
        : Math.max(0, Number(customFee) || clinicSettings.consultationFee);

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

    // Reset form
    setSelectedExistingPatientId(null);
    setFullName('');
    setAge('');
    setPhone('');
    setChiefComplaint('');
    setVisitKind('consultation');
    setCustomFee(String(clinicSettings.consultationFee || 25000));
  };

  const currencyLabel = clinicSettings.currency === 'USD' ? '$' : 'د.ع';

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Right Column: Quick Reception Registration (كشفية واحدة موحدة فقط) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600/10 text-teal-700">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">تسجيل مراجع جديد في قائمة الانتظار</h2>
              <p className="text-[11px] text-slate-500">
                الكشفية الموحدة المعتمدة: {clinicSettings.consultationFee.toLocaleString()} {currencyLabel}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleCreateBooking} className="space-y-3.5">
          {/* Patient Name with Instant Existing File Lookup */}
          <div className="relative">
            <label className="mb-1 block text-xs font-bold text-slate-700">
              اسم المراجع الثلاثي *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setSelectedExistingPatientId(null);
              }}
              placeholder="اكتب اسم المراجع..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
            />

            {matchingPatients.length > 0 && !selectedExistingPatientId && (
              <div className="mt-1 rounded-xl border border-teal-200 bg-teal-50/70 p-2 text-xs">
                <div className="mb-1 text-[10px] font-bold text-teal-800">
                  ملفات مطابقة مسجلة مسبقاً (انقر للاستدعاء):
                </div>
                {matchingPatients.map((mp) => (
                  <button
                    key={mp.id}
                    type="button"
                    onClick={() => handleSelectExistingPatient(mp)}
                    className="flex w-full items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-right hover:bg-teal-100/60"
                  >
                    <span className="font-bold text-slate-900">{mp.fullName}</span>
                    <span className="text-[11px] text-slate-500">
                      {mp.age} سنة • {mp.phone}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">العمر</label>
              <input
                type="number"
                min={0}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="30"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">الجنس</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'male' | 'female')}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold"
              >
                <option value="male">ذكر</option>
                <option value="female">أنثى</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">رقم الهاتف</label>
              <input
                type="text"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0770..."
                className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          {/* نوع الزيارة (كشفية موحدة / مراجعة مجانية / تحليل وأشعة فقط بدون كشفية) */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">تصنيف الزيارة</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setVisitKind('consultation')}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                  visitKind === 'consultation'
                    ? 'border-teal-600 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Stethoscope className="h-4 w-4 text-teal-600" />
                <span>كشفية عيادة</span>
              </button>

              <button
                type="button"
                onClick={() => setVisitKind('follow_up')}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                  visitKind === 'follow_up'
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <RefreshCw className="h-4 w-4 text-sky-600" />
                <span>مراجعة</span>
              </button>

              <button
                type="button"
                onClick={() => setVisitKind('lab_radiology_only')}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                  visitKind === 'lab_radiology_only'
                    ? 'border-amber-600 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <FlaskConical className="h-4 w-4 text-amber-600" />
                <span>تحليل / أشعة فقط</span>
              </button>
            </div>
          </div>

          {/* حقل الكشفية الموحدة يظهر فقط في كشفية العيادة (ولا يظهر للتحليل أو المراجعة) */}
          {visitKind === 'consultation' && (
            <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-3">
              <label className="mb-1 block text-xs font-bold text-teal-900">
                مبلغ الكشفية ({currencyLabel})
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={customFee}
                onChange={(e) => setCustomFee(e.target.value)}
                className="w-full rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-sm font-black text-teal-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          )}

          <SmartAutocompleteInput
            label="السبب / الشكوى الأولية (اختياري)"
            value={chiefComplaint}
            onChange={setChiefComplaint}
            fieldType="complaint"
            specialtyId={clinicSettings.specialtyId}
            placeholder="اكتب أول حرفين للاختيار السريع..."
          />

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
          >
            <UserPlus className="h-4 w-4" />
            <span>إضافة إلى قائمة الانتظار</span>
          </button>
        </form>
      </div>

      {/* Left Column: Today's Live Queue Board */}
      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
        {/* Top Queue Stats */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-teal-600" />
            <h2 className="text-sm font-bold text-slate-900">قائمة الانتظار اليومية ({todayStr})</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-700">
              المراجعون: {receptionStats.countableCount}
            </span>
            <span className="rounded-full bg-amber-50 px-3 py-1 font-bold text-amber-800">
              بالانتظار: {receptionStats.waitingCount}
            </span>
            <span className="rounded-full bg-teal-50 px-3 py-1 font-bold text-teal-800">
              محصّل الكشفيات: {receptionStats.totalCollected.toLocaleString()} {currencyLabel}
            </span>
          </div>
        </div>

        {/* Search inside Queue */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQueue}
            onChange={(e) => setSearchQueue(e.target.value)}
            placeholder="بحث سريع في قائمة اليوم بالاسم أو رقم الدور..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
          />
        </div>

        {/* Queue Cards */}
        <div className="flex-1 space-y-2.5 overflow-y-auto">
          {todayVisits.length > 0 ? (
            todayVisits.map((v) => {
              const isLabOnly = v.visitKind === 'lab_radiology_only';
              return (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-teal-300 hover:bg-white"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-sm font-black text-white">
                      {v.queueNumber}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs font-bold text-slate-900">{v.patientName}</h3>
                        <span className="text-[11px] text-slate-500">
                          ({v.patientAge} سنة • {v.patientGender === 'male' ? 'ذكر' : 'أنثى'})
                        </span>

                        {isLabOnly ? (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            تحليل / أشعة فقط
                          </span>
                        ) : v.visitKind === 'follow_up' ? (
                          <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                            مراجعة
                          </span>
                        ) : (
                          v.feeCharged !== undefined &&
                          v.feeCharged > 0 && (
                            <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-900">
                              كشفية: {v.feeCharged.toLocaleString()} {currencyLabel}
                            </span>
                          )
                        )}
                      </div>

                      <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1" dir="ltr">
                          <Phone className="h-3 w-3" />
                          {v.patientPhone}
                        </span>
                        {v.chiefComplaint && (
                          <span className="truncate max-w-[220px]">• {v.chiefComplaint}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Hover-Expand Action Buttons */}
                  <div className="flex items-center gap-1.5">
                    {v.status === 'completed' ? (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>مكتملة</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100/80 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                        <Clock className="h-3.5 w-3.5" />
                        <span>بالانتظار</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onUpdateVisitStatus(v.id, 'in_consultation');
                        onOpenConsultation(v);
                      }}
                      className="group inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition-all duration-200 hover:scale-105 hover:bg-teal-700"
                      title="إدخال المريض إلى غرفة الفحص"
                    >
                      <Play className="h-4 w-4 transition-transform group-hover:scale-110" />
                      <span>دخول للطبيب</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteVisit(v.id)}
                      className="group inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition-all duration-200 hover:scale-105 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      title="إلغاء الحجز"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="max-w-0 overflow-hidden whitespace-nowrap text-[11px] font-bold transition-all duration-200 group-hover:max-w-[60px] group-hover:mr-1">
                        إلغاء
                      </span>
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-14 text-center">
              <Users className="h-8 w-8 text-slate-300" />
              <p className="mt-2 text-xs font-semibold text-slate-500">
                لا يوجد مراجعون في قائمة الانتظار حالياً
              </p>
              <p className="text-[11px] text-slate-400">
                سجّل أول مراجع من النموذج المجاور للبدء فوراً
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
