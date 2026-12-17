// Sends signal traces to a Web Worker. Where a worker cannot start, the trace runs on this
// thread as before. A cancelled trace stops the worker, so a stale job never delays the next.

import { computeSignal, type SignalCoreRequest, type SignalInput, type SignalResult } from './signalCore';

let worker: Worker | null = null;
let workerFailed = false;
let nextId = 1;

function getWorker(): Worker | null {
  if (worker || workerFailed || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('./signal.worker.ts', import.meta.url));
  } catch {
    workerFailed = true;
  }
  return worker;
}

function stopWorker() {
  worker?.terminate();
  worker = null;
}

const transferables = (input: SignalInput): Transferable[] => {
  const out = new Set<ArrayBuffer>();
  for (const p of input.parts) {
    out.add(p.pos.buffer as ArrayBuffer);
    if (p.index) out.add(p.index.buffer as ArrayBuffer);
    if (p.lowIndex) out.add(p.lowIndex.buffer as ArrayBuffer);
  }
  for (const a of input.anchors) out.add(a.buffer as ArrayBuffer);
  return [...out];
};

/**
 * Traces the signal in a worker. The input's arrays are handed over (they must be copies,
 * as signalInput makes). Rejects with an AbortError when `abort` fires.
 */
export function computeSignalAsync(input: SignalInput, req: SignalCoreRequest, link: number, abort?: AbortSignal): Promise<SignalResult | null> {
  const w = getWorker();
  if (!w) return Promise.resolve(computeSignal(input, req, link));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const done = () => {
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
      abort?.removeEventListener('abort', onAbort);
    };
    const onMessage = (e: MessageEvent<{ id: number; result?: SignalResult | null; error?: string }>) => {
      if (e.data.id !== id) return;
      done();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.result ?? null);
    };
    // The worker script failed to load or crashed: stop using workers and tell the caller.
    const onError = (e: ErrorEvent) => {
      e.preventDefault();
      done();
      stopWorker();
      workerFailed = true;
      reject(new Error('worker unavailable'));
    };
    const onAbort = () => {
      done();
      stopWorker();
      reject(new DOMException('Trace cancelled', 'AbortError'));
    };
    if (abort?.aborted) return onAbort();
    w.addEventListener('message', onMessage);
    w.addEventListener('error', onError);
    abort?.addEventListener('abort', onAbort);
    w.postMessage({ id, input, req: { mode: req.mode, stimulusId: req.stimulusId ?? null, blockId: req.blockId ?? null }, link }, transferables(input));
  });
}
