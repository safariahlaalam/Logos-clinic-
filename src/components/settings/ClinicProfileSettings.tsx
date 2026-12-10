'use client';

// Clinic letterhead (printed documents) and the clinic's own AI switches.
// Both are stored in the shared clinic document, so every station prints the
// same header and follows the same AI choices. Images are shrunk in the
// browser before upload; the server re-checks type, size and file signature.

import React, { useEffect, useState } from 'react';
import { ImagePlus, Trash2, Save, Sparkles, Stamp, PenLine } from 'lucide-react';
import { DICTATION_NOTICE } from '@/lib/voice/dictation';
import {
  AGENT_SWITCHES,
  agentEnabled,
  type AgentSwitch,
  CLINIC_AI_FEATURES,
  DEFAULT_AI_PREFERENCES,
  DEFAULT_BRANDING,
  MAX_IMAGE_DATA_URL_CHARS,
  type AiPreferences,
  type ClinicAiFeature,
  type ClinicBranding,
} from '@/lib/clinic-profile';

type MutationResult = { ok: boolean; error?: string };

interface Props {
  isAr: boolean;
  canManage: boolean;
  clinicNameAr: string;
  clinicNameEn: string;
  branding?: ClinicBranding;
  aiPreferences?: AiPreferences;
  onSaveBranding: (payload: { clinicNameAr?: string; clinicNameEn?: string; branding: Record<string, unknown> }) => Promise<MutationResult>;
  onSaveAi: (payload: { enabled?: Record<string, boolean>; secretaryCanUseAi?: boolean; browserDictation?: boolean; agents?: Record<string, boolean> }) => Promise<MutationResult>;
}

type ImageKey = 'logoDataUrl' | 'stampDataUrl' | 'signatureDataUrl';
type TextKey = Exclude<keyof ClinicBranding, ImageKey | 'showHeaderOnPrint' | 'updatedAt'>;

const AI_LABELS: Record<ClinicAiFeature, { ar: string; en: string; hintAr: string; hintEn: string }> = {
  ai_autotyping: {
    ar: 'الإكمال الذكي أثناء الكتابة',
    en: 'Smart autocomplete while typing',
    hintAr: 'عند إيقافه تبقى الاقتراحات من المكتبة المحلية تعمل.',
    hintEn: 'When off, suggestions from the offline library keep working.',
  },
  ai_clinical_copilot: {
    ar: 'المساعد السريري',
    en: 'Clinical copilot',
    hintAr: 'تنبيهات وتداخلات دوائية وإجابات سريرية للطبيب.',
    hintEn: 'Alerts, drug interactions and clinical answers for the doctor.',
  },
  ai_voice_documentation: {
    ar: 'التوثيق الصوتي',
    en: 'Voice documentation',
    hintAr: 'تحويل الإملاء الصوتي إلى تقرير منظم للمراجعة.',
    hintEn: 'Turns dictation into a structured report for review.',
  },
};

const AGENT_LABELS: Record<AgentSwitch, { ar: string; en: string; hintAr: string; hintEn: string }> = {
  safety_checks: {
    ar: 'فحوص الجودة والسلامة',
    en: 'Quality and safety checks',
    hintAr: 'تنبيه عن زيارات ناقصة: دون علامات حيوية، تشخيص دون خطة، وصفة طفل دون وزن.',
    hintEn: "Alerts on incomplete visits: no vitals, a diagnosis without a plan, a child's prescription without weight.",
  },
  proactive_monitoring: {
    ar: 'المراقبة الاستباقية',
    en: 'Proactive monitoring',
    hintAr: 'تنبيهات الإيراد والحضور والانتظار والمخزون والديون في الجرس.',
    hintEn: 'Revenue, attendance, waiting, stock and unpaid-invoice alerts in the bell.',
  },
  task_execution: {
    ar: 'تنفيذ المهام',
    en: 'Task execution',
    hintAr: 'ملخص المريض ومسودة رسالة الإحالة، بتأكيد الطبيب.',
    hintEn: "Patient summary and referral letter drafts, confirmed by the doctor.",
  },
  patient_messages: {
    ar: 'رسائل المرضى',
    en: 'Patient messages',
    hintAr: 'مسودات تذكير ومتابعة واستدعاء بلغة المريض؛ يراجعها الموظف قبل الإرسال.',
    hintEn: "Reminder, follow-up and recall drafts in the patient's language; staff check them before sending.",
  },
};

/** Shrinks an image to fit `max` px and re-encodes it (PNG keeps transparency for stamps and signatures). */
async function shrinkImage(file: File, max: number): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('type');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('decode'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const [type, q] of [['image/png', undefined], ['image/webp', 0.9], ['image/webp', 0.75], ['image/jpeg', 0.8]] as const) {
      const out = canvas.toDataURL(type, q);
      if (out.startsWith(`data:${type}`) && out.length <= MAX_IMAGE_DATA_URL_CHARS) return out;
    }
    throw new Error('size');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ClinicProfileSettings(props: Props) {
  const { isAr, canManage } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);

  const [names, setNames] = useState({ ar: props.clinicNameAr, en: props.clinicNameEn });
  const [draft, setDraft] = useState<ClinicBranding>(props.branding ?? DEFAULT_BRANDING);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState<string | null>(null);

  // Follow changes made on another station unless this form has unsaved edits.
  useEffect(() => {
    if (dirty) return;
    setNames({ ar: props.clinicNameAr, en: props.clinicNameEn });
    setDraft(props.branding ?? DEFAULT_BRANDING);
  }, [props.clinicNameAr, props.clinicNameEn, props.branding, dirty]);

  const setText = (k: TextKey, v: string) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setDirty(true);
  };
  const setImage = (k: ImageKey, v: string | undefined) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setDirty(true);
  };

  const pickImage = async (k: ImageKey, file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    try {
      setImage(k, await shrinkImage(file, k === 'signatureDataUrl' ? 500 : 400));
    } catch (e) {
      const reason = (e as Error).message;
      setMsg({
        ok: false,
        text:
          reason === 'type'
            ? T('اختر صورة PNG أو JPEG أو WebP.', 'Choose a PNG, JPEG or WebP image.')
            : reason === 'size'
              ? T('الصورة كبيرة جداً حتى بعد التصغير.', 'The image is too large even after shrinking.')
              : T('تعذرت قراءة الصورة.', 'Could not read the image.'),
      });
    }
  };

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const branding: Record<string, unknown> = { showHeaderOnPrint: draft.showHeaderOnPrint };
      const textKeys: TextKey[] = ['doctorNameAr', 'doctorNameEn', 'doctorTitleAr', 'doctorTitleEn', 'licenseNumber', 'phone', 'whatsappPhone', 'addressAr', 'addressEn', 'primaryColor', 'footerNoteAr', 'footerNoteEn'];
      for (const k of textKeys) branding[k] = draft[k] ?? '';
      for (const k of ['logoDataUrl', 'stampDataUrl', 'signatureDataUrl'] as const) branding[k] = draft[k] ?? null;
      const r = await props.onSaveBranding({ clinicNameAr: names.ar, clinicNameEn: names.en, branding });
      if (r.ok) {
        setDirty(false);
        setMsg({ ok: true, text: T('حُفظت ترويسة العيادة لكل الأجهزة.', 'Letterhead saved for every station.') });
      } else {
        setMsg({ ok: false, text: isAr ? `تعذر الحفظ: ${r.error ?? ''}` : r.error || 'Could not save.' });
      }
    } finally {
      setBusy(false);
    }
  };

  const ai = props.aiPreferences ?? DEFAULT_AI_PREFERENCES;
  const saveAi = async (payload: { enabled?: Record<string, boolean>; secretaryCanUseAi?: boolean; browserDictation?: boolean; agents?: Record<string, boolean> }) => {
    setAiBusy(true);
    setAiMsg(null);
    try {
      const r = await props.onSaveAi(payload);
      if (!r.ok) setAiMsg(isAr ? `تعذر الحفظ: ${r.error ?? ''}` : r.error || 'Could not save.');
    } finally {
      setAiBusy(false);
    }
  };

  const brand = /^#[0-9a-fA-F]{6}$/.test(draft.primaryColor ?? '') ? draft.primaryColor! : '#0f766e';
  const field = (k: TextKey, ar: string, en: string, opts: { dir?: 'ltr' | 'rtl'; placeholder?: string } = {}) => (
    <label className="block">
      <span className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">{T(ar, en)}</span>
      <input
        disabled={!canManage}
        dir={opts.dir}
        value={(draft[k] as string | undefined) ?? ''}
        placeholder={opts.placeholder}
        onChange={(e) => setText(k, e.target.value)}
        className="logos-input w-full text-xs"
      />
    </label>
  );
  const imageSlot = (k: ImageKey, ar: string, en: string, Icon: typeof ImagePlus) => (
    <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[var(--clinic-secondary)]">
        <Icon className="h-3.5 w-3.5" /> {T(ar, en)}
      </div>
      <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-[var(--clinic-border)] bg-[var(--clinic-card)]">
        {draft[k] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={draft[k]} alt="" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-[10px] text-[var(--clinic-muted)]">{T('لا توجد صورة', 'No image')}</span>
        )}
      </div>
      {canManage && (
        <div className="mt-2 flex gap-2">
          <label className="flex-1 cursor-pointer rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1 text-center text-[11px] font-bold text-[var(--clinic-ink)]">
            {T('اختيار صورة', 'Choose image')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                void pickImage(k, e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          {draft[k] && (
            <button type="button" onClick={() => setImage(k, undefined)} className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 text-[var(--alert-critical)]" aria-label={T('حذف الصورة', 'Remove image')}>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  const previewDoctor = isAr ? draft.doctorNameAr || draft.doctorNameEn : draft.doctorNameEn || draft.doctorNameAr;
  const previewTitle = isAr ? draft.doctorTitleAr : draft.doctorTitleEn || draft.doctorTitleAr;
  const previewAddress = isAr ? draft.addressAr || draft.addressEn : draft.addressEn || draft.addressAr;

  return (
    <>
      <div className="logos-card p-5">
        <h2 className="text-base font-black text-[var(--clinic-ink)]">{T('ترويسة العيادة والمطبوعات', 'Clinic letterhead & printouts')}</h2>
        <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
          {T(
            'تظهر على الوصفات والطلبات والتقارير المطبوعة من كل أجهزة العيادة. ما لا تُدخله لا يُطبع.',
            'Shown on prescriptions, requests and reports printed from every station. Anything left empty is not printed.'
          )}
        </p>

        {/* Live preview */}
        <div className="mt-4 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
          {draft.showHeaderOnPrint ? (
            <div className="flex items-start justify-between border-b-2 pb-2" style={{ borderColor: brand }}>
              <div className="flex items-start gap-3">
                {draft.logoDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={draft.logoDataUrl} alt="" className="h-12 w-12 object-contain" />
                )}
                <div>
                  <div className="text-sm font-black" style={{ color: brand }}>{isAr ? names.ar : names.en}</div>
                  {previewDoctor && <div className="text-xs font-bold text-[var(--clinic-ink)]">{previewDoctor}</div>}
                  {(previewTitle || draft.licenseNumber) && (
                    <div className="text-[10px] text-[var(--clinic-secondary)]">
                      {[previewTitle, draft.licenseNumber ? `${T('رقم الإجازة', 'Licence')}: ${draft.licenseNumber}` : ''].filter(Boolean).join(' • ')}
                    </div>
                  )}
                  {(previewAddress || draft.phone) && <div className="text-[10px] text-[var(--clinic-muted)]">{[previewAddress, draft.phone].filter(Boolean).join(' • ')}</div>}
                </div>
              </div>
              <div className="rounded-md px-2 py-0.5 text-[10px] font-extrabold" style={{ color: brand, backgroundColor: `${brand}14` }}>
                {T('الوصفة العلاجية', 'Prescription')}
              </div>
            </div>
          ) : (
            <div className="flex h-14 items-center justify-center border-b-2 border-dashed border-[var(--clinic-border)] text-[10px] text-[var(--clinic-muted)]">
              {T('مساحة فارغة لورق الترويسة المطبوع مسبقاً', 'Blank space for pre-printed letterhead paper')}
            </div>
          )}
          <div className="mt-3 flex items-end justify-between text-[10px] text-[var(--clinic-muted)]">
            <span>{(isAr ? draft.footerNoteAr : draft.footerNoteEn || draft.footerNoteAr) || ''}</span>
            <span className="relative flex h-12 w-28 items-end justify-center border-b border-slate-400">
              {draft.stampDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.stampDataUrl} alt="" className="absolute bottom-0 h-12 w-12 object-contain opacity-80" />
              )}
              {draft.signatureDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.signatureDataUrl} alt="" className="relative h-9 max-w-[6.5rem] object-contain" />
              )}
            </span>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">{T('اسم العيادة (عربي)', 'Clinic name (Arabic)')}</span>
            <input disabled={!canManage} value={names.ar} onChange={(e) => { setNames((n) => ({ ...n, ar: e.target.value })); setDirty(true); }} className="logos-input w-full text-xs" />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">{T('اسم العيادة (إنكليزي)', 'Clinic name (English)')}</span>
            <input disabled={!canManage} dir="ltr" value={names.en} onChange={(e) => { setNames((n) => ({ ...n, en: e.target.value })); setDirty(true); }} className="logos-input w-full text-xs" />
          </label>
          {field('doctorNameAr', 'اسم الطبيب (عربي)', 'Doctor name (Arabic)')}
          {field('doctorNameEn', 'اسم الطبيب (إنكليزي)', 'Doctor name (English)', { dir: 'ltr' })}
          {field('doctorTitleAr', 'اللقب العلمي (عربي)', 'Title (Arabic)', { placeholder: T('مثال: اختصاص الأمراض الباطنية', 'e.g. Internal medicine specialist') })}
          {field('doctorTitleEn', 'اللقب العلمي (إنكليزي)', 'Title (English)', { dir: 'ltr' })}
          {field('licenseNumber', 'رقم الإجازة / النقابة', 'Licence / syndicate number', { dir: 'ltr' })}
          {field('phone', 'هاتف العيادة', 'Clinic phone', { dir: 'ltr' })}
          {field('whatsappPhone', 'واتساب', 'WhatsApp', { dir: 'ltr' })}
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-[var(--clinic-secondary)]">{T('لون الترويسة', 'Header colour')}</span>
            <div className="flex gap-2">
              <input type="color" disabled={!canManage} value={brand} onChange={(e) => setText('primaryColor', e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-[var(--clinic-border)]" />
              <input disabled={!canManage} dir="ltr" value={draft.primaryColor ?? ''} onChange={(e) => setText('primaryColor', e.target.value)} className="logos-input w-full font-mono text-xs" />
            </div>
          </label>
          {field('addressAr', 'العنوان (عربي)', 'Address (Arabic)')}
          {field('addressEn', 'العنوان (إنكليزي)', 'Address (English)', { dir: 'ltr' })}
          {field('footerNoteAr', 'ملاحظة أسفل الورقة (عربي)', 'Footer note (Arabic)', { placeholder: T('مثال: يرجى إحضار الوصفة عند المراجعة', 'e.g. Please bring this on your next visit') })}
          {field('footerNoteEn', 'ملاحظة أسفل الورقة (إنكليزي)', 'Footer note (English)', { dir: 'ltr' })}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {imageSlot('logoDataUrl', 'الشعار', 'Logo', ImagePlus)}
          {imageSlot('stampDataUrl', 'الختم', 'Stamp', Stamp)}
          {imageSlot('signatureDataUrl', 'التوقيع', 'Signature', PenLine)}
        </div>

        <label className="mt-4 flex cursor-pointer items-center justify-between rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2.5">
          <span className="text-xs font-semibold text-[var(--clinic-ink)]">
            {T('طباعة الترويسة (أوقفها إذا كنت تطبع على ورق ترويسة جاهز)', 'Print the header (turn off when printing on pre-printed letterhead paper)')}
          </span>
          <input
            type="checkbox"
            disabled={!canManage}
            checked={draft.showHeaderOnPrint}
            onChange={(e) => { setDraft((d) => ({ ...d, showHeaderOnPrint: e.target.checked })); setDirty(true); }}
            className="h-4 w-4 accent-[var(--clinic-accent)]"
          />
        </label>

        {canManage ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || !dirty} onClick={() => void save()} className="logos-btn-primary flex items-center gap-1.5 px-4 py-2 text-xs font-bold disabled:opacity-50">
              <Save className="h-3.5 w-3.5" /> {busy ? T('جارٍ الحفظ…', 'Saving…') : T('حفظ الترويسة', 'Save letterhead')}
            </button>
            {msg && <span className={`text-xs font-semibold ${msg.ok ? 'text-[var(--alert-success)]' : 'text-[var(--alert-critical)]'}`}>{msg.text}</span>}
          </div>
        ) : (
          <p className="mt-4 text-[11px] text-[var(--clinic-muted)]">{T('يعدّل الطبيب أو المدير هذه الإعدادات.', 'The doctor or an administrator edits these settings.')}</p>
        )}
      </div>

      <div className="logos-card p-5">
        <h2 className="flex items-center gap-2 text-base font-black text-[var(--clinic-ink)]">
          <Sparkles className="h-4 w-4 text-[var(--clinic-accent)]" /> {T('الذكاء الاصطناعي في العيادة', 'AI in this clinic')}
        </h2>
        <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
          {T(
            'اختر الميزات التي تستخدمها عيادتك. الميزة الموقوفة لا تُستدعى ولا تستهلك رصيداً. باقتك ورصيدك يبقيان كما هما.',
            'Choose which features your clinic uses. A switched-off feature is never called and uses no credit. Your plan and balance are unchanged.'
          )}
        </p>
        <div className="mt-4 space-y-2.5">
          {CLINIC_AI_FEATURES.map((f) => (
            <label key={f} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2.5">
              <span>
                <span className="block text-xs font-semibold text-[var(--clinic-ink)]">{T(AI_LABELS[f].ar, AI_LABELS[f].en)}</span>
                <span className="block text-[10px] text-[var(--clinic-muted)]">{T(AI_LABELS[f].hintAr, AI_LABELS[f].hintEn)}</span>
              </span>
              <input
                type="checkbox"
                disabled={!canManage || aiBusy}
                checked={ai.enabled[f] !== false}
                onChange={(e) => void saveAi({ enabled: { [f]: e.target.checked } })}
                className="h-4 w-4 shrink-0 accent-[var(--clinic-accent)]"
              />
            </label>
          ))}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2.5">
            <span>
              <span className="block text-xs font-semibold text-[var(--clinic-ink)]">{T('السماح للاستقبال بالإكمال الذكي', 'Allow reception to use smart autocomplete')}</span>
              <span className="block text-[10px] text-[var(--clinic-muted)]">{T('المساعد السريري والتوثيق الصوتي للطبيب فقط دائماً.', 'The clinical copilot and voice documentation are always doctor-only.')}</span>
            </span>
            <input
              type="checkbox"
              disabled={!canManage || aiBusy}
              checked={ai.secretaryCanUseAi}
              onChange={(e) => void saveAi({ secretaryCanUseAi: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[var(--clinic-accent)]"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2.5">
            <span>
              <span className="block text-xs font-semibold text-[var(--clinic-ink)]">{T('الإملاء الصوتي في الحقول', 'Voice input in text fields')}</span>
              <span className="block text-[10px] text-[var(--clinic-muted)]">{T(DICTATION_NOTICE[0], DICTATION_NOTICE[1])}</span>
            </span>
            <input
              type="checkbox"
              disabled={!canManage || aiBusy}
              checked={ai.browserDictation === true}
              onChange={(e) => void saveAi({ browserDictation: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[var(--clinic-accent)]"
            />
          </label>
        </div>
        <h3 className="mt-5 text-sm font-black text-[var(--clinic-ink)]">{T('الوكلاء', 'Agents')}</h3>
        <p className="mt-0.5 text-[11px] text-[var(--clinic-secondary)]">{T('المساعد السريري والتوثيق الصوتي في الأعلى. الموقوف لا يعمل ولا يستهلك رصيداً.', 'The clinical copilot and voice documentation are above. A switched-off agent does not run and uses no credit.')}</p>
        <div className="mt-2 space-y-2.5" data-testid="agent-switches">
          {AGENT_SWITCHES.map((a) => (
            <label key={a} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2.5">
              <span>
                <span className="block text-xs font-semibold text-[var(--clinic-ink)]">{T(AGENT_LABELS[a].ar, AGENT_LABELS[a].en)}</span>
                <span className="block text-[10px] text-[var(--clinic-muted)]">{T(AGENT_LABELS[a].hintAr, AGENT_LABELS[a].hintEn)}</span>
              </span>
              <input
                type="checkbox"
                disabled={!canManage || aiBusy}
                checked={agentEnabled(ai, a)}
                onChange={(e) => void saveAi({ agents: { [a]: e.target.checked } })}
                className="h-4 w-4 shrink-0 accent-[var(--clinic-accent)]"
              />
            </label>
          ))}
        </div>
        {aiMsg && <p className="mt-2 text-xs font-semibold text-[var(--alert-critical)]">{aiMsg}</p>}
      </div>
    </>
  );
}
