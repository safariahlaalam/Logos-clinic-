// Is paid usage enforced by the cloud wallet (LOGOS Units) on this installation?
// On when LOGOS_WALLET=on and Supabase is configured; otherwise the plan's
// monthly request quota applies (see src/lib/wallet/usage-gate.ts).

import { createSupabaseWalletRunner } from '@/lib/wallet/ledger';

export function walletModeEnabled(): boolean {
  const flag = (process.env.LOGOS_WALLET || '').trim().toLowerCase();
  return (flag === 'on' || flag === '1' || flag === 'true') && createSupabaseWalletRunner() !== null;
}
