// What to do with a change saved while offline once the server answers its
// replay. Pure, shared by the sync hook and its tests.
//
// * Each queued change carries its change id (so a repeat is answered as
//   already done) and who saved it: it is replayed only while that person is
//   signed in on this browser; otherwise it is held and shown to staff.
//
// * 2xx: done.
// * 4xx: the server refused it (slot taken, clinic closed, no permission,
//   invalid). Retrying will not help, so it leaves the queue and staff are told.
// * 5xx or no answer: kept and tried again later.

import type { ClinicalEncounterDraft } from '@/lib/lan-sync-store';

export type ReplayOutcome = 'done' | 'rejected' | 'retry' | 'held';

export function replayOutcome(status: number | null, code?: unknown): ReplayOutcome {
  if (status === null) return 'retry';
  // Signed-in person changed between reading the queue and sending: keep it for its author.
  if (code === 'AUTHOR_CHANGED') return 'held';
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
  /** Visit notes refused because they changed elsewhere: kept so the doctor can open their version. */
  draft?: ClinicalEncounterDraft;
}

export interface QueuedMutation {
  id: string;
  body: Record<string, unknown>;
  createdAt: number;
  /** User id and name of who saved it (absent on items queued by older versions). */
  author?: string;
  authorName?: string;
}

/** Changes this person may replay now, and changes held for someone else. */
export function splitByAuthor(queue: QueuedMutation[], me: string): { mine: QueuedMutation[]; held: QueuedMutation[] } {
  const mine: QueuedMutation[] = [];
  const held: QueuedMutation[] = [];
  for (const q of queue) (!q.author || q.author === me ? mine : held).push(q);
  return { mine, held };
}

export interface HeldGroup {
  author: string;
  name: string;
  count: number;
}

export function heldGroups(held: QueuedMutation[]): HeldGroup[] {
  const map = new Map<string, HeldGroup>();
  for (const q of held) {
    const k = q.author ?? '';
    const g = map.get(k) ?? { author: k, name: q.authorName || k, count: 0 };
    g.count++;
    map.set(k, g);
  }
  return Array.from(map.values());
}

/**
 * The queue after a replay: the latest queue (changes may have been added
 * meanwhile) without the ones that were finished (done or refused).
 */
export function afterReplay(latest: QueuedMutation[], finished: Set<string>): QueuedMutation[] {
  return latest.filter((q) => !finished.has(q.id));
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
