// src/types/logos.ts
export type SpecialtyId = string;

export type SubscriptionTier = "starter" | "pro_ai" | "polyclinic";

export type SpecialtyId =
  | "general"
  | "obgyn"
  | "pediatrics"
  | "cardiology"
  | "dermatology"
  | "urology"
  | "orthopedics"
  | "ophthalmology"
  | "ent";

export interface PlanConfig {
  id: SubscriptionTier;
  codeName: string;
  nameAr: string;
  taglineAr: string;
  baseMonthlyPriceIqd: number;
  baseDoctors: number;
  voiceMinutesPerDoctor: number; // 0 = محرك المتصفح المجاني فقط
  whatsappAutoPerDoctor: number; // 0 = روابط wa.me اليدوية المجانية فقط
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionTier, PlanConfig> = {
  starter: {
    id: "starter",
    codeName: "Logos Core",
    nameAr: "باقة الأساس (Logos Core)",
    taglineAr: "إدارة العيادة والتخصصات والحاسبات السريرية أوفلاين",
    baseMonthlyPriceIqd: 79000,
    baseDoctors: 1,
    voiceMinutesPerDoctor: 0,
    whatsappAutoPerDoctor: 0,
  },
  pro_ai: {
    id: "pro_ai",
    codeName: "Logos Intelligence",
    nameAr: "الباقة الذكية (Logos Intelligence)",
    taglineAr: "المساعد الصوتي الصامت + المتابعة العلاجية وتقييم جوجل",
    baseMonthlyPriceIqd: 199000,
    baseDoctors: 1,
    voiceMinutesPerDoctor: 1000,
    whatsappAutoPerDoctor: 750,
  },
  polyclinic: {
    id: "polyclinic",
    codeName: "Logos Enterprise",
    nameAr: "باقة المجمعات (Logos Enterprise)",
    taglineAr: "استقبال مركزي متعدد الأطباء بخصم حجمي متزايد",
    baseMonthlyPriceIqd: 499000,
    baseDoctors: 3, // تبدأ من 3 أطباء بسعر 499,000 د.ع بدلاً من 597,000 د.ع
    voiceMinutesPerDoctor: 1000,
    whatsappAutoPerDoctor: 750,
  },
};

// حساب السعر الشهري والسنوي بخصم غير خطي للمجمعات الطبية
export function calculateSubscriptionPrice(
  tier: SubscriptionTier,
  doctorsCount: number = 1
): {
  monthlyIqd: number;
  yearlyIqd: number;
  effectiveDoctors: number;
  perDoctorAvgIqd: number;
  savedVsLinearIqd: number;
} {
  if (tier === "starter") {
    return {
      monthlyIqd: 79000,
      yearlyIqd: 790000,
      effectiveDoctors: 1,
      perDoctorAvgIqd: 79000,
      savedVsLinearIqd: 0,
    };
  }

  if (tier === "pro_ai") {
    return {
      monthlyIqd: 199000,
      yearlyIqd: 1990000,
      effectiveDoctors: 1,
      perDoctorAvgIqd: 199000,
      savedVsLinearIqd: 0,
    };
  }

  // باقة المجمعات (Logos Enterprise): تبدأ من 3 أطباء بـ 499,000 د.ع
  // كل طبيب إضافي فوق 3 يحصل على خصم متزايد عن سعر الفردي (199,000):
  // الطبيب 4: +150,000 | الطبيب 5: +140,000 | الطبيب 6: +130,000 | الطبيب 7: +120,000 | 8 فأكثر: +110,000
  const count = Math.max(3, Math.floor(doctorsCount));
  let total = 499000;
  const marginalSteps = [150000, 140000, 130000, 120000];

  for (let i = 4; i <= count; i++) {
    const stepIndex = i - 4;
    const addition = stepIndex < marginalSteps.length ? marginalSteps[stepIndex] : 110000;
    total += addition;
  }

  const linearEquivalent = count * 199000;
  return {
    monthlyIqd: total,
    yearlyIqd: total * 10, // شهران مجاناً عند الاشتراك السنوي
    effectiveDoctors: count,
    perDoctorAvgIqd: Math.round(total / count),
    savedVsLinearIqd: Math.max(0, linearEquivalent - total),
  };
}

// حساب الحصص الشهرية المضمونة وعدد الأجهزة المسموحة لحماية الأرباح
export function calculatePlanQuotas(tier: SubscriptionTier, doctorsCount: number = 1) {
  const plan = SUBSCRIPTION_PLANS[tier];
  const docs = tier === "polyclinic" ? Math.max(3, Math.floor(doctorsCount)) : 1;

  return {
    maxDoctors: docs,
    maxDevices: tier === "polyclinic" ? docs * 2 + 2 : 2, // جهاز للطبيب + جهاز للسكرتير + 2 للاستقبال المركزي
    voiceMinutesLimit: plan.voiceMinutesPerDoctor * docs,
    whatsappAutoLimit: plan.whatsappAutoPerDoctor * docs,
  };
}

export interface QuotaUsage {
  tier: SubscriptionTier;
  doctorsCount: number;
  isActive: boolean;
  expiresAt: string;
  voiceMinutesUsed: number;
  whatsappSentUsed: number;
}

export interface MedicationItem {
  name: string;
  dosage: string;
  duration: string;
  notes?: string;
}

export interface StructuredPrescription {
  diagnosis: string;
  medications: MedicationItem[];
  labs: string[];
  patientInstructions: string;
  suggestedFollowUpDays: number;
}

export type RecoveryStatus = "pending" | "improved" | "slight" | "same";

export interface VisitRecoveryRecord {
  visitId: string;
  patientName: string;
  patientPhone: string;
  diagnosis: string;
  followUpDate: string;
  recoveryStatus: RecoveryStatus;
  googleReviewSent: boolean;
  urgentDoctorAlert: boolean;
}

export type QueueVisitType = "appointment" | "walk_in";
export type QueueStatus = "waiting" | "in_room" | "completed" | "cancelled";

export interface QueueItem {
  id: string;
  queueNumber: number;
  patientName: string;
  patientPhone: string;
  visitType: QueueVisitType;
  status: QueueStatus;
  feeIqd: number;
  isPaid: boolean;
  createdAt: string;
}

export interface AIProviderAdapter {
  id: "gemini" | "groq" | "custom";
  label: string;
  extractPrescription(transcript: string, specialtyName: string): Promise<StructuredPrescription>;
}
