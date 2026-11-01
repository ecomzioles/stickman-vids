# Animated Auto Vids: episode contract

This is the one format that every part of the pipeline shares: the writer (Gemini), the shot generator (Gemini image + Veo 3), the
compositor (Remotion) and the factory/dashboard. The style rules come from `ref01/BREAKDOWN.md`.

## Pipeline

Two engine backends, picked by `automation/autovid/config.json` `"backend"` (default **`free`**), the factory env
`AUTOVID_BACKEND` (dashboard field `factory.autovidBackend`), or `make.py --backend free|veo`. The episode records it in
`"backend"`.

`free` ($0, the default):

```
writer (Gemini text, free tier)  ->  episode.json             (+ kokoroVoice per cast member, still-friendly camera moves)
voices (Kokoro, local CPU)       ->  audio/shot-NN.wav        24 kHz mono, one per shot with a line; may lengthen `dur`
refs   (Pollinations / Gemini)   ->  refs/<castId>.png, refs/<setId>.png
stills (Pollinations / Gemini)   ->  stills/shot-NN.png       1080×1920 (9:16), one frozen frame per shot
compose (Remotion)               ->  out/<id>.mp4             camera moves on the stills, the wavs, captions, cards, flashes
```

Image providers are tried in the order of config `"imageProviders"` (default `["pollinations", "gemini"]`):
Pollinations (keyless, flux, a stable seed per character so faces stay close; 2 s between calls, 3 retries on
429/5xx/timeouts), then the Gemini image model with the cast/set refs as images (only with a key; switched off for the
rest of the run after a 429/403/billing answer). If none works the shot fails and `make.py` exits 1.

`veo` (paid, capped by `maxUsdPerVideo`):

```
writer (Gemini text)  ->  episode.json
refs   (Gemini image) ->  refs/<castId>.png, refs/<setId>.png        one sheet per character and location
shots  (Veo 3 i2v)    ->  clips/shot-NN.mp4  (4–8 s each, trimmed to `dur` by the compositor)
compose (Remotion)    ->  out/<id>.mp4       1080×1920 30 fps, captions, cards, flashes, watermark, music
```

## Folder layout (per episode, on the render machine)

```
studio/autovids/<id>/episode.json      committed (small)
studio/autovids/<id>/refs/*.png        not committed (gitignored)
studio/autovids/<id>/stills/*.png      not committed (gitignored)
studio/autovids/<id>/clips/*.mp4       not committed (gitignored)   veo backend only
studio/autovids/<id>/audio/*.wav       not committed (gitignored)   free backend only
studio/autovids/<id>/out/<id>.mp4      not committed (gitignored)
```

Episode ids are `av-001`, `av-002`, and so on.

## episode.json

```jsonc
{
  "id": "av-001",
  "format": "autovid",
  "title": "The Placeholder",                // short, for the dashboard
  "hook": "She dumped me at the proposal.",  // post caption first line
  "handle": "@vidpro",             // watermark text (from config, never a third party's)
  "backend": "free",               // "free" (stills + Kokoro, $0) | "veo" (Veo clips); set by the engine
  "watermark": false,              // draw the handle watermark? config "watermark" (default false: no watermark)
  "fps": 30, "width": 1080, "height": 1920,
  "cast": [
    { "id": "hero", "name": "Kai", "sheet": "full visual description reused verbatim in every prompt", "voice": "young man, warm, confident, American",
      "kokoroVoice": "am_michael" }   // free backend TTS voice (Kokoro v1.0 id, distinct per character; hero's comes from config)
  ],
  "sets": [
    { "id": "diner", "sheet": "red leather booths, warm tungsten pendants, night", "lighting": "warm practical key, soft rim" }
  ],
  "shots": [
    {
      "n": 1,
      "kind": "shot",                 // "shot" | "card" | "flash"
      "dur": 0.7,                     // seconds on screen (0.2–4.5); flash ≈ 0.2; card ≈ 0.5–1.0
      "set": "diner",                 // shot only
      "cast": ["hero", "ex"],         // who is in frame (first id = the subject)
      "size": "MS",                   // ECU | CU | MCU | MS | FS | WS | INSERT
      "angle": "eye",                 // eye | low | high | ots | pov
      "camera": "slow push-in",       // free: push-in | pull-out | pan-left | pan-right | tilt-up | tilt-down | whip | shake | static
                                      // (older veo words track | orbit | tilt stay accepted)
      "action": "kneels holding an open ring box toward her",
      "line": { "speaker": "hero", "text": "Marry me", "censor": [] },   // or null for no dialogue
      "sfx": ["gasp"],                // optional
      "clip": "clips/shot-01.mp4",    // veo backend: filled in by the shot generator
      "clipIn": 0.3,                  // optional: second within the clip to start from (default 0.3)
      "still": "stills/shot-01.png",  // the keyframe (free backend: the frame shown, moved by `camera`)
      "audio": "audio/shot-01.wav",   // free backend, shots with a line: Kokoro speech, starts at the shot start
      "audioDur": 0.82,               // its length in seconds (dur is always >= audioDur + 0.15, max 4.5)
      "audioSpeed": 1.12              // optional: only when the line had to be spoken faster to fit 4.5 s
    },
    { "n": 6, "kind": "card", "dur": 0.6, "text": "4 YEARS LATER..." },
    { "n": 9, "kind": "flash", "dur": 0.15 }
  ],
  "music": { "mood": "playful-drama", "gainDb": -18 },
  "cost": { "veoSeconds": 0, "usd": 0 }   // filled in by the generator (always 0 / 0 on the free backend)
}
```

### Free backend specifics

- Censored words are not spoken: the line is synthesised in pieces around them and a 0.35 s 1 kHz bleep sits in the
  wav at that word's place (the caption still shows the substitute word).
- When a line does not fit, the engine lengthens that shot's `dur` to `audioDur + 0.15` (max 4.5 s); a line still too
  long is re-spoken faster (Kokoro speed up to 1.25). If that pushes the episode over 50 s, silent shots are shortened
  (not below 0.5 s). So a voiced free episode can run up to 50 s, slightly over the writer's 45 s.
- The writer is asked for strong, readable frozen poses and expressions, since the frames do not move by themselves.

### Rules the writer must follow (from the reference)

- 32–45 s in total, 22–34 shots, average shot 1.0–1.6 s, no shot longer than 4.5 s.
- Shot 1 is already mid-action; there's a slapstick or shock beat before 2 s.
- One time-skip card at about 10–15 % of the runtime.
- Dialogue only (no narrator), in lines of 1–8 words. One line per shot at most, and a line can carry over to the next shot of the same speaker.
- One callback line: the act-1 insult comes back word for word as the mic-drop. Its rude word is put in `censor` and shown as a substitute caption word.
- Status inserts (watch, chain, car, phone) are used instead of exposition.
- At least 1 white flash on the reveal.
- The last shot ends mid-line (loop).
- Original stories only: never another creator's persona, names or watermark.

## Captions (compositor)

- One word at a time, UPPERCASE, Montserrat Black (900), white #FFFFFF, drop shadow `0 4px 10px rgba(0,0,0,.55)` plus a 2 px dark outline at about 35 % opacity.
- Centred horizontally; baseline at 56.25 % of the frame height (y = 1080, measured from the reference). Size 64 px at 1080 wide (about 6 % of the width), or smaller to fit long words within 86 % of the width.
- Each word stays up from its start until the next word starts (no gaps inside a line). Hard switch, no animation. Censored words show the configured substitute (default `PLACEHOLDER`).
- Word timing is estimated per line: the speech starts 0.12 s into the shot (or the carried-over offset) and words are spaced by character weight across `dur × 0.92`.

## Watermark

Only drawn when `"watermark": true` (default false; the owner wants no watermark).

- Instagram glyph (white, 61 px) + `handle` (Bebas Neue 31 px, white, letter-spacing 1.9), matched to the reference.
- Left, x = 87 px; glyph centre at y = 1085 px (1080×1920). Hidden for the first 2.0 s. All values live in studio/src/autovid/style.ts.

## Cards and flashes

- Card: solid #000, text centred (baseline y = 990), Montserrat Black 84 px, uppercase, white, 6-frame fade in, hard cut out.
- Flash: full-frame white, opacity 1 → 0 over `dur`.
