// Starts the simulated tissue's worker. Where workers cannot start (or one failed to load
// before), returns null and the tissue runs on the page's own thread as before.

let failed = false;

export function spawnTissueWorker(): Worker | null {
  if (failed || typeof Worker === 'undefined') return null;
  try {
    return new Worker(new URL('./tissue.worker.ts', import.meta.url));
  } catch {
    failed = true;
    return null;
  }
}

/** A worker failed to load or crashed: later wounds use the page's thread. */
export function tissueWorkerFailed() {
  failed = true;
}
