"""Tests for the FREE backend: Pollinations / Gemini stills (free.py), Kokoro voices (voices.py) and make.py's switch.
The network and Kokoro are mocked; nothing here needs kokoro-onnx, numpy or a key.
Run: python3 -m unittest discover -s automation/autovid/tests -v
"""
import base64, contextlib, io, json, os, shutil, socket, sys, tempfile, unittest, urllib.error, urllib.parse, wave
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
PKG = os.path.dirname(HERE)
sys.path.insert(0, PKG)
import free  # noqa: E402
import make  # noqa: E402
import veo  # noqa: E402
import voices  # noqa: E402
import writer  # noqa: E402

EXAMPLE = os.path.join(PKG, 'examples', 'av-000.episode.json')
JPG = b'\xff\xd8\xff\xe0' + b'fakejpeg'
PNG = b'\x89PNG\r\n\x1a\n' + b'fakepng'


def load_example():
    with open(EXAMPLE) as f: return json.load(f)


def http_error(code, msg='err', headers=None):
    return urllib.error.HTTPError('https://x', code, msg, headers or {}, io.BytesIO(msg.encode()))


class FakeNet:
    """Pollinations answers from `poll` (a list of exceptions / bytes, then JPG forever, or always `poll_always`);
    Gemini image answers from `gem` (same idea, then a PNG)."""
    def __init__(self, poll=(), gem=(), poll_always=None, gem_always=None):
        self.poll, self.gem = list(poll), list(gem)
        self.poll_always, self.gem_always = poll_always, gem_always
        self.calls = []

    def __call__(self, req, timeout=None):
        url = req.full_url
        self.calls.append((url, json.loads(req.data) if req.data else None, timeout))
        if url.startswith(free.POLL):
            nxt = self.poll.pop(0) if self.poll else (self.poll_always or JPG)
        elif ':generateContent' in url:
            nxt = self.gem.pop(0) if self.gem else (self.gem_always or PNG)
            if isinstance(nxt, bytes):
                nxt = json.dumps({'candidates': [{'content': {'parts': [{'inlineData': {'mimeType': 'image/png', 'data': base64.b64encode(nxt).decode()}}]}}]}).encode()
        else:
            raise AssertionError('unexpected URL ' + url)
        if isinstance(nxt, Exception): raise nxt
        return io.BytesIO(nxt)

    def poll_calls(self): return [c for c in self.calls if c[0].startswith(free.POLL)]
    def gem_calls(self): return [c for c in self.calls if ':generateContent' in c[0]]


class FakeKokoro:
    """Each word lasts `per_word` samples at `rate`, divided by speed. Records every call."""
    def __init__(self, per_word=2400, rate=24000):
        self.per_word, self.rate, self.calls = per_word, rate, []

    def create(self, text, voice, speed=1.0, lang='en-us'):
        self.calls.append((text, voice, speed, lang))
        n = int(len(voices.WORD_RE.findall(text)) * self.per_word / speed)
        return [0.5] * n, self.rate


CFG = {'imageProviders': ['pollinations', 'gemini'], 'imageModel': 'gemini-2.5-flash-image', 'pollinationsGapSec': 2}


class Base(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(); self.ep = load_example(); self.sleeps = []

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def gen(self, cfg=CFG, key='KEY'):
        return free.FreeGen(self.ep, self.dir, dict(cfg), key, sleep=self.sleeps.append, normalize=None)


# ------------------------------------------------------------------ prompts, seeds, URL
class PromptSeedTests(Base):
    def test_url(self):
        url = free.pollinations_url('a cat, 9:16 & more', 1234)
        self.assertTrue(url.startswith('https://image.pollinations.ai/prompt/a%20cat%2C%209%3A16%20%26%20more?'))
        q = dict(urllib.parse.parse_qsl(url.split('?', 1)[1]))
        self.assertEqual(q, {'width': '1080', 'height': '1920', 'model': 'flux', 'seed': '1234', 'nologo': 'true', 'enhance': 'false'})

    def test_still_prompt_has_sheets_set_and_style_under_limit(self):
        for s in self.ep['shots']:
            if s['kind'] != 'shot': continue
            p = free.still_prompt(self.ep, s)
            self.assertLessEqual(len(p), free.MAX_PROMPT, s['n'])
            self.assertIn(free.STYLE, p)
            for cid in s['cast']: self.assertIn(next(c['sheet'] for c in self.ep['cast'] if c['id'] == cid), p)
        p = free.still_prompt(self.ep, self.ep['shots'][1])
        self.assertIn('medium close-up', p); self.assertIn('low angle', p); self.assertIn(self.ep['sets'][0]['sheet'], p)

    def test_long_prompt_drops_set_details_but_keeps_sheets(self):
        ep = load_example()
        for c in ep['cast']: c['sheet'] = c['sheet'] + ', ' + 'very detailed outfit ' * 12
        s = ep['shots'][1]
        p = free.still_prompt(ep, s)
        self.assertLessEqual(len(p), free.MAX_PROMPT)
        for cid in s['cast']: self.assertIn(next(c['sheet'] for c in ep['cast'] if c['id'] == cid), p)
        self.assertTrue(p.endswith(free.STYLE))

    def test_seeds_are_stable_per_character(self):
        shots = [s for s in self.ep['shots'] if s['kind'] == 'shot']
        kai = [free.shot_seed(self.ep, s) for s in shots if s['cast'] and s['cast'][0] == 'hero']
        self.assertGreater(len(kai), 2); self.assertEqual(len(set(kai)), 1)
        self.assertEqual(kai[0], free.cast_seed(self.ep, 'hero'))
        self.assertNotEqual(free.cast_seed(self.ep, 'hero'), free.cast_seed(self.ep, 'brent'))
        other = dict(self.ep, id='av-777')
        self.assertEqual(free.cast_seed(other, 'hero'), free.cast_seed(self.ep, 'hero'))      # the hero across episodes
        self.assertNotEqual(free.cast_seed(other, 'brent'), free.cast_seed(self.ep, 'brent'))
        self.assertEqual(free.stable_seed('a', 1), free.stable_seed('a', 1))


# ------------------------------------------------------------------ providers
class ProviderTests(Base):
    def test_full_run_pollinations_only(self):
        net = FakeNet()
        with mock.patch('urllib.request.urlopen', net):
            failures = self.gen().run()
        self.assertEqual(failures, [])
        shots = [s for s in self.ep['shots'] if s['kind'] == 'shot']
        for s in shots:
            self.assertEqual(s['still'], f'stills/shot-{s["n"]:02d}.png')
            self.assertTrue(os.path.isfile(os.path.join(self.dir, s['still'])))
        for s in self.ep['shots']:
            if s['kind'] != 'shot': self.assertNotIn('still', s)
        for x in self.ep['cast'] + self.ep['sets']: self.assertTrue(os.path.isfile(os.path.join(self.dir, 'refs', x['id'] + '.png')))
        n = len(shots) + len(self.ep['cast']) + len(self.ep['sets'])
        self.assertEqual(len(net.poll_calls()), n); self.assertEqual(net.gem_calls(), [])
        self.assertEqual(self.sleeps, [2.0] * (n - 1))            # polite 2 s gap, sequential
        self.assertTrue(all(c[2] == 120 for c in net.poll_calls()))
        self.assertEqual(self.ep['cost'], {'veoSeconds': 0, 'usd': 0})
        # the shot URL carries the subject's seed
        q = dict(urllib.parse.parse_qsl(net.poll_calls()[len(self.ep['cast']) + len(self.ep['sets'])][0].split('?', 1)[1]))
        self.assertEqual(int(q['seed']), free.shot_seed(self.ep, shots[0]))
        # rerun: everything cached, no calls
        net2 = FakeNet()
        with mock.patch('urllib.request.urlopen', net2):
            self.assertEqual(self.gen().run(), [])
        self.assertEqual(net2.calls, [])

    def test_retry_on_429_5xx_and_timeout(self):
        net = FakeNet(poll=[http_error(429, headers={'Retry-After': '30'}), http_error(503), socket.timeout('slow')])
        with mock.patch('urllib.request.urlopen', net):
            p = self.gen().image(os.path.join(self.dir, 'x.png'), 'prompt', 7)
        self.assertEqual(p, 'pollinations')
        self.assertEqual(len(net.poll_calls()), 4)
        self.assertEqual(self.sleeps, [30.0, 2.0, 20, 2.0, 40, 2.0])     # Retry-After honoured, backoff, gaps
        with open(os.path.join(self.dir, 'x.png'), 'rb') as f: self.assertEqual(f.read(), JPG)

    def test_no_retry_on_400_and_non_image_is_retried(self):
        net = FakeNet(poll=[http_error(400)])
        with mock.patch('urllib.request.urlopen', net):
            with self.assertRaises(RuntimeError): self.gen({**CFG, 'imageProviders': ['pollinations']}).image(os.path.join(self.dir, 'x.png'), 'p', 1)
        self.assertEqual(len(net.poll_calls()), 1)
        net = FakeNet(poll=[b'<html>busy</html>'])
        with mock.patch('urllib.request.urlopen', net):
            self.gen({**CFG, 'imageProviders': ['pollinations']}).image(os.path.join(self.dir, 'y.png'), 'p', 1)
        self.assertEqual(len(net.poll_calls()), 2)

    def test_falls_back_to_gemini_with_refs(self):
        net = FakeNet(poll_always=http_error(500))
        g = self.gen()
        for x in ('hero', 'brent', 'showroom'): veo.save(os.path.join(self.dir, 'refs', x + '.png'), PNG)
        with mock.patch('urllib.request.urlopen', net):
            g.still(self.ep['shots'][1])
        self.assertEqual(len(net.poll_calls()), 4)                    # 1 + 3 retries
        call = net.gem_calls()[0]
        self.assertIn('/models/gemini-2.5-flash-image:generateContent', call[0])
        parts = call[1]['contents'][0]['parts']
        self.assertEqual(len(parts), 4)                               # prompt + Brent + Kai + showroom
        self.assertEqual(self.ep['shots'][1]['still'], 'stills/shot-02.png')
        with open(os.path.join(self.dir, 'stills', 'shot-02.png'), 'rb') as f: self.assertEqual(f.read(), PNG)
        self.assertEqual(g.stats, {'pollinations': 0, 'gemini': 1, 'local': 0})

    def test_gemini_switched_off_after_429(self):
        net = FakeNet(poll_always=http_error(404), gem=[http_error(429, 'RESOURCE_EXHAUSTED')])
        g = self.gen()
        with mock.patch('urllib.request.urlopen', net):
            failures = g.run()
        self.assertEqual(len(net.gem_calls()), 1)                     # never asked again after the 429
        self.assertIn('gemini', g.dead)
        self.assertEqual(len(failures), sum(1 for s in self.ep['shots'] if s['kind'] == 'shot'))
        self.assertIn('no image provider worked', failures[0][1])

    def test_gemini_billing_400_also_switches_off(self):
        g = self.gen()
        net = FakeNet(poll_always=http_error(404), gem=[http_error(400, 'Billing is not enabled for this project')])
        with mock.patch('urllib.request.urlopen', net):
            with self.assertRaises(RuntimeError): g.image(os.path.join(self.dir, 'a.png'), 'p', 1)
            with self.assertRaises(RuntimeError): g.image(os.path.join(self.dir, 'b.png'), 'p', 1)
        self.assertIn('gemini', g.dead); self.assertEqual(len(net.gem_calls()), 1)

    def test_no_key_means_no_gemini(self):
        net = FakeNet(poll_always=http_error(404))
        with mock.patch('urllib.request.urlopen', net):
            with self.assertRaises(RuntimeError): self.gen(key='').image(os.path.join(self.dir, 'a.png'), 'p', 1)
        self.assertEqual(net.gem_calls(), [])

    def test_provider_order_from_config(self):
        net = FakeNet()
        with mock.patch('urllib.request.urlopen', net):
            p = self.gen({**CFG, 'imageProviders': ['gemini', 'pollinations']}).image(os.path.join(self.dir, 'a.png'), 'p', 1)
        self.assertEqual(p, 'gemini'); self.assertEqual(net.poll_calls(), [])


# ------------------------------------------------------------------ voices
class VoiceTests(Base):
    def test_split_censored(self):
        self.assertEqual(voices.split_censored('Walk home, you broke idiot', ['idiot']), [('say', 'Walk home, you broke'), ('bleep', 'idiot')])
        self.assertEqual(voices.split_censored('You IDIOT, go home', ['idiot']), [('say', 'You'), ('bleep', 'IDIOT'), ('say', ', go home')])
        self.assertEqual(voices.split_censored('Hi there', []), [('say', 'Hi there')])

    def test_bleep_splicing_length_and_tone(self):
        k = FakeKokoro(per_word=2400)
        a = voices.synth_line(k, 'You idiot, go home', ['idiot'], 'am_puck')
        sr = voices.SR
        gap, bl = int(round(voices.GAP_S * sr)), int(round(voices.BLEEP_S * sr))
        self.assertEqual(len(a), 2400 * 1 + gap + bl + gap + 2400 * 2)
        self.assertEqual([c[0] for c in k.calls], ['You', ', go home'])          # the censored word is never spoken
        tone = a[2400 + gap:2400 + gap + bl]
        crossings = sum(1 for x, y in zip(tone, tone[1:]) if (x < 0) != (y < 0))
        self.assertAlmostEqual(crossings, 2 * voices.BLEEP_HZ * voices.BLEEP_S, delta=6)       # ~1 kHz
        self.assertLessEqual(max(abs(x) for x in tone), voices.BLEEP_AMP + 1e-9)
        self.assertEqual(a[2400:2400 + gap], [0.0] * gap)

    def test_british_voice_uses_en_gb_and_resamples(self):
        k = FakeKokoro(per_word=1200, rate=12000)
        a = voices.synth_line(k, 'Well then', [], 'bm_george')
        self.assertEqual(k.calls[0][3], 'en-gb'); self.assertEqual(len(a), 4800)

    def test_wav_roundtrip(self):
        p = os.path.join(self.dir, 'audio', 'a.wav')
        voices.write_wav(p, [0.0, 0.5, -0.5] * 8000)
        with wave.open(p) as w: self.assertEqual((w.getnchannels(), w.getframerate(), w.getsampwidth()), (1, 24000, 2))
        self.assertAlmostEqual(voices.wav_seconds(p), 1.0)

    def test_assign_voices(self):
        cast = [{'id': 'hero', 'voice': 'young man'}, {'id': 'ex', 'voice': 'woman, mid 20s, sharp'},
                {'id': 'dad', 'voice': 'man, 60s, gravelly'}, {'id': 'x', 'voice': 'man', 'kokoroVoice': 'not_a_voice'},
                {'id': 'y', 'voice': 'man', 'kokoroVoice': 'am_eric'}]
        voices.assign_voices(cast, 'am_michael')
        v = {c['id']: c['kokoroVoice'] for c in cast}
        self.assertEqual(v['hero'], 'am_michael'); self.assertTrue(v['ex'].startswith('af_'))
        self.assertIn(v['dad'], voices.POOLS['old_male']); self.assertEqual(v['y'], 'am_eric')
        self.assertIn(v['x'], voices.KOKORO_VOICES); self.assertEqual(len(set(v.values())), len(v))

    def test_voice_episode_writes_audio_and_extends_dur(self):
        k = FakeKokoro(per_word=4800)               # 0.2 s per word
        s1 = self.ep['shots'][0]                    # "One test drive?" 3 words, dur 0.7
        s5 = self.ep['shots'][4]                    # "Walk home, you broke idiot", censored
        failures = voices.voice_episode(self.ep, self.dir, {'hero': {'kokoroVoice': 'am_michael'}}, kokoro=k)
        self.assertEqual(failures, [])
        self.assertEqual(s1['audio'], 'audio/shot-01.wav')
        self.assertAlmostEqual(s1['audioDur'], 0.6, places=3)
        self.assertAlmostEqual(s1['dur'], 0.75)                       # 0.6 + 0.15 > 0.7 -> extended
        self.assertAlmostEqual(voices.wav_seconds(os.path.join(self.dir, s1['audio'])), 0.6, places=3)
        self.assertAlmostEqual(s5['audioDur'], 0.8 + voices.GAP_S + voices.BLEEP_S, places=3)
        self.assertEqual(s5['dur'], 1.6)                              # it fitted, unchanged
        self.assertEqual(k.calls[0][1], 'am_michael')
        for s in self.ep['shots']:
            self.assertEqual(bool(s.get('audio')), bool(s.get('line')))
        self.assertLessEqual(sum(s['dur'] for s in self.ep['shots']), voices.MAX_TOTAL)
        # rerun: the wavs are reused, Kokoro is not needed at all
        def boom(): raise AssertionError('kokoro should not load')
        self.assertEqual(voices.voice_episode(self.ep, self.dir, {}, kokoro=boom), [])

    def test_long_line_capped_and_sped_up(self):
        k = FakeKokoro(per_word=24000)              # 1 s per word -> "Walk home, you broke idiot" is way too long
        s = self.ep['shots'][4]
        s['line'] = {'speaker': 'brent', 'text': 'Walk home you broke loser', 'censor': []}       # 5 s at speed 1
        voices.voice_episode(self.ep, self.dir, {}, kokoro=k)
        self.assertLessEqual(s['dur'], 4.5)
        self.assertGreater(s['audioSpeed'], 1.0); self.assertLessEqual(s['audioSpeed'], 1.25)
        self.assertAlmostEqual(s['dur'], min(4.5, s['audioDur'] + 0.15), places=2)

    def test_fit_total_trims_silent_shots(self):
        for s in self.ep['shots']:
            if s.get('line'): s['dur'] = 2.0
        self.assertGreater(sum(s['dur'] for s in self.ep['shots']), 50)
        total = voices.fit_total(self.ep)
        self.assertLessEqual(total, 50.0 + 1e-6)
        self.assertAlmostEqual(total, sum(s['dur'] for s in self.ep['shots']), places=2)
        self.assertTrue(all(s['dur'] >= 0.5 for s in self.ep['shots'] if s['kind'] == 'shot'))
        self.assertTrue(all(s['dur'] == 2.0 for s in self.ep['shots'] if s.get('line')))

    def test_kokoro_failure_is_a_failure(self):
        def broken(): raise ImportError('No module named kokoro_onnx')
        failures = voices.voice_episode(self.ep, self.dir, {}, kokoro=broken)
        self.assertEqual(len(failures), sum(1 for s in self.ep['shots'] if s.get('line')))
        self.assertIn('kokoro_onnx', failures[0][1])


# ------------------------------------------------------------------ writer + validator
class WriterFreeTests(unittest.TestCase):
    def test_still_cameras_valid_and_old_ones_kept(self):
        for cam in writer.STILL_CAMERAS + ('slow push-in', 'track', 'orbit', 'tilt'):
            ep = load_example(); ep['shots'][0]['camera'] = cam
            self.assertEqual(writer.validate_episode(ep), [], cam)

    def test_bad_kokoro_voice_rejected(self):
        ep = load_example(); ep['cast'][1]['kokoroVoice'] = 'zz_nobody'
        self.assertTrue(any('kokoroVoice' in p for p in writer.validate_episode(ep)))

    def test_free_backend_prompt_and_finish(self):
        good = load_example()
        bodies = []
        def urlopen(req, timeout=None):
            bodies.append(json.loads(req.data))
            return io.BytesIO(json.dumps({'candidates': [{'content': {'parts': [{'text': json.dumps(good)}]}, 'finishReason': 'STOP'}]}).encode())
        hero = {'id': 'hero', 'name': 'Kai', 'sheet': 'SHEET', 'voice': 'VOICE', 'kokoroVoice': 'am_michael'}
        with mock.patch('urllib.request.urlopen', urlopen), mock.patch('time.sleep'):
            ep = writer.write_episode('KEY', 'av-007', '@h', hero, models=['gemini-x'], backend='free')
        sysp = bodies[0]['systemInstruction']['parts'][0]['text']
        for must in ('pan-left', 'tilt-down', 'shake', 'FROZEN POSE', 'kokoroVoice', 'af_bella', 'bm_george'):
            self.assertIn(must, sysp)
        self.assertEqual(ep['cast'][0]['kokoroVoice'], 'am_michael')
        self.assertTrue(all(c['kokoroVoice'] in voices.KOKORO_VOICES for c in ep['cast']))
        self.assertIs(ep['watermark'], False)


# ------------------------------------------------------------------ make.py
class MakeTests(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.p = mock.patch.object(make, 'out_dir', lambda i: os.path.join(self.dir, i)); self.p.start()
        os.environ.pop('AUTOVID_BACKEND', None)

    def tearDown(self):
        self.p.stop(); shutil.rmtree(self.dir, ignore_errors=True); os.environ.pop('AUTOVID_BACKEND', None)

    def test_config_defaults_free(self):
        cfg = make.load_config()
        self.assertEqual(cfg['backend'], 'free'); self.assertIs(cfg['watermark'], False)
        self.assertEqual(cfg['imageProviders'], ['pollinations', 'gemini', 'local'])
        self.assertIn(cfg['hero']['kokoroVoice'], voices.KOKORO_VOICES)
        self.assertEqual(make.pick_backend(None, cfg), 'free')
        self.assertEqual(make.pick_backend('veo', cfg), 'veo')
        os.environ['AUTOVID_BACKEND'] = 'veo'; self.assertEqual(make.pick_backend(None, cfg), 'veo')
        self.assertEqual(make.pick_backend('free', cfg), 'free')

    def test_dry_run_prints_free_plan(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc = make.main(['--id', 'av-900', '--episode', EXAMPLE, '--dry'])
        self.assertEqual(rc, 0)
        t = out.getvalue()
        self.assertIn('backend free', t); self.assertIn('$0.00', t); self.assertIn('VOICE: audio/shot-05.wav', t)
        self.assertIn("bleep ['idiot']", t); self.assertNotIn('Veo seconds', t)

    def test_dry_run_veo_plan_unchanged(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            make.main(['--id', 'av-900', '--episode', EXAMPLE, '--dry', '--backend', 'veo'])
        self.assertIn('Veo seconds', out.getvalue()); self.assertIn('VIDEO:', out.getvalue())

    def test_free_run_no_key_no_veo(self):
        calls = []
        def fake_voice(ep, root, cfg, kokoro=None): calls.append('voice'); return []
        class FakeGen:
            def __init__(s, ep, root, cfg, key): s.ep = ep; calls.append(('gen', key))
            def run(s):
                for x in s.ep['shots']:
                    if x['kind'] == 'shot': x['still'] = f'stills/shot-{x["n"]:02d}.png'
                return []
        with mock.patch.dict(os.environ, {'GEMINI_API_KEY': ''}), mock.patch.object(make.voices, 'voice_episode', fake_voice), \
                mock.patch.object(make.free, 'FreeGen', FakeGen), mock.patch.object(make.veo, 'Gen', side_effect=AssertionError('no Veo')):
            rc = make.main(['--id', 'av-901', '--episode', EXAMPLE])
        self.assertEqual(rc, 0); self.assertEqual(calls, ['voice', ('gen', '')])
        with open(os.path.join(self.dir, 'av-901', 'episode.json')) as f: ep = json.load(f)
        self.assertEqual((ep['backend'], ep['watermark'], ep['cost']), ('free', False, {'veoSeconds': 0, 'usd': 0}))
        self.assertTrue(all('clip' not in s for s in ep['shots']))       # stale clip paths dropped
        self.assertTrue(all(s.get('still') for s in ep['shots'] if s['kind'] == 'shot'))

    def test_free_run_failure_exits_1(self):
        class FailGen:
            def __init__(s, *a): pass
            def run(s): return [(3, 'no image provider worked')]
        with mock.patch.object(make.voices, 'voice_episode', lambda *a, **k: []), mock.patch.object(make.free, 'FreeGen', FailGen):
            self.assertEqual(make.main(['--id', 'av-902', '--episode', EXAMPLE]), 1)

    def test_veo_backend_uses_veo_gen(self):
        used = []
        class FakeVeo:
            def __init__(s, key, ep, root, cfg): used.append(key); s.ep = ep
            def run(s): s.ep['cost'] = {'veoSeconds': 4, 'usd': 0.6}; return []
        with mock.patch.dict(os.environ, {'GEMINI_API_KEY': 'K'}), mock.patch.object(make.veo, 'Gen', FakeVeo), \
                mock.patch.object(make.free, 'FreeGen', side_effect=AssertionError('no free')), \
                mock.patch.object(make.voices, 'voice_episode', side_effect=AssertionError('no kokoro')):
            rc = make.main(['--id', 'av-903', '--episode', EXAMPLE, '--backend', 'veo'])
        self.assertEqual(rc, 0); self.assertEqual(used, ['K'])
        with open(os.path.join(self.dir, 'av-903', 'episode.json')) as f: ep = json.load(f)
        self.assertEqual(ep['backend'], 'veo'); self.assertEqual(ep['cost']['usd'], 0.6)


if __name__ == '__main__':
    unittest.main()


class FallbackTests(Base):
    def test_dead_provider_switched_off_after_three_failures_and_local_used(self):
        import local_sd
        g = self.gen({'imageProviders': ['pollinations', 'local']})
        g.pollinations = lambda prompt, seed: (_ for _ in ()).throw(RuntimeError('pollinations HTTP 402'))
        with mock.patch.object(local_sd, 'available', return_value=True), \
             mock.patch.object(local_sd, 'generate', return_value=PNG):
            for i in range(5):
                self.assertEqual(g.image(os.path.join(self.dir, f'x{i}.png'), 'p', 1), 'local')
        self.assertIn('pollinations', g.dead)
        self.assertEqual(g.stats['local'], 5)

    def test_keyed_pollinations_uses_new_endpoint(self):
        g = self.gen({'imageProviders': ['pollinations']})
        seen = []
        def fake(req, timeout=0):
            seen.append(req.full_url)
            return io.BytesIO(PNG)
        with mock.patch.dict(os.environ, {'POLLINATIONS_KEY': 'pk_test'}), mock.patch('urllib.request.urlopen', fake):
            g.pollinations('a cat', 7)
        self.assertTrue(seen[0].startswith('https://gen.pollinations.ai/image/'))
        self.assertIn('key=pk_test', seen[0])

    def test_local_missing_counts_as_dead(self):
        import local_sd
        g = self.gen({'imageProviders': ['local']})
        with mock.patch.object(local_sd, 'available', return_value=False):
            with self.assertRaises(RuntimeError): g.image(os.path.join(self.dir, 'y.png'), 'p', 1)
        self.assertIn('local', g.dead)
