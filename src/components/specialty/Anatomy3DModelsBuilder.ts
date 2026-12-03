import * as THREE from 'three';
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

export const DENTAL_CONDITION_COLORS: Record<
  DentalToothCondition,
  { hex: string; labelAr: string }
> = {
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
            structureNameAr: `السن الدائم #${fdi} (${DENTAL_CONDITION_COLORS[condition].labelAr})`,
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
