#!/usr/bin/env python3
"""Re-render a past episode from the local library copy.

  python3 automation/factory/remaster.py --episode hf-123
  python3 automation/factory/remaster.py --all
  python3 automation/factory/remaster.py --library /workspace/hushfloor/library --out /workspace/hushfloor/remastered --episode hf-004

The source mp4 is our own published copy. The last 6–8 s are a flat navy end
card with a baked clock time. That card is detected and cut, and the teaser
spoken over it is not transcribed. The kept story is rebuilt and rendered in
the night 3D style. Output: {out}/{episodeId}.mp4 and an updated tiktok queue.
"""
import argparse, json, os, re, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from endcard import end_card_start, strip_baked_times
from vizjob import lines_from_texts, render_lines

LIBRARY = os.environ.get('FACTORY_LIBRARY', '/workspace/hushfloor/library')
OUT = os.environ.get('FACTORY_REMASTER', '/workspace/hushfloor/remastered')
QUEUE = os.environ.get('TIKTOK_QUEUE', '/workspace/hushfloor/tiktok-queue.json')

TAGS = ['#horrortok', '#scarystories', '#creepypasta', '#horrorstory', '#stickman', '#stickmananimation', '#animation', '#storytime', '#fyp']


def sentences(text: str):
    bits = re.split(r'(?<=[.!?])\s+', (text or '').strip())
    return [b.strip() for b in bits if len(b.split()) >= 2]


def transcribe(wav: str) -> str:
    try:
        from faster_whisper import WhisperModel
        model = WhisperModel(os.environ.get('WHISPER_MODEL', 'tiny'), device='cpu', compute_type='int8')
        segs, _ = model.transcribe(wav, language='en', vad_filter=True)
        return ' '.join(s.text.strip() for s in segs)
    except ImportError:
        pass
    for bin_name in ('whisper-cli', 'whisper-cpp', 'main'):
        path = os.environ.get('WHISPER_CPP') or bin_name
        if shutil_which(path):
            subprocess.check_call([path, '-m', os.environ.get('WHISPER_MODEL', 'ggml-tiny.bin'), '-f', wav, '-otxt', '-of', wav], timeout=3600)
            return open(wav + '.txt').read()
    raise RuntimeError('No transcriber. pip install faster-whisper, or set WHISPER_CPP. The end card was measured; nothing was rewritten.')


def shutil_which(name):
    from shutil import which
    return which(name)


def trim_audio(src, wav, until):
    cmd = ['ffmpeg', '-y', '-v', 'error', '-i', src]
    if until:
        cmd += ['-t', f'{until:.2f}']
    cmd += ['-vn', '-ac', '1', '-ar', '16000', wav]
    subprocess.check_call(cmd)


def caption_for(title, part, story_tag):
    cta = 'Follow for part 2.' if part == 1 else 'Part 2.'
    n = sum(ord(c) for c in title) 
    tags = [TAGS[i % len(TAGS)] for i in range(n, n + 5)]
    extra = '#' + re.sub(r'[^a-z0-9]', '', story_tag.lower())[:24]
    if len(extra) > 3 and extra not in tags:
        tags.append(extra)
    return f'{title}. {cta} {" ".join(tags)}'[:2200]


def load_queue():
    if not os.path.exists(QUEUE):
        return {'version': 1, 'items': []}
    try:
        return json.load(open(QUEUE))
    except Exception:
        return {'version': 1, 'items': []}


def save_queue(doc):
    os.makedirs(os.path.dirname(QUEUE), exist_ok=True)
    doc['updatedAt'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    tmp = QUEUE + '.tmp'
    json.dump(doc, open(tmp, 'w'), indent=1)
    os.replace(tmp, QUEUE)


def upsert_queue(item):
    doc = load_queue()
    items = [it for it in doc.get('items') or [] if it.get('episodeId') != item['episodeId']]
    items.append(item)
    items.sort(key=lambda it: it.get('episodeId') or '')
    doc['items'] = items
    save_queue(doc)


def vault_index():
    key = os.environ.get('FACTORY_KEY')
    if not key:
        return {}
    try:
        import run as factory
        conf = factory.gw('config')
    except Exception as e:
        print('vault lookup skipped:', e, flush=True)
        return {}
    return {v.get('id'): v for v in conf.get('vault') or []}


def remaster_one(eid, library, out_dir, meta, trim_only=False):
    src = os.path.join(library, f'{eid}.mp4')
    if not os.path.exists(src):
        raise SystemExit(f'{src} is not in the library')
    os.makedirs(out_dir, exist_ok=True)
    cut = end_card_start(src)
    print(f'{eid}: end card at {cut}s' if cut else f'{eid}: no navy end card', flush=True)
    dest = os.path.join(out_dir, f'{eid}.mp4')
    if trim_only:
        cmd = ['ffmpeg', '-y', '-v', 'error', '-i', src]
        if cut:
            cmd += ['-t', f'{cut:.2f}']
        cmd += ['-c', 'copy', dest]
        subprocess.check_call(cmd)
    else:
        work = os.path.join(out_dir, '_work', eid)
        os.makedirs(work, exist_ok=True)
        wav = os.path.join(work, 'keep.wav')
        trim_audio(src, wav, cut)
        text = strip_baked_times(transcribe(wav))
        open(os.path.join(work, 'transcript.txt'), 'w').write(text)
        part = int(meta.get('part') or 1)
        lines = lines_from_texts(sentences(text), part=part)
        title = meta.get('title') or eid
        render_lines(eid, {
            'title': str(title).upper()[:40],
            'series': meta.get('arcTag') or meta.get('series') or title,
            'place': meta.get('place') or "CROW'S CREEK",
            'part': part,
        }, lines, dest)
    upsert_queue({
        'episodeId': eid,
        'file': dest,
        'caption': caption_for(str(meta.get('title') or eid), int(meta.get('part') or 1), str(meta.get('arcTag') or meta.get('title') or eid)),
        'status': 'ready',
        'part': int(meta.get('part') or 1),
        'series': meta.get('arcTag') or meta.get('series'),
        'title': meta.get('title') or eid,
        'endCardCut': cut,
        'restyle': not trim_only,
    })
    print('wrote', dest, flush=True)


def episodes_in(library, only):
    if only:
        return only
    ids = []
    for name in sorted(os.listdir(library)):
        m = re.match(r'^(hf-\d+|example-n\d+)\.mp4$', name)
        if m:
            ids.append(m.group(1))
    return ids


def main():
    p = argparse.ArgumentParser(description='Remaster library episodes into the night 3D style')
    p.add_argument('--library', default=LIBRARY)
    p.add_argument('--out', default=OUT)
    p.add_argument('--episode', action='append', default=[])
    p.add_argument('--all', action='store_true')
    p.add_argument('--trim-only', action='store_true', help='Cut the navy end card and keep the old picture')
    a = p.parse_args()
    if not a.all and not a.episode:
        p.error('pass --episode hf-123 or --all')
    vault = vault_index()
    ids = episodes_in(a.library, [] if a.all else a.episode)
    if not ids:
        raise SystemExit(f'no episodes in {a.library}')
    # keep Part 1 then Part 2 by vault part, then id
    def order(eid):
        v = vault.get(eid) or {}
        return (str(v.get('arcTag') or eid), int(v.get('part') or 9), eid)
    for eid in sorted(ids, key=order):
        v = vault.get(eid) or {}
        meta = {'part': v.get('part') or 1, 'title': v.get('title') or eid, 'arcTag': v.get('arcTag'), 'place': v.get('unit')}
        remaster_one(eid, a.library, a.out, meta, trim_only=a.trim_only)


if __name__ == '__main__':
    main()
