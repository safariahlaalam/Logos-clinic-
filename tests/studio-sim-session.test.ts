import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';
import { parsePcsCatalogue } from '@/lib/studio/pcsCatalogue';
import { composeProcedure } from '@/lib/studio/sim/compose';
import { act, bleedFlow, currentStep, setArrested, startSession, tearBleed, tick, type SimHit } from '@/lib/studio/sim/session';

const root = join(__dirname, '..');
const entries = parseStructureIndex(JSON.parse(readFileSync(join(root, 'public/models/anatomy/zanatomy-index.json'), 'utf8')));
const cat = parsePcsCatalogue(JSON.parse(readFileSync(join(root, 'public/terminology/procedures-icd10pcs.json'), 'utf8')))!;
const plan = (code: string) => {
  const i = cat.codes.indexOf(code);
  return composeProcedure({ code, title: cat.titles[i], bodyPart: cat.parts[i] >= 0 ? cat.bodyParts[cat.parts[i]] : null }, entries)!;
};
const wall: SimHit = { structureId: 'skin', name: 'Skin', kind: 'wall', role: 'other' };
const target: SimHit = { structureId: 'gb', name: 'Gallbladder', kind: 'organ', role: 'target' };
const cysticA: SimHit = { structureId: 'ca', name: 'Cystic artery', kind: 'artery', role: 'supply', calibre: 0.2 };
const cysticD: SimHit = { structureId: 'cd', name: 'Cystic vein', kind: 'vein', role: 'supply', calibre: 0.2 };
const hepatic: SimHit = { structureId: 'ha', name: 'Proper hepatic artery', kind: 'artery', role: 'protect', calibre: 0.5 };
const nerve: SimHit = { structureId: 'vn', name: 'Vagus nerve (X)', kind: 'nerve', role: 'protect' };
const port: SimHit = { ...wall, onIncision: true };

describe('simulation rules', () => {
  it('runs a laparoscopic cholecystectomy from ports to closure', () => {
    const s = startSession(plan('0FT44ZZ'));
    expect(currentStep(s)?.goal).toBe('puncture');
    act(s, { type: 'tap', tool: 'veress_needle', hit: wall });
    for (let i = 0; i < 3; i++) act(s, { type: 'tap', tool: 'trocar', hit: wall });
    expect(currentStep(s)?.goal).toBe('dissect');
    for (let i = 0; i < 3; i++) act(s, { type: 'tap', tool: 'maryland_dissector', hit: target });
    act(s, { type: 'tap', tool: 'clip_applier', hit: cysticA });
    act(s, { type: 'tap', tool: 'clip_applier', hit: cysticD });
    expect(currentStep(s)?.goal).toBe('divide');
    const fx = act(s, { type: 'stroke', tool: 'lap_scissors', hits: [cysticA, target], onWall: false, length: 2 });
    // The clipped artery does not bleed; the gallbladder bed oozes (its vessels were controlled).
    expect(fx.newBleeds.map((b) => b.name)).toEqual(['Gallbladder']);
    expect(s.events.some((e) => e.kind === 'warning' && /before its vessels/.test(e.text.en))).toBe(false);
    act(s, { type: 'tap', tool: 'electrosurgery', hit: target });
    act(s, { type: 'tap', tool: 'retrieval_bag', hit: target });
    expect(s.removed).toBe(true);
    act(s, { type: 'tap', tool: 'needle_holder', hit: port });
    expect(s.done).toBe(true);
    expect(s.errors).toBe(0);
  });

  it('cutting an artery that is not in the step bleeds with the beat until clipped', () => {
    const s = startSession(plan('0FT44ZZ'));
    const fx = act(s, { type: 'stroke', tool: 'lap_scissors', hits: [hepatic], onWall: false, length: 1 });
    expect(fx.newBleeds).toHaveLength(1);
    expect(s.errors).toBe(1);
    const b = fx.newBleeds[0];
    expect(bleedFlow(b, 1, false)).toBeGreaterThan(bleedFlow(b, 0, false));
    // Diathermy will not hold an artery; a clip does.
    act(s, { type: 'tap', tool: 'electrosurgery', hit: hepatic });
    expect(b.stopped).toBe(false);
    act(s, { type: 'tap', tool: 'clip_applier', hit: hepatic, bleed: b.id });
    expect(b.stopped).toBe(true);
  });

  it('counts simulated blood loss over time and stops counting once controlled', () => {
    const s = startSession(plan('0FT44ZZ'));
    const fx = act(s, { type: 'stroke', tool: 'scalpel', hits: [cysticD], onWall: false, length: 1 });
    tick(s, 2, 0);
    const lost = s.lost;
    expect(lost).toBeGreaterThan(0);
    act(s, { type: 'tap', tool: 'electrosurgery', hit: cysticD });
    expect(fx.newBleeds[0].stopped).toBe(true);
    tick(s, 2, 0);
    expect(s.lost).toBe(lost);
  });

  it('diathermy seals a small vein instead of making it bleed', () => {
    const s = startSession(plan('0FT44ZZ'));
    const fx = act(s, { type: 'stroke', tool: 'hook_diathermy', hits: [cysticD], onWall: false, length: 1 });
    expect(fx.newBleeds).toHaveLength(0);
  });

  it('flags a cut nerve', () => {
    const s = startSession(plan('0FT44ZZ'));
    act(s, { type: 'stroke', tool: 'scalpel', hits: [nerve], onWall: false, length: 1 });
    expect(s.events.at(-1)?.kind).toBe('error');
    expect(s.events.at(-1)?.text.en).toMatch(/Nerve cut/);
  });

  it('coronary bypass: an arrested heart leaves only ooze from a cut artery', () => {
    const s = startSession(plan('02100Z9'));
    expect(currentStep(s)?.goal).toBe('incise');
    act(s, { type: 'stroke', tool: 'scalpel', hits: [wall], onWall: true, length: 10 });
    act(s, { type: 'stroke', tool: 'sternal_saw', hits: [{ structureId: 'st', name: 'Body of sternum', kind: 'bone', role: 'other' }], onWall: true, length: 10 });
    act(s, { type: 'tap', tool: 'sternal_retractor', hit: port });
    expect(currentStep(s)?.goal).toBe('dissect');
    const lad: SimHit = { structureId: 'lad', name: 'Anterior interventricular artery', kind: 'artery', role: 'target', calibre: 0.3 };
    const fx = act(s, { type: 'stroke', tool: 'scalpel', hits: [lad], onWall: false, length: 1 });
    const b = fx.newBleeds[0];
    const beating = bleedFlow(b, 1, false);
    setArrested(s, true);
    expect(bleedFlow(b, 1, s.arrested)).toBeLessThan(beating / 5);
  });

  it('endovascular stent: puncture, wire, balloon, stent, closure', () => {
    const s = startSession(plan('027034Z'));
    const lad: SimHit = { structureId: 'lad', name: 'Left coronary artery', kind: 'artery', role: 'target' };
    act(s, { type: 'tap', tool: 'access_needle', hit: { structureId: 'fa', name: 'Femoral artery', kind: 'artery', role: 'other' } });
    act(s, { type: 'tap', tool: 'guidewire', hit: lad });
    act(s, { type: 'tap', tool: 'balloon_catheter', hit: lad });
    act(s, { type: 'tap', tool: 'stent', hit: lad });
    act(s, { type: 'tap', tool: 'closure_device', hit: null });
    expect(s.done).toBe(true);
  });

  it('access outside the model on show is done off view, but only with the access tool', () => {
    const heart: SimHit = { structureId: 'h', name: 'Heart', kind: 'organ', role: 'other' };
    const inView = startSession(plan('027034Z'));
    act(inView, { type: 'tap', tool: 'access_needle', hit: heart });
    expect(currentStep(inView)?.goal).toBe('puncture');
    const offView = startSession(plan('027034Z'), { accessInView: false });
    act(offView, { type: 'tap', tool: 'guidewire', hit: heart });
    expect(currentStep(offView)?.goal).toBe('puncture');
    act(offView, { type: 'tap', tool: 'access_needle', hit: heart });
    expect(currentStep(offView)?.goal).toBe('navigate');
    expect(offView.events.some((e) => /outside this view/.test(e.text.en))).toBe(true);
  });

  it('lets tissue torn by traction ooze until diathermy stops it', () => {
    const s = startSession(plan('0FT44ZZ'));
    const b = tearBleed(s, 'Rectus_abdominisr', 'Rectus abdominis')!;
    expect(b).toMatchObject({ kind: 'organ', stopped: false });
    expect(tearBleed(s, 'Rectus_abdominisr', 'Rectus abdominis')).toBeNull(); // one ooze per torn structure while it is open
    tick(s, 2, 0);
    expect(s.lost).toBeCloseTo(2 * bleedFlow(b, 0, false));
    act(s, { type: 'tap', tool: 'electrosurgery', hit: null, bleed: b.id });
    expect(s.bleeds.find((x) => x.id === b.id)!.stopped).toBe(true);
    expect(tearBleed(s, 'Rectus_abdominisr', 'Rectus abdominis')).not.toBeNull(); // a fresh tear there oozes again
  });

  it('lets a torn heart bleed with the beat, as a cut into it does, until a suture closes it', () => {
    const s = startSession(plan('02100Z9'));
    const b = tearBleed(s, 'Left_ventricle', 'Heart', { calibre: 8 })!;
    expect(b.kind).toBe('artery');
    expect(b.rate).toBeGreaterThan(tearBleed(s, 'Liverx', 'Liver')!.rate);
    expect(bleedFlow(b, 1, false)).toBeGreaterThan(bleedFlow(b, 0, false));
    act(s, { type: 'tap', tool: 'electrosurgery', hit: null, bleed: b.id });
    expect(s.bleeds.find((x) => x.id === b.id)!.stopped).toBe(false); // diathermy will not hold it
    act(s, { type: 'tap', tool: 'needle_holder', hit: null, bleed: b.id });
    expect(s.bleeds.find((x) => x.id === b.id)!.stopped).toBe(true);
  });
});
