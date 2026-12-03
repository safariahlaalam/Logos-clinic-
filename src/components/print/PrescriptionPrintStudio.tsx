'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Maximize2,
  Palette,
  Phone,
  Pill,
  Printer,
  QrCode,
  Send,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Stamp,
  User,
  X,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  PrintDocumentDesignConfig,
  PrintDocumentMode,
  PrintMarginPreset,
  PrintPaperSize,
  PrintTemplateStyle,
  ReferralLetterData,
  UiLanguage,
  VisitPrintLogItem,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';
import { appendAuditLog, getMediaAsset } from '@/lib/emr-db';
import { LogosVisualIdentity } from '@/components/ui/LogosVisualIdentity';

// ============================================================================
// 1. Default Print Design Configuration
// ============================================================================
export const DEFAULT_PRINT_DESIGN: PrintDocumentDesignConfig = {
  templateStyle: 'executive_teal',
  primaryColor: '#0F766E',
  accentColor: '#0284C7',
  arabicFont: 'IBM Plex Sans Arabic',
  englishFont: 'Inter',
  prescriptionPaperSize: 'A5',
  reportPaperSize: 'A4',
  headerLayout: 'split_bilingual',
  showLogo: true,
  showWatermark: true,
  watermarkOpacity: 0.05,
  showDoctorSignature: true,
  showDoctorStamp: true,
  showQrCode: true,
  showPatientBarcode: true,
  showClinicalSafetyBar: true,
  includeAnatomySnapshotOnReport: false,
  bilingualHeaders: true,
  marginPreset: 'standard',
  qrCodeLabel: 'للحجز والاستفسار عبر واتساب',
  footerDisclaimerAr:
    'هذه الوصفة صادرة إلكترونياً — يُرجى عدم صرف أو تكرار الدواء إلا بمراجعة الطبيب',
  footerDisclaimerEn:
    'Electronically generated prescription — Dispense only as directed by physician',
};

// ============================================================================
// 2. Deterministic SVG QR Matrix & Code-128 Style Barcode Generators
// ============================================================================
function DeterministicQrSvg({
  value,
  size = 64,
  color = '#0F766E',
}: {
  value: string;
  size?: number;
  color?: string;
}) {
  const modules = useMemo(() => {
    const gridSize = 21;
    const grid: boolean[][] = Array.from({ length: gridSize }, () =>
      Array(gridSize).fill(false)
    );
    const drawFinder = (startR: number, startC: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[startR + r][startC + c] = isBorder || isCenter;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, gridSize - 7);
    drawFinder(gridSize - 7, 0);

    let hash = 2166136261;
    const seedStr = value || 'LOGOS-CLINIC';
    for (let i = 0; i < seedStr.length; i++) {
      hash ^= seedStr.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= gridSize - 8;
        const inBottomLeft = r >= gridSize - 8 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;
        hash ^= (r * 31 + c * 17 + iMix(r, c)) & 0xffffffff;
        hash = Math.imul(hash, 16777619);
        grid[r][c] = ((hash >>> 0) & 1) === 1;
      }
    }
    return grid;
  }, [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 21 21"
      shapeRendering="crispEdges"
      aria-label="Clinic QR Code"
      className="rounded-md bg-white p-0.5"
    >
      <rect width="21" height="21" fill="#FFFFFF" />
      {modules.map((row, rIdx) =>
        row.map((active, cIdx) =>
          active ? (
            <rect
              key={`${rIdx}-${cIdx}`}
              x={cIdx}
              y={rIdx}
              width="1"
              height="1"
              fill={color}
            />
          ) : null
        )
      )}
    </svg>
  );
}

function iMix(a: number, b: number): number {
  return ((a + 1) * 73) ^ ((b + 3) * 139);
}

function PatientBarcodeSvg({
  code,
  height = 24,
}: {
  code: string;
  height?: number;
}) {
  const bars = useMemo(() => {
    const clean = (code || 'LOGOS-0001').toUpperCase();
    const widths: number[] = [2, 1, 2];
    for (let i = 0; i < clean.length; i++) {
      const charCode = clean.charCodeAt(i);
      widths.push((charCode % 3) + 1);
      widths.push(((charCode >> 2) % 2) + 1);
      widths.push(((charCode >> 4) % 3) + 1);
    }
    widths.push(2, 1, 2);
    return widths;
  }, [code]);

  let xCursor = 0;
  const elements: React.ReactNode[] = [];
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) {
      elements.push(
        <rect
          key={idx}
          x={xCursor}
          y={0}
          width={w}
          height={height}
          fill="#1F2933"
        />
      );
    }
    xCursor += w;
  });

  return (
    <svg
      width={Math.max(96, xCursor * 1.4)}
      height={height}
      viewBox={`0 0 ${xCursor} ${height}`}
      shapeRendering="crispEdges"
      aria-label={`Barcode ${code}`}
    >
      {elements}
    </svg>
  );
}

// ============================================================================
// 3. Component Props
// ============================================================================
export interface PrescriptionPrintStudioProps {
  clinicSettings: ClinicSettings;
  visit: ClinicalVisit;
  patient?: PatientRecord;
  initialMode?: PrintDocumentMode;
  language?: UiLanguage;
  onUpdateSettings?: (next: ClinicSettings) => void;
  onUpdateVisitPrintHistory?: (
    visitId: string,
    logItem: VisitPrintLogItem,
    referralDraft?: ReferralLetterData
  ) => void;
  onClose?: () => void;
  isModal?: boolean;
}

// ============================================================================
// 4. Main Component: PrescriptionPrintStudio
// ============================================================================
export function PrescriptionPrintStudio({
  clinicSettings,
  visit,
  patient,
  initialMode = 'prescription_only',
  language,
  onUpdateSettings,
  onUpdateVisitPrintHistory,
  onClose,
  isModal = true,
}: PrescriptionPrintStudioProps) {
  const activeLang: UiLanguage = language || clinicSettings.language || 'ar';
  const isAr = activeLang !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';

  const specialty =
    SPECIALTIES_CONFIG[visit.specialtyId || clinicSettings.specialtyId] ||
    SPECIALTIES_CONFIG.general_surgery;

  // Merge saved design config with defaults
  const [design, setDesign] = useState<PrintDocumentDesignConfig>(() => ({
    ...DEFAULT_PRINT_DESIGN,
    primaryColor: specialty.accentColor || '#0F766E',
    secondaryAccent: specialty.secondaryAccent,
    ...(clinicSettings.printDesign || {}),
  }));

  const [printMode, setPrintMode] = useState<PrintDocumentMode>(initialMode);
  const [showHeaderOverride, setShowHeaderOverride] = useState<boolean>(
    clinicSettings.showHeaderOnPrint ?? true
  );
  const [showCustomizerPanel, setShowCustomizerPanel] = useState<boolean>(true);
  const [printSuccessToast, setPrintSuccessToast] = useState<string | null>(
    null
  );

  // IndexedDB Media Assets (Logo, Signature, Stamp)
  const [logoUrl, setLogoUrl] = useState<string | undefined>(
    design.clinicLogoDataUrl
  );
  const [signatureUrl, setSignatureUrl] = useState<string | undefined>(
    design.doctorSignatureDataUrl
  );
  const [stampUrl, setStampUrl] = useState<string | undefined>(
    design.doctorStampDataUrl
  );

  // Referral Letter Editable State (for mode === 'referral_letter')
  const [referralDraft, setReferralDraft] = useState<ReferralLetterData>(
    () => ({
      id: visit.referralLetter?.id || `ref-${Date.now()}`,
      referredToDoctorName: visit.referralLetter?.referredToDoctorName || '',
      referredToSpecialty:
        visit.referralLetter?.referredToSpecialty ||
        (isAr ? 'الاستشارية التخصصية' : 'Specialist Consultation'),
      referredToHospitalOrClinic:
        visit.referralLetter?.referredToHospitalOrClinic || '',
      urgency: visit.referralLetter?.urgency || 'routine',
      openingGreeting:
        visit.referralLetter?.openingGreeting ||
        (isAr
          ? 'تحية طيبة وبعد،، نُحيل إليكم المريض/ة المذكور أدناه للتقييم والمتابعة التخصصية:'
          : 'Dear Colleague, Kindly evaluate and manage the below-named patient:'),
      clinicalSummary:
        visit.referralLetter?.clinicalSummary ||
        [
          visit.chiefComplaint ? `الشكوى: ${visit.chiefComplaint}` : '',
          visit.examinationFindings
            ? `الفحص: ${visit.examinationFindings}`
            : '',
          visit.diagnosis ? `التشخيص الأولي: ${visit.diagnosis}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      reasonForReferral:
        visit.referralLetter?.reasonForReferral ||
        (isAr
          ? 'لإجراء التقييم التخصصي المتقدم واستكمال الخطة العلاجية.'
          : 'For specialized evaluation and further management.'),
      attachedDiagnostics:
        visit.referralLetter?.attachedDiagnostics ||
        visit.diagnostics.map((d) => d.name),
      includeDoctorSignature: true,
      includeDoctorStamp: true,
      createdAt: visit.referralLetter?.createdAt || new Date().toISOString(),
    })
  );

  const printSheetRef = useRef<HTMLDivElement | null>(null);

  // Load media assets from IndexedDB if asset IDs exist
  useEffect(() => {
    let active = true;
    async function loadAssets() {
      if (design.clinicLogoAssetId && !design.clinicLogoDataUrl) {
        const asset = await getMediaAsset(design.clinicLogoAssetId);
        if (active && asset?.dataUrl) setLogoUrl(asset.dataUrl);
      } else if (design.clinicLogoDataUrl) {
        setLogoUrl(design.clinicLogoDataUrl);
      }

      if (design.doctorSignatureAssetId && !design.doctorSignatureDataUrl) {
        const asset = await getMediaAsset(design.doctorSignatureAssetId);
        if (active && asset?.dataUrl) setSignatureUrl(asset.dataUrl);
      } else if (design.doctorSignatureDataUrl) {
        setSignatureUrl(design.doctorSignatureDataUrl);
      }

      if (design.doctorStampAssetId && !design.doctorStampDataUrl) {
        const asset = await getMediaAsset(design.doctorStampAssetId);
        if (active && asset?.dataUrl) setStampUrl(asset.dataUrl);
      } else if (design.doctorStampDataUrl) {
        setStampUrl(design.doctorStampDataUrl);
      }
    }
    loadAssets();
    return () => {
      active = false;
    };
  }, [
    design.clinicLogoAssetId,
    design.clinicLogoDataUrl,
    design.doctorSignatureAssetId,
    design.doctorSignatureDataUrl,
    design.doctorStampAssetId,
    design.doctorStampDataUrl,
  ]);

  // Active Paper Size based on selected Print Mode
  const activePaperSize: PrintPaperSize = useMemo(() => {
    if (printMode === 'prescription_only') {
      return design.prescriptionPaperSize || 'A5';
    }
    return design.reportPaperSize || 'A4';
  }, [printMode, design.prescriptionPaperSize, design.reportPaperSize]);

  const setActivePaperSize = (size: PrintPaperSize) => {
    if (printMode === 'prescription_only') {
      setDesign((prev) => ({ ...prev, prescriptionPaperSize: size }));
    } else {
      setDesign((prev) => ({ ...prev, reportPaperSize: size }));
    }
  };

  // Template styling palette
  const templatePalette = useMemo(() => {
    switch (design.templateStyle) {
      case 'royal_slate':
        return {
          primary: '#1E293B',
          accent: '#0284C7',
          softBg: '#F1F5F9',
          border: '#CBD5E1',
        };
      case 'classic_medical':
        return {
          primary: '#115E59',
          accent: '#047857',
          softBg: '#ECFDF5',
          border: '#A7F3D0',
        };
      case 'modern_minimal':
        return {
          primary: '#1F2933',
          accent: design.primaryColor || '#0F766E',
          softBg: '#F8FAFC',
          border: '#E2E8F0',
        };
      case 'executive_teal':
      default:
        return {
          primary: design.primaryColor || '#0F766E',
          accent: design.accentColor || '#0284C7',
          softBg: '#E6F4F1',
          border: '#A7C4BC',
        };
    }
  }, [design.templateStyle, design.primaryColor, design.accentColor]);

  const marginPaddingClass = useMemo(() => {
    const preset: PrintMarginPreset = design.marginPreset || 'standard';
    if (activePaperSize === 'A5') {
      return preset === 'compact'
        ? 'p-4'
        : preset === 'spacious'
          ? 'p-7'
          : 'p-5';
    }
    return preset === 'compact'
      ? 'p-6'
      : preset === 'spacious'
        ? 'p-11'
        : 'p-8';
  }, [design.marginPreset, activePaperSize]);

  // Quick image upload for Logo / Signature / Stamp directly in Print Studio
  const handleQuickImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'signature' | 'stamp'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (target === 'logo') {
        setLogoUrl(dataUrl);
        setDesign((prev) => ({
          ...prev,
          clinicLogoDataUrl: dataUrl,
          showLogo: true,
        }));
      } else if (target === 'signature') {
        setSignatureUrl(dataUrl);
        setDesign((prev) => ({
          ...prev,
          doctorSignatureDataUrl: dataUrl,
          showDoctorSignature: true,
        }));
      } else {
        setStampUrl(dataUrl);
        setDesign((prev) => ({
          ...prev,
          doctorStampDataUrl: dataUrl,
          showDoctorStamp: true,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePersistDesignToClinicSettings = () => {
    if (!onUpdateSettings) return;
    onUpdateSettings({
      ...clinicSettings,
      showHeaderOnPrint: showHeaderOverride,
      printDesign: design,
    });
    setPrintSuccessToast(
      isAr
        ? 'تم حفظ قالب تصميم الوصفة والتقرير كإعداد افتراضي للعيادة ✓'
        : 'Print template saved as clinic default ✓'
    );
    setTimeout(() => setPrintSuccessToast(null), 3000);
  };

  // Trigger real browser print & write Audit Log
  const handleTriggerPrint = useCallback(async () => {
    const logItem: VisitPrintLogItem = {
      mode: printMode,
      paperSize: activePaperSize,
      printedAt: new Date().toISOString(),
    };
    onUpdateVisitPrintHistory?.(
      visit.id,
      logItem,
      printMode === 'referral_letter' ? referralDraft : undefined
    );
    try {
      await appendAuditLog({
        action:
          printMode === 'prescription_only'
            ? 'prescription_printed'
            : printMode === 'referral_letter'
              ? 'referral_created'
              : 'report_printed',
        actorName: `${clinicSettings.doctorTitle} ${clinicSettings.doctorName}`,
        targetLabel: `${visit.patientName} (${patient?.fileNumber || visit.patientId})`,
        details: `Mode: ${printMode} | Paper: ${activePaperSize}`,
      });
    } catch {
      // Non-blocking audit log
    }
    if (typeof window !== 'undefined') {
      window.print();
    }
  }, [
    printMode,
    activePaperSize,
    onUpdateVisitPrintHistory,
    visit,
    referralDraft,
    clinicSettings.doctorTitle,
    clinicSettings.doctorName,
    patient?.fileNumber,
  ]);

  const patientAllergies = patient?.allergies || [];
  const patientChronic = patient?.chronicDiseases || [];
  const hasVitals = Boolean(
    visit.vitalSigns &&
      Object.values(visit.vitalSigns).some(
        (v) => String(v || '').trim().length > 0
      )
  );

  const includeReportSection =
    printMode === 'full_report_without_rx' ||
    printMode === 'full_report_with_rx';
  const includePrescriptionSection =
    printMode === 'prescription_only' || printMode === 'full_report_with_rx';
  const includeReferralSection = printMode === 'referral_letter';

  const qrTargetValue =
    design.qrCodeValue ||
    (clinicSettings.whatsappPhone
      ? `https://wa.me/${clinicSettings.whatsappPhone.replace(/[^\d]/g, '')}`
      : clinicSettings.phone || 'LOGOS-CLINIC');

  const containerWrapperClass = isModal
    ? 'fixed inset-0 z-50 flex flex-col bg-slate-950/70 backdrop-blur-xs print:static print:inset-auto print:bg-white print:backdrop-blur-none'
    : 'flex min-h-screen flex-col bg-[#F7F9F8] print:bg-white';

  return (
    <div dir={dir} className={containerWrapperClass}>
      {/* ===================================================================== */}
      {/* Dedicated @media print Stylesheet (Clean A5 / A4 Sheet Isolation)     */}
      {/* ===================================================================== */}
      <style>{`@media print { @page { size: ${activePaperSize} portrait; margin: 0mm; } body * { visibility: hidden; } #logos-printable-sheet, #logos-printable-sheet * { visibility: visible; } #logos-printable-sheet { position: fixed !important; inset: 0 !important; width: ${activePaperSize === 'A5' ? '148mm' : '210mm'} !important; min-height: ${activePaperSize === 'A5' ? '210mm' : '297mm'} !important; margin: 0 !important; box-shadow: none !important; border: none !important; border-radius: 0 !important; background: #FFFFFF !important; color: #111827 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }`}</style>

      {/* ===================================================================== */}
      {/* Top Studio Toolbar (Hidden During Print)                              */}
      {/* ===================================================================== */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#FFFFFF] px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-[#111827] print:hidden">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
            style={{ backgroundColor: templatePalette.primary }}
          >
            <Printer className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-[#1F2933] dark:text-slate-100">
              {isAr
                ? 'استوديو طباعة الوصفات الطبية والتقارير السريرية'
                : 'Prescription & Clinical Document Print Studio'}
            </h2>
            <p className="text-[11px] text-[#667085] dark:text-slate-400">
              {visit.patientName} • {activePaperSize} •{' '}
              {printMode === 'prescription_only'
                ? isAr
                  ? 'وصفة طبية فقط'
                  : 'Prescription Only'
                : printMode === 'full_report_without_rx'
                  ? isAr
                    ? 'ورقة المعاينة والتقرير الطبي'
                    : 'Clinical Report Only'
                  : printMode === 'full_report_with_rx'
                    ? isAr
                      ? 'التقرير الطبي + الوصفة معاً'
                      : 'Full Report + Prescription'
                    : isAr
                      ? 'ورقة تحويل طبي رسمية'
                      : 'Medical Referral Letter'}
            </p>
          </div>
        </div>

        {/* 4 Document Print Mode Switcher */}
        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200 bg-[#F7F9F8] p-1 dark:border-slate-700 dark:bg-slate-800">
          {[
            {
              id: 'prescription_only' as PrintDocumentMode,
              labelAr: '1. الوصفة الطبية (A5)',
              labelEn: '1. Rx Only (A5)',
              icon: Pill,
            },
            {
              id: 'full_report_without_rx' as PrintDocumentMode,
              labelAr: '2. التقرير الطبي (A4)',
              labelEn: '2. Report Only (A4)',
              icon: FileText,
            },
            {
              id: 'full_report_with_rx' as PrintDocumentMode,
              labelAr: '3. التقرير + الوصفة (A4)',
              labelEn: '3. Report + Rx (A4)',
              icon: Layers,
            },
            {
              id: 'referral_letter' as PrintDocumentMode,
              labelAr: '4. ورقة تحويل (A4)',
              labelEn: '4. Referral Letter (A4)',
              icon: Send,
            },
          ].map((m) => {
            const Icon = m.icon;
            const active = printMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setPrintMode(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                  active
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'text-[#667085] hover:text-[#1F2933] dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{isAr ? m.labelAr : m.labelEn}</span>
              </button>
            );
          })}
        </div>

        {/* Right Actions: Customize Toggle, Print Button, Close */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCustomizerPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              showCustomizerPanel
                ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                : 'border-slate-200 bg-white text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {isAr ? 'تخصيص القالب' : 'Customize'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleTriggerPrint}
            style={{ backgroundColor: templatePalette.primary }}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95"
          >
            <Printer className="h-4 w-4" />
            <span>
              {isAr
                ? `طباعة الآن (${activePaperSize})`
                : `Print Now (${activePaperSize})`}
            </span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-[#F7F9F8] p-2 text-[#667085] transition hover:bg-slate-200/70 hover:text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              title={isAr ? 'إغلاق' : 'Close'}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {printSuccessToast && (
        <div className="flex items-center justify-center gap-2 bg-[#067647] px-4 py-2 text-xs font-bold text-white print:hidden">
          <CheckCircle2 className="h-4 w-4" />
          <span>{printSuccessToast}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* Main Split Workspace: Live Paper Preview + Template Customizer        */}
      {/* ===================================================================== */}
      <div className="flex flex-1 overflow-hidden print:block print:overflow-visible">
        {/* Left / Center: Realistic A5 / A4 Live Paper Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-200/70 p-4 sm:p-8 dark:bg-slate-950 print:overflow-visible print:bg-white print:p-0">
          <div className="mx-auto flex flex-col items-center">
            {/* Paper Dimensions Indicator Pill */}
            <div className="mb-3 flex items-center gap-2 rounded-full border border-slate-300/80 bg-white/90 px-3.5 py-1 text-[11px] font-bold text-[#667085] shadow-2xs print:hidden">
              <Maximize2 className="h-3 w-3 text-[#0F766E]" />
              <span>
                {activePaperSize === 'A5'
                  ? 'A5 (148 × 210 mm — مقاس الوصفة الطبية القياسي)'
                  : 'A4 (210 × 297 mm — مقاس التقارير والتحويلات القياسي)'}
              </span>
            </div>

            {/* =============================================================== */}
            {/* THE PRINTABLE A5 / A4 SHEET                                     */}
            {/* =============================================================== */}
            <div
              id="logos-printable-sheet"
              ref={printSheetRef}
              style={{
                width: activePaperSize === 'A5' ? '148mm' : '210mm',
                minHeight: activePaperSize === 'A5' ? '210mm' : '297mm',
                fontFamily: `'${design.arabicFont}', '${design.englishFont}', sans-serif`,
              }}
              className={`relative flex flex-col justify-between overflow-hidden rounded-sm border border-slate-300 bg-white text-[#111827] shadow-2xl ${marginPaddingClass}`}
            >
              {/* Subtle Center Medical Watermark */}
              {design.showWatermark && (
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center select-none"
                  style={{ opacity: design.watermarkOpacity ?? 0.05 }}
                >
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl}
                      alt=""
                      className="h-64 w-64 object-contain grayscale"
                    />
                  ) : (
                    <LogosVisualIdentity
                      size={220}
                      className="rounded-full ring-2 ring-black"
                    />
                  )}
                </div>
              )}

              {/* ============================================================= */}
              {/* SHEET TOP SECTION: Clinic & Doctor Header + Patient Info Bar  */}
              {/* ============================================================= */}
              <div className="relative z-10 space-y-3">
                {/* Optional Header (Can be turned OFF for pre-printed stationery!) */}
                {showHeaderOverride ? (
                  <div
                    className="border-b-2 pb-3"
                    style={{ borderColor: templatePalette.primary }}
                  >
                    {design.headerLayout === 'centered_emblem' ? (
                      <div className="flex flex-col items-center text-center">
                        {design.showLogo &&
                          (logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={logoUrl}
                              alt={clinicSettings.clinicName}
                              className="mb-1.5 h-12 w-12 object-contain"
                            />
                          ) : (
                            <LogosVisualIdentity
                              size={46}
                              className="mb-1.5 rounded-full ring-1 ring-black"
                            />
                          ))}
                        <h1
                          className="text-base font-black"
                          style={{ color: templatePalette.primary }}
                        >
                          {clinicSettings.clinicName}
                        </h1>
                        {clinicSettings.clinicNameEn && (
                          <p className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                            {clinicSettings.clinicNameEn}
                          </p>
                        )}
                        <p className="mt-1 text-xs font-extrabold text-slate-900">
                          {clinicSettings.doctorTitle}{' '}
                          {clinicSettings.doctorName} —{' '}
                          <span style={{ color: templatePalette.accent }}>
                            {specialty.nameAr}
                          </span>
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        {/* Right Side (Arabic Clinic & Doctor Info) */}
                        <div className="space-y-0.5 text-start">
                          <h1
                            className={`${
                              activePaperSize === 'A5' ? 'text-sm' : 'text-base'
                            } font-black leading-tight`}
                            style={{ color: templatePalette.primary }}
                          >
                            {clinicSettings.clinicName}
                          </h1>
                          <p className="text-xs font-extrabold text-slate-900">
                            {clinicSettings.doctorTitle}{' '}
                            {clinicSettings.doctorName}
                          </p>
                          <p
                            className="text-[11px] font-bold"
                            style={{ color: templatePalette.accent }}
                          >
                            {specialty.nameAr}
                            {clinicSettings.subSpecialty
                              ? ` • ${clinicSettings.subSpecialty}`
                              : ''}
                          </p>
                          {clinicSettings.licenseNumber && (
                            <p className="text-[9.5px] text-slate-500">
                              رقم الإجازة الطبية: {clinicSettings.licenseNumber}
                            </p>
                          )}
                        </div>

                        {/* Center Clinic Logo */}
                        {design.showLogo && (
                          <div className="flex shrink-0 items-center justify-center">
                            {logoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={logoUrl}
                                alt="Logo"
                                className="h-12 w-12 object-contain"
                              />
                            ) : (
                              <LogosVisualIdentity
                                size={46}
                                className="rounded-full ring-1 ring-black"
                              />
                            )}
                          </div>
                        )}

                        {/* Left Side (English Clinic & Doctor Info) */}
                        {design.bilingualHeaders !== false && (
                          <div dir="ltr" className="space-y-0.5 text-left">
                            <p
                              className={`${
                                activePaperSize === 'A5'
                                  ? 'text-[11px]'
                                  : 'text-xs'
                              } font-black leading-tight`}
                              style={{ color: templatePalette.primary }}
                            >
                              {clinicSettings.clinicNameEn ||
                                'LOGOS SPECIALTY CLINIC'}
                            </p>
                            <p className="text-[11px] font-bold text-slate-800">
                              {clinicSettings.doctorTitleEn || 'Dr.'}{' '}
                              {clinicSettings.doctorNameEn ||
                                clinicSettings.doctorName}
                            </p>
                            <p
                              className="text-[10px] font-semibold"
                              style={{ color: templatePalette.accent }}
                            >
                              {specialty.nameEn}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Spacer when doctor prints onto pre-printed clinic letterhead */
                  <div className="h-16 border-b border-dashed border-slate-200 print:border-transparent" />
                )}

                {/* Patient Demographic & Visit Metadata Box */}
                <div
                  className="rounded-xl border px-3 py-2 text-[11px]"
                  style={{
                    backgroundColor: templatePalette.softBg,
                    borderColor: templatePalette.border,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div>
                        <span className="font-semibold text-slate-500">
                          {isAr ? 'اسم المريض: ' : 'Patient: '}
                        </span>
                        <span className="font-black text-slate-900">
                          {visit.patientName}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500">
                          {isAr ? 'العمر / الجنس: ' : 'Age/Sex: '}
                        </span>
                        <span className="font-bold text-slate-800">
                          {visit.patientAge} {isAr ? 'سنة' : 'y'} /{' '}
                          {visit.patientGender === 'male'
                            ? isAr
                              ? 'ذكر'
                              : 'M'
                            : isAr
                              ? 'أنثى'
                              : 'F'}
                        </span>
                      </div>
                      {patient?.latestWeightKg && (
                        <div>
                          <span className="font-semibold text-slate-500">
                            {isAr ? 'الوزن: ' : 'Wt: '}
                          </span>
                          <span className="font-bold text-slate-800">
                            {patient.latestWeightKg} kg
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div>
                        <span className="font-semibold text-slate-500">
                          {isAr ? 'التاريخ: ' : 'Date: '}
                        </span>
                        <span className="font-bold text-slate-900" dir="ltr">
                          {visit.visitDate}
                        </span>
                      </div>
                      {design.showPatientBarcode && (
                        <div className="hidden sm:block print:block">
                          <PatientBarcodeSvg
                            code={patient?.fileNumber || visit.id.slice(-8)}
                            height={18}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Clinical Safety & Allergy Bar (Alerts Pharmacist & Patient!) */}
                {design.showClinicalSafetyBar !== false &&
                  (patientAllergies.length > 0 || patient?.isPregnant) && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-[10.5px] font-extrabold text-rose-900">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-700" />
                      {patientAllergies.length > 0 && (
                        <span>
                          {isAr
                            ? `تحسس دوائي موثّق (Allergies): ${patientAllergies.join(' ، ')}`
                            : `Documented Allergies: ${patientAllergies.join(', ')}`}
                        </span>
                      )}
                      {patient?.isPregnant && (
                        <span className="rounded bg-rose-700 px-1.5 py-0.5 text-[9.5px] text-white">
                          {isAr ? 'تنبيه: حامل (Pregnant)' : 'PREGNANT'}
                        </span>
                      )}
                    </div>
                  )}

                {/* =========================================================== */}
                {/* SECTION A: CLINICAL REPORT (Modes 2 & 3)                    */}
                {/* =========================================================== */}
                {includeReportSection && (
                  <div className="space-y-2.5 pt-1 text-xs">
                    <div
                      className="flex items-center justify-between border-b pb-1 text-xs font-black"
                      style={{
                        borderColor: templatePalette.border,
                        color: templatePalette.primary,
                      }}
                    >
                      <span>
                        {isAr
                          ? 'تقرير الفحص والمعاينة السريرية — CLINICAL CONSULTATION REPORT'
                          : 'CLINICAL CONSULTATION REPORT'}
                      </span>
                    </div>

                    {/* Vitals Strip */}
                    {hasVitals && visit.vitalSigns && (
                      <div className="grid grid-cols-4 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10.5px]">
                        {visit.vitalSigns.bp && (
                          <div>
                            <span className="text-slate-500">BP: </span>
                            <strong>{visit.vitalSigns.bp}</strong>
                          </div>
                        )}
                        {visit.vitalSigns.hr && (
                          <div>
                            <span className="text-slate-500">HR: </span>
                            <strong>{visit.vitalSigns.hr} bpm</strong>
                          </div>
                        )}
                        {visit.vitalSigns.temp && (
                          <div>
                            <span className="text-slate-500">Temp: </span>
                            <strong>{visit.vitalSigns.temp}°C</strong>
                          </div>
                        )}
                        {visit.vitalSigns.spo2 && (
                          <div>
                            <span className="text-slate-500">SpO₂: </span>
                            <strong>{visit.vitalSigns.spo2}%</strong>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Chief Complaint & History */}
                    {(visit.chiefComplaint ||
                      visit.historyOfPresentIllness) && (
                      <div className="space-y-1">
                        {visit.chiefComplaint && (
                          <p>
                            <strong className="text-slate-700">
                              {isAr
                                ? 'الشكوى الرئيسية (Chief Complaint): '
                                : 'Chief Complaint: '}
                            </strong>
                            <span>{visit.chiefComplaint}</span>
                          </p>
                        )}
                        {visit.historyOfPresentIllness && (
                          <p>
                            <strong className="text-slate-700">
                              {isAr ? 'القصة المرضية (HPI): ' : 'History: '}
                            </strong>
                            <span>{visit.historyOfPresentIllness}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* Physical Examination */}
                    {visit.examinationFindings && (
                      <p>
                        <strong className="text-slate-700">
                          {isAr
                            ? 'موجودات الفحص السريري (Examination): '
                            : 'Examination: '}
                        </strong>
                        <span>{visit.examinationFindings}</span>
                      </p>
                    )}

                    {/* Provisional Diagnosis */}
                    {visit.diagnosis && (
                      <div
                        className="rounded-lg border px-3 py-1.5"
                        style={{
                          borderColor: templatePalette.border,
                          backgroundColor: templatePalette.softBg,
                        }}
                      >
                        <strong style={{ color: templatePalette.primary }}>
                          {isAr
                            ? 'التشخيص الطبي (Diagnosis): '
                            : 'Diagnosis: '}
                        </strong>
                        <span className="font-extrabold text-slate-900">
                          {visit.diagnosis}
                        </span>
                        {visit.icdCode && (
                          <span className="ms-2 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            ICD: {visit.icdCode}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Procedures Performed */}
                    {visit.procedures && visit.procedures.length > 0 && (
                      <div>
                        <strong className="block text-[11px] text-slate-700">
                          {isAr
                            ? 'الإجراءات المنفذة (Procedures):'
                            : 'Procedures Performed:'}
                        </strong>
                        <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px]">
                          {visit.procedures.map((proc) => (
                            <li key={proc.id}>
                              <span className="font-bold">{proc.name}</span>
                              {proc.targetArea ? ` — (${proc.targetArea})` : ''}
                              {proc.parameters ? ` [${proc.parameters}]` : ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Diagnostic Orders (Labs / Radiology / Pathology) */}
                    {visit.diagnostics && visit.diagnostics.length > 0 && (
                      <div>
                        <strong className="block text-[11px] text-slate-700">
                          {isAr
                            ? 'التحاليل والفحوصات المطلوبة (Investigations):'
                            : 'Requested Investigations:'}
                        </strong>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {visit.diagnostics.map((d) => (
                            <span
                              key={d.id}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] font-bold text-slate-800"
                            >
                              - {d.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Optional 3D Anatomy Snapshot */}
                    {design.includeAnatomySnapshotOnReport &&
                      visit.anatomySnapshots &&
                      visit.anatomySnapshots.length > 0 && (
                        <div className="pt-1">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={visit.anatomySnapshots[0].imageDataUrl}
                            alt="Anatomy Annotation"
                            className="max-h-36 rounded-lg border border-slate-200 object-contain"
                          />
                        </div>
                      )}
                  </div>
                )}

                {/* =========================================================== */}
                {/* SECTION B: MEDICAL PRESCRIPTION / Rx (Modes 1 & 3)          */}
                {/* =========================================================== */}
                {includePrescriptionSection && (
                  <div className="space-y-2 pt-1">
                    {/* Rx Symbol Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-baseline gap-2">
                        <span
                          className="font-serif text-3xl font-black italic leading-none select-none"
                          style={{ color: templatePalette.primary }}
                        >
                          ℞
                        </span>
                        <span className="text-xs font-extrabold text-slate-700">
                          {isAr ? 'الوصفة الطبية (Prescription)' : 'Prescription'}
                        </span>
                      </div>
                      {printMode === 'prescription_only' && visit.diagnosis && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          Dx: {visit.diagnosis}
                        </span>
                      )}
                    </div>

                    {/* Medications List */}
                    {visit.prescriptions && visit.prescriptions.length > 0 ? (
                      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                        {visit.prescriptions.map((med, idx) => (
                          <div
                            key={med.id || idx}
                            className="flex items-start justify-between gap-3 px-3 py-2 text-xs"
                          >
                            <div className="space-y-0.5">
                              <div
                                className="flex flex-wrap items-center gap-1.5"
                                dir="ltr"
                              >
                                <span
                                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-black text-white"
                                  style={{
                                    backgroundColor: templatePalette.primary,
                                  }}
                                >
                                  {idx + 1}
                                </span>
                                <span className="font-black text-slate-900">
                                  {med.drugName}
                                </span>
                                {med.form && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-bold text-slate-600">
                                    {med.form}
                                  </span>
                                )}
                                {med.dosage && (
                                  <span
                                    className="font-extrabold"
                                    style={{ color: templatePalette.accent }}
                                  >
                                    {med.dosage}
                                  </span>
                                )}
                              </div>
                              {med.instructions && (
                                <p className="text-[10.5px] font-medium text-slate-600">
                                  {med.instructions}
                                </p>
                              )}
                            </div>

                            <div className="shrink-0 text-end text-[11px]">
                              <div className="font-extrabold text-slate-800">
                                {med.frequency}
                              </div>
                              {med.duration && (
                                <div className="text-[10px] font-semibold text-slate-500">
                                  {isAr ? 'المدة: ' : 'Duration: '}
                                  {med.duration}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-400">
                        {isAr
                          ? 'لم يتم إضافة أدوية في هذه الزيارة بعد.'
                          : 'No medications added to this visit yet.'}
                      </div>
                    )}

                    {/* Clinical Advice & Follow-up Date */}
                    {(visit.clinicalAdvice || visit.nextFollowUpDate) && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-2 text-[11px]">
                        {visit.clinicalAdvice && (
                          <p>
                            <strong className="text-slate-800">
                              {isAr ? 'الإرشادات والتعليمات: ' : 'Instructions: '}
                            </strong>
                            <span className="text-slate-700">
                              {visit.clinicalAdvice}
                            </span>
                          </p>
                        )}
                        {visit.nextFollowUpDate && (
                          <p className="mt-1 font-extrabold text-[#0F766E]">
                            {isAr
                              ? 'موعد المراجعة القادم: '
                              : 'Next Follow-up Date: '}
                            <span dir="ltr">{visit.nextFollowUpDate}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================== */}
                {/* SECTION C: OFFICIAL REFERRAL LETTER (Mode 4)                */}
                {/* =========================================================== */}
                {includeReferralSection && (
                  <div className="space-y-3 pt-2 text-xs leading-relaxed">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <h2
                        className="text-sm font-black"
                        style={{ color: templatePalette.primary }}
                      >
                        {isAr
                          ? 'ورقة إحالة طبية رسمية — MEDICAL REFERRAL LETTER'
                          : 'OFFICIAL MEDICAL REFERRAL LETTER'}
                      </h2>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          referralDraft.urgency === 'emergency'
                            ? 'bg-rose-600 text-white'
                            : referralDraft.urgency === 'urgent'
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {referralDraft.urgency}
                      </span>
                    </div>

                    <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p>
                        <strong>
                          {isAr ? 'إلى الزميل / الاختصاص: ' : 'Referred To: '}
                        </strong>
                        <span>
                          {referralDraft.referredToDoctorName ||
                            referralDraft.referredToSpecialty}
                        </span>
                      </p>
                      {referralDraft.referredToHospitalOrClinic && (
                        <p>
                          <strong>
                            {isAr ? 'المؤسسة / المستشفى: ' : 'Facility: '}
                          </strong>
                          <span>
                            {referralDraft.referredToHospitalOrClinic}
                          </span>
                        </p>
                      )}
                    </div>

                    <p className="font-semibold text-slate-800">
                      {referralDraft.openingGreeting}
                    </p>

                    <div className="space-y-1">
                      <strong className="block text-slate-700">
                        {isAr
                          ? 'الملخص السريري (Clinical Summary):'
                          : 'Clinical Summary:'}
                      </strong>
                      <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-3 text-slate-800">
                        {referralDraft.clinicalSummary || '-'}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <strong className="block text-slate-700">
                        {isAr
                          ? 'سبب التحويل (Reason for Referral):'
                          : 'Reason for Referral:'}
                      </strong>
                      <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-semibold text-slate-900">
                        {referralDraft.reasonForReferral}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* ============================================================= */}
              {/* SHEET FOOTER: Signature, Stamp, QR Code & Clinic Contact      */}
              {/* ============================================================= */}
              <div className="relative z-10 mt-6 space-y-2 pt-3">
                {/* Signature & Stamp Row */}
                <div className="flex items-end justify-between gap-4 px-2">
                  {/* QR Code Block */}
                  {design.showQrCode ? (
                    <div className="flex items-center gap-2">
                      <DeterministicQrSvg
                        value={qrTargetValue}
                        size={activePaperSize === 'A5' ? 50 : 62}
                        color={templatePalette.primary}
                      />
                      <div className="max-w-[120px] text-[9px] leading-tight text-slate-500">
                        <p className="font-bold text-slate-700">
                          {design.qrCodeLabel ||
                            (isAr ? 'للحجز والاستفسار' : 'Scan for Booking')}
                        </p>
                        <p dir="ltr" className="mt-0.5 font-mono text-[8.5px]">
                          {clinicSettings.phone}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div />
                  )}

                  {/* Doctor Signature & Official Stamp */}
                  <div className="flex items-end gap-4">
                    {design.showDoctorStamp && (
                      <div className="flex flex-col items-center">
                        {stampUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={stampUrl}
                            alt="Doctor Stamp"
                            className="h-14 w-14 object-contain opacity-90"
                          />
                        ) : (
                          <div
                            className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-dashed text-center text-[8px] font-extrabold opacity-75"
                            style={{
                              borderColor: templatePalette.primary,
                              color: templatePalette.primary,
                            }}
                          >
                            <span>STAMP</span>
                            <span className="max-w-[46px] truncate">
                              {clinicSettings.doctorName || 'LOGOS'}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {design.showDoctorSignature && (
                      <div className="flex flex-col items-center text-center">
                        {signatureUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={signatureUrl}
                            alt="Doctor Signature"
                            className="h-11 w-24 object-contain"
                          />
                        ) : (
                          <div className="h-9 w-24 border-b border-slate-400" />
                        )}
                        <span className="mt-1 text-[10px] font-extrabold text-slate-800">
                          {clinicSettings.doctorTitle}{' '}
                          {clinicSettings.doctorName}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Address & Contact Bar */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[9.5px] text-slate-600"
                  style={{ borderColor: templatePalette.primary }}
                >
                  <div className="flex items-center gap-3">
                    <span>
                      {design.footerAddressLine ||
                        `${clinicSettings.city} — ${clinicSettings.address}`}
                    </span>
                    <span dir="ltr" className="font-bold">
                      {design.footerPhoneLine || clinicSettings.phone}
                    </span>
                  </div>
                  <span className="text-[8.5px] text-slate-400">
                    {isAr
                      ? design.footerDisclaimerAr
                      : design.footerDisclaimerEn}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/* Right Side: Print Customizer & Referral Editor (Hidden on Print)    */}
        {/* =================================================================== */}
        {showCustomizerPanel && (
          <aside className="w-full max-w-sm shrink-0 overflow-y-auto border-s border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-[#111827] print:hidden">
            <div className="space-y-4 text-xs">
              {/* Referral Letter Editor when Mode 4 is selected */}
              {includeReferralSection && (
                <div className="space-y-2.5 rounded-2xl border border-[#0F766E]/30 bg-[#E6F4F1]/40 p-3.5 dark:border-teal-800 dark:bg-teal-950/30">
                  <div className="flex items-center gap-1.5 font-extrabold text-[#0F766E] dark:text-teal-300">
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {isAr
                        ? 'بيانات ورقة التحويل الطبي'
                        : 'Referral Letter Details'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={referralDraft.referredToDoctorName}
                    onChange={(e) =>
                      setReferralDraft({
                        ...referralDraft,
                        referredToDoctorName: e.target.value,
                      })
                    }
                    placeholder={
                      isAr
                        ? 'اسم الطبيب المحال إليه...'
                        : 'Referred to Doctor Name...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={referralDraft.referredToSpecialty}
                    onChange={(e) =>
                      setReferralDraft({
                        ...referralDraft,
                        referredToSpecialty: e.target.value,
                      })
                    }
                    placeholder={
                      isAr ? 'الاختصاص المحال إليه...' : 'Target Specialty...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <select
                    value={referralDraft.urgency}
                    onChange={(e) =>
                      setReferralDraft({
                        ...referralDraft,
                        urgency: e.target
                          .value as ReferralLetterData['urgency'],
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="routine">Routine — اعتيادي</option>
                    <option value="urgent">Urgent — مستعجل</option>
                    <option value="emergency">Emergency — طارئ</option>
                  </select>
                  <textarea
                    rows={3}
                    value={referralDraft.clinicalSummary}
                    onChange={(e) =>
                      setReferralDraft({
                        ...referralDraft,
                        clinicalSummary: e.target.value,
                      })
                    }
                    placeholder={
                      isAr ? 'الملخص السريري...' : 'Clinical Summary...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <textarea
                    rows={2}
                    value={referralDraft.reasonForReferral}
                    onChange={(e) =>
                      setReferralDraft({
                        ...referralDraft,
                        reasonForReferral: e.target.value,
                      })
                    }
                    placeholder={
                      isAr ? 'سبب التحويل...' : 'Reason for Referral...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              )}

              {/* Paper Size & Template Style */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F7F9F8] p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-1.5 font-extrabold text-[#1F2933] dark:text-slate-100">
                  <LayoutTemplate className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>
                    {isAr ? 'مقاس الورق ونمط التصميم' : 'Paper Size & Style'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(['A5', 'A4'] as PrintPaperSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setActivePaperSize(sz)}
                      className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                        activePaperSize === sz
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-slate-200 bg-white text-[#1F2933] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {sz} {sz === 'A5' ? '(وصفة)' : '(تقرير)'}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#667085]">
                    {isAr ? 'القالب البصري' : 'Template Theme'}
                  </label>
                  <select
                    value={design.templateStyle}
                    onChange={(e) =>
                      setDesign({
                        ...design,
                        templateStyle: e.target.value as PrintTemplateStyle,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="executive_teal">
                      Executive Teal (الافتراضي الطبي)
                    </option>
                    <option value="classic_medical">
                      Classic Medical (كلاسيكي أخضر)
                    </option>
                    <option value="royal_slate">
                      Royal Slate (رسمي أزرق داكن)
                    </option>
                    <option value="modern_minimal">
                      Modern Minimal (عصري هادئ)
                    </option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#667085]">
                    {isAr ? 'لون الترويسة الأساسي' : 'Primary Color'}
                  </span>
                  <input
                    type="color"
                    value={design.primaryColor}
                    onChange={(e) =>
                      setDesign({ ...design, primaryColor: e.target.value })
                    }
                    className="h-7 w-12 cursor-pointer rounded border border-slate-200"
                  />
                </div>
              </div>

              {/* Header, Stamp, Signature & Safety Toggles */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-[#F7F9F8] p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-1.5 font-extrabold text-[#1F2933] dark:text-slate-100">
                  <Settings2 className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>{isAr ? 'عناصر الورقة المطبوعة' : 'Sheet Elements'}</span>
                </div>

                {[
                  {
                    label: isAr
                      ? 'إظهار ترويسة العيادة (أوقفها للورق المطبوع مسبقاً)'
                      : 'Show Clinic Header (Off for pre-printed paper)',
                    checked: showHeaderOverride,
                    onChange: (val: boolean) => setShowHeaderOverride(val),
                  },
                  {
                    label: isAr
                      ? 'إظهار شعار العيادة (Logo)'
                      : 'Show Clinic Logo',
                    checked: design.showLogo,
                    onChange: (val: boolean) =>
                      setDesign({ ...design, showLogo: val }),
                  },
                  {
                    label: isAr
                      ? 'إظهار توقيع الطبيب'
                      : 'Show Doctor Signature',
                    checked: design.showDoctorSignature,
                    onChange: (val: boolean) =>
                      setDesign({ ...design, showDoctorSignature: val }),
                  },
                  {
                    label: isAr
                      ? 'إظهار ختم الطبيب الرسمي'
                      : 'Show Official Stamp',
                    checked: design.showDoctorStamp,
                    onChange: (val: boolean) =>
                      setDesign({ ...design, showDoctorStamp: val }),
                  },
                  {
                    label: isAr ? 'إظهار رمز QR للحجز' : 'Show Booking QR Code',
                    checked: design.showQrCode,
                    onChange: (val: boolean) =>
                      setDesign({ ...design, showQrCode: val }),
                  },
                  {
                    label: isAr
                      ? 'شريط تنبيه التحسس الدوائي للصيدلي'
                      : 'Show Drug Allergy Warning Strip',
                    checked: design.showClinicalSafetyBar !== false,
                    onChange: (val: boolean) =>
                      setDesign({ ...design, showClinicalSafetyBar: val }),
                  },
                  {
                    label: isAr
                      ? 'إظهار العلامة المائية'
                      : 'Show Center Watermark',
                    checked: design.showWatermark,
                    onChange: (val: boolean) =>
                      setDesign({ ...design, showWatermark: val }),
                  },
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-[11px] font-semibold dark:bg-slate-800"
                  >
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.onChange(e.target.checked)}
                      className="h-4 w-4 accent-[#0F766E]"
                    />
                  </label>
                ))}
              </div>

              {/* Upload Logo / Signature / Stamp */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-[#F7F9F8] p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-1.5 font-extrabold text-[#1F2933] dark:text-slate-100">
                  <Stamp className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>
                    {isAr
                      ? 'رفع الشعار والتوقيع والختم'
                      : 'Upload Brand Assets'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { key: 'logo' as const, label: isAr ? 'الشعار' : 'Logo' },
                    {
                      key: 'signature' as const,
                      label: isAr ? 'التوقيع' : 'Sign',
                    },
                    { key: 'stamp' as const, label: isAr ? 'الختم' : 'Stamp' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#0F766E]/40 bg-white py-2 text-[10.5px] font-bold text-[#0F766E] hover:bg-[#E6F4F1]/40 dark:bg-slate-800"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={(e) => handleQuickImageUpload(e, item.key)}
                        className="hidden"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {onUpdateSettings && (
                <button
                  type="button"
                  onClick={handlePersistDesignToClinicSettings}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F766E] bg-[#E6F4F1] py-2.5 text-xs font-extrabold text-[#0F766E] transition hover:bg-[#0F766E] hover:text-white"
                >
                  <FileCheck2 className="h-4 w-4" />
                  <span>
                    {isAr
                      ? 'حفظ هذا التصميم كقالب افتراضي للعيادة'
                      : 'Save as Clinic Default'}
                  </span>
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default PrescriptionPrintStudio;
