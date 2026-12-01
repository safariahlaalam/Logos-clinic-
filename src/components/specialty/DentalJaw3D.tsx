'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CalendarClock,
  Check,
  Hash,
  Pill,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DentalProcedureType,
  DentalToothRecord,
  NextSessionPlan,
} from '@/types/logos';

interface DentalJaw3DProps {
  records: DentalToothRecord[];
  onChangeRecords: (next: DentalToothRecord[]) => void;
  nextSession: NextSessionPlan;
  onChangeNextSession: (next: NextSessionPlan) => void;
  accentHex?: string;
}

interface ProcedureOption {
  id: DentalProcedureType;
  labelAr: string;
  colorHex: string;
}

interface JawTransformState {
  rotX: number;
  rotY: number;
  zoom: number;
  widthScale: number;
  depthScale: number;
  jawOpening: number;
}

const DEFAULT_TRANSFORM: JawTransformState = {
  rotX: 0.18,
  rotY: 0,
  zoom: 1,
  widthScale: 1,
  depthScale: 1,
  jawOpening: 0.46,
};

const PROCEDURE_OPTIONS: ProcedureOption[] = [
  { id: 'filling', labelAr: 'حشوة تجميلية / علاجية', colorHex: '#2563EB' },
  { id: 'root_canal', labelAr: 'سحب عصب (Endo)', colorHex: '#D97706' },
  { id: 'extraction', labelAr: 'قلع سن', colorHex: '#DC2626' },
  { id: 'crown', labelAr: 'تلبيس / تاج', colorHex: '#7C3AED' },
  { id: 'implant', labelAr: 'زراعة سن', colorHex: '#0D9488' },
  { id: 'cleaning', labelAr: 'تنظيف وتجريف', colorHex: '#059669' },
  { id: 'follow_up', labelAr: 'فحص / متابعة', colorHex: '#475569' },
];

const NEXT_SESSION_CHIPS = [
  'إكمال حشوة الجذر النهائية',
  'أخذ طبعة للتلبيس / التاج',
  'تركيب التاج النهائي',
  'متابعة التئام الجرح ورفع الغرز',
  'جلسة تنظيف وتلميع ثانية',
];

// ترقيم FDI القياسي للفكين
const UPPER_RIGHT = [18, 17, 16, 15, 14, 13, 12, 11];
const UPPER_LEFT = [21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_LEFT = [31, 32, 33, 34, 35, 36, 37, 38];
const LOWER_RIGHT = [48, 47, 46, 45, 44, 43, 42, 41];

const ALL_FDI_TEETH = [
  ...UPPER_RIGHT,
  ...UPPER_LEFT,
  ...LOWER_RIGHT,
  ...LOWER_LEFT,
];

function getToothCategory(
  fdi: number
): 'incisor' | 'canine' | 'premolar' | 'molar' {
  const unit = fdi % 10;
  if (unit === 1 || unit === 2) return 'incisor';
  if (unit === 3) return 'canine';
  if (unit === 4 || unit === 5) return 'premolar';
  return 'molar';
}

function getToothArabicName(fdi: number): string {
  const quadrant = Math.floor(fdi / 10);
  const unit = fdi % 10;
  const jawLabel =
    quadrant === 1
      ? 'علوي أيمن'
      : quadrant === 2
      ? 'علوي أيسر'
      : quadrant === 3
      ? 'سفلي أيسر'
      : 'سفلي أيمن';

  const names: Record<number, string> = {
    1: 'قاطع مركزي',
    2: 'قاطع جانبي',
    3: 'ناب',
    4: 'ضاحك أول',
    5: 'ضاحك ثانٍ',
    6: 'رحى أولى',
    7: 'رحى ثانية',
    8: 'ضرس العقل',
  };

  return `${names[unit] || 'سن'} (${jawLabel})`;
}

export default function DentalJaw3D({
  records,
  onChangeRecords,
  nextSession,
  onChangeNextSession,
  accentHex = '#0F766E',
}: DentalJaw3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const toothMeshesRef = useRef>(new Map());
  const jawTransformRef = useRef<JawTransformState>({ ...DEFAULT_TRANSFORM });

  const [selectedFdi, setSelectedFdi] = useState<number | null>(null);
  const [hoveredFdi, setHoveredFdi] = useState<number | null>(null);
  const [fdiSearchInput, setFdiSearchInput] = useState<string>('');
  const [toothNoteInput, setToothNoteInput] = useState<string>('');
  const [webglSupported, setWebglSupported] = useState<boolean>(true);
  const [fdiInputError, setFdiInputError] = useState<string | null>(null);

  // أشرطة التحكم بأبعاد الفك والتكبير
  const [showDimensionControls, setShowDimensionControls] =
    useState<boolean>(true);
  const [zoomLevel, setZoomLevel] = useState<number>(DEFAULT_TRANSFORM.zoom);
  const [jawWidth, setJawWidth] = useState<number>(
    DEFAULT_TRANSFORM.widthScale
  );
  const [jawDepth, setJawDepth] = useState<number>(
    DEFAULT_TRANSFORM.depthScale
  );
  const [jawOpening, setJawOpening] = useState<number>(
    DEFAULT_TRANSFORM.jawOpening
  );

  const selectedRecord = useMemo(
    () => records.find((r) => r.fdiNumber === selectedFdi),
    [records, selectedFdi]
  );

  // مزامنة أشرطة الأبعاد والتكبير مع مرجع المشهد ثلاثي الأبعاد
  useEffect(() => {
    jawTransformRef.current.zoom = zoomLevel;
    jawTransformRef.current.widthScale = jawWidth;
    jawTransformRef.current.depthScale = jawDepth;
    jawTransformRef.current.jawOpening = jawOpening;
  }, [zoomLevel, jawWidth, jawDepth, jawOpening]);

  // تحديث ملاحظة السن عند تغيير السن المحدد
  useEffect(() => {
    if (selectedFdi !== null) {
      const existing = records.find((r) => r.fdiNumber === selectedFdi);
      setToothNoteInput(existing?.notes || '');
      setFdiSearchInput(String(selectedFdi));
      setFdiInputError(null);
    }
  }, [selectedFdi, records]);

  // بناء وتحديث المشهد ثلاثي الأبعاد
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglSupported(false);
      return;
    }

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 290;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.15, 8.6);

    // إضاءة سريرية متوازنة
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 7, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.6);
    rimLight.position.set(-5, -4, 4);
    scene.add(rimLight);

    const jawGroup = new THREE.Group();
    scene.add(jawGroup);

    // مجموعتان مستقلتان للفك العلوي والسفلي لدعم التحكم بفتحة الفك
    const upperArchGroup = new THREE.Group();
    const lowerArchGroup = new THREE.Group();
    upperArchGroup.position.y = jawTransformRef.current.jawOpening;
    lowerArchGroup.position.y = -jawTransformRef.current.jawOpening;
    jawGroup.add(upperArchGroup);
    jawGroup.add(lowerArchGroup);

    // قوس اللثة العلوي والسفلي (Gingiva Arches)
    const gumMaterial = new THREE.MeshStandardMaterial({
      color: 0xe2a8a8,
      roughness: 0.62,
      metalness: 0.04,
      transparent: true,
      opacity: 0.78,
    });

    const upperGumGeo = new THREE.TorusGeometry(
      2.15,
      0.22,
      14,
      52,
      Math.PI * 0.92
    );
    const upperGum = new THREE.Mesh(upperGumGeo, gumMaterial);
    upperGum.rotation.x = Math.PI / 2;
    upperGum.rotation.z = Math.PI * 0.04;
    upperGum.position.set(0, 0.32, -0.2);
    upperArchGroup.add(upperGum);

    const lowerGumGeo = new THREE.TorusGeometry(
      2.05,
      0.21,
      14,
      52,
      Math.PI * 0.92
    );
    const lowerGum = new THREE.Mesh(lowerGumGeo, gumMaterial);
    lowerGum.rotation.x = Math.PI / 2;
    lowerGum.rotation.z = Math.PI * 0.04;
    lowerGum.position.set(0, -0.32, -0.25);
    lowerArchGroup.add(lowerGum);

    const meshMap = new Map<number, THREE.Mesh>();
    const geometriesToDispose: THREE.BufferGeometry[] = [
      upperGumGeo,
      lowerGumGeo,
    ];
    const materialsToDispose: THREE.Material[] = [gumMaterial];

    // توزيع الأسنان الـ 32 على القوسين العلوي والسفلي بدقة تشريحية
    const placeArchTeeth = (teethOrder: number[], isUpper: boolean) => {
      const targetGroup = isUpper ? upperArchGroup : lowerArchGroup;
      const total = teethOrder.length;
      teethOrder.forEach((fdi, index) => {
        const t = index / (total - 1);
        const angle = (t - 0.5) * Math.PI * 0.88;
        const radiusX = isUpper ? 2.15 : 2.04;
        const radiusZ = isUpper ? 2.05 : 1.95;

        const x = Math.sin(angle) * radiusX;
        const z = Math.cos(angle) * radiusZ - 0.25;

        const kind = getToothCategory(fdi);
        let geo: THREE.BufferGeometry;
        if (kind === 'incisor') {
          geo = new THREE.BoxGeometry(0.24, 0.44, 0.16);
        } else if (kind === 'canine') {
          geo = new THREE.CylinderGeometry(0.11, 0.16, 0.48, 10);
        } else if (kind === 'premolar') {
          geo = new THREE.CylinderGeometry(0.17, 0.16, 0.42, 12);
        } else {
          geo = new THREE.BoxGeometry(0.32, 0.4, 0.28);
        }
        geometriesToDispose.push(geo);

        const mat = new THREE.MeshStandardMaterial({
          color: 0xfafaf9,
          roughness: 0.26,
          metalness: 0.06,
          transparent: true,
          opacity: 1,
        });
        materialsToDispose.push(mat);

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, 0, z);
        mesh.rotation.y = angle;
        mesh.userData = { fdi };
        targetGroup.add(mesh);
        meshMap.set(fdi, mesh);
      });
    };

    placeArchTeeth([...UPPER_RIGHT, ...UPPER_LEFT], true);
    placeArchTeeth([...LOWER_RIGHT, ...LOWER_LEFT], false);
    toothMeshesRef.current = meshMap;

    // التفاعل بالماوس واللمس (تدوير + تمرير + نقر لاختيار السن + تكبير بالعجلة)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let movedDistance = 0;
    let prevX = 0;
    let prevY = 0;

    const getIntersectedFdi = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const meshes = Array.from(meshMap.values());
      const intersects = raycaster.intersectObjects(meshes, false);
      if (intersects.length > 0) {
        const hitFdi = intersects[0].object.userData?.fdi;
        return typeof hitFdi === 'number' ? hitFdi : null;
      }
      return null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      movedDistance = 0;
      prevX = ev.clientX;
      prevY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (isDragging) {
        const dx = ev.clientX - prevX;
        const dy = ev.clientY - prevY;
        movedDistance += Math.abs(dx) + Math.abs(dy);
        prevX = ev.clientX;
        prevY = ev.clientY;

        jawTransformRef.current.rotY = Math.max(
          -1.35,
          Math.min(1.35, jawTransformRef.current.rotY + dx * 0.008)
        );
        jawTransformRef.current.rotX = Math.max(
          -0.85,
          Math.min(0.85, jawTransformRef.current.rotX + dy * 0.008)
        );
        return;
      }

      // معاينة السن عند التمرير داخل حدود العرض فقط
      const rect = renderer.domElement.getBoundingClientRect();
      if (
        ev.clientX >= rect.left &&
        ev.clientX <= rect.right &&
        ev.clientY >= rect.top &&
        ev.clientY <= rect.bottom
      ) {
        const hit = getIntersectedFdi(ev.clientX, ev.clientY);
        setHoveredFdi((prev) => (prev === hit ? prev : hit));
      } else {
        setHoveredFdi((prev) => (prev === null ? prev : null));
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      if (movedDistance < 6) {
        const clickedFdi = getIntersectedFdi(ev.clientX, ev.clientY);
        if (clickedFdi !== null) {
          setSelectedFdi(clickedFdi);
        }
      }
    };

    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const delta = ev.deltaY > 0 ? -0.08 : 0.08;
      setZoomLevel((prev) => {
        const next = Number(Math.max(0.65, Math.min(1.8, prev + delta)).toFixed(2));
        jawTransformRef.current.zoom = next;
        return next;
      });
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', onPointerDown);
    domElem.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 290;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let animFrameId = 0;
    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const target = jawTransformRef.current;

      jawGroup.rotation.y += (target.rotY - jawGroup.rotation.y) * 0.14;
      jawGroup.rotation.x += (target.rotX - jawGroup.rotation.x) * 0.14;

      // تطبيق أبعاد الفك بسلاسة
      jawGroup.scale.x += (target.widthScale - jawGroup.scale.x) * 0.14;
      jawGroup.scale.z += (target.depthScale - jawGroup.scale.z) * 0.14;

      // تطبيق فتحة الفك بين القوس العلوي والسفلي
      upperArchGroup.position.y +=
        (target.jawOpening - upperArchGroup.position.y) * 0.14;
      lowerArchGroup.position.y +=
        (-target.jawOpening - lowerArchGroup.position.y) * 0.14;

      // تطبيق التكبير عبر بعد الكاميرا
      const targetCamZ = 8.6 / target.zoom;
      camera.position.z += (targetCamZ - camera.position.z) * 0.14;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      domElem.removeEventListener('pointerdown', onPointerDown);
      domElem.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, []);

  // تحديث ألوان وحجم وشفافية الأسنان في الـ 3D عند اختيار سن أو تسجيل إجراء
  useEffect(() => {
    toothMeshesRef.current.forEach((mesh, fdi) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const rec = records.find((r) => r.fdiNumber === fdi);
      const isSelected = selectedFdi === fdi;
      const isHovered = hoveredFdi === fdi;

      if (isSelected) {
        mat.color.set(accentHex);
        mat.emissive.set(accentHex);
        mat.emissiveIntensity = 0.35;
        mat.opacity = 1;
        mesh.scale.set(1.22, 1.22, 1.22);
      } else if (rec) {
        const procOpt = PROCEDURE_OPTIONS.find((p) => p.id === rec.procedure);
        mat.color.set(procOpt?.colorHex || '#2563EB');
        mat.emissive.set(isHovered ? '#334155' : '#000000');
        mat.emissiveIntensity = isHovered ? 0.2 : 0;
        mat.opacity = rec.procedure === 'extraction' ? 0.42 : 1;
        mesh.scale.set(1.07, 1.07, 1.07);
      } else {
        mat.color.set(isHovered ? '#E2E8F0' : '#FAFAF9');
        mat.emissive.set(isHovered ? accentHex : '#000000');
        mat.emissiveIntensity = isHovered ? 0.16 : 0;
        mat.opacity = 1;
        mesh.scale.set(isHovered ? 1.08 : 1, isHovered ? 1.08 : 1, isHovered ? 1.08 : 1);
      }
    });
  }, [records, selectedFdi, hoveredFdi, accentHex]);

  const handleResetViewAndDimensions = () => {
    jawTransformRef.current = { ...DEFAULT_TRANSFORM };
    setZoomLevel(DEFAULT_TRANSFORM.zoom);
    setJawWidth(DEFAULT_TRANSFORM.widthScale);
    setJawDepth(DEFAULT_TRANSFORM.depthScale);
    setJawOpening(DEFAULT_TRANSFORM.jawOpening);
  };

  // البحث المباشر بكتابة رقم السن FDI
  const handleFdiInputChange = (val: string) => {
    setFdiSearchInput(val);
    const cleaned = val.replace(/\D/g, '');
    if (!cleaned) {
      setFdiInputError(null);
      return;
    }
    const num = Number(cleaned);
    if (ALL_FDI_TEETH.includes(num)) {
      setSelectedFdi(num);
      setFdiInputError(null);
    } else if (cleaned.length >= 2) {
      setFdiInputError(
        'رقم السن غير صحيح (استخدم ترقيم FDI مثل 11-18، 21-28، 31-38، 41-48)'
      );
    }
  };

  // تطبيق إجراء على السن المحدد
  const handleSelectProcedure = (proc: ProcedureOption) => {
    if (selectedFdi === null) return;
    const filtered = records.filter((r) => r.fdiNumber !== selectedFdi);
    const nextRecord: DentalToothRecord = {
      fdiNumber: selectedFdi,
      procedure: proc.id,
      procedureLabelAr: proc.labelAr,
      notes: toothNoteInput.trim() || undefined,
    };
    onChangeRecords([...filtered, nextRecord]);
  };

  const handleSaveToothNote = (noteText: string) => {
    setToothNoteInput(noteText);
    if (selectedFdi === null) return;
    const existing = records.find((r) => r.fdiNumber === selectedFdi);
    if (!existing) return;
    onChangeRecords(
      records.map((r) =>
        r.fdiNumber === selectedFdi
          ? { ...r, notes: noteText.trim() || undefined }
          : r
      )
    );
  };

  const handleRemoveToothRecord = (fdi: number) => {
    onChangeRecords(records.filter((r) => r.fdiNumber !== fdi));
    if (selectedFdi === fdi) {
      setSelectedFdi(null);
      setFdiSearchInput('');
    }
  };

  const renderQuickToothRow = (teeth: number[]) => (
    <div className="grid grid-cols-8 gap-1 sm:grid-cols-[repeat(16,minmax(0,1fr))]">
      {teeth.map((fdi) => {
        const rec = records.find((r) => r.fdiNumber === fdi);
        const procColor = rec
          ? PROCEDURE_OPTIONS.find((p) => p.id === rec.procedure)?.colorHex
          : undefined;
        const isSelected = selectedFdi === fdi;

        return (
          <button
            key={fdi}
            type="button"
            onClick={() => setSelectedFdi(fdi)}
            title={`${fdi} - ${getToothArabicName(fdi)}`}
            className={`rounded-md py-1.5 text-[10px] font-bold transition ${
              isSelected
                ? 'text-white ring-2 ring-zinc-900/20 shadow-xs'
                : rec
                ? 'text-white shadow-xs'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
            style={
              isSelected
                ? { backgroundColor: accentHex }
                : procColor
                ? { backgroundColor: procColor }
                : undefined
            }
          >
            {fdi}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* ===================================================================== */}
      {/* 1. بطاقة المجسم ثلاثي الأبعاد للفك + تحديد السن برقم FDI             */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-900">
              مخطط الأسنان ثلاثي الأبعاد (FDI 3D Jaw)
            </h3>
            <p className="text-xs text-zinc-500">
              انقر مباشرة على السن في المجسم أو اكتب رقمه لتحديده وضبط أبعاد الفك
            </p>
          </div>

          {/* خانة كتابة رقم السن FDI + أزرار الأبعاد وإعادة الضبط */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Hash className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={fdiSearchInput}
                onChange={(e) => handleFdiInputChange(e.target.value)}
                placeholder="رقم السن (مثل 16)"
                className="w-40 rounded-xl border border-zinc-200 py-2 pr-8 pl-3 text-xs font-bold text-zinc-900 transition"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowDimensionControls((prev) => !prev)}
              title="أشرطة التحكم بأبعاد الفك والتكبير"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                showDimensionControls
                  ? 'border-transparent text-white shadow-xs'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
              }`}
              style={
                showDimensionControls
                  ? { backgroundColor: accentHex }
                  : undefined
              }
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">الأبعاد</span>
            </button>

            <button
              type="button"
              onClick={handleResetViewAndDimensions}
              title="إعادة ضبط الزاوية والأبعاد والتكبير"
              className="rounded-xl border border-zinc-200 bg-white p-2 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {fdiInputError && (
          <p className="mb-3 text-xs font-semibold text-rose-600">
            {fdiInputError}
          </p>
        )}

        {/* مساحة العرض ثلاثية الأبعاد + أزرار زوايا الرؤية والتكبير السريع */}
        <div className="relative overflow-hidden rounded-xl border border-zinc-200/80 bg-gradient-to-b from-slate-50 to-slate-100/80">
          {webglSupported ? (
            <div
              ref={mountRef}
              className="h-64 w-full cursor-grab active:cursor-grabbing sm:h-72"
            />
          ) : (
            <div className="flex h-48 items-center justify-center p-4 text-xs text-zinc-500">
              اختر رقم السن من شريط الترقيم أدناه
            </div>
          )}

          {/* مؤشر السن الممرر عليه بالماوس */}
          {hoveredFdi !== null && (
            <div className="pointer-events-none absolute top-3 left-3 rounded-lg bg-zinc-900/85 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs backdrop-blur-xs">
              #{hoveredFdi} — {getToothArabicName(hoveredFdi)}
            </div>
          )}

          <div className="pointer-events-none absolute top-3 right-3 rounded-lg bg-white/85 px-2.5 py-1 text-[10px] font-semibold text-zinc-600 backdrop-blur-xs">
            اسحب للتدوير • العجلة للتكبير • انقر لتحديد السن
          </div>

          {/* أزرار زوايا الكاميرا السريعة */}
          <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-xl border border-zinc-200/80 bg-white/90 p-1 backdrop-blur-xs">
            <button
              type="button"
              onClick={() => {
                jawTransformRef.current.rotX = 0.18;
                jawTransformRef.current.rotY = 0;
              }}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
            >
              أمامي
            </button>
            <button
              type="button"
              onClick={() => {
                jawTransformRef.current.rotX = 0.7;
                jawTransformRef.current.rotY = 0;
              }}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
            >
              الفك العلوي
            </button>
            <button
              type="button"
              onClick={() => {
                jawTransformRef.current.rotX = -0.7;
                jawTransformRef.current.rotY = 0;
              }}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
            >
              الفك السفلي
            </button>
          </div>

          {/* أزرار التكبير والتصغير السريع */}
          <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-xl border border-zinc-200/80 bg-white/90 p-1 backdrop-blur-xs">
            <button
              type="button"
              onClick={() =>
                setZoomLevel((z) => Number(Math.max(0.65, z - 0.15).toFixed(2)))
              }
              title="تصغير"
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-10 text-center text-[10px] font-bold text-zinc-600">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoomLevel((z) => Number(Math.min(1.8, z + 0.15).toFixed(2)))
              }
              title="تكبير"
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* أشرطة التحكم بأبعاد الفك والتكبير */}
        {showDimensionControls && (
          <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-zinc-200/80 bg-slate-50/80 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                <span>التكبير (Zoom)</span>
                <span className="text-zinc-500">{Math.round(zoomLevel * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1.8}
                step={0.05}
                value={zoomLevel}
                onChange={(e) => setZoomLevel(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-teal-700"
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                <span>فتحة الفك (Opening)</span>
                <span className="text-zinc-500">
                  {Math.round(((jawOpening - 0.25) / 0.7) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={0.95}
                step={0.02}
                value={jawOpening}
                onChange={(e) => setJawOpening(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-teal-700"
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                <span>عرض القوس (Width)</span>
                <span className="text-zinc-500">{Math.round(jawWidth * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.02}
                value={jawWidth}
                onChange={(e) => setJawWidth(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-teal-700"
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                <span>عمق الفك (Depth)</span>
                <span className="text-zinc-500">{Math.round(jawDepth * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.02}
                value={jawDepth}
                onChange={(e) => setJawDepth(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-teal-700"
              />
            </label>
          </div>
        )}

        {/* شريط اختيار سريع للأسنان (متجاوب 8 أعمدة على الموبايل و16 عموداً على الشاشات الأكبر) */}
        <div className="mt-3 space-y-1.5" dir="ltr">
          <div className="flex items-center justify-between px-0.5 text-[10px] font-semibold text-zinc-400">
            <span>Right (18–11 / 48–41)</span>
            <span>Left (21–28 / 31–38)</span>
          </div>
          {renderQuickToothRow([...UPPER_RIGHT, ...UPPER_LEFT])}
          {renderQuickToothRow([...LOWER_RIGHT, ...LOWER_LEFT])}
        </div>

        {/* =================================================================== */}
        {/* 2. قائمة الإجراءات السريعة للسن المحدد (Action Panel)              */}
        {/* =================================================================== */}
        {selectedFdi !== null && (
          <div className="mt-4 rounded-xl border border-zinc-300 bg-slate-50/90 p-4 transition-all">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="rounded-lg px-2.5 py-1 text-xs font-extrabold text-white"
                  style={{ backgroundColor: accentHex }}
                >
                  السن #{selectedFdi}
                </span>
                <span className="text-xs font-bold text-zinc-800">
                  {getToothArabicName(selectedFdi)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedFdi(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PROCEDURE_OPTIONS.map((proc) => {
                const isActive = selectedRecord?.procedure === proc.id;
                return (
                  <button
                    key={proc.id}
                    type="button"
                    onClick={() => handleSelectProcedure(proc)}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      isActive
                        ? 'border-transparent text-white shadow-xs'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                    style={
                      isActive ? { backgroundColor: proc.colorHex } : undefined
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: isActive ? '#FFFFFF' : proc.colorHex,
                      }}
                    />
                    <span>{proc.labelAr}</span>
                    {isActive && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                value={toothNoteInput}
                onChange={(e) => handleSaveToothNote(e.target.value)}
                placeholder="ملاحظة مختصرة لهذا السن (مثال: قناة أنسية، حشوة عميقة)..."
                className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs"
              />
              {selectedRecord && (
                <button
                  type="button"
                  onClick={() => handleRemoveToothRecord(selectedFdi)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>إزالة</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* ملخص الأسنان المعالجة في هذه الجلسة */}
        {records.length > 0 && (
          <div className="mt-4 border-t border-zinc-200/80 pt-3">
            <p className="mb-2 text-[11px] font-bold text-zinc-500">
              الأسنان المحددة في خطة العلاج ({records.length}):
            </p>
            <div className="flex flex-wrap gap-2">
              {records.map((rec) => {
                const procOpt = PROCEDURE_OPTIONS.find(
                  (p) => p.id === rec.procedure
                );
                return (
                  <div
                    key={rec.fdiNumber}
                    onClick={() => setSelectedFdi(rec.fdiNumber)}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs transition hover:border-zinc-400"
                  >
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[11px] font-extrabold text-white"
                      style={{
                        backgroundColor: procOpt?.colorHex || accentHex,
                      }}
                    >
                      #{rec.fdiNumber}
                    </span>
                    <span className="font-bold text-zinc-800">
                      {rec.procedureLabelAr}
                    </span>
                    {rec.notes && (
                      <span className="text-zinc-500">({rec.notes})</span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveToothRecord(rec.fdiNumber);
                      }}
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 3. خطة الجلسة الثانية + هل تحتاج أدوية أم لا؟                        */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4" style={{ color: accentHex }} />
            <h3 className="text-sm font-extrabold text-zinc-900">
              خطة الجلسة الثانية
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* موعد الجلسة القادمة بالأيام */}
            <div className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1">
              <span className="text-[11px] font-semibold text-zinc-600">
                بعد (يوم):
              </span>
              <input
                type="number"
                min={1}
                max={180}
                value={nextSession.suggestedDays ?? ''}
                onChange={(e) =>
                  onChangeNextSession({
                    ...nextSession,
                    suggestedDays: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  })
                }
                placeholder="7"
                className="w-14 rounded-lg border border-zinc-200 px-2 py-0.5 text-center text-xs font-bold"
              />
            </div>

            {/* زر تبديل: هل الجلسة الثانية تحتاج أدوية؟ */}
            <div className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-1">
              <span className="px-2 text-[11px] font-semibold text-zinc-600">
                أدوية للجلسة القادمة:
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeNextSession({ ...nextSession, needsMedication: false })
                }
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  !nextSession.needsMedication
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                لا تحتاج
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeNextSession({ ...nextSession, needsMedication: true })
                }
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  nextSession.needsMedication
                    ? 'text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
                style={
                  nextSession.needsMedication
                    ? { backgroundColor: accentHex }
                    : undefined
                }
              >
                <Pill className="h-3 w-3" />
                <span>تحتاج أدوية</span>
              </button>
            </div>
          </div>
        </div>

        {/* أزرار سريعة لإجراءات الجلسة الثانية */}
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {NEXT_SESSION_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() =>
                onChangeNextSession({
                  ...nextSession,
                  procedureSummary: nextSession.procedureSummary
                    ? `${nextSession.procedureSummary} • ${chip}`
                    : chip,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition hover:border-zinc-400"
            >
              <Sparkles className="h-3 w-3 text-zinc-400" />
              <span>{chip}</span>
            </button>
          ))}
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
          placeholder="تفاصيل الإجراء المطلوب في الجلسة الثانية..."
          className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs font-medium"
        />

        {nextSession.needsMedication && (
          <div className="mt-3">
            <input
              type="text"
              value={nextSession.medicationNotes || ''}
              onChange={(e) =>
                onChangeNextSession({
                  ...nextSession,
                  medicationNotes: e.target.value,
                })
              }
              placeholder="حدد الأدوية أو التحضير الدوائي المطلوب قبل/بعد الجلسة الثانية..."
              className="w-full rounded-xl border border-amber-300 px-3.5 py-2 text-xs font-medium"
            />
          </div>
        )}
      </div>
    </div>
  );
}
