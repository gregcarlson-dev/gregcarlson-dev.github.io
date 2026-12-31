import { EngineSound } from './dsp.js';
registerProcessor('engine', class extends AudioWorkletProcessor {
  constructor() { super(); this.e = new EngineSound(sampleRate); this.port.onmessage = ({ data: d }) => { const e = this.e; if (d.pack) { e.load_(d.pack); e.turbo = d.turbo; e.trim = d.trim || 1; } if (d.view) e.view = d.view; if (d.rpm != null) { e.tr = d.rpm; e.tl = d.load; e.cut = d.cut; } if (d.on != null) e.on = d.on; if (d.pop) e.pop(d.pop); if (d.crank) e.crank(); }; }
  process(_, [o]) { this.e.process(o[0], o[1] || o[0]); return true; }
});
