// The liver and gallbladder of the atlas (Z-Anatomy, 1 unit = 1 cm) as soft bodies: held where they
// touch the diaphragm and vena cava, the gallbladder joined to the liver, bending where held and
// coming back exactly, unharmed by ordinary handling and torn by force; a loop of the jejunum lifted apart from the loops lying against it; and the
// greater omentum turned up off the bowel; the transverse colon lifted with the omentum hanging from it, and
// the stomach and sigmoid colon handled; the spleen and each kidney held at their hilum; the pancreas and each lung; the heart; the duodenum, colon, appendix, bladder, adrenals and thyroid.
// Behaviour checks of an approximate model, not a clinical validation.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { createOrganWorld, type OrganWorld } from '@/lib/studio/physics/organBody';

async function load(file: string) {
  await MeshoptDecoder.ready;
  const b = fs.readFileSync(`public/models/anatomy/${file}`);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return new Promise<THREE.Group>((res, rej) =>
    loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', (g) => res(g.scene), rej)
  );
}

describe('the liver and gallbladder as soft bodies on the atlas', () => {
  it('lifts the liver edge, keeps it held above, brings the gallbladder along, tears it only under force, and comes back', async () => {
    const root = new THREE.Group();
    for (const f of ['zanatomy-visceral.glb', 'zanatomy-muscular.glb', 'zanatomy-cardiovascular.glb']) root.add(await load(f));
    root.updateMatrixWorld(true);
    const byId = new Map<string, THREE.Mesh[]>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      let n: THREE.Object3D | null = m;
      while (n && !n.userData?.structureId) n = n.parent;
      const id = String(n?.userData?.structureId ?? '');
      if (!id || typeof m.geometry.userData.lodOf === 'number') return;
      byId.set(id, [...(byId.get(id) ?? []), m]);
    });
    const liver = byId.get('Liver')!;
    const segments = [...byId.entries()].filter(([id]) => /segment_of_liver/.test(id)).flatMap(([, m]) => m);
    const gallbladder = byId.get('Gallbladder')!;
    expect(liver.length && gallbladder.length && segments.length).toBeTruthy();
    // The atlas values (its buffers are compressed: read through the attribute) and the buffers themselves.
    const restOf = (meshes: THREE.Mesh[]) =>
      meshes.map((m) => {
        const a = m.geometry.getAttribute('position');
        const out = new Float64Array(a.count * 3);
        for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
        return out;
      });
    const atlas = { liver: restOf(liver), gallbladder: restOf(gallbladder), segments: restOf(segments) };
    const buffers = [...liver, ...gallbladder, ...segments].map((m) => [m.geometry.getAttribute('position'), m.geometry.getAttribute('normal')]);
    // Back at rest: the atlas values to float precision (the solver's copy is 32-bit).
    const same = (meshes: THREE.Mesh[], rest: Float64Array[]) =>
      meshes.every((m, k) => {
        const a = m.geometry.getAttribute('position');
        for (let i = 0; i < a.count; i++) if (Math.abs(a.getX(i) - rest[k][i * 3]) > 1e-6 || Math.abs(a.getY(i) - rest[k][i * 3 + 1]) > 1e-6 || Math.abs(a.getZ(i) - rest[k][i * 3 + 2]) > 1e-6) return false;
        return true;
      });

    const world: OrganWorld = createOrganWorld({
      organs: [
        { key: 'liver', structureId: 'Liver', meshes: liver, followers: segments },
        { key: 'gallbladder', structureId: 'Gallbladder', meshes: gallbladder, followers: [] },
      ],
      anchorMeshes: (name) => {
        const out: THREE.Mesh[] = [];
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || typeof m.geometry.userData.lodOf === 'number') return;
          let n: THREE.Object3D | null = m;
          while (n && !n.userData?.structureId) n = n.parent;
          if (name.test(String(n?.userData?.nameEn ?? ''))) out.push(m);
        });
        return out;
      },
      unitsPerCm: 1,
    });
    const status = () => Object.fromEntries(world.status().map((s) => [s.key, s]));
    // Both are simulated, each held by something found in the atlas.
    expect(world.organs.map((o) => o.key).sort()).toEqual(['gallbladder', 'liver']);
    expect(status().liver.anchored).toBeGreaterThan(10);
    expect(status().gallbladder.joined).toBeGreaterThan(5);
    expect(world.owns(liver[0]) && world.owns(segments[0]) && world.owns(gallbladder[0])).toBe(true);

    // The liver's lowest point at the front (its inferior edge, below the gallbladder), lifted 4 cm upwards and back.
    const world3 = (m: THREE.Mesh, i: number) => new THREE.Vector3().fromBufferAttribute(m.geometry.getAttribute('position'), i).applyMatrix4(m.matrixWorld);
    const lpos = liver[0].geometry.getAttribute('position');
    let edge = world3(liver[0], 0);
    for (let i = 0; i < lpos.count; i++) {
      const q = world3(liver[0], i);
      if (q.z > 4 && q.y < edge.y) edge = q;
    }
    const top = (() => {
      let t = world3(liver[0], 0);
      for (let i = 0; i < lpos.count; i++) {
        const q = world3(liver[0], i);
        if (q.y > t.y) t = q;
      }
      return t;
    })();
    const near = (m: THREE.Mesh, at: THREE.Vector3) => {
      let best = 0, bd = Infinity;
      const pa = m.geometry.getAttribute('position');
      for (let i = 0; i < pa.count; i++) {
        const d = world3(m, i).distanceTo(at);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    };
    const edgeI = near(liver[0], edge), topI = near(liver[0], top);
    // The gallbladder point nearest the liver edge being lifted (where it lies in its fossa), and the liver point beside it.
    const gbI = near(gallbladder[0], edge);
    const gb0 = world3(gallbladder[0], gbI);
    const besideI = near(liver[0], gb0);
    const beside0 = world3(liver[0], besideI);
    const before = world.snapshot();
    const id = world.grab(edge, 'retractor', liver[0])!;
    expect(id).not.toBeNull();
    world.moveGrip(id, edge.clone().add(new THREE.Vector3(0, 3, -2)));
    let worst = 0;
    for (let i = 0; i < 180; i++) {
      const t0 = performance.now();
      world.tick(1 / 60);
      worst = Math.max(worst, performance.now() - t0);
    }
    const lifted = world3(liver[0], edgeI).distanceTo(edge);
    const topMoved = world3(liver[0], topI).distanceTo(top);
    const gbMoved = world3(gallbladder[0], gbI).distanceTo(gb0);
    const besideMoved = world3(liver[0], besideI).distanceTo(beside0);
    const log = { lifted, topMoved, gbMoved, besideMoved, worstTickMs: worst, liver: { ...status().liver }, gb: { ...status().gallbladder } };
    fs.writeFileSync('C:/Users/maher/AppData/Local/Temp/claude/s/643942190661/scratchpad/organ-run.json', JSON.stringify(log));
    expect(lifted).toBeGreaterThan(2);
    expect(topMoved).toBeLessThan(0.5);
    // Joined where it lies, the gallbladder moves with the liver beside it.
    expect(besideMoved).toBeGreaterThan(0.2);
    expect(gbMoved).toBeGreaterThan(0.6 * besideMoved);
    expect(world.held()).toBe(1);
    // Retracted as in an operation, it is not harmed.
    expect(world.injuries()).toEqual([]);

    // Dragged 30 cm away and held there: it stops at its attachments; overstretched, it is bruised and
    // torn, and held pulling at the limit, an attachment gives way. The rest still holds it.
    world.moveGrip(id, edge.clone().add(new THREE.Vector3(0, 30, -20)));
    for (let i = 0; i < 300; i++) world.tick(1 / 60);
    const far = world3(liver[0], edgeI).distanceTo(edge);
    expect(far).toBeLessThan(20);
    expect(status().liver.tension).toBeLessThan(1.3);
    const harm = new Set(world.injuries().map((e) => `${e.key} ${e.kind} ${e.site}`));
    expect([...harm].sort()).toEqual(['liver damage wall', 'liver tear attachment', 'liver tear wall']);
    expect(status().liver).toMatchObject({ attachmentsTorn: 1 });

    // Undo to before the grip: the atlas shape exactly, nothing held.
    world.restore(before);
    expect(world.held()).toBe(0);
    expect(status().liver).toMatchObject({ damaged: 0, torn: 0, attachmentsTorn: 0 });
    expect(same(liver, atlas.liver) && same(gallbladder, atlas.gallbladder) && same(segments, atlas.segments)).toBe(true);

    // Grasp the gallbladder and draw it down: it follows, its join to the liver tightens; let go, it settles back exactly.
    const g = world.grab(gb0, 'instrument', gallbladder[0])!;
    world.moveGrip(g, gb0.clone().add(new THREE.Vector3(0, -2, 1.5)));
    for (let i = 0; i < 120; i++) world.tick(1 / 60);
    expect(world3(gallbladder[0], gbI).distanceTo(gb0)).toBeGreaterThan(1);
    expect(status().gallbladder.tension).toBeGreaterThan(0.1);
    expect(world.injuries()).toEqual([]);
    world.release(g);
    for (let i = 0; i < 600 && world.tick(1 / 60); i++);
    for (let i = 0; i < 60; i++) world.tick(1 / 60);
    expect(same(gallbladder, atlas.gallbladder) && same(liver, atlas.liver)).toBe(true);

    // Dispose puts everything back even while held.
    const h = world.grab(edge, 'hand', segments[0])!;
    world.moveGrip(h, edge.clone().add(new THREE.Vector3(0, 2, 0)));
    for (let i = 0; i < 30; i++) world.tick(1 / 60);
    expect(same(liver, atlas.liver)).toBe(false);
    world.dispose();
    expect(same(liver, atlas.liver) && same(gallbladder, atlas.gallbladder) && same(segments, atlas.segments)).toBe(true);
    // The atlas's own buffers themselves, not copies.
    expect([...liver, ...gallbladder, ...segments].every((m, k) => m.geometry.getAttribute('position') === buffers[k][0] && m.geometry.getAttribute('normal') === buffers[k][1])).toBe(true);
  }, 180_000);

  it('lifts one loop of the jejunum apart from the loop lying against it, holds it by its mesentery and lets it settle back', async () => {
    const root = new THREE.Group();
    for (const f of ['zanatomy-visceral.glb', 'zanatomy-cardiovascular.glb']) root.add(await load(f));
    root.updateMatrixWorld(true);
    const named = (re: RegExp) => {
      const out: THREE.Mesh[] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || typeof m.geometry.userData.lodOf === 'number') return;
        let n: THREE.Object3D | null = m;
        while (n && !n.userData?.structureId) n = n.parent;
        if (re.test(String(n?.userData?.nameEn ?? ''))) out.push(m);
      });
      return out;
    };
    const [bowel] = named(/^Jejunum$/);
    expect(bowel).toBeTruthy();
    const pa = bowel.geometry.getAttribute('position');
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(bowel.geometry.getAttribute('position'), i).applyMatrix4(bowel.matrixWorld);
    const rest = Array.from({ length: pa.count }, (_, i) => at(i));
    const t0 = performance.now();
    const world = createOrganWorld({ organs: [{ key: 'jejunum', structureId: 'Jejunum', meshes: [bowel], followers: [] }], anchorMeshes: named, unitsPerCm: 1 });
    const buildMs = performance.now() - t0;
    const status = () => world.status()[0];
    expect(world.organs.map((o) => o.key)).toEqual(['jejunum']);
    expect(status().anchored).toBeGreaterThan(5);

    // The front-most point of the bowel, and a point of another loop: close in space, far along the wall.
    let top = 0;
    rest.forEach((p, i) => p.z > rest[top].z && (top = i));
    const index = bowel.geometry.getIndex()!;
    const nb: number[][] = Array.from({ length: pa.count }, () => []);
    for (let t = 0; t < index.count; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = index.getX(t + e), b = index.getX(t + ((e + 1) % 3));
        nb[a].push(b);
        nb[b].push(a);
      }
    const along = new Float64Array(pa.count).fill(Infinity);
    along[top] = 0;
    const queue = [top];
    while (queue.length) {
      const i = queue.shift()!;
      for (const j of nb[i]) {
        const d = along[i] + rest[i].distanceTo(rest[j]);
        if (d < along[j] && d < 40) {
          along[j] = d;
          queue.push(j);
        }
      }
    }
    let other = -1;
    rest.forEach((p, i) => {
      if (along[i] > 15 && p.distanceTo(rest[top]) < 3 && (other < 0 || p.distanceTo(rest[top]) < rest[other].distanceTo(rest[top]))) other = i;
    });
    expect(other).toBeGreaterThanOrEqual(0);

    const id = world.grab(rest[top], 'hand', bowel)!;
    world.moveGrip(id, rest[top].clone().add(new THREE.Vector3(0, 0, 4)));
    const ticks: number[] = [];
    for (let i = 0; i < 150; i++) {
      const s = performance.now();
      world.tick(1 / 60);
      ticks.push(performance.now() - s);
    }
    const lifted = at(top).distanceTo(rest[top]);
    const neighbour = at(other).distanceTo(rest[other]);
    expect(lifted).toBeGreaterThan(3);
    expect(neighbour).toBeLessThan(0.3 * lifted);
    expect(world.injuries()).toEqual([]);

    // Drawn 40 cm out and held there, the mesentery stops it; overstretched, the wall tears (spilling
    // bowel content) and the mesentery gives way where it is drawn hardest. The rest still holds it.
    world.moveGrip(id, rest[top].clone().add(new THREE.Vector3(0, 0, 40)));
    for (let i = 0; i < 400; i++) world.tick(1 / 60);
    const far = at(top).distanceTo(rest[top]);
    expect(far).toBeLessThan(20);
    expect(status().tension).toBeLessThan(1.3);
    const harm = new Set(world.injuries().map((e) => `${e.kind} ${e.site}`));
    expect(harm.has('tear wall') && harm.has('tear attachment')).toBe(true);

    // Let go: it settles back where it lay.
    world.release(id);
    for (let i = 0; i < 900 && world.tick(1 / 60); i++);
    for (let i = 0; i < 60; i++) world.tick(1 / 60);
    expect(rest.every((p, i) => at(i).distanceTo(p) < 1e-4)).toBe(true);
    world.dispose();
    ticks.sort((a, b) => a - b);
    fs.writeFileSync('C:/Users/maher/AppData/Local/Temp/claude/s/643942190661/scratchpad/bowel-run.json', JSON.stringify({ buildMs, anchored: status().anchored, lifted, neighbour, far, along: along[other], gap: rest[other].distanceTo(rest[top]), medianTick: ticks[75], p90: ticks[135] }));
  }, 180_000);

  it('turns the greater omentum up off the bowel, held at the stomach and colon, unharmed, and lets it fall back', async () => {
    const root = new THREE.Group();
    root.add(await load('zanatomy-visceral.glb'));
    root.updateMatrixWorld(true);
    const all: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && typeof m.geometry.userData.lodOf !== 'number') all.push(m);
    });
    const nameOf = (o: THREE.Object3D) => {
      let n: THREE.Object3D | null = o;
      while (n && !n.userData?.structureId) n = n.parent;
      return String(n?.userData?.nameEn ?? '');
    };
    const named = (re: RegExp) => all.filter((m) => re.test(nameOf(m)));
    const [omentum] = named(/^Greater omentum$/);
    const first = (x: number, y: number) => {
      const r = new THREE.Raycaster(new THREE.Vector3(x, y, 60), new THREE.Vector3(0, 0, -1));
      const h = r.intersectObjects(all, false)[0];
      return h ? { name: nameOf(h.object), point: h.point } : null;
    };
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(omentum.geometry.getAttribute('position'), i).applyMatrix4(omentum.matrixWorld);
    const n = omentum.geometry.getAttribute('position').count;
    const rest = Array.from({ length: n }, (_, i) => at(i));
    const world = createOrganWorld({ organs: [{ key: 'greaterOmentum', structureId: 'Greater_omentum', meshes: [omentum], followers: [] }], anchorMeshes: named, unitsPerCm: 1 });
    expect(world.organs.map((o) => o.key)).toEqual(['greaterOmentum']);
    expect(world.status()[0].anchored).toBeGreaterThan(5);
    // The point most attached: nearest the stomach.
    const [stomach] = named(/^Stomach$/);
    const sp = stomach.geometry.getAttribute('position');
    const sPts = Array.from({ length: sp.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(sp, i).applyMatrix4(stomach.matrixWorld));
    let held = 0, hd = Infinity;
    rest.forEach((p, i) => {
      if (i % 7) return;
      const d = Math.min(...sPts.map((q) => q.distanceTo(p)));
      if (d < hd) { hd = d; held = i; }
    });
    // Its free lower edge, at the front near the midline; just above it, the omentum covers the bowel.
    let edge = -1;
    rest.forEach((p, i) => {
      if (Math.abs(p.x) < 3 && p.z > 4 && (edge < 0 || p.y < rest[edge].y)) edge = i;
    });
    const look = [rest[edge].x, rest[edge].y + 3] as const;
    const before = first(...look)!;
    expect(before.name).toBe('Greater omentum');
    // Take the edge and turn it up towards the chest, out of the wound.
    const lying = world.snapshot();
    const id = world.grab(rest[edge], 'hand', omentum)!;
    world.moveGrip(id, rest[edge].clone().add(new THREE.Vector3(0, 12, 6)));
    for (let i = 0; i < 300; i++) world.tick(1 / 60);
    omentum.geometry.computeBoundingSphere();
    const after = first(...look);
    expect(after?.name).toBe('Jejunum');
    expect(at(held).distanceTo(rest[held])).toBeLessThan(0.5);
    // Handled as expected, it is not harmed.
    expect(world.injuries()).toEqual([]);
    expect(world.status()[0]).toMatchObject({ damaged: 0, torn: 0, attachmentsTorn: 0 });
    // Undo puts it back exactly where it lay; let go, it falls back there too.
    world.restore(lying);
    expect(rest.every((p, i) => at(i).distanceTo(p) < 1e-4)).toBe(true);
    const again = world.grab(rest[edge], 'hand', omentum)!;
    world.moveGrip(again, rest[edge].clone().add(new THREE.Vector3(0, 12, 6)));
    for (let i = 0; i < 300; i++) world.tick(1 / 60);
    world.release(again);
    for (let i = 0; i < 1500 && world.tick(1 / 60); i++);
    for (let i = 0; i < 60; i++) world.tick(1 / 60);
    expect(rest.every((p, i) => at(i).distanceTo(p) < 1e-4)).toBe(true);
    world.dispose();
  }, 180_000);
  it('lifts the transverse colon with the omentum hanging from it, handles the stomach and sigmoid unharmed, and tears them only under force', async () => {
    const root = new THREE.Group();
    for (const f of ['zanatomy-visceral.glb', 'zanatomy-muscular.glb', 'zanatomy-cardiovascular.glb']) root.add(await load(f));
    root.updateMatrixWorld(true);
    const all: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && typeof m.geometry.userData.lodOf !== 'number') all.push(m);
    });
    const nameOf = (o: THREE.Object3D) => {
      let n: THREE.Object3D | null = o;
      while (n && !n.userData?.structureId) n = n.parent;
      return String(n?.userData?.nameEn ?? '');
    };
    const named = (re: RegExp) => all.filter((m) => re.test(nameOf(m)));
    const pointsOf = (m: THREE.Mesh) => {
      const a = m.geometry.getAttribute('position');
      return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
    };
    const [stomach] = named(/^Stomach$/), [colon] = named(/^Transverse colon$/), [omentum] = named(/^Greater omentum$/), [sigmoid] = named(/^Sigmoid colon$/);
    const make = () =>
      createOrganWorld({
        organs: [
          { key: 'stomach', structureId: 'Stomach', meshes: [stomach], followers: [] },
          { key: 'transverseColon', structureId: 'Transverse_colon', meshes: [colon], followers: [] },
          { key: 'greaterOmentum', structureId: 'Greater_omentum', meshes: [omentum], followers: [] },
        ],
        anchorMeshes: named,
        unitsPerCm: 1,
      });
    const front = (m: THREE.Mesh) => pointsOf(m).reduce((a, b) => (b.z > a.z ? b : a));
    const status = (w: OrganWorld) => Object.fromEntries(w.status().map((o) => [o.key, o]));
    const settle = (w: OrganWorld) => {
      for (let i = 0; i < 1500 && w.tick(1 / 60); i++);
      for (let i = 0; i < 60; i++) w.tick(1 / 60);
    };

    // The colon is held at both flexures and the omentum is joined to it and to the stomach.
    let world = make();
    const s0 = status(world);
    expect(s0.transverseColon.anchored).toBeGreaterThan(0);
    expect(s0.greaterOmentum.joined).toBeGreaterThan(0);
    expect(s0.stomach.anchored).toBeGreaterThan(0);

    // Lifted 5 cm out of the wound: it rises, the omentum where it hangs from the colon comes along, no harm.
    const omRest = pointsOf(omentum);
    const top = front(colon);
    const lift = world.grab(top, 'hand', colon)!;
    world.moveGrip(lift, top.clone().add(new THREE.Vector3(0, 3, 4)));
    for (let i = 0; i < 180; i++) world.tick(1 / 60);
    const omNow = pointsOf(omentum);
    const hung = omRest.reduce((a, p, i) => (p.distanceTo(top) < omRest[a].distanceTo(top) ? i : a), 0);
    expect(omNow[hung].distanceTo(omRest[hung])).toBeGreaterThan(1.5);
    expect(world.injuries()).toEqual([]);
    world.release(lift);
    settle(world);
    expect(pointsOf(omentum).every((p, i) => p.distanceTo(omRest[i]) < 1e-4)).toBe(true);

    // The stomach drawn down 4 cm by hand: no harm.
    const sf = front(stomach);
    const draw = world.grab(sf, 'hand', stomach)!;
    world.moveGrip(draw, sf.clone().add(new THREE.Vector3(0, -2, 3.5)));
    for (let i = 0; i < 180; i++) world.tick(1 / 60);
    expect(world.injuries()).toEqual([]);
    world.release(draw);
    settle(world);

    // Dragged 35 cm and held: the colon wall tears and the mesocolon gives way.
    const pull = world.grab(top, 'hand', colon)!;
    world.moveGrip(pull, top.clone().add(new THREE.Vector3(0, 15, 30)));
    for (let i = 0; i < 360; i++) world.tick(1 / 60);
    const harm = new Set(world.injuries().filter((e) => e.key === 'transverseColon').map((e) => `${e.kind} ${e.site}`));
    expect(harm.has('tear wall') && harm.has('tear attachment')).toBe(true);
    world.dispose();

    // The sigmoid colon lifted 4 cm out of the pelvis: no harm, and it settles back.
    world = createOrganWorld({ organs: [{ key: 'sigmoidColon', structureId: 'Sigmoid_colon', meshes: [sigmoid], followers: [] }], anchorMeshes: named, unitsPerCm: 1 });
    const sgRest = pointsOf(sigmoid);
    const sg = front(sigmoid);
    const up = world.grab(sg, 'hand', sigmoid)!;
    world.moveGrip(up, sg.clone().add(new THREE.Vector3(0, 0, 4)));
    for (let i = 0; i < 180; i++) world.tick(1 / 60);
    expect(world.injuries()).toEqual([]);
    world.release(up);
    settle(world);
    expect(pointsOf(sigmoid).every((p, i) => p.distanceTo(sgRest[i]) < 1e-4)).toBe(true);
    world.dispose();
  }, 300_000);

  it('rotates the spleen and lifts each kidney unharmed, holds them at the hilum, and tears them only under force', async () => {
    const root = new THREE.Group();
    for (const f of ['zanatomy-visceral.glb', 'zanatomy-muscular.glb', 'zanatomy-cardiovascular.glb', 'zanatomy-lymphoid.glb']) root.add(await load(f));
    root.updateMatrixWorld(true);
    const all: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && typeof m.geometry.userData.lodOf !== 'number') all.push(m);
    });
    const info = (o: THREE.Object3D) => {
      let n: THREE.Object3D | null = o;
      while (n && !n.userData?.structureId) n = n.parent;
      return { name: String(n?.userData?.nameEn ?? ''), id: String(n?.userData?.structureId ?? '') };
    };
    const named = (re: RegExp) => all.filter((m) => re.test(info(m).name));
    const pointsOf = (m: THREE.Mesh) => {
      const a = m.geometry.getAttribute('position');
      return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
    };
    const cases: Array<{ key: 'spleen' | 'rightKidney' | 'leftKidney'; meshes: THREE.Mesh[]; gentle: THREE.Vector3; force: THREE.Vector3 }> = [
      { key: 'spleen', meshes: named(/^Spleen$/), gentle: new THREE.Vector3(-2, 0, 2), force: new THREE.Vector3(-12, -5, 15) },
      { key: 'rightKidney', meshes: all.filter((m) => info(m).id === 'Kidneyr'), gentle: new THREE.Vector3(0, 0, 2), force: new THREE.Vector3(5, 0, 14) },
      { key: 'leftKidney', meshes: all.filter((m) => info(m).id === 'Kidneyl'), gentle: new THREE.Vector3(0, 0, 2), force: new THREE.Vector3(-5, 0, 14) },
    ];
    for (const c of cases) {
      expect(c.meshes.length).toBeGreaterThan(0);
      const world = createOrganWorld({ organs: [{ key: c.key, structureId: c.key, meshes: c.meshes, followers: [] }], anchorMeshes: named, unitsPerCm: 1 });
      expect(world.status()[0].anchored).toBeGreaterThan(0);
      const rest = pointsOf(c.meshes[0]);
      const front = rest.reduce((a, b) => (b.z > a.z ? b : a));
      // Handled gently: it moves, unharmed, and settles back exactly.
      const g = world.grab(front, 'hand', c.meshes[0])!;
      world.moveGrip(g, front.clone().add(c.gentle));
      for (let i = 0; i < 180; i++) world.tick(1 / 60);
      expect(pointsOf(c.meshes[0]).some((p, i) => p.distanceTo(rest[i]) > 0.5)).toBe(true);
      expect(world.injuries()).toEqual([]);
      world.release(g);
      for (let i = 0; i < 1200 && world.tick(1 / 60); i++);
      for (let i = 0; i < 60; i++) world.tick(1 / 60);
      expect(pointsOf(c.meshes[0]).every((p, i) => p.distanceTo(rest[i]) < 1e-4)).toBe(true);
      // Dragged far and held: the capsule tears and the hilum gives way.
      const f = world.grab(front, 'hand', c.meshes[0])!;
      world.moveGrip(f, front.clone().add(c.force));
      for (let i = 0; i < 300; i++) world.tick(1 / 60);
      const harm = new Set(world.injuries().map((e) => `${e.kind} ${e.site}`));
      expect(harm.has('tear wall') && harm.has('tear attachment')).toBe(true);
      world.dispose();
    }
  }, 300_000);

  it('handles the pancreas and each lung gently without harm, and tears them only under force', async () => {
    const root = new THREE.Group();
    for (const f of ['zanatomy-visceral.glb', 'zanatomy-muscular.glb', 'zanatomy-cardiovascular.glb']) root.add(await load(f));
    root.updateMatrixWorld(true);
    const all: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && typeof m.geometry.userData.lodOf !== 'number') all.push(m);
    });
    const nameOf = (o: THREE.Object3D) => {
      let n: THREE.Object3D | null = o;
      while (n && !n.userData?.structureId) n = n.parent;
      return String(n?.userData?.nameEn ?? '');
    };
    const named = (re: RegExp) => all.filter((m) => re.test(nameOf(m)));
    const pointsOf = (ms: THREE.Mesh[]) =>
      ms.flatMap((m) => {
        const a = m.geometry.getAttribute('position');
        return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
      });
    const pick = (ms: THREE.Mesh[], dir: THREE.Vector3) => {
      const at = pointsOf(ms).reduce((a, b) => (b.dot(dir) > a.dot(dir) ? b : a));
      return { at, mesh: ms.find((m) => pointsOf([m]).some((p) => p.distanceTo(at) < 1e-6))! };
    };
    const cases: Array<{ key: 'pancreas' | 'rightLung' | 'leftLung'; meshes: THREE.Mesh[]; dir: THREE.Vector3; gentle: THREE.Vector3; force: THREE.Vector3; attachment: boolean }> = [
      { key: 'pancreas', meshes: named(/^Pancreas$/), dir: new THREE.Vector3(0, 0, 1), gentle: new THREE.Vector3(0, 0, 1.5), force: new THREE.Vector3(0, -4, 11), attachment: true },
      // A lung pulled at its edge stretches before its hilum takes the load: its surface tears first.
      { key: 'rightLung', meshes: named(/^(Superior|Middle|Inferior) lobe of right lung$/), dir: new THREE.Vector3(-1, 0, 0), gentle: new THREE.Vector3(2, 0, 2), force: new THREE.Vector3(-8, -6, 15), attachment: false },
      { key: 'leftLung', meshes: named(/^(Superior|Inferior) lobe of left lung$/), dir: new THREE.Vector3(1, 0, 0), gentle: new THREE.Vector3(-2, 0, 2), force: new THREE.Vector3(8, -6, 15), attachment: false },
    ];
    for (const c of cases) {
      expect(c.meshes.length).toBeGreaterThan(0);
      const world = createOrganWorld({ organs: [{ key: c.key, structureId: c.key, meshes: c.meshes, followers: [] }], anchorMeshes: named, unitsPerCm: 1 });
      expect(world.status()[0].anchored).toBeGreaterThan(0);
      const rest = pointsOf(c.meshes);
      const { at, mesh } = pick(c.meshes, c.dir);
      const g = world.grab(at, 'hand', mesh)!;
      world.moveGrip(g, at.clone().add(c.gentle));
      for (let i = 0; i < 180; i++) world.tick(1 / 60);
      expect(pointsOf(c.meshes).some((p, i) => p.distanceTo(rest[i]) > 0.5)).toBe(true);
      expect(world.injuries()).toEqual([]);
      world.release(g);
      for (let i = 0; i < 1200 && world.tick(1 / 60); i++);
      for (let i = 0; i < 60; i++) world.tick(1 / 60);
      expect(pointsOf(c.meshes).every((p, i) => p.distanceTo(rest[i]) < 1e-4)).toBe(true);
      const f = world.grab(at, 'hand', mesh)!;
      world.moveGrip(f, at.clone().add(c.force));
      for (let i = 0; i < 300; i++) world.tick(1 / 60);
      const harm = new Set(world.injuries().map((e) => `${e.kind} ${e.site}`));
      expect(harm.has('tear wall')).toBe(true);
      if (c.attachment) expect(harm.has('tear attachment')).toBe(true);
      world.dispose();
    }
  }, 300_000);

  it('lifts the heart gently without harm and tears a chamber only under force', async () => {
    const root = await load('zanatomy-cardiovascular.glb');
    root.updateMatrixWorld(true);
    const all: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && typeof m.geometry.userData.lodOf !== 'number') all.push(m);
    });
    const nameOf = (o: THREE.Object3D) => {
      let n: THREE.Object3D | null = o;
      while (n && !n.userData?.structureId) n = n.parent;
      return String(n?.userData?.nameEn ?? '');
    };
    const named = (re: RegExp) => all.filter((m) => re.test(nameOf(m)));
    const pointsOf = (ms: THREE.Mesh[]) =>
      ms.flatMap((m) => {
        const a = m.geometry.getAttribute('position');
        return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
      });
    const heart = named(/^(Left|Right) (ventricle|atrium)$/);
    expect(heart.length).toBe(4);
    const world = createOrganWorld({ organs: [{ key: 'heart', structureId: 'heart', meshes: heart, followers: [] }], anchorMeshes: named, unitsPerCm: 1 });
    expect(world.status()[0].anchored).toBeGreaterThan(0);
    const rest = pointsOf(heart);
    // The apex: forward, down and to the left.
    const apex = new THREE.Vector3(0.5, -1, 0.4).normalize();
    const at = rest.reduce((a, b) => (b.dot(apex) > a.dot(apex) ? b : a));
    const mesh = heart.find((m) => pointsOf([m]).some((p) => p.distanceTo(at) < 1e-6))!;
    const g = world.grab(at, 'hand', mesh)!;
    world.moveGrip(g, at.clone().add(new THREE.Vector3(0, 3, 1.5)));
    for (let i = 0; i < 180; i++) world.tick(1 / 60);
    expect(pointsOf(heart).some((p, i) => p.distanceTo(rest[i]) > 0.5)).toBe(true);
    expect(world.injuries()).toEqual([]);
    world.release(g);
    for (let i = 0; i < 1200 && world.tick(1 / 60); i++);
    for (let i = 0; i < 60; i++) world.tick(1 / 60);
    expect(pointsOf(heart).every((p, i) => p.distanceTo(rest[i]) < 1e-4)).toBe(true);
    const f = world.grab(at, 'hand', mesh)!;
    world.moveGrip(f, at.clone().add(new THREE.Vector3(3, -4, 11)));
    for (let i = 0; i < 300; i++) world.tick(1 / 60);
    expect(world.injuries().some((e) => e.kind === 'tear' && e.site === 'wall')).toBe(true);
    world.dispose();
  }, 300_000);

  it('handles the duodenum, colon, appendix, bladder, adrenals and thyroid gently without harm, and tears them from their bed under force', async () => {
    const root = new THREE.Group();
    for (const f of ['zanatomy-visceral.glb', 'zanatomy-muscular.glb', 'zanatomy-cardiovascular.glb', 'zanatomy-skeletal.glb', 'zanatomy-joints.glb']) root.add(await load(f));
    root.updateMatrixWorld(true);
    const all: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && typeof m.geometry.userData.lodOf !== 'number') all.push(m);
    });
    const info = (o: THREE.Object3D) => {
      let n: THREE.Object3D | null = o;
      while (n && !n.userData?.structureId) n = n.parent;
      return { name: String(n?.userData?.nameEn ?? ''), id: String(n?.userData?.structureId ?? '') };
    };
    const named = (re: RegExp) => all.filter((m) => re.test(info(m).name));
    const byId = (id: string) => all.filter((m) => info(m).id === id);
    const pointsOf = (ms: THREE.Mesh[]) =>
      ms.flatMap((m) => {
        const a = m.geometry.getAttribute('position');
        return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
      });
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const colon = named(/^Ascending colon$/), appendix = named(/^Vermiform appendix$/);
    type Key = Parameters<typeof createOrganWorld>[0]['organs'][number]['key'];
    const cases: Array<{ label: string; organs: Array<{ key: Key; meshes: THREE.Mesh[] }>; i: number; dir: THREE.Vector3; gentle: THREE.Vector3; force: THREE.Vector3 }> = [
      { label: 'duodenum', organs: [{ key: 'duodenum', meshes: named(/^Duodenum$/) }], i: 0, dir: V(0, 0, 1), gentle: V(1, 0, 1.5), force: V(3, 0, 12) },
      { label: 'ascending colon', organs: [{ key: 'ascendingColon', meshes: colon }, { key: 'appendix', meshes: appendix }], i: 0, dir: V(-1, 0, 0.3), gentle: V(2, 0, 1), force: V(8, 0, 10) },
      { label: 'appendix', organs: [{ key: 'ascendingColon', meshes: colon }, { key: 'appendix', meshes: appendix }], i: 1, dir: V(1, -0.3, 0), gentle: V(0, 1, 2.5), force: V(5, 0, 12) },
      { label: 'descending colon', organs: [{ key: 'descendingColon', meshes: named(/^Descending colon$/) }], i: 0, dir: V(1, 0, 0.3), gentle: V(-2, 0, 1), force: V(-8, 0, 10) },
      { label: 'bladder', organs: [{ key: 'urinaryBladder', meshes: named(/^Urinary bladder$/) }], i: 0, dir: V(0, 1, 0.3), gentle: V(0, 1.5, 1.5), force: V(0, 8, 10) },
      { label: 'right adrenal', organs: [{ key: 'rightAdrenal', meshes: byId('Suprarenal_glandr') }], i: 0, dir: V(0, 0, 1), gentle: V(0, 0, 1.5), force: V(0, -3, 10) },
      { label: 'left adrenal', organs: [{ key: 'leftAdrenal', meshes: byId('Suprarenal_glandl') }], i: 0, dir: V(0, 0, 1), gentle: V(0, 0, 1.5), force: V(0, -3, 10) },
      { label: 'thyroid', organs: [{ key: 'thyroid', meshes: named(/^Thyroid gland$/) }], i: 0, dir: V(-1, 0, 0.5), gentle: V(0.5, 0, 1.5), force: V(-4, -3, 10) },
    ];
    for (const c of cases) {
      const ms = c.organs[c.i].meshes;
      expect(ms.length, c.label).toBeGreaterThan(0);
      const world = createOrganWorld({ organs: c.organs.map((o) => ({ key: o.key, structureId: o.key, meshes: o.meshes, followers: [] })), anchorMeshes: named, unitsPerCm: 1 });
      expect(world.status()[c.i].anchored + world.status()[c.i].joined, c.label).toBeGreaterThan(0);
      const rest = pointsOf(ms);
      const dir = c.dir.clone().normalize();
      const at = rest.reduce((a, b) => (b.dot(dir) > a.dot(dir) ? b : a));
      const mesh = ms.find((m) => pointsOf([m]).some((p) => p.distanceTo(at) < 1e-6))!;
      const g = world.grab(at, 'hand', mesh)!;
      world.moveGrip(g, at.clone().add(c.gentle));
      for (let k = 0; k < 180; k++) world.tick(1 / 60);
      expect(pointsOf(ms).some((p, k) => p.distanceTo(rest[k]) > 0.5), c.label).toBe(true);
      expect(world.injuries(), c.label).toEqual([]);
      world.release(g);
      for (let k = 0; k < 1200 && world.tick(1 / 60); k++);
      for (let k = 0; k < 60; k++) world.tick(1 / 60);
      expect(pointsOf(ms).every((p, k) => p.distanceTo(rest[k]) < 1e-4), c.label).toBe(true);
      const f = world.grab(at, 'hand', mesh)!;
      world.moveGrip(f, at.clone().add(c.force));
      for (let k = 0; k < 300; k++) world.tick(1 / 60);
      const key = c.organs[c.i].key;
      const harm = new Set(world.injuries().filter((e) => e.key === key).map((e) => `${e.kind} ${e.site}`));
      expect(harm.has('damage wall') && harm.has('tear attachment'), c.label).toBe(true);
      world.dispose();
    }
  }, 600_000);
});
