// Shared state, storage, events and small helpers.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Puts HTML on the page only when it changed, and never while a finger is down on it, so taps don't get lost.
let down = null; const wait = new Map(); if (globalThis.document) { addEventListener('pointerdown', e => { down = e.target; }, true); ['pointerup', 'pointercancel'].forEach(k => addEventListener(k, () => { setTimeout(() => { down = null; wait.forEach((h, e) => put(e, h)); wait.clear(); }, 30); }, true)); }
export function put(e, h) { if (!e) return; if (down && e.contains(down)) { wait.set(e, h); return; } if (e._h === h && e.firstChild) return; e._h = h; e.innerHTML = h; }
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const safeUrl = u => /^https:\/\//i.test(u || '') ? u : '';

export const store = {
  get(k, d) { try { const v = localStorage.getItem('hu:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('hu:' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('hu:' + k); } catch {} }
};

const subs = {};
export const on = (ev, fn) => { (subs[ev] ||= new Set()).add(fn); return () => subs[ev].delete(fn); };
export const emit = (ev, d) => subs[ev] && subs[ev].forEach(f => { try { f(d); } catch (e) { console.error(ev, e); } });

export const settings = Object.assign({
  theme: 'auto', agent: 'hu', zoom: 1, voice: 'best', fun: {}, trans: '4A', speak: true, warnCoolant: 230, warnVolt: 12.0, shift: 6000,
  car: { make: 'Chevrolet', model: 'Cobalt', year: 2010, disp: 2.2 }
}, store.get('settings', {}));
export const saveSettings = () => { store.set('settings', settings); emit('settings', settings); };

// ---------- phone helper (only present when running on the phone through Termux) ----------
export const helper = { on: false, adb: false, version: null };
export async function api(path, opt = {}) {
  const r = await fetch('/api/' + path, { ...opt, headers: { 'X-Head-Unit': '1', ...(opt.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'The phone helper answered with error ' + r.status);
  return j;
}
export async function findHelper() {
  if (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return helper;
  try { const h = await api('health'); Object.assign(helper, { on: !!h.ok, adb: !!h.adb, version: h.version }); } catch { helper.on = false; }
  emit('helper', helper); return helper;
}

// ---------- location: real GPS once allowed, otherwise a labelled demo place ----------
export const DEMO = { lat: 42.3314, lon: -83.0458, name: 'Detroit, Michigan', demo: true };
export const loc = { ...DEMO, ...(store.get('loc', {})) };
let watch = null;
export function startGps() {
  if (!navigator.geolocation) return Promise.reject(new Error('This browser has no location support.'));
  if (watch != null) return Promise.resolve(loc);
  return new Promise((ok, no) => {
    watch = navigator.geolocation.watchPosition(p => {
      const c = p.coords, first = loc.demo;
      Object.assign(loc, { lat: c.latitude, lon: c.longitude, acc: c.accuracy, heading: c.heading, gpsMph: c.speed == null ? null : c.speed * 2.23694, alt: c.altitude, name: '', demo: false, t: Date.now() });
      store.set('gps', true); store.set('loc', { lat: loc.lat, lon: loc.lon, demo: false });
      emit('loc', loc); if (first) emit('place', loc); ok(loc);
    }, e => { if (e.code === 1) { navigator.geolocation.clearWatch(watch); watch = null; } no(new Error(e.code === 1 ? 'Location is blocked. Allow it in the browser’s site settings.' : 'No location fix yet. Try again outside.')); },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  });
}
// Called now and then: starts location again if it was on and has gone quiet
export async function healGps() {
  if (!store.get('gps') || document.hidden || !navigator.geolocation || (watch != null && Date.now() - (loc.t || 0) < 9e4)) return; if ((await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null))?.state !== 'granted') return;
  const was = watch != null && loc.t; if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; startGps().catch(() => {}); return was ? 'Location restarted' : null;
}
export function stopGps() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; store.set('gps', false); store.del('loc'); Object.assign(loc, DEMO, { heading: null, gpsMph: null }); emit('loc', loc); emit('place', loc); }

export function miles(a, b, c, d) {
  const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 7917.6 * Math.asin(Math.sqrt(x));
}
export function bearing(a, b, c, d) {
  const r = Math.PI / 180, y = Math.sin((d - b) * r) * Math.cos(c * r), x = Math.cos(a * r) * Math.sin(c * r) - Math.sin(a * r) * Math.cos(c * r) * Math.cos((d - b) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
export const compass = d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];

// Sun elevation in degrees (NOAA approximation). Drives day/night mode and satellite visibility.
export function sunElevation(t, lat, lon) {
  const r = Math.PI / 180, n = t / 864e5 + 2440587.5 - 2451545, L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) * r;
  const lam = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const dec = Math.asin(Math.sin(e) * Math.sin(lam)), ra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam)) / r;
  const ha = ((280.46062 + 360.98564737 * n + lon - ra) % 360) * r;
  return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(ha)) / r;
}
// Moon: illuminated fraction and phase name.
export function moon(t = Date.now()) {
  const p = (((t / 864e5 + 2440587.5 - 2451550.1) / 29.530588853) % 1 + 1) % 1;
  return { frac: (1 - Math.cos(2 * Math.PI * p)) / 2, name: ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'][Math.round(p * 8) % 8] };
}

let toastT;
export function toast(msg, bad) { const e = $('#toast'); e.textContent = msg; e.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => e.className = '', bad ? 6000 : 3200); }
// ---------- speech: the best voice on this device, or the natural one once it's downloaded ----------
const NICE = [[/natural|neural|premium|enhanced|online|wavenet/i, 8], [/google us english|samantha|\b(ava|aria|jenny|emma|allison|zoe|joanna|michelle|ana|nova)\b/i, 5], [/female|zira|susan|hazel|karen|tessa|moira/i, 3], [/(^|[^e])male|\b(guy|david|mark|daniel|alex|fred|ryan|andrew|brian|christopher|eric|roger|steffan|james|george|albert|ralph|junior)\b/i, -9], [/en[-_]US/i, 4], [/x-(tpf|sfg|iob|iog|tpc)/i, 4], [/network/i, 2], [/espeak|compact|eloquence/i, -6]];
export const voices = () => ('speechSynthesis' in window ? speechSynthesis.getVoices() : []).filter(v => /^en/i.test(v.lang)).map(v => [NICE.reduce((n, [r, p]) => n + (r.test(v.name + ' ' + v.lang) ? p : 0), 0), v]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
let ai = null, aiReady = false, sac, src, turn = 0; const asks = {};
export function natural(cb) { // starts the on-device voice. cb gets progress from 0 to 1, 'ready' or an error
  if (!ai) { if (!navigator.gpu) return cb?.(new Error('it needs WebGPU, which this browser doesn’t have.')); ai = new Worker(new URL('./voiceai.js', import.meta.url), { type: 'module' }); ai.onmessage = ({ data: d }) => { if (d.ready) aiReady = true; if (d.id != null) { asks[d.id]?.(d); if (d.last || d.error) delete asks[d.id]; } natural.cb?.(d.ready ? 'ready' : d.error ? new Error(d.error) : d.progress); if (d.error && !aiReady) { ai.terminate(); ai = null; } }; ai.onerror = e => { natural.cb?.(new Error(e.message || 'It couldn’t load.')); ai = null; }; ai.postMessage({}); } natural.cb = cb; if (aiReady) cb?.('ready');
}
function system(text) { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text), l = voices(), v = l.find(x => x.name === settings.voice) || l[0]; if (v) { u.voice = v; u.lang = v.lang; } u.rate = 1.02; speechSynthesis.speak(u); }
const FLAIR = { pirate: t => 'Arr! ' + t.replace(/\byou\b/gi, 'ye').replace(/\byour\b/gi, 'yer').replace(/\bmy\b/gi, 'me').replace(/\b(is|are)\b/gi, 'be').replace(/\bmiles\b/gi, 'leagues, matey,') , cowboy: t => 'Howdy, partner. ' + t.replace(/ing\b/g, 'in’').replace(/\byou\b/gi, 'y’all'), drama: t => 'In a world, where only one car could know. ' + t };
export function say(text, plain) {
  if (!settings.speak) return; if (!plain && FLAIR[settings.fun?.pilot]) text = FLAIR[settings.fun.pilot](text); const me = ++turn; try { src?.stop(); } catch {} globalThis.speechSynthesis?.cancel();
  if (settings.voice !== 'natural' || !aiReady) return system(text); const late = setTimeout(() => { if (me === turn) { turn++; system(text); } }, plain ? 2500 : 6000); // never leave a warning waiting
  let at = 0; asks[me] = d => { clearTimeout(late); if (me !== turn) return; if (d.error) return at ? 0 : system(text); sac ||= new AudioContext(); sac.resume(); const b = sac.createBuffer(1, d.pcm.length, d.rate); b.copyToChannel(d.pcm, 0); src = sac.createBufferSource(); src.buffer = b; src.connect(sac.destination); at = Math.max(at, sac.currentTime); src.start(at); at += b.duration; }; ai.postMessage({ id: me, text });
}
export const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' hr ago' : Math.round(m / 1440) + ' days ago'; };
