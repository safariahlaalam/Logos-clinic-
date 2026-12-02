import {
  SPECIALTIES_CONFIG,
  SPECIALTIES_LIST,
  SpecialtyConfig,
  SpecialtyKey,
  getSpecialtyConfig,
} from '@/config/specialties';

export { SPECIALTIES_CONFIG, SPECIALTIES_LIST, getSpecialtyConfig };
export type { SpecialtyConfig, SpecialtyKey };

export function getSpecialtyById(id?: string | null): SpecialtyConfig {
  return getSpecialtyConfig(id);
}

export function getSpecialtyNameAr(id?: string | null): string {
  return getSpecialtyConfig(id).nameAr;
}

export function getSpecialtyPromptHint(id?: string | null): string {
  return getSpecialtyConfig(id).aiSystemPromptHint;
}
