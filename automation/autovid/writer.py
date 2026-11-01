"""Animated Auto Vids writer: Gemini writes one episode.json (see reference/animated-auto/CONTRACT.md),
validate_episode() checks it against the contract, and the writer retries with the problems fed back.

    from writer import write_episode, validate_episode
    ep = write_episode(key, 'av-001', '@vidpro', hero, direction='', avoid=['Walk Home'])
"""
import json, os, random, re

from gem import say, list_models, text_models, ask_text, parse_json
from voices import KOKORO_VOICES, assign_voices

HERE = os.path.dirname(os.path.abspath(__file__))
EXAMPLE = os.path.join(HERE, 'examples', 'av-000.episode.json')

SIZES = {'ECU', 'CU', 'MCU', 'MS', 'FS', 'WS', 'INSERT'}
ANGLES = {'eye', 'low', 'high', 'ots', 'pov'}
# a camera string must contain one; the free (stills) backend uses push-in, pull-out, pan-left, pan-right, tilt-up,
# tilt-down, whip, shake, static (the older Veo words stay accepted)
CAMERAS = ('push-in', 'push', 'pull-out', 'pull', 'pan', 'tilt', 'whip', 'shake', 'static', 'track', 'orbit')
STILL_CAMERAS = ('push-in', 'pull-out', 'pan-left', 'pan-right', 'tilt-up', 'tilt-down', 'whip', 'shake', 'static')
KINDS = {'shot', 'card', 'flash'}

# Story flavours picked at random when no direction is given (all original, generic set-ups).
PREMISES = [
    'glow-up revenge: the hero is humiliated in public, comes back years later transformed, and the mocker pays',
    'karma: someone who treated the hero as a nobody discovers the hero now owns the place',
    'relationship drama: an ex who dumped the hero for someone richer tries to come back after the hero blows up',
    'revenge with a twist ally: the rival\'s partner / boss / best friend is secretly on the hero\'s side',
    'workplace karma: a snobby manager fires or mocks the hero, then has to beg the hero for help',
    'school-to-success: the bully from school meets the hero again at a job interview the hero is running',
    'family karma: a relative who called the hero a failure needs the hero\'s help at a big event',
]

WORD_RE = re.compile(r"[A-Za-z0-9']+")


def words(text):
    return WORD_RE.findall(text or '')


# ------------------------------------------------------------------ validator
def validate_episode(ep):
    """Return a list of contract problems (empty list = valid)."""
    p = []
    if not isinstance(ep, dict): return ['episode is not a JSON object']
    if not re.match(r'^av-\d{3,}$', str(ep.get('id', ''))): p.append('id must look like av-001')
    if ep.get('format') != 'autovid': p.append('format must be "autovid"')
    for k in ('title', 'hook', 'handle'):
        if not isinstance(ep.get(k), str) or not ep[k].strip(): p.append(f'{k} is missing')
    if (ep.get('fps'), ep.get('width'), ep.get('height')) != (30, 1080, 1920): p.append('fps/width/height must be 30/1080/1920')

    cast, sets = ep.get('cast') or [], ep.get('sets') or []
    cast_ids = {c.get('id') for c in cast if isinstance(c, dict)}
    set_ids = {s.get('id') for s in sets if isinstance(s, dict)}
    if not cast: p.append('cast is empty')
    if 'hero' not in cast_ids: p.append('cast must include the recurring hero with id "hero"')
    for c in cast:
        for k in ('id', 'name', 'sheet', 'voice'):
            if not isinstance(c, dict) or not str(c.get(k, '')).strip(): p.append(f'cast entry {c.get("id") if isinstance(c, dict) else c} needs {k}'); break
        if isinstance(c, dict) and c.get('kokoroVoice') is not None and c.get('kokoroVoice') not in KOKORO_VOICES:
            p.append(f'cast entry {c.get("id")}: kokoroVoice "{c.get("kokoroVoice")}" is not a Kokoro voice')
    if not sets: p.append('sets is empty')
    for s in sets:
        for k in ('id', 'sheet', 'lighting'):
            if not isinstance(s, dict) or not str(s.get(k, '')).strip(): p.append(f'set {s.get("id") if isinstance(s, dict) else s} needs {k}'); break

    shots = ep.get('shots') or []
    if not isinstance(shots, list) or not shots: return p + ['shots is empty']
    n = len(shots)
    if not 22 <= n <= 34: p.append(f'{n} shots; need 22–34')
    total = 0.0
    cards, flashes, inserts = [], 0, 0
    censored = []          # (start time, set of censored words, line text)
    early_beat = False
    for i, s in enumerate(shots):
        tag = f'shot {i + 1}'
        if not isinstance(s, dict): p.append(f'{tag} is not an object'); continue
        if s.get('n') != i + 1: p.append(f'{tag}: n must be {i + 1}')
        kind = s.get('kind')
        if kind not in KINDS: p.append(f'{tag}: kind must be shot|card|flash'); continue
        try: dur = float(s.get('dur'))
        except (TypeError, ValueError): p.append(f'{tag}: dur missing'); continue
        start = total; total += dur
        if kind == 'flash':
            flashes += 1
            if not 0.1 <= dur <= 0.4: p.append(f'{tag}: flash dur {dur} must be about 0.2 (0.1–0.4)')
            continue
        if kind == 'card':
            cards.append((start, s))
            if not 0.4 <= dur <= 1.2: p.append(f'{tag}: card dur {dur} must be 0.5–1.0')
            if not str(s.get('text', '')).strip(): p.append(f'{tag}: card needs text')
            continue
        # kind == 'shot'
        if not 0.2 <= dur <= 4.5: p.append(f'{tag}: dur {dur} must be 0.2–4.5')
        if s.get('set') not in set_ids: p.append(f'{tag}: set "{s.get("set")}" is not in sets')
        sc = s.get('cast')
        if not isinstance(sc, list): p.append(f'{tag}: cast must be a list'); sc = []
        for c in sc:
            if c not in cast_ids: p.append(f'{tag}: cast id "{c}" is not in cast')
        if s.get('size') not in SIZES: p.append(f'{tag}: size must be one of {"|".join(sorted(SIZES))}')
        if s.get('size') == 'INSERT': inserts += 1
        if s.get('angle') not in ANGLES: p.append(f'{tag}: angle must be one of {"|".join(sorted(ANGLES))}')
        cam = str(s.get('camera', '')).lower()
        if not any(c in cam for c in CAMERAS): p.append(f'{tag}: camera must name a move ({"|".join(CAMERAS)})')
        if not str(s.get('action', '')).strip(): p.append(f'{tag}: action is missing')
        if s.get('sfx') is not None and not isinstance(s.get('sfx'), list): p.append(f'{tag}: sfx must be a list')
        if start < 2.0 and s.get('sfx'): early_beat = True
        line = s.get('line')
        if line is None: continue
        if not isinstance(line, dict): p.append(f'{tag}: line must be an object or null'); continue
        if line.get('speaker') not in cast_ids: p.append(f'{tag}: line speaker "{line.get("speaker")}" is not in cast')
        w = words(line.get('text'))
        if not 1 <= len(w) <= 8: p.append(f'{tag}: line has {len(w)} words; need 1–8')
        if len(w) / max(dur, 0.01) > 5.0: p.append(f'{tag}: {len(w)} words in {dur}s is too fast to lip-sync (max 5 words/s); lengthen dur or shorten the line')
        cen = line.get('censor', [])
        if not isinstance(cen, list): p.append(f'{tag}: censor must be a list'); cen = []
        lw = {x.lower() for x in w}
        for c in cen:
            if str(c).lower() not in lw: p.append(f'{tag}: censor word "{c}" does not appear in the line')
        if cen: censored.append((start, {str(c).lower() for c in cen}, line.get('text', '')))

    total = round(total, 3)
    if not 32 <= total <= 45: p.append(f'total duration {total}s; need 32–45 s')
    if n and not 1.0 <= total / n <= 1.6: p.append(f'average shot {total / n:.2f}s; need 1.0–1.6 s')
    if shots and isinstance(shots[0], dict) and shots[0].get('kind') != 'shot': p.append('shot 1 must be a real shot (already mid-action)')
    if not early_beat: p.append('no slapstick/shock beat before 2 s: a shot starting before 2 s must carry sfx')
    if len(cards) != 1: p.append(f'{len(cards)} time-skip cards; need exactly 1')
    elif total and not 0.08 <= cards[0][0] / total <= 0.18:
        p.append(f'time-skip card starts at {cards[0][0] / total:.0%} of runtime; put it at about 10–15 %')
    if flashes < 1: p.append('need at least 1 white flash on the reveal')
    if inserts < 1: p.append('need at least one INSERT status shot (watch, chain, car, phone)')
    # callback: the act-1 insult (with its censored word) comes back word for word after the card
    if not censored: p.append('no censored callback line: put the rude word of the act-1 insult in censor')
    elif cards:
        card_t = cards[0][0]
        before = [c for c in censored if c[0] < card_t]
        after = [c for c in censored if c[0] > card_t]
        if not before or not after: p.append('the censored insult must appear before the card and come back after it as the callback')
        elif not any(norm(a[2]) == norm(b[2]) for a in before for b in after):
            p.append('the callback line must repeat the act-1 insult word for word')
    last = shots[-1] if isinstance(shots[-1], dict) else {}
    if last.get('kind') != 'shot' or not last.get('line'): p.append('the last shot must be a real shot with a line (ends mid-line)')
    elif not str(last['line'].get('text', '')).rstrip().endswith(('...', '…', '-', '—')):
        p.append('the last line must be cut off mid-line and end with "..."')
    return p


def norm(t):
    return ' '.join(w.lower() for w in words(t))


# ------------------------------------------------------------------ prompt
SYSTEM = """You write episodes for "Animated Auto Vids": 32–45 second vertical (9:16) Pixar-style 3D animated micro-dramas
(glossy, big expressive eyes, soft subsurface skin, shallow depth of field). Genres: viral relationship drama, glow-up,
revenge and karma stories. Every shot is later generated as a still + image-to-video clip with lip-synced dialogue,
so you are writing a SHOT LIST, not prose.

Return ONE JSON object only, exactly in this shape (no comments):
{"title": str (2–4 words), "hook": str (post caption first line, first person, <= 9 words),
 "cast": [{"id","name","sheet","voice"}...], "sets": [{"id","sheet","lighting"}...],
 "shots": [ {"n","kind":"shot","dur","set","cast":[ids, subject first],"size","angle","camera","action",
             "line": {"speaker","text","censor":[]} or null, "sfx":[...]},
            {"n","kind":"card","dur","text"}, {"n","kind":"flash","dur"} ],
 "music": {"mood": str, "gainDb": -18}}

HARD RULES (the episode is rejected if any fails):
- Total 32–45 s (aim 38–42). 22–34 shots (aim 28–33). Average shot 1.0–1.6 s. No shot longer than 4.5 s, none shorter than 0.2 s.
- size is one of ECU, CU, MCU, MS, FS, WS, INSERT. angle is one of eye, low, high, ots, pov.
  camera is one of: slow push-in, push-in, pull-out, track, whip, static, orbit, tilt.
- Every "set" and every cast id used in shots must exist in sets / cast. The cast entry with id "hero" is given to you:
  copy it EXACTLY (same id, name, sheet, voice). Invent 1–3 other ORIGINAL characters with full visual sheets
  (age, hair, skin, eye colour, outfit, accessories) and voice descriptions. 2–4 sets with a visual sheet and lighting.
- Shot 1 is ALREADY MID-ACTION (no setup). A slapstick or shock beat lands before 2.0 s (food in the face, a shove,
  a fall, a spray, a slap) and that shot carries an "sfx" entry.
- Exactly ONE time-skip card ("kind":"card", dur 0.5–0.8, text like "3 YEARS LATER...") placed at 10–15 % of the runtime
  (so after about 4–6 s of act 1).
- Dialogue only, no narrator. At most one line per shot, 1–8 words (best 2–6), max 5 words per second of shot dur.
  Lines sound natural spoken aloud; short, punchy, a bit savage.
- THE CALLBACK: the act-1 insult (said to the hero before the card) contains one rude word, listed in that line's
  "censor" (the word must appear in the text exactly). At the climax the hero says the SAME line WORD FOR WORD back,
  with the same censor list. Keep the rude word mild (idiot, loser, clown, trash, nobody, joke).
- STATUS INSERTS instead of exposition: after the card show the glow-up with INSERT shots (watch, chain, car keys, car,
  phone, shoes, card). At least one INSERT shot.
- At least one white flash ("kind":"flash", dur 0.15–0.2) right before the reveal / the callback close-up.
- THE TWIST ALLY: someone on the mocker's side (partner, boss, friend, parent) turns out to be on the hero's side.
- The LAST shot is a real shot whose line is cut off mid-sentence and ends with "..." so the video loops.
- Original stories only. Never use real people, real creators, influencers, celebrities, brands, logos or
  watermarks (say "unbadged supercar", not a brand). No on-screen text inside shots (signs, phone screens with words).

CRAFT (what makes it go viral):
- Hook in 1 s: the first frame is a charged moment already happening (a proposal, a slap, a shove, a firing).
- Cut every ~1.25 s. ECU faces for reactions, MCU for dialogue, one WS establishing shot per location, INSERTs for props.
- Slow push-ins on most shots; whips on slapstick. Open each shot on motion.
- Act 1 humiliation (0–5 s) -> card -> glow-up reveal -> the mocker grovels -> twist ally exposes them -> flash ->
  callback mic-drop -> a final petty karma beat -> cut-off last line.
- "action" describes what is visible and moving in that shot in one sentence (pose, expression, motion); never
  describe camera tricks or text. Keep the hero's outfit consistent with the hero sheet; show the glow-up with
  accessories (sunglasses, watch), vehicles, props and confidence.
- Reactions are big and readable: jaw drops, wide eyes, trembling lip, sweat bead, smug smirk.
"""


# Added to SYSTEM for the free backend: every shot is ONE still image (moved by the compositor) + a local TTS voice.
STILLS_RULES = """
THIS EPISODE IS MADE FROM STILL IMAGES (no video model, no lip-sync). Each shot is ONE frozen frame that the editor moves
with a camera move, and the line is spoken by a text-to-speech voice over it. So:
- "camera" is EXACTLY one of: push-in, pull-out, pan-left, pan-right, tilt-up, tilt-down, whip, shake, static.
  Mostly push-in; whip on cuts into slapstick; shake on impacts and shocks; pan/tilt to reveal (car, watch, outfit).
- "action" must be a STRONG, READABLE FROZEN POSE with a clear facial expression, caught at the peak of the moment
  (mid-slap with a splash frozen in the air, jaw dropped with wide eyes, smug smirk with raised eyebrow, kneeling with
  the ring box open). No "starts to", "turns and walks", or slow motion that only works on video.
- Every cast entry also gets "kokoroVoice": one voice id from this list that fits the character:
  young men am_michael, am_adam, am_puck, am_fenrir, am_eric, am_liam, am_echo, bm_daniel; women af_bella, af_sarah,
  af_nicole, af_heart, af_nova, af_jessica, af_sky; older men bm_george, am_onyx, bm_lewis, bm_fable; older women bf_emma,
  af_kore, bf_alice. Each character a different voice. The hero's kokoroVoice is given: copy it.
- Lines are read by TTS, so keep them short and plainly spelled (no "uhh", no stage directions, no ALL CAPS words).
"""


def build_user_prompt(ep_id, handle, hero, direction, avoid, premise, example):
    u = [f'Write episode {ep_id}.',
         'The recurring hero (copy exactly as the cast entry with id "hero"):\n' + json.dumps(hero, ensure_ascii=False),
         f'Story flavour: {direction.strip() or premise}']
    if avoid:
        u.append('Do NOT reuse these earlier stories / titles / set-ups:\n- ' + '\n- '.join(str(a) for a in avoid[-40:]))
    if example:
        u.append('A valid example episode, for the FORMAT ONLY (pacing, shot sizes, lengths). Write a completely '
                 'different story, characters and locations:\n' + json.dumps(example, ensure_ascii=False))
    return '\n\n'.join(u)


def finish(ep, ep_id, handle, hero):
    """Fill the fields the writer does not choose and force the hero entry to match the config verbatim."""
    ep['id'], ep['format'], ep['handle'] = ep_id, 'autovid', handle
    ep['fps'], ep['width'], ep['height'] = 30, 1080, 1920
    h = {k: hero[k] for k in ('name', 'sheet', 'voice', 'kokoroVoice') if k in hero}
    cast = [c for c in ep.get('cast') or [] if isinstance(c, dict)]
    found = False
    for c in cast:
        if c.get('id') == 'hero': c.update(h); found = True
    if not found: cast.insert(0, {'id': 'hero', **h})
    ep['cast'] = assign_voices(cast, hero.get('kokoroVoice'))
    for i, s in enumerate(ep.get('shots') or []):
        if isinstance(s, dict):
            s['n'] = i + 1
            if s.get('kind') == 'shot':
                s.setdefault('sfx', [])
                s.setdefault('line', None)
    ep.setdefault('music', {'mood': 'playful-drama', 'gainDb': -18})
    ep.setdefault('watermark', False)
    ep['cost'] = {'veoSeconds': 0, 'usd': 0}
    return ep


def write_episode(key, ep_id, handle, hero, direction='', avoid=[], rng=None, models=None, tries=3, backend='veo'):
    """Ask Gemini for an episode, validate it, and retry up to `tries` times with the problems fed back.
    backend "free" adds STILLS_RULES (frozen poses, still-friendly camera moves, Kokoro voices)."""
    system = SYSTEM + (STILLS_RULES if backend == 'free' else '')
    rng = rng or random.Random()
    if models is None:
        try: models = text_models(list_models(key))
        except Exception as e:
            say('model list failed', e); models = ['gemini-2.5-pro', 'gemini-2.5-flash']
    say('writer models:', ', '.join(models[:4]))
    example = None
    try:
        with open(EXAMPLE) as f: example = json.load(f)
    except Exception: pass
    avoid = list(avoid) + ([example['title']] if example else [])
    premise = rng.choice(PREMISES)
    contents = [{'role': 'user', 'parts': [{'text': build_user_prompt(ep_id, handle, hero, direction, avoid, premise, example)}]}]
    best, best_problems = None, None
    for attempt in range(tries):
        text, model = ask_text(key, models, system, contents, temp=0.95 if attempt == 0 else 0.6)
        try:
            ep = finish(parse_json(text), ep_id, handle, hero)
            problems = validate_episode(ep)
        except Exception as e:
            ep, problems = None, [f'answer was not valid JSON ({str(e)[:120]})']
        say(f'writer attempt {attempt + 1} ({model}): {len(problems)} problem(s)')
        if ep is not None and not problems:
            return ep
        if ep is not None and (best is None or len(problems) < len(best_problems)): best, best_problems = ep, problems
        contents = contents + [
            {'role': 'model', 'parts': [{'text': text[:60000]}]},
            {'role': 'user', 'parts': [{'text': 'That episode breaks these rules:\n- ' + '\n- '.join(problems[:40]) +
                                        '\nFix every one and return the whole corrected episode as JSON only.'}]}]
    raise ValueError(f'writer could not produce a valid episode after {tries} tries: ' + '; '.join((best_problems or [])[:10]))
