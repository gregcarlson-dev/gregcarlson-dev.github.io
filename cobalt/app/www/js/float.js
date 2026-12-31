// Things that float over the screen. A drag never opens anything and a tap never moves anything, with a finger, pen or mouse.
import { clamp } from './core.js';
export function draggable(el, { handle, move, end }) {
  let d = null, ate = false; el.addEventListener('dragstart', e => e.preventDefault());
  el.addEventListener('pointerdown', e => { ate = false; if (e.button || !e.target.closest(handle) || e.target.closest('select,input,[data-still]')) return; const r = el.getBoundingClientRect(); d = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, far: e.pointerType === 'mouse' ? 5 : 10, on: false }; });
  addEventListener('pointermove', e => { if (!d || e.pointerId !== d.id) return; if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < d.far) return; d.on = true; el.classList.add('drag'); try { el.setPointerCapture(d.id); } catch {} } const p = fit(el, e.clientX - d.dx, e.clientY - d.dy); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.right = el.style.bottom = 'auto'; d.p = p; move?.(p); });
  const up = e => { if (!d || e.pointerId !== d.id) return; const q = d; d = null; if (!q.on) return; el.classList.remove('drag'); ate = true; setTimeout(() => { ate = false; }, 80); if (q.p) end?.(q.p); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  el.addEventListener('click', e => { if (ate) { ate = false; e.stopPropagation(); e.preventDefault(); } }, true);
}
export const fit = (el, x, y) => ({ x: clamp(x, 4, Math.max(4, innerWidth - el.offsetWidth - 4)), y: clamp(y, 4, Math.max(4, innerHeight - el.offsetHeight - 4)) });
export function place(el, p) { if (p?.x == null) { el.style.left = el.style.top = el.style.right = el.style.bottom = ''; return; } const q = fit(el, p.x, p.y); el.style.left = q.x + 'px'; el.style.top = q.y + 'px'; el.style.right = el.style.bottom = 'auto'; }
