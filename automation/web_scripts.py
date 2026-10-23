"""Copies every episode's narration into web/lib/scripts.json so the dashboard can show the script.
Run after episodes change: python3 automation/web_scripts.py"""
import json, glob, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = {}
for f in sorted(glob.glob(os.path.join(root, 'studio', 'episodes', 'hf-*.json')) + glob.glob(os.path.join(root, 'studio', 'episodes', 'g-*.json'))):
    e = json.load(open(f)); eid = os.path.basename(f)[:-5]
    clean = lambda t: re.sub(r'\{[^}]*\}', '', t).strip()
    out[eid] = {
        'lines': [{'kind': s['scene'], 'vo': clean(s['vo']), 'rule': s.get('ruleChip', {}).get('n'), 'payoff': s.get('payoff')} for s in e['scenes']],
        'rules': [s['ruleChip']['text'] for s in e['scenes'] if 'ruleChip' in s],
        'poll': (e.get('poll') or {}).get('question'),
        'teaser': (e.get('teaser') or {}).get('vo'),
    }
json.dump(out, open(os.path.join(root, 'web', 'lib', 'scripts.json'), 'w'), separators=(',', ':'))
print(len(out), 'scripts')
