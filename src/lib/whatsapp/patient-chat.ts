// What a patient can do by messaging the clinic on WhatsApp, on the real clinic
// schedule: book one of the next free slots, ask about their booking, cancel it.
// Pure: the webhook loads the data, runs this, carries out the returned action
// through the clinic store (same checks as reception) and sends the replies.

import { findFreeSlots, hasSchedule, weekdayOf, type ClinicSchedule, type FreeSlot, type ScheduledItem } from '@/lib/scheduling/schedule';

export type ChatLang = 'ar' | 'en';

/** `lang` is the conversation's language, so a reply of just "1" keeps it. */
export type ChatSession = { lang?: ChatLang; updatedAt: number } & (
  | { stage: 'idle' }
  | { stage: 'await_name' }
  | { stage: 'await_slot'; slots: FreeSlot[]; name?: string }
  | { stage: 'await_cancel'; appointmentId: string }
);

export type ChatAction =
  | { kind: 'book'; date: string; time: string; fullName?: string }
  | { kind: 'cancel'; appointmentId: string };

export interface ChatUpcoming {
  id: string;
  date: string;
  time: string;
  queueNumber: number;
}

export interface ChatInput {
  text: string;
  /** Minutes since the epoch on the clinic's local clock (see localNowAbs). */
  nowAbs: number;
  session?: ChatSession;
  /** The clinic's patient with this phone number, if any. */
  patient?: { id: string; fullName: string };
  /** That patient's next active booking, if any. */
  upcoming?: ChatUpcoming;
  schedule?: ClinicSchedule;
  appointments: ScheduledItem[];
  clinicName: string;
  clinicPhone?: string;
  /** Fallback when the message itself does not show a language. */
  lang?: ChatLang;
}

export interface ChatResult {
  replies: string[];
  session: ChatSession;
  action?: ChatAction;
  lang: ChatLang;
}

/** A conversation step left unanswered this long starts over. */
export const SESSION_TTL_MIN = 15;
/** Slots offered start at least this far ahead, so reception is not surprised. */
export const MIN_LEAD_MIN = 60;
export const OFFERED_SLOTS = 3;

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export function normalizeChatText(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[إأآ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function detectLang(raw: string, fallback: ChatLang = 'ar'): ChatLang {
  if (/[؀-ۿ]/.test(raw)) return 'ar';
  if (/[a-z]/i.test(raw)) return 'en';
  return fallback;
}

const has = (t: string, words: string[]) => words.some((w) => t === w || t.includes(w));
const BOOK = ['حجز', 'احجز', 'موعد جديد', 'book', 'appointment'];
const STATUS = ['موعدي', 'دوري', 'متى', 'حجزي', 'my booking', 'status', 'when'];
const CANCEL = ['الغاء', 'الغي', 'cancel'];
const YES = ['1', 'نعم', 'اي', 'yes', 'y'];
const NO = ['2', 'لا', 'no', 'n'];

// 0 = Sunday.
const WEEKDAY: Array<[string, string]> = [
  ["الأحد", "Sun"],
  ["الاثنين", "Mon"],
  ["الثلاثاء", "Tue"],
  ["الأربعاء", "Wed"],
  ["الخميس", "Thu"],
  ["الجمعة", "Fri"],
  ["السبت", "Sat"],
];

export function slotText(date: string, time: string, lang: ChatLang): string {
  const w = WEEKDAY[weekdayOf(date)] ?? [date, date];
  return lang === 'ar' ? `${w[0]} ${date} الساعة ${time}` : `${w[1]} ${date} at ${time}`;
}

function menu(lang: ChatLang, clinicName: string): string {
  return lang === 'ar'
    ? `أهلاً بك في ${clinicName}. أرسل رقماً:\n1 - حجز موعد\n2 - موعدي\n3 - إلغاء موعدي`
    : `Welcome to ${clinicName}. Send a number:\n1 - Book an appointment\n2 - My appointment\n3 - Cancel my appointment`;
}

function upcomingText(u: ChatUpcoming, lang: ChatLang): string {
  return lang === 'ar'
    ? `موعدك: ${slotText(u.date, u.time, lang)}، رقم الدور ${u.queueNumber}.`
    : `Your appointment: ${slotText(u.date, u.time, lang)}, queue number ${u.queueNumber}.`;
}

/** Free slots to offer now, or a reply saying why there are none. */
export function slotsToOffer(input: Pick<ChatInput, 'schedule' | 'appointments' | 'nowAbs'>): FreeSlot[] {
  if (!hasSchedule(input.schedule)) return [];
  return findFreeSlots(input.schedule, input.appointments, input.nowAbs + MIN_LEAD_MIN, { limit: OFFERED_SLOTS, horizonDays: 30 });
}

export function offerText(slots: FreeSlot[], lang: ChatLang, note?: string): string {
  const lines = slots.map((s, i) => `${i + 1} - ${slotText(s.date, s.time, lang)}`);
  const head = lang === 'ar' ? 'المواعيد المتاحة. أرسل رقم الموعد الذي يناسبك:' : 'Free appointments. Send the number that suits you:';
  const tail = lang === 'ar' ? '0 - إلغاء' : '0 - Cancel';
  return [note, head, ...lines, tail].filter(Boolean).join('\n');
}

function noSlots(input: ChatInput, lang: ChatLang): string {
  const call = input.clinicPhone ? (lang === 'ar' ? ` يرجى الاتصال بالعيادة: ${input.clinicPhone}` : ` Please call the clinic: ${input.clinicPhone}`) : '';
  if (!hasSchedule(input.schedule)) {
    return (lang === 'ar' ? 'الحجز عبر واتساب غير متاح حالياً.' : 'Booking over WhatsApp is not available right now.') + call;
  }
  return (lang === 'ar' ? 'لا توجد مواعيد متاحة خلال الثلاثين يوماً القادمة.' : 'There are no free appointments in the next 30 days.') + call;
}

function validName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 3 || name.length > 60) return null;
  if (!/^[\p{L}\s.'-]+$/u.test(name)) return null;
  if (name.split(' ').length < 2) return null;
  return name;
}

function startBooking(input: ChatInput, lang: ChatLang, now: number, name?: string): ChatResult {
  if (input.upcoming) {
    const more = lang === 'ar' ? 'لإلغائه أرسل: إلغاء' : 'To cancel it, send: cancel';
    return { lang, session: { stage: 'idle', updatedAt: now }, replies: [`${upcomingText(input.upcoming, lang)}\n${more}`] };
  }
  const slots = slotsToOffer(input);
  if (slots.length === 0) return { lang, session: { stage: 'idle', updatedAt: now }, replies: [noSlots(input, lang)] };
  if (!input.patient && !name) {
    return {
      lang,
      session: { stage: 'await_name', updatedAt: now },
      replies: [lang === 'ar' ? 'لحجز موعد، أرسل اسم المريض الثلاثي.' : "To book, send the patient's full name."],
    };
  }
  return { lang, session: { stage: 'await_slot', slots, name, updatedAt: now }, replies: [offerText(slots, lang)] };
}

export function handlePatientMessage(input: ChatInput): ChatResult {
  const now = input.nowAbs;
  const text = normalizeChatText(input.text);
  const live = input.session && now - input.session.updatedAt <= SESSION_TTL_MIN ? input.session : undefined;
  const lang = detectLang(input.text, live?.lang ?? input.lang ?? 'ar');
  const r = handle(input, text, lang, now, live ?? { stage: 'idle', updatedAt: now });
  return { ...r, session: { ...r.session, lang } };
}

function handle(input: ChatInput, text: string, lang: ChatLang, now: number, fresh: ChatSession): ChatResult {
  const idle: ChatSession = { stage: 'idle', updatedAt: now };

  // Waiting for the patient's name.
  if (fresh.stage === 'await_name') {
    if (text === '0' || has(text, CANCEL)) return { lang, session: idle, replies: [lang === 'ar' ? 'تم. لم يُحجز شيء.' : 'OK. Nothing was booked.'] };
    const name = validName(input.text);
    if (!name) {
      return {
        lang,
        session: { ...fresh, updatedAt: now },
        replies: [lang === 'ar' ? 'يرجى إرسال الاسم الثلاثي بالحروف فقط، أو 0 للإلغاء.' : 'Please send the full name in letters only, or 0 to stop.'],
      };
    }
    return startBooking(input, lang, now, name);
  }

  // Choosing one of the offered slots.
  if (fresh.stage === 'await_slot') {
    if (text === '0' || has(text, CANCEL)) return { lang, session: idle, replies: [lang === 'ar' ? 'تم. لم يُحجز شيء.' : 'OK. Nothing was booked.'] };
    const n = /^\d+$/.test(text) ? Number(text) : NaN;
    const slot = Number.isInteger(n) && n >= 1 ? fresh.slots[n - 1] : undefined;
    if (!slot) return { lang, session: { ...fresh, updatedAt: now }, replies: [offerText(fresh.slots, lang, lang === 'ar' ? 'لم أفهم الرقم.' : 'I did not understand that number.')] };
    return { lang, session: idle, replies: [], action: { kind: 'book', date: slot.date, time: slot.time, fullName: fresh.name } };
  }

  // Confirming a cancellation.
  if (fresh.stage === 'await_cancel') {
    if (YES.includes(text)) return { lang, session: idle, replies: [], action: { kind: 'cancel', appointmentId: fresh.appointmentId } };
    if (NO.includes(text) || text === '0') return { lang, session: idle, replies: [lang === 'ar' ? 'لم يُلغَ الموعد.' : 'Your appointment was kept.'] };
    return { lang, session: { ...fresh, updatedAt: now }, replies: [lang === 'ar' ? 'أرسل 1 لتأكيد الإلغاء أو 2 للإبقاء على الموعد.' : 'Send 1 to cancel or 2 to keep the appointment.'] };
  }

  // No conversation in progress.
  if (text === '2' || has(text, STATUS)) {
    return {
      lang,
      session: idle,
      replies: [input.upcoming ? upcomingText(input.upcoming, lang) : lang === 'ar' ? 'لا يوجد لديك موعد قادم. للحجز أرسل: حجز' : 'You have no upcoming appointment. To book, send: book'],
    };
  }
  if (text === '3' || has(text, CANCEL)) {
    if (!input.upcoming) return { lang, session: idle, replies: [lang === 'ar' ? 'لا يوجد لديك موعد قادم لإلغائه.' : 'You have no upcoming appointment to cancel.'] };
    return {
      lang,
      session: { stage: 'await_cancel', appointmentId: input.upcoming.id, updatedAt: now },
      replies: [`${upcomingText(input.upcoming, lang)}\n${lang === 'ar' ? 'هل تريد إلغاءه؟ 1 - نعم، 2 - لا' : 'Cancel it? 1 - Yes, 2 - No'}`],
    };
  }
  if (text === '1' || has(text, BOOK)) return startBooking(input, lang, now);
  return { lang, session: idle, replies: [menu(lang, input.clinicName)] };
}

/** Reply after the store booked the slot. */
export function bookedText(date: string, time: string, queueNumber: number, lang: ChatLang, clinicName: string): string {
  return lang === 'ar'
    ? `تم حجز موعدك في ${clinicName}: ${slotText(date, time, lang)}، رقم الدور ${queueNumber}. لإلغائه أرسل: إلغاء`
    : `Your appointment at ${clinicName} is booked: ${slotText(date, time, lang)}, queue number ${queueNumber}. To cancel, send: cancel`;
}

export function cancelledText(lang: ChatLang): string {
  return lang === 'ar' ? 'تم إلغاء موعدك. للحجز من جديد أرسل: حجز' : 'Your appointment was cancelled. To book again, send: book';
}

export function slotTakenText(lang: ChatLang): string {
  return lang === 'ar' ? 'عذراً، حُجز هذا الموعد للتو.' : 'Sorry, that time was just taken.';
}
