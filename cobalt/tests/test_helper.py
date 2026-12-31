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
elif a[:1]==['monkey']: open(d+'/front','w').write(a[2]); print('Events injected: 1' if 'gone' not in a[2] else '** No activities found to run, monkey aborted.')
elif a==['dumpsys','telephony.registry']: s=open(d+'/call').read() if os.path.exists(d+'/call') else '0'; print('  Phone Id=0\n    mCallState='+s+'\n    mCallIncomingNumber='+('' if s!='1' else '+15550101')+'\n')
elif a==['dumpsys','activity','activities']: print('  topResumedActivity=ActivityRecord{abc u0 '+(open(d+'/front').read() if os.path.exists(d+'/front') else 'com.android.chrome')+'/.Main t12}')
elif a[:1]==['settings']: open(d+'/set','a').write(' '.join(a)+'\n')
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
elif a[:1]==['input']:
    open(d+'/keys','a').write(a[2]+'\n')
    if a[2] in ('5','6'): open(d+'/call','w').write('2' if a[2]=='5' else '0')
'''
AAPT = r'''#!/usr/bin/env python3
import sys
if 'spotify' in sys.argv[3]: print("application-label:'Spotify'\napplication-icon-160:'res/a.png'\napplication-icon-640:'res/b.png'\napplication-icon-65534:'res/c.xml'")
'''
TERMUX = r'''#!/usr/bin/env python3
import sys,os,json,time
n=os.path.basename(sys.argv[0]); a=sys.argv[1:]; d=os.environ['FAKE']; now=time.strftime('%Y-%m-%d %H:%M:%S')
if os.path.exists(d+'/deny'): print(json.dumps({'error':'Please grant the following permission'})); sys.exit()
if n=='termux-sms-list': print(json.dumps([{'threadid':1,'type':'inbox','read':False,'sender':'Mom','number':'+1 555-010-0100','received':'2026-12-31 10:00','body':'Line one\nline "two"'},{'threadid':1,'type':'sent','read':True,'number':'5550100100','received':'2026-12-31 10:05','body':'On my way'},{'threadid':2,'type':'inbox','read':True,'number':'72727','received':'2026-12-30 09:00','body':'Code 123'}]))
elif n=='termux-call-log': print(json.dumps([{'name':'UNKNOWN_CALLER','phone_number':'5550177','type':'MISSED','date':'2026-12-31 08:00:00','duration':'00:00'},{'name':'Mom','phone_number':'5550100100','type':'INCOMING','date':'2026-12-31 09:00:00','duration':'01:02:03'}]))
elif n=='termux-contact-list': print(json.dumps([{'name':'Mom','number':'(555) 010-0100'},{'name':'Mom','number':'555-010-0100'},{'name':'Alex','number':'5550101'}]))
elif n=='termux-notification-list': print(open(d+'/shade').read() if os.path.exists(d+'/shade') else '[]')
elif n=='termux-sms-send': open(d+'/sent','a').write(json.dumps([a,sys.stdin.read()])+'\n')
elif n=='termux-telephony-call': open(d+'/dialed','a').write(a[0]+'\n'); open(d+'/call','w').write('2'); open(d+'/front','w').write('com.samsung.android.incallui')
'''
class T(unittest.TestCase):
    @classmethod
    def setUpClass(c):
        c.d = Path(tempfile.mkdtemp()); b = c.d / 'bin'; b.mkdir()
        for n, s in (('adb', ADB), ('aapt', AAPT)): (b / n).write_text(s); (b / n).chmod(0o755)
        for n in ('sms-list', 'call-log', 'contact-list', 'notification-list', 'sms-send', 'telephony-call'): (b / ('termux-' + n)).write_text(TERMUX); (b / ('termux-' + n)).chmod(0o755)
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
    def test_texts_calls_and_contacts(self):
        t = self.rq('/api/phone/threads')[1]['threads']; self.assertEqual([len(x['msgs']) for x in t], [2, 1]); self.assertEqual((t[0]['name'], t[0]['unread'], t[0]['msgs'][1]['me'], t[0]['msgs'][0]['b']), ('Mom', 1, 1, 'Line one\nline "two"'))
        c = self.rq('/api/phone/calls')[1]['calls']; self.assertEqual((c[0]['name'], c[0]['d'], c[1]['name'], c[1]['type']), ('Mom', 3723, '', 'missed')); self.assertEqual([x['name'] for x in self.rq('/api/phone/contacts')[1]['contacts']], ['Alex', 'Mom'])
        (self.d / 'deny').touch(); self.assertEqual(self.rq('/api/phone/threads')[0], 403); (self.d / 'deny').unlink()
    def test_calling_answering_and_hanging_up(self):
        k = self.d / 'keys'; k.write_text(''); self.assertEqual(self.rq('/api/phone/end', {})[0], 200); self.assertEqual(k.read_text(), '')  # never presses End without a call: that would lock the phone
        self.assertEqual(self.rq('/api/phone/answer', {})[0], 409); (self.d / 'call').write_text('1'); s = self.rq('/api/phone/state')[1]['call']; self.assertEqual((s['state'], s['number']), ('ringing', '+15550101'))
        self.assertEqual(self.rq('/api/phone/answer', {})[0], 200); self.assertEqual(self.rq('/api/phone/state')[1]['call']['state'], 'active'); self.rq('/api/phone/end', {}); self.assertEqual(k.read_text(), '5\n6\n'); time.sleep(6.5); (self.d / 'front').write_text('com.android.chrome')
        self.assertEqual(self.rq('/api/phone/call', {'number': '(555) 010-0100'})[0], 200); time.sleep(2.2); self.assertEqual((self.d / 'dialed').read_text(), '5550100100\n'); self.assertEqual((self.d / 'front').read_text(), 'com.android.chrome'); self.rq('/api/phone/end', {})
        for bad in ('', '1; rm -rf /', 'abc', '$(reboot)', '9' * 25): self.assertEqual(self.rq('/api/phone/call', {'number': bad})[0], 400, bad)
        self.rq('/api/phone/call', {'number': '911'}); self.assertNotIn('911', (self.d / 'dialed').read_text()); self.assertIn('DIAL', (self.d / 'asks').read_text())
    def test_sending_a_text(self):
        self.assertEqual(self.rq('/api/phone/sms', {'number': '555-0101', 'text': "It's $5 & `ok`"})[0], 200); self.assertEqual(json.loads((self.d / 'sent').read_text().splitlines()[-1]), [['-n', '5550101'], "It's $5 & `ok`"]); self.assertEqual(self.rq('/api/phone/sms', {'number': '5550101', 'text': ' '})[0], 400)
        self.assertEqual(self.rq('/api/phone/sms', {'number': '5550101', 'text': 'x'}, Sec_Fetch_Site='cross-site')[0], 403)
    def test_new_texts_come_from_the_shade(self):
        (self.d / 'shade').write_text(json.dumps([{'id': 1, 'key': 'k1', 'packageName': 'com.google.android.apps.messaging', 'title': 'Alex', 'content': 'Here', 'when': '2026-12-31 11:00:00'}, {'id': 2, 'key': 'k2', 'packageName': 'com.some.game', 'title': 'Play', 'content': 'Now', 'when': '2026-12-31 11:30:00'}])); time.sleep(2.2)
        m = self.rq('/api/phone/state')[1]['msg']; self.assertEqual((m['name'], m['b']), ('Alex', 'Here')); (self.d / 'shade').unlink()
    def test_popups_are_put_back(self):
        f = self.d / 'set'; self.rq('/api/beat', {'s': 'here', 'quiet': True}); self.rq('/api/beat', {'s': 'here', 'quiet': True}); self.assertEqual(f.read_text().split()[-1], '0'); self.assertEqual(len(f.read_text().splitlines()), 1); self.rq('/api/beat', {'s': 'away', 'quiet': True}); self.assertEqual(f.read_text().split()[-1], '1')
    def test_crashed_screen_is_noticed(self):
        sys.path.insert(0, str(APP)); import helper as h; now = 1e6
        h.beat({'s': 'here'}); h.BEAT['t'] = now; self.assertFalse(h.crashed(now + 30, 5)); self.assertTrue(h.crashed(now + 50, 5))
        self.assertFalse(h.crashed(now + 500, 400)); self.assertEqual(h.BEAT['t'], now + 500)  # the phone was asleep
        h.beat({'s': 'away'}); h.BEAT['t'] = now; self.assertFalse(h.crashed(now + 500, 5))  # you left the page
        h.beat({'s': 'here'}); h.BEAT['t'] = now; h.TRIES[:] = [now, now, now]; self.assertFalse(h.crashed(now + 60, 5)); h.TRIES.clear(); self.assertEqual(self.rq('/api/beat', {'s': 'here'})[0], 200)
    def test_file_list_is_complete(self):
        l = set((APP / 'files.txt').read_text().split()); have = {'helper.py'} | {str(p.relative_to(APP)) for p in (APP / 'www').rglob('*') if p.is_file() and p.name != 'package.json'}; self.assertEqual(l, have)
if __name__ == '__main__': unittest.main()
