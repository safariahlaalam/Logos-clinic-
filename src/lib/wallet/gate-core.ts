// Reserve -> run -> settle/release around one billable operation, against a clinic
// wallet. Pure orchestration with injected dependencies so it can be tested
// against the real SQL (PGlite). The app wiring lives in usage-gate.ts.

import type { FeatureId } from '@/lib/subscription/catalog';
import { WalletLedger, newIdempotencyKey, type WalletBalance, type WalletKind } from '@/lib/wallet/ledger';
import { DEFAULT_RATE_TABLE, aiUnitsForTokens, usageAlertLevel, type RateTable } from '@/lib/wallet/unit-rates';

export type UsageDenialCode = 'AI_UNITS_EXHAUSTED' | 'WHATSAPP_UNITS_EXHAUSTED' | 'WALLET_UNAVAILABLE';

export interface UsageDenial {
  code: UsageDenialCode;
  status: number;
  error: string;
  errorEn: string;
  /** Units still available (0 when exhausted); null when the wallet could not be read. */
  available: number | null;
  purchased: number | null;
  renewsAt: string | null;
}

export class UsageExhaustedError extends Error {
  constructor(readonly denial: UsageDenial) {
    super(denial.errorEn);
    this.name = 'UsageExhaustedError';
  }
}

export const DENIAL_TEXT: Record<UsageDenialCode, { ar: string; en: string; status: number }> = {
  AI_UNITS_EXHAUSTED: {
    status: 402,
    ar: 'نفد رصيد الذكاء الاصطناعي. اشترِ رصيداً إضافياً أو انتظر التجديد الشهري لمتابعة استخدام خدمات الذكاء الاصطناعي. بقية النظام يعمل بشكل طبيعي.',
    en: 'Your AI usage balance has been exhausted. Purchase additional credits or wait for your monthly renewal to continue using AI services.',
  },
  WHATSAPP_UNITS_EXHAUSTED: {
    status: 402,
    ar: 'نفد رصيد رسائل واتساب. توقفت رسائل التذكير الآلية حتى شراء رصيد إضافي أو التجديد الشهري. سجل الرسائل محفوظ، ويمكن الإرسال يدوياً.',
    en: 'Your WhatsApp balance has been exhausted. Automatic reminders are paused until you purchase credits or your monthly renewal. Message history is kept; manual sending still works.',
  },
  WALLET_UNAVAILABLE: {
    status: 503,
    ar: 'تعذر الوصول إلى رصيد الاستخدام الآن، فتوقفت الخدمات المدفوعة مؤقتاً. بقية النظام يعمل بشكل طبيعي.',
    en: 'The usage balance could not be reached, so paid services are paused for now. Everything else keeps working.',
  },
};

export function makeDenial(code: UsageDenialCode, balance: WalletBalance | null): UsageDenial {
  const t = DENIAL_TEXT[code];
  return {
    code,
    status: t.status,
    error: t.ar,
    errorEn: t.en,
    available: balance ? balance.available : null,
    purchased: balance ? balance.purchased : null,
    renewsAt: balance?.periodEnd ?? null,
  };
}

/** Billing period: the calendar month (UTC) containing `now`. */
export function monthPeriod(now: Date): { start: Date; end: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}

export interface GateDeps {
  ledger: WalletLedger;
  /** Monthly included units for this clinic's current plan. */
  allowance: (kind: WalletKind) => number;
  now?: () => Date;
  /** Called after a charge when the balance crosses 80 / 90 / 100 %. */
  onAlert?: (kind: WalletKind, level: 80 | 90 | 100, balance: WalletBalance) => void;
}

export interface Charge {
  reservationId: string;
  /** Success: pass the measured amount. Failure: pass null (everything is returned). */
  finish(measured: number | null, details?: Record<string, unknown>): Promise<WalletBalance | null>;
}

export class UsageGate {
  private renewed = new Set<string>();

  constructor(private readonly deps: GateDeps) {}

  private now() {
    return this.deps.now ? this.deps.now() : new Date();
  }

  /** Makes sure this month's included balance has been granted (idempotent, cached). */
  async ensureRenewed(kind: WalletKind): Promise<void> {
    const { start, end } = monthPeriod(this.now());
    const allowance = Math.max(0, Math.floor(this.deps.allowance(kind)));
    const key = `${kind}|${start.toISOString()}`;
    if (this.renewed.has(key)) return;
    await this.deps.ledger.renewIncluded({ kind, allowance, periodStart: start, periodEnd: end, actor: 'system' });
    this.renewed.add(key);
  }

  async balance(kind: WalletKind): Promise<WalletBalance> {
    await this.ensureRenewed(kind);
    return this.deps.ledger.balance(kind);
  }

  private async begin(kind: WalletKind, units: number, feature: string | undefined, key: string, toCharge: (measured: number) => number): Promise<Charge> {
    const exhaustedCode: UsageDenialCode = kind === 'ai' ? 'AI_UNITS_EXHAUSTED' : 'WHATSAPP_UNITS_EXHAUSTED';
    let held;
    try {
      await this.ensureRenewed(kind);
      held = await this.deps.ledger.reserve({ kind, units: Math.max(1, Math.ceil(units)), idempotencyKey: key, feature });
    } catch (err) {
      console.warn('[LOGOS wallet] reservation failed:', err instanceof Error ? err.message : err);
      throw new UsageExhaustedError(makeDenial('WALLET_UNAVAILABLE', null));
    }
    if (!held.ok) {
      throw new UsageExhaustedError(makeDenial(exhaustedCode, held.balance));
    }
    const reservationId = held.reservationId;
    let closed = false;
    return {
      reservationId,
      finish: async (measured, details) => {
        if (closed) return null;
        closed = true;
        try {
          if (measured === null) {
            const r = await this.deps.ledger.release(reservationId, String(details?.reason ?? 'operation failed'));
            return r.balance;
          }
          const s = await this.deps.ledger.settle(reservationId, toCharge(measured), details);
          this.maybeAlert(kind, s.balance);
          return s.balance;
        } catch (err) {
          // The reservation times out and is released by the database if this call is lost.
          console.warn('[LOGOS wallet] settle/release failed:', err instanceof Error ? err.message : err);
          return null;
        }
      },
    };
  }

  private maybeAlert(kind: WalletKind, balance: WalletBalance) {
    if (!this.deps.onAlert) return;
    const level = usageAlertLevel(balance.available, balance.includedAllowance);
    if (level) this.deps.onAlert(kind, level, balance);
  }

  /**
   * Holds AI units for one provider call. `finish(totalTokens)` charges by the unit
   * rate; pass the same rate table used to size the hold.
   */
  beginAi(feature: FeatureId | undefined, reserveUnits: number, key = newIdempotencyKey('ai'), rates: RateTable = DEFAULT_RATE_TABLE): Promise<Charge> {
    return this.begin('ai', reserveUnits, feature, key, (tokens) => aiUnitsForTokens(feature, tokens, rates));
  }

  /** Holds units for one billable WhatsApp template. `finish(units)` when Meta accepted it. */
  beginWhatsApp(units: number, key: string, feature = 'whatsapp_template'): Promise<Charge> {
    return this.begin('whatsapp', units, feature, key, (u) => u);
  }
}
