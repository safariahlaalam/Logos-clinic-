import {
  DOCUMENTS,
  PersistentDocument,
  isLocalStorage,
} from '@/lib/persistence/document-store';
import { UsageExhaustedError, beginWhatsAppTemplateCharge } from '@/lib/wallet/usage-gate';
import { whatsappTemplateUnits } from '@/lib/wallet/unit-rates';
import type { Charge } from '@/lib/wallet/gate-core';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { nextDeliveryStatus, phoneKey, resolveConsent } from '@/lib/whatsapp/outbox-rules';

/** The clinic patient file's WhatsApp consent for this person, if they are a patient. */
function clinicPatientConsent(patientId: string | undefined, phone: string): boolean | undefined {
  const key = phoneKey(phone);
  const patients = lanSyncStore.getSnapshot().patients;
  const p = (patientId && patients.find((x) => x.id === patientId)) || (key ? patients.find((x) => phoneKey(x.phone) === key) : undefined);
  return p ? p.whatsappConsent : undefined;
}

export type ReminderUnit = 'minutes' | 'hours' | 'days';
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun ... 6 = Sat
export type TemplateLang = 'ar' | 'en';
export type PatientGroupTag =
  | 'all'
  | 'new_patients'
  | 'follow_up'
  | 'chronic'
  | 'vip'
  | 'pediatrics';

export type WhatsAppEventTrigger =
  | 'appointment_approaching'
  | 'appointment_postponed'
  | 'appointment_rescheduled'
  | 'time_changed'
  | 'schedule_changed'
  | 'queue_update'
  | 'manual_individual'
  | 'manual_bulk';

export type WhatsAppDeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'skipped_no_consent';

export interface WhatsAppClinicConfig {
  clinicId: string;
  clinicNameAr: string;
  clinicNameEn: string;
  doctorNameAr: string;
  doctorNameEn: string;
  clinicLocationAr: string;
  clinicLocationEn: string;
  contactInfo: string;
  phoneNumberId: string;
  businessAccountId: string;
  apiVersion: string;
  defaultLanguage: TemplateLang;
  quietHoursStart: string; // HH:MM
  quietHoursEnd: string;   // HH:MM
  autoSchedulerEnabled: boolean;
  schedulerIntervalSeconds: number;
}

export interface WhatsAppMessageTemplate {
  id: string;
  name: string;
  trigger: WhatsAppEventTrigger;
  bodyAr: string;
  bodyEn: string;
  /** Official Meta approved template name (required outside 24h window) */
  metaTemplateName: string;
  metaLanguageCodeAr: string;
  metaLanguageCodeEn: string;
  useApprovedMetaTemplate: boolean;
  /** Ordered variable keys matching {{1}}, {{2}}, ... in the Meta template */
  metaParameterOrder: Array<keyof TemplateVariables>;
  updatedAt: string;
}

export interface WhatsAppReminderRule {
  id: string;
  name: string;
  enabled: boolean;
  offsetValue: number;
  offsetUnit: ReminderUnit;
  weekdays: WeekdayIndex[];
  /** Optional HH:MM window restricting when reminders can fire */
  sendWindowStart: string;
  sendWindowEnd: string;
  /** Optional exact daily sending time (HH:MM) for day-based rules */
  specificSendTime?: string;
  targetGroups: PatientGroupTag[];
  templateId: string;
  customMessageOverride?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatientWhatsAppPreference {
  patientKey: string; // normalized phone or patientId
  patientId?: string;
  patientName: string;
  phone: string;
  consentOptIn: boolean;
  preferredLanguage: TemplateLang;
  groups: PatientGroupTag[];
  optedOutAt?: string;
  updatedAt: string;
}

export interface WhatsAppDeliveryRecord {
  id: string;
  idempotencyKey: string;
  wamid?: string;
  clinicId: string;
  appointmentId?: string;
  patientId?: string;
  patientName: string;
  toPhone: string;
  trigger: WhatsAppEventTrigger;
  ruleId?: string;
  ruleName?: string;
  templateId?: string;
  language: TemplateLang;
  renderedText: string;
  deliveryMode: 'cloud_template' | 'cloud_text' | 'fallback_manual';
  status: WhatsAppDeliveryStatus;
  attempts: number;
  maxAttempts: number;
  errorCode?: string;
  errorMessage?: string;
  waMeFallbackUrl: string;
  createdAt: string;
  updatedAt: string;
  nextRetryAt?: string;
  /** Why it was sent, when the trigger alone does not say (a patient recall). */
  purpose?: 'recall';
}

export interface WhatsAppScheduleRunLog {
  id: string;
  executedAt: string;
  triggeredBy: 'auto_scheduler' | 'manual_sweep' | 'cron_api';
  evaluatedAppointments: number;
  matchedRules: number;
  sentCount: number;
  skippedDuplicateCount: number;
  skippedNoConsentCount: number;
  failedCount: number;
  retriedCount: number;
  summary: string;
}

export interface TemplateVariables {
  patient_name: string;
  clinic_name: string;
  doctor_name: string;
  appointment_date: string;
  appointment_time: string;
  clinic_location: string;
  contact_info: string;
  queue_position?: string;
  reason?: string;
}

export interface SchedulableAppointment {
  id: string;
  patientId?: string;
  patientName: string;
  patientPhone: string;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:MM
  status: string;
  visitKind?: string;
  queueNumber?: number;
  patientGroups?: PatientGroupTag[];
  whatsappConsent?: boolean;
  preferredLanguage?: TemplateLang;
}

interface PersistedWhatsAppState {
  config: WhatsAppClinicConfig;
  rules: WhatsAppReminderRule[];
  templates: WhatsAppMessageTemplate[];
  preferences: Record<string, PatientWhatsAppPreference>;
  deliveries: WhatsAppDeliveryRecord[];
  scheduleLogs: WhatsAppScheduleRunLog[];
}


export function normalizeWhatsAppPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('07') && digits.length === 11) return `964${digits.slice(1)}`;
  if (digits.startsWith('7') && digits.length === 10) return `964${digits}`;
  return digits;
}

export function buildWaMeUrl(phone: string, text: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function offsetToMinutes(value: number, unit: ReminderUnit): number {
  const safe = Math.max(1, Math.floor(Number(value) || 1));
  if (unit === 'days') return safe * 1440;
  if (unit === 'hours') return safe * 60;
  return safe;
}

export function interpolateTemplate(
  templateBody: string,
  vars: TemplateVariables
): string {
  return templateBody.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = vars[key as keyof TemplateVariables];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

function getDefaultTemplates(): WhatsAppMessageTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tpl-approaching',
      name: 'Appointment Reminder / تذكير بموعد قادم',
      trigger: 'appointment_approaching',
      bodyAr:
        'مرحباً {{patient_name}}، تذكير بموعدك في {{clinic_name}} مع {{doctor_name}} بتاريخ {{appointment_date}} الساعة {{appointment_time}}.\nالموقع: {{clinic_location}}\nللاستفسار: {{contact_info}}',
      bodyEn:
        'Hello {{patient_name}}, this is a reminder for your appointment at {{clinic_name}} with {{doctor_name}} on {{appointment_date}} at {{appointment_time}}.\nLocation: {{clinic_location}}\nContact: {{contact_info}}',
      metaTemplateName: 'logos_appointment_reminder',
      metaLanguageCodeAr: 'ar',
      metaLanguageCodeEn: 'en_US',
      useApprovedMetaTemplate: true,
      metaParameterOrder: [
        'patient_name',
        'clinic_name',
        'doctor_name',
        'appointment_date',
        'appointment_time',
        'clinic_location',
        'contact_info',
      ],
      updatedAt: now,
    },
    {
      id: 'tpl-postponed',
      name: 'Appointment Postponed / تأجيل موعد',
      trigger: 'appointment_postponed',
      bodyAr:
        'عزيزي {{patient_name}}، نعتذر لإبلاغك بتأجيل موعدك في {{clinic_name}} مع {{doctor_name}} إلى تاريخ {{appointment_date}} الساعة {{appointment_time}}.\nالموقع: {{clinic_location}}\nللتواصل: {{contact_info}}',
      bodyEn:
        'Dear {{patient_name}}, your appointment at {{clinic_name}} with {{doctor_name}} has been postponed to {{appointment_date}} at {{appointment_time}}.\nLocation: {{clinic_location}}\nContact: {{contact_info}}',
      metaTemplateName: 'logos_appointment_postponed',
      metaLanguageCodeAr: 'ar',
      metaLanguageCodeEn: 'en_US',
      useApprovedMetaTemplate: true,
      metaParameterOrder: [
        'patient_name',
        'clinic_name',
        'doctor_name',
        'appointment_date',
        'appointment_time',
        'contact_info',
      ],
      updatedAt: now,
    },
    {
      id: 'tpl-rescheduled',
      name: 'Appointment Rescheduled / إعادة جدولة',
      trigger: 'appointment_rescheduled',
      bodyAr:
        'مرحباً {{patient_name}}، تم تعديل موعدك في {{clinic_name}} مع {{doctor_name}} ليصبح بتاريخ {{appointment_date}} الساعة {{appointment_time}}.\nالموقع: {{clinic_location}}\nللتواصل: {{contact_info}}',
      bodyEn:
        'Hello {{patient_name}}, your appointment at {{clinic_name}} with {{doctor_name}} has been rescheduled to {{appointment_date}} at {{appointment_time}}.\nLocation: {{clinic_location}}\nContact: {{contact_info}}',
      metaTemplateName: 'logos_appointment_rescheduled',
      metaLanguageCodeAr: 'ar',
      metaLanguageCodeEn: 'en_US',
      useApprovedMetaTemplate: true,
      metaParameterOrder: [
        'patient_name',
        'clinic_name',
        'doctor_name',
        'appointment_date',
        'appointment_time',
        'contact_info',
      ],
      updatedAt: now,
    },
    {
      id: 'tpl-queue-update',
      name: 'Queue & Schedule Update / تحديث الطابور والجدول',
      trigger: 'queue_update',
      bodyAr:
        'تنبيه من {{clinic_name}} ({{doctor_name}}): عزيزي {{patient_name}}، تم تحديث وقت دخولك المتوقع اليوم ({{appointment_date}}) ليصبح الساعة {{appointment_time}}. يرجى التواجد في العيادة: {{clinic_location}} — {{contact_info}}',
      bodyEn:
        'Update from {{clinic_name}} ({{doctor_name}}): Dear {{patient_name}}, your estimated consultation time on {{appointment_date}} is now {{appointment_time}}. Location: {{clinic_location}} — {{contact_info}}',
      metaTemplateName: 'logos_queue_update',
      metaLanguageCodeAr: 'ar',
      metaLanguageCodeEn: 'en_US',
      useApprovedMetaTemplate: true,
      metaParameterOrder: [
        'clinic_name',
        'doctor_name',
        'patient_name',
        'appointment_date',
        'appointment_time',
        'contact_info',
      ],
      updatedAt: now,
    },
  ];
}

function getDefaultRules(): WhatsAppReminderRule[] {
  const now = new Date().toISOString();
  const allDays: WeekdayIndex[] = [0, 1, 2, 3, 4, 5, 6];
  return [
    {
      id: 'rule-2d',
      name: '48h / 2 Days Before',
      enabled: true,
      offsetValue: 2,
      offsetUnit: 'days',
      weekdays: allDays,
      sendWindowStart: '09:00',
      sendWindowEnd: '21:00',
      specificSendTime: '10:00',
      targetGroups: ['all'],
      templateId: 'tpl-approaching',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rule-24h',
      name: '24 Hours Before',
      enabled: true,
      offsetValue: 24,
      offsetUnit: 'hours',
      weekdays: allDays,
      sendWindowStart: '09:00',
      sendWindowEnd: '21:30',
      targetGroups: ['all'],
      templateId: 'tpl-approaching',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rule-2h',
      name: '2 Hours Before',
      enabled: true,
      offsetValue: 2,
      offsetUnit: 'hours',
      weekdays: allDays,
      sendWindowStart: '08:00',
      sendWindowEnd: '22:30',
      targetGroups: ['all'],
      templateId: 'tpl-approaching',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rule-15m',
      name: '15 Minutes Before (Final Alert)',
      enabled: true,
      offsetValue: 15,
      offsetUnit: 'minutes',
      weekdays: allDays,
      sendWindowStart: '08:00',
      sendWindowEnd: '23:00',
      targetGroups: ['all'],
      templateId: 'tpl-queue-update',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

/**
 * Placeholder values shipped by older builds. They were never real clinic
 * details, so a saved config that still holds one exactly is treated as unset.
 */
const LEGACY_PLACEHOLDER_PROFILE: Partial<Record<keyof WhatsAppClinicConfig, string>> = {
  doctorNameAr: 'د. علي المنصور',
  doctorNameEn: 'Dr. Ali Al-Mansoor',
  clinicLocationAr: 'بغداد - الكرادة، مجمع LOGOS الطبي',
  clinicLocationEn: 'Baghdad - Karrada, LOGOS Medical Complex',
  contactInfo: '0770-000-0000',
};

/** Template variables that must come from the clinic's own profile. */
const CLINIC_PROFILE_VARS: Array<keyof TemplateVariables> = [
  'clinic_name',
  'doctor_name',
  'clinic_location',
  'contact_info',
];

/** Profile variables a template uses that are still empty. */
export function findMissingProfileVars(
  templateBody: string,
  vars: TemplateVariables
): string[] {
  const used = new Set<string>();
  templateBody.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    used.add(key);
    return '';
  });
  return CLINIC_PROFILE_VARS.filter(
    (key) => used.has(key) && !String(vars[key] ?? '').trim()
  );
}

function getDefaultState(): PersistedWhatsAppState {
  return {
    config: {
      clinicId: 'clinic-main-01',
      clinicNameAr: 'عيادة LOGOS التخصصية',
      clinicNameEn: 'LOGOS Specialty Clinic',
      // Clinic-specific details start empty and must be entered by the clinic;
      // messages that need them are held until they are filled in.
      doctorNameAr: '',
      doctorNameEn: '',
      clinicLocationAr: '',
      clinicLocationEn: '',
      contactInfo: '',
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
      apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
      defaultLanguage: 'ar',
      quietHoursStart: '23:00',
      quietHoursEnd: '07:30',
      autoSchedulerEnabled: true,
      schedulerIntervalSeconds: 60,
    },
    rules: getDefaultRules(),
    templates: getDefaultTemplates(),
    preferences: {},
    deliveries: [],
    scheduleLogs: [],
  };
}

function normalizeWhatsAppState(raw: unknown): PersistedWhatsAppState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<PersistedWhatsAppState>;
  const defaults = getDefaultState();
  const config = { ...defaults.config, ...(parsed.config || {}) };
  for (const [key, placeholder] of Object.entries(LEGACY_PLACEHOLDER_PROFILE)) {
    const k = key as keyof WhatsAppClinicConfig;
    if (config[k] === placeholder) {
      (config as unknown as Record<string, unknown>)[k] = '';
    }
  }
  return {
    config,
    rules:
      Array.isArray(parsed.rules) && parsed.rules.length > 0 ? parsed.rules : defaults.rules,
    templates:
      Array.isArray(parsed.templates) && parsed.templates.length > 0
        ? parsed.templates
        : defaults.templates,
    preferences: parsed.preferences || {},
    deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
    scheduleLogs: Array.isArray(parsed.scheduleLogs) ? parsed.scheduleLogs : [],
  };
}

class WhatsAppReminderStore {
  private doc = new PersistentDocument<PersistedWhatsAppState>({
    ref: DOCUMENTS.whatsappReminders,
    initial: getDefaultState,
    normalize: normalizeWhatsAppState,
  });

  private get state(): PersistedWhatsAppState {
    return this.doc.get();
  }

  /** Loads the latest saved state. Call at the start of every request. */
  public async refresh(): Promise<void> {
    await this.doc.refresh();
  }

  /**
   * Saves pending changes. If another server instance saved meanwhile, both
   * sets of changes are merged by record id (deliveries, rules, templates...),
   * so sends that already happened are never repeated or lost.
   */
  public async flush(): Promise<void> {
    await this.doc.flush();
  }

  private persist(): void {
    this.doc.markDirty();
    // On a single clinic PC, save right away as before. With shared storage the
    // request handler awaits flush() before responding.
    if (isLocalStorage()) {
      void this.doc.flush().catch(() => undefined);
    }
  }

  public getDiagnostics() {
    const tokenConfigured = Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim());
    const phoneId =
      this.state.config.phoneNumberId?.trim() ||
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ||
      '';
    const verifyTokenConfigured = Boolean(
      process.env.WHATSAPP_VERIFY_TOKEN?.trim()
    );

    const missingEnv: string[] = [];
    if (!tokenConfigured) missingEnv.push('WHATSAPP_ACCESS_TOKEN');
    if (!phoneId) missingEnv.push('WHATSAPP_PHONE_NUMBER_ID');

    return {
      cloudApiReady: tokenConfigured && Boolean(phoneId),
      tokenConfigured,
      phoneNumberIdConfigured: Boolean(phoneId),
      verifyTokenConfigured,
      apiVersion: this.state.config.apiVersion || 'v21.0',
      missingEnv,
    };
  }

  public getSnapshot() {
    return {
      diagnostics: this.getDiagnostics(),
      config: this.state.config,
      rules: this.state.rules,
      templates: this.state.templates,
      preferences: Object.values(this.state.preferences),
      deliveries: this.state.deliveries.slice(0, 250),
      scheduleLogs: this.state.scheduleLogs.slice(0, 60),
    };
  }

  public updateConfig(patch: Partial<WhatsAppClinicConfig>) {
    this.state.config = {
      ...this.state.config,
      ...patch,
    };
    this.persist();
    return this.state.config;
  }

  public upsertRule(
    rule: Omit<WhatsAppReminderRule, 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ): WhatsAppReminderRule {
    const now = new Date().toISOString();
    const existing = rule.id
      ? this.state.rules.find((r) => r.id === rule.id)
      : undefined;

    const nextRule: WhatsAppReminderRule = {
      ...rule,
      id: existing?.id || rule.id || `rule-${Date.now()}`,
      offsetValue: Math.max(1, Math.floor(Number(rule.offsetValue) || 1)),
      weekdays:
        Array.isArray(rule.weekdays) && rule.weekdays.length > 0
          ? rule.weekdays
          : [0, 1, 2, 3, 4, 5, 6],
      targetGroups:
        Array.isArray(rule.targetGroups) && rule.targetGroups.length > 0
          ? rule.targetGroups
          : ['all'],
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    this.state.rules = existing
      ? this.state.rules.map((r) => (r.id === existing.id ? nextRule : r))
      : [...this.state.rules, nextRule];

    this.persist();
    return nextRule;
  }

  public deleteRule(ruleId: string): boolean {
    const before = this.state.rules.length;
    this.state.rules = this.state.rules.filter((r) => r.id !== ruleId);
    if (this.state.rules.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public upsertTemplate(
    tpl: Omit<WhatsAppMessageTemplate, 'updatedAt'> & { id?: string }
  ): WhatsAppMessageTemplate {
    const now = new Date().toISOString();
    const existing = tpl.id
      ? this.state.templates.find((t) => t.id === tpl.id)
      : undefined;

    const nextTpl: WhatsAppMessageTemplate = {
      ...tpl,
      id: existing?.id || tpl.id || `tpl-${Date.now()}`,
      updatedAt: now,
    };

    this.state.templates = existing
      ? this.state.templates.map((t) => (t.id === existing.id ? nextTpl : t))
      : [...this.state.templates, nextTpl];

    this.persist();
    return nextTpl;
  }

  public deleteTemplate(templateId: string): boolean {
    const before = this.state.templates.length;
    this.state.templates = this.state.templates.filter((t) => t.id !== templateId);
    if (this.state.templates.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public upsertPatientPreference(input: {
    patientId?: string;
    patientName: string;
    phone: string;
    consentOptIn: boolean;
    preferredLanguage?: TemplateLang;
    groups?: PatientGroupTag[];
  }): PatientWhatsAppPreference {
    const normalizedPhone = normalizeWhatsAppPhone(input.phone);
    const key = normalizedPhone || input.patientId || `pat-${Date.now()}`;
    const existing = this.state.preferences[key];
    const now = new Date().toISOString();

    const pref: PatientWhatsAppPreference = {
      patientKey: key,
      patientId: input.patientId || existing?.patientId,
      patientName: input.patientName || existing?.patientName || 'Patient',
      phone: normalizedPhone || input.phone,
      consentOptIn: input.consentOptIn,
      preferredLanguage:
        input.preferredLanguage ||
        existing?.preferredLanguage ||
        this.state.config.defaultLanguage,
      groups:
        input.groups && input.groups.length > 0
          ? input.groups
          : existing?.groups || ['all'],
      optedOutAt: input.consentOptIn ? undefined : now,
      updatedAt: now,
    };

    this.state.preferences[key] = pref;
    this.persist();
    return pref;
  }

  public getPatientPreference(
    phone: string,
    patientId?: string
  ): PatientWhatsAppPreference | undefined {
    const norm = normalizeWhatsAppPhone(phone);
    if (norm && this.state.preferences[norm]) return this.state.preferences[norm];
    if (patientId) {
      return Object.values(this.state.preferences).find(
        (p) => p.patientId === patientId
      );
    }
    return undefined;
  }

  public hasDuplicateDelivery(idempotencyKey: string): boolean {
    return this.state.deliveries.some(
      (d) =>
        d.idempotencyKey === idempotencyKey &&
        d.status !== 'failed'
    );
  }

  public recordExternalDelivery(record: WhatsAppDeliveryRecord): void {
    this.state.deliveries = [record, ...this.state.deliveries].slice(0, 500);
    this.persist();
  }

  public recordWebhookDeliveryStatus(params: {
    wamid: string;
    status: 'sent' | 'delivered' | 'read' | 'failed';
    errorCode?: string;
    errorMessage?: string;
  }): boolean {
    const target = this.state.deliveries.find((d) => d.wamid === params.wamid);
    if (!target) return false;

    // Webhooks can arrive out of order; a status never moves backwards.
    const next = nextDeliveryStatus(target.status, params.status);
    if (next === target.status) return true;
    target.status = next;
    target.updatedAt = new Date().toISOString();
    if (next === 'failed' && params.errorCode) target.errorCode = params.errorCode;
    if (next === 'failed' && params.errorMessage) target.errorMessage = params.errorMessage;
    if (next === 'failed' && target.attempts < target.maxAttempts) {
      target.nextRetryAt = new Date(Date.now() + 5 * 60_000).toISOString();
    }

    this.persist();
    return true;
  }

  public async testCloudApiConnection(): Promise<{
    ok: boolean;
    displayPhoneNumber?: string;
    verifiedName?: string;
    error?: string;
  }> {
    const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
    const phoneNumberId =
      this.state.config.phoneNumberId?.trim() ||
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    const apiVersion = this.state.config.apiVersion || 'v21.0';

    if (!token || !phoneNumberId) {
      return {
        ok: false,
        error:
          'Missing WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID in server environment.',
      };
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/${apiVersion}/${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }
      );
      const data = await res.json();
      if (!res.ok) {
        return {
          ok: false,
          error: data?.error?.message || `Graph API HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        displayPhoneNumber: data.display_phone_number,
        verifiedName: data.verified_name,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error',
      };
    }
  }

  public async dispatchNotification(params: {
    appointmentId?: string;
    patientId?: string;
    patientName: string;
    patientPhone: string;
    appointmentDate: string;
    appointmentTime: string;
    trigger: WhatsAppEventTrigger;
    templateId?: string;
    ruleId?: string;
    ruleName?: string;
    customMessage?: string;
    language?: TemplateLang;
    explicitConsent?: boolean;
    bypassDuplicateCheck?: boolean;
    reason?: string;
    queuePosition?: string;
    purpose?: 'recall';
  }): Promise<{ record: WhatsAppDeliveryRecord; skippedDuplicate?: boolean }> {
    const purpose = params.purpose ? { purpose: params.purpose } : {};
    const normPhone = normalizeWhatsAppPhone(params.patientPhone);
    const pref = this.getPatientPreference(normPhone, params.patientId);
    const lang: TemplateLang =
      params.language ||
      pref?.preferredLanguage ||
      this.state.config.defaultLanguage ||
      'ar';

    const template =
      this.state.templates.find((t) => t.id === params.templateId) ||
      this.state.templates.find((t) => t.trigger === params.trigger) ||
      this.state.templates[0];

    const vars: TemplateVariables = {
      patient_name: params.patientName,
      clinic_name:
        lang === 'ar'
          ? this.state.config.clinicNameAr
          : this.state.config.clinicNameEn,
      doctor_name:
        lang === 'ar'
          ? this.state.config.doctorNameAr
          : this.state.config.doctorNameEn,
      appointment_date: params.appointmentDate,
      appointment_time: params.appointmentTime,
      clinic_location:
        lang === 'ar'
          ? this.state.config.clinicLocationAr
          : this.state.config.clinicLocationEn,
      contact_info: this.state.config.contactInfo,
      reason: params.reason || '',
      queue_position: params.queuePosition || '',
    };

    const rawBody =
      params.customMessage?.trim() ||
      (lang === 'ar' ? template.bodyAr : template.bodyEn);
    const renderedText = interpolateTemplate(rawBody, vars);
    const waMeFallbackUrl = buildWaMeUrl(normPhone, renderedText);

    const idempotencyKey = [
      this.state.config.clinicId,
      params.appointmentId || normPhone,
      params.trigger,
      params.ruleId || 'direct',
      params.appointmentDate,
      params.appointmentTime,
    ].join(':');

    if (!params.bypassDuplicateCheck && this.hasDuplicateDelivery(idempotencyKey)) {
      const existing = this.state.deliveries.find(
        (d) => d.idempotencyKey === idempotencyKey
      )!;
      return { record: existing, skippedDuplicate: true };
    }

    const now = new Date().toISOString();

    // One consent rule for every message: a "no" in the patient file, the
    // preference list (STOP reply) or from the caller blocks it.
    const isConsented = resolveConsent({
      patientConsent: clinicPatientConsent(params.patientId, normPhone),
      preferenceConsent: pref?.consentOptIn,
      explicit: params.explicitConsent,
    });

    if (!isConsented) {
      const skipped: WhatsAppDeliveryRecord = {
        id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        idempotencyKey,
        clinicId: this.state.config.clinicId,
        appointmentId: params.appointmentId,
        patientId: params.patientId,
        patientName: params.patientName,
        toPhone: normPhone || params.patientPhone,
        trigger: params.trigger,
        ruleId: params.ruleId,
        ruleName: params.ruleName,
        templateId: template?.id,
        language: lang,
        renderedText,
        deliveryMode: 'fallback_manual',
        status: 'skipped_no_consent',
        attempts: 0,
        maxAttempts: 3,
        errorMessage: 'Patient opted out of WhatsApp communications.',
        ...purpose,
        waMeFallbackUrl,
        createdAt: now,
        updatedAt: now,
      };
      this.recordExternalDelivery(skipped);
      return { record: skipped };
    }

    // Never send a template with blank clinic details (doctor name, address,
    // contact). Recorded as failed, so the scheduler sends it once the
    // clinic profile is completed; no wa.me link is offered meanwhile.
    const missingProfile = params.customMessage?.trim()
      ? []
      : findMissingProfileVars(rawBody, vars);
    const isHeldForKey = (d: WhatsAppDeliveryRecord) =>
      d.idempotencyKey === idempotencyKey &&
      d.errorCode === 'CLINIC_PROFILE_INCOMPLETE';
    if (missingProfile.length > 0) {
      // Keep one held record per reminder instead of one per scheduler sweep.
      const alreadyHeld = this.state.deliveries.find(isHeldForKey);
      if (alreadyHeld) {
        alreadyHeld.updatedAt = now;
        this.persist();
        return { record: alreadyHeld };
      }
      const held: WhatsAppDeliveryRecord = {
        id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        idempotencyKey,
        clinicId: this.state.config.clinicId,
        appointmentId: params.appointmentId,
        patientId: params.patientId,
        patientName: params.patientName,
        toPhone: normPhone || params.patientPhone,
        trigger: params.trigger,
        ruleId: params.ruleId,
        ruleName: params.ruleName,
        templateId: template?.id,
        language: lang,
        renderedText,
        deliveryMode: 'fallback_manual',
        status: 'failed',
        attempts: 0,
        maxAttempts: 3,
        errorCode: 'CLINIC_PROFILE_INCOMPLETE',
        errorMessage: `Complete the clinic details in WhatsApp settings before sending (missing: ${missingProfile.join(', ')}).`,
        waMeFallbackUrl: '',
        createdAt: now,
        updatedAt: now,
        ...purpose,
      };
      this.recordExternalDelivery(held);
      return { record: held };
    }
    // Profile is complete now: the real attempt replaces any held record.
    this.state.deliveries = this.state.deliveries.filter((d) => !isHeldForKey(d));

    const sent = await this.executeCloudSend({
      idempotencyKey,
      appointmentId: params.appointmentId,
      patientId: params.patientId,
      patientName: params.patientName,
      toPhone: normPhone,
      trigger: params.trigger,
      ruleId: params.ruleId,
      ruleName: params.ruleName,
      template,
      vars,
      language: lang,
      renderedText,
      waMeFallbackUrl,
      hasCustomText: Boolean(params.customMessage?.trim()),
    });
    const delivery: WhatsAppDeliveryRecord = { ...sent, ...purpose };

    this.recordExternalDelivery(delivery);
    return { record: delivery };
  }

  private async executeCloudSend(input: {
    idempotencyKey: string;
    appointmentId?: string;
    patientId?: string;
    patientName: string;
    toPhone: string;
    trigger: WhatsAppEventTrigger;
    ruleId?: string;
    ruleName?: string;
    template?: WhatsAppMessageTemplate;
    vars: TemplateVariables;
    language: TemplateLang;
    renderedText: string;
    waMeFallbackUrl: string;
    hasCustomText: boolean;
    existingRecord?: WhatsAppDeliveryRecord;
  }): Promise<WhatsAppDeliveryRecord> {
    const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
    const phoneNumberId =
      this.state.config.phoneNumberId?.trim() ||
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    const apiVersion = this.state.config.apiVersion || 'v21.0';
    const now = new Date().toISOString();
    const attempts = (input.existingRecord?.attempts || 0) + 1;

    const baseRecord: WhatsAppDeliveryRecord = {
      id:
        input.existingRecord?.id ||
        `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      idempotencyKey: input.idempotencyKey,
      clinicId: this.state.config.clinicId,
      appointmentId: input.appointmentId,
      patientId: input.patientId,
      patientName: input.patientName,
      toPhone: input.toPhone,
      trigger: input.trigger,
      ruleId: input.ruleId,
      ruleName: input.ruleName,
      templateId: input.template?.id,
      language: input.language,
      renderedText: input.renderedText,
      deliveryMode: 'fallback_manual',
      status: 'failed',
      attempts,
      maxAttempts: 3,
      waMeFallbackUrl: input.waMeFallbackUrl,
      createdAt: input.existingRecord?.createdAt || now,
      updatedAt: now,
      ...(input.existingRecord?.purpose ? { purpose: input.existingRecord.purpose } : {}),
    };

    if (!input.toPhone || input.toPhone.length < 10) {
      return {
        ...baseRecord,
        errorCode: 'INVALID_PHONE',
        errorMessage: 'Valid E.164 phone number is required.',
      };
    }

    if (!token || !phoneNumberId) {
      return {
        ...baseRecord,
        deliveryMode: 'fallback_manual',
        status: 'failed',
        errorCode: 'CLOUD_API_NOT_CONFIGURED',
        errorMessage:
          'Configure WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID for automated Cloud API delivery (manual wa.me fallback link generated).',
      };
    }

    const useTemplate =
      Boolean(input.template?.useApprovedMetaTemplate) &&
      Boolean(input.template?.metaTemplateName) &&
      !input.hasCustomText;

    const payload = useTemplate && input.template
      ? {
          messaging_product: 'whatsapp',
          to: input.toPhone,
          type: 'template',
          template: {
            name: input.template.metaTemplateName,
            language: {
              code:
                input.language === 'ar'
                  ? input.template.metaLanguageCodeAr || 'ar'
                  : input.template.metaLanguageCodeEn || 'en_US',
            },
            components: [
              {
                type: 'body',
                parameters: input.template.metaParameterOrder.map((k) => ({
                  type: 'text',
                  text: String(input.vars[k] || '-').slice(0, 1024),
                })),
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: input.toPhone,
          type: 'text',
          text: {
            preview_url: false,
            body: input.renderedText,
          },
        };

    // Template messages are billable: hold WhatsApp units first. With no units left the
    // message is not sent (history is kept; manual wa.me sending still works).
    let charge: Charge | null = null;
    if (useTemplate) {
      try {
        charge = await beginWhatsAppTemplateCharge(`wa-${baseRecord.id}-${attempts}`, 'utility');
      } catch (err) {
        if (!(err instanceof UsageExhaustedError)) throw err;
        return {
          ...baseRecord,
          deliveryMode: 'fallback_manual',
          status: 'failed',
          attempts: attempts - 1, // not a delivery attempt
          errorCode: err.denial.code,
          errorMessage: err.denial.error,
          nextRetryAt: undefined,
        };
      }
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.messages?.[0]?.id) {
        await charge?.finish(whatsappTemplateUnits('utility'), { wamid: String(data.messages[0].id) });
        return {
          ...baseRecord,
          wamid: String(data.messages[0].id),
          deliveryMode: useTemplate ? 'cloud_template' : 'cloud_text',
          status: 'sent',
          errorCode: undefined,
          errorMessage: undefined,
          nextRetryAt: undefined,
        };
      }

      await charge?.finish(null, { reason: `meta http ${res.status}` });
      const errCode = String(data?.error?.code || res.status);
      const errMsg =
        data?.error?.message || `WhatsApp Cloud API error (HTTP ${res.status})`;

      return {
        ...baseRecord,
        deliveryMode: useTemplate ? 'cloud_template' : 'cloud_text',
        status: 'failed',
        errorCode: errCode,
        errorMessage: errMsg,
        nextRetryAt:
          attempts < 3
            ? new Date(Date.now() + attempts * 5 * 60_000).toISOString()
            : undefined,
      };
    } catch (err) {
      await charge?.finish(null, { reason: 'network error' });
      return {
        ...baseRecord,
        deliveryMode: useTemplate ? 'cloud_template' : 'cloud_text',
        status: 'failed',
        errorCode: 'NETWORK_ERROR',
        errorMessage: err instanceof Error ? err.message : 'Network failure',
        nextRetryAt:
          attempts < 3
            ? new Date(Date.now() + attempts * 5 * 60_000).toISOString()
            : undefined,
      };
    }
  }

  public async retryDelivery(recordId?: string): Promise<{
    retried: number;
    succeeded: number;
    failed: number;
  }> {
    const targets = recordId
      ? this.state.deliveries.filter(
          (d) =>
            d.id === recordId &&
            d.status === 'failed' &&
            // Held records were rendered with blank clinic details; the
            // scheduler re-renders them once the profile is complete.
            d.errorCode !== 'CLINIC_PROFILE_INCOMPLETE'
        )
      : this.state.deliveries.filter(
          (d) =>
            d.status === 'failed' &&
            d.attempts < d.maxAttempts &&
            d.errorCode !== 'INVALID_PHONE' &&
            d.errorCode !== 'CLINIC_PROFILE_INCOMPLETE' &&
            // retried by hand once the clinic has units again
            d.errorCode !== 'WHATSAPP_UNITS_EXHAUSTED' &&
            d.errorCode !== 'WALLET_UNAVAILABLE'
        );

    let succeeded = 0;
    let failed = 0;

    for (const rec of targets) {
      const template = this.state.templates.find((t) => t.id === rec.templateId);
      const updated = await this.executeCloudSend({
        idempotencyKey: rec.idempotencyKey,
        appointmentId: rec.appointmentId,
        patientId: rec.patientId,
        patientName: rec.patientName,
        toPhone: rec.toPhone,
        trigger: rec.trigger,
        ruleId: rec.ruleId,
        ruleName: rec.ruleName,
        template,
        vars: {
          patient_name: rec.patientName,
          clinic_name:
            rec.language === 'ar'
              ? this.state.config.clinicNameAr
              : this.state.config.clinicNameEn,
          doctor_name:
            rec.language === 'ar'
              ? this.state.config.doctorNameAr
              : this.state.config.doctorNameEn,
          appointment_date: '',
          appointment_time: '',
          clinic_location:
            rec.language === 'ar'
              ? this.state.config.clinicLocationAr
              : this.state.config.clinicLocationEn,
          contact_info: this.state.config.contactInfo,
        },
        language: rec.language,
        renderedText: rec.renderedText,
        waMeFallbackUrl: rec.waMeFallbackUrl,
        hasCustomText: true,
        existingRecord: rec,
      });

      this.state.deliveries = this.state.deliveries.map((d) =>
        d.id === rec.id ? updated : d
      );

      if (updated.status === 'sent') succeeded++;
      else failed++;
    }

    this.persist();
    return { retried: targets.length, succeeded, failed };
  }

  public async runSchedulerSweep(params: {
    appointments: SchedulableAppointment[];
    triggeredBy: 'auto_scheduler' | 'manual_sweep' | 'cron_api';
    now?: Date;
  }): Promise<WhatsAppScheduleRunLog> {
    const now = params.now || new Date();
    const currentWeekday = now.getDay() as WeekdayIndex;
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const activeRules = this.state.rules.filter((r) => r.enabled);
    let matchedRules = 0;
    let sentCount = 0;
    let skippedDuplicateCount = 0;
    let skippedNoConsentCount = 0;
    let failedCount = 0;

    for (const apt of params.appointments) {
      const normalizedStatus = (apt.status || '').toLowerCase();
      if (
        ['completed', 'cancelled', 'no_show', 'in_consultation'].includes(
          normalizedStatus
        )
      ) {
        continue;
      }

      const aptDateTime = new Date(
        `${apt.appointmentDate}T${apt.appointmentTime || '09:00'}:00`
      );
      if (Number.isNaN(aptDateTime.getTime())) continue;

      const diffMinutes = Math.round(
        (aptDateTime.getTime() - now.getTime()) / 60_000
      );
      if (diffMinutes < 0) continue; // Past appointment

      const pref = this.getPatientPreference(apt.patientPhone, apt.patientId);
      const patientGroups: PatientGroupTag[] =
        pref?.groups ||
        apt.patientGroups ||
        (apt.visitKind === 'follow_up' ? ['follow_up'] : ['new_patients']);

      for (const rule of activeRules) {
        if (!rule.weekdays.includes(currentWeekday)) continue;
        if (
          currentHHMM < rule.sendWindowStart ||
          currentHHMM > rule.sendWindowEnd
        ) {
          continue;
        }

        // Check group eligibility
        const groupMatch =
          rule.targetGroups.includes('all') ||
          rule.targetGroups.some((g) => patientGroups.includes(g));
        if (!groupMatch) continue;

        const targetOffsetMins = offsetToMinutes(
          rule.offsetValue,
          rule.offsetUnit
        );
        // Trigger window: fire when remaining time is within [targetOffset - window, targetOffset]
        const toleranceMinutes =
          rule.offsetUnit === 'days'
            ? 180
            : rule.offsetUnit === 'hours'
              ? 35
              : 10;

        const inTriggerWindow =
          diffMinutes <= targetOffsetMins &&
          diffMinutes >= Math.max(0, targetOffsetMins - toleranceMinutes);

        if (!inTriggerWindow) continue;

        matchedRules++;
        const res = await this.dispatchNotification({
          appointmentId: apt.id,
          patientId: apt.patientId,
          patientName: apt.patientName,
          patientPhone: apt.patientPhone,
          appointmentDate: apt.appointmentDate,
          appointmentTime: apt.appointmentTime,
          trigger: 'appointment_approaching',
          templateId: rule.templateId,
          ruleId: rule.id,
          ruleName: rule.name,
          customMessage: rule.customMessageOverride,
          language: apt.preferredLanguage,
          explicitConsent: apt.whatsappConsent,
        });

        if (res.skippedDuplicate) {
          skippedDuplicateCount++;
        } else if (res.record.status === 'skipped_no_consent') {
          skippedNoConsentCount++;
        } else if (res.record.status === 'sent') {
          sentCount++;
        } else {
          failedCount++;
        }
      }
    }

    // Also process due automatic retries
    const dueRetries = this.state.deliveries.filter(
      (d) =>
        d.status === 'failed' &&
        d.attempts < d.maxAttempts &&
        d.nextRetryAt &&
        new Date(d.nextRetryAt).getTime() <= now.getTime()
    );
    let retriedCount = 0;
    for (const due of dueRetries) {
      const r = await this.retryDelivery(due.id);
      retriedCount += r.retried;
    }

    const log: WhatsAppScheduleRunLog = {
      id: `sweep-${Date.now()}`,
      executedAt: now.toISOString(),
      triggeredBy: params.triggeredBy,
      evaluatedAppointments: params.appointments.length,
      matchedRules,
      sentCount,
      skippedDuplicateCount,
      skippedNoConsentCount,
      failedCount,
      retriedCount,
      summary: `Evaluated ${params.appointments.length} appointments across ${activeRules.length} rules: ${sentCount} sent, ${skippedDuplicateCount} deduplicated, ${skippedNoConsentCount} no-consent, ${failedCount} failed, ${retriedCount} retried.`,
    };

    this.state.scheduleLogs = [log, ...this.state.scheduleLogs].slice(0, 100);
    this.persist();
    return log;
  }
}

const globalForWa = globalThis as unknown as {
  __logosWhatsAppReminderStore?: WhatsAppReminderStore;
};

export const whatsappReminderStore =
  globalForWa.__logosWhatsAppReminderStore || new WhatsAppReminderStore();

if (process.env.NODE_ENV !== 'production') {
  globalForWa.__logosWhatsAppReminderStore = whatsappReminderStore;
}
