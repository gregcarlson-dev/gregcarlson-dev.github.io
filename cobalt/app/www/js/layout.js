// Moving between screens, split view, and the layout editor behind the button in the top bar.
import { $, $$, esc, on, emit, store, settings, saveSettings, toast } from './core.js';
import { drive, layout, KINDS, save, board, titleOf, openSheet, closeSheet, askName } from './widgets.js';
import { paintDrive, setLayout } from './drive.js';
const NAMES = { drive: 'Drive', map: 'Map', phone: 'Phone', music: 'Music', widgets: 'Widgets', tuner: 'Tuner', car: 'Car', apps: 'Apps', settings: 'Settings' };
export let view = 'drive', side = null; let open = {}, last = 'map', ratio = store.get('ratio', 50);
export const shown = v => view === v || side === v;
export const setOpeners = o => { open = o; };
const LAY = { // simple choices for the other tabs, applied with a data attribute on <body>
  music: { t: 'Music layout', o: { split: 'Player and stations', player: 'Big player', list: 'Stations only' } },
  map: { t: 'Map layout', o: { full: 'Map, search and buttons', clean: 'Map only' } },
  tuner: { t: 'Tuner layout', o: { both: 'Engine and vehicle', engine: 'Engine only', car: 'Vehicle only', full: 'Full screen, no controls' } },
  apps: { t: 'App icons', o: { large: 'Large', small: 'Small' } },
  widgets: { t: 'Widget size', o: { normal: 'Normal', dense: 'More on screen' } }
};
export const lay = k => settings.lay?.[k] || Object.keys(LAY[k].o)[0];
export function applyLay() { for (const k in LAY) document.body.dataset[k] = lay(k); $$('#dock [data-go]').forEach(b => { b.hidden = !!settings.dockHide?.includes(b.dataset.go); }); $('#dock').style.setProperty('--n', $$('#dock [data-go]').filter(b => !b.hidden).length); }
function show(arg) {
  const m = $('main'); m.classList.toggle('split', !!side); m.style.setProperty('--sp', ratio + '%');
  $$('.view').forEach(e => { const v = e.id.slice(2); e.hidden = !shown(v); e.classList.toggle('p1', !!side && v === view); e.classList.toggle('p2', !!side && v === side); });
  $$('#dock [data-go]').forEach(b => { const o = shown(b.dataset.go); b.classList.toggle('on', o); b.dataset.go === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  document.body.dataset.view = view; document.body.classList.toggle('slim', !!side || !['drive', 'tuner'].includes(view)); $('#grip').hidden = !side;
  $('#splitb span').textContent = side ? 'Exit split' : 'Split: ' + NAMES[last === view ? (view === 'map' ? 'music' : 'map') : last]; $('#splitb').classList.toggle('on', !!side); $('#layb').hidden = !(view === 'drive' || LAY[view]);
  [view, side].forEach((v, i) => v && open[v]?.(i ? undefined : arg)); emit('view', view); try { history.replaceState(null, '', '#' + view); } catch {}
}
export function go(v, arg) { if (v !== view && view !== 'settings' && !side) last = view; view = v; side = null; if (v === 'drive') { const s = KINDS[layout().kind].side; if (s) side = s; } show(arg); }
export function split(v) { const t = v || (last === view ? (view === 'map' ? 'music' : 'map') : last); if (t === view) return; side = t; last = t; show(); }
export function unsplit(keep = view) { if (keep === side) last = view; view = keep; side = null; show(); }
export function initLayout() {
  applyLay(); on('settings', applyLay);
  $('#dock').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; e.stopPropagation(); const v = b.dataset.go; if (!side) return go(v); if (v === side) return unsplit(view); if (v === view) return unsplit(view); side = v; last = v; show(); });
  let hold; $('#dock').addEventListener('pointerdown', e => { const b = e.target.closest('[data-go]'); if (b && b.dataset.go !== view) hold = setTimeout(() => { split(b.dataset.go); b.addEventListener('click', x => { x.stopImmediatePropagation(); }, { once: true, capture: true }); }, 550); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => $('#dock').addEventListener(k, () => clearTimeout(hold)));
  $('#dock').addEventListener('contextmenu', e => e.preventDefault());
  $('#splitb').onclick = () => side ? unsplit() : split(); $('#layb').onclick = edit; on('layout', () => { paintDrive(); if (view === 'drive') go('drive'); }); on('open', go);
  const m = $('main'), gp = $('#grip'); gp.onclick = e => { const a = e.target.closest('button')?.dataset.g; if (a === 'l') unsplit(view); if (a === 'r') unsplit(side); };
  gp.onpointerdown = e => { if (e.target.closest('button')) return; gp.setPointerCapture(e.pointerId); const r = m.getBoundingClientRect(), tall = innerHeight > innerWidth; gp.onpointermove = x => { ratio = Math.min(88, Math.max(12, tall ? (x.clientY - r.top) / r.height * 100 : (x.clientX - r.left) / r.width * 100)); m.style.setProperty('--sp', ratio + '%'); }; gp.onpointerup = () => { gp.onpointermove = gp.onpointerup = null; const q = ratio; if (q > 78) { ratio = 50; return unsplit(view); } if (q < 22) { ratio = 50; return unsplit(side); } ratio = Math.round(q); store.set('ratio', ratio); show(); }; };
}
const shut = e => e.target.id === 'sheet' || e.target.closest('[data-s]');
function edit() {
  if (view !== 'drive') { const L = LAY[view]; openSheet(`<h2>${L.t}</h2><div class="pick one">${Object.entries(L.o).map(([k, t]) => `<button data-l="${k}" class="${lay(view) === k ? 'on' : ''}">${t}</button>`).join('')}</div>${dockHtml()}`); $('#sheet').onclick = e => { const b = e.target.closest('[data-l]'); if (b) { settings.lay = { ...settings.lay, [view]: b.dataset.l }; saveSettings(); closeSheet(); dispatchEvent(new Event('resize')); return; } if (dockTap(e)) return; if (shut(e)) closeSheet(); }; return; }
  const l = layout(), K = KINDS[l.kind];
  openSheet(`<h2>Drive layouts</h2><p class="meta">Swipe left or right on the Drive screen to switch.</p><div class="pick one">${drive.list.map((x, i) => `<button data-ly="${i}" class="${i === drive.cur ? 'on' : ''}">${esc(x.name)}<small>${KINDS[x.kind].name}</small></button>`).join('')}</div>
  <h3>Edit “${esc(l.name)}”</h3><form class="cfg"><label><span>Style</span><select name="kind">${Object.entries(KINDS).map(([k, x]) => `<option value="${k}" ${k === l.kind ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>${K.spots.map((t, n) => `<label><span>${t[0].toUpperCase() + t.slice(1)}</span><select name="s${n}"><option value="">Empty</option>${board.map(w => `<option value="${w.i}" ${l.slots[n] === w.i ? 'selected' : ''}>${esc(titleOf(w))}</option>`).join('')}</select></label>`).join('')}</form>
  <div class="acts"><button class="btn main" data-a="new">New layout</button><button class="btn" data-a="name">Rename</button>${drive.list.length > 1 ? '<button class="btn" data-a="del">Delete</button>' : ''}</div>${dockHtml()}`);
  const s = $('#sheet'); $('form', s).onchange = e => { const n = e.target.name; if (n === 'kind') { l.kind = e.target.value; save(); emit('layout'); return edit(); } l.slots[+n.slice(1)] = e.target.value || null; save(); };
  s.onclick = e => { const b = e.target.closest('[data-ly]'), a = e.target.closest('[data-a]')?.dataset.a; if (b) { setLayout(+b.dataset.ly); return edit(); } if (dockTap(e)) return; if (a === 'new') return askName('Name this layout', 'My layout', t => { drive.list.push({ kind: 'quad', name: t, slots: [...l.slots] }); setLayout(drive.list.length - 1); edit(); }); if (a === 'name') return askName('Rename layout', l.name, t => { l.name = t; save(); }); if (a === 'del') { drive.list.splice(drive.cur, 1); toast(l.name + ' deleted'); setLayout(0); return closeSheet(); } if (shut(e)) closeSheet(); };
}
const dockHtml = () => `<h3>Menu bar</h3><div class="pick">${Object.keys(NAMES).filter(k => k !== 'settings' && k !== 'drive').map(k => `<button data-dk="${k}" class="${settings.dockHide?.includes(k) ? '' : 'on'}" aria-pressed="${!settings.dockHide?.includes(k)}">${NAMES[k]}</button>`).join('')}</div>`;
function dockTap(e) { const b = e.target.closest('[data-dk]'); if (!b) return false; const h = new Set(settings.dockHide || []), k = b.dataset.dk; h.has(k) ? h.delete(k) : h.add(k); settings.dockHide = [...h]; saveSettings(); b.classList.toggle('on', !h.has(k)); return true; }
