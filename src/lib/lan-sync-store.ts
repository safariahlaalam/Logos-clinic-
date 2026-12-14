import { EventEmitter } from 'events';
import { AsyncLocalStorage } from 'async_hooks';
import { DuplicateChangeError, recordChange, wasApplied, type AppliedChange } from '@/lib/sync/changes';
import { visitSaveConflict } from '@/lib/sync/visit-conflict';
import { DOCUMENTS, PersistentDocument } from '@/lib/persistence/document-store';
import {
  AppointmentQueueStatus,
  UnifiedAppointment,
  UnifiedPatient,
  PediatricProfile,
} from '@/types/clinic-platform';
import { ClinicAccessPolicy, DEFAULT_ACCESS_POLICY, hasClinicPermission } from '@/lib/rbac';
import type { PlatformRole } from '@/types/clinic-platform';
import { duplicateKeys, foldText, type ImportedPatientInput } from '@/lib/import/normalize';
import {
  BillingError,
  assertPaymentAllowed,
  formatDocNumber,
  invoiceSubtotal,
  invoiceTotals,
  type ClinicInvoice,
  type ClinicPayment,
  type InvoiceInput,
  type PaymentInput,
} from '@/lib/finance/billing';
import type { ClinicService, CommissionRule } from '@/lib/finance/price-list';
import {
  MAX_CLINIC_TEMPLATES,
  agentEnabled,
  ProfileError,
  type AiPreferences,
  type ClinicBranding,
  type ClinicNamesUpdate,
} from '@/lib/clinic-profile';
import type { SmartMedicalTemplate } from '@/lib/smart-templates';
import { DocumentParseError, type DocumentInput, type PatientDocument } from '@/lib/import/documents';
import {
  addDays,
  BookingRejectedError,
  checkBooking,
  dayNumber,
  hasSchedule,
  localNowAbs,
  occurrenceAt,
  orphanedBy,
  PAST_GRACE_MINUTES,
  toAbs,
  type ClinicSchedule,
} from '@/lib/scheduling/schedule';
import { MOVABLE, PostponeError, validateMoves, type PostponeRequest } from '@/lib/scheduling/postpone';
import {
  consumeForInvoice,
  emptyInventory,
  InventoryError,
  inventoryWithoutCosts,
  receiveStock,
  recordMovement,
  returnForInvoice,
  setServiceUse,
  type ClinicInventory,
  type InventoryItem,
  type MovementInput,
  type ReceiveInput,
  type ServiceItemUse,
} from '@/lib/inventory/inventory';
import {
  allowContactAgain,
  emptyRecall,
  RecallError,
  recordContact,
  setFollowUp as setRecallFollowUp,
  type ClinicRecall,
  type ContactInput,
  type FollowUpInput,
  type RecallRules,
} from '@/lib/retention/recall';
import { phoneKey } from '@/lib/whatsapp/outbox-rules';
import { CalendarError, findConflicts, type BusyBlock, type Conflict } from '@/lib/calendar/calendar';
import { dayQueue, repeatDates, seriesMembers, type RepeatFreq, type SeriesScope } from '@/lib/calendar/board';
import {
  addLabResult as addLabRecord,
  amendVisit as amendVisitRecord,
  signVisit as signVisitRecord,
  voidLabResult as voidLabRecord,
  VisitError,
  type LabInput,
  type LabResult,
  type SignedVisit,
  type VisitContent,
} from '@/lib/clinical/visits';
import { DOSE_TABLE, type DoseSignOff } from '@/lib/pediatrics/dosing';
import { addMemory, removeMemory, type ClinicMemoryEntry } from '@/lib/ai/clinic-memory';
import { addProposals, appendAudit, applyAction, dismissAction, markMessageSent, undoAction, type AiAction, type AiAuditEntry } from '@/lib/ai/actions';
import { mergeFindings, monitoringForRole, runChecks, type ClinicMonitoring } from '@/lib/monitoring/checks';
import type { BenchmarkResult } from '@/lib/benchmarks/benchmarks';
import type { PortalState } from '@/lib/portal/items';
import { preRxReview, reviewPatientOf, toStoredReview, unacknowledged, type StoredReview } from '@/lib/clinical/pre-rx-review';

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
    /** Breathing rate, per minute. */
    rr?: string;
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
  /** Set while the doctor is correcting a signed visit in the editor. */
  amendsVisitId?: string;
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

type AppointmentPlacement = Pick<
  UnifiedAppointment,
  'appointmentDate' | 'scheduledTime' | 'estimatedTime' | 'status' | 'queueNumber' | 'delayMinutes'
> &
  Partial<Pick<UnifiedAppointment, 'shiftId' | 'shiftDate' | 'arrivedAt' | 'postponeReason' | 'rescheduledFrom'>>;

export interface PostponeBatch {
  id: string;
  createdAt: string;
  by: string;
  reason: string;
  moves: Array<{ appointmentId: string; patientName: string; before: AppointmentPlacement; after: { date: string; time: string } }>;
  undoneAt?: string;
}

const MAX_POSTPONE_BATCHES = 20;

function placementOf(a: UnifiedAppointment): AppointmentPlacement {
  const { appointmentDate, scheduledTime, estimatedTime, status, queueNumber, delayMinutes, shiftId, shiftDate, arrivedAt, postponeReason, rescheduledFrom } = a;
  return { appointmentDate, scheduledTime, estimatedTime, status, queueNumber, delayMinutes, shiftId, shiftDate, arrivedAt, postponeReason, rescheduledFrom };
}

export interface ActivityFeedItem {
  id: string;
  type: 'queue' | 'patient' | 'whatsapp' | 'system';
  messageAr: string;
  messageEn: string;
  timestamp: string;
}

/** One legacy-import run (possibly sent in several chunks). Kept for undo; last 10 only. */
export interface PatientImportBatch {
  id: string;
  fileName: string;
  sourceFormat: string;
  startedAt: string;
  updatedAt: string;
  by: string;
  created: number;
  mergedCount: number;
  skipped: number;
  createdIds: string[];
  /** Before-images of patients that were filled in from the file (server-side only). */
  merged?: Array<{ id: string; mergedAt: string; before: UnifiedPatient }>;
  undoneAt?: string;
  undoResult?: { removed: number; kept: number; restored: number; notRestored: number };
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
  importBatches?: PatientImportBatch[];
  /** Patient invoices (optional: older stores have none). */
  invoices?: ClinicInvoice[];
  /** Payments and refunds, append-only. */
  payments?: ClinicPayment[];
  /** Last issued invoice / receipt numbers. */
  invoiceCounter?: number;
  paymentCounter?: number;
  /** Price list. Direct costs are stripped for roles without view_finances. */
  services?: ClinicService[];
  /** Doctor commission rules, versioned by effective date (view_finances only). */
  commissionRules?: CommissionRule[];
  /** Letterhead for printed documents (doctor, licence, logo, stamp, signature). */
  branding?: ClinicBranding;
  /** The clinic's own AI switches (plan and wallet rules still apply on top). */
  aiPreferences?: AiPreferences;
  /** Clinic-wide custom clinical templates (clinical data). */
  clinicalTemplates?: SmartMedicalTemplate[];
  /** Index of imported PDF/DICOM files: metadata only, never the file itself (clinical data). */
  patientDocuments?: PatientDocument[];
  /** Weekly shifts, closures and extra shifts (optional: clinics without one keep walk-in booking). */
  schedule?: ClinicSchedule;
  /** Bulk postponements, newest first, kept for undo (last 20). */
  postponeBatches?: PostponeBatch[];
  /** Stock: items, batches, movements and the items each service uses. */
  inventory?: ClinicInventory;
  /** Patient recall: rules, follow-up dates, contact attempts and opt-outs. */
  recall?: ClinicRecall;
  /** Signed visits with every version (clinical data). */
  visits?: SignedVisit[];
  /** Lab results entered as values (clinical data). */
  labResults?: LabResult[];
  /** Physician sign-offs of the paediatric dose table (not patient data). */
  doseSignOffs?: DoseSignOff[];
  /** Patients' consent to a recorded consultation for the scribe (clinical data). */
  scribeConsents?: ScribeConsent[];
  /** Clinic-level facts the AI may use; never patient data (doctor and admin only). */
  clinicMemory?: ClinicMemoryEntry[];
  /** AI proposals and what people decided about them, kept for undo. */
  aiActions?: AiAction[];
  /** Every AI model and tool call, confirmation and undo. */
  aiAudit?: AiAuditEntry[];
  /** Proactive monitoring notifications (filtered per role). */
  monitoring?: ClinicMonitoring;
  /** Ids of changes applied in the last 7 days, so a repeated change is not applied twice. Never sent to browsers. */
  appliedChanges?: AppliedChange[];
  /** Market intelligence (M1): whether this clinic shares its monthly totals, and its last benchmarks. */
  benchmarkSharing?: BenchmarkSharing;
  /** Patient portal (PP1): switch, released visit summaries, withdrawn items, publishing state. */
  portal?: PortalState;
}

/**
 * The change a request is applying (its id, action and sender), for the whole request.
 * Kept on globalThis like the store itself: each route bundle has its own copy of this
 * module, and the store instance (created by whichever copy loaded first) must read the
 * same context the route sets.
 */
type ChangeCtx = { id: string; action: string; by: string; req: string };
const globalForChange = globalThis as unknown as { __logosChangeContext?: AsyncLocalStorage<ChangeCtx> };
export const changeContext: AsyncLocalStorage<ChangeCtx> =
  globalForChange.__logosChangeContext ?? (globalForChange.__logosChangeContext = new AsyncLocalStorage<ChangeCtx>());

/** Matches a VisitConflictError from any copy of this module (see changeContext). */
export const isVisitConflictError = (e: unknown): e is VisitConflictError => (e as { code?: string } | null)?.code === 'VISIT_CONFLICT';

/** Notes were changed on another device (or the visit was signed) since the editor loaded them. */
export class VisitConflictError extends Error {
  readonly code = 'VISIT_CONFLICT';
  constructor(readonly current: ClinicalEncounterDraft | null) {
    super('These visit notes were changed on another device.');
    this.name = 'VisitConflictError';
  }
}

export interface ScribeConsent {
  id: string;
  patientId: string;
  /** Who confirmed the consent. */
  by: string;
  at: string; // ISO
}

/**
 * Strips data a role is not allowed to see. Used by every endpoint that sends
 * a snapshot (REST and the SSE stream) so the rules live in one place.
 */
/** The clinic's benchmark sharing choice and the last answer from the LOGOS server. */
export interface BenchmarkSharing {
  enabled: boolean;
  changedAt: string;
  changedBy: string;
  /** Sharing was switched off but the LOGOS server has not yet confirmed the deletion. */
  withdrawPending?: boolean;
  lastSubmittedAt?: string;
  /** Newest complete month sent. */
  lastSubmittedMonth?: string;
  result?: BenchmarkResult | null;
  /** Short code of the last failure (e.g. UNREACHABLE), cleared on success. */
  lastError?: string;
  lastErrorAt?: string;
}

/** A visit's length (5 minutes to 8 hours) and doctor, validated. */
function cleanVisitLength(duration: unknown, practitioner: unknown): { durationMinutes?: number; practitioner?: string } {
  const d = Math.round(Number(duration));
  const p = typeof practitioner === 'string' ? practitioner.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80) : '';
  return {
    ...(Number.isFinite(d) && d >= 5 && d <= 480 ? { durationMinutes: d } : {}),
    ...(p ? { practitioner: p } : {}),
  };
}

export function sanitizeSnapshotForRole(
  role: PlatformRole,
  snapshot: ClinicSyncSnapshot
): ClinicSyncSnapshot {
  // The clinic AI (memory, proposals, audit) belongs to the doctor and the clinic admin.
  if (role !== 'doctor' && role !== 'admin') snapshot = { ...snapshot, clinicMemory: [], aiActions: [], aiAudit: [] };
  // Each role sees only the notifications of the areas it may see.
  snapshot = { ...snapshot, monitoring: monitoringForRole(snapshot.monitoring, role, snapshot.accessPolicy) };
  const canReadClinical = hasClinicPermission(role, 'read_clinical_records', snapshot.accessPolicy);
  const canViewFinances = hasClinicPermission(role, 'view_finances', snapshot.accessPolicy);
  // Reception bills and collects, so it sees invoices and payments; roles that
  // can neither bill nor view finances do not.
  const canBill = canViewFinances || hasClinicPermission(role, 'manage_appointments', snapshot.accessPolicy);
  const canRecall = hasClinicPermission(role, 'manage_recall', snapshot.accessPolicy);
  // Applied change ids are bookkeeping for the station only.
  if (snapshot.appliedChanges) snapshot = { ...snapshot, appliedChanges: undefined };
  // What the portal holds is bookkeeping for the station only.
  if (snapshot.portal?.published) snapshot = { ...snapshot, portal: { ...snapshot.portal, published: undefined } };
  // Benchmarks include money averages: finance roles only.
  if (snapshot.benchmarkSharing?.result && !hasClinicPermission(role, 'view_finances', snapshot.accessPolicy)) {
    snapshot = { ...snapshot, benchmarkSharing: { ...snapshot.benchmarkSharing, result: undefined } };
  }
  // Import before-images never leave the server.
  const importBatches = snapshot.importBatches?.map(({ merged: _m, ...b }) => b);
  if (canReadClinical && canViewFinances) return { ...snapshot, importBatches };
  return {
    ...snapshot,
    importBatches: canReadClinical ? importBatches : undefined,
    clinicalTemplates: canReadClinical ? snapshot.clinicalTemplates : [],
    patientDocuments: canReadClinical ? snapshot.patientDocuments : [],
    patients: canReadClinical
      ? snapshot.patients
      : snapshot.patients.map(({ pediatric: _clinical, importedNotes: _notes, ...rest }) => rest),
    encounters: canReadClinical ? snapshot.encounters : {},
    visits: canReadClinical ? snapshot.visits : [],
    labResults: canReadClinical ? snapshot.labResults : [],
    scribeConsents: canReadClinical ? snapshot.scribeConsents : [],
    expenses: canViewFinances ? snapshot.expenses : [],
    staffPayroll: canViewFinances ? snapshot.staffPayroll : [],
    invoices: !canBill
      ? []
      : canViewFinances
        ? snapshot.invoices
        : snapshot.invoices?.map((i) => ({ ...i, lines: i.lines.map(({ directCostIqd: _c, ...l }) => l) })),
    payments: canBill ? snapshot.payments : [],
    services: canViewFinances ? snapshot.services : snapshot.services?.map(({ directCostIqd: _c, ...s }) => s),
    commissionRules: canViewFinances ? snapshot.commissionRules : [],
    // Staff who bill see stock; unit costs only with view_finances.
    inventory: !snapshot.inventory || !canBill ? undefined : canViewFinances ? snapshot.inventory : inventoryWithoutCosts(snapshot.inventory),
    // Recall is for roles that run it; follow-up notes stay clinical.
    recall: !snapshot.recall || !canRecall
      ? undefined
      : canReadClinical
        ? snapshot.recall
        : { ...snapshot.recall, followUps: snapshot.recall.followUps.map(({ note: _n, ...f }) => f) },
  };
}

function toAbsOrThrow(date: string, time: string): number {
  const abs = toAbs(date, time);
  if (abs === null) throw new PostponeError('INVALID_POSTPONE', 'Invalid date or time.');
  return abs;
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
    const at = new Date();
    const finalized: ClinicSyncSnapshot = {
      ...next,
      version: this.working.version + 1,
      updatedAt: at.toISOString(),
    };
    // Record the request's change id in the same save, refusing a repeat from another request.
    const change = changeContext.getStore();
    if (change) {
      if (wasApplied(this.working.appliedChanges, change.id, change.req)) throw new DuplicateChangeError(change.id);
      finalized.appliedChanges = recordChange(this.working.appliedChanges, { ...change, at: at.toISOString() }, at.getTime());
    }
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
    /** Book this existing patient (several patients may share a phone, e.g. siblings). */
    patientId?: string;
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
    durationMinutes?: number;
    practitioner?: string;
  }): { snapshot: ClinicSyncSnapshot; patient: UnifiedPatient; appointment: UnifiedAppointment } {
    const now = new Date().toISOString();
    const date = input.appointmentDate || todayIso();

    // Check if phone already exists to avoid duplicate patients
    let patient = input.patientId
      ? this.snapshot.patients.find((p) => p.id === input.patientId)
      : this.snapshot.patients.find((p) => p.phone.replace(/\s+/g, '') === input.phone.replace(/\s+/g, ''));

    const nextPatients = [...this.snapshot.patients];
    if (!patient) {
      patient = {
        id: `pat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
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

    const scheduledTime =
      input.scheduledTime ||
      new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    // With a schedule, a booking for a chosen time must fit it. Checked inside the
    // store transaction so two stations cannot take the same slot. Walk-ins
    // (no time given) are never refused; they are only tagged with the current shift.
    let shift: { shiftId: string; shiftDate: string } | undefined;
    let booked = false;
    const schedule = this.snapshot.schedule;
    if (hasSchedule(schedule)) {
      if (input.scheduledTime) {
        const check = checkBooking(schedule, this.snapshot.appointments, date, scheduledTime, {
          nowAbs: localNowAbs() - PAST_GRACE_MINUTES,
        });
        if (!check.ok) throw new BookingRejectedError(check.code, check.closure?.reason);
        shift = { shiftId: check.occurrence.shiftId, shiftDate: check.occurrence.date };
        booked = true;
      } else {
        const occ = occurrenceAt(schedule, localNowAbs());
        if (occ) shift = { shiftId: occ.shiftId, shiftDate: occ.date };
      }
    }

    // Without working hours, a time still ahead is a booking, not someone in the waiting room.
    if (!hasSchedule(schedule) && input.scheduledTime) {
      const at = toAbs(date, scheduledTime);
      booked = at !== null && at > localNowAbs() + PAST_GRACE_MINUTES;
    }

    // Queue numbers run per business day: the after-midnight part of a shift
    // continues the numbering of the day the shift started.
    const businessDay = shift?.shiftDate ?? date;
    const nextQueueNum =
      this.snapshot.appointments
        .filter((a) => (a.shiftDate ?? a.appointmentDate) === businessDay)
        .reduce((max, a) => Math.max(max, a.queueNumber), 0) + 1;

    const appointment: UnifiedAppointment = {
      id: `apt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      clinicId: this.snapshot.clinicId,
      patientId: patient.id,
      patientCode: patient.patientCode,
      patientName: patient.fullName,
      patientPhone: patient.phone,
      queueNumber: nextQueueNum,
      appointmentDate: date,
      scheduledTime,
      estimatedTime: scheduledTime,
      // A booked slot has not arrived yet (reception checks it in); a walk-in has.
      status: booked ? 'scheduled' : 'waiting',
      delayMinutes: 0,
      visitKind: input.visitKind || 'consultation',
      feeIqd: Number.isFinite(input.feeIqd) ? Number(input.feeIqd) : 25000,
      ...(booked ? { bookedAt: now } : { arrivedAt: now }),
      ...(shift ?? {}),
      ...cleanVisitLength(input.durationMinutes, input.practitioner),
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

  /**
   * Moves or edits one appointment (date, time, length, doctor, kind, notes).
   * Clashes with other visits or with a doctor's personal time are refused
   * unless the caller accepts them; the schedule's hard limits (closed days,
   * outside shifts, the past) are always enforced.
   */
  public editAppointment(
    input: {
      appointmentId: string;
      date?: string;
      time?: string;
      durationMinutes?: number;
      practitioner?: string;
      visitKind?: UnifiedAppointment['visitKind'];
      notes?: string;
      confirmed?: boolean;
      /** "See first": set with its reason, or null to take it off. */
      priority?: { channel: 'whatsapp' | 'phone' | 'desk'; note?: string } | null;
      acceptConflicts?: boolean;
    },
    busy: BusyBlock[]
  ): { snapshot: ClinicSyncSnapshot; appointment: UnifiedAppointment; conflicts: Conflict[] } {
    const target = this.snapshot.appointments.find((a) => a.id === input.appointmentId);
    if (!target) throw new CalendarError('NOT_FOUND', 'Appointment not found.');
    const date = input.date ?? target.appointmentDate;
    const time = input.time ?? target.scheduledTime;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new CalendarError('INVALID', 'A valid date and time are required.');
    }
    const moved = date !== target.appointmentDate || time !== target.scheduledTime;
    if (moved && ['completed', 'cancelled', 'no_show', 'in_consultation'].includes(target.status)) {
      throw new CalendarError('INVALID', 'This visit can no longer be moved.');
    }
    if (moved) {
      const at = toAbs(date, time);
      if (at === null) throw new BookingRejectedError('INVALID_TIME');
      if (at < localNowAbs() - PAST_GRACE_MINUTES) throw new BookingRejectedError('IN_PAST');
    }
    const length = cleanVisitLength(input.durationMinutes ?? target.durationMinutes, input.practitioner ?? target.practitioner);
    let shift: { shiftId?: string; shiftDate?: string } = { shiftId: target.shiftId, shiftDate: target.shiftDate };
    const schedule = this.snapshot.schedule;
    if (moved && hasSchedule(schedule)) {
      const check = checkBooking(schedule, this.snapshot.appointments, date, time, {
        excludeId: target.id,
        nowAbs: localNowAbs() - PAST_GRACE_MINUTES,
        allowOffGrid: true,
      });
      // Taken slots and full shifts are clashes the user may accept; the rest are hard limits.
      if (!check.ok && !['SLOT_TAKEN', 'SHIFT_FULL'].includes(check.code)) throw new BookingRejectedError(check.code, check.closure?.reason);
      shift = check.occurrence ? { shiftId: check.occurrence.shiftId, shiftDate: check.occurrence.date } : {};
    } else if (moved) {
      shift = {};
    }
    const conflicts = findConflicts({
      appointments: this.snapshot.appointments,
      busy,
      date,
      time,
      durationMinutes: length.durationMinutes ?? 15,
      practitioner: length.practitioner,
      excludeId: target.id,
      schedule: hasSchedule(schedule) ? schedule : undefined,
    });
    if (conflicts.length && !input.acceptConflicts) {
      const err = new CalendarError('CONFLICT', 'This time clashes with another visit or the doctor’s time.');
      (err as CalendarError & { conflicts?: Conflict[] }).conflicts = conflicts;
      throw err;
    }
    const now = new Date().toISOString();
    const businessDay = shift.shiftDate ?? date;
    const oldDay = target.shiftDate ?? target.appointmentDate;
    const queueNumber =
      businessDay === oldDay
        ? target.queueNumber
        : target.heldNumber?.day === businessDay && !this.snapshot.appointments.some((a) => (a.shiftDate ?? a.appointmentDate) === businessDay && a.queueNumber === target.heldNumber!.number)
          ? target.heldNumber.number
          : this.snapshot.appointments.filter((a) => (a.shiftDate ?? a.appointmentDate) === businessDay).reduce((m, a) => Math.max(m, a.queueNumber), 0) + 1;
    const changesDay = businessDay !== oldDay;
    // "See first" puts the patient at the head of their day; taking it off, or another day, returns them to their number.
    const priority =
      input.priority === undefined
        ? target.priority
        : input.priority === null
          ? undefined
          : { channel: input.priority.channel, note: input.priority.note?.trim().slice(0, 200) || undefined, at: target.priority?.at ?? now };
    const headOfDay = () =>
      Math.min(1, ...this.snapshot.appointments.filter((a) => (a.shiftDate ?? a.appointmentDate) === businessDay && a.id !== target.id).map((a) => a.seeOrder ?? a.queueNumber)) - 1;
    const seeOrder = priority && (!target.priority || changesDay) ? headOfDay() : (!priority && target.priority) || changesDay ? undefined : target.seeOrder;
    const updated: UnifiedAppointment = {
      ...target,
      priority,
      seeOrder,
      heldNumber: changesDay ? { day: oldDay, number: target.queueNumber } : target.heldNumber,
      appointmentDate: date,
      scheduledTime: time,
      estimatedTime: moved ? time : target.estimatedTime,
      delayMinutes: moved ? 0 : target.delayMinutes,
      // A moved visit is booked again; one moved to another day also leaves today's queue.
      status:
        moved && (target.status === 'postponed' || target.status === 'delayed' || (businessDay !== oldDay && (target.status === 'arrived' || target.status === 'waiting')))
          ? 'scheduled'
          : target.status,
      queueNumber,
      shiftId: shift.shiftId,
      shiftDate: shift.shiftDate,
      durationMinutes: length.durationMinutes,
      practitioner: length.practitioner,
      visitKind: input.visitKind ?? target.visitKind,
      notes: input.notes !== undefined ? input.notes.slice(0, 1000) : target.notes,
      confirmedAt: moved ? undefined : input.confirmed === true ? target.confirmedAt ?? now : input.confirmed === false ? undefined : target.confirmedAt,
      ...(moved ? { rescheduledFrom: undefined, postponedTo: undefined } : {}),
      updatedAt: now,
    };
    const nextFeed = this.pushActivity(this.snapshot.activityFeed, {
      type: 'queue',
      messageAr: moved
        ? `نقل موعد ${target.patientName} (${target.patientCode}) إلى ${date} ${time}`
        : `تعديل موعد ${target.patientName} (${target.patientCode})`,
      messageEn: moved
        ? `Moved ${target.patientName} (${target.patientCode}) to ${date} ${time}`
        : `Edited the appointment of ${target.patientName} (${target.patientCode})`,
    });
    const snapshot = this.commit({
      ...this.snapshot,
      appointments: this.snapshot.appointments.map((a) => (a.id === target.id ? updated : a)),
      activityFeed: nextFeed,
    });
    return { snapshot, appointment: updated, conflicts };
  }

  /**
   * Moves a repeating visit together with the rest of its series (or those after
   * it): the same shift in days and the same new time. All move, or none does.
   */
  public editSeries(
    input: Parameters<LanSyncStoreManager['editAppointment']>[0],
    scope: SeriesScope,
    busy: BusyBlock[]
  ): { snapshot: ClinicSyncSnapshot; appointment: UnifiedAppointment; conflicts: Conflict[]; changed: number } {
    const target = this.snapshot.appointments.find((a) => a.id === input.appointmentId);
    if (!target) throw new CalendarError('NOT_FOUND', 'Appointment not found.');
    const shift = input.date ? (dayNumber(input.date) ?? 0) - dayNumber(target.appointmentDate)! : 0;
    const members = seriesMembers(this.snapshot.appointments, target, scope);
    // Moving forward starts from the last visit, so the series does not clash with itself.
    if (shift > 0) members.reverse();
    const clashes: Conflict[] = [];
    for (const m of members) {
      const { conflicts } = this.editAppointment(
        { ...input, appointmentId: m.id, date: input.date ? addDays(m.appointmentDate, shift) : undefined, acceptConflicts: true },
        busy
      );
      clashes.push(...conflicts);
    }
    if (clashes.length && !input.acceptConflicts) {
      const err = new CalendarError('CONFLICT', 'The series clashes with other visits or the doctor’s time.');
      (err as CalendarError & { conflicts?: Conflict[] }).conflicts = clashes;
      throw err;
    }
    return { snapshot: this.snapshot, appointment: this.snapshot.appointments.find((a) => a.id === target.id)!, conflicts: clashes, changed: members.length };
  }

  /** Books the same visit again on later dates. Dates that are closed, full or taken are left out and returned. */
  public repeatAppointment(
    input: { appointmentId: string; freq: RepeatFreq; interval: number; count: number },
    busy: BusyBlock[]
  ): { snapshot: ClinicSyncSnapshot; booked: string[]; skipped: Array<{ date: string; code: string }> } {
    const target = this.snapshot.appointments.find((a) => a.id === input.appointmentId);
    if (!target) throw new CalendarError('NOT_FOUND', 'Appointment not found.');
    const now = new Date().toISOString();
    const seriesId = target.seriesId ?? `ser-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const schedule = this.snapshot.schedule;
    const booked: string[] = [];
    const skipped: Array<{ date: string; code: string }> = [];
    let appointments = this.snapshot.appointments.map((a) => (a.id === target.id ? { ...a, seriesId, updatedAt: now } : a));
    for (const date of repeatDates(target.appointmentDate, input.freq, input.interval, input.count)) {
      const at = toAbs(date, target.scheduledTime);
      let shift: { shiftId?: string; shiftDate?: string } = {};
      let code: string | null = at === null || at < localNowAbs() ? 'IN_PAST' : null;
      if (!code && hasSchedule(schedule)) {
        const check = checkBooking(schedule, appointments, date, target.scheduledTime, { nowAbs: localNowAbs(), allowOffGrid: true });
        if (!check.ok) code = check.code;
        else shift = { shiftId: check.occurrence.shiftId, shiftDate: check.occurrence.date };
      }
      if (
        !code &&
        findConflicts({
          appointments,
          busy,
          date,
          time: target.scheduledTime,
          durationMinutes: target.durationMinutes ?? 15,
          practitioner: target.practitioner,
          schedule: hasSchedule(schedule) ? schedule : undefined,
        }).length
      ) {
        code = 'SLOT_TAKEN';
      }
      if (code) {
        skipped.push({ date, code });
        continue;
      }
      const day = shift.shiftDate ?? date;
      const { priority: _p, seeOrder: _s, heldNumber: _h, arrivedAt: _a, confirmedAt: _c, consultStartedAt: _cs, consultEndedAt: _ce, doctorNotifiedAt: _d, rescheduledFrom: _r, postponedTo: _pt, postponeReason: _pr, ...base } = target;
      appointments = [
        ...appointments,
        {
          ...base,
          ...shift,
          id: `apt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          shiftId: shift.shiftId,
          shiftDate: shift.shiftDate,
          appointmentDate: date,
          estimatedTime: target.scheduledTime,
          delayMinutes: 0,
          status: 'scheduled',
          // The visits after the first are returns of the same patient.
          visitKind: target.visitKind === 'consultation' ? 'follow_up' : target.visitKind,
          queueNumber: appointments.filter((a) => (a.shiftDate ?? a.appointmentDate) === day).reduce((m, a) => Math.max(m, a.queueNumber), 0) + 1,
          seriesId,
          bookedAt: now,
          updatedAt: now,
        },
      ];
      booked.push(date);
    }
    if (!booked.length) return { snapshot: this.snapshot, booked, skipped };
    const activityFeed = this.pushActivity(this.snapshot.activityFeed, {
      type: 'queue',
      messageAr: `حجز ${booked.length} مواعيد متكررة: ${target.patientName} (${target.patientCode})`,
      messageEn: `Booked ${booked.length} repeat visits: ${target.patientName} (${target.patientCode})`,
    });
    return { snapshot: this.commit({ ...this.snapshot, appointments, activityFeed }), booked, skipped };
  }

  /** Sets the order a day's patients are seen in. Numbers already given to patients do not change. */
  public reorderQueue(day: string, orderedIds: string[]): ClinicSyncSnapshot {
    const queue = dayQueue(this.snapshot.appointments, day);
    const known = new Set(queue.map((a) => a.id));
    const wanted = [...new Set(orderedIds)].filter((id) => known.has(id));
    if (!wanted.length) throw new CalendarError('INVALID', 'No patients of that day to reorder.');
    // Someone booked meanwhile keeps their place at the end.
    const order = [...wanted, ...queue.map((a) => a.id).filter((id) => !wanted.includes(id))];
    const place = new Map(order.map((id, i) => [id, i + 1]));
    const now = new Date().toISOString();
    const first = queue.find((a) => a.id === order[0])!;
    return this.commit({
      ...this.snapshot,
      appointments: this.snapshot.appointments.map((a) => (place.has(a.id) ? { ...a, seeOrder: place.get(a.id), updatedAt: now } : a)),
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'queue',
        messageAr: `تغيير ترتيب المرضى ليوم ${day}؛ الأول: ${first.patientName}`,
        messageEn: `Changed the patient order for ${day}; first: ${first.patientName}`,
      }),
    });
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
        return { ...apt, status: 'completed' as AppointmentQueueStatus, consultEndedAt: now, updatedAt: now };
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
        // Consultation start and end feed the typical-duration statistics.
        consultStartedAt:
          input.status === 'in_consultation' && apt.status !== 'in_consultation' ? now : apt.consultStartedAt,
        consultEndedAt:
          input.status === 'completed' && apt.status === 'in_consultation'
            ? now
            : input.status === 'in_consultation' && apt.status !== 'in_consultation'
              ? undefined
              : apt.consultEndedAt,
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
      no_show: 'No-show',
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

  /**
   * Adds patients from a legacy file. Duplicates (same name + phone, same name + birth date,
   * or same old file number) are skipped or used to fill empty fields; existing values are
   * never overwritten. Several calls with the same batchId build one undoable batch.
   */
  public importPatients(input: {
    batchId: string;
    fileName: string;
    sourceFormat: string;
    by: string;
    patients: ImportedPatientInput[];
    duplicateMode: 'skip' | 'merge';
    codeMode: 'new' | 'legacy';
    whatsappConsent: boolean;
  }): { snapshot: ClinicSyncSnapshot; created: number; merged: number; skipped: number } {
    const now = new Date().toISOString();
    const patients = [...this.snapshot.patients];
    const byKey = new Map<string, number>();
    patients.forEach((p, i) => duplicateKeys(p).forEach((k) => byKey.set(k, i)));
    const codes = new Set(patients.map((p) => p.patientCode));
    let nextNum = 10455 + patients.length;
    for (const c of codes) {
      const m = c.match(/^LG-(\d+)$/);
      if (m) nextNum = Math.max(nextNum, Number(m[1]) + 1);
    }
    const newCode = () => {
      while (codes.has(`LG-${nextNum}`)) nextNum++;
      const c = `LG-${nextNum++}`;
      codes.add(c);
      return c;
    };
    const batches = [...(this.snapshot.importBatches ?? [])];
    let batch = batches.find((b) => b.id === input.batchId);
    if (batch?.undoneAt) throw new Error('This import was already undone.');
    if (!batch) {
      batch = { id: input.batchId, fileName: input.fileName.slice(0, 200), sourceFormat: input.sourceFormat.slice(0, 60), startedAt: now, updatedAt: now, by: input.by, created: 0, mergedCount: 0, skipped: 0, createdIds: [], merged: [] };
      batches.unshift(batch);
    } else {
      batch = { ...batch, createdIds: [...batch.createdIds], merged: [...(batch.merged ?? [])] };
      batches[batches.findIndex((b) => b.id === input.batchId)] = batch;
    }
    const mergeList = (a: string[], b: string[]) => {
      const seen = new Set(a.map(foldText));
      return [...a, ...b.filter((x) => !seen.has(foldText(x)) && seen.add(foldText(x)))];
    };
    let created = 0, merged = 0, skipped = 0;
    input.patients.forEach((p, idx) => {
      const keys = duplicateKeys(p);
      const hit = keys.map((k) => byKey.get(k)).find((i) => i !== undefined);
      if (hit !== undefined) {
        if (input.duplicateMode === 'skip') {
          skipped++;
          return;
        }
        const before = patients[hit];
        const after: UnifiedPatient = { ...before, updatedAt: now };
        if (!after.phone && p.phone) after.phone = p.phone;
        if (!after.dateOfBirth && p.dateOfBirth) after.dateOfBirth = p.dateOfBirth;
        if (after.age === undefined && !after.dateOfBirth && p.age !== undefined) { after.age = p.age; after.ageUnit = p.ageUnit ?? 'years'; }
        if (!after.gender && p.gender) after.gender = p.gender;
        if (!after.bloodGroup && p.bloodGroup) after.bloodGroup = p.bloodGroup;
        if (after.weightKg === undefined && p.weightKg !== undefined) after.weightKg = p.weightKg;
        if (!after.address && p.address) after.address = p.address;
        if (!after.legacyId && p.legacyId) after.legacyId = p.legacyId;
        if (!after.lastVisitDate && p.lastVisitDate) after.lastVisitDate = p.lastVisitDate;
        if (!after.originalCreatedAt && p.originalCreatedAt) after.originalCreatedAt = p.originalCreatedAt;
        after.allergies = mergeList(after.allergies, p.allergies);
        after.chronicConditions = mergeList(after.chronicConditions, p.chronicConditions);
        after.currentMedications = mergeList(after.currentMedications, p.currentMedications);
        if (p.notes && !(after.importedNotes ?? '').includes(p.notes)) after.importedNotes = [after.importedNotes, p.notes].filter(Boolean).join('\n---\n').slice(0, 8000);
        if (JSON.stringify({ ...after, updatedAt: before.updatedAt }) === JSON.stringify(before)) {
          skipped++;
          return;
        }
        patients[hit] = after;
        if (!batch!.createdIds.includes(before.id) && !batch!.merged!.some((m) => m.id === before.id)) batch!.merged!.push({ id: before.id, mergedAt: now, before });
        else batch!.merged = batch!.merged!.map((m) => (m.id === before.id ? { ...m, mergedAt: now } : m));
        merged++;
        return;
      }
      const legacyCode = input.codeMode === 'legacy' && p.legacyId && /^[\w-]{1,20}$/.test(p.legacyId) && !codes.has(p.legacyId) ? p.legacyId : null;
      if (legacyCode) codes.add(legacyCode);
      const patient: UnifiedPatient = {
        id: `pat-imp-${input.batchId.slice(-8)}-${batch!.created + created + 1}-${idx}`,
        patientCode: legacyCode ?? newCode(),
        clinicId: this.snapshot.clinicId,
        fullName: p.fullName,
        phone: p.phone ?? '',
        whatsappConsent: input.whatsappConsent && Boolean(p.phone),
        preferredLanguage: 'ar',
        age: p.dateOfBirth ? undefined : p.age,
        ageUnit: p.dateOfBirth ? undefined : p.ageUnit,
        gender: p.gender,
        weightKg: p.weightKg,
        bloodGroup: p.bloodGroup,
        allergies: p.allergies,
        chronicConditions: p.chronicConditions,
        currentMedications: p.currentMedications,
        dateOfBirth: p.dateOfBirth,
        address: p.address,
        legacyId: p.legacyId,
        lastVisitDate: p.lastVisitDate,
        originalCreatedAt: p.originalCreatedAt,
        importedNotes: p.notes,
        importBatchId: input.batchId,
        createdAt: now,
        updatedAt: now,
      };
      for (const k of Object.keys(patient) as Array<keyof UnifiedPatient>) if (patient[k] === undefined) delete patient[k];
      patients.push(patient);
      keys.forEach((k) => byKey.set(k, patients.length - 1));
      batch!.createdIds.push(patient.id);
      created++;
    });
    batch.created += created;
    batch.mergedCount += merged;
    batch.skipped += skipped;
    batch.updatedAt = now;
    const snapshot = this.commit({
      ...this.snapshot,
      patients,
      importBatches: batches.slice(0, 10),
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'patient',
        messageAr: `استيراد من ${batch.fileName}: ${created} جديد، ${merged} دُمج، ${skipped} تُخطي`,
        messageEn: `Import from ${batch.fileName}: ${created} new, ${merged} merged, ${skipped} skipped`,
      }),
    });
    return { snapshot, created, merged, skipped };
  }

  /**
   * Undoes an import batch: removes the patients it created unless they have been used since
   * (appointments or encounters), and restores filled-in patients not edited since.
   */
  public undoPatientImport(batchId: string): { snapshot: ClinicSyncSnapshot; result: NonNullable<PatientImportBatch['undoResult']> } {
    const batches = [...(this.snapshot.importBatches ?? [])];
    const i = batches.findIndex((b) => b.id === batchId);
    if (i < 0) throw new Error('Import batch not found.');
    const batch = batches[i];
    if (batch.undoneAt) throw new Error('This import was already undone.');
    const used = new Set<string>([
      ...this.snapshot.appointments.map((a) => a.patientId),
      ...Object.values(this.snapshot.encounters).map((e) => e.patientId),
    ]);
    const createdSet = new Set(batch.createdIds);
    const restoreMap = new Map((batch.merged ?? []).map((m) => [m.id, m]));
    let removed = 0, kept = 0, restored = 0, notRestored = 0;
    const patients = this.snapshot.patients.flatMap((p) => {
      if (createdSet.has(p.id)) {
        if (used.has(p.id)) { kept++; return [p]; }
        removed++;
        return [];
      }
      const m = restoreMap.get(p.id);
      if (m) {
        if (p.updatedAt === m.mergedAt) { restored++; return [m.before]; }
        notRestored++;
      }
      return [p];
    });
    const result = { removed, kept, restored, notRestored };
    batches[i] = { ...batch, merged: [], undoneAt: new Date().toISOString(), undoResult: result };
    const snapshot = this.commit({
      ...this.snapshot,
      patients,
      importBatches: batches,
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'patient',
        messageAr: `تراجع عن استيراد ${batch.fileName}: حُذف ${removed}، أُعيد ${restored}`,
        messageEn: `Undid import ${batch.fileName}: removed ${removed}, restored ${restored}`,
      }),
    });
    return { snapshot, result };
  }

  /**
   * base: the version of the notes the editor started from (see lib/sync/visit-conflict).
   * A save that would overwrite notes changed elsewhere is refused unless force is set.
   */
  public saveEncounterDraft(draft: ClinicalEncounterDraft, base?: string | null, force = false): ClinicSyncSnapshot {
    const current = this.snapshot.encounters[draft.patientId];
    if (visitSaveConflict(current, base, force)) throw new VisitConflictError(current ?? null);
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

  /**
   * Signs the visit: the content becomes a permanent record, the working draft
   * for the patient is cleared, and an optional follow-up date is set for recall.
   */
  public signVisit(
    input: {
      patientId: string;
      appointmentId?: string;
      content: VisitContent;
      followUp?: FollowUpInput;
      acks?: Record<string, string>;
      noKnownAllergiesConfirmed?: boolean;
    },
    by: string
  ): { snapshot: ClinicSyncSnapshot; visitId: string } {
    const patient = this.snapshot.patients.find((p) => p.id === input.patientId);
    if (!patient) throw new VisitError('NOT_FOUND', 'Patient not found.');
    const review = this.reviewOrThrow(patient, input.content, input.followUp?.dueDate ?? undefined, input.acks, input.noKnownAllergiesConfirmed);
    const apt = input.appointmentId ? this.snapshot.appointments.find((a) => a.id === input.appointmentId) : undefined;
    if (input.appointmentId && (!apt || apt.patientId !== input.patientId)) {
      throw new VisitError('NOT_FOUND', 'Appointment not found for this patient.');
    }
    const today = todayIso();
    const now = new Date().toISOString();
    const visitId = `visit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const visits = signVisitRecord(
      this.snapshot.visits ?? [],
      {
        id: visitId,
        patientId: patient.id,
        appointmentId: apt?.id,
        content: input.content,
        patient: { allergies: patient.allergies ?? [], chronicConditions: patient.chronicConditions ?? [] },
        // An appointment finished late keeps its own day; never a future date.
        date: apt && apt.appointmentDate <= today ? apt.appointmentDate : today,
        review,
      },
      by,
      now
    );
    const { [patient.id]: _signed, ...encounters } = this.snapshot.encounters;
    let recall = this.snapshot.recall;
    if (input.followUp) {
      const fuId = `fu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      recall = setRecallFollowUp(this.rec, input.followUp, by, today, fuId);
    }
    const snapshot = this.commit({
      ...this.snapshot,
      visits,
      encounters,
      recall,
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'patient',
        messageAr: `وُقّعت زيارة ${patient.fullName}`,
        messageEn: `Visit signed for ${patient.fullName}`,
      }),
    });
    return { snapshot, visitId };
  }

  /**
   * Runs the 11-point review on the server. Critical findings without a written
   * reason stop the signature, whatever the browser showed.
   */
  private reviewOrThrow(
    patient: UnifiedPatient,
    content: VisitContent,
    followUpDate: string | undefined,
    acks: Record<string, string> = {},
    noKnownAllergiesConfirmed?: boolean
  ): StoredReview {
    const review = preRxReview({ content, patient: reviewPatientOf(patient), today: todayIso(), followUpDate, noKnownAllergiesConfirmed });
    const open = unacknowledged(review, acks);
    if (open.length) {
      throw new VisitError(
        'REVIEW_REQUIRED',
        `Write a reason for each critical finding before signing: ${open.map((f) => f.titleEn).join('; ')}.`
      );
    }
    return toStoredReview(review, acks, noKnownAllergiesConfirmed);
  }

  /** Adds a corrected version of a signed visit; earlier versions are kept. */
  public amendSignedVisit(
    input: { visitId: string; content: VisitContent; reason: string; acks?: Record<string, string>; noKnownAllergiesConfirmed?: boolean },
    by: string
  ): ClinicSyncSnapshot {
    const visit = (this.snapshot.visits ?? []).find((v) => v.id === input.visitId);
    if (!visit) throw new VisitError('NOT_FOUND', 'Visit not found.');
    const patient = this.snapshot.patients.find((p) => p.id === visit.patientId);
    if (!patient) throw new VisitError('NOT_FOUND', 'Patient not found.');
    const review = this.reviewOrThrow(patient, input.content, undefined, input.acks, input.noKnownAllergiesConfirmed);
    const visits = amendVisitRecord(
      this.snapshot.visits ?? [],
      {
        visitId: visit.id,
        content: input.content,
        reason: input.reason,
        patient: { allergies: patient.allergies ?? [], chronicConditions: patient.chronicConditions ?? [] },
        review,
      },
      by,
      new Date().toISOString()
    );
    const draft = this.snapshot.encounters[patient.id];
    let encounters = this.snapshot.encounters;
    if (draft?.amendsVisitId === visit.id) {
      const { [patient.id]: _done, ...rest } = this.snapshot.encounters;
      encounters = rest;
    }
    return this.commit({
      ...this.snapshot,
      visits,
      encounters,
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'patient',
        messageAr: `صُحّحت زيارة ${patient.fullName} بتاريخ ${visit.date}`,
        messageEn: `Visit of ${visit.date} corrected for ${patient.fullName}`,
      }),
    });
  }

  /** Stores a lab result (validated with normalizeLabInput). */
  public addLabResult(input: LabInput, by: string): ClinicSyncSnapshot {
    if (!this.snapshot.patients.some((p) => p.id === input.patientId)) throw new VisitError('NOT_FOUND', 'Patient not found.');
    return this.commit({
      ...this.snapshot,
      labResults: addLabRecord(this.snapshot.labResults ?? [], input, by, new Date().toISOString()),
    });
  }

  /** Marks a lab result as entered in error. It stays in the record with the reason. */
  /** Records that the patient agreed to the consultation being recorded for the scribe. */
  public recordScribeConsent(patientId: string, by: string): ClinicSyncSnapshot {
    if (!this.snapshot.patients.some((p) => p.id === patientId)) throw new VisitError('NOT_FOUND', 'Patient not found.');
    const entry: ScribeConsent = { id: `consent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, patientId, by: by.slice(0, 80), at: new Date().toISOString() };
    return this.commit({ ...this.snapshot, scribeConsents: [...(this.snapshot.scribeConsents ?? []), entry].slice(-5000) });
  }

  // ---- Clinic AI: memory, proposals, decisions and the audit log.

  public addClinicMemory(input: Pick<ClinicMemoryEntry, 'id' | 'kind' | 'text'>, by: string, audit: AiAuditEntry): ClinicSyncSnapshot {
    return this.commit({
      ...this.snapshot,
      clinicMemory: addMemory(this.snapshot.clinicMemory ?? [], input, by, new Date().toISOString(), 'staff'),
      aiAudit: appendAudit(this.snapshot.aiAudit ?? [], [audit]),
    });
  }

  public removeClinicMemory(id: string, audit: AiAuditEntry): ClinicSyncSnapshot {
    return this.commit({
      ...this.snapshot,
      clinicMemory: removeMemory(this.snapshot.clinicMemory ?? [], id),
      aiAudit: appendAudit(this.snapshot.aiAudit ?? [], [audit]),
    });
  }

  /** Records one agent run: its audit entries and any proposals it made. */
  /** Runs the monitoring rules and folds the result into the notifications; saves nothing when nothing changed. */
  public runMonitoring(today: string, now: string): ClinicSyncSnapshot {
    const prev = this.snapshot.monitoring;
    const prefs = this.snapshot.aiPreferences;
    const safety = agentEnabled(prefs, 'safety_checks');
    const monitoring = agentEnabled(prefs, 'proactive_monitoring');
    // Switched-off agents raise nothing; their open notifications resolve.
    const findings = runChecks(this.snapshot, today).filter((f) => (f.area === 'quality' ? safety : monitoring));
    const next = mergeFindings(prev, findings, now);
    // A quiet run saves nothing, including the first run of a clinic with no alerts.
    if (next === prev || (!prev && next.notifications.length === 0)) return this.snapshot;
    return this.commit({ ...this.snapshot, monitoring: next });
  }

  /** Applies a change to the notifications (read, dismiss, explanation). */
  public updateMonitoring(fn: (m: ClinicMonitoring) => ClinicMonitoring): ClinicSyncSnapshot {
    return this.commit({ ...this.snapshot, monitoring: fn(this.snapshot.monitoring ?? { notifications: [] }) });
  }

  public recordAiRun(audit: AiAuditEntry[], proposals: AiAction[]): ClinicSyncSnapshot {
    return this.commit({
      ...this.snapshot,
      aiActions: addProposals(this.snapshot.aiActions ?? [], proposals),
      aiAudit: appendAudit(this.snapshot.aiAudit ?? [], audit),
    });
  }

  /** Confirms, undoes or dismisses a proposal. Permission is checked by the caller. */
  /** Staff sent a drafted message through the WhatsApp centre. */
  public recordMessageSent(id: string, by: string, text: string, result: string, audit: AiAuditEntry): ClinicSyncSnapshot {
    const now = new Date().toISOString();
    return this.commit({
      ...this.snapshot,
      aiActions: markMessageSent(this.snapshot.aiActions ?? [], id, by, now, text, result),
      aiAudit: appendAudit(this.snapshot.aiAudit ?? [], [audit]),
    });
  }

  public decideAiAction(id: string, decision: 'confirm' | 'undo' | 'dismiss', by: string, audit: AiAuditEntry): ClinicSyncSnapshot {
    const now = new Date().toISOString();
    const target = { services: this.snapshot.services ?? [], clinicMemory: this.snapshot.clinicMemory ?? [], aiActions: this.snapshot.aiActions ?? [], encounters: this.snapshot.encounters };
    const next =
      decision === 'dismiss'
        ? { ...target, aiActions: dismissAction(target.aiActions, id) }
        : decision === 'confirm'
          ? applyAction(target, id, by, now)
          : undoAction(target, id, by, now);
    return this.commit({ ...this.snapshot, ...next, aiAudit: appendAudit(this.snapshot.aiAudit ?? [], [audit]) });
  }

  /** A physician signs off the current version of a dose table entry. Input from normalizeSignOff. */
  public signOffDoseEntry(input: { entryId: string; checkedAgainst: string }, by: string): ClinicSyncSnapshot {
    const entry = DOSE_TABLE.find((e) => e.id === input.entryId);
    if (!entry) throw new VisitError('NOT_FOUND', 'Unknown dose table entry.');
    const list = this.snapshot.doseSignOffs ?? [];
    if (list.some((s) => s.entryId === entry.id && s.entryVersion === entry.version && !s.withdrawn)) {
      throw new VisitError('ALREADY_SIGNED', 'This entry version is already signed off.');
    }
    const record: DoseSignOff = { entryId: entry.id, entryVersion: entry.version, by, on: new Date().toISOString(), checkedAgainst: input.checkedAgainst };
    return this.commit({ ...this.snapshot, doseSignOffs: [...list, record] });
  }

  /** Withdraws the active sign-off of an entry; the record stays with who withdrew it and why. */
  public withdrawDoseSignOff(entryId: string, reason: string, by: string): ClinicSyncSnapshot {
    const why = reason.trim().slice(0, 300);
    if (why.length < 3) throw new VisitError('REASON_REQUIRED', 'Write why the sign-off is withdrawn.');
    const list = this.snapshot.doseSignOffs ?? [];
    if (!list.some((s) => s.entryId === entryId && !s.withdrawn)) throw new VisitError('NOT_FOUND', 'No active sign-off for this entry.');
    const on = new Date().toISOString();
    return this.commit({
      ...this.snapshot,
      doseSignOffs: list.map((s) => (s.entryId === entryId && !s.withdrawn ? { ...s, withdrawn: { by, on, reason: why } } : s)),
    });
  }

  public voidLabResult(id: string, reason: string, by: string): ClinicSyncSnapshot {
    return this.commit({
      ...this.snapshot,
      labResults: voidLabRecord(this.snapshot.labResults ?? [], id, reason, by, new Date().toISOString()),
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

  // ---------------------------------------------------------------------------
  // Billing. Inputs must be validated with normalizeInvoiceInput /
  // normalizePaymentInput. Each call is idempotent by id: replaying a request
  // (retry, offline queue) returns the snapshot unchanged.
  // ---------------------------------------------------------------------------
  public createInvoice(input: InvoiceInput, by: string): { snapshot: ClinicSyncSnapshot; invoice: ClinicInvoice; replayed: boolean } {
    const invoices = this.snapshot.invoices ?? [];
    const existing = invoices.find((i) => i.id === input.id);
    if (existing) {
      if (existing.patientId !== input.patientId) throw new BillingError('DUPLICATE_ID', 'Invoice id already used.');
      return { snapshot: this.snapshot, invoice: existing, replayed: true };
    }
    const patient = this.snapshot.patients.find((p) => p.id === input.patientId);
    if (!patient) throw new BillingError('PATIENT_NOT_FOUND', 'Patient not found.');
    if (input.appointmentId) {
      const apt = this.snapshot.appointments.find((a) => a.id === input.appointmentId);
      if (!apt || apt.patientId !== patient.id) {
        throw new BillingError('INVALID_INVOICE', 'The visit does not belong to this patient.');
      }
      if (invoices.some((i) => i.status === 'issued' && i.appointmentId === input.appointmentId)) {
        throw new BillingError('INVALID_INVOICE', 'This visit already has an invoice.');
      }
    }
    // Direct costs come from the price list at the moment of issue, never from the client.
    const services = new Map((this.snapshot.services ?? []).map((s) => [s.id, s]));
    const lines = input.lines.map((l) => {
      if (!l.serviceId) return l;
      const svc = services.get(l.serviceId);
      if (!svc) throw new BillingError('INVALID_INVOICE', 'A line refers to a service that is not in the price list.');
      return svc.directCostIqd ? { ...l, directCostIqd: svc.directCostIqd } : l;
    });
    const counter = (this.snapshot.invoiceCounter ?? 0) + 1;
    const invoice: ClinicInvoice = {
      id: input.id,
      number: formatDocNumber('INV', counter),
      patientId: patient.id,
      patientName: patient.fullName,
      patientCode: patient.patientCode,
      appointmentId: input.appointmentId,
      ...(input.practitioner ? { practitioner: input.practitioner } : {}),
      date: input.date,
      lines,
      discountIqd: input.discountIqd,
      totalIqd: Math.max(0, invoiceSubtotal(input.lines) - input.discountIqd),
      status: 'issued',
      notes: input.notes,
      createdAt: new Date().toISOString(),
      createdBy: by,
    };
    // Services linked to stock items take them out of stock (never blocks billing).
    const inventory = this.snapshot.inventory?.serviceUse.length
      ? consumeForInvoice(this.snapshot.inventory, lines, invoice.id, { date: input.date, today: todayIso(), at: invoice.createdAt, by })
      : this.snapshot.inventory;
    const snapshot = this.commit({ ...this.snapshot, invoices: [invoice, ...invoices], invoiceCounter: counter, inventory });
    return { snapshot, invoice, replayed: false };
  }

  public recordPayment(input: PaymentInput, by: string): { snapshot: ClinicSyncSnapshot; payment: ClinicPayment; replayed: boolean } {
    const payments = this.snapshot.payments ?? [];
    const existing = payments.find((p) => p.id === input.id);
    if (existing) {
      if (existing.invoiceId !== input.invoiceId || existing.amountIqd !== input.amountIqd || existing.kind !== input.kind) {
        throw new BillingError('DUPLICATE_ID', 'Payment id already used.');
      }
      return { snapshot: this.snapshot, payment: existing, replayed: true };
    }
    const invoice = (this.snapshot.invoices ?? []).find((i) => i.id === input.invoiceId);
    assertPaymentAllowed(input, invoice, payments);
    const counter = (this.snapshot.paymentCounter ?? 0) + 1;
    const payment: ClinicPayment = {
      id: input.id,
      number: formatDocNumber('RCPT', counter),
      invoiceId: input.invoiceId,
      patientId: (invoice as ClinicInvoice).patientId,
      kind: input.kind,
      amountIqd: input.amountIqd,
      method: input.method,
      date: input.date,
      reference: input.reference,
      note: input.note,
      recordedAt: new Date().toISOString(),
      recordedBy: by,
    };
    const snapshot = this.commit({ ...this.snapshot, payments: [payment, ...payments], paymentCounter: counter });
    return { snapshot, payment, replayed: false };
  }

  /** Adds or edits a price-list service (validated with normalizeServiceInput). */
  public upsertService(input: Omit<ClinicService, 'updatedAt'>): ClinicSyncSnapshot {
    const list = this.snapshot.services ?? [];
    const now = new Date().toISOString();
    const duplicate = list.find((s) => s.id !== input.id && s.active && input.active && s.name.trim().toLowerCase() === input.name.trim().toLowerCase());
    if (duplicate) throw new BillingError('INVALID_INVOICE', 'Another active service already has this name.');
    const next: ClinicService = { ...input, updatedAt: now };
    const exists = list.some((s) => s.id === input.id);
    return this.commit({ ...this.snapshot, services: exists ? list.map((s) => (s.id === input.id ? next : s)) : [...list, next] });
  }

  /** Adds or edits a commission rule (validated with normalizeCommissionRuleInput). */
  public upsertCommissionRule(input: Omit<CommissionRule, 'updatedAt'>): ClinicSyncSnapshot {
    const list = this.snapshot.commissionRules ?? [];
    const next: CommissionRule = { ...input, updatedAt: new Date().toISOString() };
    const exists = list.some((r) => r.id === input.id);
    return this.commit({ ...this.snapshot, commissionRules: exists ? list.map((r) => (r.id === input.id ? next : r)) : [...list, next] });
  }

  public voidInvoice(input: { invoiceId: string; reason: string }, by: string): ClinicSyncSnapshot {
    const invoices = this.snapshot.invoices ?? [];
    const invoice = invoices.find((i) => i.id === input.invoiceId);
    if (!invoice) throw new BillingError('INVOICE_NOT_FOUND', 'Invoice not found.');
    if (invoice.status === 'void') return this.snapshot;
    if (invoiceTotals(invoice, this.snapshot.payments ?? []).netPaidIqd > 0) {
      throw new BillingError('INVOICE_HAS_PAYMENTS', 'Refund the payments on this invoice before voiding it.');
    }
    const now = new Date().toISOString();
    return this.commit({
      ...this.snapshot,
      invoices: invoices.map((i) => (i.id === invoice.id ? { ...i, status: 'void' as const, voidedAt: now, voidedBy: by, voidReason: input.reason } : i)),
      // What the invoice took from stock goes back to the same batches.
      inventory: this.snapshot.inventory ? returnForInvoice(this.snapshot.inventory, invoice.id, { date: todayIso(), at: now, by }) : undefined,
    });
  }

  /* ------------------------------ inventory ------------------------------ */

  private get inv(): ClinicInventory {
    return this.snapshot.inventory ?? emptyInventory();
  }

  /** Adds or edits a stock item (validated with normalizeItemInput). */
  public upsertInventoryItem(input: Omit<InventoryItem, 'updatedAt'>): ClinicSyncSnapshot {
    const inv = this.inv;
    const duplicate = inv.items.find((i) => i.id !== input.id && i.active && input.active && i.name.trim().toLowerCase() === input.name.trim().toLowerCase());
    if (duplicate) throw new InventoryError('INVALID_INVENTORY', 'Another active item already has this name.');
    const next: InventoryItem = { ...input, updatedAt: new Date().toISOString() };
    const exists = inv.items.some((i) => i.id === input.id);
    return this.commit({ ...this.snapshot, inventory: { ...inv, items: exists ? inv.items.map((i) => (i.id === input.id ? next : i)) : [...inv.items, next] } });
  }

  public receiveInventory(input: ReceiveInput, by: string): ClinicSyncSnapshot {
    return this.commit({ ...this.snapshot, inventory: receiveStock(this.inv, input, by, new Date().toISOString()) });
  }

  public recordInventoryMovement(input: MovementInput, by: string): ClinicSyncSnapshot {
    return this.commit({ ...this.snapshot, inventory: recordMovement(this.inv, input, by, new Date().toISOString(), todayIso()) });
  }

  /** Sets which stock items a price-list service uses per unit billed. */
  public setServiceItemUse(use: ServiceItemUse): ClinicSyncSnapshot {
    if (!(this.snapshot.services ?? []).some((s) => s.id === use.serviceId)) throw new InventoryError('NOT_FOUND', 'Service not found.');
    return this.commit({ ...this.snapshot, inventory: setServiceUse(this.inv, use) });
  }

  /* ------------------------------ WhatsApp consent ------------------------------ */

  /**
   * Sets WhatsApp consent in the patient file for one patient, or for every
   * patient with this number (a STOP / START reply). Returns how many changed.
   */
  public setWhatsAppConsent(input: { patientId?: string; phone?: string; consent: boolean; source: 'reply' | 'staff' }): {
    snapshot: ClinicSyncSnapshot;
    changed: number;
  } {
    const key = input.phone ? phoneKey(input.phone) : '';
    const hit = (p: UnifiedPatient) => (input.patientId ? p.id === input.patientId : !!key && phoneKey(p.phone) === key);
    const targets = this.snapshot.patients.filter((p) => hit(p) && p.whatsappConsent !== input.consent);
    if (targets.length === 0) return { snapshot: this.snapshot, changed: 0 };
    const now = new Date().toISOString();
    const ids = new Set(targets.map((p) => p.id));
    const names = targets.map((p) => p.fullName).join('، ');
    const how = input.source === 'reply' ? (input.consent ? 'START' : 'STOP') : 'staff';
    const snapshot = this.commit({
      ...this.snapshot,
      patients: this.snapshot.patients.map((p) => (ids.has(p.id) ? { ...p, whatsappConsent: input.consent, updatedAt: now } : p)),
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'patient',
        messageAr: input.consent ? `تفعيل رسائل واتساب: ${names} (${how})` : `إيقاف رسائل واتساب: ${names} (${how})`,
        messageEn: input.consent ? `WhatsApp messages on: ${names} (${how})` : `WhatsApp messages off: ${names} (${how})`,
      }),
    });
    return { snapshot, changed: targets.length };
  }

  /* ------------------------------ recall ------------------------------ */

  private get rec(): ClinicRecall {
    return this.snapshot.recall ?? emptyRecall();
  }

  private requirePatient(patientId: string): void {
    if (!this.snapshot.patients.some((p) => p.id === patientId)) throw new RecallError('NOT_FOUND', 'Patient not found.');
  }

  /** Replaces the recall rules (validated with normalizeRules). */
  public setRecallRules(rules: RecallRules): ClinicSyncSnapshot {
    return this.commit({ ...this.snapshot, recall: { ...this.rec, rules: { ...rules, updatedAt: new Date().toISOString() } } });
  }

  /** Sets or clears a patient's follow-up date (validated with normalizeFollowUpInput). */
  public setPatientFollowUp(input: FollowUpInput, by: string): ClinicSyncSnapshot {
    this.requirePatient(input.patientId);
    const id = `fu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    return this.commit({ ...this.snapshot, recall: setRecallFollowUp(this.rec, input, by, todayIso(), id) });
  }

  /** Records a recall call or message and its outcome (validated with normalizeContactInput). */
  public recordRecallContact(input: ContactInput, by: string): ClinicSyncSnapshot {
    this.requirePatient(input.patientId);
    return this.commit({ ...this.snapshot, recall: recordContact(this.rec, input, by, new Date().toISOString()) });
  }

  /** Lets recall contact a patient who had opted out. */
  public allowRecallContact(patientId: string): ClinicSyncSnapshot {
    this.requirePatient(patientId);
    return this.commit({ ...this.snapshot, recall: allowContactAgain(this.rec, patientId) });
  }

  /** Replaces the letterhead (already validated with normalizeBrandingUpdate) and optionally the clinic names. */
  public updateBranding(branding: ClinicBranding, names: ClinicNamesUpdate = {}): ClinicSyncSnapshot {
    return this.commit({
      ...this.snapshot,
      ...names,
      branding: { ...branding, updatedAt: new Date().toISOString() },
    });
  }

  /**
   * Replaces the clinic schedule (validated with normalizeSchedule). Existing
   * appointments are never moved; the ids of future ones left outside the new
   * schedule are returned so the clinic can postpone them deliberately.
   */
  public updateSchedule(schedule: ClinicSchedule): { snapshot: ClinicSyncSnapshot; orphanedIds: string[] } {
    const orphanedIds = orphanedBy(schedule, this.snapshot.appointments, localNowAbs()).map((a) => a.id);
    const snapshot = this.commit({
      ...this.snapshot,
      schedule: { ...schedule, updatedAt: new Date().toISOString() },
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'system',
        messageAr: 'تم تحديث جدول دوام العيادة',
        messageEn: 'Clinic schedule updated',
      }),
    });
    return { snapshot, orphanedIds };
  }

  /**
   * Applies a bulk postponement planned on the client. The plan is checked again
   * here, inside the transaction; if anything changed meanwhile nothing is moved
   * (STALE_PLAN) and the client re-plans. Moved bookings become "scheduled" in
   * their new slot (arrival cleared) and get the next queue numbers of that day.
   */
  public applyPostponement(req: PostponeRequest, by: string): { snapshot: ClinicSyncSnapshot; batch: PostponeBatch } {
    const schedule = hasSchedule(this.snapshot.schedule) ? this.snapshot.schedule : undefined;
    const problems = validateMoves(schedule, this.snapshot.appointments, req.moves, localNowAbs() - PAST_GRACE_MINUTES);
    if (problems.length) throw new PostponeError('STALE_PLAN', 'Some bookings or slots changed; review the plan again.', problems);

    const now = new Date().toISOString();
    const batchId = `pp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const byId = new Map(this.snapshot.appointments.map((a) => [a.id, a]));
    const moving = new Set(req.moves.map((m) => m.appointmentId));
    // Highest queue number already used on each business day (bookings that are leaving still count, so numbers are never reused).
    const maxQueue = new Map<string, number>();
    for (const a of this.snapshot.appointments) {
      const day = a.shiftDate ?? a.appointmentDate;
      maxQueue.set(day, Math.max(maxQueue.get(day) ?? 0, a.queueNumber));
    }

    const moves: PostponeBatch['moves'] = [];
    const updated = new Map<string, UnifiedAppointment>();
    for (const m of req.moves) {
      const a = byId.get(m.appointmentId)!;
      const occ = schedule ? occurrenceAt(schedule, toAbsOrThrow(m.date, m.time)) : undefined;
      const day = occ?.date ?? m.date;
      const queueNumber = (maxQueue.get(day) ?? 0) + 1;
      maxQueue.set(day, queueNumber);
      const next: UnifiedAppointment = {
        ...a,
        appointmentDate: m.date,
        scheduledTime: m.time,
        estimatedTime: m.time,
        status: 'scheduled',
        queueNumber,
        delayMinutes: 0,
        arrivedAt: undefined,
        shiftId: occ?.shiftId,
        shiftDate: occ?.date,
        postponeReason: req.reason,
        rescheduledFrom: { date: a.appointmentDate, time: a.scheduledTime, batchId },
        updatedAt: now,
      };
      updated.set(a.id, next);
      moves.push({ appointmentId: a.id, patientName: a.patientName, before: placementOf(a), after: { date: m.date, time: m.time } });
    }

    const batch: PostponeBatch = { id: batchId, createdAt: now, by, reason: req.reason, moves };
    const snapshot = this.commit({
      ...this.snapshot,
      appointments: this.snapshot.appointments.map((a) => (moving.has(a.id) ? updated.get(a.id)! : a)),
      postponeBatches: [batch, ...(this.snapshot.postponeBatches ?? [])].slice(0, MAX_POSTPONE_BATCHES),
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'queue',
        messageAr: `تأجيل جماعي: ${moves.length} موعد. السبب: ${req.reason}`,
        messageEn: `Bulk postponement: ${moves.length} booking(s). Reason: ${req.reason}`,
      }),
    });
    return { snapshot, batch };
  }

  /**
   * Puts bookings from a postponement back where they were. A booking that has
   * changed since (checked in, moved again, finished) or whose old slot is now
   * taken by someone else stays where it is and is reported as skipped.
   */
  public undoPostponement(batchId: string): { snapshot: ClinicSyncSnapshot; restored: string[]; skipped: string[] } {
    const batches = this.snapshot.postponeBatches ?? [];
    const batch = batches.find((b) => b.id === batchId);
    if (!batch) throw new PostponeError('INVALID_POSTPONE', 'Postponement not found.');
    if (batch.undoneAt) throw new PostponeError('INVALID_POSTPONE', 'This postponement was already undone.');

    const now = new Date().toISOString();
    const restored: string[] = [];
    const skipped: string[] = [];
    let appointments = this.snapshot.appointments;
    for (const m of batch.moves) {
      const current = appointments.find((a) => a.id === m.appointmentId);
      const unchanged =
        current &&
        current.appointmentDate === m.after.date &&
        current.scheduledTime === m.after.time &&
        current.rescheduledFrom?.batchId === batch.id &&
        MOVABLE.has(current.status) &&
        !current.arrivedAt;
      const oldSlotTaken = appointments.some(
        (a) =>
          a.id !== m.appointmentId &&
          a.appointmentDate === m.before.appointmentDate &&
          a.scheduledTime === m.before.scheduledTime &&
          a.status !== 'postponed' &&
          a.status !== 'cancelled'
      );
      if (!current || !unchanged || oldSlotTaken) {
        skipped.push(m.appointmentId);
        continue;
      }
      const back: UnifiedAppointment = { ...current, ...m.before, updatedAt: now };
      // Optional fields that were absent before must be absent again.
      for (const k of ['shiftId', 'shiftDate', 'arrivedAt', 'postponeReason', 'rescheduledFrom'] as const) {
        if (m.before[k] === undefined) delete back[k];
      }
      appointments = appointments.map((a) => (a.id === m.appointmentId ? back : a));
      restored.push(m.appointmentId);
    }

    const snapshot = this.commit({
      ...this.snapshot,
      appointments,
      postponeBatches: batches.map((b) => (b.id === batchId ? { ...b, undoneAt: now } : b)),
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'queue',
        messageAr: `تراجع عن تأجيل جماعي: أُعيد ${restored.length} موعد${skipped.length ? `، وبقي ${skipped.length} بلا تغيير` : ''}`,
        messageEn: `Bulk postponement undone: ${restored.length} restored${skipped.length ? `, ${skipped.length} left unchanged` : ''}`,
      }),
    });
    return { snapshot, restored, skipped };
  }

  public updateAiPreferences(prefs: AiPreferences): ClinicSyncSnapshot {
    return this.commit({ ...this.snapshot, aiPreferences: prefs });
  }

  /** Records the benchmark sharing choice or the result of talking to the LOGOS server. */
  public updateBenchmarkSharing(next: BenchmarkSharing): ClinicSyncSnapshot {
    return this.commit({ ...this.snapshot, benchmarkSharing: next });
  }

  /** Changes the patient portal state (switch, releases, withdrawals, publishing bookkeeping). */
  public updatePortal(fn: (cur: PortalState | undefined) => PortalState): ClinicSyncSnapshot {
    return this.commit({ ...this.snapshot, portal: fn(this.snapshot.portal) });
  }

  /** Adds or replaces a clinic-wide template (validated with normalizeTemplateInput). */
  public upsertClinicalTemplate(template: SmartMedicalTemplate): ClinicSyncSnapshot {
    const list = this.snapshot.clinicalTemplates ?? [];
    const exists = list.some((t) => t.id === template.id);
    if (!exists && list.length >= MAX_CLINIC_TEMPLATES) throw new ProfileError('Template limit reached; delete unused templates first.');
    const next = { ...template, isCustom: true };
    return this.commit({
      ...this.snapshot,
      clinicalTemplates: exists ? list.map((t) => (t.id === template.id ? next : t)) : [...list, next],
    });
  }

  public deleteClinicalTemplate(id: string): ClinicSyncSnapshot {
    const list = this.snapshot.clinicalTemplates ?? [];
    if (!list.some((t) => t.id === id)) return this.snapshot;
    return this.commit({ ...this.snapshot, clinicalTemplates: list.filter((t) => t.id !== id) });
  }

  /**
   * Adds entries to the document index. Every patient must exist; a file already indexed for
   * the same patient (same SHA-256) is skipped, so re-running an import never duplicates.
   */
  public importDocuments(input: { batchId: string; by: string; documents: DocumentInput[] }): {
    snapshot: ClinicSyncSnapshot;
    added: number;
    duplicates: number;
  } {
    const patientIds = new Set(this.snapshot.patients.map((p) => p.id));
    const missing = input.documents.find((d) => !patientIds.has(d.patientId));
    if (missing) throw new DocumentParseError(`Patient not found for ${missing.fileName}.`);
    const list = this.snapshot.patientDocuments ?? [];
    const seen = new Set(list.map((d) => `${d.patientId}:${d.sha256}`));
    const ids = new Set(list.map((d) => d.id));
    const now = new Date().toISOString();
    const added: PatientDocument[] = [];
    let duplicates = 0;
    for (const d of input.documents) {
      const key = `${d.patientId}:${d.sha256}`;
      if (seen.has(key) || ids.has(d.id)) {
        duplicates++;
        continue;
      }
      seen.add(key);
      ids.add(d.id);
      added.push({ ...d, importBatchId: input.batchId, importedAt: now, importedBy: input.by });
    }
    if (list.length + added.length > 50_000) throw new DocumentParseError('Document index is full.');
    if (!added.length) return { snapshot: this.snapshot, added: 0, duplicates };
    const snapshot = this.commit({
      ...this.snapshot,
      patientDocuments: [...list, ...added],
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'patient',
        messageAr: `استيراد ${added.length} مستند (PDF/DICOM)`,
        messageEn: `Imported ${added.length} document(s) (PDF/DICOM)`,
      }),
    });
    return { snapshot, added: added.length, duplicates };
  }

  /** Removes the index entries one document import added. */
  public undoDocumentImport(batchId: string): { snapshot: ClinicSyncSnapshot; removed: number } {
    const list = this.snapshot.patientDocuments ?? [];
    const keep = list.filter((d) => d.importBatchId !== batchId);
    const removed = list.length - keep.length;
    if (!removed) throw new DocumentParseError('Nothing to undo for this import.');
    const snapshot = this.commit({
      ...this.snapshot,
      patientDocuments: keep,
      activityFeed: this.pushActivity(this.snapshot.activityFeed, {
        type: 'patient',
        messageAr: `تراجع عن استيراد ${removed} مستند`,
        messageEn: `Undid import of ${removed} document(s)`,
      }),
    });
    return { snapshot, removed };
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
