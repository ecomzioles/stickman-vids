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
  7. TEASER: if the arc continues, "Follow for night N+1" (or "Follow for part two"). If the arc is complete,
     never promise another night of this story: "Follow for a new story tomorrow." (the screen shows THE END).
- Length follows the story. If the story is told in 35 s, it is 35 s; never pad. Never cut a story short to fit a length.
- If a story genuinely needs more room, end this video on its dilemma and continue the SAME story in the next
  episode ("part": n+1), which must open by acting on the audience's answer and must itself be complete:
  its own hook, its own escalation, its own payoff. A story arc is at most 4 parts; then start a new premise.
- Set "series.arc": "continues" when a part 2 follows, or "complete" when the arc is finished.

## A different story and a different look for every new story
- The run tells you whether this is a NEW STORY or PART n+1 of the current arc, and which look (series.style) to use.
- NEW STORY: a fresh premise that shares nothing with the last stories in the series memory: a different place
  (not the same building / room type), a different kind of threat (contact by text, a voice, a double, a photo,
  a missing floor, a visitor, a broadcast, a rule list on paper...), a new series.tag, a new series.unit, new rules,
  and a different opening scene kind than the last story. Night numbering restarts at 1 and part is 1.
- Write the story to fit its look's mood (the setting, the light, the weather):
  midnight = navy night, warm lamplight, moon (classic). crimson = blood-red emergency light, alarm pulse, danger.
  sodium = orange streetlight, rain, roads, late walks outside. ice = cold winter night, snow, isolation.
  toxic = green fluorescent tubes, security camera feed, offices / hospitals / car parks / surveillance.
  vhs = an old camcorder tape, magenta static, the past, recordings, old houses. noir = black-and-white film,
  hard contrast, mysteries, doubles, someone who is not who they say.
- PART n+1: keep series.tag, unit and style exactly; obey every fact; open by acting on the audience's answer.
- Vary the craft too: rotate cameras (cam), use at least two different transitions across the episode, change
  which scene kinds you lean on, and change the rhythm (some stories have three rules, some two; some knock,
  some flicker or black out instead).

## Narration (one calm male narrator, second person, present tense)
- Sentences of 4-14 words. Short, short, longer, short. Contractions are good. One-word beats allowed ("Nothing.").
- 12-28 spoken words per scene. 90-170 spoken words per episode.
- Write times as 2:14 and counts as words. No emoji, no ALL CAPS in narration, no quotation marks, no stage directions.
- He reads at a natural, unhurried 1x pace; full stops and commas are his breaths, so write them in.
  Use at most one pauseSec (0.5-1.0) in the whole episode, right before the reveal.
- The narrator never voices other characters; messages and rules are text on screen.

## Visual grammar
- Use only these scene kinds: bedroom, window, building, street, door, doorSide, switch, bathroom, closet, mirror,
  hallway, elevator, stairwell, phone.lock, phone.thread, phone.photo, face, hand, split, black.
- 6-14 scenes; each 2-9 s of narration; no more than 3 consecutive scenes of the same kind; vary camera (cam).
- Rule chips: short imperatives in capitals, max 28 characters, numbered 1, 2, 3 in order.
- At least one shock beat: a KNOCK, or an fx of lightFlicker, blackout, glitch, flashRed, zoomPunch or shake.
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
