// A virtual car behind a virtual ELM327. It answers in the same hex text a real adapter sends,
// so the demo exercises the real decoder end to end.
import { TRANS } from './obd.js';
const h = (v, n = 1) => Math.max(0, Math.min(256 ** n - 1, Math.round(v))).toString(16).toUpperCase().padStart(n * 2, '0');
export class SimLink {
  name = 'Simulator'; echo = true;
  constructor() { this.car = { mph: 0, rpm: 760, thr: 0, load: 22, gear: 1, cool: 150, fuel: 68, t: 0 }; this.pedal = null; }
  async open() { this.last = performance.now(); this.tm = setInterval(() => this.step(), 40); }
  async close() { clearInterval(this.tm); }
  step() {
    const n = performance.now(), dt = Math.min(.2, (n - this.last) / 1000); this.last = n; this.tick(dt);
  }
  tick(dt) {
    const c = this.car, T = TRANS['4A']; c.t += dt; const k = c.t % 96;
    let want = k < 7 ? 0 : k < 32 ? 46 : k < 46 ? 34 : k < 74 ? 66 : k < 84 ? 28 : 0;
    let thr = this.pedal != null ? this.pedal : want > c.mph + 1 ? Math.min(.62, .18 + (want - c.mph) * .03) : want < c.mph - 3 ? 0 : .13 + c.mph * .0012;
    c.thr += (thr - c.thr) * Math.min(1, dt * 5);
    const r = g => c.mph * 833 / 60 * T.fd * T.g[g - 1];
    if (c.gear < 4 && r(c.gear) > 2300 + c.thr * 3900) c.gear++; else if (c.gear > 1 && r(c.gear) < 1150 + c.thr * 1500 && r(c.gear - 1) < 5600) c.gear--;
    const slip = c.mph < 18 ? (18 - c.mph) / 18 * (900 + c.thr * 1500) : 60, tgt = Math.max(760, r(c.gear) + slip * (c.thr > .02 ? 1 : .2));
    c.rpm += (tgt - c.rpm) * Math.min(1, dt * 6) + (Math.random() - .5) * 14;
    const brake = this.pedal != null ? (this.pedal === 0 ? 1.2 : 0) : want < c.mph - 3 ? 5.2 : 0;
    c.mph = Math.max(0, c.mph + (c.thr * 21 / (1 + (c.gear - 1) * .55) - .012 * c.mph - .00045 * c.mph * c.mph - brake - .25) * dt);
    c.load = 18 + c.thr * 78 * (1 - .15 * Math.min(1, c.rpm / 6500)) + (Math.random() - .5) * 2; c.cool += (197 - c.cool) * dt * .02 + Math.sin(c.t / 9) * .02; c.fuel -= dt * .0004;
  }
  pid(p) {
    const c = this.car, map = 28 + c.load * .72, v = { '04': h(c.load * 2.55), '05': h((c.cool - 32) / 1.8 + 40), '06': h(128 + 2 * Math.sin(c.t)), '07': h(131), '0B': h(map), '0C': h(c.rpm * 4, 2), '0D': h(c.mph / .621371), '0E': h((12 + c.rpm / 300 + 64) * 2), '0F': h(29 + 40), '10': h(c.rpm / 120 * 2.2 * .8 * map * 28.97 / (8.314 * 302) * 100, 2), '11': h((c.thr * .85 + .14) * 255), '1F': h(c.t, 2), '21': h(0, 2), '2F': h(c.fuel * 2.55), '31': h(412, 2), '33': h(99), '42': h(14100 + 60 * Math.sin(c.t / 3), 2), '46': h(18 + 40) }[p];
    return v == null ? '' : p + v;
  }
  bits(base) { const s = ['01', '04', '05', '06', '07', '0B', '0C', '0D', '0E', '0F', '10', '11', '1F', '20', '21', '2F', '31', '33', '40', '42', '46'], b = [0, 0, 0, 0]; s.forEach(p => { const i = parseInt(p, 16) - base - 1; if (i >= 0 && i < 32) b[i >> 3] |= 128 >> (i & 7); }); return b.map(x => h(x)).join(''); }
  // Replies over 7 bytes come back as numbered CAN frames, as on a real car.
  frame(x) { const n = x.length / 2; if (n <= 7) return x; let o = n.toString(16).toUpperCase().padStart(3, '0') + '\r0:' + x.slice(0, 12), i = 1; for (let p = 12; p < x.length; p += 14) o += '\r' + (i++ % 16).toString(16).toUpperCase() + ':' + x.slice(p, p + 14).padEnd(14, 'A'); return o; }
  reply(c) {
    c = c.replace(/\s/g, '').toUpperCase();
    if (c === 'ATZ') return '\r\rELM327 v1.5 (simulated)'; if (c === 'ATRV') return '14.1V'; if (c === 'ATDPN') return 'A6'; if (c.startsWith('AT')) return 'OK';
    if (c === '0100') return 'SEARCHING...\r4100' + this.bits(0); if (c === '0120') return '4120' + this.bits(0x20); if (c === '0140') return '4140' + this.bits(0x40);
    if (c === '0101') return '410101076504'; if (c === '03') return '43010442'; if (c === '07') return '4700'; if (c === '0A') return '4A010442';
    if (c === '0902') return this.frame('490201' + [...'1SIMULATEDCAR0000'].map(x => h(x.charCodeAt(0))).join(''));
    if (c.startsWith('01')) { const b = (c.slice(2).match(/../g) || []).map(p => this.pid(p)).join(''); return b ? this.frame('41' + b) : 'NO DATA'; }
    return 'NO DATA';
  }
  send(c) { return new Promise(r => setTimeout(() => r(this.reply(c) + '\r\r'), 28)); }
}
