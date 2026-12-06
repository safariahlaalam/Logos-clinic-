// src/app/api/ai-scribe/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { executeAiTask } from '@/lib/ai-provider-router';
import {
  IRAQI_CLINICAL_GLOSSARY,
  deidentifyClinicalContext,
} from '@/lib/arabic-normalizer';
import { SpecialtyId } from '@/types/logos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface StructuredScribePayload {
  chiefComplaint: string;
  historyOfPresentIllness: string;
  examinationFindings: string;
  specialClinicalNotes: string;
  diagnosis: string;
  clinicalAdvice: string;
  allergiesMentioned: string[];
  uncertainTermsToReview: Array<{
    spokenPhrase: string;
    reason: string;
    section: string;
  }>;
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    rr?: string;
    rbs?: string;
    weight?: string;
  };
  prescriptions: Array<{
    drugName: string;
    genericName?: string;
    dosage: string;
    route: string;
    frequency: string;
    duration: string;
    instructions?: string;
    requiresConfirmation?: boolean;
  }>;
  diagnostics: Array<{
    type: 'lab' | 'radiology' | 'histopathology' | 'procedure' | 'other';
    name: string;
    urgency: 'routine' | 'urgent';
    indication?: string;
  }>;
  referralLetter?: {
    referredToSpecialty?: string;
    reasonForReferral?: string;
    clinicalSummary?: string;
    urgency?: 'routine' | 'urgent' | 'emergency';
  };
}

function extractCleanJson<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

function buildSafeOfflineFallback(transcript: string): StructuredScribePayload {
  const firstSentence =
    transcript.split(/[.،\n]/)[0]?.trim() || transcript.slice(0, 120);

  return {
    chiefComplaint: firstSentence,
    historyOfPresentIllness: transcript,
    examinationFindings: '',
    specialClinicalNotes: '',
    diagnosis: '',
    clinicalAdvice: '',
    allergiesMentioned: [],
    uncertainTermsToReview: [
      {
        spokenPhrase: 'Offline fallback mode',
        reason: 'AI provider unavailable — raw dictation preserved untouched for manual review.',
        section: 'history',
      },
    ],
    prescriptions: [],
    diagnostics: [],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const transcript = String(body?.transcript || '').trim();
    const outputLanguage: 'en' | 'ar' | 'mixed' = body?.outputLanguage || 'mixed';
    const specialtyId = (body?.specialtyId || 'internal_medicine') as SpecialtyId;
    const requestedSections = body?.requestedSections || {};
    const specialty = getSpecialtyConfig(specialtyId);
    const safePatient = deidentifyClinicalContext(body?.patient || {});
    const currentVitals = body?.currentVitals || {};

    if (!transcript) {
      return NextResponse.json(
        { ok: false, error: 'النص الصوتي فارغ.' },
        { status: 400 }
      );
    }

    const glossaryLines = IRAQI_CLINICAL_GLOSSARY.map(
      (g) => `- "${g.colloquial}" -> ${g.formalAr} / ${g.formalEn}`
    ).join('\n');

    const systemPrompt = `You are a clinical medical scribe for LOGOS Clinic (${specialty.nameEn} / ${specialty.nameAr}) in Iraq.
Convert Iraqi Arabic colloquial clinical speech (mixed with English medical terms) into structured clinical sections.

Iraqi Dialect Normalization Reference:
${glossaryLines}

ABSOLUTE CLINICAL SAFETY RULES:
1. NEVER fabricate findings, diagnoses, allergies, or medications that were not explicitly spoken.
2. NEVER silently modify or guess medication names, dosages, routes, or frequencies. If any drug name, dose, route, or frequency is missing, unclear, or acoustically ambiguous, leave that field blank or literal as spoken, set "requiresConfirmation": true, and add an entry to "uncertainTermsToReview".
3. Respect requestedSections flags if provided: ${JSON.stringify(requestedSections)}.
4. Target documentation style: ${
      outputLanguage === 'en'
        ? 'Professional English medical terminology'
        : outputLanguage === 'ar'
          ? 'Formal Modern Standard Arabic medical terminology (keep drug/lab names in standard English)'
          : 'Standard clinical English for diagnoses/medications/investigations and concise Arabic or English notes'
    }.

Return ONLY valid JSON matching this exact schema:
{
  "chiefComplaint": "string",
  "historyOfPresentIllness": "string",
  "examinationFindings": "string",
  "specialClinicalNotes": "string",
  "diagnosis": "string",
  "clinicalAdvice": "string",
  "allergiesMentioned": ["string"],
  "uncertainTermsToReview": [{ "spokenPhrase": "string", "reason": "string", "section": "string" }],
  "vitalSigns": { "bp": "", "hr": "", "temp": "", "spo2": "", "rr": "", "rbs": "", "weight": "" },
  "prescriptions": [{ "drugName": "", "genericName": "", "dosage": "", "route": "", "frequency": "", "duration": "", "instructions": "", "requiresConfirmation": true }],
  "diagnostics": [{ "type": "lab|radiology|histopathology|procedure|other", "name": "", "urgency": "routine|urgent", "indication": "" }],
  "referralLetter": { "referredToSpecialty": "", "reasonForReferral": "", "clinicalSummary": "", "urgency": "routine|urgent|emergency" }
}`;

    const userPrompt = `Specialty: ${specialty.nameEn} (${specialty.nameAr})
De-identified Patient Context: ${JSON.stringify(safePatient)}
Current Vitals: ${JSON.stringify(currentVitals)}
Dictated Transcript:
${transcript}`;

    let report: StructuredScribePayload;
    let mode: 'ai_cloud' | 'offline_safe' = 'ai_cloud';
    let providerUsed = '';

    try {
      const result = await executeAiTask({
        task: 'clinical_documentation',
        systemPrompt,
        userPrompt,
        expectJson: true,
      });
      report = extractCleanJson<StructuredScribePayload>(result.text);
      providerUsed = `${result.providerName} (${result.model})${
        result.usedFallback ? ' [fallback]' : ''
      }`;
    } catch (aiErr) {
      console.warn('[AI-Scribe Safe Fallback]:', aiErr);
      report = buildSafeOfflineFallback(transcript);
      mode = 'offline_safe';
    }

    return NextResponse.json({
      ok: true,
      mode,
      providerUsed,
      report: {
        ...report,
        specialClinicalNotes: report.specialClinicalNotes || '',
        allergiesMentioned: Array.isArray(report.allergiesMentioned)
          ? report.allergiesMentioned
          : [],
        uncertainTermsToReview: Array.isArray(report.uncertainTermsToReview)
          ? report.uncertainTermsToReview
          : [],
        prescriptions: Array.isArray(report.prescriptions)
          ? report.prescriptions.map((p) => ({
              ...p,
              route: p.route || '',
              requiresConfirmation: true,
            }))
          : [],
        diagnostics: Array.isArray(report.diagnostics) ? report.diagnostics : [],
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Scribe error' },
      { status: 500 }
    );
  }
}
