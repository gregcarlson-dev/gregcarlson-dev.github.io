// Tuner Mode: engine sound, a working engine and the car, all driven by one stream of rpm, load and speed.
import { $, store, on, clamp, esc, toast } from './core.js';
import { ENGINES, VIEWS } from './dsp.js';
import { disp } from './drive.js';
export const garage = Object.assign({ engine: 'stock', view: 'cabin', vol: .7, paint: '#15171C', rims: 'steel', stance: 'stock', body: 'sedan' }, store.get('garage', {}));
const save = () => { store.set('garage', garage); };
const PAINT = { '#15171C': 'Black', '#E9ECEF': 'White', '#8F98A3': 'Silver', '#1446D8': 'Cobalt blue', '#B3131B': 'Red', '#F08A00': 'Orange', '#1E6B3A': 'Green', '#5B2A86': 'Purple' };
const RIMS = { steel: 'Steel and hubcap', five: '5-spoke', mesh: 'Mesh', dish: 'Deep dish' }, STANCE = { stock: 'Stock', low: 'Lowrider', lift: 'Lifted', monster: 'Monster' }, VN = { cabin: 'Cabin', exhaust: 'Exhaust', outside: 'Outside' };
let ac, node, gain, playing = false, cv, g, W, H, tab = 'sound'; export let gas = null; export const isPlaying = () => playing;
export async function sound(want = !playing) {
  if (want && !ac) { try { ac = new AudioContext({ latencyHint: 'interactive' }); await ac.audioWorklet.addModule('js/worklet.js'); node = new AudioWorkletNode(ac, 'engine', { outputChannelCount: [2] }); gain = ac.createGain(); node.connect(gain).connect(ac.destination); push(); } catch (e) { ac = null; toast('Engine sound can’t start in this browser: ' + e.message, true); return; } }
  playing = want; if (ac) { if (want) await ac.resume(); node.port.postMessage({ on: want ? 1 : 0 }); if (!want) setTimeout(() => !playing && ac.suspend(), 250); } const b = $('#snd'); if (b) { b.textContent = playing ? 'Stop engine sound' : 'Start engine sound'; b.classList.toggle('main', !playing); }
}
function push() { if (!node) return; node.port.postMessage({ id: garage.engine, view: garage.view }); gain.gain.value = garage.vol; }
const pick = (k, o) => `<div class="pick" data-k="${k}">${Object.entries(o).map(([v, t]) => `<button data-v="${v}" class="${garage[k] === v ? 'on' : ''}">${esc(t.name || t)}</button>`).join('')}</div>`;
function col() {
  $('#tcol').innerHTML = `<div class="seg"><button data-tab="sound" class="${tab === 'sound' ? 'on' : ''}">Sound</button><button data-tab="garage" class="${tab === 'garage' ? 'on' : ''}">Garage</button></div>` + (tab === 'sound'
    ? `<button class="btn ${playing ? '' : 'main'}" id="snd">${playing ? 'Stop engine sound' : 'Start engine sound'}</button><button class="btn" id="gas">Hold to rev</button><h2>Engine</h2>${pick('engine', ENGINES)}<h2>Listen from</h2>${pick('view', VN)}<h2>Volume</h2><input type="range" id="vol" min="0" max="1" step=".05" value="${garage.vol}" aria-label="Volume">`
    : `<h2>Paint</h2><div class="pick sw" data-k="paint">${Object.entries(PAINT).map(([v, t]) => `<button data-v="${v}" aria-label="${t}" class="${garage.paint === v ? 'on' : ''}" style="background:${v}"></button>`).join('')}</div><h2>Wheels</h2>${pick('rims', RIMS)}<h2>Stance</h2>${pick('stance', STANCE)}<h2>Body</h2>${pick('body', { sedan: '4-door sedan', coupe: '2-door coupe' })}`);
}
export function initTuner() {
  const r = $('#v-tuner'); r.innerHTML = `<div class="stage"><canvas id="stage" role="img" aria-label="Running engine and car"></canvas></div><div class="col" id="tcol"></div>`; col(); cv = $('#stage'); g = cv.getContext('2d');
  new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }).observe(cv);
  r.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tab) { tab = b.dataset.tab; return col(); } if (b.id === 'snd') return sound(); const k = b.parentElement.dataset.k; if (k) { garage[k] = b.dataset.v; save(); push(); [...b.parentElement.children].forEach(x => x.classList.toggle('on', x === b)); if (k === 'stance') phys.hv += 160; } });
  r.addEventListener('input', e => { if (e.target.id === 'vol') { garage.vol = +e.target.value; save(); push(); } });
  const press = v => e => { if (e.type === 'pointerdown' ? e.target.id === 'gas' : gas) { gas = v; if (v && !playing) sound(true); } }; r.addEventListener('pointerdown', press(1)); addEventListener('pointerup', press(null)); addEventListener('pointercancel', press(null));
}
// ---- one physics step per frame, shared by the sound and the picture ----
const phys = { pitch: 0, pv: 0, heave: 0, hv: 0, wheel: 0, road: 0, crank: 0, last: 0, puffs: [], rpm: 0, load: 0, prevMph: 0, prevLoad: 0, flash: [] };
export function revs(rpm, load, dt) { // free-rev overlay: holding the button spins the engine without the car
  const E = ENGINES[garage.engine]; if (gas) phys.free = Math.min(E.red * 1.02, Math.max(phys.free || E.idle, E.idle) + (E.red * 1.1 - (phys.free || E.idle)) * dt * 1.7); else if (phys.free) { phys.free += (E.idle * .9 - phys.free) * dt * 1.5; if (phys.free < E.idle * 1.05) phys.free = 0; }
  // Keep the picked engine's own idle, and stretch the car's rev range to its redline.
  const map = rpm < 100 ? (playing ? E.idle : 0) : E.idle + Math.max(0, rpm - 750) / 5750 * (E.red - E.idle); phys.rpm = Math.max(map, phys.free || 0); phys.revving = !!phys.free; phys.load = gas ? 1 : phys.free ? .03 : clamp((load - 18) / 70, 0, 1);
  if (node && playing) node.port.postMessage({ rpm: phys.rpm, load: phys.load }); return phys;
}
export function stage(dt, mph) {
  if (!W || cv.offsetParent === null) return; const E = ENGINES[garage.engine], cs = getComputedStyle(document.documentElement), col = n => cs.getPropertyValue(n).trim(), fg = col('--fg'), dim = col('--dim'), line = col('--line'), pane = col('--pane2'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  g.clearRect(0, 0, W, H); const eh = H * .56;
  // Engine cutaway, slowed down enough to follow by eye.
  const slow = phys.rpm < 60 ? 0 : (.7 + phys.rpm / E.red * 2.6) * 360; const p0 = phys.crank; phys.crank = (phys.crank + slow * dt) % 720; const now = performance.now();
  E.fire.forEach((a, i) => { const hit = p0 <= phys.crank ? a >= p0 && a < phys.crank : a >= p0 || a < phys.crank; if (hit) { phys.flash[i] = now; if (phys.puffs.length < 40 && phys.rpm > 60) phys.puffs.push({ x: 0, y: 0, a: .25 + .45 * phys.load, r: 3 + 5 * phys.load, vx: -18 - mph * 2.2 - Math.random() * 22, vy: -6 - Math.random() * 8 }); } });
  if (E.rotary) rotary(E, eh, now, fg, line, pane); else pistons(E, eh, now, fg, line, pane, dim);
  g.fillStyle = dim; g.font = `400 ${Math.max(11, H * .034)}px B612`; g.textAlign = 'left'; g.fillText('Cutaway shown in slow motion', 2, H * .035 + 6);
  car(dt, mph, E, calm, dim, line);
}
const heat = (i, now, life = 230) => Math.max(0, 1 - (now - (phys.flash[i] || -1e9)) / life);
function pistons(E, eh, now, fg, line, pane, dim) {
  const n = E.cyl, vee = E.bank.includes(1), per = vee ? n / 2 : n, rows = vee ? 2 : 1, top = H * .075, rowH = (eh - top - 8) / rows, cw = Math.min((W - 20) / per, rowH * (vee ? .95 : .62)), x0 = (W - cw * per) / 2, idx = [0, 0];
  for (let i = 0; i < n; i++) {
    const b = vee ? E.bank[i] : 0, slot = E.pos ? E.pos[i] : idx[b]++, x = x0 + slot * cw, dir = vee && b ? -1 : 1, base = top + b * rowH, bore = cw * .72, bx = x + (cw - bore) / 2, a = ((phys.crank - E.fire[i] + 720) % 720) * Math.PI / 180, thr = rowH * .2, rod = rowH * .42;
    const crankY = dir > 0 ? base + rowH * .82 : base + rowH * .18, cyl0 = dir > 0 ? base + 2 : base + rowH - 2, px = thr * Math.sin(a), up = thr * Math.cos(a) + Math.sqrt(rod * rod - px * px), pin = crankY - dir * up, ph = rowH * .13, f = heat(i, now);
    g.fillStyle = pane; g.fillRect(bx, Math.min(cyl0, cyl0 + dir * rowH * .6), bore, rowH * .6);
    if (f > 0) { const crown = pin - dir * ph, y = Math.min(cyl0, crown), h = Math.abs(crown - cyl0); g.fillStyle = `rgba(255,${150 + 80 * f | 0},${40 + 120 * f | 0},${f * (.35 + .65 * phys.load)})`; g.fillRect(bx, y, bore, h); }
    g.strokeStyle = dim; g.lineWidth = Math.max(3, cw * .045); g.lineCap = 'round'; g.beginPath(); g.moveTo(x + cw / 2, pin); g.lineTo(x + cw / 2 + px, crankY - dir * thr * Math.cos(a)); g.lineTo(x + cw / 2, crankY); g.stroke();
    g.fillStyle = fg; g.fillRect(bx + 2, Math.min(pin, pin - dir * ph), bore - 4, ph); g.fillStyle = line; g.fillRect(bx + 2, pin - dir * ph * .65 - 1, bore - 4, 2);
    g.fillStyle = dim; g.beginPath(); g.arc(x + cw / 2, crankY, cw * .06 + 2, 0, 7); g.fill(); g.strokeStyle = dim; g.lineWidth = 2; g.beginPath(); g.moveTo(bx - 1, cyl0 + dir * rowH * .6); g.lineTo(bx - 1, cyl0); g.lineTo(bx + bore + 1, cyl0); g.lineTo(bx + bore + 1, cyl0 + dir * rowH * .6); g.stroke();
  }
}
function rotary(E, eh, now, fg, line, pane) {
  const R = Math.min(eh * .4, W * .2); [0, 1].forEach(k => {
    const cx = W / 2 + (k ? 1 : -1) * R * 1.25, cy = eh * .53, e = R * .13, th = (phys.crank * 1.5 + k * 180) * Math.PI / 180, f = Math.max(heat(k, now, 300), heat(k + 2, now, 300)); g.beginPath(); for (let i = 0; i <= 90; i++) { const t = i / 90 * 2 * Math.PI, x = cx + e * Math.cos(3 * t) + R * .87 * Math.cos(t), y = cy + e * Math.sin(3 * t) + R * .87 * Math.sin(t); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.fillStyle = f > 0 ? `rgb(255,${120 + 100 * (1 - f) | 0},${60 * (1 - f) | 0})` : pane; g.globalAlpha = f > 0 ? .3 + f * .6 : 1; g.fill(); g.globalAlpha = 1; g.strokeStyle = line; g.lineWidth = 5; g.stroke();
    const ox = cx + e * Math.cos(th), oy = cy + e * Math.sin(th), r = R * .84; g.beginPath(); for (let i = 0; i < 3; i++) { const a = th / 3 + i * 2 * Math.PI / 3, b = a + 2 * Math.PI / 3, m = a + Math.PI / 3; if (!i) g.moveTo(ox + r * Math.cos(a), oy + r * Math.sin(a)); g.quadraticCurveTo(ox + r * .82 * Math.cos(m), oy + r * .82 * Math.sin(m), ox + r * Math.cos(b), oy + r * Math.sin(b)); } g.fillStyle = fg; g.fill(); g.fillStyle = line; g.beginPath(); g.arc(cx, cy, R * .17, 0, 7); g.fill();
  });
}
// ---- the car: body on springs, drawn to the Cobalt's published length, height and wheelbase ----
const SHAPES = {
  sedan: [new Path2D('M20 104 L16 84 Q17 62 28 55 L66 50 Q94 26 124 18 Q170 8 214 15 Q248 24 280 49 Q330 53 356 65 Q374 74 377 90 L374 106 Z'), new Path2D('M82 50 Q104 29 128 24 L174 19 L176 50 Z M184 19 L212 21 Q240 30 262 50 L186 51 Z'), new Path2D('M180 19 L182 102 M262 51 L266 100 M98 58 L104 74')],
  coupe: [new Path2D('M20 104 L16 84 Q17 64 28 57 L58 52 Q98 24 136 17 Q176 9 212 16 Q248 25 282 50 Q332 54 357 66 Q374 75 377 90 L374 106 Z'), new Path2D('M78 51 Q112 26 146 22 L158 50 Z M154 20 Q184 16 210 21 Q240 31 262 51 L166 50 Z'), new Path2D('M162 52 L166 102 M264 52 L268 100')]
};
const ST = { stock: [24, 0, 1], low: [23, -9, 1.5], lift: [31, 15, .7], monster: [47, 46, .45] };
function car(dt, mph, E, calm, dim, line) {
  const st = ST[garage.stance], s = Math.min(W / 440, H * .4 / (garage.stance === 'monster' ? 175 : 132)), gx = W / 2 - 197 * s, gy = H - 10, ds = clamp(dt, 0, .04);
  const acc = (mph - phys.prevMph) / Math.max(dt, .001); phys.prevMph = mph; const dl = phys.load - phys.prevLoad; phys.prevLoad = phys.load;
  // Heavy damped springs: slow attack, overshoot, settle.
  const w = 7.5 * Math.sqrt(st[2]), z = .34; phys.pv += (-w * w * (phys.pitch - clamp(-acc * .0022, -.03, .04) - (gas ? -.016 : 0)) - 2 * z * w * phys.pv + dl * -.9) * ds; phys.pitch += phys.pv * ds; phys.hv += (-w * w * phys.heave - 2 * z * w * phys.hv + (mph > 5 ? (Math.random() - .5) * mph * 6 : 0)) * ds; phys.heave += phys.hv * ds;
  const sh = calm || phys.rpm < 60 ? 0 : E.shake * (phys.rpm < 1500 ? 1.1 : .35 + phys.load * .5), jx = sh * Math.sin(performance.now() * .061), jy = sh * Math.sin(performance.now() * .083);
  phys.wheel += mph * 17.6 / st[0] * .5 * dt * 2; phys.road = (phys.road + mph * 17.6 * dt) % 80;
  g.save(); g.translate(gx, gy); g.scale(s, s); g.strokeStyle = line; g.lineWidth = 3; g.beginPath(); g.moveTo(-400, 1); g.lineTo(900, 1); g.stroke(); g.lineWidth = 2; g.setLineDash([30, 50]); g.lineDashOffset = -phys.road; g.beginPath(); g.moveTo(-400, 6); g.lineTo(900, 6); g.stroke(); g.setLineDash([]);
  const ride = -112 - st[1] - (st[0] - 24) * .55;
  phys.puffs = phys.puffs.filter(p => (p.a -= dt * .7) > 0); for (const p of phys.puffs) { p.x += p.vx * dt * 3; p.y += p.vy * dt; p.r += dt * 16; g.fillStyle = `rgba(150,160,185,${p.a * .5})`; g.beginPath(); g.arc(16 + p.x, ride + 108 + p.y, p.r, 0, 7); g.fill(); }
  g.save(); g.translate(197 + jx, ride + 60 - phys.heave * .6 + jy); g.rotate(phys.pitch); g.translate(-197, -60);
  const [b, win, seam] = SHAPES[garage.body], gr = g.createLinearGradient(0, 10, 0, 106), dark = garage.paint === '#15171C'; gr.addColorStop(0, dark ? '#59637A' : mix(garage.paint, '#ffffff', .45)); gr.addColorStop(.42, garage.paint); gr.addColorStop(.6, dark ? '#2A2F3B' : garage.paint); gr.addColorStop(1, mix(garage.paint, '#000000', .55));
  g.fillStyle = gr; g.fill(b); g.strokeStyle = dark ? '#7C88A5' : mix(garage.paint, '#ffffff', .35); g.lineWidth = 1.6; g.stroke(b); g.fillStyle = '#0D1A33'; g.fill(win); g.strokeStyle = '#6E80AB'; g.lineWidth = 1; g.stroke(win); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.5; g.stroke(seam);
  g.fillStyle = '#FFF3CF'; g.beginPath(); g.moveTo(350, 66); g.lineTo(372, 78); g.lineTo(356, 80); g.closePath(); g.fill(); g.fillStyle = mph < phys.prevMph - .01 ? '#FF4032' : '#A3202A'; g.fillRect(18, 62, 9, 16);
  for (const x of [99, 306]) { g.fillStyle = '#05070D'; g.beginPath(); g.arc(x, 106 + st[1] * .2, Math.max(29, st[0] * .92 + 6), Math.PI, 0); g.fill(); } g.restore();
  for (const x of [99, 306]) wheel(x, -st[0], st[0], phys.wheel, mph, dim); g.restore();
}
function wheel(x, y, r, a, mph) {
  g.fillStyle = '#0B0D12'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#3B4257'; g.lineWidth = 1.5; g.stroke(); const q = r * .66; g.fillStyle = garage.rims === 'steel' ? '#AEB6C4' : garage.rims === 'dish' ? '#D7DCE6' : '#C2C9D6'; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill();
  const n = { steel: 9, five: 5, mesh: 12, dish: 6 }[garage.rims], blur = clamp(mph / 40, 0, .75); g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = 1 - blur; g.fillStyle = '#161A24';
  for (let i = 0; i < n; i++) { g.rotate(2 * Math.PI / n); if (garage.rims === 'steel') { g.fillRect(-r * .035, -q * .86, r * .07, q * .26); } else if (garage.rims === 'mesh') { g.beginPath(); g.moveTo(-q * .13, -q * .88); g.lineTo(q * .13, -q * .88); g.lineTo(0, -q * .4); g.fill(); } else { g.beginPath(); g.moveTo(-q * (n === 5 ? .36 : .24), -q * .84); g.lineTo(q * (n === 5 ? .36 : .24), -q * .84); g.lineTo(q * .06, -q * .26); g.lineTo(-q * .06, -q * .26); g.fill(); } }
  g.restore(); if (garage.rims === 'dish') { g.strokeStyle = '#F4F7FF'; g.lineWidth = r * .08; g.beginPath(); g.arc(x, y, q * .95, 0, 7); g.stroke(); } g.fillStyle = '#5B6478'; g.beginPath(); g.arc(x, y, r * .1, 0, 7); g.fill();
}
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
