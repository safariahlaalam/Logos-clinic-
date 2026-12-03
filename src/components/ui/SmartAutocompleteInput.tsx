'use client';

import React, { useMemo, useState } from 'react';
import { searchClinicalCatalog } from '@/data/catalogExpansion';
import { SpecialtyId } from '@/types/logos';

interface SmartAutocompleteInputProps {
  value: string;
  onChange: (nextVal: string) => void;
  placeholder?: string;
  specialtyId: SpecialtyId;
  category?: 'complaint' | 'history' | 'exam' | 'diagnosis' | 'lab' | 'drug' | 'referral' | 'all';
  multiline?: boolean;
  rows?: number;
  dir?: 'rtl' | 'ltr';
  className?: string;
}

export function SmartAutocompleteInput({
  value,
  onChange,
  placeholder,
  specialtyId,
  category = 'all',
  multiline = false,
  rows = 3,
  dir,
  className = '',
}: SmartAutocompleteInputProps) {
  const [focused, setFocused] = useState(false);

  // استخراج آخر كلمة/عبارة يكتبها الطبيب حالياً
  const activeToken = useMemo(() => {
    const parts = value.split(/[\n،,;]+/);
    return (parts[parts.length - 1] || '').trim();
  }, [value]);

  const suggestions = useMemo(() => {
    if (!focused || activeToken.length < 2) return [];
    return searchClinicalCatalog({
      query: activeToken,
      category: category === 'all' ? undefined : (category as never),
      specialtyId,
      limit: 7,
    });
  }, [focused, activeToken, category, specialtyId]);

  const applySuggestion = (chosenText: string) => {
    const parts = value.split(/([\n،,;]+)/);
    if (parts.length <= 1) {
      onChange(chosenText);
    } else {
      parts[parts.length - 1] = ` ${chosenText}`;
      onChange(parts.join('').trim());
    }
    setFocused(false);
  };

  return (
    <div className="relative w-full">
      {multiline ? (
        <textarea
          rows={rows}
          dir={dir}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 160)}
          onChange={(e) => {
            setFocused(true);
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          className={`logos-input w-full ${className}`}
        />
      ) : (
        <input
          type="text"
          dir={dir}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 160)}
          onChange={(e) => {
            setFocused(true);
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          className={`logos-input w-full ${className}`}
        />
      )}

      {suggestions.length > 0 && (
        <div className="absolute inset-x-0 z-40 mt-1 max-h-48 overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1 shadow-xl">
          {suggestions.map((item) => (
            <button
              key={item.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applySuggestion(item.labelEn || item.labelAr);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-start text-xs hover:bg-clinic-subtle"
            >
              <span className="font-bold text-clinic-ink">{item.labelEn}</span>
              <span className="text-[11px] text-clinic-secondary">{item.labelAr}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
