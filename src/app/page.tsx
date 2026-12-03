'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Stethoscope,
  Plus,
  Trash2,
  Printer,
  Save,
  UserPlus,
  Search,
  Baby,
  Box,
  FileText,
  TrendingUp,
  TrendingDown,
  Download,
  Upload,
  CheckCircle2,
  Pill,
  Activity,
  Phone,
  Building2,
  Camera,
} from 'lucide-react';
import {
  AnatomySnapshot,
  ClinicSettings,
  ConsultationRecord,
  DEFAULT_CLINIC_SETTINGS,
  FinancialEntry,
  PatientRecord,
  PrescriptionItem,
  UiLanguage,
  WorkspaceSectionId,
  calculatePediatricDose,
} from '@/types/logos';
import { useSafeClinicStorage } from '@/lib/clinicSync';
import { getLocalTodayISO } from '@/lib/queueDelay';
import { ClinicQueueWorkspace } from '@/components/ClinicQueueWorkspace';
import HighResAnatomy3DViewer from '@/components/HighResAnatomy3DViewer';
import { LogosVisualIdentity } from '@/components/ui/LogosVisualIdentity';

const STORAGE_KEYS = {
  settings: 'logos_clinic_settings_v2',
  patients: 'logos_clinic_patients_v2',
  consultations: 'logos_clinic_consultations_v2',
  finance: 'logos_clinic_finance_v2',
};

const QUICK_FREQUENCY_OPTIONS = [
  'حبة واحدة صباحاً ومساءً (1×2)',
  'حبة واحدة كل 8 ساعات (1×3)',
  'حبة واحدة يومياً بعد الطعام (1×1)',
  'ملعقة طعام كل 8 ساعات',
  'عند اللزوم',
];

export default function HomePage() {
  const [section, setSection] = useState<WorkspaceSectionId>('consultation');
  const [lang, setLang] = useState<UiLanguage>('ar');
  const isArabic = lang === 'ar';

  // التخزين المحلي الآمن
  const [settings, setSettings] = useSafeClinicStorage<ClinicSettings>(
    STORAGE_KEYS.settings,
    DEFAULT_CLINIC_SETTINGS
  );
  const [patients, setPatients] = useSafeClinicStorage<PatientRecord[]>(
    STORAGE_KEYS.patients,
    []
  );
  const [consultations, setConsultations] = useSafeClinicStorage<
    ConsultationRecord[]
  >(STORAGE_KEYS.consultations, []);
  const [financeEntries, setFinanceEntries] = useSafeClinicStorage<
    FinancialEntry[]
  >(STORAGE_KEYS.finance, []);

  // الاستماع لأحداث القائمة الجانبية وتبديل اللغة
  useEffect(() => {
    try {
      const savedLang = localStorage.getItem('logos_ui_lang') as UiLanguage | null;
      if (savedLang === 'en' || savedLang === 'ar') setLang(savedLang);
    } catch {
      // ignore
    }

    const onNavigate = (ev: Event) => {
      const target = (ev as CustomEvent<{ section?: WorkspaceSectionId }>)
        .detail?.section;
      if (target) setSection(target);
    };

    const onLangChanged = (ev: Event) => {
      const nextLang = (ev as CustomEvent<{ lang?: UiLanguage }>).detail?.lang;
      if (nextLang) setLang(nextLang);
    };

    window.addEventListener('logos:navigate-section', onNavigate);
    window.addEventListener('logos:lang-changed', onLangChanged);
    return () => {
      window.removeEventListener('logos:navigate-section', onNavigate);
      window.removeEventListener('logos:lang-changed', onLangChanged);
    };
  }, []);

  // حالة غرفة الفحص والوصفة الطبية
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [patientName, setPatientName] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState<'male' | 'female'>('male');
  const [patientPhone, setPatientPhone] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [bp, setBp] = useState('120/80');
  const [hr, setHr] = useState('78');
  const [temp, setTemp] = useState('37.0');
  const [spo2, setSpo2] = useState('98');
  const [weightKg, setWeightKg] = useState('');
  const [feeIqd, setFeeIqd] = useState<number>(
    DEFAULT_CLINIC_SETTINGS.defaultConsultationFeeIqd
  );

  // الأدوية في الوصفة الحالية
  const [rxItems, setRxItems] = useState<PrescriptionItem[]>([]);
  const [drugName, setDrugName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState(QUICK_FREQUENCY_OPTIONS[0]);
  const [duration, setDuration] = useState('5 أيام');
  const [instructions, setInstructions] = useState('بعد الطعام');

  const [capturedAnatomy, setCapturedAnatomy] =
    useState<AnatomySnapshot | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [activePrintRecord, setActivePrintRecord] =
    useState<ConsultationRecord | null>(null);

  // مزامنة شارة المريض الحالي مع الشريط العلوي في ClinicShell
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('logos:workspace-state', {
        detail: {
          section,
          patientLabel: patientName.trim() || '',
        },
      })
    );
  }, [section, patientName]);

  const showToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 3000);
  };

  const handleSelectExistingPatient = (patient: PatientRecord) => {
    setSelectedPatientId(patient.id);
    setPatientName(patient.fullName);
    setPatientAge(patient.age);
    setPatientGender(patient.gender);
    setPatientPhone(patient.phone);
    setSection('consultation');
  };

  const handleAddDrugToRx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!drugName.trim()) return;

    const newItem: PrescriptionItem = {
      id: `RX-${Date.now()}`,
      drugName: drugName.trim(),
      dosage: dosage.trim() || '—',
      frequency: frequency.trim(),
      duration: duration.trim(),
      instructions: instructions.trim(),
    };

    setRxItems((prev) => [...prev, newItem]);
    setDrugName('');
    setDosage('');
  };

  const handleSaveConsultation = () => {
    if (!patientName.trim()) {
      showToast(
        isArabic
          ? 'يرجى إدخال اسم المريض أولاً'
          : 'Please enter patient name first'
      );
      return;
    }

    const today = getLocalTodayISO();
    let finalPatientId = selectedPatientId;

    // تحديث سجل المريض أو إنشاء سجل جديد في EMR
    if (finalPatientId) {
      setPatients((prev) =>
        prev.map((p) =>
          p.id === finalPatientId
            ? {
                ...p,
                fullName: patientName.trim(),
                age: patientAge.trim(),
                gender: patientGender,
                phone: patientPhone.trim(),
                visitsCount: (p.visitsCount || 0) + 1,
                lastVisitDate: today,
              }
            : p
        )
      );
    } else {
      finalPatientId = `PAT-${Date.now()}`;
      const newPatient: PatientRecord = {
        id: finalPatientId,
        fullName: patientName.trim(),
        age: patientAge.trim() || '—',
        gender: patientGender,
        phone: patientPhone.trim(),
        allergies: 'لا يوجد',
        chronicConditions: 'لا يوجد',
        visitsCount: 1,
        lastVisitDate: today,
      };
      setPatients((prev) => [newPatient, ...prev]);
      setSelectedPatientId(finalPatientId);
    }

    const record: ConsultationRecord = {
      id: `VIS-${Date.now()}`,
      patientId: finalPatientId,
      patientName: patientName.trim(),
      patientAge: patientAge.trim() || '—',
      patientGender,
      patientPhone: patientPhone.trim(),
      date: today,
      chiefComplaint: chiefComplaint.trim(),
      diagnosis: diagnosis.trim(),
      clinicalNotes: clinicalNotes.trim(),
      vitals: { bp, hr, temp, spo2, weightKg },
      prescriptions: rxItems,
      feeIqd: Number(feeIqd) || 0,
      anatomySnapshot: capturedAnatomy,
    };

    setConsultations((prev) => [record, ...prev]);
    setActivePrintRecord(record);

    // تسجيل كشفية الفحص تلقائياً في السجل المالي
    if (record.feeIqd > 0) {
      const incomeEntry: FinancialEntry = {
        id: `FIN-${Date.now()}`,
        date: today,
        type: 'income',
        category: 'كشفية فحص طبي',
        description: `كشفية المراجع: ${record.patientName}`,
        amountIqd: record.feeIqd,
      };
      setFinanceEntries((prev) => [incomeEntry, ...prev]);
    }

    showToast(
      isArabic
        ? 'تم حفظ الزيارة والوصفة الطبية وتسجيلها في السجل المالي'
        : 'Consultation & Rx saved successfully'
    );
  };

  const handleNewBlankConsultation = () => {
    setSelectedPatientId('');
    setPatientName('');
    setPatientAge('');
    setPatientPhone('');
    setChiefComplaint('');
    setDiagnosis('');
    setClinicalNotes('');
    setRxItems([]);
    setCapturedAnatomy(null);
    setFeeIqd(settings.defaultConsultationFeeIqd);
  };

  // حالة التبويب الفرعي في قسم التشريح 3D / جرعات الأطفال
  const [subToolTab, setSubToolTab] = useState<'anatomy' | 'pediatrics'>(
    'anatomy'
  );
  const [pedWeight, setPedWeight] = useState<string>('14');
  const [pedMgKgDay, setPedMgKgDay] = useState<string>('40');
  const [pedFreq, setPedFreq] = useState<string>('3');
  const [pedConc, setPedConc] = useState<string>('250');

  const pediatricResult = useMemo(
    () =>
      calculatePediatricDose({
        weightKg: Number(pedWeight),
        mgPerKgPerDay: Number(pedMgKgDay),
        dosesPerDay: Number(pedFreq),
        concentrationMgPer5Ml: Number(pedConc),
      }),
    [pedWeight, pedMgKgDay, pedFreq, pedConc]
  );

  // حالة البحث في سجلات المرضى EMR
  const [patientSearch, setPatientSearch] = useState('');
  const [newEmrName, setNewEmrName] = useState('');
  const [newEmrAge, setNewEmrAge] = useState('');
  const [newEmrPhone, setNewEmrPhone] = useState('');
  const [newEmrAllergies, setNewEmrAllergies] = useState('');
  const [newEmrChronic, setNewEmrChronic] = useState('');

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [patients, patientSearch]);

  const handleCreateEmrPatient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmrName.trim()) return;
    const item: PatientRecord = {
      id: `PAT-${Date.now()}`,
      fullName: newEmrName.trim(),
      age: newEmrAge.trim() || '—',
      gender: 'male',
      phone: newEmrPhone.trim(),
      allergies: newEmrAllergies.trim() || 'لا يوجد',
      chronicConditions: newEmrChronic.trim() || 'لا يوجد',
      visitsCount: 0,
      lastVisitDate: getLocalTodayISO(),
    };
    setPatients((prev) => [item, ...prev]);
    setNewEmrName('');
    setNewEmrAge('');
    setNewEmrPhone('');
    setNewEmrAllergies('');
    setNewEmrChronic('');
    showToast('تمت إضافة ملف المريض إلى السجل الإلكتروني');
  };

  // حالة السجل المالي
  const [finType, setFinType] = useState<'income' | 'expense'>('expense');
  const [finDesc, setFinDesc] = useState('');
  const [finAmount, setFinAmount] = useState('');

  const financeSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    financeEntries.forEach((f) => {
      if (f.type === 'income') income += Number(f.amountIqd) || 0;
      else expense += Number(f.amountIqd) || 0;
    });
    return { income, expense, net: income - expense };
  }, [financeEntries]);

  const handleAddFinanceEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(finAmount);
    if (!finDesc.trim() || amt <= 0) return;

    const entry: FinancialEntry = {
      id: `FIN-${Date.now()}`,
      date: getLocalTodayISO(),
      type: finType,
      category: finType === 'income' ? 'إيراد إضافي' : 'مصروفات العيادة',
      description: finDesc.trim(),
      amountIqd: amt,
    };
    setFinanceEntries((prev) => [entry, ...prev]);
    setFinDesc('');
    setFinAmount('');
  };

  // تصدير واستيراد النسخ الاحتياطية
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const handleExportBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      brand: 'logos clinic — From logos software services',
      settings,
      patients,
      consultations,
      financeEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logos-clinic-backup-${getLocalTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.patients)) setPatients(parsed.patients);
        if (Array.isArray(parsed.consultations))
          setConsultations(parsed.consultations);
        if (Array.isArray(parsed.financeEntries))
          setFinanceEntries(parsed.financeEntries);
        if (parsed.settings) setSettings(parsed.settings);
        setImportStatus('تم استيراد جميع بيانات العيادة والمرضى بنجاح.');
      } catch {
        setImportStatus('تعذر قراءة الملف. تأكد أن الملف بصيغة JSON صحيحة.');
      }
    };
    reader.readAsText(file);
  };

  // السجل المعروض حالياً في استوديو الطباعة
  const printableVisit: ConsultationRecord = activePrintRecord ||
    consultations[0] || {
      id: 'PREVIEW',
      patientId: 'PREVIEW',
      patientName: patientName || 'اسم المراجع',
      patientAge: patientAge || '32 سنة',
      patientGender,
      patientPhone: patientPhone || '0770-000-0000',
      date: getLocalTodayISO(),
      chiefComplaint: chiefComplaint || 'فحص سريري ومتابعة',
      diagnosis: diagnosis || 'حالة مستقرة',
      clinicalNotes,
      vitals: { bp, hr, temp, spo2, weightKg },
      prescriptions: rxItems,
      feeIqd,
      anatomySnapshot: capturedAnatomy,
    };

  return (
    <div className="space-y-5">
      {/* إشعار عائم عند الحفظ */}
      {savedToast && (
        <div className="no-print fixed bottom-5 start-5 z-50 flex items-center gap-2 rounded-2xl bg-teal-600 px-4 py-3 text-xs font-extrabold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedToast}</span>
        </div>
      )}

      {/* =====================================================================
          1. قسم طابور العيادة اليومي (مع التأجيل المرن بالأيام والساعات والدقائق)
         ===================================================================== */}
      {section === 'queue' && (
        <ClinicQueueWorkspace
          clinicName={settings.clinicNameAr}
          language={lang}
          defaultRole="doctor"
        />
      )}

      {/* =====================================================================
          2. قسم التشريح ثلاثي الأبعاد + حاسبة جرعات الأطفال
         ===================================================================== */}
      {section === 'anatomy_or_pediatrics' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-3.5 shadow-clinical">
            <div className="inline-flex rounded-xl border border-clinic-border bg-clinic-subtle p-1 text-xs">
              <button
                type="button"
                onClick={() => setSubToolTab('anatomy')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 font-extrabold transition ${
                  subToolTab === 'anatomy'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                <Box className="h-4 w-4" />
                <span>
                  {isArabic
                    ? 'استوديو التشريح ثلاثي الأبعاد 3D'
                    : '3D Anatomy Studio'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSubToolTab('pediatrics')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 font-extrabold transition ${
                  subToolTab === 'pediatrics'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                <Baby className="h-4 w-4" />
                <span>
                  {isArabic
                    ? 'حاسبة جرعات الأطفال الدقيقة'
                    : 'Pediatric Dose Calculator'}
                </span>
              </button>
            </div>

            {capturedAnatomy && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <Camera className="h-3.5 w-3.5" />
                <span>تم إرفاق لقطة 3D بالزيارة الحالية</span>
              </span>
            )}
          </div>

          {subToolTab === 'anatomy' ? (
            <HighResAnatomy3DViewer
              language={lang}
              onCaptureSnapshot={(snap) => {
                setCapturedAnatomy(snap);
                showToast('تم التقاط صورة التشريح 3D وإرفاقها بتقرير المريض');
              }}
            />
          ) : (
            <div className="mx-auto max-w-2xl rounded-3xl border border-clinic-border bg-clinic-card p-6 shadow-clinical">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/15 text-teal-600">
                  <Baby className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-clinic-ink">
                    حاسبة جرعات الأطفال حسب الوزن (mg / kg / day)
                  </h2>
                  <p className="text-xs text-clinic-secondary">
                    احسب الجرعة بالمليغرام وبالمليلتر (ml) للشرابات الطبية بدقة
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    وزن الطفل (كغم - kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={pedWeight}
                    onChange={(e) => setPedWeight(e.target.value)}
                    className="logos-input w-full font-mono text-sm font-extrabold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    الجرعة الموصى بها (mg / kg / day)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={pedMgKgDay}
                    onChange={(e) => setPedMgKgDay(e.target.value)}
                    className="logos-input w-full font-mono text-sm font-extrabold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    عدد الجرعات في اليوم (مرات/يوم)
                  </label>
                  <select
                    value={pedFreq}
                    onChange={(e) => setPedFreq(e.target.value)}
                    className="logos-input w-full font-mono text-sm font-bold"
                  >
                    <option value="1">مرة واحدة يومياً (كل 24 ساعة)</option>
                    <option value="2">مرتان يومياً (كل 12 ساعة)</option>
                    <option value="3">3 مرات يومياً (كل 8 ساعات)</option>
                    <option value="4">4 مرات يومياً (كل 6 ساعات)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-ink">
                    تركيز الشراب (mg لكل 5 ml)
                  </label>
                  <input
                    type="number"
                    value={pedConc}
                    onChange={(e) => setPedConc(e.target.value)}
                    placeholder="مثال: 250 أو 125"
                    className="logos-input w-full font-mono text-sm font-extrabold"
                  />
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-teal-600/30 bg-teal-600/10 p-4 sm:grid-cols-3">
                <div className="text-center">
                  <div className="text-[11px] font-bold text-clinic-secondary">
                    الجرعة الواحدة (mg)
                  </div>
                  <div className="mt-1 font-mono text-lg font-extrabold text-clinic-ink">
                    {pediatricResult.singleDoseMg} mg
                  </div>
                </div>

                <div className="text-center">
                  <div className="text-[11px] font-bold text-clinic-secondary">
                    الكمية بالملليلتر للجرعة
                  </div>
                  <div className="mt-1 font-mono text-xl font-extrabold text-teal-600">
                    {pediatricResult.singleDoseMl ?? '—'} ml
                  </div>
                </div>

                <div className="text-center">
                  <div className="text-[11px] font-bold text-clinic-secondary">
                    إجمالي الجرعة اليومية
                  </div>
                  <div className="mt-1 font-mono text-lg font-extrabold text-clinic-ink">
                    {pediatricResult.dailyTotalMg} mg
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          3. قسم سجلات المرضى الإلكترونية (EMR)
         ===================================================================== */}
      {section === 'patients' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <div>
              <h2 className="text-base font-extrabold text-clinic-ink">
                سجلات المرضى الإلكترونية (EMR)
              </h2>
              <p className="text-xs text-clinic-secondary">
                إجمالي الملفات المسجلة: {patients.length} مريض
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-clinic-muted" />
              <input
                type="text"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="بحث بالاسم أو رقم الهاتف..."
                className="logos-input w-full ps-9 text-xs"
              />
            </div>
          </div>

          {/* إضافة مريض سريع */}
          <form
            onSubmit={handleCreateEmrPatient}
            className="grid grid-cols-1 gap-2.5 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical sm:grid-cols-12"
          >
            <input
              type="text"
              required
              value={newEmrName}
              onChange={(e) => setNewEmrName(e.target.value)}
              placeholder="الاسم الكامل للمريض *"
              className="logos-input text-xs sm:col-span-3"
            />
            <input
              type="text"
              value={newEmrAge}
              onChange={(e) => setNewEmrAge(e.target.value)}
              placeholder="العمر (مثال: 35 سنة)"
              className="logos-input text-xs sm:col-span-2"
            />
            <input
              type="tel"
              dir="ltr"
              value={newEmrPhone}
              onChange={(e) => setNewEmrPhone(e.target.value)}
              placeholder="0770..."
              className="logos-input text-left font-mono text-xs sm:col-span-2"
            />
            <input
              type="text"
              value={newEmrAllergies}
              onChange={(e) => setNewEmrAllergies(e.target.value)}
              placeholder="الحساسية الدوائية"
              className="logos-input text-xs sm:col-span-2"
            />
            <input
              type="text"
              value={newEmrChronic}
              onChange={(e) => setNewEmrChronic(e.target.value)}
              placeholder="الأمراض المزمنة"
              className="logos-input text-xs sm:col-span-2"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-teal-500 sm:col-span-1"
            >
              <UserPlus className="h-4 w-4" />
              <span>حفظ</span>
            </button>
          </form>

          {/* جدول المرضى */}
          <div className="overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-clinical">
            {filteredPatients.length === 0 ? (
              <div className="p-8 text-center text-xs text-clinic-muted">
                لا توجد سجلات مطابقة للبحث حالياً.
              </div>
            ) : (
              <div className="divide-y divide-clinic-border">
                {filteredPatients.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-clinic-subtle/40"
                  >
                    <div>
                      <div className="text-sm font-extrabold text-clinic-ink">
                        {p.fullName}{' '}
                        <span className="text-xs font-normal text-clinic-secondary">
                          ({p.age})
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-clinic-secondary">
                        <span>الهاتف: {p.phone || '—'}</span>
                        <span>•</span>
                        <span>عدد الزيارات: {p.visitsCount}</span>
                        <span>•</span>
                        <span>آخر زيارة: {p.lastVisitDate}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectExistingPatient(p)}
                      className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-teal-500"
                    >
                      فتح في غرفة الفحص
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          4. قسم استوديو الطباعة والوصفات الطبية (A5 / A4)
         ===================================================================== */}
      {section === 'print_studio' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
            <div>
              <h2 className="text-base font-extrabold text-clinic-ink">
                استوديو طباعة الوصفات والتقارير الطبية
              </h2>
              <p className="text-xs text-clinic-secondary">
                معاينة جاهزة للطباعة بمقاس {settings.paperSize} مع ترويسة العيادة
              </p>
            </div>

            <div className="flex items-center gap-2">
              {consultations.length > 0 && (
                <select
                  value={printableVisit.id}
                  onChange={(e) => {
                    const found = consultations.find(
                      (c) => c.id === e.target.value
                    );
                    if (found) setActivePrintRecord(found);
                  }}
                  className="logos-input text-xs font-bold"
                >
                  {consultations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.patientName} ({c.date})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-md hover:bg-teal-500"
              >
                <Printer className="h-4 w-4" />
                <span>طباعة الوصفة الآن</span>
              </button>
            </div>
          </div>

          {/* ورقة الوصفة الطبية القابلة للطباعة */}
          <div className="mx-auto max-w-2xl rounded-2xl border border-slate-300 bg-white p-8 text-slate-900 shadow-lg">
            <div className="flex items-start justify-between border-b-2 border-teal-700 pb-4">
              <div>
                <h1 className="text-xl font-extrabold text-teal-800">
                  {settings.clinicNameAr}
                </h1>
                <p className="text-sm font-bold text-slate-700">
                  {settings.doctorNameAr}
                </p>
                <p className="text-xs text-slate-500">{settings.specialtyAr}</p>
              </div>

              <div className="text-end" dir="ltr">
                <div className="text-base font-extrabold text-slate-900">
                  {settings.clinicNameEn}
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  {settings.doctorNameEn}
                </div>
                <div className="mt-1 font-mono text-xs text-slate-500">
                  {settings.phone}
                </div>
              </div>
            </div>

            {/* بيانات المريض */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-3 text-xs">
              <div>
                <span className="text-slate-500">اسم المريض: </span>
                <strong className="text-slate-900">
                  {printableVisit.patientName}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">العمر: </span>
                <strong className="text-slate-900">
                  {printableVisit.patientAge}
                </strong>
              </div>
              <div className="text-end">
                <span className="text-slate-500">التاريخ: </span>
                <strong className="font-mono text-slate-900">
                  {printableVisit.date}
                </strong>
              </div>
            </div>

            {printableVisit.diagnosis && (
              <div className="mt-3 text-xs">
                <span className="font-bold text-slate-600">التشخيص: </span>
                <span className="font-extrabold text-slate-900">
                  {printableVisit.diagnosis}
                </span>
              </div>
            )}

            {/* جدول الأدوية Rx */}
            <div className="mt-5">
              <div className="mb-2 font-serif text-2xl font-extrabold italic text-teal-800">
                Rx /
              </div>

              {printableVisit.prescriptions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-400">
                  لا توجد أدوية مضافة في هذه الوصفة
                </div>
              ) : (
                <div className="space-y-2.5">
                  {printableVisit.prescriptions.map((rx, index) => (
                    <div
                      key={rx.id}
                      className="flex items-start justify-between border-b border-slate-200 pb-2 text-xs"
                    >
                      <div>
                        <div className="font-mono text-sm font-extrabold text-slate-900">
                          {index + 1}. {rx.drugName}{' '}
                          <span className="font-normal text-slate-600">
                            ({rx.dosage})
                          </span>
                        </div>
                        <div className="mt-0.5 text-slate-600">
                          {rx.frequency} — {rx.instructions}
                        </div>
                      </div>
                      <div className="font-bold text-slate-700">
                        {rx.duration}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {printableVisit.anatomySnapshot && (
              <div className="mt-5 border-t border-slate-200 pt-3">
                <div className="mb-1.5 text-[11px] font-bold text-slate-600">
                  التوضيح التشريحي المرفق:
                </div>
                <img
                  src={printableVisit.anatomySnapshot.imageDataUrl}
                  alt="3D Anatomy Snapshot"
                  className="h-44 w-full rounded-xl object-contain bg-slate-950"
                />
              </div>
            )}

            <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-3 text-[11px] text-slate-500">
              <span>{settings.addressAr}</span>
              <span dir="ltr">Powered by logos clinic</span>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          5. قسم التحليل المالي والأرباح
         ===================================================================== */}
      {section === 'finance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <span>إجمالي الإيرادات والكشفيات</span>
                <TrendingUp className="h-4 w-4" />
              </div>
              <div className="mt-2 font-mono text-xl font-extrabold text-clinic-ink">
                {financeSummary.income.toLocaleString()} د.ع
              </div>
            </div>

            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-300">
                <span>إجمالي المصروفات التشغيلية</span>
                <TrendingDown className="h-4 w-4" />
              </div>
              <div className="mt-2 font-mono text-xl font-extrabold text-clinic-ink">
                {financeSummary.expense.toLocaleString()} د.ع
              </div>
            </div>

            <div className="rounded-2xl border border-teal-500/30 bg-teal-500/10 p-4">
              <div className="text-xs font-bold text-teal-700 dark:text-teal-300">
                صافي أرباح العيادة
              </div>
              <div className="mt-2 font-mono text-xl font-extrabold text-teal-600">
                {financeSummary.net.toLocaleString()} د.ع
              </div>
            </div>
          </div>

          <form
            onSubmit={handleAddFinanceEntry}
            className="grid grid-cols-1 gap-2.5 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical sm:grid-cols-12"
          >
            <select
              value={finType}
              onChange={(e) =>
                setFinType(e.target.value as 'income' | 'expense')
              }
              className="logos-input text-xs font-bold sm:col-span-2"
            >
              <option value="expense">مصروفات (-)</option>
              <option value="income">إيراد (+)</option>
            </select>
            <input
              type="text"
              required
              value={finDesc}
              onChange={(e) => setFinDesc(e.target.value)}
              placeholder="البيان (مثال: مستلزمات طبية، إيجار، إجراء إضافي)..."
              className="logos-input text-xs sm:col-span-6"
            />
            <input
              type="number"
              required
              min={1}
              value={finAmount}
              onChange={(e) => setFinAmount(e.target.value)}
              placeholder="المبلغ بالدينار"
              className="logos-input font-mono text-xs sm:col-span-2"
            />
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-teal-500 sm:col-span-2"
            >
              إضافة قيد مالي
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-clinical">
            {financeEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-clinic-muted">
                لا توجد حركات مالية مسجلة بعد.
              </div>
            ) : (
              <div className="divide-y divide-clinic-border">
                {financeEntries.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-clinic-ink">
                        {item.description}
                      </div>
                      <div className="text-[11px] text-clinic-secondary">
                        {item.date} • {item.category}
                      </div>
                    </div>
                    <div
                      className={`font-mono text-sm font-extrabold ${
                        item.type === 'income'
                          ? 'text-emerald-600'
                          : 'text-rose-500'
                      }`}
                    >
                      {item.type === 'income' ? '+' : '-'}
                      {item.amountIqd.toLocaleString()} د.ع
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          6. قسم استيراد وتصدير البيانات والنسخ الاحتياطي
         ===================================================================== */}
      {section === 'import_legacy' && (
        <div className="mx-auto max-w-2xl space-y-4 rounded-3xl border border-clinic-border bg-clinic-card p-6 shadow-clinical">
          <h2 className="text-base font-extrabold text-clinic-ink">
            النسخ الاحتياطي واستيراد سجلات العيادة
          </h2>
          <p className="text-xs text-clinic-secondary">
            يمكنك تصدير جميع ملفات المرضى والزيارات والحسابات المالية بصيغة
            JSON أو استعادة نسخة سابقة في أي وقت.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportBackupJson}
              className="flex items-center justify-center gap-2 rounded-2xl bg-teal-600 py-3.5 text-xs font-extrabold text-white shadow-md hover:bg-teal-500"
            >
              <Download className="h-4 w-4" />
              <span>تصدير نسخة احتياطية كاملة (JSON)</span>
            </button>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-clinic-border bg-clinic-subtle py-3.5 text-xs font-extrabold text-clinic-ink hover:border-teal-600">
              <Upload className="h-4 w-4 text-teal-600" />
              <span>استيراد ملف بيانات سابق</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportBackupFile}
                className="hidden"
              />
            </label>
          </div>

          {importStatus && (
            <div className="rounded-xl border border-teal-500/35 bg-teal-500/10 p-3 text-xs font-bold text-teal-700 dark:text-teal-300">
              {importStatus}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          7. قسم إعدادات العيادة والهوية البصرية
         ===================================================================== */}
      {section === 'settings' && (
        <div className="mx-auto max-w-3xl space-y-5 rounded-3xl border border-clinic-border bg-clinic-card p-6 shadow-clinical">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-clinic-border pb-4">
            <div className="flex items-center gap-3">
              <LogosVisualIdentity size={52} />
              <div>
                <h2 className="text-base font-extrabold text-clinic-ink">
                  إعدادات العيادة وترويسة الوصفات الطبية
                </h2>
                <p className="font-latin text-xs text-clinic-secondary" dir="ltr">
                  logos clinic — From logos software services
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                اسم العيادة (بالعربية)
              </label>
              <input
                type="text"
                value={settings.clinicNameAr}
                onChange={(e) =>
                  setSettings({ ...settings, clinicNameAr: e.target.value })
                }
                className="logos-input w-full text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                اسم العيادة (بالإنجليزية)
              </label>
              <input
                type="text"
                dir="ltr"
                value={settings.clinicNameEn}
                onChange={(e) =>
                  setSettings({ ...settings, clinicNameEn: e.target.value })
                }
                className="logos-input w-full text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                اسم الطبيب (بالعربية)
              </label>
              <input
                type="text"
                value={settings.doctorNameAr}
                onChange={(e) =>
                  setSettings({ ...settings, doctorNameAr: e.target.value })
                }
                className="logos-input w-full text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                اسم الطبيب (بالإنجليزية)
              </label>
              <input
                type="text"
                dir="ltr"
                value={settings.doctorNameEn}
                onChange={(e) =>
                  setSettings({ ...settings, doctorNameEn: e.target.value })
                }
                className="logos-input w-full text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                الاختصاص الطبي
              </label>
              <input
                type="text"
                value={settings.specialtyAr}
                onChange={(e) =>
                  setSettings({ ...settings, specialtyAr: e.target.value })
                }
                className="logos-input w-full text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                رقم هاتف العيادة للحجوزات
              </label>
              <input
                type="tel"
                dir="ltr"
                value={settings.phone}
                onChange={(e) =>
                  setSettings({ ...settings, phone: e.target.value })
                }
                className="logos-input w-full font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                سعر الكشفية الافتراضي (د.ع)
              </label>
              <input
                type="number"
                value={settings.defaultConsultationFeeIqd}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultConsultationFeeIqd: Number(e.target.value) || 0,
                  })
                }
                className="logos-input w-full font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                مقاس ورق الطباعة
              </label>
              <select
                value={settings.paperSize}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    paperSize: e.target.value as 'A5' | 'A4',
                  })
                }
                className="logos-input w-full text-xs font-bold"
              >
                <option value="A5">A5 (وصفة طبية قياسية)</option>
                <option value="A4">A4 (تقرير طبي كامل)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                عنوان العيادة الكامل
              </label>
              <input
                type="text"
                value={settings.addressAr}
                onChange={(e) =>
                  setSettings({ ...settings, addressAr: e.target.value })
                }
                className="logos-input w-full text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => showToast('تم حفظ إعدادات العيادة بنجاح')}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md hover:bg-teal-500"
            >
              <Save className="h-4 w-4" />
              <span>حفظ الإعدادات</span>
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          8. القسم الافتراضي: غرفة الفحص السريري والوصفة الطبية (Consultation & Rx)
         ===================================================================== */}
      {section === 'consultation' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* العمود الأيمن: بيانات المريض والفحص السريري والعلامات الحيوية */}
          <div className="space-y-4 rounded-3xl border border-clinic-border bg-clinic-card p-5 shadow-clinical lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-3">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-5 w-5 text-teal-600" />
                <h2 className="text-sm font-extrabold text-clinic-ink">
                  غرفة الفحص السريري والتشخيص
                </h2>
              </div>

              <button
                type="button"
                onClick={handleNewBlankConsultation}
                className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-1.5 text-[11px] font-bold text-clinic-ink hover:border-teal-600/40"
              >
                + زيارة جديدة
              </button>
            </div>

            {/* اختيار مريض مسجل مسبقاً إن وجد */}
            {patients.length > 0 && (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
                  اختيار سريع من المرضى المسجلين:
                </label>
                <select
                  value={selectedPatientId}
                  onChange={(e) => {
                    const found = patients.find((p) => p.id === e.target.value);
                    if (found) handleSelectExistingPatient(found);
                    else setSelectedPatientId('');
                  }}
                  className="logos-input w-full text-xs"
                >
                  <option value="">— مراجع جديد (إدخال يدوي) —</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.age}) — {p.phone}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  اسم المريض *
                </label>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="الاسم الثلاثي..."
                  className="logos-input w-full text-xs"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  العمر
                </label>
                <input
                  type="text"
                  value={patientAge}
                  onChange={(e) => setPatientAge(e.target.value)}
                  placeholder="مثال: 28 سنة"
                  className="logos-input w-full text-xs"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  الجنس
                </label>
                <select
                  value={patientGender}
                  onChange={(e) =>
                    setPatientGender(e.target.value as 'male' | 'female')
                  }
                  className="logos-input w-full text-xs font-bold"
                >
                  <option value="male">ذكر</option>
                  <option value="female">أنثى</option>
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-clinic-ink">
                  <Phone className="h-3 w-3 text-teal-600" />
                  <span>رقم الهاتف (واتساب)</span>
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  placeholder="0770..."
                  className="logos-input w-full text-left font-mono text-xs"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="mb-1 block text-xs font-bold text-clinic-ink">
                  أجور الكشفية (د.ع)
                </label>
                <input
                  type="number"
                  value={feeIqd}
                  onChange={(e) => setFeeIqd(Number(e.target.value) || 0)}
                  className="logos-input w-full font-mono text-xs font-bold"
                />
              </div>
            </div>

            {/* العلامات الحيوية Vitals */}
            <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold text-clinic-ink">
                <Activity className="h-3.5 w-3.5 text-teal-600" />
                <span>العلامات الحيوية (Vital Signs)</span>
              </div>
              <div className="grid grid-cols-5 gap-2 text-center">
                <div>
                  <span className="block text-[10px] text-clinic-secondary">
                    الضغط BP
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={bp}
                    onChange={(e) => setBp(e.target.value)}
                    className="logos-input mt-1 w-full text-center font-mono text-[11px]"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-clinic-secondary">
                    النبض HR
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={hr}
                    onChange={(e) => setHr(e.target.value)}
                    className="logos-input mt-1 w-full text-center font-mono text-[11px]"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-clinic-secondary">
                    الحرارة °C
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={temp}
                    onChange={(e) => setTemp(e.target.value)}
                    className="logos-input mt-1 w-full text-center font-mono text-[11px]"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-clinic-secondary">
                    الأوكسجين %
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={spo2}
                    onChange={(e) => setSpo2(e.target.value)}
                    className="logos-input mt-1 w-full text-center font-mono text-[11px]"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-clinic-secondary">
                    الوزن kg
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="70"
                    className="logos-input mt-1 w-full text-center font-mono text-[11px]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                الشكوى الرئيسية (Chief Complaint)
              </label>
              <input
                type="text"
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder="الأعراض التي يشكو منها المراجع..."
                className="logos-input w-full text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                التشخيص السريري (Diagnosis)
              </label>
              <input
                type="text"
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="التشخيص الطبي النهائي أو المبدئي..."
                className="logos-input w-full text-xs font-bold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                ملاحظات الفحص والتحاليل المطلوبة
              </label>
              <textarea
                rows={2}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="ملاحظات الطبيب أو الفحوصات المختبرية والشعاعية..."
                className="logos-input w-full text-xs"
              />
            </div>
          </div>

          {/* العمود الأيسر: كتابة الوصفة الطبية (Rx) والحفظ والطباعة */}
          <div className="flex flex-col justify-between space-y-4 rounded-3xl border border-clinic-border bg-clinic-card p-5 shadow-clinical lg:col-span-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-clinic-border pb-3">
                <div className="flex items-center gap-2">
                  <Pill className="h-5 w-5 text-teal-600" />
                  <h2 className="text-sm font-extrabold text-clinic-ink">
                    الوصفة الطبية الإلكترونية (Rx)
                  </h2>
                </div>

                <span className="rounded-full bg-teal-600/10 px-2.5 py-0.5 font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
                  {rxItems.length} أدوية
                </span>
              </div>

              {/* نموذج إضافة دواء */}
              <form
                onSubmit={handleAddDrugToRx}
                className="space-y-2.5 rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={drugName}
                      onChange={(e) => setDrugName(e.target.value)}
                      placeholder="Drug Name (e.g. Amoxicillin 500mg Cap)"
                      className="logos-input w-full text-left font-mono text-xs font-bold"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      placeholder="المدة (مثال: 7 أيام)"
                      className="logos-input w-full text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <select
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                      className="logos-input w-full text-xs"
                    >
                      {QUICK_FREQUENCY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-5">
                    <input
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="تعليمات الاستخدام"
                      className="logos-input w-full text-xs"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-extrabold text-white transition hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة الدواء إلى الوصفة</span>
                </button>
              </form>

              {/* قائمة الأدوية المضافة للوصفة */}
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {rxItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-clinic-border p-8 text-center text-xs text-clinic-muted">
                    أضف الأدوية والجرعات أعلاه لتجهيز الوصفة الطبية
                  </div>
                ) : (
                  rxItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-subtle/40 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-mono font-extrabold text-clinic-ink" dir="ltr">
                          {idx + 1}. {item.drugName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-clinic-secondary">
                          {item.frequency} • {item.duration} ({item.instructions})
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setRxItems((prev) =>
                            prev.filter((x) => x.id !== item.id)
                          )
                        }
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* أزرار الحفظ والانتقال للطباعة */}
            <div className="grid grid-cols-1 gap-2.5 border-t border-clinic-border pt-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleSaveConsultation}
                className="flex items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-xs font-extrabold text-white shadow-md transition hover:bg-teal-500"
              >
                <Save className="h-4 w-4" />
                <span>حفظ الزيارة والسجل</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  handleSaveConsultation();
                  setSection('print_studio');
                }}
                className="flex items-center justify-center gap-2 rounded-xl border border-teal-600 bg-teal-600/10 py-3 text-xs font-extrabold text-teal-700 transition hover:bg-teal-600/20 dark:text-teal-300"
              >
                <FileText className="h-4 w-4" />
                <span>حفظ ومعاينة الطباعة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
