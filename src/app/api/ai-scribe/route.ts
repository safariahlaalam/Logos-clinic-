import { NextRequest, NextResponse } from 'next/server';

interface PatientContextPayload {
  patientName?: string;
  age?: string;
  sex?: string;
  allergies?: string;
  chronicConditions?: string;
  diagnosis?: string;
  chiefComplaint?: string;
  examNotes?: string;
  medications?: string[];
}

interface AiRequestBody {
  mode?:
    | 'clinical-chat'
    | 'scribe'
    | 'differential'
    | 'orders-advisor'
    | 'drug-alternatives'
    | 'voice-structure';
  question?: string;
  transcript?: string;
  specialtyId?: string;
  specialtyNameAr?: string;
  patientContext?: PatientContextPayload;
}

interface DifferentialItem {
  condition: string;
  probability: 'مرتفع' | 'متوسط' | 'يجب استبعاده';
  keySigns: string;
  redFlags?: string;
}

interface DrugAlertItem {
  severity: 'high' | 'moderate';
  title: string;
  mechanism: string;
  alternatives: string[];
}

/**
 * 1. محرك التشخيص التفريقي التفاعلي عند إدخال الشكوى الرئيسية (Chief Complaint)
 */
function buildLocalDifferential(
  chiefComplaint: string,
  specialtyNameAr: string,
  ctx?: PatientContextPayload
): {
  differentials: DifferentialItem[];
  summary: string;
  sources: string[];
} {
  const text = `${chiefComplaint} ${ctx?.examNotes || ''}`.toLowerCase();

  if (
    text.includes('صدر') ||
    text.includes('chest') ||
    text.includes('خفقان') ||
    text.includes('ضيق نفس')
  ) {
    return {
      summary: 'ألم صدري أو ضيق تنفس — الأولوية لاستبعاد الأسباب القلبية والرئوية الحادة.',
      differentials: [
        {
          condition: 'Acute Coronary Syndrome (Angina / MI)',
          probability: 'يجب استبعاده',
          keySigns: 'ألم ضاغط خلف القص ينتشر للذراع الأيسر أو الفك مع تعرق',
          redFlags: 'تغيرات ST في تخطيط القلب أو ارتفاع Troponin',
        },
        {
          condition: 'GERD / Esophageal Spasm',
          probability: 'مرتفع',
          keySigns: 'حرقة تزداد بعد الطعام أو الاستلقاء وتتحسن بمضادات الحموضة',
        },
        {
          condition: 'Musculoskeletal Chest Pain (Costochondritis)',
          probability: 'متوسط',
          keySigns: 'ألم موضعي يزداد بالضغط على جدار الصدر أو الحركة',
        },
      ],
      sources: ['UpToDate: Evaluation of Chest Pain', 'ESC Guidelines'],
    };
  }

  if (
    text.includes('بطن') ||
    text.includes('مغص') ||
    text.includes('مرارة') ||
    text.includes('abdominal') ||
    text.includes('أيمن')
  ) {
    return {
      summary: 'ألم بطني — يُنصح بتحديد الموقع التشريحي (RUQ / RLQ / Epigastric) وعلاقته بالطعام.',
      differentials: [
        {
          condition: 'Acute Cholecystitis / Biliary Colic',
          probability: 'مرتفع',
          keySigns: 'ألم الربع العلوي الأيمن (RUQ) بعد وجبة دسمة + علامة Murphy إيجابية',
          redFlags: 'حمى، يرقان، أو ارتفاع كريات الدم البيضاء',
        },
        {
          condition: 'Acute Appendicitis',
          probability: 'يجب استبعاده',
          keySigns: 'ألم يبدأ حول السرة ثم ينتقل للحفرة الحرقفية اليمنى (RLQ) مع فقدان شهية',
          redFlags: 'صلابة جدار البطن (Rebound Tenderness)',
        },
        {
          condition: 'Peptic Ulcer Disease / Gastritis',
          probability: 'متوسط',
          keySigns: 'ألم شرسوفي مرتبط بالجوع أو تناول المسكنات (NSAIDs)',
        },
      ],
      sources: ['Sabiston Textbook of Surgery', 'UpToDate: Acute Abdominal Pain'],
    };
  }

  if (
    text.includes('سن') ||
    text.includes('ضرس') ||
    text.includes('لثة') ||
    text.includes('tooth') ||
    text.includes('خراج')
  ) {
    return {
      summary: 'ألم سني أو وجهي — تقييم حيوية اللب السني ووجود انتباج حول الذروة.',
      differentials: [
        {
          condition: 'Irreversible Pulpitis',
          probability: 'مرتفع',
          keySigns: 'ألم حاد نابض يشتد ليلاً ومع المشروبات الساخنة والباردة',
        },
        {
          condition: 'Acute Apical Abscess',
          probability: 'يجب استبعاده',
          keySigns: 'ألم شديد عند العض والقرع (Percussion +) مع تورم موضعي',
          redFlags: 'انتشار التورم لقاع الفم أو صعوبة البلع (Ludwig Angina)',
        },
        {
          condition: 'Pericoronitis (Impacted 3rd Molar)',
          probability: 'متوسط',
          keySigns: 'التهاب اللثة المغطية لضرس العقل مع تحدد فتح الفم (Trismus)',
        },
      ],
      sources: ['AAE Endodontic Guidelines', 'Oxford Handbook of Clinical Dentistry'],
    };
  }

  if (
    text.includes('درقية') ||
    text.includes('رقبة') ||
    text.includes('عقدة') ||
    text.includes('thyroid') ||
    text.includes('كتلة')
  ) {
    return {
      summary: 'تضخم أو كتلة عنقية/درقية — تقييم الوظيفة الهرمونية (TSH) وخصائص السونار (TI-RADS).',
      differentials: [
        {
          condition: 'Multinodular Goiter / Benign Thyroid Nodule',
          probability: 'مرتفع',
          keySigns: 'كتلة تتحرك مع البلع بدون اعتلال عقد لمفاوية مريب',
        },
        {
          condition: 'Papillary / Follicular Thyroid Carcinoma',
          probability: 'يجب استبعاده',
          keySigns: 'عقدة صلبة سريعة النمو أو تكلسات دقيقة بالسونار',
          redFlags: 'بحة صوت حديثة أو عقد لمفاوية عنقية صلبة',
        },
        {
          condition: 'Subacute Thyroiditis',
          probability: 'متوسط',
          keySigns: 'ألم باللمس في الغدة الدرقية يسبقها التهاب فيروسي علوي',
        },
      ],
      sources: ['ATA Thyroid Nodule Guidelines', 'UpToDate'],
    };
  }

  return {
    summary: `تحليل أولي للشكوى (${chiefComplaint}) ضمن اختصاص ${specialtyNameAr}:`,
    differentials: [
      {
        condition: `Primary ${specialtyNameAr} Presentation`,
        probability: 'مرتفع',
        keySigns: 'مطابقة الأعراض السريرية مع الفحص الموضعي والعلامات الحيوية',
      },
      {
        condition: 'Infectious / Inflammatory Etiology',
        probability: 'متوسط',
        keySigns: 'التحري عن الحرارة، التورم الموضعي، أو ارتفاع مؤشرات الالتهاب',
      },
      {
        condition: 'Acute Red-Flag Pathology',
        probability: 'يجب استبعاده',
        keySigns: 'استبعاد المضاعفات الحادة قبل تثبيت الخطة العلاجية التحفظية',
      },
    ],
    sources: ['UpToDate Clinical Decision Support', 'NICE Clinical Guidelines'],
  };
}

/**
 * 2. مستشار الفحوصات: يقترح التحاليل المخبرية، الأشعة، والهيستوباثولوجي (Histopathology)
 */
function buildLocalOrdersAdvisor(
  diagnosis: string,
  chiefComplaint: string,
  specialtyNameAr: string
) {
  const combined = `${diagnosis} ${chiefComplaint} ${specialtyNameAr}`.toLowerCase();

  if (
    combined.includes('جراحة') ||
    combined.includes('كتلة') ||
    combined.includes('ورم') ||
    combined.includes('استئصال') ||
    combined.includes('dermatology') ||
    combined.includes('جلدية') ||
    combined.includes('درقية') ||
    combined.includes('مرارة')
  ) {
    return {
      labs: ['CBC', 'PT / PTT / INR', 'RFT & LFT', 'FBS / HbA1c', 'Viral Screen (HBsAg, HCV, HIV)'],
      radiology: ['Targeted Ultrasound (High-Resolution)', 'Contrast CT Scan (if deep/mass)'],
      histopathology: [
        'Excisional / Incisional Biopsy — Histopathology (H&E)',
        'FNAC (Fine Needle Aspiration Cytology) للعقد والكتل',
        'IHC (Immunohistochemistry) عند الحاجة لتحديد نمط الخلايا',
      ],
      rationale:
        'يُنصح بإرسال أي عينة مستأصلة أو آفة مشتبهة إلى الفحص النسيجي (Histopathology) مع تقييم التخثر قبل التداخل.',
      sources: ['CAP Pathology Protocols', 'NICE Surgical Guidelines'],
    };
  }

  if (combined.includes('أسنان') || combined.includes('dent')) {
    return {
      labs: ['FBS (للمرضى السكريين قبل الجراحة)', 'PT / INR (لمرضى المميعات)'],
      radiology: ['Periapical Digital X-Ray', 'OPG Panoramic X-Ray', 'CBCT 3D (للزراعة والأعصاب)'],
      histopathology: [
        'Oral Soft Tissue Biopsy (لأي قرحة فموية مستمرة أكثر من أسبوعين)',
        'Periapical Cyst / Granuloma Histopathology بعد الاستئصال',
      ],
      rationale:
        'التصوير الشعاعي الموجه يحدد طول الجذر وعلاقته بالقناة السنية، بينما الخزعة النسيجية ضرورية للآفات المزمنة.',
      sources: ['ADA Radiographic Guidelines', 'AAOMS'],
    };
  }

  return {
    labs: ['CBC', 'CRP & ESR', 'FBS', 'Renal & Liver Function (RFT / LFT)'],
    radiology: ['Targeted Ultrasound', 'Plain X-Ray / CT as clinically indicated'],
    histopathology: ['Tissue Biopsy / Cytology (في حال وجود كتلة أو آفة مزمنة غير مستجيبة)'],
    rationale: `حزمة الاستقصاءات الموصى بها لتأكيد التشخيص (${diagnosis || chiefComplaint || specialtyNameAr}).`,
    sources: ['UpToDate', 'WHO Essential Diagnostics'],
  };
}

/**
 * 3. محرك فحص التداخلات الدوائية واقتراح البدائل العلاجية الآمنة
 */
function buildLocalDrugAlternatives(
  medications: string[],
  allergies: string
): {
  hasAlert: boolean;
  severity: 'high' | 'moderate' | 'none';
  alerts: DrugAlertItem[];
  sources: string[];
} {
  const joined = medications.join(' ').toLowerCase();
  const allergyLower = (allergies || '').toLowerCase();
  const alerts: DrugAlertItem[] = [];

  if (
    allergyLower.includes('penicillin') ||
    allergyLower.includes('بنسلين') ||
    allergyLower.includes('amoxicillin')
  ) {
    if (
      joined.includes('amoxicillin') ||
      joined.includes('augmentin') ||
      joined.includes('ampicillin')
    ) {
      alerts.push({
        severity: 'high',
        title: 'تحذير تحسس خطير: مجموعة البنسلين (Penicillin Allergy)',
        mechanism: 'المريض لديه تحسس مسجل من البنسلين، وإعطاء Amoxicillin/Augmentin قد يسبب صدمة تحسسية.',
        alternatives: [
          'Azithromycin 500mg (1×1 لمدة 3-5 أيام)',
          'Clindamycin 300mg (1×3 — خيار ممتاز لطب الأسنان والعظام)',
          'Doxycycline 100mg (1×2 بعد الطعام)',
        ],
      });
    }
  }

  if (
    (joined.includes('ibuprofen') ||
      joined.includes('diclofenac') ||
      joined.includes('naproxen') ||
      joined.includes('ketoprofen') ||
      joined.includes('meloxicam')) &&
    (joined.includes('aspirin') ||
      joined.includes('warfarin') ||
      joined.includes('clopidogrel') ||
      joined.includes('apixaban'))
  ) {
    alerts.push({
      severity: 'high',
      title: 'تداخل نزفي: مضاد التهاب (NSAID) مع مميع دم',
      mechanism: 'الجمع بين NSAIDs ومضادات الصفيحات أو المميعات يضاعف خطر النزف الهضمي الحاد.',
      alternatives: [
        'Paracetamol 500mg-1000mg (آمن على المعدة والتخثر)',
        'إضافة Esomeprazole 40mg صباحاً قبل الطعام كحماية معدية إذا كان المسكن ضرورياً',
        'Celecoxib 200mg (أقل تأثيراً على الصفيحات والمعدة)',
      ],
    });
  }

  if (
    (joined.includes('azithromycin') ||
      joined.includes('clarithromycin') ||
      joined.includes('ciprofloxacin') ||
      joined.includes('levofloxacin')) &&
    (joined.includes('atorvastatin') || joined.includes('simvastatin'))
  ) {
    alerts.push({
      severity: 'moderate',
      title: 'تداخل استقلابي: مضاد حيوي مع دواء الكوليسترول (Statin)',
      mechanism: 'يثبط إنزيم CYP3A4 مما يرفع تركيز الستاتين وقد يسبب آلاماً عضلية (Myopathy).',
      alternatives: [
        'إيقاف الـ Statin مؤقتاً خلال أيام المضاد الحيوي (5-7 أيام)',
        'استبدال Simvastatin بـ Rosuvastatin الأقل تأثراً بالتداخل',
      ],
    });
  }

  if (
    joined.includes('ibuprofen') &&
    (joined.includes('lisinopril') ||
      joined.includes('enalapril') ||
      joined.includes('valsartan') ||
      joined.includes('losartan'))
  ) {
    alerts.push({
      severity: 'moderate',
      title: 'تداخل ضغط الدم والكلى (NSAID + ACEi/ARB)',
      mechanism: 'قد يقلل البروفين من فعالية خافضات الضغط ويزيد العبء على التروية الكلوية.',
      alternatives: [
        'Paracetamol 1g عند الحاجة كخيار أول',
        'استخدام المسكن لأقصر مدة ممكنة (3 أيام) مع شرب السوائل',
      ],
    });
  }

  return {
    hasAlert: alerts.length > 0,
    severity: alerts.some((a) => a.severity === 'high')
      ? 'high'
      : alerts.length > 0
      ? 'moderate'
      : 'none',
    alerts,
    sources: ['Lexicomp Drug Interactions', 'BNF Clinical Formulary'],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AiRequestBody;
    const mode = body.mode || 'clinical-chat';
    const specialtyNameAr = body.specialtyNameAr || 'الطب العام';
    const ctx = body.patientContext;

    // 1. وضع التشخيص التفريقي التفاعلي (Differential Diagnosis Co-Pilot)
    if (mode === 'differential') {
      const complaint = (ctx?.chiefComplaint || body.question || '').trim();
      if (!complaint) {
        return NextResponse.json({ differentials: [], summary: '', sources: [] });
      }
      const diffResult = buildLocalDifferential(complaint, specialtyNameAr, ctx);
      return NextResponse.json(diffResult);
    }

    // 2. وضع مستشار التحاليل والأشعة والهيستوباثولوجي
    if (mode === 'orders-advisor') {
      const ordersResult = buildLocalOrdersAdvisor(
        ctx?.diagnosis || '',
        ctx?.chiefComplaint || '',
        specialtyNameAr
      );
      return NextResponse.json(ordersResult);
    }

    // 3. وضع فحص التداخلات الدوائية واقتراح البدائل العلاجية
    if (mode === 'drug-alternatives') {
      const drugResult = buildLocalDrugAlternatives(
        ctx?.medications || [],
        ctx?.allergies || ''
      );
      return NextResponse.json(drugResult);
    }

    // 4. وضع تنظيم الإملاء الصوتي الذكي (Voice-to-Template Structuring)
    if (mode === 'voice-structure' || mode === 'scribe') {
      const transcript = (body.transcript || '').trim();
      if (!transcript) {
        return NextResponse.json({ error: 'النص الصوتي فارغ.' }, { status: 400 });
      }

      // تنظيف الكلمات الحشوية وتقسيم النص السريري بذكاء
      const cleaned = transcript
        .replace(/\b(يعني|آآ|امم|طبعا|هسه|زين)\b/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      return NextResponse.json({
        chiefComplaint: cleaned.split('.')[0]?.slice(0, 140) || cleaned,
        clinicalNotes: cleaned,
        diagnosis: ctx?.diagnosis || '',
        suggestedMedications: [],
        suggestedLabs: [],
      });
    }

    // 5. المحادثة السريرية المباشرة (Clinical Chat)
    const question = (body.question || '').trim();
    if (!question) {
      return NextResponse.json(
        { error: 'يرجى كتابة السؤال الطبي أولاً.' },
        { status: 400 }
      );
    }

    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (geminiApiKey) {
      const systemPrompt = `أنت مساعد طبي سريري ذكي موجه للأطباء فقط، تعمل ضمن اختصاص (${specialtyNameAr}). أجب بالعربية الطبية الدقيقة مع أسماء الأدوية والفحوصات بالإنجليزية العلمية القياسية، وأعد JSON حصراً: {"answer": "...", "sources": ["UpToDate", "Lexicomp"]}`;
      const userPrompt = `السؤال: ${question}\nالتشخيص: ${ctx?.diagnosis || 'غير محدد'}\nالأدوية: ${(ctx?.medications || []).join(', ') || 'لا يوجد'}\nالحساسية: ${ctx?.allergies || 'لا يوجد'}`;

      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (geminiRes.ok) {
        const data = await geminiRes.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        try {
          const parsed = JSON.parse(raw);
          return NextResponse.json({
            answer: parsed.answer || raw,
            sources: Array.isArray(parsed.sources) ? parsed.sources : ['UpToDate'],
          });
        } catch {
          return NextResponse.json({ answer: raw, sources: ['UpToDate'] });
        }
      }
    }

    const drugCheck = buildLocalDrugAlternatives(
      ctx?.medications || [],
      ctx?.allergies || ''
    );
    if (drugCheck.hasAlert) {
      const formattedAlerts = drugCheck.alerts
        .map(
          (a) =>
            `• ${a.title}:\n  السبب: ${a.mechanism}\n  البدائل المقترحة: ${a.alternatives.join(' | ')}`
        )
        .join('\n\n');
      return NextResponse.json({
        answer: `تنبيه دوائي مع بدائل علاجية مقترحة:\n\n${formattedAlerts}`,
        sources: drugCheck.sources,
      });
    }

    return NextResponse.json({
      answer: `توصية سريرية لاختصاص (${specialtyNameAr}):\n1. مراجعة العلامات الحيوية ونفي علامات الخطورة (Red Flags).\n2. تأكيد التشخيص عبر الفحوصات الموجهة والهيستوباثولوجي عند وجود آفة أو كتلة.\n3. اختيار العلاج الأنسب بعد التحقق من سوابق التحسس الدوائي.`,
      sources: ['UpToDate Clinical Reference', 'NICE Guidelines'],
    });
  } catch (err) {
    console.error('AI Scribe Route Error:', err);
    return NextResponse.json(
      {
        answer: 'حدث خطأ أثناء معالجة الطلب الطبي. يرجى المحاولة مجدداً.',
        sources: ['Clinical Decision Support'],
      },
      { status: 500 }
    );
  }
}
