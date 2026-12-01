'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  FlaskConical,
  Pill,
  Plus,
  Printer,
  Send,
  Slash,
  Sparkles,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import {
  SpecialtyBlueprint,
  getSpecialtyMedPresets,
  getSpecialtyQuickChips,
  getSpecialtySlashTemplates,
} from '@/config/specialties';
import {
  ClinicBookingSettings,
  DentalToothRecord,
  MedicationItem,
  NextSessionPlan,
  QueueItem,
  StructuredPrescription,
  SurgicalSiteMark,
} from '@/types/logos';
import { EmrPatientProfile, EmrVisitRecord } from '@/lib/emr-db';
import PatientContextDrawer, {
  ActivePatientDetails,
} from '@/components/patient/PatientContextDrawer';
import DentalJaw3D from '@/components/specialty/DentalJaw3D';
import SpecialtyClinicalPanel, {
  ClinicalVitalsInput,
} from '@/components/specialty/SpecialtyClinicalPanel';
import PrescriptionPreviewModal from '@/components/PrescriptionPreviewModal';
import MedicalAiChatbot from '@/components/ai/MedicalAiChatbot';

interface DoctorWorkspaceProps {
  specialty: SpecialtyBlueprint;
  clinicSettings: ClinicBookingSettings;
  activeQueueItem: QueueItem | null;
  emrProfile?: EmrPatientProfile | null;
  pastVisits: EmrVisitRecord[];
  onSaveVisit: (
    prescription: StructuredPrescription,
    patientDetails: ActivePatientDetails,
    options?: { sendToLabs?: boolean; completeQueue?: boolean }
  ) => void;
  onClearActivePatient?: () => void;
  onAiUsageIncrement?: () => void;
}

type ClinicalStep = 1 | 2 | 3;

const EMPTY_VITALS: ClinicalVitalsInput = {
  bp: '',
  hr: '',
  temp: '',
  spo2: '',
  weight: '',
  rbs: '',
};

const EMPTY_NEXT_SESSION: NextSessionPlan = {
  procedureSummary: '',
  needsMedication: false,
  medicationNotes: '',
};

export default function DoctorWorkspace({
  specialty,
  clinicSettings,
  activeQueueItem,
  emrProfile,
  pastVisits,
  onSaveVisit,
  onClearActivePatient,
  onAiUsageIncrement,
}: DoctorWorkspaceProps) {
  const accentHex = clinicSettings.customAccentHex || specialty.accentHex || '#236B58';

  const [currentStep, setCurrentStep] = useState<ClinicalStep>(1);

  // 1. بيانات المريض (تظهر مختصرة بالاسم فقط في الأعلى)
  const [patient, setPatient] = useState<ActivePatientDetails>({
    fullName: '',
    phone: '',
    age: '',
    sex: 'male',
    weightKg: '',
    heightCm: '',
    bloodType: '',
    allergies: '',
    chronicConditions: '',
  });

  // 2. الشكوى والتشخيص والملاحظات
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [showSlashMenu, setShowSlashMenu] = useState(false);

  // 3. بيانات الفحص التخصصي (أسنان 3D أو اختصاصات أخرى)
  const [vitals, setVitals] = useState<ClinicalVitalsInput>(EMPTY_VITALS);
  const [dentalRecords, setDentalRecords] = useState<DentalToothRecord[]>([]);
  const [surgicalMarks, setSurgicalMarks] = useState<SurgicalSiteMark[]>([]);
  const [specialtyNotes, setSpecialtyNotes] = useState<Record<string, string>>({});
  const [nextSession, setNextSession] = useState<NextSessionPlan>(EMPTY_NEXT_SESSION);

  // 4. الأدوية والتحاليل
  const [medications, setMedications] = useState<MedicationItem[]>([]);
  const [medNameInput, setMedNameInput] = useState('');
  const [medDosageInput, setMedDosageInput] = useState('');
  const [medFreqInput, setMedFreqInput] = useState('مرتين يومياً بعد الأكل');
  const [medDurationInput, setMedDurationInput] = useState('5 أيام');

  const [requestedLabs, setRequestedLabs] = useState<string[]>([]);
  const [customLabInput, setCustomLabInput] = useState('');
  const [followUpDays, setFollowUpDays] = useState<number>(
    specialty.defaultFollowUpDays || 7
  );

  // 5. نافذة معاينة الوصفة وإشعار الحفظ
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const quickChips = useMemo(() => getSpecialtyQuickChips(specialty), [specialty]);
  const slashTemplates = useMemo(
    () => getSpecialtySlashTemplates(specialty),
    [specialty]
  );
  const medPresets = useMemo(() => getSpecialtyMedPresets(specialty), [specialty]);

  // تحديث موعد المراجعة الافتراضي عند تغيير الاختصاص
  useEffect(() => {
    setFollowUpDays(specialty.defaultFollowUpDays || 7);
  }, [specialty]);

  // تعبئة بيانات المريض تلقائياً عند استدعائه من الاستقبال
  useEffect(() => {
    if (!activeQueueItem) return;

    setPatient({
      fullName: activeQueueItem.patientName || '',
      phone: activeQueueItem.patientPhone || '',
      age: activeQueueItem.age || emrProfile?.age || '',
      sex: activeQueueItem.gender || emrProfile?.sex || 'male',
      weightKg: emrProfile?.weightKg ? String(emrProfile.weightKg) : '',
      heightCm: emrProfile?.heightCm ? String(emrProfile.heightCm) : '',
      bloodType: emrProfile?.bloodType || '',
      allergies: emrProfile?.allergies || '',
      chronicConditions: emrProfile?.chronicConditions || '',
    });

    // إذا كان المريض عائداً من المختبر ولديه وصفة أولية، استرجعها
    if (activeQueueItem.initialPrescription) {
      const prevRx = activeQueueItem.initialPrescription;
      setDiagnosis(prevRx.diagnosis || '');
      setClinicalNotes(prevRx.clinicalNotes || '');
      setMedications(prevRx.medications || []);
      setRequestedLabs(prevRx.labs || prevRx.labOrders || []);
      setDentalRecords(prevRx.dentalChart || []);
      setSurgicalMarks(prevRx.surgicalMarks || []);
      if (prevRx.nextSessionPlan) setNextSession(prevRx.nextSessionPlan);
    } else {
      setDiagnosis('');
      setClinicalNotes(activeQueueItem.initialNotes || '');
      setMedications([]);
      setRequestedLabs([]);
      setDentalRecords([]);
      setSurgicalMarks([]);
      setSpecialtyNotes({});
      setNextSession(EMPTY_NEXT_SESSION);
      setVitals(EMPTY_VITALS);
    }

    setCurrentStep(1);
  }, [activeQueueItem, emrProfile]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // إدراج Chip سريع في الملاحظات أو التشخيص
  const handleQuickChipClick = (chip: string) => {
    setClinicalNotes((prev) => {
      if (!prev.trim()) return chip;
      if (prev.includes(chip)) return prev;
      return `${prev.trim()} • ${chip}`;
    });
  };

  // مراقبة كتابة "/" لفتح قائمة الاختصارات الفورية
  const handleNotesChange = (value: string) => {
    setClinicalNotes(value);
    if (value.endsWith('/')) {
      setShowSlashMenu(true);
    } else if (!value.includes('/')) {
      setShowSlashMenu(false);
    }
  };

  const applySlashTemplate = (templateText: string) => {
    setClinicalNotes((prev) => {
      const cleaned = prev.endsWith('/') ? prev.slice(0, -1).trim() : prev.trim();
      return cleaned ? `${cleaned}\n${templateText}` : templateText;
    });
    setShowSlashMenu(false);
  };

  // إضافة دواء للوصفة
  const handleAddMedication = (preset?: {
    name: string;
    dosage: string;
    frequency: string;
    duration: string;
  }) => {
    const name = (preset ? preset.name : medNameInput).trim();
    if (!name) return;

    const newItem: MedicationItem = {
      id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      dosage: (preset ? preset.dosage : medDosageInput).trim() || 'حسب الإرشاد',
      frequency: (preset ? preset.frequency : medFreqInput).trim() || 'مرتين يومياً',
      duration: (preset ? preset.duration : medDurationInput).trim() || '5 أيام',
    };

    setMedications((prev) => [...prev, newItem]);
    if (!preset) {
      setMedNameInput('');
      setMedDosageInput('');
    }
  };

  const handleRemoveMedication = (index: number) => {
    setMedications((prev) => prev.filter((_, idx) => idx !== index));
  };

  // إضافة أو إزالة تحليل / فحص
  const toggleLabItem = (labName: string) => {
    const trimmed = labName.trim();
    if (!trimmed) return;
    setRequestedLabs((prev) =>
      prev.includes(trimmed)
        ? prev.filter((item) => item !== trimmed)
        : [...prev, trimmed]
    );
  };

  const handleAddCustomLab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLabInput.trim()) return;
    if (!requestedLabs.includes(customLabInput.trim())) {
      setRequestedLabs((prev) => [...prev, customLabInput.trim()]);
    }
    setCustomLabInput('');
  };

  // بناء كائن الوصفة النهائي المتوافق مع النظام
  const buildStructuredPrescription = (): StructuredPrescription => {
    const compiledNotesParts: string[] = [];
    if (clinicalNotes.trim()) compiledNotesParts.push(clinicalNotes.trim());

    // دمج القيم الحيوية المسجلة فقط في الملخص السريري
    const vitalEntries = [
      vitals.bp ? `BP: ${vitals.bp}` : '',
      vitals.hr ? `HR: ${vitals.hr}` : '',
      vitals.spo2 ? `SpO2: ${vitals.spo2}` : '',
      vitals.temp ? `Temp: ${vitals.temp}` : '',
      vitals.rbs ? `RBS: ${vitals.rbs}` : '',
    ].filter(Boolean);

    if (vitalEntries.length > 0) {
      compiledNotesParts.push(`[Vitals: ${vitalEntries.join(' | ')}]`);
    }

    return {
      patientName: patient.fullName.trim() || 'مراجع',
      patientPhone: patient.phone.trim(),
      age: patient.age.trim(),
      gender: patient.sex,
      diagnosis:
        diagnosis.trim() ||
        (dentalRecords.length > 0
          ? dentalRecords.map((r) => `سن #${r.fdiNumber}: ${r.procedureLabelAr}`).join('، ')
          : 'متابعة سريرية'),
      clinicalNotes: compiledNotesParts.join('\n'),
      medications,
      labs: requestedLabs,
      labOrders: requestedLabs,
      suggestedFollowUpDays: followUpDays,
      followUpDays,
      dentalChart: dentalRecords.length > 0 ? dentalRecords : undefined,
      surgicalMarks: surgicalMarks.length > 0 ? surgicalMarks : undefined,
      nextSessionPlan: nextSession.procedureSummary.trim() ? nextSession : undefined,
      specialtyNotes:
        Object.keys(specialtyNotes).length > 0 ? specialtyNotes : undefined,
      createdAt: new Date().toISOString(),
    };
  };

  const handleCompleteVisit = (sendToLabs = false) => {
    const rx = buildStructuredPrescription();
    onSaveVisit(rx, patient, {
      sendToLabs,
      completeQueue: !sendToLabs,
    });

    setIsPreviewOpen(false);
    showToast(
      sendToLabs
        ? 'تم إرسال طلب التحاليل وتثبيت أولوية عودة المريض تلقائياً'
        : 'تم حفظ الزيارة والوصفة في السجل الطبي بنجاح'
    );

    // تصفير حقول الكشف استعداداً للمريض التالي
    setDiagnosis('');
    setClinicalNotes('');
    setMedications([]);
    setRequestedLabs([]);
    setDentalRecords([]);
    setSurgicalMarks([]);
    setSpecialtyNotes({});
    setNextSession(EMPTY_NEXT_SESSION);
    setVitals(EMPTY_VITALS);
    setCurrentStep(1);

    if (onClearActivePatient) {
      onClearActivePatient();
    }
  };

  const STEPS_CONFIG: Array<{
    step: ClinicalStep;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      step: 1,
      title: '1. الشكوى والتشخيص',
      subtitle: 'اختصارات سريعة وتدوين الحالة',
      icon: <Stethoscope className="h-3.5 w-3.5" />,
    },
    {
      step: 2,
      title:
        specialty.category === 'dentistry'
          ? '2. مخطط الأسنان 3D'
          : '2. الفحص التخصصي',
      subtitle:
        specialty.category === 'dentistry'
          ? 'تحديد السن والإجراء والجلسة القادمة'
          : 'العلامات الحيوية والتقييم السريري',
      icon: <ClipboardList className="h-3.5 w-3.5" />,
    },
    {
      step: 3,
      title: '3. العلاج والتحاليل',
      subtitle: 'الوصفة الدوائية والطباعة',
      icon: <Pill className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="relative z-10 mx-auto max-w-5xl space-y-5 pb-24">
      {/* إشعار عائم هادئ عند الحفظ */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200 bg-zinc-900 px-4 py-2 text-xs font-bold text-white shadow-lg dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. الشريط العلوي المختصر للمريض (يعرض الاسم فقط ويفتح اللوحة الجانبية عند الضغط) */}
      <PatientContextDrawer
        patient={patient}
        onChangePatient={setPatient}
        activeQueueItem={activeQueueItem}
        emrProfile={emrProfile}
        pastVisits={pastVisits}
        accentHex={accentHex}
        onRepeatMedications={(meds) => {
          setMedications(meds);
          setCurrentStep(3);
          showToast('تم نسخ أدوية الوصفة السابقة إلى الوصفة الحالية');
        }}
      />

      {/* 2. شريط التنقل الخطي (3 خطوات منظمة تمنع التشتت والتكدس) */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-zinc-200/90 bg-white/95 p-1.5 shadow-xs backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-900/95">
        {STEPS_CONFIG.map((item) => {
          const isActive = currentStep === item.step;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => setCurrentStep(item.step)}
              className={`flex flex-col items-start rounded-xl px-3.5 py-2.5 text-right transition sm:flex-row sm:items-center sm:justify-between ${
                isActive
                  ? 'text-white shadow-xs'
                  : 'text-zinc-600 hover:bg-zinc-100/80 dark:text-zinc-400 dark:hover:bg-zinc-800/70'
              }`}
              style={isActive ? { backgroundColor: accentHex } : undefined}
            >
              <div className="flex items-center gap-2">
                {item.icon}
                <div>
                  <span className="block text-xs font-extrabold">{item.title}</span>
                  <span
                    className={`hidden text-[10px] sm:block ${
                      isActive ? 'text-white/80' : 'text-zinc-400'
                    }`}
                  >
                    {item.subtitle}
                  </span>
                </div>
              </div>

              {item.step === 2 && dentalRecords.length > 0 && (
                <span
                  className={`mt-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold sm:mt-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {dentalRecords.length}
                </span>
              )}

              {item.step === 3 && medications.length > 0 && (
                <span
                  className={`mt-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold sm:mt-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {medications.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* المرحلة 1: الشكوى والتشخيص + الاختصارات الذكية (/Slash & Chips)       */}
      {/* ===================================================================== */}
      {currentStep === 1 && (
        <div className="space-y-4 rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                الشكوى السريرية والتشخيص — {specialty.nameAr}
              </h2>
              <p className="text-xs text-zinc-500">
                اختر من الاختصارات الجاهزة أو اكتب علامة ( / ) لإدراج قالب سريري كامل
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowSlashMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            >
              <Slash className="h-3.5 w-3.5" style={{ color: accentHex }} />
              <span>قوالب سريعة (/)</span>
            </button>
          </div>

          {/* أزرار الاختيار السريع الخاصة بالاختصاص (Quick Chips) */}
          <div className="flex flex-wrap gap-1.5">
            {quickChips.map((chip) => {
              const isSelected = clinicalNotes.includes(chip);
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleQuickChipClick(chip)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? 'border-transparent text-white'
                      : 'border-zinc-200 bg-zinc-50/80 text-zinc-700 hover:border-zinc-400 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300'
                  }`}
                  style={isSelected ? { backgroundColor: accentHex } : undefined}
                >
                  <Sparkles className="h-3 w-3 opacity-75" />
                  <span>{chip}</span>
                </button>
              );
            })}
          </div>

          {/* قائمة أوامر /Slash المنبثقة */}
          {showSlashMenu && (
            <div className="rounded-xl border border-zinc-300 bg-zinc-50 p-3 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/90">
              <p className="mb-2 text-[11px] font-bold text-zinc-500">
                اختر قالباً لإدراجه فوراً في الملاحظات:
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {slashTemplates.map((tpl) => (
                  <button
                    key={tpl.command}
                    type="button"
                    onClick={() => applySlashTemplate(tpl.text)}
                    className="flex flex-col items-start rounded-xl border border-zinc-200 bg-white p-2.5 text-right transition hover:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        dir="ltr"
                        className="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold text-white"
                        style={{ backgroundColor: accentHex }}
                      >
                        {tpl.command}
                      </span>
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {tpl.label}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500">
                      {tpl.text}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* حقل الملاحظات السريرية */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
              الشكوى والموجودات السريرية
            </label>
            <textarea
              rows={4}
              value={clinicalNotes}
              onChange={(e) => handleNotesChange(e.target.value)}
              placeholder="دوّن الشكوى الرئيسية أو اكتب ( / ) لاستدعاء القوالب الجاهزة..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-sm leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          {/* حقل التشخيص النهائي / المبدئي */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
              التشخيص (Diagnosis)
            </label>
            <input
              type="text"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="اكتب التشخيص السريري المبدئي أو النهائي..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-sm font-bold text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              style={{ backgroundColor: accentHex }}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
            >
              <span>
                التالي:{' '}
                {specialty.category === 'dentistry'
                  ? 'مخطط الأسنان 3D'
                  : 'الفحص التخصصي'}
              </span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* المرحلة 2: الفحص التخصصي (مجسم الفك 3D للأسنان أو لوحة الاختصاص)     */}
      {/* ===================================================================== */}
      {currentStep === 2 && (
        <div className="space-y-4">
          {specialty.category === 'dentistry' ? (
            <DentalJaw3D
              records={dentalRecords}
              onChangeRecords={setDentalRecords}
              nextSession={nextSession}
              onChangeNextSession={setNextSession}
              accentHex={accentHex}
            />
          ) : (
            <SpecialtyClinicalPanel
              specialty={specialty}
              vitals={vitals}
              onChangeVitals={setVitals}
              specialtyNotes={specialtyNotes}
              onChangeSpecialtyNotes={setSpecialtyNotes}
              surgicalMarks={surgicalMarks}
              onChangeSurgicalMarks={setSurgicalMarks}
              nextSession={nextSession}
              onChangeNextSession={setNextSession}
              pastVisits={pastVisits}
              onRepeatMedications={(meds) => {
                setMedications(meds);
                showToast('تم تكرار الأدوية السابقة');
              }}
              patientName={patient.fullName}
              patientAge={patient.age}
              accentHex={accentHex}
            />
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-bold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <ArrowRight className="h-4 w-4" />
              <span>السابق: التشخيص</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              style={{ backgroundColor: accentHex }}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
            >
              <span>التالي: الوصفة والتحاليل</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* المرحلة 3: العلاج الدوائي، مربع التحاليل المرتب، والطباعة             */}
      {/* ===================================================================== */}
      {currentStep === 3 && (
        <div className="space-y-5">
          {/* قسم الأدوية (Rx) */}
          <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pill className="h-4 w-4" style={{ color: accentHex }} />
                <h3 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                  الوصفة الدوائية (Rx)
                </h3>
              </div>

              {/* أدوية الاختصاص الشائعة بنقرة واحدة */}
              <div className="flex flex-wrap gap-1.5">
                {medPresets.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleAddMedication(preset)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-700 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    <Plus className="h-3 w-3" style={{ color: accentHex }} />
                    <span dir="ltr">{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* حقول إضافة دواء مخصص */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                dir="ltr"
                value={medNameInput}
                onChange={(e) => setMedNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMedication();
                  }
                }}
                placeholder="اسم الدواء (مثال: Amoxicillin)"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs font-bold outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 sm:col-span-4"
              />
              <input
                type="text"
                dir="ltr"
                value={medDosageInput}
                onChange={(e) => setMedDosageInput(e.target.value)}
                placeholder="الجرعة (500 mg)"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs font-semibold outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 sm:col-span-2"
              />
              <input
                type="text"
                value={medFreqInput}
                onChange={(e) => setMedFreqInput(e.target.value)}
                placeholder="التكرار (مرتين يومياً)"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 sm:col-span-3"
              />
              <div className="flex gap-2 sm:col-span-3">
                <input
                  type="text"
                  value={medDurationInput}
                  onChange={(e) => setMedDurationInput(e.target.value)}
                  placeholder="المدة (5 أيام)"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                />
                <button
                  type="button"
                  onClick={() => handleAddMedication()}
                  style={{ backgroundColor: accentHex }}
                  className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-90"
                >
                  إضافة
                </button>
              </div>
            </div>

            {/* قائمة الأدوية المضافة */}
            {medications.length > 0 && (
              <div className="mt-4 divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {medications.map((med, idx) => (
                  <div
                    key={med.id || idx}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-zinc-400">
                        {idx + 1}.
                      </span>
                      <span
                        dir="ltr"
                        className="font-extrabold text-zinc-900 dark:text-zinc-100"
                      >
                        {med.name}
                      </span>
                      <span
                        dir="ltr"
                        className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      >
                        {med.dosage}
                      </span>
                      <span className="text-zinc-500">
                        — {med.frequency} ({med.duration})
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveMedication(idx)}
                      className="rounded-lg p-1 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ================================================================= */}
          {/* مربع التحاليل والأشعة المنظم (يبدأ فارغاً تماماً بدون فوضى)       */}
          {/* ================================================================= */}
          <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4" style={{ color: accentHex }} />
                <h3 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                  التحاليل المختبرية والأشعة المطلوبة
                </h3>
              </div>
              <span className="text-[11px] text-zinc-400">
                اختر من القائمة السريعة أو اكتب اسم الفحص مباشرة
              </span>
            </div>

            {/* أزرار الفحوصات الشائعة للاختصاص */}
            <div className="mb-3 flex flex-wrap gap-1.5" dir="ltr">
              {specialty.quickLabs.map((lab) => {
                const isSelected = requestedLabs.includes(lab);
                return (
                  <button
                    key={lab}
                    type="button"
                    onClick={() => toggleLabItem(lab)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      isSelected
                        ? 'border-transparent text-white'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                    style={isSelected ? { backgroundColor: accentHex } : undefined}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                    <span>{lab}</span>
                  </button>
                );
              })}
            </div>

            {/* إدخال تحليل أو فحص مخصص */}
            <form onSubmit={handleAddCustomLab} className="flex gap-2">
              <input
                type="text"
                value={customLabInput}
                onChange={(e) => setCustomLabInput(e.target.value)}
                placeholder="اكتب اسم تحليل أو أشعة غير مدرجة أعلاه..."
                className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
              />
              <button
                type="submit"
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-bold text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                + إضافة فحص
              </button>
            </form>

            {/* الفحوصات المختارة فعلياً لهذه الزيارة */}
            {requestedLabs.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                {requestedLabs.map((lab) => (
                  <span
                    key={lab}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    <span dir="ltr">{lab}</span>
                    <button
                      type="button"
                      onClick={() => toggleLabItem(lab)}
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* شريط الإجراءات النهائية للزيارة */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-bold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
            >
              <ArrowRight className="h-4 w-4" />
              <span>السابق</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {requestedLabs.length > 0 && activeQueueItem && (
                <button
                  type="button"
                  onClick={() => handleCompleteVisit(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>إرسال للمختبر (عودة مجانية)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-xs font-bold text-zinc-900 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <Printer className="h-3.5 w-3.5" style={{ color: accentHex }} />
                <span>معاينة وطباعة الوصفة</span>
              </button>

              <button
                type="button"
                onClick={() => handleCompleteVisit(false)}
                style={{ backgroundColor: accentHex }}
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>حفظ وإنهاء الكشف</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة معاينة الوصفة الطبية والطباعة */}
      <PrescriptionPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        clinicSettings={clinicSettings}
        specialtyNameAr={specialty.nameAr}
        accentHex={accentHex}
        patientName={patient.fullName}
        patientAge={patient.age}
        patientSex={patient.sex}
        patientPhone={patient.phone}
        diagnosis={diagnosis}
        clinicalNotes={clinicalNotes}
        medications={medications}
        requestedLabs={requestedLabs}
        dentalRecords={dentalRecords}
        surgicalMarks={surgicalMarks}
        nextSession={nextSession}
        followUpDays={followUpDays}
        onConfirmAndSave={() => handleCompleteVisit(false)}
      />

      {/* المساعد الطبي الذكي المدمج في زاوية الشاشة */}
      <MedicalAiChatbot
        specialty={specialty}
        patientName={patient.fullName}
        patientAge={patient.age}
        allergies={patient.allergies}
        currentDiagnosis={diagnosis}
        currentMedications={medications}
        accentHex={accentHex}
        onAiUsed={onAiUsageIncrement}
      />
    </div>
  );
}
