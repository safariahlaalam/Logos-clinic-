'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  FlaskConical,
  Image as ImageIcon,
  Palette,
  Pill,
  Search,
  Settings,
  Sparkles,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react';
import * as SpecialtiesModule from '@/config/specialties';
import { SpecialtyBlueprint } from '@/config/specialties';
import {
  ClinicBookingSettings,
  ExternalDestination,
  QueueItem,
  StructuredPrescription,
} from '@/types/logos';
import { EmrPatientProfile, EmrVisitRecord } from '@/lib/emr-db';
import DoctorWorkspace from '@/components/workspace/DoctorWorkspace';
import { ActivePatientDetails } from '@/components/patient/PatientContextDrawer';
import ClinicBookingDesk from '@/components/ClinicBookingDesk';

type MainWorkspaceTab = 'doctor' | 'reception' | 'records' | 'settings';

const STORAGE_KEYS = {
  SETTINGS: 'logos_clinic_settings_v2',
  QUEUE: 'logos_clinic_queue_v2',
  VISITS: 'logos_emr_visits_v2',
  PROFILES: 'logos_emr_profiles_v2',
  AI_COUNT: 'logos_ai_usage_count_v2',
};

const FALLBACK_SPECIALTIES: SpecialtyBlueprint[] = [
  {
    id: 'dentistry',
    nameAr: 'طب وجراحة الفم والأسنان',
    nameEn: 'Dentistry & Oral Surgery',
    category: 'dentistry',
    accentHex: '#0F766E',
    defaultFollowUpDays: 7,
    quickLabs: ['OPG Panoramic X-Ray', 'CBCT 3D Scan', 'Periapical X-Ray'],
  } as SpecialtyBlueprint,
  {
    id: 'internal-medicine',
    nameAr: 'الباطنية والقلبية والسكري',
    nameEn: 'Internal Medicine',
    category: 'medical',
    accentHex: '#236B58',
    defaultFollowUpDays: 14,
    quickLabs: ['CBC', 'HbA1c', 'Fasting Blood Sugar', 'Lipid Profile', 'Renal Function', 'Liver Function', 'ECG'],
  } as SpecialtyBlueprint,
  {
    id: 'pediatrics',
    nameAr: 'طب الأطفال وحديثي الولادة',
    nameEn: 'Pediatrics',
    category: 'medical',
    accentHex: '#0369A1',
    defaultFollowUpDays: 5,
    quickLabs: ['CBC', 'CRP', 'GUE (Urine)', 'GSE (Stool)', 'Serum Bilirubin'],
  } as SpecialtyBlueprint,
  {
    id: 'obgyn',
    nameAr: 'النسائية والتوليد والعقم',
    nameEn: 'OB/GYN',
    category: 'surgical',
    accentHex: '#9D174D',
    defaultFollowUpDays: 14,
    quickLabs: ['Pelvic Ultrasound', 'Beta-hCG', 'CBC', 'GUE', 'TSH', 'Prolactin'],
  } as SpecialtyBlueprint,
  {
    id: 'orthopedics',
    nameAr: 'جراحة العظام والكسور والمفاصل',
    nameEn: 'Orthopedics',
    category: 'surgical',
    accentHex: '#1E40AF',
    defaultFollowUpDays: 10,
    quickLabs: ['X-Ray', 'MRI', 'Vitamin D3', 'Serum Calcium', 'Uric Acid', 'RF & Anti-CCP'],
  } as SpecialtyBlueprint,
  {
    id: 'general-surgery',
    nameAr: 'الجراحة العامة والناظورية',
    nameEn: 'General Surgery',
    category: 'surgical',
    accentHex: '#334155',
    defaultFollowUpDays: 7,
    quickLabs: ['Abdominal Ultrasound', 'CBC', 'PT / INR', 'Blood Group & Rh', 'Viral Screen'],
  } as SpecialtyBlueprint,
  {
    id: 'dermatology',
    nameAr: 'الأمراض الجلدية والتجميل والليزر',
    nameEn: 'Dermatology & Aesthetics',
    category: 'medical',
    accentHex: '#7C3AED',
    defaultFollowUpDays: 14,
    quickLabs: ['CBC', 'Serum Ferritin', 'Vitamin D3', 'Zinc', 'Hormonal Profile'],
  } as SpecialtyBlueprint,
  {
    id: 'ent',
    nameAr: 'الأنف والأذن والحنجرة',
    nameEn: 'ENT',
    category: 'surgical',
    accentHex: '#0E7490',
    defaultFollowUpDays: 7,
    quickLabs: ['CT Sinuses', 'Audiometry', 'Tympanometry', 'CBC', 'ASO Titre'],
  } as SpecialtyBlueprint,
];

const ACCENT_PRESETS = [
  { label: 'أخضر زمردي', hex: '#236B58' },
  { label: 'تيل طبي', hex: '#0F766E' },
  { label: 'أزرق كحلي', hex: '#1E40AF' },
  { label: 'رمادي داكن', hex: '#18181B' },
  { label: 'بنفسجي هادئ', hex: '#6D28D9' },
  { label: 'عنابي طبي', hex: '#9D174D' },
];

const DEFAULT_SETTINGS: ClinicBookingSettings = {
  clinicId: 'clinic-main-01',
  clinicName: 'عيادة لوغوس التخصصية',
  doctorName: 'د. الطبيب المعالج',
  whatsappNumber: '',
  phoneNumberId: '',
  googleReviewUrl: '',
  workStartTime: '16:00',
  avgConsultMinutes: 15,
  reminderLeadMinutes: 180,
  confirmationGraceMinutes: 30,
  delayOffsetMinutes: 0,
  autoReplacementEnabled: true,
  newVisitFee: 25000,
  followUpFee: 10000,
  specialtyId: 'dentistry',
  customAccentHex: '#236B58',
  showAnatomicalWatermark: false,
  onboardingCompleted: false,
};

const DESTINATION_LABELS: Record<ExternalDestination, string> = {
  lab: 'المختبر',
  radiology: 'مختبر الأشعة',
  pharmacy: 'الصيدلية',
};

export default function ClinicPlatformPage() {
  // استخراج قائمة التخصصات من ملف الإعدادات أو استخدام القائمة الاحتياطية
  const availableSpecialties = useMemo<SpecialtyBlueprint[]>(() => {
    const mod = SpecialtiesModule as Record<string, unknown>;
    if (Array.isArray(mod.SPECIALTIES) && mod.SPECIALTIES.length > 0) {
      return mod.SPECIALTIES as SpecialtyBlueprint[];
    }
    if (
      Array.isArray(mod.SPECIALTY_BLUEPRINTS) &&
      mod.SPECIALTY_BLUEPRINTS.length > 0
    ) {
      return mod.SPECIALTY_BLUEPRINTS as SpecialtyBlueprint[];
    }
    return FALLBACK_SPECIALTIES;
  }, []);

  const [isHydrated, setIsHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<MainWorkspaceTab>('doctor');

  // الحالات الأساسية للعيادة
  const [clinicSettings, setClinicSettings] =
    useState<ClinicBookingSettings>(DEFAULT_SETTINGS);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [visits, setVisits] = useState<EmrVisitRecord[]>([]);
  const [profiles, setProfiles] = useState<Record<string, EmrPatientProfile>>({});
  const [activeQueueItem, setActiveQueueItem] = useState<QueueItem | null>(null);
  const [aiUsageCount, setAiUsageCount] = useState<number>(0);

  // بحث سجل المرضى
  const [recordsSearch, setRecordsSearch] = useState('');
  const [settingsSavedBanner, setSettingsSavedBanner] = useState(false);

  // تحميل البيانات المحفوظة محلياً عند فتح التطبيق
  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (savedSettings) {
        setClinicSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) });
      }
      const savedQueue = localStorage.getItem(STORAGE_KEYS.QUEUE);
      if (savedQueue) {
        setQueue(JSON.parse(savedQueue));
      }
      const savedVisits = localStorage.getItem(STORAGE_KEYS.VISITS);
      if (savedVisits) {
        setVisits(JSON.parse(savedVisits));
      }
      const savedProfiles = localStorage.getItem(STORAGE_KEYS.PROFILES);
      if (savedProfiles) {
        setProfiles(JSON.parse(savedProfiles));
      }
      const savedAi = localStorage.getItem(STORAGE_KEYS.AI_COUNT);
      if (savedAi) {
        setAiUsageCount(Number(savedAi) || 0);
      }
    } catch {
      // تجاهل أخطاء قراءة التخزين المحلي
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // مزامنة التغييرات تلقائياً مع التخزين المحلي
  const persistSettings = (next: ClinicBookingSettings) => {
    setClinicSettings(next);
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const persistQueue = (next: QueueItem[]) => {
    setQueue(next);
    try {
      localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const persistVisitsAndProfiles = (
    nextVisits: EmrVisitRecord[],
    nextProfiles: Record<string, EmrPatientProfile>
  ) => {
    setVisits(nextVisits);
    setProfiles(nextProfiles);
    try {
      localStorage.setItem(STORAGE_KEYS.VISITS, JSON.stringify(nextVisits));
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(nextProfiles));
    } catch {
      // ignore
    }
  };

  // التخصص الحالي للعيادة
  const activeSpecialty = useMemo<SpecialtyBlueprint>(() => {
    return (
      availableSpecialties.find((s) => s.id === clinicSettings.specialtyId) ||
      availableSpecialties[0]
    );
  }, [availableSpecialties, clinicSettings.specialtyId]);

  const accentHex =
    clinicSettings.customAccentHex || activeSpecialty.accentHex || '#236B58';

  // الملف الطبي والزيارات السابقة للمريض النشط حالياً عند الطبيب
  const activePatientKey = useMemo(() => {
    if (!activeQueueItem) return '';
    return (
      activeQueueItem.patientPhone?.trim() ||
      activeQueueItem.patientName?.trim().toLowerCase() ||
      ''
    );
  }, [activeQueueItem]);

  const activeEmrProfile = useMemo<EmrPatientProfile | null>(() => {
    if (!activePatientKey) return null;
    return profiles[activePatientKey] || null;
  }, [profiles, activePatientKey]);

  const activePastVisits = useMemo<EmrVisitRecord[]>(() => {
    if (!activeQueueItem) return [];
    const targetName = activeQueueItem.patientName?.trim().toLowerCase();
    const targetPhone = activeQueueItem.patientPhone?.trim();
    return visits.filter((v) => {
      const vName = (v.prescription?.patientName || '').trim().toLowerCase();
      const vPhone = (v.prescription?.patientPhone || '').trim();
      if (targetPhone && vPhone && targetPhone === vPhone) return true;
      return Boolean(targetName && vName && targetName === vName);
    });
  }, [visits, activeQueueItem]);

  // إحصاءات شريط التنقل العلوي
  const queueBadges = useMemo(() => {
    const waiting = queue.filter(
      (q) =>
        q.status === 'waiting' ||
        q.status === 'confirmed' ||
        q.status === 'awaiting-confirmation' ||
        q.status === 'in-progress'
    ).length;
    const sentOut = queue.filter((q) => q.status === 'awaiting-labs').length;
    return { waiting, sentOut };
  }, [queue]);

  // استدعاء مريض من الاستقبال إلى شاشة الطبيب
  const handleSelectPatientForDoctor = (item: QueueItem) => {
    setActiveQueueItem(item);
    setActiveTab('doctor');
  };

  // حفظ الكشف أو تحويل المراجع إلى (المختبر / مختبر الأشعة / الصيدلية)
  const handleSaveVisit = (
    prescription: StructuredPrescription,
    patientDetails: ActivePatientDetails,
    options?: {
      sendToDestination?: ExternalDestination;
      completeQueue?: boolean;
    }
  ) => {
    const patientName =
      patientDetails.fullName.trim() ||
      prescription.patientName?.trim() ||
      'مراجع';
    const patientPhone =
      patientDetails.phone.trim() || prescription.patientPhone?.trim() || '';
    const profileKey = patientPhone || patientName.toLowerCase();

    // 1. تحديث أو إنشاء ملف المريض في السجل المحلي
    const existingProfile = profiles[profileKey];
    const updatedProfile: EmrPatientProfile = {
      ...(existingProfile || {}),
      id: existingProfile?.id || `pat-${Date.now()}`,
      fullName: patientName,
      phone: patientPhone,
      age: patientDetails.age || existingProfile?.age || '',
      sex: patientDetails.sex || existingProfile?.sex || 'male',
      weightKg: patientDetails.weightKg
        ? Number(patientDetails.weightKg)
        : existingProfile?.weightKg,
      heightCm: patientDetails.heightCm
        ? Number(patientDetails.heightCm)
        : existingProfile?.heightCm,
      bloodType: patientDetails.bloodType || existingProfile?.bloodType || '',
      allergies: patientDetails.allergies || existingProfile?.allergies || '',
      chronicConditions:
        patientDetails.chronicConditions ||
        existingProfile?.chronicConditions ||
        '',
      updatedAt: new Date().toISOString(),
    } as EmrPatientProfile;

    // 2. إضافة سجل الزيارة
    const newVisitRecord: EmrVisitRecord = {
      id: `visit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      patientId: updatedProfile.id,
      createdAt: new Date().toISOString(),
      prescription: {
        ...prescription,
        patientName,
        patientPhone,
      },
    } as EmrVisitRecord;

    persistVisitsAndProfiles(
      [newVisitRecord, ...visits],
      { ...profiles, [profileKey]: updatedProfile }
    );

    // 3. تحديث حالة الطابور (إما إرسال خارجي للمختبر/الأشعة/الصيدلية أو إنهاء الكشف)
    const sendDest = options?.sendToDestination;

    if (sendDest) {
      const orderSummary =
        sendDest === 'pharmacy'
          ? prescription.medications.map((m) => m.name).join('، ') ||
            'وصفة دوائية'
          : (prescription.labs || []).join('، ') ||
            `فحوصات ${DESTINATION_LABELS[sendDest]}`;

      if (activeQueueItem) {
        const nextQueue = queue.map((q) =>
          q.id === activeQueueItem.id
            ? {
                ...q,
                patientName,
                patientPhone: patientPhone || q.patientPhone,
                status: 'awaiting-labs' as const,
                sentDestination: sendDest,
                sentToLabsAt: new Date().toISOString(),
                labOrderSummary: orderSummary,
                initialPrescription: prescription,
              }
            : q
        );
        persistQueue(nextQueue);
      } else {
        // في حال كان المراجع دخل مباشرة للطبيب دون المرور بالسكرتير مسبقاً
        const maxTicket = queue.reduce(
          (max, item) => Math.max(max, item.ticketNumber || 0),
          0
        );
        const nowIso = new Date().toISOString();
        const createdItem: QueueItem = {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          clinicId: clinicSettings.clinicId,
          ticketNumber: maxTicket + 1,
          patientName,
          patientPhone,
          age: patientDetails.age || undefined,
          gender: patientDetails.sex,
          visitType: 'new',
          status: 'awaiting-labs',
          sentDestination: sendDest,
          feeAmount: 0,
          isFreeReentry: true,
          bookedAt: nowIso,
          expectedStartTime: nowIso,
          expectedTimeFormatted: new Date().toLocaleTimeString('ar-IQ', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          estimatedWaitMinutes: 0,
          source: 'reception',
          sentToLabsAt: nowIso,
          labOrderSummary: orderSummary,
          initialPrescription: prescription,
        };
        persistQueue([...queue, createdItem]);
      }
    } else if (activeQueueItem) {
      const nextQueue = queue.map((q) =>
        q.id === activeQueueItem.id
          ? {
              ...q,
              patientName,
              patientPhone: patientPhone || q.patientPhone,
              status: 'completed' as const,
            }
          : q
      );
      persistQueue(nextQueue);
    }
  };

  // رفع صورة الشعار أو الختم وتحويلها إلى Base64 للتخزين المحلي والطباعة
  const handleImageUpload = (
    file: File | undefined,
    field: 'clinicLogoUrl' | 'stampImageUrl'
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        persistSettings({
          ...clinicSettings,
          [field]: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  // تصفية سجل الزيارات في تبويب السجل الطبي
  const filteredVisits = useMemo(() => {
    if (!recordsSearch.trim()) return visits;
    const q = recordsSearch.toLowerCase().trim();
    return visits.filter((v) => {
      const pName = (v.prescription?.patientName || '').toLowerCase();
      const pPhone = v.prescription?.patientPhone || '';
      const diag = (v.prescription?.diagnosis || '').toLowerCase();
      return pName.includes(q) || pPhone.includes(q) || diag.includes(q);
    });
  }, [visits, recordsSearch]);

  if (!isHydrated) {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-zinc-50 text-xs font-bold text-zinc-500 dark:bg-zinc-950"
      >
        جاري تحميل نظام العيادة...
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-zinc-50/80 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
    >
      {/* ===================================================================== */}
      {/* 1. نافذة الإعداد السريع لأول مرة (Onboarding Modal)                   */}
      {/* ===================================================================== */}
      {!clinicSettings.onboardingCompleted && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-2xl text-white"
                style={{ backgroundColor: accentHex }}
              >
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-zinc-900 dark:text-zinc-50">
                  إعداد بيانات العيادة والطبيب
                </h2>
                <p className="text-xs text-zinc-500">
                  تظهر هذه البيانات تلقائياً في ترويسة الوصفات الطبية ورسائل الاستقبال
                </p>
              </div>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  اسم الطبيب
                </label>
                <input
                  type="text"
                  value={clinicSettings.doctorName}
                  onChange={(e) =>
                    setClinicSettings({
                      ...clinicSettings,
                      doctorName: e.target.value,
                    })
                  }
                  placeholder="مثال: د. علي حسن الربيعي"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-bold outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  اسم العيادة أو المركز الطبي
                </label>
                <input
                  type="text"
                  value={clinicSettings.clinicName}
                  onChange={(e) =>
                    setClinicSettings({
                      ...clinicSettings,
                      clinicName: e.target.value,
                    })
                  }
                  placeholder="مثال: عيادة النور التخصصية"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-bold outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  الاختصاص الطبي
                </label>
                <select
                  value={clinicSettings.specialtyId}
                  onChange={(e) => {
                    const spec = availableSpecialties.find(
                      (s) => s.id === e.target.value
                    );
                    setClinicSettings({
                      ...clinicSettings,
                      specialtyId: e.target.value,
                      customAccentHex:
                        spec?.accentHex || clinicSettings.customAccentHex,
                    });
                  }}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-bold outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-800"
                >
                  {availableSpecialties.map((spec) => (
                    <option key={spec.id} value={spec.id}>
                      {spec.nameAr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    كشفية المراجع الجديد (د.ع)
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={clinicSettings.newVisitFee}
                    onChange={(e) =>
                      setClinicSettings({
                        ...clinicSettings,
                        newVisitFee: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs font-bold outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    كشفية المراجعة (د.ع)
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={clinicSettings.followUpFee}
                    onChange={(e) =>
                      setClinicSettings({
                        ...clinicSettings,
                        followUpFee: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs font-bold outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() =>
                  persistSettings({
                    ...clinicSettings,
                    onboardingCompleted: true,
                  })
                }
                style={{ backgroundColor: accentHex }}
                className="w-full rounded-xl py-3 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95"
              >
                حفظ وبدء العمل في العيادة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. شريط التنقل العلوي الهادئ (Vercel-Style Minimal Header)            */}
      {/* ===================================================================== */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/90 bg-white/90 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* هوية العيادة */}
          <div className="flex items-center gap-3">
            {clinicSettings.clinicLogoUrl ? (
              <img
                src={clinicSettings.clinicLogoUrl}
                alt="شعار العيادة"
                className="h-9 w-9 rounded-xl border border-zinc-200 object-cover dark:border-zinc-800"
              />
            ) : (
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs"
                style={{ backgroundColor: accentHex }}
              >
                <Stethoscope className="h-4 w-4" />
              </div>
            )}

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-black text-zinc-900 dark:text-zinc-50">
                  {clinicSettings.clinicName || 'العيادة'}
                </h1>
                <span className="hidden rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-bold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 sm:inline-block">
                  {activeSpecialty.nameAr}
                </span>
              </div>
              <p className="text-[11px] font-medium text-zinc-500">
                {clinicSettings.doctorName}
              </p>
            </div>
          </div>

          {/* أزرار التبديل بين الأقسام الأربعة */}
          <nav className="flex items-center gap-1 rounded-2xl border border-zinc-200 bg-zinc-50/90 p-1 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setActiveTab('doctor')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                activeTab === 'doctor'
                  ? 'text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
              style={
                activeTab === 'doctor' ? { backgroundColor: accentHex } : undefined
              }
            >
              <Stethoscope className="h-3.5 w-3.5" />
              <span>الطبيب</span>
              {activeQueueItem && (
                <span className="rounded-full bg-white/25 px-1.5 text-[10px] font-black">
                  #{activeQueueItem.ticketNumber}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reception')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                activeTab === 'reception'
                  ? 'text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
              style={
                activeTab === 'reception'
                  ? { backgroundColor: accentHex }
                  : undefined
              }
            >
              <Users className="h-3.5 w-3.5" />
              <span>الاستقبال</span>
              {(queueBadges.waiting > 0 || queueBadges.sentOut > 0) && (
                <span
                  className={`rounded-full px-1.5 text-[10px] font-extrabold ${
                    activeTab === 'reception'
                      ? 'bg-white/25 text-white'
                      : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {queueBadges.waiting + queueBadges.sentOut}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('records')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                activeTab === 'records'
                  ? 'text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
              style={
                activeTab === 'records'
                  ? { backgroundColor: accentHex }
                  : undefined
              }
            >
              <FileText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">سجل المرضى</span>
              <span className="sm:hidden">السجل</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                activeTab === 'settings'
                  ? 'text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
              style={
                activeTab === 'settings'
                  ? { backgroundColor: accentHex }
                  : undefined
              }
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">الإعدادات</span>
            </button>
          </nav>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* 3. المحتوى الرئيسي حسب التبويب النشط                                  */}
      {/* ===================================================================== */}
      <main className="px-4 pt-5">
        {/* التبويب 1: مساحة عمل الطبيب */}
        {activeTab === 'doctor' && (
          <DoctorWorkspace
            specialty={activeSpecialty}
            clinicSettings={clinicSettings}
            activeQueueItem={activeQueueItem}
            emrProfile={activeEmrProfile}
            pastVisits={activePastVisits}
            onSaveVisit={handleSaveVisit}
            onClearActivePatient={() => setActiveQueueItem(null)}
            onAiUsageIncrement={() => {
              const next = aiUsageCount + 1;
              setAiUsageCount(next);
              try {
                localStorage.setItem(STORAGE_KEYS.AI_COUNT, String(next));
              } catch {
                // ignore
              }
            }}
          />
        )}

        {/* التبويب 2: مكتب الاستقبال والطابور */}
        {activeTab === 'reception' && (
          <ClinicBookingDesk
            queue={queue}
            onUpdateQueue={persistQueue}
            clinicSettings={clinicSettings}
            onSelectPatientForDoctor={handleSelectPatientForDoctor}
            accentHex={accentHex}
          />
        )}

        {/* التبويب 3: سجل المرضى والزيارات المحفوظة */}
        {activeTab === 'records' && (
          <div className="mx-auto max-w-5xl space-y-4 pb-16">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <h2 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                  سجل المرضى والوصفات المحفوظة ({visits.length})
                </h2>
                <p className="text-xs text-zinc-500">
                  جميع الزيارات محفوظة محلياً ويمكن استدعاء أي مريض للكشف بنقرة واحدة
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={recordsSearch}
                  onChange={(e) => setRecordsSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو الهاتف أو التشخيص..."
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-8 pl-3 text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>

            {filteredVisits.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-200 bg-white py-12 text-center text-xs text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900">
                لا توجد زيارات مسجلة مطابقة للبحث.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredVisits.map((visit) => {
                  const rx = visit.prescription;
                  return (
                    <div
                      key={visit.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                            {rx?.patientName || 'مراجع'}
                          </span>
                          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {rx?.diagnosis || 'متابعة سريرية'}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                            <Calendar className="h-3 w-3" />
                            {new Date(visit.createdAt).toLocaleDateString('ar-IQ')}
                          </span>
                        </div>

                        {rx?.medications && rx.medications.length > 0 && (
                          <p className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                            <Pill className="h-3.5 w-3.5" style={{ color: accentHex }} />
                            <span>
                              {rx.medications.map((m) => m.name).join('، ')}
                            </span>
                          </p>
                        )}

                        {rx?.labs && rx.labs.length > 0 && (
                          <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                            <FlaskConical className="h-3.5 w-3.5" />
                            <span>{rx.labs.join('، ')}</span>
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const nowIso = new Date().toISOString();
                          const recalledItem: QueueItem = {
                            id: `recall-${Date.now()}`,
                            clinicId: clinicSettings.clinicId,
                            ticketNumber: 0,
                            patientName: rx?.patientName || 'مراجع',
                            patientPhone: rx?.patientPhone || '',
                            age: rx?.age,
                            gender: rx?.gender,
                            visitType: 'follow-up',
                            status: 'in-progress',
                            feeAmount: 0,
                            bookedAt: nowIso,
                            expectedStartTime: nowIso,
                            expectedTimeFormatted: '',
                            estimatedWaitMinutes: 0,
                            source: 'reception',
                            initialPrescription: rx,
                          };
                          setActiveQueueItem(recalledItem);
                          setActiveTab('doctor');
                        }}
                        style={{ backgroundColor: accentHex }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:opacity-95"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>فتح في شاشة الطبيب</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* التبويب 4: إعدادات العيادة والهوية والطباعة */}
        {activeTab === 'settings' && (
          <div className="mx-auto max-w-3xl space-y-5 pb-16">
            {settingsSavedBanner && (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>تم حفظ إعدادات العيادة بنجاح</span>
              </div>
            )}

            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center gap-2 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                <Building2 className="h-4 w-4" style={{ color: accentHex }} />
                <h2 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                  البيانات الأساسية والتخصص
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-600 dark:text-zinc-400">
                    اسم الطبيب
                  </label>
                  <input
                    type="text"
                    value={clinicSettings.doctorName}
                    onChange={(e) =>
                      persistSettings({
                        ...clinicSettings,
                        doctorName: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-bold outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-600 dark:text-zinc-400">
                    اسم العيادة
                  </label>
                  <input
                    type="text"
                    value={clinicSettings.clinicName}
                    onChange={(e) =>
                      persistSettings({
                        ...clinicSettings,
                        clinicName: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-bold outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-600 dark:text-zinc-400">
                    التخصص الطبي
                  </label>
                  <select
                    value={clinicSettings.specialtyId}
                    onChange={(e) => {
                      const spec = availableSpecialties.find(
                        (s) => s.id === e.target.value
                      );
                      persistSettings({
                        ...clinicSettings,
                        specialtyId: e.target.value,
                        customAccentHex:
                          spec?.accentHex || clinicSettings.customAccentHex,
                      });
                    }}
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-bold outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    {availableSpecialties.map((spec) => (
                      <option key={spec.id} value={spec.id}>
                        {spec.nameAr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-600 dark:text-zinc-400">
                    رقم واتساب العيادة
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={clinicSettings.whatsappNumber}
                    onChange={(e) =>
                      persistSettings({
                        ...clinicSettings,
                        whatsappNumber: e.target.value,
                      })
                    }
                    placeholder="0770 000 0000"
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-left text-xs outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-600 dark:text-zinc-400">
                    كشفية المراجع الجديد (د.ع)
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={clinicSettings.newVisitFee}
                    onChange={(e) =>
                      persistSettings({
                        ...clinicSettings,
                        newVisitFee: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-left text-xs font-bold outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-600 dark:text-zinc-400">
                    كشفية المراجعة (د.ع)
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={clinicSettings.followUpFee}
                    onChange={(e) =>
                      persistSettings({
                        ...clinicSettings,
                        followUpFee: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-left text-xs font-bold outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </div>
            </div>

            {/* الهوية البصرية والشعار والختم */}
            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center gap-2 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                <Palette className="h-4 w-4" style={{ color: accentHex }} />
                <h2 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                  الهوية البصرية وشعار وختم الوصفة الطبية
                </h2>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  لون العيادة المميز
                </label>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() =>
                        persistSettings({
                          ...clinicSettings,
                          customAccentHex: preset.hex,
                        })
                      }
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        accentHex === preset.hex
                          ? 'border-zinc-900 bg-zinc-100 dark:border-zinc-100 dark:bg-zinc-800'
                          : 'border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-950'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 dark:border-zinc-700">
                  <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
                    <ImageIcon className="h-5 w-5 text-zinc-400" />
                    <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                      رفع شعار العيادة (Logo)
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      يظهر في أعلى الوصفة والشريط العلوي
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleImageUpload(e.target.files?.[0], 'clinicLogoUrl')
                      }
                      className="hidden"
                    />
                  </label>
                  {clinicSettings.clinicLogoUrl && (
                    <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800">
                      <img
                        src={clinicSettings.clinicLogoUrl}
                        alt="Logo preview"
                        className="h-10 w-10 rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          persistSettings({
                            ...clinicSettings,
                            clinicLogoUrl: undefined,
                          })
                        }
                        className="text-[11px] font-bold text-rose-600"
                      >
                        إزالة
                      </button>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-dashed border-zinc-300 p-4 dark:border-zinc-700">
                  <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
                    <ImageIcon className="h-5 w-5 text-zinc-400" />
                    <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                      رفع صورة ختم الطبيب (Stamp)
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      يُطبع أسفل الوصفة الطبية تلقائياً
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleImageUpload(e.target.files?.[0], 'stampImageUrl')
                      }
                      className="hidden"
                    />
                  </label>
                  {clinicSettings.stampImageUrl && (
                    <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800">
                      <img
                        src={clinicSettings.stampImageUrl}
                        alt="Stamp preview"
                        className="h-10 w-20 rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          persistSettings({
                            ...clinicSettings,
                            stampImageUrl: undefined,
                          })
                        }
                        className="text-[11px] font-bold text-rose-600"
                      >
                        إزالة
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    persistSettings(clinicSettings);
                    setSettingsSavedBanner(true);
                    setTimeout(() => setSettingsSavedBanner(false), 3000);
                  }}
                  style={{ backgroundColor: accentHex }}
                  className="rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                >
                  حفظ الإعدادات
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
