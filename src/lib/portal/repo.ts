// Storage of the patient portal on the owner's hosted server: the Supabase
// tables of migration 20261209000000_logos_patient_portal.sql, or, when this
// server runs on a computer with local storage (development, tests), one file
// in .logos-data. Clinic computers never use this: they publish to the hosted
// server.

import fs from 'node:fs';
import path from 'node:path';
import { getStorageMode, hostedSupabase } from '@/lib/persistence/document-store';
import type { PortalItem } from '@/lib/portal/items';
import { clinicHome } from '@/lib/persistence/home';

export interface StoredItem extends PortalItem {
  clinic: string;
  updatedAt: string;
}
export interface CodeRecord {
  phoneHash: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  windowStart: string;
  sentInWindow: number;
}
export interface SessionRecord {
  tokenHash: string;
  phoneHash: string;
  createdAt: string;
  expiresAt: string;
}
export interface RequestRecord {
  id: string;
  clinic: string;
  phoneHash: string;
  kind: 'book' | 'cancel';
  payload: Record<string, string>;
  status: 'pending' | 'done' | 'rejected';
  reason?: string;
  createdAt: string;
  decidedAt?: string;
}

export interface PortalRepo {
  upsertItems(clinic: string, items: PortalItem[], at: string): Promise<void>;
  deleteItems(clinic: string, keys: string[]): Promise<void>;
  deleteClinic(clinic: string): Promise<void>;
  itemsForPhone(phoneHash: string): Promise<StoredItem[]>;
  clinicItems(clinics: string[]): Promise<StoredItem[]>;
  getCode(phoneHash: string): Promise<CodeRecord | null>;
  putCode(rec: CodeRecord): Promise<void>;
  deleteCode(phoneHash: string): Promise<void>;
  putSession(rec: SessionRecord): Promise<void>;
  getSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  getConsent(phoneHash: string): Promise<string | null>;
  putConsent(phoneHash: string, version: string, at: string): Promise<void>;
  addRequest(r: RequestRecord): Promise<void>;
  pendingRequests(clinic: string): Promise<RequestRecord[]>;
  decideRequest(clinic: string, id: string, status: 'done' | 'rejected', reason: string | undefined, at: string): Promise<void>;
  requestsForPhone(phoneHash: string, limit: number): Promise<RequestRecord[]>;
}

/* ------------------------------ local file ------------------------------ */

interface FileData {
  items: StoredItem[];
  codes: Record<string, CodeRecord>;
  sessions: Record<string, SessionRecord>;
  consents: Record<string, { version: string; at: string }>;
  requests: RequestRecord[];
}

export class FilePortalRepo implements PortalRepo {
  constructor(private readonly file: string) {}

  private read(): FileData {
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Partial<FileData>;
      return { items: d.items ?? [], codes: d.codes ?? {}, sessions: d.sessions ?? {}, consents: d.consents ?? {}, requests: d.requests ?? [] };
    } catch {
      return { items: [], codes: {}, sessions: {}, consents: {}, requests: [] };
    }
  }
  private write(d: FileData) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(d));
    fs.renameSync(tmp, this.file);
  }
  private change(fn: (d: FileData) => void) {
    const d = this.read();
    fn(d);
    this.write(d);
  }

  async upsertItems(clinic: string, items: PortalItem[], at: string) {
    this.change((d) => {
      const keys = new Set(items.map((i) => i.key));
      d.items = d.items.filter((x) => !(x.clinic === clinic && keys.has(x.key))).concat(items.map((i) => ({ ...i, clinic, updatedAt: at })));
    });
  }
  async deleteItems(clinic: string, keys: string[]) {
    const set = new Set(keys);
    this.change((d) => {
      d.items = d.items.filter((x) => !(x.clinic === clinic && set.has(x.key)));
    });
  }
  async deleteClinic(clinic: string) {
    this.change((d) => {
      d.items = d.items.filter((x) => x.clinic !== clinic);
    });
  }
  async itemsForPhone(phoneHash: string) {
    return this.read().items.filter((x) => x.phoneHash === phoneHash);
  }
  async clinicItems(clinics: string[]) {
    return this.read().items.filter((x) => x.key === 'clinic' && clinics.includes(x.clinic));
  }
  async getCode(phoneHash: string) {
    return this.read().codes[phoneHash] ?? null;
  }
  async putCode(rec: CodeRecord) {
    this.change((d) => {
      d.codes[rec.phoneHash] = rec;
    });
  }
  async deleteCode(phoneHash: string) {
    this.change((d) => {
      delete d.codes[phoneHash];
    });
  }
  async putSession(rec: SessionRecord) {
    this.change((d) => {
      const now = Date.now();
      for (const [k, s] of Object.entries(d.sessions)) if (Date.parse(s.expiresAt) < now) delete d.sessions[k];
      d.sessions[rec.tokenHash] = rec;
    });
  }
  async getSession(tokenHash: string) {
    return this.read().sessions[tokenHash] ?? null;
  }
  async deleteSession(tokenHash: string) {
    this.change((d) => {
      delete d.sessions[tokenHash];
    });
  }
  async getConsent(phoneHash: string) {
    return this.read().consents[phoneHash]?.version ?? null;
  }
  async putConsent(phoneHash: string, version: string, at: string) {
    this.change((d) => {
      d.consents[phoneHash] = { version, at };
    });
  }
  async addRequest(r: RequestRecord) {
    this.change((d) => {
      d.requests.push(r);
      if (d.requests.length > 5000) d.requests = d.requests.slice(-5000);
    });
  }
  async pendingRequests(clinic: string) {
    return this.read().requests.filter((r) => r.clinic === clinic && r.status === 'pending');
  }
  async decideRequest(clinic: string, id: string, status: 'done' | 'rejected', reason: string | undefined, at: string) {
    this.change((d) => {
      const r = d.requests.find((x) => x.id === id && x.clinic === clinic && x.status === 'pending');
      if (r) Object.assign(r, { status, reason, decidedAt: at });
    });
  }
  async requestsForPhone(phoneHash: string, limit: number) {
    return this.read()
      .requests.filter((r) => r.phoneHash === phoneHash)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
}

/* ------------------------------ Supabase ------------------------------ */

type Rest = NonNullable<ReturnType<typeof hostedSupabase>>;
const q = (v: string) => encodeURIComponent(v);
const inList = (values: string[]) => `in.(${values.map((v) => `"${v.replace(/"/g, '')}"`).join(',')})`;

interface ItemRow {
  clinic: string;
  item_key: string;
  kind: PortalItem['kind'];
  phone_hash: string;
  patient_name: string;
  patient_ref: string;
  item_date: string;
  data: Record<string, unknown>;
  updated_at: string;
}
const toItem = (r: ItemRow): StoredItem => ({
  clinic: r.clinic,
  key: r.item_key,
  kind: r.kind,
  phoneHash: r.phone_hash,
  patientName: r.patient_name,
  patientRef: r.patient_ref,
  date: r.item_date,
  data: r.data,
  updatedAt: r.updated_at,
});
interface RequestRow {
  id: string;
  clinic: string;
  phone_hash: string;
  kind: 'book' | 'cancel';
  payload: Record<string, string>;
  status: RequestRecord['status'];
  reason: string | null;
  created_at: string;
  decided_at: string | null;
}
const toRequest = (r: RequestRow): RequestRecord => ({
  id: r.id,
  clinic: r.clinic,
  phoneHash: r.phone_hash,
  kind: r.kind,
  payload: r.payload,
  status: r.status,
  reason: r.reason ?? undefined,
  createdAt: r.created_at,
  decidedAt: r.decided_at ?? undefined,
});

export class SupabasePortalRepo implements PortalRepo {
  constructor(private readonly rest: Rest) {}
  private get<T>(p: string) {
    return this.rest.request(p, { method: 'GET' }) as Promise<T>;
  }
  private upsert(table: string, conflict: string, rows: unknown[]) {
    return this.rest.request(`/rest/v1/${table}?on_conflict=${conflict}`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
  }
  private del(p: string) {
    return this.rest.request(p, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  }

  async upsertItems(clinic: string, items: PortalItem[], at: string) {
    if (!items.length) return;
    await this.upsert(
      'logos_portal_items',
      'clinic,item_key',
      items.map((i) => ({ clinic, item_key: i.key, kind: i.kind, phone_hash: i.phoneHash, patient_name: i.patientName, patient_ref: i.patientRef, item_date: i.date, data: i.data, updated_at: at }))
    );
  }
  async deleteItems(clinic: string, keys: string[]) {
    for (let i = 0; i < keys.length; i += 100) {
      await this.del(`/rest/v1/logos_portal_items?clinic=eq.${q(clinic)}&item_key=${q(inList(keys.slice(i, i + 100)))}`);
    }
  }
  async deleteClinic(clinic: string) {
    await this.del(`/rest/v1/logos_portal_items?clinic=eq.${q(clinic)}`);
  }
  async itemsForPhone(phoneHash: string) {
    return (await this.get<ItemRow[]>(`/rest/v1/logos_portal_items?phone_hash=eq.${q(phoneHash)}&select=*`)).map(toItem);
  }
  async clinicItems(clinics: string[]) {
    if (!clinics.length) return [];
    return (await this.get<ItemRow[]>(`/rest/v1/logos_portal_items?item_key=eq.clinic&clinic=${q(inList(clinics))}&select=*`)).map(toItem);
  }
  async getCode(phoneHash: string) {
    const rows = await this.get<Array<{ phone_hash: string; code_hash: string; expires_at: string; attempts: number; window_start: string; sent_in_window: number }>>(
      `/rest/v1/logos_portal_codes?phone_hash=eq.${q(phoneHash)}&select=*`
    );
    const r = rows[0];
    return r ? { phoneHash: r.phone_hash, codeHash: r.code_hash, expiresAt: r.expires_at, attempts: r.attempts, windowStart: r.window_start, sentInWindow: r.sent_in_window } : null;
  }
  async putCode(c: CodeRecord) {
    await this.upsert('logos_portal_codes', 'phone_hash', [
      { phone_hash: c.phoneHash, code_hash: c.codeHash, expires_at: c.expiresAt, attempts: c.attempts, window_start: c.windowStart, sent_in_window: c.sentInWindow },
    ]);
  }
  async deleteCode(phoneHash: string) {
    await this.del(`/rest/v1/logos_portal_codes?phone_hash=eq.${q(phoneHash)}`);
  }
  async putSession(s: SessionRecord) {
    await this.upsert('logos_portal_sessions', 'token_hash', [{ token_hash: s.tokenHash, phone_hash: s.phoneHash, created_at: s.createdAt, expires_at: s.expiresAt }]);
  }
  async getSession(tokenHash: string) {
    const rows = await this.get<Array<{ token_hash: string; phone_hash: string; created_at: string; expires_at: string }>>(`/rest/v1/logos_portal_sessions?token_hash=eq.${q(tokenHash)}&select=*`);
    const r = rows[0];
    return r ? { tokenHash: r.token_hash, phoneHash: r.phone_hash, createdAt: r.created_at, expiresAt: r.expires_at } : null;
  }
  async deleteSession(tokenHash: string) {
    await this.del(`/rest/v1/logos_portal_sessions?token_hash=eq.${q(tokenHash)}`);
  }
  async getConsent(phoneHash: string) {
    const rows = await this.get<Array<{ notice_version: string }>>(`/rest/v1/logos_portal_consents?phone_hash=eq.${q(phoneHash)}&select=notice_version`);
    return rows[0]?.notice_version ?? null;
  }
  async putConsent(phoneHash: string, version: string, at: string) {
    await this.upsert('logos_portal_consents', 'phone_hash', [{ phone_hash: phoneHash, notice_version: version, accepted_at: at }]);
  }
  async addRequest(r: RequestRecord) {
    await this.rest.request('/rest/v1/logos_portal_requests', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify([{ id: r.id, clinic: r.clinic, phone_hash: r.phoneHash, kind: r.kind, payload: r.payload, status: r.status, created_at: r.createdAt }]),
    });
  }
  async pendingRequests(clinic: string) {
    return (await this.get<RequestRow[]>(`/rest/v1/logos_portal_requests?clinic=eq.${q(clinic)}&status=eq.pending&order=created_at.asc&limit=50&select=*`)).map(toRequest);
  }
  async decideRequest(clinic: string, id: string, status: 'done' | 'rejected', reason: string | undefined, at: string) {
    await this.rest.request(`/rest/v1/logos_portal_requests?id=eq.${q(id)}&clinic=eq.${q(clinic)}&status=eq.pending`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status, reason: reason ?? null, decided_at: at }),
    });
  }
  async requestsForPhone(phoneHash: string, limit: number) {
    return (await this.get<RequestRow[]>(`/rest/v1/logos_portal_requests?phone_hash=eq.${q(phoneHash)}&order=created_at.desc&limit=${limit}&select=*`)).map(toRequest);
  }
}

/** The portal storage of this server, or null when it has none (e.g. a hosted server without Supabase). */
export function portalRepo(): PortalRepo | null {
  // A clinic computer in production never acts as the portal; the file is for development and tests.
  if (getStorageMode() === 'local') {
    return process.env.NODE_ENV === 'production' ? null : new FilePortalRepo(path.join(clinicHome(), '.logos-data', 'portal-hosted.json'));
  }
  const rest = hostedSupabase();
  return rest ? new SupabasePortalRepo(rest) : null;
}
