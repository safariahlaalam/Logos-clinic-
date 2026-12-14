// Server-only: resolves this clinic's active plan and enforces feature + quota rules.
// Routes must call requireFeature() BEFORE doing protected work; hiding UI is not enough.

import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { isHostedReadOnly } from '@/lib/persistence/hosting';
import type { SubscriptionPlanId } from '@/types/logos';
import {
  FEATURES,
  PLAN_ORDER,
  clinicPricingView,
  featuresForPlan,
  planHasFeature,
  quotaForPlan,
  type EntitlementPlanId,
  type FeatureId,
  type PlanQuota,
  type PricingConfig,
} from '@/lib/subscription/catalog';
import { getHostedActivation, getPricingConfig } from '@/lib/super-admin-store';
import { getMonthUsage, getSubscriptionState, markUsageAlert, monthKey } from '@/lib/subscription/usage-store';
import { walletModeEnabled } from '@/lib/wallet/mode';
import { clinicHome } from '@/lib/persistence/home';

const LICENSE_STORE_PATH = path.join(clinicHome(), 'data', 'license-state.json');

export type SubscriptionStatus = 'active' | 'trial' | 'trial_expired' | 'expired' | 'none';

export interface ResolvedSubscription {
  status: SubscriptionStatus;
  /** null when nothing is active: only the activation screen is usable. */
  planId: EntitlementPlanId | null;
  expiresAt?: string;
  trialStartedAt?: string;
  trialDaysLeft?: number;
  quota: PlanQuota;
  pricing: PricingConfig;
}

function readActivatedLicense(): { tier: string; expiresAt: string } | null {
  try {
    const raw = JSON.parse(fs.readFileSync(LICENSE_STORE_PATH, 'utf8')) as { tier?: unknown; expiresAt?: unknown };
    if (typeof raw.tier !== 'string' || typeof raw.expiresAt !== 'string') return null;
    return { tier: raw.tier, expiresAt: raw.expiresAt };
  } catch {
    // Hosted copy: the activation is kept in the owner store (loaded with superAdminStore).
    if (!isHostedReadOnly()) return null;
    const hosted = getHostedActivation();
    return hosted ? { tier: hosted.tier, expiresAt: hosted.expiresAt } : null;
  }
}

/** Requires subscriptionStateStore and superAdminStore to be loaded (withStores). */
export function resolveSubscription(now = Date.now()): ResolvedSubscription {
  const pricing = getPricingConfig();
  const noQuota: PlanQuota = { monthlyAiRequests: 0, monthlyAiTokens: 0, monthlyWhatsAppMessages: 0 };
  const lic = readActivatedLicense();
  let licenseExpired = false;

  if (lic && PLAN_ORDER.includes(lic.tier as SubscriptionPlanId)) {
    if (Date.parse(lic.expiresAt) >= now) {
      const planId = lic.tier as SubscriptionPlanId;
      return { status: 'active', planId, expiresAt: lic.expiresAt, quota: quotaForPlan(planId, pricing), pricing };
    }
    licenseExpired = true;
  }

  const { trialStartedAt } = getSubscriptionState();
  if (trialStartedAt) {
    const ends = Date.parse(trialStartedAt) + pricing.trialDays * 86_400_000;
    if (ends > now) {
      return {
        status: 'trial',
        planId: 'trial',
        trialStartedAt,
        expiresAt: new Date(ends).toISOString(),
        trialDaysLeft: Math.ceil((ends - now) / 86_400_000),
        quota: quotaForPlan('trial', pricing),
        pricing,
      };
    }
    if (!licenseExpired) return { status: 'trial_expired', planId: null, trialStartedAt, expiresAt: new Date(ends).toISOString(), quota: noQuota, pricing };
  }
  return { status: licenseExpired ? 'expired' : 'none', planId: null, expiresAt: lic?.expiresAt, quota: noQuota, pricing };
}

export type EntitlementDenial = { code: 'NO_SUBSCRIPTION' | 'PLAN_EXCLUDES_FEATURE' | 'AI_QUOTA_EXCEEDED' | 'AI_TOKEN_QUOTA_EXCEEDED'; status: number; error: string; errorEn: string; feature: FeatureId };

/** Returns a denial or null when the feature may be used now (plan + monthly quota). */
export function checkFeature(feature: FeatureId, sub = resolveSubscription()): EntitlementDenial | null {
  const def = FEATURES.find((f) => f.id === feature);
  if (!sub.planId) {
    return { code: 'NO_SUBSCRIPTION', status: 402, feature, error: 'لا يوجد اشتراك فعّال. فعّل الترخيص أو ابدأ التجربة المجانية.', errorEn: 'No active subscription. Activate a license or start the free trial.' };
  }
  if (!planHasFeature(sub.planId, feature)) {
    const needed = PLAN_ORDER.find((p) => def?.plans.includes(p));
    const neededName = needed ? sub.pricing.plans[needed].nameAr : '';
    return { code: 'PLAN_EXCLUDES_FEATURE', status: 403, feature, error: `هذه الميزة (${def?.nameAr ?? feature}) غير مشمولة في باقتك. متاحة ابتداءً من باقة ${neededName}.`, errorEn: `${def?.nameEn ?? feature} is not included in your plan.` };
  }
  // Wallet mode: the LOGOS Unit reservation made right before the AI call decides.
  if (def?.usesAi && !walletModeEnabled()) {
    const used = getMonthUsage(monthKey()).ai;
    if (used.requests >= sub.quota.monthlyAiRequests) {
      return { code: 'AI_QUOTA_EXCEEDED', status: 429, feature, error: 'انتهت حصة الذكاء الاصطناعي لهذا الشهر. تواصل مع مدير العيادة لزيادة الحصة أو الترقية.', errorEn: 'Monthly AI allowance used up.' };
    }
    if (sub.quota.monthlyAiTokens > 0 && used.inputTokens + used.outputTokens >= sub.quota.monthlyAiTokens) {
      return { code: 'AI_TOKEN_QUOTA_EXCEEDED', status: 429, feature, error: 'انتهت حصة رموز الذكاء الاصطناعي لهذا الشهر.', errorEn: 'Monthly AI token allowance used up.' };
    }
    if (sub.quota.monthlyAiRequests > 0 && (used.requests + 1) / sub.quota.monthlyAiRequests * 100 >= sub.pricing.usageAlertPercent && !getMonthUsage().alertRaisedAt?.ai) {
      markUsageAlert('ai');
    }
  }
  return null;
}

/** Route helper: a JSON error response when denied, otherwise null. */
export function requireFeature(feature: FeatureId): NextResponse | null {
  const denial = checkFeature(feature);
  if (!denial) return null;
  return NextResponse.json({ ok: false, code: denial.code, feature, error: denial.error, errorEn: denial.errorEn }, { status: denial.status });
}

/** What the clinic may see about its own subscription (no secrets). */
export function subscriptionSummary() {
  const sub = resolveSubscription();
  const usage = getMonthUsage(monthKey());
  const features = sub.planId ? featuresForPlan(sub.planId).map((f) => f.id) : [];
  const pct = (used: number, limit: number) => (limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : used > 0 ? 100 : 0);
  return {
    status: sub.status,
    planId: sub.planId,
    expiresAt: sub.expiresAt,
    trialDaysLeft: sub.trialDaysLeft,
    trialAvailable: !getSubscriptionState().trialStartedAt,
    features,
    quota: { monthlyAiRequests: sub.quota.monthlyAiRequests, monthlyWhatsAppMessages: sub.quota.monthlyWhatsAppMessages },
    month: monthKey(),
    usage: {
      aiRequests: usage.ai.requests,
      aiFailed: usage.ai.failed,
      aiPercent: pct(usage.ai.requests, sub.quota.monthlyAiRequests),
      aiByFeature: usage.aiByFeature,
      whatsappSent: usage.whatsappSent,
      whatsappFailed: usage.whatsappFailed,
      whatsappPercent: pct(usage.whatsappSent, sub.quota.monthlyWhatsAppMessages),
    },
    alertPercent: sub.pricing.usageAlertPercent,
    pricing: clinicPricingView(sub.pricing),
  };
}
