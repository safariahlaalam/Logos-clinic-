import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import {
  PatientGroupTag,
  SchedulableAppointment,
  TemplateLang,
  WhatsAppEventTrigger,
  whatsappReminderStore,
} from '@/lib/whatsapp-reminder-engine';
import { withStores } from '@/lib/persistence/with-stores';
import { whatsappReminderStore as __waStore } from '@/lib/whatsapp-reminder-engine';
import { subscriptionStateStore as __subStore } from '@/lib/subscription/usage-store';
import { superAdminStore as __adminStore } from '@/lib/super-admin-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractLiveAppointmentsFromLanStore(): SchedulableAppointment[] {
  const snap = lanSyncStore.getSnapshot() as unknown as {
    appointments?: Array<Record<string, unknown>>;
    patients?: Array<Record<string, unknown>>;
  };

  const patientsById = new Map<string, Record<string, unknown>>();
  for (const p of snap.patients || []) {
    if (typeof p.id === 'string') patientsById.set(p.id, p);
  }

  return (snap.appointments || []).map((a) => {
    const pat =
      typeof a.patientId === 'string' ? patientsById.get(a.patientId) : undefined;
    return {
      id: String(a.id || ''),
      patientId: a.patientId ? String(a.patientId) : undefined,
      patientName: String(a.patientName || pat?.fullName || 'Patient'),
      patientPhone: String(a.patientPhone || pat?.phone || ''),
      appointmentDate: String(
        a.appointmentDate || new Date().toISOString().slice(0, 10)
      ),
      appointmentTime: String(a.scheduledTime || a.appointmentTime || '17:00'),
      status: String(a.status || 'waiting'),
      visitKind: a.visitKind ? String(a.visitKind) : undefined,
      queueNumber: typeof a.queueNumber === 'number' ? a.queueNumber : undefined,
      whatsappConsent:
        typeof pat?.whatsappConsent === 'boolean' ? pat.whatsappConsent : true,
    };
  });
}

async function handleGET() {
  const session = await getServerLanSession();
  const lanSnap = (await lanSyncStore.refresh());
  const canConfigure = hasClinicPermission(
    session.role,
    'manage_users_permissions',
    lanSnap.accessPolicy
  );
  const canManageAppointments = hasClinicPermission(
    session.role,
    'manage_appointments',
    lanSnap.accessPolicy
  );

  // Delivery logs contain patient names and phone numbers.
  if (!canManageAppointments && !canConfigure) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.json({
    ok: true,
    role: session.role,
    canConfigure,
    ...whatsappReminderStore.getSnapshot(),
  });
}

async function handlePOST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || '');
    const session = await getServerLanSession();
    const lanSnap = (await lanSyncStore.refresh());

    const canManageAppointments = hasClinicPermission(
      session.role,
      'manage_appointments',
      lanSnap.accessPolicy
    );
    const canConfigure = hasClinicPermission(
      session.role,
      'manage_users_permissions',
      lanSnap.accessPolicy
    );

    if (!canManageAppointments) {
      return NextResponse.json(
        { ok: false, error: 'Forbidden: insufficient clinic permissions.' },
        { status: 403 }
      );
    }

    if (action === 'update_config') {
      if (!canConfigure) {
        return NextResponse.json(
          { ok: false, error: 'Only doctors or administrators can edit WhatsApp config.' },
          { status: 403 }
        );
      }
      const config = whatsappReminderStore.updateConfig(body.config || {});
      return NextResponse.json({
        ok: true,
        config,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'upsert_rule') {
      if (!canConfigure) {
        return NextResponse.json(
          { ok: false, error: 'Only doctors or administrators can customize reminder rules.' },
          { status: 403 }
        );
      }
      const rule = whatsappReminderStore.upsertRule(body.rule);
      return NextResponse.json({
        ok: true,
        rule,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'delete_rule') {
      if (!canConfigure) {
        return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
      }
      whatsappReminderStore.deleteRule(String(body.ruleId || ''));
      return NextResponse.json({
        ok: true,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'upsert_template') {
      if (!canConfigure) {
        return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
      }
      const template = whatsappReminderStore.upsertTemplate(body.template);
      return NextResponse.json({
        ok: true,
        template,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'delete_template') {
      if (!canConfigure) {
        return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
      }
      whatsappReminderStore.deleteTemplate(String(body.templateId || ''));
      return NextResponse.json({
        ok: true,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'update_patient_consent') {
      const pref = whatsappReminderStore.upsertPatientPreference({
        patientId: body.patientId ? String(body.patientId) : undefined,
        patientName: String(body.patientName || 'Patient'),
        phone: String(body.phone || ''),
        consentOptIn: Boolean(body.consentOptIn),
        preferredLanguage: body.preferredLanguage as TemplateLang | undefined,
        groups: Array.isArray(body.groups)
          ? (body.groups as PatientGroupTag[])
          : undefined,
      });
      // The patient file holds the same consent; keep both in step.
      await lanSyncStore.transaction(() =>
        lanSyncStore.setWhatsAppConsent({
          patientId: body.patientId ? String(body.patientId) : undefined,
          phone: body.patientId ? undefined : String(body.phone || ''),
          consent: Boolean(body.consentOptIn),
          source: 'staff',
        })
      );
      return NextResponse.json({
        ok: true,
        preference: pref,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'send_individual' || action === 'notify_event') {
      if (body.purpose === 'recall' && !hasClinicPermission(session.role, 'manage_recall', lanSnap.accessPolicy)) {
        return NextResponse.json({ ok: false, error: 'You may not send recall messages.' }, { status: 403 });
      }
      const trigger = (body.trigger || 'manual_individual') as WhatsAppEventTrigger;
      const result = await whatsappReminderStore.dispatchNotification({
        appointmentId: body.appointmentId ? String(body.appointmentId) : undefined,
        patientId: body.patientId ? String(body.patientId) : undefined,
        patientName: String(body.patientName || 'Patient'),
        patientPhone: String(body.patientPhone || ''),
        appointmentDate: String(
          body.appointmentDate || new Date().toISOString().slice(0, 10)
        ),
        appointmentTime: String(body.appointmentTime || '17:00'),
        trigger,
        templateId: body.templateId ? String(body.templateId) : undefined,
        customMessage: body.customMessage ? String(body.customMessage) : undefined,
        language: body.language as TemplateLang | undefined,
        bypassDuplicateCheck: action === 'send_individual',
        reason: body.reason ? String(body.reason) : undefined,
        queuePosition: body.queuePosition ? String(body.queuePosition) : undefined,
        purpose: body.purpose === 'recall' ? 'recall' : undefined,
      });

      return NextResponse.json({
        ok: true,
        ...result,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'send_bulk') {
      const appointments: SchedulableAppointment[] = Array.isArray(body.appointments)
        ? body.appointments
        : extractLiveAppointmentsFromLanStore();

      const targetGroup = (body.targetGroup || 'all') as PatientGroupTag;
      const templateId = body.templateId ? String(body.templateId) : undefined;
      const customMessage = body.customMessage
        ? String(body.customMessage)
        : undefined;
      const trigger = (body.trigger || 'manual_bulk') as WhatsAppEventTrigger;

      let sent = 0;
      let failed = 0;
      let skippedNoConsent = 0;
      let skippedDuplicate = 0;

      for (const apt of appointments) {
        if (!apt.patientPhone) continue;
        if (
          targetGroup !== 'all' &&
          !(apt.patientGroups || []).includes(targetGroup)
        ) {
          continue;
        }

        const res = await whatsappReminderStore.dispatchNotification({
          appointmentId: apt.id,
          patientId: apt.patientId,
          patientName: apt.patientName,
          patientPhone: apt.patientPhone,
          appointmentDate: apt.appointmentDate,
          appointmentTime: apt.appointmentTime,
          trigger,
          templateId,
          customMessage,
          language: apt.preferredLanguage,
          explicitConsent: apt.whatsappConsent,
          bypassDuplicateCheck: Boolean(body.forceSend),
        });

        if (res.skippedDuplicate) skippedDuplicate++;
        else if (res.record.status === 'skipped_no_consent') skippedNoConsent++;
        else if (res.record.status === 'sent') sent++;
        else failed++;
      }

      return NextResponse.json({
        ok: true,
        stats: { sent, failed, skippedNoConsent, skippedDuplicate },
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'run_scheduler_sweep') {
      const appointments: SchedulableAppointment[] = Array.isArray(body.appointments)
        ? body.appointments
        : extractLiveAppointmentsFromLanStore();

      const log = await whatsappReminderStore.runSchedulerSweep({
        appointments,
        triggeredBy: body.triggeredBy || 'manual_sweep',
      });

      return NextResponse.json({
        ok: true,
        log,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'retry_failed') {
      const result = await whatsappReminderStore.retryDelivery(
        body.recordId ? String(body.recordId) : undefined
      );
      return NextResponse.json({
        ok: true,
        ...result,
        snapshot: whatsappReminderStore.getSnapshot(),
      });
    }

    if (action === 'test_connection') {
      if (!canConfigure) {
        return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
      }
      const test = await whatsappReminderStore.testCloudApiConnection();
      return NextResponse.json({
        ...test,
        diagnostics: whatsappReminderStore.getDiagnostics(),
      });
    }

    return NextResponse.json(
      { ok: false, error: `Unsupported action: ${action}` },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

// Load stores before each request and save them before responding (Vercel-safe).
export async function GET() {
  return withStores([__waStore, __subStore, __adminStore], () => handleGET());
}
export async function POST(req: NextRequest) {
  return withStores([__waStore, __subStore, __adminStore], () => handlePOST(req), {
    blockWhenReadOnly: true,
  });
}
