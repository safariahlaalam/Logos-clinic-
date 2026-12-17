import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANATOMY_ASSET_BUNDLES } from '@/lib/anatomy/anatomyCatalog';
import { parseStructureIndex, type StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { PROCEDURES, PROCEDURES_BY_ID } from '@/lib/studio/procedures';
import { bundlesNeeded, resolveProcedure } from '@/lib/studio/resolve';
import { stageFrame, stageSeconds } from '@/lib/studio/stagePlayer';

const indexes: Record<string, StructureIndexEntry[]> = {};
for (const id of new Set(PROCEDURES.flatMap(bundlesNeeded))) {
  const bundle = ANATOMY_ASSET_BUNDLES.find((b) => b.id === id)!;
  indexes[id] = parseStructureIndex(JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public', bundle.structureIndexPath!), 'utf8')));
}

const chole = PROCEDURES_BY_ID.get('laparoscopic-cholecystectomy')!;
const resolved = resolveProcedure(chole, indexes);
const frame = (id: string) => stageFrame(chole.stages.find((s) => s.id === id)!, resolved);

describe('procedure stage player', () => {
  it('frames the stage anatomy that exists, target first', () => {
    const exposure = frame('exposure');
    expect(exposure.focus?.ref.name).toBe('Gallbladder');
    expect(exposure.highlight.map((r) => r.name)).toEqual(['Gallbladder', 'Liver']);
    expect(exposure.missing).toEqual(['Common hepatic duct']);
  });

  it('names the cystic structures as missing instead of faking them', () => {
    const cvs = frame('cvs');
    expect(cvs.missing).toEqual(['Cystic duct', 'Cystic artery', 'Common hepatic duct']);
    expect(cvs.highlight.map((r) => r.name)).toEqual(['Bile duct', 'Proper hepatic artery']);
    expect(cvs.focus?.ref.role).toBe('at_risk');
    expect(cvs.focus?.ids.length).toBeGreaterThan(0);
  });

  it('has nothing to frame when no stage structure is in the models', () => {
    const clip = frame('clip');
    expect(clip.focus).toBeNull();
    expect(clip.highlight).toEqual([]);
    expect(clip.missing).toEqual(['Cystic duct', 'Cystic artery']);
  });

  it('frames access at the umbilicus and every highlighted ref resolves', () => {
    expect(frame('access').focus?.ref.name).toBe('Umbilicus');
    for (const p of PROCEDURES) {
      const r = resolveProcedure(p, indexes);
      for (const s of p.stages) {
        const f = stageFrame(s, r);
        expect(f.highlight.length + f.missing.length).toBe(s.anatomy.length);
        if (f.focus) expect(f.highlight).toContain(f.focus.ref);
      }
    }
  });

  it('gives each stage 6 to 20 seconds of reading time', () => {
    expect(stageSeconds('')).toBe(6);
    expect(stageSeconds('word '.repeat(30))).toBe(13);
    expect(stageSeconds('word '.repeat(200))).toBe(20);
  });
});
