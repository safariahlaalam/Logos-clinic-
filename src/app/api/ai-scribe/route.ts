import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { SpecialtyId } from '@/types/logos';

function extractCleanJson<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

async function callAiModel(systemPrompt: string, userPrompt: string): Promise<string> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (geminiKey) {
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const res = await fetch(
      `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){model}:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API Error (${res.status}): ${errText}`);
    }

    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from Gemini API');
    return text;
  }

  if (openaiKey) {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    const res = await fetch('[https://api.openai.com/v1/chat/completions](https://api.openai.com/v1/chat/completions)', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API Error (${res.status}): ${errText}`);
    }

    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty response from OpenAI API');
    return text;
  }

  throw new Error('Missing AI API key (GEMINI_API_KEY or OPENAI_API_KEY).');
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const transcript: string = (body?.transcript || '').trim();
    const specialtyId: SpecialtyId = body?.specialtyId || 'internal_medicine';
    const specialty = getSpecialtyConfig(specialtyId);
    const patient = body?.patient || {};
    const currentVitals = body?.currentVitals || {};

    if (!transcript) {
      return NextResponse.json(
        { ok: false, error: 'النص السريري فارغ.' },
        { status: 400 }
      );
    }

    const systemPrompt = `You are an expert clinical medical scribe for LOGOS Clinic (${specialty.nameEn} / ${specialty.nameAr}).
Convert the doctor's spoken or written consultation notes (which may mix Iraqi/Arabic dialect and English medical terms) into a clean, accurate, structured clinical record.
Keep medication names, dosages, and lab/imaging order names accurate in English, while preserving clear clinical descriptions.
Return ONLY valid JSON matching this exact schema:
{
  "chiefComplaint": "string",
  "historyOfPresentIllness": "string",
  "examinationFindings": "string",
  "diagnosis": "string",
  "clinicalAdvice": "string",
  "vitalSigns": {
    "bp": "string",
    "hr": "string",
    "temp": "string",
    "spo2": "string",
    "rr": "string",
    "rbs": "string",
    "weight": "string"
  },
  "prescriptions": [
    {
      "drugName": "string",
      "genericName": "string",
      "dosage": "string",
      "frequency": "string",
      "duration": "string",
      "instructions": "string"
    }
  ],
  "diagnostics": [
    {
      "type": "lab",
      "name": "string",
      "urgency": "routine"
    }
  ]
}`;

    const userPrompt = `Specialty: ${specialty.nameEn} (${specialty.nameAr})
Patient Info: ${JSON.stringify(patient)}
Current Vitals: ${JSON.stringify(currentVitals)}
Consultation Transcript:
${transcript}`;

    const raw = await callAiModel(systemPrompt, userPrompt);
    const report = extractCleanJson(raw);

    return NextResponse.json({
      ok: true,
      report,
      data: report,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Unexpected error in /api/ai-scribe';
    console.error('[AI-Scribe Error]:', message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
