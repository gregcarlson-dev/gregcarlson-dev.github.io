// Keeps the head unit going without anyone touching it: notices when a part has stopped, restarts just that part, and as a last resort restarts the app and picks up where it was.
import { $, store, on, emit, helper, api, findHelper, healGps, settings, loc } from './core.js';
const LOG = 40; let log = store.get('mended', []);
export const history = () => log;
export function note(t, d = '') { const n = Date.now(), l = log[0]; if (l && l.t === t && n - l.at < 6e4) { l.n = (l.n || 1) + 1; l.at = n; } else log.unshift({ t, d: String(d).slice(0, 160), at: n }); log = log.slice(0, LOG); store.set('mended', log); }
on('mended', t => note(t));
addEventListener('error', e => e.message && note('A small error was skipped', e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno)); addEventListener('unhandledrejection', e => { const m = e.reason?.message || String(e.reason); if (!/abort|failed to fetch|networkerror|load failed/i.test(m)) note('A small error was skipped', m); });

let alive = performance.now(), faults = 0, faultT = 0, state = () => ({}); export const beat = n => { alive = n; };
export function fault(e, where) { const n = performance.now(); if (n - faultT > 1e4) { faults = 0; faultT = n; } if (++faults === 1) { console.error(e); note(where + ' hit a problem', e?.message || e); } if (faults > 240) restart('the screen kept failing'); }
const keep = clean => { if (leaving && !clean) return; try { store.set('resume', { ...state(), at: Date.now(), clean: !!clean }); } catch {} };
export function restart(why) { const n = Date.now(), r = store.get('restarts', []).filter(t => n - t < 6e5); if (r.length >= 3) return; store.set('restarts', [n, ...r]); note('App restarted itself', why); keep(false); leaving = true; location.reload(); }
let leaving = false;
// What was going on before, if the app stopped without being closed
export function before() { const r = store.get('resume'); return r && !r.clean && Date.now() - r.at < 6e5 ? r : null; }
export function watch({ now, heal, loop }) {
  state = now; const page = s => helper.on && api('beat', { method: 'POST', keepalive: true, body: JSON.stringify({ s, quiet: !!settings.phone && settings.quiet !== false }) }).catch(() => {}); let last = performance.now(), n = 0;
  setInterval(async () => { const t = performance.now(), gap = t - last; last = t; n++; if (document.hidden) return; if (gap > 6000) alive = t; // the phone was asleep, nothing is wrong
    if (t - alive > 5000) { alive = t; note('Screen updates restarted'); loop(); } for (const f of heal) try { const m = await f(); if (m) note(m); } catch (e) { note('A repair failed', e.message); }
    if (n % 5 === 0) keep(); if (n % 10 === 0) { if (!helper.on) findHelper(); page('here'); } if (n % 20 === 0) { const m = await healGps(); m && note(m); } }, 1000);
  let wasHidden = document.hidden; document.addEventListener('visibilitychange', () => { if (leaving) return; wasHidden = document.hidden; page(document.hidden ? 'away' : 'here'); keep(); last = alive = performance.now(); }); addEventListener('pagehide', () => { if (leaving) return; leaving = true; page('away'); keep(!document.hidden || !wasHidden); }); addEventListener('pageshow', e => { if (e.persisted) leaving = false; }); page('here'); keep();
}
