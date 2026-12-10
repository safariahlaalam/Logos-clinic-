'use client';

import React, { useState } from 'react';
import {
  Camera,
  Sparkles,
  Plus,
  Trash2,
  Syringe,
  Zap,
  CalendarCheck,
  Image as ImageIcon,
  SlidersHorizontal,
} from 'lucide-react';
import {
  SpecialtyId,
  ProcedureEntry,
  BeforeAfterPhotoPair,
  SessionTrackerState,
  AestheticProcedureCategory,
} from '@/types/logos';
import { isBeforeAfterAllowedForSpecialty } from '@/config/specialties';
import { SmartAutocompleteInput } from '@/components/ui/SmartAutocompleteInput';

interface AestheticBeforeAfterPanelProps {
  specialtyId: SpecialtyId;
  patientId: string;
  visitId: string;
  procedures: ProcedureEntry[];
  onChangeProcedures: (next: ProcedureEntry[]) => void;
  beforeAfterGallery: BeforeAfterPhotoPair[];
  onChangeGallery: (next: BeforeAfterPhotoPair[]) => void;
  sessionTrackers: SessionTrackerState[];
  onChangeSessionTrackers: (next: SessionTrackerState[]) => void;
}

export function AestheticBeforeAfterPanel({
  specialtyId,
  patientId,
  visitId,
  procedures,
  onChangeProcedures,
  beforeAfterGallery,
  onChangeGallery,
  sessionTrackers,
  onChangeSessionTrackers,
}: AestheticBeforeAfterPanelProps) {
  // حصر هذا القسم باختصاصات: الجراحة التجميلية، طب الأسنان، والجلدية فقط
  if (!isBeforeAfterAllowedForSpecialty(specialtyId)) {
    return null;
  }

  const [procName, setProcName] = useState('');
  const [procCategory, setProcCategory] = useState<AestheticProcedureCategory>(
    specialtyId === 'dentistry' ? 'dental_procedure' : 'laser'
  );
  const [deviceOrMaterial, setDeviceOrMaterial] = useState('');
  const [targetArea, setTargetArea] = useState('');
  const [parameters, setParameters] = useState('');
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [totalSessions, setTotalSessions] = useState<number>(6);
  const [fee, setFee] = useState<string>('');

  // معرض قبل وبعد
  const [photoTitle, setPhotoTitle] = useState('');
  const [beforePreview, setBeforePreview] = useState('');
  const [afterPreview, setAfterPreview] = useState('');
  const [photoNotes, setPhotoNotes] = useState('');
  const [compareSlider, setCompareSlider] = useState<number>(50);
  const [activePairId, setActivePairId] = useState<string | null>(
    beforeAfterGallery[0]?.id || null
  );

  // متتبع الجلسات
  const [packageName, setPackageName] = useState(
    specialtyId === 'dermatology'
      ? 'باقة ليزر إزالة الشعر Candela (6 جلسات)'
      : specialtyId === 'dentistry'
      ? 'خطة زراعة / ابتسامة هوليوود'
      : 'برنامج نضارة وشد الوجه'
  );

  const handleAddProcedure = () => {
    if (!procName.trim()) return;
    const entry: ProcedureEntry = {
      id: `proc-${Date.now()}`,
      name: procName.trim(),
      category: procCategory,
      deviceOrMaterial: deviceOrMaterial.trim() || undefined,
      targetArea: targetArea.trim() || undefined,
      parameters: parameters.trim() || undefined,
      sessionNumber,
      totalSessions,
      fee: fee ? Number(fee) : undefined,
    };
    onChangeProcedures([...procedures, entry]);
    setProcName('');
    setDeviceOrMaterial('');
    setTargetArea('');
    setParameters('');
    setFee('');
  };

  const handleRemoveProcedure = (id: string) => {
    onChangeProcedures(procedures.filter((p) => p.id !== id));
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    side: 'before' | 'after'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (side === 'before') setBeforePreview(result);
      else setAfterPreview(result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBeforeAfterPair = () => {
    if (!beforePreview || !afterPreview) return;
    const newPair: BeforeAfterPhotoPair = {
      id: `ba-${Date.now()}`,
      patientId,
      visitId,
      procedureTitle: photoTitle.trim() || 'توثيق حالة قبل وبعد',
      beforeImageUrl: beforePreview,
      afterImageUrl: afterPreview,
      dateBefore: new Date().toISOString().slice(0, 10),
      dateAfter: new Date().toISOString().slice(0, 10),
      notes: photoNotes.trim() || undefined,
    };
    const updated = [newPair, ...beforeAfterGallery];
    onChangeGallery(updated);
    setActivePairId(newPair.id);
    setPhotoTitle('');
    setBeforePreview('');
    setAfterPreview('');
    setPhotoNotes('');
  };

  const handleAddSessionTracker = () => {
    if (!packageName.trim()) return;
    const tracker: SessionTrackerState = {
      packageName: packageName.trim(),
      currentSession: sessionNumber,
      totalSessions,
      completedDates: [new Date().toISOString().slice(0, 10)],
    };
    onChangeSessionTrackers([...sessionTrackers, tracker]);
  };

  const selectedPair =
    beforeAfterGallery.find((p) => p.id === activePairId) || beforeAfterGallery[0];

  return (
    <div className="space-y-5 rounded-2xl border border-purple-200/80 bg-gradient-to-b from-purple-50/40 to-white p-4 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--clinic-ink)]">
              {specialtyId === 'dentistry'
                ? 'إجراءات الأسنان والليزر التجميلي ومعرض (قبل وبعد)'
                : 'قسم الليزر والحقن والتجميل ومعرض (قبل وبعد)'}
            </h3>
            <p className="text-xs text-[var(--clinic-muted)]">
              مخصص حصرياً لطب الأسنان، الجلدية، والجراحة التجميلية مع قوالب الأجهزة والمواد المعتمدة في العراق
            </p>
          </div>
        </div>
      </div>

      {/* 1. إضافة إجراء / جلسة ليزر / حقن مع إكمال تلقائي فوري */}
      <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3.5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[var(--clinic-ink)]">نوع الإجراء:</span>
          {[
            { id: 'laser', label: 'ليزر (Laser)', icon: Zap },
            { id: 'injection', label: 'حقن / فيلر / بوتوكس', icon: Syringe },
            { id: 'dental_procedure', label: 'إجراء أسنان / زيركون / زراعة', icon: Sparkles },
            { id: 'skin_therapy', label: 'عناية بالبشرة / تقشير', icon: Sparkles },
            { id: 'surgical_aesthetic', label: 'جراحة تجميلية', icon: Sparkles },
          ].map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setProcCategory(cat.id as AestheticProcedureCategory)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  procCategory === cat.id
                    ? 'bg-purple-600 text-white'
                    : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <SmartAutocompleteInput
            label="اسم الإجراء / الجلسة (إكمال تلقائي فوري)"
            value={procName}
            onChange={setProcName}
            field="procedure_request"
            specialtyId={specialtyId}
            placeholder="اكتب أول حرفين: جنتل ماكس، فيلر، بوتوكس، زيركون، فينير..."
          />

          <label className="block">
            <span className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
              الجهاز أو المادة المستخدمة (Device / Brand)
            </span>
            <input
              type="text"
              value={deviceOrMaterial}
              onChange={(e) => setDeviceOrMaterial(e.target.value)}
              placeholder="مثل: Candela GentleMax Pro, Juvederm Volift, Straumann..."
              className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs text-[var(--clinic-ink)] focus:border-indigo-600 focus:outline-none"
            />
          </label>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--clinic-secondary)]">المنطقة / السن</label>
            <input
              type="text"
              value={targetArea}
              onChange={(e) => setTargetArea(e.target.value)}
              placeholder="Full Face / #11-#21"
              className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs focus:border-purple-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--clinic-secondary)]">الجرعة / الباراميتر</label>
            <input
              type="text"
              value={parameters}
              onChange={(e) => setParameters(e.target.value)}
              placeholder="14 J/cm² أو 1.0 ml"
              className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs focus:border-purple-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--clinic-secondary)]">رقم الجلسة</label>
            <input
              type="number"
              min={1}
              value={sessionNumber}
              onChange={(e) => setSessionNumber(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs focus:border-purple-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--clinic-secondary)]">إجمالي الجلسات</label>
            <input
              type="number"
              min={1}
              value={totalSessions}
              onChange={(e) => setTotalSessions(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs focus:border-purple-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--clinic-secondary)]">أجور الإجراء (دينار)</label>
            <input
              type="number"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              placeholder="150000"
              className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs focus:border-purple-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleAddSessionTracker}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-800 hover:bg-purple-100"
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            <span>تسجيل في متتبع الجلسات ({sessionNumber}/{totalSessions})</span>
          </button>

          <button
            type="button"
            onClick={handleAddProcedure}
            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-purple-700"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة الإجراء للزيارة</span>
          </button>
        </div>

        {/* قائمة الإجراءات المضافة */}
        {procedures.length > 0 && (
          <div className="mt-3 space-y-1.5 border-t border-[var(--clinic-border)] pt-3">
            {procedures.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-bold text-[var(--clinic-ink)]">{p.name}</span>
                  <span className="mr-2 text-[var(--clinic-muted)]">
                    {[p.deviceOrMaterial, p.targetArea, p.parameters].filter(Boolean).join(' • ')}
                  </span>
                  {p.sessionNumber && (
                    <span className="mr-2 rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                      جلسة {p.sessionNumber}/{p.totalSessions || p.sessionNumber}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {p.fee ? (
                    <span className="font-bold text-teal-700">{p.fee.toLocaleString()} د.ع</span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleRemoveProcedure(p.id)}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. متتبع الجلسات (Session Tracker) */}
      {sessionTrackers.length > 0 && (
        <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3.5">
          <h4 className="mb-2 text-xs font-bold text-[var(--clinic-ink)]">متتبع الجلسات العلاجية والتجميلية</h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {sessionTrackers.map((st, i) => {
              const pct = Math.min(100, Math.round((st.currentSession / Math.max(1, st.totalSessions)) * 100));
              return (
                <div key={i} className="rounded-lg border border-purple-100 bg-purple-50/40 p-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--clinic-ink)]">
                    <span>{st.packageName}</span>
                    <span className="text-purple-700">
                      {st.currentSession} / {st.totalSessions}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-purple-100">
                    <div className="h-full rounded-full bg-purple-600" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. معرض صور الحالات (قبل وبعد) — حصري لهذه الاختصاصات الثلاثة */}
      <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-purple-600" />
            <h4 className="text-xs font-bold text-[var(--clinic-ink)]">معرض صور الحالات (قبل وبعد — Before & After)</h4>
          </div>
          <span className="text-[11px] text-[var(--clinic-muted)]">مقارنة تفاعلية بالسحب</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={photoTitle}
            onChange={(e) => setPhotoTitle(e.target.value)}
            placeholder="عنوان الحالة (مثل: تبييض ليزر / فيلر شفاه / فراكشنال)"
            className="rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs"
          />

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-xs font-semibold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]">
            <ImageIcon className="h-4 w-4 text-[var(--clinic-muted)]" />
            <span>{beforePreview ? 'تم اختيار صورة (قبل) ✓' : 'رفع صورة (قبل)'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'before')}
              className="hidden"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-purple-300 bg-purple-50/50 px-3 py-2 text-xs font-semibold text-purple-800 hover:bg-purple-100/60">
            <ImageIcon className="h-4 w-4 text-purple-600" />
            <span>{afterPreview ? 'تم اختيار صورة (بعد) ✓' : 'رفع صورة (بعد)'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'after')}
              className="hidden"
            />
          </label>
        </div>

        {(beforePreview || afterPreview) && (
          <div className="mt-3 flex items-center justify-end gap-2">
            <input
              type="text"
              value={photoNotes}
              onChange={(e) => setPhotoNotes(e.target.value)}
              placeholder="ملاحظات الإضاءة أو الزاوية أو الجلسة..."
              className="flex-1 rounded-xl border border-[var(--clinic-border)] px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={handleSaveBeforeAfterPair}
              disabled={!beforePreview || !afterPreview}
              className="rounded-xl bg-purple-600 px-4 py-1.5 text-xs font-bold text-white disabled:opacity-40"
            >
              حفظ في معرض المريض
            </button>
          </div>
        )}

        {/* Interactive Split Comparison Viewer */}
        {selectedPair && (
          <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-900 p-3 text-white">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">{selectedPair.procedureTitle}</span>
              <span className="text-slate-300">
                قبل ({selectedPair.dateBefore}) ⟷ بعد ({selectedPair.dateAfter})
              </span>
            </div>

            <div className="relative mx-auto h-56 w-full max-w-md overflow-hidden rounded-lg select-none">
              <img
                src={selectedPair.afterImageUrl}
                alt="After"
                className="h-full w-full object-cover"
              />
              <div
                className="absolute inset-y-0 left-0 overflow-hidden"
                style={{ width: `${compareSlider}%` }}
              >
                <img
                  src={selectedPair.beforeImageUrl}
                  alt="Before"
                  className="h-full w-full object-cover"
                />
              </div>
              <div
                className="absolute inset-y-0 w-0.5 bg-[var(--clinic-card)] shadow-lg"
                style={{ left: `${compareSlider}%` }}
              />
              <span className="absolute top-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[10px] font-bold">
                قبل (Before)
              </span>
              <span className="absolute top-2 right-2 rounded bg-purple-600/90 px-2 py-0.5 text-[10px] font-bold">
                بعد (After)
              </span>
            </div>

            <div className="mx-auto flex max-w-md items-center gap-2 pt-1">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--clinic-muted)]" />
              <input
                type="range"
                min={0}
                max={100}
                value={compareSlider}
                onChange={(e) => setCompareSlider(Number(e.target.value))}
                className="h-1.5 w-full accent-purple-400"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
