// Signal spread over the atlas meshes: nerve impulses from a stimulated nerve, arterial flow
// away from the heart and venous return towards it. This file reads the three.js meshes into
// plain arrays; the tracing itself is in signalCore.ts, so it can also run in a Web Worker.

import * as THREE from 'three';
import { computeSignal, nerveKind, sympathetic, vesselKind, type SignalInput, type SignalMode, type SignalResult, type Vec3 } from './signalCore';

export { nerveIdentity, nerveKind, vesselKind, type SignalMode } from './signalCore';

export interface SignalPart {
  id: string;
  name: string;
  system: string;
  mesh: THREE.Mesh;
}

export interface SignalRequest {
  mode: SignalMode;
  /** Nerve mode: the stimulated structure. */
  stimulusId?: string | null;
  /** An injured nerve or occluded vessel: nothing passes through it. */
  blockId?: string | null;
  /** Where to start vessel flow when no vessel touches the heart in the loaded model. */
  heartPoint?: THREE.Vector3 | null;
}

export interface SignalField {
  /** Per mesh: distance + 1 along the surface for each vertex; 0 where the signal never arrives. */
  values: Map<THREE.Mesh, Float32Array>;
  reachedIds: Set<string>;
  /** Reached without the block, cut off by it. */
  cutOffIds: Set<string>;
  maxDistance: number;
}

/** Anchor structures are sampled to at most this many points each. */
const ANCHOR_POINTS = 20000;

function worldPositions(mesh: THREE.Mesh, step = 1): Float32Array {
  mesh.updateWorldMatrix(true, false);
  const attr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  const e = mesh.matrixWorld.elements;
  const out = new Float32Array(Math.ceil(attr.count / step) * 3);
  for (let i = 0, o = 0; i < attr.count; i += step, o += 3) {
    // getX/Y/Z undo the attribute's quantisation.
    const x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i);
    const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    out[o] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    out[o + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    out[o + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
  }
  return out;
}

const indexCopy = (g: THREE.BufferGeometry | undefined) => {
  const a = g?.getIndex()?.array;
  return a instanceof Uint16Array || a instanceof Uint32Array ? a.slice() : a ? Uint32Array.from(a) : null;
};
const centreOf = (o: THREE.Object3D): Vec3 => {
  const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  return [c.x, c.y, c.z];
};

/**
 * Picks the structures that take part and copies their geometry into plain arrays (new
 * copies, safe to transfer to a worker). `meshes` matches `input.parts` by position.
 */
export function signalInput(all: SignalPart[], req: SignalRequest): { input: SignalInput; meshes: THREE.Mesh[] } {
  const kindOf = (p: SignalPart) => (req.mode === 'nerve' ? nerveKind(p.name, p.system) : vesselKind(p.name, p.system));
  const want = req.mode === 'nerve' ? 'peripheral' : req.mode;
  const anchorKind = req.mode === 'nerve' ? 'cns' : 'heart';
  const stimulus = all.find((p) => p.id === req.stimulusId);
  // The sympathetic chain touches most spinal nerves; it takes part only when stimulated itself.
  const keepSympathetic = Boolean(stimulus && sympathetic(stimulus.name));
  const parts = all.filter((p) => kindOf(p) === want && (req.mode !== 'nerve' || keepSympathetic || !sympathetic(p.name)));
  const anchorMeshes = all.filter((p) => kindOf(p) === anchorKind).map((p) => p.mesh);

  let heartAt: Vec3 | null = null;
  if (req.mode !== 'nerve') {
    if (anchorMeshes.length) {
      const heart = new THREE.Box3();
      anchorMeshes.forEach((a) => heart.expandByObject(a));
      const c = heart.getCenter(new THREE.Vector3());
      heartAt = [c.x, c.y, c.z];
    } else if (req.heartPoint) heartAt = [req.heartPoint.x, req.heartPoint.y, req.heartPoint.z];
  }
  return {
    meshes: parts.map((p) => p.mesh),
    input: {
      parts: parts.map((p) => ({
        id: p.id,
        name: p.name,
        pos: worldPositions(p.mesh),
        index: indexCopy(p.mesh.geometry),
        lowIndex: indexCopy(p.mesh.userData.lowGeometry as THREE.BufferGeometry | undefined),
        centre: centreOf(p.mesh),
      })),
      anchors: anchorMeshes.map((a) => worldPositions(a, Math.max(1, Math.floor(a.geometry.getAttribute('position').count / ANCHOR_POINTS)))),
      heartAt,
    },
  };
}

/** Puts a trace's per-part results back on the meshes they came from. */
export function toSignalField(meshes: THREE.Mesh[], r: SignalResult): SignalField {
  const values = new Map<THREE.Mesh, Float32Array>();
  r.values.forEach((v, i) => v && values.set(meshes[i], v));
  return { values, reachedIds: new Set(r.reachedIds), cutOffIds: new Set(r.cutOffIds), maxDistance: r.maxDistance };
}

/**
 * Builds the signal for one request on this thread. Nerve mode: from the middle of the
 * stimulated nerve distally into all its branches and proximally along its own path to the
 * brain or spinal cord, never back down sibling nerves. Vessel modes: from where the vessels
 * meet the heart.
 */
export function buildSignalField(all: SignalPart[], req: SignalRequest, link: number): SignalField | null {
  const { input, meshes } = signalInput(all, req);
  const r = computeSignal(input, req, link);
  return r ? toSignalField(meshes, r) : null;
}
