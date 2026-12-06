// src/lib/anatomy/pathwayExplorer.ts
import * as THREE from 'three';

export interface PathwayNodeDefinition {
  structureId: string;
  nameEn: string;
  nameLatin: string;
  nameAr: string;
  role: 'origin' | 'course' | 'branch' | 'related_structure';
  /** أسماء أو أنماط مطابقة لأسماء الـ Mesh داخل ملفات GLB */
  meshMatchTokens: string[];
}

export interface AnatomicalPathwayDefinition {
  id: string;
  category: 'nervous' | 'arterial' | 'venous';
  nameEn: string;
  nameAr: string;
  summaryAr: string;
  summaryEn: string;
  highlightHex: number;
  nodes: PathwayNodeDefinition[];
}

export interface ResolvedPathwayResult {
  pathway: AnatomicalPathwayDefinition;
  /** التراكيب الموجودة فعلياً في المشهد المحمّل */
  matchedNodes: Array<{
    node: PathwayNodeDefinition;
    meshes: THREE.Mesh[];
  }>;
  /** التراكيب غير المتوفرة في النموذج الحالي (لا يتم اختراعها) */
  unavailableNodes: PathwayNodeDefinition[];
}

export const ANATOMICAL_PATHWAYS: AnatomicalPathwayDefinition[] = [
  {
    id: 'coronary_arteries',
    category: 'arterial',
    nameEn: 'Coronary Arteries (LCA / LAD / LCx / RCA)',
    nameAr: 'الشرايين التاجية للقلب',
    summaryAr: 'منشأ الشرايين التاجية من الجيوب الأبهرية وتفرعها إلى LAD و LCx و RCA.',
    summaryEn: 'Origin from aortic sinuses branching into LCA, LAD, LCx, and RCA.',
    highlightHex: 0xef4444,
    nodes: [
      {
        structureId: 'ascending_aorta',
        nameEn: 'Ascending Aorta (Aortic Root)',
        nameLatin: 'Aorta ascendens',
        nameAr: 'الأبهر الصاعد (جذر الأبهر)',
        role: 'origin',
        meshMatchTokens: ['ascending_aorta', 'aorta_ascendens', 'aortic_root'],
      },
      {
        structureId: 'left_coronary_artery',
        nameEn: 'Left Main Coronary Artery (LMCA)',
        nameLatin: 'Arteria coronaria sinistra',
        nameAr: 'الشريان التاجي الأيسر الرئيسي',
        role: 'course',
        meshMatchTokens: ['left_coronary', 'coronaria_sinistra', 'lmca'],
      },
      {
        structureId: 'lad_artery',
        nameEn: 'Left Anterior Descending Artery (LAD)',
        nameLatin: 'Ramus interventricularis anterior',
        nameAr: 'الشريان الأمامي النازل الأيسر (LAD)',
        role: 'branch',
        meshMatchTokens: ['anterior_interventricular', 'lad', 'interventricularis_anterior'],
      },
      {
        structureId: 'lcx_artery',
        nameEn: 'Left Circumflex Artery (LCx)',
        nameLatin: 'Ramus circumflexus',
        nameAr: 'الشريان المنعطف الأيسر (LCx)',
        role: 'branch',
        meshMatchTokens: ['circumflex', 'lcx', 'ramus_circumflexus'],
      },
      {
        structureId: 'right_coronary_artery',
        nameEn: 'Right Coronary Artery (RCA)',
        nameLatin: 'Arteria coronaria dextra',
        nameAr: 'الشريان التاجي الأيمن (RCA)',
        role: 'branch',
        meshMatchTokens: ['right_coronary', 'coronaria_dextra', 'rca'],
      },
    ],
  },
  {
    id: 'sciatic_nerve',
    category: 'nervous',
    nameEn: 'Sciatic Nerve Pathway',
    nameAr: 'مسار العصب الوركي',
    summaryAr: 'ينشأ من الضفيرة العجزية (L4-S3) ويمر خلف الفخذ ويتفرع إلى العصب الظنبوبي والشظوي العام.',
    summaryEn: 'Originates from the sacral plexus (L4-S3), descends posteriorly, bifurcating into tibial and common fibular nerves.',
    highlightHex: 0xf59e0b,
    nodes: [
      {
        structureId: 'sacral_plexus',
        nameEn: 'Lumbosacral / Sacral Plexus (L4-S3)',
        nameLatin: 'Plexus sacralis',
        nameAr: 'الضفيرة العجزية',
        role: 'origin',
        meshMatchTokens: ['sacral_plexus', 'plexus_sacralis', 'lumbosacral'],
      },
      {
        structureId: 'sciatic_nerve_trunk',
        nameEn: 'Sciatic Nerve',
        nameLatin: 'Nervus ischiadicus',
        nameAr: 'العصب الوركي',
        role: 'course',
        meshMatchTokens: ['sciatic', 'ischiadicus'],
      },
      {
        structureId: 'tibial_nerve',
        nameEn: 'Tibial Nerve',
        nameLatin: 'Nervus tibialis',
        nameAr: 'العصب الظنبوبي',
        role: 'branch',
        meshMatchTokens: ['tibial_nerve', 'nervus_tibialis'],
      },
      {
        structureId: 'common_fibular_nerve',
        nameEn: 'Common Fibular (Peroneal) Nerve',
        nameLatin: 'Nervus fibularis communis',
        nameAr: 'العصب الشظوي العام',
        role: 'branch',
        meshMatchTokens: ['fibular_nerve', 'peroneal', 'fibularis_communis'],
      },
    ],
  },
  {
    id: 'brachial_plexus',
    category: 'nervous',
    nameEn: 'Brachial Plexus (C5–T1)',
    nameAr: 'الضفيرة العضدية',
    summaryAr: 'الجذور العصبية C5-T1 وتفرعاتها الرئيسية المغذية للطرف العلوي.',
    summaryEn: 'Cervical/thoracic roots (C5-T1) and major terminal upper limb nerves.',
    highlightHex: 0x06b6d4,
    nodes: [
      {
        structureId: 'brachial_plexus_roots',
        nameEn: 'Brachial Plexus Roots & Trunks',
        nameLatin: 'Plexus brachialis',
        nameAr: 'جذور وجذوع الضفيرة العضدية',
        role: 'origin',
        meshMatchTokens: ['brachial_plexus', 'plexus_brachialis'],
      },
      {
        structureId: 'median_nerve',
        nameEn: 'Median Nerve',
        nameLatin: 'Nervus medianus',
        nameAr: 'العصب المتوسط',
        role: 'branch',
        meshMatchTokens: ['median_nerve', 'nervus_medianus'],
      },
      {
        structureId: 'ulnar_nerve',
        nameEn: 'Ulnar Nerve',
        nameLatin: 'Nervus ulnaris',
        nameAr: 'العصب الزندي',
        role: 'branch',
        meshMatchTokens: ['ulnar_nerve', 'nervus_ulnaris'],
      },
      {
        structureId: 'radial_nerve',
        nameEn: 'Radial Nerve',
        nameLatin: 'Nervus radialis',
        nameAr: 'العصب الكعبري',
        role: 'branch',
        meshMatchTokens: ['radial_nerve', 'nervus_radialis'],
      },
    ],
  },
];

interface SavedMaterialSnapshot {
  emissiveHex: number;
  emissiveIntensity: number;
  opacity: number;
  transparent: boolean;
}

const originalMaterialState = new WeakMap<THREE.Mesh, SavedMaterialSnapshot>();

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

/**
 * يبحث عن تراكيب المسار داخل مشهد Three.js الحقيقي فقط.
 * لا يضيف أو يخترع أي تراكيب غير موجودة في النموذج المحمّل.
 */
export function resolvePathwayInScene(
  scene: THREE.Object3D,
  pathwayId: string
): ResolvedPathwayResult | null {
  const pathway = ANATOMICAL_PATHWAYS.find((p) => p.id === pathwayId);
  if (!pathway) return null;

  const allMeshes: Array<{ mesh: THREE.Mesh; normalizedName: string }> = [];
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const candidateName = [
        obj.name,
        typeof obj.userData?.structureId === 'string' ? obj.userData.structureId : '',
        typeof obj.userData?.nameEn === 'string' ? obj.userData.nameEn : '',
        typeof obj.userData?.nameLatin === 'string' ? obj.userData.nameLatin : '',
      ].join(' ');
      allMeshes.push({ mesh: obj, normalizedName: normalizeToken(candidateName) });
    }
  });

  const matchedNodes: ResolvedPathwayResult['matchedNodes'] = [];
  const unavailableNodes: PathwayNodeDefinition[] = [];

  for (const node of pathway.nodes) {
    const meshes = allMeshes
      .filter(({ normalizedName }) =>
        node.meshMatchTokens.some((tok) => normalizedName.includes(normalizeToken(tok)))
      )
      .map((item) => item.mesh);

    if (meshes.length > 0) {
      matchedNodes.push({ node, meshes });
    } else {
      unavailableNodes.push(node);
    }
  }

  return { pathway, matchedNodes, unavailableNodes };
}

/**
 * يُبرز المسار التشريحي المختار ويخفّت باقي التراكيب بأمان مع إمكانية الاستعادة الكاملة.
 */
export function highlightResolvedPathway(
  scene: THREE.Object3D,
  resolved: ResolvedPathwayResult,
  dimNonPathwayOpacity = 0.14
): THREE.Box3 {
  const highlightedSet = new Set<THREE.Mesh>();
  const boundingBox = new THREE.Box3();

  for (const entry of resolved.matchedNodes) {
    for (const mesh of entry.meshes) {
      highlightedSet.add(mesh);
      boundingBox.expandByObject(mesh);
    }
  }

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;

    if (!originalMaterialState.has(obj)) {
      originalMaterialState.set(obj, {
        emissiveHex: mat.emissive.getHex(),
        emissiveIntensity: mat.emissiveIntensity,
        opacity: mat.opacity,
        transparent: mat.transparent,
      });
    }

    if (highlightedSet.has(obj)) {
      mat.emissive.setHex(resolved.pathway.highlightHex);
      mat.emissiveIntensity = 0.65;
      mat.opacity = 1;
      mat.transparent = false;
      obj.visible = true;
    } else {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
      mat.transparent = true;
      mat.opacity = dimNonPathwayOpacity;
    }
    mat.needsUpdate = true;
  });

  return boundingBox;
}

/**
 * يعيد جميع خامات المشهد لحالتها الأصلية بعد إغلاق مستكشف المسارات.
 */
export function clearPathwayHighlight(scene: THREE.Object3D): void {
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const saved = originalMaterialState.get(obj);
    const mat = obj.material;
    if (!saved || !(mat instanceof THREE.MeshStandardMaterial)) return;

    mat.emissive.setHex(saved.emissiveHex);
    mat.emissiveIntensity = saved.emissiveIntensity;
    mat.opacity = saved.opacity;
    mat.transparent = saved.transparent;
    mat.needsUpdate = true;
  });
}
