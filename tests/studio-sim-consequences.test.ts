import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { signalInput, type SignalPart } from '@/lib/anatomy/conduction';
import { computeSignal } from '@/lib/anatomy/signalCore';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';
import { parsePcsCatalogue } from '@/lib/studio/pcsCatalogue';
import { composeProcedure } from '@/lib/studio/sim/compose';
import { affectedFrom, affectedMap, consequenceKind, traceRequest, type Consequence } from '@/lib/studio/sim/consequences';
import { act, restore, snapshot, startSession, type Divided, type SimHit } from '@/lib/studio/sim/session';

const root = join(__dirname, '..');
const entries = parseStructureIndex(JSON.parse(readFileSync(join(root, 'public/models/anatomy/zanatomy-index.json'), 'utf8')));
const cat = parsePcsCatalogue(JSON.parse(readFileSync(join(root, 'public/terminology/procedures-icd10pcs.json'), 'utf8')))!;
const plan = (code: string) => {
  const i = cat.codes.indexOf(code);
  return composeProcedure({ code, title: cat.titles[i], bodyPart: cat.parts[i] >= 0 ? cat.bodyParts[cat.parts[i]] : null }, entries)!;
};

function tube(a: THREE.Vector3, b: THREE.Vector3): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, len + 0.2, 8, Math.max(2, Math.round(len * 2)), true));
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

const trace = (parts: SignalPart[], d: Divided) => {
  const req = traceRequest(d);
  return affectedFrom(d, computeSignal(signalInput(parts, req).input, req, 0.25));
};

describe('divided structures in the session', () => {
  it('records a nerve cut by mistake and an artery cut, and undo takes them back', () => {
    const s = startSession(plan('0FT44ZZ'));
    const before = snapshot(s);
    const nerve: SimHit = { structureId: 'vn', name: 'Vagus nerve (X)', kind: 'nerve', role: 'protect' };
    const artery: SimHit = { structureId: 'ha', name: 'Proper hepatic artery', kind: 'artery', role: 'protect', calibre: 0.5 };
    act(s, { type: 'stroke', tool: 'scalpel', hits: [nerve], onWall: false, length: 1 });
    act(s, { type: 'stroke', tool: 'scalpel', hits: [artery], onWall: false, length: 1 });
    expect(s.divided).toEqual([
      { structureId: 'vn', name: 'Vagus nerve (X)', kind: 'nerve', planned: false },
      { structureId: 'ha', name: 'Proper hepatic artery', kind: 'artery', planned: false },
    ]);
    act(s, { type: 'stroke', tool: 'scalpel', hits: [nerve], onWall: false, length: 1 });
    expect(s.divided).toHaveLength(2);
    restore(s, before);
    expect(s.divided).toEqual([]);
  });
});

describe('what lies beyond a cut', () => {
  it('a nerve: its branches away from the spinal cord, not the path back to it', () => {
    const nerves = [
      part('cord', 'Anterior horn of spinal cord', 'nervous', ball(v(0, 10.6), 1)),
      part('root', 'Root of test nerve', 'nervous', tube(v(0, 10), v(0, 7))),
      part('trunk', 'Test nerve trunk', 'nervous', tube(v(0, 7), v(0, 3))),
      part('a', 'Lateral branch of test nerve', 'nervous', tube(v(0, 3), v(-3, 0))),
      part('b', 'Medial branch of test nerve', 'nervous', tube(v(0, 3), v(3, 0))),
    ];
    expect(trace(nerves, { structureId: 'trunk', name: 'Test nerve trunk', kind: 'nerve', planned: false }).sort()).toEqual(['a', 'b']);
    expect(trace(nerves, { structureId: 'a', name: 'Lateral branch', kind: 'nerve', planned: false })).toEqual([]);
  });

  it('an artery: the arteries flow from the heart reaches only through it', () => {
    const vessels = [
      part('lv', 'Left ventricle', 'cardiovascular', ball(v(0, 11), 1.2)),
      part('aorta', 'Ascending aorta', 'cardiovascular', tube(v(0, 10), v(0, 6))),
      part('art', 'Test artery', 'cardiovascular', tube(v(0, 6), v(0, 2))),
      part('br', 'Branch of test artery', 'cardiovascular', tube(v(0, 2), v(3, 0))),
      part('side', 'Side artery', 'cardiovascular', tube(v(0, 6), v(4, 6))),
    ];
    expect(trace(vessels, { structureId: 'art', name: 'Test artery', kind: 'artery', planned: false })).toEqual(['br']);
  });

  it('maps each affected structure to the kind of change, the first cause first', () => {
    const d = (id: string, kind: Divided['kind']): Divided => ({ structureId: id, name: id, kind, planned: false });
    expect(consequenceKind(d('x', 'artery'))).toBe('perfusion');
    expect(consequenceKind(d('x', 'vein'))).toBe('drainage');
    expect(consequenceKind(d('x', 'nerve'))).toBe('conduction');
    const list: Consequence[] = [
      { cause: d('a', 'artery'), kind: 'perfusion', affectedIds: ['p', 'q'] },
      { cause: d('n', 'nerve'), kind: 'conduction', affectedIds: ['q', 'r'] },
    ];
    expect([...affectedMap(list)]).toEqual([
      ['p', 'perfusion'],
      ['q', 'perfusion'],
      ['r', 'conduction'],
    ]);
    expect(affectedFrom(d('a', 'artery'), null)).toEqual([]);
  });
});
