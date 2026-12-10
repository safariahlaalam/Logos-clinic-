'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, FileText, Plus, Upload, X } from 'lucide-react';
import { extractPdfText } from '@/lib/reports/pdf-text';
import { fileFingerprint, parseLabText, type LabCandidate } from '@/lib/reports/lab-parse';

type Result = Promise<{ ok: boolean; error?: string }>;

export interface ReportLabInput {
  id: string;
  patientId: string;
  test: string;
  value: number;
  unit: string;
  refLow?: number;
  refHigh?: number;
  date: string;
  source?: { fileName: string; sha256: string };
}

interface Props {
  isAr: boolean;
  patientId: string;
  today: string;
  onAddLab: (input: ReportLabInput) => Result;
  onClose: () => void;
}

type Row = LabCandidate & { status: 'pending' | 'saving' | 'saved'; error?: string };

const num = (s: string) => Number(s.replace(',', '.').trim());

/**
 * Reads a lab or radiology report on this computer and shows the values it
 * found beside the original. Nothing becomes a lab result until the doctor
 * confirms that value; the file itself is never uploaded or kept.
 */
export function ReportReaderPanel({ isAr, patientId, today, onAddLab, onClose }: Props) {
  const [file, setFile] = useState<{ name: string; url: string; kind: 'pdf' | 'image'; sha256: string } | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pasted, setPasted] = useState('');
  const [date, setDate] = useState(today);
  const urlRef = useRef<string | null>(null);

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  const toRows = (cands: LabCandidate[]): Row[] => cands.map((c) => ({ ...c, status: 'pending' }));

  const openFile = async (f: File) => {
    setBusy(true);
    setNote(null);
    setRows([]);
    try {
      const buf = await f.arrayBuffer();
      const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      const isImage = f.type.startsWith('image/');
      if (!isPdf && !isImage) {
        setNote(isAr ? 'اختر ملف PDF أو صورة.' : 'Choose a PDF or a photo.');
        return;
      }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(new Blob([buf], { type: isPdf ? 'application/pdf' : f.type }));
      urlRef.current = url;
      setFile({ name: f.name.slice(0, 120), url, kind: isPdf ? 'pdf' : 'image', sha256: await fileFingerprint(buf) });
      if (isImage) {
        setNote(
          isAr
            ? 'قراءة النص من الصور تحتاج OCR (قرار P4 بانتظار الموافقة). أدخل القيم يدوياً وأنت تنظر إلى الصورة، أو الصق نص التقرير.'
            : 'Reading text from photos needs OCR (decision P4, awaiting approval). Enter the values by hand while looking at the photo, or paste the report text.'
        );
        setRows(toRows([blank(0)]));
        return;
      }
      const r = await extractPdfText(new Uint8Array(buf));
      if (r.encrypted) {
        setNote(isAr ? 'الملف محمي بكلمة مرور ولا يمكن قراءته. أدخل القيم يدوياً.' : 'This PDF is password-protected and cannot be read. Enter the values by hand.');
        setRows(toRows([blank(0)]));
        return;
      }
      const found = parseLabText(r.text);
      if (!r.text) {
        setNote(
          isAr
            ? 'هذا الملف صورة ممسوحة بلا نص (يحتاج OCR، قرار P4). أدخل القيم يدوياً أو الصق النص.'
            : 'This PDF is a scanned image with no text layer (needs OCR, decision P4). Enter the values by hand or paste the text.'
        );
        setRows(toRows([blank(0)]));
      } else if (!found.length) {
        setNote(isAr ? 'قُرئ النص لكن لم تُعرف فيه نتائج. أضف القيم يدوياً.' : 'The text was read but no results were recognised. Add the values by hand.');
        setRows(toRows([blank(0)]));
      } else {
        setRows(toRows(found));
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const readPasted = () => {
    const found = parseLabText(pasted);
    setRows((prev) => [...prev.filter((r) => r.status === 'saved'), ...toRows(found.map((c, i) => ({ ...c, key: `p${Date.now()}-${i}` })))]);
    setNote(found.length ? null : isAr ? 'لم تُعرف نتائج في النص الملصق.' : 'No results were recognised in the pasted text.');
  };

  const edit = (key: string, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch, error: undefined } : r)));

  const confirm = async (row: Row) => {
    const value = num(row.value);
    if (!row.test.trim() || row.value.trim() === '' || !Number.isFinite(value)) {
      edit(row.key, { error: isAr ? 'اكتب اسم الفحص والنتيجة كرقم.' : 'Enter the test name and a numeric result.' });
      return;
    }
    setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, status: 'saving', error: undefined } : r)));
    const res = await onAddLab({
      id: `lab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      patientId,
      test: row.test.trim(),
      value,
      unit: row.unit.trim(),
      refLow: row.refLow.trim() === '' ? undefined : num(row.refLow),
      refHigh: row.refHigh.trim() === '' ? undefined : num(row.refHigh),
      date,
      ...(file ? { source: { fileName: file.name, sha256: file.sha256 } } : {}),
    });
    setRows((prev) =>
      prev.map((r) => (r.key === row.key ? { ...r, status: res.ok ? 'saved' : 'pending', error: res.ok ? undefined : res.error || (isAr ? 'تعذر الحفظ.' : 'Could not save.') } : r))
    );
  };

  const saved = rows.filter((r) => r.status === 'saved').length;

  return (
    <div className="space-y-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3" data-testid="report-reader">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 text-[var(--clinic-accent)]" />
        <h4 className="text-sm font-black text-[var(--clinic-ink)]">{isAr ? 'قارئ التقارير' : 'Report reader'}</h4>
        {saved > 0 && (
          <span className="rounded-full bg-[var(--alert-success-soft)] px-2 py-px text-[10px] font-bold text-[var(--alert-success)]">
            {isAr ? `${saved} قيمة محفوظة` : `${saved} saved`}
          </span>
        )}
        <button type="button" onClick={onClose} className="ms-auto rounded-md p-1 text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]" aria-label={isAr ? 'إغلاق' : 'Close'}>
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="text-[11px] text-[var(--clinic-secondary)]">
        {isAr
          ? 'يُقرأ الملف على هذا الحاسوب ولا يُرفع ولا يُحفظ. لا تُحفظ أي قيمة إلا بعد تأكيدك لها، مع اسم الملف وبصمته للرجوع إليه.'
          : 'The file is read on this computer; it is not uploaded or kept. No value is saved until you confirm it, together with the file name and fingerprint for reference.'}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <label className="logos-btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold">
          <Upload className="h-3.5 w-3.5" />
          {isAr ? 'اختيار PDF أو صورة' : 'Choose a PDF or photo'}
          <input
            type="file"
            accept="application/pdf,image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void openFile(f);
            }}
          />
        </label>
        <label className="flex items-center gap-1 text-[11px] text-[var(--clinic-secondary)]">
          {isAr ? 'تاريخ التقرير' : 'Report date'}
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="logos-input py-1 text-xs" />
        </label>
        {busy && <span className="text-[11px] text-[var(--clinic-secondary)]">{isAr ? 'جارٍ القراءة…' : 'Reading…'}</span>}
      </div>

      {note && <p className="rounded-lg bg-[var(--alert-info-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--alert-info)]">{note}</p>}

      <div className={`grid gap-3 ${file ? 'lg:grid-cols-2' : ''}`}>
        {file && (
          <div className="min-h-[320px] overflow-hidden rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]">
            <div className="truncate border-b border-[var(--clinic-border)] px-2 py-1 text-[10px] font-bold text-[var(--clinic-secondary)]" dir="ltr">
              {file.name}
            </div>
            {file.kind === 'pdf' ? (
              <iframe src={file.url} title={isAr ? 'التقرير الأصلي' : 'Original report'} className="h-[460px] w-full bg-[var(--clinic-card)]" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={file.url} alt={isAr ? 'صورة التقرير الأصلي' : 'Original report photo'} className="max-h-[460px] w-full object-contain" />
            )}
          </div>
        )}

        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.key} className={`rounded-lg border p-2 ${r.status === 'saved' ? 'border-[var(--alert-success)] bg-[var(--alert-success-soft)]' : 'border-[var(--clinic-border)]'}`}>
              {r.line && (
                <p className="mb-1 truncate font-mono text-[10px] text-[var(--clinic-muted)]" dir="ltr" title={r.line}>
                  {r.line}
                </p>
              )}
              <div className="grid grid-cols-4 gap-1.5">
                <input value={r.test} disabled={r.status !== 'pending'} onChange={(e) => edit(r.key, { test: e.target.value })} placeholder={isAr ? 'الفحص' : 'Test'} className="logos-input col-span-4 text-xs" aria-label={isAr ? 'اسم الفحص' : 'Test name'} />
                <input value={r.value} disabled={r.status !== 'pending'} onChange={(e) => edit(r.key, { value: e.target.value })} inputMode="decimal" dir="ltr" placeholder={isAr ? 'النتيجة' : 'Result'} className="logos-input text-xs" aria-label={isAr ? 'النتيجة' : 'Result'} />
                <input value={r.unit} disabled={r.status !== 'pending'} onChange={(e) => edit(r.key, { unit: e.target.value })} dir="ltr" placeholder={isAr ? 'الوحدة' : 'Unit'} className="logos-input text-xs" aria-label={isAr ? 'الوحدة' : 'Unit'} />
                <input value={r.refLow} disabled={r.status !== 'pending'} onChange={(e) => edit(r.key, { refLow: e.target.value })} inputMode="decimal" dir="ltr" placeholder={isAr ? 'أدنى' : 'Low'} className="logos-input text-xs" aria-label={isAr ? 'الحد الأدنى للمدى' : 'Reference range low'} />
                <input value={r.refHigh} disabled={r.status !== 'pending'} onChange={(e) => edit(r.key, { refHigh: e.target.value })} inputMode="decimal" dir="ltr" placeholder={isAr ? 'أعلى' : 'High'} className="logos-input text-xs" aria-label={isAr ? 'الحد الأعلى للمدى' : 'Reference range high'} />
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                {r.flagged && <span className="rounded bg-[var(--alert-warning-soft)] px-1.5 text-[10px] font-bold text-[var(--alert-warning)]">{isAr ? 'مُعلَّم في التقرير' : 'Flagged on report'}</span>}
                {r.error && <span className="text-[10px] font-bold text-[var(--alert-critical)]">{r.error}</span>}
                {r.status === 'saved' ? (
                  <span className="ms-auto inline-flex items-center gap-1 text-[11px] font-bold text-[var(--alert-success)]">
                    <Check className="h-3.5 w-3.5" />
                    {isAr ? 'محفوظة' : 'Saved'}
                  </span>
                ) : (
                  <>
                    <button type="button" onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))} disabled={r.status === 'saving'} className="ms-auto rounded px-2 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]">
                      {isAr ? 'تجاهل' : 'Discard'}
                    </button>
                    <button type="button" onClick={() => void confirm(r)} disabled={r.status === 'saving'} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-50">
                      <Check className="h-3.5 w-3.5" />
                      {isAr ? 'تأكيد وحفظ' : 'Confirm & save'}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setRows((prev) => [...prev, { ...blank(Date.now()), status: 'pending' }])} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[var(--clinic-accent)] hover:bg-[var(--clinic-subtle)]">
            <Plus className="h-3.5 w-3.5" />
            {isAr ? 'إضافة قيمة يدوياً' : 'Add a value by hand'}
          </button>
          <details className="rounded-lg bg-[var(--clinic-subtle)] p-2">
            <summary className="cursor-pointer text-[11px] font-bold text-[var(--clinic-secondary)]">{isAr ? 'لصق نص التقرير' : 'Paste the report text'}</summary>
            <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} dir="ltr" className="logos-input mt-1.5 w-full font-mono text-[11px]" placeholder="Hemoglobin 13.5 g/dL 12.0 - 16.0" />
            <button type="button" onClick={readPasted} disabled={!pasted.trim()} className="mt-1 rounded-lg border border-[var(--clinic-border)] px-2.5 py-1 text-[11px] font-bold disabled:opacity-50">
              {isAr ? 'قراءة النص' : 'Read the text'}
            </button>
          </details>
        </div>
      </div>
    </div>
  );
}

function blank(n: number): LabCandidate {
  return { key: `m${n}`, test: '', value: '', unit: '', refLow: '', refHigh: '', line: '', flagged: false };
}
