'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  History,
  User,
  ClipboardList,
  Stethoscope,
  Box,
  FileCheck2,
  FlaskConical,
  Pill,
  Send,
  Mic,
  Square,
  Sparkles,
  CheckSquare,
  Plus,
  Trash2,
  BookmarkPlus,
  Download,
  Upload,
  Printer,
  CheckCircle2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { HighResAnatomy3DViewer } from '@/components/HighResAnatomy3DViewer';
import {
  PrintDocumentStudio,
  PrintableDocumentPayload,
  PrintClinicBranding,
  PrintableMedicationItem,
} from '@/components/print/PrintDocumentStudio';
import { safeArray } from '@/lib/safeStorage';

export interface PatientEmrRecord {
  id: string;
  fullName: string;
  allergies: string[];
  chronicConditions?: string[];
  visits: Array<{
    id: string;
    date: string;
    diagnosis: string;
    historySummary: string;
    examSummary: string;
    medications: PrintableMedicationItem[];
    labs: string[];
  }>;
}

export interface DoctorDrugTemplate {
  id: string;
  templateNumber: number;
  title: string;
  items: PrintableMedicationItem[];
}

export interface WorkspaceClinicSettings extends PrintClinicBranding {
  specialtyId: string;
  consultationFeeIqd: number;
  customDrugTemplates: DoctorDrugTemplate[];
  frequentLabShortcuts: string[];
}

type StageId =
  | 'history'
  | 'examination'
  | 'anatomy_3d'
  | 'diagnosis'
  | 'diagnostics'
  | 'prescription'
  | 'referral';

// معجم الإكمال التلقائي الذكي في كل مربعات الإدخال
const SMART_MEDICAL_TERMS = [
  'Hypertension (HTN)',
  'Type 2 Diabetes Mellitus (T2DM)',
  'Acute Cholecystitis — Murphy sign positive',
  'Gastroesophageal Reflux Disease (GERD)',
  'Acute Gastroenteritis — mild dehydration',
  'Community Acquired Pneumonia',
  'Bronchial Asthma — acute exacerbation',
  'Urinary Tract Infection (UTI)',
  'Iron Deficiency Anemia',
  'Migraine without aura',
  'Lumbar Disc Prolapse L4-L5',
  'Abdomen soft, non-tender, no organomegaly',
  'Chest clear bilaterally, normal S1/S2',
  'CBC + ESR + CRP',
  'Liver Function Tests (LFTs) + Abdominal Ultrasound',
  'Renal Function Tests (RFTs) + Urinalysis',
  'HbA1c + Fasting Blood Sugar + Lipid Profile',
  'Thyroid Function Tests (TSH, Free T4)',
  'ECG 12-Lead + Echocardiography',
  'Amoxicillin / Clavulanate 1g',
  'Paracetamol 500mg',
  'Pantoprazole 40mg',
  'Azithromycin 500mg',
  'Ibuprofen 400mg',
  'Metformin 850mg',
  'Atorvastatin 20mg',
];

function SmartInputBox({
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
  dir,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  dir?: 'rtl' | 'ltr';
}) {
  const [focused, setFocused] = useState(false);

  const activeToken = useMemo(() => {
    const parts = (value || '').split(new RegExp('[\\r\\n،,;]+'));
    return (parts[parts.length - 1] || '').trim().toLowerCase();
  }, [value]);

  const matches = useMemo(() => {
    if (!focused || activeToken.length < 2) return [];
    return SMART_MEDICAL_TERMS.filter((term) =>
      term.toLowerCase().includes(activeToken)
    ).slice(0, 6);
  }, [focused, activeToken]);

  const selectTerm = (term: string) => {
    const parts = (value || '').split(new RegExp('([\\r\\n،,;]+)'));
    if (parts.length <= 1) {
      onChange(term);
    } else {
      parts[parts.length - 1] = ` ${term}`;
      onChange(parts.join('').trim());
    }
    setFocused(false);
  };

  return (
    <div className="relative w-full">
      {multiline ? (
        <textarea
          rows={rows}
          dir={dir}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 160)}
          onChange={(e) => {
            setFocused(true);
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
      ) : (
        <input
          type="text"
          dir={dir}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 160)}
          onChange={(e) => {
            setFocused(true);
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
      )}

      {matches.length > 0 && (
        <div className="absolute inset-x-0 z-40 mt-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {matches.map((m) => (
            <button
              key={m}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                selectTerm(m);
              }}
              className="block w-full rounded-lg px-3 py-1.5 text-left font-mono text-xs font-bold text-slate-800 hover:bg-teal-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {m}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface DoctorWorkspaceProps {
  patients: PatientEmrRecord[];
  initialPatientName?: string;
  settings: WorkspaceClinicSettings;
  onUpdateSettings: (next: WorkspaceClinicSettings) => void;
  onSaveVisitRecord: (payload: {
    patientName: string;
    allergies: string[];
    diagnosis: string;
    historySummary: string;
    examSummary: string;
    medications: PrintableMedicationItem[];
    labs: string[];
    feeIqd: number;
  }) => void;
}

export function DoctorWorkspace({
  patients,
  initialPatientName = '',
  settings,
  onUpdateSettings,
  onSaveVisitRecord,
}: DoctorWorkspaceProps) {
  const safePatients = safeArray<PatientEmrRecord>(patients);
  const safeDrugTemplates = safeArray<DoctorDrugTemplate>(settings.customDrugTemplates);
  const safeLabShortcuts = safeArray<string>(settings.frequentLabShortcuts);

  const [patientName, setPatientName] = useState(initialPatientName);
  const [activeStage, setActiveStage] = useState<StageId>('history');
  const [hoveredStage, setHoveredStage] = useState<string | null>(null);
  const [showPrevHistoryModal, setShowPrevHistoryModal] = useState(false);

  // حقول الاستشارة السريرية
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [historyOfPresentIllness, setHistoryOfPresentIllness] = useState('');
  const [generalExam, setGeneralExam] = useState('');
  const [specialClinicalExams, setSpecialClinicalExams] = useState('');
  const [specialProcedures, setSpecialProcedures] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [selectedLabs, setSelectedLabs] = useState<string[]>([]);
  const [customLabInput, setCustomLabInput] = useState('');

  // الأدوية المكتوبة يدوياً + أرشيف القوالب اليدوية
  const [medications, setMedications] = useState<PrintableMedicationItem[]>([]);
  const [medDraft, setMedDraft] = useState<PrintableMedicationItem>({
    drugName: '',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
  });
  const [templateNumberInput, setTemplateNumberInput] = useState('');
  const [newTemplateTitle, setNewTemplateTitle] = useState('');

  // رسالة التحويل
  const [referralTo, setReferralTo] = useState('');
  const [referralBody, setReferralBody] = useState('');

  // نافذة الإدخال الصوتي الشامل بالـ AI
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [voiceSections, setVoiceSections] = useState({
    history: true,
    examination: true,
    specialClinicalExams: true,
    specialProcedures: true,
    diagnosis: true,
    diagnostics: true,
    medications: true,
    referralLetter: true,
  });

  // نافذة الطباعة
  const [printDoc, setPrintDoc] = useState<PrintableDocumentPayload | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // مطابقة اسم المريض مع قاعدة البيانات لإظهار السجل السابق والحساسية تلقائياً
  const matchedPatient = useMemo(() => {
    const norm = patientName.trim().toLowerCase();
    if (norm.length < 2) return null;
    return (
      safePatients.find((p) => (p.fullName || '').trim().toLowerCase() === norm) || null
    );
  }, [patientName, safePatients]);

  const patientAllergies = useMemo(
    () => (matchedPatient ? safeArray<string>(matchedPatient.allergies) : []),
    [matchedPatient]
  );

  // تنبيهات المساعد السريري الذكي (تعارض الأدوية مع الحساسية)
  const allergyCollisionAlerts = useMemo(() => {
    if (patientAllergies.length === 0 || medications.length === 0) return [];
    const alerts: string[] = [];
    medications.forEach((m) => {
      patientAllergies.forEach((alg) => {
        if (
          m.drugName.toLowerCase().includes(alg.toLowerCase()) ||
          (alg.toLowerCase().includes('penicillin') &&
            m.drugName.toLowerCase().includes('amoxicillin'))
        ) {
          alerts.push(`تنبيه خطير: الدواء (${m.drugName}) قد يتعارض مع حساسية المريض المسجلة (${alg})!`);
        }
      });
    });
    return alerts;
  }, [patientAllergies, medications]);

  const isPediatrics = settings.specialtyId === 'pediatrics';

  const stages: Array<{
    id: StageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'history', label: 'History', icon: ClipboardList },
    { id: 'examination', label: 'Examination', icon: Stethoscope },
    {
      id: 'anatomy_3d',
      label: isPediatrics
        ? '3D Anatomy / أشكال توضيحية للأطفال'
        : '3D Anatomy',
      icon: Box,
    },
    { id: 'diagnosis', label: 'Diagnosis', icon: FileCheck2 },
    { id: 'diagnostics', label: 'Labs & Imaging', icon: FlaskConical },
    { id: 'prescription', label: 'Prescription (Rx)', icon: Pill },
    { id: 'referral', label: 'Referral (تحويل)', icon: Send },
  ];

  // إضافة دواء يدوياً
  const handleAddMedication = () => {
    if (!medDraft.drugName.trim()) return;
    setMedications((prev) => [...prev, { ...medDraft }]);
    setMedDraft({ drugName: '', dosage: '', frequency: '', duration: '', instructions: '' });
  };

  // حفظ الأدوية الحالية كقالب يدوي مرقم في أرشيف الطبيب
  const handleSaveManualDrugTemplate = () => {
    if (medications.length === 0) return;
    const nextNumber =
      safeDrugTemplates.reduce((max, t) => Math.max(max, t.templateNumber || 0), 0) + 1;
    const newTpl: DoctorDrugTemplate = {
      id: `tpl_${Date.now()}`,
      templateNumber: nextNumber,
      title: newTemplateTitle.trim() || `قالب رقم ${nextNumber}`,
      items: medications.map((m) => ({ ...m })),
    };
    onUpdateSettings({
      ...settings,
      customDrugTemplates: [...safeDrugTemplates, newTpl],
    });
    setNewTemplateTitle('');
    setSavedBanner(`تم حفظ قالب الأدوية اليدوي برقم (#${nextNumber})`);
    setTimeout(() => setSavedBanner(null), 2800);
  };

  // استدعاء قالب أدوية برقمه
  const handleRecallTemplateByNumber = (numVal: string) => {
    const num = Number(numVal.trim());
    if (!num) return;
    const found = safeDrugTemplates.find((t) => t.templateNumber === num);
    if (found) {
      setMedications((prev) => [...prev, ...found.items]);
      setTemplateNumberInput('');
    }
  };

  // تصدير قوالب الأدوية اليدوية JSON
  const handleExportDrugTemplates = () => {
    const blob = new Blob([JSON.stringify(safeDrugTemplates, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'logos-doctor-drug-templates.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  // استيراد قوالب الأدوية اليدوية JSON
  const handleImportDrugTemplates = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '[]'));
        if (Array.isArray(parsed)) {
          onUpdateSettings({
            ...settings,
            customDrugTemplates: parsed,
          });
          setSavedBanner(`تم استيراد ${parsed.length} قالب أدوية بنجاح`);
          setTimeout(() => setSavedBanner(null), 2800);
        }
      } catch {
        alert('ملف JSON غير صالح');
      }
    };
    reader.readAsText(file);
  };

  // الإملاء الصوتي المباشر وتوزيعه على الأقسام المحددة
  const startSpeechDictation = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      alert('المتصفح لا يدعم الإملاء الصوتي، اكتب النص في المربع أدناه وسنقوم بتوزيعه فوراً.');
      return;
    }
    const rec = new SR();
    rec.lang = 'ar-IQ';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onstart = () => setIsRecording(true);
    rec.onend = () => setIsRecording(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (ev: any) => {
      let full = '';
      for (let i = 0; i < ev.results.length; i++) {
        full += ev.results[i][0].transcript + ' ';
      }
      setVoiceTranscript(full.trim());
    };
    rec.start();
  };

  const applyVoiceReportToSections = () => {
    const text = voiceTranscript.trim();
    if (!text) return;
    if (voiceSections.history) {
      setHistoryOfPresentIllness((prev) => (prev ? `${prev}\n${text}` : text));
    }
    if (voiceSections.examination) {
      setGeneralExam((prev) => (prev ? `${prev}\nClinical exam dictated: ${text}` : text));
    }
    if (voiceSections.specialClinicalExams) {
      setSpecialClinicalExams((prev) => (prev ? `${prev}\n${text}` : text));
    }
    if (voiceSections.specialProcedures) {
      setSpecialProcedures((prev) => (prev ? `${prev}\n${text}` : text));
    }
    if (voiceSections.diagnosis && !diagnosis) {
      setDiagnosis(text.slice(0, 120));
    }
    if (voiceSections.referralLetter) {
      setReferralBody(
        `تحية طيبة وبعد،\nنحيل إليكم المريض (${patientName || 'المراجع'}) للتقييم التخصصي.\nملخص الحالة السريرية:\n${text}`
      );
      if (!voiceSections.history && !voiceSections.examination) {
        setActiveStage('referral');
      }
    }
    setVoiceModalOpen(false);
  };

  const handleCompleteAndPrint = (docType: PrintableDocumentPayload['docType']) => {
    const finalName = patientName.trim() || 'مراجع عيادة';
    const today = new Date().toISOString().slice(0, 10);

    onSaveVisitRecord({
      patientName: finalName,
      allergies: patientAllergies,
      diagnosis,
      historySummary: [chiefComplaint, historyOfPresentIllness].filter(Boolean).join(' — '),
      examSummary: [generalExam, specialClinicalExams, specialProcedures].filter(Boolean).join(' | '),
      medications,
      labs: selectedLabs,
      feeIqd: settings.consultationFeeIqd || 25000,
    });

    setPrintDoc({
      docType,
      patientName: finalName,
      visitDate: today,
      diagnosis,
      historySummary: [chiefComplaint, historyOfPresentIllness].filter(Boolean).join(' — '),
      examSummary: generalExam,
      labsList: selectedLabs,
      medications,
      referralTo,
      referralBody,
    });
  };

  return (
    <div className="space-y-4">
      {/* 1. بطاقة المريض النظيفة: الاسم فقط + الحساسية المحتملة + أيقونة السجل السابق */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-[240px] flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600/15 text-teal-600">
            <User className="h-4 w-4" />
          </div>
          <input
            type="text"
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder="اسم المريض..."
            className="w-full bg-transparent text-sm font-extrabold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2">
          {patientAllergies.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 py-1 text-xs font-extrabold text-rose-600 dark:text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>حساسية: {patientAllergies.join('، ')}</span>
            </span>
          )}

          {matchedPatient && (
            <button
              type="button"
              onClick={() => setShowPrevHistoryModal(true)}
              title="فتح السجل القديم للمريض"
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/35 bg-teal-600/10 px-3 py-1.5 text-xs font-extrabold text-teal-700 hover:bg-teal-600 hover:text-white dark:text-teal-300"
            >
              <History className="h-4 w-4" />
              <span>السجل السابق ({safeArray(matchedPatient.visits).length})</span>
            </button>
          )}
        </div>
      </div>

      {/* تنبيهات تعارض الحساسية الدوائية */}
      {allergyCollisionAlerts.map((alertMsg, idx) => (
        <div
          key={idx}
          className="flex items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-extrabold text-rose-700 dark:text-rose-300"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{alertMsg}</span>
        </div>
      ))}

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedBanner}</span>
        </div>
      )}

      {/* 2. شريط أيقونات مساحة العمل (من History إلى Referral) مع تكبير عند التمرير */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {stages.map((st) => {
          const Icon = st.icon;
          const isActive = activeStage === st.id;
          const isHover = hoveredStage === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onMouseEnter={() => setHoveredStage(st.id)}
              onMouseLeave={() => setHoveredStage(null)}
              onClick={() => setActiveStage(st.id)}
              className={`flex flex-col items-center justify-center rounded-2xl border px-3 py-2 transition-all duration-200 ${
                isHover ? 'z-20 -translate-y-1.5 scale-125 shadow-xl' : 'scale-100'
              } ${
                isActive
                  ? 'border-teal-600 bg-teal-600 text-white shadow-md'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="mt-1 whitespace-nowrap text-[10px] font-extrabold">
                {st.label}
              </span>
            </button>
          );
        })}

        <div className="h-7 w-px bg-slate-200 dark:bg-slate-700" />

        <button
          type="button"
          onMouseEnter={() => setHoveredStage('ai_voice')}
          onMouseLeave={() => setHoveredStage(null)}
          onClick={() => setVoiceModalOpen(true)}
          className={`flex flex-col items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-emerald-700 transition-all duration-200 dark:text-emerald-300 ${
            hoveredStage === 'ai_voice' ? '-translate-y-1.5 scale-125 bg-emerald-600 text-white shadow-xl' : ''
          }`}
        >
          <Mic className="h-5 w-5" />
          <span className="mt-1 whitespace-nowrap text-[10px] font-extrabold">
            AI Scribe الشامل
          </span>
        </button>
      </div>

      {/* 3. محتوى المرحلة النشطة (بدون أي قوالب جاهزة في التشخيص أو الفحص أو الأدوية) */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {activeStage === 'history' && (
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              التاريخ المرضي والشكوى الرئيسية (History)
            </h3>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                الشكوى الرئيسية (Chief Complaint) — يدعم الإكمال التلقائي:
              </label>
              <SmartInputBox
                value={chiefComplaint}
                onChange={setChiefComplaint}
                placeholder="اكتب حرفين لظهور الإكمال التلقائي الطبي..."
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                تفاصيل المرض الحالي والتاريخ الطبي (HPI & Past History):
              </label>
              <SmartInputBox
                multiline
                rows={5}
                value={historyOfPresentIllness}
                onChange={setHistoryOfPresentIllness}
                placeholder="تفاصيل الأعراض، المدة، الأدوية السابقة..."
              />
            </div>
          </div>
        )}

        {activeStage === 'examination' && (
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              الفحص السريري والإجراءات الخاصة (Examination)
            </h3>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                الفحص السريري العام (General & Systemic Examination):
              </label>
              <SmartInputBox
                multiline
                rows={4}
                value={generalExam}
                onChange={setGeneralExam}
                placeholder="اكتب علامات الفحص السريري (يدعم الإكمال التلقائي)..."
              />
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  الفحوصات السريرية الخاصة (Special Clinical Exams):
                </label>
                <SmartInputBox
                  multiline
                  rows={3}
                  value={specialClinicalExams}
                  onChange={setSpecialClinicalExams}
                  placeholder="مثل: Murphy sign, Lachman test, Otoscopy..."
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  البروسيجرات الخاصة في العيادة (Special Procedures):
                </label>
                <SmartInputBox
                  multiline
                  rows={3}
                  value={specialProcedures}
                  onChange={setSpecialProcedures}
                  placeholder="مثل: ECG, Nebulizer, Dressing, Ultrasound..."
                />
              </div>
            </div>
          </div>
        )}

        {activeStage === 'anatomy_3d' && (
          <HighResAnatomy3DViewer
            specialtyId={settings.specialtyId}
            onInsertClinicalFinding={(note) => {
              setGeneralExam((prev) => (prev ? `${prev}\n${note}` : note));
            }}
          />
        )}

        {activeStage === 'diagnosis' && (
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              التشخيص السريري (Diagnosis)
            </h3>
            <SmartInputBox
              multiline
              rows={4}
              value={diagnosis}
              onChange={setDiagnosis}
              placeholder="اكتب التشخيص النهائي أو التفريقي (يدعم الإكمال التلقائي عند كتابة حرفين)..."
            />
          </div>
        )}

        {activeStage === 'diagnostics' && (
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              التحاليل المختبرية والأشعة (Labs & Imaging)
            </h3>

            {/* شريط التحاليل المستمرة في الأعلى فقط */}
            {safeLabShortcuts.length > 0 && (
              <div className="rounded-2xl border border-teal-500/25 bg-teal-500/5 p-3">
                <div className="mb-2 text-[11px] font-extrabold text-teal-700 dark:text-teal-300">
                  التحاليل المستمرة السريعة:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {safeLabShortcuts.map((lab) => {
                    const exists = selectedLabs.includes(lab);
                    return (
                      <button
                        key={lab}
                        type="button"
                        onClick={() =>
                          setSelectedLabs((prev) =>
                            exists ? prev.filter((x) => x !== lab) : [...prev, lab]
                          )
                        }
                        className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                          exists
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {lab}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <SmartInputBox
                value={customLabInput}
                onChange={setCustomLabInput}
                placeholder="أضف تحليل أو أشعة يدوياً..."
              />
              <button
                type="button"
                onClick={() => {
                  if (!customLabInput.trim()) return;
                  setSelectedLabs((prev) => [...prev, customLabInput.trim()]);
                  setCustomLabInput('');
                }}
                className="shrink-0 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-teal-700"
              >
                إضافة
              </button>
            </div>

            {selectedLabs.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedLabs.map((item, i) => (
                  <span
                    key={`${item}_${i}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedLabs((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className="text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {activeStage === 'prescription' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                الوصفة الطبية (Rx) وأرشيف قوالب الأدوية اليدوية المرقّمة
              </h3>

              {/* أزرار تصدير واستيراد قوالب الأدوية */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportDrugTemplates}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>تصدير القوالب</span>
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>استيراد القوالب</span>
                  <input
                    type="file"
                    accept="application/json"
                    onChange={handleImportDrugTemplates}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* استدعاء قالب أدوية محفوظ برقمه أو اختياره */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <input
                type="number"
                min={1}
                value={templateNumberInput}
                onChange={(e) => setTemplateNumberInput(e.target.value)}
                placeholder="رقم القالب (1, 2...)"
                className="w-36 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold outline-none dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => handleRecallTemplateByNumber(templateNumberInput)}
                className="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-teal-700"
              >
                استدعاء برقم القالب
              </button>

              <div className="flex flex-wrap gap-1.5">
                {safeDrugTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setMedications((prev) => [...prev, ...tpl.items])}
                    className="rounded-xl border border-teal-600/30 bg-teal-600/10 px-2.5 py-1 text-[11px] font-extrabold text-teal-800 hover:bg-teal-600 hover:text-white dark:text-teal-300"
                  >
                    #{tpl.templateNumber} {tpl.title}
                  </button>
                ))}
              </div>
            </div>

            {/* إدخال دواء يدوياً */}
            <div className="grid grid-cols-1 gap-2 md:grid-cols-12">
              <div className="md:col-span-4">
                <SmartInputBox
                  dir="ltr"
                  value={medDraft.drugName}
                  onChange={(v) => setMedDraft({ ...medDraft, drugName: v })}
                  placeholder="اسم الدواء (Drug name)..."
                />
              </div>
              <div className="md:col-span-2">
                <input
                  dir="ltr"
                  type="text"
                  value={medDraft.dosage}
                  onChange={(e) => setMedDraft({ ...medDraft, dosage: e.target.value })}
                  placeholder="الجرعة (500mg)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="md:col-span-2">
                <input
                  type="text"
                  value={medDraft.frequency}
                  onChange={(e) => setMedDraft({ ...medDraft, frequency: e.target.value })}
                  placeholder="التكرار (1×2)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="md:col-span-2">
                <input
                  type="text"
                  value={medDraft.duration}
                  onChange={(e) => setMedDraft({ ...medDraft, duration: e.target.value })}
                  placeholder="المدة (7 أيام)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddMedication}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-teal-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة</span>
                </button>
              </div>
            </div>

            {/* قائمة الأدوية المضافة + زر حفظها كقالب مرقم */}
            {medications.length > 0 && (
              <div className="space-y-2">
                <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {medications.map((m, i) => (
                    <div key={`${m.drugName}_${i}`} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <div dir="ltr" className="font-extrabold text-slate-900 dark:text-white">
                        {i + 1}. {m.drugName} {m.dosage} —{' '}
                        <span className="text-teal-600">
                          {m.frequency} ({m.duration})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setMedications((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="text-rose-500 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newTemplateTitle}
                    onChange={(e) => setNewTemplateTitle(e.target.value)}
                    placeholder="اسم اختياري للقالب عند الحفظ..."
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={handleSaveManualDrugTemplate}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-slate-800 dark:bg-teal-700"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                    <span>حفظ هذه المجموعة كقالب أدوية مرقّم</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeStage === 'referral' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                رسالة التحويل الطبية (Medical Referral Letter)
              </h3>
              <button
                type="button"
                onClick={() => {
                  setVoiceSections({
                    history: false,
                    examination: false,
                    specialClinicalExams: false,
                    specialProcedures: false,
                    diagnosis: false,
                    diagnostics: false,
                    medications: false,
                    referralLetter: true,
                  });
                  setVoiceModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/15 px-3 py-1.5 text-xs font-extrabold text-emerald-700 hover:bg-emerald-600 hover:text-white dark:text-emerald-300"
              >
                <Mic className="h-3.5 w-3.5" />
                <span>إملاء رسالة التحويل صوتياً</span>
              </button>
            </div>
            <SmartInputBox
              value={referralTo}
              onChange={setReferralTo}
              placeholder="الجهة أو الطبيب المحوّل إليه..."
            />
            <SmartInputBox
              multiline
              rows={5}
              value={referralBody}
              onChange={setReferralBody}
              placeholder="نص رسالة التحويل وتفاصيل الحالة..."
            />
          </div>
        )}
      </div>

      {/* 4. شريط الحفظ والطباعة السريع */}
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {activeStage === 'referral' && (
          <button
            type="button"
            onClick={() => handleCompleteAndPrint('referral')}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-teal-600 bg-teal-600/10 px-4 py-2.5 text-xs font-extrabold text-teal-800 hover:bg-teal-600 hover:text-white dark:text-teal-300"
          >
            <Printer className="h-4 w-4" />
            <span>طباعة رسالة التحويل</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => handleCompleteAndPrint('prescription')}
          className="inline-flex items-center gap-2 rounded-2xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md hover:bg-teal-700"
        >
          <Printer className="h-4 w-4" />
          <span>حفظ الزيارة وطباعة الوصفة (مع الشعار والختم)</span>
        </button>
      </div>

      {/* نافذة السجل السابق للمريض المطابق */}
      {showPrevHistoryModal && matchedPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                السجل الطبي السابق — {matchedPatient.fullName}
              </h3>
              <button type="button" onClick={() => setShowPrevHistoryModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {safeArray(matchedPatient.visits).map((v) => (
                <div
                  key={v.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                >
                  <div className="flex justify-between font-extrabold text-teal-700 dark:text-teal-300">
                    <span>التشخيص: {v.diagnosis || 'غير محدد'}</span>
                    <span dir="ltr">{v.date}</span>
                  </div>
                  {v.historySummary && <p className="mt-1 text-slate-600 dark:text-slate-300">{v.historySummary}</p>}
                  {safeArray(v.medications).length > 0 && (
                    <div className="mt-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      الأدوية: {safeArray(v.medications).map((m) => m.drugName).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* نافذة الإدخال الصوتي الشامل بالـ AI */}
      {voiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-teal-600" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  الإدخال الصوتي المتكامل (AI Scribe)
                </h3>
              </div>
              <button type="button" onClick={() => setVoiceModalOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold">الأقسام المحددة للتعبئة التلقائية:</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setVoiceSections({
                      history: true,
                      examination: true,
                      specialClinicalExams: true,
                      specialProcedures: true,
                      diagnosis: true,
                      diagnostics: true,
                      medications: true,
                      referralLetter: true,
                    })
                  }
                  className="rounded-lg bg-teal-600/15 px-2.5 py-1 font-bold text-teal-700"
                >
                  تحديد الكل (متكامل)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setVoiceSections({
                      history: false,
                      examination: false,
                      specialClinicalExams: false,
                      specialProcedures: false,
                      diagnosis: false,
                      diagnostics: false,
                      medications: false,
                      referralLetter: true,
                    })
                  }
                  className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-bold text-amber-700"
                >
                  رسالة التحويل فقط
                </button>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  ['history', 'History'],
                  ['examination', 'Examination'],
                  ['specialClinicalExams', 'فحوصات سريرية خاصة'],
                  ['specialProcedures', 'بروسيجرات خاصة'],
                  ['diagnosis', 'Diagnosis'],
                  ['diagnostics', 'Labs & Imaging'],
                  ['medications', 'الأدوية'],
                  ['referralLetter', 'رسالة التحويل'],
                ] as Array<[keyof typeof voiceSections, string]>
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setVoiceSections((p) => ({ ...p, [k]: !p[k] }))}
                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-bold ${
                    voiceSections[k]
                      ? 'border-teal-600 bg-teal-600/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 text-slate-400 line-through dark:border-slate-800'
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5 text-teal-600" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-2">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={startSpeechDictation}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white ${
                    isRecording ? 'bg-rose-600 animate-pulse' : 'bg-teal-600'
                  }`}
                >
                  {isRecording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{isRecording ? 'جاري الاستماع...' : 'بدء التسجيل الصوتي'}</span>
                </button>
              </div>
              <textarea
                rows={4}
                value={voiceTranscript}
                onChange={(e) => setVoiceTranscript(e.target.value)}
                placeholder="تحدث أو اكتب ملاحظات الحالة هنا..."
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoiceModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={applyVoiceReportToSections}
                className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-teal-700"
              >
                توزيع البيانات على الأقسام
              </button>
            </div>
          </div>
        </div>
      )}

      {/* استوديو الطباعة مع شعار العيادة وختمها */}
      <PrintDocumentStudio
        isOpen={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        documentData={printDoc}
        branding={settings}
      />
    </div>
  );
}
```[cite: 10]
