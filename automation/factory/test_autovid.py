"""Offline checks for the contentMode switch in run.py (no network, no Gemini, no render). Run: python3 test_autovid.py"""
import datetime, os, sys
sys.argv = [sys.argv[0]]
import run

# the switch: anything but "autovid" is stickman
assert run.content_mode({}) == 'stickman'
assert run.content_mode({'contentMode': None}) == 'stickman'
assert run.content_mode({'contentMode': 'Autovid '}) == 'autovid'
assert run.content_mode({'contentMode': 'nonsense'}) == 'stickman'
assert run.autovid_cap({}) == 25 and run.autovid_cap({'autovidMaxUsd': '12.5'}) == 12.5 and run.autovid_cap({'autovidMaxUsd': 'x'}) == 25
assert run.next_autovid_number([{'id': 'hf-120'}, {'id': 'av-007'}, {'id': 'av-012'}]) >= 13
os.environ.pop('FACTORY_AUTOVID_TEST', None)
assert not run.autovid_test_requested()
os.environ['FACTORY_AUTOVID_TEST'] = 'yes'; assert run.autovid_test_requested(); os.environ.pop('FACTORY_AUTOVID_TEST')

# a review (test) entry never gets a slot, so the website poster cannot pick it up
ep = {'id': 'av-001', 'title': 'The Placeholder', 'hook': 'She dumped me at the proposal.', 'cost': {'usd': 18.4, 'veoSeconds': 120}}
d = run.autovid_vault_doc('av-001', ep, 'review', None, test=True)
assert d['status'] == 'review' and 'slotAt' not in d and d['hold'] is True and d['format'] == 'autovid' and d['cost']['usd'] == 18.4
s = run.autovid_vault_doc('av-002', ep, 'scheduled', datetime.datetime(2026, 11, 2, 9, 15, tzinfo=run.LON))
assert s['status'] == 'scheduled' and s['slotAt'] > 0 and 'part' not in s and s['youtubeMeta']['title'].endswith('#shorts')

# stickman mode never reaches the autovid path; autovid mode does
calls = []
run.gw = lambda action, **b: {'factory': {'contentMode': mode, 'enabled': False}, 'vault': [], 'gemini': 'k'} if action == 'config' else {}
run.log = lambda *a, **k: None
run.autovid_main = lambda *a: calls.append('autovid') or 0
mode = 'stickman'; run.main(); assert calls == []          # enabled False -> stops before anything, as before
mode = 'autovid'; run.main(); assert calls == []           # the on/off switch still wins
run.gw = lambda action, **b: {'factory': {'contentMode': mode}, 'vault': [], 'gemini': 'k'} if action == 'config' else {}
mode = 'autovid'; run.main(); assert calls == ['autovid']

# autovid run: one video per free slot, ids continue, the per-run cap stops further videos
import importlib; run = importlib.reload(run)
puts, made = [], []
run.gw = lambda action, **b: puts.extend(b.get('docs', [])) or {}
run.log = run.say
run.health = lambda *a, **k: None
run.budget_videos = lambda want, *a, **k: (want, None)
run.autovid_post_files = lambda aid, mp4: None
run.upload = lambda aid: None
run.probe_seconds = lambda p: 40.0
def fake_make(aid, key, max_usd, direction='', handle=''):
    made.append((aid, round(max_usd, 2))); return {'id': aid, 'title': aid, 'hook': 'h', 'cost': {'usd': 9}}, '/tmp/x.mp4'
run.make_autovid = fake_make
cfg = {**run.DEFAULTS, 'contentMode': 'autovid', 'perDay': 6, 'autovidMaxUsd': 25, 'autovidBackend': 'veo'}
rc = run.autovid_main({'vault': [{'id': 'av-004', 'status': 'published'}]}, cfg, 'k', 0)
assert rc == 0, rc
# each engine run gets what is left of the cap; below $15 left no new video starts
assert made == [('av-005', 25), ('av-006', 16)], made
vids = [d for d in puts if d['collection'] == 'vault']
assert len(vids) == 2 and all(d['data']['status'] == 'scheduled' and d['data']['format'] == 'autovid' for d in vids)
slots = [d['data']['slotAt'] for d in vids]; assert len(set(slots)) == 2 and slots == sorted(slots)
assert os.environ.get('AUTOVID_BACKEND') == 'veo'

# the backend switch: dashboard field, else the engine config (free by default)
assert run.autovid_backend({'autovidBackend': 'VEO'}) == 'veo' and run.autovid_backend({'autovidBackend': 'x'}) == 'free'
assert run.autovid_backend({}) == 'free'          # automation/autovid/config.json ships "backend": "free"

# free backend: $0 per video, so the dollar cap never stops it (even a $0 cap) and every free slot gets a video
puts.clear(); made.clear(); budget = []
run.budget_videos = lambda want, per_video=31, even=True: budget.append(per_video) or (want, None)
def free_make(aid, key, max_usd, direction='', handle=''):
    made.append(aid); return {'id': aid, 'title': aid, 'hook': 'h', 'cost': {'usd': 0, 'veoSeconds': 0}}, '/tmp/x.mp4'
run.make_autovid = free_make
cfg = {**run.DEFAULTS, 'contentMode': 'autovid', 'perDay': 6, 'autovidMaxUsd': 0}
rc = run.autovid_main({'vault': [{'id': 'av-004', 'status': 'published'}]}, cfg, 'k', 0)
assert rc == 0, rc
assert budget == [run.AUTOVID_FREE_MINUTES] and run.AUTOVID_FREE_MINUTES == 10, budget
assert os.environ.get('AUTOVID_BACKEND') == 'free'
vids = [d for d in puts if d['collection'] == 'vault']
assert len(made) == len(vids) >= 2 and made[0] == 'av-005', made
assert all(d['data']['cost']['usd'] == 0 for d in vids)
print('autovid ok')
