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
  ScanEye,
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
  isOuterShell?: boolean;
  isInternalStructure?: boolean;
  color: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  defaultOpacity?: number;
  organicNoise?: number;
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

/**
 * توليد خريطة نسيجية عضوية عالية الدقة (Procedural Tissue Bump/Roughness Texture)
 * لإعطاء مظهر الألياف العضلية وتلافيف الأنسجة الحيوية بدلاً من الأسطح البلاستيكية
 */
function createOrganicTissueTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 4500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 8 + Math.random() * 24;
      const angle = Math.sin(x * 0.03) * 0.5 + (Math.random() - 0.5) * 0.35;
      const shade = Math.floor(105 + Math.random() * 55);
      ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * تطبيق إزاحة عضوية دقيقة على رؤوس المجسم (High-Poly Organic Vertex Sculpting)
 */
function applyOrganicSculpting(
  geometry: THREE.BufferGeometry,
  amplitude: number,
  frequency = 5.5
) {
  if (!amplitude || amplitude <= 0) return;
  const pos = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const wave =
      Math.sin(v.x * frequency + v.y * (frequency * 0.8)) *
      Math.cos(v.z * frequency - v.x * 2.1);
    const fine = Math.sin(v.y * frequency * 2.3 + v.z * 7.0) * 0.35;
    const displacement = 1 + (wave + fine) * amplitude;
    v.multiplyScalar(displacement);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
}

const MODEL_BLUEPRINTS: Record<
  Exclude<Anatomy3DModelType, 'none'>,
  ModelBlueprint
> = {
  cardiac_heart: {
    titleAr: 'التشريح الداخلي والخارجي للقلب والصمامات والأوعية التاجية',
    titleEn: 'High-Precision 3D Cardiac Chambers, Valves & Coronary Anatomy',
    parts: [
      {
        id: 'outer_myocardium_shell',
        nameAr: 'عضلة القلب الخارجية (Epicardium & Myocardium)',
        nameEn: 'Outer Myocardial Wall (Translucent in X-Ray)',
        category: 'muscle',
        isOuterShell: true,
        color: '#b91c1c',
        roughness: 0.25,
        metalness: 0.04,
        clearcoat: 0.9,
        defaultOpacity: 0.88,
        organicNoise: 0.025,
        geometryType: 'sphere',
        args: [1.22, 128, 128],
        position: [0.08, -0.2, 0],
        scale: [0.98, 1.32, 0.9],
        rotation: [0, 0, 0.2],
      },
      {
        id: 'lv_cavity_internal',
        nameAr: 'تجويف البطين الأيسر الداخلي (LV Cavity)',
        nameEn: 'Left Ventricle Internal Chamber',
        category: 'chamber',
        isInternalStructure: true,
        color: '#fca5a5',
        roughness: 0.2,
        metalness: 0.05,
        clearcoat: 0.92,
        organicNoise: 0.03,
        geometryType: 'sphere',
        args: [0.58, 96, 96],
        position: [0.32, -0.35, 0.05],
        scale: [0.75, 1.35, 0.72],
        rotation: [0, 0, 0.22],
      },
      {
        id: 'rv_cavity_internal',
        nameAr: 'تجويف البطين الأيمن الداخلي (RV Cavity)',
        nameEn: 'Right Ventricle Internal Chamber',
        category: 'chamber',
        isInternalStructure: true,
        color: '#93c5fd',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.9,
        organicNoise: 0.025,
        geometryType: 'sphere',
        args: [0.52, 96, 96],
        position: [-0.36, -0.28, 0.18],
        scale: [0.72, 1.25, 0.68],
        rotation: [0, 0.15, -0.15],
      },
      {
        id: 'mitral_valve_internal',
        nameAr: 'الصمام التاجي الداخلي (Mitral Valve)',
        nameEn: 'Mitral Valve Annulus & Leaflets',
        category: 'valve',
        isInternalStructure: true,
        color: '#fef08a',
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 0.95,
        geometryType: 'torus',
        args: [0.24, 0.055, 48, 96],
        position: [0.28, 0.34, 0.04],
        rotation: [Math.PI / 2.3, 0.2, 0],
      },
      {
        id: 'aortic_valve_internal',
        nameAr: 'الصمام الأبهري الداخلي (Aortic Valve)',
        nameEn: 'Aortic Valve Cusps',
        category: 'valve',
        isInternalStructure: true,
        color: '#fde047',
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 0.95,
        geometryType: 'torus',
        args: [0.2, 0.05, 48, 96],
        position: [0.02, 0.56, 0.1],
        rotation: [Math.PI / 2.1, -0.1, 0],
      },
      {
        id: 'aortic_arch',
        nameAr: 'قوس الأبهر (Aortic Arch)',
        nameEn: 'Aortic Arch',
        category: 'artery',
        color: '#ef4444',
        roughness: 0.18,
        metalness: 0.06,
        clearcoat: 0.94,
        geometryType: 'torus',
        args: [0.68, 0.2, 64, 140, Math.PI * 1.15],
        position: [0.05, 1.15, -0.05],
        rotation: [0.1, 0.25, 0.15],
      },
      {
        id: 'svc_vein',
        nameAr: 'الوريد الأجوف العلوي (SVC)',
        nameEn: 'Superior Vena Cava',
        category: 'vein',
        color: '#1d4ed8',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.9,
        geometryType: 'cylinder',
        args: [0.17, 0.19, 1.25, 72],
        position: [-0.62, 1.05, -0.15],
      },
      {
        id: 'lad_artery',
        nameAr: 'الشريان التاجي الأمامي النازل (LAD)',
        nameEn: 'Left Anterior Descending Artery (LAD)',
        category: 'artery',
        color: '#f87171',
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.96,
        geometryType: 'capsule',
        args: [0.048, 1.58, 40, 80],
        position: [-0.04, -0.15, 1.06],
        rotation: [0.18, 0, 0.22],
      },
    ],
  },
  neuro_brain_spine: {
    titleAr: 'التشريح الدقيق للدماغ والتلافيف والبطينات الدماغية الداخلية',
    titleEn: 'High-Precision Neuroanatomy: Cortical Gyri & Deep Structures',
    parts: [
      {
        id: 'left_hemisphere_cortex',
        nameAr: 'القشرة المخية اليسرى بتلافيفها (Left Cerebral Cortex)',
        nameEn: 'Left Cerebral Hemisphere & Gyri',
        category: 'lobe',
        isOuterShell: true,
        color: '#f9a8d4',
        roughness: 0.28,
        metalness: 0.03,
        clearcoat: 0.86,
        defaultOpacity: 0.88,
        organicNoise: 0.055,
        geometryType: 'sphere',
        args: [1.08, 128, 128],
        position: [0.47, 0.35, 0],
        scale: [0.76, 0.96, 1.26],
      },
      {
        id: 'right_hemisphere_cortex',
        nameAr: 'القشرة المخية اليمنى بتلافيفها (Right Cerebral Cortex)',
        nameEn: 'Right Cerebral Hemisphere & Gyri',
        category: 'lobe',
        isOuterShell: true,
        color: '#f472b6',
        roughness: 0.28,
        metalness: 0.03,
        clearcoat: 0.86,
        defaultOpacity: 0.88,
        organicNoise: 0.055,
        geometryType: 'sphere',
        args: [1.08, 128, 128],
        position: [-0.47, 0.35, 0],
        scale: [0.76, 0.96, 1.26],
      },
      {
        id: 'thalamus_basal_ganglia',
        nameAr: 'المهاد والعقد القاعدية الداخلية (Thalamus & Basal Ganglia)',
        nameEn: 'Deep Thalamus & Internal Capsule',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#38bdf8',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.92,
        organicNoise: 0.02,
        geometryType: 'sphere',
        args: [0.46, 96, 96],
        position: [0, 0.28, 0.05],
        scale: [1.1, 0.78, 1.15],
      },
      {
        id: 'cerebellum',
        nameAr: 'المخيخ (Cerebellum)',
        nameEn: 'Cerebellum',
        category: 'organ_part',
        color: '#db2777',
        roughness: 0.32,
        metalness: 0.04,
        clearcoat: 0.8,
        organicNoise: 0.045,
        geometryType: 'sphere',
        args: [0.58, 96, 96],
        position: [0, -0.45, -0.68],
        scale: [1.25, 0.72, 0.82],
      },
      {
        id: 'brainstem_cord',
        nameAr: 'جذع الدماغ والنخاع الشوكي (Brainstem & Spinal Cord)',
        nameEn: 'Brainstem & Cervical Spinal Cord',
        category: 'nerve',
        color: '#fde047',
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.9,
        geometryType: 'capsule',
        args: [0.22, 1.38, 64, 96],
        position: [0, -0.82, -0.15],
        rotation: [0.18, 0, 0],
      },
    ],
  },
  ocular_eye: {
    titleAr: 'التشريح الطبقي للعين والعدسة والشبكية والعصب البصري',
    titleEn: 'Layered Ocular Anatomy: Cornea, Lens, Retina & Optic Nerve',
    parts: [
      {
        id: 'sclera_outer_globe',
        nameAr: 'الصلبة الخارجية للعين (Outer Sclera)',
        nameEn: 'Sclera Outer Coat (Translucent in X-Ray)',
        category: 'organ_part',
        isOuterShell: true,
        color: '#f8fafc',
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 0.96,
        defaultOpacity: 0.86,
        geometryType: 'sphere',
        args: [1.28, 128, 128],
        position: [0, 0, 0],
      },
      {
        id: 'retina_inner_layer',
        nameAr: 'الشبكية الداخلية والأوعية الدموية (Inner Retina)',
        nameEn: 'Retinal Layer & Macula',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#fb7185',
        roughness: 0.2,
        metalness: 0.04,
        clearcoat: 0.92,
        geometryType: 'sphere',
        args: [1.05, 96, 96],
        position: [0, 0, -0.06],
      },
      {
        id: 'crystalline_lens_internal',
        nameAr: 'العدسة البلورية الداخلية (Crystalline Lens)',
        nameEn: 'Internal Crystalline Lens',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#bae6fd',
        roughness: 0.06,
        metalness: 0.1,
        clearcoat: 1.0,
        geometryType: 'sphere',
        args: [0.42, 80, 80],
        position: [0, 0, 0.72],
        scale: [1, 1, 0.52],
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
        args: [0.58, 96, 96],
        position: [0, 0, 1.06],
        scale: [1, 1, 0.5],
      },
      {
        id: 'optic_nerve',
        nameAr: 'العصب البصري (Optic Nerve CN II)',
        nameEn: 'Optic Nerve (CN II)',
        category: 'nerve',
        color: '#facc15',
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.9,
        geometryType: 'capsule',
        args: [0.18, 1.28, 64, 96],
        position: [-0.22, -0.08, -1.48],
        rotation: [Math.PI / 2, 0.15, 0],
      },
    ],
  },
  dental_jaw: {
    titleAr: 'القوس السني والفكين والجذور والعصب السنخي السفلي (FDI)',
    titleEn: 'High-Precision Dental Arch, Roots & Inferior Alveolar Nerve',
    parts: [
      {
        id: 'maxilla_bone',
        nameAr: 'عظم الفك العلوي (Maxilla)',
        nameEn: 'Maxillary Alveolar Bone',
        category: 'bone',
        isOuterShell: true,
        color: '#f5ebe0',
        roughness: 0.32,
        metalness: 0.02,
        clearcoat: 0.65,
        defaultOpacity: 0.88,
        geometryType: 'torus',
        args: [1.35, 0.34, 64, 140, Math.PI],
        position: [0, 0.52, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
      {
        id: 'mandible_bone',
        nameAr: 'عظم الفك السفلي (Mandible)',
        nameEn: 'Mandibular Body',
        category: 'bone',
        isOuterShell: true,
        color: '#edede9',
        roughness: 0.3,
        metalness: 0.02,
        clearcoat: 0.68,
        defaultOpacity: 0.88,
        geometryType: 'torus',
        args: [1.3, 0.32, 64, 140, Math.PI],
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
        args: [1.36, 0.24, 64, 140, Math.PI],
        position: [0, 0.32, 0.02],
        rotation: [Math.PI / 2, 0, 0],
      },
      {
        id: 'inferior_alveolar_nerve',
        nameAr: 'العصب السنخي السفلي الداخلي (IAN)',
        nameEn: 'Inferior Alveolar Nerve Canal',
        category: 'nerve',
        isInternalStructure: true,
        color: '#eab308',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.9,
        geometryType: 'torus',
        args: [1.32, 0.055, 48, 128, Math.PI * 0.92],
        position: [0, -0.58, 0.05],
        rotation: [Math.PI / 2, 0, 0.12],
      },
    ],
  },
  facial_anatomy: {
    titleAr: 'تشريح الوجه والعضلات التعبيرية والأوعية الدموية',
    titleEn: 'Facial Muscles, Neurovascular & Aesthetic Zones',
    parts: [
      {
        id: 'craniofacial_base',
        nameAr: 'الهيكل العظمي للوجه (Facial Skeleton)',
        nameEn: 'Craniofacial Structure',
        category: 'bone',
        isOuterShell: true,
        color: '#f5ebe0',
        roughness: 0.32,
        metalness: 0.02,
        clearcoat: 0.68,
        defaultOpacity: 0.88,
        geometryType: 'sphere',
        args: [1.25, 112, 112],
        position: [0, 0.1, 0],
        scale: [0.86, 1.22, 0.95],
      },
      {
        id: 'zygomatic_muscle',
        nameAr: 'العضلة الوجنية الكبرى (Zygomaticus Major)',
        nameEn: 'Zygomaticus Major Muscle',
        category: 'muscle',
        color: '#e11d48',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.86,
        organicNoise: 0.02,
        geometryType: 'capsule',
        args: [0.12, 0.95, 48, 80],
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
        args: [0.05, 1.3, 48, 80],
        position: [-0.48, -0.15, 1.02],
        rotation: [0.1, -0.2, -0.35],
      },
    ],
  },
  pulmonary_lungs: {
    titleAr: 'الرئتين والشجرة القصبية الداخلية (Bronchial Tree)',
    titleEn: 'Pulmonary Lobes & Internal Bronchial Tree',
    parts: [
      {
        id: 'right_lung',
        nameAr: 'الرئة اليمنى (Right Lung - 3 Lobes)',
        nameEn: 'Right Lung (Translucent in X-Ray)',
        category: 'lobe',
        isOuterShell: true,
        color: '#fb7185',
        roughness: 0.28,
        metalness: 0.03,
        clearcoat: 0.85,
        defaultOpacity: 0.85,
        organicNoise: 0.025,
        geometryType: 'sphere',
        args: [0.96, 112, 112],
        position: [-0.72, -0.1, 0],
        scale: [0.78, 1.38, 0.85],
      },
      {
        id: 'left_lung',
        nameAr: 'الرئة اليسرى (Left Lung - 2 Lobes)',
        nameEn: 'Left Lung (Translucent in X-Ray)',
        category: 'lobe',
        isOuterShell: true,
        color: '#f43f5e',
        roughness: 0.28,
        metalness: 0.03,
        clearcoat: 0.85,
        defaultOpacity: 0.85,
        organicNoise: 0.025,
        geometryType: 'sphere',
        args: [0.93, 112, 112],
        position: [0.72, -0.1, 0],
        scale: [0.74, 1.36, 0.84],
      },
      {
        id: 'trachea',
        nameAr: 'القصبة الهوائية والقصبات الداخلية (Trachea & Bronchi)',
        nameEn: 'Trachea & Main Bronchi',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#e2e8f0',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.9,
        geometryType: 'cylinder',
        args: [0.18, 0.2, 1.45, 72],
        position: [0, 0.82, 0.05],
      },
      {
        id: 'right_main_bronchus',
        nameAr: 'القصبة الهوائية الرئيسية اليمنى (Right Bronchus)',
        nameEn: 'Right Main Bronchus',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#bae6fd',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.9,
        geometryType: 'capsule',
        args: [0.1, 0.72, 40, 72],
        position: [-0.42, 0.08, 0.04],
        rotation: [0, 0, -0.68],
      },
      {
        id: 'left_main_bronchus',
        nameAr: 'القصبة الهوائية الرئيسية اليسرى (Left Bronchus)',
        nameEn: 'Left Main Bronchus',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#bae6fd',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.9,
        geometryType: 'capsule',
        args: [0.1, 0.72, 40, 72],
        position: [0.42, 0.08, 0.04],
        rotation: [0, 0, 0.68],
      },
    ],
  },
  orthopedic_msk: {
    titleAr: 'المفصل والعظام والأربطة والغضروف الهلالي (MSK)',
    titleEn: 'Orthopedic Joint, Meniscus & Cruciate Ligament Model',
    parts: [
      {
        id: 'femur_bone',
        nameAr: 'عظم الفخذ / الطرف العلوي للمفصل',
        nameEn: 'Proximal Bone Shaft & Condyles',
        category: 'bone',
        isOuterShell: true,
        color: '#f5ebe0',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.68,
        defaultOpacity: 0.88,
        geometryType: 'capsule',
        args: [0.38, 1.25, 64, 96],
        position: [0, 0.88, 0],
      },
      {
        id: 'tibia_bone',
        nameAr: 'عظم الساق / الطرف السفلي للمفصل',
        nameEn: 'Distal Tibial Plateau & Shaft',
        category: 'bone',
        isOuterShell: true,
        color: '#edede9',
        roughness: 0.3,
        metalness: 0.03,
        clearcoat: 0.68,
        defaultOpacity: 0.88,
        geometryType: 'capsule',
        args: [0.36, 1.25, 64, 96],
        position: [0, -0.88, 0],
      },
      {
        id: 'acl_ligament',
        nameAr: 'الرباط الصليبي الأمامي الداخلي (ACL)',
        nameEn: 'Anterior Cruciate Ligament (ACL)',
        category: 'ligament',
        isInternalStructure: true,
        color: '#38bdf8',
        roughness: 0.2,
        metalness: 0.06,
        clearcoat: 0.92,
        geometryType: 'capsule',
        args: [0.09, 0.62, 48, 80],
        position: [0, 0, 0.08],
        rotation: [0.25, 0, 0.38],
      },
    ],
  },
  surgical_visceral: {
    titleAr: 'الأعضاء البطنية والجهاز الهضمي والقنوات الصفراوية',
    titleEn: 'Visceral & Hepatobiliary Surgical Model',
    parts: [
      {
        id: 'liver_organ',
        nameAr: 'الكبد (Liver)',
        nameEn: 'Liver (Right & Left Lobes)',
        category: 'organ_part',
        isOuterShell: true,
        color: '#991b1b',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.92,
        defaultOpacity: 0.88,
        organicNoise: 0.02,
        geometryType: 'sphere',
        args: [1.05, 112, 112],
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
        organicNoise: 0.025,
        geometryType: 'sphere',
        args: [0.75, 96, 96],
        position: [0.55, 0.1, 0.15],
        scale: [0.85, 1.15, 0.78],
        rotation: [0, 0, 0.35],
      },
      {
        id: 'gallbladder',
        nameAr: 'المرارة والقناة الصفراوية الداخلية',
        nameEn: 'Gallbladder & Biliary Tract',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#16a34a',
        roughness: 0.18,
        metalness: 0.06,
        clearcoat: 0.94,
        geometryType: 'capsule',
        args: [0.16, 0.45, 48, 80],
        position: [-0.28, -0.05, 0.35],
        rotation: [0.3, 0, -0.2],
      },
    ],
  },
  ent_airway: {
    titleAr: 'الأنف والأذن والحنجرة والأحبال الصوتية الداخلية',
    titleEn: 'ENT, Vocal Cords & Inner Ear Labyrinth',
    parts: [
      {
        id: 'larynx_cartilage',
        nameAr: 'الحنجرة والغضروف الدرقي',
        nameEn: 'Larynx & Thyroid Cartilage',
        category: 'organ_part',
        isOuterShell: true,
        color: '#f472b6',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.88,
        defaultOpacity: 0.86,
        geometryType: 'cylinder',
        args: [0.42, 0.36, 0.85, 80],
        position: [0, 0.2, 0.15],
      },
      {
        id: 'tympanic_cochlea',
        nameAr: 'القوقعة والأذن الداخلية (Cochlea)',
        nameEn: 'Cochlea & Vestibular Labyrinth',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#38bdf8',
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 0.94,
        geometryType: 'torus',
        args: [0.32, 0.11, 56, 112],
        position: [-0.88, 0.72, -0.1],
      },
    ],
  },
  urology_renal: {
    titleAr: 'الكليتين وحوض الكلية الداخلي والمثانة البولية',
    titleEn: 'Renal Cortex, Internal Pelvis & Urinary Bladder',
    parts: [
      {
        id: 'right_kidney',
        nameAr: 'الكلية اليمنى (Right Kidney)',
        nameEn: 'Right Kidney',
        category: 'organ_part',
        isOuterShell: true,
        color: '#b91c1c',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.92,
        defaultOpacity: 0.86,
        geometryType: 'capsule',
        args: [0.42, 0.65, 64, 96],
        position: [-0.75, 0.45, 0],
        rotation: [0, 0, -0.15],
      },
      {
        id: 'left_kidney',
        nameAr: 'الكلية اليسرى (Left Kidney)',
        nameEn: 'Left Kidney',
        category: 'organ_part',
        isOuterShell: true,
        color: '#dc2626',
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 0.92,
        defaultOpacity: 0.86,
        geometryType: 'capsule',
        args: [0.42, 0.65, 64, 96],
        position: [0.75, 0.55, 0],
        rotation: [0, 0, 0.15],
      },
      {
        id: 'renal_pelvis_internal',
        nameAr: 'حوض الكلية الداخلي (Internal Renal Pelvis)',
        nameEn: 'Internal Renal Pelvis & Calyces',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#fde047',
        roughness: 0.2,
        metalness: 0.05,
        clearcoat: 0.92,
        geometryType: 'sphere',
        args: [0.24, 64, 64],
        position: [-0.65, 0.45, 0],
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
        args: [0.55, 96, 96],
        position: [0, -0.95, 0.2],
      },
    ],
  },
  obgyn_pelvic: {
    titleAr: 'الرحم وتجويف بطانة الرحم والمبيضين',
    titleEn: 'Uterine Wall, Endometrial Cavity & Ovaries',
    parts: [
      {
        id: 'uterus_body',
        nameAr: 'جسم الرحم (Uterine Myometrium)',
        nameEn: 'Uterine Corpus & Fundus',
        category: 'organ_part',
        isOuterShell: true,
        color: '#e11d48',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.9,
        defaultOpacity: 0.86,
        geometryType: 'sphere',
        args: [0.74, 112, 112],
        position: [0, 0.1, 0],
        scale: [0.95, 1.25, 0.72],
      },
      {
        id: 'endometrial_cavity',
        nameAr: 'تجويف بطانة الرحم الداخلي (Endometrial Cavity)',
        nameEn: 'Internal Endometrial Cavity',
        category: 'organ_part',
        isInternalStructure: true,
        color: '#fbcfe8',
        roughness: 0.2,
        metalness: 0.04,
        clearcoat: 0.92,
        geometryType: 'sphere',
        args: [0.42, 80, 80],
        position: [0, 0.14, 0],
        scale: [0.75, 1.15, 0.55],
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
        args: [0.26, 80, 80],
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
        args: [0.26, 80, 80],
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
  const meshMapRef = useRef>(new Map());
  const pinGroupRef = useRef<THREE.Group | null>(null);
  const snapshotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [selectedModel, setSelectedModel] = useState<
    Exclude<Anatomy3DModelType, 'none'>
  >(modelType === 'none' ? 'cardiac_heart' : modelType);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hiddenParts, setHiddenParts] = useState<Record<string, boolean>>({});
  const [xrayOpacity, setXrayOpacity] = useState<number>(0.88);
  const [pinMode, setPinMode] = useState(false);
  const [localPins, setLocalPins] = useState<AnatomicalPinMark[]>(pins);
  const [snapshotNotice, setSnapshotNotice] = useState(false);

  useEffect(() => {
    if (modelType && modelType !== 'none') {
      setSelectedModel(modelType);
    }
  }, [modelType]);

  const blueprint =
    MODEL_BLUEPRINTS[selectedModel] || MODEL_BLUEPRINTS.cardiac_heart;
  const isArabic = language === 'ar';

  useEffect(() => {
    setLocalPins(pins);
  }, [pins]);

  useEffect(() => {
    return () => {
      if (snapshotTimerRef.current) clearTimeout(snapshotTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b14');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 0.3, 4.3);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1.5, 2.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight('#e2e8f0', 0.85);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#38bdf8', 1.05);
    fillLight.position.set(-5, 2, 4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#2dd4bf', 1.25);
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
        -1.15,
        Math.min(1.15, rootGroupRef.current.rotation.x + dy * 0.0085)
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
        1.9,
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
      const h = container.clientHeight || 500;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (autoRotate && rootGroupRef.current) {
        rootGroupRef.current.rotation.y += 0.0022;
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

    const organicTexture = createOrganicTissueTexture();

    blueprint.parts.forEach((part) => {
      let geometry: THREE.BufferGeometry;
      switch (part.geometryType) {
        case 'capsule':
          geometry = new THREE.CapsuleGeometry(
            part.args[0],
            part.args[1],
            part.args[2] || 48,
            part.args[3] || 80
          );
          break;
        case 'torus':
          geometry = new THREE.TorusGeometry(
            part.args[0],
            part.args[1],
            part.args[2] || 56,
            part.args[3] || 140,
            part.args[4] ?? Math.PI * 2
          );
          break;
        case 'cylinder':
          geometry = new THREE.CylinderGeometry(
            part.args[0],
            part.args[1],
            part.args[2],
            part.args[3] || 72
          );
          break;
        case 'sphere':
        default:
          geometry = new THREE.SphereGeometry(
            part.args[0],
            part.args[1] || 128,
            part.args[2] || 128
          );
          break;
      }

      if (part.organicNoise) {
        applyOrganicSculpting(geometry, part.organicNoise);
      }

      const initialOpacity = part.isOuterShell
        ? xrayOpacity
        : part.defaultOpacity ?? 1;

      const material = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(part.color),
        roughness: part.roughness,
        metalness: part.metalness,
        clearcoat: part.clearcoat,
        clearcoatRoughness: 0.14,
        bumpMap: organicTexture,
        bumpScale: part.organicNoise ? 0.018 : 0.006,
        sheen: 0.35,
        sheenRoughness: 0.45,
        sheenColor: new THREE.Color('#ffffff'),
        transparent: true,
        opacity: initialOpacity,
        depthWrite: !part.isOuterShell || initialOpacity > 0.92,
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...part.position);
      if (part.rotation) mesh.rotation.set(...part.rotation);
      if (part.scale) mesh.scale.set(...part.scale);
      mesh.userData.partId = part.id;
      mesh.userData.isOuterShell = Boolean(part.isOuterShell);
      mesh.renderOrder = part.isInternalStructure ? 1 : part.isOuterShell ? 3 : 2;
      rootGroup.add(mesh);
      meshMap.set(part.id, mesh);
    });

    return () => {
      organicTexture.dispose();
    };
  }, [blueprint]);

  // تحديث شفافية الغلاف الخارجي للرؤية عبر الأعضاء (X-Ray Mode)
  useEffect(() => {
    meshMapRef.current.forEach((mesh) => {
      if (mesh.userData.isOuterShell) {
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        mat.opacity = xrayOpacity;
        mat.depthWrite = xrayOpacity > 0.92;
        mat.needsUpdate = true;
      }
    });
  }, [xrayOpacity]);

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
        mat.emissiveIntensity = 0.38;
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
        modelType: selectedModel,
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
  }, [pinMode, blueprint, selectedModel, localPins, onPinsChange]);

  const currentModelPins = useMemo(
    () => localPins.filter((p) => p.modelType === selectedModel),
    [localPins, selectedModel]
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
        emissiveIntensity: 0.6,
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
    if (cameraRef.current) cameraRef.current.position.set(0, 0.3, 4.3);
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
      modelType: selectedModel,
      imageDataUrl: dataUrl,
      pins: localPins,
      layerVisibility: hiddenParts,
      createdAt: new Date().toISOString(),
    };
    onCaptureSnapshot?.(snapshot);
    setSnapshotNotice(true);
    if (snapshotTimerRef.current) clearTimeout(snapshotTimerRef.current);
    snapshotTimerRef.current = setTimeout(() => setSnapshotNotice(false), 2500);
  };

  const selectedPart = useMemo(
    () => blueprint.parts.find((p) => p.id === selectedPartId) || null,
    [blueprint, selectedPartId]
  );

  return (
    <div className="space-y-4">
      {/* شريط اختيار العضو أو الجهاز التشريحي */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-3.5 shadow-clinical">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-teal-600" />
          <div>
            <h3 className="text-sm font-extrabold text-clinic-ink">
              {isArabic
                ? 'استوديو التشريح ثلاثي الأبعاد فائق الدقة (WebGL PBR + X-Ray)'
                : 'Ultra-HD 3D Anatomical Studio (WebGL PBR + Internal X-Ray)'}
            </h3>
            <p className="text-[11px] text-clinic-secondary">
              {isArabic
                ? 'اسحب للتدوير • استخدم شريط الشفافية للرؤية داخل الأعضاء والصمامات والتراكيب الداخلية'
                : 'Drag to orbit • Use X-Ray transparency slider to inspect internal structures'}
            </p>
          </div>
        </div>

        <select
          value={selectedModel}
          onChange={(e) => {
            setSelectedModel(
              e.target.value as Exclude<Anatomy3DModelType, 'none'>
            );
            setSelectedPartId(null);
            setHiddenParts({});
          }}
          className="logos-input min-w-[240px] text-xs font-bold"
        >
          {(
            Object.entries(MODEL_BLUEPRINTS) as [
              Exclude<Anatomy3DModelType, 'none'>,
              ModelBlueprint,
            ][]
          ).map(([key, bp]) => (
            <option key={key} value={key}>
              {isArabic ? bp.titleAr : bp.titleEn}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="relative overflow-hidden rounded-2xl border border-clinic-border bg-[#070b14] shadow-clinical lg:col-span-8">
          <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md">
              <span>{isArabic ? blueprint.titleAr : blueprint.titleEn}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPinMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold backdrop-blur-md transition ${
                  pinMode
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'border border-white/15 bg-slate-900/85 text-slate-200 hover:border-amber-400/50'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>
                  {pinMode
                    ? isArabic
                      ? 'انقر على العضو للتأشير'
                      : 'Click Organ to Pin'
                    : isArabic
                    ? 'تثبيت مؤشر 3D'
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
                className="rounded-xl border border-white/15 bg-slate-900/85 p-1.5 text-slate-200 backdrop-blur-md transition hover:border-teal-400/50"
                title={isArabic ? 'إعادة ضبط الزاوية' : 'Reset View'}
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            ref={containerRef}
            className="h-[490px] w-full cursor-grab active:cursor-grabbing"
          />

          <div className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-900/85 p-1 text-[11px] text-slate-200 backdrop-blur-md">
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
                onClick={() => setViewAngle(0, 0, 2.5)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold text-teal-300 hover:bg-white/10"
              >
                <Maximize2 className="h-3 w-3" />
                <span>{isArabic ? 'تقريب' : 'Zoom'}</span>
              </button>
            </div>

            {selectedPart && (
              <div className="rounded-xl border border-teal-500/35 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-teal-300 backdrop-blur-md">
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

        {/* لوحة التحكم بالطبقات والرؤية الداخلية عبر الأعضاء */}
        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical lg:col-span-4">
          <div className="space-y-3">
            {/* شريط التحكم بالشفافية للرؤية عبر الأعضاء (X-Ray Slider) */}
            <div className="rounded-xl border border-teal-600/30 bg-teal-600/5 p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-extrabold text-clinic-ink">
                <span className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-300">
                  <ScanEye className="h-4 w-4" />
                  <span>
                    {isArabic
                      ? 'الرؤية عبر الأعضاء (X-Ray Cutaway)'
                      : 'Through-Organ X-Ray Transparency'}
                  </span>
                </span>
                <span className="font-mono text-xs font-bold text-teal-600">
                  {Math.round(xrayOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.12}
                max={1}
                step={0.04}
                value={xrayOpacity}
                onChange={(e) => setXrayOpacity(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
              <div className="mt-1.5 flex justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => setXrayOpacity(0.24)}
                  className="flex-1 rounded-lg bg-teal-600/15 py-1 text-[11px] font-bold text-teal-700 hover:bg-teal-600/25 dark:text-teal-300"
                >
                  {isArabic ? 'رؤية داخلية (24%)' : 'Internal View (24%)'}
                </button>
                <button
                  type="button"
                  onClick={() => setXrayOpacity(1)}
                  className="flex-1 rounded-lg bg-clinic-subtle py-1 text-[11px] font-bold text-clinic-secondary hover:text-clinic-ink"
                >
                  {isArabic ? 'مظهر كامل (100%)' : 'Solid View (100%)'}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 border-b border-clinic-border pb-2 text-xs font-bold text-clinic-ink">
              <Layers className="h-4 w-4 text-teal-600" />
              <span>
                {isArabic
                  ? 'مكونات العضو والطبقات الداخلية'
                  : 'Organ Components & Internal Layers'}
              </span>
            </div>

            <div className="max-h-56 space-y-1.5 overflow-y-auto">
              {blueprint.parts.map((part) => {
                const isHidden = !!hiddenParts[part.id];
                const isSelected = selectedPartId === part.id;

                return (
                  <div
                    key={part.id}
                    onClick={() => setSelectedPartId(part.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                      isSelected
                        ? 'border-teal-600 bg-teal-600/10 font-bold text-clinic-ink'
                        : 'border-clinic-border bg-clinic-subtle/50 text-clinic-secondary hover:border-teal-600/40'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                        style={{ backgroundColor: part.color }}
                      />
                      <span className="truncate">
                        {isArabic ? part.nameAr : part.nameEn}
                      </span>
                      {part.isInternalStructure && (
                        <span className="shrink-0 rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-700 dark:text-sky-300">
                          {isArabic ? 'داخلي' : 'Internal'}
                        </span>
                      )}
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
            <div className="text-xs font-bold text-clinic-ink">
              {isArabic
                ? 'العلامات السريرية المثبتة'
                : 'Pinned Clinical Findings'}{' '}
              ({currentModelPins.length})
            </div>

            {currentModelPins.length === 0 ? (
              <p className="text-[11px] text-clinic-muted">
                {isArabic
                  ? 'فعّل "تثبيت مؤشر 3D" ثم انقر على أي جزء لتحديد موضع الإصابة.'
                  : 'Enable "Pin Finding" and click any structure to mark a lesion.'}
              </p>
            ) : (
              <div className="max-h-28 space-y-1.5 overflow-y-auto">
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
    </div>
  );
}
