import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { executeAiTask } from '@/lib/ai-provider-router';
import { SpecialtyId } from '@/types/logos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type AutocompleteField =
  | 'history'
  | 'examination'
  | 'special_procedure'
  | 'radiology_request'
  | 'radiology_report'
  | 'lab_request'
  | 'lab_report'
  | 'histopathology_request'
  | 'histopathology_report'
  | 'diagnosis'
  | 'prescription';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const prefix = String(body?.prefix || '').trim();
    const field = (body?.field || 'history') as AutocompleteField;
    const specialtyId = (body?.specialtyId || 'internal_medicine') as SpecialtyId;
    const clinicalContext = body?.clinicalContext || {};

    if (prefix.length < 2) {
      return NextResponse.json({ ok: true, suggestions: [] });
    }

    const specialty = getSpecialtyConfig(specialtyId);

    const systemPrompt = `You are a high-precision clinical autocomplete engine for ${specialty.nameEn} (${specialty.nameAr}) in Iraq.
Given a 2+ character prefix typed by the physician inside the "${field}" stage and the patient's current clinical context, return 5 concise, medically accurate completions.
Rules:
- Match the physician's language (English medical terminology, Iraqi/Arabic clinical phrases, or standard medical abbreviations).
- For *_request fields: return exact orderable test, imaging, or histopathology request names.
- For *_report fields: return crisp structured report finding snippets.
- For prescription: return standard drug name + strength + regimen (e.g., "Amoxicillin/Clavulanate 1g Tab — 1x2 PC for 7 days").
- Respect recorded drug allergies in clinicalContext and never suggest contraindicated drugs.
Return ONLY valid JSON: { "suggestions": ["string", "..."] }`;

    const userPrompt = `Field: ${field}
Typed prefix: "${prefix}"
Clinical Context: ${JSON.stringify(clinicalContext)}`;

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

    const parsed = JSON.parse(cleaned) as { suggestions?: string[] };

    return NextResponse.json({
      ok: true,
      providerUsed: `${result.providerName} (${result.model})`,
      suggestions: Array.isArray(parsed.suggestions)
        ? parsed.suggestions.slice(0, 6)
        : [],
    });
  } catch (err) {
    return NextResponse.json({
      ok: true,
      fallback: true,
      suggestions: [],
      warning: err instanceof Error ? err.message : 'Autocomplete fallback',
    });
  }
}
