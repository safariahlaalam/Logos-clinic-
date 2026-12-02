// src/lib/emr-db.ts
// LOGOS Clinic — Versioned IndexedDB Persistence, Media Isolation, Audit Logs & RBAC Data Boundaries (v2)

import {
  AuditLogEntry,
  ClinicalDraftSnapshot,
  MediaAssetKind,
  MediaAssetRecord,
  QueueStatus,
  StructuredPrescription,
  VisitKind,
} from "@/types/logos";
import { CalculationAuditRecord } from "@/lib/clinical-calculators";

export interface EmrPatientProfile {
  id: string;
  fullName: string;
  phone: string;
  age?: number;
  sex: "male" | "female";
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

/**
 * ملخص آمن للاستقبال (Phase 9.2):
 * يحجب الملاحظات السريرية، التشخيص، الفحص، الوصفات، الحساسية، والأمراض المزمنة عن واجهة الاستقبال.
 */
export interface ReceptionSafePatientSummary {
  id: string;
  fullName: string;
  phone: string;
  age?: number;
  sex: "male" | "female";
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
  schemaVersion: "logos_emr_v1" | "logos_emr_v2";
  exportedAt: string;
  clinicName: string;
  patients: EmrPatientProfile[];
  visits: EmrVisitRecord[];
  auditLogs?: AuditLogEntry[];
  importHistory?: ImportBatchRecord[];
}

const DB_NAME = "logos_clinic_db";
const DB_VERSION = 2;

const STORE_PATIENTS = "patients";
const STORE_VISITS = "visits";
const STORE_MEDIA_ASSETS = "media_assets";
const STORE_DRAFTS = "clinical_drafts";
const STORE_AUDIT_LOGS = "audit_logs";
const STORE_IMPORT_HISTORY = "import_history";

const FALLBACK_KEYS = {
  PATIENTS: "logos_emr_fallback_patients_v1",
  VISITS: "logos_emr_fallback_visits_v1",
  AUDIT_LOGS: "logos_emr_fallback_audit_v2",
  IMPORT_HISTORY: "logos_emr_fallback_imports_v2",
} as const;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function normalizePatientKey(name: string, phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length >= 7) {
    return `pat_ph_${digits.slice(-10)}`;
  }
  const cleanName = (name || "patient")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return `pat_nm_${cleanName}`;
}

function readFallbackList<T>(key: string): T[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackList<T>(key: string, items: T[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // تجاهل في حال امتلاء المساحة أو وضع التصفح الخاص
  }
}

function openEmrDatabase(): Promise<IDBDatabase | null> {
  if (!isBrowser() || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = request.result;
        const oldVersion = event.oldVersion || 0;

        // v1 Stores — الحفاظ الكامل على البيانات القائمة
        if (!db.objectStoreNames.contains(STORE_PATIENTS)) {
          const pStore = db.createObjectStore(STORE_PATIENTS, { keyPath: "id" });
          pStore.createIndex("phone", "phone", { unique: false });
          pStore.createIndex("updatedAt", "updatedAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_VISITS)) {
          const vStore = db.createObjectStore(STORE_VISITS, { keyPath: "id" });
          vStore.createIndex("patientId", "patientId", { unique: false });
          vStore.createIndex("createdAt", "createdAt", { unique: false });
        }

        // v2 Stores — فصل الوسائط والمسودات وسجل التدقيق ومركز الاستيراد
        if (oldVersion < 2) {
          if (!db.objectStoreNames.contains(STORE_MEDIA_ASSETS)) {
            const mStore = db.createObjectStore(STORE_MEDIA_ASSETS, { keyPath: "id" });
            mStore.createIndex("kind", "kind", { unique: false });
            mStore.createIndex("ownerId", "ownerId", { unique: false });
            mStore.createIndex("createdAt", "createdAt", { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
            const dStore = db.createObjectStore(STORE_DRAFTS, { keyPath: "draftKey" });
            dStore.createIndex("patientId", "patientId", { unique: false });
            dStore.createIndex("savedAt", "savedAt", { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_AUDIT_LOGS)) {
            const aStore = db.createObjectStore(STORE_AUDIT_LOGS, { keyPath: "id" });
            aStore.createIndex("action", "action", { unique: false });
            aStore.createIndex("createdAt", "createdAt", { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_IMPORT_HISTORY)) {
            const iStore = db.createObjectStore(STORE_IMPORT_HISTORY, { keyPath: "id" });
            iStore.createIndex("importedAt", "importedAt", { unique: false });
          }
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// ============================================================================
// Patients & Visits CRUD (مع حماية صلاحيات الطبيب والاستقبال)
// ============================================================================

export async function getAllEmrPatients(
  callerRole: "doctor" | "receptionist" = "doctor"
): Promise<EmrPatientProfile[]> {
  if (callerRole !== "doctor") {
    throw new Error("UNAUTHORIZED_CLINICAL_ACCESS: لا يُسمح للاستقبال بالوصول إلى السجل الطبي التفصيلي.");
  }

  const db = await openEmrDatabase();
  if (!db) {
    return readFallbackList<EmrPatientProfile>(FALLBACK_KEYS.PATIENTS).sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    );
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PATIENTS, "readonly");
      const req = tx.objectStore(STORE_PATIENTS).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result)
          ? (req.result as EmrPatientProfile[])
          : [];
        list.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        resolve(list);
      };
      req.onerror = () =>
        resolve(readFallbackList<EmrPatientProfile>(FALLBACK_KEYS.PATIENTS));
    } catch {
      resolve(readFallbackList<EmrPatientProfile>(FALLBACK_KEYS.PATIENTS));
    }
  });
}

export async function getAllEmrVisits(
  callerRole: "doctor" | "receptionist" = "doctor"
): Promise<EmrVisitRecord[]> {
  if (callerRole !== "doctor") {
    throw new Error("UNAUTHORIZED_CLINICAL_ACCESS: لا يُسمح للاستقبال بالوصول إلى تفاصيل الزيارات السريرية.");
  }

  const db = await openEmrDatabase();
  if (!db) {
    return readFallbackList<EmrVisitRecord>(FALLBACK_KEYS.VISITS).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_VISITS, "readonly");
      const req = tx.objectStore(STORE_VISITS).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result)
          ? (req.result as EmrVisitRecord[])
          : [];
        list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        resolve(list);
      };
      req.onerror = () =>
        resolve(readFallbackList<EmrVisitRecord>(FALLBACK_KEYS.VISITS));
    } catch {
      resolve(readFallbackList<EmrVisitRecord>(FALLBACK_KEYS.VISITS));
    }
  });
}

/**
 * واجهة بيانات معقمة مخصصة للاستقبال فقط (خالية تماماً من الملاحظات السريرية والوصفات والحساسية)
 */
export async function getReceptionSafePatients(): Promise<ReceptionSafePatientSummary[]> {
  const patients = await getAllEmrPatients("doctor");
  return patients.map((p) => ({
    id: p.id,
    fullName: p.fullName,
    phone: p.phone,
    age: p.age,
    sex: p.sex,
    visitsCount: p.visitsCount,
    lastVisitAt: p.lastVisitAt,
    createdAt: p.createdAt,
  }));
}

export async function getReceptionSafeVisits(): Promise<ReceptionSafeVisitSummary[]> {
  const visits = await getAllEmrVisits("doctor");
  return visits.map((v) => ({
    id: v.id,
    patientId: v.patientId,
    patientName: v.patientName,
    patientPhone: v.patientPhone,
    specialtyId: v.specialtyId,
    specialtyNameAr: v.specialtyNameAr,
    doctorName: v.doctorName,
    followUpDate: v.followUpDate,
    createdAt: v.createdAt,
  }));
}

export async function getVisitsForPatient(
  patientId: string,
  callerRole: "doctor" | "receptionist" = "doctor"
): Promise<EmrVisitRecord[]> {
  const all = await getAllEmrVisits(callerRole);
  return all.filter((v) => v.patientId === patientId);
}

export async function saveConsultationToEmr(params: {
  patientProfile: Omit<
    EmrPatientProfile,
    "id" | "visitsCount" | "lastVisitAt" | "createdAt" | "updatedAt"
  >;
  visit: Omit<EmrVisitRecord, "id" | "patientId" | "createdAt">;
  callerRole?: "doctor" | "receptionist";
}): Promise<{ patient: EmrPatientProfile; visit: EmrVisitRecord }> {
  if (params.callerRole && params.callerRole !== "doctor") {
    throw new Error("UNAUTHORIZED_CLINICAL_WRITE: حفظ الاستشارة الطبية محصور بالطبيب فقط.");
  }

  const nowIso = new Date().toISOString();
  const patientId = normalizePatientKey(
    params.patientProfile.fullName,
    params.patientProfile.phone
  );

  const existingPatients = await getAllEmrPatients("doctor");
  const existing = existingPatients.find((p) => p.id === patientId);

  const patient: EmrPatientProfile = {
    ...params.patientProfile,
    id: patientId,
    visitsCount: (existing?.visitsCount || 0) + 1,
    lastVisitAt: nowIso,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const visit: EmrVisitRecord = {
    ...params.visit,
    id: `emr_vis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    patientId,
    createdAt: nowIso,
  };

  // تحديث نسخة الاحتياط المحلية دائماً (بيانات نصية مدمجة فقط بدون صور)
  const nextPatients = [
    patient,
    ...existingPatients.filter((p) => p.id !== patientId),
  ];
  writeFallbackList(FALLBACK_KEYS.PATIENTS, nextPatients);

  const existingVisits = await getAllEmrVisits("doctor");
  const nextVisits = [visit, ...existingVisits];
  writeFallbackList(FALLBACK_KEYS.VISITS, nextVisits);

  // الحفظ في IndexedDB
  const db = await openEmrDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_PATIENTS, STORE_VISITS], "readwrite");
        tx.objectStore(STORE_PATIENTS).put(patient);
        tx.objectStore(STORE_VISITS).put(visit);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return { patient, visit };
}

/**
 * تسجيل مريض جديد من مكتب الاستقبال بدون إنشاء سجل سريري أو وصفة
 */
export async function registerBasicPatientFromReception(params: {
  fullName: string;
  phone: string;
  age?: number;
  sex: "male" | "female";
}): Promise<ReceptionSafePatientSummary> {
  const nowIso = new Date().toISOString();
  const patientId = normalizePatientKey(params.fullName, params.phone);
  const existingPatients = await getAllEmrPatients("doctor");
  const existing = existingPatients.find((p) => p.id === patientId);

  const patient: EmrPatientProfile = {
    id: patientId,
    fullName: params.fullName.trim(),
    phone: params.phone.trim(),
    age: params.age ?? existing?.age,
    sex: params.sex || existing?.sex || "male",
    weightKg: existing?.weightKg,
    heightCm: existing?.heightCm,
    bloodType: existing?.bloodType,
    allergies: existing?.allergies || "",
    chronicConditions: existing?.chronicConditions || "",
    lastSbp: existing?.lastSbp,
    lastDbp: existing?.lastDbp,
    lastHr: existing?.lastHr,
    lastCreatinine: existing?.lastCreatinine,
    lastHba1c: existing?.lastHba1c,
    lmpDate: existing?.lmpDate,
    visitsCount: existing?.visitsCount || 0,
    lastVisitAt: existing?.lastVisitAt || nowIso,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const nextPatients = [
    patient,
    ...existingPatients.filter((p) => p.id !== patientId),
  ];
  writeFallbackList(FALLBACK_KEYS.PATIENTS, nextPatients);

  const db = await openEmrDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_PATIENTS, "readwrite");
        tx.objectStore(STORE_PATIENTS).put(patient);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return {
    id: patient.id,
    fullName: patient.fullName,
    phone: patient.phone,
    age: patient.age,
    sex: patient.sex,
    visitsCount: patient.visitsCount,
    lastVisitAt: patient.lastVisitAt,
    createdAt: patient.createdAt,
  };
}

// ============================================================================
// Media Assets Store (IndexedDB Only — منع تضخم localStorage بالصور واللقطات)
// ============================================================================

export async function saveMediaAsset(
  asset: Omit<MediaAssetRecord, "createdAt" | "updatedAt"> & {
    createdAt?: string;
    updatedAt?: string;
  }
): Promise<MediaAssetRecord> {
  const nowIso = new Date().toISOString();
  const record: MediaAssetRecord = {
    ...asset,
    createdAt: asset.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const db = await openEmrDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_MEDIA_ASSETS, "readwrite");
        tx.objectStore(STORE_MEDIA_ASSETS).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return record;
}

export async function getMediaAsset(id: string): Promise<MediaAssetRecord | null> {
  if (!id) return null;
  const db = await openEmrDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_MEDIA_ASSETS, "readonly");
      const req = tx.objectStore(STORE_MEDIA_ASSETS).get(id);
      req.onsuccess = () => resolve((req.result as MediaAssetRecord) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getMediaAssetsByOwner(
  ownerId: string,
  kind?: MediaAssetKind
): Promise<MediaAssetRecord[]> {
  const db = await openEmrDatabase();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_MEDIA_ASSETS, "readonly");
      const index = tx.objectStore(STORE_MEDIA_ASSETS).index("ownerId");
      const req = index.getAll(ownerId);
      req.onsuccess = () => {
        const list = Array.isArray(req.result)
          ? (req.result as MediaAssetRecord[])
          : [];
        const filtered = kind ? list.filter((item) => item.kind === kind) : list;
        filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        resolve(filtered);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteMediaAsset(id: string): Promise<void> {
  if (!id) return;
  const db = await openEmrDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_MEDIA_ASSETS, "readwrite");
      tx.objectStore(STORE_MEDIA_ASSETS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ============================================================================
// Clinical Draft Auto-Save (IndexedDB)
// ============================================================================

export async function saveClinicalDraft(
  snapshot: Omit<ClinicalDraftSnapshot, "savedAt">
): Promise<ClinicalDraftSnapshot> {
  const full: ClinicalDraftSnapshot = {
    ...snapshot,
    savedAt: new Date().toISOString(),
  };

  const db = await openEmrDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_DRAFTS, "readwrite");
        tx.objectStore(STORE_DRAFTS).put(full);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return full;
}

export async function getClinicalDraft(
  draftKey: string
): Promise<ClinicalDraftSnapshot | null> {
  if (!draftKey) return null;
  const db = await openEmrDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readonly");
      const req = tx.objectStore(STORE_DRAFTS).get(draftKey);
      req.onsuccess = () => resolve((req.result as ClinicalDraftSnapshot) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteClinicalDraft(draftKey: string): Promise<void> {
  if (!draftKey) return;
  const db = await openEmrDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readwrite");
      tx.objectStore(STORE_DRAFTS).delete(draftKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ============================================================================
// Audit Logs & Import History / Rollback (Phase 3.1 & 3.2)
// ============================================================================

export async function appendAuditLog(
  entry: Omit<AuditLogEntry, "id" | "createdAt">
): Promise<AuditLogEntry> {
  const full: AuditLogEntry = {
    ...entry,
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };

  const existing = readFallbackList<AuditLogEntry>(FALLBACK_KEYS.AUDIT_LOGS);
  writeFallbackList(FALLBACK_KEYS.AUDIT_LOGS, [full, ...existing].slice(0, 500));

  const db = await openEmrDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_AUDIT_LOGS, "readwrite");
        tx.objectStore(STORE_AUDIT_LOGS).put(full);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return full;
}

export async function getAuditLogs(limit = 200): Promise<AuditLogEntry[]> {
  const db = await openEmrDatabase();
  if (!db) {
    return readFallbackList<AuditLogEntry>(FALLBACK_KEYS.AUDIT_LOGS)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, limit);
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIT_LOGS, "readonly");
      const req = tx.objectStore(STORE_AUDIT_LOGS).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as AuditLogEntry[]) : [];
        list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        resolve(list.slice(0, limit));
      };
      req.onerror = () =>
        resolve(readFallbackList<AuditLogEntry>(FALLBACK_KEYS.AUDIT_LOGS).slice(0, limit));
    } catch {
      resolve(readFallbackList<AuditLogEntry>(FALLBACK_KEYS.AUDIT_LOGS).slice(0, limit));
    }
  });
}

export async function saveImportBatch(batch: ImportBatchRecord): Promise<void> {
  const existing = readFallbackList<ImportBatchRecord>(FALLBACK_KEYS.IMPORT_HISTORY);
  writeFallbackList(FALLBACK_KEYS.IMPORT_HISTORY, [
    batch,
    ...existing.filter((b) => b.id !== batch.id),
  ]);

  const db = await openEmrDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_IMPORT_HISTORY, "readwrite");
        tx.objectStore(STORE_IMPORT_HISTORY).put(batch);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export async function getImportHistory(): Promise<ImportBatchRecord[]> {
  const db = await openEmrDatabase();
  if (!db) {
    return readFallbackList<ImportBatchRecord>(FALLBACK_KEYS.IMPORT_HISTORY).sort(
      (a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt)
    );
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_IMPORT_HISTORY, "readonly");
      const req = tx.objectStore(STORE_IMPORT_HISTORY).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as ImportBatchRecord[]) : [];
        list.sort((a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt));
        resolve(list);
      };
      req.onerror = () =>
        resolve(readFallbackList<ImportBatchRecord>(FALLBACK_KEYS.IMPORT_HISTORY));
    } catch {
      resolve(readFallbackList<ImportBatchRecord>(FALLBACK_KEYS.IMPORT_HISTORY));
    }
  });
}

export async function rollbackImportBatch(
  batchId: string
): Promise<{ removedPatients: number; removedVisits: number }> {
  const history = await getImportHistory();
  const batch = history.find((b) => b.id === batchId);
  if (!batch || batch.rolledBack) {
    return { removedPatients: 0, removedVisits: 0 };
  }

  const pSet = new Set(batch.patientIds);
  const vSet = new Set(batch.visitIds);

  const allPatients = await getAllEmrPatients("doctor");
  const allVisits = await getAllEmrVisits("doctor");

  const keptPatients = allPatients.filter((p) => !pSet.has(p.id));
  const keptVisits = allVisits.filter((v) => !vSet.has(v.id));

  writeFallbackList(FALLBACK_KEYS.PATIENTS, keptPatients);
  writeFallbackList(FALLBACK_KEYS.VISITS, keptVisits);

  const updatedBatch: ImportBatchRecord = {
    ...batch,
    rolledBack: true,
    rolledBackAt: new Date().toISOString(),
  };
  await saveImportBatch(updatedBatch);

  const db = await openEmrDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_PATIENTS, STORE_VISITS], "readwrite");
        const pStore = tx.objectStore(STORE_PATIENTS);
        const vStore = tx.objectStore(STORE_VISITS);
        for (const pid of batch.patientIds) pStore.delete(pid);
        for (const vid of batch.visitIds) vStore.delete(vid);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return {
    removedPatients: allPatients.length - keptPatients.length,
    removedVisits: allVisits.length - keptVisits.length,
  };
}

// ============================================================================
// Backup & Restore (يدعم الإصدارين v1 و v2 بتوافق عكسي كامل)
// ============================================================================

export async function buildEmrBackupBundle(
  clinicName: string
): Promise<EmrBackupBundle> {
  const [patients, visits, auditLogs, importHistory] = await Promise.all([
    getAllEmrPatients("doctor"),
    getAllEmrVisits("doctor"),
    getAuditLogs(500),
    getImportHistory(),
  ]);

  return {
    schemaVersion: "logos_emr_v2",
    exportedAt: new Date().toISOString(),
    clinicName,
    patients,
    visits,
    auditLogs,
    importHistory,
  };
}

export async function restoreEmrBackupBundle(
  rawJson: string
): Promise<{ importedPatients: number; importedVisits: number }> {
  const parsed = JSON.parse(rawJson) as Partial<EmrBackupBundle>;
  if (
    !parsed ||
    (parsed.schemaVersion !== "logos_emr_v1" &&
      parsed.schemaVersion !== "logos_emr_v2") ||
    !Array.isArray(parsed.patients) ||
    !Array.isArray(parsed.visits)
  ) {
    throw new Error("ملف النسخة الاحتياطية غير صالح أو غير متوافق.");
  }

  const existingPatients = await getAllEmrPatients("doctor");
  const existingVisits = await getAllEmrVisits("doctor");

  const patientMap = new Map<string, EmrPatientProfile>();
  for (const p of existingPatients) patientMap.set(p.id, p);
  for (const p of parsed.patients) {
    if (p && typeof p.id === "string" && typeof p.fullName === "string") {
      patientMap.set(p.id, p);
    }
  }

  const visitMap = new Map<string, EmrVisitRecord>();
  for (const v of existingVisits) visitMap.set(v.id, v);
  for (const v of parsed.visits) {
    if (v && typeof v.id === "string" && typeof v.patientId === "string") {
      visitMap.set(v.id, v);
    }
  }

  const mergedPatients = Array.from(patientMap.values());
  const mergedVisits = Array.from(visitMap.values());

  writeFallbackList(FALLBACK_KEYS.PATIENTS, mergedPatients);
  writeFallbackList(FALLBACK_KEYS.VISITS, mergedVisits);

  const db = await openEmrDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_PATIENTS, STORE_VISITS], "readwrite");
        const pStore = tx.objectStore(STORE_PATIENTS);
        const vStore = tx.objectStore(STORE_VISITS);
        for (const p of mergedPatients) pStore.put(p);
        for (const v of mergedVisits) vStore.put(v);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return {
    importedPatients: parsed.patients.length,
    importedVisits: parsed.visits.length,
  };
}
