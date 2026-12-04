import { NextRequest, NextResponse } from 'next/server';
import {
  ClinicUserRole,
  checkRolePermission,
  connectedLanClients,
  generateNextPatientCode,
  readLanState,
  writeLanState,
} from '@/lib/lan-sync-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getRequestRole(req: NextRequest): ClinicUserRole {
  return req.headers.get('x-clinic-role') === 'doctor' ? 'doctor' : 'secretary';
}

export async function GET(req: NextRequest) {
  const state = readLanState();
  const role = getRequestRole(req);

  // Strip clinical visit details if secretary lacks explicit doctor authorization
  const canViewClinical = checkRolePermission(role, 'doctor', state.accessControl);

  const safePatients = state.patients.map((p) => ({
    ...p,
    visits: canViewClinical ? p.visits : [],
  }));

  return NextResponse.json({
    ok: true,
    version: state.version,
    updatedAt: state.updatedAt,
    permissions: {
      role,
      canAccessDoctorWorkspace: canViewClinical,
      canAccessSecretaryWorkspace: true,
      secretaryCanAccessDoctorWorkspace:
        state.accessControl.secretaryCanAccessDoctorWorkspace,
    },
    connectedDevices: Array.from(connectedLanClients.values()),
    patients: safePatients,
    queue: state.queue,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const role = getRequestRole(req);
    const state = readLanState();

    // 1) Role Login via PIN
    if (body.action === 'authenticate') {
      const requestedRole = body.role as ClinicUserRole;
      const pin = String(body.pin || '').trim();
      const validPin =
        requestedRole === 'doctor'
          ? state.accessControl.doctorPin
          : state.accessControl.secretaryPin;

      if (pin !== validPin) {
        return NextResponse.json(
          { ok: false, error: 'رمز الدخول (PIN) غير صحيح.' },
          { status: 401 }
        );
      }
      return NextResponse.json({
        ok: true,
        role: requestedRole,
        canAccessDoctorWorkspace: checkRolePermission(
          requestedRole,
          'doctor',
          state.accessControl
        ),
      });
    }

    // 2) Doctor-Only: Toggle Secretary Authorization for Doctor Workspace
    if (body.action === 'set_secretary_permission') {
      if (role !== 'doctor') {
        return NextResponse.json(
          { ok: false, error: 'فقط الطبيب يملك صلاحية تعديل أذونات السكرتير.' },
          { status: 403 }
        );
      }
      const next = writeLanState({
        ...state,
        accessControl: {
          ...state.accessControl,
          secretaryCanAccessDoctorWorkspace: Boolean(body.allowDoctorAccess),
        },
      });
      return NextResponse.json({ ok: true, version: next.version });
    }

    // 3) Upsert Patient (deduplicates by patientCode or fullName + phone)
    if (body.action === 'upsert_patient') {
      const incoming = body.patient;
      if (!incoming?.fullName?.trim()) {
        return NextResponse.json(
          { ok: false, error: 'اسم المريض مطلوب.' },
          { status: 400 }
        );
      }

      const existingIdx = state.patients.findIndex(
        (p) =>
          (incoming.id && p.id === incoming.id) ||
          (incoming.patientCode && p.patientCode === incoming.patientCode) ||
          (p.fullName.trim().toLowerCase() === incoming.fullName.trim().toLowerCase() &&
            (p.phone || '') === (incoming.phone || ''))
      );

      let patients = [...state.patients];
      let lastPatientSequence = state.lastPatientSequence;
      let savedPatient;

      if (existingIdx >= 0) {
        const existing = patients[existingIdx];
        savedPatient = {
          ...existing,
          ...incoming,
          id: existing.id,
          patientCode: existing.patientCode,
          // Only allow doctor/authorized user to overwrite clinical visits
          visits: checkRolePermission(role, 'doctor', state.accessControl)
            ? incoming.visits ?? existing.visits
            : existing.visits,
          updatedAt: new Date().toISOString(),
        };
        patients[existingIdx] = savedPatient;
      } else {
        const gen = generateNextPatientCode(state);
        lastPatientSequence = gen.nextSequence;
        savedPatient = {
          id: `pat_${Date.now()}`,
          patientCode: gen.code,
          fullName: incoming.fullName.trim(),
          phone: incoming.phone || '',
          age: incoming.age,
          gender: incoming.gender,
          allergies: Array.isArray(incoming.allergies) ? incoming.allergies : [],
          visits: Array.isArray(incoming.visits) ? incoming.visits : [],
          updatedAt: new Date().toISOString(),
        };
        patients = [savedPatient, ...patients];
      }

      const next = writeLanState({ ...state, lastPatientSequence, patients });
      return NextResponse.json({
        ok: true,
        version: next.version,
        patient: savedPatient,
      });
    }

    // 4) Add / Update Queue Entry (optimistic conflict check)
    if (body.action === 'upsert_queue_entry') {
      const entry = body.entry;
      const exists = state.queue.some((q) => q.id === entry.id);
      const nextQueue = exists
        ? state.queue.map((q) =>
            q.id === entry.id
              ? { ...q, ...entry, updatedAt: new Date().toISOString() }
              : q
          )
        : [
            ...state.queue,
            {
              ...entry,
              id: entry.id || `q_${Date.now()}`,
              delayMinutes: entry.delayMinutes || 0,
              updatedAt: new Date().toISOString(),
            },
          ];

      const next = writeLanState({ ...state, queue: nextQueue });
      return NextResponse.json({ ok: true, version: next.version, queue: next.queue });
    }

    if (body.action === 'remove_queue_entry' && body.id) {
      const next = writeLanState({
        ...state,
        queue: state.queue.filter((q) => q.id !== body.id),
      });
      return NextResponse.json({ ok: true, version: next.version, queue: next.queue });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'LAN Sync Error' },
      { status: 500 }
    );
  }
}
