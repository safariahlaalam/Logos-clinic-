import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import {
  AnatomicalPinMark,
  AnatomicalStructureCategory,
  Anatomy3DModelType,
  DentalToothCondition,
  DentalToothRecord,
} from '@/types/logos';

export interface AnatomicalMeshMetadata {
  structureId: string;
  structureNameAr: string;
  structureNameEn: string;
  category: AnatomicalStructureCategory;
  layer: 'organs' | 'vascular' | 'nerves' | 'skeletal' | 'dental';
  fdiNumber?: string;
  originalEmissive?: number;
  originalEmissiveIntensity?: number;
}

export interface AnatomyCatalogEntry {
  type: Exclude<Anatomy3DModelType, 'none'>;
  titleAr: string;
  subtitleAr: string;
}

export const ANATOMY_MODEL_CATALOG: AnatomyCatalogEntry[] = [
  {
    type: 'cardiac_heart',
    titleAr: 'القلب والأوعية التاجية (Cardiac 3D)',
    subtitleAr: 'البطينان، قوس الأبهر، الوريد الأجوف، والشريان التاجي LAD',
  },
  {
    type: 'dental_jaw',
    titleAr: 'القوس السني والفكين (Dental Arch FDI)',
    subtitleAr: 'الأسنان الدائمة بنظام FDI مع اللثة والعصب السنخي السفلي',
  },
  {
    type: 'neuro_brain_spine',
    titleAr: 'الدماغ والجهاز العصبي المركزي (Neuro 3D)',
    subtitleAr: 'نصفا الكرة المخية، المخيخ، وجذع الدماغ',
  },
  {
    type: 'ocular_eye',
    titleAr: 'العين والعصب البصري (Ocular 3D)',
    subtitleAr: 'الصلبة، القرنية والقزحية، والعصب البصري CN II',
  },
  {
    type: 'facial_anatomy',
    titleAr: 'تشريح الوجه والعضلات والأوعية (Facial 3D)',
    subtitleAr: 'الهيكل الوجهي، العضلات التعبيرية، والشريان الوجهي',
  },
  {
    type: 'pulmonary_lungs',
    titleAr: 'الرئتان والشجرة القصبية (Pulmonary 3D)',
    subtitleAr: 'الرئة اليمنى واليسرى والقصبة الهوائية',
  },
  {
    type: 'orthopedic_msk',
    titleAr: 'المفاصل والعظام والأربطة (Orthopedic MSK)',
    subtitleAr: 'عظم الفخذ، الظنبوب، والرباط الصليبي الأمامي ACL',
  },
  {
    type: 'surgical_visceral',
    titleAr: 'الأعضاء البطنية والجهاز الهضمي (Visceral 3D)',
    subtitleAr: 'الكبد، المعدة، والمرارة والقنوات الصفراوية',
  },
  {
    type: 'ent_airway',
    titleAr: 'الأنف والأذن والحنجرة (ENT & Airway 3D)',
    subtitleAr: 'الحنجرة والغضروف الدرقي والقوقعة السمعية',
  },
  {
    type: 'urology_renal',
    titleAr: 'الكليتان والمثانة البولية (Urology 3D)',
    subtitleAr: 'الكلية اليمنى واليسرى والمثانة البولية',
  },
  {
    type: 'obgyn_pelvic',
    titleAr: 'الرحم والمبيضان والحوض (OB/GYN Pelvic 3D)',
    subtitleAr: 'جسم الرحم والمبيضان الأيمن والأيسر',
  },
];

export const DENTAL_CONDITION_COLORS: Partial<Record<
  DentalToothCondition,
  { hex: string; labelAr: string }
>> = {
  healthy: { hex: '#f8fafc', labelAr: 'سليم' },
  caries: { hex: '#ef4444', labelAr: 'تسوس' },
  filling: { hex: '#3b82f6', labelAr: 'حشوة' },
  root_canal: { hex: '#f59e0b', labelAr: 'عصب' },
  crown: { hex: '#eab308', labelAr: 'تاج' },
  implant: { hex: '#14b8a6', labelAr: 'زراعة' },
  missing: { hex: '#475569', labelAr: 'قلع / مفقود' },
};

function createHdMaterial(params: {
  color: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  opacity?: number;
}): THREE.MeshPhysicalMaterial {
  const opacity = params.opacity ?? 1;
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(params.color),
    roughness: params.roughness ?? 0.24,
    metalness: params.metalness ?? 0.04,
    clearcoat: params.clearcoat ?? 0.88,
    clearcoatRoughness: 0.14,
    sheen: 0.3,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#ffffff'),
    transparent: opacity < 1,
    opacity,
  });
}

function registerMesh(
  group: THREE.Group,
  list: THREE.Mesh[],
  geometry: THREE.BufferGeometry,
  material: THREE.MeshPhysicalMaterial,
  meta: AnatomicalMeshMetadata,
  transform: {
    pos: [number, number, number];
    rot?: [number, number, number];
    scale?: [number, number, number];
  }
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...transform.pos);
  if (transform.rot) mesh.rotation.set(...transform.rot);
  if (transform.scale) mesh.scale.set(...transform.scale);
  mesh.userData = {
    ...meta,
    originalEmissive: 0x000000,
    originalEmissiveIntensity: 0,
  };
  group.add(mesh);
  list.push(mesh);
  return mesh;
}

export function buildAnatomyModelGroup(
  modelType: Anatomy3DModelType,
  dentalChart: DentalToothRecord[] = []
): { group: THREE.Group; interactiveMeshes: THREE.Mesh[] } {
  const group = new THREE.Group();
  const interactiveMeshes: THREE.Mesh[] = [];
  const resolved: Exclude<Anatomy3DModelType, 'none'> =
    modelType === 'none' ? 'cardiac_heart' : modelType;

  if (resolved === 'dental_jaw') {
    // Upper & Lower Gingiva
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.TorusGeometry(1.42, 0.25, 48, 128, Math.PI),
      createHdMaterial({ color: '#f472b6', roughness: 0.22, clearcoat: 0.9 }),
      {
        structureId: 'maxillary_gingiva',
        structureNameAr: 'اللثة والفك العلوي',
        structureNameEn: 'Maxillary Gingiva & Arch',
        category: 'muscle',
        layer: 'organs',
      },
      { pos: [0, 0.52, 0], rot: [Math.PI / 2, 0, 0] }
    );

    registerMesh(
      group,
      interactiveMeshes,
      new THREE.TorusGeometry(1.36, 0.24, 48, 128, Math.PI),
      createHdMaterial({ color: '#ec4899', roughness: 0.22, clearcoat: 0.9 }),
      {
        structureId: 'mandibular_gingiva',
        structureNameAr: 'اللثة والفك السفلي',
        structureNameEn: 'Mandibular Gingiva & Arch',
        category: 'muscle',
        layer: 'organs',
      },
      { pos: [0, -0.55, 0.05], rot: [Math.PI / 2, 0, 0] }
    );

    // Inferior Alveolar Nerve
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.TorusGeometry(1.38, 0.045, 32, 96, Math.PI * 0.92),
      createHdMaterial({ color: '#eab308', roughness: 0.2, clearcoat: 0.9 }),
      {
        structureId: 'inferior_alveolar_nerve',
        structureNameAr: 'العصب السنخي السفلي (IAN)',
        structureNameEn: 'Inferior Alveolar Nerve',
        category: 'nerve',
        layer: 'nerves',
      },
      { pos: [0, -0.68, 0.05], rot: [Math.PI / 2, 0, 0.12] }
    );

    // 32 Permanent FDI Teeth
    const upperFdi = [
      '18', '17', '16', '15', '14', '13', '12', '11',
      '21', '22', '23', '24', '25', '26', '27', '28',
    ];
    const lowerFdi = [
      '48', '47', '46', '45', '44', '43', '42', '41',
      '31', '32', '33', '34', '35', '36', '37', '38',
    ];

    const renderArchTeeth = (fdiList: string[], isUpper: boolean) => {
      fdiList.forEach((fdi, idx) => {
        const t = (idx + 0.5) / fdiList.length;
        const angle = Math.PI * (1 - t);
        const radius = isUpper ? 1.42 : 1.36;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const y = isUpper ? 0.26 : -0.29;

        const record = dentalChart.find((r) => r.fdiNumber === fdi);
        const condition: DentalToothCondition = record?.condition || 'healthy';
        const colorHex = DENTAL_CONDITION_COLORS[condition]?.hex || '#f8fafc';
        const isMissing = condition === 'missing';

        registerMesh(
          group,
          interactiveMeshes,
          new THREE.CapsuleGeometry(0.095, 0.16, 20, 32),
          createHdMaterial({
            color: colorHex,
            roughness: 0.15,
            clearcoat: 0.95,
            opacity: isMissing ? 0.22 : 1,
          }),
          {
            structureId: `tooth_${fdi}`,
            structureNameAr: `السن الدائم #${fdi} (${DENTAL_CONDITION_COLORS[condition]?.labelAr ?? condition})`,
            structureNameEn: `Permanent Tooth FDI #${fdi}`,
            category: 'bone',
            layer: 'organs',
            fdiNumber: fdi,
          },
          { pos: [x, y, z] }
        );
      });
    };

    renderArchTeeth(upperFdi, true);
    renderArchTeeth(lowerFdi, false);

    return { group, interactiveMeshes };
  }

  if (resolved === 'cardiac_heart') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(1.18, 96, 96),
      createHdMaterial({ color: '#b91c1c', roughness: 0.24, clearcoat: 0.9 }),
      {
        structureId: 'lv_myocardium',
        structureNameAr: 'البطين الأيسر (Left Ventricle)',
        structureNameEn: 'Left Ventricle Myocardium',
        category: 'chamber',
        layer: 'organs',
      },
      { pos: [0.24, -0.24, 0], rot: [0, 0, 0.24], scale: [0.92, 1.36, 0.88] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.96, 96, 96),
      createHdMaterial({ color: '#dc2626', roughness: 0.26, clearcoat: 0.86 }),
      {
        structureId: 'rv_myocardium',
        structureNameAr: 'البطين الأيمن (Right Ventricle)',
        structureNameEn: 'Right Ventricle',
        category: 'chamber',
        layer: 'organs',
      },
      { pos: [-0.46, -0.18, 0.28], rot: [0, 0.2, -0.18], scale: [0.85, 1.2, 0.8] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.TorusGeometry(0.68, 0.21, 48, 128, Math.PI * 1.15),
      createHdMaterial({ color: '#ef4444', roughness: 0.2, clearcoat: 0.94 }),
      {
        structureId: 'aortic_arch',
        structureNameAr: 'قوس الأبهر (Aortic Arch)',
        structureNameEn: 'Aortic Arch',
        category: 'artery',
        layer: 'vascular',
      },
      { pos: [0.05, 1.15, -0.05], rot: [0.1, 0.25, 0.15] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CylinderGeometry(0.17, 0.19, 1.25, 64),
      createHdMaterial({ color: '#1d4ed8', roughness: 0.24, clearcoat: 0.88 }),
      {
        structureId: 'svc_vein',
        structureNameAr: 'الوريد الأجوف العلوي (SVC)',
        structureNameEn: 'Superior Vena Cava',
        category: 'vein',
        layer: 'vascular',
      },
      { pos: [-0.62, 1.05, -0.15] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.055, 1.55, 32, 64),
      createHdMaterial({ color: '#f87171', roughness: 0.18, clearcoat: 0.95 }),
      {
        structureId: 'lad_artery',
        structureNameAr: 'الشريان التاجي الأمامي النازل (LAD)',
        structureNameEn: 'Left Anterior Descending Artery (LAD)',
        category: 'artery',
        layer: 'vascular',
      },
      { pos: [-0.05, -0.15, 0.96], rot: [0.18, 0, 0.22] }
    );
    return { group, interactiveMeshes };
  }

  if (resolved === 'neuro_brain_spine') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(1.06, 96, 96),
      createHdMaterial({ color: '#f9a8d4', roughness: 0.28, clearcoat: 0.86 }),
      {
        structureId: 'left_hemisphere',
        structureNameAr: 'نصف الكرة المخية الأيسر',
        structureNameEn: 'Left Cerebral Hemisphere',
        category: 'lobe',
        layer: 'organs',
      },
      { pos: [0.46, 0.35, 0], scale: [0.75, 0.95, 1.25] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(1.06, 96, 96),
      createHdMaterial({ color: '#f472b6', roughness: 0.28, clearcoat: 0.86 }),
      {
        structureId: 'right_hemisphere',
        structureNameAr: 'نصف الكرة المخية الأيمن',
        structureNameEn: 'Right Cerebral Hemisphere',
        category: 'lobe',
        layer: 'organs',
      },
      { pos: [-0.46, 0.35, 0], scale: [0.75, 0.95, 1.25] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.58, 80, 80),
      createHdMaterial({ color: '#db2777', roughness: 0.32, clearcoat: 0.8 }),
      {
        structureId: 'cerebellum',
        structureNameAr: 'المخيخ (Cerebellum)',
        structureNameEn: 'Cerebellum',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [0, -0.45, -0.68], scale: [1.25, 0.72, 0.82] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.22, 1.35, 48, 64),
      createHdMaterial({ color: '#fde047', roughness: 0.22, clearcoat: 0.9 }),
      {
        structureId: 'brainstem_cord',
        structureNameAr: 'جذع الدماغ والنخاع الشوكي',
        structureNameEn: 'Brainstem & Spinal Cord',
        category: 'nerve',
        layer: 'nerves',
      },
      { pos: [0, -0.82, -0.15], rot: [0.18, 0, 0] }
    );
    return { group, interactiveMeshes };
  }

  if (resolved === 'ocular_eye') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(1.25, 96, 96),
      createHdMaterial({ color: '#f8fafc', roughness: 0.14, clearcoat: 0.96 }),
      {
        structureId: 'sclera_globe',
        structureNameAr: 'الصلبة وكرة العين (Sclera)',
        structureNameEn: 'Sclera & Ocular Globe',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [0, 0, 0] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.58, 80, 80),
      createHdMaterial({ color: '#0284c7', roughness: 0.08, clearcoat: 1.0 }),
      {
        structureId: 'cornea_iris',
        structureNameAr: 'القرنية والقزحية (Cornea & Iris)',
        structureNameEn: 'Cornea & Iris Complex',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [0, 0, 1.04], scale: [1, 1, 0.52] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.18, 1.25, 48, 64),
      createHdMaterial({ color: '#facc15', roughness: 0.22, clearcoat: 0.9 }),
      {
        structureId: 'optic_nerve',
        structureNameAr: 'العصب البصري (Optic Nerve CN II)',
        structureNameEn: 'Optic Nerve (CN II)',
        category: 'nerve',
        layer: 'nerves',
      },
      { pos: [-0.22, -0.08, -1.45], rot: [Math.PI / 2, 0.15, 0] }
    );
    return { group, interactiveMeshes };
  }

  if (resolved === 'facial_anatomy') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(1.25, 96, 96),
      createHdMaterial({ color: '#f5ebe0', roughness: 0.3, clearcoat: 0.7 }),
      {
        structureId: 'craniofacial_base',
        structureNameAr: 'الهيكل العظمي للوجه',
        structureNameEn: 'Craniofacial Skeleton',
        category: 'bone',
        layer: 'organs',
      },
      { pos: [0, 0.1, 0], scale: [0.86, 1.22, 0.95] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.12, 0.95, 32, 64),
      createHdMaterial({ color: '#e11d48', roughness: 0.24, clearcoat: 0.85 }),
      {
        structureId: 'zygomatic_muscle',
        structureNameAr: 'العضلة الوجنية الكبرى',
        structureNameEn: 'Zygomaticus Major Muscle',
        category: 'muscle',
        layer: 'organs',
      },
      { pos: [0.56, -0.05, 0.95], rot: [0, 0.3, 0.55] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.05, 1.3, 32, 64),
      createHdMaterial({ color: '#ef4444', roughness: 0.18, clearcoat: 0.95 }),
      {
        structureId: 'facial_artery',
        structureNameAr: 'الشريان الوجهي (Facial Artery)',
        structureNameEn: 'Facial Artery',
        category: 'artery',
        layer: 'vascular',
      },
      { pos: [-0.48, -0.15, 1.02], rot: [0.1, -0.2, -0.35] }
    );
    return { group, interactiveMeshes };
  }

  if (resolved === 'pulmonary_lungs') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.95, 96, 96),
      createHdMaterial({ color: '#fb7185', roughness: 0.26, clearcoat: 0.86 }),
      {
        structureId: 'right_lung',
        structureNameAr: 'الرئة اليمنى (3 فصوص)',
        structureNameEn: 'Right Lung (3 Lobes)',
        category: 'lobe',
        layer: 'organs',
      },
      { pos: [-0.72, -0.1, 0], scale: [0.78, 1.38, 0.85] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.92, 96, 96),
      createHdMaterial({ color: '#f43f5e', roughness: 0.26, clearcoat: 0.86 }),
      {
        structureId: 'left_lung',
        structureNameAr: 'الرئة اليسرى (فصان)',
        structureNameEn: 'Left Lung (2 Lobes)',
        category: 'lobe',
        layer: 'organs',
      },
      { pos: [0.72, -0.1, 0], scale: [0.74, 1.36, 0.84] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CylinderGeometry(0.18, 0.2, 1.35, 64),
      createHdMaterial({ color: '#e2e8f0', roughness: 0.24, clearcoat: 0.88 }),
      {
        structureId: 'trachea',
        structureNameAr: 'القصبة الهوائية (Trachea)',
        structureNameEn: 'Trachea & Carina',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [0, 0.95, 0.05] }
    );
    return { group, interactiveMeshes };
  }

  if (resolved === 'orthopedic_msk') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.38, 1.25, 48, 80),
      createHdMaterial({ color: '#f5ebe0', roughness: 0.28, clearcoat: 0.7 }),
      {
        structureId: 'femur_bone',
        structureNameAr: 'عظم الفخذ / الطرف العلوي للمفصل',
        structureNameEn: 'Proximal Bone & Condyles',
        category: 'bone',
        layer: 'organs',
      },
      { pos: [0, 0.88, 0] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.36, 1.25, 48, 80),
      createHdMaterial({ color: '#edede9', roughness: 0.28, clearcoat: 0.7 }),
      {
        structureId: 'tibia_bone',
        structureNameAr: 'عظم الساق / الطرف السفلي للمفصل',
        structureNameEn: 'Distal Tibial Plateau',
        category: 'bone',
        layer: 'organs',
      },
      { pos: [0, -0.88, 0] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.09, 0.62, 32, 64),
      createHdMaterial({ color: '#38bdf8', roughness: 0.2, clearcoat: 0.92 }),
      {
        structureId: 'acl_ligament',
        structureNameAr: 'الرباط الصليبي الأمامي (ACL)',
        structureNameEn: 'Anterior Cruciate Ligament',
        category: 'ligament',
        layer: 'nerves',
      },
      { pos: [0, 0, 0.08], rot: [0.25, 0, 0.38] }
    );
    return { group, interactiveMeshes };
  }

  if (resolved === 'ent_airway') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CylinderGeometry(0.42, 0.36, 0.95, 64),
      createHdMaterial({ color: '#f472b6', roughness: 0.24, clearcoat: 0.88 }),
      {
        structureId: 'larynx_cartilage',
        structureNameAr: 'الحنجرة والغضروف الدرقي',
        structureNameEn: 'Larynx & Thyroid Cartilage',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [0, 0.1, 0.1] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.TorusGeometry(0.34, 0.11, 40, 96),
      createHdMaterial({ color: '#38bdf8', roughness: 0.18, clearcoat: 0.94 }),
      {
        structureId: 'tympanic_cochlea',
        structureNameAr: 'القوقعة والأذن الداخلية',
        structureNameEn: 'Cochlea & Vestibular Labyrinth',
        category: 'organ_part',
        layer: 'nerves',
      },
      { pos: [-0.85, 0.65, -0.1] }
    );
    return { group, interactiveMeshes };
  }

  if (resolved === 'urology_renal') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.42, 0.65, 48, 80),
      createHdMaterial({ color: '#b91c1c', roughness: 0.22, clearcoat: 0.92 }),
      {
        structureId: 'right_kidney',
        structureNameAr: 'الكلية اليمنى (Right Kidney)',
        structureNameEn: 'Right Kidney',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [-0.75, 0.45, 0], rot: [0, 0, -0.15] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.CapsuleGeometry(0.42, 0.65, 48, 80),
      createHdMaterial({ color: '#dc2626', roughness: 0.22, clearcoat: 0.92 }),
      {
        structureId: 'left_kidney',
        structureNameAr: 'الكلية اليسرى (Left Kidney)',
        structureNameEn: 'Left Kidney',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [0.75, 0.55, 0], rot: [0, 0, 0.15] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.55, 80, 80),
      createHdMaterial({ color: '#f59e0b', roughness: 0.24, clearcoat: 0.9 }),
      {
        structureId: 'urinary_bladder',
        structureNameAr: 'المثانة البولية (Urinary Bladder)',
        structureNameEn: 'Urinary Bladder',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [0, -0.95, 0.2] }
    );
    return { group, interactiveMeshes };
  }

  if (resolved === 'obgyn_pelvic') {
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.74, 96, 96),
      createHdMaterial({ color: '#e11d48', roughness: 0.24, clearcoat: 0.9 }),
      {
        structureId: 'uterus_body',
        structureNameAr: 'جسم الرحم (Uterus)',
        structureNameEn: 'Uterine Corpus & Fundus',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [0, 0.1, 0], scale: [0.95, 1.25, 0.72] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.26, 64, 64),
      createHdMaterial({ color: '#f472b6', roughness: 0.22, clearcoat: 0.92 }),
      {
        structureId: 'right_ovary',
        structureNameAr: 'المبيض الأيمن (Right Ovary)',
        structureNameEn: 'Right Ovary',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [-1.05, 0.32, 0.05], scale: [1.2, 0.85, 0.85] }
    );
    registerMesh(
      group,
      interactiveMeshes,
      new THREE.SphereGeometry(0.26, 64, 64),
      createHdMaterial({ color: '#f472b6', roughness: 0.22, clearcoat: 0.92 }),
      {
        structureId: 'left_ovary',
        structureNameAr: 'المبيض الأيسر (Left Ovary)',
        structureNameEn: 'Left Ovary',
        category: 'organ_part',
        layer: 'organs',
      },
      { pos: [1.05, 0.32, 0.05], scale: [1.2, 0.85, 0.85] }
    );
    return { group, interactiveMeshes };
  }

  // Default: surgical_visceral
  registerMesh(
    group,
    interactiveMeshes,
    new THREE.SphereGeometry(1.05, 96, 96),
    createHdMaterial({ color: '#991b1b', roughness: 0.22, clearcoat: 0.92 }),
    {
      structureId: 'liver_organ',
      structureNameAr: 'الكبد (Liver)',
      structureNameEn: 'Liver (Right & Left Lobes)',
      category: 'organ_part',
      layer: 'organs',
    },
    { pos: [-0.35, 0.45, 0.1], rot: [0, 0, -0.22], scale: [1.28, 0.72, 0.85] }
  );
  registerMesh(
    group,
    interactiveMeshes,
    new THREE.SphereGeometry(0.75, 80, 80),
    createHdMaterial({ color: '#fb923c', roughness: 0.26, clearcoat: 0.86 }),
    {
      structureId: 'stomach_organ',
      structureNameAr: 'المعدة (Stomach)',
      structureNameEn: 'Stomach',
      category: 'organ_part',
      layer: 'organs',
    },
    { pos: [0.55, 0.1, 0.15], rot: [0, 0, 0.35], scale: [0.85, 1.15, 0.78] }
  );
  registerMesh(
    group,
    interactiveMeshes,
    new THREE.CapsuleGeometry(0.16, 0.42, 32, 64),
    createHdMaterial({ color: '#16a34a', roughness: 0.18, clearcoat: 0.94 }),
    {
      structureId: 'gallbladder',
      structureNameAr: 'المرارة والقناة الصفراوية',
      structureNameEn: 'Gallbladder & Biliary Tract',
      category: 'organ_part',
      layer: 'organs',
    },
    { pos: [-0.28, -0.05, 0.55], rot: [0.3, 0, -0.2] }
  );

  return { group, interactiveMeshes };
}

export function buildPinsGroup(pins: AnatomicalPinMark[]): THREE.Group {
  const pinsGroup = new THREE.Group();
  const sphereGeo = new THREE.SphereGeometry(0.075, 32, 32);

  pins.forEach((pin) => {
    const coords = pin.coordinates3D || pin.position;
    if (!coords) return;

    const color = pin.color || '#ef4444';
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });

    const marker = new THREE.Mesh(sphereGeo, mat);
    marker.position.set(coords[0], coords[1], coords[2]);
    pinsGroup.add(marker);
  });

  return pinsGroup;
}

// ==============================================================================
// Legacy schematic-model API (still used by DentalJaw3D)
// ==============================================================================

export interface AnatomicalStructureDef {
  id: string;
  /** Optional mesh name inside a segmented GLB/glTF asset for direct 3D mesh raycasting */
  meshName?: string;
  nameAr: string;
  nameEn: string;
  category: AnatomicalStructureCategory;
  color: string;
  pos3D: [number, number, number];
  descriptionAr: string;
  clinicalRelevanceAr: string;
}

export const ANATOMY_ASSET_MANIFESTS: Partial<Record<
  Exclude<Anatomy3DModelType, 'none'>,
  AnatomicalAssetManifest
>> = {
  dental_jaw: {
    modelType: 'dental_jaw',
    titleAr: 'استوديو تشريح الفك والأسنان والأعصاب السنخية',
    titleEn: 'Maxillofacial & Dental Arch Anatomy',
    glbPath: '/models/anatomy/dental_jaw_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: true, neural: true },
  },
  facial_anatomy: {
    modelType: 'facial_anatomy',
    titleAr: 'استوديو تشريح الوجه والأعصاب القحفية والشرايين',
    titleEn: 'Craniofacial Musculature, Nerves & Vascular Danger Zones',
    glbPath: '/models/anatomy/facial_anatomy_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: true, neural: true },
  },
  cardiac_heart: {
    modelType: 'cardiac_heart',
    titleAr: 'استوديو تشريح القلب والحجرات والصمامات والشرايين التاجية',
    titleEn: 'Cardiac Chambers, Valves & Coronary Tree',
    glbPath: '/models/anatomy/cardiac_heart_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: true, neural: false },
  },
  ocular_eye: {
    modelType: 'ocular_eye',
    titleAr: 'استوديو تشريح العين والقرنية والعدسة والشبكية',
    titleEn: 'Ocular Globe, Anterior Segment & Retina',
    glbPath: '/models/anatomy/ocular_eye_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: true, neural: true },
  },
  neuro_brain_spine: {
    modelType: 'neuro_brain_spine',
    titleAr: 'استوديو تشريح الدماغ والعمود الفقري والمسارات العصبية',
    titleEn: 'Cerebral Lobes, Vertebral Column & Spinal Cord',
    glbPath: '/models/anatomy/neuro_brain_spine_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: false, neural: true },
  },
  surgical_visceral: {
    modelType: 'surgical_visceral',
    titleAr: 'استوديو تشريح الأعضاء البطنية والجهاز الهضمي',
    titleEn: 'Hepatobiliary & Gastrointestinal Visceral Anatomy',
    glbPath: '/models/anatomy/surgical_visceral_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: true, neural: false },
  },
  orthopedic_msk: {
    modelType: 'orthopedic_msk',
    titleAr: 'استوديو تشريح مفصل الركبة والأربطة والغضاريف الهلالية',
    titleEn: 'Knee Joint Osteology, Cruciate Ligaments & Menisci',
    glbPath: '/models/anatomy/orthopedic_knee_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: false, neural: false },
  },
  ent_airway: {
    modelType: 'ent_airway',
    titleAr: 'استوديو تشريح الجيوب الأنفية والأذن والحنجرة',
    titleEn: 'Paranasal Sinuses, Ear & Upper Airway',
    glbPath: '/models/anatomy/ent_airway_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: false, neural: true },
  },
  urology_renal: {
    modelType: 'urology_renal',
    titleAr: 'استوديو تشريح الكلى والحالبين والمثانة والبروستات',
    titleEn: 'Renal Tract, Ureters, Bladder & Prostate',
    glbPath: '/models/anatomy/urology_renal_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: true, neural: false },
  },
  obgyn_pelvic: {
    modelType: 'obgyn_pelvic',
    titleAr: 'استوديو تشريح الرحم والمبيضين والحوض',
    titleEn: 'Uterus, Adnexa & Pelvic Anatomy',
    glbPath: '/models/anatomy/obgyn_pelvic_segmented.glb',
    sourceAttribution: 'Z-Anatomy / BodyParts3D Educational Mesh Pipeline',
    license: 'CC BY-SA 4.0',
    supportedLayers: { primary: true, vascular: true, neural: false },
  },
};

export interface AnatomyLayerVisibility {
  primaryMode: 'solid' | 'translucent';
  showVascular: boolean;
  showNeural: boolean;
  showLandmarks: boolean;
}

export type CameraViewPreset =
  | 'anterior'
  | 'posterior'
  | 'lateral_right'
  | 'lateral_left'
  | 'sectional';

export const CATEGORY_LABELS_AR: Partial<Record<AnatomicalStructureCategory, string>> = {
  artery: 'شريان (Artery)',
  vein: 'وريد (Vein)',
  nerve: 'عصب (Nerve)',
  muscle: 'عضلة (Muscle)',
  bone: 'عظم / غضروف (Bone / Cartilage)',
  chamber: 'حجرة قلبية (Cardiac Chamber)',
  valve: 'صمام قلبي (Cardiac Valve)',
  lobe: 'فص دماغي (Cerebral Lobe)',
  organ_part: 'بنية عضوية (Organ Structure)',
  tooth: 'سن / جذر (Tooth / Root)',
  ligament: 'رباط / وتر (Ligament / Tendon)',
};

export function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function disposeThreeObject(root: THREE.Object3D | null): void {
  if (!root) return;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) {
        if (!mat) continue;
        const stdMat = mat as THREE.MeshStandardMaterial;
        stdMat.map?.dispose();
        stdMat.normalMap?.dispose();
        stdMat.roughnessMap?.dispose();
        stdMat.metalnessMap?.dispose();
        stdMat.emissiveMap?.dispose();
        mat.dispose();
      }
    }
  });
}

export async function loadAnatomicalModelAsync(
  modelType: Exclude<Anatomy3DModelType, 'none'>,
  layers: AnatomyLayerVisibility,
  customGlbUrl?: string
): Promise<LoadedAnatomyResult> {
  const manifest = ANATOMY_ASSET_MANIFESTS[modelType];
  const urlToLoad = customGlbUrl || manifest?.glbPath;
  const structures = MODEL_STRUCTURES[modelType] || [];

  try {
    if (!urlToLoad) {
      throw new Error(`No GLB asset registered for model "${modelType}"`);
    }
    const loader = new GLTFLoader();
    let dracoLoader: DRACOLoader | null = null;
    try {
      dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath('/draco/');
      loader.setDRACOLoader(dracoLoader);
    } catch {
      // Proceed without Draco if decoder assets are not hosted
    }

    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.load(
        urlToLoad,
        (loaded) => resolve(loaded),
        undefined,
        (err) => reject(err)
      );
    });

    if (dracoLoader) {
      dracoLoader.dispose();
    }

    const root = gltf.scene;
    // Normalize scale & center to fit studio bounding sphere (~2.4 units)
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scaleFactor = 2.4 / maxDim;
    root.scale.setScalar(scaleFactor);

    const scaledBox = new THREE.Box3().setFromObject(root);
    const center = scaledBox.getCenter(new THREE.Vector3());
    root.position.sub(center);

    const selectableMeshes: THREE.Object3D[] = [];

    root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const lowerName = (child.name || '').toLowerCase();
        const isVascular =
          lowerName.includes('artery') ||
          lowerName.includes('vein') ||
          lowerName.includes('coronary') ||
          lowerName.includes('aorta');
        const isNeural =
          lowerName.includes('nerve') ||
          lowerName.includes('spinal') ||
          lowerName.includes('optic');

        if (isVascular) {
          child.visible = layers.showVascular;
        } else if (isNeural) {
          child.visible = layers.showNeural;
        } else {
          child.visible = true;
          if (child.material && !Array.isArray(child.material)) {
            child.material = child.material.clone();
            child.material.transparent = layers.primaryMode === 'translucent';
            child.material.opacity = layers.primaryMode === 'translucent' ? 0.34 : 1.0;
          }
        }

        // Bind segmented GLB mesh name to clinical structure definition
        const matchedStruct = structures.find(
          (s) =>
            (s.meshName && lowerName.includes(s.meshName.toLowerCase())) ||
            lowerName.includes(s.id.toLowerCase())
        );
        if (matchedStruct) {
          child.userData = { ...child.userData, structure: matchedStruct };
          selectableMeshes.push(child);
        }
      }
    });

    return {
      group: root,
      sourceMode: 'glb_segmented',
      selectableMeshes,
    };
  } catch {
    // Graceful fallback to Educational Schematic 3D Geometry when GLB file is not yet bundled
    const schematicGroup = build3DSchematicGroup(modelType, layers);
    return {
      group: schematicGroup,
      sourceMode: 'schematic_fallback',
      selectableMeshes: [],
    };
  }
}

export const MODEL_STRUCTURES: Partial<Record<
  Exclude<Anatomy3DModelType, 'none'>,
  AnatomicalStructureDef[]
>> = {
  // 1. طب الأسنان — الفك والأسنان والأعصاب
  dental_jaw: [
    {
      id: 'tooth-11',
      meshName: 'tooth_11',
      nameAr: 'القاطع المركزي العلوي الأيمن (#11)',
      nameEn: 'Maxillary Right Central Incisor',
      category: 'tooth',
      color: '#0F766E',
      pos3D: [-0.22, 0.45, 1.32],
      descriptionAr: 'جذر مخروطي مفرد وتاج عريض مخصص للقطع في المنطقة الجمالية الأمامية.',
      clinicalRelevanceAr: 'منطقة حساسة جمالياً في الحشوات التجميلية والتيجان الخزفية وخط الابتسامة.',
    },
    {
      id: 'tooth-21',
      meshName: 'tooth_21',
      nameAr: 'القاطع المركزي العلوي الأيسر (#21)',
      nameEn: 'Maxillary Left Central Incisor',
      category: 'tooth',
      color: '#0F766E',
      pos3D: [0.22, 0.45, 1.32],
      descriptionAr: 'جذر مخروطي مفرد وقناة جذرية مركزية مستقيمة.',
      clinicalRelevanceAr: 'معيار التناظر المركزي في التعويضات الثابتة والعدسات الخزفية (Veneers).',
    },
    {
      id: 'tooth-13',
      meshName: 'tooth_13',
      nameAr: 'الناب العلوي الأيمن (#13)',
      nameEn: 'Maxillary Right Canine',
      category: 'tooth',
      color: '#0369A1',
      pos3D: [-0.68, 0.45, 1.12],
      descriptionAr: 'يمتلك أطول جذر في الفك العلوي ويشكل دعامة الناب (Canine Eminence).',
      clinicalRelevanceAr: 'محوري في الإطباق الموجه بالناب (Canine Guidance) ودعامة أساسية للجسور.',
    },
    {
      id: 'tooth-16',
      meshName: 'tooth_16',
      nameAr: 'الرحى الأولى العلوية اليمنى (#16)',
      nameEn: 'Maxillary Right First Molar',
      category: 'tooth',
      color: '#0284C7',
      pos3D: [-1.18, 0.48, 0.15],
      descriptionAr: 'ثلاثة جذور (أنسي دهليزي، وحشي دهليزي، وحنكي) مجاورة لقاع الجيب الفكي العلوي.',
      clinicalRelevanceAr: 'ضرورة تقييم ارتفاع العظم تحت الجيب الفكي قبل الزراعة أو علاج الجذور.',
    },
    {
      id: 'tooth-26',
      meshName: 'tooth_26',
      nameAr: 'الرحى الأولى العلوية اليسرى (#26)',
      nameEn: 'Maxillary Left First Molar',
      category: 'tooth',
      color: '#0284C7',
      pos3D: [1.18, 0.48, 0.15],
      descriptionAr: 'ثلاثة جذور وأربع قنوات جذرية في أغلب الحالات (وجود قناة MB2 بنسبة > 70%).',
      clinicalRelevanceAr: 'البحث الدقيق عن قناة MB2 لتجنب فشل المعالجة اللبية.',
    },
    {
      id: 'tooth-36',
      meshName: 'tooth_36',
      nameAr: 'الرحى الأولى السفلية اليسرى (#36)',
      nameEn: 'Mandibular Left First Molar',
      category: 'tooth',
      color: '#0D9488',
      pos3D: [1.15, -0.48, 0.12],
      descriptionAr: 'جذران (أنسي ووحشي) مع 3 إلى 4 قنوات جذرية وعظم قشري سفلي كثيف.',
      clinicalRelevanceAr: 'يتطلب تخدير إحصار العصب السنخي السفلي (IAN Block) للمعالجات العميقة.',
    },
    {
      id: 'tooth-48',
      meshName: 'tooth_48',
      nameAr: 'ضرس العقل السفلي الأيمن (#48)',
      nameEn: 'Mandibular Right Third Molar',
      category: 'tooth',
      color: '#B45309',
      pos3D: [-1.22, -0.45, -0.45],
      descriptionAr: 'الرحى الثالثة السفلية، كثيرة الانطمار وتقع قرب زاوية الفك السفلي.',
      clinicalRelevanceAr: 'تقييم علاقة الجذور بالقناة الفكية السفلية عبر CBCT قبل القلع الجراحي.',
    },
    {
      id: 'nerve-ian',
      meshName: 'inferior_alveolar_nerve',
      nameAr: 'العصب السنخي السفلي (IAN)',
      nameEn: 'Inferior Alveolar Nerve',
      category: 'nerve',
      color: '#D97706',
      pos3D: [-1.12, -0.92, 0.1],
      descriptionAr: 'فرع من العصب الفكي السفلي (V3) يمر داخل القناة الفكية السفلية ويخرج من الثقبة الذقنية.',
      clinicalRelevanceAr: 'منطقة أمان حرجة (2 ملم هامش أمان) عند وضع الغرسات السنية السفلية.',
    },
  ],

  // 2. تشريح الوجه (لأطباء الأسنان والتجميل والجلدية)
  facial_anatomy: [
    {
      id: 'nerve-cn5',
      meshName: 'trigeminal_nerve',
      nameAr: 'العصب مثلث التوائم (CN V - V1, V2, V3)',
      nameEn: 'Trigeminal Nerve',
      category: 'nerve',
      color: '#D97706',
      pos3D: [-0.88, 0.15, 0.85],
      descriptionAr: 'العصب الحسي الرئيسي للوجه والجيوب الأنفية والأسنان بفروعه الثلاثة.',
      clinicalRelevanceAr: 'موضع إحصار الأعصاب الموضعية (فوق الحجاج، تحت الحجاج، والذقني).',
    },
    {
      id: 'nerve-cn7',
      meshName: 'facial_nerve',
      nameAr: 'العصب الوجهي (Facial Nerve - CN VII)',
      nameEn: 'Facial Nerve',
      category: 'nerve',
      color: '#F59E0B',
      pos3D: [-1.15, -0.15, 0.35],
      descriptionAr: 'يخرج من الثقبة الإبرية الخشائية ويتفرع داخل الغدة النكفية لتعصيب عضلات التعبير.',
      clinicalRelevanceAr: 'حماية الفروع الصدغية والوجنية والهامشية الفكية أثناء الجراحة والحقن العميق.',
    },
    {
      id: 'artery-facial',
      meshName: 'facial_angular_artery',
      nameAr: 'الشريان الوجهي والزاوي (Facial & Angular Artery)',
      nameEn: 'Facial & Angular Artery',
      category: 'artery',
      color: '#B42318',
      pos3D: [-0.52, -0.25, 1.18],
      descriptionAr: 'يمر أمام العضلة الماضغة صعوداً نحو الطية الأنفية الشفوية وزاوية العين الإنسية.',
      clinicalRelevanceAr: 'منطقة خطورة وعائية عالية عند حقن الفيلر لتجنب الانسداد الوعائي أو نخر الجلد.',
    },
    {
      id: 'muscle-masseter',
      meshName: 'masseter_muscle',
      nameAr: 'العضلة الماضغة (Masseter Muscle)',
      nameEn: 'Masseter Muscle',
      category: 'muscle',
      color: '#BE123C',
      pos3D: [-0.95, -0.55, 0.55],
      descriptionAr: 'عضلة مضغية قوية تمتد من القوس الوجني إلى زاوية الفك السفلي.',
      clinicalRelevanceAr: 'هدف حقن ذيفان البوتولينوم لعلاج صرير الأسنان وتضخم العضلة الماضغة.',
    },
    {
      id: 'muscle-frontalis',
      meshName: 'frontalis_glabella',
      nameAr: 'العضلة الجبهية والمقطبة (Frontalis & Glabella)',
      nameEn: 'Frontalis & Glabellar Complex',
      category: 'muscle',
      color: '#E11D48',
      pos3D: [0, 1.05, 1.12],
      descriptionAr: 'العضلة الرافعة للحاجبين والعضلات الخافضة في منطقة المقطب.',
      clinicalRelevanceAr: 'موازنة الجرعات لتجنب هبوط الحاجب أو الجفن العلوي (Ptosis).',
    },
    {
      id: 'muscle-orbicularis',
      meshName: 'orbicularis_oris',
      nameAr: 'العضلة الدويرية الفموية (Orbicularis Oris)',
      nameEn: 'Orbicularis Oris',
      category: 'muscle',
      color: '#F43F5E',
      pos3D: [0, -0.62, 1.25],
      descriptionAr: 'العضلة المحيطة بفتحة الفم والشفاه.',
      clinicalRelevanceAr: 'مراعاة عمق الحقن بالنسبة للشريان الشفوي العلوي والسفلي.',
    },
  ],

  // 3. القلبية — القلب بالحجرات والصمامات والشرايين التاجية
  cardiac_heart: [
    {
      id: 'chamber-la',
      meshName: 'left_atrium',
      nameAr: 'الأذين الأيسر (Left Atrium)',
      nameEn: 'Left Atrium (LA)',
      category: 'chamber',
      color: '#DC2626',
      pos3D: [0.62, 0.45, 0.35],
      descriptionAr: 'يستقبل الدم المؤكسج من الأوردة الرئوية الأربعة ويضخه عبر الصمام التاجي.',
      clinicalRelevanceAr: 'يتوسع في تضيق الصمام التاجي ويرتبط بالرجفان الأذيني وتكون الخثرات في الزائدة الأذينية.',
    },
    {
      id: 'chamber-lv',
      meshName: 'left_ventricle',
      nameAr: 'البطين الأيسر (Left Ventricle)',
      nameEn: 'Left Ventricle (LV)',
      category: 'chamber',
      color: '#B42318',
      pos3D: [0.48, -0.52, 0.65],
      descriptionAr: 'الحجرة العضلية الرئيسية المسؤولة عن ضخ الدم إلى الدورة الجهازية عبر الأبهر.',
      clinicalRelevanceAr: 'تقييم الكسر القذفي (LVEF) وتضخم الجدار في ارتفاع الضغط وقصور القلب.',
    },
    {
      id: 'chamber-ra',
      meshName: 'right_atrium',
      nameAr: 'الأذين الأيمن (Right Atrium)',
      nameEn: 'Right Atrium (RA)',
      category: 'chamber',
      color: '#1D4ED8',
      pos3D: [-0.68, 0.38, 0.42],
      descriptionAr: 'يستقبل الدم الوريدي من الوريد الأجوف العلوي والسفلي ويحتوي العقدة الجيبية الأذينية (SA Node).',
      clinicalRelevanceAr: 'منشأ النظم الجيبي الطبيعي ومؤشر الضغط الوريدي المركزي.',
    },
    {
      id: 'chamber-rv',
      meshName: 'right_ventricle',
      nameAr: 'البطين الأيمن (Right Ventricle)',
      nameEn: 'Right Ventricle (RV)',
      category: 'chamber',
      color: '#2563EB',
      pos3D: [-0.32, -0.48, 0.72],
      descriptionAr: 'يقع خلف القص مباشرة ويضخ الدم غير المؤكسج نحو الجذع الرئوي.',
      clinicalRelevanceAr: 'يتأثر بارتفاع الضغط الرئوي والانصمام الرئوي الحاد.',
    },
    {
      id: 'valve-mitral',
      meshName: 'mitral_valve',
      nameAr: 'الصمام التاجي / الميترالي (Mitral Valve)',
      nameEn: 'Mitral Valve',
      category: 'valve',
      color: '#D97706',
      pos3D: [0.48, 0.05, 0.65],
      descriptionAr: 'صمام ثنائي الشرفات يفصل بين الأذين الأيسر والبطين الأيسر.',
      clinicalRelevanceAr: 'موضع النفخة الانقباضية عند القمة في القلس التاجي أو التدحرج الانبساطي في التضيق.',
    },
    {
      id: 'valve-aortic',
      meshName: 'aortic_valve',
      nameAr: 'الصمام الأبهري (Aortic Valve)',
      nameEn: 'Aortic Valve',
      category: 'valve',
      color: '#B45309',
      pos3D: [0.05, 0.28, 0.65],
      descriptionAr: 'صمام ثلاثي الشرفات عند مخرج البطين الأيسر إلى الأبهر الصاعد.',
      clinicalRelevanceAr: 'تضيق الصمام الأبهري يسبب الزلة الجهدية والغشي والذبحة الصدرية.',
    },
    {
      id: 'artery-lad',
      meshName: 'lad_artery',
      nameAr: 'الشريان التاجي الأمامي النازل (LAD)',
      nameEn: 'Left Anterior Descending Artery (LAD)',
      category: 'artery',
      color: '#EF4444',
      pos3D: [0.16, -0.22, 0.92],
      descriptionAr: 'يسير في الثلم بين البطينين الأمامي ويغذي الجدار الأمامي والحاجز بين البطينين.',
      clinicalRelevanceAr: 'انسداده يسبب احتشاء الجدار الأمامي الواسع (تبدلات ST في V1-V4).',
    },
    {
      id: 'artery-rca',
      meshName: 'rca_artery',
      nameAr: 'الشريان التاجي الأيمن (RCA)',
      nameEn: 'Right Coronary Artery (RCA)',
      category: 'artery',
      color: '#F87171',
      pos3D: [-0.55, -0.18, 0.78],
      descriptionAr: 'يغذي البطين الأيمن والجدار السفلي والعقدة الأذينية البطينية (AV Node) في معظم المرضى.',
      clinicalRelevanceAr: 'يرتبط باحتشاء الجدار السفلي (II, III, aVF) وإحصار التوصيل الأذيني البطيني.',
    },
    {
      id: 'artery-aorta',
      meshName: 'aortic_arch',
      nameAr: 'قوس الأبهر (Aortic Arch)',
      nameEn: 'Aortic Arch',
      category: 'artery',
      color: '#991B1B',
      pos3D: [0.05, 1.25, 0.1],
      descriptionAr: 'الشريان الجهازي الرئيسي الخارج من القلب ويعطي الجذع العضدي الرأسي والسباتي وتحت الترقوة.',
      clinicalRelevanceAr: 'تقييم توسع الأبهر أو تسلخه في آلام الصدر الحادة المنتشرة للظهر.',
    },
  ],

  // 4. العيون — كرة العين والقرنية والعدسة والشبكية والعصب البصري
  ocular_eye: [
    {
      id: 'eye-cornea',
      meshName: 'cornea',
      nameAr: 'القرنية (Cornea)',
      nameEn: 'Cornea',
      category: 'organ_part',
      color: '#0284C7',
      pos3D: [0, 0, 1.38],
      descriptionAr: 'النافذة الأمامية الشفافة اللاوعائية المسؤولة عن ثلثي القوة الكاسرة للعين.',
      clinicalRelevanceAr: 'تقييم السحجات، القرحات القرنية، القرنية المخروطية، وسماكة القرنية المركزية.',
    },
    {
      id: 'eye-iris',
      meshName: 'iris_pupil',
      nameAr: 'القزحية والبؤبؤ (Iris & Pupil)',
      nameEn: 'Iris & Pupil',
      category: 'muscle',
      color: '#0369A1',
      pos3D: [0, 0, 1.18],
      descriptionAr: 'حجاب عضلي ملون ينظم كمية الضوء الداخل إلى الشبكية عبر منعكس الحدقة.',
      clinicalRelevanceAr: 'فحص التهاب القزحية الأمامي وتوسع زاوية التصريف في الزرق.',
    },
    {
      id: 'eye-lens',
      meshName: 'crystalline_lens',
      nameAr: 'العدسة البلورية (Crystalline Lens)',
      nameEn: 'Crystalline Lens',
      category: 'organ_part',
      color: '#0EA5E9',
      pos3D: [0, 0, 0.85],
      descriptionAr: 'عدسة مرنة شفافة معلقة بالأربطة الزينية ومسؤولة عن المطابقة البصرية.',
      clinicalRelevanceAr: 'موضع الساد (Cataract) وتحديد قوة العدسة المزروعة (IOL).',
    },
    {
      id: 'eye-retina',
      meshName: 'retina_macula',
      nameAr: 'الشبكية واللطخة الصفراء (Retina & Macula)',
      nameEn: 'Retina & Macula',
      category: 'nerve',
      color: '#BE123C',
      pos3D: [0.65, 0.15, -0.85],
      descriptionAr: 'الطبقة العصبية الحسية المبطنة للجزء الخلفي من العين والمركزة في اللطخة الصفراء.',
      clinicalRelevanceAr: 'متابعة اعتلال الشبكية السكري، التنكس البقعي، وانفصال الشبكية.',
    },
    {
      id: 'eye-optic-nerve',
      meshName: 'optic_nerve',
      nameAr: 'العصب البصري (Optic Nerve - CN II)',
      nameEn: 'Optic Nerve',
      category: 'nerve',
      color: '#D97706',
      pos3D: [0, 0, -1.45],
      descriptionAr: 'حزمة الألياف العصبية الناقلة للإشارات البصرية من القرص البصري إلى الدماغ.',
      clinicalRelevanceAr: 'تقييم نسبة التقعر إلى القرص (Cup-to-Disc Ratio) في الزرق ووذمة الحليمة.',
    },
  ],

  // 5. الجراحة العصبية وطب الأعصاب — الدماغ والعمود الفقري
  neuro_brain_spine: [
    {
      id: 'brain-frontal',
      meshName: 'frontal_lobe',
      nameAr: 'الفص الجبهي (Frontal Lobe)',
      nameEn: 'Frontal Lobe',
      category: 'lobe',
      color: '#0F766E',
      pos3D: [0, 0.95, 0.72],
      descriptionAr: 'يضم القشرة الحركية الأولية، منطقة بروكا للنطق، والقشرة أمام الجبهية.',
      clinicalRelevanceAr: 'يرتبط بالضعف الحركي المقابل، الحبسة التعبيرية، وتغيرات السلوك.',
    },
    {
      id: 'brain-parietal',
      meshName: 'parietal_lobe',
      nameAr: 'الفص الجداري (Parietal Lobe)',
      nameEn: 'Parietal Lobe',
      category: 'lobe',
      color: '#0284C7',
      pos3D: [0, 1.18, -0.25],
      descriptionAr: 'مركز الإحساس الجسدي الأولي والإدراك المكاني والتكامل الحسي.',
      clinicalRelevanceAr: 'آفاته تسبب اضطراب الإحساس القشري أو الإهمال النصفي (Hemineglect).',
    },
    {
      id: 'brain-temporal',
      meshName: 'temporal_lobe',
      nameAr: 'الفص الصدغي (Temporal Lobe)',
      nameEn: 'Temporal Lobe',
      category: 'lobe',
      color: '#4F46E5',
      pos3D: [-0.78, 0.55, 0.15],
      descriptionAr: 'يضم القشرة السمعية، الحصين (Hippocampus) للذاكرة، ومنطقة فيرنيكه.',
      clinicalRelevanceAr: 'منشأ شائع للصرع البؤري واضطرابات الذاكرة وفهم الكلام.',
    },
    {
      id: 'brain-occipital',
      meshName: 'occipital_lobe',
      nameAr: 'الفص القذالي (Occipital Lobe)',
      nameEn: 'Occipital Lobe',
      category: 'lobe',
      color: '#6D28D9',
      pos3D: [0, 0.75, -0.85],
      descriptionAr: 'المركز البصري الأولي والترابطي في مؤخرة نصف الكرة المخية.',
      clinicalRelevanceAr: 'آفاته تسبب العمى الشقي المتوافق (Homonymous Hemianopia).',
    },
    {
      id: 'spine-cervical',
      meshName: 'cervical_spine',
      nameAr: 'الفقرات العنقية (C1 - C7)',
      nameEn: 'Cervical Spine',
      category: 'bone',
      color: '#0369A1',
      pos3D: [0, -0.15, -0.15],
      descriptionAr: 'سبع فقرات عنقية تحيط بالنخاع الشوكي العنقي وتسمح بحركة الرأس الواسعة.',
      clinicalRelevanceAr: 'أكثر مستويات الانزلاق الغضروفي العنقي شيوعاً هي C5-C6 و C6-C7.',
    },
    {
      id: 'spine-lumbar',
      meshName: 'lumbar_spine',
      nameAr: 'الفقرات القطنية والعجزية (L1 - L5 & S1)',
      nameEn: 'Lumbosacral Spine',
      category: 'bone',
      color: '#B45309',
      pos3D: [0, -1.15, -0.1],
      descriptionAr: 'فقرات كبيرة حاملة للوزن تحيط بذيل الفرس (Cauda Equina) وجذور الأعصاب القطنية.',
      clinicalRelevanceAr: 'موضع انضغاط الجذور L5 و S1 في عرق النسا والتضيق الشوكي القطني.',
    },
  ],

  // 6. الجراحة العامة والباطنية — الأعضاء البطنية
  surgical_visceral: [
    {
      id: 'organ-liver',
      meshName: 'liver',
      nameAr: 'الكبد (Liver)',
      nameEn: 'Liver',
      category: 'organ_part',
      color: '#B45309',
      pos3D: [-0.52, 0.48, 0.45],
      descriptionAr: 'أكبر غدة في الجسم، يقع في المراق الأيمن ويمتد نحو الشرسوف بفصيه الأيمن والأيسر.',
      clinicalRelevanceAr: 'تقييم الضخامة الكبدية، التشحم، والكتل البؤرية بالفحص والـ Ultrasound.',
    },
    {
      id: 'organ-gallbladder',
      meshName: 'gallbladder',
      nameAr: 'المرارة والقناة الصفراوية (Gallbladder & Biliary Tree)',
      nameEn: 'Gallbladder',
      category: 'organ_part',
      color: '#067647',
      pos3D: [-0.42, 0.12, 0.62],
      descriptionAr: 'كيس صفراوي تحت السطح السفلي للكبد يتصل بالقناة المرارية والجامعة.',
      clinicalRelevanceAr: 'علامة مورفي الإيجابية وحصيات المرارة والتهاب المرارة الحاد.',
    },
    {
      id: 'organ-stomach',
      meshName: 'stomach',
      nameAr: 'المعدة والاثني عشر (Stomach & Duodenum)',
      nameEn: 'Stomach',
      category: 'organ_part',
      color: '#E11D48',
      pos3D: [0.48, 0.35, 0.45],
      descriptionAr: 'تقع في المنطقة الشرسوفية والمراق الأيسر وتصب في البصلة الاثني عشرية.',
      clinicalRelevanceAr: 'موضع داء القرحة الهضمية، التهاب المعدة، وتنظير الجهاز الهضمي العلوي.',
    },
    {
      id: 'organ-appendix',
      meshName: 'appendix',
      nameAr: 'الزائدة الدودية (Vermiform Appendix)',
      nameEn: 'Appendix',
      category: 'organ_part',
      color: '#B42318',
      pos3D: [-0.62, -0.78, 0.42],
      descriptionAr: 'بنية أنبوبية متصلة بالأعور في الحفرة الحرقفية اليمنى (نقطة ماكبيرني).',
      clinicalRelevanceAr: 'ألم منتقل من حول السرة إلى الربع السفلي الأيمن مع مضض ارتدادي.',
    },
    {
      id: 'organ-colon',
      meshName: 'colon',
      nameAr: 'القولون (Colon)',
      nameEn: 'Colon',
      category: 'organ_part',
      color: '#0F766E',
      pos3D: [0.58, -0.55, 0.38],
      descriptionAr: 'الأمعاء الغليظة بأقسامها الصاعد والمستعرض والنازل والسيني.',
      clinicalRelevanceAr: 'تقييم الرتوج، القولون العصبي، والأورام القولونية المستقيمية.',
    },
  ],

  // 7. العظام والمفاصل — مفصل الركبة والأربطة والغضاريف
  orthopedic_msk: [
    {
      id: 'msk-femur',
      meshName: 'distal_femur',
      nameAr: 'نهاية عظم الفخذ البعيدة (Distal Femur)',
      nameEn: 'Distal Femur',
      category: 'bone',
      color: '#94A3B8',
      pos3D: [0, 0.78, 0.15],
      descriptionAr: 'اللقمتان الإنسية والوحشية لعظم الفخذ المغطاة بالغضروف المفصلي الهياليني.',
      clinicalRelevanceAr: 'تآكل الغضروف المفصلي في الفصال العظمي (Osteoarthritis) وتضيق المسافة المفصلية.',
    },
    {
      id: 'msk-patella',
      meshName: 'patella',
      nameAr: 'الرضفة / الصابونة (Patella)',
      nameEn: 'Patella',
      category: 'bone',
      color: '#0284C7',
      pos3D: [0, 0.05, 0.65],
      descriptionAr: 'أكبر عظم سمسمي في الجسم ضمن وتر العضلة رباعية الرؤوس الفخذية.',
      clinicalRelevanceAr: 'آلام المفصل الرضفي الفخذي، تلين غضروف الرضفة، والانصباب المفصلي.',
    },
    {
      id: 'msk-acl',
      meshName: 'acl_meniscus',
      nameAr: 'الرباط الصليبي الأمامي والغضروف الهلالي (ACL & Meniscus)',
      nameEn: 'ACL & Menisci',
      category: 'ligament',
      color: '#B42318',
      pos3D: [0, -0.05, 0.25],
      descriptionAr: 'يثبت عظم الظنبوب ضد الانزلاق الأمامي ويوزع الغضروف الهلالي الأحمال المفصلية.',
      clinicalRelevanceAr: 'فحص اختبار لاخمان (Lachman Test) وماكموري (McMurray) في إصابات الركبة.',
    },
    {
      id: 'msk-tibia',
      meshName: 'proximal_tibia',
      nameAr: 'عظم الظنبوب / القصبة (Proximal Tibia)',
      nameEn: 'Proximal Tibia',
      category: 'bone',
      color: '#64748B',
      pos3D: [0, -0.82, 0.15],
      descriptionAr: 'الهضبة الظنبوبية الإنسية والوحشية الحاملة لوزن الجسم.',
      clinicalRelevanceAr: 'تقييم استقامة محور الساق (Varus / Valgus) وكسور الهضبة الظنبوبية.',
    },
  ],

  // 8. الأنف والأذن والحنجرة
  ent_airway: [
    {
      id: 'ent-sinuses',
      meshName: 'paranasal_sinuses',
      nameAr: 'الجيوب الأنفية (Paranasal Sinuses)',
      nameEn: 'Paranasal Sinuses',
      category: 'organ_part',
      color: '#0F766E',
      pos3D: [-0.42, 0.45, 0.65],
      descriptionAr: 'تجاويف هوائية مبطنة بغشاء مخاطي (الفكية، الجبهية، الغربالية، والوتدية).',
      clinicalRelevanceAr: 'تصريف المعقد الصماخي الأنفي (OMC) في التهاب الجيوب الحاد والمزمن.',
    },
    {
      id: 'ent-septum',
      meshName: 'nasal_septum',
      nameAr: 'الحاجز الأنفي والقرينات (Nasal Septum & Turbinates)',
      nameEn: 'Nasal Septum',
      category: 'bone',
      color: '#0284C7',
      pos3D: [0, 0.25, 0.85],
      descriptionAr: 'جدار غضروفي عظمي يقسم جوف الأنف مع القرينات السفلية والوسطى والعلوية.',
      clinicalRelevanceAr: 'تقييم انحراف الوتيرة، ضخامة القرينات التحسسية، ومنطقة كيسلباخ للرعاف.',
    },
    {
      id: 'ent-ear',
      meshName: 'middle_inner_ear',
      nameAr: 'الأذن الوسطى والقوقعة (Middle & Inner Ear)',
      nameEn: 'Middle & Inner Ear',
      category: 'organ_part',
      color: '#D97706',
      pos3D: [0.85, 0.25, 0.1],
      descriptionAr: 'غشاء الطبل، العظيمات الثلاث (المطرقة والسندان والركاب)، والقوقعة والدهليز.',
      clinicalRelevanceAr: 'التمييز بين نقص السمع التوصيلي والحسي العصبي وتقييم الدوار الدهليزي.',
    },
    {
      id: 'ent-larynx',
      meshName: 'larynx',
      nameAr: 'الحنجرة والأحبال الصوتية (Larynx)',
      nameEn: 'Larynx',
      category: 'organ_part',
      color: '#BE123C',
      pos3D: [0, -0.65, 0.45],
      descriptionAr: 'غضاريف الحنجرة والطيات الصوتية المسؤولة عن التصويت وحماية مجرى التنفس.',
      clinicalRelevanceAr: 'فحص بحة الصوت المستمرة لأكثر من أسبوعين بالمنظار الحنجري.',
    },
  ],

  // 9. المسالك البولية والكلى
  urology_renal: [
    {
      id: 'uro-kidney-r',
      meshName: 'right_kidney',
      nameAr: 'الكلية اليمنى وحوض الكلية (Right Kidney)',
      nameEn: 'Right Kidney',
      category: 'organ_part',
      color: '#1D4ED8',
      pos3D: [-0.62, 0.55, 0.15],
      descriptionAr: 'تقع خلف الصفاق في الخاصرة اليمنى وأخفض قليلاً من اليسرى بسبب الكبد.',
      clinicalRelevanceAr: 'تقييم الاستسقاء الكلوي (Hydronephrosis) وحصيات الكؤيسات بالسونار.',
    },
    {
      id: 'uro-kidney-l',
      meshName: 'left_kidney',
      nameAr: 'الكلية اليسرى (Left Kidney)',
      nameEn: 'Left Kidney',
      category: 'organ_part',
      color: '#2563EB',
      pos3D: [0.62, 0.65, 0.15],
      descriptionAr: 'الكلية اليسرى بأقسامها القشرية واللبية وحويضة الكلية.',
      clinicalRelevanceAr: 'موضع فحص الكتل الكلوية والتهاب الحويضة والكلية.',
    },
    {
      id: 'uro-ureter',
      meshName: 'ureters',
      nameAr: 'الحالب الأيمن والأيسر (Ureters)',
      nameEn: 'Ureters',
      category: 'organ_part',
      color: '#0284C7',
      pos3D: [-0.38, -0.1, 0.2],
      descriptionAr: 'أنبوب عضلي ينقل البول من حوض الكلية إلى المثانة مع ثلاثة تضيقات تشريحية.',
      clinicalRelevanceAr: 'نقاط انحشار الحصيات البولية المسببة للمغص الكلوي الحاد (خاصة الوصل الحالبي المثاني UVJ).',
    },
    {
      id: 'uro-bladder',
      meshName: 'urinary_bladder',
      nameAr: 'المثانة البولية (Urinary Bladder)',
      nameEn: 'Urinary Bladder',
      category: 'organ_part',
      color: '#0F766E',
      pos3D: [0, -0.75, 0.35],
      descriptionAr: 'خزان عضلي خلف ارتفاق العانة مبطن بظهارة انتقالية.',
      clinicalRelevanceAr: 'قياس حجم البول المتبقي بعد الإفراغ (PVR) وتقييم البيلة الدموية.',
    },
    {
      id: 'uro-prostate',
      meshName: 'prostate_gland',
      nameAr: 'غدة البروستات (Prostate Gland)',
      nameEn: 'Prostate Gland',
      category: 'organ_part',
      color: '#B45309',
      pos3D: [0, -1.12, 0.35],
      descriptionAr: 'غدة تحيط بالإحليل البروستاتي أسفل عنق المثانة مباشرة.',
      clinicalRelevanceAr: 'تقييم ضخامة البروستات الحميدة (BPH) وأعراض المسالك البولية السفلية.',
    },
  ],

  // 10. النسائية والتوليد
  obgyn_pelvic: [
    {
      id: 'gyn-uterus',
      meshName: 'uterus',
      nameAr: 'الرحم وبطانة الرحم (Uterus & Endometrium)',
      nameEn: 'Uterus',
      category: 'organ_part',
      color: '#BE123C',
      pos3D: [0, 0.15, 0.35],
      descriptionAr: 'عضو عضلي كمثري الشكل في الحوض يتكون من القاع والجسم وبطانة الرحم.',
      clinicalRelevanceAr: 'قياس سماكة بطانة الرحم، تقييم الأورام الليفية، ومتابعة الحمل المبكر.',
    },
    {
      id: 'gyn-ovary-r',
      meshName: 'right_ovary',
      nameAr: 'المبيض الأيمن وقناة فالوب (Right Ovary & Tube)',
      nameEn: 'Right Ovary & Fallopian Tube',
      category: 'organ_part',
      color: '#DB2777',
      pos3D: [-0.82, 0.35, 0.2],
      descriptionAr: 'المبيض الأيمن وبوق الرحم في الحفرة المبيضية اليمنى.',
      clinicalRelevanceAr: 'تقييم الكيسات المبيضية، متلازمة المبيض متعدد الكيسات (PCOS)، والحمل الهاجر.',
    },
    {
      id: 'gyn-ovary-l',
      meshName: 'left_ovary',
      nameAr: 'المبيض الأيسر وقناة فالوب (Left Ovary & Tube)',
      nameEn: 'Left Ovary & Fallopian Tube',
      category: 'organ_part',
      color: '#DB2777',
      pos3D: [0.82, 0.35, 0.2],
      descriptionAr: 'المبيض الأيسر وبوق الرحم في الحفرة المبيضية اليسرى.',
      clinicalRelevanceAr: 'مراقبة التبويض وحجم المبيض بالسونار المهبلي أو البطني.',
    },
    {
      id: 'gyn-cervix',
      meshName: 'cervix',
      nameAr: 'عنق الرحم (Cervix)',
      nameEn: 'Cervix',
      category: 'organ_part',
      color: '#9F1239',
      pos3D: [0, -0.58, 0.35],
      descriptionAr: 'الجزء السفلي الأسطواني من الرحم المفتوح على المهبل مع منطقة التحول الظهاري.',
      clinicalRelevanceAr: 'موضع مسحة عنق الرحم (Pap Smear) والتنظير المهبلي (Colposcopy).',
    },
  ],
};

export interface AnatomicalAssetManifest {
  modelType: Exclude<Anatomy3DModelType, 'none'>;
  titleAr: string;
  titleEn: string;
  /** Expected segmented GLB asset path in /public/models/anatomy/ */
  glbPath: string;
  /** Verified open-source / licensed anatomical dataset attribution */
  sourceAttribution: string;
  license: string;
  /** Anatomical layers supported by this model */
  supportedLayers: {
    primary: boolean;
    vascular: boolean;
    neural: boolean;
  };
}

export function build3DSchematicGroup(
  modelType: Exclude<Anatomy3DModelType, 'none'>,
  layers: AnatomyLayerVisibility
): THREE.Group {
  const root = new THREE.Group();
  const isTranslucent = layers.primaryMode === 'translucent';
  const baseOpacity = isTranslucent ? 0.32 : 0.92;

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.34,
    metalness: 0.04,
    transparent: isTranslucent,
    opacity: baseOpacity,
  });
  const gumMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.52,
    transparent: true,
    opacity: isTranslucent ? 0.28 : 0.78,
  });
  const nerveMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x854d0e,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  const arteryMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.28,
    metalness: 0.1,
    transparent: isTranslucent,
    opacity: isTranslucent ? 0.45 : 0.92,
  });
  const veinMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    roughness: 0.32,
    metalness: 0.1,
    transparent: isTranslucent,
    opacity: isTranslucent ? 0.45 : 0.92,
  });
  const muscleMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.55,
    transparent: true,
    opacity: isTranslucent ? 0.28 : 0.72,
  });
  const valveMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.18,
  });

  // 1. DENTAL JAW
  if (modelType === 'dental_jaw') {
    const upperGum = new THREE.Mesh(
      new THREE.TorusGeometry(1.2, 0.23, 20, 48, Math.PI),
      gumMat
    );
    upperGum.rotation.x = Math.PI / 2;
    upperGum.rotation.z = Math.PI;
    upperGum.position.set(0, 0.72, 0.15);
    root.add(upperGum);

    const lowerGum = new THREE.Mesh(
      new THREE.TorusGeometry(1.16, 0.23, 20, 48, Math.PI),
      gumMat
    );
    lowerGum.rotation.x = Math.PI / 2;
    lowerGum.rotation.z = Math.PI;
    lowerGum.position.set(0, -0.72, 0.12);
    root.add(lowerGum);

    for (let i = -6.5; i <= 6.5; i += 1) {
      const angle = (i / 7.5) * (Math.PI * 0.48);
      const isMolar = Math.abs(i) >= 4;
      const radiusX = isMolar ? 0.16 : 0.11;
      const height = isMolar ? 0.34 : 0.38;

      const uTooth = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusX * 0.85, radiusX, height, 18),
        boneMat
      );
      uTooth.position.set(Math.sin(angle) * 1.2, 0.44, Math.cos(angle) * 1.24 + 0.12);
      root.add(uTooth);

      const lTooth = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusX, radiusX * 0.85, height, 18),
        boneMat
      );
      lTooth.position.set(Math.sin(angle) * 1.16, -0.44, Math.cos(angle) * 1.18 + 0.1);
      root.add(lTooth);
    }

    if (layers.showNeural) {
      const nerveCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.32, -0.48, -0.85),
        new THREE.Vector3(-1.14, -0.92, 0.1),
        new THREE.Vector3(0, -1.02, 1.22),
        new THREE.Vector3(1.14, -0.92, 0.1),
        new THREE.Vector3(1.32, -0.48, -0.85),
      ]);
      root.add(
        new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 40, 0.045, 10, false), nerveMat)
      );
    }
    return root;
  }

  // 2. FACIAL ANATOMY
  if (modelType === 'facial_anatomy') {
    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.28, 32, 32),
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.4,
        transparent: true,
        opacity: isTranslucent ? 0.2 : 0.36,
      })
    );
    headMesh.scale.set(0.85, 1.18, 0.94);
    root.add(headMesh);

    const frontalis = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.38, 0.18), muscleMat);
    frontalis.position.set(0, 1.02, 1.06);
    root.add(frontalis);

    const orbicularis = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.1, 16, 32), muscleMat);
    orbicularis.scale.set(1.32, 0.82, 1);
    orbicularis.position.set(0, -0.62, 1.18);
    root.add(orbicularis);

    [-0.92, 0.92].forEach((x) => {
      const masseter = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, 0.45), muscleMat);
      masseter.position.set(x, -0.52, 0.48);
      root.add(masseter);
    });

    [-1, 1].forEach((dir) => {
      if (layers.showVascular) {
        const artCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * 0.78, -1.05, 0.65),
          new THREE.Vector3(dir * 0.55, -0.35, 1.15),
          new THREE.Vector3(dir * 0.25, 0.35, 1.22),
        ]);
        root.add(
          new THREE.Mesh(new THREE.TubeGeometry(artCurve, 28, 0.038, 10, false), arteryMat)
        );
      }

      if (layers.showNeural) {
        const nerveCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * 1.12, -0.15, 0.25),
          new THREE.Vector3(dir * 0.85, 0.25, 0.85),
          new THREE.Vector3(dir * 0.45, 0.75, 1.08),
        ]);
        root.add(
          new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 28, 0.032, 10, false), nerveMat)
        );
      }
    });
    return root;
  }

  // 3. CARDIAC HEART
  if (modelType === 'cardiac_heart') {
    const lvMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 32, 32),
      new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        roughness: 0.42,
        transparent: true,
        opacity: isTranslucent ? 0.32 : 0.85,
      })
    );
    lvMesh.scale.set(0.85, 1.25, 0.82);
    lvMesh.position.set(0.32, -0.35, 0.05);
    lvMesh.rotation.z = -0.22;
    root.add(lvMesh);

    const rvMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 32, 32),
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.45,
        transparent: true,
        opacity: isTranslucent ? 0.32 : 0.82,
      })
    );
    rvMesh.scale.set(0.82, 1.12, 0.78);
    rvMesh.position.set(-0.35, -0.32, 0.18);
    rvMesh.rotation.z = 0.18;
    root.add(rvMesh);

    const laMesh = new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 24), arteryMat);
    laMesh.position.set(0.55, 0.48, -0.05);
    root.add(laMesh);

    const raMesh = new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 24), veinMat);
    raMesh.position.set(-0.62, 0.42, 0.08);
    root.add(raMesh);

    const aortaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 0.35, 0.1),
      new THREE.Vector3(0.12, 1.18, 0.12),
      new THREE.Vector3(-0.25, 1.32, -0.15),
      new THREE.Vector3(-0.32, 0.75, -0.38),
    ]);
    root.add(
      new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 32, 0.21, 16, false), arteryMat)
    );

    const pulmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.22, 0.25, 0.35),
      new THREE.Vector3(-0.08, 0.92, 0.25),
      new THREE.Vector3(0.55, 0.95, 0.05),
    ]);
    root.add(
      new THREE.Mesh(new THREE.TubeGeometry(pulmCurve, 28, 0.17, 14, false), veinMat)
    );

    const mitralRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 12, 24), valveMat);
    mitralRing.position.set(0.48, 0.05, 0.58);
    root.add(mitralRing);

    const aorticRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 12, 24), valveMat);
    aorticRing.position.set(0.05, 0.28, 0.58);
    root.add(aorticRing);

    if (layers.showVascular) {
      const ladCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.18, 0.35, 0.65),
        new THREE.Vector3(0.16, -0.22, 0.88),
        new THREE.Vector3(0.08, -0.88, 0.62),
      ]);
      root.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(ladCurve, 28, 0.038, 10, false),
          new THREE.MeshStandardMaterial({
            color: 0xfca5a5,
            emissive: 0x991b1b,
            emissiveIntensity: 0.4,
          })
        )
      );

      const rcaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.15, 0.32, 0.65),
        new THREE.Vector3(-0.58, -0.15, 0.76),
        new THREE.Vector3(-0.45, -0.78, 0.52),
      ]);
      root.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(rcaCurve, 28, 0.038, 10, false),
          new THREE.MeshStandardMaterial({
            color: 0xf87171,
            emissive: 0x991b1b,
            emissiveIntensity: 0.4,
          })
        )
      );
    }
    return root;
  }

  // 4. OCULAR EYE
  if (modelType === 'ocular_eye') {
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 36, 36),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.25,
        transparent: true,
        opacity: isTranslucent ? 0.28 : 0.72,
      })
    );
    root.add(sclera);

    const cornea = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 28, 28),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.1,
        transparent: true,
        opacity: 0.5,
      })
    );
    cornea.position.set(0, 0, 1.05);
    root.add(cornea);

    const iris = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.12, 16, 32),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 })
    );
    iris.position.set(0, 0, 1.12);
    root.add(iris);

    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        roughness: 0.15,
        transparent: true,
        opacity: 0.85,
      })
    );
    lens.scale.set(1, 1, 0.48);
    lens.position.set(0, 0, 0.78);
    root.add(lens);

    const retina = new THREE.Mesh(
      new THREE.SphereGeometry(1.06, 28, 28, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        roughness: 0.5,
        side: THREE.DoubleSide,
      })
    );
    retina.rotation.x = -Math.PI / 2;
    root.add(retina);

    if (layers.showNeural) {
      const opticNerve = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.9, 18), nerveMat);
      opticNerve.rotation.x = Math.PI / 2;
      opticNerve.position.set(0, 0, -1.45);
      root.add(opticNerve);
    }
    return root;
  }

  // 5. NEURO BRAIN & SPINE
  if (modelType === 'neuro_brain_spine') {
    const leftHemisphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 32, 32),
      new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.45,
        transparent: true,
        opacity: isTranslucent ? 0.32 : 0.86,
      })
    );
    leftHemisphere.scale.set(0.65, 0.85, 1.15);
    leftHemisphere.position.set(0.34, 0.82, 0);
    root.add(leftHemisphere);

    const rightHemisphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 32, 32),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.45,
        transparent: true,
        opacity: isTranslucent ? 0.32 : 0.86,
      })
    );
    rightHemisphere.scale.set(0.65, 0.85, 1.15);
    rightHemisphere.position.set(-0.34, 0.82, 0);
    root.add(rightHemisphere);

    for (let i = 0; i < 11; i++) {
      const y = 0.05 - i * 0.14;
      const z = Math.sin(i * 0.45) * 0.12 - 0.15;
      const vertebra = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.09, 16), boneMat);
      vertebra.position.set(0, y, z);
      root.add(vertebra);

      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.21, 0.04, 16),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 })
      );
      disc.position.set(0, y - 0.065, z);
      root.add(disc);
    }

    if (layers.showNeural) {
      const spinalCord = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 1.65, 12), nerveMat);
      spinalCord.position.set(0, -0.65, -0.28);
      root.add(spinalCord);
    }
    return root;
  }

  // 6. ORTHOPEDIC KNEE / MSK
  if (modelType === 'orthopedic_msk') {
    const femurShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.48, 1.05, 22), boneMat);
    femurShaft.position.set(0, 0.72, 0.1);
    root.add(femurShaft);

    const tibiaShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 1.05, 22), boneMat);
    tibiaShaft.position.set(0, -0.72, 0.1);
    root.add(tibiaShaft);

    [-0.22, 0.22].forEach((x) => {
      const meniscus = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.055, 12, 24),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 })
      );
      meniscus.rotation.x = Math.PI / 2;
      meniscus.position.set(x, -0.14, 0.12);
      root.add(meniscus);
    });

    const acl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.45, 12), arteryMat);
    acl.position.set(0, 0, 0.15);
    acl.rotation.z = 0.45;
    acl.rotation.x = 0.35;
    root.add(acl);

    const patella = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), boneMat);
    patella.scale.set(1, 1.15, 0.45);
    patella.position.set(0, 0.05, 0.62);
    root.add(patella);
    return root;
  }

  // 7. SURGICAL VISCERAL
  if (modelType === 'surgical_visceral') {
    const liver = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0xb45309,
        roughness: 0.45,
        transparent: isTranslucent,
        opacity: baseOpacity,
      })
    );
    liver.scale.set(1.25, 0.65, 0.75);
    liver.position.set(-0.42, 0.45, 0.35);
    root.add(liver);

    const gallbladder = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x067647, roughness: 0.3 })
    );
    gallbladder.scale.set(0.8, 1.4, 0.8);
    gallbladder.position.set(-0.38, 0.1, 0.58);
    root.add(gallbladder);

    const stomach = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        roughness: 0.45,
        transparent: isTranslucent,
        opacity: baseOpacity,
      })
    );
    stomach.scale.set(0.85, 1.25, 0.75);
    stomach.position.set(0.45, 0.32, 0.38);
    root.add(stomach);

    const colonFrame = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.16, 16, 36, Math.PI * 1.45),
      new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.5,
        transparent: isTranslucent,
        opacity: baseOpacity,
      })
    );
    colonFrame.position.set(0, -0.45, 0.32);
    root.add(colonFrame);
    return root;
  }

  // 8. UROLOGY RENAL
  if (modelType === 'urology_renal') {
    [-0.62, 0.62].forEach((x, idx) => {
      const kidney = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 22, 22),
        new THREE.MeshStandardMaterial({
          color: 0x1d4ed8,
          roughness: 0.4,
          transparent: isTranslucent,
          opacity: baseOpacity,
        })
      );
      kidney.scale.set(0.78, 1.35, 0.68);
      kidney.position.set(x, idx === 0 ? 0.52 : 0.62, 0.15);
      root.add(kidney);

      const ureter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 1.15, 10),
        new THREE.MeshStandardMaterial({ color: 0x0284c7 })
      );
      ureter.position.set(x * 0.62, -0.1, 0.22);
      ureter.rotation.z = x > 0 ? -0.25 : 0.25;
      root.add(ureter);
    });

    const bladder = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.35,
        transparent: isTranslucent,
        opacity: baseOpacity,
      })
    );
    bladder.position.set(0, -0.75, 0.32);
    root.add(bladder);
    return root;
  }

  // 9. OBGYN PELVIC
  if (modelType === 'obgyn_pelvic') {
    const uterus = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0xbe123c,
        roughness: 0.4,
        transparent: isTranslucent,
        opacity: baseOpacity,
      })
    );
    uterus.scale.set(0.95, 1.35, 0.72);
    uterus.position.set(0, 0.05, 0.3);
    root.add(uterus);

    [-0.82, 0.82].forEach((x) => {
      const ovary = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 18, 18),
        new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.35 })
      );
      ovary.position.set(x, 0.35, 0.2);
      root.add(ovary);
    });
    return root;
  }

  // 10. ENT AIRWAY DEFAULT
  const airwayTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.22, 1.55, 22),
    new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.35,
      transparent: true,
      opacity: isTranslucent ? 0.3 : 0.8,
    })
  );
  airwayTube.position.set(0, -0.1, 0.35);
  root.add(airwayTube);

  [-0.42, 0.42].forEach((x) => {
    const sinus = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 18),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 })
    );
    sinus.position.set(x, 0.45, 0.55);
    root.add(sinus);
  });

  return root;
}

export interface LoadedAnatomyResult {
  group: THREE.Group;
  sourceMode: 'glb_segmented' | 'schematic_fallback';
  selectableMeshes: THREE.Object3D[];
}
