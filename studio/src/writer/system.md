# Episode format reference — HUSHFLOOR V2

An episode is ONE JSON object that passes `npm run validate -- <file> --writer`. These are the V2 rules the validator enforces.

## Envelope
- 250-380 spoken words in total (hard limits 200-420). The story runs 100-150 s (hard limits 75-180 s; 2.75 words per second).
- 14-26 scenes. Each scene has 4-28 spoken words. A scene longer than 9 s needs a visual change inside it (poseTo, an fx with "at", a bubble with "at").
- At least 5 distinct clock values, only moving forward. Any jump of more than 2 minutes needs "clockReason", and the narration says why.
- 3-5 rule chips numbered 1, 2, 3… Every rule is paid off later: that scene has "payoff": [n] and its narration names the rule ("Rule two…") or its words.
- 2-4 knock beats. Each knock is an object { "text": "KNOCK.", "at": "w3", "cause": "…", "side": "behind" | "close" }, and the narration says "Knock." as many times as there are knocks.
- Two scenes have "rehook": true, near 40 % and near 70 % of the runtime (a new rule, a sudden cut, a clock line).

## Hook (first 3 seconds)
- The first sentence has at most 9 words and states a specific impossible or alarming fact with a stake. It starts mid-situation.
- Never start with "Imagine", "You wake up", "Hey", "Welcome", "Let me", "Picture this", "Today".
- "hook": { "screen": "<the first sentence verbatim>", "pattern": "constraint" | "wrongDetail" | "ruleFirst" | "countdown" | "inversion" }.
- The second sentence deepens the question rather than answering it.
- The first scene shows the problem (not a quiet room).

## Teaser and series
- teaser.vo promises a specific payoff and when ("Tomorrow at three oh seven, you find out who wrote rule three."). Never "follow for more".
- If series.arc is "complete", do not promise another night of this story.
- series: { tag, night, unit, nextTime "3:07 AM", part, arc, style, kit } — tag, unit, style and kit are given to you; style = kit.grade.

## Narration
- One calm male narrator, second person, present tense, natural 1× pace.
- Full stops and commas are his breaths. Use pauseSec 0.5-1.0 on at most three scenes: before a reveal, after a rule.
- Write times as 2:14 and counts as words. No emoji, no ALL CAPS, no quotation marks, no stage directions.
- The narrator never voices other characters; messages and rules are text on screen.
- PG-13: tension and implication, no gore. No children in danger, no self-harm, no real people, brands or platforms.

## Scenes
Each scene has:
- `id`, `scene` (a kind from the catalogue below), `vo`, `clock`
- optional: `cam` (static, drift, handheld, slowPush, pushIn, pullOut, panLeft, panRight, creep; keep the camera calm: prefer static or drift, at most one pushIn per episode), `transition` (cut, fade, dip, whip), `pauseSec`
- optional: `chars` [{ id, pose, poseTo, poseAt, face, x, y, scale, facing, prop, anim }]. The protagonist's id is "you".
- optional: `params` (per kind), `ruleChip` { n, text ≤28, at }, `knock`, `lowerThird`, `fx` [{ name, at }], `sfx` [{ cue, at, gainDb, duckBefore }], `phone`
- optional: `payoff`, `rehook`, `room` (small, hallway, stairwell, outdoors), `clockReason`

Anchors: "start", "end", "w<k>" (the k-th spoken word of the scene, from 0) or "t<seconds>".

Poses: stand, standHoldPhone, sitUp, lieAsleep, crouchHide, reachForward, pointUp, lookUp, grabThroat, coverMouth, coverFace, armsUp, hunch, kneel, walk, run.

Faces: neutral, calm, worried, shock, asleep, scream, smile, doppel, blank.

Phone scenes:
- `phone.lock` needs phone.notification.
- `phone.thread` needs phone.thread bubbles (anchor them with "at").

The poll is one question (≤28 characters) and two options of ≤14 characters with icons.
