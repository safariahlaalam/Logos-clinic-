import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BREATHS_PER_MIN, ROUTE_PASS_SEC, breathAt, contractionAt, createFieldMotion } from '@/lib/studio/sim/fieldMotion';
import { environmentForSystem, runs } from '@/lib/studio/environments';
import type { StructureIndexEntry } from '@/lib/anatomy/structureIndex';

// Test boxes standing in for loaded atlas meshes; only their names matter to the motion.
function scene(names: Record<string, [number, number, number]>) {
  const meshes = new Map<string, THREE.Mesh[]>();
  const entries = new Map<string, StructureIndexEntry>();
  for (const [name, at] of Object.entries(names)) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(10, 20, 10), new THREE.MeshStandardMaterial());
    mesh.position.set(...at);
    meshes.set(name, [mesh]);
    entries.set(name, { id: name, nameEn: name } as StructureIndexEntry);
  }
  return { meshes, entryOf: (id: string) => entries.get(id), mesh: (n: string) => meshes.get(n)![0] };
}
const OFF = { respiration: false, peristalsis: false, csf: false, urine: false, bile: false };

describe('breathing, gut contractions and CSF in the operative field', () => {
  it('runs only in the environments that list them', () => {
    expect(runs(environmentForSystem('B'), 'respiration')).toBe(true); // respiratory system → thoracic
    expect(runs(environmentForSystem('D'), 'peristalsis')).toBe(true); // gastrointestinal → abdominal
    expect(runs(environmentForSystem('0'), 'csf-flow')).toBe(true); // central nervous → neurosurgery
    expect(runs(environmentForSystem('2'), 'respiration')).toBe(false); // heart surgery: not ventilating here
    expect(runs(environmentForSystem('T'), 'urine-flow')).toBe(true); // urinary → urology
    expect(runs(environmentForSystem('F'), 'biliary-flow')).toBe(true); // hepatobiliary → abdominal
    expect(runs(environmentForSystem('7'), 'lymph-flow')).toBe(false); // no lymph vessels in the atlas
  });

  it('times a breath with inspiration as the first third', () => {
    const period = 60 / BREATHS_PER_MIN;
    expect(breathAt(0)).toBeCloseTo(0);
    expect(breathAt(period / 3)).toBeCloseTo(1);
    expect(breathAt(period * 0.999)).toBeLessThan(0.01);
    expect(contractionAt(0.125 * 20, 3)).toBeCloseTo(1); // stomach: 3 a minute, peak an eighth into the wave
    expect(contractionAt(10, 3)).toBe(0);
  });

  it('swells the lungs from the apex and lowers the diaphragm, then puts them back exactly', () => {
    const s = scene({ 'Superior lobe of right lung': [-6, 136, 0], 'Inferior lobe of right lung': [-6, 126, 0], Diaphragm: [0, 115, 0], Stomach: [4, 116, 4] });
    const m = createFieldMotion(s.meshes, s.entryOf, { ...OFF, respiration: true });
    expect(m.running).toEqual({ ...OFF, respiration: true });
    const lower = s.mesh('Inferior lobe of right lung');
    const before = lower.position.clone();
    expect(m.tick((60 / BREATHS_PER_MIN) / 3)).toBe(true); // the top of inspiration
    expect(lower.scale.x).toBeGreaterThan(1.03);
    expect(lower.position.y).toBeLessThan(before.y); // the lower lobe moves down, away from the apex
    expect(s.mesh('Diaphragm').position.y).toBeLessThan(115);
    expect(s.mesh('Stomach').position.y).toBe(116); // breathing moves only what it lists
    m.restore();
    expect(lower.position.toArray()).toEqual(before.toArray());
    expect(lower.scale.toArray()).toEqual([1, 1, 1]);
    expect(s.mesh('Diaphragm').position.y).toBe(115);
  });

  it('keeps a held lobe at rest, even mid-breath, while the rest go on breathing', () => {
    const s = scene({ 'Superior lobe of right lung': [-6, 136, 0], 'Inferior lobe of right lung': [-6, 126, 0] });
    const m = createFieldMotion(s.meshes, s.entryOf, { ...OFF, respiration: true });
    const lower = s.mesh('Inferior lobe of right lung');
    const before = lower.position.clone();
    m.tick((60 / BREATHS_PER_MIN) / 3);
    m.hold(new Set(['Inferior lobe of right lung']));
    expect(lower.position.toArray()).toEqual(before.toArray());
    expect(lower.scale.toArray()).toEqual([1, 1, 1]);
    m.tick(0.5);
    expect(lower.scale.toArray()).toEqual([1, 1, 1]);
    expect(s.mesh('Superior lobe of right lung').scale.x).toBeGreaterThan(1);
    m.hold(new Set());
    m.tick(0.5);
    expect(lower.scale.x).toBeGreaterThan(1);
  });

  it('squeezes the stomach once per slow wave and lights the ventricles in order of flow', () => {
    const s = scene({ Stomach: [4, 116, 4], 'Lateral ventricle': [2, 162, 0], 'Fourth ventricle': [0, 158, -2] });
    const m = createFieldMotion(s.meshes, s.entryOf, { respiration: true, peristalsis: true, csf: true, urine: true, bile: true });
    expect(m.running).toEqual({ ...OFF, peristalsis: true, csf: true });
    m.tick(2.5);
    expect(s.mesh('Stomach').scale.x).toBeLessThan(0.98);
    const glow = (n: string) => (s.mesh(n).material as THREE.MeshStandardMaterial).emissiveIntensity;
    expect(glow('Stomach')).toBeGreaterThan(1.3);
    m.restore();
    const fresh = createFieldMotion(s.meshes, s.entryOf, { ...OFF, csf: true });
    fresh.tick(6 * 0.2); // a fifth into the CSF pass: at the lateral ventricles, before the fourth
    expect(glow('Lateral ventricle')).toBeGreaterThan(glow('Fourth ventricle'));
    fresh.restore();
    for (const n of ['Stomach', 'Lateral ventricle', 'Fourth ventricle']) expect(glow(n)).toBe(1);
    expect(s.mesh('Stomach').scale.x).toBe(1);
  });

  it('passes urine from kidney to urethra and bile from liver down the ducts, in order', () => {
    const s = scene({ Kidney: [8, 110, -3], Ureter: [6, 100, -2], Urethra: [0, 82, 2], Liver: [-6, 118, 4], 'Bile duct': [-2, 112, 3], 'Pancreatic duct': [1, 110, 2] });
    const glow = (n: string) => (s.mesh(n).material as THREE.MeshStandardMaterial).emissiveIntensity;
    const m = createFieldMotion(s.meshes, s.entryOf, { ...OFF, urine: true, bile: true });
    expect(m.running).toEqual({ ...OFF, urine: true, bile: true });
    m.tick(ROUTE_PASS_SEC * 0.02); // the start of the pass: kidney and liver, not yet the urethra or ducts
    expect(glow('Kidney')).toBeGreaterThan(glow('Urethra'));
    expect(glow('Liver')).toBeGreaterThan(glow('Bile duct'));
    m.tick(ROUTE_PASS_SEC * 0.65); // two thirds on: the ducts light together
    expect(glow('Bile duct')).toBeGreaterThan(glow('Liver'));
    expect(glow('Bile duct')).toBeCloseTo(glow('Pancreatic duct'));
    m.restore();
    for (const n of ['Kidney', 'Ureter', 'Urethra', 'Liver', 'Bile duct', 'Pancreatic duct']) expect(glow(n)).toBe(1);
  });

  it('does nothing where the atlas has none of these structures', () => {
    const s = scene({ Femur: [10, 80, 0] });
    const m = createFieldMotion(s.meshes, s.entryOf, { respiration: true, peristalsis: true, csf: true, urine: true, bile: true });
    expect(m.tick(1)).toBe(false);
  });
});
