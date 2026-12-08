import { describe, expect, it } from 'vitest';
import {
  addLabResult,
  ageYears,
  amendVisit,
  labFlag,
  labSeries,
  normalizeLabInput,
  normalizeVisitContent,
  parseVitals,
  patientVisits,
  significantChanges,
  signVisit,
  vitalSeries,
  voidLabResult,
  type LabResult,
  type SignedVisit,
  type VisitContent,
} from '@/lib/clinical/visits';

const NOW = '2026-12-08T10:00:00.000Z';
const facts = { allergies: [] as string[], chronicConditions: [] as string[] };

function content(over: Partial<Omit<VisitContent, 'vitals'>> & { vitals?: Partial<VisitContent['vitals']> } = {}): VisitContent {
  const base = normalizeVisitContent({ chiefComplaint: 'Headache', diagnosisPrimary: 'Tension headache' });
  return { ...base, ...over, vitals: { ...base.vitals, ...(over.vitals ?? {}) } };
}

function sign(visits: SignedVisit[], id: string, date: string, c: VisitContent, f = facts, appointmentId?: string) {
  return signVisit(visits, { id, patientId: 'p1', appointmentId, content: c, patient: f, date }, 'Dr A', `${date}T10:00:00.000Z`);
}

describe('visit content', () => {
  it('keeps every field the editor writes and drops junk', () => {
    const c = normalizeVisitContent({
      chiefComplaint: '  Cough ',
      vitals: { bp: '120/80', hr: '72', temp: '', spo2: '', weightKg: '70', rbs: '110' },
      investigations: { lab: ['CBC', 5, ''], radiology: [], histopathology: [], procedures: [], notes: '', urgent: ['CBC'] },
      prescriptionItems: [{ id: 'r1', drugName: 'Amoxicillin', dosage: '500 mg', frequency: 'tds', duration: '5 d', instructions: '' }, { drugName: '' }, 'x'],
      referralUrgency: 'nonsense',
      clinicalAdvice: 'Rest',
      evil: '<script>',
    });
    expect(c.chiefComplaint).toBe('Cough');
    expect(c.vitals.rbs).toBe('110');
    expect(c.investigations.lab).toEqual(['CBC']);
    expect(c.investigations.urgent).toEqual(['CBC']);
    expect(c.prescriptionItems).toHaveLength(1);
    expect(c.referralUrgency).toBe('routine');
    expect(c.clinicalAdvice).toBe('Rest');
    expect('evil' in c).toBe(false);
  });

  it('reads vitals as numbers and names what cannot be read', () => {
    expect(parseVitals({ bp: '130/85', hr: '٨٠', temp: '37,2', spo2: '98', weightKg: '70.5' })).toEqual({
      vitals: { systolic: 130, diastolic: 85, hr: 80, temp: 37.2, spo2: 98, weightKg: 70.5 },
      invalid: [],
    });
    expect(parseVitals({ bp: '80/120', hr: 'fast', temp: '73', spo2: '', weightKg: '' }).invalid).toEqual(['systolic', 'diastolic', 'hr', 'temp']);
  });
});

describe('signing and correcting', () => {
  it('signs once per appointment, refuses an empty visit, and rejects bad vitals', () => {
    const v1 = sign([], 'v1', '2026-12-08', content(), facts, 'apt1');
    expect(v1[0].versions[0]).toMatchObject({ version: 1, signedBy: 'Dr A' });
    expect(() => sign(v1, 'v2', '2026-12-08', content(), facts, 'apt1')).toThrow(expect.objectContaining({ code: 'ALREADY_SIGNED' }));
    expect(() => sign([], 'v3', '2026-12-08', normalizeVisitContent({}))).toThrow(expect.objectContaining({ code: 'EMPTY' }));
    expect(() => sign([], 'v4', '2026-12-08', content({ vitals: { hr: '900' } }))).toThrow(expect.objectContaining({ code: 'INVALID' }));
  });

  it('a correction adds a version with a reason and never changes the original', () => {
    const v1 = sign([], 'v1', '2026-12-08', content());
    const original = JSON.stringify(v1[0].versions[0]);
    expect(() => amendVisit(v1, { visitId: 'v1', content: content({ diagnosisPrimary: 'Migraine' }), reason: ' ', patient: facts }, 'Dr B', NOW)).toThrow(
      expect.objectContaining({ code: 'REASON_REQUIRED' })
    );
    expect(() => amendVisit(v1, { visitId: 'v1', content: content(), reason: 'typo', patient: facts }, 'Dr B', NOW)).toThrow(
      expect.objectContaining({ code: 'NO_CHANGE' })
    );
    const v2 = amendVisit(v1, { visitId: 'v1', content: content({ diagnosisPrimary: 'Migraine' }), reason: 'Wrong diagnosis typed', patient: facts }, 'Dr B', NOW);
    expect(v2[0].versions).toHaveLength(2);
    expect(JSON.stringify(v2[0].versions[0])).toBe(original);
    expect(v2[0].versions[1]).toMatchObject({ version: 2, signedBy: 'Dr B', reason: 'Wrong diagnosis typed' });
    expect(v1[0].versions).toHaveLength(1); // inputs are not mutated
  });

  it('lists visits newest first and builds vitals trends from the latest version', () => {
    let v = sign([], 'a', '2026-01-10', content({ vitals: { weightKg: '80' } }));
    v = sign(v, 'b', '2026-06-10', content({ vitals: { weightKg: '76' } }));
    v = amendVisit(v, { visitId: 'a', content: content({ vitals: { weightKg: '81' } }), reason: 'Scale misread', patient: facts }, 'Dr A', NOW);
    expect(patientVisits(v, 'p1').map((x) => x.id)).toEqual(['b', 'a']);
    expect(vitalSeries(v, 'p1', 'weightKg').map((p) => p.value)).toEqual([81, 76]);
  });
});

describe('lab results', () => {
  const TODAY = '2026-12-08';
  it('validates input and flags against the report range', () => {
    expect(() => normalizeLabInput({ id: 'l1', patientId: 'p1', test: 'HbA1c', value: 'high', date: TODAY }, TODAY)).toThrow();
    expect(() => normalizeLabInput({ id: 'l1', patientId: 'p1', test: 'HbA1c', value: 7, refLow: 6, refHigh: 4, date: TODAY }, TODAY)).toThrow();
    expect(() => normalizeLabInput({ id: 'l1', patientId: 'p1', test: 'HbA1c', value: 7, date: '2026-12-09' }, TODAY)).toThrow();
    const ok = normalizeLabInput({ id: 'l1', patientId: 'p1', test: 'HbA1c', value: '7,5', unit: '%', refLow: '4', refHigh: '5.6', date: TODAY }, TODAY);
    expect(ok).toMatchObject({ value: 7.5, refLow: 4, refHigh: 5.6 });
    expect(labFlag(ok)).toBe('high');
    expect(labFlag({ value: 3, refLow: 4 })).toBe('low');
    expect(labFlag({ value: 3 })).toBe('no_range');
  });

  it('a wrong entry is voided with a reason, never deleted, and leaves the trend', () => {
    let labs: LabResult[] = [];
    labs = addLabResult(labs, { id: 'l1', patientId: 'p1', test: 'HbA1c', value: 7, unit: '%', date: '2026-10-01' }, 'Nurse', NOW);
    labs = addLabResult(labs, { id: 'l1', patientId: 'p1', test: 'HbA1c', value: 7, unit: '%', date: '2026-10-01' }, 'Nurse', NOW);
    labs = addLabResult(labs, { id: 'l2', patientId: 'p1', test: 'hba1c ', value: 70, unit: '%', date: '2026-11-01' }, 'Nurse', NOW);
    expect(labs).toHaveLength(2);
    expect(labSeries(labs, 'p1', 'HBA1C').map((p) => p.value)).toEqual([7, 70]);
    expect(() => voidLabResult(labs, 'l2', '', 'Dr', NOW)).toThrow(expect.objectContaining({ code: 'REASON_REQUIRED' }));
    labs = voidLabResult(labs, 'l2', 'Decimal point missed', 'Dr', NOW);
    expect(labs).toHaveLength(2);
    expect(labs[1].voided?.reason).toBe('Decimal point missed');
    expect(labSeries(labs, 'p1', 'HbA1c').map((p) => p.value)).toEqual([7]);
  });
});

describe('significant changes (fixed rules)', () => {
  it('finds a new allergy, weight change, repeated diagnosis and out-of-range vitals', () => {
    let v = sign([], 'a', '2026-02-01', content({ vitals: { bp: '120/80', weightKg: '80' } }));
    v = sign(v, 'b', '2026-05-01', content({ vitals: { bp: '150/95', weightKg: '80' } }));
    v = sign(v, 'c', '2026-09-01', content({ vitals: { bp: '150/92', weightKg: '74' } }), { allergies: ['Penicillin'], chronicConditions: ['Hypertension'] });
    const changes = significantChanges(v, [], 'p1', true);
    const kinds = changes.map((c) => `${c.sourceId}:${c.kind}:${c.severity}`);
    expect(kinds).toContain('c:new_allergy:important');
    expect(kinds).toContain('c:new_condition:info');
    expect(kinds).toContain('c:weight_change:important'); // 80 → 74 is −7.5%
    expect(kinds).toContain('b:vital_out_of_range:important'); // moved out of range
    expect(kinds).toContain('c:vital_out_of_range:info'); // still out of range
    expect(kinds).toContain('c:repeated_diagnosis:info'); // third time within a year
    expect(changes[0].date).toBe('2026-09-01');
    expect(changes.find((c) => c.kind === 'weight_change')!.en).toContain('-8%');
  });

  it('does not apply adult vital limits to children or unknown ages', () => {
    const v = sign([], 'a', '2026-02-01', content({ vitals: { hr: '130' } }));
    expect(significantChanges(v, [], 'p1', false).some((c) => c.kind === 'vital_out_of_range')).toBe(false);
    expect(significantChanges(v, [], 'p1', true).some((c) => c.kind === 'vital_out_of_range')).toBe(true);
  });

  it('a small weight change, or one after more than a year, is not flagged', () => {
    let v = sign([], 'a', '2024-01-01', content({ vitals: { weightKg: '80' } }));
    v = sign(v, 'b', '2026-01-01', content({ vitals: { weightKg: '70' } }));
    v = sign(v, 'c', '2026-03-01', content({ vitals: { weightKg: '68' } }));
    expect(significantChanges(v, [], 'p1', true).filter((c) => c.kind === 'weight_change')).toHaveLength(0);
  });

  it('labs: out of range, still out, and back in range', () => {
    const lab = (id: string, date: string, value: number): LabResult => ({
      id, patientId: 'p1', test: 'Potassium', value, unit: 'mmol/L', refLow: 3.5, refHigh: 5.1, date, enteredAt: NOW, enteredBy: 'N',
    });
    const labs = [lab('k1', '2026-01-01', 4.2), lab('k2', '2026-02-01', 5.8), lab('k3', '2026-03-01', 5.9), lab('k4', '2026-04-01', 4.8)];
    const kinds = significantChanges([], labs, 'p1', true).map((c) => `${c.sourceId}:${c.kind}:${c.severity}`);
    expect(kinds).toEqual(['k4:lab_back_in_range:info', 'k3:lab_out_of_range:info', 'k2:lab_out_of_range:important']);
  });
});

describe('age', () => {
  it('uses the date of birth when known', () => {
    expect(ageYears({ dateOfBirth: '2008-12-09' }, '2026-12-08')).toBe(17);
    expect(ageYears({ dateOfBirth: '2008-12-08' }, '2026-12-08')).toBe(18);
    expect(ageYears({ age: 30, ageUnit: 'months' }, '2026-12-08')).toBe(2);
    expect(ageYears({}, '2026-12-08')).toBeUndefined();
  });
});
