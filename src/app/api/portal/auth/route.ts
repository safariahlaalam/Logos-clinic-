// Patient portal sign-in: a code sent on WhatsApp, then a session cookie.

import { NextRequest, NextResponse } from 'next/server';
import { portalRepo } from '@/lib/portal/repo';
import { acceptNotice, requestCode, sessionPhone, signOut, verifyCode, SESSION_TTL_MS } from '@/lib/portal/hosted';
import { dispatchWhatsAppCloudText } from '@/lib/recovery-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PORTAL_COOKIE = 'logos_portal';

async function sendCode(phone: string, text: string): Promise<boolean> {
  const r = await dispatchWhatsAppCloudText({ toPhone: phone, bodyText: text }).catch(() => null);
  if (r?.sent) return true;
  // Development only: without a WhatsApp connection the code is printed in this server's own console.
  if (process.env.NODE_ENV !== 'production') {
    console.info(`[LOGOS portal, development] sign-in code for ${phone.slice(0, 6)}…: ${text.match(/\d{6}/)?.[0]}`);
    return true;
  }
  return false;
}

export async function POST(req: NextRequest) {
  const repo = portalRepo();
  if (!repo) return NextResponse.json({ ok: false, code: 'PORTAL_NOT_AVAILABLE' }, { status: 503 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const token = req.cookies.get(PORTAL_COOKIE)?.value;

  if (body?.action === 'request_code') {
    const r = await requestCode(repo, String(body.phone ?? ''), sendCode, body.lang === 'en' ? 'en' : 'ar');
    return NextResponse.json(r.body, { status: r.status });
  }
  if (body?.action === 'verify') {
    const r = await verifyCode(repo, String(body.phone ?? ''), String(body.code ?? ''));
    const res = NextResponse.json(r.body, { status: r.status });
    if (r.token) {
      res.cookies.set(PORTAL_COOKIE, r.token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_TTL_MS / 1000 });
    }
    return res;
  }
  if (body?.action === 'accept_notice') {
    const phoneHash = await sessionPhone(repo, token);
    if (!phoneHash) return NextResponse.json({ ok: false, code: 'SIGNED_OUT' }, { status: 401 });
    const r = await acceptNotice(repo, phoneHash, body.version);
    return NextResponse.json(r.body, { status: r.status });
  }
  if (body?.action === 'sign_out') {
    await signOut(repo, token);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(PORTAL_COOKIE, '', { httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0 });
    return res;
  }
  return NextResponse.json({ ok: false, code: 'BAD_REQUEST' }, { status: 400 });
}
