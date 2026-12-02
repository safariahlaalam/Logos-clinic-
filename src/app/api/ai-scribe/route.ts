import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/config/specialties';

export interface ScribeMedicationItem {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export interface ParsedScribePayload {
  chiefComplaint: string;
  symptoms: string[];
  history: string;
  examination: string;
  diagnosis: string;
  medications: ScribeMedicationItem[];
  labs: string[];
  notes: string;
}

export interface VoiceFullReportResult {
  chiefComplaint: string;
  historyOfPresentIllness: string;
  vitalSigns: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    rr?: string;
  };
  physicalExam: string;
  differentialDiagnosis: string[];
  primaryDiagnosis: string;
  treatmentPlan: string;
  prescriptions: ScribeMedicationItem[];
  labOrders: string[];
  followUp: string;
  fullNarrativeReport: string;
}

function extractCleanJson<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

async function callLlmProvider(systemPrompt: string, userPrompt: string): Promise<string> {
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
    const transcript: string = (body?.transcript || body?.text || '').trim();
    const mode: string = body?.mode || 'standard';
    const specialty = getSpecialtyConfig(body?.specialty);
    const patientInfo = body?.patientInfo || {};

    if (!transcript) {
      return NextResponse.json(
        { error: 'النص الصوتي أو السريري فارغ. يرجى تسجيل أو إدخال تفاصيل الفحص.' },
        { status: 400 }
      );
    }

    if (mode === 'voice_full_report') {
      const systemPrompt = `You are an expert clinical medical scribe for LOGOS Clinic (${specialty.nameEn} / ${specialty.nameAr}).
Specialty clinical guidance: ${specialty.aiSystemPromptHint}
Convert the clinician's spoken consultation transcript (which may mix Arabic, Iraqi dialect, and English medical terms) into a comprehensive, structured medical report.
Keep medical drug names, lab tests, and clinical diagnoses accurate in English while preserving clear Arabic or bilingual clinical narratives as appropriate for an Iraqi/Arab clinic record.
Return ONLY valid JSON matching this exact schema:
{
  "chiefComplaint": "string",
  "historyOfPresentIllness": "string",
  "vitalSigns": { "bp": "string", "hr": "string", "temp": "string", "spo2": "string", "rr": "string" },
  "physicalExam": "string",
  "differentialDiagnosis": ["string"],
  "primaryDiagnosis": "string",
  "treatmentPlan": "string",
  "prescriptions": [{ "name": "string", "dosage": "string", "frequency": "string", "duration": "string", "instructions": "string" }],
  "labOrders": ["string"],
  "followUp": "string",
  "fullNarrativeReport": "string"
}`;

      const userPrompt = `Patient Context: ${JSON.stringify(patientInfo)}\nSpecialty: ${specialty.nameEn}\nConsultation Transcript:\n${transcript}`;
      const rawOutput = await callLlmProvider(systemPrompt, userPrompt);
      const report = extractCleanJson<VoiceFullReportResult>(rawOutput);

      return NextResponse.json({
        success: true,
        mode: 'voice_full_report',
        report,
      });
    }

    // الوضع القياسي الافتراضي (ParsedScribePayload)
    const standardSystemPrompt = `You are an expert medical scribe for LOGOS Clinic (${specialty.nameEn}).
Specialty clinical guidance: ${specialty.aiSystemPromptHint}
Extract structured clinical fields from the transcript (Arabic/English mixed).
Return ONLY valid JSON matching this exact schema:
{
  "chiefComplaint": "string",
  "symptoms": ["string"],
  "history": "string",
  "examination": "string",
  "diagnosis": "string",
  "medications": [{ "name": "string", "dosage": "string", "frequency": "string", "duration": "string", "instructions": "string" }],
  "labs": ["string"],
  "notes": "string"
}`;

    const rawOutput = await callLlmProvider(
      standardSystemPrompt,
      `Specialty: ${specialty.nameEn}\nTranscript:\n${transcript}`
    );
    const data = extractCleanJson<ParsedScribePayload>(rawOutput);

    return NextResponse.json({
      success: true,
      mode: 'standard',
      data,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unexpected server error in /api/ai-scribe';
    console.error('[AI-Scribe Error]:', message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
