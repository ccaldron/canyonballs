// Shared helpers, lighting moods and the shader code every material uses.
import * as THREE from 'three';
export { THREE };
// Every material here is hand-written and outputs finished screen colours, so three's own conversions stay off.
THREE.ColorManagement.enabled = false;

export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = a => a[(Math.random() * a.length) | 0];
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Q = () => new THREE.Quaternion();
export const UP = V(0, 1, 0);
export const lin = hex => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(c => (c /= 255) < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/* ------------------------------------------------ light ------------------------------------------------ */
const az = 238 * Math.PI / 180, el = 36 * Math.PI / 180; // must match tools/canyon.c
export const SUN = V(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));

// afternoon -> sunset -> last light -> pirate o'clock
const MOODS = [
  { sun: [2.75, 2.12, 1.42], amb: [1.12, 1.12, 1.18], hA: [.36, .47, .70], hB: [.95, .74, .52], hz: [.88, .76, .62], mid: [.36, .54, .76], zen: [.07, .19, .47], k: 1 / 3700, e: .80 },
  { sun: [2.95, 1.78, .84], amb: [1.10, 1.00, 1.10], hA: [.44, .42, .60], hB: [1.15, .66, .34], hz: [1.08, .68, .40], mid: [.50, .47, .62], zen: [.08, .14, .40], k: 1 / 3300, e: .80 },
  { sun: [2.70, 1.16, .44], amb: [.98, .86, 1.10], hA: [.40, .30, .50], hB: [1.20, .50, .24], hz: [1.18, .52, .27], mid: [.52, .31, .50], zen: [.07, .09, .31], k: 1 / 3000, e: .83 },
  { sun: [1.55, .60, .44], amb: [.80, .76, 1.16], hA: [.20, .19, .37], hB: [.80, .30, .25], hz: [.82, .30, .26], mid: [.21, .15, .34], zen: [.025, .035, .14], k: 1 / 2800, e: .98 },
];
const u3 = () => ({ value: new THREE.Vector3() });
export const U = {
  uSun: { value: SUN }, uSunC: u3(), uAmb: u3(), uHazeA: u3(), uHazeB: u3(), uHz: u3(), uMid: u3(), uZen: u3(),
  uHazeK: { value: 0 }, uExp: { value: 1 }, uTime: { value: 0 }, uReal: { value: 0 }, uFlash: { value: 0 },
  tN: { value: null }, tS: { value: null },
};
export function setMood(m) {
  const i = Math.min(MOODS.length - 2, Math.floor(m)), t = clamp(m - i), a = MOODS[i], b = MOODS[i + 1];
  const mix = (u, k) => u.value.set(...a[k].map((v, j) => lerp(v, b[k][j], t)));
  mix(U.uSunC, 'sun'); mix(U.uAmb, 'amb'); mix(U.uHazeA, 'hA'); mix(U.uHazeB, 'hB'); mix(U.uHz, 'hz'); mix(U.uMid, 'mid'); mix(U.uZen, 'zen');
  U.uHazeK.value = lerp(a.k, b.k, t); U.uExp.value = lerp(a.e, b.e, t);
}
setMood(0);

export const GLSL = /* glsl */`
precision highp float; precision highp sampler3D;
uniform vec3 uSun, uSunC, uAmb, uHazeA, uHazeB; uniform float uHazeK, uExp, uTime, uReal, uFlash;
vec3 haze(vec3 c, vec3 wp) {
  vec3 v = wp - cameraPosition; float d = length(v), s = pow(max(dot(v / d, uSun), 0.), 3.);
  float f = 1. - exp(-d * uHazeK * (1.15 - .4 * smoothstep(-220., 40., wp.y)));
  return mix(c, mix(uHazeA, uHazeB, s) * (1. + uFlash * .8), f * .92);
}
vec3 tone(vec3 c) { c *= uExp * (1. + uFlash * .5); c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(.4545)); }
`;

/* ------------------------------------------------ textures made on load ------------------------------------------------ */
export function makeNoise() { // 64^3 tileable: R soft, G ridged, B cells, A fine grit
  const N = 64, d = new Uint8Array(N * N * N * 4);
  const lat = (p, seed) => { const a = new Float32Array(p * p * p); let s = seed; for (let i = 0; i < a.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 4294967296; } return a; };
  const field = (p, seed) => { // value noise with period p
    const L = lat(p, seed), o = new Float32Array(N * N * N), ix = new Int32Array(N), fx = new Float32Array(N);
    for (let i = 0; i < N; i++) { const t = i * p / N; ix[i] = t | 0; const f = t - ix[i]; fx[i] = f * f * (3 - 2 * f); }
    let k = 0;
    for (let z = 0; z < N; z++) { const z0 = ix[z] * p * p, z1 = ((ix[z] + 1) % p) * p * p, fz = fx[z];
      for (let y = 0; y < N; y++) { const y0 = ix[y] * p, y1 = ((ix[y] + 1) % p) * p, fy = fx[y];
        for (let x = 0; x < N; x++) { const a = ix[x], b = (a + 1) % p, f = fx[x], g = 1 - f;
          const p0 = (L[z0 + y0 + a] * g + L[z0 + y0 + b] * f) * (1 - fy) + (L[z0 + y1 + a] * g + L[z0 + y1 + b] * f) * fy;
          const p1 = (L[z1 + y0 + a] * g + L[z1 + y0 + b] * f) * (1 - fy) + (L[z1 + y1 + a] * g + L[z1 + y1 + b] * f) * fy;
          o[k++] = p0 * (1 - fz) + p1 * fz; } } }
    return o; };
  const f4 = field(4, 11), f8 = field(8, 22), f16 = field(16, 33), f32 = field(32, 44), g8 = field(8, 55), g16 = field(16, 66), h32 = field(32, 77);
  for (let i = 0; i < N * N * N; i++) {
    d[i * 4] = 255 * clamp((f4[i] * .5 + f8[i] * .28 + f16[i] * .15 + f32[i] * .07 - .5) * 1.5 + .5);
    d[i * 4 + 1] = 255 * clamp(1.15 - 1.5 * (Math.abs(g8[i] - .5) * 1.3 + Math.abs(g16[i] - .5) * .8 + Math.abs(h32[i] - .5) * .4));
    d[i * 4 + 2] = 255 * clamp((g8[i] * .55 + f16[i] * .45 - .5) * 1.7 + .5);
    d[i * 4 + 3] = 255 * clamp((f16[i] * .4 + h32[i] * .6 - .5) * 1.6 + .5);
  }
  const t = new THREE.Data3DTexture(d, N, N, N);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// Rock colours by height. Same layers as the real thing, top to bottom: Kaibab, Toroweap, Coconino, Hermit, Supai, Redwall, Muav, Tapeats, Vishnu.
const KC = [[-224, .30, .25, .23], [-200, .31, .25, .25], [-176, .36, .28, .27], [-173, .40, .31, .26], [-171, .53, .37, .25], [-160, .58, .42, .29], [-158, .52, .46, .34], [-146, .53, .46, .34], [-138, .56, .47, .34], [-126, .60, .46, .33],
  [-124, .69, .36, .23], [-104, .75, .39, .24], [-83, .71, .35, .22], [-81, .58, .26, .17], [-73, .73, .42, .28], [-70, .56, .25, .16], [-62, .72, .40, .26], [-58, .55, .24, .15], [-51, .71, .38, .25], [-48, .58, .26, .16], [-41, .66, .32, .21],
  [-38, .54, .22, .15], [-31, .57, .24, .16], [-29, .86, .75, .60], [-9, .88, .79, .65], [-7, .72, .60, .45], [-3.5, .74, .63, .48], [-2.5, .82, .74, .61], [6, .79, .71, .57], [16, .85, .79, .67], [44, .82, .75, .62]];
const KS = [[-224, .56, .47, .36], [-219, .74, .63, .48], [-216.5, .66, .50, .36], [-212, .60, .41, .29], [-200, .57, .38, .27], [-176, .48, .36, .30], [-168, .55, .42, .30], [-160, .50, .44, .32], [-146, .49, .45, .32], [-134, .55, .45, .32], [-124, .63, .42, .29], [-84, .66, .36, .24], [-50, .65, .33, .21], [-34, .60, .29, .19], [-28, .72, .55, .41], [-10, .70, .59, .43], [0, .68, .59, .45], [44, .63, .58, .42]];
export function makeStrata() {
  const W = 1024, d = new Uint8Array(W * 2 * 4); let s = 9; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const ramp = (K, y) => { let i = 0; while (i < K.length - 2 && y > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = clamp((y - a[0]) / (b[0] - a[0])); return [1, 2, 3].map(k => lerp(a[k], b[k], t)); };
  let v = 0, hold = 0;
  for (let i = 0; i < W; i++) {
    const y = -226 + 270 * i / W; if (hold-- <= 0) { hold = 1 + r() * r() * 16; v = (r() - .5) * .26; }
    for (let k = 0; k < 2; k++) { const c = ramp(k ? KS : KC, y), g = 1 + v * (k ? .3 : 1); for (let q = 0; q < 3; q++) d[(k * W + i) * 4 + q] = 255 * clamp(Math.sqrt(Math.max(0, c[q] * g) ** 2.2)); d[(k * W + i) * 4 + 3] = 255; }
  }
  const t = new THREE.DataTexture(d, W, 2, THREE.RGBAFormat); t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/* ------------------------------------------------ geometry kit ------------------------------------------------ */
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = Q(), _p = V(), _s = V(), _n = V();
const cache = new Map();
const geo = (key, f) => { if (!cache.has(key)) cache.set(key, f()); return cache.get(key); };
// Collects simple solids into one mesh. Options: r [x,y,z] rotation, s scale, part = animated part id, tint = takes the instance colour, grp = optional outfit id.
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; this.base = null; }
  add(g, x, y, z, hex, o = {}) {
    const pos = g.attributes.position, nor = g.attributes.normal, idx = g.index, b = this.p.length / 3, c = lin(hex), s = o.s ?? 1, r = o.r || [0, 0, 0];
    _s.set(...(Array.isArray(s) ? s : [s, s, s])); _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(r[0], r[1], r[2], o.order || 'XYZ')), _s); if (this.base) _m.premultiply(this.base);
    const nm = new THREE.Matrix3().getNormalMatrix(_m), shade = o.shade;
    for (let k = 0; k < pos.count; k++) {
      _p.fromBufferAttribute(pos, k).applyMatrix4(_m); _n.fromBufferAttribute(nor, k).applyMatrix3(nm).normalize(); this.p.push(_p.x, _p.y, _p.z); this.n.push(_n.x, _n.y, _n.z);
      const h = shade ? shade(_p, _n) : 1; this.c.push(c[0] * h, c[1] * h, c[2] * h); this.a.push(o.part || 0, o.tint ? 1 : 0, o.grp || 0);
    }
    if (idx) for (let k = 0; k < idx.count; k++) this.i.push(b + idx.getX(k)); else for (let k = 0; k < pos.count; k++) this.i.push(b + k);
    return this;
  }
  box(w, h, d, x, y, z, hex, o = {}) { return this.add(geo('box', () => new THREE.BoxGeometry(1, 1, 1)), x, y, z, hex, { ...o, s: [w, h, d] }); }
  cyl(r0, r1, h, x, y, z, hex, o = {}) { const k = `c${(r0 / (r1 || 1e-3)).toFixed(3)}_${o.seg || 10}_${o.open ? 1 : 0}`; const big = Math.max(r0, r1); return this.add(geo(k + (r0 > r1 ? 'a' : 'b'), () => new THREE.CylinderGeometry(r0 / big, r1 / big, 1, o.seg || 10, 1, !!o.open)), x, y, z, hex, { ...o, s: [big, h, big] }); }
  ball(r, x, y, z, hex, o = {}) { const s = Array.isArray(r) ? r : [r, r, r]; return this.add(geo('s' + (o.seg || 10), () => new THREE.SphereGeometry(1, o.seg || 10, Math.max(5, (o.seg || 10) * .7 | 0))), x, y, z, hex, { ...o, s }); }
  dome(r, x, y, z, hex, o = {}) { const s = Array.isArray(r) ? r : [r, r, r]; return this.add(geo('d' + (o.seg || 10), () => new THREE.SphereGeometry(1, o.seg || 10, 5, 0, Math.PI * 2, 0, Math.PI / 2)), x, y, z, hex, { ...o, s }); }
  tor(R, r, x, y, z, hex, o = {}) { const k = `t${(r / R).toFixed(3)}_${o.seg || 16}_${o.arc || 0}`; return this.add(geo(k, () => new THREE.TorusGeometry(1, r / R, 7, o.seg || 16, o.arc || Math.PI * 2)), x, y, z, hex, { ...o, s: o.s ? o.s.map(v => v * R) : R }); }
  raw(pos, idx, hex, o = {}) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return this.add(f, 0, 0, 0, hex, o); }
  done() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(this.a, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

/* ------------------------------------------------ the one material for solid things ------------------------------------------------ */
const ANIM = {
  none: '',
  // iA = phase, action, spare, light   iB = hat, leg, beard, flash
  // actions: 0 stand+wave 1 row 2 point up 3 cheer 4 climb 5 flail 6 saw 7 swim-ring sit 8 stern stand 9 up a chain 10 chin over the edge 11 saw from below 12 catch ranch
  crew: /* glsl */`
    float ph = iA.x, act = iA.y, t = uTime * 1. + ph * 7.; int prt = int(aP.x + .5); float g = aP.z;
    if ((g > 0.5 && g < 9.5 && abs(g - iB.x) > .5) || (g > 9.5 && g < 19.5 && abs(g - 10. - iB.y) > .5) || (g > 19.5 && abs(g - 20. - iB.z) > .5)) p *= 0.;
    vec3 aL = vec3(0.), aR = vec3(0.); float lL = 0., lR = 0., nod = 0., bob = 0., lean = 0.; vec2 hd = vec2(sin(t * .7 + ph) * .4, 0.);
    if (act < .5) { aR = vec3(-2.4 + sin(t * 5.) * .35, 0., .35); aL = vec3(.2 + sin(t * 2.) * .1, 0., -.35); bob = abs(sin(t * 2.5)) * .05; }
    else if (act < 1.5) { float r = sin(uTime * 3.2 + iA.z * 6.); lean = r * .32; aL = aR = vec3(-1.25 + r * .55, 0., 0.); lL = lR = -1.45; bob = -.42; }
    else if (act < 2.5) { aR = vec3(-2.7 + sin(t * 9.) * .12, 0., .1); aL = vec3(.5, 0., -.9); hd = vec2(sin(t) * .3, .45); }
    else if (act < 3.5) { float r = abs(sin(t * 6.)); aL = vec3(-2.7, 0., -.35 - r * .3); aR = vec3(-2.7, 0., .35 + r * .3); bob = r * .28; hd.y = .3; }
    else if (act < 4.5) { float r = sin(t * 6.5); aL = vec3(-2.5 + r * .55, 0., -.2); aR = vec3(-2.5 - r * .55, 0., .2); lL = -.55 - r * .5; lR = -.55 + r * .5; hd = vec2(sin(t * 1.3) * .2, .55); }
    else if (act < 5.5) { float s = uTime * 17. + ph * 9.; aL = vec3(sin(s) * 1.4 - 1.6, 0., -.9 + cos(s) * .5); aR = vec3(sin(s + 2.) * 1.4 - 1.6, 0., .9 + cos(s + 1.) * .5); lL = sin(s) * .9; lR = -sin(s) * .9; }
    else if (act < 6.5) { float r = sin(t * 14.); aL = vec3(-2.7, 0., -.15); aR = vec3(-1.75 + r * .22, 0., .1); hd = vec2(0., .5); }
    else if (act < 7.5) { aL = vec3(-2.3 + sin(t * 4.) * .4, 0., -.7); aR = vec3(-2.3 - sin(t * 4.) * .4, 0., .7); lL = lR = -1.35; bob = -.55; }
    else if (act < 8.5) { aR = vec3(-1.5 + sin(t * 1.7) * .5, 0., .5); aL = vec3(.4, 0., -.7); hd.y = .15; }
    else if (act < 9.5) { float r = sin(t * 6.5); aL = vec3(-2.75 + r * .42, 0., .32); aR = vec3(-2.75 - r * .42, 0., -.32); lL = -1.0 - r * .4; lR = -1.0 + r * .4; hd = vec2(sin(t * 1.3) * .1, 0.); }
    else if (act < 10.5) { aL = vec3(-1.46, 0., .10); aR = vec3(-1.46 - max(0., sin(t * 9.)) * .10, 0., -.10); lL = -.9 + sin(t * 3.) * .2; lR = -.7 - sin(t * 3.) * .2; hd = vec2(sin(t * 1.9) * .28, .34); }
    else if (act < 11.5) { float r = sin(uTime * 14.); aL = vec3(-2.75, 0., .32); aR = vec3(-2.12 + r * .17, 0., -.06); lL = -1.1; lR = -1.0; hd = vec2(sin(t * 2.) * .06, 0.); }
    else { float r = sin(uTime * 5. + ph * 9.); aL = vec3(-2.85, 0., -.42 - r * .1); aR = vec3(-2.85, 0., .42 + r * .1); lL = .35 + r * .2; lR = .1 - r * .2; hd.y = .75; }
    if (prt == 6) { if ((act > .5 && act < 1.5) || act > 3.5 || abs(iB.z - 3.) < .5) p *= 0.; prt = 3; } if (prt == 7) { if (abs(iB.z - 3.) > .5) p *= 0.; prt = 3; }
    if (prt == 1) { p -= vec3(0., 1.42, 0.); n = p; p = rX(-hd.y) * p; p = rY(hd.x) * p; n = normal; n = rY(hd.x) * (rX(-hd.y) * n); p += vec3(0., 1.42, 0.); }
    if (prt == 2 || prt == 3) { vec3 q = vec3(prt == 2 ? -.25 : .25, 1.3, 0.), a = prt == 2 ? aL : aR; mat3 R = rZ(a.z) * rX(a.x); p = R * (p - q) + q; n = R * n; }
    if (prt == 4 || prt == 5) { vec3 q = vec3(prt == 4 ? -.11 : .11, .72, 0.); mat3 R = rX(prt == 4 ? lL : lR); p = R * (p - q) + q; n = R * n; }
    if (prt < 4) { vec3 q = vec3(0., .75, 0.); mat3 R = rX(lean); p = R * (p - q) + q; n = R * n; }
    p.y += bob; tint = iC; fl = iB.w; shd = iA.w;`,
  // oars and doors on boats: iA = row phase, spare, spare, light   iB = _, _, _, flash
  boat: /* glsl */`
    int prt = int(aP.x + .5); if (prt == 1 || prt == 2) { float s = prt == 1 ? -1. : 1., r = uTime * 3.2 + iA.x * 6.; vec3 q = vec3(s * 1.0, .85, .1); mat3 R = rY(s * sin(r) * .45) * rZ(s * (.12 + cos(r) * .22)); p = R * (p - q) + q; n = R * n; }
    if (prt == 3) { float w = p.y; p.x += sin(uTime * 5. + p.z * 3. + p.y * 1.5) * .06 * abs(p.z); }
    tint = iC; fl = iB.w; shd = iA.w;`,
  // wings: iA = flap phase, flap size, fold, light
  bird: /* glsl */`
    int prt = int(aP.x + .5); if (prt == 5 && iA.z > .5) p *= 0.; float f = sin(uTime * iB.x + iA.x * 6.283) * iA.y + iB.y; if (prt == 1 || prt == 2) { float s = prt == 1 ? -1. : 1.; mat3 R = rZ(s * f); p.x -= s * .12; p = R * p; p.x += s * .12; n = R * n; }
    if (prt == 3 || prt == 4) { float s = prt == 3 ? -1. : 1.; mat3 R = rZ(s * f); vec3 q = vec3(s * .75, 0., 0.); mat3 R2 = rZ(s * f * .7); p = R2 * (p - q) + q; p.x -= s * .12; p = R * p; p.x += s * .12; n = R * R2 * n; }
    tint = iC; fl = iB.w; shd = iA.w;`,
  inst: 'tint = iC; fl = iB.w; shd = iA.w;',
  // a loose board: iA.x = 0..1 how wobbly
  plank: /* glsl */`p.y += sin(uReal * 21. + position.x * 9.) * .012 * iA.x * smoothstep(1.4, -1., p.z); tint = iC; fl = iB.w; shd = iA.w;`,
};
export function solidMat({ anim = 'none', side = THREE.FrontSide, extra = '', uniforms = {}, transparent = false } = {}) {
  const inst = anim !== 'none';
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uShade: { value: 1 }, uGlow: { value: 0 }, ...uniforms }, side, transparent,
    vertexShader: GLSL + /* glsl */`
      attribute vec3 color, aP; ${inst ? 'attribute vec4 iA, iB; attribute vec3 iC;' : ''}
      uniform float uShade; varying vec3 vC, vN, vW; varying vec2 vSF;
      mat3 rX(float a) { float s = sin(a), c = cos(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
      mat3 rY(float a) { float s = sin(a), c = cos(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
      mat3 rZ(float a) { float s = sin(a), c = cos(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
      void main() {
        vec3 p = position, n = normal, tint = vec3(1.); float fl = 0., shd = uShade;
        ${ANIM[anim]}
        mat4 m = modelMatrix; ${inst ? 'm = m * instanceMatrix;' : ''}
        vec4 w = m * vec4(p, 1.); vW = w.xyz; vN = mat3(m) * n; vC = mix(color, color * tint, aP.y); vSF = vec2(shd, fl);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: GLSL + /* glsl */`
      uniform float uGlow; varying vec3 vC, vN, vW; varying vec2 vSF;
      void main() {
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; float nl = max(dot(N, uSun), 0.); vec3 v = normalize(cameraPosition - vW);
        vec3 amb = uAmb * mix(vec3(.36, .22, .15), vec3(.44, .52, .70), N.y * .5 + .5);
        vec3 base = mix(vC, vec3(.95, .90, .74), clamp(-vSF.y, 0., .94));
        vec3 c = base * (uSunC * nl * vSF.x + amb + uSunC * .10 * pow(1. - max(dot(N, v), 0.), 3.) * vSF.x) + vC * uGlow;
        c = mix(c, vec3(3., 2.2, 1.4), clamp(vSF.y, 0., 1.));
        ${extra}
        gl_FragColor = vec4(tone(haze(c, vW)), 1.);
      }`,
  });
}
// A pool of copies of one model. slot = {m: Matrix4, a: Vector4, b: Vector4, c: Vector3}
export class Pool {
  constructor(geometry, material, n) {
    this.mesh = new THREE.InstancedMesh(geometry, material, n); this.mesh.frustumCulled = false; this.n = n; this.k = 0; this.mesh.geometry = geometry;
    const at = (s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.a = at(4); this.b = at(4); this.c = at(3); geometry.setAttribute('iA', this.a); geometry.setAttribute('iB', this.b); geometry.setAttribute('iC', this.c); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0;
  }
  begin() { this.k = 0; }
  put(m, ax = 0, ay = 0, az_ = 0, light = 1, bx = 0, by = 0, bz = 0, flash = 0, r = 1, g = 1, b = 1) {
    const i = this.k; if (i >= this.n) return; this.k++; m.toArray(this.mesh.instanceMatrix.array, i * 16); const A = this.a.array, B = this.b.array, C = this.c.array;
    A[i * 4] = ax; A[i * 4 + 1] = ay; A[i * 4 + 2] = az_; A[i * 4 + 3] = light; B[i * 4] = bx; B[i * 4 + 1] = by; B[i * 4 + 2] = bz; B[i * 4 + 3] = flash; C[i * 3] = r; C[i * 3 + 1] = g; C[i * 3 + 2] = b;
  }
  end() { this.mesh.count = this.k; this.mesh.visible = this.k > 0; if (this.k) { this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; } }
}
