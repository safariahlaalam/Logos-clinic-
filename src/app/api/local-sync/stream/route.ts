import { NextRequest } from 'next/server';
import { getServerLanSession } from '@/lib/lan-auth';
import { ClinicSyncSnapshot, lanSyncStore, sanitizeSnapshotForRole } from '@/lib/lan-sync-store';
import { getStorageStatus, isCloudStorage } from '@/lib/persistence/document-store';
import { noteStation } from '@/lib/telemetry/clinic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// With shared storage (Supabase) other server instances may save changes this
// instance never sees as events, so the stream also polls the stored version.
const REMOTE_POLL_MS = 2000;

export async function GET(req: NextRequest) {
  const session = await getServerLanSession();
  // Counted for the health report (number of stations only; see telemetry/clinic).
  noteStation(req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local', req.headers.get('user-agent') || '');
  const encoder = new TextEncoder();

  const sanitizeForRole = (snap: ClinicSyncSnapshot): ClinicSyncSnapshot =>
    sanitizeSnapshotForRole(session.role, snap);

  let initial: ClinicSyncSnapshot;
  try {
    initial = await lanSyncStore.refresh();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Storage unavailable';
    return new Response(message, { status: 503 });
  }

  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let poller: ReturnType<typeof setInterval> | null = null;
  let lastSentVersion = initial.version;

  const stop = () => {
    if (unsubscribe) unsubscribe();
    if (heartbeat) clearInterval(heartbeat);
    if (poller) clearInterval(poller);
    unsubscribe = null;
    heartbeat = null;
    poller = null;
  };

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

      const sendSnapshot = (snap: ClinicSyncSnapshot) => {
        if (snap.version === lastSentVersion) return;
        lastSentVersion = snap.version;
        sendEvent('snapshot', sanitizeForRole(snap));
      };

      // Send immediate initial snapshot
      sendEvent('snapshot', sanitizeForRole(initial));

      // Changes saved by this server instance
      unsubscribe = lanSyncStore.subscribe(sendSnapshot);

      // Changes saved by other instances (shared storage only)
      if (isCloudStorage()) {
        let polling = false;
        poller = setInterval(async () => {
          if (polling) return;
          polling = true;
          try {
            const snap = await lanSyncStore.refresh();
            sendSnapshot(snap);
          } catch {
            // Transient storage error: try again on the next tick
          } finally {
            polling = false;
          }
        }, REMOTE_POLL_MS);
      }

      // Keep-alive ping every 20 seconds
      heartbeat = setInterval(() => {
        sendEvent('ping', { ts: Date.now(), storage: getStorageStatus() });
      }, 20000);

      req.signal.addEventListener('abort', () => {
        stop();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
    cancel() {
      stop();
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
