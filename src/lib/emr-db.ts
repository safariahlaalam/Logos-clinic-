// src/lib/emr-db.ts
import { StructuredPrescription } from "@/types/logos";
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
  visitsCount: number;
  lastVisitAt: string;
  createdAt: string;
  updatedAt: string;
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
}

export interface EmrBackupBundle {
  schemaVersion: "logos_emr_v1";
  exportedAt: string;
  clinicName: string;
  patients: EmrPatientProfile[];
  visits: EmrVisitRecord[];
}

const DB_NAME = "logos_clinic_db";
const DB_VERSION = 1;
const STORE_PATIENTS = "patients";
const STORE_VISITS = "visits";

const FALLBACK_KEYS = {
  PATIENTS: "logos_emr_fallback_patients_v1",
  VISITS: "logos_emr_fallback_visits_v1",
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
    // تجاهل في وضع التصفح الخاص
  }
}

function openEmrDatabase(): Promise<IDBDatabase | null> {
  if (!isBrowser() || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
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
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getAllEmrPatients(): Promise<EmrPatientProfile[]> {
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

export async function getAllEmrVisits(): Promise<EmrVisitRecord[]> {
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

export async function getVisitsForPatient(
  patientId: string
): Promise<EmrVisitRecord[]> {
  const all = await getAllEmrVisits();
  return all.filter((v) => v.patientId === patientId);
}

export async function saveConsultationToEmr(params: {
  patientProfile: Omit<
    EmrPatientProfile,
    "id" | "visitsCount" | "lastVisitAt" | "createdAt" | "updatedAt"
  >;
  visit: Omit<EmrVisitRecord, "id" | "patientId" | "createdAt">;
}): Promise<{ patient: EmrPatientProfile; visit: EmrVisitRecord }> {
  const nowIso = new Date().toISOString();
  const patientId = normalizePatientKey(
    params.patientProfile.fullName,
    params.patientProfile.phone
  );

  const existingPatients = await getAllEmrPatients();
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

  // تحديث نسخة الاحتياط المحلية دائماً
  const nextPatients = [
    patient,
    ...existingPatients.filter((p) => p.id !== patientId),
  ];
  writeFallbackList(FALLBACK_KEYS.PATIENTS, nextPatients);

  const existingVisits = await getAllEmrVisits();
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

export async function buildEmrBackupBundle(
  clinicName: string
): Promise<EmrBackupBundle> {
  const [patients, visits] = await Promise.all([
    getAllEmrPatients(),
    getAllEmrVisits(),
  ]);

  return {
    schemaVersion: "logos_emr_v1",
    exportedAt: new Date().toISOString(),
    clinicName,
    patients,
    visits,
  };
}

export async function restoreEmrBackupBundle(
  rawJson: string
): Promise<{ importedPatients: number; importedVisits: number }> {
  const parsed = JSON.parse(rawJson) as Partial<EmrBackupBundle>;
  if (
    !parsed ||
    parsed.schemaVersion !== "logos_emr_v1" ||
    !Array.isArray(parsed.patients) ||
    !Array.isArray(parsed.visits)
  ) {
    throw new Error("ملف النسخة الاحتياطية غير صالح أو غير متوافق.");
  }

  const existingPatients = await getAllEmrPatients();
  const existingVisits = await getAllEmrVisits();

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
