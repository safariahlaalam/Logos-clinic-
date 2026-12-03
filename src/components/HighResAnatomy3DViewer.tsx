'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Box,
  Layers,
  Scissors,
  Eye,
  RotateCcw,
  PlusCircle,
  CheckCircle2,
  Baby,
  Printer,
  Sparkles,
} from 'lucide-react';

export type OrganSystemId =
  | 'liver'
  | 'intestines'
  | 'heart'
  | 'lungs'
  | 'kidneys'
  | 'brain'
  | 'stomach'
  | 'musculoskeletal';

export type DissectionAxis = 'sagittal' | 'coronal' | 'axial';

interface AnatomicalStructureInfo {
  id: string;
  nameAr: string;
  nameEn: string;
  layer: 'outer' | 'internal';
  descriptionAr: string;
  clinicalNoteEn: string;
  colorHex: string;
}

interface OrganCatalogEntry {
  id: OrganSystemId;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  structures: AnatomicalStructureInfo[];
}

const ORGAN_CATALOG: OrganCatalogEntry[] = [
  {
    id: 'liver',
    titleAr: 'الكبد والمرارة والقنوات الصفراوية',
    titleEn: 'Liver, Gallbladder & Biliary Tree',
    subtitleAr: 'استخدم منزلق التقطيع لرؤية الشجرة الصفراوية والوريد البابي داخل فصوص الكبد',
    structures: [
      {
        id: 'liver_parenchyma',
        nameAr: 'النسيج الكبدي والفص الأيمن والأيسر',
        nameEn: 'Hepatic Parenchyma (Right & Left Lobes)',
        layer: 'outer',
        descriptionAr: 'الفص الأيمن الكبير والفص الأيسر يفصل بينهما الرباط المنجلي (Falciform Ligament).',
        clinicalNoteEn: 'Liver parenchyma normal contour, homogeneous echogenicity, no focal mass.',
        colorHex: '#9f3a38',
      },
      {
        id: 'portal_vein',
        nameAr: 'الوريد البابي الكبدي وتفرعاته',
        nameEn: 'Hepatic Portal Vein & Intrahepatic Branches',
        layer: 'internal',
        descriptionAr: 'ينقل الدم الوريدي من الجهاز الهضمي والطحال إلى الجيبانيات الكبدية للتصفية والاستقلاب.',
        clinicalNoteEn: 'Portal vein patent with normal hepatopetal flow, caliber < 13 mm.',
        colorHex: '#2563eb',
      },
      {
        id: 'hepatic_artery',
        nameAr: 'الشريان الكبدي المخصوص',
        nameEn: 'Proper Hepatic Artery',
        layer: 'internal',
        descriptionAr: 'يزود النسيج الكبدي والقنوات الصفراوية بالدم المؤكسج.',
        clinicalNoteEn: 'Hepatic arterial supply intact without aneurysmal dilatation.',
        colorHex: '#dc2626',
      },
      {
        id: 'biliary_tree',
        nameAr: 'القنوات الصفراوية الداخلية والجامعة',
        nameEn: 'Intrahepatic Bile Ducts & Common Bile Duct (CBD)',
        layer: 'internal',
        descriptionAr: 'تجمع العصارة الصفراوية من الفصين الأيمن والأيسر نحو القناة الكبدية المشتركة والقناة الجامعة.',
        clinicalNoteEn: 'No intrahepatic biliary dilatation; CBD normal diameter (< 6 mm).',
        colorHex: '#eab308',
      },
      {
        id: 'gallbladder',
        nameAr: 'المرارة والقناة المرارية',
        nameEn: 'Gallbladder & Cystic Duct',
        layer: 'internal',
        descriptionAr: 'تقع تحت الفص الأيمن للكبد وتخزن العصارة الصفراوية وتركّزها.',
        clinicalNoteEn: 'Gallbladder thin-walled, Murphy sign assessed, no calculi or pericholecystic fluid.',
        colorHex: '#15803d',
      },
    ],
  },
  {
    id: 'intestines',
    titleAr: 'الأمعاء الدقيقة والغليظة (مقطع داخلي)',
    titleEn: 'Small & Large Intestines (Internal Lumen)',
    subtitleAr: 'حرّك منزلق التقطيع لفتح جدار القولون والأمعاء الدقيقة ورؤية الطيات الدائرية والزغابات',
    structures: [
      {
        id: 'colon_outer',
        nameAr: 'القولون الصاعد والمستعرض والنازل والسيني',
        nameEn: 'Colon (Ascending, Transverse, Descending & Sigmoid)',
        layer: 'outer',
        descriptionAr: 'الإطار الخارجي للأمعاء الغليظة مع القُبب القولونية (Haustra) والزائدة الدودية.',
        clinicalNoteEn: 'Colonic frame soft, non-distended, normal bowel sounds across all quadrants.',
        colorHex: '#d97757',
      },
      {
        id: 'small_bowel_lumen',
        nameAr: 'تجويف الأمعاء الدقيقة والطيات الدائرية',
        nameEn: 'Small Intestine Lumen & Plicae Circulares',
        layer: 'internal',
        descriptionAr: 'الطيات المخاطية الدائرية والزغابات المعوية المسؤولة عن امتصاص المغذيات.',
        clinicalNoteEn: 'Small bowel loops normal caliber (< 3 cm), intact mucosal folds, no air-fluid levels.',
        colorHex: '#f43f5e',
      },
      {
        id: 'colon_mucosa',
        nameAr: 'الغشاء المخاطي الداخلي للقولون والحواجز',
        nameEn: 'Colonic Inner Mucosa & Haustral Septa',
        layer: 'internal',
        descriptionAr: 'البطانة الداخلية للقولون المسؤولة عن امتصاص الماء والكهارل.',
        clinicalNoteEn: 'Colonic mucosa intact without ulceration, polyps, or luminal narrowing.',
        colorHex: '#fb7185',
      },
      {
        id: 'mesenteric_vessels',
        nameAr: 'الأوعية المساريقية المغذية للأمعاء',
        nameEn: 'Superior & Inferior Mesenteric Vascular Arcade',
        layer: 'internal',
        descriptionAr: 'الشبكة الشريانية والوريدية التي تغذي الصائم واللفائفي والقولون.',
        clinicalNoteEn: 'Mesenteric perfusion preserved; no signs of mesenteric ischemia.',
        colorHex: '#2563eb',
      },
    ],
  },
  {
    id: 'heart',
    titleAr: 'القلب والحجرات والصمامات',
    titleEn: 'Heart Chambers, Valves & Great Vessels',
    subtitleAr: 'مقطع تشريحي يظهر البطينين والأذينين والحاجز بين البطينين والصمامات',
    structures: [
      {
        id: 'myocardium',
        nameAr: 'عضلة القلب والتامور',
        nameEn: 'Myocardium & Epicardial Wall',
        layer: 'outer',
        descriptionAr: 'الجدار العضلي للقلب مع الشريان التاجي الأمامي النازل.',
        clinicalNoteEn: 'Normal S1/S2 heart sounds, regular rate and rhythm, no pericardial friction rub.',
        colorHex: '#b91c1c',
      },
      {
        id: 'ventricles_septum',
        nameAr: 'البطين الأيمن والأيسر والحاجز بين البطينين',
        nameEn: 'Right/Left Ventricles & Interventricular Septum',
        layer: 'internal',
        descriptionAr: 'البطين الأيسر ذو الجدار السميك لضخ الدم إلى الأبهر، مفصولاً بالحاجز العضلي عن البطين الأيمن.',
        clinicalNoteEn: 'Preserved biventricular systolic function, intact interventricular septum.',
        colorHex: '#ef4444',
      },
      {
        id: 'heart_valves',
        nameAr: 'الصمام التاجي وثلاثي الشرفات',
        nameEn: 'Mitral & Tricuspid Atrioventricular Valves',
        layer: 'internal',
        descriptionAr: 'صمامات تمنع ارتجاع الدم من البطينين إلى الأذينين أثناء الانقباض.',
        clinicalNoteEn: 'No audible murmur; mitral and tricuspid valves competent.',
        colorHex: '#f8fafc',
      },
      {
        id: 'aortic_arch',
        nameAr: 'قوس الأبهر والجذع الرئوي',
        nameEn: 'Aortic Arch & Pulmonary Trunk',
        layer: 'internal',
        descriptionAr: 'الشريان الأبهر الصاعد والقوس وتفرعاته الكبرى مع الشريان الرئوي.',
        clinicalNoteEn: 'Aortic root and arch normal caliber without dissection or coarctation.',
        colorHex: '#dc2626',
      },
    ],
  },
  {
    id: 'lungs',
    titleAr: 'الرئتان والشجرة القصبية',
    titleEn: 'Lungs & Bronchial Tree',
    subtitleAr: 'اكشف القصبة الهوائية والمهماز والشعب الهوائية داخل فصوص الرئة',
    structures: [
      {
        id: 'lung_lobes',
        nameAr: 'فصوص الرئة اليمنى (3) واليسرى (2)',
        nameEn: 'Right (3 Lobes) & Left (2 Lobes) Pulmonary Parenchyma',
        layer: 'outer',
        descriptionAr: 'النسيج الرئوي المغلف بغشاء الجنب مع الثلمة القلبية في الرئة اليسرى.',
        clinicalNoteEn: 'Clear vesicular breath sounds bilaterally; no crackles, wheezes, or pleural effusion.',
        colorHex: '#f472b6',
      },
      {
        id: 'trachea_bronchi',
        nameAr: 'القصبة الهوائية والمهماز والشعب الهوائية',
        nameEn: 'Trachea, Carina & Main/Segmental Bronchi',
        layer: 'internal',
        descriptionAr: 'الممرات الهوائية الغضروفية التي تتفرع داخل كل فص رئوي.',
        clinicalNoteEn: 'Trachea central; airways patent without bronchospasm or mucus plugging.',
        colorHex: '#e2e8f0',
      },
    ],
  },
  {
    id: 'kidneys',
    titleAr: 'الكليتان وحوض الكلية والحالب',
    titleEn: 'Kidneys, Pyramids, Calyces & Ureters',
    subtitleAr: 'مقطع إكليلي يكشف القشرة والأهرامات الكلوية والكؤوس وحوض الكلية',
    structures: [
      {
        id: 'renal_cortex',
        nameAr: 'المحفظة والقشرة الكلوية',
        nameEn: 'Renal Capsule & Cortex',
        layer: 'outer',
        descriptionAr: 'الطبقة الخارجية للكلية المحتوية على الكبيبات الكلوية.',
        clinicalNoteEn: 'Bilateral kidneys normal size and cortical thickness; no costovertebral angle tenderness.',
        colorHex: '#9a3412',
      },
      {
        id: 'renal_medulla_pelvis',
        nameAr: 'الأهرامات الكلوية والكؤوس وحوض الكلية',
        nameEn: 'Renal Pyramids, Calyces & Renal Pelvis',
        layer: 'internal',
        descriptionAr: 'تجمع البول من الأنابيب الجامعة نحو الكؤوس الصغرى والكبرى ثم حوض الكلية والحالب.',
        clinicalNoteEn: 'No hydronephrosis, pelvicalyceal dilatation, or renal calculi.',
        colorHex: '#fbbf24',
      },
    ],
  },
  {
    id: 'brain',
    titleAr: 'الدماغ والبطينات والمخيخ',
    titleEn: 'Cerebrum, Ventricles, Cerebellum & Brainstem',
    subtitleAr: 'قطع نصفي يكشف الجسم الثفني والبطينات الجانبية والمهاد وجذع الدماغ',
    structures: [
      {
        id: 'cerebral_hemispheres',
        nameAr: 'نصفا الكرة المخية والفصوص الأربعة',
        nameEn: 'Cerebral Hemispheres (Frontal, Parietal, Temporal, Occipital)',
        layer: 'outer',
        descriptionAr: 'القشرة المخية المسؤولة عن الوظائف الحركية والحسية والمعرفية.',
        clinicalNoteEn: 'Alert, oriented x3, intact cranial nerves II-XII, normal motor/sensory exam.',
        colorHex: '#e5b8b7',
      },
      {
        id: 'ventricles_brainstem',
        nameAr: 'الجسم الثفني والبطينات وجذع الدماغ والمخيخ',
        nameEn: 'Corpus Callosum, Ventricles, Brainstem & Cerebellum',
        layer: 'internal',
        descriptionAr: 'البنى العميقة للدماغ ونظام السائل الدماغي الشوكي والتوازن الحركي.',
        clinicalNoteEn: 'Midline structures preserved, normal ventricular size, intact cerebellar coordination.',
        colorHex: '#38bdf8',
      },
    ],
  },
  {
    id: 'stomach',
    titleAr: 'المعدة والاثني عشر والغشاء المخاطي',
    titleEn: 'Stomach, Gastric Rugae & Duodenum',
    subtitleAr: 'افتح جدار المعدة لرؤية الطيات المخاطية (Rugae) والبواب والاثني عشر',
    structures: [
      {
        id: 'stomach_wall',
        nameAr: 'قاع وجسم وغار المعدة',
        nameEn: 'Gastric Fundus, Body & Antrum',
        layer: 'outer',
        descriptionAr: 'الجدار العضلي ثلاثي الطبقات للمعدة.',
        clinicalNoteEn: 'Epigastrium soft, mild tenderness noted, no guarding or rebound.',
        colorHex: '#e11d48',
      },
      {
        id: 'gastric_rugae',
        nameAr: 'الطيات المخاطية الداخلية وبصلة الاثني عشر',
        nameEn: 'Gastric Rugae Folds & Duodenal Bulb',
        layer: 'internal',
        descriptionAr: 'طيات الغشاء المخاطي المبطن للمعدة والعضلة العاصرة البوابية وبداية الاثني عشر.',
        clinicalNoteEn: 'Gastric mucosa and duodenal bulb evaluated; no active ulcer crater or outlet obstruction.',
        colorHex: '#fda4af',
      },
    ],
  },
  {
    id: 'musculoskeletal',
    titleAr: 'مفصل الركبة والغضاريف والأربطة',
    titleEn: 'Knee Joint, Menisci & Cruciate Ligaments',
    subtitleAr: 'اكشف الغضروف المفصلي والغضاريف الهلالية والرباط الصليبي الأمامي والخلفي',
    structures: [
      {
        id: 'femur_tibia',
        nameAr: 'عظم الفخذ والظنبوب والمحفظة المفصلية',
        nameEn: 'Distal Femur, Proximal Tibia & Joint Capsule',
        layer: 'outer',
        descriptionAr: 'النهايات العظمية المكونة لمفصل الركبة.',
        clinicalNoteEn: 'Joint alignment normal, no effusion, full active and passive range of motion.',
        colorHex: '#f1f5f9',
      },
      {
        id: 'cruciate_menisci',
        nameAr: 'الرباط الصليبي الأمامي والخلفي والغضاريف الهلالية',
        nameEn: 'ACL, PCL & Medial/Lateral Menisci',
        layer: 'internal',
        descriptionAr: 'الأربطة المتصالبة التي تثبت المفصل والغضاريف الهلالية الماصة للصدمات.',
        clinicalNoteEn: 'Negative Lachman and anterior drawer tests; McMurray test negative bilaterally.',
        colorHex: '#0284c7',
      },
    ],
  },
];

// بطاقات تثقيفية وبصرية مبسطة لاختصاص طب الأطفال
const PEDIATRIC_VISUAL_CARDS = [
  {
    id: 'ped_ear',
    titleAr: 'التهاب الأذن الوسطى عند الأطفال',
    badgeAr: 'أنف وأذن وحنجرة أطفال',
    summaryAr: 'توضيح تراكم السوائل خلف طبلة الأذن وسبب الألم الليلي ومتى نحتاج المضاد الحيوي أو المسكن فقط.',
    parentTipAr: 'إبقاء رأس الطفل مرفوعاً قليلاً أثناء النوم وإعطاء خافض الحرارة بالجرعة المحددة حسب الوزن.',
    clinicalNote: 'Pediatric otoscopy findings explained to parents using visual ear diagram; home care & red flags reviewed.',
  },
  {
    id: 'ped_inhaler',
    titleAr: 'طريقة استخدام البخاخ مع القمع (Spacer)',
    badgeAr: 'حساسية الصدر والربو',
    summaryAr: 'شرح خطوات رجّ البخاخ، تثبيت القناع بإحكام على الأنف والفم، وعدّ 6 أنفاس هادئة لضمان وصول الدواء للرئتين.',
    parentTipAr: 'غسل وجه الطفل وفمه بالماء بعد بخاخ الكورتيزون الوقائي لمنع الفطريات الفموية.',
    clinicalNote: 'Demonstrated MDI + valved holding chamber (spacer) technique to parents with visual guide.',
  },
  {
    id: 'ped_ors',
    titleAr: 'خطة الإرواء الفموي وعلامات الجفاف',
    badgeAr: 'النزلات المعوية',
    summaryAr: 'كيفية إعطاء محلول الإرواء (ORS) بملعقة صغيرة كل 3-5 دقائق بعد التقيؤ أو الإسهال، وتمييز علامات الخطر.',
    parentTipAr: 'مراجعة الطوارئ فوراً عند جفاف اللسان، غور العينين، قلة التبول لأكثر من 6 ساعات، أو الخمول الشديد.',
    clinicalNote: 'Oral rehydration therapy (ORS) schedule & dehydration red flags explained visually to caregivers.',
  },
  {
    id: 'ped_fever',
    titleAr: 'التعامل الصحيح مع الحرارة والتشنج الحراري',
    badgeAr: 'رعاية عامة',
    summaryAr: 'الفرق بين الكمادات الفاترة والماء البارد (الممنوع)، وجرعات الباراسيتامول والإيبوبروفين الدقيقة حسب وزن الطفل بالكغم.',
    parentTipAr: 'عدم تغطية الطفل بأغطية ثقيلة أثناء ارتفاع الحرارة والاكتفاء بملابس قطنية خفيفة.',
    clinicalNote: 'Weight-based antipyretic dosing & fever management protocol reviewed with parents.',
  },
];

interface HighResAnatomy3DViewerProps {
  specialtyId?: string;
  onInsertClinicalFinding?: (text: string) => void;
}

export function HighResAnatomy3DViewer({
  specialtyId = 'internal_medicine',
  onInsertClinicalFinding,
}: HighResAnatomy3DViewerProps) {
  const isPediatrics = specialtyId === 'pediatrics';
  const [activeTab, setActiveTab] = useState<'3d' | 'pediatrics_cards'>('3d');
  const [selectedOrganId, setSelectedOrganId] = useState<OrganSystemId>('liver');
  const [dissectionPercent, setDissectionPercent] = useState<number>(48);
  const [dissectionAxis, setDissectionAxis] = useState<DissectionAxis>('coronal');
  const [xrayOuterShell, setXrayOuterShell] = useState<boolean>(false);
  const [selectedStructure, setSelectedStructure] = useState<AnatomicalStructureInfo | null>(null);
  const [insertedToast, setInsertedToast] = useState<string | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const clippingPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.1));
  const outerMaterialsRef = useRef<THREE.MeshPhysicalMaterial[]>([]);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  const currentOrgan = useMemo(
    () => ORGAN_CATALOG.find((o) => o.id === selectedOrganId) || ORGAN_CATALOG[0],
    [selectedOrganId]
  );

  useEffect(() => {
    setSelectedStructure(currentOrgan.structures[1] || currentOrgan.structures[0] || null);
  }, [currentOrgan]);

  // تحديث مستوى القطع التشريحي الحي (Dissection Plane)
  useEffect(() => {
    const plane = clippingPlaneRef.current;
    if (dissectionAxis === 'coronal') {
      plane.normal.set(0, 0, -1);
    } else if (dissectionAxis === 'sagittal') {
      plane.normal.set(-1, 0, 0);
    } else {
      plane.normal.set(0, -1, 0);
    }
    // تحويل النسبة 0%..100% إلى إحداثي القطع من 1.65 (كامل) إلى -1.55 (مقطع عميق)
    plane.constant = THREE.MathUtils.lerp(1.65, -1.55, dissectionPercent / 100);
  }, [dissectionPercent, dissectionAxis]);

  // تحديث شفافية الغلاف الخارجي (X-Ray)
  useEffect(() => {
    outerMaterialsRef.current.forEach((mat) => {
      mat.transparent = true;
      mat.opacity = xrayOuterShell ? 0.24 : 0.96;
      mat.depthWrite = !xrayOuterShell;
      mat.needsUpdate = true;
    });
  }, [xrayOuterShell]);

  useEffect(() => {
    if (activeTab !== '3d') return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 430;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07131d');

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 4.4);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.localClippingEnabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.0;
    controls.maxDistance = 8.5;
    controlsRef.current = controls;

    // إضاءة طبية احترافية متعددة الزوايا لإبراز التراكيب الداخلية
    const ambientLight = new THREE.AmbientLight('#dbeafe', 0.85);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.65);
    keyLight.position.set(3.5, 4.5, 5.0);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#5eead4', 0.85);
    fillLight.position.set(-4.0, -2.0, 3.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.7);
    rimLight.position.set(0, 3.5, -4.5);
    scene.add(rimLight);

    // شبكة قياس تشريحية خلفية خفيفة
    const gridHelper = new THREE.GridHelper(6, 18, '#0f766e', '#0f293a');
    gridHelper.position.y = -1.65;
    scene.add(gridHelper);

    const organGroup = new THREE.Group();
    scene.add(organGroup);

    const clipPlane = clippingPlaneRef.current;
    const outerMats: THREE.MeshPhysicalMaterial[] = [];

    const makeOuterMat = (hex: string, roughness = 0.38) => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness,
        metalness: 0.04,
        clearcoat: 0.45,
        clearcoatRoughness: 0.25,
        side: THREE.DoubleSide,
        clippingPlanes: [clipPlane],
        clipShadows: true,
        transparent: true,
        opacity: xrayOuterShell ? 0.24 : 0.96,
      });
      outerMats.push(mat);
      return mat;
    };

    const makeInnerMat = (hex: string, emissiveHex = '#000000', roughness = 0.3) =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        emissive: new THREE.Color(emissiveHex),
        emissiveIntensity: 0.14,
        roughness,
        metalness: 0.06,
        clearcoat: 0.55,
        side: THREE.DoubleSide,
      });

    // بناء المجسم التشريحي عالي الدقة حسب العضو المختار
    if (selectedOrganId === 'liver') {
      // الفص الأيمن والأيسر للكبد (طبقة خارجية قابلة للتشريح)
      const liverOuterMat = makeOuterMat('#9f3a38', 0.35);
      const rightLobeGeom = new THREE.SphereGeometry(1.15, 64, 48);
      rightLobeGeom.scale(1.22, 0.78, 0.72);
      const rightLobe = new THREE.Mesh(rightLobeGeom, liverOuterMat);
      rightLobe.position.set(-0.22, 0.12, 0);
      organGroup.add(rightLobe);

      const leftLobeGeom = new THREE.SphereGeometry(0.82, 56, 44);
      leftLobeGeom.scale(1.15, 0.58, 0.56);
      const leftLobe = new THREE.Mesh(leftLobeGeom, liverOuterMat);
      leftLobe.position.set(0.82, 0.22, 0.05);
      leftLobe.rotation.z = -0.22;
      organGroup.add(leftLobe);

      // الرباط المنجلي
      const falciform = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.85, 0.72),
        makeInnerMat('#f8fafc')
      );
      falciform.position.set(0.32, 0.2, 0.05);
      organGroup.add(falciform);

      // الوريد البابي الداخلي وتفرعاته (زرقاء)
      const portalMat = makeInnerMat('#2563eb', '#1d4ed8');
      const portalMain = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.75, 24), portalMat);
      portalMain.position.set(0.05, -0.35, 0);
      portalMain.rotation.z = -0.25;
      organGroup.add(portalMain);

      const portalRight = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.95, 20), portalMat);
      portalRight.position.set(-0.42, 0.12, 0);
      portalRight.rotation.z = 0.85;
      organGroup.add(portalRight);

      const portalLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.065, 0.85, 20), portalMat);
      portalLeft.position.set(0.55, 0.18, 0.02);
      portalLeft.rotation.z = -0.95;
      organGroup.add(portalLeft);

      // الشريان الكبدي (أحمر)
      const arteryMat = makeInnerMat('#dc2626', '#991b1b');
      const hepaticArtery = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.8, 20), arteryMat);
      hepaticArtery.position.set(0.14, -0.32, 0.08);
      hepaticArtery.rotation.z = -0.2;
      organGroup.add(hepaticArtery);

      // الشجرة الصفراوية الداخلية والقناة الجامعة (ذهبي/أصفر)
      const bileMat = makeInnerMat('#eab308', '#ca8a04');
      const cbd = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.92, 20), bileMat);
      cbd.position.set(-0.06, -0.38, 0.09);
      cbd.rotation.z = -0.15;
      organGroup.add(cbd);

      const rightDuct = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.85, 18), bileMat);
      rightDuct.position.set(-0.46, 0.22, 0.06);
      rightDuct.rotation.z = 0.78;
      organGroup.add(rightDuct);

      const leftDuct = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.78, 18), bileMat);
      leftDuct.position.set(0.48, 0.25, 0.06);
      leftDuct.rotation.z = -0.88;
      organGroup.add(leftDuct);

      // المرارة (أخضر زمردي)
      const gbGeom = new THREE.SphereGeometry(0.24, 36, 28);
      gbGeom.scale(0.68, 1.45, 0.68);
      const gallbladder = new THREE.Mesh(gbGeom, makeInnerMat('#15803d', '#166534'));
      gallbladder.position.set(-0.34, -0.45, 0.22);
      gallbladder.rotation.z = 0.35;
      organGroup.add(gallbladder);
    } else if (selectedOrganId === 'intestines') {
      // إطار القولون الخارجي (قابل للتقطيع)
      const colonOuterMat = makeOuterMat('#d97757', 0.42);
      const colonCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.98, -0.85, 0.05),
        new THREE.Vector3(-1.02, 0.65, 0.0),
        new THREE.Vector3(-0.3, 0.85, 0.14),
        new THREE.Vector3(0.45, 0.78, 0.12),
        new THREE.Vector3(1.0, 0.62, -0.02),
        new THREE.Vector3(0.96, -0.65, 0.02),
        new THREE.Vector3(0.35, -0.95, 0.1),
        new THREE.Vector3(0.02, -1.25, -0.05),
      ]);
      const colonOuterTube = new THREE.Mesh(
        new THREE.TubeGeometry(colonCurve, 96, 0.24, 28, false),
        colonOuterMat
      );
      organGroup.add(colonOuterTube);

      // الغشاء المخاطي الداخلي للقولون (يظهر عند التقطيع!)
      const colonInnerMucosa = new THREE.Mesh(
        new THREE.TubeGeometry(colonCurve, 96, 0.16, 24, false),
        makeInnerMat('#fb7185', '#be123c')
      );
      organGroup.add(colonInnerMucosa);

      // لفائف الأمعاء الدقيقة الخارجية (قابلة للتقطيع) + الطيات الدائرية الداخلية
      const sbOuterMat = makeOuterMat('#e8998d', 0.4);
      const sbInnerMat = makeInnerMat('#f43f5e', '#9f1239');
      const sbPoints: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const x = Math.sin(t * Math.PI * 7) * 0.62;
        const y = THREE.MathUtils.lerp(0.42, -0.58, t) + Math.cos(t * Math.PI * 5) * 0.12;
        const z = Math.cos(t * Math.PI * 6) * 0.26 + 0.12;
        sbPoints.push(new THREE.Vector3(x, y, z));
      }
      const sbCurve = new THREE.CatmullRomCurve3(sbPoints);
      organGroup.add(new THREE.Mesh(new THREE.TubeGeometry(sbCurve, 120, 0.13, 22, false), sbOuterMat));
      organGroup.add(new THREE.Mesh(new THREE.TubeGeometry(sbCurve, 120, 0.075, 18, false), sbInnerMat));

      // الشبكة الوعائية المساريقية
      const mesenteryVessel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.05, 1.35, 18),
        makeInnerMat('#2563eb', '#1d4ed8')
      );
      mesenteryVessel.position.set(0, -0.05, -0.12);
      organGroup.add(mesenteryVessel);
    } else if (selectedOrganId === 'heart') {
      const myoOuter = makeOuterMat('#b91c1c', 0.34);
      const heartBodyGeom = new THREE.SphereGeometry(1.05, 64, 48);
      heartBodyGeom.scale(0.88, 1.15, 0.82);
      const heartBody = new THREE.Mesh(heartBodyGeom, myoOuter);
      heartBody.rotation.z = 0.25;
      organGroup.add(heartBody);

      // البطين الأيسر والأيمن الداخلي والحاجز
      const leftVentricle = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 36, 28),
        makeInnerMat('#ef4444', '#991b1b')
      );
      leftVentricle.scale.set(0.8, 1.35, 0.8);
      leftVentricle.position.set(0.24, -0.18, 0.02);
      leftVentricle.rotation.z = 0.22;
      organGroup.add(leftVentricle);

      const rightVentricle = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 36, 28),
        makeInnerMat('#3b82f6', '#1d4ed8')
      );
      rightVentricle.scale.set(0.78, 1.25, 0.78);
      rightVentricle.position.set(-0.22, -0.15, 0.08);
      rightVentricle.rotation.z = 0.22;
      organGroup.add(rightVentricle);

      // الصمامات القلبية
      const valveMat = makeInnerMat('#f8fafc', '#cbd5e1');
      const mitral = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 16, 32), valveMat);
      mitral.position.set(0.22, 0.24, 0.02);
      mitral.rotation.x = Math.PI / 2.2;
      organGroup.add(mitral);

      const tricuspid = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 16, 32), valveMat);
      tricuspid.position.set(-0.22, 0.22, 0.06);
      tricuspid.rotation.x = Math.PI / 2.2;
      organGroup.add(tricuspid);

      // قوس الأبهر
      const aortaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.05, 0.45, 0),
        new THREE.Vector3(0.02, 1.15, 0.05),
        new THREE.Vector3(0.38, 1.22, -0.12),
        new THREE.Vector3(0.45, 0.4, -0.25),
      ]);
      organGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(aortaCurve, 48, 0.16, 24, false),
          makeInnerMat('#dc2626', '#991b1b')
        )
      );
    } else if (selectedOrganId === 'lungs') {
      const lungOuter = makeOuterMat('#f472b6', 0.45);
      const rightLungGeom = new THREE.SphereGeometry(0.95, 56, 44);
      rightLungGeom.scale(0.68, 1.38, 0.75);
      const rightLung = new THREE.Mesh(rightLungGeom, lungOuter);
      rightLung.position.set(-0.78, -0.05, 0);
      organGroup.add(rightLung);

      const leftLungGeom = new THREE.SphereGeometry(0.9, 56, 44);
      leftLungGeom.scale(0.64, 1.34, 0.72);
      const leftLung = new THREE.Mesh(leftLungGeom, lungOuter);
      leftLung.position.set(0.78, -0.05, 0);
      organGroup.add(leftLung);

      // القصبة الهوائية والشعب الداخلية
      const airwayMat = makeInnerMat('#e2e8f0', '#94a3b8');
      const trachea = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 1.1, 24), airwayMat);
      trachea.position.set(0, 0.92, 0);
      organGroup.add(trachea);

      const rightBronchus = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.095, 0.95, 20), airwayMat);
      rightBronchus.position.set(-0.45, 0.22, 0);
      rightBronchus.rotation.z = 0.72;
      organGroup.add(rightBronchus);

      const leftBronchus = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.95, 20), airwayMat);
      leftBronchus.position.set(0.45, 0.22, 0);
      leftBronchus.rotation.z = -0.72;
      organGroup.add(leftBronchus);
    } else if (selectedOrganId === 'kidneys') {
      const cortexOuter = makeOuterMat('#9a3412', 0.36);
      [-0.78, 0.78].forEach((xPos, idx) => {
        const kGeom = new THREE.SphereGeometry(0.76, 48, 36);
        kGeom.scale(0.65, 1.25, 0.56);
        const kidney = new THREE.Mesh(kGeom, cortexOuter);
        kidney.position.set(xPos, idx === 0 ? -0.08 : 0.06, 0);
        organGroup.add(kidney);

        // حوض الكلية والحالب الداخلي
        const pelvisMat = makeInnerMat('#fbbf24', '#d97706');
        const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 20), pelvisMat);
        pelvis.position.set(xPos * 0.76, idx === 0 ? -0.08 : 0.06, 0.04);
        organGroup.add(pelvis);

        const ureter = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.35, 18), pelvisMat);
        ureter.position.set(xPos * 0.62, -0.75, 0.04);
        ureter.rotation.z = idx === 0 ? -0.12 : 0.12;
        organGroup.add(ureter);
      });
    } else if (selectedOrganId === 'brain') {
      const brainOuter = makeOuterMat('#e5b8b7', 0.42);
      const cerebrumGeom = new THREE.SphereGeometry(1.15, 64, 48);
      cerebrumGeom.scale(0.95, 0.85, 1.18);
      const cerebrum = new THREE.Mesh(cerebrumGeom, brainOuter);
      cerebrum.position.set(0, 0.2, 0);
      organGroup.add(cerebrum);

      // البطينات وجذع الدماغ والمخيخ
      const ventricles = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 32, 24),
        makeInnerMat('#38bdf8', '#0284c7')
      );
      ventricles.scale.set(0.75, 0.65, 1.15);
      ventricles.position.set(0, 0.22, 0.05);
      organGroup.add(ventricles);

      const cerebellum = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 32, 24),
        makeInnerMat('#fda4af', '#e11d48')
      );
      cerebellum.scale.set(1.15, 0.68, 0.78);
      cerebellum.position.set(0, -0.45, -0.45);
      organGroup.add(cerebellum);

      const brainstem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.12, 0.95, 24),
        makeInnerMat('#f8fafc', '#94a3b8')
      );
      brainstem.position.set(0, -0.62, -0.05);
      brainstem.rotation.x = 0.22;
      organGroup.add(brainstem);
    } else if (selectedOrganId === 'stomach') {
      const stomachOuter = makeOuterMat('#e11d48', 0.36);
      const stomachCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.35, 1.05, 0),
        new THREE.Vector3(-0.42, 0.45, 0.05),
        new THREE.Vector3(-0.18, -0.35, 0.12),
        new THREE.Vector3(0.48, -0.52, 0.05),
        new THREE.Vector3(0.92, -0.18, -0.05),
      ]);
      organGroup.add(
        new THREE.Mesh(new THREE.TubeGeometry(stomachCurve, 64, 0.44, 32, false), stomachOuter)
      );
      organGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(stomachCurve, 64, 0.28, 28, false),
          makeInnerMat('#fda4af', '#be123c')
        )
      );
    } else {
      // مفصل الركبة والرباط الصليبي
      const boneOuter = makeOuterMat('#f1f5f9', 0.35);
      const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 1.25, 32), boneOuter);
      femur.position.set(0, 0.72, 0);
      organGroup.add(femur);

      const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.34, 1.25, 32), boneOuter);
      tibia.position.set(0, -0.72, 0);
      organGroup.add(tibia);

      // الرباط الصليبي الأمامي والخلفي
      const acl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.65, 18),
        makeInnerMat('#0284c7', '#0369a1')
      );
      acl.position.set(0.05, 0, 0.06);
      acl.rotation.z = 0.42;
      organGroup.add(acl);

      const pcl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.65, 18),
        makeInnerMat('#10b981', '#047857')
      );
      pcl.position.set(-0.05, 0, -0.06);
      pcl.rotation.z = -0.42;
      organGroup.add(pcl);
    }

    outerMaterialsRef.current = outerMats;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 430;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
    };
  }, [activeTab, selectedOrganId]);

  const handleResetView = () => {
    setDissectionPercent(48);
    setXrayOuterShell(false);
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 0.35, 4.4);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  const handleInsertNote = (text: string) => {
    if (onInsertClinicalFinding) {
      onInsertClinicalFinding(text);
    }
    setInsertedToast('تمت إضافة الملاحظة التشريحية إلى سجل المريض');
    setTimeout(() => setInsertedToast(null), 2600);
  };

  return (
    <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* شريط العنوان وتبديل وضع الأطفال */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal-600/15 text-teal-600">
            <Box className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isPediatrics
                ? '3D Anatomy / أشكال توضيحية للأطفال والأهل'
                : 'استوديو التشريح ثلاثي الأبعاد والتقطيع الداخلي (Dissection 3D)'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {currentOrgan.subtitleAr}
            </p>
          </div>
        </div>

        {isPediatrics && (
          <div className="flex items-center gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('3d')}
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                activeTab === '3d'
                  ? 'bg-teal-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              مجسمات 3D
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pediatrics_cards')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                activeTab === 'pediatrics_cards'
                  ? 'bg-amber-500 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Baby className="h-3.5 w-3.5" />
              <span>أشكال توضيحية للأطفال</span>
            </button>
          </div>
        )}
      </div>

      {insertedToast && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{insertedToast}</span>
        </div>
      )}

      {activeTab === 'pediatrics_cards' && isPediatrics ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {PEDIATRIC_VISUAL_CARDS.map((card) => (
            <div
              key={card.id}
              className="flex flex-col justify-between rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                    {card.badgeAr}
                  </span>
                  <Sparkles className="h-4 w-4 text-amber-500" />
                </div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {card.titleAr}
                </h4>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {card.summaryAr}
                </p>
                <div className="rounded-xl bg-white/80 p-2.5 text-[11px] font-bold text-teal-800 dark:bg-slate-800 dark:text-teal-300">
                  نصيحة للأهل: {card.parentTipAr}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-end gap-2 border-t border-amber-500/20 pt-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>طباعة للأهل</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertNote(card.clinicalNote)}
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-teal-700"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>إدراج في السجل</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* شريط اختيار الأعضاء */}
          <div className="flex flex-wrap gap-1.5">
            {ORGAN_CATALOG.map((organ) => (
              <button
                key={organ.id}
                type="button"
                onClick={() => setSelectedOrganId(organ.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                  selectedOrganId === organ.id
                    ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {organ.titleAr}
              </button>
            ))}
          </div>

          {/* لوحة التحكم بالتقطيع التشريحي الداخلي (Dissection Controls) */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-teal-500/25 bg-teal-500/5 p-3 md:grid-cols-12 md:items-center">
            <div className="flex items-center gap-2 md:col-span-5">
              <Scissors className="h-4 w-4 shrink-0 text-teal-600" />
              <div className="w-full">
                <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-slate-200">
                  <span>عمق التقطيع التشريحي الداخلي (Dissection)</span>
                  <span className="text-teal-600">{dissectionPercent}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={92}
                  value={dissectionPercent}
                  onChange={(e) => setDissectionPercent(Number(e.target.value))}
                  className="mt-1 w-full accent-teal-600 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 md:col-span-4">
              <span className="text-[11px] font-bold text-slate-500">محور القطع:</span>
              {(
                [
                  { id: 'coronal', label: 'إكليلي' },
                  { id: 'sagittal', label: 'سهمي' },
                  { id: 'axial', label: 'مستعرض' },
                ] as Array<{ id: DissectionAxis; label: string }>
              ).map((ax) => (
                <button
                  key={ax.id}
                  type="button"
                  onClick={() => setDissectionAxis(ax.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                    dissectionAxis === ax.id
                      ? 'bg-teal-600 text-white'
                      : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {ax.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 md:col-span-3">
              <button
                type="button"
                onClick={() => setXrayOuterShell((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold ${
                  xrayOuterShell
                    ? 'border-sky-500 bg-sky-500 text-white'
                    : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>شفافية X-Ray</span>
              </button>
              <button
                type="button"
                onClick={handleResetView}
                title="إعادة ضبط الزاوية"
                className="rounded-xl border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* منطقة العرض ثلاثي الأبعاد + مفتاح التراكيب الداخلية */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#07131d] lg:col-span-7">
              <div ref={mountRef} className="h-[410px] w-full cursor-grab active:cursor-grabbing" />
              <div className="pointer-events-none absolute bottom-2.5 right-3 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[10px] font-bold text-slate-300">
                اسحب للتدوير 360° • عجلة الماوس للتكبير • حرّك منزلق التقطيع لكشف التراكيب الداخلية
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-3 lg:col-span-5">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  <Layers className="h-4 w-4 text-teal-600" />
                  <span>التراكيب التشريحية الداخلية والخارجية:</span>
                </div>

                <div className="space-y-1.5">
                  {currentOrgan.structures.map((st) => {
                    const isSelected = selectedStructure?.id === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedStructure(st)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-start text-xs transition ${
                          isSelected
                            ? 'border-teal-600 bg-teal-600/10 font-extrabold text-slate-900 dark:text-white'
                            : 'border-slate-200 bg-slate-50/70 font-bold text-slate-700 hover:border-teal-500/50 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                            style={{ backgroundColor: st.colorHex }}
                          />
                          <span>{st.nameAr}</span>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] ${
                            st.layer === 'internal'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {st.layer === 'internal' ? 'تركيب داخلي' : 'غلاف خارجي'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedStructure && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/80">
                  <div className="text-xs font-extrabold text-teal-700 dark:text-teal-300">
                    {selectedStructure.nameAr} — {selectedStructure.nameEn}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {selectedStructure.descriptionAr}
                  </p>
                  <div
                    dir="ltr"
                    className="mt-2 rounded-xl bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {selectedStructure.clinicalNoteEn}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleInsertNote(selectedStructure.clinicalNoteEn)}
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-teal-700"
                  >
                    <PlusCircle className="h-4 w-4" />
                    <span>إدراج وصف هذا التركيب في ملاحظات الفحص</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
