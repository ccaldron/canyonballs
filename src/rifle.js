// The rifle: how it follows your hands, what the scope shows, and where bullets go.
import { THREE, U, GLSL, V, Q, UP, clamp, lerp, damp, rand, Pool, solidMat } from './core.js';
import { rifleGeo, boltGeo, roundGeo, gloveGeo, SCOPE_Y, LENS_Z, LENS_R, MUZZLE, FORE } from './models.js';
import { Letters, layout } from './fx.js';
import { audio } from './audio.js';

export const V0 = 640, GRAV = 15, ZERO = 300, ZT = .5 * GRAV * ZERO / (V0 * V0); // metres per second, a slightly heavy planet, sighted in at 300 m
export const dropAt = (r, flat = false) => (flat ? 0 : ZT * r - .5 * GRAV * (r / V0) ** 2); // height above (+) or below (-) the crosshair at range r
export const ZOOMS = [7.6, 4.7, 2.9];
const _a = V(), _b = V(), _c = V(), _q = Q(), _m = new THREE.Matrix4(), _I = new THREE.Matrix4();

export class Rifle {
  constructor(renderer, scene) {
    this.r = renderer; const g = this.group = new THREE.Group(); g.rotation.order = 'YXZ'; scene.add(g); this.body = new THREE.Group(); g.add(this.body);
    this.body.add(new THREE.Mesh(rifleGeo(), solidMat())); this.bolt = new THREE.Mesh(boltGeo(), solidMat()); this.body.add(this.bolt); this.rounds = new Pool(roundGeo(), solidMat({ anim: 'inst' }), 12); this.body.add(this.rounds.mesh);
    this.glove = new THREE.Mesh(gloveGeo(), solidMat()); scene.add(this.glove); this.glove2 = new THREE.Mesh(gloveGeo(), solidMat()); scene.add(this.glove2); for (const m of [this.glove, this.glove2]) m.frustumCulled = false;
    this.pos = V(0, 1.4, -.3); this.quat = Q(); this.dir = V(0, 0, -1); this.up = V(0, 1, 0); this.right = V(1, 0, 0); this.sup = 0; this.zoom = 1; this.fov = ZOOMS[1]; this.kick = 0; this.kickV = 0; this.cool = 0; this.reload = 0; this.mag = 5; this.ammo = 5; this.breath = 1; this.focus = false; this.winded = false; this.scoped = 0; this.scopeLive = false; this.poop = 0; this.eyes = [V(), V()]; this.range = 300; this.wind = 0; this.flatShot = false; this.lead = null; this.probe = 0; this.sway = 0; this.tag = 0; this.hide = false;
    // scope picture
    this.rt = new THREE.WebGLRenderTarget(896, 896, { samples: 4, depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cam = new THREE.PerspectiveCamera(5.4, 1, 1.5, 6500); this.cam.matrixAutoUpdate = false; scene.add(this.cam);
    // The reticle is drawn in the same pass as the world: the Quest browser throws away the picture between passes.
    this.hud = new Letters(520, { depth: false, fog: false, clip: true, order: 1000 }); scene.add(this.hud.mesh); this.hud.mesh.visible = false;
    const lensU = { ...U, tR: { value: this.rt.texture }, uOn: { value: 0 }, uPoop: { value: 0 }, uPX: { value: V() }, uAsp: { value: V(1, 1, .47) } };
    const picture = /* glsl */`uniform sampler2D tR; uniform sampler3D tN; uniform float uOn, uPoop;
      vec3 view(vec2 q) { float r = length(q); vec2 u = q * (1. - .035 * (1. - r * r)); vec3 c = texture2D(tR, u * .5 + .5).rgb;
        if (uPoop > .001) { float n = texture(tN, vec3(q * .55 + .3, .35)).r * .55 + texture(tN, vec3(q * 1.7, .8)).b * .3 + (.42 - length(q - vec2(.12, .16)) * .55); float m = smoothstep(1.02 - uPoop * .62, 1.05 - uPoop * .62, n); c = mix(c, vec3(.93, .92, .84) - .35 * smoothstep(.95, .5, n) * vec3(.5, .5, .7), m); }
        return c * (1. - .55 * smoothstep(.80, 1.0, r)); }`;
    this.lens = new THREE.Mesh(new THREE.CircleGeometry(LENS_R, 48), new THREE.ShaderMaterial({ uniforms: lensU,
      vertexShader: GLSL + /* glsl */`varying vec2 vU; varying vec3 vE; void main() { vU = uv * 2. - 1.; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: GLSL + picture + /* glsl */`varying vec2 vU; varying vec3 vE; void main() { float r = length(vU), lat = length(vE.xy); vec2 sh = vE.xy * 7.; float shade = smoothstep(1.16, .92, length(vU + sh)) * (1. - .92 * smoothstep(.034, .060, lat - vE.z * .08)); vec3 glass = vec3(.03, .045, .07) + vec3(.10, .14, .20) * smoothstep(.2, 1., r + vU.y * .5); vec3 c = mix(glass, view(vU) * shade + vec3(.004), uOn); c *= smoothstep(1., .97, r); gl_FragColor = vec4(c, 1.); }` }));
    this.lens.position.set(0, SCOPE_Y, LENS_Z); this.body.add(this.lens);
    // full-screen version of the same picture for phones and desktops
    this.over = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: lensU, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vU; void main() { vU = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: GLSL + picture + /* glsl */`uniform vec3 uAsp; varying vec2 vU; void main() { vec2 q = vU * uAsp.xy * .5 / uAsp.z; float r = length(q), px = fwidth(r); if (r < 1.) { gl_FragColor = vec4(view(q), uOn); return; } float ring = smoothstep(1.075 + px, 1.075, r); vec3 br = mix(vec3(.05, .05, .055), vec3(.62, .44, .17), smoothstep(1.03, 1.045, r)) * (.75 + .5 * q.y / r); gl_FragColor = vec4(mix(vec3(.02, .018, .025), br, ring), mix(.62, 1., ring) * uOn); }` }));
    this.over.frustumCulled = false; this.over.renderOrder = 100; this.over.visible = false;
  }
  muzzleWorld(out) { return out.copy(MUZZLE).applyMatrix4(this.body.matrixWorld); }
  sightFrom(out) { return out.set(0, SCOPE_Y, -.37).applyMatrix4(this.group.matrixWorld); }

  // hands: {on, pos, dir, up}; main and support already picked. eyes in world space.
  aimXR(dt, main, off, eyes) {
    if (!main.on) return; const raw = _a.copy(main.dir), up = _b.copy(main.up); let want = 0;
    if (off && off.on) { _c.copy(off.pos).sub(main.pos); const along = _c.dot(this.dir), L = _c.length(), perp = Math.sqrt(Math.max(0, L * L - along * along)); want = this.sup > .5 ? (along > .12 && along < .95 && perp < .30 ? 1 : 0) : (along > .20 && along < .78 && perp < .17 ? 1 : 0);
      if (want) { _c.normalize(); const rt = V().crossVectors(_c, up).normalize(); _c.applyAxisAngle(rt, Math.asin(clamp(.026 / L, 0, .2))); this._two = (this._two || V()).copy(_c); } }
    this.sup = damp(this.sup, want, 14, dt); if (this._two && this.sup > .02) raw.lerp(this._two, this.sup).normalize();
    // the closer you are to the glass and the calmer you are, the steadier it gets
    const ang = Math.acos(clamp(raw.dot(this.dir), -1, 1)) * 57.3, base = this.focus ? .55 : this.scoped > .5 ? (this.sup > .5 ? 1.7 : 1.15) : 7, cut = base + (this.focus ? .55 : this.scoped > .5 ? 1.1 : 3) * ang, k = 1 - Math.exp(-6.283 * cut * dt);
    this.dir.lerp(raw, k).normalize(); this.up.lerp(up, 1 - Math.exp(-6.283 * (this.scoped > .5 ? 1.4 : 5) * dt)); this.pos.lerp(main.pos, 1 - Math.exp(-6.283 * (this.scoped > .5 ? 7 : 24) * dt));
    this._place(); this.eyes[0].copy(eyes[0]); this.eyes[1].copy(eyes[1]);
    // is an eye behind the scope?
    _m.copy(this.group.matrixWorld).invert(); let live = false, near = 0; for (const e of eyes) { _a.copy(e).applyMatrix4(_m); const dz = _a.z - LENS_Z, lat = Math.hypot(_a.x, _a.y - SCOPE_Y); if (dz > .01 && dz < .48 && lat < .10 + dz * .3) live = true; if (dz > .01 && dz < .34) near = Math.max(near, clamp(1.35 - lat / .055)); }
    this.scopeLive = live && !this.hide; this.scoped = damp(this.scoped, near > .3 ? 1 : 0, 12, dt);
  }
  aimFlat(dt, cam, scoped) {
    this.scoped = damp(this.scoped, scoped ? 1 : 0, 14, dt); this.sway += dt; const amp = (this.focus ? .02 : .10) * (scoped ? 1 : .6) * Math.PI / 180, sx = Math.sin(this.sway * .9) * amp + Math.sin(this.sway * 2.3) * amp * .4, sy = Math.cos(this.sway * 1.25) * amp + Math.sin(this.sway * 3.1) * amp * .3;
    cam.getWorldQuaternion(_q); this.dir.set(sx, sy, -1).normalize().applyQuaternion(_q); this.up.set(0, 1, 0).applyQuaternion(_q); const s = this.scoped; this.pos.set(lerp(.215, 0, s), lerp(-.285 - (this.low || 0) * .13, -SCOPE_Y, s) - Math.sin(this.sway * 1.6) * .003, lerp(-.50, -.24, s)).applyQuaternion(_q).add(cam.getWorldPosition(_a)); this._place(); this.scopeLive = this.scoped > .25 && !this.hide;
  }
  _place() {
    this.right.crossVectors(this.dir, this.up).normalize(); this.up.crossVectors(this.right, this.dir).normalize(); const g = this.group; _m.makeBasis(this.right, this.up, _a.copy(this.dir).negate()); g.quaternion.setFromRotationMatrix(_m); g.position.copy(this.pos);
    if (this.kick > .0005) { _q.setFromAxisAngle(_a.set(1, 0, 0), this.kick * .055); g.quaternion.multiply(_q); g.position.addScaledVector(this.dir, -this.kick * .035); } g.updateMatrixWorld(true);
  }
  // direction bullets leave in, recoil included
  shotDir(out) { return out.set(0, 0, -1).applyQuaternion(this.group.quaternion); }

  tick(dt, real, up) { // dt = game time, real = wall clock
    this.kickV += (-this.kick * 260 - this.kickV * 22) * real; this.kick = Math.max(0, this.kick + this.kickV * real); this.cool = Math.max(0, this.cool - real); this.poop = Math.max(0, this.poop - real / 9); this.fov = damp(this.fov, ZOOMS[this.zoom], 14, real);
    if (this.reload > 0) { this.reload -= real; if (this.reload <= 0) { this.ammo = this.mag; this.reload = 0; } }
    const cyc = clamp(1 - this.cool / this.cycle), b = this.cool > 0 && this.ammo > 0 ? Math.sin(clamp((cyc - .25) / .7) * Math.PI) : this.reload > 0 ? 1 : 0; this.bolt.position.set(0, .066, .02 + b * .058); this.bolt.rotation.z = b > .02 ? .9 * Math.min(1, b * 3) : 0;
    this.rounds.begin(); const n = this.reload > 0 ? 0 : this.ammo; for (let i = 0; i < Math.min(n, 12); i++) { _m.makeRotationZ(0).setPosition(-.030, .030 - (i % 2) * .0, .105 + i * .0165); this.rounds.put(_m, 0, 0, 0, 1); } this.rounds.end();
    this.body.visible = !this.hide; void up;
  }
  get cycle() { return this.fast ? .36 : .62; }
  canFire() { return this.cool <= 0 && this.reload <= 0 && this.ammo > 0; }
  fire() { this.ammo--; this.cool = this.cycle; this.kickV = 21; if (this.ammo <= 0) this.startReload(.45); else audio.play('bolt', { vol: .5, delay: .12, rate: this.fast ? 1.5 : 1, slow: false }); }
  startReload(wait = 0) { if (this.reload > 0 || this.ammo >= this.mag) return; this.ammo = 0; this.reload = (this.fast ? .95 : 1.55) + wait; audio.play('reload', { vol: .6, delay: wait, rate: this.fast ? 1.5 : 1, slow: false }); }

  /* ------------------------------------------------ the picture in the glass ------------------------------------------------ */
  drawScope(scene, info) { // info: popups [{x,y,z,str,col}], hide(): switch off things that must not show in the scope
    const on = this.scopeLive ? 1 : 0; this.lens.material.uniforms.uOn.value = on; this.lens.material.uniforms.uPoop.value = this.poop; if (!on) return;
    const c = this.cam, g = this.group; if (info.bulletCam) { c.position.copy(info.bulletCam.pos); c.up.copy(UP); c.lookAt(info.bulletCam.at); c.fov = info.bulletCam.fov; c.updateMatrix(); } else { c.position.set(0, SCOPE_Y, -.37).applyMatrix4(g.matrixWorld); c.quaternion.copy(g.quaternion); c.fov = this.fov; c.updateMatrix(); }
    c.near = info.bulletCam ? .3 : 1.5; c.updateMatrixWorld(true); c.updateProjectionMatrix(); this._hud(c, info);
    const r = this.r, xr = r.xr.enabled, t = r.getRenderTarget(), vis = this.body.visible; r.xr.enabled = false; this.body.visible = false; const back = info.hide(); this.hud.mesh.visible = true; r.setRenderTarget(this.rt); r.render(scene, c); this.hud.mesh.visible = false; back(); this.body.visible = vis; if (xr && r.xr.isPresenting && this.probe < 4 && ++this.probe === 4) this._probe(); r.setRenderTarget(t); r.xr.enabled = xr;
  }
  _hud(c, info) {
    const h = this.hud, I = _I, T2 = Math.tan(this.fov * Math.PI / 360), K = [.02, .02, .025], W = [1, .97, .88], line = (x, y, w, t, rot = 0) => { h.rect(I, x, y, w + .006, t + .005, W, .22, rot); h.rect(I, x, y, w, t, K, .92, rot); }; h.begin();
    if (info.bulletCam) { h.text(tx('BULLET CAM'), I, 0, W, 1); h.text(tx('BULLET CAM', .5), I, .075, [1, .32, .2], .9, .12, 0, 0, .74); }
    else {
      for (const s of [-1, 1]) { line(s * .29, 0, .46, .0042); line(s * .74, 0, .46, .016); } line(0, .29, .0042, .46); line(0, .74, .016, .46); line(0, -.32, .0042, .52); line(0, -.80, .016, .44); h.rect(I, 0, 0, .011, .011, [1, .16, .08], 1);
      if (!this.flatShot) for (let R = 400; R <= 900; R += 100) { const y = dropAt(R) / R / T2; if (y < -.56 || y > -.028 || (this.zoom === 0 && R % 200)) continue; line(0, y, .085 - (R - 400) * .00006, .0045); if (this.zoom === 2 || R % 200 === 0) h.text(tx(String(R / 100), 0), I, .044, W, .95, .20, .02, .056, y - .003); }
      if (this.focus && info.impact) { const [x, y] = info.impact; if (Math.hypot(x, y) < .9) h.text(tx('\u25C6'), I, .066, [1, .20, .10], .95, .10, 0, x - .003, y - .001); }
      if (info.lead) { const [x, y] = info.lead, l = Math.hypot(x, y); if (l < .88) { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .785 + U.uReal.value * 1.2; h.rect(I, x + Math.cos(a) * .045, y + Math.sin(a) * .045, .036, .010, [1, .86, .10], 1, a + Math.PI / 2); } h.rect(I, x, y, .010, .010, [1, .86, .10], 1); if (l > .10) h.text(tx('AIM HERE'), I, .040, [1, .86, .10], .9, .18, 0, x, y - .085); } }
      h.text(tx(`${Math.round(this.range)} m`), I, .068, W, 1, .16, 0, 0, -.70);
      if (Math.abs(this.wind) > .4 && !this.flatShot) { const n = Math.min(3, Math.ceil(Math.abs(this.wind) / 2)), s = Math.sign(this.wind); h.text(tx('WIND', 0), I, .046, W, .95, .16, 0, 0, .755); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .06; h.rect(I, x + s * .008, .698 + .010, .036, .009, W, 1, -s * .6); h.rect(I, x + s * .008, .698 - .010, .036, .009, W, 1, s * .6); } }
      h.rect(I, 0, -.795, .40, .022, K, .75); h.rect(I, -.195 + .195 * this.breath, -.795, .39 * this.breath, .013, this.winded ? [1, .3, .2] : this.focus ? [.4, .9, 1] : W, 1);
      const n = this.reload > 0 ? 0 : this.ammo; for (let i = 0; i < Math.min(this.mag, 10); i++) h.rect(I, -.30 + i * .030, -.60 + i * .0, .013, .046, i < n ? [1, .80, .28] : K, i < n ? 1 : .5); if (this.reload > 0) h.text(tx('RELOADING'), I, .052, [1, .8, .28], 1, .14, 0, -.23, -.53);
      if (info.say) { const L = info.say, s = .050; h.rect(I, 0, .545, L.w * s + .05, L.h * s + .02, [.03, .02, .02], .55); h.text(L, I, s, [1, 1, 1], 1, 0, 0, 0, .545); }
      const e = this._v || (this._v = V()); for (const p of info.popups) { e.set(p.x, p.y, p.z).project(c); if (e.z > 1 || Math.abs(e.x) > .95 || Math.abs(e.y) > .95) continue; h.text(tx(p.str), I, p.big ? .082 : .062, p.col, p.a, .14, 0, clamp(e.x, -.6, .6), clamp(e.y + .10 + p.rise * .10, -.6, .66)); }
    }
    h.end();
  }
  _probe() { // some headset browsers can't smooth an off-screen picture; if the glass comes back black, use a plain one
    const px = new Uint8Array(4 * 64); let sum = 0; try { for (const y of [.35, .65]) { this.r.readRenderTargetPixels(this.rt, this.rt.width * .3 | 0, this.rt.height * y | 0, 64, 1, px); for (let i = 0; i < 256; i++) if (i % 4 < 3) sum += px[i]; } } catch { return; } if (sum > 0) return;
    const n = new THREE.WebGLRenderTarget(1024, 1024, { samples: 0, depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.lens.material.uniforms.tR.value = n.texture; this.rt.dispose(); this.rt = n; this.plain = true;
  }
  shutter() { this.over.material.uniforms.uOn.value = clamp((this.scoped - .25) / .5); }
  setGloves(a, b) { for (const [m, h] of [[this.glove, a], [this.glove2, b]]) { m.visible = !!h; if (h) { m.position.copy(h.pos); m.quaternion.copy(h.quat); } } }
  foreWorld(out) { return out.copy(FORE).applyMatrix4(this.group.matrixWorld); }
}
const cache = new Map();
export function tx(str, align = .5, f = 0) { const k = `${f}|${align}|${str}`; let l = cache.get(k); if (!l) { if (cache.size > 700) cache.clear(); l = layout(str, { align, f }); cache.set(k, l); } return l; }
export const jitter = s => (rand() - .5) * 2 * s;
