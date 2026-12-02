import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { SpecialtyId } from '@/types/logos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ParsedScribePayload {
  chiefComplaint: string;
  historyOfPresentIllness: string;
  examinationFindings: string;
  diagnosis: string;
  clinicalAdvice: string;
  suggestedMedications: {
    drugName: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
  }[];
  suggestedDiagnostics: {
    type: 'lab' | 'radiology' | 'pathology';
    name: string;
    urgency: 'routine' | 'urgent';
  }[];
}

function deterministicClinicalStructurer(
  transcript: string,
  specialtyId: SpecialtyId
): ParsedScribePayload {
  const spec = getSpecialtyConfig(specialtyId);
  const clean = transcript.trim();
  const sentences = clean
    .split(/[.،\n؛]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chiefComplaint =
    sentences[0] || spec.chiefComplaintsTemplates[0] || clean.slice(0, 140);

  const historyOfPresentIllness =
    sentences.length > 1
      ? sentences.slice(0, 3).join('. ') + '.'
      : `${clean} — تم توثيق القصة المرضية عبر المساعد السريري الذكي.`;

  const examinationFindings =
    spec.examinationTemplates[0] ||
    'Conscious, alert, oriented, hemodynamically stable. Focused specialty examination documented.';

  const lower = clean.toLowerCase();
  const matchedDiagnosis =
    spec.diagnosesTemplates.find((d) => {
      const tokens = d.toLowerCase().split(/[\s—\-()/]+/);
      return tokens.some((t) => t.length >= 4 && lower.includes(t));
    }) ||
    spec.diagnosesTemplates[0] ||
    'Clinical Evaluation & Follow-up';

  const matchedMeds = spec.commonMedications
    .filter((m) => {
      const drugTokens = `${m.drugName} ${m.genericName || ''}`.toLowerCase();
      return lower.split(/\s+/).some((w) => w.length >= 4 && drugTokens.includes(w));
    })
    .slice(0, 3);

  const finalMeds = (
    matchedMeds.length > 0 ? matchedMeds : spec.commonMedications.slice(0, 2)
  ).map((m) => ({
    drugName: m.drugName,
    dosage: m.dosage,
    frequency: m.frequency,
    duration: m.duration,
    instructions: m.instructions,
  }));

  const finalDiagnostics = spec.commonDiagnostics.slice(0, 2).map((d) => ({
    type: d.type,
    name: d.name,
    urgency: d.urgency || 'routine',
  }));

  return {
    chiefComplaint,
    historyOfPresentIllness,
    examinationFindings,
    diagnosis: matchedDiagnosis,
    clinicalAdvice:
      spec.clinicalAdviceTemplates[0] ||
      'الالتزام بالخطة العلاجية الموصوفة والمراجعة في الموعد المحدد.',
    suggestedMedications: finalMeds,
    suggestedDiagnostics: finalDiagnostics,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const transcript = String(body?.transcript || '').trim();
    const specialtyId = (body?.specialtyId as SpecialtyId) || 'internal_medicine';

    if (!transcript) {
      return NextResponse.json(
        { ok: false, error: 'النص الصوتي أو السريري فارغ.' },
        { status: 400 }
      );
    }

    const openAiKey = process.env.OPENAI_API_KEY?.trim();
    if (openAiKey) {
      try {
        const spec = getSpecialtyConfig(specialtyId);
        const prompt = `You are a senior clinical documentation scribe for ${spec.nameEn} (${spec.nameAr}).
Convert the clinician's dictation into structured JSON with keys:
chiefComplaint, historyOfPresentIllness, examinationFindings, diagnosis, clinicalAdvice,
suggestedMedications (array of {drugName, dosage, frequency, duration, instructions}),
suggestedDiagnostics (array of {type: "lab"|"radiology"|"pathology", name, urgency: "routine"|"urgent"}).
Dictation: """${transcript}"""`;

        const aiRes = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${openAiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.2,
          }),
        });

        if (aiRes.ok) {
          const completion = await aiRes.json();
          const content = completion?.choices?.[0]?.message?.content;
          if (content) {
            const parsed = JSON.parse(content) as ParsedScribePayload;
            return NextResponse.json({
              ok: true,
              engine: 'openai_structured',
              data: parsed,
            });
          }
        }
      } catch {
        // Fallback to deterministic clinical structurer below
      }
    }

    const structured = deterministicClinicalStructurer(transcript, specialtyId);
    return NextResponse.json({
      ok: true,
      engine: 'logos_clinical_parser',
      data: structured,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'تعذر تحليل النص السريري.' },
      { status: 500 }
    );
  }
}
