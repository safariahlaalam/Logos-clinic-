// src/app/api/local-sync/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
  clearServerLanSessionCookie,
  getServerLanSession,
  signedOutSession,
  setServerLanSessionCookie,
  verifyRolePin,
} from '@/lib/lan-auth';
import {
  changeContext,
  isVisitConflictError,
  ClinicalEncounterDraft,
  ClinicExpenseEntry,
  ClinicStaffPayrollRecord,
  lanSyncStore,
  normalizeExpenseInput,
  normalizeStaffInput,
  sanitizeSnapshotForRole,
} from '@/lib/lan-sync-store';
import { normalizePediatricUpdate } from '@/lib/pediatrics/validate';
import { normalizeSignOff } from '@/lib/pediatrics/dosing';
import { isBillingError, normalizeInvoiceInput, normalizePaymentInput } from '@/lib/finance/billing';
import { normalizeCommissionRuleInput, normalizeServiceInput } from '@/lib/finance/price-list';
import { sanitizeImportedPatient, type ImportedPatientInput } from '@/lib/import/normalize';
import { ClinicAccessPolicy, DEFAULT_ACCESS_POLICY, hasClinicPermission } from '@/lib/rbac';
import {
  normalizeAiPreferences,
  normalizeBrandingUpdate,
  normalizeClinicNames,
  normalizeTemplateInput,
  ProfileError,
} from '@/lib/clinic-profile';
import { normalizeDocumentInput, type DocumentInput } from '@/lib/import/documents';
import { DocumentConflictError, getStorageStatus } from '@/lib/persistence/document-store';
import { storageErrorResponse } from '@/lib/persistence/with-stores';
import { isDuplicateChangeError, validChangeId, wasApplied } from '@/lib/sync/changes';
import { validBase } from '@/lib/sync/visit-conflict';
import { APPOINTMENT_STATUSES, AppointmentQueueStatus, PlatformRole } from '@/types/clinic-platform';
import { isBookingRejected, isScheduleError, normalizeSchedule } from '@/lib/scheduling/schedule';
import { isPostponeError, normalizePostponeRequest } from '@/lib/scheduling/postpone';
import {
  isInventoryError,
  normalizeItemInput,
  normalizeMovementInput,
  normalizeReceiveInput,
  normalizeServiceUseInput,
} from '@/lib/inventory/inventory';
import { isRecallError, normalizeContactInput, normalizeFollowUpInput, normalizeRules } from '@/lib/retention/recall';
import { isVisitError, normalizeLabInput, normalizeVisitContent } from '@/lib/clinical/visits';
import { normalizeAcks } from '@/lib/clinical/pre-rx-review';
import { isMemoryError, normalizeMemoryInput } from '@/lib/ai/clinic-memory';
import { isAiActionError, mayDecide, type AiAuditEntry } from '@/lib/ai/actions';
import { noteSyncError } from '@/lib/telemetry/clinic';
import { isCalendarError, type CalendarError, findConflicts } from '@/lib/calendar/calendar';
import { clinicBusyBlocks, personalCalendarsDoc } from '@/lib/calendar/personal-store';
import { addDays } from '@/lib/scheduling/schedule';
import { MAX_REPEATS, repeatDates, type RepeatFreq, type SeriesScope } from '@/lib/calendar/board';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The clinic computer's date (YYYY-MM-DD). */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Sliding-window PIN brute-force protection (5 failed attempts / 15 minutes)
const PIN_MAX_ATTEMPTS = 5;
const PIN_WINDOW_MS = 15 * 60 * 1000;
const pinFailureMap = new Map<string, { count: number; resetAt: number }>();

function getClientKey(req: NextRequest, role: string): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  return `${forwarded || realIp || 'local'}:${role}`;
}

function checkPinRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const rec = pinFailureMap.get(key);
  if (!rec || now > rec.resetAt) {
    pinFailureMap.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (rec.count >= PIN_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((rec.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordPinFailure(key: string) {
  const now = Date.now();
  const rec = pinFailureMap.get(key);
  if (!rec || now > rec.resetAt) {
    pinFailureMap.set(key, { count: 1, resetAt: now + PIN_WINDOW_MS });
  } else {
    rec.count += 1;
    pinFailureMap.set(key, rec);
  }
}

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
        patientId?: string;
        durationMinutes?: number;
        practitioner?: string;
      };
    }
  | { action: 'edit_appointment'; expectedVersion?: number; payload: unknown }
  | { action: 'reorder_queue'; expectedVersion?: number; payload: unknown }
  | { action: 'repeat_appointment'; expectedVersion?: number; payload: unknown }
  | { action: 'check_appointment_conflicts'; expectedVersion?: number; payload: unknown }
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
      /** Version of the notes the editor started from; null when it started empty. */
      baseUpdatedAt?: string | null;
      /** The doctor chose to keep their version over a newer one. */
      force?: boolean;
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
    }
  | { action: 'add_expense'; expectedVersion?: number; payload: unknown }
  | { action: 'delete_expense'; expectedVersion?: number; payload: { id: string } }
  | { action: 'upsert_staff'; expectedVersion?: number; payload: unknown }
  | { action: 'delete_staff'; expectedVersion?: number; payload: { id: string } }
  | { action: 'update_patient_pediatrics'; expectedVersion?: number; payload: unknown }
  | {
      action: 'import_patients';
      expectedVersion?: number;
      payload: {
        batchId?: unknown;
        fileName?: unknown;
        sourceFormat?: unknown;
        patients?: unknown;
        duplicateMode?: unknown;
        codeMode?: unknown;
        whatsappConsent?: unknown;
      };
    }
  | { action: 'undo_patient_import'; expectedVersion?: number; payload: { batchId?: unknown } }
  | { action: 'create_invoice'; expectedVersion?: number; payload: unknown }
  | { action: 'record_payment'; expectedVersion?: number; payload: unknown }
  | { action: 'void_invoice'; expectedVersion?: number; payload: { invoiceId?: unknown; reason?: unknown } }
  | { action: 'upsert_service'; expectedVersion?: number; payload: unknown }
  | { action: 'upsert_commission_rule'; expectedVersion?: number; payload: unknown }
  | { action: 'update_branding'; expectedVersion?: number; payload: unknown }
  | { action: 'update_schedule'; expectedVersion?: number; payload: unknown }
  | { action: 'apply_postponement'; expectedVersion?: number; payload: unknown }
  | { action: 'undo_postponement'; expectedVersion?: number; payload: unknown }
  | { action: 'upsert_inventory_item'; expectedVersion?: number; payload: unknown }
  | { action: 'receive_stock'; expectedVersion?: number; payload: unknown }
  | { action: 'record_inventory_movement'; expectedVersion?: number; payload: unknown }
  | { action: 'set_service_item_use'; expectedVersion?: number; payload: unknown }
  | { action: 'set_recall_rules'; expectedVersion?: number; payload: unknown }
  | { action: 'set_follow_up'; expectedVersion?: number; payload: unknown }
  | { action: 'sign_visit'; expectedVersion?: number; payload: unknown }
  | { action: 'amend_visit'; expectedVersion?: number; payload: unknown }
  | { action: 'add_lab_result'; expectedVersion?: number; payload: unknown }
  | { action: 'void_lab_result'; expectedVersion?: number; payload: unknown }
  | { action: 'sign_off_dose_entry'; expectedVersion?: number; payload: unknown }
  | { action: 'withdraw_dose_sign_off'; expectedVersion?: number; payload: unknown }
  | { action: 'record_recall_contact'; expectedVersion?: number; payload: unknown }
  | { action: 'allow_recall_contact'; expectedVersion?: number; payload: { patientId?: unknown } }
  | { action: 'update_ai_preferences'; expectedVersion?: number; payload: unknown }
  | { action: 'add_clinic_memory'; expectedVersion?: number; payload: unknown }
  | { action: 'remove_clinic_memory'; expectedVersion?: number; payload: { id?: unknown } }
  | { action: 'decide_ai_action'; expectedVersion?: number; payload: { id?: unknown; decision?: unknown } }
  | { action: 'upsert_clinical_template'; expectedVersion?: number; payload: unknown }
  | { action: 'delete_clinical_template'; expectedVersion?: number; payload: { id?: unknown } }
  | { action: 'import_documents'; expectedVersion?: number; payload: { batchId?: unknown; documents?: unknown } }
  | { action: 'undo_document_import'; expectedVersion?: number; payload: { batchId?: unknown } }
  | {
      action: 'import_finance';
      expectedVersion?: number;
      payload: { expenses?: unknown[]; staff?: unknown[] };
    };

const FINANCE_ACTIONS = new Set([
  'add_expense',
  'delete_expense',
  'upsert_staff',
  'delete_staff',
  'import_finance',
]);
const MAX_IMPORT_RECORDS = 5000;
/** Patients per import request; the client sends large files in chunks of this size. */
const MAX_PATIENT_IMPORT_CHUNK = 1000;
/** Document index entries per request. */
const MAX_DOCUMENT_IMPORT_CHUNK = 500;
const POLICY_KEYS = Object.keys(DEFAULT_ACCESS_POLICY) as Array<keyof ClinicAccessPolicy>;
const isProfileError = (e: unknown): e is Error => e instanceof Error && (e.name === 'ProfileError' || e.name === 'DocumentParseError' || e instanceof ProfileError);


export async function GET() {
  const session = await getServerLanSession();
  let snapshot;
  try {
    snapshot = await lanSyncStore.refresh();
  } catch (err) {
    const mapped = storageErrorResponse(err);
    if (mapped) return mapped;
    const message = err instanceof Error ? err.message : 'Storage unavailable';
    noteSyncError();
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    session,
    snapshot: sanitizeSnapshotForRole(session.role, snapshot),
    storage: getStorageStatus(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as SyncMutationBody | null;
    if (!body || typeof body !== 'object' || !('action' in body)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const currentSession = await getServerLanSession();
    const currentSnapshot = await lanSyncStore.refresh();

    // 1. Role Authentication / Switch with Brute-Force Protection
    if (body.action === 'switch_role') {
      const allowedRoles: PlatformRole[] = ['doctor', 'secretary', 'admin'];
      if (!allowedRoles.includes(body.role)) {
        return NextResponse.json(
          { ok: false, error: 'Invalid role selected.' },
          { status: 400 }
        );
      }

      const clientKey = getClientKey(req, body.role);
      const limitCheck = checkPinRateLimit(clientKey);
      if (!limitCheck.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: `Too many failed PIN attempts. Retry after ${limitCheck.retryAfterSec}s.`,
          },
          {
            status: 429,
            headers: { 'Retry-After': String(limitCheck.retryAfterSec) },
          }
        );
      }

      if (!verifyRolePin(body.role, String(body.pin || ''))) {
        recordPinFailure(clientKey);
        return NextResponse.json(
          { ok: false, error: 'Invalid PIN for selected role.' },
          { status: 401 }
        );
      }

      pinFailureMap.delete(clientKey);

      const defaultNames: Record<PlatformRole, string> = {
        doctor: 'Clinic Physician',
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
        snapshot: sanitizeSnapshotForRole(updatedSession.role, currentSnapshot),
      });
    }

    if ((body.action as string) === 'sign_out') {
      await clearServerLanSessionCookie();
      const after = signedOutSession();
      return NextResponse.json({ ok: true, session: after, snapshot: sanitizeSnapshotForRole(after.role, currentSnapshot) });
    }

    // Changes saved offline are replayed only for the person who saved them.
    const extra = body as unknown as { changeId?: unknown; queuedBy?: unknown };
    if (typeof extra.queuedBy === 'string' && extra.queuedBy !== currentSession.userId) {
      return NextResponse.json(
        { ok: false, code: 'AUTHOR_CHANGED', error: 'This change was saved by another person; it waits for them to sign in.' },
        { status: 409 }
      );
    }
    // A change already applied (its first answer was lost, or it was replayed twice) is not applied again.
    const changeId = validChangeId(extra.changeId);
    if (changeId) {
      if (wasApplied(currentSnapshot.appliedChanges, changeId)) {
        return NextResponse.json({ ok: true, duplicate: true, session: currentSession, snapshot: sanitizeSnapshotForRole(currentSession.role, currentSnapshot) });
      }
      changeContext.enterWith({ id: changeId, action: String(body.action).slice(0, 60), by: currentSession.userId, req: globalThis.crypto.randomUUID() });
    }

    // 2. Optimistic Concurrency Check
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
          snapshot: sanitizeSnapshotForRole(currentSession.role, currentSnapshot),
        },
        { status: 409 }
      );
    }

    // 3. RBAC-Enforced Mutations
    if (body.action === 'apply_postponement' || body.action === 'undo_postponement') {
      if (!hasClinicPermission(currentSession.role, 'postpone_appointments', currentSnapshot.accessPolicy)) {
        return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'You cannot postpone appointments.' }, { status: 403 });
      }
      const by = (currentSession.displayName || currentSession.userId || currentSession.role).slice(0, 80);
      try {
        if (body.action === 'apply_postponement') {
          const req = normalizePostponeRequest(body.payload);
          const r = await lanSyncStore.transaction(() => lanSyncStore.applyPostponement(req, by));
          return NextResponse.json({
            ok: true,
            session: currentSession,
            snapshot: sanitizeSnapshotForRole(currentSession.role, r.snapshot),
            result: { batchId: r.batch.id, moved: r.batch.moves.length },
          });
        }
        const batchId = String((body.payload as { batchId?: unknown } | undefined)?.batchId ?? '').slice(0, 80);
        const r = await lanSyncStore.transaction(() => lanSyncStore.undoPostponement(batchId));
        return NextResponse.json({
          ok: true,
          session: currentSession,
          snapshot: sanitizeSnapshotForRole(currentSession.role, r.snapshot),
          result: { restored: r.restored.length, skipped: r.skipped.length },
        });
      } catch (err) {
        if (isPostponeError(err)) {
          return NextResponse.json(
            { ok: false, code: err.code, error: err.message, details: err.details },
            { status: err.code === 'STALE_PLAN' ? 409 : 400 }
          );
        }
        throw err;
      }
    }

    if (body.action === 'update_schedule') {
      if (!hasClinicPermission(currentSession.role, 'manage_users_permissions', currentSnapshot.accessPolicy)) {
        return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'Only doctors or admins can change the clinic schedule.' }, { status: 403 });
      }
      let schedule;
      try {
        schedule = normalizeSchedule(body.payload);
      } catch (err) {
        if (isScheduleError(err)) return NextResponse.json({ ok: false, code: 'INVALID_SCHEDULE', error: err.message }, { status: 400 });
        throw err;
      }
      const r = await lanSyncStore.transaction(() => lanSyncStore.updateSchedule(schedule));
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: sanitizeSnapshotForRole(currentSession.role, r.snapshot),
        result: { orphanedIds: r.orphanedIds },
      });
    }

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

      if (
        typeof body.payload.age === 'number' &&
        (!Number.isFinite(body.payload.age) ||
          body.payload.age < 0 ||
          body.payload.age > 130)
      ) {
        return NextResponse.json(
          { ok: false, error: 'Patient age must be between 0 and 130.' },
          { status: 400 }
        );
      }

      if (
        typeof body.payload.feeIqd === 'number' &&
        (!Number.isFinite(body.payload.feeIqd) || body.payload.feeIqd < 0)
      ) {
        return NextResponse.json(
          { ok: false, error: 'Fee must be a non-negative number.' },
          { status: 400 }
        );
      }

      const payload = body.payload;
      let result: ReturnType<typeof lanSyncStore.registerPatientAndBook>;
      try {
        result = await lanSyncStore.transaction(() => lanSyncStore.registerPatientAndBook(payload));
      } catch (err) {
        if (isBookingRejected(err)) {
          // 409: the slot conflicts with the schedule or another booking. The code lets the UI explain why.
          return NextResponse.json(
            { ok: false, code: err.code, closureReason: err.closureReason, error: `Booking not possible: ${err.code}` },
            { status: 409 }
          );
        }
        throw err;
      }
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: sanitizeSnapshotForRole(currentSession.role, result.snapshot),
        patient: result.patient,
        appointment: result.appointment,
      });
    }

    if (body.action === 'reorder_queue' || body.action === 'repeat_appointment') {
      if (!hasClinicPermission(currentSession.role, 'manage_appointments', currentSnapshot.accessPolicy)) {
        return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'You do not have permission to change appointments.' }, { status: 403 });
      }
      const p = (body.payload ?? {}) as Record<string, unknown>;
      try {
        if (body.action === 'reorder_queue') {
          const ids = Array.isArray(p.orderedIds) ? p.orderedIds.filter((x): x is string => typeof x === 'string').slice(0, 500) : [];
          const day = String(p.date ?? '');
          if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return NextResponse.json({ ok: false, code: 'INVALID', error: 'A valid date is required.' }, { status: 400 });
          const snapshot = await lanSyncStore.transaction(() => lanSyncStore.reorderQueue(day, ids));
          return NextResponse.json({ ok: true, session: currentSession, snapshot: sanitizeSnapshotForRole(currentSession.role, snapshot) });
        }
        const freq = ['weekly', 'monthly', 'days'].includes(String(p.freq)) ? (p.freq as RepeatFreq) : 'weekly';
        const interval = Math.min(365, Math.max(1, Math.round(Number(p.interval) || 1)));
        const count = Math.min(MAX_REPEATS, Math.max(1, Math.round(Number(p.count) || 1)));
        const target = currentSnapshot.appointments.find((a) => a.id === p.appointmentId);
        const dates = target ? repeatDates(target.appointmentDate, freq, interval, count) : [];
        const all = await personalCalendarsDoc.refresh();
        const busy = dates.length ? clinicBusyBlocks(all, addDays(dates[0], -1), addDays(dates[dates.length - 1], 1)) : [];
        const result = await lanSyncStore.transaction(() =>
          lanSyncStore.repeatAppointment({ appointmentId: String(p.appointmentId ?? ''), freq, interval, count }, busy)
        );
        return NextResponse.json({
          ok: true,
          session: currentSession,
          snapshot: sanitizeSnapshotForRole(currentSession.role, result.snapshot),
          result: { booked: result.booked, skipped: result.skipped },
        });
      } catch (err) {
        if (isCalendarError(err)) return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.code === 'NOT_FOUND' ? 404 : 400 });
        throw err;
      }
    }

    if (body.action === 'edit_appointment' || body.action === 'check_appointment_conflicts') {
      if (!hasClinicPermission(currentSession.role, 'manage_appointments', currentSnapshot.accessPolicy)) {
        return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'You do not have permission to change appointments.' }, { status: 403 });
      }
      const p = (body.payload ?? {}) as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
      const date = str(p.date);
      // Busy time of doctors around the date (personal events are read on the server only).
      const all = await personalCalendarsDoc.refresh();
      const around = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : localToday();
      const scope: SeriesScope = p.scope === 'following' || p.scope === 'all' ? p.scope : 'one';
      const series = currentSnapshot.appointments.find((a) => a.id === p.appointmentId)?.seriesId;
      const seriesDates = scope !== 'one' && series ? currentSnapshot.appointments.filter((a) => a.seriesId === series).map((a) => a.appointmentDate) : [];
      const shiftDays = 31; // a series may move by days; doctors' time is read a month past both ends
      const first = [around, ...seriesDates].sort()[0];
      const last = [around, ...seriesDates].sort().at(-1)!;
      const busy = clinicBusyBlocks(all, addDays(first, seriesDates.length ? -shiftDays : -1), addDays(last, seriesDates.length ? shiftDays : 1));
      if (body.action === 'check_appointment_conflicts') {
        const time = str(p.time);
        if (!date || !time) return NextResponse.json({ ok: false, error: 'date and time are required.' }, { status: 400 });
        const conflicts = findConflicts({
          appointments: currentSnapshot.appointments,
          busy,
          date,
          time,
          durationMinutes: Math.min(480, Math.max(5, Math.round(Number(p.durationMinutes) || 15))),
          practitioner: str(p.practitioner),
          excludeId: str(p.appointmentId),
          schedule: currentSnapshot.schedule,
        });
        return NextResponse.json({ ok: true, conflicts });
      }
      const visitKinds = ['consultation', 'follow_up', 'lab_radiology_only', 'procedure'];
      try {
        const pr = p.priority as { channel?: unknown; note?: unknown } | null | undefined;
        const result = await lanSyncStore.transaction(() =>
          lanSyncStore.editSeries(
            {
              appointmentId: String(p.appointmentId ?? ''),
              date,
              time: str(p.time),
              durationMinutes: p.durationMinutes === undefined ? undefined : Number(p.durationMinutes),
              practitioner: str(p.practitioner),
              visitKind: visitKinds.includes(String(p.visitKind)) ? (p.visitKind as 'consultation') : undefined,
              notes: str(p.notes),
              confirmed: typeof p.confirmed === 'boolean' ? p.confirmed : undefined,
              priority:
                pr === null
                  ? null
                  : pr && ['whatsapp', 'phone', 'desk'].includes(String(pr.channel))
                    ? { channel: pr.channel as 'whatsapp' | 'phone' | 'desk', note: str(pr.note) }
                    : undefined,
              acceptConflicts: p.acceptConflicts === true,
            },
            scope,
            busy
          )
        );
        return NextResponse.json({
          ok: true,
          session: currentSession,
          snapshot: sanitizeSnapshotForRole(currentSession.role, result.snapshot),
          appointment: result.appointment,
          conflicts: result.conflicts,
        });
      } catch (err) {
        if (isBookingRejected(err)) {
          return NextResponse.json({ ok: false, code: err.code, closureReason: err.closureReason, error: `Not possible: ${err.code}` }, { status: 409 });
        }
        if (isCalendarError(err)) {
          const status = err.code === 'NOT_FOUND' ? 404 : err.code === 'CONFLICT' ? 409 : 400;
          return NextResponse.json(
            { ok: false, code: err.code, error: err.message, conflicts: (err as CalendarError & { conflicts?: unknown }).conflicts },
            { status }
          );
        }
        throw err;
      }
    }

    if (body.action === 'update_appointment_status') {
      const requiredPerm =
        body.payload?.status === 'postponed'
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

      if (!body.payload?.appointmentId) {
        return NextResponse.json(
          { ok: false, error: 'appointmentId is required.' },
          { status: 400 }
        );
      }

      if (!APPOINTMENT_STATUSES.includes(body.payload.status)) {
        return NextResponse.json({ ok: false, error: 'Unknown appointment status.' }, { status: 400 });
      }

      const payload = body.payload;
      const updated = await lanSyncStore.transaction(() =>
        lanSyncStore.updateAppointmentStatus(payload)
      );
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: sanitizeSnapshotForRole(currentSession.role, updated),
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

      const payload = body.payload;
      const updated = await lanSyncStore.transaction(() =>
        lanSyncStore.saveEncounterDraft(payload, validBase(body.baseUpdatedAt), body.force === true)
      );
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: sanitizeSnapshotForRole(currentSession.role, updated),
      });
    }

    if (body.action === 'update_patient_pediatrics') {
      if (
        !hasClinicPermission(
          currentSession.role,
          'write_clinical_records',
          currentSnapshot.accessPolicy
        )
      ) {
        return NextResponse.json(
          { ok: false, error: 'Only authorized doctors can update growth and development records.' },
          { status: 403 }
        );
      }
      let input;
      try {
        input = normalizePediatricUpdate(body.payload, currentSession.displayName || currentSession.role);
      } catch (err) {
        return NextResponse.json(
          { ok: false, error: err instanceof Error ? err.message : 'Invalid pediatric data.' },
          { status: 400 }
        );
      }
      if (!currentSnapshot.patients.some((p) => p.id === input.patientId)) {
        return NextResponse.json({ ok: false, error: 'Patient not found.' }, { status: 404 });
      }
      const updated = await lanSyncStore.transaction(() =>
        lanSyncStore.updatePatientPediatrics(input)
      );
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: sanitizeSnapshotForRole(currentSession.role, updated),
      });
    }

    if (body.action === 'import_patients' || body.action === 'undo_patient_import') {
      if (!hasClinicPermission(currentSession.role, 'write_clinical_records', currentSnapshot.accessPolicy)) {
        return NextResponse.json(
          { ok: false, error: 'Only authorized doctors can import or undo patient imports.' },
          { status: 403 }
        );
      }
      const batchId = typeof body.payload?.batchId === 'string' ? body.payload.batchId.trim() : '';
      if (!/^imp-[a-z0-9-]{6,60}$/.test(batchId)) {
        return NextResponse.json({ ok: false, error: 'Invalid import batch id.' }, { status: 400 });
      }
      try {
        if (body.action === 'undo_patient_import') {
          const { snapshot, result } = await lanSyncStore.transaction(() => lanSyncStore.undoPatientImport(batchId));
          return NextResponse.json({ ok: true, session: currentSession, result, snapshot: sanitizeSnapshotForRole(currentSession.role, snapshot) });
        }
        const p = body.payload;
        const rawPatients = Array.isArray(p.patients) ? p.patients : null;
        if (!rawPatients || rawPatients.length === 0 || rawPatients.length > MAX_PATIENT_IMPORT_CHUNK) {
          return NextResponse.json(
            { ok: false, error: `Send between 1 and ${MAX_PATIENT_IMPORT_CHUNK} patients per request.` },
            { status: 400 }
          );
        }
        const patients: ImportedPatientInput[] = [];
        let rejected = 0;
        for (const r of rawPatients) {
          try {
            patients.push(sanitizeImportedPatient(r));
          } catch {
            rejected++;
          }
        }
        const { snapshot, created, merged, skipped } = await lanSyncStore.transaction(() =>
          lanSyncStore.importPatients({
            batchId,
            fileName: typeof p.fileName === 'string' && p.fileName.trim() ? p.fileName.trim() : 'file',
            sourceFormat: typeof p.sourceFormat === 'string' ? p.sourceFormat : '',
            by: currentSession.displayName || currentSession.role,
            patients,
            duplicateMode: p.duplicateMode === 'merge' ? 'merge' : 'skip',
            codeMode: p.codeMode === 'legacy' ? 'legacy' : 'new',
            whatsappConsent: p.whatsappConsent === true,
          })
        );
        return NextResponse.json({
          ok: true,
          session: currentSession,
          result: { created, merged, skipped, rejected },
          snapshot: sanitizeSnapshotForRole(currentSession.role, snapshot),
        });
      } catch (err) {
        if (storageErrorResponse(err)) throw err;
        return NextResponse.json(
          { ok: false, error: err instanceof Error ? err.message : 'Import failed.' },
          { status: 400 }
        );
      }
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

      // Only known fields: bounded names, a simple specialty id and the known policy switches.
      const raw = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
      let payload: Parameters<typeof lanSyncStore.updateClinicSettings>[0];
      try {
        payload = { ...normalizeClinicNames(raw) };
      } catch (err) {
        return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 400 });
      }
      if ('specialty' in raw) {
        const specialty = String(raw.specialty ?? '').trim();
        if (!/^[a-z][a-z0-9_]{1,40}$/.test(specialty)) {
          return NextResponse.json({ ok: false, error: 'Invalid specialty.' }, { status: 400 });
        }
        payload.specialty = specialty;
      }
      if (raw.accessPolicy && typeof raw.accessPolicy === 'object') {
        const ap = raw.accessPolicy as Record<string, unknown>;
        const policy: Partial<ClinicAccessPolicy> = {};
        for (const k of POLICY_KEYS) if (typeof ap[k] === 'boolean') policy[k] = ap[k] as boolean;
        payload.accessPolicy = policy;
      }
      const updated = await lanSyncStore.transaction(() =>
        lanSyncStore.updateClinicSettings(payload)
      );
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: sanitizeSnapshotForRole(currentSession.role, updated),
      });
    }

    if (
      body.action === 'update_branding' ||
      body.action === 'update_ai_preferences' ||
      body.action === 'upsert_clinical_template' ||
      body.action === 'delete_clinical_template' ||
      body.action === 'import_documents' ||
      body.action === 'undo_document_import'
    ) {
      const policy = currentSnapshot.accessPolicy;
      const settingsAction = body.action === 'update_branding' || body.action === 'update_ai_preferences';
      const permission = settingsAction ? 'manage_users_permissions' : 'write_clinical_records';
      if (!hasClinicPermission(currentSession.role, permission, policy)) {
        return NextResponse.json(
          { ok: false, code: 'FORBIDDEN', error: settingsAction ? 'Only doctors or admins can change clinic settings.' : 'Only authorized doctors can change clinical templates or documents.' },
          { status: 403 }
        );
      }
      const by = (currentSession.displayName || currentSession.userId || currentSession.role).slice(0, 80);
      const respond = (snapshot: ReturnType<typeof lanSyncStore.getSnapshot>, result?: unknown) =>
        NextResponse.json({ ok: true, session: currentSession, snapshot: sanitizeSnapshotForRole(currentSession.role, snapshot), result });
      try {
        if (body.action === 'update_branding') {
          const raw = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
          const names = normalizeClinicNames(raw);
          const branding = normalizeBrandingUpdate(raw.branding ?? {}, currentSnapshot.branding);
          return respond(await lanSyncStore.transaction(() => lanSyncStore.updateBranding(branding, names)));
        }
        if (body.action === 'update_ai_preferences') {
          const prefs = normalizeAiPreferences(body.payload, currentSnapshot.aiPreferences);
          return respond(await lanSyncStore.transaction(() => lanSyncStore.updateAiPreferences(prefs)));
        }
        if (body.action === 'upsert_clinical_template') {
          const template = normalizeTemplateInput(body.payload);
          return respond(await lanSyncStore.transaction(() => lanSyncStore.upsertClinicalTemplate(template)), { templateId: template.id });
        }
        if (body.action === 'delete_clinical_template') {
          const id = String(body.payload?.id ?? '').trim();
          if (!id) return NextResponse.json({ ok: false, error: 'id is required.' }, { status: 400 });
          return respond(await lanSyncStore.transaction(() => lanSyncStore.deleteClinicalTemplate(id)));
        }
        const batchId = typeof body.payload?.batchId === 'string' ? body.payload.batchId.trim() : '';
        if (!/^docimp-[a-z0-9-]{6,60}$/.test(batchId)) {
          return NextResponse.json({ ok: false, error: 'Invalid import batch id.' }, { status: 400 });
        }
        if (body.action === 'undo_document_import') {
          const r = await lanSyncStore.transaction(() => lanSyncStore.undoDocumentImport(batchId));
          return respond(r.snapshot, { removed: r.removed });
        }
        const rawDocs = Array.isArray(body.payload?.documents) ? body.payload.documents : null;
        if (!rawDocs || rawDocs.length === 0 || rawDocs.length > MAX_DOCUMENT_IMPORT_CHUNK) {
          return NextResponse.json({ ok: false, error: `Send between 1 and ${MAX_DOCUMENT_IMPORT_CHUNK} documents per request.` }, { status: 400 });
        }
        const documents: DocumentInput[] = rawDocs.map(normalizeDocumentInput);
        const r = await lanSyncStore.transaction(() => lanSyncStore.importDocuments({ batchId, by, documents }));
        return respond(r.snapshot, { added: r.added, duplicates: r.duplicates });
      } catch (err) {
        if (isProfileError(err)) return NextResponse.json({ ok: false, code: 'INVALID_INPUT', error: err.message }, { status: 400 });
        throw err;
      }
    }

    if (
      body.action === 'create_invoice' ||
      body.action === 'record_payment' ||
      body.action === 'void_invoice' ||
      body.action === 'upsert_service' ||
      body.action === 'upsert_commission_rule'
    ) {
      const policy = currentSnapshot.accessPolicy;
      const canFinance = hasClinicPermission(currentSession.role, 'manage_finances', policy);
      const canBill = canFinance || hasClinicPermission(currentSession.role, 'manage_appointments', policy);
      const by = (currentSession.displayName || currentSession.userId || currentSession.role).slice(0, 80);
      const respond = (snapshot: ReturnType<typeof lanSyncStore.getSnapshot>, result: unknown) =>
        NextResponse.json({ ok: true, session: currentSession, snapshot: sanitizeSnapshotForRole(currentSession.role, snapshot), result });
      try {
        if (body.action === 'upsert_service' || body.action === 'upsert_commission_rule') {
          if (!canFinance) {
            return NextResponse.json({ ok: false, error: 'Only doctors or administrators can edit prices and commissions.' }, { status: 403 });
          }
          if (body.action === 'upsert_service') {
            const input = normalizeServiceInput(body.payload);
            return respond(await lanSyncStore.transaction(() => lanSyncStore.upsertService(input)), { serviceId: input.id });
          }
          const input = normalizeCommissionRuleInput(body.payload);
          return respond(await lanSyncStore.transaction(() => lanSyncStore.upsertCommissionRule(input)), { ruleId: input.id });
        }
        if (body.action === 'create_invoice') {
          if (!canBill) return NextResponse.json({ ok: false, error: 'You cannot issue invoices.' }, { status: 403 });
          const input = normalizeInvoiceInput(body.payload);
          const r = await lanSyncStore.transaction(() => lanSyncStore.createInvoice(input, by));
          return respond(r.snapshot, { invoiceId: r.invoice.id, number: r.invoice.number, replayed: r.replayed });
        }
        if (body.action === 'record_payment') {
          const input = normalizePaymentInput(body.payload);
          // Refunds give money back: finance managers only.
          if (input.kind === 'refund' ? !canFinance : !canBill) {
            return NextResponse.json(
              { ok: false, error: input.kind === 'refund' ? 'Only doctors or administrators can refund.' : 'You cannot record payments.' },
              { status: 403 }
            );
          }
          const r = await lanSyncStore.transaction(() => lanSyncStore.recordPayment(input, by));
          return respond(r.snapshot, { paymentId: r.payment.id, number: r.payment.number, replayed: r.replayed });
        }
        if (!canFinance) return NextResponse.json({ ok: false, error: 'Only doctors or administrators can void invoices.' }, { status: 403 });
        const invoiceId = String(body.payload?.invoiceId ?? '').trim();
        const reason = String(body.payload?.reason ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 300);
        if (!invoiceId || reason.length < 3) {
          return NextResponse.json({ ok: false, error: 'Invoice and a reason (3+ characters) are required.' }, { status: 400 });
        }
        return respond(await lanSyncStore.transaction(() => lanSyncStore.voidInvoice({ invoiceId, reason }, by)), { invoiceId });
      } catch (err) {
        if (isBillingError(err)) {
          const status = err.code === 'INVALID_INVOICE' || err.code === 'INVALID_PAYMENT' ? 400 : err.code.endsWith('NOT_FOUND') ? 404 : 409;
          return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status });
        }
        throw err;
      }
    }

    if (
      body.action === 'upsert_inventory_item' ||
      body.action === 'receive_stock' ||
      body.action === 'record_inventory_movement' ||
      body.action === 'set_service_item_use'
    ) {
      const policy = currentSnapshot.accessPolicy;
      const canManage = hasClinicPermission(currentSession.role, 'manage_finances', policy);
      // Reception records patient use and waste; items, deliveries, corrections and service links are managers' work.
      const canUse = canManage || hasClinicPermission(currentSession.role, 'manage_appointments', policy);
      const by = (currentSession.displayName || currentSession.userId || currentSession.role).slice(0, 80);
      const respond = (snapshot: ReturnType<typeof lanSyncStore.getSnapshot>) =>
        NextResponse.json({ ok: true, session: currentSession, snapshot: sanitizeSnapshotForRole(currentSession.role, snapshot) });
      const forbidden = () =>
        NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'You do not have permission for this stock action.' }, { status: 403 });
      try {
        if (body.action === 'record_inventory_movement') {
          const input = normalizeMovementInput(body.payload);
          if (input.kind === 'adjust' ? !canManage : !canUse) return forbidden();
          return respond(await lanSyncStore.transaction(() => lanSyncStore.recordInventoryMovement(input, by)));
        }
        if (!canManage) return forbidden();
        if (body.action === 'upsert_inventory_item') {
          const input = normalizeItemInput(body.payload);
          return respond(await lanSyncStore.transaction(() => lanSyncStore.upsertInventoryItem(input)));
        }
        if (body.action === 'receive_stock') {
          const input = normalizeReceiveInput(body.payload);
          return respond(await lanSyncStore.transaction(() => lanSyncStore.receiveInventory(input, by)));
        }
        const input = normalizeServiceUseInput(body.payload);
        return respond(await lanSyncStore.transaction(() => lanSyncStore.setServiceItemUse(input)));
      } catch (err) {
        if (isInventoryError(err)) {
          const status = err.code === 'INVALID_INVENTORY' ? 400 : err.code === 'NOT_FOUND' ? 404 : 409;
          return NextResponse.json({ ok: false, code: err.code, error: err.message, details: err.details }, { status });
        }
        throw err;
      }
    }

    if (body.action === 'add_clinic_memory' || body.action === 'remove_clinic_memory' || body.action === 'decide_ai_action') {
      const role = currentSession.role;
      if (role !== 'doctor' && role !== 'admin') {
        return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'Only the doctor or the clinic admin manage the clinic AI.' }, { status: 403 });
      }
      const by = (currentSession.displayName || currentSession.userId || role).slice(0, 80);
      const p = (body.payload ?? {}) as Record<string, unknown>;
      const audit = (kind: AiAuditEntry['kind'], name: string, note?: string): AiAuditEntry => ({
        id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(),
        by,
        role,
        agent: 'staff',
        kind,
        name,
        ok: true,
        ...(note ? { note: note.slice(0, 200) } : {}),
      });
      try {
        let snapshot;
        if (body.action === 'add_clinic_memory') {
          const input = normalizeMemoryInput(p, currentSnapshot.patients.map((x) => x.fullName));
          snapshot = await lanSyncStore.transaction(() => lanSyncStore.addClinicMemory(input, by, audit('confirm', 'add_clinic_memory', input.kind)));
        } else if (body.action === 'remove_clinic_memory') {
          const id = String(p.id ?? '').slice(0, 80);
          snapshot = await lanSyncStore.transaction(() => lanSyncStore.removeClinicMemory(id, audit('undo', 'remove_clinic_memory')));
        } else {
          const id = String(p.id ?? '').slice(0, 80);
          const decision = p.decision === 'confirm' || p.decision === 'undo' || p.decision === 'dismiss' ? p.decision : null;
          if (!decision) return NextResponse.json({ ok: false, code: 'INVALID', error: 'Unknown decision.' }, { status: 400 });
          const action = (currentSnapshot.aiActions ?? []).find((a) => a.id === id);
          if (!action) return NextResponse.json({ ok: false, code: 'NOT_FOUND', error: 'This proposal was not found.' }, { status: 404 });
          const can = {
            writeClinical: hasClinicPermission(role, 'write_clinical_records', currentSnapshot.accessPolicy),
            sendWhatsApp: hasClinicPermission(role, 'manage_whatsapp', currentSnapshot.accessPolicy),
          };
          if (decision !== 'dismiss' && !mayDecide(action.payload.kind, role, hasClinicPermission(role, 'manage_finances', currentSnapshot.accessPolicy), can)) {
            return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'Your role may not make this change.' }, { status: 403 });
          }
          snapshot = await lanSyncStore.transaction(() => lanSyncStore.decideAiAction(id, decision, by, audit(decision, action.payload.kind, id)));
        }
        return NextResponse.json({ ok: true, session: currentSession, snapshot: sanitizeSnapshotForRole(role, snapshot) });
      } catch (err) {
        if (isMemoryError(err)) {
          const status = err.code === 'NOT_FOUND' ? 404 : err.code === 'FULL' ? 409 : 400;
          return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status });
        }
        if (isAiActionError(err)) {
          const status = err.code === 'NOT_FOUND' ? 404 : err.code === 'FORBIDDEN' ? 403 : 409;
          return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status });
        }
        throw err;
      }
    }

    if (body.action === 'sign_off_dose_entry' || body.action === 'withdraw_dose_sign_off') {
      const role = currentSession.role;
      // Only a physician account can approve or withdraw a dose table entry.
      if (role !== 'doctor' || !hasClinicPermission(role, 'write_clinical_records', currentSnapshot.accessPolicy)) {
        return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'Only a physician can sign off dose table entries.' }, { status: 403 });
      }
      const by = (currentSession.displayName || currentSession.userId || role).slice(0, 80);
      const p = (body.payload ?? {}) as Record<string, unknown>;
      try {
        const snapshot =
          body.action === 'sign_off_dose_entry'
            ? await (async () => {
                const input = normalizeSignOff(p);
                return lanSyncStore.transaction(() => lanSyncStore.signOffDoseEntry(input, by));
              })()
            : await lanSyncStore.transaction(() =>
                lanSyncStore.withdrawDoseSignOff(String(p.entryId ?? '').slice(0, 80), typeof p.reason === 'string' ? p.reason : '', by)
              );
        return NextResponse.json({ ok: true, session: currentSession, snapshot: sanitizeSnapshotForRole(role, snapshot) });
      } catch (err) {
        if (isVisitError(err)) {
          const status = err.code === 'NOT_FOUND' ? 404 : err.code === 'ALREADY_SIGNED' ? 409 : 400;
          return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status });
        }
        if (err instanceof Error) return NextResponse.json({ ok: false, code: 'INVALID', error: err.message }, { status: 400 });
        throw err;
      }
    }

    if (
      body.action === 'sign_visit' ||
      body.action === 'amend_visit' ||
      body.action === 'add_lab_result' ||
      body.action === 'void_lab_result'
    ) {
      const role = currentSession.role;
      if (!hasClinicPermission(role, 'write_clinical_records', currentSnapshot.accessPolicy)) {
        return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'Only authorized clinicians can sign visits or enter results.' }, { status: 403 });
      }
      const by = (currentSession.displayName || currentSession.userId || role).slice(0, 80);
      const p = (body.payload ?? {}) as Record<string, unknown>;
      const respond = (snapshot: ReturnType<typeof lanSyncStore.getSnapshot>, result?: unknown) =>
        NextResponse.json({ ok: true, session: currentSession, snapshot: sanitizeSnapshotForRole(role, snapshot), ...(result ? { result } : {}) });
      try {
        if (body.action === 'sign_visit') {
          const draft = (p.draft ?? {}) as Record<string, unknown>;
          const content = normalizeVisitContent(draft);
          const patientId = String(draft.patientId ?? '').slice(0, 80);
          const appointmentId = draft.appointmentId ? String(draft.appointmentId).slice(0, 80) : undefined;
          const fu = (p.followUp ?? null) as Record<string, unknown> | null;
          const followUp = fu && fu.dueDate ? normalizeFollowUpInput({ ...fu, patientId }, localToday()) : undefined;
          const { snapshot, visitId } = await lanSyncStore.transaction(() =>
            lanSyncStore.signVisit(
              { patientId, appointmentId, content, followUp, acks: normalizeAcks(p.acks), noKnownAllergiesConfirmed: p.noKnownAllergiesConfirmed === true },
              by
            )
          );
          return respond(snapshot, { visitId });
        }
        if (body.action === 'amend_visit') {
          const content = normalizeVisitContent(p.draft);
          const visitId = String(p.visitId ?? '').slice(0, 80);
          const reason = typeof p.reason === 'string' ? p.reason : '';
          return respond(await lanSyncStore.transaction(() => lanSyncStore.amendSignedVisit({ visitId, content, reason, acks: normalizeAcks(p.acks), noKnownAllergiesConfirmed: p.noKnownAllergiesConfirmed === true }, by)));
        }
        if (body.action === 'add_lab_result') {
          const input = normalizeLabInput(p, localToday());
          return respond(await lanSyncStore.transaction(() => lanSyncStore.addLabResult(input, by)));
        }
        const id = String(p.id ?? '').slice(0, 80);
        const reason = typeof p.reason === 'string' ? p.reason : '';
        return respond(await lanSyncStore.transaction(() => lanSyncStore.voidLabResult(id, reason, by)));
      } catch (err) {
        if (isVisitError(err)) {
          const status = err.code === 'NOT_FOUND' ? 404 : err.code === 'ALREADY_SIGNED' || err.code === 'REVIEW_REQUIRED' ? 409 : 400;
          return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status });
        }
        if (isRecallError(err)) {
          return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: 400 });
        }
        throw err;
      }
    }

    if (
      body.action === 'set_recall_rules' ||
      body.action === 'set_follow_up' ||
      body.action === 'record_recall_contact' ||
      body.action === 'allow_recall_contact'
    ) {
      const policy = currentSnapshot.accessPolicy;
      const role = currentSession.role;
      // Rules are clinic settings (doctor, admin). Follow-ups and recall calls
      // belong to roles that run recall; reception does not.
      const allowed =
        body.action === 'set_recall_rules'
          ? hasClinicPermission(role, 'manage_users_permissions', policy)
          : body.action === 'set_follow_up'
            ? hasClinicPermission(role, 'manage_recall', policy) || hasClinicPermission(role, 'write_clinical_records', policy)
            : hasClinicPermission(role, 'manage_recall', policy);
      if (!allowed) {
        return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'You do not have permission for this recall action.' }, { status: 403 });
      }
      const by = (currentSession.displayName || currentSession.userId || role).slice(0, 80);
      const respond = (snapshot: ReturnType<typeof lanSyncStore.getSnapshot>) =>
        NextResponse.json({ ok: true, session: currentSession, snapshot: sanitizeSnapshotForRole(role, snapshot) });
      try {
        if (body.action === 'set_recall_rules') {
          const rules = normalizeRules(body.payload);
          return respond(await lanSyncStore.transaction(() => lanSyncStore.setRecallRules(rules)));
        }
        if (body.action === 'set_follow_up') {
          const input = normalizeFollowUpInput(body.payload, localToday());
          return respond(await lanSyncStore.transaction(() => lanSyncStore.setPatientFollowUp(input, by)));
        }
        if (body.action === 'record_recall_contact') {
          const input = normalizeContactInput(body.payload);
          return respond(await lanSyncStore.transaction(() => lanSyncStore.recordRecallContact(input, by)));
        }
        const patientId = String(body.payload?.patientId ?? '').slice(0, 80);
        return respond(await lanSyncStore.transaction(() => lanSyncStore.allowRecallContact(patientId)));
      } catch (err) {
        if (isRecallError(err)) {
          return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.code === 'NOT_FOUND' ? 404 : 400 });
        }
        throw err;
      }
    }

    if (FINANCE_ACTIONS.has(body.action)) {
      if (
        !hasClinicPermission(currentSession.role, 'manage_finances', currentSnapshot.accessPolicy)
      ) {
        return NextResponse.json(
          { ok: false, error: 'Only doctors or administrators can change clinic finances.' },
          { status: 403 }
        );
      }

      const respond = (snapshot: ReturnType<typeof lanSyncStore.getSnapshot>, extra = {}) =>
        NextResponse.json({
          ok: true,
          session: currentSession,
          snapshot: sanitizeSnapshotForRole(currentSession.role, snapshot),
          ...extra,
        });

      if (body.action === 'add_expense') {
        const entry = normalizeExpenseInput(body.payload, `exp-${Date.now()}`);
        if (!entry) {
          return NextResponse.json(
            { ok: false, error: 'Expense needs a title, a valid category, a non-negative amount and a date.' },
            { status: 400 }
          );
        }
        return respond(await lanSyncStore.transaction(() => lanSyncStore.addExpense(entry)));
      }

      if (body.action === 'upsert_staff') {
        const record = normalizeStaffInput(body.payload, `staff-${Date.now()}`);
        if (!record) {
          return NextResponse.json(
            { ok: false, error: 'Staff record needs a name, a valid role and a non-negative salary.' },
            { status: 400 }
          );
        }
        return respond(await lanSyncStore.transaction(() => lanSyncStore.upsertStaff(record)));
      }

      if (body.action === 'delete_expense' || body.action === 'delete_staff') {
        const id = String(body.payload?.id || '').trim();
        if (!id) {
          return NextResponse.json({ ok: false, error: 'id is required.' }, { status: 400 });
        }
        const isExpense = body.action === 'delete_expense';
        return respond(
          await lanSyncStore.transaction(() =>
            isExpense ? lanSyncStore.deleteExpense(id) : lanSyncStore.deleteStaff(id)
          )
        );
      }

      if (body.action === 'import_finance') {
        const rawExpenses = Array.isArray(body.payload?.expenses) ? body.payload.expenses : [];
        const rawStaff = Array.isArray(body.payload?.staff) ? body.payload.staff : [];
        if (rawExpenses.length + rawStaff.length > MAX_IMPORT_RECORDS) {
          return NextResponse.json({ ok: false, error: 'Too many records to import.' }, { status: 400 });
        }
        // Invalid records are skipped (and counted) rather than failing the import.
        const expenses = rawExpenses
          .map((e) => normalizeExpenseInput(e))
          .filter((e): e is ClinicExpenseEntry => e !== null);
        const staff = rawStaff
          .map((s) => normalizeStaffInput(s))
          .filter((s): s is ClinicStaffPayrollRecord => s !== null);
        const result = await lanSyncStore.transaction(() =>
          lanSyncStore.importFinanceRecords({ expenses, staff })
        );
        return respond(result.snapshot, {
          importedExpenses: result.importedExpenses,
          importedStaff: result.importedStaff,
          skippedInvalid: rawExpenses.length + rawStaff.length - expenses.length - staff.length,
        });
      }
    }

    return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  } catch (err) {
    if (isDuplicateChangeError(err)) {
      const session = await getServerLanSession();
      const latest = await lanSyncStore.refresh().catch(() => null);
      return NextResponse.json({ ok: true, duplicate: true, session, snapshot: latest ? sanitizeSnapshotForRole(session.role, latest) : undefined });
    }
    if (isVisitConflictError(err)) {
      const session = await getServerLanSession();
      const latest = await lanSyncStore.refresh().catch(() => null);
      return NextResponse.json(
        {
          ok: false,
          code: 'VISIT_CONFLICT',
          error: 'These visit notes were changed on another device since you opened them.',
          current: err.current,
          snapshot: latest ? sanitizeSnapshotForRole(session.role, latest) : undefined,
        },
        { status: 409 }
      );
    }
    if (err instanceof DocumentConflictError) {
      const session = await getServerLanSession();
      const latest = await lanSyncStore.refresh().catch(() => null);
      return NextResponse.json(
        {
          ok: false,
          code: 'VERSION_CONFLICT',
          error: 'Workspace was updated on another terminal. Reloading latest state.',
          snapshot: latest ? sanitizeSnapshotForRole(session.role, latest) : undefined,
        },
        { status: 409 }
      );
    }
    const mapped = storageErrorResponse(err);
    if (mapped) return mapped;
    const message = err instanceof Error ? err.message : 'Internal sync error';
    noteSyncError();
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
