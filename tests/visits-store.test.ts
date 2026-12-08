import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { normalizeLabInput, normalizeVisitContent } from '@/lib/clinical/visits';
import { normalizeFollowUpInput } from '@/lib/retention/recall';

const TODAY = '2026-12-10';

describe('signed visits in the store (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;
  let patientId = '';
  let appointmentId = '';

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 10, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-visits-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
    const r = await store().transaction(() =>
      store().registerPatientAndBook({ fullName: 'Visit Patient', phone: '07700000601', feeIqd: 0, allergies: ['Penicillin'] })
    );
    patientId = r.patient.id;
    appointmentId = r.appointment.id;
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const draft = (over: Record<string, unknown> = {}) => ({
    patientId,
    appointmentId,
    chiefComplaint: 'Fever',
    historyOfPresentIllness: '',
    pastMedicalHistory: '',
    vitals: { bp: '120/80', hr: '88', temp: '38.4', spo2: '97', weightKg: '70' },
    examinationNotes: 'Red throat',
    investigations: { lab: [], radiology: [], histopathology: [], procedures: [], notes: '' },
    diagnosisPrimary: 'Pharyngitis',
    diagnosisIcd10: 'J02.9',
    differentialDiagnosis: '',
    prescriptionItems: [],
    referralTo: '',
    referralUrgency: 'routine' as const,
    referralReason: '',
    updatedAt: new Date().toISOString(),
    ...over,
  });

  it('signing keeps the visit, clears the draft and sets the follow-up for recall', async () => {
    await store().transaction(() => store().saveEncounterDraft(draft()));
    expect(store().getSnapshot().encounters[patientId]).toBeDefined();
    const followUp = normalizeFollowUpInput({ patientId, dueDate: '2026-12-20', note: 'Recheck throat' }, TODAY);
    const { visitId } = await store().transaction(() =>
      store().signVisit({ patientId, appointmentId, content: normalizeVisitContent(draft()), followUp }, 'Dr Visit')
    );
    const snap = store().getSnapshot();
    expect(snap.encounters[patientId]).toBeUndefined();
    const visit = snap.visits!.find((v) => v.id === visitId)!;
    expect(visit).toMatchObject({ patientId, appointmentId, date: TODAY });
    expect(visit.versions[0]).toMatchObject({ signedBy: 'Dr Visit', allergies: ['Penicillin'], vitals: { temp: 38.4, systolic: 120 } });
    expect(snap.recall!.followUps.find((f) => f.patientId === patientId)).toMatchObject({ dueDate: '2026-12-20', note: 'Recheck throat' });
  });

  it('the same appointment cannot be signed twice; unknown patients are refused', async () => {
    await expect(
      store().transaction(() => store().signVisit({ patientId, appointmentId, content: normalizeVisitContent(draft()) }, 'Dr Visit'))
    ).rejects.toMatchObject({ code: 'ALREADY_SIGNED' });
    await expect(
      store().transaction(() => store().signVisit({ patientId: 'nobody', content: normalizeVisitContent(draft()) }, 'Dr Visit'))
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('a correction adds a version and clears only the correction draft', async () => {
    const visit = store().getSnapshot().visits![0];
    await store().transaction(() => store().saveEncounterDraft(draft({ amendsVisitId: visit.id, diagnosisPrimary: 'Tonsillitis' })));
    await store().transaction(() =>
      store().amendSignedVisit(
        { visitId: visit.id, content: normalizeVisitContent(draft({ diagnosisPrimary: 'Tonsillitis' })), reason: 'Exudate seen on review' },
        'Dr Two'
      )
    );
    const snap = store().getSnapshot();
    const after = snap.visits!.find((v) => v.id === visit.id)!;
    expect(after.versions.map((v) => v.content.diagnosisPrimary)).toEqual(['Pharyngitis', 'Tonsillitis']);
    expect(after.versions[1]).toMatchObject({ signedBy: 'Dr Two', reason: 'Exudate seen on review' });
    expect(snap.encounters[patientId]).toBeUndefined();
  });

  it('the server refuses a signature with an unacknowledged critical finding, then keeps the reason', async () => {
    const rxDraft = draft({ appointmentId: undefined, prescriptionItems: [{ id: 'r1', drugName: 'Amoxicillin', dosage: '500 mg', frequency: 'tds', duration: '7 days', instructions: '' }] });
    const content = normalizeVisitContent(rxDraft);
    await expect(store().transaction(() => store().signVisit({ patientId, content }, 'Dr Visit'))).rejects.toMatchObject({ code: 'REVIEW_REQUIRED' });
    const before = store().getSnapshot().visits!.length;
    const { visitId } = await store().transaction(() =>
      store().signVisit({ patientId, content, acks: { 'med-allergy-r1': 'Allergy was a rash to cloxacillin; tolerated amoxicillin before' } }, 'Dr Visit')
    );
    const snap = store().getSnapshot();
    expect(snap.visits!.length).toBe(before + 1);
    const review = snap.visits!.find((v) => v.id === visitId)!.versions[0].review!;
    expect(review.acknowledgements[0]).toMatchObject({ findingId: 'med-allergy-r1' });
    expect(review.findings.find((f) => f.id === 'med-allergy-r1')?.tier).toBe('critical');
  });

  it('lab results: stored, voided with a reason, and hidden from reception', async () => {
    const input = normalizeLabInput({ id: 'lab-1', patientId, test: 'CRP', value: 48, unit: 'mg/L', refHigh: 5, date: TODAY }, TODAY);
    await store().transaction(() => store().addLabResult(input, 'Nurse'));
    await store().transaction(() => store().voidLabResult('lab-1', 'Wrong patient', 'Dr Visit'));
    const snap = store().getSnapshot();
    expect(snap.labResults).toHaveLength(1);
    expect(snap.labResults![0].voided).toMatchObject({ reason: 'Wrong patient', by: 'Dr Visit' });
    const reception = mod.sanitizeSnapshotForRole('secretary', snap);
    expect(reception.visits).toEqual([]);
    expect(reception.labResults).toEqual([]);
    expect(mod.sanitizeSnapshotForRole('doctor', snap).visits).toHaveLength(2);
  });
});
