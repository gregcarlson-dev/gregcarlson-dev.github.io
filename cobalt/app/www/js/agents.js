// Hands a spoken question to the AI app you picked. No keys and no paid APIs: it opens that app, or its website.
import { $, esc, api, helper, toast, say, settings, saveSettings } from './core.js';
import { findApp, launch } from './apps.js'; import { openSheet, closeSheet } from './widgets.js';
export const AGENTS = {
  hu: { name: 'Head unit' },
  claude: { name: 'Claude', heard: 'claude|clod|claud|clawed|cloud', app: /^claude$/i, web: q => 'https://claude.ai/new' + (q && '?q=' + encodeURIComponent(q)) },
  grok: { name: 'Grok', heard: 'grok ?bot|grok|grock|groc|crock|rock ?bot', app: /^grok/i, web: q => 'https://grok.com/' + (q && '?q=' + encodeURIComponent(q)) },
  muse: { name: 'Muse', heard: 'muse|mews|moose', app: /^muse( from meta)?$/i, web: () => 'https://muse.ai/' }
};
const NAMES = Object.entries(AGENTS).slice(1).map(([k, a]) => [k, new RegExp(`^(?:${a.heard})$`)]), ANY = Object.values(AGENTS).slice(1).map(a => a.heard).join('|');
const who = s => NAMES.find(([, r]) => r.test(s))?.[0];
export const agentName = () => (AGENTS[settings.agent] || AGENTS.hu).name;
export function showAgent() { const on = settings.agent !== 'hu', b = $('#mic'); b.setAttribute('aria-label', on ? 'Voice, ' + agentName() : 'Voice'); $('#mica').textContent = on ? agentName() : ''; }
export function setAgent(k, quiet) { settings.agent = AGENTS[k] ? k : 'hu'; saveSettings(); showAgent(); if (!quiet) { const t = k === 'hu' ? 'The head unit answers now' : agentName() + ' answers now'; say(t); toast(t); } }
// What the words mean, kept separate so it can be tested: {set}, {ask, q} or null.
export function parseAgent(text) {
  const l = text.trim().toLowerCase().replace(/[.?!]+$/, ''); let m;
  if (/^(?:switch(?: back)? to|use|change to) (?:the )?(?:head unit|car|dashboard)$/.test(l)) return { set: 'hu' };
  if (m = l.match(new RegExp(`^(?:switch(?: back)? to|use|change to) (${ANY})$`))) return { set: who(m[1]) };
  if (m = l.match(new RegExp(`^(?:talk to|open|call|chat with) (${ANY})$`))) return { ask: who(m[1]), q: '' };
  if (m = l.match(new RegExp(`^(?:hey |ask |tell )(${ANY})\\b,?\\s*(?:to |about )?(.*)$`))) { const q = m[2] ? text.trim().slice(-(text.trim().length - text.trim().toLowerCase().lastIndexOf(m[2]))) : ''; return { ask: who(m[1]), q }; }
  return null;
}
export async function ask(k, q = '') {
  const a = AGENTS[k]; q = q.slice(0, 1000);
  if (helper.adb) {
    const app = await findApp(a.app).catch(() => null);
    if (app) {
      if (q) await navigator.clipboard?.writeText(q).catch(() => {}); // backup, in case the app won't take the text
      if (!q) return launch(app);
      let sent = false; try { sent = (await api('ask', { method: 'POST', body: JSON.stringify({ pkg: app.pkg, text: q }) })).sent; } catch { await launch(app); }
      return toast(sent ? `Handed to ${a.name}. Tap send there.` : `${a.name} is open. Your question is copied, so paste it in.`);
    }
    toast(`The ${a.name} app isn’t on this phone, so this uses its website.`);
  }
  const url = a.web(q), paste = q && k === 'muse'; if (paste) await navigator.clipboard?.writeText(q).catch(() => {});
  const w = window.open(url, '_blank'); if (w) { w.opener = null; if (paste) toast('Your question is copied. Paste it into Muse.'); return; }
  openSheet(`<h2>${esc(a.name)}</h2><p class="meta">${esc(q || 'Ready when you are')}${paste ? '. It’s copied, so paste it in.' : ''}</p><p><a class="btn main" href="${esc(url)}" target="_blank" rel="noopener">Open ${esc(a.name)}</a></p>`);
  $('#sheet').onclick = e => { if (e.target.closest('a')) setTimeout(closeSheet, 300); else if (e.target.id === 'sheet' || e.target.closest('[data-s]')) closeSheet(); };
}
