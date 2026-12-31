// The sense of speed: blur on everything the car drives past, wheels that smear, air rushing by and a camera that widens and shakes. All of it grows with the car's speed.
import * as T from '../vendor/three.min.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const rush = v => ease((v - 4) / 46); // 0 standing still, 1 at about 110 mph
export const SCENERY = 1; // camera layer for everything that isn't the car

const vert = 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
// Every pixel knows how far away it is, so it can be smeared by exactly as much as the car would pass it. The car is drawn afterwards and stays sharp.
const frag = `varying vec2 u; uniform sampler2D pic, deep; uniform mat4 inv, vp; uniform vec3 eye; uniform float go, far;
vec2 path(vec3 p, vec2 at){ vec4 a = vp * vec4(p + vec3(go, 0., 0.), 1.), b = vp * vec4(p - vec3(go, 0., 0.), 1.); if (a.w < .05 || b.w < .05) return vec2(0.); vec2 d = (a.xy / a.w - b.xy / b.w) * .5; return d * min(1., .2 / max(length(d), 1e-5)); }
void main(){ float z = texture2D(deep, u).r; vec4 own = texture2D(pic, u), h = inv * vec4(vec3(u, z) * 2. - 1., 1.); vec3 p = h.xyz / h.w, ray = normalize(p - eye); bool sky = z > .99999; if (sky) { float t = ray.y < -.004 ? -eye.y / ray.y : 999.; if (t < far) { sky = false; p = eye + ray * t; } else p = eye + ray * 24.; }
  vec2 d = path(p, u); if (dot(d, d) < 1e-7) { gl_FragColor = own; return; } float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec4 sum = vec4(0.);
  for (int i = 0; i < 12; i++) { vec2 q = clamp(u + d * ((float(i) + n) / 12. - .5), .001, .999); vec4 c = texture2D(pic, q); if (sky && texture2D(deep, q).r > .99999) c = own; sum += c * c; } gl_FragColor = sqrt(sum / 12.); }`;
let rt, quad, cam, qs; const inv = new T.Matrix4(), vp = new T.Matrix4();
export function blurred(R, scene, camera, x, y, w, h, v) { // draw the scenery into a picture, then smear it onto the screen
  const k = R.getPixelRatio(), W = Math.round(w * k), H = Math.round(h * k);
  if (!rt) { rt = new T.WebGLRenderTarget(W, H, { samples: 2, depthTexture: new T.DepthTexture(W, H) }); rt.isXRRenderTarget = true; rt.texture.colorSpace = 'srgb'; rt.texture.internalFormat = 'RGBA8'; rt.texture.generateMipmaps = false; cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false, blending: 0, toneMapped: false, uniforms: { pic: { value: null }, deep: { value: null }, inv: { value: inv }, vp: { value: vp }, eye: { value: new T.Vector3() }, go: { value: 0 }, far: { value: 60 } } }); const m = new T.Mesh(new T.PlaneGeometry(2, 2), quad); m.frustumCulled = false; qs = new T.Scene(); qs.add(m); }
  if (rt.width !== W || rt.height !== H) rt.setSize(W, H);
  R.setRenderTarget(rt); R.clear(); R.render(scene, camera); R.setRenderTarget(null); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); inv.copy(vp).invert();
  const q = quad.uniforms; q.pic.value = rt.texture; q.deep.value = rt.depthTexture; q.eye.value.copy(camera.position); q.go.value = v / 60 * (.8 + .9 * rush(v)); R.setViewport(x, y, w, h); R.setScissor(x, y, w, h); R.render(qs, cam);
}

// Spokes turn into a smooth disc. The real wheel is photographed face on once, then that picture is spun.
let sc, wc; const spinShader = 'varying vec2 u; uniform sampler2D pic; void main(){ vec2 p = u * 2. - 1.; vec4 s = vec4(0.); for (int i = 0; i < 48; i++) { float a = float(i) * .1308997, c = cos(a), d = sin(a); vec4 t = texture2D(pic, vec2(p.x * c - p.y * d, p.x * d + p.y * c) * .5 + .5); s += t; } s /= 48.; gl_FragColor = vec4(s.a > .001 ? s.rgb / s.a : vec3(0.), dot(p, p) > .98 ? 0. : s.a); }';
export function smear(R, env, wheel, r, side) { // returns a flat disc to lay over the spokes
  const N = 256, a = new T.WebGLRenderTarget(N, N, { samples: 4 }), b = new T.WebGLRenderTarget(N, N); for (const t of [a, b]) { t.isXRRenderTarget = true; t.texture.colorSpace = 'srgb'; t.texture.internalFormat = 'RGBA8'; } sc ||= new T.Scene(); sc.environment = env; wc ||= new T.OrthographicCamera(-1, 1, 1, -1, .01, 4); Object.assign(wc, { left: -r, right: r, top: r, bottom: -r }); wc.position.set(0, 0, side * 2); wc.lookAt(0, 0, 0); wc.updateProjectionMatrix();
  const home = wheel.parent, off = []; sc.add(wheel); wheel.traverse(m => { if (m.isMesh && !m.userData.rim) { off.push([m, m.visible]); m.visible = false; } }); const cc = R.getClearColor(new T.Color()), ca = R.getClearAlpha(); R.setClearColor(0, 0); R.setRenderTarget(a); R.clear(); R.render(sc, wc); off.forEach(([m, o]) => { m.visible = o; }); if (home) home.add(wheel); else sc.remove(wheel);
  const m = new T.ShaderMaterial({ vertexShader: vert, fragmentShader: spinShader, uniforms: { pic: { value: a.texture } }, blending: 0, depthTest: false, depthWrite: false, toneMapped: false }), g = new T.PlaneGeometry(2, 2), p = new T.Mesh(g, m), s = new T.Scene(); p.frustumCulled = false; s.add(p); cam ||= new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); R.setRenderTarget(b); R.clear(); R.render(s, cam); R.setRenderTarget(null); R.setClearColor(cc, ca); a.dispose(); m.dispose(); g.dispose(); return b;
}

// air rushing past
export function makeAir() {
  const n = 46, m = new T.InstancedMesh(new T.BoxGeometry(1, .007, .007), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }), n), o = new T.Object3D(), l = [...Array(n)].map((_, i) => { const a = i * 2.399, r = 1.35 + (i * 37 % 100) / 100 * 1.5; return { x: (i * 61 % 100) / 100 * 16 - 8, y: Math.max(.12, .85 + Math.sin(a) * r * .75), z: Math.cos(a) * r, q: .7 + (i * 17 % 10) / 14 }; }); m.frustumCulled = false; m.renderOrder = 5;
  return { m, tick(dt, v) { const f = rush(v); m.visible = f > .06; if (!m.visible) return; m.material.opacity = .34 * f; l.forEach((p, i) => { p.x -= v * 1.25 * p.q * dt; if (p.x < -8) p.x += 16; o.position.set(p.x, p.y, p.z); o.scale.set((.5 + v * .045) * p.q, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; } };
}
