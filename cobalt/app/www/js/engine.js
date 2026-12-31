// The engines, and how they rev, hit the limiter, and pull through the gears.
import { clamp } from './core.js';
const seq = (order, step = 720 / order.length) => { const a = []; order.forEach((c, i) => { a[c - 1] = i * step; }); return a; }; // crank angle where each cylinder fires
export const ENGINES = {
  ecotec: { name: 'Cobalt 2.2 Ecotec', car: 'Chevy Cobalt', kind: 'Inline 4', bank: [0], fire: seq([1, 3, 4, 2]), idle: 800, red: 6500, hp: 155, kg: 1280, fly: 1, gears: [3.58, 2.02, 1.35, .98, .69], fd: 3.84 },
  lnf: { name: 'Cobalt SS 2.0 turbo', car: 'Chevy Cobalt SS', snd: 'ecotec', kind: 'Inline 4', bank: [0], fire: seq([1, 3, 4, 2]), idle: 800, red: 6500, hp: 260, kg: 1330, fly: 1, turbo: 1, gears: [3.38, 2.02, 1.35, .98, .69], fd: 3.82 },
  b18: { name: 'Honda B18C VTEC', car: 'Integra Type R', kind: 'Inline 4', bank: [0], fire: seq([1, 3, 4, 2]), idle: 850, red: 8400, hp: 195, kg: 1180, fly: 1.35, gears: [3.23, 2.1, 1.46, 1.03, .85], fd: 4.4 },
  ej25: { name: 'Subaru EJ25', car: 'WRX STI', kind: 'Flat 4', bank: [-90, 90], fire: seq([1, 3, 2, 4]), idle: 800, red: 6600, hp: 300, kg: 1500, fly: 1, turbo: 1, gears: [3.64, 2.24, 1.52, 1.14, .97, .76], fd: 3.9 },
  i5: { name: 'Audi 2.3 five', car: 'Audi 90', kind: 'Inline 5', bank: [0], fire: seq([1, 2, 4, 5, 3]), idle: 800, red: 6600, hp: 170, kg: 1300, fly: 1, gears: [3.55, 2.11, 1.43, 1.03, .84], fd: 4.1 },
  '2jz': { name: 'Toyota 2JZ', car: 'Supra', kind: 'Inline 6', bank: [0], fire: seq([1, 5, 3, 6, 2, 4]), idle: 750, red: 7000, hp: 320, kg: 1550, fly: 1.05, turbo: 1, gears: [3.83, 2.36, 1.69, 1.31, 1, .79], fd: 3.27 },
  m52: { name: 'BMW M52 2.8', car: '328i', kind: 'Inline 6', bank: [0], fire: seq([1, 5, 3, 6, 2, 4]), idle: 750, red: 6800, hp: 193, kg: 1400, fly: 1.1, gears: [4.2, 2.49, 1.66, 1.24, 1], fd: 2.93 },
  v6: { name: '60° V6', car: 'Family sedan', kind: 'V6', bank: [-30, 30], fire: seq([1, 2, 3, 4, 5, 6]), idle: 700, red: 6200, hp: 240, kg: 1550, fly: .95, gears: [3.5, 2.05, 1.38, .94, .72], fd: 3.6 },
  ls: { name: 'GM LS V8', car: 'Corvette', kind: 'V8', bank: [-45, 45], push: 1, fire: seq([1, 8, 7, 2, 6, 5, 4, 3]), idle: 700, red: 6600, hp: 430, kg: 1480, fly: 1, gears: [2.97, 2.07, 1.43, 1, .71, .57], fd: 3.42 },
  bbc: { name: 'Chevy 454 big block', car: '1970s pickup', kind: 'V8', bank: [-45, 45], push: 1, fire: seq([1, 8, 4, 3, 6, 5, 7, 2]), idle: 650, red: 5500, hp: 365, kg: 2100, fly: .8, gears: [2.52, 1.88, 1.46, 1], fd: 3.7 },
  f136: { name: 'Ferrari F136', car: 'Flat-plane V8', kind: 'V8', bank: [-45, 45], flat: 1, fire: seq([1, 5, 3, 7, 4, 8, 2, 6]), idle: 1000, red: 9000, hp: 560, kg: 1480, fly: 1.7, gears: [3.08, 2.19, 1.63, 1.29, 1.03, .84, .69], fd: 4.44 },
  lfa: { name: 'Lexus 1LR V10', car: 'Lexus LFA', kind: 'V10', bank: [-36, 36], fire: seq([1, 6, 5, 10, 2, 7, 3, 8, 4, 9]), idle: 1000, red: 9000, hp: 552, kg: 1480, fly: 1.9, gears: [3.23, 2.19, 1.61, 1.23, .97, .8], fd: 3.42 },
  f412: { name: 'Ferrari 412 T2 V12', car: '1995 Formula 1', kind: 'V12', bank: [-37.5, 37.5], fire: seq([1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10]), idle: 3000, red: 17000, hp: 700, kg: 600, fly: 2.8, gears: [2.8, 2.15, 1.75, 1.47, 1.27, 1.12], fd: 6.8 },
  merlin: { name: 'Rolls-Royce Merlin', car: 'P-51 Mustang fighter', kind: 'V12', bank: [-30, 30], fire: seq([1, 12, 5, 8, 3, 10, 6, 7, 2, 11, 4, 9]), idle: 500, red: 3000, hp: 1490, kg: 4200, fly: .42, gears: [3.2, 2.1, 1.4, 1], fd: 1.6 },
  harley: { name: 'Harley Shovelhead', car: 'Motorcycle', kind: 'V-twin', bank: [-22.5, 22.5], push: 1, fire: [0, 315], idle: 800, red: 5200, hp: 65, kg: 390, fly: .8, gears: [3, 1.85, 1.23, 1], fd: 3.7 },
  evo: { name: 'Harley 114 big twin', car: 'Motorcycle', kind: 'V-twin', bank: [-22.5, 22.5], push: 1, fire: [0, 315], idle: 850, red: 5600, hp: 94, kg: 390, fly: .95, gears: [3.34, 2.3, 1.72, 1.41, 1.18, 1], fd: 3.2 },
  flat6: { name: 'Honda Gold Wing 1800', car: 'Motorcycle', kind: 'Flat 6', bank: [-90, 90], fire: seq([1, 4, 5, 2, 3, 6]), idle: 750, red: 6400, hp: 125, kg: 470, fly: 1.1, gears: [2.6, 1.7, 1.23, .96, .78], fd: 3.9 },
  ptwin: { name: 'Triumph 1200 twin', car: 'Motorcycle', kind: 'Parallel twin', bank: [0], fire: [0, 270], idle: 1000, red: 7800, hp: 100, kg: 310, fly: 1.4, gears: [2.58, 1.77, 1.35, 1.08, .92, .8], fd: 4.4 },
  ltwin: { name: 'Ducati 90° twin', car: 'Motorcycle', kind: 'V-twin', bank: [-45, 45], fire: [0, 270], idle: 1200, red: 9800, hp: 160, kg: 270, fly: 1.9, gears: [2.47, 1.76, 1.35, 1.09, .96, .84], fd: 5 },
  single: { name: 'Honda 520 single', car: 'Motorcycle', kind: 'Single', bank: [0], fire: [0], idle: 1300, red: 7500, hp: 45, kg: 210, fly: 1.7, gears: [2.8, 1.9, 1.45, 1.17, .98], fd: 5.6 },
  busa: { name: 'Suzuki Hayabusa', car: 'Motorcycle', kind: 'Inline 4', bank: [0], fire: seq([1, 2, 4, 3]), idle: 1200, red: 11000, hp: 190, kg: 340, fly: 2, gears: [2.62, 1.94, 1.53, 1.29, 1.14, 1.04], fd: 4.6 }
};
export const cyl = E => E.fire.length;
const pull = x => clamp(.62 + 1.35 * x - 1.05 * x * x, .3, 1.05); // torque over the rev range
export class Drivetrain {
  constructor(E) { this.mode = 'car'; this.auto = true; this.set(E); this.events = []; }
  set(E) { this.E = E; Object.assign(this, { rpm: 0, v: 0, gear: 1, th: 0, load: 0, cut: 0, cutT: 0, shiftT: 0, hot: 0, limT: 0, run: false, slip: 0 }); }
  start() { this.run = true; this.rpm = this.E.idle * .6; this.v = 0; this.gear = 1; }
  stop() { this.run = false; }
  ratio(g = this.gear) { return this.E.gears[g - 1] * this.E.fd; }
  shift(d) { const n = clamp(this.gear + d, 1, this.E.gears.length); if (n === this.gear || this.shiftT > 0 || this.mode !== 'drive') return false; if (d < 0 && this.wheelRpm(n) > this.E.red * 1.02) return false; this.next = n; this.dir = d; this.shiftT = d > 0 ? .14 : .2; if (d > 0 && this.rpm > this.E.red * .55) this.events.push(['pop', .55]); return true; }
  wheelRpm(g = this.gear) { return this.v / .325 * 60 / (2 * Math.PI) * this.ratio(g); }
  step(dt, pedal, brake) {
    const E = this.E, n = Math.max(1, Math.ceil(dt / .004)); dt /= n; for (let i = 0; i < n; i++) this.tick(dt, pedal, brake);
    const x = this.rpm / E.red; this.hot += (clamp((x - .62) / .38, 0, 1) * (.35 + .65 * this.load) - this.hot) * (1 - Math.exp(-dt * n * (x > .75 && this.load > .4 ? .55 : .3))); return this;
  }
  tick(dt, pedal, brake) {
    const E = this.E; this.th += ((this.run ? pedal : 0) - this.th) * Math.min(1, dt * 22); if (!this.run) { this.rpm = Math.max(0, this.rpm - (E.idle * 1.6 + this.rpm * 1.2) * dt); this.v = Math.max(0, this.v - 6 * dt); this.load = 0; this.cut = 0; return; }
    const x = this.rpm / E.red; if (this.rpm >= E.red) { if (this.cutT <= 0) { this.cutT = .062; this.limT++; if (this.limT % 2) this.events.push(['pop', .42]); } } this.cutT -= dt; let th = this.th; this.cut = this.cutT > 0 ? 1 : 0; if (this.cut) th = 0;
    const drag = .085 + .2 * x + .05 * x * x, idle = this.rpm < E.idle * 1.25 ? clamp((E.idle - this.rpm) / E.idle * 5 + .11, 0, .6) : 0; let q = Math.max(th * pull(x), idle) - drag * (th > .1 ? .5 : 1.1);
    if (this.mode === 'drive') {
      if (this.shiftT > 0) { this.shiftT -= dt; this.cut = this.dir > 0 ? 1 : 0; const to = this.wheelRpm(this.next); this.rpm += (clamp(to, E.idle, E.red * 1.02) - this.rpm) * Math.min(1, dt * 16); if (this.shiftT <= 0) { this.gear = this.next; this.wait = .35; } this.v = Math.max(0, this.v - (brake ? 8 : .3) * dt); this.load = this.dir > 0 ? 0 : .5; return; }
      const lock = this.wheelRpm(), P = E.hp * 745.7, w = Math.max(E.red * .2, this.rpm) * 2 * Math.PI / 60, T = P / (E.red * .82 * 2 * Math.PI / 60) * 1.12, F = q * T * this.ratio() / .325 * .88, grip = E.kg * 9.8 * (E.kg < 700 ? 1.1 : .62);
      this.slip = lock < E.idle * 1.35 || (this.gear === 1 && lock < E.red * .34 && th > .5); const f = clamp(F, -grip, grip); this.v = Math.max(0, this.v + (f - .42 * this.v * this.v - E.kg * .12 - (brake ? E.kg * 8 : 0)) / E.kg * dt);
      const lk = this.wheelRpm(); if (this.slip) { const launch = E.idle + (E.red * .42 - E.idle) * th; this.rpm += (Math.max(launch, lk, E.idle) - this.rpm) * Math.min(1, dt * 7); } else this.rpm += (lk - this.rpm) * Math.min(1, dt * 30);
      this.wait = Math.max(0, (this.wait || 0) - dt); if (this.auto && !this.wait) { if (this.rpm > E.red * .985 && this.th > .3 && this.gear < E.gears.length) this.shift(1); else if (this.gear > 1 && this.wheelRpm(this.gear - 1) < E.red * (this.th > .8 ? .78 : .42)) this.shift(-1); else if (this.th > .05 && this.th < .6 && this.rpm > E.red * (.5 + this.th * .4) && this.gear < E.gears.length) this.shift(1); }
    } else { this.v = 0; this.rpm += q * E.red * 1.75 * E.fly * dt * (this.cut ? 1.5 : 1); }
    if (this.rpm < E.idle * .5) this.rpm = E.idle * .5; const lift = this.th < .06 && x > .5; if (lift && !this.over) { this.over = 1; this.burble = .15 + Math.random() * .25; } if (!lift) this.over = 0; if (this.over && x > .42) { this.burble -= dt; if (this.burble <= 0) { this.events.push(['pop', .18 + .3 * x * Math.random()]); this.burble = .06 + Math.random() * .3; } }
    this.load = this.cut ? 0 : clamp(Math.max(this.th, idle * .5), 0, 1);
  }
  follow(rpm, load, dt) { // your real car: keep the picked engine's idle and stretch the car's range to its redline
    const E = this.E, was = this.rpm; this.run = rpm > 100; const to = rpm < 100 ? 0 : E.idle + Math.max(0, rpm - 750) / 5750 * (E.red - E.idle); this.rpm += (to - this.rpm) * Math.min(1, dt * 14); this.load = clamp((load - 18) / 65, 0, 1); this.cut = 0; const x = this.rpm / E.red; if (was - this.rpm > E.red * .02 && x > .45 && !this.sh) { this.sh = 1; this.events.push(['pop', .35]); } if (this.rpm >= was) this.sh = 0; this.hot += (clamp((x - .62) / .38, 0, 1) * (.35 + .65 * this.load) - this.hot) * (1 - Math.exp(-dt * .45)); return this;
  }
}
