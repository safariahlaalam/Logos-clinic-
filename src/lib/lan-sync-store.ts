import { EventEmitter } from 'events';
import { DOCUMENTS, PersistentDocument } from '@/lib/persistence/document-store';
import {
  AppointmentQueueStatus,
  UnifiedAppointment,
  UnifiedPatient,
  PediatricProfile,
} from '@/types/clinic-platform';
import { ClinicAccessPolicy, DEFAULT_ACCESS_POLICY, hasClinicPermission } from '@/lib/rbac';
import type { PlatformRole } from '@/types/clinic-platform';

export interface ClinicalEncounterDraft {
  patientId: string;
  appointmentId?: string;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  pastMedicalHistory: string;
  vitals: {
    bp: string;
    hr: string;
    temp: string;
    spo2: string;
    weightKg: string;
    rbs?: string;
  };
  examinationNotes: string;
  investigations: {
    lab: string[];
    radiology: string[];
    histopathology: string[];
    procedures: string[];
    notes: string;
    /** Names of orders flagged urgent (applies across all order categories). */
    urgent?: string[];
  };
  diagnosisPrimary: string;
  diagnosisIcd10: string;
  differentialDiagnosis: string;
  clinicalAdvice?: string;
  prescriptionItems: Array<{
    id: string;
    drugName: string;
    genericName?: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>;
  referralTo: string;
  referralUrgency: 'routine' | 'urgent' | 'emergency';
  referralReason: string;
  referralClinicalSummary?: string;
  updatedAt: string;
}

export type ExpenseCategory =
  | 'rent'
  | 'salaries'
  | 'consumables'
  | 'devices'
  | 'utilities'
  | 'other';

export interface ClinicExpenseEntry {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  notes?: string;
  createdAt?: string;
}

export type StaffPayrollRole = 'secretary' | 'nurse' | 'lab_tech' | 'support';

export interface ClinicStaffPayrollRecord {
  id: string;
  name: string;
  role: StaffPayrollRole;
  roleLabelAr: string;
  baseSalary: number;
  bonusOrDeduction: number;
  paymentStatus: 'paid' | 'pending';
  lastPaidDate?: string;
  updatedAt?: string;
}

const EXPENSE_CATEGORIES: ReadonlySet<string> = new Set([
  'rent',
  'salaries',
  'consumables',
  'devices',
  'utilities',
  'other',
]);
const STAFF_ROLES: ReadonlySet<string> = new Set(['secretary', 'nurse', 'lab_tech', 'support']);
const MAX_MONEY = 1_000_000_000_000; // sanity ceiling (1 trillion IQD)

function cleanText(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f]+/g, ' ')
    .trim()
    .slice(0, max);
}

function cleanMoney(value: unknown, allowNegative = false): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n) > MAX_MONEY) return null;
  if (!allowNegative && n < 0) return null;
  return Math.round(n);
}

/** Validates an expense coming from a client. Returns null when invalid. */
export function normalizeExpenseInput(
  raw: unknown,
  fallbackId?: string
): ClinicExpenseEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = cleanText(r.title, 160);
  const amount = cleanMoney(r.amount);
  const category = String(r.category || 'other');
  const date = String(r.date || '').slice(0, 10);
  if (!title || amount === null || !EXPENSE_CATEGORIES.has(category)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const id = cleanText(r.id, 80) || fallbackId;
  if (!id) return null;
  return {
    id,
    title,
    category: category as ExpenseCategory,
    amount,
    date,
    notes: cleanText(r.notes, 500) || undefined,
  };
}

/** Validates a staff payroll record coming from a client. Returns null when invalid. */
export function normalizeStaffInput(
  raw: unknown,
  fallbackId?: string
): ClinicStaffPayrollRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = cleanText(r.name, 120);
  const role = String(r.role || '');
  const baseSalary = cleanMoney(r.baseSalary);
  const bonus = cleanMoney(r.bonusOrDeduction ?? 0, true);
  if (!name || !STAFF_ROLES.has(role) || baseSalary === null || bonus === null) return null;
  const id = cleanText(r.id, 80) || fallbackId;
  if (!id) return null;
  const lastPaid = String(r.lastPaidDate || '').slice(0, 10);
  return {
    id,
    name,
    role: role as StaffPayrollRole,
    roleLabelAr: cleanText(r.roleLabelAr, 80),
    baseSalary,
    bonusOrDeduction: bonus,
    paymentStatus: r.paymentStatus === 'paid' ? 'paid' : 'pending',
    lastPaidDate: /^\d{4}-\d{2}-\d{2}$/.test(lastPaid) ? lastPaid : undefined,
  };
}

export interface ActivityFeedItem {
  id: string;
  type: 'queue' | 'patient' | 'whatsapp' | 'system';
  messageAr: string;
  messageEn: string;
  timestamp: string;
}

export interface ClinicSyncSnapshot {
  clinicId: string;
  clinicNameAr: string;
  clinicNameEn: string;
  specialty: string;
  version: number;
  updatedAt: string;
  accessPolicy: ClinicAccessPolicy;
  patients: UnifiedPatient[];
  appointments: UnifiedAppointment[];
  encounters: Record<string, ClinicalEncounterDraft>;
  activityFeed: ActivityFeedItem[];
  /** Clinic operating expenses (visible only to roles with view_finances). */
  expenses: ClinicExpenseEntry[];
  /** Staff payroll records (visible only to roles with view_finances). */
  staffPayroll: ClinicStaffPayrollRecord[];
}

/**
 * Strips data a role is not allowed to see. Used by every endpoint that sends
 * a snapshot (REST and the SSE stream) so the rules live in one place.
 */
export function sanitizeSnapshotForRole(
  role: PlatformRole,
  snapshot: ClinicSyncSnapshot
): ClinicSyncSnapshot {
  const canReadClinical = hasClinicPermission(role, 'read_clinical_records', snapshot.accessPolicy);
  const canViewFinances = hasClinicPermission(role, 'view_finances', snapshot.accessPolicy);
  if (canReadClinical && canViewFinances) return snapshot;
  return {
    ...snapshot,
    patients: canReadClinical
      ? snapshot.patients
      : snapshot.patients.map(({ pediatric: _clinical, ...rest }) => rest),
    encounters: canReadClinical ? snapshot.encounters : {},
    expenses: canViewFinances ? snapshot.expenses : [],
    staffPayroll: canViewFinances ? snapshot.staffPayroll : [],
  };
}

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addMinutesToTime(hhmm: string, deltaMinutes: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const total = (h * 60 + m + deltaMinutes + 1440) % 1440;
  const nextH = String(Math.floor(total / 60)).padStart(2, '0');
  const nextM = String(total % 60).padStart(2, '0');
  return `${nextH}:${nextM}`;
}

function createInitialSnapshot(clinicId = 'clinic-default'): ClinicSyncSnapshot {
  const now = new Date().toISOString();
  // A new clinic starts empty: no demo patients, appointments or encounters.
  return {
    clinicId,
    clinicNameAr: 'عيادة لوغوس التخصصية',
    clinicNameEn: 'LOGOS Specialty Clinic',
    specialty: 'internal_medicine',
    version: 1,
    updatedAt: now,
    accessPolicy: { ...DEFAULT_ACCESS_POLICY },
    patients: [],
    appointments: [],
    encounters: {},
    // Finance starts empty: only real entries made by the clinic are stored.
    expenses: [],
    staffPayroll: [],
    activityFeed: [],
  };
}

function normalizeStoredSnapshot(raw: unknown): ClinicSyncSnapshot | null {
  const parsed = raw as Partial<ClinicSyncSnapshot> | null;
  if (!parsed || !Array.isArray(parsed.patients) || !Array.isArray(parsed.appointments)) {
    return null;
  }
  return {
    ...createInitialSnapshot(parsed.clinicId),
    ...(parsed as ClinicSyncSnapshot),
    accessPolicy: {
      ...DEFAULT_ACCESS_POLICY,
      ...(parsed.accessPolicy || {}),
    },
    // Stores saved before finance moved server-side lack these lists.
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    staffPayroll: Array.isArray(parsed.staffPayroll) ? parsed.staffPayroll : [],
  };
}

class LanSyncStoreManager {
  private emitter = new EventEmitter();
  private doc = new PersistentDocument<ClinicSyncSnapshot>({
    ref: DOCUMENTS.clinicSync,
    initial: () => createInitialSnapshot(),
    normalize: normalizeStoredSnapshot,
  });
  /** The snapshot being changed inside transaction(); null outside one. */
  private working: ClinicSyncSnapshot | null = null;

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  private get snapshot(): ClinicSyncSnapshot {
    return this.working ?? this.doc.get();
  }

  /** Loads the latest saved snapshot. Call at the start of every request. */
  public async refresh(): Promise<ClinicSyncSnapshot> {
    return this.doc.refresh();
  }

  /** Latest stored version, without loading the snapshot (used by the live stream). */
  public async remoteVersion(): Promise<number | null> {
    return this.doc.remoteVersion();
  }

  public getSnapshot(): ClinicSyncSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: (snap: ClinicSyncSnapshot) => void): () => void {
    this.emitter.on('update', listener);
    return () => {
      this.emitter.off('update', listener);
    };
  }

  /**
   * Runs one or more store changes against the latest saved snapshot and saves
   * the result atomically. If another server instance saved first, the change
   * is re-applied to the newer snapshot (it must have no side effects).
   */
  public async transaction<R>(fn: () => R): Promise<R> {
    const { next, result } = await this.doc.mutate((current) => {
      this.working = current;
      try {
        const value = fn();
        return { next: this.working ?? current, result: value };
      } finally {
        this.working = null;
      }
    });
    if (next.version !== this.lastEmittedVersion) {
      this.lastEmittedVersion = next.version;
      this.emitter.emit('update', next);
    }
    return result;
  }
  private lastEmittedVersion = -1;

  private commit(next: ClinicSyncSnapshot): ClinicSyncSnapshot {
    if (!this.working) {
      throw new Error('Clinic store changes must run inside lanSyncStore.transaction().');
    }
    const finalized: ClinicSyncSnapshot = {
      ...next,
      version: this.working.version + 1,
      updatedAt: new Date().toISOString(),
    };
    this.working = finalized;
    return finalized;
  }

  public generateUniquePatientCode(): string {
    const existing = new Set(this.snapshot.patients.map((p) => p.patientCode));
    let numeric = 10455 + this.snapshot.patients.length;
    while (existing.has(`LG-${numeric}`)) {
      numeric += 1;
    }
    return `LG-${numeric}`;
  }

  private pushActivity(
    feed: ActivityFeedItem[],
    item: Omit<ActivityFeedItem, 'id' | 'timestamp'>
  ): ActivityFeedItem[] {
    const entry: ActivityFeedItem = {
      ...item,
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    return [entry, ...feed].slice(0, 40);
  }

  public registerPatientAndBook(input: {
    fullName: string;
    phone: string;
    age?: number;
    gender?: 'male' | 'female';
    allergies?: string[];
    whatsappConsent?: boolean;
    visitKind?: UnifiedAppointment['visitKind'];
    feeIqd?: number;
    scheduledTime?: string;
    appointmentDate?: string;
    notes?: string;
  }): { snapshot: ClinicSyncSnapshot; patient: UnifiedPatient; appointment: UnifiedAppointment } {
    const now = new Date().toISOString();
    const date = input.appointmentDate || todayIso();

    // Check if phone already exists to avoid duplicate patients
    let patient = this.snapshot.patients.find(
      (p) => p.phone.replace(/\s+/g, '') === input.phone.replace(/\s+/g, '')
    );

    const nextPatients = [...this.snapshot.patients];
    if (!patient) {
      patient = {
        id: `pat-${Date.now()}`,
        patientCode: this.generateUniquePatientCode(),
        clinicId: this.snapshot.clinicId,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        whatsappConsent: input.whatsappConsent ?? true,
        preferredLanguage: 'ar',
        age: input.age,
        ageUnit: 'years',
        gender: input.gender || 'male',
        allergies: (input.allergies || []).filter(Boolean),
        chronicConditions: [],
        currentMedications: [],
        createdAt: now,
        updatedAt: now,
      };
      nextPatients.unshift(patient);
    }

    const sameDayAppointments = this.snapshot.appointments.filter(
      (a) => a.appointmentDate === date
    );
    const nextQueueNum =
      sameDayAppointments.reduce((max, a) => Math.max(max, a.queueNumber), 0) + 1;

    const scheduledTime =
      input.scheduledTime ||
      new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    const appointment: UnifiedAppointment = {
      id: `apt-${Date.now()}`,
      clinicId: this.snapshot.clinicId,
      patientId: patient.id,
      patientCode: patient.patientCode,
      patientName: patient.fullName,
      patientPhone: patient.phone,
      queueNumber: nextQueueNum,
      appointmentDate: date,
      scheduledTime,
      estimatedTime: scheduledTime,
      status: 'waiting',
      delayMinutes: 0,
      visitKind: input.visitKind || 'consultation',
      feeIqd: Number.isFinite(input.feeIqd) ? Number(input.feeIqd) : 25000,
      arrivedAt: now,
      notes: input.notes,
      updatedAt: now,
    };

    const nextFeed = this.pushActivity(this.snapshot.activityFeed, {
      type: 'patient',
      messageAr: `تسجيل حجز جديد: ${patient.fullName} (${patient.patientCode}) - دور #${nextQueueNum}`,
      messageEn: `New booking: ${patient.fullName} (${patient.patientCode}) - Queue #${nextQueueNum}`,
    });

    const snapshot = this.commit({
      ...this.snapshot,
      patients: nextPatients,
      appointments: [...this.snapshot.appointments, appointment],
      activityFeed: nextFeed,
    });

    return { snapshot, patient, appointment };
  }

  public updateAppointmentStatus(input: {
    appointmentId: string;
    status: AppointmentQueueStatus;
    delayMinutes?: number;
    postponedTo?: string;
    postponeReason?: string;
    notifyDoctor?: boolean;
  }): ClinicSyncSnapshot {
    const now = new Date().toISOString();
    const target = this.snapshot.appointments.find((a) => a.id === input.appointmentId);
    if (!target) {
      throw new Error('Appointment not found');
    }

    const nextAppointments = this.snapshot.appointments.map((apt) => {
      // If moving this patient into consultation, move any prior in_consultation to completed
      if (
        input.status === 'in_consultation' &&
        apt.id !== input.appointmentId &&
        apt.status === 'in_consultation'
      ) {
        return { ...apt, status: 'completed' as AppointmentQueueStatus, updatedAt: now };
      }

      if (apt.id !== input.appointmentId) return apt;

      const addedDelay =
        typeof input.delayMinutes === 'number' ? input.delayMinutes : apt.delayMinutes;

      return {
        ...apt,
        status: input.status,
        delayMinutes: input.status === 'delayed' ? Math.max(5, addedDelay) : addedDelay,
        estimatedTime:
          input.status === 'delayed'
            ? addMinutesToTime(apt.scheduledTime, Math.max(5, addedDelay))
            : apt.estimatedTime,
        postponedTo: input.postponedTo ?? apt.postponedTo,
        postponeReason: input.postponeReason ?? apt.postponeReason,
        arrivedAt:
          input.status === 'arrived' || input.status === 'waiting'
            ? apt.arrivedAt || now
            : apt.arrivedAt,
        doctorNotifiedAt: input.notifyDoctor ? now : apt.doctorNotifiedAt,
        updatedAt: now,
      };
    });

    const statusLabelEn: Record<AppointmentQueueStatus, string> = {
      scheduled: 'Scheduled',
      arrived: 'Arrived',
      waiting: 'Waiting',
      in_consultation: 'In Consultation',
      delayed: 'Delayed',
      postponed: 'Postponed',
      completed: 'Completed',
      cancelled: 'Cancelled',
    };

    const nextFeed = this.pushActivity(this.snapshot.activityFeed, {
      type: 'queue',
      messageAr: `تحديث حالة ${target.patientName} (${target.patientCode}) إلى: ${statusLabelEn[input.status]}${
        input.notifyDoctor ? ' (تم تنبيه الطبيب)' : ''
      }`,
      messageEn: `Updated ${target.patientName} (${target.patientCode}) to ${statusLabelEn[input.status]}${
        input.notifyDoctor ? ' (Doctor Notified)' : ''
      }`,
    });

    return this.commit({
      ...this.snapshot,
      appointments: nextAppointments,
      activityFeed: nextFeed,
    });
  }

  /** Sets date of birth and/or replaces the pediatric profile. Input must be validated by the caller. */
  public updatePatientPediatrics(input: {
    patientId: string;
    dateOfBirth?: string | null;
    gender?: 'male' | 'female';
    pediatric?: PediatricProfile;
  }): ClinicSyncSnapshot {
    const now = new Date().toISOString();
    const exists = this.snapshot.patients.some((p) => p.id === input.patientId);
    if (!exists) throw new Error('Patient not found.');
    return this.commit({
      ...this.snapshot,
      patients: this.snapshot.patients.map((p) => {
        if (p.id !== input.patientId) return p;
        const next: UnifiedPatient = { ...p, updatedAt: now };
        if (input.dateOfBirth === null) delete next.dateOfBirth;
        else if (input.dateOfBirth) next.dateOfBirth = input.dateOfBirth;
        if (input.gender) next.gender = input.gender;
        if (input.pediatric) next.pediatric = { ...input.pediatric, updatedAt: now };
        return next;
      }),
    });
  }

  public saveEncounterDraft(draft: ClinicalEncounterDraft): ClinicSyncSnapshot {
    const now = new Date().toISOString();
    return this.commit({
      ...this.snapshot,
      encounters: {
        ...this.snapshot.encounters,
        [draft.patientId]: {
          ...draft,
          updatedAt: now,
        },
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Finance (expenses & staff payroll). Inputs must already be validated with
  // normalizeExpenseInput / normalizeStaffInput.
  // ---------------------------------------------------------------------------
  public addExpense(entry: ClinicExpenseEntry): ClinicSyncSnapshot {
    const now = new Date().toISOString();
    const rest = this.snapshot.expenses.filter((e) => e.id !== entry.id);
    return this.commit({
      ...this.snapshot,
      expenses: [{ ...entry, createdAt: entry.createdAt ?? now }, ...rest],
    });
  }

  public deleteExpense(expenseId: string): ClinicSyncSnapshot {
    return this.commit({
      ...this.snapshot,
      expenses: this.snapshot.expenses.filter((e) => e.id !== expenseId),
    });
  }

  public upsertStaff(record: ClinicStaffPayrollRecord): ClinicSyncSnapshot {
    const now = new Date().toISOString();
    const exists = this.snapshot.staffPayroll.some((s) => s.id === record.id);
    const next = { ...record, updatedAt: now };
    return this.commit({
      ...this.snapshot,
      staffPayroll: exists
        ? this.snapshot.staffPayroll.map((s) => (s.id === record.id ? next : s))
        : [next, ...this.snapshot.staffPayroll],
    });
  }

  public deleteStaff(staffId: string): ClinicSyncSnapshot {
    return this.commit({
      ...this.snapshot,
      staffPayroll: this.snapshot.staffPayroll.filter((s) => s.id !== staffId),
    });
  }

  /**
   * One-time import of finance records a browser kept locally before they
   * moved to the server. Records whose id already exists are left untouched,
   * so running the import twice never duplicates or overwrites anything.
   */
  public importFinanceRecords(input: {
    expenses: ClinicExpenseEntry[];
    staff: ClinicStaffPayrollRecord[];
  }): { snapshot: ClinicSyncSnapshot; importedExpenses: number; importedStaff: number } {
    const expenseIds = new Set(this.snapshot.expenses.map((e) => e.id));
    const staffIds = new Set(this.snapshot.staffPayroll.map((s) => s.id));
    const newExpenses = input.expenses.filter((e) => !expenseIds.has(e.id));
    const newStaff = input.staff.filter((s) => !staffIds.has(s.id));
    if (newExpenses.length === 0 && newStaff.length === 0) {
      return { snapshot: this.snapshot, importedExpenses: 0, importedStaff: 0 };
    }
    const snapshot = this.commit({
      ...this.snapshot,
      expenses: [...newExpenses, ...this.snapshot.expenses],
      staffPayroll: [...newStaff, ...this.snapshot.staffPayroll],
    });
    return { snapshot, importedExpenses: newExpenses.length, importedStaff: newStaff.length };
  }

  public updateClinicSettings(input: {
    clinicNameAr?: string;
    clinicNameEn?: string;
    specialty?: string;
    accessPolicy?: Partial<ClinicAccessPolicy>;
  }): ClinicSyncSnapshot {
    return this.commit({
      ...this.snapshot,
      clinicNameAr: input.clinicNameAr ?? this.snapshot.clinicNameAr,
      clinicNameEn: input.clinicNameEn ?? this.snapshot.clinicNameEn,
      specialty: input.specialty ?? this.snapshot.specialty,
      accessPolicy: {
        ...this.snapshot.accessPolicy,
        ...(input.accessPolicy || {}),
      },
    });
  }
}

const globalForStore = globalThis as unknown as {
  __logosLanSyncStore?: LanSyncStoreManager;
};

export const lanSyncStore =
  globalForStore.__logosLanSyncStore ??
  (globalForStore.__logosLanSyncStore = new LanSyncStoreManager());
