import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { finalTranscript, mergeDictation } from '@/lib/voice/dictation';
import { acceptedReport, applyScribeReport, scribeParts } from '@/lib/voice/scribe-apply';
import { DEFAULT_AI_PREFERENCES, normalizeAiPreferences } from '@/lib/clinic-profile';
import type { StructuredScribePayload } from '@/app/api/ai-scribe/route';
import type { ClinicalVisit } from '@/types/logos';

describe('dictation into a field', () => {
  it('adds spoken text after what is already there, editable as plain text', () => {
    expect(mergeDictation('', '  حرارة   منذ يومين ')).toBe('حرارة منذ يومين');
    expect(mergeDictation('Cough', 'for three days')).toBe('Cough for three days');
    expect(mergeDictation('Line one\n', 'line two', true)).toBe('Line one\nline two');
    expect(mergeDictation('Keep', '   ')).toBe('Keep');
  });

  it('only final recognition results are used', () => {
    const results = [{ isFinal: true, 0: { transcript: 'fever' } }, { isFinal: false, 0: { transcript: 'and cou' } }];
    expect(finalTranscript(results)).toBe('fever');
    expect(finalTranscript([{ 0: { transcript: 'a' } }, { isFinal: true, 0: { transcript: 'b' } }], 1)).toBe('b');
  });

  it('voice input is off until the clinic turns it on', () => {
    expect(DEFAULT_AI_PREFERENCES.browserDictation).toBe(false);
    const on = normalizeAiPreferences({ browserDictation: true }, DEFAULT_AI_PREFERENCES);
    expect(on.browserDictation).toBe(true);
    expect(normalizeAiPreferences({ secretaryCanUseAi: false }, on).browserDictation).toBe(true); // other changes keep it
    expect(normalizeAiPreferences({ browserDictation: 'yes' }, on).browserDictation).toBe(false);
  });
});

describe('scribe drafts are accepted part by part', () => {
  const report: StructuredScribePayload = {
    chiefComplaint: 'Fever',
    historyOfPresentIllness: '2 days of fever',
    examinationFindings: 'Red throat',
    specialClinicalNotes: '',
    diagnosis: 'Pharyngitis',
    clinicalAdvice: 'Fluids',
    allergiesMentioned: [],
    uncertainTermsToReview: [],
    vitalSigns: { temp: '38.6', hr: '' },
    prescriptions: [
      { drugName: 'Paracetamol', dosage: '500 mg', route: 'oral', frequency: 'tds', duration: '3 days' },
      { drugName: 'Amoxicillin', dosage: '500 mg', route: 'oral', frequency: 'tds', duration: '7 days' },
    ],
    diagnostics: [{ type: 'lab', name: 'CBC', urgency: 'routine' }],
  };
  const visit = {
    id: 'v1',
    patientId: 'p1',
    chiefComplaint: 'Typed by doctor',
    historyOfPresentIllness: '',
    examinationFindings: '',
    diagnosis: '',
    clinicalAdvice: '',
    vitalSigns: { bp: '120/80' },
    diagnostics: [],
    prescriptions: [],
    procedures: [],
  } as unknown as ClinicalVisit;

  it('lists only the parts that have content', () => {
    expect(scribeParts(report)).toEqual(['complaint', 'history', 'examination', 'vitals', 'diagnosis', 'advice', 'orders', 'medications']);
  });

  it('nothing accepted: the visit keeps what the doctor typed', () => {
    const out = applyScribeReport(visit, acceptedReport(report, new Set(), new Set()), 0);
    expect(out.visit.chiefComplaint).toBe('Typed by doctor');
    expect(out.visit.vitalSigns).toEqual({ bp: '120/80' }); // vitals are no longer applied silently
    expect(out.visit.clinicalAdvice).toBe('');
    expect(out.visit.prescriptions).toEqual([]);
    expect(out.visit.diagnostics).toEqual([]);
  });

  it('accepted parts are applied; medicines only when ticked one by one', () => {
    const r = acceptedReport(report, new Set(['diagnosis', 'vitals', 'medications']), new Set([1]));
    const out = applyScribeReport(visit, r, 0);
    expect(out.visit.diagnosis).toBe('Pharyngitis');
    expect(out.visit.vitalSigns).toEqual({ bp: '120/80', temp: '38.6' });
    expect(out.visit.chiefComplaint).toBe('Typed by doctor');
    expect(out.visit.prescriptions.map((p) => p.drugName)).toEqual(['Amoxicillin']);
    expect(out.visit.prescriptions[0].instructions).toBe('[oral]');
    // Ticked medicines without accepting the medicines part add nothing.
    expect(acceptedReport(report, new Set(), new Set([0])).prescriptions).toEqual([]);
  });
});

describe('scribe consent log (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-voice-'));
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

  it('records who confirmed consent and when; hidden from reception; unknown patients refused', async () => {
    const r = await store().transaction(() => store().registerPatientAndBook({ fullName: 'Consent Patient', phone: '07700000777', feeIqd: 0 }));
    await store().transaction(() => store().recordScribeConsent(r.patient.id, 'Dr Voice'));
    const snap = store().getSnapshot();
    expect(snap.scribeConsents).toHaveLength(1);
    expect(snap.scribeConsents![0]).toMatchObject({ patientId: r.patient.id, by: 'Dr Voice' });
    expect(mod.sanitizeSnapshotForRole('secretary', snap).scribeConsents).toEqual([]);
    await expect(store().transaction(() => store().recordScribeConsent('nobody', 'Dr Voice'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
