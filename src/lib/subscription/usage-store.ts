// Server-only: this clinic's trial state and monthly AI / WhatsApp consumption.

import { DOCUMENTS, PersistentDocument } from '@/lib/persistence/document-store';
import type { FeatureId } from '@/lib/subscription/catalog';

export interface UsageCounter {
  requests: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
}

export interface MonthUsage {
  ai: UsageCounter;
  aiByFeature: Partial<Record<FeatureId, UsageCounter>>;
  /** Keyed "providerId/model". */
  aiByModel: Record<string, UsageCounter>;
  whatsappSent: number;
  whatsappFailed: number;
  /** Set when the usage alert for this month was raised (once per resource). */
  alertRaisedAt?: { ai?: string; whatsapp?: string };
  /** First time each usage level (80 / 90 / 100 %) was reached this month. */
  alertLevels?: { ai?: Partial<Record<'80' | '90' | '100', string>>; whatsapp?: Partial<Record<'80' | '90' | '100', string>> };
}

export interface SubscriptionState {
  trialStartedAt?: string;
  /** Keyed "YYYY-MM" (UTC); the last 24 months are kept. */
  months: Record<string, MonthUsage>;
}

const emptyCounter = (): UsageCounter => ({ requests: 0, failed: 0, inputTokens: 0, outputTokens: 0 });
const emptyMonth = (): MonthUsage => ({ ai: emptyCounter(), aiByFeature: {}, aiByModel: {}, whatsappSent: 0, whatsappFailed: 0 });

const g = globalThis as unknown as { __logosSubscriptionDoc?: PersistentDocument<SubscriptionState> };

const doc: PersistentDocument<SubscriptionState> =
  g.__logosSubscriptionDoc ??
  (g.__logosSubscriptionDoc = new PersistentDocument<SubscriptionState>({
    ref: DOCUMENTS.subscriptionState,
    initial: () => ({ months: {} }),
    normalize: (raw) => {
      const r = raw as Partial<SubscriptionState> | null;
      if (!r || typeof r !== 'object') return null;
      return {
        trialStartedAt: typeof r.trialStartedAt === 'string' ? r.trialStartedAt : undefined,
        months: r.months && typeof r.months === 'object' ? r.months : {},
      };
    },
  }));

/** Load before and save after each request (see withStores). */
export const subscriptionStateStore = {
  refresh: () => doc.refresh(),
  flush: () => doc.flush(),
};

export const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

export function getSubscriptionState(): SubscriptionState {
  return doc.get();
}

export function getMonthUsage(key = monthKey()): MonthUsage {
  const m = doc.get().months[key];
  return m ? { ...emptyMonth(), ...m } : emptyMonth();
}

function mutableMonth(key = monthKey()): MonthUsage {
  const s = doc.get();
  if (!s.months[key]) {
    s.months[key] = emptyMonth();
    const keys = Object.keys(s.months).sort();
    while (keys.length > 24) delete s.months[keys.shift()!];
  }
  const m = s.months[key];
  m.ai ??= emptyCounter();
  m.aiByFeature ??= {};
  m.aiByModel ??= {};
  m.whatsappSent ??= 0;
  m.whatsappFailed ??= 0;
  return m;
}

function add(c: UsageCounter, inputTokens: number, outputTokens: number, failed: boolean) {
  c.requests += 1;
  if (failed) c.failed += 1;
  c.inputTokens += inputTokens;
  c.outputTokens += outputTokens;
}

/** Records one provider call. Failed calls count as requests and as failures. */
export function recordAiUsage(e: { feature: FeatureId; providerId: string; model: string; inputTokens: number; outputTokens: number; failed: boolean }) {
  const m = mutableMonth();
  add(m.ai, e.inputTokens, e.outputTokens, e.failed);
  add((m.aiByFeature[e.feature] ??= emptyCounter()), e.inputTokens, e.outputTokens, e.failed);
  add((m.aiByModel[`${e.providerId}/${e.model}`] ??= emptyCounter()), e.inputTokens, e.outputTokens, e.failed);
  doc.markDirty();
}

export function recordWhatsAppUsage(e: { sent: number; failed?: number }) {
  const m = mutableMonth();
  m.whatsappSent += Math.max(0, e.sent);
  m.whatsappFailed += Math.max(0, e.failed ?? 0);
  doc.markDirty();
}

export function markUsageAlert(resource: 'ai' | 'whatsapp') {
  const m = mutableMonth();
  m.alertRaisedAt = { ...(m.alertRaisedAt ?? {}), [resource]: new Date().toISOString() };
  doc.markDirty();
}

/** Records the first time a usage level was reached this month (in-app alert history). */
export function markUsageLevel(resource: 'ai' | 'whatsapp', level: 80 | 90 | 100) {
  const m = mutableMonth();
  const levels = (m.alertLevels ??= {});
  const forRes = (levels[resource] ??= {});
  const k = String(level) as '80' | '90' | '100';
  if (forRes[k]) return;
  forRes[k] = new Date().toISOString();
  if (!m.alertRaisedAt?.[resource]) m.alertRaisedAt = { ...(m.alertRaisedAt ?? {}), [resource]: forRes[k] };
  doc.markDirty();
}

/** Starts the free trial once per installation. Returns the start time (existing or new). */
export function startTrialOnce(): { startedAt: string; alreadyStarted: boolean } {
  const s = doc.get();
  if (s.trialStartedAt) return { startedAt: s.trialStartedAt, alreadyStarted: true };
  s.trialStartedAt = new Date().toISOString();
  doc.markDirty();
  return { startedAt: s.trialStartedAt, alreadyStarted: false };
}
