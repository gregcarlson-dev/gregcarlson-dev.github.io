#!/usr/bin/env python3
"""Cobalt Head Unit phone helper (runs in Termux). Version 2.2.0

Serves the dashboard at http://127.0.0.1:8080 and gives it the few things a web page can't do alone:
list and open apps, control phone music, reach WiFi OBD adapters, and fetch the API sources that block web pages.

Safety: it only listens on this phone, refuses requests that come from other websites, only fetches
from the sources in ALLOW, and only talks to adapters on a private network address."""
import io, ipaddress, json, os, re, shlex, socket, subprocess, sys, threading, time, zipfile, base64
from concurrent.futures import ThreadPoolExecutor
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener

VERSION = '2.2.0'
HOME = os.environ.get('COBALT_HOME', os.path.expanduser('~/cobalt')); WWW = os.path.join(HOME, 'www')
PORT = int(os.environ.get('COBALT_PORT', '8080')); HOSTS = {f'127.0.0.1:{PORT}', f'localhost:{PORT}'}
ALLOW = {'aa.usno.navy.mil', 'api-v2.hearthis.at', 'api-web.nhle.com', 'api.adsb.lol', 'api.adviceslip.com', 'api.alternative.me', 'api.bls.gov', 'api.chess.com', 'api.citybik.es', 'api.datamuse.com', 'api.dictionaryapi.dev', 'api.fda.gov', 'api.fiscaldata.treasury.gov', 'api.github.com', 'api.gold-api.com', 'api.jolpi.ca', 'api.nobelprize.org', 'api.scryfall.com', 'api.sunrisesunset.io', 'api.thecatapi.com', 'api.tidesandcurrents.noaa.gov', 'api.tvmaze.com', 'api.zippopotam.us', 'bible-api.com', 'catfact.ninja', 'commons.wikimedia.org', 'corporatebs-generator.sameerkumar.website', 'corquaid.github.io', 'dev.to', 'developer.nlr.gov', 'developer.nps.gov', 'dog.ceo', 'en.wikivoyage.org', 'game.dientuductho.com', 'images-api.nasa.gov', 'ipwho.is', 'itunes.apple.com', 'livetrafficcam.com', 'macrostrat.org', 'marine-api.open-meteo.com', 'mempool.space', 'oilandmiles.com', 'open.er-api.com', 'openaccess-api.clevelandart.org', 'openlibrary.org', 'paleobiodb.org', 'randomfox.ca', 'rss.applemarketingtools.com', 'services3.arcgis.com', 'sportscore.com', 'statsapi.mlb.com', 'uselessfacts.jsph.pl', 'v2.jokeapi.dev', 'www.cheapshark.com', 'www.federalregister.gov', 'www.fema.gov', 'www.gamerpower.com', 'www.hebcal.com', 'www.nhc.noaa.gov', 'www.refugerestrooms.org', 'www.saferproducts.gov', 'www.themealdb.com', 'www.thesportsdb.com', 'xkcd.com', 'yesno.wtf',
         'api.open-meteo.com', 'air-quality-api.open-meteo.com', 'api.weather.gov', 'api.rainviewer.com', 'celestrak.org', 'services.swpc.noaa.gov',
         'll.thespacedevs.com', 'api.nasa.gov', 'www.fueleconomy.gov', 'overpass-api.de', 'overpass.private.coffee', 'photon.komoot.io', 'nominatim.openstreetmap.org', 'routing.openstreetmap.de', 'epqs.nationalmap.gov',
         'hazards.fema.gov', 'api.nhtsa.gov', 'vpic.nhtsa.dot.gov', 'api.bigdatacloud.net', 'en.wikipedia.org', 'earthquake.usgs.gov', 'api.inaturalist.org',
         'api.waterdata.usgs.gov', 'app.ticketmaster.com', 'api.seatgeek.com', 'date.nager.at', 'hn.algolia.com', 'api.spaceflightnewsapi.net', 'icanhazdadjoke.com',
         'opentdb.com', 'api.coingecko.com', 'api.frankfurter.dev', 'all.api.radio-browser.info', 'de1.api.radio-browser.info', 'de2.api.radio-browser.info', 'fi1.api.radio-browser.info'}
# eBay is reached only through ebay() below, never through the open proxy.
PKG = re.compile(r'[A-Za-z][\w]*(\.[\w]+)+'); LOCK = threading.Lock(); DEV = {'id': None, 't': 0}; ELM = {'s': None}; ELOCK = threading.Lock(); TOKEN = {}
NOT_PAIRED = 'App control isn’t paired. In Termux, run: bash ~/cobalt/pair.sh'


class Oops(Exception):
    def __init__(self, code, msg): self.code, self.msg = code, msg


def run(cmd, timeout=20):
    try: return subprocess.run(cmd, capture_output=True, text=True, errors='replace', timeout=timeout).stdout
    except Exception: return ''


def attached():
    for line in run(['adb', 'devices']).splitlines()[1:]:
        if line.strip().endswith('\tdevice'): return line.split('\t')[0]


def device():
    if DEV['id'] and time.time() - DEV['t'] < 8: return DEV['id']
    d = attached()
    if not d:  # the port changes after a restart: find it again on this phone and reconnect
        for m in re.finditer(r'_adb-tls-connect\._tcp\.?\s+[\d.]+:(\d+)', run(['adb', 'mdns', 'services'])):
            run(['adb', 'connect', '127.0.0.1:' + m.group(1)], 8); d = attached()
            if d: break
    DEV.update(id=d, t=time.time()); return d


def sh(*args, timeout=20):
    d = device()
    if not d: raise Oops(503, NOT_PAIRED)
    return run(['adb', '-s', d, 'shell'] + list(args), timeout)


# ---------- apps ----------
def load(name):
    try:
        with open(os.path.join(HOME, name)) as f: return json.load(f)
    except Exception: return {}


def badge(pkg):
    path = next((l[8:] for l in sh('pm', 'path', pkg).splitlines() if l.startswith('package:') and 'split_' not in l), None)
    return (path, run(['aapt', 'dump', 'badging', path], 30)) if path else (None, '')


def label(pkg):
    m = re.search(r"application-label(?:-en[^:]*)?:'([^']+)'", badge(pkg)[1])
    if m: return m.group(1)
    skip = {'com', 'org', 'net', 'android', 'app', 'apps', 'mobile', 'client', 'google', 'samsung', 'sec', 'main'}
    parts = [x for x in pkg.split('.') if x not in skip]
    return (parts[-1] if parts else pkg).replace('_', ' ').title()


def apps():
    out = sh('cmd', 'package', 'query-activities', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER')
    pkgs = sorted({m.group(1) for m in re.finditer(r'^\s*([A-Za-z][\w.]+)/[\w.$]+\s*$', out, re.M)})
    with LOCK:
        cache = load('labels.json'); new = [p for p in pkgs if p not in cache]
        if new:
            with ThreadPoolExecutor(6) as ex: cache.update(zip(new, ex.map(label, new)))
            with open(os.path.join(HOME, 'labels.json'), 'w') as f: json.dump(cache, f)
    return sorted(({'pkg': p, 'name': cache[p]} for p in pkgs), key=lambda a: a['name'].lower())


def icon(pkg):
    d = os.path.join(HOME, 'icons'); f = os.path.join(d, pkg); os.makedirs(d, exist_ok=True)
    if os.path.exists(f):
        with open(f, 'rb') as h: return h.read()
    path, b = badge(pkg); data = b''
    try:
        with zipfile.ZipFile(path) as z:
            names = [n for _, n in sorted(((int(a), n) for a, n in re.findall(r"application-icon-(\d+):'([^']+)'", b) if int(a) < 60000), reverse=True)]
            names += sorted((n for n in z.namelist() if re.search(r'mipmap.*/ic_launcher(_round)?\.(png|webp)$', n)), key=lambda n: -z.getinfo(n).file_size)
            n = next((n for n in names if n.endswith(('.png', '.webp'))), None)
            if n: data = z.read(n)
    except Exception: pass
    with open(f, 'wb') as h: h.write(data)  # an empty file means "no picture", so it isn't searched for again
    return data


def launch(pkg):
    if not PKG.fullmatch(pkg or ''): raise Oops(400, 'That isn’t a valid app name.')
    out = sh('monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1')
    if 'aborted' in out or 'No activities' in out: raise Oops(404, 'That app couldn’t be opened. It may have been uninstalled.')
    return {'ok': True}


def ask(d):  # share a question with an app you picked, the same way Android's Share button does
    pkg, t = d.get('pkg'), re.sub(r'[\x00-\x1f]+', ' ', str(d.get('text') or '')).strip()[:1000]
    if not PKG.fullmatch(pkg or ''): raise Oops(400, 'That isn’t a valid app name.')
    if not t: return {**launch(pkg), 'sent': False}
    out = sh('am', 'start', '-a', 'android.intent.action.SEND', '-t', 'text/plain', '-p', pkg, '--es', 'android.intent.extra.TEXT', shlex.quote(t), '2>&1')
    if 'Starting' in out and 'rror' not in out.replace(t, ''): return {'ok': True, 'sent': True}
    return {**launch(pkg), 'sent': False}


# ---------- phone music ----------
def parse_media(txt):
    best = None
    for block in re.split(r'\n(?=\s{2,}\S.*? \S+/\S* \(userId=)|\n(?=\s+\S+ [\w.]+/[\w.]+)', txt):
        pkg = re.search(r'package=([\w.]+)', block); st = re.search(r'state=PlaybackState\s*\{state=(?:([A-Z]+)\()?(\d+)', block); ds = re.search(r'metadata:.*?description=(.*)', block)
        if not (pkg and st): continue
        t = [x.strip() for x in ds.group(1).split(', ')] if ds else []; t = [x for x in t if x and x != 'null']
        r = {'pkg': pkg.group(1), 'playing': st.group(2) == '3', 'title': t[0] if t else '', 'artist': t[1] if len(t) > 1 else ''}
        if r['playing'] and r['title']: best = r; break
        if r['title'] and not best: best = r
    if not best: return {'playing': False, 'title': '', 'artist': '', 'app': ''}
    best['app'] = load('labels.json').get(best['pkg'], ''); return best


def media_key(k):
    code = {'play': '85', 'next': '87', 'previous': '88'}.get(k)
    if not code: raise Oops(400, 'Unknown music control.')
    sh('input', 'keyevent', code); return {'ok': True}


# ---------- internet sources ----------
class SameList(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check(newurl); return super().redirect_request(req, fp, code, msg, headers, newurl)


def check(u):
    p = urlparse(u)
    if p.scheme != 'https' or p.hostname not in ALLOW or p.port not in (None, 443): raise Oops(403, 'That source isn’t on the head unit’s list.')


def fetch(url, data=None, headers=None):
    h = {'User-Agent': f'CobaltHeadUnit/{VERSION} (github.com/gregcarlson-dev)', 'Accept': 'application/json, text/plain, */*', **(headers or {})}
    try:
        with build_opener(SameList).open(Request(url, data=data, headers=h), timeout=20) as r: return r.status, r.headers.get('Content-Type', 'application/json'), r.read(8_000_000)
    except HTTPError as e: return e.code, 'application/json', b'{}'
    except Oops: raise
    except Exception: raise Oops(502, 'The source couldn’t be reached.')


class NoFollow(HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None


def icy(u):  # the song name a radio stream sends inside its audio
    p = urlparse(u)
    if p.scheme not in ('http', 'https') or not p.hostname: raise Oops(400, 'That isn’t a radio address.')
    try: ips = {i[4][0] for i in socket.getaddrinfo(p.hostname, p.port or 443)}
    except OSError: raise Oops(502, 'That station can’t be reached.')
    if any(not ipaddress.ip_address(i).is_global for i in ips): raise Oops(403, 'That address isn’t a public radio station.')
    try:
        with build_opener(NoFollow).open(Request(u, headers={'Icy-MetaData': '1', 'User-Agent': 'CobaltHeadUnit/' + VERSION}), timeout=8) as r:
            n = int(r.headers.get('icy-metaint') or 0)
            if not 0 < n <= 65536: return {'title': ''}
            for _ in range(3):
                r.read(n); size = r.read(1); b = r.read(size[0] * 16) if size and size[0] else b''
                m = re.search(rb"StreamTitle='(.*?)';", b, re.S)
                if m: return {'title': m.group(1).decode('utf-8', 'replace').strip()[:200]}
    except (OSError, ValueError): pass
    return {'title': ''}


def ebay(d):
    cid, sec, q = str(d.get('id', '')), str(d.get('secret', '')), str(d.get('q', ''))[:100]
    if not (cid and sec and q): raise Oops(400, 'Add your eBay keys and a part to search.')
    if TOKEN.get('id') != cid or TOKEN.get('until', 0) < time.time():
        code, _, b = fetch('https://api.ebay.com/identity/v1/oauth2/token', urlencode({'grant_type': 'client_credentials', 'scope': 'https://api.ebay.com/oauth/api_scope'}).encode(),
                           {'Authorization': 'Basic ' + base64.b64encode(f'{cid}:{sec}'.encode()).decode(), 'Content-Type': 'application/x-www-form-urlencoded'})
        if code != 200: raise Oops(401, 'eBay didn’t accept those keys.')
        j = json.loads(b); TOKEN.update(id=cid, tok=j['access_token'], until=time.time() + int(j.get('expires_in', 7200)) - 120)
    code, _, b = fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + urlencode({'q': q, 'limit': 20}), None, {'Authorization': 'Bearer ' + TOKEN['tok'], 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US'})
    if code != 200: raise Oops(502, f'eBay answered with error {code}.')
    return json.loads(b)


# ---------- WiFi OBD adapters ----------
def elm_open(d):
    try: ip = ipaddress.ip_address(d.get('host', '')); port = int(d.get('port', 35000))
    except Exception: raise Oops(400, 'Enter the adapter’s address like 192.168.0.10:35000.')
    if not ip.is_private or not 0 < port < 65536: raise Oops(400, 'The adapter must be on a private network address.')
    with ELOCK:
        if ELM['s']: ELM['s'].close()
        ELM['s'] = None
        try: ELM['s'] = socket.create_connection((str(ip), port), 5)
        except OSError: raise Oops(502, 'No adapter answered there. Is the phone on the adapter’s WiFi?')
    return {'ok': True}


def elm_send(d):
    cmd = str(d.get('cmd', '')).upper()
    # Read-only: AT setup commands and OBD read services 01, 02, 03, 07, 09 and 0A. Never 04 (clear) or 08 (control).
    if not re.fullmatch(r'(AT[ A-Z0-9]{1,12}|0[12379A][0-9A-F ]{0,14})', cmd): raise Oops(400, 'That command isn’t allowed.')
    with ELOCK:
        s = ELM['s']
        if not s: raise Oops(409, 'The adapter isn’t connected.')
        try:
            s.setblocking(False)
            try:
                while s.recv(4096): pass
            except BlockingIOError: pass
            s.settimeout(min(max(int(d.get('ms', 3000)), 200), 15000) / 1000); s.sendall((cmd + '\r').encode()); buf = b''
            while b'>' not in buf and len(buf) < 65536:
                c = s.recv(4096)
                if not c: raise OSError
                buf += c
            return {'raw': buf.decode('ascii', 'ignore').replace('>', '')}
        except OSError: s.close(); ELM['s'] = None; raise Oops(504, 'The adapter stopped answering.')


def elm_close(_=None):
    with ELOCK:
        if ELM['s']: ELM['s'].close()
        ELM['s'] = None
    return {'ok': True}


# ---------- calls and texts ----------
# Texts, contacts and the call list come from Termux:API, which only answers after you allow each one on the phone.
# Ringing, answering and hanging up use the paired app control. Nothing here is written to disk or sent anywhere.
TALK = {'com.google.android.apps.messaging', 'com.samsung.android.messaging', 'com.android.mms', 'com.whatsapp', 'org.thoughtcrime.securesms', 'com.facebook.orca', 'org.telegram.messenger'}
CALLER = {'com.samsung.android.incallui', 'com.google.android.dialer', 'com.android.incallui', 'com.android.dialer', 'com.samsung.android.dialer', 'com.android.server.telecom'}
FRONT = {'pkg': None}; NOTES = {'t': 0.0, 'l': []}; QUIET = os.path.join(HOME, 'quiet')
WAITING = 'The phone hasn’t allowed this yet.'


def tapi(*cmd, stdin=None, timeout=15):
    try: r = subprocess.run(list(cmd), capture_output=True, text=True, errors='replace', timeout=timeout, input=stdin)
    except FileNotFoundError: raise Oops(503, 'Termux:API isn’t installed. Install it from F-Droid, then run the setup line again.')
    except subprocess.TimeoutExpired: raise Oops(504, WAITING + ' Look for a box asking to allow it.')
    return r.stdout.strip()


def tjson(*cmd, timeout=15):
    out = tapi(*cmd, timeout=timeout)
    try: j = json.loads(out)
    except ValueError: raise Oops(403, WAITING)
    if isinstance(j, dict) and j.get('error'): raise Oops(403, WAITING)
    return j if isinstance(j, list) else []


def stamp(s):  # '2026-12-31 11:05' or milliseconds
    if isinstance(s, (int, float)) or str(s).isdigit(): return int(s)
    for f in ('%Y-%m-%d %H:%M:%S', '%Y-%m-%d %H:%M'):
        try: return int(time.mktime(time.strptime(str(s), f)) * 1000)
        except ValueError: pass
    return 0


def tail10(n): return re.sub(r'\D', '', str(n or ''))[-10:]


def threads():
    by = {}
    for m in tjson('termux-sms-list', '-t', 'all', '-l', '300', timeout=25):
        n = m.get('number') or m.get('address') or ''; k = tail10(n) or n; t = by.setdefault(k, {'name': '', 'number': n, 'msgs': [], 'unread': 0}); me = m.get('type') in ('sent', 'outbox', 'queued')
        if m.get('sender') and not me: t['name'] = m['sender'] if tail10(m['sender']) != k else ''
        t['msgs'].append({'me': int(me), 't': stamp(m.get('received') or m.get('date') or 0), 'b': str(m.get('body') or '')[:2000]}); t['unread'] += 0 if me or m.get('read', True) else 1
    for t in by.values(): t['msgs'] = sorted(t['msgs'], key=lambda m: m['t'])[-60:]
    return {'threads': sorted(by.values(), key=lambda t: -t['msgs'][-1]['t'])[:60]}


def calls():
    kind = {'INCOMING': 'in', 'OUTGOING': 'out', 'MISSED': 'missed', 'REJECTED': 'missed'}; out = []
    for c in tjson('termux-call-log', '-l', '60'):
        d = 0
        for x in str(c.get('duration') or '0').split(':'): d = d * 60 + int(x or 0)
        n = c.get('name') or ''; out.append({'name': '' if n == 'UNKNOWN_CALLER' else n, 'number': c.get('phone_number') or '', 'type': kind.get(c.get('type'), 'in'), 't': stamp(c.get('date') or 0), 'd': d})
    return {'calls': sorted(out, key=lambda c: -c['t'])}


def contacts():
    seen, out = set(), []
    for c in sorted(tjson('termux-contact-list', timeout=25), key=lambda c: str(c.get('name', '')).lower()):
        k = (c.get('name'), tail10(c.get('number')))
        if c.get('name') and k[1] and k not in seen: seen.add(k); out.append({'name': c['name'], 'number': c['number']})
    return {'contacts': out}


def notes():  # what the phone's notification shade shows, read at most every 2 seconds
    if time.time() - NOTES['t'] > 2:
        try: NOTES['l'] = tjson('termux-notification-list', timeout=6)
        except Oops: NOTES['l'] = []
        NOTES['t'] = time.time()
    return NOTES['l']


def call_state():
    try: s = sh('dumpsys', 'telephony.registry', timeout=6)
    except Oops: return {'state': 'idle'}
    st = [int(x) for x in re.findall(r'mCallState=(\d)', s)]; st = 1 if 1 in st else 2 if 2 in st else 0
    if not st: return {'state': 'idle'}
    n = next((x for x in re.findall(r'mCallIncomingNumber=([+\d]+)', s) if x), ''); name = ''
    for x in notes():
        if x.get('packageName') in CALLER and x.get('title'): name = str(x['title']).strip()[:80]; break
    if name and len(re.sub(r'\D', '', name)) >= 7: n, name = n or name, ''
    return {'state': 'ringing' if st == 1 else 'active', 'number': n, 'name': '' if re.fullmatch(r'(incoming|ongoing|dialing|call).*', name, re.I) else name}


def phone_state():
    m = None
    for x in notes():
        if x.get('packageName') in TALK and x.get('title') and x.get('content'):
            t = stamp(x.get('when') or 0)
            if not m or t > m['t']: m = {'id': f"{x.get('key') or x.get('id')}|{t}|{x['content']}"[:300], 'name': str(x['title'])[:80], 'number': '', 'b': str(x['content'])[:600], 't': t}
    if m and len(re.sub(r'\D', '', m['name'])) >= 7: m.update(number=m['name'], name='')
    return {'call': call_state(), 'msg': m}


def number(d):
    n = re.sub(r'[\s().-]', '', str(d.get('number') or ''))
    if not re.fullmatch(r'\+?[\d*#]{2,20}', n): raise Oops(400, 'That isn’t a phone number.')
    return n


def in_front():
    m = re.search(r'(?:topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*? ([\w.]+)/', sh('dumpsys', 'activity', 'activities')); return m.group(1) if m else None


def come_back():  # the phone's own call screen opens over everything: bring the head unit back to the front
    pkg = FRONT['pkg']
    if not pkg: return
    for wait in (1.2, 1.8, 3):
        time.sleep(wait)
        try:
            if in_front() != pkg: sh('monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1')
        except Oops: return


def hold_front():
    try: FRONT['pkg'] = in_front()
    except Oops: FRONT['pkg'] = None
    threading.Thread(target=come_back, daemon=True).start()


def call(d):
    n = number(d)
    if n in ('911', '112', '999'): return emergency()
    hold_front(); tapi('termux-telephony-call', n); return {'ok': True}


def emergency(_=None): sh('am', 'start', '-a', 'android.intent.action.DIAL', '-d', 'tel:911'); return {'ok': True}


def answer():
    if call_state()['state'] != 'ringing': raise Oops(409, 'Nobody is calling.')
    hold_front(); sh('input', 'keyevent', '5'); return {'ok': True}


def end():
    if call_state()['state'] == 'idle': return {'ok': True}  # with no call, this key would turn the screen off
    sh('input', 'keyevent', '6'); return {'ok': True}


def sms(d):
    n, t = number(d), str(d.get('text') or '').strip()
    if not t or len(t) > 1000: raise Oops(400, 'Write a message of up to 1,000 characters.')
    out = tapi('termux-sms-send', '-n', n, stdin=t, timeout=20)
    if 'error' in out.lower(): raise Oops(403, 'The phone hasn’t allowed sending texts yet.')
    return {'ok': True}


def phone_setup():  # each of these makes the phone show its own Allow box the first time
    for c in (('termux-sms-list', '-l', '1'), ('termux-contact-list',), ('termux-call-log', '-l', '1')):
        try: tapi(*c, timeout=30)
        except Oops as e:
            if e.code == 503: raise
    return {'ok': True}


def quiet(on):  # the phone's floating pop-ups, off only while the head unit is on screen
    if on == os.path.exists(QUIET): return
    try: sh('settings', 'put', 'global', 'heads_up_notifications_enabled', '0' if on else '1')
    except Oops: return
    if on: open(QUIET, 'w').close()
    else: os.remove(QUIET)


# ---------- bring the screen back if the browser crashes ----------
BEAT = {'s': '', 't': 0.0}; TRIES = []


def beat(d):
    BEAT.update(s='here' if d.get('s') == 'here' else 'away', t=time.time()); quiet(BEAT['s'] == 'here' and d.get('quiet') is True); return {'ok': True}


def crashed(now, gap):  # the page checks in every 10 seconds while it's on screen, and says so when you leave it
    if gap > 20: BEAT['t'] = now; return False  # the phone itself was asleep
    TRIES[:] = [t for t in TRIES if now - t < 600]
    return BEAT['s'] == 'here' and now - BEAT['t'] > 45 and len(TRIES) < 3


def reopen():
    url = f'http://127.0.0.1:{PORT}/'
    try: d = device()
    except Exception: d = None
    if d: run(['adb', '-s', d, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url], 15)
    else: run(['termux-open-url', url], 15)


def lookout():
    last = time.time(); quiet(False)
    while True:
        time.sleep(5); now = time.time(); gap, last = now - last, now
        if now - BEAT['t'] > 40: quiet(False)
        if crashed(now, gap): TRIES.append(now); BEAT['t'] = now; print('screen stopped answering, reopening it', file=sys.stderr); reopen()


class H(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml'}
    def __init__(self, *a, **k): super().__init__(*a, directory=WWW, **k)
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('X-Content-Type-Options', 'nosniff'); self.send_header('Cache-Control', 'no-cache'); super().end_headers()
    def out(self, code, body, ct='application/json'):
        b = body if isinstance(body, bytes) else json.dumps(body).encode(); self.send_response(code); self.send_header('Content-Type', ct); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def guard(self, img=False):  # only this page may ask: blocks other websites and DNS tricks
        if self.headers.get('Host') not in HOSTS: raise Oops(403, 'Wrong address.')
        if self.headers.get('Sec-Fetch-Site', 'same-origin') not in ('same-origin', 'none'): raise Oops(403, 'Other websites can’t use the helper.')
        if not img and self.headers.get('X-Head-Unit') != '1': raise Oops(403, 'Missing head unit header.')
    def handle_api(self, fn, img=False):
        try: self.guard(img); r = fn(); self.out(*r) if isinstance(r, tuple) else self.out(200, r)
        except Oops as e: self.out(e.code, {'error': e.msg})
        except (BrokenPipeError, ConnectionResetError): pass
        except Exception as e: print('helper error:', repr(e), file=sys.stderr); self.out(500, {'error': 'The phone helper hit a problem.'})
    def do_GET(self):
        u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if not u.path.startswith('/api/'): return super().do_GET() if self.headers.get('Host') in HOSTS else self.send_error(403)
        p = u.path[5:]
        def pic():
            if not PKG.fullmatch(q.get('pkg', '')): raise Oops(400, 'Bad app name.')
            d = icon(q['pkg'])
            if not d: raise Oops(404, 'No icon.')
            return 200, d, 'image/png' if d[:4] == b'\x89PNG' else 'image/webp'
        def prox(): check(q.get('u', '')); c, ct, b = fetch(q['u']); return c, b, ct
        fn = {'health': lambda: {'ok': True, 'version': VERSION, 'adb': bool(device())}, 'apps': lambda: {'apps': apps()}, 'icon': pic, 'media': lambda: parse_media(sh('dumpsys', 'media_session')), 'proxy': prox, 'phone/state': phone_state, 'phone/threads': threads, 'phone/calls': calls, 'phone/contacts': contacts, 'icy': lambda: icy(q.get('u', ''))}.get(p)
        self.handle_api(fn, p == 'icon') if fn else self.out(404, {'error': 'Not found.'})
    def do_POST(self):
        try: d = json.loads(self.rfile.read(min(int(self.headers.get('Content-Length', 0)), 20000)) or b'{}'); assert isinstance(d, dict)
        except Exception: return self.out(400, {'error': 'Bad request.'})
        fn = {'/api/launch': lambda: launch(d.get('pkg')), '/api/ask': lambda: ask(d), '/api/media': lambda: media_key(d.get('key')), '/api/ebay': lambda: ebay(d), '/api/elm/open': lambda: elm_open(d), '/api/elm/send': lambda: elm_send(d), '/api/elm/close': elm_close, '/api/beat': lambda: beat(d), '/api/phone/call': lambda: call(d), '/api/phone/answer': answer, '/api/phone/end': end, '/api/phone/sms': lambda: sms(d), '/api/phone/emergency': emergency, '/api/phone/setup': phone_setup}.get(self.path)
        self.handle_api(fn) if fn else self.out(404, {'error': 'Not found.'})


if __name__ == '__main__':
    threading.Thread(target=lookout, daemon=True).start()
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
