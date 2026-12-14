// Drawing quality of the anatomy viewer. Nothing here changes the shape of a structure.

export type QualityId = 'performance' | 'balanced' | 'high';

export interface QualityTier {
  id: QualityId;
  nameEn: string;
  nameAr: string;
  maxPixelRatio: number;
  /** 0: plain surfaces, 1: fibres and grain, 2: plus a finer second scale. */
  detail: 0 | 1 | 2;
  shadowMap: number;
  occlusionSamples: number;
}

export interface QualityChoice {
  id: QualityId;
  /** Shadows, contact shading and moist reflections. */
  light: boolean;
}

export const QUALITY_TIERS: QualityTier[] = [
  { id: 'performance', nameEn: 'Performance', nameAr: 'أداء', maxPixelRatio: 1, detail: 0, shadowMap: 0, occlusionSamples: 0 },
  { id: 'balanced', nameEn: 'Balanced', nameAr: 'متوازن', maxPixelRatio: 1.5, detail: 1, shadowMap: 2048, occlusionSamples: 12 },
  { id: 'high', nameEn: 'High fidelity', nameAr: 'دقة عالية', maxPixelRatio: 2, detail: 2, shadowMap: 4096, occlusionSamples: 24 },
];

export const qualityTier = (id: QualityId): QualityTier => QUALITY_TIERS.find((t) => t.id === id) ?? QUALITY_TIERS[1];

/** A starting point for a device that has not chosen: phones and small machines get the light setting. */
export function defaultQuality(device: { cores?: number; memoryGb?: number; touchOnly?: boolean }): QualityId {
  if (device.touchOnly || (device.memoryGb ?? 8) <= 4 || (device.cores ?? 8) <= 4) return 'performance';
  return 'balanced';
}

/** While turning or zooming, a slow device draws fewer pixels; the still picture is always full size. */
export function movingPixelRatio(current: number, full: number, frameMs: number): number {
  if (frameMs > 42) return Math.min(full, Math.max(0.6, current * 0.85));
  if (frameMs < 24) return Math.min(full, current * 1.08);
  return current;
}

const KEY = 'logos_anatomy_quality';

export function readQuality(storage: Pick<Storage, 'getItem'>): QualityChoice | null {
  try {
    const v = JSON.parse(storage.getItem(KEY) || 'null');
    return v && QUALITY_TIERS.some((t) => t.id === v.id) ? { id: v.id, light: v.light !== false } : null;
  } catch {
    return null;
  }
}

export function saveQuality(storage: Pick<Storage, 'setItem'>, value: QualityChoice): void {
  try {
    storage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Private windows may refuse storage; the choice then lasts until the page closes.
  }
}
