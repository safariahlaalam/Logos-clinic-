'use client';

// Patient recall: today's call list (follow-ups due, chronic check-ups, lapsed
// patients), the outcome of each call, follow-up dates, the clinic's recall
// rules, and patients who asked not to be contacted.

import React, { useMemo, useState } from 'react';
import { BellRing, CalendarClock, MessageCircle, Phone, Plus, Settings2, Trash2, UserX, X } from 'lucide-react';
import { EmptyState, PageHeader, SegmentedTabs, StatCard, StatGrid, StatusPill } from '@/components/ui/primitives';
import {
  DEFAULT_RULES,
  addDaysIso,
  emptyRecall,
  recallMessage,
  recallWorkList,
  type ClinicRecall,
  type RecallItem,
  type RecallKind,
  type RecallOutcome,
} from '@/lib/retention/recall';
import { formatIraqiWhatsAppPhone } from '@/lib/queueDelay';
import { AiMessageComposer } from '@/components/ai/AiMessageComposer';
import type { UnifiedAppointment, UnifiedPatient } from '@/types/clinic-platform';

type Result = { ok: boolean; error?: string; code?: string };
type Tab = 'list' | 'followups' | 'opted' | 'settings';

export interface RecallPanelProps {
  isAr: boolean;
  today: string;
  clinicName: string;
  recall?: ClinicRecall;
  patients: UnifiedPatient[];
  appointments: UnifiedAppointment[];
  /** manage_appointments: make calls and record outcomes. */
  canCall: boolean;
  /** manage_users_permissions: edit the recall rules. */
  canEditRules: boolean;
  /** manage_whatsapp: send a recall message. */
  canWhatsApp: boolean;
  /** read_clinical_records: show matched conditions and follow-up notes. */
  canSeeClinical: boolean;
  /** Offer AI-drafted messages (clinic switch on). */
  aiDrafts?: boolean;
  setRules: (p: { chronic: Array<{ id: string; condition: string; intervalDays: number }>; lapsedDays: number; followUpLeadDays: number; snoozeDays: number }) => Promise<Result>;
  setFollowUp: (p: { patientId: string; dueDate: string | null; note?: string }) => Promise<Result>;
  recordContact: (p: { id: string; patientId: string; recallKey: string; outcome: string; channel: 'phone' | 'whatsapp'; note?: string; date: string }) => Promise<Result>;
  allowContact: (patientId: string) => Promise<Result>;
  sendWhatsApp: (p: {
    patientId: string;
    patientName: string;
    patientPhone: string;
    appointmentDate: string;
    appointmentTime: string;
    trigger: 'manual_individual';
    customMessage: string;
    language: 'ar' | 'en';
    reason: string;
    purpose: 'recall';
  }) => Promise<{ ok?: boolean; error?: string; record?: { status?: string; deliveryMode?: string } }>;
}

const uid = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const KIND_LABEL: Record<RecallKind, [string, string]> = {
  follow_up: ['موعد مراجعة', 'Follow-up due'],
  chronic: ['متابعة مرض مزمن', 'Chronic check-up'],
  lapsed: ['انقطع عن الزيارة', 'Lapsed patient'],
};
const OUTCOME_LABEL: Record<RecallOutcome, [string, string]> = {
  no_answer: ['لم يرد', 'No answer'],
  spoke: ['تم التواصل (سيعاود الاتصال)', 'Spoke (will call back)'],
  booked: ['حجز موعداً', 'Booked'],
  declined: ['لا يرغب الآن', 'Declined'],
  opted_out: ['لا يريد التواصل', 'Do not contact'],
};

function errorText(r: Result, isAr: boolean): string {
  if (r.code === 'FORBIDDEN') return isAr ? 'ليست لديك صلاحية لهذا الإجراء.' : 'You do not have permission for this.';
  if (r.code === 'NOT_FOUND') return isAr ? 'لم يُعثر على المريض.' : 'Patient not found.';
  if (r.error === 'Offline') return isAr ? 'لا يوجد اتصال بالخادم. لم يتغير شيء.' : 'No connection to the server. Nothing was changed.';
  return (isAr ? 'تعذر الحفظ: ' : 'Could not save: ') + (r.error ?? '');
}

function dueText(item: RecallItem, isAr: boolean): string {
  const d = item.overdueDays;
  if (d < 0) return isAr ? `بعد ${-d} يوم` : `in ${-d} day${d === -1 ? '' : 's'}`;
  if (d === 0) return isAr ? 'اليوم' : 'today';
  return isAr ? `متأخر ${d} يوم` : `${d} day${d === 1 ? '' : 's'} overdue`;
}

export function RecallPanel(props: RecallPanelProps) {
  const { isAr, today, patients, appointments, canCall, canEditRules, canWhatsApp, canSeeClinical } = props;
  const recall = props.recall ?? emptyRecall();
  const [tab, setTab] = useState<Tab>('list');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string; link?: string; onOpen?: () => void } | null>(null);

  const byId = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
  const list = useMemo(() => recallWorkList(recall, patients, appointments, today), [recall, patients, appointments, today]);
  const counts = useMemo(() => {
    const c = { follow_up: 0, chronic: 0, lapsed: 0 };
    for (const i of list) c[i.kind] += 1;
    return c;
  }, [list]);
  const contactedToday = recall.contacts.filter((c) => c.date === today).length;

  const run = async (key: string, fn: () => Promise<Result>, ok: string) => {
    setBusy(key);
    setMessage(null);
    const r = await fn();
    setBusy(null);
    setMessage(r.ok ? { tone: 'good', text: ok } : { tone: 'bad', text: errorText(r, isAr) });
    return r.ok;
  };

  const record = (item: RecallItem, outcome: RecallOutcome) =>
    run(
      `${item.key}:${outcome}`,
      () => props.recordContact({ id: uid('rc'), patientId: item.patientId, recallKey: item.key, outcome, channel: 'phone', date: today }),
      isAr ? `سُجّل: ${OUTCOME_LABEL[outcome][0]}` : `Recorded: ${OUTCOME_LABEL[outcome][1]}`
    );

  const whatsapp = async (item: RecallItem, patient: UnifiedPatient) => {
    const lang = patient.preferredLanguage === 'en' ? 'en' : 'ar';
    const text = recallMessage(item.kind, patient.fullName, lang, props.clinicName);
    setBusy(`${item.key}:wa`);
    setMessage(null);
    const r = await props.sendWhatsApp({
      patientId: patient.id,
      patientName: patient.fullName,
      patientPhone: patient.phone,
      appointmentDate: today,
      appointmentTime: '09:00',
      trigger: 'manual_individual',
      customMessage: text,
      language: lang,
      reason: 'recall',
      purpose: 'recall',
    });
    const status = r.record?.status;
    const attempt = () =>
      props.recordContact({ id: uid('rc'), patientId: patient.id, recallKey: item.key, outcome: 'no_answer', channel: 'whatsapp', note: 'message', date: today });
    // Automatic sending not set up: the engine logs a manual fallback, and staff send it from their own WhatsApp.
    if (r.record?.deliveryMode === 'fallback_manual' && status !== 'skipped_no_consent') {
      setBusy(null);
      const phone = formatIraqiWhatsAppPhone(patient.phone);
      setMessage(
        phone
          ? {
              tone: 'good',
              text: isAr ? 'الإرسال التلقائي غير مفعّل. افتح واتساب لإرسال الرسالة بنفسك (تُسجّل كمحاولة عند الفتح):' : 'Automatic sending is off. Open WhatsApp to send it yourself (recorded as an attempt when opened):',
              link: `https://wa.me/${phone}?text=${encodeURIComponent(text)}`,
              onOpen: () => void attempt(),
            }
          : { tone: 'bad', text: isAr ? 'رقم الهاتف غير صالح لواتساب.' : 'The phone number is not valid for WhatsApp.' }
      );
      return;
    }
    if (!r.ok || status === 'failed' || status === 'skipped_no_consent') {
      setBusy(null);
      setMessage({
        tone: 'bad',
        text:
          status === 'skipped_no_consent'
            ? isAr ? 'المريض لم يوافق على رسائل واتساب. لم تُرسل الرسالة.' : 'The patient has not agreed to WhatsApp messages. Nothing was sent.'
            : isAr ? 'تعذر إرسال الرسالة.' : 'The message could not be sent.',
      });
      return;
    }
    // The message counts as an attempt; the row comes back after the snooze if there is no reply.
    await attempt();
    setBusy(null);
    setMessage({ tone: 'good', text: isAr ? 'أُرسلت الرسالة.' : 'Message sent.' });
  };

  const tabs = [
    { id: 'list' as const, label: isAr ? 'قائمة اليوم' : "Today's list", icon: Phone, badge: list.length },
    { id: 'followups' as const, label: isAr ? 'مواعيد المراجعة' : 'Follow-ups', icon: CalendarClock, badge: recall.followUps.length },
    { id: 'opted' as const, label: isAr ? 'لا يريدون التواصل' : 'Do not contact', icon: UserX, badge: recall.optedOut.length },
    ...(canEditRules ? [{ id: 'settings' as const, label: isAr ? 'القواعد' : 'Rules', icon: Settings2 }] : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={BellRing}
        title={isAr ? 'استدعاء المرضى' : 'Patient recall'}
        subtitle={
          isAr
            ? 'من يجب التواصل معه اليوم: مواعيد مراجعة مستحقة، ومتابعة الأمراض المزمنة، ومرضى انقطعوا عن الزيارة. من لديه حجز قادم لا يظهر هنا.'
            : 'Who to contact today: follow-ups due, chronic check-ups, and patients who stopped coming. Patients with an upcoming booking are not listed.'
        }
      />

      <StatGrid cols={4}>
        <StatCard label={isAr ? 'مواعيد مراجعة' : 'Follow-ups due'} value={counts.follow_up} icon={CalendarClock} />
        <StatCard label={isAr ? 'أمراض مزمنة' : 'Chronic check-ups'} value={counts.chronic} icon={BellRing} />
        <StatCard label={isAr ? 'منقطعون' : 'Lapsed'} value={counts.lapsed} icon={UserX} />
        <StatCard label={isAr ? 'تواصل اليوم' : 'Contacted today'} value={contactedToday} icon={Phone} />
      </StatGrid>

      <SegmentedTabs items={tabs} value={tab} onChange={setTab} ariaLabel={isAr ? 'أقسام الاستدعاء' : 'Recall sections'} />

      {message && (
        <div
          role="status"
          className={`logos-card flex flex-wrap items-center justify-between gap-2 p-3 text-xs font-bold ${
            message.tone === 'good' ? 'text-[var(--alert-success-text,var(--clinic-ink))]' : 'text-[var(--alert-critical-text,var(--clinic-ink))]'
          }`}
        >
          <span>
            {message.text}{' '}
            {message.link && (
              <a
                href={message.link}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
                onClick={() => {
                  message.onOpen?.();
                  setMessage(null);
                }}
              >
                {isAr ? 'فتح واتساب' : 'Open WhatsApp'}
              </a>
            )}
          </span>
          <button type="button" onClick={() => setMessage(null)} aria-label={isAr ? 'إغلاق' : 'Close'}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {tab === 'list' &&
        (list.length === 0 ? (
          <EmptyState
            icon={BellRing}
            title={isAr ? 'لا أحد في قائمة اليوم' : 'Nobody to contact today'}
            hint={
              recall.rules.chronic.length === 0 && recall.followUps.length === 0
                ? isAr ? 'حدّد مواعيد المراجعة للمرضى، وأضف قواعد الأمراض المزمنة من تبويب القواعد.' : 'Set follow-up dates for patients, and add chronic-condition rules in the Rules tab.'
                : undefined
            }
          />
        ) : (
          <div className="space-y-2">
            {list.map((item) => {
              const p = byId.get(item.patientId);
              if (!p) return null;
              const last = item.lastContact;
              return (
                <div key={item.key} className="logos-card space-y-2 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-[var(--clinic-ink)]">
                        {p.fullName} <span className="text-[11px] font-bold text-[var(--clinic-muted)]" dir="ltr">{p.patientCode}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--clinic-secondary)]" dir="ltr">
                        {p.phone}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusPill tone={item.kind === 'follow_up' ? 'info' : item.kind === 'chronic' ? 'warning' : 'neutral'}>
                        {KIND_LABEL[item.kind][isAr ? 0 : 1]}
                      </StatusPill>
                      <StatusPill tone={item.overdueDays > 30 ? 'bad' : 'neutral'}>{dueText(item, isAr)}</StatusPill>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--clinic-secondary)]">
                    <span>
                      {isAr ? 'آخر زيارة: ' : 'Last visit: '}
                      <span dir="ltr">{item.lastVisit ?? (isAr ? 'لا توجد' : 'none')}</span>
                    </span>
                    {canSeeClinical && item.condition && (
                      <span>
                        {isAr ? `الحالة: ${item.condition} (كل ${item.intervalDays} يوم)` : `Condition: ${item.condition} (every ${item.intervalDays} days)`}
                      </span>
                    )}
                    {canSeeClinical && item.followUpNote && <span>{(isAr ? 'ملاحظة الطبيب: ' : "Doctor's note: ") + item.followUpNote}</span>}
                    {last && (
                      <span>
                        {isAr ? 'آخر محاولة: ' : 'Last attempt: '}
                        <span dir="ltr">{last.date}</span> ·{' '}
                        {last.channel === 'whatsapp' && last.note === 'message'
                          ? isAr ? 'رسالة واتساب' : 'WhatsApp message'
                          : OUTCOME_LABEL[last.outcome][isAr ? 0 : 1]}{' '}
                        ({isAr ? `${item.attempts} محاولة` : `${item.attempts} attempt${item.attempts === 1 ? '' : 's'}`})
                      </span>
                    )}
                  </div>
                  {canCall && (
                    <div className="flex flex-wrap gap-1.5">
                      {(['no_answer', 'spoke', 'booked', 'declined', 'opted_out'] as RecallOutcome[]).map((o) => (
                        <button
                          key={o}
                          type="button"
                          disabled={busy !== null}
                          onClick={() => record(item, o)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                            o === 'booked'
                              ? 'logos-btn-primary border-transparent'
                              : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]'
                          }`}
                        >
                          {OUTCOME_LABEL[o][isAr ? 0 : 1]}
                        </button>
                      ))}
                      {canWhatsApp && p.whatsappConsent && props.aiDrafts && (
                        <AiMessageComposer
                          isAr={isAr}
                          patientId={p.id}
                          purpose={item.kind === 'follow_up' ? 'follow_up' : 'recall'}
                          canSend={canWhatsApp}
                          onSent={() =>
                            void props.recordContact({ id: uid('rc'), patientId: p.id, recallKey: item.key, outcome: 'no_answer', channel: 'whatsapp', note: 'AI-drafted message', date: today })
                          }
                        />
                      )}
                      {canWhatsApp && p.whatsappConsent && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => whatsapp(item, p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--clinic-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          {isAr ? 'رسالة واتساب' : 'WhatsApp message'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {tab === 'followups' && (
        <FollowUps isAr={isAr} today={today} recall={recall} patients={patients} canSeeClinical={canSeeClinical} busy={busy} run={run} setFollowUp={props.setFollowUp} />
      )}

      {tab === 'opted' &&
        (recall.optedOut.length === 0 ? (
          <EmptyState icon={UserX} title={isAr ? 'لا يوجد مرضى طلبوا عدم التواصل' : 'No patients asked not to be contacted'} />
        ) : (
          <div className="logos-card divide-y divide-[var(--clinic-border)]">
            {recall.optedOut.map((id) => {
              const p = byId.get(id);
              return (
                <div key={id} className="flex items-center justify-between gap-2 p-3 text-xs">
                  <span className="font-bold text-[var(--clinic-ink)]">{p?.fullName ?? id}</span>
                  {canCall && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => run(`allow:${id}`, () => props.allowContact(id), isAr ? 'يمكن التواصل معه مجدداً.' : 'Recall can contact this patient again.')}
                      className="rounded-lg border border-[var(--clinic-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
                    >
                      {isAr ? 'السماح بالتواصل مجدداً' : 'Allow contact again'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {tab === 'settings' && canEditRules && <RulesEditor isAr={isAr} recall={recall} busy={busy} run={run} setRules={props.setRules} />}
    </div>
  );
}

/* ------------------------------ follow-ups ------------------------------ */

function FollowUps(props: {
  isAr: boolean;
  today: string;
  recall: ClinicRecall;
  patients: UnifiedPatient[];
  canSeeClinical: boolean;
  busy: string | null;
  run: (key: string, fn: () => Promise<Result>, ok: string) => Promise<boolean>;
  setFollowUp: RecallPanelProps['setFollowUp'];
}) {
  const { isAr, today, recall, patients, busy, run } = props;
  const [query, setQuery] = useState('');
  const [patientId, setPatientId] = useState('');
  const [date, setDate] = useState(addDaysIso(today, 30));
  const [note, setNote] = useState('');
  const byId = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return patients.filter((p) => p.fullName.toLowerCase().includes(q) || p.phone.includes(q) || p.patientCode.toLowerCase().includes(q)).slice(0, 6);
  }, [patients, query]);
  const sorted = [...recall.followUps].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const save = async () => {
    const ok = await run('fu:new', () => props.setFollowUp({ patientId, dueDate: date, note: note.trim() || undefined }), isAr ? 'حُفظ موعد المراجعة.' : 'Follow-up saved.');
    if (ok) {
      setPatientId('');
      setQuery('');
      setNote('');
    }
  };

  return (
    <div className="space-y-3">
      <div className="logos-card space-y-2 p-3">
        <div className="text-xs font-black text-[var(--clinic-ink)]">{isAr ? 'تحديد موعد مراجعة' : 'Set a follow-up'}</div>
        {patientId ? (
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--clinic-ink)]">
            {byId.get(patientId)?.fullName}
            <button type="button" onClick={() => setPatientId('')} aria-label={isAr ? 'تغيير المريض' : 'Change patient'}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? 'ابحث بالاسم أو الهاتف أو الرمز' : 'Search by name, phone or code'}
              className="logos-input w-full text-xs"
            />
            {matches.length > 0 && (
              <div className="mt-1 divide-y divide-[var(--clinic-border)] rounded-lg border border-[var(--clinic-border)]">
                {matches.map((p) => (
                  <button key={p.id} type="button" onClick={() => setPatientId(p.id)} className="block w-full px-2 py-1.5 text-start text-xs hover:bg-[var(--clinic-subtle)]">
                    {p.fullName} <span className="text-[var(--clinic-muted)]" dir="ltr">{p.patientCode}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] font-bold text-[var(--clinic-secondary)]">
            {isAr ? 'التاريخ' : 'Date'}
            <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="logos-input mt-1 block text-xs" dir="ltr" />
          </label>
          <div className="flex gap-1">
            {[7, 14, 30, 90, 180].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDate(addDaysIso(today, d))}
                className="rounded-lg border border-[var(--clinic-border)] px-2 py-1.5 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
              >
                {isAr ? `${d} يوم` : `${d}d`}
              </button>
            ))}
          </div>
          {props.canSeeClinical && (
            <label className="min-w-[12rem] flex-1 text-[11px] font-bold text-[var(--clinic-secondary)]">
              {isAr ? 'ملاحظة (اختياري)' : 'Note (optional)'}
              <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className="logos-input mt-1 block w-full text-xs" />
            </label>
          )}
          <button type="button" disabled={!patientId || !date || busy !== null} onClick={save} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50">
            <Plus className="h-3.5 w-3.5" />
            {isAr ? 'حفظ' : 'Save'}
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState icon={CalendarClock} title={isAr ? 'لا توجد مواعيد مراجعة' : 'No follow-ups set'} />
      ) : (
        <div className="logos-card divide-y divide-[var(--clinic-border)]">
          {sorted.map((f) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
              <div>
                <div className="font-bold text-[var(--clinic-ink)]">{byId.get(f.patientId)?.fullName ?? f.patientId}</div>
                <div className="text-[11px] text-[var(--clinic-secondary)]">
                  {isAr ? 'المراجعة: ' : 'Due: '}
                  <span dir="ltr">{f.dueDate}</span> · {isAr ? 'حُدد في ' : 'set on '}
                  <span dir="ltr">{f.setOn}</span> · {f.by}
                  {f.note ? ` · ${f.note}` : ''}
                </div>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => run(`fu:del:${f.patientId}`, () => props.setFollowUp({ patientId: f.patientId, dueDate: null }), isAr ? 'أُلغي موعد المراجعة.' : 'Follow-up removed.')}
                aria-label={isAr ? 'إلغاء موعد المراجعة' : 'Remove follow-up'}
                className="rounded-lg p-1.5 text-[var(--clinic-muted)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------ rules ------------------------------ */

function RulesEditor(props: {
  isAr: boolean;
  recall: ClinicRecall;
  busy: string | null;
  run: (key: string, fn: () => Promise<Result>, ok: string) => Promise<boolean>;
  setRules: RecallPanelProps['setRules'];
}) {
  const { isAr, recall, busy, run } = props;
  const r = recall.rules ?? DEFAULT_RULES;
  const [chronic, setChronic] = useState(r.chronic.map((c) => ({ ...c, intervalDays: String(c.intervalDays) })));
  const [lapsed, setLapsed] = useState(String(r.lapsedDays));
  const [lead, setLead] = useState(String(r.followUpLeadDays));
  const [snooze, setSnooze] = useState(String(r.snoozeDays));

  const save = () =>
    run(
      'rules',
      () =>
        props.setRules({
          chronic: chronic.filter((c) => c.condition.trim()).map((c) => ({ id: c.id, condition: c.condition.trim(), intervalDays: Number(c.intervalDays) })),
          lapsedDays: Number(lapsed),
          followUpLeadDays: Number(lead),
          snoozeDays: Number(snooze),
        }),
      isAr ? 'حُفظت القواعد.' : 'Rules saved.'
    );

  const numInput = (value: string, set: (v: string) => void, label: string, hint: string) => (
    <label className="text-[11px] font-bold text-[var(--clinic-secondary)]">
      {label}
      <input type="number" value={value} onChange={(e) => set(e.target.value)} className="logos-input mt-1 block w-28 text-xs" dir="ltr" />
      <span className="mt-0.5 block font-normal text-[var(--clinic-muted)]">{hint}</span>
    </label>
  );

  return (
    <div className="space-y-3">
      <div className="logos-card space-y-2 p-3">
        <div className="text-xs font-black text-[var(--clinic-ink)]">{isAr ? 'متابعة الأمراض المزمنة' : 'Chronic-condition check-ups'}</div>
        <p className="text-[11px] text-[var(--clinic-secondary)]">
          {isAr
            ? 'يُستدعى المريض عندما يمر هذا العدد من الأيام على آخر زيارة. يُطابق الاسم مع الأمراض المزمنة في ملف المريض.'
            : "The patient is recalled when this many days pass since the last visit. The name is matched against the chronic conditions in the patient's file."}
        </p>
        {chronic.map((c, i) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2">
            <input
              value={c.condition}
              maxLength={80}
              placeholder={isAr ? 'مثلاً: السكري' : 'e.g. Diabetes'}
              onChange={(e) => setChronic(chronic.map((x, j) => (j === i ? { ...x, condition: e.target.value } : x)))}
              className="logos-input min-w-[10rem] flex-1 text-xs"
            />
            <label className="flex items-center gap-1 text-[11px] text-[var(--clinic-secondary)]">
              {isAr ? 'كل' : 'every'}
              <input
                type="number"
                value={c.intervalDays}
                onChange={(e) => setChronic(chronic.map((x, j) => (j === i ? { ...x, intervalDays: e.target.value } : x)))}
                className="logos-input w-20 text-xs"
                dir="ltr"
              />
              {isAr ? 'يوم' : 'days'}
            </label>
            <button type="button" onClick={() => setChronic(chronic.filter((_, j) => j !== i))} aria-label={isAr ? 'حذف القاعدة' : 'Remove rule'} className="rounded-lg p-1.5 text-[var(--clinic-muted)] hover:bg-[var(--clinic-subtle)]">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setChronic([...chronic, { id: uid('rule'), condition: '', intervalDays: '90' }])}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--clinic-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
        >
          <Plus className="h-3.5 w-3.5" />
          {isAr ? 'إضافة حالة' : 'Add condition'}
        </button>
      </div>

      <div className="logos-card flex flex-wrap gap-4 p-3">
        {numInput(lapsed, setLapsed, isAr ? 'منقطع بعد (يوم)' : 'Lapsed after (days)', isAr ? '0 لإيقافه، أو 30 فأكثر' : '0 turns it off; otherwise 30+')}
        {numInput(lead, setLead, isAr ? 'إظهار المراجعة قبل (يوم)' : 'Show follow-ups early (days)', isAr ? 'من 0 إلى 30' : '0 to 30')}
        {numInput(snooze, setSnooze, isAr ? 'إعادة المحاولة بعد (يوم)' : 'Try again after (days)', isAr ? 'بعد "لم يرد" أو "تم التواصل"' : 'after "No answer" or "Spoke"')}
      </div>

      <button type="button" disabled={busy !== null} onClick={save} className="logos-btn-primary rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-50">
        {isAr ? 'حفظ القواعد' : 'Save rules'}
      </button>
    </div>
  );
}
