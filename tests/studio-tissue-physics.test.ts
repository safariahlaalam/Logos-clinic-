import { describe, expect, it } from 'vitest';
import { TISSUE_MATERIALS, tissueFor } from '@/lib/studio/physics/materials';
import { extractPatch, woundRegion } from '@/lib/studio/physics/patch';
import { Sheet, TissueWorld } from '@/lib/studio/physics/xpbd';

type V3 = [number, number, number];
const CM = 1; // 1 unit = 1 cm in these tests

/** A flat square of tissue in the x–y plane facing +z, size cm, n cells a side, rim pinned. */
function square(size: number, n: number, z = 0) {
  const pos: number[] = [], nrm: number[] = [], pin: boolean[] = [], tri: number[] = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      pos.push((i / n - 0.5) * size, (j / n - 0.5) * size, z);
      nrm.push(0, 0, 1);
      pin.push(i === 0 || j === 0 || i === n || j === n);
    }
  const id = (i: number, j: number) => j * (n + 1) + i;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) tri.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
  return { positions: pos, triangles: tri, normals: nrm, pinned: pin };
}

const skinSheet = (axis: V3 | null = [1, 0, 0]) => new Sheet({ ...square(10, 24), material: TISSUE_MATERIALS.skin, axis, structureId: 'skin' }, CM);

/** Widest separation across a cut at its middle, measured on the sheet's wound edges. */
function gape(s: Sheet, across: 0 | 1) {
  const edges = s.woundEdges();
  let lo = Infinity, hi = -Infinity;
  for (const [a, b] of edges)
    for (const v of [a, b]) {
      const along = s.x[v * 3 + (1 - across)];
      if (Math.abs(along) > 1) continue;
      lo = Math.min(lo, s.x[v * 3 + across]);
      hi = Math.max(hi, s.x[v * 3 + across]);
    }
  return hi - lo;
}

function settle(w: TissueWorld, sec: number) {
  for (let t = 0; t < sec * 60; t++) w.advance(1 / 60);
}

describe('soft-tissue solver', () => {
  it('gives every tissue its own behaviour, with provenance', () => {
    const kinds = Object.values(TISSUE_MATERIALS);
    expect(new Set(kinds.map((m) => `${m.stretchAlong}/${m.retractAlong}/${m.tearStrain}`)).size).toBe(kinds.length);
    for (const m of kinds) expect(m.provenance.behaviour.status).not.toBe('missing');
    expect(TISSUE_MATERIALS.skin.provenance.literature.length).toBeGreaterThan(0);
    expect(TISSUE_MATERIALS.tendon.tearStrain).toBeLessThan(TISSUE_MATERIALS.skin.tearStrain);
    expect(tissueFor('skin', 'Skin')).toBe('skin');
    expect(tissueFor('muscles', 'Rectus abdominis')).toBe('muscle');
    expect(tissueFor('muscles', 'Calcaneal tendon')).toBe('tendon');
    expect(tissueFor('deep_fascia', 'Fascia lata')).toBe('fascia');
  });

  it('an intact sheet under resting tension stays where it is', () => {
    const w = new TissueWorld(CM);
    const s = skinSheet();
    w.add(s);
    const before = Float64Array.from(s.x);
    settle(w, 2);
    let moved = 0;
    for (let i = 0; i < before.length; i++) moved = Math.max(moved, Math.abs(s.x[i] - before[i]));
    expect(moved).toBeLessThan(0.05);
    expect(s.validate()).toEqual([]);
  });

  it('cutting separates the surface along the path and the wound opens by itself', () => {
    const w = new TissueWorld(CM);
    const s = skinSheet();
    w.add(s);
    const n0 = s.n;
    expect(s.woundEdges()).toHaveLength(0); // remembered until the triangles change
    const split = w.cut([[0, -3, 0], [0, 3, 0]], [0, 0, 1], 0.25);
    expect(split).toBeGreaterThan(10);
    expect(s.n).toBe(n0 + split);
    expect(s.validate()).toEqual([]);
    expect(s.woundEdges().length).toBeGreaterThan(20);
    expect(gape(s, 0)).toBeLessThan(0.01);
    settle(w, 2);
    // A cut across the lines of tension gapes.
    expect(gape(s, 0)).toBeGreaterThan(0.3);
    expect(s.validate()).toEqual([]);
    for (const v of s.x) expect(Number.isFinite(v)).toBe(true);
  });

  it('a cut passing between the vertices of a coarse sheet leaves nothing joining its two sides', () => {
    const w = new TissueWorld(CM);
    // 0.8 cm cells, cut 0.4 cm from the nearest column of vertices: none lies within the cut's half-width.
    const s = new Sheet({ ...square(8, 10), material: TISSUE_MATERIALS.skin, axis: null, structureId: 'skin' }, CM);
    w.add(s);
    expect(w.cut([[0.4, -2.5, 0], [0.4, 2.5, 0]], [0, 0, 1], 0.22)).toBeGreaterThan(0);
    expect(s.validate()).toEqual([]);
    // Along the cut, no vertex is shared by triangles lying on opposite sides of it.
    const sides = new Map<number, Set<number>>();
    for (let t = 0; t < s.tris.length; t += 3) {
      const v = [0, 1, 2].map((k) => s.tris[t + k]);
      const cx = v.reduce((a, i) => a + s.x[i * 3], 0) / 3;
      const cy = v.reduce((a, i) => a + s.x[i * 3 + 1], 0) / 3;
      if (Math.abs(cy) > 2) continue;
      for (const i of v) {
        const set = sides.get(i) ?? new Set<number>();
        set.add(Math.sign(cx - 0.4));
        sides.set(i, set);
      }
    }
    expect([...sides.values()].filter((set) => set.size > 1)).toEqual([]);
  });

  it('opens wider across the tension lines than along them (Langer)', () => {
    const across = new TissueWorld(CM);
    const a = skinSheet([1, 0, 0]);
    across.add(a);
    across.cut([[0, -3, 0], [0, 3, 0]], [0, 0, 1], 0.25);
    settle(across, 2);
    const along = new TissueWorld(CM);
    const b = skinSheet([1, 0, 0]);
    along.add(b);
    along.cut([[-3, 0, 0], [3, 0, 0]], [0, 0, 1], 0.25);
    settle(along, 2);
    expect(gape(a, 0)).toBeGreaterThan(gape(b, 1) * 1.5);
  });

  it('follows the cutting path, not a fixed shape: a curved path splits along the curve', () => {
    const w = new TissueWorld(CM);
    const s = skinSheet();
    w.add(s);
    const arc: V3[] = Array.from({ length: 9 }, (_, i) => {
      const t = (i / 8) * Math.PI;
      return [Math.cos(t) * 3, Math.sin(t) * 3 - 1.5, 0];
    });
    w.cut(arc, [0, 0, 1], 0.25);
    for (const [a] of s.woundEdges()) {
      const r = Math.hypot(s.x[a * 3], s.x[a * 3 + 1] + 1.5);
      expect(Math.abs(r - 3)).toBeLessThan(0.5);
    }
  });

  it('survives repeated and crossing cuts', () => {
    const w = new TissueWorld(CM);
    const s = skinSheet();
    w.add(s);
    w.cut([[0, -3, 0], [0, 3, 0]], [0, 0, 1], 0.25);
    settle(w, 0.5);
    w.cut([[-3, 0, 0], [3, 0, 0]], [0, 0, 1], 0.25);
    settle(w, 0.5);
    w.cut([[-2, -2, 0], [2, 2, 0]], [0, 0, 1], 0.25);
    settle(w, 1);
    expect(s.validate()).toEqual([]);
    for (const v of s.x) expect(Number.isFinite(v)).toBe(true);
    // Nothing flies off: every vertex stays near the patch.
    for (let i = 0; i < s.n; i++) expect(Math.abs(s.x[i * 3 + 2])).toBeLessThan(3);
  });

  it('a retractor holds the wound open; released, the tissue recoils', () => {
    const w = new TissueWorld(CM);
    const s = skinSheet();
    w.add(s);
    w.cut([[0, -3, 0], [0, 3, 0]], [0, 0, 1], 0.25);
    settle(w, 1);
    const natural = gape(s, 0);
    // Each blade engages its own edge of the wound.
    const left = w.grab([-1, 0, 0], 0.85, 'retractor', { only: (_, v) => s.x[v * 3] < 0 })!;
    const right = w.grab([1, 0, 0], 0.85, 'retractor', { only: (_, v) => s.x[v * 3] > 0 })!;
    expect(left && right).toBeTruthy();
    w.moveGrip(left.id, [-2.2, 0, 0.3]);
    w.moveGrip(right.id, [2.2, 0, 0.3]);
    settle(w, 1.5);
    const held = gape(s, 0);
    expect(held).toBeGreaterThan(natural + 1.5);
    settle(w, 1);
    expect(Math.abs(gape(s, 0) - held)).toBeLessThan(0.2); // stays while held
    w.release(left.id);
    w.release(right.id);
    settle(w, 3);
    expect(gape(s, 0)).toBeLessThan(held - 1);
    expect(Math.abs(gape(s, 0) - natural)).toBeLessThan(0.3);
    expect(s.validate()).toEqual([]);
  });

  it('different tissues answer the same pull differently', () => {
    const pull = (kind: 'skin' | 'fat' | 'tendon') => {
      const w = new TissueWorld(CM);
      const s = new Sheet({ ...square(10, 20), material: TISSUE_MATERIALS[kind], axis: [1, 0, 0], structureId: kind }, CM);
      w.add(s);
      const g = w.grab([0, 0, 0], 0.6, 'instrument', { slipStrain: 50 })!;
      w.moveGrip(g.id, [0, 0, 1.2]);
      settle(w, 1);
      return s.strain();
    };
    const fat = pull('fat'), skin = pull('skin'), tendon = pull('tendon');
    expect(new Set([fat.toFixed(3), skin.toFixed(3), tendon.toFixed(3)]).size).toBe(3);
  });

  it('too much traction tears tissue, and the tear is reported', () => {
    const w = new TissueWorld(CM);
    const s = new Sheet({ ...square(6, 16), material: TISSUE_MATERIALS.fat, axis: null, structureId: 'fat' }, CM);
    w.add(s);
    const g = w.grab([0, 0, 0], 0.5, 'hand', { slipStrain: 100 })!;
    const tears = [];
    for (let k = 1; k <= 40; k++) {
      w.moveGrip(g.id, [0, 0, k * 0.4]);
      tears.push(...w.advance(1 / 30).tears);
    }
    expect(tears.some((t) => t.kind === 'tissue' && t.structureId === 'fat')).toBe(true);
    expect(s.validate()).toEqual([]);
  });

  it('a grip slips when pulled beyond its hold', () => {
    const w = new TissueWorld(CM);
    const s = new Sheet({ ...square(6, 12), material: TISSUE_MATERIALS.skin, axis: [1, 0, 0], structureId: 't' }, CM);
    w.add(s);
    const g = w.grab([0, 0, 0], 0.5, 'hand', { slipStrain: 0.3 })!;
    w.moveGrip(g.id, [0, 0, 20]);
    settle(w, 1);
    expect(w.grips.has(g.id)).toBe(false);
  });

  it('pulling one layer off the next opens the plane between them without cutting either', () => {
    const w = new TissueWorld(CM);
    const top = w.add(new Sheet({ ...square(8, 16, 0), material: TISSUE_MATERIALS.skin, axis: [1, 0, 0], structureId: 'skin' }, CM));
    const deep = w.add(new Sheet({ ...square(8, 16, -0.5), material: TISSUE_MATERIALS.fascia, axis: [0, 1, 0], structureId: 'fascia' }, CM));
    w.attach(top, deep, 1);
    const g = w.grab([0, 0, 0.1], 0.8, 'hand', { slipStrain: 100, layers: [top] })!;
    w.moveGrip(g.id, [0, 0, 2.5]);
    const events = [];
    for (let k = 0; k < 90; k++) events.push(...w.advance(1 / 60).tears);
    expect(w.openedPlanes()).toBeGreaterThan(0);
    expect(events.some((e) => e.kind === 'plane')).toBe(true);
    expect(w.sheets[deep].woundEdges().length).toBe(0); // the deeper layer is not cut
  });

  it('two hands pulling wound edges apart at once stay stable', () => {
    const w = new TissueWorld(CM);
    const s = skinSheet();
    w.add(s);
    w.cut([[0, -3, 0], [0, 3, 0]], [0, 0, 1], 0.25);
    const a = w.grab([-0.3, 1, 0], 0.5, 'hand')!;
    const b = w.grab([0.3, -1, 0], 0.5, 'hand')!;
    for (let k = 1; k <= 30; k++) {
      w.moveGrip(a.id, [-0.3 - k * 0.05, 1, k * 0.02]);
      w.moveGrip(b.id, [0.3 + k * 0.05, -1, k * 0.02]);
      w.advance(1 / 60);
    }
    expect(s.validate()).toEqual([]);
    for (const v of s.x) expect(Number.isFinite(v)).toBe(true);
    // No explosion: stretch stays bounded (short overload peaks are allowed; sustained ones tear).
    expect(s.strain()).toBeLessThan(2);
  });

  it('tissue cannot be pushed into the body beneath it', () => {
    const w = new TissueWorld(CM);
    const s = skinSheet();
    w.add(s);
    w.press([0, 0, 0.4], 1.5);
    settle(w, 0.5);
    for (let i = 0; i < s.n; i++) expect(s.x[i * 3 + 2]).toBeGreaterThan(-0.06);
  });

  it('falls asleep when nothing moves, and wakes when touched', () => {
    const w = new TissueWorld(CM);
    w.add(skinSheet());
    settle(w, 2);
    expect(w.asleep).toBe(true);
    w.cut([[0, -2, 0], [0, 2, 0]], [0, 0, 1], 0.25);
    expect(w.asleep).toBe(false);
  });

  it('held tissue sleeps too once the grip has arrived and nothing moves, and wakes when the grip moves', () => {
    const w = new TissueWorld(CM);
    const s = skinSheet();
    w.add(s);
    w.cut([[0, -3, 0], [0, 3, 0]], [0, 0, 1], 0.25);
    settle(w, 1);
    const g = w.grab([-1, 0, 0], 0.85, 'retractor', { only: (_, v) => s.x[v * 3] < 0 })!;
    w.moveGrip(g.id, [-1.6, 0, 0.2]);
    settle(w, 4);
    expect(w.grips.size).toBe(1); // still held
    expect(w.asleep).toBe(true);
    const at = s.x.slice();
    expect(w.advance(1 / 60).moving).toBe(false);
    expect(Array.from(s.x)).toEqual(Array.from(at)); // asleep: nothing is recomputed
    w.moveGrip(g.id, [-2, 0, 0.2]);
    expect(w.asleep).toBe(false);
  });
});

describe('wound patch from an atlas surface', () => {
  it('keeps the real surface: every patch point lies on the source triangles, rim held', () => {
    // A coarse curved surface (part of a cylinder of radius 15 cm), as an atlas skin would be.
    const pos: number[] = [], idx: number[] = [];
    const cols = 20, rows = 20;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const a = (i / cols - 0.5) * 1.2;
        pos.push(Math.sin(a) * 15, (j / rows - 0.5) * 30, Math.cos(a) * 15);
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const v = j * (cols + 1) + i;
        idx.push(v, v + 1, v + cols + 2, v, v + cols + 2, v + cols + 1);
      }
    const path: V3[] = [[0, -3, 15], [0, 3, 15]];
    const region = woundRegion(path, [0, 0, -1], 9, 2);
    const patch = extractPatch(pos, idx, region, 4, { targetEdge: 0.5, pinBand: 0.6 })!;
    expect(patch).not.toBeNull();
    expect(patch.triangles.length / 3).toBeGreaterThan(patch.sourceTriangles);
    // Points stay on the faceted surface: within the chord sag of the source facets.
    for (let i = 0; i < patch.positions.length / 3; i++) {
      const r = Math.hypot(patch.positions[i * 3], patch.positions[i * 3 + 2]);
      expect(r).toBeLessThanOrEqual(15.0001);
      expect(r).toBeGreaterThan(14.9);
    }
    expect(patch.pinned.some(Boolean)).toBe(true);
    expect(patch.pinned.some((p) => !p)).toBe(true);
    const sheet = new Sheet({ ...patch, material: TISSUE_MATERIALS.skin, axis: [1, 0, 0], structureId: 'skin' }, CM);
    expect(sheet.validate()).toEqual([]);
  });

  it('returns nothing for a surface away from the wound', () => {
    const region = woundRegion([[0, 0, 0], [0, 4, 0]], [0, 0, -1], 9, 2);
    expect(extractPatch([50, 0, 0, 51, 0, 0, 50, 1, 0], null, region, 4, { targetEdge: 0.5, pinBand: 0.5 })).toBeNull();
  });
});

describe('simulated tissue at a wound (three.js meshes)', () => {
  it('builds layers from wall surfaces, cuts them, holds the wound open, sutures it and undoes', async () => {
    const THREE = await import('three');
    const { createTissueField } = await import('@/lib/studio/physics/tissueField');
    const plane = (z: number, color: string) => {
      const g = new THREE.PlaneGeometry(30, 30, 30, 30);
      g.translate(0, 0, z);
      return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color }));
    };
    const root = new THREE.Group();
    const skin = plane(0, '#d8a48f');
    const muscle = plane(-1.5, '#9b2f2f');
    root.add(skin, muscle);
    root.updateMatrixWorld(true);
    const path = [new THREE.Vector3(0, -3, 0), new THREE.Vector3(0, 3, 0)];
    const field = createTissueField({
      surfaces: [
        { structureId: 'muscle', nameEn: 'Rectus abdominis', layer: 'muscles', mesh: muscle, box: [0, 0, -1.5, 8, 30, 1] },
        { structureId: 'skin', nameEn: 'Skin', layer: 'skin', mesh: skin },
      ],
      path,
      outward: new THREE.Vector3(0, 0, 1),
      unitsPerCm: 1,
      radiusCm: 6,
      depthCm: 9,
      parent: root,
    })!;
    expect(field).not.toBeNull();
    // Top layer first, each with its own tissue behaviour.
    expect(field.layers.map((l) => l.kind)).toEqual(['skin', 'muscle']);
    expect(field.meshes.every((m) => m.userData.tissuePatch)).toBe(true);
    const before = field.snapshot();
    expect(field.cut(path, new THREE.Vector3(0, 0, 1))).toBeGreaterThan(10);
    for (let i = 0; i < 90; i++) field.tick(1 / 60);
    field.retract(4);
    for (let i = 0; i < 120; i++) field.tick(1 / 60);
    expect(field.held()).toBe(2);
    const open = field.stats();
    expect(open.torn).toBe(0);
    field.close();
    expect(field.held()).toBe(0);
    for (let i = 0; i < 120; i++) field.tick(1 / 60);
    expect(field.stats().sutures).toBeGreaterThan(5);
    // Drawn: the skin sheet and its cut faces have geometry.
    expect(field.meshes[0].geometry.getAttribute('position').count).toBeGreaterThan(100);
    expect(field.meshes[1].geometry.getAttribute('position').count).toBeGreaterThan(0);
    field.restore(before);
    expect(field.stats().sutures).toBe(0);
    field.dispose();
    expect(root.children.filter((c) => c.name === 'simulated-tissue')).toHaveLength(0);
  });

  // Two plain layers, as above, for comparing the worker with this thread.
  const wall = async () => {
    const THREE = await import('three');
    const plane = (z: number, color: string) => {
      const g = new THREE.PlaneGeometry(30, 30, 30, 30);
      g.translate(0, 0, z);
      return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color }));
    };
    const root = new THREE.Group();
    const skin = plane(0, '#d8a48f');
    const muscle = plane(-1.5, '#9b2f2f');
    root.add(skin, muscle);
    root.updateMatrixWorld(true);
    return {
      THREE,
      root,
      path: [new THREE.Vector3(0, -3, 0), new THREE.Vector3(0, 3, 0)],
      surfaces: [
        { structureId: 'muscle', nameEn: 'Rectus abdominis', layer: 'muscles', mesh: muscle, box: [0, 0, -1.5, 8, 30, 1] },
        { structureId: 'skin', nameEn: 'Skin', layer: 'skin', mesh: skin },
      ],
    };
  };
  // A stand-in for a worker: the same host, every message copied and delivered later, as across threads.
  const fakeWorker = async (opts: { fail?: boolean } = {}) => {
    const { createTissueHost } = await import('@/lib/studio/physics/tissueHost');
    const on: Record<string, Array<(e: unknown) => void>> = { message: [], error: [] };
    const host = createTissueHost((r) => setTimeout(() => on.message.forEach((l) => l({ data: structuredClone(r) }))));
    let failed = false;
    return {
      postMessage(msg: unknown) {
        if (opts.fail) {
          if (!failed) setTimeout(() => on.error.forEach((l) => l({ preventDefault() {}, message: 'could not load' })));
          failed = true;
          return;
        }
        const copy = structuredClone(msg) as Parameters<typeof host.handle>[0];
        setTimeout(() => host.handle(copy));
      },
      addEventListener(type: string, l: (e: unknown) => void) {
        on[type]?.push(l);
      },
      terminate() {},
    };
  };
  // Lets the messages sent so far go across and their answers come back.
  const across = () => new Promise((r) => setTimeout(r, 0)).then(() => new Promise((r) => setTimeout(r, 0))).then(() => new Promise((r) => setTimeout(r, 0)));

  it('gives the same tissue from a worker as on this thread, frame by frame', async () => {
    const { createTissueField } = await import('@/lib/studio/physics/tissueField');
    const here = await wall();
    const there = await wall();
    const common = { outward: new here.THREE.Vector3(0, 0, 1), unitsPerCm: 1, radiusCm: 6, depthCm: 9 };
    const local = createTissueField({ ...common, surfaces: here.surfaces, path: here.path, parent: here.root })!;
    const w = await fakeWorker();
    let readyCalls = 0;
    const remote = createTissueField({ ...common, surfaces: there.surfaces, path: there.path, parent: there.root, worker: () => w as never, onReady: () => readyCalls++ })!;
    expect(remote).not.toBeNull();
    // Nothing yet: the tissue is being built in the worker.
    expect(remote.meshes).toHaveLength(0);
    expect(remote.grab(there.path[0], 'hand')).toBeNull();
    await across();
    expect(readyCalls).toBe(1);
    expect(remote.layers).toEqual(local.layers);
    const before = { local: local.snapshot(), remote: remote.snapshot() };
    // The same acts on both, each tick answered before the next (as a fast enough worker would).
    const both = async (fn: (f: typeof local) => void) => {
      fn(local);
      fn(remote);
      await across();
    };
    const ticks = async (n: number) => {
      for (let i = 0; i < n; i++) await both((f) => f.tick(1 / 60));
    };
    await both((f) => f.cut(f === local ? here.path : there.path, common.outward));
    await ticks(60);
    await both((f) => f.retract(4));
    await ticks(90);
    expect(remote.held()).toBe(2);
    const positions = (f: typeof local) => Array.from(f.meshes[0].geometry.getAttribute('position').array as Float32Array);
    expect(positions(remote)).toEqual(positions(local));
    expect(remote.stats()).toEqual(local.stats());
    // A hand on the skin from the worker: held once it answers, moved, let go.
    const id = remote.grab(new here.THREE.Vector3(1, 0, 0), 'hand');
    expect(id).not.toBeNull();
    await across();
    expect(remote.held()).toBe(3);
    remote.moveGrip(id!, new here.THREE.Vector3(1.5, 0, 0.5));
    remote.release(id!);
    await ticks(2);
    expect(remote.held()).toBe(2);
    // Undo to before the incision: both back to the same, untouched tissue.
    await both((f) => f.restore(f === local ? before.local : before.remote));
    expect(positions(remote)).toEqual(positions(local));
    expect(remote.held()).toBe(0);
    expect(remote.stats().planes).toBe(0);
    remote.dispose();
    local.dispose();
    expect(there.root.children.filter((c) => c.name === 'simulated-tissue')).toHaveLength(0);
  });

  it('builds the tissue on this thread when the worker cannot load', async () => {
    const { createTissueField } = await import('@/lib/studio/physics/tissueField');
    const there = await wall();
    const w = await fakeWorker({ fail: true });
    let ready = false;
    const field = createTissueField({ surfaces: there.surfaces, path: there.path, outward: new there.THREE.Vector3(0, 0, 1), unitsPerCm: 1, radiusCm: 6, depthCm: 9, parent: there.root, worker: () => w as never, onReady: () => (ready = true) })!;
    // Asked of it before it was built: kept and done once it is.
    field.cut(there.path, new there.THREE.Vector3(0, 0, 1));
    await across();
    expect(ready).toBe(true);
    expect(field.layers.map((l) => l.kind)).toEqual(['skin', 'muscle']);
    // Now on this thread: answers at once.
    for (let i = 0; i < 60; i++) field.tick(1 / 60);
    expect(field.cut(there.path, new there.THREE.Vector3(0, 0, 1))).toBeGreaterThanOrEqual(0);
    expect(field.meshes[1].geometry.getAttribute('position').count).toBeGreaterThan(0); // the first cut's faces
    field.dispose();
  });
});
