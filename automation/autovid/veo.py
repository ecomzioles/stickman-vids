"""Animated Auto Vids shot generator (Gemini API).

  refs   : one Gemini-image sheet per cast member and per set        -> refs/<id>.png
  stills : one keyframe per shot, cast + set refs passed as images   -> stills/shot-NN.png
  clips  : Veo 3 image-to-video from the keyframe, with dialogue      -> clips/shot-NN.mp4

Cards and flashes get no clip. Files that already exist are reused (cache by file existence), so a rerun after a crash
only pays for what is missing. Spending is capped per episode (config maxUsdPerVideo) using the price table below.
"""
import base64, json, os, re, threading, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

from gem import say, gem_req, list_models, image_models

# Rough list prices in USD, ESTIMATES ONLY (check https://ai.google.dev/pricing): Veo per generated second (with audio),
# image models per image. Unknown models fall back to the most expensive Veo price so the cap stays safe.
VEO_USD_PER_S = {
    'veo-3.1-fast-generate-preview': 0.15,
    'veo-3.1-generate-preview': 0.40,
    'veo-3.0-fast-generate-001': 0.15,
    'veo-3.0-generate-001': 0.40,
}
VEO_DEFAULT_USD_PER_S = 0.75
IMAGE_USD = 0.04
VEO_PREFER = ['veo-3.1-fast-generate-preview', 'veo-3.1-generate-preview', 'veo-3.0-fast-generate-001', 'veo-3.0-generate-001']
VEO_DURATIONS = (4, 6, 8)

SIZE_WORDS = {'ECU': 'extreme close-up', 'CU': 'close-up', 'MCU': 'medium close-up', 'MS': 'medium shot',
              'FS': 'full shot', 'WS': 'wide shot', 'INSERT': 'insert close-up'}
ANGLE_WORDS = {'eye': 'eye-level angle', 'low': 'low angle looking up', 'high': 'high angle looking down',
               'ots': 'over-the-shoulder angle', 'pov': 'point-of-view angle'}
NEGATIVE = 'no on-screen text, no subtitles, no captions, no watermark, no logos, no music'

# words swapped for gentler ones when a prompt is blocked by the content filter (one softened retry)
SOFTEN = [(r'\bslaps?\b', 'playfully taps'), (r'\bslams?\b', 'lands'), (r'\bshoves?\b', 'nudges'),
          (r'\bpunch\w*\b', 'bumps'), (r'\bsprays?\b', 'squirts'), (r'\bsoaks?\b', 'splashes'),
          (r'\bidiot\b', 'goof'), (r'\bloser\b', 'goof'), (r'\btrash\b', 'goof'), (r'\bblood\w*\b', ''),
          (r'\bfired\b', 'let go'), (r'\bsweat\w*\b', 'nervous'), (r'\btrembling\b', 'wobbly')]


class CostCap(Exception):
    """Raised when the next paid call would push the episode over maxUsdPerVideo."""


class Blocked(Exception):
    """The content filter refused the prompt or the output."""


def veo_duration(dur):
    """Smallest Veo clip length (4, 6 or 8 s) that covers the shot plus the 0.3 s lead-in and a little slack."""
    for d in VEO_DURATIONS:
        if d >= dur + 0.5: return d
    return VEO_DURATIONS[-1]


def soften(text):
    for pat, rep in SOFTEN: text = re.sub(pat, rep, text, flags=re.I)
    return re.sub(r'\s+', ' ', text).strip() + ' Gentle, family-friendly comedic tone.'


def mime_of(data):
    if data[:8] == b'\x89PNG\r\n\x1a\n': return 'image/png'
    if data[:3] == b'\xff\xd8\xff': return 'image/jpeg'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP': return 'image/webp'
    return 'image/png'


def save(path, data):
    """Write atomically, so a half-written file never counts as cached."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.part'
    with open(tmp, 'wb') as f: f.write(data)
    os.replace(tmp, path)


def cached(path):
    return os.path.isfile(path) and os.path.getsize(path) > 0


# ------------------------------------------------------------------ prompts
def ref_prompt_cast(c):
    return (f'Pixar-style 3D animated film character sheet of {c["sheet"]}. Full body front view with a large '
            'close-up of the face, relaxed neutral pose, plain soft grey studio background, soft key light, '
            '9:16 vertical, high detail, soft subsurface skin, big expressive eyes, no text.')


def ref_prompt_set(s):
    return (f'Pixar-style 3D animated film location sheet: {s["sheet"]}. {s["lighting"]}. Empty establishing view, '
            'no people, cinematic composition, 9:16 vertical, high detail, no text, no signs, no logos.')


def action_text(ep, shot):
    """The action as a sentence. A bare verb phrase ("kneels holding ...") gets the subject's name in front."""
    a = str(shot.get('action', '')).strip().rstrip('.')
    cast = {c['id']: c for c in ep['cast']}
    first = a.split(' ', 1)[0].lower() if a else ''
    if a and a[0].islower() and shot.get('cast') and first not in ('a', 'an', 'the', 'behind', 'inside', 'outside', 'in', 'on', 'at') \
            and not first.endswith("'s"):
        a = cast[shot['cast'][0]]['name'] + ' ' + a
    return a[:1].upper() + a[1:]


def still_prompt(ep, shot):
    """Keyframe prompt from the BREAKDOWN template. Cast sheets are pasted verbatim so faces stay consistent."""
    cast = {c['id']: c for c in ep['cast']}
    sets = {s['id']: s for s in ep['sets']}
    st = sets[shot['set']]
    who = [cast[c] for c in shot.get('cast', [])]
    size = SIZE_WORDS.get(shot['size'], shot['size'])
    subject = '; and '.join(c['sheet'] for c in who) if who else 'the location'
    refs = [f'{c["name"]} (reference image {i + 1})' for i, c in enumerate(who)] + [f'the location (reference image {len(who) + 1})']
    return (f'Pixar-style 3D animated film still, {size}, {ANGLE_WORDS.get(shot["angle"], shot["angle"])}, of {subject}. '
            f'{action_text(ep, shot)}. Location: {st["sheet"]}. Lighting: {st["lighting"]}. '
            'Shallow depth of field, cinematic composition, 9:16 vertical, high detail, soft subsurface skin, '
            f'expressive face, no text. Match the exact look of {", ".join(refs)}.')


def video_prompt(ep, shot):
    """Image-to-video prompt: camera move, motion and (for dialogue) the spoken line with the speaker's voice."""
    cast = {c['id']: c for c in ep['cast']}
    p = [f'Pixar-style 3D animated film shot. Camera: {shot["camera"]}. {action_text(ep, shot)}.']
    line = shot.get('line')
    if line:
        sp = cast[line['speaker']]
        p.append(f'{sp["name"]} says: "{line["text"]}" (voice: {sp["voice"]}). Clear lip-sync, natural delivery.')
    else:
        p.append('No dialogue.')
    if shot.get('sfx'): p.append('Sound effects: ' + ', '.join(shot['sfx']) + '.')
    p.append('One continuous shot, no cuts, consistent with the starting frame, ' + NEGATIVE + '.')
    return ' '.join(p)


# ------------------------------------------------------------------ generator
class Gen:
    def __init__(self, key, ep, root, cfg=None, models=None, sleep=time.sleep, workers=3):
        self.key, self.ep, self.root, self.cfg = key, ep, root, cfg or {}
        self.sleep, self.workers = sleep, workers
        self.cap = float(self.cfg.get('maxUsdPerVideo', 25))
        self.lock = threading.Lock()
        cost = ep.get('cost') or {}
        self.usd, self.veo_s = float(cost.get('usd', 0)), float(cost.get('veoSeconds', 0))
        self.reserved = 0.0
        self.models = models          # list of {'name','methods'}; fetched lazily
        self.image_model = self.cfg.get('imageModel')
        self.veo_model = self.cfg.get('veoModel')
        self.capped = False

    # ---------- models
    def pick_models(self):
        if self.image_model and self.veo_model: return
        if self.models is None:
            try: self.models = list_models(self.key)
            except Exception as e:
                say('model list failed', e); self.models = []
        if not self.image_model: self.image_model = image_models(self.models)[0]
        if not self.veo_model:
            names = {m['name'] for m in self.models}
            self.veo_model = next((v for v in VEO_PREFER if v in names), None)
            if not self.veo_model:   # any other veo-3* the key can run, else the first preference
                other = sorted(n for n in names if n.startswith('veo-3'))
                self.veo_model = other[-1] if other else VEO_PREFER[0]
        say('image model:', self.image_model, '| video model:', self.veo_model)

    def veo_price(self):
        return VEO_USD_PER_S.get(self.veo_model, VEO_DEFAULT_USD_PER_S)

    # ---------- money
    def reserve(self, usd):
        with self.lock:
            if self.usd + self.reserved + usd > self.cap + 1e-9:
                self.capped = True
                raise CostCap(f'cost cap ${self.cap:.2f} reached (spent ${self.usd:.2f}, next call ${usd:.2f})')
            self.reserved += usd

    def settle(self, reserved, spent, veo_s=0):
        with self.lock:
            self.reserved -= reserved
            self.usd += spent; self.veo_s += veo_s
            self.ep['cost'] = {'veoSeconds': round(self.veo_s, 2), 'usd': round(self.usd, 2)}

    # ---------- HTTP with retries
    def req(self, path, body=None, timeout=180):
        """gem_req with backoff on 429 and 5xx (and network errors)."""
        for i in range(6):
            try:
                return gem_req(self.key, path, body, timeout)
            except urllib.error.HTTPError as e:
                msg = e.read().decode(errors='replace')[:400]
                if e.code == 400 and re.search(r'safety|blocked|responsible ai|prohibited|sensitive', msg, re.I):
                    raise Blocked(msg)
                if (e.code != 429 and e.code < 500) or i == 5:
                    raise RuntimeError(f'HTTP {e.code} on {path[:80]}: {msg}')
                say(f'  HTTP {e.code}, retrying ({i + 1})')
            except urllib.error.URLError as e:
                if i == 5: raise RuntimeError(f'network error on {path[:80]}: {e}')
            self.sleep(min(60, 4 * 2 ** i))

    def download(self, uri):
        """Download a generated file; the URI needs the API key, and urllib follows the redirect to storage."""
        for i in range(4):
            try:
                r = urllib.request.Request(uri, headers={'x-goog-api-key': self.key})
                return urllib.request.urlopen(r, timeout=300).read()
            except (urllib.error.HTTPError, urllib.error.URLError) as e:
                if i == 3: raise RuntimeError(f'download failed: {e}')
                self.sleep(5 * (i + 1))

    # ---------- images
    def image(self, prompt, ref_paths=()):
        """One Gemini image call; returns the image bytes. Raises Blocked when nothing came back for safety reasons."""
        parts = [{'text': prompt}]
        for p in ref_paths:
            with open(p, 'rb') as f: data = f.read()
            parts.append({'inlineData': {'mimeType': mime_of(data), 'data': base64.b64encode(data).decode()}})
        body = {'contents': [{'role': 'user', 'parts': parts}],
                'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': '9:16'}}}
        d = self.req(f'/models/{self.image_model}:generateContent', body)
        for c in d.get('candidates', []):
            for part in (c.get('content') or {}).get('parts', []):
                inline = part.get('inlineData') or part.get('inline_data')
                if inline and inline.get('data'): return base64.b64decode(inline['data'])
        why = (d.get('promptFeedback') or {}).get('blockReason') or ((d.get('candidates') or [{}])[0].get('finishReason'))
        raise Blocked(f'no image returned ({why})')

    def paid_image(self, path, prompt, refs=()):
        """Generate an image into `path` unless it is already there; one softened retry on a content block."""
        if cached(path): return path
        for attempt, pr in enumerate((prompt, soften(prompt))):
            self.reserve(IMAGE_USD)
            try:
                data = self.image(pr, refs)
            except Blocked as e:
                self.settle(IMAGE_USD, 0)
                if attempt: raise
                say(f'  image blocked ({str(e)[:80]}); retrying with softer wording')
                continue
            except Exception:
                self.settle(IMAGE_USD, 0); raise
            self.settle(IMAGE_USD, IMAGE_USD)
            save(path, data)
            return path

    def refs(self):
        """Character and location sheets: refs/<id>.png. A sheet that fails is skipped (its shots just get no
        reference image for it); only the cost cap stops the run."""
        jobs = [(c['id'], ref_prompt_cast(c)) for c in self.ep['cast']] + [(s['id'], ref_prompt_set(s)) for s in self.ep['sets']]
        for rid, prompt in jobs:
            try:
                self.paid_image(os.path.join(self.root, 'refs', f'{rid}.png'), prompt)
            except CostCap:
                raise
            except Exception as e:
                say(f'  ref {rid} failed: {str(e)[:200]}')

    def still(self, shot):
        refs = [os.path.join(self.root, 'refs', f'{c}.png') for c in shot.get('cast', [])]
        refs.append(os.path.join(self.root, 'refs', f'{shot["set"]}.png'))
        refs = [r for r in refs if cached(r)]
        return self.paid_image(os.path.join(self.root, 'stills', f'shot-{shot["n"]:02d}.png'), still_prompt(self.ep, shot), refs)

    # ---------- video
    def veo(self, prompt, image_path, seconds):
        """Start a Veo image-to-video job, poll it, and return the video bytes."""
        with open(image_path, 'rb') as f: data = f.read()
        body = {'instances': [{'prompt': prompt, 'image': {'bytesBase64Encoded': base64.b64encode(data).decode(), 'mimeType': mime_of(data)}}],
                'parameters': {'aspectRatio': '9:16', 'durationSeconds': seconds, 'resolution': '720p'}}
        op = self.req(f'/models/{self.veo_model}:predictLongRunning', body)
        name = op.get('name')
        if not name: raise RuntimeError(f'no operation name in {str(op)[:200]}')
        for _ in range(90):                      # up to ~15 minutes
            if op.get('done'): break
            self.sleep(10)
            op = self.req(f'/{name}')
        else:
            raise RuntimeError(f'Veo operation {name} did not finish')
        if op.get('error'):
            msg = op['error'].get('message', str(op['error']))
            if re.search(r'safety|blocked|responsible ai|prohibited|sensitive|filter', msg, re.I): raise Blocked(msg)
            raise RuntimeError(f'Veo failed: {msg}')
        gvr = (op.get('response') or {}).get('generateVideoResponse') or {}
        samples = gvr.get('generatedSamples') or []
        if not samples:
            raise Blocked(f'no video returned (filtered {gvr.get("raiMediaFilteredCount", "?")}: {gvr.get("raiMediaFilteredReasons", "")})')
        return self.download(samples[0]['video']['uri'])

    def clip(self, shot):
        """Still + video for one shot; writes clips/shot-NN.mp4 and fills shot['clip']."""
        rel = f'clips/shot-{shot["n"]:02d}.mp4'
        path = os.path.join(self.root, rel)
        if cached(path):
            shot['clip'] = rel; return rel
        still = self.still(shot)
        secs = veo_duration(float(shot['dur']))
        usd = secs * self.veo_price()
        prompt = video_prompt(self.ep, shot)
        for attempt, pr in enumerate((prompt, soften(prompt))):
            self.reserve(usd)
            try:
                data = self.veo(pr, still, secs)
            except Blocked as e:
                self.settle(usd, 0)
                if attempt: raise
                say(f'  shot {shot["n"]} video blocked ({str(e)[:80]}); retrying with softer wording')
                continue
            except Exception:
                self.settle(usd, 0); raise
            self.settle(usd, usd, secs)
            save(path, data)
            shot['clip'] = rel
            shot.setdefault('clipIn', 0.3)
            say(f'  shot {shot["n"]:02d} done ({secs}s, total ${self.usd:.2f})')
            return rel

    def run(self):
        """Refs first (sequential), then shots 3 at a time. Returns a list of failures [(n, error)]."""
        self.pick_models()
        for s in self.ep['shots']:      # a clip path only stays when its file is really there
            if s.get('clip') and not cached(os.path.join(self.root, s['clip'])): s.pop('clip')
        try:
            self.refs()
        except CostCap as e:
            return [(0, str(e))]
        shots = [s for s in self.ep['shots'] if s.get('kind') == 'shot']

        def one(s):
            if self.capped: return (s['n'], 'skipped: cost cap reached')
            try:
                self.clip(s); return None
            except CostCap as e:
                return (s['n'], str(e))
            except Exception as e:
                say(f'  shot {s["n"]} failed: {str(e)[:200]}')
                return (s['n'], str(e)[:300])

        with ThreadPoolExecutor(self.workers) as pool:
            failures = [r for r in pool.map(one, shots) if r]
        return failures


def estimate(ep, veo_model=VEO_PREFER[0]):
    """Cost estimate without any network: refs + stills + Veo seconds at the table price."""
    shots = [s for s in ep['shots'] if s.get('kind') == 'shot']
    secs = sum(veo_duration(float(s['dur'])) for s in shots)
    images = len(ep['cast']) + len(ep['sets']) + len(shots)
    price = VEO_USD_PER_S.get(veo_model, VEO_DEFAULT_USD_PER_S)
    return {'veoModel': veo_model, 'veoSeconds': secs, 'images': images,
            'usd': round(secs * price + images * IMAGE_USD, 2)}
