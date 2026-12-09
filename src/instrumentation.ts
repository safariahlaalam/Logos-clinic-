// Next.js calls register() once when the server starts. On the clinic computer
// it starts the proactive monitoring timer. Serverless hosts have no lasting
// process; there the bell triggers the run instead.
//
// The import must sit directly inside the NEXT_RUNTIME === 'nodejs' check so
// the bundler leaves the server-only code out of the edge build.

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startMonitoringSchedule } = await import('./lib/monitoring/runner');
    if (!process.env.VERCEL) startMonitoringSchedule();
    // Daily copy of the data on the clinic computer (local storage only).
    const { getStorageMode } = await import('./lib/persistence/document-store');
    const { startLocalBackupSchedule } = await import('./lib/persistence/local-backup');
    if (!process.env.VERCEL && getStorageMode() === 'local') startLocalBackupSchedule();
    // Daily health report to the owner's hosted server (only when its address is set).
    const { startTelemetrySchedule } = await import('./lib/telemetry/clinic');
    if (!process.env.VERCEL) startTelemetrySchedule();
    // Monthly totals for benchmarks, only if the clinic chose to share (M1).
    const { startBenchmarkSchedule } = await import('./lib/benchmarks/clinic');
    if (!process.env.VERCEL && getStorageMode() === 'local') startBenchmarkSchedule();
    // Patient portal: publish and collect requests while the clinic has it on (PP1).
    const { startPortalSchedule } = await import('./lib/portal/clinic');
    if (!process.env.VERCEL && getStorageMode() === 'local') startPortalSchedule();
  }
}
