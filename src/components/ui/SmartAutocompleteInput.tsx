'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Sparkles,
  Search,
  Plus,
  Bot,
  Loader2,
  Check,
  Languages,
} from 'lucide-react';
import {
  AutocompleteItem,
  ClinicalFieldKey,
  SpecialtyId,
} from '@/types/logos';
import {
  getSpecialtyById,
  getSpecialtySuggestions,
} from '@/data/specialties';

export interface ClinicalContextSnapshot {
  patientAge?: number;
  patientGender?: 'male' | 'female';
  chiefComplaint?: string;
  diagnosis?: string;
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    weight?: string;
    rbs?: string;
  };
}

export interface SmartAutocompleteInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSelectItem?: (item: AutocompleteItem) => void;
  /** إشعار المساعد الذكي عند تركيز الطبيب على هذا الحقل للتفاعل اللحظي */
  onFieldFocus?: (field: ClinicalFieldKey) => void;
  specialtyId: SpecialtyId;
  field: ClinicalFieldKey;
  clinicalContext?: ClinicalContextSnapshot;
  customItems?: AutocompleteItem[];
  label?: string;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  appendMode?: boolean;
  appendSeparator?: string;
  showQuickChips?: boolean;
  maxQuickChips?: number;
  dir?: 'rtl' | 'ltr' | 'auto';
  className?: string;
  disabled?: boolean;
  language?: 'ar' | 'en';
}

/**
 * قاموس ذكي لترجمة المصطلحات العامية إلى مصطلحات طبية رسمية (English + ICD-10)
 * يساعد الطبيب على البحث السريع باللغة الدارجة وتحويلها فوراً لصياغة طبية معتمدة
 */
interface ColloquialMappingEntry {
  keywords: string[];
  clinicalEn: string;
  clinicalAr: string;
  icdCode?: string;
  targetFields: ClinicalFieldKey[];
  suggestedLabOrMed?: string;
}

const COLLOQUIAL_CLINICAL_MAP: ColloquialMappingEntry[] = [
  {
    keywords: ['وجع راس', 'الم راس', 'صداع', 'شقيقة', 'راسي يوجعني'],
    clinicalEn: 'Migraine / Tension-Type Headache',
    clinicalAr: 'صداع نصفي / صداع توتري',
    icdCode: 'G43.9',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'Sumatriptan 50 mg / Paracetamol 1000 mg',
  },
  {
    keywords: ['دوخة', 'دوار', 'دايخ', 'عدم توازن'],
    clinicalEn: 'Vertigo / Dizziness and Giddiness',
    clinicalAr: 'دوار دهليزي / عدم اتزان',
    icdCode: 'R42',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'Betahistine 16 mg BID',
  },
  {
    keywords: ['ضيق نفس', 'اختناق', 'كتمة', 'نفس مقطوع', 'صفير'],
    clinicalEn: 'Dyspnea / Acute Bronchial Asthma Exacerbation',
    clinicalAr: 'ضيق تنفس / نوبة ربو قصبي',
    icdCode: 'R06.0',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'Chest X-Ray PA + SpO2 Monitoring',
  },
  {
    keywords: ['خفقان', 'دقات قلب', 'رفرفة', 'قلبي يدك سريع'],
    clinicalEn: 'Palpitations / Sinus Tachycardia',
    clinicalAr: 'خفقان القلب / تسرع نبض',
    icdCode: 'R00.2',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: '12-Lead ECG + TSH + Electrolytes',
  },
  {
    keywords: ['حركه بالبول', 'حرقة بول', 'تبول متكرر', 'التهاب مجاري'],
    clinicalEn: 'Dysuria / Acute Urinary Tract Infection (UTI)',
    clinicalAr: 'عسر تبول / التهاب المسالك البولية',
    icdCode: 'N39.0',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'General Urine Exam & Culture',
  },
  {
    keywords: ['حارج', 'حموضة', 'ارتجاع', 'معدتي تحركني', 'وجع معدة'],
    clinicalEn: 'Gastroesophageal Reflux Disease (GERD) / Gastritis',
    clinicalAr: 'ارتجاع مريئي / التهاب المعدة',
    icdCode: 'K21.9',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'H. Pylori Stool Antigen + Esomeprazole 40 mg',
  },
  {
    keywords: ['وجع بطن', 'مغص', 'الام بطن', 'نفخة', 'قولون'],
    clinicalEn: 'Abdominal Colic / Irritable Bowel Syndrome (IBS)',
    clinicalAr: 'مغص بطني / متلازمة القولون العصبي',
    icdCode: 'K58.9',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'Abdominal Ultrasound + CBC',
  },
  {
    keywords: ['كحة', 'قحة', 'سعال', 'بلغم', 'نشلة', 'فلاونزا'],
    clinicalEn: 'Acute Upper Respiratory Tract Infection / Bronchitis',
    clinicalAr: 'التهاب المجاري التنفسية العليا / التهاب قصبات حاد',
    icdCode: 'J06.9',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
  },
  {
    keywords: ['سخونة', 'صخونة', 'حرارة', 'حمى', 'رجفة'],
    clinicalEn: 'Pyrexia / Acute Febrile Illness',
    clinicalAr: 'ارتفاع درجة الحرارة / حمى حادة',
    icdCode: 'R50.9',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'CBC with Differential + CRP',
  },
  {
    keywords: ['وجع ضرس', 'الم سن', 'ضرس', 'خراج', 'لثة'],
    clinicalEn: 'Acute Pulpitis / Periapical Abscess',
    clinicalAr: 'التهاب لب السن الحاد / خراج ذروي',
    icdCode: 'K04.0',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'Periapical X-Ray / OPG',
  },
  {
    keywords: ['وجع ظهر', 'انزلاق', 'عرق النسا', 'فقرات', 'رقبة'],
    clinicalEn: 'Lumbar Disc Herniation with Radiculopathy',
    clinicalAr: 'انزلاق غضروفي قطني مع اعتلال جذور الأعصاب',
    icdCode: 'M51.16',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'Lumbosacral Spine MRI',
  },
  {
    keywords: ['وجع ركبة', 'مفاصل', 'خشونة', 'روماتيزم', 'تورم مفصل'],
    clinicalEn: 'Primary Knee Osteoarthritis / Arthralgia',
    clinicalAr: 'خشونة مفصل الركبة / ألم مفصلي',
    icdCode: 'M17.1',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'Knee X-Ray AP/Lateral + Uric Acid + Vitamin D3',
  },
  {
    keywords: ['حب شباب', 'بثور', 'بقع', 'كلف', 'تصبغات'],
    clinicalEn: 'Acne Vulgaris / Melasma Hyperpigmentation',
    clinicalAr: 'حب الشباب الشائع / كلف وتصبغات البشرة',
    icdCode: 'L70.0',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
  },
  {
    keywords: ['تساقط شعر', 'شعري يوكع', 'صلع', 'فراغات'],
    clinicalEn: 'Telogen Effluvium / Androgenetic Alopecia',
    clinicalAr: 'تساقط الشعر الكربي / الصلع الوراثي',
    icdCode: 'L65.9',
    targetFields: ['complaint', 'preliminary_diagnosis', 'diagnosis'],
    suggestedLabOrMed: 'Serum Ferritin + Vitamin D3 + Zinc + TSH',
  },
];

function translateColloquialQuery(
  query: string,
  field: ClinicalFieldKey
): AutocompleteItem[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const matches: AutocompleteItem[] = [];
  COLLOQUIAL_CLINICAL_MAP.forEach((entry, idx) => {
    const matched = entry.keywords.some(
      (kw) => q.includes(kw.toLowerCase()) || kw.toLowerCase().includes(q)
    );
    if (!matched) return;

    const formattedValue = entry.icdCode
      ? `${entry.clinicalEn} (${entry.icdCode})`
      : entry.clinicalEn;

    matches.push({
      id: `colloquial-ai-${idx}-${field}`,
      value: field === 'complaint' ? `${entry.clinicalAr} — ${entry.clinicalEn}` : formattedValue,
      labelAr: entry.clinicalAr,
      labelEn: entry.clinicalEn,
      icdCode: entry.icdCode,
      defaultDoseOrDetail: entry.suggestedLabOrMed
        ? `ترجمة AI طبية • مقترح: ${entry.suggestedLabOrMed}`
        : `ترجمة ذكية من العامية (${entry.clinicalAr})`,
      category: 'AI Translator',
      isAiSuggested: true,
    });
  });

  return matches;
}

function generateContextualAiSuggestions(
  specialtyId: SpecialtyId,
  field: ClinicalFieldKey,
  ctx?: ClinicalContextSnapshot,
  currentText?: string
): AutocompleteItem[] {
  const sp = getSpecialtyById(specialtyId);
  const rawQuery = `${ctx?.chiefComplaint || ''} ${currentText || ''}`.trim();
  const cc = rawQuery.toLowerCase();
  const dx = (ctx?.diagnosis || '').toLowerCase();
  const isChild = typeof ctx?.patientAge === 'number' && ctx.patientAge < 14;
  const aiItems: AutocompleteItem[] = [];

  // 1. ترجمة أي مصطلح عامي مكتوب إلى صياغة طبية معتمدة أولاً
  const colloquialTranslations = translateColloquialQuery(rawQuery, field);
  aiItems.push(...colloquialTranslations);

  // 2. اقتراحات سياقية حسب نوع الحقل والاختصاص
  if (field === 'examination') {
    if (cc.includes('صدر') || cc.includes('chest') || specialtyId === 'cardiology') {
      aiItems.push({
        id: 'ai-ex-1',
        value:
          'Patient conscious and oriented. Regular heart rhythm (S1/S2 audible), no murmur or gallop. Clear bilateral lung fields, no JVD or peripheral edema.',
        defaultDoseOrDetail: 'AI مقترح بناءً على شكوى الصدر / القلب',
        category: 'AI Clinical Exam',
        isAiSuggested: true,
      });
    }
    if (cc.includes('حرارة') || cc.includes('سعال') || isChild) {
      aiItems.push({
        id: 'ai-ex-2',
        value:
          'Alert, well-hydrated, capillary refill < 2 seconds, no cyanosis or respiratory distress, equal bilateral air entry, mild pharyngeal congestion.',
        defaultDoseOrDetail: 'AI مقترح لفحص الحرارة / الجهاز التنفسي',
        category: 'AI Clinical Exam',
        isAiSuggested: true,
      });
    }
    aiItems.push({
      id: 'ai-ex-default',
      value:
        sp.examinationTemplates?.[0] ||
        'General condition stable, vital signs reviewed, focused regional examination unremarkable for acute red flags.',
      defaultDoseOrDetail: `AI قالب فحص ${sp.nameAr}`,
      category: 'AI Clinical Exam',
      isAiSuggested: true,
    });
  } else if (field === 'diagnosis' || field === 'preliminary_diagnosis') {
    const matched = getSpecialtySuggestions(specialtyId, 'diagnosis', cc || dx).slice(0, 4);
    matched.forEach((m, idx) =>
      aiItems.push({
        ...m,
        id: `ai-dx-${idx}-${m.id}`,
        defaultDoseOrDetail: `AI ترجيح سريري حسب الأعراض (${sp.nameAr})`,
        category: m.icdCode || 'AI Differential',
        isAiSuggested: true,
      })
    );
  } else if (field === 'medication') {
    const matched = getSpecialtySuggestions(specialtyId, 'medication', dx || cc).slice(0, 4);
    matched.forEach((m, idx) =>
      aiItems.push({
        ...m,
        id: `ai-rx-${idx}-${m.id}`,
        defaultDoseOrDetail: `AI بروتوكول علاجي مقترح • ${m.frequency || ''}`,
        category: 'AI Rx Protocol',
        isAiSuggested: true,
      })
    );
  } else if (field === 'lab' || field === 'radiology' || field === 'diagnostic') {
    const matched = getSpecialtySuggestions(specialtyId, field, dx || cc).slice(0, 5);
    matched.forEach((m, idx) =>
      aiItems.push({
        ...m,
        id: `ai-diag-${idx}-${m.id}`,
        defaultDoseOrDetail: 'AI فحص تشخيصي موصى به للحالة',
        category: m.diagnosticType === 'radiology' ? 'AI Radiology' : 'AI Lab',
        isAiSuggested: true,
      })
    );
  } else if (field === 'procedure') {
    const matched = getSpecialtySuggestions(specialtyId, 'procedure', dx || cc).slice(0, 4);
    matched.forEach((m, idx) =>
      aiItems.push({
        ...m,
        id: `ai-proc-${idx}-${m.id}`,
        defaultDoseOrDetail: 'AI إجراء تخصصي مقترح',
        category: 'AI Procedure',
        isAiSuggested: true,
      })
    );
  } else if (field === 'advice') {
    aiItems.push({
      id: 'ai-adv-1',
      value:
        'الالتزام بمواعيد العلاج بدقة، شرب كمية كافية من الماء، ومراجعة العيادة عند ظهور أي أعراض جديدة أو بعد إكمال الفحوصات المطلوبة.',
      defaultDoseOrDetail: 'AI توصيات متابعة عامة للمريض',
      category: 'AI Advice',
      isAiSuggested: true,
    });
    if (sp.quickTemplates?.advice?.[0]) {
      aiItems.push({
        id: 'ai-adv-2',
        value: sp.quickTemplates.advice[0],
        defaultDoseOrDetail: `AI توصية تخصصية (${sp.nameAr})`,
        category: 'AI Specialty Advice',
        isAiSuggested: true,
      });
    }
  } else {
    const matched = getSpecialtySuggestions(specialtyId, 'complaint', currentText || '').slice(0, 4);
    matched.forEach((m, idx) =>
      aiItems.push({
        ...m,
        id: `ai-cc-${idx}-${m.id}`,
        defaultDoseOrDetail: 'AI صياغة سريرية قياسية',
        category: 'AI Intake',
        isAiSuggested: true,
      })
    );
  }

  return aiItems;
}

export default function SmartAutocompleteInput({
  value,
  onChange,
  onSelectItem,
  onFieldFocus,
  specialtyId,
  field,
  clinicalContext,
  customItems,
  label,
  placeholder,
  multiline = false,
  rows = 3,
  appendMode = false,
  appendSeparator = '، ',
  showQuickChips = true,
  maxQuickChips = 5,
  dir = 'auto',
  className = '',
  disabled = false,
  language = 'ar',
}: SmartAutocompleteInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [searchFilter, setSearchFilter] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<AutocompleteItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const isArabic = language === 'ar';

  const effectiveQuery = useMemo(() => {
    if (searchFilter.trim()) return searchFilter;
    if (!multiline) return value;
    const lines = value.split('\n');
    const lastLine = lines[lines.length - 1] || '';
    return lastLine.length <= 45 ? lastLine.replace(/^[•-\s]+/, '') : '';
  }, [value, multiline, searchFilter]);

  // ترجمة فورية للمصطلحات العامية أثناء الكتابة في الحقل أو في مربع البحث
  const liveColloquialMatches = useMemo(() => {
    return translateColloquialQuery(effectiveQuery, field);
  }, [effectiveQuery, field]);

  const baseSuggestions = useMemo(() => {
    const base = customItems?.length
      ? customItems.filter((item) => {
          const q = effectiveQuery.trim().toLowerCase();
          if (!q) return true;
          return `${item.value} ${item.labelAr || ''} ${item.labelEn || ''} ${item.defaultDoseOrDetail || ''}`
            .toLowerCase()
            .includes(q);
        })
      : getSpecialtySuggestions(specialtyId, field, effectiveQuery);
    return base.slice(0, 28);
  }, [specialtyId, field, effectiveQuery, customItems]);

  const combinedSuggestions = useMemo(() => {
    const mergedTop = [...aiSuggestions, ...liveColloquialMatches];
    if (mergedTop.length === 0) return baseSuggestions;

    const seen = new Set<string>();
    const uniqueTop: AutocompleteItem[] = [];
    mergedTop.forEach((item) => {
      const k = item.value.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        uniqueTop.push(item);
      }
    });

    const filteredBase = baseSuggestions.filter(
      (b) => !seen.has(b.value.toLowerCase())
    );
    return [...uniqueTop, ...filteredBase].slice(0, 32);
  }, [aiSuggestions, liveColloquialMatches, baseSuggestions]);

  const quickChips = useMemo(() => {
    if (!showQuickChips) return [];
    const base = customItems?.length
      ? customItems
      : getSpecialtySuggestions(specialtyId, field, '');
    return base.slice(0, maxQuickChips);
  }, [specialtyId, field, showQuickChips, maxQuickChips, customItems]);

  useEffect(() => {
    setAiSuggestions([]);
  }, [specialtyId, field]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [combinedSuggestions.length, isOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchFilter('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleFocusField = () => {
    setIsOpen(true);
    onFieldFocus?.(field);
  };

  const triggerAiAssist = () => {
    if (disabled) return;
    setAiLoading(true);
    setIsOpen(true);
    onFieldFocus?.(field);
    setTimeout(() => {
      const generated = generateContextualAiSuggestions(
        specialtyId,
        field,
        clinicalContext,
        searchFilter || value
      );
      setAiSuggestions(generated);
      setAiLoading(false);
    }, 160);
  };

  const applySelection = (item: AutocompleteItem) => {
    if (onSelectItem) {
      onSelectItem(item);
    }
    if (appendMode) {
      const trimmed = value.trim();
      if (!trimmed) {
        onChange(item.value);
      } else if (trimmed.toLowerCase().includes(item.value.toLowerCase())) {
        onChange(value);
      } else {
        onChange(`${trimmed}${appendSeparator}${item.value}`);
      }
    } else {
      onChange(item.value);
    }
    setSearchFilter('');
    setIsOpen(false);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    if (!isOpen && (e.key === 'ArrowDown' || (e.ctrlKey && e.key === ' '))) {
      e.preventDefault();
      handleFocusField();
      return;
    }
    if (!isOpen || combinedSuggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % combinedSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev === 0 ? combinedSuggestions.length - 1 : prev - 1
      );
    } else if (e.key === 'Enter' && (!multiline || e.ctrlKey || !value.includes('\n'))) {
      if (!multiline || e.ctrlKey) {
        e.preventDefault();
        const picked = combinedSuggestions[highlightedIndex];
        if (picked) applySelection(picked);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const baseInputClasses =
    'w-full rounded-xl border border-clinic-border bg-clinic-card px-3.5 py-2 text-sm text-clinic-ink placeholder:text-clinic-muted outline-none transition duration-150 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 disabled:opacity-60';

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {/* Header Row: Label + Dual AI & Specialty Templates Controls */}
      {(label || !disabled) && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
          {label ? (
            <label className="text-[11px] font-bold text-clinic-secondary">
              {label}
            </label>
          ) : (
            <span />
          )}

          {!disabled && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={triggerAiAssist}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300"
                title={
                  isArabic
                    ? 'تحليل ذكي وترجمة المصطلحات العامية إلى طبية'
                    : 'AI Clinical Translation & Suggestions'
                }
              >
                {aiLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Bot className="h-3 w-3" />
                )}
                <span>{isArabic ? 'اقتراح ذكي AI' : 'AI Suggest'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !isOpen;
                  setIsOpen(next);
                  if (next) onFieldFocus?.(field);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-600/10 px-2 py-0.5 text-[10px] font-bold text-teal-700 transition hover:bg-teal-600/20 dark:text-teal-300"
              >
                <Sparkles className="h-3 w-3" />
                <span>
                  {isArabic
                    ? `قوالب الاختصاص (${combinedSuggestions.length})`
                    : `Templates (${combinedSuggestions.length})`}
                </span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Always-Visible Specialty Quick Templates Bar ABOVE the Input Field */}
      {showQuickChips && quickChips.length > 0 && !disabled && (
        <div className="mb-1.5 flex flex-wrap gap-1">
          {quickChips.map((chip) => {
            const isSelected =
              !appendMode &&
              value.trim().toLowerCase() === chip.value.trim().toLowerCase();
            return (
              <button
                key={`top-chip-${chip.id}`}
                type="button"
                onClick={() => applySelection(chip)}
                className={`inline-flex max-w-full items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                  isSelected
                    ? 'border-teal-600 bg-teal-600/15 font-bold text-teal-800 dark:text-teal-200'
                    : 'border-clinic-border bg-clinic-subtle/75 text-clinic-secondary hover:border-teal-600/40 hover:bg-teal-600/10 hover:text-clinic-ink'
                }`}
              >
                {isSelected ? (
                  <Check className="h-3 w-3 shrink-0 text-teal-600" />
                ) : (
                  <Plus className="h-3 w-3 shrink-0 text-teal-600 dark:text-teal-400" />
                )}
                <span className="max-w-[220px] truncate">{chip.value}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Manual Free-Text Input + Smart Autocomplete Dropdown */}
      <div className="relative">
        {multiline ? (
          <textarea
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              if (!isOpen) setIsOpen(true);
            }}
            onFocus={handleFocusField}
            onKeyDown={handleKeyDown}
            rows={rows}
            dir={dir}
            disabled={disabled}
            placeholder={placeholder}
            className={`${baseInputClasses} resize-y leading-relaxed`}
          />
        ) : (
          <input
            type="text"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setIsOpen(true);
            }}
            onFocus={handleFocusField}
            onKeyDown={handleKeyDown}
            dir={dir}
            disabled={disabled}
            placeholder={placeholder}
            className={baseInputClasses}
          />
        )}

        {isOpen && !disabled && (
          <div className="animate-fade-slide-up absolute inset-x-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-clinic-border bg-clinic-card shadow-clinical-lg">
            <div className="flex items-center gap-2 border-b border-clinic-border bg-clinic-subtle/75 px-3 py-1.5">
              <Search className="h-3.5 w-3.5 shrink-0 text-clinic-muted" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder={
                  isArabic
                    ? 'اكتب بالعامية أو الطبية (مثل: وجع راس، حركه بالبول، ICD-10)...'
                    : 'Search colloquial, Arabic, English, or ICD-10...'
                }
                className="w-full bg-transparent text-xs text-clinic-ink placeholder:text-clinic-muted outline-none"
              />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  triggerAiAssist();
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-300"
              >
                <Languages className="h-3 w-3" />
                <span>AI</span>
              </button>
            </div>

            <div className="max-h-60 overflow-y-auto py-1">
              {combinedSuggestions.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-clinic-muted">
                  {isArabic
                    ? 'لا توجد نتائج مطابقة — يمكنك الاستمرار بالإدخال اليدوي الحر أو الضغط على زر AI.'
                    : 'No matching templates — continue free-text manual entry or tap AI.'}
                </div>
              ) : (
                combinedSuggestions.map((item, idx) => {
                  const isActive = idx === highlightedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applySelection(item);
                      }}
                      className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-start text-xs transition ${
                        isActive
                          ? 'bg-teal-600/10 text-clinic-ink'
                          : 'text-clinic-ink hover:bg-clinic-subtle'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-semibold leading-snug">
                          {item.isAiSuggested && (
                            <Bot className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          )}
                          <span>{item.value}</span>
                        </div>
                        {item.defaultDoseOrDetail && (
                          <div className="mt-0.5 truncate text-[11px] text-clinic-secondary">
                            {item.defaultDoseOrDetail}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {item.icdCode && (
                          <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                            {item.icdCode}
                          </span>
                        )}
                        {item.category && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              item.isAiSuggested
                                ? 'bg-indigo-500/15 font-bold text-indigo-700 dark:text-indigo-300'
                                : 'bg-clinic-subtle text-clinic-muted'
                            }`}
                          >
                            {item.category}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export { SmartAutocompleteInput };
