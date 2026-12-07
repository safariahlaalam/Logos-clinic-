import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { superAdminStore, getPricingConfig } from '@/lib/super-admin-store';
import { subscriptionStateStore, startTrialOnce } from '@/lib/subscription/usage-store';
import { resolveSubscription, subscriptionSummary } from '@/lib/subscription/entitlements';

export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  // Public mode: plan prices and trial availability for the activation screen.
  if (req.nextUrl.searchParams.get('mode') === 'public') {
    const sub = resolveSubscription();
    return NextResponse.json({ ok: true, pricing: getPricingConfig(), status: sub.status, trialAvailable: sub.status === 'none' });
  }
  const session = await getServerLanSession();
  if (isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'سجّل الدخول أولاً.' }, { status: 401 });
  }
  const summary = subscriptionSummary();
  // Billing detail (per-feature usage, model mix) is for clinic administrators only.
  if (!hasClinicPermission(session.role, 'manage_users_permissions')) {
    return NextResponse.json({
      ok: true,
      status: summary.status,
      planId: summary.planId,
      features: summary.features,
      trialDaysLeft: summary.trialDaysLeft,
      usage: { aiPercent: summary.usage.aiPercent, whatsappPercent: summary.usage.whatsappPercent },
      alertPercent: summary.alertPercent,
    });
  }
  return NextResponse.json({ ok: true, ...summary });
}

async function handlePOST(req: NextRequest) {
  let body: { action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 });
  }
  if (body.action === 'start_trial') {
    const sub = resolveSubscription();
    if (sub.status === 'active' || sub.status === 'trial') {
      return NextResponse.json({ ok: true, status: sub.status });
    }
    if (sub.status !== 'none') {
      return NextResponse.json({ ok: false, error: 'التجربة المجانية استُخدمت سابقاً على هذا الجهاز. يرجى تفعيل اشتراك.' }, { status: 409 });
    }
    startTrialOnce();
    const after = resolveSubscription();
    return NextResponse.json({ ok: true, status: after.status, expiresAt: after.expiresAt, trialDaysLeft: after.trialDaysLeft });
  }
  return NextResponse.json({ ok: false, error: 'Unsupported action.' }, { status: 400 });
}

export async function GET(req: NextRequest) {
  return withStores([superAdminStore, subscriptionStateStore], () => handleGET(req));
}
export async function POST(req: NextRequest) {
  return withStores([superAdminStore, subscriptionStateStore], () => handlePOST(req));
}
