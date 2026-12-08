import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolveClinicByPhoneNumberId } from '@/lib/booking-store';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasActiveChat, runPatientChat } from '@/lib/whatsapp/chat-runner';
import { consentCommand } from '@/lib/whatsapp/outbox-rules';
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

        // 2. Inbound patient messages: consent replies, the booking chat on the
        //    clinic schedule, and replies to post-visit recovery check-ins.
        const messages = value?.messages || [];
        const contacts = value?.contacts || [];
        const snap = lanSyncStore.getSnapshot();
        const clinicName = snap.clinicNameAr || snap.clinicNameEn || bucket.settings.clinicName;
        const doctorName = snap.branding?.doctorNameAr || snap.branding?.doctorNameEn || bucket.settings.doctorName;
        const reply = (toPhone: string, bodyText: string) =>
          dispatchWhatsAppCloudText({ toPhone, bodyText, phoneNumberId: phoneNumberId || bucket.settings.phoneNumberId });

        for (const msg of messages) {
          if (msg.type !== 'text' || !msg.text?.body) continue;

          const phone = normalizeIraqWhatsAppPhone(String(msg.from || ''));
          const textBody = String(msg.text.body || '').trim();
          const profileName = contacts?.[0]?.profile?.name as string | undefined;

          // 2a. STOP / START: one consent, written to the preference list and the patient file.
          const consent = consentCommand(textBody);
          if (consent) {
            const on = consent === 'start';
            whatsappReminderStore.upsertPatientPreference({ patientName: profileName || 'Patient', phone, consentOptIn: on });
            await lanSyncStore.transaction(() => lanSyncStore.setWhatsAppConsent({ phone, consent: on, source: 'reply' }));
            await reply(
              phone,
              on
                ? 'تم إعادة تفعيل رسائل العيادة عبر واتساب.\nClinic messages on WhatsApp are on again.'
                : 'تم إيقاف رسائل العيادة عبر واتساب. لإعادة التفعيل أرسل: تفعيل\nClinic messages stopped. Reply START to turn them on again.'
            );
            continue;
          }

          // 2b. Reply to a post-visit recovery check-in (unless a booking chat is in progress).
          const recoveryRecord = hasActiveChat(phone) ? undefined : findRecoveryByPhone(phone);
          const parsedStatus = recoveryRecord ? parsePatientRecoveryReply(textBody) : null;
          if (recoveryRecord && parsedStatus) {
            const updatedRecord = upsertServerRecoveryEntry({
              ...recoveryRecord,
              recoveryStatus: parsedStatus,
              lastPatientReply: textBody,
              googleReviewSent: parsedStatus === 'improved' ? true : recoveryRecord.googleReviewSent,
              urgentDoctorAlert: parsedStatus === 'same' ? true : recoveryRecord.urgentDoctorAlert,
            });
            if (parsedStatus === 'improved') {
              await reply(
                phone,
                buildGoogleReviewRewardMessage({
                  clinicName,
                  patientName: updatedRecord.patientName,
                  googleMapsUrl: updatedRecord.googleMapsUrl || bucket.settings.googleReviewUrl || '',
                })
              );
            } else if (parsedStatus === 'slight') {
              await reply(phone, `شكراً لتواصلك ${updatedRecord.patientName}. يرجى الاستمرار على العلاج الموصوف، وسيقوم فريق ${clinicName} بمتابعتك للاطمئنان الكامل.`);
            } else if (parsedStatus === 'same') {
              await reply(phone, `سلامتك ${updatedRecord.patientName}. تم رفع تنبيه عاجل لـ ${doctorName} لمراجعة حالتك والتواصل معك في أقرب وقت.`);
            }
            continue;
          }

          // 2c. Booking chat on the clinic schedule (book, my appointment, cancel).
          const replies = await runPatientChat({ phone, text: textBody, clinicPhone: snap.branding?.phone });
          for (const text of replies) await reply(phone, text);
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
  return withStores([__recoveryStore, __waStore, lanSyncStore], () => handlePOST(req));
}
