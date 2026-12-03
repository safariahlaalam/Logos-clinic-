'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Plus,
  RefreshCw,
  Trash2,
  ChevronUp,
  ChevronDown,
  Stethoscope,
  FlaskConical,
  Pill,
  Zap,
  HeartHandshake,
} from 'lucide-react';
import {
  ClinicalSignal,
  DiagnosticOrderItem,
  PatientRecord,
  PrescriptionItem,
  SpecialtyId,
} from '@/types/logos';
import {
  evaluateClinicalSafety,
  MedicationSafetyInput,
} from '@/lib/clinicalSafetyEngine';
import { getSpecialtyConfig, getSpecialtySuggestions } from '@/data/specialties';

export interface DynamicClinicalCopilotProps {
  specialtyId: SpecialtyId;
  patient?: PatientRecord | null;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  examinationFindings: string;
  diagnosis: string;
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
  prescriptions: PrescriptionItem[];
  diagnostics: DiagnosticOrderItem[];
  onApplyDiagnosis: (dx: string) => void;
  onAddDiagnostic: (order: Omit<DiagnosticOrderItem, 'id'>) => void;
  onAddMedication: (med: Omit<PrescriptionItem, 'id'>) => void;
  onReplaceMedication: (
    targetDrugName: string,
    replacement: Omit<PrescriptionItem, 'id'>
  ) => void;
  onRemoveMedication: (targetDrugName: string) => void;
  onAcknowledgeSignal?: (signal: ClinicalSignal, reason?: string) => void;
}

type CopilotMood = 'happy' | 'thinking' | 'caution' | 'alert';

/**
 * Cute Animated Robot Avatar whose facial expression, antenna glow, and motion
 * react dynamically to real-time clinical safety & diagnostic state.
 */
function CuteBotAvatar({ mood }: { mood: CopilotMood }) {
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 160);
    }, 3800);
    return () => clearInterval(timer);
  }, []);

  const palette =
    mood === 'alert'
      ? {
          ring: 'from-rose-500 to-red-600',
          antenna: '#fecaca',
          eye: '#fda4af',
          anim: 'animate-copilot-danger-pulse',
        }
      : mood === 'caution'
      ? {
          ring: 'from-amber-500 to-orange-600',
          antenna: '#fde68a',
          eye: '#fcd34d',
          anim: 'animate-copilot-breathe',
        }
      : mood === 'thinking'
      ? {
          ring: 'from-indigo-500 to-teal-600',
          antenna: '#99f6e4',
          eye: '#5eead4',
          anim: 'animate-copilot-wave',
        }
      : {
          ring: 'from-teal-500 to-emerald-600',
          antenna: '#a7f3d0',
          eye: '#5eead4',
          anim: 'animate-copilot-breathe',
        };

  return (
    <div
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${palette.ring} p-1.5 text-white shadow-copilot-orb ${palette.anim}`}
    >
      <svg
        viewBox="0 0 64 64"
        className="h-full w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Antenna */}
        <line
          x1="32"
          y1="6"
          x2="32"
          y2="14"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="32" cy="5" r="3.5" fill={palette.antenna} />

        {/* Ears */}
        <rect x="6" y="26" width="5" height="14" rx="2.5" fill="white" fillOpacity="0.85" />
        <rect x="53" y="26" width="5" height="14" rx="2.5" fill="white" fillOpacity="0.85" />

        {/* Head Shell */}
        <rect
          x="11"
          y="14"
          width="42"
          height="38"
          rx="13"
          fill="white"
          fillOpacity="0.96"
        />

        {/* Visor Screen */}
        <rect x="16" y="20" width="32" height="24" rx="8" fill="#0f172a" />

        {/* Eyes */}
        {mood === 'alert' ? (
          <>
            <path
              d="M21 27L27 31M27 27L21 31"
              stroke={palette.eye}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M37 27L43 31M43 27L37 31"
              stroke={palette.eye}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </>
        ) : blink ? (
          <>
            <line x1="21" y1="29" x2="27" y2="29" stroke={palette.eye} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="37" y1="29" x2="43" y2="29" stroke={palette.eye} strokeWidth="2.5" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="24" cy="29" r="3" fill={palette.eye} />
            <circle cx="40" cy="29" r="3" fill={palette.eye} />
            <circle cx="25" cy="28" r="1" fill="white" />
            <circle cx="41" cy="28" r="1" fill="white" />
          </>
        )}

        {/* Cute Mouth Expression */}
        {mood === 'alert' ? (
          <path
            d="M26 38C28 35 36 35 38 38"
            stroke="#fb7185"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        ) : mood === 'caution' ? (
          <line
            x1="27"
            y1="37"
            x2="37"
            y2="37"
            stroke="#fbbf24"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M26 35.5C28.2 38.8 35.8 38.8 38 35.5"
            stroke="#5eead4"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
  );
}

/**
 * Parse a safe alternative string like "Paracetamol 500 mg" or "Azithromycin 500 mg"
 * into a structured PrescriptionItem draft so the doctor can fix Rx in one click.
 */
function buildReplacementPrescription(
  altText: string
): Omit<PrescriptionItem, 'id'> {
  const doseMatch = altText.match(/(\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml|IU))/i);
  const dosage = doseMatch ? doseMatch[1] : '500 mg';
  return {
    drugName: altText,
    genericName: altText.split(/\d/)[0]?.trim() || altText,
    dosage,
    frequency: 'BID (q12h)',
    duration: '5 days',
    instructions: 'بديل آمن مقترح تلقائياً بواسطة مساعد LOGOS الذكي',
    route: 'oral',
  };
}

export type LogosOrbMood = CopilotMood | 'idle' | 'critical' | 'safe' | 'warning' | 'insight';

/** Compact animated companion orb (used in workspace toolbars). */
export function LogosCompanionOrb({
  mood = 'happy',
  size = 'md',
}: {
  mood?: LogosOrbMood;
  size?: 'sm' | 'md' | 'lg';
  reducedMotion?: boolean;
  accentHex?: string;
}) {
  const mapped: CopilotMood =
    mood === 'critical' ? 'alert'
    : mood === 'warning' ? 'caution'
    : mood === 'insight' ? 'thinking'
    : mood === 'idle' || mood === 'safe' ? 'happy'
    : (mood as CopilotMood);
  const scale = size === 'sm' ? 'scale-[0.6]' : size === 'lg' ? 'scale-125' : '';
  return (
    <span className={`inline-flex origin-center ${scale}`} aria-hidden="true">
      <CuteBotAvatar mood={mapped} />
    </span>
  );
}

export default function DynamicClinicalCopilot({
  specialtyId,
  patient,
  chiefComplaint,
  historyOfPresentIllness,
  examinationFindings,
  diagnosis,
  vitalSigns,
  prescriptions,
  diagnostics,
  onApplyDiagnosis,
  onAddDiagnostic,
  onAddMedication,
  onReplaceMedication,
  onRemoveMedication,
  onAcknowledgeSignal,
}: DynamicClinicalCopilotProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'safety' | 'ddx' | 'orders'>('safety');
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [isTypingPulse, setIsTypingPulse] = useState(false);

  const specialty = useMemo(() => getSpecialtyConfig(specialtyId), [specialtyId]);

  // Brief lively "thinking" animation whenever clinical notes or Rx change
  useEffect(() => {
    const combinedLen =
      chiefComplaint.length +
      historyOfPresentIllness.length +
      examinationFindings.length +
      diagnosis.length +
      prescriptions.length;
    if (combinedLen === 0) return;

    setIsTypingPulse(true);
    const t = setTimeout(() => setIsTypingPulse(false), 550);
    return () => clearTimeout(t);
  }, [
    chiefComplaint,
    historyOfPresentIllness,
    examinationFindings,
    diagnosis,
    prescriptions.length,
  ]);

  // 1. Real-Time Clinical Safety & Rx Evaluation
  const safetySignals = useMemo<ClinicalSignal[]>(() => {
    const medInputs: MedicationSafetyInput[] = prescriptions.map((p) => ({
      id: p.id,
      drugName: p.drugName,
      genericName: p.genericName,
      brandName: p.brandName,
      dosage: p.dosage,
      dosageValue: p.dosageValue,
      dosageUnit: p.dosageUnit,
      frequency: p.frequency,
      duration: p.duration,
      instructions: p.instructions,
    }));

    const weightKg =
      patient?.latestWeightKg ||
      (vitalSigns?.weight ? parseFloat(vitalSigns.weight) : undefined);

    const ageYears =
      patient?.age !== undefined
        ? patient.ageUnit === 'months'
          ? patient.age / 12
          : patient.age
        : undefined;

    const baseSignals = evaluateClinicalSafety({
      specialty,
      patientName: patient?.fullName,
      patientAgeYears: ageYears,
      patientWeightKg: Number.isFinite(weightKg) ? weightKg : undefined,
      patientGender: patient?.gender,
      isPregnant: patient?.isPregnant,
      isBreastfeeding: patient?.isBreastfeeding,
      patientEgfr: patient?.latestEgfr,
      hasHepaticImpairment: patient?.hasHepaticImpairment,
      allergiesText: (patient?.allergies || []).join(', '),
      chronicDiseases: patient?.chronicDiseases || [],
      chronicHomeMedications: patient?.currentMedications || [],
      chiefComplaint,
      historyOfPresentIllness,
      examNotes: examinationFindings,
      currentDiagnosis: diagnosis,
      currentMedications: medInputs,
      vitalSigns,
    });

    // Also evaluate specialty-specific red flag keywords
    const combinedText =
      `${chiefComplaint} ${historyOfPresentIllness} ${examinationFindings} ${diagnosis}`.toLowerCase();
    const redFlagSignals: ClinicalSignal[] = [];

    if (combinedText.trim().length >= 3 && specialty.redFlags?.length) {
      specialty.redFlags.forEach((rf, idx) => {
        if (rf.keywords.some((kw) => combinedText.includes(kw.toLowerCase()))) {
          redFlagSignals.push({
            id: `spec-rf-${specialty.id}-${idx}`,
            domain: 'vital_red_flag',
            severity: 'critical',
            titleAr: rf.alertAr,
            titleEn: rf.alertEn,
            detailAr: rf.actionAr,
            detailEn: rf.actionEn,
          });
        }
      });
    }

    // Duplicate therapy detector in current prescription
    const seenGenerics = new Map<string, string>();
    prescriptions.forEach((item) => {
      const key = (item.genericName || item.drugName.split(/\d/)[0] || '')
        .trim()
        .toLowerCase();
      if (key.length >= 4) {
        if (seenGenerics.has(key)) {
          redFlagSignals.push({
            id: `dup-therapy-${key}`,
            domain: 'medication_dose',
            severity: 'high',
            titleAr: `تكرار علاجي محتمل: ${item.drugName}`,
            titleEn: `Duplicate Therapy Detected: ${item.drugName}`,
            detailAr: `يوجد دواءان في الوصفة ينتميان لنفس المادة الفعالة (${key})؛ يُرجى المراجعة لتجنب التسمم الجرعي.`,
            detailEn: `Two prescribed items share the same active moiety (${key}).`,
            involvedItems: [item.drugName],
          });
        } else {
          seenGenerics.set(key, item.drugName);
        }
      }
    });

    return [...redFlagSignals, ...baseSignals].filter(
      (s) => !dismissedIds.includes(s.id)
    );
  }, [
    specialty,
    patient,
    chiefComplaint,
    historyOfPresentIllness,
    examinationFindings,
    diagnosis,
    vitalSigns,
    prescriptions,
    dismissedIds,
  ]);

  // Auto-switch to safety tab when a critical or high alert appears
  useEffect(() => {
    const hasHighAlert = safetySignals.some(
      (s) => s.severity === 'critical' || s.severity === 'high'
    );
    if (hasHighAlert) {
      setActiveTab('safety');
      setIsExpanded(true);
    }
  }, [safetySignals]);

  // 2. Live Differential Diagnosis (DDx) Suggestions from clinical notes
  const suggestedDiagnoses = useMemo(() => {
    const query = `${chiefComplaint} ${examinationFindings}`.trim();
    const allDx = getSpecialtySuggestions(specialtyId, 'diagnosis', '');
    if (!query) return allDx.slice(0, 4);

    const tokens = query
      .toLowerCase()
      .split(/[\s,،.;/]+/)
      .filter((t) => t.length >= 3);

    const scored = allDx.map((item) => {
      const hay = `${item.value} ${item.labelAr || ''} ${item.labelEn || ''}`.toLowerCase();
      let score = item.priority || 50;
      tokens.forEach((tok) => {
        if (hay.includes(tok)) score += 35;
      });
      return { item, score };
    });

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((s) => s.item);
  }, [specialtyId, chiefComplaint, examinationFindings]);

  // 3. Smart Suggested Labs, Imaging & Medications
  const suggestedOrders = useMemo(() => {
    const signalOrders = safetySignals.flatMap((s) => s.suggestedOrders || []);
    const specOrders = (specialty.commonDiagnostics || []).slice(0, 5);

    const merged: Array<{
      name: string;
      type: 'lab' | 'radiology' | 'pathology';
      urgency: 'routine' | 'urgent';
    }> = [];
    const seen = new Set<string>();

    signalOrders.forEach((o) => {
      const key = o.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push({
          name: o.name,
          type: o.category === 'histopathology' ? 'pathology' : o.category,
          urgency: 'urgent',
        });
      }
    });

    specOrders.forEach((o) => {
      const key = o.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push({
          name: o.name,
          type: o.type,
          urgency: o.urgency || 'routine',
        });
      }
    });

    return merged.slice(0, 6);
  }, [safetySignals, specialty]);

  const suggestedMeds = useMemo(() => {
    return (specialty.commonMedications || []).slice(0, 4);
  }, [specialty]);

  // Determine Cute Bot Mood & Contextual Speech Bubble
  const criticalCount = safetySignals.filter(
    (s) => s.severity === 'critical' || s.severity === 'high'
  ).length;
  const cautionCount = safetySignals.filter(
    (s) => s.severity === 'caution' || s.severity === 'info'
  ).length;

  const mood: CopilotMood =
    criticalCount > 0
      ? 'alert'
      : cautionCount > 0
      ? 'caution'
      : isTypingPulse
      ? 'thinking'
      : 'happy';

  const statusBubbleText = useMemo(() => {
    if (criticalCount > 0) {
      return `انتباه دكتور! رصدتُ ${criticalCount} تنبيه سريري/دوائي مهم يحتاج مراجعتك الفورية.`;
    }
    if (cautionCount > 0) {
      return `أتابع معك الحالة بدقة — لديّ ${cautionCount} ملاحظة إرشادية وفحوصات مقترحة.`;
    }
    if (chiefComplaint.trim() || diagnosis.trim()) {
      return `ممتاز! حلّلتُ معطيات (${specialty.nameAr}) وجهّزتُ لك التشخيصات التفريقية وخطة العلاج.`;
    }
    return `أهلاً دكتور! أنا مساعدك الذكي LOGOS — ابدأ بكتابة الشكوى أو الوصفة وسأراقب التداخلات والجرعات لحظياً.`;
  }, [criticalCount, cautionCount, chiefComplaint, diagnosis, specialty.nameAr]);

  const findMatchingPrescribedDrug = (signal: ClinicalSignal): string | null => {
    if (!signal.involvedItems?.length || prescriptions.length === 0) return null;
    for (const item of signal.involvedItems) {
      const lower = item.toLowerCase();
      const found = prescriptions.find(
        (p) =>
          p.drugName.toLowerCase().includes(lower) ||
          lower.includes(p.drugName.toLowerCase()) ||
          (p.genericName && p.genericName.toLowerCase().includes(lower))
      );
      if (found) return found.drugName;
    }
    return null;
  };

  return (
    <div
      data-copilot-bot
      className={`overflow-hidden rounded-2xl border transition-all duration-200 shadow-clinical ${
        mood === 'alert'
          ? 'border-rose-500/50 bg-rose-500/[0.04]'
          : mood === 'caution'
          ? 'border-amber-500/40 bg-amber-500/[0.03]'
          : 'border-teal-600/30 bg-clinic-card'
      }`}
    >
      {/* Cute Bot Header & Live Speech Bubble */}
      <div className="flex items-start justify-between gap-3 p-3.5">
        <div className="flex items-start gap-3">
          <CuteBotAvatar mood={mood} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-clinic-ink">
                مساعد LOGOS السريري الذكي
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-600/15 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                <Zap className="h-2.5 w-2.5" />
                <span>تفاعل حيّ</span>
              </span>
              {criticalCount > 0 && (
                <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  {criticalCount} تنبيه حرج
                </span>
              )}
            </div>

            {/* Speech Bubble */}
            <div className="mt-1.5 rounded-xl rounded-tr-sm border border-clinic-border bg-clinic-subtle/80 px-3 py-2 text-xs leading-relaxed text-clinic-ink">
              {statusBubbleText}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="rounded-lg border border-clinic-border bg-clinic-subtle p-1.5 text-clinic-secondary transition hover:text-clinic-ink"
          title={isExpanded ? 'تصغير المساعد' : 'توسيع المساعد'}
        >
          {isExpanded ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Expandable Interactive Clinical Body */}
      {isExpanded && (
        <div className="border-t border-clinic-border bg-clinic-card/90 p-3.5 space-y-3">
          {/* Navigation Pills */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-clinic-subtle p-1">
            <button
              type="button"
              onClick={() => setActiveTab('safety')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                activeTab === 'safety'
                  ? 'bg-clinic-card text-clinic-ink shadow-sm'
                  : 'text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              <ShieldAlert
                className={`h-3.5 w-3.5 ${
                  criticalCount > 0 ? 'text-rose-600' : 'text-teal-600'
                }`}
              />
              <span>الأمان والوصفة ({safetySignals.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('ddx')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                activeTab === 'ddx'
                  ? 'bg-clinic-card text-clinic-ink shadow-sm'
                  : 'text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              <Stethoscope className="h-3.5 w-3.5 text-indigo-500" />
              <span>التشخيص التفريقي ({suggestedDiagnoses.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                activeTab === 'orders'
                  ? 'bg-clinic-card text-clinic-ink shadow-sm'
                  : 'text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5 text-amber-500" />
              <span>فحوصات وعلاج</span>
            </button>
          </div>

          {/* TAB 1: Real-Time Rx & Safety Guardrails with One-Click Auto-Fix */}
          {activeTab === 'safety' && (
            <div className="space-y-2.5">
              {safetySignals.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <div className="font-bold">
                      الوصفة والعلامات الحيوية آمنة ومتوافقة
                    </div>
                    <div className="text-[11px] opacity-85">
                      لا توجد تداخلات دوائية (DDI)، تعارضات تحسس، أو تجاوز للجرعات القصوى.
                    </div>
                  </div>
                </div>
              ) : (
                safetySignals.map((signal) => {
                  const isCrit =
                    signal.severity === 'critical' || signal.severity === 'high';
                  const matchedDrug = findMatchingPrescribedDrug(signal);

                  return (
                    <div
                      key={signal.id}
                      className={`rounded-xl border p-3 text-xs space-y-2 ${
                        isCrit
                          ? 'border-rose-500/40 bg-rose-500/10'
                          : 'border-amber-500/40 bg-amber-500/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <AlertTriangle
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isCrit ? 'text-rose-600' : 'text-amber-600'
                            }`}
                          />
                          <div>
                            <div className="font-extrabold text-clinic-ink">
                              {signal.titleAr}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-clinic-secondary">
                              {signal.detailAr}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Direct Interactive Rx Correction Buttons */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {signal.safeAlternative && matchedDrug && (
                          <button
                            type="button"
                            onClick={() =>
                              onReplaceMedication(
                                matchedDrug,
                                buildReplacementPrescription(signal.safeAlternative!)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm transition hover:bg-emerald-700"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>
                              تصحيح تلقائي إلى: {signal.safeAlternative}
                            </span>
                          </button>
                        )}

                        {matchedDrug && (
                          <button
                            type="button"
                            onClick={() => onRemoveMedication(matchedDrug)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-clinic-card px-2.5 py-1 text-[11px] font-bold text-rose-600 transition hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>حذف {matchedDrug} من الوصفة</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setDismissedIds((prev) => [...prev, signal.id]);
                            onAcknowledgeSignal?.(
                              signal,
                              'تمت المراجعة السريرية من قِبل الطبيب'
                            );
                          }}
                          className="rounded-lg border border-clinic-border bg-clinic-card px-2.5 py-1 text-[11px] font-semibold text-clinic-secondary transition hover:text-clinic-ink"
                        >
                          تجاوز مع التوثيق
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: Live Differential Diagnosis (DDx) */}
          {activeTab === 'ddx' && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-clinic-secondary">
                انقر لاعتماد التشخيص في السجل فوراً:
              </div>
              {suggestedDiagnoses.map((dxItem) => {
                const isAlreadySelected =
                  diagnosis.trim().toLowerCase() ===
                  dxItem.value.trim().toLowerCase();
                return (
                  <button
                    key={dxItem.id}
                    type="button"
                    onClick={() => onApplyDiagnosis(dxItem.value)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs transition ${
                      isAlreadySelected
                        ? 'border-teal-600 bg-teal-600/15 font-bold text-clinic-ink'
                        : 'border-clinic-border bg-clinic-subtle/60 text-clinic-ink hover:border-teal-600/40 hover:bg-teal-600/5'
                    }`}
                  >
                    <span className="truncate">{dxItem.value}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-600/15 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                      <Plus className="h-3 w-3" />
                      <span>اعتماد</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 3: One-Tap Recommended Diagnostics & Specialty Medications */}
          {activeTab === 'orders' && (
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-clinic-ink">
                  <FlaskConical className="h-3.5 w-3.5 text-amber-500" />
                  <span>فحوصات مخبرية وشعاعية مقترحة</span>
                </div>
                <div className="space-y-1.5">
                  {suggestedOrders.map((ord, idx) => {
                    const exists = diagnostics.some(
                      (d) => d.name.toLowerCase() === ord.name.toLowerCase()
                    );
                    return (
                      <button
                        key={`ord-${idx}`}
                        type="button"
                        disabled={exists}
                        onClick={() =>
                          onAddDiagnostic({
                            type: ord.type,
                            name: ord.name,
                            urgency: ord.urgency,
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/60 px-3 py-1.5 text-right text-xs transition hover:border-teal-600/40 disabled:opacity-50"
                      >
                        <span className="truncate font-medium text-clinic-ink">
                          {ord.name}
                        </span>
                        <span className="shrink-0 rounded bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                          {exists ? 'مُضاف ✓' : '+ طلب'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-clinic-ink">
                  <Pill className="h-3.5 w-3.5 text-teal-600" />
                  <span>بروتوكول علاج {specialty.nameAr}</span>
                </div>
                <div className="space-y-1.5">
                  {suggestedMeds.map((med, idx) => {
                    const exists = prescriptions.some(
                      (p) =>
                        p.drugName.toLowerCase() === med.drugName.toLowerCase()
                    );
                    return (
                      <button
                        key={`med-${idx}`}
                        type="button"
                        disabled={exists}
                        onClick={() =>
                          onAddMedication({
                            drugName: med.drugName,
                            genericName: med.genericName,
                            dosage: med.dosage,
                            frequency: med.frequency,
                            duration: med.duration,
                            instructions: med.instructions,
                            route: med.route || 'oral',
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/60 px-3 py-1.5 text-right text-xs transition hover:border-teal-600/40 disabled:opacity-50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-clinic-ink">
                            {med.drugName}
                          </div>
                          <div className="truncate text-[10px] text-clinic-secondary">
                            {med.dosage} • {med.frequency} • {med.duration}
                          </div>
                        </div>
                        <span className="shrink-0 rounded bg-teal-600/15 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                          {exists ? 'بالوصفة ✓' : '+ وصفة'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Patient Safety Context Strip */}
          {patient && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-clinic-border pt-2 text-[10px] text-clinic-secondary">
              <HeartHandshake className="h-3.5 w-3.5 text-teal-600" />
              <span>ملف المراقبة النشط:</span>
              {patient.allergies?.length > 0 && (
                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-bold text-rose-600">
                  تحسس: {patient.allergies.join('، ')}
                </span>
              )}
              {patient.isPregnant && (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-bold text-amber-700 dark:text-amber-300">
                  حامل (Pregnancy Guard)
                </span>
              )}
              {patient.latestEgfr !== undefined && (
                <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-bold text-sky-700 dark:text-sky-300">
                  eGFR: {patient.latestEgfr}
                </span>
              )}
              {!patient.allergies?.length &&
                !patient.isPregnant &&
                patient.latestEgfr === undefined && (
                  <span>لا توجد موانع خاصة مسجلة</span>
                )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
