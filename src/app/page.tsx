// src/app/page.tsx
"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  StructuredPrescription,
  MedicationItem,
  VisitRecoveryRecord,
  RecoveryStatus,
  QueueItem,
  QueueVisitType,
  calculatePlanQuotas,
} from "@/types/logos";
import { SPECIALTIES_CONFIG, SPECIALTY_CATEGORIES } from "@/config/specialties";
import {
  PatientClinicalContext,
  CalculationAuditRecord,
  buildWhatsAppLink,
  buildRecoveryFollowUpMessage,
  buildGoogleReviewRewardMessage,
} from "@/lib/clinical-calculators";
import {
  StoredLicenseSession,
  evaluateFeatureAccess,
  incrementLocalQuotaUsage,
  clearLicenseSession,
} from "@/lib/license-guard";
import {
  EmrPatientProfile,
  EmrVisitRecord,
  getAllEmrPatients,
  getVisitsForPatient,
  saveConsultationToEmr,
  buildEmrBackupBundle,
  restoreEmrBackupBundle,
  normalizePatientKey,
} from "@/lib/emr-db";
import LicenseGate from "@/components/LicenseGate";
import ClinicalCalculatorCard from "@/components/ClinicalCalculatorCard";

type WorkspaceTab = "consultation" | "calculators" | "recovery" | "queue_finance";

const LOCAL_DATA_KEYS = {
  QUEUE: "logos_clinic_queue_v1",
  RECOVERY: "logos_clinic_recovery_v1",
  GOOGLE_MAPS_URL: "logos_clinic_gmaps_url_v1",
  DARK_MODE: "logos_clinic_dark_mode_v1",
} as const;

function safeLoadArray<T>(key: string, fallback: T[]): T[] {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function safeSaveData(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // تجاهل في وضع التصفح الخاص
  }
}

function parseOptionalNumber(raw: string): number | undefined {
  if (!raw || !raw.trim()) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function ClinicWorkspace({ session }: { session: StoredLicenseSession }) {
  const isReadOnly = session.status === "read_only" || session.status === "expired";

  // المظهر المريح للعين (نهاري هادئ #F4F7F5 / ليلي دافئ #161B19)
  const [darkMode, setDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("consultation");
  const [activeSpecialtyId, setActiveSpecialtyId] = useState<string>(
    SPECIALTIES_CONFIG[session.specialtyId] ? session.specialtyId : "internal_general"
  );
  const [googleMapsUrl, setGoogleMapsUrl] = useState<string>(
    session.googleMapsUrl || "https://g.page/r/your-clinic-review"
  );
  const [voiceMinutesUsed, setVoiceMinutesUsed] = useState<number>(
    session.quotaUsage.voiceMinutesUsed || 0
  );

  // السجل الطبي المحلي الدائم (IndexedDB EMR)
  const [emrPatients, setEmrPatients] = useState<EmrPatientProfile[]>([]);
  const [emrSearchQuery, setEmrSearchQuery] = useState("");
  const [patientHistoryVisits, setPatientHistoryVisits] = useState<EmrVisitRecord[]>([]);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);

  // بيانات المريض الحالي (تُغذّي الحاسبات السريرية تلقائياً)
  const [patientName, setPatientName] = useState("مراجع جديد");
  const [patientPhone, setPatientPhone] = useState("07701234567");
  const [patientAge, setPatientAge] = useState("38");
  const [patientSex, setPatientSex] = useState<"male" | "female">("male");
  const [weightKg, setWeightKg] = useState("78");
  const [heightCm, setHeightCm] = useState("174");
  const [sbp, setSbp] = useState("125");
  const [dbp, setDbp] = useState("80");
  const [hr, setHr] = useState("76");
  const [creatinine, setCreatinine] = useState("0.9");
  const [hba1c, setHba1c] = useState("5.6");
  const [lmpDate, setLmpDate] = useState("");
  const [allergies, setAllergies] = useState("");
  const [chronicConditions, setChronicConditions] = useState("");
  const [selectedLabs, setSelectedLabs] = useState<string[]>([]);

  // المساعد الصوتي والوصفة الذكية
  const [transcript, setTranscript] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [isExtractingAI, setIsExtractingAI] = useState(false);
  const [aiProviderUsed, setAiProviderUsed] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [prescription, setPrescription] = useState<StructuredPrescription>({
    diagnosis: "",
    medications: [],
    labs: [],
    patientInstructions: "",
    suggestedFollowUpDays: 7,
  });

  // طابور المراجعين ومنع التسرب المالي
  const [queueList, setQueueList] = useState<QueueItem[]>([]);
  const [newQueueName, setNewQueueName] = useState("");
  const [newQueuePhone, setNewQueuePhone] = useState("");
  const [newQueueType, setNewQueueType] = useState<QueueVisitType>("appointment");
  const [newQueueFee, setNewQueueFee] = useState("25000");

  // محرك المتابعة العلاجية وتقييم جوجل (الميزة القاتلة)
  const [recoveryList, setRecoveryList] = useState<VisitRecoveryRecord[]>([]);
  const [whatsAppCloudReady, setWhatsAppCloudReady] = useState(false);
  const [sendingRecoveryId, setSendingRecoveryId] = useState<string | null>(null);
  const [isSyncingRecovery, setIsSyncingRecovery] = useState(false);

  const [calcAuditRecords, setCalcAuditRecords] = useState<CalculationAuditRecord[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const recognitionRef = useRef<{ stop?: () => void } | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    setVoiceMinutesUsed(session.quotaUsage.voiceMinutesUsed || 0);
  }, [session.quotaUsage.voiceMinutesUsed]);

  // تحميل السجلات من IndexedDB عند بدء التشغيل
  const refreshEmrDirectory = useCallback(async () => {
    const list = await getAllEmrPatients();
    setEmrPatients(list);
  }, []);

  useEffect(() => {
    void refreshEmrDirectory();
  }, [refreshEmrDirectory]);

  // تحديث سجل الزيارات السابقة تلقائياً عند تغيير المريض النشط
  useEffect(() => {
    const pid = normalizePatientKey(patientName, patientPhone);
    void getVisitsForPatient(pid).then((visits) => {
      setPatientHistoryVisits(visits);
    });
  }, [patientName, patientPhone]);

  // مزامنة ردود المرضى الواردة من WhatsApp Webhook
  const syncRecoveryFromServer = useCallback(
    async (silent = true) => {
      if (!silent) setIsSyncingRecovery(true);
      try {
        const res = await fetch("/api/whatsapp-recovery", { method: "GET" });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) return;

        setWhatsAppCloudReady(Boolean(data.cloudConfigured));
        const serverItems = Array.isArray(data.items) ? data.items : [];
        if (serverItems.length > 0) {
          setRecoveryList((prev) => {
            const byId = new Map(
              serverItems.map((s: { visitId: string }) => [s.visitId, s])
            );
            const next = prev.map((localRec) => {
              const matched = byId.get(localRec.visitId) as
                | {
                    recoveryStatus: RecoveryStatus;
                    googleReviewSent: boolean;
                    urgentDoctorAlert: boolean;
                  }
                | undefined;
              if (!matched) return localRec;
              return {
                ...localRec,
                recoveryStatus: matched.recoveryStatus,
                googleReviewSent: matched.googleReviewSent,
                urgentDoctorAlert: matched.urgentDoctorAlert,
              };
            });
            safeSaveData(LOCAL_DATA_KEYS.RECOVERY, next);
            return next;
          });
        }
        if (!silent) showToast("✓ تمت مزامنة ردود المرضى من خادم واتساب.");
      } catch {
        if (!silent) showToast("تعذر الاتصال بخادم المزامنة حالياً.");
      } finally {
        if (!silent) setIsSyncingRecovery(false);
      }
    },
    [showToast]
  );

  // تهيئة البيانات المخزنة محلياً وفحص دعم المايكروفون بأمان
  useEffect(() => {
    if (typeof window === "undefined") return;

    const savedDark = window.localStorage.getItem(LOCAL_DATA_KEYS.DARK_MODE) === "1";
    setDarkMode(savedDark);

    const savedMaps = window.localStorage.getItem(LOCAL_DATA_KEYS.GOOGLE_MAPS_URL);
    if (savedMaps) setGoogleMapsUrl(savedMaps);

    const initialQueue = safeLoadArray<QueueItem>(LOCAL_DATA_KEYS.QUEUE, [
      {
        id: "q_demo_1",
        queueNumber: 1,
        patientName: "علي كاظم الجبوري",
        patientPhone: "07712345678",
        visitType: "appointment",
        status: "waiting",
        feeIqd: 25000,
        isPaid: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: "q_demo_2",
        queueNumber: 2,
        patientName: "زهراء محمد الساعدي",
        patientPhone: "07812345678",
        visitType: "walk_in",
        status: "waiting",
        feeIqd: 25000,
        isPaid: false,
        createdAt: new Date().toISOString(),
      },
    ]);
    setQueueList(initialQueue);

    const initialRecovery = safeLoadArray<VisitRecoveryRecord>(
      LOCAL_DATA_KEYS.RECOVERY,
      [
        {
          visitId: "rec_demo_1",
          patientName: "حسين عبد الأمير",
          patientPhone: "07709876543",
          diagnosis: "التهاب البلعوم واللوزتين الحاد",
          followUpDate: new Date().toISOString().split("T")[0],
          recoveryStatus: "pending",
          googleReviewSent: false,
          urgentDoctorAlert: false,
        },
      ]
    );
    setRecoveryList(initialRecovery);
    void syncRecoveryFromServer(true);

    const winAny = window as unknown as Record<string, unknown>;
    if (winAny.SpeechRecognition || winAny.webkitSpeechRecognition) {
      setVoiceSupported(true);
    }

    return () => {
      if (recognitionRef.current && typeof recognitionRef.current.stop === "function") {
        try {
          recognitionRef.current.stop();
        } catch {
          // تجاهل
        }
      }
    };
  }, [syncRecoveryFromServer]);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      safeSaveData(LOCAL_DATA_KEYS.DARK_MODE, next ? "1" : "0");
      return next;
    });
  };

  const currentSpecialty = useMemo(
    () =>
      SPECIALTIES_CONFIG[activeSpecialtyId] ||
      SPECIALTIES_CONFIG.internal_general,
    [activeSpecialtyId]
  );

  // سياق المريض الذكي للتعبئة التلقائية في جميع الحاسبات السريرية
  const patientClinicalContext: PatientClinicalContext = useMemo(() => {
    const w = parseOptionalNumber(weightKg);
    const h = parseOptionalNumber(heightCm);
    const bmi =
      w && h && h > 0 ? Math.round((w / Math.pow(h / 100, 2)) * 10) / 10 : undefined;

    return {
      patientId: normalizePatientKey(patientName, patientPhone),
      age: parseOptionalNumber(patientAge),
      sex: patientSex,
      weightKg: w,
      heightCm: h,
      bmi,
      sbp: parseOptionalNumber(sbp),
      dbp: parseOptionalNumber(dbp),
      hr: parseOptionalNumber(hr),
      creatinine: parseOptionalNumber(creatinine),
      hba1c: parseOptionalNumber(hba1c),
      lmpDate: lmpDate || undefined,
    };
  }, [
    patientName,
    patientPhone,
    patientAge,
    patientSex,
    weightKg,
    heightCm,
    sbp,
    dbp,
    hr,
    creatinine,
    hba1c,
    lmpDate,
  ]);

  const quotas = useMemo(
    () => calculatePlanQuotas(session.tier, session.doctorsCount),
    [session.tier, session.doctorsCount]
  );

  // البحث السريع في ملفات المراجعين المحفوظة في IndexedDB
  const matchedEmrPatients = useMemo(() => {
    const q = emrSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return emrPatients
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.phone.replace(/\s+/g, "").includes(q)
      )
      .slice(0, 6);
  }, [emrPatients, emrSearchQuery]);

  const handleLoadPatientFromEmr = async (profile: EmrPatientProfile) => {
    setPatientName(profile.fullName);
    setPatientPhone(profile.phone);
    if (profile.age !== undefined) setPatientAge(String(profile.age));
    setPatientSex(profile.sex);
    if (profile.weightKg !== undefined) setWeightKg(String(profile.weightKg));
    if (profile.heightCm !== undefined) setHeightCm(String(profile.heightCm));
    if (profile.lastSbp !== undefined) setSbp(String(profile.lastSbp));
    if (profile.lastDbp !== undefined) setDbp(String(profile.lastDbp));
    if (profile.lastHr !== undefined) setHr(String(profile.lastHr));
    if (profile.lastCreatinine !== undefined)
      setCreatinine(String(profile.lastCreatinine));
    if (profile.lastHba1c !== undefined) setHba1c(String(profile.lastHba1c));
    setLmpDate(profile.lmpDate || "");
    setAllergies(profile.allergies || "");
    setChronicConditions(profile.chronicConditions || "");
    setEmrSearchQuery("");

    const visits = await getVisitsForPatient(profile.id);
    setPatientHistoryVisits(visits);
    showToast(
      `✓ تم تحميل ملف ${profile.fullName} (${visits.length} زيارات سابقة).`
    );
  };

  // تصدير واستيراد النسخة الاحتياطية الكاملة للسجل الطبي (JSON)
  const handleExportEmrBackup = async () => {
    try {
      const bundle = await buildEmrBackupBundle(session.clinicName);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateTag = new Date().toISOString().split("T")[0];
      a.href = url;
      a.download = `Logos_EMR_Backup_${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(
        `✓ تم تصدير النسخة الاحتياطية (${bundle.patients.length} مريض، ${bundle.visits.length} زيارة).`
      );
    } catch {
      showToast("تعذر تصدير النسخة الاحتياطية.");
    }
  };

  const handleImportEmrBackupFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await restoreEmrBackupBundle(text);
      await refreshEmrDirectory();
      showToast(
        `✓ تمت استعادة ${res.importedPatients} مريض و ${res.importedVisits} زيارة بنجاح.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "فشل استيراد ملف النسخة الاحتياطية."
      );
    } finally {
      e.target.value = "";
    }
  };

  // ==========================================================================
  // 1. الالتقاط الصوتي المجاني في المتصفح (Web Speech API)
  // ==========================================================================
  const handleToggleVoiceCapture = () => {
    if (isReadOnly) {
      showToast("الحساب في وضع القراءة فقط.");
      return;
    }

    if (isRecording) {
      if (recognitionRef.current && typeof recognitionRef.current.stop === "function") {
        try {
          recognitionRef.current.stop();
        } catch {
          // تجاهل
        }
      }
      setIsRecording(false);
      return;
    }

    if (typeof window === "undefined") return;
    const winAny = window as unknown as Record<string, unknown>;
    const SpeechRecCtor = (winAny.SpeechRecognition ||
      winAny.webkitSpeechRecognition) as
      | (new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((event: {
            resultIndex: number;
            results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
          }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        })
      | undefined;

    if (!SpeechRecCtor) {
      showToast("متصفحك الحالي لا يدعم الإملاء الصوتي المباشر، يمكنك الكتابة يدوياً.");
      return;
    }

    try {
      const recognition = new SpeechRecCtor();
      recognition.lang = "ar-IQ";
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onresult = (event) => {
        let finalChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i]?.isFinal && event.results[i][0]?.transcript) {
            finalChunk += event.results[i][0].transcript + " ";
          }
        }
        if (finalChunk.trim()) {
          setTranscript((prev) =>
            prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim()
          );
        }
      };

      recognition.onerror = () => {
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
      showToast("تعذر تشغيل المايكروفون. تأكد من منح صلاحية الصوت للمتصفح.");
    }
  };

  // ==========================================================================
  // 2. استخراج الوصفة الطبية بالذكاء الاصطناعي (/api/ai-scribe)
  // ==========================================================================
  const handleExtractPrescription = async () => {
    if (isReadOnly) {
      showToast("لا يمكن توليد وصفات جديدة في وضع القراءة فقط.");
      return;
    }

    if (!transcript.trim()) {
      setAiError("يرجى التحدث أو كتابة ملاحظات التشخيص والعلاج أولاً.");
      return;
    }

    const liveSession: StoredLicenseSession = {
      ...session,
      quotaUsage: {
        ...session.quotaUsage,
        voiceMinutesUsed,
      },
    };
    const access = evaluateFeatureAccess(liveSession, "voice_ai");
    if (!access.allowed) {
      setAiError(
        access.reasonAr ||
          "المساعد الصوتي الذكي متوفر في باقة Logos Intelligence والمجمعات."
      );
      return;
    }

    setIsExtractingAI(true);
    setAiError(null);

    try {
      const res = await fetch("/api/ai-scribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          licenseKey: session.licenseKey,
          transcript: transcript.trim(),
          specialtyName: currentSpecialty.nameAr,
          defaultFollowUpDays: currentSpecialty.defaultFollowUpDays,
          patientName,
          patientAge,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.prescription) {
        setAiError(data?.error || "تعذر تحليل النص السريري حالياً.");
        return;
      }

      const extracted: StructuredPrescription = data.prescription;
      setPrescription({
        ...extracted,
        labs: Array.from(new Set([...(extracted.labs || []), ...selectedLabs])),
      });
      setAiProviderUsed(data.provider || "ai");

      const serverUsed =
        typeof data.voiceMinutesUsed === "number" ? data.voiceMinutesUsed : undefined;
      const delta =
        serverUsed !== undefined ? Math.max(0, serverUsed - voiceMinutesUsed) : 1;
      const updatedSession = incrementLocalQuotaUsage({
        voiceMinutesDelta: delta > 0 ? delta : 1,
      });
      setVoiceMinutesUsed(
        serverUsed ??
          updatedSession?.quotaUsage.voiceMinutesUsed ??
          voiceMinutesUsed + 1
      );

      showToast("تم تنظيم الوصفة الطبية وتحديد موعد المتابعة بنجاح.");
    } catch {
      setAiError("حدث خطأ أثناء الاتصال بمحرك الذكاء الاصطناعي.");
    } finally {
      setIsExtractingAI(false);
    }
  };

  const handleAddMedicationRow = () => {
    setPrescription((prev) => ({
      ...prev,
      medications: [
        ...prev.medications,
        { name: "", dosage: "حبة مرتين يومياً", duration: "5 أيام" },
      ],
    }));
  };

  const handleUpdateMedication = (
    idx: number,
    field: keyof MedicationItem,
    value: string
  ) => {
    setPrescription((prev) => {
      const copy = [...prev.medications];
      if (!copy[idx]) return prev;
      copy[idx] = { ...copy[idx], [field]: value };
      return { ...prev, medications: copy };
    });
  };

  const handleRemoveMedication = (idx: number) => {
    setPrescription((prev) => ({
      ...prev,
      medications: prev.medications.filter((_, i) => i !== idx),
    }));
  };

  const toggleQuickLab = (labName: string) => {
    setSelectedLabs((prev) => {
      const exists = prev.includes(labName);
      const next = exists ? prev.filter((l) => l !== labName) : [...prev, labName];
      setPrescription((p) => ({
        ...p,
        labs: exists
          ? p.labs.filter((l) => l !== labName)
          : Array.from(new Set([...p.labs, labName])),
      }));
      return next;
    });
  };

  // ==========================================================================
  // 3. حفظ الزيارة في IndexedDB EMR + جدولتها في محرك المتابعة وتقييم جوجل
  // ==========================================================================
  const handleFinalizeVisitAndScheduleRecovery = async () => {
    if (isReadOnly) {
      showToast("الحساب في وضع القراءة فقط.");
      return;
    }

    const followDays = Math.max(1, Number(prescription.suggestedFollowUpDays) || 7);
    const followDate = new Date(Date.now() + followDays * 86400000)
      .toISOString()
      .split("T")[0];

    const cleanName = patientName.trim() || "مراجع العيادة";
    const cleanPhone = patientPhone.trim();
    const diagText =
      prescription.diagnosis.trim() ||
      transcript.trim().slice(0, 80) ||
      "استشارة طبية";

    // 1. الحفظ الدائم في قاعدة بيانات IndexedDB المحلية (EMR)
    try {
      const saved = await saveConsultationToEmr({
        patientProfile: {
          fullName: cleanName,
          phone: cleanPhone,
          age: parseOptionalNumber(patientAge),
          sex: patientSex,
          weightKg: parseOptionalNumber(weightKg),
          heightCm: parseOptionalNumber(heightCm),
          allergies: allergies.trim(),
          chronicConditions: chronicConditions.trim(),
          lastSbp: parseOptionalNumber(sbp),
          lastDbp: parseOptionalNumber(dbp),
          lastHr: parseOptionalNumber(hr),
          lastCreatinine: parseOptionalNumber(creatinine),
          lastHba1c: parseOptionalNumber(hba1c),
          lmpDate: lmpDate || undefined,
        },
        visit: {
          patientName: cleanName,
          patientPhone: cleanPhone,
          specialtyId: activeSpecialtyId,
          specialtyNameAr: currentSpecialty.nameAr,
          doctorName: session.doctorName,
          transcript: transcript.trim(),
          prescription: {
            ...prescription,
            diagnosis: diagText,
          },
          vitalsSnapshot: {
            age: parseOptionalNumber(patientAge),
            weightKg: parseOptionalNumber(weightKg),
            heightCm: parseOptionalNumber(heightCm),
            sbp: parseOptionalNumber(sbp),
            dbp: parseOptionalNumber(dbp),
            hr: parseOptionalNumber(hr),
            creatinine: parseOptionalNumber(creatinine),
            hba1c: parseOptionalNumber(hba1c),
          },
          calculatorRecords: calcAuditRecords,
          followUpDate: followDate,
        },
      });

      await refreshEmrDirectory();
      const updatedVisits = await getVisitsForPatient(saved.patient.id);
      setPatientHistoryVisits(updatedVisits);
    } catch {
      // استمرار الجدولة حتى في حال قيود المتصفح
    }

    // 2. الإدراج في محرك المتابعة العلاجية وتقييم جوجل
    const newRecord: VisitRecoveryRecord = {
      visitId: `vis_${Date.now()}`,
      patientName: cleanName,
      patientPhone: cleanPhone,
      diagnosis: diagText,
      followUpDate: followDate,
      recoveryStatus: "pending",
      googleReviewSent: false,
      urgentDoctorAlert: false,
    };

    setRecoveryList((prev) => {
      const next = [newRecord, ...prev];
      safeSaveData(LOCAL_DATA_KEYS.RECOVERY, next);
      return next;
    });

    // 3. تحديث حالة المريض في الطابور إلى مكتمل
    setQueueList((prev) => {
      const next = prev.map((q) =>
        q.patientName === cleanName && q.status !== "completed"
          ? { ...q, status: "completed" as const }
          : q
      );
      safeSaveData(LOCAL_DATA_KEYS.QUEUE, next);
      return next;
    });

    showToast(
      `✓ حُفظت الزيارة في السجل الطبي وجُدول الاطمئنان بعد ${followDays} أيام.`
    );
  };

  // إرسال رسالة الاطمئنان تلقائياً عبر API (مع الرجوع الذكي لرابط واتساب)
  const handleAutomatedRecoverySend = async (rec: VisitRecoveryRecord) => {
    setSendingRecoveryId(rec.visitId);
    try {
      const res = await fetch("/api/whatsapp-recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_followup",
          visitId: rec.visitId,
          clinicName: session.clinicName,
          patientName: rec.patientName,
          patientPhone: rec.patientPhone,
          diagnosis: rec.diagnosis,
          followUpDate: rec.followUpDate,
          googleMapsUrl,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        showToast(data?.error || "تعذر إرسال رسالة المتابعة.");
        return;
      }

      if (data.sentViaCloud) {
        showToast(
          `✓ أُرسلت رسالة الاطمئنان تلقائياً إلى ${rec.patientName} عبر WhatsApp API.`
        );
      } else if (data.fallbackWaUrl && typeof window !== "undefined") {
        window.open(data.fallbackWaUrl, "_blank", "noopener,noreferrer");
        showToast(
          "تم تسجيل المريض للمتابعة الآلية وفتح واتساب للإرسال المباشر."
        );
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بخدمة واتساب.");
    } finally {
      setSendingRecoveryId(null);
    }
  };

  const handlePrintPrescription = () => {
    if (typeof window === "undefined") return;
    const win = window.open("", "_blank", "width=760,height=860");
    if (!win) return;

    const medsHtml =
      prescription.medications.length > 0
        ? prescription.medications
            .map(
              (m, i) => `<tr>
              <td style="padding:8px;border:1px solid #cbd5e1;">${i + 1}</td>
              <td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;" dir="ltr">${escapeHtml(
                m.name
              )}</td>
              <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(
                m.dosage
              )}</td>
              <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(
                m.duration
              )}</td>
            </tr>`
            )
            .join("")
        : `<tr><td colspan="4" style="padding:10px;text-align:center;">لا توجد أدوية مضافة</td></tr>`;

    const labsHtml =
      prescription.labs.length > 0
        ? `<p><strong>الفحوصات والتحاليل المطلوبة:</strong> ${escapeHtml(
            prescription.labs.join(" • ")
          )}</p>`
        : "";

    const allergyHtml = allergies.trim()
      ? `<p style="color:#b91c1c;"><strong>تنبيه الحساسية الدوائية:</strong> ${escapeHtml(
          allergies.trim()
        )}</p>`
      : "";

    win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>وصفة طبية - ${escapeHtml(patientName)}</title>
  <style>
    body { font-family: Tahoma, Arial, sans-serif; padding: 28px; color: #1E2925; line-height: 1.7; }
    .top { display: flex; justify-content: space-between; border-bottom: 3px solid #236B58; padding-bottom: 12px; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; }
    .box { background: #F4F7F5; padding: 12px 16px; border-radius: 10px; border: 1px solid #d1d5db; margin-top: 14px; }
  </style>
</head>
<body>
  <div class="top">
    <div>
      <h2 style="margin:0;color:#236B58;">${escapeHtml(session.clinicName)}</h2>
      <div><strong>${escapeHtml(session.doctorName)}</strong> — ${escapeHtml(
      currentSpecialty.nameAr
    )}</div>
    </div>
    <div style="text-align:left;font-size:13px;">
      <div><strong>المريض:</strong> ${escapeHtml(patientName)} (${escapeHtml(
      patientAge
    )} سنة)</div>
      <div><strong>التاريخ:</strong> ${new Date().toLocaleDateString("ar-IQ")}</div>
    </div>
  </div>

  ${allergyHtml}
  <p><strong>التشخيص السريري:</strong> ${escapeHtml(
    prescription.diagnosis || "—"
  )}</p>

  <table>
    <thead>
      <tr style="background:#e2e8f0;">
        <th style="padding:8px;border:1px solid #cbd5e1;">#</th>
        <th style="padding:8px;border:1px solid #cbd5e1;">العلاج (Medication)</th>
        <th style="padding:8px;border:1px solid #cbd5e1;">الجرعة والاستخدام</th>
        <th style="padding:8px;border:1px solid #cbd5e1;">المدة</th>
      </tr>
    </thead>
    <tbody>${medsHtml}</tbody>
  </table>

  ${labsHtml}

  <div class="box">
    <strong>إرشادات وتعليمات المريض:</strong>
    <p style="margin:4px 0 0;">${escapeHtml(
      prescription.patientInstructions || "الالتزام بالعلاج ومراجعة العيادة عند الحاجة."
    )}</p>
    <p style="margin:8px 0 0;font-size:13px;color:#236B58;">
      <strong>موعد المراجعة المقترح:</strong> بعد ${
        prescription.suggestedFollowUpDays
      } أيام
    </p>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  // ==========================================================================
  // 4. إدارة الطابور ومنع التسرب المالي (Secretary & Anti-Leakage Ledger)
  // ==========================================================================
  const handleAddQueuePatient = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      showToast("الحساب في وضع القراءة فقط.");
      return;
    }
    if (!newQueueName.trim()) return;

    const fee = Math.max(0, Number(newQueueFee) || 0);
    const nextNum =
      queueList.length > 0
        ? Math.max(...queueList.map((q) => q.queueNumber)) + 1
        : 1;

    const item: QueueItem = {
      id: `q_${Date.now()}`,
      queueNumber: nextNum,
      patientName: newQueueName.trim(),
      patientPhone: newQueuePhone.trim(),
      visitType: newQueueType,
      status: "waiting",
      feeIqd: fee,
      isPaid: false,
      createdAt: new Date().toISOString(),
    };

    setQueueList((prev) => {
      const next = [...prev, item];
      safeSaveData(LOCAL_DATA_KEYS.QUEUE, next);
      return next;
    });

    setNewQueueName("");
    setNewQueuePhone("");
    showToast(`تمت إضافة ${item.patientName} إلى الطابور (رقم ${nextNum}).`);
  };

  const handleSelectPatientFromQueue = async (item: QueueItem) => {
    const existing = emrPatients.find(
      (p) => p.id === normalizePatientKey(item.patientName, item.patientPhone)
    );
    if (existing) {
      await handleLoadPatientFromEmr(existing);
    } else {
      setPatientName(item.patientName);
      if (item.patientPhone) setPatientPhone(item.patientPhone);
    }

    setQueueList((prev) => {
      const next = prev.map((q) =>
        q.id === item.id ? { ...q, status: "in_room" as const } : q
      );
      safeSaveData(LOCAL_DATA_KEYS.QUEUE, next);
      return next;
    });

    setActiveTab("consultation");
    showToast(`تم إدخال المريض ${item.patientName} إلى غرفة الفحص.`);
  };

  const handleToggleQueuePaid = (id: string) => {
    setQueueList((prev) => {
      const next = prev.map((q) =>
        q.id === id ? { ...q, isPaid: !q.isPaid } : q
      );
      safeSaveData(LOCAL_DATA_KEYS.QUEUE, next);
      return next;
    });
  };

  const financialSummary = useMemo(() => {
    const totalExpected = queueList.reduce((sum, q) => sum + (q.feeIqd || 0), 0);
    const totalCollected = queueList
      .filter((q) => q.isPaid)
      .reduce((sum, q) => sum + (q.feeIqd || 0), 0);
    const uncollected = Math.max(0, totalExpected - totalCollected);
    const walkInsCount = queueList.filter((q) => q.visitType === "walk_in").length;
    return { totalExpected, totalCollected, uncollected, walkInsCount };
  }, [queueList]);

  // ==========================================================================
  // 5. تحديث حالة استجابة المريض في محرك المتابعة وتقييم جوجل
  // ==========================================================================
  const handleUpdateRecoveryStatus = (
    visitId: string,
    newStatus: RecoveryStatus
  ) => {
    setRecoveryList((prev) => {
      const next = prev.map((rec) =>
        rec.visitId === visitId
          ? {
              ...rec,
              recoveryStatus: newStatus,
              urgentDoctorAlert: newStatus === "same",
            }
          : rec
      );
      safeSaveData(LOCAL_DATA_KEYS.RECOVERY, next);
      return next;
    });
  };

  const markGoogleReviewSent = (visitId: string) => {
    setRecoveryList((prev) => {
      const next = prev.map((rec) =>
        rec.visitId === visitId ? { ...rec, googleReviewSent: true } : rec
      );
      safeSaveData(LOCAL_DATA_KEYS.RECOVERY, next);
      return next;
    });
  };

  const urgentAlertsCount = useMemo(
    () => recoveryList.filter((r) => r.recoveryStatus === "same").length,
    [recoveryList]
  );

  // أنماط الألوان المريحة للعين
  const shellBg = darkMode
    ? "bg-[#161B19] text-[#E8EFEA]"
    : "bg-[#F4F7F5] text-[#1E2925]";
  const cardBg = darkMode
    ? "bg-[#1E2623] border-[#2E3A35] text-[#E8EFEA]"
    : "bg-white border-[#D8E2DD] text-[#1E2925]";
  const inputBg = darkMode
    ? "bg-[#161B19] border-[#33413B] text-white"
    : "bg-[#F9FBFA] border-[#CBD5D0] text-[#1E2925]";

  return (
    <div dir="rtl" className={`min-h-screen ${shellBg} transition-colors`}>
      {/* إشعار عائم */}
      {toastMessage && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#236B58] text-white px-5 py-2.5 rounded-2xl shadow-lg text-xs sm:text-sm font-bold">
          {toastMessage}
        </div>
      )}

      {/* نافذة سجل الزيارات السابقة للمريض (Longitudinal EMR Timeline) */}
      {showHistoryDrawer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div
            className={`max-w-2xl w-full max-h-[82vh] overflow-y-auto rounded-3xl border p-5 space-y-4 shadow-2xl ${cardBg}`}
          >
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-[#236B58]">
                  🗂️ السجل الطبي الطولي للمريض: {patientName}
                </h3>
                <p className="text-xs opacity-70">
                  إجمالي الزيارات المحفوظة محلياً: {patientHistoryVisits.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryDrawer(false)}
                className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-600 text-xs font-extrabold"
              >
                ✕ إغلاق
              </button>
            </div>

            {patientHistoryVisits.length === 0 ? (
              <div className="text-center py-8 text-xs opacity-70">
                لا توجد زيارات سابقة مسجلة لهذا المريض بعد.
              </div>
            ) : (
              <div className="space-y-3">
                {patientHistoryVisits.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-black/10 p-3.5 space-y-2 bg-black/[0.02]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-[#236B58]">
                        {new Date(v.createdAt).toLocaleDateString("ar-IQ")} —{" "}
                        {v.specialtyNameAr}
                      </span>
                      <span className="opacity-70">{v.doctorName}</span>
                    </div>
                    <div className="text-xs">
                      <strong>التشخيص:</strong> {v.prescription.diagnosis || "—"}
                    </div>
                    {v.prescription.medications.length > 0 && (
                      <div className="text-xs">
                        <strong>الأدوية:</strong>{" "}
                        {v.prescription.medications
                          .map((m) => `${m.name} (${m.dosage})`)
                          .join(" • ")}
                      </div>
                    )}
                    {v.prescription.labs.length > 0 && (
                      <div className="text-xs">
                        <strong>الفحوصات:</strong> {v.prescription.labs.join(" • ")}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPrescription(v.prescription);
                        setShowHistoryDrawer(false);
                        showToast("تم نسخ الوصفة السابقة لتعديلها وتكرارها.");
                      }}
                      className="text-[11px] font-extrabold text-[#236B58] hover:underline"
                    >
                      ↻ تكرار هذه الوصفة في الزيارة الحالية
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* الشريط العلوي للعيادة */}
      <header
        className={`border-b ${
          darkMode
            ? "bg-[#1A221F] border-[#2E3A35]"
            : "bg-white border-[#D8E2DD]"
        } sticky top-0 z-30`}
      >
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              style={{ backgroundColor: currentSpecialty.accentHex }}
              className="w-10 h-10 rounded-2xl text-white font-extrabold text-lg flex items-center justify-center shadow-xs"
            >
              L
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-extrabold text-base sm:text-lg leading-tight">
                  {session.clinicName}
                </h1>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#236B58]/15 text-[#236B58]">
                  {session.doctorName}
                </span>
              </div>
              <p className="text-xs opacity-70">
                الباقة: {session.tier.toUpperCase()} • الحصة الصوتية:{" "}
                {voiceMinutesUsed}/{quotas.voiceMinutesLimit} د • السجلات:{" "}
                {emrPatients.length} مريض
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* تبديل التخصص الطبي من بين 44 تخصصاً */}
            <select
              value={activeSpecialtyId}
              onChange={(e) => setActiveSpecialtyId(e.target.value)}
              aria-label="الاختصاص الطبي الحالي"
              className={`rounded-xl border px-3 py-1.5 text-xs sm:text-sm font-bold focus:outline-none ${inputBg}`}
            >
              {Object.entries(SPECIALTY_CATEGORIES).map(([catKey, catLabel]) => (
                <optgroup key={catKey} label={catLabel}>
                  {Object.values(SPECIALTIES_CONFIG)
                    .filter((s) => s.category === catKey)
                    .map((spec) => (
                      <option key={spec.id} value={spec.id}>
                        {spec.nameAr}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleExportEmrBackup()}
              title="تصدير نسخة احتياطية كاملة للسجلات الطبية"
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${cardBg}`}
            >
              💾 نسخ احتياطي
            </button>

            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              title="استعادة نسخة احتياطية للسجلات الطبية"
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${cardBg}`}
            >
              📥 استعادة
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportEmrBackupFile}
              className="hidden"
            />

            <button
              type="button"
              onClick={toggleDarkMode}
              title="تبديل الوضع الليلي المريح"
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${cardBg}`}
            >
              {darkMode ? "☀️ نهاري" : "🌙 ليلي"}
            </button>

            <button
              type="button"
              onClick={() => {
                clearLicenseSession();
                window.location.reload();
              }}
              className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-600 text-xs font-bold hover:bg-rose-50"
            >
              تبديل الرمز
            </button>
          </div>
        </div>

        {/* شريط التنقل الرئيسي */}
        <div className="max-w-7xl mx-auto px-4 pb-2.5 flex flex-wrap gap-2">
          {(
            [
              {
                id: "consultation",
                label: "🩺 غرفة الفحص والوصفة الذكية",
              },
              {
                id: "calculators",
                label: `🧮 الحاسبات السريرية (${calcAuditRecords.length})`,
              },
              {
                id: "recovery",
                label: `🌿 المتابعة وتقييم جوجل${
                  urgentAlertsCount > 0 ? ` (🚨 ${urgentAlertsCount})` : ""
                }`,
              },
              {
                id: "queue_finance",
                label: `📋 الاستقبال والصندوق (${queueList.length})`,
              },
            ] as Array<{ id: WorkspaceTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                  active
                    ? "bg-[#236B58] text-white shadow-xs"
                    : `${cardBg} border hover:border-[#236B58]`
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* المحتوى الرئيسي */}
      <main className="max-w-7xl mx-auto px-4 py-5 space-y-5">
        {/* بطاقة بيانات المريض الحيوية المشتركة + البحث في السجل الطبي المحلي */}
        <section className={`rounded-2xl border p-4 shadow-xs space-y-3 ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-extrabold text-sm sm:text-base text-[#236B58]">
                ملف المريض النشط ({currentSpecialty.nameAr})
              </h2>
              <button
                type="button"
                onClick={() => setShowHistoryDrawer(true)}
                className="text-xs px-3 py-1 rounded-full bg-[#236B58]/15 text-[#236B58] font-extrabold hover:bg-[#236B58]/25 transition"
              >
                🗂️ الزيارات السابقة ({patientHistoryVisits.length})
              </button>
            </div>

            {/* شريط استدعاء مراجع سابق من IndexedDB */}
            <div className="relative w-full sm:w-72">
              <input
                type="text"
                value={emrSearchQuery}
                onChange={(e) => setEmrSearchQuery(e.target.value)}
                placeholder="🔍 استدعاء مراجع سابق بالاسم أو الهاتف..."
                className={`w-full rounded-xl border px-3 py-1.5 text-xs ${inputBg}`}
              />
              {matchedEmrPatients.length > 0 && (
                <div
                  className={`absolute left-0 right-0 mt-1 rounded-2xl border shadow-xl z-40 overflow-hidden ${cardBg}`}
                >
                  {matchedEmrPatients.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void handleLoadPatientFromEmr(p)}
                      className="w-full text-right px-3.5 py-2 text-xs hover:bg-[#236B58]/10 border-b border-black/5 flex items-center justify-between"
                    >
                      <span className="font-bold">{p.fullName}</span>
                      <span className="font-mono opacity-75" dir="ltr">
                        {p.phone} ({p.visitsCount})
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                اسم المريض
              </label>
              <input
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className={`w-full rounded-xl border px-3 py-1.5 text-sm font-bold ${inputBg}`}
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                رقم الهاتف (واتساب)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                className={`w-full rounded-xl border px-3 py-1.5 text-sm text-right ${inputBg}`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                العمر (سنة)
              </label>
              <input
                type="number"
                value={patientAge}
                onChange={(e) => setPatientAge(e.target.value)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                الجنس
              </label>
              <select
                value={patientSex}
                onChange={(e) =>
                  setPatientSex(e.target.value === "female" ? "female" : "male")
                }
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              >
                <option value="male">ذكر</option>
                <option value="female">أنثى</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                الوزن (kg)
              </label>
              <input
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                الطول (cm)
              </label>
              <input
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                الضغط الانقباضي
              </label>
              <input
                type="number"
                value={sbp}
                onChange={(e) => setSbp(e.target.value)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                الضغط الانبساطي
              </label>
              <input
                type="number"
                value={dbp}
                onChange={(e) => setDbp(e.target.value)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                النبض (HR)
              </label>
              <input
                type="number"
                value={hr}
                onChange={(e) => setHr(e.target.value)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                Creatinine
              </label>
              <input
                type="number"
                step="0.1"
                value={creatinine}
                onChange={(e) => setCreatinine(e.target.value)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                HbA1c (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={hba1c}
                onChange={(e) => setHba1c(e.target.value)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-rose-600 mb-1">
                الحساسية الدوائية (Allergies)
              </label>
              <input
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="مثال: Penicillin, NSAIDs..."
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-bold opacity-75 mb-1">
                الأمراض المزمنة (Chronic)
              </label>
              <input
                type="text"
                value={chronicConditions}
                onChange={(e) => setChronicConditions(e.target.value)}
                placeholder="مثال: سكري، ضغط، ربو..."
                className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
              />
            </div>

            {patientSex === "female" && (
              <div className="col-span-2">
                <label className="block text-[11px] font-bold opacity-75 mb-1">
                  تاريخ آخر دورة (LMP للحوامل)
                </label>
                <input
                  type="date"
                  value={lmpDate}
                  onChange={(e) => setLmpDate(e.target.value)}
                  className={`w-full rounded-xl border px-2.5 py-1.5 text-sm ${inputBg}`}
                />
              </div>
            )}
          </div>
        </section>

        {/* ==================================================================== */}
        {/* التبويب 1: غرفة الفحص والمساعد الصوتي والوصفة الذكية                 */}
        {/* ==================================================================== */}
        {activeTab === "consultation" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* عمود الإملاء الصوتي والفحوصات السريعة */}
            <div className={`lg:col-span-5 rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold text-base">
                  🎙️ المساعد الصوتي الصامت (AI Scribe)
                </h3>
                {voiceSupported && (
                  <button
                    type="button"
                    onClick={handleToggleVoiceCapture}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                      isRecording
                        ? "bg-rose-600 text-white animate-pulse"
                        : "bg-[#236B58] text-white hover:bg-[#1B5445]"
                    }`}
                  >
                    {isRecording ? "⏹ إيقاف التسجيل" : "🎤 بدء الإملاء الصوتي"}
                  </button>
                )}
              </div>

              <textarea
                rows={6}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="تحدث أو اكتب ملاحظات الفحص والتشخيص والعلاج (مثال: المريض يعاني من التهاب اللوزتين الحاد، نعطيه Augmentin 1g حبة مرتين يومياً لمدة 7 أيام، مع Panadol عند الحاجة)..."
                className={`w-full rounded-2xl border p-3.5 text-sm leading-relaxed focus:outline-none focus:border-[#236B58] ${inputBg}`}
              />

              {aiError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-800">
                  {aiError}
                </div>
              )}

              <button
                type="button"
                onClick={handleExtractPrescription}
                disabled={isExtractingAI}
                className="w-full py-3 rounded-2xl bg-[#236B58] hover:bg-[#1B5445] disabled:opacity-60 text-white font-extrabold text-sm shadow-xs transition"
              >
                {isExtractingAI
                  ? "جاري تنظيم الوصفة بالذكاء الاصطناعي..."
                  : "✨ استخراج الوصفة الطبية وموعد المتابعة"}
              </button>

              {/* الفحوصات المختبرية والشعاعية السريعة حسب التخصص */}
              <div className="pt-2 border-t border-black/10 space-y-2">
                <div className="text-xs font-bold opacity-80">
                  فحوصات {currentSpecialty.nameAr} السريعة:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {currentSpecialty.quickLabs.map((lab) => {
                    const active = selectedLabs.includes(lab);
                    return (
                      <button
                        key={lab}
                        type="button"
                        onClick={() => toggleQuickLab(lab)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                          active
                            ? "bg-[#236B58] text-white border-[#236B58]"
                            : `${inputBg} hover:border-[#236B58]`
                        }`}
                      >
                        {active ? `✓ ${lab}` : `+ ${lab}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* عمود الوصفة الطبية المنظمة */}
            <div className={`lg:col-span-7 rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-3">
                <div>
                  <h3 className="font-extrabold text-base">
                    📄 الوصفة الطبية المنظمة (Structured Rx)
                  </h3>
                  {aiProviderUsed && (
                    <span className="text-[11px] text-[#236B58] font-bold">
                      تم التنظيم عبر محرك: {aiProviderUsed.toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handlePrintPrescription}
                    className="px-3.5 py-1.5 rounded-xl border border-[#236B58] text-[#236B58] text-xs font-bold hover:bg-[#236B58]/10"
                  >
                    🖨️ طباعة الوصفة
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFinalizeVisitAndScheduleRecovery()}
                    className="px-3.5 py-1.5 rounded-xl bg-[#236B58] text-white text-xs font-bold hover:bg-[#1B5445]"
                  >
                    ✓ حفظ في السجل وجدولة المتابعة
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-9">
                  <label className="block text-xs font-bold mb-1">
                    التشخيص السريري (Diagnosis)
                  </label>
                  <input
                    type="text"
                    value={prescription.diagnosis}
                    onChange={(e) =>
                      setPrescription((p) => ({ ...p, diagnosis: e.target.value }))
                    }
                    placeholder="التشخيص النهائي أو المبدئي..."
                    className={`w-full rounded-xl border px-3 py-2 text-sm font-bold ${inputBg}`}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold mb-1">
                    المتابعة بعد (أيام)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={prescription.suggestedFollowUpDays}
                    onChange={(e) =>
                      setPrescription((p) => ({
                        ...p,
                        suggestedFollowUpDays: Math.max(
                          1,
                          Number(e.target.value) || 7
                        ),
                      }))
                    }
                    className={`w-full rounded-xl border px-3 py-2 text-sm font-bold ${inputBg}`}
                  />
                </div>
              </div>

              {/* قائمة الأدوية القابلة للتعديل */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">الأدوية الموصوفة:</span>
                  <button
                    type="button"
                    onClick={handleAddMedicationRow}
                    className="text-xs font-bold text-[#236B58] hover:underline"
                  >
                    + إضافة دواء يدوياً
                  </button>
                </div>

                {prescription.medications.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs opacity-65">
                    لم تُضف أدوية بعد. استخدم الإملاء الصوتي أو اضغط &quot;+ إضافة دواء
                    يدوياً&quot;.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {prescription.medications.map((med, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-black/10 bg-black/[0.02]"
                      >
                        <input
                          type="text"
                          dir="ltr"
                          value={med.name}
                          onChange={(e) =>
                            handleUpdateMedication(idx, "name", e.target.value)
                          }
                          placeholder="Drug Name & Strength"
                          className={`sm:col-span-5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${inputBg}`}
                        />
                        <input
                          type="text"
                          value={med.dosage}
                          onChange={(e) =>
                            handleUpdateMedication(idx, "dosage", e.target.value)
                          }
                          placeholder="الجرعة"
                          className={`sm:col-span-4 rounded-lg border px-2.5 py-1.5 text-xs ${inputBg}`}
                        />
                        <input
                          type="text"
                          value={med.duration}
                          onChange={(e) =>
                            handleUpdateMedication(idx, "duration", e.target.value)
                          }
                          placeholder="المدة"
                          className={`sm:col-span-2 rounded-lg border px-2.5 py-1.5 text-xs ${inputBg}`}
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveMedication(idx)}
                          className="sm:col-span-1 text-rose-600 font-bold text-xs py-1 hover:bg-rose-50 rounded"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* تعليمات المريض */}
              <div>
                <label className="block text-xs font-bold mb-1">
                  إرشادات وتعليمات المريض
                </label>
                <textarea
                  rows={2}
                  value={prescription.patientInstructions}
                  onChange={(e) =>
                    setPrescription((p) => ({
                      ...p,
                      patientInstructions: e.target.value,
                    }))
                  }
                  placeholder="تعليمات الحمية، الراحة، أو علامات الخطر التي تستدعي المراجعة..."
                  className={`w-full rounded-xl border p-2.5 text-xs ${inputBg}`}
                />
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* التبويب 2: وحدة الحاسبات السريرية المتكاملة مع سجل المريض            */}
        {/* ==================================================================== */}
        {activeTab === "calculators" && (
          <ClinicalCalculatorCard
            specialtyId={activeSpecialtyId}
            clinicName={session.clinicName}
            physicianName={session.doctorName}
            patientName={patientName}
            patientContext={patientClinicalContext}
            readOnly={isReadOnly}
            onSaveToRecord={(record) => {
              setCalcAuditRecords((prev) => [record, ...prev]);
              showToast(`تم حفظ نتيجة ${record.calculatorName.ar} في ملف المريض.`);
            }}
            onInsertToNotes={(formattedText) => {
              setTranscript((prev) =>
                prev ? `${prev.trim()}\n${formattedText}` : formattedText
              );
              setActiveTab("consultation");
              showToast("تم إدراج النتيجة في ملاحظات الاستشارة.");
            }}
          />
        )}

        {/* ==================================================================== */}
        {/* التبويب 3: محرك المتابعة العلاجية وتقييم خرائط جوجل (API + Webhook)  */}
        {/* ==================================================================== */}
        {activeTab === "recovery" && (
          <section className={`rounded-2xl border p-5 space-y-5 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-extrabold text-base sm:text-lg text-[#236B58]">
                    🌿 محرك المتابعة العلاجية وتقييم خرائط جوجل (Closed-Loop Recovery)
                  </h2>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      whatsAppCloudReady
                        ? "bg-emerald-500/15 text-emerald-700"
                        : "bg-amber-500/15 text-amber-700"
                    }`}
                  >
                    {whatsAppCloudReady
                      ? "● WhatsApp Cloud API مفعّل"
                      : "● وضع الإرسال الهجين (API + رابط مباشر)"}
                  </span>
                </div>
                <p className="text-xs opacity-75 mt-1">
                  عند رد المريض بـ (1) يُرسل له رابط تقييم Google تلقائياً، وعند (3)
                  يظهر تنبيه أحمر عاجل للطبيب.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void syncRecoveryFromServer(false)}
                  disabled={isSyncingRecovery}
                  className="px-3 py-1.5 rounded-xl border border-[#236B58] text-[#236B58] text-xs font-extrabold hover:bg-[#236B58]/10"
                >
                  {isSyncingRecovery ? "جاري المزامنة..." : "🔄 مزامنة الردود"}
                </button>
                <input
                  type="url"
                  dir="ltr"
                  value={googleMapsUrl}
                  onChange={(e) => {
                    setGoogleMapsUrl(e.target.value);
                    safeSaveData(LOCAL_DATA_KEYS.GOOGLE_MAPS_URL, e.target.value);
                  }}
                  aria-label="رابط خرائط جوجل للعيادة"
                  className={`rounded-xl border px-3 py-1.5 text-xs w-52 sm:w-64 ${inputBg}`}
                />
              </div>
            </div>

            <div className="space-y-3">
              {recoveryList.map((rec) => {
                const isUrgent = rec.recoveryStatus === "same";
                const isImproved = rec.recoveryStatus === "improved";
                const isSending = sendingRecoveryId === rec.visitId;
                return (
                  <div
                    key={rec.visitId}
                    className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                      isUrgent
                        ? "border-rose-400 bg-rose-500/10"
                        : isImproved
                        ? "border-emerald-400 bg-emerald-500/10"
                        : "border-black/10"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-sm">
                          {rec.patientName}
                        </span>
                        <span className="text-xs font-mono opacity-75" dir="ltr">
                          {rec.patientPhone}
                        </span>
                        {isUrgent && (
                          <span className="text-[11px] bg-rose-600 text-white px-2.5 py-0.5 rounded-full font-bold">
                            🚨 تنبيه طبي عاجل — لم يتحسن
                          </span>
                        )}
                      </div>
                      <p className="text-xs opacity-80">
                        التشخيص: <strong>{rec.diagnosis}</strong> • موعد الاطمئنان:{" "}
                        {rec.followUpDate}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* 1. الإرسال الآلي عبر WhatsApp API (مع الرجوع التلقائي لرابط واتساب) */}
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => void handleAutomatedRecoverySend(rec)}
                        className="px-3 py-1.5 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:opacity-90 disabled:opacity-60"
                      >
                        {isSending
                          ? "جاري الإرسال..."
                          : "⚡ إرسال اطمئنان (API / واتساب)"}
                      </button>

                      {/* 2. تسجيل أو عرض استجابة المريض */}
                      <select
                        value={rec.recoveryStatus}
                        onChange={(e) =>
                          handleUpdateRecoveryStatus(
                            rec.visitId,
                            e.target.value as RecoveryStatus
                          )
                        }
                        aria-label="حالة استجابة المريض"
                        className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold ${inputBg}`}
                      >
                        <option value="pending">⏳ بانتظار الرد</option>
                        <option value="improved">1️⃣ تحسن كثيراً</option>
                        <option value="slight">2️⃣ تحسن بسيط</option>
                        <option value="same">3️⃣ نفس الحالة (تنبيه عاجل)</option>
                      </select>

                      {/* 3. إرسال رابط تقييم 5 نجوم تلقائياً للمتحسن */}
                      {isImproved && (
                        <a
                          href={buildWhatsAppLink(
                            rec.patientPhone,
                            buildGoogleReviewRewardMessage({
                              clinicName: session.clinicName,
                              patientName: rec.patientName,
                              googleMapsUrl,
                            })
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markGoogleReviewSent(rec.visitId)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-extrabold hover:bg-amber-600"
                        >
                          {rec.googleReviewSent
                            ? "⭐ أُرسل رابط التقييم"
                            : "⭐ إرسال رابط تقييم Google"}
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ==================================================================== */}
        {/* التبويب 4: الاستقبال والطابور ومنع التسرب المالي                     */}
        {/* ==================================================================== */}
        {activeTab === "queue_finance" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <div className="text-xs opacity-70">إجمالي الكشفيات المسجلة</div>
                <div className="text-lg font-extrabold mt-1">
                  {financialSummary.totalExpected.toLocaleString("en-US")} د.ع
                </div>
              </div>
              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <div className="text-xs opacity-70">المبالغ المستلمة فعلياً</div>
                <div className="text-lg font-extrabold text-emerald-600 mt-1">
                  {financialSummary.totalCollected.toLocaleString("en-US")} د.ع
                </div>
              </div>
              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <div className="text-xs opacity-70">ذمم غير مسددة (تنبيه تسرب)</div>
                <div className="text-lg font-extrabold text-rose-600 mt-1">
                  {financialSummary.uncollected.toLocaleString("en-US")} د.ع
                </div>
              </div>
              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <div className="text-xs opacity-70">مراجعون بدون موعد (Walk-in)</div>
                <div className="text-lg font-extrabold mt-1">
                  {financialSummary.walkInsCount} مراجعين
                </div>
              </div>
            </div>

            <form
              onSubmit={handleAddQueuePatient}
              className={`rounded-2xl border p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 ${cardBg}`}
            >
              <input
                type="text"
                required
                value={newQueueName}
                onChange={(e) => setNewQueueName(e.target.value)}
                placeholder="اسم المراجع الجديد..."
                className={`sm:col-span-4 rounded-xl border px-3 py-2 text-sm ${inputBg}`}
              />
              <input
                type="tel"
                dir="ltr"
                value={newQueuePhone}
                onChange={(e) => setNewQueuePhone(e.target.value)}
                placeholder="0770XXXXXXX"
                className={`sm:col-span-3 rounded-xl border px-3 py-2 text-sm text-right ${inputBg}`}
              />
              <select
                value={newQueueType}
                onChange={(e) =>
                  setNewQueueType(
                    e.target.value === "walk_in" ? "walk_in" : "appointment"
                  )
                }
                className={`sm:col-span-2 rounded-xl border px-3 py-2 text-sm ${inputBg}`}
              >
                <option value="appointment">حجز مسبق</option>
                <option value="walk_in">مباشر (Walk-in)</option>
              </select>
              <input
                type="number"
                value={newQueueFee}
                onChange={(e) => setNewQueueFee(e.target.value)}
                placeholder="الكشفية (د.ع)"
                className={`sm:col-span-2 rounded-xl border px-3 py-2 text-sm ${inputBg}`}
              />
              <button
                type="submit"
                className="sm:col-span-1 rounded-xl bg-[#236B58] text-white font-extrabold text-xs py-2 hover:bg-[#1B5445]"
              >
                + إضافة
              </button>
            </form>

            <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
              <div className="divide-y divide-black/10">
                {queueList.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-[#236B58]/15 text-[#236B58] font-extrabold text-sm flex items-center justify-center">
                        {item.queueNumber}
                      </span>
                      <div>
                        <div className="font-bold text-sm">
                          {item.patientName}{" "}
                          <span className="text-[11px] opacity-65">
                            ({item.visitType === "walk_in" ? "مباشر" : "موعد"})
                          </span>
                        </div>
                        <div className="text-xs opacity-70">
                          الكشفية: {item.feeIqd.toLocaleString("en-US")} د.ع •{" "}
                          {item.status === "completed"
                            ? "مكتمل"
                            : item.status === "in_room"
                            ? "داخل غرفة الفحص"
                            : "في الانتظار"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleQueuePaid(item.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold ${
                          item.isPaid
                            ? "bg-emerald-600 text-white"
                            : "bg-amber-100 text-amber-900 border border-amber-300"
                        }`}
                      >
                        {item.isPaid ? "✓ مدفوع" : "⏳ غير مدفوع"}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSelectPatientFromQueue(item)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#236B58] text-white text-xs font-bold hover:bg-[#1B5445]"
                      >
                        إدخال للطبيب
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <LicenseGate>
      {(session) => <ClinicWorkspace session={session} />}
    </LicenseGate>
  );
}
