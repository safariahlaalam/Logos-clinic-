'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  History,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useWhatsAppReminders } from '@/hooks/useWhatsAppReminders';
import type {
  PatientGroupTag,
  ReminderUnit,
  SchedulableAppointment,
  TemplateLang,
  TemplateVariables,
  WeekdayIndex,
  WhatsAppDeliveryRecord,
  WhatsAppDeliveryStatus,
  WhatsAppEventTrigger,
  WhatsAppMessageTemplate,
  WhatsAppReminderRule,
} from '@/lib/whatsapp-reminder-engine';

interface WhatsAppReminderCenterProps {
  appointments: SchedulableAppointment[];
  language?: TemplateLang;
  enableAutoPolling?: boolean;
}

type ActiveTab = 'rules' | 'templates' | 'dispatch' | 'history' | 'consent';

const WEEKDAYS: Array<{ idx: WeekdayIndex; ar: string; en: string }> = [
  { idx: 0, ar: 'أحد', en: 'Sun' },
  { idx: 1, ar: 'إثنين', en: 'Mon' },
  { idx: 2, ar: 'ثلاثاء', en: 'Tue' },
  { idx: 3, ar: 'أربعاء', en: 'Wed' },
  { idx: 4, ar: 'خميس', en: 'Thu' },
  { idx: 5, ar: 'جمعة', en: 'Fri' },
  { idx: 6, ar: 'سبت', en: 'Sat' },
];

const PATIENT_GROUPS: Array<{ id: PatientGroupTag; ar: string; en: string }> = [
  { id: 'all', ar: 'جميع المرضى', en: 'All Patients' },
  { id: 'new_patients', ar: 'مرضى جدد', en: 'New Patients' },
  { id: 'follow_up', ar: 'مراجعة دورية', en: 'Follow-Up' },
  { id: 'chronic', ar: 'أمراض مزمنة', en: 'Chronic Care' },
  { id: 'vip', ar: 'VIP', en: 'VIP' },
  { id: 'pediatrics', ar: 'أطفال', en: 'Pediatrics' },
];

const TEMPLATE_VARIABLES: Array<{
  key: keyof TemplateVariables;
  labelAr: string;
  labelEn: string;
}> = [
  { key: 'patient_name', labelAr: 'اسم المريض', labelEn: 'Patient Name' },
  { key: 'clinic_name', labelAr: 'اسم العيادة', labelEn: 'Clinic Name' },
  { key: 'doctor_name', labelAr: 'اسم الطبيب', labelEn: 'Doctor Name' },
  { key: 'appointment_date', labelAr: 'تاريخ الموعد', labelEn: 'Date' },
  { key: 'appointment_time', labelAr: 'وقت الموعد', labelEn: 'Time' },
  { key: 'clinic_location', labelAr: 'موقع العيادة', labelEn: 'Location' },
  { key: 'contact_info', labelAr: 'رقم التواصل', labelEn: 'Contact Info' },
];

const STATUS_BADGE: Record<
  WhatsAppDeliveryStatus,
  { ar: string; en: string; cls: string }
> = {
  queued: {
    ar: 'بالانتظار',
    en: 'Queued',
    cls: 'bg-slate-500/15 text-[var(--clinic-secondary)]',
  },
  sent: {
    ar: 'تم الإرسال',
    en: 'Sent',
    cls: 'bg-[var(--alert-info-soft)] text-[var(--alert-info)]',
  },
  delivered: {
    ar: 'تم التوصيل',
    en: 'Delivered',
    cls: 'bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-[var(--clinic-accent)]',
  },
  read: {
    ar: 'مقروءة ✓✓',
    en: 'Read ✓✓',
    cls: 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]',
  },
  failed: {
    ar: 'فشل الإرسال',
    en: 'Failed',
    cls: 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]',
  },
  skipped_no_consent: {
    ar: 'بدون موافقة',
    en: 'No Consent',
    cls: 'bg-[var(--alert-warning-soft)] text-[var(--alert-warning)]',
  },
};

type OutboxKind = 'reminder' | 'change' | 'queue' | 'recall' | 'manual';

const KIND_LABEL: Record<OutboxKind, [string, string]> = {
  reminder: ['تذكير', 'Reminder'],
  change: ['تغيير موعد', 'Appointment change'],
  queue: ['الطابور', 'Queue update'],
  recall: ['استدعاء', 'Recall'],
  manual: ['يدوية', 'Manual'],
};

/** One outbox, several reasons: what each message was for. */
function outboxKind(rec: WhatsAppDeliveryRecord): OutboxKind {
  if (rec.purpose === 'recall') return 'recall';
  if (rec.ruleId || rec.trigger === 'appointment_approaching') return 'reminder';
  if (['appointment_postponed', 'appointment_rescheduled', 'time_changed', 'schedule_changed'].includes(rec.trigger)) return 'change';
  if (rec.trigger === 'queue_update') return 'queue';
  return 'manual';
}

/** Plain words for the errors staff can act on. */
const ERROR_TEXT: Record<string, [string, string]> = {
  CLOUD_API_NOT_CONFIGURED: ['الإرسال التلقائي غير مفعّل. أرسلها بنفسك عبر رابط wa.me.', 'Automatic sending is not set up. Send it yourself with the wa.me link.'],
  WHATSAPP_UNITS_EXHAUSTED: ['نفد رصيد رسائل واتساب. لم تُرسل الرسالة ولم يُخصم شيء.', 'No WhatsApp units left. Nothing was sent or charged.'],
  WALLET_UNAVAILABLE: ['تعذر الوصول إلى المحفظة. لم تُرسل الرسالة ولم يُخصم شيء.', 'The wallet could not be reached. Nothing was sent or charged.'],
  INVALID_PHONE: ['رقم الهاتف غير صالح.', 'The phone number is not valid.'],
  NETWORK_ERROR: ['انقطع الاتصال. ستُعاد المحاولة تلقائياً.', 'Connection lost. It will be retried automatically.'],
};

const MODE_LABEL: Record<WhatsAppDeliveryRecord['deliveryMode'], [string, string]> = {
  cloud_template: ['قالب معتمد (يُخصم من الرصيد)', 'Approved template (uses units)'],
  cloud_text: ['رسالة نصية', 'Text message'],
  fallback_manual: ['إرسال يدوي', 'Manual send'],
};

export function WhatsAppReminderCenter({
  appointments,
  language = 'ar',
  enableAutoPolling = true,
}: WhatsAppReminderCenterProps) {
  const isAr = language === 'ar';
  const wa = useWhatsAppReminders(appointments, enableAutoPolling);

  const [tab, setTab] = useState<ActiveTab>('rules');
  const [banner, setBanner] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'failed' | 'sent'>(
    'all'
  );
  const [kindFilter, setKindFilter] = useState<OutboxKind | 'all'>('all');

  // Rule Editor State
  const [ruleName, setRuleName] = useState('');
  const [ruleOffsetValue, setRuleOffsetValue] = useState(2);
  const [ruleOffsetUnit, setRuleOffsetUnit] = useState<ReminderUnit>('hours');
  const [ruleWeekdays, setRuleWeekdays] = useState<WeekdayIndex[]>([
    0, 1, 2, 3, 4, 5, 6,
  ]);
  const [ruleWinStart, setRuleWinStart] = useState('09:00');
  const [ruleWinEnd, setRuleWinEnd] = useState('21:30');
  const [ruleGroups, setRuleGroups] = useState<PatientGroupTag[]>(['all']);
  const [ruleTemplateId, setRuleTemplateId] = useState('tpl-approaching');

  // Template Editor State
  const [editingTpl, setEditingTpl] = useState<WhatsAppMessageTemplate | null>(
    null
  );

  // Individual & Bulk Send State
  const [selectedAptId, setSelectedAptId] = useState('');
  const [sendTrigger, setSendTrigger] = useState<WhatsAppEventTrigger>(
    'appointment_approaching'
  );
  const [sendLang, setSendLang] = useState<TemplateLang>(language);
  const [customText, setCustomText] = useState('');
  const [bulkGroup, setBulkGroup] = useState<PatientGroupTag>('all');
  const [bulkTemplateId, setBulkTemplateId] = useState('tpl-approaching');

  // Config draft synced from server
  const [cfgDraft, setCfgDraft] = useState<Record<string, string | boolean>>({});

  const metrics = useMemo(() => {
    const sent = wa.deliveries.filter((d) =>
      ['sent', 'delivered', 'read'].includes(d.status)
    ).length;
    const failed = wa.deliveries.filter((d) => d.status === 'failed').length;
    const activeRules = wa.rules.filter((r) => r.enabled).length;
    return { sent, failed, activeRules, total: wa.deliveries.length };
  }, [wa.deliveries, wa.rules]);

  const filteredDeliveries = useMemo(() => {
    const byKind = kindFilter === 'all' ? wa.deliveries : wa.deliveries.filter((d) => outboxKind(d) === kindFilter);
    if (historyFilter === 'failed') {
      return byKind.filter((d) => d.status === 'failed');
    }
    if (historyFilter === 'sent') {
      return byKind.filter((d) =>
        ['sent', 'delivered', 'read'].includes(d.status)
      );
    }
    return byKind;
  }, [wa.deliveries, historyFilter, kindFilter]);
  const kindCounts = useMemo(() => {
    const c: Record<OutboxKind, number> = { reminder: 0, change: 0, queue: 0, recall: 0, manual: 0 };
    for (const d of wa.deliveries) c[outboxKind(d)] += 1;
    return c;
  }, [wa.deliveries]);

  const activeSelectedAppointment = useMemo(
    () =>
      appointments.find((a) => a.id === selectedAptId) || appointments[0] || null,
    [appointments, selectedAptId]
  );

  const toggleWeekday = (day: WeekdayIndex) => {
    setRuleWeekdays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort()
    );
  };

  const toggleGroup = (grp: PatientGroupTag) => {
    if (grp === 'all') {
      setRuleGroups(['all']);
      return;
    }
    setRuleGroups((prev) => {
      const withoutAll = prev.filter((g) => g !== 'all');
      const next = withoutAll.includes(grp)
        ? withoutAll.filter((g) => g !== grp)
        : [...withoutAll, grp];
      return next.length === 0 ? ['all'] : next;
    });
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      ruleName.trim() || `${ruleOffsetValue} ${ruleOffsetUnit} before`;
    const res = await wa.mutate({
      action: 'upsert_rule',
      rule: {
        name: label,
        enabled: true,
        offsetValue: ruleOffsetValue,
        offsetUnit: ruleOffsetUnit,
        weekdays: ruleWeekdays,
        sendWindowStart: ruleWinStart,
        sendWindowEnd: ruleWinEnd,
        targetGroups: ruleGroups,
        templateId: ruleTemplateId,
      },
    });
    if (res?.ok) {
      setRuleName('');
      setBanner(
        isAr ? 'تمت إضافة قاعدة التذكير بنجاح.' : 'Reminder rule saved.'
      );
    }
  };

  const handleToggleRule = async (rule: WhatsAppReminderRule) => {
    await wa.mutate({
      action: 'upsert_rule',
      rule: { ...rule, enabled: !rule.enabled },
    });
  };

  const handleRunSweep = async () => {
    const res = await wa.runSchedulerSweep('manual_sweep');
    if (res?.ok && res.log) {
      setBanner(res.log.summary);
    }
  };

  const handleTestConnection = async () => {
    const res = await wa.mutate({ action: 'test_connection' });
    if (res?.ok) {
      setBanner(
        isAr
          ? `متصل بنجاح بـ WhatsApp Cloud API (${res.verifiedName || ''} — ${res.displayPhoneNumber || ''})`
          : `Connected to WhatsApp Cloud API (${res.verifiedName || ''} — ${res.displayPhoneNumber || ''})`
      );
    } else {
      setBanner(res?.error || 'WhatsApp Cloud API connection test failed.');
    }
  };

  const handleSendIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedAppointment) return;
    const res = await wa.mutate({
      action: 'send_individual',
      appointmentId: activeSelectedAppointment.id,
      patientId: activeSelectedAppointment.patientId,
      patientName: activeSelectedAppointment.patientName,
      patientPhone: activeSelectedAppointment.patientPhone,
      appointmentDate: activeSelectedAppointment.appointmentDate,
      appointmentTime: activeSelectedAppointment.appointmentTime,
      trigger: sendTrigger,
      language: sendLang,
      customMessage: customText.trim() || undefined,
    });
    if (res?.ok) {
      setBanner(
        res.record?.status === 'sent'
          ? isAr
            ? `تم إرسال الرسالة إلى ${activeSelectedAppointment.patientName} عبر Cloud API.`
            : `Sent to ${activeSelectedAppointment.patientName} via Cloud API.`
          : res.record?.errorMessage || 'Logged in delivery history.'
      );
    }
  };

  const handleSendBulk = async () => {
    const res = await wa.mutate({
      action: 'send_bulk',
      appointments,
      targetGroup: bulkGroup,
      templateId: bulkTemplateId,
      trigger: 'manual_bulk',
    });
    if (res?.ok && res.stats) {
      setBanner(
        isAr
          ? `الإرسال الجماعي: ${res.stats.sent} ناجحة • ${res.stats.failed} فاشلة • ${res.stats.skippedNoConsent} بدون موافقة • ${res.stats.skippedDuplicate} مكررة`
          : `Bulk dispatch: ${res.stats.sent} sent • ${res.stats.failed} failed • ${res.stats.skippedNoConsent} no consent • ${res.stats.skippedDuplicate} deduplicated`
      );
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl) return;
    const res = await wa.mutate({
      action: 'upsert_template',
      template: editingTpl,
    });
    if (res?.ok) {
      setEditingTpl(null);
      setBanner(isAr ? 'تم حفظ قالب الرسالة.' : 'Template updated.');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wa.config) return;
    const merged = { ...wa.config, ...cfgDraft };
    const res = await wa.mutate({ action: 'update_config', config: merged });
    if (res?.ok) {
      setCfgDraft({});
      setBanner(
        isAr
          ? 'تم حفظ إعدادات واتساب والعيادة.'
          : 'WhatsApp configuration saved.'
      );
    }
  };

  const insertVariableIntoTemplate = (
    field: 'bodyAr' | 'bodyEn',
    varKey: keyof TemplateVariables
  ) => {
    if (!editingTpl) return;
    setEditingTpl({
      ...editingTpl,
      [field]: `${editingTpl[field]} {{${varKey}}}`,
    });
  };

  const cloudReady = Boolean(wa.diagnostics?.cloudApiReady);

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4">
      {/* Top Status & KPI Header (Faithful to Reference Card Hierarchy) */}
      <div className="logos-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-[var(--clinic-accent)]">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-[var(--clinic-ink)]">
                  {isAr
                    ? 'نظام مواعيد وتذكيرات واتساب الذكي (Cloud API)'
                    : 'WhatsApp Appointment & Reminder Engine'}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    cloudReady
                      ? 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]'
                      : 'bg-[var(--alert-warning-soft)] text-[var(--alert-warning)]'
                  }`}
                >
                  {cloudReady ? (
                    <Wifi className="h-3 w-3" />
                  ) : (
                    <WifiOff className="h-3 w-3" />
                  )}
                  <span>
                    {cloudReady
                      ? isAr
                        ? 'Cloud API متصل'
                        : 'Cloud API Active'
                      : isAr
                        ? 'بانتظار مفاتيح Cloud API'
                        : 'Credentials Needed'}
                  </span>
                </span>
              </div>
              <p className="text-xs text-[var(--clinic-secondary)]">
                {isAr
                  ? 'قواعد تذكير متعددة (دقائق/ساعات/أيام) • قوالب عربية وإنجليزية معتمدة • منع التكرار وإعادة المحاولة'
                  : 'Multi-rule reminders (min/hr/day) • AR/EN Meta templates • Deduplication & auto-retry'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={wa.busy}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-xs font-bold text-[var(--clinic-ink)] transition hover:border-[var(--clinic-accent)]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--clinic-accent)]" />
              <span>{isAr ? 'فحص الاتصال' : 'Test API'}</span>
            </button>

            <button
              type="button"
              disabled={wa.busy}
              onClick={handleRunSweep}
              className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${wa.busy ? 'animate-spin' : ''}`}
              />
              <span>
                {isAr ? 'تشغيل المجدول الآن' : 'Run Scheduler Sweep'}
              </span>
            </button>
          </div>
        </div>

        {/* Compact KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2.5">
            <div className="text-[11px] font-semibold text-[var(--clinic-secondary)]">
              {isAr ? 'قواعد التذكير النشطة' : 'Active Rules'}
            </div>
            <div className="mt-0.5 font-mono text-lg font-black text-[var(--clinic-ink)]">
              {metrics.activeRules}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2.5">
            <div className="text-[11px] font-semibold text-[var(--clinic-secondary)]">
              {isAr ? 'رسائل مرسلة / مقروءة' : 'Delivered / Sent'}
            </div>
            <div className="mt-0.5 font-mono text-lg font-black text-[var(--alert-success)]">
              {metrics.sent}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2.5">
            <div className="text-[11px] font-semibold text-[var(--clinic-secondary)]">
              {isAr ? 'رسائل فاشلة (قابلة للإعادة)' : 'Failed (Retryable)'}
            </div>
            <div className="mt-0.5 font-mono text-lg font-black text-[var(--alert-critical)]">
              {metrics.failed}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2.5">
            <div className="text-[11px] font-semibold text-[var(--clinic-secondary)]">
              {isAr ? 'المواعيد الخاضعة للمتابعة' : 'Tracked Appointments'}
            </div>
            <div className="mt-0.5 font-mono text-lg font-black text-[var(--clinic-accent)]">
              {appointments.length}
            </div>
          </div>
        </div>

        {!cloudReady && wa.diagnostics?.missingEnv && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[color-mix(in_srgb,var(--alert-warning)_35%,transparent)] bg-[var(--alert-warning-soft)] px-3.5 py-2.5 text-xs text-[var(--alert-warning)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>
                {isAr
                  ? 'إعداد WhatsApp Business Cloud API المطلوب: '
                  : 'WhatsApp Business Cloud API Setup Required: '}
              </strong>
              <span dir="ltr" className="font-mono">
                {wa.diagnostics.missingEnv.join(', ')}
              </span>
              {' — '}
              {isAr
                ? 'أضفها إلى ملف البيئة على الخادم لتفعيل الإرسال التلقائي الكامل. ستبقى روابط wa.me متاحة كبديل يدوي فوري.'
                : 'Add these to server .env.local to activate automated delivery. Manual wa.me fallbacks remain available.'}
            </div>
          </div>
        )}

        {(banner || wa.lastError) && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] px-3.5 py-2 text-xs font-semibold text-[var(--clinic-accent)]">
            <span>{wa.lastError || banner}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-[11px] opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Horizontal Navigation Row (Single Compact Row) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-1.5">
        {(
          [
            {
              id: 'rules',
              icon: Clock,
              ar: 'قواعد التذكير',
              en: 'Reminder Rules',
            },
            {
              id: 'templates',
              icon: FileText,
              ar: 'قوالب الرسائل (AR/EN)',
              en: 'Templates (AR/EN)',
            },
            {
              id: 'dispatch',
              icon: Send,
              ar: 'إرسال فردي وجماعي',
              en: 'Individual & Bulk',
            },
            {
              id: 'history',
              icon: History,
              ar: 'سجل الإرسال والمحاولات',
              en: 'Delivery & Retries',
            },
            {
              id: 'consent',
              icon: Settings2,
              ar: 'موافقة المرضى والإعدادات',
              en: 'Consent & Config',
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition ${
                active
                  ? 'logos-btn-primary shadow-sm'
                  : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{isAr ? item.ar : item.en}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: MULTI-RULE REMINDER SCHEDULER */}
      {tab === 'rules' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Active Rules List */}
          <div className="logos-card space-y-3 p-4 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[var(--clinic-border)] pb-2.5">
              <h3 className="text-xs font-extrabold text-[var(--clinic-ink)]">
                {isAr
                  ? 'قواعد التذكير المفعّلة للمواعيد (يدعم عدة قواعد لنفس الموعد)'
                  : 'Configured Reminder Rules (Multiple Rules per Appointment)'}
              </h3>
              <span className="rounded-full bg-[var(--clinic-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--clinic-secondary)]">
                {wa.rules.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {wa.rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]/60 p-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-[var(--clinic-ink)]">
                        {rule.name}
                      </span>
                      <span className="rounded-md bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--clinic-accent)]">
                        -{rule.offsetValue} {rule.offsetUnit}
                      </span>
                      <span className="rounded-md bg-[var(--clinic-card)] px-2 py-0.5 font-mono text-[10px] text-[var(--clinic-secondary)]">
                        {rule.sendWindowStart}–{rule.sendWindowEnd}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--clinic-secondary)]">
                      <span>
                        {isAr ? 'الأيام:' : 'Days:'}{' '}
                        {rule.weekdays
                          .map(
                            (d) =>
                              WEEKDAYS.find((w) => w.idx === d)?.[
                                isAr ? 'ar' : 'en'
                              ]
                          )
                          .join('، ')}
                      </span>
                      <span>•</span>
                      <span>
                        {isAr ? 'الفئة:' : 'Groups:'}{' '}
                        {rule.targetGroups.join(', ')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!wa.canConfigure || wa.busy}
                      onClick={() => handleToggleRule(rule)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        rule.enabled
                          ? 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]'
                          : 'bg-slate-500/15 text-[var(--clinic-muted)]'
                      }`}
                    >
                      {rule.enabled
                        ? isAr
                          ? 'مفعّلة'
                          : 'Enabled'
                        : isAr
                          ? 'معطّلة'
                          : 'Paused'}
                    </button>

                    {wa.canConfigure && (
                      <button
                        type="button"
                        onClick={() =>
                          wa.mutate({ action: 'delete_rule', ruleId: rule.id })
                        }
                        className="rounded-lg p-1.5 text-[var(--clinic-muted)] hover:bg-[var(--alert-danger-soft)] hover:text-[var(--alert-critical)]"
                        title={isAr ? 'حذف القاعدة' : 'Delete rule'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Add New Reminder Rule Form */}
          <form
            onSubmit={handleCreateRule}
            className="logos-card space-y-3 p-4 lg:col-span-5"
          >
            <div className="flex items-center gap-2 border-b border-[var(--clinic-border)] pb-2.5">
              <Plus className="h-4 w-4 text-[var(--clinic-accent)]" />
              <h3 className="text-xs font-extrabold text-[var(--clinic-ink)]">
                {isAr ? 'إضافة قاعدة تذكير مخصصة' : 'Add Custom Reminder Rule'}
              </h3>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'اسم القاعدة' : 'Rule Name'}
              </label>
              <input
                type="text"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                placeholder={
                  isAr ? 'مثال: تذكير قبل 30 دقيقة' : 'e.g., 30 minutes before'
                }
                className="logos-input w-full text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'قبل الموعد بـ' : 'Lead Time'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={ruleOffsetValue}
                  onChange={(e) => setRuleOffsetValue(Number(e.target.value))}
                  className="logos-input w-full font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'الوحدة' : 'Unit'}
                </label>
                <select
                  value={ruleOffsetUnit}
                  onChange={(e) =>
                    setRuleOffsetUnit(e.target.value as ReminderUnit)
                  }
                  className="logos-input w-full text-xs"
                >
                  <option value="minutes">{isAr ? 'دقيقة' : 'Minutes'}</option>
                  <option value="hours">{isAr ? 'ساعة' : 'Hours'}</option>
                  <option value="days">{isAr ? 'يوم' : 'Days'}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'بداية نافذة الإرسال' : 'Send Window Start'}
                </label>
                <input
                  type="time"
                  value={ruleWinStart}
                  onChange={(e) => setRuleWinStart(e.target.value)}
                  className="logos-input w-full font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'نهاية نافذة الإرسال' : 'Send Window End'}
                </label>
                <input
                  type="time"
                  value={ruleWinEnd}
                  onChange={(e) => setRuleWinEnd(e.target.value)}
                  className="logos-input w-full font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'أيام الأسبوع المسموحة' : 'Allowed Weekdays'}
              </label>
              <div className="flex flex-wrap gap-1">
                {WEEKDAYS.map((d) => {
                  const active = ruleWeekdays.includes(d.idx);
                  return (
                    <button
                      key={d.idx}
                      type="button"
                      onClick={() => toggleWeekday(d.idx)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'logos-btn-primary'
                          : 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'
                      }`}
                    >
                      {isAr ? d.ar : d.en}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'فئة المرضى المستهدفة' : 'Target Patient Groups'}
              </label>
              <div className="flex flex-wrap gap-1">
                {PATIENT_GROUPS.map((g) => {
                  const active = ruleGroups.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleGroup(g.id)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-[var(--clinic-accent)] ring-1 ring-[color-mix(in_srgb,var(--clinic-accent)_40%,transparent)]'
                          : 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'
                      }`}
                    >
                      {isAr ? g.ar : g.en}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'القالب المرتبط' : 'Linked Template'}
              </label>
              <select
                value={ruleTemplateId}
                onChange={(e) => setRuleTemplateId(e.target.value)}
                className="logos-input w-full text-xs"
              >
                {wa.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={!wa.canConfigure || wa.busy}
              className="logos-btn-primary w-full rounded-xl py-2.5 text-xs font-extrabold disabled:opacity-50"
            >
              {isAr ? 'حفظ قاعدة التذكير' : 'Save Reminder Rule'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: BILINGUAL MESSAGE TEMPLATES */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="logos-card space-y-2.5 p-4 lg:col-span-5">
            <h3 className="border-b border-[var(--clinic-border)] pb-2 text-xs font-extrabold text-[var(--clinic-ink)]">
              {isAr ? 'القوالب المحفوظة' : 'Saved Templates'}
            </h3>
            {wa.templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setEditingTpl({ ...tpl })}
                className={`w-full rounded-xl border p-3 text-start transition ${
                  editingTpl?.id === tpl.id
                    ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)]'
                    : 'border-[var(--clinic-border)] bg-[var(--clinic-subtle)]/50 hover:border-[var(--clinic-accent)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--clinic-ink)]">
                    {tpl.name}
                  </span>
                  <span className="rounded bg-[var(--clinic-card)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--clinic-secondary)]">
                    {tpl.metaTemplateName}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-[var(--clinic-secondary)]">
                  {isAr ? tpl.bodyAr : tpl.bodyEn}
                </p>
              </button>
            ))}
          </div>

          <div className="logos-card p-4 lg:col-span-7">
            {editingTpl ? (
              <form onSubmit={handleSaveTemplate} className="space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--clinic-border)] pb-2">
                  <h3 className="text-xs font-extrabold text-[var(--clinic-ink)]">
                    {isAr ? 'تعديل القالب والمتغيرات' : 'Edit Template & Variables'}
                  </h3>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--clinic-ink)]">
                    <input
                      type="checkbox"
                      checked={editingTpl.useApprovedMetaTemplate}
                      onChange={(e) =>
                        setEditingTpl({
                          ...editingTpl,
                          useApprovedMetaTemplate: e.target.checked,
                        })
                      }
                      className="accent-teal-600"
                    />
                    <span>
                      {isAr
                        ? 'استخدام قالب Meta المعتمد'
                        : 'Use Approved Meta Template'}
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                      {isAr ? 'اسم القالب' : 'Template Title'}
                    </label>
                    <input
                      type="text"
                      value={editingTpl.name}
                      onChange={(e) =>
                        setEditingTpl({ ...editingTpl, name: e.target.value })
                      }
                      className="logos-input w-full text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                      Meta Cloud Template Name
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={editingTpl.metaTemplateName}
                      onChange={(e) =>
                        setEditingTpl({
                          ...editingTpl,
                          metaTemplateName: e.target.value,
                        })
                      }
                      className="logos-input w-full font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Dynamic Variable Insertion Chips */}
                <div>
                  <div className="mb-1 text-[11px] font-bold text-[var(--clinic-secondary)]">
                    {isAr
                      ? 'إدراج متغير ديناميكي في النص العربي:'
                      : 'Insert Dynamic Variable:'}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {TEMPLATE_VARIABLES.map((v) => (
                      <button
                        key={v.key}
                        type="button"
                        onClick={() =>
                          insertVariableIntoTemplate(
                            isAr ? 'bodyAr' : 'bodyEn',
                            v.key
                          )
                        }
                        className="rounded-lg border border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] px-2 py-1 font-mono text-[10px] font-bold text-[var(--clinic-accent)] hover:bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)]"
                      >
                        {`{{${v.key}}}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    النص العربي (Arabic Template)
                  </label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    value={editingTpl.bodyAr}
                    onChange={(e) =>
                      setEditingTpl({ ...editingTpl, bodyAr: e.target.value })
                    }
                    className="logos-input w-full text-xs leading-relaxed"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    English Template
                  </label>
                  <textarea
                    rows={3}
                    dir="ltr"
                    value={editingTpl.bodyEn}
                    onChange={(e) =>
                      setEditingTpl({ ...editingTpl, bodyEn: e.target.value })
                    }
                    className="logos-input w-full text-xs leading-relaxed"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTpl(null)}
                    className="rounded-xl border border-[var(--clinic-border)] px-4 py-2 text-xs font-bold text-[var(--clinic-secondary)]"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={!wa.canConfigure || wa.busy}
                    className="logos-btn-primary rounded-xl px-5 py-2 text-xs font-extrabold"
                  >
                    {isAr ? 'حفظ القالب' : 'Save Template'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center text-xs text-[var(--clinic-muted)]">
                <FileText className="mb-2 h-8 w-8 opacity-40" />
                <p>
                  {isAr
                    ? 'اختر أي قالب من القائمة لتعديل نصوصه العربية والإنجليزية وربطه بقوالب Meta المعتمدة.'
                    : 'Select any template from the list to customize Arabic/English text and Meta Cloud API template parameters.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INDIVIDUAL & BULK DISPATCH */}
      {tab === 'dispatch' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleSendIndividual}
            className="logos-card space-y-3 p-4 lg:col-span-6"
          >
            <div className="flex items-center gap-2 border-b border-[var(--clinic-border)] pb-2">
              <Send className="h-4 w-4 text-[var(--clinic-accent)]" />
              <h3 className="text-xs font-extrabold text-[var(--clinic-ink)]">
                {isAr
                  ? 'إرسال إشعار فردي لمريض محدد'
                  : 'Send Individual Patient Notification'}
              </h3>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                {isAr ? 'اختر الموعد / المريض' : 'Select Appointment'}
              </label>
              <select
                value={activeSelectedAppointment?.id || ''}
                onChange={(e) => setSelectedAptId(e.target.value)}
                className="logos-input w-full text-xs"
              >
                {appointments.length === 0 ? (
                  <option value="">
                    {isAr ? 'لا توجد مواعيد حالية' : 'No appointments available'}
                  </option>
                ) : (
                  appointments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.patientName} ({a.patientPhone || 'No phone'}) —{' '}
                      {a.appointmentDate} {a.appointmentTime}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'نوع الإشعار' : 'Event Type'}
                </label>
                <select
                  value={sendTrigger}
                  onChange={(e) =>
                    setSendTrigger(e.target.value as WhatsAppEventTrigger)
                  }
                  className="logos-input w-full text-xs"
                >
                  <option value="appointment_approaching">
                    {isAr ? 'تذكير باقتراب الموعد' : 'Approaching Reminder'}
                  </option>
                  <option value="appointment_postponed">
                    {isAr ? 'تأجيل الموعد' : 'Appointment Postponed'}
                  </option>
                  <option value="appointment_rescheduled">
                    {isAr ? 'إعادة جدولة الموعد' : 'Appointment Rescheduled'}
                  </option>
                  <option value="queue_update">
                    {isAr ? 'تحديث الطابور / الوقت' : 'Queue / Time Update'}
                  </option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'لغة الرسالة' : 'Language'}
                </label>
                <select
                  value={sendLang}
                  onChange={(e) => setSendLang(e.target.value as TemplateLang)}
                  className="logos-input w-full text-xs"
                >
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                {isAr
                  ? 'رسالة مخصصة (اختياري — اتركها فارغة لاستخدام القالب المعتمد)'
                  : 'Custom Message Override (Optional)'}
              </label>
              <textarea
                rows={3}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder={
                  isAr
                    ? 'اكتب رسالة خاصة أو اتركه فارغاً لاستخدام قالب الموعد...'
                    : 'Leave blank to use approved template...'
                }
                className="logos-input w-full text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={!activeSelectedAppointment || wa.busy}
              className="logos-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{isAr ? 'إرسال الآن' : 'Send Notification Now'}</span>
            </button>
          </form>

          {/* Bulk Reminders Panel */}
          <div className="logos-card flex flex-col justify-between space-y-4 p-4 lg:col-span-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 border-b border-[var(--clinic-border)] pb-2">
                <BellRing className="h-4 w-4 text-[var(--clinic-accent)]" />
                <h3 className="text-xs font-extrabold text-[var(--clinic-ink)]">
                  {isAr
                    ? 'إرسال تذكيرات جماعية لجميع المرضى المؤهلين'
                    : 'Bulk Reminders to All Eligible Patients'}
                </h3>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'تصفية الفئة المستهدفة' : 'Filter Patient Group'}
                </label>
                <select
                  value={bulkGroup}
                  onChange={(e) =>
                    setBulkGroup(e.target.value as PatientGroupTag)
                  }
                  className="logos-input w-full text-xs"
                >
                  {PATIENT_GROUPS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? g.ar : g.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                  {isAr ? 'القالب المستخدم' : 'Template'}
                </label>
                <select
                  value={bulkTemplateId}
                  onChange={(e) => setBulkTemplateId(e.target.value)}
                  className="logos-input w-full text-xs"
                >
                  {wa.templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3 text-xs text-[var(--clinic-secondary)]">
                {isAr
                  ? 'يحترم النظام تلقائياً موافقة المريض (Consent) ويمنع إرسال رسائل مكررة لنفس الموعد.'
                  : 'Automatically enforces patient consent preferences and prevents duplicate messages for the same appointment.'}
              </div>
            </div>

            <button
              type="button"
              disabled={appointments.length === 0 || wa.busy}
              onClick={handleSendBulk}
              className="logos-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold disabled:opacity-50"
            >
              <Users className="h-4 w-4" />
              <span>
                {isAr
                  ? `إرسال جماعي (${appointments.length} موعد)`
                  : `Send Bulk Reminders (${appointments.length})`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: DELIVERY MANAGEMENT, RETRIES & SCHEDULER LOGS */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="logos-card space-y-1 p-4 text-[11px] text-[var(--clinic-secondary)]">
            <p className="text-xs font-extrabold text-[var(--clinic-ink)]">
              {isAr ? 'صندوق الرسائل الموحّد' : 'One outbox'}
            </p>
            <p>
              {isAr
                ? 'كل رسائل العيادة هنا: التذكيرات، وإشعارات تغيير المواعيد، والاستدعاء، والرسائل اليدوية. القوالب المعتمدة تُخصم من رصيد واتساب عند قبولها فقط، ولا يُخصم شيء عند الفشل. من أرسل "إيقاف" لا تصله أي رسالة حتى يرسل "تفعيل".'
                : 'Every clinic message is here: reminders, appointment changes, recalls and manual messages. Approved templates use WhatsApp units only when accepted; nothing is charged on failure. Anyone who replied STOP gets nothing until they reply START.'}
            </p>
            <p>
              {isAr
                ? 'يستطيع المرضى الحجز بأنفسهم بإرسال "حجز" إلى رقم العيادة: تُعرض عليهم أقرب المواعيد الفارغة من جدول العيادة، ويظهر الحجز مباشرة في الاستقبال. "موعدي" يعرض موعدهم، و"إلغاء" يلغيه بعد التأكيد.'
                : 'Patients can book themselves by sending "book" to the clinic number: they are offered the next free slots from the clinic schedule and the booking appears in reception at once. "my booking" shows it and "cancel" cancels it after confirmation.'}
            </p>
          </div>
          <div className="logos-card p-4">
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {(['all', 'reminder', 'change', 'recall', 'queue', 'manual'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    kindFilter === k ? 'logos-btn-primary' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'
                  }`}
                >
                  {k === 'all' ? (isAr ? 'كل الأنواع' : 'All kinds') : KIND_LABEL[k][isAr ? 0 : 1]}
                  {k !== 'all' && <span className="ms-1 opacity-70">{kindCounts[k]}</span>}
                </button>
              ))}
            </div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(['all', 'sent', 'failed'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setHistoryFilter(f)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      historyFilter === f
                        ? 'logos-btn-primary'
                        : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'
                    }`}
                  >
                    {f === 'all'
                      ? isAr
                        ? 'الكل'
                        : 'All'
                      : f === 'sent'
                        ? isAr
                          ? 'المرسلة'
                          : 'Delivered'
                        : isAr
                          ? 'الفاشلة'
                          : 'Failed'}
                  </button>
                ))}
              </div>

              {metrics.failed > 0 && (
                <button
                  type="button"
                  disabled={wa.busy}
                  onClick={() => wa.mutate({ action: 'retry_failed' })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>
                    {isAr ? 'إعادة محاولة الكل' : 'Retry All Failed'}
                  </span>
                </button>
              )}
            </div>

            {filteredDeliveries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--clinic-border)] py-10 text-center text-xs text-[var(--clinic-muted)]">
                {isAr
                  ? 'لا توجد سجلات إرسال مطابقة حالياً.'
                  : 'No delivery records matching this filter.'}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredDeliveries.map((rec) => {
                  const st = STATUS_BADGE[rec.status];
                  return (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]/50 p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-[var(--clinic-ink)]">
                            {rec.patientName}
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono text-[11px] text-[var(--clinic-secondary)]"
                          >
                            {rec.toPhone}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${st.cls}`}
                          >
                            {isAr ? st.ar : st.en}
                          </span>
                          <span className="rounded bg-[var(--clinic-card)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--clinic-secondary)]">
                            {KIND_LABEL[outboxKind(rec)][isAr ? 0 : 1]}
                          </span>
                          <span className="rounded bg-[var(--clinic-card)] px-1.5 py-0.5 text-[10px] text-[var(--clinic-muted)]">
                            {MODE_LABEL[rec.deliveryMode]?.[isAr ? 0 : 1] ?? rec.deliveryMode}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-[11px] text-[var(--clinic-secondary)]">
                          {rec.renderedText}
                        </p>
                        {rec.errorMessage && (
                          <p className="text-[11px] font-semibold text-[var(--alert-critical)]">
                            {rec.errorCode && ERROR_TEXT[rec.errorCode]
                              ? ERROR_TEXT[rec.errorCode][isAr ? 0 : 1]
                              : `${rec.errorCode ? `[${rec.errorCode}] ` : ''}${rec.errorMessage}`}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {rec.status === 'failed' &&
                          rec.errorCode !== 'CLINIC_PROFILE_INCOMPLETE' && (
                          <button
                            type="button"
                            disabled={wa.busy}
                            onClick={() =>
                              wa.mutate({
                                action: 'retry_failed',
                                recordId: rec.id,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--alert-warning-soft)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--alert-warning)] hover:bg-[var(--alert-warning-soft)]"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>{isAr ? 'إعادة' : 'Retry'}</span>
                          </button>
                        )}

                        {rec.waMeFallbackUrl && (
                        <a
                          href={rec.waMeFallbackUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--clinic-ink)] hover:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)]"
                        >
                          <ExternalLink className="h-3 w-3 text-[var(--clinic-accent)]" />
                          <span>wa.me</span>
                        </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Scheduler Audit Logs */}
          {wa.scheduleLogs.length > 0 && (
            <div className="logos-card p-4">
              <h3 className="mb-2.5 text-xs font-extrabold text-[var(--clinic-ink)]">
                {isAr ? 'سجل دورات المجدول التلقائي' : 'Scheduler Execution Logs'}
              </h3>
              <div className="space-y-1.5">
                {wa.scheduleLogs.slice(0, 8).map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--clinic-subtle)] px-3 py-2 text-[11px]"
                  >
                    <span className="font-medium text-[var(--clinic-ink)]">
                      {log.summary}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--clinic-muted)]">
                      {new Date(log.executedAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: PATIENT CONSENT & CLINIC WHATSAPP CONFIG */}
      {tab === 'consent' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Patient Consent Manager */}
          <div className="logos-card space-y-3 p-4 lg:col-span-6">
            <h3 className="border-b border-[var(--clinic-border)] pb-2 text-xs font-extrabold text-[var(--clinic-ink)]">
              {isAr
                ? 'موافقة المرضى وتفضيلات التواصل'
                : 'Patient Consent & Communication Preferences'}
            </h3>
            <div className="space-y-2">
              {appointments.length === 0 ? (
                <p className="text-xs text-[var(--clinic-muted)]">
                  {isAr
                    ? 'ستظهر قائمة المرضى هنا بمجرد تسجيل مواعيد.'
                    : 'Patients will appear here as appointments are registered.'}
                </p>
              ) : (
                appointments.map((apt) => {
                  const pref = wa.preferences.find(
                    (p) =>
                      p.patientId === apt.patientId ||
                      p.phone.endsWith(apt.patientPhone.slice(-8))
                  );
                  const optedIn =
                    pref !== undefined
                      ? pref.consentOptIn
                      : apt.whatsappConsent !== false;
                  const prefLang = pref?.preferredLanguage || 'ar';

                  return (
                    <div
                      key={apt.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]/50 px-3 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[var(--clinic-ink)]">
                          {apt.patientName}
                        </div>
                        <div
                          dir="ltr"
                          className="font-mono text-[10px] text-[var(--clinic-secondary)]"
                        >
                          {apt.patientPhone || 'No phone'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={prefLang}
                          onChange={(e) =>
                            wa.updatePatientConsent({
                              patientId: apt.patientId,
                              patientName: apt.patientName,
                              phone: apt.patientPhone,
                              consentOptIn: optedIn,
                              preferredLanguage: e.target.value as TemplateLang,
                            })
                          }
                          className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1 text-[11px] font-bold"
                        >
                          <option value="ar">AR</option>
                          <option value="en">EN</option>
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            wa.updatePatientConsent({
                              patientId: apt.patientId,
                              patientName: apt.patientName,
                              phone: apt.patientPhone,
                              consentOptIn: !optedIn,
                              preferredLanguage: prefLang,
                            })
                          }
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                            optedIn
                              ? 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]'
                              : 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>
                            {optedIn
                              ? isAr
                                ? 'موافق'
                                : 'Opted In'
                              : isAr
                                ? 'موقوف'
                                : 'Opted Out'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Clinic Cloud API & Dynamic Variable Defaults */}
          {wa.config && (
            <form
              onSubmit={handleSaveConfig}
              className="logos-card space-y-3 p-4 lg:col-span-6"
            >
              <h3 className="border-b border-[var(--clinic-border)] pb-2 text-xs font-extrabold text-[var(--clinic-ink)]">
                {isAr
                  ? 'بيانات العيادة وإعدادات Meta Cloud API'
                  : 'Clinic Variables & Meta Cloud API Settings'}
              </h3>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    Clinic Name (AR)
                  </label>
                  <input
                    type="text"
                    value={String(cfgDraft.clinicNameAr ?? wa.config.clinicNameAr)}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, clinicNameAr: e.target.value }))
                    }
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    Clinic Name (EN)
                  </label>
                  <input
                    type="text"
                    value={String(cfgDraft.clinicNameEn ?? wa.config.clinicNameEn)}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, clinicNameEn: e.target.value }))
                    }
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    Doctor Name (AR)
                  </label>
                  <input
                    type="text"
                    value={String(cfgDraft.doctorNameAr ?? wa.config.doctorNameAr)}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, doctorNameAr: e.target.value }))
                    }
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={String(cfgDraft.contactInfo ?? wa.config.contactInfo)}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, contactInfo: e.target.value }))
                    }
                    className="logos-input w-full font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    Clinic Location (AR)
                  </label>
                  <input
                    type="text"
                    value={String(
                      cfgDraft.clinicLocationAr ?? wa.config.clinicLocationAr
                    )}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        clinicLocationAr: e.target.value,
                      }))
                    }
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    Meta Phone Number ID
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={String(
                      cfgDraft.phoneNumberId ?? wa.config.phoneNumberId
                    )}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        phoneNumberId: e.target.value,
                      }))
                    }
                    placeholder="e.g. 42910482910482"
                    className="logos-input w-full font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                    Business Account ID (WABA)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={String(
                      cfgDraft.businessAccountId ?? wa.config.businessAccountId
                    )}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        businessAccountId: e.target.value,
                      }))
                    }
                    className="logos-input w-full font-mono text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-bold text-[var(--clinic-ink)]">
                <input
                  type="checkbox"
                  checked={Boolean(
                    cfgDraft.autoSchedulerEnabled ??
                      wa.config.autoSchedulerEnabled
                  )}
                  onChange={(e) =>
                    setCfgDraft((p) => ({
                      ...p,
                      autoSchedulerEnabled: e.target.checked,
                    }))
                  }
                  className="accent-teal-600"
                />
                <span>
                  {isAr
                    ? 'تفعيل الفحص التلقائي للجدول كل دقيقة أثناء فتح العيادة'
                    : 'Enable automatic 60-second reminder sweep while clinic is open'}
                </span>
              </label>

              <button
                type="submit"
                disabled={!wa.canConfigure || wa.busy}
                className="logos-btn-primary w-full rounded-xl py-2.5 text-xs font-extrabold disabled:opacity-50"
              >
                {isAr ? 'حفظ الإعدادات' : 'Save Configuration'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export default WhatsAppReminderCenter;
