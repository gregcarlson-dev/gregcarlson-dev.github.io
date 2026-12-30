#!/usr/bin/env python3
"""Cobalt head unit helper (runs in Termux on the phone).
Lists installed apps and opens them for the head-unit screen.
Talks to Android through wireless debugging (adb) on this same phone.
Only listens on 127.0.0.1, so nothing outside the phone can reach it."""
import json, os, re, subprocess, threading
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

HOME = os.path.expanduser('~/cobalt'); CACHE = os.path.join(HOME, 'labels.json')
LOCK = threading.Lock()
VIDEO_GAMES = re.compile(r'netflix|youtube(?!\.music)|hulu|disney|primevideo|max\b|hbomax|twitch|xbox|xcloud|playstation|steam|game', re.I)

def run(cmd, timeout=20):
    try: return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout).stdout
    except Exception: return ''

def device():
    out = run(['adb', 'devices'])
    for line in out.splitlines()[1:]:
        if line.strip().endswith('\tdevice'): return line.split('\t')[0]
    # Port changes after a reboot: find it again over mDNS and reconnect.
    for m in re.finditer(r'_adb-tls-connect\._tcp\.?\s+([\d.]+):(\d+)', run(['adb', 'mdns', 'services'])):
        run(['adb', 'connect', '127.0.0.1:' + m.group(2)])
        return device_once()
    return None

def device_once():
    for line in run(['adb', 'devices']).splitlines()[1:]:
        if line.strip().endswith('\tdevice'): return line.split('\t')[0]
    return None

def sh(*args):
    d = device()
    if not d: return None
    return run(['adb', '-s', d, 'shell'] + list(args))

def labels():
    try: return json.load(open(CACHE))
    except Exception: return {}

def label_for(pkg, cache):
    if pkg in cache: return cache[pkg]
    known = {'netflix': 'Netflix', 'xbox': 'Xbox', 'spotify': 'Spotify', 'youtube.music': 'YouTube Music', 'youtube': 'YouTube',
             'apps.maps': 'Google Maps', 'waze': 'Waze', 'chrome': 'Chrome', 'bard': 'Gemini', 'gemini': 'Gemini', 'pandora': 'Pandora', 'audible': 'Audible'}
    name = next((v for k, v in known.items() if k in pkg), None)
    if not name:
        parts = [x for x in pkg.split('.') if x not in ('com', 'org', 'net', 'android', 'app', 'apps', 'mobile', 'client', 'mediaclient', 'smartglass', 'main')]
        name = (parts[0] if parts else pkg.split('.')[-1]).replace('_', ' ').title()
    path = (sh('pm', 'path', pkg) or '').strip().splitlines()  # real label from the app itself when readable
    if path:
        apk = path[0].replace('package:', '')
        m = re.search(r"application-label:'([^']+)'", run(['aapt', 'dump', 'badging', apk], 30))
        if m: name = m.group(1)
    cache[pkg] = name
    return name

def apps():
    out = sh('cmd', 'package', 'query-activities', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER')
    if out is None: return None
    pkgs = sorted({m.group(1) for m in re.finditer(r'([A-Za-z][\w.]+)/[\w.$]+', out)})
    with LOCK:
        cache = labels(); res = [{'pkg': p, 'name': label_for(p, cache), 'parkedOnly': bool(VIDEO_GAMES.search(p))} for p in pkgs]
        json.dump(cache, open(CACHE, 'w'))
    return sorted(res, key=lambda a: a['name'].lower())

class H(BaseHTTPRequestHandler):
    def send(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
    def do_GET(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        if u.path == '/health':
            return self.send(200, {'ok': True, 'adb': bool(device())})
        if u.path == '/apps':
            a = apps()
            return self.send(200, {'apps': a}) if a is not None else self.send(503, {'error': 'Wireless debugging is not connected. Run: bash ~/cobalt/pair.sh'})
        if u.path == '/launch':
            pkg = (q.get('pkg') or [''])[0]
            if not re.fullmatch(r'[A-Za-z][\w.]+', pkg): return self.send(400, {'error': 'bad package'})
            out = sh('monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1')
            return self.send(200, {'ok': out is not None and 'aborted' not in (out or '')})
        self.send(404, {'error': 'not found'})

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8081), H).serve_forever()
