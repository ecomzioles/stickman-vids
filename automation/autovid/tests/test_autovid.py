"""Tests for the autovid writer/validator and the Gemini + Veo client. The network is mocked (urllib.request.urlopen).
Run: python3 -m unittest discover -s automation/autovid/tests -v
"""
import base64, copy, io, json, os, random, shutil, sys, tempfile, unittest, urllib.error
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
PKG = os.path.dirname(HERE)
sys.path.insert(0, PKG)
import veo  # noqa: E402
import writer  # noqa: E402

EXAMPLE = os.path.join(PKG, 'examples', 'av-000.episode.json')
PNG = b'\x89PNG\r\n\x1a\n' + b'fakepng'


def load_example():
    with open(EXAMPLE) as f: return json.load(f)


def resp(obj):
    return io.BytesIO(obj if isinstance(obj, bytes) else json.dumps(obj).encode())


def http_error(code, msg='err'):
    return urllib.error.HTTPError('https://x', code, msg, {}, io.BytesIO(msg.encode()))


class FakeNet:
    """Routes urlopen calls by URL. Records every request for assertions."""
    def __init__(self, veo_polls=1, filtered_first=False, image_errors=()):
        self.calls = []
        self.veo_polls, self.filtered_first = veo_polls, filtered_first
        self.image_errors = list(image_errors)
        self.ops = {}
        self.n = 0

    def __call__(self, req, timeout=None):
        url = req.full_url
        body = json.loads(req.data) if req.data else None
        self.calls.append((req.get_method(), url, body, dict(req.header_items())))
        if ':generateContent' in url and 'image' in url:
            if self.image_errors:
                raise self.image_errors.pop(0)
            return resp({'candidates': [{'content': {'parts': [{'inlineData': {'mimeType': 'image/png', 'data': base64.b64encode(PNG).decode()}}]}}]})
        if ':predictLongRunning' in url:
            self.n += 1
            name = f'models/veo-3.1-fast-generate-preview/operations/op{self.n}'
            self.ops[name] = {'left': self.veo_polls, 'filtered': self.filtered_first and self.n == 1}
            return resp({'name': name})
        if '/operations/' in url:
            name = url.split('/v1beta/', 1)[1]
            op = self.ops[name]
            if op['left'] > 0:
                op['left'] -= 1
                return resp({'name': name, 'done': False})
            if op['filtered']:
                return resp({'name': name, 'done': True, 'response': {'generateVideoResponse': {'raiMediaFilteredCount': 1, 'raiMediaFilteredReasons': ['safety']}}})
            return resp({'name': name, 'done': True, 'response': {'generateVideoResponse': {'generatedSamples': [
                {'video': {'uri': f'https://generativelanguage.googleapis.com/v1beta/files/{name.split("/")[-1]}:download?alt=media'}}]}}})
        if ':download' in url:
            return resp(b'MP4DATA')
        raise AssertionError('unexpected URL ' + url)

    def urls(self, part):
        return [c for c in self.calls if part in c[1]]


CFG = {'maxUsdPerVideo': 25, 'veoModel': 'veo-3.1-fast-generate-preview', 'imageModel': 'gemini-2.5-flash-image'}


class ValidatorTests(unittest.TestCase):
    def test_example_is_valid(self):
        self.assertEqual(writer.validate_episode(load_example()), [])

    def bad(self, change, expect):
        ep = load_example(); change(ep)
        probs = writer.validate_episode(ep)
        self.assertTrue(any(expect in p for p in probs), f'expected "{expect}" in {probs}')

    def shot(self, ep, n): return ep['shots'][n - 1]

    def test_rejects_bad_size(self): self.bad(lambda e: self.shot(e, 1).update(size='MEDIUM'), 'size must be')
    def test_rejects_bad_angle(self): self.bad(lambda e: self.shot(e, 1).update(angle='dutch'), 'angle must be')
    def test_rejects_unknown_cast(self): self.bad(lambda e: self.shot(e, 1).update(cast=['ghost']), 'cast id "ghost"')
    def test_rejects_unknown_set(self): self.bad(lambda e: self.shot(e, 1).update(set='moon'), 'set "moon"')
    def test_rejects_unknown_speaker(self): self.bad(lambda e: self.shot(e, 1)['line'].update(speaker='ghost'), 'speaker "ghost"')
    def test_rejects_long_line(self): self.bad(lambda e: self.shot(e, 30)['line'].update(text='one two three four five six seven eight nine idiot'), 'words; need 1–8')
    def test_rejects_long_shot(self): self.bad(lambda e: self.shot(e, 7).update(dur=5.0), 'must be 0.2–4.5')
    def test_rejects_censor_missing(self): self.bad(lambda e: self.shot(e, 5)['line'].update(censor=['jerk']), 'censor word "jerk"')
    def test_rejects_no_flash(self): self.bad(lambda e: e.update(shots=[s for s in e['shots'] if s['kind'] != 'flash']), 'white flash')
    def test_rejects_two_cards(self): self.bad(lambda e: self.shot(e, 11).update(kind='card', text='LATER', dur=0.6), 'need exactly 1')
    def test_rejects_too_long(self):
        def f(e):
            for s in e['shots']:
                if s['kind'] == 'shot': s['dur'] = 1.6
        self.bad(f, 'total duration')

    def test_rejects_too_few_shots(self): self.bad(lambda e: e.update(shots=e['shots'][:20]), 'need 22–34')
    def test_rejects_shot_numbering(self): self.bad(lambda e: self.shot(e, 3).update(n=9), 'n must be 3')
    def test_rejects_no_cutoff_ending(self): self.bad(lambda e: self.shot(e, 34)['line'].update(text='Wait, Kai, I can explain.'), 'mid-line')
    def test_rejects_callback_not_verbatim(self): self.bad(lambda e: self.shot(e, 30)['line'].update(text='Go home, broke idiot'), 'word for word')
    def test_rejects_no_early_beat(self):
        def f(e):
            for s in e['shots'][:4]: s['sfx'] = []
        self.bad(f, 'before 2 s')

    def test_rejects_card_position(self):
        def f(e):
            card = e['shots'].pop(5); e['shots'].insert(20, card)
            for i, s in enumerate(e['shots']): s['n'] = i + 1
        self.bad(f, 'time-skip card starts at')

    def test_rejects_bad_camera(self): self.bad(lambda e: self.shot(e, 1).update(camera='dolly zoom'), 'camera must name')
    def test_rejects_missing_hero(self):
        def f(e): e['cast'][0]['id'] = 'kai'
        self.bad(f, 'id "hero"')


class PromptTests(unittest.TestCase):
    def test_still_prompt_has_sheets_verbatim(self):
        ep = load_example(); shot = ep['shots'][1]   # Brent + Kai in the showroom
        p = veo.still_prompt(ep, shot)
        for c in ep['cast'][:2]: self.assertIn(c['sheet'], p)
        self.assertIn(ep['sets'][0]['sheet'], p)
        self.assertIn(ep['sets'][0]['lighting'], p)
        self.assertIn('medium close-up', p)
        self.assertIn('9:16', p)

    def test_video_prompt_has_line_and_voice(self):
        ep = load_example(); shot = ep['shots'][4]
        p = veo.video_prompt(ep, shot)
        self.assertIn('Brent says: "Walk home, you broke idiot"', p)
        self.assertIn(ep['cast'][1]['voice'], p)
        self.assertIn('no subtitles', p)
        self.assertIn('no music', p)
        self.assertIn(shot['camera'], p)

    def test_video_prompt_without_line(self):
        ep = load_example()
        self.assertIn('No dialogue', veo.video_prompt(ep, ep['shots'][2]))

    def test_soften(self):
        s = veo.soften('Brent slaps Kai and says idiot')
        self.assertNotIn('slaps', s); self.assertNotIn('idiot', s); self.assertIn('family-friendly', s)


class DurationTests(unittest.TestCase):
    def test_veo_duration(self):
        for dur, want in [(0.2, 4), (0.7, 4), (3.5, 4), (3.6, 6), (4.5, 6), (5.5, 6), (5.6, 8), (7.9, 8)]:
            self.assertEqual(veo.veo_duration(dur), want, dur)


class GenBase(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.ep = load_example()
        self.sleeps = []

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def gen(self, cfg=CFG, **kw):
        return veo.Gen('KEY', self.ep, self.dir, dict(cfg), models=[], sleep=self.sleeps.append, **kw)


class VeoTests(GenBase):
    def test_poll_and_download(self):
        net = FakeNet(veo_polls=2)
        still = os.path.join(self.dir, 'still.png')
        with open(still, 'wb') as f: f.write(PNG)
        with mock.patch('urllib.request.urlopen', net):
            data = self.gen().veo('a prompt', still, 6)
        self.assertEqual(data, b'MP4DATA')
        post = net.urls(':predictLongRunning')[0]
        self.assertEqual(post[0], 'POST')
        self.assertIn('/v1beta/models/veo-3.1-fast-generate-preview:predictLongRunning', post[1])
        inst, params = post[2]['instances'][0], post[2]['parameters']
        self.assertEqual(inst['prompt'], 'a prompt')
        self.assertEqual(base64.b64decode(inst['image']['bytesBase64Encoded']), PNG)
        self.assertEqual(inst['image']['mimeType'], 'image/png')
        self.assertEqual(params, {'aspectRatio': '9:16', 'durationSeconds': 6, 'resolution': '720p'})
        self.assertEqual(len(net.urls('/operations/op1')), 3)          # 2 not-done polls + 1 done
        self.assertEqual(self.sleeps, [10, 10, 10])         # wait 10 s before every poll
        dl = net.urls(':download')[0]
        self.assertEqual(dl[3].get('X-goog-api-key'), 'KEY')
        for c in net.calls: self.assertEqual(c[3].get('X-goog-api-key'), 'KEY')

    def test_full_run_writes_clips_and_cost(self):
        net = FakeNet()
        with mock.patch('urllib.request.urlopen', net):
            failures = self.gen().run()
        self.assertEqual(failures, [])
        shots = [s for s in self.ep['shots'] if s['kind'] == 'shot']
        for s in shots:
            self.assertEqual(s['clip'], f'clips/shot-{s["n"]:02d}.mp4')
            self.assertTrue(os.path.isfile(os.path.join(self.dir, s['clip'])))
        for s in self.ep['shots']:
            if s['kind'] != 'shot': self.assertNotIn('clip', s)
        self.assertEqual(len(net.urls(':predictLongRunning')), len(shots))
        for c in self.ep['cast'] + self.ep['sets']: self.assertTrue(os.path.isfile(os.path.join(self.dir, 'refs', c['id'] + '.png')))
        est = veo.estimate(self.ep, CFG['veoModel'])
        self.assertEqual(self.ep['cost']['veoSeconds'], est['veoSeconds'])
        self.assertAlmostEqual(self.ep['cost']['usd'], est['usd'], places=2)

    def test_keyframe_gets_reference_images(self):
        net = FakeNet()
        with mock.patch('urllib.request.urlopen', net):
            g = self.gen(); g.refs(); g.still(self.ep['shots'][1])
        call = net.urls(':generateContent')[-1]
        parts = call[2]['contents'][0]['parts']
        self.assertIn(self.ep['cast'][1]['sheet'], parts[0]['text'])
        self.assertEqual(len(parts), 4)          # prompt + Brent + Kai + showroom
        self.assertTrue(all(p['inlineData']['mimeType'] == 'image/png' for p in parts[1:]))
        self.assertEqual(call[2]['generationConfig']['responseModalities'], ['IMAGE'])

    def test_cost_cap_stops_generation(self):
        net = FakeNet()
        cap = 2.0      # refs 6 x $0.04 = 0.24; each shot $0.04 still + $0.60 clip -> only 2 shots fit
        with mock.patch('urllib.request.urlopen', net):
            failures = self.gen({**CFG, 'maxUsdPerVideo': cap}).run()
        self.assertLessEqual(self.ep['cost']['usd'], cap)
        self.assertGreater(len(failures), 20)
        self.assertTrue(all('cost cap' in f[1] for f in failures))
        self.assertLessEqual(len(net.urls(':predictLongRunning')), 3)
        done = [s for s in self.ep['shots'] if s['kind'] == 'shot' and os.path.isfile(os.path.join(self.dir, 'clips', f'shot-{s["n"]:02d}.mp4'))]
        self.assertEqual(len(done), len(net.urls(':predictLongRunning')))
        self.assertEqual(len([s for s in self.ep['shots'] if s.get('clip')]), len(done))   # no dangling clip paths

    def test_cache_skips_existing_files(self):
        for c in self.ep['cast'] + self.ep['sets']:
            veo.save(os.path.join(self.dir, 'refs', c['id'] + '.png'), PNG)
        for s in self.ep['shots']:
            if s['kind'] == 'shot': veo.save(os.path.join(self.dir, 'clips', f'shot-{s["n"]:02d}.mp4'), b'old')
        net = FakeNet()
        with mock.patch('urllib.request.urlopen', net):
            failures = self.gen().run()
        self.assertEqual(failures, [])
        self.assertEqual(net.calls, [])
        self.assertEqual(self.ep['cost']['usd'], 0)
        self.assertTrue(all(s.get('clip') for s in self.ep['shots'] if s['kind'] == 'shot'))

    def test_retry_on_429_and_500(self):
        net = FakeNet(image_errors=[http_error(429, 'rate'), http_error(503, 'busy')])
        with mock.patch('urllib.request.urlopen', net):
            g = self.gen(); g.paid_image(os.path.join(self.dir, 'x.png'), 'prompt')
        self.assertEqual(len(net.urls(':generateContent')), 3)
        self.assertEqual(len(self.sleeps), 2)
        self.assertAlmostEqual(g.usd, veo.IMAGE_USD)

    def test_no_retry_on_400(self):
        net = FakeNet(image_errors=[http_error(400, 'bad request')])
        with mock.patch('urllib.request.urlopen', net):
            with self.assertRaises(RuntimeError): self.gen().paid_image(os.path.join(self.dir, 'x.png'), 'prompt')
        self.assertEqual(len(net.urls(':generateContent')), 1)

    def test_content_filter_retries_softer(self):
        net = FakeNet(filtered_first=True)
        with mock.patch('urllib.request.urlopen', net):
            g = self.gen(); g.refs()
            rel = g.clip(self.ep['shots'][1])        # "sprays glass cleaner..." gets blocked once
        self.assertEqual(rel, 'clips/shot-02.mp4')
        posts = net.urls(':predictLongRunning')
        self.assertEqual(len(posts), 2)
        self.assertIn('sprays', posts[0][2]['instances'][0]['prompt'])
        self.assertNotIn('sprays', posts[1][2]['instances'][0]['prompt'])
        self.assertEqual(self.ep['cost']['veoSeconds'], 4)      # the blocked try is not billed

    def test_model_discovery(self):
        g = veo.Gen('KEY', self.ep, self.dir, {}, models=[
            {'name': 'veo-3.0-generate-001', 'methods': ['predictLongRunning']},
            {'name': 'veo-3.0-fast-generate-001', 'methods': ['predictLongRunning']},
            {'name': 'gemini-2.5-flash-image', 'methods': ['generateContent']},
            {'name': 'gemini-3-pro-image-preview', 'methods': ['generateContent']},
            {'name': 'gemini-2.5-pro', 'methods': ['generateContent']}], sleep=lambda s: None)
        g.pick_models()
        self.assertEqual(g.veo_model, 'veo-3.0-fast-generate-001')
        self.assertEqual(g.image_model, 'gemini-3-pro-image-preview')
        g2 = veo.Gen('KEY', self.ep, self.dir, {'veoModel': 'veo-3.0-generate-001', 'imageModel': 'x'}, models=[])
        g2.pick_models()
        self.assertEqual(g2.veo_model, 'veo-3.0-generate-001')


class WriterTests(unittest.TestCase):
    HERO = {'id': 'hero', 'name': 'Kai', 'sheet': 'SHEET', 'voice': 'VOICE'}

    def gemini(self, answers):
        calls = []
        def urlopen(req, timeout=None):
            body = json.loads(req.data)
            calls.append(body)
            text = answers.pop(0)
            return resp({'candidates': [{'content': {'parts': [{'text': text}]}, 'finishReason': 'STOP'}]})
        return urlopen, calls

    def test_retries_with_problems_then_succeeds(self):
        good = load_example()
        bad = copy.deepcopy(good); bad['shots'][0]['size'] = 'HUGE'
        urlopen, calls = self.gemini([json.dumps(bad), json.dumps(good)])
        with mock.patch('urllib.request.urlopen', urlopen), mock.patch('time.sleep'):
            ep = writer.write_episode('KEY', 'av-007', '@h', self.HERO, avoid=['Old One'], rng=random.Random(1), models=['gemini-x'])
        self.assertEqual(ep['id'], 'av-007'); self.assertEqual(ep['handle'], '@h')
        hero = [c for c in ep['cast'] if c['id'] == 'hero'][0]
        self.assertEqual((hero['sheet'], hero['voice']), ('SHEET', 'VOICE'))     # forced from config
        self.assertEqual(len(calls), 2)
        feedback = calls[1]['contents'][-1]['parts'][0]['text']
        self.assertIn('shot 1: size must be', feedback)
        self.assertIn('Old One', calls[0]['contents'][0]['parts'][0]['text'])
        self.assertEqual(calls[0]['generationConfig']['responseMimeType'], 'application/json')

    def test_gives_up_after_three(self):
        bad = load_example(); bad['shots'] = bad['shots'][:10]
        urlopen, calls = self.gemini([json.dumps(bad)] * 3)
        with mock.patch('urllib.request.urlopen', urlopen), mock.patch('time.sleep'):
            with self.assertRaises(ValueError):
                writer.write_episode('KEY', 'av-007', '@h', self.HERO, models=['gemini-x'])
        self.assertEqual(len(calls), 3)

    def test_system_prompt_covers_rules(self):
        s = writer.SYSTEM
        for must in ('32–45', '22–34', '4.5', '10–15 %', '1–8 words', 'censor', 'WORD FOR WORD', 'INSERT', 'flash',
                     'TWIST ALLY', '"..."', 'before 2.0 s', 'Original stories only'):
            self.assertIn(must, s)


if __name__ == '__main__':
    unittest.main()
