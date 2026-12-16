'use client';

// Surgical Studio: search the full ICD-10-PCS procedure catalogue and show the
// operated body part in 3D where the atlas has it. Codes and titles only.

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Box, Scissors, Search } from 'lucide-react';
import { linkedCount, loadPcsCatalogue as loadCatalogue, searchPcs, type PcsCatalogue } from '@/lib/studio/pcsCatalogue';
import { composable } from '@/lib/studio/sim/compose';

interface Props {
  isAr: boolean;
  /** Frame this atlas structure in the 3D view; only that side when the code names one. */
  onShow: (atlasName: string, side?: 'left' | 'right') => void;
  /** Run the interactive simulation composed from this code. */
  onSimulate?: (code: string) => void;
}

export default function PcsCataloguePanel({ isAr, onShow, onSimulate }: Props) {
  const [query, setQuery] = useState('');
  const [withAnatomy, setWithAnatomy] = useState(false);
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'ready'>('idle');
  const [cat, setCat] = useState<PcsCatalogue | null>(null);
  const deferred = useDeferredValue(query);

  const start = () => {
    if (state === 'loading' || state === 'ready') return;
    setState('loading');
    loadCatalogue().then((c) => {
      setCat(c);
      setState(c ? 'ready' : 'error');
    });
  };
  useEffect(() => {
    if (query.trim().length >= 2) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const found = useMemo(() => (cat ? searchPcs(cat, deferred, { withAnatomy }) : null), [cat, deferred, withAnatomy]);
  const linked = useMemo(() => (cat ? linkedCount(cat) : 0), [cat]);

  return (
    <section aria-label={isAr ? 'دليل الإجراءات ICD-10-PCS' : 'ICD-10-PCS procedure catalogue'} data-testid="pcs-catalogue">
      <h3 className="mb-1 text-[11px] font-semibold text-studio-mute">
        {isAr ? 'دليل الإجراءات (ICD-10-PCS)' : 'Procedure catalogue (ICD-10-PCS)'}
      </h3>
      <label className="flex items-center gap-2 rounded-md border border-studio-line bg-studio-bg2 px-2.5 py-1.5 focus-within:border-studio-accent/60">
        <Search className="h-3.5 w-3.5 shrink-0 text-studio-mute" />
        <input
          type="search"
          dir="ltr"
          data-testid="pcs-search"
          value={query}
          onFocus={start}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isAr ? 'ابحث بالاسم أو الرمز، مثل: bypass femoral أو 0DTJ' : 'Search by words or code, e.g. bypass femoral or 0DTJ'}
          aria-label={isAr ? 'ابحث في دليل الإجراءات' : 'Search the procedure catalogue'}
          className="w-full bg-transparent text-studio-ink placeholder:text-studio-mute focus:outline-none"
        />
      </label>
      <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-studio-mute">
        <input type="checkbox" data-testid="pcs-with-anatomy" checked={withAnatomy} onChange={(e) => setWithAnatomy(e.target.checked)} />
        {isAr ? 'فقط ما له تشريح ثلاثي الأبعاد في الأطلس' : 'Only codes with 3D anatomy in the atlas'}
      </label>
      <p className="mt-1.5 text-[11px] leading-relaxed text-studio-mute">
        {isAr
          ? 'الرموز والعناوين الرسمية من CMS بالإنجليزية فقط. هذا دليل وليس خطوات جراحية؛ المحتوى المرحلي يحتاج مراجعة أخصائي.'
          : 'Official CMS codes and titles, in English. A catalogue, not operative steps; staged content needs specialist review.'}
      </p>
      {state === 'loading' && <p className="mt-2 text-studio-mute">{isAr ? 'جارٍ تحميل الدليل…' : 'Loading the catalogue…'}</p>}
      {state === 'error' && (
        <p className="mt-2 text-studio-mute" role="alert">
          {isAr ? 'تعذّر تحميل الدليل. ' : 'The catalogue could not be loaded. '}
          <button type="button" className="underline" onClick={start}>
            {isAr ? 'أعد المحاولة' : 'Try again'}
          </button>
        </p>
      )}
      {cat && found && (
        <>
          <p className="mt-2 text-[11px] text-studio-mute" data-testid="pcs-count">
            {deferred.trim().length < 2
              ? isAr
                ? `${cat.codes.length.toLocaleString()} رمزاً (إصدار ${cat.version})، منها ${linked.toLocaleString()} مرتبطة بالأطلس.`
                : `${cat.codes.length.toLocaleString()} codes (${cat.version} release), ${linked.toLocaleString()} linked to the atlas.`
              : isAr
                ? `${found.total.toLocaleString()} نتيجة${found.total > found.results.length ? `، يظهر أول ${found.results.length}` : ''}`
                : `${found.total.toLocaleString()} matches${found.total > found.results.length ? `, showing the first ${found.results.length}` : ''}`}
          </p>
          <ul className="mt-1 space-y-1" dir="ltr">
            {found.results.map((r) => (
              <li key={r.code} className="rounded-md border border-studio-line bg-studio-bg2 px-2.5 py-1.5 text-studio-ink" data-testid={`pcs-${r.code}`}>
                <div className="flex items-start gap-2">
                  <code className="shrink-0 font-mono text-[11px] text-studio-accent">{r.code}</code>
                  <span className="flex-1 leading-snug">{r.title}</span>
                </div>
                {r.bodyPart?.atlas.length ? (
                  <button
                    type="button"
                    data-testid={`pcs-show-${r.code}`}
                    onClick={() => onShow(r.bodyPart!.atlas[0], r.bodyPart!.side === 'left' || r.bodyPart!.side === 'right' ? r.bodyPart!.side : undefined)}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] text-studio-accent hover:underline"
                  >
                    <Box className="h-3 w-3" />
                    {isAr
                      ? `اعرض ${r.bodyPart.atlas[0]}${r.bodyPart.side === 'right' ? ' (الأيمن)' : r.bodyPart.side === 'left' ? ' (الأيسر)' : ''} ثلاثي الأبعاد`
                      : `Show ${r.bodyPart.atlas[0]}${r.bodyPart.side === 'right' || r.bodyPart.side === 'left' ? ` (${r.bodyPart.side})` : ''} in 3D`}
                  </button>
                ) : null}
                {onSimulate && composable(r.code) ? (
                  <button
                    type="button"
                    data-testid={`pcs-simulate-${r.code}`}
                    onClick={() => onSimulate(r.code)}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] text-studio-accent hover:underline ltr:ml-3 rtl:mr-3"
                  >
                    <Scissors className="h-3 w-3" />
                    {isAr ? 'محاكاة تفاعلية' : 'Simulate'}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
