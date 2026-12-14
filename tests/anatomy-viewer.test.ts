import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { clampPan, depthRange, fitDistance, homeFromBox, lerpPose, presetPose, zoomAbout, zoomLimits, type CameraPose } from '@/lib/anatomy/cameraRig';
import { longAxis, repairWinding, windingAgreement } from '@/lib/anatomy/geometryRepair';
import { defaultQuality, movingPixelRatio, readQuality, saveQuality } from '@/lib/anatomy/renderQuality';
import { tissueOf } from '@/lib/anatomy/tissueMaterials';

const FOV = 42;
/** The head sits far above the middle of the body: the region that used to leave the screen. */
const head = homeFromBox(new THREE.Box3(new THREE.Vector3(-0.15, 1.2, -0.2), new THREE.Vector3(0.15, 1.6, 0.2)));
const body = homeFromBox(new THREE.Box3(new THREE.Vector3(-0.8, -1.6, -0.3), new THREE.Vector3(0.8, 1.6, 0.3)));

function camera(pose: CameraPose, aspect = 1.6) {
  const c = new THREE.PerspectiveCamera(FOV, aspect, 0.01, 100);
  c.position.copy(pose.position);
  c.lookAt(pose.target);
  c.updateMatrixWorld();
  return c;
}
const onScreen = (pose: CameraPose, p: THREE.Vector3) => p.clone().project(camera(pose));

describe('anatomy camera', () => {
  it('frames the chosen region from every side', () => {
    const fit = fitDistance(head.size, FOV, 1.6);
    for (const side of ['anterior', 'posterior', 'left', 'right', 'superior'] as const) {
      const at = onScreen(presetPose(side, head, fit), head.center);
      expect(Math.hypot(at.x, at.y)).toBeLessThan(0.01);
    }
  });

  it('fits the whole body on wide and narrow screens', () => {
    for (const aspect of [0.5, 1, 2.2]) {
      const pose = presetPose('anterior', body, fitDistance(body.size, FOV, aspect));
      const cam = camera(pose, aspect);
      for (const x of [-0.8, 0.8]) for (const y of [-1.6, 1.6]) {
        const p = new THREE.Vector3(x, y, 0).project(cam);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps the point under the pointer in place while zooming in, and never passes through it', () => {
    const fit = fitDistance(body.size, FOV, 1.6);
    const eye = new THREE.Vector3(0.05, 1.45, 0.25);
    let pose = presetPose('anterior', body, fit);
    const before = onScreen(pose, eye);
    for (let i = 0; i < 80; i++) pose = zoomAbout(pose, eye, 0.85, body, fit);
    const after = onScreen(pose, eye);
    expect(after.x).toBeCloseTo(before.x, 4);
    expect(after.y).toBeCloseTo(before.y, 4);
    expect(pose.position.distanceTo(eye)).toBeGreaterThanOrEqual(zoomLimits(body, fit).min * 0.999);
  });

  it('brings the anatomy back to the middle when zooming out, however far', () => {
    const fit = fitDistance(body.size, FOV, 1.6);
    const toe = new THREE.Vector3(0.3, -1.5, 0.2);
    let pose = presetPose('anterior', body, fit);
    for (let i = 0; i < 40; i++) pose = zoomAbout(pose, toe, 0.85, body, fit);
    for (let i = 0; i < 120; i++) pose = zoomAbout(pose, toe, 1.15, body, fit);
    const c = onScreen(pose, body.center);
    expect(Math.hypot(c.x, c.y)).toBeLessThan(0.15);
    expect(pose.position.distanceTo(pose.target)).toBeLessThanOrEqual(zoomLimits(body, fit).max * 1.001);
    const { near, far } = depthRange(pose, body);
    const d = pose.position.distanceTo(body.center);
    expect(near).toBeLessThan(d - body.radius);
    expect(far).toBeGreaterThan(d + body.radius);
  });

  it('stops a pan at the edge of the anatomy', () => {
    const pose = { target: new THREE.Vector3(9, 0, 0), position: new THREE.Vector3(9, 0, 4) };
    const back = clampPan(pose, body)!;
    expect(back.target.x).toBeLessThan(1);
    expect(back.position.clone().sub(back.target).z).toBeCloseTo(4);
    expect(clampPan({ target: body.center.clone(), position: pose.position }, body)).toBeNull();
  });

  it('swings around the model rather than through it', () => {
    const fit = fitDistance(body.size, FOV, 1.6);
    const mid = lerpPose(presetPose('anterior', body, fit), presetPose('posterior', body, fit), 0.5);
    expect(mid.position.distanceTo(mid.target)).toBeCloseTo(fit, 1);
  });
});

describe('mirrored surfaces', () => {
  it('turns a mirrored mesh right side out once, without moving it', () => {
    const g = new THREE.SphereGeometry(1, 16, 12);
    expect(repairWinding(g)).toBe(false);
    const idx = g.getIndex()!;
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, b);
    }
    const shape = Array.from(g.getAttribute('position').array);
    expect(windingAgreement(g)).toBeLessThan(0);
    expect(repairWinding(g)).toBe(true);
    expect(windingAgreement(g)).toBeGreaterThan(0.9);
    expect(repairWinding(g)).toBe(false);
    expect(Array.from(g.getAttribute('position').array)).toEqual(shape);
  });

  it('finds the long axis of a muscle belly', () => {
    const g = new THREE.CylinderGeometry(0.2, 0.2, 4, 12, 6).rotateZ(Math.PI / 2);
    expect(Math.abs(longAxis(g)[0])).toBeGreaterThan(0.99);
  });
});

describe('tissues', () => {
  it('reads the tissue from the atlas', () => {
    expect(tissueOf('Flexion', 'Biceps brachii', 'muscles')).toBe('muscle');
    expect(tissueOf('Tendon', 'Biceps brachii', 'muscles')).toBe('tendon');
    expect(tissueOf('Trapezius', 'Left ventricle', 'vascular')).toBe('heart');
    expect(tissueOf('Organ', 'Liver', 'organs')).toBe('liver');
    expect(tissueOf('Ligament', 'Liver', 'organs')).toBe('ligament');
    expect(tissueOf('Organ-4', 'Left medial segment of liver (IV)', 'organs')).toBe('liver');
    expect(tissueOf('Organ', 'Spleen', 'lymphatic')).toBe('spleen');
    expect(tissueOf('Pulmonary artery', 'Pulmonary trunk', 'vascular')).toBe('vein');
  });
  it('leaves a surface alone when the atlas does not say what it is', () => {
    expect(tissueOf('Black', 'Hair', 'skin')).toBeNull();
  });
});

describe('drawing quality', () => {
  it('starts phones and small machines light, and never above the full size', () => {
    expect(defaultQuality({ cores: 8, memoryGb: 8, touchOnly: true })).toBe('performance');
    expect(defaultQuality({ cores: 4, memoryGb: 16 })).toBe('performance');
    expect(defaultQuality({ cores: 12, memoryGb: 16 })).toBe('balanced');
    expect(movingPixelRatio(1.5, 1.5, 60)).toBeLessThan(1.5);
    expect(movingPixelRatio(1.5, 1.5, 10)).toBe(1.5);
    expect(movingPixelRatio(0.6, 1, 200)).toBe(0.6);
  });
  it('remembers a choice and ignores a damaged one', () => {
    const box = new Map<string, string>();
    const storage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
    expect(readQuality(storage)).toBeNull();
    saveQuality(storage, { id: 'high', light: false });
    expect(readQuality(storage)).toEqual({ id: 'high', light: false });
    box.forEach((_, k) => box.set(k, '{broken'));
    expect(readQuality(storage)).toBeNull();
  });
});
