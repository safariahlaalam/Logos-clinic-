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
import { DOCUMENTS, PersistentDocument } from '@/lib/persistence/document-store';
import { withStores } from '@/lib/persistence/with-stores';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const globalForAnnotations = globalThis as unknown as {
  __logosAnatomyAnnotationsDoc?: PersistentDocument<ClinicalAnatomyAnnotation[]>;
};

const annotationsDoc: PersistentDocument<ClinicalAnatomyAnnotation[]> =
  globalForAnnotations.__logosAnatomyAnnotationsDoc ??
  (globalForAnnotations.__logosAnatomyAnnotationsDoc = new PersistentDocument<
    ClinicalAnatomyAnnotation[]
  >({
    ref: DOCUMENTS.anatomyAnnotations,
    initial: () => [],
    normalize: (raw) => (Array.isArray(raw) ? (raw as ClinicalAnatomyAnnotation[]) : null),
  }));

async function handleGET(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: authentication required.' },
      { status: 401 }
    );
  }

  const snap = (await lanSyncStore.refresh());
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
  const allAnnotations = await annotationsDoc.refresh();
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

async function handlePOST(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const snap = (await lanSyncStore.refresh());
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
    const annotationId = body.annotationId as string;
    await annotationsDoc.mutate((all) => ({
      next: all.filter((a) => a.id !== annotationId),
      result: null,
    }));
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
    annotationType: ['lesion', 'stenosis', 'arrow', 'note', 'landmark', 'drawing'].includes(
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
  if (annotation.annotationType === 'drawing') {
    const path = parseDrawingPath(body.path);
    if (!path) {
      return NextResponse.json({ ok: false, error: 'A drawing needs 2 to 500 points.' }, { status: 400 });
    }
    annotation.path = path;
    annotation.position = path[0];
  }

  await annotationsDoc.mutate((all) => ({ next: [...all, annotation], result: null }));

  return NextResponse.json({ ok: true, annotation });
}

/** A drawn line: 2..500 points of three finite numbers each. */
function parseDrawingPath(raw: unknown): Array<[number, number, number]> | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 500) return null;
  const out: Array<[number, number, number]> = [];
  for (const p of raw) {
    if (!Array.isArray(p) || p.length !== 3) return null;
    const t = p.map(Number);
    if (!t.every((n) => Number.isFinite(n) && Math.abs(n) < 1000)) return null;
    out.push([t[0], t[1], t[2]]);
  }
  return out;
}

// Map storage errors (read-only cloud copy, conflicts) to clear HTTP responses.
export async function GET(req: NextRequest) {
  return withStores([], () => handleGET(req));
}
export async function POST(req: NextRequest) {
  return withStores([], () => handlePOST(req));
}
