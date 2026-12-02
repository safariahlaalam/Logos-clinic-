'use client';

import React, { useState } from 'react';
import {
  MapPin,
  Trash2,
  Camera,
  CheckCircle2,
  Layers,
  ImagePlus,
  Sparkles,
} from 'lucide-react';
import {
  AnatomicalPinMark,
  AnatomicalStructureCategory,
  Anatomy3DModelType,
  AnatomySnapshot,
  BeforeAfterPhotoPair,
  DentalToothCondition,
  DentalToothRecord,
  UiLanguage,
} from '@/types/logos';

interface InteractiveAnatomyStudioProps {
  modelType: Anatomy3DModelType;
  specialtyNameAr: string;
  specialtyNameEn: string;
  enableBeforeAfter: boolean;
  lang: UiLanguage;
  pins: AnatomicalPinMark[];
  onChangePins: (pins: AnatomicalPinMark[]) => void;
  dentalChart: DentalToothRecord[];
  onChangeDentalChart: (chart: DentalToothRecord[]) => void;
  snapshots: AnatomySnapshot[];
  onAddSnapshot: (snapshot: AnatomySnapshot) => void;
  beforeAfterPairs?: BeforeAfterPhotoPair[];
  onAddBeforeAfterPair?: (pair: BeforeAfterPhotoPair) => void;
  patientId?: string;
  visitId?: string;
}

const MODEL_STRUCTURES: Record<
  Exclude<Anatomy3DModelType, 'none'>,
  {
    titleAr: string;
    titleEn: string;
    landmarks: {
      id: string;
      nameAr: string;
      nameEn: string;
      category: AnatomicalStructureCategory;
      x: number;
      y: number;
    }[];
  }
> = {
  dental_jaw: {
    titleAr: 'مخطط الفكين والأسنان التفاعلي (FDI Odontogram)',
    titleEn: 'Interactive Dental Jaw & FDI Odontogram',
    landmarks: [
      { id: 'maxilla_ant', nameAr: 'الفك العلوي الأمامي', nameEn: 'Anterior Maxilla', category: 'bone', x: 50, y: 24 },
      { id: 'mandible_body', nameAr: 'جسم الفك السفلي', nameEn: 'Mandibular Body', category: 'bone', x: 50, y: 76 },
      { id: 'tmj_right', nameAr: 'مفصل الفك الأيمن (TMJ)', nameEn: 'Right TMJ', category: 'ligament', x: 18, y: 42 },
      { id: 'tmj_left', nameAr: 'مفصل الفك الأيسر (TMJ)', nameEn: 'Left TMJ', category: 'ligament', x: 82, y: 42 },
      { id: 'ian_nerve', nameAr: 'العصب السنخي السفلي', nameEn: 'Inferior Alveolar Nerve', category: 'nerve', x: 74, y: 68 },
    ],
  },
  facial_anatomy: {
    titleAr: 'خريطة تشريح الوجه والعضلات التعبيرية والأوعية',
    titleEn: 'Facial Muscles, Vascular Zones & Aesthetic Map',
    landmarks: [
      { id: 'frontalis', nameAr: 'العضلة الجبهية (Frontalis)', nameEn: 'Frontalis Muscle', category: 'muscle', x: 50, y: 18 },
      { id: 'glabella', nameAr: 'منطقة المقطب (Glabellar Complex)', nameEn: 'Glabellar Complex', category: 'muscle', x: 50, y: 31 },
      { id: 'tear_trough', nameAr: 'مجرى الدمع (Tear Trough)', nameEn: 'Infraorbital Tear Trough', category: 'organ_part', x: 37, y: 42 },
      { id: 'zygomatic', nameAr: 'الوجنة (Zygomatic Malar Pad)', nameEn: 'Zygomatic Malar Region', category: 'muscle', x: 66, y: 49 },
      { id: 'nasolabial', nameAr: 'الطية الأنفية الشفوية', nameEn: 'Nasolabial Fold', category: 'organ_part', x: 39, y: 60 },
      { id: 'lips_orbicularis', nameAr: 'الشفاه (Orbicularis Oris)', nameEn: 'Upper & Lower Lips', category: 'muscle', x: 50, y: 71 },
      { id: 'masseter_jaw', nameAr: 'زاوية الفك والماضغة (Masseter)', nameEn: 'Masseter & Mandibular Angle', category: 'muscle', x: 73, y: 73 },
      { id: 'mentalis', nameAr: 'الذقن (Mentalis)', nameEn: 'Chin / Mentalis', category: 'muscle', x: 50, y: 86 },
    ],
  },
  cardiac_heart: {
    titleAr: 'تشريح القلب والشرايين التاجية والصمامات',
    titleEn: 'Cardiac Chambers, Valves & Coronary Arteries',
    landmarks: [
      { id: 'aortic_arch', nameAr: 'قوس الأبهر (Aortic Arch)', nameEn: 'Aortic Arch', category: 'artery', x: 48, y: 16 },
      { id: 'lad_artery', nameAr: 'الشريان الأمامي النازل (LAD)', nameEn: 'Left Anterior Descending (LAD)', category: 'artery', x: 60, y: 48 },
      { id: 'rca_artery', nameAr: 'الشريان التاجي الأيمن (RCA)', nameEn: 'Right Coronary Artery (RCA)', category: 'artery', x: 34, y: 46 },
      { id: 'mitral_valve', nameAr: 'الصمام التاجي (Mitral Valve)', nameEn: 'Mitral Valve', category: 'valve', x: 58, y: 38 },
      { id: 'aortic_valve', nameAr: 'الصمام الأبهري (Aortic Valve)', nameEn: 'Aortic Valve', category: 'valve', x: 47, y: 34 },
      { id: 'left_ventricle', nameAr: 'البطين الأيسر (Left Ventricle)', nameEn: 'Left Ventricle', category: 'chamber', x: 62, y: 65 },
    ],
  },
  ocular_eye: {
    titleAr: 'تشريح العين والشبكية والعصب البصري',
    titleEn: 'Ocular Anatomy, Retina & Optic Nerve',
    landmarks: [
      { id: 'cornea', nameAr: 'القرنية (Cornea)', nameEn: 'Cornea', category: 'organ_part', x: 24, y: 50 },
      { id: 'lens', nameAr: 'عدسة العين (Crystalline Lens)', nameEn: 'Crystalline Lens', category: 'organ_part', x: 35, y: 50 },
      { id: 'macula', nameAr: 'اللطخة الصفراء (Macula)', nameEn: 'Macula Lutea', category: 'organ_part', x: 74, y: 44 },
      { id: 'optic_nerve', nameAr: 'العصب البصري (Optic Nerve)', nameEn: 'Optic Nerve Head', category: 'nerve', x: 78, y: 58 },
    ],
  },
  neuro_brain_spine: {
    titleAr: 'تشريح الدماغ والفقرات والجذور العصبية',
    titleEn: 'Brain Lobes, Spine & Nerve Roots',
    landmarks: [
      { id: 'frontal_lobe', nameAr: 'الفص الجبهي (Frontal Lobe)', nameEn: 'Frontal Lobe', category: 'lobe', x: 34, y: 26 },
      { id: 'temporal_lobe', nameAr: 'الفص الصدغي (Temporal Lobe)', nameEn: 'Temporal Lobe', category: 'lobe', x: 52, y: 38 },
      { id: 'cervical_c5_c6', nameAr: 'الفقرات العنقية (C5-C6)', nameEn: 'Cervical Spine C5-C6', category: 'bone', x: 50, y: 56 },
      { id: 'lumbar_l4_l5', nameAr: 'الفقرات القطنية (L4-L5)', nameEn: 'Lumbar Disc L4-L5', category: 'bone', x: 50, y: 74 },
      { id: 'lumbar_l5_s1', nameAr: 'الفقرات القطنية العجزية (L5-S1)', nameEn: 'Lumbosacral L5-S1', category: 'nerve', x: 50, y: 84 },
    ],
  },
  surgical_visceral: {
    titleAr: 'تشريح الأحشاء والبطن والغدد',
    titleEn: 'Visceral, Hepatobiliary & GI Anatomy',
    landmarks: [
      { id: 'thyroid', nameAr: 'الغدة الدرقية (Thyroid Gland)', nameEn: 'Thyroid Gland', category: 'organ_part', x: 50, y: 16 },
      { id: 'liver_gallbladder', nameAr: 'الكبد والمرارة (RHC)', nameEn: 'Liver & Gallbladder', category: 'organ_part', x: 36, y: 42 },
      { id: 'stomach_epigastrium', nameAr: 'المعدة والشرسوف', nameEn: 'Stomach & Epigastrium', category: 'organ_part', x: 58, y: 44 },
      { id: 'appendix_rif', nameAr: 'الزائدة الدودية (RIF)', nameEn: 'Appendix / McBurney Point', category: 'organ_part', x: 35, y: 68 },
      { id: 'inguinal_canal', nameAr: 'القناة الإربية (Inguinal Canal)', nameEn: 'Inguinal Region', category: 'ligament', x: 38, y: 82 },
    ],
  },
  orthopedic_msk: {
    titleAr: 'تشريح المفاصل والعظام والأوتار',
    titleEn: 'Musculoskeletal & Joint Anatomy',
    landmarks: [
      { id: 'rotator_cuff', nameAr: 'أوتار الكتف (Rotator Cuff)', nameEn: 'Shoulder Rotator Cuff', category: 'ligament', x: 30, y: 26 },
      { id: 'medial_meniscus', nameAr: 'الغضروف الهلالي الإنسي للركبة', nameEn: 'Medial Meniscus', category: 'ligament', x: 44, y: 64 },
      { id: 'acl_ligament', nameAr: 'الرباط الصليبي الأمامي (ACL)', nameEn: 'Anterior Cruciate Ligament', category: 'ligament', x: 55, y: 64 },
      { id: 'plantar_fascia', nameAr: 'اللفافة الأخمصية والكعب', nameEn: 'Plantar Fascia & Calcaneus', category: 'ligament', x: 50, y: 88 },
    ],
  },
  ent_airway: {
    titleAr: 'تشريح الأنف والجيوب والأذن والحنجرة',
    titleEn: 'ENT Sinuses, Ear & Upper Airway',
    landmarks: [
      { id: 'frontal_sinus', nameAr: 'الجيوب الجبهية (Frontal Sinuses)', nameEn: 'Frontal Sinuses', category: 'organ_part', x: 50, y: 22 },
      { id: 'maxillary_sinus', nameAr: 'الجيوب الفكية والحاجز الأنفي', nameEn: 'Maxillary Sinus & Septum', category: 'organ_part', x: 50, y: 42 },
      { id: 'tympanic_membrane', nameAr: 'غشاء الطبل والأذن الوسطى', nameEn: 'Tympanic Membrane & Middle Ear', category: 'organ_part', x: 24, y: 45 },
      { id: 'palatine_tonsils', nameAr: 'اللوزتان والبلعوم (Tonsils)', nameEn: 'Palatine Tonsils & Oropharynx', category: 'organ_part', x: 50, y: 64 },
      { id: 'vocal_cords', nameAr: 'الحنجرة والحبال الصوتية', nameEn: 'Larynx & Vocal Folds', category: 'organ_part', x: 50, y: 80 },
    ],
  },
  urology_renal: {
    titleAr: 'تشريح الكلى والحالبين والمثانة والبروستات',
    titleEn: 'Renal, Ureteric, Bladder & Prostate Anatomy',
    landmarks: [
      { id: 'right_kidney', nameAr: 'الكلية اليمنى (Right Kidney)', nameEn: 'Right Kidney', category: 'organ_part', x: 35, y: 34 },
      { id: 'left_kidney', nameAr: 'الكلية اليسرى (Left Kidney)', nameEn: 'Left Kidney', category: 'organ_part', x: 65, y: 32 },
      { id: 'ureters', nameAr: 'الحالب (Ureter)', nameEn: 'Ureter', category: 'organ_part', x: 38, y: 54 },
      { id: 'urinary_bladder', nameAr: 'المثانة البولية (Urinary Bladder)', nameEn: 'Urinary Bladder', category: 'organ_part', x: 50, y: 74 },
      { id: 'prostate', nameAr: 'غدة البروستات (Prostate)', nameEn: 'Prostate Gland', category: 'organ_part', x: 50, y: 86 },
    ],
  },
  obgyn_pelvic: {
    titleAr: 'تشريح الرحم والمبايض والحوض',
    titleEn: 'Uterus, Ovaries & Pelvic Anatomy',
    landmarks: [
      { id: 'uterine_fundus', nameAr: 'قاع وجسم الرحم (Uterine Body)', nameEn: 'Uterine Corpus', category: 'organ_part', x: 50, y: 42 },
      { id: 'right_ovary', nameAr: 'المبيض الأيمن (Right Ovary)', nameEn: 'Right Ovary & Tube', category: 'organ_part', x: 28, y: 38 },
      { id: 'left_ovary', nameAr: 'المبيض الأيسر (Left Ovary)', nameEn: 'Left Ovary & Tube', category: 'organ_part', x: 72, y: 38 },
      { id: 'cervix', nameAr: 'عنق الرحم (Cervix)', nameEn: 'Uterine Cervix', category: 'organ_part', x: 50, y: 66 },
    ],
  },
};

const UPPER_FDI_TEETH = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
];
const LOWER_FDI_TEETH = [
  '48', '47', '46', '45', '44', '43', '42', '41',
  '31', '32', '33', '34', '35', '36', '37', '38',
];

const TOOTH_CONDITIONS: {
  id: DentalToothCondition;
  labelAr: string;
  labelEn: string;
  badgeClass: string;
}[] = [
  { id: 'healthy', labelAr: 'سليم', labelEn: 'Healthy', badgeClass: 'bg-clinic-card border-clinic-border text-clinic-ink' },
  { id: 'caries', labelAr: 'تسوس', labelEn: 'Caries', badgeClass: 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-200' },
  { id: 'filled', labelAr: 'حشوة', labelEn: 'Filled', badgeClass: 'bg-sky-500/20 border-sky-500 text-sky-700 dark:text-sky-200' },
  { id: 'rct', labelAr: 'حشوة جذر', labelEn: 'RCT', badgeClass: 'bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-200' },
  { id: 'crown', labelAr: 'تغليف زيركون', labelEn: 'Crown', badgeClass: 'bg-purple-500/20 border-purple-500 text-purple-700 dark:text-purple-200' },
  { id: 'implant', labelAr: 'زراعة', labelEn: 'Implant', badgeClass: 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-200' },
  { id: 'extraction_planned', labelAr: 'قلع مقرر', labelEn: 'Extract', badgeClass: 'bg-orange-500/20 border-orange-500 text-orange-700 dark:text-orange-200' },
  { id: 'missing', labelAr: 'مفقود', labelEn: 'Missing', badgeClass: 'bg-slate-400/20 border-slate-400 text-slate-500 line-through' },
];

export default function InteractiveAnatomyStudio({
  modelType,
  specialtyNameAr,
  specialtyNameEn,
  enableBeforeAfter,
  lang,
  pins,
  onChangePins,
  dentalChart,
  onChangeDentalChart,
  snapshots,
  onAddSnapshot,
  beforeAfterPairs = [],
  onAddBeforeAfterPair,
  patientId = 'pat-demo',
  visitId = 'vis-demo',
}: InteractiveAnatomyStudioProps) {
  const isAr = lang === 'ar';
  const [selectedCondition, setSelectedCondition] =
    useState<DentalToothCondition>('caries');
  const [pinSeverity, setPinSeverity] = useState<'finding' | 'lesion' | 'target'>(
    'finding'
  );
  const [pinNote, setPinNote] = useState('');
  const [snapshotToast, setSnapshotToast] = useState(false);

  // Before / After state
  const [baTitle, setBaTitle] = useState('');
  const [beforeUrl, setBeforeUrl] = useState('');
  const [afterUrl, setAfterUrl] = useState('');

  const resolvedModel: Exclude<Anatomy3DModelType, 'none'> =
    modelType === 'none' ? 'surgical_visceral' : modelType;
  const specModel = MODEL_STRUCTURES[resolvedModel];

  const handleToggleLandmark = (lm: (typeof specModel.landmarks)[number]) => {
    const existing = pins.find((p) => p.structureId === lm.id);
    if (existing) {
      onChangePins(pins.filter((p) => p.id !== existing.id));
      return;
    }
    const colorMap = {
      finding: '#0284c7',
      lesion: '#e11d48',
      target: '#059669',
    };
    const newPin: AnatomicalPinMark = {
      id: `pin-${Date.now()}-${lm.id}`,
      modelType: resolvedModel,
      structureId: lm.id,
      structureNameAr: lm.nameAr,
      structureNameEn: lm.nameEn,
      category: lm.category,
      coordinates3D: [lm.x, lm.y, 0],
      severity: pinSeverity,
      note: pinNote.trim() || undefined,
      color: colorMap[pinSeverity],
      createdAt: new Date().toISOString(),
    };
    onChangePins([...pins, newPin]);
    setPinNote('');
  };

  const handleToothClick = (fdi: string) => {
    const existing = dentalChart.find((t) => t.fdiNumber === fdi);
    if (existing && existing.condition === selectedCondition) {
      onChangeDentalChart(dentalChart.filter((t) => t.fdiNumber !== fdi));
      return;
    }
    const updated: DentalToothRecord = {
      fdiNumber: fdi,
      condition: selectedCondition,
      updatedAt: new Date().toISOString(),
    };
    const next = dentalChart.filter((t) => t.fdiNumber !== fdi);
    if (selectedCondition !== 'healthy') {
      next.push(updated);
    }
    onChangeDentalChart(next);
  };

  const handleCaptureSnapshot = () => {
    const summaryText =
      pins.map((p) => (isAr ? p.structureNameAr : p.structureNameEn)).join('، ') ||
      (isAr ? 'تخطيط تشريحي سريري' : 'Clinical Anatomical Map');

    // Generate clean SVG data URL snapshot for print reports
    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="220" viewBox="0 0 600 220">
      <rect width="600" height="220" rx="16" fill="#f0fdfa" stroke="#0f766e" stroke-width="2"/>
      <text x="300" y="38" font-family="sans-serif" font-size="16" font-weight="bold" fill="#0f766e" text-anchor="middle">${specModel.titleEn}</text>
      <text x="300" y="75" font-family="sans-serif" font-size="13" fill="#1e293b" text-anchor="middle">Marked Structures: ${pins.length} | Dental Findings: ${dentalChart.length}</text>
      <text x="300" y="115" font-family="sans-serif" font-size="12" fill="#475569" text-anchor="middle">${summaryText.slice(0, 75)}</text>
      <text x="300" y="185" font-family="sans-serif" font-size="11" fill="#0d9488" text-anchor="middle">LOGOS Clinic Precision Anatomy Snapshot • ${new Date().toLocaleDateString()}</text>
    </svg>`;
    const dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svgContent)}`;

    onAddSnapshot({
      id: `snap-${Date.now()}`,
      modelType: resolvedModel,
      imageDataUrl: dataUrl,
      pins: [...pins],
      caption: summaryText,
      createdAt: new Date().toISOString(),
    });
    setSnapshotToast(true);
    setTimeout(() => setSnapshotToast(false), 2500);
  };

  const handleImageFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'before' | 'after'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (target === 'before') setBeforeUrl(result);
      else setAfterUrl(result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBeforeAfter = () => {
    if (!beforeUrl || !afterUrl || !onAddBeforeAfterPair) return;
    onAddBeforeAfterPair({
      id: `ba-${Date.now()}`,
      patientId,
      visitId,
      procedureTitle:
        baTitle.trim() || (isAr ? 'جلسة علاجية تجميلية' : 'Clinical Aesthetic Session'),
      beforeImageUrl: beforeUrl,
      afterImageUrl: afterUrl,
      dateBefore: new Date().toISOString().split('T')[0],
      dateAfter: new Date().toISOString().split('T')[0],
    });
    setBaTitle('');
    setBeforeUrl('');
    setAfterUrl('');
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600/15 text-teal-600 dark:text-teal-400">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-clinic-ink">
              {isAr ? specModel.titleAr : specModel.titleEn}
            </h3>
            <p className="text-xs text-clinic-secondary">
              {isAr
                ? `مُهيّأ تلقائياً لاختصاص: ${specialtyNameAr}`
                : `Configured for: ${specialtyNameEn}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCaptureSnapshot}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
          >
            <Camera className="h-4 w-4" />
            <span>
              {isAr
                ? 'التقاط لقطة للتقرير الطبي'
                : 'Attach Snapshot to Report'}
            </span>
          </button>
          {snapshotToast && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isAr ? 'تم إرفاق اللقطة' : 'Attached'}
            </span>
          )}
        </div>
      </div>

      {/* Dental FDI Odontogram when Dentistry */}
      {resolvedModel === 'dental_jaw' && (
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-clinic-ink">
                {isAr
                  ? 'مخطط الأسنان الرقمي التفاعلي (نظام FDI العالمي)'
                  : 'Interactive FDI Dental Chart (Adult Dentition)'}
              </h4>
              <p className="text-xs text-clinic-secondary">
                {isAr
                  ? 'اختر الحالة السريرية ثم اضغط على رقم السن لتوثيقها فوراً'
                  : 'Select a clinical condition then click any tooth number to mark it'}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TOOTH_CONDITIONS.map((cond) => (
                <button
                  key={cond.id}
                  onClick={() => setSelectedCondition(cond.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    selectedCondition === cond.id
                      ? 'ring-2 ring-teal-500 ' + cond.badgeClass
                      : cond.badgeClass + ' opacity-80 hover:opacity-100'
                  }`}
                >
                  {isAr ? cond.labelAr : cond.labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* Upper Arch */}
          <div className="space-y-3">
            <div className="text-center text-[11px] font-semibold text-clinic-muted">
              {isAr ? 'الفك العلوي (Upper Maxillary Arch)' : 'Upper Maxillary Arch'}
            </div>
            <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-16">
              {UPPER_FDI_TEETH.map((fdi) => {
                const rec = dentalChart.find((t) => t.fdiNumber === fdi);
                const condMeta = TOOTH_CONDITIONS.find(
                  (c) => c.id === (rec?.condition || 'healthy')
                );
                return (
                  <button
                    key={fdi}
                    onClick={() => handleToothClick(fdi)}
                    className={`flex flex-col items-center justify-center rounded-xl border py-2 text-xs font-bold transition hover:scale-105 ${
                      condMeta?.badgeClass || ''
                    }`}
                    title={rec ? `${fdi}: ${rec.condition}` : fdi}
                  >
                    <span>{fdi}</span>
                    <span className="mt-0.5 text-[9px] font-medium opacity-80">
                      {rec
                        ? isAr
                          ? condMeta?.labelAr
                          : condMeta?.labelEn
                        : '•'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="my-2 border-t border-dashed border-clinic-border" />

            {/* Lower Arch */}
            <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-16">
              {LOWER_FDI_TEETH.map((fdi) => {
                const rec = dentalChart.find((t) => t.fdiNumber === fdi);
                const condMeta = TOOTH_CONDITIONS.find(
                  (c) => c.id === (rec?.condition || 'healthy')
                );
                return (
                  <button
                    key={fdi}
                    onClick={() => handleToothClick(fdi)}
                    className={`flex flex-col items-center justify-center rounded-xl border py-2 text-xs font-bold transition hover:scale-105 ${
                      condMeta?.badgeClass || ''
                    }`}
                    title={rec ? `${fdi}: ${rec.condition}` : fdi}
                  >
                    <span>{fdi}</span>
                    <span className="mt-0.5 text-[9px] font-medium opacity-80">
                      {rec
                        ? isAr
                          ? condMeta?.labelAr
                          : condMeta?.labelEn
                        : '•'}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="text-center text-[11px] font-semibold text-clinic-muted">
              {isAr ? 'الفك السفلي (Lower Mandibular Arch)' : 'Lower Mandibular Arch'}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Anatomical Canvas + Pin List */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-clinic-ink">
              {isAr
                ? 'اضغط على النقاط التشريحية لتحديد موضع الإصابة أو الحقن:'
                : 'Click anatomical landmarks to place clinical pins:'}
            </span>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'finding', ar: 'ملاحظة فحص', en: 'Finding', cls: 'bg-sky-600' },
                  { id: 'lesion', ar: 'آفة / ألم', en: 'Lesion', cls: 'bg-rose-600' },
                  { id: 'target', ar: 'هدف حقن/إجراء', en: 'Target', cls: 'bg-emerald-600' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setPinSeverity(t.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold text-white transition ${
                    t.cls
                  } ${pinSeverity === t.id ? 'ring-2 ring-offset-1' : 'opacity-65'}`}
                >
                  {isAr ? t.ar : t.en}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={pinNote}
            onChange={(e) => setPinNote(e.target.value)}
            placeholder={
              isAr
                ? 'ملاحظة اختيارية تُرفق مع الدبوس التشريحي القادم (مثال: 0.5ml Filler / ألم موضعي)...'
                : 'Optional note for next pin (e.g., 0.5ml Filler / local tenderness)...'
            }
            className="mb-3 w-full rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
          />

          {/* Interactive Vector Diagram */}
          <div className="relative mx-auto aspect-[4/3] w-full max-w-lg overflow-hidden rounded-2xl border border-teal-600/20 bg-gradient-to-b from-teal-950/90 to-slate-900 p-4 shadow-inner">
            <svg
              viewBox="0 0 100 100"
              className="h-full w-full opacity-45"
              fill="none"
              stroke="#2dd4bf"
              strokeWidth="0.8"
            >
              <ellipse cx="50" cy="50" rx="34" ry="42" />
              <path d="M50 8 V92 M16 50 H84" strokeDasharray="2 2" />
              <circle cx="50" cy="50" r="22" strokeDasharray="1.5 1.5" />
            </svg>

            {specModel.landmarks.map((lm) => {
              const activePin = pins.find((p) => p.structureId === lm.id);
              return (
                <button
                  key={lm.id}
                  type="button"
                  onClick={() => handleToggleLandmark(lm)}
                  style={{ left: `${lm.x}%`, top: `${lm.y}%` }}
                  className={`group absolute -translate-x-1/2 -translate-y-1/2 transform transition-all ${
                    activePin ? 'z-20 scale-110' : 'z-10 hover:scale-110'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold shadow-lg ${
                      activePin
                        ? 'border-white bg-rose-600 text-white'
                        : 'border-teal-400/50 bg-slate-900/90 text-teal-100 hover:bg-teal-700'
                    }`}
                  >
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="whitespace-nowrap">
                      {isAr ? lm.nameAr : lm.nameEn}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Marked Pins & Snapshots Summary */}
        <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm lg:col-span-5">
          <h4 className="flex items-center gap-2 text-sm font-bold text-clinic-ink">
            <Sparkles className="h-4 w-4 text-teal-600" />
            <span>
              {isAr
                ? `العلامات التشريحية المثبتة (${pins.length})`
                : `Marked Anatomical Pins (${pins.length})`}
            </span>
          </h4>

          {pins.length === 0 ? (
            <div className="rounded-xl border border-dashed border-clinic-border p-6 text-center text-xs text-clinic-secondary">
              {isAr
                ? 'لم يتم تحديد أي نقاط تشريحية بعد. اضغط على أي معلم تشريحي في المخطط لإضافته.'
                : 'No landmarks marked yet. Click any anatomical landmark on the diagram to pin it.'}
            </div>
          ) : (
            <div className="space-y-2">
              {pins.map((pin) => (
                <div
                  key={pin.id}
                  className="flex items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/60 px-3 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-clinic-ink">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: pin.color }}
                      />
                      <span>
                        {isAr ? pin.structureNameAr : pin.structureNameEn}
                      </span>
                    </div>
                    {pin.note && (
                      <p className="mt-0.5 text-[11px] text-clinic-secondary">
                        {pin.note}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() =>
                      onChangePins(pins.filter((p) => p.id !== pin.id))
                    }
                    className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {snapshots.length > 0 && (
            <div className="border-t border-clinic-border pt-3">
              <div className="mb-2 text-xs font-bold text-clinic-ink">
                {isAr
                  ? `اللقطات المرفقة بالتقرير (${snapshots.length})`
                  : `Report-Attached Snapshots (${snapshots.length})`}
              </div>
              <div className="space-y-2">
                {snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="overflow-hidden rounded-xl border border-clinic-border bg-clinic-subtle p-2"
                  >
                    <img
                      src={snap.imageDataUrl}
                      alt={snap.caption || 'Anatomy Snapshot'}
                      className="h-24 w-full rounded-lg object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Before / After Gallery (Strictly enabled for Dentistry, Dermatology, Plastic Surgery) */}
      {enableBeforeAfter && (
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <ImagePlus className="h-5 w-5 text-pink-600" />
            <div>
              <h4 className="text-sm font-bold text-clinic-ink">
                {isAr
                  ? 'معرض توثيق النتائج (قبل وبعد الإجراء)'
                  : 'Clinical Before & After Documentation Gallery'}
              </h4>
              <p className="text-xs text-clinic-secondary">
                {isAr
                  ? 'مخصص حصرياً لاختصاصات الجلدية والتجميل وطب الأسنان'
                  : 'Dedicated exclusively to Dermatology, Plastic Surgery & Dentistry'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={baTitle}
              onChange={(e) => setBaTitle(e.target.value)}
              placeholder={
                isAr ? 'عنوان الإجراء (مثال: فيلر / ليزر / ابتسامة)...' : 'Procedure title...'
              }
              className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs text-clinic-ink outline-none"
            />
            <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-semibold text-clinic-ink hover:border-teal-600">
              <span>
                {beforeUrl
                  ? isAr
                    ? '✓ تم اختيار صورة قبل'
                    : '✓ Before Selected'
                  : isAr
                  ? '+ رفع صورة (قبل)'
                  : '+ Upload Before'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleImageFileUpload(e, 'before')}
                className="hidden"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-semibold text-clinic-ink hover:border-teal-600">
              <span>
                {afterUrl
                  ? isAr
                    ? '✓ تم اختيار صورة بعد'
                    : '✓ After Selected'
                  : isAr
                  ? '+ رفع صورة (بعد)'
                  : '+ Upload After'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleImageFileUpload(e, 'after')}
                className="hidden"
              />
            </label>
            <button
              onClick={handleSaveBeforeAfter}
              disabled={!beforeUrl || !afterUrl}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-700 disabled:opacity-40"
            >
              {isAr ? 'حفظ المقارنة في ملف المريض' : 'Save Comparison'}
            </button>
          </div>

          {beforeAfterPairs.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {beforeAfterPairs.map((pair) => (
                <div
                  key={pair.id}
                  className="rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3"
                >
                  <div className="mb-2 text-xs font-bold text-clinic-ink">
                    {pair.procedureTitle}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <img
                        src={pair.beforeImageUrl}
                        alt="Before"
                        className="h-36 w-full rounded-lg object-cover"
                      />
                      <div className="mt-1 text-center text-[10px] font-semibold text-clinic-secondary">
                        {isAr ? 'قبل (Before)' : 'Before'}
                      </div>
                    </div>
                    <div>
                      <img
                        src={pair.afterImageUrl}
                        alt="After"
                        className="h-36 w-full rounded-lg object-cover"
                      />
                      <div className="mt-1 text-center text-[10px] font-semibold text-teal-600">
                        {isAr ? 'بعد (After)' : 'After'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
