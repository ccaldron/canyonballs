// Smoke, splashes, tracers, and all in-world lettering.
import { THREE, U, GLSL, V, clamp, rand, SUN } from './core.js';

/* ------------------------------------------------ puffs ------------------------------------------------ */
const CELL = { smoke: 0, drop: 1, chip: 2, spark: 3, ring: 4, flame: 5, feather: 6, foam: 7 };
function puffAtlas() {
  const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter';
  const at = (i, f) => { x.save(); x.beginPath(); x.rect((i % 4) * S, (i >> 2) * S, S, S); x.clip(); x.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); f(); x.restore(); };
  const dot = (px, py, r, a) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.5, `rgba(255,255,255,${a * .45})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
  at(0, () => { let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 26; dot(Math.cos(a) * d, Math.sin(a) * d, 16 + r() * 18, .22); } });
  at(1, () => { dot(0, 0, 46, 1); dot(0, 0, 24, 1); }); at(2, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-50, -7); x.lineTo(48, -15); x.lineTo(40, 12); x.lineTo(-44, 14); x.fill(); });
  at(3, () => { dot(0, 0, 60, .8); dot(0, 0, 18, 1); for (const a of [0, Math.PI / 2]) { x.save(); x.rotate(a); x.scale(1, .06); dot(0, 0, 60, 1); x.restore(); } });
  at(4, () => { x.strokeStyle = '#fff'; for (let i = 0; i < 9; i++) { x.globalAlpha = .16; x.lineWidth = 3 + i * 2.6; x.beginPath(); x.arc(0, 0, 46, 0, 7); x.stroke(); } });
  at(5, () => { let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = r() * 20; dot(Math.cos(a) * d, Math.sin(a) * d, 12 + r() * 26, .35); } dot(0, 0, 30, 1); });
  at(6, () => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, 0, 52, 14, 0, 0, 7); x.fill(); });
  at(7, () => { let s = 31; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 46; dot(Math.cos(a) * d, Math.sin(a) * d, 5 + r() * 9, .8); } });
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return t;
}
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
const iattr = (g, name, n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };

export class Puffs {
  constructor(n = 520) {
    this.n = n; this.list = []; const g = quad(); this.p = iattr(g, 'iP', n, 4); this.c = iattr(g, 'iC', n, 4); this.r = iattr(g, 'iR', n, 4);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, tA: { value: puffAtlas() } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // iP xyz size | iC rgba | iR angle, cell, glow, flat(1 = lies on the water)
      vertexShader: GLSL + /* glsl */`attribute vec4 iP, iC, iR; varying vec2 vU; varying vec4 vC; varying vec3 vW; varying float vG;
        void main() { vec3 f = normalize(cameraPosition - iP.xyz), r = normalize(cross(vec3(0., 1., 0.), f) + vec3(1e-4, 0., 0.)), u = cross(f, r); if (iR.w > .5) { r = vec3(1., 0., 0.); u = vec3(0., 0., 1.); }
          float s = sin(iR.x), c = cos(iR.x); vec2 q = mat2(c, s, -s, c) * position.xy; vec3 w = iP.xyz + (r * q.x + u * q.y) * iP.w; float cell = floor(iR.y + .5);
          vU = (vec2(mod(cell, 4.), floor(cell / 4.)) + vec2(position.x * .5 + .5, .5 - position.y * .5) * .97 + .015) / vec2(4., 2.); vU.y = 1. - vU.y; vC = iC; vW = w; vG = iR.z; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: GLSL + /* glsl */`uniform sampler2D tA; varying vec2 vU; varying vec4 vC; varying vec3 vW; varying float vG;
        void main() { float a = texture2D(tA, vU).r * vC.a; if (a < .004) discard; vec3 lit = vC.rgb * (uSunC * .36 + uAmb * .42); vec3 c = tone(haze(mix(lit, vC.rgb * 3., vG), vW)); gl_FragColor = vec4(c * a, a * (1. - vG * .75)); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60;
  }
  add(cell, pos, vel, o = {}) { // o: size, grow, life, col, a, g(ravity), drag, spin, glow, flat
    if (this.list.length >= this.n) this.list.splice(0, 12); const c = o.col || [.8, .8, .8];
    this.list.push({ k: CELL[cell], x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, s: o.size ?? 1, gr: o.grow ?? 0, t: 0, L: o.life ?? 1, r: c[0], g: c[1], b: c[2], a: o.a ?? 1, gy: o.g ?? 0, dr: o.drag ?? 0, an: o.ang ?? rand(6.28), sp: o.spin ?? rand(-1, 1), gl: o.glow ?? 0, fl: o.flat ? 1 : 0, fin: o.fadeIn ?? 0, w: o.water ?? 0 });
  }
  update(dt) {
    const L = this.list, P = this.p.array, C = this.c.array, R = this.r.array; let k = 0;
    for (let i = 0; i < L.length; i++) { const q = L[i]; q.t += dt; if (q.t >= q.L) continue; const d = Math.exp(-q.dr * dt); q.vx *= d; q.vy = q.vy * d - q.gy * dt; q.vz *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.gr * dt; q.an += q.sp * dt; if (q.w && q.y < q.w && q.vy < 0) continue; L[k] = q; const u = q.t / q.L, a = q.a * (1 - u * u) * (q.fin ? clamp(q.t / q.fin) : 1), o = k * 4; P[o] = q.x; P[o + 1] = q.y; P[o + 2] = q.z; P[o + 3] = q.s; C[o] = q.r; C[o + 1] = q.g; C[o + 2] = q.b; C[o + 3] = a; R[o] = q.an; R[o + 1] = q.k; R[o + 2] = q.gl; R[o + 3] = q.fl; k++; }
    L.length = k; this.mesh.geometry.instanceCount = k; this.mesh.visible = k > 0; this.p.needsUpdate = this.c.needsUpdate = this.r.needsUpdate = true;
  }
}

/* ------------------------------------------------ beams: tracers, ropes, bullet trails ------------------------------------------------ */
export class Beams {
  constructor(n = 64) {
    this.n = n; this.k = 0; const g = quad(); this.a = iattr(g, 'iA', n, 4); this.b = iattr(g, 'iB', n, 4); this.c = iattr(g, 'iC', n, 4);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      vertexShader: GLSL + /* glsl */`attribute vec4 iA, iB, iC; varying vec4 vC; varying vec2 vU; varying vec3 vW; varying float vG; void main() { vec3 a = iA.xyz, b = iB.xyz, d = normalize(b - a + vec3(1e-5)), m = mix(a, b, position.x * .5 + .5), v = cameraPosition - m, s = normalize(cross(d, v)); float w = max(iA.w, length(v) * .00035); m += s * position.y * w; vC = iC; vU = position.xy; vW = m; vG = iB.w; gl_Position = projectionMatrix * viewMatrix * vec4(m, 1.); }`,
      fragmentShader: GLSL + /* glsl */`varying vec4 vC; varying vec2 vU; varying vec3 vW; varying float vG; void main() { float g = abs(vG), a = vC.a * (vG < 0. ? 1. : (1. - vU.y * vU.y) * (vU.x * .5 + .5)); vec3 c = tone(haze(vC.rgb * (g > .5 ? vec3(1.) : (uSunC * .3 + uAmb * .4)), vW)); gl_FragColor = vec4(c * a, a * (g > .5 ? .3 : 1.)); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 58;
  }
  begin() { this.k = 0; }
  // kind: 1 = glowing with a fading tail, 0 = smoky tail, -.2 = solid rope
  put(a, b, w, r, g, bl, al, kind = 0) { const k = this.k; if (k >= this.n) return; this.k++; this.a.array.set([a.x, a.y, a.z, w], k * 4); this.b.array.set([b.x, b.y, b.z, kind], k * 4); this.c.array.set([r, g, bl, al], k * 4); }
  end() { this.mesh.geometry.instanceCount = this.k; this.mesh.visible = this.k > 0; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; }
}

/* ------------------------------------------------ lettering ------------------------------------------------ */
let font = null, fontTex = null;
export function setFont(json, img) { font = json; fontTex = new THREE.Texture(img); fontTex.minFilter = THREE.LinearMipmapLinearFilter; fontTex.magFilter = THREE.LinearFilter; fontTex.generateMipmaps = true; fontTex.flipY = false; fontTex.needsUpdate = true; }
export function layout(str, { f = 0, width = Infinity, align = .5, lead = 1.12 } = {}) { // glyph boxes in em units, block centred on y = 0
  const M = font.fonts[f], lines = []; let bad = M['?'];
  for (const para of String(str).split('\n')) { let line = [], w = 0, word = [], ww = 0; const flush = () => { if (w + ww > width && line.length) { lines.push([line, w]); line = []; w = 0; while (word.length && word[0][0] === ' ') { ww -= M[' '].a; word.shift(); } } for (const q of word) { line.push([q[0], w]); w += (M[q[0]] || bad).a; } word = []; ww = 0; };
    for (const ch of para) { if (ch === ' ') { flush(); } word.push([ch]); ww += (M[ch] || bad).a; } flush(); lines.push([line, w]); }
  const out = [], H = lines.length * lead; let W = 0; lines.forEach(([l, w], i) => { W = Math.max(W, w); const y = H / 2 - (i + .5) * lead - .34; for (const [ch, x] of l) { const m = M[ch] || bad; if (ch !== ' ') out.push(m, x - w * align + m.x, y + m.y); } });
  return { g: out, w: W, h: H, f };
}
const SOLID = '\u2588';
export class Letters { // one draw call for lots of text; also draws flat rectangles
  constructor(n, { depth = true, order = 55, fog = true, clip = false } = {}) { // clip: coordinates are already screen space, -1..1
    this.n = n; this.k = 0; const g = quad(); this.a = iattr(g, 'iO', n, 4); this.x = iattr(g, 'iX', n, 4); this.y = iattr(g, 'iY', n, 4); this.u = iattr(g, 'iU', n, 4); this.c = iattr(g, 'iC', n, 4);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, tF: { value: null }, uFog: { value: fog ? 1 : 0 } }, transparent: true, depthWrite: false, depthTest: depth, side: THREE.DoubleSide, polygonOffset: depth, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      // iO origin + font, iX x-axis (per em, scaled) + outline, iY y-axis + weight, iU atlas rect
      vertexShader: GLSL + /* glsl */`attribute vec4 iO, iX, iY, iU, iC; varying vec2 vU; varying vec4 vC; varying vec3 vP, vW; void main() { vec2 q = position.xy * .5 + .5; vec3 w = iO.xyz + iX.xyz * q.x + iY.xyz * q.y; vU = vec2(mix(iU.x, iU.z, q.x), mix(iU.w, iU.y, q.y)); vC = iC; vP = vec3(iO.w, iX.w, iY.w); vW = w; gl_Position = ${clip ? 'vec4(w.xy, -.99, 1.)' : 'projectionMatrix * viewMatrix * vec4(w, 1.)'}; }`,
      fragmentShader: GLSL + /* glsl */`uniform sampler2D tF; uniform float uFog; varying vec2 vU; varying vec4 vC; varying vec3 vP, vW; void main() { vec4 t = texture2D(tF, vU); float d = vP.x > 1.5 ? 1. : (vP.x > .5 ? t.g : t.r), aa = max(fwidth(d) * .75, .003), e = .5 - vP.z, a = smoothstep(e - aa, e + aa, d), o = vP.y > 0. ? smoothstep(e - vP.y - aa, e - vP.y + aa, d) : a; vec3 c = vC.rgb * a; if (uFog > .5) { vec3 h = haze(vec3(0.), vW); float f = clamp(length(h) * .35, 0., .6); c = mix(c, vec3(.52, .50, .58) * a, f); } o *= vC.a; if (o < .01) discard; gl_FragColor = vec4(c / max(o / vC.a, 1e-3), o); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this._x = V(); this._y = V(); this._o = V(); this._z = V();
  }
  begin() { this.k = 0; if (!this.mesh.material.uniforms.tF.value) this.mesh.material.uniforms.tF.value = fontTex; }
  end() { this.mesh.geometry.instanceCount = this.k; this.mesh.visible = this.k > 0; for (const a of [this.a, this.x, this.y, this.u, this.c]) a.needsUpdate = true; }
  // L from layout(); m = Matrix4 whose x/y axes carry the text plane; s = em size
  text(L, m, s, col = [1, 1, 1], alpha = 1, outline = 0, weight = 0, ox = 0, oy = 0) {
    const e = m.elements, X = this._x.set(e[0], e[1], e[2]), Y = this._y.set(e[4], e[5], e[6]), G = L.g, W = font.W, H = font.H, { array: A } = this.a, BX = this.x.array, BY = this.y.array, BU = this.u.array, C = this.c.array;
    for (let i = 0; i < G.length; i += 3) { const k = this.k; if (k >= this.n) return; this.k++; const g = G[i], x = G[i + 1] * s + ox, y = G[i + 2] * s + oy, o = k * 4, w = g.w * s, h = g.h * s;
      A[o] = e[12] + X.x * x + Y.x * y; A[o + 1] = e[13] + X.y * x + Y.y * y; A[o + 2] = e[14] + X.z * x + Y.z * y; A[o + 3] = L.f; BX[o] = X.x * w; BX[o + 1] = X.y * w; BX[o + 2] = X.z * w; BX[o + 3] = outline; BY[o] = Y.x * h; BY[o + 1] = Y.y * h; BY[o + 2] = Y.z * h; BY[o + 3] = weight;
      BU[o] = g.u / W; BU[o + 1] = g.v / H; BU[o + 2] = (g.u + g.p) / W; BU[o + 3] = (g.v + g.q) / H; C[o] = col[0]; C[o + 1] = col[1]; C[o + 2] = col[2]; C[o + 3] = alpha; }
  }
  rect(m, x, y, w, h, col = [0, 0, 0], alpha = 1, rot = 0) { // centred at x, y in the plane of m
    const k = this.k; if (k >= this.n) return; this.k++; const e = m.elements, o = k * 4, c = Math.cos(rot), s = Math.sin(rot), ux = c * w, uy = s * w, vx = -s * h, vy = c * h, x0 = x - (ux + vx) / 2, y0 = y - (uy + vy) / 2, A = this.a.array, BX = this.x.array, BY = this.y.array;
    for (let i = 0; i < 3; i++) { A[o + i] = e[12 + i] + e[i] * x0 + e[4 + i] * y0; BX[o + i] = e[i] * ux + e[4 + i] * uy; BY[o + i] = e[i] * vx + e[4 + i] * vy; } A[o + 3] = 2; BX[o + 3] = 0; BY[o + 3] = 0; this.u.array.set([0, 0, 1, 1], o); this.c.array.set([col[0], col[1], col[2], alpha], o);
  }
}

/* ------------------------------------------------ canned effects ------------------------------------------------ */
export function makeEffects(P) {
  const v = V(), p = V(), wind = { x: 0 }, R = (a) => rand(-a, a);
  return {
    wind,
    muzzle(pos, dir) { for (let i = 0; i < 5; i++) P.add('smoke', p.copy(pos).addScaledVector(dir, .1 + i * .10), v.copy(dir).multiplyScalar(3.2 - i * .3).add({ x: R(.3), y: .25 + R(.2), z: R(.3) }), { size: .05 + i * .02, grow: .55, life: rand(.5, .9), col: [.75, .73, .70], a: .30, drag: 3 }); P.add('flame', p.copy(pos).addScaledVector(dir, .1), v.copy(dir).multiplyScalar(2), { size: .13, grow: 1.2, life: .06, col: [1, .62, .22], glow: 1, a: 1 }); P.add('spark', p, v.set(0, 0, 0), { size: .24, life: .05, col: [1, .8, .45], glow: 1, spin: 0 }); },
    dust(pos, s = 1, c = [.62, .42, .28]) { for (let i = 0; i < 7; i++) P.add('smoke', p.copy(pos), v.set(R(2.2) * s, rand(1.4, 5) * s, R(2.2) * s), { size: rand(.35, .7) * s, grow: 2.2 * s, life: rand(.8, 1.7), col: c, a: .55, drag: 1.7, g: .6 }); for (let i = 0; i < 5; i++) P.add('chip', p, v.set(R(4) * s, rand(3, 9) * s, R(4) * s), { size: rand(.08, .2) * s, life: rand(.6, 1.2), col: [c[0] * .7, c[1] * .7, c[2] * .7], g: 12, spin: R(14) }); },
    splash(pos, s = 1) { const y = -219.6; for (let i = 0; i < 12 * Math.min(1.6, s); i++) { const a = rand(6.28), r = rand(.5, 2.6) * s; P.add('drop', p.set(pos.x + Math.cos(a) * .3 * s, y, pos.z + Math.sin(a) * .3 * s), v.set(Math.cos(a) * r, rand(3.5, 9.5) * Math.sqrt(s), Math.sin(a) * r), { size: rand(.10, .26) * Math.sqrt(s), life: 1.6, col: [.92, .96, .95], a: .9, g: 13, water: y }); } for (let i = 0; i < 4; i++) P.add('foam', p.set(pos.x + R(.4) * s, y + .7 * s, pos.z + R(.4) * s), v.set(R(.6) * s, rand(2, 5) * Math.sqrt(s), R(.6) * s), { size: .7 * s, grow: 1.6 * s, life: rand(.5, .9), col: [.95, .97, .95], a: .7, g: 9 }); P.add('ring', p.set(pos.x, y + .1, pos.z), v.set(0, 0, 0), { size: .6 * s, grow: 4.5 * s, life: 1.4, col: [.95, .97, .95], a: .7, flat: true, spin: 0 }); },
    boom(pos, s = 1) {
      P.add('spark', p.copy(pos), v.set(0, 0, 0), { size: 9 * s, life: .12, col: [1, .85, .5], glow: 1, spin: 0 }); P.add('ring', p, v, { size: 1.5 * s, grow: 34 * s, life: .35, col: [1, .8, .5], glow: .7, a: .7, spin: 0 });
      for (let i = 0; i < 13; i++) { const a = rand(6.28), e = rand(-.2, 1.2), q = rand(3, 10) * s; P.add('flame', p.copy(pos), v.set(Math.cos(a) * Math.cos(e) * q, Math.sin(e) * q + 3, Math.sin(a) * Math.cos(e) * q), { size: rand(.9, 1.9) * s, grow: 3 * s, life: rand(.25, .6), col: [1, rand(.4, .65), .14], glow: 1, a: .95, drag: 2.6 }); }
      for (let i = 0; i < 12; i++) { const a = rand(6.28), q = rand(1, 5) * s; P.add('smoke', p.copy(pos), v.set(Math.cos(a) * q, rand(3, 9) * s, Math.sin(a) * q), { size: rand(1.2, 2.2) * s, grow: 2.6 * s, life: rand(1.4, 3), col: [.17, .15, .15], a: .7, drag: 1.1, g: -.8, fadeIn: .1 }); }
      for (let i = 0; i < 12; i++) P.add('chip', p.copy(pos), v.set(R(15) * s, rand(6, 20) * s, R(15) * s), { size: rand(.25, .7) * s, life: rand(1.2, 2.4), col: [.42, .26, .15], g: 13, spin: R(16), water: -219.6 });
      for (let i = 0; i < 9; i++) P.add('spark', p.copy(pos), v.set(R(18) * s, rand(4, 20) * s, R(18) * s), { size: rand(.2, .45) * s, life: rand(.5, 1.1), col: [1, .7, .25], glow: 1, g: 13 });
    },
    puff(pos, dir, s = 1) { for (let i = 0; i < 9; i++) P.add('smoke', p.copy(pos), v.copy(dir).multiplyScalar(rand(2, 11) * s).add({ x: R(1.4), y: R(1.4), z: R(1.4) }), { size: rand(.5, .9) * s, grow: 1.9 * s, life: rand(1, 2.2), col: [.82, .80, .76], a: .6, drag: 2 }); P.add('flame', p, v.copy(dir).multiplyScalar(6), { size: 1.3 * s, grow: 4, life: .12, col: [1, .6, .2], glow: 1 }); },
    feathers(pos, cols) { for (let i = 0; i < 18; i++) P.add('feather', p.copy(pos), v.set(R(5), rand(-1, 6), R(5)), { size: rand(.08, .20), life: rand(1.2, 2.6), col: cols[i % cols.length], g: 1.5, drag: 1.9, spin: R(6) }); },
    splinters(pos) { for (let i = 0; i < 26; i++) P.add('chip', p.copy(pos).add({ x: R(.2), y: 0, z: R(.6) }), v.set(R(2.6), rand(.6, 4.6), R(2.6)), { size: rand(.012, .055), life: rand(.7, 1.5), col: [.80, .58, .34], g: 9, spin: R(20) }); for (let i = 0; i < 6; i++) P.add('smoke', p.copy(pos).add({ x: R(.3), y: 0, z: R(.6) }), v.set(R(.8), rand(.2, 1.2), R(.8)), { size: .14, grow: .5, life: rand(.6, 1.1), col: [.7, .58, .45], a: .35, drag: 2 }); },
    trail(pos, s = 1, c = [.55, .53, .52]) { P.add('smoke', p.copy(pos), v.set(R(.3), R(.3) + .3, R(.3)), { size: .32 * s, grow: .8 * s, life: rand(.7, 1.2), col: c, a: .42 }); },
    spark(pos, s = 1) { P.add('spark', p.copy(pos), v.set(R(1), rand(.4, 1.6), R(1)), { size: rand(.15, .4) * s, life: rand(.1, .25), col: [1, .75, .3], glow: 1, g: 4 }); },
    ranch(pos, s = 1) { for (let i = 0; i < 46; i++) { const a = rand(6.28), e = rand(-.5, 1.4), q = rand(2, 17) * s; P.add('drop', p.copy(pos), v.set(Math.cos(a) * Math.cos(e) * q, Math.sin(e) * q, Math.sin(a) * Math.cos(e) * q), { size: rand(.12, .55) * s, life: rand(1, 2.4), col: [1.5, 1.45, 1.25], a: 1, g: 9 }); } for (let i = 0; i < 9; i++) P.add('foam', p.copy(pos), v.set(R(4), R(4), R(4)), { size: 1.2 * s, grow: 3 * s, life: .8, col: [1.5, 1.45, 1.3], a: .9 }); for (let i = 0; i < 12; i++) P.add('chip', p, v.set(R(9), rand(1, 11), R(9)), { size: rand(.06, .16) * s, life: 2, col: [.25, .5, .18], g: 9, spin: R(9) }); },
    confetti(pos, n = 40, s = 1) { const C = [[1.6, .3, .25], [.3, .8, 1.6], [1.7, 1.3, .2], [.4, 1.4, .5], [1.6, .5, 1.2]]; for (let i = 0; i < n; i++) P.add('chip', p.copy(pos), v.set(R(6) * s, rand(1, 8) * s, R(6) * s), { size: rand(.05, .12) * s, life: rand(1.6, 3.2), col: C[i % 5], g: 2.6, drag: 1.4, spin: R(14) }); },
    wake(pos, s = 1, a = .5) { P.add('foam', p.set(pos.x + R(.4) * s, -219.55, pos.z + R(.4) * s), v.set(0, 0, 0), { size: rand(.8, 1.3) * s, grow: 1.1 * s, life: rand(1.2, 2), col: [.9, .94, .92], a, flat: true, spin: 0 }); },
    bubbles(pos, s = 1) { P.add('foam', p.set(pos.x + R(1.6) * s, -219.5, pos.z + R(2.4) * s), v.set(0, rand(.2, .8), 0), { size: rand(.4, .9) * s, grow: .8, life: rand(.6, 1.2), col: [.95, .98, .96], a: .7 }); },
  };
}
