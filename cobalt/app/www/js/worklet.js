import { EngineSound } from './dsp.js';
registerProcessor('engine', class extends AudioWorkletProcessor {
  constructor() { super(); this.e = new EngineSound(sampleRate); this.port.onmessage = ({ data: d }) => { if (d.id && d.id !== this.e.id) this.e.set(d.id); if (d.view) this.e.view = d.view; if (d.rpm != null) { this.e.tr = d.rpm; this.e.tl = d.load; } if (d.on != null) this.e.on = d.on; }; this.n = 0; }
  process(_, [o]) { this.e.process(o[0], o[1] || o[0]); return true; }
});
