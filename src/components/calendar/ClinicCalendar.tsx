'use client';

// The clinic calendar: patient visits and the doctor's own time on one board.
// "Clinic" shows visits, "Mine" the doctor's private events, "Both" the two
// together. Zooms from a year to a day; visits are moved, stretched, repeated,
// put first and reordered here. Every change goes through the same checked API
// as before: the screen only shows what the signed-in role may read.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, List, Minus, PanelLeft, Plus, Settings2, X } from 'lucide-react';
import {
  appointmentMinutes,
  expandOccurrences,
  shiftAnchor,
  STATUS_STYLE,
  viewRange,
  type BusyBlock,
  type Conflict,
} from '@/lib/calendar/calendar';
import {
  buildHistory,
  CATEGORY_NAMES,
  categoryOf,
  clinicalLine,
  closedSpans,
  dayQueue,
  parentVisit,
  seriesMembers,
  shieldedName,
  shownHours,
  zoneLabel,
  type BoardCategory,
  type PastVisit,
  type RepeatFreq,
  type SeriesScope,
  type Span,
} from '@/lib/calendar/board';
import { addDays, fromAbs, hasSchedule, PAST_GRACE_MINUTES, toAbs, type ClinicSchedule } from '@/lib/scheduling/schedule';
import { latestVersion, type SignedVisit } from '@/lib/clinical/visits';
import type { ClinicalEncounterDraft } from '@/lib/lan-sync-store';
import type { AppointmentQueueStatus, UnifiedAppointment, UnifiedPatient } from '@/types/clinic-platform';
import { PillNav } from '@/components/ui/glass/PillNav';
import { crossFade } from '@/lib/ui/transitions';
import { BoardGrid } from './BoardGrid';
import { BoardAgenda, BoardMonth, BoardYear, CallingOrder, MiniMonth } from './BoardOverviews';
import { BoardDialog, BoardPopover, Choice } from './BoardPopover';
import { dayLabel, minToTime, timeToMin, type BoardItem } from './BoardCard';
import { VisitDetails, VisitForm, type RepeatPlan, type VisitDraft, type VisitKind } from './VisitForms';
import { EventForm, GooglePanel } from './PersonalForms';
import { draftOf, usePersonalCalendar, type EventDraft } from './usePersonalCalendar';
import { useCategoryVars } from './useCategoryVars';

type Result = { ok: boolean; error?: string; code?: string; conflicts?: unknown; result?: unknown; appointment?: UnifiedAppointment };
export type CalendarScope = 'clinic' | 'mine' | 'both';
type View = 'year' | 'month' | 'week' | 'three' | 'day' | 'agenda';
type Priority = NonNullable<UnifiedAppointment['priority']>;

export interface ClinicCalendarProps {
  isAr: boolean;
  today: string;
  displayName: string;
  /** Which calendar the navigation asked for; switching here reports back. */
  scope: CalendarScope;
  onScope: (s: CalendarScope) => void;
  /** The doctor's own calendar (never reception). */
  canPersonal: boolean;
  canManage: boolean;
  canNotify: boolean;
  appointments: UnifiedAppointment[];
  patients: UnifiedPatient[];
  /** Already limited by the server to what this role may read. */
  visits: SignedVisit[];
  encounters: Record<string, ClinicalEncounterDraft>;
  schedule?: ClinicSchedule;
  initialResult?: string | null;
  registerAndBook: (p: {
    patientId?: string;
    fullName: string;
    phone: string;
    appointmentDate: string;
    scheduledTime: string;
    durationMinutes?: number;
    practitioner?: string;
    visitKind?: VisitKind;
    notes?: string;
  }) => Promise<Result>;
  editAppointment: (p: {
    appointmentId: string;
    date?: string;
    time?: string;
    durationMinutes?: number;
    practitioner?: string;
    visitKind?: VisitKind;
    notes?: string;
    confirmed?: boolean;
    priority?: { channel: Priority['channel']; note?: string } | null;
    scope?: SeriesScope;
    acceptConflicts?: boolean;
  }) => Promise<Result>;
  updateStatus: (p: { appointmentId: string; status: AppointmentQueueStatus }) => Promise<Result>;
  reorderQueue: (p: { date: string; orderedIds: string[] }) => Promise<Result>;
  repeatAppointment: (p: { appointmentId: string; freq: RepeatFreq; interval: number; count: number }) => Promise<Result>;
  /** Sends the patient their new time; only ever on a press of the button. */
  notifyMoved: (a: UnifiedAppointment, to: { date: string; time: string }) => Promise<{ ok: boolean; error?: string }>;
}

const BOOKING_REASONS: Record<string, [string, string]> = {
  SLOT_TAKEN: ['هذا الموعد محجوز', 'That slot is taken'],
  SHIFT_FULL: ['المناوبة ممتلئة', 'The shift is full'],
  OUTSIDE_SHIFT: ['خارج أوقات الدوام', 'Outside working hours'],
  OFF_GRID: ['الوقت لا يطابق فترات الحجز', 'The time does not match the booking slots'],
  CLOSED: ['العيادة مغلقة في هذا اليوم', 'The clinic is closed that day'],
  IN_PAST: ['الوقت في الماضي', 'That time has passed'],
  INVALID_TIME: ['وقت غير صالح', 'Invalid time'],
};

const VIEW_NAMES: Record<View, [string, string]> = {
  year: ['سنة', 'Year'],
  month: ['شهر', 'Month'],
  week: ['أسبوع', 'Week'],
  three: ['3 أيام', '3 days'],
  day: ['يوم', 'Day'],
  agenda: ['قائمة', 'List'],
};
const VISIT_CATEGORIES: BoardCategory[] = ['new', 'follow_up', 'priority', 'procedure', 'lab'];
const STATUSES: AppointmentQueueStatus[] = ['scheduled', 'arrived', 'waiting', 'in_consultation', 'delayed', 'completed', 'postponed', 'no_show', 'cancelled'];
const FIXED: AppointmentQueueStatus[] = ['completed', 'cancelled', 'no_show', 'in_consultation'];
const initialsOf = (name: string) =>
  name
    .replace(/^(dr\.?|د\.?)\s*/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? '')
    .join('');

/** A setting kept on this device. */
function useKept<T extends number | boolean>(key: string, initial: T, valid: (v: unknown) => boolean): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const v = raw === null ? undefined : JSON.parse(raw);
      if (valid(v)) setValue(v as T);
    } catch {
      /* storage unavailable: the default stays */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const keep = useCallback(
    (v: T) => {
      setValue(v);
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        /* storage unavailable */
      }
    },
    [key]
  );
  return [value, keep];
}
const isBool = (v: unknown) => typeof v === 'boolean';

function usePhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(max-width: 767px)');
    const read = () => setPhone(q.matches);
    read();
    q.addEventListener('change', read);
    return () => q.removeEventListener('change', read);
  }, []);
  return phone;
}

interface Toast {
  text: string;
  bad?: boolean;
  burst?: boolean;
  undo?: () => void;
  tell?: () => void;
}

export function ClinicCalendar(props: ClinicCalendarProps) {
  const { isAr, today, displayName, scope, canPersonal, canManage, appointments, patients, schedule } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const vars = useCategoryVars();
  const phone = usePhone();

  const [chosen, setChosen] = useState<View | null>(null);
  const view: View = chosen === null ? (phone ? 'day' : 'week') : phone && chosen === 'week' ? 'three' : !phone && chosen === 'three' ? 'week' : chosen;
  const [anchor, setAnchor] = useState(today);
  const [miniMonth, setMiniMonth] = useState(today.slice(0, 7));
  const [doctor, setDoctor] = useState('');
  const [hiddenStatus, setHiddenStatus] = useState<Set<AppointmentQueueStatus>>(new Set(['cancelled']));
  const [hiddenCategory, setHiddenCategory] = useState<Set<BoardCategory>>(new Set());
  const [showBusy, setShowBusy] = useState(true);
  const [busy, setBusy] = useState<BusyBlock[]>([]);
  const [shield, setShield] = useKept<boolean>('logos_calendar_shield', false, isBool);
  const [wide, setWide] = useKept<boolean>('logos_calendar_wide', false, isBool);
  const [snap, setSnap] = useKept<number>('logos_calendar_snap', 5, (v) => [5, 10, 15].includes(v as number));
  const [weekStart, setWeekStart] = useKept<number>('logos_calendar_week_start', 6, (v) => [6, 0, 1].includes(v as number));
  const [sheet, setSheet] = useState(false);

  const [selected, setSelected] = useState<{ id: string; at: DOMRect | null } | null>(null);
  const [draft, setDraft] = useState<{ at: DOMRect | null; tab: 'visit' | 'event'; visit: VisitDraft; event: EventDraft } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [googleOpen, setGoogleOpen] = useState(false);
  const [pending, setPending] = useState<{ conflicts: Conflict[]; retry: () => Promise<void>; cancel?: () => void } | null>(null);
  const [ask, setAsk] = useState<{ visit: UnifiedAppointment; to: Span } | null>(null);
  const [moved, setMoved] = useState<Map<string, Span>>(new Map());
  const [order, setOrder] = useState<{ day: string; ids: string[] } | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const say = useCallback((text: string, more: Omit<Toast, 'text'> = {}) => setToast({ text, ...more }), []);

  const [nowMin, setNowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  useEffect(() => {
    const t = setInterval(() => setNowMin(new Date().getHours() * 60 + new Date().getMinutes()), 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo || toast.bad ? 9000 : 4500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => setFresh(null), 1800);
    return () => clearTimeout(t);
  }, [fresh]);

  const personal = usePersonalCalendar({ isAr, enabled: canPersonal, initialResult: props.initialResult, onMessage: say });
  const showVisits = scope !== 'mine' && (canManage || canPersonal);
  const showMine = canPersonal && scope !== 'clinic';

  const go = (date: string, next?: View) =>
    crossFade(() => {
      setAnchor(date);
      setMiniMonth(date.slice(0, 7));
      if (next) setChosen(next);
    });

  const range = useMemo(() => {
    if (view === 'three') return { from: anchor, to: addDays(anchor, 2), days: [0, 1, 2].map((n) => addDays(anchor, n)) };
    if (view === 'year') return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31`, days: [] as string[] };
    return viewRange(view, anchor, weekStart);
  }, [view, anchor, weekStart]);

  const turned = useCallback(
    (dir: 1 | -1) => {
      if (view === 'year') return `${Number(anchor.slice(0, 4)) + dir}-01-01`;
      return view === 'three' ? addDays(anchor, 3 * dir) : shiftAnchor(view, anchor, dir);
    },
    [view, anchor]
  );

  // When doctors are unavailable, a week wider than what is shown, so turning the page is instant.
  const fetched = useRef<{ from: string; to: string; at: number; events: unknown } | null>(null);
  useEffect(() => {
    if (!canManage || view === 'year') return;
    const f = fetched.current;
    if (f && f.events === personal.events && f.from <= range.from && f.to >= range.to && Date.now() - f.at < 60_000) return;
    const from = addDays(range.from, -7);
    const to = addDays(range.to, 7);
    let current = true;
    void fetch(`/api/calendar/busy?from=${from}&to=${to}`)
      .then((x) => (x.ok ? x.json() : null))
      .catch(() => null)
      .then((r) => {
        if (!current || !Array.isArray(r?.busy)) return;
        fetched.current = { from, to, at: Date.now(), events: personal.events };
        setBusy(r.busy);
      });
    return () => {
      current = false;
    };
  }, [canManage, view, range.from, range.to, personal.events]);

  /* ------------------------------ what is on the board ------------------------------ */

  const practitioners = useMemo(
    () => [...new Set([...appointments.map((a) => a.practitioner), ...busy.map((b) => b.owner)].filter(Boolean) as string[])].sort(),
    [appointments, busy]
  );
  const byId = useMemo(() => new Map(appointments.map((a) => [a.id, a])), [appointments]);
  const eventById = useMemo(() => new Map(personal.events.map((e) => [e.id, e])), [personal.events]);
  const history = useMemo(() => {
    const past: PastVisit[] = props.visits.map((v) => {
      const c = latestVersion(v).content;
      return { id: v.id, patientId: v.patientId, appointmentId: v.appointmentId, date: v.date, diagnosis: c.diagnosisPrimary, chiefComplaint: c.chiefComplaint };
    });
    return buildHistory(appointments, past, Object.values(props.encounters));
  }, [appointments, props.visits, props.encounters]);

  const placeOf = useMemo(() => {
    const days = new Set<string>([today, anchor, ...range.days]);
    const out = new Map<string, number>();
    days.forEach((d) => dayQueue(appointments, d).forEach((a, i) => out.set(a.id, i + 1)));
    if (order) order.ids.forEach((id, i) => out.set(id, i + 1));
    return out;
  }, [appointments, range.days, today, anchor, order]);

  const visitItem = useCallback(
    (a: UnifiedAppointment): BoardItem => {
      const at = moved.get(a.id);
      const start = at?.startMin ?? timeToMin(a.scheduledTime);
      const category = categoryOf(a, history);
      const confirmed = a.status === 'scheduled' && Boolean(a.confirmedAt);
      return {
        id: a.id,
        kind: 'visit',
        date: at?.date ?? a.appointmentDate,
        startMin: start,
        endMin: at?.endMin ?? start + appointmentMinutes(a, schedule),
        category,
        title: shield ? shieldedName(a.patientName) : a.patientName,
        line: shield ? null : clinicalLine(a, history),
        place: placeOf.get(a.id),
        initials: practitioners.length > 1 && a.practitioner ? initialsOf(a.practitioner) : undefined,
        movable: canManage && !FIXED.includes(a.status),
        look: a.status === 'completed' ? 'quiet' : a.status === 'cancelled' || a.status === 'no_show' ? 'muted' : undefined,
        followUp: category === 'follow_up',
        repeats: Boolean(a.seriesId),
        confirmed,
        tone: confirmed ? 'accent' : STATUS_STYLE[a.status].tone,
        statusName: confirmed ? (isAr ? 'مؤكد' : 'Confirmed') : isAr ? STATUS_STYLE[a.status].ar : STATUS_STYLE[a.status].en,
        fresh: fresh === a.id,
      };
    },
    [moved, history, schedule, shield, placeOf, practitioners.length, canManage, isAr, fresh]
  );

  /** Everything in range before the category filter, so the counts stay honest. */
  const allItems = useMemo(() => {
    const out: BoardItem[] = [];
    const inRange = (d: string) => d >= range.from && d <= range.to;
    if (showVisits && view !== 'year') {
      for (const a of appointments) {
        if (hiddenStatus.has(a.status) || (doctor && (a.practitioner ?? '') !== doctor)) continue;
        const item = visitItem(a);
        if (inRange(item.date)) out.push(item);
      }
    }
    if (showMine && view !== 'year') {
      for (const o of expandOccurrences(personal.events, range.from, range.to)) {
        const e = eventById.get(o.eventId);
        if (!e) continue;
        const s = fromAbs(o.startAbs);
        const end = fromAbs(o.endAbs);
        const id = `evt:${e.id}@${o.date}`;
        const at = moved.get(id);
        out.push({
          id,
          kind: 'event',
          date: at?.date ?? o.date,
          startMin: at?.startMin ?? (e.allDay ? 0 : timeToMin(s.time)),
          endMin: at?.endMin ?? (e.allDay ? 1440 : end.date === s.date ? timeToMin(end.time) : 1440),
          allDay: e.allDay,
          category: e.source === 'google' ? 'google' : 'mine',
          title: shield ? (isAr ? 'وقت خاص' : 'Private') : e.title,
          line: !shield && e.location ? { text: e.location } : null,
          movable: e.source === 'logos' && e.recurrence.freq === 'none' && !e.allDay,
          dashed: !e.blocksBookings,
          repeats: e.recurrence.freq !== 'none',
          fresh: fresh === id,
        });
      }
    }
    return out;
  }, [appointments, view, showVisits, showMine, range.from, range.to, hiddenStatus, doctor, visitItem, personal.events, eventById, moved, shield, isAr, fresh]);

  const items = useMemo(() => {
    const out = allItems.filter((i) => !hiddenCategory.has(i.category));
    const me = displayName.trim().toLowerCase();
    if (showVisits && showBusy) {
      busy.forEach((b, n) => {
        if (doctor && b.owner !== doctor) return;
        // The doctor's own events are already on the board when both calendars are shown.
        if (showMine && b.owner.trim().toLowerCase() === me) return;
        const s = fromAbs(b.startAbs);
        const e = fromAbs(b.endAbs);
        out.push({
          id: `busy-${n}`,
          kind: 'busy',
          date: s.date,
          startMin: timeToMin(s.time),
          endMin: e.date === s.date ? timeToMin(e.time) : 1440,
          category: 'mine',
          title: isAr ? `غير متاح: ${b.owner}` : `Unavailable: ${b.owner}`,
        });
      });
    }
    return out;
  }, [allItems, hiddenCategory, showVisits, showBusy, busy, doctor, showMine, displayName, isAr]);

  const categoryCounts = useMemo(() => {
    const m = new Map<BoardCategory, number>();
    for (const i of allItems) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return m;
  }, [allItems]);

  const dayCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (showVisits) {
      for (const a of appointments) {
        if (['cancelled', 'no_show', 'postponed'].includes(a.status) || (doctor && (a.practitioner ?? '') !== doctor)) continue;
        m.set(a.appointmentDate, (m.get(a.appointmentDate) ?? 0) + 1);
      }
    }
    if (showMine) for (const e of personal.events) if (e.recurrence.freq === 'none') m.set(e.date, (m.get(e.date) ?? 0) + 1);
    return m;
  }, [appointments, doctor, showVisits, showMine, personal.events]);

  const hours = useMemo(() => {
    const h = shownHours(schedule, range.days, items.filter((i) => !i.allDay));
    // The doctor's own time is not bound to the clinic's shifts.
    return showMine ? { from: Math.min(7, h.from), to: Math.max(22, h.to) } : h;
  }, [schedule, range.days, items, showMine]);
  const closed = useCallback((d: string) => (showVisits ? closedSpans(schedule, d) : []), [schedule, showVisits]);

  const queueDay = view === 'day' ? anchor : today;
  const queueItems = useMemo(() => {
    const list = dayQueue(appointments, queueDay);
    const ids = order?.day === queueDay ? order.ids : list.map((a) => a.id);
    return ids.map((id) => byId.get(id)).filter((a): a is UnifiedAppointment => Boolean(a)).map(visitItem);
  }, [appointments, queueDay, order, byId, visitItem]);

  /* ------------------------------ changes ------------------------------ */

  const describe = (c: Conflict) => {
    const s = fromAbs(c.startAbs);
    const e = fromAbs(c.endAbs);
    const when = `${dayLabel(s.date, isAr, { weekday: 'short', day: 'numeric', month: 'short' })} ${s.time}–${e.time}`;
    if (c.kind === 'doctor_busy') return T(`${c.owner} غير متاح ${when}`, `${c.owner} is unavailable ${when}`);
    const name = c.appointmentId ? byId.get(c.appointmentId)?.patientName ?? '' : '';
    return T(`موعد آخر: ${shield ? shieldedName(name) : name} ${when}`, `Another visit: ${shield ? shieldedName(name) : name} ${when}`);
  };
  const explain = (r: Result) => {
    const reason = r.code ? BOOKING_REASONS[r.code] : undefined;
    if (reason) return T(reason[0], reason[1]);
    return r.error === 'Offline' ? T('لا اتصال بالخادم؛ لم يتغيّر شيء.', 'No connection to the server; nothing was changed.') : r.error || T('تعذّر الحفظ.', 'Could not save.');
  };
  const clearMoved = (id: string) =>
    setMoved((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  const run = async (fn: () => Promise<Result>): Promise<Result> => {
    setWorking(true);
    try {
      return await fn();
    } finally {
      setWorking(false);
    }
  };

  /** Puts visits back exactly where they were, one by one. */
  const putBack = async (before: UnifiedAppointment[], newDate: string) => {
    for (const m of before) {
      const r = await run(() =>
        props.editAppointment({ appointmentId: m.id, date: m.appointmentDate, time: m.scheduledTime, durationMinutes: m.durationMinutes ?? appointmentMinutes(m, schedule), acceptConflicts: true })
      );
      if (!r.ok) return say(explain(r), { bad: true });
      if (m.confirmedAt) await run(() => props.editAppointment({ appointmentId: m.id, confirmed: true, acceptConflicts: true }));
      // Moving a patient to another day takes them out of the waiting room.
      if ((m.status === 'arrived' || m.status === 'waiting') && newDate !== m.appointmentDate) await run(() => props.updateStatus({ appointmentId: m.id, status: m.status }));
    }
    say(T('أُعيد الموعد إلى مكانه.', 'Put back where it was.'));
  };

  const applyMove = async (a: UnifiedAppointment, to: Span, how: SeriesScope, accept = false): Promise<void> => {
    const from = timeToMin(a.scheduledTime);
    const time = minToTime(to.startMin);
    const newTime = to.date !== a.appointmentDate || to.startMin !== from;
    const length = to.endMin - to.startMin;
    const before = seriesMembers(appointments, a, how);
    const r = await run(() =>
      props.editAppointment({
        appointmentId: a.id,
        date: to.date !== a.appointmentDate ? to.date : undefined,
        time: to.startMin !== from ? time : undefined,
        durationMinutes: length !== appointmentMinutes(a, schedule) ? length : undefined,
        scope: how,
        acceptConflicts: accept,
      })
    );
    if (r.code === 'CONFLICT' && Array.isArray(r.conflicts)) {
      setPending({ conflicts: r.conflicts as Conflict[], retry: () => applyMove(a, to, how, true), cancel: () => clearMoved(a.id) });
      return;
    }
    clearMoved(a.id);
    setPending(null);
    if (!r.ok) return say(explain(r), { bad: true });
    setFresh(a.id);
    const name = shield ? shieldedName(a.patientName) : a.patientName;
    const when = `${dayLabel(to.date, isAr, { weekday: 'long', day: 'numeric', month: 'long' })} ${time}`;
    say(newTime ? T(`نُقل موعد ${name} إلى ${when}.`, `Moved ${name} to ${when}.`) : T(`مدة موعد ${name} الآن ${length} دقيقة.`, `${name}’s visit is now ${length} minutes.`), {
      undo: () => void putBack(before, to.date),
      tell:
        newTime && props.canNotify && a.patientPhone
          ? () =>
              void props.notifyMoved(a, { date: to.date, time }).then((n) =>
                say(n.ok ? T('أُرسل الموعد الجديد إلى المريض.', 'The new time was sent to the patient.') : n.error || T('لم تُرسل الرسالة.', 'The message was not sent.'), { bad: !n.ok })
              )
          : undefined,
    });
  };

  const change = (id: string, to: Span) => {
    setMoved((prev) => new Map(prev).set(id, to));
    if (id.startsWith('evt:')) {
      const e = eventById.get(id.slice(4).split('@')[0]);
      if (!e) return clearMoved(id);
      void personal.move(e, { date: to.date, start: minToTime(to.startMin), durationMinutes: to.endMin - to.startMin }).then((ok) => {
        clearMoved(id);
        if (!ok) return;
        setFresh(`evt:${e.id}@${to.date}`);
        say(T('حُفظ الوقت الجديد.', 'New time saved.'), { undo: () => void personal.move(e, { date: e.date, start: e.start, durationMinutes: e.durationMinutes }) });
      });
      return;
    }
    const a = byId.get(id);
    if (!a) return clearMoved(id);
    if (a.seriesId && seriesMembers(appointments, a, 'all').length > 1) setAsk({ visit: a, to });
    else void applyMove(a, to, 'one');
  };

  const problem = (i: BoardItem, to: Span): string | null => {
    if (i.kind !== 'visit' || (to.date === i.date && to.startMin === i.startMin)) return null;
    const d = new Date();
    const nowAbs = toAbs(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, '00:00')! + d.getHours() * 60 + d.getMinutes();
    if (toAbs(to.date, '00:00')! + to.startMin < nowAbs - PAST_GRACE_MINUTES) return T('في الماضي', 'In the past');
    if (hasSchedule(schedule) && closedSpans(schedule, to.date).some(([s, e]) => to.startMin >= s && to.startMin < e)) return T('خارج الدوام', 'Outside hours');
    return null;
  };

  const reorder = async (ids: string[]) => {
    const before = queueItems.map((i) => i.id);
    const day = queueDay;
    setOrder({ day, ids });
    const r = await run(() => props.reorderQueue({ date: day, orderedIds: ids }));
    setOrder(null);
    if (!r.ok) return say(explain(r), { bad: true });
    say(T('تغيّر ترتيب المعاينة. أرقام المرضى بقيت كما هي.', 'Calling order changed. Patients keep their numbers.'), {
      undo: () => void run(() => props.reorderQueue({ date: day, orderedIds: before })).then((u) => !u.ok && say(explain(u), { bad: true })),
    });
  };

  const blankVisit = (date: string, time: string): VisitDraft => ({
    query: '',
    fullName: '',
    phone: '',
    date,
    time,
    duration: appointmentMinutes({ appointmentDate: date, scheduledTime: time }, schedule),
    practitioner: doctor,
    visitKind: 'consultation',
    notes: '',
    priority: null,
    repeat: null,
  });
  const blankEvent = (date: string, time: string): EventDraft => ({
    source: 'logos', title: '', kind: 'event', date, start: time, durationMinutes: 30, allDay: false, freq: 'none', interval: 1, until: '', remindMinutes: '10', blocksBookings: true, notes: '', location: '',
  });
  const openNew = (date: string, minute: number, at: DOMRect | null, patch: Partial<VisitDraft> = {}) => {
    if (!canManage && !canPersonal) return;
    const time = minToTime(Math.min(1425, minute));
    setSelected(null);
    setFormError(null);
    setDraft({ at, tab: canManage && (scope !== 'mine' || !canPersonal) ? 'visit' : 'event', visit: { ...blankVisit(date, time), ...patch }, event: blankEvent(date, time) });
  };
  const newNow = (at: DOMRect | null) => openNew(view === 'year' || view === 'month' ? (anchor < today ? today : anchor) : anchor, Math.ceil(nowMin / 15) * 15, at);

  const editVisit = (a: UnifiedAppointment, at: DOMRect | null) => {
    setSelected(null);
    setFormError(null);
    setDraft({
      at,
      tab: 'visit',
      event: blankEvent(a.appointmentDate, a.scheduledTime),
      visit: {
        appointmentId: a.id,
        patientId: a.patientId,
        query: '',
        fullName: a.patientName,
        phone: a.patientPhone,
        date: a.appointmentDate,
        time: a.scheduledTime,
        duration: appointmentMinutes(a, schedule),
        practitioner: a.practitioner ?? '',
        visitKind: a.visitKind,
        notes: a.notes ?? '',
        priority: a.priority ? { channel: a.priority.channel, note: a.priority.note ?? '' } : null,
        repeat: null,
      },
    });
  };

  const open = (id: string, at: DOMRect) => {
    if (id.startsWith('busy-')) return;
    if (!id.startsWith('evt:')) return setSelected({ id, at });
    const e = eventById.get(id.slice(4).split('@')[0]);
    if (!e) return;
    setSelected(null);
    setDraft({ at, tab: 'event', visit: blankVisit(e.date, e.start), event: draftOf(e) });
  };

  const bookRepeats = async (appointmentId: string, p: RepeatPlan): Promise<string> => {
    const r = await run(() => props.repeatAppointment({ appointmentId, ...p }));
    if (!r.ok) return explain(r);
    const out = r.result as { booked?: string[]; skipped?: Array<{ date: string; code: string }> } | undefined;
    const skipped = (out?.skipped ?? []).map((s) => `${dayLabel(s.date, isAr, { day: 'numeric', month: 'short' })}: ${BOOKING_REASONS[s.code] ? T(BOOKING_REASONS[s.code][0], BOOKING_REASONS[s.code][1]) : s.code}`);
    return T(`حُجز ${out?.booked?.length ?? 0} موعداً متكرراً.`, `${out?.booked?.length ?? 0} repeat visits booked.`) + (skipped.length ? ` ${T('لم تُحجز', 'Left out')}: ${skipped.join(isAr ? '، ' : ', ')}.` : '');
  };

  const saveVisit = async (d: VisitDraft, accept = false): Promise<void> => {
    setFormError(null);
    if (d.appointmentId) {
      const was = byId.get(d.appointmentId);
      const r = await run(() =>
        props.editAppointment({
          appointmentId: d.appointmentId!,
          date: d.date,
          time: d.time,
          durationMinutes: d.duration,
          practitioner: d.practitioner,
          visitKind: d.visitKind,
          notes: d.notes,
          priority: d.priority ?? (was?.priority ? null : undefined),
          acceptConflicts: accept,
        })
      );
      if (r.code === 'CONFLICT' && Array.isArray(r.conflicts)) return setPending({ conflicts: r.conflicts as Conflict[], retry: () => saveVisit(d, true) });
      setPending(null);
      if (!r.ok) return setFormError(explain(r));
      setDraft(null);
      setFresh(d.appointmentId);
      return say(T('حُفظ الموعد.', 'Appointment saved.'));
    }
    if (!d.fullName.trim() || !d.phone.trim()) return setFormError(T('اختر مريضاً أو أدخل الاسم والهاتف.', 'Choose a patient or enter a name and phone.'));
    if (!accept) {
      const c = await fetch('/api/local-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'check_appointment_conflicts', payload: { date: d.date, time: d.time, durationMinutes: d.duration, practitioner: d.practitioner } }),
      })
        .then((x) => x.json())
        .catch(() => null);
      if (Array.isArray(c?.conflicts) && c.conflicts.length) return setPending({ conflicts: c.conflicts, retry: () => saveVisit(d, true) });
    }
    const r = await run(() =>
      props.registerAndBook({
        patientId: d.patientId,
        fullName: d.fullName.trim(),
        phone: d.phone.trim(),
        appointmentDate: d.date,
        scheduledTime: d.time,
        durationMinutes: d.duration,
        practitioner: d.practitioner || undefined,
        visitKind: d.visitKind,
        notes: d.notes || undefined,
      })
    );
    setPending(null);
    if (!r.ok) return setFormError(explain(r));
    setDraft(null);
    const id = r.appointment?.id;
    let more = '';
    if (id) {
      if (d.priority) {
        const p = await run(() => props.editAppointment({ appointmentId: id, priority: d.priority, acceptConflicts: true }));
        if (!p.ok) more = ` ${T('لم تُحفظ الأولوية', 'The priority was not saved')}: ${explain(p)}`;
      }
      if (d.repeat) more += ` ${await bookRepeats(id, d.repeat)}`;
      setFresh(id);
      // Show the booking if it landed outside what is on screen.
      if (d.date < range.from || d.date > range.to) go(d.date);
    } else if (d.priority || d.repeat) {
      more = ` ${T('بلا اتصال: الأولوية والتكرار لم يُحفظا.', 'Offline: the priority and repeats were not saved.')}`;
    }
    say(T('حُجز الموعد.', 'Appointment booked.') + more, { burst: true });
  };

  const setStatus = async (a: UnifiedAppointment, status: AppointmentQueueStatus) => {
    if (status === 'cancelled' && !window.confirm(T(`إلغاء موعد ${a.patientName}؟`, `Cancel ${a.patientName}'s appointment?`))) return;
    const r = await run(() => props.updateStatus({ appointmentId: a.id, status }));
    say(r.ok ? T('حُدّثت الحالة.', 'Status updated.') : explain(r), { bad: !r.ok });
    if (r.ok) setSelected(null);
  };

  /* ------------------------------ the screen ------------------------------ */

  const levels: View[] = ['year', 'month', phone ? 'three' : 'week', 'day'];
  const level = levels.indexOf(view);
  const setView = (v: View) => crossFade(() => setChosen(v));
  const title =
    view === 'year'
      ? anchor.slice(0, 4)
      : view === 'day'
        ? dayLabel(anchor, isAr, phone ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })
        : view === 'agenda'
          ? `${dayLabel(range.from, isAr, { day: 'numeric', month: 'short' })} – ${dayLabel(range.to, isAr, { day: 'numeric', month: 'short' })}`
          : dayLabel(view === 'week' ? range.days[3] : anchor, isAr, { month: 'long', year: 'numeric' });
  const Prev = isAr ? ChevronRight : ChevronLeft;
  const Next = isAr ? ChevronLeft : ChevronRight;
  const toggle = <V,>(set: React.Dispatch<React.SetStateAction<Set<V>>>, v: V) =>
    set((prev) => {
      const n = new Set(prev);
      if (n.has(v)) n.delete(v);
      else n.add(v);
      return n;
    });
  const visit = selected ? byId.get(selected.id) ?? null : null;
  const loading = showMine && personal.loading;

  const layer = (c: BoardCategory, count = true) => (
    <label key={c} className="cal-layer-row">
      <input type="checkbox" checked={!hiddenCategory.has(c)} onChange={() => toggle(setHiddenCategory, c)} />
      <span className="cal-swatch" style={{ background: `var(--cat-${c}-mark)` }} />
      <span className="min-w-0 flex-1 truncate">{T(CATEGORY_NAMES[c].ar, CATEGORY_NAMES[c].en)}</span>
      {count && view !== 'year' && <span className="text-[var(--text-faint)]">{categoryCounts.get(c) ?? 0}</span>}
    </label>
  );
  const section = (name: string, body: React.ReactNode, isOpen = true) => (
    <details open={isOpen} className="cal-section">
      <summary>
        {name}
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </summary>
      <div className="space-y-1 pb-1 pt-1.5">{body}</div>
    </details>
  );

  const panel = (
    <div className="cal-panel">
      {showVisits && practitioners.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={T('الأطباء', 'Doctors')}>
          <button type="button" className="cal-avatar is-text" aria-pressed={!doctor} onClick={() => setDoctor('')}>{T('الكل', 'All')}</button>
          {practitioners.map((p) => (
            <button key={p} type="button" className="cal-avatar" aria-pressed={doctor === p} title={p} aria-label={p} onClick={() => setDoctor(doctor === p ? '' : p)}>
              {initialsOf(p)}
            </button>
          ))}
        </div>
      )}
      <MiniMonth
        isAr={isAr}
        month={miniMonth}
        today={today}
        weekStart={weekStart}
        counts={dayCounts}
        visible={view === 'year' || view === 'month' ? undefined : range}
        onMonth={setMiniMonth}
        onDay={(d) => {
          go(d, view === 'year' || view === 'month' ? 'day' : undefined);
          setSheet(false);
        }}
      />
      {showVisits &&
        section(
          queueDay === today ? T('ترتيب المعاينة اليوم', 'Seen next today') : T(`ترتيب ${dayLabel(queueDay, isAr, { weekday: 'long', day: 'numeric' })}`, `Order on ${dayLabel(queueDay, isAr, { weekday: 'long', day: 'numeric' })}`),
          <div className="max-h-64 overflow-y-auto pe-1">
            <CallingOrder isAr={isAr} items={queueItems} working={working} onOrder={canManage ? (ids) => void reorder(ids) : undefined} onOpen={open} />
          </div>
        )}
      {section(
        T('الفئات', 'Categories'),
        <>
          {showVisits && VISIT_CATEGORIES.map((c) => layer(c))}
          {showMine && layer('mine')}
          {showMine && personal.google.connected && layer('google')}
          {showVisits && (
            <label className="cal-layer-row">
              <input type="checkbox" checked={showBusy} onChange={(e) => setShowBusy(e.target.checked)} />
              <span className="cal-swatch is-busy" />
              <span className="flex-1">{T('الطبيب غير متاح', 'Doctor unavailable')}</span>
            </label>
          )}
        </>
      )}
      {showVisits &&
        section(
          T('الحالات', 'Statuses'),
          STATUSES.map((s) => (
            <label key={s} className="cal-layer-row">
              <input type="checkbox" checked={!hiddenStatus.has(s)} onChange={() => toggle(setHiddenStatus, s)} />
              <span className="cal-dot" data-tone={STATUS_STYLE[s].tone} />
              <span className="flex-1">{T(STATUS_STYLE[s].ar, STATUS_STYLE[s].en)}</span>
            </label>
          )),
          false
        )}
      {section(
        T('الإعدادات', 'Settings'),
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--text-soft)]">{T('خطوة السحب (دقائق)', 'Drag step (minutes)')}</p>
            <Choice label={T('خطوة السحب', 'Drag step')} value={String(snap)} options={[['5', '5'], ['10', '10'], ['15', '15']]} onChange={(v) => setSnap(Number(v))} />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--text-soft)]">{T('بداية الأسبوع', 'Week starts on')}</p>
            <Choice label={T('بداية الأسبوع', 'Week starts on')} value={String(weekStart)} options={[['6', T('السبت', 'Sat')], ['0', T('الأحد', 'Sun')], ['1', T('الاثنين', 'Mon')]]} onChange={(v) => setWeekStart(Number(v))} />
          </div>
          {canPersonal && (
            <button type="button" onClick={() => setGoogleOpen(true)} className="logos-btn-secondary inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold">
              <Settings2 className="h-4 w-4" />
              {T('تقويم Google', 'Google Calendar')}
            </button>
          )}
        </div>,
        false
      )}
    </div>
  );

  return (
    <div className={`cal ${phone ? 'is-phone' : ''}`} style={vars} data-testid="clinic-calendar" data-view={view}>
      {!wide && !phone && <aside className="logos-card cal-side">{panel}</aside>}

      <section className="logos-card cal-main" aria-label={T('التقويم', 'Calendar')}>
        <header className="cal-bar">
          <button
            type="button"
            className="cal-icon"
            onClick={() => (phone ? setSheet(true) : crossFade(() => setWide(!wide)))}
            aria-label={phone ? T('التقاويم والفئات', 'Calendars and categories') : wide ? T('إظهار اللوحة الجانبية', 'Show side panel') : T('توسيع التقويم', 'Expand calendar')}
            title={phone ? undefined : wide ? T('إظهار اللوحة الجانبية', 'Show side panel') : T('توسيع التقويم', 'Expand calendar')}
            aria-expanded={phone ? sheet : !wide}
          >
            <PanelLeft className="h-5 w-5 rtl:-scale-x-100" />
          </button>
          <h2 className="cal-title">{title}</h2>
          <div className="cal-turn">
            <button type="button" className="cal-icon" onClick={() => go(turned(-1))} aria-label={T('السابق', 'Previous')}><Prev className="h-5 w-5" /></button>
            <button type="button" className="logos-btn-secondary px-3.5 py-1.5 text-sm font-semibold" onClick={() => go(today)}>{T('اليوم', 'Today')}</button>
            <button type="button" className="cal-icon" onClick={() => go(turned(1))} aria-label={T('التالي', 'Next')}><Next className="h-5 w-5" /></button>
          </div>

          <div className="cal-bar__end">
            {canPersonal && canManage && (
              <PillNav as="div" orientation="horizontal" className="cal-seg" role="group" aria-label={T('أي تقويم', 'Which calendar')}>
                {([['clinic', 'العيادة', 'Clinic'], ['mine', 'تقويمي', 'Mine'], ['both', 'الاثنان', 'Both']] as Array<[CalendarScope, string, string]>).map(([s, ar, en]) => (
                  <button key={s} type="button" data-nav-row data-active={scope === s ? 'true' : 'false'} aria-pressed={scope === s} onClick={() => props.onScope(s)} data-testid={`calendar-scope-${s}`}>
                    {T(ar, en)}
                  </button>
                ))}
              </PillNav>
            )}
            <div className="cal-zoom">
              <button type="button" className="cal-icon" disabled={level <= 0} onClick={() => setView(levels[level - 1])} aria-label={T('تصغير: فترة أطول', 'Zoom out: longer period')}><Minus className="h-4 w-4" /></button>
              <PillNav as="div" orientation="horizontal" className="cal-seg" role="group" aria-label={T('مستوى العرض', 'View')}>
                {levels.map((v) => (
                  <button key={v} type="button" data-nav-row data-active={view === v ? 'true' : 'false'} aria-pressed={view === v} onClick={() => setView(v)} data-testid={`calendar-view-${v}`}>
                    {T(VIEW_NAMES[v][0], VIEW_NAMES[v][1])}
                  </button>
                ))}
              </PillNav>
              <button type="button" className="cal-icon" disabled={level === levels.length - 1} onClick={() => setView(level < 0 ? 'day' : levels[level + 1])} aria-label={T('تكبير: فترة أقصر', 'Zoom in: shorter period')}><Plus className="h-4 w-4" /></button>
            </div>
            <button type="button" className="cal-icon" aria-pressed={view === 'agenda'} onClick={() => setView(view === 'agenda' ? (phone ? 'day' : 'week') : 'agenda')} aria-label={T('عرض كقائمة', 'Show as a list')} title={T('قائمة', 'List')}><List className="h-5 w-5" /></button>
            <button type="button" className="cal-icon" aria-pressed={shield} onClick={() => { setToast(null); setShield(!shield); }} aria-label={T('درع الخصوصية: إخفاء الأسماء', 'Privacy shield: hide names')} title={T('درع الخصوصية', 'Privacy shield')} data-testid="privacy-shield">
              {shield ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
            {(canManage || canPersonal) && (
              <button type="button" onClick={(e) => newNow(e.currentTarget.getBoundingClientRect())} className="logos-btn-primary cal-new inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold" data-testid="calendar-new">
                <CalendarPlus className="h-4 w-4" />
                <span className="max-md:sr-only">{scope === 'mine' ? T('حدث جديد', 'New event') : T('موعد جديد', 'New appointment')}</span>
              </button>
            )}
          </div>
        </header>

        {phone && (view === 'day' || view === 'three') && (
          <div className="cal-strip" role="group" aria-label={T('أيام الأسبوع', 'Days of the week')}>
            {viewRange('week', anchor, weekStart).days.map((d) => (
              <button key={d} type="button" onClick={() => go(d)} className={`${d === today ? 'is-today' : ''} ${range.days.includes(d) ? 'is-band' : ''}`} aria-pressed={range.days.includes(d)}>
                <span>{dayLabel(d, isAr, { weekday: 'narrow' })}</span>
                <b>{Number(d.slice(8))}</b>
                <i data-on={(dayCounts.get(d) ?? 0) > 0} />
              </button>
            ))}
          </div>
        )}
        {showMine && personal.error && <p role="alert" className="mx-4 mb-2 text-sm font-semibold text-[var(--status-critical)]">{personal.error}</p>}

        {loading ? (
          <div className="cal-skeleton" aria-busy="true" aria-label={T('جاري التحميل…', 'Loading…')}>
            {Array.from({ length: 12 }, (_, i) => <span key={i} />)}
          </div>
        ) : view === 'year' ? (
          <BoardYear isAr={isAr} year={anchor.slice(0, 4)} today={today} weekStart={weekStart} counts={dayCounts} onDay={(d) => go(d, 'day')} onMonth={(m) => go(`${m}-01`, 'month')} />
        ) : view === 'month' ? (
          <BoardMonth
            isAr={isAr}
            days={range.days}
            month={anchor.slice(0, 7)}
            today={today}
            items={items}
            onDay={(d) => go(d, 'day')}
            onOpen={open}
            onChange={(id, date) => {
              const i = items.find((x) => x.id === id);
              if (i) change(id, { date, startMin: i.startMin, endMin: i.endMin });
            }}
            problem={(i, date) => problem(i, { date, startMin: i.startMin, endMin: i.endMin })}
          />
        ) : view === 'agenda' ? (
          <BoardAgenda isAr={isAr} days={range.days} items={items} today={today} onOpen={open} empty={T('لا شيء في هذه الفترة.', 'Nothing in this period.')} />
        ) : (
          <BoardGrid
            isAr={isAr}
            days={range.days}
            items={items}
            hours={hours}
            closed={closed}
            today={today}
            nowMin={nowMin}
            snap={snap}
            hourPx={view === 'day' ? 104 : 88}
            zone={zoneLabel(-new Date().getTimezoneOffset())}
            selectedId={selected?.id}
            onSlot={canManage || canPersonal ? openNew : undefined}
            onOpen={open}
            onChange={change}
            problem={problem}
            onPage={(dir) => setAnchor(turned(dir))}
            onDay={(d) => go(d, 'day')}
          />
        )}
      </section>

      {phone &&
        sheet &&
        createPortal(
          <div className="glass-backdrop cal-drawer" dir={isAr ? 'rtl' : 'ltr'} style={vars} onClick={(e) => e.target === e.currentTarget && setSheet(false)}>
            <div className="glass-island" role="dialog" aria-modal="true" aria-label={T('التقاويم والفئات', 'Calendars and categories')} data-board-dialog>
              <div className="mb-2 flex justify-end">
                <button type="button" className="cal-icon" onClick={() => setSheet(false)} aria-label={T('إغلاق', 'Close')}><X className="h-5 w-5" /></button>
              </div>
              {panel}
            </div>
          </div>,
          document.body
        )}

      {visit && selected && (
        <BoardPopover isAr={isAr} vars={vars} anchor={selected.at} title={shield ? shieldedName(visit.patientName) : visit.patientName} onClose={() => setSelected(null)}>
          <VisitDetails
            key={`${visit.id}:${visit.updatedAt}`}
            isAr={isAr}
            visit={visit}
            hidden={shield}
            minutes={appointmentMinutes(visit, schedule)}
            place={placeOf.get(visit.id)}
            line={clinicalLine(visit, history)}
            parentDate={parentVisit(visit, history)?.date}
            seriesCount={visit.seriesId ? appointments.filter((a) => a.seriesId === visit.seriesId).length : 0}
            canManage={canManage}
            working={working}
            onEdit={() => editVisit(visit, selected.at)}
            onConfirm={(on) => void run(() => props.editAppointment({ appointmentId: visit.id, confirmed: on, acceptConflicts: true })).then((r) => say(r.ok ? T('حُفظ.', 'Saved.') : explain(r), { bad: !r.ok }))}
            onStatus={(s) => void setStatus(visit, s)}
            onPriority={(p) => void run(() => props.editAppointment({ appointmentId: visit.id, priority: p, acceptConflicts: true })).then((r) => say(r.ok ? T('حُفظت الأولوية.', 'Priority saved.') : explain(r), { bad: !r.ok }))}
            onRepeat={(p) => void bookRepeats(visit.id, p).then((text) => say(text))}
            onFollowUp={() =>
              openNew(addDays(visit.appointmentDate < today ? today : visit.appointmentDate, 7), timeToMin(visit.scheduledTime), selected.at, {
                patientId: visit.patientId,
                fullName: visit.patientName,
                phone: visit.patientPhone,
                practitioner: visit.practitioner ?? '',
                visitKind: 'follow_up',
              })
            }
          />
        </BoardPopover>
      )}

      {draft && (
        <BoardPopover
          isAr={isAr}
          vars={vars}
          anchor={draft.at}
          width={440}
          title={draft.tab === 'visit' ? (draft.visit.appointmentId ? T('تعديل الموعد', 'Edit appointment') : T('موعد جديد', 'New appointment')) : draft.event.id ? T('تعديل الحدث', 'Edit event') : T('حدث جديد', 'New event')}
          onClose={() => setDraft(null)}
        >
          {canManage && canPersonal && !draft.visit.appointmentId && !draft.event.id && !draft.visit.patientId && (
            <PillNav as="div" orientation="horizontal" className="cal-seg is-full" role="group" aria-label={T('ماذا تضيف', 'What to add')}>
              {(['visit', 'event'] as const).map((t) => (
                <button key={t} type="button" data-nav-row data-active={draft.tab === t ? 'true' : 'false'} aria-pressed={draft.tab === t} onClick={() => setDraft({ ...draft, tab: t })}>
                  {t === 'visit' ? T('زيارة مريض', 'Patient visit') : T('وقتي الخاص', 'My time')}
                </button>
              ))}
            </PillNav>
          )}
          {draft.tab === 'visit' ? (
            <VisitForm isAr={isAr} draft={draft.visit} patients={patients} practitioners={practitioners} working={working} error={formError} onChange={(v) => setDraft({ ...draft, visit: v })} onCancel={() => setDraft(null)} onSave={() => void saveVisit(draft.visit)} />
          ) : (
            <EventForm
              isAr={isAr}
              draft={draft.event}
              working={personal.working}
              onChange={(v) => setDraft({ ...draft, event: v })}
              onCancel={() => setDraft(null)}
              onSave={() => void personal.save(draft.event).then((ok) => ok && setDraft(null))}
              onDelete={() => void personal.remove(draft.event).then((ok) => ok && setDraft(null))}
            />
          )}
        </BoardPopover>
      )}

      {googleOpen && (
        <BoardDialog isAr={isAr} vars={vars} title={T('تقويم Google', 'Google Calendar')} onClose={() => setGoogleOpen(false)}>
          <GooglePanel isAr={isAr} cal={personal} />
        </BoardDialog>
      )}

      {ask && (
        <BoardDialog
          isAr={isAr}
          vars={vars}
          title={T('هذا موعد متكرر. ما الذي يتغيّر؟', 'This visit repeats. What should change?')}
          testId="series-scope"
          onClose={() => {
            clearMoved(ask.visit.id);
            setAsk(null);
          }}
        >
          <div className="grid gap-2">
            {([['one', 'هذا الموعد فقط', 'Only this one'], ['following', 'هذا وما بعده', 'This and following'], ['all', 'كل السلسلة', 'All visits in the series']] as Array<[SeriesScope, string, string]>).map(([s, ar, en]) => (
              <button
                key={s}
                type="button"
                className="logos-btn-secondary px-4 py-2.5 text-start text-sm font-semibold"
                onClick={() => {
                  const { visit: a, to } = ask;
                  setAsk(null);
                  void applyMove(a, to, s);
                }}
              >
                {T(ar, en)}
              </button>
            ))}
          </div>
        </BoardDialog>
      )}

      {pending && (
        <BoardDialog
          isAr={isAr}
          vars={vars}
          testId="calendar-conflicts"
          title={
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[var(--status-alert)]" />
              {T('هذا الوقت يتعارض مع:', 'This time clashes with:')}
            </span>
          }
          onClose={() => {
            pending.cancel?.();
            setPending(null);
          }}
        >
          <ul className="list-disc space-y-1 ps-5 text-sm text-[var(--text-strong)]">
            {pending.conflicts.map((c, i) => (
              <li key={i}>{describe(c)}</li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className="logos-btn-primary px-4 py-2 text-sm font-semibold"
              onClick={() => {
                pending.cancel?.();
                setPending(null);
              }}
            >
              {T('اختيار وقت آخر', 'Pick another time')}
            </button>
            <button type="button" disabled={working} onClick={() => void pending.retry()} className="logos-btn-secondary px-4 py-2 text-sm font-semibold">
              {T('الحجز رغم التعارض', 'Book anyway')}
            </button>
          </div>
        </BoardDialog>
      )}

      {toast &&
        createPortal(
          <div className="cal-toast glass-island" dir={isAr ? 'rtl' : 'ltr'} role={toast.bad ? 'alert' : 'status'} data-testid="calendar-toast">
            {toast.burst ? (
              <span className="cal-burst" aria-hidden="true">
                <Check className="h-4 w-4" strokeWidth={3} />
                {Array.from({ length: 8 }, (_, i) => <i key={i} style={{ '--turn': `${i * 45}deg` } as React.CSSProperties} />)}
              </span>
            ) : (
              toast.bad && <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-alert)]" aria-hidden="true" />
            )}
            <span className="min-w-0">{toast.text}</span>
            {toast.undo && (
              <button type="button" onClick={() => { const u = toast.undo!; setToast(null); u(); }} className="cal-toast__act">{T('تراجع', 'Undo')}</button>
            )}
            {toast.tell && (
              <button type="button" onClick={() => { const t = toast.tell!; setToast(null); t(); }} className="cal-toast__act">{T('إبلاغ المريض', 'Tell the patient')}</button>
            )}
            <button type="button" className="cal-icon" onClick={() => setToast(null)} aria-label={T('إغلاق', 'Close')}><X className="h-4 w-4" /></button>
          </div>,
          document.body
        )}
    </div>
  );
}
