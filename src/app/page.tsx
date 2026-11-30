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
  const [calcAuditRecords, setCalcAuditRecords] = useState<CalculationAuditRecord[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const recognitionRef = useRef<{ stop?: () => void } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    setVoiceMinutesUsed(session.quotaUsage.voiceMinutesUsed || 0);
  }, [session.quotaUsage.voiceMinutesUsed]);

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
  }, []);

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
      patientId: `${patientName}_${patientPhone}`.replace(/\s+/g, "_"),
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
  // 3. حفظ الزيارة وإدراجها في محرك المتابعة العلاجية وتقييم جوجل (الميزة القاتلة)
  // ==========================================================================
  const handleFinalizeVisitAndScheduleRecovery = () => {
    if (isReadOnly) {
      showToast("الحساب في وضع القراءة فقط.");
      return;
    }

    const followDays = Math.max(1, Number(prescription.suggestedFollowUpDays) || 7);
    const followDate = new Date(Date.now() + followDays * 86400000)
      .toISOString()
      .split("T")[0];

    const newRecord: VisitRecoveryRecord = {
      visitId: `vis_${Date.now()}`,
      patientName: patientName.trim() || "مراجع العيادة",
      patientPhone: patientPhone.trim(),
      diagnosis:
        prescription.diagnosis.trim() ||
        transcript.trim().slice(0, 80) ||
        "استشارة طبية",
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

    // تحديث حالة المريض في الطابور إلى مكتمل إذا كان موجوداً
    setQueueList((prev) => {
      const next = prev.map((q) =>
        q.patientName === patientName.trim() && q.status !== "completed"
          ? { ...q, status: "completed" as const }
          : q
      );
      safeSaveData(LOCAL_DATA_KEYS.QUEUE, next);
      return next;
    });

    showToast(
      `✓ تم حفظ الزيارة وجدولة الاطمئنان على المريض بعد ${followDays} أيام.`
    );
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

  const handleSelectPatientFromQueue = (item: QueueItem) => {
    setPatientName(item.patientName);
    if (item.patientPhone) setPatientPhone(item.patientPhone);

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
                {voiceMinutesUsed}/{quotas.voiceMinutesLimit} د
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
        {/* بطاقة بيانات المريض الحيوية المشتركة (تُعبّئ الحاسبات والوصفات تلقائياً) */}
        <section className={`rounded-2xl border p-4 shadow-xs ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-extrabold text-sm sm:text-base text-[#236B58]">
              ملف المريض النشط والعلامات الحيوية ({currentSpecialty.nameAr})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {currentSpecialty.vitals.map((v) => (
                <span
                  key={v}
                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#236B58]/10 text-[#236B58] font-semibold"
                >
                  {v}
                </span>
              ))}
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
                    onClick={handleFinalizeVisitAndScheduleRecovery}
                    className="px-3.5 py-1.5 rounded-xl bg-[#236B58] text-white text-xs font-bold hover:bg-[#1B5445]"
                  >
                    ✓ إنهاء الزيارة وجدولة المتابعة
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
        {/* التبويب 3: الميزة القاتلة (محرك المتابعة العلاجية وتقييم خرائط جوجل) */}
        {/* ==================================================================== */}
        {activeTab === "recovery" && (
          <section className={`rounded-2xl border p-5 space-y-5 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 pb-3">
              <div>
                <h2 className="font-extrabold text-base sm:text-lg text-[#236B58]">
                  🌿 محرك المتابعة العلاجية وتقييم خرائط جوجل (Closed-Loop Recovery)
                </h2>
                <p className="text-xs opacity-75">
                  اطمئن على مرضاك بضغطة زر: المتحسن يُرسل له رابط تقييم 5 نجوم، وغير
                  المتحسن يظهر كتنبيه أحمر عاجل.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-bold">رابط خرائط جوجل:</label>
                <input
                  type="url"
                  dir="ltr"
                  value={googleMapsUrl}
                  onChange={(e) => {
                    setGoogleMapsUrl(e.target.value);
                    safeSaveData(LOCAL_DATA_KEYS.GOOGLE_MAPS_URL, e.target.value);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs w-56 sm:w-72 ${inputBg}`}
                />
              </div>
            </div>

            <div className="space-y-3">
              {recoveryList.map((rec) => {
                const isUrgent = rec.recoveryStatus === "same";
                const isImproved = rec.recoveryStatus === "improved";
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
                      {/* 1. إرسال رسالة الاطمئنان عبر واتساب */}
                      <a
                        href={buildWhatsAppLink(
                          rec.patientPhone,
                          buildRecoveryFollowUpMessage({
                            clinicName: session.clinicName,
                            patientName: rec.patientName,
                            diagnosis: rec.diagnosis,
                          })
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:opacity-90"
                      >
                        📲 رسالة اطمئنان واتساب
                      </a>

                      {/* 2. تسجيل استجابة المريض */}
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
            {/* مؤشرات منع التسرب المالي */}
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

            {/* إضافة مراجع جديد للطابور */}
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

            {/* جدول الطابور */}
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
                        onClick={() => handleSelectPatientFromQueue(item)}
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
