'use client';

import React, { useState, useRef, useEffect, useMemo, useId } from 'react';
import { Sparkles, Check, ChevronDown } from 'lucide-react';
import { AutocompleteItem, SpecialtyId } from '@/types/logos';
import { getAutocompleteSuggestions } from '@/config/specialties';

export type AutocompleteFieldType =
  | 'complaint'
  | 'examination'
  | 'diagnosis'
  | 'procedure'
  | 'diagnostic'
  | 'medication'
  | 'device';

interface SmartAutocompleteInputProps {
  value: string;
  onChange: (newValue: string) => void;
  onSelectSuggestion?: (item: AutocompleteItem) => void;
  fieldType: AutocompleteFieldType;
  specialtyId: SpecialtyId;
  placeholder?: string;
  label?: string;
  multiline?: boolean;
  rows?: number;
  dir?: 'rtl' | 'ltr' | 'auto';
  className?: string;
  customSuggestions?: AutocompleteItem[];
}

export function SmartAutocompleteInput({
  value,
  onChange,
  onSelectSuggestion,
  fieldType,
  specialtyId,
  placeholder,
  label,
  multiline = false,
  rows = 2,
  dir = 'auto',
  className = '',
  customSuggestions,
}: SmartAutocompleteInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // في وضع الأسطر المتعددة نبحث بالسطر الأخير فقط بعد إزالة رمز التعداد النقطي
  const searchQuery = useMemo(() => {
    if (!multiline) return value;
    const lastLine = value.split('\n').pop() ?? '';
    return lastLine.replace(/^[•\-]\s*/, '');
  }, [value, multiline]);

  const suggestions: AutocompleteItem[] = useMemo(() => {
    const base = getAutocompleteSuggestions(fieldType, specialtyId, searchQuery);
    const q = searchQuery.trim().toLowerCase();

    const filteredCustom =
      customSuggestions && customSuggestions.length > 0
        ? q
          ? customSuggestions.filter(
              (item) =>
                item.value.toLowerCase().includes(q) ||
                (item.labelAr && item.labelAr.toLowerCase().includes(q))
            )
          : customSuggestions
        : [];

    const merged = [...filteredCustom, ...base];
    const seen = new Set<string>();

    return merged
      .filter((item) => {
        const normalized = item.value.trim().toLowerCase();
        if (seen.has(normalized)) return false;
        seen.add(normalized);
        return true;
      })
      .slice(0, 12);
  }, [fieldType, specialtyId, searchQuery, customSuggestions]);

  // مؤشر آمن يمنع الوصول لعنصر غير موجود عند تغيّر طول القائمة
  const safeHighlightedIndex =
    suggestions.length > 0 ? Math.min(highlightedIndex, suggestions.length - 1) : 0;

  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery, fieldType, specialtyId]);

  // تمرير تلقائي للعنصر المحدد عند التنقل بالأسهم
  useEffect(() => {
    if (!isOpen) return;
    itemRefs.current[safeHighlightedIndex]?.scrollIntoView({
      block: 'nearest',
    });
  }, [safeHighlightedIndex, isOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleContainerBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!containerRef.current?.contains(e.relatedTarget as Node)) {
      setIsOpen(false);
    }
  };

  const handleSelect = (item: AutocompleteItem) => {
    if (multiline && value.trim().length > 0) {
      const lines = value.split('\n');
      const lastLineRaw = lines[lines.length - 1];
      const lastLineClean = lastLineRaw.replace(/^[•\-]\s*/, '').trim();

      if (lastLineClean.length === 0) {
        // المستخدم على سطر جديد فارغ (بعد الضغط على Enter)
        lines[lines.length - 1] = `• ${item.value}`;
        onChange(lines.join('\n'));
      } else if (
        item.value.toLowerCase().includes(lastLineClean.toLowerCase()) ||
        item.labelAr?.toLowerCase().includes(lastLineClean.toLowerCase())
      ) {
        // استبدال النص الجزئي المكتوب في السطر الأخير بالاقتراح الكامل
        const shouldBullet = lines.length > 1 || lastLineRaw.trimStart().startsWith('•');
        lines[lines.length - 1] = shouldBullet ? `• ${item.value}` : item.value;
        onChange(lines.join('\n'));
      } else {
        onChange(`${value.trimEnd()}\n• ${item.value}`);
      }
    } else {
      onChange(item.value);
    }

    onSelectSuggestion?.(item);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!isOpen || suggestions.length === 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    const activeItem = suggestions[safeHighlightedIndex];

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' && !multiline && activeItem) {
      e.preventDefault();
      handleSelect(activeItem);
    } else if (e.key === 'Tab' && !e.shiftKey && activeItem) {
      e.preventDefault();
      handleSelect(activeItem);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const sharedInputProps = {
    id: inputId,
    value,
    dir,
    placeholder,
    role: 'combobox' as const,
    'aria-expanded': isOpen && suggestions.length > 0,
    'aria-controls': listboxId,
    'aria-autocomplete': 'list' as const,
    'aria-activedescendant':
      isOpen && suggestions[safeHighlightedIndex]
        ? `${listboxId}-option-${safeHighlightedIndex}`
        : undefined,
    onFocus: () => setIsOpen(true),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onChange(e.target.value);
      setIsOpen(true);
    },
    onKeyDown: handleKeyDown,
    className:
      'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm transition placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15',
  };

  return (
    <div
      ref={containerRef}
      onBlur={handleContainerBlur}
      className={`relative w-full ${className}`}
    >
      {label && (
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor={inputId} className="text-xs font-semibold text-slate-700">
            {label}
          </label>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 transition hover:bg-teal-100"
            title="عرض القوالب والإكمال التلقائي"
          >
            <Sparkles className="h-3 w-3" />
            <span>قوالب سريعة ({suggestions.length})</span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      )}

      <div className="relative">
        {multiline ? (
          <textarea {...sharedInputProps} rows={rows} />
        ) : (
          <input {...sharedInputProps} type="text" />
        )}
      </div>

      {isOpen && suggestions.length > 0 && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-50 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5"
        >
          <div className="mb-1 flex items-center justify-between border-b border-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-400">
            <span>اختر للإدراج الفوري بدون أخطاء إملائية</span>
            <span>{multiline ? 'Tab' : 'Enter / Tab'}</span>
          </div>
          {suggestions.map((item, idx) => {
            const isHighlighted = idx === safeHighlightedIndex;
            return (
              <button
                key={item.id}
                id={`${listboxId}-option-${idx}`}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => handleSelect(item)}
                className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-right transition ${
                  isHighlighted
                    ? 'bg-teal-50 text-teal-950'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-semibold">{item.value}</span>
                    {item.category && (
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {item.category}
                      </span>
                    )}
                  </div>
                  {(item.labelAr || item.defaultDoseOrDetail) && (
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {[item.labelAr, item.defaultDoseOrDetail].filter(Boolean).join(' — ')}
                    </p>
                  )}
                </div>
                {isHighlighted && (
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
