'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveClinicalSection,
  CopilotStructuredResponse,
  DifferentialDiagnosisItem,
  TreatmentAlternativeItem,
} from '@/app/api/ai-copilot/route';
import {
  LogosRobotMascot3D,
  RobotAnimationState,
} from '@/components/ai/LogosRobotMascot3D';
import {
  CandidatePrescriptionItem,
  ClinicalInputSnapshot,
  SafetyGateStatus,
  evaluatePrescriptionSafetyGate,
} from '@/lib/clinical-safety-gate';
import { SpecialtyId, UiLanguage } from '@/types/logos';
import { useVoiceInput } from '@/components/voice/DictationButton';
import { CopilotStateCard } from '@/components/ai/CopilotStateCard';
import { deriveCopilotState, type CopilotSignals, type CopilotStatus } from '@/lib/clinical/copilot-state';

export interface CopilotMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  section?: ActiveClinicalSection;
  structured?: CopilotStructuredResponse;
}

export interface CopilotThread {
  id: string;
  patientId: string;
  patientLabel: string;
  title: string;
  updatedAt: string;
  messages: CopilotMessageItem[];
}

export interface DynamicClinicalCopilotProps {
  specialtyId?: SpecialtyId;
  language?: UiLanguage;
  activeSection?: ActiveClinicalSection;
  activeField?: string;
  patientLabel?: string;
  clinicalSnapshot?: ClinicalInputSnapshot;
  currentPrescriptions?: CandidatePrescriptionItem[];
  /** Explicit physician-approved staging callbacks — Copilot never mutates records silently */
  onStageDiagnosis?: (diagnosis: string) => void;
  onStageInvestigation?: (testName: string) => void;
  onStagePrescription?: (alt: TreatmentAlternativeItem) => void;
  /** Embedded inside right sidebar (matches reference UI) vs floating collapsible island */
  embedded?: boolean;
  darkMode?: boolean;
  className?: string;
  /** Rule-engine signals for the current patient and draft (the 11-point review, visit changes). */
  ruleSignals?: Omit<CopilotSignals, 'aiSuggestions'>;
  /** Which side of the doctor room the copilot is docked on, and the controls to change it. */
  dockSide?: 'start' | 'end';
  onToggleDock?: () => void;
  onMinimize?: () => void;
  /** Reports the current six-state status (rules and AI together) to the page around it. */
  onStatusChange?: (status: CopilotStatus) => void;
}

const THREADS_STORAGE_KEY = 'logos_copilot_threads_v5';

const SECTION_LABELS: Record<
  ActiveClinicalSection,
  { ar: string; en: string; quickPromptsAr: string[]; quickPromptsEn: string[] }
> = {
  hx: {
    ar: 'التاريخ المرضي (HX)',
    en: 'Patient History (HX)',
    quickPromptsAr: [
      'ما الأسئلة المفتاحية الناقصة في القصة المرضية؟',
      'لخّص عوامل الخطورة وعلامات الإنذار (Red Flags)',
    ],
    quickPromptsEn: [
      'What key history questions are missing?',
      'Summarize risk factors & red flags',
    ],
  },
  examination: {
    ar: 'الفحص السريري',
    en: 'Clinical Examination',
    quickPromptsAr: [
      'ما علامات الفحص السريري المركّز المقترحة؟',
      'ربط الموجودات السريرية مع العلامات الحيوية',
    ],
    quickPromptsEn: [
      'Suggest focused physical exam maneuvers',
      'Correlate exam findings with vitals',
    ],
  },
  investigations: {
    ar: 'الفحوصات والتحاليل',
    en: 'Investigations',
    quickPromptsAr: [
      'اقترح الفحوصات المختبرية والشعاعية المبنية على الدليل',
      'فسّر الفحوصات المتوفرة وحدد الناقص',
    ],
    quickPromptsEn: [
      'Suggest evidence-based lab & imaging workup',
      'Interpret available tests & gaps',
    ],
  },
  diagnosis: {
    ar: 'التشخيص التفريقي',
    en: 'Diagnosis',
    quickPromptsAr: [
      'أنشئ تشخيصاً تفريقياً مرتباً مع علامات الخطر',
      'ابحث في الأدلة الإرشادية (PubMed) حول الحالة',
    ],
    quickPromptsEn: [
      'Generate ranked differential diagnosis with red flags',
      'Retrieve PubMed guidelines for this presentation',
    ],
  },
  prescription: {
    ar: 'الوصفة والعلاج',
    en: 'Prescription & Treatment',
    quickPromptsAr: [
      'افحص أمان الوصفة والتداخلات الدوائية (Safety Gate)',
      'اقترح 3 بدائل علاجية آمنة ومتوفرة في العراق',
    ],
    quickPromptsEn: [
      'Run deterministic Safety Gate & DDI check',
      'Suggest up to 3 safe treatment alternatives',
    ],
  },
  referral: {
    ar: 'الإحالة الطبية',
    en: 'Referral',
    quickPromptsAr: [
      'صُغ ملخص إحالة تخصصي احترافي',
      'ما معايير الإحالة العاجلة لهذه الحالة؟',
    ],
    quickPromptsEn: [
      'Draft structured specialist referral summary',
      'Check urgent referral criteria',
    ],
  },
  general: {
    ar: 'المساعد السريري الذكي',
    en: 'Clinical Copilot',
    quickPromptsAr: [
      'تقييم سريري شامل وتشخيص تفريقي',
      'فحص أمان الأدوية والجرعات',
    ],
    quickPromptsEn: [
      'Comprehensive clinical assessment & DDx',
      'Check medication safety & dosing',
    ],
  },
};

const ROBOT_STATUS_META: Record<
  RobotAnimationState,
  { ar: string; en: string; badgeCls: string }
> = {
  idle: {
    ar: 'جاهز للمساعدة',
    en: 'Ready',
    badgeCls: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  },
  walking: {
    ar: 'نشط وجاهز',
    en: 'Active',
    badgeCls: 'bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-[var(--clinic-accent)] border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)]',
  },
  attention: {
    ar: 'منتبه للإدخال',
    en: 'Attentive',
    badgeCls: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  },
  listening: {
    ar: 'يستمع للصوت...',
    en: 'Listening...',
    badgeCls: 'bg-[var(--alert-info-soft)] text-[var(--alert-info)] border-[color-mix(in_srgb,var(--alert-info)_35%,transparent)]',
  },
  thinking: {
    ar: 'يفكّر سريرياً...',
    en: 'Thinking...',
    badgeCls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/35',
  },
  searching: {
    ar: 'يبحث في PubMed...',
    en: 'Searching Literature...',
    badgeCls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35',
  },
  analyzing: {
    ar: 'يفحص بوابة الأمان...',
    en: 'Analyzing Safety...',
    badgeCls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/35',
  },
  speaking: {
    ar: 'يعرض التوصيات',
    en: 'Responding',
    badgeCls: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  },
  success: {
    ar: 'اكتمل التحقق بأمان',
    en: 'Validated',
    badgeCls: 'bg-[var(--alert-success-soft)] text-[var(--alert-success)] border-[color-mix(in_srgb,var(--alert-success)_35%,transparent)]',
  },
  caution: {
    ar: 'تنبيه / بيانات ناقصة',
    en: 'Caution / Incomplete',
    badgeCls: 'bg-[var(--alert-warning-soft)] text-[var(--alert-warning)] border-[color-mix(in_srgb,var(--alert-warning)_40%,transparent)]',
  },
  critical: {
    ar: 'تحذير حرج — BLOCK',
    en: 'Critical Safety BLOCK',
    badgeCls: 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)] border-[color-mix(in_srgb,var(--alert-critical)_50%,transparent)]',
  },
  error: {
    ar: 'تعذر الاتصال',
    en: 'Connection Error',
    badgeCls: 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)] border-[color-mix(in_srgb,var(--alert-critical)_40%,transparent)]',
  },
  sleeping: {
    ar: 'وضع السكون',
    en: 'Resting',
    badgeCls: 'bg-slate-500/15 text-[var(--clinic-secondary)] border-slate-500/30',
  },
  waking: {
    ar: 'يستيقظ...',
    en: 'Waking...',
    badgeCls: 'bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-[var(--clinic-accent)] border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)]',
  },
};

function renderSafetyBadge(status: SafetyGateStatus, isAr: boolean) {
  if (status === 'BLOCK') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--alert-critical)_50%,transparent)] bg-[var(--alert-danger-soft)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--alert-critical)]">
        <AlertOctagon className="h-3.5 w-3.5"/>
        <span>{isAr ? 'محظور — BLOCK' : 'BLOCK'}</span>
      </span>
    );
  }
  if (status === 'WARN') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--alert-warning)_45%,transparent)] bg-[var(--alert-warning-soft)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--alert-warning)]">
        <AlertTriangle className="h-3.5 w-3.5"/>
        <span>{isAr ? 'تحذير — WARN' : 'WARN'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--alert-success)_40%,transparent)] bg-[var(--alert-success-soft)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--alert-success)]">
      <ShieldCheck className="h-3.5 w-3.5"/>
      <span>{isAr ? 'آمن — PASS' : 'PASS'}</span>
    </span>
  );
}

export function DynamicClinicalCopilot({
  specialtyId = 'internal_medicine',
  language = 'ar',
  activeSection = 'general',
  activeField = '',
  patientLabel = 'Active Patient',
  clinicalSnapshot,
  currentPrescriptions = [],
  onStageDiagnosis,
  onStageInvestigation,
  onStagePrescription,
  embedded = true,
  darkMode = true,
  className = '',
  ruleSignals,
  dockSide = 'end',
  onToggleDock,
  onMinimize,
  onStatusChange,
}: DynamicClinicalCopilotProps) {
  const isAr = language === 'ar';
  const patientKey = clinicalSnapshot?.patientId || 'general-clinic-session';

  const voiceInput = useVoiceInput();
  const [isOpen, setIsOpen] = useState(embedded);
  const [expanded, setExpanded] = useState(false);
  const [animationPaused, setAnimationPaused] = useState(false);
  const [enableResearchRag, setEnableResearchRag] = useState(true);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  // Persistent Threads
  const [threads, setThreads] = useState<CopilotThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>('');

  // Input & Robot State Machine
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [robotState, setRobotState] = useState<RobotAnimationState>('idle');
  const [lookAt, setLookAt] = useState<{ x: number; y: number }>({ x: 0, y: -0.2 });

  // Voice Recognition & Audio Level Metering (Strictly user-initiated)
  const [isRecording, setIsRecording] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioRafRef = useRef<number>(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const sleepTimerRef = useRef<number | null>(null);

  // Live deterministic safety evaluation on current draft prescriptions
  const liveSafetyGate = useMemo(
    () =>
      evaluatePrescriptionSafetyGate(
        clinicalSnapshot || {},
        currentPrescriptions
      ),
    [clinicalSnapshot, currentPrescriptions]
  );

  // Load persisted threads from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(THREADS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CopilotThread[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          const match = parsed.find((th) => th.patientId === patientKey);
          setActiveThreadId(match ? match.id : parsed[0].id);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    const initialThread: CopilotThread = {
      id: `thr-${Date.now()}`,
      patientId: patientKey,
      patientLabel,
      title: isAr ? 'محادثة سريرية جديدة' : 'New Clinical Thread',
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    setThreads([initialThread]);
    setActiveThreadId(initialThread.id);
  }, [patientKey, patientLabel, isAr]);

  // Persist threads
  useEffect(() => {
    if (threads.length === 0) return;
    try {
      localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(threads.slice(0, 30)));
    } catch {
      // ignore quota
    }
  }, [threads]);

  // The six-state status: rules first, then the AI's pending suggestions from its latest answer.
  const aiSuggestionCount = useMemo(() => {
    const th = threads.find((t) => t.id === activeThreadId) || threads[0];
    const last = th?.messages.filter((m) => m.role === 'assistant' && m.structured).at(-1)?.structured;
    if (!last) return 0;
    return last.differentialDiagnosis.length + last.suggestedInvestigations.length + last.treatmentAlternatives.length;
  }, [threads, activeThreadId]);
  const copilotStatus = useMemo(() => deriveCopilotState({ ...ruleSignals, aiSuggestions: aiSuggestionCount }), [ruleSignals, aiSuggestionCount]);
  useEffect(() => {
    onStatusChange?.(copilotStatus);
  }, [copilotStatus, onStatusChange]);

  // React robot state automatically to real clinical Safety Gate or section changes
  useEffect(() => {
    if (isSending || isRecording) return;

    if (copilotStatus.state === 'safety_alert') {
      setRobotState('critical');
      return;
    }
    if (copilotStatus.state === 'important_warning') {
      setRobotState('caution');
      return;
    }

    if (liveSafetyGate.overallStatus === 'BLOCK') {
      setRobotState('critical');
      return;
    }
    if (
      activeSection === 'prescription' &&
      liveSafetyGate.overallStatus === 'WARN'
    ) {
      setRobotState('caution');
      return;
    }
    // Nothing alarming any more: leave the alarm pose.
    setRobotState((prev) => (prev === 'critical' || prev === 'caution' ? 'idle' : prev));
    if (activeSection === 'examination' || activeSection === 'investigations') {
      setRobotState('analyzing');
      const t = window.setTimeout(() => setRobotState('idle'), 1600);
      return () => window.clearTimeout(t);
    }
    if (activeSection === 'hx' || activeSection === 'diagnosis') {
      setRobotState('attention');
      const t = window.setTimeout(() => setRobotState('idle'), 1800);
      return () => window.clearTimeout(t);
    }
  }, [liveSafetyGate.overallStatus, activeSection, isSending, isRecording, copilotStatus.state]);

  // Sleep after 75s of inactivity (never sleep during critical warning)
  const resetSleepTimer = useCallback(() => {
    if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
    sleepTimerRef.current = window.setTimeout(() => {
      setRobotState((prev) =>
        prev === 'critical' || prev === 'caution' || prev === 'thinking'
          ? prev
          : 'sleeping'
      );
    }, 75000);
  }, []);

  useEffect(() => {
    resetSleepTimer();
    return () => {
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
    };
  }, [resetSleepTimer]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  const filteredThreads = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (th) =>
        th.title.toLowerCase().includes(q) ||
        th.patientLabel.toLowerCase().includes(q) ||
        th.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [threads, historySearch]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, isSending]);

  const createNewThread = () => {
    const next: CopilotThread = {
      id: `thr-${Date.now()}`,
      patientId: patientKey,
      patientLabel,
      title: isAr ? `جلسة: ${patientLabel}` : `Consult: ${patientLabel}`,
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    setThreads((prev) => [next, ...prev]);
    setActiveThreadId(next.id);
    setShowHistoryDrawer(false);
    setRobotState('waking');
    setTimeout(() => setRobotState('idle'), 900);
  };

  const deleteThread = (id: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh: CopilotThread = {
          id: `thr-${Date.now()}`,
          patientId: patientKey,
          patientLabel,
          title: isAr ? 'محادثة سريرية جديدة' : 'New Clinical Thread',
          updatedAt: new Date().toISOString(),
          messages: [],
        };
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === id) setActiveThreadId(remaining[0].id);
      return remaining;
    });
  };

  // Stop voice recording & clean up microphone stream immediately
  const stopVoiceInput = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    if (audioRafRef.current) cancelAnimationFrame(audioRafRef.current);
    audioStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    audioStreamRef.current = null;
    setIsRecording(false);
    setAudioLevel(0);
    setRobotState((prev) => (prev === 'listening' ? 'idle' : prev));
  }, []);

  useEffect(() => stopVoiceInput, [stopVoiceInput]);

  const toggleVoiceInput = async () => {
    setVoiceError(null);
    if (isRecording) {
      stopVoiceInput();
      return;
    }
    if (!voiceInput.enabled) {
      setVoiceError(
        isAr
          ? 'الإملاء الصوتي موقوف في إعدادات الذكاء الاصطناعي للعيادة.'
          : 'Voice input is switched off in the clinic AI settings.'
      );
      return;
    }

    if (typeof window === 'undefined') return;
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceError(
        isAr
          ? 'المتصفح الحالي لا يدعم الإملاء الصوتي المباشر.'
          : 'Browser Speech Recognition is not supported here.'
      );
      return;
    }

    try {
      // Explicit user permission + live audio metering
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);
      const dataArr = new Uint8Array(analyser.frequencyBinCount);

      const sampleLevel = () => {
        analyser.getByteFrequencyData(dataArr);
        const avg = dataArr.reduce((sum, v) => sum + v, 0) / dataArr.length;
        setAudioLevel(Math.min(1, avg / 90));
        audioRafRef.current = requestAnimationFrame(sampleLevel);
      };
      sampleLevel();

      const rec = new (SpeechRec as new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      })();

      rec.lang = isAr ? 'ar-IQ' : 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (event) => {
        let full = '';
        for (let i = 0; i < event.results.length; i++) {
          full += event.results[i][0].transcript;
        }
        setInputText(full.trim());
      };
      rec.onerror = () => stopVoiceInput();
      rec.onend = () => stopVoiceInput();
      recognitionRef.current = rec;

      setIsRecording(true);
      setRobotState('listening');
      rec.start();
    } catch {
      setVoiceError(
        isAr
          ? 'لم يتم منح إذن الميكروفون.'
          : 'Microphone permission was denied.'
      );
      stopVoiceInput();
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    const query = (overridePrompt ?? inputText).trim();
    if (!query || isSending) return;

    resetSleepTimer();
    setInputText('');
    setIsSending(true);
    setRobotState(enableResearchRag ? 'searching' : 'thinking');

    const userMsg: CopilotMessageItem = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: query,
      timestamp: new Date().toISOString(),
      section: activeSection,
    };

    const currentId = activeThread?.id || `thr-${Date.now()}`;
    setThreads((prev) =>
      prev.map((th) =>
        th.id === currentId
          ? {
              ...th,
              title: th.messages.length === 0 ? query.slice(0, 42) : th.title,
              updatedAt: new Date().toISOString(),
              messages: [...th.messages, userMsg],
            }
          : th
      )
    );

    try {
      const recentHistory = (activeThread?.messages || [])
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch('/api/ai-copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: query,
          language,
          specialtyId,
          activeSection,
          activeField,
          enableResearchRag,
          clinicalSnapshot: clinicalSnapshot || {},
          currentPrescriptions,
          history: recentHistory,
        }),
      });

      const json = await res.json();
      if (!json?.ok || !json?.data) {
        throw new Error(json?.error || 'Copilot request failed');
      }

      const data = json.data as CopilotStructuredResponse;
      const assistantMsg: CopilotMessageItem = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        timestamp: new Date().toISOString(),
        section: activeSection,
        structured: data,
      };

      setThreads((prev) =>
        prev.map((th) =>
          th.id === currentId
            ? {
                ...th,
                updatedAt: new Date().toISOString(),
                messages: [...th.messages, assistantMsg],
              }
            : th
        )
      );

      // Drive robot animation strictly from real deterministic result
      if (data.safetyGate.overallStatus === 'BLOCK') {
        setRobotState('critical');
      } else if (data.safetyGate.overallStatus === 'WARN') {
        setRobotState('caution');
      } else {
        setRobotState('success');
        window.setTimeout(() => setRobotState('idle'), 3200);
      }
    } catch (err) {
      const errMsg: CopilotMessageItem = {
        id: `msg-e-${Date.now()}`,
        role: 'assistant',
        text:
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذر الاتصال بخدمة المساعد السريري.'
              : 'Unable to reach clinical copilot service.',
        timestamp: new Date().toISOString(),
      };
      setThreads((prev) =>
        prev.map((th) =>
          th.id === currentId
            ? { ...th, messages: [...th.messages, errMsg] }
            : th
        )
      );
      setRobotState('error');
    } finally {
      setIsSending(false);
    }
  };

  const sectionMeta = SECTION_LABELS[activeSection] || SECTION_LABELS.general;
  const statusMeta = ROBOT_STATUS_META[robotState] || ROBOT_STATUS_META.idle;

  // Floating collapsed launcher button when not embedded
  if (!embedded && !isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          setRobotState('waking');
          setTimeout(() => setRobotState('idle'), 900);
        }}
        className={`fixed bottom-5 z-40 flex items-center gap-2.5 rounded-full border px-4 py-2.5 text-xs font-extrabold text-white shadow-xl transition hover:scale-[1.02] ${
          isAr ? 'left-5' : 'right-5'
        } ${
          liveSafetyGate.overallStatus === 'BLOCK'
            ? 'animate-copilot-danger-pulse border-[color-mix(in_srgb,var(--alert-critical)_60%,transparent)] bg-rose-600'
            : 'border-[color-mix(in_srgb,var(--clinic-accent)_50%,transparent)] bg-teal-600'
        }`}
      >
        <Sparkles className="h-4 w-4"/>
        <span>{isAr ? 'مساعد LOGOS الذكي' : 'LOGOS AI Copilot'}</span>
        {liveSafetyGate.overallStatus === 'BLOCK' && (
          <span className="rounded-full bg-[var(--clinic-card)] px-2 py-0.5 text-[10px] text-[var(--alert-critical)]">
            BLOCK
          </span>
        )}
      </button>
    );
  }

  return (
    <section
      dir={isAr ? 'rtl' : 'ltr'}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        setLookAt({ x: nx, y: ny });
      }}
      className={`logos-copilot-island flex flex-col overflow-hidden rounded-2xl shadow-clinical-lg transition-all ${
        expanded
          ? 'fixed inset-4 z-50'
          : embedded
            ? 'h-full min-h-[520px] w-full'
            : `fixed bottom-5 z-40 h-[620px] w-[390px] max-w-[calc(100vw-2rem)] ${
                isAr ? 'left-5' : 'right-5'
              }`
      } ${className}`}
    >
      {/* 1. Chat Island Top Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-clinic-border px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 shrink-0 text-clinic-accent"/>
            <h3 className="truncate text-xs font-black text-clinic-ink">
              {isAr ? 'مساعد LOGOS الطبي الذكي' : 'LOGOS AI Medical Copilot'}
            </h3>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-clinic-secondary">
            <span className="inline-flex items-center gap-1 rounded-md bg-clinic-subtle px-1.5 py-0.5 font-bold text-clinic-accent">
              <Stethoscope className="h-2.5 w-2.5"/>
              {isAr ? sectionMeta.ar : sectionMeta.en}
            </span>
            {activeField && (
              <span className="truncate opacity-80">• {activeField}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAnimationPaused((p) => !p)}
            title={
              animationPaused
                ? isAr
                  ? 'تشغيل حركة الروبوت'
                  : 'Resume Robot Animation'
                : isAr
                  ? 'إيقاف حركة الروبوت مؤقتاً'
                  : 'Pause Robot Animation'
            }
            className="rounded-lg border border-clinic-border bg-clinic-subtle p-1.5 text-clinic-secondary hover:text-clinic-ink"
          >
            {animationPaused ? (
              <Play className="h-3.5 w-3.5"/>
            ) : (
              <Pause className="h-3.5 w-3.5"/>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowHistoryDrawer((s) => !s)}
            title={isAr ? 'سجل المحادثات والبحث' : 'Search Chat History'}
            className={`rounded-lg border p-1.5 transition ${
              showHistoryDrawer
                ? 'border-clinic-accent bg-clinic-accentSoft text-clinic-accent'
                : 'border-clinic-border bg-clinic-subtle text-clinic-secondary hover:text-clinic-ink'
            }`}
          >
            <History className="h-3.5 w-3.5"/>
          </button>

          {onToggleDock && (
            <button
              type="button"
              onClick={onToggleDock}
              title={isAr ? 'نقل المساعد إلى الجهة الأخرى' : 'Move the copilot to the other side'}
              aria-label={isAr ? 'نقل المساعد إلى الجهة الأخرى' : 'Move the copilot to the other side'}
              className="hidden rounded-lg border border-clinic-border bg-clinic-subtle p-1.5 text-clinic-secondary hover:text-clinic-ink xl:inline-flex"
            >
              {(dockSide === 'end') === isAr ? <PanelRight className="h-3.5 w-3.5" /> : <PanelLeft className="h-3.5 w-3.5" />}
            </button>
          )}
          {onMinimize && (
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onMinimize();
              }}
              title={isAr ? 'تصغير المساعد' : 'Minimise the copilot'}
              aria-label={isAr ? 'تصغير المساعد' : 'Minimise the copilot'}
              className="rounded-lg border border-clinic-border bg-clinic-subtle p-1.5 text-clinic-secondary hover:text-clinic-ink"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={isAr ? 'تكبير / تصغير' : 'Expand / Restore'}
            className="rounded-lg border border-clinic-border bg-clinic-subtle p-1.5 text-clinic-secondary hover:text-clinic-ink"
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5"/>
            ) : (
              <Maximize2 className="h-3.5 w-3.5"/>
            )}
          </button>

          {!embedded && (
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                setIsOpen(false);
              }}
              className="rounded-lg border border-clinic-border bg-clinic-subtle p-1.5 text-clinic-secondary hover:text-[var(--alert-critical)]"
            >
              <X className="h-3.5 w-3.5"/>
            </button>
          )}
        </div>
      </div>

      {/* 2. Animated 3D Robot Mascot Stage Bay (Dedicated Horizontal Space — Never Obstructs Text) */}
      <div className="border-b border-clinic-border px-3 py-2.5">
        <LogosRobotMascot3D
          state={robotState}
          audioLevel={audioLevel}
          darkMode={darkMode}
          lookAtX={lookAt.x}
          lookAtY={lookAt.y}
          paused={animationPaused || !isOpen}
          onPoke={() => {
            resetSleepTimer();
            if (robotState === 'sleeping') {
              setRobotState('waking');
              setTimeout(() => setRobotState('idle'), 900);
            }
          }}
        />

        {/* Semantic Status Pill + Live Safety Gate Indicator (Color + Text + Icon) */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${statusMeta.badgeCls}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            <span>{isAr ? statusMeta.ar : statusMeta.en}</span>
          </span>

          <div className="flex items-center gap-1.5">
            {renderSafetyBadge(liveSafetyGate.overallStatus, isAr)}
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-clinic-border bg-clinic-subtle px-2 py-0.5 text-[10px] font-bold text-clinic-secondary">
              <input
                type="checkbox"
                checked={enableResearchRag}
                onChange={(e) => setEnableResearchRag(e.target.checked)}
                className="h-3 w-3 accent-teal-600"
              />
              <span>PubMed RAG</span>
            </label>
          </div>
        </div>
      </div>

      {/* 2b. The six-state status from the rule engines first, AI second */}
      <div className="border-b border-clinic-border px-3 py-2">
        <CopilotStateCard status={copilotStatus} isAr={isAr} />
      </div>

      {/* 3. Persistent Searchable Chat History Drawer */}
      {showHistoryDrawer && (
        <div className="border-b border-clinic-border bg-clinic-subtle/70 p-3">
          <div className="mb-2 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-clinic-muted"/>
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={isAr ? 'بحث في المحادثات السابقة...' : 'Search conversations...'}
                className="logos-input w-full py-1.5 ps-8 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={createNewThread}
              className="logos-btn-primary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
            >
              <Plus className="h-3.5 w-3.5"/>
              <span>{isAr ? 'جديد' : 'New'}</span>
            </button>
          </div>

          <div className="max-h-36 space-y-1 overflow-y-auto">
            {filteredThreads.map((th) => (
              <div
                key={th.id}
                className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs ${
                  th.id === activeThread?.id
                    ? 'bg-clinic-accentSoft font-bold text-clinic-accent'
                    : 'hover:bg-clinic-card text-clinic-ink'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveThreadId(th.id);
                    setShowHistoryDrawer(false);
                  }}
                  className="min-w-0 flex-1 truncate text-start"
                >
                  <div>{th.title}</div>
                  <div className="text-[10px] text-clinic-muted">
                    {th.patientLabel} • {th.messages.length}{' '}
                    {isAr ? 'رسائل' : 'msgs'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => deleteThread(th.id)}
                  className="rounded p-1 text-clinic-muted hover:text-[var(--alert-critical)]"
                >
                  <Trash2 className="h-3.5 w-3.5"/>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Messages Feed */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {(!activeThread || activeThread.messages.length === 0) && (
          <div className="space-y-3 rounded-2xl border border-dashed border-clinic-border bg-clinic-subtle/40 p-3.5 text-xs">
            <p className="font-bold text-clinic-ink">
              {isAr
                ? 'مرحباً دكتور — أنا متصل بسياق الجلسة السريرية الحالية ومجهز ببوابة الأمان الدوائي وبحث PubMed.'
                : 'Hello Doctor — connected to your active clinical section with deterministic Safety Gate & PubMed RAG.'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(isAr ? sectionMeta.quickPromptsAr : sectionMeta.quickPromptsEn).map(
                (prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="rounded-xl border border-clinic-border bg-clinic-card px-2.5 py-1.5 text-start text-[11px] font-semibold text-clinic-ink transition hover:border-clinic-accent hover:text-clinic-accent"
                  >
                    {prompt}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {activeThread?.messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[95%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'logos-btn-primary rounded-ee-sm font-semibold'
                  : 'border border-clinic-border bg-clinic-subtle/75 text-clinic-ink rounded-es-sm'
              }`}
            >
              <div className="whitespace-pre-line">{msg.text}</div>

              {/* Structured Clinical Decision Support Output */}
              {msg.structured && (
                <StructuredClinicalCards
                  data={msg.structured}
                  isAr={isAr}
                  onStageDiagnosis={onStageDiagnosis}
                  onStageInvestigation={onStageInvestigation}
                  onStagePrescription={onStagePrescription}
                />
              )}
            </div>
          </div>
        ))}

        {isSending && (
          <div className="flex items-center gap-2 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
            <span className="h-2 w-2 animate-ping rounded-full bg-indigo-500" />
            <span>
              {enableResearchRag
                ? isAr
                  ? 'جاري استرجاع الأدلة الطبية (PubMed) وتشغيل بوابة الأمان...'
                  : 'Retrieving PubMed evidence & evaluating Safety Gate...'
                : isAr
                  ? 'جاري التحليل السريري...'
                  : 'Analyzing clinical context...'}
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 5. Composer Bar (With Opt-In Voice & Safe Input Tracking) */}
      <div className="border-t border-clinic-border bg-clinic-card/90 p-2.5">
        {voiceError && (
          <div className="mb-1.5 rounded-lg bg-[var(--alert-danger-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--alert-critical)]">
            {voiceError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            title={
              isRecording
                ? isAr
                  ? 'إيقاف التسجيل الصوتي'
                  : 'Stop Recording'
                : isAr
                  ? 'إملاء صوتي (عربي عراقي / إنجليزي)'
                  : 'Voice Input (Requires Permission)'
            }
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
              isRecording
                ? 'border-[color-mix(in_srgb,var(--alert-critical)_60%,transparent)] bg-rose-600 text-white shadow-sm'
                : 'border-clinic-border bg-clinic-subtle text-clinic-secondary hover:border-clinic-accent hover:text-clinic-accent'
            }`}
          >
            {isRecording ? (
              <MicOff className="h-4 w-4"/>
            ) : (
              <Mic className="h-4 w-4"/>
            )}
          </button>

          <input
            type="text"
            value={inputText}
            onFocus={() => {
              resetSleepTimer();
              setLookAt({ x: 0, y: -0.55 });
              if (!isSending && !isRecording && robotState === 'idle') {
                setRobotState('attention');
              }
            }}
            onBlur={() => {
              if (!isSending && !isRecording && robotState === 'attention') {
                setRobotState('idle');
              }
            }}
            onChange={(e) => {
              resetSleepTimer();
              setInputText(e.target.value);
            }}
            placeholder={
              isAr
                ? 'اسأل المساعد السريري (تشخيص تفريقي، جرعة، تداخلات، بحث PubMed)...'
                : 'Ask Clinical Copilot (DDx, dosing, DDIs, PubMed evidence)...'
            }
            className="logos-input h-9 flex-1 text-xs"
          />

          <button
            type="submit"
            disabled={isSending || !inputText.trim()}
            className="logos-btn-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl disabled:opacity-45"
          >
            <Send className="h-4 w-4"/>
          </button>
        </form>
      </div>
    </section>
  );
}

function StructuredClinicalCards({
  data,
  isAr,
  onStageDiagnosis,
  onStageInvestigation,
  onStagePrescription,
}: {
  data: CopilotStructuredResponse;
  isAr: boolean;
  onStageDiagnosis?: (diagnosis: string) => void;
  onStageInvestigation?: (testName: string) => void;
  onStagePrescription?: (alt: TreatmentAlternativeItem) => void;
}) {
  const [showCitations, setShowCitations] = useState(false);

  return (
    <div className="mt-3 space-y-2.5 border-t border-clinic-border pt-2.5">
      {/* AI balance exhausted / unreachable: the deterministic checks below still ran */}
      {data.aiUnavailable && (
        <div role="status" className="rounded-xl border border-[color-mix(in_srgb,var(--alert-critical)_35%,transparent)] bg-[var(--alert-danger-soft)] p-2.5 text-[11px] font-bold leading-relaxed text-[var(--alert-critical)]">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{isAr ? 'الذكاء الاصطناعي متوقف' : 'AI paused'}</span>
          </div>
          <p className="mt-1 font-semibold">{isAr ? data.aiUnavailable.message : data.aiUnavailable.messageEn}</p>
          {data.aiUnavailable.purchased !== null && data.aiUnavailable.purchased > 0 && (
            <p className="mt-1 font-semibold">{isAr ? `الرصيد المشترى المتبقي: ${data.aiUnavailable.purchased} وحدة` : `Purchased balance left: ${data.aiUnavailable.purchased} units`}</p>
          )}
        </div>
      )}

      {/* Missing Clinical Data Notice */}
      {data.missingInformation.length > 0 && (
        <div className="rounded-xl border border-[color-mix(in_srgb,var(--alert-warning)_35%,transparent)] bg-[var(--alert-warning-soft)] p-2.5 text-[11px]">
          <div className="flex items-center gap-1.5 font-extrabold text-[var(--alert-warning)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0"/>
            <span>
              {isAr ? 'معلومات سريرية ناقصة (لم تُفترَض):' : 'Missing Clinical Information:'}
            </span>
          </div>
          <ul className="mt-1 list-inside list-disc space-y-0.5 text-clinic-ink">
            {data.missingInformation.map((m, idx) => (
              <li key={idx}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Deterministic Safety Gate Findings */}
      {data.safetyGate.findings.length > 0 && (
        <div
          className={`rounded-xl border p-2.5 text-[11px] ${
            data.safetyGate.overallStatus === 'BLOCK'
              ? 'border-[color-mix(in_srgb,var(--alert-critical)_50%,transparent)] bg-[var(--alert-danger-soft)]'
              : 'border-[color-mix(in_srgb,var(--alert-warning)_40%,transparent)] bg-[var(--alert-warning-soft)]'
          }`}
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 font-extrabold text-clinic-ink">
              <ShieldAlert className="h-3.5 w-3.5 text-[var(--alert-critical)]"/>
              <span>{isAr ? 'بوابة الأمان الدوائي الحتمية' : 'Deterministic Safety Gate'}</span>
            </span>
            {renderSafetyBadge(data.safetyGate.overallStatus, isAr)}
          </div>
          <div className="space-y-1.5">
            {data.safetyGate.findings.map((f) => (
              <div
                key={f.id}
                className="rounded-lg border border-clinic-border bg-clinic-card/85 p-2"
              >
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span>{isAr ? f.titleAr : f.titleEn}</span>
                  {renderSafetyBadge(f.severity, isAr)}
                </div>
                <p className="mt-0.5 text-clinic-secondary">
                  {isAr ? f.detailAr : f.detailEn}
                </p>
                <p className="mt-0.5 font-semibold text-clinic-ink">
                  {isAr ? f.recommendationAr : f.recommendationEn}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ranked Differential Diagnosis */}
      {data.differentialDiagnosis.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-extrabold text-clinic-accent">
            {isAr ? 'التشخيص التفريقي المرتب:' : 'Ranked Differential Diagnosis:'}
          </div>
          {data.differentialDiagnosis.map((ddx: DifferentialDiagnosisItem, idx: number) => (
            <div
              key={idx}
              className="rounded-xl border border-clinic-border bg-clinic-card p-2.5 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-clinic-ink">
                  {idx + 1}. {ddx.diagnosis}{' '}
                  {ddx.icd10 && (
                    <span className="font-mono text-[10px] text-clinic-muted">
                      ({ddx.icd10})
                    </span>
                  )}
                </span>
                {onStageDiagnosis && (
                  <button
                    type="button"
                    onClick={() => onStageDiagnosis(ddx.diagnosis)}
                    className="rounded-lg border border-clinic-accent/40 bg-clinic-accentSoft px-2 py-0.5 text-[10px] font-bold text-clinic-accent hover:opacity-90"
                  >
                    {isAr ? 'إدراج للمراجعة' : 'Stage'}
                  </button>
                )}
              </div>
              {ddx.supportingFindings?.length > 0 && (
                <div className="mt-1 text-[var(--alert-success)]">
                  <strong>{isAr ? 'مؤيد: ' : 'For: '}</strong>
                  {ddx.supportingFindings.join(' • ')}
                </div>
              )}
              {ddx.findingsAgainst?.length > 0 && (
                <div className="mt-0.5 text-clinic-secondary">
                  <strong>{isAr ? 'ضد: ' : 'Against: '}</strong>
                  {ddx.findingsAgainst.join(' • ')}
                </div>
              )}
              {ddx.redFlags?.length > 0 && (
                <div className="mt-0.5 font-bold text-[var(--alert-critical)]">
                  <strong>{isAr ? 'علامات خطر: ' : 'Red Flags: '}</strong>
                  {ddx.redFlags.join(' • ')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Suggested Investigations */}
      {data.suggestedInvestigations.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {data.suggestedInvestigations.map((test, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onStageInvestigation?.(test)}
              className="inline-flex items-center gap-1 rounded-lg border border-clinic-border bg-clinic-card px-2 py-1 text-[10px] font-bold text-clinic-ink hover:border-clinic-accent"
            >
              <Plus className="h-3 w-3 text-clinic-accent"/>
              <span>{test}</span>
            </button>
          ))}
        </div>
      )}

      {/* Treatment Alternatives (Up to 3) — BLOCK cannot be staged */}
      {data.treatmentAlternatives.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-extrabold text-clinic-accent">
            {isAr
              ? 'البدائل العلاجية المقترحة (تتطلب موافقة الطبيب):'
              : 'Treatment Alternatives (Physician Approval Required):'}
          </div>
          {data.treatmentAlternatives.map((alt, idx) => {
            const isBlocked = alt.safetyStatus === 'BLOCK';
            return (
              <div
                key={idx}
                className={`rounded-xl border p-2.5 text-[11px] ${
                  isBlocked
                    ? 'border-[color-mix(in_srgb,var(--alert-critical)_50%,transparent)] bg-[var(--alert-danger-soft)]'
                    : 'border-clinic-border bg-clinic-card'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-clinic-ink">
                    {alt.genericName} {alt.strength}
                  </span>
                  {renderSafetyBadge(alt.safetyStatus || 'PASS', isAr)}
                </div>
                <div className="mt-1 text-clinic-secondary">
                  {alt.dose} • {alt.route} • {alt.frequency} • {alt.duration}
                </div>
                {alt.instructions && (
                  <div className="mt-0.5 text-clinic-ink">{alt.instructions}</div>
                )}
                {alt.safetyReason && (
                  <div className="mt-1 font-bold text-[var(--alert-critical)]">
                    {alt.safetyReason}
                  </div>
                )}
                {onStagePrescription && (
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      disabled={isBlocked}
                      onClick={() => onStagePrescription(alt)}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-rose-900/50 disabled:text-rose-200"
                    >
                      <CheckCircle2 className="h-3 w-3"/>
                      <span>
                        {isBlocked
                          ? isAr
                            ? 'محظور بواسطة Safety Gate'
                            : 'Blocked by Safety Gate'
                          : isAr
                            ? 'مراجعة وإضافة للوصفة'
                            : 'Review & Add to Rx'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Uncertainty Disclosure */}
      {data.uncertaintyNote && (
        <div className="rounded-lg bg-clinic-card/70 px-2.5 py-1.5 text-[10px] italic text-clinic-secondary">
          {data.uncertaintyNote}
        </div>
      )}

      {/* Grounded Medical Citations Accordion */}
      {data.citations.length > 0 && (
        <div className="rounded-xl border border-clinic-border bg-clinic-card/80">
          <button
            type="button"
            onClick={() => setShowCitations((s) => !s)}
            className="flex w-full items-center justify-between px-2.5 py-1.5 text-[11px] font-bold text-clinic-ink"
          >
            <span className="flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-clinic-accent"/>
              <span>
                {isAr
                  ? `المراجع والأدلة الطبية (${data.citations.length})`
                  : `Evidence & Citations (${data.citations.length})`}
              </span>
            </span>
            {showCitations ? (
              <ChevronUp className="h-3.5 w-3.5"/>
            ) : (
              <ChevronDown className="h-3.5 w-3.5"/>
            )}
          </button>

          {showCitations && (
            <div className="space-y-1.5 border-t border-clinic-border p-2.5 text-[10px]">
              <p className="text-clinic-muted">{data.evidenceSummaryNote}</p>
              {data.citations.map((c) => (
                <a
                  key={c.id}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg border border-clinic-border bg-clinic-subtle/60 p-2 transition hover:border-clinic-accent"
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-clinic-ink">
                    <span className="line-clamp-2">{c.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-clinic-accent"/>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-clinic-muted">
                    <span className="rounded bg-clinic-accentSoft px-1.5 py-0.5 font-bold uppercase text-clinic-accent">
                      {c.evidenceTier.replace('_', ' ')}
                    </span>
                    <span>{c.source}</span>
                    {c.pmid && <span>PMID: {c.pmid}</span>}
                    {c.doi && <span>DOI: {c.doi}</span>}
                    {c.nctId && <span>{c.nctId}</span>}
                    {c.year && <span>({c.year})</span>}
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Provider Attribution Footer */}
      <div className="text-end text-[9px] text-clinic-muted">
        {data.providerUsed}
      </div>
    </div>
  );
}

export default DynamicClinicalCopilot;
