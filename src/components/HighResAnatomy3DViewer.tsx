'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  RotateCcw,
  Camera,
  Eye,
  EyeOff,
  MapPin,
  Trash2,
  Sparkles,
  Layers,
  Maximize2,
} from 'lucide-react';
import {
  AnatomicalPinMark,
  AnatomicalStructureCategory,
  Anatomy3DModelType,
  AnatomySnapshot,
  UiLanguage,
} from '@/types/logos';

interface AnatomicalPartSpec {
  id: string;
  nameAr: string;
  nameEn: string;
  category: AnatomicalStructureCategory;
  color: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  opacity?: number;
  geometryType: 'sphere' | 'capsule' | 'torus' | 'cylinder';
  args: number[];
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
}

interface ModelBlueprint {
  titleAr: string;
  titleEn: string;
  parts: AnatomicalPartSpec[];
}

const MODEL_BLUEPRINTS: Record<
  Exclude<Anatomy3DModelType, 'none'>,
  ModelBlueprint
> = {
  cardiac_heart: {
    titleAr: 'التشريح ثلاثي الأبعاد للقلب والأوعية التاجية',
    titleEn: 'High-Resolution 3D Cardiac & Coronary Anatomy',
    parts: [
      {
        id: 'lv_myocardium',
        nameAr: 'البطين الأيسر (Left Ventricle)',
        nameEn: 'Left Ventricle Myocardium',
        category: 'chamber',
        color: '#b91c1c',
        roughness: 0.26,
        metalness: 0.05,
        clearcoat: 0.88,
        geometryType: 'sphere',
        args: [1.15, 96, 96],
        position: [0.22, -0.25, 0],
        scale: [0.92, 1.35, 0.88],
        rotation: [0, 0, 0.24],
      },
      {
        id: 'rv_myocardium',
        nameAr: 'البطين الأيمن (Right Ventricle)',
        nameEn: 'Right Ventricle',
        category: 'chamber',
        color: '#dc2626',
        roughness: 0.28,
        metalness: 0.04,
        clearcoat: 0.84,
        geometryType: 'sphere',
        args: [0.95, 96, 96],
        position: [-0.45, -0.18, 0.28],
        scale: [0.85, 1.2, 0.8],
        rotation: [0, 0.2, -0.18],
      },
      {
        id: 'aortic_arch',
        nameAr: 'قوس الأبهر (Aortic Arch)',
        nameEn: 'Aortic Arch',
        category: 'artery',
        color: '#ef4444',
        roughness: 0.2,
        metalness: 0.06,
        clearcoat: 0.92,
        geometryType: 'torus',
        args: [0.68, 0.21, 48, 128, Math.PI * 1.15],
        position: [0.05, 1.15, -0.05],
        rotation: [0.1, 0.25, 0.15],
      },
      {
        id: 'svc_vein',
        nameAr: 'الوريد الأجوف العلوي (SVC)',
        nameEn: 'Superior Vena Cava',
        category: 'vein',
        color: '#1d4ed8',
        roughness: 0.24,
        metalness: 0.05,
        clearcoat: 0.88,
        geometryType: 'cylinder',
        args: [0.17, 0.19, 1.25, 64],
        position: [-0.62, 1.05, -0.15],
      },
      {
        id: 'lad_artery',
        nameAr: 'الشريان التاجي الأمامي النازل (LAD)',
        nameEn: 'Left Anterior Descending Artery (LAD)',
        category: 'artery',
        color: '#f87171',
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 0.95,
        geometryType: 'capsule',
        args: [0.055, 1.55, 32, 64],
        position: [-0.05, -0.15, 0.96],
        rotation: [0.18, 0, 0.22],
      },
    ],
  },
  dental_jaw: {
    titleAr: 'القوس السني والفكين عالي الدقة (FDI)',
    titleEn: 'High-Resolution Dental Arch & Maxillomandibular Model',
    parts: [
      {
        id: 'maxilla_bone',
        nameAr: 'عظم الفك العلوي (Maxilla)',
        nameEn: 'Maxillary Alveolar Bone',
        category: 'bone',
        color: '#f5ebe0',
        roughness: 0.34,
        metalness: 0.02,
        clearcoat: 0.6,
        geometryType: 'torus',
        args: [1.35, 0.34, 48, 128, Math.PI],
        position: [0, 0.52, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
      {
        id: 'mandible_bone',
        nameAr: 'عظم الفك السفلي (Mandible)',
        nameEn: 'Mandibular Body',
        category: 'bone',
        color: '#edede9',
        roughness: 0.32,
        metalness: 0.02,
        clearcoat: 0.65,
        geometryType: 'torus',
        args: [1.3, 0.32, 48, 128, Math.PI],
        position: [0, -0.55, 0.05],
        rotation: [Math.PI / 2, 0, 0],
      },
      {
        id: 'upper_gingiva',
        nameAr: 'اللثة العلوية (Maxillary Gingiva)',
        nameEn: 'Maxillary Gingiva',
        category: 'muscle',
        color: '#f472b6',
        roughness: 0.22,
        metalness: 0.02,
        clearcoat: 0.9,
        geometryType: 'torus',
        args: [1.36, 0.24, 48, 128, Math.PI],
        position: [0, 0.32, 0.02],
        rotation: [Math.PI / 2, 0, 0],
      },
      {
        id: 'inferior_alveolar_nerve',
        nameAr: 'العصب السنخي السفلي (IAN)',
        nameEn: 'Inferior Alveolar Nerve',
        category: 'nerve',
        color: '#eab308',
        roughness: 0.24,
        metalness: 0.05,
        clearcoat: 0.88,
        geometryType: 'torus',
        args: [1.32, 0.05, 32, 96, Math.PI * 0.92],
        position: [0, -0.62, 0.05],
        rotation: [Math.PI / 2, 0, 0.12],
      },
    ],
  },
  neuro_brain_spine: {
    titleAr: 'الدماغ والجهاز العصبي المركزي',
    titleEn: 'High-Resolution Neuroanatomy (Cerebrum & Brainstem)',
    parts: [
      {
        id: 'left_hemisphere',
        nameAr: 'نصف الكرة المخية الأيسر',
        nameEn: 'Left Cerebral Hemisphere',
        category: 'lobe',
        color: '#f9a8d4',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.85,
        geometryType: 'sphere',
        args: [1.05, 96, 96],
        position: [0.46, 0.35, 0],
        scale: [0.75, 0.95, 1.25],
      },
      {
        id: 'right_hemisphere',
        nameAr: 'نصف الكرة المخية الأيمن',
        nameEn: 'Right Cerebral Hemisphere',
        category: 'lobe',
        color: '#f472b6',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.85,
        geometryType: 'sphere',
        args: [1.05, 96, 96],
        position: [-0.46, 0.35, 0],
        scale: [0.75, 0.95, 1.25],
      },
      {
        id: 'cerebellum',
        nameAr: 'المخيخ (Cerebellum)',
        nameEn: 'Cerebellum',
        category: 'organ_part',
        color: '#db2777',
        roughness: 0.34,
        metalness: 0.04,
        clearcoat: 0.78,
        geometryType: 'sphere',
        args: [0.58, 80, 80],
        position: [0, -0.45, -0.68],
        scale: [1.25, 0.72, 0.82],
      },
      {
        id: 'brainstem_cord',
        nameAr: 'جذع الدماغ والنخاع الشوكي',
        nameEn: 'Brainstem & Cervical Spinal Cord',
        category: 'nerve',
        color: '#fde047',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.88,
        geometryType: 'capsule',
        args: [0.22, 1.35, 48, 64],
        position: [0, -0.82, -0.15],
        rotation: [0.18, 0, 0],
      },
    ],
  },
  ocular_eye: {
    titleAr: 'تشريح العين والشبكية والعصب البصري',
    titleEn: 'High-Resolution Ocular & Optic Nerve Anatomy',
    parts: [
      {
        id: 'sclera_globe',
        nameAr: 'الصلبة وكرة العين (Sclera)',
        nameEn: 'Sclera & Globe',
        category: 'organ_part',
        color: '#f8fafc',
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 0.96,
        geometryType: 'sphere',
        args: [1.25, 96, 96],
        position: [0, 0, 0],
      },
      {
        id: 'cornea_iris',
        nameAr: 'القرنية والقزحية (Cornea & Iris)',
        nameEn: 'Cornea & Iris Complex',
        category: 'organ_part',
        color: '#0284c7',
        roughness: 0.08,
        metalness: 0.08,
        clearcoat: 1.0,
        geometryType: 'sphere',
        args: [0.58, 80, 80],
        position: [0, 0, 1.04],
        scale: [1, 1, 0.52],
      },
      {
        id: 'optic_nerve',
        nameAr: 'العصب البصري (Optic Nerve II)',
        nameEn: 'Optic Nerve (CN II)',
        category: 'nerve',
        color: '#facc15',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.88,
        geometryType: 'capsule',
        args: [0.18, 1.25, 48, 64],
        position: [-0.22, -0.08, -1.45],
        rotation: [Math.PI / 2, 0.15, 0],
      },
    ],
  },
  facial_anatomy: {
    titleAr: 'تشريح الوجه والعضلات التعبيرية والأوعية',
    titleEn: 'Facial Muscles, Neurovascular & Aesthetic Zones',
    parts: [
      {
        id: 'craniofacial_base',
        nameAr: 'الهيكل العظمي للوجه (Facial Skeleton)',
        nameEn: 'Craniofacial Structure',
        category: 'bone',
        color: '#f5ebe0',
        roughness: 0.32,
        metalness: 0.02,
        clearcoat: 0.68,
        geometryType: 'sphere',
        args: [1.25, 96, 96],
        position: [0, 0.1, 0],
        scale: [0.86, 1.22, 0.95],
      },
      {
        id: 'zygomatic_muscle',
        nameAr: 'العضلة الوجنية الكبرى (Zygomaticus Major)',
        nameEn: 'Zygomaticus Major Muscle',
        category: 'muscle',
        color: '#e11d48',
        roughness: 0.26,
        metalness: 0.04,
        clearcoat: 0.84,
        geometryType: 'capsule',
        args: [0.12, 0.95, 32, 64],
        position: [0.56, -0.05, 0.95],
        rotation: [0, 0.3, 0.55],
      },
      {
        id: 'facial_artery',
        nameAr: 'الشريان الوجهي (Facial Artery)',
        nameEn: 'Facial Artery',
        category: 'artery',
        color: '#ef4444',
        roughness: 0.18,
        metalness: 0.06,
        clearcoat: 0.94,
        geometryType: 'capsule',
        args: [0.05, 1.3, 32, 64],
        position: [-0.48, -0.15, 1.02],
        rotation: [0.1, -0.2, -0.35],
      },
    ],
  },
  pulmonary_lungs: {
    titleAr: 'الرئتين والشجرة القصبية',
    titleEn: 'High-Resolution Pulmonary & Bronchial Anatomy',
    parts: [
      {
        id: 'right_lung',
        nameAr: 'الرئة اليمنى (Right Lung)',
        nameEn: 'Right Lung (3 Lobes)',
        category: 'lobe',
        color: '#fb7185',
        roughness: 0.28,
        metalness: 0.03,
        clearcoat: 0.85,
        geometryType: 'sphere',
        args: [0.95, 96, 96],
        position: [-0.72, -0.1, 0],
        scale: [0.78, 1.38, 0.85],
      },
      {
        id: 'left_lung',
        nameAr: 'الرئة اليسرى (Left Lung)',
        nameEn: 'Left Lung (2 Lobes)',
        category: 'lobe',
        color: '#f43f5e',
        roughness: 0.28,
        metalness: 0.03,
        clearcoat: 0.85,
        geometryType: 'sphere',
        args: [0.92, 96, 96],
        position: [0.72, -0.1, 0],
        scale: [0.74, 1.36, 0.84],
      },
      {
        id: 'trachea',
        nameAr: 'القصبة الهوائية (Trachea)',
        nameEn: 'Trachea & Carina',
        category: 'organ_part',
        color: '#e2e8f0',
        roughness: 0.24,
        metalness: 0.05,
        clearcoat: 0.88,
        geometryType: 'cylinder',
        args: [0.18, 0.2, 1.35, 64],
        position: [0, 0.95, 0.05],
      },
    ],
  },
  orthopedic_msk: {
    titleAr: 'المفصل والعظام والأربطة (MSK)',
    titleEn: 'Orthopedic Joint, Cartilage & Ligament Model',
    parts: [
      {
        id: 'femur_bone',
        nameAr: 'عظم الفخذ / الطرف العلوي للمفصل',
        nameEn: 'Proximal Bone Shaft & Condyles',
        category: 'bone',
        color: '#f5ebe0',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.68,
        geometryType: 'capsule',
        args: [0.38, 1.25, 48, 80],
        position: [0, 0.88, 0],
      },
      {
        id: 'tibia_bone',
        nameAr: 'عظم الساق / الطرف السفلي للمفصل',
        nameEn: 'Distal Tibial Plateau & Shaft',
        category: 'bone',
        color: '#edede9',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.68,
        geometryType: 'capsule',
        args: [0.36, 1.25, 48, 80],
        position: [0, -0.88, 0],
      },
      {
        id: 'acl_ligament',
        nameAr: 'الرباط الصليبي الأمامي (ACL)',
        nameEn: 'Anterior Cruciate Ligament (ACL)',
        category: 'ligament',
        color: '#38bdf8',
        roughness: 0.2,
        metalness: 0.06,
        clearcoat: 0.92,
        geometryType: 'capsule',
        args: [0.09, 0.62, 32, 64],
        position: [0, 0, 0.08],
        rotation: [0.25, 0, 0.38],
      },
    ],
  },
  surgical_visceral: {
    titleAr: 'الأعضاء البطنية والجهاز الهضمي',
    titleEn: 'Visceral & Hepatobiliary Surgical Model',
    parts: [
      {
        id: 'liver_organ',
        nameAr: 'الكبد (Liver)',
        nameEn: 'Liver (Right & Left Lobes)',
        category: 'organ_part',
        color: '#991b1b',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.92,
        geometryType: 'sphere',
        args: [1.05, 96, 96],
        position: [-0.35, 0.45, 0.1],
        scale: [1.28, 0.72, 0.85],
        rotation: [0, 0, -0.22],
      },
      {
        id: 'stomach_organ',
        nameAr: 'المعدة (Stomach)',
        nameEn: 'Stomach',
        category: 'organ_part',
        color: '#fb923c',
        roughness: 0.26,
        metalness: 0.03,
        clearcoat: 0.86,
        geometryType: 'sphere',
        args: [0.75, 80, 80],
        position: [0.55, 0.1, 0.15],
        scale: [0.85, 1.15, 0.78],
        rotation: [0, 0, 0.35],
      },
      {
        id: 'gallbladder',
        nameAr: 'المرارة والقناة الصفراوية',
        nameEn: 'Gallbladder & Biliary Tract',
        category: 'organ_part',
        color: '#16a34a',
        roughness: 0.18,
        metalness: 0.06,
        clearcoat: 0.94,
        geometryType: 'capsule',
        args: [0.16, 0.42, 32, 64],
        position: [-0.28, -0.05, 0.55],
        rotation: [0.3, 0, -0.2],
      },
    ],
  },
  ent_airway: {
    titleAr: 'الأنف والأذن والحنجرة والمجرى التنفسي',
    titleEn: 'ENT & Upper Airway High-Resolution Model',
    parts: [
      {
        id: 'larynx_cartilage',
        nameAr: 'الحنجرة والغضروف الدرقي',
        nameEn: 'Larynx & Thyroid Cartilage',
        category: 'organ_part',
        color: '#f472b6',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.88,
        geometryType: 'cylinder',
        args: [0.42, 0.36, 0.85, 64],
        position: [0, 0.2, 0.15],
      },
      {
        id: 'tympanic_cochlea',
        nameAr: 'القوقعة والأذن الداخلية (Cochlea)',
        nameEn: 'Cochlea & Vestibular Labyrinth',
        category: 'organ_part',
        color: '#38bdf8',
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 0.94,
        geometryType: 'torus',
        args: [0.32, 0.11, 40, 96],
        position: [-0.88, 0.72, -0.1],
      },
    ],
  },
  urology_renal: {
    titleAr: 'الكليتين والحالبين والمثانة',
    titleEn: 'Renal & Urinary Tract High-Resolution Model',
    parts: [
      {
        id: 'right_kidney',
        nameAr: 'الكلية اليمنى (Right Kidney)',
        nameEn: 'Right Kidney',
        category: 'organ_part',
        color: '#b91c1c',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.92,
        geometryType: 'capsule',
        args: [0.42, 0.65, 48, 80],
        position: [-0.75, 0.45, 0],
        rotation: [0, 0, -0.15],
      },
      {
        id: 'left_kidney',
        nameAr: 'الكلية اليسرى (Left Kidney)',
        nameEn: 'Left Kidney',
        category: 'organ_part',
        color: '#dc2626',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.92,
        geometryType: 'capsule',
        args: [0.42, 0.65, 48, 80],
        position: [0.75, 0.55, 0],
        rotation: [0, 0, 0.15],
      },
      {
        id: 'urinary_bladder',
        nameAr: 'المثانة البولية (Urinary Bladder)',
        nameEn: 'Urinary Bladder',
        category: 'organ_part',
        color: '#f59e0b',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.9,
        geometryType: 'sphere',
        args: [0.55, 80, 80],
        position: [0, -0.95, 0.2],
      },
    ],
  },
  obgyn_pelvic: {
    titleAr: 'الرحم والمبيضين والحوض',
    titleEn: 'Pelvic & Uterine High-Resolution Anatomy',
    parts: [
      {
        id: 'uterus_body',
        nameAr: 'جسم الرحم (Uterus)',
        nameEn: 'Uterine Corpus & Fundus',
        category: 'organ_part',
        color: '#e11d48',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.9,
        geometryType: 'sphere',
        args: [0.72, 96, 96],
        position: [0, 0.1, 0],
        scale: [0.95, 1.25, 0.72],
      },
      {
        id: 'right_ovary',
        nameAr: 'المبيض الأيمن (Right Ovary)',
        nameEn: 'Right Ovary',
        category: 'organ_part',
        color: '#f472b6',
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.92,
        geometryType: 'sphere',
        args: [0.26, 64, 64],
        position: [-1.05, 0.32, 0.05],
        scale: [1.2, 0.85, 0.85],
      },
      {
        id: 'left_ovary',
        nameAr: 'المبيض الأيسر (Left Ovary)',
        nameEn: 'Left Ovary',
        category: 'organ_part',
        color: '#f472b6',
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.92,
        geometryType: 'sphere',
        args: [0.26, 64, 64],
        position: [1.05, 0.32, 0.05],
        scale: [1.2, 0.85, 0.85],
      },
    ],
  },
};

export const ANATOMY_MODEL_LABELS = Object.fromEntries(
  (
    Object.entries(MODEL_BLUEPRINTS) as [
      Exclude<Anatomy3DModelType, 'none'>,
      ModelBlueprint,
    ][]
  ).map(([key, bp]) => [key, { ar: bp.titleAr, en: bp.titleEn }])
) as Record<Exclude<Anatomy3DModelType, 'none'>, { ar: string; en: string }>;

interface HighResAnatomy3DViewerProps {
  modelType?: Anatomy3DModelType;
  language?: UiLanguage;
  pins?: AnatomicalPinMark[];
  onPinsChange?: (pins: AnatomicalPinMark[]) => void;
  onCaptureSnapshot?: (snapshot: AnatomySnapshot) => void;
}

export default function HighResAnatomy3DViewer({
  modelType = 'cardiac_heart',
  language = 'ar',
  pins = [],
  onPinsChange,
  onCaptureSnapshot,
}: HighResAnatomy3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rootGroupRef = useRef<THREE.Group | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const meshMapRef = useRef>(new Map());
  const pinGroupRef = useRef<THREE.Group | null>(null);
  const snapshotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pinGroupRef = useRef<THREE.Group | null>(null);
  const snapshotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hiddenParts, setHiddenParts] = useState<Record<string, boolean>>({});
  const [pinMode, setPinMode] = useState(false);
  const [localPins, setLocalPins] = useState<AnatomicalPinMark[]>(pins);
  const [snapshotNotice, setSnapshotNotice] = useState(false);

  const resolvedModelKey: Exclude<Anatomy3DModelType, 'none'> =
    modelType === 'none' ? 'cardiac_heart' : modelType;
  const blueprint =
    MODEL_BLUEPRINTS[resolvedModelKey] || MODEL_BLUEPRINTS.cardiac_heart;
  const isArabic = language === 'ar';

  useEffect(() => {
    setLocalPins(pins);
  }, [pins]);

  useEffect(() => {
    return () => {
      if (snapshotTimerRef.current) {
        clearTimeout(snapshotTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090d16');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 4.4);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1.5, 2.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight('#e2e8f0', 0.78);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight('#ffffff', 2.15);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#38bdf8', 0.95);
    fillLight.position.set(-5, 2, 4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#2dd4bf', 1.2);
    rimLight.position.set(0, -4, -5);
    scene.add(rimLight);

    const ringGeo = new THREE.RingGeometry(1.75, 1.78, 128);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#1e293b',
      side: THREE.DoubleSide,
    });
    const baseRing = new THREE.Mesh(ringGeo, ringMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = -1.75;
    scene.add(baseRing);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);
    rootGroupRef.current = rootGroup;

    const pinGroup = new THREE.Group();
    rootGroup.add(pinGroup);
    pinGroupRef.current = pinGroup;

    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let autoRotate = true;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      autoRotate = false;
      prevX = e.clientX;
      prevY = e.clientY;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging || !rootGroupRef.current) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      rootGroupRef.current.rotation.y += dx * 0.0085;
      rootGroupRef.current.rotation.x = Math.max(
        -1.1,
        Math.min(1.1, rootGroupRef.current.rotation.x + dy * 0.0085)
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      const movedDist = Math.hypot(
        e.clientX - pointerDownX,
        e.clientY - pointerDownY
      );
      if (movedDist < 5 && rendererRef.current && cameraRef.current) {
        const rect = rendererRef.current.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, cameraRef.current);

        const meshes = Array.from(meshMapRef.current.values()).filter(
          (m) => m.visible
        );
        const hits = raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          const hit = hits[0];
          const partId = hit.object.userData.partId as string;
          setSelectedPartId(partId);
          if (rootGroupRef.current) {
            const localPt = rootGroupRef.current.worldToLocal(hit.point.clone());
            window.dispatchEvent(
              new CustomEvent('logos:anatomy-hit', {
                detail: {
                  partId,
                  point: [
                    Number(localPt.x.toFixed(3)),
                    Number(localPt.y.toFixed(3)),
                    Number(localPt.z.toFixed(3)),
                  ],
                },
              })
            );
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!cameraRef.current) return;
      cameraRef.current.position.z = Math.max(
        2.1,
        Math.min(7.5, cameraRef.current.position.z + e.deltaY * 0.003)
      );
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 480;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (autoRotate && rootGroupRef.current) {
        rootGroupRef.current.rotation.y += 0.0025;
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  useEffect(() => {
    const rootGroup = rootGroupRef.current;
    if (!rootGroup) return;

    const meshMap = meshMapRef.current;

    meshMap.forEach((mesh) => {
      rootGroup.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    });
    meshMap.clear();

    blueprint.parts.forEach((part) => {
      let geometry: THREE.BufferGeometry;
      switch (part.geometryType) {
        case 'capsule':
          geometry = new THREE.CapsuleGeometry(
            part.args[0],
            part.args[1],
            part.args[2] || 32,
            part.args[3] || 64
          );
          break;
        case 'torus':
          geometry = new THREE.TorusGeometry(
            part.args[0],
            part.args[1],
            part.args[2] || 48,
            part.args[3] || 128,
            part.args[4] ?? Math.PI * 2
          );
          break;
        case 'cylinder':
          geometry = new THREE.CylinderGeometry(
            part.args[0],
            part.args[1],
            part.args[2],
            part.args[3] || 64
          );
          break;
        case 'sphere':
        default:
          geometry = new THREE.SphereGeometry(
            part.args[0],
            part.args[1] || 96,
            part.args[2] || 96
          );
          break;
      }

      const material = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(part.color),
        roughness: part.roughness,
        metalness: part.metalness,
        clearcoat: part.clearcoat,
        clearcoatRoughness: 0.14,
        sheen: 0.35,
        sheenRoughness: 0.45,
        sheenColor: new THREE.Color('#ffffff'),
        transparent: (part.opacity ?? 1) < 1,
        opacity: part.opacity ?? 1,
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...part.position);
      if (part.rotation) mesh.rotation.set(...part.rotation);
      if (part.scale) mesh.scale.set(...part.scale);
      mesh.userData.partId = part.id;
      rootGroup.add(mesh);
      meshMap.set(part.id, mesh);
    });
  }, [blueprint]);

  useEffect(() => {
    meshMapRef.current.forEach((mesh, id) => {
      mesh.visible = !hiddenParts[id];
    });
  }, [hiddenParts, blueprint]);

  useEffect(() => {
    meshMapRef.current.forEach((mesh, id) => {
      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      if (id === selectedPartId) {
        mat.emissive = new THREE.Color('#0d9488');
        mat.emissiveIntensity = 0.34;
      } else {
        mat.emissive = new THREE.Color('#000000');
        mat.emissiveIntensity = 0;
      }
    });
  }, [selectedPartId, blueprint]);

  useEffect(() => {
    const handler = (ev: Event) => {
      if (!pinMode) return;
      const custom = ev as CustomEvent<{
        partId: string;
        point: [number, number, number];
      }>;
      const part = blueprint.parts.find((p) => p.id === custom.detail.partId);
      if (!part) return;

      const newPin: AnatomicalPinMark = {
        id: 'pin-' + Date.now(),
        modelType: resolvedModelKey,
        structureId: part.id,
        structureNameAr: part.nameAr,
        structureNameEn: part.nameEn,
        category: part.category,
        position: custom.detail.point,
        coordinates3D: custom.detail.point,
        severity: 'finding',
        color: '#f59e0b',
        createdAt: new Date().toISOString(),
      };

      const nextPins = [...localPins, newPin];
      setLocalPins(nextPins);
      onPinsChange?.(nextPins);
    };

    window.addEventListener('logos:anatomy-hit', handler);
    return () => window.removeEventListener('logos:anatomy-hit', handler);
  }, [pinMode, blueprint, resolvedModelKey, localPins, onPinsChange]);

  const currentModelPins = useMemo(
    () => localPins.filter((p) => p.modelType === resolvedModelKey),
    [localPins, resolvedModelKey]
  );

  useEffect(() => {
    const pinGroup = pinGroupRef.current;
    if (!pinGroup) return;

    while (pinGroup.children.length > 0) {
      const child = pinGroup.children[0];
      pinGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    }

    const pinGeo = new THREE.SphereGeometry(0.065, 32, 32);
    currentModelPins.forEach((pin) => {
      const coords = pin.coordinates3D || pin.position;
      if (!coords) return;
      const pinMat = new THREE.MeshStandardMaterial({
        color: pin.color || '#f59e0b',
        emissive: pin.color || '#f59e0b',
        emissiveIntensity: 0.55,
      });
      const marker = new THREE.Mesh(pinGeo, pinMat);
      marker.position.set(...coords);
      pinGroup.add(marker);
    });

    return () => {
      pinGeo.dispose();
    };
  }, [currentModelPins]);

  const resetCamera = () => {
    if (rootGroupRef.current) rootGroupRef.current.rotation.set(0, 0, 0);
    if (cameraRef.current) cameraRef.current.position.set(0, 0.35, 4.4);
  };

  const setViewAngle = (rx: number, ry: number, zoom = 4.2) => {
    if (rootGroupRef.current) rootGroupRef.current.rotation.set(rx, ry, 0);
    if (cameraRef.current) cameraRef.current.position.set(0, 0.25, zoom);
  };

  const captureHighResSnapshot = () => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return;
    rendererRef.current.render(sceneRef.current, cameraRef.current);
    const dataUrl = rendererRef.current.domElement.toDataURL('image/png', 1.0);
    const snapshot: AnatomySnapshot = {
      id: 'snap-' + Date.now(),
      modelType: resolvedModelKey,
      imageDataUrl: dataUrl,
      pins: localPins,
      layerVisibility: hiddenParts,
      createdAt: new Date().toISOString(),
    };
    onCaptureSnapshot?.(snapshot);
    setSnapshotNotice(true);
    if (snapshotTimerRef.current) {
      clearTimeout(snapshotTimerRef.current);
    }
    snapshotTimerRef.current = setTimeout(() => setSnapshotNotice(false), 2500);
  };

  const selectedPart = useMemo(
    () => blueprint.parts.find((p) => p.id === selectedPartId) || null,
    [blueprint, selectedPartId]
  );

  const pinButtonClasses = [
    'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold backdrop-blur-md transition',
    pinMode
      ? 'bg-amber-500 text-slate-950 shadow-sm'
      : 'border border-white/15 bg-slate-900/80 text-slate-200 hover:border-amber-400/50',
  ].join(' ');

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="relative overflow-hidden rounded-2xl border border-clinic-border bg-[#090d16] shadow-clinical lg:col-span-8">
        <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-teal-400" />
            <span>{isArabic ? blueprint.titleAr : blueprint.titleEn}</span>
            <span className="rounded bg-teal-500/20 px-1.5 py-0.5 font-mono text-[10px] text-teal-300">
              HD PBR
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPinMode((prev) => !prev)}
              className={pinButtonClasses}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>
                {pinMode
                  ? isArabic
                    ? 'انقر على المجسم للتأشير'
                    : 'Click Model to Pin'
                  : isArabic
                  ? 'إضافة مؤشر 3D'
                  : 'Pin Finding'}
              </span>
            </button>
            <button
              type="button"
              onClick={captureHighResSnapshot}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-500"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{isArabic ? 'التقاط للتقرير' : 'Capture HD'}</span>
            </button>
            <button
              type="button"
              onClick={resetCamera}
              className="rounded-xl border border-white/15 bg-slate-900/80 p-1.5 text-slate-200 backdrop-blur-md transition hover:border-teal-400/50"
              title={isArabic ? 'إعادة ضبط الزاوية' : 'Reset View'}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={containerRef}
          className="h-[460px] w-full cursor-grab active:cursor-grabbing"
        />

        <div className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-900/80 p-1 text-[11px] text-slate-200 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setViewAngle(0, 0, 4.3)}
              className="rounded-lg px-2.5 py-1 font-semibold hover:bg-white/10"
            >
              {isArabic ? 'أمامي' : 'Anterior'}
            </button>
            <button
              type="button"
              onClick={() => setViewAngle(0, Math.PI / 2, 4.3)}
              className="rounded-lg px-2.5 py-1 font-semibold hover:bg-white/10"
            >
              {isArabic ? 'جانبي' : 'Lateral'}
            </button>
            <button
              type="button"
              onClick={() => setViewAngle(0.75, 0, 4.3)}
              className="rounded-lg px-2.5 py-1 font-semibold hover:bg-white/10"
            >
              {isArabic ? 'علوي' : 'Superior'}
            </button>
            <button
              type="button"
              onClick={() => setViewAngle(0, 0, 2.7)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold text-teal-300 hover:bg-white/10"
            >
              <Maximize2 className="h-3 w-3" />
              <span>{isArabic ? 'تقريب' : 'Zoom'}</span>
            </button>
          </div>

          {selectedPart && (
            <div className="rounded-xl border border-teal-500/30 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-teal-300 backdrop-blur-md">
              {isArabic ? selectedPart.nameAr : selectedPart.nameEn}
            </div>
          )}

          {snapshotNotice && (
            <div className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow">
              {isArabic
                ? 'تم حفظ لقطة 3D عالية الدقة وإرفاقها بالتقرير'
                : 'HD 3D Snapshot attached to report'}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical lg:col-span-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2 border-b border-clinic-border pb-2.5 text-xs font-bold text-clinic-ink">
            <Layers className="h-4 w-4 text-teal-600" />
            <span>
              {isArabic
                ? 'طبقات التراكيب التشريحية'
                : 'Anatomical Structure Layers'}
            </span>
          </div>

          <div className="space-y-1.5">
            {blueprint.parts.map((part) => {
              const isHidden = !!hiddenParts[part.id];
              const isSelected = selectedPartId === part.id;
              const rowClasses = [
                'flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition',
                isSelected
                  ? 'border-teal-600 bg-teal-600/10 font-bold text-clinic-ink'
                  : 'border-clinic-border bg-clinic-subtle/50 text-clinic-secondary hover:border-teal-600/40',
              ].join(' ');

              return (
                <div
                  key={part.id}
                  onClick={() => setSelectedPartId(part.id)}
                  className={rowClasses}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                      style={{ backgroundColor: part.color }}
                    />
                    <span className="truncate">
                      {isArabic ? part.nameAr : part.nameEn}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setHiddenParts((prev) => ({
                        ...prev,
                        [part.id]: !prev[part.id],
                      }));
                    }}
                    className="rounded-lg p-1 text-clinic-muted hover:bg-clinic-card hover:text-clinic-ink"
                    title={
                      isHidden
                        ? isArabic
                          ? 'إظهار'
                          : 'Show'
                        : isArabic
                        ? 'إخفاء'
                        : 'Hide'
                    }
                  >
                    {isHidden ? (
                      <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-teal-600" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-clinic-border pt-3">
          <div className="flex items-center justify-between text-xs font-bold text-clinic-ink">
            <span>
              {isArabic
                ? 'العلامات السريرية المثبتة'
                : 'Pinned Clinical Findings'}{' '}
              ({currentModelPins.length})
            </span>
          </div>

          {currentModelPins.length === 0 ? (
            <p className="text-[11px] text-clinic-muted">
              {isArabic
                ? 'فعّل زر "إضافة مؤشر 3D" ثم انقر على أي جزء تشريحي لتحديد موضع الإصابة.'
                : 'Enable "Pin Finding" and click any structure to mark a lesion.'}
            </p>
          ) : (
            <div className="max-h-36 space-y-1.5 overflow-y-auto">
              {currentModelPins.map((pin, idx) => (
                <div
                  key={pin.id}
                  className="flex items-center justify-between rounded-lg bg-clinic-subtle px-2.5 py-1.5 text-[11px]"
                >
                  <span className="truncate font-semibold text-clinic-ink">
                    #{idx + 1}{' '}
                    {isArabic ? pin.structureNameAr : pin.structureNameEn}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = localPins.filter(
                        (item) => item.id !== pin.id
                      );
                      setLocalPins(next);
                      onPinsChange?.(next);
                    }}
                    className="text-rose-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
