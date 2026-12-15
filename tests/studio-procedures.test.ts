import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANATOMY_ASSET_BUNDLES } from '@/lib/anatomy/anatomyCatalog';
import { ANATOMY_REGIONS } from '@/lib/anatomy/regions';
import { parseStructureIndex, type StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { INSTRUMENTS, INSTRUMENTS_BY_ID } from '@/lib/studio/instruments';
import { PROCEDURES, PROCEDURES_BY_ID } from '@/lib/studio/procedures';
import { bundlesNeeded, resolveProcedure } from '@/lib/studio/resolve';
import type { Bilingual } from '@/lib/studio/types';

const indexFile = (bundleId: string) => {
  const bundle = ANATOMY_ASSET_BUNDLES.find((b) => b.id === bundleId)!;
  return path.join(process.cwd(), 'public', bundle.structureIndexPath!);
};
const indexes: Record<string, StructureIndexEntry[]> = {};
for (const id of new Set(PROCEDURES.flatMap(bundlesNeeded))) {
  indexes[id] = parseStructureIndex(JSON.parse(fs.readFileSync(indexFile(id), 'utf8')));
}
const filled = (t: Bilingual) => t.en.trim().length > 0 && t.ar.trim().length > 0;

describe('surgical studio procedure catalogue', () => {
  it('has the eight starter procedures, all marked as draft', () => {
    expect(PROCEDURES.map((p) => p.id)).toEqual([
      'laparoscopic-cholecystectomy', 'appendectomy', 'inguinal-hernia-repair', 'total-knee-replacement',
      'total-hip-replacement', 'dental-implant-placement', 'tooth-extraction', 'cataract-surgery',
    ]);
    expect(PROCEDURES_BY_ID.size).toBe(PROCEDURES.length);
    for (const p of PROCEDURES) expect(p.review.status).toBe('draft');
  });

  it('fills every text in both languages', () => {
    for (const p of PROCEDURES) {
      const texts = [p.name, p.overview, p.patientSummary, p.recovery, ...p.indications, ...p.contraindications, ...p.complications];
      for (const s of p.stages) texts.push(s.title, s.objective, s.explanation, s.patient);
      for (const t of texts) expect(filled(t), `${p.id}: ${t.en}`).toBe(true);
      expect(p.indications.length && p.complications.length && p.stages.length).toBeTruthy();
    }
  });

  it('links only to things that exist', () => {
    const regionIds = new Set(ANATOMY_REGIONS.map((r) => r.id));
    for (const p of PROCEDURES) {
      expect(regionIds.has(p.region), p.id).toBe(true);
      for (const id of p.related) expect(PROCEDURES_BY_ID.has(id), `${p.id} -> ${id}`).toBe(true);
      for (const id of p.instruments) expect(INSTRUMENTS_BY_ID.has(id), `${p.id}: ${id}`).toBe(true);
      const names = new Set(p.anatomy.map((a) => a.name));
      expect(new Set(p.stages.map((s) => s.id)).size).toBe(p.stages.length);
      for (const s of p.stages) {
        for (const n of s.anatomy) expect(names.has(n), `${p.id}/${s.id}: ${n}`).toBe(true);
        for (const i of s.instruments) expect(p.instruments, `${p.id}/${s.id}: ${i}`).toContain(i);
        expect(s.animation).toBeNull();
      }
      for (const a of p.anatomy) expect(ANATOMY_ASSET_BUNDLES.some((b) => b.id === a.bundleId), a.bundleId).toBe(true);
    }
  });

  it('cites references in a checkable form', () => {
    for (const p of PROCEDURES) {
      expect(p.references.length, p.id).toBeGreaterThan(0);
      for (const r of p.references) {
        expect(r.url).toMatch(/^https:\/\//);
        if (r.pmid) {
          expect(r.pmid).toMatch(/^\d{7,8}$/);
          expect(r.url).toBe(`https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`);
        }
        if (r.doi) expect(r.doi).toMatch(/^10\.\d{4,}\//);
      }
    }
  });

  it('has no 3D instrument model yet, and says so rather than pretending', () => {
    expect(new Set(INSTRUMENTS.map((i) => i.id)).size).toBe(INSTRUMENTS.length);
    for (const i of INSTRUMENTS) {
      expect(i.model).toBeNull();
      expect(filled(i.name) && filled(i.purpose)).toBe(true);
    }
  });

  it('resolves anatomy against the real models and reports the missing parts', () => {
    const missing: Record<string, string[]> = {};
    for (const p of PROCEDURES) {
      const r = resolveProcedure(p, indexes);
      missing[p.id] = r.anatomy.filter((a) => !a.ids.length).map((a) => a.ref.name);
      // Targets that the models do contain must resolve, or the content is wrong.
      expect(r.counts.anatomyFound, p.id).toBeGreaterThan(r.counts.anatomyTotal / 2);
      expect(r.counts.instrumentModels).toBe(0);
      expect(r.counts.animations).toBe(0);
    }
    // Known gaps in the open models. When a model adds one of these, update this list.
    expect(missing).toEqual({
      'laparoscopic-cholecystectomy': ['Cystic duct', 'Cystic artery', 'Common hepatic duct'],
      appendectomy: [],
      'inguinal-hernia-repair': ['Deep inguinal ring', 'Superficial inguinal ring', 'Pubic tubercle', 'Spermatic cord'],
      'total-knee-replacement': ['Patellar ligament'],
      'total-hip-replacement': [],
      'dental-implant-placement': ['Maxillary sinus'],
      'tooth-extraction': ['Periodontal ligament', 'Maxillary sinus'],
      'cataract-surgery': ['Lens capsule', 'Anterior chamber'],
    });
  });

  it('matches structures by exact name only', () => {
    const p = PROCEDURES_BY_ID.get('laparoscopic-cholecystectomy')!;
    const r = resolveProcedure({ ...p, anatomy: [{ bundleId: p.anatomy[0].bundleId, name: 'gallbladder', role: 'target' }, { bundleId: p.anatomy[0].bundleId, name: 'Gall', role: 'target' }] }, indexes);
    expect(r.anatomy[0].ids.length).toBeGreaterThan(0);
    expect(r.anatomy[1].ids).toEqual([]);
  });
});
