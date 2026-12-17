import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ANATOMICAL_LAYERS } from '@/lib/anatomy/anatomyCatalog';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';
import {
  angleDeg,
  clipPlaneFromSpec,
  emptyHiddenHistory,
  hideStructures,
  loadWorkspaces,
  MAX_WORKSPACES,
  newClipPlane,
  parseWorkspaces,
  redoHidden,
  restoreAllStructures,
  setHiddenStructures,
  showStructures,
  storeWorkspaces,
  structureTree,
  undoHidden,
  WORKSPACES_KEY,
  type SavedWorkspace,
} from '@/lib/anatomy/workspaceTools';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = new THREE.Box3(v(-1, 0, -2), v(1, 4, 2));

describe('hidden structures with undo and redo', () => {
  it('hides, shows, restores and walks the history both ways', () => {
    let h = emptyHiddenHistory();
    h = hideStructures(h, ['b', 'a']);
    expect(h.present).toEqual(['a', 'b']);
    h = hideStructures(h, ['c']);
    h = showStructures(h, ['a']);
    expect(h.present).toEqual(['b', 'c']);
    h = undoHidden(h);
    expect(h.present).toEqual(['a', 'b', 'c']);
    h = undoHidden(undoHidden(h));
    expect(h.present).toEqual([]);
    expect(undoHidden(h)).toBe(h);
    h = redoHidden(redoHidden(h));
    expect(h.present).toEqual(['a', 'b', 'c']);
    h = restoreAllStructures(h);
    expect(h.present).toEqual([]);
    expect(h.future).toEqual([]);
    expect(undoHidden(h).present).toEqual(['a', 'b', 'c']);
  });

  it('replaces the whole set in one undoable step', () => {
    const h = setHiddenStructures(hideStructures(emptyHiddenHistory(), ['a']), ['c', 'b', 'c']);
    expect(h.present).toEqual(['b', 'c']);
    expect(undoHidden(h).present).toEqual(['a']);
  });

  it('ignores changes that change nothing, so undo is never a no-op', () => {
    const h = hideStructures(emptyHiddenHistory(), ['a']);
    expect(hideStructures(h, ['a'])).toBe(h);
    expect(showStructures(h, ['zzz'])).toBe(h);
  });
});

describe('clipping planes', () => {
  it('cuts away the side the plane faces, and the other side when flipped', () => {
    const axial = clipPlaneFromSpec({ ...newClipPlane('axial', 'p'), t: 0.25 }, box);
    // Model spans y 0..4: the cut sits at y = 1, keeping what is below.
    expect(axial.distanceToPoint(v(0, 0.5, 0))).toBeGreaterThan(0);
    expect(axial.distanceToPoint(v(0, 1.5, 0))).toBeLessThan(0);
    const flipped = clipPlaneFromSpec({ ...newClipPlane('axial', 'p'), t: 0.25, flip: true }, box);
    expect(flipped.distanceToPoint(v(0, 0.5, 0))).toBeLessThan(0);
    expect(flipped.distanceToPoint(v(0, 1.5, 0))).toBeGreaterThan(0);
  });

  it('keeps everything at the far end, and spans the model for each axis', () => {
    for (const axis of ['axial', 'sagittal', 'coronal'] as const) {
      const keepAll = clipPlaneFromSpec({ ...newClipPlane(axis, 'p'), t: 1 }, box);
      for (const corner of [box.min, box.max]) expect(keepAll.distanceToPoint(corner)).toBeGreaterThanOrEqual(-1e-9);
    }
    const sag = clipPlaneFromSpec({ ...newClipPlane('sagittal', 'p'), t: 0.5 }, box);
    expect(sag.distanceToPoint(v(-0.5, 2, 0))).toBeGreaterThan(0);
    expect(sag.distanceToPoint(v(0.5, 2, 0))).toBeLessThan(0);
  });

  it('tilts into an oblique plane', () => {
    const p = clipPlaneFromSpec({ ...newClipPlane('axial', 'p'), tiltA: 45 }, box);
    expect(Math.abs(p.normal.y)).toBeCloseTo(Math.SQRT1_2, 5);
    expect(Math.abs(p.normal.z)).toBeCloseTo(Math.SQRT1_2, 5);
  });
});

describe('angle measurement', () => {
  it('measures the angle at the middle point', () => {
    expect(angleDeg(v(1, 0, 0), v(0, 0, 0), v(0, 1, 0))).toBe(90);
    expect(angleDeg(v(1, 0, 0), v(0, 0, 0), v(1, 1, 0))).toBe(45);
    expect(angleDeg(v(2, 0, 0), v(0, 0, 0), v(-3, 0, 0))).toBe(180);
    expect(angleDeg(v(0, 0, 0), v(0, 0, 0), v(1, 0, 0))).toBeNull();
  });
});

describe('structure tree over the real model', () => {
  const index = parseStructureIndex(
    JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public/models/anatomy/zanatomy-index.json'), 'utf8'))
  );

  it('groups every structure once, by layer, with left and right on one row', () => {
    const tree = structureTree(index, null);
    const ids = [...tree.values()].flatMap((rows) => rows.flatMap((r) => r.items.map((i) => i.id)));
    expect(ids.length).toBe(index.length);
    expect(new Set(ids).size).toBe(index.length);
    expect([...tree.keys()].every((k) => ANATOMICAL_LAYERS.some((l) => l.id === k))).toBe(true);
    const femur = [...tree.get('skeleton')!].find((r) => r.name === 'Femur')!;
    expect(femur.items.map((i) => i.side)).toEqual(['right', 'left']);
  });

  it('filters by name and by region', () => {
    const tree = structureTree(index, null, 'coronary');
    const names = [...tree.values()].flat().map((r) => r.name);
    expect(names).toContain('Right coronary artery');
    expect(names.every((n) => n.toLowerCase().includes('coronary'))).toBe(true);
    const one = index.find((e) => e.nameEn === 'Gallbladder')!;
    const only = structureTree(index, new Set([one.id]));
    expect([...only.values()].flat()).toEqual([{ name: 'Gallbladder', items: [{ id: one.id, side: one.side }] }]);
  });
});

describe('saved workspaces', () => {
  const layers = Object.fromEntries(ANATOMICAL_LAYERS.map((l) => [l.id, { visible: true, opacity: 1 }]));
  const good: SavedWorkspace = {
    id: 'w1',
    name: 'Coronary view',
    savedAt: '2026-12-15T10:00:00.000Z',
    state: {
      regionId: 'heart',
      bundleId: 'adult-whole-body-zanatomy',
      viewMode: 'dissection',
      camera: { position: [0, 1, 2], target: [0, 1, 0] },
      layers: layers as SavedWorkspace['state']['layers'],
      hidden: ['x'],
      isolated: null,
      selected: 'y',
      explode: 0.2,
      clipOn: true,
      clips: [newClipPlane('coronal', 'c1')],
      pathwayId: null,
      labels: false,
    },
  };

  it('round-trips through storage and drops malformed entries', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, val: string) => void store.set(k, val) };
    storeWorkspaces(storage, [good]);
    expect(loadWorkspaces(storage)).toEqual([good]);
    store.set(WORKSPACES_KEY, JSON.stringify([good, { id: 'bad' }, { ...good, id: 'w2', state: { ...good.state, camera: { position: [0, 'x', 0] } } }]));
    expect(loadWorkspaces(storage).map((w) => w.id)).toEqual(['w1']);
    store.set(WORKSPACES_KEY, '{not json');
    expect(loadWorkspaces(storage)).toEqual([]);
  });

  it('clamps values and caps the list', () => {
    const wild = { ...good, state: { ...good.state, explode: 9, clips: [{ ...newClipPlane('axial', 'a'), t: 4, tiltA: 500 }] } };
    const [w] = parseWorkspaces([wild]);
    expect(w.state.explode).toBe(1);
    expect(w.state.clips[0].t).toBe(1);
    expect(w.state.clips[0].tiltA).toBe(90);
    const many = Array.from({ length: MAX_WORKSPACES + 5 }, (_, i) => ({ ...good, id: `w${i}` }));
    expect(parseWorkspaces(many).length).toBe(MAX_WORKSPACES);
  });
});
