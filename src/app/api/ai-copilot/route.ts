import { NextRequest, NextResponse } from 'next/server';

interface VoiceScribePayload {
  mode?: string;
  transcript?: string;
  message?: string;
  prompt?: string;
  specialtyId?: string;
  specialtyName?: string;
  lang?: 'ar' | 'en';
  patient?: {
    fullName?: string;
    age?: number;
    gender?: string;
    allergies?: string[];
    chronicDiseases?: string[];
    currentMedications?: string[];
  };
  currentVitals?: Record<string, string>;
}

interface StructuredClinicalReport {
  chiefComplaint: string;
  historyOfPresentIllness: string;
  examinationFindings: string;
  diagnosis: string;
  clinicalAdvice: string;
  vitalSigns: Record<string, string>;
  prescriptions: Array<{
    drugName: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>;
  diagnostics: Array<{
    type: 'lab' | 'imaging';
    name: string;
    urgency: 'routine' | 'urgent';
  }>;
}

/**
 * محلل سريري ذكي محلي يعمل تلقائياً في حال عدم وجود GEMINI_API_KEY
 */
function buildLocalStructuredReport(
  transcript: string,
  currentVitals: Record<string, string> = {}
): StructuredClinicalReport {
  const clean = transcript.trim();
  const vitals: Record<string, string> = { ...currentVitals };

  const bpMatch = clean.match(/\b(\d{2,3}\s*\/\s*\d{2,3})\b/);
  if (bpMatch) vitals.bp = bpMatch[1].replace(/\s+/g, '');

  const hrMatch = clean.match(/(?:نبض|pulse|hr)\s*[:\-]?\s*(\d{2,3})/i);
  if (hrMatch) vitals.hr = hrMatch[1];

  const spo2Match = clean.match(/(?:أكسجين|اوكسجين|spo2|o2)\s*[:\-]?\s*(\d{2,3})/i);
  if (spo2Match) vitals.spo2 = spo2Match[1];

  const tempMatch = clean.match(/(?:حرارة|temp)\s*[:\-]?\s*(\d{2}(?:\.\d)?)/i);
  if (tempMatch) vitals.temp = tempMatch[1];

  const sentences = clean
    .split(/[.،\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chiefComplaint = sentences[0] || clean;
  const historyOfPresentIllness =
    sentences.length > 1 ? sentences.slice(0, 3).join('. ') : clean;

  const examSentence =
    sentences.find((s) =>
      /(?:فحص|examination|exam|طبيعي|سليم|normal|clear)/i.test(s)
    ) || '';

  const diagRaw =
    sentences.find((s) =>
      /(?:تشخيص|diagnosis|يعاني من|التهاب|شقيقة|migraine|hypertension|diabetes)/i.test(
        s
      )
    ) || '';

  const diagnosis = diagRaw.replace(
    /^(?:التشخيص|diagnosis)\s*[:\-]?\s*/i,
    ''
  );

  return {
    chiefComplaint,
    historyOfPresentIllness,
    examinationFindings: examSentence,
    diagnosis,
    clinicalAdvice:
      'الالتزام بالخطة العلاجية المحددة ومراجعة العيادة عند ظهور أي أعراض طارئة.',
    vitalSigns: vitals,
    prescriptions: [],
    diagnostics: [],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as VoiceScribePayload;
    const mode = body.mode || 'copilot';
    const isAr = body.lang !== 'en';
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    // 1. وضع المدوّن الصوتي السريري (Voice Scribe)
    if (mode === 'voice_scribe') {
      const transcript = String(body.transcript || '').trim();
      if (!transcript) {
        return NextResponse.json(
          { ok: false, message: 'النص الصوتي فارغ.' },
          { status: 400 }
        );
      }

      if (apiKey) {
        try {
          const prompt = `You are a clinical documentation assistant for a ${body.specialtyName || 'medical'} clinic.
Extract structured JSON from the following clinical dictation. Return ONLY valid JSON with keys:
chiefComplaint, historyOfPresentIllness, examinationFindings, diagnosis, clinicalAdvice, vitalSigns (bp, hr, temp, spo2, rr, rbs, weight), prescriptions (array of {drugName, dosage, frequency, duration, instructions}), diagnostics (array of {type: "lab"|"imaging", name, urgency: "routine"|"urgent"}).
Language preference: ${isAr ? 'Arabic for narrative/advice, English for medical/drug terms' : 'English'}.
Dictation: """${transcript}"""`;

          const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                  responseMimeType: 'application/json',
                  temperature: 0.2,
                },
              }),
            }
          );

          if (geminiRes.ok) {
            const geminiData = await geminiRes.json();
            const rawJson =
              geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (rawJson) {
              const structuredReport = JSON.parse(rawJson);
              return NextResponse.json({
                ok: true,
                source: 'gemini',
                structuredReport,
              });
            }
          }
        } catch {
          // الانتقال للمحلل المحلي في حال تعذر الاتصال بـ Gemini
        }
      }

      const structuredReport = buildLocalStructuredReport(
        transcript,
        body.currentVitals || {}
      );
      return NextResponse.json({
        ok: true,
        source: 'local_clinical_engine',
        structuredReport,
      });
    }

    // 2. وضع المساعد السريري التفاعلي العام (Dynamic Clinical Copilot)
    const userQuery = String(body.message || body.prompt || '').trim();
    const allergies = body.patient?.allergies?.join(', ') || 'None';
    const chronic = body.patient?.chronicDiseases?.join(', ') || 'None';

    if (apiKey && userQuery) {
      try {
        const copilotPrompt = `You are LOGOS Clinical AI Copilot assisting a doctor in ${body.specialtyName || 'Specialty Clinic'}.
Patient context: Age ${body.patient?.age || 'N/A'}, Allergies: ${allergies}, Chronic diseases: ${chronic}.
Respond concisely, practically, and safely in ${isAr ? 'Arabic (with English medical terms)' : 'English'}.
Doctor query: ${userQuery}`;

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: copilotPrompt }] }],
              generationConfig: { temperature: 0.3 },
            }),
          }
        );

        if (geminiRes.ok) {
          const data = await geminiRes.json();
          const reply =
            data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (reply) {
            return NextResponse.json({ ok: true, reply, source: 'gemini' });
          }
        }
      } catch {
        // fallback below
      }
    }

    const fallbackReply = isAr
      ? `تم تحليل معطيات المراجع (${body.patient?.fullName || 'المراجع الحالي'} — الحساسية المسجلة: ${allergies}). يُنصح بمطابقة الجرعات الدوائية مع وظائف الكلى والحساسية الدوائية قبل اعتماد الوصفة النهائية.`
      : `Clinical context reviewed (Allergies: ${allergies}, Chronic: ${chronic}). Verify drug dosages and contraindications before finalizing the prescription.`;

    return NextResponse.json({
      ok: true,
      reply: fallbackReply,
      source: 'local_clinical_engine',
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: 'تعذر معالجة طلب المساعد الذكي.' },
      { status: 500 }
    );
  }
}
