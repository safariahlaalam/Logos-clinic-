// Owner's hosted server: a clinic collects patients' requests and reports what it did, signed with its licence.

import { NextRequest, NextResponse } from 'next/server';
import { withStores } from '@/lib/persistence/with-stores';
import { superAdminStore } from '@/lib/super-admin-store';
import { ownerTelemetryStore } from '@/lib/telemetry/owner-store';
import { TELEMETRY_HEADERS } from '@/lib/telemetry/report';
import { portalRepo } from '@/lib/portal/repo';
import { clinicRequests } from '@/lib/portal/hosted';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  return withStores([superAdminStore, ownerTelemetryStore], async () => {
    const repo = portalRepo();
    if (!repo) return NextResponse.json({ ok: false, code: 'PORTAL_NOT_AVAILABLE' }, { status: 503 });
    const h = (n: string) => req.headers.get(n);
    const r = await clinicRequests(repo, { install: h(TELEMETRY_HEADERS.install), time: h(TELEMETRY_HEADERS.time), nonce: h(TELEMETRY_HEADERS.nonce), signature: h(TELEMETRY_HEADERS.signature) }, await req.text());
    return NextResponse.json(r.body, { status: r.status });
  });
}
