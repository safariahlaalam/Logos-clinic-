// src/lib/persistence/document-store.ts
//
// Server-side persistence for LOGOS stores ("local first, cloud backup").
//
// Each store (clinic records, WhatsApp reminders, AI settings, ...) is one JSON
// document with a version number. Storage modes (LOGOS_STORAGE):
//
//  local          Clinic PC. Documents live in .logos-data/ on this machine, so
//                 the clinic keeps working on its LAN without internet.
//                 When SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set, every
//                 save is also copied to Supabase in the background ("backup");
//                 copies that fail (no internet) are retried until they succeed,
//                 and all local documents are re-sent after a restart.
//  cloud-readonly Vercel / remote view. Reads the backup from Supabase and
//                 refuses every change: the clinic PC is the only writer, so the
//                 two copies can never conflict. (Default on Vercel.)
//  cloud          Supabase is the primary store (no local copy). Only for
//                 deployments without a clinic PC.
//
// Supabase rows are named "<LOGOS_CLINIC_ID>:<document>" so several clinics can
// share one project. Previous versions go to logos_document_history (backups).

import fs from 'node:fs';
import path from 'node:path';
import { lastLocalBackup } from '@/lib/persistence/local-backup';
import { clinicHome } from '@/lib/persistence/home';

export interface StoredDocument<T> {
  data: T;
  version: number;
}

/** Static description of one stored document. */
export interface DocumentRef {
  /** Document name, e.g. "clinic-sync". */
  id: string;
  /** File inside .logos-data (or an absolute path) on the clinic PC. */
  fileName: string;
  /** How many previous versions Supabase keeps in logos_document_history. */
  keepHistory: number;
  /** "global" documents are not per clinic (e.g. the owner's licence list). */
  scope?: 'clinic' | 'global';
  /** Copy this document to the cloud backup (default true). */
  backup?: boolean;
  /** May be changed in cloud-readonly mode (vendor data, not clinic data). */
  cloudWritable?: boolean;
}

/** Every document LOGOS stores. Stores and the backup sweep both use this list. */
export const DOCUMENTS = {
  clinicSync: { id: 'clinic-sync', fileName: 'clinic-sync-store.json', keepHistory: 200 },
  whatsappReminders: { id: 'whatsapp-reminders', fileName: 'whatsapp-reminders.json', keepHistory: 20 },
  whatsappRecovery: { id: 'whatsapp-recovery', fileName: 'whatsapp-recovery.json', keepHistory: 20 },
  anatomyScenes: { id: 'anatomy-scenes', fileName: 'anatomy-scenes.json', keepHistory: 5 },
  anatomyAnnotations: { id: 'anatomy-annotations', fileName: 'anatomy-annotations.json', keepHistory: 50 },
  // Each doctor's own calendar and Google Calendar link (tokens encrypted).
  personalCalendars: { id: 'personal-calendars', fileName: 'personal-calendars.json', keepHistory: 30 },
  aiProviderSettings: {
    id: 'ai-provider-settings',
    fileName: path.join(clinicHome(), 'data', 'ai-providers.json'),
    keepHistory: 20,
  },
  // Trial start and monthly AI/WhatsApp consumption of this clinic.
  subscriptionState: { id: 'subscription-state', fileName: 'subscription-state.json', keepHistory: 10 },
  // The owner's licence list belongs to the vendor, not to a clinic: it is
  // edited in the cloud panel and never pushed from (or overwritten by) a PC.
  superAdminLicenses: {
    id: 'super-admin-licenses',
    fileName: 'super-admin-licenses.json',
    keepHistory: 50,
    scope: 'global',
    backup: false,
    cloudWritable: true,
  },
  // Health reports from installations (T1), received by the owner's hosted
  // server. Vendor data like the licence list: never pushed from a clinic PC.
  ownerTelemetry: {
    id: 'owner-telemetry',
    fileName: 'owner-telemetry.json',
    keepHistory: 5,
    scope: 'global',
    backup: false,
    cloudWritable: true,
  },
  // Monthly totals shared by opted-in clinics for benchmarks (M1), on the
  // owner's hosted server. A clinic that stops sharing is removed entirely.
  ownerBenchmarks: {
    id: 'owner-benchmarks',
    fileName: 'owner-benchmarks.json',
    keepHistory: 1, // the minimum the cloud keeps; withdrawn totals leave it at the next save
    scope: 'global',
    backup: false,
    cloudWritable: true,
  },
} satisfies Record<string, DocumentRef>;

export type StorageMode = 'local' | 'cloud' | 'cloud-readonly' | 'unconfigured';

export class DocumentConflictError extends Error {
  constructor(id: string) {
    super(`The record "${id}" was changed by another session. Please retry.`);
    this.name = 'DocumentConflictError';
  }
}

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      'Storage is not configured. On Vercel set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY ' +
        '(local files there are not persistent).'
    );
    this.name = 'StorageNotConfiguredError';
  }
}

export class ReadOnlyStorageError extends Error {
  constructor() {
    super(
      'This is the read-only cloud copy of the clinic. Changes can only be made at the clinic, ' +
        'where the main copy is kept.'
    );
    this.name = 'ReadOnlyStorageError';
  }
}

interface DocumentBackend {
  load<T>(ref: DocumentRef): Promise<StoredDocument<T> | null>;
  loadVersion(ref: DocumentRef): Promise<number | null>;
  /** Returns the new version, or null if the stored version did not match. */
  save<T>(ref: DocumentRef, data: T, expectedVersion: number): Promise<number | null>;
  appendAudit(stream: string, fileName: string, entry: Record<string, unknown>): Promise<void>;
}

const DATA_DIR = path.join(clinicHome(), '.logos-data');

function filePathFor(fileName: string) {
  return path.isAbsolute(fileName) ? fileName : path.join(DATA_DIR, fileName);
}

export function clinicNamespace(): string {
  const raw = (process.env.LOGOS_CLINIC_ID || 'default').trim();
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default';
}

// ---------------------------------------------------------------------------
// Supabase access
// ---------------------------------------------------------------------------

class SupabaseClient {
  constructor(
    private readonly baseUrl: string,
    private readonly serviceKey: string
  ) {}

  rowId(ref: DocumentRef): string {
    return ref.scope === 'global' ? ref.id : `${clinicNamespace()}:${ref.id}`;
  }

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

  async request(pathAndQuery: string, init: RequestInit, timeoutMs = 15000): Promise<unknown> {
    const res = await fetch(`${this.baseUrl}${pathAndQuery}`, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
      headers: this.headers(init.headers as Record<string, string> | undefined),
    });
    const text = await res.text();
    if (!res.ok) {
      let message = `Supabase HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(text) as { message?: string };
        if (parsed.message) message += `: ${parsed.message}`;
      } catch {
        // keep the status-only message
      }
      throw new Error(message);
    }
    return text ? JSON.parse(text) : null;
  }

  async load<T>(ref: DocumentRef): Promise<StoredDocument<T> | null> {
    const rows = (await this.request(
      `/rest/v1/logos_documents?id=eq.${encodeURIComponent(this.rowId(ref))}&select=data,version`,
      { method: 'GET' }
    )) as Array<{ data: T; version: number }>;
    if (!rows || rows.length === 0) return null;
    return { data: rows[0].data, version: Number(rows[0].version) };
  }

  async loadVersion(ref: DocumentRef): Promise<number> {
    const rows = (await this.request(
      `/rest/v1/logos_documents?id=eq.${encodeURIComponent(this.rowId(ref))}&select=version`,
      { method: 'GET' }
    )) as Array<{ version: number }>;
    return rows && rows.length ? Number(rows[0].version) : 0;
  }

  async save<T>(ref: DocumentRef, data: T, expectedVersion: number): Promise<number | null> {
    const result = await this.request('/rest/v1/rpc/logos_save_document', {
      method: 'POST',
      body: JSON.stringify({
        p_id: this.rowId(ref),
        p_data: data,
        p_expected_version: expectedVersion,
        p_keep_history: ref.keepHistory,
      }),
    });
    return result === null || result === undefined ? null : Number(result);
  }

  /** Backup copy from the clinic PC: always stores the PC's latest content. */
  async mirror<T>(ref: DocumentRef, data: T): Promise<void> {
    await this.request(
      '/rest/v1/rpc/logos_mirror_document',
      {
        method: 'POST',
        body: JSON.stringify({
          p_id: this.rowId(ref),
          p_data: data,
          p_keep_history: ref.keepHistory,
        }),
      },
      60000
    );
  }

  async appendAudit(stream: string, entry: Record<string, unknown>): Promise<void> {
    await this.request('/rest/v1/logos_audit_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ stream: `${clinicNamespace()}:${stream}`, event: entry }),
    });
  }
}

// ---------------------------------------------------------------------------
// Cloud backup queue (clinic PC)
// ---------------------------------------------------------------------------

export interface BackupStatus {
  /** Documents (and audit entries) waiting to be copied to the cloud. */
  pending: number;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  /** True while copies are failing (usually: no internet). */
  failing: boolean;
}

class CloudBackup {
  private pendingDocs = new Map<string, { ref: DocumentRef; json: string }>();
  private pendingAudit: Array<{ stream: string; entry: Record<string, unknown> }> = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private failures = 0;
  private lastSuccessAt: string | null = null;
  private lastAttemptAt: string | null = null;
  private lastError: string | null = null;

  constructor(private readonly cloud: SupabaseClient) {
    // After a restart (or a crash while offline) make sure the cloud has the
    // latest copy of every local document. Unchanged documents are not
    // re-archived by the database, so this is cheap.
    this.queueAllLocalDocuments();
  }

  private queueAllLocalDocuments() {
    for (const ref of Object.values(DOCUMENTS) as DocumentRef[]) {
      if (ref.backup === false) continue;
      const file = filePathFor(ref.fileName);
      try {
        if (!fs.existsSync(file)) continue;
        const json = fs.readFileSync(file, 'utf8');
        JSON.parse(json); // skip unreadable files
        if (!this.pendingDocs.has(ref.id)) this.pendingDocs.set(ref.id, { ref, json });
      } catch {
        // unreadable file: it is set aside when its store loads
      }
    }
    this.schedule(2000);
  }

  enqueue(ref: DocumentRef, data: unknown) {
    if (ref.backup === false) return;
    this.pendingDocs.set(ref.id, { ref, json: JSON.stringify(data) });
    this.schedule(300);
  }

  enqueueAudit(stream: string, entry: Record<string, unknown>) {
    this.pendingAudit.push({ stream, entry });
    if (this.pendingAudit.length > 5000) this.pendingAudit.splice(0, this.pendingAudit.length - 5000);
    this.schedule(300);
  }

  private schedule(delayMs: number) {
    if (this.timer || this.running) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, delayMs);
    // Never keep the process alive just for the backup timer.
    (this.timer as { unref?: () => void }).unref?.();
  }

  private async run() {
    this.running = true;
    try {
      for (const [id, item] of Array.from(this.pendingDocs.entries())) {
        this.lastAttemptAt = new Date().toISOString();
        await this.cloud.mirror(item.ref, JSON.parse(item.json));
        // A newer save may have been queued meanwhile; keep that one.
        if (this.pendingDocs.get(id) === item) this.pendingDocs.delete(id);
        this.markSuccess();
      }
      while (this.pendingAudit.length > 0) {
        const next = this.pendingAudit[0];
        this.lastAttemptAt = new Date().toISOString();
        await this.cloud.appendAudit(next.stream, next.entry);
        this.pendingAudit.shift();
        this.markSuccess();
      }
    } catch (err) {
      this.failures += 1;
      this.lastError = err instanceof Error ? err.message : 'Backup failed';
    } finally {
      this.running = false;
    }
    if (this.pendingDocs.size > 0 || this.pendingAudit.length > 0) {
      // 2s, 4s, 8s ... up to one minute between attempts while offline.
      this.schedule(Math.min(60000, 2000 * 2 ** Math.min(this.failures, 5)));
    }
  }

  private markSuccess() {
    this.failures = 0;
    this.lastError = null;
    this.lastSuccessAt = new Date().toISOString();
  }

  getStatus(): BackupStatus {
    return {
      pending: this.pendingDocs.size + this.pendingAudit.length,
      lastSuccessAt: this.lastSuccessAt,
      lastAttemptAt: this.lastAttemptAt,
      lastError: this.lastError,
      failing: this.failures > 0,
    };
  }
}

// ---------------------------------------------------------------------------
// Backends
// ---------------------------------------------------------------------------

class FileBackend implements DocumentBackend {
  // A file is owned by this single server process, so versions are tracked in
  // memory; the counter only has to be consistent within the process.
  private versions = new Map<string, number>();

  constructor(private readonly backup: CloudBackup | null) {}

  async load<T>(ref: DocumentRef): Promise<StoredDocument<T> | null> {
    const file = filePathFor(ref.fileName);
    if (!fs.existsSync(file)) {
      this.versions.set(ref.id, 0);
      return null;
    }
    const raw = fs.readFileSync(file, 'utf8');
    try {
      const data = JSON.parse(raw) as T;
      const version = this.versions.get(ref.id) || 1;
      this.versions.set(ref.id, version);
      return { data, version };
    } catch {
      setAsideUnreadable(file);
      this.versions.set(ref.id, 0);
      return null;
    }
  }

  async loadVersion(ref: DocumentRef): Promise<number | null> {
    return this.versions.get(ref.id) ?? null;
  }

  async save<T>(ref: DocumentRef, data: T, expectedVersion: number): Promise<number | null> {
    const current = this.versions.get(ref.id) ?? 0;
    if (current !== expectedVersion) return null;
    const file = filePathFor(ref.fileName);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tempFile = `${file}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempFile, file);
    const next = current + 1;
    this.versions.set(ref.id, next);
    // The local save is complete; the cloud copy follows in the background.
    this.backup?.enqueue(ref, data);
    return next;
  }

  async appendAudit(stream: string, fileName: string, entry: Record<string, unknown>): Promise<void> {
    const file = filePathFor(fileName);
    const stamped = { ...entry, timestamp: new Date().toISOString() };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify(stamped)}\n`, 'utf8');
    this.backup?.enqueueAudit(stream, stamped);
  }
}

class CloudBackend implements DocumentBackend {
  constructor(
    private readonly cloud: SupabaseClient,
    private readonly readOnly: boolean
  ) {}

  load<T>(ref: DocumentRef) {
    return this.cloud.load<T>(ref);
  }

  loadVersion(ref: DocumentRef) {
    return this.cloud.loadVersion(ref);
  }

  async save<T>(ref: DocumentRef, data: T, expectedVersion: number) {
    if (this.readOnly && !ref.cloudWritable) throw new ReadOnlyStorageError();
    return this.cloud.save(ref, data, expectedVersion);
  }

  async appendAudit(stream: string, _fileName: string, entry: Record<string, unknown>) {
    if (this.readOnly) throw new ReadOnlyStorageError();
    await this.cloud.appendAudit(stream, { ...entry, timestamp: new Date().toISOString() });
  }
}

class RefusingBackend implements DocumentBackend {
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

function setAsideUnreadable(file: string) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  try {
    if (fs.existsSync(file)) fs.renameSync(file, `${file}.unreadable-${stamp}`);
  } catch {
    // If it cannot be moved, refuse to continue rather than overwrite it.
    throw new Error(`Data file ${path.basename(file)} is unreadable and could not be set aside.`);
  }
}

// ---------------------------------------------------------------------------
// Mode selection
// ---------------------------------------------------------------------------

interface StorageRuntime {
  mode: StorageMode;
  backend: DocumentBackend;
  backup: CloudBackup | null;
}

function createRuntime(): StorageRuntime {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  const cloud = url && key ? new SupabaseClient(url, key) : null;
  const onVercel = Boolean(process.env.VERCEL);
  const setting = (process.env.LOGOS_STORAGE || '').trim().toLowerCase();

  const local = (): StorageRuntime => {
    if (onVercel) return { mode: 'unconfigured', backend: new RefusingBackend(), backup: null };
    const backup = cloud ? new CloudBackup(cloud) : null;
    return { mode: 'local', backend: new FileBackend(backup), backup };
  };
  const remote = (readOnly: boolean): StorageRuntime =>
    cloud
      ? { mode: readOnly ? 'cloud-readonly' : 'cloud', backend: new CloudBackend(cloud, readOnly), backup: null }
      : { mode: 'unconfigured', backend: new RefusingBackend(), backup: null };

  if (setting === 'local' || setting === 'file') return local();
  if (setting === 'cloud' || setting === 'supabase') return remote(false);
  if (setting === 'cloud-readonly' || setting === 'readonly') return remote(true);
  // Defaults: the clinic PC is the main copy; Vercel shows the read-only backup.
  return onVercel ? remote(true) : local();
}

const globalForStorage = globalThis as unknown as { __logosStorageRuntime?: StorageRuntime };

function runtime(): StorageRuntime {
  if (!globalForStorage.__logosStorageRuntime) {
    globalForStorage.__logosStorageRuntime = createRuntime();
  }
  return globalForStorage.__logosStorageRuntime;
}

function getDocumentBackend(): DocumentBackend {
  return runtime().backend;
}

/**
 * The Supabase REST client of the hosted server, for tables other than the
 * document store (e.g. the patient portal). Null on a clinic computer
 * (local storage) or when Supabase is not configured.
 */
export function hostedSupabase(): { request(pathAndQuery: string, init: RequestInit): Promise<unknown> } | null {
  const rt = runtime();
  if (rt.mode !== 'cloud' && rt.mode !== 'cloud-readonly') return null;
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  return url && key ? new SupabaseClient(url, key) : null;
}

export function getStorageMode(): StorageMode {
  return runtime().mode;
}

/** True when this server keeps its data in local files (the clinic PC). */
export function isLocalStorage(): boolean {
  return runtime().mode === 'local';
}

/** True when this server reads shared cloud storage another instance may change. */
export function isCloudStorage(): boolean {
  const mode = runtime().mode;
  return mode === 'cloud' || mode === 'cloud-readonly';
}

export interface StorageStatus {
  mode: StorageMode;
  readOnly: boolean;
  /** Present on a clinic PC with Supabase configured. */
  backup: BackupStatus | null;
  /** The daily copy on the clinic PC (local mode), once one has run. */
  localBackup?: { date: string; ok: boolean; files: number; error?: string } | null;
}

export function getStorageStatus(): StorageStatus {
  const rt = runtime();
  return {
    mode: rt.mode,
    readOnly: rt.mode === 'cloud-readonly',
    backup: rt.backup ? rt.backup.getStatus() : null,
    localBackup: rt.mode === 'local' ? lastLocalBackup() : null,
  };
}

/** Append-only audit trail (file: .jsonl + cloud backup, cloud: logos_audit_events). Never throws. */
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
  /** Which stored document this is (see DOCUMENTS). */
  ref: DocumentRef;
  /** Value used when nothing has been saved yet. */
  initial: () => T;
  /** Validates/upgrades loaded data; return null if it is not usable. */
  normalize?: (raw: unknown) => T | null;
}

export class PersistentDocument<T> {
  private data: T | null = null;
  private base: T | null = null;
  private version = 0;
  private dirty = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly opts: PersistentDocumentOptions<T>) {}

  get id() {
    return this.opts.ref.id;
  }

  /** Current in-memory value. Call refresh() first in request handlers. */
  get(): T {
    if (this.data === null) {
      throw new Error(`Store "${this.opts.ref.id}" used before it was loaded.`);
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
    const stored = await backend.load<unknown>(this.opts.ref);
    let value: T | null = null;
    if (stored) {
      value = this.opts.normalize ? this.opts.normalize(stored.data) : (stored.data as T);
      if (value === null && isLocalStorage()) {
        // Unusable content in a local file: set it aside before anything is saved.
        setAsideUnreadable(filePathFor(this.opts.ref.fileName));
        await backend.load(this.opts.ref); // resets the version to 0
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
        const remoteVersion = await getDocumentBackend().loadVersion(this.opts.ref);
        if (remoteVersion !== null && remoteVersion !== this.version) {
          await this.loadFromBackend();
        }
      }
      return this.get();
    });
  }

  /** Latest stored version without loading the document (cheap). */
  async remoteVersion(): Promise<number | null> {
    return getDocumentBackend().loadVersion(this.opts.ref);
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
          const remoteVersion = await getDocumentBackend().loadVersion(this.opts.ref);
          if (remoteVersion !== null && remoteVersion !== this.version) {
            await this.loadFromBackend();
          }
        }
        const current = this.get();
        const out = fn(current);
        if (out.next === current) return out;
        const saved = await getDocumentBackend().save(this.opts.ref, out.next, this.version);
        if (saved !== null) {
          this.data = out.next;
          this.base = structuredClone(out.next);
          this.version = saved;
          this.dirty = false;
          return out;
        }
      }
      throw new DocumentConflictError(this.opts.ref.id);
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
      try {
        for (let attempt = 0; attempt < 4; attempt++) {
          const saved = await backend.save(this.opts.ref, this.data, this.version);
          if (saved !== null) {
            this.version = saved;
            this.base = structuredClone(this.data);
            this.dirty = false;
            return;
          }
          const remote = await backend.load<unknown>(this.opts.ref);
          const remoteData = remote
            ? (this.opts.normalize ? this.opts.normalize(remote.data) : (remote.data as T)) ??
              this.opts.initial()
            : this.opts.initial();
          this.data = mergeValues(this.base, this.data, remoteData) as T;
          this.base = structuredClone(remoteData);
          this.version = remote?.version ?? 0;
        }
        throw new DocumentConflictError(this.opts.ref.id);
      } catch (err) {
        if (err instanceof ReadOnlyStorageError) {
          // Drop the unsaved in-memory change so the next request sees the stored copy.
          this.data = this.base === null ? null : structuredClone(this.base);
          this.dirty = false;
        }
        throw err;
      }
    });
  }
}
