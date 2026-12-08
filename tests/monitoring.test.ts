import { describe, expect, it } from 'vitest';
import {
  ageYearsOn,
  findingForAi,
  markRead,
  dismiss,
  mergeFindings,
  monitoringForRole,
  recordIssues,
  runChecks,
  setExplanation,
  weekKey,
  type MonitorFinding,
} from '@/lib/monitoring/checks';
import { addDays } from '@/lib/finance/profit';
import { emptyRecall } from '@/lib/retention/recall';
import { sanitizeSnapshotForRole, type ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { FEATURES, planHasFeature } from '@/lib/subscription/catalog';
import { DEFAULT_ACCESS_POLICY } from '@/lib/rbac';
import type { SignedVisit } from '@/lib/clinical/visits';

const TODAY = '2026-12-08'; // a Tuesday
const NOW = '2026-12-08T10:00:00.000Z';

function base(over: Partial<ClinicSyncSnapshot> = {}): ClinicSyncSnapshot {
  return {
    clinicId: 'c1',
    clinicNameAr: '',
    clinicNameEn: '',
    specialty: '',
    version: 1,
    updatedAt: NOW,
    accessPolicy: DEFAULT_ACCESS_POLICY,
    patients: [],
    appointments: [],
    encounters: {},
    activityFeed: [],
    expenses: [],
    staffPayroll: [],
    ...over,
  } as ClinicSyncSnapshot;
}

const patient = (id: string, code: string, extra: Record<string, unknown> = {}) =>
  ({ id, patientCode: code, clinicId: 'c1', fullName: `Name ${id}`, phone: '07700000000', whatsappConsent: true, preferredLanguage: 'ar', allergies: [], chronicConditions: [], currentMedications: [], createdAt: NOW, updatedAt: NOW, ...extra }) as ClinicSyncSnapshot['patients'][number];

function invoice(id: string, date: string, total: number) {
  return { id, number: `INV-${id}`, patientId: 'p1', patientName: 'Name p1', patientCode: 'LG-1', date, lines: [{ id: `${id}-l`, kind: 'consultation', description: 'Consultation', quantity: 1, unitPriceIqd: total, directCostIqd: 0 }], discountIqd: 0, totalIqd: total, status: 'issued', createdAt: `${date}T09:00:00Z`, createdBy: 'R' };
}
const payment = (id: string, invoiceId: string, date: string, amount: number) => ({ id, number: `R-${id}`, invoiceId, patientId: 'p1', kind: 'payment', amountIqd: amount, method: 'cash', date, recordedAt: `${date}T09:00:00Z`, recordedBy: 'R' });

const localIso = (date: string, h: number, m = 0) => {
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m).toISOString();
};

function appt(id: string, date: string, status: string, extra: Record<string, unknown> = {}) {
  return { id, clinicId: 'c1', patientId: `p-${id}`, patientCode: '', patientName: '', patientPhone: '', queueNumber: 1, appointmentDate: date, scheduledTime: '10:00', estimatedTime: '10:00', status, delayMinutes: 0, visitKind: 'consultation', feeIqd: 0, updatedAt: NOW, ...extra };
}

function visit(id: string, patientId: string, date: string, content: Record<string, unknown>, vitals: Record<string, number> = {}): SignedVisit {
  return {
    id,
    patientId,
    date,
    versions: [
      {
        version: 1,
        signedAt: `${date}T10:00:00Z`,
        signedBy: 'Dr',
        content: { chiefComplaint: 'x', diagnosisPrimary: '', prescriptionItems: [], referralTo: '', investigations: { lab: [], radiology: [], histopathology: [], procedures: [], notes: '' }, ...content } as never,
        vitals,
        allergies: [],
        chronicConditions: [],
      },
    ],
  };
}

const kinds = (s: ClinicSyncSnapshot) => runChecks(s, TODAY).map((f) => f.kind);
const one = (s: ClinicSyncSnapshot, kind: string) => runChecks(s, TODAY).find((f) => f.kind === kind)!;
const figure = (f: MonitorFinding, key: string) => f.figures.find((x) => x.key === key)?.value;

describe('monitoring rules', () => {
  it('a quiet clinic raises nothing; findings carry the week they belong to', () => {
    expect(runChecks(base(), TODAY)).toEqual([]);
    expect(weekKey(TODAY)).toBe('2026-12-07');
    expect(weekKey('2026-12-13')).toBe('2026-12-07');
  });

  it('revenue drop: numbers, the likely cause and an action', () => {
    const before = ['a', 'b', 'c', 'd'].map((x, i) => invoice(x, addDays(TODAY, -40 - i), 50000));
    const now = [invoice('e', addDays(TODAY, -3), 50000)];
    const s = base({ invoices: [...before, ...now] as never, payments: [...before, ...now].map((i) => payment(`r${i.id}`, i.id, i.date, 50000)) as never });
    const f = one(s, 'revenue_drop');
    expect(f.severity).toBe('critical');
    expect(figure(f, 'current')).toBe(50000);
    expect(figure(f, 'previous')).toBe(200000);
    expect(figure(f, 'change')).toBe(-75);
    expect(f.causeEn).toContain('Fewer paid visits: 1 against 4');
    expect(f.section).toBe('profit_insights');
    // A small base is not enough to say anything.
    const small = base({ invoices: [invoice('a', addDays(TODAY, -40), 50000)] as never, payments: [payment('r', 'a', addDays(TODAY, -40), 50000)] as never });
    expect(kinds(small)).not.toContain('revenue_drop');
  });

  it('no-show rise against the clinic baseline, with the booking lead time that rose', () => {
    const items = [];
    for (let i = 0; i < 40; i++) {
      const d = addDays(TODAY, -40 - (i % 60));
      items.push(appt(`b${i}`, d, i < 2 ? 'no_show' : 'completed', { bookedAt: localIso(addDays(d, -2), 9) }));
    }
    for (let i = 0; i < 20; i++) {
      const d = addDays(TODAY, -1 - (i % 25));
      items.push(appt(`r${i}`, d, i < 6 ? 'no_show' : 'completed', { bookedAt: localIso(addDays(d, -2), 9) }));
    }
    const f = one(base({ appointments: items as never }), 'no_show_rise');
    expect(figure(f, 'recentRate')).toBe(30);
    expect(figure(f, 'baselineRate')).toBe(5);
    expect(f.severity).toBe('critical');
    expect(f.causeEn).toContain('booked 1 to 3 days ahead: 30%');
  });

  it('long waits: median over the last 7 days, and whether early arrivals explain it', () => {
    const items = [0, 1, 2, 3, 4, 5].map((i) =>
      appt(`w${i}`, addDays(TODAY, -1), 'completed', { arrivedAt: localIso(addDays(TODAY, -1), 9, i), consultStartedAt: localIso(addDays(TODAY, -1), 9, i + 45) })
    );
    const f = one(base({ appointments: items as never }), 'long_waits');
    expect(figure(f, 'median')).toBe(45);
    expect(f.severity).toBe('warning');
    expect(f.causeEn).toContain('run behind');
    // Patients who came an hour before their 10:00 slot and were seen on time.
    const early = [0, 1, 2, 3, 4, 5].map((i) =>
      appt(`e${i}`, addDays(TODAY, -1), 'completed', { bookedAt: localIso(addDays(TODAY, -3), 9), arrivedAt: localIso(addDays(TODAY, -1), 9, i), consultStartedAt: localIso(addDays(TODAY, -1), 10, 0) })
    );
    expect(one(base({ appointments: early as never }), 'long_waits').causeEn).toContain('came 15 minutes or more before their slot');
  });

  it('missed follow-ups: overdue a week with no contact attempt', () => {
    const recall = { ...emptyRecall(), followUps: [{ id: 'f1', patientId: 'p1', dueDate: addDays(TODAY, -10), setOn: addDays(TODAY, -40), by: 'Dr' }] };
    const f = one(base({ patients: [patient('p1', 'LG-1')], recall }), 'missed_follow_ups');
    expect(figure(f, 'patients')).toBe(1);
    expect(figure(f, 'oldest')).toBe(10);
    expect(f.section).toBe('recall');
    const contacted = { ...recall, contacts: [] as never[] };
    expect(kinds(base({ patients: [patient('p1', 'LG-1')], recall: { ...contacted, followUps: [{ ...recall.followUps[0], dueDate: addDays(TODAY, -3) }] } }))).not.toContain('missed_follow_ups');
  });

  it('stock: expired batches are critical and name the items', () => {
    const inventory = {
      items: [{ id: 'i1', name: 'Amoxicillin syrup', category: 'medicine', unit: 'bottle', minStock: 5, expiryWarnDays: 30, active: true, updatedAt: NOW }],
      batches: [{ id: 'b1', itemId: 'i1', expiryDate: addDays(TODAY, -2), receivedDate: addDays(TODAY, -200), quantityReceived: 10, quantityLeft: 3 }],
      movements: [],
      serviceUse: [],
    };
    const f = one(base({ inventory: inventory as never }), 'stock');
    expect(f.severity).toBe('critical');
    expect(figure(f, 'expired')).toBe(1);
    expect(f.causeEn).toContain('Amoxicillin syrup');
  });

  it('unpaid invoices older than 60 days; older than 90 is critical', () => {
    const f = one(base({ invoices: [invoice('a', addDays(TODAY, -70), 80000)] as never, payments: [] }), 'unpaid_invoices');
    expect(f.severity).toBe('warning');
    expect(figure(f, 'total')).toBe(80000);
    expect(one(base({ invoices: [invoice('a', addDays(TODAY, -100), 80000)] as never, payments: [] }), 'unpaid_invoices').severity).toBe('critical');
    expect(kinds(base({ invoices: [invoice('a', addDays(TODAY, -20), 80000)] as never, payments: [] }))).not.toContain('unpaid_invoices');
  });

  it('incomplete visit records: no vitals, diagnosis without a plan, a child prescription without weight', () => {
    const rx = { prescriptionItems: [{ id: 'x', drugName: 'Paracetamol', dosage: '', frequency: '', duration: '', instructions: '' }] };
    const s = base({
      patients: [patient('kid', 'LG-K', { dateOfBirth: '2020-03-01' }), patient('adult', 'LG-A', { age: 40 })],
      visits: [
        visit('v1', 'kid', addDays(TODAY, -2), { diagnosisPrimary: 'Otitis', ...rx }, { temp: 38.5 }),
        visit('v2', 'adult', addDays(TODAY, -3), { diagnosisPrimary: 'Back pain' }, { systolic: 120 }),
        visit('v3', 'adult', addDays(TODAY, -4), { diagnosisPrimary: 'Flu', clinicalAdvice: 'Rest' }, { temp: 37 }),
        visit('old', 'kid', addDays(TODAY, -60), { diagnosisPrimary: 'X', ...rx }),
      ],
    });
    const f = one(s, 'incomplete_records');
    expect(f.severity).toBe('critical');
    expect(figure(f, 'visits')).toBe(2);
    expect(figure(f, 'checked')).toBe(3);
    expect(figure(f, 'child_rx_no_weight')).toBe(1);
    expect(figure(f, 'no_plan')).toBe(1);
    expect(f.causeEn).toContain('before a weight was recorded');
    expect(f.refs).toEqual([
      { visitId: 'v1', patientCode: 'LG-K', date: addDays(TODAY, -2), issues: ['child_rx_no_weight'] },
      { visitId: 'v2', patientCode: 'LG-A', date: addDays(TODAY, -3), issues: ['no_plan'] },
    ]);
    // Weighing the child clears it; a visit with no vitals at all is flagged.
    expect(recordIssues(visit('w', 'kid', TODAY, rx, { weightKg: 18 }), 6)).toEqual([]);
    expect(recordIssues(visit('n', 'adult', TODAY, rx), 40)).toEqual(['no_vitals']);
    expect(ageYearsOn({ dateOfBirth: '2020-12-09' }, TODAY)).toBe(5);
    expect(ageYearsOn({ age: 30, ageUnit: 'months' }, TODAY)).toBe(2);
    expect(ageYearsOn({}, TODAY)).toBeNull();
  });

  it('the AI explanation sees the finding without patient references', () => {
    const s = base({ patients: [patient('kid', 'LG-K', { dateOfBirth: '2020-03-01' })], visits: [visit('v1', 'kid', TODAY, { diagnosisPrimary: 'Otitis', prescriptionItems: [{ id: 'x', drugName: 'P' }] })] });
    const text = JSON.stringify(findingForAi(one(s, 'incomplete_records')));
    expect(text).not.toContain('LG-K');
    expect(text).not.toContain('v1');
    expect(text).not.toContain('Name kid');
  });
});

const finding = (id: string, over: Partial<MonitorFinding> = {}): MonitorFinding => ({
  id,
  kind: 'stock',
  area: 'operations',
  severity: 'warning',
  titleAr: 't',
  titleEn: 't',
  figures: [{ key: 'low', labelAr: '', labelEn: 'Low', value: 2, unit: 'count' }],
  causeAr: '',
  causeEn: '',
  actionAr: '',
  actionEn: '',
  ...over,
});

describe('notifications', () => {
  it('new findings open; a quiet rerun saves nothing; findings that stop holding resolve', () => {
    const m1 = mergeFindings(undefined, [finding('stock:w1')], NOW);
    expect(m1.notifications[0]).toMatchObject({ id: 'stock:w1', status: 'open', readBy: [] });
    expect(mergeFindings(m1, [finding('stock:w1')], '2026-12-08T10:30:00.000Z')).toBe(m1);
    // New wording for the same numbers is an update, not a quiet run.
    expect(mergeFindings(m1, [finding('stock:w1', { causeEn: 'Other cause' })], '2026-12-08T10:30:00.000Z').notifications[0].causeEn).toBe('Other cause');
    const m2 = mergeFindings(m1, [], '2026-12-08T11:00:00.000Z');
    expect(m2.notifications[0]).toMatchObject({ status: 'resolved', resolvedAt: '2026-12-08T11:00:00.000Z' });
    // It comes back as unread if it holds again.
    const m3 = mergeFindings(markRead(m2, ['stock:w1'], 'dr'), [finding('stock:w1')], '2026-12-08T12:00:00.000Z');
    expect(m3.notifications[0]).toMatchObject({ status: 'open', readBy: [] });
  });

  it('dismissed stays dismissed for its week; getting worse makes it unread; stale explanations go', () => {
    const m1 = markRead(mergeFindings(undefined, [finding('stock:w1'), finding('unpaid:w1', { kind: 'unpaid_invoices', area: 'finance' })], NOW), ['stock:w1', 'unpaid:w1'], 'dr');
    const m2 = dismiss(m1, 'unpaid:w1', 'Dr', NOW);
    const m3 = setExplanation(m2, 'stock:w1', { text: 'x', language: 'en', at: NOW, by: 'Dr', unverifiedFigures: [] });
    const worse = finding('stock:w1', { severity: 'critical', figures: [{ key: 'expired', labelAr: '', labelEn: 'Expired', value: 1, unit: 'count' }] });
    const m4 = mergeFindings(m3, [worse, finding('unpaid:w1', { kind: 'unpaid_invoices', area: 'finance' })], '2026-12-08T12:00:00.000Z');
    const stock = m4.notifications.find((n) => n.id === 'stock:w1')!;
    expect(stock).toMatchObject({ severity: 'critical', readBy: [] });
    expect(stock.explanation).toBeUndefined();
    expect(m4.notifications.find((n) => n.id === 'unpaid:w1')!.status).toBe('dismissed');
  });

  it('closed notifications are dropped after 30 days', () => {
    const m1 = mergeFindings(mergeFindings(undefined, [finding('stock:w1')], '2026-10-01T10:00:00.000Z'), [], '2026-10-01T11:00:00.000Z');
    expect(mergeFindings(m1, [], NOW).notifications).toEqual([]);
  });

  it('each role sees only its areas, in the synced snapshot too', () => {
    const m = mergeFindings(undefined, [finding('a'), finding('b', { area: 'finance' }), finding('c', { area: 'quality' })], NOW);
    expect(monitoringForRole(m, 'secretary')!.notifications.map((n) => n.id)).toEqual(['a']);
    expect(monitoringForRole(m, 'doctor')!.notifications).toHaveLength(3);
    expect(monitoringForRole(m, 'admin')!.notifications).toHaveLength(3);
    const snap = sanitizeSnapshotForRole('secretary', base({ monitoring: m }));
    expect(snap.monitoring!.notifications.map((n) => n.id)).toEqual(['a']);
  });
});

describe('plans', () => {
  it('monitoring is on the premium plans; the AI explanation is metered', () => {
    for (const p of ['pro_ai', 'enterprise', 'trial'] as const) expect(planHasFeature(p, 'proactive_monitoring')).toBe(true);
    for (const p of ['starter', 'pro'] as const) expect(planHasFeature(p, 'proactive_monitoring')).toBe(false);
    expect(FEATURES.find((f) => f.id === 'proactive_monitoring')!.usesAi).toBe(false);
    expect(FEATURES.find((f) => f.id === 'ai_monitoring_explanations')!.usesAi).toBe(true);
  });
});
