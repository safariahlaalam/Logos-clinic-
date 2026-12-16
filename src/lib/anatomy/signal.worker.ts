// Runs a signal trace off the main thread, so the 3D view keeps moving while it is built.
import { computeSignal, type SignalCoreRequest, type SignalInput } from './signalCore';

interface Job {
  id: number;
  input: SignalInput;
  req: SignalCoreRequest;
  link: number;
}

const ctx = self as unknown as { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage: (msg: unknown, transfer?: Transferable[]) => void };

ctx.onmessage = (e) => {
  const { id, input, req, link } = e.data;
  try {
    const result = computeSignal(input, req, link);
    const transfer = result ? result.values.flatMap((v) => (v ? [v.buffer] : [])) : [];
    ctx.postMessage({ id, result }, transfer);
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : 'trace failed' });
  }
};
