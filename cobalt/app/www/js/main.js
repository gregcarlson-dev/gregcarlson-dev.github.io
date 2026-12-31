import { $, $$, on, emit, store, settings, loc, findHelper, helper, startGps, sunElevation, say, natural, clock, clamp } from './core.js';
import { initWidgets, drawBoard, live, hooks, board, viewOf, refreshAll } from './widgets.js';
import { initTach, initDrive, paintDrive, draw as drawTach, disp, vitals, gauge } from './drive.js'; import { go, view, shown, setOpeners, initLayout } from './layout.js';
import { initTuner, revs, stage, watched, garage, isPlaying, sound, healSound, redraw } from './tuner.js'; import { openMap, route, navigating, carryOn } from './map.js'; import { initMusic, openMusic, playStation, playerCard, onAir } from './music.js'; import { initPhone, openPhone } from './phone.js'; import { watch, beat, fault, before, note } from './guard.js';
import { initPins } from './pins.js'; import { initApps, openApps } from './apps.js'; import { initCar, openCar, demo, link, trips, autoConnect } from './car.js'; import { initVoice } from './voice.js'; import { initSettings, openSettings } from './settings.js'; import { gear, fuelGph } from './obd.js';

setOpeners({ phone: openPhone, map: openMap, music: openMusic, apps: openApps, car: a => openCar(a), settings: openSettings, widgets: drawBoard, drive: paintDrive });
hooks.go = p => { go('map'); route(p); }; hooks.play = (s, l) => playStation(s, l); hooks.player = playerCard; hooks.open = v => go(v); on('music', () => board.forEach(w => w.id === 'au-player' && emit('widget', w.i)));

// ---- day and night by the real sun ----
function theme() { const t = settings.theme === 'auto' ? (sunElevation(Date.now(), loc.lat, loc.lon) > -2 ? 'day' : 'night') : settings.theme; if (document.documentElement.dataset.theme !== t) { document.documentElement.dataset.theme = t; $('meta[name=theme-color]').content = t === 'day' ? '#1446D8' : '#050B24'; emit('theme', t); } }
on('settings', theme); on('place', theme); setInterval(theme, 60000);

// ---- trip computer ----
let trip = live.trip, ran = null, gphAvg = null, mpgTxt = '', stopT = 0, tInt = 0; const fresh = () => Object.assign(trip, { mi: 0, sec: 0, gal: 0, max: 0, t: Date.now(), z60: null, sim: false });
fresh(); function saveTrip() { if (trip.mi < .1) return; const l = trips().filter(t => t.t !== trip.t); l.unshift({ ...trip }); store.set('trips', l.slice(0, 200)); }
on('obd', s => {
  const now = performance.now(), dt = clamp((now - tInt) / 1000, 0, 2); tInt = now; if (s.mph == null || dt > 1.9) return; trip.sim = link.state === 'sim'; trip.sec += s.rpm > 300 ? dt : 0; trip.mi += s.mph * dt / 3600; trip.max = Math.max(trip.max, s.mph);
  const f = fuelGph(s, settings.car.disp); if (f) { trip.gal += f.gph * dt / 3600; gphAvg = gphAvg == null ? f.gph : gphAvg + (f.gph - gphAvg) * Math.min(1, dt / 1.5); mpgTxt = s.mph > 4 ? Math.min(99, s.mph / Math.max(gphAvg, .08)).toFixed(0) + ' mpg' : gphAvg.toFixed(1) + ' gal/hr'; }
  if (s.mph < 1) { ran = now; } else if (ran && s.mph >= 60) { const z = (now - ran) / 1000; if (z < 40 && (!trip.z60 || z < trip.z60)) trip.z60 = z; ran = null; }
  warn(s);
});
setInterval(saveTrip, 15000); addEventListener('pagehide', saveTrip); on('link', l => { if (l.state === 'wait') { saveTrip(); if (trip.sim || !tInt || performance.now() - tInt > 6e5) fresh(); } if (l.state === 'off') saveTrip(); });

// ---- warnings ----
const said = {}; let hideT; function alertBar(k, t, speak) { if (said[k] && Date.now() - said[k] < 12e4) return; said[k] = Date.now(); const e = $('#alert'); e.textContent = t; e.hidden = false; clearTimeout(hideT); hideT = setTimeout(() => e.hidden = true, 9000); say(speak || t, true); }
let lowV = 0; function warn(s) { const c = s.coolant == null ? 0 : s.coolant * 1.8 + 32; if (c >= settings.warnCoolant) alertBar('cool', `Coolant ${Math.round(c)}°F. Pull over and let it cool.`, `Warning. Coolant is ${Math.round(c)} degrees. Pull over and let the engine cool.`); if (s.volts && s.rpm > 900 && s.volts < settings.warnVolt) { if (!lowV) lowV = Date.now(); else if (Date.now() - lowV > 8000) alertBar('volt', `Battery ${s.volts.toFixed(1)} V while running. Check the alternator.`); } else lowV = 0; }
const seen = new Set(store.get('seenAlerts', [])); on('widget', i => { const w = board.find(x => x.i === i); if (w?.id !== 'wx-alerts' || loc.demo) return; const v = viewOf(w).v; if (v?.tone === 'bad' && !seen.has(v.sub + v.rows[0]?.v)) { seen.add(v.sub + v.rows[0]?.v); store.set('seenAlerts', [...seen].slice(-20)); alertBar('wx', v.sub, 'Weather alert. ' + v.sub); } });

// ---- the Toy box only loads if something in it is switched on ----
let toys = null; const wake = async () => { if (!toys && Object.values(settings.fun || {}).some(Boolean)) toys = await import('./fun.js'); }; on('settings', wake); wake(); if (settings.voice === 'natural') setTimeout(() => natural(() => {}), 4000);

// ---- one frame loop drives the tach, speed, sound, engine and car ----
let pt = performance.now(), fr = 0, run = 0; function loop() { const me = ++run, f = n => { if (me !== run) return; requestAnimationFrame(f); beat(performance.now()); try { frame(n); } catch (e) { fault(e, 'The screen'); } }; requestAnimationFrame(f); }
function frame(n) {
  const dt = Math.min(.1, (n - pt) / 1000); pt = n; const s = live.obd, stale = s.t && n - s.t > 3000, k = 1 - Math.exp(-dt * 11);
  if (link.sim) link.sim.pedal = null; disp.rpm += ((stale ? 0 : s.rpm || 0) - disp.rpm) * k; disp.mph += ((stale ? 0 : s.mph ?? (loc.gpsMph || 0)) - disp.mph) * k; if (disp.rpm < 1) disp.rpm = 0;
  if (disp.rpm > disp.peak || n - disp.peakT > 2500) { disp.peak = disp.rpm; disp.peakT = n; }
  const ph = revs(disp.rpm, s.load || 0, dt), rev = shown('tuner') && ph.revving; disp.show = rev ? ph.rpm : disp.rpm; if (rev && ph.rpm > disp.peak) { disp.peak = ph.rpm; disp.peakT = n; } drawTach(); if (watched()) try { stage(dt, disp.mph); } catch (e) { fault(e, 'The 3D view'); redraw('fault'); }
  if (shown('drive')) gauge($('#gear').textContent, mpgTxt); if (++fr % 6 === 0) { const m = Math.round(disp.mph), sp = $('#spd'); if (sp) sp.textContent = m; $('#mspd').textContent = m; $('#rpm').textContent = (Math.round(disp.show / 10) * 10).toLocaleString(); const g = gear(s.rpm, s.mph, settings.trans); $('#gear').textContent = s.rpm == null ? '' : g ? ['', '1st', '2nd', '3rd', '4th', '5th'][g] : ''; }
  if (fr % 20 === 0) vitals(s, trip, s.rpm == null ? '' : mpgTxt); toys?.tick(dt, disp.mph);
}
const tick = () => { $('#clk').textContent = clock(Date.now()); const w = board.find(x => x.id === 'wx-now'), v = w && viewOf(w).v; $('#tmp').textContent = v ? v.big + '°F' : ''; }; setInterval(tick, 5000); on('widget', tick);

document.addEventListener('click', e => { if (e.target.closest('#dock')) return; const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, b.id === 'link' ? 'connect' : undefined); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) $('#sheet .x').click(); });
let lock; const awake = async () => { try { if (!document.hidden && 'wakeLock' in navigator) lock = await navigator.wakeLock.request('screen'); } catch {} }; document.addEventListener('visibilitychange', () => { awake(); if (!document.hidden) refreshAll(); });
const scale = () => { document.documentElement.style.setProperty('--zoom', settings.zoom || 1); dispatchEvent(new Event('resize')); }; on('settings', scale); scale(); document.addEventListener('pointerdown', awake, { once: true });

theme(); initLayout(); initTach(); initDrive(); initTuner(); initWidgets(); initMusic(); initPins(); initApps(); initPhone(); initCar(); initVoice(go); initSettings(); tick();
go(['drive', 'map', 'phone', 'music', 'widgets', 'tuner', 'car', 'apps', 'settings'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'drive'); loop();
const was = before(); if (was?.view) go(was.view);
watch({ loop, heal: [healSound], now: () => ({ view, engine: isPlaying(), radio: onAir(), nav: navigating() }) });
await findHelper(); if (store.get('gps')) startGps().catch(() => {}); const real = autoConnect(); if (!real && !helper.on && !store.get('noDemo')) demo();
if (was) { note('Picked up where it left off'); if (was.nav) carryOn().catch(() => {}); if (was.radio) playStation(was.radio); if (was.engine) sound(true, true); }
if (helper.on) emit('settings', settings); if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
