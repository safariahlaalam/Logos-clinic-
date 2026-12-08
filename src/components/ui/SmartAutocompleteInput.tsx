'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Loader2, Sparkles, Clock, Check } from 'lucide-react';
import {
  TypeaheadField,
  TypeaheadSuggestion,
  computeGhostCompletion,
  queryLocalTypeahead,
  readUsageCounts,
  recordTypeaheadSelection,
} from '@/lib/medical-typeahead-index';
import {
  hasTerminologyLibrary,
  loadTerminologyLibrary,
  searchTerminologyLibrary,
} from '@/lib/terminology/library';
import { SpecialtyId } from '@/types/logos';
import { DictationButton } from '@/components/voice/DictationButton';

export interface SmartAutocompleteInputProps {
  field: TypeaheadField;
  value: string;
  onChange: (nextValue: string) => void;
  onSelectSuggestion?: (suggestion: TypeaheadSuggestion) => void;
  specialtyId?: SpecialtyId;
  clinicalContext?: Record<string, unknown>;
  placeholder?: string;
  label?: string;
  multiline?: boolean;
  rows?: number;
  dir?: 'rtl' | 'ltr' | 'auto';
  enableServerAi?: boolean;
  appendMode?: boolean;
  className?: string;
  disabled?: boolean;
}

export function SmartAutocompleteInput({
  field,
  value,
  onChange,
  onSelectSuggestion,
  specialtyId = 'internal_medicine',
  clinicalContext,
  placeholder,
  label,
  multiline = false,
  rows = 3,
  dir = 'auto',
  enableServerAi = true,
  appendMode = false,
  className = '',
  disabled = false,
}: SmartAutocompleteInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [aiSuggestions, setAiSuggestions] = useState<TypeaheadSuggestion[]>([]);
  const [aiLoading, setAiLoading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Extract the active line/phrase when multiline appendMode is enabled
  const activeQuery = useMemo(() => {
    if (!multiline || !appendMode) return value;
    const lines = value.split('\n');
    return lines[lines.length - 1] || '';
  }, [value, multiline, appendMode]);

  // Large offline library for this field (thousands of entries), loaded on first focus.
  const [libraryReady, setLibraryReady] = useState(false);
  useEffect(() => {
    if (!isFocused || libraryReady || !hasTerminologyLibrary(field)) return;
    let cancelled = false;
    loadTerminologyLibrary(field).then((idx) => {
      if (!cancelled && idx) setLibraryReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isFocused, field, libraryReady]);

  // 1. Instant local lookup: curated favourites + nearest matches from the big library
  const libraryMatches = useMemo(() => {
    if (isComposing || !libraryReady) return [];
    return searchTerminologyLibrary({
      field,
      query: activeQuery,
      limit: 15,
      usage: readUsageCounts(),
    });
  }, [field, activeQuery, isComposing, libraryReady]);

  const localSuggestions = useMemo(() => {
    if (isComposing) return [];
    const curated = queryLocalTypeahead({
      field,
      query: activeQuery,
      specialtyId,
      limit: 6,
    });
    if (!activeQuery.trim()) return curated;
    return [...curated, ...libraryMatches].sort((a, b) => b.score - a.score);
  }, [field, activeQuery, specialtyId, isComposing, libraryMatches]);

  // The AI re-ranks these nearest matches (typos, Iraqi Arabic, word order).
  const candidateTexts = useMemo(
    () => libraryMatches.map((s) => s.text),
    [libraryMatches]
  );

  // 2. Debounced (150 ms) server-backed AI suggestions with AbortController cancellation
  useEffect(() => {
    if (!enableServerAi || !isFocused || isComposing) {
      return;
    }

    const trimmed = activeQuery.trim();
    if (trimmed.length < 3) {
      setAiSuggestions([]);
      setAiLoading(false);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setAiLoading(true);

      try {
        const res = await fetch('/api/ai-autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prefix: trimmed,
            field,
            specialtyId,
            clinicalContext: clinicalContext || {},
            candidates: candidateTexts,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!controller.signal.aborted && Array.isArray(data?.suggestions)) {
          setAiSuggestions(data.suggestions);
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setAiSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setAiLoading(false);
        }
      }
    }, 150);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, [activeQuery, field, specialtyId, clinicalContext, enableServerAi, isFocused, isComposing, candidateTexts]);

  // Merge: the AI's picks come first (keeping the library's Arabic/code when it picked
  // a library entry), then the remaining local nearest matches.
  const mergedSuggestions = useMemo(() => {
    const localByKey = new Map(localSuggestions.map((s) => [s.text.toLowerCase(), s]));
    const seen = new Set<string>();
    const combined: TypeaheadSuggestion[] = [];
    const aiFirst = aiSuggestions.map((ai) => {
      const lib = localByKey.get(ai.text.toLowerCase());
      return lib ? { ...lib, source: 'ai' as const } : ai;
    });
    for (const item of [...aiFirst, ...localSuggestions]) {
      const key = item.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
    }
    return combined.slice(0, 8);
  }, [localSuggestions, aiSuggestions]);

  useEffect(() => {
    setActiveIndex(0);
  }, [mergedSuggestions.length, activeQuery]);

  // Ghost text (single-line input only to keep cursor/overlay alignment crisp)
  const ghostSuffix = useMemo(() => {
    if (multiline || !isFocused || isComposing) return '';
    return computeGhostCompletion(value, mergedSuggestions[activeIndex] || mergedSuggestions[0]);
  }, [multiline, isFocused, isComposing, value, mergedSuggestions, activeIndex]);

  const applySuggestion = useCallback(
    (suggestion: TypeaheadSuggestion) => {
      recordTypeaheadSelection(field, suggestion.text);

      if (multiline && appendMode) {
        const lines = value.split('\n');
        lines[lines.length - 1] = suggestion.text;
        const nextVal = lines.join('\n');
        onChange(nextVal.endsWith('\n') ? nextVal : `${nextVal}\n`);
      } else {
        onChange(suggestion.text);
      }

      onSelectSuggestion?.(suggestion);
      setAiSuggestions([]);
      if (!appendMode) {
        setIsFocused(false);
      }
    },
    [field, multiline, appendMode, value, onChange, onSelectSuggestion]
  );

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    if (isComposing) return;

    // Accept ghost text on Tab
    if (e.key === 'Tab' && ghostSuffix) {
      e.preventDefault();
      const top = mergedSuggestions[activeIndex] || mergedSuggestions[0];
      if (top) applySuggestion(top);
      return;
    }

    if (!isFocused || mergedSuggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % mergedSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev === 0 ? mergedSuggestions.length - 1 : prev - 1
      );
    } else if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) {
      if (mergedSuggestions[activeIndex]) {
        e.preventDefault();
        applySuggestion(mergedSuggestions[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsFocused(false);
    }
  };

  const showDropdown =
    isFocused && !disabled && (mergedSuggestions.length > 0 || aiLoading);

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {label && (
        <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-clinic-secondary">
          <span className="flex items-center gap-1">
            <span>{label}</span>
            <DictationButton value={value} onChange={onChange} multiline={multiline} disabled={disabled} />
          </span>
          {aiLoading && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-clinic-accent">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>AI</span>
            </span>
          )}
        </label>
      )}

      <div className="relative">
        {/* Inline Ghost Text Mirror (Single-line only) */}
        {!multiline && ghostSuffix && (
          <div
            aria-hidden="true"
            dir={dir}
            className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre px-[0.8rem] py-[0.55rem] text-xs"
          >
            <span className="invisible">{value}</span>
            <span className="text-clinic-muted/60">{ghostSuffix}</span>
          </div>
        )}

        {multiline ? (
          <textarea
            rows={rows}
            dir={dir}
            disabled={disabled}
            value={value}
            placeholder={placeholder}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setTimeout(() => setIsFocused(false), 170)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={(e) => {
              setIsComposing(false);
              onChange(e.currentTarget.value);
            }}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            className="logos-input w-full text-xs leading-relaxed"
          />
        ) : (
          <input
            type="text"
            dir={dir}
            disabled={disabled}
            value={value}
            placeholder={placeholder}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setTimeout(() => setIsFocused(false), 170)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={(e) => {
              setIsComposing(false);
              onChange(e.currentTarget.value);
            }}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            className="logos-input relative z-10 w-full bg-transparent text-xs"
          />
        )}
      </div>

      {!label && (
        <DictationButton value={value} onChange={onChange} multiline={multiline} disabled={disabled} className="absolute end-1 top-1 z-20 rounded-md bg-[var(--clinic-card)]/80" />
      )}

      {/* Dropdown Suggestions */}
      {showDropdown && (
        <div className="absolute inset-x-0 z-40 mt-1 max-h-60 overflow-y-auto rounded-xl border border-clinic-border bg-clinic-card p-1.5 shadow-clinical-lg">
          {mergedSuggestions.map((item, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  applySuggestion(item);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition ${
                  isActive
                    ? 'bg-clinic-accentSoft text-clinic-ink'
                    : 'text-clinic-ink hover:bg-clinic-subtle'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{item.text}</div>
                  {item.secondaryText && (
                    <div className="mt-0.5 truncate text-[11px] text-clinic-secondary">
                      {item.secondaryText}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {item.badge && (
                    <span className="rounded-md bg-clinic-subtle px-1.5 py-0.5 font-mono text-[10px] font-bold text-clinic-secondary">
                      {item.badge}
                    </span>
                  )}
                  {item.source === 'ai' ? (
                    <Sparkles className="h-3 w-3 text-clinic-accent" />
                  ) : item.source === 'recent' ? (
                    <Clock className="h-3 w-3 text-amber-500" />
                  ) : isActive ? (
                    <Check className="h-3 w-3 text-clinic-accent" />
                  ) : null}
                </div>
              </button>
            );
          })}

          {aiLoading && mergedSuggestions.length === 0 && (
            <div className="flex items-center gap-2 px-3 py-2 text-xs text-clinic-secondary">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-clinic-accent" />
              <span>Searching medical terminology...</span>
            </div>
          )}
        </div>
      )}

    </div>
  );
}

export default SmartAutocompleteInput;
