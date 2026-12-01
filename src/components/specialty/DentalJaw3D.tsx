'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CalendarClock,
  Check,
  Hash,
  Pill,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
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

function getToothCategory(fdi: number): 'incisor' | 'canine' | 'premolar' | 'molar' {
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
  accentHex = '#1D6F63',
}: DentalJaw3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const toothMeshesRef = useRef>(new Map());
  const cameraPresetRef = useRef<{ rotX: number; rotY: number }>({
    rotX: 0.18,
    rotY: 0,
  });

  const [selectedFdi, setSelectedFdi] = useState<number | null>(null);
  const [fdiSearchInput, setFdiSearchInput] = useState<string>('');
  const [toothNoteInput, setToothNoteInput] = useState<string>('');
  const [webglSupported, setWebglSupported] = useState<boolean>(true);
  const [fdiInputError, setFdiInputError] = useState<string | null>(null);

  const selectedRecord = useMemo(
    () => records.find((r) => r.fdiNumber === selectedFdi),
    [records, selectedFdi]
  );

  // تحديث ملاحظة السن عند تغيير السن المحدد
  useEffect(() => {
    if (selectedFdi !== null) {
      const existing = records.find((r) => r.fdiNumber === selectedFdi);
      setToothNoteInput(existing?.notes || '');
      setFdiSearchInput(String(selectedFdi));
      setFdiInputError(null);
    }
  }, [selectedFdi, records]);

  // بناء وتحديث المشهد ثلاثي الأبعاد الخفيف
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
    const height = container.clientHeight || 280;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 8.6);

    // إضاءة سريرية نظيفة وهادئة
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
    keyLight.position.set(4, 7, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    rimLight.position.set(-5, -4, 4);
    scene.add(rimLight);

    const jawGroup = new THREE.Group();
    scene.add(jawGroup);

    // قوس اللثة العلوي والسفلي (Gingiva Arches) بتصميم هندسي هادئ
    const gumMaterial = new THREE.MeshStandardMaterial({
      color: 0xe2a8a8,
      roughness: 0.65,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
    });

    const upperGumGeo = new THREE.TorusGeometry(2.15, 0.22, 12, 48, Math.PI * 0.92);
    const upperGum = new THREE.Mesh(upperGumGeo, gumMaterial);
    upperGum.rotation.x = Math.PI / 2;
    upperGum.rotation.z = Math.PI * 0.04;
    upperGum.position.set(0, 0.78, -0.2);
    jawGroup.add(upperGum);

    const lowerGumGeo = new THREE.TorusGeometry(2.05, 0.21, 12, 48, Math.PI * 0.92);
    const lowerGum = new THREE.Mesh(lowerGumGeo, gumMaterial);
    lowerGum.rotation.x = Math.PI / 2;
    lowerGum.rotation.z = Math.PI * 0.04;
    lowerGum.position.set(0, -0.78, -0.25);
    jawGroup.add(lowerGum);

    const meshMap = new Map<number, THREE.Mesh>();
    const geometriesToDispose: THREE.BufferGeometry[] = [upperGumGeo, lowerGumGeo];
    const materialsToDispose: THREE.Material[] = [gumMaterial];

    // توزيع الأسنان الـ 32 على القوسين العلوي والسفلي بدقة تشريحية
    const placeArchTeeth = (teethOrder: number[], isUpper: boolean) => {
      const total = teethOrder.length; // 16 سن في كل فك
      teethOrder.forEach((fdi, index) => {
        // توزيع الزاوية على قوس الفك
        const t = index / (total - 1); // من 0 (يمين) إلى 1 (يسار)
        const angle = (t - 0.5) * Math.PI * 0.88;
        const radiusX = isUpper ? 2.15 : 2.04;
        const radiusZ = isUpper ? 2.05 : 1.95;

        const x = Math.sin(angle) * radiusX;
        const z = Math.cos(angle) * radiusZ - 0.25;
        const y = isUpper ? 0.46 : -0.46;

        const kind = getToothCategory(fdi);
        let geo: THREE.BufferGeometry;
        if (kind === 'incisor') {
          geo = new THREE.BoxGeometry(0.24, 0.44, 0.16);
        } else if (kind === 'canine') {
          geo = new THREE.CylinderGeometry(0.11, 0.16, 0.48, 8);
        } else if (kind === 'premolar') {
          geo = new THREE.CylinderGeometry(0.17, 0.16, 0.42, 10);
        } else {
          geo = new THREE.BoxGeometry(0.32, 0.4, 0.28);
        }
        geometriesToDispose.push(geo);

        const mat = new THREE.MeshStandardMaterial({
          color: 0xfafaf9,
          roughness: 0.28,
          metalness: 0.06,
        });
        materialsToDispose.push(mat);

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        mesh.rotation.y = angle;
        mesh.userData = { fdi };
        jawGroup.add(mesh);
        meshMap.set(fdi, mesh);
      });
    };

    placeArchTeeth([...UPPER_RIGHT, ...UPPER_LEFT], true);
    placeArchTeeth([...LOWER_RIGHT, ...LOWER_LEFT], false);
    toothMeshesRef.current = meshMap;

    // التفاعل بالماوس واللمس (تدوير + نقر لاختيار السن)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let movedDistance = 0;
    let prevX = 0;
    let prevY = 0;

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      movedDistance = 0;
      prevX = ev.clientX;
      prevY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!isDragging) return;
      const dx = ev.clientX - prevX;
      const dy = ev.clientY - prevY;
      movedDistance += Math.abs(dx) + Math.abs(dy);
      prevX = ev.clientX;
      prevY = ev.clientY;

      cameraPresetRef.current.rotY = Math.max(
        -1.2,
        Math.min(1.2, cameraPresetRef.current.rotY + dx * 0.008)
      );
      cameraPresetRef.current.rotX = Math.max(
        -0.75,
        Math.min(0.75, cameraPresetRef.current.rotX + dy * 0.008)
      );
    };

    const onPointerUp = (ev: PointerEvent) => {
      isDragging = false;
      // إذا كانت نقرة ثابتة وليست سحباً لتدوير الفك -> حدد السن
      if (movedDistance < 6) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);

        const meshes = Array.from(meshMap.values());
        const intersects = raycaster.intersectObjects(meshes, false);
        if (intersects.length > 0) {
          const clickedFdi = intersects[0].object.userData?.fdi;
          if (typeof clickedFdi === 'number') {
            setSelectedFdi(clickedFdi);
          }
        }
      }
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // تحديث قياس الحاوية تلقائياً
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let animFrameId = 0;
    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      jawGroup.rotation.y += (cameraPresetRef.current.rotY - jawGroup.rotation.y) * 0.14;
      jawGroup.rotation.x += (cameraPresetRef.current.rotX - jawGroup.rotation.x) * 0.14;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      domElem.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, []);

  // تحديث ألوان وحجم الأسنان في الـ 3D عند اختيار سن أو تسجيل إجراء عليه
  useEffect(() => {
    toothMeshesRef.current.forEach((mesh, fdi) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const rec = records.find((r) => r.fdiNumber === fdi);
      const isSelected = selectedFdi === fdi;

      if (isSelected) {
        mat.color.set(accentHex);
        mat.emissive.set(accentHex);
        mat.emissiveIntensity = 0.35;
        mesh.scale.set(1.22, 1.22, 1.22);
      } else if (rec) {
        const procOpt = PROCEDURE_OPTIONS.find((p) => p.id === rec.procedure);
        mat.color.set(procOpt?.colorHex || '#2563EB');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
        mesh.scale.set(1.06, 1.06, 1.06);
      } else {
        mat.color.set('#FAFAF9');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
        mesh.scale.set(1, 1, 1);
      }
    });
  }, [records, selectedFdi, accentHex]);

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
      setFdiInputError('رقم السن غير صحيح (استخدم ترقيم FDI مثل 11-18، 21-28، 31-38، 41-48)');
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
        r.fdiNumber === selectedFdi ? { ...r, notes: noteText.trim() || undefined } : r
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

  return (
    <div className="space-y-5">
      {/* ===================================================================== */}
      {/* 1. بطاقة المجسم ثلاثي الأبعاد للفك + تحديد السن برقم FDI             */}
      {/* ===================================================================== */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
              مخطط الأسنان ثلاثي الأبعاد (FDI 3D Jaw)
            </h3>
            <p className="text-xs text-zinc-500">
              انقر مباشرة على السن في المجسم أو اكتب رقمه في الخانة المجاورة لتحديده
            </p>
          </div>

          {/* خانة كتابة رقم السن FDI للتحديد التلقائي */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Hash className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={fdiSearchInput}
                onChange={(e) => handleFdiInputChange(e.target.value)}
                placeholder="رقم السن (مثل 16)"
                className="w-40 rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-8 pl-3 text-xs font-bold text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                cameraPresetRef.current = { rotX: 0.18, rotY: 0 };
              }}
              title="إعادة ضبط زاوية الفك"
              className="rounded-xl border border-zinc-200 p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {fdiInputError && (
          <p className="mb-3 text-xs font-semibold text-rose-600">{fdiInputError}</p>
        )}

        {/* مساحة العرض ثلاثية الأبعاد + أزرار زوايا الرؤية */}
        <div className="relative overflow-hidden rounded-xl border border-zinc-200/80 bg-gradient-to-b from-zinc-50 to-zinc-100/70 dark:border-zinc-800 dark:from-zinc-950 dark:to-zinc-900">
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

          {/* أزرار زوايا الكاميرا السريعة */}
          <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-xl border border-zinc-200/80 bg-white/90 p-1 backdrop-blur-xs dark:border-zinc-700 dark:bg-zinc-900/90">
            <button
              type="button"
              onClick={() => (cameraPresetRef.current = { rotX: 0.18, rotY: 0 })}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              أمامي
            </button>
            <button
              type="button"
              onClick={() => (cameraPresetRef.current = { rotX: 0.65, rotY: 0 })}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              الفك العلوي
            </button>
            <button
              type="button"
              onClick={() => (cameraPresetRef.current = { rotX: -0.65, rotY: 0 })}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              الفك السفلي
            </button>
          </div>

          <div className="pointer-events-none absolute top-3 right-3 rounded-lg bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-zinc-500 backdrop-blur-xs dark:bg-zinc-900/80">
            اسحب للتدوير • انقر على السن للتحديد
          </div>
        </div>

        {/* شريط اختيار سريع للأسنان (للوصول الفوري بلمسة واحدة على الأجهزة اللوحية) */}
        <div className="mt-3 space-y-1.5" dir="ltr">
          <div className="grid grid-cols-16 gap-1">
            {[...UPPER_RIGHT, ...UPPER_LEFT].map((fdi) => {
              const rec = records.find((r) => r.fdiNumber === fdi);
              const isSelected = selectedFdi === fdi;
              return (
                <button
                  key={fdi}
                  type="button"
                  onClick={() => setSelectedFdi(fdi)}
                  className={`rounded-md py-1 text-[10px] font-bold transition ${
                    isSelected
                      ? 'text-white shadow-xs'
                      : rec
                      ? 'bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
                  }`}
                  style={isSelected ? { backgroundColor: accentHex } : undefined}
                >
                  {fdi}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-16 gap-1">
            {[...LOWER_RIGHT, ...LOWER_LEFT].map((fdi) => {
              const rec = records.find((r) => r.fdiNumber === fdi);
              const isSelected = selectedFdi === fdi;
              return (
                <button
                  key={fdi}
                  type="button"
                  onClick={() => setSelectedFdi(fdi)}
                  className={`rounded-md py-1 text-[10px] font-bold transition ${
                    isSelected
                      ? 'text-white shadow-xs'
                      : rec
                      ? 'bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
                  }`}
                  style={isSelected ? { backgroundColor: accentHex } : undefined}
                >
                  {fdi}
                </button>
              );
            })}
          </div>
        </div>

        {/* =================================================================== */}
        {/* 2. قائمة الإجراءات المنبثقة السريعة للسن المحدد (Action Popover)   */}
        {/* =================================================================== */}
        {selectedFdi !== null && (
          <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-50/90 p-4 transition-all dark:border-zinc-700 dark:bg-zinc-800/80">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="rounded-lg px-2.5 py-1 text-xs font-extrabold text-white"
                  style={{ backgroundColor: accentHex }}
                >
                  السن #{selectedFdi}
                </span>
                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-100">
                  {getToothArabicName(selectedFdi)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedFdi(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-700"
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
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                    }`}
                    style={isActive ? { backgroundColor: proc.colorHex } : undefined}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: isActive ? '#FFFFFF' : proc.colorHex }}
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
                className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900"
              />
              {selectedRecord && (
                <button
                  type="button"
                  onClick={() => handleRemoveToothRecord(selectedFdi)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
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
          <div className="mt-4 border-t border-zinc-200/80 pt-3 dark:border-zinc-800">
            <p className="mb-2 text-[11px] font-bold text-zinc-500">
              الأسنان المحددة في خطة العلاج ({records.length}):
            </p>
            <div className="flex flex-wrap gap-2">
              {records.map((rec) => {
                const procOpt = PROCEDURE_OPTIONS.find((p) => p.id === rec.procedure);
                return (
                  <div
                    key={rec.fdiNumber}
                    onClick={() => setSelectedFdi(rec.fdiNumber)}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[11px] font-extrabold text-white"
                      style={{ backgroundColor: procOpt?.colorHex || accentHex }}
                    >
                      #{rec.fdiNumber}
                    </span>
                    <span className="font-bold text-zinc-800 dark:text-zinc-100">
                      {rec.procedureLabelAr}
                    </span>
                    {rec.notes && <span className="text-zinc-400">({rec.notes})</span>}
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
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4" style={{ color: accentHex }} />
            <h3 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
              خطة الجلسة الثانية
            </h3>
          </div>

          {/* زر تبديل واضح: هل الجلسة الثانية تحتاج أدوية؟ */}
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-700 dark:bg-zinc-800">
            <span className="px-2 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
              أدوية للجلسة القادمة:
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeNextSession({ ...nextSession, needsMedication: false })
              }
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                !nextSession.needsMedication
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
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
              style={nextSession.needsMedication ? { backgroundColor: accentHex } : undefined}
            >
              <Pill className="h-3 w-3" />
              <span>تحتاج أدوية</span>
            </button>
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
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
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
            onChangeNextSession({ ...nextSession, procedureSummary: e.target.value })
          }
          placeholder="تفاصيل الإجراء المطلوب في الجلسة الثانية..."
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-medium outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800"
        />

        {nextSession.needsMedication && (
          <div className="mt-3">
            <input
              type="text"
              value={nextSession.medicationNotes || ''}
              onChange={(e) =>
                onChangeNextSession({ ...nextSession, medicationNotes: e.target.value })
              }
              placeholder="حدد الأدوية أو التحضير الدوائي المطلوب قبل/بعد الجلسة الثانية..."
              className="w-full rounded-xl border border-amber-300/70 bg-amber-50/50 px-3.5 py-2 text-xs font-medium text-zinc-900 outline-none focus:border-amber-500 dark:border-amber-800/60 dark:bg-amber-950/20 dark:text-zinc-100"
            />
          </div>
        )}
      </div>
    </div>
  );
}
