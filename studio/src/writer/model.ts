// src/writer/model.ts -- how a story pass gets answered.
//  - "gemini": a direct Google Gemini call (used when GEMINI_API_KEY is set; the free key the factory also uses).
//  - "agent": answer by hand. The engine writes passNN.request.json and exits with E_STORY_PENDING (exit code 11);
//    save the JSON answer as passNN.json and re-run the command. Answers already on disk are replayed.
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

export class GeminiModel implements StoryModel {
  name = 'gemini';
  constructor(private key: string, private model = process.env.GEMINI_MODEL || 'gemini-2.5-flash') {}
  async answer(call: PassCall, dir: string): Promise<unknown> {
    mkdirSync(dir, { recursive: true });
    const ans = path.join(dir, `${call.stem}.json`);
    if (existsSync(ans)) return validated(call, parseJsonLoose(readFileSync(ans, 'utf8')), path.relative(process.cwd(), ans));
    const base = process.env.GEMINI_BASE_URL?.trim() || 'https://generativelanguage.googleapis.com';
    const res = await fetch(`${base}/v1beta/models/${this.model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: call.system + '\n\nReply with ONE JSON object only.' }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(call.input) }] }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 32768 },
      }),
    });
    if (!res.ok) throw new StudioError('E_STORY_API', 'write', `the model API answered ${res.status}: ${(await res.text()).slice(0, 300)}`, 'Check GEMINI_API_KEY and try again');
    const body = await res.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    const text = (body.candidates?.[0]?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? '').join('');
    const data = validated(call, parseJsonLoose(text), `the ${call.pass} answer`);
    writeFileSync(ans, JSON.stringify(data, null, 2));
    return data;
  }
}

export function modelFor(name: string | undefined, stub?: StoryModel): StoryModel {
  const n = name ?? (process.env.GEMINI_API_KEY ? 'gemini' : 'agent');
  if (n === 'stub') { if (!stub) throw new Error('stub model not provided'); return stub; }
  if (n === 'gemini') {
    if (!process.env.GEMINI_API_KEY) throw new StudioError('E_STORY_API', 'write', 'GEMINI_API_KEY is not set', 'Set the key (free at aistudio.google.com), or use --model agent to answer each pass by hand');
    return new GeminiModel(process.env.GEMINI_API_KEY);
  }
  return new AgentModel();
}
