// Server-only client for the per-clinic usage wallet (LOGOS Units).
// All balance changes happen inside Postgres functions (see
// supabase/migrations/20261207000000_logos_wallet_ledger.sql): they lock the
// wallet row, never let a balance go below zero, and write an append-only ledger.
// This module only calls them. Never import it from client components.

import { randomUUID } from 'node:crypto';
import { clinicNamespace } from '@/lib/persistence/document-store';

export type WalletKind = 'ai' | 'whatsapp';

/** Runs one SQL function with named arguments and returns its JSON result. */
export interface WalletSqlRunner {
  call(fn: string, args: Record<string, unknown>): Promise<unknown>;
}

export interface WalletBalance {
  kind: WalletKind;
  included: number;
  includedAllowance: number;
  purchased: number;
  available: number;
  held: number;
  periodStart: string | null;
  periodEnd: string | null;
  nextPurchasedExpiry: string | null;
}

export type ReserveResult =
  | { ok: true; reservationId: string; status: string; replayed: boolean; balance: WalletBalance }
  | { ok: false; code: 'INSUFFICIENT_UNITS'; available: number; requested: number; balance: WalletBalance };

export type SettleResult =
  | { ok: true; replayed: boolean; charged: number; uncharged?: number; balance: WalletBalance }
  | { ok: false; code: 'RESERVATION_CLOSED'; status: string; balance: WalletBalance };

export type ReleaseResult =
  | { ok: true; replayed: boolean; balance: WalletBalance }
  | { ok: false; code: 'ALREADY_SETTLED'; balance: WalletBalance };

export class WalletError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WalletError';
  }
}

const KINDS: ReadonlySet<string> = new Set(['ai', 'whatsapp']);

function assertKind(kind: string): asserts kind is WalletKind {
  if (!KINDS.has(kind)) throw new WalletError(`Unknown wallet kind: ${kind}`);
}

function assertUnits(units: number, allowZero = false) {
  if (!Number.isSafeInteger(units) || units < 0 || (!allowZero && units === 0)) {
    throw new WalletError(`Units must be a ${allowZero ? 'non-negative' : 'positive'} whole number.`);
  }
}

function toBalance(raw: unknown): WalletBalance {
  const b = (raw ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => Number(v ?? 0);
  const s = (v: unknown) => (v == null ? null : String(v));
  return {
    kind: String(b.kind) as WalletKind,
    included: n(b.included),
    includedAllowance: n(b.includedAllowance),
    purchased: n(b.purchased),
    available: n(b.available),
    held: n(b.held),
    periodStart: s(b.periodStart),
    periodEnd: s(b.periodEnd),
    nextPurchasedExpiry: s(b.nextPurchasedExpiry),
  };
}

function withBalance<T>(raw: unknown): T {
  const r = raw as { balance?: unknown } | null;
  return (r && typeof r === 'object' && 'balance' in r ? { ...r, balance: toBalance(r.balance) } : r) as T;
}

/** A fresh idempotency key for one logical operation (retry with the same key). */
export function newIdempotencyKey(prefix = 'op'): string {
  return `${prefix}-${randomUUID()}`;
}

export class WalletLedger {
  constructor(
    private readonly sql: WalletSqlRunner,
    readonly clinicId: string
  ) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(clinicId)) throw new WalletError('Invalid clinic id.');
  }

  async balance(kind: WalletKind): Promise<WalletBalance> {
    assertKind(kind);
    return toBalance(await this.sql.call('logos_wallet_balance', { p_clinic: this.clinicId, p_kind: kind }));
  }

  /** Starts or renews the monthly included balance. Same periodStart twice = no change. */
  async renewIncluded(input: { kind: WalletKind; allowance: number; periodStart: Date; periodEnd: Date; actor: string }) {
    assertKind(input.kind);
    assertUnits(input.allowance, true);
    const raw = await this.sql.call('logos_renew_included', {
      p_clinic: this.clinicId,
      p_kind: input.kind,
      p_allowance: input.allowance,
      p_period_start: input.periodStart.toISOString(),
      p_period_end: input.periodEnd.toISOString(),
      p_actor: input.actor,
    });
    return withBalance<{ ok: true; renewed: boolean; balance: WalletBalance }>(raw);
  }

  /** Holds units before an AI call or a billable WhatsApp send. */
  async reserve(input: { kind: WalletKind; units: number; idempotencyKey: string; feature?: string; ttlSeconds?: number }): Promise<ReserveResult> {
    assertKind(input.kind);
    assertUnits(input.units);
    const raw = await this.sql.call('logos_reserve_units', {
      p_clinic: this.clinicId,
      p_kind: input.kind,
      p_units: input.units,
      p_idempotency_key: input.idempotencyKey,
      p_feature: input.feature ?? null,
      p_ttl_seconds: input.ttlSeconds ?? null,
    });
    return withBalance<ReserveResult>(raw);
  }

  /** Charges what was actually used (never more than was held) and returns the rest. */
  async settle(reservationId: string, actualUnits: number, details: Record<string, unknown> = {}): Promise<SettleResult> {
    assertUnits(actualUnits, true);
    const raw = await this.sql.call('logos_settle_reservation', {
      p_reservation: reservationId,
      p_actual_units: actualUnits,
      p_details: details,
    });
    return withBalance<SettleResult>(raw);
  }

  /** The operation failed: return everything that was held. */
  async release(reservationId: string, reason: string): Promise<ReleaseResult> {
    const raw = await this.sql.call('logos_release_reservation', { p_reservation: reservationId, p_reason: reason });
    return withBalance<ReleaseResult>(raw);
  }

  /** Reserve, run, then settle with the measured units — or release on error. */
  async run<T>(
    input: { kind: WalletKind; units: number; feature?: string; idempotencyKey?: string },
    work: () => Promise<{ value: T; usedUnits: number; details?: Record<string, unknown> }>
  ): Promise<{ ok: true; value: T; charged: number; balance: WalletBalance } | { ok: false; code: 'INSUFFICIENT_UNITS'; balance: WalletBalance }> {
    const held = await this.reserve({
      kind: input.kind,
      units: input.units,
      feature: input.feature,
      idempotencyKey: input.idempotencyKey ?? newIdempotencyKey(input.kind),
    });
    if (!held.ok) return { ok: false, code: 'INSUFFICIENT_UNITS', balance: held.balance };
    let outcome: { value: T; usedUnits: number; details?: Record<string, unknown> };
    try {
      outcome = await work();
    } catch (err) {
      await this.release(held.reservationId, err instanceof Error ? err.message : 'operation failed');
      throw err;
    }
    const settled = await this.settle(held.reservationId, Math.max(0, Math.ceil(outcome.usedUnits)), outcome.details);
    if (!settled.ok) throw new WalletError(`Reservation could not be settled (${settled.status}).`);
    return { ok: true, value: outcome.value, charged: settled.charged, balance: settled.balance };
  }

  // ---- purchases (clinic requests; LOGOS owner decides) ----

  async createPurchase(input: { packageId: string; idempotencyKey: string; requestedBy: string; paymentMethod?: string }) {
    return (await this.sql.call('logos_create_purchase', {
      p_clinic: this.clinicId,
      p_package: input.packageId,
      p_idempotency_key: input.idempotencyKey,
      p_requested_by: input.requestedBy,
      p_payment_method: input.paymentMethod ?? null,
    })) as { ok: true; replayed: boolean; purchaseId: string; status: string } | { ok: false; code: 'PACKAGE_UNAVAILABLE' };
  }
}

/** Owner-only operations. Every call needs the owner id and a written reason. */
export class WalletOwnerOps {
  constructor(private readonly sql: WalletSqlRunner) {}

  async confirmPurchase(input: { purchaseId: string; adminId: string; reason: string; paymentReference?: string; paymentFeeIqd?: number }) {
    const raw = await this.sql.call('logos_confirm_purchase', {
      p_purchase: input.purchaseId,
      p_admin: input.adminId,
      p_reason: input.reason,
      p_payment_reference: input.paymentReference ?? null,
      p_payment_fee_iqd: input.paymentFeeIqd ?? 0,
    });
    return withBalance<
      | { ok: true; replayed: boolean; receiptNumber: number; lotId?: string; balance: WalletBalance }
      | { ok: false; code: 'PURCHASE_NOT_PENDING'; status: string }
    >(raw);
  }

  async rejectPurchase(input: { purchaseId: string; adminId: string; reason: string }) {
    return (await this.sql.call('logos_reject_purchase', {
      p_purchase: input.purchaseId,
      p_admin: input.adminId,
      p_reason: input.reason,
    })) as { ok: true; replayed: boolean } | { ok: false; code: 'PURCHASE_NOT_PENDING'; status: string };
  }

  async manualCredit(input: { clinicId: string; kind: WalletKind; units: number; adminId: string; reason: string; idempotencyKey: string; validityDays?: number }) {
    assertKind(input.kind);
    assertUnits(input.units);
    const raw = await this.sql.call('logos_manual_credit', {
      p_clinic: input.clinicId,
      p_kind: input.kind,
      p_units: input.units,
      p_admin: input.adminId,
      p_reason: input.reason,
      p_idempotency_key: input.idempotencyKey,
      p_validity_days: input.validityDays ?? null,
    });
    return withBalance<{ ok: true; replayed: boolean; lotId: string; balance: WalletBalance }>(raw);
  }

  async reverseLot(input: { lotId: string; adminId: string; reason: string }) {
    const raw = await this.sql.call('logos_reverse_lot', { p_lot: input.lotId, p_admin: input.adminId, p_reason: input.reason });
    return withBalance<{ ok: true; removed: number; alreadyUsed?: number; replayed?: boolean; balance: WalletBalance }>(raw);
  }

  /** Releases every timed-out reservation (for a scheduled job). */
  async expireReservations(): Promise<number> {
    return Number(await this.sql.call('logos_expire_reservations', {}));
  }
}

// ---------------------------------------------------------------- Supabase runner

export function createSupabaseWalletRunner(): WalletSqlRunner | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !key) return null;
  return {
    async call(fn, args) {
      if (!/^logos_[a-z_]+$/.test(fn)) throw new WalletError('Invalid wallet function.');
      const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
      if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
      const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(args),
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      const text = await res.text();
      if (!res.ok) {
        let message = `Wallet service HTTP ${res.status}`;
        try {
          const parsed = JSON.parse(text) as { message?: string };
          if (parsed.message) message += `: ${parsed.message}`;
        } catch {
          // status only
        }
        throw new WalletError(message);
      }
      return text ? JSON.parse(text) : null;
    },
  };
}

/** The wallet of this installation's clinic, or null when Supabase is not configured. */
export function clinicWallet(): WalletLedger | null {
  const runner = createSupabaseWalletRunner();
  return runner ? new WalletLedger(runner, clinicNamespace()) : null;
}
