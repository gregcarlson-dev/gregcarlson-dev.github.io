// OBD-II over an ELM327-style adapter. Read-only: it never sends a clear or write command.
// Works the same over Bluetooth Classic, Bluetooth LE, USB, WiFi (through the phone helper) or the built-in simulator.

export const PID = {
  '04': ['load', 1, d => d[0] * 100 / 255], '05': ['coolant', 1, d => d[0] - 40], '06': ['stft', 1, d => (d[0] - 128) * 100 / 128],
  '07': ['ltft', 1, d => (d[0] - 128) * 100 / 128], '0B': ['map', 1, d => d[0]], '0C': ['rpm', 2, d => (d[0] * 256 + d[1]) / 4],
  '0D': ['kph', 1, d => d[0]], '0E': ['timing', 1, d => d[0] / 2 - 64], '0F': ['iat', 1, d => d[0] - 40],
  '10': ['maf', 2, d => (d[0] * 256 + d[1]) / 100], '11': ['throttle', 1, d => d[0] * 100 / 255], '1F': ['runtime', 2, d => d[0] * 256 + d[1]],
  '21': ['milKm', 2, d => d[0] * 256 + d[1]], '2F': ['fuel', 1, d => d[0] * 100 / 255], '31': ['clearedKm', 2, d => d[0] * 256 + d[1]],
  '33': ['baro', 1, d => d[0]], '42': ['volts', 2, d => (d[0] * 256 + d[1]) / 1000], '46': ['ambient', 1, d => d[0] - 40],
  '5C': ['oil', 1, d => d[0] - 40], '5E': ['lph', 2, d => (d[0] * 256 + d[1]) / 20]
};
const FAST = ['0C', '0D', '04', '11'], MED = ['10', '0B', '0E', '06'], SLOW = ['05', '0F', '2F', '42', '07', '46', '5C', '33', '31', '21', '1F'];

const ERR = /NO ?DATA|UNABLE|ERROR|STOPPED|BUFFER|\?|BUS ?BUSY|FB/i;
// Turns raw adapter text into a list of byte arrays, one per message, joining multi-line CAN replies.
export function messages(raw) {
  const lines = raw.replace(/>/g, '').split(/[\r\n]+/).map(s => s.replace(/SEARCHING\.*/i, '').replace(/BUS INIT:?\s*\.*\s*(OK)?/i, '').replace(/\s+/g, '').toUpperCase()).filter(Boolean);
  const out = []; let multi = null, need = 0;
  const flush = () => { if (multi) { out.push(need ? multi.slice(0, need) : multi); multi = null; } };
  for (const l of lines) {
    if (/^[0-9A-F]{3}$/.test(l)) { flush(); multi = []; need = parseInt(l, 16); continue; }
    const m = l.match(/^([0-9A-F]):([0-9A-F]*)$/);
    if (m) { multi ||= []; multi.push(...bytes(m[2])); continue; }
    if (ERR.test(l)) continue;
    if (/^([0-9A-F]{2})+$/.test(l)) { flush(); out.push(bytes(l)); }
  }
  flush(); return out;
}
const bytes = h => (h.match(/../g) || []).map(x => parseInt(x, 16));
export const failed = raw => { const t = raw.replace(/[>\r\n]+/g, ' ').trim(); return !messages(raw).length && ERR.test(t) ? t : ''; };

// One reply can carry several PIDs: 41 0C 1A F8 0D 2D ...
export function decodeLive(raw) {
  const got = {};
  for (const m of messages(raw)) {
    if (m[0] !== 0x41) continue;
    for (let i = 1; i < m.length;) {
      const id = m[i].toString(16).padStart(2, '0').toUpperCase(), p = PID[id];
      if (!p || i + p[1] > m.length - 1) break;
      got[p[0]] = p[2](m.slice(i + 1, i + 1 + p[1])); i += 1 + p[1];
    }
  }
  return got;
}
export function decodeCodes(raw, mode, can) {
  const want = 0x40 + mode, out = new Set();
  for (const m of messages(raw)) {
    if (m[0] !== want) continue;
    const d = m.slice(can ? 2 : 1);
    for (let i = 0; i + 1 < d.length; i += 2) if (d[i] || d[i + 1]) out.add('PCBU'[d[i] >> 6] + ((d[i] >> 4) & 3) + (d[i] & 15).toString(16).toUpperCase() + d[i + 1].toString(16).padStart(2, '0').toUpperCase());
  }
  return [...out];
}
export function decodeReadiness(raw) {
  const m = messages(raw).find(m => m[0] === 0x41 && m[1] === 1); if (!m || m.length < 6) return null;
  const [, , A, B, C, D] = m, diesel = !!(B & 8);
  const list = [['Misfire', B & 1, B & 16], ['Fuel system', B & 2, B & 32], ['Components', B & 4, B & 64]];
  const names = diesel ? ['NMHC catalyst', 'NOx/SCR', '', 'Boost pressure', '', 'Exhaust sensor', 'Particulate filter', 'EGR/VVT'] : ['Catalyst', 'Heated catalyst', 'Evaporative system', 'Secondary air', '', 'Oxygen sensor', 'Oxygen sensor heater', 'EGR/VVT'];
  names.forEach((n, i) => n && list.push([n, C & (1 << i), D & (1 << i)]));
  return { mil: !!(A & 128), count: A & 127, monitors: list.filter(x => x[1]).map(x => ({ name: x[0], ready: !x[2] })) };
}
export function decodeVin(raw) {
  let b = messages(raw).filter(m => m[0] === 0x49 && m[1] === 2).flatMap(m => m.slice(3)).filter(c => c > 32 && c < 127);
  const v = String.fromCharCode(...b).slice(-17); return /^[A-HJ-NPR-Z0-9]{17}$/.test(v) ? v : '';
}
export function decodeSupported(raw, base) {
  const out = []; for (const m of messages(raw)) if (m[0] === 0x41 && m[1] === base) for (let i = 0; i < 32; i++) if (m[2 + (i >> 3)] & (128 >> (i & 7))) out.push((base + i + 1).toString(16).padStart(2, '0').toUpperCase());
  return out;
}

// ---------- fuel use ----------
// Best source first: the car's own fuel rate, then the air-flow sensor, then an air-flow estimate from manifold pressure.
export function fuelGph(s, disp = 2.2) {
  if (s.lph != null) return { gph: s.lph / 3.78541, src: 'car' };
  let maf = s.maf, src = 'air flow';
  if (maf == null && s.map != null && s.rpm) { maf = s.rpm / 120 * disp * .8 * s.map * 28.97 / (8.314 * ((s.iat ?? 30) + 273.15)); src = 'pressure estimate'; }
  return maf == null ? null : { gph: maf * 3600 / 14.7 / 2801, src };
}
// ---------- gear estimate from engine speed vs road speed (195/60R15 tire, about 833 turns per mile) ----------
export const TRANS = { '4A': { name: '4-speed automatic', fd: 3.63, g: [2.96, 1.62, 1, .68] }, '5M': { name: '5-speed manual', fd: 3.84, g: [3.58, 2.02, 1.35, .98, .69] } };
export function gear(rpm, mph, t = '4A') {
  if (!(mph > 4) || !(rpm > 500)) return 0;
  const T = TRANS[t], r = rpm / (mph * 833 / 60) / T.fd; let best = 0, e = 9;
  T.g.forEach((g, i) => { const d = Math.abs(Math.log(r / g)); if (d < e) { e = d; best = i + 1; } });
  return e < .3 ? best : 0;
}

// ---------- transports: each has open(), send(text) -> reply text up to ">", close() ----------
class Stream {
  constructor() { this.buf = ''; this.wait = null; }
  feed(t) { this.buf += t; const i = this.buf.indexOf('>'); if (i >= 0 && this.wait) { const r = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); const w = this.wait; this.wait = null; clearTimeout(w.t); w.ok(r); } }
  send(cmd, ms = 3000) { this.buf = ''; return new Promise((ok, no) => { this.wait = { ok, t: setTimeout(() => { this.wait = null; no(new Error('The adapter stopped answering.')); }, ms) }; Promise.resolve(this.write(cmd + '\r')).catch(e => { clearTimeout(this.wait?.t); this.wait = null; no(e); }); }); }
}
export class SerialLink extends Stream { // Bluetooth Classic (paired) on Android/desktop Chrome, or USB on a computer
  name = 'Bluetooth / USB'; kind = 'serial'; constructor(known) { super(); this.known = known; }
  async open() {
    this.port = this.known ? (await navigator.serial.getPorts())[0] : await navigator.serial.requestPort(); if (!this.port) throw new Error('The adapter isn’t in range.'); if (this.port.readable) await this.port.close().catch(() => {}); await this.port.open({ baudRate: 38400 });
    this.w = this.port.writable.getWriter(); this.r = this.port.readable.getReader(); const d = new TextDecoder();
    (async () => { try { for (;;) { const { value, done } = await this.r.read(); if (done) break; this.feed(d.decode(value, { stream: true })); } } catch {} this.onclose?.(); })();
  }
  write(t) { return this.w.write(new TextEncoder().encode(t)); }
  async close() { try { await this.r.cancel(); this.r.releaseLock(); this.w.releaseLock(); await this.port.close(); } catch {} }
}
const BLE = [[0xfff0, 0xfff1, 0xfff2], [0xffe0, 0xffe1, 0xffe1], [0x18f0, 0x2af0, 0x2af1], ['e7810a71-73ae-499d-8c15-faa9aef0c3f2', 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f', 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f']];
export class BleLink extends Stream { // Bluetooth LE adapters
  name = 'Bluetooth LE'; kind = 'ble'; constructor(known) { super(); this.known = known; }
  async open() {
    if (this.known === true) this.known = (await navigator.bluetooth.getDevices?.() || [])[0]; else if (!this.known) this.known = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BLE.map(b => b[0]) }); this.dev = this.known; if (!this.dev) throw new Error('The adapter isn’t in range.');
    this.dev.addEventListener('gattserverdisconnected', () => this.onclose?.());
    const g = await this.dev.gatt.connect(); let rx;
    for (const [s, n, w] of BLE) try { const sv = await g.getPrimaryService(s); rx = await sv.getCharacteristic(n); this.tx = await sv.getCharacteristic(w); break; } catch { rx = null; }
    if (!rx) { g.disconnect(); throw new Error('That Bluetooth device isn’t an OBD adapter this app knows.'); }
    const d = new TextDecoder(); await rx.startNotifications(); rx.addEventListener('characteristicvaluechanged', e => this.feed(d.decode(e.target.value)));
  }
  async write(t) { const b = new TextEncoder().encode(t); for (let i = 0; i < b.length; i += 20) { const c = b.slice(i, i + 20); if (this.tx.properties.writeWithoutResponse) await this.tx.writeValueWithoutResponse(c); else await this.tx.writeValue(c); } }
  async close() { try { this.dev.gatt.disconnect(); } catch {} }
}
export class WifiLink { // WiFi adapters, bridged by the helper running on the phone
  name = 'WiFi'; kind = 'wifi';
  constructor(api, host = '192.168.0.10', port = 35000) { Object.assign(this, { api, host, port }); }
  open() { return this.api('elm/open', { method: 'POST', body: JSON.stringify({ host: this.host, port: this.port }) }); }
  async send(cmd, ms = 3000) { return (await this.api('elm/send', { method: 'POST', body: JSON.stringify({ cmd, ms }) })).raw; }
  close() { return this.api('elm/close', { method: 'POST', body: '{}' }).catch(() => {}); }
}

// ---------- the engine ----------
export class Obd {
  constructor(link, cb = {}) { this.link = link; this.cb = cb; this.s = {}; this.q = Promise.resolve(); this.run = false; this.hz = 0; }
  cmd(c, ms) { const p = this.q.then(() => this.link.send(c, ms)); this.q = p.catch(() => {}); return p; }
  async connect() {
    const step = t => this.cb.status?.(t);
    step('Opening the adapter'); await this.link.open();
    this.link.onclose = () => { if (this.run) { this.run = false; this.cb.lost?.(); } };
    step('Waking the adapter'); const id = await this.cmd('ATZ', 6000); this.adapter = (id.match(/ELM327[^\r\n]*/i) || ['ELM327-compatible'])[0].trim();
    for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATAT1', 'ATSP0']) await this.cmd(c);
    step('Finding the car'); let r = await this.cmd('0100', 14000);
    if (!messages(r).length) r = await this.cmd('0100', 14000);
    if (!messages(r).length) { await this.link.close(); throw new Error(/UNABLE|NO ?DATA/i.test(r) ? 'The adapter works, but the car didn’t answer. Turn the key to ON and try again.' : 'The adapter answered with something unexpected: ' + r.trim().slice(0, 40)); }
    this.has = new Set(decodeSupported(r, 0));
    if (this.has.has('20')) decodeSupported(await this.cmd('0120'), 0x20).forEach(p => this.has.add(p));
    if (this.has.has('40')) decodeSupported(await this.cmd('0140'), 0x40).forEach(p => this.has.add(p));
    const n = (await this.cmd('ATDPN')).replace(/[^0-9A-C]/gi, '').slice(-1); this.can = /[6-9]/.test(n); this.proto = n;
    this.multi = false;
    if (this.can) { const t = decodeLive(await this.cmd('010C0D')); this.multi = t.rpm != null && t.kph != null; }
    step('Connected'); return this;
  }
  async poll() {
    this.run = true; const f = FAST.filter(p => this.has.has(p)), m = MED.filter(p => this.has.has(p)), s = SLOW.filter(p => this.has.has(p));
    let mi = 0, si = 0, n = 0, t0 = Date.now(), miss = 0, lastV = 0;
    while (this.run) {
      try {
        const extra = [m.length ? m[mi++ % m.length] : null, s.length && n % 3 === 0 ? s[si++ % s.length] : null].filter(Boolean), got = {};
        if (this.multi) Object.assign(got, decodeLive(await this.cmd('01' + [...f, ...extra].slice(0, 6).join(''))));
        else for (const p of ['0C', ...(n % 2 ? ['0D', '04'] : ['11', ...extra])]) if (this.has.has(p)) Object.assign(got, decodeLive(await this.cmd('01' + p)));
        if (!this.has.has('42') && Date.now() - lastV > 5000) { lastV = Date.now(); const v = parseFloat(await this.cmd('ATRV')); if (v > 5) got.volts = v; }
        if (!Object.keys(got).length) { if (++miss > 12) throw new Error('The car stopped answering. Is the key still on?'); } else miss = 0;
        Object.assign(this.s, got); if (this.s.kph != null) this.s.mph = this.s.kph * .621371; n++;
        if (Date.now() - t0 > 2000) { this.hz = n / ((Date.now() - t0) / 1000); n = 0; t0 = Date.now(); }
        this.cb.data?.(this.s);
      } catch (e) { if (this.run) { this.run = false; this.cb.lost?.(e); } }
    }
  }
  async scan() {
    const can = this.can, r = {};
    r.stored = decodeCodes(await this.cmd('03', 6000), 3, can); r.pending = decodeCodes(await this.cmd('07', 6000), 7, can);
    r.permanent = can ? decodeCodes(await this.cmd('0A', 6000), 10, can) : []; r.ready = decodeReadiness(await this.cmd('0101')); r.vin = decodeVin(await this.cmd('0902', 6000)); r.t = Date.now(); return r;
  }
  async close() { this.run = false; await this.q; await this.link.close?.(); }
}
