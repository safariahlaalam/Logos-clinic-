// src/app/api/ai-copilot/route.ts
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
import {
  CandidatePrescriptionItem,
  ClinicalInputSnapshot,
  SafetyGateReport,
  evaluatePrescriptionSafetyGate,
} from '@/lib/clinical-safety-gate';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { aiUseAllowed } from '@/lib/clinic-profile';
import { MedicalCitation, runMedicalEvidenceRag } from '@/lib/medical-rag';
import { hasClinicPermission } from '@/lib/rbac';
import { SpecialtyId } from '@/types/logos';
import { withStores } from '@/lib/persistence/with-stores';
import { aiSettingsStore as __aiStore } from '@/lib/ai-provider-router';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_MESSAGE_CHARS = 8000;

export type ActiveClinicalSection =
  | 'hx'
  | 'examination'
  | 'investigations'
  | 'diagnosis'
  | 'prescription'
  | 'referral'
  | 'general';

const VALID_ACTIVE_SECTIONS = new Set<ActiveClinicalSection>([
  'hx',
  'examination',
  'investigations',
  'diagnosis',
  'prescription',
  'referral',
  'general',
]);

export interface DifferentialDiagnosisItem {
  diagnosis: string;
  icd10?: string;
  confidence: 'high' | 'moderate' | 'low';
  supportingFindings: string[];
  findingsAgainst: string[];
  redFlags: string[];
  suggestedInvestigations: string[];
}

export interface TreatmentAlternativeItem {
  genericName: string;
  iraqiBrandNote?: string;
  strength: string;
  dose: string;
  route: string;
  frequency: string;
  duration: string;
  instructions: string;
  contraindications: string[];
  precautions: string[];
  safetyStatus?: 'PASS' | 'WARN' | 'BLOCK';
  safetyReason?: string;
}

export interface CopilotStructuredResponse {
  reply: string;
  clinicalReasoning: string;
  uncertaintyNote: string;
  missingInformation: string[];
  differentialDiagnosis: DifferentialDiagnosisItem[];
  suggestedInvestigations: string[];
  treatmentAlternatives: TreatmentAlternativeItem[];
  clinicalWarnings: string[];
  safetyGate: SafetyGateReport;
  citations: MedicalCitation[];
  evidenceSummaryNote: string;
  robotState: 'ready' | 'caution' | 'critical' | 'success';
  providerUsed: string;
  /** Set when the AI part was skipped because the clinic's AI balance is exhausted or unreachable. */
  aiUnavailable?: ReturnType<typeof aiUnavailableView>;
}

function aiUnavailableView(d: UsageDenial) {
  return { code: d.code, message: d.error, messageEn: d.errorEn, available: d.available, purchased: d.purchased, renewsAt: d.renewsAt };
}


function normalizeArabicForMatching(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function scrubPiiText(text: string, patientName?: string): string {
  let cleaned = text
    .replace(/(?:\+?964|00964|0)?[\s-]?7[3-9]\d[\s-]?\d{3}[\s-]?\d{4}/g, '[REDACTED_PHONE]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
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

function sanitizeActiveSection(value: unknown): ActiveClinicalSection {
  return typeof value === 'string' &&
    VALID_ACTIVE_SECTIONS.has(value as ActiveClinicalSection)
    ? (value as ActiveClinicalSection)
    : 'general';
}

function sanitizePrescriptions(raw: unknown): CandidatePrescriptionItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item)
    )
    .map((rx) => ({
      drugName: String(rx.drugName || rx.genericName || '').trim(),
      genericName: rx.genericName ? String(rx.genericName).trim() : undefined,
      strength: rx.strength ? String(rx.strength).trim() : undefined,
      dose: rx.dose ? String(rx.dose).trim() : undefined,
      route: rx.route ? String(rx.route).trim() : undefined,
      frequency: rx.frequency ? String(rx.frequency).trim() : undefined,
      duration: rx.duration ? String(rx.duration).trim() : undefined,
    }))
    .filter((rx) => rx.drugName.length > 0 || (rx.genericName?.length ?? 0) > 0);
}

function buildEnglishSearchQuery(
  message: string,
  snapshot: ClinicalInputSnapshot
): string {
  const parts = [snapshot.diagnosis, snapshot.hx, message]
    .filter(Boolean)
    .join(' ');

  const normalizedParts = normalizeArabicForMatching(parts);
  let translated = parts;

  for (const g of IRAQI_CLINICAL_GLOSSARY) {
    const normalizedColloquial = normalizeArabicForMatching(g.colloquial);
    if (normalizedColloquial && normalizedParts.includes(normalizedColloquial)) {
      translated += ` ${g.formalEn}`;
    }
  }

  const englishWords = translated
    .match(/[A-Za-z][A-Za-z0-9-]{2,}/g)
    ?.slice(0, 8)
    .join(' ');

  return englishWords || 'primary care clinical guideline diagnosis management';
}

function parseJsonSafely<T>(raw: string): T | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

function makeFindingSignature(finding: {
  severity: string;
  drugName?: string;
  titleEn?: string;
}): string {
  return `${finding.severity}|${String(finding.drugName || '').trim().toLowerCase()}|${String(finding.titleEn || '').trim().toLowerCase()}`;
}

async function handlePOST(req: NextRequest) {
  try {
    const session = await getServerLanSession();
    if (!session || !session.role || isAnonymousSession(session)) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized: authentication required.' },
        { status: 401 }
      );
    }

    const lanSnap = (await lanSyncStore.refresh());
    if (
      !hasClinicPermission(
        session.role,
        'read_clinical_records',
        lanSnap.accessPolicy
      )
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Forbidden: clinical copilot requires authorized clinical access.',
        },
        { status: 403 }
      );
    }

    // Subscription: the Clinical Copilot is an Ultra feature (plan + monthly quota).
    const clinicGate = aiUseAllowed(lanSnap.aiPreferences, session.role, 'ai_clinical_copilot');
    if (!clinicGate.ok) {
      return NextResponse.json(
        { ok: false, code: clinicGate.code, error: clinicGate.messageAr, errorEn: clinicGate.messageEn },
        { status: 403 }
      );
    }
    const planGate = requireFeature('ai_clinical_copilot');
    if (planGate) return planGate;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const rawMessage = String(body.message || '').trim();
    if (!rawMessage) {
      return NextResponse.json(
        { ok: false, error: 'Message is required.' },
        { status: 400 }
      );
    }
    if (rawMessage.length > MAX_MESSAGE_CHARS) {
      return NextResponse.json(
        { ok: false, error: `Message exceeds max length (${MAX_MESSAGE_CHARS}).` },
        { status: 400 }
      );
    }

    const language: 'ar' | 'en' = body.language === 'en' ? 'en' : 'ar';
    const specialtyId = (body.specialtyId || 'internal_medicine') as SpecialtyId;
    const activeSection = sanitizeActiveSection(body.activeSection);
    const activeField = String(body.activeField || '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 80);
    const enableResearchRag = body.enableResearchRag !== false;

    const rawSnapshotObj =
      body.clinicalSnapshot &&
      typeof body.clinicalSnapshot === 'object' &&
      !Array.isArray(body.clinicalSnapshot)
        ? (body.clinicalSnapshot as Record<string, unknown>)
        : {};
    const rawSnapshot = rawSnapshotObj as unknown as ClinicalInputSnapshot;

    const patientNameForScrub =
      typeof rawSnapshotObj.patientName === 'string'
        ? rawSnapshotObj.patientName
        : typeof rawSnapshotObj.fullName === 'string'
          ? rawSnapshotObj.fullName
          : undefined;

    const currentPrescriptions = sanitizePrescriptions(body.currentPrescriptions);

    // 1. Privacy Guard: De-identify snapshot, message, history, and prescriptions
    const deidentifiedSnapshot = deidentifyClinicalContext(rawSnapshotObj);
    const safeMessage = scrubPiiText(rawMessage, patientNameForScrub);
    const safeHistory = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .filter(
            (turn: unknown): turn is { role: string; content: string } =>
              Boolean(turn) &&
              typeof turn === 'object' &&
              typeof (turn as { content?: unknown }).content === 'string'
          )
          .map((turn: { role: string; content: string }) => ({
            role: turn.role === 'assistant' ? 'assistant' : 'user',
            content: scrubPiiText(turn.content.slice(0, 2000), patientNameForScrub),
          }))
      : [];

    const safePrescriptionsForAi = currentPrescriptions.map((rx) => ({
      drugName: rx.drugName,
      genericName: rx.genericName,
      strength: rx.strength,
      dose: rx.dose,
      route: rx.route,
      frequency: rx.frequency,
      duration: rx.duration,
    }));

    const specialty = getSpecialtyConfig(specialtyId);

    // 2. Run Deterministic Safety Gate on existing prescriptions immediately
    const baselineSafety = evaluatePrescriptionSafetyGate(
      rawSnapshot,
      currentPrescriptions
    );
    const baselineFindingSignatures = new Set(
      baselineSafety.findings.map((f) => makeFindingSignature(f))
    );

    // 3. Modular Evidence Retrieval (PubMed + ClinicalTrials + OpenFDA across up to 3 drugs)
    const ragQuery = buildEnglishSearchQuery(safeMessage, rawSnapshot);
    const drugKeywords = Array.from(
      new Set(
        currentPrescriptions
          .map((rx) => (rx.genericName || rx.drugName || '').trim())
          .filter(Boolean)
      )
    ).slice(0, 3);

    const includeTrials =
      activeSection === 'diagnosis' ||
      activeSection === 'prescription' ||
      /trial|study|research|دراسة|بحث/i.test(safeMessage);

    let ragResult = {
      queryUsed: '',
      citations: [] as MedicalCitation[],
      evidenceSummaryNote: 'Live literature retrieval was disabled for this query.',
      sourcesQueried: [] as string[],
      degradedOffline: false,
    };

    if (enableResearchRag) {
      const primaryRag = await runMedicalEvidenceRag({
        searchQueryEn: ragQuery,
        drugKeywordEn: drugKeywords[0],
        includeTrials,
      });

      const mergedCitations: MedicalCitation[] = [...primaryRag.citations];
      const seenKeys = new Set(
        mergedCitations.map((c) => c.pmid || c.nctId || c.url || c.title)
      );

      if (drugKeywords.length > 1) {
        const extraResults = await Promise.allSettled(
          drugKeywords.slice(1).map((drugKw) =>
            runMedicalEvidenceRag({
              searchQueryEn: drugKw,
              drugKeywordEn: drugKw,
              includeTrials: false,
            })
          )
        );
        for (const res of extraResults) {
          if (res.status !== 'fulfilled') continue;
          for (const citation of res.value.citations) {
            const key =
              citation.pmid || citation.nctId || citation.url || citation.title;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              mergedCitations.push(citation);
            }
          }
        }
      }

      ragResult = {
        ...primaryRag,
        citations: mergedCitations.slice(0, 12),
      };
    }

    // 4. Construct Context-Aware Clinical Reasoning Prompt
    const systemPrompt = `You are LOGOS AI Medical Copilot assisting a licensed physician in Iraq (${specialty.nameEn} / ${specialty.nameAr}).
Active consultation section: "${activeSection}" | Active editing field: "${activeField || 'none'}".
Preferred reply language: ${language === 'ar' ? 'Professional Medical Arabic (with standard English medical/drug terms)' : 'Professional Clinical English'}.

STRICT CLINICAL & SAFETY RULES:
1. You are a decision-support copilot ONLY. NEVER prescribe autonomously and NEVER override a deterministic Safety Gate BLOCK.
2. NEVER assume missing clinical parameters (allergies, pregnancy/lactation, renal/hepatic function, pediatric weight). Explicitly list missing parameters in "missingInformation".
3. Explicitly declare clinical uncertainty whenever evidence is insufficient or limited in "uncertaintyNote".
4. Ground explanations in the retrieved evidence chunks below. Clearly distinguish guidelines, systematic reviews, abstracts, and trials. NEVER fabricate PMIDs or DOIs.
5. When treatment options are clinically appropriate, suggest up to 3 treatment alternatives (generic name, strength, dose, route, frequency, duration, instructions, contraindications, precautions).
6. Return ONLY valid JSON matching this schema:
{
  "reply": "Clear, concise, evidence-based physician response",
  "clinicalReasoning": "Concise step-by-step clinical reasoning",
  "uncertaintyNote": "Explicit uncertainty or evidence limitation statement",
  "missingInformation": ["string"],
  "differentialDiagnosis": [
    {
      "diagnosis": "string",
      "icd10": "string",
      "confidence": "high|moderate|low",
      "supportingFindings": ["string"],
      "findingsAgainst": ["string"],
      "redFlags": ["string"],
      "suggestedInvestigations": ["string"]
    }
  ],
  "suggestedInvestigations": ["string"],
  "treatmentAlternatives": [
    {
      "genericName": "string",
      "iraqiBrandNote": "string",
      "strength": "string",
      "dose": "string",
      "route": "string",
      "frequency": "string",
      "duration": "string",
      "instructions": "string",
      "contraindications": ["string"],
      "precautions": ["string"]
    }
  ],
  "clinicalWarnings": ["string"]
}`;

    const userPrompt = `De-identified Clinical Snapshot:
${JSON.stringify(deidentifiedSnapshot)}

Current Draft Prescriptions:
${JSON.stringify(safePrescriptionsForAi)}

Deterministic Safety Gate Baseline:
${JSON.stringify({
  status: baselineSafety.overallStatus,
  blockedDrugs: baselineSafety.blockedDrugs,
  findings: baselineSafety.findings.map((f) => ({
    severity: f.severity,
    drug: f.drugName,
    title: f.titleEn,
  })),
})}

Retrieved Biomedical Evidence (${ragResult.evidenceSummaryNote}):
${JSON.stringify(
  ragResult.citations.map((c) => ({
    source: c.source,
    tier: c.evidenceTier,
    pmid: c.pmid,
    doi: c.doi,
    nctId: c.nctId,
    year: c.year,
    title: c.title,
    snippet: c.snippet,
  }))
)}

Recent Conversation Turns (De-identified):
${JSON.stringify(safeHistory)}

Physician Question / Request (De-identified):
${safeMessage}`;

    let parsedAi: Partial<CopilotStructuredResponse> | null = null;
    let providerUsed = 'Deterministic Local Clinical Engine';
    let aiUnavailable: ReturnType<typeof aiUnavailableView> | undefined;

    try {
      const aiResult = await executeAiTask({
        task: 'clinical_documentation',
        feature: 'ai_clinical_copilot',
        systemPrompt,
        userPrompt,
        expectJson: true,
      });
      providerUsed = aiResult.usedFallback ? 'LOGOS AI (backup)' : 'LOGOS AI';
      parsedAi = parseJsonSafely<Partial<CopilotStructuredResponse>>(aiResult.text);
      if (!parsedAi) {
        parsedAi = {
          reply: aiResult.text,
          clinicalReasoning: '',
          uncertaintyNote:
            language === 'ar'
              ? 'تم عرض الرد النصي المباشر لعدم اكتمال التنسيق المهيكَل.'
              : 'Displayed direct narrative response (structured JSON parsing skipped).',
        };
      }
    } catch (aiErr) {
      if (aiErr instanceof UsageExhaustedError) aiUnavailable = aiUnavailableView(aiErr.denial);
      else console.warn('[LOGOS Copilot AI Fallback]:', aiErr);
      parsedAi = aiUnavailable ? {
        reply:
          (language === 'ar' ? aiUnavailable.message : aiUnavailable.messageEn) +
          (language === 'ar'
            ? ' بوابة الأمان الدوائي الحتمية وبحث الأدلة الطبية تعمل كالمعتاد أدناه.'
            : ' The deterministic safety gate and evidence search still ran below.'),
        clinicalReasoning: '',
        uncertaintyNote:
          language === 'ar'
            ? 'لم يُستخدم الذكاء الاصطناعي في هذا الرد — يلزم التقييم السريري المباشر من الطبيب.'
            : 'AI was not used for this reply — direct physician clinical judgment required.',
      } : {
        reply:
          language === 'ar'
            ? 'مزوّد الذكاء الاصطناعي السحابي غير متاح حالياً، لكن تم تشغيل بوابة الأمان الدوائي الحتمية وبحث الأدلة الطبية بنجاح. راجع التنبيهات والأدلة أدناه.'
            : 'External AI provider is currently unavailable. Deterministic Safety Gate validation and literature retrieval still completed below.',
        clinicalReasoning: '',
        uncertaintyNote:
          language === 'ar'
            ? 'النظام يعمل في الوضع المحلي الاحتياطي — يلزم التقييم السريري المباشر من الطبيب.'
            : 'Running in local fallback mode — direct physician clinical judgment required.',
      };
    }

    // 5. Enforce Deterministic Safety Gate on EACH AI-proposed alternative individually
    // Isolate findings triggered specifically by adding each alternative so baseline draft issues
    // do not falsely mark safe alternatives as BLOCK.
    const rawAlternatives = Array.isArray(parsedAi.treatmentAlternatives)
      ? parsedAi.treatmentAlternatives
          .filter(
            (alt): alt is TreatmentAlternativeItem =>
              Boolean(alt) &&
              typeof alt === 'object' &&
              typeof alt.genericName === 'string' &&
              alt.genericName.trim().length > 0
          )
          .slice(0, 3)
      : [];

    const validatedAlternatives: TreatmentAlternativeItem[] = rawAlternatives.map(
      (alt) => {
        const genericName = alt.genericName.trim();
        const altSafety = evaluatePrescriptionSafetyGate(rawSnapshot, [
          ...currentPrescriptions,
          {
            drugName: genericName,
            genericName,
            strength: alt.strength,
            dose: alt.dose,
            route: alt.route,
            frequency: alt.frequency,
            duration: alt.duration,
          },
        ]);

        const normalizedAltName = genericName.toLowerCase();
        const altSpecificFindings = altSafety.findings.filter((f) => {
          const isNewFinding = !baselineFindingSignatures.has(
            makeFindingSignature(f)
          );
          const referencesAlt =
            String(f.drugName || '').toLowerCase().includes(normalizedAltName);
          return isNewFinding || referencesAlt;
        });

        const topFinding =
          altSpecificFindings.find((f) => f.severity === 'BLOCK') ||
          altSpecificFindings.find((f) => f.severity === 'WARN');

        const altSafetyStatus: 'PASS' | 'WARN' | 'BLOCK' =
          altSpecificFindings.some((f) => f.severity === 'BLOCK')
            ? 'BLOCK'
            : altSpecificFindings.some((f) => f.severity === 'WARN')
              ? 'WARN'
              : 'PASS';

        return {
          ...alt,
          genericName,
          contraindications: Array.isArray(alt.contraindications)
            ? alt.contraindications
            : [],
          precautions: Array.isArray(alt.precautions) ? alt.precautions : [],
          safetyStatus: altSafetyStatus,
          safetyReason: topFinding
            ? language === 'ar'
              ? topFinding.titleAr
              : topFinding.titleEn
            : undefined,
        };
      }
    );

    const allAlternativesBlocked =
      validatedAlternatives.length > 0 &&
      validatedAlternatives.every((a) => a.safetyStatus === 'BLOCK');

    const anyAlternativeWarned = validatedAlternatives.some(
      (a) => a.safetyStatus === 'WARN' || a.safetyStatus === 'BLOCK'
    );

    const effectiveStatus: SafetyGateReport['overallStatus'] =
      baselineSafety.overallStatus === 'BLOCK' || allAlternativesBlocked
        ? 'BLOCK'
        : baselineSafety.overallStatus === 'WARN' || anyAlternativeWarned
          ? 'WARN'
          : 'PASS';

    const combinedSafety: SafetyGateReport = {
      ...baselineSafety,
      overallStatus: effectiveStatus,
    };

    const missingInformation = Array.from(
      new Set([
        ...(Array.isArray(parsedAi.missingInformation)
          ? parsedAi.missingInformation
          : []),
        ...combinedSafety.missingCriticalFields.map((m) =>
          language === 'ar' ? m.labelAr : m.labelEn
        ),
      ])
    );

    const robotState: CopilotStructuredResponse['robotState'] =
      combinedSafety.overallStatus === 'BLOCK'
        ? 'critical'
        : combinedSafety.overallStatus === 'WARN' || missingInformation.length > 0
          ? 'caution'
          : 'success';

    const responsePayload: CopilotStructuredResponse = {
      reply:
        parsedAi.reply ||
        (language === 'ar'
          ? 'تم تحليل المعطيات السريرية المتوفرة.'
          : 'Clinical data analyzed.'),
      clinicalReasoning: parsedAi.clinicalReasoning || '',
      uncertaintyNote:
        parsedAi.uncertaintyNote ||
        (ragResult.degradedOffline
          ? language === 'ar'
            ? 'تنبيه: لم تتوفر مصادر بحثية مباشرة لهذا الاستعلام؛ يرجى التحقق من الأدلة الإرشادية المعتمدة.'
            : 'Notice: Limited live literature retrieved; verify against primary clinical guidelines.'
          : ''),
      missingInformation,
      differentialDiagnosis: Array.isArray(parsedAi.differentialDiagnosis)
        ? parsedAi.differentialDiagnosis.slice(0, 5)
        : [],
      suggestedInvestigations: Array.isArray(parsedAi.suggestedInvestigations)
        ? parsedAi.suggestedInvestigations.slice(0, 8)
        : [],
      treatmentAlternatives: validatedAlternatives,
      clinicalWarnings: Array.isArray(parsedAi.clinicalWarnings)
        ? parsedAi.clinicalWarnings
        : [],
      safetyGate: combinedSafety,
      citations: ragResult.citations,
      evidenceSummaryNote: ragResult.evidenceSummaryNote,
      robotState,
      providerUsed,
      ...(aiUnavailable ? { aiUnavailable } : {}),
    };

    return NextResponse.json({ ok: true, data: responsePayload });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : 'Unexpected Copilot server error',
      },
      { status: 500 }
    );
  }
}

// Load stores before each request and save them before responding (Vercel-safe).
export async function POST(req: NextRequest) {
  return withStores([__aiStore, __subStore, __adminStore], () => handlePOST(req));
}
