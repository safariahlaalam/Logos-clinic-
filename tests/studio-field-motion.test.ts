import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BREATHS_PER_MIN, breathAt, contractionAt, createFieldMotion } from '@/lib/studio/sim/fieldMotion';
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
const OFF = { respiration: false, peristalsis: false, csf: false };

describe('breathing, gut contractions and CSF in the operative field', () => {
  it('runs only in the environments that list them', () => {
    expect(runs(environmentForSystem('B'), 'respiration')).toBe(true); // respiratory system → thoracic
    expect(runs(environmentForSystem('D'), 'peristalsis')).toBe(true); // gastrointestinal → abdominal
    expect(runs(environmentForSystem('0'), 'csf-flow')).toBe(true); // central nervous → neurosurgery
    expect(runs(environmentForSystem('2'), 'respiration')).toBe(false); // heart surgery: not ventilating here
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
    expect(m.running).toEqual({ respiration: true, peristalsis: false, csf: false });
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

  it('squeezes the stomach once per slow wave and lights the ventricles in order of flow', () => {
    const s = scene({ Stomach: [4, 116, 4], 'Lateral ventricle': [2, 162, 0], 'Fourth ventricle': [0, 158, -2] });
    const m = createFieldMotion(s.meshes, s.entryOf, { respiration: true, peristalsis: true, csf: true });
    expect(m.running).toEqual({ respiration: false, peristalsis: true, csf: true });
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

  it('does nothing where the atlas has none of these structures', () => {
    const s = scene({ Femur: [10, 80, 0] });
    const m = createFieldMotion(s.meshes, s.entryOf, { respiration: true, peristalsis: true, csf: true });
    expect(m.tick(1)).toBe(false);
  });
});
