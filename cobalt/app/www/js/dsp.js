// Plays the engine recordings the way racing games do. Each engine has loops at about ten speeds, on and off the throttle.
// All loops share one crank angle, so neighbors blend without phasing, and pitch follows rpm exactly.
// Runs inside an AudioWorklet, and in Node for the tests.
export const VIEWS = { cabin: { lp: 1500, low: 1.9, wide: .35, echo: 0, g: 1.05 }, exhaust: { lp: 16000, low: 1.1, wide: 1.1, echo: .05, g: 1 }, outside: { lp: 11000, low: .8, wide: 1, echo: .28, g: .95 } };
const TAU = Math.PI * 2;
export class EngineSound {
  constructor(sr) { this.sr = sr; this.p = null; this.next = null; this.view = 'exhaust'; this.tr = 0; this.tl = 0; this.rpm = 0; this.load = 0; this.cut = 0; this.on = 0; this.lvl = 0; this.phase = 0; this.shots = []; this.seed = 7; this.wob = 0; this.wt = 0; this.lp = [0, 0, 0, 0]; this.lo = [0, 0]; this.e = [new Float32Array(sr * .2 | 0), new Float32Array(sr * .2 | 0)]; this.ei = 0; this.turbo = 0; this.sp = 0; this.wp = 0; this.bov = 0; this.fade = 1; this.starting = 0; this.trim = 1; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741824 - 1; }
  // pack = { L, R, k (sample-rate ratio), loops: [[rpm, on, at, len, cycles]], start: [at, len], pops: [[at, len]] }
  load_(pack) { const f = n => pack.loops.filter(l => l[1] === n).sort((a, b) => a[0] - b[0]); pack.on = f(1); pack.off = f(0); if (this.p && this.lvl > .01) { this.next = pack; this.fade = -1; } else this.swap(pack); }
  swap(pack) { this.p = pack; this.shots = []; this.starting = 0; } // backfires and the starter belong to one recording: carried into another they read past its end
  mend() { this.lp.fill(0); this.lo.fill(0); this.e.forEach(a => a.fill(0)); this.shots = []; for (const k of ['rpm', 'load', 'lvl', 'phase', 'wob', 'wx', 'wt', 'sp', 'wp', 'bov', 'tr', 'tl']) if (!Number.isFinite(this[k])) this[k] = 0; this.fixes = (this.fixes || 0) + 1; }
  shot(at, len, g) { if (this.shots.length < 5) this.shots.push({ at, len, i: 0, g }); }
  pop(g = .8) { const p = this.p; if (!p?.pops?.length) return; const s = p.pops[Math.floor((this.rnd() + 1) / 2 * p.pops.length) % p.pops.length]; this.shot(s[0], s[1], g * (.7 + .3 * Math.abs(this.rnd()))); }
  crank() { const s = this.p?.start; if (!s) return 0; this.shot(s[0], s[1], .95); this.starting = Math.max(0, s[1] * this.p.k - this.sr * .32); return this.starting / this.sr; }
  read(set, rpm, w, o) { // blend the two loops either side of this speed
    const n = set.length; let i = 0; while (i < n - 2 && rpm > set[i + 1][0]) i++; const a = set[i], b = set[Math.min(i + 1, n - 1)]; let x = b === a ? 0 : Math.log(rpm / a[0]) / Math.log(b[0] / a[0]); x = x < 0 ? 0 : x > 1 ? 1 : x; const ga = Math.cos(x * Math.PI / 2) * w, gb = Math.sin(x * Math.PI / 2) * w;
    if (ga > .001) this.tap(a, ga, o); if (gb > .001 && b !== a) this.tap(b, gb, o);
  }
  tap(l, g, o) { const c = this.phase / l[4], pos = (c - Math.floor(c)) * l[3], i = pos | 0, f = pos - i, at = l[2] + i, L = this.p.L, R = this.p.R; for (const [X, k] of [[L, 0], [R, 1]]) { const y0 = X[at - 1], y1 = X[at], y2 = X[at + 1], y3 = X[at + 2], c1 = .5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - .5 * y3, c3 = .5 * (y3 - y0) + 1.5 * (y1 - y2); o[k] += g * (((c3 * f + c2) * f + c1) * f + y1); } }
  process(L, R) {
    const sr = this.sr, v = VIEWS[this.view], o = [0, 0], kl = 1 - Math.exp(-TAU * Math.min(v.lp, sr * .4) / sr), kb = 1 - Math.exp(-TAU * 130 / sr), kr = 1 - Math.exp(-1 / (sr * .012)), kf = 1 - Math.exp(-1 / (sr * (this.cut ? .004 : .028))), kv = 1 / (sr * .09), E = this.e, en = E[0].length;
    for (let s = 0; s < L.length; s++) {
      const p = this.p; o[0] = o[1] = 0; if (!p) { L[s] = R[s] = 0; continue; }
      this.rpm += (this.tr - this.rpm) * kr; this.load += ((this.cut ? 0 : this.tl) - this.load) * kf; const want = this.on && this.rpm > 60 && !this.starting ? 1 : 0; this.lvl += Math.sign(want - this.lvl) * Math.min(kv, Math.abs(want - this.lvl)); if (this.starting > 0) this.starting--;
      if (this.fade < 0) { this.fade += 1 / (sr * .05); if (this.fade >= 0) { this.swap(this.next); this.next = null; this.fade = 0; L[s] = R[s] = 0; continue; } } else if (this.fade < 1) this.fade = Math.min(1, this.fade + 1 / (sr * .08));
      if (--this.wt <= 0) { this.wt = sr * (.05 + .06 * Math.abs(this.rnd())); this.wx = this.rnd(); } const idle = p.on[0][0], calm = Math.max(0, 1 - (this.rpm / idle - 1) / 1.6); this.wob += ((this.wx || 0) * (.003 + .012 * calm) - this.wob) * .0004;
      const r = Math.max(60, this.rpm * (1 + this.wob)); this.phase += r / 120 / sr; if (this.phase > 5040 * 40) this.phase -= 5040 * 40;
      if (this.lvl > .0005) { const a = Math.min(1, Math.max(0, this.load)) * Math.PI / 2, g = this.lvl * Math.abs(this.fade < 0 ? this.fade : this.fade) * this.trim; this.read(p.on, r, Math.sin(a) * g, o); this.read(p.off, r, Math.cos(a) * g * 1.12, o); }
      if (this.turbo) { const t = Math.max(0, this.rpm / p.on.at(-1)[0]) * (.12 + .88 * this.load), was = this.sp; this.sp += (t - this.sp) * (t > this.sp ? 3e-5 : 7e-5); if (this.load < .15 && was > .42 && !this.bov) this.bov = 1; this.wp += (1800 + 7800 * this.sp) / sr; if (this.wp > 1e6) this.wp -= 1e6; let t2 = Math.sin(this.wp * TAU) * .016 * this.sp * this.sp * this.lvl; if (this.bov > .001) { t2 += this.rnd() * .1 * this.bov * this.lvl * (.6 + .4 * Math.sin(this.wp * .09)); this.bov *= 1 - 1 / (sr * .11); this.sp *= 1 - 1 / (sr * .16); } else if (this.load > .3) this.bov = 0; o[0] += t2; o[1] += t2 * .9; }
      for (let i = this.shots.length - 1; i >= 0; i--) { const q = this.shots[i], x = q.i / p.k, j = x | 0; if (j >= q.len - 1) { this.shots.splice(i, 1); continue; } const f = x - j; o[0] += q.g * (p.L[q.at + j] * (1 - f) + p.L[q.at + j + 1] * f); o[1] += q.g * (p.R[q.at + j] * (1 - f) + p.R[q.at + j + 1] * f); q.i++; }
      const m = (o[0] + o[1]) / 2, d = (o[0] - o[1]) / 2 * v.wide; for (let c = 0; c < 2; c++) { let x = m + (c ? -d : d); if (v.lp < 15000) { this.lp[c] += (x - this.lp[c]) * kl; this.lp[c + 2] += (this.lp[c] - this.lp[c + 2]) * Math.min(1, kl * 1.8); x = this.lp[c + 2]; } this.lo[c] += (x - this.lo[c]) * kb; x += this.lo[c] * (v.low - 1); E[c][this.ei] = x; if (v.echo) x += v.echo * (E[c][(this.ei - (sr * (c ? .031 : .023) | 0) + en) % en] * .8 + E[1 - c][(this.ei - (sr * (c ? .067 : .079) | 0) + en) % en] * .5); x *= v.g * 1.25; (c ? R : L)[s] = x > .8 || x < -.8 ? Math.sign(x) * (.8 + .19 * Math.tanh((Math.abs(x) - .8) / .19)) : x; } if (L[s] !== L[s] || R[s] !== R[s]) { L[s] = R[s] = 0; this.mend(); } this.ei = (this.ei + 1) % en;
    }
  }
}
