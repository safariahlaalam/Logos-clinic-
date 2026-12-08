// The copilot's six states. Pure and deterministic: the state comes from the
// rule engines first (the 11-point review, which runs the medication safety
// engine and the age-based vital ranges, and the rule-based changes across
// visits), and from AI suggestions only after that.

import type { PreRxReview } from '@/lib/clinical/pre-rx-review';
import type { SignificantChange } from '@/lib/clinical/visits';

export type CopilotState = 'neutral' | 'insight' | 'confirmation' | 'suggestion' | 'important_warning' | 'safety_alert';

export type CopilotTone = 'neutral' | 'info' | 'success' | 'accent' | 'warning' | 'critical';

export const COPILOT_STATE_META: Record<
  CopilotState,
  { ar: string; en: string; severityAr: string; severityEn: string; tone: CopilotTone; rank: number }
> = {
  safety_alert: { ar: 'تنبيه سلامة', en: 'Safety alert', severityAr: 'حرج', severityEn: 'Critical', tone: 'critical', rank: 6 },
  important_warning: { ar: 'تحذير مهم', en: 'Important warning', severityAr: 'مهم', severityEn: 'Important', tone: 'warning', rank: 5 },
  insight: { ar: 'ملاحظة', en: 'Insight', severityAr: 'للعلم', severityEn: 'Info', tone: 'info', rank: 4 },
  suggestion: { ar: 'اقتراح', en: 'Suggestion', severityAr: 'اختياري', severityEn: 'Optional', tone: 'accent', rank: 3 },
  confirmation: { ar: 'جاهز لتأكيدك', en: 'Ready for your confirmation', severityAr: 'تأكيد', severityEn: 'Confirm', tone: 'success', rank: 2 },
  neutral: { ar: 'هادئ', en: 'Neutral', severityAr: 'لا شيء', severityEn: 'None', tone: 'neutral', rank: 1 },
};

export interface CopilotReason {
  state: CopilotState;
  ar: string;
  en: string;
  source: 'rules' | 'ai';
}

export interface CopilotSignals {
  /** The 11-point review of the current draft, when there is one. */
  review?: PreRxReview | null;
  /** Rule-based changes for this patient, newest first. */
  changes?: SignificantChange[];
  /** AI suggestions waiting for the doctor (diagnoses, tests, alternatives). */
  aiSuggestions?: number;
  /** The draft has clinical content (complaint, diagnosis or prescription). */
  hasContent?: boolean;
}

export interface CopilotStatus {
  state: CopilotState;
  reasons: CopilotReason[];
}

/** Picks the highest state that applies; reasons are listed highest first. */
export function deriveCopilotState(s: CopilotSignals): CopilotStatus {
  const reasons: CopilotReason[] = [];
  // Documentation gaps ("complaint not written") belong to the finish-visit
  // review; the copilot only raises them when they are a safety matter (critical).
  const findings = (s.review?.findings ?? []).filter((f) => !f.id?.startsWith('point-') || f.tier === 'critical');
  for (const f of findings.filter((x) => x.tier === 'critical')) {
    reasons.push({ state: 'safety_alert', ar: f.titleAr, en: f.titleEn, source: 'rules' });
  }
  for (const f of findings.filter((x) => x.tier === 'important')) {
    reasons.push({ state: 'important_warning', ar: f.titleAr, en: f.titleEn, source: 'rules' });
  }
  for (const c of (s.changes ?? []).slice(0, 3)) {
    reasons.push({ state: c.severity === 'important' ? 'important_warning' : 'insight', ar: c.ar, en: c.en, source: 'rules' });
  }
  if ((s.aiSuggestions ?? 0) > 0) {
    const n = s.aiSuggestions!;
    reasons.push({ state: 'suggestion', ar: `${n} اقتراح من المساعد بانتظار قرارك`, en: `${n} copilot suggestion${n === 1 ? '' : 's'} waiting for you`, source: 'ai' });
  }
  const blocking = reasons.some((r) => r.state === 'safety_alert' || r.state === 'important_warning');
  if (s.hasContent && !blocking) {
    reasons.push({ state: 'confirmation', ar: 'لا ملاحظات حرجة أو مهمة: راجع ووقّع الزيارة', en: 'No critical or important findings: review and sign the visit', source: 'rules' });
  }
  reasons.sort((a, b) => COPILOT_STATE_META[b.state].rank - COPILOT_STATE_META[a.state].rank || (a.source === b.source ? 0 : a.source === 'rules' ? -1 : 1));
  return { state: reasons[0]?.state ?? 'neutral', reasons };
}
