import sys, json, importlib, datetime
sys.path.insert(0, '/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch')
from lib import *
# teases for stories not yet written (used by the previous story's Part 2 teaser)
FUTURE_TEASES = ["what the museum guard sees on camera nine", "why the school caretaker locks the gym at three",
  "who answers the night helpline before you do", "where the last tube train goes after the final stop",
  "what the ski lodge guest book says about you", "what is behind storage unit thirteen", "who pays for petrol at pump four",
  "what the lake cabin wants you to forget", "what the sleep lab records while you sleep", "who returns the library book at midnight",
  "who rings the call bell in room eleven", "what follows your car on the empty motorway", "why the escape room has no exit",
  "who the doorbell camera sees at your door", "why drawer twelve is warm", "what is buried under the allotment shed",
  "who is sitting in row J of the empty cinema", "who is in the top bunk of the sleeper train", "what rides the ghost train after closing"]
stories = []
for mod in sys.argv[1:]:
    stories += importlib.import_module(mod).STORIES
SL = slots(datetime.date(2026, 10, 27), 50)
out = []
for i, s in enumerate(stories):
    a, b = SL[2*i], SL[2*i+1]
    c = SL[2*i+2] if 2*i+2 < len(SL) else b + datetime.timedelta(hours=16)
    nxt = stories[i+1]['tease'] if i+1 < len(stories) else (FUTURE_TEASES[i+1-len(stories)] if i+1-len(stories) < len(FUTURE_TEASES) else "what the next night brings")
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
