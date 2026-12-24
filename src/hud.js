// All the words: park signs, balloon signs, score pop-ups, markers, and the headset's subtitles.
import { THREE, U, V, clamp, lerp, smooth } from './core.js';
import { rim, ranch, rocks, WATER } from './world.js';
import { WAVES } from './game.js';
import { Letters, layout } from './fx.js';
import { tx } from './rifle.js';
import * as M from './models.js';

const rgb = h => [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]; // lettering skips the lighting, so plain screen colours
const YEL = rgb(0xf6cf4a), CRM = rgb(0xf6ecd2), INK = rgb(0x2a1a10), RED = [1, .16, .08], _a = V(), _b = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const NAMES = { barb: 'BARB', captain: 'RANCHBEARD', pirate: 'PIRATE', bro: 'KYLE', santa: 'SANTA' };
export class Hud {
  constructor(scene, game, rifle) {
    this.g = game; this.r = rifle; this.still = new Letters(760, { order: 52 }); this.dyn = new Letters(620, { order: 53 }); this.top = new Letters(620, { depth: false, order: 80, fog: false }); scene.add(this.still.mesh, this.dyn.mesh, this.top.mesh); this.yaw = 0; this.last = ''; this.wrapCache = {};
  }
  billboard(p, eye, s, out = _m) { _z.copy(eye).sub(p); const d = _z.length() || 1; _z.divideScalar(d); _x.set(_z.z, 0, -_z.x).normalize(); if (!(_x.lengthSq() > .5)) _x.set(1, 0, 0); _y.crossVectors(_z, _x); const k = s; out.makeBasis(_x.clone().multiplyScalar(k), _y.clone().multiplyScalar(k), _z).setPosition(p); return d; }
  signs(flat) { // park signs: rebuilt only when something on them changes
    const g = this.g, key = [g.mode, g.wave, g.score, g.mult(), g.ranch, g.diffName, flat].join(); if (key === this.last && !g.dirty) return; this.last = key; g.dirty = false; const s = this.still, S = rim.signs; s.begin();
    const m = S.score, w = g.mode === 'boss' ? 'FINAL WAVE' : g.wave < 0 ? 'NO PIRATES (YET)' : `WAVE ${Math.min(g.wave + 1, WAVES.length)} OF ${WAVES.length + 1}`; s.text(tx(w), m, .068, YEL, 1, 0, 0, 0, .245); s.rect(m, 0, .195, .82, .005, YEL, .8); s.text(tx('SCORE', 0), m, .046, CRM, 1, 0, 0, -.42, .125); s.text(tx(g.score.toLocaleString('en-US'), 1), m, .092, YEL, 1, 0, 0, .43, .105); s.text(tx('BEST', 0), m, .046, CRM, 1, 0, 0, -.42, .012); s.text(tx((g.best[g.diffName] || 0).toLocaleString('en-US'), 1), m, .060, CRM, 1, 0, 0, .43, .010); s.text(tx('STREAK', 0), m, .046, CRM, 1, 0, 0, -.42, -.085); s.text(tx(`x${g.mult()}`, 1), m, .060, CRM, 1, 0, 0, .43, -.087); s.rect(m, 0, -.150, .82, .005, YEL, .8); s.text(tx('NOT RESPONSIBLE FOR FALLING'), m, .040, CRM, 1, 0, 0, 0, -.215);
    const h = S.how, L = flat ? ['Drag or move the mouse to aim', 'SCOPE button or right-click', 'Hold BREATH or Shift: steady, slow', 'FIRE button or left-click', 'Mouse wheel: zoom'] : ['Put your eye right up to the scope', 'Squeeze halfway: hold your breath', 'Squeeze all the way: bang', 'Stick up or down: zoom', 'Free hand on the barrel: steadier']; s.text(tx('HOW TO SNIPE'), h, .100, YEL, 1, 0, 0, 0, .375); s.rect(h, 0, .305, .98, .006, YEL, .8); L.forEach((t, i) => { s.text(tx(String(i + 1)), h, .062, YEL, 1, 0, 0, -.50, .225 - i * .118); s.text(tx(t, 0), h, .054, CRM, 1, 0, 0, -.44, .225 - i * .118); }); s.text(tx('Aim ahead of the boat. Red barrels explode.'), h, .047, YEL, 1, 0, 0, 0, -.395);
    s.text(tx('GIFT SHOP'), S.shop, .95, YEL, 1); s.text(tx('NO REFUNDS\nNO RESTROOMS'), S.shop2, .19, INK, 1);
    s.text(tx('PHANTOM RANCH'), ranch.sign, 1.95, YEL, 1); for (const k of rocks) s.text(tx('PLEASE DO NOT\nSHOOT ROCK'), k.sign, .78, INK, 1);
    { const L2 = rim.letters, W = [.93, .91, .84], q = 15; let x = -46; for (const [c, f, col, up] of [['Y', 1, [.85, .07, .05], 1.35], ['A', 0, W, 1], ['R', 0, W, 1], ['R', 1, [.85, .07, .05], 1.25], ['I', 0, W, 1], ['Z', 0, W, 1], ['O', 0, W, 1], ['N', 0, W, 1], ['A', 0, W, 1]]) { const l = tx(c, 0, f); s.text(l, L2, q * up, col, 1, 0, .03, x, 0); x += l.w * q * up + 1.6; } }
    s.end();
  }
  frame(real, eye, look, flat, aspect) {
    const g = this.g, r = this.r, d = this.dyn, t = this.top, sc = clamp(r.scoped * 1.4); this.signs(flat); d.begin(); t.begin();
    // balloon signs
    for (const s of g.signs) { if (s.off || (s.picked && s.gone > .9)) continue; _m.copy(s.m).multiply(_m2.makeTranslation(0, 0, .085)); if (s.item) { d.text(tx(s.big), _m, Math.min(.40, 3.8 / layoutW(s.big)), YEL, 1, 0, 0, 0, .74); d.text(tx(s.small, 0), _m, Math.min(.295, 2.62 / tx(s.small, 0).w), CRM, 1, 0, 0, -.68, -.28); } else { d.text(tx(s.big), _m, .74, YEL, 1, 0, 0, 0, .52); d.text(tx(s.small), _m, .33, CRM, 1, 0, 0, 0, -.50); } }
    // the bachelor party's banner, and the name on the ship
    for (const b of g.boats) if (b.k === 'bros') { _a.set(0, 3.0, -1.6).applyMatrix4(b.m); const yaw = Math.atan2(eye.x - _a.x, eye.z - _a.z); let a = b.yaw; if (Math.cos(yaw - a) < 0) a += Math.PI; _m.makeRotationY(a).setPosition(_a); d.rect(_m, 0, 0, 3.9, 1.35, [1, 1, 1], 1); _m.multiply(_m2.makeTranslation(0, 0, .04)); d.text(tx("KYLE'S\nLAST SAIL"), _m, .60, [.9, .08, .36], 1); }
    if (g.ship) { _m.makeRotationY(Math.PI / 2).setPosition(M.PORT_X + .58, 5.9, -2).premultiply(g.ship.m); d.text(tx('THE SOGGY CROUTON', .5, 1), _m, 1.75, YEL, 1, .10, .02); }
    if (g.result) this.board(d, g.result, flat, aspect); if (!r.hide) { _m.makeRotationY(Math.PI / 2).setPosition(.0275, -.10, -.02).premultiply(r.group.matrixWorld); d.text(tx('$4.99'), _m, .021, [.75, .1, .05], 1, 0, 0, 0, 0); _m.makeRotationY(Math.PI / 2).setPosition(.0262, .008, .235).premultiply(r.group.matrixWorld); d.text(tx('NO REFUNDS'), _m, .024, [.93, .78, .42], 1); _m.makeRotationY(-Math.PI / 2).setPosition(-.0262, .008, .30).premultiply(r.group.matrixWorld); d.text(tx('NO REFUNDS'), _m, .018, [.93, .78, .42], 1); } d.end();

    /* ---- drawn over everything ---- */
    const narrow = flat && aspect < .8, big = flat ? (narrow ? .8 : 1) : 1;
    if (g.title) { const T = g.title, a = smooth(0, .35, T.t) * (1 - smooth(3.4, 4.3, T.t)), k = 1 + .25 * (1 - smooth(0, .3, T.t)); _a.copy(look).setY(0).normalize().multiplyScalar(14).add(eye).setY(eye.y + (narrow ? 2.6 : 2.0)); this.billboard(_a, eye, k * big); t.text(tx(T.a), _m, .62, CRM, a, .16, 0, 0, 1.15); t.text(layoutC(T.b, 1, narrow ? 9 : 40), _m, narrow ? 1.05 : 1.30, YEL, a, .14, .02, 0, narrow ? -.35 : 0); }
    if (sc < .9) for (const p of g.pops) { _a.set(p.x, p.y, p.z); const dist = Math.max(3, _a.distanceTo(eye)); _a.y += p.rise * dist * .022; this.billboard(_a, eye, dist * (p.big ? .040 : .029) * (flat ? 1.15 : 1)); t.text(tx(p.str), _m, 1, p.col, p.a * (1 - sc), .17); }
    if (sc < .6 && ['wave', 'boss'].includes(g.mode)) {
      const bobb = Math.sin(U.uReal.value * 5) * .15; for (const b of g.boats) { if (b.k === 'bros' || b.sink || !b.crew.some(c => c.ok)) continue; _a.copy(b.pos).setY(b.pos.y + (b.k === 'sloop' ? 14 : 5.2)); const dist = _a.distanceTo(eye); this.billboard(_a, eye, dist * .021); t.text(tx('\u25BC'), _m, 1, b.stolen ? [1, .8, .2] : RED, .9 * (1 - sc), .16, 0, 0, .35 + bobb); if (b.stolen) t.text(tx('HAS RANCH'), _m, .8, [1, .8, .2], .95, .16, 0, 0, 1.55 + bobb); }
      const threat = []; for (const x of g.balls) if (!x.small) threat.push([x.pos, x.big ? 'SHOOT IT' : '']); for (const p of g.parrots) if (p.t > 0 && p.mode === 'in') threat.push([p.pos, '']); for (const c of g.climbers) if (c.ok) threat.push([c.head, c.state === 'saw' ? 'SAWING!' : '']);
      for (const [p, str] of threat) { const dist = Math.max(1.5, p.distanceTo(eye)); _b.copy(p).sub(eye).normalize(); const cos = _b.dot(look); if (cos > .72) { this.billboard(_a.copy(p), eye, dist * .030); t.text(tx('\u25BC'), _m, 1, [1, .75, .1], .95, .18, 0, 0, 1.0 + bobb); if (str) t.text(tx(str), _m, .8, [1, .75, .1], .95, .18, 0, 0, 2.1); } else { // point toward trouble you can't see
          const f = look, up = Math.abs(f.y) > .97 ? _x.set(0, 0, f.y > 0 ? 1 : -1).clone() : V(0, 1, 0), rt = V().crossVectors(f, up).normalize(), u2 = V().crossVectors(rt, f), px = _b.dot(rt), py = _b.dot(u2), l = Math.hypot(px, py) || 1, rr = flat ? (narrow ? .20 : .34) : .34; _a.copy(eye).addScaledVector(f, 1.2).addScaledVector(rt, px / l * rr * 1.2).addScaledVector(u2, py / l * rr * 1.2); const an = Math.atan2(px, -py); _m.makeBasis(rt, u2, f.clone().negate()).multiply(_m2.makeRotationZ(an)).setPosition(_a); t.text(tx('\u25BC'), _m, .085, [1, .75, .1], .75 + .25 * bobb * 6, .18); } }
    }
    if (g.ship && ['ports', 'grand', 'load', 'fly'].includes(g.ship.phase) && sc < .9) { const b = g.ship, n = b.phase === 'ports' ? 6 : b.phase === 'grand' ? 4 : 3, left = b.phase === 'ports' ? b.ports.filter(p => !p.dead).length : b.phase === 'grand' ? b.ghp : b.rbhp; _a.set(0, -21, -78); const dist = _a.distanceTo(eye); this.billboard(_a, eye, dist * .026); t.text(tx(b.phase === 'ports' ? 'THE SOGGY CROUTON' : b.phase === 'grand' ? 'THE GRAND CANNON' : 'CAPTAIN RANCHBEARD', .5, 1), _m, 1.7, CRM, 1 - sc, .15, .02, 0, 1.35); for (let i = 0; i < n; i++) { t.rect(_m, (i - (n - 1) / 2) * 1.5, 0, 1.32, .52, [0, 0, 0], .55 * (1 - sc)); if (i < left) t.rect(_m, (i - (n - 1) / 2) * 1.5, 0, 1.2, .40, [1, .30, .12], 1 - sc); } }
    // the shop and the menu are straight ahead; say so if you're facing the wrong way
    if (g.signs.length && !g.signs[0].off && !g.signs.some(s => s.gone) && look.z > -.62) { const f = look, rt = V().crossVectors(f, V(0, 1, 0)).normalize(), u2 = V().crossVectors(rt, f), sgn = rt.z < 0 ? 1 : -1; _m.makeBasis(rt, u2, f.clone().negate()).multiply(_m2.makeRotationZ(sgn * Math.PI / 2)).setPosition(_a.copy(eye).addScaledVector(f, 1.2).addScaledVector(rt, sgn * (narrow ? .22 : .40))); t.text(tx('\u25BC'), _m, .10, YEL, .8 + bob2() * .2, .18); _m.makeBasis(rt, u2, f.clone().negate()).setPosition(_a.addScaledVector(rt, -sgn * .02).addScaledVector(u2, -.10)); t.text(tx(g.mode === 'shop' ? 'GIFT SHOP' : 'THIS WAY'), _m, .042, YEL, 1, .18); }
    // where the barrel points when you're not in the scope
    if (sc < .7 && g.aimP && !r.hide && g.fallT < 0) { const dist = Math.max(2, g.aimP.distanceTo(eye)); this.billboard(_a.copy(g.aimP), eye, dist * .013); t.text(tx('\u25C6'), _m, 1, RED, .85 * (1 - sc), .22, 0, 0, 0); }
    if (!flat) this.subtitles(t, real, eye, look); t.end();
  }
  subtitles(t, real, eye, look) { // hangs low in view and drifts after your gaze
    const g = this.g, y = Math.atan2(look.x, -look.z); let dy = y - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (Math.abs(dy) > .35 || this.drift) { this.drift = Math.abs(dy) > .04; this.yaw += dy * (1 - Math.exp(-3.2 * real)); } const l = g.line; if (!l || !l.who || this.r.scoped > .5) return; const D = 1.7; _a.set(Math.sin(this.yaw) * D, -.62, -Math.cos(this.yaw) * D).add(eye); this.billboard(_a, eye, 1); const L = layoutC(l.text, 0, 21), s = .062, w = L.w * s + .10, h = L.h * s + .05; t.rect(_m, 0, 0, w, h, [.03, .02, .02], .62); t.text(tx(NAMES[l.who] || '', 0), _m, .038, YEL, 1, .16, 0, -w / 2 + .01, h / 2 + .026); t.text(L, _m, s, [1, 1, 1], 1);
  }
  board(d, R, flat, aspect) { // the results, on the biggest sign in the park
    const n = flat && aspect < .8, k = smooth(0, .6, R.t), z = n ? -13 : -10.5; _m.makeRotationX(0).setPosition(0, lerp(-9, 2.75, k), z); d.rect(_m, 0, 0, 7.5, 4.9, rgb(0x3a2210), 1); _m.multiply(_m2.makeTranslation(0, 0, .02)); d.rect(_m, 0, 0, 7.2, 4.6, rgb(0x6a4226), 1); _m.multiply(_m2.makeTranslation(0, 0, .02));
    d.text(tx(R.won ? 'THE RANCH IS SAFE' : this.g.why === 'ranch' ? 'OUT OF RANCH' : 'OUT OF FLOOR', .5, 1), _m, .86, YEL, 1, 0, .02, 0, 1.68); d.rect(_m, 0, 1.12, 6.5, .03, YEL, .8); R.rows.forEach(([a, b], i) => { const x = i % 2 ? .25 : -3.3, y = .72 - (i >> 1) * .56; d.text(tx(a, 0), _m, .235, CRM, 1, 0, 0, x, y); d.text(tx(String(b), 1), _m, .36, i ? CRM : YEL, 1, 0, 0, x + 3.05, y); }); d.rect(_m, 0, -.82, 6.5, .03, YEL, .8); d.text(tx(R.rec ? 'NEW BEST! YOUR RANK:' : 'YOUR RANK:'), _m, .22, CRM, 1, 0, 0, 0, -1.10); d.text(tx(R.rank), _m, Math.min(.56, 6.6 / layoutW(R.rank)), YEL, 1, 0, 0, 0, -1.66);
  }
}
const bob2 = () => Math.sin(U.uReal.value * 5);
export const scopeSay = g => (g.line?.who ? layoutC(g.line.text, 0, 17) : null);
const wc = {}; const layoutW = s => (wc[s] ??= layout(s).w); const lc = new Map(); const layoutC = (s, f, w) => { const k = f + '|' + w + '|' + s; let l = lc.get(k); if (!l) { if (lc.size > 200) lc.clear(); lc.set(k, l = layout(s, { f, width: w })); } return l; };
