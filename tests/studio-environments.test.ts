import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';
import { ANIMATIONS, ENVIRONMENTS, environmentAnimations, environmentForSystem, runs } from '@/lib/studio/environments';
import { PATHOLOGIES, PATHOLOGIES_BY_ID, PATHOLOGY_CATEGORIES, emptyLesion, missingParameters } from '@/lib/studio/pathology/registry';
import { BODY_SYSTEMS } from '@/lib/studio/sim/compose';
import { createFieldFlow } from '@/lib/studio/sim/fieldFlow';

describe('context-aware surgical environments', () => {
  it('gives every ICD-10-PCS body system an environment', () => {
    for (const code of Object.keys(BODY_SYSTEMS)) expect(ENVIRONMENTS[environmentForSystem(code).id]).toBeDefined();
    expect(environmentForSystem('2').id).toBe('cardiac');
    expect(environmentForSystem('0').id).toBe('neurosurgery');
    expect(environmentForSystem('F').id).toBe('abdominal');
    expect(environmentForSystem('B').id).toBe('thoracic');
    expect(environmentForSystem('T').id).toBe('urology');
  });

  it('runs the heartbeat only in cardiac surgery, and nothing outside an environment', () => {
    const beating = Object.values(ENVIRONMENTS).filter((e) => runs(e, 'cardiac-cycle'));
    expect(beating.map((e) => e.id)).toEqual(['cardiac']);
    for (const id of Object.keys(ANIMATIONS)) expect(runs(null, id as keyof typeof ANIMATIONS)).toBe(false);
  });

  it('never runs an animation that is not built, and lists it as planned instead', () => {
    for (const env of Object.values(ENVIRONMENTS)) {
      const { active, planned } = environmentAnimations(env);
      for (const a of active) expect(a.status).toBe('available');
      for (const a of planned) {
        expect(a.status).toBe('planned');
        expect(runs(env, a.id)).toBe(false);
      }
      expect(active.length + planned.length).toBe(env.animations.length);
    }
    expect(environmentAnimations(ENVIRONMENTS.thoracic).active.map((a) => a.id)).toContain('respiration');
    expect(environmentAnimations(ENVIRONMENTS.abdominal).active.map((a) => a.id)).toContain('peristalsis');
    expect(environmentAnimations(ENVIRONMENTS.abdominal).planned.map((a) => a.id)).toContain('biliary-flow');
  });

  it('states the model behind every animation in both languages', () => {
    for (const a of Object.values(ANIMATIONS)) {
      expect(a.name.en && a.name.ar && a.model.en && a.model.ar).toBeTruthy();
    }
  });
});

describe('field pulsation in the simulator', () => {
  const entries = parseStructureIndex(JSON.parse(readFileSync(join(__dirname, '..', 'public/models/anatomy/zanatomy-index.json'), 'utf8')));
  const artery = entries.find((e) => e.system === 'cardiovascular' && /^Common hepatic artery$/i.test(e.nameEn))!;
  const vein = entries.find((e) => e.system === 'cardiovascular' && /^Hepatic portal vein$/i.test(e.nameEn))!;

  const build = (flow: { arteries: boolean; veins: boolean }) => {
    const mesh = (colour: string) => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ emissive: colour, emissiveIntensity: 0.1 }));
    const a = mesh('#000000');
    const v = mesh('#111111');
    const byId = new Map(entries.map((e) => [e.id, e]));
    const scene = createFieldFlow(
      new Map([
        [artery.id, [a]],
        [vein.id, [v]],
      ]),
      new Map([
        [artery.id, 'supply'],
        [vein.id, 'supply'],
      ]),
      (id) => byId.get(id),
      flow,
    );
    return { scene, a: a.material as THREE.MeshStandardMaterial, v: v.material as THREE.MeshStandardMaterial };
  };

  it('skips a vessel another effect is lighting', () => {
    const { scene, a } = build({ arteries: true, veins: true });
    scene.tick(0.02, 1, false, () => true);
    expect(a.emissiveIntensity).toBeCloseTo(0.1);
  });

  it('pulses the arteries with the heartbeat, keeps the veins steady, and restores both', () => {
    const { scene, a, v } = build({ arteries: true, veins: true });
    expect(scene.tick(0.02, 1, false)).toBe(true);
    const systole = a.emissiveIntensity;
    scene.tick(0.02, 0, false);
    const diastole = a.emissiveIntensity;
    expect(systole).toBeGreaterThan(diastole);
    expect(diastole).toBeGreaterThan(0.1);
    expect(v.emissiveIntensity).toBeGreaterThan(0.1);
    scene.tick(0.02, 1, true);
    expect(a.emissiveIntensity).toBeCloseTo(0.1);
    scene.restore();
    expect(a.emissiveIntensity).toBeCloseTo(0.1);
    expect(a.emissive.getHexString()).toBe('000000');
    expect(v.emissiveIntensity).toBeCloseTo(0.1);
    expect(v.emissive.getHexString()).toBe('111111');
  });

  it('leaves the vessels alone when the environment runs no flow', () => {
    const { scene, a } = build({ arteries: false, veins: false });
    expect(scene.tick(0.02, 1, false)).toBe(false);
    expect(a.emissiveIntensity).toBeCloseTo(0.1);
    scene.restore();
  });
});

describe('pathology registry', () => {
  it('has unique ids, valid categories and environments, and both languages', () => {
    expect(PATHOLOGIES_BY_ID.size).toBe(PATHOLOGIES.length);
    for (const p of PATHOLOGIES) {
      expect(PATHOLOGY_CATEGORIES[p.category]).toBeDefined();
      expect(ENVIRONMENTS[p.environment]).toBeDefined();
      expect(p.name.en && p.name.ar).toBeTruthy();
      expect(p.organs.length).toBeGreaterThan(0);
    }
  });

  it('covers every surgical specialty of the starting catalogue', () => {
    const envs = new Set(PATHOLOGIES.map((p) => p.environment));
    for (const id of ['neurosurgery', 'cardiac', 'thoracic', 'abdominal', 'urology', 'orthopaedic', 'vascular', 'gynaecology', 'ent', 'ophthalmic'] as const) {
      expect(envs.has(id)).toBe(true);
    }
  });

  it('starts every lesion with all parameters missing, never with defaults', () => {
    const lesion = emptyLesion('glioma');
    expect(missingParameters(lesion)).toHaveLength(Object.keys(lesion).length - 1);
    const measured = { ...lesion, dimensionsCm: { status: 'measured' as const, value: [4.2, 3.6, 3.8] as [number, number, number], source: 'radiology' as const } };
    expect(missingParameters(measured)).not.toContain('dimensionsCm');
  });
});
