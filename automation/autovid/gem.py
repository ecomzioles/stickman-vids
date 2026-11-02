"""Small Gemini API helpers shared by the autovid writer and shot generator.
Same style as automation/factory/run.py (plain urllib, key in the x-goog-api-key header), copied here so this package
does not import the horror factory and its side effects."""
import json, re, time, urllib.error, urllib.request

GEM = 'https://generativelanguage.googleapis.com/v1beta'


def say(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def gem_req(key, path, body=None, timeout=180):
    """GET (body None) or POST JSON to the Gemini API. `path` is relative to v1beta (starts with '/') or a full URL."""
    url = path if path.startswith('http') else GEM + path
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                               headers={'x-goog-api-key': key, 'Content-Type': 'application/json'},
                               method='POST' if body is not None else 'GET')
    return json.load(urllib.request.urlopen(r, timeout=timeout))


def list_models(key):
    """Every model the key can see, as dicts with 'name' (short id) and 'methods'."""
    out, page = [], ''
    for _ in range(5):
        d = gem_req(key, '/models?pageSize=200' + (f'&pageToken={page}' if page else ''))
        for m in d.get('models', []):
            out.append({'name': m['name'].split('/')[-1], 'methods': m.get('supportedGenerationMethods', [])})
        page = d.get('nextPageToken')
        if not page: break
    return out


def text_models(models, prefer=None):
    """Best text models: newest first, pro before flash, stable before preview (same ranking as run.py gem_models)."""
    ok = []
    for m in models:
        n = m['name']
        if 'generateContent' not in m['methods']: continue
        g = re.match(r'^gemini-(\d+(?:\.\d+)?)-(pro|flash)(?:-(preview|exp)[\w.-]*|-latest|-\d{3})?$', n)
        if not g or re.search(r'lite|tts|image|live|audio|embedding|thinking|computer', n): continue
        ok.append((-float(g.group(1)), 0 if g.group(2) == 'pro' else 1, 1 if g.group(3) else 0, n))
    out = [n for *_, n in sorted(ok)]
    if prefer: out = [prefer] + [n for n in out if n != prefer]
    return out or ['gemini-2.5-flash']


def image_models(models, prefer=None):
    """Gemini image-output models ('gemini-*-image*'), newest first, stable before preview."""
    ok = []
    for m in models:
        n = m['name']
        if 'generateContent' not in m['methods']: continue
        g = re.match(r'^gemini-(\d+(?:\.\d+)?)-[\w.-]*image[\w.-]*$', n)
        if not g: continue
        ok.append((-float(g.group(1)), 1 if 'preview' in n or 'exp' in n else 0, n))
    out = [n for *_, n in sorted(ok)]
    if prefer: out = [prefer] + [n for n in out if n != prefer]
    return out or ['gemini-2.5-flash-image']


def parse_json(t):
    t = t.strip(); t = re.sub(r'^```(?:json)?\s*|```\s*$', '', t)
    try: return json.loads(t)
    except Exception: pass
    a, b = t.find('{'), t.rfind('}')
    return json.loads(t[a:b + 1])


def ask_text(key, models, system, contents, temp=0.9, json_out=True):
    """Ask the first model that answers; move to the next one on errors. Returns (text, model)."""
    body = {'systemInstruction': {'parts': [{'text': system}]}, 'contents': contents,
            'generationConfig': {'temperature': temp, 'maxOutputTokens': 32768}}
    if json_out: body['generationConfig']['responseMimeType'] = 'application/json'
    last, dead = None, set()
    for rnd in range(6):          # about 7 minutes in all: Gemini overloads (503) often last a few minutes
        for m in models:
            if m in dead: continue
            try:
                d = gem_req(key, f'/models/{m}:generateContent', body)
                parts = d['candidates'][0]['content'].get('parts', [])
                text = ''.join(p.get('text', '') for p in parts if not p.get('thought'))
                if text.strip(): return text, m
                last = f'{m}: empty answer ({d["candidates"][0].get("finishReason")})'
            except urllib.error.HTTPError as e:
                msg = e.read().decode(errors='replace')[:300]; last = f'{m}: HTTP {e.code} {msg[:120]}'
                if e.code in (400, 401, 403, 404) or (e.code == 429 and ('limit: 0' in msg or 'PerDay' in msg)): dead.add(m)
            except Exception as e:
                last = f'{m}: {e}'
            say('gemini fallback:', last)
        if all(m in dead for m in models): break
        if rnd < 5: time.sleep(30 * (rnd + 1))
    raise RuntimeError(f'no Gemini model answered ({last})')
