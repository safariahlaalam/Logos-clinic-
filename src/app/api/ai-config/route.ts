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
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { aiSettingsStore as __aiStore } from '@/lib/ai-provider-router';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

async function checkAiConfigAuth(): Promise<NextResponse | null> {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: authentication required.' },
      { status: 401 }
    );
  }

  const snapshot = (await lanSyncStore.refresh());
  if (
    !hasClinicPermission(
      session.role,
      'manage_users_permissions',
      snapshot.accessPolicy
    )
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Forbidden: authorized doctor or admin access required.',
      },
      { status: 403 }
    );
  }

  return null;
}

function isValidProviderEndpoint(endpoint: string): boolean {
  if (!endpoint) return true;
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function handleGET() {
  const authError = await checkAiConfigAuth();
  if (authError) return authError;

  return NextResponse.json({
    ok: true,
    settings: getSanitizedAiSettings(),
  });
}

async function handlePOST(req: NextRequest) {
  try {
    const authError = await checkAiConfigAuth();
    if (authError) return authError;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const current = loadAiSettings();

    // Update or add a provider (keeps old encrypted key if apiKey is omitted)
    if (
      body.action === 'upsert_provider' &&
      body.provider &&
      typeof body.provider === 'object' &&
      !Array.isArray(body.provider)
    ) {
      const incoming = body.provider as Record<string, unknown>;
      const incomingId = String(incoming.id || `prov_${Date.now()}`).trim();
      const endpoint = String(incoming.endpoint || '').trim();

      if (!isValidProviderEndpoint(endpoint)) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Invalid provider endpoint. Use an HTTPS URL or localhost for local models.',
          },
          { status: 400 }
        );
      }

      const existing = current.providers.find((p) => p.id === incomingId);

      const nextProvider: AiProviderConfig = {
        id: incomingId,
        name: String(incoming.name || existing?.name || 'Custom AI Provider').trim(),
        kind: (incoming.kind ||
          existing?.kind ||
          'openai_compatible') as AiProviderConfig['kind'],
        endpoint,
        models: Array.isArray(incoming.models)
          ? incoming.models.map((m: unknown) => String(m).trim()).filter(Boolean)
          : existing?.models || [],
        isFreeTier: Boolean(incoming.isFreeTier),
        enabled: incoming.enabled !== false,
        apiKeyEncrypted:
          typeof incoming.apiKey === 'string' && incoming.apiKey.trim().length > 0
            ? encryptApiKey(incoming.apiKey.trim())
            : existing?.apiKeyEncrypted || '',
      };

      const providers = existing
        ? current.providers.map((p) => (p.id === existing.id ? nextProvider : p))
        : [...current.providers, nextProvider];

      saveAiSettings({ ...current, providers });
      return NextResponse.json({ ok: true, settings: getSanitizedAiSettings() });
    }

    if (
      body.action === 'delete_provider' &&
      typeof body.providerId === 'string' &&
      body.providerId.trim().length > 0
    ) {
      const targetId = body.providerId.trim();
      const providers = current.providers.filter((p) => p.id !== targetId);
      saveAiSettings({ ...current, providers });
      return NextResponse.json({ ok: true, settings: getSanitizedAiSettings() });
    }

    if (
      body.action === 'update_routing' &&
      body.routing &&
      typeof body.routing === 'object' &&
      !Array.isArray(body.routing)
    ) {
      const nextRouting = { ...current.routing };
      for (const [task, rule] of Object.entries(
        body.routing as Record<string, unknown>
      )) {
        if (FORBIDDEN_KEYS.has(task)) continue;
        if (!rule || typeof rule !== 'object' || Array.isArray(rule)) continue;
        nextRouting[task as AiTaskType] = rule as TaskRoutingRule;
      }
      saveAiSettings({ ...current, routing: nextRouting });
      return NextResponse.json({ ok: true, settings: getSanitizedAiSettings() });
    }

    return NextResponse.json(
      { ok: false, error: 'Unsupported action or invalid parameters.' },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

// Load stores before each request and save them before responding (Vercel-safe).
export async function GET() {
  return withStores([__aiStore], () => handleGET());
}
export async function POST(req: NextRequest) {
  return withStores([__aiStore], () => handlePOST(req));
}
