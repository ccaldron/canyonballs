// The canyon: terrain, river, sky, plants, the platform you stand on, and Phantom Ranch.
import { THREE, U, GLSL, V, clamp, lerp, smooth, rand, Kit, Pool, solidMat, makeNoise, makeStrata, SUN } from './core.js';

export const WATER = -219.7;
export const PLANK_W = 0.365, FRONT = -0.66;
export const world = { group: new THREE.Group(), river: null, L: 0, dock: 0 };

/* ------------------------------------------------ data ------------------------------------------------ */
export async function unpack(json) {
  const s = atob(json.deflate), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
}
let hit, wall; // collision heights and the cliff under the platform
export function groundY(x, z) {
  const u = clamp((x + 950) / 5, 0, 379.999), v = clamp((z + 1400) / 5, 0, 291.999), i = u | 0, j = v | 0, f = u - i, g = v - j, o = j * 381 + i;
  return (hit[o] * (1 - f) + hit[o + 1] * f) * (1 - g) + (hit[o + 381] * (1 - f) + hit[o + 382] * f) * g;
}
export const inBounds = (x, z) => x > -945 && x < 945 && z > -1395 && z < 58;
export function wallZ(x, y) { // where the cliff face is, straight below the platform
  const u = clamp(x + 15, 0, 29.999), v = clamp((-0.3 - y) / 2, 0, 79.999), i = u | 0, j = v | 0, f = u - i, g = v - j, w = (a, b) => wall[a * 81 + b];
  return lerp(lerp(w(i, j), w(i, j + 1), g), lerp(w(i + 1, j), w(i + 1, j + 1), g), f);
}
const R = { n: 0, s0: 0, x: null, z: null, s: null, sun: null };
const _r = { x: 0, z: 0, tx: 0, tz: 0, light: 1 };
export function riverAt(s, out = _r) { // s = metres downstream from where boats appear
  const t = clamp((s + R.off) / R.step, 1, R.n - 3), i = t | 0, f = t - i;
  out.x = lerp(R.x[i], R.x[i + 1], f); out.z = lerp(R.z[i], R.z[i + 1], f);
  let tx = lerp(R.x[i + 1] - R.x[i - 1], R.x[i + 2] - R.x[i], f), tz = lerp(R.z[i + 1] - R.z[i - 1], R.z[i + 2] - R.z[i], f); const l = Math.hypot(tx, tz) || 1;
  out.tx = tx / l; out.tz = tz / l; out.light = clamp(lerp(R.sun[i], R.sun[i + 1], f) / SUN.y); return out;
}
const RAPIDS = [[235, 70], [640, 60], [1010, 60]];
export const rapid = s => { let v = 0; for (const [c, w] of RAPIDS) v += Math.exp(-(((s - c) / w) ** 2)); return clamp(v); };

/* ------------------------------------------------ terrain ------------------------------------------------ */
const rockMat = () => new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: GLSL + /* glsl */`attribute vec4 aL; attribute float aU; varying vec3 vW; varying vec4 vL; varying float vU;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vL = aL * aL; vU = aU; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: GLSL + /* glsl */`uniform sampler3D tN; uniform sampler2D tS; varying vec3 vW; varying vec4 vL; varying float vU;
    void main() {
      vec3 p = vW; vec4 n1 = texture(tN, p * .0105), n2 = texture(tN, p * vec3(.083, .06, .083)), n4 = texture(tN, p * vec3(.43, .33, .43) + n1.rgb * .2);
      float y = p.y + (n1.r - .5) * 6. + (n2.r - .5) * 1.5, cy = (y + 226.) / 270.;
      vec3 cliff = texture2D(tS, vec2(cy, .25)).rgb, soil = texture2D(tS, vec2(cy, .75)).rgb; cliff *= cliff; soil *= soil;
      float up = smoothstep(.50, .84, vU + (n2.g - .5) * .20 + (n4.r - .5) * .10);
      float streak = texture(tN, p * vec3(.19, .011, .19)).b, cav = (n2.g - .5) * .85 + (n4.g - .5) * .75;
      cliff *= (.66 + .68 * streak) * (1. + cav * .75); soil *= 1. + cav * .42 + (n1.b - .5) * .35;
      float nd = exp(-length(p - cameraPosition) / 34.); if (nd > .02) { vec4 n5 = texture(tN, p * 1.55 + n4.rgb * .22), n6 = texture(tN, p * 5.3 + .3); float fine = ((n5.g - .5) * 1.1 + (n6.g - .5) * .55) * nd; cliff *= 1. + fine + (n5.r - .5) * .5 * nd; soil *= 1. + fine * .8 + (n6.a - .5) * .35 * nd; cav += fine * .5; }
      float low = smoothstep(-196., -212., p.y), veg = smoothstep(.56, .74, n4.a + (n1.b - .5) * .45) * up * (.40 + .35 * low); veg *= 1. - smoothstep(-217.5, -219.2, p.y);
      soil = mix(soil, vec3(.085, .105, .05), veg * .62);
      vec3 alb = mix(cliff, soil, up); alb *= 1. - .55 * smoothstep(-218.9, -219.9, p.y); // wet sand
      vec3 L = uSunC * vL.x * (1. + cav * .55) + uAmb * vL.yzw * 1.75;
      vec3 c = alb * L * (1. + uFlash * 1.2);
      gl_FragColor = vec4(tone(haze(c, p)), 1.);
    }`,
});

export function buildWorld(buf, skyImg) {
  U.tN.value = makeNoise(); U.tS.value = makeStrata();
  const dv = new DataView(buf), by = new Uint8Array(buf); let o = 0; const u16 = () => (o += 2, dv.getUint16(o - 2, true)), u32 = () => (o += 4, dv.getUint32(o - 4, true)), f32 = () => (o += 4, dv.getFloat32(o - 4, true));
  const d16 = n => { const a = new Uint16Array(n); let p = 0; for (let i = 0; i < n; i++) { const z = by[o + i] | (by[o + n + i] << 8); p = (p + ((z >>> 1) ^ -(z & 1))) & 65535; a[i] = p; } o += n * 2; return a; };
  const d8 = n => { const a = new Uint8Array(n); let p = 0; for (let i = 0; i < n; i++) a[i] = p = (p + by[o + i]) & 255; o += n; return a; };
  if (u32() !== 0x31594e43) throw new Error('canyon data is damaged');
  const NR = u16(), NT = u16(), ring = new Float32Array(NR); for (let i = 0; i < NR; i++) ring[i] = f32();
  const mat = rockMat(), nc = u32(), H = h => h / 65535 * 270 - 226; let tris = 0;
  for (let c = 0; c < nc; c++) {
    const nv = u32(), ni = u32(), A = d16(nv), B = d16(nv), Y = d16(nv), S = d8(nv), r = d8(nv), g = d8(nv), b = d8(nv), up = d8(nv), I = d16(ni);
    const P = new Float32Array(nv * 3), L = new Uint8Array(nv * 4);
    for (let i = 0; i < nv; i++) { const a = B[i] * 2 * Math.PI / NT, q = ring[A[i]]; P[i * 3] = Math.sin(a) * q; P[i * 3 + 1] = H(Y[i]); P[i * 3 + 2] = 2 - Math.cos(a) * q; L[i * 4] = S[i]; L[i * 4 + 1] = r[i]; L[i * 4 + 2] = g[i]; L[i * 4 + 3] = b[i]; }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(P, 3)); ge.setAttribute('aL', new THREE.BufferAttribute(L, 4, true)); ge.setAttribute('aU', new THREE.BufferAttribute(up, 1, true)); ge.setIndex(new THREE.BufferAttribute(I, 1)); ge.computeBoundingSphere();
    const m = new THREE.Mesh(ge, mat); m.matrixAutoUpdate = false; world.group.add(m); tris += ni / 3;
  }
  world.tris = tris;
  // river
  const n = u32(), s0 = u32(), s1 = u32(); R.n = n; R.x = new Float32Array(n); R.z = new Float32Array(n); R.s = new Float32Array(n); R.sun = new Float32Array(n); const am = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { R.x[i] = f32(); R.z[i] = f32(); R.s[i] = f32(); R.sun[i] = f32(); am[i * 3] = f32(); am[i * 3 + 1] = f32(); am[i * 3 + 2] = f32(); }
  R.step = (R.s[n - 1] - R.s[0]) / (n - 1); R.off = R.s[s0]; world.L = R.s[s1] - R.s[s0];
  // resample evenly so riverAt() is a plain lookup
  { const X = new Float32Array(n), Z = new Float32Array(n), S = new Float32Array(n); let j = 0; for (let i = 0; i < n; i++) { const t = i * R.step; while (j < n - 2 && R.s[j + 1] < t) j++; const f = clamp((t - R.s[j]) / (R.s[j + 1] - R.s[j])); X[i] = lerp(R.x[j], R.x[j + 1], f); Z[i] = lerp(R.z[j], R.z[j + 1], f); S[i] = lerp(R.sun[j], R.sun[j + 1], f); } R.x = X; R.z = Z; R.sun = S; }
  buildRiver(am);
  hit = new Float32Array(381 * 293); { const a = d16(381 * 293); for (let i = 0; i < a.length; i++) hit[i] = H(a[i]); }
  wall = new Float32Array(31 * 81); { const a = d16(31 * 81); for (let i = 0; i < a.length; i++) wall[i] = a[i] / 65535 * 150 - 145; }
  const np = u32(), px = d16(np), py = d16(np), pz = d16(np), ps = d16(np), pk = d8(np), pl = d8(np); buildPlants(np, i => [px[i] / 65535 * 7000 - 3500, H(py[i]), pz[i] / 65535 * 7000 - 3500, ps[i] / 4096, pk[i], (pl[i] / 255) ** 2]);
  buildSky(skyImg); buildRanch(); buildRocks(); buildRim();
  return world;
}

function buildRiver(am) {
  const C = 9, a = Math.max(1, Math.floor((-700 + R.off) / R.step)), b = Math.min(R.n - 2, Math.floor((world.L + 900 + R.off) / R.step)), P = [], Uv = [], Am = [], Sn = [], I = [];
  for (let i = a; i <= b; i++) { let tx = R.x[i + 1] - R.x[i - 1], tz = R.z[i + 1] - R.z[i - 1]; const l = Math.hypot(tx, tz); tx /= l; tz /= l; for (let k = 0; k < C; k++) { const q = (k / (C - 1) * 2 - 1); P.push(R.x[i] - tz * q * 25, WATER, R.z[i] + tx * q * 25); Uv.push(q, i * R.step - R.off); Am.push(am[i * 3], am[i * 3 + 1], am[i * 3 + 2]); Sn.push(R.sun[i]); } }
  for (let i = 0; i < b - a; i++) for (let k = 0; k < C - 1; k++) { const q = i * C + k; I.push(q, q + 1, q + C, q + 1, q + C + 1, q + C); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(Uv, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(Am, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(Sn, 1)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: GLSL + /* glsl */`attribute vec2 aR; attribute vec3 aM; attribute float aS; varying vec3 vW, vA; varying vec2 vR; varying float vS; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vR = aR; vA = aM; vS = aS; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: GLSL + /* glsl */`uniform sampler3D tN; uniform vec3 uMid, uZen, uHz; varying vec3 vW, vA; varying vec2 vR; varying float vS;
      float bump(float s, float c, float w) { s = (s - c) / w; return exp(-s * s); }
      void main() {
        float a = vR.x, s = vR.y, rp = clamp(${RAPIDS.map(([c, w]) => `bump(s, ${c.toFixed(1)}, ${w.toFixed(1)})`).join(' + ')}, 0., 1.);
        vec3 q = vec3(a * 1.6, (s - uTime * 9.) / 16., uTime * .16); vec4 t1 = texture(tN, q * vec3(.6, .5, 1.)), t2 = texture(tN, q * vec3(1.8, 1.25, 1.) + .37);
        vec4 t3 = texture(tN, vec3(a * 9., (s - uTime * 11.) / 6.5, uTime * .35)), t4 = texture(tN, vec3(a * 21., (s - uTime * 11.) / 11., uTime * .5 + .4)); vec2 g = vec2(t1.r - .5 + (t2.b - .5) * .7, t1.b - .5 + (t2.r - .5) * .7) * (.40 + rp * .55) + (vec2(t3.b, t4.b) - .5) * (.22 + rp * .25);
        vec3 N = normalize(vec3(g.x, 1., g.y)), v = normalize(cameraPosition - vW), R = reflect(-v, N); R.y = abs(R.y);
        float F = .03 + .97 * pow(1. - max(dot(N, v), 0.), 5.); vec3 sun = uSunC * vS * 1.5, amb = uAmb * vA;
        vec3 body = mix(vec3(.052, .098, .062), vec3(.20, .165, .095), smoothstep(.55, .95, abs(a)) * .8 + rp * .15);
        vec3 c = body * (sun + amb * 1.5); vec3 sky = mix(mix(uHz, uMid, smoothstep(0., .25, R.y)), uZen, smoothstep(.2, .95, R.y)) * clamp(vA.b * 1.9, .25, 1.);
        c = mix(c, sky, clamp(F * 1.15 + .05, 0., 1.)); c += uSunC * pow(max(dot(R, uSun), 0.), 60.) * vS * 1.6;
        float f = smoothstep(.60, 1.02, t2.g * .24 + t1.g * .16 + t3.g * .30 + t4.g * .26 + rp * .24 - .10 + smoothstep(.80, .95, abs(a)) * .08);
        c = mix(c, vec3(.80, .82, .78) * (sun * .62 + amb), f * (.45 + rp * .30)); c *= 1. + uFlash;
        gl_FragColor = vec4(tone(haze(c, vW)), 1.);
      }` }));
  world.group.add(m);
}

function buildSky(img) {
  const t = new THREE.Texture(img); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, tC: { value: t } },
    vertexShader: GLSL + /* glsl */`varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; gl_Position.z = p.w * .999999; }`,
    fragmentShader: GLSL + /* glsl */`uniform sampler2D tC; uniform vec3 uHz, uMid, uZen; varying vec3 vD;
      void main() {
        vec3 d = normalize(vD); float e = d.y, s = max(dot(d, uSun), 0.);
        vec3 c = mix(uHz, uMid, smoothstep(-.01, .20, e)); c = mix(c, uZen, smoothstep(.12, .85, e));
        c += uSunC * (.10 * pow(s, 7.) + .35 * pow(s, 90.) + 14. * smoothstep(.99950, .99975, s));
        float el = degrees(asin(clamp(e, -1., 1.))), k = (el + 1.) / 64., v = (-.45 + sqrt(max(0., .2025 + 2.2 * k))) / 1.1;
        vec3 m = texture2D(tC, vec2(atan(d.x, -d.z) / 6.28318 + .5, clamp(v, 0., .999))).rgb; float a = m.g * smoothstep(.0, .5, el) * (1. - smoothstep(.93, 1., v));
        vec3 cl = uSunC * m.r * m.r * .62 + (uMid * .42 + uZen * .55 + uHz * .10) * (.35 + m.b * .8); cl = mix(cl, uHz * .95, exp(-el * .22) * .75);
        c = mix(c, cl, a); c += uFlash * vec3(.55, .60, .85) * (.25 + a);
        gl_FragColor = vec4(tone(c), 1.);
      }` }));
  m.frustumCulled = false; m.renderOrder = 40; world.group.add(m);
}

function buildPlants(n, get) {
  const blob = (k, x, y, z, r, hex) => { const g = new THREE.IcosahedronGeometry(1, 0); k.add(g, x, y, z, hex, { s: [r, r * .86, r], tint: true, shade: (p) => .55 + .55 * clamp(p.y) }); };
  const tree = () => { const k = new Kit(); k.cyl(.05, .09, .42, 0, .16, 0, 0x5a4632, { seg: 5 }); blob(k, 0, .52, 0, .42, 0xffffff); blob(k, .20, .36, .12, .30, 0xe8e8e8); return k.done(); };
  const bush = () => { const k = new Kit(); blob(k, 0, .40, 0, .52, 0xffffff); blob(k, .34, .28, .12, .34, 0xe0e0e0); return k.done(); };
  const far = () => { const k = new Kit(); blob(k, 0, .42, 0, .50, 0xffffff); return k.done(); };
  const small = () => { const k = new Kit(); blob(k, 0, .34, 0, .50, 0xffffff); return k.done(); };
  const buckets = new Map(), mk = [tree, bush, small, far, far], col = [[.085, .115, .055], [.17, .235, .075], [.175, .185, .10], [.080, .108, .052], [.165, .228, .075]];
  for (let i = 0; i < n; i++) { const p = get(i), r = Math.hypot(p[0], p[2]); if (p[3] / r < .0032 && Math.random() < .6) continue; if (p[4] === 0 && r < 48) continue; const key = (p[4] === 0 && r > 230 ? 3 : p[4] === 1 && r > 400 ? 4 : p[4]) * 10 + Math.floor((Math.atan2(p[0], -p[2]) + Math.PI) / (Math.PI / 3)); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(p); }
  const mat = solidMat({ anim: 'inst' }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [key, list] of buckets) { const kind = (key / 10) | 0, pool = new Pool(mk[kind](), mat, list.length); pool.begin();
    for (const [x, y, z, s, , l] of list) { m.compose(V(x, y - .05 * s, z), q.setFromEuler(e.set(0, rand(6.28), 0)), V(s * rand(.85, 1.25), s * rand(.8, 1.15), s * rand(.85, 1.25))); const v = rand(.75, 1.25), c = col[kind]; pool.put(m, 0, 0, 0, clamp(l * 1.7), 0, 0, 0, 0, c[0] * v * rand(.9, 1.2), c[1] * v, c[2] * v); }
    pool.end(); pool.mesh.computeBoundingSphere(); pool.mesh.frustumCulled = true; world.group.add(pool.mesh); }
}

/* ------------------------------------------------ Phantom Ranch ------------------------------------------------ */
export const ranch = { pos: V(), dock: V(), barrels: [], yaw: 0 };
function buildRanch() {
  world.dock = world.L - 118;
  const s = world.L - 118, r = { ...riverAt(s) }; let nx = -r.tz, nz = r.tx; if ((r.x + nx) ** 2 + (r.z + nz) ** 2 > r.x ** 2 + r.z ** 2) { nx = -nx; nz = -nz; } // toward the player
  const at = (along, out) => { const x = r.x + r.tx * along + nx * out, z = r.z + r.tz * along + nz * out; return [x, groundY(x, z), z]; }, yaw = Math.atan2(nx, nz);
  const k = new Kit(), cabin = (al, ou, w, turn) => { const [x, y, z] = at(al, ou); k.base = new THREE.Matrix4().makeRotationY(yaw + turn).scale(V(1.35, 1.35, 1.35)).setPosition(x, y - .3, z); k.box(w, 3.4, 6, 0, 1.7, 0, 0x8a5a38); for (let i = 0; i < 5; i++) k.box(w + .12, .1, 6.12, 0, .5 + i * .65, 0, 0x6b4229); k.box(w + 1.4, .28, 4.3, 0, 4.4, 1.75, 0x3f6b4a, { r: [.52, 0, 0] }); k.box(w + 1.4, .28, 4.3, 0, 4.4, -1.75, 0x355c40, { r: [-.52, 0, 0] }); k.box(1.3, 2.3, .15, -w * .22, 1.15, 3.05, 0x3a2417); k.box(1.5, 1.1, .15, w * .24, 1.9, 3.05, 0xffd98a); k.box(.8, 2.6, .8, w * .3, 5.2, -1, 0x7a5a4a); };
  cabin(-19, 50, 9, .1); cabin(4, 58, 11, -.12); cabin(27, 48, 8, -.3);
  { const [x, , z] = at(0, 22); ranch.dock.set(x, WATER + .9, z); k.base = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, WATER + .55, z); for (let i = 0; i < 13; i++) k.box(1.15, .22, 9, -7.5 + i * 1.25, .2, 2, i % 3 ? 0x9c7448 : 0x87633c); for (const i of [-7, -2.3, 2.3, 7]) for (const j of [-2, 5.5]) k.cyl(.22, .26, 4, i, -1, j, 0x5b4128, { seg: 6 });
    k.box(.3, 6.4, .3, -9.6, 2.5, 3.5, 0x5b3b22); k.box(.3, 6.4, .3, 9.6, 2.5, 3.5, 0x5b3b22); k.box(20.4, 2.7, .35, 0, 5.6, 3.5, 0x4a2c18); k.box(20, 2.3, .4, 0, 5.6, 3.55, 0x5d3a20); }
  const m = new THREE.Mesh(k.done(), solidMat()); m.material.uniforms.uShade.value = clamp(r.light + .35); world.group.add(m);
  ranch.pos.set(...at(0, 40)); ranch.yaw = yaw; ranch.sign = new THREE.Matrix4().makeRotationY(yaw).setPosition(ranch.dock.x + Math.sin(yaw) * 3.78, WATER + 6.15, ranch.dock.z + Math.cos(yaw) * 3.78);
  const b = new Kit(); b.cyl(.62, .62, 1.9, 0, .95, 0, 0xf4f1e6, { seg: 12 }); b.cyl(.72, .72, .8, 0, .95, 0, 0xf4f1e6, { seg: 12 }); for (const y of [.28, 1.62]) b.cyl(.70, .70, .13, 0, y, 0, 0x3a6fb0, { seg: 12 }); b.cyl(.73, .73, .5, 0, .95, 0, 0x2f7a4a, { seg: 12 });
  ranch.pool = new Pool(b.done(), solidMat({ anim: 'inst' }), 5); world.group.add(ranch.pool.mesh); ranch.light = clamp(r.light + .35); setRanch(5);
  // cottonwoods
  const t = new Kit(); for (let i = 0; i < 9; i++) { const [x, y, z] = at(-34 + i * 9 + rand(-3, 3), 30 + (i % 3) * 13 + rand(-3, 3)), h = rand(6, 9); t.cyl(.25, .4, h * .6, x, y + h * .3, z, 0x6d5a45, { seg: 5 }); for (let q = 0; q < 3; q++) t.add(new THREE.IcosahedronGeometry(1, 1), x + rand(-1.6, 1.6), y + h * (.62 + q * .14), z + rand(-1.6, 1.6), q ? 0x7d9a34 : 0x5f7c2a, { s: [2.6, 2.1, 2.6], shade: p => .6 + .4 * clamp((p.y - y) / h) }); }
  const tm = new THREE.Mesh(t.done(), solidMat()); tm.material.uniforms.uShade.value = clamp(r.light + .25); world.group.add(tm);
}
export function setRanch(n) { const m = new THREE.Matrix4(), p = ranch.pool; p.begin(); for (let i = 0; i < n; i++) { m.makeRotationY(ranch.yaw).scale(V(1.4, 1.4, 1.4)).setPosition(ranch.dock.x + Math.cos(ranch.yaw) * (-5.6 + i * 2.8) + Math.sin(ranch.yaw) * 1.6, WATER + .85, ranch.dock.z - Math.sin(ranch.yaw) * (-5.6 + i * 2.8) + Math.cos(ranch.yaw) * 1.6); p.put(m, 0, 0, 0, ranch.light); } p.end(); }

/* ------------------------------------------------ two rocks nobody should shoot ------------------------------------------------ */
export const rocks = [];
function buildRocks() {
  for (const s of [330, 865]) {
    const r = { ...riverAt(s) }; let nx = -r.tz, nz = r.tx; if ((r.x + nx) ** 2 + (r.z + nz) ** 2 < r.x ** 2 + r.z ** 2) { nx = -nx; nz = -nz; } // far bank
    let d = 30; while (d < 130 && groundY(r.x + nx * d, r.z + nz * d) < -163) d += 1; d += 3; const x = r.x + nx * d, z = r.z + nz * d, y = groundY(x, z);
    const k = new Kit(), sh = p => .8 + .25 * Math.sin(p.y * 2.3 + Math.sin(p.x)); k.add(new THREE.IcosahedronGeometry(1, 2), 0, 6.2, 0, 0xb5613a, { s: [4.6, 3.6, 4.2], shade: sh }); k.add(new THREE.IcosahedronGeometry(1, 1), .8, 8.6, .4, 0xc47448, { s: [3.1, 2.1, 3], shade: sh });
    const b = new Kit(); b.cyl(1.2, 2.8, 3.4, 0, 1.4, 0, 0x8d4a2d, { seg: 9 }); const sx = 7.5; b.box(.3, 4.6, .3, sx, 2.1, 1.4, 0x6b4a2c); b.box(6.4, 3.4, .25, sx, 5.0, 1.5, 0xf2ead2);
    const yaw = Math.atan2(-x, -z), base = new THREE.Mesh(b.done(), solidMat()), top = new THREE.Mesh(k.done(), solidMat()); base.position.set(x, y - .6, z); base.rotation.y = yaw; top.position.copy(base.position); top.rotation.y = yaw; base.material.uniforms.uShade.value = top.material.uniforms.uShade.value = .9;
    world.group.add(base, top); rocks.push({ s, mesh: top, home: top.position.clone(), yaw, center: V(x, y + 6.4, z), land: V(r.x + nx * 6, WATER, r.z + nz * 6), state: 'idle', t: 0, sign: new THREE.Matrix4().makeRotationY(yaw).setPosition(x + Math.cos(yaw) * sx + Math.sin(yaw) * 1.68, y + 4.4, z - Math.sin(yaw) * sx + Math.cos(yaw) * 1.68) });
  }
}

/* ------------------------------------------------ the rim: platform, shop, mule ------------------------------------------------ */
export const rim = { planks: null, rails: null, bottles: null, signs: {}, hold: new THREE.Group() };
function buildRim() {
  const wood = (k, w, h, d, x, y, z, hex, o) => k.box(w, h, d, x, y, z, hex, o), g = rim.hold; world.group.add(g);
  { const k = new Kit(), len = 2.95; wood(k, .34, .05, len, 0, -.025, FRONT + len / 2, 0xa97d4c, { tint: true }); for (let i = 0; i < 4; i++) wood(k, .008, .004, len * rand(.3, .8), -.12 + i * .075, .0005, FRONT + len * rand(.4, .6), 0x7b5630, { tint: true }); for (const z of [1.55, 1.75]) for (const x of [-.09, .09]) k.cyl(.012, .012, .012, x, .003, z, 0x2b2b2b, { seg: 6 }); rim.planks = new Pool(k.done(), solidMat({ anim: 'plank' }), 9); g.add(rim.planks.mesh); }
  { const k = new Kit(); wood(k, .030, 1.02, .030, 0, .5, FRONT + .04, 0x8d683f); for (const [y, r] of [[.965, .0085], [.52, .006]]) for (const s of [-1, 1]) k.cyl(r, r, PLANK_W * .505, s * PLANK_W * .25, y - .011, FRONT + .04, 0xd9c08c, { r: [0, 0, Math.PI / 2 + s * .12], seg: 6 }); k.tor(.022, .008, 0, .965, FRONT + .04, 0xc9ae78, { r: [Math.PI / 2, 0, 0], seg: 8 }); rim.rails = new Pool(k.done(), solidMat({ anim: 'plank' }), 9); g.add(rim.rails.mesh); }
  { const k = new Kit(); k.cyl(.036, .040, .15, 0, .075, 0, 0xf7f5ea, { seg: 12 }); k.cyl(.0405, .0405, .07, 0, .075, 0, 0x2f7a4a, { seg: 12 }); k.cyl(.016, .030, .05, 0, .172, 0, 0xf7f5ea, { seg: 10 }); k.cyl(.018, .018, .03, 0, .208, 0, 0x2f7a4a, { seg: 10 }); rim.bottles = new Pool(k.done(), solidMat({ anim: 'inst' }), 6); g.add(rim.bottles.mesh); }
  // things that never move
  const k = new Kit(); const board = (x, y, z, yaw, w, h) => { k.base = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z); wood(k, w + .10, h + .10, .05, 0, 0, -.03, 0x3d2412); wood(k, w, h, .05, 0, 0, 0, 0x5d391f); wood(k, .07, y + .5, .07, -w * .34, -y / 2 - .1, -.07, 0x4a2d18); wood(k, .07, y + .5, .07, w * .34, -y / 2 - .1, -.07, 0x4a2d18); const m = k.base.clone(); k.base = null; return m.multiply(new THREE.Matrix4().makeTranslation(0, 0, .032)); };
  rim.signs.score = board(1.78, 1.12, -.30, -.98, .98, .66); rim.signs.how = board(-1.95, 1.20, .30, 1.12, 1.18, .98);
  // ranch shelf
  k.base = new THREE.Matrix4().makeRotationY(.62).setPosition(-1.52, .92, -.62); wood(k, .74, .035, .20, 0, 0, 0, 0x8a6238); wood(k, .74, .10, .02, 0, .05, -.10, 0x7a5430); wood(k, .05, 1.0, .05, -.3, -.5, 0, 0x5a3c22); wood(k, .05, 1.0, .05, .3, -.5, 0, 0x5a3c22); rim.shelf = k.base.clone(); k.base = null;
  wood(k, .10, .10, 3.2, -1.5, -.12, .75, 0x5a3c22); wood(k, .10, .10, 3.2, 1.72, -.12, .85, 0x5a3c22);
  // a boom over your head for the clearance rack to hang from
  wood(k, .11, 3.0, .11, .62, 1.4, 2.5, 0x5a3c22); wood(k, .09, .09, 2.75, .62, 2.92, 1.2, 0x6a4729); wood(k, .06, .06, 1.1, .62, 2.55, 2.1, 0x5a3c22, { r: [-.78, 0, 0] }); wood(k, 3.0, .075, .075, 0, 2.86, -.03, 0x6a4729);
  // coin-op viewer that takes your quarter and shows you nothing
  k.base = new THREE.Matrix4().makeRotationY(-.5).setPosition(2.35, 0, 1.0); k.cyl(.05, .09, 1.15, 0, .55, 0, 0x5c666e); k.ball([.20, .17, .15], 0, 1.28, 0, 0x6d7a84, { seg: 12 }); for (const x of [-.075, .075]) { k.cyl(.05, .055, .22, x, 1.30, -.14, 0x4d5860, { r: [Math.PI / 2, 0, 0] }); k.cyl(.035, .035, .1, x, 1.30, .17, 0x222222, { r: [Math.PI / 2, 0, 0] }); } k.box(.1, .06, .03, 0, 1.16, .14, 0xc8a83a); k.base = null;
  // trash can, cooler, cone
  k.cyl(.26, .22, .75, -2.7, .30, 1.7, 0x4b5a3c, { seg: 14 }); k.cyl(.28, .28, .05, -2.7, .70, 1.7, 0x2f3a26, { seg: 14 }); k.box(.6, .36, .36, 2.0, .10, 2.0, 0xc7382e); k.box(.62, .08, .38, 2.0, .31, 2.0, 0xf2f2ee); k.cyl(.02, .15, .5, -3.4, .2, .9, 0xe8641e, { seg: 10 }); k.cyl(.075, .095, .1, -3.4, .24, .9, 0xffffff, { seg: 10 });
  // gift shop
  k.base = new THREE.Matrix4().makeRotationY(Math.PI - .22).setPosition(-4.5, -.1, 14.5); for (let i = 0; i < 9; i++) k.box(10, .36, 6, 0, .2 + i * .36, 0, i % 2 ? 0x7b4e2d : 0x6d4326); k.box(11.4, .16, 4.4, 0, 4.0, 1.9, 0x49573c, { r: [.42, 0, 0] }); k.box(11.4, .16, 4.4, 0, 4.0, -1.9, 0x3f4c34, { r: [-.42, 0, 0] }); k.box(1.2, 2.2, .1, 1.2, 1.1, 3.05, 0x2d1a0e); for (const x of [-3.4, -1.1, 3.6]) { k.box(1.6, 1.2, .08, x, 1.6, 3.04, 0xffe2a0); k.box(.06, 1.2, .12, x, 1.6, 3.06, 0x3a2413); } k.box(6.2, 1.15, .18, 0, 3.7, 4.15, 0x5d391f); k.box(2.3, .5, .1, 3.5, .9, 3.12, 0xe9dfc4);
  rim.signs.shop = k.base.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.7, 4.26)); rim.signs.shop2 = k.base.clone().multiply(new THREE.Matrix4().makeTranslation(3.5, .9, 3.19)); for (const x of [-5.2, 5.2]) k.cyl(.12, .12, 3.4, x, 1.6, 4.1, 0x5a3b22, { seg: 7 }); k.box(11, .12, 1.4, 0, .05, 3.8, 0x8a6a45); k.base = null;
  // Dennis
  k.base = new THREE.Matrix4().makeRotationY(-2.55).setPosition(5.2, 0, 6.2); const mu = 0x7a5b43, dk = 0x4b3527; k.ball([.34, .36, .72], 0, 1.05, 0, mu, { seg: 12 }); k.cyl(.17, .23, .62, 0, 1.42, .66, mu, { r: [.72, 0, 0], seg: 9 }); k.ball([.15, .17, .30], 0, 1.72, .98, mu, { seg: 10 }); k.ball([.11, .11, .13], 0, 1.62, 1.22, 0xc9b49a, { seg: 9 }); for (const s of [-1, 1]) { k.cyl(.02, .055, .36, s * .10, 2.02, .82, dk, { r: [-.12, 0, -s * .22], seg: 6 }); k.ball(.028, s * .13, 1.78, 1.10, 0x111111, { seg: 6 }); for (const z of [-.45, .45]) k.cyl(.075, .055, .9, s * .2, .42, z, dk, { seg: 7 }); } k.cyl(.02, .03, .6, 0, .95, -.78, dk, { r: [-.35, 0, 0], seg: 5 }); k.box(.5, .1, .55, 0, 1.40, -.05, 0xb5432e); k.base = null;
  // a few real trees close by
  const tree = (x, z, h) => { const y = -.1; k.cyl(.10, .2, h * .5, x, y + h * .24, z, 0x6d543c, { seg: 7, r: [.08, 0, .1] }); for (let i = 0; i < 6; i++) { const a = i * 2.4, r = h * .22; k.add(new THREE.IcosahedronGeometry(1, 1), x + Math.cos(a) * r, y + h * (.48 + .09 * i), z + Math.sin(a) * r, i % 2 ? 0x4c5a2e : 0x3f4d28, { s: [h * .23, h * .17, h * .23], shade: p => .55 + .6 * clamp((p.y - y) / h) }); } };
  tree(-6.4, 5.0, 3.6); tree(8.6, 8.4, 4.4); tree(6.5, 15.5, 3.9); tree(-12.5, 11, 4.6); tree(12.5, 13, 4.2);
  const m = new THREE.Mesh(k.done(), solidMat()); g.add(m); rim.static = m;
  // giant letters across the river
  const lx = 118, lz = -470, yaw = Math.atan2(-lx, -lz); let top = -999; for (let i = -50; i <= 50; i += 5) for (let q = 0; q <= 60; q += 6) top = Math.max(top, groundY(lx + Math.cos(yaw) * i + Math.sin(yaw) * q, lz - Math.sin(yaw) * i + Math.cos(yaw) * q) - q * .28); rim.letters = new THREE.Matrix4().makeRotationY(yaw).setPosition(lx, top + 8.5, lz);
}
