// src/lib/persistence/with-stores.ts
import {
  DocumentConflictError,
  ReadOnlyStorageError,
  StorageNotConfiguredError,
  getStorageStatus,
} from '@/lib/persistence/document-store';

export interface RequestScopedStore {
  /** Load the latest saved state before the request is handled. */
  refresh(): Promise<unknown>;
  /** Save pending changes before the response is sent. */
  flush?(): Promise<void>;
}

export interface WithStoresOptions {
  /**
   * Refuse the request on the read-only cloud copy before the handler runs.
   * Use for actions with outside effects (e.g. sending WhatsApp messages) that
   * must not happen when their result cannot be recorded.
   */
  blockWhenReadOnly?: boolean;
}

/** Maps storage errors to HTTP responses; returns null for other errors. */
export function storageErrorResponse(err: unknown): Response | null {
  if (err instanceof ReadOnlyStorageError) {
    return Response.json({ ok: false, code: 'READ_ONLY', error: err.message }, { status: 423 });
  }
  if (err instanceof StorageNotConfiguredError) {
    return Response.json({ ok: false, error: err.message }, { status: 503 });
  }
  if (err instanceof DocumentConflictError) {
    return Response.json({ ok: false, code: 'VERSION_CONFLICT', error: err.message }, { status: 409 });
  }
  return null;
}

/**
 * Runs a route handler with up-to-date stores and saves their changes before
 * responding. On serverless hosts work done after the response may never run,
 * so the save has to finish first.
 */
export async function withStores(
  stores: RequestScopedStore[],
  handler: () => Promise<Response>,
  options: WithStoresOptions = {}
): Promise<Response> {
  if (options.blockWhenReadOnly && getStorageStatus().readOnly) {
    return storageErrorResponse(new ReadOnlyStorageError())!;
  }

  try {
    for (const store of stores) await store.refresh();
  } catch (err) {
    const mapped = storageErrorResponse(err);
    if (mapped) return mapped;
    const message = err instanceof Error ? err.message : 'Storage unavailable';
    return Response.json({ ok: false, error: message }, { status: 500 });
  }

  let response: Response;
  try {
    response = await handler();
  } catch (err) {
    const mapped = storageErrorResponse(err);
    if (mapped) return mapped;
    throw err;
  }

  try {
    for (const store of stores) await store.flush?.();
  } catch (err) {
    const mapped = storageErrorResponse(err);
    if (mapped) return mapped;
    console.error('[LOGOS] Failed to save changes:', err);
    const message = err instanceof Error ? err.message : 'Unknown storage error';
    return Response.json(
      { ok: false, error: `The action ran but its result could not be saved: ${message}` },
      { status: 500 }
    );
  }
  return response;
}
