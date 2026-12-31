// The rev counter band and the Drive screen.
import { $, esc, settings, saveSettings, on, emit, clamp, put } from './core.js';
import { card, inst, slots, showWidget, layout, drive, KINDS, save, board, titleOf, openSheet, closeSheet, addWidget } from './widgets.js'; import { CATALOG, TOTAL, loadMore } from './catalog.js';
export const disp = { rpm: 0, mph: 0, peak: 0, peakT: 0 };
let cv, g, W, H, geom, theme = {};
const MAX = 7000;
// Relaxed green, then yellow, orange and hot red. t is 0 at idle and 1 at the shift light.
const HEAT = [[0, 46, 204, 128], [.38, 126, 214, 78], [.56, 250, 212, 50], [.76, 255, 138, 24], [.93, 255, 62, 40], [1, 255, 28, 28]];
export function heat(t) { t = clamp(t, 0, 1); let i = 1; while (i < HEAT.length - 1 && t > HEAT[i][0]) i++; const a = HEAT[i - 1], b = HEAT[i], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2, 3].map(n => Math.round(a[n] + (b[n] - a[n]) * k)); }
export const revLevel = r => clamp((r - 700) / Math.max(1000, settings.shift - 700), 0, 1.05);
export function initTach() { cv = $('#tach'); g = cv.getContext('2d'); new ResizeObserver(size).observe(cv); on('theme', () => { theme = {}; size(); }); }
function size() {
  const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (!W) return; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim(), rem = parseFloat(cs.fontSize);
  theme = { un: v('--un'), rem }; const slim = H < rem * 6, tall = innerHeight > innerWidth;
  // The band runs flat along the bottom left, sweeps up, then runs flat across the top and widens toward the redline.
  const n = tall ? 70 : 140, x0 = slim ? 0 : rem * (tall ? 1.25 : 13), x1 = W - (slim ? 0 : rem * 1.25), cells = [];
  for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, s = clamp((t - (tall ? .02 : .06)) / (tall ? .5 : .33), 0, 1), e = s * s * (3 - 2 * s), hh = slim ? rem * .62 : rem * (1.2 + 2.5 * t), b = slim ? H : (tall ? rem * 10.2 : rem * 9.7) - (tall ? rem * 3 : rem * 4.6) * e; cells.push([x, b - hh, (x1 - x0) / n * (slim ? 1 : .68), hh, t * MAX, b]); }
  geom = { cells, x0, x1, slim, rem, tall }; draw(true);
}
let last = '', edge;
export function draw(force) {
  if (!geom || !W) return; const r = clamp(disp.show ?? disp.rpm, 0, disp.max || MAX), top = disp.max || MAX, shift = disp.max ? disp.max * .93 : settings.shift, over = r > shift, blink = over && (Date.now() / 90 | 0) % 2, key = Math.round(r / 12) + '|' + Math.round(disp.peak / 50) + '|' + (over ? blink : '') + top; if (!force && key === last && !settings.fun?.rainbow) return; last = key;
  const { cells, slim, rem, tall } = geom, lvl = clamp((r - 700) / (shift - 700), 0, 1), c = heat(lvl), hot = `rgb(${c})`; g.clearRect(0, 0, W, H);
  for (const [x, y, w, h, v0] of cells) {
    const v = v0 / MAX * top, lit = v < r && r > 60, red = v >= shift;
    // Everything lit takes the current color; the tail runs a little cooler so the climb is easy to see.
    if (lit) { const k = clamp(1 - (r - v) / top * .55, .45, 1), q = heat(lvl * k); g.fillStyle = blink ? '#fff' : settings.fun?.rainbow ? `hsl(${(x * .5 - Date.now() * .12) % 360} 95% 58%)` : `rgb(${q})`; } else g.fillStyle = red ? 'rgba(255,70,55,.45)' : slim ? 'rgba(127,140,170,.22)' : theme.un;
    g.fillRect(x, y, w + (slim ? .5 : 0), h);
  }
  const e = edge ||= $('#edge'), a = settings.edge !== true ? 0 : clamp((lvl - .6) / .4, 0, 1); e.style.opacity = a * (blink ? .55 : .9); if (a) e.style.setProperty('--hot', hot); $('#rpm').style.color = lvl > .56 ? hot : '';
  if (slim) return;
  const pk = cells.find(c => c[4] / MAX * top >= disp.peak); if (disp.peak > 900 && pk) { g.fillStyle = '#fff'; g.fillRect(pk[0], pk[1] - rem * .3, Math.max(3, pk[2]), pk[3] + rem * .3); }
  g.font = `700 ${rem * (tall ? 1.1 : 1.35)}px Saira`; g.textAlign = 'center'; const step = top > 12000 ? 3 : top > 9500 ? 2 : 1;
  for (let k = 0; k * 1000 <= top; k += step) { const i = Math.min(cells.length - 1, Math.round(k * 1000 / top * cells.length)), c = cells[i]; g.fillStyle = k * 1000 <= r ? '#fff' : k * 1000 >= shift - 300 ? '#FF8A7D' : 'rgba(255,255,255,.72)'; g.fillText(k, c[0] + (i === cells.length - 1 ? -rem * .3 : c[2] / 2), c[1] - rem * .38); }
}
const slotHtml = n => { const w = inst(slots()[n]); return w ? `<article class="wg w" data-slot="${n}" tabindex="0" role="button">${card(w, 'd')}</article>` : `<button class="none" data-empty="${n}">Add a widget here</button>`; };
const VIT = `<div class="vit"><div id="v-cool"><span>Coolant</span><b>–</b></div><div id="v-bat"><span>Battery</span><b>–</b></div><div id="v-load"><span>Engine load</span><b>–</b></div><div id="v-fuel"><span>Fuel</span><b>–</b></div><div id="v-trip"><span>Trip</span><b>–</b></div></div>`;
let drawn = '';
export function paintDrive() {
  const r = $('#v-drive'), l = layout(), n = KINDS[l.kind].n, key = l.kind; r.dataset.kind = l.kind;
  if (drawn !== key) { drawn = key; r.innerHTML = `<div class="speed" role="button" tabindex="0" aria-label="Change the speedometer style"><canvas id="gauge" aria-hidden="true"></canvas><b id="spd">0</b><div>mph<span id="mpg"></span></div><em id="silly"></em></div>${n ? `<div class="slots n${n}">${[...Array(n)].map((_, i) => `<div class="slot" id="s${i}"></div>`).join('')}</div>` : ''}${VIT}<div class="dots"></div>`; }
  for (let i = 0; i < n; i++) $('#s' + i).innerHTML = slotHtml(i);
  $('.dots', r).innerHTML = drive.list.length > 1 ? drive.list.map((x, i) => `<button data-ly="${i}" class="${i === drive.cur ? 'on' : ''}" aria-label="${esc(x.name)}"></button>`).join('') : '';
}
export function setLayout(i) { drive.cur = (i + drive.list.length) % drive.list.length; save(); emit('layout', layout()); }
function chooser(n) { // fill one spot: search everything, or reuse a widget you already have
  const spot = KINDS[layout().kind].spots[n], set = i => { const l = layout(); l.slots = l.slots.map(s => s === i ? null : s); l.slots[n] = i; save(); closeSheet(); }; let q = '';
  openSheet(`<h2>Add to the ${spot}${/spot/.test(spot) ? '' : ' spot'}</h2><input type="search" id="cq" placeholder="Search all ${TOTAL} widgets" aria-label="Search all widgets"><div class="rows" id="cr"></div>`);
  const draw = () => { const f = x => !q || (x.name + ' ' + x.blurb + ' ' + x.src).toLowerCase().includes(q), mine = board.filter(w => !q || titleOf(w).toLowerCase().includes(q)), ids = new Set(mine.map(w => w.id)), lib = CATALOG.filter(d => f(d) && (!ids.has(d.id) || d.many)).sort((a, b) => (b.id === 'au-player') - (a.id === 'au-player')).slice(0, 60);
    $('#cr').innerHTML = (lib[0]?.id === 'au-player' && !q ? row(lib.shift()) : '') + (mine.length ? `<h3>Yours</h3>${mine.map(w => `<button class="row" data-w1="${w.i}"><span><b>${esc(titleOf(w))}</b></span></button>`).join('')}` : '') + (lib.length ? `<h3>Library</h3>${lib.map(row).join('')}` : '') || '<p class="empty">Nothing matches. Try another word.</p>'; }, row = d => `<button class="row" data-id="${d.id}"><span><b>${esc(d.name)}</b><small>${esc(d.blurb)}${d.key ? ' Needs a free key.' : ''}</small></span></button>`;
  draw(); loadMore().then(() => $('#cr') && draw()).catch(() => {}); $('#cq').oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
  $('#sheet').onclick = e => { const m = e.target.closest('[data-w1]'), l = e.target.closest('[data-id]'); if (m) return set(m.dataset.w1); if (l) return set(addWidget(l.dataset.id).i); if (e.target.id === 'sheet' || e.target.closest('[data-s]')) closeSheet(); };
}
// ---- speedometer styles ----
let G = null, gv, gl = ''; const styleNow = () => settings.gauge || 'digital';
export function gauge(gear, mpg) { const st = styleNow(), r = $('#v-drive'); if (r.dataset.gauge !== st) r.dataset.gauge = st; if (st === 'digital') return; if (!G) { if (G === null) { G = 0; import('./gauges.js').then(m => { G = m; }); } return; } const c = $('#gauge'), d = { mph: disp.mph, rpm: disp.rpm, shift: settings.shift, top: MAX, gear, mpg }, k = [st, Math.round(d.mph * 5), Math.round(d.rpm / 12), gear, mpg, c?.clientWidth, c?.clientHeight, document.documentElement.dataset.theme, document.documentElement.dataset.skin].join(); if (!c || (k === gl && gv === c)) return; gv = c; gl = k; G.drawGauge(c, st, d); }
on('theme', () => { G && G.recolor(); gl = ''; });
export async function pickGauge() { const m = await import('./gauges.js'); openSheet(`<h2>Speedometer</h2><div class="gpick">${Object.entries(m.GAUGES).map(([k, t]) => `<button data-gg="${k}" class="${k === styleNow() ? 'on' : ''}">${k === 'digital' ? '<span class="gd">46<small>mph</small></span>' : `<canvas data-k="${k}"></canvas>`}<b>${t}</b></button>`).join('')}</div>`); $('#sheet').querySelectorAll('canvas').forEach(c => m.drawGauge(c, c.dataset.k, { mph: 46, rpm: 2900, shift: settings.shift, top: MAX, gear: '3rd', mpg: '28 mpg' })); $('#sheet').onclick = e => { const b = e.target.closest('[data-gg]'); if (b) { settings.gauge = b.dataset.gg; saveSettings(); gl = ''; return closeSheet(); } if (e.target.id === 'sheet' || e.target.closest('[data-s]')) closeSheet(); }; }
export function initDrive() {
  const r = $('#v-drive'); paintDrive(); on('board', paintDrive); let x0 = null;
  on('widget', i => slots().forEach((s, n) => { if (s === i && inst(i)) { const e = $(`[data-slot="${n}"]`, r); put(e, card(inst(i), 'd')); } }));
  r.addEventListener('click', e => { const s = e.target.closest('[data-slot]'), m = e.target.closest('[data-empty]'), d = e.target.closest('[data-ly]'); if (d) return setLayout(+d.dataset.ly); if (e.target.closest('.speed')) return pickGauge(); if (m) return chooser(+m.dataset.empty); if (s) { const w = inst(slots()[s.dataset.slot]); if (w) showWidget(w.id, w); } });
  r.addEventListener('pointerdown', e => { x0 = [e.clientX, e.clientY]; }); r.addEventListener('pointerup', e => { if (!x0) return; const dx = e.clientX - x0[0], dy = e.clientY - x0[1]; x0 = null; if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 2) setLayout(drive.cur + (dx < 0 ? 1 : -1)); });
}
const setv = (id, v, u, warn) => { const e = $('#' + id); if (!e) return; $('b', e).innerHTML = v == null ? '–' : esc(v) + (u ? `<small>${u}</small>` : ''); e.classList.toggle('warn', !!warn); };
export function vitals(s, trip, mpg) {
  const f = s.coolant == null ? null : Math.round(s.coolant * 1.8 + 32);
  setv('v-cool', f, '°F', f >= settings.warnCoolant); setv('v-bat', s.volts?.toFixed(1), 'V', s.volts && s.volts < settings.warnVolt); setv('v-load', s.load == null ? null : Math.round(s.load), '%');
  setv('v-fuel', s.fuel == null ? null : Math.round(s.fuel), '%', s.fuel != null && s.fuel < 12); setv('v-trip', trip.mi.toFixed(1), 'mi'); $('#mpg').textContent = mpg || '';
}
