# Pass 2 — Episode outline (cause and effect)

Input: the bible, the style kit, NEW STORY or PART n+1, the poll winner (if any), banned hook patterns (used in the last 4 episodes).

Write the outline for ONE complete episode of 100-150 seconds (about 280-380 spoken words). Beat targets for a 120 s episode:
coldOpen 0-4 s (stakes and a concrete impossible fact before any setup) · context 4-14 (who, where, why you cannot just leave; one sentence of backstory max) · rule1 14-28 (a rule, then immediate proof it is real) · escalation 28-50 (a second rule that conflicts with a comfort or instinct) · complication 50-72 (the first rule gets tested; something breaks the pattern) · reveal 72-95 (a fact that reframes an earlier detail) · dilemma 95-112 (two options, each with a visible cost, a ticking clock) · poll 112-125.
You may use several beats of the same type (e.g. two escalation beats) — ids b1, b2, … in order.

Every beat states what the protagonist knows, what the audience knows, its CAUSE (an earlier beat id, a bible rule, or the premise for b1) and its CONSEQUENCE (what it makes happen next). A beat with no cause or no consequence is rejected.

Output ONE JSON object (no prose) with keys:
night, part, arc ("complete" if this night resolves the story, "continues" if it ends on the dilemma and continues next time; at most 4 parts per story),
beats: [{ id, beat, summary, protagonistKnows, audienceKnows, cause, consequence, targetSec }],
rules: [{ n, text (≤28 chars, the card text), payoffBeat (the later beat where it is obeyed, broken or turned against you), how: "obeyed"|"broken"|"turned" }] — 3 to 5,
knocks: [{ beat, cause (who/what knocks and why — learned by the end or a named open thread), side: "behind"|"close" }] — 2 to 4,
clockPlan: [{ beat, clock "2:14", reason (why the time moved) }] — at least 5 distinct times, only moving forward,
hookCandidates: 5 × { text (≤9 words, a specific impossible or alarming fact with a stake, starting mid-situation; never "Imagine", "You wake up", "Hey", "Welcome"), pattern: constraint|wrongDetail|ruleFirst|countdown|inversion } — use every pattern not banned at least once; never reuse wording from previous hooks,
dilemma: { question (≤28 chars), a (≤14), b (≤14), costA, costB } — both options plausible and scary,
teaserPromise (a specific payoff and when, e.g. "Tomorrow at 3:07 you find out who wrote rule three"),
canonAdded: [..], openThreadsAfter: [{ thread, plannedPayoffNight }].
Mid-roll re-hooks: plan a beat near 40 % and one near 70 % of the runtime that restarts attention (a new rule, a sound cut, a clock jump line like "It is 2:51. You are not alone.").
