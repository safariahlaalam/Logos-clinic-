import * as THREE from 'three';
import {
  Anatomy3DModelType,
  AnatomicalPinMark,
  AnatomicalStructureCategory,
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
}

export interface AnatomyModelDescriptor {
  type: Anatomy3DModelType;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  defaultCameraPos: [number, number, number];
  defaultTarget: [number, number, number];
}

export const ANATOMY_MODEL_CATALOG: AnatomyModelDescriptor[] = [
  {
    type: 'surgical_visceral',
    titleAr: 'الباطنية والأحشاء والجهاز الهضمي والغدد',
    titleEn: 'Internal Medicine & Visceral Organs',
    subtitleAr: 'الكبد، المرارة، المعدة، البنكرياس، الطحال، الأمعاء، والغدة الدرقية',
    subtitleEn: 'Liver, Gallbladder, Stomach, Pancreas, Spleen, Bowel & Thyroid',
    defaultCameraPos: [0, 0.3, 6.2],
    defaultTarget: [0, 0, 0],
  },
  {
    type: 'cardiac_heart',
    titleAr: 'القلب والأوعية التاجية',
    titleEn: 'Cardiology — Heart & Coronary Tree',
    subtitleAr: 'الحجرات الأربع، الصمامات، الأبهر، والشرايين التاجية (LAD, RCA, LCx)',
    subtitleEn: '4 Chambers, Valves, Aorta, Pulmonary Trunk & Coronary Arteries',
    defaultCameraPos: [0, 0.2, 5.4],
    defaultTarget: [0, 0, 0],
  },
  {
    type: 'dental_jaw',
    titleAr: 'الفكين والأسنان التفاعلي (نظام FDI)',
    titleEn: 'Dentistry — 3D Maxilla & Mandible (FDI)',
    subtitleAr: '32 سناً دائماً مع اللثة والعظم السنخي وتحديد الحالات المرضية',
    subtitleEn: '32 Permanent Teeth (FDI 11–48), Gingiva & Alveolar Arches',
    defaultCameraPos: [0, 1.4, 5.8],
    defaultTarget: [0, -0.1, 0],
  },
  {
    type: 'facial_anatomy',
    titleAr: 'تشريح الوجه والجلدية والتجميل',
    titleEn: 'Facial Anatomy, Nerves & Aesthetics',
    subtitleAr: 'عضلات التعبير، العصب الوجهي (CN VII)، الشريان الوجهي، ومناطق الحقن',
    subtitleEn: 'Mimetic Muscles, Facial Nerve Branches, Facial Artery & Aesthetic Zones',
    defaultCameraPos: [0, 0.2, 5.5],
    defaultTarget: [0, 0.1, 0],
  },
  {
    type: 'pulmonary_lungs',
    titleAr: 'الرئتان والشجرة القصبية (الصدرية)',
    titleEn: 'Pulmonology — Lungs, Lobes & Bronchial Tree',
    subtitleAr: 'الفصوص الخمسة، الرغامى والقصبات، الجنبة، والحجاب الحاجز',
    subtitleEn: '5 Pulmonary Lobes, Trachea, Bronchial Tree, Pleura & Diaphragm',
    defaultCameraPos: [0, 0.1, 6.4],
    defaultTarget: [0, 0, 0],
  },
  {
    type: 'ent_airway',
    titleAr: 'الصدرية والرئتين ومجرى التنفس (ENT)',
    titleEn: 'Pulmonology & ENT Airway',
    subtitleAr: 'الحنجرة، الرغامى، القصبات الهوائية، وفصوص الرئتين اليمنى واليسرى',
    subtitleEn: 'Larynx, Trachea, Main Bronchi & Bilateral Pulmonary Lobes',
    defaultCameraPos: [0, 0.2, 6.0],
    defaultTarget: [0, 0, 0],
  },
  {
    type: 'urology_renal',
    titleAr: 'الكلى والمسالك البولية',
    titleEn: 'Nephrology & Urology — Renal Tract',
    subtitleAr: 'الكليتان، الشرايين والأوردة الكلوية، الحالبان، المثانة، والبروستات',
    subtitleEn: 'Bilateral Kidneys, Renal Vessels, Ureters, Bladder & Prostate',
    defaultCameraPos: [0, 0.1, 5.8],
    defaultTarget: [0, -0.1, 0],
  },
  {
    type: 'neuro_brain_spine',
    titleAr: 'الدماغ والجملة العصبية',
    titleEn: 'Neurology — Brain & Brainstem',
    subtitleAr: 'الفصوص المخية، المخيخ، جذع الدماغ، والشريان القاعدي',
    subtitleEn: 'Cerebral Lobes, Cerebellum, Brainstem & Circle of Willis',
    defaultCameraPos: [0.6, 0.5, 5.3],
    defaultTarget: [0, 0, 0],
  },
  {
    type: 'orthopedic_msk',
    titleAr: 'العظام ومفصل الركبة والأربطة',
    titleEn: 'Orthopedics — Knee Joint & Ligaments',
    subtitleAr: 'عظم الفخذ، الظنبوب، الرضفة، الغضاريف الهلالية، والأربطة المتصالبة',
    subtitleEn: 'Femur, Tibia, Patella, Menisci & ACL/PCL/MCL/LCL',
    defaultCameraPos: [0.5, 0.2, 5.6],
    defaultTarget: [0, 0, 0],
  },
  {
    type: 'ocular_eye',
    titleAr: 'تشريح كرة العين والشبكية',
    titleEn: 'Ophthalmology — Ocular Globe & Optic Nerve',
    subtitleAr: 'القرنية، القزحية، العدسة، الصلبة، الشبكية، والعصب البصري',
    subtitleEn: 'Cornea, Iris, Lens, Sclera, Retina & Optic Nerve',
    defaultCameraPos: [1.5, 0.3, 5.0],
    defaultTarget: [0, 0, 0],
  },
  {
    type: 'obgyn_pelvic',
    titleAr: 'النسائية والحوض والرحم',
    titleEn: 'OB/GYN — Female Pelvic Anatomy',
    subtitleAr: 'جسم الرحم، بطانة الرحم، عنق الرحم، قناتا فالوب، والمبيضان',
    subtitleEn: 'Uterine Fundus/Body, Cervix, Fallopian Tubes & Bilateral Ovaries',
    defaultCameraPos: [0, 0.3, 5.5],
    defaultTarget: [0, 0, 0],
  },
];

// Dental condition color palette
export const DENTAL_CONDITION_COLORS: Record<
  DentalToothCondition,
  { hex: string; labelAr: string; labelEn: string }
> = {
  healthy: { hex: '#f8fafc', labelAr: 'سليم', labelEn: 'Healthy' },
  caries: { hex: '#b45309', labelAr: 'نخر / تسوس', labelEn: 'Caries' },
  filled: { hex: '#38bdf8', labelAr: 'حشوة تجميلية', labelEn: 'Filled' },
  crown: { hex: '#eab308', labelAr: 'تاج / تلبيس', labelEn: 'Crown' },
  rct: { hex: '#e11d48', labelAr: 'علاج عصب (RCT)', labelEn: 'Root Canal' },
  implant: { hex: '#64748b', labelAr: 'زراعة سن', labelEn: 'Implant' },
  missing: { hex: '#334155', labelAr: 'مفقود / مقلوع', labelEn: 'Missing' },
  extraction_planned: { hex: '#dc2626', labelAr: 'مقرر للقلع', labelEn: 'Extraction Planned' },
  fracture: { hex: '#f97316', labelAr: 'كسر سني', labelEn: 'Fracture' },
};

function createOrganicMaterial(
  color: string | number,
  options?: {
    roughness?: number;
    metalness?: number;
    clearcoat?: number;
    opacity?: number;
    emissive?: string | number;
    emissiveIntensity?: number;
  }
): THREE.MeshPhysicalMaterial {
  const opacity = options?.opacity ?? 1;
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: options?.roughness ?? 0.38,
    metalness: options?.metalness ?? 0.04,
    clearcoat: options?.clearcoat ?? 0.35,
    clearcoatRoughness: 0.25,
    transparent: opacity < 1,
    opacity,
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0,
  });
}

function registerInteractiveMesh(
  mesh: THREE.Mesh,
  meta: AnatomicalMeshMetadata,
  interactiveList: THREE.Mesh[]
) {
  mesh.userData = {
    ...meta,
    originalEmissive:
      (mesh.material as THREE.MeshPhysicalMaterial).emissive?.getHex?.() ?? 0x000000,
    originalEmissiveIntensity:
      (mesh.material as THREE.MeshPhysicalMaterial).emissiveIntensity ?? 0,
  };
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  interactiveList.push(mesh);
}

// ============================================================================
// 1. Internal Medicine & Visceral Organs Builder (الباطنية والأحشاء)
// ============================================================================
function buildVisceralInternalModel(
  root: THREE.Group,
  interactive: THREE.Mesh[]
) {
  // Subtle translucent thoracic/abdominal silhouette guide
  const torsoGuide = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.55, 4.3, 32, 1, true),
    new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.08,
      roughness: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  torsoGuide.scale.set(1.12, 1, 0.68);
  root.add(torsoGuide);

  // Thyroid Gland (Upper neck landmark for Internal/Endocrinology)
  const thyroidMat = createOrganicMaterial(0xd97706, { roughness: 0.32, clearcoat: 0.45 });
  const leftThyroid = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), thyroidMat.clone());
  leftThyroid.scale.set(0.75, 1.45, 0.65);
  leftThyroid.position.set(0.24, 1.85, 0.15);
  registerInteractiveMesh(
    leftThyroid,
    {
      structureId: 'thyroid_left_lobe',
      structureNameAr: 'الفص الأيسر للغدة الدرقية',
      structureNameEn: 'Left Thyroid Lobe',
      category: 'lobe',
      layer: 'organs',
    },
    interactive
  );
  root.add(leftThyroid);

  const rightThyroid = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), thyroidMat.clone());
  rightThyroid.scale.set(0.75, 1.45, 0.65);
  rightThyroid.position.set(-0.24, 1.85, 0.15);
  registerInteractiveMesh(
    rightThyroid,
    {
      structureId: 'thyroid_right_lobe',
      structureNameAr: 'الفص الأيمن للغدة الدرقية',
      structureNameEn: 'Right Thyroid Lobe',
      category: 'lobe',
      layer: 'organs',
    },
    interactive
  );
  root.add(rightThyroid);

  // Liver - Right & Left Lobes (Upper Right Quadrant)
  const liverRight = new THREE.Mesh(
    new THREE.SphereGeometry(0.88, 32, 32),
    createOrganicMaterial(0x881337, { roughness: 0.28, clearcoat: 0.55 })
  );
  liverRight.scale.set(1.15, 0.72, 0.78);
  liverRight.position.set(-0.62, 0.75, 0.18);
  liverRight.rotation.z = -0.18;
  registerInteractiveMesh(
    liverRight,
    {
      structureId: 'liver_right_lobe',
      structureNameAr: 'الفص الأيمن للكبد',
      structureNameEn: 'Right Hepatic Lobe (Liver)',
      category: 'lobe',
      layer: 'organs',
    },
    interactive
  );
  root.add(liverRight);

  const liverLeft = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 28, 28),
    createOrganicMaterial(0x9f1239, { roughness: 0.28, clearcoat: 0.55 })
  );
  liverLeft.scale.set(1.25, 0.52, 0.65);
  liverLeft.position.set(0.15, 0.86, 0.22);
  liverLeft.rotation.z = 0.14;
  registerInteractiveMesh(
    liverLeft,
    {
      structureId: 'liver_left_lobe',
      structureNameAr: 'الفص الأيسر للكبد',
      structureNameEn: 'Left Hepatic Lobe (Liver)',
      category: 'lobe',
      layer: 'organs',
    },
    interactive
  );
  root.add(liverLeft);

  // Gallbladder (Inferior to right liver lobe)
  const gallbladder = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.13, 0.28, 12, 20),
    createOrganicMaterial(0x15803d, { roughness: 0.25, clearcoat: 0.65 })
  );
  gallbladder.position.set(-0.55, 0.34, 0.42);
  gallbladder.rotation.set(0.35, 0, -0.35);
  registerInteractiveMesh(
    gallbladder,
    {
      structureId: 'gallbladder',
      structureNameAr: 'المرارة والقنوات الصفراوية',
      structureNameEn: 'Gallbladder & Biliary Tree',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(gallbladder);

  // Stomach (Epigastric / LUQ)
  const stomachCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, 1.15, 0.05),
    new THREE.Vector3(0.68, 0.85, 0.12),
    new THREE.Vector3(0.75, 0.35, 0.18),
    new THREE.Vector3(0.32, 0.12, 0.14),
    new THREE.Vector3(-0.08, 0.25, 0.08),
  ]);
  const stomachGeo = new THREE.TubeGeometry(stomachCurve, 32, 0.34, 24, false);
  const stomach = new THREE.Mesh(
    stomachGeo,
    createOrganicMaterial(0xe11d48, { roughness: 0.34, clearcoat: 0.48 })
  );
  registerInteractiveMesh(
    stomach,
    {
      structureId: 'stomach_body',
      structureNameAr: 'المعدة والفؤاد والبواب',
      structureNameEn: 'Stomach (Fundus, Body & Antrum)',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(stomach);

  // Pancreas (Retroperitoneal transverse)
  const pancreas = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 0.88, 14, 24),
    createOrganicMaterial(0xf59e0b, { roughness: 0.42, clearcoat: 0.3 })
  );
  pancreas.rotation.z = Math.PI / 2 - 0.14;
  pancreas.position.set(0.22, 0.18, -0.16);
  registerInteractiveMesh(
    pancreas,
    {
      structureId: 'pancreas',
      structureNameAr: 'البنكرياس (الرأس والجسم والذيل)',
      structureNameEn: 'Pancreas (Head, Body & Tail)',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(pancreas);

  // Spleen (Left Hypochondrium)
  const spleen = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 24, 24),
    createOrganicMaterial(0x701a75, { roughness: 0.3, clearcoat: 0.5 })
  );
  spleen.scale.set(0.75, 1.15, 0.85);
  spleen.position.set(1.12, 0.65, -0.15);
  registerInteractiveMesh(
    spleen,
    {
      structureId: 'spleen',
      structureNameAr: 'الطحال',
      structureNameEn: 'Spleen',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(spleen);

  // Colon Frame (Ascending, Transverse, Descending, Sigmoid)
  const colonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, -1.25, 0.12),
    new THREE.Vector3(-0.95, -0.15, 0.15),
    new THREE.Vector3(0.0, -0.05, 0.25),
    new THREE.Vector3(0.95, -0.15, 0.15),
    new THREE.Vector3(0.92, -1.15, 0.08),
    new THREE.Vector3(0.35, -1.52, 0.02),
    new THREE.Vector3(0.0, -1.78, -0.08),
  ]);
  const colon = new THREE.Mesh(
    new THREE.TubeGeometry(colonCurve, 48, 0.22, 20, false),
    createOrganicMaterial(0xfb7185, { roughness: 0.38, clearcoat: 0.4 })
  );
  registerInteractiveMesh(
    colon,
    {
      structureId: 'large_intestine_colon',
      structureNameAr: 'القولون (الصاعد، المستعرض، النازل، والسيني)',
      structureNameEn: 'Large Intestine / Colon',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(colon);

  // Appendix (RLQ - McBurney landmark)
  const appendix = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.06, 0.26, 8, 14),
    createOrganicMaterial(0xf43f5e, { roughness: 0.35 })
  );
  appendix.position.set(-0.85, -1.42, 0.22);
  appendix.rotation.z = 0.55;
  registerInteractiveMesh(
    appendix,
    {
      structureId: 'vermiform_appendix',
      structureNameAr: 'الزائدة الدودية (نقطة ماكبيرني)',
      structureNameEn: 'Vermiform Appendix (RLQ)',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(appendix);

  // Small Intestine Coils (Central Abdomen)
  const smallBowelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.45, -0.45, 0.18),
    new THREE.Vector3(0.45, -0.55, 0.24),
    new THREE.Vector3(-0.48, -0.82, 0.26),
    new THREE.Vector3(0.48, -0.95, 0.22),
    new THREE.Vector3(-0.38, -1.2, 0.18),
    new THREE.Vector3(0.32, -1.25, 0.15),
  ]);
  const smallIntestine = new THREE.Mesh(
    new THREE.TubeGeometry(smallBowelCurve, 56, 0.16, 18, false),
    createOrganicMaterial(0xfda4af, { roughness: 0.36, clearcoat: 0.42 })
  );
  registerInteractiveMesh(
    smallIntestine,
    {
      structureId: 'small_intestine',
      structureNameAr: 'الأمعاء الدقيقة (الاثني عشر، الصائم، واللفائفي)',
      structureNameEn: 'Small Intestine (Duodenum, Jejunum & Ileum)',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(smallIntestine);

  // Abdominal Aorta & Portal Vein (Vascular Layer)
  const aorta = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.1, 2.8, 20),
    createOrganicMaterial(0xdc2626, { roughness: 0.28, clearcoat: 0.5 })
  );
  aorta.position.set(0.08, 0.1, -0.36);
  registerInteractiveMesh(
    aorta,
    {
      structureId: 'abdominal_aorta',
      structureNameAr: 'الشريان الأبهر البطني',
      structureNameEn: 'Abdominal Aorta',
      category: 'artery',
      layer: 'vascular',
    },
    interactive
  );
  root.add(aorta);

  const ivc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.12, 2.8, 20),
    createOrganicMaterial(0x2563eb, { roughness: 0.3, clearcoat: 0.5 })
  );
  ivc.position.set(-0.18, 0.1, -0.36);
  registerInteractiveMesh(
    ivc,
    {
      structureId: 'inferior_vena_cava',
      structureNameAr: 'الوريد الأجوف السفلي والوريد البابي',
      structureNameEn: 'Inferior Vena Cava & Portal System',
      category: 'vein',
      layer: 'vascular',
    },
    interactive
  );
  root.add(ivc);
}

// ============================================================================
// 2. Cardiology Heart & Coronary Model (القلب والشرايين التاجية)
// ============================================================================
function buildCardiacHeartModel(
  root: THREE.Group,
  interactive: THREE.Mesh[]
) {
  // Left Ventricle
  const lv = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 32, 32),
    createOrganicMaterial(0xbe123c, { roughness: 0.3, clearcoat: 0.55 })
  );
  lv.scale.set(0.88, 1.32, 0.88);
  lv.position.set(0.32, -0.25, 0.05);
  lv.rotation.z = -0.28;
  registerInteractiveMesh(
    lv,
    {
      structureId: 'left_ventricle',
      structureNameAr: 'البطين الأيسر (Left Ventricle)',
      structureNameEn: 'Left Ventricle & Apex',
      category: 'chamber',
      layer: 'organs',
    },
    interactive
  );
  root.add(lv);

  // Right Ventricle
  const rv = new THREE.Mesh(
    new THREE.SphereGeometry(0.84, 32, 32),
    createOrganicMaterial(0x9f1239, { roughness: 0.32, clearcoat: 0.5 })
  );
  rv.scale.set(0.85, 1.18, 0.82);
  rv.position.set(-0.35, -0.2, 0.22);
  rv.rotation.z = -0.22;
  registerInteractiveMesh(
    rv,
    {
      structureId: 'right_ventricle',
      structureNameAr: 'البطين الأيمن (Right Ventricle)',
      structureNameEn: 'Right Ventricle',
      category: 'chamber',
      layer: 'organs',
    },
    interactive
  );
  root.add(rv);

  // Left Atrium
  const la = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 24, 24),
    createOrganicMaterial(0xe11d48, { roughness: 0.32, clearcoat: 0.5 })
  );
  la.position.set(0.48, 0.68, -0.18);
  registerInteractiveMesh(
    la,
    {
      structureId: 'left_atrium',
      structureNameAr: 'الأذين الأيسر (Left Atrium)',
      structureNameEn: 'Left Atrium',
      category: 'chamber',
      layer: 'organs',
    },
    interactive
  );
  root.add(la);

  // Right Atrium
  const ra = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 24, 24),
    createOrganicMaterial(0x881337, { roughness: 0.34, clearcoat: 0.48 })
  );
  ra.position.set(-0.62, 0.55, 0.05);
  registerInteractiveMesh(
    ra,
    {
      structureId: 'right_atrium',
      structureNameAr: 'الأذين الأيمن (Right Atrium)',
      structureNameEn: 'Right Atrium',
      category: 'chamber',
      layer: 'organs',
    },
    interactive
  );
  root.add(ra);

  // Aortic Arch
  const aortaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.05, 0.65, 0.05),
    new THREE.Vector3(-0.02, 1.48, 0.02),
    new THREE.Vector3(0.36, 1.65, -0.12),
    new THREE.Vector3(0.52, 1.12, -0.32),
  ]);
  const aorta = new THREE.Mesh(
    new THREE.TubeGeometry(aortaCurve, 32, 0.24, 20, false),
    createOrganicMaterial(0xdc2626, { roughness: 0.26, clearcoat: 0.55 })
  );
  registerInteractiveMesh(
    aorta,
    {
      structureId: 'aortic_arch',
      structureNameAr: 'قوس الشريان الأبهر (Aortic Arch)',
      structureNameEn: 'Ascending Aorta & Aortic Arch',
      category: 'artery',
      layer: 'vascular',
    },
    interactive
  );
  root.add(aorta);

  // Pulmonary Trunk
  const pulmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.55, 0.34),
    new THREE.Vector3(0.05, 1.25, 0.28),
    new THREE.Vector3(0.55, 1.32, 0.12),
  ]);
  const pulmonary = new THREE.Mesh(
    new THREE.TubeGeometry(pulmCurve, 24, 0.21, 20, false),
    createOrganicMaterial(0x2563eb, { roughness: 0.28, clearcoat: 0.5 })
  );
  registerInteractiveMesh(
    pulmonary,
    {
      structureId: 'pulmonary_trunk',
      structureNameAr: 'الجذع الرئوي (Pulmonary Trunk)',
      structureNameEn: 'Pulmonary Artery Trunk',
      category: 'artery',
      layer: 'vascular',
    },
    interactive
  );
  root.add(pulmonary);

  // LAD Coronary Artery (Anterior Interventricular)
  const ladCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 0.68, 0.58),
    new THREE.Vector3(0.05, 0.1, 0.85),
    new THREE.Vector3(0.18, -0.65, 0.78),
    new THREE.Vector3(0.45, -1.25, 0.45),
  ]);
  const lad = new THREE.Mesh(
    new THREE.TubeGeometry(ladCurve, 32, 0.055, 12, false),
    createOrganicMaterial(0xf43f5e, {
      roughness: 0.2,
      emissive: 0x991b1b,
      emissiveIntensity: 0.25,
    })
  );
  registerInteractiveMesh(
    lad,
    {
      structureId: 'lad_coronary_artery',
      structureNameAr: 'الشريان التاجي الأمامي النازل (LAD)',
      structureNameEn: 'Left Anterior Descending Artery (LAD)',
      category: 'artery',
      layer: 'vascular',
    },
    interactive
  );
  root.add(lad);

  // RCA Coronary Artery
  const rcaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.62, 0.55),
    new THREE.Vector3(-0.68, 0.18, 0.58),
    new THREE.Vector3(-0.72, -0.45, 0.35),
    new THREE.Vector3(-0.35, -0.95, 0.12),
  ]);
  const rca = new THREE.Mesh(
    new THREE.TubeGeometry(rcaCurve, 28, 0.05, 12, false),
    createOrganicMaterial(0xf43f5e, {
      roughness: 0.2,
      emissive: 0x991b1b,
      emissiveIntensity: 0.25,
    })
  );
  registerInteractiveMesh(
    rca,
    {
      structureId: 'rca_coronary_artery',
      structureNameAr: 'الشريان التاجي الأيمن (RCA)',
      structureNameEn: 'Right Coronary Artery (RCA)',
      category: 'artery',
      layer: 'vascular',
    },
    interactive
  );
  root.add(rca);
}

// ============================================================================
// 3. Dentistry 3D Maxilla & Mandible with 32 FDI Teeth (الأسنان التفاعلي)
// ============================================================================
const UPPER_FDI_RIGHT_TO_LEFT = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
];

const LOWER_FDI_RIGHT_TO_LEFT = [
  '48', '47', '46', '45', '44', '43', '42', '41',
  '31', '32', '33', '34', '35', '36', '37', '38',
];

function getFdiToothArabicName(fdi: string): string {
  const quad = fdi[0];
  const num = fdi[1];
  const quadName =
    quad === '1'
      ? 'العلوي الأيمن'
      : quad === '2'
      ? 'العلوي الأيسر'
      : quad === '3'
      ? 'السفلي الأيسر'
      : 'السفلي الأيمن';
  const toothMap: Record<string, string> = {
    '1': 'القاطع المركزي',
    '2': 'القاطع الجانبي',
    '3': 'الناب',
    '4': 'الضاحك الأول',
    '5': 'الضاحك الثاني',
    '6': 'الرحى الأولى',
    '7': 'الرحى الثانية',
    '8': 'ضرس العقل (الرحى الثالثة)',
  };
  return `${toothMap[num] || 'سن'} ${quadName} (${fdi})`;
}

function buildDentalJawModel(
  root: THREE.Group,
  interactive: THREE.Mesh[],
  dentalChart: DentalToothRecord[]
) {
  const conditionMap = new Map<string, DentalToothCondition>();
  dentalChart.forEach((rec) => conditionMap.set(rec.fdiNumber, rec.condition));

  // Upper & Lower Gingival Arches
  const buildGingivaArch = (isUpper: boolean) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = (i / 24) * Math.PI; // 0 to PI
      const x = Math.cos(t) * 1.65;
      const z = Math.sin(t) * 2.05 - 0.55;
      const y = isUpper ? 0.52 : -0.52;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 36, 0.25, 16, false),
      createOrganicMaterial(0xf472b6, { roughness: 0.35, clearcoat: 0.5 })
    );
    registerInteractiveMesh(
      mesh,
      {
        structureId: isUpper ? 'maxillary_gingiva' : 'mandibular_gingiva',
        structureNameAr: isUpper ? 'اللثة والعظم السنخي العلوي' : 'اللثة والعظم السنخي السفلي',
        structureNameEn: isUpper ? 'Maxillary Gingiva & Alveolar Ridge' : 'Mandibular Gingiva & Alveolar Ridge',
        category: 'organ_part',
        layer: 'organs',
      },
      interactive
    );
    root.add(mesh);
  };

  buildGingivaArch(true);
  buildGingivaArch(false);

  const buildArchTeeth = (fdiList: string[], isUpper: boolean) => {
    const count = fdiList.length;
    fdiList.forEach((fdi, idx) => {
      const ratio = idx / (count - 1); // 0 = right posterior (-X), 1 = left posterior (+X)
      const angle = Math.PI * (1 - ratio); // PI (-X) -> PI/2 (+Z anterior) -> 0 (+X)
      const x = Math.cos(angle) * 1.62;
      const z = Math.sin(angle) * 2.02 - 0.55;
      const y = isUpper ? 0.24 : -0.24;

      const digit = Number(fdi[1]);
      const isMolar = digit >= 6;
      const isPremolar = digit === 4 || digit === 5;
      const radiusTop = isMolar ? 0.17 : isPremolar ? 0.13 : 0.11;
      const height = digit === 3 ? 0.44 : 0.38;

      const cond = conditionMap.get(fdi) || 'healthy';
      const condColor = DENTAL_CONDITION_COLORS[cond]?.hex || '#f8fafc';

      const geo = isMolar
        ? new THREE.BoxGeometry(radiusTop * 1.75, height, radiusTop * 1.65)
        : new THREE.CylinderGeometry(radiusTop, radiusTop * 0.85, height, 16);

      const mat = createOrganicMaterial(condColor, {
        roughness: cond === 'crown' || cond === 'implant' ? 0.18 : 0.25,
        metalness: cond === 'implant' ? 0.65 : cond === 'crown' ? 0.35 : 0.05,
        clearcoat: 0.7,
        opacity: cond === 'missing' ? 0.22 : 1,
      });

      const toothMesh = new THREE.Mesh(geo, mat);
      toothMesh.position.set(x, y, z);
      toothMesh.lookAt(0, y, -0.55);

      registerInteractiveMesh(
        toothMesh,
        {
          structureId: `tooth_${fdi}`,
          structureNameAr: getFdiToothArabicName(fdi),
          structureNameEn: `Tooth #${fdi} (FDI)`,
          category: 'tooth',
          layer: 'dental',
          fdiNumber: fdi,
        },
        interactive
      );
      root.add(toothMesh);
    });
  };

  buildArchTeeth(UPPER_FDI_RIGHT_TO_LEFT, true);
  buildArchTeeth(LOWER_FDI_RIGHT_TO_LEFT, false);
}

// ============================================================================
// 4. Facial Anatomy (Dermatology & Plastic Surgery)
// ============================================================================
function buildFacialAnatomyModel(
  root: THREE.Group,
  interactive: THREE.Mesh[]
) {
  // Craniofacial Base Sculpt
  const faceBase = new THREE.Mesh(
    new THREE.SphereGeometry(1.38, 36, 36),
    createOrganicMaterial(0xfed7aa, { roughness: 0.45, clearcoat: 0.2 })
  );
  faceBase.scale.set(0.84, 1.18, 0.92);
  registerInteractiveMesh(
    faceBase,
    {
      structureId: 'facial_skin_envelope',
      structureNameAr: 'الجلد والأنسجة تحت الجلد للوجه',
      structureNameEn: 'Facial Cutaneous Envelope & SMAS',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(faceBase);

  // Frontalis & Glabella Complex (Botox Target)
  const frontalis = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.48, 0.25),
    createOrganicMaterial(0xe11d48, { roughness: 0.4 })
  );
  frontalis.position.set(0, 0.85, 1.05);
  frontalis.rotation.x = -0.25;
  registerInteractiveMesh(
    frontalis,
    {
      structureId: 'frontalis_glabella',
      structureNameAr: 'العضلة الجبهية ومنطقة المقطب (Glabella)',
      structureNameEn: 'Frontalis & Glabellar Complex (Botox Zone)',
      category: 'muscle',
      layer: 'organs',
    },
    interactive
  );
  root.add(frontalis);

  // Bilateral Orbicularis Oculi & Malar Cheeks (Filler Zones)
  [-0.48, 0.48].forEach((xPos, i) => {
    const sideAr = i === 0 ? 'الأيمن' : 'الأيسر';
    const sideEn = i === 0 ? 'Right' : 'Left';

    const malar = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 24, 24),
      createOrganicMaterial(0xfb7185, { roughness: 0.38 })
    );
    malar.scale.set(1.05, 0.78, 0.65);
    malar.position.set(xPos, 0.05, 1.08);
    registerInteractiveMesh(
      malar,
      {
        structureId: `malar_fat_pad_${i}`,
        structureNameAr: `الوسادة الوجنية والخد ${sideAr} (منطقة الفيلر)`,
        structureNameEn: `${sideEn} Malar / Zygomatic Cheek Pad`,
        category: 'muscle',
        layer: 'organs',
      },
      interactive
    );
    root.add(malar);

    // Facial Artery Course (Danger Zone for Filler)
    const arteryCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xPos * 1.15, -0.85, 0.85),
      new THREE.Vector3(xPos * 0.78, -0.35, 1.18),
      new THREE.Vector3(xPos * 0.42, 0.25, 1.24),
    ]);
    const artery = new THREE.Mesh(
      new THREE.TubeGeometry(arteryCurve, 24, 0.032, 10, false),
      createOrganicMaterial(0xdc2626, { emissive: 0x991b1b, emissiveIntensity: 0.3 })
    );
    registerInteractiveMesh(
      artery,
      {
        structureId: `facial_artery_${i}`,
        structureNameAr: `الشريان الوجهي والزاوي ${sideAr} (منطقة خطر وعائي)`,
        structureNameEn: `${sideEn} Facial & Angular Artery`,
        category: 'artery',
        layer: 'vascular',
      },
      interactive
    );
    root.add(artery);

    // Facial Nerve Branches (CN VII)
    const nerveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xPos * 1.9, -0.1, 0.2),
      new THREE.Vector3(xPos * 1.4, 0.35, 0.85),
      new THREE.Vector3(xPos * 0.9, 0.75, 1.05),
    ]);
    const nerve = new THREE.Mesh(
      new THREE.TubeGeometry(nerveCurve, 20, 0.025, 8, false),
      createOrganicMaterial(0xfacc15, { emissive: 0xca8a04, emissiveIntensity: 0.25 })
    );
    registerInteractiveMesh(
      nerve,
      {
        structureId: `facial_nerve_${i}`,
        structureNameAr: `تفرعات العصب الوجهي السابع ${sideAr} (CN VII)`,
        structureNameEn: `${sideEn} Facial Nerve Temporal/Zygomatic Branches`,
        category: 'nerve',
        layer: 'nerves',
      },
      interactive
    );
    root.add(nerve);
  });

  // Lips / Orbicularis Oris
  const lips = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.1, 16, 28),
    createOrganicMaterial(0xf43f5e, { roughness: 0.28, clearcoat: 0.55 })
  );
  lips.scale.set(1.25, 0.65, 0.7);
  lips.position.set(0, -0.52, 1.18);
  registerInteractiveMesh(
    lips,
    {
      structureId: 'orbicularis_oris_lips',
      structureNameAr: 'الشفاه والعضلة الدويرية الفموية',
      structureNameEn: 'Lips & Orbicularis Oris',
      category: 'muscle',
      layer: 'organs',
    },
    interactive
  );
  root.add(lips);
}

// ============================================================================
// 5. ENT & Pulmonology Airway Model (الصدرية والأنف والأذن والحنجرة)
// ============================================================================
function buildEntAirwayModel(root: THREE.Group, interactive: THREE.Mesh[]) {
  // Larynx & Trachea
  const trachea = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.17, 1.8, 24),
    createOrganicMaterial(0xfda4af, { roughness: 0.35, clearcoat: 0.45 })
  );
  trachea.position.set(0, 1.05, 0);
  registerInteractiveMesh(
    trachea,
    {
      structureId: 'larynx_trachea',
      structureNameAr: 'الحنجرة والرغامى (القصبة الهوائية)',
      structureNameEn: 'Larynx & Cervical/Thoracic Trachea',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(trachea);

  // Bilateral Lungs
  [-0.88, 0.88].forEach((xPos, idx) => {
    const isRight = idx === 0;
    const lung = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 32, 32),
      createOrganicMaterial(0xfb7185, { roughness: 0.34, clearcoat: 0.4, opacity: 0.92 })
    );
    lung.scale.set(0.76, 1.48, 0.82);
    lung.position.set(xPos, -0.25, 0);
    registerInteractiveMesh(
      lung,
      {
        structureId: isRight ? 'right_lung_lobes' : 'left_lung_lobes',
        structureNameAr: isRight
          ? 'الرئة اليمنى (الفصوص العلوي والمتوسط والسفلي)'
          : 'الرئة اليسرى (الفص العلوي والسفلي)',
        structureNameEn: isRight ? 'Right Lung (Upper, Middle & Lower Lobes)' : 'Left Lung (Upper & Lower Lobes)',
        category: 'lobe',
        layer: 'organs',
      },
      interactive
    );
    root.add(lung);
  });
}

// ============================================================================
// 5b. Pulmonology — Lungs, Lobes & Bronchial Tree (الرئتان والشجرة القصبية)
// ============================================================================
function tubeBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  material: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.82, radius, len, 14),
    material
  );
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return mesh;
}

function buildPulmonaryLungsModel(root: THREE.Group, interactive: THREE.Mesh[]) {
  // Trachea (C-shaped cartilage rings suggested with stacked tori)
  const tracheaMat = createOrganicMaterial(0xfde68a, { roughness: 0.45, clearcoat: 0.3 });
  const trachea = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.7, 24), tracheaMat);
  trachea.position.set(0, 1.35, 0);
  registerInteractiveMesh(
    trachea,
    {
      structureId: 'trachea',
      structureNameAr: 'الرغامى (القصبة الهوائية)',
      structureNameEn: 'Trachea',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(trachea);
  for (let i = 0; i < 9; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.155, 0.014, 8, 24),
      createOrganicMaterial(0xf59e0b, { roughness: 0.5, clearcoat: 0.2 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.6 + i * 0.19, 0);
    root.add(ring);
  }

  // Carina + bronchial tree (recursive branching, deterministic)
  const bronchMat = createOrganicMaterial(0xfcd34d, { roughness: 0.4, clearcoat: 0.3 });
  const carina = new THREE.Vector3(0, 0.5, 0);
  const branch = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number, side: number) => {
    if (depth === 0 || r < 0.012) return;
    const to = from.clone().addScaledVector(dir, len);
    root.add(tubeBetween(from, to, r, bronchMat));
    const d1 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.55 * side).normalize();
    const d2 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), -0.35 * side).normalize();
    d2.y -= 0.25;
    d2.normalize();
    branch(to, d1, len * 0.72, r * 0.72, depth - 1, side);
    branch(to, d2, len * 0.78, r * 0.72, depth - 1, side);
  };
  [-1, 1].forEach((side) => {
    const dir = new THREE.Vector3(0.55 * side, -0.65, 0).normalize();
    const mainEnd = carina.clone().addScaledVector(dir, 0.75);
    const mainBronchus = tubeBetween(carina, mainEnd, 0.11, bronchMat);
    registerInteractiveMesh(
      mainBronchus,
      {
        structureId: side < 0 ? 'right_main_bronchus' : 'left_main_bronchus',
        structureNameAr: side < 0 ? 'القصبة الرئيسية اليمنى' : 'القصبة الرئيسية اليسرى',
        structureNameEn: side < 0 ? 'Right Main Bronchus' : 'Left Main Bronchus',
        category: 'organ_part',
        layer: 'organs',
      },
      interactive
    );
    root.add(mainBronchus);
    branch(mainEnd, new THREE.Vector3(0.35 * side, -0.85, 0.1).normalize(), 0.5, 0.075, 4, side);
    branch(mainEnd, new THREE.Vector3(0.9 * side, -0.2, -0.1).normalize(), 0.45, 0.07, 3, side);
  });

  // Lobes: right lung = 3 lobes (upper, middle, lower); left lung = 2 lobes (upper+lingula, lower)
  const lobes: Array<{
    id: string; ar: string; en: string; pos: [number, number, number]; scale: [number, number, number]; color: number;
  }> = [
    { id: 'rul', ar: 'الفص العلوي الأيمن (RUL)', en: 'Right Upper Lobe (RUL)', pos: [-0.95, 0.55, 0.0], scale: [0.62, 0.78, 0.7], color: 0xfb7185 },
    { id: 'rml', ar: 'الفص الأوسط الأيمن (RML)', en: 'Right Middle Lobe (RML)', pos: [-0.9, -0.28, 0.2], scale: [0.6, 0.42, 0.6], color: 0xf43f5e },
    { id: 'rll', ar: 'الفص السفلي الأيمن (RLL)', en: 'Right Lower Lobe (RLL)', pos: [-0.9, -0.95, -0.12], scale: [0.66, 0.78, 0.74], color: 0xe11d48 },
    { id: 'lul', ar: 'الفص العلوي الأيسر (LUL + اللسينة)', en: 'Left Upper Lobe (LUL + Lingula)', pos: [0.95, 0.2, 0.0], scale: [0.6, 1.15, 0.7], color: 0xfb7185 },
    { id: 'lll', ar: 'الفص السفلي الأيسر (LLL)', en: 'Left Lower Lobe (LLL)', pos: [0.9, -0.95, -0.12], scale: [0.64, 0.78, 0.74], color: 0xe11d48 },
  ];
  lobes.forEach((lb) => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 40),
      createOrganicMaterial(lb.color, { roughness: 0.32, clearcoat: 0.5, opacity: 0.86 })
    );
    mesh.scale.set(...lb.scale);
    mesh.position.set(...lb.pos);
    registerInteractiveMesh(
      mesh,
      {
        structureId: `lobe_${lb.id}`,
        structureNameAr: lb.ar,
        structureNameEn: lb.en,
        category: 'lobe',
        layer: 'organs',
      },
      interactive
    );
    root.add(mesh);
  });

  // Pleural envelope (transparent shell, not interactive)
  [-1, 1].forEach((side) => {
    const pleura = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.1,
        roughness: 0.1,
        clearcoat: 1,
        depthWrite: false,
      })
    );
    pleura.scale.set(0.85, 1.75, 0.95);
    pleura.position.set(0.95 * side, -0.2, 0);
    root.add(pleura);
  });

  // Diaphragm domes
  const diaphragm = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2.4),
    createOrganicMaterial(0xc2410c, { roughness: 0.55, clearcoat: 0.15, opacity: 0.8 })
  );
  diaphragm.scale.set(1.25, 0.45, 0.8);
  diaphragm.rotation.x = Math.PI;
  diaphragm.position.set(0, -1.95, 0);
  registerInteractiveMesh(
    diaphragm,
    {
      structureId: 'diaphragm',
      structureNameAr: 'الحجاب الحاجز',
      structureNameEn: 'Diaphragm',
      category: 'muscle',
      layer: 'organs',
    },
    interactive
  );
  root.add(diaphragm);
}

// ============================================================================
// 6. Urology & Nephrology Renal Tract (الكلى والمسالك البولية)
// ============================================================================
function buildUrologyRenalModel(root: THREE.Group, interactive: THREE.Mesh[]) {
  [-0.85, 0.85].forEach((xPos, idx) => {
    const isRight = idx === 0;
    const kidney = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 28, 28),
      createOrganicMaterial(0x9f1239, { roughness: 0.28, clearcoat: 0.55 })
    );
    kidney.scale.set(0.68, 1.25, 0.62);
    kidney.position.set(xPos, isRight ? 0.58 : 0.72, 0);
    registerInteractiveMesh(
      kidney,
      {
        structureId: isRight ? 'right_kidney' : 'left_kidney',
        structureNameAr: isRight ? 'الكلية اليمنى وحويضة الكلية' : 'الكلية اليسرى وحويضة الكلية',
        structureNameEn: isRight ? 'Right Kidney & Renal Pelvis' : 'Left Kidney & Renal Pelvis',
        category: 'organ_part',
        layer: 'organs',
      },
      interactive
    );
    root.add(kidney);

    // Ureter
    const ureterCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xPos * 0.75, 0.45, 0),
      new THREE.Vector3(xPos * 0.55, -0.45, 0.08),
      new THREE.Vector3(xPos * 0.28, -1.25, 0.15),
    ]);
    const ureter = new THREE.Mesh(
      new THREE.TubeGeometry(ureterCurve, 24, 0.045, 10, false),
      createOrganicMaterial(0xfbbf24, { roughness: 0.3 })
    );
    registerInteractiveMesh(
      ureter,
      {
        structureId: isRight ? 'right_ureter' : 'left_ureter',
        structureNameAr: isRight ? 'الحالب الأيمن' : 'الحالب الأيسر',
        structureNameEn: isRight ? 'Right Ureter' : 'Left Ureter',
        category: 'organ_part',
        layer: 'organs',
      },
      interactive
    );
    root.add(ureter);
  });

  // Urinary Bladder
  const bladder = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 28, 28),
    createOrganicMaterial(0xf43f5e, { roughness: 0.32, clearcoat: 0.5 })
  );
  bladder.scale.set(1.05, 0.88, 0.9);
  bladder.position.set(0, -1.35, 0.18);
  registerInteractiveMesh(
    bladder,
    {
      structureId: 'urinary_bladder',
      structureNameAr: 'المثانة البولية وعنق المثانة',
      structureNameEn: 'Urinary Bladder & Trigone',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(bladder);
}

// ============================================================================
// 7. Remaining Specialized Models (Neuro, Ortho, Ocular, OB/GYN)
// ============================================================================
function buildNeuroBrainModel(root: THREE.Group, interactive: THREE.Mesh[]) {
  [-0.58, 0.58].forEach((xPos, idx) => {
    const isRight = idx === 0;
    const hemi = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 32, 32),
      createOrganicMaterial(0xfda4af, { roughness: 0.42, clearcoat: 0.35 })
    );
    hemi.scale.set(0.62, 0.92, 1.24);
    hemi.position.set(xPos, 0.35, 0);
    registerInteractiveMesh(
      hemi,
      {
        structureId: isRight ? 'right_cerebral_hemisphere' : 'left_cerebral_hemisphere',
        structureNameAr: isRight ? 'نصف الكرة المخية الأيمن' : 'نصف الكرة المخية الأيسر',
        structureNameEn: isRight ? 'Right Cerebral Hemisphere' : 'Left Cerebral Hemisphere',
        category: 'lobe',
        layer: 'organs',
      },
      interactive
    );
    root.add(hemi);
  });

  const cerebellum = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 24, 24),
    createOrganicMaterial(0xf43f5e, { roughness: 0.45 })
  );
  cerebellum.scale.set(1.25, 0.65, 0.78);
  cerebellum.position.set(0, -0.58, -0.62);
  registerInteractiveMesh(
    cerebellum,
    {
      structureId: 'cerebellum',
      structureNameAr: 'المخيخ (Cerebellum)',
      structureNameEn: 'Cerebellum',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(cerebellum);

  const brainstem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.16, 1.35, 20),
    createOrganicMaterial(0xfecdd3, { roughness: 0.38 })
  );
  brainstem.position.set(0, -0.88, -0.15);
  registerInteractiveMesh(
    brainstem,
    {
      structureId: 'brainstem_cord',
      structureNameAr: 'جذع الدماغ والنخاع الشوكي العنقي',
      structureNameEn: 'Brainstem (Midbrain, Pons, Medulla)',
      category: 'nerve',
      layer: 'nerves',
    },
    interactive
  );
  root.add(brainstem);
}

function buildOrthopedicKneeModel(root: THREE.Group, interactive: THREE.Mesh[]) {
  const boneMat = createOrganicMaterial(0xf1f5f9, { roughness: 0.48, clearcoat: 0.15 });
  const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 1.65, 24), boneMat);
  femur.position.set(0, 1.02, 0);
  registerInteractiveMesh(
    femur,
    {
      structureId: 'distal_femur',
      structureNameAr: 'نهاية عظم الفخذ واللقمتان (Femoral Condyles)',
      structureNameEn: 'Distal Femur & Condyles',
      category: 'bone',
      layer: 'skeletal',
    },
    interactive
  );
  root.add(femur);

  const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.42, 1.65, 24), boneMat.clone());
  tibia.position.set(0, -1.02, 0);
  registerInteractiveMesh(
    tibia,
    {
      structureId: 'proximal_tibia',
      structureNameAr: 'الظنبوب والهضبة الظنبوبية (Tibial Plateau)',
      structureNameEn: 'Proximal Tibia & Plateau',
      category: 'bone',
      layer: 'skeletal',
    },
    interactive
  );
  root.add(tibia);

  const patella = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 20, 20),
    createOrganicMaterial(0xe2e8f0, { roughness: 0.4 })
  );
  patella.scale.set(0.95, 1.05, 0.45);
  patella.position.set(0, 0.18, 0.72);
  registerInteractiveMesh(
    patella,
    {
      structureId: 'patella',
      structureNameAr: 'الرضفة (Patella)',
      structureNameEn: 'Patella (Kneecap)',
      category: 'bone',
      layer: 'skeletal',
    },
    interactive
  );
  root.add(patella);

  const acl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.72, 12),
    createOrganicMaterial(0x0ea5e9, { roughness: 0.25 })
  );
  acl.position.set(0, 0, 0.08);
  acl.rotation.z = 0.42;
  registerInteractiveMesh(
    acl,
    {
      structureId: 'acl_meniscus',
      structureNameAr: 'الرباط المتصالب الأمامي (ACL) والغضروف الهلالي',
      structureNameEn: 'Anterior Cruciate Ligament (ACL) & Meniscus',
      category: 'ligament',
      layer: 'organs',
    },
    interactive
  );
  root.add(acl);
}

function buildOcularEyeModel(root: THREE.Group, interactive: THREE.Mesh[]) {
  const sclera = new THREE.Mesh(
    new THREE.SphereGeometry(1.32, 36, 36),
    createOrganicMaterial(0xf8fafc, { roughness: 0.2, clearcoat: 0.8 })
  );
  registerInteractiveMesh(
    sclera,
    {
      structureId: 'sclera_globe',
      structureNameAr: 'الصلبة وكرة العين (Sclera)',
      structureNameEn: 'Sclera & Ocular Globe',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(sclera);

  const iris = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.14, 32),
    createOrganicMaterial(0x0284c7, { roughness: 0.25, clearcoat: 0.85 })
  );
  iris.rotation.x = Math.PI / 2;
  iris.position.set(0, 0, 1.24);
  registerInteractiveMesh(
    iris,
    {
      structureId: 'cornea_iris_lens',
      structureNameAr: 'القرنية والقزحية والعدسة البلورية',
      structureNameEn: 'Cornea, Iris, Pupil & Crystalline Lens',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(iris);

  const opticNerve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.22, 1.25, 20),
    createOrganicMaterial(0xfacc15, { roughness: 0.32 })
  );
  opticNerve.rotation.x = Math.PI / 2;
  opticNerve.position.set(0.25, 0, -1.65);
  registerInteractiveMesh(
    opticNerve,
    {
      structureId: 'optic_nerve_retina',
      structureNameAr: 'العصب البصري والبقعة الصفراء (Optic Nerve & Macula)',
      structureNameEn: 'Optic Nerve (CN II) & Retina',
      category: 'nerve',
      layer: 'nerves',
    },
    interactive
  );
  root.add(opticNerve);
}

function buildObgynPelvicModel(root: THREE.Group, interactive: THREE.Mesh[]) {
  const uterus = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 32, 32),
    createOrganicMaterial(0xe11d48, { roughness: 0.3, clearcoat: 0.55 })
  );
  uterus.scale.set(0.95, 1.28, 0.68);
  uterus.position.set(0, 0.15, 0);
  registerInteractiveMesh(
    uterus,
    {
      structureId: 'uterus_endometrium',
      structureNameAr: 'جسم الرحم وبطانة الرحم وعنق الرحم',
      structureNameEn: 'Uterine Body, Endometrium & Cervix',
      category: 'organ_part',
      layer: 'organs',
    },
    interactive
  );
  root.add(uterus);

  [-1.25, 1.25].forEach((xPos, idx) => {
    const isRight = idx === 0;
    const ovary = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 22, 22),
      createOrganicMaterial(0xfbbf24, { roughness: 0.32, clearcoat: 0.5 })
    );
    ovary.scale.set(1.25, 0.85, 0.78);
    ovary.position.set(xPos, 0.55, 0.08);
    registerInteractiveMesh(
      ovary,
      {
        structureId: isRight ? 'right_ovary_tube' : 'left_ovary_tube',
        structureNameAr: isRight ? 'المبيض الأيمن وقناة فالوب' : 'المبيض الأيسر وقناة فالوب',
        structureNameEn: isRight ? 'Right Ovary & Fallopian Tube' : 'Left Ovary & Fallopian Tube',
        category: 'organ_part',
        layer: 'organs',
      },
      interactive
    );
    root.add(ovary);
  });
}

// ============================================================================
// Master Builder Dispatcher
// ============================================================================
export function buildAnatomyModelGroup(
  modelType: Anatomy3DModelType,
  dentalChart: DentalToothRecord[] = []
): {
  group: THREE.Group;
  interactiveMeshes: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const interactiveMeshes: THREE.Mesh[] = [];

  switch (modelType) {
    case 'cardiac_heart':
      buildCardiacHeartModel(group, interactiveMeshes);
      break;
    case 'dental_jaw':
      buildDentalJawModel(group, interactiveMeshes, dentalChart);
      break;
    case 'facial_anatomy':
      buildFacialAnatomyModel(group, interactiveMeshes);
      break;
    case 'ent_airway':
      buildEntAirwayModel(group, interactiveMeshes);
      break;
    case 'pulmonary_lungs':
      buildPulmonaryLungsModel(group, interactiveMeshes);
      break;
    case 'urology_renal':
      buildUrologyRenalModel(group, interactiveMeshes);
      break;
    case 'neuro_brain_spine':
      buildNeuroBrainModel(group, interactiveMeshes);
      break;
    case 'orthopedic_msk':
      buildOrthopedicKneeModel(group, interactiveMeshes);
      break;
    case 'ocular_eye':
      buildOcularEyeModel(group, interactiveMeshes);
      break;
    case 'obgyn_pelvic':
      buildObgynPelvicModel(group, interactiveMeshes);
      break;
    case 'surgical_visceral':
    case 'none':
    default:
      buildVisceralInternalModel(group, interactiveMeshes);
      break;
  }

  return { group, interactiveMeshes };
}

// ============================================================================
// 3D Clinical Pin Markers Builder
// ============================================================================
export function buildPinsGroup(pins: AnatomicalPinMark[]): THREE.Group {
  const pinsGroup = new THREE.Group();

  pins.forEach((pin) => {
    const coords = pin.coordinates3D || pin.position;
    if (!coords) return;

    const pinColor =
      pin.color ||
      (pin.severity === 'lesion'
        ? '#ef4444'
        : pin.severity === 'finding'
        ? '#f59e0b'
        : pin.severity === 'target'
        ? '#8b5cf6'
        : '#10b981');

    const markerHolder = new THREE.Group();
    markerHolder.position.set(coords[0], coords[1], coords[2]);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 16),
      new THREE.MeshStandardMaterial({
        color: pinColor,
        emissive: pinColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    markerHolder.add(head);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.15, 24),
      new THREE.MeshBasicMaterial({
        color: pinColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      })
    );
    markerHolder.add(halo);

    pinsGroup.add(markerHolder);
  });

  return pinsGroup;
}
