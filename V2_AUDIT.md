# HUSHFLOOR V2 — audit of V1

Audited against `V2_UPGRADE_PROMPT` (the owner's message of 2026-10-22). For each V1 root cause, this lists where it starts in the code and the planned fix.

## Root causes

| # | Root cause | Where it originates | Fix (section) |
|---|---|---|---|
| 1 | No story logic layer. The writer was one prompt with no bible, no outline and no critic, and nothing checked that a rule ever paid off. | `studio/src/writer/system.md` (whole file: a single-pass prompt). `studio/src/schema/semantic.ts:90-91` only checks that rule numbers run 1, 2, 3. The published `episodes/example-n1.json` shows 3 rules that are never obeyed, broken or tested. | Five-pass engine in `studio/src/writer/` (bible, outline, draft, adversarial critic, reader test), with zod schemas, the files `out/<ep>/story/passNN.json` and a revision loop. Payoff, cause and clock-reason validators (§2). |
| 2 | Too little narration (126-160 words, 46-60 s). | `studio/src/writer/system.md:44` ("90-170 spoken words"), `:53` ("6-14 scenes"). `studio/src/schema/semantic.ts:117-118` enforces the same. | New envelope: 250-380 words (error outside 200-420), 100-150 s (error outside 75-180), 14-26 scenes, ≥5 clock values, 3-5 rules, 2-4 knocks (§1). |
| 3 | The hook was a scene-setter ("Imagine you wake up..."). | `episodes/example-n1.json:15`. `studio/src/schema/semantic.ts:115-116` allowed 14 words and banned only four preambles. Nothing put a hook on screen at frame 0. | Hook engine: ≤9 words, banned openers (Imagine / You wake up / Hey / Welcome...), five candidates scored by the critic, pattern rotation across 5 episodes, an on-screen hook at frame 0, two mid-roll re-hooks, a specific teaser promise (§3). |
| 4 | The voice was flat and sounded stitched. A 0.86× rubberband stretch made it "lowered". There was a break tag at every shot. | `studio/voice.lock.json` (`master.tempo` 0.86), `studio/src/pipeline/voiceStage.ts:111-115` (stretch), `studio/src/timing/timeline.ts:57,68` (`SHOT_BREATH_SEC` 0.3 adds a `<break>` per scene). | Already fixed: tempo 1.0, no per-shot breaks. V2 adds: the spec'd light chain (HP 70, +1.5 dB shelf at 140 Hz, de-ess, 2:1, 6-8 % short room), a pronunciation dictionary, a pause-analysis auto-retry, a smoothness metric gate, `voice:ab` and `voice:pick` (§4). |
| 5 | SFX were synthetic placeholders: a single sine-plus-noise knock and no variants. | `studio/src/audio/sfx.ts:15` (knock = one 95 Hz sine with exp decay). The same file serves every hit. | Real recordings first (`public/sfx/<cue>/` + `licenses.json`). Otherwise layered modal Foley with ≥3 variants per cue, a seeded picker that never repeats a file back to back, room presets, `duckBefore`, onset QA within ±1 frame, `sfx.report.json` and `sound:preview` (§6). |
| 6 | Output was 1080p only. | `studio/src/render/remotion.ts` (no scale option). `studio/src/qa/qa.ts` measures in absolute 1080 px. | Render with `scale: 2` → 2160×3840 H.264 High plus a `final_1080.mp4` delivery file. QA uses relative coordinates and a `--fast` 1080p QA render (§7). |

## Other V1 findings

- **Variety.** Every episode used the same look. *Partly fixed today:* seven graded looks (`studio/src/design/looks.ts`) plus rotation. V2 extends this to a full style kit and a premise ledger (§5).
- **Character acting.** Poses were static between keys. *Fixed today:* `studio/src/rig/life.ts` adds breathing, sway, glances, tremble, knock flinch and springy pose changes.
- **Dashboard.** It was an artifact page backed by the artifact DB. *Replaced:* a Next.js app on Vercel backed by Supabase (`night-studio`), with V2 pages added (§11).

## Limits found during the audit

These are reported, not worked around.

- **No Anthropic API key in this environment.** The five passes run in "agent" mode: each pass writes a request file and the scheduled Claude run answers it. The critic and the reader test run in fresh sub-agents that see only their own prompt, so they stay independent. Setting `ANTHROPIC_API_KEY` switches to direct API calls with no code change. A deterministic "stub" model drives tests and `story:dry`.
- **The connected accounts are not HUSHFLOOR accounts.** YouTube is the channel "Rot" (@mamamiamayham) and Instagram is "globeaisearch". Dedicated HUSHFLOOR accounts must be created and connected in Composio by the owner. The tool never claims a handle is free.
- **Scheduled tasks run at most hourly.** Comment ingestion "every 10 minutes for 6 hours" cannot be honoured; it runs hourly at best.
- **Network.** The sandbox cannot reach freesound.org, supabase.co or vercel.com directly. Uploads go through Composio's storage and workbench.
- **Platform APIs.** YouTube cannot pin comments. TikTok comment management is shown as "not available". Claims and strikes are not exposed to non-partner channels.
