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
  }
}
