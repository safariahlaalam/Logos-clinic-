// src/lib/license-guard.ts
import {
  SubscriptionTier,
  QuotaUsage,
  calculatePlanQuotas,
} from "@/types/logos";

export type LicenseStatus = "active" | "read_only" | "expired" | "wiped";

export interface StoredLicenseSession {
  licenseKey: string;
  clinicName: string;
  doctorName: string;
  specialtyId: string;
  tier: SubscriptionTier;
  doctorsCount: number;
  status: LicenseStatus;
  expiresAt: string;
  lastVerifiedAt: string;
  deviceId: string;
  googleMapsUrl?: string;
  quotaUsage: QuotaUsage;
}

export interface DeviceInfoPayload {
  deviceId: string;
  fingerprint: string;
  platform: string;
  userAgent: string;
  screenResolution: string;
  timezone: string;
}

const STORAGE_KEYS = {
  SESSION: "logos_clinic_license_session_v1",
  DEVICE_ID: "logos_clinic_device_id_v1",
  WIPED_FLAG: "logos_clinic_remote_wiped_v1",
} as const;

// ذاكرة احتياطية في حال تفعيل التصفح الخاص في Safari ومنع localStorage
let memorySessionFallback: StoredLicenseSession | null = null;
let memoryWipedFlag = false;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function safeStorageGet(key: string): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): boolean {
  if (!isBrowser()) return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeStorageRemove(key: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // تجاهل أخطاء الصلاحيات في وضع التصفح الخاص
  }
}

// دالة تجزئة سريعة وحتمية (FNV-1a 32-bit) لتوليد بصمة الجهاز بدون مكتبات خارجية
function hashStringFNV1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

// 1. توليد واسترجاع بصمة الجهاز الفريدة (iPhone / iPad / Windows / Mac)
export function getDeviceInfo(): DeviceInfoPayload {
  if (!isBrowser()) {
    return {
      deviceId: "SERVER-SSR",
      fingerprint: "00000000",
      platform: "server",
      userAgent: "NextJS-SSR",
      screenResolution: "0x0",
      timezone: "Asia/Baghdad",
    };
  }

  const nav = window.navigator;
  const scr = window.screen;
  const platform = nav.platform || "unknown";
  const userAgent = nav.userAgent || "unknown";
  const screenResolution = scr ? `${scr.width}x${scr.height}x${scr.colorDepth || 24}` : "unknown";
  let timezone = "Asia/Baghdad";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Baghdad";
  } catch {
    timezone = "Asia/Baghdad";
  }

  const rawSignals = [
    platform,
    nav.language || "ar",
    String(nav.hardwareConcurrency || 4),
    screenResolution,
    timezone,
    String(nav.maxTouchPoints || 0),
  ].join("|");

  const fingerprint = hashStringFNV1a(rawSignals);

  let deviceId = safeStorageGet(STORAGE_KEYS.DEVICE_ID);
  if (!deviceId) {
    const randomPart = Math.random().toString(36).substring(2, 7).toUpperCase();
    deviceId = `DEV-${fingerprint}-${randomPart}`;
    safeStorageSet(STORAGE_KEYS.DEVICE_ID, deviceId);
  }

  return {
    deviceId,
    fingerprint,
    platform,
    userAgent: userAgent.slice(0, 220),
    screenResolution,
    timezone,
  };
}

// 2. التحقق مما إذا كان الجهاز قد تعرض للمسح عن بُعد (Remote Wipe)
export function isDeviceRemotelyWiped(): boolean {
  if (memoryWipedFlag) return true;
  return safeStorageGet(STORAGE_KEYS.WIPED_FLAG) === "1";
}

// 3. حفظ واسترجاع جلسة الترخيص المحلية (Local-First)
export function saveLicenseSession(session: StoredLicenseSession): void {
  if (session.status === "wiped") {
    void executeRemoteWipe();
    return;
  }
  memorySessionFallback = session;
  safeStorageSet(STORAGE_KEYS.SESSION, JSON.stringify(session));
}

export function getStoredLicenseSession(): StoredLicenseSession | null {
  if (isDeviceRemotelyWiped()) return null;

  const raw = safeStorageGet(STORAGE_KEYS.SESSION);
  if (!raw) return memorySessionFallback;

  try {
    const parsed = JSON.parse(raw) as StoredLicenseSession;
    if (!parsed || typeof parsed !== "object" || !parsed.licenseKey) {
      return memorySessionFallback;
    }

    if (parsed.status === "wiped") {
      void executeRemoteWipe();
      return null;
    }

    // التحقق من تاريخ الانتهاء محلياً وتحويل الحالة إلى read_only عند انتهاء الاشتراك
    if (parsed.expiresAt) {
      const expiryMs = Date.parse(parsed.expiresAt);
      if (!Number.isNaN(expiryMs) && Date.now() > expiryMs && parsed.status === "active") {
        parsed.status = "expired";
        parsed.quotaUsage = { ...parsed.quotaUsage, isActive: false };
        saveLicenseSession(parsed);
      }
    }

    memorySessionFallback = parsed;
    return parsed;
  } catch {
    return memorySessionFallback;
  }
}

export function clearLicenseSession(): void {
  memorySessionFallback = null;
  safeStorageRemove(STORAGE_KEYS.SESSION);
}

// 4. فحص صلاحيات الباقة والحصص الشهرية (Voice AI / WhatsApp / Core)
export function evaluateFeatureAccess(
  session: StoredLicenseSession | null,
  feature: "core_clinic" | "voice_ai" | "whatsapp_auto"
): {
  allowed: boolean;
  readOnlyMode: boolean;
  reasonAr?: string;
} {
  if (isDeviceRemotelyWiped() || !session) {
    return {
      allowed: false,
      readOnlyMode: false,
      reasonAr: "النظام غير مفعّل. يرجى إدخال رمز التفعيل أو إتمام الاشتراك.",
    };
  }

  if (session.status === "wiped") {
    return {
      allowed: false,
      readOnlyMode: false,
      reasonAr: "تم إيقاف هذا الترخيص ومسح بياناته من الإدارة المركزية.",
    };
  }

  const isFrozen = session.status === "read_only" || session.status === "expired";

  if (feature === "core_clinic") {
    // في وضع التجميد (read_only) يسمح بالاطلاع فقط دون إضافة زيارات جديدة
    return {
      allowed: true,
      readOnlyMode: isFrozen,
      reasonAr: isFrozen
        ? "الحساب في وضع القراءة فقط (Read-Only) لحين تجديد الاشتراك."
        : undefined,
    };
  }

  if (isFrozen) {
    return {
      allowed: false,
      readOnlyMode: true,
      reasonAr: "هذه الميزة متوقفة مؤقتاً بسبب انتهاء أو تجميد الاشتراك.",
    };
  }

  const quotas = calculatePlanQuotas(session.tier, session.doctorsCount);

  if (feature === "voice_ai") {
    if (session.tier === "starter" || quotas.voiceMinutesLimit <= 0) {
      return {
        allowed: false,
        readOnlyMode: false,
        reasonAr: "المساعد الصوتي الذكي متوفر في باقة Logos Intelligence والمجمعات فقط (يتوفر صوت المتصفح المجاني حالياً).",
      };
    }
    if (session.quotaUsage.voiceMinutesUsed >= quotas.voiceMinutesLimit) {
      return {
        allowed: false,
        readOnlyMode: false,
        reasonAr: `تم استهلاك حصة الدقائق الصوتية الشهرية (${quotas.voiceMinutesLimit} دقيقة).`,
      };
    }
    return { allowed: true, readOnlyMode: false };
  }

  if (feature === "whatsapp_auto") {
    if (session.tier === "starter" || quotas.whatsappAutoLimit <= 0) {
      return {
        allowed: false,
        readOnlyMode: false,
        reasonAr: "الأتمتة الذكية متوفرة في باقة Logos Intelligence (يمكنك استخدام روابط واتساب اليدوية المجانية).",
      };
    }
    if (session.quotaUsage.whatsappSentUsed >= quotas.whatsappAutoLimit) {
      return {
        allowed: false,
        readOnlyMode: false,
        reasonAr: `تم استهلاك حصة رسائل المتابعة الشهرية (${quotas.whatsappAutoLimit} رسالة).`,
      };
    }
    return { allowed: true, readOnlyMode: false };
  }

  return { allowed: true, readOnlyMode: false };
}

export function incrementLocalQuotaUsage(params: {
  voiceMinutesDelta?: number;
  whatsappSentDelta?: number;
}): StoredLicenseSession | null {
  const current = getStoredLicenseSession();
  if (!current) return null;

  const updated: StoredLicenseSession = {
    ...current,
    quotaUsage: {
      ...current.quotaUsage,
      voiceMinutesUsed: Math.max(
        0,
        (current.quotaUsage.voiceMinutesUsed || 0) + (params.voiceMinutesDelta || 0)
      ),
      whatsappSentUsed: Math.max(
        0,
        (current.quotaUsage.whatsappSentUsed || 0) + (params.whatsappSentDelta || 0)
      ),
    },
  };

  saveLicenseSession(updated);
  return updated;
}

// 5. محرك الإيقاف والمسح المحلي الشامل عن بُعد (Remote Wipe Engine)
export async function executeRemoteWipe(): Promise<void> {
  memorySessionFallback = null;
  memoryWipedFlag = true;

  if (!isBrowser()) return;

  // أ) مسح localStorage و sessionStorage بالكامل مع ترك علامة القفل الأمني
  try {
    window.localStorage.clear();
    window.localStorage.setItem(STORAGE_KEYS.WIPED_FLAG, "1");
  } catch {
    // تجاهل
  }

  try {
    window.sessionStorage.clear();
  } catch {
    // تجاهل
  }

  // ب) مسح جميع قواعد بيانات IndexedDB المحلية (بيانات المرضى والوصفات المخزنة أوفلاين)
  try {
    if ("indexedDB" in window) {
      const knownDbs = [
        "logos_clinic_db",
        "logos_offline_patients",
        "logos_offline_visits",
        "logos_queue_db",
        "keyval-store",
      ];

      if (typeof window.indexedDB.databases === "function") {
        const dbs = await window.indexedDB.databases();
        for (const db of dbs) {
          if (db.name && !knownDbs.includes(db.name)) {
            knownDbs.push(db.name);
          }
        }
      }

      await Promise.all(
        knownDbs.map(
          (dbName) =>
            new Promise<void>((resolve) => {
              try {
                const req = window.indexedDB.deleteDatabase(dbName);
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
                req.onblocked = () => resolve();
              } catch {
                resolve();
              }
            })
        )
      );
    }
  } catch {
    // تجاهل في حال عدم دعم المتصفح
  }

  // ج) مسح ذاكرة التخزين المؤقت لتطبيق الويب (PWA Cache Storage)
  try {
    if ("caches" in window) {
      const cacheNames = await window.caches.keys();
      await Promise.all(cacheNames.map((name) => window.caches.delete(name)));
    }
  } catch {
    // تجاهل
  }

  // د) إلغاء تسجيل Service Workers لمنع إعادة تحميل النسخة المخزنة
  try {
    if ("serviceWorker" in window.navigator) {
      const registrations = await window.navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
    }
  } catch {
    // تجاهل
  }
}

// 6. المزامنة الدورية الآمنة مع خادم التراخيص (/api/license) مع دعم العمل أوفلاين
export async function syncLicenseHeartbeat(): Promise<{
  status: LicenseStatus | "unlicensed";
  session: StoredLicenseSession | null;
  offlineFallback: boolean;
}> {
  if (isDeviceRemotelyWiped()) {
    return { status: "wiped", session: null, offlineFallback: false };
  }

  const current = getStoredLicenseSession();
  if (!current || !current.licenseKey) {
    return { status: "unlicensed", session: null, offlineFallback: false };
  }

  if (!isBrowser() || !window.navigator.onLine) {
    return { status: current.status, session: current, offlineFallback: true };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);

  try {
    const device = getDeviceInfo();
    const response = await fetch("/api/license", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        action: "verify",
        licenseKey: current.licenseKey,
        device,
      }),
    });

    window.clearTimeout(timeoutId);

    if (!response.ok) {
      return { status: current.status, session: current, offlineFallback: true };
    }

    const data = await response.json();

    if (data?.status === "wiped") {
      await executeRemoteWipe();
      return { status: "wiped", session: null, offlineFallback: false };
    }

    if (data?.valid && data?.license) {
      const refreshed: StoredLicenseSession = {
        ...current,
        clinicName: data.license.clinicName || current.clinicName,
        doctorName: data.license.doctorName || current.doctorName,
        specialtyId: data.license.specialtyId || current.specialtyId,
        tier: (data.license.tier as SubscriptionTier) || current.tier,
        doctorsCount: Number(data.license.doctorsCount) || current.doctorsCount,
        status: (data.license.status as LicenseStatus) || "active",
        expiresAt: data.license.expiresAt || current.expiresAt,
        googleMapsUrl: data.license.googleMapsUrl ?? current.googleMapsUrl,
        lastVerifiedAt: new Date().toISOString(),
        quotaUsage: {
          tier: (data.license.tier as SubscriptionTier) || current.tier,
          doctorsCount: Number(data.license.doctorsCount) || current.doctorsCount,
          isActive: data.license.status === "active",
          expiresAt: data.license.expiresAt || current.expiresAt,
          voiceMinutesUsed:
            typeof data.license.voiceMinutesUsed === "number"
              ? data.license.voiceMinutesUsed
              : current.quotaUsage.voiceMinutesUsed,
          whatsappSentUsed:
            typeof data.license.whatsappSentUsed === "number"
              ? data.license.whatsappSentUsed
              : current.quotaUsage.whatsappSentUsed,
        },
      };

      saveLicenseSession(refreshed);
      return { status: refreshed.status, session: refreshed, offlineFallback: false };
    }

    if (data?.status === "read_only" || data?.status === "expired") {
      const frozen: StoredLicenseSession = {
        ...current,
        status: data.status,
        lastVerifiedAt: new Date().toISOString(),
        quotaUsage: { ...current.quotaUsage, isActive: false },
      };
      saveLicenseSession(frozen);
      return { status: frozen.status, session: frozen, offlineFallback: false };
    }

    return { status: current.status, session: current, offlineFallback: true };
  } catch {
    window.clearTimeout(timeoutId);
    // في حال انقطاع الإنترنت نُبقي العيادة تعمل بسلاسة أوفلاين
    return { status: current.status, session: current, offlineFallback: true };
  }
}
