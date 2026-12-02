import { ClinicalSignal, SpecialtyConfig } from '@/types/logos';

export interface MedicationSafetyInput {
  id?: string;
  name?: string;
  drugName: string;
  genericName?: string;
  brandName?: string;
  dosage?: string;
  dosageValue?: number;
  dosageUnit?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
}

export interface ClinicalSafetyContext {
  specialty?: SpecialtyConfig;
  patientName?: string;
  patientAgeYears?: number;
  patientWeightKg?: number;
  patientGender?: 'male' | 'female';
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  patientEgfr?: number;
  hasHepaticImpairment?: boolean;
  allergiesText?: string;
  chronicDiseases?: string[];
  chronicHomeMedications?: string[];
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  examNotes?: string;
  currentDiagnosis?: string;
  currentMedications: MedicationSafetyInput[];
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    rr?: string;
    rbs?: string;
    weight?: string;
    height?: string;
  };
}

interface AllergyRule {
  id: string;
  triggerTokens: string[];
  drugTokens: string[];
  classLabelAr: string;
  classLabelEn: string;
  safeAlternative: string;
}

const ALLERGY_CROSS_REACTIVITY_RULES: AllergyRule[] = [
  {
    id: 'penicillin',
    triggerTokens: ['penicillin', 'بنسلين', 'amoxicillin', 'اموكسيسيلين', 'augmentin', 'اوغمنتين'],
    drugTokens: [
      'amoxicillin',
      'augmentin',
      'co-amoxiclav',
      'clavulanate',
      'ampicillin',
      'penicillin',
      'piperacillin',
      'tazocin',
      'اوغمنتين',
      'اموكسيسيلين',
      'بنسلين',
    ],
    classLabelAr: 'مجموعة البنسلينات (Penicillins)',
    classLabelEn: 'Penicillin Beta-Lactam Class',
    safeAlternative: 'Azithromycin 500 mg',
  },
  {
    id: 'nsaid',
    triggerTokens: ['nsaid', 'nsaids', 'ibuprofen', 'بروفين', 'diclofenac', 'فولتارين', 'aspirin', 'اسبرين', 'مضادات الالتهاب'],
    drugTokens: [
      'ibuprofen',
      'brufen',
      'diclofenac',
      'voltaren',
      'cataflam',
      'ketoprofen',
      'naproxen',
      'mefenamic',
      'ponstan',
      'meloxicam',
      'celecoxib',
      'etoricoxib',
      'arcoxia',
      'ketorolac',
      'aspirin',
      'بروفين',
      'فولتارين',
      'كتافلام',
    ],
    classLabelAr: 'مضادات الالتهاب غير الستيرويدية (NSAIDs)',
    classLabelEn: 'Non-Steroidal Anti-Inflammatory Drugs (NSAIDs)',
    safeAlternative: 'Paracetamol 500 mg',
  },
  {
    id: 'sulfa',
    triggerTokens: ['sulfa', 'sulfonamide', 'سلفا', 'bactrim', 'septrin'],
    drugTokens: ['sulfamethoxazole', 'trimethoprim', 'co-trimoxazole', 'bactrim', 'septrin', 'sulfasalazine'],
    classLabelAr: 'مركبات السلفوناميد (Sulfonamides)',
    classLabelEn: 'Sulfonamide Class',
    safeAlternative: 'Nitrofurantoin 100 mg',
  },
  {
    id: 'macrolide',
    triggerTokens: ['macrolide', 'azithromycin', 'erythromycin', 'clarithromycin', 'ازيثرومايسين'],
    drugTokens: ['azithromycin', 'zithromax', 'clarithromycin', 'klacid', 'erythromycin'],
    classLabelAr: 'مجموعة الماكروليدات (Macrolides)',
    classLabelEn: 'Macrolide Class',
    safeAlternative: 'Doxycycline 100 mg',
  },
  {
    id: 'fluoroquinolone',
    triggerTokens: ['quinolone', 'fluoroquinolone', 'ciprofloxacin', 'levofloxacin', 'سيبروفلوكساسين'],
    drugTokens: ['ciprofloxacin', 'ciprobay', 'levofloxacin', 'tavanic', 'moxifloxacin', 'ofloxacin'],
    classLabelAr: 'الفلوروكينولونات (Fluoroquinolones)',
    classLabelEn: 'Fluoroquinolone Class',
    safeAlternative: 'Cefixime 400 mg',
  },
];

interface MaxDoseRule {
  tokens: string[];
  canonicalName: string;
  maxSingleMg: number;
  maxDailyMg: number;
  pedsMaxMgPerKgPerDose?: number;
  safeAlternative?: string;
}

const MAX_DOSE_GUARDRAILS: MaxDoseRule[] = [
  {
    tokens: ['paracetamol', 'acetaminophen', 'panadol', 'adol', 'بنادول', 'ادول', 'باراسيتامول'],
    canonicalName: 'Paracetamol',
    maxSingleMg: 1000,
    maxDailyMg: 4000,
    pedsMaxMgPerKgPerDose: 15,
    safeAlternative: 'Paracetamol 500 mg (max 4g/24h)',
  },
  {
    tokens: ['ibuprofen', 'brufen', 'بروفين', 'ايبوبروفين'],
    canonicalName: 'Ibuprofen',
    maxSingleMg: 800,
    maxDailyMg: 2400,
    pedsMaxMgPerKgPerDose: 10,
    safeAlternative: 'Ibuprofen 400 mg TID',
  },
  {
    tokens: ['diclofenac', 'voltaren', 'cataflam', 'فولتارين', 'كتافلام'],
    canonicalName: 'Diclofenac',
    maxSingleMg: 75,
    maxDailyMg: 150,
    safeAlternative: 'Diclofenac 50 mg BID',
  },
  {
    tokens: ['amoxicillin', 'augmentin', 'co-amoxiclav', 'اموكسيسيلين', 'اوغمنتين'],
    canonicalName: 'Amoxicillin / Co-Amoxiclav',
    maxSingleMg: 1000,
    maxDailyMg: 3000,
    pedsMaxMgPerKgPerDose: 45,
  },
  {
    tokens: ['azithromycin', 'zithromax', 'ازيثرومايسين'],
    canonicalName: 'Azithromycin',
    maxSingleMg: 500,
    maxDailyMg: 500,
    pedsMaxMgPerKgPerDose: 12,
  },
  {
    tokens: ['metronidazole', 'flagyl', 'فلاجيل', 'ميترونيدازول'],
    canonicalName: 'Metronidazole',
    maxSingleMg: 750,
    maxDailyMg: 2250,
    pedsMaxMgPerKgPerDose: 15,
  },
];

function extractDoseInMg(med: MedicationSafetyInput): number | null {
  if (typeof med.dosageValue === 'number' && !Number.isNaN(med.dosageValue)) {
    const unit = (med.dosageUnit || 'mg').toLowerCase();
    if (unit === 'g') return med.dosageValue * 1000;
    if (unit === 'mcg') return med.dosageValue / 1000;
    if (unit === 'mg') return med.dosageValue;
  }
  const raw = `${med.dosage || ''} ${med.drugName || ''}`;
  const gMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|غرام)\b/i);
  if (gMatch) return parseFloat(gMatch[1]) * 1000;

  const mgMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:mg|ملغ|مجم)\b/i);
  if (mgMatch) return parseFloat(mgMatch[1]);

  return null;
}

function estimateDailyMultiplier(frequency?: string): number {
  const f = (frequency || '').toLowerCase();
  if (f.includes('6') || f.includes('qid') || f.includes('أربع') || f.includes('4')) return 4;
  if (f.includes('8') || f.includes('tid') || f.includes('ثلاث') || f.includes('3')) return 3;
  if (f.includes('12') || f.includes('bid') || f.includes('مرتين') || f.includes('2')) return 2;
  return 1;
}

export function evaluateClinicalSafety(ctx: ClinicalSafetyContext): ClinicalSignal[] {
  const signals: ClinicalSignal[] = [];

  const allMeds: MedicationSafetyInput[] = [
    ...(ctx.currentMedications || []),
    ...(ctx.chronicHomeMedications || []).map((name, idx) => ({
      id: `home-${idx}`,
      drugName: name,
    })),
  ];

  const activeMeds = ctx.currentMedications || [];
  const allergyTextLower = (ctx.allergiesText || '').toLowerCase();
  const allergyTokens = allergyTextLower
    .split(/[,،;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // ==========================================================================
  // 1. ALLERGY & CROSS-REACTIVITY CHECKS
  // ==========================================================================
  if (allergyTokens.length > 0 && activeMeds.length > 0) {
    for (const med of activeMeds) {
      const medSearch = `${med.drugName} ${med.genericName || ''} ${med.brandName || ''}`.toLowerCase();

      // Direct match
      const directAllergy = allergyTokens.find(
        (al) => al.length >= 3 && medSearch.includes(al)
      );
      if (directAllergy) {
        signals.push({
          id: `allergy-direct-${med.drugName}-${directAllergy}`,
          domain: 'allergy',
          severity: 'critical',
          titleAr: `تعارض تحسس دوائي مباشر: ${med.drugName}`,
          titleEn: `Direct Drug Allergy Conflict: ${med.drugName}`,
          detailAr: `المريض لديه حساسية موثقة تجاه (${directAllergy}). يُمنع وصف ${med.drugName} لتجنب صدمة الحساسية.`,
          detailEn: `Patient has documented allergy to (${directAllergy}). Contraindicated to prescribe ${med.drugName}.`,
          involvedItems: [med.drugName, directAllergy],
        });
        continue;
      }

      // Class cross-reactivity match
      for (const rule of ALLERGY_CROSS_REACTIVITY_RULES) {
        const hasClassAllergy = rule.triggerTokens.some((t) => allergyTextLower.includes(t));
        const isClassDrug = rule.drugTokens.some((t) => medSearch.includes(t));
        if (hasClassAllergy && isClassDrug) {
          signals.push({
            id: `allergy-class-${rule.id}-${med.drugName}`,
            domain: 'allergy',
            severity: 'critical',
            titleAr: `تصالب تحسسي ضمن ${rule.classLabelAr}: ${med.drugName}`,
            titleEn: `Cross-Reactivity Alert (${rule.classLabelEn}): ${med.drugName}`,
            detailAr: `الدواء الموصوف (${med.drugName}) ينتمي إلى ${rule.classLabelAr} المرتبطة بتحسس المريض المسجل.`,
            detailEn: `${med.drugName} belongs to ${rule.classLabelEn}, conflicting with recorded patient allergy.`,
            involvedItems: [med.drugName, rule.classLabelEn],
            safeAlternative: rule.safeAlternative,
          });
        }
      }
    }
  }

  // ==========================================================================
  // 2. MAX DOSE & WEIGHT-BASED PEDIATRIC OVERDOSE GUARDRAILS
  // ==========================================================================
  for (const med of activeMeds) {
    const medSearch = `${med.drugName} ${med.genericName || ''}`.toLowerCase();
    const singleMg = extractDoseInMg(med);
    if (!singleMg || singleMg <= 0) continue;

    const rule = MAX_DOSE_GUARDRAILS.find((r) =>
      r.tokens.some((t) => medSearch.includes(t))
    );
    if (!rule) continue;

    const dailyMg = singleMg * estimateDailyMultiplier(med.frequency);

    // Pediatric weight-based check
    if (
      ctx.patientWeightKg &&
      ctx.patientWeightKg > 0 &&
      ctx.patientAgeYears !== undefined &&
      ctx.patientAgeYears < 14 &&
      rule.pedsMaxMgPerKgPerDose
    ) {
      const maxAllowedForWeight = Math.round(ctx.patientWeightKg * rule.pedsMaxMgPerKgPerDose);
      if (singleMg > maxAllowedForWeight * 1.15) {
        signals.push({
          id: `peds-overdose-${med.drugName}`,
          domain: 'medication_dose',
          severity: 'critical',
          titleAr: `تجاوز الجرعة حسب وزن الطفل (${ctx.patientWeightKg} كغم): ${med.drugName}`,
          titleEn: `Pediatric Weight-Based Overdose (${ctx.patientWeightKg} kg): ${med.drugName}`,
          detailAr: `الجرعة المدخلة (${singleMg} mg) تتجاوز الحد الأقصى الآمن لوزن الطفل وهو ${maxAllowedForWeight} mg (${rule.pedsMaxMgPerKgPerDose} mg/kg).`,
          detailEn: `Entered dose (${singleMg} mg) exceeds safe weight-adjusted limit of ${maxAllowedForWeight} mg (${rule.pedsMaxMgPerKgPerDose} mg/kg).`,
          involvedItems: [med.drugName],
          safeAlternative: `${rule.canonicalName} ${maxAllowedForWeight} mg`,
        });
        continue;
      }
    }

    if (singleMg > rule.maxSingleMg) {
      signals.push({
        id: `max-single-dose-${med.drugName}`,
        domain: 'medication_dose',
        severity: 'critical',
        titleAr: `تجاوز الجرعة المفردة القصوى: ${med.drugName}`,
        titleEn: `Max Single Dose Exceeded: ${med.drugName}`,
        detailAr: `الجرعة الواحدة (${singleMg} mg) تتجاوز الحد الأقصى المسموح به (${rule.maxSingleMg} mg) لدواء ${rule.canonicalName}.`,
        detailEn: `Single dose (${singleMg} mg) exceeds maximum recommended (${rule.maxSingleMg} mg) for ${rule.canonicalName}.`,
        involvedItems: [med.drugName],
        safeAlternative: rule.safeAlternative,
      });
    } else if (dailyMg > rule.maxDailyMg) {
      signals.push({
        id: `max-daily-dose-${med.drugName}`,
        domain: 'medication_dose',
        severity: 'high',
        titleAr: `تجاوز الجرعة اليومية التراكمية: ${med.drugName}`,
        titleEn: `Max Daily Dose Exceeded: ${med.drugName}`,
        detailAr: `إجمالي الجرعة اليومية المقدرة (${dailyMg} mg/day) يتجاوز السقف اليومي (${rule.maxDailyMg} mg/day).`,
        detailEn: `Estimated daily dose (${dailyMg} mg/day) exceeds daily ceiling (${rule.maxDailyMg} mg/day).`,
        involvedItems: [med.drugName],
        safeAlternative: rule.safeAlternative,
      });
    }
  }

  // ==========================================================================
  // 3. DRUG-DRUG INTERACTIONS (ACTIVE + CHRONIC HOME MEDICATIONS)
  // ==========================================================================
  const allMedNamesLower = allMeds.map((m) =>
    `${m.drugName} ${m.genericName || ''}`.toLowerCase()
  );

  const hasDrug = (tokens: string[]) =>
    allMedNamesLower.some((name) => tokens.some((t) => name.includes(t)));

  // Warfarin + NSAIDs / Aspirin
  if (
    hasDrug(['warfarin', 'coumadin', 'وارفارين']) &&
    hasDrug(['ibuprofen', 'diclofenac', 'voltaren', 'cataflam', 'naproxen', 'celecoxib', 'etoricoxib', 'aspirin', 'ketorolac', 'بروفين', 'فولتارين'])
  ) {
    signals.push({
      id: 'ddi-warfarin-nsaid',
      domain: 'drug_interaction',
      severity: 'critical',
      titleAr: 'تداخل دوائي خطير: Warfarin + مضادات الالتهاب (NSAIDs)',
      titleEn: 'Major DDI: Warfarin + NSAIDs / Aspirin',
      detailAr: 'الجمع بين الوارفارين ومضادات الالتهاب غير الستيرويدية يرفع خطر النزف الهضمي والجهازي بشكل حاد.',
      detailEn: 'Concurrent Warfarin and NSAIDs markedly elevates risk of severe gastrointestinal and systemic hemorrhage.',
      involvedItems: ['Warfarin', 'NSAIDs'],
      safeAlternative: 'Paracetamol 500 mg',
    });
  }

  // Nitrates + PDE5 Inhibitors
  if (
    hasDrug(['nitroglycerin', 'isosorbide', 'mononitrate', 'dinitrate', 'angised']) &&
    hasDrug(['sildenafil', 'tadalafil', 'vardenafil', 'viagra', 'cialis'])
  ) {
    signals.push({
      id: 'ddi-nitrate-pde5',
      domain: 'drug_interaction',
      severity: 'critical',
      titleAr: 'مضاد استطباب مطلق: Nitrates + مثبطات PDE5',
      titleEn: 'Absolute Contraindication: Nitrates + PDE5 Inhibitors',
      detailAr: 'يسبب هبوطاً حاداً ومهدداً للحياة في ضغط الدم الشرياني.',
      detailEn: 'Co-administration causes profound, life-threatening arterial hypotension.',
      involvedItems: ['Nitrates', 'PDE5 Inhibitor'],
    });
  }

  // SSRIs + Tramadol
  if (
    hasDrug(['sertraline', 'fluoxetine', 'escitalopram', 'citalopram', 'paroxetine', 'venlafaxine']) &&
    hasDrug(['tramadol', 'ترامادول'])
  ) {
    signals.push({
      id: 'ddi-ssri-tramadol',
      domain: 'drug_interaction',
      severity: 'high',
      titleAr: 'خطر متلازمة السيروتونين: SSRI + Tramadol',
      titleEn: 'Serotonin Syndrome & Seizure Risk: SSRI + Tramadol',
      detailAr: 'يزيد الترامادول مع مثبطات استرداد السيروتونين من خطر متلازمة السيروتونين والاختلاجات.',
      detailEn: 'Combining Tramadol with serotonergic antidepressants increases serotonin toxicity and seizure risk.',
      involvedItems: ['SSRI', 'Tramadol'],
      safeAlternative: 'Paracetamol 1000 mg',
    });
  }

  // ==========================================================================
  // 4. RENAL (eGFR) & HEPATIC IMPAIRMENT GUARDRAILS
  // ==========================================================================
  if (typeof ctx.patientEgfr === 'number' && ctx.patientEgfr > 0) {
    if (
      ctx.patientEgfr < 60 &&
      activeMeds.some((m) =>
        ['ibuprofen', 'diclofenac', 'voltaren', 'cataflam', 'naproxen', 'celecoxib', 'etoricoxib', 'ketorolac', 'بروفين', 'فولتارين'].some((t) =>
          m.drugName.toLowerCase().includes(t)
        )
      )
    ) {
      signals.push({
        id: 'renal-nsaid-egfr',
        domain: 'renal_hepatic',
        severity: ctx.patientEgfr < 30 ? 'critical' : 'high',
        titleAr: `تحذير وظائف الكلى (eGFR ${ctx.patientEgfr}): تجنب NSAIDs`,
        titleEn: `Renal Impairment Alert (eGFR ${ctx.patientEgfr}): Avoid NSAIDs`,
        detailAr: `انخفاض معدل الترشيح الكبيبي (eGFR = ${ctx.patientEgfr} mL/min) يجعل مضادات الالتهاب غير الستيرويدية عالية الخطورة لإحداث قصور كلوي حاد.`,
        detailEn: `Reduced eGFR (${ctx.patientEgfr} mL/min) puts patient at high risk of NSAID-induced acute kidney injury.`,
        involvedItems: [`eGFR ${ctx.patientEgfr}`, 'NSAIDs'],
        safeAlternative: 'Paracetamol 500 mg',
      });
    }

    if (
      ctx.patientEgfr < 30 &&
      activeMeds.some((m) =>
        ['metformin', 'glucophage', 'ميتفورمين', 'غلوكوفاج'].some((t) =>
          m.drugName.toLowerCase().includes(t)
        )
      )
    ) {
      signals.push({
        id: 'renal-metformin-egfr',
        domain: 'renal_hepatic',
        severity: 'critical',
        titleAr: `مضاد استطباب كلوي (eGFR ${ctx.patientEgfr}): Metformin`,
        titleEn: `Renal Contraindication (eGFR ${ctx.patientEgfr}): Metformin`,
        detailAr: 'يُمنع استخدام الميتفورمين عندما يكون eGFR أقل من 30 mL/min لخطر الحماض اللاكتيكي.',
        detailEn: 'Metformin is contraindicated when eGFR < 30 mL/min due to lactic acidosis risk.',
        involvedItems: [`eGFR ${ctx.patientEgfr}`, 'Metformin'],
      });
    }
  }

  if (
    ctx.hasHepaticImpairment &&
    activeMeds.some((m) =>
      ['paracetamol', 'panadol', 'atorvastatin', 'rosuvastatin', 'simvastatin', 'methotrexate'].some((t) =>
        m.drugName.toLowerCase().includes(t)
      )
    )
  ) {
    signals.push({
      id: 'hepatic-impairment-alert',
      domain: 'renal_hepatic',
      severity: 'caution',
      titleAr: 'تنبيه القصور الكبدي: مراجعة الجرعة الكبدية',
      titleEn: 'Hepatic Impairment Caution: Review Hepatically Cleared Drugs',
      detailAr: 'المريض لديه قصور كبدي مسجل؛ يُرجى خفض الجرعة اليومية القصوى للباراسيتامول (≤ 2g/day) ومراقبة إنزيمات الكبد.',
      detailEn: 'Patient has documented hepatic impairment; limit Paracetamol to ≤ 2g/day and monitor LFTs.',
      involvedItems: ['Hepatic Impairment'],
    });
  }

  // ==========================================================================
  // 5. PREGNANCY & LACTATION TERATOGENICITY GUARDRAILS
  // ==========================================================================
  if (ctx.isPregnant && activeMeds.length > 0) {
    const teratogenicTokens = [
      'isotretinoin',
      'roaccutane',
      'valproate',
      'depakine',
      'warfarin',
      'methotrexate',
      'doxycycline',
      'tetracycline',
      'ciprofloxacin',
      'levofloxacin',
      'lisinopril',
      'enalapril',
      'losartan',
      'valsartan',
      'atorvastatin',
      'rosuvastatin',
      'misoprostol',
    ];
    for (const med of activeMeds) {
      const lower = med.drugName.toLowerCase();
      if (teratogenicTokens.some((t) => lower.includes(t))) {
        signals.push({
          id: `pregnancy-teratogen-${med.drugName}`,
          domain: 'pregnancy_lactation',
          severity: 'critical',
          titleAr: `ممنوع أثناء الحمل (Teratogenic Risk): ${med.drugName}`,
          titleEn: `Contraindicated in Pregnancy: ${med.drugName}`,
          detailAr: `دواء (${med.drugName}) يحمل خطورة تشويهية أو سمية جنينية مؤكدة أثناء الحمل.`,
          detailEn: `${med.drugName} carries established teratogenic or fetal toxicity risk during pregnancy.`,
          involvedItems: ['Pregnancy', med.drugName],
        });
      } else if (
        ['ibuprofen', 'diclofenac', 'voltaren', 'cataflam', 'naproxen', 'celecoxib'].some((t) =>
          lower.includes(t)
        )
      ) {
        signals.push({
          id: `pregnancy-nsaid-${med.drugName}`,
          domain: 'pregnancy_lactation',
          severity: 'high',
          titleAr: `تحذير الحمل: تجنب مضادات الالتهاب (${med.drugName})`,
          titleEn: `Pregnancy Warning: Avoid NSAIDs (${med.drugName})`,
          detailAr: 'مضادات الالتهاب غير الستيرويدية قد تسبب قلة السائل الأمنيوسي والانغلاق المبكر للقناة الشريانية.',
          detailEn: 'NSAIDs during pregnancy risk oligohydramnios and premature ductus arteriosus closure.',
          involvedItems: ['Pregnancy', med.drugName],
          safeAlternative: 'Paracetamol 500 mg',
        });
      }
    }
  }

  // ==========================================================================
  // 6. VITAL SIGNS & TRIAGE RED FLAGS
  // ==========================================================================
  if (ctx.vitalSigns) {
    const bpMatch = (ctx.vitalSigns.bp || '').match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (bpMatch) {
      const sbp = parseInt(bpMatch[1], 10);
      const dbp = parseInt(bpMatch[2], 10);
      if (sbp >= 180 || dbp >= 120) {
        signals.push({
          id: 'vital-htn-crisis',
          domain: 'vital_red_flag',
          severity: 'critical',
          titleAr: `أزمة ارتفاع ضغط الدم الحادة (${sbp}/${dbp} mmHg)`,
          titleEn: `Hypertensive Crisis Alert (${sbp}/${dbp} mmHg)`,
          detailAr: 'قراءة ضغط الدم تتجاوز 180/120 mmHg؛ يُرجى تقييم أعراض أذية الأعضاء الانتهائية فوراً.',
          detailEn: 'Blood pressure ≥ 180/120 mmHg; immediately evaluate for acute target-organ damage.',
          involvedItems: [`BP ${sbp}/${dbp}`],
          suggestedOrders: [
            { name: '12-Lead ECG', category: 'lab' },
            { name: 'Renal Function & Electrolytes (RFT)', category: 'lab' },
          ],
        });
      } else if (sbp > 0 && sbp < 90) {
        signals.push({
          id: 'vital-hypotension',
          domain: 'vital_red_flag',
          severity: 'critical',
          titleAr: `هبوط ضغط الدم الشرياني (${sbp}/${dbp} mmHg)`,
          titleEn: `Hypotension Red Flag (${sbp}/${dbp} mmHg)`,
          detailAr: 'الضغط الانقباضي أقل من 90 mmHg — تقييم علامات الصدمة أو الجفاف أو النزف.',
          detailEn: 'Systolic BP < 90 mmHg — assess immediately for shock, sepsis, or hypovolemia.',
          involvedItems: [`BP ${sbp}/${dbp}`],
        });
      }
    }

    const spo2 = parseFloat(ctx.vitalSigns.spo2 || '');
    if (!Number.isNaN(spo2) && spo2 > 0 && spo2 < 92) {
      signals.push({
        id: 'vital-hypoxia',
        domain: 'vital_red_flag',
        severity: 'critical',
        titleAr: `نقص الأكسجة الدموية (SpO₂ ${spo2}%)`,
        titleEn: `Hypoxemia Alert (SpO₂ ${spo2}%)`,
        detailAr: `تشبع الأكسجين (${spo2}%) أقل من الحد الآمن 92% — يستوجب دعماً بالأكسجين وتقييماً تنفسياً عاجلاً.`,
        detailEn: `Oxygen saturation (${spo2}%) is below 92% — requires immediate oxygen support and respiratory evaluation.`,
        involvedItems: [`SpO₂ ${spo2}%`],
        suggestedOrders: [{ name: 'Chest X-Ray (PA)', category: 'radiology' }],
      });
    }

    const temp = parseFloat(ctx.vitalSigns.temp || '');
    if (!Number.isNaN(temp) && temp >= 38.0) {
      if (ctx.patientAgeYears !== undefined && ctx.patientAgeYears < 0.25) {
        signals.push({
          id: 'vital-neonatal-fever',
          domain: 'vital_red_flag',
          severity: 'critical',
          titleAr: `حمى عند رضيع دون 3 أشهر (${temp}°C)`,
          titleEn: `Febrile Infant < 3 Months (${temp}°C)`,
          detailAr: 'الحرارة ≥ 38.0°C عند رضيع أصغر من 90 يوماً تُعد علامة خطر تستدعي استقصاء الإنتان الكامل.',
          detailEn: 'Temperature ≥ 38.0°C in an infant under 3 months requires urgent serious bacterial infection workup.',
          involvedItems: [`Temp ${temp}°C`],
          suggestedOrders: [
            { name: 'CBC with Differential & CRP', category: 'lab' },
            { name: 'Urinalysis & Urine Culture', category: 'lab' },
          ],
        });
      } else if (temp >= 39.5) {
        signals.push({
          id: 'vital-high-fever',
          domain: 'vital_red_flag',
          severity: 'high',
          titleAr: `ارتفاع حرارة شديد (${temp}°C)`,
          titleEn: `High-Grade Fever (${temp}°C)`,
          detailAr: 'حرارة مرتفعة ≥ 39.5°C — يُرجى تحري البؤرة الإنتانية وضمان الإماهة.',
          detailEn: 'High fever ≥ 39.5°C — evaluate infectious source and ensure adequate hydration.',
          involvedItems: [`Temp ${temp}°C`],
        });
      }
    }

    const rbs = parseFloat(ctx.vitalSigns.rbs || '');
    if (!Number.isNaN(rbs) && rbs > 0) {
      if (rbs < 70) {
        signals.push({
          id: 'vital-hypoglycemia',
          domain: 'vital_red_flag',
          severity: 'critical',
          titleAr: `هبوط سكر الدم الحاد (RBS ${rbs} mg/dL)`,
          titleEn: `Hypoglycemia Alert (RBS ${rbs} mg/dL)`,
          detailAr: 'سكر الدم أقل من 70 mg/dL — إعطاء غلوكوز فوري ومراجعة جرعات خافضات السكر.',
          detailEn: 'Blood glucose < 70 mg/dL — administer fast-acting glucose immediately and review hypoglycemic agents.',
          involvedItems: [`RBS ${rbs}`],
        });
      } else if (rbs >= 300) {
        signals.push({
          id: 'vital-hyperglycemia',
          domain: 'vital_red_flag',
          severity: 'high',
          titleAr: `ارتفاع سكر الدم الشديد (RBS ${rbs} mg/dL)`,
          titleEn: `Severe Hyperglycemia (RBS ${rbs} mg/dL)`,
          detailAr: 'سكر الدم ≥ 300 mg/dL — يُنصح بنفي الحماض الكيتوني السكري (DKA) وفحص الكيتونات.',
          detailEn: 'Blood glucose ≥ 300 mg/dL — rule out DKA/HHS and check serum/urine ketones.',
          involvedItems: [`RBS ${rbs}`],
          suggestedOrders: [
            { name: 'HbA1c', category: 'lab' },
            { name: 'Urinalysis (Ketones) & Electrolytes', category: 'lab' },
          ],
        });
      }
    }
  }

  // ==========================================================================
  // 7. CLINICAL WORKUP & DDx DECISION SUPPORT PROMPTS
  // ==========================================================================
  const clinicalText = `${ctx.chiefComplaint || ''} ${ctx.currentDiagnosis || ''}`.toLowerCase();
  if (clinicalText.trim().length >= 3) {
    if (
      (clinicalText.includes('chest pain') || clinicalText.includes('ألم صدر') || clinicalText.includes('الم صدر')) &&
      !signals.some((s) => s.id === 'ddx-chest-pain')
    ) {
      signals.push({
        id: 'ddx-chest-pain',
        domain: 'ddx_workup',
        severity: 'high',
        titleAr: 'بروتوكول ألم الصدر: نفي المتلازمة الإكليلية الحادة (ACS)',
        titleEn: 'Chest Pain Workup: Rule Out Acute Coronary Syndrome',
        detailAr: 'عند تقييم ألم الصدر، يُوصى بإجراء تخطيط قلب كهربائي (ECG) وتروبونين لنفي الأسباب القلبية الحادة.',
        detailEn: 'When evaluating chest pain, obtain 12-Lead ECG and High-Sensitivity Troponin to exclude ACS.',
        suggestedOrders: [
          { name: '12-Lead ECG', category: 'lab' },
          { name: 'High-Sensitivity Troponin I', category: 'lab' },
        ],
      });
    } else if (
      clinicalText.includes('diabetes') ||
      clinicalText.includes('سكري') ||
      clinicalText.includes('dm')
    ) {
      signals.push({
        id: 'ddx-diabetes-workup',
        domain: 'ddx_workup',
        severity: 'info',
        titleAr: 'متابعة السكري الدورية (ADA Guidelines)',
        titleEn: 'Diabetes Mellitus Workup (ADA Standards)',
        detailAr: 'يُوصى بتقييم السكر التراكمي (HbA1c)، وظائف الكلى، ونسبة الألبومين إلى الكرياتينين في البول.',
        detailEn: 'Recommended glycemic and microvascular screening: HbA1c, eGFR, and Urine ACR.',
        suggestedOrders: [
          { name: 'HbA1c', category: 'lab' },
          { name: 'Renal Function & Urine ACR', category: 'lab' },
        ],
      });
    } else if (
      clinicalText.includes('appendic') ||
      clinicalText.includes('زائدة') ||
      clinicalText.includes('rlq')
    ) {
      signals.push({
        id: 'ddx-appendicitis',
        domain: 'ddx_workup',
        severity: 'caution',
        titleAr: 'تقييم الاشتباه بالتهاب الزائدة الدودية (Alvarado Score)',
        titleEn: 'Suspected Acute Appendicitis Workup',
        detailAr: 'يُوصى بطلب تعداد الدم الكامل (CBC) والبروتين التفاعلي (CRP) وسونار البطن والحوض.',
        detailEn: 'Obtain CBC with differential, CRP, and Abdominal/Pelvic Ultrasound.',
        suggestedOrders: [
          { name: 'CBC & CRP', category: 'lab' },
          { name: 'Abdominal & Pelvic Ultrasound', category: 'radiology' },
        ],
      });
    }
  }

  return signals;
}
