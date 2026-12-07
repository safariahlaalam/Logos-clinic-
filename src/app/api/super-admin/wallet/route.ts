// Owner control room for LOGOS Unit wallets: packages (with internal cost and
// margin), top-up review, manual credits, unit rates, policies, contribution
// report and the wallet audit. Owner key only. Every change needs a reason.

import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedOwner, OWNER_ADMIN_ID } from '@/lib/super-admin-auth';
import { createSupabaseWalletRunner, newIdempotencyKey, WalletOwnerOps, type WalletKind } from '@/lib/wallet/ledger';
import { WalletControlRoom, type PurchaseStatus } from '@/lib/wallet/credits';
import { DEFAULT_RATE_TABLE } from '@/lib/wallet/unit-rates';
import { invalidateRateTable } from '@/lib/wallet/usage-gate';
import { walletModeEnabled } from '@/lib/wallet/mode';
import { FEATURES } from '@/lib/subscription/catalog';

export const runtime = 'nodejs';

const AI_TASKS = [...FEATURES.filter((f) => f.usesAi).map((f) => ({ id: f.id, nameAr: f.nameAr, nameEn: f.nameEn })), { id: 'default', nameAr: 'أي ميزة أخرى', nameEn: 'Any other feature' }];
const WHATSAPP_TASKS = [
  { id: 'utility', nameAr: 'قالب خدمي (تذكير موعد)', nameEn: 'Utility template (appointment reminder)' },
  { id: 'authentication', nameAr: 'قالب تحقق', nameEn: 'Authentication template' },
  { id: 'marketing', nameAr: 'قالب تسويقي', nameEn: 'Marketing template' },
];

function deny() {
  return NextResponse.json({ ok: false, error: 'غير مصرح بالوصول' }, { status: 401 });
}

function services() {
  const runner = createSupabaseWalletRunner();
  if (!runner) return null;
  return { room: new WalletControlRoom(runner), ops: new WalletOwnerOps(runner) };
}

const notConfigured = () =>
  NextResponse.json({
    ok: true,
    configured: false,
    walletMode: false,
    message: 'Supabase is not configured on this server: wallets, packages and top-ups are unavailable here.',
  });

/** Validation errors from the SQL functions start with "LOGOS:"; anything else is a service problem. */
function failure(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const m = /LOGOS: ([^"\n]+)/.exec(message);
  if (m) return NextResponse.json({ ok: false, error: m[1] }, { status: 400 });
  console.error('[owner wallet]', message);
  const missing = /function .* does not exist|Could not find the function|PGRST202/i.test(message);
  return NextResponse.json(
    {
      ok: false,
      error: missing
        ? 'Wallet functions are missing: run supabase/migrations/20261207000000_logos_wallet_ledger.sql then 20261208000000_logos_wallet_admin.sql.'
        : 'Wallet service unavailable. Try again.',
    },
    { status: 503 }
  );
}

function monthRange(now = new Date()) {
  return { from: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), to: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)) };
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedOwner(req)) return deny();
  const s = services();
  if (!s) return notConfigured();
  try {
    const { from, to } = monthRange();
    const [packages, pending, recent, rates, policies, report, audit] = await Promise.all([
      s.room.packages(),
      s.room.purchases({ status: 'pending', limit: 200 }),
      s.room.purchases({ limit: 50 }),
      s.room.unitRates(),
      s.room.policies(),
      s.room.report(from, to),
      s.room.audit(50),
    ]);
    return NextResponse.json({
      ok: true,
      configured: true,
      walletMode: walletModeEnabled(),
      packages,
      pending,
      recent,
      rates,
      defaultRates: DEFAULT_RATE_TABLE,
      tasks: { ai: AI_TASKS, whatsapp: WHATSAPP_TASKS },
      policies,
      report,
      audit,
    });
  } catch (err) {
    return failure(err);
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const kindOf = (v: unknown): WalletKind | null => (v === 'ai' || v === 'whatsapp' ? v : null);

export async function POST(req: NextRequest) {
  if (!isAuthorizedOwner(req)) return deny();
  const s = services();
  if (!s) return NextResponse.json({ ok: false, error: 'Supabase is not configured on this server.' }, { status: 503 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 });
  }
  const reason = str(body.reason);
  const readOnly = body.action === 'report' || body.action === 'list-purchases';
  if (!readOnly && reason.length < 3) {
    return NextResponse.json({ ok: false, error: 'اكتب سبباً واضحاً (3 أحرف على الأقل). / A reason is required.' }, { status: 400 });
  }
  try {
    switch (body.action) {
      case 'upsert-package': {
        const pkg = (body.package ?? {}) as Record<string, unknown>;
        const r = await s.room.upsertPackage(OWNER_ADMIN_ID, reason, { ...pkg, id: str(pkg.id) });
        return NextResponse.json(r);
      }
      case 'confirm-purchase': {
        const fee = Number(body.paymentFeeIqd ?? 0);
        if (!Number.isSafeInteger(fee) || fee < 0) return NextResponse.json({ ok: false, error: 'Invalid payment fee.' }, { status: 400 });
        const r = await s.ops.confirmPurchase({
          purchaseId: str(body.purchaseId),
          adminId: OWNER_ADMIN_ID,
          reason,
          paymentReference: str(body.paymentReference) || undefined,
          paymentFeeIqd: fee,
        });
        return NextResponse.json(r, { status: r.ok ? 200 : 409 });
      }
      case 'reject-purchase': {
        const r = await s.ops.rejectPurchase({ purchaseId: str(body.purchaseId), adminId: OWNER_ADMIN_ID, reason });
        return NextResponse.json(r, { status: r.ok ? 200 : 409 });
      }
      case 'reverse-lot': {
        const r = await s.ops.reverseLot({ lotId: str(body.lotId), adminId: OWNER_ADMIN_ID, reason });
        return NextResponse.json(r);
      }
      case 'manual-credit': {
        const kind = kindOf(body.kind);
        const units = Number(body.units);
        const validity = body.validityDays === '' || body.validityDays == null ? undefined : Number(body.validityDays);
        const clinicId = str(body.clinicId);
        if (!kind || !Number.isSafeInteger(units) || units <= 0 || units > 10_000_000) {
          return NextResponse.json({ ok: false, error: 'Choose AI or WhatsApp and a whole number of units.' }, { status: 400 });
        }
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(clinicId)) return NextResponse.json({ ok: false, error: 'Invalid clinic id.' }, { status: 400 });
        if (validity !== undefined && (!Number.isSafeInteger(validity) || validity <= 0)) {
          return NextResponse.json({ ok: false, error: 'Validity must be a whole number of days.' }, { status: 400 });
        }
        const key = str(body.idempotencyKey) || newIdempotencyKey('manual');
        const r = await s.ops.manualCredit({ clinicId, kind, units, adminId: OWNER_ADMIN_ID, reason, idempotencyKey: key, validityDays: validity });
        return NextResponse.json(r);
      }
      case 'set-rate': {
        const kind = kindOf(body.kind);
        if (!kind) return NextResponse.json({ ok: false, error: 'Invalid kind.' }, { status: 400 });
        await s.room.setUnitRate(OWNER_ADMIN_ID, reason, {
          kind,
          task: str(body.task),
          unitsPerUse: Number(body.unitsPerUse),
          per1kTokens: Number(body.per1kTokens ?? 0),
        });
        invalidateRateTable();
        return NextResponse.json({ ok: true });
      }
      case 'set-policy': {
        const order = body.consumptionOrder === 'purchased_first' ? 'purchased_first' : 'included_first';
        await s.room.setPolicy(OWNER_ADMIN_ID, reason, {
          clinicId: str(body.clinicId) || '*',
          consumptionOrder: order,
          rolloverIncluded: Boolean(body.rolloverIncluded),
          reservationTtlSeconds: Number(body.reservationTtlSeconds),
        });
        return NextResponse.json({ ok: true });
      }
      case 'report': {
        const from = new Date(str(body.from));
        const to = new Date(str(body.to));
        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
          return NextResponse.json({ ok: false, error: 'Invalid dates.' }, { status: 400 });
        }
        return NextResponse.json({ ok: true, report: await s.room.report(from, to) });
      }
      case 'list-purchases': {
        const status = ['pending', 'confirmed', 'rejected', 'reversed'].includes(str(body.status)) ? (str(body.status) as PurchaseStatus) : undefined;
        const clinicId = str(body.clinicId) || undefined;
        return NextResponse.json({ ok: true, purchases: await s.room.purchases({ status, clinicId, limit: 200 }) });
      }
      default:
        return NextResponse.json({ ok: false, error: 'Unsupported action.' }, { status: 400 });
    }
  } catch (err) {
    return failure(err);
  }
}
