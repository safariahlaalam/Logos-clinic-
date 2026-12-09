'use client';

// Financial Performance & Forecasting: one module for performance, profit and
// loss, revenue, expenses, forecasts and the financial assistant. Owners and
// doctors only; the server strips these figures for other roles and refuses
// the financial assistant to them.

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, LineChart, MessageCircle, PieChart } from 'lucide-react';
import { AgentChat, type AgentChatState } from '@/components/ai/AgentChat';

export type FinanceTab = 'performance' | 'profit';

const SUGGESTED: Array<[string, string]> = [
  ['هل العيادة في وضع مالي جيد؟', 'Is the clinic doing well financially?'],
  ['هل المصاريف تزداد؟', 'Are costs going up?'],
  ['أين يذهب معظم المال؟', 'Where does most of the money go?'],
  ['هل الدخل يتحسن أم ينخفض؟', 'Is income improving or falling?'],
  ['ماذا أفعل لأحسّن الربح؟', 'What can I do to improve profit?'],
  ['هل هناك مصاريف غير ضرورية؟', 'Are there unnecessary costs?'],
];

export function FinancialPerformanceModule({
  isAr,
  tab,
  onTab,
  performance,
  profit,
  openChatSignal = 0,
  onChatStateChange,
}: {
  isAr: boolean;
  tab: FinanceTab;
  onTab: (t: FinanceTab) => void;
  /** Revenue, expenses, staff costs and trends. */
  performance: React.ReactNode;
  /** Profit and loss, margins, forecast, break-even and the price list. */
  profit: React.ReactNode;
  /** Increases each time the floating assistant is pressed on this page: opens and shows the chat. */
  openChatSignal?: number;
  onChatStateChange?: (s: AgentChatState) => void;
}) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [chatOpen, setChatOpen] = useState(true);
  const chatRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openChatSignal) return;
    setChatOpen(true);
    requestAnimationFrame(() => {
      chatRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      chatRef.current?.querySelector<HTMLElement>('textarea, input')?.focus();
    });
  }, [openChatSignal]);
  const tabs: Array<[FinanceTab, string, string, React.ComponentType<{ className?: string }>]> = [
    ['performance', 'الأداء والمصاريف', 'Performance & expenses', LineChart],
    ['profit', 'الربح والخسارة والتوقعات', 'Profit, loss & forecast', PieChart],
  ];

  return (
    <div className="space-y-4" data-testid="finance-module">
      <div className="logos-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h1 className="text-lg font-black text-[var(--clinic-ink)]">{T('الأداء المالي والتوقعات', 'Financial Performance & Forecasting')}</h1>
          <p className="mt-0.5 text-xs text-[var(--clinic-secondary)]">
            {T('الإيرادات والمصاريف والربح والتوقعات في مكان واحد. للمالك والطبيب فقط.', 'Revenue, expenses, profit and forecasts in one place. Owner and doctor only.')}
          </p>
        </div>
        <div role="tablist" className="flex rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-1">
          {tabs.map(([id, ar, en, Icon]) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={tab === id}
              onClick={() => onTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                tab === id ? 'logos-btn-primary shadow-sm' : 'text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {T(ar, en)}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel">{tab === 'performance' ? performance : profit}</div>

      {/* The financial assistant: a chat docked at the bottom of the module. */}
      <section
        ref={chatRef}
        data-testid="finance-chat"
        className="sticky bottom-2 z-20 overflow-hidden rounded-3xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] shadow-clinical-lg"
        aria-label={T('المساعد المالي', 'Finance assistant')}
      >
        <button
          type="button"
          onClick={() => setChatOpen((o) => !o)}
          aria-expanded={chatOpen}
          className="flex w-full items-center gap-2 px-4 py-2.5 text-start"
        >
          <MessageCircle className="h-4 w-4 text-[var(--clinic-accent)]" />
          <span className="text-sm font-black text-[var(--clinic-ink)]">{T('اسأل عن أموال عيادتك', 'Ask about your clinic’s money')}</span>
          <span className="hidden text-[11px] text-[var(--clinic-secondary)] sm:inline">
            {T('· إجابات مبسطة من بيانات العيادة، لا تغيّر أي سجل', '· Plain answers from the clinic’s records; changes nothing')}
          </span>
          {chatOpen ? <ChevronDown className="ms-auto h-4 w-4" /> : <ChevronUp className="ms-auto h-4 w-4" />}
        </button>
        {chatOpen && (
          <AgentChat
            agent="finance_chat"
            isAr={isAr}
            suggestions={SUGGESTED}
            storageKey="logos_finance_chat_v1"
            placeholder={['مثال: لماذا قلّ الربح هذا الشهر؟', 'e.g. Why is profit lower this month?']}
            onStateChange={onChatStateChange}
            className="h-[min(380px,45vh)] border-t border-[var(--clinic-border)]"
          />
        )}
      </section>
    </div>
  );
}
