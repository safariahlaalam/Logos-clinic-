// What to do with a change saved while offline once the server answers its
// replay. Pure, shared by the sync hook and its tests.
//
// * 2xx: done.
// * 4xx: the server refused it (slot taken, clinic closed, no permission,
//   invalid). Retrying will not help, so it leaves the queue and staff are told.
// * 5xx or no answer: kept and tried again later.

export type ReplayOutcome = 'done' | 'rejected' | 'retry';

export function replayOutcome(status: number | null): ReplayOutcome {
  if (status === null) return 'retry';
  if (status >= 200 && status < 300) return 'done';
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return 'rejected';
  return 'retry';
}

export interface OfflineRejection {
  id: string;
  action: string;
  /** What the change was, for staff. */
  what: [string, string];
  code?: string;
  error?: string;
  /** When it was saved offline (ms). */
  savedAt: number;
}

/** Keep the list short: the newest 20. */
export const MAX_REJECTIONS = 20;

function str(v: unknown): string {
  return typeof v === 'string' ? v.slice(0, 80) : '';
}

/** A short description of a queued change, in Arabic and English. */
export function describeQueued(body: Record<string, unknown>): [string, string] {
  const p = (body.payload ?? {}) as Record<string, unknown>;
  switch (body.action) {
    case 'register_and_book': {
      const when = [str(p.appointmentDate), str(p.scheduledTime)].filter(Boolean).join(' ');
      return [`حجز ${str(p.fullName)}${when ? ` (${when})` : ''}`, `Booking for ${str(p.fullName)}${when ? ` (${when})` : ''}`];
    }
    case 'update_appointment_status':
      return [`تغيير حالة موعد إلى ${str(p.status)}`, `Appointment status change to ${str(p.status)}`];
    case 'save_encounter':
      return ['حفظ ملاحظات زيارة', 'Visit notes'];
    case 'add_expense':
      return ['إضافة مصروف', 'New expense'];
    default:
      return ['تعديل محفوظ دون اتصال', 'A change saved offline'];
  }
}
