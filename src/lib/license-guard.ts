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
  lastSyncedAt?: string;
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

  let deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (!deviceId) {
    const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
    deviceId = `DEV-${randomPart}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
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
    localStorage.clear();
    sessionStorage.clear();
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
    return parsed;
  } catch {
    return null;
  }
}

export function saveLicenseSession(session: StoredLicenseSession): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(REMOTE_WIPE_FLAG_KEY);
    const enriched: StoredLicenseSession = {
      ...session,
      quotas: session.quotas || calculatePlanQuotas(session.tier),
      voiceMinutesUsed: session.voiceMinutesUsed || 0,
      aiScribesUsed: session.aiScribesUsed || 0,
      whatsappMessagesUsed: session.whatsappMessagesUsed || 0,
    };
    localStorage.setItem(LICENSE_SESSION_KEY, JSON.stringify(enriched));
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

  if (session.expiresAt && new Date(session.expiresAt).getTime() < Date.now()) {
    return { allowed: false, reason: 'انتهت صلاحية الاشتراك. يرجى تجديد الترخيص.' };
  }

  const quotas = session.quotas || calculatePlanQuotas(session.tier);

  if (feature === 'ai_scribe') {
    const used = session.aiScribesUsed || 0;
    const limit = quotas.monthlyAiScribes || 300;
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
    const used = session.whatsappMessagesUsed || 0;
    const limit = quotas.monthlyWhatsAppMessages || 600;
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
    session.voiceMinutesUsed = (session.voiceMinutesUsed || 0) + featureOrDelta;
  } else if (featureOrDelta === 'whatsapp_automation') {
    session.whatsappMessagesUsed = (session.whatsappMessagesUsed || 0) + amount;
  } else {
    session.aiScribesUsed = (session.aiScribesUsed || 0) + amount;
  }

  saveLicenseSession(session);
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

    if (!res.ok) return { valid: true };
    const data = await res.json();

    if (data.remoteWipe) {
      executeRemoteWipe(data.wipeReason || 'تم إيقاف ومسح بيانات هذه النسخة عن بُعد.');
      return { valid: false, remoteWipe: true, reason: data.wipeReason };
    }

    if (data.status === 'suspended' || data.status === 'expired') {
      const current = getStoredLicenseSession();
      if (current) {
        current.status = data.status;
        saveLicenseSession(current);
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
      current.lastSyncedAt = new Date().toISOString();
      saveLicenseSession(current);
      return { valid: true, session: current };
    }

    return { valid: true };
  } catch {
    return { valid: !isDeviceRemotelyWiped(), remoteWipe: isDeviceRemotelyWiped() };
  }
}

export const syncLicenseHeartbeatWithServer = syncLicenseHeartbeat;
