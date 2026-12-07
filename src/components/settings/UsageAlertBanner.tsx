'use client';

// In-app usage alerts at 80 / 90 / 100 % of the AI and WhatsApp balances.
// Reads the clinic's own subscription summary (server-computed levels); can be
// dismissed per level for this browser session, and reappears at the next level.

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

type Level = 0 | 80 | 90 | 100;
interface Alerts {
  ai: Level;
  whatsapp: Level;
  walletUnavailable?: boolean;
}

const POLL_MS = 5 * 60_000;
const DISMISS_KEY = 'logos-usage-alert-dismissed';

function readDismissed(): Record<string, true> {
  try {
    return JSON.parse(sessionStorage.getItem(DISMISS_KEY) || '{}');
  } catch {
    return {};
  }
}

export function UsageAlertBanner({ isAr, onOpenUsage }: { isAr: boolean; onOpenUsage?: () => void }) {
  const [alerts, setAlerts] = useState<Alerts | null>(null);
  const [dismissed, setDismissed] = useState<Record<string, true>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/subscription', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.ok && json.alerts) setAlerts(json.alerts as Alerts);
    } catch {
      // offline: keep the last known state
    }
  }, []);

  useEffect(() => {
    setDismissed(readDismissed());
    void load();
    const id = window.setInterval(load, POLL_MS);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  if (!alerts) return null;

  const items: Array<{ key: string; level: Level; text: string }> = [];
  if (alerts.walletUnavailable) {
    items.push({
      key: 'wallet-unavailable',
      level: 100,
      text: isAr
        ? 'تعذر الوصول إلى رصيد الاستخدام؛ خدمات الذكاء الاصطناعي ورسائل التذكير الآلية متوقفة مؤقتاً. بقية النظام يعمل.'
        : 'The usage balance cannot be reached; AI and automatic reminders are paused for now. Everything else works.',
    });
  }
  const add = (kind: 'ai' | 'whatsapp', level: Level) => {
    if (!level) return;
    const name = kind === 'ai' ? (isAr ? 'رصيد الذكاء الاصطناعي' : 'AI balance') : isAr ? 'رصيد واتساب' : 'WhatsApp balance';
    const text =
      level === 100
        ? kind === 'ai'
          ? isAr
            ? 'نفد رصيد الذكاء الاصطناعي. اشترِ رصيداً إضافياً أو انتظر التجديد الشهري لمتابعة استخدام خدمات الذكاء الاصطناعي. بقية النظام يعمل بشكل طبيعي.'
            : 'Your AI usage balance has been exhausted. Purchase additional credits or wait for your monthly renewal to continue using AI services.'
          : isAr
          ? 'نفد رصيد واتساب: توقفت رسائل التذكير الآلية. سجل الرسائل محفوظ والإرسال اليدوي متاح.'
          : 'WhatsApp balance exhausted: automatic reminders are paused. History is kept and manual sending works.'
        : isAr
        ? `استُهلك ${level}% من ${name} الشهري.`
        : `${level}% of the monthly ${name} has been used.`;
    items.push({ key: `${kind}-${level}`, level, text });
  };
  add('ai', alerts.ai);
  add('whatsapp', alerts.whatsapp);

  const visible = items.filter((i) => !dismissed[i.key]);
  if (visible.length === 0) return null;

  const dismiss = (key: string) => {
    const next = { ...readDismissed(), [key]: true as const };
    try {
      sessionStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      // storage blocked: dismiss for this render only
    }
    setDismissed(next);
  };

  return (
    <div className="space-y-2" role="status" aria-live="polite">
      {visible.map((i) => (
        <div
          key={i.key}
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            i.level === 100
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1 font-bold leading-relaxed">
            <span className="me-1 rounded-full bg-white/60 px-1.5 py-0.5 text-[10px] dark:bg-black/20">
              {i.level === 100 ? (isAr ? 'عاجل' : 'Action needed') : isAr ? 'تنبيه' : 'Notice'}
            </span>
            {i.text}
          </span>
          {onOpenUsage && (
            <button type="button" onClick={onOpenUsage} className="shrink-0 rounded-lg px-2 py-0.5 font-bold underline-offset-2 hover:underline">
              {isAr ? 'عرض الرصيد' : 'View balance'}
            </button>
          )}
          <button type="button" onClick={() => dismiss(i.key)} aria-label={isAr ? 'إخفاء' : 'Dismiss'} className="shrink-0 rounded p-0.5 hover:bg-black/5">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
