// canyon.c - sculpts the CANYONBALLS canyon, bakes its light, and writes raw data for pack.py
//   gcc -O3 -march=native -ffast-math canyon.c -o canyon -lm -lpthread && ./canyon out/
// The player stands at the origin on the south rim, facing -z. The river runs right to left, 220 m down.
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
#include <pthread.h>
#define PI 3.14159265358979f
typedef struct { float x, y, z; } V3;
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float ss(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline V3 nrm(V3 v) { float l = sqrtf(v.x*v.x + v.y*v.y + v.z*v.z) + 1e-12f; return (V3){v.x/l, v.y/l, v.z/l}; }

// ---------- noise ----------
static inline uint32_t hsh(int x, int y, uint32_t s) { uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + s * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static inline float grad(int ix, int iy, float fx, float fy, uint32_t s) {
  static const float G[8][2] = {{1,0},{-1,0},{0,1},{0,-1},{.7071f,.7071f},{-.7071f,.7071f},{.7071f,-.7071f},{-.7071f,-.7071f}};
  const float *g = G[hsh(ix, iy, s) & 7]; return g[0]*fx + g[1]*fy; }
static float pn(float x, float y, uint32_t s) {
  float fx = floorf(x), fy = floorf(y); int ix = (int)fx, iy = (int)fy; fx = x - fx; fy = y - fy;
  float u = fx*fx*fx*(fx*(fx*6-15)+10), v = fy*fy*fy*(fy*(fy*6-15)+10);
  float a = grad(ix,iy,fx,fy,s), b = grad(ix+1,iy,fx-1,fy,s), c = grad(ix,iy+1,fx,fy-1,s), d = grad(ix+1,iy+1,fx-1,fy-1,s);
  return 1.42f * mixf(mixf(a,b,u), mixf(c,d,u), v); }
static float fbm(float x, float y, int o, uint32_t s) { float a = .5f, r = 0; for (int i = 0; i < o; i++) { r += a * pn(x, y, s + i*17); x = x*2.03f + 11.3f; y = y*2.03f - 7.7f; a *= .5f; } return r; }
static float ridg(float x, float y, int o, uint32_t s) { float a = .5f, r = 0; for (int i = 0; i < o; i++) { r += a * (1 - 2*fabsf(pn(x, y, s + i*17))); x = x*2.03f + 5.1f; y = y*2.03f + 3.7f; a *= .5f; } return r; }
static uint32_t rs = 1; static float rnd(void) { rs = rs * 1664525u + 1013904223u; return (rs >> 8) / 16777216.f; }

// ---------- river ----------
static const float RC[][2] = { {3400,-900},{2700,-720},{2100,-900},{1620,-1000},{1200,-800},{880,-612},{575,-560},{425,-455},{275,-300},{90,-212},{-105,-214},{-285,-318},{-415,-440},{-560,-520},{-800,-590},{-1150,-740},{-1650,-560},{-2200,-800},{-2800,-690},{-3500,-900} };
#define NRC (int)(sizeof RC / sizeof *RC)
static float rx[4000], rz[4000], rsl[4000]; static int nr;
static void river(void) {
  for (int i = 1; i + 2 < NRC; i++) for (int k = 0; k < 400; k++) {
    float t = k / 400.f, t2 = t*t, t3 = t2*t, p[2];
    for (int d = 0; d < 2; d++) p[d] = .5f*((2*RC[i][d]) + (-RC[i-1][d]+RC[i+1][d])*t + (2*RC[i-1][d]-5*RC[i][d]+4*RC[i+1][d]-RC[i+2][d])*t2 + (-RC[i-1][d]+3*RC[i][d]-3*RC[i+1][d]+RC[i+2][d])*t3);
    if (nr) { float dx = p[0]-rx[nr-1], dz = p[1]-rz[nr-1], l = sqrtf(dx*dx+dz*dz); if (l < 4) continue; rsl[nr] = rsl[nr-1] + l; }
    rx[nr] = p[0]; rz[nr++] = p[1]; }
}
// ---------- side canyons ----------
typedef struct { float x0, z0, x1, z1, e0, e1, c; } Seg;
static Seg sg[6000]; static int nsg;
static float ZN(float x) { return -1750 + 130 * pn(x/700.f, 3.3f, 77) ; }
static void trib(float x, float z, float ang, float len, float e0, float k, float c, int depth, uint32_t seed, float wig) {
  float st = 18, l = 0, a = ang; int n = 0; float next = 130 + 150*rnd();
  while (l < len) {
    a = ang + wig * (pn(l/110.f, seed*.37f, seed) * 1.1f + pn(l/38.f, seed*.61f, seed+5) * .5f);
    float nx = x + sinf(a)*st, nz = z - cosf(a)*st, e1 = e0 + k*st;
    if (nz < ZN(nx) || nsg > 5900) break;
    sg[nsg++] = (Seg){x, z, nx, nz, e0, e1, c}; x = nx; z = nz; e0 = e1; l += st; n++;
    if (depth > 0 && l > next) { float sgn = rnd() < .5f ? -1 : 1, L = (len - l) * (.25f + .35f*rnd()) + 60; if (L > 90) trib(x, z, a + sgn*(.65f + .55f*rnd()), L, e0 + 8, k*2.1f, c*1.08f, depth-1, seed*31 + n, wig*1.1f); next = l + 190 + 220*rnd(); }
  }
}
static void tribs(void) {
  rs = 90210;
  // one long straight one, like Bright Angel Canyon
  trib(-395, -432, .30f, 1650, 6, .135f, 1.10f, 2, 7, .18f);
  float s = 0; int side = 0;
  for (int i = 1; i < nr - 1; i++) {
    if (rsl[i] < s) continue; s = rsl[i] + 330 + 210*rnd();
    float x = rx[i], z = rz[i], tx = rx[i+1]-rx[i-1], tz = rz[i+1]-rz[i-1], a = atan2f(tx, -tz); // heading of travel
    if (x < -250 && x > -520) continue;
    float north = a + PI/2; // flow is right to left, so north is to the right of travel
    trib(x, z, north + (rnd()-.5f)*.8f, 620 + 950*rnd(), 8, .10f + .09f*rnd(), .92f + .2f*rnd(), 2, 100 + i, .5f); (void)side;
  }
}
// ---------- south rim outline (left to right) ----------
static const float SR[][2] = { {-3600,-240},{-2700,-260},{-1900,-60},{-1300,-190},{-900,-260},{-668,-392},{-600,-300},{-520,-120},{-400,-10},{-230,40},{-90,26},{-34,9},{-11,1.4f},{0,.72f},{11,1.3f},{34,8},{95,30},{240,46},{410,-10},{530,-130},{605,-300},{668,-402},{900,-300},{1300,-240},{1900,-120},{2700,-260},{3600,-240} };
#define NSR (int)(sizeof SR / sizeof *SR)
static float segd(float px, float pz, float ax, float az, float bx, float bz, float *t) { float dx = bx-ax, dz = bz-az, u = cl(((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz), 0, 1); *t = u; dx = ax+dx*u-px; dz = az+dz*u-pz; return sqrtf(dx*dx+dz*dz); }
static float qsouth(float x, float z) { // >0 out in the canyon, <0 on the plateau
  float b = 1e9f, t; for (int i = 0; i+1 < NSR; i++) { float d = segd(x, z, SR[i][0], SR[i][1], SR[i+1][0], SR[i+1][1], &t); if (d < b) b = d; }
  for (int i = 0; i+1 < NSR; i++) if (x >= SR[i][0] && x <= SR[i+1][0]) { float zr = mixf(SR[i][1], SR[i+1][1], (x-SR[i][0])/(SR[i+1][0]-SR[i][0])); return z < zr ? b : -b; }
  return z < -240 ? b : -b; }

// ---------- coarse fields ----------
#define GX0 -3500.f
#define GZ0 -3500.f
#define GS 4.f
#define GW 1750
#define GH 1050
static float *fE, *fD, *fQ, *H, *RAD[3], *SUNV; static int8_t *fN;
static inline float samp(const float *f, float x, float z) { float u = cl((x-GX0)/GS, 0, GW-1.01f), v = cl((z-GZ0)/GS, 0, GH-1.01f); int i = (int)u, j = (int)v; u -= i; v -= j; const float *p = f + j*GW + i; return mixf(mixf(p[0],p[1],u), mixf(p[GW],p[GW+1],u), v); }

// ---------- strata ----------
typedef struct { float E, b, t, w, j; } Cliff; // position, base height, top height, run, jitter
static const Cliff CN[] = { {30,-217,-196,9,5},{49,-192,-176,8,5},{66,-172,-160,2.2f,7},{98,-150,-146,2.0f,12},{126,-138,-127,5,9},{137,-125,-82,4.0f,9},{152,-78,-72,2,4},{163,-68,-61,2,4},{175,-57,-50,2,5},{188,-47,-41,2,5},{212,-30,-8,2.4f,6},{229,-3,6,2.0f,4},{239,9,16,2.0f,4} };
#define NCN (int)(sizeof CN / sizeof *CN)
static float profN(float e, float x, float z) {
  if (e < 20) return -223 + 2.6f * ss(0, 20, e);
  float pe = 20, py = -220.4f;
  for (int i = 0; i < NCN; i++) { const Cliff *c = CN + i; float E = c->E + c->j * 1.6f * fbm(x/55.f, z/55.f, 3, 300 + i*29); if (E < pe + .5f) E = pe + .5f;
    if (e < E) { float t = (e-pe)/(E-pe); return mixf(py, c->b, t*.55f + .45f*t*t); }
    if (e < E + c->w) { float t = (e-E)/c->w; return mixf(c->b, c->t, t); }
    pe = E + c->w; py = c->t; }
  return py + (e-pe)*.022f; }
// cliff below the south rim: near the platform (0) and elsewhere (1)
static const float CQ0[] = {0, .55f, 1.5f, 2.6f, 9, 30, 44, 47, 72, 118, 170};
static const float CQ1[] = {0, 3.5f, 16, 19, 36, 62, 72, 76, 98, 150, 220};
static const float CY0[] = {0, -34, -78, -121, -129, -143, -150, -164, -178, -205, -232};
static const float CY1[] = {0, -12, -18, -38, -50, -76, -80, -122, -140, -188, -232};
static float cliffS(float q, float w, float n) { q = q + n; if (q <= 0) return 0; float a = 0, ya = 0;
  for (int i = 1; i < 11; i++) { float b = mixf(CQ0[i], CQ1[i], w), yb = mixf(CY0[i], CY1[i], w); if (q < b) return mixf(ya, yb, (q-a)/(b-a)); a = b; ya = yb; } return -232; }
static float losD[3600]; // per tenth of a degree: distance to the near side of the playable river, 0 = no limit
static float height(float x, float z, float cell) {
  float r = sqrtf(x*x + z*z), near = ss(14, 90, r);
  float wx = x + near*(30*fbm(x/170.f, z/170.f, 3, 11) + 9*fbm(x/40.f, z/40.f, 3, 21)), wz = z + near*(30*fbm(x/170.f, z/170.f, 3, 31) + 9*fbm(x/40.f, z/40.f, 3, 41));
  float d = samp(fD, x, z); // the river itself is never warped
  int u = (int)cl((x-GX0)/GS+.5f, 0, GW-1), v = (int)cl((z-GZ0)/GS+.5f, 0, GH-1); int north = fN[v*GW+u];
  float ew = ss(20, 60, d), h;
  float fine = cell < 6 ? 2.6f*fbm(x/11.f, z/11.f, 3, 51) : 0;
  if (cell < 1.6f) fine += .9f*fbm(x/2.7f, z/2.7f, 3, 61);
  if (north) {
    float e = mixf(d, samp(fE, wx, wz), ew); e = d < 20 ? d : fmaxf(e, 20);
    float gul = ridg(x/46.f, z/46.f, 3, 71); e += ew*(gul*7 + fine*1.4f);
    h = profN(fmaxf(e, d < 20 ? d : 20.01f), x, z) + ew*(.8f*fbm(x/19.f, z/19.f, 3, 81));
    if (h > 3) h += 3*ss(3, 14, h)*fbm(x/160.f, z/160.f, 3, 91);
  } else {
    float q = samp(fQ, wx, wz); if (r < 60) q = mixf(qsouth(x, z), q, ss(30, 60, r));
    float w = ss(22, 120, r), out = ss(720, 980, fabsf(x));
    float fl = d < 20 ? -223 + 2.6f*ss(0, 20, d) : -220.4f + 1.9f*ss(20, 27, d) + 5.5f*ss(27, 110, d) + 5*ss(80, 260, d) + ss(40, 120, d)*(3.4f*fbm(x/70.f, z/70.f, 4, 101) + 1.6f*ridg(x/33.f, z/33.f, 3, 111));
    float en = d + ew*(ridg(x/46.f, z/46.f, 3, 71)*7 + fine), pn_ = profN(fmaxf(en, d < 20 ? d : 20.01f), x, z);
    float nz = near*(5*fbm(x/26.f, z/26.f, 3, 121) + fine) + (1-near)*(cell < 1.6f ? .20f*fbm(x/1.7f, z/1.7f, 3, 131)*ss(.0f, 3, fabsf(x)+.4f) + .5f*fbm(x/6.f, z/6.f, 2, 133)*ss(3, 14, r) : 0);
    float cs = q + nz > 0 ? cliffS(q, w, nz) : fminf(8, (-q-nz)*.018f*near) - .075f + near*1.4f*fbm(x/60.f, z/60.f, 3, 141) + .05f*fbm(x/2.f, z/2.f, 2, 143);
    if (q + nz > 0) cs -= .075f;
    fl = mixf(fl, fminf(pn_, 6), out);
    float kk = 6*ss(-60, -190, cs); h = kk > .1f ? ({ float a = fl, b = cs, m = cl(.5f + .5f*(a-b)/kk, 0, 1); mixf(b, a, m) + kk*m*(1-m)*.6f; }) : fmaxf(fl, cs);
    if (d < 27) h = fminf(h, fl + .2f);
    // never let a hill hide the playable river from the platform
    float a = atan2f(x, -z)*180/PI; int ia = (int)((a+180)*10); if (ia >= 0 && ia < 3600 && losD[ia] > 0 && r < losD[ia]) { float L = -219 * (r/losD[ia]) - .6f - 1.5f*(1-r/losD[ia]); if (r > 8 && h > L) h = mixf(h, L, ss(8, 24, r)); }
  }
  return h; }

// ---------- colour (linear) ----------
static V3 ramp(const float (*k)[4], int n, float y) { if (y <= k[0][0]) return (V3){k[0][1],k[0][2],k[0][3]}; for (int i = 0; i+1 < n; i++) if (y < k[i+1][0]) { float t = (y-k[i][0])/(k[i+1][0]-k[i][0]); return (V3){mixf(k[i][1],k[i+1][1],t),mixf(k[i][2],k[i+1][2],t),mixf(k[i][3],k[i+1][3],t)}; } return (V3){k[n-1][1],k[n-1][2],k[n-1][3]}; }
static const float KC[][4] = { // cliffs, sRGB
 {-224,.30f,.25f,.23f},{-200,.31f,.25f,.25f},{-176,.36f,.28f,.27f},{-173,.40f,.31f,.26f},{-171,.53f,.37f,.25f},{-160,.58f,.42f,.29f},{-158,.52f,.47f,.34f},{-140,.55f,.49f,.36f},{-126,.60f,.47f,.34f},
 {-124,.69f,.36f,.23f},{-104,.74f,.38f,.24f},{-84,.71f,.35f,.22f},{-82,.60f,.27f,.18f},{-74,.73f,.42f,.28f},{-70,.58f,.26f,.17f},{-63,.72f,.40f,.26f},{-59,.57f,.25f,.16f},{-52,.71f,.38f,.25f},{-49,.60f,.27f,.17f},{-43,.66f,.32f,.21f},
 {-40,.54f,.22f,.15f},{-32,.57f,.24f,.16f},{-30,.86f,.75f,.60f},{-12,.88f,.79f,.65f},{-10,.72f,.60f,.45f},{-5,.74f,.63f,.48f},{-4,.84f,.77f,.64f},{4,.80f,.72f,.58f},{14,.85f,.79f,.67f},{30,.82f,.75f,.62f} };
static const float KS[][4] = { // slopes and soil, sRGB
 {-224,.62f,.52f,.40f},{-219,.76f,.65f,.50f},{-216.5f,.66f,.49f,.35f},{-212,.60f,.40f,.28f},{-200,.57f,.38f,.27f},{-176,.48f,.36f,.30f},{-168,.56f,.43f,.31f},{-160,.50f,.44f,.32f},{-146,.49f,.45f,.32f},{-134,.55f,.45f,.32f},{-124,.63f,.42f,.29f},{-84,.66f,.36f,.24f},{-50,.65f,.33f,.21f},{-34,.60f,.29f,.19f},{-28,.72f,.55f,.41f},{-10,.70f,.59f,.43f},{0,.70f,.62f,.47f},{30,.66f,.60f,.44f} };
static float lin(float c) { return c < .04045f ? c/12.92f : powf((c+.055f)/1.055f, 2.4f); }
static V3 albedo(float y, float up) { V3 a = ramp(KC, sizeof KC/sizeof *KC, y), b = ramp(KS, sizeof KS/sizeof *KS, y); float t = ss(.55f, .85f, up); return (V3){lin(mixf(a.x,b.x,t)), lin(mixf(a.y,b.y,t)), lin(mixf(a.z,b.z,t))}; }

// ---------- light ----------
static V3 SUN; static const V3 SUNC = {1.0f, .80f, .55f};
static V3 sky(V3 d) { float h = cl(d.y, 0, 1), s = cl(d.x*SUN.x + d.y*SUN.y + d.z*SUN.z, 0, 1); float g = powf(s, 6)*.55f; return (V3){mixf(.62f,.17f,powf(h,.55f)) + g, mixf(.60f,.30f,powf(h,.55f)) + g*.72f, mixf(.60f,.62f,powf(h,.55f)) + g*.40f}; }
static float occ(float x, float y, float z, V3 d, float t0, float g, float tmax, float *ht) { for (float t = t0; t < tmax; t *= g) { float py = y + d.y*t; if (py > 48) return 0; if (samp(H, x + d.x*t, z + d.z*t) > py + .4f + t*.002f) { *ht = t; return 1; } } return 0; }
static V3 normal(float x, float z, float s) { float a = height(x+s,z,s) - height(x-s,z,s), b = height(x,z+s,s) - height(x,z-s,s); return nrm((V3){-a, 2*s, -b}); }
static float sunvis(float x, float y, float z, V3 n) { float v = 0, ht; for (int i = 0; i < 8; i++) { float a = i*2.399963f, r = .022f*sqrtf((i+.5f)/8); V3 d = nrm((V3){SUN.x + r*cosf(a), SUN.y + r*sinf(a)*.8f, SUN.z + r*sinf(a+1)}); v += 1 - occ(x + n.x*1.5f, y + n.y*1.5f + .3f, z + n.z*1.5f, d, 4, 1.09f, 1600, &ht); } return v/8; }
static void bake(float x, float y, float z, V3 n, uint32_t seed, float *sun, V3 *amb) {
  float nl = n.x*SUN.x + n.y*SUN.y + n.z*SUN.z; *sun = nl > 0 ? nl * sunvis(x, y, z, n) : 0;
  V3 t = fabsf(n.y) < .9f ? nrm((V3){n.z, 0, -n.x}) : (V3){1,0,0}, b = {n.y*t.z - n.z*t.y, n.z*t.x - n.x*t.z, n.x*t.y - n.y*t.x}; V3 c = {0,0,0};
  float off = (hsh((int)seed, 5, 9) & 1023)/1024.f*6.2832f; const int N = 36;
  for (int i = 0; i < N; i++) { float u = (i+.5f)/N, r = sqrtf(u), a = i*2.399963f + off, k = sqrtf(1-u); float ca = r*cosf(a), sa = r*sinf(a); V3 d = {t.x*ca + b.x*sa + n.x*k, t.y*ca + b.y*sa + n.y*k, t.z*ca + b.z*sa + n.z*k}; float ht;
    int hit = d.y < -.02f || occ(x + n.x*1.2f, y + n.y*1.2f + .3f, z + n.z*1.2f, d, 3, 1.24f, 1000, &ht);
    if (d.y < -.02f) ht = fminf(500, (y + 215)/-d.y); if (hit) { float hx = x + d.x*ht, hz = z + d.z*ht; c.x += samp(RAD[0],hx,hz); c.y += samp(RAD[1],hx,hz); c.z += samp(RAD[2],hx,hz); } else { V3 s = sky(d); c.x += s.x; c.y += s.y; c.z += s.z; } }
  *amb = (V3){c.x/N, c.y/N, c.z/N}; }

// ---------- threads ----------
typedef struct { void (*f)(int); int a, b; } Job;
static void *runj(void *p) { Job *j = p; for (int i = j->a; i < j->b; i += 2) j->f(i); return 0; }
static void par(void (*f)(int), int n) { pthread_t t[2]; Job j[2] = {{f,0,n},{f,1,n}}; for (int i = 0; i < 2; i++) pthread_create(t+i, 0, runj, j+i); for (int i = 0; i < 2; i++) pthread_join(t[i], 0); }
static void rowField(int j) { for (int i = 0; i < GW; i++) { float x = GX0 + i*GS, z = GZ0 + j*GS, b = 1e9f, t; int bi = 0;
    for (int k = 0; k < nr; k++) { float dx = rx[k]-x, dz = rz[k]-z, q = dx*dx + dz*dz; if (q < b) { b = q; bi = k; } }
    int a = bi ? bi-1 : 0, c = bi+1 < nr ? bi+1 : bi; float d = fminf(segd(x,z,rx[a],rz[a],rx[bi],rz[bi],&t), bi < nr-1 ? segd(x,z,rx[bi],rz[bi],rx[c],rz[c],&t) : 1e9f);
    float cr = (rx[c]-rx[a])*(z-rz[a]) - (rz[c]-rz[a])*(x-rx[a]); fN[j*GW+i] = cr > 0; fD[j*GW+i] = d; float e = d;
    for (int k = 0; k < nsg; k++) { Seg *s = sg + k; float lo = s->e0; if (lo >= e) continue; float mx = .5f*(s->x0+s->x1)-x, mz = .5f*(s->z0+s->z1)-z; float md = sqrtf(mx*mx+mz*mz) - 10; if (lo + md*s->c >= e) continue; float dd = segd(x,z,s->x0,s->z0,s->x1,s->z1,&t); float v = mixf(s->e0,s->e1,t) + dd*s->c; if (v < e) e = v; }
    fE[j*GW+i] = e; fQ[j*GW+i] = qsouth(x, z); } }
static void rowH(int j) { for (int i = 0; i < GW; i++) H[j*GW+i] = height(GX0 + i*GS, GZ0 + j*GS, GS); }
static void rowRad(int j) { for (int i = 0; i < GW; i++) { float x = GX0 + i*GS, z = GZ0 + j*GS, y = H[j*GW+i]; int a = i ? i-1 : 0, b = i < GW-1 ? i+1 : i, c = j ? j-1 : 0, d = j < GH-1 ? j+1 : j;
    V3 n = nrm((V3){-(H[j*GW+b]-H[j*GW+a]), (b-a)*GS, -(H[d*GW+i]-H[c*GW+i])}); float nl = n.x*SUN.x+n.y*SUN.y+n.z*SUN.z, ht, v = nl > 0 ? nl*(1-occ(x+n.x*3, y+n.y*3+.5f, z+n.z*3, SUN, 5, 1.12f, 1600, &ht)) : 0; V3 al = albedo(y, n.y);
    SUNV[j*GW+i] = v; RAD[0][j*GW+i] = al.x*(v*SUNC.x*2.6f + .20f); RAD[1][j*GW+i] = al.y*(v*SUNC.y*2.6f + .20f); RAD[2][j*GW+i] = al.z*(v*SUNC.z*2.6f + .24f); } }
// ---------- polar mesh ----------
#define NT 2048
#define CZ 2.0f // the mesh is polar around this spot on solid ground, so its centre hole hides under the planks
static float ring[2400]; static int nring; static float *PY, *PS, *PU; static V3 *PA;
static void col(int t) { float a = t*2*PI/NT, sx = sinf(a), cz = -cosf(a); for (int k = 0; k < nring; k++) { float r = ring[k], x = sx*r, z = CZ + cz*r, c = fmaxf(.12f, fminf(r*.0045f, 4)); int o = k*NT + t; float y = height(x, z, fmaxf(.4f, r*.004f)); V3 n = normal(x, z, c); PY[o] = y; PU[o] = n.y; bake(x, y, z, n, o, PS+o, PA+o); } }

int main(int argc, char **argv) {
  char fn[512]; const char *out = argc > 1 ? argv[1] : "."; int quick = argc > 2;
  river(); tribs(); fprintf(stderr, "river %d samples, %.0f m; %d side-canyon pieces\n", nr, rsl[nr-1], nsg);
  { float az = 238*PI/180, el = 36*PI/180; SUN = nrm((V3){sinf(az)*cosf(el), sinf(el), -cosf(az)*cosf(el)}); } // from the left, a bit behind
  size_t N = (size_t)GW*GH; fE = malloc(N*4); fD = malloc(N*4); fQ = malloc(N*4); H = malloc(N*4); SUNV = malloc(N*4); fN = malloc(N); for (int i = 0; i < 3; i++) RAD[i] = malloc(N*4);
  par(rowField, GH);
  int s0 = -1, s1 = -1; for (int i = 0; i < nr; i++) { if (s0 < 0 && rx[i] < 640 && rz[i] > -640) s0 = i; if (s1 < 0 && rx[i] < -470) s1 = i; }
  for (int i = s0; i <= s1; i++) { float r = sqrtf(rx[i]*rx[i]+rz[i]*rz[i]), a = atan2f(rx[i], -rz[i])*180/PI; float D = r - 15; int ia = (int)((a+180)*10); for (int k = ia-6; k <= ia+6; k++) if (k >= 0 && k < 3600 && (losD[k] == 0 || D > losD[k])) losD[k] = D; }
  fprintf(stderr, "playable river: samples %d..%d, %.0f m, from (%.0f,%.0f) to (%.0f,%.0f)\n", s0, s1, rsl[s1]-rsl[s0], rx[s0], rz[s0], rx[s1], rz[s1]);
  par(rowH, GH); par(rowRad, GH);
  { float r = .5f; while (r < 3300 && nring < 2399) { ring[nring++] = r; float g = r < 130 ? r*.0115f : r < 1050 ? fmaxf(1.5f, fminf(r*.0115f, 2.4f)) : r*.0036f; if (quick) g *= 1.7f; r += fmaxf(g, .03f); } }
  size_t M = (size_t)NT*nring; PY = malloc(M*4); PS = malloc(M*4); PU = malloc(M*4); PA = malloc(M*sizeof(V3)); fprintf(stderr, "%d rings x %d = %zu vertices\n", nring, NT, M);
  par(col, NT);
  // visibility check of the playable river
  int bad = 0, tot = 0; for (int i = s0; i <= s1; i++) for (int k = -1; k <= 1; k++) { float tx = rx[i+1]-rx[i-1], tz = rz[i+1]-rz[i-1], l = sqrtf(tx*tx+tz*tz), X = rx[i] - tz/l*12*k, Z = rz[i] + tx/l*12*k; int vis = 1; for (float t = .02f; t < .995f; t += .004f) if (height(X*t, Z*t, 3) > mixf(1.3f, -218.6f, t)) { vis = 0; break; } tot++; if (!vis) { bad++; if (k == 0) fprintf(stderr, " hidden at s=%.0f (%.0f,%.0f)\n", rsl[i]-rsl[s0], X, Z); } }
  fprintf(stderr, "river points hidden from the platform: %d of %d\n", bad, tot);
  FILE *f; 
  snprintf(fn, 512, "%s/mesh.raw", out); f = fopen(fn, "wb"); int hd[4] = {NT, nring, 0, 0}; fwrite(hd, 4, 4, f); fwrite(ring, 4, nring, f); fwrite(PY, 4, M, f); fwrite(PU, 4, M, f); fwrite(PS, 4, M, f); fwrite(PA, sizeof(V3), M, f); fclose(f);
  snprintf(fn, 512, "%s/river.raw", out); f = fopen(fn, "wb"); int hr[4] = {nr, s0, s1, 0}; fwrite(hr, 4, 4, f); for (int i = 0; i < nr; i++) { float a[2]; V3 up = {0,1,0}, am; bake(rx[i], -219.5f, rz[i], up, i, a, &am); float o[7] = {rx[i], rz[i], rsl[i], a[0], am.x, am.y, am.z}; fwrite(o, 4, 7, f); } fclose(f);
  // bullet-collision heights: 5 m grid, x -950..950, z -1400..60
  snprintf(fn, 512, "%s/hit.raw", out); f = fopen(fn, "wb"); for (int j = 0; j < 293; j++) for (int i = 0; i < 381; i++) { float h = height(-950 + i*5.f, -1400 + j*5.f, 3); fwrite(&h, 4, 1, f); } fclose(f);
  // the wall under the platform: z for each x (-15..15) and depth (0..-160, every 2 m)
  snprintf(fn, 512, "%s/wall.raw", out); f = fopen(fn, "wb"); for (int i = -15; i <= 15; i++) for (int k = 0; k <= 80; k++) { float y = -.3f - k*2, z = 2; while (z > -140 && height(i, z, .4f) > y) z -= .03f; fwrite(&z, 4, 1, f); } fclose(f);
  // plants: x y z size kind light
  snprintf(fn, 512, "%s/plants.raw", out); f = fopen(fn, "wb"); rs = 4242; int np = 0, kn[4] = {0}; 
  for (int it = 0; it < 900000 && np < 3400; it++) { float x, z; int zone = it % 3; if (zone == 0) { int i = s0 - 60 + (int)(rnd()*(s1-s0+120)); float o = (21 + 34*powf(rnd(),1.6f))*(rnd() < .5f ? -1 : 1), tx = rx[i+1]-rx[i-1], tz = rz[i+1]-rz[i-1], l = sqrtf(tx*tx+tz*tz); x = rx[i] - tz/l*o; z = rz[i] + tx/l*o; } else { float r = zone == 1 ? 12 + 1500*powf(rnd(),1.3f) : 60 + 760*rnd(), a = (zone == 1 ? rnd()*2-1 : rnd()*1.1f-.55f)*PI; x = sinf(a)*r; z = -cosf(a)*r; }
    float r = sqrtf(x*x+z*z); if (r < 11) continue; float y = height(x, z, 3); V3 n = normal(x, z, 2); int k = -1; float s = 1; if (y < -219.6f || n.y < .86f) continue;
    if (y > -9) { k = 0; if (kn[0] > 1250 || fbm(x/90.f, z/90.f, 3, 501) < -.12f) continue; s = 3.2f + 3.6f*rnd(); if (r < 40) s *= .8f; if (z < 3 && fabsf(x) < 26) continue; }
    else if (y < -212 && samp(fD,x,z) < 60) { k = 1; if (kn[1] > 950 || fbm(x/45.f, z/45.f, 2, 511) < -.05f) continue; s = 2.4f + 3.8f*rnd(); }
    else { k = 2; if (kn[2] > 1200 || rnd() > .35f) continue; s = 1.1f + 1.7f*rnd(); if (y < -200) s *= 1.15f; }
    V3 up = {0,1,0}, am; float su; bake(x, y+s*.6f, z, up, np, &su, &am); float o[6] = {x, y, z, s, k, su}; fwrite(o, 4, 6, f); np++; kn[k]++; }
  fclose(f); fprintf(stderr, "plants %d (rim %d, river %d, slope %d)\n", np, kn[0], kn[1], kn[2]);
  // quick look: floating-horizon render from the platform
  for (int pic = 0; pic < 2; pic++) { int W = 1500, Hh = 760; float *px = calloc(W*Hh*3, 4); float a0 = pic ? -28*PI/180 : -72*PI/180, a1 = pic ? 28*PI/180 : 72*PI/180, p1 = pic ? 4*PI/180 : 10*PI/180, p0 = pic ? -24.4f*PI/180 : -63*PI/180;
    for (int i = 0; i < W; i++) { float a = a0 + (a1-a0)*i/W; int t = ((int)(a/(2*PI)*NT + NT + .5f)) % NT; float top = p0; for (int k = 0; k < nring; k++) { int o = k*NT + t; float r = ring[k], ph = atan2f(PY[o]-1.6f, r); if (ph <= top) continue; V3 al = albedo(PY[o] + 1.2f*fbm(r*.2f, t*.02f, 3, 9), PU[o]); float dist = sqrtf(r*r + PY[o]*PY[o]), fg = .92f*(1-expf(-dist/3600.f)), L[3] = {PS[o]*SUNC.x*2.6f + PA[o].x*1.1f, PS[o]*SUNC.y*2.6f + PA[o].y*1.1f, PS[o]*SUNC.z*2.6f + PA[o].z*1.1f}; float c[3] = {al.x*L[0], al.y*L[1], al.z*L[2]}, hz[3] = {.40f,.50f,.74f}; float dr = samp(fD, sinf(a)*r, -cosf(a)*r); if (dr < 20 && PY[o] < -219.9f) { c[0] = .12f; c[1] = .17f; c[2] = .12f; }
          int y0 = (int)((p1-ph)/(p1-p0)*Hh), y1 = (int)((p1-top)/(p1-p0)*Hh); for (int y = y0 < 0 ? 0 : y0; y < y1 && y < Hh; y++) for (int q = 0; q < 3; q++) px[(y*W+i)*3+q] = mixf(c[q], hz[q], fg); top = ph; }
      for (int y = 0; y < Hh; y++) { float ph = p1 - (p1-p0)*y/Hh; if (ph > top) { px[(y*W+i)*3] = .55f; px[(y*W+i)*3+1] = .66f; px[(y*W+i)*3+2] = .86f; } } }
    snprintf(fn, 512, "%s/look%d.ppm", out, pic); f = fopen(fn, "wb"); fprintf(f, "P6 %d %d 255\n", W, Hh); for (int i = 0; i < W*Hh*3; i++) { float c = px[i]*.78f; c = (c*(2.51f*c+.03f))/(c*(2.43f*c+.59f)+.14f); fputc((int)(255*powf(cl(c,0,1), 1/2.2f)), f); } fclose(f); free(px); }
  return 0; }
