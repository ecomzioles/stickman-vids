# Decisions and deviations from SPEC.md

- **Voice route.** No ElevenLabs/OpenAI key, and api.elevenlabs.io is blocked from the build sandbox. The voice comes from Composio's
  ElevenLabs (`ELEVENLABS_TEXT_TO_SPEECH`, instant account, about $0.10 per 1,000 characters). Node cannot call Composio, so the voice stage
  writes `tts-request.json` and exits 10 (`E_VOICE_PENDING`); the agent makes the one call and `voice:import` stamps the take with its hash.
  Narrator: "Brian" (nPczCjzI2devNBz1zQrb), chosen by measured median F0 (98 Hz) closest to the reference's ~100 Hz among four auditions.
- **Alignment.** That route returns no timestamps and Whisper models cannot be downloaded here, so word timings come from offline forced
  alignment with pocketsphinx (bundled en-US model), then the spec's `alignWords`. WER round-trip (B8) is reported as not measured.
- **Pace.** The managed account ignores `speed` (identical durations at 0.95/0.86/0.75). Pace is set with a 0.3 s breath at each shot change and a
  pitch-preserving rubberband time-stretch (`master.tempo` 0.86 in the lock), giving ~150-160 wpm. The take hash covers only what the TTS
  engine receives, so changing tempo never buys a new take.
- **Mixing.** One ffmpeg input label cannot feed several `adelay` chains; each cue is `asplit` into one branch per event.
- **Render speed.** `--gl=swangle` rendered at 0.9 fps in this container; `angle` gives ~5-6 fps. Film grain uses 8 pre-baked noise tiles
  instead of a per-frame `feTurbulence`; light cones dropped their blur filter.
- **Colour range.** Remotion's JPEG frames produced `yuvj420p`; `colorSpace: 'bt709'` yields limited-range `yuv420p` (gate A1).
- **Caption probe.** D3 tolerates caption fades (fill colour scaled toward black), since 6-frame "Knock." chunks are sampled mid-fade.
- **Example episodes.** Poses/faces in the spec examples (`lying`, `calm`, `worried`) are accepted as aliases/added faces; icon `closet`/`run`
  added. Examples gained `params`, `chars`, `fx` for richer shots, and `series.arc/part` for the part-2 logic. `nextTime` equal to the last clock
  is allowed (Night 2 starts where Night 1 ended).
- **Dashboard.** The Ledger spec asked for Next.js + SQLite. It is a private claude.ai artifact instead (free hosting, opens on a phone,
  signed-in only): its database holds posts, story memory, settings and metrics; live numbers come from Composio at view time; Post now,
  Pause and posting times call the scheduled task through the Claude Code Remote connector. No demo data is shown; empty states explain what fills them.
- **YouTube quota.** Composio's YouTube app shares one Google project ("Video Uploads per day") across all its users. Uploads that hit
  it are stored as 8 MB parts in the Composio workbench and uploaded by an 00:02 Pacific run, scheduled for the next peak slot.
- **Writer.** Episodes are written by the scheduled Claude run following `src/writer/system.md` (no Anthropic key needed). `npm run validate -- <f> --writer`
  adds the beat-sheet checks (hook ≤ 12 words, 7-14 scenes, 90-170 words, a KNOCK, two rules, an arc flag).
