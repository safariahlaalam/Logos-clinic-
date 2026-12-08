import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ageBand, childVitalFlags, rangesForAge, systolicFloor } from '@/lib/pediatrics/vital-ranges';
import { calculateDose, DOSE_TABLE, entryState, measuringStep, normalizeSignOff, prescriptionLine, type DoseEntry, type DoseSignOff } from '@/lib/pediatrics/dosing';
import { scheduleStatus, type VaccineSchedule } from '@/lib/pediatrics/vaccinations';
import { normalizePediatricUpdate } from '@/lib/pediatrics/validate';
import { preRxReview } from '@/lib/clinical/pre-rx-review';
import { normalizeVisitContent, parseVitals } from '@/lib/clinical/visits';

describe('age-dependent vital ranges', () => {
  it('bands and the hypotension floor follow age', () => {
    expect(ageBand(0.5)?.id).toBe('neonate');
    expect(ageBand(6)?.id).toBe('infant');
    expect(ageBand(12)?.id).toBe('toddler');
    expect(ageBand(215)?.id).toBe('adolescent');
    expect(ageBand(216)).toBeNull(); // adults use the adult rules
    expect(systolicFloor(6)).toBe(70);
    expect(systolicFloor(60)).toBe(80); // 70 + 2 × 5 years
    expect(systolicFloor(150)).toBe(90);
    expect(rangesForAge(30)?.ranges.every((r) => r.source.length > 10)).toBe(true);
  });

  it('flags values outside the range; fever under 3 months and hypotension are critical', () => {
    expect(childVitalFlags(6, { hr: 190 })).toMatchObject([{ key: 'hr', direction: 'high', severity: 'important' }]);
    expect(childVitalFlags(6, { hr: 140, rr: 40, temp: 37.2, spo2: 98 })).toEqual([]);
    expect(childVitalFlags(2, { temp: 38.2 })[0]).toMatchObject({ severity: 'critical' });
    expect(childVitalFlags(6, { temp: 38.2 })[0]).toMatchObject({ severity: 'important' });
    expect(childVitalFlags(6, { systolic: 65 })[0]).toMatchObject({ severity: 'critical', direction: 'low' });
    expect(childVitalFlags(48, { spo2: 90 })[0]).toMatchObject({ key: 'spo2', direction: 'low' });
    expect(childVitalFlags(240, { hr: 190 })).toEqual([]);
    expect(childVitalFlags(undefined, { hr: 190 })).toEqual([]);
  });

  it('breathing rate is read from the visit and flagged in the 11-point review', () => {
    expect(parseVitals({ bp: '', hr: '', temp: '', spo2: '', weightKg: '', rr: '٥٠' }).vitals.rr).toBe(50);
    const content = normalizeVisitContent({ chiefComplaint: 'Cough', vitals: { rr: '50', temp: '37' } });
    expect(content.vitals.rr).toBe('50');
    const r = preRxReview({
      content,
      patient: { allergies: ['none'], chronicConditions: [], currentMedications: [], dateOfBirth: '2024-12-01' },
      today: '2026-12-08',
    });
    expect(r.findings.find((f) => f.id === 'vital-rr')).toMatchObject({ tier: 'important', certainty: 'definite', point: 'vitals' });
    expect(r.points.find((p) => p.key === 'vitals')?.status).toBe('issues');
  });
});

describe('weight-based dosing', () => {
  const para = DOSE_TABLE.find((e) => e.id === 'paracetamol-oral')!;
  const signed = (e: DoseEntry, version = e.version): DoseSignOff[] => [
    { entryId: e.id, entryVersion: version, by: 'Dr Peds', on: '2026-12-08T10:00:00Z', checkedAgainst: 'BNFc 2025-26' },
  ];

  it('every shipped entry has a source and starts disabled', () => {
    expect(DOSE_TABLE.length).toBeGreaterThan(0);
    for (const e of DOSE_TABLE) {
      expect(e.source.length).toBeGreaterThan(20);
      expect(entryState(e, [])).toBe('unreviewed');
      expect(e.forms.length).toBeGreaterThan(0);
    }
    expect(entryState(para, signed(para, para.version - 1))).toBe('outdated'); // numbers changed since sign-off
    const withdrawn = signed(para).map((s) => ({ ...s, withdrawn: { by: 'Dr Peds', on: '2026-12-09T00:00:00Z', reason: 'Recheck' } }));
    expect(entryState(para, withdrawn)).toBe('unreviewed');
  });

  it('refuses without sign-off, weight, age or concentration, and outside the age and weight limits', () => {
    expect(calculateDose({ entry: para, signOffs: [], weightKg: 12, ageMonths: 24, formId: 'susp-120-5' })).toEqual({ ok: false, reasons: ['not_signed_off'] });
    const r = calculateDose({ entry: para, signOffs: signed(para) });
    expect(r.ok === false && r.reasons).toEqual(['no_weight', 'no_age', 'no_concentration']);
    const young = calculateDose({ entry: para, signOffs: signed(para), weightKg: 4, ageMonths: 1, formId: 'susp-120-5' });
    expect(young.ok === false && young.reasons).toEqual(['too_young']);
    const ibu = DOSE_TABLE.find((e) => e.id === 'ibuprofen-oral')!;
    const light = calculateDose({ entry: ibu, signOffs: signed(ibu), weightKg: 4.5, ageMonths: 4, formId: 'susp-100-5' });
    expect(light.ok === false && light.reasons).toEqual(['under_min_weight']);
  });

  it('per-dose: 15 mg/kg × 12 kg = 180 mg = 7.5 mL of 120 mg/5 mL', () => {
    const r = calculateDose({ entry: para, signOffs: signed(para), weightKg: 12, ageMonths: 24, formId: 'susp-120-5' });
    expect(r).toMatchObject({ ok: true, calculatedMgPerDose: 180, volumeMl: 7.5, deliveredMgPerDose: 180, deliveredMgPerDay: 720, stepMl: 0.5 });
    if (r.ok) {
      const line = prescriptionLine(para, r, 'Dr Peds', false);
      expect(line.dosage).toBe('7.5 mL (180 mg)');
      expect(line.instructions).toContain('15 mg/kg/dose × 12 kg');
      expect(line.instructions).toContain(`v${para.version}`);
    }
  });

  it('rounding never goes above the ceiling', () => {
    // 10 kg: 150 mg = 6.25 mL; nearest 0.5 mL is 6.5 mL = 156 mg, above the 60 mg/kg/day ceiling (150 mg per dose).
    const r = calculateDose({ entry: para, signOffs: signed(para), weightKg: 10, ageMonths: 18, formId: 'susp-120-5' });
    expect(r).toMatchObject({ ok: true, volumeMl: 6, deliveredMgPerDose: 144 });
  });

  it('caps at the maximum single dose, and per-day entries split the daily dose', () => {
    const big = calculateDose({ entry: para, signOffs: signed(para), weightKg: 70, ageMonths: 180, formId: 'susp-250-5' });
    expect(big).toMatchObject({ ok: true, calculatedMgPerDose: 1050, mgPerDose: 1000, cappedBy: 'max_single', volumeMl: 20 });
    const amox = DOSE_TABLE.find((e) => e.id === 'amoxicillin-oral-high')!;
    const a = calculateDose({ entry: amox, signOffs: signed(amox), weightKg: 13, ageMonths: 30, formId: 'susp-400-5' });
    expect(a).toMatchObject({ ok: true, calculatedMgPerDose: 585, dosesPerDay: 2, volumeMl: 7.5, deliveredMgPerDose: 600 });
  });

  it('measuring steps and sign-off input', () => {
    expect([measuringStep(0.4), measuringStep(3), measuringStep(8)]).toEqual([0.05, 0.1, 0.5]);
    expect(normalizeSignOff({ entryId: 'paracetamol-oral', checkedAgainst: '  BNFc 2025-26 p. 1  ' })).toEqual({ entryId: 'paracetamol-oral', checkedAgainst: 'BNFc 2025-26 p. 1' });
    expect(() => normalizeSignOff({ entryId: 'nope', checkedAgainst: 'BNFc 2025' })).toThrow();
    expect(() => normalizeSignOff({ entryId: 'paracetamol-oral', checkedAgainst: 'ok' })).toThrow();
  });
});

describe('vaccinations', () => {
  const schedule: VaccineSchedule = {
    id: 'test',
    nameAr: 'اختبار',
    nameEn: 'Test schedule',
    version: '1',
    source: 'test only',
    graceDays: 28,
    doses: [
      { id: 'd0', vaccineAr: 'أ', vaccineEn: 'A', doseLabel: 'Birth', ageDays: 0 },
      { id: 'd60', vaccineAr: 'ب', vaccineEn: 'B', doseLabel: '1', ageDays: 60 },
      { id: 'd120', vaccineAr: 'ب', vaccineEn: 'B', doseLabel: '2', ageDays: 120 },
    ],
  };
  const given = [{ id: 'v1', vaccine: 'A', scheduleDoseId: 'd0', givenOn: '2026-01-01' }];

  it('no schedule configured: no due dates at all', () => {
    expect(scheduleStatus(null, '2026-01-01', given, '2026-03-15')).toBeNull();
    expect(scheduleStatus(schedule, undefined, given, '2026-03-15')).toBeNull();
  });

  it('given, due within the grace period, overdue after it, upcoming before it', () => {
    const s = scheduleStatus(schedule, '2026-01-01', given, '2026-03-15')!;
    expect(s.map((d) => [d.dose.id, d.state, d.dueOn])).toEqual([
      ['d0', 'given', '2026-01-01'],
      ['d60', 'due', '2026-03-02'],
      ['d120', 'upcoming', '2026-05-01'],
    ]);
    expect(scheduleStatus(schedule, '2026-01-01', given, '2026-04-15')![1].state).toBe('overdue');
    // A free-text record not linked to a dose never hides a missed dose.
    expect(scheduleStatus(schedule, '2026-01-01', [...given, { id: 'v2', vaccine: 'B', givenOn: '2026-03-03' }], '2026-04-15')![1].state).toBe('overdue');
  });

  it('records are validated by the server', () => {
    const out = normalizePediatricUpdate(
      { patientId: 'p1', pediatric: { measurements: [], milestones: [], vaccinations: [{ vaccine: ' BCG ', givenOn: '2026-01-02', lot: 'L1', junk: 1 }] } },
      'Nurse'
    );
    expect(out.pediatric!.vaccinations![0]).toMatchObject({ vaccine: 'BCG', givenOn: '2026-01-02', lot: 'L1', recordedBy: 'Nurse' });
    expect(out.pediatric!.vaccinations![0]).not.toHaveProperty('junk');
    expect(() => normalizePediatricUpdate({ patientId: 'p1', pediatric: { vaccinations: [{ vaccine: 'BCG', givenOn: '2999-01-01' }] } }, 'x')).toThrow(/future/);
    expect(() => normalizePediatricUpdate({ patientId: 'p1', pediatric: { vaccinations: [{ givenOn: '2026-01-01' }] } }, 'x')).toThrow(/name/);
  });
});

describe('dose table sign-off in the store (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-dose-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
  });

  afterAll(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('signs off the current version once, and withdrawing keeps the record', async () => {
    await store().transaction(() => store().signOffDoseEntry({ entryId: 'paracetamol-oral', checkedAgainst: 'BNFc 2025-26' }, 'Dr Peds'));
    const entry = DOSE_TABLE.find((e) => e.id === 'paracetamol-oral')!;
    expect(entryState(entry, store().getSnapshot().doseSignOffs)).toBe('enabled');
    await expect(
      store().transaction(() => store().signOffDoseEntry({ entryId: 'paracetamol-oral', checkedAgainst: 'again' }, 'Dr Peds'))
    ).rejects.toMatchObject({ code: 'ALREADY_SIGNED' });
    await expect(store().transaction(() => store().withdrawDoseSignOff('paracetamol-oral', '', 'Dr Peds'))).rejects.toMatchObject({ code: 'REASON_REQUIRED' });
    await store().transaction(() => store().withdrawDoseSignOff('paracetamol-oral', 'Concentration changed', 'Dr Two'));
    const list = store().getSnapshot().doseSignOffs!;
    expect(list).toHaveLength(1);
    expect(list[0].withdrawn).toMatchObject({ by: 'Dr Two', reason: 'Concentration changed' });
    expect(entryState(entry, list)).toBe('unreviewed');
  });
});
