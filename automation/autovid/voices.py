"""Animated Auto Vids FREE voices: every line is spoken by Kokoro-82M (kokoro-onnx, local CPU, Apache-2.0).

  audio/shot-NN.wav  24 kHz mono 16-bit, one per shot with a line  -> shot["audio"], shot["audioDur"]

Censored words are not spoken: the line is synthesised in pieces around them and a 0.35 s 1 kHz bleep is put in
their place. A shot whose audio does not fit gets a longer dur (audioDur + 0.15, max 4.5 s); if it still does not fit
the line is re-spoken faster (Kokoro speed up to 1.25).

kokoro-onnx is imported lazily (only when a line has to be spoken), so the tests and the dry run do not need it. Models
come from automation/voice/kokoro_voice.py (ensure_models(), KOKORO_DIR), the same files the stickman narrator uses.
Only the standard library is needed here (wave + array); Kokoro's numpy arrays are converted with tolist().
"""
import array, math, os, re, sys, wave

from gem import say

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE_DIR = os.path.join(os.path.dirname(HERE), 'voice')

SR = 24000
BLEEP_S, BLEEP_HZ, BLEEP_AMP = 0.35, 1000.0, 0.3
GAP_S = 0.05            # silence between a spoken piece and a bleep
PAD_S = 0.15            # audio must end this long before the cut
MAX_SHOT = 4.5
MAX_SPEED = 1.25
MAX_TOTAL = 50.0
HERO_VOICE = 'am_michael'

# Kokoro v1.0 English voices (a = American, b = British; f / m)
KOKORO_VOICES = [
    'af_alloy', 'af_aoede', 'af_bella', 'af_heart', 'af_jessica', 'af_kore', 'af_nicole', 'af_nova', 'af_river',
    'af_sarah', 'af_sky', 'am_adam', 'am_echo', 'am_eric', 'am_fenrir', 'am_liam', 'am_michael', 'am_onyx',
    'am_puck', 'am_santa', 'bf_alice', 'bf_emma', 'bf_isabella', 'bf_lily', 'bm_daniel', 'bm_fable', 'bm_george',
    'bm_lewis']
# preference lists used when the writer did not pick one (or picked an unknown name)
POOLS = {
    'female': ['af_bella', 'af_sarah', 'af_nicole', 'af_heart', 'af_nova', 'af_jessica', 'af_sky', 'af_river'],
    'old_female': ['bf_emma', 'af_kore', 'bf_alice', 'bf_isabella'],
    'male': ['am_puck', 'am_fenrir', 'am_adam', 'am_eric', 'am_liam', 'am_echo', 'bm_daniel', 'am_michael'],
    'old_male': ['bm_george', 'am_onyx', 'bm_lewis', 'bm_fable'],
}
FEMALE_RE = re.compile(r'\b(woman|women|girl|female|lady|she|her|mother|mom|mum|grandma|grandmother|wife|girlfriend|'
                       r'aunt|sister|daughter|queen|bride)\b', re.I)
OLD_RE = re.compile(r'\b(old|older|elderly|[4-9]0s|grand\w*|father|dad|mother|mom|mum|uncle|aunt|gravelly|retired)\b', re.I)
WORD_RE = re.compile(r"[A-Za-z0-9']+")


# ------------------------------------------------------------------ voice casting
def guess_pool(c):
    voice = str(c.get('voice', ''))
    text = voice + ' ' + str(c.get('sheet', ''))
    female = bool(FEMALE_RE.search(voice)) or (not re.search(r'\b(man|male|guy|boy)\b', voice, re.I) and bool(FEMALE_RE.search(text)))
    old = bool(OLD_RE.search(voice) or OLD_RE.search(str(c.get('sheet', ''))[:120]))
    return ('old_' if old else '') + ('female' if female else 'male')


def assign_voices(cast, hero_voice=None):
    """Give every cast member a valid, distinct kokoroVoice (keeps a valid one the writer chose)."""
    used = set()
    for c in cast:
        if c.get('id') == 'hero' and hero_voice in KOKORO_VOICES: c['kokoroVoice'] = hero_voice
        if c.get('kokoroVoice') in KOKORO_VOICES and c['kokoroVoice'] not in used: used.add(c['kokoroVoice'])
        else: c.pop('kokoroVoice', None)
    for c in cast:
        if c.get('kokoroVoice'): continue
        if c.get('id') == 'hero': pool = [HERO_VOICE] + POOLS['male']
        else: pool = POOLS[guess_pool(c)]
        pick = next((v for v in pool if v not in used), None) or next(v for v in KOKORO_VOICES if v not in used)
        c['kokoroVoice'] = pick; used.add(pick)
    return cast


# ------------------------------------------------------------------ audio helpers
def split_censored(text, censor):
    """[('say', 'Walk home, you broke'), ('bleep', 'idiot')]: the line cut around its censored words."""
    bad = {str(w).lower() for w in censor or []}
    out, pos = [], 0
    for m in WORD_RE.finditer(text or ''):
        if m.group(0).lower() in bad:
            before = text[pos:m.start()].strip()
            if re.search(r'[A-Za-z0-9]', before): out.append(('say', before))
            out.append(('bleep', m.group(0))); pos = m.end()
    rest = (text or '')[pos:].strip()
    if re.search(r'[A-Za-z0-9]', rest): out.append(('say', rest))
    return out


def bleep(sr=SR, seconds=BLEEP_S, hz=BLEEP_HZ, amp=BLEEP_AMP):
    n = int(round(seconds * sr)); fade = max(1, int(0.005 * sr))
    return [amp * math.sin(2 * math.pi * hz * i / sr) * min(1.0, i / fade, (n - 1 - i) / fade) for i in range(n)]


def silence(seconds, sr=SR):
    return [0.0] * int(round(seconds * sr))


def trim(samples, sr=SR, thr=0.01, keep=0.02):
    """Cut leading / trailing near-silence (Kokoro pads every piece), keeping a few ms."""
    n = len(samples)
    a = next((i for i in range(n) if abs(samples[i]) > thr), None)
    if a is None: return []
    b = next(i for i in range(n - 1, -1, -1) if abs(samples[i]) > thr)
    k = int(keep * sr)
    return samples[max(0, a - k):min(n, b + 1 + k)]


def to_list(a):
    return a.tolist() if hasattr(a, 'tolist') else list(a)


def lang_of(voice):
    return 'en-gb' if voice.startswith('b') else 'en-us'


def resample(samples, src, dst=SR):
    if src == dst or not samples: return samples
    n = int(len(samples) * dst / src)
    return [samples[min(len(samples) - 1, int(i * src / dst))] for i in range(n)]


def synth_line(k, text, censor, voice, speed=1.0, sr=SR):
    """Speak one line with Kokoro `k` (anything with .create(text, voice=, speed=, lang=) -> (samples, rate)).
    Censored words become a bleep. Returns a list of float samples at `sr`."""
    out = []
    for kind, piece in split_censored(text, censor):
        if out: out += silence(GAP_S, sr)
        if kind == 'bleep':
            out += bleep(sr)
        else:
            a, rate = k.create(piece, voice=voice, speed=speed, lang=lang_of(voice))
            out += trim(resample(to_list(a), rate, sr), sr)
    return out


def write_wav(path, samples, sr=SR):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pcm = array.array('h', (int(max(-1.0, min(1.0, s)) * 32767) for s in samples))
    if sys.byteorder == 'big': pcm.byteswap()
    tmp = path + '.part'
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())
    os.replace(tmp, path)


def wav_seconds(path):
    with wave.open(path, 'rb') as w: return w.getnframes() / float(w.getframerate())


def load_kokoro():
    """Download the model files if needed (KOKORO_DIR) and build the Kokoro engine. Imported here, not at the top."""
    if VOICE_DIR not in sys.path: sys.path.insert(0, VOICE_DIR)
    import kokoro_voice
    kokoro_voice.ensure_models()
    from kokoro_onnx import Kokoro
    return Kokoro(os.path.join(kokoro_voice.MODELS, 'kokoro-v1.0.onnx'), os.path.join(kokoro_voice.MODELS, 'voices-v1.0.bin'))


# ------------------------------------------------------------------ the episode
def fit_total(ep, limit=MAX_TOTAL):
    """After longer dialogue shots, keep the whole episode within `limit` s by trimming the silent shots."""
    total = sum(float(s['dur']) for s in ep['shots'])
    if total <= limit: return round(total, 2)
    quiet = [s for s in ep['shots'] if s.get('kind') == 'shot' and not s.get('line')]
    spare = sum(max(0.0, float(s['dur']) - 0.5) for s in quiet)
    over = total - limit
    if spare > 0:
        f = min(1.0, over / spare)
        for s in quiet: s['dur'] = round(float(s['dur']) - max(0.0, float(s['dur']) - 0.5) * f, 2)
    total = sum(float(s['dur']) for s in ep['shots'])
    if total > limit + 1e-6: say(f'  voices: episode is {total:.1f}s, over the {limit:.0f}s limit even after trimming silent shots')
    return round(total, 2)


def fit_shot(shot, audio_dur):
    """Extend dur so the audio fits (audioDur + 0.15, at most 4.5). Returns True when the line still does not fit."""
    need = audio_dur + PAD_S
    if need > float(shot['dur']): shot['dur'] = round(min(MAX_SHOT, need), 2)
    return need > MAX_SHOT + 1e-9


def voice_episode(ep, root, cfg=None, kokoro=None):
    """Voice every shot with a line. `kokoro` is a Kokoro engine or a zero-argument factory (default load_kokoro).
    Returns failures [(n, error)]."""
    cfg = cfg or {}
    base = float(cfg.get('kokoroSpeed', 1.0))
    assign_voices(ep['cast'], (cfg.get('hero') or {}).get('kokoroVoice'))
    voices = {c['id']: c['kokoroVoice'] for c in ep['cast']}
    engine = [kokoro if hasattr(kokoro, 'create') else None]
    factory = kokoro if (kokoro is not None and engine[0] is None) else load_kokoro

    def k():
        if engine[0] is None: engine[0] = factory()
        return engine[0]

    failures = []
    for s in ep['shots']:
        line = s.get('line') if s.get('kind') == 'shot' else None
        if not line or not str(line.get('text', '')).strip(): continue
        rel = f'audio/shot-{s["n"]:02d}.wav'
        path = os.path.join(root, rel)
        try:
            if os.path.isfile(path) and os.path.getsize(path) > 44:
                d = wav_seconds(path)
            else:
                voice = voices.get(line.get('speaker')) or HERO_VOICE
                text, cen = line['text'], line.get('censor') or []
                a = synth_line(k(), text, cen, voice, base)
                d = len(a) / SR
                if d + PAD_S > MAX_SHOT:
                    sp = round(min(MAX_SPEED, base * d / (MAX_SHOT - PAD_S) * 1.03), 3)
                    a = synth_line(k(), text, cen, voice, sp)
                    d = len(a) / SR
                    s['audioSpeed'] = sp
                if not a: raise RuntimeError('Kokoro returned no audio')
                write_wav(path, a)
            s['audio'], s['audioDur'] = rel, round(d, 3)
            if fit_shot(s, d): say(f'  shot {s["n"]}: line is {d:.2f}s even at max speed; it runs past the cut')
        except Exception as e:
            say(f'  voice for shot {s["n"]} failed: {str(e)[:200]}')
            failures.append((s['n'], f'voice: {str(e)[:280]}'))
    total = fit_total(ep)
    say(f'voices done: {sum(1 for s in ep["shots"] if s.get("audio"))} lines, episode {total:.1f}s')
    return failures
