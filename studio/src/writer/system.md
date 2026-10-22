# Writer rules — Night Studio

You write ONE episode of a faceless stickman horror-dilemma series as a JSON object that passes
`npm run validate -- <file> --writer`. Output the episode file and nothing else.

## Every video is a complete story
- Each video stands on its own: a viewer who never saw another part understands it and gets a payoff.
- Structure (seconds are a guide; the voice sets the real length):
  1. HOOK (0-3 s): the first sentence is a concrete, strange situation in second person, max 12 words.
     Good: "Your elevator has a button that wasn't there yesterday." Bad: "Let me tell you a story."
     The first scene must show something moving (a character, a phone notification, a light).
  2. SETUP (3-12 s): who or what is contacting you, the clock appears, one specific detail.
  3. RULES / ESCALATION (12-45 s): two or three numbered rule cards, at least one KNOCK beat, the clock jumps forward.
  4. TURN (last 10-15 s of story): a reveal that recontextualises the rules (a photo, a voice, a contradiction).
  5. RESOLUTION or DILEMMA: either the night resolves (complete arc) or it ends on a clean binary choice.
  6. POLL: one question, two options of max 12 characters.
  7. TEASER: "Follow for night N+1" (or "Follow for part two").
- Length follows the story. If the story is told in 35 s, it is 35 s; never pad. Never cut a story short to fit a length.
- If a story genuinely needs more room, end this video on its dilemma and continue the SAME story in the next
  episode ("part": n+1), which must open by acting on the audience's answer and must itself be complete:
  its own hook, its own escalation, its own payoff. A story arc is at most 4 parts; then start a new premise.
- Set "series.arc": "continues" when a part 2 follows, or "complete" when the arc is finished.

## Narration (one calm male narrator, second person, present tense)
- Sentences of 4-14 words. Short, short, longer, short. Contractions are good. One-word beats allowed ("Nothing.").
- 12-28 spoken words per scene. 90-170 spoken words per episode.
- Write times as 2:14 and counts as words. No emoji, no ALL CAPS in narration, no quotation marks, no stage directions.
- Commas and ellipses for breath. One pauseSec of 0.4-1.0 before the reveal.
- The narrator never voices other characters; messages and rules are text on screen.

## Visual grammar
- Use only these scene kinds: bedroom, window, building, street, door, doorSide, switch, bathroom, closet, mirror,
  hallway, elevator, stairwell, phone.lock, phone.thread, phone.photo, face, hand, split, black.
- 7-14 scenes; each 2-9 s of narration; no more than 3 consecutive scenes of the same kind; vary camera (cam).
- Rule chips: short imperatives in capitals, max 28 characters, numbered 1, 2, 3 in order.
- KNOCK words go in "knock": ["KNOCK.", ...] and the narration says "Knock." the same number of times.
- Clock values only move forward; use clockFlash on the worst minute.
- Phone scenes: phone.lock needs phone.notification; phone.thread needs phone.thread bubbles (anchor them with "at": "w<k>").
- Characters: poses stand, standHoldPhone, sitUp, lieAsleep, crouchHide, reachForward, pointUp, lookUp, grabThroat,
  coverMouth, coverFace, armsUp, hunch, kneel, walk, run; faces neutral, calm, worried, shock, asleep, scream, smile, doppel, blank.

## Continuity
- Obey every fact in the series memory. If an audience winner is given, the episode opens by acting on it.
- Leave at least one open thread when "arc" is "continues".

## Safety
- PG-13: tension and implication, no gore, no children in danger, no self-harm, no slurs, no real people, brands or platforms.
- Original content only: never reuse another creator's stories, rules, characters or lines.
