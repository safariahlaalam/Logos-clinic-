'use client';

// Patient portal (PP1): sign in with a WhatsApp code, accept the privacy
// notice, then see what clinics published for this phone and request a
// booking or a cancellation.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PORTAL_NOTICE } from '@/lib/portal/notice';

type Lang = 'ar' | 'en';
interface Item {
  clinic: string;
  key: string;
  kind: 'booking' | 'invoice' | 'vaccination_card' | 'visit_summary';
  patientName: string;
  patientRef: string;
  date: string;
  data: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}
interface ClinicData {
  nameAr?: string;
  nameEn?: string;
  bookingOpen?: boolean;
  slots?: Array<{ date: string; time: string }>;
}
interface Req {
  id: string;
  clinic: string;
  kind: 'book' | 'cancel';
  payload: Record<string, string>;
  status: 'pending' | 'done' | 'rejected';
  reason?: string;
  createdAt: string;
}
type View =
  | { step: 'loading' }
  | { step: 'phone' }
  | { step: 'code'; phone: string }
  | { step: 'notice'; version: string }
  | { step: 'home'; clinics: Record<string, ClinicData>; items: Item[]; requests: Req[] }
  | { step: 'unavailable' };

const money = (n: unknown) => `${Number(n ?? 0).toLocaleString('en-US')} IQD`;

export default function PortalPage() {
  const [lang, setLang] = useState<Lang>('ar');
  const T = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const [view, setView] = useState<View>({ step: 'loading' });
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'booking' | 'invoice' | 'vaccination_card' | 'visit_summary'>('booking');

  const errorText = useCallback(
    (c?: string) =>
      ({
        BAD_PHONE: T('أدخل رقم موبايل عراقي صحيح.', 'Enter a valid Iraqi mobile number.'),
        TOO_MANY_CODES: T('طلبت رموزاً كثيرة. حاول بعد 15 دقيقة.', 'Too many codes. Try again in 15 minutes.'),
        SEND_FAILED: T('تعذّر إرسال الرمز. حاول لاحقاً.', 'Could not send the code. Try later.'),
        BAD_CODE: T('أدخل الرمز المكوّن من 6 أرقام.', 'Enter the 6-digit code.'),
        EXPIRED: T('انتهت صلاحية الرمز. اطلب رمزاً جديداً.', 'The code expired. Ask for a new one.'),
        WRONG_CODE: T('الرمز غير صحيح.', 'Wrong code.'),
        TOO_MANY_ATTEMPTS: T('محاولات كثيرة. اطلب رمزاً جديداً.', 'Too many attempts. Ask for a new code.'),
        TOO_MANY_PENDING: T('لديك طلبات قيد الانتظار. انتظر رد العيادة.', 'You have requests waiting. Wait for the clinic.'),
        SLOT_NOT_OFFERED: T('هذا الموعد لم يعد معروضاً.', 'This time is no longer offered.'),
        ALREADY_REQUESTED: T('طلبت هذا مسبقاً.', 'Already requested.'),
        NOT_CANCELLABLE: T('لا يمكن إلغاء هذا الموعد من البوابة.', 'This appointment cannot be cancelled here.'),
        NOTICE_CHANGED: T('تغيّر إشعار الخصوصية. اقرأه مجدداً.', 'The privacy notice changed. Read it again.'),
      })[c ?? ''] ?? T('حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Try again.'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang]
  );

  const load = useCallback(async () => {
    const res = await fetch('/api/portal/me', { cache: 'no-store' }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    if (res?.status === 503) return setView({ step: 'unavailable' });
    if (!res || res.status === 401 || !data?.ok) return setView({ step: 'phone' });
    if (data.needsNotice) return setView({ step: 'notice', version: data.noticeVersion });
    setView({ step: 'home', clinics: data.clinics ?? {}, items: data.items ?? [], requests: data.requests ?? [] });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (url: string, body: Record<string, unknown>) => {
    setBusy(true);
    setMsg(null);
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    return { ok: Boolean(res?.ok && data?.ok), data };
  };

  const requestCode = async () => {
    const r = await post('/api/portal/auth', { action: 'request_code', phone, lang });
    if (!r.ok) return setMsg(errorText(r.data?.code));
    setCode('');
    setView({ step: 'code', phone });
  };
  const verify = async (p: string) => {
    const r = await post('/api/portal/auth', { action: 'verify', phone: p, code });
    if (!r.ok) {
      const left = typeof r.data?.attemptsLeft === 'number' ? ` (${T('المتبقي', 'left')}: ${r.data.attemptsLeft})` : '';
      return setMsg(errorText(r.data?.code) + left);
    }
    await load();
  };
  const accept = async (version: string) => {
    const r = await post('/api/portal/auth', { action: 'accept_notice', version });
    if (!r.ok) setMsg(errorText(r.data?.code));
    await load();
  };
  const signOut = async () => {
    await post('/api/portal/auth', { action: 'sign_out' });
    setPhone('');
    setView({ step: 'phone' });
  };
  const sendRequest = async (body: Record<string, unknown>, confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    const r = await post('/api/portal/me', body);
    if (!r.ok) setMsg(errorText(r.data?.code));
    else setMsg(T('أُرسل طلبك إلى العيادة. سيظهر الرد هنا خلال دقائق.', 'Your request was sent to the clinic. The answer appears here within minutes.'));
    await load();
  };

  const clinicName = (id: string, clinics: Record<string, ClinicData>) => (lang === 'ar' ? clinics[id]?.nameAr || clinics[id]?.nameEn : clinics[id]?.nameEn || clinics[id]?.nameAr) || T('العيادة', 'Clinic');

  const statusText = (s: string) =>
    ({
      scheduled: T('محجوز', 'Booked'),
      arrived: T('وصل', 'Arrived'),
      waiting: T('في الانتظار', 'Waiting'),
      delayed: T('مؤجل', 'Delayed'),
      in_consultation: T('عند الطبيب', 'With the doctor'),
      completed: T('اكتمل', 'Completed'),
      cancelled: T('ملغى', 'Cancelled'),
      no_show: T('لم يحضر', 'Did not come'),
      paid: T('مدفوعة', 'Paid'),
      partial: T('مدفوعة جزئياً', 'Partly paid'),
      refunded: T('مستردة', 'Refunded'),
      unpaid: T('غير مدفوعة', 'Unpaid'),
    })[s] ?? s;

  const home = view.step === 'home' ? view : null;
  // Patients this phone may book for, per clinic (several patients may share a phone).
  const bookable = useMemo(() => {
    if (!home) return [];
    const seen = new Map<string, { clinic: string; patientRef: string; patientName: string }>();
    for (const i of home.items) seen.set(`${i.clinic}|${i.patientRef}`, { clinic: i.clinic, patientRef: i.patientRef, patientName: i.patientName });
    return [...seen.values()].filter((p) => home.clinics[p.clinic]?.bookingOpen);
  }, [home]);
  const [bookFor, setBookFor] = useState('');
  const chosen = bookable.find((b) => `${b.clinic}|${b.patientRef}` === bookFor) ?? bookable[0];

  const card = 'logos-card p-4';
  const btn = 'logos-btn-primary rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50';
  const input = 'w-full rounded-xl border border-[var(--clinic-border)] bg-transparent px-3 py-2 text-sm';

  const shown = home ? home.items.filter((i) => i.kind === tab).sort((a, b) => b.date.localeCompare(a.date)) : [];

  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className="mx-auto min-h-screen max-w-2xl space-y-4 p-4" data-testid="portal-page">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-black">{T('بوابة المرضى', 'Patient portal')}</h1>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="rounded-lg border border-[var(--clinic-border)] px-2 py-1 text-xs font-bold">
            {lang === 'ar' ? 'English' : 'العربية'}
          </button>
          {(view.step === 'home' || view.step === 'notice') && (
            <button type="button" onClick={() => void signOut()} className="rounded-lg border border-[var(--clinic-border)] px-2 py-1 text-xs font-bold" data-testid="portal-sign-out">
              {T('خروج', 'Sign out')}
            </button>
          )}
        </div>
      </header>

      {msg && (
        <p role="status" className="rounded-xl bg-[var(--clinic-subtle)] p-3 text-sm font-bold" data-testid="portal-msg">
          {msg}
        </p>
      )}

      {view.step === 'loading' && <p className="text-sm text-[var(--clinic-secondary)]">{T('جارٍ التحميل…', 'Loading…')}</p>}
      {view.step === 'unavailable' && <p className={card}>{T('بوابة المرضى غير متاحة على هذا الخادم.', 'The patient portal is not available on this server.')}</p>}

      {view.step === 'phone' && (
        <form
          className={`${card} space-y-3`}
          onSubmit={(e) => {
            e.preventDefault();
            void requestCode();
          }}
        >
          <label className="block text-sm font-bold" htmlFor="portal-phone">
            {T('رقم الموبايل المسجّل في عيادتك', 'The mobile number your clinic has')}
          </label>
          <input id="portal-phone" dir="ltr" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXXX" className={input} data-testid="portal-phone" />
          <p className="text-xs text-[var(--clinic-secondary)]">{T('سيصلك رمز على واتساب إذا كانت عيادتك قد نشرت شيئاً لهذا الرقم.', 'You will get a code on WhatsApp if your clinic published anything for this number.')}</p>
          <button type="submit" disabled={busy || !phone.trim()} className={btn} data-testid="portal-request-code">
            {T('أرسل الرمز', 'Send code')}
          </button>
        </form>
      )}

      {view.step === 'code' && (
        <form
          className={`${card} space-y-3`}
          onSubmit={(e) => {
            e.preventDefault();
            void verify(view.phone);
          }}
        >
          <label className="block text-sm font-bold" htmlFor="portal-code">
            {T('الرمز المرسل على واتساب', 'The code sent on WhatsApp')}
          </label>
          <input id="portal-code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={input} data-testid="portal-code" />
          <div className="flex gap-2">
            <button type="submit" disabled={busy || code.length !== 6} className={btn} data-testid="portal-verify">
              {T('دخول', 'Sign in')}
            </button>
            <button type="button" onClick={() => setView({ step: 'phone' })} className="rounded-xl border border-[var(--clinic-border)] px-4 py-2 text-sm font-bold">
              {T('تغيير الرقم', 'Change number')}
            </button>
          </div>
        </form>
      )}

      {view.step === 'notice' && (
        <section className={`${card} space-y-3`} data-testid="portal-notice">
          <h2 className="text-base font-black">{T('إشعار الخصوصية', 'Privacy notice')}</h2>
          {PORTAL_NOTICE[lang].map((p) => (
            <p key={p} className="text-sm leading-relaxed">
              {p}
            </p>
          ))}
          <button type="button" disabled={busy} onClick={() => void accept(view.version)} className={btn} data-testid="portal-accept">
            {T('قرأت وأوافق', 'I have read and agree')}
          </button>
        </section>
      )}

      {home && (
        <>
          {bookable.length > 0 && chosen && (
            <section className={`${card} space-y-2`} data-testid="portal-book">
              <h2 className="text-sm font-black">{T('طلب موعد', 'Request an appointment')}</h2>
              {bookable.length > 1 && (
                <select value={`${chosen.clinic}|${chosen.patientRef}`} onChange={(e) => setBookFor(e.target.value)} className={input}>
                  {bookable.map((b) => (
                    <option key={`${b.clinic}|${b.patientRef}`} value={`${b.clinic}|${b.patientRef}`}>
                      {b.patientName} · {clinicName(b.clinic, home.clinics)}
                    </option>
                  ))}
                </select>
              )}
              <p className="text-xs text-[var(--clinic-secondary)]">
                {chosen.patientName} · {clinicName(chosen.clinic, home.clinics)}
              </p>
              <div className="flex flex-wrap gap-2">
                {(home.clinics[chosen.clinic]?.slots ?? []).map((s) => (
                  <button
                    key={`${s.date}${s.time}`}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void sendRequest(
                        { action: 'book', clinic: chosen.clinic, patientRef: chosen.patientRef, date: s.date, time: s.time },
                        T(`طلب موعد ${s.date} الساعة ${s.time}؟`, `Request ${s.date} at ${s.time}?`)
                      )
                    }
                    className="rounded-xl border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold"
                    dir="ltr"
                    data-testid={`portal-slot-${s.date}-${s.time}`}
                  >
                    {s.date} {s.time}
                  </button>
                ))}
              </div>
            </section>
          )}

          <nav className="flex flex-wrap gap-1" role="tablist">
            {(
              [
                ['booking', T('المواعيد', 'Appointments')],
                ['invoice', T('الفواتير', 'Invoices')],
                ['vaccination_card', T('اللقاحات', 'Vaccinations')],
                ['visit_summary', T('ملخصات الزيارات', 'Visit summaries')],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${tab === k ? 'logos-btn-primary' : 'border border-[var(--clinic-border)]'}`}
                data-testid={`portal-tab-${k}`}
              >
                {label} ({home.items.filter((i) => i.kind === k).length})
              </button>
            ))}
          </nav>

          {shown.length === 0 && <p className="text-sm text-[var(--clinic-secondary)]">{T('لا يوجد شيء هنا.', 'Nothing here.')}</p>}

          <ul className="space-y-2" data-testid="portal-items">
            {shown.map((i) => (
              <li key={`${i.clinic}:${i.key}`} className={`${card} space-y-1 text-sm`}>
                <p className="text-xs text-[var(--clinic-secondary)]">
                  {i.patientName} · {clinicName(i.clinic, home.clinics)}
                </p>
                {i.kind === 'booking' && (
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      <span dir="ltr">
                        {i.data.date} {i.data.time}
                      </span>{' '}
                      · {statusText(i.data.status)}
                      {i.data.queueNumber ? ` · ${T('رقم الدور', 'Queue')} ${i.data.queueNumber}` : ''}
                    </span>
                    {i.data.cancellable && i.data.status !== 'in_consultation' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void sendRequest({ action: 'cancel', clinic: i.clinic, appointmentId: i.data.appointmentId }, T('طلب إلغاء هذا الموعد؟', 'Request to cancel this appointment?'))}
                        className="shrink-0 rounded-lg border border-[var(--clinic-border)] px-2 py-1 text-xs font-bold"
                        data-testid={`portal-cancel-${i.data.appointmentId}`}
                      >
                        {T('طلب إلغاء', 'Request cancel')}
                      </button>
                    )}
                  </div>
                )}
                {i.kind === 'invoice' && (
                  <>
                    <p className="font-bold">
                      {T('فاتورة', 'Invoice')} {i.data.number} · {i.data.date} · {statusText(i.data.status)}
                    </p>
                    <ul className="text-xs">
                      {(i.data.lines ?? []).map((l: { description: string; quantity: number; unitPriceIqd: number }, n: number) => (
                        <li key={n}>
                          {l.description} × {l.quantity} · {money(l.unitPriceIqd)}
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs">
                      {T('المجموع', 'Total')} {money(i.data.totalIqd)} · {T('المدفوع', 'Paid')} {money(i.data.paidIqd)} · {T('المتبقي', 'Balance')} {money(i.data.balanceIqd)}
                    </p>
                    {(i.data.receipts ?? []).length > 0 && (
                      <ul className="text-xs text-[var(--clinic-secondary)]">
                        {i.data.receipts.map((r: { number: string; date: string; amountIqd: number; kind: string }) => (
                          <li key={r.number}>
                            {r.kind === 'refund' ? T('استرداد', 'Refund') : T('إيصال', 'Receipt')} {r.number} · {r.date} · {money(r.amountIqd)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
                {i.kind === 'vaccination_card' && (
                  <ul className="text-xs">
                    {(i.data.records ?? []).map((r: { vaccine: string; dose: string; givenOn: string }, n: number) => (
                      <li key={n}>
                        {r.givenOn} · {r.vaccine} {r.dose}
                      </li>
                    ))}
                  </ul>
                )}
                {i.kind === 'visit_summary' && (
                  <>
                    <p className="font-bold">
                      {i.data.date}
                      {i.data.diagnosis ? ` · ${i.data.diagnosis}` : ''}
                    </p>
                    {i.data.advice && <p className="whitespace-pre-wrap text-xs">{i.data.advice}</p>}
                    {(i.data.medicines ?? []).length > 0 && (
                      <ul className="text-xs">
                        {i.data.medicines.map((m: { drugName: string; dosage?: string; frequency?: string; duration?: string; instructions?: string }, n: number) => (
                          <li key={n}>{[m.drugName, m.dosage, m.frequency, m.duration, m.instructions].filter(Boolean).join(' · ')}</li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>

          {home.requests.length > 0 && (
            <section className={`${card} space-y-1`} data-testid="portal-requests">
              <h2 className="text-sm font-black">{T('طلباتك', 'Your requests')}</h2>
              {home.requests.map((r) => (
                <p key={r.id} className="text-xs">
                  {r.createdAt.slice(0, 10)} · {r.kind === 'book' ? `${T('حجز', 'Booking')} ${r.payload.date ?? ''} ${r.payload.time ?? ''}` : T('إلغاء', 'Cancellation')} ·{' '}
                  {r.status === 'pending' ? T('بانتظار العيادة', 'Waiting for the clinic') : r.status === 'done' ? T('نُفّذ', 'Done') : T('لم يُقبل', 'Not accepted')}
                  {r.status === 'rejected' && r.reason === 'SLOT_TAKEN' ? ` (${T('الموعد لم يعد متاحاً', 'the time was taken')})` : ''}
                  {r.status === 'rejected' && r.reason === 'HAS_UPCOMING' ? ` (${T('لديك موعد قادم', 'you already have an upcoming appointment')})` : ''}
                </p>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
