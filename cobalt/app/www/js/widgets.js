// Widget engine: fetching, caching, the board, the API library and the build-your-own tool.
import { $, $$, esc, store, emit, on, helper, api, loc, miles, toast, say, ago, settings, safeUrl, put } from './core.js';
import { CATALOG, CATS, TOTAL, byId, loadMore } from './catalog.js';

export const live = { obd: {}, trip: { mi: 0, sec: 0, gal: 0, max: 0 }, vin: '' }; // filled by main.js
export const hooks = { go() {}, play() {}, player: () => '', open() {} };
let keys = store.get('keys', {});

// ---------- fetching ----------
export async function get(url, o = {}) { try { return await get1(url, o); } catch (e) { if (!e.again || o.ms) throw e; await new Promise(r => setTimeout(r, 1200)); return get1(url, o); } }
const again = m => Object.assign(new Error(m), { again: true });
async function get1(url, { text, headers, ms = 12000, keep } = {}) {
  const ck = 'raw:' + url; if (keep) { const c = store.get(ck); if (c && Date.now() - c.t < keep * 6e4) return c.v; }
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms); let r;
  try { r = await fetch(url, { headers, signal: ctl.signal, referrerPolicy: 'strict-origin-when-cross-origin' }); }
  catch (e) {
    if (e.name === 'AbortError') throw again('The source took too long to answer.');
    if (!navigator.onLine) throw new Error('No internet connection.');
    if (!helper.on) throw again('The source didn’t answer this web page. It may be busy, or it may only work when the head unit runs on the phone.');
    r = await fetch('/api/proxy?u=' + encodeURIComponent(url), { headers: { 'X-Head-Unit': '1' } });
  } finally { clearTimeout(tm); }
  if (r.status === 429) throw new Error('The source is busy right now. It will try again soon.');
  if (r.status === 401 || r.status === 403) throw new Error('The source refused the request. If it needs a key, check the key.');
  if (!r.ok) throw new Error('The source answered with error ' + r.status + '.');
  const v = text ? await r.text() : await r.json(); if (keep) store.set(ck, { t: Date.now(), v }); return v;
}
const ctx = () => ({ get, api, lat: loc.lat, lon: loc.lon, obd: live.obd, trip: live.trip, vin: live.vin });

// ---------- instances ----------
const CUSTOM = { id: 'custom', cat: 'custom', name: 'My API', src: 'Your own source', ttl: 15, many: 1, blurb: 'A value from any web address you choose.', title: o => o.name || 'My API', async run(c, o) {
  let v = await c.get(o.url); for (const k of o.path) v = v?.[k]; if (v == null) throw new Error('That field isn’t in the reply any more.');
  return { big: typeof v === 'number' ? v.toLocaleString(undefined, { maximumFractionDigits: 3 }) : String(v).slice(0, 80), unit: o.unit, sub: new URL(o.url).hostname, rows: [] };
} };
export const def = id => id === 'custom' ? CUSTOM : byId[id];
export const optsOf = (d, o = {}) => { const r = { ...o }; (d.cfg || []).forEach(f => { if (r[f.k] == null) r[f.k] = typeof f.d === 'function' ? f.d() : f.d; }); return r; };
export const titleOf = w => { const d = def(w.id); return d.title ? d.title(optsOf(d, w.o)) : d.name; };
let uid = Date.now(); const mk = (id, size = 's', o = {}) => ({ i: 'w' + (uid++).toString(36), id, o, size });
const onPhone = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
const START = () => [mk('wx-now', 'w'), mk(onPhone ? 'rd-price' : 'wx-air'), mk('wx-alerts'), mk('nat-seen', 'w'), mk('sky-iss'), mk('car-recall'), mk('car-trip'), mk('ev-holiday'), mk('rd-gas', 'w'), mk('car-vitals')];
const kept = store.get('board'); if (kept?.some(w => /^x-/.test(w.id))) await loadMore().catch(() => {}); // only pay for the second file if the board uses it
export let board = kept || START(); board = board.filter(w => def(w.id));
// Drive layouts: each has a kind, a name and its own widget spots. Swipe the Drive screen or use the layout button to change.
export const KINDS = { classic: { name: 'Speed and two widgets', n: 2, spots: ['left', 'right'] }, quad: { name: 'Four widgets', n: 4, spots: ['top left', 'top right', 'bottom left', 'bottom right'] }, one: { name: 'Speed and one big widget', n: 1, spots: ['main spot'] }, focus: { name: 'Speed only', n: 0, spots: [] }, map: { name: 'Speed and map', n: 0, spots: [], side: 'map' }, music: { name: 'Speed and music', n: 0, spots: [], side: 'music' } };
const find1 = id => board.find(w => w.id === id)?.i, first = store.get('slots') || [find1('wx-now'), find1('rd-gas')];
export const drive = store.get('drive') || { cur: 0, list: [{ kind: 'classic', name: 'Classic', slots: first }, { kind: 'map', name: 'Map', slots: [] }, { kind: 'quad', name: 'Four up', slots: [first[0], first[1], find1('wx-alerts'), find1('car-trip')] }, { kind: 'focus', name: 'Focus', slots: [] }] };
export const layout = () => drive.list[drive.cur] || (drive.cur = 0, drive.list[0]);
export const slots = () => layout().slots.slice(0, KINDS[layout().kind].n);
export const pages = store.get('pages') || { cur: 'home', list: [['home', 'Home']] };
const pageOf = w => pages.list.some(p => p[0] === w.p) ? w.p : 'home', here = () => board.filter(w => pageOf(w) === pages.cur);
export const save = () => { store.set('board', board); store.set('drive', drive); store.set('pages', pages); emit('board'); };
export const inst = i => board.find(w => w.i === i);
export function addWidget(id, o = {}, size) { const w = mk(id, size || (['nat-seen', 'wx-now', 'wx-radar', 'sky-apod'].includes(id) ? 'w' : 's'), o); w.p = pages.cur; board.push(w); save(); refresh(w); return w; }
// Minimized widgets keep updating and show as round icons at the top.
export const mins = (store.get('mins') || []).filter(i => board.some(w => w.i === i)); const keepMins = () => { store.set('mins', mins); emit('pins'); };
export function minimize(i) { if (!mins.includes(i)) mins.push(i); if (mins.length > 6) mins.shift(); keepMins(); } export function unmin(i) { const n = mins.indexOf(i); if (n >= 0) mins.splice(n, 1); keepMins(); }
export function whereTo(w) { // asked right after adding, so it's clear where the widget went
  const k = KINDS[layout().kind], now = i => { const x = inst(slots()[i]); return x ? 'Replaces ' + titleOf(x) : 'Empty now'; };
  openSheet(`<h2>Where should ${esc(titleOf(w))} go?</h2><p class="meta">You can change this any time by tapping the widget.</p><div class="rows">${k.spots.map((t, n) => `<button class="row" data-w="${n}"><span><b>Drive screen, ${t}</b><small>${esc(now(n))}</small></span></button>`).join('')}<button class="row" data-w="p"><span><b>Widgets page only</b><small>Under ${esc(pages.list.find(p => p[0] === pageOf(w))[1])}</small></span></button><button class="row" data-w="m"><span><b>Minimized at the top</b><small>A round icon on every screen</small></span></button></div>`);
  sheet().onclick = e => { const a = e.target.closest('[data-w]')?.dataset.w; if (a == null) { if (e.target === sheet() || e.target.closest('[data-s]')) closeSheet(); return; } if (a === 'm') minimize(w.i); else if (a !== 'p') { layout().slots[+a] = w.i; save(); } closeSheet(); toast(a === 'm' ? 'Minimized at the top' : a === 'p' ? 'Added to the Widgets page' : 'Added to the Drive screen'); };
}
export function pin(i, n) { const s = layout().slots; if (s[n] === i) s[n] = null; else { s.forEach((x, k) => { if (x === i) s[k] = null; }); s[n] = i; } save(); return s[n] === i; }

const state = {}, ckey = w => 'c:' + w.id + ':' + JSON.stringify(w.o || {});
export function viewOf(w) { return state[w.i] ||= (() => { const c = store.get(ckey(w)); return c ? { v: c.v, t: c.t, at: c.at } : {}; })(); }
let busy = 0; const queue = [];
function pump() { while (busy < 4 && queue.length) { const f = queue.shift(); busy++; f().finally(() => { busy--; pump(); }); } }
const needsKey = d => d.key && !d.key.f.every(([k]) => keys[d.id]?.[k]);
export function refresh(w, force) {
  const d = def(w.id), s = viewOf(w); if (s.loading) return s.loading;
  if (d.phone && !helper.on) { s.err = 'phone'; emit('widget', w.i); return Promise.resolve(); }
  if (needsKey(d)) { s.err = 'key'; emit('widget', w.i); return Promise.resolve(); }
  const moved = d.loc && s.at && miles(s.at[0], s.at[1], loc.lat, loc.lon) > 3;
  if (!force && !moved && s.v && Date.now() - s.t < d.ttl * 6e4) return Promise.resolve();
  if (!force && s.failT && Date.now() - s.failT < 6e4) return Promise.resolve();
  return s.loading = new Promise(res => {
    const job = async () => { try { const v = await d.run(ctx(), optsOf(d, w.o), keys[d.id]); s.v = v; s.t = Date.now(); s.at = [loc.lat, loc.lon]; s.err = null; s.failT = 0; if (!d.builtin) store.set(ckey(w), { v, t: s.t, at: s.at }); } catch (e) { s.err = e.message || String(e); s.failT = Date.now(); } s.loading = null; emit('widget', w.i); res(); };
    if (d.builtin) job(); else { queue.push(job); pump(); if (!s.v) emit('widget', w.i); }
  });
}
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.wg,.pv')) e.target.remove(); }, true);
export const refreshAll = f => board.forEach(w => { if (f || onScreen(w)) refresh(w, f); });
// Keeps the phone light: only widgets you can see are refreshed, plus weather and its alerts.
const onScreen = w => slots().includes(w.i) || mins.includes(w.i) || /^wx-(now|alerts)$/.test(w.id) || !root().hidden;
setInterval(() => { if (!document.hidden) board.forEach(w => { if (!def(w.id).builtin && onScreen(w)) refresh(w); }); }, 30000);
setInterval(() => { if (!document.hidden) board.forEach(w => { if (def(w.id).builtin && onScreen(w)) refresh(w, true); }); }, 1000);
on('place', () => refreshAll()); on('helper', h => h.on && refreshAll()); on('online', () => refreshAll());

// ---------- drawing ----------
function bars(b) { if (!b?.length) return ''; const vs = b.map(x => +x.v || 0), mx = Math.max(...vs), mn = Math.min(...vs, mx > 40 ? Math.min(...vs) - (mx - Math.min(...vs)) * .6 - 1 : 0); return `<div class="bars">${b.map(x => `<span><b>${esc(x.t)}</b><i style="height:${mx === mn ? 0 : Math.max(2, ((+x.v || 0) - mn) / (mx - mn) * 100)}%"></i><em>${esc(x.l)}</em></span>`).join('')}</div>`; }
function radar(r) { return `<div class="radar" style="--px:${r.px * 100}%;--py:${r.py * 100}%">${r.cells.map(c => `<span style="left:${c.x * 50}%;top:${c.y * 50}%"><img src="${esc(c.base)}" alt="" loading="lazy"><img src="${esc(c.over)}" alt="" loading="lazy"></span>`).join('')}<i></i></div>`; }
const rowHtml = (r, k) => { const act = r.go || r.play || r.url, tag = act ? 'button' : 'div'; return `<${tag} class="row${r.img ? ' im' : ''}" ${act ? `data-act="${k}"` : ''}>${r.img ? `<img src="${esc(r.img)}" alt="" loading="lazy">` : ''}<span><b>${esc(r.t)}</b>${r.s ? `<small>${esc(r.s)}</small>` : ''}</span>${r.v != null && r.v !== '' ? `<em>${esc(r.v)}</em>` : ''}</${tag}>`; };
export function body(s, size, d) {
  const v = s.v;
  if (s.err === 'key') return `<p class="msg">Needs a free key. Tap to set it up.</p>`;
  if (s.err === 'phone') return `<p class="msg">Works when the head unit runs on the phone.</p>`;
  if (!v) return s.err ? `<p class="msg">${esc(s.err)}</p>` : `<p class="msg load">Loading ${esc(d.src)}</p>`;
  const len = String(v.big ?? '').length, n = size === 'l' ? 5 : size === 'w' ? 3 : size === 'd' ? 2 : 0;
  const head = `${v.big !== '' && v.big != null ? `<div class="big${len > 16 ? ' xl' : len > 7 ? ' lg' : ''} ${v.tone || ''}">${esc(v.big)}${v.unit ? `<small>${esc(v.unit)}</small>` : ''}</div>` : ''}${v.sub ? `<p class="sub${v.big === '' || v.big == null ? ' solo' : ''}">${esc(v.sub)}</p>` : ''}`;
  if (v.radar) return radar(v.radar) + `<p class="cap">${esc(v.sub)}<small>${esc(v.credit)}</small></p>`;
  if (v.img) return `<img class="hero" src="${esc(v.img)}" alt="" loading="lazy"><p class="cap">${esc(v.sub)}${v.credit ? `<small>${esc(v.credit)}</small>` : ''}</p>`;
  const extra = v.bars && size !== 's' ? bars(v.bars) : n && v.rows?.length ? `<div class="rows">${v.rows.slice(0, n).map(r => rowHtml({ t: r.t, s: size === 'l' ? r.s : '', v: r.v })).join('')}</div>` : '';
  return `<div class="hd">${head}</div>${extra}${size === 'l' && v.bars && v.rows?.length ? `<div class="rows">${v.rows.slice(0, 3).map(r => rowHtml({ t: r.t, v: r.v })).join('')}</div>` : ''}`;
}
export const card = (w, size = w.size) => { if (w.id === 'au-player') return hooks.player(size); if (w.id === 'car-engine') return `<div class="engw" data-how="${esc(w.o?.how || 'engine')}"></div>`; const d = def(w.id), s = viewOf(w), old = s.v && !d.builtin && Date.now() - s.t > Math.max(d.ttl * 3, 20) * 6e4; return `<header><span>${esc(titleOf(w))}</span>${old ? `<time>${ago(s.t)}</time>` : ''}</header><div class="wb">${body(s, size, d)}</div>`; };

// ---------- board ----------
let editing = false, mode = 'board', cat = 'all', find = '', noKey = false;
const root = () => $('#v-widgets');
export function drawBoard() {
  mode = 'board'; setTimeout(refreshAll, 0); root().innerHTML = `<div class="bar"><h1>Widgets</h1><button class="btn" data-w="edit">${editing ? 'Done' : 'Arrange'}</button><button class="btn main" data-w="lib">Add widgets</button></div>
  <div class="seg pages">${pages.list.map(([k, t]) => `<button data-pg="${k}" class="${k === pages.cur ? 'on' : ''}">${esc(t)}</button>`).join('')}<button data-pg="+" aria-label="Add a page">Add page</button>${editing && pages.cur !== 'home' ? '<button data-pg="-">Delete this page</button>' : ''}</div>
  <div class="board ${editing ? 'edit' : ''}">${here().map(w => `<article class="wg ${w.size}" data-i="${w.i}" tabindex="0" role="button" aria-label="${esc(titleOf(w))}">${card(w)}${editing ? `<div class="tools"><button data-t="-1" aria-label="Move earlier">◀</button><button data-t="size">${{ s: 'Small', w: 'Wide', l: 'Large' }[w.size]}</button><button data-t="1" aria-label="Move later">▶</button><button data-t="del" class="del">Remove</button></div>` : ''}</article>`).join('') || '<p class="empty">Nothing on this page yet. Tap Add widgets to choose from the library.</p>'}</div>`;
}
on('widget', i => { if (mode === 'board' && !editing) { const e = $(`[data-i="${i}"]`, root()); put(e, card(inst(i))); } });

// ---------- library ----------
const listed = w => (cat === 'all' || (cat === 'listed' ? w.listed : w.cat === cat)) && (!noKey || !w.key) && (!find || (w.name + ' ' + w.src + ' ' + w.blurb).toLowerCase().includes(find.toLowerCase()));
export function drawLib() {
  mode = 'lib'; const n = k => CATALOG.filter(w => k === 'all' || (k === 'listed' ? w.listed : w.cat === k)).length;
  root().innerHTML = `<div class="bar"><button class="btn" data-w="back">Back</button><input id="libq" type="search" placeholder="Search ${TOTAL} widgets" value="${esc(find)}" aria-label="Search widgets"><label class="chk"><input type="checkbox" id="nokey" ${noKey ? 'checked' : ''}><span>No key needed</span></label></div>
  <div class="lib"><nav aria-label="Categories">${[['all', 'Everything'], ['listed', 'From the API list'], ...CATS].map(([k, t]) => `<button data-c="${k}" class="${cat === k ? 'on' : ''}">${t}<i>${n(k)}</i></button>`).join('')}<button data-c="custom" class="own ${cat === 'custom' ? 'on' : ''}">Build your own</button></nav><div class="res"></div></div>`;
  drawRes(); if (CATALOG.length < TOTAL) loadMore().then(() => { if (mode === 'lib') { const y = $('.lib nav', root()).scrollTop, f = document.activeElement?.id === 'libq'; drawLib(); $('.lib nav', root()).scrollTop = y; if (f) $('#libq').focus(); } }).catch(() => toast('Part of the library couldn’t load. Check the connection and reopen it.', true));
}
function drawRes() {
  const r = $('.res', root()); if (cat === 'custom') return drawBuilder(r);
  const have = new Set(board.map(w => w.id)), l = CATALOG.filter(listed);
  r.innerHTML = l.map(w => `<button class="item" data-id="${w.id}"><b>${esc(w.name)}</b><span>${esc(w.blurb)}</span><small>${esc(w.src)}${w.key ? '<i class="tag k">Free key</i>' : ''}${w.phone && !helper.on ? '<i class="tag">Phone only</i>' : ''}${w.us ? '<i class="tag">US only</i>' : ''}${have.has(w.id) ? '<i class="tag ok">Added</i>' : ''}</small></button>`).join('') || '<p class="empty">Nothing matches. Try another word or category.</p>';
}

// ---------- build your own: point it at any JSON address, tap the value you want ----------
let own = {};
function leaves(v, path = [], out = []) { if (out.length > 200 || path.length > 7) return out; if (v && typeof v === 'object') Object.entries(v).slice(0, 60).forEach(([k, x]) => leaves(x, [...path, k], out)); else if (v != null && v !== '') out.push([path, v]); return out; }
function drawBuilder(r) {
  r.innerHTML = `<form class="own-f"><h2>Turn any web API into a widget</h2><p>Paste an address that returns JSON, then tap the value you want on screen. The address must allow web pages to read it.</p><div class="in"><input id="ownu" type="url" required placeholder="https://api.example.com/data.json" value="${esc(own.url || '')}" aria-label="API address"><button class="btn main">Load</button></div><div id="ownr"></div></form>`;
  $('.own-f', r).onsubmit = async e => { e.preventDefault(); const u = $('#ownu').value.trim(), o = $('#ownr'); if (!safeUrl(u)) { o.innerHTML = '<p class="msg">The address has to start with https://</p>'; return; } own = { url: u }; o.innerHTML = '<p class="msg load">Loading</p>'; try { const l = leaves(await get(u)); own.l = l; o.innerHTML = l.length ? `<div class="leaf">${l.map(([p, v], i) => `<button type="button" data-leaf="${i}"><span>${esc(p.join(' › '))}</span><b>${esc(String(v).slice(0, 60))}</b></button>`).join('')}</div>` : '<p class="msg">That address returned no values.</p>'; } catch (x) { o.innerHTML = `<p class="msg">${esc(x instanceof SyntaxError ? 'That address didn’t return JSON.' : x.message)}</p>`; } };
}

// ---------- detail sheet ----------
const sheet = () => $('#sheet'); let back;
export function openSheet(html) { back = document.activeElement; const s = sheet(); s.innerHTML = `<div class="panel" role="dialog" aria-modal="true"><button class="x" data-s="close" aria-label="Close">✕</button>${html}</div>`; s.hidden = false; $('.x', s).focus(); }
export function askName(title, val, ok) { openSheet(`<h2>${esc(title)}</h2><form class="cfg"><input name="n" value="${esc(val)}" maxlength="24" aria-label="Name" required><button class="btn main">Save</button></form>`); const s = sheet(); s.onclick = e => { if (e.target === s || e.target.closest('[data-s]')) closeSheet(); }; $('form', s).onsubmit = e => { e.preventDefault(); const t = new FormData(e.target).get('n').trim(); closeSheet(); if (t) ok(t); }; $('input', s).select(); }
export function closeSheet() { sheet().hidden = true; sheet().innerHTML = ''; sheet().onclick = null; back?.focus?.(); emit('sheetclose'); }
const cfgHtml = (d, o) => !d.cfg ? '' : `<form class="cfg">${d.cfg.map(f => `<label><span>${esc(f.l)}</span>${f.o ? `<select name="${f.k}">${Object.entries(f.o).map(([k, t]) => `<option value="${esc(k)}" ${o[f.k] === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : `<input name="${f.k}" value="${esc(o[f.k])}" placeholder="${esc(f.ph || '')}">`}</label>`).join('')}<button class="btn">Update preview</button></form>`;
const keyHtml = d => !d.key ? '' : `<form class="cfg key"><p>This source needs a free key. <a href="${d.key.url}" target="_blank" rel="noopener">Get one from ${esc(d.src)}</a>, then paste it here. It’s saved only on this device.${d.key.note ? ' ' + esc(d.key.note) : ''}</p>${d.key.f.map(([k, l]) => `<label><span>${esc(l)}</span><input name="${k}" type="password" autocomplete="off" value="${esc(keys[d.id]?.[k] || '')}"></label>`).join('')}<button class="btn">Save key</button></form>`;
function every(d) { return d.builtin ? 'Updates live from the car' : d.ttl < 60 ? `Updates every ${d.ttl} min` : d.ttl < 1440 ? `Updates every ${d.ttl / 60} hr` : 'Updates daily'; }
export function showWidget(id, w) { // w = placed widget, or none when browsing
  if (id === 'au-player') { if (w) return hooks.open('music'); drawRes(); return whereTo(addWidget(id, {}, 'w')); }
  const d = def(id), t = w || { i: 'preview', id, o: {}, size: 'l' }; if (!w) delete state.preview;
  const paint = () => {
    const s = viewOf(t), v = s.v, p = $('#pv'); if (!p) return;
    p.innerHTML = s.err === 'key' ? '' : !v ? body(s, 'l', d) : `${v.img ? `<img class="hero" src="${esc(v.img)}" alt="">` : ''}${v.radar ? radar(v.radar) : ''}${v.big !== '' && v.big != null ? `<div class="big ${String(v.big).length > 16 ? 'xl' : String(v.big).length > 7 ? 'lg' : ''} ${v.tone || ''}">${esc(v.big)}${v.unit ? `<small>${esc(v.unit)}</small>` : ''}</div>` : ''}<p class="sub">${esc(v.sub)}</p>${bars(v.bars)}<div class="rows">${(v.rows || []).map((r, k) => rowHtml(r, k)).join('')}</div>${s.err ? `<p class="msg">Showing the last good data. ${esc(s.err)}</p>` : ''}<p class="credit">${[v.credit, d.builtin ? '' : 'Updated ' + ago(s.t)].filter(Boolean).map(esc).join('. ')}</p>`;
    $('[data-s="say"]').hidden = !v?.say;
  };
  openSheet(`<h2 id="shh">${esc(titleOf(t))}</h2><p class="meta">${esc(d.src)}. ${every(d)}.${d.loc && loc.demo ? ` Using ${esc(loc.name)} until you turn on location.` : ''}</p>${keyHtml(d)}<div id="pv" class="pv"></div>${cfgHtml(d, optsOf(d, t.o))}
  <div class="acts">${w ? `${KINDS[layout().kind].spots.map((t, n) => `<button class="btn pinb" data-s="pin${n}" aria-pressed="${slots()[n] === w.i}">${slots()[n] === w.i ? `Remove from Drive, ${t}` : `Put on Drive, ${t}`}</button>`).join('')}<button class="btn" data-s="mini">${mins.includes(w.i) ? 'Remove from the top' : 'Minimize to the top'}</button><button class="btn" data-s="re">Refresh</button>` : `<button class="btn main" data-s="add">Add widget</button>`}<button class="btn" data-s="say" hidden>Read aloud</button>${d.docs ? `<a class="btn" href="${d.docs}" target="_blank" rel="noopener">About this source</a>` : ''}</div>`);
  paint(); const off = on('widget', i => i === t.i && paint()), off2 = on('sheetclose', () => { off(); off2(); }); refresh(t);
  const s = sheet();
  $$('form.cfg', s).forEach(f => f.onsubmit = e => { e.preventDefault(); const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, x.trim()])); if (f.classList.contains('key')) { keys[id] = v; store.set('keys', keys); toast('Key saved on this device'); } else { t.o = v; if (w) save(); $('#shh').textContent = titleOf(t); } state[t.i] = {}; paint(); refresh(t, true); });
  s.onclick = e => {
    const a = e.target.closest('[data-s]')?.dataset.s, act = e.target.closest('[data-act]')?.dataset.act;
    if (act != null) { const r = viewOf(t).v.rows[act]; if (r.go) { closeSheet(); hooks.go(r.go); } else if (r.play) hooks.play(r.play, viewOf(t).v.rows.map(x => x.play).filter(Boolean)); else if (r.url) open(r.url, '_blank', 'noopener'); return; }
    if (e.target === s || a === 'close') return closeSheet(); if (a === 'say') return say(viewOf(t).v.say);
    if (a === 're') { toast('Refreshing'); return refresh(t, true); }
    if (a === 'mini') { mins.includes(w.i) ? unmin(w.i) : minimize(w.i); return closeSheet(); }
    if (a?.startsWith('pin')) { toast(pin(w.i, +a[3]) ? 'Showing on the Drive screen' : 'Removed from the Drive screen'); return closeSheet(); }
    if (a === 'add') { const nw = addWidget(id, t.o); if (state.preview?.v) state[nw.i] = { ...state.preview, loading: null }; closeSheet(); drawRes(); whereTo(nw); }
  };
}

export function initWidgets() {
  const r = root(); drawBoard(); refreshAll();
  r.addEventListener('click', e => {
    const b = e.target.closest('button'), a = b?.dataset.w;
    if (a === 'edit') { editing = !editing; return drawBoard(); } if (a === 'lib') return drawLib(); if (a === 'back') return drawBoard();
    const pg = b?.dataset.pg; if (pg === '+') { const n = pages.list.length + 1, k = 'p' + Date.now().toString(36); return askName('Name this page', ['Road trip', 'Home', 'Work', 'Weekend'][n - 2] || 'Page ' + n, t => { pages.list.push([k, t]); pages.cur = k; save(); drawBoard(); }); } if (pg === '-') { board.filter(w => pageOf(w) === pages.cur).forEach(w => { w.p = 'home'; }); pages.list = pages.list.filter(p => p[0] !== pages.cur); pages.cur = 'home'; save(); toast('Its widgets moved to Home'); return drawBoard(); } if (pg) { pages.cur = pg; save(); return drawBoard(); }
    if (b?.dataset.c) { cat = b.dataset.c; $$('.lib nav button', r).forEach(x => x.classList.toggle('on', x === b)); drawRes(); $('.res', r).scrollTop = 0; return; }
    if (b?.dataset.id) return showWidget(b.dataset.id);
    if (b?.dataset.leaf) { const [p, v] = own.l[b.dataset.leaf]; const name = p.filter(k => isNaN(k)).at(-1)?.replace(/_/g, ' ') || 'Value'; openSheet(`<h2>Name your widget</h2><p class="meta">${esc(new URL(own.url).hostname)}</p><div class="pv"><div class="big lg">${esc(String(v).slice(0, 60))}</div></div><form class="cfg"><label><span>Name</span><input name="name" value="${esc(name.replace(/^./, x => x.toUpperCase()))}" required></label><label><span>Unit (optional)</span><input name="unit" placeholder="°F, mph, USD"></label><button class="btn main">Add widget</button></form>`); const s = sheet(); s.onclick = x => { if (x.target === s || x.target.closest('[data-s]')) closeSheet(); }; $('form', s).onsubmit = x => { x.preventDefault(); const f = new FormData(x.target); const nw = addWidget('custom', { url: own.url, path: p, name: f.get('name'), unit: f.get('unit') }); closeSheet(); whereTo(nw); }; return; }
    const g = e.target.closest('.wg'); if (!g) return; const w = inst(g.dataset.i), t = b?.dataset.t;
    if (editing) { if (!t) return; const i = board.indexOf(w); if (t === 'del') { board.splice(i, 1); unmin(w.i); drive.list.forEach(l => { l.slots = l.slots.map(s => s === w.i ? null : s); }); } else if (t === 'size') w.size = { s: 'w', w: 'l', l: 's' }[w.size]; else { const h = here(), o = h[h.indexOf(w) + +t]; if (!o) return; const j = board.indexOf(o); board.splice(i, 1); board.splice(j, 0, w); } save(); const y = $('.board', r).scrollTop; drawBoard(); $('.board', r).scrollTop = y; return; }
    showWidget(w.id, w);
  });
  r.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.wg') && !editing) { e.preventDefault(); showWidget(inst(e.target.dataset.i).id, inst(e.target.dataset.i)); } });
  r.addEventListener('input', e => { if (e.target.id === 'libq') { find = e.target.value; if (find) { cat = 'all'; $$('.lib nav button', r).forEach(x => x.classList.toggle('on', x.dataset.c === 'all')); } drawRes(); } if (e.target.id === 'nokey') { noKey = e.target.checked; drawRes(); } });
}

// Runs every key-free widget once and reports which answered. Used by Settings > Check all sources.
export async function selfTest(cb) {
  await loadMore(); const l = CATALOG.filter(w => !w.key && !w.builtin && !(w.phone && !helper.on) && w.id !== 'car-vin' && w.id !== 'rd-eta'), out = [];
  const todo = [...l]; const one = async () => { for (let d; d = todo.shift();) { const t0 = performance.now(); let r; try { const v = await d.run(ctx(), optsOf(d, {})); r = { ok: true, t: [v.big, v.unit, v.sub].filter(x => x !== '' && x != null).join(' ').slice(0, 90) || 'OK' }; } catch (e) { r = { ok: false, t: e.message }; } r = { id: d.id, name: d.name, src: d.src, ms: Math.round(performance.now() - t0), ...r }; out.push(r); cb?.(r, out.length, l.length); } }; await Promise.all([one(), one(), one(), one(), one()]);
  return out;
}
