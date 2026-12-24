// The fight at your feet: pirates who climb chains up to your floor, and the clearance rack you fight them off with.
import { THREE, U, GLSL, V, Q, UP, clamp, lerp, damp, smooth, rand, pick, Pool, solidMat } from './core.js';
import { PLANK_W, FRONT, wallZ } from './world.js';
import * as M from './models.js';
import { audio, voices } from './audio.js';

const PI = Math.PI, SC = 1.15, GAP = 2.35, LOW = -118, PEEK = -1.42, SAW = -1.94, G = 12;
const HOME = FRONT - .27, EDGE = FRONT - .085, CUT = FRONT + .21; // where a climber hangs, where his chain hangs, where he saws
const wall = (x, y) => wallZ(x, Math.max(y, -156)), bodyZ = (x, y) => Math.min(HOME, wall(x, y) - .48), chainZ = (x, y) => Math.min(EDGE, wall(x, y) - .28);
const _a = V(), _b = V(), _c = V(), _d = V(), _q = Q(), _q2 = Q(), _s = V(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _mt = new THREE.Matrix4(), _e = new THREE.Euler();

// h: middle of the thing above its base. grip: where a hand holds it. back: seconds until Barb puts out another.
export const JUNK = {
  globe: { h: .06, grip: .028, back: 1.1, toss: 'snow globe', kill: 'SOUVENIR', barb: 'j10', yell: ['gl1'] },
  cactus: { h: .12, grip: .036, back: 1.7, toss: 'cactus', kill: 'PRICKLY', barb: 'j8', yell: ['ct1', 'ct2'] },
  ranch: { h: .09, grip: .2525, back: 15, toss: 'ranch', kill: 'DRESSED', barb: 'j9', yell: ['rn1'] },
};
const KINDS = ['globe', 'cactus', 'ranch'], SLOT = [-.175, -.005, .165], PEEKS = ['pk1', 'pk2', 'pk3', 'pk4', 'pk5', 'pk6', 'pk7'];
const COMBO = [null, null, ['BUY ONE, GET ONE FREE', 150, 'j5'], ['BULK DISCOUNT', 300, 'j6'], ['EVERYTHING MUST GO', 500, 'j6']];

const glassMat = () => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: GLSL + /* glsl */`varying vec3 vN, vW; void main() { mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); vW = w.xyz; vN = mat3(m) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: GLSL + /* glsl */`varying vec3 vN, vW; void main() { vec3 N = normalize(vN), v = normalize(cameraPosition - vW), r = reflect(-v, N); float f = pow(1. - max(dot(N, v), 0.), 2.2), s = pow(max(dot(r, uSun), 0.), 90.); vec3 c = mix(vec3(.55, .72, .95), vec3(.95, .82, .70), r.y * .5 + .5) * (uAmb * .55); gl_FragColor = vec4(tone(c * (.10 + f * .85) + uSunC * s * 2.), clamp(.10 + f * .62 + s, 0., 1.)); }` });

export class Deck {
  constructor(g) {
    this.g = g; const inst = solidMat({ anim: 'inst' }), add = (geo, n, mat = inst) => { const p = new Pool(geo, mat, n); g.scene.add(p.mesh); return p; };
    this.P = { hook: add(M.hookGeo(), 9), link: add(M.linkGeo(), 300), pot: add(M.potGeo(), 26), saw: add(M.sawGeo(), 7), globe: add(M.junkGeo('globe'), 9), cactus: add(M.junkGeo('cactus'), 16), ranch: add(M.junkGeo('ranch'), 6), blob: add(M.blobGeo(), 70), glass: add(M.glassGeo(), 9, glassMat()) }; this.P.glass.mesh.renderOrder = 57;
    this.rack = new THREE.Group(); this.rack.add(new THREE.Mesh(M.rackGeo(), solidMat())); this.rack.visible = false; g.scene.add(this.rack);
    this.close = [this.rack, ...['hook', 'saw', 'globe', 'cactus', 'ranch', 'blob', 'glass'].map(k => this.P[k].mesh)]; // never worth drawing through the scope
    this.at = V(-.5, 2.3, 0); this.side = -1; this.used = 0; this.time = 0; this.met = false; this.potTold = 0; this.hooks = []; this.reset();
  }
  reset() {
    this.clear(); this.hooks = []; this.junk = []; this.blobs = []; this.pots = []; this.held = null; this.lean = { k: 0, t: 0, c: null, at: V() };
    this.want = false; this.out = 0; this.slots = KINDS.map(k => ({ k, t: 0, drop: 1 })); this.near = -1; this.cool = 0; this.scold = 0; this.warn = -1; this.turn = 0; this.lines = {};
  }
  clear() { for (const h of this.hooks) { h.sawH?.stop(); h.sawH = null; if (h.state === 'fly') h.state = 'gone'; if (h.state === 'set') { for (const c of h.crew) if (c.ok) this.tumble(c); this.slip(h); } } }
  busy() { return this.hooks.some(h => h.state !== 'gone'); }
  hot() { return this.hooks.some(h => h.state === 'set' && h.crew.some(c => c.ok && c.y > -14)); } // cannons go easy while their friends are on the chain
  sway(h, y) { return Math.sin(this.time * 1.05 + h.phase + y * .035) * Math.min(.16, Math.max(0, -y - 3) * .006); }

  /* ------------------------------------------------ hooks and climbers ------------------------------------------------ */
  hook(n, o = {}) {
    const g = this.g; if (!['wave', 'boss'].includes(g.mode)) return; const open = g.planks.filter(p => p.ok && !this.hooks.some(h => h.p === p && h.state !== 'gone')); if (!open.length) return;
    // a board next to you, usually on your free side, so you can get at them. Never the one under your feet unless it is all you have
    const home = g.home(), want = p => Math.abs(Math.abs(p.x - g.head.x) - .45) + (p === home ? 3 : 0) + (p.aimed ? .8 : 0) + ((p.x - g.head.x) * this.side < 0 ? .22 : 0) + rand(.35), p = open.map(p => [want(p), p]).sort((a, b) => a[0] - b[0])[0][1], x = p.x + .072, s = Math.random() < .5 ? -1 : 1;
    p.aimed = true; this.hooks.push({ p, x, n, state: 'fly', t: 0, cut: 0, crew: [], fell: 0, phase: rand(6.28), pace: o.pace || 1, spin: 0, v: 0, at: V(x + s * 2, -40, FRONT - 6), p0: V(x + s * 2, -40, FRONT - 6), p1: V(x + s * 1.2, 6, FRONT - 5), p2: V(x, 2.6, FRONT - .7), end: V(x, .046, FRONT + .015) });
    audio.play('swing', { pos: _a.set(x, -1, -2), vol: .8, near: true, ref: 4 });
  }
  land(h) {
    const g = this.g; h.state = 'set'; h.t = 0; h.at.copy(h.end); h.spin = 0; h.p.wob = 1; g.shake = Math.max(g.shake, .35); g.buzz(.7, 90, 'both'); g.fx.splinters(_a.set(h.x, .03, FRONT + .25)); audio.play('clang', { pos: h.at, vol: 1, near: true, ref: 4 });
    for (let i = 0; i < h.n; i++) { const c = g.addCrew(null, 0, 0, 0, 0, 9, { hat: M.HAT.pot, sc: SC }); Object.assign(c, { climb: true, pot: true, hook: h, y: LOW - i * 9, state: 'up', st: 0, leg: 0 }); g.climbers.push(c); h.crew.push(c); this.place(c); }
    if (!this.want) { this.want = true; g.after(.5, () => audio.play('squeak', { pos: this.at, vol: .5, near: true, ref: 3 })); }
    if (!this.met) { this.met = true; h.pace = .78; voices.say('j1', 2, .3); voices.queue.push({ id: 'j2', prio: 2, gap: .5 }); } else voices.say(['j13', 'j14', 'j13'], 1, .2);
    g.after(3.5, () => { if (h.state === 'set') voices.shout('hv1', _a.set(h.x, -9, HOME), .5, false); });
  }
  climb(h, dt) {
    const g = this.g; if (!h.p.ok) return this.ownGoal(h); let above = null, live = 0;
    for (const c of h.crew) {
      if (!c.ok) { if (!c.done) this.domino(h, c); continue; } live++; if (c.due) { above = c; continue; } c.st += dt;
      if (c.state === 'up') {
        const v = g.D.climb * h.pace * (.5 + .68 * Math.abs(Math.sin(c.t * 3.4))) * (1 + Math.max(0, -c.y - 12) * .035); c.y = Math.min(c.y + v * dt, above ? above.y - GAP : PEEK);
        if (!above && c.y >= PEEK - .001) { c.state = 'peek'; c.st = 0; c.act = 10; voices.shout(this.once(PEEKS), c.head, .62, false); g.buzz(.25, 60, 'both'); }
      } else if (c.state === 'peek') { if (c.st > 2.1) { c.state = 'duck'; c.st = 0; c.act = 11; } }
      else if (c.state === 'duck') { c.y = damp(c.y, SAW, 8, dt); if (c.st > .45) { c.state = 'saw'; c.st = 0; if (!h.sawH) audio.play('saw', { pos: _a.set(h.p.x, -.05, CUT), vol: .9, ref: 4, near: true }).then(s => { if (h.state === 'set') h.sawH = s; else s?.stop(); }); if (this.time > this.warn) { this.warn = this.time + 13; voices.say('h1', 2); } } }
      else {
        c.y = SAW + Math.sin(this.time * 14) * .012; h.cut += dt / g.D.saw; const x = this.cutX(h); if (Math.random() < dt * 34) g.puffs.add('chip', _a.set(x + rand(-.02, .02), .02, CUT), _b.set(rand(-.5, .5), rand(.4, 1.5), rand(-.6, .3)), { size: rand(.008, .022), life: .7, col: [.85, .65, .4], g: 6 });
        if (h.p === g.home() || Math.random() < .4) g.buzz(.12, 30, 'both'); if (h.cut >= 1) return this.snap(h);
      }
      above = c;
    }
    if (!live) this.slip(h);
  }
  cutX(h) { return h.p.x + PLANK_W * .47 * (clamp(h.cut) * 2 - 1); }
  once(list) { const k = list.join(); let left = this.lines[k]; if (!left?.length) left = this.lines[k] = [...list]; return left.splice((Math.random() * left.length) | 0, 1)[0]; }
  // whoever falls takes everybody underneath along
  domino(h, c) {
    c.done = true; h.fell++; if (['saw', 'duck'].includes(c.state)) { h.sawH?.stop(); h.sawH = null; }
    for (const b of h.crew.slice(h.crew.indexOf(c) + 1)) if (b.ok && !b.due) { b.due = true; this.g.after(Math.sqrt(Math.max(.03, 2 * (c.y - b.y) / 13)), () => { if (b.ok) this.knock(b, c.coat ? 'ranch' : 'domino', true); }); }
  }
  knock(c, how, chained = false) {
    const g = this.g, h = c.hook, J = JUNK[how]; if (!c.ok) return; if (this.lean.t > 0) this.lean.t = Math.max(this.lean.t, .85); const n = h.fell + 1, combo = chained || h.fell ? COMBO[Math.min(4, n)] : null;
    g.kill(c, V(rand(-1.3, 1.3), chained ? rand(-4, -1) : 2.4, -rand(1.5, 2.6)), { quiet: true, label: chained ? 'GET DOWN' : J?.kill || 'BONK' });
    if (how === 'ranch') { c.act = 12; c.coat = .94; c.spin *= .35; c.flash = 0; } if (how === 'cactus') c.cactus = true; if (c.pot && how !== 'ranch') this.unpot(c, _d.set(0, -1, 0), true);
    if (combo) { g.score += Math.round(combo[1] * g.D.mul); g.dirty = true; if (h.tag && g.pops.includes(h.tag)) Object.assign(h.tag, { str: combo[0], t: 0, rise: 0 }); else { g.pop(_a.set(h.x, .55, HOME), combo[0], [.55, 1, .75], true); h.tag = g.pops[g.pops.length - 1]; } }
    voices.shout(this.once(how === 'ranch' ? (chained ? ['rn2', 'rn3'] : ['rn1']) : chained ? ['dm1', 'dm2', 'y21', 'sc1', 'y13'] : J ? J.yell : ['sc1', 'sc2', 'sc3', 'y19']), c.body, .8, false);
    if (chained && !h.crew.some(b => b.ok)) g.after(.8, () => voices.say(combo ? combo[2] : 'j5', 1)); else if (!chained && J && h.crew.length === 1 && (this.lines[J.barb] = (this.lines[J.barb] || 0) + 1) < 3) g.after(.9, () => voices.say(J.barb, 1));
  }
  tumble(c, vy = .5) { c.ok = false; c.done = true; c.fly = true; c.act = 5; c.pos.setFromMatrixPosition(c.m); c.q.setFromRotationMatrix(_m.extractRotation(c.m)); c.vel.set(rand(-.6, .6), vy, -rand(.8, 1.6)); c.ax.set(1, rand(-.3, .3), 0).normalize(); c.spin = rand(1.5, 3); c.t = 0; }
  slip(h) { if (h.state === 'gone') return; h.state = 'gone'; h.t = 0; h.v = 0; h.p.aimed = false; h.sawH?.stop(); h.sawH = null; audio.play('chain', { pos: h.at, vol: .5, near: true, ref: 4 }); }
  ownGoal(h) { const g = this.g; if (g.mode === 'fall') { for (const c of h.crew) if (c.ok) this.tumble(c); } else if (h.crew.some(c => c.ok)) { g.pop(_a.set(h.x, .5, HOME), 'FRIENDLY FIRE', [1, .6, .25], true); for (const c of h.crew) if (c.ok) this.knock(c, 'domino', true); } this.slip(h); }
  snap(h) {
    const g = this.g, x = h.x; for (const c of h.crew) if (c.ok) this.tumble(c); this.slip(h); h.v = 1; g.breakPlank(h.p, true);
    g.pop(_a.set(x, .4, -1.2), 'HE SAWED HIS OWN PLANK', [1, .85, .3]); voices.shout(pick(['y21', 'y20']), _a.set(x, -1, -1), .8, false); if (g.mode !== 'fall') g.after(2.2, () => voices.say('j12', 1));
  }
  // bullets bounce off a soup pot, once
  deflect(c, d) { if (!c.climb || !c.pot || c.state === 'peek') return false; this.unpot(c, d); if (this.potTold++ < 2) voices.say('j3', 2, .3); else if (Math.random() < .7) voices.shout(this.once(['pt1', 'pt2', 'pt3']), c.head, .8); return true; }
  unpot(c, d, gently = false) { const g = this.g; c.pot = false; c.hat = M.HAT.none; this.pots.push({ p: c.top.clone(), v: V(d.x * 3 + rand(-1.4, 1.4), gently ? 1.5 : 5, -rand(1.5, 3.5)), q: Q(), w: V(rand(-9, 9), rand(-4, 4), rand(-9, 9)), t: 0 }); if (this.pots.length > 9) this.pots.shift(); audio.play('pot', { pos: c.top, vol: gently ? .5 : 1, ref: 30, rate: rand(.92, 1.08) }); if (gently) return; for (let i = 0; i < 5; i++) g.fx.spark(c.top, 1.2); g.pop(c.top, 'CLANG', [.86, .89, .95]); }
  place(c) { const h = c.hook, up = c.state === 'peek' ? .05 : 0; c.pos.set(h.x + this.sway(h, c.y), c.y, bodyZ(h.x, c.y + 1) + up); c.light = 1; c.m.compose(c.pos, _q.setFromAxisAngle(UP, Math.sin(c.t * 1.1 + c.ph * 6) * .10), _s.setScalar(SC)); }

  /* ------------------------------------------------ the clearance rack ------------------------------------------------ */
  slotAt(i, out) { const s = this.slots[i], k = 1 - s.drop; return out.set(this.at.x, this.at.y + .012 + k * k * .5, this.at.z + SLOT[i]); }
  inRack(p, m = 0) { return this.want && this.out > .9 && Math.abs(p.x - this.at.x) < .19 + m && Math.abs(p.z - this.at.z) < .32 + m && p.y > this.at.y - .10 - m && p.y < this.at.y + .34 + m; }
  reach(p) { if (!this.inRack(p, .05)) return -1; let best = -1, bd = 9; this.slots.forEach((s, i) => { if (s.t > 0) return; const d = Math.abs(p.z - this.at.z - SLOT[i]); if (d < bd) { bd = d; best = i; } }); return best; }
  // the free hand, every headset frame. h = {pos, q, vel} or null when that controller is away
  hand(h, squeeze, letGo, real) {
    const g = this.g; this.reaching = !!h && this.inRack(h.pos, .12); if (!h) { if (this.held) this.release(_d.set(0, 0, 0)); this.near = -1; return; } // it holds still while you rummage
    const i = this.held ? -1 : this.reach(h.pos); if (i !== this.near) { this.near = i; if (i >= 0) g.buzz(.18, 20, 'off'); }
    if (squeeze && i >= 0) { const s = this.slots[i]; this.held = { k: s.k, p: h.pos.clone(), q: Q(), rel: h.q.clone().invert(), v: V(), t: 0, left: 1, acc: 0, w: V() }; s.t = JUNK[s.k].back; s.drop = 0; this.near = -1; this.used++; g.buzz(.5, 45, 'off'); audio.play('dry', { vol: .5, rate: .8, slow: false }); }
    else if (squeeze && !this.held) for (const k of this.hooks) if (k.state === 'set' && !k.tug && h.pos.distanceTo(k.at) < .30) { k.tug = true; k.p.wob = .6; g.buzz(.4, 120, 'off'); audio.play('chain', { pos: k.at, vol: .8, near: true, ref: 4 }); voices.say('j7', 2); }
    const it = this.held; if (!it) return; it.p.copy(h.pos); it.q.copy(h.q).multiply(it.rel); it.v.copy(h.vel); it.t += real;
    if (it.k === 'ranch') this.pour(it, real); if (letGo) return this.release(h.vel);
    if (it.v.length() > .8) { this.mid(it, _a); for (const c of g.climbers) if (c.ok && c.state !== 'up' && (_a.distanceTo(c.head) < .36 || _a.distanceTo(c.top) < .32)) { it.p.copy(_a); this.held = null; g.buzz(.9, 90, 'off'); return this.hit(it, c); } }
  }
  mid(it, out) { const J = JUNK[it.k]; return out.set(0, J.h - J.grip, 0).applyQuaternion(it.q).add(it.p); }
  release(vel) {
    const it = this.held; this.held = null; this.mid(it, _a); if (vel.length() < 1.2 && this.inRack(it.p)) { const s = this.slots[KINDS.indexOf(it.k)]; if (it.left > .9) { s.t = 0; s.drop = .6; } return; }
    it.p.copy(_a); it.v.copy(vel).clampLength(0, 15); it.t = 0; it.w.set(rand(-4, 4), rand(-2, 2), rand(-4, 4)); this.steer(it); this.junk.push(it);
  }
  // Depth is hard to judge from up here, so anything let go near a chain finds it.
  steer(it, soft = 1) {
    const g = this.g, easy = g.D.lead, fall = dy => (it.v.y + Math.sqrt(it.v.y * it.v.y + 2 * G * Math.max(.02, dy))) / G, tE = Math.min(fall(it.p.y - .05), .6), out = Math.min(it.p.z, it.p.z + it.v.z * tE) < FRONT + (easy ? .22 : .08); let best = null, bm = 1e9;
    if (out) for (const h of this.hooks) { if (h.state !== 'set') continue; const c = h.crew.find(c => c.ok && !c.due); if (!c) continue; const y = c.y + 1.8 * SC, dy = it.p.y - y; if (dy < -.15) continue; const t = fall(dy), z = bodyZ(h.x, y), m = Math.hypot(h.x - it.p.x - it.v.x * Math.min(t, .6), z - it.p.z - it.v.z * Math.min(t, .6)); if (m < ((easy ? .95 : .62) + Math.min(.4, dy * .015)) * soft && m < bm) { bm = m; best = { c, x: h.x, z, T: clamp(Math.min(t, tE), .12, .6) }; } }
    if (best) { it.to = best; it.from = it.p.clone(); return; }
    if (it.k !== 'blob' && it.v.length() > 2.5) { _a.copy(it.v).normalize(); let ba = .94; for (const q of g.parrots) if (q.ok && q.t > 0 && q.pos.distanceTo(it.p) < 16) { const k = _b.copy(q.pos).sub(it.p).normalize().dot(_a); if (k > ba) { ba = k; it.bird = q; } } }
  }
  pour(it, real) {
    const u = _c.set(0, 1, 0).applyQuaternion(it.q); if (u.y > .5 || it.left <= 0) return; if (!it.glug) { it.glug = true; audio.play('pour', { pos: it.p, vol: .9, near: true, ref: 3 }); } it.left -= real / 1.3; it.acc += real; const l = Math.hypot(u.x, u.z) || 1;
    while (it.acc > .026) { it.acc -= .026; const b = { k: 'blob', p: _a.set(0, .165 - .2525, 0).applyQuaternion(it.q).add(it.p).add(_b.set(u.x / l * .085, 0, u.z / l * .085)).clone().add(_b.set(rand(-.02, .02), 0, rand(-.02, .02))), v: V(u.x * .5 + rand(-.1, .1), -.4, u.z * .5 + rand(-.1, .1)).add(it.v), t: 0, r: rand(.022, .048) }; this.steer(b, 1.2); this.blobs.push(b); if (this.blobs.length > 68) this.blobs.shift(); }
  }
  /* ------------------------------------------------ things on their way down ------------------------------------------------ */
  onDeck(p) { return p.z > FRONT - .02 && p.z < 2.3 && this.g.planks.some(q => q.ok && Math.abs(q.x - p.x) < PLANK_W * .5); }
  move(it, dt, free = false) { // returns the pirate it lands on, if any
    const y = it.p.y; it.t += dt; it.v.y -= G * dt; it.p.y += it.v.y * dt; if (it.to) { const u = smooth(0, it.to.T, it.t); it.p.x = lerp(it.from.x, it.to.x, u); it.p.z = lerp(it.from.z, it.to.z, u); } else { it.p.x += it.v.x * dt; it.p.z += it.v.z * dt; } if (free) return null;
    for (const c of this.g.climbers) if (c.ok && !c.due && y > c.top.y - 1.4 && it.p.y < c.top.y + .06 && Math.hypot(it.p.x - c.top.x, it.p.z - c.top.z) < .48) return c; return null;
  }
  fly(it, dt) {
    const g = this.g, y = it.p.y; if (it.w) { const w = it.w.length(); if (w > .1) it.q.premultiply(_q.setFromAxisAngle(_a.copy(it.w).divideScalar(w), w * dt)); }
    if (it.bird) { const q = it.bird; if (!q.ok) it.bird = null; else { it.t += dt; _a.copy(q.pos).sub(it.p); const d = _a.length(); it.p.addScaledVector(_a.divideScalar(d), Math.min(d, 19 * dt)); it.v.copy(_a).multiplyScalar(12); if (d < .8) { g.killParrot(q); g.pop(q.pos, 'NICE ARM', [.55, 1, .75], true); this.smash(it); return false; } return true; } }
    const c = this.move(it, dt); if (c) { it.p.copy(c.top); this.hit(it, c); return false; }
    if (it.p.distanceToSquared(_a.set(5.2, 1.3, 6.2)) < 1.2) { audio.play('bray', { pos: it.p, vol: .9, near: true }); voices.say('d1', 1); this.smash(it); return false; }
    if (y > .02 && it.p.y <= .02 && (this.onDeck(it.p) || it.p.z > .85)) { it.p.y = .03; this.smash(it); if (['wave', 'boss', 'shop'].includes(g.mode)) { g.add(-25, it.p, 'YOU BOUGHT IT', [1, .45, .35]); if (this.scold <= 0) { this.scold = 9; voices.say('j4', 1); } } return false; }
    if (it.p.y < -1 && it.p.z > wall(it.p.x, it.p.y) - .06) { this.smash(it); return false; } return it.p.y > -155;
  }
  hit(it, c) {
    const g = this.g; if (it.k === 'ranch' && it.left > .1) { this.burst(c.top); audio.play('splat', { pos: c.top, vol: 1, near: true, ref: 8 }); audio.play('pot', { pos: c.top, vol: .6, near: true, ref: 8, rate: .8 }); const near = g.climbers.filter(b => b !== c && b.ok && !b.due && b.hook !== c.hook && Math.abs(b.pos.x - c.pos.x) < 1.2 && Math.abs(b.y - c.y) < 6); this.knock(c, 'ranch'); near.forEach((b, i) => g.after(.12 + i * .1, () => this.knock(b, 'ranch'))); if (it.w) this.pots.push({ p: it.p.clone(), v: V(rand(-1, 1), 2.5, -2), q: it.q.clone(), w: V(5, 1, 3), t: 0, bucket: true }); return; }
    if (it.k === 'globe') this.smash(it); if (it.k === 'cactus') { audio.play('boing', { pos: c.top, vol: .8, near: true, ref: 6 }); g.fx.dust(c.top, .1, [.75, .38, .22]); } if (it.k === 'ranch') audio.play('pot', { pos: c.top, vol: .9, near: true, ref: 8 }); this.knock(c, it.k === 'ranch' ? 'empty' : it.k);
  }
  smash(it) {
    const g = this.g, p = it.p, near = p.y > -6, o = { pos: p, near, ref: near ? 5 : 40 }; if (it.k === 'globe') { audio.play('glass', { ...o, vol: .9 }); for (let i = 0; i < 26; i++) g.puffs.add('drop', p, _a.set(rand(-1.6, 1.6), rand(.2, 2.8), rand(-1.6, 1.6)), { size: rand(.006, .02), life: rand(.7, 1.6), col: [1.6, 1.6, 1.65], g: 3, drag: 1.4 }); for (let i = 0; i < 9; i++) g.puffs.add('chip', p, _a.set(rand(-2, 2), rand(.5, 3), rand(-2, 2)), { size: rand(.008, .02), life: .9, col: [1.2, 1.4, 1.6], g: 9, spin: rand(-20, 20) }); g.puffs.add('smoke', p, _a.set(0, .3, 0), { size: .10, grow: .5, life: .7, col: [1.5, 1.5, 1.55], a: .55 }); }
    if (it.k === 'cactus') { audio.play('crack', { ...o, vol: .5, rate: 1.7 }); for (let i = 0; i < 18; i++) g.puffs.add('chip', p, _a.set(rand(-1.8, 1.8), rand(.4, 2.6), rand(-1.8, 1.8)), { size: rand(.01, .03), life: rand(.6, 1.2), col: i % 3 ? [.75, .36, .2] : [.28, .55, .3], g: 9, spin: rand(-16, 16) }); }
    if (it.k === 'ranch') { audio.play('splat', { ...o, vol: .9 }); audio.play('pot', { ...o, vol: .5, rate: .75 }); if (it.left > .1) this.burst(p); }
  }
  burst(p) { // a whole bucket, landing
    for (let i = 0; i < 24; i++) { const a = rand(6.28), q = rand(.6, 3.4); this.blobs.push({ k: 'blob', free: true, p: p.clone(), v: V(Math.cos(a) * q, rand(.6, 4.2), Math.sin(a) * q - .4), t: 0, r: rand(.010, .040) }); if (this.blobs.length > 68) this.blobs.shift(); } this.splat(p, 26);
    for (let i = 0; i < 5; i++) this.g.puffs.add('foam', p, _a.set(rand(-.8, .8), rand(.2, 1), rand(-.8, .8)), { size: .10, grow: .55, life: .4, col: [1.45, 1.4, 1.2], a: .75 });
    for (let i = 0; i < 10; i++) this.g.puffs.add('chip', p, _a.set(rand(-1.8, 1.8), rand(.5, 3), rand(-1.8, 1.8)), { size: rand(.006, .014), life: 1.3, col: [.22, .46, .16], g: 9, spin: rand(-9, 9) }); // parsley
  }
  splat(p, n = 2) { for (let i = 0; i < n; i++) this.g.puffs.add('drop', p, _a.set(rand(-.9, .9), rand(.2, 1.4), rand(-.9, .9)), { size: rand(.012, .035), life: rand(.3, .7), col: [1.5, 1.45, 1.3], g: 7 }); }

  /* ------------------------------------------------ no hands: phones and desktops ------------------------------------------------ */
  target() { let best = null, bs = -1e9; for (const h of this.hooks) { if (h.state !== 'set') continue; const c = h.crew.find(c => c.ok && !c.due); if (!c || c.y < -40) continue; const s = c.y + h.cut * 8; if (s > bs) { bs = s; best = c; } } return best; }
  next() { const c = this.target(), ok = i => this.slots[i].t <= 0; if (!c) return -1; const crowd = this.hooks.filter(h => h.state === 'set').reduce((n, h) => n + h.crew.filter(b => b.ok && b.y > -30).length, 0); if (ok(2) && crowd > 2) return 2; const a = this.turn % 2; return ok(a) ? a : ok(1 - a) ? 1 - a : ok(2) ? 2 : -1; }
  toss() {
    const g = this.g, c = this.target(), i = this.next(); if (!c || i < 0 || this.cool > 0) return false; const s = this.slots[i], x = c.hook.x; s.t = JUNK[s.k].back; s.drop = 0; this.turn++; this.used++; this.cool = .5;
    const it = { k: s.k, p: V(x + (g.head.x < x ? -.22 : .22), 1.18, FRONT + .10), q: Q(), v: V(0, 1.1, 0), w: V(rand(-3, 3), rand(-1, 1), rand(-3, 3)), t: 0, left: 1 }; it.from = it.p.clone(); it.to = { c, x, z: bodyZ(x, c.y + 2), T: .42 }; this.junk.push(it); Object.assign(this.lean, { t: 1.5, c }); this.lean.at.copy(c.top); audio.play('dry', { vol: .5, rate: .8, slow: false }); return true;
  }

  /* ------------------------------------------------ every frame ------------------------------------------------ */
  update(dt, real) {
    const g = this.g; this.time += dt; this.cool = Math.max(0, this.cool - real); this.scold = Math.max(0, this.scold - real);
    this.out = damp(this.out, this.want ? 1 : 0, 2.4, real); if (!this.reaching) { this.at.x = damp(this.at.x, clamp(g.head.x + this.side * .50, -1.4, 1.4), 4, real); this.at.z = damp(this.at.z, clamp(g.head.z - .07, -.34, .6), 4, real); } this.at.y = lerp(2.25, g.railH * .93, this.out);
    for (const s of this.slots) { if (s.t > 0) { s.t -= dt; if (s.t <= 0 && this.want && !g.flat()) audio.play('bonk', { pos: this.at, vol: .22, rate: .55, near: true, ref: 2 }); } if (s.t <= 0) s.drop = Math.min(1, s.drop + real * 2.8); }
    for (const h of this.hooks) {
      h.t += dt; if (h.state === 'fly') { const u = h.t / 1.15, a = 1 - u; if (u >= 1) this.land(h); else { h.at.set(0, 0, 0).addScaledVector(h.p0, a * a * a).addScaledVector(h.p1, 3 * a * a * u).addScaledVector(h.p2, 3 * a * u * u).addScaledVector(h.end, u * u * u); h.spin = a * 16; } }
      else if (h.state === 'set') this.climb(h, dt); else { h.v += 13 * dt; h.at.y -= h.v * dt; h.at.z -= dt * 1.2; h.spin += dt * 3; }
    }
    this.hooks = this.hooks.filter(h => h.state !== 'gone' || h.at.y > -150);
    this.junk = this.junk.filter(it => this.fly(it, dt));
    this.blobs = this.blobs.filter(b => { const y = b.p.y, c = this.move(b, dt, b.free); if (c) { this.splat(b.p); c.soak = (c.soak || 0) + 1; c.coat = Math.min(.9, c.soak * .16); if (c.soak === 1) audio.play('splat', { pos: c.top, vol: .7, near: true, ref: 6 }); if (c.soak >= 6) this.knock(c, 'ranch'); return false; } if (y > 0 && b.p.y <= 0 && this.onDeck(b.p)) { this.splat(b.p.setY(.01), 3); return false; } return b.p.y > -60; });
    for (const q of this.pots) { q.t += dt; q.v.y -= 13 * dt; q.p.addScaledVector(q.v, dt); const w = q.w.length(); q.q.premultiply(_q.setFromAxisAngle(_a.copy(q.w).divideScalar(w), w * dt)); } this.pots = this.pots.filter(q => q.p.y > -140);
    const L = this.lean; L.t -= real; L.k = damp(L.k, L.t > 0 && g.flat() ? 1 : 0, L.t > 0 ? 11 : 6, real); if (L.c && L.t > .35) L.at.lerp(_a.copy(L.c.fly ? L.c.pos : L.c.top).setX(L.c.hook.x).setY(Math.max(-24, L.c.fly ? L.c.pos.y : L.c.top.y)), 1 - Math.exp(-9 * real));
  }
  threats(out) { // arrows for the display, with a nudge for the first couple of times
    const tip = this.used < 3 && !this.g.flat() ? this.target() : null; for (const h of this.hooks) if (h.state === 'set') { const c = h.crew.find(c => c.ok && !c.due); if (c && c.y > -75) out.push([c.top, c === tip && this.held ? 'DROP IT ON HIM' : c.state === 'saw' ? 'SAWING!' : '']); }
    if (tip && tip.y > -40 && !this.held && this.out > .9) out.push([_a.copy(this.at).setY(this.at.y + .46), 'GRAB ONE']);
  }
  onHead(c, y) { // something sitting on a climber's head; the turns match the crew animation in core.js
    const t = U.uTime.value + c.ph * 7, [yaw, up] = c.act === 9 ? [Math.sin(t * 1.3) * .1, 0] : c.act === 10 ? [Math.sin(t * 1.9) * .28, .34] : c.act === 11 ? [Math.sin(t * 2) * .06, 0] : c.act === 12 ? [0, .75] : [0, 0];
    return _m.copy(c.m).multiply(_m2.makeRotationFromEuler(_e.set(-up, yaw, 0, 'YXZ')).setPosition(0, 1.42, 0)).multiply(_m2.makeTranslation(0, y - 1.42, 0));
  }
  put(k, m, near = false, left = 1) { const P = this.P; P[k].put(m, 0, 0, 0, 1, 0, 0, 0, near ? .08 : 0); if (k === 'globe') P.glass.put(_m2.copy(m).multiply(_mt.makeTranslation(0, .079, 0))); if (k === 'ranch') { this.cans.push(m.clone()); if (left > .1) P.blob.put(_m2.copy(m).multiply(_mt.makeTranslation(0, .150 + .012 * left, 0)).scale(_s.set(.082, .010, .082)), 0, 0, 0, 1); } }
  draw() {
    const g = this.g, P = this.P, beams = g.beams, vr = !g.flat(); this.cans = []; for (const k in P) P[k].begin();
    for (const h of this.hooks) {
      _q.setFromEuler(_e.set(h.state === 'set' ? 0 : -h.spin, 0, h.state === 'set' ? 0 : h.spin * .4, 'XYZ')); P.hook.put(_m.compose(h.at, _q, _s.setScalar(1)), 0, 0, 0, 1);
      // the chain: real links where you can see them, a rope-thin line further down
      const top = h.at, set = h.state === 'set', low = set ? -124 : top.y - 90, zAt = y => (set ? chainZ(h.x, y) : top.z - .02), xAt = y => (set ? h.x + this.sway(h, y) : lerp(top.x, h.p0.x, clamp((top.y - y) / 60))); let y = top.y; _a.copy(top);
      if (set) { _b.set(h.x, -.02, EDGE); _d.copy(_b).sub(_a); _q.setFromUnitVectors(UP, _d.normalize().negate()); P.link.put(_m.compose(_a, _q, _s.setScalar(.95)), 0, 0, 0, 1); y = -.03; }
      for (let i = 0; i < 32 && y > low; i++, y -= M.LINK) P.link.put(_m.makeTranslation(xAt(y), y, zAt(y)), 0, 0, 0, 1); _a.set(xAt(y), y, zAt(y));
      for (const s of [5, 9, 14, 22, 32, 46]) { const ny = Math.max(low, y - s); if (ny >= y) break; _b.set(xAt(ny), ny, zAt(ny)); beams.put(_a, _b, .017, .55, .58, .64, 1, -.2); _a.copy(_b); y = ny; }
      const c = h.crew.find(c => c.ok); if (set && (h.cut > 0 || c?.state === 'saw')) { const x = this.cutX(h), w = x - h.p.x + PLANK_W * .47; g.P.chunk.put(_m.makeScale(Math.max(.01, w) / 1.3, .05, .05).setPosition(x - w / 2, .0012, CUT), 0, 0, 0, 1, 0, 0, 0, 0, .02, .014, .01); if (c?.state === 'saw') P.saw.put(_m.makeRotationZ(Math.sin(this.time * 7) * .05).setPosition(x, -.09 + Math.sin(this.time * 14) * .06, CUT), 0, 0, 0, 1); }
    }
    for (const q of this.pots) { _m.compose(q.p, q.q, _s.setScalar(q.bucket ? 1 : SC)); if (q.bucket) this.put('ranch', _m, false, 0); else P.pot.put(_m, 0, 0, 0, 1); }
    for (const c of g.climbers) if (c.pot) P.pot.put(this.onHead(c, 1.795), 0, 0, 0, 1, 0, 0, 0, c.coat ? -c.coat : 0);
    for (const c of g.crew) if (c.cactus) P.cactus.put(this.onHead(c, 1.74).scale(_s.setScalar(1.7)), 0, 0, 0, 1);
    for (const it of this.junk) this.put(it.k, _m.compose(it.p, it.q, _s.setScalar(1)).multiply(_m2.makeTranslation(0, -JUNK[it.k].h, 0)), false, it.left);
    for (const b of this.blobs) P.blob.put(_m.makeScale(b.r, b.r * (1 + Math.min(2.4, b.t * 5)), b.r).setPosition(b.p), 0, 0, 0, 1);
    this.rack.visible = vr && this.out > .03; if (this.rack.visible) {
      this.rack.position.copy(this.at); beams.put(_a.set(this.at.x, this.at.y + .68, this.at.z), _b.set(this.at.x, 2.86, this.at.z), .006, .85, .75, .54, 1, -.2);
      this.slots.forEach((s, i) => { if (s.t <= 0) this.put(s.k, _m.makeRotationY(i * 1.3 + .4).scale(_s.setScalar(this.near === i ? 1.1 : 1)).setPosition(this.slotAt(i, _a)), this.near === i); });
    }
    if (this.held) { const it = this.held; this.put(it.k, _m.compose(it.p, it.q, _s.setScalar(1)).multiply(_m2.makeTranslation(0, -JUNK[it.k].grip, 0)), false, it.left); }
    for (const k in P) P[k].end();
  }
}
