'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Sparkles, Search, Plus } from 'lucide-react';
import { AutocompleteItem, ClinicalFieldKey, SpecialtyId } from '@/types/logos';
import { getSpecialtySuggestions } from '@/data/specialties';
export interface SmartAutocompleteInputProps {
value: string;
onChange: (nextValue: string) => void;
onSelectItem?: (item: AutocompleteItem) => void;
specialtyId: SpecialtyId;
field: ClinicalFieldKey;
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
}
export default function SmartAutocompleteInput({
value,
onChange,
onSelectItem,
specialtyId,
field,
customItems,
label,
placeholder,
multiline = false,
rows = 3,
appendMode = false,
appendSeparator = '\n• ',
showQuickChips = true,
maxQuickChips = 4,
dir = 'auto',
className = '',
disabled = false,
}: SmartAutocompleteInputProps) {
const [isOpen, setIsOpen] = useState(false);
const [highlightedIndex, setHighlightedIndex] = useState(0);
const [searchFilter, setSearchFilter] = useState('');
const containerRef = useRef<HTMLDivElement>(null);
// Extract active line/token for smart filtering in multiline mode
const effectiveQuery = useMemo(() => {
if (searchFilter.trim()) return searchFilter;
if (!multiline) return value;
const lines = value.split('\n');
const lastLine = lines[lines.length - 1] || '';
return lastLine.length <= 40 ? lastLine.replace(/^[•-\s]+/, '') : '';
}, [value, multiline, searchFilter]);
const suggestions = useMemo(() => {
const base = customItems?.length
? customItems.filter((item) => {
const q = effectiveQuery.trim().toLowerCase();
if (!q) return true;
return `${item.value} ${item.labelAr || ''} ${item.labelEn || ''} ${item.defaultDoseOrDetail || ''}`
.toLowerCase()
.includes(q);
})
: getSpecialtySuggestions(specialtyId, field, effectiveQuery);
return base.slice(0, 30);
}, [specialtyId, field, effectiveQuery, customItems]);
const quickChips = useMemo(() => {
if (!showQuickChips) return [];
const base = customItems?.length
? customItems
: getSpecialtySuggestions(specialtyId, field, '');
return base.slice(0, maxQuickChips);
}, [specialtyId, field, showQuickChips, maxQuickChips, customItems]);
useEffect(() => {
setHighlightedIndex(0);
}, [suggestions.length, isOpen]);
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
const applySelection = (item: AutocompleteItem) => {
if (onSelectItem) {
onSelectItem(item);
}
if (appendMode) {
const trimmed = value.trim();
if (!trimmed) {
onChange(item.value);
} else if (trimmed.toLowerCase().includes(item.value.toLowerCase())) {
// Avoid duplicating identical template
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
setIsOpen(true);
return;
}
if (!isOpen || suggestions.length === 0) return;
if (e.key === 'ArrowDown') {
e.preventDefault();
setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
} else if (e.key === 'ArrowUp') {
e.preventDefault();
setHighlightedIndex((prev) =>
prev === 0 ? suggestions.length - 1 : prev - 1
);
} else if (e.key === 'Enter' && (!multiline || e.ctrlKey || !value.includes('\n'))) {
if (!multiline || e.ctrlKey) {
e.preventDefault();
const picked = suggestions[highlightedIndex];
if (picked) applySelection(picked);
}
} else if (e.key === 'Escape') {
e.preventDefault();
setIsOpen(false);
}
};
const baseInputClasses =
'w-full rounded-xl border border-clinic-border bg-clinic-card px-3.5 py-2.5 text-sm text-clinic-ink placeholder:text-clinic-muted outline-none transition duration-150 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 disabled:opacity-60';
return (
<div ref={containerRef} className={`relative w-full ${className}`}>
{label && (
<div className="mb-1.5 flex items-center justify-between gap-2">
<label className="text-xs font-bold text-clinic-ink">{label}</label>
<button
type="button"
disabled={disabled}
onClick={() => setIsOpen((prev) => !prev)}
className="inline-flex items-center gap-1 rounded-lg bg-teal-600/10 px-2 py-0.5 text-[11px] font-semibold text-teal-700 transition hover:bg-teal-600/20 dark:text-teal-300"
>
<Sparkles className="h-3 w-3" />
<span>قوالب سريعة ({suggestions.length})</span>
<ChevronDown
className={`h-3 w-3 transition-transform ${ isOpen ? 'rotate-180' : '' }`}
/>
</button>
</div>
)}
<div className="relative">
{multiline ? (
<textarea
value={value}
onChange={(e) => {
onChange(e.target.value);
if (!isOpen) setIsOpen(true);
}}
onFocus={() => setIsOpen(true)}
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
onFocus={() => setIsOpen(true)}
onKeyDown={handleKeyDown}
dir={dir}
disabled={disabled}
placeholder={placeholder}
className={baseInputClasses}
/>
)}
{/* Dropdown Menu */}
{isOpen && !disabled && (
<div className="animate-fade-slide-up absolute inset-x-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-clinic-border bg-clinic-card shadow-clinical-lg">
{/* Search bar inside dropdown for multiline convenience */}
<div className="flex items-center gap-2 border-b border-clinic-border bg-clinic-subtle/70 px-3 py-1.5">
<Search className="h-3.5 w-3.5 shrink-0 text-clinic-muted" />
<input
type="text"
value={searchFilter}
onChange={(e) => setSearchFilter(e.target.value)}
placeholder="فلترة القوالب (عربي / English / ICD-10)..."
className="w-full bg-transparent text-xs text-clinic-ink placeholder:text-clinic-muted outline-none"
/>
{appendMode && (
<span className="shrink-0 rounded bg-teal-600/10 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
إضافة +
</span>
)}
</div>
<div className="max-h-60 overflow-y-auto py-1">
{suggestions.length === 0 ? (
<div className="px-3 py-4 text-center text-xs text-clinic-muted">
لا توجد قوالب مطابقة — يمكنك الاستمرار بالكتابة الحرة.
</div>
) : (
suggestions.map((item, idx) => {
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
className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-start text-xs transition ${ isActive ? 'bg-teal-600/10 text-clinic-ink' : 'text-clinic-ink hover:bg-clinic-subtle' }`}
>
<div className="min-w-0 flex-1">
<div className="font-semibold leading-snug">
{item.value}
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
<span className="rounded bg-clinic-subtle px-1.5 py-0.5 text-[10px] text-clinic-muted">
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
{/* Quick One-Tap Specialty Chips */}
{showQuickChips && quickChips.length > 0 && !disabled && (
<div className="mt-1.5 flex flex-wrap gap-1.5">
{quickChips.map((chip) => (
<button
key={`chip-${chip.id}`}
type="button"
onClick={() => applySelection(chip)}
className="inline-flex max-w-full items-center gap-1 rounded-lg border border-clinic-border bg-clinic-subtle/70 px-2 py-1 text-[11px] font-medium text-clinic-secondary transition hover:border-teal-600/40 hover:bg-teal-600/10 hover:text-teal-700 dark:hover:text-teal-300"
>
<Plus className="h-3 w-3 shrink-0 text-teal-600 dark:text-teal-400" />
<span className="truncate max-w-[230px]">{chip.value}</span>
</button>
))}
</div>
)}
</div>
);
}

// Named export so both `import X from` and `import { X } from` work
export { SmartAutocompleteInput };
