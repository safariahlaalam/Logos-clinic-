import {
  LicenseTier,
  ManagedLicenseRecord,
  PlanQuotaConfig,
  SuperAdminAuditLog,
  calculatePlanQuotas,
} from '@/types/logos';
import crypto from 'node:crypto';
import { normalizeIraqWhatsAppPhone } from '@/lib/recovery-store';
import { normalizePricingConfig, type PricingConfig } from '@/lib/subscription/catalog';
import { DOCUMENTS, PersistentDocument, clinicNamespace } from '@/lib/persistence/document-store';

/** A licence activated on the hosted (Vercel) copy, which cannot write data/ files. */
export interface HostedActivation {
  keyHash: string;
  maskedKey: string;
  tier: string;
  clinicName: string;
  deviceId: string;
  activatedAt: string;
  expiresAt: string;
}

interface SuperAdminState {
  /** Keyed by licence key. */
  licenses: Record<string, ManagedLicenseRecord>;
  auditLogs: SuperAdminAuditLog[];
  seeded: boolean;
  /** Owner-edited prices and quotas; absent = catalog defaults. */
  pricingConfig?: PricingConfig;
  /** Hosted activations, keyed by clinic id (LOGOS_CLINIC_ID). */
  hostedActivations?: Record<string, HostedActivation>;
}

const globalAdmin = globalThis as unknown as {
  __logosSuperAdminDoc?: PersistentDocument<SuperAdminState>;
};

const adminDoc: PersistentDocument<SuperAdminState> =
  globalAdmin.__logosSuperAdminDoc ??
  (globalAdmin.__logosSuperAdminDoc = new PersistentDocument<SuperAdminState>({
    ref: DOCUMENTS.superAdminLicenses,
    initial: () => ({ licenses: {}, auditLogs: [], seeded: false }),
    normalize: (raw) => {
      const r = raw as Partial<SuperAdminState> | null;
      if (!r || typeof r !== 'object') return null;
      return {
        licenses: r.licenses && typeof r.licenses === 'object' ? r.licenses : {},
        auditLogs: Array.isArray(r.auditLogs) ? r.auditLogs : [],
        seeded: Boolean(r.seeded),
        pricingConfig: r.pricingConfig ? normalizePricingConfig(r.pricingConfig) : undefined,
        hostedActivations: r.hostedActivations && typeof r.hostedActivations === 'object' ? r.hostedActivations : undefined,
      };
    },
  }));

/** Licence store; load before and save after each request (see withStores). */
export const superAdminStore = {
  refresh: () => adminDoc.refresh(),
  flush: () => adminDoc.flush(),
};

function state(): SuperAdminState {
  return adminDoc.get();
}

/** توليد مفتاح ترخيص احترافي بصيغة LOGOS-TIER-XXXX-XXXX */
export function generateFormattedLicenseKey(tier: LicenseTier): string {
  const tierCode =
    tier === 'enterprise'
      ? 'ENT'
      : tier === 'pro' || tier === 'pro_ai'
      ? 'PRO'
      : 'STR';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const block = (len: number) =>
    Array.from({ length: len }, () => chars[crypto.randomInt(chars.length)]).join('');
  return `LOGOS-${tierCode}-${block(4)}-${block(4)}`;
}

function appendAudit(
  action: SuperAdminAuditLog['action'],
  record: ManagedLicenseRecord,
  details: string
) {
  state().auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    action,
    licenseKey: record.licenseKey,
    clinicName: record.clinicName,
    details,
  });
  if (state().auditLogs.length > 200) {
    state().auditLogs.length = 200;
  }
  adminDoc.markDirty();
}

function ensureSeeded() {
  if (state().seeded) return;
  state().seeded = true;
  adminDoc.markDirty();
  // Sample clinics are development fixtures only: in production they would be
  // fake records and their keys would unlock real installations.
  if (process.env.NODE_ENV === 'production') return;

  const now = Date.now();
  const sampleClinics: ManagedLicenseRecord[] = [
    {
      id: 'lic-001',
      licenseKey: 'LOGOS-PRO-7K9M-24XQ',
      clinicName: 'عيادة لوغوس التخصصية للباطنية والقلب',
      doctorName: 'د. حيدر الكاظمي',
      doctorPhone: '9647701122334',
      governorate: 'ديالى — بعقوبة',
      tier: 'pro',
      status: 'active',
      quotas: calculatePlanQuotas('pro'),
      usage: {
        aiScribesUsed: 412,
        whatsappMessagesUsed: 1180,
        activeStaffSeats: 3,
      },
      maxDevices: 3,
      boundDeviceIds: ['DEV-WIN-88A1', 'DEV-IPAD-31C9'],
      issuedAt: new Date(now - 25 * 86400000).toISOString(),
      expiresAt: new Date(now + 340 * 86400000).toISOString(),
      lastHeartbeatAt: new Date(now - 4 * 60000).toISOString(),
      notes: 'اشتراك سنوي مدفوع بالكامل',
    },
    {
      id: 'lic-002',
      licenseKey: 'LOGOS-ENT-9P3L-88VD',
      clinicName: 'مركز النور الطبي التخصصي',
      doctorName: 'د. سارة العبيدي',
      doctorPhone: '9647805566778',
      governorate: 'بغداد — المنصور',
      tier: 'enterprise',
      status: 'active',
      quotas: calculatePlanQuotas('enterprise'),
      usage: {
        aiScribesUsed: 2890,
        whatsappMessagesUsed: 6420,
        activeStaffSeats: 9,
      },
      maxDevices: 10,
      boundDeviceIds: ['DEV-MAC-102B', 'DEV-WIN-441F', 'DEV-WIN-902E'],
      issuedAt: new Date(now - 60 * 86400000).toISOString(),
      expiresAt: new Date(now + 305 * 86400000).toISOString(),
      lastHeartbeatAt: new Date(now - 18 * 60000).toISOString(),
    },
    {
      id: 'lic-003',
      licenseKey: 'LOGOS-STR-4W2N-61ZR',
      clinicName: 'عيادة الشفاء للأطفال',
      doctorName: 'د. مصطفى الجبوري',
      doctorPhone: '9647719988776',
      governorate: 'البصرة',
      tier: 'starter',
      status: 'suspended',
      quotas: calculatePlanQuotas('starter'),
      usage: {
        aiScribesUsed: 295,
        whatsappMessagesUsed: 590,
        activeStaffSeats: 2,
      },
      maxDevices: 2,
      boundDeviceIds: ['DEV-WIN-771D'],
      issuedAt: new Date(now - 45 * 86400000).toISOString(),
      expiresAt: new Date(now + 15 * 86400000).toISOString(),
      lastHeartbeatAt: new Date(now - 3 * 86400000).toISOString(),
      notes: 'موقوف مؤقتاً لحين تسديد القسط الثاني',
    },
  ];

  for (const item of sampleClinics) {
    state().licenses[item.licenseKey] = item;
  }
  adminDoc.markDirty();
}

export function getAllManagedLicenses(): {
  licenses: ManagedLicenseRecord[];
  auditLogs: SuperAdminAuditLog[];
} {
  ensureSeeded();
  const now = Date.now();
  const list = Object.values(state().licenses).map((rec) => {
    if (rec.status === 'active' && new Date(rec.expiresAt).getTime() < now) {
      rec.status = 'expired';
    }
    return rec;
  });
  return {
    licenses: list.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()),
    auditLogs: state().auditLogs,
  };
}

export function findManagedLicenseByKey(licenseKey: string): ManagedLicenseRecord | null {
  ensureSeeded();
  const normalized = (licenseKey || '').trim().toUpperCase();
  if (!normalized) return null;
  const rec = (state().licenses[normalized] ?? undefined);
  if (!rec) return null;
  if (rec.status === 'active' && new Date(rec.expiresAt).getTime() < Date.now()) {
    rec.status = 'expired';
  }
  return rec;
}

export function issueNewManagedLicense(input: {
  clinicName: string;
  doctorName: string;
  doctorPhone: string;
  governorate?: string;
  tier: LicenseTier;
  durationDays: number;
  maxDevices?: number;
  notes?: string;
}): ManagedLicenseRecord {
  ensureSeeded();
  let key = generateFormattedLicenseKey(input.tier);
  while ((key in state().licenses)) {
    key = generateFormattedLicenseKey(input.tier);
  }

  const now = Date.now();
  const quotas = calculatePlanQuotas(input.tier);
  const record: ManagedLicenseRecord = {
    id: `lic-${now}`,
    licenseKey: key,
    clinicName: input.clinicName.trim(),
    doctorName: input.doctorName.trim(),
    doctorPhone: input.doctorPhone ? normalizeIraqWhatsAppPhone(input.doctorPhone) : '',
    governorate: input.governorate?.trim() || 'العراق',
    tier: input.tier,
    status: 'active',
    quotas,
    usage: {
      aiScribesUsed: 0,
      whatsappMessagesUsed: 0,
      activeStaffSeats: 1,
    },
    maxDevices: input.maxDevices || quotas.maxDevices,
    boundDeviceIds: [],
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + Math.max(1, input.durationDays) * 86400000).toISOString(),
    notes: input.notes?.trim(),
  };

  state().licenses[key] = record;
  appendAudit(
    'ISSUE_LICENSE',
    record,
    `إصدار مفتاح جديد باقة (${quotas.planName}) لمدة ${input.durationDays} يوماً`
  );
  return record;
}

export function performLicenseAdminAction(params: {
  licenseKey: string;
  command:
    | 'suspend'
    | 'activate'
    | 'extend'
    | 'reset-quota'
    | 'remote-wipe'
    | 'unbind-devices'
    | 'change-tier';
  extraDays?: number;
  newTier?: LicenseTier;
  wipeReason?: string;
}): ManagedLicenseRecord | null {
  ensureSeeded();
  const record = state().licenses[params.licenseKey.trim().toUpperCase()];
  if (!record) return null;

  const now = Date.now();

  switch (params.command) {
    case 'suspend':
      record.status = 'suspended';
      appendAudit('SUSPEND_LICENSE', record, 'إيقاف الترخيص مؤقتاً من لوحة المالك');
      break;

    case 'activate':
      record.status = 'active';
      record.remoteWipeTriggeredAt = undefined;
      record.wipeReason = undefined;
      if (new Date(record.expiresAt).getTime() < now) {
        record.expiresAt = new Date(now + 30 * 86400000).toISOString();
      }
      appendAudit('ACTIVATE_LICENSE', record, 'إعادة تفعيل الترخيص وإلغاء الحظر');
      break;

    case 'extend': {
      const days = Math.max(1, params.extraDays || 30);
      const baseTime = Math.max(now, new Date(record.expiresAt).getTime());
      record.expiresAt = new Date(baseTime + days * 86400000).toISOString();
      if (record.status === 'expired') record.status = 'active';
      appendAudit('EXTEND_LICENSE', record, `تمديد صلاحية الاشتراك بمقدار ${days} يوماً`);
      break;
    }

    case 'reset-quota':
      record.usage.aiScribesUsed = 0;
      record.usage.whatsappMessagesUsed = 0;
      appendAudit('RESET_QUOTA', record, 'تصفير عدّاد الحصص الشهرية (AI Scribe + واتساب)');
      break;

    case 'unbind-devices':
      record.boundDeviceIds = [];
      appendAudit('UNBIND_DEVICES', record, 'فك ارتباط الأجهزة المسجلة للسماح بالتفعيل على أجهزة جديدة');
      break;

    case 'change-tier':
      if (params.newTier) {
        record.tier = params.newTier;
        record.quotas = calculatePlanQuotas(params.newTier);
        appendAudit('ISSUE_LICENSE', record, `ترقية/تغيير الباقة إلى ${record.quotas.planName}`);
      }
      break;

    case 'remote-wipe':
      record.status = 'wiped';
      record.remoteWipeTriggeredAt = new Date(now).toISOString();
      record.wipeReason =
        params.wipeReason?.trim() || 'أمر إيقاف ومسح أمني عن بُعد صادر من إدارة النظام';
      appendAudit('REMOTE_WIPE', record, `تفعيل المسح عن بُعد (Remote Wipe): ${record.wipeReason}`);
      break;
  }

  state().licenses[record.licenseKey] = record;
  adminDoc.markDirty();
  return record;
}

export function verifyClinicDeviceHeartbeat(params: {
  licenseKey: string;
  deviceId?: string;
  aiScribesDelta?: number;
  whatsappDelta?: number;
}): {
  valid: boolean;
  status: ManagedLicenseRecord['status'] | 'not_found';
  remoteWipe: boolean;
  wipeReason?: string;
  expiresAt?: string;
  tier?: LicenseTier;
  quotas?: PlanQuotaConfig;
  record?: ManagedLicenseRecord;
} {
  ensureSeeded();
  const normalizedKey = (params.licenseKey || '').trim().toUpperCase();
  const record = state().licenses[normalizedKey];

  if (!record) {
    return { valid: false, status: 'not_found', remoteWipe: false };
  }

  record.lastHeartbeatAt = new Date().toISOString();
  adminDoc.markDirty();

  if (params.deviceId && !record.boundDeviceIds.includes(params.deviceId)) {
    if (record.boundDeviceIds.length < record.maxDevices) {
      record.boundDeviceIds.push(params.deviceId);
    }
  }

  if (typeof params.aiScribesDelta === 'number' && params.aiScribesDelta > 0) {
    record.usage.aiScribesUsed += params.aiScribesDelta;
  }
  if (typeof params.whatsappDelta === 'number' && params.whatsappDelta > 0) {
    record.usage.whatsappMessagesUsed += params.whatsappDelta;
  }

  if (record.status === 'wiped') {
    return {
      valid: false,
      status: 'wiped',
      remoteWipe: true,
      wipeReason: record.wipeReason,
      expiresAt: record.expiresAt,
      tier: record.tier,
      quotas: record.quotas,
      record,
    };
  }

  if (record.status === 'active' && new Date(record.expiresAt).getTime() < Date.now()) {
    record.status = 'expired';
  }

  return {
    valid: record.status === 'active',
    status: record.status,
    remoteWipe: false,
    expiresAt: record.expiresAt,
    tier: record.tier,
    quotas: record.quotas,
    record,
  };
}

/** Current pricing/quota configuration (owner overrides or catalog defaults). */
function keyHashOf(key: string): string {
  return crypto.createHash('sha256').update(key.trim().toUpperCase()).digest('hex');
}

/** False when the owner suspended, revoked or let lapse the managed licence with this key hash. */
export function isManagedLicenseUsable(keyHash: string): boolean {
  const rec = Object.values(state().licenses).find((l) => keyHashOf(l.licenseKey) === keyHash);
  if (!rec) return true; // allowlist or signed keys are not in the registry
  return rec.status === 'active' && Date.parse(rec.expiresAt) >= Date.now();
}

/** This clinic's hosted activation, if any and still usable. */
export function getHostedActivation(): HostedActivation | null {
  const rec = state().hostedActivations?.[clinicNamespace()];
  if (!rec || typeof rec.keyHash !== 'string' || typeof rec.tier !== 'string' || typeof rec.expiresAt !== 'string') return null;
  return isManagedLicenseUsable(rec.keyHash) ? rec : null;
}

/** Saves (or with null clears) this clinic's hosted activation. */
export function setHostedActivation(rec: HostedActivation | null): void {
  const all = { ...(state().hostedActivations ?? {}) };
  if (rec) all[clinicNamespace()] = rec;
  else delete all[clinicNamespace()];
  state().hostedActivations = all;
  adminDoc.markDirty();
}

export function getPricingConfig(): PricingConfig {
  return normalizePricingConfig(state().pricingConfig ?? {});
}

/** Owner-only: replace the pricing/quota configuration. Audited. */
export function setPricingConfig(raw: unknown): PricingConfig {
  const next = { ...normalizePricingConfig(raw), updatedAt: new Date().toISOString() };
  state().pricingConfig = next;
  state().auditLogs.unshift({
    id: `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    timestamp: next.updatedAt!,
    action: 'UPDATE_PRICING',
    licenseKey: '-',
    clinicName: '-',
    details: 'تعديل الأسعار والحصص: ' + Object.values(next.plans).map((p) => `${p.nameEn} ${p.monthlyIqd}`).join(' / ') + ` · شهران مجاناً=${next.annualFreeMonths} · تجربة ${next.trialDays} يوم`,
  });
  if (state().auditLogs.length > 200) state().auditLogs.length = 200;
  adminDoc.markDirty();
  return next;
}
