// The liver and gallbladder of the atlas (Z-Anatomy, 1 unit = 1 cm) as soft bodies: held where they
// touch the diaphragm and vena cava, the gallbladder joined to the liver, bending where held and
// coming back exactly. Behaviour checks of an approximate model, not a clinical validation.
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
  it('lifts the liver edge, keeps it held above, brings the gallbladder along, stops at its attachments and comes back', async () => {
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

    // Dragged 30 cm away, it stops where its attachments allow.
    world.moveGrip(id, edge.clone().add(new THREE.Vector3(0, 30, -20)));
    for (let i = 0; i < 300; i++) world.tick(1 / 60);
    const far = world3(liver[0], edgeI).distanceTo(edge);
    expect(far).toBeLessThan(10);
    expect(status().liver.tension).toBeLessThan(1.3);

    // Undo to before the grip: the atlas shape exactly, nothing held.
    world.restore(before);
    expect(world.held()).toBe(0);
    expect(same(liver, atlas.liver) && same(gallbladder, atlas.gallbladder) && same(segments, atlas.segments)).toBe(true);

    // Grasp the gallbladder and draw it down: it follows, its join to the liver tightens; let go, it settles back exactly.
    const g = world.grab(gb0, 'instrument', gallbladder[0])!;
    world.moveGrip(g, gb0.clone().add(new THREE.Vector3(0, -2, 1.5)));
    for (let i = 0; i < 120; i++) world.tick(1 / 60);
    expect(world3(gallbladder[0], gbI).distanceTo(gb0)).toBeGreaterThan(1);
    expect(status().gallbladder.tension).toBeGreaterThan(0.1);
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
});
