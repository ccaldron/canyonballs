// font.mjs - bakes two fonts into one signed-distance-field atlas (R = National Park, G = Pirata One)
// usage: node font.mjs <node_modules dir> <chrome path> <out dir>
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const [,, nm, chrome, out] = process.argv; const { chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const b64 = f => fs.readFileSync(path.join(nm, f)).toString('base64');
const fonts = [['np', b64('@fontsource/national-park/files/national-park-latin-800-normal.woff2')], ['pi', b64('@fontsource/pirata-one/files/pirata-one-latin-400-normal.woff2')]];
const br = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] }); const pg = await br.newPage();
await pg.setContent('<style>' + fonts.map(([n, d]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${d})}`).join('') + '</style><p style="font-family:np">a</p><p style="font-family:pi">a</p>');
const res = await pg.evaluate(async () => {
  await Promise.all([document.fonts.load('40px np'), document.fonts.load('40px pi')]); await document.fonts.ready;
  const S = 48, K = 4, SP = 7, W = 1024, H = 256, img = [new Uint8ClampedArray(W*H), new Uint8ClampedArray(W*H)], meta = [];
  let chars = ''; for (let i = 33; i < 127; i++) chars += String.fromCharCode(i); chars += '\u2019\u2014\u2022\u25BC\u25C6\u2605\u2588';
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const edt = (f, w, h) => { const INF = 1e12, g = new Float64Array(w*h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n+1), d = new Float64Array(n), ff = new Float64Array(n);
    const one = (get, set, len) => { for (let q = 0; q < len; q++) ff[q] = get(q); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (ff[q]-ff[r]+q*q-r*r)/(2*(q-r)); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k+1] = INF; } k = 0; for (let q = 0; q < len; q++) { while (z[k+1] < q) k++; const r = v[k]; set(q, ff[r]+(q-r)*(q-r)); } };
    for (let i = 0; i < w; i++) one(q => f[q*w+i], (q, r) => g[q*w+i] = r, h); for (let j = 0; j < h; j++) one(q => g[j*w+q], (q, r) => g[j*w+q] = r, w); return g; };
  ['np', 'pi'].forEach((fam, fi) => { const m = {}; let px = 2, py = 2, rh = 0; const size = S*K; x.font = `${size}px ${fam}`;
    m[' '] = { a: x.measureText(' ').width/size };
    for (const ch of chars) { const shape = '\u25BC\u25C6\u2605\u2588'.includes(ch); x.font = `${size}px ${fam}`; const mt = x.measureText(ch); let L, R, A, D, adv;
      if (shape) { L = 0; R = size*.7; A = size*.7; D = 0; adv = .76; } else { L = -mt.actualBoundingBoxLeft; R = mt.actualBoundingBoxRight; A = mt.actualBoundingBoxAscent; D = mt.actualBoundingBoxDescent; adv = mt.width/size; }
      const pad = SP*K, w = Math.ceil((R-L+2*pad)/K)*K, h = Math.ceil((A+D+2*pad)/K)*K; c.width = w; c.height = h; x.font = `${size}px ${fam}`; x.fillStyle = '#fff'; const ox = pad-L, oy = pad+A;
      if (shape) { const s = size*.7; x.beginPath(); if (ch === '\u25BC') { x.moveTo(pad, pad+s*.1); x.lineTo(pad+s, pad+s*.1); x.lineTo(pad+s/2, pad+s*.95); } else if (ch === '\u25C6') { x.moveTo(pad+s/2, pad); x.lineTo(pad+s, pad+s/2); x.lineTo(pad+s/2, pad+s); x.lineTo(pad, pad+s/2); } else if (ch === '\u2588') x.rect(pad, pad, s, s); else for (let i = 0; i < 10; i++) { const r = i % 2 ? s*.21 : s*.52, a = -Math.PI/2+i*Math.PI/5; x.lineTo(pad+s/2+Math.cos(a)*r, pad+s/2+Math.sin(a)*r); } x.fill(); } else x.fillText(ch, ox, oy);
      const im = x.getImageData(0, 0, w, h).data, a = new Float64Array(w*h), b = new Float64Array(w*h); for (let i = 0; i < w*h; i++) { const on = im[i*4+3] > 127; a[i] = on ? 0 : 1e12; b[i] = on ? 1e12 : 0; }
      const da = edt(a, w, h), db = edt(b, w, h), gw = w/K, gh = h/K; if (px+gw+2 > W) { px = 2; py += rh+2; rh = 0; } if (py+gh > H) throw new Error('atlas full '+fam+ch);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { let s = 0; for (const [p, q] of [[1,1],[2,1],[1,2],[2,2]]) { const o = (j*K+q)*w+i*K+p; s += Math.sqrt(db[o])-Math.sqrt(da[o]); } img[fi][(py+j)*W+px+i] = 127.5+s/4/K/SP*127.5; }
      m[ch] = { a: adv, x: (L-pad)/size, y: (-D-pad)/size, w: w/size, h: h/size, u: px, v: py, p: gw, q: gh }; if (shape) { m[ch].x = (-pad)/size; m[ch].y = (-pad)/size; } px += gw+2; rh = Math.max(rh, gh); }
    meta.push(m); });
  const o = document.createElement('canvas'); o.width = W; o.height = H; const ox = o.getContext('2d'), id = ox.createImageData(W, H); for (let i = 0; i < W*H; i++) { id.data[i*4] = img[0][i]; id.data[i*4+1] = img[1][i]; id.data[i*4+2] = 0; id.data[i*4+3] = 255; } ox.putImageData(id, 0, 0);
  return { png: o.toDataURL('image/png').split(',')[1], meta: { W, H, size: S, spread: SP, fonts: meta } }; });
fs.writeFileSync(path.join(out, 'font.png'), Buffer.from(res.png, 'base64')); const r3 = (k, v) => typeof v === 'number' ? Math.round(v*1e4)/1e4 : v; fs.writeFileSync(path.join(out, 'font.json'), JSON.stringify(res.meta, r3)); await br.close(); console.log('ok');
