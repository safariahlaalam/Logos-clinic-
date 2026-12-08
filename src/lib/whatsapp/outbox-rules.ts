// Small rules shared by every WhatsApp path (reminders, postponement notices,
// recalls, manual messages and the patient chat). Pure.

export type DeliveryStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'skipped_no_consent';

const RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3 };

/**
 * Status after a provider webhook. Webhooks can arrive out of order: a late
 * "sent" never undoes "read", and "failed" only replaces a message that was not
 * yet delivered.
 */
export function nextDeliveryStatus(current: DeliveryStatus, incoming: 'sent' | 'delivered' | 'read' | 'failed'): DeliveryStatus {
  if (current === 'skipped_no_consent') return current;
  if (incoming === 'failed') return current === 'delivered' || current === 'read' ? current : 'failed';
  if (current === 'failed') return incoming; // the provider got it through after all
  return (RANK[incoming] ?? 0) > (RANK[current] ?? 0) ? incoming : current;
}

/**
 * May the clinic message this person? Every path asks this one question. A
 * "no" anywhere wins: the patient file's consent box, the WhatsApp preference
 * list (a STOP reply), or the caller. The places that grant consent (a START
 * reply, the WhatsApp centre) update both records.
 */
export function resolveConsent(input: { patientConsent?: boolean; preferenceConsent?: boolean; explicit?: boolean }): boolean {
  return input.patientConsent !== false && input.preferenceConsent !== false && input.explicit !== false;
}

/** Iraqi numbers in one form (9647XXXXXXXXX) so the patient file and WhatsApp agree. */
export function phoneKey(raw: string): string {
  const d = (raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00964')) return d.slice(2);
  if (d.startsWith('964')) return d;
  if (d.startsWith('07') && d.length === 11) return `964${d.slice(1)}`;
  if (d.startsWith('7') && d.length === 10) return `964${d}`;
  return d;
}

/** 9647XXXXXXXXX as the clinic writes it (07XXXXXXXXX). */
export function localPhone(raw: string): string {
  const k = phoneKey(raw);
  return k.startsWith('9647') && k.length === 13 ? `0${k.slice(3)}` : raw.trim();
}

const STOP = new Set(['stop', 'unsubscribe', 'cancel reminders', 'ايقاف', 'الغاء التذكير', 'توقف']);
const START = new Set(['start', 'subscribe', 'تفعيل', 'تفعيل التذكير', 'اشتراك']);

/** A STOP / START reply, after the same clean-up the chat uses. */
export function consentCommand(text: string): 'stop' | 'start' | null {
  const t = text.replace(/[إأآ]/g, 'ا').replace(/\s+/g, ' ').trim().toLowerCase();
  if (STOP.has(t)) return 'stop';
  if (START.has(t)) return 'start';
  return null;
}
