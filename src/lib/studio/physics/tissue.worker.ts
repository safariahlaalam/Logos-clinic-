// Runs the simulated tissue off the page's thread, so the operating view keeps drawing while it solves.
import { createTissueHost, frameBuffers, type TissueCmd, type TissueReply } from './tissueHost';

const ctx = self as unknown as { onmessage: ((e: MessageEvent<TissueCmd>) => void) | null; postMessage: (msg: unknown, transfer?: Transferable[]) => void };

const host = createTissueHost((reply: TissueReply) => ctx.postMessage(reply, 'frame' in reply ? frameBuffers(reply.frame) : []));
ctx.onmessage = (e) => host.handle(e.data);
