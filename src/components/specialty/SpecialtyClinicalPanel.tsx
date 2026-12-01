'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Activity,
  AlertTriangle,
  Box,
  Calculator,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Crosshair,
  Eraser,
  FileCheck2,
  FlaskConical,
  HeartPulse,
  MousePointerClick,
  PenTool,
  Pill,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SpecialtyBlueprint } from '@/config/specialties';
import {
  Anatomy3DModelType,
  DentalToothRecord,
  MedicationItem,
  NextSessionPlan,
  StructuredExamRow,
  SurgicalSiteMark,
} from '@/types/logos';
import { EmrVisitRecord } from '@/lib/emr-db';
import ClinicalCalculatorCard from '@/components/ClinicalCalculatorCard';
import DentalJaw3D from '@/components/specialty/DentalJaw3D';

export interface ClinicalVitalsInput {
  bp: string;
  hr: string;
  temp: string;
  spo2: string;
  weight: string;
  rbs?: string;
}

export type ExtendedAnatomy3DModelType =
  | Anatomy3DModelType
  | 'rib_cage_spine'
  | 'lungs'
  | 'female_reproductive'
  | 'male_reproductive';

interface ExamSchemaItem {
  id?: string;
  parameter: string;
  options: string[];
  defaultFinding?: string;
}

type ExtendedSpecialtyBlueprint = SpecialtyBlueprint & {
  model3DType?: ExtendedAnatomy3DModelType;
  available3DOrgans?: ExtendedAnatomy3DModelType[];
  examTableSchema?: ExamSchemaItem[];
};

interface SpecialtyClinicalPanelProps {
  specialty: SpecialtyBlueprint;
  vitals: ClinicalVitalsInput;
  onChangeVitals: (next: ClinicalVitalsInput) => void;
  specialtyNotes: Record<string, string>;
  onChangeSpecialtyNotes: (next: Record<string, string>) => void;
  surgicalMarks: SurgicalSiteMark[];
  onChangeSurgicalMarks: (next: SurgicalSiteMark[]) => void;
  nextSession: NextSessionPlan;
  onChangeNextSession: (next: NextSessionPlan) => void;
  pastVisits: EmrVisitRecord[];
  onRepeatMedications: (meds: MedicationItem[]) => void;
  patientName: string;
  patientAge: string;
  accentHex?: string;
  examTableRows?: StructuredExamRow[];
  onChangeExamTableRows?: (rows: StructuredExamRow[]) => void;
  dentalRecords?: DentalToothRecord[];
  onChangeDentalRecords?: (records: DentalToothRecord[]) => void;
  onQuickAddLabOrder?: (labName: string) => void;
}

const ANESTHESIA_OPTIONS: Array<{
  id: 'local' | 'regional' | 'general';
  label: string;
}> = [
  { id: 'local', label: 'تخدير موضعي (Local)' },
  { id: 'regional', label: 'تخدير نصفي (Regional)' },
  { id: 'general', label: 'تخدير عام (General)' },
];

const SURGICAL_APPROACH_OPTIONS = [
  'جراحة تنظيرية (Laparoscopic)',
  'جراحة مفتوحة (Open Surgery)',
  'تداخل بالليزر / المنظار الدقيق',
  'إجراء جراحي صغرى (Minor Procedure)',
];

const ASA_CLASS_OPTIONS = [
  { id: 'ASA I', desc: 'سليم صحياً' },
  { id: 'ASA II', desc: 'مرض مزمن مسيطر عليه' },
  { id: 'ASA III', desc: 'مرض جهازي شديد' },
  { id: 'ASA IV', desc: 'خطورة عالية / طارئ' },
];

const PREOP_CHECKLIST_ITEMS = [
  'صيام 8 ساعات قبل العملية (NPO)',
  'فحوصات الدم والتخثر (CBC / PT / INR) مكتملة',
  'تحديد فصيلة الدم وتحضير وحدات دم عند اللزوم',
  'إيقاف مميعات الدم (Aspirin / Warfarin) حسب البروتوكول',
  'إعطاء مضاد حيوي وقائي قبل الشق (Prophylactic Abx)',
  'استشارة التخدير وتخطيط القلب (ECG / CXR) جاهزة',
];

const POSTOP_WOUND_STATUS = [
  'جرح نظيف وجاف (Clean & Dry)',
  'احمرار موضعي خفيف (Mild Erythema)',
  'إفرازات مصلية (Serous Discharge)',
  'إفرازات قيحية / التهاب جرح (Surgical Site Infection)',
  'ورم دموي / تجمع سوائل (Hematoma / Seroma)',
];

const POSTOP_SUTURE_STATUS = [
  'الإبقاء على الغرز والمتابعة',
  'رفع جزئي للغرز اليوم',
  'تم رفع كامل الغرز / الدبابيس',
  'مفجّر جراحي (Drain) فعال — كمية قليلة',
  'تمت إزالة المفجّر الجراحي',
];

const POSTOP_INVESTIGATIONS = [
  'CBC (فحص الهيموغلوبين والكريات البيض بعد العملية)',
  'CRP & Procalcitonin (استبعاد الإنتان بعد الجراحة)',
  'Serum Electrolytes & RFT (الشوارد ووظائف الكلى)',
  'LFT & Bilirubin (بعد عمليات المرارة والقنوات الصفراوية)',
  'Calcium & PTH (بعد استئصال الغدة الدرقية)',
  'Abdominal / Pelvic Ultrasound (نفي تجمع سوائل أو خراج)',
  'Venous Doppler Ultrasound (نفي الخثار الوريدي العميق DVT)',
  'Chest X-Ray Post-Op (بعد جراحة الصدر أو البطن العلوي)',
];

const HISTOPATHOLOGY_STATUS_OPTIONS = [
  'بانتظار نتيجة الزرع النسيجي (Pending)',
  'نتيجة سليمة / حميدة (Benign — Confirmed)',
  'يحتاج متابعة دورية أو علاج تكميلي (Follow-up Needed)',
];

const CARDIO_RISK_CHIPS = [
  'ارتفاع ضغط الدم (HTN)',
  'داء السكري (DM)',
  'تدخين نشط',
  'ارتفاع الدهون',
  'قصة عائلية قلبية',
  'قصور كلوي مزمن',
];

const ORGAN_LABELS_AR: Record<ExtendedAnatomy3DModelType, string> = {
  gallbladder: 'المرارة والقنوات الصفراوية',
  intestines: 'الأمعاء والزائدة الدودية',
  liver: 'الكبد والفصوص الكبدية',
  thyroid: 'الغدة الدرقية والرقبة',
  stomach: 'المعدة والاثني عشر',
  rib_cage_spine: 'القفص الصدري والفقرات',
  heart: 'القلب والشرايين التاجية',
  lungs: 'الرئتان والقصبات الهوائية',
  female_reproductive: 'الرحم والمبايض (الجهاز الأنثوي)',
  male_reproductive: 'الجهاز التناسلي الذكري',
  brain_spine: 'الدماغ والعمود الفقري',
  joint_spine: 'المفاصل والغضاريف',
  urinary_tract: 'الكلى والمسالك البولية',
  body_map: 'خريطة الجسم العامة',
  dental_jaw: 'مخطط الأسنان والفكين',
};

const SURGERY_ORGANS_LIST: ExtendedAnatomy3DModelType[] = [
  'gallbladder',
  'intestines',
  'liver',
  'thyroid',
  'stomach',
  'rib_cage_spine',
  'heart',
  'lungs',
  'female_reproductive',
  'male_reproductive',
  'urinary_tract',
];

const OBGYN_ORGANS_LIST: ExtendedAnatomy3DModelType[] = [
  'female_reproductive',
  'urinary_tract',
  'intestines',
];

const UROLOGY_ORGANS_LIST: ExtendedAnatomy3DModelType[] = [
  'male_reproductive',
  'urinary_tract',
];

function resolveDefaultOrgan(
  spec: ExtendedSpecialtyBlueprint
): ExtendedAnatomy3DModelType {
  if (spec.model3DType) return spec.model3DType;
  const id = (spec.id || '').toLowerCase();
  if (id.includes('dent')) return 'dental_jaw';
  if (spec.category === 'obgyn' || id.includes('obgyn') || id.includes('gyn')) {
    return 'female_reproductive';
  }
  if (id.includes('uro') || id.includes('andro')) return 'male_reproductive';
  if (id.includes('nephro')) return 'urinary_tract';
  if (id.includes('cardio')) return 'heart';
  if (id.includes('pulmo') || id.includes('chest') || id.includes('thorac')) {
    return 'lungs';
  }
  if (id.includes('ortho') || id.includes('spine')) return 'rib_cage_spine';
  if (id.includes('neuro')) return 'brain_spine';
  if (id.includes('endo') || id.includes('ent')) return 'thyroid';
  if (id.includes('gastro')) return 'stomach';
  if (id.includes('hepato')) return 'liver';
  if (spec.category === 'surgery') return 'gallbladder';
  if (spec.category === 'internal') return 'heart';
  return 'rib_cage_spine';
}

function getFallbackExamSchema(
  spec: ExtendedSpecialtyBlueprint
): ExamSchemaItem[] {
  if (Array.isArray(spec.examTableSchema) && spec.examTableSchema.length > 0) {
    return spec.examTableSchema;
  }

  const id = (spec.id || '').toLowerCase();
  if (spec.category === 'surgery' || id.includes('surg')) {
    return [
      {
        id: 'abdomen_inspection',
        parameter: 'تأمل البطن والجدار (Inspection)',
        options: [
          'طبيعي ومسطح (Soft & Flat)',
          'انتفاخ بطني (Distended)',
          'ندبة جراحية سابقة',
          'فتق واضح (Visible Hernia)',
        ],
        defaultFinding: 'طبيعي ومسطح (Soft & Flat)',
      },
      {
        id: 'palpation_tenderness',
        parameter: 'الجس والإيلام (Palpation & Tenderness)',
        options: [
          'بطن لين غير مؤلم',
          'إيلام RUQ (Murphy +)',
          'إيلام RLQ (McBurney +)',
          'إيلام شرسوفي (Epigastric)',
          'صلابة دفاعية (Guarding)',
        ],
        defaultFinding: 'بطن لين غير مؤلم',
      },
      {
        id: 'mass_organomegaly',
        parameter: 'الكتل وتضخم الأعضاء (Mass / Organomegaly)',
        options: [
          'لا توجد كتل مجسوسة',
          'عقدة / كتلة درقية متحركة',
          'ضخامة كبدية / طحالية',
          'كتلة موضعية محددة',
        ],
        defaultFinding: 'لا توجد كتل مجسوسة',
      },
      {
        id: 'bowel_sounds',
        parameter: 'أصوات الأمعاء (Bowel Sounds)',
        options: [
          'طبيعية (Normoactive)',
          'متسارعة (Hyperactive)',
          'خافتة / غائبة (Sluggish/Absent)',
        ],
        defaultFinding: 'طبيعية (Normoactive)',
      },
    ];
  }

  if (spec.category === 'obgyn') {
    return [
      {
        id: 'pelvic_ultrasound',
        parameter: 'تقييم الرحم والمبايض بالسونار',
        options: [
          'رحم ومبيضان طبيعيان',
          'كيس مبيض (Ovarian Cyst)',
          'ليف رحمي (Uterine Fibroid)',
          'حمل داخل الرحم سليم',
        ],
        defaultFinding: 'رحم ومبيضان طبيعيان',
      },
      {
        id: 'fetal_wellbeing',
        parameter: 'حيوية الجنين أو الفحص الحوضي',
        options: [
          'نبض الجنين منتظم (FHR 120-160)',
          'فحص حوضي طبيعي بدون إيلام',
          'إيلام حوضي / إفرازات تحتاج علاجاً',
        ],
        defaultFinding: 'فحص حوضي طبيعي بدون إيلام',
      },
    ];
  }

  if (spec.category === 'internal' || id.includes('cardio')) {
    return [
      {
        id: 'heart_sounds',
        parameter: 'إصغاء القلب (Heart Sounds)',
        options: [
          'S1 + S2 منتظم بدون نفخات',
          'نفخة انقباضية (Systolic Murmur)',
          'عدم انتظام ضربات (Irregular)',
          'خبوت أصوات القلب',
        ],
        defaultFinding: 'S1 + S2 منتظم بدون نفخات',
      },
      {
        id: 'chest_auscultation',
        parameter: 'إصغاء الصدر والرئتين (Chest)',
        options: [
          'تهوية متناظرة صافية (Clear)',
          'خراخر قاعدية (Basal Crackles)',
          'وزيز زفيري (Wheezing)',
          'خفوت أصوات تنفسية',
        ],
        defaultFinding: 'تهوية متناظرة صافية (Clear)',
      },
      {
        id: 'peripheral_edema',
        parameter: 'الوذمة المحيطية والتروية (Periphery)',
        options: [
          'لا توجد وذمة / نبض محيطي جيد',
          'وذمة انطباعية ثنائية الجانب (+)',
          'برودة أطراف / ضعف نبض',
        ],
        defaultFinding: 'لا توجد وذمة / نبض محيطي جيد',
      },
    ];
  }

  if (spec.category === 'pediatrics') {
    return [
      {
        id: 'general_hydration',
        parameter: 'النشاط العام والإماهة (Hydration & Tone)',
        options: [
          'نشيط وإماهة جيدة (Well-hydrated)',
          'علامات تجفاف خفيف-متوسط',
          'خمول / هياج (Lethargic/Irritable)',
        ],
        defaultFinding: 'نشيط وإماهة جيدة (Well-hydrated)',
      },
      {
        id: 'ent_chest_peds',
        parameter: 'البلعوم والأذن والصدر (ENT & Chest)',
        options: [
          'بلعوم وصدر سليمين',
          'احتقان لوزتين / أذن وسطى',
          'وزيز / سحب ضلعي (Retractions)',
        ],
        defaultFinding: 'بلعوم وصدر سليمين',
      },
    ];
  }

  return [
    {
      id: 'general_appearance',
      parameter: 'الحالة العامة والوعي (General Appearance)',
      options: [
        'واعي، متعاون، مستقر سريرياً',
        'شحوب / إعياء واضح',
        'ألم حاد يتطلب تداخلاً سريعاً',
      ],
      defaultFinding: 'واعي، متعاون، مستقر سريرياً',
    },
    {
      id: 'local_exam',
      parameter: 'الفحص الموضعي التخصصي (Local Exam)',
      options: [
        'ضمن الحدود الطبيعية',
        'علامات التهاب موضعي (احمرار/تورم)',
        'آفة أو كتلة محددة موثقة',
      ],
      defaultFinding: 'ضمن الحدود الطبيعية',
    },
  ];
}

// ============================================================================
// مكون العارض ثلاثي الأبعاد + الرسم الحر لشرح العملية للمريض (3D + Sketch)
// ============================================================================
interface InteractiveOrgan3DViewerProps {
  organ: ExtendedAnatomy3DModelType;
  accentHex: string;
  marks: SurgicalSiteMark[];
  onSelectZone: (zoneLabel: string, xPercent: number, yPercent: number) => void;
}

const PEN_COLORS = [
  { id: 'incision', label: 'شق / استئصال', hex: '#DC2626' },
  { id: 'scope', label: 'منظار / خياطة', hex: '#2563EB' },
  { id: 'caution', label: 'تنبيه / عصب', hex: '#D97706' },
];

function InteractiveOrgan3DViewer({
  organ,
  accentHex,
  marks,
  onSelectZone,
}: InteractiveOrgan3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transformRef = useRef({ rotX: 0.12, rotY: 0, zoom: 1 });

  const [interactionMode, setInteractionMode] = useState<'3d' | 'draw'>('3d');
  const [penColor, setPenColor] = useState<string>('#DC2626');
  const [hasSketch, setHasSketch] = useState<boolean>(false);

  const [hoveredZone, setHoveredZone] = useState<string | null>(null);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [zoomUi, setZoomUi] = useState<number>(1);
  const [webglOk, setWebglOk] = useState<boolean>(true);

  const isDrawingStrokeRef = useRef<boolean>(false);
  const lastDrawPointRef = useRef<{ x: number; y: number } | null>(null);

  const onSelectZoneRef = useRef(onSelectZone);
  onSelectZoneRef.current = onSelectZone;

  // تهيئة أبعاد لوحة الرسم الشفافة فوق المجسم
  useEffect(() => {
    const canvas = drawCanvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvas.width = rect.width;
        canvas.height = rect.height;
      }
    };
    syncCanvasSize();
    setHasSketch(false);
  }, [organ]);

  const clearSketchCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasSketch(false);
  };

  // بناء وتحديث المشهد ثلاثي الأبعاد
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglOk(false);
      return;
    }

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 300;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 0.08, 7.0);

    scene.add(new THREE.AmbientLight(0xffffff, 1.28));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(4, 6, 7);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.65);
    fillLight.position.set(-5, -3, 5);
    scene.add(fillLight);

    const organGroup = new THREE.Group();
    scene.add(organGroup);

    const clickableMeshes: THREE.Mesh[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const addPart = (
      geo: THREE.BufferGeometry,
      colorHex: number,
      zoneLabel: string,
      pos: [number, number, number],
      rot?: [number, number, number],
      scale?: [number, number, number],
      opacity = 0.94
    ) => {
      geometries.push(geo);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.34,
        metalness: 0.08,
        transparent: opacity < 1,
        opacity,
      });
      materials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
      if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
      mesh.userData = { zoneLabel, baseColor: colorHex };
      organGroup.add(mesh);
      clickableMeshes.push(mesh);
      return mesh;
    };

    if (organ === 'rib_cage_spine') {
      // 1. الفقرات العنقية (C1 - C7)
      addPart(
        new THREE.CylinderGeometry(0.18, 0.21, 0.62, 18),
        0x38bdf8,
        'الفقرات العنقية (Cervical Vertebrae C1–C7)',
        [0, 1.48, -0.45]
      );
      // 2. الفقرات الصدرية العليا (T1 - T6)
      addPart(
        new THREE.CylinderGeometry(0.22, 0.24, 0.72, 18),
        0x0284c7,
        'الفقرات الصدرية العليا (Thoracic T1–T6)',
        [0, 0.78, -0.52]
      );
      // 3. الفقرات الصدرية السفلى (T7 - T12)
      addPart(
        new THREE.CylinderGeometry(0.24, 0.27, 0.75, 18),
        0x0369a1,
        'الفقرات الصدرية السفلى (Thoracic T7–T12)',
        [0, 0.02, -0.52]
      );
      // 4. الفقرات القطنية العليا (L1 - L3)
      addPart(
        new THREE.CylinderGeometry(0.28, 0.3, 0.56, 18),
        0xf59e0b,
        'الفقرات القطنية العليا (Lumbar L1–L3)',
        [0, -0.66, -0.45]
      );
      // 5. الفقرات القطنية السفلى والقرص الغضروفي (L4 - L5)
      addPart(
        new THREE.CylinderGeometry(0.31, 0.33, 0.45, 18),
        0xd97706,
        'الفقرات القطنية الرابعة والخامسة (Lumbar L4–L5 / Disc)',
        [0, -1.18, -0.4]
      );
      // 6. العجز والعصعص (Sacrum & Coccyx)
      addPart(
        new THREE.ConeGeometry(0.36, 0.62, 16),
        0x94a3b8,
        'العجز والعصعص (Sacrum & Coccyx)',
        [0, -1.72, -0.42],
        [Math.PI, 0, 0]
      );

      // 7. عظم القص (Sternum)
      addPart(
        new THREE.BoxGeometry(0.26, 1.25, 0.12),
        0xe2e8f0,
        'عظم القص (Sternum — Manubrium & Body)',
        [0, 0.48, 0.68]
      );

      // 8. الأضلاع اليمنى واليسرى (Right & Left Ribs)
      const ribLevels = [
        { y: 1.02, r: 0.72, num: '1–2' },
        { y: 0.74, r: 0.88, num: '3–4' },
        { y: 0.44, r: 0.96, num: '5–6' },
        { y: 0.14, r: 0.94, num: '7–8' },
        { y: -0.16, r: 0.82, num: '9–10' },
      ];
      ribLevels.forEach((lvl) => {
        // الجانب الأيمن للمريض (يسار المشاهد)
        addPart(
          new THREE.TorusGeometry(lvl.r, 0.055, 10, 26, Math.PI * 0.85),
          0xf1f5f9,
          `الأضلاع اليمنى (Right Ribs ${lvl.num})`,
          [-0.08, lvl.y, 0.08],
          [Math.PI / 2, 0, Math.PI * 0.56],
          [1, 0.72, 1],
          0.88
        );
        // الجانب الأيسر للمريض (يمين المشاهد)
        addPart(
          new THREE.TorusGeometry(lvl.r, 0.055, 10, 26, Math.PI * 0.85),
          0xf1f5f9,
          `الأضلاع اليسرى (Left Ribs ${lvl.num})`,
          [0.08, lvl.y, 0.08],
          [Math.PI / 2, 0, -Math.PI * 0.41],
          [1, 0.72, 1],
          0.88
        );
      });
    } else if (organ === 'lungs') {
      // القصبة الهوائية (Trachea)
      addPart(
        new THREE.CylinderGeometry(0.16, 0.18, 1.15, 18),
        0xcbd5e1,
        'القصبة الهوائية (Trachea)',
        [0, 1.18, 0]
      );
      // الفص العلوي للرئة اليمنى (RUL)
      addPart(
        new THREE.SphereGeometry(0.62, 24, 20),
        0xf472b6,
        'الفص العلوي للرئة اليمنى (Right Upper Lobe - RUL)',
        [-0.78, 0.58, 0],
        undefined,
        [0.85, 0.95, 0.78]
      );
      // الفص المتوسط للرئة اليمنى (RML)
      addPart(
        new THREE.SphereGeometry(0.56, 22, 18),
        0xec4899,
        'الفص المتوسط للرئة اليمنى (Right Middle Lobe - RML)',
        [-0.82, -0.05, 0.12],
        undefined,
        [0.88, 0.72, 0.8]
      );
      // الفص السفلي للرئة اليمنى (RLL)
      addPart(
        new THREE.SphereGeometry(0.66, 24, 20),
        0xdb2777,
        'الفص السفلي للرئة اليمنى (Right Lower Lobe - RLL)',
        [-0.82, -0.68, -0.06],
        undefined,
        [0.92, 0.88, 0.84]
      );
      // الفص العلوي للرئة اليسرى (LUL)
      addPart(
        new THREE.SphereGeometry(0.64, 24, 20),
        0xf472b6,
        'الفص العلوي للرئة اليسرى (Left Upper Lobe - LUL)',
        [0.78, 0.42, 0],
        undefined,
        [0.84, 1.12, 0.78]
      );
      // الفص السفلي للرئة اليسرى (LLL)
      addPart(
        new THREE.SphereGeometry(0.65, 24, 20),
        0xdb2777,
        'الفص السفلي للرئة اليسرى (Left Lower Lobe - LLL)',
        [0.8, -0.58, -0.05],
        undefined,
        [0.88, 0.98, 0.82]
      );
    } else if (organ === 'female_reproductive') {
      // قاع وجسم الرحم (Uterine Fundus & Body)
      addPart(
        new THREE.ConeGeometry(0.76, 1.45, 26),
        0xe11d48,
        'قاع وجسم الرحم (Uterine Fundus & Body)',
        [0, 0.25, 0],
        [Math.PI, 0, 0],
        [1.1, 1, 0.68]
      );
      // عنق الرحم (Cervix)
      addPart(
        new THREE.CylinderGeometry(0.28, 0.32, 0.55, 20),
        0xf43f5e,
        'عنق الرحم (Cervix)',
        [0, -0.68, 0]
      );
      // المهبل (Vaginal Canal)
      addPart(
        new THREE.CylinderGeometry(0.26, 0.28, 0.72, 20),
        0xfb7185,
        'القناة المهبلية (Vaginal Canal)',
        [0, -1.28, 0.04],
        [0.12, 0, 0]
      );
      // قناة فالوب اليمنى (Right Fallopian Tube)
      addPart(
        new THREE.TorusGeometry(0.55, 0.07, 12, 26, Math.PI * 0.85),
        0xfda4af,
        'قناة فالوب اليمنى (Right Fallopian Tube)',
        [-0.95, 0.62, 0],
        [0, 0, Math.PI * 0.15]
      );
      // قناة فالوب اليسرى (Left Fallopian Tube)
      addPart(
        new THREE.TorusGeometry(0.55, 0.07, 12, 26, Math.PI * 0.85),
        0xfda4af,
        'قناة فالوب اليسرى (Left Fallopian Tube)',
        [0.95, 0.62, 0],
        [0, 0, Math.PI * 0.02]
      );
      // المبيض الأيمن (Right Ovary)
      addPart(
        new THREE.SphereGeometry(0.3, 20, 18),
        0xf59e0b,
        'المبيض الأيمن (Right Ovary)',
        [-1.42, 0.32, 0.08],
        undefined,
        [1.25, 0.85, 0.8]
      );
      // المبيض الأيسر (Left Ovary)
      addPart(
        new THREE.SphereGeometry(0.3, 20, 18),
        0xf59e0b,
        'المبيض الأيسر (Left Ovary)',
        [1.42, 0.32, 0.08],
        undefined,
        [1.25, 0.85, 0.8]
      );
    } else if (organ === 'male_reproductive') {
      // المثانة البولية (Urinary Bladder)
      addPart(
        new THREE.SphereGeometry(0.65, 24, 20),
        0xf59e0b,
        'المثانة البولية (Urinary Bladder)',
        [0, 0.88, 0]
      );
      // غدة البروستاتا (Prostate Gland)
      addPart(
        new THREE.ConeGeometry(0.45, 0.62, 22),
        0x0284c7,
        'غدة البروستاتا (Prostate Gland)',
        [0, 0.12, 0.05],
        [Math.PI, 0, 0]
      );
      // الأسهر والحويصلات المنوية (Vas Deferens & Seminal Vesicles)
      addPart(
        new THREE.TorusGeometry(0.75, 0.05, 10, 26, Math.PI),
        0x38bdf8,
        'الأسهر والحويصلات المنوية (Vas Deferens & Seminal Vesicles)',
        [0, 0.25, -0.05],
        [0, 0, Math.PI]
      );
      // الخصية اليمنى والبربخ (Right Testis & Epididymis)
      addPart(
        new THREE.SphereGeometry(0.34, 20, 18),
        0x0d9488,
        'الخصية اليمنى والبربخ (Right Testis & Epididymis)',
        [-0.52, -0.95, 0.12],
        undefined,
        [0.85, 1.25, 0.85]
      );
      // الخصية اليسرى والبربخ (Left Testis & Epididymis)
      addPart(
        new THREE.SphereGeometry(0.34, 20, 18),
        0x0d9488,
        'الخصية اليسرى والبربخ (Left Testis & Epididymis)',
        [0.52, -1.02, 0.12],
        undefined,
        [0.85, 1.25, 0.85]
      );
    } else if (organ === 'gallbladder') {
      addPart(
        new THREE.SphereGeometry(0.68, 28, 24),
        0x15803d,
        'قاع المرارة (Gallbladder Fundus)',
        [-0.35, -0.75, 0.15],
        [0, 0, 0.35],
        [0.95, 1.25, 0.95]
      );
      addPart(
        new THREE.CylinderGeometry(0.36, 0.62, 1.25, 24),
        0x16a34a,
        'جسم المرارة (Gallbladder Body)',
        [-0.08, 0.15, 0.1],
        [0, 0, -0.32]
      );
      addPart(
        new THREE.ConeGeometry(0.36, 0.75, 20),
        0x22c55e,
        "عنق المرارة / جيب هارتمان (Hartmann's Pouch)",
        [0.24, 0.92, 0.05],
        [0, 0, -0.45]
      );
      addPart(
        new THREE.CylinderGeometry(0.09, 0.11, 0.95, 14),
        0x84cc16,
        'القناة المرارية (Cystic Duct)',
        [0.62, 1.32, 0],
        [0, 0, -0.85]
      );
      addPart(
        new THREE.CylinderGeometry(0.12, 0.12, 2.5, 16),
        0xeab308,
        'القناة الصفراوية الجامعة (Common Bile Duct - CBD)',
        [1.02, 0.45, -0.05],
        [0, 0, 0.06]
      );
      addPart(
        new THREE.SphereGeometry(0.16, 14, 14),
        0xfef08a,
        'حصاة مرارية (Gallstone)',
        [-0.2, -0.35, 0.42]
      );
    } else if (organ === 'intestines') {
      addPart(
        new THREE.CylinderGeometry(0.28, 0.3, 1.9, 18),
        0xf472b6,
        'القولون الصاعد (Ascending Colon)',
        [-1.35, 0.1, 0]
      );
      addPart(
        new THREE.SphereGeometry(0.36, 20, 18),
        0xec4899,
        'الأعور (Cecum)',
        [-1.35, -0.95, 0]
      );
      addPart(
        new THREE.CylinderGeometry(0.08, 0.06, 0.78, 14),
        0xe11d48,
        'الزائدة الدودية (Appendix - RLQ)',
        [-1.12, -1.42, 0.18],
        [0.2, 0, 0.55]
      );
      addPart(
        new THREE.CylinderGeometry(0.27, 0.27, 2.75, 18),
        0xf472b6,
        'القولون المستعرض (Transverse Colon)',
        [0, 1.08, 0.08],
        [0, 0, Math.PI / 2]
      );
      addPart(
        new THREE.CylinderGeometry(0.26, 0.24, 2.15, 18),
        0xdb2777,
        'القولون النازل والسيني (Descending / Sigmoid)',
        [1.35, -0.05, 0],
        [0, 0, 0.12]
      );
      addPart(
        new THREE.TorusKnotGeometry(0.62, 0.16, 64, 12, 2, 3),
        0xfda4af,
        'الأمعاء الدقيقة (Small Intestine Loops)',
        [0, -0.1, 0.12]
      );
    } else if (organ === 'liver') {
      addPart(
        new THREE.SphereGeometry(1.15, 28, 24),
        0x991b1b,
        'الفص الكبدي الأيمن (Right Hepatic Lobe)',
        [-0.55, 0.05, 0],
        [0.1, 0.15, -0.2],
        [1.25, 0.92, 0.72]
      );
      addPart(
        new THREE.ConeGeometry(0.85, 1.65, 24),
        0xb91c1c,
        'الفص الكبدي الأيسر (Left Hepatic Lobe)',
        [0.95, 0.18, 0.05],
        [0, 0, -Math.PI / 2.2],
        [0.85, 1.05, 0.65]
      );
      addPart(
        new THREE.BoxGeometry(0.1, 1.35, 0.85),
        0xfca5a5,
        'سرة الكبد والرباط المنجلي (Porta Hepatis)',
        [0.22, 0.08, 0.15]
      );
    } else if (organ === 'thyroid') {
      addPart(
        new THREE.CylinderGeometry(0.32, 0.32, 2.5, 20),
        0xcbd5e1,
        'الرغامى (Trachea)',
        [0, 0, -0.22],
        undefined,
        undefined,
        0.75
      );
      addPart(
        new THREE.SphereGeometry(0.58, 24, 22),
        0xe11d48,
        'الفص الدرقي الأيمن (Right Thyroid Lobe)',
        [-0.68, 0.05, 0.12],
        [0, 0, 0.18],
        [0.72, 1.55, 0.68]
      );
      addPart(
        new THREE.SphereGeometry(0.58, 24, 22),
        0xe11d48,
        'الفص الدرقي الأيسر (Left Thyroid Lobe)',
        [0.68, 0.05, 0.12],
        [0, 0, -0.18],
        [0.72, 1.55, 0.68]
      );
      addPart(
        new THREE.BoxGeometry(0.85, 0.44, 0.34),
        0xf43f5e,
        'البرزخ الدرقي (Thyroid Isthmus)',
        [0, -0.22, 0.25]
      );
    } else if (organ === 'stomach') {
      addPart(
        new THREE.SphereGeometry(0.95, 28, 24),
        0xea580c,
        'قاع وجسم المعدة (Gastric Fundus & Body)',
        [0.35, 0.25, 0],
        [0, 0, -0.45],
        [0.95, 1.35, 0.85]
      );
      addPart(
        new THREE.CylinderGeometry(0.35, 0.52, 1.25, 20),
        0xf97316,
        'غار المعدة والبواب (Antrum & Pylorus)',
        [-0.45, -0.68, 0.08],
        [0, 0, 1.1]
      );
      addPart(
        new THREE.TorusGeometry(0.55, 0.18, 14, 28, Math.PI * 1.1),
        0xfb923c,
        'الاثني عشر (Duodenum)',
        [-1.05, -0.82, 0],
        [0, 0, Math.PI * 0.7]
      );
    } else if (organ === 'heart') {
      addPart(
        new THREE.ConeGeometry(0.85, 1.75, 26),
        0xb91c1c,
        'البطين الأيسر / الشريان الأمامي النازل (LV / LAD)',
        [0.32, -0.22, 0.1],
        [0, 0, 2.75]
      );
      addPart(
        new THREE.SphereGeometry(0.78, 24, 22),
        0xdc2626,
        'البطين الأيمن والأذينان (RV & Atria)',
        [-0.38, 0.12, 0.05],
        undefined,
        [0.92, 1.1, 0.85]
      );
      addPart(
        new THREE.TorusGeometry(0.48, 0.17, 14, 28, Math.PI),
        0xef4444,
        'قوس الأبهر والجذع الرئوي (Aortic Arch)',
        [0.05, 0.92, -0.05]
      );
    } else if (organ === 'brain_spine') {
      addPart(
        new THREE.SphereGeometry(0.88, 26, 22),
        0x7c3aed,
        'الفص الجبهي والجداري (Fronto-Parietal Cortex)',
        [-0.38, 0.65, 0],
        undefined,
        [0.78, 0.95, 1.15]
      );
      addPart(
        new THREE.SphereGeometry(0.88, 26, 22),
        0x8b5cf6,
        'الفص الصدغي والقذالي (Temporo-Occipital)',
        [0.38, 0.65, 0],
        undefined,
        [0.78, 0.95, 1.15]
      );
      addPart(
        new THREE.CylinderGeometry(0.22, 0.28, 1.75, 18),
        0x94a3b8,
        'العمود الفقري والحبل الشوكي (Spine)',
        [0, -0.78, -0.15]
      );
    } else if (organ === 'joint_spine') {
      addPart(
        new THREE.CylinderGeometry(0.48, 0.68, 1.15, 22),
        0xd97706,
        'الجزء العلوي للمفصل (Femoral Condyle)',
        [0, 0.72, 0]
      );
      addPart(
        new THREE.CylinderGeometry(0.65, 0.65, 0.22, 24),
        0x0ea5e9,
        'الغضروف الهلالي / القرص الغضروفي (Meniscus / Disc)',
        [0, 0.04, 0]
      );
      addPart(
        new THREE.CylinderGeometry(0.65, 0.45, 1.15, 22),
        0xb45309,
        'الجزء السفلي للمفصل (Tibial Plateau)',
        [0, -0.65, 0]
      );
    } else {
      // الكلى والمسالك البولية (urinary_tract)
      addPart(
        new THREE.SphereGeometry(0.48, 22, 20),
        0xb91c1c,
        'الكلية اليمنى وحوض الكلية (Right Kidney)',
        [-0.85, 0.65, 0],
        [0, 0, -0.2],
        [0.78, 1.25, 0.65]
      );
      addPart(
        new THREE.SphereGeometry(0.48, 22, 20),
        0xb91c1c,
        'الكلية اليسرى وحوض الكلية (Left Kidney)',
        [0.85, 0.72, 0],
        [0, 0, 0.2],
        [0.78, 1.25, 0.65]
      );
      addPart(
        new THREE.CylinderGeometry(0.05, 0.05, 1.45, 12),
        0xf59e0b,
        'الحالب الأيمن (Right Ureter)',
        [-0.55, -0.15, 0],
        [0, 0, -0.22]
      );
      addPart(
        new THREE.CylinderGeometry(0.05, 0.05, 1.45, 12),
        0xf59e0b,
        'الحالب الأيسر (Left Ureter)',
        [0.55, -0.15, 0],
        [0, 0, 0.22]
      );
      addPart(
        new THREE.SphereGeometry(0.52, 22, 20),
        0xd97706,
        'المثانة البولية (Urinary Bladder)',
        [0, -1.05, 0.12]
      );
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let moved = 0;
    let prevX = 0;
    let prevY = 0;

    const getHitMesh = (clientX: number, clientY: number): THREE.Mesh | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      return hits.length > 0 ? (hits[0].object as THREE.Mesh) : null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      moved = 0;
      prevX = ev.clientX;
      prevY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (isDragging) {
        const dx = ev.clientX - prevX;
        const dy = ev.clientY - prevY;
        moved += Math.abs(dx) + Math.abs(dy);
        prevX = ev.clientX;
        prevY = ev.clientY;
        transformRef.current.rotY += dx * 0.01;
        transformRef.current.rotX = Math.max(
          -1.15,
          Math.min(1.15, transformRef.current.rotX + dy * 0.01)
        );
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      if (
        ev.clientX >= rect.left &&
        ev.clientX <= rect.right &&
        ev.clientY >= rect.top &&
        ev.clientY <= rect.bottom
      ) {
        const hit = getHitMesh(ev.clientX, ev.clientY);
        const label = (hit?.userData?.zoneLabel as string) || null;
        setHoveredZone((prev) => (prev === label ? prev : label));

        clickableMeshes.forEach((m) => {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (m === hit) {
            mat.emissive.set(accentHex);
            mat.emissiveIntensity = 0.38;
          } else {
            mat.emissive.set('#000000');
            mat.emissiveIntensity = 0;
          }
        });
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      if (moved < 6) {
        const hit = getHitMesh(ev.clientX, ev.clientY);
        if (hit && hit.userData?.zoneLabel) {
          const label = String(hit.userData.zoneLabel);
          const rect = renderer.domElement.getBoundingClientRect();
          const xPct = Math.round(((ev.clientX - rect.left) / rect.width) * 100);
          const yPct = Math.round(((ev.clientY - rect.top) / rect.height) * 100);
          setSelectedZone(label);
          onSelectZoneRef.current(label, xPct, yPct);
        }
      }
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 500;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(container);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      organGroup.rotation.y +=
        (transformRef.current.rotY - organGroup.rotation.y) * 0.14;
      organGroup.rotation.x +=
        (transformRef.current.rotX - organGroup.rotation.x) * 0.14;
      const targetZ = 7.0 / transformRef.current.zoom;
      camera.position.z += (targetZ - camera.position.z) * 0.14;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      resizeObs.disconnect();
      domElem.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [organ, accentHex]);

  // معالجات الرسم الحر المباشر على المجسم لشرح العملية للمريض
  const handleDrawPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    isDrawingStrokeRef.current = true;
    lastDrawPointRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    setHasSketch(true);
  };

  const handleDrawPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingStrokeRef.current) return;
    const canvas = drawCanvasRef.current;
    const prev = lastDrawPointRef.current;
    if (!canvas || !prev) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const currX = e.clientX - rect.left;
    const currY = e.clientY - rect.top;

    ctx.strokeStyle = penColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(currX, currY);
    ctx.stroke();

    lastDrawPointRef.current = { x: currX, y: currY };
  };

  const handleDrawPointerUp = () => {
    isDrawingStrokeRef.current = false;
    lastDrawPointRef.current = null;
  };

  const adjustZoom = (delta: number) => {
    setZoomUi((prev) => {
      const next = Number(Math.max(0.7, Math.min(1.8, prev + delta)).toFixed(2));
      transformRef.current.zoom = next;
      return next;
    });
  };

  return (
    <div className="space-y-2.5">
      {/* شريط أدوات التفاعل: التدوير والتأشير vs الرسم الحر للمريض */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/90 bg-slate-50/90 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInteractionMode('3d')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
              interactionMode === '3d'
                ? 'text-white shadow-xs'
                : 'bg-white text-zinc-700 hover:bg-zinc-100'
            }`}
            style={
              interactionMode === '3d'
                ? { backgroundColor: accentHex }
                : undefined
            }
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            <span>تدوير وتأشير على الأجزاء</span>
          </button>

          <button
            type="button"
            onClick={() => setInteractionMode('draw')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
              interactionMode === 'draw'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-white text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>رسم توضيحي للمريض</span>
          </button>
        </div>

        {/* ألوان القلم الجراحي عند تفعيل وضع الرسم */}
        {interactionMode === 'draw' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {PEN_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setPenColor(c.hex)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                  penColor === c.hex
                    ? 'border-zinc-900 bg-white text-zinc-900 shadow-xs'
                    : 'border-zinc-200 bg-white/70 text-zinc-600'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: c.hex }}
                />
                <span>{c.label}</span>
              </button>
            ))}

            {hasSketch && (
              <button
                type="button"
                onClick={clearSketchCanvas}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-[10px] font-bold text-zinc-700 hover:bg-zinc-100"
              >
                <Eraser className="h-3 w-3" />
                <span>مسح الرسم</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* حاوية المجسم ثلاثي الأبعاد + طبقة الرسم الحر */}
      <div className="relative overflow-hidden rounded-xl border border-zinc-200/90 bg-gradient-to-b from-slate-50 to-slate-100/95">
        {webglOk ? (
          <div
            ref={containerRef}
            className="h-72 w-full cursor-grab active:cursor-grabbing sm:h-80"
          />
        ) : (
          <div className="flex h-56 items-center justify-center p-4 text-xs text-zinc-500">
            المتصفح لا يدعم WebGL ثلاثي الأبعاد — استخدم الحقل النصي لتثبيت الموقع
          </div>
        )}

        {/* طبقة الرسم الحر الشفافة فوق المجسم */}
        <canvas
          ref={drawCanvasRef}
          onPointerDown={handleDrawPointerDown}
          onPointerMove={handleDrawPointerMove}
          onPointerUp={handleDrawPointerUp}
          onPointerLeave={handleDrawPointerUp}
          className={`absolute inset-0 h-full w-full touch-none ${
            interactionMode === 'draw'
              ? 'pointer-events-auto cursor-crosshair'
              : 'pointer-events-none'
          }`}
        />

        {/* شارة العضو المعروض + الجزء الممرر عليه */}
        <div className="pointer-events-none absolute top-3 right-3 flex flex-col items-end gap-1">
          <span className="rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-zinc-800 shadow-xs backdrop-blur-xs">
            {ORGAN_LABELS_AR[organ]}
          </span>
          {hoveredZone && interactionMode === '3d' && (
            <span
              className="rounded-lg px-2.5 py-1 text-[11px] font-bold text-white shadow-xs"
              style={{ backgroundColor: accentHex }}
            >
              انقر للتأشير: {hoveredZone}
            </span>
          )}
          {interactionMode === 'draw' && (
            <span className="rounded-lg bg-rose-600/95 px-2.5 py-1 text-[10px] font-bold text-white shadow-xs">
              ارسم مباشرة لتوضيح مكان الشق أو العملية للمريض
            </span>
          )}
        </div>

        {/* الجزء المحدد حالياً */}
        {selectedZone && (
          <div className="pointer-events-none absolute bottom-3 left-3 max-w-[65%] truncate rounded-lg bg-zinc-900/90 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
            الجزء المستهدف: {selectedZone}
          </div>
        )}

        {/* أزرار التكبير وإعادة الضبط */}
        <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-xl border border-zinc-200/90 bg-white/95 p-1 backdrop-blur-xs">
          <button
            type="button"
            onClick={() => adjustZoom(-0.15)}
            title="تصغير"
            className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-9 text-center text-[10px] font-bold text-zinc-600">
            {Math.round(zoomUi * 100)}%
          </span>
          <button
            type="button"
            onClick={() => adjustZoom(0.15)}
            title="تكبير"
            className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              transformRef.current = { rotX: 0.12, rotY: 0, zoom: 1 };
              setZoomUi(1);
            }}
            title="إعادة ضبط زاوية المجسم"
            className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {marks.length > 0 && (
          <div className="pointer-events-none absolute top-3 left-3 rounded-lg bg-emerald-700/90 px-2 py-0.5 text-[10px] font-bold text-white">
            {marks.length} موقع محدد
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// المكون الرئيسي: SpecialtyClinicalPanel
// ============================================================================
export default function SpecialtyClinicalPanel({
  specialty,
  vitals,
  onChangeVitals,
  specialtyNotes,
  onChangeSpecialtyNotes,
  surgicalMarks,
  onChangeSurgicalMarks,
  nextSession,
  onChangeNextSession,
  pastVisits,
  onRepeatMedications,
  patientName,
  patientAge,
  accentHex = '#0F766E',
  examTableRows,
  onChangeExamTableRows,
  dentalRecords,
  onChangeDentalRecords,
  onQuickAddLabOrder,
}: SpecialtyClinicalPanelProps) {
  const extSpecialty = specialty as ExtendedSpecialtyBlueprint;

  const [surgicalPhaseTab, setSurgicalPhaseTab] = useState<
    'plan_3d' | 'pre_op' | 'post_op'
  >('plan_3d');
  const [selectedAnesthesia, setSelectedAnesthesia] = useState<
    'local' | 'regional' | 'general'
  >('general');
  const [siteLabelInput, setSiteLabelInput] = useState('');
  const [showCalculatorDrawer, setShowCalculatorDrawer] = useState(false);
  const [showExtraDetails, setShowExtraDetails] = useState(false);
  const [customExamParam, setCustomExamParam] = useState('');
  const [selectedPostOpOrders, setSelectedPostOpOrders] = useState<string[]>(
    []
  );

  // تحديد العضو ثلاثي الأبعاد الافتراضي وقائمة الأعضاء المتاحة للاختصاص
  const defaultOrgan = useMemo(
    () => resolveDefaultOrgan(extSpecialty),
    [extSpecialty]
  );
  const [activeOrgan, setActiveOrgan] =
    useState<ExtendedAnatomy3DModelType>(defaultOrgan);

  useEffect(() => {
    setActiveOrgan(defaultOrgan);
  }, [defaultOrgan]);

  const availableOrgans = useMemo<ExtendedAnatomy3DModelType[]>(() => {
    if (
      Array.isArray(extSpecialty.available3DOrgans) &&
      extSpecialty.available3DOrgans.length > 0
    ) {
      return extSpecialty.available3DOrgans;
    }
    if (extSpecialty.category === 'obgyn') {
      return OBGYN_ORGANS_LIST;
    }
    if (
      (extSpecialty.id || '').toLowerCase().includes('uro') ||
      (extSpecialty.id || '').toLowerCase().includes('andro')
    ) {
      return UROLOGY_ORGANS_LIST;
    }
    if (extSpecialty.category === 'surgery') {
      return SURGERY_ORGANS_LIST;
    }
    return [defaultOrgan, 'rib_cage_spine'].filter(
      (v, idx, arr) => arr.indexOf(v) === idx
    );
  }, [extSpecialty, defaultOrgan]);

  // هل الاختصاص يتضمن تداخلات جراحية (الجراحة العامة، النسائية، المسالك، العظام...)
  const isSurgicalSpecialty = useMemo(() => {
    const id = (extSpecialty.id || '').toLowerCase();
    return (
      extSpecialty.category === 'surgery' ||
      extSpecialty.category === 'obgyn' ||
      id.includes('uro') ||
      id.includes('ortho') ||
      id.includes('ent') ||
      id.includes('ophth')
    );
  }, [extSpecialty]);

  // إدارة صفوف جدول الفحص السريري المخصص للاختصاص
  const initialSchemaRows = useMemo<StructuredExamRow[]>(() => {
    const schema = getFallbackExamSchema(extSpecialty);
    return schema.map((item, idx) => ({
      id: item.id || `exam-${extSpecialty.id}-${idx}`,
      parameter: item.parameter,
      selectedFinding: item.defaultFinding || item.options[0] || '',
      options: item.options,
      notes: '',
    }));
  }, [extSpecialty]);

  const [internalExamRows, setInternalExamRows] =
    useState<StructuredExamRow[]>(initialSchemaRows);

  useEffect(() => {
    if (specialtyNotes.__examTableJson) {
      try {
        const parsed = JSON.parse(specialtyNotes.__examTableJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setInternalExamRows(parsed);
          return;
        }
      } catch {
        // اعتماد القالب الافتراضي
      }
    }
    setInternalExamRows(initialSchemaRows);
  }, [initialSchemaRows, specialtyNotes.__examTableJson]);

  const activeExamRows =
    examTableRows && examTableRows.length > 0 ? examTableRows : internalExamRows;

  const updateExamRows = (nextRows: StructuredExamRow[]) => {
    setInternalExamRows(nextRows);
    if (onChangeExamTableRows) {
      onChangeExamTableRows(nextRows);
    }
    onChangeSpecialtyNotes({
      ...specialtyNotes,
      __examTableJson: JSON.stringify(nextRows),
    });
  };

  // سجلات الأسنان في حال اختيار طب الأسنان
  const [internalDentalRecords, setInternalDentalRecords] = useState<
    DentalToothRecord[]
  >([]);
  const activeDentalRecords = dentalRecords ?? internalDentalRecords;
  const handleDentalRecordsChange = (next: DentalToothRecord[]) => {
    setInternalDentalRecords(next);
    if (onChangeDentalRecords) {
      onChangeDentalRecords(next);
    }
  };

  const updateNoteField = (key: string, value: string) => {
    onChangeSpecialtyNotes({
      ...specialtyNotes,
      [key]: value,
    });
  };

  // كشف القيم غير الطبيعية في العلامات الحيوية تلقائياً
  const abnormalAlerts = useMemo(() => {
    const alerts: string[] = [];
    if (vitals.bp.includes('/')) {
      const [sbpStr, dbpStr] = vitals.bp.split('/');
      const sbp = Number(sbpStr);
      const dbp = Number(dbpStr);
      if (sbp >= 140 || dbp >= 90) alerts.push('ضغط الدم مرتفع');
      else if (sbp > 0 && sbp < 90) alerts.push('انخفاض في ضغط الدم');
    }
    const hr = Number(vitals.hr);
    if (hr > 100) alerts.push('تسرع نبض (Tachycardia)');
    else if (hr > 0 && hr < 55) alerts.push('تباطؤ نبض (Bradycardia)');

    const spo2 = Number(vitals.spo2.replace('%', ''));
    if (spo2 > 0 && spo2 < 94) alerts.push('انخفاض تشبع الأكسجين');

    return alerts;
  }, [vitals]);

  const latestVisitWithMeds = useMemo(
    () =>
      pastVisits.find(
        (v) =>
          Array.isArray(v.prescription?.medications) &&
          v.prescription.medications.length > 0
      ),
    [pastVisits]
  );

  const handleSelect3DZone = (
    zoneLabel: string,
    xPercent: number,
    yPercent: number
  ) => {
    const finalLabel = siteLabelInput.trim()
      ? `${siteLabelInput.trim()} — ${zoneLabel}`
      : zoneLabel;

    const newMark: SurgicalSiteMark = {
      id: `surg-${Date.now()}`,
      label: finalLabel,
      xPercent,
      yPercent,
      anesthesiaType: selectedAnesthesia,
    };

    onChangeSurgicalMarks([...surgicalMarks, newMark]);
    setSiteLabelInput('');
  };

  const handleAddManualSiteMark = () => {
    const text = siteLabelInput.trim();
    if (!text) return;
    onChangeSurgicalMarks([
      ...surgicalMarks,
      {
        id: `surg-${Date.now()}`,
        label: text,
        xPercent: 50,
        yPercent: 50,
        anesthesiaType: selectedAnesthesia,
      },
    ]);
    setSiteLabelInput('');
  };

  const togglePreopItem = (item: string) => {
    const current = specialtyNotes.preopChecklist || '';
    const list = current ? current.split(' • ').filter(Boolean) : [];
    const exists = list.includes(item);
    const nextList = exists ? list.filter((x) => x !== item) : [...list, item];
    updateNoteField('preopChecklist', nextList.join(' • '));
  };

  const togglePostOpInvestigation = (order: string) => {
    const exists = selectedPostOpOrders.includes(order);
    const next = exists
      ? selectedPostOpOrders.filter((x) => x !== order)
      : [...selectedPostOpOrders, order];
    setSelectedPostOpOrders(next);
    updateNoteField('postOpOrders', next.join(' • '));
    if (!exists && onQuickAddLabOrder) {
      onQuickAddLabOrder(order);
    }
  };

  const toggleRiskFactor = (risk: string) => {
    const current = specialtyNotes.riskFactors || '';
    const list = current ? current.split('، ').filter(Boolean) : [];
    const exists = list.includes(risk);
    const nextList = exists ? list.filter((x) => x !== risk) : [...list, risk];
    updateNoteField('riskFactors', nextList.join('، '));
  };

  const handleAddCustomExamRow = () => {
    const param = customExamParam.trim();
    if (!param) return;
    updateExamRows([
      ...activeExamRows,
      {
        id: `custom-exam-${Date.now()}`,
        parameter: param,
        selectedFinding: 'طبيعي (Normal)',
        options: ['طبيعي (Normal)', 'غير طبيعي (Abnormal)'],
        notes: '',
      },
    ]);
    setCustomExamParam('');
  };

  // في حال كان الاختصاص طب الأسنان، اعرض مخطط الأسنان 3D المخصص
  if (defaultOrgan === 'dental_jaw' || specialty.id === 'dentistry') {
    return (
      <DentalJaw3D
        records={activeDentalRecords}
        onChangeRecords={handleDentalRecordsChange}
        nextSession={nextSession}
        onChangeNextSession={onChangeNextSession}
        accentHex={accentHex}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* ===================================================================== */}
      {/* 1. شريط العلامات الحيوية الموجز والذكي                                 */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: accentHex }} />
            <h3 className="text-sm font-extrabold text-zinc-900">
              المؤشرات الحيوية والتقييم التخصصي — {specialty.nameAr}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {latestVisitWithMeds && (
              <button
                type="button"
                onClick={() =>
                  onRepeatMedications(
                    latestVisitWithMeds.prescription.medications
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-800 transition hover:bg-zinc-100"
              >
                <RefreshCw
                  className="h-3.5 w-3.5"
                  style={{ color: accentHex }}
                />
                <span>تكرار الوصفة السابقة</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCalculatorDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100"
            >
              <Calculator
                className="h-3.5 w-3.5"
                style={{ color: accentHex }}
              />
              <span>الحاسبة السريرية</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {[
            { key: 'bp', label: 'الضغط (BP)', placeholder: '120/80' },
            { key: 'hr', label: 'النبض (HR)', placeholder: '76 bpm' },
            { key: 'spo2', label: 'الأكسجين (SpO2)', placeholder: '98%' },
            { key: 'temp', label: 'الحرارة (°C)', placeholder: '37.0' },
            {
              key: specialty.category === 'pediatrics' ? 'weight' : 'rbs',
              label:
                specialty.category === 'pediatrics'
                  ? 'الوزن (kg)'
                  : 'السكر (RBS)',
              placeholder: specialty.category === 'pediatrics' ? '14.5' : '110',
            },
          ].map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 transition focus-within:border-zinc-900 focus-within:bg-white"
            >
              <label className="block text-[10px] font-bold text-zinc-500">
                {item.label}
              </label>
              <input
                type="text"
                dir="ltr"
                value={vitals[item.key as keyof ClinicalVitalsInput] || ''}
                onChange={(e) =>
                  onChangeVitals({
                    ...vitals,
                    [item.key]: e.target.value,
                  })
                }
                placeholder={item.placeholder}
                className="mt-0.5 w-full text-left text-xs font-extrabold text-zinc-900"
              />
            </div>
          ))}
        </div>

        {abnormalAlerts.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50/90 px-3 py-2 text-xs font-bold text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>ملاحظة حيوية: {abnormalAlerts.join(' • ')}</span>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 2. جدول الفحص السريري التخصصي المعد مسبقاً (Structured Exam Table)    */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4" style={{ color: accentHex }} />
            <h4 className="text-xs font-extrabold text-zinc-900">
              جدول الفحص السريري التخصصي ({specialty.nameAr})
            </h4>
          </div>
          <span className="text-[11px] font-semibold text-zinc-400">
            اختر الموجودات بنقرة واحدة أو أضف ملاحظة
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-zinc-200/80">
          <table className="w-full border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-slate-50 text-[11px] font-extrabold text-zinc-600">
                <th className="w-1/4 px-3 py-2.5">بند الفحص السريري</th>
                <th className="w-2/5 px-3 py-2.5">النتيجة / الموجودات السريعة</th>
                <th className="w-1/3 px-3 py-2.5">ملاحظات تفصيلية</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/70">
              {activeExamRows.map((row, rowIdx) => (
                <tr key={row.id} className="hover:bg-slate-50/60">
                  <td className="px-3 py-2.5 font-bold text-zinc-800">
                    {row.parameter}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {row.options.map((opt, optIdx) => {
                        const isSelected = row.selectedFinding === opt;
                        const isNormalOpt = optIdx === 0;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              const next = activeExamRows.map((r, i) =>
                                i === rowIdx
                                  ? { ...r, selectedFinding: opt }
                                  : r
                              );
                              updateExamRows(next);
                            }}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                              isSelected
                                ? isNormalOpt
                                  ? 'border-transparent text-white shadow-xs'
                                  : 'border-amber-400 bg-amber-600 text-white shadow-xs'
                                : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                            }`}
                            style={
                              isSelected && isNormalOpt
                                ? { backgroundColor: accentHex }
                                : undefined
                            }
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      value={row.notes}
                      onChange={(e) => {
                        const next = activeExamRows.map((r, i) =>
                          i === rowIdx ? { ...r, notes: e.target.value } : r
                        );
                        updateExamRows(next);
                      }}
                      placeholder="تفاصيل إضافية..."
                      className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={customExamParam}
            onChange={(e) => setCustomExamParam(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomExamRow();
              }
            }}
            placeholder="إضافة بند فحص سريري مخصص (مثال: فحص العصب السابع، منعكسات الأوتار)..."
            className="flex-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={handleAddCustomExamRow}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>إضافة بند</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 3. المجسم ثلاثي الأبعاد لشرح العملية للمريض + مراحل الجراحة (Pre/Post) */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 pb-3">
          <div className="flex items-center gap-2">
            <Box className="h-4 w-4" style={{ color: accentHex }} />
            <div>
              <h4 className="text-xs font-extrabold text-zinc-900">
                توضيح العملية للمريض ثلاثي الأبعاد والملف الجراحي (3D Patient Guide & Surgical Care)
              </h4>
              <p className="text-[11px] text-zinc-500">
                أشّر على الجزء المستهدف أو ارسم عليه لتوضيح خطوات العملية للمريض قبل الجراحة، أو وثّق متابعة ما بعد العملية
              </p>
            </div>
          </div>

          {/* تبويبات مراحل الجراحة الثلاث */}
          {isSurgicalSpecialty && (
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setSurgicalPhaseTab('plan_3d')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                  surgicalPhaseTab === 'plan_3d'
                    ? 'text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                style={
                  surgicalPhaseTab === 'plan_3d'
                    ? { backgroundColor: accentHex }
                    : undefined
                }
              >
                <Box className="h-3.5 w-3.5" />
                <span>خطة العملية وشرح المريض (3D)</span>
              </button>

              <button
                type="button"
                onClick={() => setSurgicalPhaseTab('pre_op')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                  surgicalPhaseTab === 'pre_op'
                    ? 'text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                style={
                  surgicalPhaseTab === 'pre_op'
                    ? { backgroundColor: accentHex }
                    : undefined
                }
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>تحضير ما قبل العملية (Pre-Op)</span>
              </button>

              <button
                type="button"
                onClick={() => setSurgicalPhaseTab('post_op')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                  surgicalPhaseTab === 'post_op'
                    ? 'text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                style={
                  surgicalPhaseTab === 'post_op'
                    ? { backgroundColor: accentHex }
                    : undefined
                }
              >
                <Stethoscope className="h-3.5 w-3.5" />
                <span>متابعة ما بعد العملية (Post-Op)</span>
              </button>
            </div>
          )}
        </div>

        {/* التبويب الأول: المجسم ثلاثي الأبعاد + الرسم للمريض + نوع العملية */}
        {(!isSurgicalSpecialty || surgicalPhaseTab === 'plan_3d') && (
          <div className="space-y-4">
            {/* أزرار التبديل بين الأعضاء ثلاثية الأبعاد */}
            {availableOrgans.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {availableOrgans.map((org) => {
                  const active = activeOrgan === org;
                  return (
                    <button
                      key={org}
                      type="button"
                      onClick={() => setActiveOrgan(org)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'border-transparent text-white shadow-xs'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                      }`}
                      style={
                        active ? { backgroundColor: accentHex } : undefined
                      }
                    >
                      {ORGAN_LABELS_AR[org]}
                    </button>
                  );
                })}
              </div>
            )}

            {/* تقنية العملية واسم الإجراء */}
            {isSurgicalSpecialty && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={specialtyNotes.plannedOperationName || ''}
                  onChange={(e) =>
                    updateNoteField('plannedOperationName', e.target.value)
                  }
                  placeholder="اسم العملية المقررة (مثال: استئصال المرارة بالمنظار، رفع كيس مبيض)..."
                  className="rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-bold"
                />
                <div className="flex flex-wrap gap-1">
                  {SURGICAL_APPROACH_OPTIONS.map((app) => {
                    const active = specialtyNotes.surgicalApproach === app;
                    return (
                      <button
                        key={app}
                        type="button"
                        onClick={() => updateNoteField('surgicalApproach', app)}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                          active
                            ? 'border-transparent text-white'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                        }`}
                        style={
                          active ? { backgroundColor: accentHex } : undefined
                        }
                      >
                        {app}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* حقل كتابة توضيح للموقع المستهدف قبل النقر على المجسم */}
            <div className="flex gap-2">
              <input
                type="text"
                value={siteLabelInput}
                onChange={(e) => setSiteLabelInput(e.target.value)}
                placeholder="ملاحظة توضيحية للمريض قبل النقر على الجزء (مثال: مكان الشق الجراحي، موضع الانزلاق، استئصال الكتلة)..."
                className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={handleAddManualSiteMark}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-100"
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>تثبيت</span>
              </button>
            </div>

            <InteractiveOrgan3DViewer
              organ={activeOrgan}
              accentHex={accentHex}
              marks={surgicalMarks}
              onSelectZone={handleSelect3DZone}
            />

            {/* العلامات والأجزاء التشريحية المؤشر عليها */}
            {surgicalMarks.length > 0 && (
              <div className="rounded-xl border border-zinc-200/80 bg-slate-50/70 p-3">
                <p className="mb-2 text-[11px] font-bold text-zinc-600">
                  الأجزاء التشريحية المؤشر عليها في خطة العملية والتقرير:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {surgicalMarks.map((m) => (
                    <span
                      key={m.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-800 shadow-2xs"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: accentHex }}
                      />
                      <span>{m.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeSurgicalMarks(
                            surgicalMarks.filter((x) => x.id !== m.id)
                          )
                        }
                        className="text-zinc-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* التبويب الثاني: تحضير ما قبل العملية (Pre-Op Evaluation) */}
        {isSurgicalSpecialty && surgicalPhaseTab === 'pre_op' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div>
                <h5 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-zinc-900">
                  <ShieldCheck
                    className="h-4 w-4"
                    style={{ color: accentHex }}
                  />
                  <span>نوع التخدير المخطط له</span>
                </h5>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {ANESTHESIA_OPTIONS.map((opt) => {
                    const isActive = selectedAnesthesia === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedAnesthesia(opt.id);
                          updateNoteField('anesthesiaType', opt.label);
                        }}
                        className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition ${
                          isActive
                            ? 'border-transparent text-white shadow-xs'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400'
                        }`}
                        style={
                          isActive ? { backgroundColor: accentHex } : undefined
                        }
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h5 className="mb-2 text-xs font-extrabold text-zinc-900">
                  تصنيف الخطورة التخديرية (ASA Physical Status)
                </h5>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {ASA_CLASS_OPTIONS.map((asa) => {
                    const active = specialtyNotes.asaClass === asa.id;
                    return (
                      <button
                        key={asa.id}
                        type="button"
                        onClick={() =>
                          updateNoteField(
                            'asaClass',
                            `${asa.id} (${asa.desc})`
                          )
                        }
                        className={`rounded-xl border p-2 text-right transition ${
                          active
                            ? 'border-transparent text-white shadow-xs'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                        }`}
                        style={
                          active ? { backgroundColor: accentHex } : undefined
                        }
                      >
                        <div className="text-xs font-extrabold">{asa.id}</div>
                        <div
                          className={`text-[10px] ${
                            active ? 'text-white/90' : 'text-zinc-500'
                          }`}
                        >
                          {asa.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* توثيق الموافقة المستنيرة للمريض */}
              <button
                type="button"
                onClick={() =>
                  updateNoteField(
                    'informedConsentSigned',
                    specialtyNotes.informedConsentSigned === 'yes' ? 'no' : 'yes'
                  )
                }
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                  specialtyNotes.informedConsentSigned === 'yes'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                <span>
                  تم شرح خطوات العملية والمضاعفات المحتملة للمريض وتوقيع الموافقة (Informed Consent)
                </span>
                {specialtyNotes.informedConsentSigned === 'yes' && (
                  <Check className="h-4 w-4 text-emerald-600" />
                )}
              </button>
            </div>

            <div className="space-y-3 lg:col-span-6">
              <h5 className="text-xs font-extrabold text-zinc-900">
                قائمة التحضير السريري قبل الجراحة (Pre-Op Checklist)
              </h5>
              <div className="space-y-1.5">
                {PREOP_CHECKLIST_ITEMS.map((item) => {
                  const checked = (
                    specialtyNotes.preopChecklist || ''
                  ).includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => togglePreopItem(item)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-right text-xs font-semibold transition ${
                        checked
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <span>{item}</span>
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* التبويب الثالث: متابعة ما بعد العملية وفحوصاتها (Post-Op Follow-Up) */}
        {isSurgicalSpecialty && surgicalPhaseTab === 'post_op' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* تقييم الجرح الجراحي */}
              <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-slate-50/70 p-3.5">
                <h5 className="text-xs font-extrabold text-zinc-900">
                  1. فحص الجرح الجراحي (Surgical Wound Assessment)
                </h5>
                <div className="flex flex-wrap gap-1.5">
                  {POSTOP_WOUND_STATUS.map((status) => {
                    const active = specialtyNotes.postOpWoundStatus === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() =>
                          updateNoteField('postOpWoundStatus', status)
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                          active
                            ? 'border-transparent text-white shadow-xs'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                        }`}
                        style={
                          active ? { backgroundColor: accentHex } : undefined
                        }
                      >
                        {status}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* الغرز والمفجّرات الجراحية */}
              <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-slate-50/70 p-3.5">
                <h5 className="text-xs font-extrabold text-zinc-900">
                  2. الغرز والمفجّر الجراحي (Sutures & Drains)
                </h5>
                <div className="flex flex-wrap gap-1.5">
                  {POSTOP_SUTURE_STATUS.map((suture) => {
                    const active = specialtyNotes.postOpSutureStatus === suture;
                    return (
                      <button
                        key={suture}
                        type="button"
                        onClick={() =>
                          updateNoteField('postOpSutureStatus', suture)
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                          active
                            ? 'border-transparent text-white shadow-xs'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                        }`}
                        style={
                          active ? { backgroundColor: accentHex } : undefined
                        }
                      >
                        {suture}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* فحوصات ما بعد العملية السريعة (Post-Op Labs & Radiology) */}
            <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-white p-3.5">
              <div className="flex items-center justify-between">
                <h5 className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-900">
                  <FlaskConical
                    className="h-4 w-4"
                    style={{ color: accentHex }}
                  />
                  <span>
                    3. فحوصات وتحاليل ما بعد العملية (Post-Op Investigations)
                  </span>
                </h5>
                <span className="text-[10px] font-semibold text-zinc-400">
                  تُدرج تلقائياً في تقرير المراجعة وطلبات المختبر
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {POSTOP_INVESTIGATIONS.map((order) => {
                  const selected = selectedPostOpOrders.includes(order);
                  return (
                    <button
                      key={order}
                      type="button"
                      onClick={() => togglePostOpInvestigation(order)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                        selected
                          ? 'border-transparent text-white shadow-xs'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400'
                      }`}
                      style={
                        selected ? { backgroundColor: accentHex } : undefined
                      }
                    >
                      {selected && <Check className="h-3 w-3" />}
                      <span>{order}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* متابعة نتيجة الزرع النسيجي (Histopathology / Biopsy Follow-up) */}
            <div className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-slate-50/70 p-3.5">
              <h5 className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-900">
                <FileCheck2 className="h-4 w-4" style={{ color: accentHex }} />
                <span>
                  4. متابعة نتيجة الزرع النسيجي للعينة المستأصلة (Histopathology Result)
                </span>
              </h5>

              <div className="flex flex-wrap gap-1.5">
                {HISTOPATHOLOGY_STATUS_OPTIONS.map((opt) => {
                  const active = specialtyNotes.histopathologyStatus === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        updateNoteField('histopathologyStatus', opt)
                      }
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                        active
                          ? 'border-transparent text-white shadow-xs'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                      }`}
                      style={
                        active ? { backgroundColor: accentHex } : undefined
                      }
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={specialtyNotes.histopathologySummary || ''}
                  onChange={(e) =>
                    updateNoteField('histopathologySummary', e.target.value)
                  }
                  placeholder="ملخص تقرير الباثولوجي / الخزعة (مثال: Chronic calculous cholecystitis, negative for malignancy)..."
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={specialtyNotes.postOpInstructions || ''}
                  onChange={(e) =>
                    updateNoteField('postOpInstructions', e.target.value)
                  }
                  placeholder="تعليمات الغيار والنشاط البدني والعودة للعمل..."
                  className="rounded-xl border border-zinc-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 4A. واجهة القلبية والباطنية: عوامل الخطورة + ECG / Echo               */}
      {/* ===================================================================== */}
      {specialty.category === 'internal' && (
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <HeartPulse className="h-4 w-4" style={{ color: accentHex }} />
            <h4 className="text-xs font-extrabold text-zinc-900">
              عوامل الخطورة والفحوصات التخصصية ({specialty.nameAr})
            </h4>
          </div>

          <div className="mb-4 flex flex-wrap gap-1.5">
            {CARDIO_RISK_CHIPS.map((risk) => {
              const selected = (specialtyNotes.riskFactors || '').includes(
                risk
              );
              return (
                <button
                  key={risk}
                  type="button"
                  onClick={() => toggleRiskFactor(risk)}
                  className={`flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    selected
                      ? 'border-transparent text-white'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400'
                  }`}
                  style={selected ? { backgroundColor: accentHex } : undefined}
                >
                  {selected && <Check className="h-3 w-3" />}
                  <span>{risk}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={specialtyNotes.ecgFindings || ''}
              onChange={(e) => updateNoteField('ecgFindings', e.target.value)}
              placeholder="ملاحظات تخطيط القلب (ECG) — مثال: NSR, HR 75, No ST changes..."
              className="rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs"
            />
            <input
              type="text"
              value={specialtyNotes.echoOrImaging || ''}
              onChange={(e) =>
                updateNoteField('echoOrImaging', e.target.value)
              }
              placeholder="ملاحظات الإيكو / السونار (EF%, الصمامات, الموجودات)..."
              className="rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs"
            />
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4B. تفاصيل سريرية إضافية لبقية الاختصاصات                             */}
      {/* ===================================================================== */}
      {!isSurgicalSpecialty && specialty.category !== 'internal' && (
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-extrabold text-zinc-900">
              ملخص الإجراءات والملاحظات الخاصة بـ {specialty.nameAr}
            </span>
            <button
              type="button"
              onClick={() => setShowExtraDetails((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-500 hover:text-zinc-900"
            >
              <span>
                {showExtraDetails
                  ? 'إخفاء التفاصيل الإضافية'
                  : '+ تفاصيل إضافية'}
              </span>
              {showExtraDetails ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={specialtyNotes.primaryFinding || ''}
              onChange={(e) =>
                updateNoteField('primaryFinding', e.target.value)
              }
              placeholder={
                specialty.category === 'pediatrics'
                  ? 'تقييم النمو، التغذية، وحالة التروية...'
                  : 'الموجودات الموضعية بالفحص المباشر...'
              }
              className="rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs"
            />
            <input
              type="text"
              value={specialtyNotes.procedureDone || ''}
              onChange={(e) => updateNoteField('procedureDone', e.target.value)}
              placeholder="أي إجراء سريري تم داخل العيادة اليوم..."
              className="rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs"
            />
          </div>

          {showExtraDetails && (
            <div className="mt-3">
              <textarea
                rows={2}
                value={specialtyNotes.extraClinicalDetails || ''}
                onChange={(e) =>
                  updateNoteField('extraClinicalDetails', e.target.value)
                }
                placeholder="تفاصيل سريرية إضافية أو قياسات تخصصية..."
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-xs"
              />
            </div>
          )}
        </div>
      )}

      {/* الحاسبة السريرية عند الطلب */}
      {showCalculatorDrawer && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
          <ClinicalCalculatorCard
            patientName={patientName}
            patientAge={patientAge}
            vitals={vitals}
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* 5. خطة الجلسة القادمة / المتابعة                                      */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4" style={{ color: accentHex }} />
            <h4 className="text-xs font-extrabold text-zinc-900">
              خطة المتابعة / الجلسة القادمة
            </h4>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-1">
            <span className="px-2 text-[11px] font-semibold text-zinc-500">
              تعديل دوائي في المراجعة:
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeNextSession({ ...nextSession, needsMedication: false })
              }
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                !nextSession.needsMedication
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-500'
              }`}
            >
              لا
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeNextSession({ ...nextSession, needsMedication: true })
              }
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                nextSession.needsMedication ? 'text-white' : 'text-zinc-500'
              }`}
              style={
                nextSession.needsMedication
                  ? { backgroundColor: accentHex }
                  : undefined
              }
            >
              <Pill className="h-3 w-3" />
              <span>نعم</span>
            </button>
          </div>
        </div>

        <input
          type="text"
          value={nextSession.procedureSummary}
          onChange={(e) =>
            onChangeNextSession({
              ...nextSession,
              procedureSummary: e.target.value,
            })
          }
          placeholder="ما المطلوب في الزيارة القادمة؟ (مثال: تقييم استجابة العلاج، مراجعة نتائج التحاليل، رفع الغرز)..."
          className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs"
        />

        {nextSession.needsMedication && (
          <input
            type="text"
            value={nextSession.medicationNotes || ''}
            onChange={(e) =>
              onChangeNextSession({
                ...nextSession,
                medicationNotes: e.target.value,
              })
            }
            placeholder="ملاحظات الأدوية للجلسة القادمة..."
            className="mt-2.5 w-full rounded-xl border border-amber-300 px-3.5 py-2 text-xs"
          />
        )}
      </div>
    </div>
  );
}
