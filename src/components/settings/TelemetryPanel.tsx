'use client';

// Settings: the health report this installation sends to LOGOS once a day,
// shown exactly as sent, with the result of the last send.

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw, Send } from 'lucide-react';

interface SendResult {
  ok: boolean;
  code: 'SENT' | 'NOT_CONFIGURED' | 'NO_LICENCE' | 'REFUSED' | 'UNREACHABLE';
  at: string;
  detail?: string;
  licenceStatus?: string;
}

interface TelemetryInfo {
  configured: boolean;
  server: string | null;
  licensed: boolean;
  lastResult: SendResult | null;
  lastReport: unknown;
  lastSuccessAt: string | null;
  preview: unknown;
}

const fmt = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;
};

export function TelemetryPanel({ isAr }: { isAr: boolean }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [info, setInfo] = useState<TelemetryInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/telemetry/clinic', { cache: 'no-store' }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    if (!res?.ok || !data?.ok) {
      setError(T('تعذّر تحميل تقرير الحالة.', 'Could not load the health report.'));
      return;
    }
    setError(null);
    setInfo(data as TelemetryInfo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAr]);

  useEffect(() => {
    void load();
  }, [load]);

  const sendNow = async () => {
    setBusy(true);
    const res = await fetch('/api/telemetry/clinic', { method: 'POST' }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (res?.status === 429) setError(T('أُرسل تقرير قبل أقل من دقيقة.', 'A report was sent less than a minute ago.'));
    else if (!data?.ok) setError(T('تعذّر الإرسال.', 'Could not send.'));
    await load();
  };

  const resultText = (r: SendResult) => {
    switch (r.code) {
      case 'SENT':
        return T('أُرسل بنجاح', 'Sent');
      case 'NOT_CONFIGURED':
        return T('عنوان خادم LOGOS غير مضبوط على هذا الجهاز', 'The LOGOS server address is not set on this computer');
      case 'NO_LICENCE':
        return T('لا يوجد ترخيص مفعّل، فلا يُرسل شيء', 'No activated licence, so nothing is sent');
      case 'REFUSED':
        return T(`رفضه الخادم (${r.detail ?? ''})`, `Refused by the server (${r.detail ?? ''})`);
      default:
        return T('تعذّر الوصول إلى الخادم؛ سيُعاد المحاولة بعد ساعة', 'Server not reachable; it will retry in an hour');
    }
  };

  const shown = info?.lastReport ?? info?.preview;

  return (
    <section className="logos-card space-y-3 p-5" data-testid="telemetry-panel">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Activity className="mt-0.5 h-5 w-5 shrink-0 text-[var(--clinic-accent)]" />
          <div>
            <h2 className="text-sm font-black text-[var(--clinic-ink)]">{T('تقرير الحالة إلى LOGOS', 'Health report to LOGOS')}</h2>
            <p className="mt-0.5 text-xs text-[var(--clinic-secondary)]">
              {T(
                'يُرسل مرة عند التشغيل ثم مرة يومياً، موقّعاً بترخيص العيادة: الإصدار والباقة ووضع التخزين وعدد الأجهزة وآخر مزامنة وأعداد الأخطاء واستخدام الميزات. لا يحتوي على بيانات مرضى أو أسماء أو مبالغ مالية.',
                'Sent once at start and then daily, signed with the clinic licence: version, plan, storage mode, number of devices, last sync, error counts and feature use. It contains no patient data, names or money amounts.'
              )}
            </p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-lg p-1.5 text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]" aria-label={T('تحديث', 'Refresh')}>
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {error && <p className="text-xs font-bold text-[var(--alert-critical)]">{error}</p>}

      {info && (
        <>
          <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-[var(--clinic-secondary)]">{T('الخادم', 'Server')}</dt>
              <dd className="font-bold text-[var(--clinic-ink)]" dir="ltr">{info.server ?? T('غير مضبوط', 'Not set')}</dd>
            </div>
            <div>
              <dt className="text-[var(--clinic-secondary)]">{T('آخر إرسال ناجح', 'Last sent')}</dt>
              <dd className="font-bold text-[var(--clinic-ink)]">{info.lastSuccessAt ? fmt(info.lastSuccessAt) : T('لم يُرسل بعد', 'Not sent yet')}</dd>
            </div>
            <div>
              <dt className="text-[var(--clinic-secondary)]">{T('آخر محاولة', 'Last attempt')}</dt>
              <dd className="font-bold text-[var(--clinic-ink)]" data-testid="telemetry-result">
                {info.lastResult ? `${fmt(info.lastResult.at)} · ${resultText(info.lastResult)}` : T('لا توجد', 'None')}
              </dd>
            </div>
          </dl>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[var(--clinic-ink)]">
                {info.lastReport ? T('آخر تقرير كما أُرسل', 'Last report, exactly as sent') : T('التقرير كما سيُرسل', 'The report as it will be sent')}
              </p>
              <button
                type="button"
                disabled={busy || !info.configured || !info.licensed}
                onClick={() => void sendNow()}
                className="logos-btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                data-testid="telemetry-send"
              >
                <Send className="h-3.5 w-3.5" />
                {T('إرسال الآن', 'Send now')}
              </button>
            </div>
            <pre dir="ltr" className="max-h-72 overflow-auto rounded-xl bg-[var(--clinic-subtle)] p-3 text-[11px] leading-relaxed text-[var(--clinic-ink)]" data-testid="telemetry-json">
              {JSON.stringify(shown, null, 2)}
            </pre>
          </div>
        </>
      )}
    </section>
  );
}
