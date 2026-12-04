'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClinicUserRole, SyncedPatient, SyncedQueueEntry } from '@/lib/lan-sync-store';

export type LanConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export function useLanSync(role: ClinicUserRole, deviceName = 'Clinic-PC') {
  const [status, setStatus] = useState<LanConnectionStatus>('connecting');
  const [patients, setPatients] = useState<SyncedPatient[]>([]);
  const [queue, setQueue] = useState<SyncedQueueEntry[]>([]);
  const [canAccessDoctor, setCanAccessDoctor] = useState(role === 'doctor');
  const [connectedCount, setConnectedCount] = useState(1);
  const clientIdRef = useRef(`cli_${Math.random().toString(36).slice(2, 9)}`);

  const pullLatest = useCallback(async () => {
    try {
      const res = await fetch('/api/local-sync', {
        headers: { 'x-clinic-role': role },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Sync fetch failed');
      const data = await res.json();
      setPatients(Array.isArray(data.patients) ? data.patients : []);
      setQueue(Array.isArray(data.queue) ? data.queue : []);
      setCanAccessDoctor(Boolean(data.permissions?.canAccessDoctorWorkspace));
      setConnectedCount(data.connectedDevices?.length || 1);
    } catch {
      setStatus('offline');
    }
  }, [role]);

  useEffect(() => {
    pullLatest();

    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      setStatus('connecting');
      const url = `/api/local-sync/stream?clientId=${clientIdRef.current}&role=${role}&device=${encodeURIComponent(deviceName)}`;
      es = new EventSource(url);

      es.addEventListener('connected', (e) => {
        setStatus('connected');
        try {
          const payload = JSON.parse((e as MessageEvent).data);
          setConnectedCount(payload.connectedDevices?.length || 1);
        } catch {
          // ignore
        }
      });

      es.addEventListener('sync', () => {
        pullLatest();
      });

      es.onerror = () => {
        setStatus('reconnecting');
        es?.close();
        retryTimer = setTimeout(connect, 3000);
      };
    };

    connect();

    return () => {
      es?.close();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [role, deviceName, pullLatest]);

  const mutateLan = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/local-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-clinic-role': role,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'LAN Sync mutation failed');
      await pullLatest();
      return json;
    },
    [role, pullLatest]
  );

  return {
    status,
    patients,
    queue,
    canAccessDoctor,
    connectedCount,
    refresh: pullLatest,
    mutateLan,
  };
}
