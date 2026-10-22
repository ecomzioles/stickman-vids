import type { EpisodeInput } from '../timing/timeline.ts';
import { narrationBlocks, compileTimeline, type Timeline } from '../timing/timeline.ts';
import { fakeSynth } from '../voice/fake.ts';
import { alignWords } from '../timing/align.ts';

/** One scene of every kind in every interesting state, used by the gallery and golden stills. */
export const GALLERY_EPISODE: EpisodeInput = {
  series: { tag: 'THE BUILDING', night: 1, unit: 'APT 12B', nextTime: '2:41 AM' },
  scenes: [
    { id: 'bedroom', scene: 'bedroom', vo: 'Imagine you wake up and your phone is already glowing.', clock: '2:14', params: { lampOn: true, wardrobe: true }, chars: [{ id: 'you', pose: 'lieAsleep', poseTo: 'sitUp', poseAt: 'w4', face: 'calm', prop: 'phone' }] },
    { id: 'window', scene: 'window', vo: 'Outside, the moon sits over the city.', clock: '2:14' },
    { id: 'building', scene: 'building', vo: 'Across the street one window lights up.', clock: '2:15', fx: [{ name: 'lightOn', at: 'w3' }], params: { litWindow: { col: 2, row: 3 } } },
    { id: 'cascade', scene: 'building', vo: 'Then every window lights up at once.', clock: '2:16', params: { cascade: true } },
    { id: 'street', scene: 'street', vo: 'Something very tall walks down the street.', clock: '2:17', params: { headTurn: 40 } },
    { id: 'lock', scene: 'phone.lock', vo: 'One new message from the building.', clock: '2:18', phone: { notification: { from: 'THE BUILDING', text: 'Tenant of 12B. Please read the rules.' } } },
    { id: 'thread', scene: 'phone.thread', vo: 'It says welcome home and then it keeps typing.', clock: '2:18', accent: 'blue', lowerThird: 'TEXT FROM: THE BUILDING', lowerThirdTone: 'blue', phone: { contact: { name: 'The Building', sub: 'Unknown' }, thread: [{ dir: 'in', text: 'Welcome home, 12B.', time: '2:18 AM' }, { dir: 'in', typing: true }, { dir: 'in', text: 'Tonight there are three rules.' }], typing: { text: 'who is this?', at: 'w6' } } },
    { id: 'photo', scene: 'phone.photo', vo: 'A photo of you asleep, taken an hour ago.', clock: '2:19', params: { photo: 'IMG_0305 · 01:19 AM', crossfadeAt: 'w5' } },
    { id: 'rule', scene: 'switch', vo: 'Rule one. Never turn on a light.', clock: '2:20', ruleChip: { n: 1, text: 'NEVER TURN ON A LIGHT' }, clockFlash: true },
    { id: 'door', scene: 'door', vo: 'Something knocks. Knock. Knock. Knock.', clock: '2:31', clockFlash: true, knock: ['KNOCK.', 'KNOCK.', 'KNOCK.'], params: { light: 'cone', shadows: true, shadowsAt: 'w1', peephole: 'glow' }, cam: 'pushIn' },
    { id: 'doorside', scene: 'doorSide', vo: 'The door opens on its own.', clock: '2:32', accent: 'orange', lowerThird: 'YOUR VOICE · THROUGH THE DOOR', lowerThirdTone: 'orange', chars: [{ id: 'you', pose: 'stand', face: 'shock', facing: 'left', x: 0.74 }] },
    { id: 'bathroom', scene: 'bathroom', vo: 'You climb into the bathtub and wait.', clock: '2:33', chars: [{ id: 'you', pose: 'sitUp', face: 'worried' }] },
    { id: 'closet', scene: 'closet', vo: 'The wardrobe buzzes and the knobs glow.', clock: '2:34', params: { knobGlow: true } },
    { id: 'inside', scene: 'closet', vo: 'Inside, someone is crouched in the dark.', clock: '2:35', lowerThird: 'YOU · TOMORROW NIGHT', lowerThirdStyle: 'box', params: { inside: true }, chars: [{ id: 'other', pose: 'crouchHide', face: 'doppel', tint: 'red' }] },
    { id: 'mirror', scene: 'mirror', vo: 'The mirror fogs and writes one word.', clock: '2:36', fx: [{ name: 'handDraw', at: 'w2' }], params: { text: "DON'T TURN AROUND" } },
    { id: 'hallway', scene: 'hallway', vo: 'You run down the hallway together.', clock: '2:37', params: { grade: 'sepia' }, chars: [{ id: 'you', pose: 'run', face: 'scream' }, { id: 'other', pose: 'run', face: 'doppel', tint: 'red', x: 0.15 }] },
    { id: 'elevator', scene: 'elevator', vo: 'The elevator shows a floor that does not exist.', clock: '2:38', fx: [{ name: 'lightOn', at: 'w4' }], params: { lightOn: true, extra: '13' } },
    { id: 'stairwell', scene: 'stairwell', vo: 'The stairwell light flickers twice.', clock: '2:39', fx: [{ name: 'lightFlicker', at: 'w3' }], params: { flicker: true }, chars: [{ id: 'you', pose: 'hunch', face: 'worried' }] },
    { id: 'face', scene: 'face', vo: 'You do not breathe at all.', clock: '2:40', chars: [{ id: 'you', pose: 'stand', face: 'shock' }] },
    { id: 'hand', scene: 'hand', vo: 'Its hand has the same bandage as yours.', clock: '2:40' },
    { id: 'pair', scene: 'bedroom', vo: 'Two of you now, standing in the dark.', clock: '2:41', params: { dim: 0.3 }, chars: [{ id: 'other', pose: 'grabThroat', face: 'doppel', tint: 'red', x: 0.36, y: 0.66 }, { id: 'you', pose: 'armsUp', face: 'scream', facing: 'left', x: 0.6, y: 0.66 }] },
    { id: 'split', scene: 'split', vo: 'The phone says one thing. The door says another.', clock: '2:41', phone: { thread: [{ dir: 'in', text: 'Stay inside.' }, { dir: 'in', text: 'Open the door.' }] } },
    { id: 'black', scene: 'black', vo: 'And then, silence.', clock: '2:41' },
  ],
  poll: { question: 'PHONE OR DOOR?', vo: 'So who do you trust? The phone, or the door?', a: { label: 'PHONE', icon: 'phone', color: 'blue' }, b: { label: 'DOOR', icon: 'door', color: 'orange' } },
  teaser: { vo: 'Follow for night two.' },
};

/** Timeline for any episode using the offline placeholder voice timings (tests, gallery, previews). */
export function placeholderTimeline(ep: EpisodeInput, preRoll = 0.25): Timeline {
  const blocks = narrationBlocks(ep).map(b => b.parsed);
  const fk = fakeSynth(blocks.map(b => b.ttsText).join(' '));
  const al = alignWords(blocks.flatMap(b => b.spoken), fk.words);
  return compileTimeline(ep, al.words.map(w => ({ ...w, start: w.start + preRoll, end: w.end + preRoll })));
}
