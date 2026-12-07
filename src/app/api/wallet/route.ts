// Clinic "Usage & Credits": balances, credit packages, top-up requests,
// receipts and usage history. LOGOS Units and IQD prices only: never tokens,
// models, provider costs or LOGOS margins. Clinic administrators only.
// Top-ups stay pending until LOGOS confirms the payment; nothing is credited here.

import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { superAdminStore } from '@/lib/super-admin-store';
import { subscriptionStateStore } from '@/lib/subscription/usage-store';
import { clinicNamespace } from '@/lib/persistence/document-store';
import { createSupabaseWalletRunner } from '@/lib/wallet/ledger';
import { ClinicCredits, isPaymentMethod } from '@/lib/wallet/credits';
import { walletModeEnabled, walletSummary } from '@/lib/wallet/usage-gate';

export const runtime = 'nodejs';

const ERR = {
  signIn: { ar: 'سجّل الدخول أولاً.', en: 'Sign in first.' },
  forbidden: { ar: 'هذه الصفحة لمدير العيادة فقط.', en: 'Clinic administrators only.' },
  unavailable: { ar: 'تعذر الوصول إلى خدمة الرصيد الآن. حاول لاحقاً.', en: 'The credit service cannot be reached right now. Try again later.' },
  tooMany: { ar: 'لديك 5 طلبات شحن قيد المراجعة. انتظر مراجعتها قبل طلب جديد.', en: 'You already have 5 top-up requests waiting for review.' },
  package: { ar: 'هذه الباقة غير متاحة الآن.', en: 'This package is not available now.' },
  method: { ar: 'اختر طريقة الدفع.', en: 'Choose a payment method.' },
  reference: { ar: 'رقم الحوالة غير صالح.', en: 'Invalid transfer reference.' },
  notPending: { ar: 'لا يمكن تعديل طلب تمت مراجعته.', en: 'This request has already been reviewed.' },
  notFound: { ar: 'الطلب غير موجود.', en: 'Request not found.' },
} as const;

function err(key: keyof typeof ERR, status: number) {
  return NextResponse.json({ ok: false, error: ERR[key].ar, errorEn: ERR[key].en }, { status });
}

async function guard() {
  const session = await getServerLanSession();
  if (isAnonymousSession(session)) return { ok: false, res: err('signIn', 401) } as const;
  if (!hasClinicPermission(session.role, 'manage_users_permissions')) return { ok: false, res: err('forbidden', 403) } as const;
  return { ok: true, session } as const;
}

function credits(): ClinicCredits | null {
  if (!walletModeEnabled()) return null;
  const runner = createSupabaseWalletRunner();
  return runner ? new ClinicCredits(runner, clinicNamespace()) : null;
}

async function handleGET(): Promise<Response> {
  const g = await guard();
  if (!g.ok) return g.res;
  const c = credits();
  if (!c) return NextResponse.json({ ok: true, mode: 'quota' });
  const summary = await walletSummary();
  try {
    const [packages, purchases, aiHistory, waHistory] = await Promise.all([
      c.packages(),
      c.purchases(50),
      c.history('ai'),
      c.history('whatsapp'),
    ]);
    return NextResponse.json({
      ok: true,
      mode: 'wallet',
      balances: summary ? { ai: summary.ai, whatsapp: summary.whatsapp, unavailable: Boolean(summary.error) } : null,
      packages,
      purchases,
      history: { ai: aiHistory, whatsapp: waHistory },
    });
  } catch (e) {
    console.warn('[LOGOS credits] read failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({
      ok: true,
      mode: 'wallet',
      balances: summary ? { ai: summary.ai, whatsapp: summary.whatsapp, unavailable: Boolean(summary.error) } : null,
      packages: [],
      purchases: [],
      history: null,
      creditsUnavailable: true,
    });
  }
}

async function handlePOST(req: NextRequest): Promise<Response> {
  const g = await guard();
  if (!g.ok) return g.res;
  const c = credits();
  if (!c) return err('unavailable', 503);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 });
  }
  try {
    if (body.action === 'request-purchase') {
      if (!isPaymentMethod(body.paymentMethod)) return err('method', 400);
      const key = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return NextResponse.json({ ok: false, error: 'Invalid request key.' }, { status: 400 });
      const r = await c.requestPurchase({
        packageId: String(body.packageId ?? ''),
        idempotencyKey: `clinic-${key}`,
        requestedBy: `${g.session.displayName || g.session.userId}`.slice(0, 80),
        paymentMethod: body.paymentMethod,
      });
      if (!r.ok) return err(r.code === 'TOO_MANY_PENDING' ? 'tooMany' : 'package', 409);
      return NextResponse.json({ ok: true, purchaseId: r.purchaseId, status: r.status });
    }
    if (body.action === 'attach-reference') {
      const ref = typeof body.reference === 'string' ? body.reference.trim() : '';
      if (ref.length < 3 || ref.length > 120) return err('reference', 400);
      const r = await c.attachPaymentReference(String(body.purchaseId ?? ''), ref);
      if (!r.ok) return err(r.code === 'PURCHASE_NOT_PENDING' ? 'notPending' : 'notFound', r.code === 'PURCHASE_NOT_PENDING' ? 409 : 404);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ ok: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/invalid input syntax for type uuid/i.test(message)) return err('notFound', 404);
    console.warn('[LOGOS credits] write failed:', message);
    return err('unavailable', 503);
  }
}

export async function GET() {
  return withStores([superAdminStore, subscriptionStateStore], () => handleGET());
}
export async function POST(req: NextRequest) {
  return withStores([superAdminStore, subscriptionStateStore], () => handlePOST(req));
}
