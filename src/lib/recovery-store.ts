// src/lib/recovery-store.ts
import { RecoveryStatus } from '@/types/logos';
import { PersistentDocument } from '@/lib/persistence/document-store';

export interface ServerRecoveryEntry {
  visitId: string;
  normalizedPhone: string;
  rawPhone: string;
  patientName: string;
  clinicName: string;
  diagnosis: string;
  followUpDate: string;
  googleMapsUrl: string;
  recoveryStatus: RecoveryStatus;
  googleReviewSent: boolean;
  urgentDoctorAlert: boolean;
  lastPatientReply?: string;
  updatedAt: string;
}

export interface WhatsAppDispatchResult {
  sent: boolean;
  sentViaCloud: boolean;
  fallbackWaUrl: string;
  normalizedPhone: string;
  error?: string;
}

interface RecoveryState {
  /** Keyed by visit id. */
  byVisit: Record<string, ServerRecoveryEntry>;
}

const globalForRecovery = globalThis as unknown as {
  __logosRecoveryDoc?: PersistentDocument<RecoveryState>;
};

const recoveryDoc: PersistentDocument<RecoveryState> =
  globalForRecovery.__logosRecoveryDoc ??
  (globalForRecovery.__logosRecoveryDoc = new PersistentDocument<RecoveryState>({
    id: 'whatsapp-recovery',
    fileName: 'whatsapp-recovery.json',
    initial: () => ({ byVisit: {} }),
    normalize: (raw) => {
      const r = raw as Partial<RecoveryState> | null;
      if (!r || typeof r !== 'object') return null;
      return { byVisit: r.byVisit && typeof r.byVisit === 'object' ? r.byVisit : {} };
    },
    keepHistory: 20,
  }));

/** Recovery follow-up store; load before and save after each request (see withStores). */
export const recoveryStore = {
  refresh: () => recoveryDoc.refresh(),
  flush: () => recoveryDoc.flush(),
};

export function normalizeIraqWhatsAppPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00964')) return digits.slice(2);
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('07') && digits.length === 11) {
    return `964${digits.slice(1)}`;
  }
  if (digits.startsWith('7') && digits.length === 10) {
    return `964${digits}`;
  }
  return digits;
}

export function upsertServerRecoveryEntry(
  entry: Omit<ServerRecoveryEntry, 'normalizedPhone' | 'updatedAt'> & {
    phone?: string;
    rawPhone?: string;
  }
): ServerRecoveryEntry {
  const sourcePhone = entry.rawPhone || entry.phone || '';
  const normalizedPhone = normalizeIraqWhatsAppPhone(sourcePhone);
  const full: ServerRecoveryEntry = {
    visitId: entry.visitId,
    normalizedPhone,
    rawPhone: sourcePhone,
    patientName: entry.patientName,
    clinicName: entry.clinicName,
    diagnosis: entry.diagnosis,
    followUpDate: entry.followUpDate,
    googleMapsUrl: entry.googleMapsUrl,
    recoveryStatus: entry.recoveryStatus,
    googleReviewSent: entry.googleReviewSent,
    urgentDoctorAlert: entry.urgentDoctorAlert,
    lastPatientReply: entry.lastPatientReply,
    updatedAt: new Date().toISOString(),
  };

  recoveryDoc.get().byVisit[full.visitId] = full;
  recoveryDoc.markDirty();
  return full;
}

export function findRecoveryByPhone(
  phone: string
): ServerRecoveryEntry | undefined {
  const normalized = normalizeIraqWhatsAppPhone(phone);
  if (!normalized) return undefined;
  // Most recently updated follow-up for this phone number.
  return Object.values(recoveryDoc.get().byVisit)
    .filter((e) => e.normalizedPhone === normalized)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
}

export function getAllServerRecoveries(): ServerRecoveryEntry[] {
  return Object.values(recoveryDoc.get().byVisit).sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
}

export function parsePatientRecoveryReply(text: string): RecoveryStatus | null {
  const clean = (text || '').trim();
  if (!clean) return null;

  if (
    clean === '1' ||
    clean.startsWith('1') ||
    clean.includes('1️⃣') ||
    clean.includes('تحسن كثير') ||
    clean.includes('الحمد لله') ||
    clean.includes('تمام') ||
    clean.includes('زين')
  ) {
    return 'improved';
  }

  if (
    clean === '2' ||
    clean.startsWith('2') ||
    clean.includes('2️⃣') ||
    clean.includes('بسيط') ||
    clean.includes('شويه') ||
    clean.includes('قليل')
  ) {
    return 'slight';
  }

  if (
    clean === '3' ||
    clean.startsWith('3') ||
    clean.includes('3️⃣') ||
    clean.includes('نفس') ||
    clean.includes('لم اتحسن') ||
    clean.includes('ما تحسن') ||
    clean.includes('أسوأ') ||
    clean.includes('اسوأ')
  ) {
    return 'same';
  }

  return null;
}

/**
 * يدعم كلاً من الاستدعاء بالكائن:
 * dispatchWhatsAppCloudText({ toPhone, bodyText, phoneNumberId? })
 * والاستدعاء المباشر بالمعاملات:
 * dispatchWhatsAppCloudText(toPhone, bodyText, phoneNumberId?)
 */
export async function dispatchWhatsAppCloudText(
  toPhoneOrParams:
    | string
    | { toPhone: string; bodyText: string; phoneNumberId?: string },
  bodyTextArg?: string,
  phoneNumberIdArg?: string
): Promise<WhatsAppDispatchResult> {
  const toPhone =
    typeof toPhoneOrParams === 'string'
      ? toPhoneOrParams
      : toPhoneOrParams.toPhone;
  const bodyText =
    typeof toPhoneOrParams === 'string'
      ? bodyTextArg || ''
      : toPhoneOrParams.bodyText;
  const overridePhoneNumberId =
    typeof toPhoneOrParams === 'string'
      ? phoneNumberIdArg
      : toPhoneOrParams.phoneNumberId;

  const normalizedPhone = normalizeIraqWhatsAppPhone(toPhone);
  const encoded = encodeURIComponent(bodyText);
  const fallbackWaUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId =
    overridePhoneNumberId && overridePhoneNumberId !== 'DEFAULT_PHONE_ID'
      ? overridePhoneNumberId
      : process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId || !normalizedPhone) {
    return {
      sent: false,
      sentViaCloud: false,
      fallbackWaUrl,
      normalizedPhone,
    };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: normalizedPhone,
          type: 'text',
          text: {
            preview_url: true,
            body: bodyText,
          },
        }),
      }
    );

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      return {
        sent: false,
        sentViaCloud: false,
        fallbackWaUrl,
        normalizedPhone,
        error:
          errData?.error?.message ||
          `WhatsApp API HTTP ${response.status}`,
      };
    }

    return {
      sent: true,
      sentViaCloud: true,
      fallbackWaUrl,
      normalizedPhone,
    };
  } catch (err) {
    return {
      sent: false,
      sentViaCloud: false,
      fallbackWaUrl,
      normalizedPhone,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
