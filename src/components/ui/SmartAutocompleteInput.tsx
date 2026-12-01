'use client';

import React, { useState, useRef, useEffect } from 'react';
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
  const containerRef = useRef<HTMLDivElement>(null);

  const suggestions: AutocompleteItem[] = React.useMemo(() => {
    const base = getAutocompleteSuggestions(fieldType, specialtyId, value);
    if (!customSuggestions || customSuggestions.length === 0) return base;
    const q = value.trim().toLowerCase();
    const filteredCustom = q
      ? customSuggestions.filter(
          (item) =>
            item.value.toLowerCase().includes(q) ||
            (item.labelAr && item.labelAr.toLowerCase().includes(q))
        )
      : customSuggestions;
    const merged = [...filteredCustom, ...base];
    const seen = new Set<string>();
    return merged.filter((item) => {
      if (seen.has(item.value)) return false;
      seen.add(item.value);
      return true;
    }).slice(0, 12);
  }, [fieldType, specialtyId, value, customSuggestions]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [value, fieldType, specialtyId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (item: AutocompleteItem) => {
    if (multiline && value.trim().length > 0 && !value.endsWith('\n')) {
      // إذا كان الحقل متعدد الأسطر ويحتوي نصاً، نضيف الخيار بسطر جديد أو نستبدل السطر الأخير
      const lines = value.split('\n');
      const lastLine = lines[lines.length - 1].trim();
      if (item.value.toLowerCase().startsWith(lastLine.toLowerCase()) && lastLine.length > 0) {
        lines[lines.length - 1] = item.value;
        onChange(lines.join('\n'));
      } else {
        onChange(`${value.trim()}\n• ${item.value}`);
      }
    } else {
      onChange(item.value);
    }

    if (onSelectSuggestion) {
      onSelectSuggestion(item);
    }
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!isOpen || suggestions.length === 0) {
      if (e.key === 'ArrowDown') {
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' && !multiline) {
      e.preventDefault();
      handleSelect(suggestions[highlightedIndex]);
    } else if (e.key === 'Tab' && suggestions[highlightedIndex]) {
      e.preventDefault();
      handleSelect(suggestions[highlightedIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {label && (
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-700">{label}</label>
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 transition hover:bg-teal-100"
            title="عرض القوالب والإكمال التلقائي"
          >
            <Sparkles className="h-3 w-3" />
            <span>قوالب سريعة ({suggestions.length})</span>
            <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      )}

      <div className="relative">
        {multiline ? (
          <textarea
            value={value}
            rows={rows}
            dir={dir}
            placeholder={placeholder}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm transition placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
          />
        ) : (
          <input
            type="text"
            value={value}
            dir={dir}
            placeholder={placeholder}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm transition placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
          />
        )}
      </div>

      {isOpen && suggestions.length > 0 && (
        <div className="absolute z-50 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5">
          <div className="mb-1 flex items-center justify-between border-b border-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-400">
            <span>اختر للإدراج الفوري بدون أخطاء إملائية</span>
            <span>Enter / Tab</span>
          </div>
          {suggestions.map((item, idx) => {
            const isHighlighted = idx === highlightedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => handleSelect(item)}
                className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-right transition ${
                  isHighlighted ? 'bg-teal-50 text-teal-950' : 'text-slate-700 hover:bg-slate-50'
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
                {isHighlighted && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
