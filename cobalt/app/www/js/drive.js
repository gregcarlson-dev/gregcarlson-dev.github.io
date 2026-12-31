// The tachometer band and the Drive screen.
import { $, esc, settings, on, clamp } from './core.js';
import { card, inst, slots, showWidget } from './widgets.js';
export const disp = { rpm: 0, mph: 0, peak: 0, peakT: 0 };
let cv, g, W, H, geom, theme = {};
const MAX = 7000;
export function initTach() { cv = $('#tach'); g = cv.getContext('2d'); new ResizeObserver(size).observe(cv); on('theme', () => { theme = {}; size(); }); }
function size() {
  const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (!W) return; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim(), rem = parseFloat(cs.fontSize);
  theme = { lit: v('--lit'), un: v('--un'), rem }; const slim = H < rem * 6, tall = innerHeight > innerWidth;
  // The band runs flat along the bottom left, sweeps up, then runs flat across the top and widens toward the redline.
  const n = tall ? 70 : 140, x0 = slim ? 0 : rem * (tall ? 1.25 : 9.4), x1 = W - (slim ? 0 : rem * 1.25), cells = [];
  for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, s = clamp((t - (tall ? .02 : .1)) / (tall ? .5 : .33), 0, 1), e = s * s * (3 - 2 * s), hh = slim ? rem * .4 : rem * (1.2 + 2.5 * t), b = slim ? H : (tall ? rem * 10.2 : rem * 9.7) - (tall ? rem * 3 : rem * 4.6) * e; cells.push([x, b - hh, (x1 - x0) / n * (slim ? 1 : .68), hh, t * MAX, b]); }
  geom = { cells, x0, x1, slim, rem, tall }; draw(true);
}
let last = '';
export function draw(force) {
  if (!geom || !W) return; const r = clamp(disp.show ?? disp.rpm, 0, MAX), key = Math.round(r / 12) + '|' + Math.round(disp.peak / 50) + '|' + (r > settings.shift ? (Date.now() / 90 | 0) % 2 : ''); if (!force && key === last) return; last = key;
  const { cells, slim, rem, tall } = geom, flash = r > settings.shift && (Date.now() / 90 | 0) % 2; g.clearRect(0, 0, W, H);
  for (const [x, y, w, h, v] of cells) { const on = v < r && r > 60, red = v >= 6200; g.fillStyle = on ? (flash || red ? '#FF4032' : v > 5000 ? '#FFB000' : theme.lit) : slim ? 'transparent' : red ? 'rgba(255,80,65,.5)' : theme.un; g.fillRect(x, y, w, h); }
  if (slim) return;
  const pk = cells.find(c => c[4] >= disp.peak); if (disp.peak > 900 && pk) { g.fillStyle = '#FFB000'; g.fillRect(pk[0], pk[1] - rem * .3, Math.max(3, pk[2]), pk[3] + rem * .3); }
  g.font = `700 ${rem * (tall ? 1.1 : 1.35)}px Saira`; g.textAlign = 'center';
  for (let k = 0; k <= 7; k++) { const c = cells[Math.min(cells.length - 1, Math.round(k * 1000 / MAX * cells.length))]; g.fillStyle = k * 1000 <= r ? '#fff' : k >= 6 ? '#FF8A7D' : 'rgba(255,255,255,.72)'; g.fillText(k, c[0] + (k === 7 ? -rem * .3 : c[2] / 2), c[1] - rem * .38); }
}
const slotHtml = n => { const w = inst(slots[n]); return w ? `<article class="wg w" data-slot="${n}" tabindex="0" role="button">${card(w, 'd')}</article>` : `<button class="none" data-go="widgets">Open a widget and choose “Put on Drive”</button>`; };
export function initDrive() {
  const r = $('#v-drive');
  r.innerHTML = `<div class="speed"><b id="spd">0</b><div>mph<span id="mpg"></span></div></div><div class="slot" id="s0"></div><div class="slot" id="s1"></div>
  <div class="vit"><div id="v-cool"><span>Coolant</span><b>–</b></div><div id="v-bat"><span>Battery</span><b>–</b></div><div id="v-load"><span>Engine load</span><b>–</b></div><div id="v-fuel"><span>Fuel</span><b>–</b></div><div id="v-trip"><span>Trip</span><b>–</b></div></div>`;
  const paint = () => { $('#s0').innerHTML = slotHtml(0); $('#s1').innerHTML = slotHtml(1); }; paint(); on('board', paint);
  on('widget', i => slots.forEach((s, n) => { if (s === i && inst(i)) { const e = $(`[data-slot="${n}"]`, r); if (e) e.innerHTML = card(inst(i), 'd'); } }));
  r.addEventListener('click', e => { const s = e.target.closest('[data-slot]'); if (s) { const w = inst(slots[s.dataset.slot]); if (w) showWidget(w.id, w); } });
}
const setv = (id, v, u, warn) => { const e = $('#' + id); $('b', e).innerHTML = v == null ? '–' : esc(v) + (u ? `<small>${u}</small>` : ''); e.classList.toggle('warn', !!warn); };
export function vitals(s, trip, mpg) {
  const f = s.coolant == null ? null : Math.round(s.coolant * 1.8 + 32);
  setv('v-cool', f, '°F', f >= settings.warnCoolant); setv('v-bat', s.volts?.toFixed(1), 'V', s.volts && s.volts < settings.warnVolt); setv('v-load', s.load == null ? null : Math.round(s.load), '%');
  setv('v-fuel', s.fuel == null ? null : Math.round(s.fuel), '%', s.fuel != null && s.fuel < 12); setv('v-trip', trip.mi.toFixed(1), 'mi'); $('#mpg').textContent = mpg || '';
}
