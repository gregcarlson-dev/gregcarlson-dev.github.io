// Run: node --test cobalt/tests/
import test from 'node:test'; import assert from 'node:assert/strict';
import * as O from '../app/www/js/obd.js'; import { SimLink } from '../app/www/js/sim.js';
const near = (a, b, e = .01) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
test('single reply', () => { const d = O.decodeLive('410C1AF8\r\r>'); near(d.rpm, 1726); });
test('spaces, searching text and echo noise', () => near(O.decodeLive('SEARCHING...\r41 05 7B\r\r').coolant, 83));
test('several readings in one multi-line reply', () => { const d = O.decodeLive('00B\r0:410C1AF80D2D\r1:0466112E0F45AA\r'); near(d.rpm, 1726); near(d.kph, 45); near(d.load, 40); near(d.throttle, 18.04); assert.equal(d.iat, undefined); });
test('several readings, exact length', () => { const d = O.decodeLive('00A\r0:410C0FA00D28\r1:04801133AAAAAA\r'); near(d.rpm, 1000); near(d.kph, 40); near(d.load, 50.2, .1); near(d.throttle, 20); });
test('errors give no data', () => { for (const t of ['NO DATA', 'UNABLE TO CONNECT', '?', 'CAN ERROR']) { assert.deepEqual(O.decodeLive(t), {}); assert.ok(O.failed(t)); } });
test('codes on CAN and older protocols', () => { assert.deepEqual(O.decodeCodes('430201330420', 3, true), ['P0133', 'P0420']); assert.deepEqual(O.decodeCodes('43013300000000', 3, false), ['P0133']); assert.deepEqual(O.decodeCodes('4300', 3, true), []); assert.deepEqual(O.decodeCodes('4301C100', 3, true), ['U0100']); });
test('codes across frames', () => assert.deepEqual(O.decodeCodes('00A\r0:430401330420\r1:04420171AAAAAA', 3, true), ['P0133', 'P0420', 'P0442', 'P0171']));
test('readiness', () => { const r = O.decodeReadiness('410181076504'); assert.equal(r.mil, true); assert.equal(r.count, 1); assert.equal(r.monitors.find(m => m.name === 'Evaporative system').ready, false); assert.equal(r.monitors.find(m => m.name === 'Catalyst').ready, true); });
test('VIN', () => assert.equal(O.decodeVin('014\r0:490201314731\r1:4A433534343452\r2:37323532333637'), '1G1JC5444R7252367'));
test('supported list', () => { const s = O.decodeSupported('4100BE1FA813', 0); assert.ok(s.includes('0C') && s.includes('0D') && s.includes('20')); });
test('fuel use matches the usual MAF formula', () => near(60 * .621371 / O.fuelGph({ maf: 10 }).gph, 7.107 * 60 / 10, .4));
test('gear estimate', () => { const T = O.TRANS['4A']; T.g.forEach((g, i) => assert.equal(O.gear(40 * 833 / 60 * T.fd * g, 40), i + 1)); assert.equal(O.gear(800, 0), 0); });
test('simulator drives through the real engine', async () => {
  const sim = new SimLink(); let n = 0; const o = new O.Obd(sim, { data: () => n++ }); await o.connect(); assert.equal(o.multi, true); assert.equal(o.can, true);
  for (let i = 0; i < 25 * 25; i++) sim.tick(.04);
  o.poll(); await new Promise(r => setTimeout(r, 1500)); const s = { ...o.s }; let r; try { r = await o.scan(); } finally { await o.close(); }
  assert.ok(n > 15, 'updates ' + n); assert.ok(s.rpm > 700 && s.rpm < 6500, 'rpm ' + s.rpm); assert.ok(s.mph > 20 && s.mph < 60, 'mph ' + s.mph); assert.ok(s.maf > 2); assert.ok(s.coolant > 40);
  assert.deepEqual(r.stored, ['P0442']); assert.ok(r.ready.monitors.length > 4);
});
