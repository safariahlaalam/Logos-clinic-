// src/app/api/anatomy-models/route.ts
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import {
  ANATOMY_ASSET_BUNDLES,
  type ClinicalAnatomyAnnotation,
} from '@/lib/anatomy/anatomyCatalog';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ANNOTATIONS_FILE = path.join(
  process.cwd(),
  '.logos-data',
  'anatomy-annotations.json'
);

function readSavedAnnotations(): ClinicalAnatomyAnnotation[] {
  try {
    if (!fs.existsSync(ANNOTATIONS_FILE)) return [];
    const raw = fs.readFileSync(ANNOTATIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSavedAnnotations(items: ClinicalAnatomyAnnotation[]): void {
  fs.mkdirSync(path.dirname(ANNOTATIONS_FILE), { recursive: true });
  fs.writeFileSync(ANNOTATIONS_FILE, JSON.stringify(items, null, 2), 'utf-8');
}

export async function GET(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: authentication required.' },
      { status: 401 }
    );
  }

  const snap = lanSyncStore.getSnapshot();
  if (!hasClinicPermission(session.role, 'read_clinical_records', snap.accessPolicy)) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: clinical access required for Anatomy platform.' },
      { status: 403 }
    );
  }

  const modelsDir = path.join(process.cwd(), 'public', 'models', 'anatomy');
  const existingFiles = fs.existsSync(modelsDir) ? fs.readdirSync(modelsDir) : [];

  const bundles = ANATOMY_ASSET_BUNDLES.map((bundle) => {
    const fileName = path.basename(bundle.filePath);
    const isLocallyInstalled = existingFiles.includes(fileName);
    return {
      ...bundle,
      isLocallyInstalled,
    };
  });

  const patientId = req.nextUrl.searchParams.get('patientId');
  const allAnnotations = readSavedAnnotations();
  const annotations = patientId
    ? allAnnotations.filter((a) => a.patientId === patientId)
    : allAnnotations.slice(-50);

  return NextResponse.json({
    ok: true,
    bundles,
    annotations,
    dracoReady: fs.existsSync(path.join(process.cwd(), 'public', 'draco')),
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const snap = lanSyncStore.getSnapshot();
  if (!hasClinicPermission(session.role, 'write_clinical_records', snap.accessPolicy)) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: only authorized physicians can save clinical annotations.' },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  if (body.action === 'delete_annotation' && typeof body.annotationId === 'string') {
    const next = readSavedAnnotations().filter((a) => a.id !== body.annotationId);
    writeSavedAnnotations(next);
    return NextResponse.json({ ok: true, deletedId: body.annotationId });
  }

  const label = String(body.label || '').trim().slice(0, 140);
  const structureId = String(body.structureId || '').trim();
  if (!label || !structureId) {
    return NextResponse.json(
      { ok: false, error: 'label and structureId are required.' },
      { status: 400 }
    );
  }

  const annotation: ClinicalAnatomyAnnotation = {
    id: `anat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    patientId: body.patientId ? String(body.patientId) : undefined,
    consultationId: body.consultationId ? String(body.consultationId) : undefined,
    assetId: String(body.assetId || ''),
    structureId,
    structureName: String(body.structureName || structureId),
    label,
    note: String(body.note || '').trim().slice(0, 1000),
    annotationType: ['lesion', 'stenosis', 'arrow', 'note', 'landmark'].includes(
      body.annotationType
    )
      ? body.annotationType
      : 'note',
    position: Array.isArray(body.position) && body.position.length === 3
      ? [Number(body.position[0]), Number(body.position[1]), Number(body.position[2])]
      : [0, 0, 0],
    cameraPosition: Array.isArray(body.cameraPosition) && body.cameraPosition.length === 3
      ? [Number(body.cameraPosition[0]), Number(body.cameraPosition[1]), Number(body.cameraPosition[2])]
      : [0, 0.5, 4],
    cameraTarget: Array.isArray(body.cameraTarget) && body.cameraTarget.length === 3
      ? [Number(body.cameraTarget[0]), Number(body.cameraTarget[1]), Number(body.cameraTarget[2])]
      : [0, 0, 0],
    createdBy: session.role,
    createdAt: new Date().toISOString(),
    isAutomaticDiagnosis: false,
  };

  const existing = readSavedAnnotations();
  existing.push(annotation);
  writeSavedAnnotations(existing);

  return NextResponse.json({ ok: true, annotation });
}
