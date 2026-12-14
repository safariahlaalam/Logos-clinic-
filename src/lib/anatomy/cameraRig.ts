// Camera maths for the anatomy viewer. Zoom works on the point under the pointer,
// and every move is measured against the bounds of what is shown, so the anatomy
// cannot be zoomed, panned or reset out of view.
import * as THREE from 'three';

/** What is currently shown: its centre, its size and the radius of the sphere around it. */
export interface ViewHome {
  center: THREE.Vector3;
  radius: number;
  size: THREE.Vector3;
}

export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export type ViewPreset = 'anterior' | 'posterior' | 'left' | 'right' | 'superior';

export function homeFromBox(box: THREE.Box3): ViewHome {
  const size = box.getSize(new THREE.Vector3());
  return { center: box.getCenter(new THREE.Vector3()), radius: Math.max(size.length() / 2, 0.01), size };
}

/** Distance from the centre at which the whole box fits, whatever the canvas shape. */
export function fitDistance(size: THREE.Vector3, fovDeg: number, aspect: number, margin = 1.12): number {
  const halfV = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const halfH = halfV * Math.max(aspect, 0.1);
  // Any side may face the camera, so the wider of x and z counts as the width.
  const width = Math.max(size.x, size.z);
  return Math.max(size.y / 2 / halfV, width / 2 / halfH) * margin + Math.min(size.x, size.z) / 2;
}

export function zoomLimits(home: ViewHome, fit: number): { min: number; max: number } {
  return { min: Math.max(home.radius * 0.012, 0.012), max: fit * 2.2 };
}

/**
 * Moves the camera towards (scale < 1) or away from (scale > 1) the pivot. The pivot
 * keeps its place on screen. Zooming out brings the anatomy back to the middle.
 */
export function zoomAbout(pose: CameraPose, pivot: THREE.Vector3, scale: number, home: ViewHome, fit: number): CameraPose {
  const { min, max } = zoomLimits(home, fit);
  const dist = pose.position.distanceTo(pivot);
  if (dist < 1e-6) return { position: pose.position.clone(), target: pose.target.clone() };
  const s = THREE.MathUtils.clamp(dist * scale, Math.min(min, dist), Math.max(max, min)) / dist;
  const position = pose.position.clone().sub(pivot).multiplyScalar(s).add(pivot);
  const target = pose.target.clone().sub(pivot).multiplyScalar(s).add(pivot);
  if (scale > 1) {
    const back = THREE.MathUtils.smoothstep(position.distanceTo(home.center), fit * 0.35, fit * 0.95);
    const shift = home.center.clone().sub(target).multiplyScalar(back * Math.min(1, (scale - 1) * 5));
    position.add(shift);
    target.add(shift);
  }
  const away = position.distanceTo(target);
  if (away > max) position.sub(target).multiplyScalar(max / away).add(target);
  return { position, target };
}

/** Keeps the orbit centre on the anatomy after a pan; camera and centre move together. Null when nothing needs to move. */
export function clampPan(pose: CameraPose, home: ViewHome): CameraPose | null {
  const half = home.size.clone().multiplyScalar(0.5).addScalar(home.radius * 0.04);
  const target = pose.target.clone().clamp(home.center.clone().sub(half), home.center.clone().add(half));
  if (target.distanceToSquared(pose.target) < 1e-12) return null;
  const shift = target.clone().sub(pose.target);
  return { target, position: pose.position.clone().add(shift) };
}

/** Near and far planes for a camera position: close enough to inspect a surface without cutting it open. */
export function depthRange(pose: CameraPose, home: ViewHome): { near: number; far: number } {
  const toCentre = pose.position.distanceTo(home.center);
  const gap = Math.max(toCentre - home.radius, pose.position.distanceTo(pose.target) * 0.04);
  return { near: THREE.MathUtils.clamp(gap * 0.5, 0.002, 1), far: toCentre + home.radius * 2 + 1 };
}

export function presetPose(preset: ViewPreset, home: ViewHome, fit: number): CameraPose {
  const dir: Record<ViewPreset, [number, number, number]> = {
    anterior: [0, 0.03, 1],
    posterior: [0, 0.03, -1],
    left: [1, 0.03, 0],
    right: [-1, 0.03, 0],
    superior: [0, 1, 0.02],
  };
  const target = home.center.clone();
  return { target, position: new THREE.Vector3(...dir[preset]).normalize().multiplyScalar(fit).add(target) };
}

/** A pose part of the way between two others, swinging around the target rather than through it. */
export function lerpPose(a: CameraPose, b: CameraPose, t: number): CameraPose {
  const sa = new THREE.Spherical().setFromVector3(a.position.clone().sub(a.target));
  const sb = new THREE.Spherical().setFromVector3(b.position.clone().sub(b.target));
  let turn = sb.theta - sa.theta;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  const s = new THREE.Spherical(
    sa.radius * Math.pow(sb.radius / Math.max(sa.radius, 1e-6), t),
    THREE.MathUtils.lerp(sa.phi, sb.phi, t),
    sa.theta + turn * t
  ).makeSafe();
  const target = a.target.clone().lerp(b.target, t);
  return { target, position: new THREE.Vector3().setFromSpherical(s).add(target) };
}
