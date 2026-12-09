// src/lib/anatomy/anatomyCatalog.ts

export type AnatomicalLayerId =
  | 'skin'
  | 'superficial_fascia'
  | 'deep_fascia'
  | 'muscles'
  | 'skeleton'
  | 'organs'
  | 'vascular'
  | 'nervous'
  | 'lymphatic'
  | 'other';

export type AnatomicalAudience = 'adult' | 'pediatric';

export type AnatomyViewMode = 'surface' | 'dissection' | 'xray' | 'mri' | 'ct';

export interface AssetLicenseMetadata {
  sourceName: 'Z-Anatomy' | 'BodyParts3D' | 'TotalSegmentator' | '3D Slicer' | 'HuBMAP' | 'LOGOS Structured Proxy';
  version: string;
  licenseType: string;
  commercialUsePermitted: boolean;
  attributionRequired: boolean;
  shareAlikeObligation: boolean;
  requiresLegalReviewBeforeCommercialProd: boolean;
  sourceUrl: string;
  notes: string;
}

export interface AnatomicalLayerDefinition {
  id: AnatomicalLayerId;
  order: number; // 1 = الأسطح الخارجية -> 10 = الأعمق
  nameEn: string;
  nameAr: string;
  defaultColorHex: string;
  defaultVisible: boolean;
}

export interface AnatomicalStructureMeta {
  id: string;
  meshName: string; // اسم الشبكة المستقلة داخل ملف GLB
  nameEn: string;
  nameLa: string;
  nameAr: string;
  synonyms: string[];
  abbreviations: string[];
  parentId: string | null;
  layer: AnatomicalLayerId;
  system: string;
  region: 'head_neck' | 'thorax' | 'abdomen_pelvis' | 'upper_limb' | 'lower_limb' | 'whole_body';
  audience: AnatomicalAudience;
  relatedStructureIds: string[];
  clinicalSummaryEn: string;
  clinicalSummaryAr: string;
  license: AssetLicenseMetadata;
}

export interface AnatomicalPathway {
  id: string;
  nameEn: string;
  nameLa: string;
  nameAr: string;
  category: 'nervous' | 'arterial' | 'venous';
  originStructureId: string;
  orderedNodeIds: string[];
  branchIds: string[];
  relatedStructureIds: string[];
  descriptionEn: string;
  descriptionAr: string;
  sourceReference: string;
}

export interface AnatomyAssetBundle {
  id: string;
  titleEn: string;
  titleAr: string;
  audience: AnatomicalAudience;
  region: AnatomicalStructureMeta['region'];
  filePath: string; // مثال: /models/anatomy/thorax-cardiovascular-adult.glb
  estimatedSizeMb: number;
  layersIncluded: AnatomicalLayerId[];
  license: AssetLicenseMetadata;
  /** A model split into one file per system; each is loaded when its layer is shown. */
  parts?: AnatomyBundlePart[];
  /** Placement shared by all parts: source centre, largest dimension and source unit in mm. */
  frame?: { center: [number, number, number]; maxDim: number; sourceUnitMm: number };
  /** Names of every structure in the parts (for search and labels). */
  structureIndexPath?: string;
}

export interface AnatomyBundlePart {
  id: string;
  filePath: string;
  layer: AnatomicalLayerId;
  /** Other layers some of its structures belong to (e.g. fascia in the muscle file). */
  extraLayers?: AnatomicalLayerId[];
  sizeMb: number;
}

export interface ClinicalAnatomyAnnotation {
  id: string;
  patientId?: string;
  consultationId?: string;
  assetId: string;
  structureId: string;
  structureName: string;
  label: string;
  note: string;
  annotationType: 'lesion' | 'stenosis' | 'arrow' | 'note' | 'landmark';
  position: [number, number, number];
  arrowTarget?: [number, number, number];
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  createdBy: string;
  createdAt: string;
  isAutomaticDiagnosis: false; // ضمان سريري صريح
}

/**
 * الطبقات التشريحية العشر مرتبة من السطحي إلى العميق
 */
export const ANATOMICAL_LAYERS: AnatomicalLayerDefinition[] = [
  { id: 'skin', order: 1, nameEn: 'Skin', nameAr: 'الجلد', defaultColorHex: '#d4a373', defaultVisible: false },
  { id: 'superficial_fascia', order: 2, nameEn: 'Superficial Fascia', nameAr: 'اللفافة السطحية', defaultColorHex: '#e9c46a', defaultVisible: false },
  { id: 'deep_fascia', order: 3, nameEn: 'Deep Fascia', nameAr: 'اللفافة العميقة', defaultColorHex: '#cbd5e1', defaultVisible: false },
  { id: 'muscles', order: 4, nameEn: 'Muscles & Tendons', nameAr: 'العضلات والأوتار', defaultColorHex: '#b91c1c', defaultVisible: true },
  { id: 'skeleton', order: 5, nameEn: 'Skeleton & Joints', nameAr: 'الهيكل العظمي والمفاصل', defaultColorHex: '#e2e8f0', defaultVisible: true },
  { id: 'organs', order: 6, nameEn: 'Internal Organs', nameAr: 'الأعضاء الداخلية', defaultColorHex: '#c2410c', defaultVisible: true },
  { id: 'vascular', order: 7, nameEn: 'Arteries & Veins', nameAr: 'الشرايين والأوردة', defaultColorHex: '#dc2626', defaultVisible: true },
  { id: 'nervous', order: 8, nameEn: 'Nervous System', nameAr: 'الجهاز العصبي', defaultColorHex: '#facc15', defaultVisible: true },
  { id: 'lymphatic', order: 9, nameEn: 'Lymphatic System', nameAr: 'الجهاز اللمفاوي', defaultColorHex: '#10b981', defaultVisible: false },
  { id: 'other', order: 10, nameEn: 'Connective & Microanatomy', nameAr: 'الأنسجة الضامة والتراكيب الدقيقة', defaultColorHex: '#8b5cf6', defaultVisible: false },
];

/**
 * سجل التراخيص الموثق للمصادر التشريحية المفتوحة (القسم 21)
 */
export const VERIFIED_LICENSE_REGISTRY: Record<string, AssetLicenseMetadata> = {
  bodyparts3d: {
    sourceName: 'BodyParts3D',
    version: '4.0 (DBCLS)',
    licenseType: 'CC BY-SA 2.1 Japan',
    commercialUsePermitted: true,
    attributionRequired: true,
    shareAlikeObligation: true,
    requiresLegalReviewBeforeCommercialProd: true,
    sourceUrl: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html',
    notes: 'Requires attribution and ShareAlike compliance for derivative 3D anatomical works.',
  },
  zanatomy: {
    sourceName: 'Z-Anatomy',
    version: 'PC-Version FBX models',
    licenseType: 'CC BY-SA 4.0',
    commercialUsePermitted: true,
    attributionRequired: true,
    shareAlikeObligation: true,
    requiresLegalReviewBeforeCommercialProd: true,
    sourceUrl: 'https://github.com/LluisV/Z-Anatomy',
    notes:
      'Z-Anatomy by Lluís Vinent Juanico and contributors, based on BodyParts3D (DBCLS, CC BY-SA 2.1 JP). Converted to GLB, simplified and with label/helper objects removed; the converted models stay CC BY-SA 4.0.',
  },
  totalsegmentator: {
    sourceName: 'TotalSegmentator',
    version: 'v2',
    licenseType: 'Apache-2.0 (Code) / CC BY 4.0 (Dataset)',
    commercialUsePermitted: true,
    attributionRequired: true,
    shareAlikeObligation: false,
    requiresLegalReviewBeforeCommercialProd: false,
    sourceUrl: 'https://github.com/wasserth/TotalSegmentator',
    notes: 'Software license and anatomical dataset license are tracked independently.',
  },
  proxy: {
    sourceName: 'LOGOS Structured Proxy',
    version: '1.0.0',
    licenseType: 'Proprietary — LOGOS Software Services',
    commercialUsePermitted: true,
    attributionRequired: false,
    shareAlikeObligation: false,
    requiresLegalReviewBeforeCommercialProd: false,
    sourceUrl: 'internal://logos-clinic',
    notes: 'Modular schematic verification geometry used only when external GLB asset is not yet placed in public/models/anatomy/.',
  },
};

/**
 * حزم النماذج المعيارية (Modular Bundles) — يتم تحميل الحزمة المطلوبة فقط
 */
export const ANATOMY_ASSET_BUNDLES: AnatomyAssetBundle[] = [
  {
    id: 'adult-whole-body-zanatomy',
    titleEn: 'Whole Body, 3,170 named structures (Z-Anatomy)',
    titleAr: 'الجسم كاملاً، 3,170 تركيباً مسمّى (Z-Anatomy)',
    audience: 'adult',
    region: 'whole_body',
    filePath: '/models/anatomy/zanatomy-index.json',
    structureIndexPath: '/models/anatomy/zanatomy-index.json',
    estimatedSizeMb: 23,
    layersIncluded: ['skin', 'deep_fascia', 'muscles', 'skeleton', 'organs', 'vascular', 'nervous', 'lymphatic', 'other'],
    license: VERIFIED_LICENSE_REGISTRY.zanatomy,
    // Source in centimetres, Y up; measured from the converted files.
    frame: { center: [0, 87.1168, -1.0026], maxDim: 174.434, sourceUnitMm: 10 },
    parts: [
      { id: 'skeletal', filePath: '/models/anatomy/zanatomy-skeletal.glb', layer: 'skeleton', sizeMb: 2.3 },
      { id: 'muscular', filePath: '/models/anatomy/zanatomy-muscular.glb', layer: 'muscles', extraLayers: ['deep_fascia'], sizeMb: 7.0 },
      { id: 'cardiovascular', filePath: '/models/anatomy/zanatomy-cardiovascular.glb', layer: 'vascular', sizeMb: 4.3 },
      { id: 'nervous', filePath: '/models/anatomy/zanatomy-nervous.glb', layer: 'nervous', sizeMb: 5.1 },
      { id: 'visceral', filePath: '/models/anatomy/zanatomy-visceral.glb', layer: 'organs', extraLayers: ['other'], sizeMb: 1.5 },
      { id: 'lymphoid', filePath: '/models/anatomy/zanatomy-lymphoid.glb', layer: 'lymphatic', sizeMb: 0.5 },
      { id: 'joints', filePath: '/models/anatomy/zanatomy-joints.glb', layer: 'other', sizeMb: 1.3 },
      { id: 'regions', filePath: '/models/anatomy/zanatomy-regions.glb', layer: 'skin', sizeMb: 0.9 },
    ],
  },
  {
    id: 'adult-thorax-cardiovascular',
    titleEn: 'Thorax, Heart & Great Vessels (Adult Atlas)',
    titleAr: 'الصدر والقلب والأوعية الكبرى (أطلس بالغين)',
    audience: 'adult',
    region: 'thorax',
    filePath: '/models/anatomy/adult-thorax-cardiovascular.glb',
    estimatedSizeMb: 6.4,
    layersIncluded: ['skin', 'muscles', 'skeleton', 'organs', 'vascular', 'nervous', 'lymphatic'],
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'adult-lower-limb-sciatic',
    titleEn: 'Pelvis & Lower Limb Neurovascular Atlas (Adult)',
    titleAr: 'الحوض والطرف السفلي والعصب الوركي (أطلس بالغين)',
    audience: 'adult',
    region: 'lower_limb',
    filePath: '/models/anatomy/adult-lower-limb-sciatic.glb',
    estimatedSizeMb: 5.8,
    layersIncluded: ['skin', 'deep_fascia', 'muscles', 'skeleton', 'vascular', 'nervous'],
    license: VERIFIED_LICENSE_REGISTRY.bodyparts3d,
  },
  {
    id: 'adult-upper-limb-brachial',
    titleEn: 'Cervical & Brachial Plexus Atlas (Adult)',
    titleAr: 'العنق والضفيرة العضدية والطرف العلوي (أطلس بالغين)',
    audience: 'adult',
    region: 'upper_limb',
    filePath: '/models/anatomy/adult-upper-limb-brachial.glb',
    estimatedSizeMb: 5.1,
    layersIncluded: ['muscles', 'skeleton', 'vascular', 'nervous'],
    license: VERIFIED_LICENSE_REGISTRY.zanatomy,
  },
  {
    id: 'pediatric-thorax-airway',
    titleEn: 'Pediatric Thorax, Airway & Heart Atlas',
    titleAr: 'أطلس الصدر والمجرى التنفسي والقلب للأطفال',
    audience: 'pediatric',
    region: 'thorax',
    filePath: '/models/anatomy/pediatric-thorax-airway.glb',
    estimatedSizeMb: 4.2,
    layersIncluded: ['skin', 'skeleton', 'organs', 'vascular', 'nervous'],
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
];

/**
 * سجل التراكيب التشريحية المستقلة القابلة للتحديد والبحث
 */
export const ANATOMICAL_STRUCTURES: AnatomicalStructureMeta[] = [
  {
    id: 'thoracic_cage',
    meshName: 'mesh_thoracic_cage',
    nameEn: 'Thoracic Cage (Ribs & Sternum)',
    nameLa: 'Cavea thoracis',
    nameAr: 'القفص الصدري (الأضلاع وعظم القص)',
    synonyms: ['Rib cage', 'Sternum', 'Costae'],
    abbreviations: ['TC'],
    parentId: null,
    layer: 'skeleton',
    system: 'Skeletal System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['heart_myocardium', 'pectoralis_major'],
    clinicalSummaryEn: 'Osseocartilaginous framework protecting thoracic viscera and great vessels.',
    clinicalSummaryAr: 'الإطار العظمي الغضروفي الذي يحمي القلب والرئتين والأوعية الكبرى.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'pectoralis_major',
    meshName: 'mesh_pectoralis_major',
    nameEn: 'Pectoralis Major Muscle',
    nameLa: 'Musculus pectoralis major',
    nameAr: 'العضلة الصدرية الكبرى',
    synonyms: ['Pec major', 'Chest muscle'],
    abbreviations: ['PM'],
    parentId: null,
    layer: 'muscles',
    system: 'Muscular System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['thoracic_cage'],
    clinicalSummaryEn: 'Superficial anterior chest wall muscle responsible for humeral adduction and internal rotation.',
    clinicalSummaryAr: 'العضلة السطحية لجدار الصدر الأمامي المسؤولة عن تقريب وتدوير العضد.',
    license: VERIFIED_LICENSE_REGISTRY.zanatomy,
  },
  {
    id: 'heart_myocardium',
    meshName: 'mesh_heart_myocardium',
    nameEn: 'Heart (Myocardium & Chambers)',
    nameLa: 'Cor',
    nameAr: 'القلب (عضلة القلب والحجرات)',
    synonyms: ['Cardiac muscle', 'Left ventricle', 'Right ventricle'],
    abbreviations: ['LV', 'RV'],
    parentId: null,
    layer: 'organs',
    system: 'Cardiovascular System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['ascending_aorta', 'lca_main', 'lad_artery', 'lcx_artery', 'rca_artery'],
    clinicalSummaryEn: 'Four-chamber muscular pump located in the middle mediastinum.',
    clinicalSummaryAr: 'عضو عضلي رباعي الحجرات يقع في المنصف الأوسط ويضخ الدم للدورتين الرئوية والجهازية.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'ascending_aorta',
    meshName: 'mesh_ascending_aorta',
    nameEn: 'Ascending Aorta & Aortic Arch',
    nameLa: 'Aorta ascendens et arcus aortae',
    nameAr: 'الأبهر الصاعد وقوس الأبهر',
    synonyms: ['Aorta', 'Aortic root'],
    abbreviations: ['Ao', 'AAo'],
    parentId: 'heart_myocardium',
    layer: 'vascular',
    system: 'Cardiovascular System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['lca_main', 'rca_artery', 'left_common_carotid'],
    clinicalSummaryEn: 'Originates from the left ventricular outflow tract; gives off coronary arteries at the aortic sinuses.',
    clinicalSummaryAr: 'ينشأ من البطين الأيسر وتعطي جيوبه الشرايين التاجية، ثم يواصل كقوس الأبهر.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'lca_main',
    meshName: 'mesh_lca_main',
    nameEn: 'Left Main Coronary Artery',
    nameLa: 'Arteria coronaria sinistra',
    nameAr: 'الشريان التاجي الأيسر الرئيسي',
    synonyms: ['Left coronary artery', 'LMCA'],
    abbreviations: ['LMCA', 'LCA'],
    parentId: 'ascending_aorta',
    layer: 'vascular',
    system: 'Cardiovascular System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['lad_artery', 'lcx_artery'],
    clinicalSummaryEn: 'Arises from the left aortic sinus and bifurcates into the LAD and LCx arteries.',
    clinicalSummaryAr: 'ينشأ من الجيب الأبهري الأيسر ويتفرع إلى الشريان النازل الأمامي الأيسر والمنعطف الأيسر.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'lad_artery',
    meshName: 'mesh_lad_artery',
    nameEn: 'Left Anterior Descending Artery',
    nameLa: 'Ramus interventricularis anterior',
    nameAr: 'الشريان التاجي النازل الأمامي الأيسر',
    synonyms: ['Anterior interventricular artery', 'LAD'],
    abbreviations: ['LAD'],
    parentId: 'lca_main',
    layer: 'vascular',
    system: 'Cardiovascular System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['lca_main', 'heart_myocardium'],
    clinicalSummaryEn: 'Courses in the anterior interventricular sulcus supplying the anterior LV wall and anterior septum.',
    clinicalSummaryAr: 'يسير في الثلم بين البطينين الأمامي ويغذي الجدار الأمامي للبطين الأيسر والحاجز.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'lcx_artery',
    meshName: 'mesh_lcx_artery',
    nameEn: 'Left Circumflex Artery',
    nameLa: 'Ramus circumflexus',
    nameAr: 'الشريان التاجي المنعطف الأيسر',
    synonyms: ['Circumflex coronary artery'],
    abbreviations: ['LCx', 'LCX'],
    parentId: 'lca_main',
    layer: 'vascular',
    system: 'Cardiovascular System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['lca_main', 'heart_myocardium'],
    clinicalSummaryEn: 'Courses in the left atrioventricular groove supplying the lateral LV wall.',
    clinicalSummaryAr: 'يسير في الثلم الأذيني البطيني الأيسر ويغذي الجدار الجانبي للبطين الأيسر.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'rca_artery',
    meshName: 'mesh_rca_artery',
    nameEn: 'Right Coronary Artery',
    nameLa: 'Arteria coronaria dextra',
    nameAr: 'الشريان التاجي الأيمن',
    synonyms: ['Right coronary'],
    abbreviations: ['RCA'],
    parentId: 'ascending_aorta',
    layer: 'vascular',
    system: 'Cardiovascular System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['ascending_aorta', 'heart_myocardium'],
    clinicalSummaryEn: 'Arises from the right aortic sinus, supplying the right ventricle and usually the SA/AV nodes.',
    clinicalSummaryAr: 'ينشأ من الجيب الأبهري الأيمن ويغذي البطين الأيمن والعقدة الجيبية الأذينية في الغالب.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'left_common_carotid',
    meshName: 'mesh_left_common_carotid',
    nameEn: 'Left Common Carotid Artery',
    nameLa: 'Arteria carotis communis sinistra',
    nameAr: 'الشريان السباتي الأصلي الأيسر',
    synonyms: ['Carotid artery'],
    abbreviations: ['LCCA', 'CCA'],
    parentId: 'ascending_aorta',
    layer: 'vascular',
    system: 'Cardiovascular System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['ascending_aorta', 'vagus_nerve'],
    clinicalSummaryEn: 'Second branch of the aortic arch supplying head and neck structures.',
    clinicalSummaryAr: 'الفرع الثاني المباشر من قوس الأبهر لتروية الرأس والعنق.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'vagus_nerve',
    meshName: 'mesh_vagus_nerve',
    nameEn: 'Vagus Nerve (CN X)',
    nameLa: 'Nervus vagus',
    nameAr: 'العصب المبهم (العصب القحفي العاشر)',
    synonyms: ['Cranial nerve 10', 'Tenth cranial nerve'],
    abbreviations: ['CN X', 'CN10'],
    parentId: null,
    layer: 'nervous',
    system: 'Nervous System',
    region: 'thorax',
    audience: 'adult',
    relatedStructureIds: ['left_common_carotid', 'heart_myocardium'],
    clinicalSummaryEn: 'Major parasympathetic cranial nerve descending in the carotid sheath into the thorax.',
    clinicalSummaryAr: 'أهم عصب قحفي نظير ودي ينزل داخل الغمد السباتي إلى الصدر والبطن.',
    license: VERIFIED_LICENSE_REGISTRY.zanatomy,
  },
  {
    id: 'lumbosacral_plexus',
    meshName: 'mesh_lumbosacral_plexus',
    nameEn: 'Lumbosacral Plexus (L4–S3)',
    nameLa: 'Plexus lumbosacralis',
    nameAr: 'الضفيرة القطنية العجزية (L4–S3)',
    synonyms: ['Sacral plexus'],
    abbreviations: ['LSP'],
    parentId: null,
    layer: 'nervous',
    system: 'Nervous System',
    region: 'lower_limb',
    audience: 'adult',
    relatedStructureIds: ['sciatic_nerve'],
    clinicalSummaryEn: 'Origin of the sciatic nerve from anterior rami of L4 to S3.',
    clinicalSummaryAr: 'منشأ العصب الوركي من الجذور العصبية القطنية العجزية L4 إلى S3.',
    license: VERIFIED_LICENSE_REGISTRY.bodyparts3d,
  },
  {
    id: 'sciatic_nerve',
    meshName: 'mesh_sciatic_nerve',
    nameEn: 'Sciatic Nerve',
    nameLa: 'Nervus ischiadicus',
    nameAr: 'العصب الوركي',
    synonyms: ['Ischiadic nerve', 'عرق النسا'],
    abbreviations: ['SN'],
    parentId: 'lumbosacral_plexus',
    layer: 'nervous',
    system: 'Nervous System',
    region: 'lower_limb',
    audience: 'adult',
    relatedStructureIds: ['lumbosacral_plexus', 'tibial_nerve', 'common_fibular_nerve'],
    clinicalSummaryEn: 'Largest peripheral nerve in the body; exits pelvis via greater sciatic foramen below piriformis.',
    clinicalSummaryAr: 'أكبر عصب محيطي في الجسم؛ يخرج من الحوض عبر الثقبة الوركية الكبرى أسفل العضلة الكمثرية.',
    license: VERIFIED_LICENSE_REGISTRY.bodyparts3d,
  },
  {
    id: 'tibial_nerve',
    meshName: 'mesh_tibial_nerve',
    nameEn: 'Tibial Nerve',
    nameLa: 'Nervus tibialis',
    nameAr: 'العصب الظنبوبي',
    synonyms: ['Posterior tibial nerve'],
    abbreviations: ['TN'],
    parentId: 'sciatic_nerve',
    layer: 'nervous',
    system: 'Nervous System',
    region: 'lower_limb',
    audience: 'adult',
    relatedStructureIds: ['sciatic_nerve', 'common_fibular_nerve'],
    clinicalSummaryEn: 'Medial terminal branch of the sciatic nerve innervating posterior leg compartment.',
    clinicalSummaryAr: 'الفرع الانتهائي الإنسي للعصب الوركي ويغذي الحجرة الخلفية للساق وأخمص القدم.',
    license: VERIFIED_LICENSE_REGISTRY.bodyparts3d,
  },
  {
    id: 'common_fibular_nerve',
    meshName: 'mesh_common_fibular_nerve',
    nameEn: 'Common Fibular (Peroneal) Nerve',
    nameLa: 'Nervus fibularis communis',
    nameAr: 'العصب الشظوي الأصلي',
    synonyms: ['Common peroneal nerve'],
    abbreviations: ['CFN', 'CPN'],
    parentId: 'sciatic_nerve',
    layer: 'nervous',
    system: 'Nervous System',
    region: 'lower_limb',
    audience: 'adult',
    relatedStructureIds: ['sciatic_nerve', 'tibial_nerve'],
    clinicalSummaryEn: 'Lateral terminal branch of the sciatic nerve wrapping around the fibular neck (vulnerable to injury/foot drop).',
    clinicalSummaryAr: 'الفرع الجانبي للعصب الوركي يلتف حول عنق الشظية وتؤدي إصابته لهبوط القدم.',
    license: VERIFIED_LICENSE_REGISTRY.bodyparts3d,
  },
  {
    id: 'pediatric_trachea_bronchi',
    meshName: 'mesh_pediatric_trachea',
    nameEn: 'Pediatric Trachea & Main Bronchi',
    nameLa: 'Trachea et bronchi principales (Pediatric)',
    nameAr: 'القصبة الهوائية والشعب الرئيسية (أطفال)',
    synonyms: ['Pediatric airway', 'Cricoid narrowing'],
    abbreviations: ['Airway'],
    parentId: null,
    layer: 'organs',
    system: 'Respiratory System (Pediatric)',
    region: 'thorax',
    audience: 'pediatric',
    relatedStructureIds: ['pediatric_heart'],
    clinicalSummaryEn: 'Educational pediatric model showing proportionally narrower airway and more cephalad larynx compared with adult anatomy.',
    clinicalSummaryAr: 'نموذج تعليمي للأطفال يوضح ضيق المجرى التنفسي النسبي وارتفاع الحنجرة مقارنة بالبالغين.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
  {
    id: 'pediatric_heart',
    meshName: 'mesh_pediatric_heart',
    nameEn: 'Pediatric Heart & Great Vessels',
    nameLa: 'Cor (Pediatric)',
    nameAr: 'قلب الأطفال والأوعية الكبرى',
    synonyms: ['Child heart'],
    abbreviations: ['Ped-Heart'],
    parentId: null,
    layer: 'organs',
    system: 'Cardiovascular System (Pediatric)',
    region: 'thorax',
    audience: 'pediatric',
    relatedStructureIds: ['pediatric_trachea_bronchi'],
    clinicalSummaryEn: 'Pediatric reference cardiac model — strictly educational, not patient-specific.',
    clinicalSummaryAr: 'نموذج مرجعي تعليمي لقلب الأطفال — لا يمثل تشريح مريض بعينه.',
    license: VERIFIED_LICENSE_REGISTRY.totalsegmentator,
  },
];

/**
 * مستكشف المسارات التشريحية الموثقة فقط (القسم 20.5)
 */
export const ANATOMICAL_PATHWAYS: AnatomicalPathway[] = [
  {
    id: 'pathway_coronary_left',
    nameEn: 'Left Coronary Arterial Pathway (Aorta → LMCA → LAD / LCx)',
    nameLa: 'Systema arteriae coronariae sinistrae',
    nameAr: 'مسار الشريان التاجي الأيسر وتفرعاته',
    category: 'arterial',
    originStructureId: 'ascending_aorta',
    orderedNodeIds: ['ascending_aorta', 'lca_main', 'lad_artery', 'lcx_artery'],
    branchIds: ['lad_artery', 'lcx_artery'],
    relatedStructureIds: ['heart_myocardium', 'rca_artery'],
    descriptionEn: 'Originates from the left aortic sinus via the LMCA and divides into the LAD and LCx along the epicardial sulci.',
    descriptionAr: 'ينشأ من الجيب الأبهري الأيسر عبر الجذع الرئيسي الأيسر ثم يتفرع إلى النازل الأمامي (LAD) والمنعطف (LCx).',
    sourceReference: 'Terminologia Anatomica / TotalSegmentator Cardiac Atlas',
  },
  {
    id: 'pathway_aorta_carotid',
    nameEn: 'Aortic Arch & Left Carotid Pathway',
    nameLa: 'Arcus aortae et arteria carotis communis sinistra',
    nameAr: 'مسار قوس الأبهر والشريان السباتي الأيسر',
    category: 'arterial',
    originStructureId: 'ascending_aorta',
    orderedNodeIds: ['ascending_aorta', 'left_common_carotid'],
    branchIds: ['left_common_carotid', 'rca_artery', 'lca_main'],
    relatedStructureIds: ['vagus_nerve', 'heart_myocardium'],
    descriptionEn: 'Traces systemic arterial outflow from the ascending aorta and arch to the left common carotid artery.',
    descriptionAr: 'يتتبع مسار الدم الشرياني من الأبهر الصاعد وقوس الأبهر نحو الشريان السباتي الأصلي الأيسر.',
    sourceReference: 'Terminologia Anatomica',
  },
  {
    id: 'pathway_sciatic_nerve',
    nameEn: 'Sciatic Nerve Pathway (L4–S3 → Sciatic → Tibial & Common Fibular)',
    nameLa: 'Tractus nervi ischiadici',
    nameAr: 'مسار العصب الوركي وتفرعاته الانتهائية',
    category: 'nervous',
    originStructureId: 'lumbosacral_plexus',
    orderedNodeIds: ['lumbosacral_plexus', 'sciatic_nerve', 'tibial_nerve', 'common_fibular_nerve'],
    branchIds: ['tibial_nerve', 'common_fibular_nerve'],
    relatedStructureIds: [],
    descriptionEn: 'Arises from L4–S3 lumbosacral roots, descends posterior thigh, and divides into tibial and common fibular nerves.',
    descriptionAr: 'ينشأ من الضفيرة القطنية العجزية L4–S3 ويهبط خلف الفخذ ليتفرع إلى الظنبوبي والشظوي الأصلي.',
    sourceReference: 'Terminologia Anatomica / BodyParts3D',
  },
];

/**
 * تطبيع النص العربي والإنجليزي للبحث الطبي السريع
 */
export function normalizeAnatomyQuery(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .trim();
}

/**
 * البحث في التراكيب التشريحية بالإنجليزية واللاتينية والعربية والمرادفات والاختصارات
 */
export function searchAnatomicalStructures(
  query: string,
  options?: { audience?: AnatomicalAudience; layer?: AnatomicalLayerId | 'all' }
): AnatomicalStructureMeta[] {
  const norm = normalizeAnatomyQuery(query);
  return ANATOMICAL_STRUCTURES.filter((item) => {
    if (options?.audience && item.audience !== options.audience) return false;
    if (options?.layer && options.layer !== 'all' && item.layer !== options.layer) return false;
    if (!norm) return true;

    const haystack = [
      item.nameEn,
      item.nameLa,
      item.nameAr,
      item.system,
      ...item.synonyms,
      ...item.abbreviations,
    ]
      .map(normalizeAnatomyQuery)
      .join(' | ');

    return haystack.includes(norm);
  });
}
