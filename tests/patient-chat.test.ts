import { describe, expect, it } from 'vitest';
import { normalizeSchedule, toAbs, type ScheduledItem } from '@/lib/scheduling/schedule';
import { handlePatientMessage, normalizeChatText, type ChatInput, type ChatSession } from '@/lib/whatsapp/patient-chat';
import { consentCommand, localPhone, nextDeliveryStatus, phoneKey, resolveConsent } from '@/lib/whatsapp/outbox-rules';

// Thursday 2026-12-10, 09:00. Shift: Thursday 16:00-18:00, 30-minute slots.
const NOW = toAbs('2026-12-10', '09:00')!;
const schedule = normalizeSchedule({
  weekly: [{ id: 'thu', weekday: 4, start: '16:00', end: '18:00', slotMinutes: 30 }],
  closures: [],
  extraShifts: [],
});
const taken: ScheduledItem[] = [{ id: 'a1', appointmentDate: '2026-12-10', scheduledTime: '16:00', status: 'scheduled' }];
const base: ChatInput = { text: '', nowAbs: NOW, schedule, appointments: taken, clinicName: 'Logos' };

function say(text: string, session?: ChatSession, over: Partial<ChatInput> = {}) {
  return handlePatientMessage({ ...base, ...over, text, session });
}

describe('patient WhatsApp chat', () => {
  it('shows the menu for anything else, in the patient language', () => {
    expect(say('مرحبا').replies[0]).toContain('1 - حجز موعد');
    expect(say('hello').replies[0]).toContain('1 - Book');
    expect(normalizeChatText('  إلغاء ٣ ')).toBe('الغاء 3');
  });

  it('a known patient books one of the next free slots', () => {
    const offer = say('حجز', undefined, { patient: { id: 'p1', fullName: 'Sara Ali' } });
    expect(offer.session.stage).toBe('await_slot');
    expect(offer.replies[0]).toContain('1 - الخميس 2026-12-10 الساعة 16:30'); // 16:00 is taken
    expect(offer.replies[0]).toContain('3 - الخميس 2026-12-10 الساعة 17:30');
    const bad = say('7', offer.session);
    expect(bad.action).toBeUndefined();
    expect(bad.replies[0]).toContain('لم أفهم');
    const pick = say('٢', offer.session);
    expect(pick.action).toEqual({ kind: 'book', date: '2026-12-10', time: '17:00', fullName: undefined });
  });

  it('a new number is asked for a full name first', () => {
    const ask = say('1');
    expect(ask.session.stage).toBe('await_name');
    expect(say('Sa', ask.session).session.stage).toBe('await_name');
    const offer = say('Sara Ali Hassan', ask.session);
    expect(offer.session).toMatchObject({ stage: 'await_slot', name: 'Sara Ali Hassan' });
    expect(say('1', offer.session).action).toMatchObject({ kind: 'book', time: '16:30', fullName: 'Sara Ali Hassan' });
  });

  it('a step left too long starts over', () => {
    const offer = say('book', undefined, { patient: { id: 'p1', fullName: 'Sara' } });
    const late = handlePatientMessage({ ...base, text: '1', session: offer.session, nowAbs: NOW + 20, patient: { id: 'p1', fullName: 'Sara' } });
    // The stale offer is not booked; "1" is read as the menu's "book" and fresh slots are offered.
    expect(late.action).toBeUndefined();
    expect(late.session.stage).toBe('await_slot');
  });

  it('reports and cancels an existing booking, with confirmation', () => {
    const upcoming = { id: 'apt9', date: '2026-12-10', time: '17:00', queueNumber: 4 };
    expect(say('موعدي', undefined, { upcoming }).replies[0]).toContain('رقم الدور 4');
    expect(say('حجز', undefined, { upcoming, patient: { id: 'p1', fullName: 'S' } }).replies[0]).toContain('لإلغائه');
    const ask = say('إلغاء', undefined, { upcoming });
    expect(ask.session.stage).toBe('await_cancel');
    expect(say('2', ask.session).action).toBeUndefined();
    expect(say('نعم', ask.session).action).toEqual({ kind: 'cancel', appointmentId: 'apt9' });
    expect(say('cancel').replies[0]).toContain('no upcoming');
  });

  it('says so when there is no schedule or no free slot', () => {
    expect(say('حجز', undefined, { schedule: undefined, clinicPhone: '07700000000' }).replies[0]).toContain('07700000000');
    const full: ScheduledItem[] = ['16:00', '16:30', '17:00', '17:30'].map((t, i) => ({ id: `f${i}`, appointmentDate: '2026-12-10', scheduledTime: t, status: 'scheduled' }));
    // Next Thursday is still free, so a full day only moves the offer on.
    expect(say('book', undefined, { appointments: full, patient: { id: 'p', fullName: 'S' } }).replies[0]).toContain('2026-12-17');
  });
});

describe('shared WhatsApp rules', () => {
  it('never moves a delivery status backwards', () => {
    expect(nextDeliveryStatus('read', 'sent')).toBe('read');
    expect(nextDeliveryStatus('sent', 'delivered')).toBe('delivered');
    expect(nextDeliveryStatus('delivered', 'failed')).toBe('delivered');
    expect(nextDeliveryStatus('sent', 'failed')).toBe('failed');
    expect(nextDeliveryStatus('failed', 'delivered')).toBe('delivered');
    expect(nextDeliveryStatus('skipped_no_consent', 'read')).toBe('skipped_no_consent');
  });

  it('blocks when any record says no', () => {
    expect(resolveConsent({ patientConsent: false, preferenceConsent: true })).toBe(false);
    expect(resolveConsent({ patientConsent: true, preferenceConsent: false })).toBe(false); // a STOP reply wins
    expect(resolveConsent({ preferenceConsent: false, explicit: true })).toBe(false);
    expect(resolveConsent({ patientConsent: true })).toBe(true);
    expect(resolveConsent({})).toBe(true);
    expect(resolveConsent({ explicit: false })).toBe(false);
  });

  it('matches phones and STOP / START replies', () => {
    expect(phoneKey('0770 123 4567')).toBe('9647701234567');
    expect(phoneKey('+964 770 123 4567')).toBe('9647701234567');
    expect(localPhone('9647701234567')).toBe('07701234567');
    expect(consentCommand(' إيقاف ')).toBe('stop');
    expect(consentCommand('START')).toBe('start');
    expect(consentCommand('stop please')).toBeNull();
  });
});
