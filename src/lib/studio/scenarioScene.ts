// Applies a lesion scenario's pose to the loaded atlas: body-wall layers fade in depth
// order, the organ is shown as its coloured segments, a cutting plane passes through the
// lesion and the specimen is lifted out. dispose() puts every mesh back.

import * as THREE from 'three';
import { deepestInteriorPoint, illustrativeLesionGeometry } from '@/lib/anatomy/lesionPlacement';
import { withSectionShading } from '@/lib/anatomy/gltfLoader';
import type { LesionScenario, ScenarioPose } from './scenario';

type Mat = THREE.MeshPhysicalMaterial;
type Kind = 'organ' | 'segment' | 'host' | 'wall' | 'other';

interface Part {
  mesh: THREE.Mesh;
  mats: Mat[];
  name: string;
  layer: string;
  kind: Kind;
  colours: THREE.Color[];
  segColour: THREE.Color | null;
  base: THREE.Vector3;
  /** Specimen movement in the mesh's parent space. */
  lift: THREE.Vector3 | null;
  shown: boolean;
  opacity: number[];
  clip: THREE.Plane[][];
}

export interface ScenarioScene {
  liverBox: THREE.Box3;
  hostBox: THREE.Box3;
  /** Call after the app has applied its own visual state, before apply(). */
  snapshot(): void;
  apply(pose: ScenarioPose, solid: ReadonlySet<string>): void;
  dispose(): void;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** How much of each body-wall layer is left at a given wall value: skin goes first, muscle last. */
export function wallLayerOpacity(layer: string, wall: number): number {
  if (layer === 'skin') return clamp01((wall - 2 / 3) * 3);
  if (layer === 'superficial_fascia' || layer === 'deep_fascia') return clamp01((wall - 1 / 3) * 3);
  return clamp01(wall * 3);
}

const WALL = new Set(['skin', 'superficial_fascia', 'deep_fascia', 'muscles']);

export function buildScenarioScene(params: {
  structureMeshes: Map<string, THREE.Mesh[]>;
  nameOf: (structureId: string, mesh: THREE.Mesh) => string;
  scenario: LesionScenario;
  /** Where the lesion is added; its transform must be the identity (the scene). */
  root: THREE.Object3D;
}): ScenarioScene | null {
  const { structureMeshes, nameOf, scenario, root } = params;
  const segColour = new Map(scenario.segments.map((s) => [s.name, new THREE.Color(s.colour)]));
  const parts: Part[] = [];
  const hostMeshes: THREE.Mesh[] = [];
  const liverBox = new THREE.Box3();
  structureMeshes.forEach((meshes, id) => {
    for (const mesh of meshes) {
      const name = nameOf(id, mesh);
      const layer = String(mesh.userData.layer || 'other');
      const kind: Kind =
        name === scenario.organ ? 'organ' : name === scenario.host ? 'host' : segColour.has(name) ? 'segment' : WALL.has(layer) ? 'wall' : 'other';
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Mat[];
      if (kind === 'host') hostMeshes.push(mesh);
      if (kind === 'host' || kind === 'segment') liverBox.expandByObject(mesh);
      parts.push({
        mesh,
        mats,
        name,
        layer,
        kind,
        colours: mats.map((m) => m.color?.clone() ?? new THREE.Color()),
        segColour: segColour.get(name) ?? null,
        base: mesh.position.clone(),
        lift: null,
        shown: mesh.visible,
        opacity: mats.map((m) => m.opacity),
        clip: mats.map((m) => m.clippingPlanes ?? []),
      });
    }
  });
  if (!hostMeshes.length || liverBox.isEmpty()) return null;

  const hostBox = new THREE.Box3();
  hostMeshes.forEach((m) => hostBox.expandByObject(m));
  const placed = deepestInteriorPoint(hostMeshes);
  if (!placed) return null;

  // The specimen lifts away from the liver's centre, through the segment's own centre.
  const hostCentre = hostBox.getCenter(new THREE.Vector3());
  const dir = hostCentre.clone().sub(liverBox.getCenter(new THREE.Vector3()));
  if (dir.lengthSq() < 1e-9) dir.set(0, 0, 1);
  const travel = dir.normalize().multiplyScalar(hostBox.getSize(new THREE.Vector3()).length() * 0.7);
  for (const p of parts) {
    if (p.kind !== 'host') continue;
    const parent = p.mesh.parent;
    p.lift = parent
      ? parent.worldToLocal(hostCentre.clone().add(travel)).sub(parent.worldToLocal(hostCentre.clone()))
      : travel.clone();
  }

  const lesionMat = new THREE.MeshPhysicalMaterial({ color: '#efe0b0', roughness: 0.55, clearcoat: 0.25, side: THREE.DoubleSide });
  withSectionShading(lesionMat);
  const lesion = new THREE.Mesh(illustrativeLesionGeometry(placed.clearance * 0.55), lesionMat);
  lesion.name = 'Illustrative lesion';
  lesion.userData.illustrative = true;
  lesion.position.copy(placed.centre);
  lesion.visible = false;
  root.add(lesion);

  // World-space cut: keeps what lies behind z = constant (the camera looks from +z).
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), hostBox.max.z + 1e-3);
  const cutFrom = hostBox.max.z + 1e-3;
  const cutTo = placed.centre.z;

  const setMat = (m: Mat, opacity: number, planes: THREE.Plane[]) => {
    const wasTransparent = m.transparent;
    const hadPlanes = m.clippingPlanes?.length ?? 0;
    m.opacity = opacity;
    m.transparent = opacity < 0.99;
    m.clippingPlanes = planes;
    if (wasTransparent !== m.transparent || hadPlanes !== planes.length) m.needsUpdate = true;
  };

  return {
    liverBox,
    hostBox,
    snapshot() {
      for (const p of parts) {
        p.shown = p.mesh.visible;
        p.opacity = p.mats.map((m) => m.opacity);
        p.clip = p.mats.map((m) => m.clippingPlanes ?? []);
        p.base.copy(p.mesh.position);
      }
    },
    apply(pose, solid) {
      const cut = pose.slice > 0.001 ? [plane] : null;
      // Plane: -z + constant >= 0 is kept, so constant is the z of the cut.
      plane.constant = cutFrom + (cutTo - cutFrom) * pose.slice;
      const specimen = pose.liver * (1 - pose.removed);
      for (const p of parts) {
        let opacity = 1;
        let visible = p.shown;
        if (p.kind === 'organ') {
          visible = false;
        } else if (p.kind === 'segment' || p.kind === 'host') {
          opacity = p.kind === 'host' ? specimen : pose.liver * pose.others;
          visible = opacity > 0.01;
          p.mats.forEach((m, i) => m.color?.copy(p.colours[i]).lerp(p.segColour!, pose.segments));
          if (p.lift) p.mesh.position.copy(p.base).addScaledVector(p.lift, pose.specimen);
        } else if (solid.has(p.name)) {
          visible = true;
        } else if (p.kind === 'wall') {
          opacity = wallLayerOpacity(p.layer, pose.wall);
          visible = p.shown && opacity > 0.01;
        } else {
          opacity = pose.context;
          visible = p.shown && opacity > 0.01;
        }
        p.mesh.visible = visible;
        if (!visible) continue;
        const liverPart = p.kind === 'segment' || p.kind === 'host';
        p.mats.forEach((m, i) => setMat(m, Math.min(p.opacity[i], opacity), liverPart && cut ? cut : p.clip[i]));
      }
      const lesionOpacity = pose.lesion * (1 - pose.removed);
      lesion.visible = lesionOpacity > 0.01;
      lesion.position.copy(placed.centre).addScaledVector(travel, pose.specimen);
      setMat(lesionMat, lesionOpacity, cut ?? []);
    },
    dispose() {
      for (const p of parts) {
        p.mesh.position.copy(p.base);
        p.mesh.visible = p.shown;
        p.mats.forEach((m, i) => {
          m.color?.copy(p.colours[i]);
          setMat(m, p.opacity[i], p.clip[i]);
        });
      }
      root.remove(lesion);
      lesion.geometry.dispose();
      lesionMat.dispose();
    },
  };
}
