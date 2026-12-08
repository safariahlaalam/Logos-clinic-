// src/app/api/ai-autocomplete/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { executeAiTask } from '@/lib/ai-provider-router';
import { UsageExhaustedError, type UsageDenial } from '@/lib/wallet/usage-gate';

import { checkFeature } from '@/lib/subscription/entitlements';
import { subscriptionStateStore as __subStore } from '@/lib/subscription/usage-store';
import { superAdminStore as __adminStore } from '@/lib/super-admin-store';
import {
  deidentifyClinicalContext,
  normalizeMedicalText,
} from '@/lib/arabic-normalizer';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { aiUseAllowed } from '@/lib/clinic-profile';
import { TypeaheadField } from '@/lib/medical-typeahead-index';
import { hasClinicPermission } from '@/lib/rbac';
import { SpecialtyId } from '@/types/logos';
import { withStores } from '@/lib/persistence/with-stores';
import { aiSettingsStore as __aiStore } from '@/lib/ai-provider-router';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_PREFIX_CHARS = 500;

const FIELD_INSTRUCTIONS: Record<TypeaheadField, string> = {
  hx: 'Return concise patient history / symptom phrases (duration, onset, associated symptoms).',
  examination: 'Return crisp physical examination findings (positive or pertinent negative).',
  special: 'Return clinical indications, patient preparation instructions, or external service notes.',
  lab_request: 'Return exact orderable laboratory test names only.',
  radiology_request: 'Return imaging modality + anatomical region + contrast specification.',
  histopathology_request: 'Return specimen type + histopathology/cytology/IHC request.',
  procedure_request: 'Return standardized clinical or minor surgical procedure names.',
  diagnosis: 'Return standardized diagnoses with ICD-10 code in badge where applicable.',
  medication: 'Return standard generic/brand drug name + strength + dosage form available in Iraq.',
  dosage: 'Return standard single-dose strengths/units only.',
  frequency: 'Return standard clinical dosing frequencies (OD, BID, TID, QID, PRN) with Arabic equivalent.',
  route: 'Return standard medication administration routes (PO, IV, IM, SC, Topical, Inhaled).',
  duration: 'Return typical therapy durations (e.g., 5 days, 7 days, 14 days, 30 days).',
  referral_specialty: 'Return medical specialty names for referral.',
  referral_reason: 'Return concise clinical reasons for specialist referral.',
  report: 'Return formal medical report statements in Arabic or English matching prefix.',
};

function isValidTypeaheadField(value: unknown): value is TypeaheadField {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(FIELD_INSTRUCTIONS, value)
  );
}

function scrubPrefixPii(text: string): string {
  return text
    .replace(/(?:\+?964|00964|0)?[\s-]?7[3-9]\d[\s-]?\d{3}[\s-]?\d{4}/g, '[REDACTED_PHONE]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b\d{10,15}\b/g, '[REDACTED_ID]');
}

function parseJsonSafely<T>(raw: string): T | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

async function handlePOST(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: authentication required.' },
      { status: 401 }
    );
  }

  const lanSnap = (await lanSyncStore.refresh());
  if (
    !hasClinicPermission(
      session.role,
      'read_clinical_records',
      lanSnap.accessPolicy
    )
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Forbidden: clinical autocomplete requires authorized clinical access.',
      },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const rawPrefix = String(body.prefix || '')
      .trim()
      .slice(0, MAX_PREFIX_CHARS);
    const prefix = scrubPrefixPii(rawPrefix);
    const field: TypeaheadField = isValidTypeaheadField(body.field)
      ? body.field
      : 'hx';
    const specialtyId = (body.specialtyId || 'internal_medicine') as SpecialtyId;

    const rawContext =
      body.clinicalContext &&
      typeof body.clinicalContext === 'object' &&
      !Array.isArray(body.clinicalContext)
        ? (body.clinicalContext as Record<string, unknown>)
        : {};
    const safeContext = deidentifyClinicalContext(rawContext);

    // Nearest matches the client already found in its offline library; the AI re-ranks them.
    const candidates: string[] = Array.isArray(body.candidates)
      ? (body.candidates as unknown[])
          .filter((c): c is string => typeof c === 'string')
          .map((c) => c.trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 20)
      : [];

    if (normalizeMedicalText(prefix).length < 2) {
      return NextResponse.json({ ok: true, suggestions: [] });
    }

    const specialty = getSpecialtyConfig(specialtyId);
    const fieldRule = FIELD_INSTRUCTIONS[field];

    const systemPrompt = `You are a fast, field-isolated clinical typeahead engine for LOGOS Clinic (${specialty.nameEn} / ${specialty.nameAr}) in Iraq.
Target field: "${field}".
Field rule: ${fieldRule}
Strict rules:
1. Match the physician's language (Arabic or English).
2. Return 5 concise completions strictly scoped to "${field}" — NEVER mix unrelated categories.
3. Respect documented patient allergies in clinicalContext and NEVER suggest contraindicated drugs.
4. Keep responses compact for low latency (< 400 ms).
5. When a candidate list is given, it comes from the clinic's offline terminology library. Pick the candidates that best fit what the physician is typing (the prefix may contain typos or Iraqi Arabic), best first, and copy their text EXACTLY. Add your own wording only if no candidate fits.
Return ONLY valid JSON:
{ "suggestions": [{ "text": "string", "secondaryText": "string", "badge": "string" }] }`;

    const candidateBlock = candidates.length
      ? `Candidates:\n${candidates.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n`
      : '';
    const userPrompt = `Prefix: "${prefix}"
${candidateBlock}De-identified Context: ${JSON.stringify(safeContext)}`;

    // The clinic's own AI switch: like a quota denial, the offline library keeps answering.
    const clinicGate = aiUseAllowed(lanSnap.aiPreferences, session.role, 'ai_autotyping');
    if (!clinicGate.ok) {
      return NextResponse.json({ ok: true, suggestions: [], aiUnavailable: clinicGate.code, aiUnavailableReason: clinicGate.messageEn });
    }

    // Plan + monthly quota (server-side). Without AI the client's offline library still answers.
    const denied = checkFeature('ai_autotyping');
    if (denied) {
      return NextResponse.json({ ok: true, suggestions: [], aiUnavailable: denied.code, aiUnavailableReason: denied.error });
    }

    const result = await executeAiTask({
      task: 'clinical_documentation',
      feature: 'ai_autotyping',
      systemPrompt,
      userPrompt,
      expectJson: true,
    });

    const parsed = parseJsonSafely<{
      suggestions?: Array<
        string | { text?: string; secondaryText?: string; badge?: string }
      >;
    }>(result.text);

    if (!parsed || !Array.isArray(parsed.suggestions)) {
      return NextResponse.json({
        ok: true,
        fallback: true,
        providerUsed: 'LOGOS AI',
        suggestions: [],
      });
    }

    const normalizedList = parsed.suggestions
      .slice(0, 6)
      .map((item, idx) => {
        if (typeof item === 'string') {
          return {
            id: `ai-${field}-${idx}`,
            text: item.trim(),
            field,
            source: 'ai' as const,
            score: 80 - idx,
          };
        }
        return {
          id: `ai-${field}-${idx}`,
          text: String(item?.text || '').trim(),
          secondaryText: item?.secondaryText
            ? String(item.secondaryText).trim()
            : undefined,
          badge: item?.badge ? String(item.badge).trim() : 'AI',
          field,
          source: 'ai' as const,
          score: 80 - idx,
        };
      })
      .filter((s) => s.text.length > 0);

    return NextResponse.json({
      ok: true,
      providerUsed: 'LOGOS AI',
      suggestions: normalizedList,
    });
  } catch (err) {
    // No units left: say so; the offline suggestion library keeps working on the client.
    if (err instanceof UsageExhaustedError) {
      return NextResponse.json({ ok: true, suggestions: [], aiUnavailable: err.denial.code, aiUnavailableReason: err.denial.error });
    }
    return NextResponse.json({
      ok: true,
      fallback: true,
      suggestions: [],
      warning:
        err instanceof Error ? err.message : 'Server autocomplete fallback',
    });
  }
}

// Load stores before each request and save them before responding (Vercel-safe).
export async function POST(req: NextRequest) {
  return withStores([__aiStore, __subStore, __adminStore], () => handlePOST(req));
}
