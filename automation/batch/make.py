import sys, json, importlib, datetime
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lib import *
# teases for stories not yet written (used by the previous story's Part 2 teaser)
FUTURE_TEASES = ["who pays for petrol at pump four",
  "what the lake cabin wants you to forget", "what the sleep lab records while you sleep", "who returns the library book at midnight",
  "who rings the call bell in room eleven", "what follows your car on the empty motorway", "why the escape room has no exit",
  "who the doorbell camera sees at your door", "why drawer twelve is warm", "what is buried under the allotment shed",
  "who is sitting in row J of the empty cinema", "who is in the top bunk of the sleeper train", "what rides the ghost train after closing"]
stories = []
# "mod" appends a module's stories; "mod@i" replaces stories i.. with that module's stories (later rewrites)
for mod in sys.argv[1:]:
    name, _, at = mod.partition('@')
    new = importlib.import_module(name).STORIES
    if at: i = int(at); stories[i:i + len(new)] = new
    else: stories += new
SL = slots(datetime.date(2026, 10, 27), 2 * len(stories))
out = []
for i, s in enumerate(stories):
    a, b = SL[2*i], SL[2*i+1]
    c = SL[2*i+2] if 2*i+2 < len(SL) else datetime.datetime(b.year, b.month, b.day, 13, 15) + datetime.timedelta(days=1)
    nxt = stories[i+1]['tease'] if i+1 < len(stories) else ("what the studio has written next" if len(stories) >= 25 else FUTURE_TEASES[i+1-len(stories)])
    n1, n2 = f"hf-{11+2*i:03d}", f"hf-{12+2*i:03d}"
    def ser(night, part, arc, nslot):
        hh = nslot.hour % 12 or 12
        return {"tag": s['tag'], "night": night, "unit": s['unit'], "nextTime": f"{hh}:{nslot.minute:02d} PM", "part": part, "arc": arc, "style": s['kit']['grade'], "kit": s['kit']}
    pat, scenes, pl = s['p1']
    build(n1, ser(11+2*i, 1, 'continues', b), pat, scenes, pl, f"{when(a,b)}, you find out {s['reveal']}.")
    pat, scenes, pl = s['p2']
    build(n2, ser(12+2*i, 2, 'complete', c), pat, scenes, pl, f"{when(b,c)}, you find out {nxt}.")
    out += [(n1, a.isoformat()), (n2, b.isoformat())]
json.dump(out, open('/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch/slots.json', 'w'))
print(len(out), out[0], out[-1])
