// src/lib/anatomy/clinicalAnnotations.ts
import * as THREE from 'three';

export type AnnotationKind =
  | 'lesion_marker'
  | 'stenosis_marker'
  | 'arrow_pointer'
  | 'clinical_note';

export interface AnatomyAnnotationPin {
  id: string;
  kind: AnnotationKind;
  structureId: string;
  structureName: string;
  label: string;
  clinicalNote: string;
  worldPosition: [number, number, number];
  /** نقطة رأس السهم إن كان النوع arrow_pointer */
  arrowTailPosition?: [number, number, number];
  colorHex: string;
  createdByDoctor: string;
  createdAtIso: string;
}

export interface AnatomyMeasurement {
  id: string;
  startPoint: [number, number, number];
  endPoint: [number, number, number];
  /** المسافة المقدّرة بالمليمتر حسب معامل المعايرة */
  distanceMm: number;
  label?: string;
}

export interface SavedAnnotatedAnatomyScene {
  sceneId: string;
  patientId?: string;
  consultationId?: string;
  assetId: string;
  assetCategory: 'educational_atlas' | 'clinical_dicom_volume' | 'patient_specific_reconstruction';
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  activePathwayId?: string;
  visibleLayers: string[];
  annotations: AnatomyAnnotationPin[];
  measurements: AnatomyMeasurement[];
  snapshotDataUrl?: string;
  /** وسم إلزامي يؤكد أنها تعليق توضيحي من الطبيب وليس تشخيصاً آلياً */
  clinicalDisclaimer: string;
  savedAtIso: string;
}

/**
 * يحسب المسافة ثلاثية الأبعاد بالمليمتر بين نقطتين تم التقاطهما عبر Raycaster.
 * الافتراض الافتراضي: 1 وحدة Three.js = 1000 مم (1 متر)، ويمكن تعديله حسب مقياس النموذج.
 */
export function computeMeasurementMm(
  start: THREE.Vector3,
  end: THREE.Vector3,
  modelUnitsToMm = 1000
): number {
  const rawDistance = start.distanceTo(end);
  return Number((rawDistance * modelUnitsToMm).toFixed(1));
}

/**
 * ينشئ مستوى قص (Clipping Plane) للمقاطع العرضية (Axial / Sagittal / Coronal).
 */
export function createAnatomicalClippingPlane(
  axis: 'axial' | 'sagittal' | 'coronal',
  offset: number,
  inverted = false
): THREE.Plane {
  const sign = inverted ? -1 : 1;
  switch (axis) {
    case 'axial': // المحور الرأسي Y
      return new THREE.Plane(new THREE.Vector3(0, -1 * sign, 0), offset);
    case 'sagittal': // المحور الجانبي X
      return new THREE.Plane(new THREE.Vector3(-1 * sign, 0, 0), offset);
    case 'coronal': // المحور الأمامي-الخلفي Z
      return new THREE.Plane(new THREE.Vector3(0, 0, -1 * sign), offset);
  }
}

/**
 * يلتقط صورة PNG عالية الجودة من WebGLRenderer لإرفاقها بالتقرير أو ملف المريض.
 * ملاحظة: يجب تمرير preserveDrawingBuffer أو استدعاء render مباشرة قبل اللقطة.
 */
export function captureAnatomySnapshotPng(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera
): string {
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
}

/**
 * يجهّز كائن مشهد موثّق بالكامل للحفظ في قاعدة بيانات العيادة (emr-db) أو التصدير.
 */
export function buildAnnotatedScenePayload(params: {
  assetId: string;
  assetCategory: SavedAnnotatedAnatomyScene['assetCategory'];
  camera: THREE.Camera;
  orbitTarget: THREE.Vector3;
  visibleLayers: string[];
  annotations: AnatomyAnnotationPin[];
  measurements: AnatomyMeasurement[];
  activePathwayId?: string;
  patientId?: string;
  consultationId?: string;
  snapshotDataUrl?: string;
}): SavedAnnotatedAnatomyScene {
  return {
    sceneId: `anat_scene_${Date.now()}`,
    patientId: params.patientId,
    consultationId: params.consultationId,
    assetId: params.assetId,
    assetCategory: params.assetCategory,
    cameraPosition: [
      Number(params.camera.position.x.toFixed(4)),
      Number(params.camera.position.y.toFixed(4)),
      Number(params.camera.position.z.toFixed(4)),
    ],
    cameraTarget: [
      Number(params.orbitTarget.x.toFixed(4)),
      Number(params.orbitTarget.y.toFixed(4)),
      Number(params.orbitTarget.z.toFixed(4)),
    ],
    activePathwayId: params.activePathwayId,
    visibleLayers: params.visibleLayers,
    annotations: params.annotations,
    measurements: params.measurements,
    snapshotDataUrl: params.snapshotDataUrl,
    clinicalDisclaimer:
      'Physician visual annotation for documentation/patient education only — not an automated clinical diagnosis.',
    savedAtIso: new Date().toISOString(),
  };
}
