import { beforeEach, describe, expect, it } from 'vitest';
import { WalletLedger, WalletOwnerOps, newIdempotencyKey } from '@/lib/wallet/ledger';
import { createWalletDb, currentPeriod } from './helpers/pglite-wallet';

type Env = Awaited<ReturnType<typeof createWalletDb>>;

let env: Env;
let wallet: WalletLedger;
let owner: WalletOwnerOps;

async function seedPackages() {
  await env.db.exec(`
    insert into public.logos_credit_packages (id, kind, name_ar, name_en, units, price_iqd, validity_days, estimated_cost_iqd, target_margin_pct)
    values ('ai-starter', 'ai', 'باقة البداية', 'Starter', 500, 25000, 90, 11000, 50),
           ('ai-forever', 'ai', 'دائمة', 'No expiry', 200, 12000, null, 5000, 50),
           ('wa-starter', 'whatsapp', 'واتساب', 'WhatsApp Starter', 300, 15000, 180, 9000, 30),
           ('old', 'ai', 'قديمة', 'Retired', 10, 1000, null, 0, null);
    update public.logos_credit_packages set active = false where id = 'old';
  `);
}

async function expectLedgerMatches(clinic = 'clinic-a', kind: 'ai' | 'whatsapp' = 'ai') {
  const b = await new WalletLedger(env.runner, clinic).balance(kind);
  expect(await env.ledgerSum(clinic, kind)).toBe(b.available);
  return b;
}

beforeEach(async () => {
  env = await createWalletDb();
  wallet = new WalletLedger(env.runner, 'clinic-a');
  owner = new WalletOwnerOps(env.runner);
  await seedPackages();
});

describe('migration', () => {
  it('can be run a second time without errors or data loss', async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(), actor: 't' });
    await env.db.exec(env.sql);
    expect((await wallet.balance('ai')).included).toBe(100);
  });

  it('keeps the ledger and admin audit append-only', async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(), actor: 't' });
    await expect(env.db.exec('update public.logos_wallet_ledger set units = 999')).rejects.toThrow(/append-only/);
    await expect(env.db.exec('delete from public.logos_wallet_ledger')).rejects.toThrow(/append-only/);
    await owner.manualCredit({ clinicId: 'clinic-a', kind: 'ai', units: 5, adminId: 'owner', reason: 'goodwill', idempotencyKey: 'manual-0001' });
    await expect(env.db.exec('delete from public.logos_admin_audit')).rejects.toThrow(/append-only/);
  });

  it('gives no access to anon or authenticated roles', async () => {
    const grants = await env.all<{ grantee: string }>(
      `select distinct grantee from information_schema.role_table_grants
        where table_name like 'logos_%' and grantee in ('anon', 'authenticated')`
    );
    expect(grants).toEqual([]);
    const fnGrants = await env.all<{ grantee: string }>(
      `select distinct grantee from information_schema.role_routine_grants
        where routine_name like 'logos%' and grantee in ('anon', 'authenticated', 'PUBLIC')`
    );
    expect(fnGrants).toEqual([]);
  });
});

describe('monthly included balance', () => {
  it('renews once per period; a repeat call changes nothing', async () => {
    const p = currentPeriod();
    const first = await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...p, actor: 't' });
    const again = await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...p, actor: 't' });
    expect(first.renewed).toBe(true);
    expect(again.renewed).toBe(false);
    expect(again.balance.included).toBe(100);
    await expectLedgerMatches();
  });

  it('resets on the next period without rollover, adds with rollover', async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(-30), actor: 't' });
    const r = await wallet.reserve({ kind: 'ai', units: 40, idempotencyKey: newIdempotencyKey() });
    expect(r.ok).toBe(true);
    await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(), actor: 't' });
    expect((await wallet.balance('ai')).included).toBe(100); // the 60 left over did not carry over

    await env.db.exec(`update public.logos_wallet_policies set rollover_included = true where clinic_id = '*'`);
    await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(30), actor: 't' });
    expect((await wallet.balance('ai')).included).toBe(200);
    await expectLedgerMatches();
  });

  it('refuses an older period than the current one', async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(), actor: 't' });
    await expect(wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(-30), actor: 't' })).rejects.toThrow(/older/);
  });
});

describe('reserve / settle / release', () => {
  beforeEach(async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 50, ...currentPeriod(), actor: 't' });
  });

  it('holds units, charges the measured amount and returns the rest', async () => {
    const r = await wallet.reserve({ kind: 'ai', units: 20, idempotencyKey: newIdempotencyKey(), feature: 'scribe' });
    if (!r.ok) throw new Error('expected ok');
    expect(r.balance.available).toBe(30);
    expect(r.balance.held).toBe(20);
    const s = await wallet.settle(r.reservationId, 7, { tokens: 1234 });
    if (!s.ok) throw new Error('expected ok');
    expect(s.charged).toBe(7);
    expect(s.balance.available).toBe(43);
    expect(s.balance.held).toBe(0);
    await expectLedgerMatches();
  });

  it('never charges more than was held, and records the difference', async () => {
    const r = await wallet.reserve({ kind: 'ai', units: 5, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    const s = await wallet.settle(r.reservationId, 9);
    if (!s.ok) throw new Error('expected ok');
    expect(s.charged).toBe(5);
    expect(s.uncharged).toBe(4);
    expect(s.balance.available).toBe(45);
  });

  it('refuses a reservation larger than the balance and changes nothing', async () => {
    const r = await wallet.reserve({ kind: 'ai', units: 51, idempotencyKey: newIdempotencyKey() });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.code).toBe('INSUFFICIENT_UNITS');
    expect(r.available).toBe(50);
    expect((await wallet.balance('ai')).available).toBe(50);
    expect((await env.one<{ n: number }>('select count(*)::int as n from public.logos_wallet_reservations'))!.n).toBe(0);
  });

  it('release returns everything; settle after release is refused', async () => {
    const r = await wallet.reserve({ kind: 'ai', units: 30, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    const rel = await wallet.release(r.reservationId, 'provider timeout');
    expect(rel.ok).toBe(true);
    expect(rel.balance.available).toBe(50);
    const again = await wallet.release(r.reservationId, 'retry');
    expect(again.ok && again.replayed).toBe(true);
    const s = await wallet.settle(r.reservationId, 3);
    expect(s.ok).toBe(false);
    expect((await wallet.balance('ai')).available).toBe(50);
    await expectLedgerMatches();
  });

  it('settle is idempotent and release after settle is refused', async () => {
    const r = await wallet.reserve({ kind: 'ai', units: 10, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    await wallet.settle(r.reservationId, 4);
    const twice = await wallet.settle(r.reservationId, 4);
    expect(twice.ok && twice.replayed && twice.charged).toBe(4);
    const rel = await wallet.release(r.reservationId, 'late');
    expect(rel.ok).toBe(false);
    expect((await wallet.balance('ai')).available).toBe(46);
    await expectLedgerMatches();
  });

  it('the same idempotency key returns the same reservation (no double hold)', async () => {
    const key = newIdempotencyKey();
    const a = await wallet.reserve({ kind: 'ai', units: 10, idempotencyKey: key });
    const b = await wallet.reserve({ kind: 'ai', units: 10, idempotencyKey: key });
    if (!a.ok || !b.ok) throw new Error('expected ok');
    expect(b.reservationId).toBe(a.reservationId);
    expect(b.replayed).toBe(true);
    expect(b.balance.available).toBe(40);
    await expect(wallet.reserve({ kind: 'ai', units: 11, idempotencyKey: key })).rejects.toThrow(/different parameters/);
  });

  it('a timed-out reservation is released automatically (crash recovery)', async () => {
    const r = await wallet.reserve({ kind: 'ai', units: 25, idempotencyKey: newIdempotencyKey(), ttlSeconds: 30 });
    if (!r.ok) throw new Error('expected ok');
    await env.db.query(`update public.logos_wallet_reservations set expires_at = now() - interval '1 second' where id = $1`, [r.reservationId]);
    const b = await wallet.balance('ai');
    expect(b.available).toBe(50);
    expect(b.held).toBe(0);
    const row = await env.one<{ status: string }>('select status from public.logos_wallet_reservations where id = $1', [r.reservationId]);
    expect(row!.status).toBe('expired');
    const s = await wallet.settle(r.reservationId, 5);
    expect(s.ok).toBe(false); // too late to charge
    await expectLedgerMatches();
  });

  it('the scheduled sweep releases timed-out reservations of every clinic', async () => {
    const other = new WalletLedger(env.runner, 'clinic-b');
    await other.renewIncluded({ kind: 'ai', allowance: 10, ...currentPeriod(), actor: 't' });
    const a = await wallet.reserve({ kind: 'ai', units: 5, idempotencyKey: newIdempotencyKey(), ttlSeconds: 30 });
    const b = await other.reserve({ kind: 'ai', units: 5, idempotencyKey: newIdempotencyKey(), ttlSeconds: 30 });
    if (!a.ok || !b.ok) throw new Error('expected ok');
    await env.db.exec(`update public.logos_wallet_reservations set expires_at = now() - interval '1 second'`);
    expect(await owner.expireReservations()).toBe(2);
    expect((await wallet.balance('ai')).available).toBe(50);
    expect((await other.balance('ai')).available).toBe(10);
  });

  it('run() settles on success and releases on failure', async () => {
    const ok = await wallet.run({ kind: 'ai', units: 10, feature: 'copilot' }, async () => ({ value: 'done', usedUnits: 3 }));
    expect(ok.ok && ok.charged).toBe(3);
    await expect(
      wallet.run({ kind: 'ai', units: 10 }, async () => {
        throw new Error('provider down');
      })
    ).rejects.toThrow('provider down');
    expect((await wallet.balance('ai')).available).toBe(47);
    const statuses = await env.all<{ status: string }>('select status from public.logos_wallet_reservations order by created_at');
    expect(statuses.map((s) => s.status)).toEqual(['settled', 'released']);
    await expectLedgerMatches();
  });

  it('included units held in an old period are not returned after a reset', async () => {
    const r = await wallet.reserve({ kind: 'ai', units: 20, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    await wallet.renewIncluded({ kind: 'ai', allowance: 50, ...currentPeriod(30), actor: 't' });
    await wallet.release(r.reservationId, 'failed');
    expect((await wallet.balance('ai')).included).toBe(50); // not 70
    await expectLedgerMatches();
  });
});

describe('consumption order and purchased credit', () => {
  beforeEach(async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 10, ...currentPeriod(), actor: 't' });
  });

  async function buy(pkg: string, key = newIdempotencyKey('buy')) {
    const p = await wallet.createPurchase({ packageId: pkg, idempotencyKey: key, requestedBy: 'clinic admin' });
    if (!p.ok) throw new Error('purchase not created');
    const c = await owner.confirmPurchase({ purchaseId: p.purchaseId, adminId: 'owner', reason: 'transfer received', paymentReference: 'TX-1' });
    if (!c.ok) throw new Error('not confirmed');
    return { purchaseId: p.purchaseId, ...c };
  }

  it('uses included units first, then purchased (default)', async () => {
    await buy('ai-forever');
    const r = await wallet.reserve({ kind: 'ai', units: 15, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    expect(r.balance.included).toBe(0);
    expect(r.balance.purchased).toBe(195);
  });

  it('uses purchased first when the policy says so', async () => {
    await env.db.exec(`update public.logos_wallet_policies set consumption_order = 'purchased_first' where clinic_id = '*'`);
    await buy('ai-forever');
    const r = await wallet.reserve({ kind: 'ai', units: 15, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    expect(r.balance.included).toBe(10);
    expect(r.balance.purchased).toBe(185);
  });

  it('a per-clinic policy overrides the default', async () => {
    await env.db.exec(`insert into public.logos_wallet_policies (clinic_id, consumption_order) values ('clinic-a', 'purchased_first')`);
    await buy('ai-forever');
    const r = await wallet.reserve({ kind: 'ai', units: 5, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    expect(r.balance.included).toBe(10);
  });

  it('spends the credit that expires soonest first', async () => {
    await buy('ai-forever'); // no expiry
    const expiring = await buy('ai-starter'); // 90 days
    await wallet.reserve({ kind: 'ai', units: 10 + 100, idempotencyKey: newIdempotencyKey() });
    const lots = await env.all<{ id: string; units_remaining: number }>('select id, units_remaining from public.logos_credit_lots order by created_at');
    expect(lots.find((l) => l.id === expiring.lotId)!.units_remaining).toBe(400);
    expect(lots.find((l) => l.id !== expiring.lotId)!.units_remaining).toBe(200);
  });

  it('purchased credit survives the monthly reset', async () => {
    await buy('ai-forever');
    await wallet.renewIncluded({ kind: 'ai', allowance: 10, ...currentPeriod(30), actor: 't' });
    const b = await wallet.balance('ai');
    expect(b.purchased).toBe(200);
    expect(b.included).toBe(10);
  });

  it('expired purchased credit leaves the balance with a ledger entry; units are not returned to it', async () => {
    const lot = await buy('ai-starter');
    const r = await wallet.reserve({ kind: 'ai', units: 30, idempotencyKey: newIdempotencyKey() }); // 10 included + 20 from lot
    if (!r.ok) throw new Error('expected ok');
    await env.db.query(`update public.logos_credit_lots set expires_at = now() - interval '1 second' where id = $1`, [lot.lotId]);
    await wallet.release(r.reservationId, 'failed');
    const b = await wallet.balance('ai');
    expect(b.purchased).toBe(0);
    expect(b.included).toBe(10);
    const exp = await env.all(`select * from public.logos_wallet_ledger where entry_type = 'expire_lot'`);
    expect(exp).toHaveLength(1);
    await expectLedgerMatches();
  });

  it('AI and WhatsApp wallets are separate', async () => {
    await buy('wa-starter');
    expect((await wallet.balance('ai')).available).toBe(10);
    expect((await wallet.balance('whatsapp')).available).toBe(300);
    const r = await wallet.reserve({ kind: 'ai', units: 11, idempotencyKey: newIdempotencyKey() });
    expect(r.ok).toBe(false);
  });
});

describe('purchases (owner-confirmed)', () => {
  it('a pending purchase credits nothing; confirmation credits exactly once', async () => {
    const key = newIdempotencyKey('buy');
    const p = await wallet.createPurchase({ packageId: 'ai-starter', idempotencyKey: key, requestedBy: 'admin' });
    if (!p.ok) throw new Error('expected ok');
    expect(p.status).toBe('pending');
    expect((await wallet.balance('ai')).purchased).toBe(0);

    const dup = await wallet.createPurchase({ packageId: 'ai-starter', idempotencyKey: key, requestedBy: 'admin' });
    expect(dup.ok && dup.purchaseId).toBe(p.purchaseId);

    const c1 = await owner.confirmPurchase({ purchaseId: p.purchaseId, adminId: 'owner', reason: 'ZainCash transfer seen', paymentReference: 'ZC-77', paymentFeeIqd: 500 });
    const c2 = await owner.confirmPurchase({ purchaseId: p.purchaseId, adminId: 'owner', reason: 'clicked twice' });
    if (!c1.ok || !c2.ok) throw new Error('expected ok');
    expect(c2.replayed).toBe(true);
    expect(c2.receiptNumber).toBe(c1.receiptNumber);
    expect((await wallet.balance('ai')).purchased).toBe(500);
    const audit = await env.all<{ action: string; reason: string }>('select action, reason from public.logos_admin_audit');
    expect(audit).toEqual([{ action: 'CONFIRM_CREDIT_PURCHASE', reason: 'ZainCash transfer seen' }]);
    await expectLedgerMatches();
  });

  it('confirmation without a reason is refused', async () => {
    const p = await wallet.createPurchase({ packageId: 'ai-starter', idempotencyKey: newIdempotencyKey('buy'), requestedBy: 'admin' });
    if (!p.ok) throw new Error('expected ok');
    await expect(owner.confirmPurchase({ purchaseId: p.purchaseId, adminId: 'owner', reason: ' ' })).rejects.toThrow(/reason/);
    expect((await wallet.balance('ai')).purchased).toBe(0);
  });

  it('a rejected purchase can never be confirmed', async () => {
    const p = await wallet.createPurchase({ packageId: 'ai-starter', idempotencyKey: newIdempotencyKey('buy'), requestedBy: 'admin' });
    if (!p.ok) throw new Error('expected ok');
    await owner.rejectPurchase({ purchaseId: p.purchaseId, adminId: 'owner', reason: 'no transfer received' });
    const c = await owner.confirmPurchase({ purchaseId: p.purchaseId, adminId: 'owner', reason: 'oops' });
    expect(c.ok).toBe(false);
    expect((await wallet.balance('ai')).purchased).toBe(0);
  });

  it('inactive packages cannot be bought', async () => {
    const p = await wallet.createPurchase({ packageId: 'old', idempotencyKey: newIdempotencyKey('buy'), requestedBy: 'admin' });
    expect(p.ok).toBe(false);
  });

  it('reversing a credit removes only what is left and reports what was used', async () => {
    const p = await wallet.createPurchase({ packageId: 'ai-forever', idempotencyKey: newIdempotencyKey('buy'), requestedBy: 'admin' });
    if (!p.ok) throw new Error('expected ok');
    const c = await owner.confirmPurchase({ purchaseId: p.purchaseId, adminId: 'owner', reason: 'paid' });
    if (!c.ok || !c.lotId) throw new Error('expected ok');
    const r = await wallet.reserve({ kind: 'ai', units: 50, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    await wallet.settle(r.reservationId, 50);
    const rev = await owner.reverseLot({ lotId: c.lotId, adminId: 'owner', reason: 'payment bounced' });
    expect(rev.removed).toBe(150);
    expect(rev.alreadyUsed).toBe(50);
    expect((await wallet.balance('ai')).available).toBe(0);
    const again = await owner.reverseLot({ lotId: c.lotId, adminId: 'owner', reason: 'double click' });
    expect(again.removed).toBe(0);
    const status = await env.one<{ status: string }>('select status from public.logos_credit_purchases where id = $1', [p.purchaseId]);
    expect(status!.status).toBe('reversed');
    await expectLedgerMatches();
  });

  it('a held reservation cannot resurrect a reversed credit', async () => {
    const lot = await owner.manualCredit({ clinicId: 'clinic-a', kind: 'ai', units: 40, adminId: 'owner', reason: 'trial top-up', idempotencyKey: 'manual-0002' });
    const r = await wallet.reserve({ kind: 'ai', units: 30, idempotencyKey: newIdempotencyKey() });
    if (!r.ok) throw new Error('expected ok');
    await owner.reverseLot({ lotId: lot.lotId, adminId: 'owner', reason: 'given by mistake' });
    await wallet.release(r.reservationId, 'failed');
    expect((await wallet.balance('ai')).available).toBe(0);
    await expectLedgerMatches();
  });

  it('manual credit needs a reason and is idempotent', async () => {
    await expect(
      owner.manualCredit({ clinicId: 'clinic-a', kind: 'ai', units: 5, adminId: 'owner', reason: '', idempotencyKey: 'manual-0003' })
    ).rejects.toThrow(/reason/);
    await owner.manualCredit({ clinicId: 'clinic-a', kind: 'ai', units: 5, adminId: 'owner', reason: 'apology', idempotencyKey: 'manual-0004' });
    const again = await owner.manualCredit({ clinicId: 'clinic-a', kind: 'ai', units: 5, adminId: 'owner', reason: 'apology', idempotencyKey: 'manual-0004' });
    expect(again.replayed).toBe(true);
    expect((await wallet.balance('ai')).purchased).toBe(5);
  });
});

describe('isolation and concurrency', () => {
  it("one clinic can never spend another clinic's units", async () => {
    const b = new WalletLedger(env.runner, 'clinic-b');
    await wallet.renewIncluded({ kind: 'ai', allowance: 100, ...currentPeriod(), actor: 't' });
    const r = await b.reserve({ kind: 'ai', units: 1, idempotencyKey: newIdempotencyKey() });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.available).toBe(0);
    const held = await wallet.reserve({ kind: 'ai', units: 10, idempotencyKey: newIdempotencyKey() });
    if (!held.ok) throw new Error('expected ok');
    // clinic B cannot settle or release clinic A's reservation through its own wallet either:
    // reservations are addressed by id and always touch the owning clinic's wallet only.
    expect((await b.balance('ai')).available).toBe(0);
  });

  it('60 simultaneous reservations against 25 units: exactly 25 succeed, never negative', async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 15, ...currentPeriod(), actor: 't' });
    await owner.manualCredit({ clinicId: 'clinic-a', kind: 'ai', units: 10, adminId: 'owner', reason: 'test credit', idempotencyKey: 'manual-0005' });
    const results = await Promise.all(
      Array.from({ length: 60 }, () => wallet.reserve({ kind: 'ai', units: 1, idempotencyKey: newIdempotencyKey() }))
    );
    expect(results.filter((r) => r.ok)).toHaveLength(25);
    const b = await wallet.balance('ai');
    expect(b.available).toBe(0);
    expect(b.held).toBe(25);
    const negatives = await env.one<{ n: number }>(
      'select (select count(*) from public.logos_wallets where included_balance < 0) + (select count(*) from public.logos_credit_lots where units_remaining < 0) as n'
    );
    expect(Number(negatives!.n)).toBe(0);
    await expectLedgerMatches();
  });

  it('mixed parallel settle/release/reserve keeps the ledger equal to the balance', async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 200, ...currentPeriod(), actor: 't' });
    const held = await Promise.all(Array.from({ length: 20 }, () => wallet.reserve({ kind: 'ai', units: 8, idempotencyKey: newIdempotencyKey() })));
    const ids = held.flatMap((h) => (h.ok ? [h.reservationId] : []));
    expect(ids).toHaveLength(20);
    await Promise.all([
      ...ids.map((id, i) => (i % 2 ? wallet.settle(id, i % 8) : wallet.release(id, 'failed'))),
      ...ids.map((id) => wallet.settle(id, 3)), // racing duplicates: only the first close wins
      ...Array.from({ length: 10 }, () => wallet.reserve({ kind: 'ai', units: 5, idempotencyKey: newIdempotencyKey() })),
    ]);
    const b = await expectLedgerMatches();
    expect(b.available).toBeGreaterThanOrEqual(0);
    const charged = await env.one<{ s: number }>(`select coalesce(sum(charged_units), 0)::int as s from public.logos_wallet_reservations where status = 'settled'`);
    expect(b.available + b.held + Number(charged!.s)).toBe(200);
  });
});

describe('what clinics can see', () => {
  it('balances carry no cost, margin or provider fields', async () => {
    await wallet.renewIncluded({ kind: 'ai', allowance: 10, ...currentPeriod(), actor: 't' });
    const b = await wallet.balance('ai');
    expect(Object.keys(b).sort()).toEqual(
      ['available', 'held', 'included', 'includedAllowance', 'kind', 'nextPurchasedExpiry', 'periodEnd', 'periodStart', 'purchased'].sort()
    );
    const p = await wallet.createPurchase({ packageId: 'ai-starter', idempotencyKey: newIdempotencyKey('buy'), requestedBy: 'admin' });
    expect(JSON.stringify(p)).not.toMatch(/cost|margin|token|model|provider/i);
  });
});
