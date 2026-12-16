// The simulated wound on the real atlas abdominal wall (Z-Anatomy meshes, 1 unit = 1 cm):
// intact layers hold still, an incision gapes without tearing, retractors open it without
// tearing, and closing stitches it back without tearing. Behaviour checks of an approximate
// model, not a clinical validation.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { createTissueField } from '@/lib/studio/physics/tissueField';

type Surfaces = Parameters<typeof createTissueField>[0]['surfaces'];
const WALL = new Set(['skin', 'superficial_fascia', 'deep_fascia', 'muscles']);

async function load(file: string) {
  await MeshoptDecoder.ready;
  const b = fs.readFileSync(`public/models/anatomy/${file}`);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return new Promise<THREE.Group>((res, rej) =>
    loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', (g) => res(g.scene), rej)
  );
}

describe('simulated tissue on the atlas abdominal wall', () => {
  it('cuts, holds open and closes a right upper abdominal incision without tearing', async () => {
    const root = new THREE.Group();
    for (const f of ['zanatomy-regions.glb', 'zanatomy-muscular.glb']) root.add(await load(f));
    root.updateMatrixWorld(true);
    // The same selection as the abdomen region (y 88–122 cm, |x| ≤ 16 cm), wall layers only.
    const surfaces: Surfaces = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      let n: THREE.Object3D | null = m;
      while (n && !n.userData?.structureId) n = n.parent;
      const ud = n?.userData ?? {};
      if (!WALL.has(ud.layer)) return;
      const box = new THREE.Box3().setFromObject(m);
      const c = box.getCenter(new THREE.Vector3());
      if (c.y < 88 || c.y > 122 || Math.abs(c.x) > 16) return;
      const s = box.getSize(new THREE.Vector3());
      surfaces.push({ structureId: ud.structureId, nameEn: ud.nameEn, layer: ud.layer, mesh: m, box: [c.x, c.y, c.z, s.x, s.y, s.z] });
    });
    // An oblique line on the skin of the right upper abdomen, found by casting from the front.
    const skin = surfaces.filter((s) => s.layer === 'skin').map((s) => s.mesh);
    const ray = new THREE.Raycaster();
    const on = (x: number, y: number) => {
      ray.set(new THREE.Vector3(x, y, 60), new THREE.Vector3(0, 0, -1));
      return ray.intersectObjects(skin, false)[0];
    };
    const path: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const h = on(-3 - k, 113 - k * 0.6);
      if (h) path.push(h.point.clone());
    }
    expect(path.length).toBeGreaterThan(5);
    const hit = on(-6, 110)!;
    const outward = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).normalize();

    const field = createTissueField({ surfaces, path, outward, unitsPerCm: 1, radiusCm: 4.5, depthCm: 4, parent: root })!;
    expect(field).not.toBeNull();
    const kinds = field.layers.map((l) => l.kind);
    expect(kinds[0]).toBe('skin');
    expect(kinds).toContain('muscle');
    const run = (ticks: number) => {
      let tears = 0;
      for (let i = 0; i < ticks; i++) tears += field.tick(1 / 60).tears.filter((t) => t.kind === 'tissue').length;
      return tears;
    };
    expect(run(60)).toBe(0); // intact
    expect(field.cut(path, outward)).toBeGreaterThan(20);
    expect(run(90)).toBe(0); // the incision gapes
    field.retract(5);
    expect(field.held()).toBe(2);
    expect(run(120)).toBe(0); // held open
    // Retractors stop where the tissue resists rather than hunting, so the held wound comes to rest.
    run(240);
    expect(field.held()).toBe(2);
    expect(field.tick(1 / 60).moving).toBe(false);
    field.close();
    expect(field.stats().sutures).toBeGreaterThan(20);
    expect(run(240)).toBe(0); // stitched
    // Every drawn surface (layers and their cut faces) has finite positions.
    for (const m of field.meshes) {
      const p = m.geometry.getAttribute('position');
      if (p) expect(Array.from(p.array as ArrayLike<number>).every(Number.isFinite)).toBe(true);
    }
    // The layers' normals (computed directly from the solver each frame) match three.js's own.
    for (const m of field.meshes.filter((x) => x.geometry.index && x.geometry.getAttribute('color'))) {
      const own = m.geometry.getAttribute('normal').array as Float32Array;
      const ref = m.geometry.clone();
      ref.deleteAttribute('normal');
      ref.computeVertexNormals();
      const want = ref.getAttribute('normal').array as Float32Array;
      let worst = 0;
      for (let i = 0; i < want.length; i++) worst = Math.max(worst, Math.abs(own[i] - want[i]));
      expect(worst).toBeLessThan(1e-3); // 64-bit solver positions against their 32-bit copy
    }
    field.dispose();
  }, 120_000);
});
