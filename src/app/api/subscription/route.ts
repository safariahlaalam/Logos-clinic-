import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { superAdminStore, getPricingConfig } from '@/lib/super-admin-store';
import { subscriptionStateStore, startTrialOnce } from '@/lib/subscription/usage-store';
import { resolveSubscription, subscriptionSummary } from '@/lib/subscription/entitlements';
import { walletSummary } from '@/lib/wallet/usage-gate';
import { clinicPricingView } from '@/lib/subscription/catalog';

type AlertLevel = 0 | 80 | 90 | 100;
const levelFromPercent = (p: number): AlertLevel => (p >= 100 ? 100 : p >= 90 ? 90 : p >= 80 ? 80 : 0);

export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  // Public mode: plan prices and trial availability for the activation screen.
  if (req.nextUrl.searchParams.get('mode') === 'public') {
    const sub = resolveSubscription();
    return NextResponse.json({ ok: true, pricing: clinicPricingView(getPricingConfig()), status: sub.status, trialAvailable: sub.status === 'none' });
  }
  const session = await getServerLanSession();
  if (isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'سجّل الدخول أولاً.' }, { status: 401 });
  }
  const summary = subscriptionSummary();
  const wallet = await walletSummary();
  // 80 / 90 / 100 % usage levels shown to every signed-in role (in-app alerts).
  const alerts: { ai: AlertLevel; whatsapp: AlertLevel; walletUnavailable?: boolean } = wallet
    ? {
        ai: wallet.ai?.alertLevel ?? 0,
        whatsapp: wallet.whatsapp?.alertLevel ?? 0,
        ...(wallet.error ? { walletUnavailable: true } : {}),
      }
    : {
        ai: summary.planId && summary.features.some((f) => f.startsWith('ai_')) ? levelFromPercent(summary.usage.aiPercent) : 0,
        whatsapp: summary.planId ? levelFromPercent(summary.usage.whatsappPercent) : 0,
      };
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
      alerts,
      usageMode: wallet ? 'wallet' : 'quota',
    });
  }
  return NextResponse.json({ ok: true, ...summary, alerts, usageMode: wallet ? 'wallet' : 'quota', wallet });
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
