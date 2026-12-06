// Re-exports all specialty definitions and helper functions from src/data/specialties.ts,
// plus the lookup helpers older screens still import from this path.
import type { AutocompleteItem, SpecialtyConfig, SpecialtyId } from '@/types/logos';
import { SPECIALTIES, getSpecialtyConfig } from '@/data/specialties';

export * from '@/data/specialties';

/** Specialty configs keyed by id (legacy shape used by onboarding, referral and print screens). */
export const SPECIALTIES_CONFIG: Record<string, SpecialtyConfig> = Object.fromEntries(
  SPECIALTIES.map((spec) => [spec.id, spec]),
);

/** Before/after photo galleries are only offered for specialties configured to support them. */
export function isBeforeAfterAllowedForSpecialty(specialtyId: SpecialtyId): boolean {
  return Boolean(getSpecialtyConfig(specialtyId).supportsBeforeAfter);
}

/**
 * Fallback dose-limit lookup for drugs missing from the canonical safety registry.
 *
 * Only entries that carry verified safety data (dose ceilings or an explicit
 * safety-reference status) are returned. A drug that merely appears in a
 * specialty's quick-prescription list is NOT treated as verified, so the
 * safety engine keeps flagging it as an unverified reference instead of
 * silently skipping dose and interaction checks.
 */
export function lookupDrugSafetySpec(drugName: string): AutocompleteItem | null {
  const q = drugName.trim().toLowerCase();
  if (!q) return null;

  for (const spec of SPECIALTIES) {
    const meds = (spec.commonMedications || []) as Array<
      Partial<AutocompleteItem> & { drugName?: string; genericName?: string }
    >;
    for (const med of meds) {
      const name = (med.drugName || med.value || '').toLowerCase();
      const generic = (med.genericName || '').toLowerCase();
      const matches = (name && (name.includes(q) || q.includes(name.split(' ')[0]))) || (generic && generic.includes(q));
      const hasSafetyData =
        typeof med.maxSingleDoseMg === 'number' ||
        typeof med.maxDailyDoseMg === 'number' ||
        Boolean(med.safetyReferenceStatus);
      if (matches && hasSafetyData) {
        return { id: `spec-${spec.id}-${name}`, value: med.drugName || med.value || drugName, ...med } as AutocompleteItem;
      }
    }
  }
  return null;
}
