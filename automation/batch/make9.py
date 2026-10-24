import sys, json, datetime, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import s9
stories = s9.STORIES
SL = slots(datetime.date(2026, 11, 19), 2 * len(stories) + 2, times=((13, 15), (18, 15), (21, 15)))[2:]  # Night 82 starts 19 Nov 21:15
out = []
for i, s in enumerate(stories):
    a, b = SL[2*i], SL[2*i+1]
    c = SL[2*i+2] if 2*i+2 < len(SL) else datetime.datetime(b.year, b.month, b.day, 13, 15) + datetime.timedelta(days=1)
    nxt = stories[i+1]['tease'] if i+1 < len(stories) else "what the studio has written next"
    n1, n2 = 82 + 2*i, 83 + 2*i
    def ser(night, part, arc, nslot):
        hh = nslot.hour % 12 or 12
        return {"tag": s['tag'], "night": night, "unit": s['unit'], "nextTime": f"{hh}:{nslot.minute:02d} PM", "part": part, "arc": arc, "format": "horror", "style": s['kit']['grade'], "kit": s['kit']}
    pat, scenes, pl = s['p1']
    build(f"hf-{n1:03d}", ser(n1, 1, 'continues', b), pat, scenes, pl, f"{when(a,b)}, you find out {s['reveal']}.")
    pat, scenes, pl = s['p2']
    build(f"hf-{n2:03d}", ser(n2, 2, 'complete', c), pat, scenes, pl, f"{when(b,c)}, you find out {nxt}.")
    out += [(f"hf-{n1:03d}", a.isoformat()), (f"hf-{n2:03d}", b.isoformat())]
p = '/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch/slots.json'
d = dict(json.load(open(p))); d['g-bb1d2e'] = '2026-11-19T18:15:00'; d.update(dict(out))
json.dump(sorted(d.items(), key=lambda x: x[1]), open(p, 'w'))
print(len(out), out[0], out[-1])
