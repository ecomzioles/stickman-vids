// TikTok captions. Hook + CTA + 4–6 rotating tags. No #reels, #explore or #shorts.
const BASE = ['#horrortok', '#scarystories', '#creepypasta', '#horrorstory', '#stickman', '#stickmananimation', '#animation', '#storytime', '#fyp'];

export function tiktokCaption(v: { title?: string; hook?: string; part?: number; series?: string }, now = Date.now()): string {
  const hook = (v.hook || v.title || 'A story after midnight').replace(/\s+/g, ' ').trim();
  const cta = v.part === 1 ? 'Follow for part 2.' : v.part === 2 ? 'Part 2.' : 'Follow for the next one.';
  const story = String(v.series || v.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24);
  const rot = Math.abs(now) % BASE.length;
  const tags = Array.from({ length: 5 }, (_, i) => BASE[(rot + i) % BASE.length]);
  if (story.length > 3) tags.push('#' + story);
  return `${hook} ${cta} ${tags.join(' ')}`.replace(/#reels\b|#explore\b|#shorts\b/gi, '').replace(/\s+/g, ' ').trim().slice(0, 2200);
}
