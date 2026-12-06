import { NextRequest } from 'next/server';
import { getServerLanSession } from '@/lib/lan-auth';
import { ClinicSyncSnapshot, lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await getServerLanSession();
  const encoder = new TextEncoder();

  const sanitizeForRole = (snap: ClinicSyncSnapshot): ClinicSyncSnapshot => {
    const canReadClinical = hasClinicPermission(
      session.role,
      'read_clinical_records',
      snap.accessPolicy
    );
    return canReadClinical ? snap : { ...snap, encounters: {} };
  };

  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // Stream closed
        }
      };

      // Send immediate initial snapshot
      sendEvent('snapshot', sanitizeForRole(lanSyncStore.getSnapshot()));

      // Subscribe to live mutations
      unsubscribe = lanSyncStore.subscribe((nextSnap) => {
        sendEvent('snapshot', sanitizeForRole(nextSnap));
      });

      // Keep-alive ping every 20 seconds
      heartbeat = setInterval(() => {
        sendEvent('ping', { ts: Date.now() });
      }, 20000);

      req.signal.addEventListener('abort', () => {
        if (unsubscribe) unsubscribe();
        if (heartbeat) clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
    cancel() {
      if (unsubscribe) unsubscribe();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
