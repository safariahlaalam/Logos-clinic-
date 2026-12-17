import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import zanatomyIndex from '../public/models/anatomy/zanatomy-index.json';
import { buildSignalField, nerveIdentity, nerveKind, vesselKind, type SignalPart } from '@/lib/anatomy/conduction';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';

/** A tube from a to b, ends slightly overlapping its neighbours. */
function tube(a: THREE.Vector3, b: THREE.Vector3): THREE.Mesh {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(0.3, 0.3, len + 0.2, 8, Math.max(2, Math.round(len * 2)), true);
  const m = new THREE.Mesh(g);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.updateMatrixWorld(true);
  return m;
}
const ball = (c: THREE.Vector3, r: number) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 96, 64));
  m.position.copy(c);
  m.updateMatrixWorld(true);
  return m;
};
const v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
const part = (id: string, name: string, system: string, mesh: THREE.Mesh): SignalPart => ({ id, name, system, mesh });

// Cord at the top; root -> trunk -> two branches.
const nerves: SignalPart[] = [
  part('cord', 'Anterior horn of spinal cord', 'nervous', ball(v(0, 10.6), 1)),
  part('root', 'Root of test nerve', 'nervous', tube(v(0, 10), v(0, 7))),
  part('trunk', 'Test nerve trunk', 'nervous', tube(v(0, 7), v(0, 3))),
  part('a', 'Lateral branch of test nerve', 'nervous', tube(v(0, 3), v(-3, 0))),
  part('b', 'Medial branch of test nerve', 'nervous', tube(v(0, 3), v(3, 0))),
];

describe('nerve impulse', () => {
  it('goes distally into every branch and proximally only along its own path', () => {
    const fromBranch = buildSignalField(nerves, { mode: 'nerve', stimulusId: 'a' }, 0.25)!;
    expect([...fromBranch.reachedIds].sort()).toEqual(['a', 'root', 'trunk']);
    const fromTrunk = buildSignalField(nerves, { mode: 'nerve', stimulusId: 'trunk' }, 0.25)!;
    expect([...fromTrunk.reachedIds].sort()).toEqual(['a', 'b', 'root', 'trunk']);
    expect(fromTrunk.reachedIds.has('cord')).toBe(false);
  });

  it('a long nerve does not take in a sibling that leaves at its proximal junction', () => {
    const set: SignalPart[] = [
      part('cord', 'Anterior horn of spinal cord', 'nervous', ball(v(0, 12.6), 1)),
      part('root', 'Root of long nerve', 'nervous', tube(v(0, 12), v(0, 10))),
      part('long', 'Long nerve', 'nervous', tube(v(0, 10), v(0, 0))),
      part('sib', 'Sibling nerve', 'nervous', tube(v(0, 10), v(4, 8))),
      part('tip', 'Branch of long nerve', 'nervous', tube(v(0, 0), v(2, -2))),
      part('other', 'Dorsal branch of other nerve', 'nervous', tube(v(2, -2), v(4, -2))),
    ];
    const f = buildSignalField(set, { mode: 'nerve', stimulusId: 'long' }, 0.25)!;
    expect([...f.reachedIds].sort()).toEqual(['long', 'root', 'tip']);
    expect(f.cutOffIds.size).toBe(0);
    expect(nerveIdentity('Palmar branch of median nerve')).toBe('median');
    expect(nerveIdentity('Median nerve')).toBe('median');
    expect(nerveIdentity('Vagus nerve (X)')).toBe('vagus');
    expect(nerveIdentity('(Communicating branch of median nerve with ulnar nerve)')).toBe('median');
    expect(nerveIdentity('Posterior cord of brachial plexus')).toBeNull();
  });

  it('stops at an injury and lists what is cut off', () => {
    const f = buildSignalField(nerves, { mode: 'nerve', stimulusId: 'root', blockId: 'trunk' }, 0.25)!;
    expect([...f.reachedIds]).toEqual(['root']);
    expect([...f.cutOffIds].sort()).toEqual(['a', 'b']);
  });

  it('measures distance along the surface from the stimulus', () => {
    const f = buildSignalField(nerves, { mode: 'nerve', stimulusId: 'trunk' }, 0.25)!;
    const far = Math.max(...f.values.get(nerves[3].mesh)!);
    expect(far).toBeGreaterThan(5);
    expect(f.maxDistance).toBeGreaterThanOrEqual(far - 1 - 1e-3);
  });
});

describe('vessel flow', () => {
  const vessels: SignalPart[] = [
    part('lv', 'Left ventricle', 'cardiovascular', ball(v(0, 0), 2)),
    part('ao', 'Ascending aorta', 'cardiovascular', tube(v(0, 1.8), v(0, 6))),
    part('art', 'Test artery', 'cardiovascular', tube(v(0, 6), v(4, 6))),
    part('dist', 'Branch of test artery', 'cardiovascular', tube(v(4, 6), v(4, 2))),
    part('vn', 'Test vein', 'cardiovascular', tube(v(-1.4, 1.5), v(-5, 1.5))),
  ];

  it('runs from where arteries meet the heart, increasing outward', () => {
    const f = buildSignalField(vessels, { mode: 'artery' }, 0.25)!;
    expect([...f.reachedIds].sort()).toEqual(['ao', 'art', 'dist']);
    const minOf = (m: THREE.Mesh) => Math.min(...[...f.values.get(m)!].filter((x) => x > 0));
    expect(minOf(vessels[1].mesh)).toBeLessThan(minOf(vessels[2].mesh));
    expect(minOf(vessels[2].mesh)).toBeLessThan(minOf(vessels[3].mesh));
  });

  it('an occlusion cuts off the downstream branches; veins are separate', () => {
    const f = buildSignalField(vessels, { mode: 'artery', blockId: 'art' }, 0.25)!;
    expect([...f.reachedIds]).toEqual(['ao']);
    expect([...f.cutOffIds]).toEqual(['dist']);
    const veins = buildSignalField(vessels, { mode: 'vein' }, 0.25)!;
    expect([...veins.reachedIds]).toEqual(['vn']);
  });
});

describe('atlas classification', () => {
  const entries = parseStructureIndex(zanatomyIndex);
  it('sorts the atlas into nerves, brain and cord, arteries, veins and heart', () => {
    const k = (n: string, s: string) => [nerveKind(n, s), vesselKind(n, s)];
    expect(k('Median nerve', 'nervous')[0]).toBe('peripheral');
    expect(k('Anterior horn of spinal cord', 'nervous')[0]).toBe('cns');
    expect(k('Cornea', 'nervous')[0]).toBeNull();
    expect(k('Great saphenous vein', 'cardiovascular')[1]).toBe('vein');
    expect(k('Anterior temporal branch', 'cardiovascular')[1]).toBe('artery');
    expect(k('Left ventricle', 'cardiovascular')[1]).toBe('heart');
    const peripheral = entries.filter((e) => nerveKind(e.nameEn, e.system) === 'peripheral').length;
    const arteries = entries.filter((e) => vesselKind(e.nameEn, e.system) === 'artery').length;
    expect(peripheral).toBeGreaterThan(200);
    expect(arteries).toBeGreaterThan(300);
  });
});
