'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  X,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  BookOpen,
  PlusCircle,
} from 'lucide-react';
import {
  CalculatorOutput,
  ClinicalCalculatorDefinition,
  PatientClinicalContext,
  autoPopulateCalculatorInputs,
  getCalculatorById,
  getCalculatorsBySpecialty,
  runClinicalCalculator,
} from '@/lib/clinical-calculators';
import { SpecialtyId, UiLanguage } from '@/types/logos';

interface ClinicalCalculatorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  specialtyId: SpecialtyId;
  /** Limits the panel to these calculators, in this order. */
  calculatorIds?: readonly string[];
  lang: UiLanguage;
  patientContext?: PatientClinicalContext;
  onInsertResultToNote?: (formattedSummary: string) => void;
}

export default function ClinicalCalculatorsModal({
  isOpen,
  onClose,
  specialtyId,
  calculatorIds,
  lang,
  patientContext,
  onInsertResultToNote,
}: ClinicalCalculatorsModalProps) {
  const calculators = useMemo(
    () =>
      calculatorIds
        ? calculatorIds
            .map((id) => getCalculatorById(id))
            .filter((c): c is ClinicalCalculatorDefinition => Boolean(c))
        : getCalculatorsBySpecialty(specialtyId),
    [specialtyId, calculatorIds]
  );

  const [selectedId, setSelectedId] = useState<string>(
    calculators[0]?.id || 'bmi'
  );
  const [inputs, setInputs] = useState<Record<string, unknown>>({});

  useEffect(() => {
    if (calculators.length > 0 && !calculators.some((c) => c.id === selectedId)) {
      setSelectedId(calculators[0].id);
    }
  }, [calculators, selectedId]);

  const activeCalc: ClinicalCalculatorDefinition | undefined = useMemo(
    () => calculators.find((c) => c.id === selectedId) || calculators[0],
    [calculators, selectedId]
  );

  useEffect(() => {
    if (!activeCalc) return;
    const prefilled = autoPopulateCalculatorInputs(activeCalc.id, patientContext);
    setInputs(prefilled);
  }, [activeCalc, patientContext, isOpen]);

  const output: CalculatorOutput | null = useMemo(() => {
    if (!activeCalc) return null;
    return runClinicalCalculator(activeCalc.id, inputs);
  }, [activeCalc, inputs]);

  if (!isOpen || !activeCalc) return null;

  const isAr = lang === 'ar';

  const severityStyles: Record<string, string> = {
    normal:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
    info: 'border-teal-500/30 bg-teal-500/10 text-teal-800 dark:text-teal-200',
    warning:
      'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200',
    danger: 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200',
  };

  const handleInsert = () => {
    if (!output?.valid || !onInsertResultToNote) return;
    const title = isAr ? activeCalc.name.ar : activeCalc.name.en;
    const interp = isAr ? output.interpretation.ar : output.interpretation.en;
    const text = `[${title}]: ${output.primaryValue} ${output.unit || ''} — ${interp}`;
    onInsertResultToNote(text);
    onClose();
  };

  return (
    <div className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-clinic-border bg-clinic-subtle px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/15 text-teal-600 dark:text-teal-400">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-clinic-ink">
                {isAr
                  ? 'الحاسبات الطبية ومعايرة الجرعات السريرية'
                  : 'Clinical & Dental Calculators Suite'}
              </h3>
              <p className="text-xs text-clinic-secondary">
                {isAr
                  ? 'تعبئة تلقائية من العلامات الحيوية للمريض مع معادلات معتمدة علمياً'
                  : 'Auto-populated from patient vitals with evidence-based formulas'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-clinic-secondary transition hover:bg-clinic-card hover:text-clinic-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
          {/* Sidebar List */}
          <div className="border-b border-clinic-border bg-clinic-subtle/50 p-3 md:col-span-4 md:border-b-0 md:border-e">
            <div className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-clinic-muted">
              {isAr ? 'الأدوات المتاحة للاختصاص' : 'Specialty & Universal Tools'}
            </div>
            <div className="space-y-1.5">
              {calculators.map((calc) => {
                const selected = calc.id === activeCalc.id;
                return (
                  <button
                    key={calc.id}
                    onClick={() => setSelectedId(calc.id)}
                    className={`w-full rounded-xl px-3 py-2.5 text-start transition ${
                      selected
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'text-clinic-ink hover:bg-clinic-card'
                    }`}
                  >
                    <div className="text-xs font-bold leading-snug">
                      {isAr ? calc.name.ar : calc.name.en}
                    </div>
                    <div
                      className={`mt-0.5 text-[11px] ${
                        selected ? 'text-teal-100' : 'text-clinic-secondary'
                      }`}
                    >
                      {isAr ? calc.subCategory.ar : calc.subCategory.en}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Calculator Workspace */}
          <div className="space-y-5 p-5 md:col-span-8">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-lg font-bold text-clinic-ink">
                  {isAr ? activeCalc.name.ar : activeCalc.name.en}
                </h4>
                <span className="rounded-full bg-teal-600/10 px-2.5 py-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-300">
                  {isAr ? activeCalc.formulaVersion.ar : activeCalc.formulaVersion.en}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-clinic-secondary">
                {isAr ? activeCalc.description.ar : activeCalc.description.en}
              </p>
            </div>

            {/* Inputs Grid */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {activeCalc.inputs.map((field) => {
                const val = inputs[field.key];
                return (
                  <div
                    key={field.key}
                    className="rounded-xl border border-clinic-border bg-clinic-subtle/40 p-3"
                  >
                    <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-clinic-ink">
                      <span>{isAr ? field.label.ar : field.label.en}</span>
                      {field.unit && (
                        <span className="rounded bg-clinic-card px-1.5 py-0.5 font-mono text-[10px] text-clinic-secondary">
                          {field.unit}
                        </span>
                      )}
                    </label>

                    {field.type === 'number' && (
                      <input
                        type="number"
                        step={field.step ?? 'any'}
                        min={field.min}
                        max={field.max}
                        value={val !== undefined && val !== null ? String(val) : ''}
                        onChange={(e) =>
                          setInputs((prev) => ({
                            ...prev,
                            [field.key]:
                              e.target.value === '' ? '' : Number(e.target.value),
                          }))
                        }
                        className="w-full rounded-lg border border-clinic-border bg-clinic-card px-3 py-2 text-sm font-medium text-clinic-ink outline-none focus:border-teal-600"
                      />
                    )}

                    {field.type === 'date' && (
                      <input
                        type="date"
                        value={val ? String(val) : ''}
                        onChange={(e) =>
                          setInputs((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-clinic-border bg-clinic-card px-3 py-2 text-sm text-clinic-ink outline-none focus:border-teal-600"
                      />
                    )}

                    {field.type === 'select' && (
                      <select
                        value={val !== undefined ? String(val) : ''}
                        onChange={(e) =>
                          setInputs((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-clinic-border bg-clinic-card px-3 py-2 text-sm text-clinic-ink outline-none focus:border-teal-600"
                      >
                        {field.options?.map((opt) => (
                          <option key={String(opt.value)} value={String(opt.value)}>
                            {isAr ? opt.label.ar : opt.label.en}
                          </option>
                        ))}
                      </select>
                    )}

                    {field.type === 'boolean' && (
                      <label className="mt-1 flex cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) =>
                            setInputs((prev) => ({
                              ...prev,
                              [field.key]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-clinic-border text-teal-600 focus:ring-teal-500"
                        />
                        <span className="text-xs text-clinic-secondary">
                          {Boolean(val)
                            ? isAr
                              ? 'نعم (مُفعّل)'
                              : 'Yes (Active)'
                            : isAr
                            ? 'لا'
                            : 'No'}
                        </span>
                      </label>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Output Card */}
            {output && (
              <div
                className={`rounded-2xl border p-4 transition ${
                  severityStyles[output.severity] || severityStyles.info
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold opacity-80">
                      {isAr ? 'النتيجة السريرية المحسوبة' : 'Calculated Result'}
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold tracking-tight">
                        {output.primaryValue}
                      </span>
                      {output.unit && (
                        <span className="text-sm font-semibold opacity-90">
                          {output.unit}
                        </span>
                      )}
                    </div>
                  </div>

                  {output.valid && onInsertResultToNote && (
                    <button
                      onClick={handleInsert}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-800"
                    >
                      <PlusCircle className="h-4 w-4" />
                      <span>
                        {isAr ? 'إدراج النتيجة في الفحص' : 'Insert into Exam Note'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="mt-3 flex items-start gap-2 text-sm font-semibold">
                  {output.valid ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {isAr ? output.interpretation.ar : output.interpretation.en}
                  </span>
                </div>

                {output.secondaryResults && output.secondaryResults.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-2 border-t border-current/15 pt-3 sm:grid-cols-2">
                    {output.secondaryResults.map((sec, i) => (
                      <div key={i} className="text-xs">
                        <span className="opacity-80">
                          {isAr ? sec.label.ar : sec.label.en}:{' '}
                        </span>
                        <span className="font-bold">
                          {sec.value} {sec.unit || ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {output.warnings.length > 0 && (
                  <div className="mt-3 space-y-1 border-t border-current/15 pt-2.5 text-xs font-medium">
                    {output.warnings.map((w, idx) => (
                      <div key={idx} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{isAr ? w.ar : w.en}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Safety & Reference */}
            <div className="rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3 text-xs text-clinic-secondary">
              <div className="flex items-center gap-1.5 font-semibold text-clinic-ink">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                <span>{isAr ? 'ملاحظة الأمان السريري:' : 'Clinical Safety Note:'}</span>
              </div>
              <p className="mt-1 leading-relaxed">
                {isAr
                  ? activeCalc.clinicalSafetyNotes.ar
                  : activeCalc.clinicalSafetyNotes.en}
              </p>
              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-clinic-muted">
                <BookOpen className="h-3 w-3 shrink-0" />
                <span>{activeCalc.references.join(' • ')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
