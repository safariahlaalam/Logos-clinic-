import { describe, expect, it } from 'vitest';
import { normalizeAcks, preRxReview, toStoredReview, unacknowledged, type ReviewPatient } from '@/lib/clinical/pre-rx-review';
import { normalizeVisitContent } from '@/lib/clinical/visits';

const TODAY = '2026-12-08';
const adult: ReviewPatient = { allergies: [], chronicConditions: [], currentMedications: [], gender: 'male', age: 40, updatedAt: '2026-11-01T09:00:00Z' };

const full = (over: Record<string, unknown> = {}) =>
  normalizeVisitContent({
    chiefComplaint: 'Sore throat',
    historyOfPresentIllness: '3 days',
    examinationNotes: 'Exudate',
    vitals: { bp: '120/80', hr: '80', temp: '38.5', spo2: '98', weightKg: '75' },
    diagnosisPrimary: 'Tonsillitis',
    prescriptionItems: [{ id: 'r1', drugName: 'Amoxicillin', dosage: '500 mg', frequency: 'tds', duration: '7 days', instructions: '' }],
    ...over,
  });

describe('the 11-point review', () => {
  it('lists the 11 points in order', () => {
    const r = preRxReview({ content: full(), patient: { ...adult, allergies: ['Sulfa'] }, today: TODAY, followUpDate: '2026-12-15' });
    expect(r.points.map((p) => p.key)).toEqual([
      'complaint', 'history', 'allergies', 'findings', 'vitals', 'diagnosis', 'differential', 'investigations', 'plan', 'rx_safety', 'follow_up',
    ]);
    expect(r.points.every((p) => p.status === 'ok' || p.status === 'none')).toBe(true);
    expect(r.findings).toEqual([]);
  });

  it('unrecorded allergies are critical with a prescription, important without', () => {
    const withRx = preRxReview({ content: full(), patient: adult, today: TODAY });
    expect(withRx.findings.find((f) => f.id === 'point-allergies')?.tier).toBe('critical');
    const noRx = preRxReview({ content: full({ prescriptionItems: [] }), patient: adult, today: TODAY });
    expect(noRx.findings.find((f) => f.id === 'point-allergies')?.tier).toBe('important');
    const confirmed = preRxReview({ content: full(), patient: adult, today: TODAY, noKnownAllergiesConfirmed: true });
    expect(confirmed.findings.find((f) => f.id === 'point-allergies')).toBeUndefined();
  });

  it('a penicillin allergy against amoxicillin is critical, definite, sourced and dated', () => {
    const r = preRxReview({ content: full(), patient: { ...adult, allergies: ['Penicillin'] }, today: TODAY });
    const f = r.findings.find((x) => x.id === 'med-allergy-r1')!;
    expect(f).toMatchObject({ tier: 'critical', certainty: 'definite', point: 'rx_safety', referenceDate: '2026-11-01' });
    expect(f.source).toBeTruthy();
    expect(r.points.find((p) => p.key === 'rx_safety')?.status).toBe('issues');
  });

  it('a drug the engine does not know is important with insufficient data, never silently safe', () => {
    const r = preRxReview({
      content: full({ prescriptionItems: [{ id: 'r1', drugName: 'Unknownium', dosage: '', frequency: '', duration: '', instructions: '' }] }),
      patient: { ...adult, allergies: ['none known'] },
      today: TODAY,
    });
    expect(r.findings.find((f) => f.id === 'med-unknown-r1')).toMatchObject({ tier: 'important', certainty: 'insufficient_data' });
  });

  it('gaps: missing diagnosis with a prescription, no vitals, no plan, no follow-up', () => {
    const r = preRxReview({ content: full({ diagnosisPrimary: '', vitals: {} }), patient: { ...adult, allergies: ['x-none'] }, today: TODAY });
    expect(r.findings.find((f) => f.id === 'point-diagnosis')).toMatchObject({ tier: 'important', titleEn: 'Prescription without a diagnosis' });
    expect(r.findings.find((f) => f.id === 'point-vitals')?.tier).toBe('important');
    expect(r.findings.find((f) => f.id === 'point-follow_up')?.tier).toBe('optional');
    const noPlan = preRxReview({ content: normalizeVisitContent({ chiefComplaint: 'Check-up' }), patient: adult, today: TODAY });
    expect(noPlan.findings.find((f) => f.id === 'point-plan')?.tier).toBe('important');
  });

  it('a child without a weight: the engine asks for it', () => {
    const r = preRxReview({ content: full({ vitals: {} }), patient: { ...adult, age: 5, allergies: ['none'] }, today: TODAY });
    expect(r.findings.some((f) => f.id === 'med-peds-missing-weight-r1')).toBe(true);
  });

  it('critical findings need a written reason; the stored review keeps them', () => {
    const r = preRxReview({ content: full(), patient: { ...adult, allergies: ['Penicillin'] }, today: TODAY });
    expect(unacknowledged(r, {}).map((f) => f.id)).toEqual(['med-allergy-r1']);
    expect(unacknowledged(r, { 'med-allergy-r1': 'ok' })).toHaveLength(1); // too short
    const acks = { 'med-allergy-r1': 'Tolerated amoxicillin in 2025 without reaction' };
    expect(unacknowledged(r, acks)).toHaveLength(0);
    const stored = toStoredReview(r, acks);
    expect(stored.acknowledgements).toEqual([{ findingId: 'med-allergy-r1', reason: acks['med-allergy-r1'] }]);
    expect(stored.points).toHaveLength(11);
  });

  it('acknowledgements from a browser are cleaned', () => {
    expect(normalizeAcks({ 'med-allergy-r1': '  why  ', 'bad id!': 'x', n: 5 })).toEqual({ 'med-allergy-r1': 'why' });
    expect(normalizeAcks('nope')).toEqual({});
  });
});
