/**
 * LOGOS Clinic — Unified Master Domain Schema
 * Covers RBAC, Patient Management, Dynamic Queue, 6-Step Consultation,
 * Universal Contextual Printing, WhatsApp Automation, AI Copilot + 3D Robot States,
 * Safety Gate (PASS/WARN/BLOCK), Interactive 3D Anatomy, and Financial Management.
 */

import type {
  FinancialEntry,
  PaperSize,
  PatientGender,
  UiLanguage,
} from './logos';

export type PlatformRole = 'doctor' | 'secretary' | 'admin';

export type RoomMode = 'doctor' | 'reception';

export type ClinicalWorkflowStepId =
  | 'history'
  | 'examination'
  | 'investigations'
  | 'diagnosis'
  | 'prescription'
  | 'referral';

export type AppointmentQueueStatus =
  | 'scheduled'
  | 'arrived'
  | 'waiting'
  | 'in_consultation'
  | 'delayed'
  | 'postponed'
  | 'completed'
  | 'cancelled'
  /** Booked but never came. */
  | 'no_show';

export const APPOINTMENT_STATUSES: readonly AppointmentQueueStatus[] = [
  'scheduled',
  'arrived',
  'waiting',
  'in_consultation',
  'delayed',
  'postponed',
  'completed',
  'cancelled',
  'no_show',
];

export interface ClinicUserAccount {
  id: string;
  clinicId: string;
  fullName: string;
  role: PlatformRole;
  canSecretaryAccessDoctor: boolean;
  canPostponeAppointments: boolean;
  canManageWhatsApp: boolean;
  canViewFinances: boolean;
  active: boolean;
}

export interface UnifiedPatient {
  id: string;
  patientCode: string; // e.g., LG-10452 (always shown beside patient name)
  clinicId: string;
  fullName: string;
  phone: string;
  whatsappConsent: boolean;
  preferredLanguage: UiLanguage;
  age?: number;
  ageUnit?: 'years' | 'months' | 'days';
  gender?: PatientGender;
  weightKg?: number;
  bloodGroup?: string;
  pregnancyStatus?: 'not_applicable' | 'pregnant' | 'lactating' | 'unknown';
  renalStatus?:
    | 'normal'
    | 'mild_impairment'
    | 'moderate_impairment'
    | 'severe_impairment'
    | 'unknown';
  hepaticStatus?: 'normal' | 'impaired' | 'unknown';
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  /** YYYY-MM-DD. When set, exact age is computed from it instead of `age`. */
  dateOfBirth?: string;
  /** Longitudinal pediatric record (growth and development across visits). Clinical data. */
  pediatric?: PediatricProfile;
  address?: string;
  /** File number in the clinic's previous system (imported). */
  legacyId?: string;
  /** YYYY-MM-DD of the last visit recorded in the previous system. */
  lastVisitDate?: string;
  /** YYYY-MM-DD the patient was first registered in the previous system (imported). */
  originalCreatedAt?: string;
  /** Free-text notes brought over from the previous system. Clinical data. */
  importedNotes?: string;
  /** Import batch that created this patient (for undo). */
  importBatchId?: string;
  createdAt: string;
  updatedAt: string;
}

export type GrowthIndicator = 'weight' | 'length' | 'height' | 'head';

/** One visit's measurements. Age is derived from dateOfBirth and measuredOn. */
export interface GrowthMeasurement {
  id: string;
  measuredOn: string; // YYYY-MM-DD
  weightKg?: number;
  /** Recumbent length (under 2 years) or standing height (2 years and over), cm. */
  lengthOrHeightCm?: number;
  lengthOrHeightMethod?: 'length' | 'height';
  headCircumferenceCm?: number;
  note?: string;
  recordedBy?: string;
}

export interface MilestoneObservation {
  milestoneId: string;
  status: 'achieved' | 'not_yet';
  /** Age in months when the parent reports it was first achieved, if known. */
  achievedAtMonths?: number;
  observedOn: string; // YYYY-MM-DD
}

/** A vaccine dose given to the child. */
export interface VaccinationRecord {
  id: string;
  vaccine: string;
  /** e.g. "Dose 2" or "Booster". */
  doseLabel?: string;
  /** Links the record to a dose of the national schedule, once one is configured. */
  scheduleDoseId?: string;
  givenOn: string; // YYYY-MM-DD
  lot?: string;
  site?: string;
  note?: string;
  recordedBy?: string;
}

export interface PediatricProfile {
  measurements: GrowthMeasurement[];
  milestones: MilestoneObservation[];
  vaccinations?: VaccinationRecord[];
  gestationalAgeWeeks?: number;
  birthWeightKg?: number;
  updatedAt: string;
}

export interface UnifiedAppointment {
  id: string;
  clinicId: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  patientPhone: string;
  queueNumber: number;
  appointmentDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  estimatedTime: string; // HH:mm
  status: AppointmentQueueStatus;
  delayMinutes: number;
  postponedTo?: string;
  postponeReason?: string;
  /** Schedule shift this booking belongs to, and that shift's start date (an overnight shift spans two dates). */
  shiftId?: string;
  shiftDate?: string;
  /** Where a bulk postponement moved this booking from (shown to reception). */
  rescheduledFrom?: { date: string; time: string; batchId: string };
  visitKind: 'consultation' | 'follow_up' | 'lab_radiology_only' | 'procedure';
  feeIqd: number;
  /** Length of the visit in minutes; when absent, the schedule slot (or 15). */
  durationMinutes?: number;
  /** Doctor the visit is with (as on invoices); absent in single-doctor clinics. */
  practitioner?: string;
  /** When the patient confirmed a scheduled visit (cleared when it is moved). */
  confirmedAt?: string;
  arrivedAt?: string;
  /** When a time slot was booked (walk-ins have none); used for no-show statistics. */
  bookedAt?: string;
  /** When the doctor started and finished this consultation; used for typical durations. */
  consultStartedAt?: string;
  consultEndedAt?: string;
  doctorNotifiedAt?: string;
  notes?: string;
  /** Reception asks the doctor to see this patient first, after a call or message. */
  priority?: { channel: 'whatsapp' | 'phone' | 'desk'; note?: string; at: string };
  /** Place in the day's calling order when the doctor changed it; the patient's queueNumber stays as given. */
  seeOrder?: number;
  /** The number held before a move to another day, given back if the visit returns and nobody took it. */
  heldNumber?: { day: string; number: number };
  /** Visits booked together as a repeating series. */
  seriesId?: string;
  updatedAt: string;
}

/* ---------- Universal Contextual Print Selector ---------- */
export type PrintableDocumentType =
  | 'prescription'
  | 'lab_request'
  | 'radiology_request'
  | 'histopathology_request'
  | 'procedure_request'
  | 'referral_letter'
  | 'medical_report';

export interface ContextualPrintSelection {
  contextOrigin: PrintableDocumentType;
  selectedDocuments: PrintableDocumentType[];
  includePatientDemographics: boolean;
  includePatientId: boolean;
  includeVitals: boolean;
  includeHistory: boolean;
  includeExamination: boolean;
  includeInvestigations: boolean;
  includeDiagnosis: boolean;
  includePrescription: boolean;
  includeAdditionalNotes: boolean;
  outputMode: 'combined' | 'separate';
  paperSize: PaperSize;
}

/* ---------- WhatsApp Multi-Rule Reminders & Templates ---------- */
export type ReminderOffsetUnit = 'minutes' | 'hours' | 'days';

export interface WhatsAppReminderRule {
  id: string;
  name: string;
  enabled: boolean;
  offsetValue: number;
  offsetUnit: ReminderOffsetUnit;
  allowedWeekdays: number[]; // 0 = Sun ... 6 = Sat
  sendWindowStart: string; // HH:mm
  sendWindowEnd: string; // HH:mm
  targetGroup: 'all' | 'new_patients' | 'follow_up' | 'vip';
  templateId: string;
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  language: UiLanguage;
  category:
    | 'appointment_reminder'
    | 'postponed'
    | 'rescheduled'
    | 'delay_notice'
    | 'queue_update';
  metaApprovedTemplateName?: string;
  body: string; // supports {{patient_name}}, {{clinic_name}}, {{doctor_name}}, {{appointment_date}}, {{appointment_time}}, {{clinic_location}}, {{clinic_phone}}
}

export interface WhatsAppDeliveryLog {
  id: string;
  clinicId: string;
  appointmentId?: string;
  patientId?: string;
  patientName: string;
  toPhone: string;
  templateId?: string;
  messageBody: string;
  dedupeKey: string;
  status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  providerMessageId?: string;
  retryCount: number;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

/* ---------- AI Copilot, 3D Robot Mascot & Safety Gate ---------- */
export type RobotAnimationState =
  | 'idle'
  | 'walking'
  | 'attention'
  | 'listening'
  | 'thinking'
  | 'searching'
  | 'analyzing'
  | 'speaking'
  | 'success'
  | 'caution'
  | 'critical_warning'
  | 'error'
  | 'sleeping'
  | 'waking';

export type SafetyGateStatus = 'PASS' | 'WARN' | 'BLOCK';

export interface SafetyGateIssue {
  id: string;
  severity: SafetyGateStatus;
  category:
    | 'allergy'
    | 'duplicate_therapy'
    | 'drug_interaction'
    | 'dose_limit'
    | 'renal'
    | 'hepatic'
    | 'pregnancy_lactation'
    | 'pediatric'
    | 'contraindication';
  drugName: string;
  title: string;
  explanation: string;
  recommendation: string;
  source: string;
}

export interface SafetyGateEvaluation {
  status: SafetyGateStatus;
  evaluatedAt: string;
  issues: SafetyGateIssue[];
  missingClinicalInputs: string[];
  canAutoApprove: false; // Physician must always review & approve
}

/* ---------- Interactive 3D Anatomy Platform ---------- */
export type AnatomyLayerId =
  | 'skin'
  | 'superficial_fascia'
  | 'deep_fascia'
  | 'muscles'
  | 'bones_joints'
  | 'internal_organs'
  | 'arteries'
  | 'veins'
  | 'peripheral_nerves'
  | 'central_nervous_system'
  | 'lymphatic'
  | 'other';

export type AnatomyViewMode = 'surface' | 'dissection' | 'xray' | 'mri' | 'ct';

export interface AnatomicalStructureMetadata {
  id: string;
  meshKey: string;
  nameEn: string;
  nameLatin?: string;
  nameAr?: string;
  synonyms: string[];
  abbreviations: string[];
  system: AnatomyLayerId;
  parentId?: string;
  relatedIds: string[];
  origin?: string;
  insertion?: string;
  branches?: string[];
  descriptionEn: string;
  descriptionAr?: string;
  assetUrl?: string;
  license: {
    sourceName: string;
    licenseType: string;
    commercialAllowed: boolean;
    attributionText: string;
  };
}

export interface AnatomicalPathway {
  id: string;
  nameEn: string;
  nameAr: string;
  category: 'nerve' | 'artery' | 'vein' | 'tract';
  orderedStructureIds: string[];
  summaryEn: string;
  summaryAr: string;
}

/* ---------- Financial Management ---------- */
export type PaymentMethod = 'cash' | 'qicard' | 'zaincash' | 'bank_transfer';

export interface FinanceTransaction {
  id: string;
  clinicId: string;
  date: string;
  type: 'revenue' | 'expense' | 'payroll';
  category: string;
  description: string;
  amountIqd: number;
  paymentMethod: PaymentMethod;
  patientCode?: string;
  createdAt: string;
}

/**
 * Maps legacy `FinancialEntry` rows into the unified `FinanceTransaction` shape.
 */
export function financialEntryToTransaction(
  entry: FinancialEntry,
  clinicId: string,
  paymentMethod: PaymentMethod = 'cash'
): FinanceTransaction {
  return {
    id: entry.id,
    clinicId,
    date: entry.date,
    type: entry.type === 'income' ? 'revenue' : 'expense',
    category: entry.category,
    description: entry.description,
    amountIqd: entry.amountIqd,
    paymentMethod,
    createdAt: entry.date,
  };
}
