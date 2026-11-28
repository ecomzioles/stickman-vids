#!/usr/bin/env python3
"""Voice + synced sound bed for a NightViz script.

Reads a script with `lines` (text, focus, sfx). Writes phrase timings, a mixed
wav, and a render-ready JSON. Kokoro am_michael at a brisk pace (~160 wpm) is
the narrator. A light presence EQ takes the flatness off the raw take.
"""
import json, os, sys, wave, struct, math, subprocess, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MODELS = os.environ.get('KOKORO_DIR', '/workspace/hushfloor/tts')
VOICE = os.environ.get('KOKORO_VOICE', 'am_michael')
# 0.92 lands Kokoro am_michael near 160 words a minute. 1.08 was rushed (~200).
SPEED = float(os.environ.get('KOKORO_SPEED', '0.92'))


def kokoro():
    from kokoro_onnx import Kokoro
    import numpy as np
    import soundfile as sf
    k = Kokoro(os.path.join(MODELS, 'kokoro-v1.0.onnx'), os.path.join(MODELS, 'voices-v1.0.bin'))
    return k, np, sf


def synth_phrases(lines):
    k, np, sf = kokoro()
    sr = 24000
    chunks = []
    phrases = []
    cursor = 0.12  # voice from the first fraction of a second, not after a silent open
    gap = 0.16
    for line in lines:
        text = line['text'].strip()
        audio, sr = k.create(text, voice=VOICE, speed=SPEED, lang='en-us')
        audio = np.asarray(audio, dtype=np.float32)
        start = cursor
        dur = len(audio) / sr
        phrases.append({**line, 'text': text, 'start': round(start, 3), 'end': round(start + dur, 3)})
        chunks.append(audio)
        chunks.append(np.zeros(int(gap * sr), dtype=np.float32))
        cursor += dur + gap
    voice = np.concatenate(chunks) if chunks else np.zeros(sr, dtype=np.float32)
    return voice, sr, phrases, cursor


def tone(sr, dur, freq, decay=8.0, amp=0.3):
    import numpy as np
    n = int(dur * sr)
    t = np.arange(n) / sr
    return (amp * np.sin(2 * math.pi * freq * t) * np.exp(-decay * t)).astype(np.float32)


def noise(sr, dur, amp=0.15):
    import numpy as np
    n = int(dur * sr)
    x = np.random.default_rng(3).standard_normal(n).astype(np.float32)
    # one-pole lowpass so the bed is air, not hiss
    y = np.empty_like(x)
    a = 0.08
    acc = 0.0
    for i, s in enumerate(x):
        acc += a * (s - acc)
        y[i] = acc
    return y * amp


def place(buf, sr, start, clip):
    i = int(start * sr)
    end = min(len(buf), i + len(clip))
    if i >= len(buf) or end <= i:
        return
    buf[i:end] += clip[: end - i]


def mix(voice, sr, phrases, total):
    import numpy as np
    n = int((total + 0.05) * sr)
    # night air + a low drone, ducked under the voice later
    air = noise(sr, total + 0.05, 0.08)
    drone = tone(sr, total + 0.05, 55, decay=0.15, amp=0.04) + tone(sr, total + 0.05, 82, decay=0.1, amp=0.02)
    if len(air) < n:
        air = np.pad(air, (0, n - len(air)))
    bed = (air[:n] + drone[:n]).astype(np.float32)
    sfx_of = {
        'hose': lambda: noise(sr, 1.4, 0.22) * np.linspace(1, 0.4, int(1.4 * sr)).astype(np.float32),
        'thud': lambda: tone(sr, 0.35, 70, decay=10, amp=0.5),
        'crack': lambda: tone(sr, 0.45, 140, decay=14, amp=0.55) + np.pad(noise(sr, 0.25, 0.3), (0, int(0.2 * sr))),
        'bell': lambda: tone(sr, 1.6, 196, decay=1.6, amp=0.28) + tone(sr, 1.6, 392, decay=2.2, amp=0.12),
        'boom': lambda: tone(sr, 0.8, 48, decay=4, amp=0.6),
        'splash': lambda: noise(sr, 0.4, 0.35),
    }
    for p in phrases:
        fn = sfx_of.get(p.get('sfx') or '')
        if fn:
            place(bed, sr, p['start'], fn())
    # voice, zero-padded, sidechain-style duck of the bed
    v = np.zeros(n, dtype=np.float32)
    v[: min(n, len(voice))] += voice[:n]
    env = np.copy(v)
    # simple follower
    acc = 0.0
    for i in range(n):
        acc = max(abs(float(v[i])), acc * 0.995)
        env[i] = acc
    peak = float(env.max() or 1)
    duck = 1 - 0.82 * np.clip(env / peak, 0, 1)  # about 15 dB under the voice
    mix = v * 0.9 + bed * duck * 0.55
    # end-card boom if the last phrase is the cliffhanger
    if phrases:
        place(mix, sr, max(0, phrases[-1]['end'] - 0.05), tone(sr, 0.5, 50, decay=6, amp=0.45))
    peak = float(np.max(np.abs(mix)) or 1)
    mix *= min(1.0, 0.89 / peak)
    return mix


def write_wav(path, audio, sr):
    import soundfile as sf
    sf.write(path, audio, sr)


def presence(src, dst):
    """A small high shelf so Kokoro am_michael is less muffled. Loudness sits near -14 LUFS."""
    subprocess.run([
        'ffmpeg', '-y', '-v', 'error', '-i', src,
        '-af', 'equalizer=f=2800:t=q:w=1.1:g=3.5,alimiter=limit=0.89:level=false,loudnorm=I=-14:TP=-1.5:LRA=9',
        dst,
    ], check=True)


def main():
    spec = json.load(open(sys.argv[1]))
    out_json = sys.argv[2]
    wav_out = sys.argv[3]
    voice, sr, phrases, cursor = synth_phrases(spec['lines'])
    # Part 1 keeps a short card after the voice cuts. No clock, no "tomorrow".
    card = 2.3 if spec.get('part', 1) == 1 else 1.4
    total = cursor + card
    mixed = mix(voice, sr, phrases, total)
    raw = wav_out + '.raw.wav'
    write_wav(raw, mixed, sr)
    presence(raw, wav_out)
    os.remove(raw)
    doc = {
        'id': spec['id'], 'title': spec['title'], 'series': spec.get('series') or spec['title'],
        'place': spec.get('place') or 'CROW\'S CREEK', 'part': spec.get('part', 1),
        'duration': round(total, 3), 'phrases': phrases, 'endCard': spec.get('part', 1) == 1,
        'audio': os.path.basename(wav_out),
    }
    json.dump(doc, open(out_json, 'w'), indent=1)
    words = sum(len(p['text'].split()) for p in phrases)
    wpm = words / max(0.1, cursor / 60)
    print(f'voiced {words} words in {cursor:.1f}s ({wpm:.0f} wpm), master {total:.1f}s')


if __name__ == '__main__':
    main()
