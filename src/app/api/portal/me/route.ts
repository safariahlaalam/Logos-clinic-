// Patient portal: what the clinics published for the signed-in phone, and
// booking or cancellation requests.

import { NextRequest, NextResponse } from 'next/server';
import { portalRepo } from '@/lib/portal/repo';
import { createRequest, patientView, sessionPhone } from '@/lib/portal/hosted';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function who(req: NextRequest) {
  const repo = portalRepo();
  if (!repo) return { error: NextResponse.json({ ok: false, code: 'PORTAL_NOT_AVAILABLE' }, { status: 503 }) };
  const phoneHash = await sessionPhone(repo, req.cookies.get('logos_portal')?.value);
  if (!phoneHash) return { error: NextResponse.json({ ok: false, code: 'SIGNED_OUT' }, { status: 401 }) };
  return { repo, phoneHash };
}

export async function GET(req: NextRequest) {
  const w = await who(req);
  if ('error' in w) return w.error;
  const r = await patientView(w.repo, w.phoneHash);
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const w = await who(req);
  if ('error' in w) return w.error;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const r = await createRequest(w.repo, w.phoneHash, body ?? {});
  return NextResponse.json(r.body, { status: r.status });
}
