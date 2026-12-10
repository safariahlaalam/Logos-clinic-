'use client';

// Shown when saving visit notes would overwrite a newer version saved on
// another device (or the visit was signed meanwhile). The doctor sees what
// differs and chooses; nothing is overwritten without that choice.

import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { ClinicalEncounterDraft } from '@/lib/lan-sync-store';
import { visitDifferences } from '@/lib/sync/visit-conflict';

interface Props {
  isAr: boolean;
  mine: ClinicalEncounterDraft;
  /** The station's version; null when the visit was signed (its draft closed) meanwhile. */
  theirs: ClinicalEncounterDraft | null;
  busy?: boolean;
  onKeepMine: () => void;
  onUseTheirs: () => void;
  onCancel: () => void;
}

const fmtTime = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;
};

export function VisitConflictDialog({ isAr, mine, theirs, busy, onKeepMine, onUseTheirs, onCancel }: Props) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const diffs = visitDifferences(mine, theirs);
  const empty = T('(فارغ)', '(empty)');
  return (
    <div className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="visit-conflict-title" data-testid="visit-conflict">
      <div className="logos-card max-h-[85vh] w-full max-w-2xl space-y-3 overflow-y-auto p-5">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--alert-warning)]" />
          <div>
            <h2 id="visit-conflict-title" className="text-sm font-black text-[var(--clinic-ink)]">
              {theirs ? T('حُفظت ملاحظات هذه الزيارة على جهاز آخر', 'These visit notes were saved on another device') : T('وُقّعت هذه الزيارة على جهاز آخر', 'This visit was signed on another device')}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--clinic-secondary)]">
              {theirs
                ? T(`آخر حفظ هناك: ${fmtTime(theirs.updatedAt)}. لم يُحفظ شيء بعد؛ اختر النسخة التي تبقى.`, `Last saved there: ${fmtTime(theirs.updatedAt)}. Nothing has been saved yet; choose which version stays.`)
                : T('حفظ نسختك يبدأ مسودة جديدة لهذا المريض؛ الزيارة الموقّعة لا تتغير.', 'Keeping your version starts a new draft for this patient; the signed visit does not change.')}
            </p>
          </div>
        </div>

        {diffs.length === 0 ? (
          <p className="text-xs text-[var(--clinic-secondary)]">{T('النسختان متطابقتان في المحتوى.', 'Both versions have the same content.')}</p>
        ) : (
          <table className="w-full table-fixed border-separate border-spacing-y-1 text-xs">
            <thead>
              <tr className="text-[11px] text-[var(--clinic-secondary)]">
                <th className="w-1/5 text-start font-bold">{T('الجزء', 'Part')}</th>
                <th className="text-start font-bold">{T('نسختك', 'Your version')}</th>
                <th className="text-start font-bold">{theirs ? T('النسخة المحفوظة', 'Saved version') : T('بعد التوقيع', 'After signing')}</th>
              </tr>
            </thead>
            <tbody>
              {diffs.map((d) => (
                <tr key={d.key} className="align-top">
                  <td className="font-bold text-[var(--clinic-ink)]">{T(d.ar, d.en)}</td>
                  <td className="whitespace-pre-wrap rounded-lg bg-[var(--clinic-subtle)] p-1.5 text-[var(--clinic-ink)]">{d.mine || empty}</td>
                  <td className="whitespace-pre-wrap rounded-lg bg-[var(--clinic-subtle)] p-1.5 text-[var(--clinic-ink)]">{d.theirs || empty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} disabled={busy} className="rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50">
            {T('رجوع دون حفظ', 'Back without saving')}
          </button>
          <button type="button" onClick={onUseTheirs} disabled={busy} className="rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50" data-testid="visit-conflict-theirs">
            {theirs ? T('استخدام النسخة المحفوظة', 'Use the saved version') : T('ترك ملاحظاتي', 'Discard my notes')}
          </button>
          <button type="button" onClick={onKeepMine} disabled={busy} className="logos-btn-primary rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-50" data-testid="visit-conflict-mine">
            {theirs ? T('إبقاء نسختي (تحل محل المحفوظة)', 'Keep my version (replaces the saved one)') : T('حفظ نسختي كمسودة جديدة', 'Save my version as a new draft')}
          </button>
        </div>
      </div>
    </div>
  );
}
