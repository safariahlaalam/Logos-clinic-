import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type SupabaseStorageItem = {
  name: string;
  id?: string | null;
  updated_at?: string;
  metadata?: {
    size?: number;
    mimetype?: string;
  } | null;
};

function formatModelName(fileName: string): string {
  return fileName
    .replace(/\.(glb|gltf)$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

export async function GET() {
  // Checks your new custom name first; change ANATOMY_SUPABASE_URL if you prefer another name
  const supabaseUrl = (
    process.env.ANATOMY_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL
  )?.replace(/\/$/, '');

  const supabaseKey =
    process.env.ANATOMY_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      {
        error: 'Supabase environment variables are missing in Vercel',
        models: [],
      },
      { status: 500 }
    );
  }

  try {
    const response = await fetch(
      `${supabaseUrl}/storage/v1/object/list/anatomy`,
      {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prefix: '',
          limit: 200,
          offset: 0,
          sortBy: { column: 'name', order: 'asc' },
        }),
        cache: 'no-store',
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: 'Failed to fetch files from Supabase', details: errorText, models: [] },
        { status: response.status }
      );
    }

    const files: SupabaseStorageItem[] = await response.json();

    const models = files
      .filter((file) => /\.(glb|gltf)$/i.test(file.name))
      .map((file) => ({
        id: file.id || file.name,
        fileName: file.name,
        name: formatModelName(file.name),
        url: `${supabaseUrl}/storage/v1/object/public/anatomy/${encodeURIComponent(file.name)}`,
        size: file.metadata?.size ?? null,
        updatedAt: file.updated_at ?? null,
      }));

    return NextResponse.json({ count: models.length, models });
  } catch (error) {
    return NextResponse.json(
      {
        error: 'Error connecting to Supabase',
        details: error instanceof Error ? error.message : String(error),
        models: [],
      },
      { status: 500 }
    );
  }
}
