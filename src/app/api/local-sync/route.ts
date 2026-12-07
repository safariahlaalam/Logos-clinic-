// src/app/api/local-sync/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
  getServerLanSession,
  setServerLanSessionCookie,
  verifyRolePin,
} from '@/lib/lan-auth';
import {
  ClinicalEncounterDraft,
  ClinicExpenseEntry,
  ClinicStaffPayrollRecord,
  lanSyncStore,
  normalizeExpenseInput,
  normalizeStaffInput,
  sanitizeSnapshotForRole,
} from '@/lib/lan-sync-store';
import { normalizePediatricUpdate } from '@/lib/pediatrics/validate';
import { isBillingError, normalizeInvoiceInput, normalizePaymentInput } from '@/lib/finance/billing';
import { normalizeCommissionRuleInput, normalizeServiceInput } from '@/lib/finance/price-list';
import { sanitizeImportedPatient, type ImportedPatientInput } from '@/lib/import/normalize';
import { ClinicAccessPolicy, hasClinicPermission } from '@/lib/rbac';
import { DocumentConflictError, getStorageStatus } from '@/lib/persistence/document-store';
import { storageErrorResponse } from '@/lib/persistence/with-stores';
import { AppointmentQueueStatus, PlatformRole } from '@/types/clinic-platform';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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


export async function GET() {
  const session = await getServerLanSession();
  let snapshot;
  try {
    snapshot = await lanSyncStore.refresh();
  } catch (err) {
    const mapped = storageErrorResponse(err);
    if (mapped) return mapped;
    const message = err instanceof Error ? err.message : 'Storage unavailable';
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
      const result = await lanSyncStore.transaction(() =>
        lanSyncStore.registerPatientAndBook(payload)
      );
      return NextResponse.json({
        ok: true,
        session: currentSession,
        snapshot: sanitizeSnapshotForRole(currentSession.role, result.snapshot),
        patient: result.patient,
        appointment: result.appointment,
      });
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
        lanSyncStore.saveEncounterDraft(payload)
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

      const payload = body.payload;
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
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
