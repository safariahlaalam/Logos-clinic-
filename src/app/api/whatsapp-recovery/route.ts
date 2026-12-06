// src/app/api/whatsapp-recovery/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
  buildRecoveryFollowUpMessage,
  buildGoogleReviewRewardMessage,
} from '@/lib/clinical-calculators';
import { getServerLanSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import {
  upsertServerRecoveryEntry,
  getAllServerRecoveries,
  dispatchWhatsAppCloudText,
} from '@/lib/recovery-store';
import { withStores } from '@/lib/persistence/with-stores';
import { recoveryStore as __recoveryStore } from '@/lib/recovery-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizeHttpsUrl(rawUrl: unknown): string {
  const candidate = String(
    rawUrl || process.env.NEXT_PUBLIC_CLINIC_REVIEW_URL || ''
  ).trim();
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

async function handleGET() {
  const session = await getServerLanSession();
  const lanSnap = (await lanSyncStore.refresh());

  const canReadClinical = hasClinicPermission(
    session.role,
    'read_clinical_records',
    lanSnap.accessPolicy
  );
  const canManageAppointments = hasClinicPermission(
    session.role,
    'manage_appointments',
    lanSnap.accessPolicy
  );

  if (!canReadClinical && !canManageAppointments) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: authorized clinic access required.' },
      { status: 403 }
    );
  }

  // Mask clinical diagnosis for reception/non-clinical roles
  const items = getAllServerRecoveries().map((item) =>
    canReadClinical
      ? item
      : {
          ...item,
          diagnosis: '',
        }
  );

  return NextResponse.json({
    ok: true,
    cloudConfigured: Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    ),
    items,
  });
}

async function handlePOST(req: NextRequest) {
  try {
    const session = await getServerLanSession();
    const lanSnap = (await lanSyncStore.refresh());

    const canDispatch =
      hasClinicPermission(
        session.role,
        'manage_appointments',
        lanSnap.accessPolicy
      ) ||
      hasClinicPermission(
        session.role,
        'write_clinical_records',
        lanSnap.accessPolicy
      );

    if (!canDispatch) {
      return NextResponse.json(
        { ok: false, error: 'Forbidden: insufficient permissions.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'بيانات الطلب غير صالحة.' },
        { status: 400 }
      );
    }

    const action = String(body.action || 'send_followup');
    const patientPhone = String(body.patientPhone || '').trim();
    if (!patientPhone) {
      return NextResponse.json(
        { ok: false, error: 'رقم هاتف المريض مطلوب لإرسال الرسالة.' },
        { status: 400 }
      );
    }

    const visitId = String(body.visitId || `vis_${Date.now()}`).slice(0, 80);
    const clinicName = String(body.clinicName || 'العيادة الطبية').slice(0, 120);
    const patientName = String(body.patientName || 'المراجع الكريم').slice(0, 120);
    const diagnosis = String(body.diagnosis || 'الاستشارة الطبية').slice(0, 200);
    const followUpDate = String(
      body.followUpDate || new Date().toISOString().split('T')[0]
    ).slice(0, 32);
    const googleMapsUrl = sanitizeHttpsUrl(body.googleMapsUrl);

    if (action === 'send_followup') {
      const messageText = buildRecoveryFollowUpMessage({
        clinicName,
        patientName,
        diagnosis,
      });

      const entry = upsertServerRecoveryEntry({
        visitId,
        rawPhone: patientPhone,
        patientName,
        clinicName,
        diagnosis,
        followUpDate,
        googleMapsUrl,
        recoveryStatus: 'pending',
        googleReviewSent: false,
        urgentDoctorAlert: false,
      });

      const dispatch = await dispatchWhatsAppCloudText({
        toPhone: patientPhone,
        bodyText: messageText,
      });

      return NextResponse.json({
        ok: true,
        sentViaCloud: dispatch.sentViaCloud,
        fallbackWaUrl: dispatch.fallbackWaUrl,
        normalizedPhone: dispatch.normalizedPhone,
        cloudError: dispatch.error,
        entry,
      });
    }

    if (action === 'send_review_reward') {
      if (!googleMapsUrl) {
        return NextResponse.json(
          {
            ok: false,
            error: 'رابط تقييم Google Maps بصيغة HTTPS مطلوب قبل الإرسال.',
          },
          { status: 400 }
        );
      }

      const messageText = buildGoogleReviewRewardMessage({
        clinicName,
        patientName,
        googleMapsUrl,
      });

      const entry = upsertServerRecoveryEntry({
        visitId,
        rawPhone: patientPhone,
        patientName,
        clinicName,
        diagnosis,
        followUpDate,
        googleMapsUrl,
        recoveryStatus: 'improved',
        googleReviewSent: true,
        urgentDoctorAlert: false,
      });

      const dispatch = await dispatchWhatsAppCloudText({
        toPhone: patientPhone,
        bodyText: messageText,
      });

      return NextResponse.json({
        ok: true,
        sentViaCloud: dispatch.sentViaCloud,
        fallbackWaUrl: dispatch.fallbackWaUrl,
        entry,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'إجراء غير مدعوم.' },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'حدث خطأ غير متوقع في خادم المتابعة.' },
      { status: 500 }
    );
  }
}

// Load stores before each request and save them before responding (Vercel-safe).
export async function GET() {
  return withStores([__recoveryStore], () => handleGET());
}
export async function POST(req: NextRequest) {
  return withStores([__recoveryStore], () => handlePOST(req), {
    blockWhenReadOnly: true,
  });
}
