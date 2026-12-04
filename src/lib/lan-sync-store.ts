import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';

export type ClinicUserRole = 'doctor' | 'secretary';

export interface SyncedPatient {
  id: string;
  patientCode: string; // Prominent unique ID, e.g. LG-2026-0001
  fullName: string;
  phone?: string;
  age?: number;
  gender?: 'male' | 'female';
  allergies: string[];
  visits: Array<Record<string, unknown>>;
  updatedAt: string;
}

export interface SyncedQueueEntry {
  id: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  patientPhone?: string;
  scheduledTime: string;
  delayMinutes: number;
  status: 'waiting' | 'in_room' | 'delayed' | 'done' | 'cancelled';
  feePaidIqd: number;
  updatedAt: string;
}

export interface LanAccessControl {
  doctorPin: string;
  secretaryPin: string;
  secretaryCanAccessDoctorWorkspace: boolean;
}

export interface ClinicLanState {
  version: number;
  lastPatientSequence: number;
  accessControl: LanAccessControl;
  patients: SyncedPatient[];
  queue: SyncedQueueEntry[];
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'clinic-lan-db.json');

// Global emitter preserved across hot reloads in Next.js
const globalForLan = globalThis as unknown as {
  __logosLanEmitter?: EventEmitter;
  __logosLanClients?: Map<string, { role: ClinicUserRole; deviceName: string; lastSeen: number }>;
};

export const lanEmitter = globalForLan.__logosLanEmitter || new EventEmitter();
globalForLan.__logosLanEmitter = lanEmitter;

export const connectedLanClients =
  globalForLan.__logosLanClients || new Map();
globalForLan.__logosLanClients = connectedLanClients;

function defaultLanState(): ClinicLanState {
  return {
    version: 1,
    lastPatientSequence: 1,
    accessControl: {
      doctorPin: process.env.DEFAULT_DOCTOR_PIN || '1234',
      secretaryPin: process.env.DEFAULT_SECRETARY_PIN || '0000',
      secretaryCanAccessDoctorWorkspace: false,
    },
    patients: [
      {
        id: 'pat_demo_1',
        patientCode: `LG-${new Date().getFullYear()}-0001`,
        fullName: 'علي حسين جاسم',
        phone: '07701234567',
        allergies: ['Penicillin'],
        visits: [],
        updatedAt: new Date().toISOString(),
      },
    ],
    queue: [],
    updatedAt: new Date().toISOString(),
  };
}

export function readLanState(): ClinicLanState {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const init = defaultLanState();
      writeLanState(init);
      return init;
    }
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as ClinicLanState;
  } catch {
    return defaultLanState();
  }
}

export function writeLanState(state: ClinicLanState): ClinicLanState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const next: ClinicLanState = {
    ...state,
    version: state.version + 1,
    updatedAt: new Date().toISOString(),
  };
  // Atomic write (temp file + rename) prevents corruption on sudden power loss
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);

  lanEmitter.emit('state-changed', next);
  return next;
}

export function generateNextPatientCode(state: ClinicLanState): {
  code: string;
  nextSequence: number;
} {
  const nextSequence = (state.lastPatientSequence || 0) + 1;
  const year = new Date().getFullYear();
  const padded = String(nextSequence).padStart(4, '0');
  return { code: `LG-${year}-${padded}`, nextSequence };
}

export function checkRolePermission(
  role: ClinicUserRole,
  targetArea: 'doctor' | 'secretary',
  accessControl: LanAccessControl
): boolean {
  if (role === 'doctor') return true; // Doctor can always access both interfaces
  if (targetArea === 'secretary') return true;
  return Boolean(accessControl.secretaryCanAccessDoctorWorkspace);
}
