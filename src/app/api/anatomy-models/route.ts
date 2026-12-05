import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface AnatomyModelAsset {
  id: string;
  name: string;
  fileName: string;
  url: string;
  source: 'local' | 'supabase';
  format: 'glb' | 'gltf';
  category: string;
  sizeBytes?: number;
  updatedAt?: string;
}

const LOCAL_MODELS_ROOT = path.join(process.cwd(), 'public', 'models', 'anatomy');
const MODEL_EXTENSIONS = new Set(['.glb', '.gltf']);

function formatDisplayName(fileName: string): string {
  return fileName
    .replace(/\.(glb|gltf)$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

function scanLocalModels(dir: string, relativePrefix = ''): AnatomyModelAsset[] {
  if (!fs.existsSync(dir)) return [];

  const results: AnatomyModelAsset[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPath = relativePrefix ? `${relativePrefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      results.push(...scanLocalModels(fullPath, relPath));
      continue;
    }

    const ext = path.extname(entry.name).toLowerCase();
    if (!MODEL_EXTENSIONS.has(ext)) continue;

    const stats = fs.statSync(fullPath);
    const category = relativePrefix ? relativePrefix.split('/')[0] : 'general';
    const encodedPath = relPath
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');

    results.push({
      id: `local_${relPath.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      name: formatDisplayName(entry.name),
      fileName: entry.name,
      url: `/models/anatomy/${encodedPath}`,
      source: 'local',
      format: ext === '.gltf' ? 'gltf' : 'glb',
      category,
      sizeBytes: stats.size,
      updatedAt: stats.mtime.toISOString(),
    });
  }

  return results;
}

async function fetchSupabaseModels(): Promise<AnatomyModelAsset[]> {
  const supabaseUrl = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ''
  ).replace(/\/+$/, '');
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  const bucket = process.env.ANATOMY_SUPABASE_BUCKET || 'anatomy';

  if (!supabaseUrl || !supabaseKey) {
    return [];
  }

  try {
    const res = await fetch(`${supabaseUrl}/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${supabaseKey}`,
        apikey: supabaseKey,
      },
      body: JSON.stringify({
        prefix: '',
        limit: 200,
        offset: 0,
        sortBy: { column: 'name', order: 'asc' },
      }),
      cache: 'no-store',
    });

    if (!res.ok) return [];

    const items = (await res.json()) as Array<{
      name?: string;
      updated_at?: string;
      metadata?: { size?: number };
    }>;

    if (!Array.isArray(items)) return [];

    return items
      .filter((item) => {
        if (!item?.name) return false;
        const ext = path.extname(item.name).toLowerCase();
        return MODEL_EXTENSIONS.has(ext);
      })
      .map((item) => {
        const fileName = item.name as string;
        const ext = path.extname(fileName).toLowerCase();
        return {
          id: `supabase_${fileName.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          name: formatDisplayName(fileName),
          fileName,
          url: `${supabaseUrl}/storage/v1/object/public/${bucket}/${encodeURIComponent(fileName)}`,
          source: 'supabase' as const,
          format: ext === '.gltf' ? 'gltf' : 'glb',
          category: 'cloud',
          sizeBytes: item.metadata?.size,
          updatedAt: item.updated_at,
        };
      });
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const localModels = scanLocalModels(LOCAL_MODELS_ROOT);
    const remoteModels = await fetchSupabaseModels();

    const seenNames = new Set(localModels.map((m) => m.fileName.toLowerCase()));
    const mergedModels: AnatomyModelAsset[] = [
      ...localModels,
      ...remoteModels.filter((m) => !seenNames.has(m.fileName.toLowerCase())),
    ];

    return NextResponse.json({
      ok: true,
      count: mergedModels.length,
      sources: {
        localCount: localModels.length,
        supabaseCount: remoteModels.length,
      },
      models: mergedModels,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        count: 0,
        models: [],
        error: err instanceof Error ? err.message : 'Failed to load anatomy models',
      },
      { status: 500 }
    );
  }
}
