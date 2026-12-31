// Engine sound from physics, no samples. Each cylinder fires at its real crank angle into its bank's exhaust pipe.
// Runs inside an AudioWorklet, and in Node for the tests.
export const ENGINES = {
  stock: { name: 'Stock 2.2 I4', cyl: 4, pos: [0, 2, 3, 1], fire: [0, 180, 360, 540], bank: [0, 0, 0, 0], idle: 760, red: 6500, pipe: [6.2, 6.2], fb: .55, lp: .16, noise: .1, rough: .05, gain: .62, shake: .35 },
  turbo: { name: 'Turbo I4', cyl: 4, pos: [0, 2, 3, 1], fire: [0, 180, 360, 540], bank: [0, 0, 0, 0], idle: 850, red: 7000, pipe: [7.4, 7.4], fb: .62, lp: .26, noise: .16, rough: .08, gain: .72, turbo: 1, shake: .5 },
  v6: { name: 'V6', cyl: 6, fire: [0, 120, 240, 360, 480, 600], bank: [0, 1, 0, 1, 0, 1], idle: 700, red: 6800, pipe: [5.6, 6.1], fb: .58, lp: .22, noise: .1, rough: .05, gain: .62, shake: .45 },
  v8x: { name: 'Cross-plane V8', cyl: 8, fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 1, 0, 1, 0, 0, 1], idle: 640, red: 6400, pipe: [8.8, 10.4], fb: .66, lp: .2, noise: .12, rough: .17, gain: .68, shake: 1 },
  v8f: { name: 'Flat-plane V8', cyl: 8, fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 0, 1, 0, 1, 0, 1], idle: 950, red: 8500, pipe: [4.1, 4.4], fb: .6, lp: .42, noise: .12, rough: .05, gain: .6, shake: .5 },
  rotary: { name: 'Rotary', cyl: 4, rotary: 1, fire: [0, 180, 360, 540], bank: [0, 1, 0, 1], idle: 900, red: 9000, pipe: [5, 5.3], fb: .7, lp: .6, noise: .2, rough: .3, gain: .6, shake: .55 },
  v12: { name: 'V12', cyl: 12, fire: [...Array(12)].map((_, i) => i * 60), bank: [...Array(12)].map((_, i) => i % 2), idle: 800, red: 8500, pipe: [3.8, 4], fb: .52, lp: .42, noise: .08, rough: .03, gain: .5, shake: .15 }
};
export const VIEWS = { cabin: { lp: .07, wide: .15, low: 1.5, g: 1.15 }, exhaust: { lp: .5, wide: .75, low: 1, g: 1 }, outside: { lp: .9, wide: 1, low: .55, g: .95 } };
export class EngineSound {
  constructor(sr, id = 'stock') { this.sr = sr; this.view = 'cabin'; this.rpm = 0; this.load = 0; this.tr = 0; this.tl = 0; this.on = 1; this.seed = 1; this.phase = 0; this.set(id); }
  set(id) { this.p = ENGINES[id]; this.id = id; this.b = [0, 1].map(k => ({ e1: 0, e2: 0, d: new Float32Array(Math.ceil(this.sr * .02)), i: 0, n: Math.round(this.sr * this.p.pipe[k] / 1000), lp: 0 })); this.next = 0; this.phase = 0; this.hp = [0, 0]; this.hx = [0, 0]; this.f1 = [0, 0]; this.f2 = [0, 0]; this.lo = 0; this.sp = 0; this.wp = 0; this.pop = 0; this.cut = 0; this.trnk = 0; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741824 - 1; }
  process(L, R) {
    const p = this.p, v = VIEWS[this.view], sr = this.sr, k1 = Math.exp(-1 / (sr * .0026)), k2 = Math.exp(-1 / (sr * .00045)), fade = 1 / (sr * .05);
    for (let s = 0; s < L.length; s++) {
      this.rpm += (this.tr - this.rpm) * .00035; this.load += (this.tl - this.load) * .0012; this.trnk += ((this.on ? 1 : 0) - this.trnk) * fade;
      let r = Math.max(this.rpm, 0); const jitter = r < 1600 ? p.rough * (1600 - r) / 1600 : 0;
      if (r > p.red) this.cut = sr * .045; if (this.cut > 0) this.cut--;
      this.phase += r * 6 / sr * (1 + jitter * .12 * Math.sin(this.phase * Math.PI / 360));
      if (r > 80 && this.phase >= p.fire[this.next]) {
        const b = this.b[p.bank[this.next]], lift = this.load < .06 && r > 2300;
        let a = this.cut > 0 ? .1 : (.24 + .9 * Math.pow(this.load, .8)) * (1 + this.rnd() * (.05 + jitter * 1.6)); if (p.rotary && r < 1500 && this.rnd() > .35) a *= .25; if (lift && this.rnd() > .93) a = 1.5 + this.rnd() * .5;
        b.e1 += a; b.e2 += a; if (++this.next >= p.fire.length) { this.next = 0; this.phase -= 720; }
      }
      const bk = [0, 0];
      for (let k = 0; k < 2; k++) {
        const b = this.b[k]; b.e1 *= k1; b.e2 *= k2; const x = (b.e1 - b.e2) * (1 + this.rnd() * p.noise * 2.2), o = b.d[(b.i - b.n + b.d.length) % b.d.length];
        b.lp += (o - b.lp) * (p.lp + .35 * this.load * p.lp); const y = x - p.fb * b.lp; b.d[b.i] = y; b.i = (b.i + 1) % b.d.length; bk[k] = y;
      }
      const uses = p.bank.includes(1) ? 1 : 0, mid = uses ? (bk[0] + bk[1]) * .62 : bk[0], side = uses ? (bk[0] - bk[1]) * .5 * v.wide : 0;
      const intake = this.rnd() * (.012 + .07 * this.load) * Math.min(1, r / 4000); let ex = intake;
      if (p.turbo) { this.sp += ((r / p.red) * (.25 + .75 * this.load) - this.sp) * .00006; this.wp += (2200 + 7600 * this.sp) / sr; ex += Math.sin(this.wp * 2 * Math.PI) * .035 * this.sp + this.rnd() * .05 * this.sp; if (this.wp > 1e6) this.wp -= 1e6; }
      for (let c = 0; c < 2; c++) {
        let x = mid + (c ? -side : side) + ex; const h = x - this.hx[c] + .9985 * this.hp[c]; this.hx[c] = x; this.hp[c] = h;
        this.f1[c] += (h - this.f1[c]) * v.lp; this.f2[c] += (this.f1[c] - this.f2[c]) * Math.min(1, v.lp * 2.2); if (!c) this.lo += (h - this.lo) * .012;
        const o = Math.tanh((this.f2[c] + this.lo * (v.low - 1) * 1.6) * p.gain * v.g * 1.1) * this.trnk; (c ? R : L)[s] = o;
      }
    }
  }
}
