import { NextRequest } from 'next/server';
import {
  ClinicUserRole,
  connectedLanClients,
  lanEmitter,
  readLanState,
} from '@/lib/lan-sync-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const clientId =
    req.nextUrl.searchParams.get('clientId') || `dev_${Date.now()}`;
  const role: ClinicUserRole =
    req.nextUrl.searchParams.get('role') === 'doctor' ? 'doctor' : 'secretary';
  const deviceName =
    req.nextUrl.searchParams.get('device') || `${role}-pc`;

  connectedLanClients.set(clientId, { role, deviceName, lastSeen: Date.now() });

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, payload: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)
        );
      };

      // Send immediate connected handshake + version
      const initial = readLanState();
      send('connected', {
        clientId,
        version: initial.version,
        connectedDevices: Array.from(connectedLanClients.values()),
      });

      const onChange = (nextState: { version: number; updatedAt: string }) => {
        send('sync', {
          version: nextState.version,
          updatedAt: nextState.updatedAt,
          connectedDevices: Array.from(connectedLanClients.values()),
        });
      };

      lanEmitter.on('state-changed', onChange);

      // Heartbeat every 15s to detect disconnects quickly
      const heartbeat = setInterval(() => {
        connectedLanClients.set(clientId, {
          role,
          deviceName,
          lastSeen: Date.now(),
        });
        send('ping', { ts: Date.now() });
      }, 15000);

      req.signal.addEventListener('abort', () => {
        clearInterval(heartbeat);
        lanEmitter.off('state-changed', onChange);
        connectedLanClients.delete(clientId);
        controller.close();
      });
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
