'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  ClinicalSignal,
  SpecialtyConfig,
  UiLanguage,
} from '@/types/logos';
import {
  evaluateClinicalSafety,
  MedicationSafetyInput,
} from '@/lib/clinicalSafetyEngine';

export type CompanionOrbMood = 'idle' | 'insight' | 'caution' | 'critical' | 'thinking';

export interface LogosCompanionOrbProps {
  mood: CompanionOrbMood;
  size?: 'sm' | 'md' | 'lg';
  reducedMotion?: boolean;
  accentHex?: string;
}

/**
 * Animated LOGOS Medical Companion Orb-Bot
 * Features harmonic breathing glow, counter-rotating orbital telemetry arcs,
 * alert sonar ripples, and expressive reactive eyes.
 */
export function LogosCompanionOrb({
  mood,
  size = 'md',
  reducedMotion = false,
  accentHex = '#0F766E',
}: LogosCompanionOrbProps) {
  const dimensions =
    size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-11 w-11' : 'h-7 w-7';

  const palette = useMemo(() => {
    switch (mood) {
      case 'critical':
        return {
          coreLight: '#FDA4AF',
          coreMain: '#B42318',
          coreDeep: '#7A271A',
          ringStroke: '#F43F5E',
          aura: 'rgba(180, 35, 24, 0.32)',
          glow: '0 0 16px rgba(180, 35, 24, 0.55)',
        };
      case 'caution':
        return {
          coreLight: '#FDE68A',
          coreMain: '#B45309',
          coreDeep: '#78350F',
          ringStroke: '#F59E0B',
          aura: 'rgba(180, 83, 9, 0.28)',
          glow: '0 0 14px rgba(180, 83, 9, 0.45)',
        };
      case 'insight':
        return {
          coreLight: '#BAE6FD',
          coreMain: '#0284C7',
          coreDeep: '#0C4A6E',
          ringStroke: '#38BDF8',
          aura: 'rgba(2, 132, 199, 0.26)',
          glow: '0 0 13px rgba(2, 132, 199, 0.42)',
        };
      case 'thinking':
        return {
          coreLight: '#99F6E4',
          coreMain: '#0D9488',
          coreDeep: '#115E59',
          ringStroke: '#2DD4BF',
          aura: 'rgba(13, 148, 136, 0.30)',
          glow: '0 0 15px rgba(13, 148, 136, 0.48)',
        };
      default:
        return {
          coreLight: '#A7F3D0',
          coreMain: accentHex,
          coreDeep: '#064E3B',
          ringStroke: '#5EEAD4',
          aura: 'rgba(15, 118, 110, 0.24)',
          glow: '0 0 12px rgba(15, 118, 110, 0.35)',
        };
    }
  }, [mood, accentHex]);

  const gradId = useMemo(
    () => `logos-orb-grad-${mood}-${size}`,
    [mood, size]
  );

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${dimensions}`}
      aria-hidden="true"
    >
      {/* Ambient Breathing Aura */}
      <span
        style={{ backgroundColor: palette.aura }}
        className={`absolute inset-0 rounded-full blur-[2px] ${
          reducedMotion
            ? ''
            : mood === 'critical'
              ? 'logos-orb-ripple-fast'
              : 'logos-orb-breathe'
        }`}
      />

      {/* Alert Expanding Sonar Ring for Caution / Critical */}
      {!reducedMotion && (mood === 'critical' || mood === 'caution') && (
        <span
          style={{ borderColor: palette.ringStroke }}
          className="logos-orb-sonar absolute inset-0 rounded-full border-2"
        />
      )}

      {/* Animated SVG Orb-Bot Core, Orbital Rings & Reactive Eyes */}
      <svg
        viewBox="0 0 48 48"
        className={`relative h-full w-full overflow-visible ${
          reducedMotion ? '' : 'logos-orb-float'
        }`}
      >
        <defs>
          <radialGradient id={gradId} cx="34%" cy="28%" r="70%">
            <stop offset="0%" stopColor={palette.coreLight} />
            <stop offset="52%" stopColor={palette.coreMain} />
            <stop offset="100%" stopColor={palette.coreDeep} />
          </radialGradient>
        </defs>

        {/* Outer Dashed Telemetry Orbit */}
        <circle
          cx="24"
          cy="24"
          r="21.5"
          fill="none"
          stroke={palette.ringStroke}
          strokeWidth="1.4"
          strokeDasharray="10 6 3 6"
          opacity="0.75"
          className={reducedMotion ? '' : 'logos-orbit-cw'}
        />

        {/* Inner Counter-Rotating Arc */}
        <circle
          cx="24"
          cy="24"
          r="18.2"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.1"
          strokeDasharray="14 22"
          opacity="0.5"
          className={reducedMotion ? '' : 'logos-orbit-ccw'}
        />

        {/* Main Luminous Sphere */}
        <circle
          cx="24"
          cy="24"
          r="14.5"
          fill={`url(#${gradId})`}
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="1.2"
          style={{ filter: `drop-shadow(${palette.glow})` }}
        />

        {/* Top Specular Glass Reflection */}
        <ellipse
          cx="19.5"
          cy="16.5"
          rx="4.5"
          ry="2.2"
          transform="rotate(-24 19.5 16.5)"
          fill="rgba(255,255,255,0.52)"
        />

        {/* Expressive Bot Visor & Reactive Eyes */}
        <g className={reducedMotion ? '' : 'logos-visor-scan'}>
          {mood === 'critical' ? (
            /* Attentive Alert Visor */
            <>
              <path
                d="M16.5 22.5 L20.5 24.2 M16.5 25.5 L20.5 23.8"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M31.5 22.5 L27.5 24.2 M31.5 25.5 L27.5 23.8"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          ) : mood === 'caution' ? (
            /* Focused Warning Eyes */
            <>
              <rect x="17" y="22.5" width="4.4" height="3.2" rx="1.6" fill="#FFFFFF" />
              <rect x="26.6" y="22.5" width="4.4" height="3.2" rx="1.6" fill="#FFFFFF" />
            </>
          ) : mood === 'thinking' ? (
            /* Thinking / Processing Pulse Dots */
            <>
              <circle cx="18" cy="24" r="1.7" fill="#FFFFFF" className="logos-dot-1" />
              <circle cx="24" cy="24" r="1.7" fill="#FFFFFF" className="logos-dot-2" />
              <circle cx="30" cy="24" r="1.7" fill="#FFFFFF" className="logos-dot-3" />
            </>
          ) : (
            /* Calm Friendly Blinking Eyes (Idle / Insight) */
            <g className={reducedMotion ? '' : 'logos-eye-blink'}>
              <rect x="17.4" y="21.6" width="3.6" height="4.8" rx="1.8" fill="#FFFFFF" />
              <rect x="27" y="21.6" width="3.6" height="4.8" rx="1.8" fill="#FFFFFF" />
            </g>
          )}
        </g>
      </svg>
    </span>
  );
}

export interface MedicalAiChatbotProps {
  specialty: SpecialtyConfig;
  patientName?: string;
  patientAge?: string;
  patientWeightKg?: number;
  patientGender?: 'male' | 'female';
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  patientEgfr?: number;
  hasHepaticImpairment?: boolean;
  allergies?: string;
  chronicDiseases?: string[];
  chronicHomeMedications?: string[];
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  examNotes?: string;
  currentDiagnosis?: string;
  currentMedications?: MedicationSafetyInput[];
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    rr?: string;
    rbs?: string;
    weight?: string;
    height?: string;
  };
  selectedOrdersCount?: number;
  accentHex?: string;
  language?: UiLanguage;
  reducedMotion?: boolean;
  onQuickAddOrder?: (
    orderName: string,
    category: 'lab' | 'radiology' | 'histopathology'
  ) => void;
  onSuggestAlternativeMed?: (alternativeText: string) => void;
  onSignalsChange?: (signals: ClinicalSignal[]) => void;
}

interface ChatMessage {
  id: string;
  sender: 'doctor' | 'copilot';
  text: string;
  timestamp: string;
}

export default function MedicalAiChatbot({
  specialty,
  patientName,
  patientAge,
  patientWeightKg,
  patientGender,
  isPregnant,
  isBreastfeeding,
  patientEgfr,
  hasHepaticImpairment,
  allergies,
  chronicDiseases,
  chronicHomeMedications,
  chiefComplaint,
  historyOfPresentIllness,
  examNotes,
  currentDiagnosis,
  currentMedications = [],
  vitalSigns,
  accentHex = '#0F766E',
  language = 'ar',
  reducedMotion = false,
  onQuickAddOrder,
  onSuggestAlternativeMed,
  onSignalsChange,
}: MedicalAiChatbotProps) {
  const isAr = language !== 'en';
  const [isOpen, setIsOpen] = useState(false);
  const [activePanelTab, setActivePanelTab] = useState<'safety' | 'consult_chat'>('safety');
  const [acknowledgedIds, setAcknowledgedIds] = useState<Record<string, string>>({});
  const [addedOrderFeedback, setAddedOrderFeedback] = useState<Record<string, boolean>>({});
  const [isBotThinking, setIsBotThinking] = useState(false);

  // Quick Clinical Q&A State
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      sender: 'copilot',
      text: isAr
        ? 'مرحباً دكتور. المساعد الذكي LOGOS نشط الآن لمراقبة الجرعات، التحسس الدوائي، وظائف الكلى، والعلامات الحيوية لحظياً.'
        : 'Welcome Doctor. LOGOS Clinical Copilot is actively monitoring dosing, allergies, renal/hepatic modifiers, and vitals in real time.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const parsedAge = useMemo(() => {
    const n = parseFloat(patientAge || '');
    return Number.isNaN(n) ? undefined : n;
  }, [patientAge]);

  // Run Deterministic Safety Engine on Every Clinical Context Change
  const computedSignals = useMemo(() => {
    const raw = evaluateClinicalSafety({
      specialty,
      patientName,
      patientAgeYears: parsedAge,
      patientWeightKg,
      patientGender,
      isPregnant,
      isBreastfeeding,
      patientEgfr,
      hasHepaticImpairment,
      allergiesText: allergies,
      chronicDiseases,
      chronicHomeMedications,
      chiefComplaint,
      historyOfPresentIllness,
      examNotes,
      currentDiagnosis,
      currentMedications,
      vitalSigns,
    });

    return raw.map((sig) => ({
      ...sig,
      acknowledgedAt: acknowledgedIds[sig.id],
    }));
  }, [
    specialty,
    patientName,
    parsedAge,
    patientWeightKg,
    patientGender,
    isPregnant,
    isBreastfeeding,
    patientEgfr,
    hasHepaticImpairment,
    allergies,
    chronicDiseases,
    chronicHomeMedications,
    chiefComplaint,
    historyOfPresentIllness,
    examNotes,
    currentDiagnosis,
    currentMedications,
    vitalSigns,
    acknowledgedIds,
  ]);

  const prevSignalsSignatureRef = useRef<string>('');
  useEffect(() => {
    const signature = JSON.stringify(
      computedSignals.map((s) => ({ id: s.id, ack: s.acknowledgedAt }))
    );
    if (signature !== prevSignalsSignatureRef.current) {
      prevSignalsSignatureRef.current = signature;
      onSignalsChange?.(computedSignals);
    }
  }, [computedSignals, onSignalsChange]);

  // Auto-open panel if a new unacknowledged critical alert appears
  const prevCriticalCountRef = useRef(0);
  useEffect(() => {
    const unackCritical = computedSignals.filter(
      (s) => s.severity === 'critical' && !s.acknowledgedAt
    ).length;
    if (unackCritical > prevCriticalCountRef.current) {
      setIsOpen(true);
      setActivePanelTab('safety');
    }
    prevCriticalCountRef.current = unackCritical;
  }, [computedSignals]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [messages, isBotThinking, reducedMotion]);

  const criticalCount = computedSignals.filter(
    (s) => s.severity === 'critical' && !s.acknowledgedAt
  ).length;
  const warningCount = computedSignals.filter(
    (s) => s.severity === 'high' || s.severity === 'caution'
  ).length;

  const orbMood: CompanionOrbMood = isBotThinking
    ? 'thinking'
    : criticalCount > 0
      ? 'critical'
      : warningCount > 0
        ? 'caution'
        : computedSignals.length > 0
          ? 'insight'
          : 'idle';

  const handleAcknowledgeSignal = (id: string) => {
    setAcknowledgedIds((prev) => ({
      ...prev,
      [id]: new Date().toISOString(),
    }));
  };

  const handleTriggerQuickOrder = (
    orderName: string,
    category: 'lab' | 'radiology' | 'histopathology'
  ) => {
    onQuickAddOrder?.(orderName, category);
    setAddedOrderFeedback((prev) => ({ ...prev, [orderName]: true }));
    setTimeout(() => {
      setAddedOrderFeedback((prev) => ({ ...prev, [orderName]: false }));
    }, 2000);
  };

  const generateClinicalReply = (questionText: string): string => {
    const qLower = questionText.toLowerCase();

    if (
      qLower.includes('augmentin') ||
      qLower.includes('amoxicillin') ||
      qLower.includes('جرعة') ||
      qLower.includes('dose')
    ) {
      const wt = patientWeightKg || 20;
      const pedsDose = Math.min(875, Math.round(wt * 22.5));
      return isAr
        ? `الجرعة القياسية لـ Amoxicillin/Clavulanate: للبالغين 875/125 mg كل 12 ساعة (أو 625 mg كل 8 ساعات). للأطفال بوزن (${wt} كغم): ${pedsDose} mg مرتين يومياً (45 mg/kg/day مقسمة كل 12 ساعة).`
        : `Standard Amoxicillin/Clavulanate dosing: Adults 875/125 mg BID (or 625 mg TID). For ${wt} kg child: ${pedsDose} mg BID (45 mg/kg/day divided q12h).`;
    }

    if (
      qLower.includes('egfr') ||
      qLower.includes('كلى') ||
      qLower.includes('renal')
    ) {
      return isAr
        ? `حالة وظائف الكلى المسجلة حالياً: ${
            patientEgfr ? `eGFR = ${patientEgfr} mL/min` : 'غير مدخلة بعد'
          }. يُنصح بتجنب NSAIDs إذا كان eGFR < 60 وإيقاف Metformin إذا كان eGFR < 30.`
        : `Current recorded renal status: ${
            patientEgfr ? `eGFR = ${patientEgfr} mL/min` : 'Not entered yet'
          }. Avoid NSAIDs if eGFR < 60 and contraindicate Metformin if eGFR < 30.`;
    }

    if (
      qLower.includes('interaction') ||
      qLower.includes('تداخل') ||
      qLower.includes('حساسية') ||
      qLower.includes('allergy')
    ) {
      return isAr
        ? `تم فحص (${currentMedications.length}) دواءً في الوصفة الحالية مقابل التحسس المسجل (${
            allergies || 'لا يوجد'
          }). عدد التنبيهات النشطة حالياً: ${computedSignals.length}.`
        : `Verified ${currentMedications.length} active medication(s) against recorded allergies (${
            allergies || 'None'
          }). Active safety signals: ${computedSignals.length}.`;
    }

    return isAr
      ? `بناءً على معطيات الحالة (${currentDiagnosis || chiefComplaint || specialty.nameAr}): يوجد حالياً (${computedSignals.length}) إشارة سريرية نشطة. تأكد من مطابقة الجرعات لوزن المريض (${
          patientWeightKg ? `${patientWeightKg} كغم` : 'غير محدد'
        }) والتحسس الدوائي.`
      : `Based on current case context (${
          currentDiagnosis || chiefComplaint || specialty.nameEn
        }): there are ${computedSignals.length} active clinical signals. Verify dosing against weight (${
          patientWeightKg ? `${patientWeightKg} kg` : 'unspecified'
        }) and recorded allergies.`;
  };

  const submitQuestion = (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || isBotThinking) return;

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessage = {
      id: `doc-${Date.now()}`,
      sender: 'doctor',
      text: q,
      timestamp: nowTime,
    };

    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setIsBotThinking(true);

    setTimeout(() => {
      const botMsg: ChatMessage = {
        id: `bot-${Date.now() + 1}`,
        sender: 'copilot',
        text: generateClinicalReply(q),
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setMessages((prev) => [...prev, botMsg]);
      setIsBotThinking(false);
    }, reducedMotion ? 80 : 420);
  };

  const handleSendClinicalQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuestion(chatInput);
  };

  const quickPrompts = isAr
    ? [
        'فحص الجرعة حسب الوزن',
        'تعديل الجرعة الكلوية eGFR',
        'ملخص التداخلات والتحسس',
      ]
    : [
        'Weight-based dose check',
        'Renal eGFR adjustment',
        'Interactions & allergy summary',
      ];

  return (
    <>
      {/* Scoped GPU-Accelerated Animations for LOGOS Companion Orb & Drawer */}
      <style>{`
        @keyframes logosOrbBreathe {
          0%, 100% { transform: scale(0.95); opacity: 0.65; }
          50% { transform: scale(1.16); opacity: 1; }
        }
        @keyframes logosOrbFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2px); }
        }
        @keyframes logosOrbitCw {
          from { transform: rotate(0deg); transform-origin: 24px 24px; }
          to { transform: rotate(360deg); transform-origin: 24px 24px; }
        }
        @keyframes logosOrbitCcw {
          from { transform: rotate(360deg); transform-origin: 24px 24px; }
          to { transform: rotate(0deg); transform-origin: 24px 24px; }
        }
        @keyframes logosOrbSonar {
          0% { transform: scale(0.92); opacity: 0.85; }
          100% { transform: scale(1.65); opacity: 0; }
        }
        @keyframes logosEyeBlink {
          0%, 46%, 50%, 96%, 100% { transform: scaleY(1); transform-origin: 24px 24px; }
          48%, 98% { transform: scaleY(0.12); transform-origin: 24px 24px; }
        }
        @keyframes logosDotBounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.45; }
          40% { transform: translateY(-2.4px); opacity: 1; }
        }
        @keyframes logosPanelSpring {
          0% { opacity: 0; transform: translateY(14px) scale(0.96); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .logos-orb-breathe { animation: logosOrbBreathe 3.2s ease-in-out infinite; }
        .logos-orb-ripple-fast { animation: logosOrbBreathe 1.2s ease-in-out infinite; }
        .logos-orb-float { animation: logosOrbFloat 3.6s ease-in-out infinite; }
        .logos-orbit-cw { animation: logosOrbitCw 9s linear infinite; }
        .logos-orbit-ccw { animation: logosOrbitCcw 6.5s linear infinite; }
        .logos-orb-sonar { animation: logosOrbSonar 1.75s cubic-bezier(0.16, 1, 0.3, 1) infinite; }
        .logos-eye-blink { animation: logosEyeBlink 5.4s ease-in-out infinite; }
        .logos-dot-1 { animation: logosDotBounce 1.1s infinite ease-in-out; }
        .logos-dot-2 { animation: logosDotBounce 1.1s 0.18s infinite ease-in-out; }
        .logos-dot-3 { animation: logosDotBounce 1.1s 0.36s infinite ease-in-out; }
        .logos-panel-enter { animation: logosPanelSpring 0.24s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}</style>

      <div className="fixed bottom-4 left-4 z-40 flex flex-col items-start">
        {/* Expanded Copilot Panel */}
        {isOpen && (
          <div
            className={`mb-3 flex w-[372px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#FFFFFF] shadow-xl dark:border-slate-700 dark:bg-[#111827] ${
              reducedMotion ? '' : 'logos-panel-enter'
            }`}
          >
            {/* Panel Header with Animated Orb-Bot */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-[#F7F9F8] px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <LogosCompanionOrb
                  mood={orbMood}
                  size="lg"
                  reducedMotion={reducedMotion}
                  accentHex={accentHex}
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                      {isAr ? 'مساعد السلامة السريري LOGOS' : 'LOGOS Clinical Safety Copilot'}
                    </h3>
                    <span className="rounded-full bg-[#E6F4F1] px-1.5 py-0.5 text-[9px] font-extrabold text-[#0F766E] dark:bg-teal-950 dark:text-teal-300">
                      LIVE
                    </span>
                  </div>
                  <p className="text-[10px] text-[#667085] dark:text-slate-400">
                    {isAr
                      ? 'مراقبة فورية للجرعات، التحسس، والتداخلات الدوائية'
                      : 'Real-Time Dosing, Allergy & Interaction Guard'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-[#667085] transition hover:bg-slate-200/70 hover:text-[#1F2933] dark:hover:bg-slate-800"
                title={isAr ? 'تصغير' : 'Minimize'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Sub-Tabs: Live Safety Signals vs Quick Clinical Q&A */}
            <div className="grid grid-cols-2 border-b border-slate-100 bg-white p-1 text-[11px] dark:border-slate-800 dark:bg-[#111827]">
              <button
                type="button"
                onClick={() => setActivePanelTab('safety')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-extrabold transition ${
                  activePanelTab === 'safety'
                    ? 'bg-[#E6F4F1] text-[#0F766E] dark:bg-teal-950 dark:text-teal-300'
                    : 'text-[#667085] hover:text-[#1F2933]'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>
                  {isAr
                    ? `تنبيهات الأمان (${computedSignals.length})`
                    : `Safety Signals (${computedSignals.length})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActivePanelTab('consult_chat')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-extrabold transition ${
                  activePanelTab === 'consult_chat'
                    ? 'bg-[#E6F4F1] text-[#0F766E] dark:bg-teal-950 dark:text-teal-300'
                    : 'text-[#667085] hover:text-[#1F2933]'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{isAr ? 'استشارة دوائية سريعة' : 'Clinical Q&A'}</span>
              </button>
            </div>

            {/* TAB 1: DETERMINISTIC SAFETY SIGNALS FEED */}
            {activePanelTab === 'safety' && (
              <div className="max-h-[360px] space-y-2.5 overflow-y-auto p-3.5">
                {computedSignals.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#A7C4BC] bg-[#F7F9F8] px-4 py-8 text-center dark:border-slate-700 dark:bg-slate-800/40">
                    <ShieldCheck className="mb-2 h-7 w-7 text-[#067647]" />
                    <p className="text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                      {isAr
                        ? 'لا توجد تعارضات دوائية أو إنذارات خطورة حالياً'
                        : 'No Medication Conflicts or Critical Red Flags Detected'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#667085] dark:text-slate-400">
                      {isAr
                        ? 'سيتم فحص أي دواء أو علامة حيوية أو تشخيص تضيفه تلقائياً في أجزاء من الثانية.'
                        : 'Every added medication, vital sign, or diagnosis is verified instantaneously.'}
                    </p>
                  </div>
                ) : (
                  computedSignals.map((sig) => {
                    const isCritical = sig.severity === 'critical';
                    const isHighOrCaution =
                      sig.severity === 'high' || sig.severity === 'caution';
                    const isAck = Boolean(sig.acknowledgedAt);

                    return (
                      <div
                        key={sig.id}
                        className={`rounded-xl border p-3 text-xs transition ${
                          isCritical
                            ? 'border-[#B42318]/45 bg-rose-50/85 dark:bg-rose-950/35'
                            : isHighOrCaution
                              ? 'border-[#B45309]/40 bg-amber-50/80 dark:bg-amber-950/30'
                              : 'border-[#A7C4BC] bg-[#E6F4F1]/55 dark:border-teal-800 dark:bg-teal-950/30'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2">
                            {isCritical ? (
                              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]" />
                            ) : isHighOrCaution ? (
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                            ) : (
                              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                            )}
                            <h4
                              className={`font-extrabold ${
                                isCritical
                                  ? 'text-[#B42318] dark:text-rose-200'
                                  : isHighOrCaution
                                    ? 'text-[#B45309] dark:text-amber-200'
                                    : 'text-[#0F766E] dark:text-teal-200'
                              }`}
                            >
                              {isAr ? sig.titleAr : sig.titleEn}
                            </h4>
                          </div>

                          {isAck && (
                            <span className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-[#067647]">
                              {isAr ? 'مُطّلع عليه ✓' : 'Ack ✓'}
                            </span>
                          )}
                        </div>

                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#1F2933] dark:text-slate-200">
                          {isAr ? sig.detailAr : sig.detailEn}
                        </p>

                        {/* Safe Alternative One-Tap Action */}
                        {sig.safeAlternative && onSuggestAlternativeMed && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#067647]/30 bg-white/90 px-2.5 py-1.5 dark:bg-slate-900">
                            <span className="text-[11px] font-bold text-[#067647]">
                              {isAr ? 'البديل الآمن: ' : 'Safe Alt: '}
                              {sig.safeAlternative}
                            </span>
                            <button
                              type="button"
                              onClick={() => onSuggestAlternativeMed(sig.safeAlternative!)}
                              className="rounded-md bg-[#067647] px-2 py-0.5 text-[10px] font-extrabold text-white transition hover:opacity-90"
                            >
                              {isAr ? 'اعتماد البديل' : 'Use Alt'}
                            </button>
                          </div>
                        )}

                        {/* Quick Diagnostic Order Suggestions */}
                        {sig.suggestedOrders &&
                          sig.suggestedOrders.length > 0 &&
                          onQuickAddOrder && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {sig.suggestedOrders.map((ord) => {
                                const isAdded = Boolean(addedOrderFeedback[ord.name]);
                                return (
                                  <button
                                    key={ord.name}
                                    type="button"
                                    onClick={() =>
                                      handleTriggerQuickOrder(ord.name, ord.category)
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#0F766E]/30 bg-white px-2 py-1 text-[10px] font-extrabold text-[#0F766E] transition hover:bg-[#E6F4F1] dark:bg-slate-900 dark:text-teal-300"
                                  >
                                    {isAdded ? (
                                      <>
                                        <Check className="h-3 w-3 text-[#067647]" />
                                        <span>{isAr ? 'أُضيف للطلبات' : 'Added'}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="h-3 w-3" />
                                        <span>{ord.name}</span>
                                      </>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                        {/* Acknowledge Button for Critical Alerts */}
                        {isCritical && !isAck && (
                          <div className="mt-2 flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleAcknowledgeSignal(sig.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#B42318]/30 bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#B42318] transition hover:bg-rose-100 dark:bg-slate-900 dark:text-rose-300"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>{isAr ? 'تأكيد الاطلاع السريري' : 'Acknowledge Alert'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 2: QUICK CLINICAL Q&A ASSISTANT */}
            {activePanelTab === 'consult_chat' && (
              <div className="flex h-[360px] flex-col">
                <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        m.sender === 'doctor' ? 'items-start' : 'items-end'
                      }`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          m.sender === 'doctor'
                            ? 'bg-[#0F766E] text-white'
                            : 'border border-slate-200 bg-[#F7F9F8] text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {m.text}
                      </div>
                      <span className="mt-0.5 text-[9px] text-[#667085]">{m.timestamp}</span>
                    </div>
                  ))}

                  {isBotThinking && (
                    <div className="flex items-end justify-end gap-2">
                      <div className="flex items-center gap-2 rounded-2xl border border-[#A7C4BC]/60 bg-[#E6F4F1]/60 px-3 py-2 text-[11px] font-bold text-[#0F766E] dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-300">
                        <LogosCompanionOrb
                          mood="thinking"
                          size="sm"
                          reducedMotion={reducedMotion}
                          accentHex={accentHex}
                        />
                        <span>{isAr ? 'جاري التحليل السريري...' : 'Analyzing context...'}</span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Quick Clinical Prompt Pills */}
                <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-[#111827]">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => submitQuestion(prompt)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-[#F7F9F8] px-2.5 py-1 text-[10px] font-bold text-[#1F2933] transition hover:border-[#0F766E] hover:text-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-[#0F766E]" />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={handleSendClinicalQuestion}
                  className="flex items-center gap-1.5 border-t border-slate-100 bg-[#F7F9F8] p-2.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={
                      isAr
                        ? 'اسأل عن جرعة، تداخل، أو تعديل كلوي...'
                        : 'Ask about dosing, interaction, or renal adjustment...'
                    }
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: accentHex }}
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-white transition hover:opacity-95"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* Floating Synchronized Animated Orb-Bot Trigger Pill */}
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className={`group flex items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-extrabold shadow-md transition-all hover:scale-[1.02] active:scale-[0.99] ${
            criticalCount > 0
              ? 'border-[#B42318]/50 bg-rose-50 text-[#B42318] dark:bg-rose-950 dark:text-rose-200'
              : warningCount > 0
                ? 'border-[#B45309]/50 bg-amber-50 text-[#B45309] dark:bg-amber-950 dark:text-amber-200'
                : 'border-[#A7C4BC] bg-[#FFFFFF] text-[#1F2933] hover:border-[#0F766E] dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100'
          }`}
        >
          <LogosCompanionOrb
            mood={orbMood}
            size="md"
            reducedMotion={reducedMotion}
            accentHex={accentHex}
          />
          <span className="flex items-center gap-1.5">
            <Stethoscope className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>
              {criticalCount > 0
                ? isAr
                  ? `تنبيه حرج (${criticalCount})`
                  : `Critical Alert (${criticalCount})`
                : computedSignals.length > 0
                  ? isAr
                    ? `مساعد LOGOS (${computedSignals.length})`
                    : `LOGOS Copilot (${computedSignals.length})`
                  : isAr
                    ? 'مساعد LOGOS'
                    : 'LOGOS Copilot'}
            </span>
          </span>
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#667085]" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-[#667085]" />
          )}
        </button>
      </div>
    </>
  );
}
