import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { normalizeAiPreferences, normalizeBrandingUpdate, normalizeTemplateInput } from '@/lib/clinic-profile';
import { normalizeDocumentInput } from '@/lib/import/documents';
import { sanitizeImportedPatient } from '@/lib/import/normalize';

describe('clinic profile in the store (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  let patientId: string;

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-profile-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await mod.lanSyncStore.refresh();
    const booked = await mod.lanSyncStore.transaction(() =>
      mod.lanSyncStore.registerPatientAndBook({ fullName: 'Profile Patient', phone: '07700000002', feeIqd: 0, appointmentDate: '2026-12-07' })
    );
    patientId = booked.patient.id;
  });

  afterAll(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const store = () => mod.lanSyncStore;
  const doc = (id: string, sha: string, pid = patientId) =>
    normalizeDocumentInput({ id, patientId: pid, kind: 'pdf', fileName: `${id}.pdf`, sizeBytes: 500, sha256: sha.repeat(64), originalDate: '2020-01-02' });

  it('saves branding, names and AI switches for every station', async () => {
    const branding = normalizeBrandingUpdate({ doctorNameAr: 'د. سارة', licenseNumber: 'IQ-123' });
    await store().transaction(() => store().updateBranding(branding, { clinicNameAr: 'عيادة سارة' }));
    await store().transaction(() => store().updateAiPreferences(normalizeAiPreferences({ secretaryCanUseAi: false })));
    const s = store().getSnapshot();
    expect(s.clinicNameAr).toBe('عيادة سارة');
    expect(s.branding).toMatchObject({ doctorNameAr: 'د. سارة', licenseNumber: 'IQ-123' });
    expect(s.aiPreferences?.secretaryCanUseAi).toBe(false);
  });

  it('keeps clinic templates and documents away from roles without clinical access', async () => {
    const t = normalizeTemplateInput({ id: 'tpl-store-1', nameAr: 'قالب', category: 'report', payload: { reportNotes: 'نص' } });
    await store().transaction(() => store().upsertClinicalTemplate(t));
    await store().transaction(() => store().importDocuments({ batchId: 'docimp-aaaaaa', by: 'doctor', documents: [doc('doc-store-1', 'a')] }));
    const s = store().getSnapshot();
    expect(mod.sanitizeSnapshotForRole('doctor', s).clinicalTemplates).toHaveLength(1);
    const reception = mod.sanitizeSnapshotForRole('secretary', s);
    expect(reception.clinicalTemplates).toEqual([]);
    expect(reception.patientDocuments).toEqual([]);
    expect(reception.branding?.doctorNameAr).toBe('د. سارة');
    await store().transaction(() => store().deleteClinicalTemplate('tpl-store-1'));
    expect(store().getSnapshot().clinicalTemplates).toEqual([]);
  });

  it('skips files already indexed for the patient, refuses unknown patients, and undoes by batch', async () => {
    const r = await store().transaction(() =>
      store().importDocuments({ batchId: 'docimp-bbbbbb', by: 'doctor', documents: [doc('doc-store-2', 'a'), doc('doc-store-3', 'b')] })
    );
    expect(r).toMatchObject({ added: 1, duplicates: 1 });
    await expect(
      store().transaction(() => store().importDocuments({ batchId: 'docimp-cccccc', by: 'doctor', documents: [doc('doc-store-4', 'c', 'pat-missing')] }))
    ).rejects.toThrow(/Patient not found/);
    const u = await store().transaction(() => store().undoDocumentImport('docimp-bbbbbb'));
    expect(u.removed).toBe(1);
    expect(store().getSnapshot().patientDocuments!.map((d) => d.id)).toEqual(['doc-store-1']);
  });

  it('keeps the original registration date of imported patients and fills it on merge only when missing', async () => {
    const p = sanitizeImportedPatient({ fullName: 'Old Patient', phone: '07700000003', originalCreatedAt: '2015-04-01', allergies: [], chronicConditions: [], currentMedications: [] });
    await store().transaction(() =>
      store().importPatients({ batchId: 'imp-profile-1', fileName: 'old.xlsx', sourceFormat: 'xlsx', by: 'doctor', patients: [p], duplicateMode: 'merge', codeMode: 'new', whatsappConsent: false })
    );
    const created = store().getSnapshot().patients.find((x) => x.fullName === 'Old Patient')!;
    expect(created.originalCreatedAt).toBe('2015-04-01');
    const later = sanitizeImportedPatient({ fullName: 'Old Patient', phone: '07700000003', originalCreatedAt: '2019-01-01', allergies: [], chronicConditions: [], currentMedications: [] });
    await store().transaction(() =>
      store().importPatients({ batchId: 'imp-profile-2', fileName: 'old2.xlsx', sourceFormat: 'xlsx', by: 'doctor', patients: [later], duplicateMode: 'merge', codeMode: 'new', whatsappConsent: false })
    );
    expect(store().getSnapshot().patients.find((x) => x.id === created.id)!.originalCreatedAt).toBe('2015-04-01');
  });
});
