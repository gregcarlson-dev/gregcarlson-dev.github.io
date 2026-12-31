// Music: controls whatever is playing on the phone (through the helper) and plays free internet radio.
import { $, $$, esc, store, api, helper, toast, on, emit, loc, miles, safeUrl, clamp, put } from './core.js'; import { draggable, place as put2 } from './float.js';
import { stations } from './catalog.js'; import { get, openSheet, closeSheet } from './widgets.js';
let cur = null, phone = null, list = [], favs = store.get('favs', []), songs = store.get('songs', []), tag = store.get('tag', 'classic rock'), au, meta = {}, vol = store.get('vol', .8), mini = store.get('pip', {}), hidden = false, state = '', queue = [], qtag = tag;
const TAGS = ['Favorites', 'Live sports', 'Near me', 'classic rock', 'country', 'rock', 'hip hop', 'pop', 'Saved songs', 'news', 'talk', '80s', '90s', 'jazz', 'blues', 'latin', 'electronic', 'christian', 'classical', 'Weather radio'], GENRES = TAGS.filter(t => /^[a-z0-9]/.test(t));
const I = { prev: 'M19 5v14L8 12zM5 5h2v14H5z', next: 'M5 5v14l11-7zM17 5h2v14h-2z', play: 'M7 4v16l13-8z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z', x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.600 17.600 19 12 13.400 6.400 19 5 17.600 10.600 12 5 6.400z', min: 'M5 11h14v2.500H5z' }, ic = k => `<svg viewBox="0 0 24 24" stroke="none"><path d="${I[k]}"/></svg>`;
const cap = s => s.replace(/^./, x => x.toUpperCase());
export const playing = () => cur ? !!au && !au.paused : !!phone?.playing;
const any = () => !!cur || !!phone?.title;
export const info = () => { const t = cur ? meta.title : phone?.title; return { title: t || cur?.name || '', by: cur ? (meta.artist || (t ? '' : 'Internet radio')) : [phone?.artist, phone?.app].filter(Boolean).join(', '), station: cur?.name || '', art: meta.art || cur?.img || '', song: !!(cur ? meta.title : phone?.title) }; };

// ---- playing ----
// A stream that drops is retried twice. If it stays down, the next station in the same category takes over.
let tok = 0, tries = 0, skips = 0, timer, steady, pausedAt = 0; const bad = new Set();
export const onAir = () => cur && !au?.paused ? { ...cur } : null;
export function playStation(s, q) { const has = l => l?.some(x => x.url === s.url); if (q?.length) { queue = q; qtag = ''; } else if (has(list)) { queue = list; qtag = tag; } else if (!has(queue)) queue = [s]; skips = 0; bad.clear(); start(s); }
function start(s, again) {
  const t = ++tok; clearTimeout(timer); clearTimeout(steady); if (!au) player(); cur = s; hidden = false; if (!again) { tries = 0; meta = {}; } state = again ? 'Reconnecting' : 'Connecting'; au.src = s.url; paint(); if (!again) session();
  watch(15000); au.play().catch(e => { if (t !== tok) return; if (e.name === 'NotAllowedError') { clearTimeout(timer); state = 'Tap play to start'; paint(); addEventListener('pointerup', () => t === tok && start(s, true), { once: true }); } else if (e.name !== 'AbortError') failed(t); });
}
const watch = ms => { const t = tok; clearTimeout(timer); timer = setTimeout(() => failed(t), ms); };
function player() {
  au = Object.assign(new Audio(), { preload: 'none', volume: vol });
  au.onplaying = () => { clearTimeout(timer); state = ''; const t = tok; clearTimeout(steady); steady = setTimeout(() => { if (t === tok) { tries = skips = 0; bad.clear(); } }, 20000); paint(); song(); }; au.onwaiting = () => { if (!cur) return; clearTimeout(steady); state = 'Buffering'; watch(10000); paint(); };
  au.onerror = au.onended = () => cur && failed(tok); au.onpause = () => { clearTimeout(timer); pausedAt = Date.now(); paint(); };
}
async function failed(t) {
  if (t !== tok || !cur) return; clearTimeout(timer); clearTimeout(steady);
  if (!navigator.onLine) { state = 'Waiting for a signal'; paint(); addEventListener('online', () => t === tok && start(cur, true), { once: true }); return; }
  if (tries < 2) { tries++; state = 'Reconnecting'; paint(); timer = setTimeout(() => t === tok && start(cur, true), tries * 1500); return; }
  const was = cur; bad.add(was.url); state = 'Finding the next station'; paint(); let n = after(was); if (!n && skips < 6) { try { queue = await stations({ get }, { tag: GENRES.includes(qtag) ? qtag : 'classic rock' }); } catch {} if (t !== tok) return; n = queue.find(s => !bad.has(s.url)); }
  if (n && skips < 6) { skips++; toast(`${was.name} stopped streaming. Playing ${n.name}`); return start(n); } toast('These stations aren’t answering. Check the connection.', true); stop();
}
const after = (s, d = 1) => { const i = queue.findIndex(x => x.url === s.url); for (let k = 1; k <= queue.length; k++) { const n = queue[(i + d * k + queue.length * 2) % queue.length]; if (n && n.url !== s.url && !bad.has(n.url)) return n; } };
function session() { if (!('mediaSession' in navigator)) return; const i = info(); navigator.mediaSession.metadata = new MediaMetadata({ title: i.title, artist: i.song ? i.by : 'Internet radio', album: i.station, artwork: i.art ? [{ src: i.art }] : [] }); for (const [a, k] of [['play', 'play'], ['pause', 'play'], ['nexttrack', 'next'], ['previoustrack', 'previous']]) try { navigator.mediaSession.setActionHandler(a, () => ctl(k)); } catch {} }
export async function ctl(a) {
  if (cur && a === 'play') { if (!au.paused) au.pause(); else if (Date.now() - pausedAt > 20000 || state) start(cur, true); else au.play(); setTimeout(paint, 60); return; }
  if (cur) { skips = 0; bad.clear(); const n = after(cur, a === 'next' ? 1 : -1); n ? start(n) : surprise(GENRES.includes(qtag) ? qtag : undefined); return; }
  if (!helper.on) return surprise(); try { await api('media', { method: 'POST', body: JSON.stringify({ key: a }) }); setTimeout(poll, 500); } catch (e) { toast(e.message, true); }
}
let forCall = false; on('call', on => { if (on) { forCall = !!cur && !!au && !au.paused; if (forCall) au.pause(); } else if (forCall) { forCall = false; if (cur) start(cur, true); } }); // the radio steps aside for a call
export function stop() { tok++; clearTimeout(timer); clearTimeout(steady); state = ''; au?.pause(); au?.removeAttribute('src'); cur = null; meta = {}; paint(); }
export async function surprise(g) { const t = g || GENRES[Math.floor(Math.random() * GENRES.length)]; try { const l = await stations({ get }, { tag: t }); if (!l.length) throw 0; if (tag !== t) { tag = t; store.set('tag', t); list = l; draw(); chips(); } qtag = t; queue = l; skips = 0; bad.clear(); start(l[Math.floor(Math.random() * Math.min(25, l.length))]); } catch { toast('No stations answered. Try again.', true); } }
export function volume(v) { vol = clamp(v, 0, 1); store.set('vol', vol); if (au) au.volume = vol; $$('.vol').forEach(e => { if (e !== document.activeElement) e.value = vol; }); }

// ---- the song on air, and its cover ----
const covers = {};
async function cover(artist, title) { const k = (artist + ' ' + title).toLowerCase(); if (k in covers) return covers[k]; try { const r = (await get('https://itunes.apple.com/search?' + new URLSearchParams({ term: artist + ' ' + title, entity: 'song', limit: 1, country: 'US' }))).results[0]; return covers[k] = r ? { art: safeUrl(r.artworkUrl100?.replace('100x100', '600x600')), album: r.collectionName } : null; } catch { return null; } }
async function song() { // radio streams carry the song title inside the audio, which only the phone helper can read
  if (!cur || !helper.on || au?.paused) return; const s = cur; try { const t = (await api('icy?u=' + encodeURIComponent(s.url))).title || ''; if (cur !== s) return; const m = t.match(/^(.+?)\s+-\s+(.+)$/), [a, b] = m ? [m[1], m[2]] : ['', t]; if (b === meta.title && a === meta.artist) return; meta = { artist: a, title: b }; paint(); if (m) { const c = await cover(a, b); if (cur === s && meta.title === b) { Object.assign(meta, c); paint(); session(); } } } catch {}
}
async function poll() { if (!helper.adb || document.hidden) return; try { const p = await api('media'); if (p.title !== phone?.title) { hidden = false; if (!cur) meta = {}; if (p.title && !cur) cover(p.artist, p.title).then(c => { if (c && phone?.title === p.title && !cur) { meta = c; paint(); } }); } const ch = JSON.stringify(p) !== JSON.stringify(phone); phone = p; if (ch) paint(); } catch {} }
const songKey = i => i.by + ' - ' + i.title, saved = i => songs.some(s => s.k === songKey(i));
function keep() { const i = info(); if (!i.song) return toast('No song name from this station yet.'); const k = songKey(i), n = songs.findIndex(s => s.k === k); if (n >= 0) { songs.splice(n, 1); toast('Removed from saved songs'); } else { songs.unshift({ k, title: i.title, artist: i.by, art: i.art, t: Date.now() }); toast('Saved. Find it under Saved songs'); } store.set('songs', songs = songs.slice(0, 300)); paint(); if (tag === 'Saved songs') find({ tag }); }

// ---- drawing ----
const art = (i, c) => `<div class="art ${c || ''}">${i.art ? `<img src="${esc(i.art)}" alt="">` : ''}<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/></svg></div>`;
const buttons = p => `<button data-m="previous" aria-label="Previous">${ic('prev')}</button><button data-m="play" class="p" aria-label="${p ? 'Pause' : 'Play'}">${ic(p ? 'pause' : 'play')}</button><button data-m="next" aria-label="Next">${ic('next')}</button>`;
function paint() {
  const e = $('#np'), i = info(), p = playing();
  put(e, `${art(i)}<div class="t">${esc(i.title || 'Nothing playing')}</div><p>${esc(state || (i.title ? [i.by, i.song && i.station].filter(Boolean).join(', ') : helper.on ? 'Start music in any app on the phone, or pick a station' : 'Pick a station to start'))}</p><div class="ctl">${buttons(p)}</div><label class="vl"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/></svg><input type="range" class="vol" min="0" max="1" step=".02" value="${vol}" aria-label="Radio volume"></label><div class="acts"><button class="btn" data-m="surprise">Surprise me</button>${i.song ? `<button class="btn" data-m="keep">${saved(i) ? 'Saved' : 'Save song'}</button>` : ''}${cur ? `<button class="btn" data-m="fav">${favs.some(f => f.url === cur.url) ? 'Remove station' : 'Save station'}</button><button class="btn" data-m="stop">Stop</button>` : ''}</div>`);
  $$('#stl .row').forEach(r => r.classList.toggle('on', !!cur && list[r.dataset.s]?.url === cur.url)); pip(); emit('music');
}
const sub = i => state || i.by;
function pip() {
  const e = $('#pip'), i = info(); e.hidden = !(any() && !hidden && !mini.min && $('#v-music').hidden && $('#sheet').hidden); if (e.hidden) return;
  put(e, `<div class="ph">${art(i)}<button class="pt" data-m="open"><b>${esc(i.title)}</b><small>${esc(sub(i))}</small></button><button data-m="min" data-still aria-label="Minimize player">${ic('min')}</button><button data-m="close" data-still aria-label="Close player">${ic('x')}</button></div><div class="pc">${buttons(playing())}<select data-genre aria-label="Genre">${GENRES.includes(qtag) ? '' : `<option selected value="">${esc(cap(qtag || 'Station'))}</option>`}${GENRES.map(g => `<option ${g === qtag ? 'selected' : ''} value="${g}">${cap(g)}</option>`).join('')}</select><button class="sm" data-m="surprise">Surprise me</button></div>`); put2(e, mini);
}
export const circle = () => { if (!mini.min || !any() || hidden) return null; const i = info(); return { html: art(i), label: i.title }; };
export const openCircle = () => { mini.min = false; store.set('pip', mini); if (!$('#v-music').hidden) emit('open', 'music'); pip(); emit('pins'); }, closeCircle = () => { hidden = true; mini.min = false; store.set('pip', mini); if (cur) stop(); else paint(); };
export const playerCard = () => { const i = info(), p = playing(); return `<header><span>Music player</span></header><div class="mp"><div class="mt">${art(i)}<div><b>${esc(i.title || 'Nothing playing')}</b><small>${esc(state || i.by || 'Tap play and we’ll pick something')}</small></div></div><div class="pc">${buttons(p)}<button class="sm" data-m="surprise">Surprise me</button></div></div>`; };
const chips = () => $$('#tags button').forEach(x => x.classList.toggle('on', x.dataset.g === tag));
const row = (s, i) => `<button class="row" data-s="${i}">${s.img ? `<img src="${esc(s.img)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(s.name)}</b><small>${esc([s.state || s.country, s.bitrate ? s.bitrate + ' kbps' : ''].filter(Boolean).join(', '))}</small></span></button>`;
const draw = top => { const e = $('#stl'); if (e) e.innerHTML = (typeof top === 'string' ? top : '') + (list.map(row).join('') || `<p class="empty">${tag === 'Favorites' ? 'No favorites yet. Play a station and save it.' : 'No stations found.'}</p>`); paint(); };
let ask = 0;
async function find(o) {
  const me = ++ask, e = $('#stl'); e.innerHTML = '<p class="msg load">Finding stations</p>';
  try {
    if (o.tag === 'Saved songs') { list = []; e.innerHTML = songs.map((s, i) => `<div class="row song">${s.art ? `<img src="${esc(s.art)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span><a class="btn" href="https://music.youtube.com/search?q=${encodeURIComponent(s.artist + ' ' + s.title)}" target="_blank" rel="noopener">YouTube Music</a><button class="btn" data-rm="${i}">Remove</button></div>`).join('') || '<p class="empty">Hear something you like? Tap Save song and it lands here, ready to open in YouTube Music. Song names come through when the head unit runs on the phone.</p>'; return paint(); }
    if (o.tag === 'Favorites') { list = favs; return draw(); }
    if (o.tag === 'Live sports') { const [g, l] = await Promise.all([games(), stations({ get }, { tag: 'sports' })]); if (me !== ask) return; list = l; return draw(g + '<h3>Sports radio</h3>'); }
    if (o.tag === 'Near me') { const l = await stations({ get }, { near: loc }); if (me !== ask) return; list = l.sort((a, b) => (a.lat ? miles(loc.lat, loc.lon, a.lat, a.lon) : 999) - (b.lat ? miles(loc.lat, loc.lon, b.lat, b.lon) : 999)); return draw(loc.demo ? `<p class="msg">Showing ${esc(loc.name)}. Turn on location in Settings for your area.</p>` : ''); }
    const l = await stations({ get }, o.tag === 'Weather radio' ? { name: 'NOAA' } : o); if (me !== ask) return; list = l; draw();
  } catch (x) { if (me === ask) e.innerHTML = `<p class="msg">${esc(x.message)}</p>`; }
}
async function games() { // what's being played right now; tapping a team looks for its station
  const one = async s => { try { return ((await get(`https://sportscore.com/api/widget/matches/?sport=${s}&limit=20`)).matches || []).filter(m => /live|half|quarter|inning|period|'|q\d|ht/i.test(m.status_text || m.status) && !/finish|final|ft/i.test(m.status_text || '')); } catch { return []; } };
  const l = (await Promise.all(['basketball', 'football'].map(one))).flat().slice(0, 8);
  return `<h3>On right now</h3>${l.map(m => `<button class="row" data-team="${esc(m.home)}"><span><b>${esc(m.home)} vs ${esc(m.away)}</b><small>${esc(m.status_text)}</small></span><em>${esc(m.home_score)} to ${esc(m.away_score)}</em></button>`).join('') || '<p class="msg">No live basketball or soccer this minute.</p>'}<p class="credit">Scores by SportScore. Many teams block their game broadcasts online, so you may get the talk show instead.</p>`;
}
let started; export function openMusic() { if (!started) { started = true; find({ tag }); } poll(); song(); paint(); }
function act(b) {
  const m = b.dataset.m; if (m === 'fav') { const i = favs.findIndex(f => f.url === cur.url); i < 0 ? favs.push(cur) : favs.splice(i, 1); store.set('favs', favs); toast(i < 0 ? 'Station saved' : 'Station removed'); paint(); } else if (m === 'keep') keep(); else if (m === 'stop') stop(); else if (m === 'surprise') surprise(); else if (m === 'open') emit('open', 'music');
  else if (m === 'min') { mini.min = true; store.set('pip', mini); pip(); emit('pins'); } else if (m === 'close') closeCircle(); else if (m) ctl(m);
}
export function initMusic() {
  const r = $('#v-music'); r.innerHTML = `<div class="two"><div class="np" id="np"></div><div class="col"><form class="bar"><input type="search" id="sq" placeholder="Search radio stations" aria-label="Search radio stations"></form><div class="seg" id="tags">${TAGS.map(t => `<button data-g="${t}" class="${t === tag ? 'on' : ''}">${cap(t)}</button>`).join('')}</div><div class="scroll" id="stl"></div></div></div>`; paint();
  r.addEventListener('submit', e => { e.preventDefault(); const q = $('#sq').value.trim(); if (q) { $$('#tags button').forEach(b => b.classList.remove('on')); find({ name: q }); $('#sq').blur(); } });
  r.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.g) { tag = b.dataset.g; store.set('tag', tag); chips(); find({ tag }); } else if (b.dataset.s) playStation(list[b.dataset.s]); else if (b.dataset.team) { $('#sq').value = b.dataset.team; find({ name: b.dataset.team.split(' ').at(-1) }); } else if (b.dataset.rm) { songs.splice(+b.dataset.rm, 1); store.set('songs', songs); find({ tag }); } else act(b); });
  document.addEventListener('input', e => { if (e.target.classList.contains('vol')) volume(+e.target.value); });
  document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.art,#stl')) e.target.remove(); }, true);
  const p = $('#pip'); draggable(p, { handle: '.ph', end: q => { Object.assign(mini, q); store.set('pip', mini); } }); p.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) act(b); }); p.addEventListener('change', e => { if (e.target.matches('[data-genre]') && e.target.value) surprise(e.target.value); });
  document.addEventListener('click', e => { const b = e.target.closest('.mp [data-m]'); if (b) { e.stopPropagation(); act(b); } }, true);
  addEventListener('resize', pip); setInterval(poll, 3000); setInterval(song, 12000); on('helper', () => { paint(); poll(); }); on('view', pip); on('sheetclose', pip);
}
