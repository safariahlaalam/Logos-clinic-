import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { executeAiTask } from '@/lib/ai-provider-router';
import { SpecialtyId } from '@/types/logos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface StructuredScribePayload {
  chiefComplaint: string;
  historyOfPresentIllness: string;
  examinationFindings: string;
  diagnosis: string;
  clinicalAdvice: string;
  allergiesMentioned: string[];
  uncertainTermsToReview: string[];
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
    frequency: string;
    duration: string;
    instructions?: string;
  }>;
  diagnostics: Array<{
    type: 'lab' | 'radiology' | 'histopathology' | 'procedure' | 'other';
    name: string;
    urgency: 'routine' | 'urgent';
  }>;
}

function extractCleanJson<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Safe fallback: preserves the physician's raw dictation WITHOUT inventing
 * medications, doses, or diagnoses that were not spoken.
 */
function buildSafeOfflineFallback(transcript: string): StructuredScribePayload {
  const firstSentence =
    transcript.split(/[.،\n]/)[0]?.trim() || transcript.slice(0, 120);

  return {
    chiefComplaint: firstSentence,
    historyOfPresentIllness: transcript,
    examinationFindings: '',
    diagnosis: '',
    clinicalAdvice: '',
    allergiesMentioned: [],
    uncertainTermsToReview: [
      'AI provider offline — raw dictation preserved for manual review.',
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
    const specialty = getSpecialtyConfig(specialtyId);
    const patient = body?.patient || {};
    const currentVitals = body?.currentVitals || {};

    if (!transcript) {
      return NextResponse.json(
        { ok: false, error: 'النص الصوتي فارغ.' },
        { status: 400 }
      );
    }

    const systemPrompt = `You are a senior Iraqi clinical medical scribe for LOGOS Clinic (${specialty.nameEn} / ${specialty.nameAr}).
You deeply understand natural Iraqi Arabic dialect mixed with English medical terminology.
Examples of Iraqi dialect clinical normalization:
- "لعبان نفس" -> Nausea
- "دگة قلب / خفقان" -> Palpitations
- "گحة / كحة ببلغم" -> Productive cough
- "ضيق نفس / اختناق" -> Dyspnea / Shortness of breath
- "مغص / ألم ببطنه" -> Abdominal pain / colic
- "حرارة / سخونة" -> Fever
- "حباية / كبسولة / شراب / إبرة" -> Tablet / Capsule / Syrup / Injection
- "مرتين باليوم / 1x2 / قبل الأكل / بعد الأكل" -> BID / AC / PC

STRICT SAFETY RULES:
1. NEVER invent medications, doses, allergies, or exam findings that were NOT stated in the transcript.
2. Preserve exact drug names, dosages, frequencies, and durations. Standardize drug names to standard English generic/brand spelling.
3. If a drug dose or term sounds ambiguous, list it inside "uncertainTermsToReview" so the physician verifies it before printing.
4. Target documentation style: ${
      outputLanguage === 'en'
        ? 'Standard English medical terminology'
        : outputLanguage === 'ar'
          ? 'Formal Modern Standard Arabic medical terminology (English drug/lab names)'
          : 'Professional clinical English for diagnoses/meds/labs and clear Arabic/English notes'
    }.

Return ONLY valid JSON matching this schema:
{
  "chiefComplaint": "string",
  "historyOfPresentIllness": "string",
  "examinationFindings": "string",
  "diagnosis": "string",
  "clinicalAdvice": "string",
  "allergiesMentioned": ["string"],
  "uncertainTermsToReview": ["string"],
  "vitalSigns": { "bp": "", "hr": "", "temp": "", "spo2": "", "rr": "", "rbs": "", "weight": "" },
  "prescriptions": [{ "drugName": "", "genericName": "", "dosage": "", "frequency": "", "duration": "", "instructions": "" }],
  "diagnostics": [{ "type": "lab|radiology|histopathology|procedure|other", "name": "", "urgency": "routine|urgent" }]
}`;

    const userPrompt = `Specialty: ${specialty.nameEn} (${specialty.nameAr})
Patient Context: ${JSON.stringify(patient)}
Current Vitals: ${JSON.stringify(currentVitals)}
Spoken Iraqi Arabic / Medical Transcript:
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
      providerUsed = `${result.providerName} (${result.model})${result.usedFallback ? ' [fallback]' : ''}`;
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
        allergiesMentioned: report.allergiesMentioned || [],
        uncertainTermsToReview: report.uncertainTermsToReview || [],
        prescriptions: report.prescriptions || [],
        diagnostics: report.diagnostics || [],
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Scribe error' },
      { status: 500 }
    );
  }
}
