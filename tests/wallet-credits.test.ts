import { beforeEach, describe, expect, it } from 'vitest';
import { WalletLedger, WalletOwnerOps } from '@/lib/wallet/ledger';
import { ClinicCredits, WalletControlRoom } from '@/lib/wallet/credits';
import { createWalletDb, currentPeriod } from './helpers/pglite-wallet';

let env: Awaited<ReturnType<typeof createWalletDb>>;
let room: WalletControlRoom;
let owner: WalletOwnerOps;
let clinicA: ClinicCredits;
let clinicB: ClinicCredits;

const AI_SMALL = {
  id: 'ai-small',
  kind: 'ai' as const,
  nameAr: 'ذكاء صغير',
  nameEn: 'AI small',
  units: 500,
  priceIqd: 25_000,
  validityDays: 90,
  estimatedCostIqd: 10_000,
  targetMarginPct: 55,
  active: true,
  sortOrder: 1,
};

beforeEach(async () => {
  env = await createWalletDb();
  room = new WalletControlRoom(env.runner);
  owner = new WalletOwnerOps(env.runner);
  clinicA = new ClinicCredits(env.runner, 'clinic-a');
  clinicB = new ClinicCredits(env.runner, 'clinic-b');
  await room.upsertPackage('owner', 'launch packages', AI_SMALL);
});

async function buy(c: ClinicCredits, key: string, pkg = 'ai-small') {
  const r = await c.requestPurchase({ packageId: pkg, idempotencyKey: key, requestedBy: 'dr-a', paymentMethod: 'zaincash' });
  if (!r.ok) throw new Error(r.code);
  return r.purchaseId;
}

describe('packages', () => {
  it('owner creates and edits a package; every change is audited with before/after', async () => {
    const r = await room.upsertPackage('owner', 'price change', { ...AI_SMALL, priceIqd: 30_000 });
    expect(r.created).toBe(false);
    expect(r.package.priceIqd).toBe(30_000);
    expect(r.package.marginPct).toBeCloseTo(66.67, 2);
    const audit = await room.audit();
    expect(audit.map((a) => a.action)).toEqual(['UPDATE_PACKAGE', 'CREATE_PACKAGE']);
    expect((audit[0].details.before as { priceIqd: number }).priceIqd).toBe(25_000);
    expect(audit[0].reason).toBe('price change');
  });

  it('clinics see active packages without cost or margin', async () => {
    await room.upsertPackage('owner', 'retire', { ...AI_SMALL, id: 'ai-old', active: false });
    const list = await clinicA.packages();
    expect(list.map((p) => p.id)).toEqual(['ai-small']);
    const keys = Object.keys(list[0]);
    expect(keys).not.toContain('estimatedCostIqd');
    expect(keys).not.toContain('targetMarginPct');
    expect(keys).not.toContain('marginPct');
    expect(JSON.stringify(list)).not.toMatch(/cost|margin|updatedBy/i);
    expect((await room.packages()).map((p) => p.id).sort()).toEqual(['ai-old', 'ai-small']);
  });

  it('rejects bad input and changes without a reason', async () => {
    await expect(room.upsertPackage('owner', 'x', AI_SMALL)).rejects.toThrow(/reason/);
    await expect(room.upsertPackage('owner', 'bad id', { ...AI_SMALL, id: 'Bad Id!' })).rejects.toThrow(/package id/);
    await expect(room.upsertPackage('owner', 'free?', { ...AI_SMALL, priceIqd: 0 })).rejects.toThrow(/price/);
    await expect(room.upsertPackage('owner', 'no name', { ...AI_SMALL, nameEn: ' ' })).rejects.toThrow(/names/);
    await expect(room.upsertPackage('owner', 'margin', { ...AI_SMALL, targetMarginPct: 120 })).rejects.toThrow(/margin/);
  });
});

describe('top-ups', () => {
  it('pending -> clinic adds reference -> owner confirms -> receipt, units credited, reference kept', async () => {
    const id = await buy(clinicA, 'buy-000001');
    expect((await clinicA.attachPaymentReference(id, 'ZC-778899')).ok).toBe(true);
    const confirmed = await owner.confirmPurchase({ purchaseId: id, adminId: 'owner', reason: 'transfer received', paymentFeeIqd: 500 });
    expect(confirmed.ok).toBe(true);
    const [p] = await clinicA.purchases();
    expect(p.status).toBe('confirmed');
    expect(p.paymentReference).toBe('ZC-778899');
    expect(p.receiptNumber).toBeGreaterThanOrEqual(1000);
    expect(p.expiresAt).toBeTruthy();
    expect(Object.keys(p)).not.toContain('estimatedCostIqd');
    expect(Object.keys(p)).not.toContain('paymentFeeIqd');
    expect((await new WalletLedger(env.runner, 'clinic-a').balance('ai')).purchased).toBe(500);
  });

  it('a reference cannot be added to another clinic\'s or a decided purchase', async () => {
    const id = await buy(clinicA, 'buy-000002');
    expect(await clinicB.attachPaymentReference(id, 'ZC-1')).toMatchObject({ ok: false, code: 'PURCHASE_NOT_FOUND' });
    await owner.rejectPurchase({ purchaseId: id, adminId: 'owner', reason: 'no transfer found' });
    expect(await clinicA.attachPaymentReference(id, 'ZC-123')).toMatchObject({ ok: false, code: 'PURCHASE_NOT_PENDING' });
    const [p] = await clinicA.purchases();
    expect(p.status).toBe('rejected');
    expect(p.decisionNote).toBe('no transfer found');
  });

  it('allows at most 5 pending requests per clinic', async () => {
    for (let i = 0; i < 5; i++) await buy(clinicA, `buy-pend-${i}`);
    const sixth = await clinicA.requestPurchase({ packageId: 'ai-small', idempotencyKey: 'buy-pend-5', requestedBy: 'x', paymentMethod: 'cash' });
    expect(sixth).toEqual({ ok: false, code: 'TOO_MANY_PENDING' });
    // a retry of an existing request is still answered
    expect((await clinicA.requestPurchase({ packageId: 'ai-small', idempotencyKey: 'buy-pend-0', requestedBy: 'x', paymentMethod: 'cash' })).ok).toBe(true);
    // other clinics are not affected
    expect((await clinicB.requestPurchase({ packageId: 'ai-small', idempotencyKey: 'buy-b-0001', requestedBy: 'x', paymentMethod: 'cash' })).ok).toBe(true);
  });

  it('each clinic sees only its own purchases; the owner sees all with internal fields', async () => {
    await buy(clinicA, 'buy-a-0001');
    await buy(clinicB, 'buy-b-0001');
    expect((await clinicA.purchases()).length).toBe(1);
    const all = await room.purchases();
    expect(all.map((p) => p.clinicId).sort()).toEqual(['clinic-a', 'clinic-b']);
    expect(all[0].estimatedCostIqd).toBe(10_000);
    expect((await room.purchases({ status: 'pending', clinicId: 'clinic-b' })).length).toBe(1);
    await expect(env.runner.call('logos_list_purchases', { p_clinic: null, p_status: null, p_limit: 10, p_internal: false })).rejects.toThrow(/clinic id/);
  });
});

describe('contribution report', () => {
  it('revenue - estimated cost - payment fees, per package, for confirmed purchases in the period', async () => {
    await room.upsertPackage('owner', 'whatsapp pack', { ...AI_SMALL, id: 'wa-1000', kind: 'whatsapp', units: 1000, priceIqd: 40_000, estimatedCostIqd: 30_000 });
    const a = await buy(clinicA, 'buy-r-0001');
    const b = await buy(clinicB, 'buy-r-0002');
    const w = await buy(clinicA, 'buy-r-0003', 'wa-1000');
    const r = await buy(clinicB, 'buy-r-0004');
    await buy(clinicB, 'buy-r-0005'); // stays pending
    await owner.confirmPurchase({ purchaseId: a, adminId: 'owner', reason: 'paid', paymentFeeIqd: 500 });
    await owner.confirmPurchase({ purchaseId: b, adminId: 'owner', reason: 'paid' });
    await owner.confirmPurchase({ purchaseId: w, adminId: 'owner', reason: 'paid', paymentFeeIqd: 1000 });
    await owner.rejectPurchase({ purchaseId: r, adminId: 'owner', reason: 'not paid' });

    const now = Date.now();
    const rep = await room.report(new Date(now - 86_400_000), new Date(now + 86_400_000));
    expect(rep.totals).toEqual({ purchases: 3, revenueIqd: 90_000, estimatedCostIqd: 50_000, paymentFeesIqd: 1_500, contributionIqd: 38_500 });
    const ai = rep.byPackage.find((p) => p.packageId === 'ai-small')!;
    expect(ai).toMatchObject({ purchases: 2, units: 1000, revenueIqd: 50_000, contributionIqd: 29_500 });
    expect(ai.marginPct).toBe(59);
    expect(rep.pending).toEqual({ purchases: 1, valueIqd: 25_000 });

    const earlier = await room.report(new Date(now - 10 * 86_400_000), new Date(now - 5 * 86_400_000));
    expect(earlier.totals.purchases).toBe(0);
  });
});

describe('usage history', () => {
  it('shows charges per feature and credits, in units only', async () => {
    const wallet = new WalletLedger(env.runner, 'clinic-a');
    await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(), actor: 'system' });
    for (const [feature, used] of [['ai_clinical_copilot', 4], ['ai_clinical_copilot', 3], ['ai_autotyping', 1]] as const) {
      const h = await wallet.reserve({ kind: 'ai', units: 5, idempotencyKey: `h-${feature}-${used}`, feature });
      if (!h.ok) throw new Error('reserve');
      await wallet.settle(h.reservationId, used);
    }
    const failed = await wallet.reserve({ kind: 'ai', units: 5, idempotencyKey: 'h-failed-1', feature: 'ai_voice_documentation' });
    if (failed.ok) await wallet.release(failed.reservationId, 'provider down');

    const hist = await clinicA.history('ai', new Date(Date.now() - 86_400_000));
    expect(hist.byFeature).toEqual([
      { feature: 'ai_clinical_copilot', units: 7, uses: 2 },
      { feature: 'ai_autotyping', units: 1, uses: 1 },
    ]);
    expect(hist.entries.filter((e) => e.type === 'usage').map((e) => e.units).sort()).toEqual([-1, -3, -4]);
    expect(hist.entries.some((e) => e.type === 'renew_included' && e.units === 100)).toBe(true);
    expect(JSON.stringify(hist)).not.toMatch(/token|model|provider|reason/i);
    expect((await clinicB.history('ai')).entries).toEqual([]);
  });
});

describe('unit rates and policies', () => {
  it('owner sets rates and policies with audit; validation applies', async () => {
    await room.setUnitRate('owner', 'copilot cost update', { kind: 'ai', task: 'ai_clinical_copilot', unitsPerUse: 3, per1kTokens: 1.5 });
    await room.setUnitRate('owner', 'copilot cost update', { kind: 'ai', task: 'ai_clinical_copilot', unitsPerUse: 2, per1kTokens: 1 });
    const rates = await room.unitRates();
    expect(rates).toHaveLength(1);
    expect(rates[0]).toMatchObject({ kind: 'ai', task: 'ai_clinical_copilot', unitsPerUse: 2, per1kTokens: 1 });
    await expect(room.setUnitRate('owner', 'bad', { kind: 'ai', task: 'x', unitsPerUse: 1, per1kTokens: 0 })).rejects.toThrow(/task/);
    await expect(room.setUnitRate('owner', 'neg', { kind: 'ai', task: 'ai_x', unitsPerUse: -1, per1kTokens: 0 })).rejects.toThrow(/between/);

    await room.setPolicy('owner', 'clinic asked', { clinicId: 'clinic-a', consumptionOrder: 'purchased_first', rolloverIncluded: true, reservationTtlSeconds: 600 });
    const pol = await room.policies();
    expect(pol[0].clinicId).toBe('*');
    expect(pol.find((p) => p.clinicId === 'clinic-a')).toMatchObject({ consumptionOrder: 'purchased_first', rolloverIncluded: true });
    await expect(room.setPolicy('owner', 'ttl', { clinicId: '*', consumptionOrder: 'included_first', rolloverIncluded: false, reservationTtlSeconds: 5 })).rejects.toThrow(/timeout/);
    const actions = (await room.audit()).map((a) => a.action);
    expect(actions.filter((a) => a === 'SET_UNIT_RATE')).toHaveLength(2);
    expect(actions).toContain('SET_WALLET_POLICY');
  });
});

describe('access', () => {
  it('none of the new functions can be run by anon or authenticated', async () => {
    for (const role of ['anon', 'authenticated']) {
      await env.db.exec(`set role ${role}`);
      for (const q of [
        `select public.logos_list_packages(true)`,
        `select public.logos_list_purchases(null, null, 10, true)`,
        `select public.logos_contribution_report(now() - interval '1 day', now())`,
        `select public.logos_list_admin_audit(10)`,
        `select public.logos_wallet_history('clinic-a', 'ai', null, 10)`,
      ]) {
        await expect(env.db.query(q)).rejects.toThrow(/permission denied/);
      }
      await env.db.exec('reset role');
    }
  });
});
