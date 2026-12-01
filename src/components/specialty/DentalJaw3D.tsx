'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Pencil,
  Eraser,
  MapPin,
  Camera,
  Layers,
  Eye,
  EyeOff,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  Anatomy3DModelType,
  AnatomicalPinMark,
  AnatomicalStructureCategory,
  AnatomySnapshot,
  SpecialtyId,
} from '@/types/logos';

interface AnatomicalStructureDef {
  id: string;
  nameAr: string;
  nameEn: string;
  category: AnatomicalStructureCategory;
  color: string;
  x: number; // % coordinate on interactive SVG/Canvas view
  y: number;
  descriptionAr: string;
}

const CATEGORY_LABELS_AR: Record<AnatomicalStructureCategory, string> = {
  artery: 'شريان',
  vein: 'وريد',
  nerve: 'عصب',
  muscle: 'عضلة',
  bone: 'عظم / غضروف',
  chamber: 'حجرة قلبية',
  valve: 'صمام قلبي',
  lobe: 'فص دماغي',
  organ_part: 'جزء تشريحي',
  tooth: 'سن / جذر',
  ligament: 'رباط / وتر',
};

const MODEL_STRUCTURES: Record<Exclude<Anatomy3DModelType, 'none'>, AnatomicalStructureDef[]> = {
  // 1. الفك ثلاثي الأبعاد لطب الأسنان فقط
  dental_jaw: [
    { id: 'tooth-11', nameAr: 'القاطع المركزي العلوي الأيمن (#11)', nameEn: 'Maxillary Right Central Incisor', category: 'tooth', color: '#0284C7', x: 46, y: 31, descriptionAr: 'جذر مخروطي مفرد وتاج عريض للقطع' },
    { id: 'tooth-21', nameAr: 'القاطع المركزي العلوي الأيسر (#21)', nameEn: 'Maxillary Left Central Incisor', category: 'tooth', color: '#0284C7', x: 54, y: 31, descriptionAr: 'جذر مخروطي مفرد' },
    { id: 'tooth-13', nameAr: 'الناب العلوي الأيمن (#13)', nameEn: 'Maxillary Right Canine', category: 'tooth', color: '#0369A1', x: 35, y: 34, descriptionAr: 'أطول جذر في الفك العلوي (دعامة الناب)' },
    { id: 'tooth-16', nameAr: 'الرحى الأولى العلوية اليمنى (#16)', nameEn: 'Maxillary Right First Molar', category: 'tooth', color: '#0EA5E9', x: 24, y: 40, descriptionAr: '3 جذور (حنكي، أنسي دهليزي، وحشي دهليزي) قريبة من الجيب الفكي' },
    { id: 'tooth-26', nameAr: 'الرحى الأولى العلوية اليسرى (#26)', nameEn: 'Maxillary Left First Molar', category: 'tooth', color: '#0EA5E9', x: 76, y: 40, descriptionAr: '3 جذور وقنوات جذرية (MB1, MB2, DB, P)' },
    { id: 'tooth-36', nameAr: 'الرحى الأولى السفلية اليسرى (#36)', nameEn: 'Mandibular Left First Molar', category: 'tooth', color: '#0D9488', x: 75, y: 63, descriptionAr: 'جذران (أنسي ووحشي) مع 3-4 قنوات جذرية' },
    { id: 'tooth-46', nameAr: 'الرحى الأولى السفلية اليمنى (#46)', nameEn: 'Mandibular Right First Molar', category: 'tooth', color: '#0D9488', x: 25, y: 63, descriptionAr: 'أول رحى دائمة تبزغ في الفم' },
    { id: 'tooth-48', nameAr: 'ضرس العقل السفلي الأيمن (#48)', nameEn: 'Mandibular Right Third Molar', category: 'tooth', color: '#D97706', x: 18, y: 58, descriptionAr: 'مجاور لقناة العصب السنخي السفلي (IAN)' },
    { id: 'nerve-ian', nameAr: 'العصب السنخي السفلي (IAN)', nameEn: 'Inferior Alveolar Nerve', category: 'nerve', color: '#EAB308', x: 22, y: 74, descriptionAr: 'فرع من العصب مثلث التوائم V3 يمر داخل القناة الفكية السفلية' },
    { id: 'bone-tmj', nameAr: 'المفصل الفكي الصدغي (TMJ)', nameEn: 'Temporomandibular Joint', category: 'bone', color: '#64748B', x: 15, y: 46, descriptionAr: 'اللقمة الفكية والقرص المفصلي والحفرة العنابية' },
  ],

  // 2. تشريح الوجه لأطباء الأسنان والتجميل والجلدية
  facial_anatomy: [
    { id: 'nerve-cn5', nameAr: 'العصب الخامس (مثلث التوائم - V1, V2, V3)', nameEn: 'Trigeminal Nerve (CN V)', category: 'nerve', color: '#EAB308', x: 34, y: 45, descriptionAr: 'العصب الحسي الرئيسي للوجه والأسنان والجيوب' },
    { id: 'nerve-cn7', nameAr: 'العصب السابع (العصب الوجهي)', nameEn: 'Facial Nerve (CN VII)', category: 'nerve', color: '#F59E0B', x: 26, y: 55, descriptionAr: 'يعصب عضلات التعبير الوجهي عبر فروعه الخمسة' },
    { id: 'artery-facial', nameAr: 'الشريان الوجهي والزاوي (Facial & Angular Artery)', nameEn: 'Facial & Angular Artery', category: 'artery', color: '#DC2626', x: 40, y: 58, descriptionAr: 'منطقة خطورة عالية عند حقن الفيلر في الطية الأنفية الشفوية والأنف' },
    { id: 'artery-infraorbital', nameAr: 'الشريان والعصب تحت الحجاج', nameEn: 'Infraorbital Artery & Nerve', category: 'artery', color: '#EF4444', x: 38, y: 44, descriptionAr: 'يخرج من الثقبة تحت الحجاج أسفل حافة العين' },
    { id: 'muscle-masseter', nameAr: 'العضلة الماضغة (Masseter Muscle)', nameEn: 'Masseter Muscle', category: 'muscle', color: '#E11D48', x: 29, y: 64, descriptionAr: 'هدف حقن البوتوكس لعلاج صرير الأسنان وتنحيف الفك' },
    { id: 'muscle-frontalis', nameAr: 'العضلة الجبهية والمقطبة (Frontalis & Glabella)', nameEn: 'Frontalis & Corrugator Complex', category: 'muscle', color: '#F43F5E', x: 50, y: 22, descriptionAr: 'عضلات تجاعيد الجبهة والعبوس (11 lines)' },
    { id: 'muscle-orbicularis', nameAr: 'العضلة الدويرية الفموية (Orbicularis Oris)', nameEn: 'Orbicularis Oris Muscle', category: 'muscle', color: '#FB7185', x: 50, y: 68, descriptionAr: 'عضلة الشفاه ومحيط الفم (هدف فيلر الشفاه ورفع الابتسامة اللثوية)' },
  ],

  // 3. القلب والشرايين التاجية والحجرات والصمامات
  cardiac_heart: [
    { id: 'chamber-la', nameAr: 'الأذين الأيسر (Left Atrium)', nameEn: 'Left Atrium (LA)', category: 'chamber', color: '#EF4444', x: 63, y: 38, descriptionAr: 'يستقبل الدم المؤكسج من الأوردة الرئوية الأربعة' },
    { id: 'chamber-lv', nameAr: 'البطين الأيسر (Left Ventricle)', nameEn: 'Left Ventricle (LV)', category: 'chamber', color: '#DC2626', x: 62, y: 64, descriptionAr: 'الحجرة الرئيسية لضخ الدم المؤكسج عبر الشريان الأبهر' },
    { id: 'chamber-ra', nameAr: 'الأذين الأيمن (Right Atrium)', nameEn: 'Right Atrium (RA)', category: 'chamber', color: '#2563EB', x: 36, y: 42, descriptionAr: 'يستقبل الدم غير المؤكسج من الوريد الأجوف العلوي والسفلي' },
    { id: 'chamber-rv', nameAr: 'البطين الأيمن (Right Ventricle)', nameEn: 'Right Ventricle (RV)', category: 'chamber', color: '#1D4ED8', x: 43, y: 65, descriptionAr: 'يضخ الدم إلى الشريان الرئوي نحو الرئتين' },
    { id: 'valve-mitral', nameAr: 'الصمام التاجي / الميترالي (Mitral Valve)', nameEn: 'Mitral (Bicuspid) Valve', category: 'valve', color: '#F59E0B', x: 61, y: 50, descriptionAr: 'يفصل بين الأذين الأيسر والبطين الأيسر' },
    { id: 'valve-aortic', nameAr: 'الصمام الأبهري (Aortic Valve)', nameEn: 'Aortic Valve', category: 'valve', color: '#D97706', x: 52, y: 45, descriptionAr: 'صمام ثلاثي الشرفات عند مخرج البطين الأيسر' },
    { id: 'artery-lad', nameAr: 'الشريان التاجي الأمامي النازل (LAD)', nameEn: 'Left Anterior Descending Artery', category: 'artery', color: '#B91C1C', x: 56, y: 57, descriptionAr: 'يغذي الجدار الأمامي والحاجز بين البطينين' },
    { id: 'artery-rca', nameAr: 'الشريان التاجي الأيمن (RCA)', nameEn: 'Right Coronary Artery', category: 'artery', color: '#991B1B', x: 38, y: 55, descriptionAr: 'يغذي البطين الأيمن والعقدة الجيبية والأذينية البطينية' },
    { id: 'artery-aorta', nameAr: 'قوس الأبهر (Aortic Arch)', nameEn: 'Aortic Arch', category: 'artery', color: '#DC2626', x: 51, y: 24, descriptionAr: 'الشريان الرئيسي الخارج من القلب لتغذية الجسم' },
  ],

  // 4. العين ومكوناتها
  ocular_eye: [
    { id: 'eye-cornea', nameAr: 'القرنية (Cornea)', nameEn: 'Cornea', category: 'organ_part', color: '#0EA5E9', x: 24, y: 50, descriptionAr: 'الطبقة الشفافة الأمامية المسؤولة عن ثلثي القوة الانكسارية للعين' },
    { id: 'eye-iris', nameAr: 'القزحية والبؤبؤ (Iris & Pupil)', nameEn: 'Iris & Pupil', category: 'muscle', color: '#0284C7', x: 31, y: 50, descriptionAr: 'تتحكم بكمية الضوء الداخل إلى الشبكية' },
    { id: 'eye-lens', nameAr: 'عدسة العين البلورية (Crystalline Lens)', nameEn: 'Crystalline Lens', category: 'organ_part', color: '#38BDF8', x: 38, y: 50, descriptionAr: 'موضع حدوث الساد (الماء الأبيض) وتُستبدل بعدسة صناعية في الفاكو' },
    { id: 'eye-retina', nameAr: 'الشبكية واللطخة الصفراء (Retina & Macula)', nameEn: 'Retina & Macula', category: 'nerve', color: '#E11D48', x: 74, y: 45, descriptionAr: 'النسيج العصبي الحساس للضوء (يتأثر باعتلال الشبكية السكري)' },
    { id: 'eye-optic-nerve', nameAr: 'العصب البصري (Optic Nerve - CN II)', nameEn: 'Optic Nerve', category: 'nerve', color: '#EAB308', x: 82, y: 56, descriptionAr: 'ينقل الإشارات البصرية إلى الدماغ ويتأثر بارتفاع ضغط العين (الزرق)' },
  ],

  // 5. الدماغ والعمود الفقري والمسارات العصبية
  neuro_brain_spine: [
    { id: 'brain-frontal', nameAr: 'الفص الجبهي (Frontal Lobe)', nameEn: 'Frontal Lobe', category: 'lobe', color: '#4F46E5', x: 34, y: 28, descriptionAr: 'مسؤول عن الحركة الإرادية، النطق (Broca)، والوظائف التنفيذية' },
    { id: 'brain-parietal', nameAr: 'الفص الجداري (Parietal Lobe)', nameEn: 'Parietal Lobe', category: 'lobe', color: '#6366F1', x: 56, y: 24, descriptionAr: 'معالجة الإحساس الجسدي والإدراك المكاني' },
    { id: 'brain-temporal', nameAr: 'الفص الصدغي (Temporal Lobe)', nameEn: 'Temporal Lobe', category: 'lobe', color: '#8B5CF6', x: 48, y: 42, descriptionAr: 'السمع، الذاكرة، وفهم اللغة (Wernicke)' },
    { id: 'brain-occipital', nameAr: 'الفص القذالي (Occipital Lobe)', nameEn: 'Occipital Lobe', category: 'lobe', color: '#7C3AED', x: 72, y: 34, descriptionAr: 'المركز البصري الرئيسي في القشرة المخية' },
    { id: 'spine-cervical', nameAr: 'الفقرات العنقية (C1 - C7)', nameEn: 'Cervical Spine', category: 'bone', color: '#0284C7', x: 54, y: 56, descriptionAr: 'موضع الانزلاق الغضروفي العنقي C5-C6 / C6-C7' },
    { id: 'spine-lumbar', nameAr: 'الفقرات القطنية (L1 - L5 & S1)', nameEn: 'Lumbosacral Spine', category: 'bone', color: '#D97706', x: 54, y: 78, descriptionAr: 'أكثر مواضع الانزلاق الغضروفي وضغط جذور العصب الوركي (L4-L5, L5-S1)' },
  ],

  // 6. الأعضاء الجراحية والباطنية
  surgical_visceral: [
    { id: 'organ-liver', nameAr: 'الكبد (Liver — الفص الأيمن والأيسر)', nameEn: 'Liver', category: 'organ_part', color: '#B45309', x: 38, y: 36, descriptionAr: 'أكبر غدة في الجسم تقع في الربع العلوي الأيمن' },
    { id: 'organ-gallbladder', nameAr: 'المرارة والقناة الصفراوية (Gallbladder & CBD)', nameEn: 'Gallbladder & Biliary Tree', category: 'organ_part', color: '#059669', x: 35, y: 45, descriptionAr: 'موضع حصى المرارة والالتهاب الحاد (علامة مورفي)' },
    { id: 'organ-stomach', nameAr: 'المعدة والاثني عشر (Stomach & Duodenum)', nameEn: 'Stomach & Duodenum', category: 'organ_part', color: '#E11D48', x: 60, y: 40, descriptionAr: 'موضع القرحة الهضمية والتهاب جرثومة المعدة' },
    { id: 'organ-appendix', nameAr: 'الزائدة الدودية والأعور (Appendix & Cecum)', nameEn: 'Vermiform Appendix', category: 'organ_part', color: '#DC2626', x: 34, y: 68, descriptionAr: 'تقع في الحفرة الحرقفية اليمنى (نقطة ماكبيرني)' },
    { id: 'organ-colon', nameAr: 'القولون (الصاعد، المستعرض، النازل، السيني)', nameEn: 'Colon', category: 'organ_part', color: '#0D9488', x: 65, y: 65, descriptionAr: 'الأمعاء الغليظة' },
  ],

  // 7. العظام والمفاصل
  orthopedic_msk: [
    { id: 'msk-shoulder', nameAr: 'مفصل الكتف وأوتار الكفة المدورة', nameEn: 'Glenohumeral Joint & Rotator Cuff', category: 'ligament', color: '#D97706', x: 30, y: 28, descriptionAr: 'الوتر فوق الشوكة (Supraspinatus) والمحفظة المفصلية' },
    { id: 'msk-hip', nameAr: 'مفصل الورك وعنق عظم الفخذ', nameEn: 'Hip Joint & Femoral Neck', category: 'bone', color: '#0284C7', x: 38, y: 52, descriptionAr: 'مفصل كروي حقي' },
    { id: 'msk-knee', nameAr: 'مفصل الركبة والغضاريف الهلالية والرباط الصليبي', nameEn: 'Knee Joint (ACL, PCL, Menisci)', category: 'ligament', color: '#DC2626', x: 42, y: 74, descriptionAr: 'موضع السوفان (الخشونة) وتمزق الغضروف الهلالي الإنسي' },
    { id: 'msk-ankle', nameAr: 'مفصل الكاحل ووتر أخيل', nameEn: 'Ankle Joint & Achilles Tendon', category: 'ligament', color: '#059669', x: 42, y: 90, descriptionAr: 'الأربطة الوحشية للكاحل واللفافة الأخمصية' },
  ],

  // 8. الأنف والأذن والحنجرة
  ent_airway: [
    { id: 'ent-sinuses', nameAr: 'الجيوب الأنفية (الفكية والجبهية والغربالية)', nameEn: 'Paranasal Sinuses', category: 'organ_part', color: '#0D9488', x: 38, y: 34, descriptionAr: 'تجاويف هوائية حول الأنف' },
    { id: 'ent-septum', nameAr: 'الحاجز الأنفي والقرينات (Nasal Septum & Turbinates)', nameEn: 'Nasal Septum & Turbinates', category: 'bone', color: '#0284C7', x: 48, y: 42, descriptionAr: 'موضع انحراف الوتيرة وتضخم القرينات السفلية' },
    { id: 'ent-ear', nameAr: 'الأذن الوسطى وغشاء الطبل والقوقعة', nameEn: 'Tympanic Membrane & Middle Ear', category: 'organ_part', color: '#D97706', x: 72, y: 44, descriptionAr: 'العظيمات الثلاث وقناة أوستاكيوس' },
    { id: 'ent-larynx', nameAr: 'الحنجرة والأحبال الصوتية (Larynx & Vocal Cords)', nameEn: 'Larynx & Vocal Folds', category: 'organ_part', color: '#E11D48', x: 50, y: 72, descriptionAr: 'مجرى التنفس العلوي وإصدار الصوت' },
  ],

  // 9. المسالك البولية
  urology_renal: [
    { id: 'uro-kidney-r', nameAr: 'الكلية اليمنى وحوض الكلية (Right Kidney)', nameEn: 'Right Kidney & Renal Pelvis', category: 'organ_part', color: '#2563EB', x: 36, y: 34, descriptionAr: 'الكؤيسات الكلوية وحوض الكلية' },
    { id: 'uro-kidney-l', nameAr: 'الكلية اليسرى (Left Kidney)', nameEn: 'Left Kidney', category: 'organ_part', color: '#2563EB', x: 64, y: 32, descriptionAr: 'أعلى قليلاً من الكلية اليمنى' },
    { id: 'uro-ureter', nameAr: 'الحالب (Ureter — الأيمن والأيسر)', nameEn: 'Ureters', category: 'organ_part', color: '#0EA5E9', x: 40, y: 54, descriptionAr: 'مجرى نقل البول من الكلية إلى المثانة (موضع انحشار الحصى)' },
    { id: 'uro-bladder', nameAr: 'المثانة البولية (Urinary Bladder)', nameEn: 'Urinary Bladder', category: 'organ_part', color: '#0284C7', x: 50, y: 74, descriptionAr: 'خزان البول العضلي' },
    { id: 'uro-prostate', nameAr: 'غدة البروستات (Prostate Gland)', nameEn: 'Prostate Gland', category: 'organ_part', color: '#D97706', x: 50, y: 84, descriptionAr: 'تقع أسفل عنق المثانة وتحيط بالإحليل الخلفي' },
  ],

  // 10. النسائية والتوليد
  obgyn_pelvic: [
    { id: 'gyn-uterus', nameAr: 'الرحم وبطانة الرحم (Uterus & Endometrium)', nameEn: 'Uterus & Endometrium', category: 'organ_part', color: '#E11D48', x: 50, y: 48, descriptionAr: 'جسم الرحم وعنق الرحم' },
    { id: 'gyn-ovary-r', nameAr: 'المبيض الأيمن وقناة فالوب', nameEn: 'Right Ovary & Fallopian Tube', category: 'organ_part', color: '#DB2777', x: 30, y: 42, descriptionAr: 'إنتاج البويضات والهرمونات الأنثوية' },
    { id: 'gyn-ovary-l', nameAr: 'المبيض الأيسر وقناة فالوب', nameEn: 'Left Ovary & Fallopian Tube', category: 'organ_part', color: '#DB2777', x: 70, y: 42, descriptionAr: 'إنتاج البويضات والهرمونات الأنثوية' },
    { id: 'gyn-cervix', nameAr: 'عنق الرحم (Cervix)', nameEn: 'Cervix Uteri', category: 'organ_part', color: '#BE123C', x: 50, y: 68, descriptionAr: 'الجزء السفلي من الرحم' },
  ],
};

interface DentalJaw3DProps {
  specialtyId: SpecialtyId;
  primaryModel: Anatomy3DModelType;
  secondaryModel?: Anatomy3DModelType;
  pins: AnatomicalPinMark[];
  onAddPin: (pin: AnatomicalPinMark) => void;
  onRemovePin: (pinId: string) => void;
  onCaptureSnapshot?: (snapshot: AnatomySnapshot) => void;
  autoAttachToReport: boolean;
}

export function DentalJaw3D({
  specialtyId,
  primaryModel,
  secondaryModel,
  pins,
  onAddPin,
  onRemovePin,
  onCaptureSnapshot,
  autoAttachToReport,
}: DentalJaw3DProps) {
  const [activeModel, setActiveModel] = useState<Anatomy3DModelType>(primaryModel);
  const [zoom, setZoom] = useState<number>(1);
  const [rotationY, setRotationY] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isDrawMode, setIsDrawMode] = useState<boolean>(false);
  const [drawColor, setDrawColor] = useState<string>('#EF4444');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [selectedStructure, setSelectedStructure] = useState<AnatomicalStructureDef | null>(null);
  const [pinNote, setPinNote] = useState<string>('');
  const [attachedNotice, setAttachedNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveModel(primaryModel);
    setSelectedStructure(null);
    setRotationY(0);
    setZoom(1);
  }, [primaryModel, specialtyId]);

  // الرسم المباشر الحر على المجسم
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawMode || !canvasRef.current) return;
    isDrawingRef.current = true;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasCoords(e);
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawMode || !isDrawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleMouseUp = () => {
    isDrawingRef.current = false;
  };

  const clearDrawing = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSelectStructure = (st: AnatomicalStructureDef) => {
    setSelectedStructure(st);
  };

  const handleConfirmPin = () => {
    if (!selectedStructure || activeModel === 'none') return;
    const newPin: AnatomicalPinMark = {
      id: `pin-${Date.now()}`,
      modelType: activeModel,
      structureId: selectedStructure.id,
      structureNameAr: selectedStructure.nameAr,
      structureNameEn: selectedStructure.nameEn,
      category: selectedStructure.category,
      position: [selectedStructure.x, selectedStructure.y, rotationY],
      note: pinNote.trim() || undefined,
      color: selectedStructure.color,
      createdAt: new Date().toISOString(),
    };
    onAddPin(newPin);
    setPinNote('');
    if (autoAttachToReport) {
      setAttachedNotice('تم تثبيت العلامة وإرفاقها بالتقرير تلقائياً حسب إعداداتك.');
    } else {
      setAttachedNotice('تم تثبيت العلامة على المجسم للشرح (لن تُدرج بالتقرير إلا عند الضغط على "إرفاق بالتقرير").');
    }
    setTimeout(() => setAttachedNotice(null), 3500);
  };

  const handleAttachSnapshotManually = useCallback(() => {
    if (!onCaptureSnapshot || activeModel === 'none') return;
    const drawingDataUrl = canvasRef.current ? canvasRef.current.toDataURL('image/png') : '';
    onCaptureSnapshot({
      id: `snap-${Date.now()}`,
      modelType: activeModel,
      imageDataUrl: drawingDataUrl,
      pins: pins.filter((p) => p.modelType === activeModel),
      caption: `مخطط تشريحي تفاعلي (${activeModel})`,
      createdAt: new Date().toISOString(),
    });
    setAttachedNotice('تم إرفاق لقطة المجسم والتأشيرات بالتقرير الطبي بنجاح.');
    setTimeout(() => setAttachedNotice(null), 3500);
  }, [onCaptureSnapshot, activeModel, pins]);

  if (activeModel === 'none') {
    return null;
  }

  const structures = MODEL_STRUCTURES[activeModel] || [];
  const activePins = pins.filter((p) => p.modelType === activeModel);

  const getModelTitle = (model: Anatomy3DModelType) => {
    switch (model) {
      case 'dental_jaw':
        return 'مجسم الفكين والأسنان التفاعلي 3D (طب الأسنان)';
      case 'facial_anatomy':
        return 'مجسم تشريح الوجه (العضلات، العصب الخامس والسابع، الأوعية)';
      case 'cardiac_heart':
        return 'مجسم القلب التشريحي (الحجرات، الصمامات، الشرايين التاجية)';
      case 'ocular_eye':
        return 'مجسم العين التشريحي الدقيق (القرنية، العدسة، الشبكية، العصب البصري)';
      case 'neuro_brain_spine':
        return 'مجسم الدماغ والعمود الفقري والمسارات العصبية';
      case 'surgical_visceral':
        return 'مجسم الأعضاء الداخلية والتشريح الجراحي';
      case 'orthopedic_msk':
        return 'مجسم المفاصل والأربطة والهيكل العظمي';
      case 'ent_airway':
        return 'مجسم الأنف والجيوب والأذن والحنجرة';
      case 'urology_renal':
        return 'مجسم الكلى والمسالك البولية والبروستات';
      case 'obgyn_pelvic':
        return 'مجسم الرحم والمبايض والحوض';
      default:
        return 'المجسم التشريحي ثلاثي الأبعاد';
    }
  };

  return (
    <div
      ref={containerRef}
      className={`flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all ${
        isFullscreen ? 'fixed inset-3 z-50 shadow-2xl' : 'w-full'
      }`}
    >
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/90 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600/10 text-teal-700">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-xs font-bold text-slate-800">{getModelTitle(activeModel)}</h3>
            <p className="text-[11px] text-slate-500">
              انقر على أي تركيب تشريحي لتحديده وشرحه للمريض، أو ارسم مباشرة على المجسم
            </p>
          </div>
        </div>

        {/* تبديل المجسم (مثلاً لطب الأسنان: الفك 3D أو تشريح الوجه 3D) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {secondaryModel && secondaryModel !== 'none' && (
            <div className="ml-2 flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveModel(primaryModel)}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  activeModel === primaryModel
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {primaryModel === 'dental_jaw' ? 'الفك والأسنان 3D' : 'المجسم الأساسي'}
              </button>
              <button
                type="button"
                onClick={() => setActiveModel(secondaryModel)}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  activeModel === secondaryModel
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {secondaryModel === 'facial_anatomy' ? 'تشريح الوجه والأعصاب' : 'المجسم الثانوي'}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(1)))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            title="تكبير (Zoom In)"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.2).toFixed(1)))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            title="تصغير (Zoom Out)"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setRotationY(0);
            }}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            title="إعادة ضبط الزاوية"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((s) => !s)}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            title={showLabels ? 'إخفاء أسماء التراكيب' : 'إظهار أسماء التراكيب'}
          >
            {showLabels ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setIsDrawMode((d) => !d)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              isDrawMode
                ? 'border-rose-500 bg-rose-50 text-rose-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="الرسم الحر على المجسم"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>رسم</span>
          </button>
          {isDrawMode && (
            <>
              {['#EF4444', '#0284C7', '#10B981', '#EAB308'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDrawColor(c)}
                  className={`h-5 w-5 rounded-full border-2 ${
                    drawColor === c ? 'border-slate-900 scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <button
                type="button"
                onClick={clearDrawing}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                title="مسح الرسم"
              >
                <Eraser className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            title="ملء الشاشة"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Interactive Viewport + Anatomical Structure Inspector */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Interactive 3D-Perspective Anatomical Stage */}
        <div className="relative flex min-h-[380px] flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 p-4 lg:col-span-8">
          {/* Rotation Slider */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2 rounded-full bg-slate-950/70 px-3 py-1 text-[11px] text-slate-200 backdrop-blur">
            <span>زاوية الدوران 3D:</span>
            <input
              type="range"
              min={-45}
              max={45}
              value={rotationY}
              onChange={(e) => setRotationY(Number(e.target.value))}
              className="h-1.5 w-24 accent-teal-400"
            />
            <span>{rotationY}°</span>
          </div>

          {/* 3D Transformed Anatomical Vector Architecture */}
          <div
            className="relative flex h-full w-full max-w-[540px] items-center justify-center transition-transform duration-200"
            style={{
              transform: `scale(${zoom}) perspective(900px) rotateY(${rotationY}deg)`,
            }}
          >
            <AnatomicalVectorScene modelType={activeModel} />

            {/* Interactive Hotspots for Precise Anatomical Structures */}
            {structures.map((st) => {
              const isSelected = selectedStructure?.id === st.id;
              const isPinned = activePins.some((p) => p.structureId === st.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSelectStructure(st)}
                  style={{ left: `${st.x}%`, top: `${st.y}%`, borderColor: st.color }}
                  className={`group absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-all ${
                    isSelected
                      ? 'h-6 w-6 scale-125 bg-white shadow-lg ring-4 ring-white/30'
                      : isPinned
                      ? 'h-5 w-5 bg-amber-400 shadow-md'
                      : 'h-4 w-4 bg-slate-900/80 hover:scale-125 hover:bg-white'
                  }`}
                  title={`${st.nameAr} (${CATEGORY_LABELS_AR[st.category]})`}
                >
                  <span
                    className="block h-full w-full rounded-full opacity-80"
                    style={{ backgroundColor: isSelected ? st.color : 'transparent' }}
                  />
                  {showLabels && (
                    <span className="pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-medium text-white shadow">
                      {st.nameAr.split('(')[0].trim()}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Freehand Drawing Canvas Overlay */}
            <canvas
              ref={canvasRef}
              width={600}
              height={420}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              className={`absolute inset-0 z-10 h-full w-full ${
                isDrawMode ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
              }`}
            />
          </div>

          {attachedNotice && (
            <div className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white shadow-lg">
              <CheckCircle2 className="h-4 w-4" />
              <span>{attachedNotice}</span>
            </div>
          )}
        </div>

        {/* Right Side Panel: Structure Details & Pinning Controls */}
        <div className="flex flex-col justify-between border-t border-slate-200 bg-slate-50 p-4 lg:col-span-4 lg:border-t-0 lg:border-r">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">التراكيب التشريحية الدقيقة</span>
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                {structures.length} تركيب
              </span>
            </div>

            {selectedStructure ? (
              <div className="rounded-xl border border-teal-200 bg-white p-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded px-2 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: selectedStructure.color }}
                  >
                    {CATEGORY_LABELS_AR[selectedStructure.category]}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {selectedStructure.nameEn}
                  </span>
                </div>
                <h4 className="mt-1.5 text-xs font-bold text-slate-900">
                  {selectedStructure.nameAr}
                </h4>
                <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-600">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                  <span>{selectedStructure.descriptionAr}</span>
                </p>

                <div className="mt-3 space-y-2">
                  <input
                    type="text"
                    value={pinNote}
                    onChange={(e) => setPinNote(e.target.value)}
                    placeholder="ملاحظة سريرية على هذا التركيب (اختياري)..."
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmPin}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>تثبيت علامة على هذا التركيب</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-3 text-center text-xs text-slate-500">
                اختر أي نقطة تشريحية على المجسم لعرض تفاصيلها (الشرايين، الأوردة، الأعصاب، الصمامات، أو الأسنان)
              </div>
            )}

            {/* Quick Structure List */}
            <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
              {structures.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSelectStructure(st)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-xs transition ${
                    selectedStructure?.id === st.id
                      ? 'bg-teal-600 text-white font-semibold'
                      : 'bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{st.nameAr}</span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                      selectedStructure?.id === st.id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {CATEGORY_LABELS_AR[st.category]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Pinned Marks & Optional Report Attachment */}
          <div className="mt-4 border-t border-slate-200 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-700">
                العلامات المثبتة ({activePins.length})
              </span>
              {onCaptureSnapshot && (
                <button
                  type="button"
                  onClick={handleAttachSnapshotManually}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-slate-900"
                >
                  <Camera className="h-3 w-3" />
                  <span>إرفاق بالتقرير الطبي</span>
                </button>
              )}
            </div>

            {activePins.length > 0 && (
              <div className="max-h-24 space-y-1 overflow-y-auto">
                {activePins.map((pin) => (
                  <div
                    key={pin.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px]"
                  >
                    <div className="truncate">
                      <span className="font-semibold text-slate-800">{pin.structureNameAr}</span>
                      {pin.note && <span className="mr-1 text-slate-500">({pin.note})</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemovePin(pin.id)}
                      className="text-rose-500 hover:text-rose-700 font-bold px-1"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// High-Precision Layered Anatomical SVG Renderers (Clean, Zero-Crash, Crisp)
// ============================================================================

function AnatomicalVectorScene({ modelType }: { modelType: Exclude<Anatomy3DModelType, 'none'> }) {
  if (modelType === 'dental_jaw') {
    return (
      <svg viewBox="0 0 400 320" className="h-full w-full drop-shadow-2xl">
        {/* Maxillary & Mandibular Arch Base */}
        <path
          d="M 65 135 C 65 55, 335 55, 335 135"
          fill="none"
          stroke="#FDA4AF"
          strokeWidth="26"
          strokeLinecap="round"
          opacity="0.45"
        />
        <path
          d="M 70 185 C 70 270, 330 270, 330 185"
          fill="none"
          stroke="#FDA4AF"
          strokeWidth="26"
          strokeLinecap="round"
          opacity="0.45"
        />
        {/* Inferior Alveolar Nerve Canal */}
        <path
          d="M 75 210 Q 200 280 325 210"
          fill="none"
          stroke="#EAB308"
          strokeWidth="3"
          strokeDasharray="6 4"
        />
        {/* Upper Arch Teeth (18 to 28) */}
        {[
          [75, 132, 16], [92, 116, 16], [112, 102, 15], [134, 92, 14],
          [158, 86, 13], [184, 83, 14], [216, 83, 14], [242, 86, 13],
          [266, 92, 14], [288, 102, 15], [308, 116, 16], [325, 132, 16],
        ].map(([cx, cy, r], i) => (
          <g key={`u-${i}`}>
            <circle cx={cx} cy={cy} r={r} fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.8" />
            <circle cx={cx} cy={cy} r={r * 0.45} fill="#E2E8F0" />
          </g>
        ))}
        {/* Lower Arch Teeth (48 to 38) */}
        {[
          [78, 188, 16], [96, 205, 16], [116, 220, 15], [138, 231, 14],
          [162, 238, 12], [186, 241, 11], [214, 241, 11], [238, 238, 12],
          [262, 231, 14], [284, 220, 15], [304, 205, 16], [322, 188, 16],
        ].map(([cx, cy, r], i) => (
          <g key={`l-${i}`}>
            <circle cx={cx} cy={cy} r={r} fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.8" />
            <circle cx={cx} cy={cy} r={r * 0.45} fill="#E2E8F0" />
          </g>
        ))}
        <text x="200" y="156" textAnchor="middle" fill="#94A3B8" fontSize="11" fontWeight="bold">
          MAXILLARY ARCH (UPPER)
        </text>
        <text x="200" y="172" textAnchor="middle" fill="#94A3B8" fontSize="11" fontWeight="bold">
          MANDIBULAR ARCH (LOWER)
        </text>
      </svg>
    );
  }

  if (modelType === 'facial_anatomy') {
    return (
      <svg viewBox="0 0 400 320" className="h-full w-full drop-shadow-2xl">
        {/* Facial Contour */}
        <path
          d="M 110 70 C 110 25, 290 25, 290 70 C 295 165, 265 265, 200 285 C 135 265, 105 165, 110 70 Z"
          fill="#1E293B"
          stroke="#475569"
          strokeWidth="2.5"
        />
        {/* Frontalis & Orbicularis Muscles */}
        <ellipse cx="200" cy="70" rx="62" ry="20" fill="#E11D48" opacity="0.35" />
        <ellipse cx="155" cy="122" rx="26" ry="15" fill="none" stroke="#FB7185" strokeWidth="4" />
        <ellipse cx="245" cy="122" rx="26" ry="15" fill="none" stroke="#FB7185" strokeWidth="4" />
        <ellipse cx="200" cy="215" rx="36" ry="16" fill="#E11D48" opacity="0.45" />
        {/* Masseter Muscles */}
        <path d="M 118 165 L 142 165 L 146 225 L 122 215 Z" fill="#BE123C" opacity="0.55" />
        <path d="M 282 165 L 258 165 L 254 225 L 278 215 Z" fill="#BE123C" opacity="0.55" />
        {/* Facial & Angular Arteries (Red) */}
        <path d="M 135 255 Q 158 205 174 135" fill="none" stroke="#EF4444" strokeWidth="3" />
        <path d="M 265 255 Q 242 205 226 135" fill="none" stroke="#EF4444" strokeWidth="3" />
        {/* Trigeminal & Facial Nerves (Yellow) */}
        <path d="M 105 165 Q 145 145 180 140 M 105 170 Q 150 185 185 210 M 105 175 Q 145 225 185 250" fill="none" stroke="#EAB308" strokeWidth="2.2" />
      </svg>
    );
  }

  if (modelType === 'cardiac_heart') {
    return (
      <svg viewBox="0 0 400 320" className="h-full w-full drop-shadow-2xl">
        {/* Aortic Arch & Pulmonary Trunk */}
        <path d="M 185 105 C 185 45, 245 45, 245 105" fill="none" stroke="#DC2626" strokeWidth="22" strokeLinecap="round" />
        <path d="M 160 115 L 160 60" fill="none" stroke="#2563EB" strokeWidth="18" strokeLinecap="round" />
        {/* Cardiac Chambers */}
        <path
          d="M 130 125 C 105 165, 135 255, 215 275 C 275 245, 290 155, 255 120 Z"
          fill="#991B1B"
          stroke="#FCA5A5"
          strokeWidth="2.5"
        />
        {/* Interventricular Septum */}
        <path d="M 195 130 L 212 268" stroke="#FCA5A5" strokeWidth="4" opacity="0.7" />
        {/* Right Chambers Overlay */}
        <path d="M 132 130 C 115 170, 145 240, 208 265 L 192 132 Z" fill="#1D4ED8" opacity="0.6" />
        {/* Coronary Arteries (LAD & RCA) */}
        <path d="M 215 132 Q 225 190 218 255" fill="none" stroke="#F87171" strokeWidth="3.5" />
        <path d="M 165 145 Q 145 190 165 235" fill="none" stroke="#F87171" strokeWidth="3" />
      </svg>
    );
  }

  if (modelType === 'ocular_eye') {
    return (
      <svg viewBox="0 0 400 320" className="h-full w-full drop-shadow-2xl">
        {/* Sclera & Globe */}
        <circle cx="200" cy="160" r="105" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="4" />
        {/* Retina Layer */}
        <path d="M 165 65 A 98 98 0 1 1 165 255" fill="none" stroke="#E11D48" strokeWidth="7" />
        {/* Cornea Bulge */}
        <path d="M 105 110 Q 68 160 105 210" fill="#BAE6FD" fillOpacity="0.45" stroke="#0EA5E9" strokeWidth="4" />
        {/* Iris & Crystalline Lens */}
        <line x1="122" y1="108" x2="122" y2="142" stroke="#0284C7" strokeWidth="6" strokeLinecap="round" />
        <line x1="122" y1="178" x2="122" y2="212" stroke="#0284C7" strokeWidth="6" strokeLinecap="round" />
        <ellipse cx="148" cy="160" rx="14" ry="34" fill="#E0F2FE" stroke="#38BDF8" strokeWidth="2.5" />
        {/* Optic Nerve */}
        <path d="M 300 165 L 365 180 L 365 198 L 298 182 Z" fill="#FDE047" stroke="#CA8A04" strokeWidth="2" />
      </svg>
    );
  }

  if (modelType === 'neuro_brain_spine') {
    return (
      <svg viewBox="0 0 400 320" className="h-full w-full drop-shadow-2xl">
        {/* Brain Hemispheres / Lobes */}
        <path
          d="M 115 115 C 105 55, 285 45, 295 115 C 300 155, 255 165, 215 155 C 165 165, 115 150, 115 115 Z"
          fill="#4F46E5"
          fillOpacity="0.45"
          stroke="#A5B4FC"
          strokeWidth="3"
        />
        {/* Spinal Column (Cervical to Lumbar) */}
        {[175, 195, 215, 235, 255, 275].map((y, idx) => (
          <rect
            key={y}
            x={204}
            y={y}
            width={24}
            height={14}
            rx={4}
            fill={idx >= 4 ? '#F59E0B' : '#38BDF8'}
            stroke="#E2E8F0"
            strokeWidth="1.5"
          />
        ))}
        {/* Spinal Cord & Nerve Roots */}
        <line x1="216" y1="155" x2="216" y2="295" stroke="#FDE047" strokeWidth="3.5" />
      </svg>
    );
  }

  // Visceral / MSK / ENT / Urology / OBGYN clean architectural diagram
  return (
    <svg viewBox="0 0 400 320" className="h-full w-full drop-shadow-2xl">
      <rect x="95" y="45" width="210" height="230" rx="48" fill="#1E293B" stroke="#475569" strokeWidth="3" />
      <circle cx="200" cy="145" r="58" fill="#0F766E" fillOpacity="0.35" stroke="#2DD4BF" strokeWidth="2.5" />
      <path d="M 150 215 Q 200 250 250 215" fill="none" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
      <text x="200" y="150" textAnchor="middle" fill="#E2E8F0" fontSize="12" fontWeight="bold">
        ANATOMICAL INTERACTIVE VIEW
      </text>
    </svg>
  );
}
