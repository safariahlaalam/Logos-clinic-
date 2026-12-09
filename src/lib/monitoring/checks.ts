// Proactive monitoring: fixed rules over the clinic's own data, run on a
// schedule on the clinic computer. Each rule that fires gives the numbers, the
// likely cause (read from the data, not guessed) and a suggested action. Pure:
// no I/O, no AI. An AI-written explanation is a separate, optional, charged step.

import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import type { PlatformRole } from '@/types/clinic-platform';
import { hasClinicPermission, type ClinicAccessPolicy, type ClinicPermissionAction } from '@/lib/rbac';
import { addDays, profitStatement } from '@/lib/finance/profit';
import { receivables } from '@/lib/finance/billing';
import { inventoryAlerts } from '@/lib/inventory/inventory';
import { recallWorkList } from '@/lib/retention/recall';
import { isoToAbs, leadBucket, outcomeOf, type LeadBucket } from '@/lib/scheduling/queue-insights';
import { toAbs } from '@/lib/scheduling/schedule';
import { profitInputsFrom } from '@/lib/ai/executive-tools';
import type { SignedVisit } from '@/lib/clinical/visits';

export type MonitorKind =
  | 'revenue_drop'
  | 'no_show_rise'
  | 'cancellation_rise'
  | 'long_waits'
  | 'missed_follow_ups'
  | 'stock'
  | 'unpaid_invoices'
  | 'incomplete_records';
export type MonitorArea = 'finance' | 'operations' | 'quality';
export type MonitorSeverity = 'warning' | 'critical';
export type FigureUnit = 'iqd' | 'pct' | 'count' | 'minutes' | 'days';

export interface MonitorFigure {
  key: string;
  labelAr: string;
  labelEn: string;
  value: number;
  unit: FigureUnit;
}

export type RecordIssue = 'no_vitals' | 'no_plan' | 'child_rx_no_weight';

export interface MonitorFinding {
  /** kind + the week it was found in: a dismissed finding comes back the next week if it still holds. */
  id: string;
  kind: MonitorKind;
  area: MonitorArea;
  severity: MonitorSeverity;
  titleAr: string;
  titleEn: string;
  figures: MonitorFigure[];
  causeAr: string;
  causeEn: string;
  actionAr: string;
  actionEn: string;
  /** Workspace section that resolves it. */
  section?: 'profit_insights' | 'billing' | 'inventory' | 'recall' | 'workspace';
  /** Incomplete visit records (clinical): patient code, visit date and what is missing. */
  refs?: Array<{ visitId: string; patientCode: string; date: string; issues: RecordIssue[] }>;
}

/* ------------------------------ thresholds ------------------------------ */

export const MONITOR = {
  /** Revenue: last 30 days against the 30 before; fires from a 20% drop on a base of at least 100,000 IQD. */
  revenueDropPct: 20,
  revenueCriticalPct: 40,
  revenueMinBaseIqd: 100_000,
  /** No-shows and cancellations: last 30 days against the 90 before. */
  rateMinRecent: 20,
  rateMinBaseline: 30,
  /** Rise of at least 5 percentage points and at least 1.3 times the baseline. */
  rateRisePoints: 5,
  rateRiseFactor: 1.3,
  /** Waits over the last 7 days: median above 30 minutes (60 critical), from 5 waits. */
  waitMinSamples: 5,
  waitMedianMinutes: 30,
  waitCriticalMinutes: 60,
  /** Waits longer than this are a forgotten status, not a wait. */
  waitMaxMinutes: 300,
  /** Follow-ups overdue this many days with no contact attempt. */
  followUpOverdueDays: 7,
  /** Unpaid invoices older than this many days. */
  unpaidAgeDays: 60,
  /** Signed visits of the last 30 days are checked for completeness. */
  recordDays: 30,
  childAgeYears: 18,
  maxRefs: 20,
} as const;

/* ------------------------------ helpers ------------------------------ */

const fig = (key: string, labelAr: string, labelEn: string, value: number, unit: FigureUnit): MonitorFigure => ({ key, labelAr, labelEn, value, unit });
const pct = (now: number, before: number) => (before === 0 ? 0 : Math.round(((now - before) / Math.abs(before)) * 100));
const ratePct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);
const fmt = (n: number) => n.toLocaleString('en-US');

/** Monday of the week containing the date (YYYY-MM-DD). */
export function weekKey(today: string): string {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, -((dow + 6) % 7));
}

const LEAD_LABEL: Record<LeadBucket, [string, string]> = {
  same_day: ['الحجز في اليوم نفسه', 'booked the same day'],
  d1_3: ['الحجز قبل 1 إلى 3 أيام', 'booked 1 to 3 days ahead'],
  d4_14: ['الحجز قبل 4 إلى 14 يوماً', 'booked 4 to 14 days ahead'],
  d15_plus: ['الحجز قبل 15 يوماً أو أكثر', 'booked 15 or more days ahead'],
};

type Appointment = ClinicSyncSnapshot['appointments'][number];
const businessDay = (a: Appointment) => a.shiftDate ?? a.appointmentDate;
const within = (d: string, from: string, to: string) => d >= from && d <= to;

/* ------------------------------ checks ------------------------------ */

function revenueDrop(s: ClinicSyncSnapshot, today: string): MonitorFinding | null {
  const inputs = profitInputsFrom(s);
  const curFrom = addDays(today, -29);
  const prevTo = addDays(curFrom, -1);
  const prevFrom = addDays(prevTo, -29);
  const a = profitStatement(inputs, curFrom, today);
  const b = profitStatement(inputs, prevFrom, prevTo);
  if (b.netRevenueIqd < MONITOR.revenueMinBaseIqd) return null;
  const change = pct(a.netRevenueIqd, b.netRevenueIqd);
  if (change > -MONITOR.revenueDropPct) return null;
  const visitsA = new Set(a.rows.map((r) => r.invoiceId)).size;
  const visitsB = new Set(b.rows.map((r) => r.invoiceId)).size;
  const perA = visitsA ? Math.round(a.netRevenueIqd / visitsA) : 0;
  const perB = visitsB ? Math.round(b.netRevenueIqd / visitsB) : 0;
  const visitsChange = pct(visitsA, visitsB);
  const perChange = pct(perA, perB);
  const refundsUp = a.refundsIqd - b.refundsIqd;
  let causeAr: string;
  let causeEn: string;
  let actionAr: string;
  let actionEn: string;
  if (refundsUp > 0 && refundsUp >= (b.netRevenueIqd - a.netRevenueIqd) / 2) {
    causeAr = `ارتفعت المبالغ المستردة بمقدار ${fmt(refundsUp)} دينار.`;
    causeEn = `Refunds rose by ${fmt(refundsUp)} IQD.`;
    actionAr = 'راجع أسباب الاسترداد في الفواتير والمدفوعات.';
    actionEn = 'Review the reasons for refunds in Billing.';
  } else if (visitsChange <= perChange) {
    causeAr = `زيارات مدفوعة أقل: ${visitsA} مقابل ${visitsB} (${visitsChange}%).`;
    causeEn = `Fewer paid visits: ${visitsA} against ${visitsB} (${visitsChange}%).`;
    actionAr = 'املأ المواعيد الفارغة من قائمة الاستدعاء وراجع عدم الحضور.';
    actionEn = 'Fill empty slots from the recall list and review no-shows.';
  } else {
    causeAr = `إيراد أقل لكل زيارة: ${fmt(perA)} مقابل ${fmt(perB)} دينار (${perChange}%).`;
    causeEn = `Less revenue per visit: ${fmt(perA)} against ${fmt(perB)} IQD (${perChange}%).`;
    actionAr = 'راجع الخصومات والأسعار في تبويب تسرب الإيرادات.';
    actionEn = 'Review discounts and prices in the revenue leaks tab.';
  }
  return {
    id: `revenue_drop:${weekKey(today)}`,
    kind: 'revenue_drop',
    area: 'finance',
    severity: change <= -MONITOR.revenueCriticalPct ? 'critical' : 'warning',
    titleAr: `انخفض صافي الإيراد ${Math.abs(change)}% في آخر 30 يوماً`,
    titleEn: `Net revenue fell ${Math.abs(change)}% in the last 30 days`,
    figures: [
      fig('current', 'آخر 30 يوماً', 'Last 30 days', a.netRevenueIqd, 'iqd'),
      fig('previous', 'الـ30 يوماً السابقة', 'Previous 30 days', b.netRevenueIqd, 'iqd'),
      fig('change', 'التغير', 'Change', change, 'pct'),
      fig('visits', 'زيارات مدفوعة الآن', 'Paid visits now', visitsA, 'count'),
      fig('visitsBefore', 'زيارات مدفوعة قبل', 'Paid visits before', visitsB, 'count'),
    ],
    causeAr,
    causeEn,
    actionAr,
    actionEn,
    section: 'profit_insights',
  };
}

/** Rate in [from, to] of bookings for which `hit` is true, among those `counted`. */
function windowRate(items: Appointment[], from: string, to: string, counted: (a: Appointment) => boolean, hit: (a: Appointment) => boolean) {
  let n = 0;
  let h = 0;
  const lead: Record<LeadBucket, [number, number]> = { same_day: [0, 0], d1_3: [0, 0], d4_14: [0, 0], d15_plus: [0, 0] };
  for (const a of items) {
    if (!within(businessDay(a), from, to) || !counted(a)) continue;
    n++;
    const x = hit(a);
    if (x) h++;
    const b = leadBucket(a);
    if (b) {
      lead[b][0]++;
      if (x) lead[b][1]++;
    }
  }
  return { n, h, rate: ratePct(h, n), lead };
}

function rateRise(
  s: ClinicSyncSnapshot,
  today: string,
  kind: 'no_show_rise' | 'cancellation_rise',
  counted: (a: Appointment) => boolean,
  hit: (a: Appointment) => boolean
): MonitorFinding | null {
  const recentTo = addDays(today, -1);
  const recentFrom = addDays(today, -30);
  const baseTo = addDays(recentFrom, -1);
  const baseFrom = addDays(baseTo, -89);
  const r = windowRate(s.appointments, recentFrom, recentTo, counted, hit);
  const b = windowRate(s.appointments, baseFrom, baseTo, counted, hit);
  if (r.n < MONITOR.rateMinRecent || b.n < MONITOR.rateMinBaseline) return null;
  if (r.rate - b.rate < MONITOR.rateRisePoints || r.rate < b.rate * MONITOR.rateRiseFactor) return null;
  // The booking lead time that rose the most (with enough bookings to say so).
  let worst: LeadBucket | null = null;
  let worstRise = 0;
  for (const k of Object.keys(r.lead) as LeadBucket[]) {
    const [rn, rh] = r.lead[k];
    const [bn, bh] = b.lead[k];
    if (rn < 10 || bn < 10) continue;
    const rise = ratePct(rh, rn) - ratePct(bh, bn);
    if (rise > worstRise) {
      worstRise = rise;
      worst = k;
    }
  }
  const noShow = kind === 'no_show_rise';
  const unmarked = noShow ? s.appointments.filter((a) => within(businessDay(a), recentFrom, recentTo) && outcomeOf(a, today) === 'unmarked').length : 0;
  let causeAr: string;
  let causeEn: string;
  if (noShow && unmarked >= Math.max(3, r.h / 2)) {
    causeAr = `${unmarked} من الحجوزات لم تُسجَّل كحضور أو غياب، فتُحسب غياباً.`;
    causeEn = `${unmarked} bookings were never marked as arrived or missed, so they count as no-shows.`;
  } else if (worst) {
    const rate = ratePct(r.lead[worst][1], r.lead[worst][0]);
    causeAr = `أكبر ارتفاع في ${LEAD_LABEL[worst][0]}: ${rate}%.`;
    causeEn = `The largest rise is for bookings ${LEAD_LABEL[worst][1]}: ${rate}%.`;
  } else {
    causeAr = 'الارتفاع موزّع على كل أوقات الحجز.';
    causeEn = 'The rise is spread across all booking lead times.';
  }
  return {
    id: `${kind}:${weekKey(today)}`,
    kind,
    area: 'operations',
    severity: r.rate >= b.rate * 2 ? 'critical' : 'warning',
    titleAr: noShow ? `ارتفع عدم الحضور إلى ${r.rate}%` : `ارتفعت الإلغاءات إلى ${r.rate}%`,
    titleEn: noShow ? `No-shows rose to ${r.rate}%` : `Cancellations rose to ${r.rate}%`,
    figures: [
      fig('recentRate', 'آخر 30 يوماً', 'Last 30 days', r.rate, 'pct'),
      fig('baselineRate', 'الـ90 يوماً السابقة', 'Previous 90 days', b.rate, 'pct'),
      fig('recentCount', noShow ? 'غياب' : 'إلغاء', noShow ? 'No-shows' : 'Cancellations', r.h, 'count'),
      fig('recentBookings', 'حجوزات', 'Bookings', r.n, 'count'),
      ...(noShow && unmarked ? [fig('unmarked', 'غير مسجّلة', 'Never marked', unmarked, 'count')] : []),
    ],
    causeAr,
    causeEn,
    actionAr:
      noShow && unmarked >= Math.max(3, r.h / 2)
        ? 'سجّل الحضور أو الغياب في نهاية كل يوم، وأرسل تذكير واتساب قبل الموعد بيوم.'
        : 'أرسل تذكير واتساب قبل الموعد بيوم، واطلب تأكيد الحجوزات البعيدة.',
    actionEn:
      noShow && unmarked >= Math.max(3, r.h / 2)
        ? 'Mark arrivals and no-shows at the end of each day, and send a WhatsApp reminder the day before.'
        : 'Send a WhatsApp reminder the day before and ask patients to confirm bookings made far ahead.',
    section: 'workspace',
  };
}

function longWaits(s: ClinicSyncSnapshot, today: string): MonitorFinding | null {
  const from = addDays(today, -6);
  const waits: Array<{ minutes: number; early: boolean }> = [];
  for (const a of s.appointments) {
    if (!within(businessDay(a), from, today) || !a.arrivedAt || !a.consultStartedAt) continue;
    const arrived = isoToAbs(a.arrivedAt);
    const started = isoToAbs(a.consultStartedAt);
    if (arrived === null || started === null) continue;
    const m = started - arrived;
    if (m < 0 || m > MONITOR.waitMaxMinutes) continue;
    const slot = a.bookedAt ? toAbs(a.appointmentDate, a.scheduledTime) : null;
    // Waiting mostly because the patient came well before their slot.
    const early = slot !== null && slot - arrived >= 15 && started - slot <= 10;
    waits.push({ minutes: m, early });
  }
  if (waits.length < MONITOR.waitMinSamples) return null;
  const sorted = waits.map((w) => w.minutes).sort((x, y) => x - y);
  const median = Math.round(sorted[Math.floor((sorted.length - 1) / 2)] / 2 + sorted[Math.ceil((sorted.length - 1) / 2)] / 2);
  if (median <= MONITOR.waitMedianMinutes) return null;
  const longest = sorted[sorted.length - 1];
  const earlyShare = Math.round((waits.filter((w) => w.early).length / waits.length) * 100);
  const early = earlyShare >= 50;
  return {
    id: `long_waits:${weekKey(today)}`,
    kind: 'long_waits',
    area: 'operations',
    severity: median > MONITOR.waitCriticalMinutes ? 'critical' : 'warning',
    titleAr: `متوسط الانتظار ${median} دقيقة في آخر 7 أيام`,
    titleEn: `Median wait was ${median} minutes over the last 7 days`,
    figures: [
      fig('median', 'الوسيط', 'Median', median, 'minutes'),
      fig('longest', 'الأطول', 'Longest', longest, 'minutes'),
      fig('samples', 'مرضى', 'Patients', waits.length, 'count'),
      fig('earlyShare', 'حضروا قبل موعدهم بكثير', 'Came well before their slot', earlyShare, 'pct'),
    ],
    causeAr: early ? `${earlyShare}% من المنتظرين حضروا قبل موعدهم بربع ساعة أو أكثر.` : 'المعاينات تتأخر عن مواعيدها، لا حضور المرضى مبكراً.',
    causeEn: early ? `${earlyShare}% of those waiting came 15 minutes or more before their slot.` : 'Consultations run behind their slots; patients are not simply arriving early.',
    actionAr: early ? 'اطلب من المرضى الحضور قبل الموعد بعشر دقائق فقط.' : 'قارن مدة المعاينة الفعلية بطول الموعد في الجدول، وقلّل الحجز الزائد.',
    actionEn: early ? 'Ask patients to arrive only 10 minutes before their slot.' : 'Compare actual consultation length with the slot length in the schedule, and book fewer extra patients.',
    section: 'workspace',
  };
}

function missedFollowUps(s: ClinicSyncSnapshot, today: string): MonitorFinding | null {
  if (!s.recall) return null;
  const list = recallWorkList(s.recall, s.patients, s.appointments, today).filter((r) => r.overdueDays >= MONITOR.followUpOverdueDays && r.attempts === 0);
  if (!list.length) return null;
  const oldest = Math.max(...list.map((r) => r.overdueDays));
  const followUps = list.filter((r) => r.kind === 'follow_up').length;
  return {
    id: `missed_follow_ups:${weekKey(today)}`,
    kind: 'missed_follow_ups',
    area: 'operations',
    severity: oldest >= 30 ? 'critical' : 'warning',
    titleAr: `${list.length} مريضاً تأخرت متابعتهم دون أي اتصال`,
    titleEn: `${list.length} patients are overdue for follow-up with no contact`,
    figures: [
      fig('patients', 'مرضى', 'Patients', list.length, 'count'),
      fig('followUps', 'مراجعات محددة', 'Booked follow-ups', followUps, 'count'),
      fig('oldest', 'أقدم تأخير', 'Longest overdue', oldest, 'days'),
    ],
    causeAr: `مستحقون منذ ${MONITOR.followUpOverdueDays} أيام أو أكثر ولم تُسجَّل أي محاولة اتصال.`,
    causeEn: `Due ${MONITOR.followUpOverdueDays} or more days ago and no contact attempt was recorded.`,
    actionAr: 'افتح قائمة الاستدعاء واتصل بهم أو أرسل رسالة.',
    actionEn: 'Open the recall list and call or message them.',
    section: 'recall',
  };
}

function stock(s: ClinicSyncSnapshot, today: string): MonitorFinding | null {
  if (!s.inventory) return null;
  const alerts = inventoryAlerts(s.inventory, today);
  if (!alerts.length) return null;
  const count = (k: string) => alerts.filter((a) => a.kind === k).length;
  const expired = count('expired');
  const out = count('out_of_stock');
  const expiring = count('expiring');
  const low = count('low_stock');
  const shortfall = count('shortfall');
  const names = Array.from(new Set(alerts.map((a) => s.inventory!.items.find((i) => i.id === a.itemId)?.name).filter(Boolean))).slice(0, 3) as string[];
  return {
    id: `stock:${weekKey(today)}`,
    kind: 'stock',
    area: 'operations',
    severity: expired || out ? 'critical' : 'warning',
    titleAr: expired || out ? 'مواد منتهية الصلاحية أو نافدة' : 'مواد قاربت على النفاد أو انتهاء الصلاحية',
    titleEn: expired || out ? 'Stock is expired or out' : 'Stock is running low or expiring soon',
    figures: [
      fig('expired', 'منتهية الصلاحية', 'Expired batches', expired, 'count'),
      fig('out', 'نافدة', 'Out of stock', out, 'count'),
      fig('expiring', 'تنتهي قريباً', 'Expiring soon', expiring, 'count'),
      fig('low', 'منخفضة', 'Low stock', low, 'count'),
      ...(shortfall ? [fig('shortfall', 'صُرفت دون رصيد', 'Used without stock', shortfall, 'count')] : []),
    ].filter((f) => f.value > 0),
    causeAr: `أكثر المواد تأثراً: ${names.join('، ')}.`,
    causeEn: `Most affected: ${names.join(', ')}.`,
    actionAr: expired ? 'أخرج الدفعات المنتهية من الرف وسجّلها كتالف، ثم اطلب البديل.' : 'اطلب المواد المنخفضة واستخدم الدفعات الأقرب انتهاءً أولاً.',
    actionEn: expired ? 'Take expired batches off the shelf, record them as wasted, and reorder.' : 'Reorder low items and use the batches that expire first.',
    section: 'inventory',
  };
}

function unpaidInvoices(s: ClinicSyncSnapshot, today: string): MonitorFinding | null {
  const r = receivables(s.invoices ?? [], s.payments ?? [], today);
  const old = r.rows.filter((x) => x.ageDays > MONITOR.unpaidAgeDays);
  if (!old.length) return null;
  const total = old.reduce((sum, x) => sum + x.balanceIqd, 0);
  const over90 = old.filter((x) => x.ageDays > 90);
  const oldest = Math.max(...old.map((x) => x.ageDays));
  const patients = new Set(old.map((x) => x.patientId)).size;
  return {
    id: `unpaid_invoices:${weekKey(today)}`,
    kind: 'unpaid_invoices',
    area: 'finance',
    severity: over90.length ? 'critical' : 'warning',
    titleAr: `${fmt(total)} دينار غير مدفوعة منذ أكثر من ${MONITOR.unpaidAgeDays} يوماً`,
    titleEn: `${fmt(total)} IQD unpaid for more than ${MONITOR.unpaidAgeDays} days`,
    figures: [
      fig('total', 'المبلغ', 'Amount', total, 'iqd'),
      fig('invoices', 'فواتير', 'Invoices', old.length, 'count'),
      fig('patients', 'مرضى', 'Patients', patients, 'count'),
      fig('over90', 'أقدم من 90 يوماً', 'Older than 90 days', over90.reduce((sum, x) => sum + x.balanceIqd, 0), 'iqd'),
      fig('oldest', 'الأقدم', 'Oldest', oldest, 'days'),
    ],
    causeAr: patients === 1 ? 'المبلغ كله على مريض واحد.' : `موزّعة على ${patients} مرضى؛ أكبرها ${fmt(Math.max(...old.map((x) => x.balanceIqd)))} دينار.`,
    causeEn: patients === 1 ? 'The whole amount is owed by one patient.' : `Spread over ${patients} patients; the largest is ${fmt(Math.max(...old.map((x) => x.balanceIqd)))} IQD.`,
    actionAr: 'اتصل بهؤلاء المرضى أو سوِّ الأرصدة من الفواتير والمدفوعات.',
    actionEn: 'Call these patients or settle the balances in Billing.',
    section: 'billing',
  };
}

/** Age in whole years on a date, from date of birth or the recorded age; null when unknown. */
export function ageYearsOn(p: { dateOfBirth?: string; age?: number; ageUnit?: 'years' | 'months' | 'days' } | undefined, on: string): number | null {
  if (!p) return null;
  if (p.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(p.dateOfBirth)) {
    const [y, m, d] = p.dateOfBirth.split('-').map(Number);
    const [oy, om, od] = on.split('-').map(Number);
    return oy - y - (om < m || (om === m && od < d) ? 1 : 0);
  }
  if (typeof p.age !== 'number' || !Number.isFinite(p.age)) return null;
  if (p.ageUnit === 'months') return Math.floor(p.age / 12);
  if (p.ageUnit === 'days') return Math.floor(p.age / 365);
  return p.age;
}

const filled = (v: unknown) => (typeof v === 'string' ? v.trim().length > 0 : Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null);

/** What a signed visit is missing (its latest version). */
export function recordIssues(v: SignedVisit, ageYears: number | null): RecordIssue[] {
  const latest = v.versions[v.versions.length - 1];
  if (!latest) return [];
  const c = latest.content;
  const out: RecordIssue[] = [];
  if (!Object.values(latest.vitals ?? {}).some((x) => typeof x === 'number')) out.push('no_vitals');
  const inv = c.investigations;
  const hasPlan =
    filled(c.prescriptionItems) ||
    filled(c.clinicalAdvice) ||
    filled(c.referralTo) ||
    (inv && (filled(inv.lab) || filled(inv.radiology) || filled(inv.histopathology) || filled(inv.procedures) || filled(inv.notes)));
  if (filled(c.diagnosisPrimary) && !hasPlan) out.push('no_plan');
  if (ageYears !== null && ageYears < MONITOR.childAgeYears && filled(c.prescriptionItems) && typeof latest.vitals?.weightKg !== 'number') out.push('child_rx_no_weight');
  return out;
}

function incompleteRecords(s: ClinicSyncSnapshot, today: string): MonitorFinding | null {
  const from = addDays(today, -(MONITOR.recordDays - 1));
  const visits = (s.visits ?? []).filter((v) => within(v.date, from, today));
  if (!visits.length) return null;
  const patients = new Map(s.patients.map((p) => [p.id, p]));
  const refs: NonNullable<MonitorFinding['refs']> = [];
  const counts: Record<RecordIssue, number> = { no_vitals: 0, no_plan: 0, child_rx_no_weight: 0 };
  for (const v of visits) {
    const p = patients.get(v.patientId);
    const issues = recordIssues(v, ageYearsOn(p, v.date));
    if (!issues.length) continue;
    issues.forEach((i) => counts[i]++);
    refs.push({ visitId: v.id, patientCode: p?.patientCode ?? '', date: v.date, issues });
  }
  if (!refs.length) return null;
  // Safety first: children's prescriptions without a weight, then newest.
  refs.sort((a, b) => Number(b.issues.includes('child_rx_no_weight')) - Number(a.issues.includes('child_rx_no_weight')) || b.date.localeCompare(a.date));
  const rate = Math.round((refs.length / visits.length) * 100);
  // The most frequent gap; a child's prescription without weight wins a tie.
  const top = (['child_rx_no_weight', 'no_vitals', 'no_plan'] as RecordIssue[]).reduce((a, b) => (counts[b] > counts[a] ? b : a));
  const CAUSE: Record<RecordIssue, [string, string]> = {
    child_rx_no_weight: ['وُصفت أدوية لأطفال قبل تسجيل الوزن، والجرعة تعتمد عليه.', "Children's prescriptions were written before a weight was recorded, and the dose depends on it."],
    no_vitals: ['أكثر ما ينقص هو العلامات الحيوية؛ غالباً لا تُقاس عند الاستقبال.', 'Vital signs are missing most often; they are probably not taken at check-in.'],
    no_plan: ['أكثر ما ينقص هو خطة العلاج بعد التشخيص (وصفة أو نصيحة أو فحوصات أو إحالة).', 'The plan after the diagnosis (prescription, advice, tests or referral) is missing most often.'],
  };
  return {
    id: `incomplete_records:${weekKey(today)}`,
    kind: 'incomplete_records',
    area: 'quality',
    severity: counts.child_rx_no_weight ? 'critical' : 'warning',
    titleAr: counts.child_rx_no_weight ? `${counts.child_rx_no_weight} وصفة لطفل دون وزن مسجّل` : `${refs.length} زيارة موقّعة ينقصها جزء من السجل`,
    titleEn: counts.child_rx_no_weight ? `${counts.child_rx_no_weight} prescriptions for a child with no weight recorded` : `${refs.length} signed visits are missing part of the record`,
    figures: [
      fig('visits', 'زيارات ناقصة', 'Incomplete visits', refs.length, 'count'),
      fig('checked', 'زيارات آخر 30 يوماً', 'Visits in 30 days', visits.length, 'count'),
      fig('rate', 'النسبة', 'Share', rate, 'pct'),
      fig('no_vitals', 'دون علامات حيوية', 'No vital signs', counts.no_vitals, 'count'),
      fig('no_plan', 'تشخيص دون خطة', 'Diagnosis without a plan', counts.no_plan, 'count'),
      fig('child_rx_no_weight', 'وصفة طفل دون وزن', "Child's prescription without weight", counts.child_rx_no_weight, 'count'),
    ].filter((f) => f.key === 'visits' || f.key === 'checked' || f.key === 'rate' || f.value > 0),
    causeAr: CAUSE[top][0],
    causeEn: CAUSE[top][1],
    actionAr: 'افتح هذه الزيارات وأضف تصحيحاً بما ينقص. للأطفال: سجّل الوزن قبل الوصفة.',
    actionEn: 'Open these visits and add a correction with what is missing. For children, record the weight before prescribing.',
    section: 'workspace',
    refs: refs.slice(0, MONITOR.maxRefs),
  };
}

/** Every rule, most urgent first. */
export function runChecks(s: ClinicSyncSnapshot, today: string): MonitorFinding[] {
  const out = [
    incompleteRecords(s, today),
    stock(s, today),
    revenueDrop(s, today),
    unpaidInvoices(s, today),
    rateRise(s, today, 'no_show_rise', (a) => outcomeOf(a, today) !== null, (a) => outcomeOf(a, today) !== 'came'),
    rateRise(s, today, 'cancellation_rise', (a) => Boolean(a.bookedAt), (a) => a.status === 'cancelled'),
    longWaits(s, today),
    missedFollowUps(s, today),
  ].filter((f): f is MonitorFinding => f !== null);
  return out.sort((a, b) => Number(b.severity === 'critical') - Number(a.severity === 'critical'));
}

/* ------------------------------ notifications ------------------------------ */

export interface MonitorExplanation {
  text: string;
  language: 'ar' | 'en';
  at: string;
  by: string;
  /** Figures in the text that are not in the finding: shown as a warning. */
  unverifiedFigures: number[];
}

export interface MonitorNotification extends MonitorFinding {
  status: 'open' | 'dismissed' | 'resolved';
  firstSeenAt: string;
  updatedAt: string;
  resolvedAt?: string;
  dismissedBy?: string;
  /** Users who have read it (user id or name). */
  readBy: string[];
  explanation?: MonitorExplanation;
}

export interface ClinicMonitoring {
  /** When a run last changed the notifications (quiet runs save nothing). */
  lastChangedAt?: string;
  notifications: MonitorNotification[];
}

export const MAX_NOTIFICATIONS = 200;
/** Resolved and dismissed notifications are kept this long. */
export const KEEP_CLOSED_DAYS = 30;

const sameContent = (a: MonitorFinding, b: MonitorFinding) =>
  a.severity === b.severity &&
  a.titleEn === b.titleEn &&
  a.causeEn === b.causeEn &&
  a.actionEn === b.actionEn &&
  JSON.stringify(a.figures) === JSON.stringify(b.figures) &&
  JSON.stringify(a.refs ?? []) === JSON.stringify(b.refs ?? []);

/**
 * Folds a new run into the stored notifications: a finding that still holds is
 * updated (and unread again if it got worse), one that no longer holds is
 * resolved, a dismissed one stays dismissed for its week. Returns the same
 * object when nothing changed, so a quiet run saves nothing.
 */
export function mergeFindings(prev: ClinicMonitoring | undefined, findings: MonitorFinding[], now: string): ClinicMonitoring {
  const old = prev?.notifications ?? [];
  const byId = new Map(old.map((n) => [n.id, n]));
  const found = new Set(findings.map((f) => f.id));
  let changed = false;
  const next: MonitorNotification[] = [];

  for (const f of findings) {
    const n = byId.get(f.id);
    if (!n) {
      next.push({ ...f, status: 'open', firstSeenAt: now, updatedAt: now, readBy: [] });
      changed = true;
      continue;
    }
    if (n.status === 'dismissed') {
      next.push(n);
      continue;
    }
    if (n.status === 'open' && sameContent(n, f)) {
      next.push(n);
      continue;
    }
    const worse = n.status === 'resolved' || (f.severity === 'critical' && n.severity !== 'critical');
    const { resolvedAt: _r, explanation, ...rest } = n;
    next.push({
      ...rest,
      ...f,
      status: 'open',
      updatedAt: now,
      readBy: worse ? [] : n.readBy,
      // An explanation of other numbers would be stale.
      ...(explanation && sameContent(n, f) ? { explanation } : {}),
    });
    changed = true;
  }

  const cutoff = addDays(now.slice(0, 10), -KEEP_CLOSED_DAYS);
  for (const n of old) {
    if (found.has(n.id)) continue;
    if (n.status === 'open') {
      next.push({ ...n, status: 'resolved', resolvedAt: now, updatedAt: now });
      changed = true;
    } else if ((n.resolvedAt ?? n.updatedAt).slice(0, 10) < cutoff) {
      changed = true; // dropped
    } else {
      next.push(n);
    }
  }

  next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (next.length > MAX_NOTIFICATIONS) {
    next.length = MAX_NOTIFICATIONS;
    changed = true;
  }
  if (!changed && prev) return prev;
  return { lastChangedAt: now, notifications: next };
}

const AREA_PERMISSION: Record<MonitorArea, ClinicPermissionAction[]> = {
  finance: ['view_finances'],
  quality: ['read_clinical_records'],
  // Reception runs the queue and stock; recall notifications are filtered out below.
  operations: ['manage_appointments', 'view_finances'],
};

export function canSeeArea(role: PlatformRole, area: MonitorArea, policy?: ClinicAccessPolicy): boolean {
  return AREA_PERMISSION[area].some((p) => hasClinicPermission(role, p, policy));
}

/** Only the notifications this role may see. */
export function monitoringForRole(m: ClinicMonitoring | undefined, role: PlatformRole, policy?: ClinicAccessPolicy): ClinicMonitoring | undefined {
  if (!m) return m;
  const canRecall = hasClinicPermission(role, 'manage_recall', policy);
  return {
    ...m,
    notifications: m.notifications.filter((n) => canSeeArea(role, n.area, policy) && (canRecall || n.section !== 'recall')),
  };
}

export class MonitorError extends Error {
  constructor(
    public code: 'NOT_FOUND' | 'FORBIDDEN',
    message: string
  ) {
    super(message);
    this.name = 'MonitorError';
  }
}

/** Marks notifications read by one user, dismisses one, or stores an AI explanation. */
export function markRead(m: ClinicMonitoring, ids: string[], user: string): ClinicMonitoring {
  const set = new Set(ids);
  return {
    ...m,
    notifications: m.notifications.map((n) => (set.has(n.id) && !n.readBy.includes(user) ? { ...n, readBy: [...n.readBy, user].slice(-50) } : n)),
  };
}

export function dismiss(m: ClinicMonitoring, id: string, by: string, now: string): ClinicMonitoring {
  if (!m.notifications.some((n) => n.id === id)) throw new MonitorError('NOT_FOUND', 'Notification not found.');
  return { ...m, notifications: m.notifications.map((n) => (n.id === id ? { ...n, status: 'dismissed', dismissedBy: by, updatedAt: now } : n)) };
}

export function setExplanation(m: ClinicMonitoring, id: string, explanation: MonitorExplanation): ClinicMonitoring {
  if (!m.notifications.some((n) => n.id === id)) throw new MonitorError('NOT_FOUND', 'Notification not found.');
  return { ...m, notifications: m.notifications.map((n) => (n.id === id ? { ...n, explanation } : n)) };
}

/** What the AI explanation may see: the finding without patient references. */
export function findingForAi(n: MonitorFinding) {
  return {
    title: n.titleEn,
    area: n.area,
    severity: n.severity,
    figures: n.figures.map((f) => ({ name: f.labelEn, value: f.value, unit: f.unit })),
    likelyCause: n.causeEn,
    suggestedAction: n.actionEn,
  };
}
