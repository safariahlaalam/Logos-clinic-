'use client';

// Imports old PDF reports and DICOM studies as an index on each patient's file:
// original date, title, pages, modality, body part and a fingerprint. Files are
// read only in this browser; the clinic stores the details, never the file.

import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileImage, FileText, Loader2, Undo2, Upload, X } from 'lucide-react';
import {
  DocumentParseError,
  detectKind,
  matchPatient,
  parseDicom,
  parsePdf,
  type DocumentKind,
  type PatientDocument,
  type PatientMatch,
} from '@/lib/import/documents';
import type { UnifiedPatient } from '@/types/clinic-platform';

type MutationResult<R> = { ok: boolean; error?: string; result?: R };

interface Props {
  language: 'ar' | 'en';
  patients: UnifiedPatient[];
  documents: PatientDocument[];
  onImport: (batchId: string, documents: unknown[]) => Promise<MutationResult<{ added: number; duplicates: number }>>;
  onUndo: (batchId: string) => Promise<MutationResult<{ removed: number }>>;
}

interface Row {
  key: string;
  fileName: string;
  sizeBytes: number;
  status: 'reading' | 'ready' | 'error';
  error?: string;
  kind?: DocumentKind;
  sha256?: string;
  originalDate?: string;
  title?: string;
  pages?: number;
  modality?: string;
  bodyPart?: string;
  institution?: string;
  studyInstanceUid?: string;
  /** Name and id found inside a DICOM file (shown to help choose the patient). */
  embeddedName?: string;
  embeddedId?: string;
  patientId: string;
  match?: PatientMatch['reason'];
}

const MAX_DOC_BYTES = 512 * 1024 * 1024;
const PARSE_WINDOW = 8 * 1024 * 1024;
const CHUNK = 200;

const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

async function readDocument(file: File): Promise<Omit<Row, 'key' | 'patientId' | 'status'> & { patientHint: { identifier?: string; name?: string; birthDate?: string } }> {
  if (file.size === 0 || file.size > MAX_DOC_BYTES) throw new DocumentParseError('size');
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const kind = detectKind(file.name, bytes.subarray(0, 4096));
  if (!kind) throw new DocumentParseError('kind');
  const sha256 = hex(await crypto.subtle.digest('SHA-256', buf));
  const base = { fileName: file.name, sizeBytes: file.size, kind, sha256 };
  if (kind === 'dicom') {
    // Everything we read sits in the header, before the image data.
    const m = parseDicom(bytes.subarray(0, PARSE_WINDOW));
    return {
      ...base,
      originalDate: m.studyDate,
      title: m.studyDescription || m.seriesDescription,
      modality: m.modality,
      bodyPart: m.bodyPart,
      institution: m.institution,
      studyInstanceUid: m.studyInstanceUid,
      embeddedName: m.patientName,
      embeddedId: m.patientId,
      patientHint: { identifier: m.patientId, name: m.patientName, birthDate: m.birthDate },
    };
  }
  // The page tree is often at the end of a PDF: read the start and the end of big files.
  const view =
    bytes.length <= PARSE_WINDOW * 2
      ? bytes
      : (() => {
          const out = new Uint8Array(PARSE_WINDOW * 2);
          out.set(bytes.subarray(0, PARSE_WINDOW), 0);
          out.set(bytes.subarray(bytes.length - PARSE_WINDOW), PARSE_WINDOW);
          return out;
        })();
  const m = parsePdf(view);
  return { ...base, originalDate: m.createdDate, title: m.title, pages: m.pages, patientHint: {} };
}

export function DocumentImport({ language, patients, documents, onImport, onUndo }: Props) {
  const isAr = language === 'ar';
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string; batchId?: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const patientOptions = useMemo(
    () => [...patients].sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar')),
    [patients]
  );

  const errorText = (e: unknown) => {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'size') return t('الملف فارغ أو أكبر من 512 MB.', 'The file is empty or larger than 512 MB.');
    if (msg === 'kind') return t('ليس ملف PDF أو DICOM.', 'Not a PDF or DICOM file.');
    if (/deflated/i.test(msg)) return t('ملف DICOM مضغوط بصيغة غير مدعومة.', 'This DICOM file uses an unsupported compressed header.');
    return t('تعذرت قراءة الملف.', 'Could not read the file.');
  };

  const addFiles = async (list: FileList) => {
    setMessage(null);
    const files = Array.from(list).slice(0, 2000);
    const fresh: Row[] = files.map((f) => ({ key: `${f.name}-${f.size}-${rand()}`, fileName: f.name, sizeBytes: f.size, status: 'reading', patientId: '' }));
    setRows((r) => [...r, ...fresh]);
    // One file at a time keeps memory low with large DICOM studies.
    for (let i = 0; i < files.length; i++) {
      const key = fresh[i].key;
      try {
        const { patientHint, ...info } = await readDocument(files[i]);
        const match = matchPatient(patients, { ...patientHint, fileName: files[i].name });
        setRows((r) => r.map((x) => (x.key === key ? { ...x, ...info, status: 'ready', patientId: match?.patientId ?? '', match: match?.reason } : x)));
      } catch (e) {
        setRows((r) => r.map((x) => (x.key === key ? { ...x, status: 'error', error: errorText(e) } : x)));
      }
    }
  };

  const ready = rows.filter((r) => r.status === 'ready');
  const assigned = ready.filter((r) => r.patientId);
  const reading = rows.some((r) => r.status === 'reading');

  const runImport = async () => {
    if (!assigned.length) return;
    setBusy(true);
    setMessage(null);
    const batchId = `docimp-${Date.now().toString(36)}-${rand()}`;
    let added = 0;
    let duplicates = 0;
    try {
      for (let i = 0; i < assigned.length; i += CHUNK) {
        const docs = assigned.slice(i, i + CHUNK).map((r) => ({
          id: `doc-${Date.now().toString(36)}-${rand()}`,
          patientId: r.patientId,
          kind: r.kind,
          fileName: r.fileName,
          sizeBytes: r.sizeBytes,
          sha256: r.sha256,
          originalDate: r.originalDate,
          title: r.title,
          pages: r.pages,
          modality: r.modality,
          bodyPart: r.bodyPart,
          institution: r.institution,
          studyInstanceUid: r.studyInstanceUid,
        }));
        const res = await onImport(batchId, docs);
        if (!res.ok) {
          setMessage({
            ok: false,
            text: isAr ? `توقف الاستيراد بعد ${added} مستند: ${res.error ?? ''}` : `Import stopped after ${added} document(s): ${res.error ?? ''}`,
            batchId: added ? batchId : undefined,
          });
          return;
        }
        added += res.result?.added ?? 0;
        duplicates += res.result?.duplicates ?? 0;
      }
      const done = new Set(assigned.map((r) => r.key));
      setRows((r) => r.filter((x) => !done.has(x.key)));
      setMessage({
        ok: true,
        text: isAr
          ? `أُضيف ${added} مستند إلى ملفات المرضى${duplicates ? `، وتُخطي ${duplicates} موجود مسبقاً` : ''}.`
          : `Added ${added} document(s) to patient files${duplicates ? `; skipped ${duplicates} already there` : ''}.`,
        batchId: added ? batchId : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const undo = async (batchId: string) => {
    setBusy(true);
    try {
      const res = await onUndo(batchId);
      setMessage(
        res.ok
          ? { ok: true, text: t(`تم التراجع: أُزيل ${res.result?.removed ?? 0} مستند.`, `Undone: removed ${res.result?.removed ?? 0} document(s).`) }
          : { ok: false, text: res.error || t('تعذر التراجع.', 'Could not undo.') }
      );
    } finally {
      setBusy(false);
    }
  };

  // Recent imports from the shared index (so undo also works after a reload).
  const recentBatches = useMemo(() => {
    const m = new Map<string, { batchId: string; at: string; count: number; by: string }>();
    for (const d of documents) {
      const b = m.get(d.importBatchId) ?? { batchId: d.importBatchId, at: d.importedAt, count: 0, by: d.importedBy };
      b.count++;
      m.set(d.importBatchId, b);
    }
    return [...m.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
  }, [documents]);

  const matchLabel: Record<PatientMatch['reason'], string> = {
    code: t('برقم المريض', 'by patient code'),
    legacy_id: t('برقم الملف القديم', 'by old file number'),
    name_birth: t('بالاسم والميلاد', 'by name + birth date'),
    name: t('بالاسم', 'by name'),
  };

  return (
    <div className="space-y-4" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="logos-card p-4">
        <h2 className="text-lg font-black text-[var(--clinic-ink)]">{t('استيراد التقارير والصور الشعاعية (PDF / DICOM)', 'Import reports and scans (PDF / DICOM)')}</h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--clinic-secondary)]">
          {t(
            'تُقرأ الملفات داخل هذا المتصفح فقط. يُحفظ في ملف المريض: التاريخ الأصلي للتقرير أو الدراسة، العنوان، عدد الصفحات، نوع الفحص ومنطقة الجسم وبصمة الملف. الملف نفسه لا يُرفع، احتفظ بالأصل في أرشيف العيادة. الملف المكرر لنفس المريض يُتخطى، وكل استيراد يمكن التراجع عنه.',
            'Files are read only in this browser. The patient file keeps the original report or study date, title, page count, modality, body part and a file fingerprint. The file itself is not uploaded, so keep the original in the clinic archive. A file already on the same patient is skipped, and every import can be undone.'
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
          <p className="text-sm font-bold text-[var(--clinic-ink)]">{t('اسحب ملفات PDF أو DICOM هنا', 'Drag PDF or DICOM files here')}</p>
          <button type="button" onClick={() => inputRef.current?.click()} className="rounded-xl bg-[var(--clinic-accent)] px-4 py-2 text-xs font-bold text-white hover:opacity-90">
            {t('أو اختر من الجهاز', 'or choose from this device')}
          </button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.dcm,.dicom,application/pdf,application/dicom"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void addFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {rows.length > 0 && (
        <div className="logos-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-[var(--clinic-ink)]">
              {t(`الملفات (${rows.length})`, `Files (${rows.length})`)}
              {ready.length > assigned.length && (
                <span className="ms-2 text-xs font-bold text-[var(--alert-warning)]">
                  {t(`${ready.length - assigned.length} بحاجة لاختيار المريض`, `${ready.length - assigned.length} need a patient`)}
                </span>
              )}
            </h3>
            <button type="button" onClick={() => setRows([])} disabled={busy} className="text-xs font-bold text-[var(--clinic-secondary)] hover:text-[var(--alert-critical)]">
              {t('مسح القائمة', 'Clear list')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs">
              <thead>
                <tr className="text-start text-[10px] uppercase text-[var(--clinic-muted)]">
                  <th className="p-2 text-start">{t('الملف', 'File')}</th>
                  <th className="p-2 text-start">{t('التفاصيل', 'Details')}</th>
                  <th className="p-2 text-start">{t('التاريخ الأصلي', 'Original date')}</th>
                  <th className="p-2 text-start">{t('المريض', 'Patient')}</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-[var(--clinic-border)] align-top">
                    <td className="p-2">
                      <div className="flex items-center gap-1.5 font-bold text-[var(--clinic-ink)]">
                        {r.status === 'reading' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--clinic-accent)]" />
                        ) : r.status === 'error' ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-[var(--alert-critical)]" />
                        ) : r.kind === 'dicom' ? (
                          <FileImage className="h-3.5 w-3.5 text-[var(--clinic-accent)]" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 text-[var(--clinic-accent)]" />
                        )}
                        <span className="max-w-[14rem] truncate" title={r.fileName}>{r.fileName}</span>
                      </div>
                      <div className="text-[10px] text-[var(--clinic-muted)]">{formatBytes(r.sizeBytes)}</div>
                    </td>
                    <td className="p-2 text-[var(--clinic-secondary)]">
                      {r.status === 'error' ? (
                        <span className="text-[var(--alert-critical)]">{r.error}</span>
                      ) : r.status === 'ready' ? (
                        <>
                          <div className="font-semibold text-[var(--clinic-ink)]">{r.title || (r.kind === 'dicom' ? 'DICOM' : 'PDF')}</div>
                          <div className="text-[10px]">
                            {[r.kind === 'pdf' && r.pages ? t(`${r.pages} صفحة`, `${r.pages} page(s)`) : '', r.modality, r.bodyPart, r.institution].filter(Boolean).join(' · ')}
                          </div>
                          {(r.embeddedName || r.embeddedId) && (
                            <div className="text-[10px]" dir="ltr">
                              {t('داخل الملف:', 'In file:')} {[r.embeddedName, r.embeddedId].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </>
                      ) : (
                        t('جارٍ القراءة…', 'Reading…')
                      )}
                    </td>
                    <td className="p-2 font-mono text-[11px]" dir="ltr">{r.originalDate || <span className="text-[var(--clinic-muted)]">—</span>}</td>
                    <td className="p-2">
                      {r.status === 'ready' && (
                        <>
                          <select
                            value={r.patientId}
                            onChange={(e) => setRows((all) => all.map((x) => (x.key === r.key ? { ...x, patientId: e.target.value, match: undefined } : x)))}
                            className={`logos-input w-full max-w-[16rem] text-xs ${r.patientId ? '' : 'border-[color-mix(in_srgb,var(--alert-warning)_60%,transparent)]'}`}
                          >
                            <option value="">{t('— اختر المريض —', '— choose patient —')}</option>
                            {patientOptions.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.fullName} · {p.patientCode}
                              </option>
                            ))}
                          </select>
                          {r.match && <div className="mt-0.5 text-[10px] text-[var(--alert-success)]">{t('طوبق تلقائياً', 'Matched')} {matchLabel[r.match]}</div>}
                        </>
                      )}
                    </td>
                    <td className="p-2 text-end">
                      <button type="button" onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))} aria-label={t('إزالة', 'Remove')} className="text-[var(--clinic-muted)] hover:text-[var(--alert-critical)]">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || reading || assigned.length === 0}
              onClick={() => void runImport()}
              className="logos-btn-primary px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              {busy ? t('جارٍ الاستيراد…', 'Importing…') : t(`أضف ${assigned.length} مستند إلى ملفات المرضى`, `Add ${assigned.length} document(s) to patient files`)}
            </button>
          </div>
        </div>
      )}

      {message && (
        <div className={`logos-card flex flex-wrap items-center gap-3 p-3 text-xs font-semibold ${message.ok ? 'text-[var(--alert-success)]' : 'text-[var(--alert-critical)]'}`}>
          {message.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <span>{message.text}</span>
          {message.batchId && (
            <button type="button" disabled={busy} onClick={() => void undo(message.batchId!)} className="flex items-center gap-1 rounded-lg border border-[var(--clinic-border)] px-2 py-1 text-[var(--clinic-ink)]">
              <Undo2 className="h-3.5 w-3.5" /> {t('تراجع', 'Undo')}
            </button>
          )}
        </div>
      )}

      {recentBatches.length > 0 && (
        <div className="logos-card p-4">
          <h3 className="mb-2 text-sm font-black text-[var(--clinic-ink)]">{t('آخر عمليات استيراد المستندات', 'Recent document imports')}</h3>
          <ul className="space-y-1.5 text-xs">
            {recentBatches.map((b) => (
              <li key={b.batchId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--clinic-border)] px-3 py-2">
                <span className="text-[var(--clinic-ink)]">
                  {t(`${b.count} مستند`, `${b.count} document(s)`)} · <span dir="ltr">{new Date(b.at).toLocaleString(isAr ? 'ar-IQ' : 'en-GB')}</span> · {b.by}
                </span>
                <button type="button" disabled={busy} onClick={() => void undo(b.batchId)} className="flex items-center gap-1 text-[var(--clinic-secondary)] hover:text-[var(--alert-critical)]">
                  <Undo2 className="h-3.5 w-3.5" /> {t('تراجع', 'Undo')}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] text-[var(--clinic-muted)]">
            {t(`في الفهرس ${documents.length} مستند لـ ${new Set(documents.map((d) => d.patientId)).size} مريض.`, `The index holds ${documents.length} document(s) for ${new Set(documents.map((d) => d.patientId)).size} patient(s).`)}
          </p>
        </div>
      )}
    </div>
  );
}
