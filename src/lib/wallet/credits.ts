// Server-only clients for credit packages, top-up requests, receipts, usage
// history (clinic) and the owner control room. All logic lives in the SQL
// functions of supabase/migrations/20261208000000_logos_wallet_admin.sql.
// Never import from client components.

import type { WalletKind, WalletSqlRunner } from '@/lib/wallet/ledger';

/** What a clinic may see about a package: price and units only. */
export interface ClinicPackage {
  id: string;
  kind: WalletKind;
  nameAr: string;
  nameEn: string;
  units: number;
  priceIqd: number;
  validityDays: number | null;
  active: boolean;
  sortOrder: number;
}

/** Owner view: adds internal cost and margins. */
export interface OwnerPackage extends ClinicPackage {
  estimatedCostIqd: number;
  targetMarginPct: number | null;
  marginPct: number;
  updatedAt: string;
  updatedBy: string | null;
}

export type PurchaseStatus = 'pending' | 'confirmed' | 'rejected' | 'reversed';

export interface ClinicPurchase {
  id: string;
  kind: WalletKind;
  packageId: string;
  packageNameAr: string | null;
  packageNameEn: string | null;
  units: number;
  priceIqd: number;
  validityDays: number | null;
  status: PurchaseStatus;
  paymentMethod: string | null;
  paymentReference: string | null;
  receiptNumber: number | null;
  createdAt: string;
  decidedAt: string | null;
  requestedBy: string;
  expiresAt: string | null;
  decisionNote: string | null;
}

export interface OwnerPurchase extends ClinicPurchase {
  clinicId: string;
  estimatedCostIqd: number;
  paymentFeeIqd: number;
  decidedBy: string | null;
  decisionReason: string | null;
  contributionIqd: number | null;
  unitsRemaining: number | null;
  lotId: string | null;
}

export interface UsageHistory {
  since: string;
  byFeature: Array<{ feature: string; units: number; uses: number }>;
  entries: Array<{
    at: string;
    type: 'usage' | 'renew_included' | 'purchase_credit' | 'manual_credit' | 'expire_lot' | 'reverse_lot';
    units: number;
    feature?: string | null;
    receipt?: number | null;
  }>;
}

export interface UnitRateRow {
  kind: WalletKind;
  task: string;
  unitsPerUse: number;
  per1kTokens: number;
  updatedAt: string;
  updatedBy: string | null;
}

export interface WalletPolicyRow {
  clinicId: string;
  consumptionOrder: 'included_first' | 'purchased_first';
  rolloverIncluded: boolean;
  reservationTtlSeconds: number;
  updatedAt: string;
  updatedBy: string | null;
}

export interface ContributionReport {
  from: string;
  to: string;
  byPackage: Array<{
    packageId: string;
    kind: WalletKind;
    nameAr: string | null;
    nameEn: string | null;
    purchases: number;
    units: number;
    revenueIqd: number;
    estimatedCostIqd: number;
    paymentFeesIqd: number;
    contributionIqd: number;
    marginPct: number | null;
  }>;
  totals: { purchases: number; revenueIqd: number; estimatedCostIqd: number; paymentFeesIqd: number; contributionIqd: number };
  reversed: { purchases: number; revenueIqd: number };
  pending: { purchases: number; valueIqd: number };
  unitsUsed: { ai: number; whatsapp: number };
}

export interface AdminAuditRow {
  id: number;
  at: string;
  adminId: string;
  action: string;
  clinicId: string | null;
  reason: string;
  details: Record<string, unknown>;
}

// Postgres numerics/bigints arrive as numbers or strings; normalise the known numeric fields.
const NUMERIC = new Set([
  'units', 'priceIqd', 'validityDays', 'sortOrder', 'estimatedCostIqd', 'targetMarginPct', 'marginPct',
  'receiptNumber', 'paymentFeeIqd', 'contributionIqd', 'unitsRemaining', 'uses', 'unitsPerUse', 'per1kTokens',
  'reservationTtlSeconds', 'purchases', 'revenueIqd', 'paymentFeesIqd', 'valueIqd', 'ai', 'whatsapp', 'receipt',
]);

function normalise<T>(value: unknown): T {
  if (Array.isArray(value)) return value.map((v) => normalise(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === 'details') out[k] = v;
      else if (NUMERIC.has(k) && (typeof v === 'string' || typeof v === 'number')) {
        const n = Number(v);
        out[k] = Number.isFinite(n) ? n : v;
      } else out[k] = normalise(v);
    }
    return out as T;
  }
  return value as T;
}

const PAYMENT_METHODS = ['zaincash', 'qicard', 'bank_transfer', 'cash'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export function isPaymentMethod(v: unknown): v is PaymentMethod {
  return typeof v === 'string' && (PAYMENT_METHODS as readonly string[]).includes(v);
}

/** One clinic's credit page. */
export class ClinicCredits {
  constructor(
    private readonly sql: WalletSqlRunner,
    readonly clinicId: string
  ) {}

  async packages(): Promise<ClinicPackage[]> {
    return normalise(await this.sql.call('logos_list_packages', { p_internal: false }));
  }

  async purchases(limit = 50): Promise<ClinicPurchase[]> {
    return normalise(
      await this.sql.call('logos_list_purchases', { p_clinic: this.clinicId, p_status: null, p_limit: limit, p_internal: false })
    );
  }

  async history(kind: WalletKind, since?: Date, limit = 50): Promise<UsageHistory> {
    return normalise(
      await this.sql.call('logos_wallet_history', {
        p_clinic: this.clinicId,
        p_kind: kind,
        p_since: since ? since.toISOString() : null,
        p_limit: limit,
      })
    );
  }

  async requestPurchase(input: { packageId: string; idempotencyKey: string; requestedBy: string; paymentMethod: PaymentMethod }) {
    return (await this.sql.call('logos_create_purchase', {
      p_clinic: this.clinicId,
      p_package: input.packageId,
      p_idempotency_key: input.idempotencyKey,
      p_requested_by: input.requestedBy,
      p_payment_method: input.paymentMethod,
    })) as
      | { ok: true; replayed: boolean; purchaseId: string; status: PurchaseStatus }
      | { ok: false; code: 'PACKAGE_UNAVAILABLE' | 'TOO_MANY_PENDING' };
  }

  async attachPaymentReference(purchaseId: string, reference: string) {
    return (await this.sql.call('logos_attach_payment_reference', {
      p_clinic: this.clinicId,
      p_purchase: purchaseId,
      p_reference: reference,
    })) as { ok: true } | { ok: false; code: 'PURCHASE_NOT_FOUND' | 'PURCHASE_NOT_PENDING'; status?: string };
  }
}

/** Owner control room reads and settings. Purchase decisions are in WalletOwnerOps. */
export class WalletControlRoom {
  constructor(private readonly sql: WalletSqlRunner) {}

  async packages(): Promise<OwnerPackage[]> {
    return normalise(await this.sql.call('logos_list_packages', { p_internal: true }));
  }

  async upsertPackage(adminId: string, reason: string, pkg: Partial<OwnerPackage> & { id: string }) {
    return normalise<{ ok: true; created: boolean; package: OwnerPackage }>(
      await this.sql.call('logos_upsert_package', { p_admin: adminId, p_reason: reason, p_package: pkg })
    );
  }

  async purchases(filter: { clinicId?: string; status?: PurchaseStatus; limit?: number } = {}): Promise<OwnerPurchase[]> {
    return normalise(
      await this.sql.call('logos_list_purchases', {
        p_clinic: filter.clinicId ?? null,
        p_status: filter.status ?? null,
        p_limit: filter.limit ?? 100,
        p_internal: true,
      })
    );
  }

  async unitRates(): Promise<UnitRateRow[]> {
    return normalise(await this.sql.call('logos_list_unit_rates', {}));
  }

  async setUnitRate(adminId: string, reason: string, rate: { kind: WalletKind; task: string; unitsPerUse: number; per1kTokens: number }) {
    return (await this.sql.call('logos_upsert_unit_rate', {
      p_admin: adminId,
      p_reason: reason,
      p_kind: rate.kind,
      p_task: rate.task,
      p_units_per_use: rate.unitsPerUse,
      p_per_1k_tokens: rate.per1kTokens,
    })) as { ok: true };
  }

  async policies(): Promise<WalletPolicyRow[]> {
    return normalise(await this.sql.call('logos_list_policies', {}));
  }

  async setPolicy(
    adminId: string,
    reason: string,
    p: { clinicId: string; consumptionOrder: WalletPolicyRow['consumptionOrder']; rolloverIncluded: boolean; reservationTtlSeconds: number }
  ) {
    return (await this.sql.call('logos_upsert_policy', {
      p_admin: adminId,
      p_reason: reason,
      p_clinic: p.clinicId,
      p_consumption_order: p.consumptionOrder,
      p_rollover_included: p.rolloverIncluded,
      p_reservation_ttl_seconds: p.reservationTtlSeconds,
    })) as { ok: true };
  }

  async report(from: Date, to: Date): Promise<ContributionReport> {
    return normalise(await this.sql.call('logos_contribution_report', { p_from: from.toISOString(), p_to: to.toISOString() }));
  }

  async audit(limit = 100): Promise<AdminAuditRow[]> {
    return normalise(await this.sql.call('logos_list_admin_audit', { p_limit: limit }));
  }
}
