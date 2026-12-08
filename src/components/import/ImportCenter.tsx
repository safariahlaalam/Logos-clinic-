'use client';

// Legacy import center: bring patients over from the clinic's previous system.
// Files are read entirely in the browser (nothing is uploaded except the final
// patient rows), columns are auto-mapped and editable, and every import can be undone.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import {
  IMPORT_FIELDS,
  autoMapColumns,
  duplicateKeys,
  foldText,
  looksLikeHeaderRow,
  rowToPatient,
  type ColumnMapping,
  type ImportFieldId,
  type ImportedPatientInput,
  type RowIssue,
} from '@/lib/import/normalize';
import { ACCEPTED_EXTENSIONS, MAX_FILE_BYTES, readImportFile, tidySheet, type ReadResult } from '@/lib/import/readers';
import type { UnifiedPatient } from '@/types/clinic-platform';
import type { PatientImportBatch } from '@/lib/lan-sync-store';

type ImportResult = { created: number; merged: number; skipped: number; rejected: number };
type UndoResult = { removed: number; kept: number; restored: number; notRestored: number };

interface Props {
  language: 'ar' | 'en';
  canImport: boolean;
  patients: UnifiedPatient[];
  batches: PatientImportBatch[];
  onImport: (payload: {
    batchId: string;
    fileName: string;
    sourceFormat: string;
    patients: ImportedPatientInput[];
    duplicateMode: 'skip' | 'merge';
    codeMode: 'new' | 'legacy';
    whatsappConsent: boolean;
  }) => Promise<{ ok: boolean; error?: string; result?: ImportResult }>;
  onUndo: (batchId: string) => Promise<{ ok: boolean; error?: string; result?: UndoResult }>;
}

interface SourceFile {
  key: string;
  name: string;
  size: number;
  status: 'reading' | 'ready' | 'error';
  read?: ReadResult;
  error?: string;
  ms?: number;
}

type RowStatus = 'ok' | 'warning' | 'error' | 'dup_file' | 'dup_existing';
interface PreviewRow {
  line: number;
  patient: ImportedPatientInput;
  issues: RowIssue[];
  status: RowStatus;
}

const CHUNK = 500;
const TEMPLATE_PREFIX = 'logos-import-mapping:';

function headerSignature(headers: string[]) {
  return headers.map((h) => foldText(h)).join('|');
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function csvCell(v: string) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function ImportCenter({ language, canImport, patients, batches, onImport, onUndo }: Props) {
  const isAr = language === 'ar';
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [files, setFiles] = useState<SourceFile[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [hasHeader, setHasHeader] = useState(true);
  const [mapping, setMapping] = useState<ColumnMapping>([]);
  const [templateApplied, setTemplateApplied] = useState(false);
  const [filter, setFilter] = useState<'all' | 'error' | 'warning' | 'dup'>('all');
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'merge'>('skip');
  const [codeMode, setCodeMode] = useState<'new' | 'legacy'>('new');
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<{ batchId: string; fileName: string; totals: ImportResult; error?: string } | null>(null);
  const [undoState, setUndoState] = useState<{ batchId: string; busy: boolean; message?: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const active = files.find((f) => f.key === activeKey) ?? null;

  // ---------- reading ----------
  const addFiles = useCallback(async (list: FileList | File[]) => {
    const incoming = Array.from(list);
    for (const file of incoming) {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      if (file.size > MAX_FILE_BYTES) {
        setFiles((prev) => [...prev.filter((f) => f.key !== key), { key, name: file.name, size: file.size, status: 'error', error: 'too_big' }]);
        continue;
      }
      setFiles((prev) => [...prev.filter((f) => f.key !== key), { key, name: file.name, size: file.size, status: 'reading' }]);
      setActiveKey((cur) => cur ?? key);
      // Let the "reading" state paint before the parser takes the thread.
      await new Promise((r) => setTimeout(r, 30));
      const started = performance.now();
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const read = await readImportFile(file.name, bytes);
        read.sheets = read.sheets.map((s) => ({ ...s, rows: tidySheet(s.rows) })).filter((s) => s.rows.length > 0);
        if (read.sheets.length === 0) throw new Error('empty');
        const ms = Math.round(performance.now() - started);
        setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, status: 'ready', read, ms } : f)));
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, status: 'error', error: msg } : f)));
      }
    }
  }, []);

  // Pick the sheet with the most rows when a file becomes active.
  useEffect(() => {
    if (!active?.read) return;
    const best = active.read.sheets.reduce((bi, s, i, arr) => (s.rows.length > arr[bi].rows.length ? i : bi), 0);
    setSheetIndex(best);
    setOutcome(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.key, active?.status]);

  const sheet = active?.read?.sheets[sheetIndex] ?? null;

  useEffect(() => {
    if (!sheet) return;
    setHasHeader(looksLikeHeaderRow(sheet.rows[0] ?? [], sheet.rows[1]));
  }, [sheet]);

  const width = sheet ? Math.max(0, ...sheet.rows.slice(0, 200).map((r) => r.length)) : 0;
  const headers = useMemo(
    () => (sheet ? Array.from({ length: width }, (_, i) => (hasHeader ? sheet.rows[0]?.[i] ?? '' : '') || t(`عمود ${i + 1}`, `Column ${i + 1}`)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sheet, hasHeader, width, isAr]
  );
  const dataRows = useMemo(() => (sheet ? (hasHeader ? sheet.rows.slice(1) : sheet.rows) : []), [sheet, hasHeader]);

  // Mapping: saved template for this header layout, else automatic.
  useEffect(() => {
    if (!sheet) return;
    const sig = headerSignature(headers);
    let saved: ColumnMapping | null = null;
    if (hasHeader) {
      try {
        const raw = localStorage.getItem(TEMPLATE_PREFIX + sig);
        const parsed = raw ? (JSON.parse(raw) as ColumnMapping) : null;
        if (parsed && parsed.length === headers.length && parsed.every((m) => IMPORT_FIELDS.some((f) => f.id === m))) saved = parsed;
      } catch {
        saved = null;
      }
    }
    setTemplateApplied(Boolean(saved));
    setMapping(saved ?? autoMapColumns(hasHeader ? headers : headers.map(() => ''), dataRows.slice(0, 200)));
  }, [sheet, hasHeader, headers, dataRows]);

  const setColumn = (i: number, field: ImportFieldId) => {
    setMapping((prev) => {
      const next = [...prev];
      const def = IMPORT_FIELDS.find((f) => f.id === field);
      if (def && !def.multi) next.forEach((m, j) => j !== i && m === field && (next[j] = 'ignore'));
      next[i] = field;
      if (hasHeader) {
        try {
          localStorage.setItem(TEMPLATE_PREFIX + headerSignature(headers), JSON.stringify(next));
        } catch {
          /* storage full or blocked: mapping still works for this session */
        }
      }
      return next;
    });
  };

  // ---------- preview ----------
  const existingKeys = useMemo(() => {
    const s = new Set<string>();
    patients.forEach((p) => duplicateKeys(p).forEach((k) => s.add(k)));
    return s;
  }, [patients]);

  const preview = useMemo<PreviewRow[]>(() => {
    if (!sheet || mapping.length !== headers.length) return [];
    const seen = new Set<string>();
    const offset = hasHeader ? 2 : 1;
    return dataRows.map((row, i) => {
      const { patient, issues } = rowToPatient(row, headers, mapping);
      let status: RowStatus = issues.some((x) => x.level === 'error') ? 'error' : issues.length ? 'warning' : 'ok';
      if (status !== 'error') {
        const keys = duplicateKeys(patient);
        if (keys.some((k) => existingKeys.has(k))) status = 'dup_existing';
        else if (keys.some((k) => seen.has(k))) status = 'dup_file';
        keys.forEach((k) => seen.add(k));
      }
      return { line: i + offset, patient, issues, status };
    });
  }, [sheet, mapping, headers, dataRows, hasHeader, existingKeys]);

  const counts = useMemo(() => {
    const c = { ok: 0, warning: 0, error: 0, dup_file: 0, dup_existing: 0 };
    preview.forEach((r) => c[r.status]++);
    return c;
  }, [preview]);
  const importable = preview.filter((r) => r.status !== 'error');
  const hasName = mapping.includes('fullName') || mapping.includes('namePart');

  const shown = useMemo(() => {
    const list =
      filter === 'all'
        ? preview
        : filter === 'dup'
        ? preview.filter((r) => r.status === 'dup_file' || r.status === 'dup_existing')
        : preview.filter((r) => r.status === filter);
    return list.slice(0, 100);
  }, [preview, filter]);

  // ---------- import ----------
  const runImport = async () => {
    if (!active?.read || importable.length === 0) return;
    const batchId = `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const totals: ImportResult = { created: 0, merged: 0, skipped: 0, rejected: 0 };
    const sourceFormat = `${active.read.format}${active.read.sheets.length > 1 ? ` / ${sheet?.name ?? ''}` : ''}`;
    setOutcome(null);
    setProgress({ done: 0, total: importable.length });
    let error: string | undefined;
    for (let i = 0; i < importable.length; i += CHUNK) {
      const chunk = importable.slice(i, i + CHUNK).map((r) => r.patient);
      const res = await onImport({ batchId, fileName: active.name, sourceFormat, patients: chunk, duplicateMode, codeMode, whatsappConsent });
      if (!res.ok || !res.result) {
        error = res.error || t('تعذر الاتصال بالخادم', 'Could not reach the server');
        break;
      }
      totals.created += res.result.created;
      totals.merged += res.result.merged;
      totals.skipped += res.result.skipped;
      totals.rejected += res.result.rejected;
      setProgress({ done: Math.min(i + CHUNK, importable.length), total: importable.length });
    }
    setProgress(null);
    setOutcome({ batchId, fileName: active.name, totals, error });
  };

  const downloadIssues = () => {
    const rows = preview.filter((r) => r.issues.length || r.status === 'dup_file' || r.status === 'dup_existing');
    const statusLabel: Record<RowStatus, string> = {
      ok: t('سليم', 'OK'),
      warning: t('تنبيه', 'Warning'),
      error: t('خطأ (لن يُستورد)', 'Error (not imported)'),
      dup_file: t('مكرر داخل الملف', 'Duplicate in file'),
      dup_existing: t('موجود مسبقاً', 'Already in clinic'),
    };
    const lines = [
      [t('رقم السطر', 'Line'), t('الاسم', 'Name'), t('الهاتف', 'Phone'), t('الحالة', 'Status'), t('الملاحظات', 'Issues')].join(','),
      ...rows.map((r) =>
        [String(r.line), r.patient.fullName, r.patient.phone ?? '', statusLabel[r.status], r.issues.map((x) => (isAr ? x.ar : x.en)).join(' | ')]
          .map(csvCell)
          .join(',')
      ),
    ];
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(active?.name ?? 'import').replace(/\.[^.]+$/, '')}-issues.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const undo = async (batch: { id: string; fileName: string; created: number }) => {
    const ok = window.confirm(
      t(
        `التراجع عن استيراد "${batch.fileName}"؟ سيُحذف ${batch.created} مريض أُضيفوا بهذا الاستيراد (عدا من حُجز له موعد أو فُتح له ملف زيارة بعده)، وتُعاد بيانات المرضى المدموجين إلى ما كانت عليه إن لم تُعدّل.`,
        `Undo the import of "${batch.fileName}"? The ${batch.created} patients it added will be removed (except any booked or seen since), and merged patients go back to how they were if not edited since.`
      )
    );
    if (!ok) return;
    setUndoState({ batchId: batch.id, busy: true });
    const res = await onUndo(batch.id);
    if (!res.ok || !res.result) {
      setUndoState({ batchId: batch.id, busy: false, message: res.error || t('تعذر التراجع', 'Undo failed') });
      return;
    }
    const r = res.result;
    setUndoState({
      batchId: batch.id,
      busy: false,
      message: t(
        `حُذف ${r.removed}، أُعيد ${r.restored}${r.kept ? `، أُبقي ${r.kept} لأن لهم مواعيد أو زيارات` : ''}${r.notRestored ? `، لم يُعد ${r.notRestored} لأنهم عُدّلوا بعد الاستيراد` : ''}.`,
        `Removed ${r.removed}, restored ${r.restored}${r.kept ? `, kept ${r.kept} with appointments or visits` : ''}${r.notRestored ? `, ${r.notRestored} not restored (edited since)` : ''}.`
      ),
    });
    if (outcome?.batchId === batch.id) setOutcome(null);
  };

  const fileError = (f: SourceFile) =>
    f.error === 'too_big'
      ? t(`الملف أكبر من ${formatBytes(MAX_FILE_BYTES)}`, `File is larger than ${formatBytes(MAX_FILE_BYTES)}`)
      : f.error === 'empty'
      ? t('لم يُعثر على جدول بيانات في الملف', 'No data table found in this file')
      : t(`تعذرت قراءة الملف: ${f.error}`, `Could not read file: ${f.error}`);

  const statusChip: Record<RowStatus, { label: string; cls: string }> = {
    ok: { label: t('جاهز', 'Ready'), cls: 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]' },
    warning: { label: t('تنبيه', 'Warning'), cls: 'bg-[var(--alert-warning-soft)] text-[var(--alert-warning)]' },
    error: { label: t('خطأ', 'Error'), cls: 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]' },
    dup_file: { label: t('مكرر في الملف', 'Dup. in file'), cls: 'bg-[var(--alert-info-soft)] text-[var(--alert-info)]' },
    dup_existing: { label: t('موجود مسبقاً', 'Already exists'), cls: 'bg-[var(--alert-info-soft)] text-[var(--alert-info)]' },
  };

  if (!canImport) {
    return (
      <div className="logos-card p-6 text-sm text-[var(--clinic-secondary)]">
        {t('استيراد المرضى متاح للأطباء المخوّلين بتعديل السجلات فقط.', 'Patient import is available to doctors allowed to edit records.')}
      </div>
    );
  }

  const recent = batches.slice(0, 10);

  return (
    <div className="space-y-4" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="logos-card p-4">
        <h2 className="text-lg font-black text-[var(--clinic-ink)]">{t('استيراد المرضى من النظام القديم', 'Import patients from your previous system')}</h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--clinic-secondary)]">
          {t(
            'اسحب ملفات التصدير من نظامك السابق: Excel ‏(xlsx / xls)، ‏CSV أو TSV أو نص، ‏ODS، ‏JSON، ‏XML، جداول HTML، جهات اتصال vCard، أو نسخة SQL. تُقرأ الملفات داخل المتصفح بالكامل، ويُرسل إلى العيادة المرضى الذين توافق على استيرادهم فقط. كل عملية استيراد يمكن التراجع عنها.',
            'Drop export files from your old system: Excel (xlsx / xls), CSV, TSV or text, ODS, JSON, XML, HTML tables, vCard contacts, or a SQL dump. Files are read entirely in your browser; only the patients you approve are sent to the clinic. Every import can be undone.'
          )}
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
          }}
          className={`mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${
            dragOver ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)]' : 'border-[var(--clinic-border)] bg-[var(--clinic-subtle)]'
          }`}
        >
          <Upload className="h-7 w-7 text-[var(--clinic-accent)]" />
          <p className="text-sm font-bold text-[var(--clinic-ink)]">{t('اسحب الملفات هنا', 'Drag files here')}</p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-xl bg-[var(--clinic-accent)] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
          >
            {t('أو اختر من الجهاز', 'or choose from this device')}
          </button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPTED_EXTENSIONS}
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void addFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {files.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {files.map((f) => (
              <li key={f.key}>
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                    f.key === activeKey ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)]' : 'border-[var(--clinic-border)]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={f.status !== 'ready'}
                    onClick={() => setActiveKey(f.key)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-start disabled:cursor-default"
                  >
                    {f.status === 'reading' ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--clinic-accent)]" />
                    ) : f.status === 'error' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--alert-critical)]" />
                    ) : (
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-[var(--clinic-accent)]" />
                    )}
                    <span className="truncate font-bold text-[var(--clinic-ink)]">{f.name}</span>
                    <span className="shrink-0 text-[var(--clinic-secondary)]">
                      {formatBytes(f.size)}
                      {f.status === 'reading' && ` · ${t('جارٍ القراءة…', 'Reading…')}`}
                      {f.status === 'ready' &&
                        f.read &&
                        ` · ${f.read.format}${f.read.encoding ? ` · ${f.read.encoding}` : ''} · ${f.read.sheets
                          .reduce((n, s) => n + s.rows.length, 0)
                          .toLocaleString()} ${t('صف', 'rows')} · ${f.ms} ms`}
                    </span>
                  </button>
                  {f.status === 'error' && <span className="text-[var(--alert-critical)]">{fileError(f)}</span>}
                  <button
                    type="button"
                    aria-label={t('إزالة', 'Remove')}
                    onClick={() => {
                      setFiles((prev) => prev.filter((x) => x.key !== f.key));
                      if (activeKey === f.key) setActiveKey(files.find((x) => x.key !== f.key && x.status === 'ready')?.key ?? null);
                    }}
                    className="rounded-lg p-1 text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {f.key === activeKey && f.read?.warnings.map((w) => (
                  <p key={w} className="mt-1 px-2 text-[11px] text-[var(--alert-warning)]">{w}</p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </div>

      {active?.read && sheet && (
        <div className="logos-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-black text-[var(--clinic-ink)]">{t('ربط الأعمدة بحقول المريض', 'Match columns to patient fields')}</h3>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {active.read.sheets.length > 1 && (
                <label className="flex items-center gap-1.5">
                  <span className="text-[var(--clinic-secondary)]">{t('الورقة', 'Sheet')}</span>
                  <select
                    value={sheetIndex}
                    onChange={(e) => setSheetIndex(Number(e.target.value))}
                    className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1"
                  >
                    {active.read.sheets.map((s, i) => (
                      <option key={i} value={i}>
                        {s.name} ({s.rows.length.toLocaleString()})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="accent-[var(--clinic-accent)]" />
                <span>{t('الصف الأول عناوين أعمدة', 'First row is column titles')}</span>
              </label>
            </div>
          </div>
          <p className="mt-1 text-[11px] text-[var(--clinic-secondary)]">
            {templateApplied
              ? t('طُبّق الربط المحفوظ لهذا الشكل من الملفات. غيّره إن لزم، ويُحفظ تلقائياً.', 'Applied the saved mapping for this file layout. Change it if needed; it saves automatically.')
              : t('تم اقتراح الربط تلقائياً من العناوين والقيم. راجعه؛ أي عمود غير مربوط يُحفظ كملاحظة أو يُتجاهل.', 'Mapping was suggested from titles and values. Review it; unmatched columns are kept as notes or ignored.')}
          </p>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
              <thead>
                <tr className="text-[var(--clinic-secondary)]">
                  <th className="px-2 py-1.5 text-start font-bold">{t('العمود في الملف', 'Column in file')}</th>
                  <th className="px-2 py-1.5 text-start font-bold">{t('أمثلة', 'Examples')}</th>
                  <th className="px-2 py-1.5 text-start font-bold">{t('يُحفظ في', 'Saved as')}</th>
                </tr>
              </thead>
              <tbody>
                {headers.map((h, i) => (
                  <tr key={i} className="border-t border-[var(--clinic-border)]">
                    <td className="px-2 py-1.5 font-bold text-[var(--clinic-ink)]">{h}</td>
                    <td className="max-w-[280px] truncate px-2 py-1.5 text-[var(--clinic-secondary)]" dir="auto">
                      {dataRows
                        .slice(0, 30)
                        .map((r) => r[i])
                        .filter(Boolean)
                        .slice(0, 3)
                        .join(' · ')}
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={mapping[i] ?? 'ignore'}
                        onChange={(e) => setColumn(i, e.target.value as ImportFieldId)}
                        className={`w-full rounded-lg border px-2 py-1 ${
                          mapping[i] === 'ignore' ? 'border-[var(--clinic-border)] text-[var(--clinic-secondary)]' : 'border-[var(--clinic-accent)] text-[var(--clinic-ink)]'
                        } bg-[var(--clinic-card)]`}
                      >
                        {IMPORT_FIELDS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {isAr ? f.ar : f.en}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!hasName && (
            <p className="mt-2 rounded-lg bg-[var(--alert-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--alert-critical)]">
              {t('اربط عموداً واحداً على الأقل بالاسم الكامل أو بأجزاء الاسم.', 'Map at least one column to the full name or to name parts.')}
            </p>
          )}
        </div>
      )}

      {active?.read && sheet && hasName && (
        <div className="logos-card p-4">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{t('المعاينة والخيارات', 'Preview and options')}</h3>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(
              [
                ['all', t('كل الصفوف', 'All rows'), preview.length],
                ['warning', t('مع تنبيهات', 'With warnings'), counts.warning],
                ['dup', t('مكررة', 'Duplicates'), counts.dup_file + counts.dup_existing],
                ['error', t('لن تُستورد', 'Will not import'), counts.error],
              ] as const
            ).map(([id, label, n]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`rounded-xl border px-3 py-2 text-start ${filter === id ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)]' : 'border-[var(--clinic-border)]'}`}
              >
                <div className="text-lg font-black text-[var(--clinic-ink)]">{n.toLocaleString()}</div>
                <div className="text-[11px] text-[var(--clinic-secondary)]">{label}</div>
              </button>
            ))}
            <button
              type="button"
              onClick={downloadIssues}
              disabled={counts.warning + counts.error + counts.dup_file + counts.dup_existing === 0}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)] disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              {t('تقرير الملاحظات (CSV)', 'Issues report (CSV)')}
            </button>
          </div>

          <div className="mt-3 max-h-[360px] overflow-auto rounded-xl border border-[var(--clinic-border)]">
            <table className="w-full min-w-[760px] text-xs">
              <thead className="sticky top-0 bg-[var(--clinic-card)]">
                <tr className="text-[var(--clinic-secondary)]">
                  <th className="px-2 py-1.5 text-start">{t('سطر', 'Line')}</th>
                  <th className="px-2 py-1.5 text-start">{t('الحالة', 'Status')}</th>
                  <th className="px-2 py-1.5 text-start">{t('الاسم', 'Name')}</th>
                  <th className="px-2 py-1.5 text-start">{t('الهاتف', 'Phone')}</th>
                  <th className="px-2 py-1.5 text-start">{t('الميلاد / العمر', 'Birth / age')}</th>
                  <th className="px-2 py-1.5 text-start">{t('الجنس', 'Sex')}</th>
                  <th className="px-2 py-1.5 text-start">{t('ملاحظات', 'Issues')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.line} className="border-t border-[var(--clinic-border)]">
                    <td className="px-2 py-1.5 text-[var(--clinic-secondary)]">{r.line}</td>
                    <td className="px-2 py-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusChip[r.status].cls}`}>{statusChip[r.status].label}</span>
                    </td>
                    <td className="px-2 py-1.5 font-bold text-[var(--clinic-ink)]" dir="auto">{r.patient.fullName || '—'}</td>
                    <td className="px-2 py-1.5" dir="ltr">{r.patient.phone ?? '—'}</td>
                    <td className="px-2 py-1.5">
                      {r.patient.dateOfBirth ??
                        (r.patient.age !== undefined
                          ? `${r.patient.age} ${r.patient.ageUnit === 'months' ? t('شهر', 'mo') : r.patient.ageUnit === 'days' ? t('يوم', 'd') : t('سنة', 'y')}`
                          : '—')}
                    </td>
                    <td className="px-2 py-1.5">{r.patient.gender === 'male' ? t('ذكر', 'M') : r.patient.gender === 'female' ? t('أنثى', 'F') : '—'}</td>
                    <td className="px-2 py-1.5 text-[var(--clinic-secondary)]">{r.issues.map((x) => (isAr ? x.ar : x.en)).join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.length > 100 && (
            <p className="mt-1 text-[11px] text-[var(--clinic-secondary)]">
              {t('تُعرض أول 100 صف من هذا التصنيف؛ الاستيراد يشمل كل الصفوف.', 'Showing the first 100 rows of this view; the import covers all rows.')}
            </p>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <fieldset className="rounded-xl border border-[var(--clinic-border)] p-3 text-xs">
              <legend className="px-1 font-bold text-[var(--clinic-ink)]">{t('المرضى الموجودون مسبقاً', 'Patients already in the clinic')}</legend>
              <label className="flex items-start gap-2 py-1">
                <input type="radio" checked={duplicateMode === 'skip'} onChange={() => setDuplicateMode('skip')} className="mt-0.5 accent-[var(--clinic-accent)]" />
                <span>{t('تخطَّهم ولا تغيّر شيئاً', 'Skip them, change nothing')}</span>
              </label>
              <label className="flex items-start gap-2 py-1">
                <input type="radio" checked={duplicateMode === 'merge'} onChange={() => setDuplicateMode('merge')} className="mt-0.5 accent-[var(--clinic-accent)]" />
                <span>{t('أكمل الحقول الفارغة فقط (لا يُستبدل أي حقل مُدخل)', 'Fill empty fields only (nothing entered is replaced)')}</span>
              </label>
            </fieldset>
            <fieldset className="rounded-xl border border-[var(--clinic-border)] p-3 text-xs">
              <legend className="px-1 font-bold text-[var(--clinic-ink)]">{t('رقم ملف المريض', 'Patient file number')}</legend>
              <label className="flex items-start gap-2 py-1">
                <input type="radio" checked={codeMode === 'new'} onChange={() => setCodeMode('new')} className="mt-0.5 accent-[var(--clinic-accent)]" />
                <span>{t('أرقام جديدة من LOGOS (يُحفظ الرقم القديم للبحث)', 'New LOGOS numbers (old number kept for search)')}</span>
              </label>
              <label className="flex items-start gap-2 py-1">
                <input
                  type="radio"
                  checked={codeMode === 'legacy'}
                  onChange={() => setCodeMode('legacy')}
                  disabled={!mapping.includes('legacyId')}
                  className="mt-0.5 accent-[var(--clinic-accent)]"
                />
                <span className={mapping.includes('legacyId') ? '' : 'opacity-50'}>
                  {t('استخدم رقم الملف القديم إن كان فريداً', 'Keep the old file number when unique')}
                </span>
              </label>
            </fieldset>
            <fieldset className="rounded-xl border border-[var(--clinic-border)] p-3 text-xs">
              <legend className="px-1 font-bold text-[var(--clinic-ink)]">{t('واتساب', 'WhatsApp')}</legend>
              <label className="flex items-start gap-2 py-1">
                <input type="checkbox" checked={whatsappConsent} onChange={(e) => setWhatsappConsent(e.target.checked)} className="mt-0.5 accent-[var(--clinic-accent)]" />
                <span>
                  {t(
                    'هؤلاء المرضى وافقوا مسبقاً على رسائل واتساب من العيادة. اتركه فارغاً إن لم تكن متأكداً.',
                    'These patients already agreed to WhatsApp messages from the clinic. Leave unticked if unsure.'
                  )}
                </span>
              </label>
            </fieldset>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={runImport}
              disabled={Boolean(progress) || importable.length === 0}
              className="flex items-center gap-2 rounded-xl bg-[var(--clinic-accent)] px-5 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {progress
                ? t(`جارٍ الاستيراد ${progress.done.toLocaleString()} / ${progress.total.toLocaleString()}`, `Importing ${progress.done.toLocaleString()} / ${progress.total.toLocaleString()}`)
                : t(`استورد ${importable.length.toLocaleString()} مريض`, `Import ${importable.length.toLocaleString()} patients`)}
            </button>
            {counts.error > 0 && (
              <span className="text-xs text-[var(--clinic-secondary)]">
                {t(`${counts.error} صف بلا اسم صالح لن يُستورد.`, `${counts.error} rows without a valid name will not be imported.`)}
              </span>
            )}
          </div>
          {progress && (
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--clinic-subtle)]">
              <div className="h-full bg-[var(--clinic-accent)] transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
          )}

          {outcome && (
            <div
              className={`mt-3 rounded-xl px-3 py-2.5 text-xs ${
                outcome.error ? 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]' : 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {outcome.error ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                {outcome.error
                  ? t(`توقف الاستيراد: ${outcome.error}`, `Import stopped: ${outcome.error}`)
                  : t('اكتمل الاستيراد', 'Import complete')}
              </div>
              <p className="mt-1">
                {t(
                  `أُضيف ${outcome.totals.created.toLocaleString()} · دُمج ${outcome.totals.merged.toLocaleString()} · تُخطي ${outcome.totals.skipped.toLocaleString()}${outcome.totals.rejected ? ` · رُفض ${outcome.totals.rejected}` : ''}`,
                  `Added ${outcome.totals.created.toLocaleString()} · merged ${outcome.totals.merged.toLocaleString()} · skipped ${outcome.totals.skipped.toLocaleString()}${outcome.totals.rejected ? ` · rejected ${outcome.totals.rejected}` : ''}`
                )}
                {outcome.error && outcome.totals.created + outcome.totals.merged > 0 &&
                  t(' — ما استُورد قبل التوقف محفوظ، ويمكن التراجع عنه من القائمة أدناه.', ' — what was imported before the stop is saved and can be undone below.')}
              </p>
            </div>
          )}
        </div>
      )}

      {recent.length > 0 && (
        <div className="logos-card p-4">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{t('عمليات الاستيراد الأخيرة', 'Recent imports')}</h3>
          <ul className="mt-2 divide-y divide-[var(--clinic-border)]">
            {recent.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-bold text-[var(--clinic-ink)]">{b.fileName}</div>
                  <div className="text-[var(--clinic-secondary)]">
                    {new Date(b.startedAt).toLocaleString(isAr ? 'ar-IQ' : 'en-GB')} · {b.by} · {b.sourceFormat} ·{' '}
                    {t(`أُضيف ${b.created} · دُمج ${b.mergedCount} · تُخطي ${b.skipped}`, `added ${b.created} · merged ${b.mergedCount} · skipped ${b.skipped}`)}
                  </div>
                  {undoState?.batchId === b.id && undoState.message && <div className="mt-0.5 font-bold text-[var(--clinic-accent)]">{undoState.message}</div>}
                </div>
                {b.undoneAt ? (
                  <span className="rounded-full bg-[var(--clinic-subtle)] px-2.5 py-1 text-[11px] text-[var(--clinic-secondary)]">
                    {t('تم التراجع', 'Undone')} · {new Date(b.undoneAt).toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => undo(b)}
                    disabled={undoState?.busy || Boolean(progress)}
                    className="flex items-center gap-1.5 rounded-lg border border-[var(--clinic-border)] px-2.5 py-1 font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)] disabled:opacity-40"
                  >
                    {undoState?.batchId === b.id && undoState.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                    {t('تراجع', 'Undo')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
