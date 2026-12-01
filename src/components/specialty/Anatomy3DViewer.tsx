'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows, Html } from '@react-three/drei';
import * as THREE from 'three';
import { Maximize2, Minimize2, ZoomIn, ZoomOut, PenTool, RotateCcw, Eraser, Check } from 'lucide-react';
import { SpecialtyProfile } from '@/config/specialtyConfig';

interface Anatomy3DViewerProps {
  specialty: SpecialtyProfile;
  pinnedNotes: { id: string; partName: string; note: string }[];
  onAddPin: (partName: string, note: string) => void;
}

// مجسم القلب والشرايين التاجية ثلاثي الأبعاد عالي التفاصيل
function HeartCoronaryMesh({
  selectedPart,
  onSelectPart,
}: {
  selectedPart: string;
  onSelectPart: (name: string) => void;
}) {
  // مسارات الشرايين التاجية
  const ladCurve = React.useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.15, 0.85, 0.65),
        new THREE.Vector3(0.25, 0.35, 0.85),
        new THREE.Vector3(0.2, -0.35, 0.82),
        new THREE.Vector3(0.05, -0.95, 0.55),
      ]),
    []
  );
  const lcxCurve = React.useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.15, 0.85, 0.65),
        new THREE.Vector3(0.75, 0.65, 0.45),
        new THREE.Vector3(0.95, 0.25, -0.15),
        new THREE.Vector3(0.75, -0.25, -0.55),
      ]),
    []
  );
  const rcaCurve = React.useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.25, 0.85, 0.65),
        new THREE.Vector3(-0.78, 0.55, 0.48),
        new THREE.Vector3(-0.85, -0.05, 0.15),
        new THREE.Vector3(-0.45, -0.65, -0.35),
      ]),
    []
  );

  return (
    <group position={[0, -0.1, 0]}>
      {/* البطين الأيسر والأيمن (عضلة القلب الرئيسية) */}
      <mesh
        position={[0.05, -0.15, 0]}
        scale={[0.92, 1.25, 0.85]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('عضلة القلب والبطين الأيسر (Left Ventricle)');
        }}
      >
        <sphereGeometry args={[0.95, 48, 48]} />
        <meshPhysicalMaterial
          color={selectedPart.includes('البطين') ? '#f43f5e' : '#9f1239'}
          roughness={0.32}
          metalness={0.05}
          clearcoat={0.65}
          clearcoatRoughness={0.25}
        />
      </mesh>

      {/* الأذين الأيمن والأيسر */}
      <mesh
        position={[-0.55, 0.68, -0.05]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('الأذين الأيمن (Right Atrium)');
        }}
      >
        <sphereGeometry args={[0.48, 32, 32]} />
        <meshPhysicalMaterial color="#be123c" roughness={0.35} clearcoat={0.5} />
      </mesh>

      <mesh
        position={[0.55, 0.72, -0.12]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('الأذين الأيسر (Left Atrium)');
        }}
      >
        <sphereGeometry args={[0.46, 32, 32]} />
        <meshPhysicalMaterial color="#be123c" roughness={0.35} clearcoat={0.5} />
      </mesh>

      {/* قوس الشريان الأبهر (Aortic Arch) */}
      <mesh
        position={[0.05, 1.25, -0.05]}
        rotation={[0, 0.25, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('الشريان الأبهر (Aortic Arch)');
        }}
      >
        <torusGeometry args={[0.45, 0.17, 24, 48, Math.PI * 1.15]} />
        <meshPhysicalMaterial color="#e11d48" roughness={0.28} clearcoat={0.7} />
      </mesh>

      {/* الشريان الرئوي (Pulmonary Trunk) */}
      <mesh
        position={[-0.18, 1.05, 0.28]}
        rotation={[0.35, 0, -0.35]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('الشريان الرئوي (Pulmonary Artery)');
        }}
      >
        <cylinderGeometry args={[0.14, 0.16, 0.75, 24]} />
        <meshPhysicalMaterial color="#2563eb" roughness={0.3} clearcoat={0.6} />
      </mesh>

      {/* الشريان التاجي الأمامي النازل LAD */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('الشريان التاجي الأمامي النازل (LAD Artery)');
        }}
      >
        <tubeGeometry args={[ladCurve, 48, 0.045, 16, false]} />
        <meshPhysicalMaterial
          color={selectedPart.includes('LAD') ? '#facc15' : '#ef4444'}
          emissive={selectedPart.includes('LAD') ? '#ca8a04' : '#7f1d1d'}
          emissiveIntensity={0.45}
          roughness={0.2}
        />
      </mesh>

      {/* الشريان التاجي المنعطف LCX */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('الشريان التاجي المنعطف الأيسر (LCX Artery)');
        }}
      >
        <tubeGeometry args={[lcxCurve, 48, 0.04, 16, false]} />
        <meshPhysicalMaterial
          color={selectedPart.includes('LCX') ? '#facc15' : '#dc2626'}
          emissive={selectedPart.includes('LCX') ? '#ca8a04' : '#7f1d1d'}
          emissiveIntensity={0.4}
          roughness={0.2}
        />
      </mesh>

      {/* الشريان التاجي الأيمن RCA */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('الشريان التاجي الأيمن (RCA Artery)');
        }}
      >
        <tubeGeometry args={[rcaCurve, 48, 0.042, 16, false]} />
        <meshPhysicalMaterial
          color={selectedPart.includes('RCA') ? '#facc15' : '#ef4444'}
          emissive={selectedPart.includes('RCA') ? '#ca8a04' : '#7f1d1d'}
          emissiveIntensity={0.4}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}

// مجسم الفكين والأسنان ثلاثي الأبعاد (32 سن بتشريح واقعي)
function DentalJawMesh({
  selectedPart,
  onSelectPart,
}: {
  selectedPart: string;
  onSelectPart: (name: string) => void;
}) {
  const teeth = React.useMemo(() => {
    const items: { id: string; label: string; pos: [number, number, number]; scale: [number, number, number] }[] = [];
    // الفك العلوي (16 سن) والفك السفلي (16 سن)
    [-1, 1].forEach((archSign) => {
      const archName = archSign === 1 ? 'الفك العلوي' : 'الفك السفلي';
      for (let i = 0; i < 16; i++) {
        const t = (i / 15) * Math.PI - Math.PI / 2;
        const x = Math.sin(t) * 1.15;
        const z = Math.cos(t) * 1.25 - 0.35;
        const isMolar = i < 3 || i > 12;
        const toothNum = archSign === 1 ? 18 - i : 48 - i;
        items.push({
          id: `${archSign}-${i}`,
          label: `${archName} - سن رقم #${toothNum}`,
          pos: [x, archSign * 0.24, z],
          scale: isMolar ? [0.15, 0.21, 0.16] : [0.11, 0.23, 0.11],
        });
      }
    });
    return items;
  }, []);

  return (
    <group position={[0, 0, 0.2]}>
      {/* اللثة العلوية والسفلية */}
      <mesh position={[0, 0.38, -0.32]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.12, 0.16, 20, 48, Math.PI]} />
        <meshPhysicalMaterial color="#f472b6" roughness={0.35} clearcoat={0.6} />
      </mesh>
      <mesh position={[0, -0.38, -0.32]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.1, 0.16, 20, 48, Math.PI]} />
        <meshPhysicalMaterial color="#f472b6" roughness={0.35} clearcoat={0.6} />
      </mesh>

      {/* الأسنان الفردية */}
      {teeth.map((tooth) => {
        const isSelected = selectedPart === tooth.label;
        return (
          <mesh
            key={tooth.id}
            position={tooth.pos}
            scale={tooth.scale}
            onClick={(e) => {
              e.stopPropagation();
              onSelectPart(tooth.label);
            }}
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshPhysicalMaterial
              color={isSelected ? '#0d9488' : '#fffbeb'}
              roughness={0.15}
              metalness={0.02}
              clearcoat={0.9}
              clearcoatRoughness={0.1}
            />
          </mesh>
        );
      })}
    </group>
  );
}

// مجسم الجراحة العامة (الكبد والمرارة والقنوات الصفراوية والمعدة)
function HepatobiliaryMesh({
  selectedPart,
  onSelectPart,
}: {
  selectedPart: string;
  onSelectPart: (name: string) => void;
}) {
  return (
    <group position={[0, 0, 0]}>
      {/* الكبد */}
      <mesh
        position={[-0.35, 0.35, 0]}
        scale={[1.35, 0.75, 0.75]}
        rotation={[0, 0, -0.25]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('الفص الأيمن والأيسر للكبد (Liver)');
        }}
      >
        <sphereGeometry args={[0.75, 36, 36]} />
        <meshPhysicalMaterial color="#881337" roughness={0.3} clearcoat={0.6} />
      </mesh>
      {/* المرارة (Gallbladder) */}
      <mesh
        position={[-0.25, -0.15, 0.35]}
        scale={[0.22, 0.42, 0.22]}
        rotation={[0.3, 0, 0.2]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('المرارة والقناة المرارية (Gallbladder & Cystic Duct)');
        }}
      >
        <sphereGeometry args={[0.85, 28, 28]} />
        <meshPhysicalMaterial
          color={selectedPart.includes('المرارة') ? '#facc15' : '#15803d'}
          roughness={0.25}
          clearcoat={0.75}
        />
      </mesh>
      {/* المعدة (Stomach) */}
      <mesh
        position={[0.48, 0.05, 0.1]}
        scale={[0.75, 0.95, 0.55]}
        rotation={[0, 0, 0.45]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart('المعدة والاثني عشر (Stomach & Duodenum)');
        }}
      >
        <sphereGeometry args={[0.68, 32, 32]} />
        <meshPhysicalMaterial color="#fb7185" roughness={0.35} clearcoat={0.55} />
      </mesh>
    </group>
  );
}

export default function Anatomy3DViewer({ specialty, pinnedNotes, onAddPin }: Anatomy3DViewerProps) {
  // عدم عرض أي مجسم للاختصاصات غير الجراحية
  if (!specialty.has3DModel) return null;

  const [selectedPart, setSelectedPart] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [zoom, setZoom] = useState<number>(3.4);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [drawMode, setDrawMode] = useState<boolean>(false);
  const [penColor, setPenColor] = useState<string>('#ef4444');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasDrawRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);

  // إدارة وضع ملء الشاشة
  const toggleFullscreen = useCallback(async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => setIsFullscreen(true));
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => setIsFullscreen(false));
      setIsFullscreen(false);
    }
  }, []);

  // الرسم التوضيحي الحر فوق المجسم
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawMode || !canvasDrawRef.current) return;
    isDrawingRef.current = true;
    const rect = canvasDrawRef.current.getBoundingClientRect();
    const ctx = canvasDrawRef.current.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = penColor;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawMode || !isDrawingRef.current || !canvasDrawRef.current) return;
    const rect = canvasDrawRef.current.getBoundingClientRect();
    const ctx = canvasDrawRef.current.getContext('2d');
    if (ctx) {
      ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
      ctx.stroke();
    }
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
  };

  const clearDrawing = () => {
    if (!canvasDrawRef.current) return;
    const ctx = canvasDrawRef.current.getContext('2d');
    ctx?.clearRect(0, 0, canvasDrawRef.current.width, canvasDrawRef.current.height);
  };

  return (
    <div
      ref={containerRef}
      className={`minimal-card p-4 transition-all ${
        isFullscreen ? 'fixed inset-0 z-50 flex flex-col bg-slate-950 text-white' : 'relative bg-white'
      }`}
    >
      {/* الرأس وأدوات التحكم */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base font-bold">{specialty.model3DTitle}</h3>
          <p className="text-xs opacity-75">
            انقر على أي جزء لتحديده، أو فعّل وضع الرسم للتوضيح المباشر للمريض
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1.8, z - 0.4))}
            title="تكبير (Zoom In)"
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(5.5, z + 0.4))}
            title="تصغير (Zoom Out)"
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(3.4)}
            title="إعادة ضبط الزاوية"
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDrawMode((d) => !d)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
              drawMode ? 'bg-rose-600 text-white' : 'border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            {drawMode ? 'إيقاف الرسم' : 'رسم توضيحي'}
          </button>
          {drawMode && (
            <button
              type="button"
              onClick={clearDrawing}
              title="مسح الرسم"
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
            >
              <Eraser className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            title="ملء الشاشة"
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* منطقة الرندر 3D + طبقة الرسم */}
      <div
        className={`relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-gradient-to-b from-slate-900 to-slate-800 ${
          isFullscreen ? 'flex-1' : 'h-[360px]'
        }`}
      >
        <Canvas camera={{ position: [0, 0.3, zoom], fov: 42 }} dpr={[1, 2]}>
          <ambientLight intensity={0.65} />
          <directionalLight position={[4, 6, 5]} intensity={1.35} />
          <directionalLight position={[-4, -3, -4]} intensity={0.5} color="#93c5fd" />
          <Environment preset="studio" />

          {specialty.model3DType === 'heart_coronary' && (
            <HeartCoronaryMesh selectedPart={selectedPart} onSelectPart={setSelectedPart} />
          )}
          {specialty.model3DType === 'dental_jaw' && (
            <DentalJawMesh selectedPart={selectedPart} onSelectPart={setSelectedPart} />
          )}
          {specialty.model3DType === 'gi_hepatobiliary' && (
            <HepatobiliaryMesh selectedPart={selectedPart} onSelectPart={setSelectedPart} />
          )}

          <ContactShadows position={[0, -1.45, 0]} opacity={0.45} scale={6} blur={2.2} />
          <OrbitControls enablePan={false} minDistance={1.8} maxDistance={6} enabled={!drawMode} />
        </Canvas>

        {/* طبقة الرسم الشفافة فوق المجسم */}
        <canvas
          ref={canvasDrawRef}
          width={900}
          height={600}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={stopDrawing}
          onPointerLeave={stopDrawing}
          className={`absolute inset-0 w-full h-full ${
            drawMode ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
          }`}
        />

        {/* شارة الجزء المحدد */}
        {selectedPart && (
          <div className="absolute bottom-3 right-3 bg-white/95 backdrop-blur px-3 py-1.5 rounded-xl text-xs font-bold text-slate-900 shadow">
            الجزء المحدد: {selectedPart}
          </div>
        )}
      </div>

      {/* شريط تثبيت الملاحظة على الجزء المحدد */}
      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={noteInput}
          onChange={(e) => setNoteInput(e.target.value)}
          placeholder={
            selectedPart
              ? `اكتب ملاحظة تشخيصية حول (${selectedPart})...`
              : 'انقر على جزء من المجسم أولاً لتثبيت ملاحظة عليه...'
          }
          className="flex-1 text-sm"
        />
        <button
          type="button"
          disabled={!selectedPart || !noteInput.trim()}
          onClick={() => {
            onAddPin(selectedPart, noteInput.trim());
            setNoteInput('');
          }}
          className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1"
        >
          <Check className="w-4 h-4" />
          تثبيت
        </button>
      </div>
    </div>
  );
}
