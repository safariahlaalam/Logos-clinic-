// Vaccinations: records on the paediatric profile, and due / overdue doses
// from a national schedule. Pure and deterministic.
//
// No schedule ships with LOGOS yet: due dates must follow the current Iraqi
// Ministry of Health schedule, which the clinic owner has to provide or approve
// (plan decision P1). Until then NATIONAL_SCHEDULE is null, records can be kept,
// and no due or overdue date is shown.

import type { VaccinationRecord } from '@/types/clinic-platform';

export interface ScheduledDose {
  id: string;
  vaccineAr: string;
  vaccineEn: string;
  doseLabel: string;
  /** Recommended age, in days from birth. */
  ageDays: number;
}

export interface VaccineSchedule {
  id: string;
  nameAr: string;
  nameEn: string;
  version: string;
  source: string;
  /** Days after the recommended age before a dose counts as overdue. */
  graceDays: number;
  doses: ScheduledDose[];
}

/** Not configured yet (plan decision P1). */
export const NATIONAL_SCHEDULE: VaccineSchedule | null = null;

/** Names offered while typing. Suggestions only; they set no dates. */
export const VACCINE_SUGGESTIONS = [
  'BCG',
  'Hepatitis B',
  'OPV',
  'IPV',
  'Pentavalent (DTP-HepB-Hib)',
  'Hexavalent (DTP-HepB-Hib-IPV)',
  'Rotavirus',
  'PCV (pneumococcal)',
  'Measles',
  'MMR',
  'DTP booster',
  'Vitamin A',
];

export type DoseState = 'given' | 'overdue' | 'due' | 'upcoming';

export interface DoseStatus {
  dose: ScheduledDose;
  state: DoseState;
  dueOn: string;
  record?: VaccinationRecord;
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Each scheduled dose with its state. A record counts for a dose only when it
 * was linked to that dose (`scheduleDoseId`), so a free-text entry never hides
 * a missed dose. "due": recommended date reached, within the grace period.
 */
export function scheduleStatus(
  schedule: VaccineSchedule | null,
  dateOfBirth: string | undefined,
  records: VaccinationRecord[],
  today: string
): DoseStatus[] | null {
  if (!schedule || !dateOfBirth) return null;
  return schedule.doses.map((dose) => {
    const dueOn = addDays(dateOfBirth, dose.ageDays);
    const record = records.find((r) => r.scheduleDoseId === dose.id);
    let state: DoseState;
    if (record) state = 'given';
    else if (today < dueOn) state = 'upcoming';
    else if (today > addDays(dueOn, schedule.graceDays)) state = 'overdue';
    else state = 'due';
    return { dose, state, dueOn, record };
  });
}

/** Records newest first. */
export function sortedRecords(records: VaccinationRecord[] | undefined): VaccinationRecord[] {
  return [...(records ?? [])].sort((a, b) => b.givenOn.localeCompare(a.givenOn));
}
