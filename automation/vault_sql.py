"""Prints the SQL that schedules finished episodes in the vault (URLs, captions with the right next-part time, YouTube meta).
Usage: python3 automation/vault_sql.py hf-016 hf-017 ...   (run publish:prep for each first)"""
import json, sys, datetime, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
st = os.path.join(root, 'studio')
sl = dict(json.load(open('/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch/slots.json')))
order = sorted(sl, key=lambda k: sl[k])
B = 'https://jlsiabmtwkjehvitfzjt.supabase.co/storage/v1/object/public/videos/hf-u9Kq4mZ2vT7xR3pL/'
PREVIEW_ONLY = '--preview-only' in sys.argv
out = []
for e in [a for a in sys.argv[1:] if not a.startswith('--')]:
    p = json.load(open(f'{st}/out/{e}/publish.json')); ep = json.load(open(f'{st}/episodes/{e}.json')); part = ep['series']['part']
    i = order.index(e); nxt = order[i + 1] if i + 1 < len(order) else None
    t0 = datetime.datetime.fromisoformat(sl[e])
    if nxt:
        t = datetime.datetime.fromisoformat(sl[nxt]); when = ('tonight' if t.date() == t0.date() else 'tomorrow') + f" at {t:%H:%M}"
        line = f"Part 2 {when}." if part == 1 else f"Next story {when}."
    else: line = "New story soon."
    cap = p['instagram']['caption'].replace('\n\n#', f' {line}\n\n#', 1)
    y = p['youtube']
    desc = '\n'.join(l for l in y['description'].split('\n') if not l.startswith('Night ') and 'Follow so you' not in l and not l.startswith('New night every day'))
    desc = desc.replace('\n\n#', f"\n{line} Follow so you don't miss it.\n\n#", 1)
    # the full file doubles as the preview (storage is 1 GB); --preview-only keeps the old preview-only upload
    d = {"status": "scheduled", "previewUrl": B + e + ('/preview.mp4' if PREVIEW_ONLY else '/post.mp4'), "finalUrl": B + e + '/post.mp4', "posterUrl": B + e + '/poster.jpg',
         "instagram": {"caption": cap, "share_to_feed": True, "thumbOffsetMs": p['instagram'].get('thumb_offset')},
         "youtubeMeta": {"title": y['title'], "description": desc, "tags": y['tags'], "categoryId": y['categoryId']},
         "seedComment": f"{ep['poll']['a']['label']} or {ep['poll']['b']['label']}? Pick one below. {line}"}
    if PREVIEW_ONLY: d.pop('finalUrl'); d['fullFilePending'] = True
    out.append(f"select night.put('vault','{e}',$j${json.dumps(d, ensure_ascii=False)}$j$::jsonb,true);")
print('\n'.join(out))
