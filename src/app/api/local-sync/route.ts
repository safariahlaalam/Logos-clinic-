import { NextRequest, NextResponse } from 'next/server';
import {
  getServerLanSession,
  setServerLanSessionCookie,
  verifyRolePin,
} from '@/lib/lan-auth';
import {
  ClinicalEncounterDraft,
  lanSyncStore,
} from '@/lib/lan-sync-store';
import { ClinicAccessPolicy, hasClinicPermission } from '@/lib/rbac';
import { AppointmentQueueStatus, PlatformRole } from '@/types/clinic-platform';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type SyncMutationBody =
  | {
      action: 'switch_role';
      role: PlatformRole;
      pin: string;
      displayName?: string;
    }
  | {
      action: 'register_and_book';
      expectedVersion?: number;
      payload: {
        fullName: string;
        phone: string;
        age?: number;
        gender?: 'male' | 'female';
        allergies?: string[];
        whatsappConsent?: boolean;
        visitKind?: 'consultation' | 'follow_up' | 'lab_radiology_only' | 'procedure';
        feeIqd?: number;
        scheduledTime?: string;
        appointmentDate?: string;
        notes?: string;
      };
    }
  | {
      action: 'update_appointment_status';
      expectedVersion?: number;
      payload: {
        appointmentId: string;
        status: AppointmentQueueStatus;
        delayMinutes?: number;
        postponedTo?: string;
        postponeReason?: string;
        notifyDoctor?: boolean;
      };
    }
  | {
      action: 'save_encounter';
      expectedVersion?: number;
      payload: ClinicalEncounterDraft;
    }
  | {
      action: 'update_settings';
      expectedVersion?: number;
      payload: {
        clinicNameAr?: string;
        clinicNameEn?: string;
        specialty?: string;
        accessPolicy?: Partial<ClinicAccessPolicy>;
      };
    };

export async function GET() {
  const session = await getServerLanSession();
  const snapshot = lanSyncStore.getSnapshot();

  // Redact clinical encounter details if secretary lacks doctor-workspace read permission
  const canReadClinical = hasClinicPermission(
    session.role,
    'read_clinical_records',
    snapshot.accessPolicy
  );

  return NextResponse.json({
    ok: true,
    session,
    snapshot: canReadClinical
      ? snapshot
      : {
          ...snapshot,
          encounters: {},
        },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as SyncMutationBody;
    const currentSession = await getServerLanSession();
    const currentSnapshot = lanSyncStore.getSnapshot();

    // 1. Role Authentication / Switch
    if (body.action === 'switch_role') {
      if (!verifyRolePin(body.role, body.pin || '')) {
        return NextResponse.json(
          { ok: false, error: 'Invalid PIN for selected role.' },
          { status: 401 }
        );
      }

      const defaultNames: Record<PlatformRole, string> = {
        doctor: 'Dr. Ali Al-Mansoor',
        secretary: 'Reception Desk',
        admin: 'Clinic Administrator',
      };

      const updatedSession = await setServerLanSessionCookie({
        userId: `${body.role}-user`,
        clinicId: currentSnapshot.clinicId,
        displayName: body.displayName?.trim() || defaultNames[body.role],
        role: body.role,
      });

      return NextResponse.json({
        ok: true,
        session: updatedSession,
        snapshot: currentSnapshot,
      });
    }

    // 2. Optimistic Concurrency Check (if client sent expectedVersion)
    if (
      'expectedVersion' in body &&
      typeof body.expectedVersion === 'number' &&
      body.expectedVersion !== currentSnapshot.version
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VERSION_CONFLICT',
          error: 'Workspace was updated on another terminal. Reloading latest state.',
          snapshot: currentSnapshot,
        },
        { status: 409 }
      );
    }

    // 3. RBAC-Enforced Mutations
    if (body.action === 'register_and_book') {
      if (
        !hasClinicPermission(
          currentSession.role,
          'manage_appointments',
          currentSnapshot.accessPolicy
        )
      ) {
        return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
      }

      if (!body.payload?.fullName?.trim() || !body.payload?.phone?.trim()) {
        return NextResponse.json(
          { ok: false, error: 'Patient full name and phone are required.' },
          { status: 400 }
        );
      }

      const result = lanSyncStore.registerPatientAndBook(body.payload);
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: result.snapshot,
        patient: result.patient,
        appointment: result.appointment,
      });
    }

    if (body.action === 'update_appointment_status') {
      const requiredPerm =
        body.payload.status === 'postponed'
          ? 'postpone_appointments'
          : 'manage_appointments';

      if (
        !hasClinicPermission(
          currentSession.role,
          requiredPerm,
          currentSnapshot.accessPolicy
        )
      ) {
        return NextResponse.json(
          { ok: false, error: 'You do not have permission for this queue action.' },
          { status: 403 }
        );
      }

      const updated = lanSyncStore.updateAppointmentStatus(body.payload);
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: updated,
      });
    }

    if (body.action === 'save_encounter') {
      if (
        !hasClinicPermission(
          currentSession.role,
          'write_clinical_records',
          currentSnapshot.accessPolicy
        )
      ) {
        return NextResponse.json(
          { ok: false, error: 'Only authorized doctors can save clinical records.' },
          { status: 403 }
        );
      }

      const updated = lanSyncStore.saveEncounterDraft(body.payload);
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: updated,
      });
    }

    if (body.action === 'update_settings') {
      if (
        !hasClinicPermission(
          currentSession.role,
          'manage_users_permissions',
          currentSnapshot.accessPolicy
        )
      ) {
        return NextResponse.json(
          { ok: false, error: 'Only doctors or admins can update clinic permissions.' },
          { status: 403 }
        );
      }

      const updated = lanSyncStore.updateClinicSettings(body.payload);
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: updated,
      });
    }

    return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal sync error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
