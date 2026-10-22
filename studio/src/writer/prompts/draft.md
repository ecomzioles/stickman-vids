# Pass 3 — Draft

Input: the bible, the outline, the style kit, the episode format reference below, and (on revisions) your previous draft plus a revision brief listing every problem to fix.

Write the episode from the outline. Narration rules: one calm male narrator, second person, present tense; sentences of 4-14 words, short-short-longer-short; contractions are good; every line adds information or tension (no filler like "something is wrong" or "you feel a chill"); the narration never describes something the screen is not showing (pick scenes, characters, phone bubbles and fx that SHOW each line). Use the pause syntax only as `pauseSec` on a scene (0.5-1.0) before a reveal or after a rule statement, at most three in the episode.

Output ONE JSON object (no prose) with keys:
- episode: the full episode object in the format below (series.tag/unit/night/part/arc/nextTime/style/kit exactly as given; hook.screen = the first sentence verbatim; every rule's later payoff scene has "payoff": [n] and its narration names the rule; every knock entry is an object with "cause"; every clock jump of more than 2 minutes has "clockReason" and the narration says why; two scenes with "rehook": true near 40 % and 70 %; teaser.vo = the specific promise),
- title (≤70 chars, no clickbait words, no emoji), shortSynopsis (≤280 chars, spoiler-light), hookLine (= the first sentence),
- hookAlternatives: the other 4 hook candidates [{ text, pattern }],
- commentSeeds: 3 first comments from the channel (restate the poll choice, include the next episode time, no links),
- canonUsed: [facts from the bible this episode relies on], canonAdded: [new facts it establishes].
