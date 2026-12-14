'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_REJECTIONS,
  afterReplay,
  describeQueued,
  heldGroups,
  replayOutcome,
  splitByAuthor,
  type HeldGroup,
  type OfflineRejection,
  type QueuedMutation,
} from '@/lib/sync/offline-replay';
import { newChangeId } from '@/lib/sync/changes';
import type { ImportedPatientInput } from '@/lib/import/normalize';
import type {
  ClinicalEncounterDraft,
  ClinicExpenseEntry,
  ClinicStaffPayrollRecord,
  ClinicSyncSnapshot,
} from '@/lib/lan-sync-store';
import type { StorageStatus } from '@/lib/persistence/document-store';
import { ClinicAccessPolicy } from '@/lib/rbac';
import { AppointmentQueueStatus, PediatricProfile, PlatformRole, UnifiedAppointment } from '@/types/clinic-platform';

export type SyncConnectionState = 'connected' | 'reconnecting' | 'offline';

export interface ActiveSessionInfo {
  userId: string;
  clinicId: string;
  displayName: string;
  role: PlatformRole;
}

const SNAPSHOT_CACHE_KEY = 'logos_realtime_snapshot_cache_v2';
const OFFLINE_QUEUE_KEY = 'logos_realtime_offline_queue_v2';
const OFFLINE_REJECTED_KEY = 'logos_realtime_offline_rejected_v1';

export function useClinicRealtimeSync() {
  const [snapshot, setSnapshot] = useState<ClinicSyncSnapshot | null>(null);
  // Until the server answers, assume the least-privileged role with no name,
  // so nothing doctor-only or invented is shown before the real session loads.
  const [session, setSession] = useState<ActiveSessionInfo>({
    userId: '',
    clinicId: 'clinic-default',
    displayName: '',
    role: 'secretary',
  });
  const [connectionState, setConnectionState] =
    useState<SyncConnectionState>('reconnecting');
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [lastError, setLastError] = useState<string | null>(null);
  // Changes saved offline that the server refused when they were replayed.
  const [offlineRejected, setOfflineRejected] = useState<OfflineRejection[]>([]);
  // Where the server keeps data: clinic PC (with cloud backup status) or the read-only cloud copy.
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const versionRef = useRef<number | undefined>(undefined);
  // Changes saved offline by someone who is not signed in here now.
  const [heldOffline, setHeldOffline] = useState<HeldGroup[]>([]);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const flushingRef = useRef(false);

  const persistSnapshotLocally = useCallback((snap: ClinicSyncSnapshot) => {
    versionRef.current = snap.version;
    setSnapshot(snap);
    try {
      localStorage.setItem(SNAPSHOT_CACHE_KEY, JSON.stringify(snap));
    } catch {
      // Ignore quota errors
    }
  }, []);

  const readOfflineQueue = useCallback((): QueuedMutation[] => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? (JSON.parse(raw) as QueuedMutation[]) : [];
    } catch {
      return [];
    }
  }, []);

  const writeOfflineQueue = useCallback((items: QueuedMutation[]) => {
    setPendingCount(items.length);
    setHeldOffline(heldGroups(splitByAuthor(items, sessionRef.current.userId).held));
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
    } catch {
      // Ignore quota errors
    }
  }, []);

  const fetchInitialState = useCallback(async () => {
    try {
      const res = await fetch('/api/local-sync', { cache: 'no-store' });
      if (!res.ok) throw new Error('Sync fetch failed');
      const data = await res.json();
      if (data.session) setSession(data.session);
      if (data.snapshot) persistSnapshotLocally(data.snapshot);
      if (data.storage) setStorage(data.storage as StorageStatus);
      setConnectionState('connected');
      setLastError(null);
    } catch {
      // Fall back to cached snapshot when offline
      try {
        const cached = localStorage.getItem(SNAPSHOT_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as ClinicSyncSnapshot;
          versionRef.current = parsed.version;
          setSnapshot(parsed);
        }
      } catch {
        // Ignore
      }
      setConnectionState('offline');
    }
  }, [persistSnapshotLocally]);

  const saveRejected = useCallback((items: OfflineRejection[]) => {
    const kept = items.slice(0, MAX_REJECTIONS);
    setOfflineRejected(kept);
    try {
      localStorage.setItem(OFFLINE_REJECTED_KEY, JSON.stringify(kept));
    } catch {
      // Ignore quota errors
    }
  }, []);

  const dismissOfflineRejected = useCallback(
    (id?: string) => {
      let current: OfflineRejection[] = [];
      try {
        current = JSON.parse(localStorage.getItem(OFFLINE_REJECTED_KEY) || '[]') as OfflineRejection[];
      } catch {
        current = [];
      }
      saveRejected(id ? current.filter((r) => r.id !== id) : []);
    },
    [saveRejected]
  );

  const flushOfflineQueue = useCallback(async () => {
    // One replay at a time: this tab (flushingRef) and other tabs (Web Locks), so two tabs never send the same queue.
    if (flushingRef.current) return;
    const replay = async () => {
      const me = sessionRef.current.userId;
      if (!me) return; // the session has not loaded yet
      const { mine } = splitByAuthor(readOfflineQueue(), me);
      if (mine.length === 0) {
        writeOfflineQueue(readOfflineQueue());
        return;
      }
      const finished = new Set<string>();
      const rejected: OfflineRejection[] = [];
      for (const item of mine) {
        let status: number | null = null;
        let data: { snapshot?: ClinicSyncSnapshot; code?: unknown; error?: unknown } = {};
        try {
          const res = await fetch('/api/local-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.author ? { ...item.body, queuedBy: item.author } : item.body),
          });
          status = res.status;
          data = await res.json().catch(() => ({}));
        } catch {
          status = null;
        }
        if (data.snapshot) persistSnapshotLocally(data.snapshot);
        const outcome = replayOutcome(status, data.code);
        if (outcome === 'retry' && status === null) break; // still offline: try the rest later, in order
        if (outcome === 'done') finished.add(item.id);
        if (outcome === 'rejected') {
          finished.add(item.id);
          // Retrying will not help (slot taken, clinic closed, no permission, notes changed elsewhere): tell staff instead of losing it quietly.
          rejected.push({
            id: item.id,
            action: String(item.body.action ?? ''),
            what: describeQueued(item.body),
            code: typeof data.code === 'string' ? data.code : undefined,
            error: typeof data.error === 'string' ? data.error : undefined,
            savedAt: item.createdAt,
            ...(item.body.action === 'save_encounter' && data.code === 'VISIT_CONFLICT'
              ? { draft: item.body.payload as ClinicalEncounterDraft }
              : {}),
          });
        }
      }
      // Changes added while replaying stay in the queue.
      writeOfflineQueue(afterReplay(readOfflineQueue(), finished));
      if (rejected.length > 0) {
        let current: OfflineRejection[] = [];
        try {
          current = JSON.parse(localStorage.getItem(OFFLINE_REJECTED_KEY) || '[]') as OfflineRejection[];
        } catch {
          current = [];
        }
        saveRejected([...rejected, ...current]);
      }
    };
    flushingRef.current = true;
    try {
      const locks = (navigator as Navigator & { locks?: { request: (name: string, opts: { ifAvailable: boolean }, cb: (lock: unknown) => Promise<void>) => Promise<void> } }).locks;
      if (locks?.request) {
        await locks.request('logos-offline-replay', { ifAvailable: true }, async (lock) => {
          if (lock) await replay();
        });
      } else {
        await replay();
      }
    } finally {
      flushingRef.current = false;
    }
  }, [persistSnapshotLocally, readOfflineQueue, writeOfflineQueue, saveRejected]);

  /** Drops held changes saved by someone else on this browser (all, or one person's). */
  const discardHeldOffline = useCallback(
    (author?: string) => {
      const me = sessionRef.current.userId;
      writeOfflineQueue(readOfflineQueue().filter((q) => !q.author || q.author === me || (author !== undefined && q.author !== author)));
    },
    [readOfflineQueue, writeOfflineQueue]
  );

  // The live stream sends data filtered for the person signed in when it connected,
  // so it reconnects whenever that changes (role switch, sign-out).
  const streamIdentity = `${session.userId}|${session.role}`;

  // Held changes depend on who is signed in here.
  useEffect(() => {
    const q = readOfflineQueue();
    setPendingCount(q.length);
    setHeldOffline(heldGroups(splitByAuthor(q, session.userId).held));
  }, [session.userId, readOfflineQueue]);

  // Initial load + SSE real-time subscription
  useEffect(() => {
    setPendingCount(readOfflineQueue().length);
    try {
      setOfflineRejected(JSON.parse(localStorage.getItem(OFFLINE_REJECTED_KEY) || '[]') as OfflineRejection[]);
    } catch {
      // Ignore
    }
    void fetchInitialState();

    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connectSse = () => {
      if (disposed) return;
      try {
        eventSource = new EventSource('/api/local-sync/stream');
        eventSource.addEventListener('open', () => {
          setConnectionState('connected');
          void flushOfflineQueue();
        });
        eventSource.addEventListener('snapshot', (evt) => {
          try {
            const nextSnap = JSON.parse((evt as MessageEvent).data) as ClinicSyncSnapshot;
            persistSnapshotLocally(nextSnap);
            setConnectionState('connected');
          } catch {
            // Ignore malformed SSE payload
          }
        });
        eventSource.addEventListener('ping', (evt) => {
          try {
            const ping = JSON.parse((evt as MessageEvent).data) as { storage?: StorageStatus };
            if (ping.storage) setStorage(ping.storage);
          } catch {
            // Ignore malformed ping
          }
        });
        eventSource.onerror = () => {
          eventSource?.close();
          setConnectionState(navigator.onLine ? 'reconnecting' : 'offline');
          if (!disposed) {
            reconnectTimer = setTimeout(connectSse, 3000);
          }
        };
      } catch {
        setConnectionState('offline');
      }
    };

    connectSse();

    const onOnline = () => {
      setConnectionState('reconnecting');
      void flushOfflineQueue();
      void fetchInitialState();
    };
    const onOffline = () => setConnectionState('offline');

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      disposed = true;
      eventSource?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [fetchInitialState, flushOfflineQueue, persistSnapshotLocally, readOfflineQueue, streamIdentity]);

  const sendMutation = useCallback(
    async (
      rawBody: Record<string, unknown>,
      options?: { queueIfOffline?: boolean }
    ): Promise<{ ok: boolean; error?: string; code?: string; snapshot?: ClinicSyncSnapshot; result?: unknown; current?: unknown; duplicate?: boolean; conflicts?: unknown; appointment?: UnifiedAppointment }> => {
      // Every change gets its id now, so resending it (after a lost answer, or from the offline queue) cannot apply it twice.
      const body =
        rawBody.action === 'switch_role' || rawBody.action === 'sign_out' || rawBody.changeId
          ? rawBody
          : { ...rawBody, changeId: newChangeId() };
      try {
        const res = await fetch('/api/local-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...body,
            expectedVersion: versionRef.current,
          }),
        });
        const data = await res.json();

        if (res.status === 409 && data.code === 'VERSION_CONFLICT' && data.snapshot) {
          // Another device saved first: take the latest copy and send the same change again.
          // Record-level checks (slot taken, visit notes changed) still refuse a stale change.
          persistSnapshotLocally(data.snapshot);
          const retryRes = await fetch('/api/local-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...body,
              expectedVersion: data.snapshot.version,
            }),
          });
          const retryData = await retryRes.json();
          if (retryData.snapshot) persistSnapshotLocally(retryData.snapshot);
          if (retryData.session) setSession(retryData.session);
          if (!retryRes.ok) {
            setLastError(retryData.error || 'Sync conflict could not be resolved');
            return { ok: false, error: retryData.error, code: typeof retryData.code === 'string' ? retryData.code : undefined, current: retryData.current, conflicts: retryData.conflicts };
          }
          setLastError(null);
          return { ok: true, snapshot: retryData.snapshot, result: retryData.result, duplicate: retryData.duplicate === true, appointment: retryData.appointment };
        }

        if (!res.ok) {
          if (data.snapshot) persistSnapshotLocally(data.snapshot);
          // A visit-notes conflict or a calendar clash is shown as a choice, not as an error banner.
          if (data.code !== 'VISIT_CONFLICT' && data.code !== 'CONFLICT') setLastError(data.error || 'Action failed');
          return { ok: false, error: data.error, code: typeof data.code === 'string' ? data.code : undefined, current: data.current, conflicts: data.conflicts };
        }

        if (data.snapshot) persistSnapshotLocally(data.snapshot);
        if (data.session) setSession(data.session);
        setLastError(null);
        return { ok: true, snapshot: data.snapshot, result: data.result, duplicate: data.duplicate === true, appointment: data.appointment };
      } catch {
        setConnectionState('offline');
        if (options?.queueIfOffline !== false) {
          const existing = readOfflineQueue();
          const who = sessionRef.current;
          writeOfflineQueue([
            ...existing,
            { id: `q-${Date.now()}-${existing.length}`, body, createdAt: Date.now(), author: who.userId || undefined, authorName: who.displayName || undefined },
          ]);
          return { ok: true };
        }
        return { ok: false, error: 'Offline' };
      }
    },
    [persistSnapshotLocally, readOfflineQueue, writeOfflineQueue]
  );

  const registerAndBook = useCallback(
    (payload: {
      fullName: string;
      phone: string;
      age?: number;
      gender?: 'male' | 'female';
      allergies?: string[];
      whatsappConsent?: boolean;
      visitKind?: 'consultation' | 'follow_up' | 'lab_radiology_only' | 'procedure';
      feeIqd?: number;
      scheduledTime?: string;
      appointmentDate?: string;
      notes?: string;
      patientId?: string;
      durationMinutes?: number;
      practitioner?: string;
    }) => sendMutation({ action: 'register_and_book', payload }),
    [sendMutation]
  );

  /** Moves or edits one appointment; refused with code CONFLICT (and the clashes) unless acceptConflicts. */
  const editAppointment = useCallback(
    (payload: {
      appointmentId: string;
      date?: string;
      time?: string;
      durationMinutes?: number;
      practitioner?: string;
      visitKind?: 'consultation' | 'follow_up' | 'lab_radiology_only' | 'procedure';
      notes?: string;
      confirmed?: boolean;
      priority?: { channel: 'whatsapp' | 'phone' | 'desk'; note?: string } | null;
      /** For a repeating visit: only this one, this and the following, or all. */
      scope?: 'one' | 'following' | 'all';
      acceptConflicts?: boolean;
    }) => sendMutation({ action: 'edit_appointment', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  const reorderQueue = useCallback(
    (payload: { date: string; orderedIds: string[] }) => sendMutation({ action: 'reorder_queue', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  const repeatAppointment = useCallback(
    (payload: { appointmentId: string; freq: 'weekly' | 'monthly' | 'days'; interval: number; count: number }) =>
      sendMutation({ action: 'repeat_appointment', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  const updateAppointmentStatus = useCallback(
    (payload: {
      appointmentId: string;
      status: AppointmentQueueStatus;
      delayMinutes?: number;
      postponedTo?: string;
      postponeReason?: string;
      notifyDoctor?: boolean;
    }) => sendMutation({ action: 'update_appointment_status', payload }),
    [sendMutation]
  );

  /** base: the version of the station's notes the editor started from (null: started empty). force: keep mine over a newer version. */
  const saveEncounter = useCallback(
    (payload: ClinicalEncounterDraft, opts?: { base?: string | null; force?: boolean }) =>
      sendMutation({
        action: 'save_encounter',
        payload,
        ...(opts && 'base' in opts ? { baseUpdatedAt: opts.base } : {}),
        ...(opts?.force ? { force: true } : {}),
      }),
    [sendMutation]
  );

  const updateClinicSettings = useCallback(
    (payload: {
      clinicNameAr?: string;
      clinicNameEn?: string;
      specialty?: string;
      accessPolicy?: Partial<ClinicAccessPolicy>;
    }) => sendMutation({ action: 'update_settings', payload }),
    [sendMutation]
  );

  // Finance (server-validated; requires manage_finances)
  const addExpense = useCallback(
    (payload: Omit<ClinicExpenseEntry, 'id' | 'createdAt'>) =>
      sendMutation({ action: 'add_expense', payload }),
    [sendMutation]
  );

  const deleteExpense = useCallback(
    (id: string) => sendMutation({ action: 'delete_expense', payload: { id } }),
    [sendMutation]
  );

  const upsertStaff = useCallback(
    (payload: Omit<ClinicStaffPayrollRecord, 'id' | 'updatedAt'> & { id?: string }) =>
      sendMutation({ action: 'upsert_staff', payload }),
    [sendMutation]
  );

  const deleteStaff = useCallback(
    (id: string) => sendMutation({ action: 'delete_staff', payload: { id } }),
    [sendMutation]
  );

  /** Not queued offline: the caller keeps its local copy until the server confirms. */
  const importFinance = useCallback(
    (payload: { expenses: unknown[]; staff: unknown[] }) =>
      sendMutation({ action: 'import_finance', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  /** Not queued offline: it replaces the whole pediatric profile, so a stale replay could undo newer entries. */
  const updatePatientPediatrics = useCallback(
    (payload: {
      patientId: string;
      dateOfBirth?: string | null;
      gender?: 'male' | 'female';
      pediatric?: PediatricProfile;
    }) =>
      sendMutation({ action: 'update_patient_pediatrics', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  const importPatients = useCallback(
    async (payload: {
      batchId: string;
      fileName: string;
      sourceFormat: string;
      patients: ImportedPatientInput[];
      duplicateMode: 'skip' | 'merge';
      codeMode: 'new' | 'legacy';
      whatsappConsent: boolean;
    }) => {
      const res = await sendMutation({ action: 'import_patients', payload }, { queueIfOffline: false });
      return { ...res, result: res.result as { created: number; merged: number; skipped: number; rejected: number } | undefined };
    },
    [sendMutation]
  );

  const undoPatientImport = useCallback(
    async (batchId: string) => {
      const res = await sendMutation({ action: 'undo_patient_import', payload: { batchId } }, { queueIfOffline: false });
      return { ...res, result: res.result as { removed: number; kept: number; restored: number; notRestored: number } | undefined };
    },
    [sendMutation]
  );

  // Billing: never queued offline. Money handling needs the server's answer
  // (receipt number, balance check) before the receptionist hands anything over.
  const createInvoice = useCallback(
    async (payload: {
      id: string;
      patientId: string;
      appointmentId?: string;
      practitioner?: string;
      date: string;
      lines: Array<{ id?: string; kind: string; description: string; quantity: number; unitPriceIqd: number; serviceId?: string }>;
      discountIqd: number;
      notes?: string;
    }) => {
      const res = await sendMutation({ action: 'create_invoice', payload }, { queueIfOffline: false });
      return { ...res, result: res.result as { invoiceId: string; number: string; replayed: boolean } | undefined };
    },
    [sendMutation]
  );

  const recordPayment = useCallback(
    async (payload: {
      id: string;
      invoiceId: string;
      kind: 'payment' | 'refund';
      amountIqd: number;
      method: string;
      date: string;
      reference?: string;
      note?: string;
    }) => {
      const res = await sendMutation({ action: 'record_payment', payload }, { queueIfOffline: false });
      return { ...res, result: res.result as { paymentId: string; number: string; replayed: boolean } | undefined };
    },
    [sendMutation]
  );

  const voidInvoice = useCallback(
    async (invoiceId: string, reason: string) => {
      const res = await sendMutation({ action: 'void_invoice', payload: { invoiceId, reason } }, { queueIfOffline: false });
      return { ...res, result: res.result as { invoiceId: string } | undefined };
    },
    [sendMutation]
  );

  // Price list and commission rules (finance managers only; never queued offline).
  const upsertService = useCallback(
    (payload: { id: string; name: string; kind: string; priceIqd: number; directCostIqd: number; active: boolean }) =>
      sendMutation({ action: 'upsert_service', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  // Stock. Not queued offline: a refused movement must be seen at once.
  const upsertInventoryItem = useCallback(
    (payload: { id: string; name: string; category: string; unit: string; minStock: number; expiryWarnDays: number; active: boolean }) =>
      sendMutation({ action: 'upsert_inventory_item', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const receiveStock = useCallback(
    (payload: {
      movementId: string;
      batchId: string;
      itemId: string;
      quantity: number;
      unitCostIqd: number;
      lot?: string;
      expiryDate?: string;
      supplier?: string;
      date: string;
    }) => sendMutation({ action: 'receive_stock', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const recordInventoryMovement = useCallback(
    (payload: { movementId: string; itemId: string; kind: 'use' | 'waste' | 'adjust'; quantity: number; batchId?: string; reason?: string; date: string }) =>
      sendMutation({ action: 'record_inventory_movement', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const setServiceItemUse = useCallback(
    (payload: { serviceId: string; items: Array<{ itemId: string; quantity: number }> }) =>
      sendMutation({ action: 'set_service_item_use', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  // Signed visits and lab results (never queued offline: the doctor must see
  // whether the signature was accepted).
  const signVisit = useCallback(
    (payload: {
      draft: ClinicalEncounterDraft;
      followUp?: { dueDate: string; note?: string };
      acks?: Record<string, string>;
      noKnownAllergiesConfirmed?: boolean;
    }) =>
      sendMutation({ action: 'sign_visit', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const amendVisit = useCallback(
    (payload: { visitId: string; draft: ClinicalEncounterDraft; reason: string; acks?: Record<string, string>; noKnownAllergiesConfirmed?: boolean }) =>
      sendMutation({ action: 'amend_visit', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const addLabResult = useCallback(
    (payload: { id: string; patientId: string; test: string; value: number; unit: string; refLow?: number; refHigh?: number; date: string; source?: { fileName: string; sha256: string } }) =>
      sendMutation({ action: 'add_lab_result', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const voidLabResult = useCallback(
    (payload: { id: string; reason: string }) => sendMutation({ action: 'void_lab_result', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  // Paediatric dose table sign-off (physicians only; never queued offline).
  const signOffDoseEntry = useCallback(
    (payload: { entryId: string; checkedAgainst: string }) => sendMutation({ action: 'sign_off_dose_entry', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const withdrawDoseSignOff = useCallback(
    (payload: { entryId: string; reason: string }) => sendMutation({ action: 'withdraw_dose_sign_off', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  // Patient recall (never queued offline: outcomes must not be replayed late).
  const setRecallRules = useCallback(
    (payload: { chronic: Array<{ id: string; condition: string; intervalDays: number }>; lapsedDays: number; followUpLeadDays: number; snoozeDays: number }) =>
      sendMutation({ action: 'set_recall_rules', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const setFollowUp = useCallback(
    (payload: { patientId: string; dueDate: string | null; note?: string }) =>
      sendMutation({ action: 'set_follow_up', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const recordRecallContact = useCallback(
    (payload: { id: string; patientId: string; recallKey: string; outcome: string; channel: 'phone' | 'whatsapp'; note?: string; date: string }) =>
      sendMutation({ action: 'record_recall_contact', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const allowRecallContact = useCallback(
    (patientId: string) => sendMutation({ action: 'allow_recall_contact', payload: { patientId } }, { queueIfOffline: false }),
    [sendMutation]
  );

  const upsertCommissionRule = useCallback(
    (payload: { id: string; practitioner: string; percent: number; basis: string; kinds: string[]; effectiveFrom: string; active: boolean }) =>
      sendMutation({ action: 'upsert_commission_rule', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  // Clinic profile: letterhead, AI switches, shared templates, document index (never queued offline).
  const updateBranding = useCallback(
    (payload: { clinicNameAr?: string; clinicNameEn?: string; branding: Record<string, unknown> }) =>
      sendMutation({ action: 'update_branding', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  // Clinic AI: memory and decisions on the assistant's proposals (never queued offline).
  const addClinicMemory = useCallback(
    (payload: { id: string; kind: string; text: string }) => sendMutation({ action: 'add_clinic_memory', payload }, { queueIfOffline: false }),
    [sendMutation]
  );
  const removeClinicMemory = useCallback(
    (id: string) => sendMutation({ action: 'remove_clinic_memory', payload: { id } }, { queueIfOffline: false }),
    [sendMutation]
  );
  const decideAiAction = useCallback(
    (id: string, decision: 'confirm' | 'undo' | 'dismiss') => sendMutation({ action: 'decide_ai_action', payload: { id, decision } }, { queueIfOffline: false }),
    [sendMutation]
  );
  const updateAiPreferences = useCallback(
    (payload: { enabled?: Record<string, boolean>; secretaryCanUseAi?: boolean; browserDictation?: boolean; agents?: Record<string, boolean> }) =>
      sendMutation({ action: 'update_ai_preferences', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  const applyPostponement = useCallback(
    async (payload: { reason: string; moves: Array<{ appointmentId: string; date: string; time: string }> }) => {
      const res = await sendMutation({ action: 'apply_postponement', payload }, { queueIfOffline: false });
      return { ...res, result: res.result as { batchId: string; moved: number } | undefined };
    },
    [sendMutation]
  );

  const undoPostponement = useCallback(
    async (batchId: string) => {
      const res = await sendMutation({ action: 'undo_postponement', payload: { batchId } }, { queueIfOffline: false });
      return { ...res, result: res.result as { restored: number; skipped: number } | undefined };
    },
    [sendMutation]
  );

  const updateSchedule = useCallback(
    async (payload: unknown) => {
      const res = await sendMutation({ action: 'update_schedule', payload }, { queueIfOffline: false });
      return { ...res, result: res.result as { orphanedIds: string[] } | undefined };
    },
    [sendMutation]
  );

  const upsertClinicalTemplate = useCallback(
    (payload: unknown) => sendMutation({ action: 'upsert_clinical_template', payload }, { queueIfOffline: false }),
    [sendMutation]
  );

  const deleteClinicalTemplate = useCallback(
    (id: string) => sendMutation({ action: 'delete_clinical_template', payload: { id } }, { queueIfOffline: false }),
    [sendMutation]
  );

  const importDocuments = useCallback(
    async (batchId: string, documents: unknown[]) => {
      const res = await sendMutation({ action: 'import_documents', payload: { batchId, documents } }, { queueIfOffline: false });
      return { ...res, result: res.result as { added: number; duplicates: number } | undefined };
    },
    [sendMutation]
  );

  const undoDocumentImport = useCallback(
    async (batchId: string) => {
      const res = await sendMutation({ action: 'undo_document_import', payload: { batchId } }, { queueIfOffline: false });
      return { ...res, result: res.result as { removed: number } | undefined };
    },
    [sendMutation]
  );

  /**
   * Signs out on this browser: the cached copy of the clinic and the refused-changes
   * list are removed. Changes still waiting to be sent stay, tied to who saved them.
   */
  const signOut = useCallback(async () => {
    const res = await sendMutation({ action: 'sign_out' }, { queueIfOffline: false });
    if (!res.ok) return res;
    try {
      localStorage.removeItem(SNAPSHOT_CACHE_KEY);
      localStorage.removeItem(OFFLINE_REJECTED_KEY);
    } catch {
      // Ignore
    }
    setOfflineRejected([]);
    // Keep the new (signed-out) view in memory only.
    if (res.snapshot) {
      versionRef.current = res.snapshot.version;
      setSnapshot(res.snapshot);
      try {
        localStorage.removeItem(SNAPSHOT_CACHE_KEY);
      } catch {
        // Ignore
      }
    }
    return res;
  }, [sendMutation]);

  const switchRole = useCallback(
    (role: PlatformRole, pin: string, displayName?: string) =>
      sendMutation(
        { action: 'switch_role', role, pin, displayName },
        { queueIfOffline: false }
      ),
    [sendMutation]
  );

  return {
    snapshot,
    session,
    connectionState,
    pendingCount,
    offlineRejected,
    dismissOfflineRejected,
    heldOffline,
    discardHeldOffline,
    signOut,
    lastError,
    storage,
    clearError: () => setLastError(null),
    refresh: fetchInitialState,
    registerAndBook,
    editAppointment,
    reorderQueue,
    repeatAppointment,
    updateAppointmentStatus,
    saveEncounter,
    updateClinicSettings,
    addExpense,
    deleteExpense,
    upsertStaff,
    deleteStaff,
    importFinance,
    updatePatientPediatrics,
    importPatients,
    undoPatientImport,
    createInvoice,
    recordPayment,
    voidInvoice,
    upsertService,
    upsertInventoryItem,
    receiveStock,
    recordInventoryMovement,
    setServiceItemUse,
    setRecallRules,
    setFollowUp,
    recordRecallContact,
    allowRecallContact,
    signVisit,
    amendVisit,
    addLabResult,
    voidLabResult,
    signOffDoseEntry,
    withdrawDoseSignOff,
    upsertCommissionRule,
    updateBranding,
    updateAiPreferences,
    addClinicMemory,
    removeClinicMemory,
    decideAiAction,
    updateSchedule,
    applyPostponement,
    undoPostponement,
    upsertClinicalTemplate,
    deleteClinicalTemplate,
    importDocuments,
    undoDocumentImport,
    switchRole,
  };
}
