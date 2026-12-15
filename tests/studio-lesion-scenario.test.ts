import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import zanatomyIndex from '../public/models/anatomy/zanatomy-index.json';
import { deepestInteriorPoint, illustrativeLesionGeometry, isInside } from '@/lib/anatomy/lesionPlacement';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';
import { REST_POSE, poseAt, stageStartPose } from '@/lib/studio/scenario';
import { LIVER_SEGMENT_6_LESION as S } from '@/lib/studio/scenarios/liverLesion';

const names = new Set(parseStructureIndex(zanatomyIndex).map((e) => e.nameEn));

describe('liver lesion scenario content', () => {
  it('is a draft with the eight stages of spec 6.1 and real references', () => {
    expect(S.review.status).toBe('draft');
    expect(S.stages.map((s) => s.id)).toEqual(['orientation', 'exposure', 'deep', 'organ', 'lesion', 'resection', 'inspection', 'closure']);
    for (const r of S.references) expect(r.url).toMatch(/^https:\/\//);
    for (const s of S.stages) {
      expect(s.title.en && s.title.ar && s.explanation.ar && s.patient.ar).toBeTruthy();
      expect(s.keys.length).toBeGreaterThan(0);
    }
  });

  it('names only structures that are in the atlas', () => {
    expect(names.has(S.organ)).toBe(true);
    expect(S.segments.map((x) => x.couinaud)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    for (const seg of S.segments) expect(names.has(seg.name)).toBe(true);
    expect(S.segments.find((x) => x.name === S.host)?.couinaud).toBe('6');
    for (const s of S.stages) for (const n of s.solid) expect(names.has(n), n).toBe(true);
    expect(new Set(S.segments.map((x) => x.colour)).size).toBe(8);
  });

  it('every stage changes the 3D scene', () => {
    S.stages.forEach((s, i) => {
      const from = stageStartPose(S, i);
      const to = poseAt(from, s.keys, 1);
      expect(JSON.stringify(to), s.id).not.toBe(JSON.stringify(from));
    });
  });
});

describe('scenario poses', () => {
  it('blends through keyframes and holds the last one', () => {
    const keys = [{ at: 0.5, pose: { wall: 0 } }, { at: 1, pose: { lesion: 1 } }];
    expect(poseAt(REST_POSE, keys, 0)).toEqual(REST_POSE);
    expect(poseAt(REST_POSE, keys, 0.25).wall).toBeCloseTo(0.5);
    expect(poseAt(REST_POSE, keys, 0.5)).toMatchObject({ wall: 0, lesion: 0 });
    expect(poseAt(REST_POSE, keys, 0.75).lesion).toBeCloseTo(0.5);
    expect(poseAt(REST_POSE, keys, 2)).toMatchObject({ wall: 0, lesion: 1 });
  });

  it('starts each stage where the previous one ended', () => {
    const end = stageStartPose(S, S.stages.length);
    expect(end).toMatchObject({ wall: 1, removed: 1, segments: 0, slice: 0 });
    const resection = stageStartPose(S, S.stages.findIndex((s) => s.id === 'resection'));
    expect(resection).toMatchObject({ wall: 0, segments: 1, slice: 1, lesion: 1, specimen: 0 });
  });
});

describe('lesion placement', () => {
  it('finds the inside of a closed mesh, not the hole of a ring', () => {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(2, 24, 16));
    ball.position.set(5, 0, 0);
    const inBall = deepestInteriorPoint([ball])!;
    expect(inBall.centre.distanceTo(new THREE.Vector3(5, 0, 0))).toBeLessThan(0.6);
    expect(inBall.clearance).toBeGreaterThan(1.4);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 1, 16, 48));
    const inRing = deepestInteriorPoint([ring])!;
    expect(Math.hypot(inRing.centre.x, inRing.centre.y)).toBeGreaterThan(1.8);
    const tris: THREE.Triangle[] = [];
    const pos = ring.geometry.getAttribute('position');
    const idx = ring.geometry.getIndex()!;
    for (let i = 0; i < idx.count; i += 3) {
      const v = (n: number) => new THREE.Vector3().fromBufferAttribute(pos, idx.getX(n));
      tris.push(new THREE.Triangle(v(i), v(i + 1), v(i + 2)));
    }
    expect(isInside(new THREE.Vector3(0, 0, 0), tris)).toBe(false);
    expect(isInside(new THREE.Vector3(3, 0, 0), tris)).toBe(true);
  });

  it('makes a lesion about the requested size', () => {
    const g = illustrativeLesionGeometry(1);
    g.computeBoundingSphere();
    expect(g.boundingSphere!.radius).toBeGreaterThan(0.95);
    expect(g.boundingSphere!.radius).toBeLessThan(1.2);
  });
});
