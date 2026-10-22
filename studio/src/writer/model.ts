// src/writer/model.ts -- how a story pass gets answered.
//  - "anthropic": a direct Messages API call (used when ANTHROPIC_API_KEY is set).
//  - "agent": a hand-off to the scheduled Claude run. The engine writes passNN.request.json and exits with
//    E_STORY_PENDING (exit code 11); the agent writes passNN.json (critic and reader in FRESH sub-agents that see
//    only their request) and re-runs the command. Answers already on disk are replayed, so re-runs are free.
//  - "stub": deterministic offline answers (tests, `npm run story:dry`).
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { ZodTypeAny } from 'zod';
import { StudioError } from '../core/errors.ts';

export interface PassCall {
  pass: 'bible' | 'outline' | 'draft' | 'critic' | 'reader';
  /** file stem, e.g. "pass03-r1" */
  stem: string;
  system: string;
  input: unknown;
  schema: ZodTypeAny;
  /** isolation note for the agent: critic and reader must run in a fresh context */
  fresh?: boolean;
}

export interface StoryModel { name: string; answer(call: PassCall, dir: string): Promise<unknown> }

export function parseJsonLoose(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch { /* fall through */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error('no JSON object in the model answer');
}

function validated(call: PassCall, raw: unknown, where: string): unknown {
  const r = call.schema.safeParse(raw);
  if (!r.success) {
    const issues = r.error.issues.slice(0, 8).map(i => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new StudioError('E_STORY_SCHEMA', 'write', `${where} does not match the ${call.pass} schema: ${issues}`, `Fix ${where} so it matches src/writer/passes.ts (${call.pass}) and run the story command again`);
  }
  return r.data;
}

export class AgentModel implements StoryModel {
  name = 'agent';
  async answer(call: PassCall, dir: string): Promise<unknown> {
    mkdirSync(dir, { recursive: true });
    const ans = path.join(dir, `${call.stem}.json`);
    if (existsSync(ans)) return validated(call, parseJsonLoose(readFileSync(ans, 'utf8')), path.relative(process.cwd(), ans));
    const req = path.join(dir, `${call.stem}.request.json`);
    writeFileSync(req, JSON.stringify({
      pass: call.pass, answerFile: ans, fresh: !!call.fresh,
      howTo: call.fresh
        ? 'Answer in a FRESH sub-agent that receives only `system` and `input` from this file (independence matters). Save its JSON answer to answerFile, then re-run the story command.'
        : 'Answer with ONE JSON object following `system` for `input`. Save it to answerFile, then re-run the story command.',
      system: call.system, input: call.input,
    }, null, 2));
    throw new StudioError('E_STORY_PENDING', 'write', `story pass ${call.stem} (${call.pass}) needs an answer`, `Answer ${path.relative(process.cwd(), req)} and save the JSON to ${path.relative(process.cwd(), ans)}, then run the same command again`);
  }
}

export class AnthropicModel implements StoryModel {
  name = 'anthropic';
  constructor(private key: string, private models: { main: string; reader: string } = { main: 'claude-opus-5-5', reader: 'claude-haiku-5-5' }) {}
  async answer(call: PassCall, dir: string): Promise<unknown> {
    mkdirSync(dir, { recursive: true });
    const ans = path.join(dir, `${call.stem}.json`);
    if (existsSync(ans)) return validated(call, parseJsonLoose(readFileSync(ans, 'utf8')), path.relative(process.cwd(), ans));
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': this.key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: call.pass === 'reader' ? this.models.reader : this.models.main, max_tokens: 16000,
        system: call.system + '\n\nReply with ONE JSON object only.',
        messages: [{ role: 'user', content: JSON.stringify(call.input) }],
      }),
    });
    if (!res.ok) throw new StudioError('E_STORY_API', 'write', `the model API answered ${res.status}: ${(await res.text()).slice(0, 300)}`, 'Check ANTHROPIC_API_KEY and try again');
    const body = await res.json() as { content: { type: string; text?: string }[] };
    const text = body.content.filter(c => c.type === 'text').map(c => c.text).join('');
    const data = validated(call, parseJsonLoose(text), `the ${call.pass} answer`);
    writeFileSync(ans, JSON.stringify(data, null, 2));
    return data;
  }
}

export function modelFor(name: string | undefined, stub?: StoryModel): StoryModel {
  const n = name ?? (process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'agent');
  if (n === 'stub') { if (!stub) throw new Error('stub model not provided'); return stub; }
  if (n === 'anthropic') {
    if (!process.env.ANTHROPIC_API_KEY) throw new StudioError('E_STORY_API', 'write', 'ANTHROPIC_API_KEY is not set', 'Set the key, or use --model agent (the scheduled Claude run answers each pass)');
    return new AnthropicModel(process.env.ANTHROPIC_API_KEY);
  }
  return new AgentModel();
}
