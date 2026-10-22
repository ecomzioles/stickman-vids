// npm run look:next -- --recent crimson,sodium [--prefer auto|<look>]  -> prints the look for a NEW story
import { cli } from '../src/cli.ts';
import { nextLook, LOOKS } from '../src/design/looks.ts';
cli(async (a) => {
  const recent = String(a.flags.recent ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const look = nextLook(recent, a.flags.prefer ? String(a.flags.prefer) : null);
  process.stdout.write(JSON.stringify({ look, mood: LOOKS[look].mood }) + '\n');
});
