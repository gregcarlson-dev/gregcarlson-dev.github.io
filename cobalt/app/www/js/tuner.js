// Tuner: pick an engine and a vehicle, rev it, drive it through the gears, or let it follow your real car.
import { $, $$, store, on, clamp, esc, toast, settings } from './core.js';
import { ENGINES, Drivetrain, cyl } from './engine.js'; import { WORLDS, DRIVERS } from './names.js';
import { disp } from './drive.js'; import { shown, lay } from './layout.js';
const VN = { cabin: 'Cabin', exhaust: 'Exhaust', outside: 'Outside' }, MODES = { rev: 'Rev', drive: 'Drive', car: 'My car' };
const BODY = { sedan: ['Kestrel', 'Compact'], hatch: ['Pepper', 'Hot hatch'], wagon: ['Wayfarer', 'Wagon'], van: ['Homestead', 'Minivan'], suv: ['Ridgeback', 'SUV'], pickup: ['Haybale', 'Pickup'], muscle: ['Bruiser', 'Muscle car'], loaf: ['Loaf', 'Micro van'], limo: ['Boulevard', 'Limo'], concept: ['Comet', 'Concept car'], moto: ['Iron Pony', 'Motorcycle'] }, RIMS = { alloy: 'Alloy', black: 'Black alloy', five: '5-spoke', mesh: 'Mesh', dish: 'Deep dish', steel: 'Steel' }, STANCE = { stock: 'Stock', low: 'Lowered', lift: 'Lifted', monster: 'Monster' };
const PAINT = { '#15171C': 'Black', '#E9ECEF': 'White', '#8F98A3': 'Silver', '#4A5160': 'Gunmetal', '#1446D8': 'Cobalt blue', '#0B6E8A': 'Teal', '#B3131B': 'Red', '#F08A00': 'Orange', '#F2C400': 'Yellow', '#1E6B3A': 'Green', '#5B2A86': 'Purple', '#6A3B22': 'Bronze' };
export const garage = Object.assign({ engine: 'ecotec', view: 'exhaust', vol: .8, paint: '#15171C', rims: 'steel', stance: 'stock', body: 'sedan', world: 'mountain', driver: 'george', shades: true, arm: 'window', mode: 'rev', auto: true }, store.get('garage', {}));
if (!ENGINES[garage.engine]) garage.engine = 'ecotec'; if (!BODY[garage.body]) garage.body = 'sedan'; if (!RIMS[garage.rims]) garage.rims = 'alloy';
const save = () => store.set('garage', garage), E = () => ENGINES[garage.engine];
let ac, node, gain, playing = false, tab = 'engine', gas = 0, brake = 0, wait = 0, G3, loading, popNow = 0, S = {}; const dt0 = new Drivetrain(E()); dt0.mode = garage.mode; dt0.auto = garage.auto;
export const isPlaying = () => playing;

// ---------- sound ----------
const packs = {};
async function pack(id0) { const id = ENGINES[id0].snd || id0; // one compressed file per engine, about 600 KB, fetched when you pick it
  if (packs[id]) return packs[id]; const [j, b] = await Promise.all([fetch(`snd/${id}.json`).then(r => r.json()), fetch(`snd/${id}.ogg`).then(r => { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); })]), a = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(b), L = a.getChannelData(0), R = a.getChannelData(1);
  let at = 0, m = 0; for (let i = 0; i < 5000; i++) if (Math.abs(L[i]) > m) { m = Math.abs(L[i]); at = i; } const d = at - j.mark; // a tick at the front shows any delay the decoder added
  for (const k in packs) delete packs[k]; return packs[id] = { L, R, loops: j.loops.map(l => [l[0], l[1], l[2] + d, l[3], l[4]]), start: j.start && [j.start[0] + d, j.start[1]], pops: j.pops.map(p => [p[0] + d, p[1]]) };
}
async function useEngine() { const id = garage.engine; if (!node) return; const p = await pack(id); if (garage.engine !== id) return; node.port.postMessage({ pack: { ...p, k: ac.sampleRate / 48000 }, turbo: ENGINES[id].turbo || 0, view: garage.view }); return p; }
export async function sound(want = !playing) {
  if (loading) return; if (want) {
    loading = true; btn(); try {
      if (!ac) { ac = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }); await ac.audioWorklet.addModule('js/worklet.js'); node = new AudioWorkletNode(ac, 'engine', { outputChannelCount: [2] }); gain = ac.createGain(); gain.gain.value = garage.vol; node.connect(gain).connect(ac.destination); }
      await ac.resume(); const p = await useEngine(); playing = true; node.port.postMessage({ on: 1 }); if (garage.mode !== 'car') { dt0.set(E()); if (p?.start) { node.port.postMessage({ crank: 1 }); wait = p.start[1] / 48000 - .32; } else wait = .6; }
    } catch (e) { toast('Engine sound can’t start in this browser: ' + e.message, true); } loading = false; btn(); return;
  }
  playing = false; dt0.stop(); node?.port.postMessage({ on: 0 }); setTimeout(() => !playing && ac?.suspend(), 1600); btn();
}
const btn = () => { const b = $('#snd'); if (!b) return; b.textContent = loading ? 'Starting' : playing ? 'Stop engine' : 'Start engine'; b.classList.toggle('main', !playing); };

// ---------- controls ----------
const pick = (k, o, c = '') => `<div class="pick ${c}" data-k="${k}">${Object.entries(o).map(([v, t]) => `<button data-v="${v}" class="${String(garage[k]) === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
function col() {
  const e = E(); $('#tcol').innerHTML = `<div class="seg">${[['engine', 'Engine'], ['car', 'Vehicle'], ['who', 'Driver'], ['place', 'Scenery'], ['mix', 'Sound']].map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>` + (tab === 'engine' ? `<div class="pick one eng" data-k="engine">${Object.entries(ENGINES).map(([k, x]) => `<button data-v="${k}" class="${k === garage.engine ? 'on' : ''}">${esc(x.name)}<small>${esc(x.kind)}, ${esc(x.car)}, ${x.red.toLocaleString()} rpm</small></button>`).join('')}</div>`
    : tab === 'car' ? `<h2>Vehicle</h2><div class="pick" data-k="body">${Object.entries(BODY).map(([v, [n, k]]) => `<button data-v="${v}" class="${garage.body === v ? 'on' : ''}">${n}<small>${k}</small></button>`).join('')}</div><h2>Paint</h2><div class="pick sw" data-k="paint">${Object.entries(PAINT).map(([v, t]) => `<button data-v="${v}" aria-label="${t}" class="${garage.paint === v ? 'on' : ''}" style="background:${v}"></button>`).join('')}</div><label class="own">Any color <input type="color" id="cust" value="${garage.paint}" aria-label="Any color"></label><h2>Wheels</h2>${pick('rims', RIMS)}<h2>Stance</h2>${pick('stance', STANCE)}`
    : tab === 'who' ? `<h2>Who’s driving</h2>${pick('driver', DRIVERS)}<h2>Sunglasses</h2>${pick('shades', { true: 'On', false: 'Off' })}<h2>Left arm</h2>${pick('arm', { window: 'Out the window', wheel: 'On the wheel' })}`
    : tab === 'place' ? `<h2>Scenery</h2>${pick('world', WORLDS)}<p class="meta">It rolls by with your speed. Use Drive to move, or My car to follow the real one.</p>`
    : `<h2>Listen from</h2>${pick('view', VN)}<h2>Volume</h2><input type="range" id="vol" min="0" max="1" step=".02" value="${garage.vol}" aria-label="Engine volume"><p class="meta">${esc(e.name)}: ${e.snd ? 'uses the 2.2 Ecotec’s simulated sound with a turbo added.' : 'generated from a physics model of the real engine (Engine Sim by Ange Yaghi, MIT license), then blended live by rpm and throttle.'}</p>`);
}
function pedals() { $('#ped').innerHTML = `<div class="seg md" role="group" aria-label="Mode">${Object.entries(MODES).map(([k, t]) => `<button data-mode="${k}" class="${garage.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div><button class="btn ${playing ? '' : 'main'}" id="snd">${playing ? 'Stop engine' : 'Start engine'}</button>${garage.mode === 'car' ? '<p class="msg">Follows your car’s rpm and throttle.</p>' : `<button class="btn" id="gas">${garage.mode === 'drive' ? 'Gas' : 'Hold to rev'}</button>${garage.mode === 'drive' ? `<button class="btn" id="brk">Brake</button><div class="sh"><button class="btn" data-sh="-1" aria-label="Shift down">−</button><button class="btn" data-sh="1" aria-label="Shift up">+</button><button class="btn ${garage.auto ? 'on' : ''}" id="auto">Auto</button></div>` : ''}`}`; }
export function initTuner() {
  const r = $('#v-tuner'); r.innerHTML = `<div class="stage"><canvas id="stage" role="img" aria-label="Running engine and vehicle in 3D"></canvas><div class="hud"><b id="hg"></b><span id="hs"></span></div><em id="hl" hidden>Rev limit</em><div id="ped"></div></div><div class="col" id="tcol"></div>`; col(); pedals();
  r.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.tab) { tab = b.dataset.tab; return col(); } if (b.id === 'snd') return sound(); if (b.dataset.sh) return dt0.shift(+b.dataset.sh); if (b.id === 'auto') { garage.auto = dt0.auto = !garage.auto; save(); return b.classList.toggle('on', garage.auto); }
    if (b.dataset.mode) { garage.mode = dt0.mode = b.dataset.mode; save(); dt0.v = 0; dt0.gear = 1; if (garage.mode !== 'car' && playing && !dt0.run) dt0.start(); return pedals(); }
    const k = b.parentElement.dataset.k; if (!k) return; garage[k] = k === 'shades' ? b.dataset.v === 'true' : b.dataset.v; save(); $$('button', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); if (k === 'engine') swap(); else if (k === 'view') node?.port.postMessage({ view: garage.view }); else dress();
  });
  r.addEventListener('input', e => { if (e.target.id === 'vol') { garage.vol = +e.target.value; save(); if (gain) gain.gain.value = garage.vol; } if (e.target.id === 'cust') { garage.paint = e.target.value; save(); dress(); } });
  const hold = (id, v) => { if (id === 'gas') { gas = v; if (v && !playing) sound(true); } if (id === 'brk') brake = v; $('#' + id)?.classList.toggle('dn', !!v); }; let held = null;
  r.addEventListener('pointerdown', e => { const b = e.target.closest('#gas,#brk'); if (b) { held = b.id; hold(held, 1); e.preventDefault(); } }); ['pointerup', 'pointercancel', 'blur'].forEach(k => addEventListener(k, () => { if (held) { hold(held, 0); held = null; } })); r.addEventListener('contextmenu', e => { if (e.target.closest('#ped')) e.preventDefault(); });
  const key = v => e => { if (!shown('tuner') || garage.mode === 'car' || /INPUT|SELECT/.test(e.target.tagName) || !$('#sheet').hidden) return; const k = { ArrowUp: 'gas', w: 'gas', ' ': 'gas', ArrowDown: 'brk', s: 'brk' }[e.key]; if (k) { e.preventDefault(); if (!e.repeat) hold(k, v); } else if (v && !e.repeat && /^[eq]$/i.test(e.key)) dt0.shift(/e/i.test(e.key) ? 1 : -1); }; addEventListener('keydown', key(1)); addEventListener('keyup', key(0));
}
function swap() { const run = dt0.run; dt0.set(E()); if (run) dt0.start(); if (playing) useEngine().catch(() => toast('That engine’s sound couldn’t load. Check the connection.', true)); G3?.setEngine(E(), garage.engine); }
const dress = () => { if (!G3) return; G3.toys(settings.fun); G3.setWorld(garage.world); G3.setCar(garage.body, garage.paint, garage.rims, garage.stance, { driver: garage.driver, shades: garage.shades, arm: garage.arm }); }; let funny = ''; on('settings', () => { const k = [settings.fun?.eyes, settings.fun?.disco].join(); if (k !== funny) { funny = k; dress(); } });
export function setEngine(id) { garage.engine = id; save(); swap(); col(); }

// ---------- one step per frame, shared by the sound, the picture and the rev counter ----------
export function revs(rpm, load, dt) {
  const sim = garage.mode !== 'car' && shown('tuner'); popNow = 0;
  if (!sim) { dt0.follow(playing && rpm < 100 ? 0 : rpm, load, dt); if (!shown('tuner')) gas = brake = 0; }
  else if (wait > 0) { wait -= dt; const t = wait; dt0.rpm = t > 2.3 ? 230 : t > 1.7 ? dt0.rpm + (E().idle * 2.1 - dt0.rpm) * Math.min(1, dt * 9) : dt0.rpm + (E().idle - dt0.rpm) * Math.min(1, dt * 3); dt0.load = 0; if (wait <= 0) { const r = dt0.rpm; dt0.start(); dt0.rpm = r; } }
  else dt0.step(dt, gas, brake);
  for (const [, g] of dt0.events.splice(0)) { node && playing && node.port.postMessage({ pop: g }); popNow = Math.max(popNow, g); }
  if (node && playing) node.port.postMessage({ rpm: dt0.rpm, load: dt0.load, cut: dt0.cut }); S.lim = sim && dt0.rpm > E().red * .985 && gas ? 1 : 0; disp.max = sim ? E().red * 1.07 : null; return { rpm: dt0.rpm, revving: sim };
}
let cvs, hud = '', first = true, calm = matchMedia('(prefers-reduced-motion:reduce)');
let home, skip = 0; const spot = () => shown('tuner') ? home : $$('.engw').find(e => e.offsetParent); // the one 3D view lives in the Tuner, or in the engine widget on Drive
export const watched = () => { home ||= $('.stage'); return spot(); };
export function stage(dt, mph) {
  const host = watched(), mine = host === home; if (!host) return; if (!mine && (skip += dt) < .03) return; if (!mine) { dt = skip; skip = 0; }
  const c = cvs ||= $('#stage'); if (c.parentElement !== host) host.prepend(c); if (first) { first = false; import('./scene3d.js').then(m => { m.init(c); G3 = m; m.setEngine(E(), garage.engine); dress(); const fit = () => { m.size(c.clientWidth, c.clientHeight); m.room(c.parentElement === home ? $('#ped').offsetHeight : 0); }, ro = new ResizeObserver(fit); ro.observe(c); ro.observe($('#ped')); fit(); }).catch(e => { console.error(e); c.insertAdjacentHTML('afterend', '<p class="empty no3d">The 3D view needs graphics this browser has turned off. The sound still works.</p>'); }); }
  const e = E(), sim = mine && garage.mode !== 'car', v = sim ? dt0.v : mph * .44704, h = sim ? (garage.mode === 'drive' ? dt0.gear + '|' + Math.round(dt0.v * 2.237) + ' mph' : 'N|' + (lay('tuner') === 'full' ? e.name : '')) : '|' + e.name; if (h !== hud) { hud = h; const [a, b] = h.split('|'); $('#hg').textContent = a; $('#hs').textContent = b; } $('#hl').hidden = !S.lim;
  G3?.frame(dt, { rpm: dt0.rpm, x: dt0.rpm / e.red, load: dt0.load, hot: dt0.hot, cut: dt0.cut, limit: S.lim, pop: popNow, v, brake, rev: mine && garage.mode === 'rev' }, mine ? lay('tuner') : host.dataset.how, calm.matches);
}
