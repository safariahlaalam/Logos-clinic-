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
import { ClinicBookingSettings, QueueItem } from '@/types/logos';

export async function GET(req: NextRequest) {
  const clinicId = req.nextUrl.searchParams.get('clinicId') || undefined;
  const bucket = getClinicBucket(clinicId);
  bucket.queue = recalculateDynamicQueue(bucket.queue, bucket.settings);

  return NextResponse.json({
    ok: true,
    settings: bucket.settings,
    queue: bucket.queue,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body.action as string;
    const clinicId = (body.clinicId as string) || 'clinic-main-01';
    const bucket = getClinicBucket(clinicId);

    // 1) تحديث إعدادات واتساب والطابور للعيادة
    if (action === 'update-settings') {
      const updated = updateClinicBookingSettings(
        clinicId,
        body.settings as Partial<ClinicBookingSettings>
      );
      return NextResponse.json({
        ok: true,
        settings: updated,
        queue: bucket.queue,
      });
    }

    // 2) مزامنة الطابور من الواجهة إلى الخادم
    if (action === 'sync-queue') {
      const queue = syncClinicQueue(clinicId, (body.queue as QueueItem[]) || []);
      return NextResponse.json({
        ok: true,
        queue,
        settings: bucket.settings,
      });
    }

    // 3) تشغيل الفحص التلقائي: إرسال تذكيرات (2/3/4 ساعات) + استبدال المتغيبين تلقائياً
    if (action === 'run-sweep') {
      if (Array.isArray(body.queue)) {
        syncClinicQueue(clinicId, body.queue);
      }
      const sweep = runBookingAutomationSweep({
        queue: bucket.queue,
        settings: bucket.settings,
      });
      bucket.queue = sweep.updatedQueue;

      // تحديث جلسات المحادثة لمن أُرسل لهم تذكير التأكيد أو عرض الشاغر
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

      return NextResponse.json({
        ok: true,
        queue: bucket.queue,
        remindedCount: sweep.remindedCount,
        autoReplacedCount: sweep.autoReplacedCount,
        outboundActions: sweep.outboundActions,
        dispatchStats,
      });
    }

    // 4) تأجيل مواعيد اليوم بالكامل وإرسال اعتذار آلي لجميع المراجعين
    if (action === 'postpone-day') {
      if (Array.isArray(body.queue)) {
        syncClinicQueue(clinicId, body.queue);
      }
      const newDayLabel = String(body.newDayLabel || 'غداً');
      const reasonNote = String(body.reasonNote || '');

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

      return NextResponse.json({
        ok: true,
        outboundActions: messages,
        dispatchStats,
      });
    }

    // 5) إزاحة وقت الدخول لجميع المراجعين (+15 / +30 / +45 دقيقة) مع إشعارهم
    if (action === 'delay-shift') {
      const shiftMinutes = Number(body.shiftMinutes || 15);
      const notifyPatients = Boolean(body.notifyPatients);
      if (Array.isArray(body.queue)) {
        syncClinicQueue(clinicId, body.queue);
      }

      const updatedSettings = updateClinicBookingSettings(clinicId, {
        delayOffsetMinutes: (bucket.settings.delayOffsetMinutes || 0) + shiftMinutes,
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
      }

      return NextResponse.json({
        ok: true,
        settings: updatedSettings,
        queue: bucket.queue,
        outboundActions: messages,
        dispatchStats,
      });
    }

    // 6) محاكاة / اختبار رسالة واتساب واردة مباشرة من واجهة العيادة
    if (action === 'simulate-inbound') {
      if (Array.isArray(body.queue)) {
        syncClinicQueue(clinicId, body.queue);
      }
      const phone = String(body.phone || '9647712345678');
      const text = String(body.text || 'مرحبا');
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

    return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  } catch (error) {
    console.error('WhatsApp Booking API Error:', error);
    return NextResponse.json({ ok: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
