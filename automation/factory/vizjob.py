"""Turn an episode JSON (or a transcript) into a NightViz master.

The picture is the 3D night fly-through, not the old flat stickman render.
Voice is Kokoro am_michael, paced near 160 wpm, with a presence EQ in speak.py.
"""
import json, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
STUDIO = os.path.join(ROOT, 'studio')
SPEAK = os.path.join(ROOT, 'automation', 'render', 'speak.py')

from endcard import strip_baked_times

FOCI = ('hook', 'street', 'sceptic', 'cutaway', 'payoff')
SFX = {'hook': 'hose', 'street': 'thud', 'sceptic': '', 'cutaway': 'splash', 'payoff': 'crack'}


def focus_for(i: int, n: int) -> str:
    if n <= 1 or i == 0:
        return 'hook'
    if i >= n - 1:
        return 'payoff'
    t = i / max(1, n - 1)
    if t < 0.34:
        return 'street'
    if t < 0.55:
        return 'sceptic'
    return 'cutaway'


def lines_from_texts(texts, part=1):
    clean = [strip_baked_times(t) for t in texts]
    clean = [t for t in clean if len(t.split()) >= 2]
    if not clean:
        raise RuntimeError('no narration left after stripping baked times')
    # group a long transcript into about a dozen phrases so the film stays a short
    if len(clean) > 12:
        size = -(-len(clean) // 12)
        grouped = []
        for i in range(0, len(clean), size):
            grouped.append(' '.join(clean[i:i + size]))
        clean = grouped
    lines = []
    n = len(clean)
    for i, text in enumerate(clean):
        focus = focus_for(i, n)
        lines.append({'text': text, 'focus': focus, 'sfx': SFX[focus]})
    if part == 1 and lines:
        lines[-1]['sfx'] = 'crack'
        if not lines[-1]['text'].rstrip().endswith(('for', '—', '-')):
            lines[-1]['text'] = lines[-1]['text'].rstrip('. ') 
    return lines


def lines_from_episode(ep: dict):
    texts = [s.get('vo') or '' for s in ep.get('scenes') or []]
    poll = (ep.get('poll') or {}).get('vo')
    if poll:
        texts.append(poll)
    return lines_from_texts(texts, part=int((ep.get('series') or {}).get('part') or 1))


def publish_json(eid, ep, duration):
    series = ep.get('series') or {}
    hook = ((ep.get('scenes') or [{}])[0].get('vo') or ep.get('title') or eid).split('. ')[0]
    hook = strip_baked_times(hook)
    part = int(series.get('part') or 1)
    title = (ep.get('hook') or {}).get('screen') or series.get('tag') or eid
    tag = ''.join(ch for ch in str(series.get('tag') or title).lower() if ch.isalnum())[:24]
    story_tag = f'#{tag}' if len(tag) > 3 else '#horrorstory'
    base = ['#horrortok', '#scarystories', '#creepypasta', '#horrorstory', '#stickman', '#stickmananimation', '#animation', '#storytime', '#fyp']
    # rotate 5 of the base tags plus the story tag; never #reels #explore #shorts
    rot = int(eid.split('-')[-1]) if eid.split('-')[-1].isdigit() else 0
    tags = [base[(rot + i) % len(base)] for i in range(5)] + [story_tag]
    cta = 'Follow for part 2.' if part == 1 else 'Part 2. A new one is on my profile.'
    tt = f'{hook} {cta} {" ".join(tags)}'[:2200]
    ig = f'{hook}\n\n{cta}\n\n{" ".join(tags)} #reels'[:2200]
    return {
        'episode': eid,
        'durationSec': duration,
        'instagram': {'caption': ig, 'thumb_offset': 1500},
        'youtube': {
            'title': f'{hook}'[:90] + ' #shorts',
            'description': f'{hook}\n\n{cta}\n\n{" ".join(tags)} #shorts',
            'tags': ['horror', 'scary stories', 'stickman', 'shorts'],
            'categoryId': '24',
        },
        'tiktok': {'caption': tt},
    }


def render_lines(eid, meta, lines, out_mp4):
    """meta: title, series, place, part. Writes out_mp4 and a poster jpg beside it."""
    os.makedirs(os.path.dirname(out_mp4), exist_ok=True)
    public = os.path.join(STUDIO, 'public')
    os.makedirs(public, exist_ok=True)
    spec = {
        'id': eid,
        'title': meta.get('title') or eid,
        'series': meta.get('series') or meta.get('title') or eid,
        'place': meta.get('place') or "CROW'S CREEK",
        'part': int(meta.get('part') or 1),
        'lines': lines,
    }
    work = os.path.join(STUDIO, 'out', eid)
    os.makedirs(work, exist_ok=True)
    spec_path = os.path.join(work, 'viz-spec.json')
    script_path = os.path.join(work, 'viz-script.json')
    wav = os.path.join(public, f'{eid}.wav')
    json.dump(spec, open(spec_path, 'w'), indent=1)
    subprocess.check_call([sys.executable, SPEAK, spec_path, script_path, wav])
    script = json.load(open(script_path))
    # staticFile() is served from public/ and the script names the basename
    script['audio'] = f'{eid}.wav'
    json.dump(script, open(script_path, 'w'), indent=1)
    subprocess.check_call(['npx', 'tsx', 'scripts/viz-render.ts', script_path, out_mp4], cwd=STUDIO)
    poster = os.path.splitext(out_mp4)[0] + '.jpg'
    subprocess.check_call(['ffmpeg', '-y', '-v', 'error', '-ss', '1.2', '-i', out_mp4, '-frames:v', '1', '-q:v', '3', poster])
    pub = publish_json(eid, {'series': {'part': spec['part'], 'tag': spec['series']}, 'scenes': [{'vo': lines[0]['text']}], 'hook': {'screen': spec['title']}}, script.get('duration'))
    json.dump(pub, open(os.path.join(work, 'publish.json'), 'w'), indent=1)
    # the factory uploader looks for post.mp4 + poster.jpg in studio/out/<eid>
    os.makedirs(work, exist_ok=True)
    shutil.copy2(out_mp4, os.path.join(work, 'post.mp4'))
    shutil.copy2(poster, os.path.join(work, 'poster.jpg'))
    return script


def render_episode(eid, episode_path, out_mp4):
    ep = json.load(open(episode_path))
    series = ep.get('series') or {}
    lines = lines_from_episode(ep)
    return render_lines(eid, {
        'title': (ep.get('hook') or {}).get('screen') or series.get('tag') or eid,
        'series': series.get('tag') or eid,
        'place': series.get('unit') or "CROW'S CREEK",
        'part': series.get('part') or 1,
    }, lines, out_mp4)
