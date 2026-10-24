# Night Studio — video studio

Turns a short JSON episode into an upload-ready 1080x1920, 30 fps H.264 + AAC vertical video: flat-vector stickmen in navy night scenes
with warm light, a forward-only clock HUD, fake phone UI, word-by-word karaoke captions, red RULE cards that dock to the top,
glowing KNOCK words, camera drift on every shot, a binary poll and a "Night N+1" teaser, narrated by one locked human voice.

## Setup (once)
```bash
cd studio
npm ci                      # also copies fonts and makes film-grain tiles
pip install pocketsphinx    # offline word alignment (English model included)
npm run doctor              # every line should say PASS
```
Needs Node 20+, ffmpeg 5+ (with rubberband), Python 3, and Chrome/Chromium (Remotion finds it).

## Make an episode in three commands
```bash
npm run validate -- episodes/my-episode.json        # checks everything, prints fixes
npm run build -- episodes/my-episode.json           # stops with exit 10 asking for the voice take (see below), then renders + QA
npm run qa -- out/my-episode                        # re-run the quality gates on a finished video
```
The finished file is `out/my-episode/final.mp4`; `out/my-episode/contact.png` shows a frame every 3 seconds.

### The voice step (one human voice)
The narrator is **Kokoro** (`am_michael`), a free open-source voice that runs on the same machine as the render; no paid
text-to-speech is used. The first build writes `out/<ep>/voice/tts-request.json` and exits 10; then
`python3 automation/voice/kokoro_voice.py <ep>` voices it locally and imports the take, and the next build finishes the video
(the nightly factory does all of this by itself). The whole narration is one take; the build measures pitch and pace and refuses a
take that does not match the locked voice (E_VOICE_DRIFT). Other modes still exist for testing (`elevenlabs`, `openai`) but are unused, and `recorded` lets you use your own voice:
read `out/<ep>/voice/script-for-recording.txt` and save `out/<ep>/voice/recording.wav`). `--allow-placeholder-voice` makes a tone-voice test video
stamped PLACEHOLDER VOICE; it can never be published.

## Writing an episode
See `src/writer/system.md` for the rules and `episodes/example-n1.json` for a full example. The narration is every scene's `vo`, then
`poll.vo`, then `teaser.vo`. Write times like `2:14` (spoken as "two fourteen"). Key fields per scene:
`scene` (kind, below), `vo`, `clock`, optional `ruleChip {n, text}`, `knock ["KNOCK.", ...]`, `phone {notification | thread | typing}`,
`chars [{pose, face, x, y, anim}]`, `fx [{name, at}]`, `sfx [{cue, at}]`, `lowerThird`, `cam`, `transition`, `accent`, `pauseSec`.
Anchors (`at`): `start`, `end`, `w<k>` (k-th spoken word of the scene), `t<seconds>`.

Scene kinds: bedroom, window, building, street, door, doorSide, switch, bathroom, closet, mirror, hallway, elevator, stairwell,
phone.lock, phone.thread, phone.photo, face, hand, split, black. Run `npm run gallery` to see each one.

## Quality gates (`npm run qa`)
Container (A1-A7: size, codec, yuv420p, A/V sync, faststart), audio (B1-B9: -14 LUFS ±1, true peak, silence, clipping, speech in every scene,
voice fingerprint, single TTS request), sync (C1-C7: alignment, KNOCK = knock sound, rule card = thump, caption bounds), and pixel probes
(D1-D15: frozen or black frames, captions present and inside the safe area, HUD visibility, rule cards dock, KNOCK visible, poll pills,
phone bubbles). Any error stops publishing.

| Problem | Fix |
|---|---|
| E_VOICE_PENDING (exit 10) | Normal: make the take with Composio, `npm run voice:import`, build again |
| E_EPISODE_SCHEMA / SEMANTIC | Fix the lines printed (path › problem) |
| E_VOICE_DRIFT | The take is not the locked narrator: rebuild with `--force voice` for a fresh take |
| E_ALIGN | `pip install pocketsphinx`; check `out/<ep>/voice/raw.mp3` contains the script |
| E_QA_GATE | Read `out/<ep>/qa.json`, look at `contact.png`, fix the scene, rebuild |
| Slow render | `npm run bench -- door`; renders use `--gl=angle` (about 5 fps here) |

## Changing the look
Colours and layout numbers: `src/design/tokens.ts`. Captions: `src/captions/Captions.tsx`. Scenes: `src/scenes/*.tsx`. Characters: `src/rig/`.
Run `npm test` (unit, property and audio tests) and `npm run gallery` after changes.
