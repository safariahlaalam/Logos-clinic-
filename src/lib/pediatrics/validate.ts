// src/lib/pediatrics/validate.ts
// Server-side validation for pediatric profile updates (date of birth, growth, milestones).
import type {
  GrowthMeasurement,
  MilestoneObservation,
  PediatricProfile,
  VaccinationRecord,
} from '@/types/clinic-platform';
import { MILESTONES } from '@/lib/pediatrics/milestones';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function num(value: unknown, min: number, max: number): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Value ${value} is outside ${min}-${max}.`);
  return Math.round(n * 100) / 100;
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const t = value.trim().slice(0, max);
  return t || undefined;
}

export interface PediatricUpdateInput {
  patientId: string;
  dateOfBirth?: string | null;
  gender?: 'male' | 'female';
  pediatric?: PediatricProfile;
}

/** Throws an Error with a readable message when the payload is invalid. */
export function normalizePediatricUpdate(raw: unknown, recordedBy: string): PediatricUpdateInput {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid payload.');
  const body = raw as Record<string, unknown>;
  const patientId = typeof body.patientId === 'string' ? body.patientId.trim() : '';
  if (!patientId) throw new Error('patientId is required.');

  const out: PediatricUpdateInput = { patientId };
  const today = todayUtc();

  if (body.dateOfBirth === null) out.dateOfBirth = null;
  else if (body.dateOfBirth !== undefined) {
    if (!isValidIsoDate(body.dateOfBirth)) throw new Error('Date of birth must be YYYY-MM-DD.');
    if (body.dateOfBirth > today) throw new Error('Date of birth cannot be in the future.');
    if (body.dateOfBirth < '1900-01-01') throw new Error('Date of birth is too early.');
    out.dateOfBirth = body.dateOfBirth;
  }

  if (body.gender === 'male' || body.gender === 'female') out.gender = body.gender;

  if (body.pediatric !== undefined) {
    const p = body.pediatric as Record<string, unknown>;
    if (!p || typeof p !== 'object') throw new Error('Invalid pediatric profile.');
    const rawMeasurements = Array.isArray(p.measurements) ? p.measurements : [];
    const rawMilestones = Array.isArray(p.milestones) ? p.milestones : [];
    const rawVaccinations = Array.isArray(p.vaccinations) ? p.vaccinations : [];
    if (rawMeasurements.length > 500 || rawMilestones.length > 500 || rawVaccinations.length > 300) throw new Error('Too many entries.');

    const measurements: GrowthMeasurement[] = rawMeasurements.map((m: Record<string, unknown>, i) => {
      if (!isValidIsoDate(m?.measuredOn)) throw new Error(`Measurement ${i + 1}: date must be YYYY-MM-DD.`);
      if (m.measuredOn > today) throw new Error(`Measurement ${i + 1}: date cannot be in the future.`);
      const entry: GrowthMeasurement = {
        id: cleanText(m.id, 60) || `gm-${Date.now()}-${i}`,
        measuredOn: m.measuredOn as string,
        weightKg: num(m.weightKg, 0.3, 250),
        lengthOrHeightCm: num(m.lengthOrHeightCm, 20, 230),
        headCircumferenceCm: num(m.headCircumferenceCm, 15, 70),
        note: cleanText(m.note, 300),
        recordedBy: cleanText(m.recordedBy, 80) || recordedBy,
      };
      if (m.lengthOrHeightMethod === 'length' || m.lengthOrHeightMethod === 'height') {
        entry.lengthOrHeightMethod = m.lengthOrHeightMethod;
      }
      if (entry.weightKg === undefined && entry.lengthOrHeightCm === undefined && entry.headCircumferenceCm === undefined) {
        throw new Error(`Measurement ${i + 1}: enter at least one value.`);
      }
      return entry;
    });

    const knownMilestones = new Set(MILESTONES.map((m) => m.id));
    const milestones: MilestoneObservation[] = rawMilestones.map((m: Record<string, unknown>, i) => {
      const milestoneId = typeof m?.milestoneId === 'string' ? m.milestoneId : '';
      if (!knownMilestones.has(milestoneId)) throw new Error(`Milestone ${i + 1}: unknown milestone.`);
      if (m.status !== 'achieved' && m.status !== 'not_yet') throw new Error(`Milestone ${i + 1}: invalid status.`);
      if (!isValidIsoDate(m.observedOn)) throw new Error(`Milestone ${i + 1}: date must be YYYY-MM-DD.`);
      return {
        milestoneId,
        status: m.status,
        achievedAtMonths: m.status === 'achieved' ? num(m.achievedAtMonths, 0, 72) : undefined,
        observedOn: m.observedOn as string,
      };
    });

    const vaccinations: VaccinationRecord[] = rawVaccinations.map((v: Record<string, unknown>, i) => {
      const vaccine = cleanText(v?.vaccine, 120);
      if (!vaccine) throw new Error(`Vaccination ${i + 1}: vaccine name is required.`);
      if (!isValidIsoDate(v.givenOn)) throw new Error(`Vaccination ${i + 1}: date must be YYYY-MM-DD.`);
      if (v.givenOn > today) throw new Error(`Vaccination ${i + 1}: date cannot be in the future.`);
      const rec: VaccinationRecord = {
        id: cleanText(v.id, 60) || `vx-${Date.now()}-${i}`,
        vaccine,
        givenOn: v.givenOn as string,
        recordedBy: cleanText(v.recordedBy, 80) || recordedBy,
      };
      const doseLabel = cleanText(v.doseLabel, 40);
      const scheduleDoseId = cleanText(v.scheduleDoseId, 60);
      const lot = cleanText(v.lot, 60);
      const site = cleanText(v.site, 60);
      const note = cleanText(v.note, 300);
      if (doseLabel) rec.doseLabel = doseLabel;
      if (scheduleDoseId) rec.scheduleDoseId = scheduleDoseId;
      if (lot) rec.lot = lot;
      if (site) rec.site = site;
      if (note) rec.note = note;
      return rec;
    });

    out.pediatric = {
      measurements: measurements.sort((a, b) => a.measuredOn.localeCompare(b.measuredOn)),
      milestones,
      vaccinations: vaccinations.sort((a, b) => a.givenOn.localeCompare(b.givenOn)),
      gestationalAgeWeeks: num(p.gestationalAgeWeeks, 22, 44),
      birthWeightKg: num(p.birthWeightKg, 0.3, 7),
      updatedAt: new Date().toISOString(),
    };
  }

  return out;
}
