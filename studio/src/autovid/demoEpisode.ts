// Small built-in episode so the AutoVid composition opens in Remotion Studio without any clips (placeholders render).
import type { AutoVidEpisode } from './types.ts';

export const DEMO_EPISODE: AutoVidEpisode = {
  id: 'av-demo',
  format: 'autovid',
  title: 'Demo',
  hook: 'Demo episode',
  handle: '@animatedautovids',
  fps: 30,
  width: 1080,
  height: 1920,
  cast: [
    { id: 'hero', name: 'Kai', sheet: 'young man, curly hair', voice: 'young man, warm' },
    { id: 'ex', name: 'Mia', sheet: 'young woman, red dress', voice: 'young woman, sharp' },
  ],
  sets: [{ id: 'diner', sheet: 'red leather booths, warm tungsten pendants, night', lighting: 'warm practical key' }],
  shots: [
    { n: 1, kind: 'shot', dur: 0.9, set: 'diner', cast: ['hero', 'ex'], size: 'MS', angle: 'eye', camera: 'slow push-in', action: 'kneels holding an open ring box toward her', line: { speaker: 'hero', text: 'Marry me', censor: [] } },
    { n: 2, kind: 'shot', dur: 0.4, set: 'diner', cast: [], size: 'INSERT', angle: 'eye', camera: 'push-in', action: 'diamond ring sparkles', line: null },
    { n: 3, kind: 'shot', dur: 2.0, set: 'diner', cast: ['ex'], size: 'MCU', angle: 'eye', camera: 'slow push-in', action: 'wipes her face', line: { speaker: 'ex', text: 'You were my idiot', censor: ['idiot'] } },
    { n: 4, kind: 'card', dur: 0.6, text: '4 years later...' },
    { n: 5, kind: 'shot', dur: 1.2, set: 'diner', cast: ['hero'], size: 'CU', angle: 'low', camera: 'static', action: 'smirks', line: { speaker: 'hero', text: 'Hey stranger', censor: [] } },
    { n: 6, kind: 'flash', dur: 0.2 },
    { n: 7, kind: 'shot', dur: 1.5, set: 'diner', cast: ['hero'], size: 'ECU', angle: 'eye', camera: 'static', action: 'flat stare', line: { speaker: 'hero', text: 'You were just my idiot', censor: ['idiot'] } },
  ],
  music: { mood: 'playful-drama', gainDb: -18 },
  cost: { veoSeconds: 0, usd: 0 },
};
