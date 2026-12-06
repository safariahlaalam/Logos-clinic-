import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import {
  AppointmentQueueStatus,
  UnifiedAppointment,
  UnifiedPatient,
} from '@/types/clinic-platform';
import { ClinicAccessPolicy, DEFAULT_ACCESS_POLICY } from '@/lib/rbac';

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
}

const DATA_DIR = path.join(process.cwd(), '.logos-data');
const STORE_FILE = path.join(DATA_DIR, 'clinic-sync-store.json');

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
  const today = todayIso();
  const now = new Date().toISOString();

  const p1: UnifiedPatient = {
    id: 'pat-1001',
    patientCode: 'LG-10452',
    clinicId,
    fullName: 'أحمد كريم جاسم',
    phone: '+9647701234567',
    whatsappConsent: true,
    preferredLanguage: 'ar',
    age: 44,
    ageUnit: 'years',
    gender: 'male',
    weightKg: 82,
    bloodGroup: 'O+',
    pregnancyStatus: 'not_applicable',
    renalStatus: 'normal',
    hepaticStatus: 'normal',
    allergies: ['Penicillin'],
    chronicConditions: ['Hypertension'],
    currentMedications: ['Amlodipine 5mg OD'],
    createdAt: now,
    updatedAt: now,
  };

  const p2: UnifiedPatient = {
    id: 'pat-1002',
    patientCode: 'LG-10453',
    clinicId,
    fullName: 'زينب حسين علي',
    phone: '+9647807654321',
    whatsappConsent: true,
    preferredLanguage: 'ar',
    age: 31,
    ageUnit: 'years',
    gender: 'female',
    weightKg: 64,
    bloodGroup: 'A+',
    pregnancyStatus: 'unknown',
    renalStatus: 'normal',
    hepaticStatus: 'normal',
    allergies: [],
    chronicConditions: ['Iron Deficiency Anemia'],
    currentMedications: ['Ferrous Sulfate 200mg'],
    createdAt: now,
    updatedAt: now,
  };

  const p3: UnifiedPatient = {
    id: 'pat-1003',
    patientCode: 'LG-10454',
    clinicId,
    fullName: 'مصطفى سعدون حميد',
    phone: '+9647719988776',
    whatsappConsent: true,
    preferredLanguage: 'ar',
    age: 58,
    ageUnit: 'years',
    gender: 'male',
    weightKg: 90,
    bloodGroup: 'B+',
    pregnancyStatus: 'not_applicable',
    renalStatus: 'mild_impairment',
    hepaticStatus: 'normal',
    allergies: ['Sulfa Drugs'],
    chronicConditions: ['Type 2 Diabetes', 'Dyslipidemia'],
    currentMedications: ['Metformin 850mg BD', 'Atorvastatin 20mg'],
    createdAt: now,
    updatedAt: now,
  };

  const appointments: UnifiedAppointment[] = [
    {
      id: 'apt-2001',
      clinicId,
      patientId: p1.id,
      patientCode: p1.patientCode,
      patientName: p1.fullName,
      patientPhone: p1.phone,
      queueNumber: 1,
      appointmentDate: today,
      scheduledTime: '09:30',
      estimatedTime: '09:30',
      status: 'in_consultation',
      delayMinutes: 0,
      visitKind: 'consultation',
      feeIqd: 25000,
      arrivedAt: now,
      doctorNotifiedAt: now,
      updatedAt: now,
    },
    {
      id: 'apt-2002',
      clinicId,
      patientId: p2.id,
      patientCode: p2.patientCode,
      patientName: p2.fullName,
      patientPhone: p2.phone,
      queueNumber: 2,
      appointmentDate: today,
      scheduledTime: '10:00',
      estimatedTime: '10:00',
      status: 'waiting',
      delayMinutes: 0,
      visitKind: 'follow_up',
      feeIqd: 15000,
      arrivedAt: now,
      updatedAt: now,
    },
    {
      id: 'apt-2003',
      clinicId,
      patientId: p3.id,
      patientCode: p3.patientCode,
      patientName: p3.fullName,
      patientPhone: p3.phone,
      queueNumber: 3,
      appointmentDate: today,
      scheduledTime: '10:30',
      estimatedTime: '10:45',
      status: 'delayed',
      delayMinutes: 15,
      visitKind: 'consultation',
      feeIqd: 25000,
      updatedAt: now,
    },
  ];

  const encounters: Record<string, ClinicalEncounterDraft> = {
    [p1.id]: {
      patientId: p1.id,
      appointmentId: 'apt-2001',
      chiefComplaint: 'صداع متكرر مع ارتفاع طفيف بضغط الدم منذ 3 أيام',
      historyOfPresentIllness:
        'Patient reports occipital morning headaches for 3 days, mild dizziness, no chest pain or visual aura.',
      pastMedicalHistory: 'Hypertension for 4 years, Penicillin allergy (rash).',
      vitals: { bp: '148/92', hr: '78', temp: '36.8', spo2: '98', weightKg: '82' },
      examinationNotes: 'Alert, oriented. Heart S1+S2 regular, no murmur. Chest clear bilaterally.',
      investigations: {
        lab: ['CBC', 'Renal Function Test (Urea/Creatinine)', 'Lipid Profile'],
        radiology: ['ECG 12-Lead'],
        histopathology: [],
        procedures: [],
        notes: 'Fasting morning sample advised.',
      },
      diagnosisPrimary: 'Essential (Primary) Hypertension - Uncontrolled',
      diagnosisIcd10: 'I10',
      differentialDiagnosis: 'Tension headache, Secondary hypertension',
      prescriptionItems: [
        {
          id: 'rx-1',
          drugName: 'Amlodipine 10mg Tab',
          dosage: '10 mg',
          frequency: 'Once daily (morning)',
          duration: '30 days',
          instructions: 'بعد الإفطار مع متابعة قياس الضغط يومياً',
        },
      ],
      referralTo: '',
      referralUrgency: 'routine',
      referralReason: '',
      updatedAt: now,
    },
  };

  return {
    clinicId,
    clinicNameAr: 'عيادة لوغوس التخصصية',
    clinicNameEn: 'LOGOS Specialty Clinic',
    specialty: 'internal_medicine',
    version: 1,
    updatedAt: now,
    accessPolicy: { ...DEFAULT_ACCESS_POLICY },
    patients: [p1, p2, p3],
    appointments,
    encounters,
    activityFeed: [
      {
        id: 'act-init-1',
        type: 'queue',
        messageAr: 'تم إدخال المريض أحمد كريم جاسم (LG-10452) إلى غرفة الطبيب',
        messageEn: 'Patient Ahmed Kareem (LG-10452) entered Doctor Room',
        timestamp: now,
      },
    ],
  };
}

class LanSyncStoreManager {
  private snapshot: ClinicSyncSnapshot;
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
    this.snapshot = this.loadFromDisk();
  }

  private loadFromDisk(): ClinicSyncSnapshot {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as ClinicSyncSnapshot;
        if (parsed && Array.isArray(parsed.patients) && Array.isArray(parsed.appointments)) {
          return {
            ...createInitialSnapshot(parsed.clinicId),
            ...parsed,
            accessPolicy: {
              ...DEFAULT_ACCESS_POLICY,
              ...(parsed.accessPolicy || {}),
            },
          };
        }
      }
    } catch {
      // Fallback safely to seeded store
    }
    const fresh = createInitialSnapshot();
    this.saveToDisk(fresh);
    return fresh;
  }

  private saveToDisk(data: ClinicSyncSnapshot): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tempFile = `${STORE_FILE}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tempFile, STORE_FILE);
    } catch {
      // Keep running in memory if filesystem is read-only (e.g., serverless preview)
    }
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

  private commit(next: ClinicSyncSnapshot): ClinicSyncSnapshot {
    const finalized: ClinicSyncSnapshot = {
      ...next,
      version: this.snapshot.version + 1,
      updatedAt: new Date().toISOString(),
    };
    this.snapshot = finalized;
    this.saveToDisk(finalized);
    this.emitter.emit('update', finalized);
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
