// Breathing, gut contractions and CSF circulation on the atlas structures of an operation,
// switched on by the surgical environment (see environments.ts). Each is an illustration of
// timing and direction on rigid meshes, not a mechanical or fluid model:
// - breathing: the lung lobes and pleura swell from each lung's apex and the diaphragm
//   descends, then both return; inspiration takes a third of each breath;
// - gut: the stomach and small bowel squeeze slightly and warm in colour once per slow wave,
//   at the textbook slow-wave rates of each segment, organ by organ (not along the wall);
// - drainage: a glow passes along a route in its direction of flow: CSF from the choroid
//   plexus through the ventricles (the atlas has no subarachnoid space), urine from the
//   kidney to the urethra, bile from the liver and gallbladder down the bile duct with the
//   pancreatic duct beside it. Lymph is not shown: the atlas has nodes but no lymph vessels.
// Every mesh it moves or lights is put back exactly as it was by restore().

import * as THREE from 'three';
import type { StructureIndexEntry } from '@/lib/anatomy/structureIndex';

export interface FieldMotionSwitch {
  respiration: boolean;
  peristalsis: boolean;
  csf: boolean;
  urine: boolean;
  bile: boolean;
}

export interface FieldMotion {
  /** Advances the motion; skip names structures another effect owns now. False when nothing here moves. */
  tick(dtSec: number, skip?: (structureId: string) => boolean): boolean;
  /** Puts every mesh and material back as it was. */
  restore(): void;
  /** Structures held at rest from now on (simulated as soft organs, which take their shape from the rest pose). */
  hold(ids: ReadonlySet<string>): void;
  /** Which motions found structures to run on. */
  readonly running: FieldMotionSwitch;
}

/** Breaths per minute: a quiet adult rate, the same for every patient (illustrative). */
export const BREATHS_PER_MIN = 12;
/** Slow waves per minute by segment (basal electrical rhythm, standard physiology texts). */
export const SLOW_WAVES_PER_MIN: Record<string, number> = { Stomach: 3, Duodenum: 12, Jejunum: 11 };
/** How long one pass of glow along a drainage route takes, in seconds (illustrative). */
export const ROUTE_PASS_SEC = 6;
/** Drainage routes: atlas names, step by step in the direction of flow (names on one step light together). */
export const ROUTES: Record<'csf' | 'urine' | 'bile', { steps: string[][]; colour: string }> = {
  csf: { steps: [['Choroid plexus'], ['Lateral ventricle'], ['Third ventricle'], ['Aqueduct of midbrain'], ['Fourth ventricle']], colour: '#7fe3ff' },
  urine: { steps: [['Kidney'], ['Renal pelvis'], ['Ureter'], ['Urinary bladder'], ['Urethra']], colour: '#ffd84a' },
  bile: { steps: [['Liver'], ['Gallbladder'], ['Bile duct', 'Pancreatic duct']], colour: '#9bd84a' },
};

const LUNG = /^(superior|middle|inferior) lobe of (left|right) lung$/i;
const GUT_GLOW = new THREE.Color('#ff9a6b');

type Mats = THREE.MeshStandardMaterial[];
interface Moved {
  id: string;
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  scale: THREE.Vector3;
}
interface Lit {
  id: string;
  mats: Mats;
  saved: Array<[THREE.Color, number]>;
}

const materialsOf = (meshes: THREE.Mesh[]): Mats =>
  meshes
    .flatMap((m) => (Array.isArray(m.material) ? m.material : [m.material]))
    .filter((m): m is THREE.MeshStandardMaterial => Boolean((m as THREE.MeshStandardMaterial).emissive));

/** A mesh's box in its parent's space. */
function parentBox(mesh: THREE.Mesh): THREE.Box3 {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  mesh.updateMatrix();
  return mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix);
}

/** 0 at rest, rising to 1 over the first third of the cycle (inspiration), back to 0 over the rest. */
export function breathAt(t: number, perMin = BREATHS_PER_MIN): number {
  const phase = ((t * perMin) / 60) % 1;
  return phase < 1 / 3 ? Math.sin((phase * 3 * Math.PI) / 2) ** 2 : Math.cos((((phase - 1 / 3) * 1.5) * Math.PI) / 2) ** 2;
}

/** A short contraction once per slow wave: 1 at its peak, 0 most of the cycle. */
export function contractionAt(t: number, perMin: number, delaySec = 0): number {
  const phase = ((((t - delaySec) * perMin) / 60) % 1 + 1) % 1;
  return phase < 0.25 ? Math.sin((phase / 0.25) * Math.PI) ** 2 : 0;
}

export function createFieldMotion(
  structureMeshes: Map<string, THREE.Mesh[]>,
  entryOf: (structureId: string) => StructureIndexEntry | undefined,
  on: FieldMotionSwitch,
): FieldMotion {
  const moved: Moved[] = [];
  const keep = (id: string, mesh: THREE.Mesh) => {
    const m = { id, mesh, position: mesh.position.clone(), scale: mesh.scale.clone() };
    moved.push(m);
    return m;
  };

  // Breathing: lungs per side about their apex, the pleura about its own top, the diaphragm down.
  const lungs: Array<{ m: Moved; pivot: THREE.Vector3 }> = [];
  const diaphragm: Array<{ m: Moved; drop: number }> = [];
  if (on.respiration) {
    const sides = new Map<string, { box: THREE.Box3; parts: Array<[string, THREE.Mesh]> }>();
    structureMeshes.forEach((meshes, id) => {
      const name = entryOf(id)?.nameEn ?? '';
      const lung = LUNG.exec(name);
      const key = lung ? lung[2].toLowerCase() : name === 'Pleura' ? `pleura:${id}` : null;
      if (!key) return;
      const side = sides.get(key) ?? { box: new THREE.Box3(), parts: [] };
      for (const mesh of meshes) {
        side.box.union(parentBox(mesh));
        side.parts.push([id, mesh]);
      }
      sides.set(key, side);
    });
    let height = 0;
    sides.forEach(({ box, parts }) => {
      if (box.isEmpty()) return;
      const c = box.getCenter(new THREE.Vector3());
      const pivot = new THREE.Vector3(c.x, box.max.y, c.z);
      height = Math.max(height, box.max.y - box.min.y);
      for (const [id, mesh] of parts) lungs.push({ m: keep(id, mesh), pivot });
    });
    if (lungs.length)
      structureMeshes.forEach((meshes, id) => {
        const name = entryOf(id)?.nameEn ?? '';
        if (name !== 'Diaphragm' && name !== 'Diaphragmatic fascia') return;
        for (const mesh of meshes) diaphragm.push({ m: keep(id, mesh), drop: 0.06 * height });
      });
  }

  // Gut: each segment squeezes about its own centre, a little later the further along it is.
  const gut: Array<{ m: Moved; centre: THREE.Vector3; perMin: number; delay: number; lit: Lit }> = [];
  if (on.peristalsis) {
    const order = Object.keys(SLOW_WAVES_PER_MIN);
    structureMeshes.forEach((meshes, id) => {
      const name = entryOf(id)?.nameEn ?? '';
      const i = order.indexOf(name);
      if (i < 0 || !meshes.length) return;
      const mats = materialsOf(meshes);
      const lit: Lit = { id, mats, saved: mats.map((m) => [m.emissive.clone(), m.emissiveIntensity]) };
      for (const mesh of meshes) gut.push({ m: keep(id, mesh), centre: parentBox(mesh).getCenter(new THREE.Vector3()), perMin: SLOW_WAVES_PER_MIN[name], delay: i * 0.8, lit });
    });
  }

  // Drainage routes: each structure lit when the pass reaches its step.
  const routed: Array<Lit & { at: number; steps: number; colour: THREE.Color; route: keyof typeof ROUTES }> = [];
  for (const route of Object.keys(ROUTES) as Array<keyof typeof ROUTES>) {
    if (!on[route]) continue;
    const { steps, colour } = ROUTES[route];
    structureMeshes.forEach((meshes, id) => {
      const name = entryOf(id)?.nameEn ?? '';
      const i = steps.findIndex((names) => names.includes(name));
      if (i < 0) return;
      const mats = materialsOf(meshes);
      if (mats.length) routed.push({ id, mats, saved: mats.map((m) => [m.emissive.clone(), m.emissiveIntensity]), at: i / steps.length, steps: steps.length, colour: new THREE.Color(colour), route });
    });
  }

  const has = (route: keyof typeof ROUTES) => routed.some((r) => r.route === route);
  const running = { respiration: lungs.length > 0, peristalsis: gut.length > 0, csf: has('csf'), urine: has('urine'), bile: has('bile') };
  const lits = (): Lit[] => [...new Set(gut.map((g) => g.lit)), ...routed];
  let clock = 0;
  const offset = new THREE.Vector3();
  let held: ReadonlySet<string> = new Set();

  return {
    running,
    hold(ids) {
      held = new Set(ids);
      for (const m of moved) {
        if (!held.has(m.id)) continue;
        m.mesh.position.copy(m.position);
        m.mesh.scale.copy(m.scale);
        m.mesh.updateMatrixWorld(true);
      }
    },
    tick(dt, skipOther) {
      if (!moved.length && !routed.length) return false;
      const skip = (id: string) => held.has(id) || Boolean(skipOther?.(id));
      clock += dt;
      const b = breathAt(clock);
      for (const { m, pivot } of lungs) {
        if (skip(m.id)) continue;
        const s = 1 + 0.035 * b;
        m.mesh.scale.copy(m.scale).multiplyScalar(s);
        m.mesh.position.copy(pivot).addScaledVector(offset.copy(m.position).sub(pivot), s);
      }
      for (const { m, drop } of diaphragm) {
        if (skip(m.id)) continue;
        m.mesh.position.copy(m.position).setY(m.position.y - drop * b);
      }
      for (const g of gut) {
        if (skip(g.m.id)) continue;
        const c = contractionAt(clock, g.perMin, g.delay);
        const s = 1 - 0.025 * c;
        g.m.mesh.scale.copy(g.m.scale).multiplyScalar(s);
        g.m.mesh.position.copy(g.centre).addScaledVector(offset.copy(g.m.position).sub(g.centre), s);
        g.lit.mats.forEach((mat, i) => {
          mat.emissive.copy(g.lit.saved[i][0]).lerp(GUT_GLOW, c);
          mat.emissiveIntensity = g.lit.saved[i][1] + 0.35 * c;
        });
      }
      const pass = (clock / ROUTE_PASS_SEC) % 1;
      for (const v of routed) {
        if (skip(v.id)) continue;
        const d = Math.abs(pass - v.at);
        const k = Math.max(0, 1 - Math.min(d, 1 - d) * v.steps);
        v.mats.forEach((mat, i) => {
          mat.emissive.copy(v.saved[i][0]).lerp(v.colour, k);
          mat.emissiveIntensity = v.saved[i][1] + 0.6 * k;
        });
      }
      return true;
    },
    restore() {
      for (const m of moved) {
        m.mesh.position.copy(m.position);
        m.mesh.scale.copy(m.scale);
      }
      for (const l of lits())
        l.mats.forEach((mat, i) => {
          mat.emissive.copy(l.saved[i][0]);
          mat.emissiveIntensity = l.saved[i][1];
        });
    },
  };
}
