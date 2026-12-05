import { NextRequest, NextResponse } from 'next/server';
import {
  ClinicUserRole,
  checkRolePermission,
  connectedLanClients,
  generateNextPatientCode,
  readLanState,
  writeLanState,
} from '@/lib/lan-sync-store';
import {
  LAN_SESSION_COOKIE,
  createLanSessionToken,
  getAuthenticatedRole,
} from '@/lib/lan-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = readLanState();
  const role = getAuthenticatedRole(req);
  const canViewClinical = checkRolePermission(role, 'doctor', state.accessControl);
  const query = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();

  let patients = state.patients.map((p) => ({
    ...p,
    visits: canViewClinical ? p.visits : [],
  }));

  if (query) {
    patients = patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(query) ||
        (p.patientCode || '').toLowerCase().includes(query) ||
        (p.phone || '').toLowerCase().includes(query)
    );
  }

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
    patients,
    queue: state.queue,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const role = getAuthenticatedRole(req);
    const state = readLanState();

    // 1) Authenticate via PIN and issue signed HttpOnly session cookie
    if (body.action === 'authenticate') {
      const requestedRole: ClinicUserRole =
        body.role === 'doctor' ? 'doctor' : 'secretary';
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

      const token = createLanSessionToken(requestedRole);
      const res = NextResponse.json({
        ok: true,
        role: requestedRole,
        canAccessDoctorWorkspace: checkRolePermission(
          requestedRole,
          'doctor',
          state.accessControl
        ),
      });

      res.cookies.set(LAN_SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 12,
      });

      return res;
    }

    // 2) Clear session cookie
    if (body.action === 'logout') {
      const res = NextResponse.json({ ok: true });
      res.cookies.set(LAN_SESSION_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
      });
      return res;
    }

    // 3) Optimistic concurrency check when client provides expectedVersion
    if (
      typeof body.expectedVersion === 'number' &&
      body.expectedVersion !== state.version
    ) {
      return NextResponse.json(
        {
          ok: false,
          conflict: true,
          currentVersion: state.version,
          error: 'تم تحديث البيانات من جهاز آخر. يرجى تحديث الحالة وإعادة المحاولة.',
        },
        { status: 409 }
      );
    }

    // 4) Doctor-only: toggle secretary authorization to enter Doctor workspace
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

    // 5) Upsert Patient (preserves unique patientCode & reception drug allergies)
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
      const canModifyVisits = checkRolePermission(role, 'doctor', state.accessControl);

      if (existingIdx >= 0) {
        const existing = patients[existingIdx];
        savedPatient = {
          ...existing,
          ...incoming,
          id: existing.id,
          patientCode: existing.patientCode,
          allergies: Array.isArray(incoming.allergies)
            ? incoming.allergies
            : existing.allergies,
          visits: canModifyVisits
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
          age: incoming.age ?? '',
          gender: incoming.gender ?? '',
          allergies: Array.isArray(incoming.allergies) ? incoming.allergies : [],
          visits:
            canModifyVisits && Array.isArray(incoming.visits) ? incoming.visits : [],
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

    // 6) Upsert Queue Entry (prevents duplicate active queue entry for same patientCode)
    if (body.action === 'upsert_queue_entry') {
      const entry = body.entry;
      const exists = state.queue.some((q) => q.id === entry.id);

      if (
        !exists &&
        entry.patientCode &&
        state.queue.some(
          (q) => q.patientCode === entry.patientCode && q.status !== 'done'
        )
      ) {
        return NextResponse.json(
          { ok: false, error: 'هذا المريض موجود مسبقاً في الطابور النشط.' },
          { status: 409 }
        );
      }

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
      return NextResponse.json({
        ok: true,
        version: next.version,
        queue: next.queue,
      });
    }

    // 7) Remove Queue Entry
    if (body.action === 'remove_queue_entry' && body.id) {
      const next = writeLanState({
        ...state,
        queue: state.queue.filter((q) => q.id !== body.id),
      });
      return NextResponse.json({
        ok: true,
        version: next.version,
        queue: next.queue,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'Unsupported action' },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'LAN Sync Error' },
      { status: 500 }
    );
  }
}
