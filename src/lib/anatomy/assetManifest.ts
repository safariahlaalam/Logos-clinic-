// src/lib/anatomy/assetManifest.ts

export type AnatomyPopulation = 'adult' | 'pediatric';

export type AnatomySystemId =
  | 'skin'
  | 'superficial_fascia'
  | 'deep_fascia'
  | 'muscular'
  | 'skeletal'
  | 'organs'
  | 'vascular'
  | 'nervous'
  | 'lymphatic'
  | 'dental';

export interface AnatomyModelEntry {
  assetId: string;
  titleEn: string;
  titleAr: string;
  population: AnatomyPopulation;
  system: AnatomySystemId;
  /** مسار ملف النموذج الأساسي داخل public/models/anatomy/ */
  glbPath: string;
  /** مسار اختياري لنسخة أخف للأجهزة المحمولة */
  mobileLodPath?: string;
  /** معامل التحجيم الافتراضي عند التحميل (قابل للتعديل حسب حجم ملفك) */
  defaultScale?: number;
}

export const ANATOMY_MODEL_MANIFEST: AnatomyModelEntry[] = [
  {
    assetId: 'adult-skeletal',
    titleEn: 'Adult Skeletal System',
    titleAr: 'الجهاز الهيكلي للبالغين',
    population: 'adult',
    system: 'skeletal',
    glbPath: '/models/anatomy/adult-skeletal.glb',
    mobileLodPath: '/models/anatomy/adult-skeletal-lod.glb',
    defaultScale: 1,
  },
  {
    assetId: 'adult-muscular',
    titleEn: 'Adult Muscular System',
    titleAr: 'الجهاز العضلي للبالغين',
    population: 'adult',
    system: 'muscular',
    glbPath: '/models/anatomy/adult-muscular.glb',
    mobileLodPath: '/models/anatomy/adult-muscular-lod.glb',
    defaultScale: 1,
  },
  {
    assetId: 'adult-vascular',
    titleEn: 'Adult Vascular System',
    titleAr: 'الجهاز الوعائي للبالغين',
    population: 'adult',
    system: 'vascular',
    glbPath: '/models/anatomy/adult-vascular.glb',
    mobileLodPath: '/models/anatomy/adult-vascular-lod.glb',
    defaultScale: 1,
  },
  {
    assetId: 'adult-nervous',
    titleEn: 'Adult Nervous System',
    titleAr: 'الجهاز العصبي للبالغين',
    population: 'adult',
    system: 'nervous',
    glbPath: '/models/anatomy/adult-nervous.glb',
    mobileLodPath: '/models/anatomy/adult-nervous-lod.glb',
    defaultScale: 1,
  },
  {
    assetId: 'adult-organs',
    titleEn: 'Adult Internal Organs',
    titleAr: 'الأعضاء الداخلية للبالغين',
    population: 'adult',
    system: 'organs',
    glbPath: '/models/anatomy/adult-organs.glb',
    mobileLodPath: '/models/anatomy/adult-organs-lod.glb',
    defaultScale: 1,
  },
  {
    assetId: 'pediatric-skeletal',
    titleEn: 'Pediatric Skeletal System',
    titleAr: 'الجهاز الهيكلي للأطفال',
    population: 'pediatric',
    system: 'skeletal',
    glbPath: '/models/anatomy/pediatric-skeletal.glb',
    defaultScale: 1,
  },
];

/**
 * يرجع قائمة النماذج المناسبة حسب اختيار التخصص (بالغين أو أطفال).
 */
export function getModelsByPopulation(
  isPediatricsSelected: boolean
): AnatomyModelEntry[] {
  const target: AnatomyPopulation = isPediatricsSelected ? 'pediatric' : 'adult';
  return ANATOMY_MODEL_MANIFEST.filter((item) => item.population === target);
}

/**
 * يرجع مسار الملف الأنسب تلقائياً (النسخة العادية أو نسخة الموبايل الخفيفة).
 */
export function resolveModelPath(
  entry: AnatomyModelEntry,
  useMobileLod = false
): string {
  if (useMobileLod && entry.mobileLodPath) {
    return entry.mobileLodPath;
  }
  return entry.glbPath;
}
