'use client';

// Settings: the patient portal (PP1). Switch it on or off, release visit
// summaries (doctors), withdraw any published item per patient, and see the
// state of publishing and patients' requests.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Globe, RefreshCw } from 'lucide-react';

interface PortalInfo {
  configured: boolean;
  state: {
    enabled: boolean;
    changedAt: string;
    changedBy: string;
    lastSyncAt?: string;
    lastError?: string;
    lastErrorAt?: string;
    resetPending?: boolean;
    requestLog: Array<{ id: string; kind: 'book' | 'cancel'; at: string; status: 'done' | 'rejected'; reason?: string; patientName: string }>;
  } | null;
  counts: Record<string, number>;
  visits: Array<{ id: string; date: string; patientName: string; diagnosis: string; hasPhone: boolean; released: boolean }>;
  patientItems: Array<{ key: string; kind: string; date: string; withdrawn: boolean }>;
  canRelease: boolean;
}

const fmt = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;
};

export function PortalPanel({ isAr, patients }: { isAr: boolean; patients: Array<{ id: string; fullName: string; phone: string }> }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [info, setInfo] = useState<PortalInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [patientId, setPatientId] = useState<string | null>(null);

  const kindName = (k: string) =>
    ({
      booking: T('موعد', 'Appointment'),
      invoice: T('فاتورة', 'Invoice'),
      vaccination_card: T('بطاقة لقاحات', 'Vaccination card'),
      visit_summary: T('ملخص زيارة', 'Visit summary'),
    })[k] ?? k;

  const load = useCallback(
    async (pid: string | null = patientId) => {
      const res = await fetch(`/api/portal/clinic${pid ? `?patient=${encodeURIComponent(pid)}` : ''}`, { cache: 'no-store' }).catch(() => null);
      const data = res ? await res.json().catch(() => null) : null;
      if (!res?.ok || !data?.ok) {
        setError(T('تعذّر تحميل حالة بوابة المرضى.', 'Could not load the patient portal.'));
        return;
      }
      setError(null);
      setInfo(data as PortalInfo);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAr, patientId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (body: Record<string, unknown>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    const res = await fetch('/api/portal/clinic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, patient: patientId }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok || !data?.ok) {
      setError(data?.error ?? T('تعذّر تنفيذ الطلب.', 'Could not do that.'));
      return;
    }
    setInfo(data as PortalInfo);
    setError(data.outcome && data.outcome.ok === false ? T(`لم تكتمل المزامنة (${data.outcome.code})`, `Sync did not complete (${data.outcome.code})`) : null);
  };

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return patients.filter((p) => p.fullName.toLowerCase().includes(q) || p.phone.includes(q)).slice(0, 8);
  }, [query, patients]);

  const st = info?.state;
  const on = Boolean(st?.enabled);
  const reasonText = (r?: string) =>
    ({
      SLOT_TAKEN: T('الموعد لم يعد متاحاً', 'Slot no longer free'),
      HAS_UPCOMING: T('لديه موعد قادم', 'Already has an upcoming booking'),
      UNKNOWN_PATIENT: T('مريض غير معروف', 'Unknown patient'),
      NOT_CANCELLABLE: T('لا يمكن إلغاؤه', 'Not cancellable'),
    })[r ?? ''] ?? r ?? '';

  return (
    <section className="logos-card space-y-3 p-5" data-testid="portal-panel">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Globe className="mt-0.5 h-5 w-5 shrink-0 text-[var(--clinic-accent)]" />
          <div>
            <h2 className="text-sm font-black text-[var(--clinic-ink)]">{T('بوابة المرضى', 'Patient portal')}</h2>
            <p className="mt-0.5 text-xs text-[var(--clinic-secondary)]">
              {T(
                'عند التشغيل تُنشر على خادم LOGOS لكل مريض له رقم موبايل: مواعيده وفواتيره وإيصالاته وبطاقة لقاحات الطفل، وملخصات الزيارات التي يتيحها الطبيب فقط. يدخل المريض برمز واتساب، ويطلب حجزاً أو إلغاءً تطبّقه العيادة بقواعدها كل دقيقتين. الإيقاف يحذف كل ما نُشر.',
                'When on, the LOGOS server holds for each patient with a mobile number: their appointments, invoices and receipts, a child’s vaccination card, and only the visit summaries a doctor releases. Patients sign in with a WhatsApp code and can request a booking or cancellation, which the clinic applies with its own rules every two minutes. Switching off deletes everything published.'
              )}
            </p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-lg p-1.5 text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]" aria-label={T('تحديث', 'Refresh')}>
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {error && <p className="text-xs font-bold text-[var(--alert-critical)]" data-testid="portal-error">{error}</p>}

      {info && !info.configured && (
        <p className="text-xs text-[var(--clinic-secondary)]">{T('عنوان خادم LOGOS غير مضبوط على هذا الجهاز، فلا يمكن تشغيل البوابة.', 'The LOGOS server address is not set on this computer, so the portal cannot be switched on.')}</p>
      )}

      {info && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${on ? 'bg-[var(--clinic-subtle)] text-[var(--clinic-accent)]' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'}`} data-testid="portal-status">
              {on ? T('مفعّلة', 'On') : T('متوقفة', 'Off')}
            </span>
            {st?.changedAt && <span className="text-xs text-[var(--clinic-secondary)]">{T(`آخر تغيير ${fmt(st.changedAt)} بواسطة ${st.changedBy}`, `Changed ${fmt(st.changedAt)} by ${st.changedBy}`)}</span>}
            <button
              type="button"
              disabled={busy || (!on && !info.configured)}
              onClick={() =>
                void act(
                  { action: on ? 'disable' : 'enable' },
                  on
                    ? T('إيقاف البوابة يحذف كل ما نُشر للمرضى. متابعة؟', 'Switching off deletes everything published for patients. Continue?')
                    : T('سيُنشر للمرضى ما ورد في الوصف أعلاه على خادم LOGOS. متابعة؟', 'What is described above will be published for patients on the LOGOS server. Continue?')
                )
              }
              className="logos-btn-primary rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50"
              data-testid="portal-toggle"
            >
              {on ? T('إيقاف البوابة', 'Switch off') : T('تشغيل البوابة', 'Switch on')}
            </button>
            {on && (
              <button type="button" disabled={busy} onClick={() => void act({ action: 'sync' })} className="rounded-xl border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-ink)] disabled:opacity-50" data-testid="portal-sync">
                {T('مزامنة الآن', 'Sync now')}
              </button>
            )}
          </div>

          {st && (
            <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-[var(--clinic-secondary)]">{T('آخر مزامنة', 'Last sync')}</dt>
                <dd className="font-bold text-[var(--clinic-ink)]" data-testid="portal-last-sync">{st.lastSyncAt ? fmt(st.lastSyncAt) : T('لم تتم بعد', 'Not yet')}</dd>
              </div>
              <div>
                <dt className="text-[var(--clinic-secondary)]">{T('آخر خطأ', 'Last error')}</dt>
                <dd className="font-bold text-[var(--clinic-ink)]">{st.lastError ? `${fmt(st.lastErrorAt)} · ${st.lastError}` : T('لا يوجد', 'None')}</dd>
              </div>
              <div>
                <dt className="text-[var(--clinic-secondary)]">{T('المنشور', 'Published')}</dt>
                <dd className="font-bold text-[var(--clinic-ink)]" data-testid="portal-counts">
                  {Object.keys(info.counts).length ? Object.entries(info.counts).map(([k, n]) => `${kindName(k)}: ${n}`).join(' · ') : '—'}
                </dd>
              </div>
            </dl>
          )}

          {on && info.visits.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-bold text-[var(--clinic-ink)]">{T('ملخصات الزيارات', 'Visit summaries')}</p>
              <ul className="max-h-60 space-y-1 overflow-auto text-xs">
                {info.visits.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--clinic-subtle)] px-2 py-1">
                    <span className="text-[var(--clinic-ink)]">
                      {v.date} · {v.patientName}
                      {v.diagnosis ? ` · ${v.diagnosis}` : ''}
                      {!v.hasPhone && <span className="text-[var(--clinic-secondary)]"> · {T('لا رقم موبايل', 'no mobile number')}</span>}
                    </span>
                    {info.canRelease ? (
                      <button
                        type="button"
                        disabled={busy || !v.hasPhone}
                        onClick={() => void act({ action: v.released ? 'unrelease' : 'release', visitId: v.id })}
                        className="shrink-0 rounded-lg border border-[var(--clinic-border)] px-2 py-0.5 font-bold disabled:opacity-50"
                        data-testid={`portal-release-${v.id}`}
                      >
                        {v.released ? T('سحب الملخص', 'Withdraw summary') : T('إتاحة للمريض', 'Release to patient')}
                      </button>
                    ) : (
                      <span className="shrink-0 text-[var(--clinic-secondary)]">{v.released ? T('متاح', 'Released') : T('غير متاح', 'Not released')}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {on && (
            <div>
              <p className="mb-1 text-xs font-bold text-[var(--clinic-ink)]">{T('سحب عناصر مريض', 'Withdraw a patient’s items')}</p>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={T('اسم المريض أو رقمه', 'Patient name or number')}
                className="w-full rounded-xl border border-[var(--clinic-border)] bg-transparent px-3 py-1.5 text-xs"
                data-testid="portal-patient-search"
              />
              {matches.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-xs">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPatientId(p.id);
                          setQuery('');
                        }}
                        className="w-full rounded-lg px-2 py-1 text-start hover:bg-[var(--clinic-subtle)]"
                      >
                        {p.fullName} <span dir="ltr" className="text-[var(--clinic-secondary)]">{p.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {patientId && (
                <div className="mt-2" data-testid="portal-patient-items">
                  <p className="text-xs text-[var(--clinic-secondary)]">{patients.find((p) => p.id === patientId)?.fullName}</p>
                  {info.patientItems.length === 0 ? (
                    <p className="text-xs text-[var(--clinic-secondary)]">{T('لا شيء منشور لهذا المريض (يحتاج رقم موبايل عراقي).', 'Nothing published for this patient (needs an Iraqi mobile number).')}</p>
                  ) : (
                    <ul className="space-y-1 text-xs">
                      {info.patientItems.map((i) => (
                        <li key={i.key} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--clinic-subtle)] px-2 py-1">
                          <span className={i.withdrawn ? 'text-[var(--clinic-secondary)] line-through' : 'text-[var(--clinic-ink)]'}>
                            {kindName(i.kind)} · {i.date}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void act({ action: i.withdrawn ? 'restore' : 'withdraw', key: i.key })}
                            className="shrink-0 rounded-lg border border-[var(--clinic-border)] px-2 py-0.5 font-bold disabled:opacity-50"
                            data-testid={`portal-withdraw-${i.key}`}
                          >
                            {i.withdrawn ? T('إعادة النشر', 'Publish again') : T('سحب', 'Withdraw')}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {st && st.requestLog.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-bold text-[var(--clinic-ink)]">{T('طلبات المرضى الأخيرة', 'Recent patient requests')}</p>
              <ul className="max-h-48 space-y-0.5 overflow-auto text-xs" data-testid="portal-request-log">
                {st.requestLog.map((r) => (
                  <li key={r.id} className="text-[var(--clinic-ink)]">
                    {fmt(r.at)} · {r.patientName || '—'} · {r.kind === 'book' ? T('حجز', 'Booking') : T('إلغاء', 'Cancellation')} ·{' '}
                    {r.status === 'done' ? T('نُفّذ', 'Done') : `${T('رُفض', 'Rejected')} (${reasonText(r.reason)})`}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
