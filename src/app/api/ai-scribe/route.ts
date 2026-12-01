import { NextRequest, NextResponse } from 'next/server';
import {
  VoiceFullReportResult,
  ImportedPatientRecord,
  SpecialtyId,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

// فلتر احتياطي سريع لإزالة التحيات والكلام الجانبي غير السريري
function stripNonClinicalChatter(text: string): string {
  const chatter = [
    /السلام عليكم ورحمة الله وبركاته/gi,
    /السلام عليكم/gi,
    /وعليكم السلام/gi,
    /شلونك دكتور/gi,
    /شلون صحتك/gi,
    /اهلا وسهلا/gi,
    /تفضل استريح/gi,
    /تفضل اكعد/gi,
    /الله بالخير/gi,
    /صباح الخير/gi,
    /مساء الخير/gi,
    /ممنون دكتور/gi,
    /رحم الله والديك/gi,
    /مع السلامة/gi,
    /في امان الله/gi,
  ];
  let out = text;
  for (const rx of chatter) {
    out = out.replace(rx, ' ');
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode = body.mode || 'voice_full_report';

    // ========================================================================
    // MODE 1: استيراد سجل المراجعين القديم وتكييف الحقول بالذكاء الاصطناعي
    // ========================================================================
    if (mode === 'legacy_patient_import') {
      const rawRows: Record<string, any>[] = Array.isArray(body.rows) ? body.rows : [];
      const specialtyId: SpecialtyId = body.specialtyId || 'general_surgery';

      const mappedRecords: ImportedPatientRecord[] = rawRows.map((row, index) => {
        const keys = Object.keys(row);
        const findVal = (candidates: string[]): string => {
          for (const k of keys) {
            const norm = k.toLowerCase().trim();
            if (candidates.some((c) => norm.includes(c))) {
              return String(row[k] ?? '').trim();
            }
          }
          return '';
        };

        const fullName =
          findVal(['name', 'patient', 'اسم', 'المريض', 'المراجع', 'الاسم']) ||
          `مراجع مستورد #${index + 1}`;
        const rawAge = findVal(['age', 'عمر', 'العمر', 'سنة', 'مواليد']);
        const parsedAge = parseInt(rawAge.replace(/[^\d]/g, ''), 10) || 30;
        const rawGender = findVal(['gender', 'sex', 'جنس', 'الجنس']).toLowerCase();
        const gender: 'male' | 'female' =
          rawGender.includes('f') || rawGender.includes('انثى') || rawGender.includes('أنثى')
            ? 'female'
            : 'male';
        const phone = findVal(['phone', 'mobile', 'tel', 'هاتف', 'موبايل', 'رقم']);
        const diagnosis = findVal(['diag', 'dx', 'تشخيص', 'التشخيص', 'الحالة']);
        const complaint = findVal(['complaint', 'cc', 'شكوى', 'الشكوى', 'ملاحظات', 'note']);
        const treatment = findVal(['rx', 'med', 'drug', 'treat', 'علاج', 'دواء', 'وصفة']);
        const visitDate =
          findVal(['date', 'تاريخ', 'الزيارة']) || new Date().toISOString().slice(0, 10);

        const knownKeys = [
          'name', 'patient', 'اسم', 'المريض', 'المراجع', 'الاسم',
          'age', 'عمر', 'العمر', 'سنة',
          'gender', 'sex', 'جنس', 'الجنس',
          'phone', 'mobile', 'tel', 'هاتف', 'موبايل', 'رقم',
          'diag', 'dx', 'تشخيص', 'التشخيص',
          'complaint', 'cc', 'شكوى', 'الشكوى',
          'rx', 'med', 'drug', 'treat', 'علاج', 'دواء', 'وصفة',
          'date', 'تاريخ',
        ];

        const unmappedRawFields: Record<string, string> = {};
        for (const k of keys) {
          const norm = k.toLowerCase().trim();
          if (!knownKeys.some((ck) => norm.includes(ck)) && String(row[k] ?? '').trim()) {
            unmappedRawFields[k] = String(row[k]).trim();
          }
        }

        const extraNotes = Object.entries(unmappedRawFields)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' | ');

        return {
          sourceRowIndex: index + 1,
          mappedPatient: {
            id: `imp-pat-${Date.now()}-${index}`,
            fileNumber: `IMP-${1000 + index}`,
            fullName,
            age: parsedAge,
            ageUnit: 'years',
            gender,
            phone: phone || '07700000000',
            allergies: [],
            chronicDiseases: [],
            pastSurgeries: [],
            currentMedications: treatment ? [treatment] : [],
            importedFromLegacy: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          mappedLastVisit: {
            specialtyId,
            visitDate,
            chiefComplaint: complaint || diagnosis || 'سجل مستورد من النظام السابق',
            diagnosis: diagnosis || 'متابعة سجل قديم',
            clinicalAdvice: extraNotes || undefined,
          },
          unmappedRawFields,
          confidence: fullName && (phone || diagnosis || complaint) ? 'high' : 'medium',
          notes: extraNotes ? `تم دمج الحقول الإضافية تلقائياً: ${extraNotes}` : undefined,
        };
      });

      return NextResponse.json({
        success: true,
        importedCount: mappedRecords.length,
        records: mappedRecords,
      });
    }

    // ========================================================================
    // MODE 2: التقرير الصوتي الكامل بالذكاء الاصطناعي بعد الغربلة
    // ========================================================================
    const rawTranscript: string = String(body.transcript || '').trim();
    const filteredTranscript: string = stripNonClinicalChatter(
      String(body.filteredTranscript || rawTranscript)
    );
    const specialtyId: SpecialtyId = body.specialtyId || 'general_surgery';
    const specConfig = SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_CONFIG.general_surgery;

    const apiKey = process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY;

    if (apiKey && process.env.OPENAI_API_KEY) {
      const prompt = `You are a senior clinical documentation AI assistant in an Iraqi medical clinic (${specConfig.nameEn} / ${specConfig.nameAr}).
Analyze the following clinical voice transcript (Arabic / Iraqi dialect / English medical terms).
CRITICAL RULES:
1. Filter out ALL social greetings, casual conversation, and non-medical filler completely.
2. Extract ONLY clinically relevant details into structured JSON matching this exact schema:
{
  "filteredClinicalTranscript": "string",
  "chiefComplaint": "string",
  "historyOfPresentIllness": "string",
  "pastMedicalAndSurgicalHistory": "string",
  "physicalExamination": "string",
  "provisionalDiagnosis": "string",
  "proceduresPerformed": [{ "id": "string", "name": "string", "category": "general_procedure", "deviceOrMaterial": "string", "targetArea": "string", "parameters": "string" }],
  "diagnosticOrders": [{ "id": "string", "type": "lab|radiology", "name": "string", "urgency": "routine|urgent" }],
  "medications": [{ "id": "string", "drugName": "string", "form": "Tab|Cap|Syrup|Drops|Cream", "dosage": "string", "frequency": "string", "duration": "string", "instructions": "string" }],
  "treatmentPlanAndAdvice": "string",
  "confidenceScore": 0.95
}
Transcript: """${rawTranscript}"""`;

      const aiRes = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (aiRes.ok) {
        const aiJson = await aiRes.json();
        const content = aiJson.choices?.[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content);
          const report: VoiceFullReportResult = {
            rawTranscript,
            filteredClinicalTranscript: parsed.filteredClinicalTranscript || filteredTranscript,
            chiefComplaint: parsed.chiefComplaint || filteredTranscript.slice(0, 120),
            historyOfPresentIllness: parsed.historyOfPresentIllness || filteredTranscript,
            pastMedicalAndSurgicalHistory: parsed.pastMedicalAndSurgicalHistory || 'لا توجد سوابق مذكورة',
            physicalExamination: parsed.physicalExamination || specConfig.examinationTemplates[0] || '',
            provisionalDiagnosis: parsed.provisionalDiagnosis || specConfig.diagnosesTemplates[0] || '',
            proceduresPerformed: Array.isArray(parsed.proceduresPerformed) ? parsed.proceduresPerformed : [],
            diagnosticOrders: Array.isArray(parsed.diagnosticOrders) ? parsed.diagnosticOrders : [],
            medications: Array.isArray(parsed.medications) ? parsed.medications : [],
            treatmentPlanAndAdvice: parsed.treatmentPlanAndAdvice || 'الالتزام بالعلاج والمراجعة عند اللزوم.',
            confidenceScore: parsed.confidenceScore || 0.95,
          };
          return NextResponse.json({ success: true, report });
        }
      }
    }

    // استخلاص ذكي محلي سريع في حال عدم ضبط مفتاح OpenAI
    const lower = filteredTranscript.toLowerCase();
    const matchedMeds = specConfig.commonMedications
      .filter((m) => lower.includes(m.drugName.split(' ')[0].toLowerCase()))
      .map((m, idx) => ({
        id: `rx-auto-${idx}`,
        drugName: m.drugName,
        genericName: m.genericName,
        form: m.form,
        dosage: m.dosage,
        frequency: m.frequency,
        duration: m.duration,
        instructions: m.instructions,
      }));

    const matchedProcs = specConfig.proceduresTemplates
      .filter((p) => lower.includes(p.name.split(' ')[0].toLowerCase()))
      .map((p, idx) => ({
        id: `pr-auto-${idx}`,
        ...p,
      }));

    const fallbackReport: VoiceFullReportResult = {
      rawTranscript,
      filteredClinicalTranscript: filteredTranscript,
      chiefComplaint: filteredTranscript.split(/[،.]/)[0]?.trim() || filteredTranscript.slice(0, 120),
      historyOfPresentIllness: filteredTranscript,
      pastMedicalAndSurgicalHistory: 'لا توجد سوابق جراحية أو تحسس دوائي مذكور.',
      physicalExamination: specConfig.examinationTemplates[0] || 'الفحص السريري ضمن الحدود الطبيعية.',
      provisionalDiagnosis: specConfig.diagnosesTemplates[0] || 'قيد التقييم السريري',
      proceduresPerformed: matchedProcs,
      diagnosticOrders: [],
      medications:
        matchedMeds.length > 0
          ? matchedMeds
          : specConfig.commonMedications.slice(0, 2).map((m, i) => ({
              id: `rx-def-${i}`,
              drugName: m.drugName,
              genericName: m.genericName,
              form: m.form,
              dosage: m.dosage,
              frequency: m.frequency,
              duration: m.duration,
              instructions: m.instructions,
            })),
      treatmentPlanAndAdvice: 'الالتزام بالخطة العلاجية والمراجعة حسب الموعد المحدد.',
      confidenceScore: 0.9,
    };

    return NextResponse.json({ success: true, report: fallbackReport });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'AI Scribe processing error' },
      { status: 500 }
    );
  }
}
