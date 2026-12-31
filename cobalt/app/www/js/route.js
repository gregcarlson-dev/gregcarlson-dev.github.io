// Navigation maths with no screen code, so it can be tested on its own: routes, instructions, progress, fuel stops and opening hours.
const R = 6371008.8, rad = Math.PI / 180;
export const metres = (a, b) => { const x = (b[0] - a[0]) * rad * Math.cos((a[1] + b[1]) / 2 * rad), y = (b[1] - a[1]) * rad; return Math.hypot(x, y) * R; };
export const mi = m => m / 1609.344;
export const dist = m => { const f = m * 3.28084; return f < 1000 ? Math.max(50, Math.round(f / 50) * 50) + ' ft' : mi(m) < 10 ? mi(m).toFixed(1) + ' mi' : Math.round(mi(m)) + ' mi'; };
export const saidDist = m => { const f = m * 3.28084, x = mi(m); return f < 900 ? Math.max(100, Math.round(f / 100) * 100) + ' feet' : x < .35 ? 'a quarter mile' : x < .65 ? 'half a mile' : x < .9 ? 'three quarters of a mile' : x < 1.3 ? '1 mile' : Math.round(x) + ' miles'; };
export const mins = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + m % 60 + ' min' : ''); };

export function url(pts, alt) { return `https://routing.openstreetmap.de/routed-car/route/v1/driving/${pts.map(p => p.lon.toFixed(6) + ',' + p.lat.toFixed(6)).join(';')}?overview=full&geometries=geojson&steps=true${alt && pts.length === 2 ? '&alternatives=2' : ''}`; }
const SIDE = { left: 'left', right: 'right', 'slight left': 'slightly left', 'slight right': 'slightly right', 'sharp left': 'sharp left', 'sharp right': 'sharp right', straight: 'straight', uturn: 'around' };
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
export function instruct(s) {
  const m = s.maneuver, t = m.type, d = m.modifier || 'straight', road = [s.ref && !/^\s*$/.test(s.ref) && (!s.name || /ramp|motorway/.test(t)) ? s.ref.split(';')[0].trim() : '', s.name].filter(Boolean)[0] || '', on = road ? ' onto ' + road : '', to = s.destinations ? ' toward ' + s.destinations.split(/[,:]/).slice(-2).map(x => x.trim()).filter(Boolean).slice(0, 2).join(' and ') : '', side = /left/.test(d) ? 'left' : 'right';
  if (t === 'arrive') return 'Arrive' + (m.modifier && /left|right/.test(d) ? ' on the ' + side : ''); if (t === 'depart') return 'Head out' + (road ? ' on ' + road : '');
  if (t === 'off ramp') return `Take ${s.exits ? 'exit ' + s.exits.split(';')[0] : 'the exit'}${/left/.test(d) ? ' on the left' : ''}${to || on}`; if (t === 'on ramp') return `Take the ramp${/left|right/.test(d) ? ' on the ' + side : ''}${to || on}`;
  if (t === 'merge') return 'Merge' + (/left|right/.test(d) ? ' ' + side : '') + on; if (t === 'fork') return `Keep ${/left|right/.test(d) ? side : 'straight'}${to || on}`;
  if (/roundabout|rotary/.test(t)) return t.startsWith('exit') ? 'Leave the roundabout' + on : `At the roundabout, take the ${ORD[m.exit] || (m.exit || 'next') + (m.exit ? 'th' : '')} exit${on}`;
  if (d === 'uturn') return 'Make a U-turn' + on; if (t === 'new name' || (t === 'continue' && d === 'straight') || t === 'notification' || d === 'straight') return 'Continue' + (road ? ' on ' + road : ' straight'); return `Turn ${SIDE[d]}${on}`;
}
export function build(r) { // one flat list of steps with where each one starts along the line, plus distances and times
  const c = r.geometry.coordinates, cum = [0]; for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + metres(c[i - 1], c[i])); const k = cum.at(-1) / Math.max(1, r.distance), steps = [], legs = []; let at = 0, t = 0;
  r.legs.forEach((l, li) => { l.steps.forEach(s => { const lanes = s.intersections?.[0]?.lanes; steps.push({ at, t, len: s.distance * k, dur: s.duration, leg: li, type: s.maneuver.type, mod: s.maneuver.modifier || '', text: instruct(s), name: s.name || s.ref || '', loc: s.maneuver.location, lanes: lanes?.length > 1 ? lanes.map(x => ({ v: x.valid, i: x.indications })) : null }); at += s.distance * k; t += s.duration; }); legs.push({ at, t }); });
  // small "continue" steps only add noise
  const keep = steps.filter((s, i) => !(i && /^Continue/.test(s.text) && s.type !== 'arrive' && !/fork|ramp/.test(s.type))); return { c, cum, steps: keep, all: steps, legs, total: cum.at(-1), time: r.duration, name: r.legs.map(l => l.summary).filter(Boolean)[0] || '' };
}
export function snap(rt, p, from = 0) { // nearest point on the route, searching near the last known spot first
  let best = null; const scan = (a, b) => { for (let i = a; i < b; i++) { const A = rt.c[i], B = rt.c[i + 1], kx = Math.cos(A[1] * rad), bx = (B[0] - A[0]) * kx, by = B[1] - A[1], px = (p[0] - A[0]) * kx, py = p[1] - A[1], L = bx * bx + by * by, t = L ? Math.min(1, Math.max(0, (px * bx + py * by) / L)) : 0, d = Math.hypot(px - bx * t, py - by * t) * rad * R; if (!best || d < best.off) best = { off: d, i, at: rt.cum[i] + (rt.cum[i + 1] - rt.cum[i]) * t, pt: [A[0] + (B[0] - A[0]) * t, A[1] + by * t], brg: (Math.atan2(bx, by) / rad + 360) % 360 }; } };
  const n = rt.c.length - 1; let s = 0; while (s < n && rt.cum[s + 1] < from - 60) s++; let e = s; while (e < n && rt.cum[e] < from + 1500) e++; scan(s, Math.max(e, s + 1)); if (!best || best.off > 45) scan(0, n); return best;
}
export function atDist(rt, d) { d = Math.min(rt.total, Math.max(0, d)); let a = 0, b = rt.cum.length - 1; while (b - a > 1) { const m = a + b >> 1; rt.cum[m] <= d ? a = m : b = m; } const k = (d - rt.cum[a]) / Math.max(.01, rt.cum[b] - rt.cum[a]), A = rt.c[a], B = rt.c[b] || A; return { pt: [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k], brg: (Math.atan2((B[0] - A[0]) * Math.cos(A[1] * rad), B[1] - A[1]) / rad + 360) % 360 }; }
export function timeAt(rt, d) { let s = rt.all[0]; for (const x of rt.all) { if (x.at > d) break; s = x; } return s.t + (s.len ? Math.min(1, (d - s.at) / s.len) * s.dur : 0); }
export function distAt(rt, t) { let s = rt.all[0]; for (const x of rt.all) { if (x.t > t) break; s = x; } return Math.min(rt.total, s.at + (s.dur ? Math.min(1, (t - s.t) / s.dur) * s.len : 0)); }
export function progress(rt, at) { const now = timeAt(rt, at), i = rt.steps.findIndex(s => s.at > at + 8), next = i < 0 ? rt.steps.at(-1) : rt.steps[i], leg = rt.legs.findIndex(l => l.at > at + 15); return { next, i: i < 0 ? rt.steps.length - 1 : i, after: i < 0 ? null : rt.steps[i + 1], toNext: Math.max(0, next.at - at), left: rt.total - at, secs: rt.time - now, leg: leg < 0 ? rt.legs.length - 1 : leg, legLeft: (rt.legs[leg < 0 ? rt.legs.length - 1 : leg].at) - at }; }
export function slice(rt, a, b, max = 24) { const o = []; for (let i = 0; i < max; i++) o.push(atDist(rt, a + (b - a) * i / (max - 1)).pt); return o; }

// When to fill up. pct is the fuel level, tank in gallons.
export function fuelPlan(rt, at, { pct, tank, mpg }) { const range = pct / 100 * tank * mpg, reserve = Math.max(30, tank * mpg * .12), left = mi(rt.total - at), safe = range - reserve; if (range - left >= reserve) return { ok: true, range, spare: range - left }; const by = Math.max(0, safe), d = at + by * 1609.344, t = timeAt(rt, d) - timeAt(rt, at), pick = Math.max(0, by * .82); return { ok: false, range, by, secs: t, pickAt: at + pick * 1609.344, pickSecs: timeAt(rt, at + pick * 1609.344) - timeAt(rt, at), now: by < 12 }; }

// Reads the common forms of OpenStreetMap opening hours. Returns null when it isn't sure.
const DAY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export function hours(s, now = new Date()) {
  if (!s) return null; if (/^\s*24\/7\s*$/.test(s)) return { open: true, text: 'Open 24 hours' }; const w = Array.from({ length: 7 }, () => []);
  for (const raw of s.split(';')) { const r = raw.trim(); if (!r) continue; if (/^(PH|SH)\b/.test(r)) continue; const m = r.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:[-, ]+(?:Mo|Tu|We|Th|Fr|Sa|Su))*)?\s*:?\s*(.*)$/); if (!m) return null; const days = new Set(); if (!m[1]) for (let i = 0; i < 7; i++) days.add(i); else for (const p of m[1].split(/\s*,\s*/)) { const [a, b] = p.split('-').map(x => DAY.indexOf(x.trim())); if (a < 0) return null; if (b == null) days.add(a); else for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (i === b) break; } }
    const v = m[2].trim(); let l; if (/^(off|closed)$/i.test(v)) l = []; else { l = []; for (const p of v.split(/\s*,\s*/)) { const q = p.match(/^(\d{1,2}):(\d\d)\s*-\s*(\d{1,2}):(\d\d)$/); if (!q) return null; let a = +q[1] * 60 + +q[2], b = +q[3] * 60 + +q[4]; if (b <= a) b += 1440; l.push([a, b]); } } days.forEach(d => { w[d] = l; }); }
  const d = now.getDay(), t = now.getHours() * 60 + now.getMinutes(), f = m => { m %= 1440; const h = Math.floor(m / 60), x = m % 60; return (h % 12 || 12) + (x ? ':' + String(x).padStart(2, '0') : '') + (h < 12 ? ' AM' : ' PM'); };
  for (const [a, b] of w[(d + 6) % 7]) if (b > 1440 && t < b - 1440) return { open: true, text: 'Open until ' + f(b) }; for (const [a, b] of w[d]) if (t >= a && t < b) return { open: true, text: b - a >= 1439 ? 'Open 24 hours' : 'Open until ' + f(b) };
  for (let i = 0; i < 8; i++) { const n = (d + i) % 7, x = w[n].find(([a]) => i || a > t); if (x) return { open: false, text: `Closed. Opens ${i === 0 ? '' : i === 1 ? 'tomorrow ' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][n] + ' '}${f(x[0])}` }; } return { open: false, text: 'Closed' };
}
