'use client';

// Reception: move many bookings at once (a day, one shift, a time range, or
// bookings left open from earlier days). The plan is shown before anything
// changes; the server checks it again and refuses it if bookings changed in
// the meantime. Optionally tells each patient over WhatsApp, and recent
// postponements can be undone.

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarClock, RotateCcw, X } from 'lucide-react';
import { dayLoad, hasSchedule, localNowAbs, type ClinicSchedule } from '@/lib/scheduling/schedule';
import {
  defaultFromDate,
  MAX_MOVES,
  planPostponement,
  selectAffected,
  type PostponeScope,
  type PostponeTarget,
} from '@/lib/scheduling/postpone';
import type { UnifiedAppointment } from '@/types/clinic-platform';
import type { PostponeBatch } from '@/lib/lan-sync-store';

type ScopeKind = PostponeScope['kind'];

export interface BulkPostponeDialogProps {
  isAr: boolean;
  today: string;
  schedule?: ClinicSchedule;
  appointments: UnifiedAppointment[];
  batches: PostponeBatch[];
  initialScope?: ScopeKind;
  onClose: () => void;
  apply: (payload: {
    reason: string;
    moves: Array<{ appointmentId: string; date: string; time: string }>;
  }) => Promise<{ ok: boolean; error?: string; code?: string; result?: { batchId: string; moved: number } }>;
  undo: (batchId: string) => Promise<{ ok: boolean; error?: string; result?: { restored: number; skipped: number } }>;
  notify: (params: {
    appointmentId: string;
    patientId: string;
    patientName: string;
    patientPhone: string;
    appointmentDate: string;
    appointmentTime: string;
    trigger: 'appointment_postponed';
    reason?: string;
  }) => Promise<unknown>;
}

interface NoticeTally {
  sent: number;
  noConsent: number;
  failed: number;
  noPhone: number;
  duplicate: number;
}

function fmtDay(date: string, isAr: boolean): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(isAr ? 'ar-IQ-u-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Local "YYYY-MM-DD HH:mm": digits only, so it reads the same in both directions. */
function fmtStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function BulkPostponeDialog({
  isAr,
  today,
  schedule,
  appointments,
  batches,
  initialScope = 'day',
  onClose,
  apply,
  undo,
  notify,
}: BulkPostponeDialogProps) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const Arrow = isAr ? ArrowLeft : ArrowRight;
  const withSchedule = hasSchedule(schedule);

  const [kind, setKind] = useState<ScopeKind>(initialScope);
  const [date, setDate] = useState(today);
  const [shiftId, setShiftId] = useState('');
  const [from, setFrom] = useState('16:00');
  const [to, setTo] = useState('18:00');
  const [targetMode, setTargetMode] = useState<PostponeTarget['mode']>(withSchedule ? 'next_free' : 'day');
  const [targetDate, setTargetDate] = useState('');
  const [reason, setReason] = useState('');
  const [sendNotices, setSendNotices] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ moved: number; notices: NoticeTally | null } | null>(null);
  const [confirmUndo, setConfirmUndo] = useState<string | null>(null);
  const [undoNote, setUndoNote] = useState<string | null>(null);

  const shifts = useMemo(() => (withSchedule && schedule ? dayLoad(schedule, [], date).map((l) => l.occurrence) : []), [withSchedule, schedule, date]);
  useEffect(() => {
    if (kind === 'shift' && !shifts.some((s) => s.shiftId === shiftId)) setShiftId(shifts[0]?.shiftId ?? '');
  }, [kind, shifts, shiftId]);

  const scope = useMemo<PostponeScope | null>(() => {
    switch (kind) {
      case 'day':
        return { kind, date };
      case 'shift':
        return shiftId ? { kind, date, shiftId } : null;
      case 'range':
        return { kind, date, from, to };
      case 'stale':
        return { kind, today };
    }
  }, [kind, date, shiftId, from, to, today]);

  // The target date follows the scope until reception picks one.
  const [targetTouched, setTargetTouched] = useState(false);
  useEffect(() => {
    if (!targetTouched && scope) setTargetDate(defaultFromDate(scope));
  }, [scope, targetTouched]);

  const affected = useMemo(() => (scope ? selectAffected(appointments, scope) : []), [appointments, scope]);
  const plan = useMemo(() => {
    if (!targetDate || affected.length === 0 || affected.length > MAX_MOVES) return [];
    const target: PostponeTarget = targetMode === 'next_free' ? { mode: 'next_free', fromDate: targetDate } : { mode: 'day', date: targetDate };
    return planPostponement(schedule, appointments, affected, target, localNowAbs());
  }, [schedule, appointments, affected, targetMode, targetDate]);
  const byId = useMemo(() => new Map(appointments.map((a) => [a.id, a])), [appointments]);
  const placed = plan.filter((m) => m.to);
  const unplaced = plan.length - placed.length;
  const reasonOk = reason.trim().length >= 3;

  const handleApply = async () => {
    if (!reasonOk || placed.length === 0) return;
    setBusy(true);
    setError(null);
    const moves = placed.map((m) => ({ appointmentId: m.appointmentId, date: m.to!.date, time: m.to!.time }));
    const res = await apply({ reason: reason.trim(), moves });
    if (!res.ok) {
      setBusy(false);
      setError(
        res.code === 'STALE_PLAN'
          ? T('تغيّرت بعض المواعيد أثناء المراجعة. تم تحديث المعاينة؛ راجعها ثم اضغط تطبيق مرة أخرى.', 'Some bookings changed while you were reviewing. The preview has been updated; check it and apply again.')
          : res.code === 'FORBIDDEN'
            ? T('ليست لديك صلاحية تأجيل المواعيد.', 'You do not have permission to postpone appointments.')
            : res.error === 'Offline'
              ? T('لا يوجد اتصال بالخادم. لم يتغير شيء.', 'No connection to the server. Nothing was changed.')
              : T('تعذر تطبيق التأجيل. لم يتغير شيء.', 'The postponement could not be applied. Nothing was changed.')
      );
      return;
    }

    let notices: NoticeTally | null = null;
    if (sendNotices) {
      notices = { sent: 0, noConsent: 0, failed: 0, noPhone: 0, duplicate: 0 };
      // One at a time: the wallet is charged per message and the server de-duplicates.
      for (const m of moves) {
        const a = byId.get(m.appointmentId);
        if (!a?.patientPhone) {
          notices.noPhone++;
          continue;
        }
        try {
          const r = (await notify({
            appointmentId: a.id,
            patientId: a.patientId,
            patientName: a.patientName,
            patientPhone: a.patientPhone,
            appointmentDate: m.date,
            appointmentTime: m.time,
            trigger: 'appointment_postponed',
            reason: reason.trim(),
          })) as { ok?: boolean; skippedDuplicate?: boolean; record?: { status?: string } } | undefined;
          if (r?.skippedDuplicate) notices.duplicate++;
          else if (r?.record?.status === 'sent') notices.sent++;
          else if (r?.record?.status === 'skipped_no_consent') notices.noConsent++;
          else notices.failed++;
        } catch {
          notices.failed++;
        }
      }
    }
    setBusy(false);
    setDone({ moved: res.result?.moved ?? moves.length, notices });
  };

  const handleUndo = async (batchId: string) => {
    setConfirmUndo(null);
    setBusy(true);
    setUndoNote(null);
    const res = await undo(batchId);
    setBusy(false);
    if (!res.ok) {
      setUndoNote(T('تعذر التراجع.', 'The undo could not be done.'));
      return;
    }
    const r = res.result ?? { restored: 0, skipped: 0 };
    setUndoNote(
      r.skipped
        ? T(
            `أُعيد ${r.restored} موعد. بقي ${r.skipped} في موعده الجديد لأنه تغيّر بعد التأجيل أو أن موعده القديم حُجز.`,
            `${r.restored} restored. ${r.skipped} left at the new time because they changed after the postponement or their old slot was taken.`
          )
        : T(`أُعيد ${r.restored} موعد إلى وقته السابق.`, `${r.restored} booking(s) restored to their previous time.`)
    );
  };

  const recent = batches.slice(0, 5);
  const label = 'mb-1 block text-xs font-bold text-[var(--clinic-secondary)]';
  const kinds: Array<[ScopeKind, string]> = [
    ['day', T('يوم كامل', 'Whole day')],
    ['shift', T('فترة دوام', 'One shift')],
    ['range', T('من ساعة إلى ساعة', 'Time range')],
    ['stale', T('غير المغلقة من أيام سابقة', 'Unfinished from earlier days')],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="bulk-postpone-title">
      <div className="logos-card max-h-[92vh] w-full max-w-2xl overflow-y-auto p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 id="bulk-postpone-title" className="inline-flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
            <CalendarClock className="h-4 w-4 text-[var(--clinic-accent)]" />
            {T('تأجيل جماعي للمواعيد', 'Postpone many appointments')}
          </h3>
          <button type="button" onClick={onClose} aria-label={T('إغلاق', 'Close')}>
            <X className="h-4 w-4 text-[var(--clinic-secondary)]" />
          </button>
        </div>

        {done ? (
          <div className="mt-4 space-y-3">
            <p className="rounded-xl bg-[var(--alert-success-soft)] p-3 text-xs font-bold text-[var(--alert-success)]">
              {T(`تم نقل ${done.moved} موعد.`, `${done.moved} booking(s) moved.`)}
            </p>
            {done.notices && (
              <ul className="space-y-1 text-xs text-[var(--clinic-secondary)]">
                <li>{T(`رسائل واتساب أُرسلت: ${done.notices.sent}`, `WhatsApp notices sent: ${done.notices.sent}`)}</li>
                {done.notices.noConsent > 0 && <li>{T(`لم يوافق المريض على الرسائل: ${done.notices.noConsent}`, `Patient has not agreed to messages: ${done.notices.noConsent}`)}</li>}
                {done.notices.noPhone > 0 && <li>{T(`بلا رقم هاتف: ${done.notices.noPhone}`, `No phone number: ${done.notices.noPhone}`)}</li>}
                {done.notices.duplicate > 0 && <li>{T(`أُرسلت سابقاً: ${done.notices.duplicate}`, `Already sent before: ${done.notices.duplicate}`)}</li>}
                {done.notices.failed > 0 && (
                  <li className="font-bold text-[var(--alert-danger)]">
                    {T(`تعذر الإرسال: ${done.notices.failed} — راجع سجل واتساب`, `Could not send: ${done.notices.failed} — see the WhatsApp log`)}
                  </li>
                )}
              </ul>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDone(null)} className="rounded-xl border border-[var(--clinic-border)] px-3.5 py-2 text-xs font-bold text-[var(--clinic-secondary)]">
                {T('تأجيل آخر', 'Postpone more')}
              </button>
              <button type="button" onClick={onClose} className="logos-btn-primary rounded-xl px-4 py-2 text-xs font-bold">
                {T('تم', 'Done')}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* 1. Which bookings */}
            <fieldset>
              <legend className={label}>{T('ما الذي يُؤجَّل؟', 'What to postpone')}</legend>
              <div className="flex flex-wrap gap-1.5">
                {kinds.map(([k, text]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    aria-pressed={kind === k}
                    disabled={k === 'shift' && !withSchedule}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-40 ${
                      kind === k
                        ? 'border-[var(--clinic-accent)] bg-[var(--clinic-subtle)] text-[var(--clinic-accent)]'
                        : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)]'
                    }`}
                  >
                    {text}
                  </button>
                ))}
              </div>
              {kind !== 'stale' && (
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div>
                    <label className={label} htmlFor="bp-date">{T('اليوم', 'Day')}</label>
                    <input id="bp-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="logos-input text-xs" />
                  </div>
                  {kind === 'shift' && (
                    <div>
                      <label className={label} htmlFor="bp-shift">{T('الفترة', 'Shift')}</label>
                      <select id="bp-shift" value={shiftId} onChange={(e) => setShiftId(e.target.value)} className="logos-input text-xs">
                        {shifts.length === 0 && <option value="">{T('لا دوام في هذا اليوم', 'No shift that day')}</option>}
                        {shifts.map((s) => (
                          <option key={s.shiftId} value={s.shiftId}>
                            {(s.label ? `${s.label} ` : '') + `${s.start}–${s.end}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {kind === 'range' && (
                    <>
                      <div>
                        <label className={label} htmlFor="bp-from">{T('من', 'From')}</label>
                        <input id="bp-from" type="time" value={from} onChange={(e) => setFrom(e.target.value)} className="logos-input text-xs" />
                      </div>
                      <div>
                        <label className={label} htmlFor="bp-to">{T('إلى', 'To')}</label>
                        <input id="bp-to" type="time" value={to} onChange={(e) => setTo(e.target.value)} className="logos-input text-xs" />
                      </div>
                    </>
                  )}
                </div>
              )}
              <p className="mt-2 text-[11px] text-[var(--clinic-secondary)]">
                {T(
                  `${affected.length} موعد لم يُعاين بعد. المرضى داخل الغرفة أو المنتهية مواعيدهم لا يُنقلون.`,
                  `${affected.length} booking(s) not yet seen. Patients in the room or already seen are not moved.`
                )}
              </p>
            </fieldset>

            {/* 2. Where to */}
            <fieldset>
              <legend className={label}>{T('إلى متى؟', 'Move to')}</legend>
              <div className="flex flex-wrap items-end gap-2">
                <select
                  value={targetMode}
                  onChange={(e) => setTargetMode(e.target.value as PostponeTarget['mode'])}
                  aria-label={T('طريقة النقل', 'How to move')}
                  className="logos-input text-xs"
                >
                  <option value="next_free" disabled={!withSchedule}>
                    {T('أقرب المواعيد الفارغة ابتداءً من', 'Next free slots starting')}
                  </option>
                  <option value="day">{withSchedule ? T('في هذا اليوم فقط', 'On this day only') : T('نفس الساعة في يوم', 'Same time on')}</option>
                </select>
                <input
                  type="date"
                  value={targetDate}
                  min={today}
                  onChange={(e) => {
                    setTargetTouched(true);
                    setTargetDate(e.target.value);
                  }}
                  aria-label={T('التاريخ', 'Date')}
                  className="logos-input text-xs"
                />
              </div>
              {!withSchedule && (
                <p className="mt-1 text-[11px] text-[var(--clinic-secondary)]">
                  {T('لم تُحدَّد أوقات الدوام بعد، لذلك يبقى وقت كل مريض كما هو.', 'Clinic hours are not set, so each patient keeps the same time.')}
                </p>
              )}
            </fieldset>

            {/* 3. Preview */}
            {affected.length > MAX_MOVES ? (
              <p className="rounded-xl bg-[var(--alert-warning-soft)] p-3 text-xs font-bold text-[var(--alert-warning)]">
                {T(`يمكن نقل ${MAX_MOVES} موعد كحد أقصى في المرة الواحدة. اختر نطاقاً أصغر.`, `At most ${MAX_MOVES} bookings at once. Choose a smaller range.`)}
              </p>
            ) : plan.length > 0 ? (
              <div className="rounded-xl border border-[var(--clinic-border)]">
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-xs">
                    <caption className="sr-only">{T('معاينة التأجيل', 'Postponement preview')}</caption>
                    <thead className="sticky top-0 bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-start font-bold">{T('المريض', 'Patient')}</th>
                        <th scope="col" className="px-3 py-2 text-start font-bold">{T('الموعد الحالي', 'Now')}</th>
                        <th scope="col" className="px-3 py-2 text-start font-bold">{T('الموعد الجديد', 'New time')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.map((m) => (
                        <tr key={m.appointmentId} className="border-t border-[var(--clinic-border)]">
                          <td className="px-3 py-1.5 font-bold text-[var(--clinic-ink)]">{byId.get(m.appointmentId)?.patientName ?? '—'}</td>
                          <td className="px-3 py-1.5 text-[var(--clinic-secondary)]">
                            {fmtDay(m.from.date, isAr)} <span dir="ltr">{m.from.time}</span>
                          </td>
                          <td className="px-3 py-1.5">
                            {m.to ? (
                              <span className="inline-flex items-center gap-1 font-bold text-[var(--clinic-ink)]">
                                <Arrow className="h-3 w-3 text-[var(--clinic-secondary)]" aria-hidden />
                                {fmtDay(m.to.date, isAr)} <span dir="ltr">{m.to.time}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-bold text-[var(--alert-warning)]">
                                <AlertTriangle className="h-3 w-3" aria-hidden />
                                {T('لا يوجد موعد فارغ — يبقى كما هو', 'No free slot — stays as it is')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {unplaced > 0 && (
                  <p className="border-t border-[var(--clinic-border)] px-3 py-2 text-[11px] text-[var(--alert-warning)]">
                    {T(
                      `${unplaced} موعد لا مكان له في الفترة المختارة. اختر تاريخاً آخر أو أضف دواماً إضافياً من الإعدادات.`,
                      `${unplaced} booking(s) do not fit. Choose another date or add an extra shift in Settings.`
                    )}
                  </p>
                )}
              </div>
            ) : null}

            {/* 4. Reason and notices */}
            <div>
              <label className={label} htmlFor="bp-reason">{T('سبب التأجيل (مطلوب)', 'Reason (required)')}</label>
              <input
                id="bp-reason"
                type="text"
                value={reason}
                maxLength={200}
                onChange={(e) => setReason(e.target.value)}
                placeholder={T('مثال: سفر الطبيب، انقطاع الكهرباء...', 'e.g. Doctor travelling, power cut...')}
                className="logos-input w-full text-xs"
              />
            </div>
            <label className="flex items-start gap-2 text-xs text-[var(--clinic-ink)]">
              <input type="checkbox" checked={sendNotices} onChange={(e) => setSendNotices(e.target.checked)} className="mt-0.5" />
              <span>
                {T('إبلاغ المرضى بالموعد الجديد عبر واتساب', 'Tell patients their new time on WhatsApp')}
                <span className="block text-[11px] text-[var(--clinic-secondary)]">
                  {T('تُرسل فقط لمن وافق على الرسائل، وتُخصم كل رسالة من رصيد المحفظة.', 'Sent only to patients who agreed to messages; each message uses wallet balance.')}
                </span>
              </span>
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-[var(--alert-danger-soft)] p-3 text-xs font-bold text-[var(--alert-danger)]">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-xl border border-[var(--clinic-border)] px-3.5 py-2 text-xs font-bold text-[var(--clinic-secondary)]">
                {T('إلغاء', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => void handleApply()}
                disabled={busy || !reasonOk || placed.length === 0}
                className="logos-btn-primary rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {busy ? T('جارٍ التطبيق...', 'Applying...') : T(`تأجيل ${placed.length} موعد`, `Postpone ${placed.length}`)}
              </button>
            </div>
          </div>
        )}

        {/* Recent postponements */}
        {recent.length > 0 && (
          <div className="mt-5 border-t border-[var(--clinic-border)] pt-4">
            <h4 className="text-xs font-black text-[var(--clinic-ink)]">{T('آخر عمليات التأجيل', 'Recent postponements')}</h4>
            <ul className="mt-2 space-y-1.5">
              {recent.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--clinic-subtle)] px-3 py-2 text-[11px]">
                  <span className="text-[var(--clinic-secondary)]">
                    <span dir="ltr">{fmtStamp(b.createdAt)}</span>
                    {' · '}
                    {T(`${b.moves.length} موعد`, `${b.moves.length} booking(s)`)} · {b.reason} · {b.by}
                  </span>
                  {b.undoneAt ? (
                    <span className="font-bold text-[var(--clinic-secondary)]">{T('تم التراجع', 'Undone')}</span>
                  ) : confirmUndo === b.id ? (
                    <span className="inline-flex gap-1.5">
                      <button type="button" disabled={busy} onClick={() => void handleUndo(b.id)} className="rounded-lg bg-[var(--alert-warning-soft)] px-2 py-1 font-bold text-[var(--alert-warning)]">
                        {T('تأكيد التراجع', 'Confirm undo')}
                      </button>
                      <button type="button" onClick={() => setConfirmUndo(null)} className="px-2 py-1 font-bold text-[var(--clinic-secondary)]">
                        {T('لا', 'No')}
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmUndo(b.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--clinic-border)] px-2 py-1 font-bold text-[var(--clinic-accent)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {T('تراجع', 'Undo')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-[var(--clinic-secondary)]">
              {T('التراجع لا يرسل رسائل للمرضى؛ أبلغ من أُرسلت له رسالة بنفسك.', 'Undo sends no messages; contact patients who were already notified yourself.')}
            </p>
            {undoNote && <p role="status" className="mt-1 text-[11px] font-bold text-[var(--clinic-ink)]">{undoNote}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
