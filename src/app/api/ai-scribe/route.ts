// src/app/api/ai-scribe/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { executeAiTask } from '@/lib/ai-provider-router';
import { UsageExhaustedError, type UsageDenial } from '@/lib/wallet/usage-gate';

import { requireFeature } from '@/lib/subscription/entitlements';
import { subscriptionStateStore as __subStore } from '@/lib/subscription/usage-store';
import { superAdminStore as __adminStore } from '@/lib/super-admin-store';
import {
  IRAQI_CLINICAL_GLOSSARY,
  deidentifyClinicalContext,
} from '@/lib/arabic-normalizer';
import { getServerLanSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { aiUseAllowed } from '@/lib/clinic-profile';
import { hasClinicPermission } from '@/lib/rbac';
import { SpecialtyId } from '@/types/logos';
import { withStores } from '@/lib/persistence/with-stores';
import { aiSettingsStore as __aiStore } from '@/lib/ai-provider-router';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_TRANSCRIPT_CHARS = 25000;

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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function scrubClinicalTextPii(text: string, patientName?: string): string {
  let cleaned = text
    // Iraqi mobile & landline phone patterns
    .replace(/(?:\+?964|00964|0)?[\s-]?7[3-9]\d[\s-]?\d{3}[\s-]?\d{4}/g, '[REDACTED_PHONE]')
    // Emails
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    // Long numeric identifiers (national ID / passport / phone digits)
    .replace(/\b\d{10,15}\b/g, '[REDACTED_ID]');

  if (patientName && patientName.trim().length >= 3) {
    const trimmed = patientName.trim();
    cleaned = cleaned.replace(new RegExp(escapeRegExp(trimmed), 'gi'), '[PATIENT]');
    for (const part of trimmed.split(/\s+/)) {
      if (part.length >= 4) {
        cleaned = cleaned.replace(new RegExp(escapeRegExp(part), 'gi'), '[PATIENT]');
      }
    }
  }

  return cleaned;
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

async function handlePOST(req: NextRequest) {
  try {
    const session = await getServerLanSession();
    const lanSnap = (await lanSyncStore.refresh());

    if (
      !hasClinicPermission(
        session.role,
        'write_clinical_records',
        lanSnap.accessPolicy
      )
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Forbidden: clinical scribe requires authorized physician access.',
        },
        { status: 403 }
      );
    }

    // Subscription: voice-to-structured documentation is an Ultra feature (plan + monthly quota).
    const clinicGate = aiUseAllowed(lanSnap.aiPreferences, session.role, 'ai_voice_documentation');
    if (!clinicGate.ok) {
      return NextResponse.json(
        { ok: false, code: clinicGate.code, error: clinicGate.messageAr, errorEn: clinicGate.messageEn },
        { status: 403 }
      );
    }
    const planGate = requireFeature('ai_voice_documentation');
    if (planGate) return planGate;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const rawTranscript = String(body.transcript || '').trim();
    if (!rawTranscript) {
      return NextResponse.json(
        { ok: false, error: 'النص الصوتي فارغ.' },
        { status: 400 }
      );
    }

    if (rawTranscript.length > MAX_TRANSCRIPT_CHARS) {
      return NextResponse.json(
        {
          ok: false,
          error: `النص الصوتي يتجاوز الحد المسموح (${MAX_TRANSCRIPT_CHARS} حرف).`,
        },
        { status: 400 }
      );
    }

    // The patient (or guardian) must have agreed to the recording; the consent is logged.
    const patientId = typeof body.patientId === 'string' ? body.patientId.slice(0, 80) : '';
    const consentPatient = lanSnap.patients.find((p) => p.id === patientId);
    if (!consentPatient) {
      return NextResponse.json({ ok: false, code: 'PATIENT_REQUIRED', error: 'اختر المريض أولاً.', errorEn: 'Choose the patient first.' }, { status: 400 });
    }
    if (body.consent !== true) {
      return NextResponse.json(
        { ok: false, code: 'CONSENT_REQUIRED', error: 'سجّل موافقة المريض على تسجيل المعاينة أولاً.', errorEn: "Record the patient's consent to recording first." },
        { status: 409 }
      );
    }
    await lanSyncStore.transaction(() =>
      lanSyncStore.recordScribeConsent(patientId, (session.displayName || session.userId || session.role).slice(0, 80))
    );

    const rawLang = body.outputLanguage;
    const outputLanguage: 'en' | 'ar' | 'mixed' =
      rawLang === 'en' || rawLang === 'ar' || rawLang === 'mixed'
        ? rawLang
        : 'mixed';

    const specialtyId = (body.specialtyId || 'internal_medicine') as SpecialtyId;
    const requestedSections =
      body.requestedSections && typeof body.requestedSections === 'object'
        ? body.requestedSections
        : {};
    const specialty = getSpecialtyConfig(specialtyId);

    const rawPatient =
      body.patient && typeof body.patient === 'object'
        ? (body.patient as Record<string, unknown>)
        : {};
    const patientFullName =
      typeof rawPatient.fullName === 'string'
        ? rawPatient.fullName
        : typeof rawPatient.name === 'string'
          ? rawPatient.name
          : consentPatient.fullName;

    const safePatient = deidentifyClinicalContext(rawPatient);
    const safeTranscript = scrubClinicalTextPii(rawTranscript, patientFullName);
    const currentVitals =
      body.currentVitals && typeof body.currentVitals === 'object'
        ? body.currentVitals
        : {};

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
De-identified Dictated Transcript:
${safeTranscript}`;

    let report: StructuredScribePayload;
    let mode: 'ai_cloud' | 'offline_safe' = 'ai_cloud';
    let providerUsed = '';
    let aiUnavailable: { code: string; message: string; messageEn: string; available: number | null; purchased: number | null; renewsAt: string | null } | undefined;

    try {
      const result = await executeAiTask({
        task: 'clinical_documentation',
        feature: 'ai_voice_documentation',
        systemPrompt,
        userPrompt,
        expectJson: true,
      });
      report = extractCleanJson<StructuredScribePayload>(result.text);
      providerUsed = result.usedFallback ? 'LOGOS AI (backup)' : 'LOGOS AI';
    } catch (aiErr) {
      if (aiErr instanceof UsageExhaustedError) {
        const d: UsageDenial = aiErr.denial;
        aiUnavailable = { code: d.code, message: d.error, messageEn: d.errorEn, available: d.available, purchased: d.purchased, renewsAt: d.renewsAt };
      } else console.warn('[AI-Scribe Safe Fallback]:', aiErr);
      report = buildSafeOfflineFallback(rawTranscript);
      mode = 'offline_safe';
    }

    return NextResponse.json({
      ok: true,
      mode,
      providerUsed,
      ...(aiUnavailable ? { aiUnavailable } : {}),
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

// Load stores before each request and save them before responding (Vercel-safe).
export async function POST(req: NextRequest) {
  return withStores([__aiStore, __subStore, __adminStore], () => handlePOST(req));
}
