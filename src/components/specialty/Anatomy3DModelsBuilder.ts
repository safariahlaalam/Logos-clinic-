import * as THREE from 'three';
import {
  Anatomy3DModelType,
  AnatomicalStructureCategory,
} from '@/types/logos';

export interface AnatomicalStructureDef {
  id: string;
  nameAr: string;
  nameEn: string;
  category: AnatomicalStructureCategory;
  color: string;
  pos3D: [number, number, number];
  descriptionAr: string;
}

export const CATEGORY_LABELS_AR: Record<AnatomicalStructureCategory, string> = {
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

export const MODEL_STRUCTURES: Record<
  Exclude<Anatomy3DModelType, 'none'>,
  AnatomicalStructureDef[]
> = {
  // 1. طب الأسنان — الفك والأسنان والأعصاب
  dental_jaw: [
    { id: 'tooth-11', nameAr: 'القاطع المركزي العلوي الأيمن (#11)', nameEn: 'Maxillary Right Central Incisor', category: 'tooth', color: '#0284C7', pos3D: [-0.22, 0.45, 1.32], descriptionAr: 'جذر مخروطي مفرد وتاج عريض للقطع' },
    { id: 'tooth-21', nameAr: 'القاطع المركزي العلوي الأيسر (#21)', nameEn: 'Maxillary Left Central Incisor', category: 'tooth', color: '#0284C7', pos3D: [0.22, 0.45, 1.32], descriptionAr: 'جذر مخروطي مفرد' },
    { id: 'tooth-13', nameAr: 'الناب العلوي الأيمن (#13)', nameEn: 'Maxillary Right Canine', category: 'tooth', color: '#0369A1', pos3D: [-0.68, 0.45, 1.12], descriptionAr: 'أطول جذر في الفك العلوي (دعامة الناب)' },
    { id: 'tooth-16', nameAr: 'الرحى الأولى العلوية اليمنى (#16)', nameEn: 'Maxillary Right First Molar', category: 'tooth', color: '#0EA5E9', pos3D: [-1.18, 0.48, 0.15], descriptionAr: '3 جذور قريبة من قاع الجيب الفكي العلوي' },
    { id: 'tooth-26', nameAr: 'الرحى الأولى العلوية اليسرى (#26)', nameEn: 'Maxillary Left First Molar', category: 'tooth', color: '#0EA5E9', pos3D: [1.18, 0.48, 0.15], descriptionAr: '3 جذور و4 قنوات جذرية (MB1, MB2, DB, P)' },
    { id: 'tooth-36', nameAr: 'الرحى الأولى السفلية اليسرى (#36)', nameEn: 'Mandibular Left First Molar', category: 'tooth', color: '#0D9488', pos3D: [1.15, -0.48, 0.12], descriptionAr: 'جذران (أنسي ووحشي) مع 3-4 قنوات جذرية' },
    { id: 'tooth-48', nameAr: 'ضرس العقل السفلي الأيمن (#48)', nameEn: 'Mandibular Right Third Molar', category: 'tooth', color: '#D97706', pos3D: [-1.22, -0.45, -0.45], descriptionAr: 'مجاور لقناة العصب السنخي السفلي (IAN)' },
    { id: 'nerve-ian', nameAr: 'العصب السنخي السفلي (IAN)', nameEn: 'Inferior Alveolar Nerve', category: 'nerve', color: '#EAB308', pos3D: [-1.12, -0.92, 0.1], descriptionAr: 'يمر داخل القناة الفكية السفلية ويغذي الأسنان السفلية والشفة' },
  ],

  // 2. تشريح الوجه (لأطباء الأسنان والتجميل)
  facial_anatomy: [
    { id: 'nerve-cn5', nameAr: 'العصب الخامس (مثلث التوائم - V1, V2, V3)', nameEn: 'Trigeminal Nerve (CN V)', category: 'nerve', color: '#EAB308', pos3D: [-0.88, 0.15, 0.85], descriptionAr: 'العصب الحسي الرئيسي للوجه والأسنان والجيوب' },
    { id: 'nerve-cn7', nameAr: 'العصب السابع (العصب الوجهي)', nameEn: 'Facial Nerve (CN VII)', category: 'nerve', color: '#F59E0B', pos3D: [-1.15, -0.15, 0.35], descriptionAr: 'يعصب عضلات التعبير الوجهي عبر فروعه الخمسة' },
    { id: 'artery-facial', nameAr: 'الشريان الوجهي والزاوي (Facial & Angular Artery)', nameEn: 'Facial & Angular Artery', category: 'artery', color: '#DC2626', pos3D: [-0.52, -0.25, 1.18], descriptionAr: 'منطقة خطورة عالية عند حقن الفيلر في الطية الأنفية الشفوية' },
    { id: 'muscle-masseter', nameAr: 'العضلة الماضغة (Masseter Muscle)', nameEn: 'Masseter Muscle', category: 'muscle', color: '#E11D48', pos3D: [-0.95, -0.55, 0.55], descriptionAr: 'هدف حقن البوتوكس لعلاج صرير الأسنان وتنحيف الفك' },
    { id: 'muscle-frontalis', nameAr: 'العضلة الجبهية والمقطبة (Frontalis & Glabella)', nameEn: 'Frontalis & Glabella', category: 'muscle', color: '#F43F5E', pos3D: [0, 1.05, 1.12], descriptionAr: 'عضلات تجاعيد الجبهة والعبوس' },
    { id: 'muscle-orbicularis', nameAr: 'العضلة الدويرية الفموية (Orbicularis Oris)', nameEn: 'Orbicularis Oris', category: 'muscle', color: '#FB7185', pos3D: [0, -0.62, 1.25], descriptionAr: 'عضلة الشفاه ومحيط الفم' },
  ],

  // 3. القلبية — القلب بالحجرات والصمامات والشرايين التاجية
  cardiac_heart: [
    { id: 'chamber-la', nameAr: 'الأذين الأيسر (Left Atrium)', nameEn: 'Left Atrium (LA)', category: 'chamber', color: '#EF4444', pos3D: [0.62, 0.45, 0.35], descriptionAr: 'يستقبل الدم المؤكسج من الأوردة الرئوية الأربعة' },
    { id: 'chamber-lv', nameAr: 'البطين الأيسر (Left Ventricle)', nameEn: 'Left Ventricle (LV)', category: 'chamber', color: '#DC2626', pos3D: [0.48, -0.52, 0.65], descriptionAr: 'الحجرة الرئيسية لضخ الدم المؤكسج عبر الأبهر' },
    { id: 'chamber-ra', nameAr: 'الأذين الأيمن (Right Atrium)', nameEn: 'Right Atrium (RA)', category: 'chamber', color: '#2563EB', pos3D: [-0.68, 0.38, 0.42], descriptionAr: 'يستقبل الدم الوريدي من الوريد الأجوف العلوي والسفلي' },
    { id: 'chamber-rv', nameAr: 'البطين الأيمن (Right Ventricle)', nameEn: 'Right Ventricle (RV)', category: 'chamber', color: '#1D4ED8', pos3D: [-0.32, -0.48, 0.72], descriptionAr: 'يضخ الدم إلى الشريان الرئوي نحو الرئتين' },
    { id: 'valve-mitral', nameAr: 'الصمام التاجي / الميترالي (Mitral Valve)', nameEn: 'Mitral Valve', category: 'valve', color: '#F59E0B', pos3D: [0.48, 0.05, 0.65], descriptionAr: 'يفصل بين الأذين الأيسر والبطين الأيسر' },
    { id: 'valve-aortic', nameAr: 'الصمام الأبهري (Aortic Valve)', nameEn: 'Aortic Valve', category: 'valve', color: '#D97706', pos3D: [0.05, 0.28, 0.65], descriptionAr: 'صمام ثلاثي الشرفات عند مخرج البطين الأيسر' },
    { id: 'artery-lad', nameAr: 'الشريان التاجي الأمامي النازل (LAD)', nameEn: 'LAD Coronary Artery', category: 'artery', color: '#FCA5A5', pos3D: [0.16, -0.22, 0.92], descriptionAr: 'يغذي الجدار الأمامي للبطين الأيسر والحاجز' },
    { id: 'artery-rca', nameAr: 'الشريان التاجي الأيمن (RCA)', nameEn: 'Right Coronary Artery', category: 'artery', color: '#F87171', pos3D: [-0.55, -0.18, 0.78], descriptionAr: 'يغذي البطين الأيمن والعقدة الجيبية' },
    { id: 'artery-aorta', nameAr: 'قوس الأبهر (Aortic Arch)', nameEn: 'Aortic Arch', category: 'artery', color: '#DC2626', pos3D: [0.05, 1.25, 0.1], descriptionAr: 'الشريان الرئيسي الخارج من القلب' },
  ],

  // 4. العيون — كرة العين والقرنية والعدسة والشبكية والعصب البصري
  ocular_eye: [
    { id: 'eye-cornea', nameAr: 'القرنية (Cornea)', nameEn: 'Cornea', category: 'organ_part', color: '#38BDF8', pos3D: [0, 0, 1.38], descriptionAr: 'الطبقة الشفافة الأمامية المسؤولة عن الانكسار' },
    { id: 'eye-iris', nameAr: 'القزحية والبؤبؤ (Iris & Pupil)', nameEn: 'Iris & Pupil', category: 'muscle', color: '#0284C7', pos3D: [0, 0, 1.18], descriptionAr: 'تتحكم بكمية الضوء الداخل للشبكية' },
    { id: 'eye-lens', nameAr: 'عدسة العين البلورية (Crystalline Lens)', nameEn: 'Crystalline Lens', category: 'organ_part', color: '#7DD3FC', pos3D: [0, 0, 0.85], descriptionAr: 'موضع الساد (الماء الأبيض)' },
    { id: 'eye-retina', nameAr: 'الشبكية واللطخة الصفراء (Retina & Macula)', nameEn: 'Retina & Macula', category: 'nerve', color: '#E11D48', pos3D: [0.65, 0.15, -0.85], descriptionAr: 'النسيج العصبي الحساس للضوء' },
    { id: 'eye-optic-nerve', nameAr: 'العصب البصري (Optic Nerve - CN II)', nameEn: 'Optic Nerve', category: 'nerve', color: '#EAB308', pos3D: [0, 0, -1.45], descriptionAr: 'ينقل الإشارات البصرية إلى الدماغ' },
  ],

  // 5. الجراحة العصبية وطب الأعصاب — الدماغ والعمود الفقري
  neuro_brain_spine: [
    { id: 'brain-frontal', nameAr: 'الفص الجبهي (Frontal Lobe)', nameEn: 'Frontal Lobe', category: 'lobe', color: '#4F46E5', pos3D: [0, 0.95, 0.72], descriptionAr: 'الحركة الإرادية، النطق (Broca)، والوظائف التنفيذية' },
    { id: 'brain-parietal', nameAr: 'الفص الجداري (Parietal Lobe)', nameEn: 'Parietal Lobe', category: 'lobe', color: '#6366F1', pos3D: [0, 1.18, -0.25], descriptionAr: 'الإحساس الجسدي والإدراك المكاني' },
    { id: 'brain-temporal', nameAr: 'الفص الصدغي (Temporal Lobe)', nameEn: 'Temporal Lobe', category: 'lobe', color: '#8B5CF6', pos3D: [-0.78, 0.55, 0.15], descriptionAr: 'السمع، الذاكرة، وفهم اللغة' },
    { id: 'brain-occipital', nameAr: 'الفص القذالي (Occipital Lobe)', nameEn: 'Occipital Lobe', category: 'lobe', color: '#7C3AED', pos3D: [0, 0.75, -0.85], descriptionAr: 'المركز البصري الرئيسي' },
    { id: 'spine-cervical', nameAr: 'الفقرات العنقية (C1 - C7)', nameEn: 'Cervical Spine', category: 'bone', color: '#0284C7', pos3D: [0, -0.15, -0.15], descriptionAr: 'موضع الانزلاق الغضروفي العنقي C5-C6' },
    { id: 'spine-lumbar', nameAr: 'الفقرات القطنية (L1 - L5 & S1)', nameEn: 'Lumbosacral Spine', category: 'bone', color: '#F59E0B', pos3D: [0, -1.15, -0.1], descriptionAr: 'أكثر مواضع الانزلاق الغضروفي وعرق النسا (L4-L5, L5-S1)' },
  ],

  // 6. الجراحة العامة والباطنية — الأعضاء البطنية
  surgical_visceral: [
    { id: 'organ-liver', nameAr: 'الكبد (Liver)', nameEn: 'Liver', category: 'organ_part', color: '#B45309', pos3D: [-0.52, 0.48, 0.45], descriptionAr: 'الربع العلوي الأيمن من البطن' },
    { id: 'organ-gallbladder', nameAr: 'المرارة والقناة الصفراوية (Gallbladder)', nameEn: 'Gallbladder', category: 'organ_part', color: '#10B981', pos3D: [-0.42, 0.12, 0.62], descriptionAr: 'موضع حصى المرارة والالتهاب الحاد' },
    { id: 'organ-stomach', nameAr: 'المعدة والاثني عشر (Stomach)', nameEn: 'Stomach', category: 'organ_part', color: '#F43F5E', pos3D: [0.48, 0.35, 0.45], descriptionAr: 'موضع القرحة الهضمية وجرثومة المعدة' },
    { id: 'organ-appendix', nameAr: 'الزائدة الدودية (Appendix)', nameEn: 'Appendix', category: 'organ_part', color: '#DC2626', pos3D: [-0.62, -0.78, 0.42], descriptionAr: 'الحفرة الحرقفية اليمنى' },
    { id: 'organ-colon', nameAr: 'القولون (Colon)', nameEn: 'Colon', category: 'organ_part', color: '#0D9488', pos3D: [0.58, -0.55, 0.38], descriptionAr: 'الأمعاء الغليظة' },
  ],

  // 7. العظام والمفاصل — مفصل الركبة والأربطة والغضاريف
  orthopedic_msk: [
    { id: 'msk-femur', nameAr: 'نهاية عظم الفخذ البعيدة (Distal Femur)', nameEn: 'Distal Femur', category: 'bone', color: '#E2E8F0', pos3D: [0, 0.78, 0.15], descriptionAr: 'اللقمتان الإنسية والوحشية لعظم الفخذ' },
    { id: 'msk-patella', nameAr: 'الرضفة / الصابونة (Patella)', nameEn: 'Patella', category: 'bone', color: '#38BDF8', pos3D: [0, 0.05, 0.65], descriptionAr: 'العظم السمسمي الأمامي لمفصل الركبة' },
    { id: 'msk-acl', nameAr: 'الرباط الصليبي الأمامي والغضروف الهلالي (ACL & Meniscus)', nameEn: 'ACL & Menisci', category: 'ligament', color: '#EF4444', pos3D: [0, -0.05, 0.25], descriptionAr: 'موضع السوفان والتمزقات الرياضية' },
    { id: 'msk-tibia', nameAr: 'عظم الظنبوب / القصبة (Proximal Tibia)', nameEn: 'Proximal Tibia', category: 'bone', color: '#CBD5E1', pos3D: [0, -0.82, 0.15], descriptionAr: 'الهضبة الظنبوبية الحاملة للوزن' },
  ],

  // 8. الأنف والأذن والحنجرة
  ent_airway: [
    { id: 'ent-sinuses', nameAr: 'الجيوب الأنفية (Paranasal Sinuses)', nameEn: 'Paranasal Sinuses', category: 'organ_part', color: '#14B8A6', pos3D: [-0.42, 0.45, 0.65], descriptionAr: 'الجيوب الفكية والجبهية' },
    { id: 'ent-septum', nameAr: 'الحاجز الأنفي والقرينات (Nasal Septum)', nameEn: 'Nasal Septum', category: 'bone', color: '#0284C7', pos3D: [0, 0.25, 0.85], descriptionAr: 'موضع انحراف الوتيرة وتضخم القرينات' },
    { id: 'ent-ear', nameAr: 'الأذن الوسطى والقوقعة (Middle & Inner Ear)', nameEn: 'Middle & Inner Ear', category: 'organ_part', color: '#F59E0B', pos3D: [0.85, 0.25, 0.1], descriptionAr: 'غشاء الطبل والعظيمات الثلاث' },
    { id: 'ent-larynx', nameAr: 'الحنجرة والأحبال الصوتية (Larynx)', nameEn: 'Larynx', category: 'organ_part', color: '#E11D48', pos3D: [0, -0.65, 0.45], descriptionAr: 'مجرى التنفس العلوي' },
  ],

  // 9. المسالك البولية والكلى
  urology_renal: [
    { id: 'uro-kidney-r', nameAr: 'الكلية اليمنى وحوض الكلية (Right Kidney)', nameEn: 'Right Kidney', category: 'organ_part', color: '#2563EB', pos3D: [-0.62, 0.55, 0.15], descriptionAr: 'الكؤيسات وحوض الكلية الأيمن' },
    { id: 'uro-kidney-l', nameAr: 'الكلية اليسرى (Left Kidney)', nameEn: 'Left Kidney', category: 'organ_part', color: '#3B82F6', pos3D: [0.62, 0.65, 0.15], descriptionAr: 'الكلية اليسرى' },
    { id: 'uro-ureter', nameAr: 'الحالب الأيمن والأيسر (Ureters)', nameEn: 'Ureters', category: 'organ_part', color: '#38BDF8', pos3D: [-0.38, -0.1, 0.2], descriptionAr: 'موضع انحشار الحصى الكلوية' },
    { id: 'uro-bladder', nameAr: 'المثانة البولية (Urinary Bladder)', nameEn: 'Urinary Bladder', category: 'organ_part', color: '#0284C7', pos3D: [0, -0.75, 0.35], descriptionAr: 'خزان البول العضلي' },
    { id: 'uro-prostate', nameAr: 'غدة البروستات (Prostate Gland)', nameEn: 'Prostate Gland', category: 'organ_part', color: '#F59E0B', pos3D: [0, -1.12, 0.35], descriptionAr: 'تقع أسفل عنق المثانة' },
  ],

  // 10. النسائية والتوليد
  obgyn_pelvic: [
    { id: 'gyn-uterus', nameAr: 'الرحم وبطانة الرحم (Uterus)', nameEn: 'Uterus', category: 'organ_part', color: '#E11D48', pos3D: [0, 0.15, 0.35], descriptionAr: 'جسم الرحم وتجويفه' },
    { id: 'gyn-ovary-r', nameAr: 'المبيض الأيمن وقناة فالوب', nameEn: 'Right Ovary & Tube', category: 'organ_part', color: '#DB2777', pos3D: [-0.82, 0.35, 0.2], descriptionAr: 'المبيض الأيمن' },
    { id: 'gyn-ovary-l', nameAr: 'المبيض الأيسر وقناة فالوب', nameEn: 'Left Ovary & Tube', category: 'organ_part', color: '#DB2777', pos3D: [0.82, 0.35, 0.2], descriptionAr: 'المبيض الأيسر' },
    { id: 'gyn-cervix', nameAr: 'عنق الرحم (Cervix)', nameEn: 'Cervix', category: 'organ_part', color: '#BE123C', pos3D: [0, -0.58, 0.35], descriptionAr: 'عنق الرحم' },
  ],
};

// ============================================================================
// Three.js Procedural 3D Organ Mesh Builders (Real 3D Geometries per Specialty)
// ============================================================================

export function build3DOrganGroup(
  modelType: Exclude<Anatomy3DModelType, 'none'>,
  showVesselsAndNerves: boolean
): THREE.Group {
  const root = new THREE.Group();

  const boneMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.05 });
  const gumMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.55, transparent: true, opacity: 0.8 });
  const nerveMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.4, roughness: 0.25 });
  const arteryMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.12 });
  const veinMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.12 });
  const muscleMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.55, transparent: true, opacity: 0.72 });
  const valveMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.2 });

  // --------------------------------------------------------------------------
  // 1. DENTAL JAW 3D (الفك العلوي والسفلي والأسنان والعصب السنخي)
  // --------------------------------------------------------------------------
  if (modelType === 'dental_jaw') {
    const upperGum = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.23, 20, 48, Math.PI), gumMat);
    upperGum.rotation.x = Math.PI / 2;
    upperGum.rotation.z = Math.PI;
    upperGum.position.set(0, 0.72, 0.15);
    root.add(upperGum);

    const lowerGum = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.23, 20, 48, Math.PI), gumMat);
    lowerGum.rotation.x = Math.PI / 2;
    lowerGum.rotation.z = Math.PI;
    lowerGum.position.set(0, -0.72, 0.12);
    root.add(lowerGum);

    for (let i = -6.5; i <= 6.5; i += 1) {
      const angle = (i / 7.5) * (Math.PI * 0.48);
      const isMolar = Math.abs(i) >= 4;
      const radiusX = isMolar ? 0.16 : 0.11;
      const height = isMolar ? 0.34 : 0.38;

      const uTooth = new THREE.Mesh(new THREE.CylinderGeometry(radiusX * 0.85, radiusX, height, 18), boneMat);
      uTooth.position.set(Math.sin(angle) * 1.2, 0.44, Math.cos(angle) * 1.24 + 0.12);
      root.add(uTooth);

      const lTooth = new THREE.Mesh(new THREE.CylinderGeometry(radiusX, radiusX * 0.85, height, 18), boneMat);
      lTooth.position.set(Math.sin(angle) * 1.16, -0.44, Math.cos(angle) * 1.18 + 0.1);
      root.add(lTooth);
    }

    if (showVesselsAndNerves) {
      const nerveCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.32, -0.48, -0.85),
        new THREE.Vector3(-1.14, -0.92, 0.1),
        new THREE.Vector3(0, -1.02, 1.22),
        new THREE.Vector3(1.14, -0.92, 0.1),
        new THREE.Vector3(1.32, -0.48, -0.85),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 40, 0.045, 10, false), nerveMat));
    }
    return root;
  }

  // --------------------------------------------------------------------------
  // 2. FACIAL ANATOMY 3D (عضلات الوجه والعصب الخامس والسابع والشريان الوجهي)
  // --------------------------------------------------------------------------
  if (modelType === 'facial_anatomy') {
    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.28, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, transparent: true, opacity: 0.35 })
    );
    headMesh.scale.set(0.85, 1.18, 0.94);
    root.add(headMesh);

    const frontalis = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.38, 0.18), muscleMat);
    frontalis.position.set(0, 1.02, 1.06);
    root.add(frontalis);

    const orbicularis = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.1, 16, 32), muscleMat);
    orbicularis.scale.set(1.32, 0.82, 1);
    orbicularis.position.set(0, -0.62, 1.18);
    root.add(orbicularis);

    [-0.92, 0.92].forEach((x) => {
      const masseter = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, 0.45), muscleMat);
      masseter.position.set(x, -0.52, 0.48);
      root.add(masseter);
    });

    if (showVesselsAndNerves) {
      // Facial & Angular Arteries (Red)
      [-1, 1].forEach((dir) => {
        const artCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * 0.78, -1.05, 0.65),
          new THREE.Vector3(dir * 0.55, -0.35, 1.15),
          new THREE.Vector3(dir * 0.25, 0.35, 1.22),
        ]);
        root.add(new THREE.Mesh(new THREE.TubeGeometry(artCurve, 28, 0.038, 10, false), arteryMat));

        // Trigeminal & Facial Nerves (Yellow)
        const nerveCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * 1.12, -0.15, 0.25),
          new THREE.Vector3(dir * 0.85, 0.25, 0.85),
          new THREE.Vector3(dir * 0.45, 0.75, 1.08),
        ]);
        root.add(new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 28, 0.032, 10, false), nerveMat));
      });
    }
    return root;
  }

  // --------------------------------------------------------------------------
  // 3. CARDIAC HEART 3D (القلب بالحجرات الأربع وقوس الأبهر والصمامات والشرايين التاجية)
  // --------------------------------------------------------------------------
  if (modelType === 'cardiac_heart') {
    // Left & Right Ventricles (Conical muscular myocardium)
    const lvMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, transparent: true, opacity: 0.85 })
    );
    lvMesh.scale.set(0.85, 1.25, 0.82);
    lvMesh.position.set(0.32, -0.35, 0.05);
    lvMesh.rotation.z = -0.22;
    root.add(lvMesh);

    const rvMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, transparent: true, opacity: 0.82 })
    );
    rvMesh.scale.set(0.82, 1.12, 0.78);
    rvMesh.position.set(-0.35, -0.32, 0.18);
    rvMesh.rotation.z = 0.18;
    root.add(rvMesh);

    // Left & Right Atria
    const laMesh = new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 24), arteryMat);
    laMesh.position.set(0.55, 0.48, -0.05);
    root.add(laMesh);

    const raMesh = new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 24), veinMat);
    raMesh.position.set(-0.62, 0.42, 0.08);
    root.add(raMesh);

    // Aortic Arch (Red thick arch)
    const aortaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 0.35, 0.1),
      new THREE.Vector3(0.12, 1.18, 0.12),
      new THREE.Vector3(-0.25, 1.32, -0.15),
      new THREE.Vector3(-0.32, 0.75, -0.38),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 32, 0.21, 16, false), arteryMat));

    // Pulmonary Trunk (Blue arch)
    const pulmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.22, 0.25, 0.35),
      new THREE.Vector3(-0.08, 0.92, 0.25),
      new THREE.Vector3(0.55, 0.95, 0.05),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(pulmCurve, 28, 0.17, 14, false), veinMat));

    // Valves (Mitral & Aortic rings)
    const mitralRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 12, 24), valveMat);
    mitralRing.position.set(0.48, 0.05, 0.58);
    root.add(mitralRing);

    const aorticRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 12, 24), valveMat);
    aorticRing.position.set(0.05, 0.28, 0.58);
    root.add(aorticRing);

    if (showVesselsAndNerves) {
      // LAD & RCA Coronary Arteries on anterior epicardium
      const ladCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.18, 0.35, 0.65),
        new THREE.Vector3(0.16, -0.22, 0.88),
        new THREE.Vector3(0.08, -0.88, 0.62),
      ]);
      root.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(ladCurve, 28, 0.038, 10, false),
          new THREE.MeshStandardMaterial({ color: 0xfca5a5, emissive: 0x991b1b, emissiveIntensity: 0.4 })
        )
      );

      const rcaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.15, 0.32, 0.65),
        new THREE.Vector3(-0.58, -0.15, 0.76),
        new THREE.Vector3(-0.45, -0.78, 0.52),
      ]);
      root.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(rcaCurve, 28, 0.038, 10, false),
          new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0x991b1b, emissiveIntensity: 0.4 })
        )
      );
    }
    return root;
  }

  // --------------------------------------------------------------------------
  // 4. OCULAR EYE 3D (كرة العين والقرنية والقزحية والعدسة والعصب البصري)
  // --------------------------------------------------------------------------
  if (modelType === 'ocular_eye') {
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 36, 36),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, transparent: true, opacity: 0.72 })
    );
    root.add(sclera);

    // Cornea dome
    const cornea = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 28, 28),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, transparent: true, opacity: 0.55 })
    );
    cornea.position.set(0, 0, 1.05);
    root.add(cornea);

    // Iris ring + Pupil
    const iris = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.12, 16, 32),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 })
    );
    iris.position.set(0, 0, 1.12);
    root.add(iris);

    // Crystalline Lens inside
    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.15, transparent: true, opacity: 0.85 })
    );
    lens.scale.set(1, 1, 0.48);
    lens.position.set(0, 0, 0.78);
    root.add(lens);

    // Retina inner hemisphere
    const retina = new THREE.Mesh(
      new THREE.SphereGeometry(1.06, 28, 28, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5, side: THREE.DoubleSide })
    );
    retina.rotation.x = -Math.PI / 2;
    root.add(retina);

    // Optic Nerve
    const opticNerve = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.9, 18), nerveMat);
    opticNerve.rotation.x = Math.PI / 2;
    opticNerve.position.set(0, 0, -1.45);
    root.add(opticNerve);
    return root;
  }

  // --------------------------------------------------------------------------
  // 5. NEURO BRAIN & SPINE 3D (الدماغ والعمود الفقري بفقراته والأقراص الغضروفية)
  // --------------------------------------------------------------------------
  if (modelType === 'neuro_brain_spine') {
    const leftHemisphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.45, transparent: true, opacity: 0.86 })
    );
    leftHemisphere.scale.set(0.65, 0.85, 1.15);
    leftHemisphere.position.set(0.34, 0.82, 0);
    root.add(leftHemisphere);

    const rightHemisphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.45, transparent: true, opacity: 0.86 })
    );
    rightHemisphere.scale.set(0.65, 0.85, 1.15);
    rightHemisphere.position.set(-0.34, 0.82, 0);
    root.add(rightHemisphere);

    // Vertebral Column (12 articulated vertebrae + intervertebral discs)
    for (let i = 0; i < 11; i++) {
      const y = 0.05 - i * 0.14;
      const z = Math.sin(i * 0.45) * 0.12 - 0.15;
      const vertebra = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.09, 16), boneMat);
      vertebra.position.set(0, y, z);
      root.add(vertebra);

      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.21, 0.04, 16),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 })
      );
      disc.position.set(0, y - 0.065, z);
      root.add(disc);
    }

    if (showVesselsAndNerves) {
      const spinalCord = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 1.65, 12), nerveMat);
      spinalCord.position.set(0, -0.65, -0.28);
      root.add(spinalCord);
    }
    return root;
  }

  // --------------------------------------------------------------------------
  // 6. ORTHOPEDIC KNEE / MSK 3D (مفصل الركبة والأربطة الصليبية والغضاريف)
  // --------------------------------------------------------------------------
  if (modelType === 'orthopedic_msk') {
    const femurShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.48, 1.05, 22), boneMat);
    femurShaft.position.set(0, 0.72, 0.1);
    root.add(femurShaft);

    const tibiaShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 1.05, 22), boneMat);
    tibiaShaft.position.set(0, -0.72, 0.1);
    root.add(tibiaShaft);

    // Menisci (Cartilage rings)
    [-0.22, 0.22].forEach((x) => {
      const meniscus = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.055, 12, 24),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 })
      );
      meniscus.rotation.x = Math.PI / 2;
      meniscus.position.set(x, -0.14, 0.12);
      root.add(meniscus);
    });

    // ACL & PCL Cruciate Ligaments
    const acl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.45, 12), arteryMat);
    acl.position.set(0, 0, 0.15);
    acl.rotation.z = 0.45;
    acl.rotation.x = 0.35;
    root.add(acl);

    // Patella
    const patella = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), boneMat);
    patella.scale.set(1, 1.15, 0.45);
    patella.position.set(0, 0.05, 0.62);
    root.add(patella);
    return root;
  }

  // --------------------------------------------------------------------------
  // 7. SURGICAL VISCERAL / ENT / UROLOGY / OBGYN 3D
  // --------------------------------------------------------------------------
  if (modelType === 'surgical_visceral') {
    const liver = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 })
    );
    liver.scale.set(1.25, 0.65, 0.75);
    liver.position.set(-0.42, 0.45, 0.35);
    root.add(liver);

    const gallbladder = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.3 })
    );
    gallbladder.scale.set(0.8, 1.4, 0.8);
    gallbladder.position.set(-0.38, 0.1, 0.58);
    root.add(gallbladder);

    const stomach = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.45 })
    );
    stomach.scale.set(0.85, 1.25, 0.75);
    stomach.position.set(0.45, 0.32, 0.38);
    root.add(stomach);

    const colonFrame = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.16, 16, 36, Math.PI * 1.45),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.5 })
    );
    colonFrame.position.set(0, -0.45, 0.32);
    root.add(colonFrame);
    return root;
  }

  if (modelType === 'urology_renal') {
    [-0.62, 0.62].forEach((x, idx) => {
      const kidney = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 22, 22),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 })
      );
      kidney.scale.set(0.78, 1.35, 0.68);
      kidney.position.set(x, idx === 0 ? 0.52 : 0.62, 0.15);
      root.add(kidney);

      const ureter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 1.15, 10),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8 })
      );
      ureter.position.set(x * 0.62, -0.1, 0.22);
      ureter.rotation.z = x > 0 ? -0.25 : 0.25;
      root.add(ureter);
    });

    const bladder = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 })
    );
    bladder.position.set(0, -0.75, 0.32);
    root.add(bladder);
    return root;
  }

  if (modelType === 'obgyn_pelvic') {
    const uterus = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 })
    );
    uterus.scale.set(0.95, 1.35, 0.72);
    uterus.position.set(0, 0.05, 0.3);
    root.add(uterus);

    [-0.82, 0.82].forEach((x) => {
      const ovary = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 18, 18),
        new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.35 })
      );
      ovary.position.set(x, 0.35, 0.2);
      root.add(ovary);
    });
    return root;
  }

  // ENT Airway default 3D
  const airwayTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.22, 1.55, 22),
    new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.35, transparent: true, opacity: 0.8 })
  );
  airwayTube.position.set(0, -0.1, 0.35);
  root.add(airwayTube);

  [-0.42, 0.42].forEach((x) => {
    const sinus = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 18),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 })
    );
    sinus.position.set(x, 0.45, 0.55);
    root.add(sinus);
  });

  return root;
}
