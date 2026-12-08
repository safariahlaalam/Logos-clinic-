// Server side of the patient WhatsApp chat: loads the patient and schedule from
// the clinic store, runs the pure conversation, and books or cancels through
// the store (the same schedule checks as reception, inside one transaction).
// Callers must have refreshed lanSyncStore.

import { lanSyncStore } from '@/lib/lan-sync-store';
import { isBookingRejected, localNowAbs } from '@/lib/scheduling/schedule';
import {
  bookedText,
  cancelledText,
  handlePatientMessage,
  offerText,
  slotTakenText,
  slotsToOffer,
  SESSION_TTL_MIN,
  type ChatSession,
  type ChatUpcoming,
} from '@/lib/whatsapp/patient-chat';
import { localPhone, phoneKey } from '@/lib/whatsapp/outbox-rules';

const ACTIVE = new Set(['scheduled', 'arrived', 'waiting', 'delayed', 'in_consultation']);

const g = globalThis as unknown as { __logosChatSessions?: Map<string, ChatSession> };
const sessions = (g.__logosChatSessions ??= new Map<string, ChatSession>());

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The clinic patient with this WhatsApp number and their next active booking. */
export function findChatPatient(rawPhone: string) {
  const key = phoneKey(rawPhone);
  const snap = lanSyncStore.getSnapshot();
  const patient = key ? snap.patients.find((p) => phoneKey(p.phone) === key) : undefined;
  const today = todayIso();
  const next = patient
    ? snap.appointments
        .filter((a) => a.patientId === patient.id && ACTIVE.has(a.status) && (a.shiftDate ?? a.appointmentDate) >= today)
        .sort((a, b) => `${a.appointmentDate} ${a.scheduledTime}`.localeCompare(`${b.appointmentDate} ${b.scheduledTime}`))[0]
    : undefined;
  const upcoming: ChatUpcoming | undefined = next
    ? { id: next.id, date: next.appointmentDate, time: next.scheduledTime, queueNumber: next.queueNumber }
    : undefined;
  return { patient, upcoming };
}

/** Handles one incoming text and returns the replies to send. */
export async function runPatientChat(params: { phone: string; text: string; clinicPhone?: string }): Promise<string[]> {
  const key = phoneKey(params.phone);
  if (!key) return [];
  const snap = lanSyncStore.getSnapshot();
  const { patient, upcoming } = findChatPatient(key);
  const clinicName = snap.clinicNameAr || snap.clinicNameEn || 'LOGOS Clinic';
  const nowAbs = localNowAbs();
  const base = {
    nowAbs,
    patient: patient ? { id: patient.id, fullName: patient.fullName } : undefined,
    upcoming,
    schedule: snap.schedule,
    appointments: snap.appointments,
    clinicName,
    clinicPhone: params.clinicPhone,
    lang: patient?.preferredLanguage === 'en' ? ('en' as const) : ('ar' as const),
  };
  const result = handlePatientMessage({ ...base, text: params.text, session: sessions.get(key) });
  sessions.set(key, result.session);
  const { action, lang } = result;
  if (!action) return result.replies;

  if (action.kind === 'cancel') {
    // Only the patient's own active booking can be cancelled from WhatsApp.
    const apt = lanSyncStore.getSnapshot().appointments.find((a) => a.id === action.appointmentId);
    if (!apt || apt.patientId !== patient?.id || !ACTIVE.has(apt.status) || apt.status === 'in_consultation') {
      return [lang === 'ar' ? 'لا يمكن إلغاء هذا الموعد من واتساب. يرجى الاتصال بالعيادة.' : 'This appointment cannot be cancelled over WhatsApp. Please call the clinic.'];
    }
    await lanSyncStore.transaction(() => lanSyncStore.updateAppointmentStatus({ appointmentId: apt.id, status: 'cancelled', postponeReason: 'Cancelled by the patient on WhatsApp' }));
    return [cancelledText(lang)];
  }

  const fullName = patient?.fullName ?? action.fullName;
  if (!fullName) return [];
  try {
    const r = await lanSyncStore.transaction(() =>
      lanSyncStore.registerPatientAndBook({
        fullName,
        phone: patient?.phone ?? localPhone(key),
        // Writing to the clinic is consent to be answered here.
        whatsappConsent: true,
        appointmentDate: action.date,
        scheduledTime: action.time,
        visitKind: 'consultation',
        feeIqd: 25000,
        notes: 'Booked by the patient on WhatsApp',
      })
    );
    return [bookedText(r.appointment.appointmentDate, r.appointment.scheduledTime, r.appointment.queueNumber, lang, clinicName)];
  } catch (err) {
    if (!isBookingRejected(err)) throw err;
    // Someone else took it (or the clinic closed it) meanwhile: offer what is free now.
    const now = lanSyncStore.getSnapshot();
    const slots = slotsToOffer({ schedule: now.schedule, appointments: now.appointments, nowAbs });
    if (slots.length === 0) {
      sessions.set(key, { stage: 'idle', updatedAt: nowAbs });
      return [slotTakenText(lang)];
    }
    sessions.set(key, { stage: 'await_slot', slots, name: patient ? undefined : action.fullName, updatedAt: nowAbs });
    return [offerText(slots, lang, slotTakenText(lang))];
  }
}

/** True while the patient is in the middle of a booking or cancellation. */
export function hasActiveChat(rawPhone: string): boolean {
  const s = sessions.get(phoneKey(rawPhone));
  return !!s && s.stage !== 'idle' && localNowAbs() - s.updatedAt <= SESSION_TTL_MIN;
}

/** For tests. */
export function resetChatSessions() {
  sessions.clear();
}
