import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  getAllManagedLicenses,
  issueNewManagedLicense,
  performLicenseAdminAction,
  verifyClinicDeviceHeartbeat,
  getPricingConfig,
  setPricingConfig,
} from '@/lib/super-admin-store';
import { LicenseTier } from '@/types/logos';
import { withStores } from '@/lib/persistence/with-stores';
import { superAdminStore as __adminStore } from '@/lib/super-admin-store';

function isAuthorizedOwner(req: NextRequest): boolean {
  // The owner key must be configured; a hard-coded fallback is only tolerated in development.
  const configured = process.env.SUPER_ADMIN_MASTER_KEY?.trim();
  const expectedKey =
    configured || (process.env.NODE_ENV === 'production' ? '' : 'LOGOS-OWNER-2026');
  if (!expectedKey) return false;
  // Header only: query-string secrets leak into logs and browser history.
  const providedKey = (req.headers.get('x-owner-key') || '').trim();
  const a = Buffer.from(providedKey);
  const b = Buffer.from(expectedKey);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function handleGET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('mode');

  // مسار عام للعيادات لفحص حالة الترخيص وأوامر المسح عن بُعد
  if (mode === 'heartbeat') {
    const licenseKey = req.nextUrl.searchParams.get('licenseKey') || '';
    const deviceId = req.nextUrl.searchParams.get('deviceId') || undefined;
    const result = verifyClinicDeviceHeartbeat({ licenseKey, deviceId });
    return NextResponse.json({ ok: true, ...result });
  }

  if (!isAuthorizedOwner(req)) {
    return NextResponse.json({ ok: false, error: 'مفتاح المالك غير صحيح' }, { status: 401 });
  }

  const data = getAllManagedLicenses();
  return NextResponse.json({ ok: true, ...data, pricing: getPricingConfig() });
}

async function handlePOST(req: NextRequest) {
  try {
    const body = await req.json();

    // السماح للعيادات بإرسال تحديث استهلاك الحصص وفحص Remote Wipe
    if (body.action === 'heartbeat') {
      const result = verifyClinicDeviceHeartbeat({
        licenseKey: String(body.licenseKey || ''),
        deviceId: body.deviceId ? String(body.deviceId) : undefined,
        aiScribesDelta: Number(body.aiScribesDelta || 0),
        whatsappDelta: Number(body.whatsappDelta || 0),
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (!isAuthorizedOwner(req)) {
      return NextResponse.json({ ok: false, error: 'غير مصرح بالوصول' }, { status: 401 });
    }

    if (body.action === 'verify-login') {
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'set-pricing') {
      const pricing = setPricingConfig(body.pricing);
      return NextResponse.json({ ok: true, pricing });
    }

    if (body.action === 'issue') {
      if (!body.clinicName || !body.doctorName) {
        return NextResponse.json(
          { ok: false, error: 'اسم العيادة واسم الطبيب مطلوبان' },
          { status: 400 }
        );
      }

      const created = issueNewManagedLicense({
        clinicName: String(body.clinicName),
        doctorName: String(body.doctorName),
        doctorPhone: String(body.doctorPhone || ''),
        governorate: body.governorate ? String(body.governorate) : undefined,
        tier: (body.tier as LicenseTier) || 'pro',
        durationDays: Number(body.durationDays || 365),
        maxDevices: body.maxDevices ? Number(body.maxDevices) : undefined,
        notes: body.notes ? String(body.notes) : undefined,
      });

      return NextResponse.json({ ok: true, license: created });
    }

    if (body.action === 'command') {
      const updated = performLicenseAdminAction({
        licenseKey: String(body.licenseKey || ''),
        command: body.command,
        extraDays: body.extraDays ? Number(body.extraDays) : undefined,
        newTier: body.newTier as LicenseTier | undefined,
        wipeReason: body.wipeReason ? String(body.wipeReason) : undefined,
      });

      if (!updated) {
        return NextResponse.json({ ok: false, error: 'مفتاح الترخيص غير موجود' }, { status: 404 });
      }

      return NextResponse.json({ ok: true, license: updated });
    }

    return NextResponse.json({ ok: false, error: 'إجراء غير مدعوم' }, { status: 400 });
  } catch (error) {
    console.error('Super-Admin API Error:', error);
    return NextResponse.json({ ok: false, error: 'خطأ في الخادم' }, { status: 500 });
  }
}

// Load stores before each request and save them before responding (Vercel-safe).
export async function GET(req: NextRequest) {
  return withStores([__adminStore], () => handleGET(req));
}
export async function POST(req: NextRequest) {
  return withStores([__adminStore], () => handlePOST(req));
}
