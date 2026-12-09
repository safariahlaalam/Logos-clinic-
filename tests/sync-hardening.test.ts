import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CHANGE_TTL_DAYS, MAX_APPLIED_CHANGES, isDuplicateChangeError, newChangeId, recordChange, validChangeId, wasApplied, type AppliedChange } from '@/lib/sync/changes';
import { visitDifferences, visitSaveConflict, validBase } from '@/lib/sync/visit-conflict';
import { afterReplay, heldGroups, replayOutcome, splitByAuthor, type QueuedMutation } from '@/lib/sync/offline-replay';
import { LOCAL_BACKUP_KEEP_DAYS, runDailyBackup } from '@/lib/persistence/local-backup';
import type { ClinicalEncounterDraft } from '@/lib/lan-sync-store';

const NOW = Date.parse('2026-12-08T10:00:00Z');
const change = (id: string, daysAgo = 0, req = 'r'): AppliedChange => ({ id, action: 'add_expense', by: 'u', at: new Date(NOW - daysAgo * 86_400_000).toISOString(), req });

describe('change ids', () => {
  it('accepts only safe ids and makes unique ones', () => {
    expect(validChangeId('c1abcdef')).toBe('c1abcdef');
    expect(validChangeId('short')).toBeNull();
    expect(validChangeId('bad id with spaces')).toBeNull();
    expect(validChangeId(42)).toBeNull();
    const a = newChangeId();
    const b = newChangeId();
    expect(validChangeId(a)).toBe(a);
    expect(a).not.toBe(b);
  });

  it('remembers ids for 7 days and at most 5000, newest kept', () => {
    let list = recordChange([], change('old00001', CHANGE_TTL_DAYS + 1), NOW);
    list = recordChange(list, change('new00001'), NOW);
    expect(list.map((c) => c.id)).toEqual(['new00001']);
    const many = Array.from({ length: MAX_APPLIED_CHANGES }, (_, i) => change(`id${String(i).padStart(6, '0')}`));
    const capped = recordChange(many, change('last0001'), NOW);
    expect(capped).toHaveLength(MAX_APPLIED_CHANGES);
    expect(capped[capped.length - 1].id).toBe('last0001');
    expect(capped[0].id).toBe('id000001');
  });

  it('a second save in the same request is not a repeat; another request is', () => {
    const list = [change('abcdefgh', 0, 'req-1')];
    expect(wasApplied(list, 'abcdefgh', 'req-1')).toBe(false);
    expect(wasApplied(list, 'abcdefgh', 'req-2')).toBe(true);
    expect(wasApplied(list, 'abcdefgh')).toBe(true);
    expect(wasApplied(undefined, 'abcdefgh')).toBe(false);
  });
});

describe('replaying the offline queue', () => {
  const q = (id: string, author?: string): QueuedMutation => ({ id, body: { action: 'add_expense', changeId: `c-${id}-xxxx` }, createdAt: 1, author, authorName: author ? `Name ${author}` : undefined });

  it('replays only the signed-in person\'s changes and holds the others, grouped by person', () => {
    const queue = [q('1', 'doctor-user'), q('2', 'secretary-user'), q('3'), q('4', 'secretary-user')];
    const { mine, held } = splitByAuthor(queue, 'doctor-user');
    // Items queued by older versions have no author and are replayed as before.
    expect(mine.map((x) => x.id)).toEqual(['1', '3']);
    expect(heldGroups(held)).toEqual([{ author: 'secretary-user', name: 'Name secretary-user', count: 2 }]);
  });

  it('keeps changes added while replaying', () => {
    const latest = [q('1'), q('2'), q('5')];
    expect(afterReplay(latest, new Set(['1', '2'])).map((x) => x.id)).toEqual(['5']);
  });

  it('a change for another person is held, refused notes are reported, no answer is retried', () => {
    expect(replayOutcome(409, 'AUTHOR_CHANGED')).toBe('held');
    expect(replayOutcome(409, 'VISIT_CONFLICT')).toBe('rejected');
    expect(replayOutcome(200)).toBe('done');
    expect(replayOutcome(null)).toBe('retry');
    expect(replayOutcome(503)).toBe('retry');
  });
});

const draftOf = (over: Partial<ClinicalEncounterDraft> = {}): ClinicalEncounterDraft => ({
  patientId: 'p1',
  chiefComplaint: 'Fever',
  historyOfPresentIllness: '',
  pastMedicalHistory: '',
  vitals: { bp: '120/80', hr: '88', temp: '38.4', spo2: '97', weightKg: '70' },
  examinationNotes: '',
  investigations: { lab: [], radiology: [], histopathology: [], procedures: [], notes: '' },
  diagnosisPrimary: '',
  diagnosisIcd10: '',
  differentialDiagnosis: '',
  prescriptionItems: [],
  referralTo: '',
  referralUrgency: 'routine',
  referralReason: '',
  updatedAt: '2026-12-08T10:00:00.000Z',
  ...over,
});

describe('visit notes versions (pure)', () => {
  it('refuses a save that started from an older version, from empty notes when notes exist, or after signing', () => {
    const current = draftOf();
    expect(visitSaveConflict(current, '2026-12-08T10:00:00.000Z')).toBe(false);
    expect(visitSaveConflict(current, '2026-12-08T09:00:00.000Z')).toBe(true);
    expect(visitSaveConflict(current, null)).toBe(true);
    expect(visitSaveConflict(undefined, null)).toBe(false);
    expect(visitSaveConflict(undefined, '2026-12-08T09:00:00.000Z')).toBe(true); // signed meanwhile
    expect(visitSaveConflict(current, '2026-12-08T09:00:00.000Z', true)).toBe(false); // the doctor chose to keep their version
    expect(visitSaveConflict(current, undefined)).toBe(false); // older browsers: not checked
    expect(validBase('2026-12-08T10:00:00.000Z')).toBe('2026-12-08T10:00:00.000Z');
    expect(validBase(null)).toBeNull();
    expect(validBase('nonsense')).toBeUndefined();
  });

  it('lists the parts that differ, in words the doctor can compare', () => {
    const mine = draftOf({ chiefComplaint: 'Fever and cough', prescriptionItems: [{ id: 'a', drugName: 'Paracetamol', dosage: '500 mg', frequency: 'tds', duration: '3 days', instructions: '' }] });
    const theirs = draftOf({ vitals: { bp: '130/85', hr: '88', temp: '38.4', spo2: '97', weightKg: '70' } });
    const d = visitDifferences(mine, theirs);
    expect(d.map((x) => x.key)).toEqual(['chiefComplaint', 'vitals', 'prescription']);
    expect(d[0]).toMatchObject({ mine: 'Fever and cough', theirs: 'Fever' });
    expect(d[2].mine).toContain('Paracetamol 500 mg tds 3 days');
    expect(visitDifferences(mine, null).find((x) => x.key === 'chiefComplaint')?.theirs).toBe('');
  });
});

describe('the store applies each change once and keeps visit notes safe (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;
  let patientId = '';

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 8, 10, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-sync-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
    const r = await store().transaction(() => store().registerPatientAndBook({ fullName: 'Sync Patient', phone: '07700000901', feeIqd: 0 }));
    patientId = r.patient.id;
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  let phone = 910;
  const book = (name: string, tel = `07700000${phone++}`) => store().transaction(() => store().registerPatientAndBook({ fullName: name, phone: tel, feeIqd: 0 }));

  it('a change sent again by another request is not applied twice', async () => {
    const ctx = { id: 'cdupl0001', action: 'register_and_book', by: 'secretary-user', req: 'req-a' };
    await mod.changeContext.run(ctx, () => book('Once Only', '07700000999'));
    const count = () => store().getSnapshot().patients.filter((p) => p.fullName === 'Once Only').length;
    expect(count()).toBe(1);
    await expect(mod.changeContext.run({ ...ctx, req: 'req-b' }, () => book('Once Only', '07700000998'))).rejects.toSatisfy(isDuplicateChangeError);
    expect(count()).toBe(1);
    // The id is recorded with the change, and never sent to a browser.
    expect(store().getSnapshot().appliedChanges?.some((c) => c.id === 'cdupl0001')).toBe(true);
    expect(mod.sanitizeSnapshotForRole('doctor', store().getSnapshot()).appliedChanges).toBeUndefined();
  });

  it('two saves inside one request are one change', async () => {
    const ctx = { id: 'ctwice001', action: 'register_and_book', by: 'secretary-user', req: 'req-c' };
    await mod.changeContext.run(ctx, async () => {
      await book('First of two');
      await book('Second of two');
    });
    const names = store().getSnapshot().patients.map((p) => p.fullName);
    expect(names).toContain('First of two');
    expect(names).toContain('Second of two');
  });

  it('visit notes: a stale save is refused with the current notes, a forced save keeps the doctor\'s choice', async () => {
    const save = (d: ClinicalEncounterDraft, base?: string | null, force = false) =>
      store().transaction(() => store().saveEncounterDraft(d, base, force));
    await save(draftOf({ patientId, chiefComplaint: 'Device A' }), null);
    const first = store().getSnapshot().encounters[patientId];

    vi.setSystemTime(new Date(2026, 11, 8, 10, 5, 0));
    // Device B started from the same notes and saves first.
    await save(draftOf({ patientId, chiefComplaint: 'Device B' }), first.updatedAt);
    const second = store().getSnapshot().encounters[patientId];
    expect(second.chiefComplaint).toBe('Device B');

    vi.setSystemTime(new Date(2026, 11, 8, 10, 6, 0));
    // Device A saves from its old version: refused, and told what is there now.
    let caught: unknown;
    await save(draftOf({ patientId, chiefComplaint: 'Device A edited' }), first.updatedAt).catch((e) => (caught = e));
    expect(caught).toBeInstanceOf(mod.VisitConflictError);
    expect((caught as InstanceType<typeof mod.VisitConflictError>).current?.chiefComplaint).toBe('Device B');
    expect(store().getSnapshot().encounters[patientId].chiefComplaint).toBe('Device B');

    // Notes started empty on a third device while notes exist: refused too.
    await expect(save(draftOf({ patientId, chiefComplaint: 'Device C' }), null)).rejects.toBeInstanceOf(mod.VisitConflictError);

    // The doctor on device A chooses to keep their version.
    await save(draftOf({ patientId, chiefComplaint: 'Device A edited' }), first.updatedAt, true);
    expect(store().getSnapshot().encounters[patientId].chiefComplaint).toBe('Device A edited');
  });
});

describe('daily copy on the clinic computer', () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-backup-'));
    fs.writeFileSync(path.join(dir, 'clinic-sync-store.json'), JSON.stringify({ version: 3, patients: [] }));
    fs.writeFileSync(path.join(dir, 'audit.jsonl'), '{"a":1}\n');
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'not data');
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('copies the data files, checks the copy as a restore would, and does it once a day', async () => {
    const r = await runDailyBackup(dir, '2026-12-08');
    expect(r.ok).toBe(true);
    expect(r.files.map((f) => f.name)).toEqual(['audit.jsonl', 'clinic-sync-store.json']);
    const copy = path.join(dir, 'backups', '2026-12-08');
    expect(fs.readFileSync(path.join(copy, 'clinic-sync-store.json'), 'utf8')).toBe(fs.readFileSync(path.join(dir, 'clinic-sync-store.json'), 'utf8'));
    expect(JSON.parse(fs.readFileSync(path.join(copy, 'manifest.json'), 'utf8')).ok).toBe(true);
    expect((await runDailyBackup(dir, '2026-12-08')).skipped).toBe(true);
  });

  it('makes the copy again when today\'s copy is damaged', async () => {
    fs.writeFileSync(path.join(dir, 'backups', '2026-12-08', 'clinic-sync-store.json'), '{"version":');
    const r = await runDailyBackup(dir, '2026-12-08');
    expect(r.ok).toBe(true);
    expect(r.skipped).toBeUndefined();
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'backups', '2026-12-08', 'clinic-sync-store.json'), 'utf8')).version).toBe(3);
  });

  it('does not keep a copy of an unreadable data file, and keeps the earlier good copies', async () => {
    fs.writeFileSync(path.join(dir, 'clinic-sync-store.json'), '{"broken"');
    const r = await runDailyBackup(dir, '2026-12-09');
    expect(r.ok).toBe(false);
    expect(fs.existsSync(path.join(dir, 'backups', '2026-12-09'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'backups', '2026-12-08', 'manifest.json'))).toBe(true);
    fs.writeFileSync(path.join(dir, 'clinic-sync-store.json'), JSON.stringify({ version: 4 }));
  });

  it('keeps the newest 14 days', async () => {
    for (let d = 10; d <= 27; d++) await runDailyBackup(dir, `2026-12-${d}`);
    const days = fs.readdirSync(path.join(dir, 'backups')).sort();
    expect(days).toHaveLength(LOCAL_BACKUP_KEEP_DAYS);
    expect(days[0]).toBe('2026-12-14');
    expect(days[days.length - 1]).toBe('2026-12-27');
  });
});
