// Apps: every app installed on the phone, always available. Pin favorites; recent ones stay handy.
import { $, $$, esc, store, api, helper, toast } from './core.js';
const SAMPLE = ['Google Maps', 'Waze', 'Spotify', 'YouTube Music', 'YouTube', 'Netflix', 'Phone', 'Messages', 'Camera', 'Gallery', 'Clock', 'Calendar'].map(n => ({ name: n, pkg: 'sample.' + n }));
let all = [], q = '', f = 'All', pins = store.get('pins', []), rec = store.get('recent', []), editing = false, loaded;
const hue = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
function draw() {
  let l = all.filter(a => a.name.toLowerCase().includes(q.toLowerCase())); if (f === 'Pinned') l = l.filter(a => pins.includes(a.pkg)); if (f === 'Recent') l = rec.map(p => l.find(a => a.pkg === p)).filter(Boolean); else l.sort((a, b) => pins.includes(b.pkg) - pins.includes(a.pkg));
  $('#agrid').innerHTML = l.map(a => `<button class="app ${pins.includes(a.pkg) ? 'pin' : ''}" data-p="${esc(a.pkg)}">${helper.adb ? `<img src="/api/icon?pkg=${encodeURIComponent(a.pkg)}" alt="" loading="lazy" data-l="${esc(a.name[0])}">` : `<i style="background:hsl(${Math.abs(hue(a.name)) % 360} 60% 38%)">${esc(a.name[0])}</i>`}<span>${esc(a.name)}</span></button>`).join('') || `<p class="empty" style="grid-column:1/-1">${f === 'Pinned' ? 'Nothing pinned yet. Tap Pin apps, then tap the ones you use most.' : f === 'Recent' ? 'Apps you open from here will show up here.' : 'No apps match.'}</p>`;
}
export async function openApps(force) { if (loaded && !force) return; loaded = true; if (!helper.on) { all = SAMPLE; draw(); return; } $('#agrid').innerHTML = '<p class="msg load">Reading the app list</p>'; try { all = (await api('apps')).apps; draw(); } catch (e) { loaded = false; $('#agrid').innerHTML = `<p class="msg" style="grid-column:1/-1">${esc(e.message)}</p>`; } }
export async function launch(a) { if (!helper.on) return toast('This is a sample list. On the phone, this opens ' + a.name + '.'); rec = [a.pkg, ...rec.filter(p => p !== a.pkg)].slice(0, 12); store.set('recent', rec); try { await api('launch', { method: 'POST', body: JSON.stringify({ pkg: a.pkg }) }); } catch (e) { toast(e.message, true); } }
export async function findApp(re) { await openApps(); return all.find(a => re.test(a.name)); }
export async function openByName(n) { await openApps(); const k = n.toLowerCase().replace(/\W/g, ''), a = all.find(x => x.name.toLowerCase().replace(/\W/g, '') === k) || all.find(x => x.name.toLowerCase().replace(/\W/g, '').includes(k)); if (a) launch(a); return a?.name; }
export function initApps() {
  const r = $('#v-apps'); r.innerHTML = `<div class="bar"><input type="search" id="aq" placeholder="Search your apps" aria-label="Search your apps"><div class="seg" id="af">${['All', 'Pinned', 'Recent'].map(t => `<button class="${t === f ? 'on' : ''}">${t}</button>`).join('')}</div><button class="btn" id="apin">Pin apps</button></div><div class="scroll apps" id="agrid"></div>`;
  $('#aq').oninput = e => { q = e.target.value; draw(); }; $('#af').onclick = e => { const b = e.target.closest('button'); if (!b) return; f = b.textContent; $$('#af button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#apin').onclick = e => { editing = !editing; e.target.textContent = editing ? 'Done pinning' : 'Pin apps'; e.target.classList.toggle('main', editing); if (editing) toast('Tap apps to pin or unpin them'); };
  $('#agrid').addEventListener('click', e => { const b = e.target.closest('.app'); if (!b) return; const p = b.dataset.p; if (editing) { pins = pins.includes(p) ? pins.filter(x => x !== p) : [...pins, p]; store.set('pins', pins); b.classList.toggle('pin'); } else launch(all.find(a => a.pkg === p)); });
  $('#agrid').addEventListener('error', e => { if (e.target.tagName === 'IMG') { const i = document.createElement('i'); i.textContent = e.target.dataset.l; e.target.replaceWith(i); } }, true);
}
