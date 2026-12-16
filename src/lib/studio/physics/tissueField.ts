// The simulated tissue at a wound: the real atlas surfaces of the body wall around the first
// incision (skin, subcutaneous tissue, fascia, muscle) taken out as soft sheets, solved together
// and drawn in their place. Cuts split them along the stroke, wounds open by the tissue's own
// tension, retractor blades and hands hold the edges, sutures draw them together, and the cut
// faces of each layer show along the wound.
//
// The solving (tissueCore.ts) runs in a worker where one can start, so the operating view keeps
// drawing while it works; this side collects the atlas surfaces, sends what the surgeon does, and
// draws each frame that comes back. Without a worker it runs on this thread, answering at once.
// Approximate model: see materials.ts for what is estimated and what is sourced.

import * as THREE from 'three';
import { TISSUE_MATERIALS, type TissueKind } from './materials';
import { coreRegion, type CoreFrame, type CoreGroup, type CoreInput, type CoreStats, type V3 } from './tissueCore';
import { createTissueHost, type TissueCmd, type TissueReply } from './tissueHost';
import { tissueWorkerFailed } from './tissueWorkerClient';
import type { Grip, TearEvent } from './xpbd';

const v3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];

export interface FieldSurface {
  structureId: string;
  nameEn: string;
  layer: string;
  mesh: THREE.Mesh;
  /** Index box [cx, cy, cz, sx, sy, sz] (cm), for the structure's long axis. */
  box?: number[];
}

export interface FieldLayer {
  structureId: string;
  nameEn: string;
  kind: TissueKind;
}

export interface TissueField {
  /** Empty until the tissue is built (at once on this thread; a moment later in a worker). */
  readonly layers: FieldLayer[];
  /** Surfaces a pointer can touch (the simulated sheets). */
  readonly meshes: THREE.Mesh[];
  /** Lateral reach of the simulated patch around the first incision (model units). */
  readonly radius: number;
  contains(point: THREE.Vector3): boolean;
  /** Vertices split: known at once on this thread; 0 from a worker, which answers later. */
  cut(points: THREE.Vector3[], outward: THREE.Vector3): number;
  /** A grip id; from a worker it may turn out to hold nothing, and then moving it does nothing. */
  grab(point: THREE.Vector3, by: Grip['by']): number | null;
  moveGrip(id: number, point: THREE.Vector3): void;
  release(id: number): void;
  releaseAll(): void;
  /** Hands or instruments holding tissue. */
  held(): number;
  /** Retractor blades on both edges of the wound, opened to `widthCm`. */
  retract(widthCm: number): void;
  /** Takes the retractors out and sutures the wound edges together. */
  close(): void;
  tick(dt: number): { moving: boolean; tears: TearEvent[] };
  stats(): CoreStats;
  snapshot(): FieldSnapshot;
  restore(s: FieldSnapshot): void;
  dispose(): void;
}

/** An undo point: the tissue itself is kept where it is solved, under this number. */
export interface FieldSnapshot {
  token: number;
}

/** The part of a Worker the field uses (a fake one in tests). */
export type TissueWorkerLike = Pick<Worker, 'postMessage' | 'addEventListener' | 'terminate'>;

interface Drawn {
  mesh: THREE.Mesh;
  faces: THREE.Mesh;
}

/**
 * Builds the wound's tissue from the body-wall surfaces around the first incision.
 * Returns null when no wall surface lies near it. In a worker, the layers may still turn out
 * too small to simulate: then `onEmpty` is called and the field draws nothing.
 */
export function createTissueField(p: {
  surfaces: FieldSurface[];
  path: THREE.Vector3[];
  outward: THREE.Vector3;
  unitsPerCm: number;
  radiusCm: number;
  depthCm: number;
  parent: THREE.Object3D;
  /** Starts a worker for the solving; without one (or if it returns null) it runs on this thread. */
  worker?: () => TissueWorkerLike | null;
  /** The tissue is built and drawn (called before this returns when it runs on this thread). */
  onReady?: (field: TissueField) => void;
  /** Built in a worker, no layer was large enough to simulate. */
  onEmpty?: () => void;
}): TissueField | null {
  const U = p.unitsPerCm;
  const R = p.radiusCm * U;
  const box = new THREE.Box3().setFromPoints(p.path).expandByScalar(R + p.depthCm * U);
  const groups: CoreGroup[] = [];
  const colors: THREE.Color[] = [];

  // Skin and fascia come in regional pieces: each layer's pieces are joined into one sheet
  // (their shared borders welded). Each muscle stays its own sheet, with its own fibres.
  const byLayer = new Map<string, FieldSurface[]>();
  for (const s of p.surfaces) {
    const k = s.layer === 'muscles' ? `m:${s.nameEn}` : `l:${s.layer}`;
    const l = byLayer.get(k);
    if (l) l.push(s);
    else byLayer.set(k, [s]);
  }
  for (const members of byLayer.values()) {
    let s: FieldSurface | null = null;
    let nearest = Infinity;
    // The pieces near the incision, then their vertices in world coordinates, written straight into
    // the arrays sent to the solver (this part runs on the page's thread, at the first incision).
    const near: Array<{ mesh: THREE.Mesh; attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; index: THREE.BufferAttribute | null }> = [];
    for (const m of members) {
      const mesh = m.mesh;
      if (!mesh.visible) continue;
      const geom = (mesh.userData.fullGeometry as THREE.BufferGeometry | undefined) ?? mesh.geometry;
      const attr = geom.getAttribute('position');
      if (!attr) continue;
      mesh.updateWorldMatrix(true, false);
      if (!geom.boundingBox) geom.computeBoundingBox();
      const wb = geom.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
      if (!wb.intersectsBox(box)) continue;
      // The piece nearest the middle of the incision names the sheet.
      const d = wb.distanceToPoint(p.path[0]);
      if (d < nearest) {
        nearest = d;
        s = m;
      }
      near.push({ mesh, attr, index: geom.getIndex() });
    }
    if (!s || !near.length) continue;
    const pos = new Float32Array(near.reduce((a, n) => a + n.attr.count * 3, 0));
    const idx = new Uint32Array(near.reduce((a, n) => a + (n.index ? n.index.count : n.attr.count), 0));
    let pv = 0;
    let pi = 0;
    for (const { mesh, attr, index } of near) {
      const base = pv / 3;
      // As Vector3.applyMatrix4, without an object per vertex.
      const e = mesh.matrixWorld.elements;
      for (let i = 0; i < attr.count; i++) {
        const x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i);
        const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
        pos[pv++] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
        pos[pv++] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
        pos[pv++] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      }
      if (index) for (let i = 0; i < index.count; i++) idx[pi++] = base + index.getX(i);
      else for (let i = 0; i < attr.count; i++) idx[pi++] = base + i;
    }
    if (!idx.length) continue;
    groups.push({ structureId: s.structureId, nameEn: s.nameEn, layer: s.layer, box: s.box, pos, idx });
    const src = (Array.isArray(s.mesh.material) ? s.mesh.material[0] : s.mesh.material) as THREE.MeshStandardMaterial;
    colors.push(src.color?.clone() ?? new THREE.Color('#d8a48f'));
  }
  if (!groups.length) return null;

  const path = p.path.map(v3);
  const outward = v3(p.outward);
  const region = coreRegion(path, outward, U, p.depthCm);
  const input: CoreInput = { groups, path, outward, unitsPerCm: U, radiusCm: p.radiusCm, depthCm: p.depthCm };

  const group = new THREE.Group();
  group.name = 'simulated-tissue';
  p.parent.add(group);
  // Sutures drawn as thread between the stitched points.
  const threadGeom = new THREE.BufferGeometry();
  const thread = new THREE.LineSegments(threadGeom, new THREE.LineBasicMaterial({ color: '#3b82f6' }));
  thread.renderOrder = 5;
  group.add(thread);

  let layers: FieldLayer[] = [];
  let drawn: Drawn[] = [];
  let meshes: THREE.Mesh[] = [];
  let ready = false;
  let dead = false;
  // createTissueField has returned the field: an empty result is reported through onEmpty from then on.
  let returned = false;
  let held = 0;
  let stats: CoreStats = { planes: 0, torn: 0, sutures: 0, maxStrain: 0 };
  let moving = false;
  const tears: TearEvent[] = [];
  let lastCut = 0;
  let lastGrab: { id: number; ok: boolean } | null = null;
  // One tick at a time in the worker; frame time that passes meanwhile is added to the next.
  let ticking = false;
  let owed = 0;
  let nextGrip = 1;
  let nextToken = 1;

  /**
   * Fills a geometry's position (and optional index) buffers in place, growing them only when too
   * small: replacing a buffer every frame would leave the old GPU buffers behind until disposal.
   */
  const fill = (g: THREE.BufferGeometry, count: number, write: (p: Float32Array) => void, indexCount = 0, writeIndex?: (ix: Uint32Array) => void) => {
    let pos = g.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos || pos.count < count) {
      g.dispose();
      pos = new THREE.BufferAttribute(new Float32Array(Math.max(count, 16) * 2 * 3), 3);
      pos.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', pos);
      if (writeIndex) {
        const ix = new THREE.BufferAttribute(new Uint32Array(Math.max(indexCount, 24) * 2), 1);
        ix.setUsage(THREE.DynamicDrawUsage);
        g.setIndex(ix);
      }
    }
    write(pos.array as Float32Array);
    pos.needsUpdate = true;
    if (writeIndex) {
      const ix = g.getIndex()!;
      writeIndex(ix.array as Uint32Array);
      ix.needsUpdate = true;
      g.setDrawRange(0, indexCount);
    } else g.setDrawRange(0, count);
  };

  const apply = (f: CoreFrame) => {
    f.sheets.forEach((sf, k) => {
      const d = drawn[k];
      if (!d) return;
      const g = d.mesh.geometry;
      if (sf.tris) {
        // The surface changed (cut, tear or undo): new buffers, the old ones freed on the GPU.
        g.dispose();
        g.setAttribute('position', new THREE.BufferAttribute(sf.pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(sf.nrm, 3));
        g.setAttribute('color', new THREE.BufferAttribute(sf.col, 3));
        g.setIndex(new THREE.BufferAttribute(sf.tris, 1));
      } else {
        for (const [name, arr] of [['position', sf.pos], ['normal', sf.nrm], ['color', sf.col]] as const) {
          const a = g.getAttribute(name) as THREE.BufferAttribute;
          (a.array as Float32Array).set(arr);
          a.needsUpdate = true;
        }
      }
      g.computeBoundingSphere();
      const fg = d.faces.geometry;
      fill(fg, sf.facePos.length / 3, (fp) => fp.set(sf.facePos), sf.faceIdx.length, (fi) => fi.set(sf.faceIdx));
      fg.computeVertexNormals();
      fg.computeBoundingSphere();
    });
    fill(threadGeom, f.thread.length / 3, (tp) => tp.set(f.thread));
    threadGeom.computeBoundingSphere();
  };

  const remove = () => {
    p.parent.remove(group);
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((x) => x.dispose());
    });
  };

  let worker: TissueWorkerLike | null = null;
  let send: (cmd: TissueCmd) => void = () => {};
  // What was sent before the tissue was built: replayed on this thread if the worker fails to load.
  const early: TissueCmd[] = [];

  const onReply = (r: TissueReply) => {
    if (dead) return;
    switch (r.t) {
      case 'ready': {
        layers = r.layers.map((l) => ({ structureId: l.structureId, nameEn: l.nameEn, kind: l.kind }));
        drawn = r.layers.map((l) => {
          const mat = new THREE.MeshStandardMaterial({ color: colors[l.group], roughness: 0.55, metalness: 0, side: THREE.DoubleSide, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1 });
          const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
          mesh.userData = { structureId: l.structureId, nameEn: l.nameEn, layer: l.layer, tissuePatch: true };
          mesh.renderOrder = 1;
          const faces = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: TISSUE_MATERIALS[l.kind].cutColor, roughness: 0.7, metalness: 0, side: THREE.DoubleSide }));
          faces.userData = { ...mesh.userData };
          group.add(mesh, faces);
          return { mesh, faces };
        });
        meshes = drawn.flatMap((d) => [d.mesh, d.faces]);
        apply(r.frame);
        ready = true;
        early.length = 0;
        p.onReady?.(field);
        return;
      }
      case 'empty':
        dead = true;
        worker?.terminate();
        remove();
        if (returned) p.onEmpty?.();
        return;
      case 'state':
        held = r.held;
        stats = r.stats;
        if (r.of === 'tick') {
          ticking = false;
          moving = r.moving;
        }
        tears.push(...r.tears);
        if (r.frame) apply(r.frame);
        if (r.cut !== undefined) lastCut = r.cut;
        if (r.grabbed) lastGrab = r.grabbed;
        return;
      case 'error':
        if (r.of === 'tick') ticking = false;
        console.error('Simulated tissue:', r.message);
        return;
    }
  };

  const onThisThread = () => {
    const host = createTissueHost(onReply);
    send = (cmd) => host.handle(cmd);
  };

  const field: TissueField = {
    get layers() {
      return layers;
    },
    get meshes() {
      return meshes;
    },
    radius: R,
    contains(point) {
      return region.lateral(point.x, point.y, point.z) < R - 0.8 * U;
    },
    cut(points, normal) {
      if (dead) return 0;
      lastCut = 0;
      send({ t: 'cut', points: points.map(v3), outward: v3(normal) });
      return lastCut;
    },
    grab(point, by) {
      if (dead || !ready) return null;
      const id = nextGrip++;
      lastGrab = null;
      send({ t: 'grab', id, point: v3(point), by });
      // On this thread the answer is already here; from a worker the id is used until it answers.
      if (lastGrab) return (lastGrab as { ok: boolean }).ok ? id : null;
      return id;
    },
    moveGrip(id, point) {
      if (!dead) send({ t: 'move', id, point: v3(point) });
    },
    release(id) {
      if (!dead) send({ t: 'release', id });
    },
    releaseAll() {
      if (!dead) send({ t: 'releaseAll' });
    },
    held() {
      return held;
    },
    retract(widthCm) {
      if (!dead) send({ t: 'retract', widthCm });
    },
    close() {
      if (!dead) send({ t: 'close' });
    },
    tick(dt) {
      if (dead || !ready) return { moving: false, tears: tears.splice(0) };
      if (ticking) owed += dt;
      else {
        ticking = true;
        const step = owed + dt;
        owed = 0;
        send({ t: 'tick', dt: step });
      }
      return { moving, tears: tears.splice(0) };
    },
    stats() {
      return stats;
    },
    snapshot() {
      const s: FieldSnapshot = { token: nextToken++ };
      if (!dead) send({ t: 'snap', token: s.token });
      drops?.register(s, s.token);
      return s;
    },
    restore(s) {
      if (!dead) send({ t: 'restore', token: s.token });
    },
    dispose() {
      dead = true;
      worker?.terminate();
      remove();
    },
  };

  // An undo point no longer referenced (history trimmed or the session closed) is let go where it is kept.
  const drops = typeof FinalizationRegistry === 'undefined' ? null : new FinalizationRegistry<number>((token) => {
    if (!dead) send({ t: 'drop', token });
  });

  worker = p.worker?.() ?? null;
  if (worker) {
    const w = worker;
    send = (cmd) => {
      if (!ready) early.push(cmd);
      w.postMessage(cmd);
    };
    w.addEventListener('message', (e: MessageEvent<TissueReply>) => onReply(e.data));
    w.addEventListener('error', (e: ErrorEvent) => {
      e.preventDefault();
      w.terminate();
      tissueWorkerFailed();
      if (dead) return;
      if (!ready) {
        // It never started: build the tissue on this thread instead, with everything asked of it so far.
        worker = null;
        const replay = early.splice(0);
        onThisThread();
        replay.forEach((cmd) => send(cmd));
        return;
      }
      console.error('Simulated tissue: the worker stopped', e.message);
      dead = true;
    });
  } else onThisThread();

  send({ t: 'init', input });
  // On this thread the answer is already here: no layer was large enough to simulate.
  if (dead) return null;
  returned = true;
  return field;
}
