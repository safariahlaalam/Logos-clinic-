// How many LOGOS Units each operation costs. Internal (owner-only): clinics see
// units, never tokens, models or provider prices. Deterministic — no estimates by AI.
//
// AI:  charge = base + ceil(totalTokens / 1000 * per1kTokens)
//      The reservation is the most a call can cost: prompt size + the routing
//      rule's max output tokens, so a settled charge never exceeds what was held.
// WhatsApp: only Meta template messages are billable. Free-form replies inside
//      the 24-hour customer-service window are free and are not charged.

import type { FeatureId } from '@/lib/subscription/catalog';

export interface AiUnitRate {
  base: number;
  per1kTokens: number;
}

export const DEFAULT_AI_UNIT_RATES: Partial<Record<FeatureId, AiUnitRate>> & { default: AiUnitRate } = {
  ai_autotyping: { base: 1, per1kTokens: 0 },
  ai_clinical_copilot: { base: 2, per1kTokens: 1 },
  ai_voice_documentation: { base: 3, per1kTokens: 1 },
  default: { base: 2, per1kTokens: 1 },
};

export type WhatsAppTemplateCategory = 'utility' | 'marketing' | 'authentication';

export const DEFAULT_WHATSAPP_TEMPLATE_UNITS: Record<WhatsAppTemplateCategory, number> = {
  utility: 1,
  authentication: 1,
  marketing: 2,
};

/**
 * Rates in force: the defaults above, overlaid with the owner's rows from
 * logos_unit_rates (kind 'ai': task = feature id or 'default'; kind 'whatsapp':
 * task = template category, unitsPerUse = units per message).
 */
export interface RateTable {
  ai: Record<string, AiUnitRate>;
  whatsapp: Record<string, number>;
}

export const DEFAULT_RATE_TABLE: RateTable = {
  ai: { ...DEFAULT_AI_UNIT_RATES } as Record<string, AiUnitRate>,
  whatsapp: { ...DEFAULT_WHATSAPP_TEMPLATE_UNITS },
};

export function rateTableFromRows(rows: Array<{ kind: string; task: string; unitsPerUse: number; per1kTokens: number }>): RateTable {
  const table: RateTable = { ai: { ...DEFAULT_RATE_TABLE.ai }, whatsapp: { ...DEFAULT_RATE_TABLE.whatsapp } };
  for (const r of rows) {
    const base = Number(r.unitsPerUse);
    const per1k = Number(r.per1kTokens);
    if (!Number.isFinite(base) || base < 0 || !Number.isFinite(per1k) || per1k < 0) continue;
    if (r.kind === 'ai') table.ai[r.task] = { base, per1kTokens: per1k };
    else if (r.kind === 'whatsapp') table.whatsapp[r.task] = base;
  }
  return table;
}

/** Rough token count for a prompt (≈3 characters per token for mixed Arabic/English). */
export function estimatePromptTokens(...parts: string[]): number {
  const chars = parts.reduce((n, p) => n + (p?.length ?? 0), 0);
  return Math.ceil(chars / 3);
}

function rateFor(feature: FeatureId | undefined, table: RateTable): AiUnitRate {
  return (feature && table.ai[feature]) || table.ai.default || DEFAULT_AI_UNIT_RATES.default;
}

/** charge = ceil(base + tokens / 1000 * per1k). Never negative. */
export function aiUnitsForTokens(feature: FeatureId | undefined, totalTokens: number, table: RateTable = DEFAULT_RATE_TABLE): number {
  const r = rateFor(feature, table);
  const tokens = Math.max(0, Math.round(totalTokens || 0));
  return Math.max(0, Math.ceil(r.base + (tokens / 1000) * r.per1kTokens - 1e-9));
}

/** Units to hold before the call: the highest charge it could produce. */
export function aiReserveUnits(
  feature: FeatureId | undefined,
  promptTokens: number,
  maxOutputTokens: number,
  table: RateTable = DEFAULT_RATE_TABLE
): number {
  return aiUnitsForTokens(feature, Math.max(0, promptTokens) + Math.max(0, maxOutputTokens), table);
}

export function whatsappTemplateUnits(category: WhatsAppTemplateCategory = 'utility', table: RateTable = DEFAULT_RATE_TABLE): number {
  const u = table.whatsapp[category] ?? table.whatsapp.utility ?? DEFAULT_WHATSAPP_TEMPLATE_UNITS.utility;
  return Math.max(0, Math.ceil(u - 1e-9));
}

/**
 * Usage alert level for a balance: 80 / 90 / 100 (% of the monthly allowance used), or 0.
 * 100 means nothing is left. With no monthly allowance only exhaustion (100) is reported.
 */
export function usageAlertLevel(available: number, monthlyAllowance: number): 0 | 80 | 90 | 100 {
  if (available <= 0) return 100;
  if (monthlyAllowance <= 0) return 0;
  const usedPct = (1 - available / monthlyAllowance) * 100;
  if (usedPct >= 90) return 90;
  if (usedPct >= 80) return 80;
  return 0;
}
