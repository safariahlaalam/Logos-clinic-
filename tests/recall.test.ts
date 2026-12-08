import { describe, expect, it } from 'vitest';
import {
  allowContactAgain,
  emptyRecall,
  lastVisitOf,
  normalizeContactInput,
  normalizeFollowUpInput,
  normalizeRules,
  recallMessage,
  recallWorkList,
  recordContact,
  setFollowUp,
  type ClinicRecall,
  type RecallAppointment,
  type RecallPatient,
} from '@/lib/retention/recall';

const TODAY = '2026-12-10';
const visit = (patientId: string, day: string, status = 'completed'): RecallAppointment => ({ patientId, appointmentDate: day, status });

function withRules(r: ClinicRecall, chronic: Array<{ id: string; condition: string; intervalDays: number }>, lapsedDays = 365): ClinicRecall {
  return { ...r, rules: normalizeRules({ chronic, lapsedDays, followUpLeadDays: 2, snoozeDays: 3 }) };
}

describe('recall rules and inputs', () => {
  it('validates settings', () => {
    expect(() => normalizeRules({ chronic: [{ id: 'r1', condition: 'Diabetes', intervalDays: 3 }] })).toThrow(/7 to 730/);
    expect(() => normalizeRules({ chronic: [{ id: 'r1', condition: 'Diabetes', intervalDays: 90 }, { id: 'r2', condition: ' diabetes ', intervalDays: 60 }] })).toThrow(/twice/);
    expect(() => normalizeRules({ chronic: [], lapsedDays: 10 })).toThrow(/at least 30/);
    expect(normalizeRules({ chronic: [], lapsedDays: 0 }).lapsedDays).toBe(0);
    expect(normalizeRules({}).snoozeDays).toBe(3);
  });

  it('validates follow-ups and contacts', () => {
    expect(() => normalizeFollowUpInput({ patientId: 'p1', dueDate: '2026-12-01' }, TODAY)).toThrow(/past/);
    expect(() => normalizeFollowUpInput({ patientId: 'p1', dueDate: '2026-02-30' }, TODAY)).toThrow(/invalid/);
    expect(normalizeFollowUpInput({ patientId: 'p1', dueDate: '' }, TODAY).dueDate).toBeNull();
    expect(normalizeFollowUpInput({ patientId: 'p1', dueDate: '2027-01-10', note: ' HbA1c ' }, TODAY)).toEqual({ patientId: 'p1', dueDate: '2027-01-10', note: 'HbA1c' });
    expect(() => normalizeContactInput({ id: 'c1', patientId: 'p1', recallKey: 'k', outcome: 'maybe', date: TODAY })).toThrow(/outcome/);
    expect(normalizeContactInput({ id: 'c1', patientId: 'p1', recallKey: 'k', outcome: 'spoke', channel: 'sms', date: TODAY }).channel).toBe('phone');
  });
});

describe('recall work list', () => {
  const patients: RecallPatient[] = [
    { id: 'diab', chronicConditions: ['Type 2 Diabetes'] },
    { id: 'old', lastVisitDate: '2025-06-01' },
    { id: 'recent', chronicConditions: ['Diabetes'] },
    { id: 'booked', lastVisitDate: '2024-01-01' },
  ];
  const apts: RecallAppointment[] = [
    visit('diab', '2026-08-01'),
    visit('recent', '2026-11-20'),
    { patientId: 'booked', appointmentDate: '2026-12-15', status: 'scheduled' },
    visit('old', '2025-12-01', 'no_show'), // did not come: not a visit
  ];

  it('lists due chronic and lapsed patients, skips recent and booked ones', () => {
    const r = withRules(emptyRecall(), [{ id: 'dm', condition: 'diabetes', intervalDays: 90 }]);
    const list = recallWorkList(r, patients, apts, TODAY);
    expect(list.map((i) => [i.patientId, i.kind])).toEqual([
      ['diab', 'chronic'],
      ['old', 'lapsed'],
    ]);
    expect(list[0]).toMatchObject({ dueDate: '2026-10-30', overdueDays: 41, lastVisit: '2026-08-01', condition: 'diabetes' });
    expect(lastVisitOf(patients[1], apts)).toBe('2025-06-01');
  });

  it('follow-ups come first, show early, and close when the patient returns', () => {
    let r = withRules(emptyRecall(), []);
    r = setFollowUp(r, { patientId: 'recent', dueDate: '2026-12-12' }, 'Dr', '2026-11-20', 'fu1');
    expect(recallWorkList(r, patients, apts, TODAY)[0]).toMatchObject({ patientId: 'recent', kind: 'follow_up', key: 'fu:fu1', overdueDays: -2 });
    expect(recallWorkList(r, patients, apts, '2026-12-09').some((i) => i.patientId === 'recent')).toBe(false); // 3 days early: not yet
    const back = [...apts, visit('recent', '2026-12-05')];
    expect(recallWorkList(r, patients, back, TODAY).some((i) => i.patientId === 'recent')).toBe(false);
    r = setFollowUp(r, { patientId: 'recent', dueDate: null }, 'Dr', TODAY, 'x');
    expect(r.followUps).toHaveLength(0);
  });

  it('outcomes snooze, close or opt the patient out', () => {
    const r0 = withRules(emptyRecall(), [{ id: 'dm', condition: 'diabetes', intervalDays: 90 }]);
    const key = recallWorkList(r0, patients, apts, TODAY)[0].key;
    const contact = (r: ClinicRecall, id: string, outcome: 'no_answer' | 'booked' | 'opted_out', date: string) =>
      recordContact(r, normalizeContactInput({ id, patientId: 'diab', recallKey: key, outcome, date }), 'Reception', `${date}T09:00:00Z`);

    let r = contact(r0, 'c1', 'no_answer', TODAY);
    expect(recallWorkList(r, patients, apts, TODAY).some((i) => i.patientId === 'diab')).toBe(false);
    const later = recallWorkList(r, patients, apts, '2026-12-13').find((i) => i.patientId === 'diab')!;
    expect(later).toMatchObject({ attempts: 1, lastContact: { outcome: 'no_answer' } });
    expect(contact(r, 'c1', 'no_answer', TODAY).contacts).toHaveLength(1); // retry ignored

    const booked = contact(r, 'c2', 'booked', '2026-12-13');
    // Chronic recall closed; the last visit is too recent to count as lapsed.
    expect(recallWorkList(booked, patients, apts, '2026-12-20').some((i) => i.patientId === 'diab')).toBe(false);

    r = contact(r, 'c3', 'opted_out', '2026-12-13');
    expect(r.optedOut).toEqual(['diab']);
    expect(recallWorkList(r, patients, apts, '2027-06-01').some((i) => i.patientId === 'diab')).toBe(false);
    r = allowContactAgain(r, 'diab');
    expect(r.optedOut).toEqual([]);
  });

  it('a new visit starts a new chronic cycle', () => {
    const r = withRules(emptyRecall(), [{ id: 'dm', condition: 'diabetes', intervalDays: 90 }]);
    const first = recallWorkList(r, patients, apts, TODAY).find((i) => i.patientId === 'diab')!;
    const closed = recordContact(r, normalizeContactInput({ id: 'c1', patientId: 'diab', recallKey: first.key, outcome: 'booked', date: TODAY }), 'R', TODAY);
    const withVisit = [...apts, visit('diab', '2026-12-12')];
    const next = recallWorkList(closed, patients, withVisit, '2027-03-15').find((i) => i.patientId === 'diab')!;
    expect(next.key).not.toBe(first.key);
    expect(next.dueDate).toBe('2027-03-12');
  });

  it('builds a short WhatsApp message', () => {
    expect(recallMessage('follow_up', 'Sara Ali', 'en', 'Logos')).toContain('Hello Sara');
    expect(recallMessage('chronic', 'سارة علي', 'ar', 'لوغوس')).toContain('مرحباً سارة');
  });
});
