import crypto from 'node:crypto';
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
import { whatsappReminderStore } from '@/lib/whatsapp-reminder-engine';
import { withStores } from '@/lib/persistence/with-stores';
import { recoveryStore as __recoveryStore } from '@/lib/recovery-store';
import { whatsappReminderStore as __waStore } from '@/lib/whatsapp-reminder-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OPT_OUT_KEYWORDS = new Set([
  'stop',
  'unsubscribe',
  'cancel reminders',
  'إيقاف',
  'ايقاف',
  'الغاء التذكير',
  'إلغاء التذكير',
  'توقف',
]);

const OPT_IN_KEYWORDS = new Set([
  'start',
  'subscribe',
  'تفعيل',
  'تفعيل التذكير',
  'اشتراك',
]);

function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) {
    // Allow local dev testing when secret is unset, but enforce strictly in production
    return process.env.NODE_ENV !== 'production';
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const expected =
    'sha256=' +
    crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const receivedBuf = Buffer.from(signatureHeader);
  const expectedBuf = Buffer.from(expected);

  return (
    receivedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(receivedBuf, expectedBuf)
  );
}

async function handleGET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token');
  const challenge = req.nextUrl.searchParams.get('hub.challenge');

  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!verifyToken) {
    return NextResponse.json(
      { error: 'WHATSAPP_VERIFY_TOKEN is not configured' },
      { status: 503 }
    );
  }

  if (mode === 'subscribe' && token === verifyToken) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: 'Verification failed' }, { status: 403 });
}

async function handlePOST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    if (!verifyMetaSignature(rawBody, req.headers.get('x-hub-signature-256'))) {
      return NextResponse.json(
        { error: 'Invalid webhook signature' },
        { status: 401 }
      );
    }

    const body = JSON.parse(rawBody);
    const entries = body?.entry || [];

    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        const value = change?.value;
        const phoneNumberId = value?.metadata?.phone_number_id as
          | string
          | undefined;
        const bucket = resolveClinicByPhoneNumberId(phoneNumberId);

        // 1. Track official Meta Cloud API delivery statuses (sent / delivered / read / failed)
        const statuses = value?.statuses || [];
        for (const st of statuses) {
          const wamid = String(st?.id || '');
          const rawStatus = String(st?.status || '').toLowerCase();
          if (
            wamid &&
            ['sent', 'delivered', 'read', 'failed'].includes(rawStatus)
          ) {
            const firstErr = Array.isArray(st?.errors) ? st.errors[0] : undefined;
            whatsappReminderStore.recordWebhookDeliveryStatus({
              wamid,
              status: rawStatus as 'sent' | 'delivered' | 'read' | 'failed',
              errorCode: firstErr?.code ? String(firstErr.code) : undefined,
              errorMessage:
                firstErr?.title || firstErr?.message
                  ? String(firstErr.title || firstErr.message)
                  : undefined,
            });
          }
        }

        // 2. Process inbound patient text messages
        const messages = value?.messages || [];
        const contacts = value?.contacts || [];

        for (const msg of messages) {
          if (msg.type !== 'text' || !msg.text?.body) continue;

          const rawFrom = String(msg.from || '');
          const phone = normalizeIraqWhatsAppPhone(rawFrom);
          const textBody = String(msg.text.body || '').trim();
          const normalizedCmd = textBody.toLowerCase();
          const profileName = contacts?.[0]?.profile?.name as
            | string
            | undefined;

          // 2a. Respect patient opt-out / opt-in communication consent
          if (OPT_OUT_KEYWORDS.has(normalizedCmd)) {
            whatsappReminderStore.upsertPatientPreference({
              patientName: profileName || 'Patient',
              phone,
              consentOptIn: false,
            });
            await dispatchWhatsAppCloudText({
              toPhone: phone,
              bodyText:
                'تم إيقاف رسائل التذكير الآلية بنجاح. لإعادة التفعيل أرسل كلمة "تفعيل".\nReminders paused. Reply START to re-enable.',
              phoneNumberId: bucket.settings.phoneNumberId,
            });
            continue;
          }

          if (OPT_IN_KEYWORDS.has(normalizedCmd)) {
            whatsappReminderStore.upsertPatientPreference({
              patientName: profileName || 'Patient',
              phone,
              consentOptIn: true,
            });
            await dispatchWhatsAppCloudText({
              toPhone: phone,
              bodyText:
                'تم إعادة تفعيل تذكيرات المواعيد عبر واتساب بنجاح.\nAppointment reminders have been re-enabled.',
              phoneNumberId: bucket.settings.phoneNumberId,
            });
            continue;
          }

          const existingSession = getPatientBookingSession(
            bucket.settings.clinicId,
            phone
          );

          // 2b. Existing booking & waitlist confirmation state machine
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

          // 2c. Existing recovery follow-up & Google review flow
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
                    bucket.settings.googleReviewUrl ||
                    '',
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

          // 2d. Default fallback to automated booking greeting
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

// Load stores before each request and save them before responding (Vercel-safe).
export async function GET(req: NextRequest) {
  return withStores([__recoveryStore, __waStore], () => handleGET(req));
}
export async function POST(req: NextRequest) {
  return withStores([__recoveryStore, __waStore], () => handlePOST(req));
}
