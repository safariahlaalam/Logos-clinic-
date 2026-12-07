import { beforeEach, describe, expect, it } from 'vitest';
import { WalletLedger, WalletOwnerOps, type WalletSqlRunner } from '@/lib/wallet/ledger';
import { UsageExhaustedError, UsageGate, monthPeriod } from '@/lib/wallet/gate-core';
import { aiReserveUnits, aiUnitsForTokens, rateTableFromRows, usageAlertLevel, whatsappTemplateUnits } from '@/lib/wallet/unit-rates';
import { createWalletDb } from './helpers/pglite-wallet';

describe('unit rates', () => {
  it('charges base + per-1k tokens, rounded up', () => {
    expect(aiUnitsForTokens('ai_autotyping', 5000)).toBe(1);
    expect(aiUnitsForTokens('ai_clinical_copilot', 0)).toBe(2);
    expect(aiUnitsForTokens('ai_clinical_copilot', 1)).toBe(3);
    expect(aiUnitsForTokens('ai_clinical_copilot', 2500)).toBe(5);
    expect(aiUnitsForTokens('ai_voice_documentation', 1000)).toBe(4);
  });

  it('the reservation is never smaller than the charge it can produce', () => {
    for (const prompt of [0, 300, 1999, 8000]) {
      for (const max of [256, 1024, 4096]) {
        for (const used of [0, prompt, prompt + max]) {
          expect(aiReserveUnits('ai_clinical_copilot', prompt, max)).toBeGreaterThanOrEqual(
            aiUnitsForTokens('ai_clinical_copilot', Math.min(used, prompt + max))
          );
        }
      }
    }
  });

  it('WhatsApp templates: utility 1 unit, marketing 2', () => {
    expect(whatsappTemplateUnits('utility')).toBe(1);
    expect(whatsappTemplateUnits('marketing')).toBe(2);
  });

  it('owner rates override the defaults; fractional rates round up; bad rows are ignored', () => {
    const table = rateTableFromRows([
      { kind: 'ai', task: 'ai_clinical_copilot', unitsPerUse: 1.5, per1kTokens: 0.5 },
      { kind: 'ai', task: 'default', unitsPerUse: 4, per1kTokens: 0 },
      { kind: 'whatsapp', task: 'marketing', unitsPerUse: 3, per1kTokens: 0 },
      { kind: 'ai', task: 'ai_autotyping', unitsPerUse: -1, per1kTokens: 0 },
    ]);
    expect(aiUnitsForTokens('ai_clinical_copilot', 1000, table)).toBe(2); // 1.5 + 0.5
    expect(aiUnitsForTokens('ai_clinical_copilot', 1001, table)).toBe(3);
    expect(aiUnitsForTokens('ai_lab_radiology', 5000, table)).toBe(4); // falls back to the owner's default
    expect(aiUnitsForTokens('ai_autotyping', 0, table)).toBe(1); // negative row ignored, built-in rate kept
    expect(whatsappTemplateUnits('marketing', table)).toBe(3);
    expect(whatsappTemplateUnits('utility', table)).toBe(1);
    expect(aiReserveUnits('ai_clinical_copilot', 500, 1500, table)).toBe(aiUnitsForTokens('ai_clinical_copilot', 2000, table));
  });

  it('alert levels at 80 / 90 / 100 %', () => {
    expect(usageAlertLevel(100, 100)).toBe(0);
    expect(usageAlertLevel(21, 100)).toBe(0);
    expect(usageAlertLevel(20, 100)).toBe(80);
    expect(usageAlertLevel(10, 100)).toBe(90);
    expect(usageAlertLevel(0, 100)).toBe(100);
    expect(usageAlertLevel(500, 100)).toBe(0); // purchased credit on top
    expect(usageAlertLevel(5, 0)).toBe(0); // no allowance: only exhaustion is reported
    expect(usageAlertLevel(0, 0)).toBe(100);
  });
});

describe('usage gate against the real ledger', () => {
  let env: Awaited<ReturnType<typeof createWalletDb>>;
  let ledger: WalletLedger;
  let alerts: Array<[string, number]>;
  let allowance: { ai: number; whatsapp: number };
  let now: Date;
  let gate: UsageGate;

  beforeEach(async () => {
    env = await createWalletDb();
    ledger = new WalletLedger(env.runner, 'clinic-a');
    alerts = [];
    allowance = { ai: 20, whatsapp: 3 };
    now = new Date('2026-12-10T10:00:00Z');
    gate = new UsageGate({
      ledger,
      allowance: (k) => allowance[k],
      now: () => now,
      onAlert: (k, level) => alerts.push([k, level]),
    });
  });

  it('grants the monthly allowance once per calendar month', async () => {
    expect((await gate.balance('ai')).included).toBe(20);
    expect((await gate.balance('ai')).included).toBe(20);
    const b = await gate.balance('ai');
    const { start, end } = monthPeriod(now);
    expect(b.periodStart && Date.parse(b.periodStart)).toBe(start.getTime());
    expect(b.periodEnd && Date.parse(b.periodEnd)).toBe(end.getTime());
    const renewals = await env.all(`select * from public.logos_wallet_ledger where entry_type = 'renew_included'`);
    expect(renewals).toHaveLength(1);
  });

  it('a new month resets the included balance (no rollover by default)', async () => {
    const c = await gate.beginAi('ai_clinical_copilot', 10);
    await c.finish(1000); // 3 units
    expect((await gate.balance('ai')).included).toBe(17);
    now = new Date('2027-01-02T08:00:00Z');
    expect((await gate.balance('ai')).included).toBe(20);
  });

  it('charges the measured units and returns the rest of the hold', async () => {
    const c = await gate.beginAi('ai_clinical_copilot', 9);
    expect((await ledger.balance('ai')).held).toBe(9);
    const b = await c.finish(1500); // 2 + 2 = 4 units
    expect(b?.available).toBe(16);
    expect(b?.held).toBe(0);
  });

  it('a failed call costs nothing', async () => {
    const c = await gate.beginAi('ai_voice_documentation', 12);
    await c.finish(null, { reason: 'provider down' });
    expect((await ledger.balance('ai')).available).toBe(20);
  });

  it('finishing twice charges once', async () => {
    const c = await gate.beginAi('ai_autotyping', 1);
    await c.finish(10);
    await c.finish(10);
    expect((await ledger.balance('ai')).available).toBe(19);
  });

  it('refuses when the hold does not fit, with the exhausted message and balances', async () => {
    const c = await gate.beginAi('ai_clinical_copilot', 18);
    await c.finish(16_000); // 2 + 16 = 18 units, 2 left
    try {
      await gate.beginAi('ai_clinical_copilot', 5);
      throw new Error('should have been refused');
    } catch (err) {
      expect(err).toBeInstanceOf(UsageExhaustedError);
      const d = (err as UsageExhaustedError).denial;
      expect(d.code).toBe('AI_UNITS_EXHAUSTED');
      expect(d.available).toBe(2);
      expect(d.purchased).toBe(0);
      expect(d.error).toMatch(/نفد رصيد الذكاء الاصطناعي/);
      expect(d.errorEn).toMatch(/Purchase additional credits/);
    }
    expect((await ledger.balance('ai')).available).toBe(2); // nothing taken by the refused call
  });

  it('purchased credit is used once the monthly units run out', async () => {
    const owner = new WalletOwnerOps(env.runner);
    await gate.balance('ai');
    await owner.manualCredit({ clinicId: 'clinic-a', kind: 'ai', units: 50, adminId: 'owner', reason: 'top-up test', idempotencyKey: 'manual-gate-1' });
    const c = await gate.beginAi('ai_clinical_copilot', 30);
    const b = await c.finish(25_000); // 27 units: 20 included + 7 purchased
    expect(b?.included).toBe(0);
    expect(b?.purchased).toBe(43);
  });

  it('raises 80, 90 and 100 % alerts as the balance falls', async () => {
    const spend = async (units: number) => {
      const c = await gate.beginAi('ai_autotyping', 1);
      await c.finish(0);
      if (units > 1) for (let i = 1; i < units; i++) await (await gate.beginAi('ai_autotyping', 1)).finish(0);
    };
    await spend(15); // 5 left of 20 → 75 %
    expect(alerts).toEqual([]);
    await spend(1); // 4 left → 80 %
    expect(alerts.at(-1)).toEqual(['ai', 80]);
    await spend(2); // 2 left → 90 %
    expect(alerts.at(-1)).toEqual(['ai', 90]);
    await spend(2); // 0 left → 100 %
    expect(alerts.at(-1)).toEqual(['ai', 100]);
    await expect(gate.beginAi('ai_autotyping', 1)).rejects.toBeInstanceOf(UsageExhaustedError);
  });

  it('WhatsApp templates draw from their own wallet and stop at zero', async () => {
    for (let i = 0; i < 3; i++) {
      const c = await gate.beginWhatsApp(1, `wa-rec-${i}-1`);
      await c.finish(1);
    }
    expect((await gate.balance('ai')).available).toBe(20);
    try {
      await gate.beginWhatsApp(1, 'wa-rec-9-1');
      throw new Error('should have been refused');
    } catch (err) {
      expect((err as UsageExhaustedError).denial.code).toBe('WHATSAPP_UNITS_EXHAUSTED');
    }
  });

  it('retrying the same WhatsApp delivery attempt does not hold twice', async () => {
    const a = await gate.beginWhatsApp(1, 'wa-rec-1-1');
    const b = await gate.beginWhatsApp(1, 'wa-rec-1-1');
    expect(b.reservationId).toBe(a.reservationId);
    expect((await ledger.balance('whatsapp')).held).toBe(1);
  });

  it('charges with the same owner rate table that sized the hold', async () => {
    const table = rateTableFromRows([{ kind: 'ai', task: 'ai_clinical_copilot', unitsPerUse: 5, per1kTokens: 2 }]);
    const c = await gate.beginAi('ai_clinical_copilot', aiReserveUnits('ai_clinical_copilot', 500, 500, table), undefined, table);
    const b = await c.finish(1000); // 5 + 2
    expect(b?.available).toBe(13);
  });

  it('if the wallet cannot be reached, paid calls are refused (never run unbilled)', async () => {
    const broken: WalletSqlRunner = {
      call: async () => {
        throw new Error('connection refused');
      },
    };
    const g2 = new UsageGate({ ledger: new WalletLedger(broken, 'clinic-a'), allowance: () => 10 });
    try {
      await g2.beginAi('ai_clinical_copilot', 5);
      throw new Error('should have been refused');
    } catch (err) {
      expect(err).toBeInstanceOf(UsageExhaustedError);
      expect((err as UsageExhaustedError).denial.code).toBe('WALLET_UNAVAILABLE');
    }
  });

  it('a lost settle leaves a hold that the database later returns', async () => {
    const c = await gate.beginAi('ai_clinical_copilot', 6);
    expect(c.reservationId).toBeTruthy();
    // the server crashed before finish(): simulate the hold timing out
    await env.db.exec(`update public.logos_wallet_reservations set expires_at = now() - interval '1 second'`);
    expect((await ledger.balance('ai')).available).toBe(20);
  });
});
