// src/app/api/ai-copilot/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getSpecialtyConfig } from '@/data/specialties';
import { executeAiTask } from '@/lib/ai-provider-router';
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
import { getServerLanSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { MedicalCitation, runMedicalEvidenceRag } from '@/lib/medical-rag';
import { hasClinicPermission } from '@/lib/rbac';
import { SpecialtyId } from '@/types/logos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type ActiveClinicalSection =
  | 'hx'
  | 'examination'
  | 'investigations'
  | 'diagnosis'
  | 'prescription'
  | 'referral'
  | 'general';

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
}

function buildEnglishSearchQuery(
  message: string,
  snapshot: ClinicalInputSnapshot
): string {
  const parts = [snapshot.diagnosis, snapshot.hx, message]
    .filter(Boolean)
    .join(' ');

  let translated = parts;
  for (const g of IRAQI_CLINICAL_GLOSSARY) {
    if (translated.includes(g.colloquial)) {
      translated += ` ${g.formalEn}`;
    }
  }

  // Keep English medical terms for PubMed/ClinicalTrials query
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

export async function POST(req: NextRequest) {
  try {
    const session = await getServerLanSession();
    const lanSnap = lanSyncStore.getSnapshot();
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

    const body = await req.json();

    const message = String(body?.message || '').trim();
    const language: 'ar' | 'en' = body?.language === 'en' ? 'en' : 'ar';
    const specialtyId = (body?.specialtyId || 'internal_medicine') as SpecialtyId;
    const activeSection = (body?.activeSection || 'general') as ActiveClinicalSection;
    const activeField = String(body?.activeField || '');
    const enableResearchRag = body?.enableResearchRag !== false;
    const history = Array.isArray(body?.history)
      ? body.history.slice(-8)
      : [];

    const rawSnapshot = (body?.clinicalSnapshot || {}) as ClinicalInputSnapshot;
    const currentPrescriptions = Array.isArray(body?.currentPrescriptions)
      ? (body.currentPrescriptions as CandidatePrescriptionItem[])
      : [];

    if (!message) {
      return NextResponse.json(
        { ok: false, error: 'Message is required.' },
        { status: 400 }
      );
    }

    // 1. Privacy Guard: De-identify patient payload before any external AI / RAG call
    const deidentifiedSnapshot = deidentifyClinicalContext(
      rawSnapshot as unknown as Record<string, unknown>
    );
    const specialty = getSpecialtyConfig(specialtyId);

    // 2. Run Deterministic Safety Gate on existing prescriptions immediately
    const baselineSafety = evaluatePrescriptionSafetyGate(
      rawSnapshot,
      currentPrescriptions
    );

    // 3. Modular Evidence Retrieval (PubMed + ClinicalTrials + OpenFDA)
    const ragQuery = buildEnglishSearchQuery(message, rawSnapshot);
    const firstDrugKeyword =
      currentPrescriptions[0]?.genericName ||
      currentPrescriptions[0]?.drugName ||
      undefined;

    const ragResult = enableResearchRag
      ? await runMedicalEvidenceRag({
          searchQueryEn: ragQuery,
          drugKeywordEn: firstDrugKeyword,
          includeTrials:
            activeSection === 'diagnosis' ||
            activeSection === 'prescription' ||
            /trial|study|research|دراسة|بحث/i.test(message),
        })
      : {
          queryUsed: '',
          citations: [],
          evidenceSummaryNote: 'Live literature retrieval was disabled for this query.',
          sourcesQueried: [],
          degradedOffline: false,
        };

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
${JSON.stringify(currentPrescriptions)}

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

Recent Conversation Turns:
${JSON.stringify(history)}

Physician Question / Request:
${message}`;

    let parsedAi: Partial<CopilotStructuredResponse> | null = null;
    let providerUsed = 'Deterministic Local Clinical Engine';

    try {
      const aiResult = await executeAiTask({
        task: 'clinical_documentation',
        systemPrompt,
        userPrompt,
        expectJson: true,
      });
      providerUsed = `${aiResult.providerName} (${aiResult.model})${
        aiResult.usedFallback ? ' [fallback]' : ''
      }`;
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
      console.warn('[LOGOS Copilot AI Fallback]:', aiErr);
      parsedAi = {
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
    //    against the doctor's current draft prescriptions (AI can NEVER override BLOCK).
    const rawAlternatives = Array.isArray(parsedAi.treatmentAlternatives)
      ? parsedAi.treatmentAlternatives.slice(0, 3)
      : [];

    const validatedAlternatives: TreatmentAlternativeItem[] = rawAlternatives.map(
      (alt) => {
        const altSafety = evaluatePrescriptionSafetyGate(rawSnapshot, [
          ...currentPrescriptions,
          {
            drugName: alt.genericName,
            genericName: alt.genericName,
            strength: alt.strength,
            dose: alt.dose,
            route: alt.route,
            frequency: alt.frequency,
            duration: alt.duration,
          },
        ]);

        const topFinding =
          altSafety.findings.find((f) => f.severity === 'BLOCK') ||
          altSafety.findings.find((f) => f.severity === 'WARN');

        return {
          ...alt,
          contraindications: Array.isArray(alt.contraindications)
            ? alt.contraindications
            : [],
          precautions: Array.isArray(alt.precautions) ? alt.precautions : [],
          safetyStatus: altSafety.overallStatus,
          safetyReason: topFinding
            ? language === 'ar'
              ? topFinding.titleAr
              : topFinding.titleEn
            : undefined,
        };
      }
    );

    // Evaluate overall status from the physician's actual draft Rx (baselineSafety)
    // without falsely treating mutually exclusive alternatives as concurrent drugs.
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
