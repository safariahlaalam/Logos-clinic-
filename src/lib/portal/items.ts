// Patient portal (PP1): what a clinic publishes, built from its own records.
// Server-only, no storage and no network.
//
// Published per patient (keyed by a SHA-256 of the phone number):
//  - bookings from 90 days ago onwards, with whether the patient may cancel;
//  - issued invoices of the last 12 months with their receipts;
//  - a child's vaccination card;
//  - visit summaries, only after a doctor releases that visit.
// Bookings, invoices and vaccination cards are released while the portal is
// on; any item can be withdrawn by the clinic and is then deleted from the
// portal. Plus one clinic item: names and the free slots patients may request.

import crypto from 'node:crypto';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { invoiceTotals } from '@/lib/finance/billing';
import { phoneKey } from '@/lib/whatsapp/outbox-rules';
import { MIN_LEAD_MIN } from '@/lib/whatsapp/patient-chat';
import { findFreeSlots, hasSchedule, type FreeSlot } from '@/lib/scheduling/schedule';

export { PORTAL_NOTICE_VERSION } from '@/lib/portal/notice';
export const BOOKING_HISTORY_DAYS = 90;
export const INVOICE_HISTORY_DAYS = 365;
export const PORTAL_SLOTS = 6;

export type PortalKind = 'clinic' | 'booking' | 'invoice' | 'vaccination_card' | 'visit_summary';

export interface PortalItem {
  key: string;
  kind: PortalKind;
  /** '' for the clinic item. */
  phoneHash: string;
  patientName: string;
  /** Opaque per-patient reference (several patients may share a phone). */
  patientRef: string;
  date: string;
  data: Record<string, unknown>;
}

export interface PortalState {
  enabled: boolean;
  changedAt: string;
  changedBy: string;
  /** Visit summaries released by a doctor (visit id → who and when). */
  releases: Record<string, { at: string; by: string }>;
  /** Items the clinic withdrew (item key → who and when). */
  withdrawn: Record<string, { at: string; by: string }>;
  /** Item key → hash of what the portal holds now. Server-only. */
  published?: Record<string, string>;
  /** Delete everything on the portal before the next publish (after switching off, or on first publish). */
  resetPending?: boolean;
  lastSyncAt?: string;
  lastError?: string;
  lastErrorAt?: string;
  /** Recent booking and cancellation requests from patients and what happened. */
  requestLog?: Array<{ id: string; kind: 'book' | 'cancel'; at: string; status: 'done' | 'rejected'; reason?: string; patientId?: string }>;
}

/** The phone as patients type it and as the clinic stores it give the same hash. */
export const phoneHashOf = (raw: string) => {
  const k = phoneKey(raw);
  return k ? crypto.createHash('sha256').update(`logos-portal:${k}`).digest('hex') : '';
};
export const patientRefOf = (patientId: string) => crypto.createHash('sha256').update(`logos-portal-patient:${patientId}`).digest('hex').slice(0, 20);
export const itemHash = (i: PortalItem) => crypto.createHash('sha256').update(JSON.stringify(i)).digest('hex');

/** Only mobile numbers can receive the WhatsApp sign-in code. */
export const portalPhone = (raw: string) => {
  const k = phoneKey(raw);
  return /^9647\d{9}$/.test(k) ? k : '';
};

/** Free slots patients may request: the same lead time and horizon as the WhatsApp chat. */
export function portalSlots(s: Pick<ClinicSyncSnapshot, 'schedule' | 'appointments'>, nowAbs: number, limit: number): FreeSlot[] {
  if (!hasSchedule(s.schedule)) return [];
  return findFreeSlots(s.schedule, s.appointments, nowAbs + MIN_LEAD_MIN, { limit, horizonDays: 30 });
}

const ACTIVE = new Set(['scheduled', 'arrived', 'waiting', 'delayed']);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function buildPortalItems(s: ClinicSyncSnapshot, today: string, nowAbs: number): PortalItem[] {
  const state = s.portal;
  if (!state?.enabled) return [];
  const withdrawn = state.withdrawn ?? {};
  const items: PortalItem[] = [];
  const push = (i: PortalItem) => {
    if (!withdrawn[i.key]) items.push(i);
  };

  const slots = portalSlots(s, nowAbs, PORTAL_SLOTS);
  items.push({
    key: 'clinic',
    kind: 'clinic',
    phoneHash: '',
    patientName: '',
    patientRef: '',
    date: today,
    data: { nameAr: s.clinicNameAr, nameEn: s.clinicNameEn, bookingOpen: slots.length > 0, slots: slots.map((x) => ({ date: x.date, time: x.time })) },
  });

  const patients = new Map<string, { hash: string; name: string; ref: string }>();
  for (const p of s.patients ?? []) {
    if (!portalPhone(p.phone)) continue;
    patients.set(p.id, { hash: phoneHashOf(p.phone), name: p.fullName, ref: patientRefOf(p.id) });
  }

  const fromBookings = addDays(today, -BOOKING_HISTORY_DAYS);
  for (const a of s.appointments ?? []) {
    const p = patients.get(a.patientId);
    const day = a.shiftDate ?? a.appointmentDate;
    if (!p || day < fromBookings) continue;
    push({
      key: `booking:${a.id}`,
      kind: 'booking',
      phoneHash: p.hash,
      patientName: p.name,
      patientRef: p.ref,
      date: a.appointmentDate,
      data: { appointmentId: a.id, date: a.appointmentDate, time: a.scheduledTime, queueNumber: a.queueNumber, status: a.status, cancellable: ACTIVE.has(a.status) && day >= today },
    });
  }

  const fromInvoices = addDays(today, -INVOICE_HISTORY_DAYS);
  for (const inv of s.invoices ?? []) {
    const p = patients.get(inv.patientId);
    if (!p || inv.status !== 'issued' || inv.date < fromInvoices) continue;
    const t = invoiceTotals(inv, s.payments ?? []);
    push({
      key: `invoice:${inv.id}`,
      kind: 'invoice',
      phoneHash: p.hash,
      patientName: p.name,
      patientRef: p.ref,
      date: inv.date,
      data: {
        number: inv.number,
        date: inv.date,
        lines: inv.lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPriceIqd: l.unitPriceIqd })),
        discountIqd: inv.discountIqd,
        totalIqd: t.totalIqd,
        paidIqd: t.netPaidIqd,
        balanceIqd: t.balanceIqd,
        status: t.status,
        receipts: (s.payments ?? [])
          .filter((x) => x.invoiceId === inv.id)
          .map((x) => ({ number: x.number, date: x.date, amountIqd: x.amountIqd, kind: x.kind, method: x.method })),
      },
    });
  }

  for (const pt of s.patients ?? []) {
    const p = patients.get(pt.id);
    const records = pt.pediatric?.vaccinations ?? [];
    if (!p || records.length === 0) continue;
    push({
      key: `vaccines:${pt.id}`,
      kind: 'vaccination_card',
      phoneHash: p.hash,
      patientName: p.name,
      patientRef: p.ref,
      date: records.map((r) => r.givenOn).sort().reverse()[0] ?? today,
      data: { records: [...records].sort((a, b) => a.givenOn.localeCompare(b.givenOn)).map((r) => ({ vaccine: r.vaccine, dose: r.doseLabel ?? '', givenOn: r.givenOn })) },
    });
  }

  for (const v of s.visits ?? []) {
    const p = patients.get(v.patientId);
    if (!p || !state.releases?.[v.id]) continue;
    const c = v.versions[v.versions.length - 1]?.content;
    if (!c) continue;
    push({
      key: `summary:${v.id}`,
      kind: 'visit_summary',
      phoneHash: p.hash,
      patientName: p.name,
      patientRef: p.ref,
      date: v.date,
      data: {
        date: v.date,
        diagnosis: c.diagnosisPrimary ?? '',
        advice: c.clinicalAdvice ?? '',
        medicines: (c.prescriptionItems ?? []).map((m) => ({ drugName: m.drugName, dosage: m.dosage, frequency: m.frequency, duration: m.duration, instructions: m.instructions })),
      },
    });
  }
  return items;
}

/** What changed since the last publish. */
export function diffItems(items: PortalItem[], published: Record<string, string>) {
  const next: Record<string, string> = {};
  const upserts: PortalItem[] = [];
  for (const i of items) {
    const h = itemHash(i);
    next[i.key] = h;
    if (published[i.key] !== h) upserts.push(i);
  }
  const deletes = Object.keys(published).filter((k) => !(k in next));
  return { upserts, deletes, next };
}

/* ------------------------- hosted-side checks ------------------------- */

const KEY_RE = /^(clinic|(booking|invoice|vaccines|summary):[A-Za-z0-9_.:-]{1,100})$/;
const KINDS: PortalKind[] = ['clinic', 'booking', 'invoice', 'vaccination_card', 'visit_summary'];
const KIND_PREFIX: Record<PortalKind, string> = { clinic: 'clinic', booking: 'booking', invoice: 'invoice', vaccination_card: 'vaccines', visit_summary: 'summary' };
export const MAX_ITEM_BYTES = 20_000;

/** Checks one published item. Returns the reason it is refused, or null. */
export function itemProblem(i: unknown): string | null {
  if (!i || typeof i !== 'object') return 'not an object';
  const x = i as Record<string, unknown>;
  const keys = Object.keys(x).sort().join(',');
  if (keys !== 'data,date,key,kind,patientName,patientRef,phoneHash') return 'fields';
  if (typeof x.key !== 'string' || !KEY_RE.test(x.key)) return 'key';
  if (!KINDS.includes(x.kind as PortalKind) || x.key.split(':')[0] !== KIND_PREFIX[x.kind as PortalKind]) return 'kind';
  if (x.kind === 'clinic' ? x.phoneHash !== '' : typeof x.phoneHash !== 'string' || !/^[0-9a-f]{64}$/.test(x.phoneHash)) return 'phoneHash';
  if (typeof x.patientName !== 'string' || x.patientName.length > 120) return 'patientName';
  if (typeof x.patientRef !== 'string' || !/^([0-9a-f]{20})?$/.test(x.patientRef)) return 'patientRef';
  if (typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return 'date';
  if (!x.data || typeof x.data !== 'object' || Array.isArray(x.data)) return 'data';
  if (JSON.stringify(x).length > MAX_ITEM_BYTES) return 'too large';
  return null;
}

/* ------------------------------ requests ------------------------------ */

export type PortalRequest =
  | { id: string; kind: 'book'; phoneHash: string; patientRef: string; date: string; time: string }
  | { id: string; kind: 'cancel'; phoneHash: string; appointmentId: string };

export type RequestOutcome = { id: string; status: 'done' | 'rejected'; reason?: string };
