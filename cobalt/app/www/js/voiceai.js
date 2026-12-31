// The natural voice: Kokoro (82M, Apache-2.0) running on this device in a worker. On the graphics chip, since the processor alone is too slow. About 160 MB, downloaded once and kept by the browser.
let tts, q = Promise.resolve();
onmessage = ({ data: d }) => { q = q.then(async () => {
  try {
    if (!tts) { const { KokoroTTS } = await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js'), part = {}; tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp16', device: 'webgpu', progress_callback: p => { if (p.total && /onnx$/.test(p.file || '')) { part[p.file] = p.loaded / p.total; postMessage({ progress: part[p.file] }); } } }); await tts.generate('Ready to go.', { voice: 'af_heart' }); postMessage({ ready: 1 }); }
    if (d.text) { const l = d.text.match(/[^.!?]+[.!?]*\s*/g) || [d.text]; for (let i = 0; i < l.length; i++) { const a = await tts.generate(l[i].trim(), { voice: d.voice || 'af_heart', speed: 1.05 }); postMessage({ id: d.id, part: i, last: i === l.length - 1, pcm: a.audio, rate: a.sampling_rate }, [a.audio.buffer]); } }
  } catch (e) { postMessage({ id: d.id, error: e.message || String(e) }); }
}); };
