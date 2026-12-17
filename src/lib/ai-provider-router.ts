import crypto from 'node:crypto';
import path from 'node:path';
import {
  DOCUMENTS,
  PersistentDocument,
  isLocalStorage,
} from '@/lib/persistence/document-store';
import type { FeatureId } from '@/lib/subscription/catalog';
import { recordAiUsage } from '@/lib/subscription/usage-store';
import { beginAiCharge } from '@/lib/wallet/usage-gate';
import { estimatePromptTokens } from '@/lib/wallet/unit-rates';
import { clinicHome } from '@/lib/persistence/home';

export type AiTaskType =
  | 'medical_copilot'
  | 'voice_to_text'
  | 'clinical_documentation'
  | 'terminology_normalization'
  | 'clinical_report'
  | 'financial_consultant';

export type AiProviderKind =
  | 'gemini'
  | 'openai'
  | 'openai_compatible' // Groq, OpenRouter, DeepSeek, Together, vLLM, Ollama
  | 'anthropic';

export interface AiProviderConfig {
  id: string;
  name: string;
  kind: AiProviderKind;
  endpoint: string;
  apiKeyEncrypted: string; // Never exposed to frontend
  models: string[];
  isFreeTier?: boolean;
  enabled: boolean;
  /** Set when the key comes from an environment variable; such keys are never saved. */
  keyFromEnvironment?: boolean;
}

export interface TaskRoutingRule {
  primaryProviderId: string;
  primaryModel: string;
  fallbackProviderId?: string;
  fallbackModel?: string;
  temperature: number;
  maxTokens: number;
}

export interface UnifiedAiSettings {
  providers: AiProviderConfig[];
  routing: Record<AiTaskType, TaskRoutingRule>;
  updatedAt: string;
}

export interface AiCompletionRequest {
  task: AiTaskType;
  systemPrompt: string;
  userPrompt: string;
  expectJson?: boolean;
  temperatureOverride?: number;
  maxTokensOverride?: number;
  /** Subscription feature this call is metered against (see subscription catalog). */
  feature?: FeatureId;
}

export interface AiCompletionResult {
  text: string;
  providerId: string;
  providerName: string;
  model: string;
  usedFallback: boolean;
  /** Internal: tokens of the successful call (never sent to clinics). */
  usageTokens?: number;
}

// Local file location kept from earlier versions (clinic PC mode).
const CONFIG_FILE = path.join(clinicHome(), 'data', 'ai-providers.json');

/** Environment variables that supply keys for the built-in providers. */
const ENV_PROVIDER_KEYS: Record<string, () => string> = {
  'gemini-default': () => (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim(),
  'openai-default': () => (process.env.OPENAI_API_KEY || '').trim(),
  'groq-default': () => (process.env.GROQ_API_KEY || '').trim(),
};

/**
 * Derives a 32-byte encryption key from AI_CONFIG_SECRET (or a machine-stable fallback).
 * In production, always set AI_CONFIG_SECRET in .env.local!
 */
function getMasterKey(): Buffer {
  const configured =
    process.env.AI_CONFIG_SECRET?.trim() || process.env.SUPER_ADMIN_MASTER_KEY?.trim();
  if (!configured && process.env.NODE_ENV === 'production') {
    // A public fallback key would make every stored provider API key decryptable.
    throw new Error('AI_CONFIG_SECRET must be set in production to encrypt AI provider keys.');
  }
  const secret = configured || 'logos-clinic-local-encryption-key-change-me';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptApiKey(plainKey: string): string {
  if (!plainKey.trim()) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getMasterKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plainKey.trim(), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptApiKey(payload: string): string {
  if (!payload || !payload.includes(':')) return '';
  const [ivHex, tagHex, encHex] = payload.split(':');
  if (!ivHex || !tagHex || !encHex) return '';
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getMasterKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskApiKey(encryptedPayload: string): string {
  try {
    const plain = decryptApiKey(encryptedPayload);
    if (!plain) return '';
    if (plain.length <= 8) return '••••••••';
    return `${plain.slice(0, 4)}••••${plain.slice(-4)}`;
  } catch {
    return '••••(invalid)';
  }
}

// Keys are not stored in the defaults: environment keys are applied when the
// settings are read (withEnvironmentKeys), so changing them on the host works.
function buildDefaultSettings(): UnifiedAiSettings {

  const providers: AiProviderConfig[] = [
    {
      id: 'gemini-default',
      name: 'Google Gemini',
      kind: 'gemini',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta',
      apiKeyEncrypted: '',
      models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
      isFreeTier: true,
      enabled: true,
    },
    {
      id: 'openai-default',
      name: 'OpenAI',
      kind: 'openai',
      endpoint: 'https://api.openai.com/v1',
      apiKeyEncrypted: '',
      models: ['gpt-4o-mini', 'gpt-4o'],
      isFreeTier: false,
      enabled: false,
    },
    {
      id: 'groq-default',
      name: 'Groq (Fast / Free Tier)',
      kind: 'openai_compatible',
      endpoint: 'https://api.groq.com/openai/v1',
      apiKeyEncrypted: '',
      models: ['llama-3.3-70b-versatile', 'qwen-qwq-32b'],
      isFreeTier: true,
      enabled: false,
    },
  ];

  const defaultRule: TaskRoutingRule = {
    primaryProviderId: 'gemini-default',
    primaryModel: 'gemini-2.5-flash',
    fallbackProviderId: 'openai-default',
    fallbackModel: 'gpt-4o-mini',
    temperature: 0.2,
    maxTokens: 2048,
  };

  return {
    providers,
    routing: {
      medical_copilot: { ...defaultRule, temperature: 0.2 },
      voice_to_text: { ...defaultRule, temperature: 0.1 },
      clinical_documentation: { ...defaultRule, temperature: 0.15 },
      terminology_normalization: { ...defaultRule, temperature: 0.1 },
      clinical_report: { ...defaultRule, temperature: 0.25 },
      financial_consultant: { ...defaultRule, temperature: 0.3, maxTokens: 3000 },
    },
    updatedAt: new Date().toISOString(),
  };
}

const globalForAi = globalThis as unknown as {
  __logosAiSettingsDoc?: PersistentDocument<UnifiedAiSettings>;
};

const aiSettingsDoc: PersistentDocument<UnifiedAiSettings> =
  globalForAi.__logosAiSettingsDoc ??
  (globalForAi.__logosAiSettingsDoc = new PersistentDocument<UnifiedAiSettings>({
    ref: DOCUMENTS.aiProviderSettings,
    initial: buildDefaultSettings,
    normalize: (raw) => {
      const s = raw as Partial<UnifiedAiSettings> | null;
      if (!s || !Array.isArray(s.providers) || !s.routing) return null;
      return s as UnifiedAiSettings;
    },
  }));

/** AI settings store; load before and save after each request (see withStores). */
export const aiSettingsStore = {
  refresh: () => aiSettingsDoc.refresh(),
  flush: () => aiSettingsDoc.flush(),
};

/**
 * Built-in providers without a saved key use the key from the environment
 * (GEMINI_API_KEY / OPENAI_API_KEY / GROQ_API_KEY). A key saved from the
 * Settings screen takes precedence.
 */
function withEnvironmentKeys(settings: UnifiedAiSettings): UnifiedAiSettings {
  return {
    ...settings,
    providers: settings.providers.map((p) => {
      if (p.apiKeyEncrypted) return { ...p, keyFromEnvironment: false };
      const envKey = ENV_PROVIDER_KEYS[p.id]?.() || '';
      if (!envKey) return p;
      return { ...p, apiKeyEncrypted: encryptApiKey(envKey), enabled: true, keyFromEnvironment: true };
    }),
  };
}

/** Current AI settings. Route handlers must call aiSettingsStore.refresh() first. */
export function loadAiSettings(): UnifiedAiSettings {
  return withEnvironmentKeys(aiSettingsDoc.get());
}

export function saveAiSettings(settings: UnifiedAiSettings): UnifiedAiSettings {
  const next: UnifiedAiSettings = {
    ...settings,
    // Environment keys stay in the environment; never copy them into storage.
    providers: settings.providers.map(({ keyFromEnvironment, ...p }) =>
      keyFromEnvironment ? { ...p, apiKeyEncrypted: '' } : p
    ),
    updatedAt: new Date().toISOString(),
  };
  aiSettingsDoc.set(next);
  if (isLocalStorage()) {
    void aiSettingsDoc.flush().catch(() => undefined);
  }
  return withEnvironmentKeys(next);
}
/** Returns a safe copy for the Settings UI without any raw API keys. */
export function getSanitizedAiSettings() {
  const settings = loadAiSettings();
  return {
    updatedAt: settings.updatedAt,
    routing: settings.routing,
    providers: settings.providers.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      endpoint: p.endpoint,
      models: p.models,
      isFreeTier: Boolean(p.isFreeTier),
      enabled: p.enabled,
      hasApiKey: Boolean(p.apiKeyEncrypted),
      maskedApiKey: maskApiKey(p.apiKeyEncrypted),
    })),
  };
}

interface ProviderReply {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

const tok = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);

async function invokeSingleProvider(params: {
  provider: AiProviderConfig;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  expectJson?: boolean;
}): Promise<ProviderReply> {
  const { provider, model, systemPrompt, userPrompt, temperature, maxTokens, expectJson } = params;
  const apiKey = decryptApiKey(provider.apiKeyEncrypted);

  if (!apiKey && !provider.endpoint.includes('localhost') && !provider.endpoint.includes('127.0.0.1')) {
    throw new Error(`Provider "${provider.name}" has no API key configured.`);
  }

  // 1. Google Gemini API
  if (provider.kind === 'gemini') {
    const base = provider.endpoint.replace(/\/$/, '');
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });
    if (!res.ok) throw new Error(`Gemini error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from Gemini');
    return { text, inputTokens: tok(data?.usageMetadata?.promptTokenCount), outputTokens: tok(data?.usageMetadata?.candidatesTokenCount) };
  }

  // 2. Anthropic Claude API
  if (provider.kind === 'anthropic') {
    const base = provider.endpoint.replace(/\/$/, '');
    const res = await fetch(`${base}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    const text = data?.content?.[0]?.text;
    if (!text) throw new Error('Empty response from Anthropic');
    return { text, inputTokens: tok(data?.usage?.input_tokens), outputTokens: tok(data?.usage?.output_tokens) };
  }

  // 3. OpenAI & OpenAI-Compatible APIs (Groq, OpenRouter, DeepSeek, Ollama)
  const base = provider.endpoint.replace(/\/$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`${provider.name} error (${res.status}): ${await res.text()}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error(`Empty response from ${provider.name}`);
  return { text, inputTokens: tok(data?.usage?.prompt_tokens), outputTokens: tok(data?.usage?.completion_tokens) };
}

/**
 * Executes an AI task using the configured primary provider,
 * automatically failing over to the configured fallback provider on error.
 */
function meter(req: AiCompletionRequest, provider: AiProviderConfig, model: string, reply: ProviderReply | null, failed: boolean) {
  if (!req.feature) return;
  try {
    recordAiUsage({ feature: req.feature, providerId: provider.id, model, inputTokens: reply?.inputTokens ?? 0, outputTokens: reply?.outputTokens ?? 0, failed });
  } catch (err) {
    console.warn('[AI Router] usage metering failed:', err);
  }
}

/**
 * Runs an AI task. Metered calls (req.feature set) first reserve LOGOS Units
 * (wallet mode); only the successful call is charged, and everything is returned
 * if every provider fails. Throws UsageExhaustedError when no units are left.
 */
export async function executeAiTask(req: AiCompletionRequest): Promise<AiCompletionResult> {
  const settings = loadAiSettings();
  const rule = settings.routing[req.task];
  if (!rule) throw new Error(`No routing rule found for task: ${req.task}`);
  const maxTokens = req.maxTokensOverride ?? rule.maxTokens;
  const promptTokens = estimatePromptTokens(req.systemPrompt, req.userPrompt);

  const charge = await beginAiCharge(req.feature, promptTokens, maxTokens);
  let result: AiCompletionResult;
  try {
    result = await runProviders(req, settings, rule);
  } catch (err) {
    await charge.finish(null, { reason: 'all providers failed' });
    throw err;
  }
  const tokens = result.usageTokens && result.usageTokens > 0 ? result.usageTokens : promptTokens + estimatePromptTokens(result.text);
  await charge.finish(tokens, { task: req.task, fallback: result.usedFallback });
  return result;
}

/** True when a provider can be called: it has a key that decrypts, or it runs on this machine. */
export function providerHasKey(p: AiProviderConfig): boolean {
  if (p.endpoint.includes('localhost') || p.endpoint.includes('127.0.0.1')) return true;
  try {
    return Boolean(decryptApiKey(p.apiKeyEncrypted));
  } catch {
    return false;
  }
}

/** True when at least one enabled provider can answer. */
export function aiIsConfigured(settings: UnifiedAiSettings = loadAiSettings()): boolean {
  return settings.providers.some((p) => p.enabled && providerHasKey(p));
}

async function runProviders(req: AiCompletionRequest, settings: UnifiedAiSettings, rule: TaskRoutingRule): Promise<AiCompletionResult> {
  const temperature = req.temperatureOverride ?? rule.temperature;
  const maxTokens = req.maxTokensOverride ?? rule.maxTokens;

  // The task's primary, then its fallback, then any other enabled provider with a key (on its first
  // model), so whichever keys the clinic has set, the assistant answers. Providers without a key are skipped.
  const tries: Array<{ provider: AiProviderConfig; model: string }> = [];
  const add = (provider: AiProviderConfig | undefined, model: string | undefined) => {
    if (!provider || !model || !provider.enabled || tries.some((t) => t.provider.id === provider.id) || !providerHasKey(provider)) return;
    tries.push({ provider, model });
  };
  add(settings.providers.find((p) => p.id === rule.primaryProviderId), rule.primaryModel);
  if (rule.fallbackProviderId) add(settings.providers.find((p) => p.id === rule.fallbackProviderId), rule.fallbackModel);
  for (const p of settings.providers) add(p, p.models[0]);

  let lastError: unknown = null;
  for (const [i, { provider, model }] of tries.entries()) {
    try {
      const reply = await invokeSingleProvider({ provider, model, systemPrompt: req.systemPrompt, userPrompt: req.userPrompt, temperature, maxTokens, expectJson: req.expectJson });
      meter(req, provider, model, reply, false);
      return { text: reply.text, providerId: provider.id, providerName: provider.name, model, usedFallback: i > 0, usageTokens: reply.inputTokens + reply.outputTokens };
    } catch (err) {
      lastError = err;
      meter(req, provider, model, null, true);
      console.warn(`[AI Router] ${provider.name} failed for ${req.task}:`, err);
    }
  }

  throw new Error(
    tries.length
      ? `All AI providers failed for task "${req.task}". Last error: ${lastError instanceof Error ? lastError.message : String(lastError)}`
      : 'No AI provider has an API key configured (GEMINI_API_KEY, OPENAI_API_KEY or GROQ_API_KEY, or a key saved in Settings).'
  );
}
