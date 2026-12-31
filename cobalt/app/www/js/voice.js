// Voice: plain commands, spoken replies, and a typed fallback.
import { $, esc, say, toast, settings, saveSettings, loc } from './core.js';
import { board, viewOf, titleOf, addWidget, openSheet, closeSheet, live } from './widgets.js'; import { CATALOG, loadMore } from './catalog.js';
import { search, route } from './map.js'; import { openByName } from './apps.js'; import { ctl } from './music.js'; import { voice as phone } from './phone.js'; import { runScan } from './car.js'; import { garage, sound, setEngine } from './tuner.js'; import { ENGINES } from './engine.js'; import { AGENTS, agentName, ask, parseAgent, setAgent, showAgent } from './agents.js';
let go; const tell = t => { say(t); toast(t); };
const words = s => s.toLowerCase().match(/[a-z0-9]+/g) || [];
function best(t, l, f) { const w = words(t).filter(x => !['the', 'my', 'a', 'widget', 'to', 'on', 'is', 'are', 'what', 'whats', 's', 'near', 'me', 'in', 'of'].includes(x)); let b, n = 0; for (const x of l) { const h = words(f(x)), c = w.filter(y => h.some(z => z === y || z.length > 3 && y.length > 3 && (z.startsWith(y) || y.startsWith(z)))).length; if (c > n) { n = c; b = x; } } return n && n >= w.length / 2 ? b : null; }
export function command(text) {
  const t = text.trim(), l = t.toLowerCase().replace(/[.?!]$/, ''), s = live.obd; let m; const a = parseAgent(t), pal = settings.agent !== 'hu' && settings.agent;
  if (a?.set) return setAgent(a.set); if (a?.ask) return ask(a.ask, a.q);
  if (m = l.match(/^(?:navigate|directions?|take me|drive|go) to (.+)/)) { if (['widgets', 'map', 'phone', 'music', 'apps', 'car', 'tuner', 'settings'].includes(m[1])) return go(m[1]); go('map'); search(m[1]); return tell('Searching for ' + m[1]); }
  if (m = l.match(/^(?:show|open|go to)(?: the)? (drive|map|phone|music|widgets|tuner|car|apps|settings)$/)) return go(m[1]);
  if (m = l.match(/^add (?:a |the )?(.+?)(?: widget)?$/)) { const want = m[1]; return loadMore().catch(() => {}).then(() => { const w = best(want, CATALOG, x => x.name + ' ' + x.blurb); if (!w) return tell('I couldn’t find a widget for ' + want); addWidget(w.id); go('widgets'); return tell(w.name + ' added'); }); }
  if (m = l.match(/^(?:open|launch|start) (.+)/)) { if (/engine|tuner|sound/.test(m[1])) { go('tuner'); return sound(true); } return openByName(m[1]).then(n => n ? say('Opening ' + n) : tell('I couldn’t find an app called ' + m[1])); }
  if (/^(answer|pick up|hang up|end|decline|reject|ignore|read|call|text|message|send a)\b/.test(l)) return phone(l, t).then(y => y || command2(t, l, s, pal));
  return command2(t, l, s, pal);
}
function command2(t, l, s, pal) {
  let m; if (/^(next|skip)/.test(l)) return ctl('next'); if (/^(previous|back|last song)/.test(l)) return ctl('previous'); if (/^(pause|play|resume|stop the music)/.test(l)) return ctl('play');
  if (pal && (/^(who|why|when|where|which|how|what|tell|explain|write|can|could|should|is|are|do|does)\b/.test(l) ? words(t).length > 5 : words(t).length > 7)) return ask(pal, t); // longer questions go to the agent you picked
  if (/scan|codes?|check engine/.test(l)) return runScan(true);
  if (/coolant|engine temp|overheat/.test(l)) return tell(s.coolant == null ? 'No coolant reading. The adapter isn’t connected.' : `Coolant is ${Math.round(s.coolant * 1.8 + 32)} degrees.`);
  if (/battery|voltage/.test(l)) return tell(s.volts ? `Battery is at ${s.volts.toFixed(1)} volts.` : 'No voltage reading. The adapter isn’t connected.');
  if (/how much (gas|fuel)|fuel level|gas (left|level)/.test(l)) return tell(s.fuel == null ? 'This car doesn’t report fuel level.' : `The tank is ${Math.round(s.fuel)} percent full.`);
  if (/(day|light) mode/.test(l)) { settings.theme = 'day'; saveSettings(); return tell('Day mode on'); } if (/(night|dark) mode/.test(l)) { settings.theme = 'night'; saveSettings(); return tell('Night mode on'); }
  if (m = l.match(/(?:sound like|make it a|engine) (?:an? )?(.+)/)) { const w = m[1].replace(/\W/g, ''), k = Object.entries(ENGINES).find(([, e]) => (e.name + e.kind + e.car).toLowerCase().replace(/\W/g, '').includes(w)); if (k) { go('tuner'); setEngine(k[0]); return tell(k[1].name); } }
  const w = best(l, board, titleOf); if (w && viewOf(w).v?.say) return tell(viewOf(w).v.say);
  if (pal) return ask(pal, t);
  tell('I didn’t catch a command in “' + t + '”.');
}
export function initVoice(nav) {
  go = nav; showAgent(); $('#mic').onclick = () => {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition; const tips = () => (settings.agent === 'hu' ? ['Navigate to the airport', 'Add an air quality widget', 'What’s the weather', 'Open Spotify', 'Scan codes', 'Text Mom I’m on my way', 'Night mode', 'Sound like a V12', 'Switch to Claude'] : ['Navigate to the airport', 'What’s the weather', 'Why does my car shake when I brake at highway speed?', 'Switch to the head unit']).map(x => `<button class="row" data-x="${esc(x)}"><span><b>${esc(x)}</b></span></button>`).join(''), live1 = () => settings.agent === 'hu' ? '' : `<p class="meta">Car commands still work. Everything else opens ${agentName()} with your question.</p><button class="btn" data-live>Open ${agentName()} to talk live</button>`;
    openSheet(`<h2>What do you need?</h2><div class="seg" id="vag" role="group" aria-label="Who answers">${Object.entries(AGENTS).map(([k, x]) => `<button data-ag="${k}" class="${k === settings.agent ? 'on' : ''}" aria-pressed="${k === settings.agent}">${x.name}</button>`).join('')}</div><div id="vlive">${live1()}</div><p class="meta" id="vs">${R ? 'Listening' : 'This browser has no speech recognition, so type a command'}</p><form class="cfg"><input id="vt" placeholder="Or type a command" aria-label="Command" autocomplete="off"><button class="btn main">Go</button></form><div class="rows" id="vtips">${tips()}</div>`);
    const s = $('#sheet'); let r; const run = t => { r?.abort(); closeSheet(); command(t); }; s.onclick = e => { const ag = e.target.closest('[data-ag]')?.dataset.ag; if (ag) { setAgent(ag, true); s.querySelectorAll('[data-ag]').forEach(b => { b.classList.toggle('on', b.dataset.ag === ag); b.setAttribute('aria-pressed', b.dataset.ag === ag); }); $('#vtips').innerHTML = tips(); $('#vlive').innerHTML = live1(); return; } if (e.target.closest('[data-live]')) { r?.abort(); closeSheet(); return ask(settings.agent); } const x = e.target.closest('[data-x]')?.dataset.x; if (x) return run(x); if (e.target === s || e.target.closest('[data-s]')) { r?.abort(); closeSheet(); } }; $('form', s).onsubmit = e => { e.preventDefault(); const v = $('#vt').value.trim(); if (v) run(v); };
    if (R) try { r = new R(); r.lang = navigator.language || 'en-US'; r.interimResults = true; r.onresult = e => { const x = e.results[e.results.length - 1]; const el = $('#vs'); if (el) el.textContent = x[0].transcript; if (x.isFinal) run(x[0].transcript); }; r.onerror = e => { const el = $('#vs'); if (el) el.textContent = e.error === 'not-allowed' ? 'The microphone is blocked. Type a command instead.' : 'Didn’t hear anything. Try again or type a command.'; }; r.start(); } catch {}
  };
}
