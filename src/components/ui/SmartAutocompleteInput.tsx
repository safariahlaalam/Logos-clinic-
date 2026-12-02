'use client';
// ============================================================================
// LOGOS Clinic — Smart Clinical Autocomplete & Embedded Phrase Templates Input
// (Phase 2.3, Phase 5, Phase 13 + Mandatory Features B & E)
// Calm Minimalist Design • Progressive Disclosure • Bilingual Ar/En • Keyboard First
// ============================================================================
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
Search,
Star,
Clock,
FileText,
Plus,
X,
ChevronDown,
Check,
Layers,
Bookmark,
} from 'lucide-react';
import {
AutocompleteItem,
ClinicalPhraseTemplate,
SpecialtyId,
UiLanguage,
} from '@/types/logos';
import {
AnyAutocompleteField,
getSpecialtyAutocompleteBundle,
} from '@/config/specialties';
import {
recordRecentTermValue,
toggleFavoriteTermValue,
saveLocalCustomTerm,
} from '@/lib/clinical-terminology/catalog';
export interface SmartAutocompleteInputProps {
value: string;
onChange: (value: string) => void;
/ يُستدعى عند اختيار عنصر من القائمة المنسدلة (مفيد للأدوية والإجراءات والتشخيصات) /
onSelectItem?: (item: AutocompleteItem) => void;
/* توافق عكسي اختياري في حال استدعائه باسم onSelect /
onSelect?: (value: string, item?: AutocompleteItem) => void;
field: AnyAutocompleteField;
specialtyId: SpecialtyId;
label?: string;
placeholder?: string;
multiline?: boolean;
rows?: number;
/*
￼ عند التفعيل في الحقول متعددة الأسطر، يقوم بإضافة النص المختار على سطر جديد
￼ بدلاً من مسح النص المكتوب مسبقاً (افتراضياً true عند multiline)
/
appendMode?: boolean;
disabled?: boolean;
required?: boolean;
className?: string;
inputClassName?: string;
dir?: 'rtl' | 'ltr' | 'auto';
lang?: UiLanguage;
showTemplatesButton?: boolean;
showFavorites?: boolean;
allowAddCustom?: boolean;
maxSuggestions?: number;
/* اقتراحات إضافية اختيارية تُدمج أعلى نتائج القاموس */
suggestions?: AutocompleteItem[];
icon?: React.ReactNode;
headerAction?: React.ReactNode;
onKeyDown?: (
e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
) => void;
id?: string;
name?: string;
autoFocus?: boolean;
}
type DropdownTab = 'suggested' | 'templates' | 'saved';
export default function SmartAutocompleteInput({
value,
onChange,
onSelectItem,
onSelect,
field,
specialtyId,
label,
placeholder,
multiline = false,
rows = 3,
appendMode,
disabled = false,
required = false,
className = '',
inputClassName = '',
dir = 'auto',
lang = 'ar',
showTemplatesButton = true,
showFavorites = true,
allowAddCustom = true,
maxSuggestions = 14,
suggestions,
icon,
headerAction,
onKeyDown,
id,
name,
autoFocus = false,
}: SmartAutocompleteInputProps) {
const isAr = lang === 'ar';
const effectiveAppendDefault = appendMode ?? multiline;
const [isOpen, setIsOpen] = useState(false);
const [activeTab, setActiveTab] = useState<DropdownTab>('suggested');
const [searchAllMode, setSearchAllMode] = useState(false);
const [insertMode, setInsertMode] = useState<'append' | 'replace'>(
effectiveAppendDefault ? 'append' : 'replace'
);
const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
const [storageTick, setStorageTick] = useState(0);
const [justSavedCustom, setJustSavedCustom] = useState(false);
const containerRef = useRef<HTMLDivElement>(null);
const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
const listRef = useRef<HTMLDivElement>(null);
// للحقول متعددة الأسطر نبحث بآخر سطر/عبارة يكتبها الطبيب لتسهيل الإكمال السريع داخل الفقرات
const activeQuery = useMemo(() => {
const raw = value || '';
if (!multiline) return raw.trim();
const lines = raw.split('\n');
const lastLine = (lines[lines.length - 1] || '').trim();
// إذا كان آخر سطر طويلاً جداً (قالب مكتمل مثلاً) لا نضيّق القائمة
if (lastLine.length > 70) return '';
return lastLine;
}, [value, multiline]);
const bundle = useMemo(() => {
// storageTick يضمن إعادة القراءة الفورية بعد إضافة مفضلة أو مصطلح مخصص
void storageTick;
return getSpecialtyAutocompleteBundle(field, specialtyId, activeQuery, {
limit: maxSuggestions,
searchAllMode,
});
}, [field, specialtyId, activeQuery, maxSuggestions, searchAllMode, storageTick]);
const favoriteSet = useMemo(
() => new Set(bundle.favorites.map((f) => f.value.trim().toLowerCase())),
[bundle.favorites]
);
// القائمة المسطحة المعروضة في التبويب الحالي لدعم التنقل بالأسهم
const visibleItems = useMemo((): AutocompleteItem[] => {
if (activeTab === 'templates') return [];
if (activeTab === 'saved') {
const merged = [...bundle.favorites, ...bundle.recents];
const seen = new Set<string>();
return merged.filter((item) => {
const key = item.value.trim().toLowerCase();
if (seen.has(key)) return false;
seen.add(key);
return true;
});
}
const customExternal = (suggestions || []).filter((item) => {
if (!activeQuery) return true;
return item.value.toLowerCase().includes(activeQuery.toLowerCase());
});
const baseList = activeQuery
? [...customExternal, ...bundle.searchMatches, ...bundle.crossSpecialtyMatches]
: [
...customExternal,
...bundle.favorites.slice(0, 4),
...bundle.recents.slice(0, 3),
...bundle.frequent,
];
const seen = new Set<string>();
return baseList.filter((item) => {
const key = item.value.trim().toLowerCase();
if (!key || seen.has(key)) return false;
seen.add(key);
return true;
});
}, [activeTab, activeQuery, bundle, suggestions]);
// إغلاق القائمة عند النقر خارج المكوّن
useEffect(() => {
const handleOutsideClick = (event: MouseEvent) => {
if (
containerRef.current &&
!containerRef.current.contains(event.target as Node)
) {
setIsOpen(false);
setHighlightedIndex(-1);
}
};
document.addEventListener('mousedown', handleOutsideClick);
return () => document.removeEventListener('mousedown', handleOutsideClick);
}, []);
// مزامنة مؤشر التمييز عند تغيّر النتائج
useEffect(() => {
setHighlightedIndex(-1);
}, [activeQuery, activeTab, isOpen]);
// تمرير العنصر المميز بالأسهم داخل مجال الرؤية
useEffect(() => {
if (highlightedIndex < 0 || !listRef.current) return;
const el = listRef.current.querySelector<HTMLElement>(
⁠[data-option-index="${highlightedIndex}"]⁠
);
if (el) {
el.scrollIntoView({ block: 'nearest' });
}
}, [highlightedIndex]);
const applyInsertedText = useCallback(
(insertedText: string, modeOverride?: 'append' | 'replace') => {
const cleanInsert = insertedText.trim();
if (!cleanInsert) return;
const current = value || '';
const mode = modeOverride ?? (multiline ? insertMode : 'replace');
if (!multiline || mode === 'replace' || !current.trim()) {
onChange(cleanInsert);
return;
}
// في وضع الإضافة داخل textarea: إذا كان الطبيب يكتب سطراً جزئياً للبحث نستبدل السطر الأخير فقط
const lines = current.split('\n');
const lastLine = (lines[lines.length - 1] || '').trim();
if (
lastLine &&
lastLine.length <= 70 &&
activeQuery &&
cleanInsert.toLowerCase().includes(activeQuery.toLowerCase())
) {
lines[lines.length - 1] = cleanInsert;
onChange(lines.join('\n'));
} else {
const separator = current.endsWith('\n') ? '' : '\n';
onChange(⁠${current}${separator}${cleanInsert}⁠);
}
},
[value, multiline, insertMode, activeQuery, onChange]
);
const handleChooseItem = useCallback(
(item: AutocompleteItem) => {
const finalValue = item.isTemplate && item.templateBody ? item.templateBody : item.value;
applyInsertedText(finalValue);
recordRecentTermValue(bundle.storageKey, item.value);
setStorageTick((t) => t + 1);
onSelectItem?.(item);
onSelect?.(finalValue, item);
if (!multiline) {
setIsOpen(false);
}
setHighlightedIndex(-1);
},
[applyInsertedText, bundle.storageKey, onSelectItem, onSelect, multiline]
);
const handleChooseTemplate = useCallback(
(tpl: ClinicalPhraseTemplate, tplLang: 'ar' | 'en') => {
const text = tplLang === 'ar' ? tpl.bodyAr : tpl.bodyEn;
applyInsertedText(text);
recordRecentTermValue(bundle.storageKey, tpl.titleAr);
setStorageTick((t) => t + 1);
onSelect?.(text);
setIsOpen(false);
setHighlightedIndex(-1);
},
[applyInsertedText, bundle.storageKey, onSelect]
);
const handleToggleFavorite = useCallback(
(e: React.MouseEvent, itemValue: string) => {
e.preventDefault();
e.stopPropagation();
toggleFavoriteTermValue(bundle.storageKey, itemValue);
setStorageTick((t) => t + 1);
},
[bundle.storageKey]
);
const handleSaveCustomTerm = useCallback(() => {
const clean = activeQuery.trim();
if (clean.length < 2) return;
if (bundle.mappedField === 'device' || bundle.mappedField === 'diagnostic_all') {
recordRecentTermValue(bundle.storageKey, clean);
} else {
saveLocalCustomTerm({
value: clean,
category: isAr ? 'مخصص للعيادة' : 'Clinic Custom',
extendedFieldType: bundle.mappedField,
specialtyIds: [specialtyId],
});
recordRecentTermValue(bundle.storageKey, clean);
}
setStorageTick((t) => t + 1);
setJustSavedCustom(true);
setTimeout(() => setJustSavedCustom(false), 1800);
}, [activeQuery, bundle.mappedField, bundle.storageKey, isAr, specialtyId]);
const handleInternalKeyDown = (
e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
) => {
onKeyDown?.(e);
if (e.defaultPrevented) return;
if (e.key === 'Escape') {
if (isOpen) {
e.preventDefault();
setIsOpen(false);
setHighlightedIndex(-1);
}
return;
}
if (e.key === 'Tab') {
setIsOpen(false);
return;
}
if (!isOpen && (e.key === 'ArrowDown' || (e.ctrlKey && e.key === ' '))) {
e.preventDefault();
setIsOpen(true);
setHighlightedIndex(0);
return;
}
if (!isOpen || activeTab === 'templates') return;
if (e.key === 'ArrowDown') {
e.preventDefault();
if (visibleItems.length === 0) return;
setHighlightedIndex((prev) => (prev + 1) % visibleItems.length);
} else if (e.key === 'ArrowUp') {
e.preventDefault();
if (visibleItems.length === 0) return;
setHighlightedIndex((prev) =>
prev <= 0 ? visibleItems.length - 1 : prev - 1
);
} else if (e.key === 'Enter') {
if (highlightedIndex >= 0 && visibleItems[highlightedIndex]) {
e.preventDefault();
handleChooseItem(visibleItems[highlightedIndex]);
}
}
};
const hasTemplates = bundle.templates.length > 0;
const hasSaved = bundle.favorites.length > 0 || bundle.recents.length > 0;
const isCrossSpecialtyItem = (item: AutocompleteItem) =>
Boolean(item.specialtyIds && !item.specialtyIds.includes(specialtyId));
const canOfferSaveCustom =
allowAddCustom &&
activeQuery.length >= 2 &&
!visibleItems.some(
(item) => item.value.trim().toLowerCase() === activeQuery.toLowerCase()
);
const openDropdownOnTab = (tab: DropdownTab) => {
if (disabled) return;
setActiveTab(tab);
setIsOpen(true);
inputRef.current?.focus();
};
const sharedInputClasses = ⁠w-full bg-transparent text-[14px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none disabled:cursor-not-allowed ${inputClassName}⁠;
return (
<div
ref={containerRef}
className={⁠relative w-full ${className}⁠}
dir={isAr ? 'rtl' : 'ltr'}
>
{/* Header Label + Embedded Templates Trigger */}
{(label || (showTemplatesButton && hasTemplates) || headerAction) && (
<div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
{label ? (
<label
htmlFor={id}
className="flex items-center gap-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-300"
>
{icon && (
<span className="text-slate-400 dark:text-slate-500">{icon}</span>
)}
<span>{label}</span>
{required && (
<span className="text-red-500" aria-hidden="true">
*
</span>
)}
</label>
) : (
<span />
)}
<div className="flex items-center gap-1.5">
{showTemplatesButton && hasTemplates && !disabled && (
<button
type="button"
onClick={() => openDropdownOnTab('templates')}
className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors duration-150 hover:border-teal-600/40 hover:bg-teal-50/70 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-teal-500/40 dark:hover:bg-teal-950/50 dark:hover:text-teal-300 motion-reduce:transition-none"
title={
isAr
? 'إدراج قالب سريري جاهز داخل هذا الحقل'
: 'Insert ready-made clinical phrase template'
}
>
<FileText className="h-3 w-3" />
<span>{isAr ? 'قوالب جاهزة' : 'Templates'}</span>
<span className="rounded bg-slate-200/80 px-1 text-[10px] text-slate-600 dark:bg-slate-700 dark:text-slate-300">
{bundle.templates.length}
</span>
</button>
)}
{headerAction}
</div>
</div>
)}
{/* Minimalist 1px Bordered Input Box */}
<div
className={⁠group relative rounded-lg border bg-white transition-all duration-150 motion-reduce:transition-none dark:bg-slate-900 ${ isOpen ? 'border-teal-600 ring-2 ring-teal-600/15 dark:border-teal-500 dark:ring-teal-500/20' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700/80 dark:hover:border-slate-600' } ${disabled ? 'opacity-60 bg-slate-50 dark:bg-slate-900/50' : ''}⁠}
>
<div className="flex items-start gap-1.5 px-3 py-2">
{!multiline && (
<Search
className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-colors group-focus-within:text-teal-600 dark:text-slate-500 dark:group-focus-within:text-teal-400"
aria-hidden="true"
/>
)}
{multiline ? (
<textarea
ref={inputRef as React.RefObject<HTMLTextAreaElement>}
id={id}
name={name}
rows={rows}
dir={dir}
value={value}
disabled={disabled}
required={required}
autoFocus={autoFocus}
placeholder={placeholder}
onFocus={() => {
if (!disabled) setIsOpen(true);
}}
onChange={(e) => {
onChange(e.target.value);
if (!isOpen) setIsOpen(true);
if (activeTab !== 'suggested') setActiveTab('suggested');
}}
onKeyDown={handleInternalKeyDown}
className={⁠${sharedInputClasses} resize-y min-h-[72px]⁠}
aria-expanded={isOpen}
aria-autocomplete="list"
/>
) : (
<input
ref={inputRef as React.RefObject<HTMLInputElement>}
id={id}
name={name}
type="text"
dir={dir}
value={value}
disabled={disabled}
required={required}
autoFocus={autoFocus}
placeholder={placeholder}
autoComplete="off"
onFocus={() => {
if (!disabled) setIsOpen(true);
}}
onChange={(e) => {
onChange(e.target.value);
if (!isOpen) setIsOpen(true);
if (activeTab !== 'suggested') setActiveTab('suggested');
}}
onKeyDown={handleInternalKeyDown}
className={sharedInputClasses}
aria-expanded={isOpen}
aria-autocomplete="list"
/>
)}
{/* Compact Right Controls (Clear + Toggle Dropdown) */}
{!disabled && (
<div className="flex shrink-0 items-center gap-0.5 pt-0.5">
{value && (
<button
type="button"
onClick={() => {
onChange('');
inputRef.current?.focus();
}}
className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
aria-label={isAr ? 'مسح النص' : 'Clear text'}
>
<X className="h-3.5 w-3.5" />
</button>
)}
<button
type="button"
tabIndex={-1}
onClick={() => {
setIsOpen((prev) => !prev);
if (!isOpen) inputRef.current?.focus();
}}
className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
aria-label={isAr ? 'فتح الاقتراحات' : 'Toggle suggestions'}
>
<ChevronDown
className={⁠h-3.5 w-3.5 transition-transform duration-150 motion-reduce:transition-none ${ isOpen ? 'rotate-180 text-teal-600 dark:text-teal-400' : '' }⁠}
/>
</button>
</div>
)}
</div>
</div>
{/* Progressive-Disclosure Floating Panel /}
{isOpen && !disabled && (
<div
className="absolute z-50 mt-1.5 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg shadow-slate-900/5 dark:border-slate-700/90 dark:bg-slate-900 dark:shadow-black/40"
role="listbox"
>
{/ Compact Top Navigation Tabs inside Dropdown */}
<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/60">
<div className="flex items-center gap-1">
<button
type="button"
onMouseDown={(e) => e.preventDefault()}
onClick={() => setActiveTab('suggested')}
className={⁠rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 ${ activeTab === 'suggested' ? 'bg-teal-700 text-white dark:bg-teal-600' : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800' }⁠}
>
{activeQuery
? isAr
? ⁠نتائج البحث (${visibleItems.length})⁠
: ⁠Matches (${visibleItems.length})⁠
: isAr
? 'المقترحات'
: 'Suggested'}
</button>
{hasTemplates && (
<button
type="button"
onMouseDown={(e) => e.preventDefault()}
onClick={() => setActiveTab('templates')}
className={⁠inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 ${ activeTab === 'templates' ? 'bg-teal-700 text-white dark:bg-teal-600' : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800' }⁠}
>
<FileText className="h-3 w-3" />
<span>
{isAr
? ⁠قوالب (${bundle.templates.length})⁠
: ⁠Templates (${bundle.templates.length})⁠}
</span>
</button>
)}
{showFavorites && hasSaved && (
<button
type="button"
onMouseDown={(e) => e.preventDefault()}
onClick={() => setActiveTab('saved')}
className={⁠inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 ${ activeTab === 'saved' ? 'bg-teal-700 text-white dark:bg-teal-600' : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800' }⁠}
>
<Star className="h-3 w-3" />
<span>{isAr ? 'المفضلة والأخيرة' : 'Saved'}</span>
</button>
)}
</div>
{/* Append vs Replace Toggle for Multiline Clinical Notes */}
{multiline && (
<div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-900">
<button
type="button"
onMouseDown={(e) => e.preventDefault()}
onClick={() => setInsertMode('append')}
className={⁠rounded px-1.5 py-0.5 font-medium transition-colors ${ insertMode === 'append' ? 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400' }⁠}
>
{isAr ? 'إضافة للنص' : 'Append'}
</button>
<button
type="button"
onMouseDown={(e) => e.preventDefault()}
onClick={() => setInsertMode('replace')}
className={⁠rounded px-1.5 py-0.5 font-medium transition-colors ${ insertMode === 'replace' ? 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400' }⁠}
>
{isAr ? 'استبدال' : 'Replace'}
</button>
</div>
)}
</div>
{/* Scrollable Body /}
<div
ref={listRef}
className="max-h-72 overflow-y-auto divide-y divide-slate-100/80 dark:divide-slate-800/70"
>
{/ TAB: STRUCTURED PHRASE TEMPLATES */}
{activeTab === 'templates' ? (
bundle.templates.length > 0 ? (
bundle.templates.map((tpl) => (
<div
key={tpl.id}
className="p-2.5 transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
>
<div className="flex items-start justify-between gap-2">
<div className="min-w-0 flex-1">
<div className="flex flex-wrap items-center gap-1.5">
<span className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100">
{isAr ? tpl.titleAr : tpl.titleEn}
</span>
<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
{tpl.category}
</span>
</div>
<p className="mt-1 line-clamp-2 whitespace-pre-line text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
{isAr ? tpl.bodyAr : tpl.bodyEn}
</p>
</div>
<div className="flex shrink-0 flex-col gap-1">
<button
type="button"
onMouseDown={(e) => e.preventDefault()}
onClick={() => handleChooseTemplate(tpl, 'ar')}
className="rounded border border-teal-600/30 bg-teal-50/80 px-2 py-0.5 text-[11px] font-medium text-teal-800 transition-colors hover:bg-teal-700 hover:text-white dark:border-teal-500/30 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-600 dark:hover:text-white"
>
{isAr ? 'إدراج عربي' : 'Insert AR'}
</button>
<button
type="button"
onMouseDown={(e) => e.preventDefault()}
onClick={() => handleChooseTemplate(tpl, 'en')}
className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
>
English
</button>
</div>
</div>
</div>
))
) : (
<div className="px-3 py-6 text-center text-[12px] text-slate-500 dark:text-slate-400">
{isAr
? 'لا توجد قوالب مطابقة لهذا البحث.'
: 'No matching templates for this query.'}
</div>
)
) : (
/* TAB: SUGGESTED / SEARCH MATCHES / SAVED */
<>
{visibleItems.length > 0 ? (
visibleItems.map((item, idx) => {
const isHighlighted = idx === highlightedIndex;
const isFav = favoriteSet.has(item.value.trim().toLowerCase());
const isCross = isCrossSpecialtyItem(item);
const showCrossDivider =
activeTab === 'suggested' &&
activeQuery.length > 0 &&
isCross &&
(idx === 0 || !isCrossSpecialtyItem(visibleItems[idx - 1]));
return (
<React.Fragment key={⁠${item.id}-${idx}⁠}>
{showCrossDivider && (
<div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1 text-[10.5px] font-medium text-slate-500 dark:bg-slate-950/70 dark:text-slate-400">
<Layers className="h-3 w-3 text-slate-400" />
<span>
{isAr
? 'نتائج متداخلة من اختصاصات أخرى'
: 'Cross-Specialty Matches'}
</span>
</div>
)}
<div
data-option-index={idx}
role="option"
aria-selected={isHighlighted}
onMouseEnter={() => setHighlightedIndex(idx)}
onMouseDown={(e) => {
e.preventDefault();
handleChooseItem(item);
}}
className={⁠flex cursor-pointer items-start justify-between gap-2 px-3 py-2 text-start transition-colors duration-100 motion-reduce:transition-none ${ isHighlighted ? 'bg-teal-50/80 dark:bg-teal-950/50' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50' }⁠}
>
<div className="min-w-0 flex-1">
<div className="flex items-center gap-1.5">
{item.category === 'مستخدم مؤخراً' && (
<Clock className="h-3 w-3 shrink-0 text-slate-400" />
)}
<span className="text-[13px] font-medium leading-snug text-slate-800 dark:text-slate-100">
{item.value}
</span>
</div>
{(item.labelAr ||
item.defaultDoseOrDetail ||
item.icdCode ||
item.category) && (
<div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
{item.icdCode && (
<span className="rounded bg-slate-100 px-1.5 py-0.2 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
{item.icdCode}
</span>
)}
{item.labelAr && (
<span className="truncate">{item.labelAr}</span>
)}
{item.defaultDoseOrDetail && (
<span className="truncate text-teal-700 dark:text-teal-400">
{item.defaultDoseOrDetail}
</span>
)}
{item.category && (
<span className="rounded border border-slate-200/80 px-1.5 text-[10px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
{item.category}
</span>
)}
</div>
)}
</div>
{/* Pin / Favorite Toggle */}
{showFavorites && (
<button
type="button"
onMouseDown={(e) => handleToggleFavorite(e, item.value)}
className={⁠mt-0.5 shrink-0 rounded p-1 transition-colors ${ isFav ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40' : 'text-slate-300 hover:bg-slate-100 hover:text-slate-500 dark:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-400' }⁠}
title={
isFav
? isAr
? 'إزالة من المفضلة'
: 'Remove from favorites'
: isAr
? 'تثبيت في المفضلة'
: 'Pin to favorites'
}
aria-label={isAr ? 'مفضلة' : 'Favorite'}
>
<Star
className="h-3.5 w-3.5"
fill={isFav ? 'currentColor' : 'none'}
/>
</button>
)}
</div>
</React.Fragment>
);
})
) : (
<div className="px-3 py-5 text-center text-[12px] text-slate-500 dark:text-slate-400">
{isAr
? 'لا توجد نتائج مطابقة مباشرة — يمكنك المتابعة بالكتابة الحرة أو حفظها في مكتبة العيادة.'
: 'No exact catalog match — continue typing freely or save as a clinic custom term.'}
</div>
)}
{/* Quick Add Custom Term to Clinic Local Library */}
{canOfferSaveCustom && (
<div className="bg-slate-50/70 px-3 py-2 dark:bg-slate-950/60">
<button
type="button"
onMouseDown={(e) => {
e.preventDefault();
handleSaveCustomTerm();
}}
className="inline-flex w-full items-center justify-between rounded-md border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 transition-colors hover:border-teal-600/50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-teal-500/50 dark:hover:text-teal-300"
>
<span className="flex items-center gap-1.5 truncate">
{justSavedCustom ? (
<Check className="h-3.5 w-3.5 text-emerald-600" />
) : (
<Bookmark className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
)}
<span className="truncate">
{justSavedCustom
? isAr
? 'تم الحفظ في مكتبة العيادة'
: 'Saved to clinic library'
: isAr
? ⁠حفظ "${activeQuery}" في مكتبة العيادة⁠
: ⁠Save "${activeQuery}" to clinic library⁠}
</span>
</span>
<Plus className="h-3.5 w-3.5 shrink-0 opacity-70" />
</button>
</div>
)}
</>
)}
</div>
{/* Discreet Progressive-Disclosure Footer */}
<div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/90 px-3 py-1.5 text-[10.5px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-400">
<span>
{isAr
? ⁠${bundle.totalCatalogSize.toLocaleString()} مصطلح متاح • أسهم للانتقال و Enter للاختيار⁠
: ⁠${bundle.totalCatalogSize.toLocaleString()} terms available • ↑↓ navigate, Enter select⁠}
</span>
{activeTab === 'suggested' && bundle.totalCatalogSize > maxSuggestions && (
<button
type="button"
onMouseDown={(e) => {
e.preventDefault();
setSearchAllMode((prev) => !prev);
}}
className="font-medium text-teal-700 hover:underline dark:text-teal-400"
>
{searchAllMode
? isAr
? 'عرض مختصر'
: 'Compact view'
: isAr
? 'توسيع البحث'
: 'Search all'}
</button>
)}
</div>
</div>
)}
</div>
);
}
