import { NextRequest, NextResponse } from 'next/server';
import {
  AiProviderConfig,
  AiTaskType,
  TaskRoutingRule,
  encryptApiKey,
  getSanitizedAiSettings,
  loadAiSettings,
  saveAiSettings,
} from '@/lib/ai-provider-router';
import { getServerLanSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function requireAiConfigPermission(): Promise<boolean> {
  const session = await getServerLanSession();
  const snapshot = lanSyncStore.getSnapshot();
  return hasClinicPermission(
    session.role,
    'manage_users_permissions',
    snapshot.accessPolicy
  );
}

export async function GET() {
  if (!(await requireAiConfigPermission())) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: authorized doctor or admin access required.' },
      { status: 403 }
    );
  }

  return NextResponse.json({
    ok: true,
    settings: getSanitizedAiSettings(),
  });
}

export async function POST(req: NextRequest) {
  try {
    if (!(await requireAiConfigPermission())) {
      return NextResponse.json(
        { ok: false, error: 'Forbidden: authorized doctor or admin access required.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const current = loadAiSettings();

    // Update or add a provider (keeps old encrypted key if apiKey is omitted)
    if (body.action === 'upsert_provider' && body.provider) {
      const incoming = body.provider;
      const existing = current.providers.find((p) => p.id === incoming.id);

      const nextProvider: AiProviderConfig = {
        id: String(incoming.id || `prov_${Date.now()}`),
        name: String(incoming.name || 'Custom AI Provider'),
        kind: incoming.kind || 'openai_compatible',
        endpoint: String(incoming.endpoint || ''),
        models: Array.isArray(incoming.models)
          ? incoming.models.map((m: unknown) => String(m).trim()).filter(Boolean)
          : [],
        isFreeTier: Boolean(incoming.isFreeTier),
        enabled: incoming.enabled !== false,
        apiKeyEncrypted:
          typeof incoming.apiKey === 'string' && incoming.apiKey.trim().length > 0
            ? encryptApiKey(incoming.apiKey)
            : existing?.apiKeyEncrypted || '',
      };

      const providers = existing
        ? current.providers.map((p) => (p.id === existing.id ? nextProvider : p))
        : [...current.providers, nextProvider];

      saveAiSettings({ ...current, providers });
      return NextResponse.json({ ok: true, settings: getSanitizedAiSettings() });
    }

    if (body.action === 'delete_provider' && body.providerId) {
      const providers = current.providers.filter((p) => p.id !== body.providerId);
      saveAiSettings({ ...current, providers });
      return NextResponse.json({ ok: true, settings: getSanitizedAiSettings() });
    }

    if (body.action === 'update_routing' && body.routing) {
      const nextRouting = { ...current.routing };
      for (const [task, rule] of Object.entries(body.routing)) {
        nextRouting[task as AiTaskType] = rule as TaskRoutingRule;
      }
      saveAiSettings({ ...current, routing: nextRouting });
      return NextResponse.json({ ok: true, settings: getSanitizedAiSettings() });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
