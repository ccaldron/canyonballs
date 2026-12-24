// Everything that floats, flies or shoots, built from simple solids.
import { THREE, Kit, V, clamp } from './core.js';
const PI = Math.PI, mat4 = () => new THREE.Matrix4();

/* ------------------------------------------------ pirates (feet at 0, facing +z, 1.75 m tall before scaling) ------------------------------------------------ */
// parts: 0 body 1 head 2/3 arms 4/5 legs 6 sword 7 party cup | outfits: grp 1-9 hat, 10-19 leg, 20-29 face
export const HAT = { bandana: 1, tricorn: 2, captain: 3, party: 4, pot: 5, none: 9 }, FACE = { patch: 0, black: 1, ginger: 2, bro: 3, ranch: 4 };
// An upside-down soup pot worn as a helmet. The lettering is for whoever is looking down at it.
// It is a model of its own so that forty pirates don't each carry one around for nothing.
function soupPot(k, y, o = {}) {
  const iron = 0x33363f; k.cyl(.222, .243, .22, 0, y, 0, iron, { ...o, seg: 16 }); k.tor(.244, .013, 0, y - .108, 0, 0x4a4e59, { ...o, r: [PI / 2, 0, 0], seg: 18 }); k.cyl(.200, .216, .014, 0, y + .115, 0, 0x3d414b, { ...o, seg: 16 });
  for (const s of [-1, 1]) k.tor(.045, .012, s * .262, y + .02, 0, 0x4a4e59, { ...o, r: [PI / 2, 0, 0], seg: 10 });
  const st = (x0, z0, x1, z1) => k.box(Math.hypot(x1 - x0, z1 - z0) + .018, .006, .020, (x0 + x1) / 2, y + .1245, (z0 + z1) / 2, 0xf6f2e6, { ...o, r: [0, -Math.atan2(z1 - z0, x1 - x0), 0] });
  const L = { N: [[0, 1, 0, 0], [0, 0, 1, 1], [1, 1, 1, 0]], O: [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]], P: [[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, .5], [1, .5, 0, .5]], E: [[0, 0, 0, 1], [0, 0, 1, 0], [0, .5, .8, .5], [0, 1, 1, 1]] };
  [...'NOPE'].forEach((c, i) => { const x = -.170 + i * .092, w = .064, h = .125, z = -h / 2; for (const [a, b, d, e] of L[c]) st(x + a * w, z + b * h, x + d * w, z + e * h); });
}
const rod = (k, a, b, r0, r1, hex, o = {}) => { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); k.cyl(r1, r0, l, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, hex, { seg: 7, ...o, r: [e.x, e.y, e.z] }); };
export function crewGeo() {
  const k = new Kit(), skin = 0xd9a07a, red = 0xb32222;
  for (const s of [-1, 1]) {
    const part = s < 0 ? 4 : 5, grp = s < 0 ? 0 : 10; k.cyl(.075, .085, .56, s * .11, .42, 0, 0x3b3f55, { part, grp, seg: 8 }); k.box(.13, .13, .25, s * .11, .07, .04, 0x2a1d14, { part, grp });
    if (s > 0) { k.cyl(.085, .075, .24, .11, .60, 0, 0x3b3f55, { part, grp: 11, seg: 8 }); k.cyl(.035, .025, .5, .11, .25, 0, 0xa9794a, { part, grp: 11, seg: 6 }); }
    const p2 = s < 0 ? 2 : 3; k.cyl(.058, .066, .30, s * .25, 1.16, 0, 0xffffff, { part: p2, tint: true, seg: 6 }); k.cyl(.042, .046, .24, s * .25, .92, 0, skin, { part: p2, seg: 6 }); k.ball(.062, s * .25, .78, 0, skin, { part: p2, seg: 6 });
  }
  k.cyl(.17, .18, .16, 0, .77, 0, 0x3b3f55, { seg: 8 });
  for (let i = 0; i < 6; i++) k.cyl(.205 - Math.abs(i - 1.5) * .006, .205 - Math.abs(i - 2.5) * .006, .0905, 0, .885 + i * .09, 0, i % 2 ? 0xf3efe4 : 0xffffff, { tint: i % 2 === 0, seg: 9, open: true });
  k.dome([.20, .07, .20], 0, 1.38, 0, 0xffffff, { tint: true, seg: 8 }); k.cyl(.212, .212, .055, 0, .85, 0, 0x1c1512, { seg: 8 }); k.box(.09, .075, .02, 0, .85, .212, 0xf0c243);
  // head
  k.cyl(.06, .07, .1, 0, 1.42, 0, skin, { part: 1, seg: 6 }); k.ball([.175, .19, .175], 0, 1.60, 0, skin, { part: 1, seg: 9 }); k.ball([.035, .035, .05], 0, 1.585, .185, 0xc98663, { part: 1, seg: 6 });
  for (const s of [-1, 1]) { k.ball(.045, s * .067, 1.635, .142, 0xffffff, { part: 1, seg: 8 }); k.ball(.021, s * .063, 1.635, .180, 0x111111, { part: 1, seg: 6 }); k.box(.075, .016, .02, s * .07, 1.692, .168, 0x2b1b10, { part: 1, r: [0, 0, -s * .35] }); k.ball([.03, .045, .03], s * .178, 1.60, 0, skin, { part: 1, seg: 6 }); }
  k.ball([.065, .038, .03], 0, 1.505, .158, 0x4a1210, { part: 1, seg: 8 }); k.box(.022, .022, .012, .022, 1.525, .184, 0xf0c243, { part: 1 }); k.box(.022, .022, .012, -.02, 1.525, .184, 0xf6f0e0, { part: 1 });
  k.ball([.058, .055, .03], -.067, 1.637, .172, 0x141414, { part: 1, grp: 20, seg: 8 }); k.tor(.181, .009, 0, 1.655, 0, 0x141414, { part: 1, grp: 20, r: [PI / 2 - .12, .1, 0], seg: 12 });
  for (const [g, c] of [[21, 0x1d1714], [22, 0xb4501c]]) { k.ball([.155, .15, .10], 0, 1.44, .10, c, { part: 1, grp: g, seg: 9 }); k.cyl(.10, .012, .22, 0, 1.33, .13, c, { part: 1, grp: g, seg: 6 }); k.box(.15, .032, .03, 0, 1.548, .178, c, { part: 1, grp: g }); }
  // bachelor party: shades, life vest, red cup
  k.box(.27, .062, .03, 0, 1.64, .176, 0x101010, { part: 1, grp: 23 }); k.box(.40, .40, .34, 0, 1.15, 0, 0xff7a1a, { grp: 23 }); k.box(.41, .045, .35, 0, 1.08, 0, 0xffe14d, { grp: 23 }); k.box(.41, .045, .35, 0, 1.24, 0, 0xffe14d, { grp: 23 }); k.cyl(.05, .036, .13, .25, .74, .06, 0xd42a2a, { part: 7, seg: 8, r: [PI, 0, 0] });
  // Captain Ranchbeard: a coat, and a beard you should not zoom in on
  k.cyl(.215, .30, .62, 0, .92, -.012, 0x24386b, { grp: 24, seg: 9, open: true }); k.cyl(.225, .225, .30, 0, 1.24, -.012, 0x24386b, { grp: 24, seg: 9 }); k.box(.04, .6, .02, 0, 1.02, .24, 0xf0c243, { grp: 24 }); for (const s of [-1, 1]) k.ball([.10, .045, .10], s * .25, 1.38, 0, 0xf0c243, { grp: 24, seg: 8 });
  k.ball([.20, .19, .14], 0, 1.41, .10, 0xf6f2e2, { part: 1, grp: 24, seg: 8 }); for (const [x, y, r, h] of [[0, 1.16, .11, .40], [-.10, 1.22, .07, .30], [.10, 1.20, .075, .34], [-.05, 1.10, .05, .42], [.055, 1.07, .045, .46]]) { k.cyl(r, .018, h, x, y, .15, 0xf6f2e2, { part: 1, grp: 24, seg: 6 }); k.ball(.026, x, y - h / 2 - .02, .15, 0xfdfbf0, { part: 1, grp: 24, seg: 6 }); } k.ball([.13, .05, .05], 0, 1.555, .17, 0xfdfbf0, { part: 1, grp: 24, seg: 8 }); for (const [x, y] of [[-.06, 1.36], [.07, 1.30], [.01, 1.22]]) k.ball(.014, x, y, .245, 0x3f7a35, { part: 1, grp: 24, seg: 5 }); // that is parsley
  // hats
  k.dome([.187, .15, .187], 0, 1.665, 0, red, { part: 1, grp: 1, seg: 8 }); k.cyl(.19, .19, .045, 0, 1.675, 0, red, { part: 1, grp: 1, seg: 8 }); k.ball(.045, .15, 1.665, -.13, red, { part: 1, grp: 1, seg: 6 }); k.cyl(.045, .008, .17, .19, 1.60, -.16, red, { part: 1, grp: 1, seg: 5, r: [.4, 0, .4] });
  const tri = (g, s, c, y) => { k.cyl(.155 * s, .175 * s, .14 * s, 0, y + .06 * s, 0, c, { part: 1, grp: g, seg: 8 }); for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + PI / 3; k.box(.36 * s, .12 * s, .025, Math.sin(a) * .19 * s, y + .055 * s, Math.cos(a) * .19 * s, c, { part: 1, grp: g, r: [.45, a, 0], order: 'YXZ' }); } k.box(.38 * s, .018, .03, 0, y + .115 * s, -.215 * s, 0xf0c243, { part: 1, grp: g }); };
  tri(2, 1, 0x17151c, 1.70); tri(3, 1.35, 0x24386b, 1.71); k.ball([.05, .055, .02], 0, 1.86, .235, 0xffffff, { part: 1, grp: 3, seg: 8 }); k.box(.12, .02, .02, 0, 1.80, .23, 0xffffff, { part: 1, grp: 3 }); k.cyl(.012, .06, .5, .2, 2.05, -.12, 0xf04a5a, { part: 1, grp: 3, seg: 5, r: [-.7, 0, -.35] });
  k.cyl(.27, .27, .025, 0, 1.70, 0, 0xff5fae, { part: 1, grp: 4, seg: 10 }); k.cyl(.12, .16, .16, 0, 1.78, 0, 0xff5fae, { part: 1, grp: 4, seg: 8 }); k.cyl(.165, .165, .03, 0, 1.725, 0, 0xffffff, { part: 1, grp: 4, seg: 8 });
  // sword
  k.box(.02, .05, .62, .25, .78, .36, 0xdfe6ea, { part: 6 }); k.box(.12, .05, .03, .25, .78, .06, 0xf0c243, { part: 6 }); k.cyl(.018, .018, .12, .25, .78, 0, 0x3a2417, { part: 6, r: [PI / 2, 0, 0], seg: 6 });
  return k.done();
}
export function hatGeo() { const k = new Kit(), c = 0x17151c; k.cyl(.23, .26, .2, 0, .08, 0, c, { seg: 10 }); for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + PI / 3; k.box(.54, .18, .035, Math.sin(a) * .285, .08, Math.cos(a) * .285, c, { r: [.45, a, 0], order: 'YXZ' }); } return k.done(); }

/* ------------------------------------------------ hulls ------------------------------------------------ */
function hull(k, { len, wid, dep, sheer = .3, hex, inn, bands = null, stern = .55, deck = null }) {
  const N = 14, M = 8, P = [], I = [], outer = [], tint = {};
  const at = (i, j, s) => { const t = i / N * 2 - 1, w = wid / 2 * (t > 0 ? Math.pow(1 - Math.pow(t, 2.4), .75) : stern + (1 - stern) * (1 - Math.pow(-t, 2.6))) * s, a = j / M * PI, x = -Math.cos(a), y = Math.sin(a), top = dep * .62 + sheer * t * t, bot = -dep * .38; return [x * w * (1 - .12 * y), lerpY(top, bot, Math.pow(y, .75)) + (s < 1 ? .12 : 0), t * len / 2 * (s < 1 ? .955 : 1) * (1 + (t > 0 ? .10 * t * (1 - y) : 0))]; };
  const lerpY = (a, b, t) => a + (b - a) * t;
  for (const s of [1, .88]) { const base = P.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) P.push(...at(i, j, s)); for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = base + i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1; s === 1 ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); } outer.push(base); }
  const rim = []; for (const j of [0, M]) for (let i = 0; i < N; i++) { const a = outer[0] + i * (M + 1) + j, c = a + M + 1, b = outer[1] + i * (M + 1) + j, d = b + M + 1; j ? rim.push(a, b, c, b, d, c) : rim.push(a, c, b, b, c, d); }
  const half = I.length / 2; k.raw(P, I.slice(0, half), hex, { shade: bands ? (p => bands(p)) : (p => .8 + .2 * (Math.sin(p.y * 16) > 0 ? 1 : 0)) }); k.raw(P, I.slice(half), inn); k.raw(P, rim, 0xd9b27c);
  const tr = []; for (let j = 0; j < M; j++) tr.push(outer[0], outer[0] + j + 1, outer[0] + j); k.raw(P, tr, hex); // transom
  if (deck !== null) { const D = [], J = []; for (let i = 0; i <= N; i++) { const a = at(i, 0, .95); D.push(a[0], deck, a[2], -a[0], deck, a[2]); } for (let i = 0; i < N; i++) { const a = i * 2; J.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } k.raw(D, J, 0xb98a55, { shade: p => .86 + .14 * (Math.sin(p.x * 9) > 0 ? 1 : 0) }); }
}
function cloth(k, w, h, bulge, x, y, z, hex, o = {}) { // hangs in the x-y plane, bulging toward +z; both faces
  const N = 8, P = [], I = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = j / N * 2 - 1; P.push(x + u * w / 2 * (1 - .06 * (v + 1)), y + v * h / 2, z + bulge * (1 - u * u) * (1 - v * v * .6)); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; I.push(a, b, c, b, d, c, a, c, b, b, c, d); } k.raw(P, I, hex, { shade: o.stripe ? (p => (Math.sin(p.x * o.stripe) > 0 ? 1 : o.dim ?? .45)) : null, ...o });
}
function skull(k, s, x, y, z, o = {}) { // flat jolly roger, readable from both sides
  for (const f of [1, -1]) { const zf = z + f * .05 * s; k.ball([.42 * s, .40 * s, .05 * s], x, y + .12 * s, zf, 0xffffff, { ...o, seg: 12 }); k.box(.42 * s, .26 * s, .05 * s, x, y - .26 * s, zf, 0xffffff, o); for (const e of [-1, 1]) { k.ball([.12 * s, .13 * s, .04 * s], x + e * .16 * s, y + .06 * s, zf + f * .04 * s, 0x0c0c0c, { ...o, seg: 8 }); k.box(1.5 * s, .13 * s, .04 * s, x, y - .52 * s, zf - f * .01 * s, 0xffffff, { ...o, r: [0, 0, e * .42] }); } for (const e of [-1, 0, 1]) k.box(.025 * s, .2 * s, .02 * s, x + e * .1 * s, y - .30 * s, zf + f * .035 * s, 0x0c0c0c, o); }
}
export function dinghyGeo() {
  const k = new Kit(); hull(k, { len: 7.4, wid: 2.7, dep: 1.35, sheer: .55, hex: 0x8a5a33, inn: 0x6b4527, deck: .10 }); for (const z of [-1.9, .1, 1.8]) k.box(2.1, .09, .5, 0, .48, z, 0xb98a55);
  for (const s of [-1, 1]) { const part = s < 0 ? 1 : 2; k.cyl(.05, .05, 3.6, s * 2.1, .55, .1, 0xc79a62, { part, r: [0, 0, PI / 2 - s * .2], seg: 6 }); k.box(1.0, .06, .36, s * 4.0, .18, .1, 0xe0b67c, { part, r: [0, 0, -s * .2] }); }
  k.cyl(.05, .06, 3.4, 0, 2.1, -3.3, 0x5b4128, { seg: 6 }); k.base = mat4().makeRotationY(PI / 2).setPosition(0, 3.2, -4.25); cloth(k, 1.8, 1.15, .1, 0, 0, 0, 0x17151c, { part: 3 }); skull(k, .52, 0, .06, .1, { part: 3 }); k.base = null; return k.done();
}
export function sloopGeo() {
  const k = new Kit(); hull(k, { len: 13.5, wid: 4.3, dep: 2.6, sheer: 1.1, hex: 0x6e4122, inn: 0x54331c, deck: .85, bands: p => (p.y > .75 && p.y < 1.15 ? 1.9 : .85) });
  k.box(3.1, 1.7, 2.6, 0, 1.6, -4.7, 0x7b4b28); k.box(3.5, .18, 3.0, 0, 2.5, -4.7, 0xb98a55); for (const x of [-.8, .8]) k.box(.7, .6, .1, x, 1.75, -3.36, 0xffd98a);
  k.cyl(.12, .19, 10.5, 0, 5.8, .3, 0x5b4128, { seg: 8 }); k.cyl(.08, .08, 6.6, 0, 9.2, .45, 0x5b4128, { r: [0, 0, PI / 2], seg: 6 }); k.cyl(.08, .08, 6.2, 0, 4.1, .45, 0x5b4128, { r: [0, 0, PI / 2], seg: 6 });
  cloth(k, 6.0, 5.0, 1.0, 0, 6.65, .5, 0x1b1820); skull(k, 1.7, 0, 6.8, 1.42); k.cyl(.09, .13, 5, 0, 2.6, 8.0, 0x5b4128, { r: [1.05, 0, 0], seg: 6 });
  k.base = mat4().makeRotationY(PI / 2).setPosition(0, 11.4, -.75); cloth(k, 1.9, .8, .1, 0, 0, 0, 0xb32222, { part: 3 }); k.base = null; return k.done();
}
export function duckGeo() { // a grown pirate's pool float
  const k = new Kit(); k.tor(.95, .36, 0, .22, 0, 0xffd21f, { r: [PI / 2, 0, 0], seg: 18 }); k.cyl(.26, .36, .8, 0, .8, 1.05, 0xffd21f, { r: [.18, 0, 0], seg: 9 }); k.ball([.42, .40, .42], 0, 1.35, 1.18, 0xffd21f, { seg: 12 }); k.ball([.26, .09, .26], 0, 1.27, 1.58, 0xff8a1a, { seg: 9 }); for (const s of [-1, 1]) { k.ball(.085, s * .22, 1.47, 1.48, 0x111111, { seg: 7 }); } k.cyl(.02, .30, .5, 0, .55, -1.2, 0xffd21f, { r: [-.9, 0, 0], seg: 7 }); k.ball([.13, .10, .03], -.22, 1.48, 1.55, 0x111111, { seg: 7 }); return k.done();
}
export function flamingoGeo() { // rented by a bachelor party
  const k = new Kit(), pk = 0xff5fae; k.tor(2.35, .62, 0, .35, 0, pk, { r: [PI / 2, 0, 0], s: [1, 1.25, 1], seg: 22 }); k.cyl(2.3, 2.3, .16, 0, .14, 0, 0xff9ccb, { seg: 20 });
  const pts = [[0, .7, 2.8, .46], [0, 1.6, 3.25, .40], [0, 2.6, 3.3, .35], [0, 3.5, 2.95, .32], [0, 4.0, 3.3, .32]]; for (let i = 0; i + 1 < pts.length; i++) { const a = V(...pts[i]), b = V(...pts[i + 1]), d = b.clone().sub(a), L = d.length(), m = a.clone().lerp(b, .5); k.cyl(pts[i + 1][3], pts[i][3], L * 1.12, m.x, m.y, m.z, pk, { r: [Math.atan2(d.z, d.y), 0, 0], seg: 10 }); k.ball(pts[i + 1][3] * 1.02, ...pts[i + 1].slice(0, 3), pk, { seg: 10 }); }
  k.ball([.46, .44, .58], 0, 4.05, 3.65, pk, { seg: 12 }); k.cyl(.16, .24, .5, 0, 3.92, 4.2, 0xffffff, { r: [PI / 2 + .3, 0, 0], seg: 8 }); k.cyl(.05, .17, .45, 0, 3.62, 4.45, 0x151515, { r: [PI - .5, 0, 0], seg: 8 }); for (const s of [-1, 1]) { k.ball(.10, s * .38, 4.18, 3.78, 0x111111, { seg: 7 }); k.ball([.35, .8, 1.3], s * 2.6, .95, -.6, 0xff7dbf, { seg: 9 }); } k.cyl(.05, .5, 1.1, 0, 1.0, -3.3, 0xff7dbf, { r: [-.8, 0, 0], seg: 8 });
  for (const s of [-1, 1]) k.cyl(.05, .05, 3.2, s * 1.9, 2.0, -1.6, 0xffffff, { seg: 6 }); return k.done();
}
export const PORTS = [-13.2, -8.4, -3.6, 1.2, 6.0, 10.8], PORT_Y = 2.9, PORT_X = 5.85, GRAND = V(0, 7.6, 9.2);
export function galleonGeo() { // the Soggy Crouton
  const k = new Kit(), dark = 0x5b3218, gold = 0xe2b23c; hull(k, { len: 50, wid: 12.6, dep: 10.5, sheer: 3.2, hex: dark, inn: 0x3f2412, deck: 5.6, stern: .74, bands: p => (p.y > 4.3 && p.y < 5.0 ? 3.1 : p.y > 1.2 && p.y < 1.7 ? 2.4 : .92 + .12 * (Math.sin(p.y * 7) > 0 ? 1 : 0)) });
  k.box(9.6, 5.2, 9.5, 0, 8.4, -19.2, 0x6e3f20); k.box(10.4, .5, 10.4, 0, 11.2, -19.2, gold); k.box(8.4, 3.2, 6, 0, 12.9, -20.8, 0x7b4826); k.box(9.2, .45, 6.8, 0, 14.6, -20.8, gold); for (let i = 0; i < 4; i++) for (const y of [7.9, 9.9]) { k.box(1.3, 1.2, .3, -3.3 + i * 2.2, y, -14.35, 0xffd98a); for (const s of [-1, 1]) k.box(.3, 1.2, 1.3, s * 4.85, y, -22.4 + i * 2.2, 0xffd98a); }
  k.box(8, 1.6, 6, 0, 6.6, 19, 0x6e3f20); k.box(8.6, .3, 6.6, 0, 7.5, 19, gold);
  for (const s of [-1, 1]) for (const z of PORTS) { k.box(.5, 2.0, 2.2, s * (PORT_X - .15), PORT_Y, z, 0x120b07); k.box(.3, .22, 2.6, s * (PORT_X + .12), PORT_Y + 1.12, z, gold); k.box(.3, .22, 2.6, s * (PORT_X + .12), PORT_Y - 1.12, z, gold); }
  for (const [z, h, w] of [[-9, 25, 1], [3, 29, 1.12], [14.5, 22, .86]]) { k.cyl(.28, .5, h, 0, 5.6 + h / 2, z, 0x4b2f1b, { seg: 9 }); for (const [y, sw, sh] of [[.40, 13, 7.4], [.72, 10, 6]]) { const yy = 6 + h * y; cloth(k, sw * w, sh * w, 1.8, 0, yy, z + .5, 0xf1e9cf, { stripe: 2.4 / w, dim: .52 }); k.cyl(.2, .2, sw * w * 1.05, 0, yy + sh * w / 2, z + .4, 0x4b2f1b, { r: [0, 0, PI / 2], seg: 7 }); } k.cyl(1.2, .9, 1.1, 0, 5.6 + h * .57, z, 0x6e3f20, { seg: 10 }); }
  skull(k, 3.1, 0, 17.6, 5.3); k.base = mat4().makeRotationY(PI / 2).setPosition(0, 36, .4); cloth(k, 5, 2.6, .25, 0, 0, 0, 0x17151c, { part: 3 }); k.base = null; k.cyl(.3, .5, 14, 0, 9.4, 28, 0x4b2f1b, { r: [1.15, 0, 0], seg: 8 });
  // the figurehead is a crouton
  const cr = (x, y, z, s, r) => { k.box(s, s, s, x, y, z, 0xd39a4a, { r, shade: p => .72 + .5 * Math.abs(Math.sin(p.x * 5.1 + p.y * 3.3) * Math.sin(p.z * 4.2 + p.y)) }); }; cr(0, 5.8, 27.4, 4.6, [.2, .5, .12]); for (const s of [-1, 1]) { k.ball(.55, s * 1.0 + .9, 6.7, 29.6, 0xffffff, { seg: 9 }); k.ball(.27, s * 1.0 + 1.05, 6.7, 30.05, 0x111111, { seg: 7 }); } k.box(1.7, .35, .3, 1.1, 5.2, 29.75, 0x4a1210, { r: [0, .3, .1] });
  cr(-3.4, 12.2, -16, 1.2, [.3, .2, .5]); cr(3.7, 12.1, -17, 1.0, [.1, .8, .2]); cr(2.6, 8.2, 18, 1.3, [.4, .4, 0]); cr(-2.8, 8.1, 20, 1.1, [0, .3, .6]);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) k.cyl(.12, .12, 1.3, s * (5.3 - Math.max(0, i - 5) * .35), 6.6, -12 + i * 3, gold, { seg: 6 }); return k.done();
}
export function lidGeo() { const k = new Kit(); k.box(.22, 1.9, 2.1, 0, -.95, 0, 0x7b2a1c); k.box(.26, .2, 2.1, 0, -.3, 0, 0xe2b23c); k.box(.26, .2, 2.1, 0, -1.6, 0, 0xe2b23c); return k.done(); }
export function cannonGeo() { // points along +z
  const k = new Kit(), i = 0x26282e; k.cyl(.30, .42, 2.3, 0, .75, .35, i, { r: [PI / 2, 0, 0], seg: 12 }); for (const z of [-.6, .1, .9]) k.cyl(.46 - z * .05, .46 - z * .05, .16, 0, .75, z, 0x3a3d46, { r: [PI / 2, 0, 0], seg: 12 }); k.cyl(.38, .34, .24, 0, .75, 1.52, 0x3a3d46, { r: [PI / 2, 0, 0], seg: 12 }); k.cyl(.22, .22, .06, 0, .75, 1.64, 0x050505, { r: [PI / 2, 0, 0], seg: 10 }); k.ball(.2, 0, .75, -.95, i, { seg: 8 }); k.box(.85, .3, 1.7, 0, .32, -.1, 0x7b4b28); for (const s of [-1, 1]) for (const z of [-.7, .5]) k.cyl(.27, .27, .14, s * .5, .2, z, 0x4b2f1b, { r: [0, 0, PI / 2], seg: 10 }); return k.done();
}
export function grandGeo() { // the Grand Cannon
  const k = new Kit(), i = 0x33363f, g = 0xe2b23c; k.cyl(1.05, 1.6, 9.2, 0, 1.8, 1.2, i, { r: [PI / 2, 0, 0], seg: 18 }); for (const [z, r] of [[-3, 1.75], [-1.2, 1.62], [1, 1.5], [3.2, 1.36]]) k.cyl(r, r, .42, 0, 1.8, z, g, { r: [PI / 2, 0, 0], seg: 18 }); k.cyl(1.45, 1.2, .9, 0, 1.8, 5.9, g, { r: [PI / 2, 0, 0], seg: 18 }); k.cyl(.95, .95, .1, 0, 1.8, 6.37, 0x050505, { r: [PI / 2, 0, 0], seg: 16 }); k.ball(1.62, 0, 1.8, -3.3, i, { seg: 14 }); k.cyl(.75, 1.1, 1.2, 0, 3.6, -2.2, g, { seg: 12 }); k.ball(.55, 0, 1.8, -5.0, g, { seg: 10 }); k.box(3.2, 1.0, 6, 0, .3, -.4, 0x7b2a1c); for (const s of [-1, 1]) for (const z of [-2.6, 1.8]) { k.cyl(1.0, 1.0, .5, s * 1.9, .2, z, 0x4b2f1b, { r: [0, 0, PI / 2], seg: 14 }); k.cyl(.3, .3, .56, s * 1.9, .2, z, g, { r: [0, 0, PI / 2], seg: 10 }); } return k.done();
}
export function glowGeo() { const k = new Kit(); k.ball(1.0, 0, 0, 0, 0xff7a1a, { seg: 12 }); return k.done(); }
export function kegGeo() { const k = new Kit(); k.cyl(.52, .52, 1.5, 0, .75, 0, 0xc4261d, { seg: 12 }); k.cyl(.60, .60, .7, 0, .75, 0, 0xc4261d, { seg: 12 }); for (const y of [.2, 1.3]) k.cyl(.565, .565, .12, 0, y, 0, 0x2a2a2a, { seg: 12 }); for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3; k.ball([.2, .2, .04], Math.sin(a) * .60, .78, Math.cos(a) * .60, 0xffe14d, { r: [0, a, 0], seg: 8 }); } k.cyl(.03, .03, .4, 0, 1.62, 0, 0xe8dcc0, { seg: 5, r: [.3, 0, .2] }); return k.done(); }
export function ballGeo() { const k = new Kit(); k.ball(1, 0, 0, 0, 0x1a1b20, { seg: 16 }); k.cyl(.22, .26, .3, 0, 1.0, 0, 0x3a3d46, { seg: 8 }); k.ball([.44, .42, .1], 0, .12, .95, 0xf2efe2, { seg: 10 }); k.box(.4, .2, .1, 0, -.28, .93, 0xf2efe2); for (const s of [-1, 1]) k.ball([.12, .14, .06], s * .17, .10, 1.04, 0x0b0b0b, { seg: 7 }); return k.done(); }

/* ------------------------------------------------ things with wings ------------------------------------------------ */
export function parrotGeo() { // facing +z; part 5 = the bomb
  const k = new Kit(), O = { tint: true }; k.ball([.20, .22, .36], 0, 0, 0, 0xffffff, { ...O, seg: 10 }); k.ball(.19, 0, .17, .32, 0xffffff, { ...O, seg: 10 }); k.cyl(.015, .085, .22, 0, .12, .54, 0xf2c230, { r: [PI / 2 + .75, 0, 0], seg: 7 }); k.box(.16, .03, .62, 0, -.03, -.58, 0x2456c4); k.box(.09, .035, .7, 0, 0, -.62, 0xffffff, O);
  for (const s of [-1, 1]) { k.ball(.055, s * .12, .23, .43, 0xffffff, { seg: 7 }); k.ball(.027, s * .135, .23, .475, 0x0b0b0b, { seg: 6 }); k.box(.62, .035, .40, s * .42, .06, .02, 0xffffff, { ...O, part: s < 0 ? 1 : 2 }); k.box(.60, .03, .34, s * 1.02, .06, -.02, 0xf2c230, { part: s < 0 ? 3 : 4 }); k.box(.5, .028, .16, s * 1.02, .06, -.26, 0x2456c4, { part: s < 0 ? 3 : 4 }); } k.box(.12, .1, .02, -.13, .235, .47, 0x0b0b0b, { r: [0, -.35, 0] });
  k.ball(.26, 0, -.52, .02, 0x17181c, { seg: 10, part: 5 }); k.cyl(.02, .02, .22, 0, -.26, .02, 0xe8dcc0, { seg: 5, part: 5 }); k.box(.12, .12, .02, 0, -.5, .28, 0xf2efe2, { part: 5 }); return k.done();
}
export function condorGeo() { // Gary
  const k = new Kit(), b = 0x19171a, w = 0xe9e6de; k.ball([.30, .28, .72], 0, 0, 0, b, { seg: 11 }); k.ball([.26, .2, .24], 0, .06, .62, 0x2a2628, { seg: 9 }); k.cyl(.07, .10, .28, 0, .14, .80, 0xe08a6a, { r: [.9, 0, 0], seg: 8 }); k.ball([.115, .12, .15], 0, .24, .95, 0xe5876a, { seg: 9 }); k.cyl(.012, .055, .16, 0, .20, 1.12, 0xe9d9b8, { r: [PI / 2 + .5, 0, 0], seg: 6 }); for (const s of [-1, 1]) k.ball(.024, s * .09, .28, 1.02, 0x3a0a0a, { seg: 5 }); k.box(.5, .05, .62, 0, 0, -.86, b);
  for (const s of [-1, 1]) { k.box(.72, .06, .78, s * .52, .04, .06, b, { part: s < 0 ? 1 : 2 }); k.box(.70, .02, .26, s * .54, .0, .24, w, { part: s < 0 ? 1 : 2 }); k.box(.95, .05, .66, s * 1.24, .04, .04, b, { part: s < 0 ? 3 : 4 }); k.box(.90, .02, .22, s * 1.2, .0, .20, w, { part: s < 0 ? 3 : 4 }); for (let i = 0; i < 5; i++) k.box(.62, .025, .085, s * 1.96, .04, .30 - i * .135, b, { part: s < 0 ? 3 : 4, r: [0, s * (.32 - i * .15), 0] }); k.box(.17, .012, .12, s * .62, .078, .08, 0xff8a1a, { part: s < 0 ? 1 : 2 }); }
  return k.done();
}
export function sleighGeo() {
  const k = new Kit(), red = 0xc4201c, g = 0xf0c243, br = 0x7a5232; k.box(1.7, 1.1, 2.6, 0, .9, 0, red); k.box(1.7, 1.5, .3, 0, 1.6, -1.3, red, { r: [-.25, 0, 0] }); k.box(1.76, .12, 2.7, 0, 1.45, 0, g); for (const s of [-1, 1]) { k.box(.12, .12, 3.6, s * .75, .12, .2, g); k.tor(.42, .06, s * .75, .54, 2.0, g, { r: [0, PI / 2, 0], arc: PI, seg: 10 }); }
  k.ball([.62, .62, .55], 0, 1.95, -.1, red, { seg: 12 }); k.ball(.34, 0, 2.75, -.05, 0xe8b08c, { seg: 10 }); k.ball([.34, .36, .2], 0, 2.55, .16, 0xffffff, { seg: 10 }); k.cyl(.02, .34, .7, .06, 3.2, -.1, red, { r: [-.3, 0, -.25], seg: 9 }); k.tor(.33, .08, 0, 2.93, -.05, 0xffffff, { r: [PI / 2, 0, 0], seg: 12 }); k.ball(.12, .16, 3.5, -.2, 0xffffff, { seg: 7 }); k.ball([.75, .85, .6], 0, 1.95, -.95, 0x5a7a3a, { seg: 10 });
  for (let r = 0; r < 3; r++) for (const s of [-1, 1]) { const x = s * .62, z = 4.0 + r * 2.5; k.ball([.30, .34, .72], x, 1.2, z, br, { seg: 9 }); k.cyl(.12, .18, .6, x, 1.62, z + .62, br, { r: [.6, 0, 0], seg: 7 }); k.ball([.14, .15, .26], x, 1.95, z + .95, br, { seg: 8 }); k.ball(r === 2 && s > 0 ? .10 : .055, x, 1.95, z + 1.22, r === 2 && s > 0 ? 0xff2a1a : 0x1a1210, { seg: 7 }); for (const q of [-1, 1]) { k.cyl(.02, .03, .6, x + q * .16, 2.35, z + .8, 0xd8c7a0, { r: [-.2, 0, -q * .5], seg: 5 }); k.cyl(.015, .02, .3, x + q * .3, 2.45, z + .92, 0xd8c7a0, { r: [.7, 0, -q * .2], seg: 5 }); for (const e of [-1, 1]) k.cyl(.05, .04, .8, x + q * .14, .62, z + e * .45, br, { r: [e * -.7, 0, 0], seg: 5 }); } } k.box(.04, .04, 8.5, 0, 1.45, 5.4, 0x3a2417); return k.done();
}

/* ------------------------------------------------ the rifle: "No Refunds" (forward is -z, origin at the trigger hand) ------------------------------------------------ */
export const SCOPE_Y = .138, LENS_Z = .092, LENS_R = .047, MUZZLE = V(0, .064, -1.20), FORE = V(0, .004, -.42);
export function rifleGeo() {
  const k = new Kit(), wd = 0x8a5228, st = 0x33363d, br = 0xc08d35;
  const sh = new THREE.Shape([[-.56, .010], [-.56, .046], [-.16, .050], [.03, .052], [.12, .040], [.37, .040], [.385, -.085], [.345, -.092], [.12, -.026], [.085, -.072], [.052, -.088], [.022, -.080], [.012, -.030], [-.04, -.012], [-.30, -.006]].map(p => new THREE.Vector2(...p)));
  const ex = new THREE.ExtrudeGeometry(sh, { depth: .030, bevelEnabled: true, bevelThickness: .008, bevelSize: .007, bevelSegments: 2 }); ex.translate(0, 0, -.015); ex.rotateY(-PI / 2); k.add(ex, 0, 0, 0, wd, { shade: p => .82 + .22 * Math.abs(Math.sin(p.z * 38 + Math.sin(p.y * 60) * 1.4)) });
  k.box(.048, .135, .020, 0, -.022, .388, 0x2a1d14); k.box(.040, .042, .27, 0, .064, -.07, st); k.cyl(.0135, .018, .98, 0, .064, -.66, st, { r: [PI / 2, 0, 0], seg: 12 }); k.cyl(.027, .027, .10, 0, .064, -1.13, 0x24262b, { r: [PI / 2, 0, 0], seg: 12 }); for (const z of [-1.10, -1.13, -1.16]) k.box(.058, .012, .010, 0, .064, z, 0x0c0c0c); k.cyl(.020, .020, .03, 0, .064, -.60, br, { r: [PI / 2, 0, 0], seg: 12 });
  k.tor(.026, .0035, 0, -.028, -.045, st, { r: [0, PI / 2, 0], seg: 14 }); k.box(.006, .028, .008, 0, -.020, -.040, 0x15161a, { r: [.25, 0, 0] }); k.box(.030, .060, .085, 0, -.010, -.135, 0x24262b);
  // scope: a brass spyglass and a lot of duct tape
  const t = (r0, r1, z0, z1, c) => k.cyl(r1, r0, Math.abs(z0 - z1), 0, SCOPE_Y, (z0 + z1) / 2, c, { r: [PI / 2, 0, 0], seg: 20 }); // r0 at z0 (rear)
  t(.029, .029, .03, -.24, br); t(.056, .030, .072, .028, br); t(.057, .057, LENS_Z - .004, .066, 0x17181c); t(.030, .050, -.24, -.30, br); t(.050, .050, -.30, -.37, br); t(.054, .054, -.352, -.374, 0xe0b050); t(.033, .033, -.10, -.112, 0xe0b050); t(.033, .033, .012, 0, 0xe0b050); k.cyl(.046, .046, .003, 0, SCOPE_Y, -.3735, 0x1c2a3f, { r: [PI / 2, 0, 0], seg: 20 });
  k.cyl(.015, .015, .028, 0, SCOPE_Y + .038, -.07, st, { seg: 12 }); k.cyl(.015, .015, .028, .038, SCOPE_Y, -.07, st, { r: [0, 0, PI / 2], seg: 12 }); for (const z of [-.015, -.185]) { k.box(.022, .050, .024, 0, .098, z, st); k.cyl(.0325, .0325, .034, 0, SCOPE_Y, z, 0xaab0b6, { r: [PI / 2, .06, 0], seg: 16 }); k.box(.052, .010, .034, 0, .080, z, 0xaab0b6, { r: [0, .05, .03] }); }
  k.box(.052, .062, .030, 0, .018, -.50, 0xaab0b6, { r: [0, .06, .02] });
  // price tag
  k.box(.001, .05, .001, .024, -.06, -.02, 0xffffff); k.box(.002, .036, .060, .026, -.10, -.02, 0xfff6dd); return k.done();
}
export function boltGeo() { const k = new Kit(); k.cyl(.0125, .0125, .10, 0, 0, 0, 0xc9ced4, { r: [PI / 2, 0, 0], seg: 10 }); k.cyl(.006, .006, .052, .030, -.010, .035, 0xc9ced4, { r: [0, 0, PI / 2 - .35], seg: 7 }); k.ball(.013, .056, -.020, .035, 0x26282e, { seg: 9 }); return k.done(); }
export function roundGeo() { const k = new Kit(); k.cyl(.0062, .0062, .044, 0, 0, 0, 0xe0b050, { seg: 9 }); k.cyl(.0018, .0052, .018, 0, .031, 0, 0xb5673a, { seg: 9 }); return k.done(); }
export function gloveGeo() { // a ranger's work glove, palm up around the fore-end
  const k = new Kit(), c = 0xc39a5c, d = 0xa57f48; k.box(.085, .030, .095, 0, -.030, 0, c, {}); for (let i = 0; i < 4; i++) { const z = -.036 + i * .024; k.box(.020, .050, .021, .044, -.004, z, i % 2 ? c : d, { r: [0, 0, -.25] }); k.box(.020, .034, .021, .040, .030, z, i % 2 ? c : d, { r: [0, 0, .5] }); } k.box(.022, .055, .026, -.046, -.004, .018, d, { r: [0, 0, .3] }); k.cyl(.036, .044, .07, .01, -.052, .055, 0x5a6b3c, { r: [PI / 2 - .5, 0, 0], seg: 10 }); return k.done();
}

/* ------------------------------------------------ balloon signs and gift shop stock ------------------------------------------------ */
export function signGeo() { const k = new Kit(); k.box(4.4, 2.5, .10, 0, 0, -.06, 0x3d2412); k.box(4.2, 2.3, .12, 0, 0, 0, 0x5d391f, { shade: p => .9 + .12 * (Math.sin(p.y * 9) > 0 ? 1 : 0) }); for (const [x, c, y] of [[-1.7, 0xe0443a, 3.4], [1.7, 0x3f7fd0, 3.4], [0, 0xf2c230, 4.0]]) { k.cyl(.02, .02, y - 1.6, x * .97, 1.2 + (y - 1.9) / 2, 0, 0xe8dcc0, { seg: 4 }); k.ball([.72, .86, .72], x, y + .35, 0, c, { seg: 14 }); k.cyl(.02, .1, .14, x, y - .55, 0, c, { seg: 6 }); } return k.done(); }
export const ITEM_GEO = {
  chimes: k => { k.box(1.2, .1, .2, 0, .7, 0, 0x7b4b28); [-.42, -.14, .14, .42].forEach((x, i) => k.cyl(.05, .05, .7 + i * .16, x, .28 - i * .08, 0, 0xd7dde2, { seg: 8 })); k.ball(.13, 0, .02, .12, 0xb98a55, { seg: 8 }); },
  magnet: k => { k.tor(.42, .15, 0, .12, 0, 0xd42a2a, { arc: PI, seg: 14 }); for (const s of [-1, 1]) { k.cyl(.15, .15, .45, s * .42, -.1, 0, 0xd42a2a, { seg: 10 }); k.cyl(.155, .155, .2, s * .42, -.42, 0, 0xe9edf0, { seg: 10 }); } },
  shots: k => { for (const x of [-.36, 0, .36]) { k.cyl(.20, .14, .52, x, 0, Math.abs(x) * .5, 0xcfe6ee, { seg: 10 }); k.cyl(.205, .16, .3, x, -.06, Math.abs(x) * .5, 0xc77a1e, { seg: 10 }); } },
  jerky: k => { k.box(.85, 1.1, .16, 0, 0, 0, 0xb5432e); k.box(.6, .42, .18, 0, .05, 0, 0xf2e3c0); for (const x of [-.18, 0, .18]) k.box(.12, .5, .1, x, .66, 0, 0x5a2a18, { r: [0, 0, x * 1.4] }); },
  fireworks: k => { k.cyl(.2, .2, .9, 0, .05, 0, 0xd42a2a, { seg: 10 }); k.cyl(.02, .27, .4, 0, .7, 0, 0xf2c230, { seg: 10 }); k.cyl(.205, .205, .16, 0, .15, 0, 0xffffff, { seg: 10 }); k.cyl(.025, .025, 1.1, .16, -.55, 0, 0xb98a55, { seg: 5 }); k.ball(.1, 0, -.48, 0, 0xffc23a, { seg: 7 }); },
  plank: k => { k.box(.34, 1.7, .1, 0, .05, 0, 0xa97d4c, { r: [0, 0, .35] }); for (const y of [-.4, .5]) k.cyl(.03, .03, .13, -y * .36, .05 + y * .95, 0, 0x2b2b2b, { r: [PI / 2, 0, 0], seg: 6 }); },
  soda: k => { k.cyl(.42, .30, 1.1, 0, -.02, 0, 0x2f8a6a, { seg: 14 }); k.cyl(.45, .45, .08, 0, .56, 0, 0xf4f1e6, { seg: 14 }); k.cyl(.035, .035, .8, .12, .8, 0, 0xd42a2a, { r: [0, 0, -.2], seg: 6 }); k.cyl(.425, .36, .3, 0, 0, 0, 0xf2c230, { seg: 14 }); },
  license: k => { k.box(1.25, .8, .05, 0, 0, 0, 0xf6efd8, { r: [0, 0, .08] }); k.box(.36, .42, .06, -.36, -.02, .01, 0x8fb0c0, { r: [0, 0, .08] }); for (const y of [.18, .02, -.14]) k.box(.5, .06, .06, .22, y, .01, 0x5a4a3a, { r: [0, 0, .08] }); },
  buckle: k => { k.ball([.72, .5, .1], 0, 0, 0, 0xe2b23c, { seg: 18 }); k.ball([.6, .4, .12], 0, 0, .02, 0xc08d35, { seg: 18 }); k.cyl(.03, .03, .5, 0, .02, .13, 0x3f7a45, { seg: 7 }); for (const s of [-1, 1]) { k.cyl(.028, .028, .16, s * .11, .02 + s * .04, .13, 0x3f7a45, { r: [0, 0, PI / 2], seg: 6 }); k.cyl(.028, .028, .18, s * .18, .10 + s * .04, .13, 0x3f7a45, { seg: 6 }); } },
  ranch: k => { k.cyl(.30, .34, .9, 0, -.1, 0, 0xf7f5ea, { seg: 14 }); k.cyl(.345, .345, .42, 0, -.1, 0, 0x2f7a4a, { seg: 14 }); k.cyl(.13, .26, .26, 0, .48, 0, 0xf7f5ea, { seg: 12 }); k.cyl(.15, .15, .16, 0, .66, 0, 0x2f7a4a, { seg: 12 }); },
  penny: k => { k.ball([.40, .72, .05], 0, 0, 0, 0xb8683a, { seg: 18 }); k.ball([.33, .62, .06], 0, 0, .012, 0xcf7d4a, { seg: 18 }); k.box(.16, .5, .06, 0, -.02, .05, 0xb8683a); k.box(.42, .1, .06, 0, .06, .05, 0xb8683a); },
};
export function itemGeo(id) { const k = new Kit(); ITEM_GEO[id](k); return k.done(); }
export function chunkGeo() { const k = new Kit(); k.box(1.3, .12, .28, 0, 0, 0, 0xffffff, { tint: true }); return k.done(); }

/* ------------------------------------------------ up close: chains, and the clearance rack ------------------------------------------------ */
export function potGeo() { const k = new Kit(); soupPot(k, 0); return k.done(); }
export function hookGeo() { // a grapnel lying on the boards: chain end at 0, flukes at +z
  const k = new Kit(), c = 0x565b66, d = 0x6c727e; k.tor(.030, .009, 0, 0, -.012, d, { r: [0, PI / 2, 0], seg: 12 }); rod(k, [0, 0, .012], [0, 0, .30], .013, .017, c); k.ball(.026, 0, 0, .30, d, { seg: 9 });
  for (const [x, y] of [[0, -1], [0, 1], [1, .15], [-1, .15]]) { const P = [[0, .30], [.085, .335], [.135, .275], [.140, .175]].map(([r, z]) => [x * r, y * r, z]); rod(k, P[0], P[1], .014, .013, c); rod(k, P[1], P[2], .013, .011, c); rod(k, P[2], P[3], .012, .002, d); k.ball(.0135, ...P[1], c, { seg: 7 }); k.ball(.0125, ...P[2], c, { seg: 7 }); }
  return k.done();
}
export const LINK = .150; // length of chain in one copy
export function linkGeo() { const k = new Kit(), g = new THREE.TorusGeometry(1, .28, 4, 7); for (const [y, r] of [[0, 0], [-.075, PI / 2]]) k.add(g, 0, y, 0, r ? 0x5d636e : 0x767c88, { r: [0, r, 0], s: [.026, .046, .026] }); return k.done(); }
export function sawGeo() { const k = new Kit(), c = 0xd5dce2; k.box(.105, .46, .006, 0, 0, 0, c); for (let i = 0; i < 11; i++) k.box(.026, .026, .006, .053, -.20 + i * .042, 0, 0xeef3f6, { r: [0, 0, PI / 4] }); return k.done(); }
export function rackGeo() { // a red shopping basket on ropes. Long side along z; the player stands at +x or -x
  const k = new Kit(), red = 0xd63a2c, dk = 0xa52a1f, L = .54, W = .27, H = .135; k.box(W, .010, L, 0, .005, 0, dk);
  for (const s of [-1, 1]) { k.box(.018, .022, L + .02, s * W / 2, H, 0, red); k.box(.012, .020, L, s * W / 2, .012, 0, red); for (let i = 0; i < 10; i++) k.box(.009, H, .024, s * W / 2, H / 2, (i - 4.5) * .054, i % 2 ? red : dk); k.box(W + .02, .022, .018, 0, H, s * L / 2, red); k.box(W, .020, .012, 0, .012, s * L / 2, red); for (let i = 0; i < 5; i++) k.box(.024, H, .009, (i - 2) * .054, H / 2, s * L / 2, i % 2 ? red : dk); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) rod(k, [x * W / 2, H, z * L / 2], [0, .66, 0], .0045, .0045, 0xd9c08c, { seg: 5 }); k.tor(.020, .006, 0, .675, 0, 0x767c88, { seg: 10 });
  for (const s of [-1, 1]) k.box(.010, .085, .40, s * (W / 2 + .028), H - .030, 0, 0xf6cf4a, { r: [0, 0, s * .42] });
  return k.done();
}
export const JUNK_GEO = {
  globe: k => { // "it doesn't snow in there. It's sand."
    k.cyl(.041, .047, .028, 0, .014, 0, 0x6b3a22, { seg: 16 }); k.cyl(.0485, .0485, .006, 0, .005, 0, 0xe2b23c, { seg: 16 }); k.cyl(.043, .043, .004, 0, .029, 0, 0xe2b23c, { seg: 16 }); k.dome([.044, .016, .044], 0, .030, 0, 0xffffff, { seg: 12 });
    k.cyl(.014, .021, .030, -.008, .056, -.004, 0xc4552e, { seg: 8 }); k.cyl(.0145, .0145, .006, -.008, .062, -.004, 0xe08a52, { seg: 8 }); k.cyl(.008, .011, .018, .016, .050, .004, 0xb84a28, { seg: 7 }); k.cyl(.0028, .0030, .022, .004, .052, .024, 0x3f7d45, { seg: 6 }); for (const s of [-1, 1]) k.cyl(.0022, .0022, .010, .004 + s * .006, .056, .024, 0x3f7d45, { seg: 5 });
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .012 + (i % 5) * .007; k.box(.0034, .0034, .0034, Math.cos(a) * r, .058 + (i * 7 % 11) * .0052, Math.sin(a) * r, 0xffffff, { r: [i, i * 2, 0] }); } },
  cactus: k => {
    const g = 0x4a8f52, d = 0x3d7a45; k.cyl(.046, .034, .058, 0, .029, 0, 0xbf6238, { seg: 14 }); k.cyl(.050, .050, .015, 0, .060, 0, 0xcf7347, { seg: 14 }); k.cyl(.042, .042, .004, 0, .068, 0, 0x4a3324, { seg: 12 });
    for (let i = 0; i < 9; i++) { const a = i * PI / 4.5; k.cyl(.0085, .0095, .150, Math.cos(a) * .0215, .140, Math.sin(a) * .0215, i % 2 ? g : d, { seg: 5 }); } k.ball([.030, .026, .030], 0, .214, 0, g, { seg: 10 }); k.ball(.012, .004, .242, .002, 0xff6fae, { seg: 7 }); k.ball(.007, .004, .250, .004, 0xffd84a, { seg: 6 });
    for (const [s, y, h] of [[-1, .120, .062], [1, .150, .050]]) { rod(k, [s * .020, y, 0], [s * .056, y + .006, 0], .012, .012, d); k.ball(.0135, s * .057, y + .007, 0, g, { seg: 7 }); rod(k, [s * .057, y + .006, 0], [s * .059, y + h, 0], .013, .0125, g); k.ball(.0128, s * .059, y + h, 0, g, { seg: 7 }); }
    for (let i = 0; i < 30; i++) { const a = i * 2.4, y = .080 + i * .0045; k.box(.013, .0016, .0016, Math.cos(a) * .036, y, Math.sin(a) * .036, 0xfff6d8, { r: [0, -a, .25] }); } },
  ranch: k => {
    k.cyl(.090, .071, .165, 0, .0825, 0, 0xf1f2ee, { seg: 18 }); k.cyl(.0868, .0785, .074, 0, .086, 0, 0x2f7a4a, { seg: 18 }); k.tor(.090, .0055, 0, .165, 0, 0xd8dbd6, { r: [PI / 2, 0, 0], seg: 20 }); k.cyl(.083, .083, .004, 0, .163, 0, 0x9aa09a, { seg: 18 });
    k.tor(.092, .0036, 0, .160, 0, 0x8a9098, { arc: PI, seg: 16 }); k.cyl(.0085, .0085, .055, 0, .2525, 0, 0xc4261d, { r: [0, 0, PI / 2], seg: 8 }); },
};
export function junkGeo(id) { const k = new Kit(); JUNK_GEO[id](k); return k.done(); }
export function blobGeo() { const k = new Kit(); k.ball(1, 0, 0, 0, 0xfffbf0, { seg: 12 }); return k.done(); } // ranch, at rest or in flight
export function glassGeo() { return new THREE.SphereGeometry(.0505, 18, 12); }
