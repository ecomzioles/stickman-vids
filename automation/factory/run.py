#!/usr/bin/env python3
"""HUSHFLOOR daily factory. Runs on GitHub Actions every night, without Claude:
  1. asks the Supabase "factory" gateway (GitHub OIDC login, no stored secret) for the vault, the posting slots and
     the owner's free Gemini key;
  2. finds the free posting slots in the next few days and pairs them into two-part stories;
  3. Gemini writes each horror two-parter as JSON; the studio validator checks it and Gemini fixes what fails;
  4. Kokoro voices it (free, local), Remotion renders it, QA checks it;
  5. uploads post.mp4 + poster.jpg through signed URLs and schedules the vault entry, which the website posts.
Usage: python3 automation/factory/run.py [--dry] [--count N]   (--dry: write + validate stories only, no render/upload)
"""
import datetime, json, os, random, re, subprocess, sys, time, traceback, urllib.error, urllib.request
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
STUDIO = os.path.join(ROOT, 'studio')
sys.path.insert(0, os.path.join(ROOT, 'automation', 'batch'))
import lib  # noqa: E402  (episode builder shared with the hand-written batches)
lib.OUT = os.path.join(STUDIO, 'episodes') + '/'
import s9  # noqa: E402  (registers the horror scene kinds and gives two example stories)

FN = os.environ.get('FACTORY_URL', 'https://jlsiabmtwkjehvitfzjt.supabase.co/functions/v1/factory')
PUBLIC = 'https://jlsiabmtwkjehvitfzjt.supabase.co/storage/v1/object/public/videos/'
PREFIX = 'hf-u9Kq4mZ2vT7xR3pL/'
# Where new video files go. 'github' (default): assets on a GitHub release of this public repo, no size limit and free.
# 'supabase': the old 1 GB bucket (full in Nov 2026). Videos already in the bucket keep their Supabase links.
# 'local' on the box: masters stay in FACTORY_LIBRARY and move to Supabase only
# shortly before the slot. GitHub Actions (ephemeral) uploads straight to Supabase.
def storage_mode():
    s = os.environ.get('FACTORY_STORAGE', '').strip()
    if s:
        return s
    if os.environ.get('GITHUB_ACTIONS') == 'true':
        return 'supabase'
    return 'local'


STORAGE = storage_mode()
LIBRARY = os.environ.get('FACTORY_LIBRARY', '/workspace/hushfloor/library')
GH_REPO = os.environ.get('GITHUB_REPOSITORY', 'ecomzioles/stickman-vids')
MEDIA_TAG = 'vault-media'


def media_urls(eid):
    """(video url, poster url) for an episode's uploaded files."""
    if STORAGE == 'github':
        b = f'https://github.com/{GH_REPO}/releases/download/{MEDIA_TAG}/{eid}'
        return b + '.mp4', b + '.jpg'
    b = PUBLIC + PREFIX + eid
    return b + '/post.mp4', b + '/poster.jpg'
LON = ZoneInfo('Europe/London')
DRY = '--dry' in sys.argv
import guard
# Same clock as posting (settings.slotsLocal). The old 09:15/11:15/16:15 factory
# list disagreed with the calendar and is not used unless settings say so.
DEFAULTS = {'enabled': True, 'perDay': 6, 'slotsLocal': ['13:15', '18:15', '21:15'], 'aheadDays': 3}


def load_cfg(conf):
    """Posting slots win. factory.slotsLocal (the old 6-a-day list) is ignored."""
    fac = {k: v for k, v in (conf.get('factory') or {}).items() if v is not None and k != 'slotsLocal'}
    cfg = {**DEFAULTS, **fac}
    posted = conf.get('slotsLocal')
    cfg['slotsLocal'] = posted if isinstance(posted, list) and posted else list(DEFAULTS['slotsLocal'])
    if os.environ.get('FACTORY_BUFFER_DAYS', '').isdigit():
        cfg['aheadDays'] = max(int(cfg.get('aheadDays') or 3), int(os.environ['FACTORY_BUFFER_DAYS']))
    return cfg


def say(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


# ------------------------------------------------------------------ gateway
def oidc():
    u = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=hushfloor-factory'
    r = urllib.request.Request(u, headers={'Authorization': 'Bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
    return json.load(urllib.request.urlopen(r, timeout=30))['value']


def gw(action, **body):
    h = {'Content-Type': 'application/json'}
    if os.environ.get('FACTORY_KEY'): h['x-factory-key'] = os.environ['FACTORY_KEY']
    else: h['Authorization'] = 'Bearer ' + oidc()
    for i in range(4):
        try:
            r = urllib.request.Request(FN, data=json.dumps({'action': action, **body}).encode(), headers=h, method='POST')
            return json.load(urllib.request.urlopen(r, timeout=60))
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            if e.code < 500 or i == 3: raise RuntimeError(f'gateway {action}: HTTP {e.code} {msg}')
        except urllib.error.URLError as e:
            if i == 3: raise RuntimeError(f'gateway {action}: {e}')
        time.sleep(2 ** (i + 1))


FREE_MINUTES = 3000      # GitHub Pro: Actions minutes a month for private repositories
RESERVE_MINUTES = 150    # kept for Generate requests from the website


def month_minutes():
    """Actions minutes this repository used since the 1st (from run times; the Mac app build counts 10x). None if unknown."""
    tok, repo = os.environ.get('GH_TOKEN'), os.environ.get('GITHUB_REPOSITORY')
    if not tok or not repo: return None
    now = datetime.datetime.now(datetime.timezone.utc)
    used = 0
    try:
        for page in range(1, 5):
            r = urllib.request.Request(f'https://api.github.com/repos/{repo}/actions/runs?created=%3E%3D{now:%Y-%m}-01&per_page=100&page={page}',
                                       headers={'Authorization': f'Bearer {tok}', 'Accept': 'application/vnd.github+json'})
            runs = json.load(urllib.request.urlopen(r, timeout=30)).get('workflow_runs', [])
            for w in runs:
                if not w.get('run_started_at') or not w.get('updated_at'): continue
                if w.get('id') == int(os.environ.get('GITHUB_RUN_ID', '0') or 0): continue
                a = datetime.datetime.fromisoformat(w['run_started_at'].replace('Z', '+00:00'))
                b = datetime.datetime.fromisoformat(w['updated_at'].replace('Z', '+00:00')) if w.get('status') == 'completed' else now
                m = max(1, -(-int((b - a).total_seconds()) // 60))
                used += m * (10 if 'desktop' in str(w.get('path', '')) else 1)
            if len(runs) < 100: break
    except Exception as e:
        say('minutes check failed', e); return None
    return used


def budget_videos(want, per_video=31, even=True):
    """How many videos tonight fit the free minutes: what is left this month, shared over the days left (even number
    for the stickman two-parters; any number for standalone autovids)."""
    used = month_minutes()
    if used is None: return want, None
    now = datetime.datetime.now(datetime.timezone.utc)
    days_left = (datetime.date(now.year + (now.month == 12), now.month % 12 + 1, 1) - now.date()).days
    left = FREE_MINUTES - RESERVE_MINUTES - used
    fit = max(0, int(left / max(1, days_left) / per_video))
    return min(want, fit - fit % 2 if even else fit), used


def weekly_budget(want, per_video=31):
    """The weekly batch's share of the month's free minutes: what is left, spread over the weeks left."""
    used = month_minutes()
    if used is None: return want, None
    now = datetime.datetime.now(datetime.timezone.utc)
    days_left = (datetime.date(now.year + (now.month == 12), now.month % 12 + 1, 1) - now.date()).days
    left = FREE_MINUTES - RESERVE_MINUTES - used
    fit = max(0, int(left / max(1.0, days_left / 7) / per_video))
    return min(want, fit - fit % 2), used


def log(msg, level='info'):
    say(level.upper(), msg)
    if not DRY:
        try: gw('log', level=level, msg=msg)
        except Exception as e: say('log failed', e)


# ------------------------------------------------------------------ Gemini
GEM = 'https://generativelanguage.googleapis.com/v1beta'


def gem_req(key, path, body=None):
    r = urllib.request.Request(GEM + path, data=json.dumps(body).encode() if body is not None else None,
                               headers={'x-goog-api-key': key, 'Content-Type': 'application/json'}, method='POST' if body is not None else 'GET')
    return json.load(urllib.request.urlopen(r, timeout=180))


def gem_models(key, prefer=None):
    """Best text models the key can use: newest first, pro before flash, stable before preview."""
    names = []
    try:
        page = ''
        for _ in range(5):
            d = gem_req(key, '/models?pageSize=200' + (f'&pageToken={page}' if page else ''))
            names += [m['name'].split('/')[-1] for m in d.get('models', []) if 'generateContent' in m.get('supportedGenerationMethods', [])]
            page = d.get('nextPageToken')
            if not page: break
    except Exception as e:
        say('model list failed', e)
    ok = []
    for n in names:
        m = re.match(r'^gemini-(\d+(?:\.\d+)?)-(pro|flash)(?:-(preview|exp)[\w.-]*|-latest|-\d{3})?$', n)
        if not m or re.search(r'lite|tts|image|live|audio|embedding|thinking|computer', n): continue
        ok.append((-float(m.group(1)), 0 if m.group(2) == 'pro' else 1, 1 if m.group(3) else 0, n))
    ok.sort()
    out = [n for *_, n in ok]
    # flash-lite models have a much bigger free daily allowance: they are the fallback once the others run out for the day
    lite = sorted((n for n in names if re.match(r'^gemini-(\d+(?:\.\d+)?)-flash-lite(?:-preview[\w.-]*|-latest|-\d{3})?$', n)),
                  key=lambda n: (-float(re.match(r'^gemini-(\d+(?:\.\d+)?)', n).group(1)), 'preview' in n))
    out += [n for n in lite if n not in out]
    if prefer: out = [prefer] + [n for n in out if n != prefer]
    return out or ['gemini-2.5-flash']


class QuotaGone(RuntimeError):
    """Google's free daily allowance is used up for every model: stop writing until it resets (midnight Pacific)."""


class Writer:
    def __init__(self, key, prefer=None):
        self.key, self.models = key, gem_models(key, prefer)
        self.dead = set()
        say('gemini models:', ', '.join(self.models[:5]))

    def ask(self, system, contents, temp=0.95):
        """Try the model that last worked first; on a busy or failed model move to the next one straight away."""
        last = None
        body = {'systemInstruction': {'parts': [{'text': system}]}, 'contents': contents,
                'generationConfig': {'temperature': temp, 'responseMimeType': 'application/json', 'maxOutputTokens': 32768}}
        limited = False
        for rnd in range(7):
            order = ([self.good] if getattr(self, 'good', None) else []) + [m for m in self.models if m != getattr(self, 'good', None)]
            for m in order:
                if m in self.dead: continue
                try:
                    d = gem_req(self.key, f'/models/{m}:generateContent', body)
                    parts = d['candidates'][0]['content'].get('parts', [])
                    text = ''.join(p.get('text', '') for p in parts if not p.get('thought'))
                    if text.strip():
                        if m != getattr(self, 'good', None): say('gemini now using', m)
                        self.good = m
                        return text, m
                    last = f'{m}: empty answer ({d["candidates"][0].get("finishReason")})'
                except urllib.error.HTTPError as e:
                    msg = e.read().decode()[:300]; last = f'{m}: HTTP {e.code} {msg[:120]}'
                    if e.code in (400, 401, 403, 404) or (e.code == 429 and ('limit: 0' in msg or 'PerDay' in msg)):
                        self.dead.add(m)
                    elif e.code in (500, 502, 503, 504):
                        ntry = getattr(self, 'busy', {}).get(m, 0)
                        self.busy = getattr(self, 'busy', {})
                        self.busy[m] = ntry + 1
                        if ntry < 2:
                            time.sleep(5 * (ntry + 1))
                            continue
                    elif e.code == 429: limited = True
                except Exception as e:
                    last = f'{m}: {e}'
                say('gemini fallback:', last)
                if getattr(self, 'good', None) == m: self.good = None
            if all(m in self.dead for m in self.models): raise QuotaGone(f'every Gemini model is out of free requests for today ({last})')
            # a per-minute rate limit clears within a minute: wait it out instead of giving up
            time.sleep(65 if limited else 15 * (rnd + 1))
        raise RuntimeError(f'no Gemini model answered ({last})')


def ask_json(w, system, contents, temp):
    """Ask for JSON; if the answer does not parse, show the model the error once and take its corrected answer."""
    text, model = w.ask(system, contents, temp)
    try: return parse_json(text), model
    except Exception as e:
        say(f'  answer was not valid JSON ({str(e)[:80]}); asking for a corrected copy')
        fix = contents + [{'role': 'model', 'parts': [{'text': text[:60000]}]},
                          {'role': 'user', 'parts': [{'text': f'That was not valid JSON ({str(e)[:120]}). Return the same object again as valid JSON only: no comments, no trailing commas, every string closed.'}]}]
        text, model = w.ask(system, fix, 0.2)
        return parse_json(text), model


def parse_json(t):
    t = t.strip(); t = re.sub(r'^```(?:json)?\s*|```\s*$', '', t)
    try: return json.loads(t)
    except Exception: pass
    a, b = t.find('{'), t.rfind('}')
    return json.loads(t[a:b + 1])


# ------------------------------------------------------------------ the brief
def example_json(st):
    def conv(part):
        pat, scenes, pl = part
        out = []
        for kind, vo, clock, *rest in scenes:
            d = {'scene': kind, 'vo': vo, 'clock': clock}
            for r in rest:
                if r.get('nochar'): d['nochar'] = True
                else: d.update(r)
            out.append(d)
        return {'pattern': pat, 'scenes': out, 'poll': pl}
    return {'tag': st['tag'], 'unit': st['unit'], 'tease': st['tease'], 'reveal': st['reveal'], 'kit': st['kit'], 'parts': [conv(st['p1']), conv(st['p2'])]}


def read(p): return open(os.path.join(STUDIO, p)).read()


def system_prompt():
    ex = [example_json(s9.STORIES[i]) for i in (0, 1)]
    return f"""You are the head writer of HUSHFLOOR, an animated stickman horror channel (YouTube Shorts, Instagram Reels).
Every story is a TWO-PART horror short film, told to "you" in the second person, present tense, by a calm, low narrator.
You write it as JSON that a renderer turns into video. Write like a horror film director: a cast with names and faces,
three or four places, a threat that escalates through set pieces, sound doing the scares, and an ending you remember.

WHAT MAKES IT GOOD
- It must make sense. One clear threat with one clear logic, set up in Part 1 and paid off in Part 2. No random twists.
- Concrete, specific details (names, places, objects, times). Short, spoken sentences. Never purple prose.
- Part 1 builds dread to a hard choice and ends on it (the poll). Part 2 opens with "You <did the chosen option>." and
  follows that choice to a real payoff and one final image. The poll option Part 2 follows is your choice.
- Scary, not gory: suitable for 13+. No self-harm, no sexual content, no real people, no gore detail.
- The narrator never says sound words ("bang", "you hear a creak"); describe what happens and put the sound in "sfx".
- Original: never reuse a premise from the AVOID list you are given.

HARD RULES (a validator rejects the story otherwise)
- Each part: 8 to 12 scenes. Spoken words per part (all scene vo + poll vo) 90 to 150, so the film lands around 40 to 60 seconds. Each scene vo is 6 to 18 words.
- Never write a posting time. No "tonight at 18:15", no "6:15 PM", no "new story tomorrow". Part 1's teaser is "Follow for part two" plus what the viewer will find out. The same protagonist clothes and hair in both parts (kit.character).
- Part 1 scene 1: the first sentence is the hook, at most 9 words, stating the impossible fact (e.g. "Bed four has been
  empty for eleven years."); it must not start with Imagine/Hey/Hi/Hello/Welcome/You wake up/Let me/This is a story/
  Today/Have you ever/So/Okay/Picture this/Once upon. Scene 1 needs a second sentence that deepens the question.
  Part 2 scene 1 follows the same hook rule (its first sentence at most 9 words, e.g. "You pulled back the curtain.").
- clock is "h:mm", the time on screen (always night, AM): start between 1:00 and 2:30, never use 12:xx, and it never
  goes backwards. Part 2 starts at or after Part 1's last clock. At least 5 different clock values per part.
  Whenever the clock moves more than 2 minutes from the previous scene, add "clockReason" (why, e.g. "you wait an
  hour by the door") and make the narration say that time passed.
- Banned filler: "something is wrong/off", "you feel a chill", "a chill runs down", "you have a bad feeling",
  "out of nowhere", "it was so scary", "you are scared", "everything changes", "nothing will ever be the same",
  "the air feels cold/heavy", "the silence is deafening", "blood runs cold", "your heart pounds/races".
- A scene longer than about 24 words needs a visual change after its start: a character "poseTo"+"poseAt", an "fx" at a
  word anchor, or a phone bubble.
- Anchors ("at", "poseAt", "appearAt", "herAt", "shadowAt"...) are "start" or "w<k>": the k-th word of THAT scene's vo
  (1-based); k must not exceed the number of words in that vo.
- poll: "question" max 28 chars, like "OPEN OR HIDE?"; "vo" asks it and ends "X, or Y?"; a/b labels max 14 chars,
  UPPERCASE, icons only from ICONS, a.color "blue", b.color "orange".
- No rule cards, no "ruleChip", no "payoff", no "knock" (this is the horror format). Do not write "id" or "rehook".
- "kit" picks the look: grade (a LOOK name), captionAccent, captionEntrance, ruleCard (any), locationSet,
  transitionPack, character (the protagonist's look: hoodie|hair|tall), bed (background sound bed), sting (s1-s8).
  Use the SAME kit for both parts.
- Scene "params" must use only the params listed for that scene kind in SCENE_PARAMS (strict). Phone scenes use
  "phone" (thread bubbles, notification, photo params) exactly as in the examples.
- Characters: "chars" is a list (max 4). The protagonist has id "you" (no look). Other people have a short lowercase id,
  a "look" (child|elder|coat|dress|hair|hoodie|tall) and a face. The ghost/entity is id "her", look "pale", face "blank",
  usually with "appearAt" so she flickers in. Scenes of kinds {sorted(lib.CHAR_KINDS)} show "you" automatically unless
  you give "chars" or set "nochar": true. "x" is 0..1 across the frame.
- sfx cues only from SFX_CUE_NAMES, fx only from FX_NAMES, poses only from POSES, faces only from FACES.

OUTPUT: one JSON object, no commentary:
{{"tag": "THE BELL" (max 24 chars, UPPERCASE), "unit": "ST MARY'S" (place on the HUD, max 16 chars, UPPERCASE),
 "tease": "who rings the bell of St Mary's" (lowercase clause promising this story, used to advertise it the day before),
 "reveal": "who is behind the curtain at bed four" (lowercase clause: what Part 2 reveals; used in Part 1's teaser),
 "kit": {{...}}, "parts": [{{"pattern": "wrongDetail"|"constraint"|"countdown"|"inversion", "scenes": [...], "poll": {{...}}}}, {{...}}]}}

THE RENDERER'S CATALOG (src/schema/catalog.ts):
{read('src/schema/catalog.ts')}

THE EPISODE SCHEMA (src/schema/episode.ts; you only write the scene objects, poll and kit; the rest is filled in):
{read('src/schema/episode.ts')}

KIT POOLS (src/design/kit.ts) and LOOK names: {read('src/design/kit.ts').split('export type')[0][-1400:]}
LOOK_NAMES = midnight, crimson, sodium, ice, toxic, vhs, noir, dawn, storm, pine

TWO EXAMPLE STORIES THAT WORKED (match this quality, structure and JSON shape; do not copy their premises):
{json.dumps(ex[0], ensure_ascii=False)}

{json.dumps(ex[1], ensure_ascii=False)}
"""


STRUCTURES = [
    'a slow-burn haunting that escalates in three set pieces', 'told through a phone: texts, a voicemail and a photo that is wrong',
    'a 999 / emergency call that is not what it seems', 'a time loop: the same minute keeps repeating with one detail changed',
    'an unreliable narrator: the twist is about "you"', 'a creature hunt in the open: hide, run, be seen',
    'someone in the story is not who they say they are', 'a cursed object that changes hands', 'a job with strict instructions that start to break',
    'a home invasion by something that is not human', 'a missing person who keeps calling', 'a dare that goes wrong',
    'sleep paralysis: the figure in the corner moves closer each night', 'a countdown to a time something arrives',
    'a broadcast (radio / TV) speaking directly to you', 'a doppelganger: you see yourself somewhere you are not',
]
HOOK_STYLES = [
    'an impossible fact stated flatly ("Bed four has been empty for eleven years.")', 'a wrong number ("There are thirteen steps. There used to be twelve.")',
    'a message from someone who cannot send it ("My dead brother texted me at 2:14.")', 'a countdown ("At 3:07 it knocks for the last time.")',
    'a broken rule of daily life ("The night bus has never stopped here before.")', 'a confession ("I let her in. That was my mistake.")',
    'a sound at the wrong time ("The baby monitor laughed at one.")', 'a place that should not exist ("Our flat has a ninth room tonight.")',
]
IDEA_SEEDS = [
    'a petrol station kiosk at 3 AM', 'an ice rink after closing', 'a ski lift stuck at night', 'a sleeper train', 'a ferry in fog',
    'a 24-hour launderette', 'an old cinema projection booth', 'a farmhouse in a storm', 'a school residential trip', 'a lakeside cabin',
    'a hospital that closed years ago', 'a care home night shift', 'a radio station night show', 'a museum night guard', 'a night bus',
    'a multi-storey car park', 'a caravan park in winter', 'an underground station after the last train', 'a lighthouse', 'a corn maze',
    'a babysitting job', 'a sleepover dare', 'a camping trip', 'a power cut in a tower block', 'a motorway service station',
    'a church crypt', 'a frozen lake', 'a moving-day house', 'a storm drain', 'a fishing boat at night', 'a hotel night porter',
    'a grandparent\'s farmhouse', 'a scout hut', 'a recording studio', 'a ghost-tour that goes wrong', 'a supermarket night shift',
    'a hospital car park', 'a theme park after closing', 'a quarry swimming spot', 'a delivery driver\'s last drop', 'a village fete at night',

    'a night bus that keeps stopping at a stop that is not on the map', 'a lighthouse keeper\'s logbook', 'a snowed-in mountain cabin',
    'a care home on the night shift', 'a motorway service station at 3 AM', 'a lift that goes to a floor that does not exist',
    'a school residential trip', 'a ferry crossing in fog', 'a hotel night porter', 'a lake house with a dock', 'a farm in a storm',
    'an underground car park', 'a hospital that closed years ago', 'an old church with a crypt', 'a dog walker on a forest path',
    'a phone that keeps receiving texts from a dead number', 'a new flat with a locked room', 'a train sleeper carriage',
    'a power cut on a tower block', 'a night fishing trip', 'a babysitting job in a big old house', 'a sleepover dare',
    'a radio station night show', 'a museum night guard', 'a petrol station night shift', 'a road trip motel',
    'a grandparent\'s house in the countryside', 'a camping trip in the woods', 'a tall creature in a forest', 'a frozen lake',
]


def write_story(w, sysp, avoid, rng, problems_cb, direction='', recent=None, banned=None):
    recent = recent or {}
    banned = [b for b in (banned or []) if isinstance(b, str)][:40]
    ok = lambda x: not any(b.lower() in x.lower() for b in banned)
    pick = lambda pool, used: rng.choice([x for x in pool if x not in used and ok(x)] or [x for x in pool if ok(x)] or pool)
    seed = pick(IDEA_SEEDS, recent.get('seeds', []))
    structure = pick(STRUCTURES, recent.get('structures', []))
    hook = pick(HOOK_STYLES, recent.get('hooks', []))
    avoid_grades = recent.get('grades', [])[-3:]
    user = (f"Write one new two-part horror story.\n"
            f"- Setting to build it around: {seed}.\n"
            f"- Story shape: {structure}.\n"
            f"- Hook style for Part 1's first sentence: {hook}. Make it fresh, not a copy of the example.\n"
            f"- Do NOT use these kit grades (used by the last stories): {', '.join(avoid_grades) or 'none'}. Pick a bed and sting that fit the setting.\n"
            "- Other voices: when a character speaks, give them their own short scene (vo = only their words, max 12 words, no quote marks) with voice girl, woman, man, oldman, oldwoman, child or monster; the narrator tells the rest. Use 1-3 such lines per part, they make it feel alive.\n"
            "- Make it easy to follow: short simple sentences, one event per line, always clear who is where and what just happened; name the place early; no vague lines. Part 2 must make sense to someone who only half remembers Part 1.\n"
            "- Add life when it fits the story (most stories, not every scene): other people and named side characters, animals (extras dog, cat, crows), a crowd (crowd kind zombies, people, shadows or police, moving toward / across / still), vehicles (extras policeCar, ambulance, fireTruck, car) and coloured light (lights police, fire, alarm, neon); characters can look zombie, alien or police (chars[].look). Use them in wide scenes, never in face or phone scenes.\n"
            "- Picture what is said: every scene shows exactly the place, people and action its vo describes, at that moment (vo says the phone rings = a phone scene; vo says she is at the window = the window scene with her in it). Never a scene that does not match its words. Every sound the narrator mentions also gets a matching sfx cue anchored on that word (creak, knock, scream, whisper, drip, static, glassBreak, thump...), and the scary words get an fx on the same anchor (shake, flashRed, lightFlicker, glitch; zoomPunch only once per episode). Use the face scene for every strong reaction.\n"
            "- Make it look alive: every scene has at least one visible change after it starts (a character poseTo/poseAt, appearAt or vanishAt, "
            "an fx at a word anchor, a phone bubble), most scenes have 1-3 sfx cues, and the scary beats use glitch, lightFlicker, "
            "flashRed, shake or blackout. Use 3-5 different scene kinds and at least 2 named characters besides you.\n"
            f"AVOID these premises, titles and places (already made): {'; '.join(avoid[-80:])}.\n"
            + (f"NEVER use these themes, banned by the owner: {', '.join(banned)}.\n" if banned else '')
            + (f"The channel owner's direction (follow it, except it can never ask for more zooming or camera motion; camera moves are slow and small): {re.sub(r'(?i)(more )?zoom(ing)?( in( and out)?)?','calm camera',direction.strip())[:600]}\n" if direction.strip() else '')
            + "Return the JSON object only.")
    meta = {'seed': seed, 'structure': structure, 'hook': hook}
    contents = [{'role': 'user', 'parts': [{'text': user}]}]
    story, model = ask_json(w, sysp, contents, 0.95)
    # self-review: does it make sense and is it scary?
    contents += [{'role': 'model', 'parts': [{'text': json.dumps(story, ensure_ascii=False)}]},
                 {'role': 'user', 'parts': [{'text': 'Now act as a strict horror editor. Check: does every event follow the threat\'s one logic? '
                  'Does every scene show exactly what its vo describes (right place, right people, the action happening), with a sound cue for every sound it mentions? Does Part 2 open with the chosen poll option and pay off what Part 1 set up? Is any line vague, generic or confusing? '
                  'Is it actually scary, with a memorable last image? Are all hard rules met (word counts, hook, clocks, anchors, params)? '
                  'Fix everything you find and return the complete corrected JSON object only.'}]}]
    story, model = ask_json(w, sysp, contents, 0.6)
    for rnd in range(4):
        errs = problems_cb(story)
        if not errs: return story, model, meta
        say(f'  validator round {rnd + 1}: {len(errs)} problems; first: {errs[0][:160]}')
        contents += [{'role': 'model', 'parts': [{'text': json.dumps(story, ensure_ascii=False)}]},
                     {'role': 'user', 'parts': [{'text': 'The validator rejected it:\n- ' + '\n- '.join(errs[:30]) +
                      '\n(scenes[k] counts from 0 within that part.) Fix every problem (keep the story) and return the complete corrected JSON object only.'}]}]
        story, model = ask_json(w, sysp, contents, 0.4)
    errs = problems_cb(story)
    if errs: raise RuntimeError('story still invalid: ' + ' | '.join(errs[:4]))
    return story, model, meta


# ------------------------------------------------------------------ episodes
WORDS_M = {0: "o'clock", 15: 'fifteen', 30: 'thirty', 45: 'forty five'}


def spoken_when(a, b):
    # Never bake a slot time. The card says follow; the clock on the video would be wrong on TikTok.
    return 'On my profile, you find out'


def text_when(a, b):
    return 'on my profile'


POSE_TO = ['lookUp', 'coverMouth', 'hunch', 'reachForward', 'crouchHide', 'coverFace']
FX_FILL = ['vignettePulse', 'lightFlicker', 'glitch']


def add_motion(s, i):
    """Every scene moves: if the writer gave no visible change, add a pose change or a light effect partway in."""
    words = len(re.findall(r"[A-Za-z0-9']+", s.get('vo', '')))
    if words < 6 or s.get('scene') == 'black': return s
    mid = f"w{max(2, min(words - 1, words // 2))}"
    chars = s.get('chars') or []
    moving = any(c.get('poseTo') or c.get('appearAt') or c.get('vanishAt') for c in chars) or any((f.get('at') or 'start') != 'start' for f in s.get('fx') or [])
    if moving or (s.get('phone') or {}).get('thread'): return s
    you = next((c for c in chars if c.get('id') == 'you'), None)
    if you and not you.get('poseTo'):
        you['poseTo'] = POSE_TO[i % len(POSE_TO)]; you['poseAt'] = mid
    else:
        s.setdefault('fx', []).append({'name': FX_FILL[i % len(FX_FILL)], 'at': mid})
    return s


def clean_scene(s, i=0):
    s = add_motion({k: v for k, v in s.items() if k not in ('id', 'rehook', 'ruleChip', 'payoff', 'knock')}, i)
    kind, vo, clock = s.pop('scene', 'black'), s.pop('vo', ''), str(s.pop('clock', '1:00'))
    rest = []
    if s.pop('nochar', False): rest.append({'nochar': True})
    if s: rest.append(s)
    return (kind, vo, clock, *rest)


def build_eps(story, plan, night0):
    """plan = (slotA, slotB, slotNext, nextTease). Writes episodes/hf-NNN.json for both parts; returns ids."""
    a, b, c, nxt = plan
    ids = []
    for i, part in enumerate(story['parts'][:2]):
        night = night0 + i
        eid = f'hf-{night:03d}'
        nslot = b if i == 0 else c
        hh = nslot.hour % 12 or 12
        ser = {'tag': story['tag'][:28], 'night': night, 'unit': story['unit'][:16], 'nextTime': f"{hh}:{nslot.minute:02d} {'PM' if nslot.hour >= 12 else 'AM'}",
               'part': i + 1, 'arc': 'continues' if i == 0 else 'complete', 'format': 'horror', 'style': story['kit']['grade'], 'kit': story['kit']}
        reveal = str(story.get('reveal') or 'what happens next').rstrip('.')
        nxt_s = str(nxt).rstrip('.')
        teaser = f"Follow for part two. You find out {reveal}." if i == 0 else f"The next story is on my profile. You find out {nxt_s}."
        pl = part['poll']
        pl['a']['color'], pl['b']['color'] = 'blue', 'orange'
        lib.build(eid, ser, part.get('pattern', 'wrongDetail'), [clean_scene(dict(sc), k) for k, sc in enumerate(part['scenes'])], pl, teaser)
        ids.append(eid)
    return ids


def validate(eid):
    r = subprocess.run(['npx', 'tsx', 'scripts/build.ts', f'episodes/{eid}.json', '--validate-only'], cwd=STUDIO, capture_output=True, text=True, timeout=120)
    out = re.sub(r'\x1b\[[0-9;]*m', '', r.stdout + r.stderr)
    errs = [l.strip().replace(f'episodes/{eid}.json', 'episode') for l in out.splitlines()
            if 'episodes/' in l and not re.match(r'^\s*(WARN|OK)\b', l) and not l.startswith('→')]
    if r.returncode != 0 and not errs: errs = out.strip().splitlines()[-6:]
    return errs if r.returncode != 0 else []


def run(cmd, timeout, env=None):
    r = subprocess.run(cmd, cwd=STUDIO, capture_output=True, text=True, timeout=timeout, env={**os.environ, **(env or {})})
    return r.returncode, (r.stdout + r.stderr)


def produce(eid):
    """voice + render + post file. Returns None when publishable, else the reason.
    FACTORY_ENGINE=viz (the box default) is the 3D night film. remotion keeps the old path."""
    engine = os.environ.get('FACTORY_ENGINE', 'viz' if os.environ.get('GITHUB_ACTIONS') != 'true' else 'remotion')
    if engine == 'viz':
        try:
            import vizjob
            ep_path = os.path.join(STUDIO, 'episodes', f'{eid}.json')
            out_mp4 = os.path.join(LIBRARY, f'{eid}.mp4')
            os.makedirs(LIBRARY, exist_ok=True)
            vizjob.render_episode(eid, ep_path, out_mp4)
            return None
        except Exception as e:
            return 'viz render failed: ' + str(e)[:400]
    out = os.path.join(STUDIO, 'out', eid)
    rc, o = run(['npx', 'tsx', 'scripts/build.ts', f'episodes/{eid}.json'], 900)   # stops at the voice step (exit 10)
    rc, o = run(['python3', '-u', os.path.join(ROOT, 'automation/voice/kokoro_voice.py'), eid], 900)
    if not os.path.exists(os.path.join(out, 'voice', 'raw.mp3')) and 'voiced' not in o: return 'voice failed: ' + o[-300:]
    rc, o = run(['npx', 'tsx', 'scripts/build.ts', f'episodes/{eid}.json'], 3600)
    open(os.path.join(STUDIO, 'out', f'{eid}.build.log'), 'w').write(o)
    if rc != 0:
        # peak overshoot from the AAC encode: re-mux through a limiter and re-check (same fix as batch/render.sh)
        v, m = os.path.join(out, 'video.mp4'), os.path.join(out, 'master.wav')
        if os.path.exists(v) and os.path.exists(m):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', v, '-i', m, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af',
                            'alimiter=limit=0.82:attack=1:release=50:level=false,apad', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart',
                            os.path.join(out, 'final.mp4')], check=False)
            rc2, o2 = run(['npx', 'tsx', 'scripts/qa.ts', f'out/{eid}'], 600)
            if not re.search(r'^0 errors', o2, re.M): return 'QA failed: ' + ' '.join(l for l in o.splitlines() if 'QA' in l or 'ERR' in l)[-400:]
            mp = os.path.join(out, 'meta.json'); mt = json.load(open(mp)); mt['publishable'] = True; json.dump(mt, open(mp, 'w'), indent=1)
        else:
            return 'build failed: ' + o[-400:]
    rc, o = run(['npx', 'tsx', 'scripts/preview.ts', eid], 900, env={'POST_ONLY': '1'})
    if rc != 0 or not os.path.exists(os.path.join(out, 'post.mp4')): return 'post file failed: ' + o[-300:]
    rc, o = run(['npx', 'tsx', 'scripts/publish-prep.ts', f'episodes/{eid}.json'], 300)
    if rc != 0: return 'publish-prep failed: ' + o[-300:]
    return None


def upload(eid, slot=None):
    """Keep the master locally. Push to Supabase only inside the staging window, or immediately on an ephemeral runner."""
    src = os.path.join(STUDIO, 'out', eid, 'post.mp4')
    if os.path.exists(src):
        os.makedirs(LIBRARY, exist_ok=True)
        import shutil
        shutil.copy2(src, os.path.join(LIBRARY, f'{eid}.mp4'))
        poster = os.path.join(STUDIO, 'out', eid, 'poster.jpg')
        if os.path.exists(poster):
            shutil.copy2(poster, os.path.join(LIBRARY, f'{eid}.jpg'))
    if STORAGE == 'github':
        upload_github(eid)
        return True
    due = slot is None or (slot - datetime.datetime.now(LON)) <= datetime.timedelta(days=3)
    if STORAGE == 'supabase' or due:
        upload_supabase(eid)
        return True
    return False


def upload_supabase(eid):
    files = {f'{PREFIX}{eid}/post.mp4': ('post.mp4', 'video/mp4'), f'{PREFIX}{eid}/poster.jpg': ('poster.jpg', 'image/jpeg')}
    urls = gw('sign', paths=list(files))['urls']
    for p, (f, ct) in files.items():
        data = open(os.path.join(STUDIO, 'out', eid, f), 'rb').read()
        for i in range(4):
            try:
                r = urllib.request.Request(urls[p], data=data, headers={'Content-Type': ct, 'x-upsert': 'true'}, method='PUT')
                urllib.request.urlopen(r, timeout=300); break
            except Exception as e:
                if i == 3: raise RuntimeError(f'upload {f}: {e}')
                time.sleep(2 ** (i + 1))


def upload_github(eid):
    """post.mp4 -> <eid>.mp4 and poster.jpg -> <eid>.jpg on the 'vault-media' release (made once, never marked latest,
    so the Mac app's 'latest' download link is untouched). Parallel machines may race to create it; that is fine."""
    import shutil, tempfile
    gh = ['gh', '-R', GH_REPO]
    if subprocess.run(gh + ['release', 'view', MEDIA_TAG], capture_output=True).returncode != 0:
        subprocess.run(gh + ['release', 'create', MEDIA_TAG, '--title', 'Video files (factory)', '--latest=false',
                             '--notes', 'Video files the factory uploads for posting. Not an app release.'], capture_output=True)
    d = tempfile.mkdtemp()
    try:
        files = []
        for src, name in (('post.mp4', f'{eid}.mp4'), ('poster.jpg', f'{eid}.jpg')):
            dst = os.path.join(d, name); shutil.copyfile(os.path.join(STUDIO, 'out', eid, src), dst); files.append(dst)
        for i in range(4):
            r = subprocess.run(gh + ['release', 'upload', MEDIA_TAG, *files, '--clobber'], capture_output=True, text=True, timeout=900)
            if r.returncode == 0: return
            if i == 3: raise RuntimeError(f'github upload: {(r.stderr or r.stdout)[-300:]}')
            time.sleep(5 * 2 ** i)
    finally:
        shutil.rmtree(d, ignore_errors=True)


MACHINE_MINUTES = 240   # stop starting stories after this long (job limit 330 min, a story takes about 65)
WEEKLY_DEFAULT = 60   # videos in the weekly batch (even: every story has two parts)
STAGE_DAYS = 3     # videos due within this many days are copied from GitHub into the bucket the website posts from


def release_assets():
    r = subprocess.run(['gh', '-R', GH_REPO, 'release', 'view', MEDIA_TAG, '--json', 'assets', '--jq', '.assets[].name'],
                       capture_output=True, text=True, timeout=120)
    return set(r.stdout.split()) if r.returncode == 0 else set()


def stage_due():
    """The release is private, so the website cannot hand its files to Instagram. Every few hours this copies each
    scheduled video due within STAGE_DAYS from the release into the Supabase bucket, points the vault doc at the bucket
    copy and removes the release copy (so the release only holds videos not yet staged). The website then posts and
    deletes the bucket copy exactly as before, so the bucket only ever holds a few days of videos."""
    import shutil
    conf = gw('config')
    have = release_assets()
    now = int(time.time() * 1000)
    due = sorted((v for v in conf.get('vault', []) if v.get('status') == 'scheduled' and f"{v['id']}.mp4" in have
                  and int(v.get('slotAt') or 0) < now + STAGE_DAYS * 86_400_000), key=lambda v: v.get('slotAt') or 0)
    say(f'stage: {len(have) // 2} videos on GitHub, {len(due)} due within {STAGE_DAYS} days')
    done, errors = [], []
    for v in due:
        eid = v['id']; out = os.path.join(STUDIO, 'out', eid); os.makedirs(out, exist_ok=True)
        try:
            r = subprocess.run(['gh', '-R', GH_REPO, 'release', 'download', MEDIA_TAG, '-p', f'{eid}.mp4', '-p', f'{eid}.jpg',
                                '-D', out, '--clobber'], capture_output=True, text=True, timeout=600)
            if r.returncode != 0: raise RuntimeError(f'download: {(r.stderr or r.stdout)[-200:]}')
            shutil.move(os.path.join(out, f'{eid}.mp4'), os.path.join(out, 'post.mp4'))
            shutil.move(os.path.join(out, f'{eid}.jpg'), os.path.join(out, 'poster.jpg'))
            upload_supabase(eid)
            b = PUBLIC + PREFIX + eid
            gw('put', docs=[{'collection': 'vault', 'id': eid, 'data': {'finalUrl': b + '/post.mp4', 'previewUrl': b + '/post.mp4', 'posterUrl': b + '/poster.jpg'}}])
            for f in (f'{eid}.mp4', f'{eid}.jpg'):
                subprocess.run(['gh', '-R', GH_REPO, 'release', 'delete-asset', MEDIA_TAG, f, '-y'], capture_output=True, timeout=120)
            done.append(eid)
        except Exception as e:
            errors.append(f'{eid}: {str(e)[:200]}')
            log(f'stage {eid} failed: {str(e)[:200]}', 'error')
    if done: log(f'staged {len(done)} video(s) for posting: {", ".join(done)}')
    return 0   # problems are in the dashboard log; a red run only sends emails


def vault_doc(eid, story, part, slot, next_slot, is_last_known, staged=True):
    st = os.path.join(STUDIO, 'out', eid)
    p = json.load(open(os.path.join(st, 'publish.json'))); ep = json.load(open(os.path.join(STUDIO, 'episodes', f'{eid}.json')))
    when = text_when(slot, next_slot)
    line = f"Part 2 {when}." if part == 1 else (f"Next story {when}." if is_last_known else 'New story soon.')
    cap = p['instagram']['caption'].replace('\n\n#', f' {line}\n\n#', 1)
    y = p['youtube']
    desc = '\n'.join(l for l in y['description'].split('\n') if not l.startswith('Night ') and 'Follow so you' not in l and not l.startswith('New night every day'))
    desc = desc.replace('\n\n#', f"\n{line} Follow so you don't miss it.\n\n#", 1)
    video, poster = media_urls(eid) if staged else (None, None)
    tt = (p.get('tiktok') or {}).get('caption') or p['instagram']['caption']
    return {'status': 'scheduled', 'slotAt': int(slot.timestamp() * 1000), 'part': part, 'night': ep['series']['night'], 'style': ep['series']['style'],
            'title': ep['hook']['screen'].rstrip('.'), 'arcTag': story['tag'], 'teaser': ep['teaser']['vo'], 'creature': False, 'format': 'horror',
            'episodeId': eid, 'factory': True, 'factoryMeta': story.get('_meta'), 'createdAt': int(time.time() * 1000),
            'previewUrl': video, 'finalUrl': video, 'posterUrl': poster,
            'instagram': {'caption': cap, 'share_to_feed': True, 'thumbOffsetMs': p['instagram'].get('thumb_offset')},
            'tiktok': {'caption': tt},
            'platforms': {'tiktok': {'status': 'queued'}},
            'autopost': {'ttDone': False},
            **({} if staged else {'localFile': os.path.join(LIBRARY, f'{eid}.mp4'), 'staged': False, 'finalUrl': None}),
            'youtubeMeta': {'title': y['title'], 'description': desc, 'tags': y['tags'], 'categoryId': y['categoryId']},
            'seedComment': f"{ep['poll']['a']['label']} or {ep['poll']['b']['label']}? Pick one below. {line}"}


# ------------------------------------------------------------------ plan
def free_slots(cfg, vault, now):
    taken = [v['slotAt'] for v in vault if v.get('slotAt') and v.get('status') not in ('deleted', 'failed')]
    out = []
    day = now.astimezone(LON).date()
    for d in range(cfg['aheadDays'] + 1):
        dd = day + datetime.timedelta(days=d)
        for hm in cfg['slotsLocal']:
            h, m = map(int, hm.split(':'))
            t = datetime.datetime(dd.year, dd.month, dd.day, h, m, tzinfo=LON)
            ms = t.timestamp() * 1000
            if t <= now + datetime.timedelta(hours=3): continue
            if any(abs(ms - x) < 45 * 60_000 for x in taken): continue
            out.append(t)
    return out


def next_slot_after(cfg, t):
    for d in range(0, 3):
        dd = t.date() + datetime.timedelta(days=d)
        for hm in cfg['slotsLocal']:
            h, m = map(int, hm.split(':'))
            c = datetime.datetime(dd.year, dd.month, dd.day, h, m, tzinfo=LON)
            if c > t: return c
    return t + datetime.timedelta(days=1)


def render_test(eid):
    """Voice + render one committed episode on this machine and report the minutes (nothing is uploaded)."""
    t = time.time(); why = produce(eid)
    mins = round((time.time() - t) / 60, 1)
    say(f'RENDER TEST {eid}: {"ok" if not why else why} in {mins} min on {os.cpu_count()} cores')
    return 0 if not why else 1


# ------------------------------------------------------------------ animated auto vids (contentMode "autovid")
# The engine (automation/autovid/make.py) writes studio/autovids/<id>/episode.json + refs + Veo clips; the compositor
# (studio/scripts/autovid-render.ts) turns that into out/<id>.mp4. This file only drives them, uploads the result and
# writes the vault entry. One standalone video per posting slot (no two-parters). Nothing here runs while the
# dashboard's Content switch (settings/main.factory.contentMode) is "stickman".
AUTOVIDS = os.path.join(STUDIO, 'autovids')
AUTOVID_MAKE = os.path.join(ROOT, 'automation', 'autovid', 'make.py')
AUTOVID_MAX_USD = 25          # default per-run spend cap (Veo); dashboard field factory.autovidMaxUsd overrides it
AUTOVID_MIN_USD = 15          # do not start another video once less than this is left of the cap (low end of a Veo episode)
AUTOVID_MINUTES = 45          # rough Actions minutes per autovid (writing, Veo waits, render), for the free-minutes budget
AUTOVID_FREE_MINUTES = 10     # the same for the free backend (Pollinations stills + Kokoro voices, no Veo)
AUTOVID_CONFIG = os.path.join(ROOT, 'automation', 'autovid', 'config.json')
AUTOVID_POST_MB = 15          # re-encode the post file above this size (the 1 GB bucket holds the whole queue)
AUTOVID_TAGS = ['#animation', '#storytime', '#3danimation', '#animatedstory', '#drama', '#story', '#fyp']


def content_mode(cfg):
    m = str((cfg or {}).get('contentMode') or 'stickman').strip().lower()
    return m if m in ('stickman', 'autovid') else 'stickman'


def autovid_backend(cfg):
    """'free' ($0: stills + Kokoro) or 'veo' (paid clips): dashboard field factory.autovidBackend, else the engine's
    config.json "backend", else free."""
    b = str((cfg or {}).get('autovidBackend') or '').strip().lower()
    if not b:
        try: b = str(json.load(open(AUTOVID_CONFIG)).get('backend') or '').strip().lower()
        except Exception: b = ''
    return b if b in ('free', 'veo') else 'free'


def autovid_test_requested():
    return '--autovid-test' in sys.argv or os.environ.get('FACTORY_AUTOVID_TEST', '').strip().lower() in ('1', 'yes', 'true')


def autovid_cap(cfg):
    try: return max(0.0, float((cfg or {}).get('autovidMaxUsd') or AUTOVID_MAX_USD))
    except (TypeError, ValueError): return float(AUTOVID_MAX_USD)


def next_autovid_number(vault):
    """av-NNN continues from the highest number in the vault and on this machine."""
    nums = [int(m.group(1)) for v in vault for m in [re.match(r'^av-(\d{3,})$', str(v.get('id', '')))] if m]
    if os.path.isdir(AUTOVIDS):
        nums += [int(m.group(1)) for d in os.listdir(AUTOVIDS) for m in [re.match(r'^av-(\d{3,})$', d)] if m]
    return max(nums + [0]) + 1


def make_help():
    try: return subprocess.run([sys.executable, AUTOVID_MAKE, '--help'], cwd=ROOT, capture_output=True, text=True, timeout=60).stdout
    except Exception: return ''


NOISE = re.compile(r'GetPciBusId|discovery\.cc|onnxruntime|DeprecationWarning|^\s*$|^\s*warnings\.warn')


def useful_tail(text, n=600):
    """The end of a tool's output without library noise (onnxruntime's GPU probe lines hid the real error)."""
    lines = [l for l in text.splitlines() if not NOISE.search(l)]
    hits = [l for l in lines if re.search(r'error|fail|traceback|exception|refused|denied|http \d{3}', l, re.I)]
    pick = (hits[-4:] if hits else []) + lines[-4:]
    seen, out = set(), []
    for l in pick:
        if l not in seen: seen.add(l); out.append(l.strip())
    return ' | '.join(out)[-n:]


def make_autovid(aid, key, max_usd, direction='', handle=''):
    """Engine + compositor for one episode. Returns (episode dict, mp4 path)."""
    env = {**os.environ, 'GEMINI_API_KEY': key, 'AUTOVID_MAX_USD': f'{max_usd:.2f}'}
    if handle: env['AUTOVID_HANDLE'] = handle
    cmd = [sys.executable, '-u', AUTOVID_MAKE, '--id', aid]
    helptext = make_help()
    if direction.strip(): cmd += ['--direction', direction.strip()[:600]]
    if '--max-usd' in helptext: cmd += ['--max-usd', f'{max_usd:.2f}']   # the cap always goes in the env too
    os.makedirs(os.path.join(STUDIO, 'out'), exist_ok=True)
    say(f'autovid {aid}: engine (cap ${max_usd:.2f})')
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=200 * 60, env=env)
    open(os.path.join(STUDIO, 'out', f'{aid}.make.log'), 'w').write(r.stdout + r.stderr)
    ep_path = os.path.join(AUTOVIDS, aid, 'episode.json')
    ep = json.load(open(ep_path)) if os.path.exists(ep_path) else None
    if r.returncode != 0 or not ep:
        raise RuntimeError(f'engine failed (exit {r.returncode}): {useful_tail(r.stdout + chr(10) + r.stderr)}', ep)
    say(f'autovid {aid}: compositor')
    rel = f'autovids/{aid}/out/{aid}.mp4'
    rc, o = run(['npx', 'tsx', 'scripts/autovid-render.ts', f'autovids/{aid}', '--out', rel], 3600)
    if rc != 0:   # the headless browser sometimes times out while starting; one retry clears it
        say(f'autovid {aid}: render failed once ({useful_tail(o, 200)}); retrying with 2 threads')
        time.sleep(20)
        rc, o = run(['npx', 'tsx', 'scripts/autovid-render.ts', f'autovids/{aid}', '--out', rel, '--concurrency', '2'], 3600)
    open(os.path.join(STUDIO, 'out', f'{aid}.render.log'), 'w').write(o)
    mp4 = os.path.join(STUDIO, rel)
    if rc != 0 or not os.path.exists(mp4): raise RuntimeError(f'render failed (exit {rc}): {o[-300:]}', ep)
    return ep, mp4


def autovid_cost(ep):
    try: return round(float(((ep or {}).get('cost') or {}).get('usd') or 0), 2)
    except (TypeError, ValueError): return 0.0


def probe_seconds(path):
    try:
        r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True, timeout=60)
        return round(float(r.stdout.strip()), 1)
    except Exception: return None


def autovid_post_files(aid, mp4):
    """studio/out/<id>/post.mp4 (small enough for the bucket) + poster.jpg, the same files upload() sends for stickman."""
    out = os.path.join(STUDIO, 'out', aid); os.makedirs(out, exist_ok=True)
    post, poster = os.path.join(out, 'post.mp4'), os.path.join(out, 'poster.jpg')
    if os.path.getsize(mp4) > AUTOVID_POST_MB * 1024 * 1024:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mp4, '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-maxrate', '2.6M', '-bufsize', '5M',
                        '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', post], check=True, timeout=1800)
    else:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mp4, '-c', 'copy', '-movflags', '+faststart', post], check=True, timeout=600)
    # the cover: a frame just after the hook, once the watermark is up
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '2.5', '-i', post, '-frames:v', '1', '-q:v', '3', poster], check=True, timeout=120)
    return post, poster


def autovid_vault_doc(aid, ep, status, slot=None, direction='', test=False):
    title = str(ep.get('title') or aid).strip()[:80]
    hook = str(ep.get('hook') or title).strip()[:150]
    tags = ' '.join(AUTOVID_TAGS)
    video, poster = media_urls(aid)
    usd = autovid_cost(ep)
    doc = {'status': status, 'format': 'autovid', 'title': title, 'hook': hook, 'episodeId': aid, 'factory': True,
           'factoryMeta': {'kind': 'autovid', 'direction': direction[:300] or None, 'costUsd': usd},
           'cost': {'usd': usd, 'veoSeconds': ((ep.get('cost') or {}).get('veoSeconds'))},
           'runtimeSec': probe_seconds(os.path.join(STUDIO, 'out', aid, 'post.mp4')), 'createdAt': int(time.time() * 1000),
           'previewUrl': video, 'finalUrl': video, 'posterUrl': poster,
           'instagram': {'caption': f'{hook}\n\n{title}\n\n{tags} #reels #explore', 'share_to_feed': True, 'thumbOffsetMs': 2500},
           'youtubeMeta': {'title': (hook if len(hook) <= 88 else title[:88]) + ' #shorts', 'description': f'{hook}\n\n{title}. An original animated short.\n\n{tags} #shorts',
                           'tags': ['animation', 'animated story', 'storytime', '3d animation', 'shorts'], 'categoryId': '1'},
           'seedComment': 'Would you have done the same? Tell us below.'}
    if slot is not None: doc['slotAt'] = int(slot.timestamp() * 1000)
    if test: doc.update(review=True, test=True, hold=True)   # never posts: no slot, status "review", held
    return doc


def autovid_test():
    """FACTORY_AUTOVID_TEST=1 / --autovid-test: make ONE autovid end to end and keep it for review. Nothing is scheduled or
    posted: the vault entry has status "review" and no slot, so the website's poster never picks it up. The mp4 is also
    copied to studio/out/autovid-test/ for the workflow's `autovid-test` artifact."""
    t0 = time.time()
    try: conf = gw('config')
    except Exception as e: say('gateway not reachable, the test is kept locally only:', e); conf = {}
    cfg = load_cfg(conf)
    key = conf.get('gemini') or os.environ.get('GEMINI_API_KEY')
    if not key: say('AUTOVID TEST: no Gemini key'); return 1
    aid = os.environ.get('AUTOVID_ID') or f'av-{next_autovid_number(conf.get("vault", [])):03d}'
    direction = os.environ.get('FACTORY_PROMPT', '').strip()[:600] or str(cfg.get('autovidDirection') or '')
    os.environ['AUTOVID_BACKEND'] = autovid_backend(cfg)      # make.py reads it
    say(f'AUTOVID TEST {aid} (content switch is "{content_mode(cfg)}", backend {os.environ["AUTOVID_BACKEND"]}; this test never posts)')
    try:
        ep, mp4 = make_autovid(aid, key, autovid_cap(cfg), direction, str(cfg.get('autovidHandle') or ''))
    except Exception as e:
        msg = str(e.args[0] if isinstance(e, RuntimeError) and e.args else e)[:300]
        say('AUTOVID TEST failed:', msg)
        if conf: log(f'autovid test {aid} failed: {msg}', 'error')
        return 1
    keep = os.path.join(STUDIO, 'out', 'autovid-test'); os.makedirs(keep, exist_ok=True)
    subprocess.run(['cp', mp4, os.path.join(keep, f'{aid}.mp4')], check=False)
    subprocess.run(['cp', os.path.join(AUTOVIDS, aid, 'episode.json'), os.path.join(keep, f'{aid}.episode.json')], check=False)
    mins, usd = round((time.time() - t0) / 60, 1), autovid_cost(ep)
    if conf and not DRY:
        try:
            autovid_post_files(aid, mp4); upload(aid)
            gw('put', docs=[{'collection': 'vault', 'id': aid, 'data': autovid_vault_doc(aid, ep, 'review', None, direction, test=True)}])
            log(f'autovid test {aid} ready for review on the Watch page ("{ep.get("title")}", ${usd:.2f}, {mins} min); it will not post')
        except Exception as e:
            say('AUTOVID TEST: upload for the dashboard failed (the artifact still has it):', e)
    say(f'AUTOVID TEST {aid}: ok in {mins} min, ${usd:.2f}')
    return 0


def autovid_main(conf, cfg, key, t0):
    """contentMode "autovid": one standalone autovid per free slot, through the same upload + vault path as stickman."""
    vault = conf.get('vault', [])
    now = datetime.datetime.now(LON)
    req = re.sub(r'[^A-Za-z0-9_-]', '', os.environ.get('FACTORY_REQUEST', ''))[:40]
    prompt = os.environ.get('FACTORY_PROMPT', '').strip()[:600]
    chars = os.environ.get('FACTORY_CHARACTERS', '').strip()[:300]
    custom = bool(prompt)
    def stage(st, **extra):
        if req and not DRY:
            try: gw('put', docs=[{'collection': 'requests', 'id': req, 'data': {'stage': st, **extra}}])
            except Exception as e: say('stage write failed', e)
    want = int(next((a.split('=')[1] for a in sys.argv if a.startswith('--count=')), cfg['perDay']))
    if os.environ.get('GITHUB_ACTIONS') == 'true' and '--count=' in ' '.join(sys.argv) and '--weekly' not in sys.argv:
        # a hand-started batch may use what is left of the month's free minutes, never more (no paid minutes, no failed runs)
        used = month_minutes()
        if used is not None:
            fit = max(0, int((FREE_MINUTES - RESERVE_MINUTES - used) / 31)); fit -= fit % 2
            if fit < want: log(f'batch: only {fit} of {want} videos fit in this month\'s free GitHub minutes ({used} used)', 'warn'); want = fit
            if want <= 0: health(True, [], ['batch skipped: no free GitHub minutes left this month']); return 0
    if '--count=' in ' '.join(sys.argv): cfg['aheadDays'] = max(cfg['aheadDays'], -(-want // len(cfg['slotsLocal'])) + 2)
    cfg['aheadDays'] = guard.clamp_ahead(cfg['aheadDays'])
    backend = autovid_backend(cfg)
    os.environ['AUTOVID_BACKEND'] = backend      # make.py reads it
    free = free_slots(cfg, vault, now)
    n = min(want, len(free), guard.allowed_new_videos(vault, want, cap=guard.cap_for(STORAGE)))
    if not custom and '--count=' not in ' '.join(sys.argv):
        allowed, used = budget_videos(want, AUTOVID_FREE_MINUTES if backend == 'free' else AUTOVID_MINUTES, even=False)
        if used is not None:
            say(f'render budget: {used} of {FREE_MINUTES} min used this month; tonight fits {allowed} autovids of {want}')
            n = min(n, allowed)
    if custom:
        free, n = [now], 1   # a Generate request: one autovid from the owner's idea, posted the moment it is ready
        stage('writing', status='running')
    if n <= 0:
        log(f'autovid: nothing to make (free slots {len(free)}, queue {guard.queued_videos(vault)})'); health(True, [], []); return 0
    shard, shards = int(os.environ.get('SHARD', '0') or 0), max(1, int(os.environ.get('SHARDS', '1') or 1))
    mine = list(range(n)) if custom else [g for g in range(n) if g % shards == shard]
    base = next_autovid_number(vault)
    cap = autovid_cap(cfg)
    if shards > 1 and not custom: cap = cap / shards   # the cap is for the whole run, shared by its machines
    say(f'autovid mode ({backend}): {len(free)} free slots; making {len(mine)} of {n}' + (f' (cap ${cap:.2f})' if backend == 'veo' else ' ($0)'))
    direction = (f"Write THIS story, it is the owner's own idea: {prompt}" + (f" Use these characters: {chars}." if chars else '')) if custom else str(cfg.get('autovidDirection') or '')
    if DRY:
        say('dry run: would make', [f'av-{base + g:03d} for {free[g]:%a %d %b %H:%M}' for g in mine]); return 0
    made, errors, spent = [], [], 0.0
    for g in mine:
        aid, slot = f'av-{base + g:03d}', free[g]
        left = cap - spent
        if backend == 'veo' and left < AUTOVID_MIN_USD:     # the free backend costs nothing, so no cap
            log(f'autovid: stopping, ${spent:.2f} of the ${cap:.2f} cap is spent', 'warn'); break
        try:
            say(f'producing {aid} for {slot:%a %d %b %H:%M}')
            if custom: stage('rendering', vaultId=aid)
            try: ep, mp4 = make_autovid(aid, key, left, direction, str(cfg.get('autovidHandle') or ''))
            except RuntimeError as e:
                if len(e.args) > 1 and e.args[1]: spent += autovid_cost(e.args[1])
                raise RuntimeError(e.args[0])
            spent += autovid_cost(ep)
            autovid_post_files(aid, mp4)
            upload(aid)
            doc = autovid_vault_doc(aid, ep, 'scheduled', slot, direction)
            if custom:
                ms = int(time.time() * 1000)
                doc.update(slotAt=ms - 1000, postNowAt=ms, requestId=req)
            gw('put', docs=[{'collection': 'vault', 'id': aid, 'data': doc}])
            if custom: stage('posting', vaultId=aid)
            made.append(aid); log(f'{aid} ready (autovid "{doc["title"]}", ${autovid_cost(ep):.2f}), posts {slot:%a %d %b %H:%M}')
        except Exception as e:
            errors.append(f'{aid}: {str(e)[:300]}'); log(f'{aid} failed: {str(e)[:300]}', 'error')
    if custom: stage('done' if made else 'failed', status='done' if made else 'failed', vaultId=made[0] if made else None, error=errors[0][:200] if errors and not made else None, doneAt=int(time.time() * 1000))
    else: health(not errors, made, errors, round((time.time() - t0) / 60))
    say('done', made, errors, f'spent ${spent:.2f}')
    return 0 if made else 1


def main():
    t0 = time.time()
    test = next((a.split('=')[1] for a in sys.argv if a.startswith('--test=')), None)
    if test: return render_test(test)
    if autovid_test_requested(): return autovid_test()
    if '--stage' in sys.argv: return stage_due()
    conf = gw('config')
    cfg = load_cfg(conf)
    if '--weekly' in sys.argv:
        # the weekly batch: settings factory.weekly {enabled, count}, edited on the dashboard
        wk = cfg.get('weekly') or {}
        if wk.get('enabled') is False: log('weekly batch is off on the dashboard; nothing to do'); return 0
        n = max(2, min(120, int(wk.get('count') or WEEKLY_DEFAULT)))
        n -= n % 2
        allowed, used = weekly_budget(n)
        if used is not None and allowed < n:
            log(f'weekly batch: only {allowed} of {n} videos fit in this month\'s free GitHub minutes ({used} used)', 'warn')
            n = allowed - allowed % 2
            if n <= 0: health(True, [], ['weekly batch skipped: no free GitHub minutes left this month']); return 0
        sys.argv += [f'--count={n}', '--force']
        say(f'weekly batch: {n} videos')
    if not cfg.get('enabled', True) and '--force' not in sys.argv and not os.environ.get('FACTORY_PROMPT'):
        log('turned off on the dashboard; nothing to do'); return 0
    key = conf.get('gemini') or os.environ.get('GEMINI_API_KEY')
    if not key:
        log('no Gemini key yet (add it on the dashboard Posting page)', 'warn'); health(False, [], ['no Gemini key']); return 1
    # the owner's content switch: "stickman" (default) keeps everything below exactly as it was
    if content_mode(cfg) == 'autovid': return autovid_main(conf, cfg, key, t0)
    vault = conf.get('vault', [])
    now = datetime.datetime.now(LON)
    want = int(next((a.split('=')[1] for a in sys.argv if a.startswith('--count=')), cfg['perDay']))
    if os.environ.get('GITHUB_ACTIONS') == 'true' and '--count=' in ' '.join(sys.argv) and '--weekly' not in sys.argv:
        # a hand-started batch may use what is left of the month's free minutes, never more (no paid minutes, no failed runs)
        used = month_minutes()
        if used is not None:
            fit = max(0, int((FREE_MINUTES - RESERVE_MINUTES - used) / 31)); fit -= fit % 2
            if fit < want: log(f'batch: only {fit} of {want} videos fit in this month\'s free GitHub minutes ({used} used)', 'warn'); want = fit
            if want <= 0: health(True, [], ['batch skipped: no free GitHub minutes left this month']); return 0
    # a big batch looks further ahead so every video gets its own posting slot
    if '--count=' in ' '.join(sys.argv): cfg['aheadDays'] = max(cfg['aheadDays'], -(-want // len(cfg['slotsLocal'])) + 2)
    cfg['aheadDays'] = guard.clamp_ahead(cfg['aheadDays'])
    free = free_slots(cfg, vault, now)
    stories_n = min(want // 2, len(free) // 2)
    stories_n = min(stories_n, guard.allowed_new_videos(vault, stories_n * 2, cap=guard.cap_for(STORAGE)) // 2)
    if stories_n <= 0 and '--force' not in sys.argv: log('storage guard: queue is full (' + str(guard.queued_videos(vault)) + ' scheduled); not making more until it drains', 'warn')
    if not os.environ.get('FACTORY_PROMPT') and '--count=' not in ' '.join(sys.argv):
        allowed, used = budget_videos(want)
        if used is not None:
            say(f'render budget: {used} of {FREE_MINUTES} min used this month; tonight fits {allowed} of {want}')
            if allowed < want: log(f'factory: free GitHub minutes are running low ({used} used), making {allowed} tonight instead of {want}', 'warn')
            stories_n = min(stories_n, allowed // 2)
    # a Generate request from the dashboard: one story from the owner's own prompt, Part 1 posts the moment it is ready
    req = re.sub(r'[^A-Za-z0-9_-]', '', os.environ.get('FACTORY_REQUEST', ''))[:40]
    prompt = os.environ.get('FACTORY_PROMPT', '').strip()[:600]
    chars = os.environ.get('FACTORY_CHARACTERS', '').strip()[:300]
    look = os.environ.get('FACTORY_LOOK', '').strip()
    custom = bool(prompt)
    def stage(st, **extra):
        if req and not DRY:
            try: gw('put', docs=[{'collection': 'requests', 'id': req, 'data': {'stage': st, **extra}}])
            except Exception as e: say('stage write failed', e)
    if custom:
        later = [t for t in free if t > now + datetime.timedelta(minutes=70)]
        b = later[0] if later else next_slot_after(cfg, now + datetime.timedelta(hours=2))
        free = [now, b] + [t for t in later[1:]]
        stories_n = 1
        cfg['direction'] = (f"Write THIS story, it is the owner's own idea: {prompt}" + (f" Use these characters: {chars}." if chars else '')
                            + " Keep their idea, names and characters; you choose everything else.")
        stage('writing', status='running')
    if stories_n <= 0:
        log(f'queue is full for the next {cfg["aheadDays"]} days; nothing to make'); health(True, [], []); return 0
    say(f'{len(free)} free slots; making {stories_n} stories ({stories_n * 2} videos)')
    nights = [int(v['night']) for v in vault if isinstance(v.get('night'), (int, float))]
    ids_used = {v['id'] for v in vault}
    night = max(nights + [101]) + 1
    # parallel batch: machine SHARD of SHARDS makes stories SHARD, SHARD+SHARDS, ... (own slots and episode numbers)
    shard, shards = int(os.environ.get('SHARD', '0') or 0), max(1, int(os.environ.get('SHARDS', '1') or 1))
    mine = [g for g in range(stories_n) if g % shards == shard] if not custom else list(range(stories_n))
    if shards > 1: say(f'shard {shard + 1} of {shards}: stories {[g + 1 for g in mine]} of {stories_n}')
    stories_n = len(mine)
    while f'hf-{night:03d}' in ids_used or f'hf-{night + 1:03d}' in ids_used: night += 1

    avoid = sorted({str(v.get('arcTag')) for v in vault if v.get('arcTag')} | {str(v.get('title')) for v in vault if v.get('title') and v.get('part') == 1})
    rng = random.Random(int(time.time()))
    recent = {'seeds': [], 'structures': [], 'hooks': [], 'grades': []}
    for v in sorted([v for v in vault if v.get('factoryMeta') and v.get('part') == 1], key=lambda v: v.get('slotAt') or 0)[-12:]:
        m = v['factoryMeta']
        for k, f in (('seeds', 'seed'), ('structures', 'structure'), ('hooks', 'hook'), ('grades', 'grade')):
            if m.get(f): recent[k].append(m[f])
    # parallel batch machines start writing a minute and a half apart, so they do not hit Gemini's per-minute limit together
    if shards > 1 and shard: say(f'waiting {shard * 90}s so the machines do not all ask Gemini at once'); time.sleep(shard * 90)
    w = Writer(key, cfg.get('model'))
    # story ideas from viewers' comments and DMs and from the Ideas page: tonight's stories are built on the best ones
    idea_q = [] if custom else sorted(conf.get('ideas') or [], key=lambda x: (-int(x.get('likes') or 0), x.get('createdAt') or 0))[shard::shards][:stories_n]
    if idea_q: say('ideas tonight:', ' | '.join(x['text'][:60] for x in idea_q))
    sysp = system_prompt()

    # a Generate request gets a second, freshly written attempt if the first video fails its checks
    made, errors, ids = [], [], []
    for round_ in range(2 if custom else 1):
        if made: break
        if round_: errors = []; stage('writing', status='running', retry=True)
        # write every story first, so each Part 2 can advertise the next story
        stories = []
        quota_gone = False
        for i in range(stories_n):
            if quota_gone: break
            def problems(story, _n=night + 2 * i):
                try:
                    tmp = build_eps(story, (free[0], free[1], free[2] if len(free) > 2 else free[1] + datetime.timedelta(hours=3), 'what happens next'), 900 + _n % 50)
                except Exception as e:
                    return [f'the JSON does not have the expected shape: {e}']
                errs = []
                for j, e in enumerate(tmp):
                    errs += [f'part {j + 1}: ' + x for x in validate(e)]
                    os.remove(os.path.join(STUDIO, 'episodes', f'{e}.json'))
                return errs
            for attempt in range(2):
                try:
                    idea = idea_q[i] if i < len(idea_q) else None
                    direction = (f"A viewer asked for this story, make it about exactly this and keep their details: {idea['text']}. " if idea else '') + str(cfg.get('direction') or '')
                    s, model, meta = write_story(w, sysp, avoid, rng, problems, direction, recent, cfg.get('banned'))
                    if idea: s['_idea'] = idea
                    s['_meta'] = {**meta, 'grade': s['kit'].get('grade'), 'model': model}
                    for k, v in (('seeds', meta['seed']), ('structures', meta['structure']), ('hooks', meta['hook']), ('grades', s['kit'].get('grade'))): recent.setdefault(k, []).append(v)
                    stories.append(s); avoid.append(s['tag']); say(f'story {i + 1}: {s["tag"]} ({model})'); break
                except QuotaGone as e:
                    log(f'Gemini free requests used up for today after {len(stories)} stories; making those and stopping ({str(e)[:160]})', 'warn')
                    quota_gone = True; break
                except Exception as e:
                    log(f'story {i + 1} attempt {attempt + 1} failed: {e}', 'warn')
        if not stories and quota_gone:
            if custom: stage('failed', status='failed', error="Google's free Gemini requests are used up for today; try again after 8 AM UK")
            else: health(True, [], ['Gemini free requests used up for today; the next run carries on'])
            return 0
        if not stories:
            if custom and round_ == 0: log('story did not pass the checks; writing it again', 'warn'); continue
            stage('failed', status='failed', error='the story did not pass the checks; try a clearer idea')
            if not custom: health(False, [], ['no story passed the checks'])
            return 1
        if custom and look in ('pine', 'midnight', 'crimson', 'sodium', 'ice', 'toxic', 'vhs', 'noir', 'dawn', 'storm'):
            stories[0]['kit']['grade'] = look

        for i, s in enumerate(stories):
            # GitHub stops a job at 330 min (that counts as a failed run): only start a story (2 videos, ~65 min) if it fits
            if not custom and time.time() - t0 > MACHINE_MINUTES * 60:
                log(f'machine time nearly up after {len(made)} videos; the rest wait for the next run', 'warn'); break
            g = mine[i] if i < len(mine) else i
            a, b = free[2 * g], free[2 * g + 1]
            c = free[2 * g + 2] if 2 * g + 2 < len(free) else next_slot_after(cfg, b)
            known = shards == 1 and i + 1 < len(stories)
            nxt = stories[i + 1]['tease'] if known else 'what the next story is'
            ids = build_eps(s, (a, b, c, nxt), night + 2 * g + (100 if round_ else 0))
            if DRY: made += ids; continue
            for j, eid in enumerate(ids):
                slot = a if j == 0 else b
                try:
                    say(f'producing {eid} for {slot:%a %d %b %H:%M}')
                    if custom: stage('rendering' if j == 0 else 'part2', vaultId=ids[0])
                    why = produce(eid)
                    if why: raise RuntimeError(why)
                    staged = upload(eid, slot)
                    doc = vault_doc(eid, s, j + 1, slot, b if j == 0 else c, known, staged=bool(staged))
                    if custom and j == 0:
                        ms = int(time.time() * 1000)
                        doc.update(slotAt=ms - 1000, postNowAt=ms, requestId=req)   # the website's fast lane posts it within ~2 minutes
                    gw('put', docs=[{'collection': 'vault', 'id': eid, 'data': doc}])
                    if custom and j == 0: stage('posting', vaultId=eid)
                    if j == 0 and s.get('_idea'):
                        try: gw('put', docs=[{'collection': 'ideas', 'id': s['_idea']['id'], 'data': {'status': 'used', 'usedBy': eid, 'usedAt': int(time.time() * 1000)}}])
                        except Exception as e: say('idea mark failed', e)
                    made.append(eid); log(f'{eid} ready ({s["tag"]} part {j + 1}), posts {slot:%a %d %b %H:%M}')
                except Exception as e:
                    errors.append(f'{eid}: {str(e)[:300]}'); log(f'{eid} failed: {str(e)[:300]}', 'error')
                    if j == 0: break   # no Part 2 without its Part 1
    if custom: stage('done' if made else 'failed', status='done' if made else 'failed', vaultId=ids[0] if made and ids else None, error=errors[0][:200] if errors and not made else None, doneAt=int(time.time() * 1000))
    if not custom: health(not errors, made, errors, round((time.time() - t0) / 60))
    say('done', made, errors)
    # a video made today may be due before the next scheduled stager run: hand those to the posting bucket now
    if made and STORAGE == 'github' and not DRY:
        try: stage_due()
        except Exception as e: log(f'stage after run failed: {str(e)[:200]}', 'warn')
    return 0 if made else 1


def health(ok, made, errors, minutes=0):
    if DRY: return
    try: gw('put', docs=[{'collection': 'health', 'id': 'factory', 'merge': True, 'data': {'lastRun': int(time.time() * 1000), 'ok': ok, 'made': made, 'errors': errors[:10], 'minutes': minutes, 'lastEpisode': made[-1] if made else None}}])
    except Exception as e: say('health write failed', e)


if __name__ == '__main__':
    try: sys.exit(main())
    except Exception as e:
        traceback.print_exc(); health(False, [], [str(e)[:300]]); log(f'run crashed: {str(e)[:300]}', 'error'); sys.exit(1)
