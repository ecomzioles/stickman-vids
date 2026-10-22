"""Offline forced alignment with pocketsphinx (bundled en-us model, no downloads).
stdin: {"wav": "<16k mono s16 wav>", "words": ["imagine", "you", ...]}
stdout: {"words": [{"i": <script index>, "w": str, "start": s, "end": s}], "oov": [indices], "ok": bool}
"""
import sys, json, wave

def main():
    req = json.load(sys.stdin)
    from pocketsphinx import Decoder
    dec = Decoder(samprate=16000, bestpath=False, loglevel='FATAL')
    words = req['words']
    keep, oov = [], []
    for i, w in enumerate(words):
        cand = w.lower().replace('’', "'")
        if dec.lookup_word(cand) is not None:
            keep.append((i, cand))
        elif dec.lookup_word(cand.replace("'", '')) is not None:
            keep.append((i, cand.replace("'", '')))
        else:
            oov.append(i)
    with wave.open(req['wav'], 'rb') as f:
        data = f.readframes(f.getnframes())
    text = ' '.join(w for _, w in keep)
    dec.set_align_text(text)
    dec.start_utt(); dec.process_raw(data, full_utt=True); dec.end_utt()
    dec.set_alignment()
    dec.start_utt(); dec.process_raw(data, full_utt=True); dec.end_utt()
    al = dec.get_alignment()
    out = []
    k = 0
    for seg in al:
        name = seg.name
        if name.startswith('<') or name.startswith('['):
            continue
        base = name.split('(')[0]
        if k < len(keep):
            out.append({'i': keep[k][0], 'w': base, 'start': seg.start / 100.0, 'end': (seg.start + seg.duration) / 100.0})
            k += 1
    print(json.dumps({'words': out, 'oov': oov, 'ok': k == len(keep)}))

if __name__ == '__main__':
    try:
        main()
    except Exception as e:  # report, never a raw traceback
        print(json.dumps({'error': f'{type(e).__name__}: {e}'}))
        sys.exit(2)
