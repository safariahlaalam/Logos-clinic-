// Queue intelligence from the clinic's own history. Pure and deterministic:
// typical consultation length by visit type, a live wait estimate for each
// checked-in patient, no-show rates (overall, by how far ahead the slot was
// booked, and per patient) and a cautious overbooking suggestion per shift.
// Below a minimum amount of history each figure says so instead of guessing.

import {
  bookedIn,
  dayNumber,
  hasSchedule,
  localNowAbs,
  minutesToTime,
  occurrencesStartingOn,
  toAbs,
  type ClinicSchedule,
} from '@/lib/scheduling/schedule';
import { bySeeOrder } from '@/lib/calendar/board';

export interface InsightItem {
  id: string;
  patientId: string;
  appointmentDate: string;
  scheduledTime: string;
  status: string;
  queueNumber: number;
  /** Set when the doctor changed the day's calling order. */
  seeOrder?: number;
  priority?: object;
  visitKind: string;
  shiftId?: string;
  shiftDate?: string;
  arrivedAt?: string;
  bookedAt?: string;
  consultStartedAt?: string;
  consultEndedAt?: string;
}

/** Fewer finished consultations than this and a visit type has no typical length. */
export const MIN_DURATION_SAMPLES = 5;
/** Fewer settled bookings than this and the clinic has no no-show rate. */
export const MIN_NOSHOW_HISTORY = 30;
/** A patient's own rate is used from this many settled bookings. */
export const MIN_PATIENT_HISTORY = 3;
/** A lead-time group's rate is used from this many settled bookings. */
export const MIN_BUCKET_HISTORY = 10;
/** Consultations longer than this (a forgotten "finish") are left out. */
export const MAX_CONSULT_MINUTES = 180;
/** Only the most recent consultations of each type count, so the figure follows change. */
export const RECENT_SAMPLES = 200;
export const DEFAULT_CONSULT_MINUTES = 15;

const businessDay = (a: InsightItem) => a.shiftDate ?? a.appointmentDate;
const absOf = (a: InsightItem) => toAbs(a.appointmentDate, a.scheduledTime);
/** An ISO time as clinic-local absolute minutes. */
export const isoToAbs = (iso: string | undefined): number | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : localNowAbs(d);
};
const localDateOf = (iso: string): string | null => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/* ------------------------------ durations ------------------------------ */

export interface DurationStat {
  samples: number;
  /** null below MIN_DURATION_SAMPLES. */
  medianMinutes: number | null;
  p80Minutes: number | null;
}

export interface DurationStats {
  all: DurationStat;
  byKind: Record<string, DurationStat>;
}

function stat(values: number[]): DurationStat {
  if (values.length < MIN_DURATION_SAMPLES) return { samples: values.length, medianMinutes: null, p80Minutes: null };
  const s = [...values].sort((a, b) => a - b);
  return { samples: values.length, medianMinutes: Math.round(quantile(s, 0.5)), p80Minutes: Math.round(quantile(s, 0.8)) };
}

/** Typical consultation length, from consultations with a recorded start and finish. */
export function consultDurations(items: InsightItem[]): DurationStats {
  const done = items
    .map((a) => {
      const start = isoToAbs(a.consultStartedAt);
      const end = isoToAbs(a.consultEndedAt);
      if (a.status !== 'completed' || start === null || end === null) return null;
      const minutes = end - start;
      return minutes >= 1 && minutes <= MAX_CONSULT_MINUTES ? { kind: a.visitKind, minutes, end } : null;
    })
    .filter((x): x is { kind: string; minutes: number; end: number } => x !== null)
    .sort((a, b) => b.end - a.end);

  const byKindValues: Record<string, number[]> = {};
  for (const d of done) {
    const list = (byKindValues[d.kind] ??= []);
    if (list.length < RECENT_SAMPLES) list.push(d.minutes);
  }
  const byKind: Record<string, DurationStat> = {};
  for (const [k, v] of Object.entries(byKindValues)) byKind[k] = stat(v);
  return { all: stat(done.slice(0, RECENT_SAMPLES).map((d) => d.minutes)), byKind };
}

export type DurationSource = 'visit_type' | 'all_visits' | 'slot_length' | 'default';

/** The length to plan with: this visit type, else all visits, else the slot length, else a default. */
export function typicalMinutes(
  stats: DurationStats,
  visitKind: string,
  slotMinutes?: number
): { minutes: number; source: DurationSource } {
  const own = stats.byKind[visitKind]?.medianMinutes;
  if (own) return { minutes: own, source: 'visit_type' };
  if (stats.all.medianMinutes) return { minutes: stats.all.medianMinutes, source: 'all_visits' };
  if (slotMinutes && slotMinutes > 0) return { minutes: slotMinutes, source: 'slot_length' };
  return { minutes: DEFAULT_CONSULT_MINUTES, source: 'default' };
}

/* ------------------------------ wait estimate ------------------------------ */

export interface WaitEstimate {
  /** 1 = next to go in. */
  position: number;
  waitMinutes: number;
  /** Clinic-local HH:mm. */
  expectedTime: string;
  source: DurationSource;
}

const IN_LINE = new Set(['arrived', 'waiting', 'delayed']);

/**
 * Wait for each checked-in patient of one business day. The patient in the
 * room has their typical length minus the time already spent (at least two
 * minutes left). Patients go in by booked time, then queue number; a booked
 * patient who arrived early is not expected before their slot.
 */
export function waitEstimates(
  dayItems: InsightItem[],
  nowAbs: number,
  stats: DurationStats,
  slotMinutes?: number
): Map<string, WaitEstimate> {
  const out = new Map<string, WaitEstimate>();
  let cursor = nowAbs;

  const inRoom = dayItems.filter((a) => a.status === 'in_consultation');
  for (const a of inRoom) {
    const t = typicalMinutes(stats, a.visitKind, slotMinutes);
    const started = isoToAbs(a.consultStartedAt);
    const left = started === null ? t.minutes : Math.max(2, t.minutes - (nowAbs - started));
    cursor = Math.max(cursor, nowAbs + left);
  }

  // Checked in and not yet seen ("delayed" is used for both arrived and late patients).
  const inLine = dayItems.filter((a) => IN_LINE.has(a.status) && a.arrivedAt);
  // Once the doctor has set the day's order it decides; otherwise "see first" patients lead, then booking time.
  const ordered = inLine.some((a) => (a.seeOrder ?? 0) >= 1);
  const lead = (a: InsightItem) => (a.seeOrder !== undefined ? a.seeOrder : 1);
  const line = inLine.sort((a, b) =>
    ordered ? bySeeOrder(a, b) : lead(a) - lead(b) || (absOf(a) ?? 0) - (absOf(b) ?? 0) || a.queueNumber - b.queueNumber
  );

  line.forEach((a, i) => {
    const t = typicalMinutes(stats, a.visitKind, slotMinutes);
    const slot = a.bookedAt && !a.priority && !ordered ? absOf(a) : null;
    const start = slot !== null ? Math.max(cursor, slot) : cursor;
    out.set(a.id, { position: i + 1, waitMinutes: Math.max(0, start - nowAbs), expectedTime: minutesToTime(start), source: t.source });
    cursor = start + t.minutes;
  });
  return out;
}

/* ------------------------------ no-shows ------------------------------ */

export type LeadBucket = 'same_day' | 'd1_3' | 'd4_14' | 'd15_plus';
export const LEAD_BUCKETS: LeadBucket[] = ['same_day', 'd1_3', 'd4_14', 'd15_plus'];

export interface RateStat {
  settled: number;
  noShows: number;
  /** null below the minimum history for that group. */
  rate: number | null;
}

export interface NoShowStats {
  overall: RateStat;
  byLead: Record<LeadBucket, RateStat>;
  byPatient: Map<string, RateStat>;
  /** Bookings from earlier days never checked in or marked: counted as no-shows. */
  unmarked: number;
}

type Outcome = 'came' | 'no_show' | 'unmarked' | null;

/** came / no-show for a booked slot; null while it is still open or was moved or cancelled. */
export function outcomeOf(a: InsightItem, today: string): Outcome {
  if (!a.bookedAt) return null; // walk-ins always come
  if (a.status === 'no_show') return 'no_show';
  if (a.arrivedAt || a.consultStartedAt || a.status === 'completed' || a.status === 'in_consultation') return 'came';
  if ((a.status === 'scheduled' || a.status === 'delayed') && businessDay(a) < today) return 'unmarked';
  return null;
}

export function leadBucket(a: InsightItem): LeadBucket | null {
  const booked = a.bookedAt ? localDateOf(a.bookedAt) : null;
  const from = booked ? dayNumber(booked) : null;
  const to = dayNumber(businessDay(a));
  if (from === null || to === null) return null;
  const days = to - from;
  if (days <= 0) return 'same_day';
  if (days <= 3) return 'd1_3';
  if (days <= 14) return 'd4_14';
  return 'd15_plus';
}

const rate = (settled: number, noShows: number, min: number): RateStat => ({
  settled,
  noShows,
  rate: settled >= min ? noShows / settled : null,
});

export function noShowStats(items: InsightItem[], today: string): NoShowStats {
  let settled = 0;
  let noShows = 0;
  let unmarked = 0;
  const lead: Record<LeadBucket, [number, number]> = { same_day: [0, 0], d1_3: [0, 0], d4_14: [0, 0], d15_plus: [0, 0] };
  const patient = new Map<string, [number, number]>();

  for (const a of items) {
    const o = outcomeOf(a, today);
    if (!o) continue;
    const missed = o !== 'came';
    if (o === 'unmarked') unmarked++;
    settled++;
    if (missed) noShows++;
    const b = leadBucket(a);
    if (b) {
      lead[b][0]++;
      if (missed) lead[b][1]++;
    }
    const p = patient.get(a.patientId) ?? [0, 0];
    p[0]++;
    if (missed) p[1]++;
    patient.set(a.patientId, p);
  }

  const byLead = {} as Record<LeadBucket, RateStat>;
  for (const k of LEAD_BUCKETS) byLead[k] = rate(lead[k][0], lead[k][1], MIN_BUCKET_HISTORY);
  const byPatient = new Map<string, RateStat>();
  for (const [id, [s, n]] of patient) byPatient.set(id, rate(s, n, MIN_PATIENT_HISTORY));
  return { overall: rate(settled, noShows, MIN_NOSHOW_HISTORY), byLead, byPatient, unmarked };
}

/** A patient who missed at least two booked visits and a third or more of them. */
export function isFrequentNoShow(stats: NoShowStats, patientId: string): boolean {
  const p = stats.byPatient.get(patientId);
  return !!p && p.rate !== null && p.noShows >= 2 && p.rate >= 1 / 3;
}

/** Chance this open booking is missed: the patient's own rate, else its lead-time group, else the clinic's. */
export function noShowChance(stats: NoShowStats, a: InsightItem): number | null {
  const own = stats.byPatient.get(a.patientId)?.rate;
  if (own !== null && own !== undefined) return own;
  const b = leadBucket(a);
  const group = b ? stats.byLead[b].rate : null;
  return group ?? stats.overall.rate;
}

/* ------------------------------ overbooking ------------------------------ */

export interface ShiftOverbooking {
  shiftId: string;
  start: string;
  end: string;
  label?: string;
  capacity: number;
  booked: number;
  /** Open bookings (not yet arrived) and how many of them are expected to be missed. */
  open: number;
  expectedNoShows: number | null;
  /** Extra bookings that are reasonable beyond capacity; null without enough history. */
  suggestedExtra: number | null;
}

/**
 * Per shift on a date: expected missed bookings and a cautious number of extra
 * bookings (rounded down, at most a tenth of the shift's capacity, at least one
 * place when any is suggested). Only a suggestion: booking rules are unchanged.
 */
export function overbookingFor(
  schedule: ClinicSchedule | undefined,
  items: InsightItem[],
  date: string,
  stats: NoShowStats
): ShiftOverbooking[] {
  if (!hasSchedule(schedule)) return [];
  return occurrencesStartingOn(schedule, date).map((occ) => {
    const inShift = items.filter((a) => {
      const abs = absOf(a);
      return abs !== null && abs >= occ.startAbs && abs < occ.endAbs;
    });
    const booked = bookedIn(occ, items).length;
    const open = inShift.filter((a) => a.bookedAt && !a.arrivedAt && (a.status === 'scheduled' || a.status === 'delayed'));
    let expected: number | null = null;
    if (stats.overall.rate !== null) {
      expected = 0;
      for (const a of open) expected += noShowChance(stats, a) ?? 0;
      expected = Math.round(expected * 10) / 10;
    }
    const cap = Math.max(1, Math.floor(occ.capacity / 10));
    return {
      shiftId: occ.shiftId,
      start: occ.start,
      end: occ.end,
      label: occ.label,
      capacity: occ.capacity,
      booked,
      open: open.length,
      expectedNoShows: expected,
      suggestedExtra: expected === null ? null : Math.min(Math.floor(expected), cap),
    };
  });
}
