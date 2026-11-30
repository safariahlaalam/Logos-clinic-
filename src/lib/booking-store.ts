import {
  ClinicBookingSettings,
  OutboundWhatsAppAction,
  QueueItem,
  WhatsAppConversationSession,
} from '@/types/logos';
import { DEFAULT_CLINIC_SETTINGS, recalculateDynamicQueue } from '@/lib/booking-engine';
import { dispatchWhatsAppCloudText, normalizeIraqWhatsAppPhone } from '@/lib/recovery-store';

interface ClinicBookingBucket {
  settings: ClinicBookingSettings;
  queue: QueueItem[];
  sessions: Map<string, WhatsAppConversationSession>;
}

const globalStore = globalThis as unknown as {
  __logosBookingBuckets?: Map<string, ClinicBookingBucket>;
};

const buckets: Map<string, ClinicBookingBucket> =
  globalStore.__logosBookingBuckets || new Map<string, ClinicBookingBucket>();
globalStore.__logosBookingBuckets = buckets;

function ensureBucket(clinicId: string = DEFAULT_CLINIC_SETTINGS.clinicId): ClinicBookingBucket {
  if (!buckets.has(clinicId)) {
    buckets.set(clinicId, {
      settings: { ...DEFAULT_CLINIC_SETTINGS, clinicId },
      queue: [],
      sessions: new Map<string, WhatsAppConversationSession>(),
    });
  }
  return buckets.get(clinicId)!;
}

export function getClinicBucket(clinicId?: string): ClinicBookingBucket {
  return ensureBucket(clinicId || DEFAULT_CLINIC_SETTINGS.clinicId);
}

/** توجيه الرسالة الواردة من Meta Webhook إلى العيادة الصحيحة عبر phoneNumberId */
export function resolveClinicByPhoneNumberId(phoneNumberId?: string): ClinicBookingBucket {
  if (phoneNumberId) {
    for (const bucket of buckets.values()) {
      if (bucket.settings.phoneNumberId === phoneNumberId) {
        return bucket;
      }
    }
  }
  return ensureBucket(DEFAULT_CLINIC_SETTINGS.clinicId);
}

export function updateClinicBookingSettings(
  clinicId: string,
  partial: Partial<ClinicBookingSettings>
): ClinicBookingSettings {
  const bucket = ensureBucket(clinicId);
  bucket.settings = { ...bucket.settings, ...partial, clinicId };
  bucket.queue = recalculateDynamicQueue(bucket.queue, bucket.settings);
  return bucket.settings;
}

export function syncClinicQueue(clinicId: string, queue: QueueItem[]): QueueItem[] {
  const bucket = ensureBucket(clinicId);
  bucket.queue = recalculateDynamicQueue(queue, bucket.settings);
  return bucket.queue;
}

export function getPatientBookingSession(
  clinicId: string,
  rawPhone: string
): WhatsAppConversationSession | undefined {
  const bucket = ensureBucket(clinicId);
  const phone = normalizeIraqWhatsAppPhone(rawPhone);
  return bucket.sessions.get(phone);
}

export function savePatientBookingSession(
  clinicId: string,
  session: WhatsAppConversationSession
): void {
  const bucket = ensureBucket(clinicId);
  const phone = normalizeIraqWhatsAppPhone(session.phone);
  bucket.sessions.set(phone, { ...session, phone, clinicId });
}

/** إرسال قائمة الإجراءات الصادرة عبر Meta Cloud API مع الحفاظ على روابط wa.me كبديل فوري */
export async function dispatchBookingOutboundActions(
  actions: OutboundWhatsAppAction[],
  phoneNumberId?: string
): Promise<{ sentViaCloud: number; total: number }> {
  let sentViaCloud = 0;
  for (const action of actions) {
    const res = await dispatchWhatsAppCloudText(action.toPhone, action.text, phoneNumberId);
    if (res.sent) {
      sentViaCloud++;
    }
  }
  return { sentViaCloud, total: actions.length };
}
