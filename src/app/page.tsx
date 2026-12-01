'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ClinicBookingSettings,
  MedicationItem,
  QueueItem,
  StructuredPrescription,
  VisitRecoveryRecord,
} from '@/types/logos';
import {
  SPECIALTIES_CONFIG as RAW_SPECIALTIES_CONFIG,
  SPECIALTY_CATEGORIES as RAW_SPECIALTY_CATEGORIES,
} from '@/config/specialties';
import LicenseGate from '@/components/LicenseGate';
import {
  StoredLicenseSession,
  evaluateFeatureAccess,
  getStoredLicenseSession,
  incrementLocalQuotaUsage,
  isDeviceRemotelyWiped,
} from '@/lib/license-guard';
import {
  EmrPatientProfile,
  EmrVisitRecord,
  buildEmrBackupBundle,
  restoreEmrBackupBundle,
} from '@/lib/emr-db';
import ClinicalCalculatorCard from '@/components/ClinicalCalculatorCard';
import {
  buildGoogleReviewRewardMessage,
  buildRecoveryFollowUpMessage,
  buildWhatsAppLink,
} from '@/lib/clinical-calculators';
import { DEFAULT_CLINIC_SETTINGS, recalculateDynamicQueue } from '@/lib/booking-engine';
import DynamicQueueBoard from '@/components/DynamicQueueBoard';

// تحويل بيانات التخصصات والفئات بأمان إلى مصفوفات لمنع خطأ find/filter is not a function
const SPECIALTIES_CONFIG: any[] = Array.isArray(RAW_SPECIALTIES_CONFIG)
  ? RAW_SPECIALTIES_CONFIG
  : Object.entries((RAW_SPECIALTIES_CONFIG as Record<string, any>) || {})
      .filter(([, val]) => val && typeof val === 'object')
      .map(([key, val]) => ({
        ...val,
        id: val.id || key,
        nameAr: val.nameAr || val.name || key,
        category: val.category || 'التخصصات الطبية',
      }));

const SPECIALTY_CATEGORIES: string[] =
  Array.isArray(RAW_SPECIALTY_CATEGORIES) &&
  RAW_SPECIALTY_CATEGORIES.length > 0 &&
  RAW_SPECIALTY_CATEGORIES.every((c) => typeof c === 'string') &&
  SPECIALTIES_CONFIG.some((s) => RAW_SPECIALTY_CATEGORIES.includes(s.category))
    ? RAW_SPECIALTY_CATEGORIES
    : Array.from(
        new Set(
          SPECIALTIES_CONFIG.map((s) => String(s.category || 'التخصصات الطبية'))
        )
      );

const STORAGE_QUEUE_KEY = 'logos_clinic_dynamic_queue_v1';
const STORAGE_SETTINGS_KEY = 'logos_clinic_booking_settings_v1';
const STORAGE_SPECIALTY_KEY = 'logos_clinic_selected_specialty_v1';
const STORAGE_RECOVERIES_KEY = 'logos_clinic_recoveries_v1';
const STORAGE_EMR_CACHE_KEY = 'logos_clinic_emr_patients_cache_v1';

interface VitalsState {
  bp: string;
  hr: string;
  temp: string;
  spo2: string;
  weight: string;
}

export default function LogosClinicFullWorkspace() {
  // التبويبات الرئيسية الأربعة
  const [activeTab, setActiveTab] = useState<'exam' | 'calculators' | 'recovery' | 'reception'>('exam');
  const [darkMode, setDarkMode] = useState(false);

  // جلسة الترخيص والتخصص المختار
  const [licenseSession, setLicenseSession] = useState<StoredLicenseSession | null>(null);
  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState<string>(
    SPECIALTIES_CONFIG[0]?.id || 'internal-medicine'
  );

  // إعدادات العيادة والطابور الديناميكي
  const [bookingSettings, setBookingSettings] = useState<ClinicBookingSettings>(DEFAULT_CLINIC_SETTINGS);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [activeRoomItem, setActiveRoomItem] = useState<QueueItem | null>(null);

  // بيانات غرفة الفحص والوصفة الذكية
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState<'male' | 'female'>('male');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [labOrders, setLabOrders] = useState<string[]>([]);
  const [customLabInput, setCustomLabInput] = useState('');
  const [vitals, setVitals] = useState<VitalsState>({
    bp: '',
    hr: '',
    temp: '',
    spo2: '',
    weight: '',
  });

  // الأدوية والمتابعة
  const [medications, setMedications] = useState<MedicationItem[]>([]);
  const [newMedName, setNewMedName] = useState('');
  const [newMedDose, setNewMedDose] = useState('');
  const [newMedFreq, setNewMedFreq] = useState('مرتين يومياً بعد الأكل');
  const [newMedDuration, setNewMedDuration] = useState('5 أيام');
  const [followUpDays, setFollowUpDays] = useState<number>(7);

  // المدوّن الطبي الذكي (نص + تسجيل صوتي)
  const [aiTranscript, setAiTranscript] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // السجل الطبي الطولي EMR والنسخ الاحتياطي
  const [emrPatients, setEmrPatients] = useState<EmrPatientProfile[]>([]);
  const [showEmrModal, setShowEmrModal] = useState(false);
  const [emrSearchQuery, setEmrSearchQuery] = useState('');
  const [selectedHistoryPatient, setSelectedHistoryPatient] = useState<EmrPatientProfile | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  // المتابعة العلاجية وتقييم جوجل (Closed-Loop Recovery)
  const [recoveries, setRecoveries] = useState<VisitRecoveryRecord[]>([]);
  const [isSyncingRecoveries, setIsSyncingRecoveries] = useState(false);

  // الطباعة والإشعارات
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const currentSpecialty = useMemo(
    () => SPECIALTIES_CONFIG.find((s) => s.id === selectedSpecialtyId) || SPECIALTIES_CONFIG[0],
    [selectedSpecialtyId]
  );

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  // تحميل الجلسة، التخصص، الطابور، السجل الطبي، والمتابعات عند بدء التشغيل
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // عدم مسح علامة الإيقاف عن بُعد، والاكتفاء بإيقاف تحميل البيانات
    if (isDeviceRemotelyWiped()) {
      setLicenseSession(null);
      return;
    }

    // قراءة جلسة الترخيص عبر license-guard مباشرة
    try {
      const storedSession = getStoredLicenseSession();
      if (storedSession) {
        setLicenseSession(storedSession);
      }
    } catch {}

    // التخصص المحفوظ
    try {
      const savedSpec = localStorage.getItem(STORAGE_SPECIALTY_KEY);
      if (savedSpec) {
        setSelectedSpecialtyId(savedSpec);
        const found = SPECIALTIES_CONFIG.find((s) => s.id === savedSpec);
        if (found?.defaultFollowUpDays) setFollowUpDays(found.defaultFollowUpDays);
      }
    } catch {}

    // إعدادات الحجز والطابور الديناميكي
    try {
      const savedSettings = localStorage.getItem(STORAGE_SETTINGS_KEY);
      const parsedSettings: ClinicBookingSettings = savedSettings
        ? { ...DEFAULT_CLINIC_SETTINGS, ...JSON.parse(savedSettings) }
        : DEFAULT_CLINIC_SETTINGS;
      setBookingSettings(parsedSettings);

      const savedQueue = localStorage.getItem(STORAGE_QUEUE_KEY);
      if (savedQueue) {
        const rawQueue = JSON.parse(savedQueue);
        if (Array.isArray(rawQueue)) {
          const parsedQueue = recalculateDynamicQueue(rawQueue, parsedSettings);
          setQueue(parsedQueue);
          fetch('/api/whatsapp-booking', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'sync-queue',
              clinicId: parsedSettings.clinicId,
              queue: parsedQueue,
            }),
          }).catch(() => {});
        }
      }
    } catch {}

    // السجل الطبي المحلي
    try {
      const cachedEmr = localStorage.getItem(STORAGE_EMR_CACHE_KEY);
      if (cachedEmr) {
        const parsedEmr = JSON.parse(cachedEmr);
        if (Array.isArray(parsedEmr)) setEmrPatients(parsedEmr);
      }
    } catch {}

    // سجل المتابعة العلاجية
    try {
      const savedRec = localStorage.getItem(STORAGE_RECOVERIES_KEY);
      if (savedRec) {
        const parsedRec = JSON.parse(savedRec);
        if (Array.isArray(parsedRec)) setRecoveries(parsedRec);
      }
    } catch {}
  }, []);

  // مزامنة ردود المتابعة من الخادم تلقائياً
  const syncRecoveriesFromServer = useCallback(async () => {
    setIsSyncingRecoveries(true);
    try {
      const res = await fetch('/api/whatsapp-recovery');
      if (res.ok) {
        const data = await res.json();
        const serverList: VisitRecoveryRecord[] = Array.isArray(data.records)
          ? data.records
          : Array.isArray(data)
          ? data
          : [];
        if (serverList.length > 0) {
          setRecoveries((prev) => {
            const map = new Map<string, VisitRecoveryRecord>();
            prev.forEach((r) => map.set(r.patientPhone || r.id, r));
            serverList.forEach((r) => map.set(r.patientPhone || r.id, r));
            const merged = Array.from(map.values());
            try {
              localStorage.setItem(STORAGE_RECOVERIES_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
      }
    } catch {
      // العمل أوفلاين عند انقطاع الإنترنت
    } finally {
      setIsSyncingRecoveries(false);
    }
  }, []);

  useEffect(() => {
    syncRecoveriesFromServer();
  }, [syncRecoveriesFromServer]);

  // تغيير التخصص الطبي وتحديث مدة المتابعة الافتراضية
  const handleSpecialtyChange = (newId: string) => {
    setSelectedSpecialtyId(newId);
    try {
      localStorage.setItem(STORAGE_SPECIALTY_KEY, newId);
    } catch {}
    const spec = SPECIALTIES_CONFIG.find((s) => s.id === newId);
    if (spec?.defaultFollowUpDays) {
      setFollowUpDays(spec.defaultFollowUpDays);
    }
  };

  // تحديث الطابور الديناميكي
  const handleUpdateQueue = (nextQueue: QueueItem[]) => {
    const recalculated = recalculateDynamicQueue(nextQueue, bookingSettings);
    setQueue(recalculated);
    try {
      localStorage.setItem(STORAGE_QUEUE_KEY, JSON.stringify(recalculated));
    } catch {}
  };

  // تحديث إعدادات العيادة وواتساب
  const handleUpdateSettings = (nextSettings: ClinicBookingSettings) => {
    setBookingSettings(nextSettings);
    const recalculated = recalculateDynamicQueue(queue, nextSettings);
    setQueue(recalculated);
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(nextSettings));
      localStorage.setItem(STORAGE_QUEUE_KEY, JSON.stringify(recalculated));
    } catch {}
  };

  // استدعاء مريض من الطابور إلى غرفة الفحص
  const handleCallPatientIntoRoom = (item: QueueItem) => {
    const updated = queue.map((q) => {
      if (q.id === item.id) return { ...q, status: 'in-progress' as const };
      if (q.status === 'in-progress') return { ...q, status: 'waiting' as const };
      return q;
    });
    handleUpdateQueue(updated);

    setActiveRoomItem(item);
    setPatientName(item.patientName);
    setPatientPhone(item.patientPhone);
    setPatientAge(item.age || '');
    if (item.gender) setPatientGender(item.gender);

    // استرجاع ملاحظاته وأدويته وتحاليله إن كان عائداً من المختبر
    setClinicalNotes(item.initialNotes || item.notes || '');
    setDiagnosis(item.initialPrescription?.diagnosis || '');
    setMedications(item.initialPrescription?.medications || []);
    setLabOrders(
      item.initialPrescription?.labOrders ||
        (item.labOrderSummary ? item.labOrderSummary.split('،').map((s) => s.trim()).filter(Boolean) : [])
    );

    setActiveTab('exam');
    if (item.visitType === 'lab-return' || item.isFreeReentry) {
      notify(`تم استرجاع ملف ${item.patientName} (عودة تحاليل بدون كشفية ثانية) مع أدويته وملاحظاته السابقة.`);
    } else {
      notify(`تم إدخال المراجع #${item.ticketNumber} (${item.patientName}) إلى غرفة الفحص.`);
    }
  };

  // إرسال المريض للمختبر / الأشعة وحفظ أدويته اللحظية للعودة بدون كشفية ثانية
  const handleSendPatientToLabs = (targetItem?: QueueItem) => {
    const current = targetItem || activeRoomItem;
    const labsSummary =
      labOrders.length > 0 ? labOrders.join('، ') : customLabInput.trim() || 'تحاليل مختبرية / أشعة';

    if (!current) {
      const createdLabItem: QueueItem = {
        id: `q-lab-${Date.now()}`,
        clinicId: bookingSettings.clinicId,
        ticketNumber: queue.length > 0 ? Math.max(...queue.map((q) => q.ticketNumber)) + 1 : 1,
        patientName: patientName.trim() || 'مراجع مختبر',
        patientPhone: patientPhone.trim(),
        age: patientAge,
        gender: patientGender,
        visitType: 'lab-return',
        status: 'awaiting-labs',
        feeAmount: 0,
        isFreeReentry: true,
        bookedAt: new Date().toISOString(),
        expectedStartTime: bookingSettings.workStartTime,
        expectedTimeFormatted: 'في المختبر',
        estimatedWaitMinutes: 0,
        source: 'reception',
        sentToLabsAt: new Date().toISOString(),
        labOrderSummary: labsSummary,
        initialNotes: clinicalNotes,
        initialPrescription: {
          patientName,
          patientPhone,
          age: patientAge,
          gender: patientGender,
          diagnosis,
          chiefComplaint,
          clinicalNotes,
          medications,
          labOrders,
          followUpDays,
          createdAt: new Date().toISOString(),
        },
      };
      handleUpdateQueue([...queue, createdLabItem]);
      notify(`تم تسجيل ${createdLabItem.patientName} في مسار المختبر وحفظ أدويته اللحظية للعودة المجانية.`);
      setActiveTab('reception');
      return;
    }

    const partialRx: StructuredPrescription = {
      patientName,
      patientPhone,
      age: patientAge,
      gender: patientGender,
      diagnosis,
      chiefComplaint,
      clinicalNotes,
      medications,
      labOrders,
      followUpDays,
      createdAt: new Date().toISOString(),
    };

    const updated = queue.map((q) =>
      q.id === current.id
        ? {
            ...q,
            status: 'awaiting-labs' as const,
            sentToLabsAt: new Date().toISOString(),
            labOrderSummary: labsSummary,
            initialNotes: clinicalNotes,
            initialPrescription: partialRx,
          }
        : q
    );
    handleUpdateQueue(updated);
    setActiveRoomItem(null);
    notify(
      `تم إرسال ${current.patientName} إلى المختبر وحفظ أدويته وملاحظاته. عند عودته سيدخل بأولوية سريعة وبدون كشفية ثانية.`
    );
    setActiveTab('reception');
  };

  // تبديل اختيار تحليل سريع من قائمة التخصص
  const toggleQuickLabOrder = (labName: string) => {
    setLabOrders((prev) =>
      prev.includes(labName) ? prev.filter((item) => item !== labName) : [...prev, labName]
    );
  };

  const handleAddCustomLab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLabInput.trim()) return;
    if (!labOrders.includes(customLabInput.trim())) {
      setLabOrders((prev) => [...prev, customLabInput.trim()]);
    }
    setCustomLabInput('');
  };

  // إضافة دواء إلى الوصفة
  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMedName.trim()) return;
    setMedications((prev) => [
      ...prev,
      {
        id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: newMedName.trim(),
        dosage: newMedDose.trim() || 'قرص واحد',
        frequency: newMedFreq,
        duration: newMedDuration,
        instructions: 'بعد الطعام',
      },
    ]);
    setNewMedName('');
    setNewMedDose('');
  };

  // بدء/إيقاف التسجيل الصوتي للمدوّن الذكي
  const handleToggleVoiceRecording = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await processAiScribeRequest({ audioBlob });
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      notify('تعذر الوصول إلى الميكروفون. يمكنك كتابة الملاحظات السريرية نصياً.');
    }
  };

  // استدعاء نقطة اتصال AI Scribe مع فحص وتحديث حصة الترخيص فوراً
  const processAiScribeRequest = async ({ audioBlob }: { audioBlob?: Blob } = {}) => {
    if (!audioBlob && !aiTranscript.trim()) return;

    const latestSession = getStoredLicenseSession() || licenseSession;
    if (latestSession) {
      const access = evaluateFeatureAccess(latestSession, 'ai_scribe');
      if (!access.allowed) {
        notify(access.reason || 'تم استنفاد حصة المدوّن الذكي في باقتك الحالية.');
        return;
      }
    }

    setIsAiLoading(true);
    try {
      let res: Response;
      if (audioBlob) {
        const formData = new FormData();
        formData.append('audio', audioBlob, 'consult.webm');
        formData.append('specialtyId', selectedSpecialtyId);
        if (latestSession?.licenseKey) {
          formData.append('licenseKey', latestSession.licenseKey);
        }
        res = await fetch('/api/ai-scribe', { method: 'POST', body: formData });
      } else {
        res = await fetch('/api/ai-scribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: aiTranscript,
            specialtyId: selectedSpecialtyId,
            licenseKey: latestSession?.licenseKey,
          }),
        });
      }

      if (!res.ok) {
        notify('تعذر معالجة الطلب في المدوّن الذكي. حاول مجدداً.');
        return;
      }

      const data = await res.json();
      if (data.transcript && !aiTranscript) {
        setAiTranscript(data.transcript);
      }
      if (data.prescription) {
        const rx = data.prescription as Partial<StructuredPrescription>;
        if (rx.diagnosis) setDiagnosis(rx.diagnosis);
        if (rx.chiefComplaint) setChiefComplaint(rx.chiefComplaint);
        if (rx.clinicalNotes) setClinicalNotes(rx.clinicalNotes);
        if (Array.isArray(rx.medications) && rx.medications.length > 0) {
          setMedications(
            rx.medications.map((m, idx) => ({
              id: m.id || `ai-med-${Date.now()}-${idx}`,
              name: m.name,
              dosage: m.dosage || '',
              frequency: m.frequency || '',
              duration: m.duration || '',
              instructions: m.instructions || '',
            }))
          );
        }
        if (Array.isArray(rx.labOrders) && rx.labOrders.length > 0) {
          setLabOrders((prev) => Array.from(new Set([...prev, ...rx.labOrders!])));
        }
        if (typeof rx.followUpDays === 'number' && rx.followUpDays > 0) {
          setFollowUpDays(rx.followUpDays);
        }
      }

      if (latestSession) {
        const updatedSession = incrementLocalQuotaUsage('ai_scribe', 1);
        if (updatedSession) {
          setLicenseSession(updatedSession);
        }
      }
      notify('تم استخراج التشخيص والأدوية والتحاليل بنجاح.');
    } catch {
      notify('حدث خطأ أثناء الاتصال بالمدوّن الذكي. تحقق من الاتصال.');
    } finally {
      setIsAiLoading(false);
    }
  };

  // حفظ الزيارة في السجل الطبي الطولي EMR + إضافتها لدورة المتابعة وتقييم جوجل
  const handleCompleteAndSaveVisit = async () => {
    if (!patientName.trim()) {
      notify('يرجى إدخال اسم المريض أولاً.');
      return;
    }

    const nowIso = new Date().toISOString();
    const followUpDue = new Date(Date.now() + followUpDays * 86400000).toISOString().split('T')[0];

    const prescription: StructuredPrescription = {
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      age: patientAge.trim(),
      gender: patientGender,
      diagnosis: diagnosis.trim() || 'متابعة سريرية',
      chiefComplaint: chiefComplaint.trim(),
      clinicalNotes: clinicalNotes.trim(),
      medications,
      labOrders,
      followUpDays,
      followUpDateFormatted: followUpDue,
      createdAt: nowIso,
    };

    // 1) تحديث السجل الطبي الطولي (EMR)
    const newVisitRecord: EmrVisitRecord = {
      id: `visit-${Date.now()}`,
      patientId: patientPhone.trim() || patientName.trim(),
      visitDate: nowIso,
      specialtyId: selectedSpecialtyId,
      chiefComplaint: chiefComplaint.trim(),
      diagnosis: prescription.diagnosis,
      clinicalNotes: clinicalNotes.trim(),
      vitals: { ...vitals },
      prescription,
    };

    setEmrPatients((prev) => {
      const idx = prev.findIndex(
        (p) =>
          (patientPhone.trim() && p.phone === patientPhone.trim()) ||
          p.fullName === patientName.trim()
      );
      let nextList: EmrPatientProfile[];
      if (idx >= 0) {
        const existing = prev[idx];
        const updatedProfile: EmrPatientProfile = {
          ...existing,
          fullName: patientName.trim(),
          phone: patientPhone.trim() || existing.phone,
          age: patientAge.trim() || existing.age,
          gender: patientGender,
          lastVisitDate: nowIso,
          visits: [newVisitRecord, ...(existing.visits || [])],
        };
        nextList = [...prev];
        nextList[idx] = updatedProfile;
      } else {
        const createdProfile: EmrPatientProfile = {
          id: `pat-${Date.now()}`,
          fullName: patientName.trim(),
          phone: patientPhone.trim(),
          age: patientAge.trim(),
          gender: patientGender,
          createdAt: nowIso,
          lastVisitDate: nowIso,
          visits: [newVisitRecord],
        };
        nextList = [createdProfile, ...prev];
      }
      try {
        localStorage.setItem(STORAGE_EMR_CACHE_KEY, JSON.stringify(nextList));
      } catch {}
      return nextList;
    });

    // 2) إنهاء دور المريض في الطابور الديناميكي
    if (activeRoomItem) {
      handleUpdateQueue(
        queue.map((q) => (q.id === activeRoomItem.id ? { ...q, status: 'completed' } : q))
      );
    }

    // 3) إدراج المريض في دورة المتابعة العلاجية وتقييم جوجل
    const recoveryEntry: VisitRecoveryRecord = {
      id: `rec-${Date.now()}`,
      clinicId: bookingSettings.clinicId,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      diagnosis: prescription.diagnosis,
      visitDate: nowIso.split('T')[0],
      followUpDueDate: followUpDue,
      status: 'pending',
      updatedAt: nowIso,
    };

    setRecoveries((prev) => {
      const updated = [recoveryEntry, ...prev];
      try {
        localStorage.setItem(STORAGE_RECOVERIES_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (patientPhone.trim()) {
      fetch('/api/whatsapp-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'register', record: recoveryEntry }),
      }).catch(() => {});
    }

    // تصفير نموذج الغرفة للمراجع التالي
    setActiveRoomItem(null);
    setPatientName('');
    setPatientPhone('');
    setPatientAge('');
    setChiefComplaint('');
    setDiagnosis('');
    setClinicalNotes('');
    setLabOrders([]);
    setMedications([]);
    setAiTranscript('');
    setVitals({ bp: '', hr: '', temp: '', spo2: '', weight: '' });

    notify('تم حفظ الزيارة في السجل الطبي الدائم وإدراج المريض في نظام المتابعة العلاجية.');
  };

  // تصدير واستيراد النسخة الاحتياطية JSON للسجل الطبي
  const handleExportEmrBackup = async () => {
    try {
      const bundle = await buildEmrBackupBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `logos-clinic-emr-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('تم تصدير النسخة الاحتياطية الكاملة للسجل الطبي بنجاح.');
    } catch {
      const fallback = { exportedAt: new Date().toISOString(), patients: emrPatients };
      const blob = new Blob([JSON.stringify(fallback, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `logos-clinic-emr-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleImportEmrBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await restoreEmrBackupBundle(parsed);
      if (Array.isArray(parsed.patients)) {
        setEmrPatients(parsed.patients);
        try {
          localStorage.setItem(STORAGE_EMR_CACHE_KEY, JSON.stringify(parsed.patients));
        } catch {}
      }
      notify('تم استيراد واستعادة بيانات السجل الطبي بنجاح.');
    } catch {
      notify('ملف النسخة الاحتياطية غير صالح.');
    } finally {
      e.target.value = '';
    }
  };

  // التنبيهات الحمراء العاجلة للمرضى الذين ردوا برقم 3 ("نفس الحالة")
  const urgentRedAlerts = useMemo(
    () => recoveries.filter((r) => r.status === 'same' || r.doctorAlerted),
    [recoveries]
  );

  const filteredEmrPatients = useMemo(() => {
    const q = emrSearchQuery.trim();
    if (!q) return emrPatients;
    return emrPatients.filter((p) => p.fullName.includes(q) || p.phone.includes(q));
  }, [emrPatients, emrSearchQuery]);

  return (
    <LicenseGate>
      <div dir="rtl" className={darkMode ? 'dark' : ''}>
        <div className="min-h-screen bg-[#F4F7F5] text-slate-900 transition-colors dark:bg-[#161B19] dark:text-slate-100">
          {/* الشريط العلوي المتكامل */}
          <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md print:hidden dark:border-slate-800 dark:bg-[#161B19]/95">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#236B58] font-black text-white shadow-sm">
                  L
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {bookingSettings.clinicName}
                    </h1>
                    <select
                      value={selectedSpecialtyId}
                      onChange={(e) => handleSpecialtyChange(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-[#F4F7F5] px-2 py-0.5 text-xs font-semibold text-[#236B58] outline-none dark:border-slate-700 dark:bg-[#1E2422] dark:text-emerald-300"
                    >
                      {SPECIALTY_CATEGORIES.map((cat) => (
                        <optgroup key={cat} label={cat}>
                          {SPECIALTIES_CONFIG.filter((s) => s.category === cat).map((spec) => (
                            <option key={spec.id} value={spec.id}>
                              {spec.nameAr}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {bookingSettings.doctorName} • نظام Logos Clinic الذكي
                  </p>
                </div>
              </div>

              {/* التبويبات الرئيسية الأربعة */}
              <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#F4F7F5] p-1 dark:bg-[#1E2422]">
                {[
                  { id: 'exam', label: '🩺 غرفة الفحص والوصفة' },
                  { id: 'calculators', label: '🧮 الحاسبات السريرية' },
                  {
                    id: 'recovery',
                    label: '⭐ المتابعة وتقييم جوجل',
                    badge: urgentRedAlerts.length > 0 ? urgentRedAlerts.length : undefined,
                  },
                  {
                    id: 'reception',
                    label: '📅 الاستقبال والطابور الذكي',
                    badge:
                      queue.filter((q) =>
                        ['waiting', 'confirmed', 'awaiting-confirmation'].includes(q.status)
                      ).length || undefined,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      activeTab === tab.id
                        ? 'bg-[#236B58] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                          tab.id === 'recovery'
                            ? 'bg-rose-500 text-white'
                            : activeTab === tab.id
                            ? 'bg-white/20 text-white'
                            : 'bg-[#236B58]/15 text-[#236B58] dark:text-emerald-300'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                ))}
              </nav>

              {/* أزرار السجل الطبي EMR والوضع الليلي */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmrModal(true)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E2422] dark:text-slate-200"
                >
                  🗂️ السجل الطبي ({emrPatients.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDarkMode((v) => !v)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-[#1E2422]"
                >
                  {darkMode ? '☀️' : '🌙'}
                </button>
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-7xl px-4 py-6">
            {/* شريط التنبيه الأحمر العاجل لردود المتابعة السلبية */}
            {urgentRedAlerts.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 print:hidden dark:text-rose-200">
                <div className="flex items-center gap-2 font-bold">
                  <span>🚨 تنبيه طبي عاجل:</span>
                  <span>
                    يوجد ({urgentRedAlerts.length}) مراجع أفاد بعدم التحسن ("نفس الحالة") في متابعة واتساب:{' '}
                    {urgentRedAlerts.map((a) => a.patientName).join('، ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('recovery')}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
                >
                  مراجعة الحالات الآن
                </button>
              </div>
            )}

            {toastMessage && (
              <div className="mb-4 flex items-center justify-between rounded-xl border border-[#236B58]/30 bg-[#236B58]/10 px-4 py-2.5 text-xs font-semibold text-[#236B58] print:hidden dark:text-emerald-300">
                <span>{toastMessage}</span>
                <button type="button" onClick={() => setToastMessage(null)}>✕</button>
              </div>
            )}

            {/* ================================================================= */}
            {/* التبويب 1: غرفة الفحص والوصفة الذكية + التخصصات + التحاليل المجانية */}
            {/* ================================================================= */}
            {activeTab === 'exam' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 print:hidden">
                <div className="space-y-4 lg:col-span-7">
                  {/* بطاقة بيانات المريض */}
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          غرفة الفحص — {currentSpecialty?.nameAr}
                        </h2>
                        {activeRoomItem && (
                          <p className="mt-0.5 text-xs font-semibold text-[#236B58] dark:text-emerald-400">
                            الدور الحالي: #{activeRoomItem.ticketNumber}
                            {activeRoomItem.isFreeReentry ? ' • 🧪 عودة تحاليل بدون كشفية ثانية' : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSendPatientToLabs(activeRoomItem || undefined)}
                          className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-300"
                        >
                          🧪 إرسال للتحاليل (عودة مجانية)
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPrintPreview(true)}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          🖨️ معاينة وطباعة
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <input
                          type="text"
                          value={patientName}
                          onChange={(e) => setPatientName(e.target.value)}
                          placeholder="الاسم الثلاثي للمريض *"
                          className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <input
                          type="tel"
                          dir="ltr"
                          value={patientPhone}
                          onChange={(e) => setPatientPhone(e.target.value)}
                          placeholder="0770 000 0000"
                          className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3.5 py-2.5 text-left text-sm outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          type="text"
                          value={patientAge}
                          onChange={(e) => setPatientAge(e.target.value)}
                          placeholder="العمر"
                          className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                        />
                      </div>
                    </div>

                    {/* شريط العلامات الحيوية */}
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {[
                        { key: 'bp', label: 'الضغط BP', placeholder: '120/80' },
                        { key: 'hr', label: 'النبض HR', placeholder: '78' },
                        { key: 'temp', label: 'الحرارة °C', placeholder: '37.0' },
                        { key: 'spo2', label: 'الأكسجين %', placeholder: '98%' },
                        { key: 'weight', label: 'الوزن kg', placeholder: '72' },
                      ].map((v) => (
                        <div key={v.key} className="rounded-xl bg-[#F4F7F5] p-2 dark:bg-[#161B19]">
                          <label className="block text-[10px] font-semibold text-slate-500">{v.label}</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={vitals[v.key as keyof VitalsState]}
                            onChange={(e) => setVitals((prev) => ({ ...prev, [v.key]: e.target.value }))}
                            placeholder={v.placeholder}
                            className="mt-0.5 w-full bg-transparent text-left text-xs font-bold outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    {/* التشخيص والملاحظات */}
                    <div className="mt-3 space-y-2.5">
                      <input
                        type="text"
                        value={chiefComplaint}
                        onChange={(e) => setChiefComplaint(e.target.value)}
                        placeholder="الشكوى الرئيسية (Chief Complaint)..."
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3.5 py-2 text-sm outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                      />
                      <input
                        type="text"
                        value={diagnosis}
                        onChange={(e) => setDiagnosis(e.target.value)}
                        placeholder="التشخيص النهائي أو المبدئي..."
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                      />
                      <textarea
                        rows={2}
                        value={clinicalNotes}
                        onChange={(e) => setClinicalNotes(e.target.value)}
                        placeholder="ملاحظات الطبيب (تُحفظ تلقائياً عند ذهاب المريض للمختبر وتظهر عند عودته)..."
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3.5 py-2 text-sm outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                      />
                    </div>

                    {/* التحاليل السريعة الخاصة بالتخصص */}
                    <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                        🧪 تحاليل وفحوصات سريعة ({currentSpecialty?.nameAr}):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(currentSpecialty?.quickLabOrders || ['CBC', 'FBS', 'HbA1c', 'Lipid Profile', 'GUE']).map(
                          (lab) => {
                            const selected = labOrders.includes(lab);
                            return (
                              <button
                                key={lab}
                                type="button"
                                onClick={() => toggleQuickLabOrder(lab)}
                                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                  selected
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-[#F4F7F5] text-slate-700 hover:bg-slate-200/70 dark:bg-[#161B19] dark:text-slate-300'
                                }`}
                              >
                                {selected ? '✓ ' : '+ '}
                                {lab}
                              </button>
                            );
                          }
                        )}
                      </div>

                      <form onSubmit={handleAddCustomLab} className="mt-2 flex gap-2">
                        <input
                          type="text"
                          value={customLabInput}
                          onChange={(e) => setCustomLabInput(e.target.value)}
                          placeholder="إضافة تحليل أو أشعة مخصصة..."
                          className="flex-1 rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-1.5 text-xs outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white dark:bg-slate-700"
                        >
                          إضافة تحليل
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* المدوّن الطبي الذكي بالصوت والنص */}
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        🎙️ المدوّن الطبي الذكي (AI Scribe)
                      </h3>
                      <button
                        type="button"
                        onClick={handleToggleVoiceRecording}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold text-white transition ${
                          isRecording ? 'animate-pulse bg-rose-600' : 'bg-[#236B58] hover:bg-[#1b5445]'
                        }`}
                      >
                        {isRecording ? '⏹️ إيقاف وتحليل الصوت' : '🎤 إملاء صوتي'}
                      </button>
                    </div>

                    <textarea
                      rows={2}
                      value={aiTranscript}
                      onChange={(e) => setAiTranscript(e.target.value)}
                      placeholder="اكتب وصف الحالة أو استخدم الميكروفون لاستخراج التشخيص والأدوية والتحاليل تلقائياً..."
                      className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] p-3 text-sm outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                    />
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        disabled={isAiLoading}
                        onClick={() => processAiScribeRequest()}
                        className="rounded-xl bg-[#236B58] px-4 py-2 text-xs font-bold text-white hover:bg-[#1b5445]"
                      >
                        {isAiLoading ? 'جاري التحليل الذكي...' : '✨ استخراج الوصفة والتحاليل'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* عمود الوصفة الطبية اللحظية والنهائية */}
                <div className="space-y-4 lg:col-span-5">
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
                    <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                      💊 الوصفة العلاجية (أدوية لحظية أو نهائية)
                    </h3>

                    <form onSubmit={handleAddMedication} className="mb-3 space-y-2">
                      <div className="grid grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={newMedName}
                          onChange={(e) => setNewMedName(e.target.value)}
                          placeholder="اسم الدواء..."
                          className="col-span-7 rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#161B19]"
                        />
                        <input
                          type="text"
                          value={newMedDose}
                          onChange={(e) => setNewMedDose(e.target.value)}
                          placeholder="الجرعة (500mg)"
                          className="col-span-5 rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#161B19]"
                        />
                      </div>
                      <div className="grid grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={newMedFreq}
                          onChange={(e) => setNewMedFreq(e.target.value)}
                          placeholder="التكرار"
                          className="col-span-6 rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#161B19]"
                        />
                        <input
                          type="text"
                          value={newMedDuration}
                          onChange={(e) => setNewMedDuration(e.target.value)}
                          placeholder="المدة"
                          className="col-span-3 rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#161B19]"
                        />
                        <button
                          type="submit"
                          className="col-span-3 rounded-xl bg-[#236B58] px-3 py-2 text-xs font-bold text-white"
                        >
                          + إضافة
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2">
                      {medications.length === 0 ? (
                        <p className="rounded-xl bg-[#F4F7F5] p-4 text-center text-xs text-slate-500 dark:bg-[#161B19]">
                          لم تُضف أدوية بعد. يمكنك كتابة مسكّن لحظي ثم إرسال المريض للتحاليل، أو إتمام الوصفة الكاملة.
                        </p>
                      ) : (
                        medications.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between rounded-xl border border-slate-100 bg-[#F4F7F5] px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#161B19]"
                          >
                            <div>
                              <p className="font-bold text-slate-800 dark:text-slate-100">{m.name}</p>
                              <p className="text-slate-500">
                                {m.dosage} • {m.frequency} • {m.duration}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setMedications((prev) => prev.filter((x) => x.id !== m.id))}
                              className="text-rose-500 hover:underline"
                            >
                              حذف
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <div className="flex items-center gap-2 text-xs">
                        <span>المتابعة بعد:</span>
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={followUpDays}
                          onChange={(e) => setFollowUpDays(Number(e.target.value) || 7)}
                          className="w-14 rounded-lg border border-slate-200 bg-[#F4F7F5] px-2 py-1 text-center font-bold dark:border-slate-700 dark:bg-[#161B19]"
                        />
                        <span>أيام</span>
                      </div>

                      <button
                        type="button"
                        onClick={handleCompleteAndSaveVisit}
                        className="rounded-xl bg-[#236B58] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1b5445]"
                      >
                        ✅ حفظ في السجل وإنهاء الزيارة
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* التبويب 2: الحاسبات السريرية المرتبطة بسياق المريض                */}
            {/* ================================================================= */}
            {activeTab === 'calculators' && (
              <ClinicalCalculatorCard
                patientName={patientName}
                patientAge={patientAge}
                vitals={vitals}
              />
            )}

            {/* ================================================================= */}
            {/* التبويب 3: المتابعة العلاجية وتقييم جوجل (Closed-Loop Recovery)     */}
            {/* ================================================================= */}
            {activeTab === 'recovery' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      محرك المتابعة العلاجية وتقييم خرائط جوجل (5 نجوم)
                    </h2>
                    <p className="text-xs text-slate-500">
                      1 = تحسّن كثيراً (يرسل رابط تقييم جوجل تلقائياً) • 2 = تحسّن بسيط • 3 = نفس الحالة (تنبيه أحمر عاجل)
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSyncingRecoveries}
                    onClick={syncRecoveriesFromServer}
                    className="rounded-xl border border-[#236B58]/30 bg-[#236B58]/10 px-3.5 py-2 text-xs font-bold text-[#236B58] dark:text-emerald-300"
                  >
                    {isSyncingRecoveries ? 'جاري المزامنة...' : '🔄 مزامنة ردود واتساب'}
                  </button>
                </div>

                {recoveries.length === 0 ? (
                  <p className="rounded-xl bg-[#F4F7F5] p-6 text-center text-xs text-slate-500 dark:bg-[#161B19]">
                    لا توجد سجلات متابعة بعد. عند إنهاء أي زيارة في غرفة الفحص تُدرج هنا تلقائياً.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {recoveries.map((rec) => {
                      const followUpMsg = buildRecoveryFollowUpMessage(
                        rec.patientName,
                        bookingSettings.clinicName,
                        rec.diagnosis
                      );
                      const reviewMsg = buildGoogleReviewRewardMessage(
                        rec.patientName,
                        bookingSettings.clinicName,
                        bookingSettings.googleReviewUrl
                      );

                      return (
                        <div
                          key={rec.id}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                            rec.status === 'same'
                              ? 'border-rose-500/50 bg-rose-500/10'
                              : 'border-slate-100 bg-[#F4F7F5] dark:border-slate-800 dark:bg-[#161B19]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold">{rec.patientName}</span>
                              <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold dark:bg-slate-800">
                                {rec.status === 'improved'
                                  ? '⭐ تحسّن كثيراً'
                                  : rec.status === 'slight'
                                  ? '👍 تحسّن بسيط'
                                  : rec.status === 'same'
                                  ? '🚨 نفس الحالة (عاجل)'
                                  : '⏳ بانتظار الاطمئنان'}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-500">
                              التشخيص: {rec.diagnosis} • موعد المتابعة: {rec.followUpDueDate}
                            </p>
                          </div>

                          {rec.patientPhone && (
                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                href={buildWhatsAppLink(rec.patientPhone, followUpMsg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-xl bg-[#236B58] px-3 py-2 font-bold text-white hover:bg-[#1b5445]"
                              >
                                رسالة اطمئنان ↗
                              </a>
                              <a
                                href={buildWhatsAppLink(rec.patientPhone, reviewMsg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 font-bold text-amber-800 dark:text-amber-300"
                              >
                                إرسال رابط التقييم ⭐
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* التبويب 4: الاستقبال والطابور الديناميكي وبوت واتساب              */}
            {/* ================================================================= */}
            {activeTab === 'reception' && (
              <DynamicQueueBoard
                queue={queue}
                settings={bookingSettings}
                onUpdateQueue={handleUpdateQueue}
                onUpdateSettings={handleUpdateSettings}
                onCallPatientIntoRoom={handleCallPatientIntoRoom}
                onSendPatientToLabs={handleSendPatientToLabs}
                knownPatients={emrPatients.map((p) => ({
                  name: p.fullName,
                  phone: p.phone,
                  age: p.age,
                  gender: p.gender,
                }))}
              />
            )}
          </main>

          {/* نافذة السجل الطبي الطولي EMR والنسخ الاحتياطي JSON */}
          {showEmrModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs print:hidden">
              <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-[#1E2422]">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold">السجل الطبي الطولي الدائم (IndexedDB EMR)</h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportEmrBackup}
                      className="rounded-xl bg-[#236B58] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      ⬇️ تصدير نسخة احتياطية JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => backupFileInputRef.current?.click()}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-600"
                    >
                      ⬆️ استيراد نسخة
                    </button>
                    <input
                      ref={backupFileInputRef}
                      type="file"
                      accept=".json"
                      onChange={handleImportEmrBackup}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setShowEmrModal(false);
                        setSelectedHistoryPatient(null);
                      }}
                      className="px-2 text-slate-400 hover:text-slate-600"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={emrSearchQuery}
                  onChange={(e) => setEmrSearchQuery(e.target.value)}
                  placeholder="ابحث بالاسم الثلاثي أو رقم الهاتف..."
                  className="mb-4 w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3.5 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-[#161B19]"
                />

                {selectedHistoryPatient ? (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryPatient(null)}
                      className="text-xs font-bold text-[#236B58] hover:underline"
                    >
                      → العودة لقائمة المرضى
                    </button>
                    <div className="rounded-xl bg-[#F4F7F5] p-3 dark:bg-[#161B19]">
                      <p className="text-sm font-bold">{selectedHistoryPatient.fullName}</p>
                      <p className="text-xs text-slate-500">
                        الهاتف: {selectedHistoryPatient.phone || 'غير مسجل'} • العمر: {selectedHistoryPatient.age || '-'}
                      </p>
                    </div>
                    {(selectedHistoryPatient.visits || []).map((v) => (
                      <div
                        key={v.id}
                        className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700"
                      >
                        <p className="font-bold text-[#236B58] dark:text-emerald-400">
                          تاريخ الزيارة: {new Date(v.visitDate).toLocaleDateString('ar-IQ')} — التشخيص: {v.diagnosis}
                        </p>
                        {v.clinicalNotes && <p className="mt-1 text-slate-600 dark:text-slate-300">{v.clinicalNotes}</p>}
                        {v.prescription?.medications?.length > 0 && (
                          <p className="mt-1 text-slate-500">
                            الأدوية: {v.prescription.medications.map((m) => m.name).join('، ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredEmrPatients.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">لا توجد ملفات مطابقة.</p>
                    ) : (
                      filteredEmrPatients.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-[#F4F7F5] p-3 text-xs dark:border-slate-800 dark:bg-[#161B19]"
                        >
                          <div>
                            <p className="font-bold">{p.fullName}</p>
                            <p className="text-slate-500">
                              {p.phone} • عدد الزيارات: {p.visits?.length || 0}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedHistoryPatient(p)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold dark:border-slate-700"
                            >
                              سجل الزيارات
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPatientName(p.fullName);
                                setPatientPhone(p.phone);
                                setPatientAge(p.age || '');
                                setShowEmrModal(false);
                                setActiveTab('exam');
                              }}
                              className="rounded-lg bg-[#236B58] px-2.5 py-1.5 font-bold text-white"
                            >
                              فتح في الغرفة
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* نافذة معاينة وطباعة الوصفة الطبية */}
          {showPrintPreview && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <div className="w-full max-w-2xl rounded-2xl bg-white p-8 text-slate-900 shadow-2xl">
                <div className="flex items-start justify-between border-b-2 border-[#236B58] pb-4">
                  <div>
                    <h2 className="text-xl font-black text-[#236B58]">{bookingSettings.clinicName}</h2>
                    <p className="text-sm font-bold">{bookingSettings.doctorName}</p>
                    <p className="text-xs text-slate-500">{currentSpecialty?.nameAr}</p>
                  </div>
                  <div className="text-left text-xs text-slate-600">
                    <p>التاريخ: {new Date().toLocaleDateString('ar-IQ')}</p>
                    <p>المتابعة بعد: {followUpDays} أيام</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <p>
                    <strong>المريض:</strong> {patientName || '—'}
                  </p>
                  <p>
                    <strong>العمر:</strong> {patientAge || '—'}
                  </p>
                  <p>
                    <strong>التشخيص:</strong> {diagnosis || '—'}
                  </p>
                </div>

                <div className="mt-5">
                  <h3 className="mb-2 text-sm font-extrabold text-[#236B58]">Rx / العلاج الموصوف:</h3>
                  <div className="space-y-2">
                    {medications.map((m, i) => (
                      <div key={m.id} className="border-b border-slate-100 pb-2 text-xs">
                        <p className="font-bold">
                          {i + 1}. {m.name} ({m.dosage})
                        </p>
                        <p className="text-slate-600">
                          {m.frequency} — لمدة {m.duration} ({m.instructions})
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {labOrders.length > 0 && (
                  <div className="mt-4 rounded-xl bg-amber-50 p-3 text-xs">
                    <strong>التحاليل والفحوصات المطلوبة:</strong> {labOrders.join('، ')}
                  </div>
                )}

                <div className="mt-6 flex justify-end gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => setShowPrintPreview(false)}
                    className="rounded-xl px-4 py-2 text-xs font-bold text-slate-500"
                  >
                    إغلاق
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-xl bg-[#236B58] px-5 py-2 text-xs font-bold text-white"
                  >
                    🖨️ طباعة الوصفة الآن
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </LicenseGate>
  );
}
