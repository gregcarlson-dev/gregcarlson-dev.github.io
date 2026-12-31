"""Run: python3 -m unittest cobalt/tests/test_helper.py   Uses a fake phone (adb) and a fake WiFi adapter."""
import http.client, json, os, re, shlex, socket, subprocess, sys, tempfile, threading, time, unittest, zipfile
from pathlib import Path
APP = Path(__file__).resolve().parents[1] / 'app'; PORT = 18080
ADB = r'''#!/usr/bin/env python3
import sys,os
a=sys.argv[1:]; d=os.environ['FAKE']
if a==['devices']: print('List of devices attached\n127.0.0.1:5555\tdevice'); sys.exit()
a=a[3:]
if a[:1]==['cmd']: print('2 activities found:\n  Activity #0:\n    com.spotify.music/.MainActivity\n  Activity #1:\n    com.example.plain/com.example.plain.Main')
elif a[:2]==['pm','path']: print('package:'+d+'/'+a[2]+'.apk\npackage:'+d+'/split_config.apk')
elif a[:1]==['am']: open(d+'/asks','a').write(' '.join(a)+'\n'); print('Error: Activity not started, unable to resolve Intent' if 'plain' in a[7] else 'Starting: Intent { act=android.intent.action.SEND }')
elif a[:1]==['monkey']: print('Events injected: 1' if 'gone' not in a[2] else '** No activities found to run, monkey aborted.')
elif a[:1]==['dumpsys']: print("""MEDIA SESSION SERVICE
  Sessions Stack - have 2 sessions:
    old com.old.app/old (userId=0)
      package=com.old.app
      state=PlaybackState {state=PAUSED(2), position=0}
      metadata: size=3, description=Old Song, Old Artist, Album
    spotify-media-session com.spotify.music/spotify-media-session (userId=0)
      package=com.spotify.music
      state=PlaybackState {state=PLAYING(3), position=100}
      metadata: size=9, description=New Song, New Artist, New Album""")
elif a[:1]==['input']: open(d+'/keys','a').write(a[2]+'\n')
'''
AAPT = r'''#!/usr/bin/env python3
import sys
if 'spotify' in sys.argv[3]: print("application-label:'Spotify'\napplication-icon-160:'res/a.png'\napplication-icon-640:'res/b.png'\napplication-icon-65534:'res/c.xml'")
'''
class T(unittest.TestCase):
    @classmethod
    def setUpClass(c):
        c.d = Path(tempfile.mkdtemp()); b = c.d / 'bin'; b.mkdir()
        for n, s in (('adb', ADB), ('aapt', AAPT)): (b / n).write_text(s); (b / n).chmod(0o755)
        with zipfile.ZipFile(c.d / 'com.spotify.music.apk', 'w') as z: z.writestr('res/a.png', b'\x89PNGsmall'); z.writestr('res/b.png', b'\x89PNGbig')
        (c.d / 'www').symlink_to(APP / 'www')
        c.p = subprocess.Popen([sys.executable, str(APP / 'helper.py')], env={**os.environ, 'PATH': f"{b}:{os.environ['PATH']}", 'FAKE': str(c.d), 'COBALT_HOME': str(c.d), 'COBALT_PORT': str(PORT)}); time.sleep(.8)
        srv = socket.create_server(('127.0.0.1', 0)); c.elm = srv.getsockname()[1]
        def serve():
            s, _ = srv.accept()
            while (x := s.recv(99)): s.sendall(b'410C1A' if x.startswith(b'010C') else b'OK\r\r>'); time.sleep(.05); x.startswith(b'010C') and s.sendall(b'F8\r\r>')
        threading.Thread(target=serve, daemon=True).start()
    @classmethod
    def tearDownClass(c): c.p.terminate(); c.p.wait()
    def rq(self, path, body=None, **h):
        k = http.client.HTTPConnection('127.0.0.1', PORT, timeout=9); k.request('POST' if body is not None else 'GET', path, json.dumps(body) if body is not None else None, {'X-Head-Unit': '1', **{a.replace('_', '-'): v for a, v in h.items()}}); r = k.getresponse(); b = r.read()
        try: return r.status, json.loads(b)
        except ValueError: return r.status, b
    def test_page_and_health(self): self.assertIn(b'Cobalt Head Unit', self.rq('/')[1]); self.assertTrue(self.rq('/api/health')[1]['adb'])
    def test_apps_and_icons(self):
        self.assertEqual(self.rq('/api/apps')[1]['apps'], [{'pkg': 'com.example.plain', 'name': 'Plain'}, {'pkg': 'com.spotify.music', 'name': 'Spotify'}])
        self.assertEqual(self.rq('/api/icon?pkg=com.spotify.music')[1], b'\x89PNGbig'); self.assertEqual(self.rq('/api/icon?pkg=com.example.plain')[0], 404); self.assertEqual(self.rq('/api/icon?pkg=../../etc')[0], 400)
    def test_launch(self):
        self.assertEqual(self.rq('/api/launch', {'pkg': 'com.spotify.music'})[0], 200); self.assertEqual(self.rq('/api/launch', {'pkg': 'com.gone.app'})[0], 404)
        for bad in ('x; rm -rf /', '$(id)', '', None, 'com.a b'): self.assertEqual(self.rq('/api/launch', {'pkg': bad})[0], 400)
    def test_ask_hands_text_to_an_app(self):
        evil = "what's up; rm -rf / $(id) `id`"; r = self.rq('/api/ask', {'pkg': 'com.spotify.music', 'text': evil}); self.assertEqual(r, (200, {'ok': True, 'sent': True}))
        line = (self.d / 'asks').read_text().splitlines()[-1]; self.assertEqual(shlex.split(line)[-2], evil)  # the phone's shell sees one harmless piece of text
        self.assertEqual(self.rq('/api/ask', {'pkg': 'com.example.plain', 'text': 'hi'})[1]['sent'], False); self.assertEqual(self.rq('/api/ask', {'pkg': 'x; id', 'text': 'hi'})[0], 400)
    def test_music(self):
        m = self.rq('/api/media')[1]; self.assertEqual((m['title'], m['artist'], m['playing']), ('New Song', 'New Artist', True)); self.rq('/api/media', {'key': 'next'}); self.assertIn('87', (self.d / 'keys').read_text())
    def test_other_sites_are_refused(self):
        self.assertEqual(self.rq('/api/apps', X_Head_Unit='')[0], 403); self.assertEqual(self.rq('/api/apps', Host='evil.example:18080')[0], 403); self.assertEqual(self.rq('/api/icon?pkg=com.spotify.music', Sec_Fetch_Site='cross-site')[0], 403)
    def test_proxy_only_reaches_the_list(self):
        for u in ('http://api.weather.gov/', 'https://evil.example/', 'https://127.0.0.1/', 'file:///etc/passwd', 'https://api.weather.gov@evil.example/', 'https://api.weather.gov:8443/'): self.assertEqual(self.rq('/api/proxy?u=' + u)[0], 403, u)
    def test_wifi_adapter(self):
        self.assertEqual(self.rq('/api/elm/open', {'host': '8.8.8.8', 'port': 35000})[0], 400); self.assertEqual(self.rq('/api/elm/open', {'host': '127.0.0.1', 'port': self.elm})[0], 200)
        self.assertEqual(self.rq('/api/elm/send', {'cmd': 'ATZ'})[0], 200); self.assertIn('410C1AF8', self.rq('/api/elm/send', {'cmd': '010C'})[1]['raw'])
        for bad in ('04', '0804', '2F', 'ATZ\r04'): self.assertEqual(self.rq('/api/elm/send', {'cmd': bad})[0], 400, bad)
    def test_every_catalog_source_is_allowed(self):
        src = (APP / 'helper.py').read_text(); js = ''.join((APP / f'www/js/{n}.js').read_text() for n in ('catalog', 'more'))
        for h in set(re.findall(r"c\.get\([`'(]*https://([a-z0-9.\-]+)", js)): self.assertIn(f"'{h}'", src, h)
    def test_crashed_screen_is_noticed(self):
        sys.path.insert(0, str(APP)); import helper as h; now = 1e6
        h.beat({'s': 'here'}); h.BEAT['t'] = now; self.assertFalse(h.crashed(now + 30, 5)); self.assertTrue(h.crashed(now + 50, 5))
        self.assertFalse(h.crashed(now + 500, 400)); self.assertEqual(h.BEAT['t'], now + 500)  # the phone was asleep
        h.beat({'s': 'away'}); h.BEAT['t'] = now; self.assertFalse(h.crashed(now + 500, 5))  # you left the page
        h.beat({'s': 'here'}); h.BEAT['t'] = now; h.TRIES[:] = [now, now, now]; self.assertFalse(h.crashed(now + 60, 5)); h.TRIES.clear(); self.assertEqual(self.rq('/api/beat', {'s': 'here'})[0], 200)
    def test_file_list_is_complete(self):
        l = set((APP / 'files.txt').read_text().split()); have = {'helper.py'} | {str(p.relative_to(APP)) for p in (APP / 'www').rglob('*') if p.is_file() and p.name != 'package.json'}; self.assertEqual(l, have)
if __name__ == '__main__': unittest.main()
