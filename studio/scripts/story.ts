// npm run story -- <name> [--continue] [--seed N] [--model agent|anthropic|stub] [--winner LABEL] [--grade LOOK]
//                 [--direction "owner note"] [--ideas "a|b"] [--next "3:07 AM"]
// Runs the V2 five-pass story engine. In agent mode it exits 11 when a pass needs an answer (see RUNBOOK).
import path from 'node:path';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { runStory } from '../src/writer/engine.ts';
import { modelFor } from '../src/writer/model.ts';
import { StubModel } from '../src/writer/stub.ts';

cli(async (a) => {
  const name = a._[0];
  if (!name || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(name)) fail('E_USAGE', 'write', 'Give the episode a name like hf-007', 'npm run story -- hf-007 [--continue]');
  const seed = Number(a.flags.seed ?? Date.now() % 100000);
  const model = modelFor(a.flags.model as string | undefined, new StubModel(seed));
  const rep = await runStory({
    name, seed, model, mode: a.flags.continue ? 'continue' : 'new',
    winner: (a.flags.winner as string) ?? null, preferGrade: (a.flags.grade as string) ?? null, direction: (a.flags.direction as string) ?? null,
    ideas: a.flags.ideas ? String(a.flags.ideas).split('|') : [], nextTime: (a.flags.next as string) ?? undefined,
  });
  process.stdout.write(JSON.stringify({ ok: rep.ok, episode: path.join('episodes', `${name}.json`), rounds: rep.rounds, words: rep.words, storySec: rep.storySec, kit: rep.kit, hook: rep.hook.used, scores: rep.critic && { hook: rep.critic.hookScore, clarity: rep.critic.clarityScore, payoff: rep.critic.payoffScore, pacing: rep.critic.pacingScore }, summary: rep.critic?.oneSentenceSummary, similarity: rep.similarity }, null, 2) + '\n');
});
