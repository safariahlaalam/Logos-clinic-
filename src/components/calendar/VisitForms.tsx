'use client';

// Booking, editing and reading one patient visit on the calendar.

import React, { useMemo, useState } from 'react';
import { CalendarPlus, Pencil, Repeat, Siren } from 'lucide-react';
import { STATUS_STYLE } from '@/lib/calendar/calendar';
import { MAX_REPEATS, type RepeatFreq } from '@/lib/calendar/board';
import type { AppointmentQueueStatus, UnifiedAppointment, UnifiedPatient } from '@/types/clinic-platform';
import { Choice } from './BoardPopover';

export type VisitKind = UnifiedAppointment['visitKind'];
export type Channel = 'whatsapp' | 'phone' | 'desk';

export const KINDS: Array<[VisitKind, string, string]> = [
  ['consultation', 'استشارة', 'Consultation'],
  ['follow_up', 'مراجعة', 'Follow-up'],
  ['procedure', 'إجراء', 'Procedure'],
  ['lab_radiology_only', 'تحاليل/أشعة', 'Lab/imaging'],
];
const CHANNELS: Array<[Channel, string, string]> = [
  ['whatsapp', 'واتساب', 'WhatsApp'],
  ['phone', 'اتصال هاتفي', 'Phone call'],
  ['desk', 'في العيادة', 'At the desk'],
];

export interface RepeatPlan {
  freq: RepeatFreq;
  interval: number;
  count: number;
}

export interface VisitDraft {
  appointmentId?: string;
  patientId?: string;
  query: string;
  fullName: string;
  phone: string;
  date: string;
  time: string;
  duration: number;
  practitioner: string;
  visitKind: VisitKind;
  notes: string;
  priority: { channel: Channel; note: string } | null;
  repeat: RepeatPlan | null;
}

const lbl = 'block text-xs font-semibold text-[var(--text-soft)]';
const input = 'glass-input mt-1 w-full px-3 py-2 text-sm font-medium';

function PriorityFields({ isAr, value, onChange }: { isAr: boolean; value: VisitDraft['priority']; onChange: (v: VisitDraft['priority']) => void }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked ? { channel: 'whatsapp', note: '' } : null)} data-testid="see-first" />
        <Siren className="h-4 w-4" style={{ color: 'var(--cat-priority-mark)' }} />
        {T('يُرى أولاً', 'See first')}
      </label>
      {value && (
        <>
          <Choice label={T('كيف وصل الطلب', 'How the request came')} value={value.channel} options={CHANNELS.map(([v, ar, en]) => [v, T(ar, en)])} onChange={(channel) => onChange({ ...value, channel })} />
          <input className={input} maxLength={200} value={value.note} onChange={(e) => onChange({ ...value, note: e.target.value })} placeholder={T('ملاحظة قصيرة للطبيب (اختياري)', 'Short note for the doctor (optional)')} aria-label={T('ملاحظة للطبيب', 'Note for the doctor')} />
        </>
      )}
    </div>
  );
}

export function RepeatFields({ isAr, value, onChange }: { isAr: boolean; value: RepeatPlan; onChange: (v: RepeatPlan) => void }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const num = (v: string, max: number) => Math.max(1, Math.min(max, Math.round(Number(v)) || 1));
  return (
    <div className="grid grid-cols-3 gap-2">
      <label className={lbl}>
        {T('كل', 'Every')}
        <input type="number" min={1} max={365} className={input} value={value.interval} onChange={(e) => onChange({ ...value, interval: num(e.target.value, 365) })} />
      </label>
      <label className={lbl}>
        {T('الوحدة', 'Unit')}
        <select className={input} value={value.freq} onChange={(e) => onChange({ ...value, freq: e.target.value as RepeatFreq })}>
          <option value="days">{T('يوم', 'days')}</option>
          <option value="weekly">{T('أسبوع', 'weeks')}</option>
          <option value="monthly">{T('شهر', 'months')}</option>
        </select>
      </label>
      <label className={lbl}>
        {T('عدد المرات', 'Times')}
        <input type="number" min={1} max={MAX_REPEATS} className={input} value={value.count} onChange={(e) => onChange({ ...value, count: num(e.target.value, MAX_REPEATS) })} />
      </label>
    </div>
  );
}

export function VisitForm(props: {
  isAr: boolean;
  draft: VisitDraft;
  patients: UnifiedPatient[];
  practitioners: string[];
  working: boolean;
  error: string | null;
  onChange: (d: VisitDraft) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { isAr, draft: d } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const set = (p: Partial<VisitDraft>) => props.onChange({ ...d, ...p });
  const matches = useMemo(() => {
    const q = d.query.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/\s+/g, '');
    return props.patients.filter((p) => p.fullName.toLowerCase().includes(q) || p.phone.replace(/\s+/g, '').includes(digits) || p.patientCode.toLowerCase().includes(q)).slice(0, 8);
  }, [d.query, props.patients]);

  return (
    <form
      className="space-y-3"
      data-testid="appointment-editor"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSave();
      }}
    >
      {d.appointmentId ? (
        <p className="text-sm font-bold text-[var(--text-strong)]">{d.fullName}</p>
      ) : d.patientId ? (
        <div className="flex items-center justify-between rounded-xl bg-[var(--clinic-subtle)] px-3 py-2 text-sm">
          <span className="font-bold">
            {d.fullName} <span className="font-medium text-[var(--text-faint)]" dir="ltr">{d.phone}</span>
          </span>
          <button type="button" className="font-semibold text-[var(--accent-text)]" onClick={() => set({ patientId: undefined, fullName: '', phone: '' })}>
            {T('تغيير', 'Change')}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <label className={lbl}>
            {T('ابحث عن مريض (الاسم، الهاتف، الرمز)', 'Find a patient (name, phone, code)')}
            <input className={input} value={d.query} onChange={(e) => set({ query: e.target.value })} data-autofocus autoComplete="off" />
          </label>
          {matches.length > 0 && (
            <ul className="max-h-40 overflow-y-auto rounded-xl border border-[var(--glass-edge)]">
              {matches.map((p) => (
                <li key={p.id}>
                  <button type="button" className="flex w-full justify-between gap-2 px-3 py-2 text-start text-sm hover:bg-[var(--clinic-subtle)]" onClick={() => set({ patientId: p.id, fullName: p.fullName, phone: p.phone, query: '' })}>
                    <span className="font-bold">{p.fullName}</span>
                    <span className="text-[var(--text-faint)]" dir="ltr">{p.patientCode} · {p.phone}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className={lbl}>
              {T('أو مريض جديد: الاسم', 'Or a new patient: name')}
              <input className={input} value={d.fullName} onChange={(e) => set({ fullName: e.target.value })} autoComplete="off" />
            </label>
            <label className={lbl}>
              {T('الهاتف', 'Phone')}
              <input className={input} value={d.phone} onChange={(e) => set({ phone: e.target.value })} dir="ltr" inputMode="tel" autoComplete="off" />
            </label>
          </div>
        </div>
      )}

      <Choice label={T('نوع الزيارة', 'Visit kind')} value={d.visitKind} options={KINDS.map(([v, ar, en]) => [v, T(ar, en)])} onChange={(visitKind) => set({ visitKind })} />

      <div className="grid grid-cols-[1.3fr_1fr_0.8fr] gap-2">
        <label className={lbl}>
          {T('التاريخ', 'Date')}
          <input type="date" required className={input} value={d.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <label className={lbl}>
          {T('الوقت', 'Time')}
          <input type="time" required className={input} value={d.time} onChange={(e) => set({ time: e.target.value })} />
        </label>
        <label className={lbl}>
          {T('دقائق', 'Minutes')}
          <input type="number" min={5} max={480} step={5} required className={input} value={d.duration} onChange={(e) => set({ duration: Number(e.target.value) })} />
        </label>
      </div>
      <label className={lbl}>
        {T('الطبيب (اختياري)', 'Doctor (optional)')}
        <input className={input} list="logos-practitioners" value={d.practitioner} onChange={(e) => set({ practitioner: e.target.value })} />
        <datalist id="logos-practitioners">
          {props.practitioners.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </label>
      <label className={lbl}>
        {T('ملاحظات الموعد', 'Booking notes')}
        <textarea rows={2} className={input} value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
      </label>
      <PriorityFields isAr={isAr} value={d.priority} onChange={(priority) => set({ priority })} />
      {!d.appointmentId && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
            <input type="checkbox" checked={Boolean(d.repeat)} onChange={(e) => set({ repeat: e.target.checked ? { freq: 'weekly', interval: 1, count: 4 } : null })} />
            <Repeat className="h-4 w-4 opacity-70" />
            {T('تكرار الموعد', 'Repeat this visit')}
          </label>
          {d.repeat && <RepeatFields isAr={isAr} value={d.repeat} onChange={(repeat) => set({ repeat })} />}
        </div>
      )}
      {props.error && <p role="alert" className="text-sm font-semibold text-[var(--status-critical)]">{props.error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={props.onCancel} className="logos-btn-secondary px-4 py-2 text-sm font-semibold">
          {T('إلغاء', 'Cancel')}
        </button>
        <button type="submit" disabled={props.working} className="logos-btn-primary px-5 py-2 text-sm font-semibold">
          {props.working ? T('جاري الحفظ…', 'Saving…') : T('حفظ', 'Save')}
        </button>
      </div>
    </form>
  );
}

const ACTIONS: AppointmentQueueStatus[] = ['arrived', 'in_consultation', 'completed', 'no_show', 'cancelled'];

export function VisitDetails(props: {
  isAr: boolean;
  visit: UnifiedAppointment;
  hidden: boolean;
  minutes: number;
  place?: number;
  line: { label: string; text: string } | null;
  parentDate?: string;
  seriesCount: number;
  canManage: boolean;
  working: boolean;
  onEdit: () => void;
  onConfirm: (on: boolean) => void;
  onStatus: (s: AppointmentQueueStatus) => void;
  onPriority: (v: VisitDraft['priority']) => void;
  onRepeat: (p: RepeatPlan) => void;
  onFollowUp: () => void;
}) {
  const { isAr, visit: v } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [priority, setPriority] = useState<VisitDraft['priority']>(v.priority ? { channel: v.priority.channel, note: v.priority.note ?? '' } : null);
  const [repeat, setRepeat] = useState<RepeatPlan | null>(null);
  const kind = KINDS.find((k) => k[0] === v.visitKind);
  const channel = CHANNELS.find((c) => c[0] === v.priority?.channel);
  const changed = JSON.stringify(priority) !== JSON.stringify(v.priority ? { channel: v.priority.channel, note: v.priority.note ?? '' } : null);
  const open = !['completed', 'cancelled', 'no_show'].includes(v.status);
  const rows: Array<[string, React.ReactNode]> = [
    [T('الموعد', 'When'), <span key="w" dir="ltr">{v.appointmentDate} {v.scheduledTime}</span>],
    [T('المدة', 'Length'), T(`${props.minutes} دقيقة`, `${props.minutes} min`)],
    [T('النوع', 'Kind'), kind ? T(kind[1], kind[2]) : v.visitKind],
    [T('رقم المريض', 'Patient’s number'), `#${v.queueNumber}`],
  ];
  if (props.place && props.place !== v.queueNumber) rows.push([T('ترتيب المعاينة', 'Seen in place'), `#${props.place}`]);
  if (v.practitioner) rows.push([T('الطبيب', 'Doctor'), v.practitioner]);
  if (props.parentDate) rows.push([T('يتابع زيارة', 'Continues visit of'), <span key="p" dir="ltr">{props.parentDate}</span>]);
  if (props.seriesCount > 1) rows.push([T('سلسلة متكررة', 'Repeating series'), T(`${props.seriesCount} مواعيد`, `${props.seriesCount} visits`)]);
  if (!props.hidden && props.line) rows.push([props.line.label, props.line.text]);

  return (
    <div className="space-y-3 text-sm" data-testid="appointment-details">
      {!props.hidden && (
        <p className="text-xs text-[var(--text-faint)]" dir="ltr">{v.patientCode} · {v.patientPhone}</p>
      )}
      <span className="status-pill" data-tone={v.status === 'scheduled' && v.confirmedAt ? 'accent' : STATUS_STYLE[v.status].tone} data-pulse="false">
        <span className="status-pill__dot" />
        {v.status === 'scheduled' && v.confirmedAt ? T('مؤكد', 'Confirmed') : T(STATUS_STYLE[v.status].ar, STATUS_STYLE[v.status].en)}
      </span>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        {rows.map(([k, val]) => (
          <React.Fragment key={k}>
            <dt className="text-[var(--text-faint)]">{k}</dt>
            <dd className="text-end font-semibold text-[var(--text-strong)]">{val}</dd>
          </React.Fragment>
        ))}
      </dl>
      {v.priority && (
        <p className="cal-note" style={{ background: 'var(--cat-priority-bg)', color: 'var(--cat-priority-ink)' }}>
          <Siren className="h-4 w-4 shrink-0" />
          <span>
            {T('يُرى أولاً', 'See first')} · {channel ? T(channel[1], channel[2]) : ''}
            {!props.hidden && v.priority.note ? `: ${v.priority.note}` : ''}
          </span>
        </p>
      )}
      {!props.hidden && v.notes && <p className="rounded-xl bg-[var(--clinic-subtle)] p-3">{v.notes}</p>}

      {props.canManage && (
        <>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={props.working} onClick={props.onEdit} className="logos-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold">
              <Pencil className="h-3.5 w-3.5" />
              {T('تعديل', 'Edit')}
            </button>
            <button type="button" disabled={props.working} onClick={props.onFollowUp} className="logos-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold">
              <CalendarPlus className="h-3.5 w-3.5" />
              {T('حجز مراجعة', 'Book follow-up')}
            </button>
            {v.status === 'scheduled' && (
              <button type="button" disabled={props.working} onClick={() => props.onConfirm(!v.confirmedAt)} className="logos-btn-secondary px-3 py-2 text-sm font-semibold">
                {v.confirmedAt ? T('إلغاء التأكيد', 'Unconfirm') : T('تأكيد الحضور', 'Mark confirmed')}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={T('الحالة', 'Status')}>
            {ACTIONS.filter((s) => s !== v.status).map((s) => (
              <button key={s} type="button" disabled={props.working} onClick={() => props.onStatus(s)} className="cal-status" data-tone={STATUS_STYLE[s].tone}>
                <span className="cal-dot" data-tone={STATUS_STYLE[s].tone} />
                {T(STATUS_STYLE[s].ar, STATUS_STYLE[s].en)}
              </button>
            ))}
          </div>
          {open && (
            <div className="space-y-2 border-t border-[var(--glass-edge)] pt-3">
              <PriorityFields isAr={isAr} value={priority} onChange={setPriority} />
              {changed && (
                <button type="button" disabled={props.working} onClick={() => props.onPriority(priority)} className="logos-btn-secondary px-3 py-1.5 text-sm font-semibold">
                  {T('حفظ الأولوية', 'Save priority')}
                </button>
              )}
            </div>
          )}
          {open && (
            <div className="space-y-2">
              {repeat ? (
                <>
                  <RepeatFields isAr={isAr} value={repeat} onChange={setRepeat} />
                  <button type="button" disabled={props.working} onClick={() => props.onRepeat(repeat)} className="logos-btn-secondary px-3 py-1.5 text-sm font-semibold">
                    {T('حجز المواعيد المتكررة', 'Book the repeat visits')}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setRepeat({ freq: 'weekly', interval: 1, count: 4 })} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)]">
                  <Repeat className="h-3.5 w-3.5" />
                  {T('تكرار هذا الموعد', 'Repeat this visit')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
