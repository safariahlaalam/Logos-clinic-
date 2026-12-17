// The simulator's 3D side on the loaded atlas: the first incision on an open route turns the
// body wall around it into simulated soft tissue (physics/tissueField.ts: real atlas surfaces
// that split along the stroke, gape by their own tension, and are held by retractors and
// hands); elsewhere incisions open a window through the body wall (and bone, after the saw)
// by discarding fragments inside each cut, cut vessels throw
// blood particles (arterial spurts follow the heartbeat, venous blood wells out), blood
// collects in pools that suction clears, clips and ports stay where they were placed, and
// the instrument in hand follows the pointer. dispose() removes everything it added and
// restores every material and mesh.

import * as THREE from 'three';
import type { StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { nerveKind, vesselKind } from '@/lib/anatomy/signalCore';
import { bleedFlow, type Bleed, type HitKind, type HitRole, type SimHit } from './session';
import { buildClip, buildInstrument, buildPort, disposeObject } from './instrumentModels';
import { createFieldFlow } from './fieldFlow';
import { createFieldMotion, type FieldMotionSwitch } from './fieldMotion';
import type { ConsequenceKind } from './consequences';
import { createTissueField, type FieldLayer, type FieldSnapshot, type TissueField } from '@/lib/studio/physics/tissueField';
import { spawnTissueWorker } from '@/lib/studio/physics/tissueWorkerClient';
import type { TearEvent } from '@/lib/studio/physics/xpbd';
import { createOrganWorld, type OrganInjury, type OrganKey, type OrganSnapshot, type OrganStatus, type OrganWorld } from '@/lib/studio/physics/organBody';

const MAX_CUTS = 48;
const WALL_LAYERS = new Set(['skin', 'superficial_fascia', 'deep_fascia', 'muscles']);
/** Bone the saw or drill opens for each access route. */
const BONE_FOR: Record<string, RegExp> = {
  sternotomy: /sternum/i,
  craniotomy: /^(Frontal|Parietal|Temporal|Occipital) bone$/i,
  thoracotomy: /costal cartilage|^(\w+) rib$/i,
};

interface CutUniforms {
  uCutA: { value: THREE.Vector3[] };
  uCutB: { value: THREE.Vector3[] };
  uCutN: { value: THREE.Vector3[] };
  /** x: radius, y: 1 if it also opens bone, z: closed (scar only). */
  uCutR: { value: THREE.Vector3[] };
  uCutCount: { value: number };
  uCutDepth: { value: number };
  uCutRim: { value: number };
}

const CUT_HEAD = `
uniform vec3 uCutA[${MAX_CUTS}];
uniform vec3 uCutB[${MAX_CUTS}];
uniform vec3 uCutN[${MAX_CUTS}];
uniform vec3 uCutR[${MAX_CUTS}];
uniform int uCutCount;
uniform float uCutDepth, uCutRim, uCutBone;
varying vec3 vSimPos;
float simCut(vec3 p, out float rim) {
  float best = 1e5;
  rim = 1e5;
  for (int i = 0; i < ${MAX_CUTS}; i++) {
    if (i >= uCutCount) break;
    vec3 r = uCutR[i];
    if (uCutBone > 0.5 && abs(r.y - 1.0) > 0.5) continue;
    vec3 a = uCutA[i], b = uCutB[i], n = uCutN[i];
    vec3 ab = b - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    vec3 d = p - (a + ab * t);
    float depth = dot(d, n);
    if (depth < -max(r.x * 1.5, uCutRim * 4.0) || depth > uCutDepth) continue;
    float lat = length(d - n * depth);
    float open = r.z > 0.5 ? -1.0 : r.x;
    best = min(best, lat - open);
    if (r.y < 1.5) rim = min(rim, lat - max(open, 0.0));
  }
  return best;
}
`;

const zeroCuts = () => Array.from({ length: MAX_CUTS }, () => new THREE.Vector3());
const SHARED_CUT: CutUniforms = {
  uCutA: { value: zeroCuts() },
  uCutB: { value: zeroCuts() },
  uCutN: { value: zeroCuts() },
  uCutR: { value: zeroCuts() },
  uCutCount: { value: 0 },
  uCutDepth: { value: 1 },
  uCutRim: { value: 0.01 },
};
const BONE_ON = { uCutBone: { value: 1 } };
const BONE_OFF = { uCutBone: { value: 0 } };

function attachCut(material: THREE.Material, shared: CutUniforms, bone: boolean): () => void {
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  const own = bone ? BONE_ON : BONE_OFF;
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(material, shader, renderer);
    Object.assign(shader.uniforms, shared, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSimPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSimPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${CUT_HEAD}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat simRim;\nif (simCut(vSimPos, simRim) < 0.0) discard;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nif (simRim < uCutRim) diffuseColor.rgb = mix(vec3(0.42, 0.02, 0.03), diffuseColor.rgb, smoothstep(0.0, uCutRim, simRim));'
      );
  };
  material.customProgramCacheKey = () => `${prevKey.call(material)}-simcut${bone ? 'b' : ''}`;
  material.needsUpdate = true;
  return () => {
    material.onBeforeCompile = prevCompile;
    material.customProgramCacheKey = prevKey;
    material.needsUpdate = true;
  };
}

interface Cut {
  a: THREE.Vector3;
  b: THREE.Vector3;
  n: THREE.Vector3;
  r: number;
  target: number;
  bone: boolean;
  closed: boolean;
  /** Where simulated tissue stands in for the atlas wall (hidden, no rim). */
  window?: boolean;
}

interface Emitter {
  bleed: Bleed;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  /** Direction droplets leave in: arteries jet off at an angle, so the arc shows from above. */
  jet: THREE.Vector3;
  pool: THREE.Mesh;
  /** Pool volume, ml (illustrative). */
  volume: number;
  carry: number;
}

export interface SimSceneParams {
  structureMeshes: Map<string, THREE.Mesh[]>;
  entryOf: (structureId: string) => StructureIndexEntry | undefined;
  /** Scene root (identity transform). */
  root: THREE.Object3D;
  /** Model units per centimetre. */
  unitsPerCm: number;
  route: string;
  roles: Map<string, HitRole>;
  /** Raycast towards the table (the patient is supine) from a point onto visible surfaces (for where blood lands). */
  castDown: (from: THREE.Vector3) => { point: THREE.Vector3; normal: THREE.Vector3 } | null;
  /** Physiological animations the surgical environment runs on the field's vessels (see environments.ts). */
  flow?: { arteries: boolean; veins: boolean };
  /** Breathing, gut contractions and CSF circulation, as the environment runs them. */
  motion?: FieldMotionSwitch;
  /** Tissue torn by traction, or a tissue plane opened, in the simulated wound. */
  onTissue?: (events: TearEvent[]) => void;
  /** An organ bruised or torn by handling, or its attachment torn by traction. */
  onOrgan?: (events: OrganInjury[]) => void;
}

export interface TissueStatus {
  layers: FieldLayer[];
  held: number;
  planes: number;
  torn: number;
  sutures: number;
  /** How far the most stretched tissue is beyond its resting tension (strain). */
  maxStrain: number;
  /** Organs handled as soft bodies through the wound (once one has been touched). */
  organs: OrganStatus[];
}

export interface SimScene {
  hitFor(structureId: string, mesh: THREE.Object3D): SimHit;
  /** Whether a point on a mesh lies inside an opening (the fragment there is not drawn). */
  isOpen(point: THREE.Vector3, mesh: THREE.Object3D): boolean;
  insideOpening(point: THREE.Vector3): boolean;
  /** Hits (nearest first) an instrument can reach: not inside an opening, and when working
   *  behind the wall, nothing in the near body wall (its nerves, vessels and ribs included). */
  reachable<T extends { point: THREE.Vector3; object: THREE.Object3D; distance: number }>(hits: T[]): T[];
  /** Work behind the wall (through ports with a scope): the wall can no longer be touched. */
  seeThroughWall(): void;
  incise(points: THREE.Vector3[], normal: THREE.Vector3, bone: boolean): void;
  port(point: THREE.Vector3, normal: THREE.Vector3): void;
  retract(): void;
  close(): void;
  addBleed(bleed: Bleed, point: THREE.Vector3, normal: THREE.Vector3): void;
  stopBleed(id: number): void;
  /** The open bleed a tap at a point acts on; vessel tools (clip, suture) go for a bleeding vessel over tissue ooze beside it. */
  nearestBleed(point: THREE.Vector3, withinCm: number, preferVessel?: boolean): number | null;
  suction(point: THREE.Vector3): void;
  clipAt(point: THREE.Vector3, normal: THREE.Vector3): void;
  markDevice(point: THREE.Vector3, normal: THREE.Vector3, color: string): void;
  glow(structureId: string, color: string): void;
  removeStructures(ids: string[]): void;
  setTool(tool: string | null): void;
  moveTool(point: THREE.Vector3 | null, normal: THREE.Vector3 | null, camera: THREE.Camera): void;
  /** Advances particles, pools and animations; true while anything moves. */
  tick(dtSec: number, pulse: number, arrested: boolean): boolean;
  /** A restore point for undo. */
  checkpoint(): SceneCheckpoint;
  /** Back to a restore point; bleeds are the restored session's (new objects with the same ids). */
  rollback(cp: SceneCheckpoint, bleeds: Bleed[]): void;
  /** Whether the wall is worked through (ports in, or a vessel or natural-opening route). */
  throughWall(): boolean;
  /** Where a bleed comes from. */
  bleedAt(id: number): { point: THREE.Vector3; normal: THREE.Vector3 } | null;
  /** Simulated tissue surfaces a pointer can touch. */
  pickables(): THREE.Mesh[];
  /**
   * A hand, an instrument or a retractor takes hold of the simulated tissue at a point, or of the
   * organ whose surface was touched (through an open wound); null if there is nothing to hold.
   */
  grab(point: THREE.Vector3, by: 'hand' | 'instrument' | 'retractor', touched?: THREE.Object3D): number | null;
  moveGrab(id: number, point: THREE.Vector3): void;
  releaseGrab(id: number): void;
  releaseAll(): void;
  tissue(): TissueStatus | null;
  /** Whether the simulated tissue moved on the last tick (the view may then draw lighter copies). */
  tissueMoving(): boolean;
  /** Tints the structures beyond divided vessels and nerves (and stops their pulsation); replaces the previous set. */
  setAffected(affected: Map<string, ConsequenceKind>): void;
  dispose(): void;
}

/** Opaque to callers: what the scene had at one moment. */
export interface SceneCheckpoint {
  cuts: Cut[];
  placed: boolean[];
  emitters: number[];
  removed: number;
  through: boolean;
  tissue: FieldSnapshot | null;
  organs: Map<number, OrganSnapshot>;
}

const ARTERIAL = new THREE.Color('#b0000d');
const VENOUS = new THREE.Color('#4d0610');

function dropletTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(26, 24, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.85, 'rgba(200,200,200,0.9)');
  g.addColorStop(1, 'rgba(160,160,160,0)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(32, 32, 30, 0, Math.PI * 2);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildSimScene(p: SimSceneParams): SimScene {
  const U = p.unitsPerCm;
  const group = new THREE.Group();
  group.name = 'surgical-simulation';
  p.root.add(group);

  // ---- Incision shader on the body wall (and the route's bone) ----
  // three.js keeps a compiled program per material and cache key, bound to the
  // uniform objects of its first compile, so every scene reuses the same objects.
  const uniforms = SHARED_CUT;
  uniforms.uCutCount.value = 0;
  uniforms.uCutDepth.value = 9 * U;
  uniforms.uCutRim.value = 0.35 * U;
  const boneRe = BONE_FOR[p.route];
  // Routes through the vessels or a natural opening work behind a see-through wall.
  let through = ['endovascular', 'needle', 'oral', 'anal', 'urethral', 'vaginal', 'nasal', 'ear'].includes(p.route);
  const undo: Array<() => void> = [];
  const cutMeshes = new Map<THREE.Object3D, boolean>();
  // The atlas's surface regions (epigastric, umbilical and the like) are named zones drawn over the
  // skin, not tissue: the incision opens them with the skin, but they are not a layer of the wound and
  // a touch passes through them (in 0DTL0ZZ they took every click meant for the wound).
  const zones = new Set<THREE.Object3D>();
  p.structureMeshes.forEach((meshes, id) => {
    const e = p.entryOf(id);
    if (e?.system === 'regions') meshes.forEach((m) => zones.add(m));
    const layer = e?.layer ?? '';
    const wall = WALL_LAYERS.has(layer);
    const bone = !wall && Boolean(boneRe && e && layer === 'skeleton' && boneRe.test(e.nameEn));
    if (!wall && !bone) return;
    for (const mesh of meshes) {
      cutMeshes.set(mesh, bone);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) undo.push(attachCut(m, uniforms, bone));
    }
  });
  const cuts: Cut[] = [];
  const windows: Cut[] = [];
  const syncCuts = () => {
    const all = [...windows, ...cuts.slice(-Math.max(0, MAX_CUTS - windows.length))];
    const n = Math.min(all.length, MAX_CUTS);
    uniforms.uCutCount.value = n;
    for (let i = 0; i < n; i++) {
      const c = all[i];
      uniforms.uCutA.value[i].copy(c.a);
      uniforms.uCutB.value[i].copy(c.b);
      uniforms.uCutN.value[i].copy(c.n);
      uniforms.uCutR.value[i].set(c.r, c.window ? 2 : c.bone ? 1 : 0, c.closed ? 1 : 0);
    }
  };
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const lateral = (pt: THREE.Vector3, c: Cut) => {
    const ab = tmp.copy(c.b).sub(c.a);
    const t = Math.min(1, Math.max(0, tmp2.copy(pt).sub(c.a).dot(ab) / Math.max(ab.lengthSq(), 1e-9)));
    const d = tmp2.copy(pt).sub(c.a).sub(ab.multiplyScalar(t));
    const depth = d.dot(c.n);
    if (depth < -Math.max(c.r * 1.5, uniforms.uCutRim.value * 4) || depth > uniforms.uCutDepth.value) return Infinity;
    return d.addScaledVector(c.n, -depth).length();
  };
  const openAt = (pt: THREE.Vector3, bone: boolean) =>
    cuts.some((c) => !c.closed && (!bone || c.bone) && lateral(pt, c) < c.r) || (!bone && windows.some((c) => lateral(pt, c) < c.r));

  // Retractors open a route-sized window; ports stay small.
  const WINDOW_CM: Record<string, number> = { laparotomy: 5, sternotomy: 3.5, thoracotomy: 3.5, craniotomy: 3, open_incision: 2 };

  // ---- Simulated tissue at the wound ----
  let field: TissueField | null = null;
  let tissueMoving = false;

  // ---- Organs as soft bodies, made when first touched through the wound ----
  // Each group (organs joined to each other) is its own world, made when one of its organs is
  // first touched, so holding one organ costs nothing for the others.
  const ORGAN_GROUPS: Array<Array<{ key: OrganKey; name: RegExp; side?: 'left' | 'right'; followers?: RegExp }>> = [
    [
      { key: 'liver', name: /^Liver$/i, followers: /segment of liver/i },
      { key: 'gallbladder', name: /^Gallbladder$/i },
    ],
    [{ key: 'jejunum', name: /^Jejunum$/i }],
    // The omentum hangs from the stomach and transverse colon: the three move together.
    [
      { key: 'stomach', name: /^Stomach$/i },
      { key: 'transverseColon', name: /^Transverse colon$/i },
      { key: 'greaterOmentum', name: /^Greater omentum$/i },
    ],
    [{ key: 'sigmoidColon', name: /^Sigmoid colon$/i }],
    [{ key: 'spleen', name: /^Spleen$/i }],
    // The atlas names both kidneys "Kidney": told apart by side.
    [{ key: 'rightKidney', name: /^Kidney$/i, side: 'right' }],
    [{ key: 'leftKidney', name: /^Kidney$/i, side: 'left' }],
    [{ key: 'pancreas', name: /^Pancreas$/i, followers: /^(Accessory )?pancreatic duct$/i }],
    // The atlas has each lung as its lobes: one organ per lung, still while breathing is shown.
    [{ key: 'rightLung', name: /^(Superior|Middle|Inferior) lobe of right lung$/i }],
    [{ key: 'leftLung', name: /^(Superior|Inferior) lobe of left lung$/i }],
    [{ key: 'duodenum', name: /^Duodenum$/i }],
    // The appendix is joined to the ascending colon: the two move together.
    [
      { key: 'ascendingColon', name: /^Ascending colon$/i },
      { key: 'appendix', name: /^Vermiform appendix$/i, followers: /^Meso-appendix$/i },
    ],
    [{ key: 'descendingColon', name: /^Descending colon$/i }],
    [{ key: 'urinaryBladder', name: /^Urinary bladder$/i }],
    [{ key: 'rightAdrenal', name: /^Suprarenal gland$/i, side: 'right' }],
    [{ key: 'leftAdrenal', name: /^Suprarenal gland$/i, side: 'left' }],
    [{ key: 'thyroid', name: /^Thyroid gland$/i }],
    [
      {
        key: 'heart',
        name: /^(Left|Right) (ventricle|atrium)$/i,
        followers: /papillary muscle|leaflet|coronary artery|artery of heart|branch of (right|left) coronary|cardiac vein|coronary sinus|vein of left ventricle/i,
      },
    ],
  ];
  const organs = new Map<number, OrganWorld>();
  // Grips on organs are told apart from grips on the wound's tissue, and from each other's group, by their range.
  const ORGAN_GRIP = 1_000_000;
  const GROUP_SPAN = 100_000;
  const named = (re: RegExp, side?: 'left' | 'right') =>
    [...p.structureMeshes].filter(([id]) => re.test(p.entryOf(id)?.nameEn ?? id) && (!side || p.entryOf(id)?.side === side));
  const meshesOf = (list: Array<[string, THREE.Mesh[]]>) => list.flatMap(([, m]) => m).filter((m) => m.visible);
  /** The group of the organ a touched surface belongs to, or -1. */
  const groupOf = (mesh: THREE.Object3D): number =>
    ORGAN_GROUPS.findIndex((group) =>
      group.some(({ name, side, followers }) =>
        [...named(name, side), ...(followers ? named(followers) : [])].some(([, meshes]) => meshes.some((m) => m === mesh || m.getObjectById(mesh.id)))
      )
    );
  // Structures of the organs made so far, per group: breathing and gut motion leave them at rest,
  // as each organ takes its shape from where its meshes lie when it is made.
  const stillIds = new Map<number, string[]>();
  const holdStill = () => motion?.hold(new Set([...stillIds.values()].flat()));
  const makeGroup = (g: number): OrganWorld | null => {
    stillIds.set(g, ORGAN_GROUPS[g].flatMap(({ name, side, followers }) => [...named(name, side), ...(followers ? named(followers) : [])].map(([id]) => id)));
    holdStill();
    const sources = ORGAN_GROUPS[g].flatMap(({ key, name, side, followers }) => {
      const own = named(name, side);
      const meshes = meshesOf(own);
      if (!meshes.length) return [];
      return [{ key, structureId: own[0][0], meshes, followers: followers ? meshesOf(named(followers)) : [] }];
    });
    if (!sources.length) {
      stillIds.delete(g);
      holdStill();
      return null;
    }
    const world = createOrganWorld({ organs: sources, anchorMeshes: (re) => meshesOf(named(re)), unitsPerCm: U });
    if (!world.organs.length) {
      world.dispose();
      stillIds.delete(g);
      holdStill();
      return null;
    }
    return world;
  };
  const dropOrgans = (g?: number) => {
    organs.forEach((w, k) => {
      if (g !== undefined && k !== g) return;
      w.dispose();
      organs.delete(k);
      stillIds.delete(k);
    });
    holdStill();
  };
  const organStatus = () => [...organs.values()].flatMap((w) => w.status().map((o) => ({ ...o })));
  const organsHeld = () => [...organs.values()].reduce((n, w) => n + w.held(), 0);
  const fieldFor = (points: THREE.Vector3[], outward: THREE.Vector3) => {
    const surfaces: Parameters<typeof createTissueField>[0]['surfaces'] = [];
    cutMeshes.forEach((bone, mesh) => {
      if (bone || zones.has(mesh)) return;
      const id = String(mesh.userData.structureId ?? '');
      const e = p.entryOf(id);
      if (e) surfaces.push({ structureId: id, nameEn: e.nameEn, layer: e.layer, mesh: mesh as THREE.Mesh, box: e.box });
    });
    const radiusCm = Math.min(4.5, (WINDOW_CM[p.route] ?? 2) + 2);
    // Kept for when the tissue is ready (in a worker, after this returns): the caller may reuse its vectors.
    const pts = points.map((q) => q.clone());
    const out = outward.clone();
    const made: TissueField | null = createTissueField({
      surfaces, path: points, outward, unitsPerCm: U, radiusCm, depthCm: 4, parent: group,
      // Solved in a worker where one can start, so the view keeps drawing while the tissue is built and moves.
      worker: spawnTissueWorker,
      // The atlas wall gives way to the simulated tissue inside the patch once that tissue is there to show.
      onReady: (f) => {
        const n = out.clone().negate().normalize();
        for (let i = 0; i + 1 < pts.length || i === 0; i++) {
          const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
          windows.push({ a: a.clone(), b: b.clone(), n, r: f.radius - 0.2 * U, target: 0, bone: false, closed: false, window: true });
          if (i + 1 >= pts.length) break;
        }
        syncCuts();
        // Draw the change even if nothing else is moving.
        let once = true;
        anims.push(() => {
          const m = once;
          once = false;
          return m;
        });
      },
      // Built in the worker, no layer was large enough: the wall keeps its plain opening.
      onEmpty: () => {
        if (field === made) field = null;
      },
    });
    return made;
  };

  // ---- Blood ----
  const CAP = 6000;
  const pos = new Float32Array(CAP * 3);
  const col = new Float32Array(CAP * 3);
  const vel = new Float32Array(CAP * 3);
  const life = new Float32Array(CAP);
  const floor = new Float32Array(CAP);
  const owner = new Int32Array(CAP).fill(-1);
  let alive = 0;
  let cursor = 0;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geom.setDrawRange(0, CAP);
  const tex = dropletTexture();
  const dropMat = new THREE.PointsMaterial({ size: 0.75 * U, map: tex, vertexColors: true, transparent: true, alphaTest: 0.35, depthWrite: true, sizeAttenuation: true });
  const drops = new THREE.Points(geom, dropMat);
  drops.frustumCulled = false;
  drops.renderOrder = 3;
  group.add(drops);
  for (let i = 0; i < CAP; i++) pos[i * 3 + 1] = -1e6;

  const emitters: Emitter[] = [];
  const poolMat = new THREE.MeshPhysicalMaterial({ color: '#5c0410', roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, polygonOffset: true, polygonOffsetFactor: -4, transparent: true, opacity: 0.96 });
  const poolGeom = new THREE.CircleGeometry(1, 40);
  const g = 981 * U;
  const MAX_TRAVEL2 = (25 * U) ** 2;

  const spawn = (e: Emitter, ei: number, n: number, speed: number) => {
    const basis = new THREE.Vector3(0, 1, 0);
    if (Math.abs(e.jet.y) > 0.9) basis.set(1, 0, 0);
    const t1 = basis.clone().cross(e.jet).normalize();
    const t2 = e.jet.clone().cross(t1);
    const c = e.bleed.kind === 'artery' ? ARTERIAL : VENOUS;
    for (let k = 0; k < n; k++) {
      const i = cursor;
      cursor = (cursor + 1) % CAP;
      if (owner[i] < 0) alive++;
      owner[i] = ei;
      const spread = e.bleed.kind === 'artery' ? 0.07 : 0.6;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      const dir = tmp.copy(e.jet).addScaledVector(t1, Math.cos(a) * r).addScaledVector(t2, Math.sin(a) * r).normalize();
      const v = speed * (0.75 + Math.random() * 0.5);
      pos[i * 3] = e.point.x + (Math.random() - 0.5) * 0.15 * U;
      pos[i * 3 + 1] = e.point.y + (Math.random() - 0.5) * 0.15 * U;
      pos[i * 3 + 2] = e.point.z + (Math.random() - 0.5) * 0.15 * U;
      vel[i * 3] = dir.x * v;
      vel[i * 3 + 1] = dir.y * v;
      vel[i * 3 + 2] = dir.z * v;
      life[i] = e.bleed.kind === 'artery' ? 1.6 : 2.4;
      floor[i] = e.pool.position.z - 0.05 * U;
      const shade = 0.82 + Math.random() * 0.3;
      col[i * 3] = c.r * shade;
      col[i * 3 + 1] = c.g * shade;
      col[i * 3 + 2] = c.b * shade;
    }
  };

  // ---- Placed objects and animations ----
  const placed: THREE.Object3D[] = [];
  const anims: Array<(dt: number) => boolean> = [];
  const place = (o: THREE.Object3D, point: THREE.Vector3, normal: THREE.Vector3, lift = 0) => {
    o.position.copy(point).addScaledVector(normal, lift);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize());
    o.scale.setScalar(U);
    group.add(o);
    placed.push(o);
  };

  const restoreMeshes: Array<() => void> = [];
  const glowing = new Map<string, { mats: THREE.MeshStandardMaterial[]; saved: Array<[THREE.Color, number]>; t: number; color: THREE.Color }>();

  // Arterial pulsation and venous flow, when the surgical environment runs them.
  const flowing = p.flow ? createFieldFlow(p.structureMeshes, p.roles, p.entryOf, p.flow) : null;
  const motion = p.motion ? createFieldMotion(p.structureMeshes, p.entryOf, p.motion) : null;

  // Structures beyond a divided vessel or nerve: a dusky tint for lost blood supply, a bluish
  // one for blocked drainage, grey for nerves that no longer conduct.
  const TINT: Record<ConsequenceKind, THREE.Color> = { perfusion: new THREE.Color('#6a4d6e'), drainage: new THREE.Color('#3b4a8c'), conduction: new THREE.Color('#5a626e') };
  let affected = new Map<string, ConsequenceKind>();
  const tinted = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  const untint = () => {
    tinted.forEach((c, m) => m.color.copy(c));
    tinted.clear();
  };

  // ---- Instrument in hand ----
  let toolObj: THREE.Group | null = null;
  const setTool = (tool: string | null) => {
    if (toolObj) {
      group.remove(toolObj);
      disposeObject(toolObj);
      toolObj = null;
    }
    if (!tool || tool === 'camera') return;
    toolObj = buildInstrument(tool);
    toolObj.scale.setScalar(U);
    toolObj.visible = false;
    toolObj.traverse((o) => (o.renderOrder = 4));
    group.add(toolObj);
  };

  const scene: SimScene = {
    hitFor(structureId, mesh) {
      const e = p.entryOf(structureId);
      const name = e?.nameEn ?? String(mesh.userData.nameEn ?? structureId);
      const layer = e?.layer ?? String(mesh.userData.layer ?? '');
      const v = e ? vesselKind(e.nameEn, e.system) : null;
      const n = e ? nerveKind(e.nameEn, e.system) : null;
      const kind: HitKind = v ?? (n ? 'nerve' : WALL_LAYERS.has(layer) ? 'wall' : layer === 'skeleton' ? 'bone' : layer === 'organs' ? 'organ' : 'other');
      const box = e?.box;
      const calibre = box ? Math.min(box[3], box[4], box[5]) : undefined;
      return { structureId, name, kind, role: p.roles.get(structureId) ?? 'other', calibre, onIncision: false };
    },
    isOpen(point, mesh) {
      const bone = cutMeshes.get(mesh);
      if (bone === false && through) return true;
      return bone !== undefined && openAt(point, bone);
    },
    reachable(hits) {
      let wallEnd = -Infinity;
      if (through) {
        const first = hits.find((h) => cutMeshes.get(h.object) === false);
        if (first) {
          const limit = first.distance + 5 * U;
          for (const h of hits) if (cutMeshes.get(h.object) === false && h.distance <= limit) wallEnd = h.distance;
        }
      }
      return hits.filter((h) => h.distance > wallEnd && !zones.has(h.object) && !this.isOpen(h.point, h.object));
    },
    seeThroughWall() {
      through = true;
    },
    insideOpening(point) {
      return cuts.some((c) => !c.closed && lateral(point, c) < Math.max(c.r, 0.6 * U) + uniforms.uCutRim.value);
    },
    incise(points, normal, bone) {
      // The first soft-tissue incision on an open route becomes simulated tissue; later ones cut it.
      if (!bone && !through && points.length > 1) {
        if (!field) field = fieldFor(points, normal);
        field?.cut(points, normal);
      }
      const n = normal.clone().negate().normalize();
      let last = points[0];
      const pts = [last];
      for (const q of points) if (q.distanceTo(last) >= 0.8 * U) pts.push((last = q));
      if (pts.length === 1 && points.length > 1) pts.push(points[points.length - 1]);
      for (let i = 0; i + 1 < pts.length; i++) {
        const c: Cut = { a: pts[i].clone(), b: pts[i + 1].clone(), n, r: 0, target: (bone ? 0.4 : 0.3) * U, bone, closed: false };
        cuts.push(c);
      }
      if (cuts.length > MAX_CUTS) cuts.splice(0, cuts.length - MAX_CUTS);
      anims.push((dt) => {
        let moving = false;
        for (const c of cuts) {
          if (c.r < c.target) {
            c.r = Math.min(c.target, c.r + dt * 2 * U);
            moving = true;
          }
        }
        syncCuts();
        return moving;
      });
    },
    port(point, normal) {
      cuts.push({ a: point.clone(), b: point.clone(), n: normal.clone().negate().normalize(), r: 0.5 * U, target: 0.5 * U, bone: false, closed: false });
      if (cuts.length > MAX_CUTS) cuts.shift();
      syncCuts();
      place(buildPort(), point, normal.clone().normalize(), 0);
    },
    retract() {
      field?.retract(WINDOW_CM[p.route] ?? 2);
      const w = (WINDOW_CM[p.route] ?? 2) * U;
      // With simulated tissue at the wound, its retractors open the soft tissue; the shader opens only bone.
      for (const c of cuts) if (!c.closed && c.a.distanceTo(c.b) > 0 && (!field || c.bone)) c.target = Math.max(c.target, c.bone ? w * 0.8 : w);
      anims.push((dt) => {
        let moving = false;
        for (const c of cuts) {
          if (c.r < c.target) {
            c.r = Math.min(c.target, c.r + dt * 6 * U);
            moving = true;
          }
        }
        syncCuts();
        return moving;
      });
    },
    close() {
      field?.close();
      anims.push((dt) => {
        let moving = false;
        for (const c of cuts) {
          if (c.closed) continue;
          c.r = Math.max(0, c.r - dt * 8 * U);
          if (c.r === 0) c.closed = true;
          else moving = true;
        }
        syncCuts();
        return moving;
      });
      // Ports come out when the wounds close.
      for (const o of placed) if (o.userData.port) o.visible = false;
    },
    addBleed(bleed, point, normal) {
      const nrm = normal.clone().normalize();
      const pool = new THREE.Mesh(poolGeom, poolMat);
      const land = p.castDown(point.clone().addScaledVector(nrm, 0.3 * U));
      const at = land ?? { point: point.clone(), normal: nrm };
      pool.position.copy(at.point).addScaledVector(at.normal, 0.04 * U);
      pool.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), at.normal.clone().normalize());
      pool.scale.setScalar(0.001);
      pool.renderOrder = 2;
      group.add(pool);
      const side = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).projectOnPlane(nrm).normalize();
      // An arterial jet rises out of the wound against gravity (towards the surgeon of a supine patient).
      const jet = bleed.kind === 'artery' ? new THREE.Vector3(0, 0, 0.8).addScaledVector(nrm, 0.35).addScaledVector(side, 0.45).normalize() : nrm.clone();
      emitters.push({ bleed, point: point.clone().addScaledVector(nrm, 0.05 * U), normal: nrm, jet, pool, volume: 0, carry: 0 });
    },
    stopBleed() {
      // Emitters read bleed.stopped; nothing to do until the pool is suctioned.
    },
    nearestBleed(point, withinCm, preferVessel = false) {
      let best: number | null = null;
      let bestD = withinCm * U;
      for (const e of emitters) {
        if (e.bleed.stopped) continue;
        const raw = Math.min(e.point.distanceTo(point), e.pool.position.distanceTo(point));
        const d = preferVessel && e.bleed.kind === 'organ' ? raw * 3 : raw;
        if (d < bestD) {
          bestD = d;
          best = e.bleed.id;
        }
      }
      return best;
    },
    suction(point) {
      for (const e of emitters) if (e.pool.position.distanceTo(point) < 4 * U) e.volume *= 0.35;
      for (let i = 0; i < CAP; i++) {
        if (owner[i] < 0) continue;
        tmp.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        if (tmp.distanceTo(point) < 4 * U) life[i] = 0;
      }
    },
    clipAt(point, normal) {
      place(buildClip(), point, normal.clone().normalize(), 0.2 * U);
    },
    markDevice(point, normal, color) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 24), new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.3, emissive: color, emissiveIntensity: 0.25 }));
      place(m, point, normal.clone().normalize(), 0.1 * U);
    },
    glow(structureId, color) {
      const meshes = p.structureMeshes.get(structureId) ?? [];
      const mats = meshes.flatMap((m) => (Array.isArray(m.material) ? m.material : [m.material])) as THREE.MeshStandardMaterial[];
      const withEmissive = mats.filter((m) => m.emissive);
      if (!withEmissive.length) return;
      const prev = glowing.get(structureId);
      const saved = prev?.saved ?? withEmissive.map((m) => [m.emissive.clone(), m.emissiveIntensity] as [THREE.Color, number]);
      glowing.set(structureId, { mats: withEmissive, saved, t: 1.2, color: new THREE.Color(color) });
    },
    removeStructures(ids) {
      const lift = new THREE.Vector3(0, 8 * U, 0);
      // An organ taken out leaves the soft bodies: the rest settle back where they lay.
      organs.forEach((w, g) => ids.some((id) => w.organs.some((o) => o.structureId === id)) && dropOrgans(g));
      for (const id of ids) {
        for (const mesh of p.structureMeshes.get(id) ?? []) {
          const start = mesh.position.clone();
          const visible = mesh.visible;
          const local = mesh.parent ? mesh.parent.worldToLocal(mesh.getWorldPosition(new THREE.Vector3()).add(lift)).sub(mesh.parent.worldToLocal(mesh.getWorldPosition(new THREE.Vector3()))) : lift.clone();
          restoreMeshes.push(() => {
            mesh.position.copy(start);
            mesh.visible = visible;
          });
          let t = 0;
          anims.push((dt) => {
            t = Math.min(1, t + dt / 1.4);
            mesh.position.copy(start).addScaledVector(local, t * t);
            if (t >= 1) mesh.visible = false;
            return t < 1;
          });
        }
      }
    },
    setTool,
    moveTool(point, normal, camera) {
      if (!toolObj) return;
      if (!point || !normal) {
        toolObj.visible = false;
        return;
      }
      toolObj.visible = true;
      // Held from the viewer's side, tilted along the surface normal.
      const toCam = camera.position.clone().sub(point).normalize();
      const axis = normal.clone().normalize().multiplyScalar(0.55).add(toCam.multiplyScalar(0.45)).normalize();
      toolObj.position.copy(point).addScaledVector(normal, 0.05 * U);
      toolObj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    },
    tick(dt, pulse, arrested) {
      dt = Math.min(dt, 0.05);
      let moving = false;
      // Emit
      emitters.forEach((e, ei) => {
        const flow = bleedFlow(e.bleed, pulse, arrested);
        if (flow <= 0) return;
        moving = true;
        e.volume += flow * dt;
        const perMl = e.bleed.kind === 'artery' ? 110 : e.bleed.kind === 'vein' ? 45 : 14;
        e.carry += flow * dt * perMl;
        const n = Math.floor(e.carry);
        e.carry -= n;
        if (!n) return;
        const speed =
          e.bleed.kind === 'artery'
            ? (arrested ? 6 : 30 + 120 * pulse) * U * Math.min(1.6, Math.max(0.7, Math.sqrt(e.bleed.rate / 4)))
            : e.bleed.kind === 'vein'
              ? 6 * U
              : 3 * U;
        spawn(e, ei, Math.min(n, 240), speed);
      });
      // Move
      if (alive) {
        moving = true;
        for (let i = 0; i < CAP; i++) {
          if (owner[i] < 0) continue;
          life[i] -= dt;
          vel[i * 3 + 2] -= g * dt; // supine patient: the back (-Z) is down
          pos[i * 3] += vel[i * 3] * dt;
          pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
          pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          const src = emitters[owner[i]]?.point;
          const far = src ? (pos[i * 3] - src.x) ** 2 + (pos[i * 3 + 1] - src.y) ** 2 + (pos[i * 3 + 2] - src.z) ** 2 > MAX_TRAVEL2 : false;
          if (life[i] <= 0 || far || (vel[i * 3 + 2] < 0 && pos[i * 3 + 2] < floor[i])) {
            owner[i] = -1;
            alive--;
            pos[i * 3 + 1] = -1e6;
          }
        }
        (geom.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (geom.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      }
      // Pools grow with what has bled (area follows volume) and shrink under suction.
      for (const e of emitters) {
        const r = Math.min(7, 0.5 * Math.sqrt(e.volume)) * U;
        const cur = e.pool.scale.x;
        const next = cur + (Math.max(r, 0.001) - cur) * Math.min(1, dt * 3);
        if (Math.abs(next - cur) > 1e-4 * U) {
          e.pool.scale.setScalar(next);
          moving = true;
        }
      }
      // Animations
      for (let i = anims.length - 1; i >= 0; i--) {
        if (anims[i](dt)) moving = true;
        else anims.splice(i, 1);
      }
      tissueMoving = false;
      if (field) {
        const r = field.tick(dt);
        if (r.moving) moving = tissueMoving = true;
        if (r.tears.length) p.onTissue?.(r.tears);
      }
      organs.forEach((w) => {
        if (w.tick(dt)) moving = tissueMoving = true;
        const harm = w.injuries();
        if (harm.length) p.onOrgan?.(harm);
      });
      if (flowing?.tick(dt, pulse, arrested, (id) => glowing.has(id), (id) => affected.has(id))) moving = true;
      if (motion?.tick(dt, (id) => glowing.has(id))) moving = true;
      glowing.forEach((gw, id) => {
        gw.t -= dt;
        const k = Math.max(0, gw.t / 1.2);
        gw.mats.forEach((m, i) => {
          m.emissive.copy(gw.saved[i][0]).lerp(gw.color, k);
          m.emissiveIntensity = gw.saved[i][1] + k * 1.4;
        });
        if (gw.t <= 0) glowing.delete(id);
        else moving = true;
      });
      return moving;
    },
    checkpoint() {
      return {
        cuts: cuts.map((c) => ({ ...c, a: c.a.clone(), b: c.b.clone(), n: c.n.clone(), r: c.closed ? 0 : c.target })),
        placed: placed.map((o) => o.visible),
        emitters: emitters.map((e) => e.volume),
        removed: restoreMeshes.length,
        through,
        tissue: field ? field.snapshot() : null,
        organs: new Map([...organs].map(([g, w]) => [g, w.snapshot()])),
      };
    },
    rollback(cp, bleeds) {
      anims.length = 0;
      // Organs back first, before the structures taken out are put back where they were.
      organs.forEach((w, g) => {
        const snap = cp.organs.get(g);
        if (snap) w.restore(snap);
        else dropOrgans(g);
      });
      cuts.length = 0;
      for (const c of cp.cuts) cuts.push({ ...c, a: c.a.clone(), b: c.b.clone(), n: c.n.clone() });
      syncCuts();
      for (const o of placed.splice(cp.placed.length)) {
        group.remove(o);
        disposeObject(o);
      }
      placed.forEach((o, i) => (o.visible = cp.placed[i]));
      const keep = cp.emitters.length;
      for (const e of emitters.splice(keep)) group.remove(e.pool);
      for (let i = 0; i < CAP; i++) {
        if (owner[i] >= keep) {
          owner[i] = -1;
          alive--;
          pos[i * 3 + 1] = -1e6;
        }
      }
      (geom.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      emitters.forEach((e, i) => {
        e.volume = cp.emitters[i];
        e.bleed = bleeds.find((b) => b.id === e.bleed.id) ?? e.bleed;
      });
      for (const f of restoreMeshes.splice(cp.removed).reverse()) f();
      glowing.forEach((gw) => gw.mats.forEach((m, i) => {
        m.emissive.copy(gw.saved[i][0]);
        m.emissiveIntensity = gw.saved[i][1];
      }));
      // After the glows: their saved state may hold a pulse frame, this holds the original.
      flowing?.restore();
      motion?.restore();
      untint();
      glowing.clear();
      through = cp.through;
      if (cp.tissue && field) field.restore(cp.tissue);
      else if (!cp.tissue && field) {
        field.dispose();
        field = null;
        windows.length = 0;
        syncCuts();
      }
    },
    throughWall() {
      return through;
    },
    setAffected(next) {
      untint();
      affected = new Map(next);
      affected.forEach((kind, id) => {
        for (const mesh of p.structureMeshes.get(id) ?? [])
          for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
            if (!m.color || tinted.has(m)) continue;
            tinted.set(m, m.color.clone());
            m.color.lerp(TINT[kind], 0.65);
          }
      });
    },
    pickables() {
      return field ? field.meshes : [];
    },
    grab(point, by, touched) {
      if (!touched || touched.userData.tissuePatch) return field ? field.grab(point, by) : null;
      // Organs are reached through an opened wall only.
      if (!(field || through)) return null;
      const g = groupOf(touched);
      if (g < 0) return null;
      if (!organs.has(g)) {
        const made = makeGroup(g);
        if (!made) return null;
        organs.set(g, made);
      }
      const id = organs.get(g)!.grab(point, by, touched);
      return id === null ? null : ORGAN_GRIP + g * GROUP_SPAN + id;
    },
    moveGrab(id, point) {
      if (id >= ORGAN_GRIP) organs.get(Math.floor((id - ORGAN_GRIP) / GROUP_SPAN))?.moveGrip((id - ORGAN_GRIP) % GROUP_SPAN, point);
      else field?.moveGrip(id, point);
    },
    releaseGrab(id) {
      if (id >= ORGAN_GRIP) organs.get(Math.floor((id - ORGAN_GRIP) / GROUP_SPAN))?.release((id - ORGAN_GRIP) % GROUP_SPAN);
      else field?.release(id);
    },
    releaseAll() {
      field?.releaseAll();
      organs.forEach((w) => w.releaseAll());
    },
    tissue() {
      const organList = organStatus();
      if (field) return { layers: field.layers, ...field.stats(), held: field.held() + organsHeld(), organs: organList };
      if (organs.size) return { layers: [], held: organsHeld(), planes: 0, torn: 0, sutures: 0, maxStrain: 0, organs: organList };
      return null;
    },
    tissueMoving() {
      return tissueMoving;
    },
    bleedAt(id) {
      const e = emitters.find((x) => x.bleed.id === id);
      return e ? { point: e.point.clone(), normal: e.normal.clone() } : null;
    },
    dispose() {
      motion?.restore();
      dropOrgans();
      field?.dispose();
      field = null;
      windows.length = 0;
      undo.forEach((f) => f());
      restoreMeshes.forEach((f) => f());
      glowing.forEach((gw) => gw.mats.forEach((m, i) => {
        m.emissive.copy(gw.saved[i][0]);
        m.emissiveIntensity = gw.saved[i][1];
      }));
      setTool(null);
      for (const o of placed) disposeObject(o);
      for (const e of emitters) group.remove(e.pool);
      poolGeom.dispose();
      poolMat.dispose();
      geom.dispose();
      dropMat.dispose();
      tex.dispose();
      p.root.remove(group);
    },
  };
  // Ports are marked so closing can take them out.
  const portFn = scene.port;
  scene.port = (point, normal) => {
    portFn(point, normal);
    placed[placed.length - 1].userData.port = true;
  };
  return scene;
}
