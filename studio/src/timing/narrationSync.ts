// src/timing/narrationSync.ts -- what the narrator says happens, the viewer hears and sees on that word.
// Scans a scene's spoken words for sound and impact words and returns sound / effect hits anchored to the
// exact word. Pure (no React); compileTimeline adds them unless the writer already placed the same cue.

export interface SyncHit { word: number; sfx?: string; gainDb?: number; fx?: string; repeat?: number }

interface Rule { re: RegExp; sfx?: string; gainDb?: number; fx?: string; repeat?: number; needs?: RegExp }

// order matters: the first rule that matches a word wins for that word
const RULES: Rule[] = [
  { re: /^(knock|knocks|knocked|knocking)$/, sfx: 'knock', gainDb: -4, fx: 'zoomPunch' },
  { re: /^(bang|bangs|banged|banging|slam|slams|slammed|slamming)$/, sfx: 'slam', gainDb: -4, fx: 'shake' },
  { re: /^(creak|creaks|creaked|creaking|creaky)$/, sfx: 'creak', gainDb: -6 },
  { re: /^(scream|screams|screamed|screaming|shriek|shrieked|shrieking|shrieks)$/, sfx: 'screamGirl', gainDb: -6, fx: 'flashRed', needs: /\b(she|her|girl|girls|woman|sister|mother|mum|mom|daughter|lady|wife)\b/ },
  { re: /^(scream|screams|screamed|screaming|yell|yells|yelled|shout|shouted)$/, sfx: 'screamMan', gainDb: -6, fx: 'flashRed', needs: /\b(he|him|his|man|boy|brother|father|dad|son|guy)\b/ },
  { re: /^(scream|screams|screamed|screaming|shriek|shrieked|shrieking|shrieks)$/, sfx: 'scream', gainDb: -6, fx: 'flashRed' },
  { re: /^(whisper|whispers|whispered|whispering)$/, sfx: 'whisper', gainDb: -8 },
  { re: /^(rings|rang|ringing)$/, sfx: 'phoneRing', gainDb: -8, needs: /\b(phone|call|calls|called|line|desk|landline)\b/ },
  { re: /^(buzz|buzzes|buzzed|buzzing|vibrates|vibrated|vibrating)$/, sfx: 'buzz', gainDb: -10 },
  { re: /^(footsteps|footstep|steps)$/, sfx: 'stepWood', gainDb: -10, repeat: 3 },
  { re: /^(shatter|shatters|shattered|smash|smashed|smashes)$/, sfx: 'glassBreak', gainDb: -5, fx: 'shake' },
  { re: /^(thunder|thunders)$/, sfx: 'thunder', gainDb: -5 },
  { re: /^(lightning)$/, fx: 'lightning' },
  { re: /^(flicker|flickers|flickered|flickering)$/, fx: 'lightFlicker' },
  { re: /^(blackout)$/, fx: 'blackout' },
  { re: /^(drip|drips|dripped|dripping)$/, sfx: 'drip', gainDb: -10 },
  { re: /^(heartbeat|heartbeats|pounding)$/, sfx: 'heartbeat', gainDb: -8 },
  { re: /^(breath|breathing|breathes|breathed|panting|gasp|gasped)$/, sfx: 'breath', gainDb: -10 },
  { re: /^(scratch|scratches|scratched|scratching|scrape|scrapes|scraped|scraping|clawing)$/, sfx: 'scrape', gainDb: -8, needs: /\b(door|doors|wall|walls|window|glass|floor|ceiling|wood|coffin|lid|underneath|under)\b/ },
  { re: /^(static|crackles|crackled|crackling)$/, sfx: 'static', gainDb: -10 },
  { re: /^(bell|bells|chimes|chimed|tolls|tolled)$/, sfx: 'bell', gainDb: -7 },
  { re: /^(lullaby)$/, sfx: 'musicBox', gainDb: -10 },
  { re: /^(unlocks|unlocked|deadbolt|clicks|clicked)$/, sfx: 'deadbolt', gainDb: -8 },
  { re: /^(growl|growls|growled|growling|snarl|snarled)$/, sfx: 'growl', gainDb: -7, fx: 'shake' },
  { re: /^(thud|thuds|thump|thumps|thumped|crash|crashes|crashed)$/, sfx: 'thump', gainDb: -5, fx: 'shake' },
  { re: /^(howl|howls|howled|howling|wind)$/, sfx: 'wind', gainDb: -10 },
  { re: /^(beep|beeps|beeped|beeping)$/, sfx: 'beep', gainDb: -10 },
  { re: /^(flatline|flatlines|flatlined)$/, sfx: 'flatline', gainDb: -8 },
  { re: /^(opens|opened|swung|swings)$/, sfx: 'doorOpen', gainDb: -9, needs: /\b(door|doors|gate|hatch|closet|wardrobe)\b/ },
  { re: /^(siren|sirens)$/, sfx: 'siren', gainDb: -10 },
  { re: /^(bark|barks|barked|barking)$/, sfx: 'bark', gainDb: -8 },
  { re: /^(moan|moans|moaned|moaning|groan|groans|groaned|groaning)$/, sfx: 'moan', gainDb: -9 },
  { re: /^(crow|crows|caw|caws|cawing)$/, sfx: 'caw', gainDb: -10 },
  { re: /^(engine|headlights|tyres|tires|honk|honked)$/, sfx: 'carPass', gainDb: -11 },
  // shock words: a sting and a zoom hit (once per scene)
  { re: /^(behind|blood|bleeding|dead|corpse|body|smiling|grinning|grin|teeth|eyes|staring|stared|wrong)$/, sfx: 'sting', gainDb: -9, fx: 'zoomPunch' },
];

const SHOCK = 'sting';

/** Sound / effect hits for one scene's spoken words (lowercase), at most `max` (first come first served). */
export function narrationHits(spoken: string[], opts: { skipSfx?: Set<string>; skipFx?: Set<string>; max?: number } = {}): SyncHit[] {
  const text = spoken.join(' ');
  const out: SyncHit[] = [];
  const usedSfx = new Set<string>(), usedFx = new Set<string>();
  const max = opts.max ?? 3;
  for (let i = 0; i < spoken.length && out.length < max; i++) {
    const w = spoken[i].replace(/[^a-z']/g, '');
    const r = RULES.find(x => x.re.test(w) && (!x.needs || x.needs.test(text)));
    if (!r) continue;
    const sfx = r.sfx && !opts.skipSfx?.has(r.sfx) && !usedSfx.has(r.sfx) ? r.sfx : undefined;
    const fx = r.fx && !opts.skipFx?.has(r.fx) && !usedFx.has(r.fx) ? r.fx : undefined;
    if (!sfx && !fx) continue;
    // the shock sting is a seasoning: only once per scene and not when a real sound already landed
    if (sfx === SHOCK && out.some(h => h.sfx)) continue;
    if (sfx) usedSfx.add(sfx);
    if (fx) usedFx.add(fx);
    out.push({ word: i, sfx, gainDb: r.gainDb, fx, repeat: r.repeat });
  }
  return out;
}
