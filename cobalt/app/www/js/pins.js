// Minimized things: a row of round icons at the top. Tap one to open it, X to remove it. Widgets keep updating and music keeps playing.
import { $, esc, on, put, store } from './core.js'; import { draggable, place } from './float.js';
import { mins, unmin, inst, viewOf, titleOf, card, showWidget } from './widgets.js'; import { circle, openCircle, closeCircle } from './music.js';
let at = store.get('pinsAt', {}), cardAt = store.get('cardAt', {}), open = null;
const short = w => { const v = viewOf(w).v, b = v?.big != null && v.big !== '' ? String(v.big) : ''; return b && b.length <= 7 ? `<b style="font-size:${b.length > 5 ? .78 : b.length > 3 ? 1 : 1.35}rem">${esc(b)}</b>` : `<b>${esc(titleOf(w).split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase())}</b>`; };
function draw() {
  const e = $('#pins'), l = mins.map(inst).filter(Boolean), c = circle(); e.hidden = !l.length && !c; if (open && !mins.includes(open)) open = null;
  put(e, (c ? one('music', c.html, c.label) : '') + l.map(w => one(w.i, short(w), titleOf(w))).join('')); if (!e.hidden) place(e, at); drawCard();
}
const one = (k, h, t) => `<div class="pn ${k === open ? 'on' : ''}"><button class="c" data-k="${k}" aria-label="Open ${esc(t)}">${h}</button><button class="cx" data-x="${k}" aria-label="Remove ${esc(t)}">✕</button><small>${esc(t)}</small></div>`;
function drawCard() { const e = $('#fw'), w = open && inst(open); e.hidden = !w || !$('#sheet').hidden; if (e.hidden) return; put(e, `<div class="fh"><b>${esc(titleOf(w))}</b><button data-f="min" data-still aria-label="Minimize"><svg viewBox="0 0 24 24"><path d="M5 12.500h14"/></svg></button><button data-f="x" data-still aria-label="Remove"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="wg w" data-f="full" role="button" tabindex="0">${card(w, 'w')}</div>`); place(e, cardAt); }
export function initPins() {
  const p = $('#pins'), f = $('#fw');
  draggable(p, { handle: '.pn', end: q => { at = q.y < $('#top').offsetHeight * .75 ? {} : q; store.set('pinsAt', at); draw(); } }); draggable(f, { handle: '.fh,.wg', end: q => { cardAt = q; store.set('cardAt', q); } });
  p.addEventListener('click', e => { const x = e.target.closest('[data-x]')?.dataset.x, k = e.target.closest('[data-k]')?.dataset.k; if (x) return x === 'music' ? closeCircle() : unmin(x); if (k === 'music') return openCircle(); if (k) { open = open === k ? null : k; draw(); } });
  f.addEventListener('click', e => { const a = e.target.closest('[data-f]')?.dataset.f; if (a === 'min') { open = null; draw(); } if (a === 'x') unmin(open); if (a === 'full') { const w = inst(open); showWidget(w.id, w); draw(); } });
  ['pins', 'music', 'board', 'sheetclose', 'view'].forEach(k => on(k, draw)); on('widget', i => { if (mins.includes(i)) draw(); }); addEventListener('resize', draw); draw();
}
