export type AnatomyCategoryId =
  | 'core-systems'
  | 'organs'
  | 'muscular'
  | 'head-dental'
  | 'urogenital';

export interface AnatomyCategory {
  id: AnatomyCategoryId;
  nameEn: string;
  nameAr: string;
  descriptionAr: string;
}

export interface CameraPreset {
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface AnatomyModelConfig {
  id: string;
  fileName: string;
  nameEn: string;
  nameAr: string;
  category: AnatomyCategoryId;
  sizeMb: number;
  descriptionAr: string;
  clinicalSpecialties: string[];
  camera: CameraPreset;
  /** Default scale multiplier when normalized inside the viewer */
  defaultScale?: number;
  /** Optional X-axis mirroring (useful for bilateral limbs) */
  mirrorX?: boolean;
  /** Whether this model belongs to a regional multi-part group */
  isRegionalPart?: boolean;
  /** Suggested search keywords (Arabic & English) */
  keywords: string[];
}

export interface AnatomyCompositeLayer {
  modelId: string;
  /** Mirror along X axis (e.g. reuse right arm muscles as left arm) */
  mirrorX?: boolean;
  /** Optional default opacity (0 to 1) */
  defaultOpacity?: number;
  visibleByDefault?: boolean;
}

export interface AnatomyCompositePreset {
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionAr: string;
  layers: AnatomyCompositeLayer[];
  camera: CameraPreset;
}

/**
 * Base URL for 3D .glb files.
 * - Local/GitHub default: "/models/anatomy"
 * - External CDN (Cloudflare R2 / Supabase / S3): set NEXT_PUBLIC_ANATOMY_MODELS_BASE_URL
 */
export const ANATOMY_MODELS_BASE_URL = (
  process.env.NEXT_PUBLIC_ANATOMY_MODELS_BASE_URL || '/models/anatomy'
).replace(/\/+$/, '');

export function getAnatomyModelUrl(fileName: string): string {
  return `${ANATOMY_MODELS_BASE_URL}/${encodeURIComponent(fileName)}`;
}

export const ANATOMY_CATEGORIES: AnatomyCategory[] = [
  {
    id: 'core-systems',
    nameEn: 'Core Systems',
    nameAr: 'الأنظمة الأساسية',
    descriptionAr: 'الهيكل العظمي، الأوعية الدموية، التنفسي، العصبي، والهضمي',
  },
  {
    id: 'organs',
    nameEn: 'Major Organs',
    nameAr: 'الأعضاء الحيوية',
    descriptionAr: 'القلب التفصيلي ومجموعة الأعضاء الداخلية للجسم',
  },
  {
    id: 'muscular',
    nameEn: 'Muscular System',
    nameAr: 'الجهاز العضلي',
    descriptionAr: 'عضلات الجذع، الرأس والرقبة، والأطراف العلوية والسفلية',
  },
  {
    id: 'head-dental',
    nameEn: 'Head, Brain & Dental',
    nameAr: 'الرأس والدماغ والأسنان',
    descriptionAr: 'تشريح الرأس، الدماغ، والفكين والأسنان',
  },
  {
    id: 'urogenital',
    nameEn: 'Urinary & Reproductive',
    nameAr: 'البولي والتناسلي',
    descriptionAr: 'الجهاز البولي والجهاز التناسلي الذكري والأنثوي',
  },
];

export const ANATOMY_MODELS: AnatomyModelConfig[] = [
  // ── 1. Core Systems ──────────────────────────────────────────────────────
  {
    id: 'skeletal',
    fileName: 'skeleton_system_human_anatomy.glb',
    nameEn: 'Skeletal System',
    nameAr: 'الجهاز الهيكلي (العظام)',
    category: 'core-systems',
    sizeMb: 35.1,
    descriptionAr: 'الهيكل العظمي الكامل مع المفاصل والعمود الفقري والقفص الصدري',
    clinicalSpecialties: ['Orthopedics', 'Rheumatology', 'Physiotherapy'],
    camera: { position: [0, 0.2, 3.2], target: [0, 0, 0], fov: 42 },
    keywords: ['skeleton', 'bones', 'spine', 'joints', 'عظام', 'هيكل', 'عمود فقري', 'مفاصل'],
  },
  {
    id: 'vascular',
    fileName: 'vascular_system.glb',
    nameEn: 'Vascular System',
    nameAr: 'الجهاز الوعائي (الشرايين والأوردة)',
    category: 'core-systems',
    sizeMb: 30.8,
    descriptionAr: 'شبكة الشرايين والأوردة الرئيسية والطرفية في الجسم',
    clinicalSpecialties: ['Cardiology', 'Vascular Surgery', 'Internal Medicine'],
    camera: { position: [0, 0.2, 3.2], target: [0, 0, 0], fov: 42 },
    keywords: ['vascular', 'arteries', 'veins', 'blood', 'شرايين', 'أوردة', 'أوعية دموية'],
  },
  {
    id: 'respiratory',
    fileName: 'respiratory_system.glb',
    nameEn: 'Respiratory System',
    nameAr: 'الجهاز التنفسي',
    category: 'core-systems',
    sizeMb: 42.3,
    descriptionAr: 'القصبة الهوائية، الشعب الهوائية، والرئتان والحجاب الحاجز',
    clinicalSpecialties: ['Pulmonology', 'ENT', 'Internal Medicine'],
    camera: { position: [0, 0.1, 2.4], target: [0, 0, 0], fov: 40 },
    keywords: ['lungs', 'trachea', 'bronchi', 'respiratory', 'رئتين', 'قصبة هوائية', 'تنفس'],
  },
  {
    id: 'nervous',
    fileName: 'nervous_system_body_anatomy.glb',
    nameEn: 'Nervous System',
    nameAr: 'الجهاز العصبي الكامل',
    category: 'core-systems',
    sizeMb: 19.6,
    descriptionAr: 'الجهاز العصبي المركزي والمحيطي والحبل الشوكي وتفرعات الأعصاب',
    clinicalSpecialties: ['Neurology', 'Neurosurgery', 'Pain Management'],
    camera: { position: [0, 0.2, 3.2], target: [0, 0, 0], fov: 42 },
    keywords: ['nervous', 'nerves', 'spinal cord', 'أعصاب', 'حبل شوكي', 'جهاز عصبي'],
  },
  {
    id: 'digestive',
    fileName: 'human_digestive_system.glb',
    nameEn: 'Digestive System',
    nameAr: 'الجهاز الهضمي',
    category: 'core-systems',
    sizeMb: 14.2,
    descriptionAr: 'المريء، المعدة، الكبد، المرارة، البنكرياس، والأمعاء الدقيقة والغليظة',
    clinicalSpecialties: ['Gastroenterology', 'General Surgery', 'Internal Medicine'],
    camera: { position: [0, 0.05, 2.5], target: [0, 0, 0], fov: 40 },
    keywords: ['digestive', 'stomach', 'liver', 'intestine', 'معدة', 'كبد', 'أمعاء', 'هضمي'],
  },

  // ── 2. Major Organs ──────────────────────────────────────────────────────
  {
    id: 'heart',
    fileName: 'human_heart_3d_model__anatomy_structure.glb',
    nameEn: 'Human Heart (Detailed)',
    nameAr: 'القلب البشري (تشريح تفصيلي)',
    category: 'organs',
    sizeMb: 73.2,
    descriptionAr: 'مجسم عالي الدقة لحجرات القلب والصمامات والشرايين التاجية والأبهر',
    clinicalSpecialties: ['Cardiology', 'Cardiothoracic Surgery'],
    camera: { position: [0, 0.05, 2.2], target: [0, 0, 0], fov: 38 },
    keywords: ['heart', 'cardiac', 'aorta', 'valves', 'قلب', 'صمامات', 'شرايين تاجية'],
  },
  {
    id: 'body-organs',
    fileName: 'human_body_organs.glb',
    nameEn: 'Internal Body Organs',
    nameAr: 'الأعضاء الداخلية للجسم',
    category: 'organs',
    sizeMb: 21.8,
    descriptionAr: 'الأعضاء الصدرية والبطنية مجتمعة لشرح العلاقات التشريحية بينها',
    clinicalSpecialties: ['Internal Medicine', 'Family Medicine', 'General Surgery'],
    camera: { position: [0, 0.1, 2.6], target: [0, 0, 0], fov: 40 },
    keywords: ['organs', 'viscera', 'thorax', 'abdomen', 'أعضاء داخلية', 'صدر', 'بطن'],
  },

  // ── 3. Head, Brain & Dental ──────────────────────────────────────────────
  {
    id: 'head',
    fileName: 'human_head_anatomy.glb',
    nameEn: 'Human Head Anatomy',
    nameAr: 'تشريح الرأس',
    category: 'head-dental',
    sizeMb: 13.2,
    descriptionAr: 'التشريح العام للرأس والوجه والجيوب الأنفية والتراكيب المحيطة',
    clinicalSpecialties: ['ENT', 'Maxillofacial Surgery', 'Neurology'],
    camera: { position: [0, 0.05, 2.1], target: [0, 0, 0], fov: 38 },
    keywords: ['head', 'face', 'skull', 'sinus', 'رأس', 'وجه', 'جيوب أنفية'],
  },
  {
    id: 'brain',
    fileName: 'human_brain_anatomy_model.glb',
    nameEn: 'Human Brain',
    nameAr: 'الدماغ البشري',
    category: 'head-dental',
    sizeMb: 5.2,
    descriptionAr: 'فصوص المخ والمخيخ وجذع الدماغ والتلافيف القشرية',
    clinicalSpecialties: ['Neurology', 'Neurosurgery', 'Psychiatry'],
    camera: { position: [0.2, 0.1, 2.1], target: [0, 0, 0], fov: 38 },
    keywords: ['brain', 'cerebrum', 'cerebellum', 'cortex', 'دماغ', 'مخ', 'مخيخ'],
  },
  {
    id: 'teeth',
    fileName: 'teeth_human_anatomy.glb',
    nameEn: 'Teeth & Dental Arch',
    nameAr: 'الأسنان والفكين',
    category: 'head-dental',
    sizeMb: 14.3,
    descriptionAr: 'القوس السني العلوي والسفلي، اللثة، وترتيب الأسنان والجذور',
    clinicalSpecialties: ['Dentistry', 'Orthodontics', 'Oral Surgery'],
    camera: { position: [0, 0.05, 2.0], target: [0, 0, 0], fov: 36 },
    keywords: ['teeth', 'dental', 'jaw', 'gums', 'أسنان', 'فك', 'لثة', 'تقويم'],
  },

  // ── 4. Urinary & Reproductive ────────────────────────────────────────────
  {
    id: 'urinary',
    fileName: 'urinary_system.glb',
    nameEn: 'Urinary System',
    nameAr: 'الجهاز البولي',
    category: 'urogenital',
    sizeMb: 6.2,
    descriptionAr: 'الكليتان، الحالبان، المثانة البولية، والإحليل',
    clinicalSpecialties: ['Urology', 'Nephrology', 'Internal Medicine'],
    camera: { position: [0, 0.05, 2.3], target: [0, 0, 0], fov: 40 },
    keywords: ['urinary', 'kidney', 'bladder', 'ureter', 'كلى', 'مثانة', 'حالب', 'بولي'],
  },
  {
    id: 'male-reproductive',
    fileName: 'male_reproductive_system.glb',
    nameEn: 'Male Reproductive System',
    nameAr: 'الجهاز التناسلي الذكري',
    category: 'urogenital',
    sizeMb: 7.6,
    descriptionAr: 'تشريح البروستات والحويصلات المنوية والخصيتين والقنوات الناقلة',
    clinicalSpecialties: ['Urology', 'Andrology'],
    camera: { position: [0, 0.05, 2.2], target: [0, 0, 0], fov: 40 },
    keywords: ['male', 'reproductive', 'prostate', 'بروستات', 'تناسلي ذكري'],
  },
  {
    id: 'female-reproductive',
    fileName: 'female_reproductive_system.glb',
    nameEn: 'Female Reproductive System',
    nameAr: 'الجهاز التناسلي الأنثوي',
    category: 'urogenital',
    sizeMb: 22.9,
    descriptionAr: 'الرحم، المبيضان، قناتا فالوب، وعنق الرحم',
    clinicalSpecialties: ['Obstetrics & Gynecology'],
    camera: { position: [0, 0.05, 2.2], target: [0, 0, 0], fov: 40 },
    keywords: ['female', 'reproductive', 'uterus', 'ovary', 'رحم', 'مبيض', 'نسائية'],
  },

  // ── 5. Modular Muscular System ───────────────────────────────────────────
  {
    id: 'muscles-torso',
    fileName: 'torso_muscles.glb',
    nameEn: 'Torso Muscles',
    nameAr: 'عضلات الجذع والصدر والبطن',
    category: 'muscular',
    sizeMb: 37.9,
    descriptionAr: 'عضلات الصدر والبطن والظهر والكتف المحورية',
    clinicalSpecialties: ['Orthopedics', 'Sports Medicine', 'Physiotherapy'],
    camera: { position: [0, 0.1, 2.4], target: [0, 0, 0], fov: 40 },
    isRegionalPart: true,
    keywords: ['torso', 'chest', 'abs', 'back', 'muscles', 'جذع', 'صدر', 'بطن', 'ظهر', 'عضلات'],
  },
  {
    id: 'muscles-head-neck',
    fileName: 'head_and_neck_muscles.glb',
    nameEn: 'Head & Neck Muscles',
    nameAr: 'عضلات الرأس والرقبة',
    category: 'muscular',
    sizeMb: 33.4,
    descriptionAr: 'عضلات التعبير الوجهي والمضغ والرقبة والفقرات العنقية',
    clinicalSpecialties: ['ENT', 'Physiotherapy', 'Maxillofacial Surgery'],
    camera: { position: [0, 0.05, 2.1], target: [0, 0, 0], fov: 38 },
    isRegionalPart: true,
    keywords: ['neck', 'face', 'head', 'muscles', 'رقبة', 'وجه', 'عضلات الرأس'],
  },
  {
    id: 'muscles-upper-right',
    fileName: 'upper_limb_muscles_right.glb',
    nameEn: 'Upper Limb Muscles (Right)',
    nameAr: 'عضلات الطرف العلوي (الأيمن)',
    category: 'muscular',
    sizeMb: 13.7,
    descriptionAr: 'عضلات الكتف والذراع والساعد واليد للجهة اليمنى',
    clinicalSpecialties: ['Orthopedics', 'Sports Medicine', 'Physiotherapy'],
    camera: { position: [0, 0.05, 2.3], target: [0, 0, 0], fov: 40 },
    isRegionalPart: true,
    keywords: ['arm', 'shoulder', 'forearm', 'upper limb', 'ذراع', 'كتف', 'طرف علوي'],
  },
  {
    id: 'muscles-lower-right',
    fileName: 'lower_limb_muscles_right.glb',
    nameEn: 'Lower Limb Muscles (Right)',
    nameAr: 'عضلات الطرف السفلي (الأيمن)',
    category: 'muscular',
    sizeMb: 16.5,
    descriptionAr: 'عضلات الحوض والفخذ والساق والقدم للجهة اليمنى',
    clinicalSpecialties: ['Orthopedics', 'Sports Medicine', 'Physiotherapy'],
    camera: { position: [0, 0.05, 2.6], target: [0, 0, 0], fov: 40 },
    isRegionalPart: true,
    keywords: ['leg', 'thigh', 'calf', 'lower limb', 'فخذ', 'ساق', 'طرف سفلي أيمن'],
  },
  {
    id: 'muscles-lower-left',
    fileName: 'lower_limb_muscles_left.glb',
    nameEn: 'Lower Limb Muscles (Left)',
    nameAr: 'عضلات الطرف السفلي (الأيسر)',
    category: 'muscular',
    sizeMb: 15.6,
    descriptionAr: 'عضلات الحوض والفخذ والساق والقدم للجهة اليسرى',
    clinicalSpecialties: ['Orthopedics', 'Sports Medicine', 'Physiotherapy'],
    camera: { position: [0, 0.05, 2.6], target: [0, 0, 0], fov: 40 },
    isRegionalPart: true,
    keywords: ['leg', 'thigh', 'calf', 'lower limb', 'فخذ', 'ساق', 'طرف سفلي أيسر'],
  },
];

/**
 * Multi-layer clinical presets combining multiple .glb files in one scene.
 * Note: "muscular-full-body" mirrors the right upper limb on X to fill the missing left upper limb.
 */
export const ANATOMY_COMPOSITE_PRESETS: AnatomyCompositePreset[] = [
  {
    id: 'muscular-full-body',
    nameEn: 'Full Muscular System (Combined)',
    nameAr: 'الجهاز العضلي الكامل (مدمج)',
    descriptionAr: 'دمج عضلات الجذع والرأس والرقبة والأطراف العلوية والسفلية معاً',
    camera: { position: [0, 0.2, 3.3], target: [0, 0, 0], fov: 42 },
    layers: [
      { modelId: 'muscles-torso', visibleByDefault: true },
      { modelId: 'muscles-head-neck', visibleByDefault: true },
      { modelId: 'muscles-upper-right', visibleByDefault: true },
      { modelId: 'muscles-upper-right', mirrorX: true, visibleByDefault: true },
      { modelId: 'muscles-lower-right', visibleByDefault: true },
      { modelId: 'muscles-lower-left', visibleByDefault: true },
    ],
  },
  {
    id: 'cardiopulmonary',
    nameEn: 'Cardiopulmonary & Vascular',
    nameAr: 'القلب والتنفس والأوعية',
    descriptionAr: 'عرض مشترك للقلب والرئتين والأوعية الدموية',
    camera: { position: [0, 0.1, 2.8], target: [0, 0, 0], fov: 40 },
    layers: [
      { modelId: 'heart', visibleByDefault: true },
      { modelId: 'respiratory', defaultOpacity: 0.75, visibleByDefault: true },
      { modelId: 'vascular', defaultOpacity: 0.85, visibleByDefault: false },
    ],
  },
  {
    id: 'neuro-head',
    nameEn: 'Head & Brain Suite',
    nameAr: 'الرأس والدماغ والأسنان',
    descriptionAr: 'تبديل ومقارنة سريعة بين الرأس والدماغ والأسنان',
    camera: { position: [0, 0.05, 2.2], target: [0, 0, 0], fov: 38 },
    layers: [
      { modelId: 'head', defaultOpacity: 0.5, visibleByDefault: true },
      { modelId: 'brain', visibleByDefault: true },
      { modelId: 'teeth', visibleByDefault: false },
    ],
  },
];

// ── Lookup Helpers ───────────────────────────────────────────────────────────

export const ANATOMY_MODEL_MAP: Record<string, AnatomyModelConfig> = Object.fromEntries(
  ANATOMY_MODELS.map((model) => [model.id, model])
);

export function getAnatomyModelById(id: string): AnatomyModelConfig | undefined {
  return ANATOMY_MODEL_MAP[id];
}

export function getAnatomyModelsByCategory(
  category: AnatomyCategoryId
): AnatomyModelConfig[] {
  return ANATOMY_MODELS.filter((model) => model.category === category);
}

export function getCompositePresetById(
  id: string
): AnatomyCompositePreset | undefined {
  return ANATOMY_COMPOSITE_PRESETS.find((preset) => preset.id === id);
}

export function searchAnatomyModels(query: string): AnatomyModelConfig[] {
  const q = query.trim().toLowerCase();
  if (!q) return ANATOMY_MODELS;
  return ANATOMY_MODELS.filter(
    (m) =>
      m.nameEn.toLowerCase().includes(q) ||
      m.nameAr.includes(q) ||
      m.keywords.some((k) => k.toLowerCase().includes(q))
  );
}

/** Backward-compatible alias if existing components import ANATOMY_CATALOG */
export const ANATOMY_CATALOG = ANATOMY_MODELS;
