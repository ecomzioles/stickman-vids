# HUSHFLOOR V2 — Upgrade Prompt (owner's brief, 2026-10-22)

This document PATCHES the existing spec. Where it conflicts with SPEC.md, this document wins. Do not rebuild what already works; audit, then change. Owner addition: the Vercel dashboard password is `0123`.

## 0. What went wrong in V1 (fix the causes, not the symptoms)
The first published episode was too short, did not make sense, and had a weak hook. Root causes:
1. No story logic layer. Episodes were beats of atmosphere with no cause and effect; rules appeared but nothing paid them off. Fix: story bible and logic critic (§2).
2. Too little narration. New target: 250-380 spoken words, 100-150 s of story (§1).
3. Hook was a scene-setter ("Imagine you wake up..."). Fix: hook engine (§3).
4. Voice acceptable but flat and stitched. Fix: §4.
5. SFX were synthetic placeholders. Fix: §6.
6. Output was 1080p. Fix: §7.
Write `V2_AUDIT.md` first (file and line of each root cause and the planned fix).

## 1. Length and structure
| item | value |
|---|---|
| spoken words | 250-380 (validator error outside 200-420) |
| story runtime | 100-150 s (warn outside; error outside 75-180 s) |
| scenes | 14-26 |
| clock values | at least 5, each time jump explained by the story |
| rule chips | 3-5, each one used later in the story (payoff rule) |
| knocks | 2-4, each with a story cause |
| poll | one binary choice, both options plausible and scary |

Beat sheet for a 120 s episode: Cold open hook 0-4 s (stakes and a concrete impossible fact before any setup) · Context 4-14 (who, where, why you cannot just leave; one sentence of backstory max) · Rule 1 + proof 14-28 · Escalation A 28-50 (a second rule that conflicts with a comfort or instinct) · Complication 50-72 (the first rule gets tested; something breaks the pattern) · Reveal 72-95 (a fact that reframes an earlier detail) · Dilemma 95-112 (two options, each with a visible cost, a ticking clock) · Poll + teaser 112-125 (question, then a teaser promising a specific payoff).
No scene longer than 9 s without a visual change; the narration must never describe something the screen is not showing. 10 new scenes: rooftop, parking garage, laundry room, basement corridor, kitchen at night, bus interior, lobby desk, intercom panel, security monitor grid, attic hatch — same rig and light primitives.

## 2. Story engine v2
Five-pass pipeline in `src/writer/`, each pass a separate Claude API call with its own prompt file in `src/writer/prompts/`, structured JSON validated with zod, output saved to `out/<ep>/story/passNN.json`.
- Pass 1 Story bible (once per series, amended nightly): world; entity (what it is, WANTS, CAN, CANNOT — hard limits); ruleSystem (rules, WHO wrote them, WHY — true reason hidden until payoff — and what happens when broken); protagonist (role, want, flaw, one fear); canon (facts with episode number; nothing may contradict); openThreads (with the night each is planned to pay off).
- Pass 2 Episode outline: for every beat what the protagonist knows, what the audience knows, the cause (reference to a previous beat) and its consequence. A beat with no cause or consequence is rejected.
- Pass 3 Draft: narration and scene objects from the outline, voice rules of §4.
- Pass 4 Logic critic (separate call, adversarial system prompt), JSON: plotHoles[{scene, problem}], unpaidSetups[], unmotivatedActions[], canonConflicts[], hookScore, clarityScore, payoffScore, pacingScore (0-10), oneSentenceSummary. Gate: all scores ≥ 7, zero plot holes, zero unpaid setups, zero canon conflicts; otherwise a revision brief back to pass 3. Max 4 rounds, then exit code 3 keeping every pass file. A vague summary ("a scary night happens") fails.
- Pass 5 Reader test: given only the narration text, answer: what happened, what are the rules, what is the choice. Wrong or confused → revision.
- Payoff rule (hard): every rule chip referenced again later (obeyed, broken, or turned against the protagonist); every knock has a cause learned by the end or by a named open thread; every clock jump has a reason.
- No filler sentences (critic flags generic lines like "something is wrong", "you feel a chill"). Stories original (§5). Writer also outputs shortSynopsis, title, hookLine, commentSeeds.

## 3. Hook engine
First 3 seconds = first sentence = first frame. First spoken word within 0.3 s; no logo/intro; no "Imagine", "Hey guys", "Welcome", "You wake up". Sentence 1 ≤ 9 words with a specific impossible or alarming fact implying a stake, starting mid-situation. First frame has a big on-screen hook line (2 lines max) readable at frame 0 plus a visual showing the problem. Sentence 2 deepens the question. Pattern bank (adapt, never reuse verbatim, rotate, never the same pattern twice in 5 episodes): Constraint, Wrong detail (non-graphic), Rule first, Countdown, Inversion. Generate five candidates, score with the critic (clarity, curiosity, stakes 0-10), keep the best, store the other four for A/B testing. A hook that needs context is rejected. Mid-roll re-hooks at about 40 % and 70 % (validator requires at least two). Teaser promises a specific thing ("Tomorrow at 3:07 you find out who wrote rule three"), never generic.

## 4. One smoother, more human voice
Keep single-voice rules (one TTS request per episode, voice lock, drift check). (1) Most natural conversational model available; stability 0.40-0.50, similarity 0.75, style 0.15-0.30, speaker boost on; `voice:pick` with 3 candidate voices on the same 40-word passage, record the choice in voice.lock.json. (2) Direct delivery in text: supported pause syntax (`<break time="0.5s" />` for ElevenLabs, check model support) before reveals and after rule statements; short sentences mixed with one long; commas for breath; dashes and ellipses sparingly. (3) Whole episode in one request; previous/next-text conditioning when available; never stitch. (4) `pronunciations.json` applied before sending. (5) Light post: HP 70 Hz, low-shelf +1.5 dB at 140 Hz, de-ess, 2:1 compression, very small room reverb on voice only (wet 6-8 %, 0.4 s tail), 12 ms crossfade on every cut; no pitch/formant tricks. (6) Breath/pacing pass: sentence-end pause < 120 ms or any pause > 1.4 s → regenerate with adjusted breaks (one auto-retry); never time-stretch more than 4 %. (7) `npm run voice:ab` renders the same 20 s with two settings. (8) Measure fingerprint drift, ASR WER, and a smoothness metric (abrupt level jumps > 6 dB within 50 ms; pitch discontinuities > 25 % between adjacent voiced frames); fail above thresholds. (9) Recorded-human mode stays. Disclosure: set YouTube's altered/synthetic content answer correctly via the API, one config setting.

## 5. Originality and copyright safety
1. Premise ledger `series/originality.json`: premise, rules, entity, locations, title, hook per episode; new episodes similarity < 0.80 (embedding cosine or normalised 5-gram Jaccard fallback) on narration, rule texts, title, hook; over → automatic rewrite brief.
2. `banned.json` (reference series, creepypastas, franchises; user-extendable); hard fail; no real people, brands, products, channel names, trademarks.
3. Variation engine: style kit per episode, never the same combination as the last 5: 6 colour grades (cold blue, sodium amber, sickly green, red-emergency, grey dawn, monochrome + one accent), 5 caption accents, 3 caption entrance styles, 4 rule-card designs (stamp, sticky note, terminal text, door-plaque), 5 location sets, 4 transition packs, 3 character variants (hair, hoodie, height), 6 synthesised ambient beds, 8 stings. Logged in the ledger.
4. No commercial music; beds synthesised or clearly licensed (CC0/purchased); `LICENSES.md` + `licenses.json` per episode (name, source URL, licence, proof); build fails for any asset without a licence entry.
5. Fonts SIL OFL / Apache only; own vector art; log them.
6. Voice licence note in voice.lock.json; dashboard warns if empty.
7. Repetitiveness score in the dashboard.
8. Claims tracker where the API allows; otherwise "not available via API".

## 6. Real sound design
Priority: (1) real recordings in `public/sfx/<cue>/` (several CC0/licensed variants; seeded picker, never the same file twice in a row; `npm run sfx:fetch` reads `sfx-sources.json`, downloads, trims, normalises, registers licences; if the network is blocked, say so and continue). (2) Layered Foley synthesis: door knock = modal synthesis (≈140/230/420 Hz, decays ≈22/34/55 s⁻¹) + 2-3 ms noise transient, LP ≈2.6 kHz, two-tap echo (38/71 ms, 0.28/0.16), peak ≈ -6 dBFS; ≥3 variants (±10 % frequencies, attack softness, jitter); series hits use different variants and -0 to -4 dB velocity. Verified example: `aevalsrc='(0.50*sin(2*PI*138*t)*exp(-t*22)+0.32*sin(2*PI*231*t)*exp(-t*34)+0.18*sin(2*PI*417*t)*exp(-t*55)+0.5*(random(0)*2-1)*exp(-t*400))*min(1,t*900)':s=48000:d=0.6` then `-af lowpass=f=2600,highpass=f=60,aecho=0.5:0.6:38|71:0.28|0.16,volume=2.8`. Also: door open (hinge creak glide + latch), door close, deadbolt, footsteps on tile/wood/concrete (heel+toe, 12 variants), elevator ding and cable hum, fluorescent buzz, light-switch clack, phone vibration on a table, notification, typing taps, breath, fabric, distant thump through a wall, heartbeat, whisper room tone, wind through a gap, glass tap, key in lock. (3) Spatial: room presets (small room, hallway, stairwell, outdoors) via aecho/afir synthetic IR; "behind the door" knocks LP 1.2 kHz and quieter; close knocks brighter. (4) Each SFX bound to a visual cue id; QA verifies onset within ±1 frame; impacts start 1-2 frames before the visual peak. (5) `duckBefore` 200-400 ms near-silence before big hits. (6) Voice ≈ -15 LUFS, bed 18 LU below, hits peak -6 dBFS pre-master; master -14 LUFS, -1.5 dBTP. (7) `sfx.report.json` (cue, file/recipe, variant, level, onset, repeat check). `sound:preview` renders a 30 s reel of every cue; dashboard exposes the variant choice.

## 7. 4K output
Composition 1080×1920 rendered with scale 2 → 2160×3840 (confirm with ffprobe); H.264 High, yuv420p, CRF 16-18, 30 fps, level 5.1 if required; AAC 192 kbps; optional HEVC second file. Also `final_1080.mp4` for Instagram/TikTok; YouTube gets 4K. Previews at scale 0.5; `--fast` 1080p QA renders; document render time and memory; auto concurrency; bake heavy blurs, larger grain tiles. Test one full 4K render (time, size). QA gates use relative coordinates.

## 8. Design quality bar
Video: one display face for captions and rule cards, one UI face; strict sizes; safe areas (bottom 20 % and right 12 % free of important text). Easing only (no linear except loops), 2-frame anticipation on every pop, 6-10 % overshoot, staggered entrances, camera drift with parallax between three depth layers, subtle grain and bloom on lights, consistent light direction, dust, soft contact shadows. Grade per scene from the kit; accent on at most one element at a time. Each shot has a focal point; figure ≥ 22 % of frame height unless establishing. Acting: blink, breathing, a pose change at least every 2 s, eye line toward what they react to. No title card in the first 1.2 s; brand mark only as a small watermark (top-right, 40 % opacity) after 3 s.
Dashboard: 4 px grid, spacing/type/motion tokens, `/design` component gallery, skeleton loaders, empty states with a next action; screenshots at 1440/1024/390 px in both themes.

## 9. Branding
Channel HUSHFLOOR, tagline "Rules after midnight." Handle candidates `@hushfloor`, `@hushfloorhq`, `@thehushfloor` (never claim one is free; show "verify manually"). Assets in `brand/`: `hushfloor_profile_1080.png`, `hushfloor_youtube_banner_2560x1440.png` (safe area centre 1546×423). Colours: night navy #070B1A, warm amber #F6A94A, paper white #F4F1EA (dashboard accent + default style kit). Small animated watermark and an end-card variant. `brand/channel.json`: name, description (YouTube 150-200 words), links, 8 keywords, Instagram bio ≤150 chars.

## 10. Comments
Platform facts (verify): YouTube API can post top-level comments, reply, list threads, hide/reject (moderation status), mark spam; cannot pin (manual "Pin this comment" task with link). Instagram Graph API can read, reply, hide on own media and (some accounts) post on own media. TikTok: treat as not available.
1. Seed comment per video from `commentSeeds`: restates the poll choice, includes the next episode time, no links; 12 templates rotated, never the same twice in a row; posted 20-90 s after publish; YouTube "pin it" task.
2. Ingestion every 10 min for 6 h, hourly for 3 days, then daily.
3. Classifier (batched Claude call): poll_vote, question, praise, theory, criticism, spam, abuse, self_promo, other; sentiment; safety flag.
4. Auto-replies with guardrails (on by default, per platform and per label): channel voice, 1-2 sentences, specific, no repeated phrasing in the last 50 replies, no emoji spam, no promises, no spoilers beyond published canon. Poll votes acknowledged; theories get intriguing non-confirming replies; questions answered or teased; criticism polite or left alone (configurable); abuse/spam hidden or marked spam, never answered. Pacing: random 2-25 min delay, max per hour/day per platform (defaults 20/h, 120/day), never more than twice to the same user per video, no bursts. About text states replies may be automated. Stop-list (self-harm, minors in distress, health, legal threats, doxxing, hate) never auto-replied → "Needs me" inbox.
5. Needs-me inbox: priority sorted, 3 suggested replies, one-click send.
6. Poll tally across platforms (dedupe by user), live result, winner feeds the next episode (override).
7. Best 3 comments per video suggested for the next teaser.
8. Audit trail with one-click undo while the platform allows.
9. Tests: ≥60 labelled classifier fixtures incl. tricky ones; reply-guard tests (duplicates, rate limits, stop-list); adapter contract tests with recorded fixtures; mock adapter in demo mode.

## 11. Dashboard v2
Story Vault `/vault` and Preview Room (video with captions toggle, script with timing, storyboard stills, rules/knocks timeline, bible context, critic report, reader test, spoiler shield on by default, read-only guarantee; actions Hold, Regenerate with note, Swap order, Edit narration then re-voice, Publish now). Release automatic by default; stories produced N days ahead (default 7); failed gates → regenerate; still failing → reserve + notice. Weekly printable two-week arc map.
Eight more: Retention Lab; Hook A/B tester; Series Canon Map; Originality & Policy Guard; Comment Hub; Best-time & cadence optimiser; Cost & capacity monitor; Health & alerts centre (+ sidebar status line). Also Sound Lab and Style Kit history.

## 12. Order of work
Audit → envelope/validators → story engine (+ offline fixtures, `story:dry`) → hook engine/A-B storage → voice → SFX → variation/ledgers/banned → 4K + one real full-length episode → comments backend (mock then real) → dashboard → COVERAGE.md → final report.

## 13. Acceptance
New 100-150 s episode, critic ≥7 everywhere, reader test correct, builds in 4K with one command (show critic report and reader answers). Hook rules pass (≤9 words, starts ≤0.3 s). Ten episodes from different seeds: pairwise similarity under threshold, no repeated kit within 5. Every SFX onset within 1 frame; no two consecutive knocks share a file. Voice smoothness gate passes; one request per episode. 2160×3840 verified with ffprobe + 1080p file, faststart, -14 LUFS. Comments loop works in demo mode; YouTube and Instagram adapters pass fixture tests; TikTok not available. Dashboard screenshots at three widths in both themes without defects. Final report ≤ 40 lines: verified vs not verifiable here.
Rules: follow installed library versions, never leave a TODO or skipped test, never claim an unverified handle/licence/policy status, ask only for missing credentials.
