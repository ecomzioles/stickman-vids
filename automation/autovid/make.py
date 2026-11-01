#!/usr/bin/env python3
"""Make one Animated Auto Vids episode: write it (Gemini), then generate the pictures and sound.

  python3 automation/autovid/make.py --id av-001 [--direction "..."] [--episode path/to/episode.json] [--backend free|veo] [--dry]

  --backend  free (default, config "backend"): stills from Pollinations / Gemini image + Kokoro voices, $0
             veo: Gemini image keyframes + paid Veo 3 clips with lip-synced dialogue (capped by maxUsdPerVideo)
             (the env AUTOVID_BACKEND, set by the factory, sits between the flag and the config)
  --episode  use this episode.json instead of asking the writer (its id is replaced by --id)
  --dry      writer only (needs GEMINI_API_KEY); with --episode: print the plan (prompts, voices, cost), no network

The writer needs GEMINI_API_KEY (free tier is fine); the free backend needs no key with --episode.
Settings live in automation/autovid/config.json.
Output: studio/autovids/<id>/episode.json, refs/*.png, stills/shot-NN.png, and audio/shot-NN.wav (free) or
clips/shot-NN.mp4 (veo). See reference/animated-auto/CONTRACT.md.
"""
import argparse, glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from gem import say, list_models, text_models  # noqa: E402
from writer import write_episode, validate_episode  # noqa: E402
import veo  # noqa: E402
import free  # noqa: E402
import voices  # noqa: E402


def load_config():
    with open(os.path.join(HERE, 'config.json')) as f: cfg = json.load(f)
    # the factory can override the handle and the per-video cost cap from the dashboard settings
    if os.environ.get('AUTOVID_HANDLE', '').strip(): cfg['handle'] = os.environ['AUTOVID_HANDLE'].strip()
    try:
        if os.environ.get('AUTOVID_MAX_USD'): cfg['maxUsdPerVideo'] = min(float(cfg.get('maxUsdPerVideo', 25)), float(os.environ['AUTOVID_MAX_USD']))
    except ValueError: pass
    return cfg


def pick_backend(flag, cfg):
    b = (flag or os.environ.get('AUTOVID_BACKEND', '') or cfg.get('backend') or 'free').strip().lower()
    return b if b in ('free', 'veo') else 'free'


def out_dir(ep_id):
    return os.path.join(ROOT, 'studio', 'autovids', ep_id)


def save_episode(ep, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.part', 'w') as f: json.dump(ep, f, indent=2, ensure_ascii=False)
    os.replace(path + '.part', path)


def earlier_titles(skip_id):
    """Titles and hooks of earlier episodes, so the writer does not repeat itself."""
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'studio', 'autovids', '*', 'episode.json'))):
        try:
            with open(p) as f: e = json.load(f)
            if e.get('id') != skip_id: out.append(f'{e.get("title")}: {e.get("hook")}')
        except Exception: pass
    return out


def stamp(ep, cfg, backend):
    """Fields the engine (not the writer) owns."""
    ep['backend'] = backend
    ep['watermark'] = bool(cfg.get('watermark', False))
    ep.setdefault('cost', {'veoSeconds': 0, 'usd': 0})


def run_free(ep, path, root, cfg, key):
    """Free backend: Kokoro voices first (local, fast, may lengthen shots), then the stills. Cost stays $0."""
    ep['cost'] = {'veoSeconds': 0, 'usd': 0}
    for s in ep['shots']:      # no Veo here: drop clip paths whose file is not on this machine
        if s.get('clip') and not veo.cached(os.path.join(root, s['clip'])): s.pop('clip', None); s.pop('clipIn', None)
    save_episode(ep, path)
    failures = []
    try:
        failures += voices.voice_episode(ep, root, cfg)
        save_episode(ep, path)
        failures += free.FreeGen(ep, root, cfg, key).run()
    finally:
        ep['cost'] = {'veoSeconds': 0, 'usd': 0}
        save_episode(ep, path)        # keep still / audio paths even if something crashed
    say(f'free episode: {sum(s["dur"] for s in ep["shots"]):.1f}s, cost $0.00')
    for n, err in failures: say(f'missing shot {n}: {err[:200]}')
    return 1 if failures else 0


def print_plan(ep, cfg):
    """Every prompt the generator would send, plus the cost estimate. No network."""
    print(f'# {ep["id"]} "{ep.get("title")}"  ({sum(s["dur"] for s in ep["shots"]):.1f}s, {len(ep["shots"])} shots)\n')
    print('## reference sheets')
    for c in ep['cast']: print(f'refs/{c["id"]}.png\n  {veo.ref_prompt_cast(c)}')
    for s in ep['sets']: print(f'refs/{s["id"]}.png\n  {veo.ref_prompt_set(s)}')
    print('\n## shots')
    for s in ep['shots']:
        if s['kind'] != 'shot':
            print(f'\n{s["n"]:02d} {s["kind"].upper()} {s["dur"]}s {s.get("text", "")}  (no clip)'); continue
        print(f'\n{s["n"]:02d} {s["size"]} {s["dur"]}s -> Veo {veo.veo_duration(s["dur"])}s')
        print('  STILL:', veo.still_prompt(ep, s))
        print('  VIDEO:', veo.video_prompt(ep, s))
    est = veo.estimate(ep, cfg.get('veoModel') or veo.VEO_PREFER[0])
    print(f'\n## estimate (list-price guesses): {est["images"]} images + {est["veoSeconds"]} Veo seconds on {est["veoModel"]} '
          f'= ${est["usd"]:.2f}  (cap ${float(cfg.get("maxUsdPerVideo", 25)):.2f})')
    return est


def print_free_plan(ep, cfg):
    """The free plan: every image prompt with its provider chain and seed, every line with its Kokoro voice. No network."""
    providers = ' -> '.join(cfg.get('imageProviders') or free.DEFAULT_PROVIDERS)
    print(f'# {ep["id"]} "{ep.get("title")}"  ({sum(s["dur"] for s in ep["shots"]):.1f}s, {len(ep["shots"])} shots)  '
          f'backend free: stills via {providers}, voices via Kokoro, watermark {"on" if ep.get("watermark") else "off"}\n')
    voices.assign_voices(ep['cast'], (cfg.get('hero') or {}).get('kokoroVoice'))
    print('## cast voices')
    for c in ep['cast']: print(f'  {c["id"]:10s} {c["kokoroVoice"]:12s} ({c.get("voice", "")})')
    print('\n## reference sheets')
    for c in ep['cast']: print(f'refs/{c["id"]}.png  seed {free.cast_seed(ep, c["id"])}\n  {free.ref_prompt_cast(c)}')
    for s in ep['sets']: print(f'refs/{s["id"]}.png  seed {free.set_seed(ep, s["id"])}\n  {free.ref_prompt_set(s)}')
    print('\n## shots')
    voice_of = {c['id']: c['kokoroVoice'] for c in ep['cast']}
    for s in ep['shots']:
        if s['kind'] != 'shot':
            print(f'\n{s["n"]:02d} {s["kind"].upper()} {s["dur"]}s {s.get("text", "")}  (no still)'); continue
        p = free.still_prompt(ep, s)
        print(f'\n{s["n"]:02d} {s["size"]} {s["dur"]}s camera {s.get("camera")}  -> stills/shot-{s["n"]:02d}.png  seed {free.shot_seed(ep, s)}  ({len(p)} chars)')
        print('  STILL:', p)
        if s.get('line'):
            ln = s['line']
            print(f'  VOICE: audio/shot-{s["n"]:02d}.wav  {voice_of.get(ln["speaker"])}: "{ln["text"]}"' + (f'  bleep {ln["censor"]}' if ln.get('censor') else ''))
    images = len(ep['cast']) + len(ep['sets']) + sum(1 for s in ep['shots'] if s['kind'] == 'shot')
    print(f'\n## estimate: {images} free images + {sum(1 for s in ep["shots"] if s.get("line"))} Kokoro lines = $0.00')
    return {'images': images, 'usd': 0}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[1])
    ap.add_argument('--id', required=True)
    ap.add_argument('--direction', default='')
    ap.add_argument('--episode')
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--backend', choices=('free', 'veo'))
    a = ap.parse_args(argv)
    cfg = load_config()
    backend = pick_backend(a.backend, cfg)
    say('backend:', backend)
    root = out_dir(a.id)
    path = os.path.join(root, 'episode.json')
    key = os.environ.get('GEMINI_API_KEY', '').strip()

    if a.episode:
        with open(a.episode) as f: ep = json.load(f)
        ep['id'], ep['handle'] = a.id, cfg['handle']
        stamp(ep, cfg, backend)
        problems = validate_episode(ep)
        for p in problems: say('contract:', p)
        if a.dry:
            (print_free_plan if backend == 'free' else print_plan)(ep, cfg); return 0
    else:
        if not key: sys.exit('GEMINI_API_KEY is not set')
        models = None
        if cfg.get('textModel'):
            try: models = text_models(list_models(key), cfg['textModel'])
            except Exception: models = [cfg['textModel']]
        ep = write_episode(key, a.id, cfg['handle'], cfg['hero'], a.direction, earlier_titles(a.id), models=models, backend=backend)
        stamp(ep, cfg, backend)
        save_episode(ep, path)
        say(f'wrote {path}: "{ep["title"]}" {sum(s["dur"] for s in ep["shots"]):.1f}s, {len(ep["shots"])} shots')
        if a.dry: return 0

    if backend == 'free': return run_free(ep, path, root, cfg, key)
    if not key: sys.exit('GEMINI_API_KEY is not set')
    save_episode(ep, path)
    gen = veo.Gen(key, ep, root, cfg)
    try:
        failures = gen.run()
    finally:
        save_episode(ep, path)        # keep clip paths and cost even if something crashed
    say(f'cost: {ep["cost"]["veoSeconds"]} Veo seconds, ${ep["cost"]["usd"]:.2f}')
    for n, err in failures: say(f'missing shot {n}: {err[:200]}')
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
