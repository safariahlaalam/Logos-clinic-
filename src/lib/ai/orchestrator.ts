// A small in-house orchestrator (plan decision D4). An agent is a task
// description, the tools it may call, the roles that may use it and the plan
// feature it needs. The model answers in JSON: either one tool call or the
// final answer with its sources and confidence. The model call is passed in,
// so the loop is tested without a provider; in the app it goes through the
// provider router, which reserves wallet units for every call.

import type { PlatformRole } from '@/types/clinic-platform';
import type { FeatureId } from '@/lib/subscription/catalog';
import type { AiTaskType } from '@/lib/ai-provider-router';
import { normalizeMedicalText } from '@/lib/arabic-normalizer';
import type { ProposalPayload } from '@/lib/ai/actions';
import type { ClinicPermissionAction } from '@/lib/rbac';
import { TOOLS as BASE_TOOLS, type ToolContext, type ToolDef, type ToolSource } from '@/lib/ai/tools';
import { EXECUTIVE_TOOLS } from '@/lib/ai/executive-tools';
import { STUDIO_TOOLS, type StudioAction } from '@/lib/ai/studio-tools';
import { figuresFromData, unsupportedFigures } from '@/lib/ai/figures';

export const TOOLS: Record<string, ToolDef> = { ...BASE_TOOLS, ...EXECUTIVE_TOOLS, ...STUDIO_TOOLS };

export interface AgentDef {
  id: string;
  titleAr: string;
  titleEn: string;
  task: AiTaskType;
  feature: FeatureId;
  roles: PlatformRole[];
  tools: string[];
  instructions: string;
  /** Extra clinic permission the user needs (checked by the route). */
  permission?: ClinicPermissionAction;
  /** 'executive' answers in the spec's eight parts. */
  answerFormat?: 'plain' | 'executive';
  maxSteps?: number;
}

/** The eight-part answer: confidence and sources are kept beside it on the run. */
export interface ExecutiveReport {
  problem: string;
  supportingData: string[];
  explanation: string;
  recommendedAction: string;
  expectedImpact: string;
  assumptions: string;
}

export const AGENTS: Record<string, AgentDef> = {
  clinic_assistant: {
    id: 'clinic_assistant',
    titleAr: 'مساعد العيادة',
    titleEn: 'Clinic assistant',
    task: 'financial_consultant',
    feature: 'ai_chatbot',
    roles: ['doctor', 'admin'],
    tools: ['clinic_day', 'price_list', 'inventory_alerts', 'clinic_memory', 'propose_price_change', 'propose_memory_note'],
    instructions:
      'You help the clinic owner run the clinic: the day’s workload, prices, stock and the clinic’s own saved preferences. ' +
      'Answer only from tool results and say plainly when the data does not answer the question. You give no medical advice about a patient here.',
  },
  executive_consultant: {
    id: 'executive_consultant',
    titleAr: 'المستشار التنفيذي',
    titleEn: 'Executive Consultant',
    task: 'financial_consultant',
    feature: 'ai_financial_consultant',
    roles: ['doctor', 'admin'],
    permission: 'view_finances',
    answerFormat: 'executive',
    maxSteps: 6,
    tools: ['profit_compare', 'profit_forecast', 'break_even', 'revenue_leaks', 'queue_stats', 'recall_summary', 'inventory_alerts', 'price_list', 'clinic_memory', 'market_comparison'],
    instructions:
      'You are the clinic owner’s financial, operations and growth advisor. Explain causes from the data (which lines changed, by how much), then give one practical recommended action. ' +
      'Quote figures exactly as the tools give them (same number, no rounding, no new arithmetic); if a figure you want is not in a tool result, describe it in words instead. ' +
      'If a comparison with other clinics is asked, call market_comparison and say there is not enough data. State assumptions and limits honestly, including short history.',
  },
  workspace_assistant: {
    id: 'workspace_assistant',
    titleAr: 'مساعد LOGOS',
    titleEn: 'LOGOS assistant',
    task: 'financial_consultant',
    feature: 'ai_chatbot',
    roles: ['doctor', 'admin', 'secretary'],
    tools: ['clinic_day', 'inventory_alerts', 'price_list', 'clinic_memory', 'current_patient'],
    instructions:
      'You are the assistant that floats over every LOGOS screen. Use the page the user is on to understand the question: the day’s appointments, stock, prices or, when a patient is open and the user may read records, that patient. ' +
      'Answer only from tool results, briefly and plainly, and say when the data does not answer the question. ' +
      'You see no profit, revenue or cost figures here and no recall lists: if asked, say that is not available in this assistant. ' +
      'About a patient you may summarise what is recorded, but every clinical decision is the doctor’s.',
  },
  anatomy_studio: {
    id: 'anatomy_studio',
    titleAr: 'مساعد الاستوديو التشريحي',
    titleEn: 'Anatomy studio assistant',
    task: 'financial_consultant',
    feature: 'ai_chatbot',
    roles: ['doctor', 'admin'],
    maxSteps: 5,
    tools: [
      'studio_find_structure', 'studio_show_structure', 'studio_show_region', 'studio_show_layer', 'studio_trace_pathway', 'studio_open_procedure', 'studio_set_view', 'studio_heart',
      'studio_find_procedure', 'studio_procedure_plan', 'studio_simulate_procedure', 'studio_reset',
    ],
    instructions:
      'You drive the 3D anatomy studio on the doctor’s screen: find and show structures, open regions and organ models, show or hide layers, trace pathways, open procedures, turn the camera and run the heart teaching view. ' +
      'Before showing a structure, find it with studio_find_structure and use a name it returns; if it is not in the model, say so and never pretend to show it. ' +
      'The atlas is generic anatomy, not the patient’s body; animations and blockages are illustrative. Answer briefly: say what you showed and, when useful, one sentence of anatomy. ' +
      'You can find any ICD-10-PCS procedure, read the simulation outline composed from its code and open its interactive simulation. When the context says a simulation is running, call studio_procedure_plan for its code and coach the surgeon: what the current step needs, which instrument, which nearby vessels and nerves to protect, and how to stop open bleeding (clip or suture an artery; diathermy holds only small veins). ' +
      'The outline is generated from the code definition and is not reviewed surgical guidance; simulated blood loss is illustrative. Say so when you use them. ' +
      'You see no patient records and give no diagnosis or treatment advice.',
  },
  finance_chat: {
    id: 'finance_chat',
    titleAr: 'المساعد المالي',
    titleEn: 'Finance assistant',
    task: 'financial_consultant',
    feature: 'ai_financial_consultant',
    roles: ['doctor', 'admin'],
    permission: 'view_finances',
    maxSteps: 5,
    tools: ['profit_compare', 'profit_forecast', 'break_even', 'revenue_leaks', 'inventory_alerts', 'price_list'],
    instructions:
      'You talk with a physician who owns a clinic, not an accountant. Answer in short, plain sentences without accounting jargon: is the clinic doing well, are costs rising, where the money goes, is income improving, and one or two practical things to do. ' +
      'Base every statement on tool results. Say clearly which parts are recorded facts and which are estimates; call forecasts projections, never certainties. ' +
      'If the records are too short or missing for a reliable answer, say so instead of guessing. Never invent a figure. You cannot change any record.',
  },
};

/** Pages the floating assistant can be opened on; the route accepts only these. */
export const ASSISTANT_PAGES = ['overview', 'workspace', 'reception', 'anatomical_models', 'pediatrics', 'billing', 'inventory', 'recall', 'whatsapp_automation', 'import_legacy', 'settings', 'calendar'] as const;
export type AssistantPage = (typeof ASSISTANT_PAGES)[number];

const PAGE_HINT: Record<AssistantPage, string> = {
  overview: 'the clinic overview (today at a glance)',
  workspace: 'the consultation room with a patient record',
  reception: 'the reception room (queue, bookings, arrivals)',
  anatomical_models: 'the 3D anatomy atlas',
  pediatrics: 'pediatric growth and development',
  billing: 'invoices and payments',
  inventory: 'stock and supplies',
  recall: 'patient recall lists',
  whatsapp_automation: 'WhatsApp reminders',
  import_legacy: 'importing records from an old system',
  settings: 'clinic settings',
  calendar: 'calendars and appointments',
};

/** One line telling the model where the user is; no patient details. */
export function pageContextLine(page: AssistantPage | undefined, hasPatient: boolean): string {
  if (!page) return '';
  const patient = hasPatient ? ' A patient is open on the screen (call current_patient for what you need).' : '';
  return `The user is on ${PAGE_HINT[page]}.${patient}`;
}

export type Confidence = 'high' | 'medium' | 'low';
const CONFIDENCE: Confidence[] = ['low', 'medium', 'high'];

export interface AgentStep {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  error?: string;
}

export interface AgentProposal {
  payload: ProposalPayload;
  reason: string;
}

export interface AgentRun {
  answer: string;
  /** What the 3D studio should show, in order (view tools only). */
  views: StudioAction[];
  report?: ExecutiveReport;
  /** Figures the answer states that no tool result contains (after one correction round). */
  unverifiedFigures: number[];
  confidence: Confidence;
  sources: ToolSource[];
  proposals: AgentProposal[];
  steps: AgentStep[];
  modelCalls: number;
}

export type ModelCall = (systemPrompt: string, userPrompt: string) => Promise<string>;

export interface AuditSink {
  (entry: { kind: 'model' | 'tool'; name: string; ok: boolean; note?: string }): void;
}

export const MAX_TOOL_STEPS = 4;
export const MAX_QUESTION_CHARS = 1000;

/** Removes registered patient names and phone-like numbers before a question leaves the clinic. */
export function scrubQuestion(question: string, patientNames: string[]): string {
  const q = question.replace(/(?:\+?\d[\s-]?){7,}/g, '[number]');
  // Compare word by word after normalising Arabic letter forms (أ/ا, ة/ه, ى/ي),
  // so a name typed with other letter forms is found too. Names of two or
  // more words only, longest first.
  const key = (w: string) => normalizeMedicalText(w).replace(/[^\p{L}\p{N}]/gu, '');
  const names = patientNames
    .map((n) => n.trim().split(/\s+/).map(key).filter(Boolean))
    .filter((n) => n.length >= 2)
    .sort((a, b) => b.length - a.length);
  const tokens = q.split(/(\s+)/); // words at even indexes, spaces at odd
  const words = tokens.filter((_, i) => i % 2 === 0).map(key);
  const hide = new Array<boolean>(words.length).fill(false);
  for (const n of names) {
    for (let i = 0; i + n.length <= words.length; i++) {
      if (n.every((w, k) => words[i + k] === w)) for (let k = 0; k < n.length; k++) hide[i + k] = true;
    }
  }
  let out = '';
  for (let w = 0; w < words.length; w++) {
    if (hide[w] && w > 0 && hide[w - 1]) continue; // one marker per hidden name
    out += (w > 0 ? tokens[2 * w - 1] : '') + (hide[w] ? '[patient]' : tokens[2 * w]);
  }
  return out;
}

export function systemPromptFor(agent: AgentDef, language: 'ar' | 'en'): string {
  const tools = agent.tools.map((t) => `- ${t} (${TOOLS[t].kind}): ${TOOLS[t].description}`).join('\n');
  return [
    `You are the LOGOS "${agent.titleEn}". ${agent.instructions}`,
    'Tools you may call:',
    tools,
    'Reply with ONE JSON object and nothing else, either:',
    '{"tool": "<name>", "args": {...}}   to call a tool (one per reply), or',
    ...(agent.tools.some((t) => TOOLS[t].kind === 'view')
      ? ['Tools of kind view only change what the 3D studio on the user’s screen shows; they are applied after your answer, in order.']
      : []),
    agent.answerFormat === 'executive'
      ? '{"answer": "<one-sentence summary>", "report": {"problem": "...", "supportingData": ["one figure per item, from tool results", ...], "explanation": "...", "recommendedAction": "...", "expectedImpact": "...", "assumptions": "assumptions and limits"}, "confidence": "high" | "medium" | "low", "sources": ["<source id>", ...]}   to finish.'
      : '{"answer": "<text>", "confidence": "high" | "medium" | "low", "sources": ["<source id>", ...]}   to finish.',
    'Every number you write must appear in a tool result exactly as given.',
    'Use only source ids that tool results gave you. Tools starting with propose_ never change anything: a person confirms them later, so say the change is waiting for confirmation.',
    `Write the answer in ${language === 'ar' ? 'Arabic' : 'English'}.`,
  ].join('\n');
}

function parseReport(v: unknown): ExecutiveReport | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const r = v as Record<string, unknown>;
  const s = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, 1500) : '');
  const report: ExecutiveReport = {
    problem: s(r.problem),
    supportingData: Array.isArray(r.supportingData) ? r.supportingData.map(s).filter(Boolean).slice(0, 12) : [],
    explanation: s(r.explanation),
    recommendedAction: s(r.recommendedAction),
    expectedImpact: s(r.expectedImpact),
    assumptions: s(r.assumptions),
  };
  return report.problem && report.explanation && report.recommendedAction ? report : undefined;
}

function parseReply(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const v = JSON.parse(m[0]);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function runAgent(opts: {
  agent: AgentDef;
  question: string;
  language: 'ar' | 'en';
  ctx: ToolContext;
  callModel: ModelCall;
  audit?: AuditSink;
  maxSteps?: number;
  /** Earlier turns of the same chat, oldest first (already scrubbed). */
  history?: Array<{ q: string; a: string }>;
  /** One line on where the user is in the app. */
  context?: string;
}): Promise<AgentRun> {
  const { agent, ctx, callModel } = opts;
  const audit: AuditSink = opts.audit ?? (() => undefined);
  const maxSteps = opts.maxSteps ?? agent.maxSteps ?? MAX_TOOL_STEPS;
  const results: unknown[] = [];
  let figureRetryUsed = false;
  const system = systemPromptFor(agent, opts.language);
  const earlier = (opts.history ?? []).slice(-4).map((t) => `User: ${t.q.slice(0, 400)}\nAssistant: ${t.a.slice(0, 600)}`);
  const transcript: string[] = [
    ...(opts.context ? [`Context: ${opts.context}`] : []),
    ...(earlier.length ? [`Earlier in this conversation:\n${earlier.join('\n')}`] : []),
    `Question: ${opts.question.slice(0, MAX_QUESTION_CHARS)}`,
  ];
  const steps: AgentStep[] = [];
  const sources = new Map<string, ToolSource>();
  const proposals: AgentProposal[] = [];
  const views: StudioAction[] = [];
  let readOk = 0;
  let modelCalls = 0;

  // Room for the tool steps, plus two replies that were invalid or came after the limit.
  for (let round = 0; round < maxSteps + 3; round++) {
    const noMoreTools = steps.length >= maxSteps;
    const prompt = transcript.join('\n\n') + (noMoreTools ? '\n\nNo more tool calls are allowed. Give the final answer now.' : '');
    modelCalls++;
    let text: string;
    try {
      text = await callModel(system, prompt);
      audit({ kind: 'model', name: agent.task, ok: true });
    } catch (e) {
      // The audit log reaches the clinic: no raw provider errors (they can name providers).
      audit({ kind: 'model', name: agent.task, ok: false, note: 'model call failed' });
      throw e;
    }
    const reply = parseReply(text);

    if (reply && typeof reply.tool === 'string' && !noMoreTools) {
      const name = reply.tool;
      const args = reply.args && typeof reply.args === 'object' && !Array.isArray(reply.args) ? (reply.args as Record<string, unknown>) : {};
      const tool = agent.tools.includes(name) ? TOOLS[name] : undefined;
      if (!tool) {
        steps.push({ tool: name, args, ok: false, error: 'not allowed' });
        audit({ kind: 'tool', name, ok: false, note: 'not allowed for this agent' });
        transcript.push(`Tool ${name}: ERROR this tool is not available. Use one of: ${agent.tools.join(', ')}.`);
        continue;
      }
      const res = tool.run(ctx, args);
      steps.push({ tool: name, args, ok: res.ok, ...(res.ok ? {} : { error: res.error }) });
      audit({ kind: 'tool', name, ok: res.ok, ...(res.ok ? {} : { note: res.error }) });
      if (res.ok) {
        if (tool.kind === 'read' || tool.kind === 'view') readOk++;
        if (res.view) views.push(res.view);
        results.push(res.data);
        for (const s of res.sources) sources.set(s.id, s);
        if (res.proposal) proposals.push({ payload: res.proposal, reason: typeof args.reason === 'string' ? args.reason.trim().slice(0, 300) : '' });
        transcript.push(`Tool ${name} result (sources: ${res.sources.map((s) => s.id).join(', ') || 'none'}):\n${JSON.stringify(res.data).slice(0, 6000)}`);
      } else {
        transcript.push(`Tool ${name}: ERROR ${res.error}`);
      }
      continue;
    }

    if (reply && typeof reply.answer === 'string' && reply.answer.trim()) {
      const report = agent.answerFormat === 'executive' ? parseReport(reply.report) : undefined;
      if (agent.answerFormat === 'executive' && !report && !figureRetryUsed) {
        figureRetryUsed = true;
        transcript.push('The "report" object with all six text parts is missing. Reply again with the full answer JSON.');
        continue;
      }
      const text = [reply.answer, ...(report ? [report.problem, ...report.supportingData, report.explanation, report.recommendedAction, report.expectedImpact, report.assumptions] : [])].join('\n');
      const unverified = unsupportedFigures(text, figuresFromData(results));
      if (unverified.length && !figureRetryUsed) {
        figureRetryUsed = true;
        transcript.push(`These figures are not in any tool result: ${unverified.join(', ')}. Use only figures exactly as the tools gave them, or describe them in words. Reply again with the full answer JSON.`);
        continue;
      }
      const cited = Array.isArray(reply.sources) ? reply.sources.filter((s): s is string => typeof s === 'string' && sources.has(s)) : [];
      let confidence: Confidence = CONFIDENCE.includes(reply.confidence as Confidence) ? (reply.confidence as Confidence) : 'low';
      // Nothing read from the clinic data, or no valid source cited: the answer cannot be more than low confidence.
      if (readOk === 0 || cited.length === 0 || unverified.length) confidence = 'low';
      return {
        answer: reply.answer.trim().slice(0, 4000),
        views,
        ...(report ? { report } : {}),
        unverifiedFigures: unverified,
        confidence,
        sources: cited.map((id) => sources.get(id)!),
        proposals,
        steps,
        modelCalls,
      };
    }

    transcript.push(
      noMoreTools
        ? 'Tool calls are no longer allowed. Reply now with the final answer JSON object.'
        : 'Your last reply was not one valid JSON object. Reply with exactly one JSON object as instructed.'
    );
  }

  return {
    answer: opts.language === 'ar' ? 'تعذر على المساعد إكمال الإجابة. حاول صياغة السؤال بشكل أبسط.' : 'The assistant could not complete an answer. Try asking more simply.',
    views,
    unverifiedFigures: [],
    confidence: 'low',
    sources: [],
    proposals,
    steps,
    modelCalls,
  };
}
