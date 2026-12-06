// src/app/api/whatsapp-booking/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
  buildBulkPostponementMessages,
  buildDelayShiftMessages,
  processIncomingWhatsAppBookingMessage,
  recalculateDynamicQueue,
  runBookingAutomationSweep,
} from '@/lib/booking-engine';
import {
  dispatchBookingOutboundActions,
  getClinicBucket,
  getPatientBookingSession,
  savePatientBookingSession,
  syncClinicQueue,
  updateClinicBookingSettings,
} from '@/lib/booking-store';
import { getServerLanSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import {
  WhatsAppEventTrigger,
  buildWaMeUrl,
  normalizeWhatsAppPhone,
  whatsappReminderStore,
} from '@/lib/whatsapp-reminder-engine';
import {
  ClinicBookingSettings,
  OutboundWhatsAppAction,
  QueueItem,
} from '@/types/logos';
import { withStores } from '@/lib/persistence/with-stores';
import { whatsappReminderStore as __waStore } from '@/lib/whatsapp-reminder-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function recordOutboundIntoDeliveryHistory(
  actions: OutboundWhatsAppAction[],
  clinicId: string,
  trigger: WhatsAppEventTrigger,
  sentViaCloud: boolean
) {
  const now = new Date().toISOString();
  for (const act of actions) {
    const phone = normalizeWhatsAppPhone(act.toPhone);
    whatsappReminderStore.recordExternalDelivery({
      id: `wa-bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      idempotencyKey: `${clinicId}:${phone}:${trigger}:${now.slice(0, 16)}`,
      clinicId,
      patientName: act.patientName,
      toPhone: phone || act.toPhone,
      trigger,
      language: 'ar',
      renderedText: act.text,
      deliveryMode: sentViaCloud ? 'cloud_text' : 'fallback_manual',
      status: sentViaCloud ? 'sent' : 'failed',
      attempts: 1,
      maxAttempts: 3,
      errorCode: sentViaCloud ? undefined : 'CLOUD_API_NOT_CONFIGURED',
      errorMessage: sentViaCloud
        ? undefined
        : 'Dispatched to manual fallback (configure WHATSAPP_ACCESS_TOKEN for automatic Cloud API delivery).',
      waMeFallbackUrl: act.waMeUrl || buildWaMeUrl(phone, act.text),
      createdAt: now,
      updatedAt: now,
    });
  }
}

async function handleGET() {
  const session = await getServerLanSession();
  const lanSnap = (await lanSyncStore.refresh());

  if (
    !hasClinicPermission(
      session.role,
      'manage_appointments',
      lanSnap.accessPolicy
    )
  ) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: appointment management access required.' },
      { status: 403 }
    );
  }

  // Enforce server-side multi-clinic isolation from verified session
  const clinicId = session.clinicId || lanSnap.clinicId;
  const bucket = getClinicBucket(clinicId);
  bucket.queue = recalculateDynamicQueue(bucket.queue, bucket.settings);

  return NextResponse.json({
    ok: true,
    settings: bucket.settings,
    queue: bucket.queue,
    diagnostics: whatsappReminderStore.getDiagnostics(),
  });
}

async function handlePOST(req: NextRequest) {
  try {
    const session = await getServerLanSession();
    const lanSnap = (await lanSyncStore.refresh());

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const action = String(body.action || '');
    // Strictly bind clinicId to authenticated session (prevent cross-clinic tampering)
    const clinicId = session.clinicId || lanSnap.clinicId;

    const requiredPermission =
      action === 'update-settings'
        ? 'manage_users_permissions'
        : action === 'postpone-day'
          ? 'postpone_appointments'
          : 'manage_appointments';

    if (
      !hasClinicPermission(
        session.role,
        requiredPermission,
        lanSnap.accessPolicy
      )
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: `Forbidden: action "${action}" requires "${requiredPermission}" permission.`,
        },
        { status: 403 }
      );
    }

    const bucket = getClinicBucket(clinicId);

    if (action === 'update-settings') {
      const updated = updateClinicBookingSettings(
        clinicId,
        (body.settings || {}) as Partial<ClinicBookingSettings>
      );
      if (updated.phoneNumberId) {
        whatsappReminderStore.updateConfig({
          phoneNumberId: updated.phoneNumberId,
          clinicNameAr: updated.clinicName,
          doctorNameAr: updated.doctorName,
        });
      }
      return NextResponse.json({
        ok: true,
        settings: updated,
        queue: bucket.queue,
      });
    }

    if (action === 'sync-queue') {
      const queue = syncClinicQueue(
        clinicId,
        Array.isArray(body.queue) ? (body.queue as QueueItem[]) : []
      );
      return NextResponse.json({
        ok: true,
        queue,
        settings: bucket.settings,
      });
    }

    if (action === 'run-sweep') {
      if (Array.isArray(body.queue)) {
        syncClinicQueue(clinicId, body.queue as QueueItem[]);
      }
      const sweep = runBookingAutomationSweep({
        queue: bucket.queue,
        settings: bucket.settings,
      });
      bucket.queue = sweep.updatedQueue;

      for (const out of sweep.outboundActions) {
        if (out.reason === 'arrival-reminder') {
          const item = bucket.queue.find((q) => q.patientPhone === out.toPhone);
          savePatientBookingSession(clinicId, {
            phone: out.toPhone,
            clinicId,
            state: 'AWAITING_ARRIVAL_CONFIRM',
            activeQueueItemId: item?.id,
            updatedAt: new Date().toISOString(),
          });
        } else if (out.reason === 'waitlist-offer') {
          savePatientBookingSession(clinicId, {
            phone: out.toPhone,
            clinicId,
            state: 'WAITLIST_OFFER_SENT',
            updatedAt: new Date().toISOString(),
          });
        }
      }

      const dispatchStats = await dispatchBookingOutboundActions(
        sweep.outboundActions,
        bucket.settings.phoneNumberId
      );

      recordOutboundIntoDeliveryHistory(
        sweep.outboundActions,
        clinicId,
        'appointment_approaching',
        dispatchStats.sentViaCloud > 0
      );

      return NextResponse.json({
        ok: true,
        queue: bucket.queue,
        remindedCount: sweep.remindedCount,
        autoReplacedCount: sweep.autoReplacedCount,
        outboundActions: sweep.outboundActions,
        dispatchStats,
      });
    }

    if (action === 'postpone-day') {
      if (Array.isArray(body.queue)) {
        syncClinicQueue(clinicId, body.queue as QueueItem[]);
      }
      const newDayLabel = String(body.newDayLabel || 'غداً').slice(0, 120);
      const reasonNote = String(body.reasonNote || '').slice(0, 300);

      const messages = buildBulkPostponementMessages({
        queue: bucket.queue,
        settings: bucket.settings,
        newDayLabel,
        reasonNote,
      });

      const dispatchStats = await dispatchBookingOutboundActions(
        messages,
        bucket.settings.phoneNumberId
      );

      recordOutboundIntoDeliveryHistory(
        messages,
        clinicId,
        'appointment_postponed',
        dispatchStats.sentViaCloud > 0
      );

      return NextResponse.json({
        ok: true,
        outboundActions: messages,
        dispatchStats,
      });
    }

    if (action === 'delay-shift') {
      const shiftMinutes = Number(body.shiftMinutes);
      if (
        !Number.isFinite(shiftMinutes) ||
        shiftMinutes < -180 ||
        shiftMinutes > 480
      ) {
        return NextResponse.json(
          { ok: false, error: 'shiftMinutes must be between -180 and 480.' },
          { status: 400 }
        );
      }

      const notifyPatients = Boolean(body.notifyPatients);
      if (Array.isArray(body.queue)) {
        syncClinicQueue(clinicId, body.queue as QueueItem[]);
      }

      const updatedSettings = updateClinicBookingSettings(clinicId, {
        delayOffsetMinutes:
          (bucket.settings.delayOffsetMinutes || 0) + shiftMinutes,
      });

      let messages = [] as ReturnType<typeof buildDelayShiftMessages>;
      let dispatchStats = { sentViaCloud: 0, total: 0 };

      if (notifyPatients) {
        messages = buildDelayShiftMessages({
          queue: bucket.queue,
          settings: updatedSettings,
          shiftMinutes,
        });
        dispatchStats = await dispatchBookingOutboundActions(
          messages,
          updatedSettings.phoneNumberId
        );
        recordOutboundIntoDeliveryHistory(
          messages,
          clinicId,
          'time_changed',
          dispatchStats.sentViaCloud > 0
        );
      }

      return NextResponse.json({
        ok: true,
        settings: updatedSettings,
        queue: bucket.queue,
        outboundActions: messages,
        dispatchStats,
      });
    }

    if (action === 'simulate-inbound') {
      if (Array.isArray(body.queue)) {
        syncClinicQueue(clinicId, body.queue as QueueItem[]);
      }
      const phone = String(body.phone || '').trim();
      const text = String(body.text || '').trim().slice(0, 500);
      if (!phone || !text) {
        return NextResponse.json(
          { ok: false, error: 'Phone and message text are required.' },
          { status: 400 }
        );
      }

      const existingSession = getPatientBookingSession(clinicId, phone);
      const result = processIncomingWhatsAppBookingMessage({
        rawPhone: phone,
        rawText: text,
        settings: bucket.settings,
        queue: bucket.queue,
        session: existingSession,
      });

      bucket.queue = result.updatedQueue;
      savePatientBookingSession(clinicId, result.updatedSession);

      return NextResponse.json({
        ok: true,
        queue: bucket.queue,
        session: result.updatedSession,
        outboundActions: result.outboundActions,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'Unsupported action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('WhatsApp Booking API Error:', error);
    return NextResponse.json(
      { ok: false, error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}

// Load stores before each request and save them before responding (Vercel-safe).
export async function GET() {
  return withStores([__waStore], () => handleGET());
}
export async function POST(req: NextRequest) {
  return withStores([__waStore], () => handlePOST(req), {
    blockWhenReadOnly: true,
  });
}
