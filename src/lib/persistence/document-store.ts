// src/lib/persistence/document-store.ts
//
// Server-side persistence for LOGOS stores.
//
// Each store (clinic records, WhatsApp reminders, AI settings, ...) is one
// JSON document with a version number. Two backends:
//
//  - file:     .logos-data/<file>.json on the machine running the server
//              (a clinic PC on the LAN). Used when Supabase is not configured.
//  - supabase: one row per document in public.logos_documents, saved through
//              the logos_save_document() function, which only writes when the
//              stored version matches (optimistic concurrency) and copies the
//              previous version to public.logos_document_history first.
//
// On Vercel the file backend is refused: serverless disks are not persistent
// and are not shared between instances, so patient data would be lost.

import fs from 'node:fs';
import path from 'node:path';

export interface StoredDocument<T> {
  data: T;
  version: number;
}

export class DocumentConflictError extends Error {
  constructor(id: string) {
    super(`The record "${id}" was changed by another session. Please retry.`);
    this.name = 'DocumentConflictError';
  }
}

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      'Storage is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. ' +
        'Local files cannot be used on Vercel because they are not persistent.'
    );
    this.name = 'StorageNotConfiguredError';
  }
}

interface DocumentBackend {
  readonly kind: 'file' | 'supabase';
  load<T>(id: string, fileName: string): Promise<StoredDocument<T> | null>;
  loadVersion(id: string, fileName: string): Promise<number | null>;
  /** Returns the new version, or null if the stored version did not match. */
  save<T>(
    id: string,
    fileName: string,
    data: T,
    expectedVersion: number,
    keepHistory: number
  ): Promise<number | null>;
  appendAudit(stream: string, fileName: string, entry: Record<string, unknown>): Promise<void>;
}

// ---------------------------------------------------------------------------
// File backend (clinic PC)
// ---------------------------------------------------------------------------

const DATA_DIR = path.join(process.cwd(), '.logos-data');

class FileBackend implements DocumentBackend {
  readonly kind = 'file' as const;
  // A file is owned by this single server process, so versions are tracked in
  // memory; the counter only has to be consistent within the process.
  private versions = new Map<string, number>();

  private filePath(fileName: string) {
    return path.isAbsolute(fileName) ? fileName : path.join(DATA_DIR, fileName);
  }

  async load<T>(id: string, fileName: string): Promise<StoredDocument<T> | null> {
    const file = this.filePath(fileName);
    if (!fs.existsSync(file)) {
      this.versions.set(id, 0);
      return null;
    }
    const raw = fs.readFileSync(file, 'utf8');
    try {
      const data = JSON.parse(raw) as T;
      const version = this.versions.get(id) || 1;
      this.versions.set(id, version);
      return { data, version };
    } catch {
      // Keep an unreadable file for recovery instead of overwriting it later.
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      try {
        fs.renameSync(file, `${file}.unreadable-${stamp}`);
      } catch {
        // If it cannot be moved, refuse to continue rather than overwrite it.
        throw new Error(`Data file ${path.basename(file)} is unreadable and could not be set aside.`);
      }
      this.versions.set(id, 0);
      return null;
    }
  }

  async loadVersion(id: string): Promise<number | null> {
    return this.versions.get(id) ?? null;
  }

  async save<T>(id: string, fileName: string, data: T, expectedVersion: number): Promise<number | null> {
    const current = this.versions.get(id) ?? 0;
    if (current !== expectedVersion) return null;
    const file = this.filePath(fileName);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tempFile = `${file}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempFile, file);
    const next = current + 1;
    this.versions.set(id, next);
    return next;
  }

  async appendAudit(_stream: string, fileName: string, entry: Record<string, unknown>): Promise<void> {
    const file = this.filePath(fileName);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(
      file,
      `${JSON.stringify({ ...entry, timestamp: new Date().toISOString() })}\n`,
      'utf8'
    );
  }
}

// ---------------------------------------------------------------------------
// Supabase backend (Vercel / any multi-instance host)
// ---------------------------------------------------------------------------

class SupabaseBackend implements DocumentBackend {
  readonly kind = 'supabase' as const;

  constructor(
    private readonly baseUrl: string,
    private readonly serviceKey: string
  ) {}

  private headers(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      apikey: this.serviceKey,
      'Content-Type': 'application/json',
      ...extra,
    };
    // Legacy service_role keys are JWTs and go in Authorization as well.
    // New-style secret keys (sb_secret_...) are sent in the apikey header only.
    if (this.serviceKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${this.serviceKey}`;
    }
    return headers;
  }

  private async request(pathAndQuery: string, init: RequestInit): Promise<unknown> {
    const res = await fetch(`${this.baseUrl}${pathAndQuery}`, {
      ...init,
      cache: 'no-store',
      headers: this.headers(init.headers as Record<string, string> | undefined),
    });
    const text = await res.text();
    if (!res.ok) {
      let message = `Supabase HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(text) as { message?: string; hint?: string };
        if (parsed.message) message += `: ${parsed.message}`;
      } catch {
        // keep the status-only message
      }
      throw new Error(message);
    }
    return text ? JSON.parse(text) : null;
  }

  async load<T>(id: string): Promise<StoredDocument<T> | null> {
    const rows = (await this.request(
      `/rest/v1/logos_documents?id=eq.${encodeURIComponent(id)}&select=data,version`,
      { method: 'GET' }
    )) as Array<{ data: T; version: number }>;
    if (!rows || rows.length === 0) return null;
    return { data: rows[0].data, version: Number(rows[0].version) };
  }

  async loadVersion(id: string): Promise<number | null> {
    const rows = (await this.request(
      `/rest/v1/logos_documents?id=eq.${encodeURIComponent(id)}&select=version`,
      { method: 'GET' }
    )) as Array<{ version: number }>;
    if (!rows || rows.length === 0) return 0;
    return Number(rows[0].version);
  }

  async save<T>(
    id: string,
    _fileName: string,
    data: T,
    expectedVersion: number,
    keepHistory: number
  ): Promise<number | null> {
    const result = await this.request('/rest/v1/rpc/logos_save_document', {
      method: 'POST',
      body: JSON.stringify({
        p_id: id,
        p_data: data,
        p_expected_version: expectedVersion,
        p_keep_history: keepHistory,
      }),
    });
    return result === null || result === undefined ? null : Number(result);
  }

  async appendAudit(stream: string, _fileName: string, entry: Record<string, unknown>): Promise<void> {
    await this.request('/rest/v1/logos_audit_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ stream, event: entry }),
    });
  }
}

// ---------------------------------------------------------------------------
// Backend selection
// ---------------------------------------------------------------------------

class RefusingBackend implements DocumentBackend {
  readonly kind = 'file' as const;
  async load(): Promise<never> {
    throw new StorageNotConfiguredError();
  }
  async loadVersion(): Promise<never> {
    throw new StorageNotConfiguredError();
  }
  async save(): Promise<never> {
    throw new StorageNotConfiguredError();
  }
  async appendAudit(): Promise<never> {
    throw new StorageNotConfiguredError();
  }
}

function createBackend(): DocumentBackend {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  const mode = (process.env.LOGOS_STORAGE || '').trim().toLowerCase();

  if (mode === 'file') {
    return process.env.VERCEL ? new RefusingBackend() : new FileBackend();
  }
  if (url && key) return new SupabaseBackend(url, key);
  if (mode === 'supabase' || process.env.VERCEL) return new RefusingBackend();
  return new FileBackend();
}

const globalForBackend = globalThis as unknown as { __logosDocumentBackend?: DocumentBackend };

export function getDocumentBackend(): DocumentBackend {
  if (!globalForBackend.__logosDocumentBackend) {
    globalForBackend.__logosDocumentBackend = createBackend();
  }
  return globalForBackend.__logosDocumentBackend;
}

export function getStorageKind(): 'file' | 'supabase' {
  return getDocumentBackend().kind;
}

/** Append-only audit trail (file: .jsonl, Supabase: logos_audit_events). Never throws. */
export async function appendAuditEvent(
  stream: string,
  fileName: string,
  entry: Record<string, unknown>
): Promise<void> {
  try {
    await getDocumentBackend().appendAudit(stream, fileName, entry);
  } catch {
    // Audit failures must not block the clinical action that triggered them.
  }
}

// ---------------------------------------------------------------------------
// Three-way merge for stores that apply side effects (e.g. WhatsApp sends)
// and therefore cannot simply be re-run after a conflict.
// ---------------------------------------------------------------------------

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isIdArray = (v: unknown): v is Array<{ id: string }> =>
  Array.isArray(v) &&
  v.every((item) => isPlainObject(item) && typeof (item as { id?: unknown }).id === 'string');

function mergeById(
  base: Array<{ id: string }>,
  local: Array<{ id: string }>,
  remote: Array<{ id: string }>
): Array<{ id: string }> {
  const baseMap = new Map(base.map((i) => [i.id, i]));
  const remoteMap = new Map(remote.map((i) => [i.id, i]));
  const localMap = new Map(local.map((i) => [i.id, i]));
  const out: Array<{ id: string }> = [];
  const seen = new Set<string>();

  const decide = (id: string) => {
    const b = baseMap.get(id);
    const l = localMap.get(id);
    const r = remoteMap.get(id);
    if (l && r) return mergeValues(b, l, r) as { id: string };
    if (l && !r) return b && same(l, b) ? undefined : l; // remote deleted it
    if (!l && r) return b && same(r, b) ? undefined : r; // local deleted it
    return undefined;
  };

  for (const item of [...local, ...remote]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const merged = decide(item.id);
    if (merged) out.push(merged);
  }
  return out;
}

export function mergeValues(base: unknown, local: unknown, remote: unknown): unknown {
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;
  if (isIdArray(local) && isIdArray(remote)) {
    return mergeById(isIdArray(base) ? base : [], local, remote);
  }
  if (isPlainObject(local) && isPlainObject(remote)) {
    const b = isPlainObject(base) ? base : {};
    const out: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const inLocal = key in local;
      const inRemote = key in remote;
      if (inLocal && inRemote) {
        out[key] = mergeValues(b[key], local[key], remote[key]);
      } else if (inLocal) {
        if (!(key in b) || !same(local[key], b[key])) out[key] = local[key];
      } else if (inRemote) {
        if (!(key in b) || !same(remote[key], b[key])) out[key] = remote[key];
      }
    }
    return out;
  }
  return local; // both changed the same scalar: this session's change wins
}

// ---------------------------------------------------------------------------
// PersistentDocument: one store's document, cached per server instance
// ---------------------------------------------------------------------------

export interface PersistentDocumentOptions<T> {
  /** Row id in Supabase. */
  id: string;
  /** File name inside .logos-data (or an absolute path) for the file backend. */
  fileName: string;
  /** Value used when nothing has been saved yet. */
  initial: () => T;
  /** Validates/upgrades loaded data; return null if it is not usable. */
  normalize?: (raw: unknown) => T | null;
  /** How many previous versions Supabase keeps in logos_document_history. */
  keepHistory?: number;
}

export class PersistentDocument<T> {
  private data: T | null = null;
  private base: T | null = null;
  private version = 0;
  private dirty = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly opts: PersistentDocumentOptions<T>) {}

  get id() {
    return this.opts.id;
  }

  /** Current in-memory value. Call refresh() first in request handlers. */
  get(): T {
    if (this.data === null) {
      throw new Error(`Store "${this.opts.id}" used before it was loaded.`);
    }
    return this.data;
  }

  getVersion(): number {
    return this.version;
  }

  /** Runs tasks for this document one at a time within this server instance. */
  private exclusive<R>(task: () => Promise<R>): Promise<R> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async loadFromBackend(): Promise<void> {
    const backend = getDocumentBackend();
    const stored = await backend.load<unknown>(this.opts.id, this.opts.fileName);
    let value: T | null = null;
    if (stored) {
      value = this.opts.normalize ? this.opts.normalize(stored.data) : (stored.data as T);
      if (value === null && backend.kind === 'file') {
        // Unusable content in a local file: set it aside before anything is saved.
        const file = path.isAbsolute(this.opts.fileName)
          ? this.opts.fileName
          : path.join(DATA_DIR, this.opts.fileName);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        if (fs.existsSync(file)) fs.renameSync(file, `${file}.unreadable-${stamp}`);
        await backend.load(this.opts.id, this.opts.fileName); // resets the version to 0
        this.version = 0;
      } else {
        this.version = stored.version;
      }
    } else {
      this.version = 0;
    }
    // In Supabase an unusable row is kept in history when it is next overwritten.
    this.data = value ?? this.opts.initial();
    this.base = structuredClone(this.data);
    this.dirty = false;
  }

  /** Loads the document, or reloads it if another instance saved a newer version. */
  refresh(): Promise<T> {
    return this.exclusive(async () => {
      if (this.data === null) {
        await this.loadFromBackend();
      } else if (!this.dirty) {
        const remoteVersion = await getDocumentBackend().loadVersion(this.opts.id, this.opts.fileName);
        if (remoteVersion !== null && remoteVersion !== this.version) {
          await this.loadFromBackend();
        }
      }
      return this.get();
    });
  }

  /** Latest stored version without loading the document (cheap). */
  async remoteVersion(): Promise<number | null> {
    return getDocumentBackend().loadVersion(this.opts.id, this.opts.fileName);
  }

  /**
   * Strict update for records that must never be auto-merged (clinical data):
   * reloads the latest version, applies `fn`, and saves only if nobody saved in
   * between. On a conflict it reloads and re-applies `fn` (which must be free of
   * side effects), up to three times.
   */
  mutate<R>(fn: (current: T) => { next: T; result: R }): Promise<{ next: T; result: R }> {
    return this.exclusive(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (this.data === null || attempt > 0) {
          await this.loadFromBackend();
        } else {
          const remoteVersion = await getDocumentBackend().loadVersion(this.opts.id, this.opts.fileName);
          if (remoteVersion !== null && remoteVersion !== this.version) {
            await this.loadFromBackend();
          }
        }
        const current = this.get();
        const out = fn(current);
        if (out.next === current) return out;
        const saved = await getDocumentBackend().save(
          this.opts.id,
          this.opts.fileName,
          out.next,
          this.version,
          this.opts.keepHistory ?? 50
        );
        if (saved !== null) {
          this.data = out.next;
          this.base = structuredClone(out.next);
          this.version = saved;
          this.dirty = false;
          return out;
        }
      }
      throw new DocumentConflictError(this.opts.id);
    });
  }

  /** Replace the in-memory value; persisted by the next flush(). */
  set(next: T): void {
    this.data = next;
    this.dirty = true;
  }

  /** Mark in-place changes to the current value as needing a save. */
  markDirty(): void {
    this.dirty = true;
  }

  /**
   * Saves pending changes. If another instance saved first, merges this
   * instance's changes into the latest version (by record id) and retries.
   */
  flush(): Promise<void> {
    return this.exclusive(async () => {
      if (!this.dirty || this.data === null) return;
      const backend = getDocumentBackend();
      for (let attempt = 0; attempt < 4; attempt++) {
        const saved = await backend.save(
          this.opts.id,
          this.opts.fileName,
          this.data,
          this.version,
          this.opts.keepHistory ?? 50
        );
        if (saved !== null) {
          this.version = saved;
          this.base = structuredClone(this.data);
          this.dirty = false;
          return;
        }
        const remote = await backend.load<unknown>(this.opts.id, this.opts.fileName);
        const remoteData = remote
          ? (this.opts.normalize ? this.opts.normalize(remote.data) : (remote.data as T)) ??
            this.opts.initial()
          : this.opts.initial();
        this.data = mergeValues(this.base, this.data, remoteData) as T;
        this.base = structuredClone(remoteData);
        this.version = remote?.version ?? 0;
      }
      throw new DocumentConflictError(this.opts.id);
    });
  }
}
