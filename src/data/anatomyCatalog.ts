export type AnatomyLayerKey =
  | 'skin'
  | 'muscles'
  | 'bones'
  | 'organs'
  | 'vessels_nerves';

export interface AnatomySystemAsset {
  id: string;
  titleAr: string;
  titleEn: string;
  modelUrl: string;
  defaultCameraPos: [number, number, number];
  defaultTarget: [number, number, number];
  availableLayers: AnatomyLayerKey[];
  /** Mesh name prefixes used to group Blender nodes into toggleable layers */
  layerPrefixes: Record<AnatomyLayerKey, string[]>;
}

export const ANATOMY_SYSTEMS: AnatomySystemAsset[] = [
  {
    id: 'cardiovascular',
    titleAr: 'القلب والدورة الدموية',
    titleEn: 'Heart & Cardiovascular System',
    modelUrl: '/models/anatomy/cardiovascular-system.glb',
    defaultCameraPos: [0, 0.2, 2.2],
    defaultTarget: [0, 0, 0],
    availableLayers: ['bones', 'organs', 'vessels_nerves'],
    layerPrefixes: {
      skin: ['skin_'],
      muscles: ['muscle_'],
      bones: ['bone_', 'rib_', 'sternum_'],
      organs: ['heart_', 'valve_', 'pericardium_'],
      vessels_nerves: ['artery_', 'vein_', 'aorta_', 'nerve_'],
    },
  },
  {
    id: 'respiratory',
    titleAr: 'الجهاز التنفسي',
    titleEn: 'Respiratory System',
    modelUrl: '/models/anatomy/respiratory-system.glb',
    defaultCameraPos: [0, 0.25, 2.5],
    defaultTarget: [0, 0.1, 0],
    availableLayers: ['muscles', 'bones', 'organs', 'vessels_nerves'],
    layerPrefixes: {
      skin: ['skin_'],
      muscles: ['diaphragm_', 'intercostal_'],
      bones: ['rib_', 'clavicle_', 'vertebra_'],
      organs: ['lung_', 'trachea_', 'bronch_', 'larynx_'],
      vessels_nerves: ['pulmonary_', 'nerve_'],
    },
  },
  {
    id: 'skeletal',
    titleAr: 'الجهاز الهيكلي',
    titleEn: 'Skeletal System',
    modelUrl: '/models/anatomy/skeletal-system.glb',
    defaultCameraPos: [0, 0.9, 3.2],
    defaultTarget: [0, 0.9, 0],
    availableLayers: ['bones', 'muscles'],
    layerPrefixes: {
      skin: ['skin_'],
      muscles: ['ligament_', 'tendon_', 'cartilage_'],
      bones: ['bone_', 'skull_', 'spine_', 'pelvis_', 'femur_', 'rib_'],
      organs: [],
      vessels_nerves: [],
    },
  },
  {
    id: 'nervous',
    titleAr: 'الجهاز العصبي',
    titleEn: 'Nervous System',
    modelUrl: '/models/anatomy/nervous-system.glb',
    defaultCameraPos: [0, 0.4, 2.0],
    defaultTarget: [0, 0.35, 0],
    availableLayers: ['bones', 'organs', 'vessels_nerves'],
    layerPrefixes: {
      skin: [],
      muscles: [],
      bones: ['skull_', 'cranium_', 'vertebra_'],
      organs: ['brain_', 'cerebellum_', 'brainstem_', 'cortex_'],
      vessels_nerves: ['nerve_', 'spinal_', 'cranial_'],
    },
  },
  {
    id: 'digestive_pelvis',
    titleAr: 'الجهاز الهضمي والحوض',
    titleEn: 'Abdomen, GI & Pelvis',
    modelUrl: '/models/anatomy/digestive-pelvis.glb',
    defaultCameraPos: [0, 0, 2.4],
    defaultTarget: [0, 0, 0],
    availableLayers: ['muscles', 'bones', 'organs', 'vessels_nerves'],
    layerPrefixes: {
      skin: ['skin_'],
      muscles: ['abdominal_', 'pelvic_floor_'],
      bones: ['pelvis_', 'sacrum_', 'lumbar_'],
      organs: ['liver_', 'stomach_', 'intestine_', 'kidney_', 'bladder_'],
      vessels_nerves: ['artery_', 'vein_', 'plexus_'],
    },
  },
];
