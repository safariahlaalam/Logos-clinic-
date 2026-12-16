// Arterial pulsation and venous flow on the vessels of the operative field, switched on by
// the surgical environment (see environments.ts). Arteries brighten with each ventricular
// contraction and go still when the heart is arrested; veins keep a steady, slowly varying
// low glow. Shows timing only, not pressure or flow rate.

import * as THREE from 'three';
import type { StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { vesselKind } from '@/lib/anatomy/signalCore';
import type { HitRole } from './session';

export interface FieldFlow {
  /** Advances the glow; skip names structures another effect is lighting now, still the ones with no flow left (beyond a cut). False when there is nothing to animate. */
  tick(dtSec: number, pulse: number, arrested: boolean, skip?: (structureId: string) => boolean, still?: (structureId: string) => boolean): boolean;
  /** Puts every material back as it was. */
  restore(): void;
}

const ARTERIAL = new THREE.Color('#ff3b3b');
const VENOUS = new THREE.Color('#3f7dff');

export function createFieldFlow(
  structureMeshes: Map<string, THREE.Mesh[]>,
  roles: Map<string, HitRole>,
  entryOf: (structureId: string) => StructureIndexEntry | undefined,
  flow: { arteries: boolean; veins: boolean },
): FieldFlow {
  const vessels: Array<{ id: string; artery: boolean; mats: THREE.MeshStandardMaterial[]; saved: Array<[THREE.Color, number]> }> = [];
  roles.forEach((role, id) => {
    if (role !== 'supply' && role !== 'target') return;
    const e = entryOf(id);
    const kind = e ? vesselKind(e.nameEn, e.system) : null;
    const artery = kind === 'artery';
    if (!(artery ? flow.arteries : kind === 'vein' && flow.veins)) return;
    const mats = (structureMeshes.get(id) ?? [])
      .flatMap((m) => (Array.isArray(m.material) ? m.material : [m.material]))
      .filter((m): m is THREE.MeshStandardMaterial => Boolean((m as THREE.MeshStandardMaterial).emissive));
    if (mats.length) vessels.push({ id, artery, mats, saved: mats.map((m) => [m.emissive.clone(), m.emissiveIntensity]) });
  });
  let clock = 0;
  return {
    tick(dt, pulse, arrested, skip, still) {
      if (!vessels.length) return false;
      clock += dt;
      for (const v of vessels) {
        if (skip?.(v.id)) continue;
        if (still?.(v.id)) {
          v.mats.forEach((m, i) => {
            m.emissive.copy(v.saved[i][0]);
            m.emissiveIntensity = v.saved[i][1];
          });
          continue;
        }
        const g = v.artery ? (arrested ? 0 : 0.12 + 0.5 * pulse) : 0.18 + 0.04 * Math.sin(clock * 1.3);
        v.mats.forEach((m, i) => {
          m.emissive.copy(v.artery ? ARTERIAL : VENOUS);
          m.emissiveIntensity = v.saved[i][1] + g;
        });
      }
      return true;
    },
    restore() {
      for (const v of vessels)
        v.mats.forEach((m, i) => {
          m.emissive.copy(v.saved[i][0]);
          m.emissiveIntensity = v.saved[i][1];
        });
    },
  };
}
