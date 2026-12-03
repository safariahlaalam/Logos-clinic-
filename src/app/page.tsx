'use client';

import React, { useEffect, useState } from 'react';
import {
  Stethoscope,
  Users,
  FolderHeart,
  Wallet,
  Settings,
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  ArrowLeftRight,
} from 'lucide-react';
import { LogosVisualIdentity } from '@/components/LogosVisualIdentity';
import {
  DoctorWorkspace,
  PatientEmrRecord,
  WorkspaceClinicSettings,
} from '@/components/workspace/DoctorWorkspace';
import {
  safeArray,
  safeReadStorage,
  safeWriteStorage,
  sanitizeClinicStorage,
} from '@/lib/safeStorage';

interface QueueEntry {
  id: string;
  patientName: string;
  time: string;
  status: 'waiting' | 'in_room' | 'done';
  feePaidIqd: number;
}

const DEFAULT_SETTINGS: WorkspaceClinicSettings = {
  clinicNameAr: 'عيادة لوغوس التخصصية',
  clinicNameEn: 'LOGOS SPECIALTY CLINIC',
  doctorNameAr: 'د. أحمد الكاظمي',
  doctorNameEn: 'Dr. Ahmed Al-Kadhimi',
  specialtyId: 'internal_medicine',
  specialtyAr: 'اختصاص الأمراض الباطنية والقلبية والجهاز الهضمي',
  phone: '0770 000 0000',
  addressAr: 'بغداد — الكرادة / حي الأطباء',
  paperSize: 'A5',
  consultationFeeIqd: 25000,
  clinicLogoDataUrl: '',
  clinicStampDataUrl: '',
  stampOpacity: 0.9,
  customDrugTemplates: [],
  frequentLabShortcuts: [
    'CBC + ESR + CRP',
    'LFTs + Abdominal Ultrasound',
    'RFTs + Urinalysis',
    'HbA1c + FBS + Lipid Profile',
    'TSH + Free T4',
    'ECG 12-Lead',
  ],
};

const SUBSCRIPTION_TIERS = [
  {
    id: 'starter',
    nameAr: 'الباقة الأساسية (Starter)',
    monthlyIqd: 35000,
    yearlyIqd: 336000,
    features: ['سجل مرضى إلكتروني غير محدود', 'طباعة الوصفات A5/A4 بالشعار والختم', 'إدارة الطابور'],
  },
  {
    id: 'pro',
    nameAr: 'الباقة الاحترافية (Pro)',
    monthlyIqd: 60000,
    yearlyIqd: 576000,
    features: ['تشريح 3D فائق الدقة والتقطيع الداخلي', 'حاسبة الاستقبال والسكرتير', 'أرشيف القوالب اليدوي'],
  },
  {
    id: 'pro_ai',
    nameAr: 'الباقة الذكية (Pro AI)',
    monthlyIqd: 85000,
    yearlyIqd: 816000,
    features: ['الإدخال الصوتي الشامل AI Scribe', 'مساعد القرار السريري وتنبيهات الحساسية', 'أتمتة واتساب'],
  },
];

export default function LogosClinicMainPage() {
  const [hydrated, setHydrated] = useState(false);
  const [activeNav, setActiveNav] = useState<
    'doctor' | 'reception' | 'patients' | 'finance' | 'settings'
  >('doctor');

  const [settings, setSettings] = useState<WorkspaceClinicSettings>(DEFAULT_SETTINGS);
  const [patients, setPatients] = useState<PatientEmrRecord[]>([]);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [activePatientForDoctor, setActivePatientForDoctor] = useState('');
  const [newQueueName, setNewQueueName] = useState('');
  const [newShortcutLab, setNewShortcutLab] = useState('');
  const [settingsSavedToast, setSettingsSavedToast] = useState(false);

  // تنظيف واستعادة البيانات بأمان فور التحميل لمنع أي خطأ t.forEach
  useEffect(() => {
    sanitizeClinicStorage();
    const storedSettings = safeReadStorage<WorkspaceClinicSettings>(
      'logos_settings_v1',
      DEFAULT_SETTINGS
    );
    setSettings({
      ...DEFAULT_SETTINGS,
      ...storedSettings,
      customDrugTemplates: safeArray(storedSettings.customDrugTemplates),
      frequentLabShortcuts: safeArray(
        storedSettings.frequentLabShortcuts,
        DEFAULT_SETTINGS.frequentLabShortcuts
      ),
    });

    const storedPatients = safeReadStorage<PatientEmrRecord[]>('logos_patients_v1', [
      {
        id: 'pat_demo_1',
        fullName: 'علي حسين جاسم',
        allergies: ['Penicillin'],
        visits: [
          {
            id: 'v_1',
            date: '2026-11-15',
            diagnosis: 'Acute Gastritis',
            historySummary: 'ألم شرسوفي وحرقة بعد الطعام لمدة أسبوع',
            examSummary: 'Epigastric tenderness, soft abdomen',
            medications: [
              {
                drugName: 'Pantoprazole',
                dosage: '40mg',
                frequency: '1×1 قبل الإفطار',
                duration: '14 يوم',
                instructions: '',
              },
            ],
            labs: ['H. pylori Stool Ag', 'CBC'],
          },
        ],
      },
    ]);
    setPatients(safeArray(storedPatients));

    const storedQueue = safeReadStorage<QueueEntry[]>('logos_queue_v1', []);
    setQueue(safeArray(storedQueue));
    setHydrated(true);
  }, []);

  const updateSettingsPersist = (next: WorkspaceClinicSettings) => {
    setSettings(next);
    safeWriteStorage('logos_settings_v1', next);
    setSettingsSavedToast(true);
    setTimeout(() => setSettingsSavedToast(false), 2200);
  };

  const handleSaveVisitRecord = (payload: {
    patientName: string;
    allergies: string[];
    diagnosis: string;
    historySummary: string;
    examSummary: string;
    medications: WorkspaceClinicSettings['customDrugTemplates'][number]['items'];
    labs: string[];
    feeIqd: number;
  }) => {
    const today = new Date().toISOString().slice(0, 10);
    const visitObj = {
      id: `visit_${Date.now()}`,
      date: today,
      diagnosis: payload.diagnosis,
      historySummary: payload.historySummary,
      examSummary: payload.examSummary,
      medications: safeArray(payload.medications),
      labs: safeArray(payload.labs),
    };

    setPatients((prev) => {
      const list = safeArray(prev);
      const idx = list.findIndex(
        (p) => p.fullName.trim().toLowerCase() === payload.patientName.trim().toLowerCase()
      );
      let nextList: PatientEmrRecord[];
      if (idx >= 0) {
        nextList = list.map((p, i) =>
          i === idx
            ? {
                ...p,
                visits: [visitObj, ...safeArray(p.visits)],
              }
            : p
        );
      } else {
        nextList = [
          {
            id: `pat_${Date.now()}`,
            fullName: payload.patientName,
            allergies: safeArray(payload.allergies),
            visits: [visitObj],
          },
          ...list,
        ];
      }
      safeWriteStorage('logos_patients_v1', nextList);
      return nextList;
    });
  };

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'clinicLogoDataUrl' | 'clinicStampDataUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateSettingsPersist({
        ...settings,
        [field]: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
  };

  if (!hydrated) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-bold text-slate-600">
        جاري تهيئة نظام لوغوس الطبي...
      </div>
    );
  }

  const totalRevenueIqd = safeArray(queue).reduce((acc, q) => acc + (q.feePaidIqd || 0), 0);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* الشريط العلوي الموحد */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <LogosVisualIdentity
            size={40}
            showText
            subtitle={`${settings.clinicNameAr} • ${settings.doctorNameAr}`}
          />

          <nav className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'doctor', label: 'مساحة عمل الطبيب', icon: Stethoscope },
                { id: 'reception', label: 'الاستقبال والطابور', icon: Users },
                { id: 'patients', label: 'سجل المرضى', icon: FolderHeart },
                { id: 'finance', label: 'المالية والاشتراكات', icon: Wallet },
                { id: 'settings', label: 'إعدادات العيادة والختم', icon: Settings },
              ] as const
            ).map((nav) => {
              const Icon = nav.icon;
              const active = activeNav === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveNav(nav.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    active
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{nav.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* المحتوى الرئيسي */}
      <main className="mx-auto max-w-7xl px-4 py-5">
        {activeNav === 'doctor' && (
          <DoctorWorkspace
            key={activePatientForDoctor || 'default_ws'}
            patients={patients}
            initialPatientName={activePatientForDoctor}
            settings={settings}
            onUpdateSettings={updateSettingsPersist}
            onSaveVisitRecord={handleSaveVisitRecord}
          />
        )}

        {activeNav === 'reception' && (
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-black">الاستقبال وحاسبة السكرتير والطابور اليومي</h2>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newQueueName}
                onChange={(e) => setNewQueueName(e.target.value)}
                placeholder="اسم المراجع الجديد..."
                className="min-w-[240px] flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newQueueName.trim()) return;
                  const next = [
                    ...safeArray(queue),
                    {
                      id: `q_${Date.now()}`,
                      patientName: newQueueName.trim(),
                      time: new Date().toLocaleTimeString('ar-IQ', {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                      status: 'waiting' as const,
                      feePaidIqd: settings.consultationFeeIqd || 25000,
                    },
                  ];
                  setQueue(next);
                  safeWriteStorage('logos_queue_v1', next);
                  setNewQueueName('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة للطابور + قبض الكشفية ({settings.consultationFeeIqd.toLocaleString()} د.ع)</span>
              </button>
            </div>

            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {safeArray(queue).length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">لا يوجد مراجعون في الطابور حالياً</div>
              ) : (
                safeArray(queue).map((item, idx) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-xs">
                    <div className="font-extrabold">
                      #{idx + 1} — {item.patientName}{' '}
                      <span className="text-slate-400">({item.time})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 font-bold text-emerald-700">
                        {item.feePaidIqd.toLocaleString()} د.ع
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePatientForDoctor(item.patientName);
                          setActiveNav('doctor');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 font-extrabold text-white"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        <span>إدخال للطبيب</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = safeArray(queue).filter((q) => q.id !== item.id);
                          setQueue(next);
                          safeWriteStorage('logos_queue_v1', next);
                        }}
                        className="text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeNav === 'patients' && (
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-black">سجل المرضى الإلكتروني ({safeArray(patients).length})</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {safeArray(patients).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div>
                    <div className="text-sm font-extrabold">{p.fullName}</div>
                    <div className="text-xs text-slate-500">
                      عدد الزيارات: {safeArray(p.visits).length} • الحساسية:{' '}
                      {safeArray(p.allergies).join('، ') || 'لا يوجد'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePatientForDoctor(p.fullName);
                      setActiveNav('doctor');
                    }}
                    className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-extrabold text-white"
                  >
                    فتح في العيادة
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeNav === 'finance' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500">إيرادات اليوم المسجلة</div>
                <div className="mt-1 text-2xl font-black text-teal-600">
                  {totalRevenueIqd.toLocaleString()} د.ع
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500">قيمة الكشفية الافتراضية</div>
                <div className="mt-1 text-2xl font-black">
                  {(settings.consultationFeeIqd || 25000).toLocaleString()} د.ع
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500">إجمالي المرضى المسجلين</div>
                <div className="mt-1 text-2xl font-black">{safeArray(patients).length}</div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-4 text-base font-black">باقات الاشتراك في نظام لوغوس (LOGOS)</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {SUBSCRIPTION_TIERS.map((tier) => (
                  <div
                    key={tier.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div>
                      <div className="text-sm font-black text-teal-700 dark:text-teal-300">
                        {tier.nameAr}
                      </div>
                      <div className="mt-2 text-xl font-black">
                        {tier.monthlyIqd.toLocaleString()}{' '}
                        <span className="text-xs font-normal text-slate-500">د.ع / شهرياً</span>
                      </div>
                      <div className="text-[11px] font-bold text-emerald-600">
                        أو {tier.yearlyIqd.toLocaleString()} د.ع سنوياً (خصم 20%)
                      </div>
                      <ul className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        {tier.features.map((f) => (
                          <li key={f}>• {f}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeNav === 'settings' && (
          <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black">
                إعدادات العيادة، شعار الوصفة، ختم الطبيب، والتحاليل المستمرة
              </h2>
              {settingsSavedToast && (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>تم الحفظ تلقائياً</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs font-bold">اسم العيادة (عربي)</label>
                <input
                  type="text"
                  value={settings.clinicNameAr}
                  onChange={(e) =>
                    updateSettingsPersist({ ...settings, clinicNameAr: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="text-xs font-bold">اسم العيادة (إنكليزي)</label>
                <input
                  dir="ltr"
                  type="text"
                  value={settings.clinicNameEn}
                  onChange={(e) =>
                    updateSettingsPersist({ ...settings, clinicNameEn: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="text-xs font-bold">اسم الطبيب (عربي)</label>
                <input
                  type="text"
                  value={settings.doctorNameAr}
                  onChange={(e) =>
                    updateSettingsPersist({ ...settings, doctorNameAr: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="text-xs font-bold">الاختصاص الطبي (جرب طب الأطفال لرؤية الأشكال التوضيحية)</label>
                <select
                  value={settings.specialtyId}
                  onChange={(e) =>
                    updateSettingsPersist({ ...settings, specialtyId: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="internal_medicine">الباطنية والقلبية والجهاز الهضمي</option>
                  <option value="pediatrics">طب الأطفال وحديثي الولادة (Pediatrics)</option>
                  <option value="general_surgery">الجراحة العامة</option>
                  <option value="orthopedics">جراحة العظام والمفاصل</option>
                  <option value="obgyn">النسائية والتوليد</option>
                  <option value="ent">الأنف والأذن والحنجرة</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold">مقاس الطباعة</label>
                <select
                  value={settings.paperSize}
                  onChange={(e) =>
                    updateSettingsPersist({
                      ...settings,
                      paperSize: e.target.value as 'A5' | 'A4',
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="A5">A5 (وصفة طبية قياسية)</option>
                  <option value="A4">A4 (ورقة كاملة)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold">أجور الكشفية (دينار عراقي)</label>
                <input
                  type="number"
                  value={settings.consultationFeeIqd}
                  onChange={(e) =>
                    updateSettingsPersist({
                      ...settings,
                      consultationFeeIqd: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            {/* رفع شعار العيادة وختم العيادة */}
            <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="text-xs font-extrabold">
                  شعار العيادة أعلى الوصفة (عند عدم الرفع يظهر شعار لوغوس الافتراضي)
                </div>
                <div className="mt-3 flex items-center gap-4">
                  {settings.clinicLogoDataUrl ? (
                    <img
                      src={settings.clinicLogoDataUrl}
                      alt="شعار العيادة"
                      className="h-14 w-14 rounded-xl border object-contain p-1"
                    />
                  ) : (
                    <LogosVisualIdentity size={54} />
                  )}
                  <div className="flex flex-col gap-1.5">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-extrabold text-white">
                      <Upload className="h-3.5 w-3.5" />
                      <span>رفع شعار العيادة</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleImageUpload(e, 'clinicLogoDataUrl')}
                        className="hidden"
                      />
                    </label>
                    {settings.clinicLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSettingsPersist({ ...settings, clinicLogoDataUrl: '' })
                        }
                        className="text-right text-[11px] font-bold text-rose-500"
                      >
                        إزالة والعودة لشعار لوغوس الافتراضي
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="text-xs font-extrabold">
                  ختم العيادة والطبيب (يظهر في أسفل الوصفة عند الطباعة)
                </div>
                <div className="mt-3 flex items-center gap-4">
                  {settings.clinicStampDataUrl ? (
                    <img
                      src={settings.clinicStampDataUrl}
                      alt="ختم العيادة"
                      className="h-16 w-24 rounded-xl border object-contain p-1"
                    />
                  ) : (
                    <div className="flex h-16 w-24 items-center justify-center rounded-xl border border-dashed border-slate-300 text-[10px] text-slate-400">
                      لا يوجد ختم
                    </div>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-white dark:bg-teal-700">
                      <Upload className="h-3.5 w-3.5" />
                      <span>رفع صورة الختم</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleImageUpload(e, 'clinicStampDataUrl')}
                        className="hidden"
                      />
                    </label>
                    {settings.clinicStampDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSettingsPersist({ ...settings, clinicStampDataUrl: '' })
                        }
                        className="text-right text-[11px] font-bold text-rose-500"
                      >
                        حذف الختم
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* تخصيص التحاليل المستمرة السريعة */}
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="text-xs font-extrabold">
                التحاليل المستمرة السريعة (تظهر في أعلى صفحة التحاليل فقط):
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newShortcutLab}
                  onChange={(e) => setNewShortcutLab(e.target.value)}
                  placeholder="أضف تحليل مستمر..."
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newShortcutLab.trim()) return;
                    updateSettingsPersist({
                      ...settings,
                      frequentLabShortcuts: [
                        ...safeArray(settings.frequentLabShortcuts),
                        newShortcutLab.trim(),
                      ],
                    });
                    setNewShortcutLab('');
                  }}
                  className="rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-extrabold text-white"
                >
                  إضافة
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {safeArray(settings.frequentLabShortcuts).map((lab) => (
                  <span
                    key={lab}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1 text-xs font-bold dark:bg-slate-800"
                  >
                    <span>{lab}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettingsPersist({
                          ...settings,
                          frequentLabShortcuts: safeArray(settings.frequentLabShortcuts).filter(
                            (x) => x !== lab
                          ),
                        })
                      }
                      className="text-rose-500"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
