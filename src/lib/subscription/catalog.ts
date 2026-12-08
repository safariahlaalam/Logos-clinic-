// Central subscription catalog: plans, features, quotas and pricing.
// Safe to import on client and server. Every price and quota here is a DEFAULT:
// the platform owner can override them from the Super Admin panel (see PricingConfig).

import type { SubscriptionPlanId } from '@/types/logos';

/** 'trial' is the 15-day free trial; the four paid plans keep their historical ids. */
export type EntitlementPlanId = SubscriptionPlanId | 'trial';

export type FeatureId =
  | 'core_clinic'
  | 'whatsapp_messaging'
  | 'ai_autotyping'
  | 'ai_chatbot'
  | 'ai_clinical_copilot'
  | 'ai_voice_documentation'
  | 'ai_prescription_intelligence'
  | 'ai_lab_radiology'
  | 'ai_clinical_reports'
  | 'ai_pediatric'
  | 'ai_financial_consultant'
  | 'proactive_monitoring'
  | 'ai_monitoring_explanations'
  | 'ai_patient_messages'
  | 'ai_task_execution'
  | 'org_financial_intelligence'
  | 'multi_doctor_org';

export interface FeatureDefinition {
  id: FeatureId;
  nameAr: string;
  nameEn: string;
  plans: EntitlementPlanId[];
  /** Metered against the monthly AI allowance. */
  usesAi: boolean;
}

const BASIC_UP: EntitlementPlanId[] = ['starter', 'pro', 'pro_ai', 'enterprise', 'trial'];
const PRO_UP: EntitlementPlanId[] = ['pro', 'pro_ai', 'enterprise', 'trial'];
const ULTRA_UP: EntitlementPlanId[] = ['pro_ai', 'enterprise', 'trial'];
const ENTERPRISE: EntitlementPlanId[] = ['enterprise'];

export const FEATURES: FeatureDefinition[] = [
  { id: 'core_clinic', nameAr: 'إدارة العيادة: المرضى، المواعيد، السجلات، الوصفات، التقارير', nameEn: 'Clinic management: patients, appointments, records, prescriptions, reports', plans: BASIC_UP, usesAi: false },
  { id: 'whatsapp_messaging', nameAr: 'رسائل وتذكيرات واتساب (حسب الحصة)', nameEn: 'WhatsApp messages and reminders (within quota)', plans: BASIC_UP, usesAi: false },
  { id: 'ai_autotyping', nameAr: 'الكتابة التلقائية بالذكاء الاصطناعي', nameEn: 'AI auto-typing', plans: PRO_UP, usesAi: true },
  { id: 'ai_chatbot', nameAr: 'المحادثة مع المساعد الذكي', nameEn: 'AI chatbot', plans: PRO_UP, usesAi: true },
  { id: 'ai_clinical_copilot', nameAr: 'المساعد السريري الذكي (Copilot) ودعم القرار', nameEn: 'AI Clinical Copilot and decision support', plans: ULTRA_UP, usesAi: true },
  { id: 'ai_voice_documentation', nameAr: 'الإملاء الصوتي إلى توثيق سريري منظم', nameEn: 'Voice to structured clinical documentation', plans: ULTRA_UP, usesAi: true },
  { id: 'ai_prescription_intelligence', nameAr: 'ذكاء الوصفات وفحوص السلامة الدوائية', nameEn: 'Prescription intelligence and safety checks', plans: ULTRA_UP, usesAi: true },
  { id: 'ai_lab_radiology', nameAr: 'تفسير التحاليل والأشعة واتجاهاتها', nameEn: 'Lab and radiology interpretation and trends', plans: ULTRA_UP, usesAi: true },
  { id: 'ai_clinical_reports', nameAr: 'التقارير والتحليلات السريرية الذكية', nameEn: 'AI clinical reports and analytics', plans: ULTRA_UP, usesAi: true },
  { id: 'ai_pediatric', nameAr: 'قدرات طب الأطفال بالذكاء الاصطناعي', nameEn: 'Pediatric AI capabilities', plans: ULTRA_UP, usesAi: true },
  { id: 'ai_financial_consultant', nameAr: 'المستشار المالي الذكي', nameEn: 'AI Financial Consultant', plans: ENTERPRISE, usesAi: true },
  { id: 'proactive_monitoring', nameAr: 'المراقبة الاستباقية وفحوص الجودة والسلامة', nameEn: 'Proactive monitoring, quality and safety checks', plans: ULTRA_UP, usesAi: false },
  { id: 'ai_monitoring_explanations', nameAr: 'شرح التنبيهات بالذكاء الاصطناعي', nameEn: 'AI explanations of alerts', plans: ULTRA_UP, usesAi: true },
  { id: 'ai_patient_messages', nameAr: 'صياغة رسائل المرضى بالذكاء الاصطناعي', nameEn: 'AI-drafted patient messages', plans: PRO_UP, usesAi: true },
  { id: 'ai_task_execution', nameAr: 'مهام الذكاء الاصطناعي (ملخص المريض ورسالة الإحالة)', nameEn: 'AI tasks (patient summary, referral letter)', plans: ULTRA_UP, usesAi: true },
  { id: 'org_financial_intelligence', nameAr: 'الذكاء المالي على مستوى المؤسسة', nameEn: 'Organization-wide financial intelligence', plans: ENTERPRISE, usesAi: false },
  { id: 'multi_doctor_org', nameAr: 'إدارة مؤسسة متعددة الأطباء', nameEn: 'Multi-doctor organization management', plans: ENTERPRISE, usesAi: false },
];

export interface PlanPricing {
  id: SubscriptionPlanId;
  nameAr: string;
  nameEn: string;
  monthlyIqd: number;
  /** Doctors included in the base price. */
  includedDoctors: number;
  /** Monthly price per doctor above includedDoctors; null = not available on this plan. */
  extraDoctorMonthlyIqd: number | null;
  monthlyAiRequests: number;
  /** 0 = no token cap (requests still limited). */
  monthlyAiTokens: number;
  monthlyWhatsAppMessages: number;
  enabled: boolean;
}

export interface PricingConfig {
  plans: Record<SubscriptionPlanId, PlanPricing>;
  /** Annual billing: the customer pays (12 - annualFreeMonths) months. */
  annualFreeMonths: number;
  /** Extra annual discount in percent, applied on top only when the owner sets it (default 0). */
  annualExtraDiscountPercent: number;
  trialDays: number;
  trialMonthlyAiRequests: number;
  trialMonthlyWhatsAppMessages: number;
  /** Percent of a quota at which clinic admins are warned. */
  usageAlertPercent: number;
  updatedAt?: string;
}

export const PLAN_ORDER: SubscriptionPlanId[] = ['starter', 'pro', 'pro_ai', 'enterprise'];

export type ClinicPlanPricing = Omit<PlanPricing, 'monthlyAiTokens'>;
export type ClinicPricingConfig = Omit<PricingConfig, 'plans'> & { plans: Record<SubscriptionPlanId, ClinicPlanPricing> };

/** Pricing as clinics may see it: no internal token caps (owner-only detail). */
export function clinicPricingView(config: PricingConfig): ClinicPricingConfig {
  const plans = {} as Record<SubscriptionPlanId, ClinicPlanPricing>;
  for (const id of Object.keys(config.plans) as SubscriptionPlanId[]) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { monthlyAiTokens, ...rest } = config.plans[id];
    plans[id] = rest;
  }
  return { ...config, plans };
}

export const DEFAULT_PRICING: PricingConfig = {
  plans: {
    starter: { id: 'starter', nameAr: 'الأساسية', nameEn: 'Basic', monthlyIqd: 60000, includedDoctors: 1, extraDoctorMonthlyIqd: null, monthlyAiRequests: 0, monthlyAiTokens: 0, monthlyWhatsAppMessages: 300, enabled: true },
    pro: { id: 'pro', nameAr: 'برو', nameEn: 'Pro', monthlyIqd: 259000, includedDoctors: 1, extraDoctorMonthlyIqd: null, monthlyAiRequests: 1500, monthlyAiTokens: 0, monthlyWhatsAppMessages: 1000, enabled: true },
    pro_ai: { id: 'pro_ai', nameAr: 'ألترا', nameEn: 'Ultra', monthlyIqd: 399000, includedDoctors: 1, extraDoctorMonthlyIqd: null, monthlyAiRequests: 4000, monthlyAiTokens: 0, monthlyWhatsAppMessages: 2500, enabled: true },
    enterprise: { id: 'enterprise', nameAr: 'المؤسسات بريميوم', nameEn: 'Enterprise Premium', monthlyIqd: 799000, includedDoctors: 5, extraDoctorMonthlyIqd: 100000, monthlyAiRequests: 12000, monthlyAiTokens: 0, monthlyWhatsAppMessages: 6000, enabled: true },
  },
  annualFreeMonths: 2,
  annualExtraDiscountPercent: 0,
  trialDays: 15,
  trialMonthlyAiRequests: 200,
  trialMonthlyWhatsAppMessages: 100,
  usageAlertPercent: 80,
};

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Validates an owner-supplied config, falling back to defaults field by field. */
export function normalizePricingConfig(raw: unknown): PricingConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PricingConfig>;
  const plans = {} as Record<SubscriptionPlanId, PlanPricing>;
  for (const id of PLAN_ORDER) {
    const d = DEFAULT_PRICING.plans[id];
    const p = (r.plans && typeof r.plans === 'object' ? (r.plans as Record<string, Partial<PlanPricing>>)[id] : undefined) || {};
    const extra = p.extraDoctorMonthlyIqd === null ? null : p.extraDoctorMonthlyIqd === undefined ? d.extraDoctorMonthlyIqd : clampInt(p.extraDoctorMonthlyIqd, 0, 100_000_000, d.extraDoctorMonthlyIqd ?? 0);
    plans[id] = {
      id,
      nameAr: typeof p.nameAr === 'string' && p.nameAr.trim() ? p.nameAr.trim().slice(0, 60) : d.nameAr,
      nameEn: typeof p.nameEn === 'string' && p.nameEn.trim() ? p.nameEn.trim().slice(0, 60) : d.nameEn,
      monthlyIqd: clampInt(p.monthlyIqd, 0, 1_000_000_000, d.monthlyIqd),
      includedDoctors: clampInt(p.includedDoctors, 1, 500, d.includedDoctors),
      extraDoctorMonthlyIqd: extra,
      monthlyAiRequests: clampInt(p.monthlyAiRequests, 0, 10_000_000, d.monthlyAiRequests),
      monthlyAiTokens: clampInt(p.monthlyAiTokens, 0, 10_000_000_000, d.monthlyAiTokens),
      monthlyWhatsAppMessages: clampInt(p.monthlyWhatsAppMessages, 0, 10_000_000, d.monthlyWhatsAppMessages),
      enabled: p.enabled === undefined ? d.enabled : Boolean(p.enabled),
    };
  }
  return {
    plans,
    annualFreeMonths: clampInt(r.annualFreeMonths, 0, 11, DEFAULT_PRICING.annualFreeMonths),
    annualExtraDiscountPercent: clampInt(r.annualExtraDiscountPercent, 0, 90, DEFAULT_PRICING.annualExtraDiscountPercent),
    trialDays: clampInt(r.trialDays, 0, 90, DEFAULT_PRICING.trialDays),
    trialMonthlyAiRequests: clampInt(r.trialMonthlyAiRequests, 0, 100_000, DEFAULT_PRICING.trialMonthlyAiRequests),
    trialMonthlyWhatsAppMessages: clampInt(r.trialMonthlyWhatsAppMessages, 0, 100_000, DEFAULT_PRICING.trialMonthlyWhatsAppMessages),
    usageAlertPercent: clampInt(r.usageAlertPercent, 1, 100, DEFAULT_PRICING.usageAlertPercent),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : undefined,
  };
}

export interface PriceQuote {
  planId: SubscriptionPlanId;
  doctors: number;
  extraDoctors: number;
  baseMonthlyIqd: number;
  extraDoctorsMonthlyIqd: number;
  monthlyIqd: number;
  annualIqd: number;
  annualMonthlyEquivalentIqd: number;
  annualSavingsIqd: number;
  annualFreeMonths: number;
}

/**
 * Price for a plan and doctor count. Annual = monthly x (12 - free months), then an
 * optional owner-configured extra discount. Doctor counts above what a non-Enterprise
 * plan allows are clamped to its included doctors.
 */
export function quotePrice(planId: SubscriptionPlanId, doctors = 1, config: PricingConfig = DEFAULT_PRICING): PriceQuote {
  const plan = config.plans[planId] ?? config.plans.pro_ai;
  const requested = Math.max(1, Math.round(doctors || 1));
  const allowed = plan.extraDoctorMonthlyIqd === null ? Math.min(requested, plan.includedDoctors) : requested;
  const effective = Math.max(allowed, plan.includedDoctors);
  const extraDoctors = Math.max(0, effective - plan.includedDoctors);
  const extraDoctorsMonthlyIqd = extraDoctors * (plan.extraDoctorMonthlyIqd ?? 0);
  const monthlyIqd = plan.monthlyIqd + extraDoctorsMonthlyIqd;
  const paidMonths = 12 - config.annualFreeMonths;
  const annualIqd = Math.round((monthlyIqd * paidMonths * (100 - config.annualExtraDiscountPercent)) / 100);
  return {
    planId: plan.id,
    doctors: effective,
    extraDoctors,
    baseMonthlyIqd: plan.monthlyIqd,
    extraDoctorsMonthlyIqd,
    monthlyIqd,
    annualIqd,
    annualMonthlyEquivalentIqd: Math.round(annualIqd / 12),
    annualSavingsIqd: monthlyIqd * 12 - annualIqd,
    annualFreeMonths: config.annualFreeMonths,
  };
}

export function planHasFeature(planId: EntitlementPlanId, feature: FeatureId): boolean {
  return FEATURES.find((f) => f.id === feature)?.plans.includes(planId) ?? false;
}

export function featuresForPlan(planId: EntitlementPlanId): FeatureDefinition[] {
  return FEATURES.filter((f) => f.plans.includes(planId));
}

export interface PlanQuota {
  monthlyAiRequests: number;
  monthlyAiTokens: number;
  monthlyWhatsAppMessages: number;
}

export function quotaForPlan(planId: EntitlementPlanId, config: PricingConfig = DEFAULT_PRICING): PlanQuota {
  if (planId === 'trial') {
    return { monthlyAiRequests: config.trialMonthlyAiRequests, monthlyAiTokens: 0, monthlyWhatsAppMessages: config.trialMonthlyWhatsAppMessages };
  }
  const p = config.plans[planId];
  return { monthlyAiRequests: p.monthlyAiRequests, monthlyAiTokens: p.monthlyAiTokens, monthlyWhatsAppMessages: p.monthlyWhatsAppMessages };
}

export function planDisplayName(planId: EntitlementPlanId, isAr: boolean, config: PricingConfig = DEFAULT_PRICING): string {
  if (planId === 'trial') return isAr ? 'تجربة مجانية' : 'Free trial';
  const p = config.plans[planId];
  return p ? (isAr ? p.nameAr : p.nameEn) : planId;
}

/** Arabic: "شهر واحد مجاناً", "شهران مجاناً", "3 أشهر مجاناً" ... */
export function freeMonthsAr(n: number): string {
  if (n === 1) return 'شهر واحد مجاناً';
  if (n === 2) return 'شهران مجاناً';
  if (n >= 3 && n <= 10) return `${n} أشهر مجاناً`;
  return `${n} شهراً مجاناً`;
}

export const formatIqd = (n: number) => `${Math.round(n).toLocaleString('en-US')} IQD`;
