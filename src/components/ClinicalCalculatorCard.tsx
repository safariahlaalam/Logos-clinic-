// src/components/ClinicalCalculatorCard.tsx
"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { SPECIALTIES_CONFIG, SPECIALTY_CATEGORIES } from "@/config/specialties";
import {
  MEDICAL_CALCULATORS_REGISTRY,
  ClinicalCalculatorDefinition,
  CalculatorOutput,
  PatientClinicalContext,
  CalculationAuditRecord,
  autoPopulateCalculatorInputs,
  runClinicalCalculator,
  createCalculationAuditRecord,
} from "@/lib/clinical-calculators";

type NavTab =
  | "my_specialty"
  | "universal"
  | "dental"
  | "all"
  | "favorites"
  | "recent";

export interface ClinicalCalculatorCardProps {
  specialtyId?: string;
  clinicName?: string;
  physicianName?: string;
  physicianId?: string;
  patientName?: string;
  patientContext?: PatientClinicalContext | null;
  readOnly?: boolean;
  onSaveToRecord?: (record: CalculationAuditRecord) => void;
  onInsertToNotes?: (formattedText: string) => void;
}

const STORAGE_KEYS = {
  FAVORITES: "logos_calc_favorites_v1",
  RECENT: "logos_calc_recent_v1",
  HISTORY: "logos_calc_audit_history_v1",
} as const;

function safeReadJsonArray<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // تجاهل في وضع التصفح الخاص
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function ClinicalCalculatorCard({
  specialtyId = "internal_general",
  clinicName = "Logos Clinic",
  physicianName = "الطبيب المعالج",
  physicianId = "doc_primary",
  patientName,
  patientContext,
  readOnly = false,
  onSaveToRecord,
  onInsertToNotes,
}: ClinicalCalculatorCardProps) {
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [activeTab, setActiveTab] = useState<NavTab>("my_specialty");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSpecialty, setFilterSpecialty] = useState<string>(specialtyId);
  const [selectedCalcId, setSelectedCalcId] = useState<string>("");

  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [autoFilledKeys, setAutoFilledKeys] = useState<string[]>([]);
  const [output, setOutput] = useState<CalculatorOutput | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [savedHistory, setSavedHistory] = useState<CalculationAuditRecord[]>([]);

  // مزامنة التخصص المختار عند تغييره من الواجهة الرئيسية
  useEffect(() => {
    if (specialtyId) {
      setFilterSpecialty(specialtyId);
    }
  }, [specialtyId]);

  // تحميل المفضلة والمستخدمة مؤخراً وسجل الحسابات بأمان
  useEffect(() => {
    setFavorites(safeReadJsonArray<string>(STORAGE_KEYS.FAVORITES));
    setRecentIds(safeReadJsonArray<string>(STORAGE_KEYS.RECENT));
    setSavedHistory(safeReadJsonArray<CalculationAuditRecord>(STORAGE_KEYS.HISTORY));
  }, []);

  // قائمة الحاسبات المفلترة حسب التبويب والبحث والتخصص
  const filteredCalculators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return MEDICAL_CALCULATORS_REGISTRY.filter((calc) => {
      // البحث بالاسم والوصف والتصنيف بالعربية والإنجليزية
      if (q) {
        const haystack = [
          calc.name.ar,
          calc.name.en,
          calc.description.ar,
          calc.description.en,
          calc.subCategory.ar,
          calc.subCategory.en,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (activeTab === "universal") return calc.category === "universal";
      if (activeTab === "dental") return calc.category === "dental";
      if (activeTab === "favorites") return favorites.includes(calc.id);
      if (activeTab === "recent") return recentIds.includes(calc.id);

      if (activeTab === "my_specialty") {
        const targetSpec = filterSpecialty || specialtyId;
        if (!targetSpec || targetSpec === "all") return true;
        // إذا كان التخصص طب أسنان، نعرض حاسبات الأسنان المرتبطة + العامة
        return (
          calc.specialties.includes(targetSpec) ||
          (calc.category === "universal" && calc.specialties.includes("all"))
        );
      }

      return true;
    }).sort((a, b) => {
      // ترتيب حاسبات التخصص المحددة أولاً قبل الحاسبات العامة
      const targetSpec = filterSpecialty || specialtyId;
      const aSpecMatch = a.specialties.includes(targetSpec) ? 1 : 0;
      const bSpecMatch = b.specialties.includes(targetSpec) ? 1 : 0;
      if (aSpecMatch !== bSpecMatch) return bSpecMatch - aSpecMatch;

      if (activeTab === "recent") {
        return recentIds.indexOf(a.id) - recentIds.indexOf(b.id);
      }
      return 0;
    });
  }, [activeTab, searchQuery, favorites, recentIds, filterSpecialty, specialtyId]);

  // الحاسبة النشطة حالياً
  const activeCalculator: ClinicalCalculatorDefinition | undefined = useMemo(() => {
    if (selectedCalcId) {
      const foundInFiltered = filteredCalculators.find((c) => c.id === selectedCalcId);
      if (foundInFiltered) return foundInFiltered;
      const foundGlobal = MEDICAL_CALCULATORS_REGISTRY.find((c) => c.id === selectedCalcId);
      if (foundGlobal && searchQuery.trim()) return foundGlobal;
    }
    return filteredCalculators[0] || MEDICAL_CALCULATORS_REGISTRY[0];
  }, [selectedCalcId, filteredCalculators, searchQuery]);

  // التعبئة التلقائية الذكية للحقول عند اختيار حاسبة أو تغيّر بيانات المريض
  useEffect(() => {
    if (!activeCalculator) return;

    const populated = autoPopulateCalculatorInputs(activeCalculator.id, patientContext);
    const importedKeys: string[] = [];

    if (patientContext) {
      for (const field of activeCalculator.inputs) {
        if (field.patientFieldMap) {
          const val = patientContext[field.patientFieldMap];
          if (val !== undefined && val !== null && val !== "") {
            importedKeys.push(field.key);
          }
        }
      }
    }

    setFormValues(populated);
    setAutoFilledKeys(importedKeys);
    setOutput(null);
    setSaveFeedback(null);
  }, [activeCalculator, patientContext]);

  const toggleFavorite = useCallback((calcId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(calcId)
        ? prev.filter((id) => id !== calcId)
        : [calcId, ...prev];
      safeWriteJson(STORAGE_KEYS.FAVORITES, next);
      return next;
    });
  }, []);

  const recordRecentUsage = useCallback((calcId: string) => {
    setRecentIds((prev) => {
      const next = [calcId, ...prev.filter((id) => id !== calcId)].slice(0, 12);
      safeWriteJson(STORAGE_KEYS.RECENT, next);
      return next;
    });
  }, []);

  const handleFieldChange = (key: string, value: unknown) => {
    setFormValues((prev) => ({ ...prev, [key]: value }));
    setSaveFeedback(null);
  };

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeCalculator) return;

    const result = runClinicalCalculator(activeCalculator.id, formValues);
    setOutput(result);
    setSaveFeedback(null);
    recordRecentUsage(activeCalculator.id);
  };

  const handleSaveToPatientRecord = () => {
    if (!activeCalculator || !output || !output.valid || readOnly) return;

    const record = createCalculationAuditRecord({
      patientId: patientContext?.patientId || patientName || "walk_in_patient",
      physicianId,
      calculatorId: activeCalculator.id,
      inputs: formValues,
      output,
    });

    if (!record) return;

    setSavedHistory((prev) => {
      const next = [record, ...prev].slice(0, 50);
      safeWriteJson(STORAGE_KEYS.HISTORY, next);
      return next;
    });

    if (onSaveToRecord) {
      onSaveToRecord(record);
    }

    setSaveFeedback(
      lang === "ar"
        ? "تم حفظ النتيجة في السجل الطبي للمريض بنجاح."
        : "Saved to patient medical record."
    );
  };

  const handleInsertToNotes = () => {
    if (!activeCalculator || !output || !output.valid || !onInsertToNotes) return;
    const summary = `[${activeCalculator.name.ar}]: ${output.primaryValue} ${
      output.unit || ""
    } — ${output.interpretation.ar}`;
    onInsertToNotes(summary);
    setSaveFeedback(
      lang === "ar"
        ? "تم إدراج النتيجة في ملاحظات الزيارة."
        : "Inserted into consultation notes."
    );
  };

  const handlePrintPdf = () => {
    if (!activeCalculator || !output || !output.valid || typeof window === "undefined") {
      return;
    }

    const printWin = window.open("", "_blank", "width=760,height=840");
    if (!printWin) return;

    const inputsRows = activeCalculator.inputs
      .map((field) => {
        const val = formValues[field.key];
        const displayVal =
          typeof val === "boolean"
            ? val
              ? lang === "ar"
                ? "نعم"
                : "Yes"
              : lang === "ar"
              ? "لا"
              : "No"
            : String(val ?? "—");
        return `<tr>
          <td style="padding:8px;border:1px solid #d1d5db;">${escapeHtml(
            field.label[lang]
          )}</td>
          <td style="padding:8px;border:1px solid #d1d5db;font-weight:bold;">${escapeHtml(
            displayVal
          )} ${escapeHtml(field.unit || "")}</td>
        </tr>`;
      })
      .join("");

    const secondaryHtml =
      output.secondaryResults && output.secondaryResults.length > 0
        ? output.secondaryResults
            .map(
              (s) =>
                `<p style="margin:4px 0;"><strong>${escapeHtml(
                  s.label[lang]
                )}:</strong> ${escapeHtml(String(s.value))} ${escapeHtml(
                  s.unit || ""
                )}</p>`
            )
            .join("")
        : "";

    const refsHtml = activeCalculator.references
      .map((r) => `<li>${escapeHtml(r)}</li>`)
      .join("");

    const dir = lang === "ar" ? "rtl" : "ltr";
    const nowStr = new Date().toLocaleString(lang === "ar" ? "ar-IQ" : "en-US");

    printWin.document.write(`<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(activeCalculator.name[lang])}</title>
  <style>
    body { font-family: Tahoma, Arial, sans-serif; color: #1E2925; padding: 24px; line-height: 1.6; }
    .header { border-bottom: 2px solid #236B58; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; }
    .box { background: #F4F7F5; border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px; margin: 14px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    .footer { margin-top: 28px; font-size: 12px; color: #475569; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h2 style="margin:0;color:#236B58;">${escapeHtml(clinicName)}</h2>
      <div>${escapeHtml(physicianName)}</div>
    </div>
    <div style="text-align:${lang === "ar" ? "left" : "right"};font-size:13px;">
      <div><strong>${lang === "ar" ? "المريض:" : "Patient:"}</strong> ${escapeHtml(
      patientName || (lang === "ar" ? "مراجع العيادة" : "Outpatient")
    )}</div>
      <div>${escapeHtml(nowStr)}</div>
    </div>
  </div>

  <h3 style="margin-bottom:4px;">${escapeHtml(activeCalculator.name[lang])}</h3>
  <p style="color:#475569;margin-top:0;">${escapeHtml(
    activeCalculator.description[lang]
  )}</p>

  <table>
    <thead>
      <tr style="background:#e2e8f0;">
        <th style="padding:8px;border:1px solid #d1d5db;text-align:start;">${
          lang === "ar" ? "المعطى السريري" : "Clinical Parameter"
        }</th>
        <th style="padding:8px;border:1px solid #d1d5db;text-align:start;">${
          lang === "ar" ? "القيمة" : "Value"
        }</th>
      </tr>
    </thead>
    <tbody>${inputsRows}</tbody>
  </table>

  <div class="box">
    <div style="font-size:13px;color:#236B58;">${
      lang === "ar" ? "النتيجة المحسوبة" : "Calculated Result"
    }</div>
    <div style="font-size:24px;font-weight:bold;margin:4px 0;">
      ${escapeHtml(String(output.primaryValue))} ${escapeHtml(output.unit || "")}
    </div>
    ${secondaryHtml}
    <p style="margin-top:8px;"><strong>${
      lang === "ar" ? "التفسير السريري:" : "Clinical Interpretation:"
    }</strong> ${escapeHtml(output.interpretation[lang])}</p>
  </div>

  <div style="font-size:13px;">
    <p><strong>${
      lang === "ar" ? "المعادلة / المنهجية:" : "Formula / Version:"
    }</strong> ${escapeHtml(activeCalculator.formulaVersion[lang])}</p>
    <p><strong>${
      lang === "ar" ? "تنبيهات السلامة السريرية:" : "Clinical Safety Note:"
    }</strong> ${escapeHtml(activeCalculator.clinicalSafetyNotes[lang])}</p>
    <div><strong>${
      lang === "ar" ? "المراجع العلمية:" : "Scientific References:"
    }</strong><ul>${refsHtml}</ul></div>
  </div>

  <div class="footer">
    Logos Clinic — Clinical Decision Support Module (For licensed physician use only)
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    printWin.document.close();
  };

  const isAr = lang === "ar";
  const isFav = activeCalculator ? favorites.includes(activeCalculator.id) : false;

  const severityStyles: Record<string, string> = {
    normal: "bg-emerald-50 border-emerald-300 text-emerald-900",
    info: "bg-sky-50 border-sky-300 text-sky-900",
    warning: "bg-amber-50 border-amber-300 text-amber-950",
    danger: "bg-rose-50 border-rose-300 text-rose-950",
  };

  const toolTypeLabels: Record<string, { ar: string; en: string }> = {
    calculator: { ar: "حاسبة سريرية", en: "Clinical Calculator" },
    screening: { ar: "أداة فحص/مسح", en: "Screening Tool" },
    risk_score: { ar: "مقياس خطورة", en: "Risk Score" },
    diagnostic_criteria: { ar: "معايير تقييم", en: "Assessment Criteria" },
    dosing: { ar: "معايرة جرعات", en: "Dosing Calculator" },
  };

  return (
    <section
      dir={isAr ? "rtl" : "ltr"}
      className="bg-white rounded-2xl border border-[#D8E2DD] shadow-sm overflow-hidden"
    >
      {/* شريط العنوان العلوي */}
      <div className="bg-[#236B58] text-white px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 font-bold text-lg">
            Rx
          </span>
          <div>
            <h2 className="font-bold text-base sm:text-lg leading-tight">
              {isAr
                ? "وحدة الحاسبات السريرية والأدوات الطبية"
                : "Medical Calculators & Clinical Tools"}
            </h2>
            <p className="text-xs text-emerald-100">
              {isAr
                ? "أدوات العيادات الخارجية المعتمدة علمياً + التكامل الذكي مع ملف المريض"
                : "Validated Outpatient Clinical Tools + Smart Patient Record Sync"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {patientName && (
            <span className="text-xs bg-white/15 px-2.5 py-1 rounded-full">
              {isAr ? `المريض: ${patientName}` : `Patient: ${patientName}`}
            </span>
          )}
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === "ar" ? "en" : "ar"))}
            className="px-3 py-1 rounded-lg bg-white text-[#236B58] font-bold text-xs hover:bg-emerald-50 transition"
          >
            {isAr ? "English" : "العربية"}
          </button>
        </div>
      </div>

      {/* شريط التنقل الرئيسي (Medical Tools Navigation) */}
      <div className="bg-[#F4F7F5] border-b border-[#D8E2DD] px-3 py-2 flex flex-wrap gap-1.5">
        {(
          [
            { id: "my_specialty", ar: "اختصاصي", en: "My Specialty" },
            { id: "universal", ar: "الحاسبات العامة", en: "General Calculators" },
            { id: "dental", ar: "حاسبات الأسنان", en: "Dental Calculators" },
            { id: "all", ar: "جميع الحاسبات", en: "All Calculators" },
            {
              id: "favorites",
              ar: `المفضلة (${favorites.length})`,
              en: `Favorites (${favorites.length})`,
            },
            {
              id: "recent",
              ar: `المستخدمة مؤخراً (${recentIds.length})`,
              en: `Recently Used (${recentIds.length})`,
            },
          ] as Array<{ id: NavTab; ar: string; en: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                active
                  ? "bg-[#236B58] text-white shadow-xs"
                  : "bg-white text-[#1E2925] border border-[#D8E2DD] hover:bg-emerald-50/60"
              }`}
            >
              {isAr ? tab.ar : tab.en}
            </button>
          );
        })}
      </div>

      {/* شريط البحث وتصفية التخصص */}
      <div className="p-3.5 border-b border-[#E5ECE8] grid grid-cols-1 md:grid-cols-12 gap-2.5 bg-white">
        <div className="md:col-span-7 relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isAr
                ? "ابحث بالاسم (مثل: eGFR, BMI, الحمل, البنج, FIB-4, بولتون...)"
                : "Search calculators by name (e.g., eGFR, BMI, CHA2DS2, Dental...)"
            }
            className="w-full rounded-xl border border-[#CBD5D0] bg-[#F9FBFA] px-3.5 py-2 text-sm focus:outline-none focus:border-[#236B58]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className={`absolute top-1/2 -translate-y-1/2 ${
                isAr ? "left-3" : "right-3"
              } text-xs text-slate-500 hover:text-slate-800`}
            >
              ✕
            </button>
          )}
        </div>

        <div className="md:col-span-5">
          <select
            value={filterSpecialty}
            onChange={(e) => {
              setFilterSpecialty(e.target.value);
              if (activeTab !== "my_specialty") setActiveTab("my_specialty");
            }}
            aria-label={isAr ? "تصفية حسب التخصص الطبي" : "Filter by medical specialty"}
            className="w-full rounded-xl border border-[#CBD5D0] bg-[#F9FBFA] px-3 py-2 text-sm focus:outline-none focus:border-[#236B58]"
          >
            <option value="all">
              {isAr ? "كل التخصصات (43 تخصصاً)" : "All 43 Medical & Dental Specialties"}
            </option>
            {Object.entries(SPECIALTY_CATEGORIES).map(([catKey, catLabel]) => (
              <optgroup key={catKey} label={catLabel}>
                {Object.values(SPECIALTIES_CONFIG)
                  .filter((s) => s.category === catKey)
                  .map((spec) => (
                    <option key={spec.id} value={spec.id}>
                      {spec.nameAr}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      {/* الجسم الرئيسي: قائمة الحاسبات + منطقة الحساب والنتائج */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* القائمة الجانبية للحاسبات */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-e border-[#E5ECE8] max-h-[340px] lg:max-h-[680px] overflow-y-auto divide-y divide-[#EEF3F0] bg-[#FAFDFB]">
          {filteredCalculators.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              {isAr
                ? "لا توجد حاسبات مطابقة لخيار البحث الحالي."
                : "No calculators match the current filter."}
            </div>
          ) : (
            filteredCalculators.map((calc) => {
              const isSelected = activeCalculator?.id === calc.id;
              const fav = favorites.includes(calc.id);
              return (
                <div
                  key={calc.id}
                  onClick={() => setSelectedCalcId(calc.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setSelectedCalcId(calc.id);
                  }}
                  className={`p-3 cursor-pointer transition flex items-start justify-between gap-2 ${
                    isSelected
                      ? "bg-[#236B58]/10 border-s-4 border-[#236B58]"
                      : "hover:bg-slate-100/70"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-sm text-[#1E2925]">
                        {calc.name[lang]}
                      </span>
                      {calc.status === "coming_soon" && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                          {isAr ? "قريباً" : "Coming Soon"}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                      {calc.subCategory[lang]} • {calc.population[lang]}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(calc.id);
                    }}
                    title={isAr ? "إضافة للمفضلة" : "Toggle Favorite"}
                    className={`text-base px-1.5 py-0.5 rounded hover:bg-white ${
                      fav ? "text-amber-500" : "text-slate-300 hover:text-amber-400"
                    }`}
                  >
                    ★
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* بطاقة الحاسبة التفصيلية (11 عنصراً سريرياً متكاملاً) */}
        <div className="lg:col-span-8 p-4 sm:p-5 bg-white">
          {!activeCalculator ? (
            <div className="text-center py-10 text-slate-500 text-sm">
              {isAr ? "اختر حاسبة من القائمة للبدء." : "Select a calculator to begin."}
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1 & 2. الاسم والوصف ونوع الأداة والفئة المستهدفة */}
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E5ECE8] pb-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#236B58]/10 text-[#236B58]">
                      {toolTypeLabels[activeCalculator.toolType]?.[lang]}
                    </span>
                    <span className="text-xs text-slate-500">
                      {isAr ? "الفئة:" : "Population:"}{" "}
                      <strong>{activeCalculator.population[lang]}</strong>
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold text-[#1E2925] mt-1">
                    {activeCalculator.name[lang]}
                  </h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {activeCalculator.description[lang]}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFavorite(activeCalculator.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                    isFav
                      ? "bg-amber-50 border-amber-300 text-amber-800"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-amber-50/50"
                  }`}
                >
                  {isFav
                    ? isAr
                      ? "★ في المفضلة"
                      : "★ Favorited"
                    : isAr
                    ? "☆ أضف للمفضلة"
                    : "☆ Favorite"}
                </button>
              </div>

              {/* تنبيه تعبئة البيانات التلقائية من ملف المريض */}
              {autoFilledKeys.length > 0 && (
                <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-900 flex items-center justify-between gap-2">
                  <span>
                    {isAr
                      ? `✓ تم استيراد ${autoFilledKeys.length} حقول تلقائياً من سجل المريض (يمكنك تعديلها قبل الحساب).`
                      : `✓ Auto-populated ${autoFilledKeys.length} field(s) from patient record (editable prior to calculation).`}
                  </span>
                </div>
              )}

              {/* حالة "قريباً" للأدوات التي تتطلب معايرة جداول خاصة */}
              {activeCalculator.status === "coming_soon" ? (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center space-y-2">
                  <div className="font-bold text-amber-900 text-base">
                    {isAr
                      ? "هذه الأداة قيد التحقق العلمي وستتوفر قريباً"
                      : "Coming Soon — Undergoing Scientific Validation"}
                  </div>
                  <p className="text-xs text-amber-800 max-w-lg mx-auto">
                    {activeCalculator.clinicalSafetyNotes[lang]}
                  </p>
                </div>
              ) : (
                /* 3 & 4 & 5. حقول الإدخال والوحدات وزر الحساب */
                <form onSubmit={handleCalculate} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {activeCalculator.inputs.map((field) => {
                      const val = formValues[field.key];
                      const isImported = autoFilledKeys.includes(field.key);

                      if (field.type === "boolean") {
                        return (
                          <label
                            key={field.key}
                            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#D8E2DD] bg-[#F9FBFA] cursor-pointer hover:border-[#236B58]"
                          >
                            <span className="text-sm font-medium text-[#1E2925]">
                              {field.label[lang]}
                            </span>
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) =>
                                handleFieldChange(field.key, e.target.checked)
                              }
                              className="w-5 h-5 accent-[#236B58] rounded"
                            />
                          </label>
                        );
                      }

                      if (field.type === "select") {
                        return (
                          <div key={field.key} className="space-y-1">
                            <label className="flex items-center justify-between text-xs font-bold text-[#1E2925]">
                              <span>{field.label[lang]}</span>
                              {isImported && (
                                <span className="text-[10px] text-[#236B58] bg-emerald-50 px-1.5 py-0.5 rounded">
                                  {isAr ? "من الملف" : "Imported"}
                                </span>
                              )}
                            </label>
                            <select
                              value={String(val ?? field.defaultValue ?? "")}
                              onChange={(e) =>
                                handleFieldChange(field.key, e.target.value)
                              }
                              className="w-full rounded-xl border border-[#CBD5D0] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#236B58]"
                            >
                              {(field.options || []).map((opt) => (
                                <option key={String(opt.value)} value={String(opt.value)}>
                                  {opt.label[lang]}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      }

                      return (
                        <div key={field.key} className="space-y-1">
                          <label className="flex items-center justify-between text-xs font-bold text-[#1E2925]">
                            <span>
                              {field.label[lang]}
                              {field.required && (
                                <span className="text-rose-600 mx-0.5">*</span>
                              )}
                            </span>
                            <span className="flex items-center gap-1.5">
                              {isImported && (
                                <span className="text-[10px] text-[#236B58] bg-emerald-50 px-1.5 py-0.5 rounded">
                                  {isAr ? "من الملف" : "Imported"}
                                </span>
                              )}
                              {field.unit && (
                                <span className="text-[11px] font-mono text-slate-500">
                                  ({field.unit})
                                </span>
                              )}
                            </span>
                          </label>
                          <input
                            type={field.type === "date" ? "date" : "number"}
                            step={field.step ?? "any"}
                            min={field.min}
                            max={field.max}
                            required={field.required}
                            value={val === undefined || val === null ? "" : String(val)}
                            onChange={(e) =>
                              handleFieldChange(field.key, e.target.value)
                            }
                            className="w-full rounded-xl border border-[#CBD5D0] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#236B58]"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-[#236B58] hover:bg-[#1B5445] text-white font-bold text-sm shadow-xs transition"
                    >
                      {isAr ? "احسب النتيجة السريرية" : "Calculate Clinical Result"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFormValues(
                          autoPopulateCalculatorInputs(activeCalculator.id, null)
                        );
                        setAutoFilledKeys([]);
                        setOutput(null);
                        setSaveFeedback(null);
                      }}
                      className="px-3.5 py-2.5 rounded-xl border border-[#CBD5D0] text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                    >
                      {isAr ? "تصفير الحقول" : "Reset Fields"}
                    </button>
                  </div>
                </form>
              )}

              {/* 6 & 7 & 10 & 11. عرض النتيجة والتفسير السريري وأزرار الحفظ والطباعة */}
              {output && (
                <div
                  className={`rounded-2xl border p-4 space-y-3 ${
                    severityStyles[output.severity] || severityStyles.info
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold opacity-80">
                        {isAr ? "النتيجة المحسوبة" : "Calculated Result"}
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
                        {output.primaryValue}{" "}
                        {output.unit && (
                          <span className="text-sm font-bold opacity-85">
                            {output.unit}
                          </span>
                        )}
                      </div>
                    </div>

                    {output.secondaryResults && output.secondaryResults.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {output.secondaryResults.map((sec, idx) => (
                          <div
                            key={idx}
                            className="bg-white/75 rounded-xl px-3 py-1.5 border border-black/10 text-xs"
                          >
                            <span className="opacity-75">{sec.label[lang]}: </span>
                            <strong className="font-bold">
                              {sec.value} {sec.unit || ""}
                            </strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="text-sm font-bold pt-1 border-t border-black/10">
                    {output.interpretation[lang]}
                  </div>

                  {output.warnings.length > 0 && (
                    <ul className="space-y-1 text-xs font-semibold bg-white/80 rounded-xl p-2.5 border border-rose-300 text-rose-900">
                      {output.warnings.map((w, i) => (
                        <li key={i}>⚠️ {w[lang]}</li>
                      ))}
                    </ul>
                  )}

                  {output.valid && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={handleSaveToPatientRecord}
                          className="px-3.5 py-2 rounded-xl bg-[#236B58] text-white text-xs font-bold hover:bg-[#1B5445] transition"
                        >
                          {isAr
                            ? "💾 حفظ في سجل المريض"
                            : "💾 Save to Patient Record"}
                        </button>
                      )}

                      {onInsertToNotes && !readOnly && (
                        <button
                          type="button"
                          onClick={handleInsertToNotes}
                          className="px-3.5 py-2 rounded-xl bg-white text-[#1E2925] border border-black/15 text-xs font-bold hover:bg-slate-50 transition"
                        >
                          {isAr
                            ? "➕ إدراج في الوصفة / الملاحظات"
                            : "➕ Insert into Visit Notes"}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handlePrintPdf}
                        className="px-3.5 py-2 rounded-xl bg-white text-[#1E2925] border border-black/15 text-xs font-bold hover:bg-slate-50 transition"
                      >
                        {isAr ? "🖨️ طباعة / تصدير PDF" : "🖨️ Export / Print PDF"}
                      </button>
                    </div>
                  )}

                  {saveFeedback && (
                    <div className="text-xs font-bold text-emerald-800 bg-white/90 px-3 py-1.5 rounded-lg inline-block">
                      ✓ {saveFeedback}
                    </div>
                  )}
                </div>
              )}

              {/* 8 & 9. المعادلة وتنبيهات السلامة والمراجع العلمية */}
              <div className="rounded-xl bg-[#F4F7F5] border border-[#E0E8E4] p-3.5 text-xs text-slate-700 space-y-2">
                <div>
                  <strong className="text-[#1E2925]">
                    {isAr ? "المعادلة والإصدار:" : "Formula & Version:"}
                  </strong>{" "}
                  <span>{activeCalculator.formulaVersion[lang]}</span>
                </div>
                <div>
                  <strong className="text-[#1E2925]">
                    {isAr ? "اعتبارات السلامة السريرية:" : "Clinical Safety Note:"}
                  </strong>{" "}
                  <span>{activeCalculator.clinicalSafetyNotes[lang]}</span>
                </div>
                <div>
                  <strong className="text-[#1E2925]">
                    {isAr ? "المراجع العلمية:" : "Scientific References:"}
                  </strong>
                  <ul className="list-disc list-inside mt-0.5 text-slate-600">
                    {activeCalculator.references.map((ref, idx) => (
                      <li key={idx}>{ref}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* سجل الحسابات المحفوظة مؤخراً للمريض */}
              {savedHistory.length > 0 && (
                <details className="rounded-xl border border-[#E5ECE8] p-3 text-xs">
                  <summary className="font-bold text-[#236B58] cursor-pointer">
                    {isAr
                      ? `سجل الحسابات المحفوظة (${savedHistory.length})`
                      : `Saved Calculation Audit Log (${savedHistory.length})`}
                  </summary>
                  <div className="mt-2.5 space-y-1.5 max-h-40 overflow-y-auto">
                    {savedHistory.slice(0, 10).map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-[#F9FBFA] px-2.5 py-1.5 rounded-lg border border-[#E5ECE8]"
                      >
                        <div>
                          <span className="font-bold text-[#1E2925]">
                            {item.calculatorName[lang]}:
                          </span>{" "}
                          <span className="font-extrabold text-[#236B58]">
                            {item.output.primaryValue} {item.output.unit || ""}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {new Date(item.calculatedAt).toLocaleDateString(
                            isAr ? "ar-IQ" : "en-US"
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
