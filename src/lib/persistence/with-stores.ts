// src/lib/persistence/with-stores.ts
import { StorageNotConfiguredError } from '@/lib/persistence/document-store';

export interface RequestScopedStore {
  /** Load the latest saved state before the request is handled. */
  refresh(): Promise<unknown>;
  /** Save pending changes before the response is sent. */
  flush?(): Promise<void>;
}

/**
 * Runs a route handler with up-to-date stores and saves their changes before
 * responding. On serverless hosts work done after the response may never run,
 * so the save has to finish first.
 */
export async function withStores(
  stores: RequestScopedStore[],
  handler: () => Promise<Response>
): Promise<Response> {
  try {
    for (const store of stores) await store.refresh();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Storage unavailable';
    return Response.json(
      { ok: false, error: message },
      { status: err instanceof StorageNotConfiguredError ? 503 : 500 }
    );
  }

  const response = await handler();

  try {
    for (const store of stores) await store.flush?.();
  } catch (err) {
    console.error('[LOGOS] Failed to save changes:', err);
    const message = err instanceof Error ? err.message : 'Unknown storage error';
    return Response.json(
      {
        ok: false,
        error: `The action ran but its result could not be saved: ${message}`,
      },
      { status: 500 }
    );
  }
  return response;
}
