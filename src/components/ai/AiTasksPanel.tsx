'use client';

// Task requests for the doctor and the clinic admin. Each one either shows a
// result (tomorrow's list, a patient summary) or produces a proposal to
// confirm (a referral letter fills the referral of the open visit). Nothing
// changes without a click.

import React, { useState } from 'react';
import { AlertTriangle, CalendarDays, Check, ClipboardList, FileText, Send } from 'lucide-react';
import { AiMessageComposer } from '@/components/ai/AiMessageComposer';
import type { ListFlag, TomorrowRow } from '@/lib/ai/tasks';

type MutationResult = { ok: boolean; error?: string };

interface Props {
  isAr: boolean;
  patients: Array<{ id: string; fullName: string; patientCode: string }>;
  /** Patients with a visit open in the doctor's workspace. */
  openVisits: string[];
  canSendWhatsApp: boolean;
  canWriteClinical: boolean;
  /** Clinic switches. */
  tasksOn: boolean;
  messagesOn: boolean;
  onDecide: (id: string, decision: 'confirm' | 'undo' | 'dismiss') => Promise<MutationResult>;
}

const FLAG: Record<ListFlag, [string, string, string]> = {
  frequent_no_show: ['يتغيب كثيراً', 'Often misses', 'var(--alert-warning)'],
  balance: ['عليه رصيد', 'Owes a balance', 'var(--alert-warning)'],
  no_consent: ['لا يقبل واتساب', 'No WhatsApp', 'var(--clinic-secondary)'],
  no_phone: ['بلا هاتف', 'No phone', 'var(--alert-critical)'],
  recall_due: ['مستحق للاستدعاء', 'Due for recall', 'var(--alert-info)'],
  first_visit: ['أول زيارة', 'First visit', 'var(--alert-info)'],
};

interface Referral {
  id: string;
  referralTo: string;
  referralUrgency: string;
  referralReason: string;
  referralClinicalSummary: string;
  hasOpenVisit: boolean;
}

export function AiTasksPanel({ isAr, patients, openVisits, canSendWhatsApp, canWriteClinical, tasksOn, messagesOn, onDecide }: Props) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [list, setList] = useState<{ date: string; rows: TomorrowRow[] } | null>(null);
  const [patientId, setPatientId] = useState('');
  const [summary, setSummary] = useState<{ text: string; unverified: number[] } | null>(null);
  const [specialty, setSpecialty] = useState('');
  const [reason, setReason] = useState('');
  const [urgency, setUrgency] = useState('routine');
  const [referral, setReferral] = useState<{ proposal: Referral; unverified: number[]; status?: string } | null>(null);

  const call = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch('/api/ai-tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language: isAr ? 'ar' : 'en', ...body }) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError((isAr ? data?.error : data?.errorEn || data?.error) || T('تعذر تنفيذ الطلب.', 'The request failed.'));
        return null;
      }
      return data;
    } catch {
      setError(T('تعذر الاتصال بالخادم.', 'Could not reach the server.'));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const confirmReferral = async () => {
    if (!referral) return;
    setBusy('confirm');
    const r = await onDecide(referral.proposal.id, 'confirm');
    setBusy(null);
    if (!r.ok) setError(r.error ?? T('تعذر التأكيد.', 'Could not confirm.'));
    else setReferral({ ...referral, status: 'applied' });
  };

  const unverifiedNote = (nums: number[]) =>
    nums.length > 0 && (
      <p role="alert" className="flex items-start gap-1 text-[11px] font-bold text-[var(--alert-warning)]">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {T(`أرقام غير موجودة في سجل المريض: ${nums.join('، ')}. تحقّق منها.`, `Figures not in the patient record: ${nums.join(', ')}. Check them.`)}
      </p>
    );

  return (
    <div className="logos-card space-y-4 p-4" data-testid="ai-tasks">
      <div>
        <h2 className="flex items-center gap-2 text-base font-black text-[var(--clinic-ink)]">
          <ClipboardList className="h-5 w-5 text-[var(--clinic-accent)]" />
          {T('مهام المساعد', 'Assistant tasks')}
        </h2>
        <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
          {T(
            'كل مهمة تعرض نتيجة أو اقتراحاً تؤكده أنت؛ لا يتغير شيء دون نقرتك. لا يُرسَل اسم المريض أو رقمه إلى الذكاء الاصطناعي.',
            "Each task shows a result or a proposal for you to confirm; nothing changes without your click. The patient's name and number are never sent to the AI."
          )}
        </p>
      </div>

      {error && <p className="rounded-lg bg-[var(--alert-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--alert-critical)]">{error}</p>}

      {/* Tomorrow's list: computed, no AI */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-[var(--clinic-ink)]">
            <CalendarDays className="h-4 w-4" /> {T('قائمة الغد', "Tomorrow's list")}
          </h3>
          <button
            type="button"
            disabled={busy !== null}
            onClick={async () => {
              const d = await call('list', { action: 'tomorrow_list' });
              if (d) setList({ date: d.date, rows: d.rows });
            }}
            className="logos-btn-primary rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
          >
            {busy === 'list' ? T('جارٍ التحضير…', 'Preparing…') : T('حضّر قائمة الغد', "Prepare tomorrow's list")}
          </button>
        </div>
        {list && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-[var(--clinic-secondary)]">
              {list.date} · {T(`${list.rows.length} حجز`, `${list.rows.length} bookings`)} · {T('محسوبة من بيانات العيادة، دون ذكاء اصطناعي.', 'Computed from clinic data, no AI.')}
            </p>
            {list.rows.length === 0 ? (
              <p className="rounded-lg bg-[var(--clinic-subtle)] p-3 text-center text-xs text-[var(--clinic-secondary)]">{T('لا حجوزات.', 'No bookings.')}</p>
            ) : (
              <ul className="space-y-1.5">
                {list.rows.map((r) => (
                  <li key={r.appointmentId} className="space-y-1.5 rounded-lg border border-[var(--clinic-border)] px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="w-12 font-black tabular-nums text-[var(--clinic-ink)]">{r.time}</span>
                      <span className="font-bold text-[var(--clinic-ink)]">{r.patientName}</span>
                      <span className="text-[10px] text-[var(--clinic-secondary)]">{r.patientCode}</span>
                      {r.flags.map((f) => (
                        <span key={f} className="rounded-full border px-2 py-px text-[10px] font-bold" style={{ color: FLAG[f][2], borderColor: FLAG[f][2] }}>
                          {FLAG[f][isAr ? 0 : 1]}
                          {f === 'balance' && r.balanceIqd ? ` · ${r.balanceIqd.toLocaleString(isAr ? 'ar-IQ' : 'en-US')}` : ''}
                        </span>
                      ))}
                    </div>
                    {messagesOn && canSendWhatsApp && !r.flags.includes('no_consent') && !r.flags.includes('no_phone') && (
                      <AiMessageComposer isAr={isAr} patientId={r.patientId} purpose="reminder" canSend={canSendWhatsApp} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Clinical tasks */}
      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-sm font-black text-[var(--clinic-ink)]">
          <FileText className="h-4 w-4" /> {T('ملخص المريض ورسالة الإحالة', 'Patient summary and referral letter')}
        </h3>
        {!tasksOn ? (
          <p className="text-xs text-[var(--clinic-secondary)]">{T('أوقفت العيادة تنفيذ المهام من إعدادات الذكاء الاصطناعي.', 'The clinic turned task execution off in AI settings.')}</p>
        ) : (
          <>
            <select value={patientId} onChange={(e) => { setPatientId(e.target.value); setSummary(null); setReferral(null); }} className="logos-input w-full text-sm" aria-label={T('المريض', 'Patient')}>
              <option value="">{T('اختر مريضاً…', 'Choose a patient…')}</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} · {p.patientCode}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!patientId || busy !== null}
                onClick={async () => {
                  const d = await call('summary', { action: 'patient_summary', patientId });
                  if (d) setSummary({ text: d.text, unverified: d.unverifiedFigures ?? [] });
                }}
                className="rounded-lg border border-[var(--clinic-border)] px-3 py-1.5 text-[11px] font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
              >
                {busy === 'summary' ? T('جارٍ التلخيص…', 'Summarising…') : T('لخّص سجل المريض', 'Summarise the record')}
              </button>
            </div>
            {summary && (
              <div className="space-y-1 rounded-lg bg-[var(--clinic-subtle)] p-3 text-xs text-[var(--clinic-ink)]">
                <div className="text-[10px] font-black text-[var(--clinic-secondary)]">{T('ملخص للقراءة فقط — لا يُحفظ في الملف', 'Read-only summary — not saved to the file')}</div>
                <p className="whitespace-pre-wrap">{summary.text}</p>
                {unverifiedNote(summary.unverified)}
              </div>
            )}

            {canWriteClinical && (
              <div className="space-y-2 rounded-lg border border-[var(--clinic-border)] p-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <input value={specialty} onChange={(e) => setSpecialty(e.target.value)} maxLength={120} placeholder={T('الإحالة إلى (اختصاص أو طبيب)', 'Refer to (specialty or doctor)')} className="logos-input text-sm sm:col-span-2" />
                  <select value={urgency} onChange={(e) => setUrgency(e.target.value)} className="logos-input text-sm" aria-label={T('الأولوية', 'Urgency')}>
                    <option value="routine">{T('اعتيادية', 'Routine')}</option>
                    <option value="urgent">{T('عاجلة', 'Urgent')}</option>
                    <option value="emergency">{T('طارئة', 'Emergency')}</option>
                  </select>
                </div>
                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder={T('سبب الإحالة (اختياري)', 'Reason for referral (optional)')} className="logos-input w-full text-sm" />
                <button
                  type="button"
                  disabled={!patientId || !specialty.trim() || busy !== null}
                  onClick={async () => {
                    const d = await call('referral', { action: 'referral_draft', patientId, specialty, reason, urgency });
                    if (d) setReferral({ proposal: d.proposal, unverified: d.unverifiedFigures ?? [] });
                  }}
                  className="rounded-lg border border-[var(--clinic-border)] px-3 py-1.5 text-[11px] font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
                >
                  {busy === 'referral' ? T('جارٍ الكتابة…', 'Drafting…') : T('اكتب مسودة رسالة الإحالة', 'Draft the referral letter')}
                </button>
                {referral && (
                  <div className="space-y-1.5 rounded-lg bg-[var(--clinic-subtle)] p-3 text-xs text-[var(--clinic-ink)]" data-testid="referral-proposal">
                    <div className="font-bold">
                      {T('إلى', 'To')}: {referral.proposal.referralTo} · {referral.proposal.referralUrgency}
                    </div>
                    {referral.proposal.referralReason && <div>{referral.proposal.referralReason}</div>}
                    <p className="whitespace-pre-wrap">{referral.proposal.referralClinicalSummary}</p>
                    {unverifiedNote(referral.unverified)}
                    {referral.status === 'applied' ? (
                      <p className="flex items-center gap-1 font-bold text-[var(--alert-success)]">
                        <Check className="h-3.5 w-3.5" /> {T('وُضعت في حقول الإحالة للزيارة المفتوحة. يمكن التراجع من قائمة التغييرات.', "Placed in the open visit's referral fields. It can be undone from the changes list.")}
                      </p>
                    ) : openVisits.includes(patientId) ? (
                      <button type="button" disabled={busy !== null} onClick={() => void confirmReferral()} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:opacity-50">
                        <Send className="h-3.5 w-3.5" /> {T('ضعها في إحالة الزيارة المفتوحة', 'Put it in the open visit’s referral')}
                      </button>
                    ) : (
                      <p className="text-[11px] text-[var(--clinic-secondary)]">{T('افتح زيارة هذا المريض أولاً، ثم أكّد من قائمة التغييرات خلال ساعتين.', "Open this patient's visit first, then confirm from the changes list within two hours.")}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
