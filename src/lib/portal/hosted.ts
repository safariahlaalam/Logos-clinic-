// Patient portal on the owner's hosted server: receives what clinics publish
// (signed with their licence), signs patients in with a WhatsApp code, shows a
// patient only the items published for their phone, and queues their booking
// and cancellation requests for the clinic computer to apply.

import crypto from 'node:crypto';
import { spendNonce, verifySigned, type SignedHeaders } from '@/lib/telemetry/owner-store';
import { PORTAL_NOTICE_VERSION, itemProblem, phoneHashOf, portalPhone, type PortalItem, type RequestOutcome } from '@/lib/portal/items';
import type { PortalRepo, RequestRecord, StoredItem } from '@/lib/portal/repo';

export const CODE_TTL_MS = 10 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;
export const CODE_WINDOW_MS = 15 * 60_000;
export const CODES_PER_WINDOW = 3;
export const SESSION_TTL_MS = 7 * 86_400_000;
export const MAX_PENDING_PER_PHONE = 3;
const MAX_UPSERTS = 300;
const MAX_DELETES = 1000;

export interface Reply {
  status: number;
  body: Record<string, unknown>;
}
const ok = (body: Record<string, unknown> = {}): Reply => ({ status: 200, body: { ok: true, ...body } });
const no = (status: number, code: string, extra: Record<string, unknown> = {}): Reply => ({ status, body: { ok: false, code, ...extra } });
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/* --------------------------- from the clinic --------------------------- */

/** A clinic publishes changed items, deletes withdrawn ones, or resets all of its items. */
export async function receivePublish(repo: PortalRepo, headers: SignedHeaders, body: string, now = Date.now()): Promise<Reply> {
  const v = verifySigned(headers, body, now, 4_000_000);
  if (!('licence' in v)) return no(v.status, v.code);
  let req: { reset?: unknown; upserts?: unknown; deletes?: unknown };
  try {
    req = JSON.parse(body);
  } catch {
    return no(400, 'BAD_REQUEST');
  }
  const upserts = Array.isArray(req.upserts) ? req.upserts : [];
  const deletes = Array.isArray(req.deletes) ? req.deletes : [];
  if (upserts.length > MAX_UPSERTS || deletes.length > MAX_DELETES || !deletes.every((k) => typeof k === 'string' && k.length <= 120)) return no(422, 'BAD_ITEMS');
  // A clinic whose licence is not active may only remove what it published.
  if (upserts.length && v.licence.status !== 'active') return no(403, 'LICENCE_INACTIVE');
  for (const i of upserts) {
    const p = itemProblem(i);
    if (p) return no(422, 'BAD_ITEMS', { problem: p });
  }
  spendNonce(v.nonceKey, now);
  const clinic = headers.install as string;
  const at = new Date(now).toISOString();
  if (req.reset === true) await repo.deleteClinic(clinic);
  if (deletes.length) await repo.deleteItems(clinic, deletes as string[]);
  if (upserts.length) await repo.upsertItems(clinic, upserts as PortalItem[], at);
  return ok({ upserted: upserts.length, deleted: deletes.length, reset: req.reset === true });
}

/** A clinic collects pending patient requests, or reports what it did with them. */
export async function clinicRequests(repo: PortalRepo, headers: SignedHeaders, body: string, now = Date.now()): Promise<Reply> {
  const v = verifySigned(headers, body, now, 64_000);
  if (!('licence' in v)) return no(v.status, v.code);
  let req: { action?: unknown; outcomes?: unknown };
  try {
    req = JSON.parse(body);
  } catch {
    return no(400, 'BAD_REQUEST');
  }
  const clinic = headers.install as string;
  if (req.action === 'pull') {
    spendNonce(v.nonceKey, now);
    const pending = await repo.pendingRequests(clinic);
    return ok({ requests: pending.map((r) => ({ id: r.id, kind: r.kind, phoneHash: r.phoneHash, ...r.payload })) });
  }
  if (req.action === 'decide' && Array.isArray(req.outcomes) && req.outcomes.length <= 50) {
    spendNonce(v.nonceKey, now);
    const at = new Date(now).toISOString();
    for (const o of req.outcomes as RequestOutcome[]) {
      if (!o || typeof o.id !== 'string' || (o.status !== 'done' && o.status !== 'rejected')) continue;
      await repo.decideRequest(clinic, o.id, o.status, typeof o.reason === 'string' ? o.reason.slice(0, 40) : undefined, at);
    }
    return ok();
  }
  return no(400, 'BAD_REQUEST');
}

/* ------------------------------ sign-in ------------------------------ */

export type SendCode = (phone: string, text: string) => Promise<boolean>;

const codeHash = (phoneHash: string, code: string) => sha(`${phoneHash}:${code}`);

export async function requestCode(repo: PortalRepo, rawPhone: string, send: SendCode, lang: 'ar' | 'en', now = Date.now()): Promise<Reply> {
  const phone = portalPhone(rawPhone);
  if (!phone) return no(400, 'BAD_PHONE');
  const phoneHash = phoneHashOf(phone);
  const prev = await repo.getCode(phoneHash);
  const inWindow = prev && now - Date.parse(prev.windowStart) < CODE_WINDOW_MS;
  if (inWindow && prev.sentInWindow >= CODES_PER_WINDOW) return no(429, 'TOO_MANY_CODES');
  // Same answer whether or not a clinic published anything for this number.
  const items = await repo.itemsForPhone(phoneHash);
  if (items.length === 0) return ok({ sent: true });
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await repo.putCode({
    phoneHash,
    codeHash: codeHash(phoneHash, code),
    expiresAt: new Date(now + CODE_TTL_MS).toISOString(),
    attempts: 0,
    windowStart: inWindow ? prev.windowStart : new Date(now).toISOString(),
    sentInWindow: inWindow ? prev.sentInWindow + 1 : 1,
  });
  const text =
    lang === 'en'
      ? `Your LOGOS patient portal code: ${code}\nValid for 10 minutes. Do not share it with anyone.`
      : `رمز الدخول إلى بوابة المرضى LOGOS: ${code}\nصالح لمدة 10 دقائق. لا تشاركه مع أحد.`;
  if (!(await send(phone, text))) {
    await repo.deleteCode(phoneHash);
    return no(503, 'SEND_FAILED');
  }
  return ok({ sent: true });
}

export async function verifyCode(repo: PortalRepo, rawPhone: string, code: string, now = Date.now()): Promise<Reply & { token?: string }> {
  const phone = portalPhone(rawPhone);
  if (!phone || !/^\d{6}$/.test(code)) return no(400, 'BAD_CODE');
  const phoneHash = phoneHashOf(phone);
  const rec = await repo.getCode(phoneHash);
  if (!rec || Date.parse(rec.expiresAt) < now) return no(401, 'EXPIRED');
  if (rec.attempts >= CODE_MAX_ATTEMPTS) return no(429, 'TOO_MANY_ATTEMPTS');
  const given = Buffer.from(codeHash(phoneHash, code), 'hex');
  if (!crypto.timingSafeEqual(given, Buffer.from(rec.codeHash, 'hex'))) {
    await repo.putCode({ ...rec, attempts: rec.attempts + 1 });
    return no(401, 'WRONG_CODE', { attemptsLeft: CODE_MAX_ATTEMPTS - rec.attempts - 1 });
  }
  await repo.deleteCode(phoneHash);
  const token = crypto.randomBytes(32).toString('base64url');
  await repo.putSession({ tokenHash: sha(token), phoneHash, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + SESSION_TTL_MS).toISOString() });
  return { ...ok(), token };
}

export async function sessionPhone(repo: PortalRepo, token: string | undefined, now = Date.now()): Promise<string | null> {
  if (!token || token.length > 100) return null;
  const s = await repo.getSession(sha(token));
  return s && Date.parse(s.expiresAt) > now ? s.phoneHash : null;
}

export async function signOut(repo: PortalRepo, token: string | undefined): Promise<void> {
  if (token && token.length <= 100) await repo.deleteSession(sha(token));
}

/* ------------------------------ the patient ------------------------------ */

const publicItem = ({ phoneHash: _p, ...i }: StoredItem) => i;
const publicRequest = (r: RequestRecord) => ({ id: r.id, clinic: r.clinic, kind: r.kind, payload: r.payload, status: r.status, reason: r.reason, createdAt: r.createdAt });

/** Everything published for this phone, or the notice to accept first. */
export async function patientView(repo: PortalRepo, phoneHash: string): Promise<Reply> {
  if ((await repo.getConsent(phoneHash)) !== PORTAL_NOTICE_VERSION) return ok({ needsNotice: true, noticeVersion: PORTAL_NOTICE_VERSION });
  const items = await repo.itemsForPhone(phoneHash);
  const clinicIds = [...new Set(items.map((i) => i.clinic))];
  const clinics = Object.fromEntries((await repo.clinicItems(clinicIds)).map((c) => [c.clinic, c.data]));
  const requests = await repo.requestsForPhone(phoneHash, 20);
  return ok({ needsNotice: false, clinics, items: items.map(publicItem), requests: requests.map(publicRequest) });
}

export async function acceptNotice(repo: PortalRepo, phoneHash: string, version: unknown, now = Date.now()): Promise<Reply> {
  if (version !== PORTAL_NOTICE_VERSION) return no(409, 'NOTICE_CHANGED');
  await repo.putConsent(phoneHash, PORTAL_NOTICE_VERSION, new Date(now).toISOString());
  return ok();
}

/** A booking or cancellation request, checked against what the clinic published. */
export async function createRequest(repo: PortalRepo, phoneHash: string, body: Record<string, unknown>, now = Date.now()): Promise<Reply> {
  if ((await repo.getConsent(phoneHash)) !== PORTAL_NOTICE_VERSION) return no(403, 'NOTICE_REQUIRED');
  const clinic = typeof body.clinic === 'string' ? body.clinic : '';
  const items = (await repo.itemsForPhone(phoneHash)).filter((i) => i.clinic === clinic);
  if (!items.length) return no(404, 'NOT_FOUND');
  const recent = await repo.requestsForPhone(phoneHash, 20);
  if (recent.filter((r) => r.status === 'pending').length >= MAX_PENDING_PER_PHONE) return no(429, 'TOO_MANY_PENDING');

  let kind: 'book' | 'cancel';
  let payload: Record<string, string>;
  if (body.action === 'book') {
    const patientRef = typeof body.patientRef === 'string' ? body.patientRef : '';
    const date = typeof body.date === 'string' ? body.date : '';
    const time = typeof body.time === 'string' ? body.time : '';
    if (!items.some((i) => i.patientRef === patientRef)) return no(404, 'NOT_FOUND');
    const [clinicItem] = await repo.clinicItems([clinic]);
    const slots = ((clinicItem?.data.slots as Array<{ date: string; time: string }> | undefined) ?? []);
    if (!slots.some((s) => s.date === date && s.time === time)) return no(409, 'SLOT_NOT_OFFERED');
    if (recent.some((r) => r.status === 'pending' && r.clinic === clinic && r.kind === 'book' && r.payload.patientRef === patientRef)) return no(409, 'ALREADY_REQUESTED');
    kind = 'book';
    payload = { patientRef, date, time };
  } else if (body.action === 'cancel') {
    const appointmentId = typeof body.appointmentId === 'string' ? body.appointmentId : '';
    const booking = items.find((i) => i.kind === 'booking' && i.data.appointmentId === appointmentId);
    if (!booking || booking.data.cancellable !== true) return no(409, 'NOT_CANCELLABLE');
    if (recent.some((r) => r.status === 'pending' && r.kind === 'cancel' && r.payload.appointmentId === appointmentId)) return no(409, 'ALREADY_REQUESTED');
    kind = 'cancel';
    payload = { appointmentId };
  } else {
    return no(400, 'BAD_REQUEST');
  }
  const r: RequestRecord = { id: `pr-${crypto.randomBytes(9).toString('hex')}`, clinic, phoneHash, kind, payload, status: 'pending', createdAt: new Date(now).toISOString() };
  await repo.addRequest(r);
  return ok({ request: publicRequest(r) });
}
