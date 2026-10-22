# Coverage (spec §16.1) — evidence from this build

| # | Element | Implemented by | Proof |
|---|---|---|---|
| 1 | 1080x1920 30 fps H.264 AAC | render + mux | gates A1, A2 pass (example-n1, n2) |
| 2 | One baritone narrator | voice.lock.json, fingerprint | B7 pass: F0 98.2 Hz (lock) / 103.9 Hz (n2) |
| 3 | One continuous take | one TTS request per episode | B9 pass; voice/report.json requests = 1 |
| 4 | Karaoke captions at 0.646 H | Captions.tsx, captions.ts | C5, C6, D3-D5 pass; tests/unit/lib.test.ts |
| 5 | Accent-colour active word | Captions.tsx | D3 pass, contact sheets |
| 6 | Forward-only clock, red flash | Hud.tsx, semantic.ts | D6 pass; validator rejects backwards clocks |
| 7 | HUD hidden on phone shots | defaultHud | D6 pass |
| 8 | Series tag / night counter | Hud.tsx, TeaserCard | stills |
| 9 | Rule card centre → dock | RuleCards | D7, C4 pass |
| 10 | KNOCK words + thud + shake | KnockText, Camera, timeline | D8, C3 pass; knock-on-word test |
| 11 | Lower thirds | LowerThirds | stills (n1 voice scene, gallery) |
| 12 | Lock screen + notification | PhoneLock | D15 / gallery |
| 13 | Messages thread | Thread | D15 pass |
| 14 | Typing dots + typed reply | Thread/TypingDots | gallery `thread` |
| 15 | Photo that changes | PhonePhoto, PhotoArt | gallery `photo` |
| 16-19 | Rig, poses, faces, tall figure | rig.ts, Stickman.tsx | PoseSheet composition, gallery |
| 20 | Bandaged hand | Hand scene | gallery `hand` |
| 21 | Scene catalogue (20 kinds) | src/scenes | gallery contact sheet |
| 22 | Light cones, cascade, light on/off | LightCone, Building | gallery `door`, `cascade`, `building` |
| 23 | Mirror writing with drips | Mirror | gallery `mirror` |
| 24 | Vignette, grain, dust | Atmosphere.tsx | D11 pass, stills |
| 25 | Camera drift on every shot | Camera.tsx, CAMS | D1 pass (no freezes), motion tests |
| 26 | Cuts timed to narration | timeline.ts | 300-episode property test |
| 27 | Poll card | PollCard | D9 pass |
| 28 | Teaser stack | TeaserCard | stills |
| 29 | SFX set | sfx.ts | audio test renders all 11 cues |
| 30 | Ducked ambient bed | mix.ts | audio test, B1 |
| 31 | -14 LUFS | masterTwoPass | B1-B3 pass (-14.0 LUFS, -1.5 dBTP) |
| 32 | Series continuity / poll winner | series memory in the dashboard DB, record.ts | n1 → n2 built; series/current written |
| 33 | No silent failures | StudioError, exit codes, doctor | E_VOICE_PENDING / E_QA_GATE observed with remedies |
| 34 | One-command build | `npm run build` | example-n1/n2 built |
| 35 | Offline dev path | fake voice | `--allow-placeholder-voice` build; publish:prep refuses it |
