'use client';

// Surgical Studio: AI surgical case analysis. The doctor pastes a report; the
// server extracts what it states (each item checked against the report), and the
// studio shows the named anatomy in the generic atlas. Nothing is saved.

import { useRef, useState } from 'react';
import { Box, FileSearch, Upload, X } from 'lucide-react';
import { extractPdfText } from '@/lib/reports/pdf-text';
import {
  CASE_GAP_LABELS,
  CASE_REPORT_LABELS,
  CASE_REPORT_TYPES,
  MAX_CASE_REPORT_CHARS,
  type CaseReportType,
  type StudioCase,
} from '@/lib/studio/caseExtraction';
import { mapCaseToAtlas, type CaseMap, type CaseTarget } from '@/lib/studio/caseMapping';
import type { StructureIndexEntry } from '@/lib/anatomy/structureIndex';

interface Props {
  isAr: boolean;
  loadEntries: () => Promise<StructureIndexEntry[]>;
  /** Highlight these atlas structures and frame them, the first one in focus. */
  onShow: (structures: Array<{ name: string; side?: 'left' | 'right' }>) => void;
}

const asRef = (e: StructureIndexEntry) => ({ name: e.nameEn, side: e.side === 'left' || e.side === 'right' ? e.side : undefined });
const sideLabel = (s: string, isAr: boolean) =>
  ({ left: isAr ? 'أيسر' : 'left', right: isAr ? 'أيمن' : 'right', bilateral: isAr ? 'الجهتين' : 'both sides', midline: isAr ? 'خط الوسط' : 'midline' })[s] ?? '';
const entryLabel = (e: StructureIndexEntry, isAr: boolean) => (e.side ? `${e.nameEn} (${sideLabel(e.side, isAr)})` : e.nameEn);

export default function CaseAnalysisPanel({ isAr, loadEntries, onShow }: Props) {
  const [open, setOpen] = useState(false);
  const [reportType, setReportType] = useState<CaseReportType>('radiology');
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ c: StudioCase; map: CaseMap } | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // The file is read on this computer; only its text goes in the box, for the doctor to check.
  const readFile = async (f: File) => {
    setFileNote(null);
    setError(null);
    setResult(null);
    const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    const isText = f.type.startsWith('text/') || /\.txt$/i.test(f.name);
    let text = '';
    try {
      if (isText) text = await f.text();
      else if (isPdf) {
        const r = await extractPdfText(new Uint8Array(await f.arrayBuffer()));
        if (r.encrypted) return setFileNote(isAr ? 'الملف محمي بكلمة مرور ولا يمكن قراءته. الصق النص بدلاً منه.' : 'This PDF is password-protected and cannot be read. Paste the text instead.');
        text = r.text;
        if (!text.trim())
          return setFileNote(
            isAr
              ? 'هذا الملف صورة ممسوحة بلا نص (يحتاج OCR، قرار P4). الصق نص التقرير.'
              : 'This PDF is a scanned image with no text layer (needs OCR, decision P4). Paste the report text.'
          );
      } else
        return setFileNote(
          isAr ? 'اختر ملف PDF أو ملفاً نصياً. قراءة الصور تحتاج OCR (قرار P4).' : 'Choose a PDF or a text file. Reading photos needs OCR (decision P4).'
        );
    } catch {
      return setFileNote(isAr ? 'تعذّرت قراءة الملف.' : 'The file could not be read.');
    }
    const clean = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    setReport(clean.slice(0, MAX_CASE_REPORT_CHARS));
    setFileNote(
      clean.length > MAX_CASE_REPORT_CHARS
        ? isAr
          ? `قُرئ ${f.name.slice(0, 80)}، واقتُطع إلى أول ${MAX_CASE_REPORT_CHARS} حرف. راجع النص قبل التحليل.`
          : `Read ${f.name.slice(0, 80)}; cut to the first ${MAX_CASE_REPORT_CHARS} characters. Check the text before analysing.`
        : isAr
          ? `قُرئ ${f.name.slice(0, 80)} على هذا الجهاز. راجع النص قبل التحليل.`
          : `Read ${f.name.slice(0, 80)} on this computer. Check the text before analysing.`
    );
  };

  const analyse = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/ai-case-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report, reportType }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; case?: StudioCase; error?: string; errorEn?: string } | null;
      if (!res.ok || !data?.ok || !data.case) {
        setError((isAr ? data?.error : data?.errorEn || data?.error) || (isAr ? 'تعذّر تحليل التقرير.' : 'The report could not be analysed.'));
        return;
      }
      const entries = await loadEntries();
      setResult({ c: data.case, map: mapCaseToAtlas(data.case, entries) });
    } catch {
      setError(isAr ? 'تعذّر الاتصال بالخادم.' : 'Could not reach the server.');
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    setReport('');
    setFileNote(null);
    setResult(null);
    setError(null);
  };

  const showCase = (map: CaseMap) => {
    const named = map.matched.filter((t) => t.kind !== 'organ' || !map.focus.length).flatMap((t) => t.entries);
    const all = [...map.focus, ...named.filter((e) => !map.focus.includes(e))];
    if (all.length) onShow(all.map(asRef));
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="case-analysis-open"
        className="flex items-center gap-2 rounded-lg border border-studio-line bg-studio-bg2/70 px-3 py-2 text-start font-semibold text-studio-ink hover:border-studio-accent/50"
      >
        <FileSearch className="h-4 w-4 text-studio-accent" />
        {isAr ? 'تحليل حالة جراحية من تقرير (ذكاء اصطناعي)' : 'Analyse a surgical case from a report (AI)'}
      </button>
    );
  }

  const c = result?.c;
  const map = result?.map;
  return (
    <section className="space-y-2 rounded-lg border border-studio-line bg-studio-bg2/70 p-2.5" data-testid="case-analysis" aria-label={isAr ? 'تحليل الحالة' : 'Case analysis'}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-semibold text-studio-ink">
          <FileSearch className="h-4 w-4 text-studio-accent" />
          {isAr ? 'تحليل الحالة الجراحية' : 'Surgical case analysis'}
        </h3>
        <button type="button" onClick={() => setOpen(false)} aria-label={isAr ? 'إغلاق' : 'Close'} className="rounded p-1 text-studio-mute hover:text-studio-ink">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="text-[11px] leading-relaxed text-studio-mute">
        {isAr
          ? 'الصق تقريراً واحداً. يُزال اسم المريض والأرقام الطويلة قبل إرساله. يُعرض فقط ما يذكره التقرير، كل بند مع نصه من التقرير. لا يُحفظ شيء في سجل المريض.'
          : 'Paste one report. Patient names and long numbers are removed before it is sent. Only what the report states is shown, each item with its words from the report. Nothing is saved to the patient record.'}
      </p>
      <select
        value={reportType}
        onChange={(e) => setReportType(e.target.value as CaseReportType)}
        data-testid="case-report-type"
        aria-label={isAr ? 'نوع التقرير' : 'Report type'}
        className="w-full rounded-md border border-studio-line bg-studio-panel px-2 py-1.5 text-studio-ink"
      >
        {CASE_REPORT_TYPES.map((t) => (
          <option key={t} value={t}>
            {isAr ? CASE_REPORT_LABELS[t].ar : CASE_REPORT_LABELS[t].en}
          </option>
        ))}
      </select>
      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.txt,application/pdf,text/plain"
        className="hidden"
        data-testid="case-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void readFile(f);
        }}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        data-testid="case-file-open"
        className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-studio-line px-2 py-1.5 text-studio-mute hover:border-studio-accent/50 hover:text-studio-ink"
      >
        <Upload className="h-3.5 w-3.5" />
        {isAr ? 'اقرأ تقريراً من ملف (PDF أو نص)' : 'Read a report from a file (PDF or text)'}
      </button>
      {fileNote && (
        <p className="text-[11px] text-studio-mute" data-testid="case-file-note" role="status">
          {fileNote}
        </p>
      )}
      <textarea
        value={report}
        onChange={(e) => setReport(e.target.value.slice(0, MAX_CASE_REPORT_CHARS))}
        rows={6}
        dir="auto"
        data-testid="case-report"
        aria-label={isAr ? 'نص التقرير' : 'Report text'}
        placeholder={isAr ? 'نص تقرير الأشعة أو النسيج أو الملخص السريري…' : 'Radiology, pathology or clinical summary text…'}
        className="w-full resize-y rounded-md border border-studio-line bg-studio-panel px-2 py-1.5 text-studio-ink placeholder:text-studio-mute"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={analyse}
          disabled={busy || report.trim().length < 20}
          data-testid="case-analyse"
          className="rounded-md bg-studio-accent px-3 py-1.5 font-semibold text-studio-bg disabled:opacity-50"
        >
          {busy ? (isAr ? 'جارٍ التحليل…' : 'Analysing…') : isAr ? 'حلّل التقرير' : 'Analyse report'}
        </button>
        {(report || result) && (
          <button type="button" onClick={clear} className="rounded-md px-2 py-1.5 text-studio-mute hover:text-studio-ink">
            {isAr ? 'مسح' : 'Clear'}
          </button>
        )}
        <span className="ms-auto text-[10px] text-studio-mute">
          {report.length}/{MAX_CASE_REPORT_CHARS}
        </span>
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-red-300" data-testid="case-error">
          {error}
        </p>
      )}

      {c && map && (
        <div className="space-y-2" data-testid="case-result">
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] leading-relaxed text-amber-200">
            {isAr
              ? 'التشريح المعروض أطلس عام وليس جسم المريض. التقرير النصي لا يعيد بناء تشريح المريض؛ التحديد الدقيق للموضع يحتاج إلى الصور نفسها. راجع كل بند مع التقرير الأصلي.'
              : 'The anatomy shown is a generic atlas, not the patient’s body. A text report is not a reconstruction of the patient’s anatomy; precise localisation needs the imaging itself. Check every item against the original report.'}
          </p>

          {map.focus.length > 0 && (
            <button
              type="button"
              onClick={() => showCase(map)}
              data-testid="case-show"
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-studio-accent/50 bg-studio-accent/15 px-2 py-1.5 font-semibold text-studio-accent"
            >
              <Box className="h-3.5 w-3.5" />
              {isAr ? 'اعرض منطقة الحالة في المجسم' : 'Show the case region in 3D'}
            </button>
          )}

          <Group title={isAr ? 'التشخيص' : 'Diagnosis'} empty={!c.diagnoses.length}>
            {c.diagnoses.map((d, i) => (
              <Item key={i} quote={d.quote}>
                {d.text}{' '}
                <span className="rounded bg-studio-raised px-1 text-[10px] text-studio-mute">
                  {{ confirmed: isAr ? 'مؤكد' : 'confirmed', suspected: isAr ? 'مشتبه' : 'suspected', differential: isAr ? 'تشخيص تفريقي' : 'differential' }[d.status]}
                </span>
              </Item>
            ))}
          </Group>

          <Group title={isAr ? 'العضو والموضع' : 'Organ and location'} empty={!c.organs.length && !c.locations.length}>
            {[...c.organs, ...c.locations].map((f, i) => (
              <Item key={i} quote={f.quote}>
                {f.text}
                {f.side && ` (${sideLabel(f.side, isAr)})`}
              </Item>
            ))}
          </Group>

          <Group title={isAr ? 'الآفة' : 'Lesion'} empty={!c.lesions.length}>
            {c.lesions.map((l, i) => (
              <Item key={i} quote={l.quote}>
                {l.text}
                {l.sizesMm.length > 0 && <span className="text-studio-mute"> · {l.sizesMm.join(' × ')} mm</span>}
              </Item>
            ))}
          </Group>

          <Group title={isAr ? 'العلاقات الموثقة' : 'Documented relations'} empty={!c.vessels.length && !c.nerves.length && !c.adjacent.length}>
            {[...c.vessels, ...c.nerves, ...c.adjacent].map((r, i) => (
              <Item key={i} quote={r.quote}>
                {r.structure}
                {r.relation && <span className="text-studio-mute"> · {r.relation}</span>}
              </Item>
            ))}
          </Group>

          {c.histopathology.length > 0 && (
            <Group title={isAr ? 'النسيج المرضي' : 'Histopathology'}>
              {c.histopathology.map((f, i) => (
                <Item key={i} quote={f.quote}>
                  {f.text}
                </Item>
              ))}
            </Group>
          )}
          {c.imaging.length > 0 && (
            <Group title={isAr ? 'نتائج التصوير' : 'Imaging findings'}>
              {c.imaging.map((f, i) => (
                <Item key={i} quote={f.quote}>
                  {f.text}
                </Item>
              ))}
            </Group>
          )}
          {c.labs.length > 0 && (
            <Group title={isAr ? 'المختبر' : 'Laboratory'}>
              {c.labs.map((l, i) => (
                <Item key={i} quote={l.quote}>
                  {l.test}: {l.value} {l.unit}
                  {l.flag && l.flag !== 'normal' && <span className="text-studio-mute"> ({l.flag === 'high' ? (isAr ? 'مرتفع' : 'high') : isAr ? 'منخفض' : 'low'})</span>}
                </Item>
              ))}
            </Group>
          )}

          {(c.gaps.length > 0 || c.missing.length > 0) && (
            <Group title={isAr ? 'معلومات ناقصة' : 'Missing information'}>
              <ul className="list-disc space-y-0.5 ps-4 text-studio-ink" data-testid="case-missing">
                {c.gaps.map((g) => (
                  <li key={g}>{isAr ? CASE_GAP_LABELS[g].ar : CASE_GAP_LABELS[g].en}</li>
                ))}
                {c.missing.map((m, i) => (
                  <li key={i} dir="ltr">
                    {m}
                  </li>
                ))}
              </ul>
            </Group>
          )}
          {c.dropped > 0 && (
            <p className="text-[11px] text-studio-mute" data-testid="case-dropped">
              {isAr
                ? `استُبعد ${c.dropped} بنداً لأن نصه غير موجود في التقرير.`
                : `${c.dropped} item(s) left out because their words are not in the report.`}
            </p>
          )}

          <Group title={isAr ? 'في الأطلس ثلاثي الأبعاد' : 'In the 3D atlas'} empty={!map.matched.length}>
            {map.matched.map((t, i) => (
              <AtlasRow key={i} t={t} isAr={isAr} onShow={onShow} />
            ))}
            {map.unmatched.length > 0 && (
              <p className="text-[11px] text-studio-mute">
                {isAr ? 'غير موجود في الأطلس: ' : 'Not in the atlas: '}
                {map.unmatched.map((t) => t.term).join(', ')}
              </p>
            )}
          </Group>

          {(map.nearby.arteries.length || map.nearby.veins.length || map.nearby.nerves.length || map.nearby.organs.length) > 0 && (
            <Group title={isAr ? 'مجاور في الأطلس العام (لم يذكره التقرير)' : 'Next to it in the generic atlas (not stated in the report)'}>
              {(
                [
                  ['arteries', isAr ? 'شرايين' : 'Arteries'],
                  ['veins', isAr ? 'أوردة' : 'Veins'],
                  ['nerves', isAr ? 'أعصاب' : 'Nerves'],
                  ['organs', isAr ? 'أعضاء' : 'Organs'],
                ] as const
              ).map(([k, label]) =>
                map.nearby[k].length ? (
                  <div key={k} className="flex flex-wrap items-center gap-1" data-testid={`case-nearby-${k}`}>
                    <span className="text-[10px] text-studio-mute">{label}:</span>
                    {map.nearby[k].map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => onShow([asRef(e)])}
                        className="rounded border border-studio-line px-1.5 py-0.5 text-[11px] text-studio-ink hover:border-studio-accent/60"
                      >
                        {entryLabel(e, isAr)}
                      </button>
                    ))}
                  </div>
                ) : null
              )}
            </Group>
          )}
        </div>
      )}
    </section>
  );
}

function Group({ title, empty, children }: { title: string; empty?: boolean; children?: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <h4 className="text-[11px] font-semibold text-studio-mute">{title}</h4>
      {empty ? <p className="text-[11px] italic text-studio-mute">—</p> : children}
    </div>
  );
}

function Item({ quote, children }: { quote: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md bg-studio-panel px-2 py-1">
      <div className="text-studio-ink">{children}</div>
      <q dir="auto" className="block text-[10px] text-studio-mute">
        {quote}
      </q>
    </div>
  );
}

function AtlasRow({ t, isAr, onShow }: { t: CaseTarget; isAr: boolean; onShow: Props['onShow'] }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-studio-panel px-2 py-1">
      <span className="min-w-0 text-studio-ink">
        {t.term}
        <span className="block truncate text-[10px] text-studio-mute">→ {t.entries.map((e) => entryLabel(e, isAr)).join(', ')}</span>
      </span>
      <button
        type="button"
        onClick={() => onShow(t.entries.map(asRef))}
        aria-label={isAr ? `اعرض ${t.term} في المجسم` : `Show ${t.term} in 3D`}
        className="shrink-0 rounded p-1 text-studio-accent hover:bg-studio-accent/15"
      >
        <Box className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
