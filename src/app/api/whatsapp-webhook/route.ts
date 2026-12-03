import { NextRequest, NextResponse } from 'next/server';
import { processIncomingWhatsAppBookingMessage } from '@/lib/booking-engine';
import {
  dispatchBookingOutboundActions,
  getPatientBookingSession,
  resolveClinicByPhoneNumberId,
  savePatientBookingSession,
} from '@/lib/booking-store';
import { buildGoogleReviewRewardMessage } from '@/lib/clinical-calculators';
import {
  dispatchWhatsAppCloudText,
  findRecoveryByPhone,
  normalizeIraqWhatsAppPhone,
  parsePatientRecoveryReply,
  upsertServerRecoveryEntry,
} from '@/lib/recovery-store';

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token');
  const challenge = req.nextUrl.searchParams.get('hub.challenge');

  const verifyToken =
    process.env.WHATSAPP_VERIFY_TOKEN || 'logos_clinic_verify_2026';
  if (mode === 'subscribe' && token === verifyToken) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: 'Verification failed' }, { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const entries = body?.entry || [];

    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        const value = change?.value;
        const phoneNumberId = value?.metadata?.phone_number_id as
          | string
          | undefined;
        const bucket = resolveClinicByPhoneNumberId(phoneNumberId);

        const messages = value?.messages || [];
        const contacts = value?.contacts || [];

        for (const msg of messages) {
          if (msg.type !== 'text' || !msg.text?.body) continue;

          const rawFrom = String(msg.from || '');
          const phone = normalizeIraqWhatsAppPhone(rawFrom);
          const textBody = String(msg.text.body || '').trim();
          const profileName = contacts?.[0]?.profile?.name as
            | string
            | undefined;

          const existingSession = getPatientBookingSession(
            bucket.settings.clinicId,
            phone
          );

          // أولاً: تمرير الرسالة إلى آلة حالات الحجز والتأكيد وقائمة الانتظار
          const bookingResult = processIncomingWhatsAppBookingMessage({
            rawPhone: phone,
            rawText: textBody,
            profileName,
            settings: bucket.settings,
            queue: bucket.queue,
            session: existingSession,
          });

          if (bookingResult.handled) {
            bucket.queue = bookingResult.updatedQueue;
            savePatientBookingSession(
              bucket.settings.clinicId,
              bookingResult.updatedSession
            );
            await dispatchBookingOutboundActions(
              bookingResult.outboundActions,
              bucket.settings.phoneNumberId
            );
            continue;
          }

          // ثانياً: مسار المتابعة العلاجية وتقييم جوجل (RECOVERY_FOLLOWUP)
          const recoveryRecord = findRecoveryByPhone(phone);
          if (recoveryRecord) {
            const parsedStatus = parsePatientRecoveryReply(textBody);
            if (parsedStatus) {
              const updatedRecord = upsertServerRecoveryEntry({
                ...recoveryRecord,
                recoveryStatus: parsedStatus,
                lastPatientReply: textBody,
                googleReviewSent:
                  parsedStatus === 'improved'
                    ? true
                    : recoveryRecord.googleReviewSent,
                urgentDoctorAlert:
                  parsedStatus === 'same'
                    ? true
                    : recoveryRecord.urgentDoctorAlert,
              });

              if (parsedStatus === 'improved') {
                const reviewMsg = buildGoogleReviewRewardMessage({
                  clinicName: bucket.settings.clinicName,
                  patientName: updatedRecord.patientName,
                  googleMapsUrl:
                    updatedRecord.googleMapsUrl ||
                    bucket.settings.googleReviewUrl,
                });
                await dispatchWhatsAppCloudText({
                  toPhone: phone,
                  bodyText: reviewMsg,
                  phoneNumberId: bucket.settings.phoneNumberId,
                });
              } else if (parsedStatus === 'slight') {
                await dispatchWhatsAppCloudText({
                  toPhone: phone,
                  bodyText: `شكراً لتواصلك ${updatedRecord.patientName}. يرجى الاستمرار على العلاج الموصوف، وسيقوم فريق ${bucket.settings.clinicName} بمتابعتك للاطمئنان الكامل.`,
                  phoneNumberId: bucket.settings.phoneNumberId,
                });
              } else if (parsedStatus === 'same') {
                await dispatchWhatsAppCloudText({
                  toPhone: phone,
                  bodyText: `سلامتك ${updatedRecord.patientName}. تم رفع تنبيه عاجل لـ ${bucket.settings.doctorName} لمراجعة حالتك والتواصل معك في أقرب وقت.`,
                  phoneNumberId: bucket.settings.phoneNumberId,
                });
              }
              continue;
            }
          }

          // ثالثاً: أي رسالة أخرى تبدأ مسار الحجز المؤتمت تلقائياً
          const fallbackBooking = processIncomingWhatsAppBookingMessage({
            rawPhone: phone,
            rawText: 'حجز',
            profileName,
            settings: bucket.settings,
            queue: bucket.queue,
            session: {
              phone,
              clinicId: bucket.settings.clinicId,
              state: 'IDLE',
              updatedAt: new Date().toISOString(),
            },
          });
          bucket.queue = fallbackBooking.updatedQueue;
          savePatientBookingSession(
            bucket.settings.clinicId,
            fallbackBooking.updatedSession
          );
          await dispatchBookingOutboundActions(
            fallbackBooking.outboundActions,
            bucket.settings.phoneNumberId
          );
        }
      }
    }

    return NextResponse.json({ status: 'ok' }, { status: 200 });
  } catch (error) {
    console.error('WhatsApp Webhook Error:', error);
    return NextResponse.json({ status: 'error' }, { status: 200 });
  }
}
