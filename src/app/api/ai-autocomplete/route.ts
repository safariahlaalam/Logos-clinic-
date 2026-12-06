// src/app/api/ai-autocomplete/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { executeAiTask } from '@/lib/ai-provider-router';
import {
  deidentifyClinicalContext,
  normalizeMedicalText,
} from '@/lib/arabic-normalizer';
import { TypeaheadField } from '@/lib/medical-typeahead-index';
import { SpecialtyId } from '@/types/logos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

export async function POST(req: NextRequest) {
  try {
    import { getServerLanSession } from '@/lib/lan-auth';

export async function POST(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || !session.role || session.role === 'guest') {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    // ... بقية الكود كما هو
    const body = await req.json();
    const prefix = String(body?.prefix || '').trim();
    const field = (body?.field || 'hx') as TypeaheadField;
    const specialtyId = (body?.specialtyId || 'internal_medicine') as SpecialtyId;
    const safeContext = deidentifyClinicalContext(body?.clinicalContext || {});

    if (normalizeMedicalText(prefix).length < 2) {
      return NextResponse.json({ ok: true, suggestions: [] });
    }

    const specialty = getSpecialtyConfig(specialtyId);
    const fieldRule = FIELD_INSTRUCTIONS[field] || FIELD_INSTRUCTIONS.hx;

    const systemPrompt = `You are a fast, field-isolated clinical typeahead engine for LOGOS Clinic (${specialty.nameEn} / ${specialty.nameAr}) in Iraq.
Target field: "${field}".
Field rule: ${fieldRule}
Strict rules:
1. Match the physician's language (Arabic or English).
2. Return 5 concise completions strictly scoped to "${field}" — NEVER mix unrelated categories.
3. Respect documented patient allergies in clinicalContext and NEVER suggest contraindicated drugs.
4. Keep responses compact for low latency (< 400 ms).
Return ONLY valid JSON:
{ "suggestions": [{ "text": "string", "secondaryText": "string", "badge": "string" }] }`;

    const userPrompt = `Prefix: "${prefix}"
De-identified Context: ${JSON.stringify(safeContext)}`;

    const result = await executeAiTask({
      task: 'clinical_documentation',
      systemPrompt,
      userPrompt,
      expectJson: true,
    });

    const cleaned = result.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned) as {
      suggestions?: Array<string | { text?: string; secondaryText?: string; badge?: string }>;
    };

    const normalizedList = (Array.isArray(parsed.suggestions) ? parsed.suggestions : [])
      .slice(0, 6)
      .map((item, idx) => {
        if (typeof item === 'string') {
          return {
            id: `ai-${field}-${idx}`,
            text: item,
            field,
            source: 'ai' as const,
            score: 80 - idx,
          };
        }
        return {
          id: `ai-${field}-${idx}`,
          text: String(item.text || '').trim(),
          secondaryText: item.secondaryText ? String(item.secondaryText) : undefined,
          badge: item.badge ? String(item.badge) : 'AI',
          field,
          source: 'ai' as const,
          score: 80 - idx,
        };
      })
      .filter((s) => s.text.length > 0);

    return NextResponse.json({
      ok: true,
      providerUsed: `${result.providerName} (${result.model})`,
      suggestions: normalizedList,
    });
  } catch (err) {
    return NextResponse.json({
      ok: true,
      fallback: true,
      suggestions: [],
      warning: err instanceof Error ? err.message : 'Server autocomplete fallback',
    });
  }
}
