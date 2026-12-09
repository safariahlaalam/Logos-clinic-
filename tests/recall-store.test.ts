import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { normalizeContactInput, normalizeFollowUpInput, normalizeRules, recallWorkList } from '@/lib/retention/recall';

const TODAY = '2026-12-10';

describe('recall in the store (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;
  const recall = () => store().getSnapshot().recall!;
  let patientId = '';

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 10, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-recall-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
    const r = await store().transaction(() => store().registerPatientAndBook({ fullName: 'Recall Patient', phone: '07700000501', feeIqd: 0 }));
    patientId = r.patient.id;
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('saves rules and a follow-up, and keeps recall away from reception', async () => {
    await store().transaction(() => store().setRecallRules(normalizeRules({ chronic: [{ id: 'dm', condition: 'Diabetes', intervalDays: 90 }], lapsedDays: 365 })));
    await store().transaction(() =>
      store().setPatientFollowUp(normalizeFollowUpInput({ patientId, dueDate: '2026-12-11', note: 'Check HbA1c' }, TODAY), 'Doctor')
    );
    expect(recall().rules.chronic).toHaveLength(1);
    expect(recall().followUps[0]).toMatchObject({ patientId, dueDate: '2026-12-11', setOn: TODAY, by: 'Doctor' });
    // Recall belongs to doctors and admins; reception gets none of it.
    expect(mod.sanitizeSnapshotForRole('secretary', store().getSnapshot()).recall).toBeUndefined();
    expect(mod.sanitizeSnapshotForRole('doctor', store().getSnapshot()).recall!.followUps[0].note).toBe('Check HbA1c');
  });

  it('a booked patient is not listed until the booking is gone', async () => {
    const snap = store().getSnapshot();
    // registerPatientAndBook booked today: an upcoming visit hides the recall.
    expect(recallWorkList(recall(), snap.patients, snap.appointments, TODAY)).toHaveLength(0);
    const apt = snap.appointments.find((a) => a.patientId === patientId)!;
    await store().transaction(() => store().updateAppointmentStatus({ appointmentId: apt.id, status: 'cancelled' }));
    const after = store().getSnapshot();
    expect(recallWorkList(recall(), after.patients, after.appointments, TODAY)[0]).toMatchObject({ patientId, kind: 'follow_up' });
  });

  it('records outcomes, ignores retries, and refuses unknown patients', async () => {
    const snap = store().getSnapshot();
    const key = recallWorkList(recall(), snap.patients, snap.appointments, TODAY)[0].key;
    const input = normalizeContactInput({ id: 'c1', patientId, recallKey: key, outcome: 'opted_out', date: TODAY });
    await store().transaction(() => store().recordRecallContact(input, 'Reception'));
    await store().transaction(() => store().recordRecallContact(input, 'Reception'));
    expect(recall().contacts).toHaveLength(1);
    expect(recall().optedOut).toEqual([patientId]);
    await store().transaction(() => store().allowRecallContact(patientId));
    expect(recall().optedOut).toEqual([]);
    await expect(store().transaction(() => store().allowRecallContact('nobody'))).rejects.toThrow(/Patient not found/);
  });
});
