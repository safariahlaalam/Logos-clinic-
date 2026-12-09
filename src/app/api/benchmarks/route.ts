// Owner's hosted server: monthly totals from clinics that share (M1), and the
// benchmarks of their group. Every request is signed with the clinic's licence.

import { NextRequest, NextResponse } from 'next/server';
import { withStores } from '@/lib/persistence/with-stores';
import { superAdminStore } from '@/lib/super-admin-store';
import { ownerTelemetryStore } from '@/lib/telemetry/owner-store';
import { handleBenchmarkRequest, ownerBenchmarksStore } from '@/lib/benchmarks/owner-store';
import { TELEMETRY_HEADERS } from '@/lib/telemetry/report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handlePOST(req: NextRequest): Promise<Response> {
  const body = await req.text();
  const r = handleBenchmarkRequest(
    {
      install: req.headers.get(TELEMETRY_HEADERS.install),
      time: req.headers.get(TELEMETRY_HEADERS.time),
      nonce: req.headers.get(TELEMETRY_HEADERS.nonce),
      signature: req.headers.get(TELEMETRY_HEADERS.signature),
    },
    body
  );
  return NextResponse.json(r.body, { status: r.status });
}

export async function POST(req: NextRequest) {
  return withStores([superAdminStore, ownerTelemetryStore, ownerBenchmarksStore], () => handlePOST(req));
}
