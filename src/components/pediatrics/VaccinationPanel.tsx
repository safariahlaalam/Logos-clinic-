'use client';

import React, { useState } from 'react';
import { Syringe, Trash2, Info, Loader2, Save } from 'lucide-react';
import type { VaccinationRecord } from '@/types/clinic-platform';
import { NATIONAL_SCHEDULE, VACCINE_SUGGESTIONS, scheduleStatus, sortedRecords } from '@/lib/pediatrics/vaccinations';

const inputCls =
  'w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-1.5 text-xs text-[var(--clinic-ink)] focus:border-[var(--clinic-accent)] focus:outline-none';

const STATE_STYLE = {
  given: 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]',
  due: 'bg-[var(--alert-warning-soft)] text-[var(--alert-warning)]',
  overdue: 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]',
  upcoming: 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]',
} as const;

export function VaccinationPanel({
  isAr,
  dateOfBirth,
  records,
  canEdit,
  saving,
  today,
  onSave,
}: {
  isAr: boolean;
  dateOfBirth: string;
  records: VaccinationRecord[];
  canEdit: boolean;
  saving: boolean;
  today: string;
  onSave: (next: VaccinationRecord[]) => Promise<boolean>;
}) {
  const empty = { vaccine: '', doseLabel: '', givenOn: today, lot: '', site: '', note: '' };
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const list = sortedRecords(records);
  const schedule = scheduleStatus(NATIONAL_SCHEDULE, dateOfBirth, records, today);

  const add = async () => {
    if (!form.vaccine.trim()) return setError(isAr ? 'اكتب اسم اللقاح.' : 'Enter the vaccine name.');
    if (!form.givenOn || form.givenOn > today) return setError(isAr ? 'تاريخ الإعطاء غير صحيح.' : 'The date given is not valid.');
    if (form.givenOn < dateOfBirth) return setError(isAr ? 'التاريخ قبل تاريخ الميلاد.' : 'The date is before the date of birth.');
    setError(null);
    const rec: VaccinationRecord = {
      id: `vx-${Date.now()}`,
      vaccine: form.vaccine.trim(),
      givenOn: form.givenOn,
      ...(form.doseLabel.trim() ? { doseLabel: form.doseLabel.trim() } : {}),
      ...(form.lot.trim() ? { lot: form.lot.trim() } : {}),
      ...(form.site.trim() ? { site: form.site.trim() } : {}),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
    };
    if (await onSave([...records, rec])) setForm(empty);
  };

  const remove = (r: VaccinationRecord) => {
    const ok = window.confirm(isAr ? `حذف سجل ${r.vaccine} بتاريخ ${r.givenOn}؟` : `Delete the ${r.vaccine} record of ${r.givenOn}?`);
    if (ok) void onSave(records.filter((x) => x.id !== r.id));
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
      <div className="space-y-3">
        {schedule ? (
          <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
            <div className="mb-2 text-sm font-black text-[var(--clinic-ink)]">
              {isAr ? NATIONAL_SCHEDULE!.nameAr : NATIONAL_SCHEDULE!.nameEn} · {NATIONAL_SCHEDULE!.version}
            </div>
            <ul className="space-y-1 text-xs">
              {schedule.map((d) => (
                <li key={d.dose.id} className="flex items-center justify-between gap-2">
                  <span className="text-[var(--clinic-ink)]">
                    {isAr ? d.dose.vaccineAr : d.dose.vaccineEn} · {d.dose.doseLabel}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 font-bold ${STATE_STYLE[d.state]}`}>
                    {d.state === 'given' ? (isAr ? `أُعطي ${d.record?.givenOn}` : `Given ${d.record?.givenOn}`) : `${{ due: isAr ? 'مستحق' : 'Due', overdue: isAr ? 'متأخر' : 'Overdue', upcoming: isAr ? 'قادم' : 'Upcoming' }[d.state]} ${d.dueOn}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] text-[var(--clinic-secondary)]">{NATIONAL_SCHEDULE!.source}</p>
          </div>
        ) : (
          <div className="flex gap-2 rounded-2xl border border-[var(--alert-info)]/30 bg-[var(--alert-info-soft)] p-3 text-xs text-[var(--clinic-ink)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--alert-info)]" />
            <span>
              {isAr
                ? 'لم يُضبط جدول اللقاحات الوطني بعد، لذلك لا تظهر مواعيد مستحقة أو متأخرة. يمكن تسجيل اللقاحات المعطاة. ستظهر المواعيد بعد اعتماد جدول وزارة الصحة العراقية الحالي.'
                : 'The national vaccination schedule is not configured yet, so no due or overdue dates are shown. Doses given can still be recorded. Due dates appear once the current Iraqi Ministry of Health schedule is approved.'}
            </span>
          </div>
        )}

        <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
            <Syringe className="h-4 w-4 text-[var(--clinic-accent)]" />
            {isAr ? `اللقاحات المسجلة (${list.length})` : `Recorded vaccinations (${list.length})`}
          </div>
          {list.length === 0 ? (
            <p className="text-xs text-[var(--clinic-secondary)]">{isAr ? 'لا توجد لقاحات مسجلة.' : 'No vaccinations recorded.'}</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-start text-[var(--clinic-secondary)]">
                  <th className="py-1 text-start font-bold">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-1 text-start font-bold">{isAr ? 'اللقاح' : 'Vaccine'}</th>
                  <th className="py-1 text-start font-bold">{isAr ? 'الجرعة' : 'Dose'}</th>
                  <th className="py-1 text-start font-bold">{isAr ? 'الدفعة / الموضع' : 'Lot / site'}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="border-t border-[var(--clinic-border)] text-[var(--clinic-ink)]">
                    <td className="py-1.5 font-mono" dir="ltr">{r.givenOn}</td>
                    <td className="py-1.5 font-bold">
                      {r.vaccine}
                      {r.note && <div className="font-normal text-[var(--clinic-secondary)]">{r.note}</div>}
                    </td>
                    <td className="py-1.5">{r.doseLabel ?? '—'}</td>
                    <td className="py-1.5">{[r.lot, r.site].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="py-1.5 text-end">
                      {canEdit && (
                        <button type="button" onClick={() => remove(r)} disabled={saving} aria-label={isAr ? 'حذف' : 'Delete'} className="text-[var(--clinic-secondary)] hover:text-[var(--alert-critical)]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {canEdit && (
        <div className="h-fit space-y-2 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
          <div className="text-sm font-black text-[var(--clinic-ink)]">{isAr ? 'تسجيل لقاح' : 'Record a vaccination'}</div>
          <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
            {isAr ? 'اللقاح' : 'Vaccine'}
            <input list="logos-vaccine-names" value={form.vaccine} maxLength={120} onChange={(e) => setForm({ ...form, vaccine: e.target.value })} className={`${inputCls} mt-1`} />
            <datalist id="logos-vaccine-names">
              {VACCINE_SUGGESTIONS.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'الجرعة' : 'Dose'}
              <input value={form.doseLabel} maxLength={40} placeholder={isAr ? 'مثلاً: 2' : 'e.g. 2'} onChange={(e) => setForm({ ...form, doseLabel: e.target.value })} className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'تاريخ الإعطاء' : 'Date given'}
              <input type="date" min={dateOfBirth} max={today} value={form.givenOn} onChange={(e) => setForm({ ...form, givenOn: e.target.value })} className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'رقم الدفعة' : 'Lot'}
              <input value={form.lot} maxLength={60} onChange={(e) => setForm({ ...form, lot: e.target.value })} className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'الموضع' : 'Site'}
              <input value={form.site} maxLength={60} onChange={(e) => setForm({ ...form, site: e.target.value })} className={`${inputCls} mt-1`} />
            </label>
          </div>
          <label className="block text-xs font-bold text-[var(--clinic-secondary)]">
            {isAr ? 'ملاحظة' : 'Note'}
            <input value={form.note} maxLength={300} onChange={(e) => setForm({ ...form, note: e.target.value })} className={`${inputCls} mt-1`} />
          </label>
          {error && <p className="text-xs font-bold text-[var(--alert-critical)]">{error}</p>}
          <button
            type="button"
            disabled={saving}
            onClick={() => void add()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--clinic-accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isAr ? 'حفظ اللقاح' : 'Save vaccination'}
          </button>
        </div>
      )}
    </div>
  );
}
