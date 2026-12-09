// Owner's hosted server: receives signed health reports from installations (T1).
// No session: each report is signed with its installation's licence and
// checked (time, single-use nonce, signature, strict content) before it is kept.

import { NextRequest, NextResponse } from 'next/server';
import { withStores } from '@/lib/persistence/with-stores';
import { superAdminStore } from '@/lib/super-admin-store';
import { ownerTelemetryStore, receiveReport } from '@/lib/telemetry/owner-store';
import { TELEMETRY_HEADERS } from '@/lib/telemetry/report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handlePOST(req: NextRequest): Promise<Response> {
  const body = await req.text();
  const result = receiveReport(
    {
      install: req.headers.get(TELEMETRY_HEADERS.install),
      time: req.headers.get(TELEMETRY_HEADERS.time),
      nonce: req.headers.get(TELEMETRY_HEADERS.nonce),
      signature: req.headers.get(TELEMETRY_HEADERS.signature),
    },
    body
  );
  return NextResponse.json(
    result.ok
      ? { ok: true, licenceStatus: result.licenceStatus }
      : { ok: false, code: result.code, ...(result.problem ? { problem: result.problem } : {}) },
    { status: result.status }
  );
}

export async function POST(req: NextRequest) {
  return withStores([superAdminStore, ownerTelemetryStore], () => handlePOST(req));
}
