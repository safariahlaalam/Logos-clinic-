import { PlanQuotas, SubscriptionTier, calculatePlanQuotas } from '@/types/logos';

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
}

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function persistSessionInternal(session: StoredLicenseSession): void {
  if (typeof window === 'undefined' || isDeviceRemotelyWiped()) return;
  try {
    const enriched: StoredLicenseSession = {
      ...session,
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
      const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
      deviceId = `DEV-${randomPart}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
    }
  } catch {
    deviceId = `DEV-TEMP-${Date.now().toString(36).toUpperCase().slice(-4)}`;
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

  return {
    deviceId,
    deviceName,
    platform,
    userAgent: ua,
  };
}

export function isDeviceRemotelyWiped(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(REMOTE_WIPE_FLAG_KEY) !== null;
  } catch {
    return false;
  }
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
  if (typeof window === 'undefined') return null;
  if (isDeviceRemotelyWiped()) return null;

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
