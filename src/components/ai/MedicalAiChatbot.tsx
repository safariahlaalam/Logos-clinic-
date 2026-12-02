'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  BellOff,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  FlaskConical,
  Info,
  Mic,
  MicOff,
  Minimize2,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import {
  AiChatMessage,
  ClinicalSignal,
  ClinicalSignalDomain,
  ClinicalSignalSeverity,
  CopilotClinicalAlert,
  MedicationItem,
  OrbBotMood,
  PrescriptionItem,
  UiLanguage,
} from '@/types/logos';
import { SpecialtyBlueprint } from '@/config/specialties';
import {
  runMedicationSafetyEngine,
  MEDICATION_SAFETY_ENGINE_VERSION,
} from '@/lib/medication-safety-engine';

// ============================================================================
// 1. Reusable Expressive "LOGOS Companion Orb-Bot" Character (SVG + GPU CSS)
// ============================================================================
export interface LogosCompanionOrbProps {
  mood?: OrbBotMood;
  size?: 'sm' | 'md' | 'lg';
  isHovered?: boolean;
  reducedMotion?: boolean;
  accentHex?: string;
}

export function LogosCompanionOrb({
  mood = 'idle',
  size = 'md',
  isHovered = false,
  reducedMotion = false,
  accentHex = '#0F766E',
}: LogosCompanionOrbProps) {
  const pxSize = size === 'sm' ? 30 : size === 'lg' ? 46 : 38;

  const palette = useMemo(() => {
    switch (mood) {
      case 'critical':
        return {
          ring: '#B42318',
          glow: 'rgba(180, 35, 24, 0.34)',
          shellStart: '#7F1D1D',
          shellEnd: '#B42318',
          eye: '#FEE2E2',
          badge: '#EF4444',
        };
      case 'caution':
        return {
          ring: '#B45309',
          glow: 'rgba(180, 83, 9, 0.28)',
          shellStart: '#78350F',
          shellEnd: '#B45309',
          eye: '#FEF3C7',
          badge: '#F59E0B',
        };
      case 'insight':
        return {
          ring: '#067647',
          glow: 'rgba(6, 118, 71, 0.26)',
          shellStart: '#065F46',
          shellEnd: accentHex,
          eye: '#D1FAE5',
          badge: '#10B981',
        };
      case 'notice':
        return {
          ring: accentHex,
          glow: 'rgba(15, 118, 110, 0.24)',
          shellStart: '#115E59',
          shellEnd: accentHex,
          eye: '#CCFBF1',
          badge: '#2DD4BF',
        };
      case 'thinking':
      case 'streaming':
        return {
          ring: '#0D9488',
          glow: 'rgba(13, 148, 136, 0.30)',
          shellStart: '#0F766E',
          shellEnd: '#14B8A6',
          eye: '#E6F4F1',
          badge: '#5EEAD4',
        };
      default:
        return {
          ring: '#A7C4BC',
          glow: 'rgba(15, 118, 110, 0.20)',
          shellStart: '#0F766E',
          shellEnd: '#134E4A',
          eye: '#E6F4F1',
          badge: '#A7C4BC',
        };
    }
  }, [mood, accentHex]);

  const motionClass = useMemo(() => {
    if (reducedMotion) return '';
    if (mood === 'critical') return 'logos-orb-critical-pulse';
    if (mood === 'insight') return 'logos-orb-hop';
    if (mood === 'notice') return 'logos-orb-tilt';
    if (mood === 'thinking' || mood === 'streaming') return 'logos-orb-float-fast';
    return 'logos-orb-float';
  }, [mood, reducedMotion]);

  const showHappyEyes =
    (isHovered || mood === 'insight') && mood !== 'critical' && mood !== 'caution';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${motionClass}`}
      style={{ width: pxSize, height: pxSize }}
      aria-hidden="true"
    >
      {/* Halo / Radar / Heartbeat Ring */}
      <span
        className={`pointer-events-none absolute inset-0 rounded-full transition-all duration-300 ${
          !reducedMotion && mood === 'critical'
            ? 'logos-orb-beacon-red'
            : !reducedMotion && mood === 'caution'
              ? 'logos-orb-radar-amber'
              : !reducedMotion
                ? 'logos-orb-halo-breathe'
                : ''
        }`}
        style={{
          border: `1.5px solid ${palette.ring}`,
          boxShadow: `0 0 12px ${palette.glow}`,
        }}
      />

      {/* Cute Minimalist Bio-Orb Medical Micro-Robot SVG */}
      <svg
        width={pxSize}
        height={pxSize}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 overflow-visible"
      >
        <defs>
          <linearGradient
            id={`logos-shell-${mood}`}
            x1="8"
            y1="6"
            x2="40"
            y2="44"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={palette.shellStart} />
            <stop offset="100%" stopColor={palette.shellEnd} />
          </linearGradient>
        </defs>

        {/* Mini Medical Antenna Node */}
        <line
          x1="24"
          y1="4.5"
          x2="24"
          y2="9.5"
          stroke={palette.ring}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle
          cx="24"
          cy="4"
          r="2.4"
          fill={palette.badge}
          className={
            !reducedMotion && (mood === 'thinking' || mood === 'critical')
              ? 'logos-orb-node-blink'
              : ''
          }
        />

        {/* Rounded Capsule Head / Bio-Orb Body */}
        <rect
          x="7"
          y="9.5"
          width="34"
          height="30"
          rx="14"
          fill={`url(#logos-shell-${mood})`}
          stroke={palette.ring}
          strokeWidth="1.4"
        />

        {/* Subtle Top Glass Highlight */}
        <path
          d="M15 13.2C18.5 11.6 29.5 11.6 33 13.2"
          stroke="rgba(255,255,255,0.34)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Sleek Dark Visor */}
        <rect
          x="11.5"
          y="16.5"
          width="25"
          height="14.5"
          rx="7.25"
          fill="#0B1220"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1"
        />

        {/* Expressive Eyes Group */}
        <g
          className={
            !reducedMotion && (mood === 'thinking' || mood === 'streaming')
              ? 'logos-orb-eyes-scan'
              : !reducedMotion && mood === 'idle'
                ? 'logos-orb-eyes-blink'
                : ''
          }
          style={{ transformOrigin: '24px 23.5px' }}
        >
          {showHappyEyes ? (
            <>
              <path
                d="M16.2 24.6C17.2 22.3 19.8 22.3 20.8 24.6"
                stroke={palette.eye}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M27.2 24.6C28.2 22.3 30.8 22.3 31.8 24.6"
                stroke={palette.eye}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </>
          ) : mood === 'critical' ? (
            <>
              <rect x="16" y="21.4" width="4.4" height="4.6" rx="2.2" fill="#FCA5A5" />
              <rect x="27.6" y="21.4" width="4.4" height="4.6" rx="2.2" fill="#FCA5A5" />
              <path
                d="M15.6 20.3L20.8 21.6M32.4 20.3L27.2 21.6"
                stroke="#FCA5A5"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </>
          ) : mood === 'caution' ? (
            <>
              <rect x="16" y="22.4" width="4.8" height="3" rx="1.5" fill="#FDE68A" />
              <rect x="27.2" y="22.4" width="4.8" height="3" rx="1.5" fill="#FDE68A" />
            </>
          ) : (
            <>
              <rect x="16.4" y="21" width="3.8" height="5.4" rx="1.9" fill={palette.eye} />
              <rect x="27.8" y="21" width="3.8" height="5.4" rx="1.9" fill={palette.eye} />
            </>
          )}
        </g>

        {/* Mini ECG / Status Waveform Chin */}
        {mood === 'critical' || mood === 'thinking' || mood === 'streaming' ? (
          <path
            d="M17.5 34.5H20.8L22.2 32.3L24 36.6L25.7 33.2L27 34.5H30.5"
            stroke={mood === 'critical' ? '#FCA5A5' : '#5EEAD4'}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M20.5 34.6C22.2 35.8 25.8 35.8 27.5 34.6"
            stroke={palette.eye}
            strokeOpacity="0.7"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
  );
}

// ============================================================================
// 2. Types & Props
// ============================================================================
interface DifferentialItem {
  condition: string;
  probability: 'مرتفع' | 'متوسط' | 'يجب استبعاده';
  keySigns: string;
  redFlags?: string;
}

interface ReactiveInsightCard {
  id: string;
  fingerprint: string;
  type: 'signal-alert' | 'differential' | 'orders-advisor';
  severity: 'critical' | 'high' | 'moderate' | 'info' | 'note';
  title: string;
  summary: string;
  signal?: ClinicalSignal;
  differentials?: DifferentialItem[];
  recommendedLabs?: string[];
  recommendedRadiology?: string[];
  recommendedHistopathology?: string[];
  sources: string[];
}

export interface MedicalAiChatbotProps {
  specialty: SpecialtyBlueprint;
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
  currentMedications?: MedicationItem[];
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    rr?: string;
    spo2?: string;
    weight?: string;
    height?: string;
    rbs?: string;
  };
  selectedOrdersCount?: number;
  accentHex?: string;
  language?: UiLanguage;
  reducedMotion?: boolean;
  onAiUsed?: () => void;
  onQuickAddOrder?: (orderName: string, category: 'lab' | 'radiology' | 'histopathology') => void;
  onSuggestAlternativeMed?: (alternativeText: string) => void;
  onSignalsChange?: (signals: ClinicalSignal[]) => void;
}

type SignalFilterTab = 'all' | 'critical' | 'warnings' | 'notes';

const TOAST_DURATION_MS = {
  note: 9500,
  info: 11000,
  moderate: 14500,
};

// ============================================================================
// 3. Fast In-Browser Deterministic Check (Medication Safety Engine + Vitals)
// ============================================================================
function normalizeLocal(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

function mapCopilotAlertToSignal(
  alert: CopilotClinicalAlert,
  specialtyId: SpecialtyBlueprint['id']
): ClinicalSignal {
  const severity: ClinicalSignalSeverity =
    alert.severity === 'critical_red'
      ? 'critical'
      : alert.severity === 'high_risk'
        ? 'high'
        : alert.severity === 'warning' || alert.severity === 'caution'
          ? 'caution'
          : alert.category === 'unknown_safety_reference'
            ? 'note'
            : 'info';

  const domain: ClinicalSignalDomain =
    alert.category === 'allergy_conflict'
      ? 'allergy'
      : alert.category === 'drug_interaction'
        ? 'drug_interaction'
        : alert.category === 'duplicate_therapy'
          ? 'duplicate_therapy'
          : alert.category === 'unknown_safety_reference'
            ? 'clinical_note'
            : alert.category === 'missing_clinical_data'
              ? 'documentation_reminder'
              : 'medication_dose';

  return {
    id: alert.id,
    severity,
    domain,
    specialtyId,
    titleAr: alert.titleAr,
    titleEn: alert.titleEn,
    summaryAr: alert.messageAr,
    summaryEn: alert.messageEn,
    involvedItems: alert.offendingItems,
    recommendedActionAr:
      alert.recommendedActionAr ||
      alert.safeAlternativeAr ||
      'يرجى مراجعة الجرعة والتداخل الدوائي قبل الاعتماد.',
    recommendedActionEn:
      alert.recommendedActionEn ||
      alert.safeAlternativeEn ||
      'Review dosing and interactions before prescribing.',
    safeAlternativeAr: alert.safeAlternativeAr,
    safeAlternativeEn: alert.safeAlternativeEn,
    evidenceSource: alert.evidenceSource,
    source: 'medication_safety_engine',
    requiresAcknowledgment: severity === 'critical' || Boolean(alert.requiresOverride),
  };
}

function runInstantLocalSafetyCheck(params: {
  specialtyId: SpecialtyBlueprint['id'];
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
  currentMedications: MedicationItem[];
  vitalSigns?: MedicalAiChatbotProps['vitalSigns'];
}): ClinicalSignal[] {
  const signals: ClinicalSignal[] = [];

  // 1. Parse Age & Weight
  let ageYears: number | undefined;
  if (params.patientAge && params.patientAge.trim()) {
    const parsed = parseFloat(params.patientAge.replace(/[^\d.]/g, ''));
    if (!Number.isNaN(parsed)) {
      ageYears =
        params.patientAge.includes('شهر') || params.patientAge.toLowerCase().includes('m')
          ? parsed / 12
          : parsed;
    }
  }
  const weightKg =
    params.patientWeightKg ??
    (params.vitalSigns?.weight
      ? parseFloat(String(params.vitalSigns.weight).replace(/[^\d.]/g, '')) || undefined
      : undefined);

  // 2. Execute Independent Deterministic Medication Safety Engine v2.4.0 in-browser
  const prescriptionItems: PrescriptionItem[] = params.currentMedications
    .map((m, idx) => ({
      id: m.id || `rx-live-${idx}`,
      drugName: (m.drugName || m.name || '').trim(),
      genericName: m.genericName,
      brandName: m.brandName,
      dosage: m.dosage || '',
      dosageValue: m.dosageValue,
      dosageUnit: m.dosageUnit,
      frequency: m.frequency || '',
      duration: m.duration || '',
      instructions: m.instructions,
    }))
    .filter((p) => p.drugName.length > 0);

  const allergiesArray = params.allergies
    ? params.allergies
        .split(/[,،;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  if (prescriptionItems.length > 0) {
    const summary = runMedicationSafetyEngine(prescriptionItems, {
      ageYears,
      ageUnit: 'years',
      gender: params.patientGender,
      weightKg,
      isPregnant: params.isPregnant,
      isBreastfeeding: params.isBreastfeeding,
      egfr: params.patientEgfr,
      hasHepaticImpairment: params.hasHepaticImpairment,
      allergies: allergiesArray,
      chronicDiseases: params.chronicDiseases,
      currentMedications: params.chronicHomeMedications,
    });

    for (const alert of summary.alerts) {
      signals.push(mapCopilotAlertToSignal(alert, params.specialtyId));
    }
  }

  // 3. Instant Vital Signs Red-Flag Check
  if (params.vitalSigns?.bp) {
    const m = String(params.vitalSigns.bp).match(/(\d{2,3})\s*[/\\-]\s*(\d{2,3})/);
    if (m) {
      const sbp = parseInt(m[1], 10);
      const dbp = parseInt(m[2], 10);
      if (sbp >= 180 || dbp >= 120) {
        signals.push({
          id: `local-bp-high-${sbp}-${dbp}`,
          severity: 'critical',
          domain: 'vital_signs',
          specialtyId: params.specialtyId,
          titleAr: `أزمة ضغط دم حادة (${sbp}/${dbp} mmHg)`,
          titleEn: `Hypertensive Crisis (${sbp}/${dbp} mmHg)`,
          summaryAr: 'قراءة ضغط الدم مرتفعة بشكل حرج — يلزم تقييم علامات أذية الأعضاء فوراً.',
          summaryEn: 'Critically elevated BP — evaluate immediately for end-organ damage.',
          involvedItems: [`BP: ${sbp}/${dbp}`],
          recommendedActionAr: 'أعد القياس وقيّم الأعراض العصبية والقلبية فوراً.',
          recommendedActionEn: 'Repeat reading and assess for cardiac/neurological symptoms.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      } else if (sbp < 90 || dbp < 55) {
        signals.push({
          id: `local-bp-low-${sbp}-${dbp}`,
          severity: 'critical',
          domain: 'vital_signs',
          specialtyId: params.specialtyId,
          titleAr: `هبوط ضغط دم حاد (${sbp}/${dbp} mmHg)`,
          titleEn: `Severe Hypotension (${sbp}/${dbp} mmHg)`,
          summaryAr: 'خطر صدمة دورانية ونقص تروية حيوية.',
          summaryEn: 'Risk of circulatory shock and organ hypoperfusion.',
          involvedItems: [`BP: ${sbp}/${dbp}`],
          recommendedActionAr: 'افحص علامات الصدمة والنزف والإنتان فوراً.',
          recommendedActionEn: 'Evaluate immediately for shock, bleeding, or sepsis.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      }
    }
  }

  if (params.vitalSigns?.spo2) {
    const spo2 = parseFloat(String(params.vitalSigns.spo2).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(spo2) && spo2 > 0 && spo2 < 90) {
      signals.push({
        id: `local-spo2-${spo2}`,
        severity: 'critical',
        domain: 'vital_signs',
        specialtyId: params.specialtyId,
        titleAr: `نقص أكسجة دموي حرج (SpO₂ ${spo2}%)`,
        titleEn: `Critical Hypoxemia (SpO₂ ${spo2}%)`,
        summaryAr: 'تشبع الأكسجين دون 90% يتطلب دعماً تنفسياً عاجلاً.',
        summaryEn: 'Oxygen saturation <90% requires urgent respiratory support.',
        involvedItems: [`SpO₂: ${spo2}%`],
        recommendedActionAr: 'ابدأ الأكسجين العلاجي وقيّم مجرى الهواء فوراً.',
        recommendedActionEn: 'Start supplemental oxygen and assess airway immediately.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }
  }

  if (params.vitalSigns?.rbs) {
    const rbs = parseFloat(String(params.vitalSigns.rbs).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(rbs) && rbs > 0 && rbs < 65) {
      signals.push({
        id: `local-rbs-low-${rbs}`,
        severity: 'critical',
        domain: 'vital_signs',
        specialtyId: params.specialtyId,
        titleAr: `هبوط سكر الدم الحرج (${rbs} mg/dL)`,
        titleEn: `Critical Hypoglycemia (${rbs} mg/dL)`,
        summaryAr: 'خطر فقدان الوعي وأذية دماغية — يلزم إعطاء جلوكوز فوري.',
        summaryEn: 'Risk of neuroglycopenia — immediate glucose administration required.',
        involvedItems: [`RBS: ${rbs} mg/dL`],
        recommendedActionAr: 'أعطِ سكريات سريعة الامتصاص أو Dextrose وريدي وأعد الفحص بعد 15 دقيقة.',
        recommendedActionEn: 'Administer fast-acting glucose / IV Dextrose and recheck in 15 min.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }
  }

  return signals;
}

// ============================================================================
// 4. Main Component: MedicalAiChatbot (LOGOS Clinical Assistant)
// ============================================================================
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
  selectedOrdersCount = 0,
  accentHex = '#0F766E',
  language = 'ar',
  reducedMotion = false,
  onAiUsed,
  onQuickAddOrder,
  onSuggestAlternativeMed,
  onSignalsChange,
}: MedicalAiChatbotProps) {
  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';

  const [isOpen, setIsOpen] = useState(false);
  const [isPanelClosing, setIsPanelClosing] = useState(false);
  const [isLauncherHovered, setIsLauncherHovered] = useState(false);
  const [proactiveEnabled, setProactiveEnabled] = useState(true);
  const [signalFilter, setSignalFilter] = useState<SignalFilterTab>('all');

  // Unified Clinical Signals & Physician Acknowledgments
  const [serverSignals, setServerSignals] = useState<ClinicalSignal[]>([]);
  const [acknowledgedIds, setAcknowledgedIds] = useState<
    Record<string, { at: string; note?: string }>
  >({});
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [ackNoteDraft, setAckNoteDraft] = useState('');

  const [activeToast, setActiveToast] = useState<ReactiveInsightCard | null>(null);
  const [isToastExiting, setIsToastExiting] = useState(false);
  const [isToastHovered, setIsToastHovered] = useState(false);
  const [addedQuickOrders, setAddedQuickOrders] = useState<Set<string>>(new Set());

  const [pendingAnalysesCount, setPendingAnalysesCount] = useState(0);
  const isAnalyzingBackground = pendingAnalysesCount > 0;

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content: isAr
        ? `مرحباً دكتور. أنا مساعد LOGOS السريري لاختصاص (${specialty.nameAr}). أعمل بمحرك الأمان الدوائي الحتمي (v${MEDICATION_SAFETY_ENGINE_VERSION}) لمراقبة الجرعات، التحسس، وظائف الكلى والكبد، العلامات الحيوية، وعلامات الخطر التخصصية.`
        : `Welcome, Doctor. I am your LOGOS Clinical Assistant for ${specialty.nameEn}, powered by our Deterministic Medication Safety Engine (v${MEDICATION_SAFETY_ENGINE_VERSION}) to monitor doses, allergies, renal/hepatic limits, vitals, and specialty red flags.`,
      sources: [
        `LOGOS Medication Safety Engine v${MEDICATION_SAFETY_ENGINE_VERSION}`,
        'UpToDate Reference',
        'BNF / Lexicomp',
      ],
      timestamp: new Date().toLocaleTimeString(isAr ? 'ar-IQ' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  ]);

  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [streamingCharCount, setStreamingCharCount] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  const dismissedFingerprintsRef = useRef<Set<string>>(new Set());
  const lastLiveFingerprintRef = useRef<string>('');
  const toastRemainingMsRef = useRef<number>(0);
  const toastTimerStartRef = useRef<number>(0);

  // Instant in-browser deterministic signals (< 3ms, offline-capable)
  const localSignals = useMemo(
    () =>
      runInstantLocalSafetyCheck({
        specialtyId: specialty.id,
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
        currentMedications,
        vitalSigns,
      }),
    [
      specialty.id,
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
      currentMedications,
      vitalSigns,
    ]
  );

  // Merge local + server signals without duplicates and attach acknowledgment state
  const mergedSignals = useMemo<ClinicalSignal[]>(() => {
    const map = new Map<string, ClinicalSignal>();
    for (const s of [...localSignals, ...serverSignals]) {
      const key = `${s.domain}:${s.titleAr}`;
      if (!map.has(key)) {
        const ack = acknowledgedIds[s.id];
        map.set(key, {
          ...s,
          acknowledgedAt: ack?.at ?? s.acknowledgedAt,
          acknowledgmentNote: ack?.note ?? s.acknowledgmentNote,
        });
      }
    }
    const order: Record<ClinicalSignalSeverity, number> = {
      critical: 0,
      high: 1,
      caution: 2,
      info: 3,
      note: 4,
    };
    return Array.from(map.values()).sort((a, b) => order[a.severity] - order[b.severity]);
  }, [localSignals, serverSignals, acknowledgedIds]);

  useEffect(() => {
    onSignalsChange?.(mergedSignals);
  }, [mergedSignals, onSignalsChange]);

  const unacknowledgedCriticalSignals = useMemo(
    () => mergedSignals.filter((s) => s.severity === 'critical' && !s.acknowledgedAt),
    [mergedSignals]
  );
  const warningSignals = useMemo(
    () => mergedSignals.filter((s) => s.severity === 'high' || s.severity === 'caution'),
    [mergedSignals]
  );
  const infoAndNoteSignals = useMemo(
    () => mergedSignals.filter((s) => s.severity === 'info' || s.severity === 'note'),
    [mergedSignals]
  );

  const filteredSignals = useMemo(() => {
    if (signalFilter === 'critical') {
      return mergedSignals.filter((s) => s.severity === 'critical');
    }
    if (signalFilter === 'warnings') {
      return warningSignals;
    }
    if (signalFilter === 'notes') {
      return infoAndNoteSignals;
    }
    return mergedSignals;
  }, [signalFilter, mergedSignals, warningSignals, infoAndNoteSignals]);

  // Compute Orb-Bot Mood dynamically from clinical state
  const orbMood = useMemo<OrbBotMood>(() => {
    if (unacknowledgedCriticalSignals.length > 0 || activeToast?.severity === 'critical') {
      return 'critical';
    }
    if (
      warningSignals.length > 0 ||
      activeToast?.severity === 'moderate' ||
      activeToast?.severity === 'high'
    ) {
      return 'caution';
    }
    if (streamingMsgId) return 'streaming';
    if (isLoading || isAnalyzingBackground) return 'thinking';
    if (activeToast?.severity === 'info') return 'notice';
    if (infoAndNoteSignals.length > 0) return 'insight';
    return 'idle';
  }, [
    unacknowledgedCriticalSignals.length,
    warningSignals.length,
    infoAndNoteSignals.length,
    activeToast?.severity,
    streamingMsgId,
    isLoading,
    isAnalyzingBackground,
  ]);

  const activeToastDuration = useMemo(() => {
    if (!activeToast || activeToast.severity === 'critical' || activeToast.severity === 'high') {
      return null; // Critical alerts NEVER silently auto-dismiss
    }
    if (activeToast.severity === 'moderate') return TOAST_DURATION_MS.moderate;
    if (activeToast.severity === 'note') return TOAST_DURATION_MS.note;
    return TOAST_DURATION_MS.info;
  }, [activeToast]);

  const startBackgroundAnalysis = useCallback(() => {
    setPendingAnalysesCount((c) => c + 1);
  }, []);

  const endBackgroundAnalysis = useCallback(() => {
    setPendingAnalysesCount((c) => Math.max(0, c - 1));
  }, []);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }, [messages, isOpen, streamingCharCount, reducedMotion]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!streamingMsgId) return;
    const target = messages.find((m) => m.id === streamingMsgId);
    if (!target) {
      setStreamingMsgId(null);
      return;
    }
    if (reducedMotion || streamingCharCount >= target.content.length) {
      setStreamingCharCount(target.content.length);
      setStreamingMsgId(null);
      return;
    }
    const step = target.content.length > 260 ? 7 : 4;
    const timer = setTimeout(() => {
      setStreamingCharCount((prev) => Math.min(prev + step, target.content.length));
    }, 15);
    return () => clearTimeout(timer);
  }, [streamingMsgId, streamingCharCount, messages, reducedMotion]);

  const dismissCurrentToast = useCallback(
    (immediate = false) => {
      if (!activeToast) return;
      dismissedFingerprintsRef.current.add(activeToast.fingerprint);

      if (immediate || reducedMotion) {
        setActiveToast(null);
        setIsToastExiting(false);
        setIsToastHovered(false);
        return;
      }

      setIsToastExiting(true);
      setTimeout(() => {
        setActiveToast(null);
        setIsToastExiting(false);
        setIsToastHovered(false);
      }, 200);
    },
    [activeToast, reducedMotion]
  );

  useEffect(() => {
    if (!activeToast || !activeToastDuration) return;
    toastRemainingMsRef.current = activeToastDuration;
    setIsToastHovered(false);
    setIsToastExiting(false);
  }, [activeToast?.id, activeToastDuration]);

  useEffect(() => {
    if (!activeToast || !activeToastDuration || isOpen || isToastExiting || isToastHovered) return;

    toastTimerStartRef.current = Date.now();
    const timer = setTimeout(() => {
      dismissCurrentToast(false);
    }, Math.max(0, toastRemainingMsRef.current));

    return () => {
      clearTimeout(timer);
      const elapsed = Date.now() - toastTimerStartRef.current;
      toastRemainingMsRef.current = Math.max(0, toastRemainingMsRef.current - elapsed);
    };
  }, [activeToast, activeToastDuration, isOpen, isToastHovered, isToastExiting, dismissCurrentToast]);

  const handleAcknowledgeSignal = (signalId: string, note?: string) => {
    setAcknowledgedIds((prev) => ({
      ...prev,
      [signalId]: {
        at: new Date().toISOString(),
        note: note?.trim() || undefined,
      },
    }));
    setAcknowledgingId(null);
    setAckNoteDraft('');
  };

  const openChatPanel = () => {
    setIsPanelClosing(false);
    setIsOpen(true);
  };

  const closeChatPanel = () => {
    if (reducedMotion) {
      setIsOpen(false);
      return;
    }
    setIsPanelClosing(true);
    setTimeout(() => {
      setIsOpen(false);
      setIsPanelClosing(false);
    }, 180);
  };

  // Surface instant local critical/high-risk alerts as a toast immediately (<3ms)
  useEffect(() => {
    if (!proactiveEnabled) return;
    const topPriority =
      unacknowledgedCriticalSignals[0] ||
      localSignals.find((s) => s.severity === 'high' && !acknowledgedIds[s.id]);
    if (!topPriority) return;

    const fp = `instant-sig::${topPriority.id}`;
    if (dismissedFingerprintsRef.current.has(fp)) return;

    setActiveToast((prev) => {
      if (prev?.fingerprint === fp) return prev;
      if (prev?.severity === 'critical' && topPriority.severity !== 'critical') return prev;
      return {
        id: `toast-${topPriority.id}`,
        fingerprint: fp,
        type: 'signal-alert',
        severity: topPriority.severity === 'critical' ? 'critical' : 'high',
        title: isAr ? topPriority.titleAr : topPriority.titleEn,
        summary: isAr ? topPriority.summaryAr : topPriority.summaryEn,
        signal: topPriority,
        sources: [
          topPriority.evidenceSource ||
            `LOGOS Medication Safety Engine v${MEDICATION_SAFETY_ENGINE_VERSION}`,
        ],
      };
    });
  }, [proactiveEnabled, unacknowledgedCriticalSignals, localSignals, acknowledgedIds, isAr]);

  // ============================================================================
  // Unified Live Clinical Analysis Listener (Debounced)
  // ============================================================================
  const contextSignature = useMemo(() => {
    const medsSig = currentMedications
      .map(
        (m) =>
          `${(m.name || m.drugName || '').trim()}:${(m.dosage || '').trim()}:${(m.frequency || '').trim()}`
      )
      .filter(Boolean)
      .join('|');
    const vitalsSig = vitalSigns
      ? `${vitalSigns.bp || ''}|${vitalSigns.hr || ''}|${vitalSigns.temp || ''}|${vitalSigns.spo2 || ''}|${vitalSigns.rbs || ''}|${vitalSigns.weight || ''}`
      : '';
    return `${specialty.id}::${patientAge || ''}::${patientWeightKg || ''}::${patientEgfr ?? ''}::${hasHepaticImpairment ? 1 : 0}::${isPregnant ? 1 : 0}::${allergies || ''}::${chiefComplaint || ''}::${examNotes || ''}::${currentDiagnosis || ''}::${medsSig}::${vitalsSig}::${selectedOrdersCount}`;
  }, [
    specialty.id,
    patientAge,
    patientWeightKg,
    patientEgfr,
    hasHepaticImpairment,
    isPregnant,
    allergies,
    chiefComplaint,
    examNotes,
    currentDiagnosis,
    currentMedications,
    vitalSigns,
    selectedOrdersCount,
  ]);

  useEffect(() => {
    if (!proactiveEnabled) return;
    const hasMeaningfulData = Boolean(
      (chiefComplaint || '').trim().length >= 3 ||
        (currentDiagnosis || '').trim().length >= 3 ||
        (examNotes || '').trim().length >= 4 ||
        currentMedications.length > 0 ||
        (vitalSigns && Object.values(vitalSigns).some((v) => String(v || '').trim().length > 0))
    );
    if (!hasMeaningfulData) {
      setServerSignals([]);
      return;
    }

    if (contextSignature === lastLiveFingerprintRef.current) return;

    const timer = setTimeout(async () => {
      startBackgroundAnalysis();
      try {
        const res = await fetch('/api/ai-scribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'copilot_live_analysis',
            specialtyId: specialty.id,
            context: {
              specialtyId: specialty.id,
              patientName,
              age: patientAge,
              weightKg: patientWeightKg,
              gender: patientGender,
              isPregnant,
              isBreastfeeding,
              egfr: patientEgfr,
              hasHepaticImpairment,
              allergies,
              chronicDiseases,
              currentMedications: chronicHomeMedications,
              chiefComplaint,
              historyOfPresentIllness,
              physicalExamination: examNotes,
              diagnosis: currentDiagnosis,
              vitalSigns,
              medications: currentMedications.map((m) => ({
                id: m.id,
                drugName: m.name || m.drugName || '',
                genericName: m.genericName,
                brandName: m.brandName,
                dosage: m.dosage,
                dosageValue: m.dosageValue,
                dosageUnit: m.dosageUnit,
                frequency: m.frequency,
                duration: m.duration,
              })),
            },
          }),
        });

        if (!res.ok) return;
        lastLiveFingerprintRef.current = contextSignature;
        const data = await res.json();

        const incomingSignals: ClinicalSignal[] = Array.isArray(data?.analysis?.signals)
          ? data.analysis.signals
          : Array.isArray(data?.signals)
            ? data.signals
            : [];
        setServerSignals(incomingSignals);

        const topAlertSignal = incomingSignals.find(
          (s) =>
            (s.severity === 'critical' || s.severity === 'high' || s.severity === 'caution') &&
            !acknowledgedIds[s.id]
        );

        if (topAlertSignal) {
          const fp = `sig::${topAlertSignal.id}`;
          if (!dismissedFingerprintsRef.current.has(fp)) {
            setActiveToast({
              id: `toast-${topAlertSignal.id}`,
              fingerprint: fp,
              type: 'signal-alert',
              severity:
                topAlertSignal.severity === 'critical'
                  ? 'critical'
                  : topAlertSignal.severity === 'high'
                    ? 'high'
                    : 'moderate',
              title: isAr ? topAlertSignal.titleAr : topAlertSignal.titleEn,
              summary: isAr ? topAlertSignal.summaryAr : topAlertSignal.summaryEn,
              signal: topAlertSignal,
              sources: [
                topAlertSignal.evidenceSource ||
                  `LOGOS Medication Safety Engine v${MEDICATION_SAFETY_ENGINE_VERSION}`,
              ],
            });
            return;
          }
        }

        if (Array.isArray(data?.differentials) && data.differentials.length > 0) {
          const fp = `diff::${specialty.id}::${normalizeLocal(chiefComplaint || '')}`;
          if (!dismissedFingerprintsRef.current.has(fp)) {
            setActiveToast((prev) => {
              if (prev?.severity === 'critical') return prev;
              return {
                id: `toast-diff-${Date.now()}`,
                fingerprint: fp,
                type: 'differential',
                severity: 'info',
                title: isAr
                  ? 'التشخيص التفريقي المقترح (Differential Diagnosis)'
                  : 'Suggested Differential Diagnoses',
                summary:
                  data.summary ||
                  (isAr
                    ? 'حدّد مساعد LOGOS تشخيصات تفريقية مرتبطة بالشكوى:'
                    : 'LOGOS Clinical Assistant identified relevant differentials:'),
                differentials: data.differentials,
                sources: Array.isArray(data.sources) ? data.sources : ['UpToDate', 'NICE'],
              };
            });
            return;
          }
        }

        if (
          (Array.isArray(data?.labs) && data.labs.length > 0) ||
          (Array.isArray(data?.radiology) && data.radiology.length > 0) ||
          (Array.isArray(data?.histopathology) && data.histopathology.length > 0)
        ) {
          const fp = `orders::${specialty.id}::${normalizeLocal(currentDiagnosis || '')}`;
          if (!dismissedFingerprintsRef.current.has(fp)) {
            setActiveToast((prev) => {
              if (prev?.severity === 'critical') return prev;
              return {
                id: `toast-orders-${Date.now()}`,
                fingerprint: fp,
                type: 'orders-advisor',
                severity: 'info',
                title: isAr
                  ? 'مستشار الفحوصات والهيستوباثولوجي'
                  : 'Diagnostic & Histopathology Advisor',
                summary: isAr
                  ? 'الاستقصاءات الموصى بها لتأكيد التشخيص:'
                  : 'Recommended workup to confirm diagnosis:',
                recommendedLabs: data.labs || [],
                recommendedRadiology: data.radiology || [],
                recommendedHistopathology: data.histopathology || [],
                sources: Array.isArray(data.sources) ? data.sources : ['CAP Protocols', 'UpToDate'],
              };
            });
          }
        }
      } catch {
        // Silent background failure; local deterministic engine remains active
      } finally {
        endBackgroundAnalysis();
      }
    }, 850);

    return () => clearTimeout(timer);
  }, [
    proactiveEnabled,
    contextSignature,
    specialty.id,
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
    vitalSigns,
    currentMedications,
    acknowledgedIds,
    isAr,
    startBackgroundAnalysis,
    endBackgroundAnalysis,
  ]);

  const expandInsightIntoChat = (insight: ReactiveInsightCard) => {
    let detailedText = `${insight.title}\n${insight.summary}\n`;

    if (insight.signal) {
      const s = insight.signal;
      detailedText += `\n• ${isAr ? 'الإجراء الموصى به' : 'Recommended Action'}: ${
        isAr ? s.recommendedActionAr : s.recommendedActionEn
      }`;
      if (s.safeAlternativeAr || s.safeAlternativeEn) {
        detailedText += `\n• ${isAr ? 'البديل الآمن المقترح' : 'Safe Alternative'}: ${
          isAr ? s.safeAlternativeAr : s.safeAlternativeEn
        }`;
      }
      if (s.evidenceSource) {
        detailedText += `\n• ${isAr ? 'المرجع' : 'Evidence Source'}: ${s.evidenceSource}`;
      }
    }

    if (insight.differentials && insight.differentials.length > 0) {
      detailedText +=
        '\n' +
        insight.differentials
          .map(
            (d) =>
              `• ${d.condition} [${d.probability}]\n  ${d.keySigns}${
                d.redFlags ? `\n  ⚠️ ${d.redFlags}` : ''
              }`
          )
          .join('\n\n');
    }

    if (
      insight.recommendedLabs?.length ||
      insight.recommendedRadiology?.length ||
      insight.recommendedHistopathology?.length
    ) {
      if (insight.recommendedLabs?.length) {
        detailedText += `\n• Labs: ${insight.recommendedLabs.join('، ')}`;
      }
      if (insight.recommendedRadiology?.length) {
        detailedText += `\n• Imaging: ${insight.recommendedRadiology.join('، ')}`;
      }
      if (insight.recommendedHistopathology?.length) {
        detailedText += `\n• Histopathology: ${insight.recommendedHistopathology.join('، ')}`;
      }
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `insight-chat-${Date.now()}`,
        role: 'assistant',
        content: detailedText.trim(),
        sources: insight.sources,
        timestamp: new Date().toLocaleTimeString(isAr ? 'ar-IQ' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    ]);

    if (insight.severity !== 'critical') {
      dismissCurrentToast(true);
    }
    openChatPanel();
  };

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const SpeechRecognitionAPI = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: 'assistant',
          content: isAr
            ? 'المتصفح الحالي لا يدعم الإدخال الصوتي المباشر. يرجى استخدام Chrome أو Edge.'
            : 'Speech recognition is not supported in this browser. Please use Chrome or Edge.',
          timestamp: new Date().toLocaleTimeString(isAr ? 'ar-IQ' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = isAr ? 'ar-IQ' : 'en-US';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const quickPrompts = useMemo(
    () =>
      isAr
        ? [
            'فحص أمان الأدوية والجرعات والتداخلات',
            'مراجعة علامات الخطر التخصصية (Red Flags)',
            'التشخيص التفريقي (Differential Diagnosis)',
            'الفحوصات المخبرية والأشعة والهيستوباثولوجي',
          ]
        : [
            'Check Drug Safety, Doses & Interactions',
            'Review Specialty Red Flags',
            'Suggest Differential Diagnoses',
            'Recommend Labs, Imaging & Pathology',
          ],
    [isAr]
  );

  const handleSendMessage = async (customPrompt?: string) => {
    const query = (customPrompt ?? inputText).trim();
    if (!query || isLoading) return;

    const userMsg: AiChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString(isAr ? 'ar-IQ' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setInputText('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'copilot_chat',
          message: query,
          specialtyId: specialty.id,
          context: {
            specialtyId: specialty.id,
            patientName,
            age: patientAge,
            weightKg: patientWeightKg,
            gender: patientGender,
            isPregnant,
            isBreastfeeding,
            egfr: patientEgfr,
            hasHepaticImpairment,
            allergies,
            chronicDiseases,
            currentMedications: chronicHomeMedications,
            chiefComplaint,
            historyOfPresentIllness,
            physicalExamination: examNotes,
            diagnosis: currentDiagnosis,
            vitalSigns,
            medications: currentMedications.map((m) => ({
              id: m.id,
              drugName: m.name || m.drugName || '',
              genericName: m.genericName,
              brandName: m.brandName,
              dosage: m.dosage,
              dosageValue: m.dosageValue,
              dosageUnit: m.dosageUnit,
              frequency: m.frequency,
              duration: m.duration,
            })),
          },
        }),
      });

      const data = await res.json();
      const replyContent =
        data?.reply ||
        data?.answer ||
        (isAr
          ? 'تعذر الحصول على استجابة سريرية حالياً. يرجى المحاولة مرة أخرى.'
          : 'Unable to retrieve clinical response right now. Please try again.');

      const replySources: string[] = Array.isArray(data?.sources)
        ? data.sources
        : [`LOGOS Safety Engine v${MEDICATION_SAFETY_ENGINE_VERSION}`, 'UpToDate Reference'];

      const aiMsgId = `ai-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: aiMsgId,
          role: 'assistant',
          content: replyContent,
          sources: replySources,
          timestamp: new Date().toLocaleTimeString(isAr ? 'ar-IQ' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
      setStreamingCharCount(0);
      setStreamingMsgId(aiMsgId);
      onAiUsed?.();
    } catch {
      const offlineLines = localSignals.map(
        (s) =>
          `• [${s.severity.toUpperCase()}] ${isAr ? s.titleAr : s.titleEn}: ${
            isAr ? s.summaryAr : s.summaryEn
          }`
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            offlineLines.length > 0
              ? (isAr
                  ? `يعمل النظام في وضع الأوفلاين الحتمي (v${MEDICATION_SAFETY_ENGINE_VERSION}):\n`
                  : `Offline Deterministic Engine (v${MEDICATION_SAFETY_ENGINE_VERSION}) results:\n`) +
                offlineLines.join('\n')
              : isAr
                ? 'تعذر الاتصال بالسحابة حالياً. محرك الأمان الدوائي المحلي نشط ولم يرصد مخالفات.'
                : 'Cloud unavailable. Local deterministic safety engine is active with no alerts.',
          sources: [`LOGOS Medication Safety Engine v${MEDICATION_SAFETY_ENGINE_VERSION}`],
          timestamp: new Date().toLocaleTimeString(isAr ? 'ar-IQ' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickAddOrder = (
    name: string,
    category: 'lab' | 'radiology' | 'histopathology'
  ) => {
    onQuickAddOrder?.(name, category);
    setAddedQuickOrders((prev) => new Set(prev).add(`${category}:${name}`));
  };

  const getSeverityBadgeStyle = (sev: ClinicalSignalSeverity) => {
    switch (sev) {
      case 'critical':
        return {
          card: 'border-[#B42318]/40 bg-[#B42318]/[0.06] dark:bg-[#B42318]/15 text-[#7A271A] dark:text-rose-100',
          badge: 'bg-[#B42318] text-white',
          label: isAr ? 'خطر حرج' : 'CRITICAL',
          Icon: AlertOctagon,
        };
      case 'high':
        return {
          card: 'border-orange-400/50 bg-orange-50/80 dark:bg-orange-950/30 text-orange-950 dark:text-orange-100',
          badge: 'bg-orange-600 text-white',
          label: isAr ? 'خطورة عالية' : 'HIGH RISK',
          Icon: AlertTriangle,
        };
      case 'caution':
        return {
          card: 'border-[#B45309]/40 bg-[#B45309]/[0.07] dark:bg-[#B45309]/20 text-amber-950 dark:text-amber-100',
          badge: 'bg-[#B45309] text-white',
          label: isAr ? 'تحذير' : 'CAUTION',
          Icon: AlertTriangle,
        };
      case 'note':
        return {
          card: 'border-[#A7C4BC]/60 bg-[#E6F4F1]/50 dark:bg-teal-950/25 text-[#1F2933] dark:text-slate-200',
          badge: 'bg-[#A7C4BC] text-[#1F2933]',
          label: isAr ? 'ملاحظة مرجعية' : 'REF NOTE',
          Icon: FileText,
        };
      default:
        return {
          card: 'border-[#0F766E]/30 bg-[#E6F4F1]/70 dark:bg-teal-950/35 text-[#1F2933] dark:text-teal-100',
          badge: 'bg-[#0F766E] text-white',
          label: isAr ? 'تنبيه' : 'INFO',
          Icon: Info,
        };
    }
  };

  const floatingPositionClass = isAr ? 'left-5 items-start' : 'right-5 items-end';

  return (
    <div
      dir={dir}
      style={{ '--ai-accent': accentHex } as React.CSSProperties}
      className={`fixed bottom-5 z-40 flex flex-col gap-2.5 print:hidden ${floatingPositionClass}`}
    >
      {/* Self-Contained GPU-Accelerated Keyframes for LOGOS Companion Orb-Bot */}
      <style>{`
        @keyframes logosOrbFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3.5px); }
        }
        @keyframes logosOrbHop {
          0% { transform: translateY(0px) scale(1); }
          35% { transform: translateY(-5px) scale(1.05); }
          70% { transform: translateY(1px) scale(0.98); }
          100% { transform: translateY(0px) scale(1); }
        }
        @keyframes logosOrbTilt {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-4deg); }
          75% { transform: rotate(4deg); }
        }
        @keyframes logosOrbCriticalPulse {
          0% { transform: scale(1); }
          35% { transform: scale(1.09); }
          70% { transform: scale(0.97); }
          100% { transform: scale(1); }
        }
        @keyframes logosOrbHaloBreathe {
          0%, 100% { transform: scale(1); opacity: 0.72; }
          50% { transform: scale(1.14); opacity: 0.28; }
        }
        @keyframes logosOrbBeaconRed {
          0% { transform: scale(0.98); opacity: 0.9; }
          100% { transform: scale(1.38); opacity: 0; }
        }
        @keyframes logosOrbRadarAmber {
          0%, 100% { transform: scale(1); opacity: 0.85; }
          50% { transform: scale(1.22); opacity: 0.3; }
        }
        @keyframes logosOrbEyesBlink {
          0%, 46%, 50%, 94%, 98%, 100% { transform: scaleY(1); }
          48%, 96% { transform: scaleY(0.14); }
        }
        @keyframes logosOrbEyesScan {
          0%, 100% { transform: translateX(0px); }
          30% { transform: translateX(-1.6px); }
          70% { transform: translateX(1.6px); }
        }
        @keyframes logosOrbNodeBlink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.35; }
        }
        @keyframes logosToastIn {
          from { opacity: 0; transform: translateY(10px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes logosToastOut {
          from { opacity: 1; transform: translateY(0) scale(1); }
          to { opacity: 0; transform: translateY(8px) scale(0.97); }
        }
        @keyframes logosProgressShrink {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
        .logos-orb-float { animation: logosOrbFloat 3.2s ease-in-out infinite; }
        .logos-orb-float-fast { animation: logosOrbFloat 1.5s ease-in-out infinite; }
        .logos-orb-hop { animation: logosOrbHop 0.45s cubic-bezier(0.22, 1, 0.36, 1) 1; }
        .logos-orb-tilt { animation: logosOrbTilt 0.5s ease-in-out 1; }
        .logos-orb-critical-pulse { animation: logosOrbCriticalPulse 0.26s ease-out 1; }
        .logos-orb-halo-breathe { animation: logosOrbHaloBreathe 3s ease-in-out infinite; }
        .logos-orb-beacon-red { animation: logosOrbBeaconRed 1.4s ease-out infinite; }
        .logos-orb-radar-amber { animation: logosOrbRadarAmber 2s ease-in-out infinite; }
        .logos-orb-eyes-blink { animation: logosOrbEyesBlink 5.2s ease-in-out infinite; }
        .logos-orb-eyes-scan { animation: logosOrbEyesScan 1.4s ease-in-out infinite; }
        .logos-orb-node-blink { animation: logosOrbNodeBlink 1s ease-in-out infinite; }
        .logos-toast-in { animation: logosToastIn 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .logos-toast-out { animation: logosToastOut 0.2s ease-in forwards; }
        .logos-progress-shrink { transform-origin: right center; animation: logosProgressShrink linear forwards; }
        [dir="ltr"] .logos-progress-shrink { transform-origin: left center; }
      `}</style>

      {/* ===================================================================== */}
      {/* 1. Floating Contextual Alert / Insight Card                           */}
      {/* ===================================================================== */}
      {activeToast && !isOpen && (
        <div
          key={activeToast.id}
          onMouseEnter={() => setIsToastHovered(true)}
          onMouseLeave={() => setIsToastHovered(false)}
          className={`relative w-[340px] overflow-hidden rounded-2xl border bg-[#FFFFFF]/95 shadow-xl backdrop-blur-md dark:bg-[#111827]/95 sm:w-[395px] ${
            !reducedMotion ? (isToastExiting ? 'logos-toast-out' : 'logos-toast-in') : ''
          } ${
            activeToast.severity === 'critical'
              ? 'border-[#B42318]/60 ring-2 ring-[#B42318]/20'
              : activeToast.severity === 'high' || activeToast.severity === 'moderate'
                ? 'border-[#B45309]/50 ring-2 ring-[#B45309]/15'
                : 'border-[#A7C4BC]/70 dark:border-slate-700'
          }`}
        >
          {/* Card Header */}
          <div
            className={`flex items-center justify-between px-3.5 py-2.5 ${
              activeToast.severity === 'critical'
                ? 'bg-[#B42318] text-white'
                : activeToast.severity === 'high' || activeToast.severity === 'moderate'
                  ? 'bg-amber-50 text-amber-950 dark:bg-amber-950/50 dark:text-amber-100'
                  : 'bg-[#E6F4F1] text-[#1F2933] dark:bg-slate-800/80 dark:text-slate-100'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {activeToast.severity === 'critical' ? (
                <AlertOctagon className="h-4 w-4 shrink-0" />
              ) : activeToast.severity === 'high' || activeToast.severity === 'moderate' ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309] dark:text-amber-400" />
              ) : activeToast.type === 'differential' ? (
                <Stethoscope className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-teal-400" />
              ) : (
                <FlaskConical className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-teal-400" />
              )}
              <span className="truncate text-[11px] font-extrabold">{activeToast.title}</span>
            </div>

            {activeToast.severity !== 'critical' && (
              <button
                type="button"
                onClick={() => dismissCurrentToast(false)}
                title={isAr ? 'إغلاق الإشعار' : 'Dismiss'}
                className="rounded-lg p-1 text-current/70 transition hover:bg-black/5 hover:text-current"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Card Body */}
          <div className="space-y-2.5 p-3.5 text-xs">
            <p className="leading-relaxed text-[#1F2933] dark:text-slate-200">
              {activeToast.summary}
            </p>

            {activeToast.signal && (
              <div className="space-y-2">
                {activeToast.signal.involvedItems && activeToast.signal.involvedItems.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {activeToast.signal.involvedItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-slate-200 bg-[#F7F9F8] px-2 py-0.5 text-[10px] font-bold text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}

                <div className="rounded-xl border border-slate-200/80 bg-[#F7F9F8] p-2.5 text-[11px] dark:border-slate-700 dark:bg-slate-800/70">
                  <span className="font-extrabold text-[#0F766E] dark:text-teal-400">
                    {isAr ? 'الإجراء الموصى به: ' : 'Recommended Action: '}
                  </span>
                  <span className="text-[#1F2933] dark:text-slate-200">
                    {isAr
                      ? activeToast.signal.recommendedActionAr
                      : activeToast.signal.recommendedActionEn}
                  </span>
                </div>

                {(activeToast.signal.safeAlternativeAr || activeToast.signal.safeAlternativeEn) && (
                  <button
                    type="button"
                    onClick={() => {
                      const alt = isAr
                        ? activeToast.signal!.safeAlternativeAr!
                        : activeToast.signal!.safeAlternativeEn!;
                      onSuggestAlternativeMed?.(alt);
                      expandInsightIntoChat(activeToast);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#067647]/30 bg-emerald-50/70 px-2.5 py-1 text-[10px] font-bold text-[#067647] transition hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {isAr ? 'البديل الآمن: ' : 'Safe Alternative: '}
                      {isAr
                        ? activeToast.signal.safeAlternativeAr
                        : activeToast.signal.safeAlternativeEn}
                    </span>
                  </button>
                )}

                {activeToast.severity === 'critical' && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#B42318]/25 bg-rose-50/70 px-2.5 py-2 dark:bg-rose-950/30">
                    <span className="text-[10px] font-bold text-[#B42318] dark:text-rose-300">
                      {isAr
                        ? 'يتطلب تأكيد الطبيب لطيّ الإنذار الحرج'
                        : 'Requires physician acknowledgment'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        handleAcknowledgeSignal(activeToast.signal!.id);
                        dismissCurrentToast(true);
                      }}
                      className="rounded-lg bg-[#B42318] px-2.5 py-1 text-[10px] font-extrabold text-white transition hover:bg-rose-800"
                    >
                      {isAr ? 'تأكيد الاطلاع ✓' : 'Acknowledge ✓'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeToast.type === 'differential' && activeToast.differentials && (
              <div className="space-y-1.5">
                {activeToast.differentials.slice(0, 3).map((diff) => (
                  <div
                    key={diff.condition}
                    className="rounded-xl border border-slate-200/80 bg-[#F7F9F8] px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-[#1F2933] dark:text-slate-100">
                        {diff.condition}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold ${
                          diff.probability === 'يجب استبعاده'
                            ? 'bg-rose-100 text-[#B42318]'
                            : diff.probability === 'مرتفع'
                              ? 'bg-emerald-100 text-[#067647]'
                              : 'bg-amber-100 text-[#B45309]'
                        }`}
                      >
                        {diff.probability}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#667085] dark:text-slate-400">
                      {diff.keySigns}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {activeToast.type === 'orders-advisor' && (
              <div className="space-y-1.5">
                {activeToast.recommendedLabs && activeToast.recommendedLabs.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {activeToast.recommendedLabs.slice(0, 4).map((lab) => {
                      const isAdded = addedQuickOrders.has(`lab:${lab}`);
                      return (
                        <button
                          key={lab}
                          type="button"
                          onClick={() => handleQuickAddOrder(lab, 'lab')}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                            isAdded
                              ? 'border-[#067647]/40 bg-emerald-50 text-[#067647]'
                              : 'border-slate-200 bg-[#F7F9F8] text-[#1F2933] hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {isAdded ? <Check className="h-2.5 w-2.5" /> : <span>+</span>}
                          <span>{lab}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeToast.recommendedRadiology &&
                  activeToast.recommendedRadiology.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {activeToast.recommendedRadiology.slice(0, 3).map((rad) => {
                        const isAdded = addedQuickOrders.has(`radiology:${rad}`);
                        return (
                          <button
                            key={rad}
                            type="button"
                            onClick={() => handleQuickAddOrder(rad, 'radiology')}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                              isAdded
                                ? 'border-[#067647]/40 bg-emerald-50 text-[#067647]'
                                : 'border-[#0F766E]/30 bg-[#E6F4F1]/70 text-[#0F766E] hover:border-[#0F766E] dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-300'
                            }`}
                          >
                            {isAdded ? <Check className="h-2.5 w-2.5" /> : <span>+</span>}
                            <span>{rad}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                {activeToast.recommendedHistopathology &&
                  activeToast.recommendedHistopathology.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickAddOrder(
                          activeToast.recommendedHistopathology![0],
                          'histopathology'
                        )
                      }
                      className="w-full rounded-lg border border-purple-200 bg-purple-50/70 px-2.5 py-1.5 text-start text-[10px] font-semibold text-purple-950 transition hover:bg-purple-100/70 dark:border-purple-800 dark:bg-purple-950/30 dark:text-purple-200"
                    >
                      <span className="font-extrabold">Histopathology: </span>
                      {activeToast.recommendedHistopathology[0]}
                    </button>
                  )}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
              <button
                type="button"
                onClick={() => expandInsightIntoChat(activeToast)}
                className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0F766E] transition hover:opacity-80 dark:text-teal-400"
              >
                <span>{isAr ? 'مناقشة في المساعد السريري' : 'Inspect in Assistant'}</span>
                {isAr ? (
                  <ChevronLeft className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>

              {activeToast.severity !== 'critical' && (
                <button
                  type="button"
                  onClick={() => dismissCurrentToast(false)}
                  className="text-[10px] font-semibold text-[#667085] hover:text-[#1F2933] dark:text-slate-400"
                >
                  {isAr ? 'تجاهل' : 'Dismiss'}
                </button>
              )}
            </div>
          </div>

          {activeToastDuration && !reducedMotion && (
            <div className="h-[3px] w-full bg-slate-100 dark:bg-slate-800">
              <div
                className="logos-progress-shrink h-full w-full"
                style={{
                  backgroundColor:
                    activeToast.severity === 'moderate' || activeToast.severity === 'high'
                      ? '#B45309'
                      : accentHex,
                  animationDuration: `${activeToastDuration}ms`,
                  animationPlayState: isToastHovered ? 'paused' : 'running',
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. Floating LOGOS Companion Orb-Bot Launcher Button                   */}
      {/* ===================================================================== */}
      {!isOpen && (
        <button
          type="button"
          onClick={openChatPanel}
          onMouseEnter={() => setIsLauncherHovered(true)}
          onMouseLeave={() => setIsLauncherHovered(false)}
          className={`group relative flex items-center gap-2.5 rounded-full border bg-[#FFFFFF]/95 px-3 py-2 text-xs font-extrabold text-[#1F2933] shadow-lg backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:shadow-xl dark:bg-[#111827]/95 dark:text-slate-100 ${
            unacknowledgedCriticalSignals.length > 0
              ? 'border-[#B42318]/60 ring-2 ring-[#B42318]/20'
              : warningSignals.length > 0
                ? 'border-[#B45309]/50'
                : 'border-[#A7C4BC]/70 dark:border-slate-700'
          }`}
        >
          <LogosCompanionOrb
            mood={orbMood}
            size="md"
            isHovered={isLauncherHovered}
            reducedMotion={reducedMotion}
            accentHex={accentHex}
          />

          <div className="flex flex-col items-start text-start">
            <span className="text-[11px] font-extrabold leading-tight">
              {isAr ? 'مساعد LOGOS السريري' : 'LOGOS Clinical Assistant'}
            </span>
            <span className="text-[9.5px] font-medium text-[#667085] dark:text-slate-400">
              {unacknowledgedCriticalSignals.length > 0
                ? isAr
                  ? `${unacknowledgedCriticalSignals.length} إنذار خطر حرج`
                  : `${unacknowledgedCriticalSignals.length} Critical Alert`
                : warningSignals.length > 0
                  ? isAr
                    ? `${warningSignals.length} تحذير سريري`
                    : `${warningSignals.length} Clinical Warning`
                  : isAnalyzingBackground
                    ? isAr
                      ? 'يحلل المعطيات...'
                      : 'Analyzing context...'
                    : isAr
                      ? 'جاهز للمساندة'
                      : 'Ready to assist'}
            </span>
          </div>

          {unacknowledgedCriticalSignals.length > 0 ? (
            <span className="rounded-full bg-[#B42318] px-2 py-0.5 text-[10px] font-extrabold text-white">
              {unacknowledgedCriticalSignals.length}
            </span>
          ) : warningSignals.length > 0 ? (
            <span className="rounded-full bg-[#B45309] px-2 py-0.5 text-[10px] font-extrabold text-white">
              {warningSignals.length}
            </span>
          ) : infoAndNoteSignals.length > 0 ? (
            <span className="rounded-full bg-[#E6F4F1] px-2 py-0.5 text-[10px] font-extrabold text-[#0F766E] dark:bg-teal-950 dark:text-teal-300">
              {infoAndNoteSignals.length}
            </span>
          ) : null}
        </button>
      )}

      {/* ===================================================================== */}
      {/* 3. Expanded LOGOS Clinical Assistant Panel                            */}
      {/* ===================================================================== */}
      {isOpen && (
        <div
          className={`flex h-[560px] w-[360px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#FFFFFF] shadow-2xl dark:border-slate-800 dark:bg-[#111827] sm:w-[430px] ${
            !reducedMotion ? (isPanelClosing ? 'logos-toast-out' : 'logos-toast-in') : ''
          }`}
        >
          {/* Header with Interactive Orb-Bot */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#F7F9F8] px-4 py-3 dark:border-slate-800 dark:bg-[#0B1220]">
            <div className="flex items-center gap-2.5">
              <LogosCompanionOrb
                mood={orbMood}
                size="md"
                reducedMotion={reducedMotion}
                accentHex={accentHex}
              />
              <div>
                <h3 className="text-xs font-extrabold text-[#1F2933] dark:text-slate-100">
                  LOGOS Clinical Assistant
                </h3>
                <p className="text-[10px] text-[#667085] dark:text-slate-400">
                  {isAr ? specialty.nameAr : specialty.nameEn} • v
                  {MEDICATION_SAFETY_ENGINE_VERSION}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setProactiveEnabled((v) => !v)}
                title={
                  proactiveEnabled
                    ? isAr
                      ? 'المراقبة التلقائية مفعّلة'
                      : 'Proactive monitoring ON'
                    : isAr
                      ? 'المراقبة التلقائية متوقفة'
                      : 'Proactive monitoring OFF'
                }
                className={`rounded-lg p-1.5 transition ${
                  proactiveEnabled
                    ? 'bg-[#E6F4F1] text-[#0F766E] dark:bg-teal-950 dark:text-teal-300'
                    : 'text-[#667085] hover:bg-slate-200/70 dark:text-slate-400'
                }`}
              >
                {proactiveEnabled ? (
                  <Bell className="h-3.5 w-3.5" />
                ) : (
                  <BellOff className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setMessages((prev) => (prev.length > 0 ? [prev[0]] : []))}
                title={isAr ? 'مسح المحادثة' : 'Clear chat'}
                className="rounded-lg p-1.5 text-[#667085] transition hover:bg-slate-200/70 hover:text-[#1F2933] dark:text-slate-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={closeChatPanel}
                title={isAr ? 'تصغير' : 'Minimize'}
                className="rounded-lg p-1.5 text-[#667085] transition hover:bg-slate-200/70 hover:text-[#1F2933] dark:text-slate-400"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Active Clinical Alerts & Signals Tray with Severity Filter Tabs */}
          {mergedSignals.length > 0 && (
            <div className="border-b border-slate-200 bg-[#F7F9F8]/80 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="mb-2 flex items-center gap-1 overflow-x-auto">
                {[
                  {
                    id: 'all' as SignalFilterTab,
                    label: isAr
                      ? `الكل (${mergedSignals.length})`
                      : `All (${mergedSignals.length})`,
                  },
                  {
                    id: 'critical' as SignalFilterTab,
                    label: isAr
                      ? `حرج (${mergedSignals.filter((s) => s.severity === 'critical').length})`
                      : `Critical (${mergedSignals.filter((s) => s.severity === 'critical').length})`,
                  },
                  {
                    id: 'warnings' as SignalFilterTab,
                    label: isAr
                      ? `تحذيرات (${warningSignals.length})`
                      : `Warnings (${warningSignals.length})`,
                  },
                  {
                    id: 'notes' as SignalFilterTab,
                    label: isAr
                      ? `ملاحظات (${infoAndNoteSignals.length})`
                      : `Notes (${infoAndNoteSignals.length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSignalFilter(tab.id)}
                    className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                      signalFilter === tab.id
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-white text-[#667085] hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
                {filteredSignals.map((sig) => {
                  const style = getSeverityBadgeStyle(sig.severity);
                  const Icon = style.Icon;
                  const isAck = Boolean(sig.acknowledgedAt);
                  return (
                    <div
                      key={sig.id}
                      className={`rounded-xl border p-2 text-[11px] transition ${style.card} ${
                        isAck ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded px-1.5 py-0.2 text-[9px] font-extrabold ${style.badge}`}
                              >
                                {style.label}
                              </span>
                              <span className="font-extrabold">
                                {isAr ? sig.titleAr : sig.titleEn}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[10px] leading-snug opacity-90">
                              {isAr ? sig.summaryAr : sig.summaryEn}
                            </p>
                            <p className="mt-0.5 text-[10px] font-bold">
                              {isAr ? 'الإجراء: ' : 'Action: '}
                              {isAr ? sig.recommendedActionAr : sig.recommendedActionEn}
                            </p>
                          </div>
                        </div>

                        {sig.requiresAcknowledgment && !isAck && (
                          <button
                            type="button"
                            onClick={() => setAcknowledgingId(sig.id)}
                            className="shrink-0 rounded-lg bg-[#B42318] px-2 py-1 text-[9.5px] font-extrabold text-white hover:bg-rose-800"
                          >
                            {isAr ? 'تأكيد' : 'Ack'}
                          </button>
                        )}
                        {isAck && (
                          <span className="shrink-0 rounded bg-emerald-600/15 px-1.5 py-0.5 text-[9px] font-bold text-[#067647] dark:text-emerald-300">
                            {isAr ? 'تم الاطلاع ✓' : 'Ack ✓'}
                          </span>
                        )}
                      </div>

                      {acknowledgingId === sig.id && (
                        <div className="mt-2 flex items-center gap-1.5 border-t border-current/15 pt-1.5">
                          <input
                            type="text"
                            value={ackNoteDraft}
                            onChange={(e) => setAckNoteDraft(e.target.value)}
                            placeholder={
                              isAr ? 'ملاحظة سريرية اختيارية...' : 'Optional clinical note...'
                            }
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => handleAcknowledgeSignal(sig.id, ackNoteDraft)}
                            className="rounded-lg bg-[#067647] px-2.5 py-1 text-[10px] font-bold text-white"
                          >
                            {isAr ? 'حفظ' : 'Save'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Clinical Prompts */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-[#F7F9F8] px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isLoading}
                onClick={() => handleSendMessage(prompt)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-[#FFFFFF] px-2.5 py-1 text-[10px] font-bold text-[#1F2933] transition hover:border-[#0F766E] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Sparkles className="h-2.5 w-2.5 text-[#0F766E] dark:text-teal-400" />
                <span>{prompt}</span>
              </button>
            ))}
          </div>

          {/* Chat Messages Area */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((msg) => {
              const isStreamingThis = msg.id === streamingMsgId;
              const displayedText = isStreamingThis
                ? msg.content.slice(0, streamingCharCount)
                : msg.content;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-start' : 'items-end'
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0F766E] text-white'
                        : 'border border-slate-200 bg-[#F7F9F8] text-[#1F2933] dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">
                      {displayedText}
                      {isStreamingThis && (
                        <span className="ms-0.5 inline-block h-3 w-1 animate-pulse rounded-sm bg-[#0F766E] align-middle" />
                      )}
                    </p>

                    {msg.role === 'assistant' &&
                      !isStreamingThis &&
                      msg.sources &&
                      msg.sources.length > 0 && (
                        <div className="mt-2.5 border-t border-slate-200/80 pt-2 dark:border-slate-700">
                          <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-[#667085] dark:text-slate-400">
                            <BookOpen className="h-3 w-3" />
                            <span>{isAr ? 'المراجع المعتمدة:' : 'Clinical References:'}</span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {msg.sources.map((src) => (
                              <span
                                key={src}
                                className="rounded-md border border-slate-200 bg-[#FFFFFF] px-1.5 py-0.5 text-[9px] font-semibold text-[#667085] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                              >
                                {src}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>

                  <span className="mt-1 px-1 text-[9px] text-[#667085] dark:text-slate-400">
                    {msg.timestamp}
                  </span>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex justify-end">
                <div className="flex items-center gap-2 rounded-2xl border border-[#A7C4BC]/60 bg-[#E6F4F1]/60 px-3.5 py-2.5 text-xs font-semibold text-[#0F766E] dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-300">
                  <LogosCompanionOrb
                    mood="thinking"
                    size="sm"
                    reducedMotion={reducedMotion}
                    accentHex={accentHex}
                  />
                  <span>
                    {isAr
                      ? 'جاري مراجعة البروتوكولات السريرية...'
                      : 'Reviewing clinical protocols...'}
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Mandatory Clinical Disclaimer Footer */}
          <div className="flex items-center gap-1.5 border-t border-slate-100 bg-[#F7F9F8] px-3 py-1.5 text-[10px] text-[#667085] dark:border-slate-800 dark:bg-[#0B1220] dark:text-slate-400">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
            <span>
              {isAr
                ? 'دعم قرار سريري — يرجى التحقق الطبي قبل الاعتماد'
                : 'Clinical decision support — verify before use'}
            </span>
          </div>

          {/* Text & Voice Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-1.5 border-t border-slate-200 bg-[#FFFFFF] p-2.5 dark:border-slate-800 dark:bg-[#111827]"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={
                isListening
                  ? isAr
                    ? 'إيقاف الإملاء الصوتي'
                    : 'Stop dictation'
                  : isAr
                    ? 'تحدث لطرح سؤالك'
                    : 'Voice input'
              }
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                isListening
                  ? 'border-[#B42318] bg-rose-50 text-[#B42318]'
                  : 'border-slate-200 bg-[#F7F9F8] text-[#667085] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isListening
                  ? isAr
                    ? 'جاري الاستماع لصوتك...'
                    : 'Listening...'
                  : isAr
                    ? 'اسأل عن تداخل دوائي، جرعة، أو علامات خطر...'
                    : 'Ask about drug safety, dose, or red flags...'
              }
              className="flex-1 rounded-xl border border-slate-200 bg-[#F7F9F8] px-3 py-2 text-xs text-[#1F2933] outline-none transition focus:border-[#0F766E] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              style={{ backgroundColor: accentHex }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white transition hover:opacity-95 disabled:opacity-40"
              aria-label={isAr ? 'إرسال' : 'Send'}
            >
              <Send className={`h-4 w-4 ${isAr ? 'rotate-180' : ''}`} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
