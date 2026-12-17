import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';
import { INSTRUMENTS_BY_ID } from '@/lib/studio/instruments';
import { parsePcsCatalogue } from '@/lib/studio/pcsCatalogue';
import { PROCEDURES_BY_ID } from '@/lib/studio/procedures';
import { composable, composeProcedure } from '@/lib/studio/sim/compose';
import { CURATED_LINK_IDS, curatedRecordFor } from '@/lib/studio/sim/curatedLinks';
import { act, demoMove, restore, snapshot, startSession, type DemoWhere, type SimHit, type SimState } from '@/lib/studio/sim/session';

const root = join(__dirname, '..');
const entries = parseStructureIndex(JSON.parse(readFileSync(join(root, 'public/models/anatomy/zanatomy-index.json'), 'utf8')));
const cat = parsePcsCatalogue(JSON.parse(readFileSync(join(root, 'public/terminology/procedures-icd10pcs.json'), 'utf8')))!;
const planAt = (i: number) => composeProcedure({ code: cat.codes[i], title: cat.titles[i], bodyPart: cat.parts[i] >= 0 ? cat.bodyParts[cat.parts[i]] : null }, entries);

/** What the viewer finds in the model for each place a demonstrated move acts on. */
const HITS: Record<Exclude<DemoWhere, 'bleed'>, SimHit> = {
  wall: { structureId: 'w', name: 'Wall', kind: 'wall', role: 'other' },
  incision: { structureId: 'w', name: 'Wall', kind: 'wall', role: 'other', onIncision: true },
  target: { structureId: 't', name: 'Target', kind: 'organ', role: 'target' },
  supply: { structureId: 's', name: 'Supplying artery', kind: 'artery', role: 'supply', calibre: 0.2 },
  tissue: { structureId: 'x', name: 'Fascia', kind: 'other', role: 'other' },
  access: { structureId: 'f', name: 'Femoral artery', kind: 'artery', role: 'other' },
};

function demonstrate(s: SimState, limit = 80) {
  let moves = 0;
  for (let m = demoMove(s); m && moves < limit; m = demoMove(s), moves++) {
    if (m.type === 'stroke') act(s, { type: 'stroke', tool: m.tool, hits: m.where === 'wall' ? [] : [HITS[m.where as Exclude<DemoWhere, 'bleed'>]], onWall: m.where === 'wall', length: 8 });
    else act(s, { type: 'tap', tool: m.tool, hit: m.where === 'bleed' ? null : HITS[m.where], bleed: m.bleed });
  }
  return moves;
}

describe('demonstration', () => {
  it('performs every step of a sample of the whole catalogue without errors', () => {
    let tried = 0;
    for (let i = 0; i < cat.codes.length; i += 97) {
      if (!composable(cat.codes[i])) continue;
      const plan = planAt(i);
      if (!plan) continue;
      tried++;
      const s = startSession(plan);
      demonstrate(s);
      expect({ code: plan.code, done: s.done, errors: s.errors }).toEqual({ code: plan.code, done: true, errors: 0 });
      expect(s.bleeds.every((b) => b.stopped)).toBe(true);
    }
    expect(tried).toBeGreaterThan(500);
  });

  it('uses only registered instruments', () => {
    for (let i = 0; i < cat.codes.length; i += 211) {
      if (!composable(cat.codes[i])) continue;
      const s = startSession(planAt(i)!);
      for (let m = demoMove(s), n = 0; m && n < 80; m = demoMove(s), n++) {
        expect(INSTRUMENTS_BY_ID.has(m.tool), m.tool).toBe(true);
        act(s, m.type === 'stroke' ? { type: 'stroke', tool: m.tool, hits: m.where === 'wall' ? [] : [HITS[m.where as Exclude<DemoWhere, 'bleed'>]], onWall: m.where === 'wall', length: 8 } : { type: 'tap', tool: m.tool, hit: m.where === 'bleed' ? null : HITS[m.where], bleed: m.bleed });
      }
    }
  });

  it('controls a bleed before going on', () => {
    const i = cat.codes.indexOf('0FT40ZZ');
    const s = startSession(planAt(i)!);
    act(s, { type: 'stroke', tool: 'scalpel', hits: [{ structureId: 'a', name: 'Cystic artery', kind: 'artery', role: 'protect', calibre: 0.2 }], onWall: true, length: 8 });
    expect(demoMove(s)).toMatchObject({ tool: 'clip_applier', where: 'bleed' });
  });
});

describe('undo', () => {
  it('puts the session back exactly as it was', () => {
    const s = startSession(planAt(cat.codes.indexOf('0FT40ZZ'))!);
    const before = snapshot(s);
    act(s, { type: 'stroke', tool: 'scalpel', hits: [HITS.supply], onWall: true, length: 8 });
    expect(s.step).toBe(1);
    expect(s.bleeds).toHaveLength(1);
    restore(s, before);
    expect(s.step).toBe(0);
    expect(s.bleeds).toHaveLength(0);
    expect(s.errors).toBe(0);
    expect(s.clipped).toBeInstanceOf(Set);
  });
});

describe('stage teaching text and links to LOGOS records', () => {
  it('gives every step an objective, an explanation and a patient explanation', () => {
    const plan = planAt(cat.codes.indexOf('0FT44ZZ'))!;
    for (const st of plan.steps) for (const b of [st.objective, st.explain, st.patient]) expect(b.en.length * b.ar.length).toBeGreaterThan(0);
    expect(plan.steps.find((x) => x.goal === 'clip')!.objective.en).toBe('Control the vessels of the gallbladder');
  });

  it('links the catalogue to the reviewed records it describes, and only to them', () => {
    expect(curatedRecordFor('Resection of Gallbladder, Percutaneous Endoscopic Approach')).toBe('laparoscopic-cholecystectomy');
    expect(curatedRecordFor('Resection of Gallbladder, Open Approach')).toBeNull();
    expect(curatedRecordFor('Replacement of Right Lens with Synthetic Substitute, Intraocular Telescope, Percutaneous Approach')).toBeNull();
    for (const id of CURATED_LINK_IDS) {
      expect(PROCEDURES_BY_ID.has(id), id).toBe(true);
      expect(cat.titles.some((t) => curatedRecordFor(t) === id), id).toBe(true);
    }
  });
});
