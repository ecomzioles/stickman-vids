"""Free local narration (no Composio, no ElevenLabs): Kokoro-82M (Apache-2.0) on the CPU.
Usage: python3 automation/voice/kokoro_voice.py hf-028 hf-029 ...
Reads studio/out/<ep>/voice/tts-request.json, writes raw.mp3 and imports it with voice:import."""
import json, os, re, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.join(HERE, '..', '..', 'studio')
MODELS = os.environ.get('KOKORO_DIR', '/home/user/tts')
VOICE = os.environ.get('KOKORO_VOICE', 'am_michael')
SPEED = float(os.environ.get('KOKORO_SPEED', '0.92'))
BASE = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'

def ensure_models():
    os.makedirs(MODELS, exist_ok=True)
    for f in ('kokoro-v1.0.onnx', 'voices-v1.0.bin'):
        p = os.path.join(MODELS, f)
        if not os.path.exists(p):
            subprocess.run(['curl', '-sSL', '-o', p, BASE + f], check=True)

BREAK = re.compile(r'<break time="([\d.]+)s"\s*/>')

def speak(k, text):
    """Kokoro does not read SSML: split on <break time="Xs" /> tags and put real silence there
    (otherwise it says "break time equals zero point eight s" out loud)."""
    import numpy as np
    parts, pos, sr = [], 0, 24000
    chunks = []
    for m in BREAK.finditer(text):
        chunks.append((text[pos:m.start()], float(m.group(1)))); pos = m.end()
    chunks.append((text[pos:], 0.0))
    for seg, pause in chunks:
        seg = re.sub(r'<[^>]+>', ' ', seg).strip()
        if seg:
            a, sr = k.create(seg, voice=VOICE, speed=SPEED, lang='en-us'); parts.append(a)
        if pause > 0: parts.append(np.zeros(int(pause * sr), dtype=np.float32))
    return np.concatenate(parts), sr

def main(eps):
    ensure_models()
    import soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(MODELS, 'kokoro-v1.0.onnx'), os.path.join(MODELS, 'voices-v1.0.bin'))
    for ep in eps:
        vdir = os.path.join(STUDIO, 'out', ep, 'voice')
        req = os.path.join(vdir, 'tts-request.json')
        if not os.path.exists(req):
            print(ep, 'no tts-request.json (run the build first)', flush=True); continue
        d = json.load(open(req)); text = d.get('arguments', d)['text']
        t = time.time()
        audio, sr = speak(k, text)
        wav = os.path.join(vdir, 'kokoro.wav'); mp3 = os.path.join(vdir, 'kokoro.mp3')
        sf.write(wav, audio, sr)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ar', '44100', '-b:a', '192k', mp3], check=True)
        r = subprocess.run(['npx', 'tsx', 'scripts/voice-import.ts', ep, mp3], cwd=STUDIO, capture_output=True, text=True)
        os.remove(wav)
        print(ep, 'voiced', round(len(audio) / sr, 1), 's in', round(time.time() - t), 's', (r.stdout or r.stderr).strip().splitlines()[-1:], flush=True)

if __name__ == '__main__':
    main(sys.argv[1:])
