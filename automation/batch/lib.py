import json, datetime, re
OUT='/home/user/stickman-vids/studio/episodes/'
CHAR_KINDS={'bedroom','window','hallway','stairwell','bathroom','face','gallery','lamproom','radio','street','spiral','woods','cabin','looming'}
POSE_CYCLE=['hunch','lookUp','coverMouth','crouchHide','reachForward','stand','coverFace']
def C(pose='stand',face='worried',to=None,at='w4'):
    c={"id":"you","pose":pose,"face":face}
    if to: c["poseTo"]=to; c["poseAt"]=at
    return {"chars":[c]}
ch=C
def K(cause,n=2,side='behind',start=2,txt='KNOCK.'): return {"knock":[{"text":txt,"at":f"w{start+i}","side":side,"cause":cause} for i in range(n)]}
R=lambda n,t:{"ruleChip":{"n":n,"text":t}}
P=lambda *n:{"payoff":list(n)}
CR=lambda t:{"clockReason":t}
PR=lambda **k:{"params":k}
FX=lambda n,a='w3':{"fx":[{"name":n,"at":a}]}
pz=lambda x:{"pauseSec":x}
TH=lambda contact,*msgs:{"phone":{"contact":{"name":contact},"thread":[{"dir":d,"text":t,"at":f"w{3+4*i}"} for i,(d,t) in enumerate(msgs)]}}
NT=lambda frm,txt:{"phone":{"notification":{"from":frm,"text":txt}}}
NOCH={"nochar":True}
def kit(g,ca,ce,rc,ls,tp,chh,bed,st): return dict(grade=g,captionAccent=ca,captionEntrance=ce,ruleCard=rc,locationSet=ls,transitionPack=tp,character=chh,bed=bed,sting=st)
def poll(q,vo,a,ai,b,bi): return {"question":q,"vo":vo,"a":{"label":a,"icon":ai,"color":"blue"},"b":{"label":b,"icon":bi,"color":"orange"}}
NUMW={1:'one',2:'two',3:'three',4:'four',5:'five',6:'six',7:'seven',8:'eight',9:'nine',10:'ten',11:'eleven',12:'twelve'}
def slots(start_day, n, times=((13,15),(18,15),(21,15))):
    out=[]; d=start_day
    while len(out)<n:
        for h,m in times:
            if len(out)<n: out.append(datetime.datetime(d.year,d.month,d.day,h,m))
        d+=datetime.timedelta(days=1)
    return out
def when(a,b):
    hh=b.hour%12 or 12; phrase=f"at {NUMW[hh]} fifteen"
    return ("Tonight " if a.date()==b.date() else "Tomorrow ")+phrase
def words(t): return len(re.findall(r"[A-Za-z0-9']+",t))
def build(name, series, pattern, scenes, pl, teaser):
    sc=[]; k=0
    for i,s in enumerate(scenes):
        kind,vo,clock,*rest=s; d={"id":f"s{i+1}","scene":kind,"vo":vo,"clock":clock}
        nochar=False
        for r in rest:
            if r.get('nochar'): nochar=True; continue
            d.update(r)
        if kind in CHAR_KINDS and 'chars' not in d and not nochar:
            to=POSE_CYCLE[k%len(POSE_CYCLE)]; k+=1
            d['chars']=[{"id":"you","pose":"stand","face":"shock" if kind=='face' and i%3==0 else "worried","poseTo":to,"poseAt":"w4"}]
        sc.append(d)
    # rehooks near 40% and 70% of runtime
    ws=[words(s['vo'])/2.75+s.get('pauseSec',0) for s in sc]; tot=sum(ws); st=[sum(ws[:i])/tot for i in range(len(ws))]
    for tgt in (0.4,0.7):
        j=min(range(1,len(sc)),key=lambda i:abs(st[i]-tgt)); sc[j]['rehook']=True
    first=re.split(r'(?<=[.?!])\s',sc[0]['vo'])[0]
    e={"series":series,"hook":{"screen":first,"pattern":pattern},"scenes":sc,"poll":pl,"teaser":{"vo":teaser}}
    json.dump(e,open(OUT+name+'.json','w'),indent=1)
