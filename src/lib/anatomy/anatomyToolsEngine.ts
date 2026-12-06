// src/lib/anatomy/anatomyToolsEngine.ts
import * as THREE from 'three';

export type CameraPresetId =
  | 'anterior'
  | 'posterior'
  | 'lateral_left'
  | 'lateral_right'
  | 'superior'
  | 'inferior';

export type ClippingAxis = 'axial' | 'sagittal' | 'coronal';

export interface AnatomyMeasurement {
  id: string;
  start: [number, number, number];
  end: [number, number, number];
  distanceMm: number;
  label?: string;
}

export interface AnatomyPinAnnotation {
  id: string;
  structureId: string;
  structureName: string;
  position: [number, number, number];
  normal: [number, number, number];
  category: 'lesion' | 'stenosis' | 'fracture' | 'note' | 'arrow';
  title: string;
  note: string;
  colorHex: string;
  createdAt: string;
  /** Always explicit: clinical annotation, never an automated diagnosis */
  disclaimer: 'CLINICAL_ANNOTATION_NOT_AUTOMATED_DIAGNOSIS';
}

export class AnatomyToolsEngine {
  private readonly clippingPlanes: Record<ClippingAxis, THREE.Plane> = {
    axial: new THREE.Plane(new THREE.Vector3(0, -1, 0), 100),
    sagittal: new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100),
    coronal: new THREE.Plane(new THREE.Vector3(0, 0, -1), 100),
  };

  private readonly activeAxes = new Set<ClippingAxis>();
  private readonly worldUnitsToMm: number;

  /**
   * @param worldUnitsToMm Conversion factor from model meters/units to millimeters (default: 1000 for 1 unit = 1 meter)
   */
  constructor(worldUnitsToMm = 1000) {
    this.worldUnitsToMm = worldUnitsToMm;
  }

  setClippingPlane(
    renderer: THREE.WebGLRenderer,
    axis: ClippingAxis,
    enabled: boolean,
    normalizedOffset: number, // -1 .. +1 across bounding box
    bounds: THREE.Box3
  ): void {
    renderer.localClippingEnabled = true;
    const min = bounds.min;
    const max = bounds.max;
    const clamped = Math.max(-1, Math.min(1, normalizedOffset));
    const t = (clamped + 1) / 2;

    if (enabled) {
      this.activeAxes.add(axis);
      if (axis === 'axial') {
        this.clippingPlanes.axial.constant = THREE.MathUtils.lerp(min.y, max.y, t);
      } else if (axis === 'sagittal') {
        this.clippingPlanes.sagittal.constant = THREE.MathUtils.lerp(min.x, max.x, t);
      } else {
        this.clippingPlanes.coronal.constant = THREE.MathUtils.lerp(min.z, max.z, t);
      }
    } else {
      this.activeAxes.delete(axis);
    }

    renderer.clippingPlanes = Array.from(this.activeAxes).map(
      (a) => this.clippingPlanes[a]
    );
  }

  resetClipping(renderer: THREE.WebGLRenderer): void {
    this.activeAxes.clear();
    renderer.clippingPlanes = [];
  }

  /**
   * Non-destructive radial explode view relative to anatomical center.
   * factor: 0 (anatomical position) -> 1 (exploded)
   */
  applyExplode(root: THREE.Object3D, factor: number): void {
    const safeFactor = Math.max(0, Math.min(1, factor));
    const center = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (!mesh.userData.originalPosition) {
        mesh.userData.originalPosition = mesh.position.clone();
      }
      const orig = mesh.userData.originalPosition as THREE.Vector3;

      if (safeFactor === 0) {
        mesh.position.copy(orig);
        return;
      }

      if (!mesh.userData.explodeDirection) {
        const meshCenter = new THREE.Box3()
          .setFromObject(mesh)
          .getCenter(new THREE.Vector3());
        const dir = meshCenter.sub(center);
        if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
        dir.normalize();
        mesh.userData.explodeDirection = dir;
      }

      const dir = mesh.userData.explodeDirection as THREE.Vector3;
      const displacement = safeFactor * 0.35;
      mesh.position.copy(orig).addScaledVector(dir, displacement);
    });
  }

  computeMeasurement(
    start: THREE.Vector3,
    end: THREE.Vector3,
    label?: string
  ): AnatomyMeasurement {
    const distUnits = start.distanceTo(end);
    const distanceMm = Number((distUnits * this.worldUnitsToMm).toFixed(1));
    return {
      id: `meas_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      start: [start.x, start.y, start.z],
      end: [end.x, end.y, end.z],
      distanceMm,
      label,
    };
  }

  getCameraPresetPose(
    preset: CameraPresetId,
    bounds: THREE.Box3
  ): { position: THREE.Vector3; target: THREE.Vector3 } {
    const target = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.5);
    const dist = maxDim * 1.9;

    const offsets: Record<CameraPresetId, THREE.Vector3> = {
      anterior: new THREE.Vector3(0, 0, dist),
      posterior: new THREE.Vector3(0, 0, -dist),
      lateral_left: new THREE.Vector3(dist, 0, 0),
      lateral_right: new THREE.Vector3(-dist, 0, 0),
      superior: new THREE.Vector3(0, dist, 0.01),
      inferior: new THREE.Vector3(0, -dist, 0.01),
    };

    return {
      position: target.clone().add(offsets[preset]),
      target,
    };
  }

  createMeasurementVisual(measurement: AnatomyMeasurement): THREE.Group {
    const group = new THREE.Group();
    group.name = measurement.id;
    const p1 = new THREE.Vector3(...measurement.start);
    const p2 = new THREE.Vector3(...measurement.end);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x06b6d4,
      depthTest: false,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    line.renderOrder = 999;

    const dotGeo = new THREE.SphereGeometry(0.008, 12, 12);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      depthTest: false,
    });
    const m1 = new THREE.Mesh(dotGeo, dotMat);
    m1.position.copy(p1);
    const m2 = new THREE.Mesh(dotGeo, dotMat);
    m2.position.copy(p2);

    group.add(line, m1, m2);
    return group;
  }

  exportCanvasSnapshot(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ): string {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png', 1.0);
  }
}
