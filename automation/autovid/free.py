"""Animated Auto Vids FREE backend: stills only, no Veo, $0.

  refs   : one sheet per cast member and per set           -> refs/<id>.png
  stills : one keyframe per shot                           -> stills/shot-NN.png   (shot["still"])

Each image goes through a provider chain (config "imageProviders", default ["pollinations", "gemini"]):
  pollinations : keyless https://image.pollinations.ai (flux), a stable seed per character so faces stay close
  gemini       : the Gemini image model through veo.Gen.image (cast/set refs passed as images); only with a key, and
                 switched off for the rest of the run after a 429 / 403 / billing answer (free-tier quota gone)
If every provider fails the shot fails (make.py exits 1). Files that already exist are reused.
The voices (Kokoro, local) are in voices.py.
"""
import hashlib, os, re, shutil, subprocess, tempfile, time, urllib.error, urllib.parse, urllib.request

import veo
from gem import say

POLL = 'https://image.pollinations.ai/prompt/'
STYLE = 'Pixar-style 3D animated film still, cinematic lighting, shallow depth of field, vertical 9:16, no text, no watermark'
MAX_PROMPT = 1500
POLL_TIMEOUT = 120
POLL_RETRIES = 3
POLL_GAP = 2.0
DEFAULT_PROVIDERS = ['pollinations', 'gemini', 'local']


class ProviderDead(Exception):
    """This provider must not be used again in this run (quota / billing / permission)."""


# ------------------------------------------------------------------ seeds and prompts
def stable_seed(*parts):
    """Same input -> same seed on every machine (Python's hash() is salted per process, so not that)."""
    return int(hashlib.sha256('|'.join(str(p) for p in parts).encode()).hexdigest()[:8], 16) % 2_000_000_000


def cast_seed(ep, cid):
    """The recurring hero keeps one seed across episodes (seeded by the sheet); everyone else one per episode."""
    c = next((c for c in ep['cast'] if c['id'] == cid), {})
    if cid == 'hero': return stable_seed('hero', c.get('sheet', ''))
    return stable_seed(ep.get('id', ''), 'cast', cid)


def set_seed(ep, sid):
    return stable_seed(ep.get('id', ''), 'set', sid)


def shot_seed(ep, shot):
    """The subject's seed (first cast id), so the same character gets the same seed in every shot."""
    if shot.get('cast'): return cast_seed(ep, shot['cast'][0])
    return set_seed(ep, shot.get('set', ''))


def clip_prompt(text, limit=MAX_PROMPT):
    text = re.sub(r'\s+', ' ', text).strip()
    if len(text) <= limit: return text
    cut = text[:limit - len(STYLE) - 2].rsplit(' ', 1)[0].rstrip(',;.')
    return f'{cut}. {STYLE}'


def ref_prompt_cast(c):
    return clip_prompt(f'Character sheet of {c["sheet"]}. Full body front view, relaxed neutral pose, plain soft grey '
                       f'studio background, big expressive eyes, soft subsurface skin. {STYLE}')


def ref_prompt_set(s):
    return clip_prompt(f'Location sheet: {s["sheet"]}. {s["lighting"]}. Empty establishing view, no people, '
                       f'no signs, no logos. {STYLE}')


def still_prompt(ep, shot):
    """Character sheet(s) verbatim + set sheet + size / angle / action + the style tail, under ~1500 chars.
    When it is too long the set lighting goes first, then the set sheet is shortened; the cast sheets stay whole."""
    cast = {c['id']: c for c in ep['cast']}
    st = {s['id']: s for s in ep['sets']}[shot['set']]
    who = [cast[c] for c in shot.get('cast', []) if c in cast]
    size = veo.SIZE_WORDS.get(shot['size'], shot['size'])
    angle = veo.ANGLE_WORDS.get(shot['angle'], shot['angle'])
    people = ('Characters: ' + ' | '.join(c['sheet'] for c in who) + '. ') if who else ''
    pose = ', strong readable pose and clear facial expression' if who and shot.get('size') != 'INSERT' else ''
    head = f'{size}, {angle}. {people}{veo.action_text(ep, shot)}{pose}. '
    tail = f' {STYLE}'
    for loc in (f'Location: {st["sheet"]}. Lighting: {st["lighting"]}.', f'Location: {st["sheet"]}.'):
        p = head + loc + tail
        if len(p) <= MAX_PROMPT: return re.sub(r'\s+', ' ', p).strip()
    room = MAX_PROMPT - len(head) - len(tail) - 12
    loc = ('Location: ' + st['sheet'][:max(0, room)].rsplit(' ', 1)[0] + '.') if room > 40 else ''
    return clip_prompt(head + loc + tail)


def pollinations_url(prompt, seed, width=1080, height=1920, model='flux'):
    q = urllib.parse.urlencode({'width': width, 'height': height, 'model': model, 'seed': seed,
                                'nologo': 'true', 'enhance': 'false'})
    return POLL + urllib.parse.quote(prompt, safe='') + '?' + q


def is_image(data):
    return bool(data) and (data[:8] == b'\x89PNG\r\n\x1a\n' or data[:3] == b'\xff\xd8\xff'
                           or (data[:4] == b'RIFF' and data[8:12] == b'WEBP'))


def to_png_1080x1920(data):
    """Best effort: cover-crop to 1080x1920 PNG with ffmpeg (Pollinations answers JPEG, sometimes another size).
    Without ffmpeg, or if it fails, the original bytes are kept (the browser sniffs the real format)."""
    ff = shutil.which('ffmpeg')
    if not ff: return data
    d = tempfile.mkdtemp()
    try:
        src, dst = os.path.join(d, 'in'), os.path.join(d, 'out.png')
        with open(src, 'wb') as f: f.write(data)
        r = subprocess.run([ff, '-v', 'error', '-y', '-i', src, '-vf',
                            'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', '-frames:v', '1', dst],
                           capture_output=True, timeout=60)
        if r.returncode == 0 and os.path.isfile(dst) and os.path.getsize(dst) > 0:
            with open(dst, 'rb') as f: return f.read()
    except Exception:
        pass
    finally:
        shutil.rmtree(d, ignore_errors=True)
    return data


# ------------------------------------------------------------------ generator
class FreeGen:
    def __init__(self, ep, root, cfg=None, key='', sleep=time.sleep, normalize=to_png_1080x1920):
        self.ep, self.root, self.cfg, self.key = ep, root, cfg or {}, (key or '').strip()
        self.sleep, self.normalize = sleep, normalize
        self.providers = [p for p in (self.cfg.get('imageProviders') or DEFAULT_PROVIDERS) if p in ('pollinations', 'gemini', 'local')]
        self.gap = float(self.cfg.get('pollinationsGapSec', POLL_GAP))
        self.dead = set()
        self.fails = {}          # consecutive failures per provider; 3 in a row switches it off for the run
        if not self.key: self.dead.add('gemini')
        self.poll_calls = 0
        self._gem = None
        self.stats = {'pollinations': 0, 'gemini': 0, 'local': 0}

    # ---------- pollinations
    def pollinations(self, prompt, seed):
        """GET the image; 3 retries with backoff on 429 / 5xx / timeouts / network errors, 2 s between calls."""
        pkey = os.environ.get('POLLINATIONS_KEY', '').strip()
        url = pollinations_url(prompt, seed)
        if pkey: url = url.replace(POLL, 'https://gen.pollinations.ai/image/') + '&key=' + urllib.parse.quote(pkey)
        last = None
        for i in range(POLL_RETRIES + 1):
            if self.poll_calls: self.sleep(self.gap)          # polite gap between calls (sequential)
            self.poll_calls += 1
            wait = 10 * 2 ** i
            try:
                r = urllib.request.Request(url, headers={'User-Agent': 'autovid/1.0 (+free stills)', 'Accept': 'image/*'})
                data = urllib.request.urlopen(r, timeout=POLL_TIMEOUT).read()
                if is_image(data): return data
                last = f'not an image ({data[:60]!r})'
            except urllib.error.HTTPError as e:
                last = f'HTTP {e.code}'
                if e.code != 429 and e.code < 500: raise RuntimeError(f'pollinations {last}')
                try: wait = max(wait, min(120, float((e.headers or {}).get('Retry-After') or 0)))
                except (TypeError, ValueError): pass
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                last = f'network: {e}'
            if i < POLL_RETRIES:
                say(f'  pollinations {last}; retry {i + 1} in {wait:.0f}s')
                self.sleep(wait)
        raise RuntimeError(f'pollinations failed: {last}')

    # ---------- gemini (reuses veo.Gen.image, but a 429/403/billing answer switches it off instead of retrying)
    def gem_once(self, path, body=None, timeout=180):
        from gem import gem_req
        try:
            return gem_req(self.key, path, body, timeout)
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors='replace')[:400]
            if e.code in (401, 403, 429) or re.search(r'billing|quota|RESOURCE_EXHAUSTED|limit: 0|FAILED_PRECONDITION', msg, re.I):
                raise ProviderDead(f'gemini HTTP {e.code}: {msg[:160]}')
            if e.code == 400 and re.search(r'safety|blocked|responsible ai|prohibited|sensitive', msg, re.I):
                raise veo.Blocked(msg)
            raise RuntimeError(f'gemini HTTP {e.code}: {msg[:160]}')
        except urllib.error.URLError as e:
            raise RuntimeError(f'gemini network error: {e}')

    def gemini(self, prompt, refs):
        if self._gem is None:
            g = veo.Gen(self.key, self.ep, self.root, {**self.cfg, 'maxUsdPerVideo': 0}, sleep=self.sleep)
            g.veo_model = g.veo_model or 'unused'          # only the image model is picked
            g.pick_models()
            g.req = self.gem_once
            self._gem = g
        return self._gem.image(prompt, [r for r in refs if veo.cached(r)])

    # ---------- chain
    def image(self, path, prompt, seed, refs=()):
        """Write one image to `path` with the first provider that works. Returns the provider name."""
        if veo.cached(path): return 'cached'
        errors = []
        for p in self.providers:
            if p in self.dead: continue
            try:
                if p == 'pollinations': data = self.pollinations(prompt, seed)
                elif p == 'gemini': data = self.gemini(prompt, refs)
                else:
                    import local_sd
                    if not local_sd.available(): raise ProviderDead('local: torch/diffusers not installed')
                    data = local_sd.generate(prompt, seed)
            except ProviderDead as e:
                say(f'  {p} switched off for this run: {str(e)[:160]}')
                self.dead.add(p); errors.append(f'{p}: {str(e)[:160]}'); continue
            except Exception as e:
                say(f'  {p} failed for {os.path.basename(path)}: {str(e)[:160]}')
                errors.append(f'{p}: {str(e)[:160]}')
                self.fails[p] = self.fails.get(p, 0) + 1
                if self.fails[p] >= 3 and p != 'local':
                    say(f'  {p} failed 3 images in a row; switched off for this run'); self.dead.add(p)
                continue
            self.fails[p] = 0
            if p in ('pollinations', 'local') and self.normalize: data = self.normalize(data)
            veo.save(path, data)
            self.stats[p] += 1
            return p
        raise RuntimeError('no image provider worked: ' + ('; '.join(errors) or 'none available'))

    def refs(self):
        """Character and location sheets. A failed sheet is skipped (the shots still have the verbatim sheets)."""
        jobs = [(c['id'], ref_prompt_cast(c), cast_seed(self.ep, c['id'])) for c in self.ep['cast']] + \
               [(s['id'], ref_prompt_set(s), set_seed(self.ep, s['id'])) for s in self.ep['sets']]
        for rid, prompt, seed in jobs:
            try: self.image(os.path.join(self.root, 'refs', f'{rid}.png'), prompt, seed)
            except Exception as e: say(f'  ref {rid} failed: {str(e)[:200]}')

    def still(self, shot):
        rel = f'stills/shot-{shot["n"]:02d}.png'
        refs = [os.path.join(self.root, 'refs', f'{c}.png') for c in shot.get('cast', [])]
        refs.append(os.path.join(self.root, 'refs', f'{shot["set"]}.png'))
        self.image(os.path.join(self.root, rel), still_prompt(self.ep, shot), shot_seed(self.ep, shot), refs)
        shot['still'] = rel
        return rel

    def run(self):
        """Refs, then every shot's still, one at a time. Returns failures [(n, error)]. Cost stays $0."""
        say('free stills: providers', ' -> '.join(p for p in self.providers if p not in self.dead) or 'none')
        for s in self.ep['shots']:
            if s.get('still') and not veo.cached(os.path.join(self.root, s['still'])): s.pop('still')
        self.refs()
        failures = []
        for s in self.ep['shots']:
            if s.get('kind') != 'shot': continue
            try:
                self.still(s); say(f'  still {s["n"]:02d} ok')
            except Exception as e:
                say(f'  shot {s["n"]} failed: {str(e)[:200]}'); failures.append((s['n'], str(e)[:300]))
        self.ep['cost'] = {'veoSeconds': 0, 'usd': 0}
        say(f'free stills done: {self.stats}')
        return failures
