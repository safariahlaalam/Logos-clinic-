'use client';

// Market intelligence (M1): the clinic's figures beside similar clinics
// (same specialty and governorate). Off until a doctor or admin switches it on;
// a clinic that does not share sees no benchmarks.

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, BarChart3, Minus } from 'lucide-react';
import type { BenchmarkResult, MetricBenchmark, MetricId, MonthTotals } from '@/lib/benchmarks/benchmarks';
import type { BenchmarkSharing } from '@/lib/lan-sync-store';

interface Info {
  configured: boolean;
  minClinics: number;
  sharing: BenchmarkSharing | null;
  preview: { specialty: string; months: MonthTotals[] };
}

const LABELS: Record<MetricId, [string, string, string]> = {
  visits: ['زيارات منجزة', 'Finished visits', ''],
  noShowRatePct: ['نسبة عدم الحضور', 'No-show rate', '%'],
  medianWaitMinutes: ['وسيط الانتظار', 'Median wait', 'min'],
  collectionRatePct: ['نسبة التحصيل', 'Collection rate', '%'],
  avgInvoice_consultation: ['متوسط فاتورة الكشفية', 'Average invoice: consultation', 'IQD'],
  avgInvoice_follow_up: ['متوسط فاتورة المراجعة', 'Average invoice: follow-up', 'IQD'],
  avgInvoice_procedure: ['متوسط فاتورة الإجراءات', 'Average invoice: procedures', 'IQD'],
  avgInvoice_lab: ['متوسط فاتورة المختبر', 'Average invoice: lab', 'IQD'],
  avgInvoice_radiology: ['متوسط فاتورة الأشعة', 'Average invoice: radiology', 'IQD'],
  avgInvoice_medication: ['متوسط فاتورة الأدوية', 'Average invoice: medication', 'IQD'],
  avgInvoice_other: ['متوسط فاتورة أخرى', 'Average invoice: other', 'IQD'],
};

const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : Math.round(n).toLocaleString('en-US'));

export function BenchmarkPanel({ isAr }: { isAr: boolean }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/benchmarks/clinic', { cache: 'no-store' }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    if (data?.ok) setInfo(data as Info);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (action: 'enable' | 'disable' | 'refresh') => {
    if (action === 'enable' && !window.confirm(T('مشاركة المجاميع الشهرية المعروضة مع LOGOS لمقارنتها بعيادات مشابهة؟', 'Share the monthly totals shown with LOGOS to compare with similar clinics?'))) return;
    if (action === 'disable' && !window.confirm(T('إيقاف المشاركة يحذف كل المجاميع التي شاركتها العيادة من خادم LOGOS، ولن تظهر المقارنات بعدها. متابعة؟', 'Stopping deletes every total this clinic shared from the LOGOS server, and benchmarks will no longer show. Continue?'))) return;
    setBusy(true);
    setMessage(null);
    const res = await fetch('/api/benchmarks/clinic', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (res?.status === 429) setMessage(T('حُدّثت قبل أقل من دقيقة.', 'Updated less than a minute ago.'));
    else if (data?.outcome && !data.outcome.ok) setMessage(errorText(data.outcome.code));
    await load();
  };

  const errorText = (code: string) =>
    code === 'UNREACHABLE'
      ? T('تعذّر الوصول إلى خادم LOGOS؛ ستُعاد المحاولة كل ساعة.', 'The LOGOS server could not be reached; it retries every hour.')
      : code === 'NOT_CONFIGURED'
        ? T('عنوان خادم LOGOS غير مضبوط على هذا الجهاز.', 'The LOGOS server address is not set on this computer.')
        : code === 'NO_LICENCE'
          ? T('يلزم ترخيص مفعّل للمشاركة.', 'An activated licence is needed to share.')
          : T(`رفض الخادم الطلب (${code}).`, `The server refused the request (${code}).`);

  if (!info) return null;
  const s = info.sharing;
  const sharing = Boolean(s?.enabled);
  const result: BenchmarkResult | null | undefined = s?.result;

  return (
    <section className="logos-card space-y-3 p-5" data-testid="benchmark-panel" aria-labelledby="benchmark-title">
      <div className="flex items-start gap-2">
        <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--clinic-accent)]" />
        <div className="flex-1">
          <h2 id="benchmark-title" className="text-sm font-black text-[var(--clinic-ink)]">{T('مقارنة بعيادات مشابهة', 'Compared with similar clinics')}</h2>
          <p className="mt-0.5 text-xs text-[var(--clinic-secondary)]">
            {T(
              `عيادات بنفس الاختصاص والمحافظة تشارك مجاميعها الشهرية. تظهر المقارنة فقط عندما يشارك ${info.minClinics} عيادات على الأقل، ولا تُعرض أرقام أي عيادة بعينها.`,
              `Clinics of the same specialty and governorate that share their monthly totals. A comparison shows only when at least ${info.minClinics} clinics share, and no single clinic's figures are ever shown.`
            )}
          </p>
        </div>
      </div>

      {message && <p className="text-xs font-bold text-[var(--alert-critical)]">{message}</p>}
      {s?.lastError && !message && <p className="text-xs text-[var(--clinic-secondary)]">{errorText(s.lastError)}</p>}

      {!sharing && (
        <div className="space-y-2 text-xs text-[var(--clinic-ink)]">
          {s?.withdrawPending ? (
            <p className="font-bold" data-testid="benchmark-withdraw-pending">{T('طُلب حذف المجاميع المشاركة؛ بانتظار تأكيد خادم LOGOS.', 'Deletion of the shared totals requested; waiting for the LOGOS server to confirm.')}</p>
          ) : (
            <p>
              {T(
                'المشاركة متوقفة. عند تفعيلها تُرسل لكل شهر مكتمل (آخر 3 أشهر): عدد الزيارات المنجزة، نسبة عدم الحضور، وسيط الانتظار، نسبة التحصيل، ومتوسط الفاتورة لكل فئة خدمة. لا أسماء ولا بيانات مرضى. يمكنك الإيقاف في أي وقت، فتُحذف كل المجاميع السابقة.',
                'Sharing is off. When on, each complete month (the last 3) sends: finished visits, no-show rate, median wait, collection rate and the average invoice per service category. No names and no patient data. You can stop at any time, and all past totals are deleted.'
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowPreview((v) => !v)} className="rounded-xl border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)]">
              {showPreview ? T('إخفاء ما سيُشارك', 'Hide what would be shared') : T('عرض ما سيُشارك بالضبط', 'Show exactly what would be shared')}
            </button>
            <button type="button" disabled={busy || !info.configured} onClick={() => void act('enable')} className="logos-btn-primary rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50" data-testid="benchmark-enable">
              {T('مشاركة المجاميع ورؤية المقارنة', 'Share totals and see benchmarks')}
            </button>
          </div>
          {!info.configured && <p className="text-[var(--clinic-secondary)]">{errorText('NOT_CONFIGURED')}</p>}
          {showPreview && (
            <pre dir="ltr" className="max-h-64 overflow-auto rounded-xl bg-[var(--clinic-subtle)] p-3 text-[11px] leading-relaxed" data-testid="benchmark-preview">
              {JSON.stringify(info.preview, null, 2)}
            </pre>
          )}
        </div>
      )}

      {sharing && (
        <div className="space-y-2">
          {!result ? (
            <p className="text-xs text-[var(--clinic-secondary)]">{T('لا توجد مقارنة بعد: لم يُرسل شهر مكتمل أو لم يرد الخادم.', 'No comparison yet: no complete month sent or no answer from the server.')}</p>
          ) : (
            <>
              <p className="text-xs text-[var(--clinic-secondary)]">
                {T(`شهر ${result.month} · عيادات نفس الاختصاص في ${result.governorate}`, `Month ${result.month} · clinics of the same specialty in ${result.governorate}`)}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-xs" data-testid="benchmark-table">
                  <thead>
                    <tr className="text-[11px] text-[var(--clinic-secondary)]">
                      <th className="py-1 text-start font-bold">{T('المؤشر', 'Figure')}</th>
                      <th className="py-1 text-end font-bold">{T('عيادتك', 'Your clinic')}</th>
                      <th className="py-1 text-end font-bold">{T('الوسيط', 'Median')}</th>
                      <th className="py-1 text-end font-bold">{T('النصف الأوسط', 'Middle half')}</th>
                      <th className="py-1 text-start font-bold ps-3">{T('موقعك', 'Where you are')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.metrics.filter((m) => m.status === 'ok' || m.mine !== null).map((m) => (
                      <Row key={m.metric} m={m} T={T} />
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => void act('refresh')} className="rounded-xl border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50">
              {T('تحديث الآن', 'Update now')}
            </button>
            <button type="button" disabled={busy} onClick={() => void act('disable')} className="rounded-xl border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold text-[var(--alert-critical)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50" data-testid="benchmark-disable">
              {T('إيقاف المشاركة وحذف المجاميع', 'Stop sharing and delete totals')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Row({ m, T }: { m: MetricBenchmark; T: (ar: string, en: string) => string }) {
  const [ar, en, unit] = LABELS[m.metric];
  const u = unit === 'IQD' ? ' IQD' : unit === '%' ? '%' : unit === 'min' ? T(' د', ' min') : '';
  return (
    <tr className="border-t border-[var(--clinic-border)] align-top">
      <td className="py-1.5 font-bold text-[var(--clinic-ink)]">{T(ar, en)}</td>
      <td className="py-1.5 text-end tabular-nums text-[var(--clinic-ink)]">{m.mine === null ? '—' : `${num(m.mine)}${u}`}</td>
      {m.status === 'ok' ? (
        <>
          <td className="py-1.5 text-end tabular-nums text-[var(--clinic-ink)]">{`${num(m.median)}${u}`}</td>
          <td className="py-1.5 text-end tabular-nums text-[var(--clinic-secondary)]">{`${num(m.p25)}–${num(m.p75)}${u}`}</td>
          <td className="py-1.5 ps-3 text-[var(--clinic-ink)]">
            {m.position === null ? (
              '—'
            ) : (
              <span className="inline-flex items-center gap-1">
                {m.position === 'above' ? <ArrowUp className="h-3.5 w-3.5" /> : m.position === 'below' ? <ArrowDown className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                {m.position === 'above' ? T('أعلى من النصف الأوسط', 'Above the middle half') : m.position === 'below' ? T('أدنى من النصف الأوسط', 'Below the middle half') : T('ضمن النصف الأوسط', 'Within the middle half')}
              </span>
            )}
            <span className="block text-[10px] text-[var(--clinic-secondary)]">{T(`عدد العيادات: ${m.clinics}`, `${m.clinics} clinics`)}</span>
          </td>
        </>
      ) : (
        <td colSpan={3} className="py-1.5 ps-3 text-[var(--clinic-secondary)]">
          {T(`لا توجد بيانات كافية (${m.clinics} من 5 عيادات)`, `Insufficient data (${m.clinics} of 5 clinics)`)}
        </td>
      )}
    </tr>
  );
}
