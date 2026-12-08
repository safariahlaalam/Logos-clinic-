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
import { TOOLS, type ToolContext, type ToolSource } from '@/lib/ai/tools';

export interface AgentDef {
  id: string;
  titleAr: string;
  titleEn: string;
  task: AiTaskType;
  feature: FeatureId;
  roles: PlatformRole[];
  tools: string[];
  instructions: string;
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
};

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
    '{"answer": "<text>", "confidence": "high" | "medium" | "low", "sources": ["<source id>", ...]}   to finish.',
    'Use only source ids that tool results gave you. Tools starting with propose_ never change anything: a person confirms them later, so say the change is waiting for confirmation.',
    `Write the answer in ${language === 'ar' ? 'Arabic' : 'English'}.`,
  ].join('\n');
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
}): Promise<AgentRun> {
  const { agent, ctx, callModel } = opts;
  const audit: AuditSink = opts.audit ?? (() => undefined);
  const maxSteps = opts.maxSteps ?? MAX_TOOL_STEPS;
  const system = systemPromptFor(agent, opts.language);
  const transcript: string[] = [`Question: ${opts.question.slice(0, MAX_QUESTION_CHARS)}`];
  const steps: AgentStep[] = [];
  const sources = new Map<string, ToolSource>();
  const proposals: AgentProposal[] = [];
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
        if (tool.kind === 'read') readOk++;
        for (const s of res.sources) sources.set(s.id, s);
        if (res.proposal) proposals.push({ payload: res.proposal, reason: typeof args.reason === 'string' ? args.reason.trim().slice(0, 300) : '' });
        transcript.push(`Tool ${name} result (sources: ${res.sources.map((s) => s.id).join(', ') || 'none'}):\n${JSON.stringify(res.data).slice(0, 6000)}`);
      } else {
        transcript.push(`Tool ${name}: ERROR ${res.error}`);
      }
      continue;
    }

    if (reply && typeof reply.answer === 'string' && reply.answer.trim()) {
      const cited = Array.isArray(reply.sources) ? reply.sources.filter((s): s is string => typeof s === 'string' && sources.has(s)) : [];
      let confidence: Confidence = CONFIDENCE.includes(reply.confidence as Confidence) ? (reply.confidence as Confidence) : 'low';
      // Nothing read from the clinic data, or no valid source cited: the answer cannot be more than low confidence.
      if (readOk === 0 || cited.length === 0) confidence = 'low';
      return { answer: reply.answer.trim().slice(0, 4000), confidence, sources: cited.map((id) => sources.get(id)!), proposals, steps, modelCalls };
    }

    transcript.push(
      noMoreTools
        ? 'Tool calls are no longer allowed. Reply now with the final answer JSON object.'
        : 'Your last reply was not one valid JSON object. Reply with exactly one JSON object as instructed.'
    );
  }

  return {
    answer: opts.language === 'ar' ? 'تعذر على المساعد إكمال الإجابة. حاول صياغة السؤال بشكل أبسط.' : 'The assistant could not complete an answer. Try asking more simply.',
    confidence: 'low',
    sources: [],
    proposals,
    steps,
    modelCalls,
  };
}
