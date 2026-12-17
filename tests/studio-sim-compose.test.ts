import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';
import { parsePcsCatalogue, type PcsEntry } from '@/lib/studio/pcsCatalogue';
import { INSTRUMENTS_BY_ID } from '@/lib/studio/instruments';
import { composable, composeProcedure, targetTerms } from '@/lib/studio/sim/compose';

const root = join(__dirname, '..');
const entries = parseStructureIndex(JSON.parse(readFileSync(join(root, 'public/models/anatomy/zanatomy-index.json'), 'utf8')));
const catalogue = parsePcsCatalogue(JSON.parse(readFileSync(join(root, 'public/terminology/procedures-icd10pcs.json'), 'utf8')))!;
const entryOf = (i: number): PcsEntry => ({ code: catalogue.codes[i], title: catalogue.titles[i], bodyPart: catalogue.parts[i] >= 0 ? catalogue.bodyParts[catalogue.parts[i]] : null });
const byCode = (code: string) => entryOf(catalogue.codes.indexOf(code));
const compose = (code: string) => composeProcedure(byCode(code), entries)!;

describe('composing a procedure from its code', () => {
  it('coronary bypass: sternotomy, the coronary arteries, conduit and anastomosis', () => {
    const p = compose('02100Z9');
    expect(p.operation.id).toBe('bypass');
    expect(p.route).toBe('sternotomy');
    expect(p.target.match).toBe('approximate');
    expect(p.target.structures.map((e) => e.nameEn)).toEqual(expect.arrayContaining(['Left coronary artery']));
    expect(p.steps.map((s) => s.goal)).toEqual(['incise', 'divide', 'retract', 'dissect', 'device', 'suture', 'close']);
    expect(p.tray).toEqual(expect.arrayContaining(['sternal_saw', 'sternal_retractor', 'needle_holder', 'sternal_wires']));
  });

  it('coronary stent: endovascular, balloon then the named stent', () => {
    const p = compose('027034Z');
    expect(p.route).toBe('endovascular');
    expect(p.device).toBe('Drug-eluting Intraluminal Device');
    expect(p.steps.map((s) => s.goal)).toEqual(['puncture', 'navigate', 'device', 'device', 'close']);
    expect(p.tray).toEqual(expect.arrayContaining(['guidewire', 'balloon_catheter', 'stent']));
  });

  it('laparoscopic cholecystectomy: ports, vessel control, division, retrieval', () => {
    const p = compose('0FT44ZZ');
    expect(p.route).toBe('laparoscopic');
    expect(p.target).toMatchObject({ match: 'exact' });
    expect(p.target.structures[0].nameEn).toBe('Gallbladder');
    expect(p.steps.map((s) => s.goal)).toEqual(['puncture', 'port', 'dissect', 'clip', 'divide', 'remove', 'close']);
    expect(p.tray).toEqual(expect.arrayContaining(['trocar', 'clip_applier', 'lap_scissors', 'retrieval_bag']));
    const expose = p.steps.find((s) => s.goal === 'dissect')!;
    expect(expose.title.en).toBe('Expose and free the gallbladder');
    expect(expose.title.ar).toBe('كشف Gallbladder وتحريره');
  });

  it('open median nerve release divides what constrains the nerve, not the nerve', () => {
    const p = compose('01N50ZZ');
    expect(p.route).toBe('open_incision');
    const release = p.steps.find((s) => s.id === 'release')!;
    expect(release).toMatchObject({ goal: 'divide', on: 'supply' });
    expect(release.title.en).toContain('keeping the median nerve intact');
  });

  it('keeps the side the code names', () => {
    const p = compose('0T140ZB');
    expect(p.target.side).toBe('left');
    expect(p.target.structures.every((e) => !e.side || e.side === 'left')).toBe(true);
  });

  it('takes the side from the name where the atlas gives none (the lung lobes)', () => {
    expect(compose('0BTC0ZZ').target.structures.map((e) => e.nameEn)).toEqual(['Superior lobe of right lung']);
    expect(compose('0BTG0ZZ').target.structures.map((e) => e.nameEn)).toEqual(['Superior lobe of left lung']);
  });

  it('says plainly when the atlas has no matching structure', () => {
    const p = composeProcedure({ code: '0FT44ZZ', title: 'Resection of Imaginary Organ, Percutaneous Endoscopic Approach', bodyPart: { label: 'Imaginary Organ', side: '', atlas: [] } }, entries)!;
    expect(p.target).toMatchObject({ match: 'none', structures: [] });
    expect(p.region).toBe('abdomen');
  });

  it('turns body-part labels into atlas wording', () => {
    expect(targetTerms('Kidney Pelvis, Left')).toContain('renal pelvis');
    expect(targetTerms('Thoracic Aorta, Descending')).toContain('Descending Thoracic Aorta');
    expect(targetTerms('Coronary Artery, One Artery')).toEqual(['Coronary Artery', 'coronary artery']);
  });
});

describe('every surgical code in the catalogue', () => {
  it('composes, with an action step and only registered instruments', () => {
    let total = 0;
    const match = { exact: 0, approximate: 0, none: 0 };
    const missingTools = new Set<string>();
    const t0 = performance.now();
    for (let i = 0; i < catalogue.codes.length; i++) {
      if (!composable(catalogue.codes[i])) continue;
      const p = composeProcedure(entryOf(i), entries)!;
      total++;
      match[p.target.match]++;
      expect(p.steps.length).toBeGreaterThan(0);
      for (const tool of p.tray) if (!INSTRUMENTS_BY_ID.has(tool)) missingTools.add(tool);
    }
    const ms = performance.now() - t0;
    console.log(`composed ${total} codes in ${Math.round(ms)} ms; target exact ${match.exact}, approximate ${match.approximate}, none ${match.none}`);
    expect(total).toBeGreaterThan(60000);
    expect([...missingTools]).toEqual([]);
  }, 120_000);
});

describe('atlas equivalents', () => {
  it('every listed body part finds at least one real atlas structure', async () => {
    const { ATLAS_EQUIVALENTS, equivalentNames } = await import('@/lib/studio/sim/atlasEquivalents');
    const names = new Set(entries.map((e) => e.nameEn));
    const empty = Object.keys(ATLAS_EQUIVALENTS).filter((k) => equivalentNames(k, names).length === 0);
    expect(empty).toEqual([]);
  });
});
