// src/app/api/anatomy-annotations/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
  DOCUMENTS,
  PersistentDocument,
  appendAuditEvent,
} from '@/lib/persistence/document-store';
import { withStores } from '@/lib/persistence/with-stores';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface SavedAnatomySceneRecord {
  id: string;
  clinicId: string;
  patientId?: string;
  consultationId?: string;
  authorRole: string;
  authorName: string;
  datasetOrigin:
    | 'educational_atlas'
    | 'clinical_dicom_imaging'
    | 'patient_specific_reconstruction';
  specialtyContext: string;
  pediatricMode: boolean;
  title: string;
  cameraState: {
    position: [number, number, number];
    target: [number, number, number];
  };
  visibleLayers: string[];
  activePathwayId?: string;
  annotations: Array<{
    id: string;
    structureId: string;
    structureName: string;
    position: [number, number, number];
    category: 'lesion' | 'stenosis' | 'fracture' | 'note' | 'arrow';
    title: string;
    note: string;
    colorHex: string;
  }>;
  measurements: Array<{
    id: string;
    distanceMm: number;
    label?: string;
  }>;
  snapshotDataUrl?: string;
  clinicalDisclaimer: 'CLINICAL_ANNOTATION_NOT_AUTOMATED_DIAGNOSIS';
  createdAt: string;
}

const MAX_SNAPSHOT_BYTES = 1_500_000;

const globalForScenes = globalThis as unknown as {
  __logosAnatomyScenesDoc?: PersistentDocument<SavedAnatomySceneRecord[]>;
};

// Saved scenes can include PNG snapshots, so keep only a few old versions.
const scenesDoc: PersistentDocument<SavedAnatomySceneRecord[]> =
  globalForScenes.__logosAnatomyScenesDoc ??
  (globalForScenes.__logosAnatomyScenesDoc = new PersistentDocument<SavedAnatomySceneRecord[]>({
    ref: DOCUMENTS.anatomyScenes,
    initial: () => [],
    normalize: (raw) => (Array.isArray(raw) ? (raw as SavedAnatomySceneRecord[]) : null),
  }));

function appendAudit(entry: Record<string, unknown>): Promise<void> {
  return appendAuditEvent('anatomy', 'anatomy-audit.log.jsonl', entry);
}
function resolveClinicId(session: Record<string, unknown>): string {
  const raw = session.clinicId ?? session.tenantId ?? 'default_clinic';
  return String(raw).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default_clinic';
}

async function handleGET(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const snap = (await lanSyncStore.refresh());
  if (!hasClinicPermission(session.role, 'read_clinical_records', snap.accessPolicy)) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const clinicId = resolveClinicId(session as unknown as Record<string, unknown>);
  const patientId = req.nextUrl.searchParams.get('patientId')?.trim() || '';

  const scenes = (await scenesDoc.refresh()).filter(
    (s) => s.clinicId === clinicId && (!patientId || s.patientId === patientId)
  );

  return NextResponse.json({ ok: true, scenes });
}

async function handlePOST(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const snap = (await lanSyncStore.refresh());
  if (!hasClinicPermission(session.role, 'read_clinical_records', snap.accessPolicy)) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: physician authorization required to attach clinical annotations.' },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });
  }

  const title = String(body.title || '').trim().slice(0, 140);
  if (!title) {
    return NextResponse.json({ ok: false, error: 'Scene title is required.' }, { status: 400 });
  }

  const snapshotDataUrl =
    typeof body.snapshotDataUrl === 'string' &&
    body.snapshotDataUrl.startsWith('data:image/png;base64,') &&
    body.snapshotDataUrl.length <= MAX_SNAPSHOT_BYTES
      ? body.snapshotDataUrl
      : undefined;

  const clinicId = resolveClinicId(session as unknown as Record<string, unknown>);
  const record: SavedAnatomySceneRecord = {
    id: `scene_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    clinicId,
    patientId: body.patientId ? String(body.patientId).trim().slice(0, 80) : undefined,
    consultationId: body.consultationId
      ? String(body.consultationId).trim().slice(0, 80)
      : undefined,
    authorRole: session.role,
    authorName: String((session as { displayName?: string }).displayName || session.role),
    datasetOrigin:
      body.datasetOrigin === 'clinical_dicom_imaging' ||
      body.datasetOrigin === 'patient_specific_reconstruction'
        ? body.datasetOrigin
        : 'educational_atlas',
    specialtyContext: String(body.specialtyContext || 'general').slice(0, 64),
    pediatricMode: Boolean(body.pediatricMode),
    title,
    cameraState: body.cameraState ?? { position: [0, 1, 2.5], target: [0, 1, 0] },
    visibleLayers: Array.isArray(body.visibleLayers)
      ? body.visibleLayers.map(String).slice(0, 20)
      : [],
    activePathwayId: body.activePathwayId ? String(body.activePathwayId) : undefined,
    annotations: Array.isArray(body.annotations) ? body.annotations.slice(0, 50) : [],
    measurements: Array.isArray(body.measurements) ? body.measurements.slice(0, 30) : [],
    snapshotDataUrl,
    clinicalDisclaimer: 'CLINICAL_ANNOTATION_NOT_AUTOMATED_DIAGNOSIS',
    createdAt: new Date().toISOString(),
  };

  await scenesDoc.mutate((all) => ({ next: [record, ...all], result: null }));

  await appendAudit({
    action: 'ANATOMY_SCENE_SAVED',
    clinicId,
    sceneId: record.id,
    patientId: record.patientId || null,
    actorRole: session.role,
    annotationCount: record.annotations.length,
  });

  return NextResponse.json({ ok: true, scene: record }, { status: 201 });
}

async function handleDELETE(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const snap = (await lanSyncStore.refresh());
  if (!hasClinicPermission(session.role, 'read_clinical_records', snap.accessPolicy)) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Scene id required.' }, { status: 400 });
  }

  const clinicId = resolveClinicId(session as unknown as Record<string, unknown>);
  const { result: found } = await scenesDoc.mutate((all) => {
    const next = all.filter((s) => !(s.id === id && s.clinicId === clinicId));
    return next.length === all.length
      ? { next: all, result: false }
      : { next, result: true };
  });
  if (!found) {
    return NextResponse.json({ ok: false, error: 'Scene not found.' }, { status: 404 });
  }

  await appendAudit({
    action: 'ANATOMY_SCENE_DELETED',
    clinicId,
    sceneId: id,
    actorRole: session.role,
  });

  return NextResponse.json({ ok: true });
}

// Map storage errors (read-only cloud copy, conflicts) to clear HTTP responses.
export async function GET(req: NextRequest) {
  return withStores([], () => handleGET(req));
}
export async function POST(req: NextRequest) {
  return withStores([], () => handlePOST(req));
}
export async function DELETE(req: NextRequest) {
  return withStores([], () => handleDELETE(req));
}
