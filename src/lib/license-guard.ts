// src/lib/license-guard.ts
// LOGOS Clinic — Licensing Guard, Cryptographic Credential Generation & Strict RBAC Layer

import { PlanQuotaConfig, SubscriptionPlanId } from '@/types/logos';

// ============================================================================
// 1. Backwards-Compatible Plan & Quota Definitions
// ============================================================================

export type SubscriptionTier = SubscriptionPlanId;

export interface PlanQuotas extends PlanQuotaConfig {
  monthlyAiScribes: number;
  monthlyWhatsAppMessages: number;
  monthlyVoiceMinutes: number;
}

export function calculatePlanQuotas(tier: SubscriptionTier | string = 'pro_ai'): PlanQuotas {
  switch (tier) {
    case 'starter':
      return {
        id: 'starter',
        nameAr: 'الباقة الأساسية',
        nameEn: 'Starter',
        monthlyPriceUsd: 39,
        maxDoctors: 1,
        maxDailyBookings: 35,
        aiScribeMonthlyLimit: 120,
        whatsappAutoEnabled: false,
        anatomy3DEnabled: true,
        financeAnalyticsEnabled: false,
        customBrandingEnabled: false,
        monthlyAiScribes: 120,
        monthlyWhatsAppMessages: 200,
        monthlyVoiceMinutes: 180,
      };
    case 'pro':
      return {
        id: 'pro',
        nameAr: 'الباقة الاحترافية',
        nameEn: 'Pro Clinic',
        monthlyPriceUsd: 79,
        maxDoctors: 3,
        maxDailyBookings: 100,
        aiScribeMonthlyLimit: 400,
        whatsappAutoEnabled: true,
        anatomy3DEnabled: true,
        financeAnalyticsEnabled: true,
        customBrandingEnabled: true,
        monthlyAiScribes: 400,
        monthlyWhatsAppMessages: 1000,
        monthlyVoiceMinutes: 600,
      };
    case 'enterprise':
      return {
        id: 'enterprise',
        nameAr: 'باقة المراكز التخصصية',
        nameEn: 'Enterprise Center',
        monthlyPriceUsd: 199,
        maxDoctors: 15,
        maxDailyBookings: 500,
        aiScribeMonthlyLimit: 3000,
        whatsappAutoEnabled: true,
        anatomy3DEnabled: true,
        financeAnalyticsEnabled: true,
        customBrandingEnabled: true,
        monthlyAiScribes: 3000,
        monthlyWhatsAppMessages: 6000,
        monthlyVoiceMinutes: 3600,
      };
    case 'pro_ai':
    default:
      return {
        id: 'pro_ai',
        nameAr: 'باقة الذكاء السريري المتكاملة',
        nameEn: 'Pro AI Clinical',
        monthlyPriceUsd: 119,
        maxDoctors: 5,
        maxDailyBookings: 200,
        aiScribeMonthlyLimit: 1000,
        whatsappAutoEnabled: true,
        anatomy3DEnabled: true,
        financeAnalyticsEnabled: true,
        customBrandingEnabled: true,
        monthlyAiScribes: 1000,
        monthlyWhatsAppMessages: 2500,
        monthlyVoiceMinutes: 1500,
      };
  }
}

// ============================================================================
// 2. Role-Based Access Control (RBAC) & Clinic Staff Sessions (Phase 9.2 & 10)
// ============================================================================

export type UserRole = 'doctor' | 'receptionist';

export type ClinicalPermission =
  | 'view_clinical_notes'
  | 'edit_clinical_notes'
  | 'prescribe_medications'
  | 'view_ai_copilot'
  | 'manage_procedures'
  | 'view_anatomy_studio'
  | 'print_clinical_docs'
  | 'manage_queue'
  | 'register_patients'
  | 'manage_appointments'
  | 'manage_billing'
  | 'manage_settings'
  | 'import_data';

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<ClinicalPermission>> = {
  doctor: new Set<ClinicalPermission>([
    'view_clinical_notes',
    'edit_clinical_notes',
    'prescribe_medications',
    'view_ai_copilot',
    'manage_procedures',
    'view_anatomy_studio',
    'print_clinical_docs',
    'manage_queue',
    'register_patients',
    'manage_appointments',
    'manage_billing',
    'manage_settings',
    'import_data',
  ]),
  receptionist: new Set<ClinicalPermission>([
    'manage_queue',
    'register_patients',
    'manage_appointments',
    'manage_billing',
  ]),
};

export function hasPermission(
  role: UserRole | null | undefined,
  permission: ClinicalPermission
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function assertPermission(
  role: UserRole | null | undefined,
  permission: ClinicalPermission
): void {
  if (!hasPermission(role, permission)) {
    throw new Error(
      `ACCESS_DENIED: الدور الحالي (${role || 'غير مسجل'}) لا يملك صلاحية (${permission}).`
    );
  }
}

export interface ActiveStaffSession {
  staffId: string;
  staffName: string;
  role: UserRole;
  clinicId: string;
  clinicName: string;
  specialtyId?: string;
  sessionToken: string;
  invitedByDoctor?: string;
  joinedAt: string;
}

export interface ClinicStaffInviteToken {
  inviteCode: string;
  clinicId: string;
  clinicName: string;
  allowedRole: 'receptionist';
  issuedByDoctor: string;
  issuedAt: string;
  expiresAt: string;
}

const STAFF_SESSION_KEY = 'logos_clinic_staff_session_v1';
const CLINIC_INVITE_REGISTRY_KEY = 'logos_clinic_staff_invites_v1';

/**
 * توليد سلاسل عشوائية آمنة تشفيرياً عبر Web Crypto API
 */
export function generateCryptographicRandomHex(byteLength = 16): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(byteLength);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  // احتياط في بيئة SSR فقط
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`.toUpperCase();
}

export function generateActivationCredential(params: {
  clinicId: string;
  planId: SubscriptionTier;
  isMockSimulated?: boolean;
}): {
  credentialId: string;
  activationCode: string;
  issuedAt: string;
  expiresAt: string;
  isMockSimulated: boolean;
} {
  const randA = generateCryptographicRandomHex(4);
  const randB = generateCryptographicRandomHex(4);
  const randC = generateCryptographicRandomHex(4);
  const now = new Date();
  const expires = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  return {
    credentialId: `CRED-${generateCryptographicRandomHex(6)}`,
    activationCode: `LOGOS-${params.planId.toUpperCase()}-${randA}-${randB}-${randC}`,
    issuedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    isMockSimulated: params.isMockSimulated ?? true,
  };
}

export function issueReceptionInviteToken(params: {
  clinicId: string;
  clinicName: string;
  doctorName: string;
  validHours?: number;
}): ClinicStaffInviteToken {
  const now = new Date();
  const expires = new Date(now.getTime() + (params.validHours ?? 72) * 60 * 60 * 1000);
  const invite: ClinicStaffInviteToken = {
    inviteCode: `RCP-${generateCryptographicRandomHex(3)}-${generateCryptographicRandomHex(3)}`,
    clinicId: params.clinicId,
    clinicName: params.clinicName,
    allowedRole: 'receptionist',
    issuedByDoctor: params.doctorName,
    issuedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(CLINIC_INVITE_REGISTRY_KEY);
      const list: ClinicStaffInviteToken[] = raw ? JSON.parse(raw) : [];
      const active = list.filter((i) => Date.parse(i.expiresAt) > Date.now());
      localStorage.setItem(CLINIC_INVITE_REGISTRY_KEY, JSON.stringify([invite, ...active]));
    } catch {}
  }

  return invite;
}

export function verifyAndAcceptReceptionInvite(params: {
  inviteCode: string;
  receptionistName: string;
  fallbackClinicName?: string;
}): { valid: boolean; reason?: string; session?: ActiveStaffSession } {
  const normalized = (params.inviteCode || '').trim().toUpperCase();
  if (!normalized || !normalized.startsWith('RCP-') || normalized.length < 10) {
    return {
      valid: false,
      reason: 'رمز دعوة الاستقبال غير صالح. يجب أن يبدأ بـ RCP- ومُصدر من حساب الطبيب.',
    };
  }

  let matchedInvite: ClinicStaffInviteToken | undefined;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(CLINIC_INVITE_REGISTRY_KEY);
      const list: ClinicStaffInviteToken[] = raw ? JSON.parse(raw) : [];
      matchedInvite = list.find((i) => i.inviteCode.toUpperCase() === normalized);
    } catch {}
  }

  if (matchedInvite && Date.parse(matchedInvite.expiresAt) < Date.now()) {
    return {
      valid: false,
      reason: 'انتهت صلاحية رمز دعوة الاستقبال. اطلب من الطبيب إصدار رمز جديد.',
    };
  }

  const session: ActiveStaffSession = {
    staffId: `STF-${generateCryptographicRandomHex(5)}`,
    staffName: params.receptionistName.trim() || 'موظف الاستقبال',
    role: 'receptionist', // مقفل بصرامة على دور الاستقبال ولا يمكن رفعه للطبيب
    clinicId: matchedInvite?.clinicId || `CLINIC-${normalized.slice(4, 10)}`,
    clinicName: matchedInvite?.clinicName || params.fallbackClinicName || 'العيادة التخصصية',
    sessionToken: `SES-${generateCryptographicRandomHex(12)}`,
    invitedByDoctor: matchedInvite?.issuedByDoctor,
    joinedAt: new Date().toISOString(),
  };

  saveActiveStaffSession(session);
  return { valid: true, session };
}

export function getActiveStaffSession(): ActiveStaffSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STAFF_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveStaffSession;
    if (parsed.role !== 'doctor' && parsed.role !== 'receptionist') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveStaffSession(session: ActiveStaffSession): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(session));
  } catch {}
}

export function clearActiveStaffSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STAFF_SESSION_KEY);
  } catch {}
}

// ============================================================================
// 3. License Storage, Quotas & Server Heartbeat Verification
// ============================================================================

const LICENSE_SESSION_KEY = 'logos_clinic_license_session_v1';
const DEVICE_ID_STORAGE_KEY = 'logos_clinic_device_fingerprint_v1';
const REMOTE_WIPE_FLAG_KEY = 'logos_clinic_remote_wiped_v1';

export interface DeviceInfo {
  deviceId: string;
  deviceName: string;
  platform: string;
  userAgent: string;
}

export interface StoredLicenseSession {
  licenseKey: string;
  clinicId?: string;
  clinicName: string;
  doctorName: string;
  specialtyId?: string;
  tier: SubscriptionTier;
  status: 'active' | 'suspended' | 'expired' | 'wiped';
  deviceId: string;
  activatedAt: string;
  expiresAt: string;
  quotas: PlanQuotas;
  voiceMinutesUsed: number;
  aiScribesUsed: number;
  whatsappMessagesUsed: number;
  quotaMonth?: string;
  lastSyncedAt?: string;
  isMockSimulated?: boolean;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function isDeviceRemotelyWiped(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(REMOTE_WIPE_FLAG_KEY) !== null;
  } catch {
    return false;
  }
}

function persistSessionInternal(session: StoredLicenseSession): void {
  if (typeof window === 'undefined' || isDeviceRemotelyWiped()) return;
  try {
    const enriched: StoredLicenseSession = {
      ...session,
      clinicId: session.clinicId || `CLN-${session.licenseKey.slice(-6).toUpperCase()}`,
      quotas: session.quotas || calculatePlanQuotas(session.tier),
      voiceMinutesUsed: session.voiceMinutesUsed ?? 0,
      aiScribesUsed: session.aiScribesUsed ?? 0,
      whatsappMessagesUsed: session.whatsappMessagesUsed ?? 0,
      quotaMonth: session.quotaMonth || getCurrentYearMonth(),
    };
    localStorage.setItem(LICENSE_SESSION_KEY, JSON.stringify(enriched));
  } catch {}
}

export function getDeviceInfo(): DeviceInfo {
  if (typeof window === 'undefined') {
    return {
      deviceId: 'SERVER-SSR',
      deviceName: 'Server',
      platform: 'Node',
      userAgent: 'SSR',
    };
  }

  let deviceId: string | null = null;
  try {
    deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!deviceId) {
      const cryptoPart = generateCryptographicRandomHex(6);
      deviceId = `DEV-${cryptoPart}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
    }
  } catch {
    deviceId = `DEV-TEMP-${generateCryptographicRandomHex(4)}`;
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || 'Unknown';
  const deviceName = /iPhone|iPad/i.test(ua)
    ? 'Apple iOS Device'
    : /Mac/i.test(platform)
    ? 'Mac Workstation'
    : /Win/i.test(platform)
    ? 'Windows Clinic PC'
    : /Android/i.test(ua)
    ? 'Android Tablet/Phone'
    : 'Clinic Browser';

  return { deviceId, deviceName, platform, userAgent: ua };
}

export function executeRemoteWipe(reason?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const wipeNote = reason || 'تم إيقاف ومسح بيانات هذه النسخة عن بُعد من قبل الإدارة.';
    const existingDeviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    localStorage.clear();
    sessionStorage.clear();
    if (existingDeviceId) {
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, existingDeviceId);
    }
    localStorage.setItem(REMOTE_WIPE_FLAG_KEY, wipeNote);
    if ('indexedDB' in window) {
      indexedDB.deleteDatabase('logos_clinic_db');
    }
  } catch {}
}

export function getStoredLicenseSession(): StoredLicenseSession | null {
  if (typeof window === 'undefined' || isDeviceRemotelyWiped()) return null;
  try {
    const raw = localStorage.getItem(LICENSE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredLicenseSession;
    if (!parsed.quotas) {
      parsed.quotas = calculatePlanQuotas(parsed.tier);
    }
    const currentMonth = getCurrentYearMonth();
    if (parsed.quotaMonth && parsed.quotaMonth !== currentMonth) {
      parsed.voiceMinutesUsed = 0;
      parsed.aiScribesUsed = 0;
      parsed.whatsappMessagesUsed = 0;
      parsed.quotaMonth = currentMonth;
      persistSessionInternal(parsed);
    } else if (!parsed.quotaMonth) {
      parsed.quotaMonth = currentMonth;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveLicenseSession(session: StoredLicenseSession): void {
  if (typeof window === 'undefined') return;
  try {
    if (session.status === 'active') {
      localStorage.removeItem(REMOTE_WIPE_FLAG_KEY);
    }
    persistSessionInternal(session);
  } catch {}
}

export function clearLicenseSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LICENSE_SESSION_KEY);
  } catch {}
}

export function evaluateFeatureAccess(
  session: StoredLicenseSession | null,
  feature: 'ai_scribe' | 'whatsapp_automation' | 'emr_backup' | string
): { allowed: boolean; reason?: string; remaining?: number } {
  if (isDeviceRemotelyWiped()) {
    return { allowed: false, reason: 'تم إيقاف هذا الجهاز عن بُعد.' };
  }
  if (!session) {
    return { allowed: false, reason: 'يرجى تفعيل مفتاح ترخيص العيادة أولاً.' };
  }
  if (session.status === 'suspended') {
    return { allowed: false, reason: 'تم إيقاف هذا الترخيص مؤقتاً. تواصل مع الدعم الفني.' };
  }
  if (session.status === 'wiped') {
    executeRemoteWipe();
    return { allowed: false, reason: 'تم إلغاء صلاحية هذه النسخة.' };
  }
  if (session.status === 'expired') {
    return { allowed: false, reason: 'انتهت صلاحية الاشتراك. يرجى تجديد الترخيص.' };
  }
  if (session.expiresAt) {
    const expTime = new Date(session.expiresAt).getTime();
    if (!Number.isNaN(expTime) && expTime < Date.now()) {
      return { allowed: false, reason: 'انتهت صلاحية الاشتراك. يرجى تجديد الترخيص.' };
    }
  }

  const quotas = session.quotas || calculatePlanQuotas(session.tier);

  if (feature === 'ai_scribe') {
    const used = session.aiScribesUsed ?? 0;
    const limit = quotas.monthlyAiScribes ?? 300;
    if (used >= limit) {
      return {
        allowed: false,
        reason: `استنفدت حصة المدوّن الذكي الشهرية (${limit} وصفة). قم بترقية الباقة.`,
        remaining: 0,
      };
    }
    return { allowed: true, remaining: limit - used };
  }

  if (feature === 'whatsapp_automation') {
    const used = session.whatsappMessagesUsed ?? 0;
    const limit = quotas.monthlyWhatsAppMessages ?? 600;
    if (used >= limit) {
      return {
        allowed: false,
        reason: `استنفدت حصة رسائل واتساب الشهرية (${limit} رسالة).`,
        remaining: 0,
      };
    }
    return { allowed: true, remaining: limit - used };
  }

  return { allowed: true };
}

export function incrementLocalQuotaUsage(
  featureOrDelta: string | number = 'ai_scribe',
  amount: number = 1
): StoredLicenseSession | null {
  const session = getStoredLicenseSession();
  if (!session) return null;

  if (typeof featureOrDelta === 'number') {
    if (featureOrDelta > 0) {
      session.voiceMinutesUsed = (session.voiceMinutesUsed ?? 0) + featureOrDelta;
    }
  } else if (amount > 0) {
    if (featureOrDelta === 'whatsapp_automation') {
      session.whatsappMessagesUsed = (session.whatsappMessagesUsed ?? 0) + amount;
    } else if (featureOrDelta === 'ai_scribe') {
      session.aiScribesUsed = (session.aiScribesUsed ?? 0) + amount;
    }
  }

  persistSessionInternal(session);
  return session;
}

export async function syncLicenseHeartbeat(
  sessionOrKey: StoredLicenseSession | string
): Promise<{
  valid: boolean;
  remoteWipe?: boolean;
  reason?: string;
  session?: StoredLicenseSession;
}> {
  const licenseKey =
    typeof sessionOrKey === 'string' ? sessionOrKey : sessionOrKey?.licenseKey;
  if (!licenseKey) return { valid: true };

  const device = getDeviceInfo();

  try {
    const res = await fetch('/api/super-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'heartbeat',
        licenseKey,
        deviceId: device.deviceId,
      }),
    });

    if (res.status === 401 || res.status === 403) {
      return {
        valid: false,
        remoteWipe: false,
        reason: 'مفتاح الترخيص غير صالح أو غير مصرح لهذا الجهاز.',
      };
    }

    if (!res.ok) return { valid: true };
    const data = await res.json();

    if (data.remoteWipe || data.status === 'wiped') {
      executeRemoteWipe(data.wipeReason || 'تم إيقاف ومسح بيانات هذه النسخة عن بُعد.');
      return { valid: false, remoteWipe: true, reason: data.wipeReason };
    }

    if (data.status === 'suspended' || data.status === 'expired') {
      const current = getStoredLicenseSession();
      if (current) {
        current.status = data.status;
        persistSessionInternal(current);
      }
      return {
        valid: false,
        remoteWipe: false,
        reason:
          data.status === 'suspended'
            ? 'تم إيقاف هذا الترخيص مؤقتاً.'
            : 'انتهت صلاحية الاشتراك.',
      };
    }

    const current = getStoredLicenseSession();
    if (current) {
      current.status = 'active';
      if (data.expiresAt) current.expiresAt = data.expiresAt;
      if (data.tier) {
        current.tier = data.tier;
        current.quotas = data.quotas || calculatePlanQuotas(data.tier);
      } else if (data.quotas) {
        current.quotas = data.quotas;
      }
      current.lastSyncedAt = new Date().toISOString();
      persistSessionInternal(current);
      return { valid: true, session: current };
    }

    return { valid: true };
  } catch {
    return { valid: !isDeviceRemotelyWiped(), remoteWipe: isDeviceRemotelyWiped() };
  }
}

export const syncLicenseHeartbeatWithServer = syncLicenseHeartbeat;
