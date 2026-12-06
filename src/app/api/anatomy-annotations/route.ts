// src/app/api/anatomy-annotations/route.ts
import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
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

const DATA_DIR = path.join(process.cwd(), '.logos-data');
const STORE_FILE = path.join(DATA_DIR, 'anatomy-scenes.json');
const AUDIT_FILE = path.join(DATA_DIR, 'anatomy-audit.log.jsonl');
const MAX_SNAPSHOT_BYTES = 1_500_000;

function readAllScenes(): SavedAnatomySceneRecord[] {
  try {
    if (!fs.existsSync(STORE_FILE)) return [];
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedAnatomySceneRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAllScenes(records: SavedAnatomySceneRecord[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_FILE, JSON.stringify(records, null, 2), 'utf8');
}

function appendAudit(entry: Record<string, unknown>): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(
      AUDIT_FILE,
      `${JSON.stringify({ ...entry, timestamp: new Date().toISOString() })}\n`,
      'utf8'
    );
  } catch {
    // non-fatal audit fallback
  }
}

function resolveClinicId(session: Record<string, unknown>): string {
  const raw = session.clinicId ?? session.tenantId ?? 'default_clinic';
  return String(raw).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default_clinic';
}

export async function GET(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const snap = lanSyncStore.getSnapshot();
  if (!hasClinicPermission(session.role, 'read_clinical_records', snap.accessPolicy)) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const clinicId = resolveClinicId(session as unknown as Record<string, unknown>);
  const patientId = req.nextUrl.searchParams.get('patientId')?.trim() || '';

  const scenes = readAllScenes().filter(
    (s) => s.clinicId === clinicId && (!patientId || s.patientId === patientId)
  );

  return NextResponse.json({ ok: true, scenes });
}

export async function POST(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const snap = lanSyncStore.getSnapshot();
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

  const all = readAllScenes();
  all.unshift(record);
  writeAllScenes(all);

  appendAudit({
    action: 'ANATOMY_SCENE_SAVED',
    clinicId,
    sceneId: record.id,
    patientId: record.patientId || null,
    actorRole: session.role,
    annotationCount: record.annotations.length,
  });

  return NextResponse.json({ ok: true, scene: record }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const snap = lanSyncStore.getSnapshot();
  if (!hasClinicPermission(session.role, 'read_clinical_records', snap.accessPolicy)) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Scene id required.' }, { status: 400 });
  }

  const clinicId = resolveClinicId(session as unknown as Record<string, unknown>);
  const all = readAllScenes();
  const next = all.filter((s) => !(s.id === id && s.clinicId === clinicId));
  if (next.length === all.length) {
    return NextResponse.json({ ok: false, error: 'Scene not found.' }, { status: 404 });
  }

  writeAllScenes(next);
  appendAudit({
    action: 'ANATOMY_SCENE_DELETED',
    clinicId,
    sceneId: id,
    actorRole: session.role,
  });

  return NextResponse.json({ ok: true });
}
