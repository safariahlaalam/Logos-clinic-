// src/app/api/ai-scribe/route.ts
import { NextRequest, NextResponse } from "next/server";
import {
  MedicationItem,
  StructuredPrescription,
  SubscriptionTier,
  calculatePlanQuotas,
} from "@/types/logos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AIScribeRequestBody {
  licenseKey?: string;
  transcript?: string;
  specialtyName?: string;
  defaultFollowUpDays?: number;
  patientName?: string;
  patientAge?: number | string;
}

interface LicenseQuotaSnapshot {
  licenseKey: string;
  tier: SubscriptionTier;
  doctorsCount: number;
  status: string;
  expiresAt: string;
  voiceMinutesUsed: number;
}

async function verifyAndConsumeVoiceQuota(rawKey?: string): Promise<{
  allowed: boolean;
  statusCode?: number;
  error?: string;
  updatedUsed?: number;
}> {
  const key = typeof rawKey === "string" ? rawKey.trim().toUpperCase() : "";
  if (!key) {
    return {
      allowed: false,
      statusCode: 401,
      error: "يرجى تفعيل ترخيص العيادة لاستخدام المساعد الذكي.",
    };
  }

  let snapshot: LicenseQuotaSnapshot | null = null;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (supabaseUrl && serviceKey) {
    try {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/logos_licenses?license_key=eq.${encodeURIComponent(key)}&limit=1`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        }
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(rows) && rows.length > 0) {
          const r = rows[0];
          snapshot = {
            licenseKey: key,
            tier: (r.tier as SubscriptionTier) || "pro_ai",
            doctorsCount: Number(r.doctors_count) || 1,
            status: String(r.status || "active"),
            expiresAt: String(r.expires_at || ""),
            voiceMinutesUsed: Number(r.voice_minutes_used) || 0,
          };
        }
      }
    } catch {
      // الانتقال للفحص من الذاكرة
    }
  }

  const globalStore = globalThis as unknown as {
    __logosLicenses?: Map<string, LicenseQuotaSnapshot>;
  };
  if (!snapshot && globalStore.__logosLicenses?.has(key)) {
    snapshot = globalStore.__logosLicenses.get(key) || null;
  }

  if (!snapshot) {
    return {
      allowed: false,
      statusCode: 403,
      error: "رمز الترخيص غير صالح أو غير مسجل.",
    };
  }

  const expiryMs = Date.parse(snapshot.expiresAt);
  if (
    snapshot.status !== "active" ||
    (!Number.isNaN(expiryMs) && Date.now() > expiryMs)
  ) {
    return {
      allowed: false,
      statusCode: 403,
      error: "الاشتراك منتهٍ أو مجمّد. يرجى التجديد لتشغيل المساعد الذكي.",
    };
  }

  const quotas = calculatePlanQuotas(snapshot.tier, snapshot.doctorsCount);
  if (snapshot.tier === "starter" || quotas.voiceMinutesLimit <= 0) {
    return {
      allowed: false,
      statusCode: 403,
      error: "المساعد الذكي متوفر في باقة Logos Intelligence والمجمعات فقط.",
    };
  }

  if (snapshot.voiceMinutesUsed >= quotas.voiceMinutesLimit) {
    return {
      allowed: false,
      statusCode: 429,
      error: `تم استهلاك الحصة الشهرية (${quotas.voiceMinutesLimit} دقيقة).`,
    };
  }

  const nextUsed = snapshot.voiceMinutesUsed + 1;

  if (globalStore.__logosLicenses?.has(key)) {
    const mem = globalStore.__logosLicenses.get(key)!;
    mem.voiceMinutesUsed = nextUsed;
  }

  if (supabaseUrl && serviceKey) {
    void fetch(
      `${supabaseUrl}/rest/v1/logos_licenses?license_key=eq.${encodeURIComponent(key)}`,
      {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ voice_minutes_used: nextUsed }),
      }
    ).catch(() => {});
  }

  return { allowed: true, updatedUsed: nextUsed };
}

function clampFollowUpDays(value: unknown, fallback = 7): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(90, Math.round(num));
}

function sanitizeJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function normalizePrescription(
  raw: unknown,
  defaultFollowUpDays = 7
): StructuredPrescription {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const diagnosis =
    typeof obj.diagnosis === "string" && obj.diagnosis.trim()
      ? obj.diagnosis.trim()
      : "تقييم سريري أولي";

  const medications: MedicationItem[] = Array.isArray(obj.medications)
    ? obj.medications
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          name:
            typeof item.name === "string" && item.name.trim()
              ? item.name.trim()
              : "دواء موصوف",
          dosage:
            typeof item.dosage === "string" && item.dosage.trim()
              ? item.dosage.trim()
              : "حسب إرشادات الطبيب",
          duration:
            typeof item.duration === "string" && item.duration.trim()
              ? item.duration.trim()
              : "5 أيام",
          notes:
            typeof item.notes === "string" && item.notes.trim()
              ? item.notes.trim()
              : undefined,
        }))
    : [];

  const labs: string[] = Array.isArray(obj.labs)
    ? obj.labs
        .filter((lab): lab is string => typeof lab === "string" && lab.trim().length > 0)
        .map((lab) => lab.trim())
    : [];

  const patientInstructions =
    typeof obj.patientInstructions === "string" && obj.patientInstructions.trim()
      ? obj.patientInstructions.trim()
      : "الالتزام بالعلاج الموصوف ومراجعة العيادة عند اللزوم.";

  const suggestedFollowUpDays = clampFollowUpDays(
    obj.suggestedFollowUpDays,
    defaultFollowUpDays
  );

  return {
    diagnosis,
    medications,
    labs,
    patientInstructions,
    suggestedFollowUpDays,
  };
}

function buildClinicalSystemPrompt(specialtyName: string, defaultFollowUpDays: number): string {
  return [
    "You are an expert clinical medical scribe for an Iraqi outpatient clinic.",
    `Current clinic specialty: ${specialtyName}.`,
    "Extract a structured clinical prescription from the physician's spoken or typed consultation notes (which may mix Iraqi Arabic dialect, standard Arabic, and English medical/pharmaceutical terminology).",
    "Return ONLY valid JSON matching this exact schema without any markdown or extra commentary:",
    "{",
    '  "diagnosis": "Clear clinical diagnosis in Arabic with English medical term if helpful",',
    '  "medications": [',
    "    {",
    '      "name": "Drug generic/brand name and strength",',
    '      "dosage": "Frequency and route in clear Arabic (e.g., حبة مرتين يومياً بعد الأكل)",',
    '      "duration": "Duration in Arabic (e.g., 7 أيام)",',
    '      "notes": "Optional brief administration note in Arabic"',
    "    }",
    "  ],",
    '  "labs": ["Requested lab tests or imaging in standard English medical names"],',
    '  "patientInstructions": "Concise, empathetic home-care and red-flag instructions in Arabic",',
    `  "suggestedFollowUpDays": ${defaultFollowUpDays}`,
    "}",
    "Rules:",
    "- Never invent medications or labs not mentioned or clearly implied by the transcript.",
    "- Estimate suggestedFollowUpDays realistically (1 to 30 days) based on clinical acuity.",
    "- Keep patientInstructions clear and understandable for Iraqi patients.",
  ].join("\n");
}

async function extractWithGemini(
  transcript: string,
  specialtyName: string,
  defaultFollowUpDays: number
): Promise<StructuredPrescription> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 14000);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildClinicalSystemPrompt(specialtyName, defaultFollowUpDays) }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: `Consultation Transcript:\n${transcript}` }],
          },
        ],
        generationConfig: {
          temperature: 0.15,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) throw new Error(`Gemini HTTP ${response.status}`);

    const data = await response.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Empty Gemini response");

    const parsed = JSON.parse(sanitizeJsonString(text));
    return normalizePrescription(parsed, defaultFollowUpDays);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function extractWithGroq(
  transcript: string,
  specialtyName: string,
  defaultFollowUpDays: number
): Promise<StructuredPrescription> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 14000);

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0.15,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: buildClinicalSystemPrompt(specialtyName, defaultFollowUpDays),
          },
          {
            role: "user",
            content: `Consultation Transcript:\n${transcript}`,
          },
        ],
      }),
    });

    if (!response.ok) throw new Error(`Groq HTTP ${response.status}`);

    const data = await response.json();
    const text: string | undefined = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error("Empty Groq response");

    const parsed = JSON.parse(sanitizeJsonString(text));
    return normalizePrescription(parsed, defaultFollowUpDays);
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildLocalHeuristicFallback(
  transcript: string,
  defaultFollowUpDays: number
): StructuredPrescription {
  const lines = transcript
    .split(/[\n.،؛]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const diagnosis = lines[0] ? lines[0].slice(0, 140) : "مراجعة سريرية";
  const medKeywords = /(mg|ml|tab|cap|syr|inj|حبة|كبسول|شراب|إبرة|مرهم|قطرة|مرتين|ثلاث مرات|يومياً)/i;
  const labKeywords = /(cbc|hba1c|rft|lft|ecg|echo|x-ray|ultrasound|mri|ct|tsh|تحليل|سونار|أشعة|فحص)/i;

  const medications: MedicationItem[] = [];
  const labs: string[] = [];

  for (const line of lines.slice(1)) {
    if (labKeywords.test(line)) {
      labs.push(line.slice(0, 80));
    } else if (medKeywords.test(line)) {
      medications.push({
        name: line.slice(0, 80),
        dosage: "حسب تعليمات الطبيب",
        duration: "5 أيام",
      });
    }
  }

  return {
    diagnosis,
    medications,
    labs,
    patientInstructions:
      "يرجى الالتزام بالجرعات المحددة ومراجعة العيادة في حال استمرار الأعراض.",
    suggestedFollowUpDays: defaultFollowUpDays,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as AIScribeRequestBody | null;

    if (!body || typeof body.transcript !== "string" || !body.transcript.trim()) {
      return NextResponse.json(
        { ok: false, error: "يرجى إرسال نص الاستشارة الصوتية أو السريرية أولاً." },
        { status: 400 }
      );
    }

    const quotaCheck = await verifyAndConsumeVoiceQuota(body.licenseKey);
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        { ok: false, error: quotaCheck.error || "غير مصرح باستخدام المساعد الذكي." },
        { status: quotaCheck.statusCode || 403 }
      );
    }

    const transcript = body.transcript.trim().slice(0, 8000);
    const specialtyName =
      typeof body.specialtyName === "string" && body.specialtyName.trim()
        ? body.specialtyName.trim()
        : "الطب الباطني العام";
    const defaultFollowUpDays = clampFollowUpDays(body.defaultFollowUpDays, 7);

    const contextualInput = [
      body.patientName ? `المريض: ${String(body.patientName).slice(0, 80)}` : "",
      body.patientAge ? `العمر: ${String(body.patientAge).slice(0, 20)}` : "",
      transcript,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const prescription = await extractWithGemini(
        contextualInput,
        specialtyName,
        defaultFollowUpDays
      );
      return NextResponse.json({
        ok: true,
        provider: "gemini",
        voiceMinutesUsed: quotaCheck.updatedUsed,
        prescription,
      });
    } catch {
      // الانتقال إلى Groq
    }

    try {
      const prescription = await extractWithGroq(
        contextualInput,
        specialtyName,
        defaultFollowUpDays
      );
      return NextResponse.json({
        ok: true,
        provider: "groq",
        voiceMinutesUsed: quotaCheck.updatedUsed,
        prescription,
      });
    } catch {
      // الانتقال للمعالج المحلي
    }

    const fallbackPrescription = buildLocalHeuristicFallback(
      transcript,
      defaultFollowUpDays
    );

    return NextResponse.json({
      ok: true,
      provider: "local-fallback",
      voiceMinutesUsed: quotaCheck.updatedUsed,
      prescription: fallbackPrescription,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "حدث خطأ غير متوقع أثناء معالجة النص السريري." },
      { status: 500 }
    );
  }
}
