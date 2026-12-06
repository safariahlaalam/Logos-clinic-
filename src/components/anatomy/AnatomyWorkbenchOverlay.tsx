'use client';

import React, { useMemo, useState } from 'react';
import {
  Layers,
  Search,
  Route,
  Scissors,
  Ruler,
  MapPin,
  RotateCcw,
  Camera,
  Eye,
  EyeOff,
  SlidersHorizontal,
  ShieldAlert,
  Baby,
  Upload,
  Save,
} from 'lucide-react';
import type {
  AnatomyDatasetOrigin,
  ClinicalImagingModality,
} from '@/lib/anatomy/dicomMprEngine';
import type { CameraPresetId, ClippingAxis } from '@/lib/anatomy/anatomyToolsEngine';

export interface LayerToggleItem {
  id:
    | 'skin'
    | 'superficial_fascia'
    | 'deep_fascia'
    | 'muscles'
    | 'skeleton'
    | 'organs'
    | 'vascular'
    | 'nervous'
    | 'lymphatic'
    | 'other';
  labelAr: string;
  labelEn: string;
  visible: boolean;
  opacity: number;
  isolated: boolean;
}

export interface VerifiedPathwaySummary {
  id: string;
  nameAr: string;
  nameEn: string;
  latinName: string;
  originStructure: string;
  verifiedBranches: string[];
  sourceAttribution: string;
}

export interface AnatomySearchEntry {
  id: string;
  nameEn: string;
  nameAr: string;
  latinName?: string;
  abbreviations?: string[];
  systemId: string;
}

interface AnatomyWorkbenchOverlayProps {
  language: 'ar' | 'en';
  specialtyId: string;
  datasetOrigin: AnatomyDatasetOrigin;
  viewMode: 'surface' | 'dissection' | 'xray' | 'mri' | 'ct';
  activeModality: ClinicalImagingModality | null;
  pediatricVariant: 'adult' | 'pediatric';
  layers: LayerToggleItem[];
  pathways: VerifiedPathwaySummary[];
  searchableStructures: AnatomySearchEntry[];
  activePathwayId: string | null;
  explodeFactor: number;
  activeTool: 'select' | 'measure' | 'annotate';
  onViewModeChange: (mode: 'surface' | 'dissection' | 'xray' | 'mri' | 'ct') => void;
  onPediatricVariantChange: (variant: 'adult' | 'pediatric') => void;
  onLayerChange: (layerId: LayerToggleItem['id'], patch: Partial<LayerToggleItem>) => void;
  onSelectStructure: (structureId: string) => void;
  onSelectPathway: (pathwayId: string | null) => void;
  onClippingChange: (axis: ClippingAxis, enabled: boolean, offset: number) => void;
  onExplodeChange: (factor: number) => void;
  onCameraPreset: (preset: CameraPresetId) => void;
  onToolChange: (tool: 'select' | 'measure' | 'annotate') => void;
  onUploadDicomFiles: (files: FileList) => void;
  onSaveScene: () => void;
  onExportPng: () => void;
  onResetView: () => void;
}

export const DEFAULT_DISSECTION_LAYERS: LayerToggleItem[] = [
  { id: 'skin', labelAr: 'الجلد', labelEn: 'Skin', visible: true, opacity: 0.25, isolated: false },
  { id: 'superficial_fascia', labelAr: 'اللفافة السطحية', labelEn: 'Superficial Fascia', visible: false, opacity: 0.4, isolated: false },
  { id: 'deep_fascia', labelAr: 'اللفافة العميقة', labelEn: 'Deep Fascia', visible: false, opacity: 0.45, isolated: false },
  { id: 'muscles', labelAr: 'العضلات', labelEn: 'Muscles', visible: true, opacity: 0.85, isolated: false },
  { id: 'skeleton', labelAr: 'الهيكل العظمي', labelEn: 'Skeleton', visible: true, opacity: 1, isolated: false },
  { id: 'organs', labelAr: 'الأعضاء الداخلية', labelEn: 'Organs', visible: true, opacity: 1, isolated: false },
  { id: 'vascular', labelAr: 'الشرايين والأوردة', labelEn: 'Arteries & Veins', visible: true, opacity: 1, isolated: false },
  { id: 'nervous', labelAr: 'الجهاز العصبي', labelEn: 'Nervous System', visible: true, opacity: 1, isolated: false },
  { id: 'lymphatic', labelAr: 'الجهاز اللمفاوي', labelEn: 'Lymphatic System', visible: false, opacity: 0.9, isolated: false },
  { id: 'other', labelAr: 'تراكيب إضافية', labelEn: 'Other Structures', visible: false, opacity: 1, isolated: false },
];

export const AnatomyWorkbenchOverlay: React.FC<AnatomyWorkbenchOverlayProps> = ({
  language,
  specialtyId,
  datasetOrigin,
  viewMode,
  activeModality,
  pediatricVariant,
  layers,
  pathways,
  searchableStructures,
  activePathwayId,
  explodeFactor,
  activeTool,
  onViewModeChange,
  onPediatricVariantChange,
  onLayerChange,
  onSelectStructure,
  onSelectPathway,
  onClippingChange,
  onExplodeChange,
  onCameraPreset,
  onToolChange,
  onUploadDicomFiles,
  onSaveScene,
  onExportPng,
  onResetView,
}) => {
  const isAr = language === 'ar';
  const [activeTab, setActiveTab] = useState<'layers' | 'pathways' | 'tools'>('layers');
  const [query, setQuery] = useState('');
  const [clipState, setClipState] = useState<
    Record<ClippingAxis, { enabled: boolean; offset: number }>
  >({
    axial: { enabled: false, offset: 0 },
    sagittal: { enabled: false, offset: 0 },
    coronal: { enabled: false, offset: 0 },
  });

  const isPediatricsSpecialty = specialtyId.toLowerCase().includes('pediatric');

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return searchableStructures
      .filter((item) => {
        const hay = [
          item.nameEn,
          item.nameAr,
          item.latinName || '',
          ...(item.abbreviations || []),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [query, searchableStructures]);

  const activePathway = pathways.find((p) => p.id === activePathwayId) || null;
  const isImagingMode = viewMode === 'ct' || viewMode === 'mri' || viewMode === 'xray';

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="flex flex-col gap-3 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4 text-xs text-[var(--clinic-ink)]"
    >
      {/* Header + Explicit Dataset Origin Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--clinic-border)] pb-3">
        <div>
          <h2 className="text-sm font-bold">
            {isAr ? 'النماذج التشريحية' : 'Anatomical Models'}
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--clinic-secondary)]">
            {datasetOrigin === 'educational_atlas'
              ? isAr
                ? 'أطلس تشريحي تعليمي معياري — لا يمثّل التشريح الفردي للمريض'
                : 'Educational anatomical atlas — does not represent an individual patient’s anatomy'
              : datasetOrigin === 'clinical_dicom_imaging'
                ? isAr
                  ? `تصوير سريري حقيقي (DICOM ${activeModality || ''})`
                  : `Real clinical imaging dataset (DICOM ${activeModality || ''})`
                : isAr
                  ? 'إعادة بناء ثلاثية الأبعاد خاصة بالمريض'
                  : 'Patient-specific 3D reconstruction'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isPediatricsSpecialty && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold">
              <Baby className="h-3.5 w-3.5 text-amber-400" />
              <button
                type="button"
                onClick={() =>
                  onPediatricVariantChange(
                    pediatricVariant === 'pediatric' ? 'adult' : 'pediatric'
                  )
                }
                className="underline decoration-dotted"
              >
                {pediatricVariant === 'pediatric'
                  ? isAr
                    ? 'نموذج أطفال (تبديل للبالغين)'
                    : 'Pediatric Model (Switch to Adult)'
                  : isAr
                    ? 'نموذج بالغين (تبديل للأطفال)'
                    : 'Adult Model (Switch to Pediatric)'}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onSaveScene}
            className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold"
          >
            <Save className="h-3.5 w-3.5" />
            {isAr ? 'حفظ وربط بالمريض' : 'Save & Attach'}
          </button>
          <button
            type="button"
            onClick={onExportPng}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-1.5 font-semibold hover:border-[var(--clinic-accent)]"
          >
            <Camera className="h-3.5 w-3.5" />
            PNG
          </button>
          <button
            type="button"
            onClick={onResetView}
            title={isAr ? 'إعادة الضبط' : 'Reset View'}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Viewing Modes Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'surface', ar: 'سطحي', en: 'Surface' },
              { id: 'dissection', ar: 'تشريح طبقي', en: 'Dissection' },
              { id: 'xray', ar: 'X-Ray (DICOM)', en: 'X-Ray (DICOM)' },
              { id: 'ct', ar: 'CT (DICOM MPR)', en: 'CT (DICOM MPR)' },
              { id: 'mri', ar: 'MRI (DICOM MPR)', en: 'MRI (DICOM MPR)' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onViewModeChange(m.id)}
              className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold transition ${
                viewMode === m.id
                  ? 'bg-[var(--clinic-accent)] text-white'
                  : 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]'
              }`}
            >
              {isAr ? m.ar : m.en}
            </button>
          ))}
        </div>

        {/* Real DICOM upload required for X-ray / CT / MRI */}
        {isImagingMode && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-400">
            <Upload className="h-3.5 w-3.5" />
            {isAr ? 'رفع ملفات DICOM حقيقية (.dcm)' : 'Load Real DICOM (.dcm)'}
            <input
              type="file"
              accept=".dcm,application/dicom"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onUploadDicomFiles(e.target.files);
              }}
            />
          </label>
        )}
      </div>

      {isImagingMode && datasetOrigin === 'educational_atlas' && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            {isAr
              ? 'أوضاع CT وMRI وX-Ray تعرض بيانات DICOM الحقيقية فقط ولا تستخدم فلاتر لونية مضللة على النموذج التعليمي. ارفع سلسلة DICOM لتفعيل شرائح Axial / Sagittal / Coronal.'
              : 'CT, MRI, and X-Ray modes render real DICOM datasets only and never apply misleading color filters to educational meshes. Upload DICOM slices to inspect MPR planes.'}
          </span>
        </div>
      )}

      {/* Multilingual Structure Search */}
      <div className="relative">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute start-3 h-3.5 w-3.5 text-[var(--clinic-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isAr
                ? 'بحث بالاسم العربي أو الإنجليزي أو اللاتيني أو الاختصار (مثل LAD، العصب الوركي)...'
                : 'Search English, Latin, Arabic name or abbreviation (e.g., LAD, Sciatic)...'
            }
            className="logos-input w-full ps-9 text-xs"
          />
        </div>
        {searchResults.length > 0 && (
          <ul className="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-elevated)] p-1 shadow-lg">
            {searchResults.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectStructure(s.id);
                    setQuery('');
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start hover:bg-[var(--clinic-subtle)]"
                >
                  <span className="font-semibold">
                    {isAr ? s.nameAr : s.nameEn}
                  </span>
                  <span className="text-[10px] text-[var(--clinic-muted)]">
                    {s.latinName || s.nameEn}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--clinic-subtle)] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('layers')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold ${
            activeTab === 'layers'
              ? 'bg-[var(--clinic-card)] text-[var(--clinic-accent)] shadow-sm'
              : 'text-[var(--clinic-secondary)]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          {isAr ? 'الطبقات (10)' : 'Layers (10)'}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('pathways')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold ${
            activeTab === 'pathways'
              ? 'bg-[var(--clinic-card)] text-[var(--clinic-accent)] shadow-sm'
              : 'text-[var(--clinic-secondary)]'
          }`}
        >
          <Route className="h-3.5 w-3.5" />
          {isAr ? 'المسارات' : 'Pathways'}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tools')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold ${
            activeTab === 'tools'
              ? 'bg-[var(--clinic-card)] text-[var(--clinic-accent)] shadow-sm'
              : 'text-[var(--clinic-secondary)]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {isAr ? 'أدوات 3D' : '3D Tools'}
        </button>
      </div>

      {/* Tab 1: 10-Layer Dissection */}
      {activeTab === 'layers' && (
        <div className="space-y-2 max-h-72 overflow-y-auto pe-1">
          {layers.map((layer) => (
            <div
              key={layer.id}
              className="flex flex-col gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {isAr ? layer.labelAr : layer.labelEn}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onLayerChange(layer.id, { isolated: !layer.isolated })
                    }
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                      layer.isolated
                        ? 'bg-violet-600 text-white'
                        : 'border border-[var(--clinic-border)] text-[var(--clinic-secondary)]'
                    }`}
                  >
                    {isAr ? 'عزل' : 'Isolate'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onLayerChange(layer.id, { visible: !layer.visible })
                    }
                    className="rounded-lg border border-[var(--clinic-border)] p-1"
                    aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
                  >
                    {layer.visible ? (
                      <Eye className="h-3.5 w-3.5 text-teal-400" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-[var(--clinic-muted)]" />
                    )}
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[var(--clinic-muted)]">
                  {Math.round(layer.opacity * 100)}%
                </span>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={layer.opacity}
                  disabled={!layer.visible}
                  onChange={(e) =>
                    onLayerChange(layer.id, { opacity: Number(e.target.value) })
                  }
                  className="h-1.5 w-full accent-teal-500"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Verified Pathway Explorer */}
      {activeTab === 'pathways' && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {pathways.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onSelectPathway(activePathwayId === p.id ? null : p.id)
                }
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  activePathwayId === p.id
                    ? 'bg-indigo-600 text-white'
                    : 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]'
                }`}
              >
                {isAr ? p.nameAr : p.nameEn}
              </button>
            ))}
          </div>

          {activePathway && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3 space-y-1.5">
              <div className="font-bold text-indigo-300">
                {isAr ? activePathway.nameAr : activePathway.nameEn}{' '}
                <span className="font-normal text-[10px] opacity-80">
                  ({activePathway.latinName})
                </span>
              </div>
              <div className="text-[11px]">
                <strong>{isAr ? 'المنشأ:' : 'Origin:'}</strong>{' '}
                {activePathway.originStructure}
              </div>
              <div className="text-[11px]">
                <strong>{isAr ? 'الفروع الموثّقة:' : 'Verified Branches:'}</strong>{' '}
                {activePathway.verifiedBranches.join(' • ')}
              </div>
              <div className="text-[10px] text-[var(--clinic-muted)]">
                {activePathway.sourceAttribution}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: 3D Dissection, Measurement, Clipping & Annotations */}
      {activeTab === 'tools' && (
        <div className="space-y-3">
          {/* Interactive Pointer Mode */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onToolChange('select')}
              className={`rounded-xl py-1.5 font-semibold ${
                activeTool === 'select'
                  ? 'bg-[var(--clinic-accent)] text-white'
                  : 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]'
              }`}
            >
              {isAr ? 'تحديد' : 'Select'}
            </button>
            <button
              type="button"
              onClick={() => onToolChange('measure')}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-1.5 font-semibold ${
                activeTool === 'measure'
                  ? 'bg-cyan-600 text-white'
                  : 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
              {isAr ? 'قياس (mm)' : 'Measure'}
            </button>
            <button
              type="button"
              onClick={() => onToolChange('annotate')}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-1.5 font-semibold ${
                activeTool === 'annotate'
                  ? 'bg-rose-600 text-white'
                  : 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              {isAr ? 'تعليق سريري' : 'Annotate'}
            </button>
          </div>

          {/* Explode Slider */}
          <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-2.5">
            <div className="flex justify-between mb-1">
              <span className="font-semibold">
                {isAr ? 'تفكيك الطبقات (Explode)' : 'Explode View'}
              </span>
              <span>{Math.round(explodeFactor * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={explodeFactor}
              onChange={(e) => onExplodeChange(Number(e.target.value))}
              className="h-1.5 w-full accent-violet-500"
            />
          </div>

          {/* Clipping Planes */}
          <div className="space-y-2 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-2.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <Scissors className="h-3.5 w-3.5 text-cyan-400" />
              {isAr ? 'مستويات القص المقطعي (Clipping Planes)' : 'Cross-Section Clipping Planes'}
            </div>
            {(['axial', 'sagittal', 'coronal'] as ClippingAxis[]).map((axis) => {
              const st = clipState[axis];
              return (
                <div key={axis} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={st.enabled}
                    onChange={(e) => {
                      const next = { ...st, enabled: e.target.checked };
                      setClipState((prev) => ({ ...prev, [axis]: next }));
                      onClippingChange(axis, next.enabled, next.offset);
                    }}
                  />
                  <span className="w-16 capitalize text-[11px]">{axis}</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.02}
                    disabled={!st.enabled}
                    value={st.offset}
                    onChange={(e) => {
                      const offset = Number(e.target.value);
                      const next = { ...st, offset };
                      setClipState((prev) => ({ ...prev, [axis]: next }));
                      onClippingChange(axis, next.enabled, offset);
                    }}
                    className="h-1.5 flex-1 accent-cyan-500"
                  />
                </div>
              );
            })}
          </div>

          {/* Camera Presets */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['anterior', isAr ? 'أمامي' : 'Anterior'],
                ['posterior', isAr ? 'خلفي' : 'Posterior'],
                ['lateral_left', isAr ? 'أيسر' : 'Left'],
                ['lateral_right', isAr ? 'أيمن' : 'Right'],
                ['superior', isAr ? 'علوي' : 'Superior'],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => onCameraPreset(preset)}
                className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-1 text-[11px] hover:border-[var(--clinic-accent)]"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
