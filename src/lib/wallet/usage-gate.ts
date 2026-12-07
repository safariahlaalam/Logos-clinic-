// Server-only: decides how paid usage is enforced for this installation.
//
// Wallet mode (LOGOS_WALLET=on and Supabase configured): every AI call and every
// billable WhatsApp template is reserved against the clinic's LOGOS Unit wallet
// first and settled with the measured amount. If the wallet cannot be reached,
// paid calls are refused (never run unbilled); non-AI features are unaffected.
//
// Quota mode (default, e.g. a LAN-only clinic without the cloud): the monthly
// request quota of the plan applies (see entitlements.ts) and usage is counted
// in the local subscription document.
//
// Callers must have the subscription and super-admin stores loaded (withStores).

import type { FeatureId } from '@/lib/subscription/catalog';
import { resolveSubscription } from '@/lib/subscription/entitlements';
import { getMonthUsage, markUsageLevel, monthKey, recordWhatsAppUsage } from '@/lib/subscription/usage-store';
import { clinicWallet, type WalletBalance, type WalletKind } from '@/lib/wallet/ledger';
import { walletModeEnabled } from '@/lib/wallet/mode';
import { UsageExhaustedError, UsageGate, makeDenial, monthPeriod, type Charge } from '@/lib/wallet/gate-core';
import { aiReserveUnits, usageAlertLevel, whatsappTemplateUnits, type WhatsAppTemplateCategory } from '@/lib/wallet/unit-rates';

export { UsageExhaustedError } from '@/lib/wallet/gate-core';
export type { UsageDenial } from '@/lib/wallet/gate-core';

export { walletModeEnabled };

function allowanceFor(kind: WalletKind): number {
  const q = resolveSubscription().quota;
  return kind === 'ai' ? q.monthlyAiRequests : q.monthlyWhatsAppMessages;
}

const g = globalThis as unknown as { __logosUsageGate?: UsageGate };

function gate(): UsageGate {
  if (g.__logosUsageGate) return g.__logosUsageGate;
  const ledger = clinicWallet();
  if (!ledger) throw new UsageExhaustedError(makeDenial('WALLET_UNAVAILABLE', null));
  g.__logosUsageGate = new UsageGate({
    ledger,
    allowance: allowanceFor,
    onAlert: (kind, level) => {
      try {
        markUsageLevel(kind, level);
      } catch {
        // alert bookkeeping must never break a paid call
      }
    },
  });
  return g.__logosUsageGate;
}

const NO_OP: Charge = { reservationId: '', finish: async () => null };

/**
 * Before an AI provider call. Throws UsageExhaustedError when the clinic has no
 * units left (wallet mode). In quota mode the plan quota was already checked by
 * checkFeature() and usage is metered by the router, so this is a no-op.
 */
export async function beginAiCharge(feature: FeatureId | undefined, promptTokens: number, maxOutputTokens: number): Promise<Charge> {
  if (!feature || !walletModeEnabled()) return NO_OP;
  return gate().beginAi(feature, aiReserveUnits(feature, promptTokens, maxOutputTokens));
}

/**
 * Before sending one billable WhatsApp template. `key` must be stable for a retry
 * of the same delivery attempt. Throws UsageExhaustedError when nothing is left.
 */
export async function beginWhatsAppTemplateCharge(key: string, category: WhatsAppTemplateCategory = 'utility'): Promise<Charge> {
  const units = whatsappTemplateUnits(category);
  if (walletModeEnabled()) return gate().beginWhatsApp(units, key);

  const quota = resolveSubscription().quota.monthlyWhatsAppMessages;
  const sent = getMonthUsage(monthKey()).whatsappSent;
  if (sent >= quota) {
    throw new UsageExhaustedError(
      makeDenial('WHATSAPP_UNITS_EXHAUSTED', null)
    );
  }
  return {
    reservationId: '',
    finish: async (measured) => {
      recordWhatsAppUsage(measured === null ? { sent: 0, failed: 1 } : { sent: 1 });
      const level = usageAlertLevel(Math.max(0, quota - sent - (measured === null ? 0 : 1)), quota);
      if (level) markUsageLevel('whatsapp', level);
      return null;
    },
  };
}

export interface WalletView {
  kind: WalletKind;
  /** All values in LOGOS Units. */
  included: number;
  includedAllowance: number;
  purchased: number;
  available: number;
  held: number;
  renewsAt: string | null;
  nextPurchasedExpiry: string | null;
  alertLevel: 0 | 80 | 90 | 100;
}

function toView(b: WalletBalance): WalletView {
  return {
    kind: b.kind,
    included: b.included,
    includedAllowance: b.includedAllowance,
    purchased: b.purchased,
    available: b.available,
    held: b.held,
    renewsAt: b.periodEnd,
    nextPurchasedExpiry: b.nextPurchasedExpiry,
    alertLevel: usageAlertLevel(b.available, b.includedAllowance),
  };
}

/** What the clinic may see about its wallets (units only), or null in quota mode. */
export async function walletSummary(): Promise<{ mode: 'wallet'; ai: WalletView | null; whatsapp: WalletView | null; error?: string } | null> {
  if (!walletModeEnabled()) return null;
  if (!resolveSubscription().planId) return { mode: 'wallet', ai: null, whatsapp: null };
  try {
    const gt = gate();
    const [ai, whatsapp] = await Promise.all([gt.balance('ai'), gt.balance('whatsapp')]);
    return { mode: 'wallet', ai: toView(ai), whatsapp: toView(whatsapp) };
  } catch (err) {
    console.warn('[LOGOS wallet] summary failed:', err instanceof Error ? err.message : err);
    return { mode: 'wallet', ai: null, whatsapp: null, error: 'WALLET_UNAVAILABLE' };
  }
}

/** Renewal date of the current monthly period (UTC month), for quota mode displays. */
export function currentPeriodEnd(): string {
  return monthPeriod(new Date()).end.toISOString();
}
