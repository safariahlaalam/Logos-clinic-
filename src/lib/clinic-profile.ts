// Clinic profile kept in the clinic document (shared by every station):
// branding for printed documents, the clinic's AI preferences, and clinic-wide
// clinical templates. Pure validation helpers used by the store and the API.

import type { PlatformRole } from '@/types/clinic-platform';
import type { FeatureId } from '@/lib/subscription/catalog';
import type { SmartMedicalTemplate, TemplateCategory } from '@/lib/smart-templates';

export class ProfileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProfileError';
  }
}

const clean = (v: unknown, max: number) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, max);
const cleanMultiline = (v: unknown, max: number) =>
  String(v ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, max);

// ---------------------------------------------------------------------------
// Branding
// ---------------------------------------------------------------------------

export interface ClinicBranding {
  doctorNameAr?: string;
  doctorNameEn?: string;
  /** Specialty / title line under the doctor's name. */
  doctorTitleAr?: string;
  doctorTitleEn?: string;
  licenseNumber?: string;
  phone?: string;
  whatsappPhone?: string;
  addressAr?: string;
  addressEn?: string;
  /** #rrggbb used for printed headers. */
  primaryColor?: string;
  footerNoteAr?: string;
  footerNoteEn?: string;
  /** PNG / JPEG / WebP data URLs, downscaled by the browser before upload. */
  logoDataUrl?: string;
  stampDataUrl?: string;
  signatureDataUrl?: string;
  showHeaderOnPrint: boolean;
  updatedAt?: string;
}

export const DEFAULT_BRANDING: ClinicBranding = { showHeaderOnPrint: true, primaryColor: '#0f766e' };

/** Max length of one image data URL (~150 KB of image). Images are synced to every station. */
export const MAX_IMAGE_DATA_URL_CHARS = 200_000;

const IMAGE_SIGNATURES: Record<string, (b: Uint8Array) => boolean> = {
  png: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  webp: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
};

function base64Head(b64: string, bytes: number): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of b64.slice(0, Math.ceil((bytes * 4) / 3) + 4)) {
    const v = alphabet.indexOf(ch);
    if (v < 0) break;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out.slice(0, bytes));
}

/**
 * Accepts only PNG, JPEG or WebP data URLs whose bytes really are that format
 * (no SVG: it can carry script). Returns undefined for an empty value.
 */
export function validImageDataUrl(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const s = String(value);
  if (s.length > MAX_IMAGE_DATA_URL_CHARS) throw new ProfileError('Image is too large. Use a smaller picture.');
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(s);
  if (!m) throw new ProfileError('Images must be PNG, JPEG or WebP.');
  if (!IMAGE_SIGNATURES[m[1]](base64Head(m[2], 12))) throw new ProfileError('The image file is not what its type says.');
  return s;
}

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const PHONE_RE = /^[+\d][\d\s-]{5,19}$/;

/**
 * Validates a branding update. Only fields present in the input change; an
 * empty string (or null for images) clears a field.
 */
export function normalizeBrandingUpdate(raw: unknown, current: ClinicBranding = DEFAULT_BRANDING): ClinicBranding {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ProfileError('Branding data is missing.');
  const r = raw as Record<string, unknown>;
  const next: ClinicBranding = { ...DEFAULT_BRANDING, ...current };
  const textFields: Array<[keyof ClinicBranding, number]> = [
    ['doctorNameAr', 80],
    ['doctorNameEn', 80],
    ['doctorTitleAr', 120],
    ['doctorTitleEn', 120],
    ['licenseNumber', 40],
    ['addressAr', 200],
    ['addressEn', 200],
  ];
  for (const [k, max] of textFields) {
    if (k in r) {
      const v = clean(r[k], max);
      if (v) (next as unknown as Record<string, unknown>)[k] = v;
      else delete next[k];
    }
  }
  for (const k of ['footerNoteAr', 'footerNoteEn'] as const) {
    if (k in r) {
      const v = cleanMultiline(r[k], 400);
      if (v) next[k] = v;
      else delete next[k];
    }
  }
  for (const k of ['phone', 'whatsappPhone'] as const) {
    if (k in r) {
      const v = clean(r[k], 20);
      if (v && !PHONE_RE.test(v)) throw new ProfileError('Phone numbers may contain digits, spaces, dashes and a leading +.');
      if (v) next[k] = v;
      else delete next[k];
    }
  }
  if ('primaryColor' in r) {
    const v = clean(r.primaryColor, 7);
    if (v && !COLOR_RE.test(v)) throw new ProfileError('Colour must look like #0f766e.');
    next.primaryColor = v || DEFAULT_BRANDING.primaryColor;
  }
  for (const k of ['logoDataUrl', 'stampDataUrl', 'signatureDataUrl'] as const) {
    if (k in r) {
      const v = validImageDataUrl(r[k]);
      if (v) next[k] = v;
      else delete next[k];
    }
  }
  if ('showHeaderOnPrint' in r) next.showHeaderOnPrint = r.showHeaderOnPrint !== false;
  next.updatedAt = new Date().toISOString();
  return next;
}

export interface ClinicNamesUpdate {
  clinicNameAr?: string;
  clinicNameEn?: string;
}

export function normalizeClinicNames(raw: Record<string, unknown>): ClinicNamesUpdate {
  const out: ClinicNamesUpdate = {};
  for (const k of ['clinicNameAr', 'clinicNameEn'] as const) {
    if (k in raw) {
      const v = clean(raw[k], 120);
      if (!v) throw new ProfileError('Clinic name cannot be empty.');
      out[k] = v;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// AI preferences (the clinic's own switches; plan and wallet rules still apply)
// ---------------------------------------------------------------------------

export const CLINIC_AI_FEATURES = ['ai_autotyping', 'ai_clinical_copilot', 'ai_voice_documentation'] as const satisfies readonly FeatureId[];
export type ClinicAiFeature = (typeof CLINIC_AI_FEATURES)[number];

export interface AiPreferences {
  enabled: Record<ClinicAiFeature, boolean>;
  /** Reception may use AI writing help (autotyping). Clinical AI is never offered to reception. */
  secretaryCanUseAi: boolean;
  /**
   * Browser speech recognition for text fields and the scribe. Off until the
   * clinic turns it on: the browser sends audio to Google (Chrome) or
   * Microsoft (Edge). LOGOS keeps no audio.
   */
  browserDictation?: boolean;
  /** Per-agent switches on top of the plan (absent = on). */
  agents?: Partial<Record<AgentSwitch, boolean>>;
  updatedAt?: string;
}

/**
 * Agents the clinic can switch off. The copilot and the scribe are the
 * ai_clinical_copilot and ai_voice_documentation switches above.
 */
export const AGENT_SWITCHES = ['safety_checks', 'proactive_monitoring', 'task_execution', 'patient_messages'] as const;
export type AgentSwitch = (typeof AGENT_SWITCHES)[number];

export function agentEnabled(prefs: AiPreferences | undefined, agent: AgentSwitch): boolean {
  return prefs?.agents?.[agent] !== false;
}

export const DEFAULT_AI_PREFERENCES: AiPreferences = {
  enabled: { ai_autotyping: true, ai_clinical_copilot: true, ai_voice_documentation: true },
  secretaryCanUseAi: true,
  browserDictation: false,
};

export function normalizeAiPreferences(raw: unknown, current: AiPreferences = DEFAULT_AI_PREFERENCES): AiPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ProfileError('AI settings are missing.');
  const r = raw as Record<string, unknown>;
  const enabledRaw = (r.enabled && typeof r.enabled === 'object' ? r.enabled : {}) as Record<string, unknown>;
  const enabled = { ...DEFAULT_AI_PREFERENCES.enabled, ...current.enabled };
  for (const f of CLINIC_AI_FEATURES) if (f in enabledRaw) enabled[f] = enabledRaw[f] === true;
  return {
    enabled,
    secretaryCanUseAi: 'secretaryCanUseAi' in r ? r.secretaryCanUseAi === true : current.secretaryCanUseAi,
    browserDictation: 'browserDictation' in r ? r.browserDictation === true : current.browserDictation === true,
    agents: (() => {
      const raw = (r.agents && typeof r.agents === 'object' && !Array.isArray(r.agents) ? r.agents : {}) as Record<string, unknown>;
      const out: Partial<Record<AgentSwitch, boolean>> = { ...current.agents };
      for (const a of AGENT_SWITCHES) if (a in raw) out[a] = raw[a] === true;
      return out;
    })(),
    updatedAt: new Date().toISOString(),
  };
}

export type AiUseDecision = { ok: true } | { ok: false; code: 'AI_FEATURE_OFF' | 'AI_ROLE_OFF'; messageAr: string; messageEn: string };

/** The clinic's own decision on whether this role may use this AI feature. */
export function aiUseAllowed(prefs: AiPreferences | undefined, role: PlatformRole, feature: ClinicAiFeature): AiUseDecision {
  const p = prefs ?? DEFAULT_AI_PREFERENCES;
  if (p.enabled[feature] === false) {
    return { ok: false, code: 'AI_FEATURE_OFF', messageAr: 'أوقفت العيادة هذه الميزة من إعدادات الذكاء الاصطناعي.', messageEn: 'The clinic turned this feature off in AI settings.' };
  }
  if (role === 'secretary' && (feature !== 'ai_autotyping' || !p.secretaryCanUseAi)) {
    return { ok: false, code: 'AI_ROLE_OFF', messageAr: 'هذه الميزة غير متاحة لحساب الاستقبال.', messageEn: 'This feature is not available to reception.' };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Clinic-wide clinical templates (prescriptions and other stages)
// ---------------------------------------------------------------------------

const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = ['hx', 'examination', 'investigations', 'diagnosis', 'prescription', 'report', 'referral', 'procedure'];
const ORDER_TYPES = ['lab', 'radiology', 'histopathology', 'procedure'] as const;
export const MAX_CLINIC_TEMPLATES = 300;

export function normalizeTemplateInput(raw: unknown): SmartMedicalTemplate {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ProfileError('Template is missing.');
  const r = raw as Record<string, unknown>;
  const id = clean(r.id, 80);
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(id)) throw new ProfileError('Template id is invalid.');
  const nameAr = clean(r.nameAr, 120);
  const nameEn = clean(r.nameEn, 120);
  if (!nameAr && !nameEn) throw new ProfileError('Template needs a name.');
  const category = String(r.category ?? '') as TemplateCategory;
  if (!TEMPLATE_CATEGORIES.includes(category)) throw new ProfileError('Unknown template category.');
  const specialties = (Array.isArray(r.specialties) ? r.specialties : ['all']).map((s) => clean(s, 40)).filter(Boolean).slice(0, 12);
  const language = r.language === 'ar' || r.language === 'en' ? r.language : 'bilingual';
  const p = (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Record<string, unknown>;
  const payload: SmartMedicalTemplate['payload'] = {};
  const textKeys = ['chiefComplaint', 'historyText', 'examText', 'diagnosisText', 'clinicalAdvice', 'reportNotes', 'referralSpecialty', 'referralReason'] as const;
  for (const k of textKeys) {
    const v = cleanMultiline(p[k], 4000);
    if (v) payload[k] = v;
  }
  if (Array.isArray(p.orders)) {
    payload.orders = p.orders.slice(0, 50).flatMap((o) => {
      const x = (o ?? {}) as Record<string, unknown>;
      const type = String(x.type) as (typeof ORDER_TYPES)[number];
      const name = clean(x.name, 160);
      if (!ORDER_TYPES.includes(type) || !name) return [];
      return [{ type, name, urgency: x.urgency === 'urgent' ? ('urgent' as const) : ('routine' as const), ...(clean(x.indication, 300) ? { indication: clean(x.indication, 300) } : {}) }];
    });
  }
  if (Array.isArray(p.medications)) {
    payload.medications = p.medications.slice(0, 30).flatMap((m) => {
      const x = (m ?? {}) as Record<string, unknown>;
      const drugName = clean(x.drugName, 160);
      if (!drugName) return [];
      const med = {
        drugName,
        dosage: clean(x.dosage, 80),
        route: clean(x.route, 40),
        frequency: clean(x.frequency, 80),
        duration: clean(x.duration, 80),
      } as NonNullable<SmartMedicalTemplate['payload']['medications']>[number];
      const generic = clean(x.genericName, 160);
      const instructions = clean(x.instructions, 300);
      if (generic) med.genericName = generic;
      if (instructions) med.instructions = instructions;
      return [med];
    });
  }
  const hasContent = Object.values(payload).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)));
  if (!hasContent) throw new ProfileError('Template is empty.');
  return {
    id,
    nameAr: nameAr || nameEn,
    nameEn: nameEn || nameAr,
    category,
    specialties: specialties as SmartMedicalTemplate['specialties'],
    language,
    isCustom: true,
    payload,
  };
}
