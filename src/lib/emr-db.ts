// src/lib/emr-db.ts
// LOGOS Clinic — Versioned IndexedDB Persistence, Media Isolation, Audit Logs & RBAC Data Boundaries (v2)

import {
  AuditLogEntry,
  ClinicalDraftSnapshot,
  ClinicalVisit,
  MediaAssetKind,
  MediaAssetRecord,
  PatientRecord,
  QueueStatus,
  StructuredPrescription,
  VisitKind,
} from '@/types/logos';

export interface CalculationAuditRecord {
  id: string;
  calculatorName: string;
  inputsSummary: string;
  resultSummary: string;
  createdAt: string;
}

export interface EmrPatientProfile {
  id: string;
  fullName: string;
  phone: string;
  age?: number;
  sex: 'male' | 'female';
  weightKg?: number;
  heightCm?: number;
  bloodType?: string;
  allergies: string;
  chronicConditions: string;
  lastSbp?: number;
  lastDbp?: number;
  lastHr?: number;
  lastCreatinine?: number;
  lastHba1c?: number;
  lmpDate?: string;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  latestEgfr?: number;
  hasHepaticImpairment?: boolean;
  visitsCount: number;
  lastVisitAt: string;
  createdAt: string;
  updatedAt: string;
  importedBatchId?: string;
}

export interface EmrVisitRecord {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  specialtyId: string;
  specialtyNameAr: string;
  doctorName: string;
  transcript: string;
  prescription: StructuredPrescription;
  vitalsSnapshot: {
    age?: number;
    weightKg?: number;
    heightCm?: number;
    sbp?: number;
    dbp?: number;
    hr?: number;
    creatinine?: number;
    hba1c?: number;
  };
  calculatorRecords: CalculationAuditRecord[];
  followUpDate: string;
  createdAt: string;
  importedBatchId?: string;
}

export interface ReceptionSafePatientSummary {
  id: string;
  fullName: string;
  phone: string;
  age?: number;
  sex: 'male' | 'female';
  visitsCount: number;
  lastVisitAt: string;
  createdAt: string;
}

export interface ReceptionSafeVisitSummary {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  specialtyId: string;
  specialtyNameAr: string;
  doctorName: string;
  visitKind?: VisitKind;
  status?: QueueStatus;
  followUpDate: string;
  createdAt: string;
}

export interface ImportBatchRecord {
  id: string;
  sourceFileName: string;
  sourceFormat: string;
  importedAt: string;
  importedBy: string;
  patientIds: string[];
  visitIds: string[];
  totalRowsProcessed: number;
  importedCount: number;
  skippedDuplicatesCount: number;
  errorsCount: number;
  rolledBack?: boolean;
  rolledBackAt?: string;
}

export interface EmrBackupBundle {
  schemaVersion: 'logos_emr_v1' | 'logos_emr_v2';
  exportedAt: string;
  clinicName: string;
  patients: EmrPatientProfile[];
  visits: EmrVisitRecord[];
  clinicPatients?: PatientRecord[];
  clinicVisits?: ClinicalVisit[];
  auditLogs?: AuditLogEntry[];
  importHistory?: ImportBatchRecord[];
}

const DB_NAME = 'logos_clinic_db';
const DB_VERSION = 2;

const STORE_PATIENTS = 'patients';
const STORE_VISITS = 'visits';
const STORE_MEDIA_ASSETS = 'media_assets';
const STORE_DRAFTS = 'clinical_drafts';
const STORE_AUDIT_LOGS = 'audit_logs';
const STORE_IMPORT_HISTORY = 'import_history';

const FALLBACK_KEYS = {
  PATIENTS: 'logos_emr_fallback_patients_v1',
  VISITS: 'logos_emr_fallback_visits_v1',
  AUDIT_LOGS: 'logos_emr_fallback_audit_v2',
  IMPORT_HISTORY: 'logos_emr_fallback_imports_v2',
  MEDIA_ASSETS: 'logos_emr_fallback_media_v2',
} as const;

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

export function normalizePatientKey(name: string, phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length >= 7) {
    return `pat_ph_${digits.slice(-10)}`;
  }
  const cleanName = (name || 'patient')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  return `pat_nm_${cleanName}`;
}

function openLogosDb(): Promise<IDBDatabase | null> {
  if (!isBrowser() || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_PATIENTS)) {
          db.createObjectStore(STORE_PATIENTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_VISITS)) {
          const visitStore = db.createObjectStore(STORE_VISITS, { keyPath: 'id' });
          visitStore.createIndex('patientId', 'patientId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA_ASSETS)) {
          const mediaStore = db.createObjectStore(STORE_MEDIA_ASSETS, { keyPath: 'id' });
          mediaStore.createIndex('ownerId', 'ownerId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'draftKey' });
        }
        if (!db.objectStoreNames.contains(STORE_AUDIT_LOGS)) {
          db.createObjectStore(STORE_AUDIT_LOGS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_IMPORT_HISTORY)) {
          db.createObjectStore(STORE_IMPORT_HISTORY, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// ============================================================================
// Audit Logs Persistence
// ============================================================================

export async function recordAuditLog(entry: AuditLogEntry): Promise<void> {
  if (!isBrowser()) return;
  const db = await openLogosDb();

  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_AUDIT_LOGS, 'readwrite');
        tx.objectStore(STORE_AUDIT_LOGS).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return;
    } catch {
      db.close();
    }
  }

  try {
    const raw = localStorage.getItem(FALLBACK_KEYS.AUDIT_LOGS);
    const existing: AuditLogEntry[] = raw ? JSON.parse(raw) : [];
    const next = [entry, ...existing].slice(0, 300);
    localStorage.setItem(FALLBACK_KEYS.AUDIT_LOGS, JSON.stringify(next));
  } catch {}
}

export async function getAllAuditLogs(): Promise<AuditLogEntry[]> {
  if (!isBrowser()) return [];
  const db = await openLogosDb();

  if (db) {
    try {
      const logs = await new Promise<AuditLogEntry[]>((resolve, reject) => {
        const tx = db.transaction(STORE_AUDIT_LOGS, 'readonly');
        const req = tx.objectStore(STORE_AUDIT_LOGS).getAll();
        req.onsuccess = () => resolve((req.result as AuditLogEntry[]) || []);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return logs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch {
      db.close();
    }
  }

  try {
    const raw = localStorage.getItem(FALLBACK_KEYS.AUDIT_LOGS);
    const list: AuditLogEntry[] = raw ? JSON.parse(raw) : [];
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

// ============================================================================
// Media Asset Isolation
// ============================================================================

export async function saveMediaAsset(
  kind: MediaAssetKind,
  ownerId: string,
  dataUrl: string,
  label?: string
): Promise<MediaAssetRecord> {
  const nowIso = new Date().toISOString();
  const asset: MediaAssetRecord = {
    id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    ownerId,
    mimeType: dataUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/png',
    dataUrl,
    sizeBytes: dataUrl.length,
    label,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (!isBrowser()) return asset;
  const db = await openLogosDb();

  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_MEDIA_ASSETS, 'readwrite');
        tx.objectStore(STORE_MEDIA_ASSETS).put(asset);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      db.close();
    }
  }

  return asset;
}

export async function getMediaAssetById(id: string): Promise<MediaAssetRecord | null> {
  if (!isBrowser() || !id) return null;
  const db = await openLogosDb();
  if (!db) return null;

  try {
    const item = await new Promise<MediaAssetRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_MEDIA_ASSETS).get(id);
      req.onsuccess = () => resolve((req.result as MediaAssetRecord) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return item;
  } catch {
    db.close();
    return null;
  }
}

// ============================================================================
// Clinical Draft Auto-Recovery
// ============================================================================

export async function saveClinicalDraftSnapshot(
  draft: ClinicalDraftSnapshot
): Promise<void> {
  if (!isBrowser()) return;
  const db = await openLogosDb();
  if (!db) return;

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DRAFTS, 'readwrite');
      tx.objectStore(STORE_DRAFTS).put(draft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    db.close();
  }
}

export async function clearClinicalDraftSnapshot(draftKey: string): Promise<void> {
  if (!isBrowser() || !draftKey) return;
  const db = await openLogosDb();
  if (!db) return;

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DRAFTS, 'readwrite');
      tx.objectStore(STORE_DRAFTS).delete(draftKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    db.close();
  }
}

// ============================================================================
// Sync Clinic Patients & Visits into IndexedDB Stores
// ============================================================================

export async function syncClinicWorkspaceStateToDb(
  patients: PatientRecord[],
  visits: ClinicalVisit[]
): Promise<void> {
  if (!isBrowser()) return;
  const db = await openLogosDb();

  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_PATIENTS, STORE_VISITS], 'readwrite');
        const patStore = tx.objectStore(STORE_PATIENTS);
        const visStore = tx.objectStore(STORE_VISITS);

        for (const p of patients) {
          patStore.put(p);
        }
        for (const v of visits) {
          visStore.put(v);
        }

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      db.close();
    }
  }
}

// ============================================================================
// RBAC Safe Projections for Reception Desk
// ============================================================================

export function toReceptionSafePatient(
  pat: PatientRecord,
  visitsCount = 1,
  lastVisitAt?: string
): ReceptionSafePatientSummary {
  return {
    id: pat.id,
    fullName: pat.fullName,
    phone: pat.phone,
    age: pat.age,
    sex: pat.gender,
    visitsCount,
    lastVisitAt: lastVisitAt || pat.updatedAt,
    createdAt: pat.createdAt,
  };
}

export function toReceptionSafeVisit(
  visit: ClinicalVisit,
  specialtyNameAr: string,
  doctorName: string
): ReceptionSafeVisitSummary {
  return {
    id: visit.id,
    patientId: visit.patientId,
    patientName: visit.patientName,
    patientPhone: visit.patientPhone,
    specialtyId: visit.specialtyId,
    specialtyNameAr,
    doctorName,
    visitKind: visit.visitKind,
    status: visit.status,
    followUpDate: visit.nextFollowUpDate || '',
    createdAt: visit.createdAt,
  };
}

// ============================================================================
// Full Clinic JSON Backup Builder
// ============================================================================

export async function createFullClinicBackupJson(
  clinicName: string,
  patients: PatientRecord[],
  visits: ClinicalVisit[]
): Promise<string> {
  const auditLogs = await getAllAuditLogs();
  const bundle: EmrBackupBundle = {
    schemaVersion: 'logos_emr_v2',
    exportedAt: new Date().toISOString(),
    clinicName,
    patients: [],
    visits: [],
    clinicPatients: patients,
    clinicVisits: visits,
    auditLogs,
  };
  return JSON.stringify(bundle, null, 2);
}

// ============================================================================
// Convenience wrappers (used by PrescriptionPrintStudio)
// ============================================================================

/** Appends an audit entry, generating `id` and `createdAt` automatically. Never throws. */
export async function appendAuditLog(
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'> & Partial<Pick<AuditLogEntry, 'id' | 'createdAt'>>
): Promise<void> {
  try {
    await recordAuditLog({
      ...entry,
      id: entry.id || `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: entry.createdAt || new Date().toISOString(),
    } as AuditLogEntry);
  } catch {
    // audit logging must never block clinical workflow
  }
}

export const getMediaAsset = getMediaAssetById;
