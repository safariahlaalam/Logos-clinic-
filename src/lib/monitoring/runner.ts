// Runs the monitoring rules on the clinic computer: every 15 minutes from the
// server's own timer (see src/instrumentation.ts), and when the bell asks, at
// most once per MONITOR_INTERVAL_MINUTES. Rules only: no AI, nothing charged.

import { lanSyncStore } from '@/lib/lan-sync-store';
import { checkFeature } from '@/lib/subscription/entitlements';
import { subscriptionStateStore } from '@/lib/subscription/usage-store';
import { superAdminStore } from '@/lib/super-admin-store';
import { withStores } from '@/lib/persistence/with-stores';

export const MONITOR_INTERVAL_MINUTES = 30;
const TIMER_MINUTES = 15;

let lastRun = 0;

export function localToday(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Runs the rules if the plan includes monitoring and the last run is old enough. */
export async function runMonitoringIfDue(force = false): Promise<boolean> {
  if (!force && Date.now() - lastRun < MONITOR_INTERVAL_MINUTES * 60_000) return false;
  if (checkFeature('proactive_monitoring')) return false;
  lastRun = Date.now();
  const now = new Date();
  await lanSyncStore.transaction(() => lanSyncStore.runMonitoring(localToday(now), now.toISOString()));
  return true;
}

const g = globalThis as typeof globalThis & { __logosMonitorTimer?: ReturnType<typeof setInterval> };

/** Starts the server timer once per process. */
export function startMonitoringSchedule(): void {
  if (g.__logosMonitorTimer) return;
  const tick = () =>
    withStores([subscriptionStateStore, superAdminStore], async () => {
      await runMonitoringIfDue();
      return new Response(null, { status: 204 });
    }).catch((err) => console.warn('[LOGOS monitoring]', err instanceof Error ? err.message : err));
  g.__logosMonitorTimer = setInterval(tick, TIMER_MINUTES * 60_000);
  g.__logosMonitorTimer.unref?.();
  setTimeout(tick, 60_000).unref?.();
}
