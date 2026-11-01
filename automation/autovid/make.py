#!/usr/bin/env python3
"""Make one Animated Auto Vids episode: write it (Gemini), then generate refs, keyframes and Veo clips.

  python3 automation/autovid/make.py --id av-001 [--direction "..."] [--episode path/to/episode.json] [--dry]

  --episode  use this episode.json instead of asking the writer (its id is replaced by --id)
  --dry      writer only (needs GEMINI_API_KEY); with --episode: print the shot prompt plan and cost estimate, no network

Needs GEMINI_API_KEY in the environment (the factory passes it). Settings live in automation/autovid/config.json.
Output: studio/autovids/<id>/episode.json, refs/*.png, stills/*.png, clips/shot-NN.mp4 (see CONTRACT.md).
"""
import argparse, glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from gem import say, list_models, text_models  # noqa: E402
from writer import write_episode, validate_episode  # noqa: E402
import veo  # noqa: E402


def load_config():
    with open(os.path.join(HERE, 'config.json')) as f: cfg = json.load(f)
    # the factory can override the handle and the per-video cost cap from the dashboard settings
    if os.environ.get('AUTOVID_HANDLE', '').strip(): cfg['handle'] = os.environ['AUTOVID_HANDLE'].strip()
    try:
        if os.environ.get('AUTOVID_MAX_USD'): cfg['maxUsdPerVideo'] = min(float(cfg.get('maxUsdPerVideo', 25)), float(os.environ['AUTOVID_MAX_USD']))
    except ValueError: pass
    return cfg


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


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[1])
    ap.add_argument('--id', required=True)
    ap.add_argument('--direction', default='')
    ap.add_argument('--episode')
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args(argv)
    cfg = load_config()
    root = out_dir(a.id)
    path = os.path.join(root, 'episode.json')
    key = os.environ.get('GEMINI_API_KEY', '').strip()

    if a.episode:
        with open(a.episode) as f: ep = json.load(f)
        ep['id'], ep['handle'] = a.id, cfg['handle']
        problems = validate_episode(ep)
        for p in problems: say('contract:', p)
        if a.dry:
            print_plan(ep, cfg); return 0
    else:
        if not key: sys.exit('GEMINI_API_KEY is not set')
        models = None
        if cfg.get('textModel'):
            try: models = text_models(list_models(key), cfg['textModel'])
            except Exception: models = [cfg['textModel']]
        ep = write_episode(key, a.id, cfg['handle'], cfg['hero'], a.direction, earlier_titles(a.id), models=models)
        save_episode(ep, path)
        say(f'wrote {path}: "{ep["title"]}" {sum(s["dur"] for s in ep["shots"]):.1f}s, {len(ep["shots"])} shots')
        if a.dry: return 0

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
