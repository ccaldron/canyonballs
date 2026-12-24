"""Synthesizes every sound effect and the music from scratch. usage: sfx.py <out dir> [crew-voice dir]   (ONLY=pot,glass keeps just those)"""
import sys, os, subprocess, pathlib
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
SR = 32000; out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); R = np.random.default_rng(7)
def T(d): return np.arange(int(d*SR))/SR
def nz(d): return R.standard_normal(int(d*SR))
def f_(x, lo=None, hi=None, n=2):
    if lo and hi: s = butter(n, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(n, lo, 'high', fs=SR, output='sos')
    else: s = butter(n, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)
def ex(d, tau, a=.002): t = T(d); return np.exp(-t/tau)*np.minimum(1, t/a)
def sweep(d, f0, f1, k=1.0): t = T(d); f = f1+(f0-f1)*np.exp(-t*k/d*5); return np.sin(2*np.pi*np.cumsum(f)/SR)
def fit(*xs): n = max(len(x) for x in xs); return sum(np.pad(x, (0, n-len(x))) for x in xs)
def at(x, t, total=None): y = np.concatenate([np.zeros(int(t*SR)), x]); return y if total is None else np.pad(y, (0, max(0, int(total*SR)-len(y))))[:int(total*SR)]
def canyon(x, taps, L, wet=1.0, seed=1):  # discrete slaps off far walls, each darker and blurrier; stereo
    r = np.random.default_rng(seed); n = int(L*SR); o = np.zeros((2, n)); o[:, :min(n, len(x))] += x[:n]
    for i, (t, g, fc, blur) in enumerate(taps):
        ir = r.standard_normal(int(blur*SR))*np.exp(-np.arange(int(blur*SR))/SR/(blur*.35)); ir /= np.sqrt(np.sum(ir**2))
        w = f_(fftconvolve(x, ir), hi=fc); p = r.uniform(.15, .85); k = int(t*SR); w = w[:max(0, n-k)]
        o[0, k:k+len(w)] += w*g*wet*np.cos(p*np.pi/2)*1.3; o[1, k:k+len(w)] += w*g*wet*np.sin(p*np.pi/2)*1.3
    return o
def save(name, x, peak=.9, br='64k', drive=1.0):
    if ONLY and name not in ONLY: return
    x = np.atleast_2d(np.asarray(x, float)); x = x/np.max(np.abs(x))*drive; x = np.tanh(x)/np.tanh(drive)*peak
    n = x.shape[1]; k = min(n//4, int(.02*SR));
    if name not in LOOPS: x[:, -k:] *= np.linspace(1, 0, k)
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac',str(x.shape[0]),'-i','-','-c:a','libmp3lame','-b:a',br,str(out/f'{name}.mp3')], input=x.T.astype('<f4').tobytes(), check=True)
    print(f'{name:9s} {n/SR:5.2f}s ch{x.shape[0]}')
ONLY = set(filter(None, os.environ.get('ONLY', '').split(','))); LOOPS = {'wind','saw','fuse','heart','mcalm','mwave','mboss'}
def loop(x, fade): # crossfade the tail into the head, then add .25 s of wrap on both ends (loopStart = .25)
    x = np.atleast_2d(x); k = int(fade*SR); n = x.shape[1]-k; y = x[:, :n].copy(); w = np.linspace(0, 1, k); y[:, :k] = x[:, :k]*np.sqrt(w)+x[:, n:]*np.sqrt(1-w); p = int(.25*SR); return np.concatenate([y[:, -p:], y, y[:, :p]], 1)

# ---- guns and bangs
crack = f_(nz(.25), 900, 9000)*ex(.25, .011, .0002)*1.5; blast = f_(nz(.6), 90, 2200)*ex(.6, .055, .0005)*1.6; thump = sweep(.5, 150, 42, 2.2)*ex(.5, .13, .001)*1.7
dry = np.tanh(fit(crack, blast, thump)*1.6)
save('shot', canyon(dry, [(.31,.30,3200,.05),(.52,.26,2400,.09),(.93,.30,1800,.14),(1.38,.20,1300,.2),(1.95,.17,1000,.26),(2.7,.11,750,.32),(3.6,.07,560,.4)], 4.8, 1.0, 3), .95, '80k', 1.6)
def clack(f, d=.05, g=1): return (f_(nz(.12), f*.6, f*1.6)*ex(.12, d*.35, .0004)+np.sin(2*np.pi*f*.5*T(.12))*ex(.12, d*.5, .0004)*.5)*g
save('bolt', fit(at(clack(2300), 0), at(clack(1500,.07), .10), at(f_(nz(.12),1500,5000)*np.hanning(int(.12*SR))*.25, .12), at(clack(1900,.06), .27), at(clack(2700,.05,1.1), .33)), .6)
save('reload', fit(at(clack(1200,.08), 0), at(f_(nz(.25),700,3500)*np.hanning(int(.25*SR))*.3, .08), at(clack(900,.12,1.2), .42), at(clack(1700,.07), .62), at(clack(2400), .98), at(clack(1500,.08,1.1), 1.14)), .6)
save('dry', clack(2600,.04), .5)
def boomf(d=3.6, lo=48, seed=2):
    b = fit(f_(nz(1.8), None, 420)*ex(1.8, .42, .004)*3, f_(nz(.7), 200, 3000)*ex(.7, .09, .001)*1.3, sweep(1.2, 95, lo*.6, 1.6)*ex(1.2, .32, .002)*1.6)
    deb = np.zeros(int(1.6*SR))
    for _ in range(46): i = int(R.uniform(.12, 1.4)*SR); c = f_(nz(.05), 700, 5200)*ex(.05, .008, .0005)*R.uniform(.05, .3); deb[i:i+len(c)] += c[:len(deb)-i]
    return canyon(np.tanh(fit(b, deb)*1.3), [(.45,.3,1500,.12),(.9,.24,1000,.2),(1.5,.18,700,.3),(2.3,.11,480,.4)], d, 1, seed)
save('boom', boomf(), .95, '72k', 1.7)
save('cannon', canyon(np.tanh(fit(f_(nz(.9), None, 650)*ex(.9, .16, .002)*3, sweep(.9, 110, 38, 2)*ex(.9, .22, .001)*1.8)), [(.38,.36,900,.14),(.85,.26,650,.24),(1.5,.15,420,.35)], 2.6, 1, 5), .9, '56k', 1.4)
t = T(4.6); f = 640+1350*np.exp(-t/2.6)+14*np.sin(2*np.pi*6.2*t); ph = 2*np.pi*np.cumsum(f)/SR
save('whistle', (np.sin(ph)+.28*np.sin(2*ph)+.1*np.sin(3*ph)+f_(nz(4.6), 900, 2600)*.10)*(.25+.75*(t/4.6)**1.4)*np.minimum(1, t/.08), .7, '48k')
def wood(g=1.0): 
    y = np.zeros(int(1.3*SR))
    for k, tt in enumerate([0, .035, .09, .16]): 
        c = f_(nz(.22), 500, 4200)*ex(.22, .02, .0004)*(1.3-.2*k); m = sum(np.sin(2*np.pi*fr*T(.22)+k)*ex(.22, tau, .0005)*a for fr, tau, a in [(170,.05,1.2),(395,.04,.9),(742,.03,.6),(1230,.02,.4)]); i = int(tt*SR); y[i:i+len(c)] += (c+m)*(1.1-.2*k)
    for _ in range(34): i = int((.18+R.exponential(.25))*SR); c = f_(nz(.03), 1200, 6500)*ex(.03, .005, .0003)*R.uniform(.05, .35); y[i:i+len(c)] += c[:max(0, len(y)-i)] if i < len(y) else 0
    return y
save('crack', wood(), .95, '64k', 1.5)
t = T(1.7); save('splash', f_(nz(1.7), 350, 5200)*np.minimum(1, t/.025)*np.exp(-t/.34)+f_(nz(1.7), None, 260)*np.exp(-t/.1)*2+sum(at(sweep(.12, 420+260*k, 900+300*k, .4)*ex(.12, .03, .006)*.16, .3+.13*k, 1.7) for k in range(7)), .8, '56k')
t = T(.9); f = 1500+3000*np.exp(-t/.16)+90*np.sin(2*np.pi*31*t); save('ricochet', np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.22)*np.minimum(1, t/.004)+fit(f_(nz(.2), 1500, 7000)*ex(.2, .012, .0003)*1.4, np.zeros(len(t))), .55, '48k')
save('dirt', f_(nz(.5), 160, 1500)*ex(.5, .06, .002)+f_(nz(.5), 1500, 6000)*ex(.5, .03, .001)*.4, .6, '48k')
save('bonk', sweep(.3, 760, 330, 2)*ex(.3, .055, .001)+f_(nz(.3), 400, 2600)*ex(.3, .012, .0004)*.9+sweep(.3, 180, 70, 2)*ex(.3, .06, .001), .8, '48k', 1.4)
def bell(f, d=1.4, tau=.42): return sum(np.sin(2*np.pi*f*r*T(d)+i)*ex(d, tau/(1+i*.8), .001)*a for i, (r, a) in enumerate([(1,1),(2.0,.5),(2.76,.55),(5.4,.3),(8.93,.14)]))
save('ding', bell(1318), .6, '56k'); save('gong', bell(392, 2.2, .8)+f_(nz(2.2), 1500, 7000)*ex(2.2, .02, .0005)*.8, .75, '56k')
co = np.zeros(int(1.3*SR))
for k in range(13): i = int((.30+.05*k+R.uniform(0, .03))*SR); c = bell(3000+R.uniform(-600, 1500), .25, .06)*R.uniform(.12, .35); co[i:i+len(c)] += c[:len(co)-i]
save('cash', fit(at(clack(900,.1,1.2), 0), at(bell(2093, 1.2, .3), .07), at(clack(420,.14,1.3), .2), co), .7, '64k')
def squawk(p, d=.55): t = T(d); f = p*(1+.55*np.sin(np.pi*np.minimum(1, t/d*1.15))**.7)*(1+.05*np.sin(2*np.pi*38*t)); s = np.sign(np.sin(2*np.pi*np.cumsum(f)/SR))*.5+np.sin(4*np.pi*np.cumsum(f)/SR); s = s*(.6+.4*np.sin(2*np.pi*74*t)); return (f_(s, 900, 3600)+f_(nz(d), 1500, 5000)*.25)*np.sin(np.pi*np.minimum(1, t/d))**.4
save('squawk', fit(squawk(760, .42), at(squawk(980, .36), .40)), .7, '48k'); save('squawk2', squawk(620, .75), .7, '48k')
t = T(1.7); f = 2500-900*(t/1.7)**1.3+60*np.sin(2*np.pi*41*t); s = np.sin(2*np.pi*np.cumsum(f)/SR)+.5*np.sin(4*np.pi*np.cumsum(f)/SR); s = (s*(.7+.3*np.sin(2*np.pi*57*t))+f_(nz(1.7), 1800, 5200)*.35)*np.minimum(1, t/.05)*np.exp(-np.maximum(0, t-.5)/.4)
save('screech', canyon(s*.7, [(.4,.3,2400,.08),(.95,.2,1600,.16),(1.6,.1,1000,.2)], 2.9, 1, 9), .6, '56k')
t = T(1.25); s = f_(nz(1.25), 900, 4800)*(np.abs(np.sin(2*np.pi*1.6*t))**.6)*(1+.4*np.sin(2*np.pi*95*t)); save('saw', loop(np.concatenate([s, s]), .1), .5, '48k')
t = T(1.6); save('fuse', loop(f_(nz(1.6), 3000)*(.35+.65*np.abs(f_(nz(1.6), None, 26))*5), .15), .4, '48k')
hb = fit(sweep(.3, 82, 40, 2)*ex(.3, .07, .006), at(sweep(.3, 70, 36, 2)*ex(.3, .06, .006)*.75, .24), np.zeros(int(.9*SR))); p = int(.25*SR); save('heart', np.concatenate([hb[-p:], hb, hb[:p]]), .9, '40k')
t = T(.8); save('slow', sweep(.8, 520, 60, 1.1)*np.exp(-t/.3)*np.minimum(1, t/.02)+f_(nz(.8), 200, 1100)*np.exp(-t/.18)*.35, .55, '48k')
save('pop', f_(nz(.22), 300, 7000)*ex(.22, .013, .0003)+sweep(.22, 400, 120, 2)*ex(.22, .03, .0005), .8, '48k')
t = T(1.1); save('splat', f_(nz(1.1), 120, 1900)*(np.exp(-t/.07)+.5*np.exp(-np.maximum(0, t-.13)/.09)*(t > .13)+.3*np.exp(-np.maximum(0, t-.3)/.12)*(t > .3))+sweep(1.1, 160, 48, 2.5)*ex(1.1, .12, .001)*1.5, .9, '56k', 1.4)
t = T(3.0); save('fall', (f_(nz(3), 250, 1500)*(t/3)**1.6+f_(nz(3), 1400, 5000)*(t/3)**2.6*.6), .7, '48k')
j = np.zeros(int(3.6*SR))
for k in range(36):
    for _ in range(5): i = int((k*.1+R.uniform(0, .02))*SR); c = np.sin(2*np.pi*R.uniform(4200, 9500)*T(.16))*ex(.16, .035, .001)*(.5+.5*(k % 4 == 0))*.3; j[i:i+len(c)] += c[:max(0, len(j)-i)]
save('sleigh', j*np.sin(np.pi*T(3.6)[:len(j)]/3.6)**.5, .4, '64k')
def bray(): 
    y = []; 
    for a, b, d, r in [(520, 980, .36, 60), (430, 250, .55, 38), (560, 940, .3, 60), (400, 210, .7, 34)]: t = T(d); f = a+(b-a)*(t/d)**.7; s = 2*((np.cumsum(f)/SR) % 1)-1; s = s*(.6+.4*np.sin(2*np.pi*r*t)); y += [ (f_(s, 500, 1500)+f_(s, 2200, 3300)*.5+f_(nz(d), 800, 3000)*.2)*np.sin(np.pi*t/d)**.5, np.zeros(int(.03*SR))]
    return np.concatenate(y)
save('bray', bray(), .5, '48k')
def creak(d=.9): 
    y = np.zeros(int(d*SR)); tt = 0
    while tt < d-.02: y[int(tt*SR)] = R.uniform(.5, 1); tt += 1/(34+90*np.sin(np.pi*tt/d)**2*(1+R.uniform(-.15, .15)))
    return sum(f_(y, fr*.9, fr*1.1)*a for fr, a in [(310,1),(760,1.3),(1480,.8)])*np.sin(np.pi*T(d)[:len(y)]/d)**.5
save('creak', creak(), .5, '48k')
t = T(5.5); save('thunder', canyon(np.tanh((f_(nz(3), None, 190)*(np.exp(-T(3)/.8)+.6*np.exp(-np.abs(T(3)-1.1)/.3))*4+f_(nz(3), 300, 3500)*ex(3, .06, .001)))*.9, [(.7,.4,300,.4),(1.6,.35,220,.5),(2.6,.25,160,.6)], 5.5, 1, 4), .9, '56k')
# ---- wind bed, stereo loop
def pink(d): w = np.fft.rfft(R.standard_normal(int(d*SR))); f = np.maximum(1, np.arange(len(w))); return np.fft.irfft(w/np.sqrt(f), int(d*SR))*8
W = [] 
for s in range(2): t = T(15); g = .45+.3*np.sin(2*np.pi*t/7.1+s)+.25*np.sin(2*np.pi*t/4.3+2*s); p_ = pink(15); W.append(f_(p_, 90, 520)*g+f_(p_, 640, 900, 2)*.6*(g**3)+f_(p_, 1500, 4000)*.10)
save('wind', loop(np.array(W), 3), .6, '64k')

# ---- music: an original shanty in D Dorian that wandered into a western
N = {n: i for i, n in enumerate(['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'])}
def hz(n): return 440*2**((N[n[:-1]]+12*(int(n[-1])+1)-69)/12)
def pluck(f, d, br=.5, seed=0): 
    r = np.random.default_rng(int(f*10)+seed); P = int(SR/f); b = r.uniform(-1, 1, P); b = lfilter([1-br, br], [1], b); n = int(d*SR); x = np.zeros(n); x[:P] = b[:n] if n < P else b
    a = np.zeros(P+2); a[0] = 1; a[P] = -.4985; a[P+1] = -.4985; return lfilter([1], a, x)*np.minimum(1, (n-np.arange(n))/(.02*SR))
def reed(f, d, det=.006): # concertina
    t = T(d); o = 0
    for k, dt in enumerate([1-det, 1+det*.7]): ph = 2*np.pi*f*dt*t+k; o = o+sum(np.sin(ph*h)*(1/h**.95) for h in range(1, 13) if f*h < 9000)
    e = np.minimum(1, t/.035)*np.minimum(1, (d-t)/.05); return f_(o, None, 3400)*e*(1+.10*np.sin(2*np.pi*5.4*t))*.35
def whist(f, d): t = T(d); v = 1+.007*np.sin(2*np.pi*5.6*t)*np.minimum(1, t/.25); ph = 2*np.pi*np.cumsum(f*v*(1-.03*np.exp(-t/.03)))/SR; return (np.sin(ph)+.12*np.sin(2*ph)+f_(nz(d), f*.9, min(f*1.15, 15000))*.12)*np.minimum(1, t/.04)*np.minimum(1, (d-t)/.07)*.7
def brass(f, d): t = T(d); o = sum(np.sin(2*np.pi*f*h*t+h)*np.exp(-h*.22*(1+1.5*np.exp(-t/.05))) for h in range(1, 12)); return np.tanh(o*1.2)*np.minimum(1, t/.03)*np.minimum(1, (d-t)/.05)*.5
def bass(f, d): t = T(d); return (np.sin(2*np.pi*f*t)+.4*np.sin(4*np.pi*f*t))*np.exp(-t/.32)*np.minimum(1, t/.004)*np.minimum(1, (d-t)/.02)
kick = lambda: sweep(.28, 130, 44, 2.4)*ex(.28, .09, .001)*1.2+f_(nz(.28), 100, 900)*ex(.28, .012, .0005)*.5
clap = lambda: sum(at(f_(nz(.16), 700, 3800)*ex(.16, .03, .0005), d_, .22) for d_ in (0, .011, .021))*.8
shak = lambda g=1: f_(nz(.07), 5000)*np.hanning(int(.07*SR))*.35*g
snare = lambda g=1: (f_(nz(.2), 900, 7000)*ex(.2, .05, .001)+sweep(.2, 240, 150)*ex(.2, .05, .001)*.6)*g*.7
A = [('D4',2),('D4',1),('F4',2),('G4',1),('A4',3),('A4',2),('G4',1),('F4',2),('G4',1),('E4',2),('C4',1),('D4',5),(None,1),
     ('D4',2),('D4',1),('F4',2),('G4',1),('A4',2),('B4',1),('C5',3),('B4',2),('A4',1),('G4',2),('B4',1),('A4',5),(None,1)]
B = [('A4',2),('A4',1),('C5',2),('A4',1),('B4',2),('G4',1),('D4',3),('F4',2),('F4',1),('A4',2),('F4',1),('E4',3),('C4',2),('E4',1),
     ('A4',2),('A4',1),('C5',2),('A4',1),('B4',2),('C5',1),('D5',3),('C5',2),('A4',1),('G4',2),('E4',1),('D4',5),(None,1)]
CA = ['Dm','Dm','C','Dm','Dm','F','G','Am']; CB = ['Am','G','F','C','Am','G','C','Dm']
CH = dict(Dm=('D','F','A'), C=('C','E','G'), F=('F','A','C'), G=('G','B','D'), Am=('A','C','E'))
def up(n, k): return n[:-1]+str(int(n[-1])+k)
class Mix:
    def __init__(s, d): s.n = int(d*SR); s.o = np.zeros((2, s.n+4*SR))
    def add(s, x, t, g=1, p=.5): i = int(t*SR); x = x[:max(0, s.o.shape[1]-i)]; s.o[0, i:i+len(x)] += x*g*np.cos(p*np.pi/2); s.o[1, i:i+len(x)] += x*g*np.sin(p*np.pi/2)
    def done(s, rev=.18): # small hall, then wrap the tail so it loops
        r = np.random.default_rng(3); k = int(1.6*SR); o = s.o.copy()
        for c in range(2): ir = r.standard_normal(k)*np.exp(-np.arange(k)/SR/.38); ir = f_(ir, 250, 4200); ir /= np.sqrt(np.sum(ir**2)); o[c] += fftconvolve(s.o[c], ir)[:o.shape[1]]*rev
        y = o[:, :s.n].copy(); tail = o[:, s.n:]; m = min(s.n, tail.shape[1]); y[:, :m] += tail[:, :m]; p = int(.25*SR); return np.concatenate([y[:, -p:], y, y[:, :p]], 1)
def tune(m, seq, t0, e, inst, g, p, oc=0, leg=.95):
    t = t0
    for n, d in seq:
        if n: m.add(inst(hz(up(n, oc)), d*e*leg), t, g, p)
        t += d*e
crew = {}
if len(sys.argv) > 2:
    for k in ('hey', 'ho'):
        fn = pathlib.Path(sys.argv[2])/f'{k}.wav'
        if fn.exists(): import soundfile as sf; x, sr = sf.read(fn); from scipy.signal import resample_poly; crew[k] = resample_poly(x, SR, sr)
def wave_track(e, boss=False):
    m = Mix(e*6*32); tr = lambda n: n
    secs = [(A, CA), (B, CB), (A, CA), (B, CB)]
    for s, (mel, ch) in enumerate(secs):
        t0 = s*48*e
        if boss:
            tune(m, mel, t0, e, brass, .55, .42, 0); tune(m, mel, t0, e, reed, .5, .6, 1 if s % 2 else 0)
        else:
            tune(m, mel, t0, e, reed, .62, .42); 
            if s >= 2: tune(m, mel, t0, e, whist, .30, .62, 1)
        for b, c in enumerate(ch):
            tb = t0+b*6*e; r, th, fi = CH[c]
            for k in range(6):
                nt = [r+'3', fi+'3', th+'4', fi+'3', r+'4', fi+'3'][k]
                m.add(pluck(hz(nt), e*2.4, .45, k), tb+k*e, .55 if not boss else .4, .75 if k % 2 else .28)
            m.add(bass(hz(r+'2'), e*2.6), tb, .95, .5); m.add(bass(hz(fi+('1' if fi in 'AB' else '2')), e*2.6), tb+3*e, .8, .5)
            m.add(kick(), tb, .8); m.add(clap() if not boss else snare(), tb+3*e, .5, .55)
            for k in range(6): m.add(shak(1 if k % 3 == 0 else .55), tb+k*e, .55, .68)
            if boss:
                m.add(kick(), tb+2*e, .6); m.add(kick(), tb+5*e, .5)
                for h in ('2', '3'): m.add(brass(hz(r+h), e*2.2), tb, .32, .3); m.add(brass(hz(fi+h if fi not in 'AB' else fi+str(int(h)-1)), e*2.2), tb+3*e, .28, .7)
                if b % 4 == 3: [m.add(snare(.4+.1*k), tb+(3+k*.5)*e, .6, .5) for k in range(6)]
            if crew and b % 2 == 1: m.add(crew['hey' if b % 4 == 1 else 'ho'], tb+3*e, .5, .5)
    return m.done()
save('mwave', wave_track(.205), .8, '80k', 1.2); save('mboss', wave_track(.155, True), .85, '80k', 1.5)
e = .30; m = Mix(e*6*16)
for s, (mel, ch) in enumerate([(A, CA), (B, CB)]):
    tune(m, mel, s*48*e, e, whist, .42, .5, 1, .9)
    for b, c in enumerate(ch):
        r, th, fi = CH[c]; tb = (s*48+b*6)*e
        for k, nt in enumerate([r+'3', fi+'3', r+'4', th+'4', r+'4', fi+'3']): m.add(pluck(hz(nt), e*4, .55, k), tb+k*e, .6, .3+.08*k)
        m.add(bass(hz(r+'2'), e*5), tb, .6); m.add(reed(hz(r+'3'), e*5.8), tb, .10, .7); m.add(reed(hz(fi+'3'), e*5.8), tb, .08, .3)
save('mcalm', m.done(.3), .7, '72k')
m = Mix(4.2); e = .17
for n, d, t in [('A4',2,0),('A4',1,2),('D5',2,3),('F5',1,5),('G5',2,6),('E5',1,8),('D5',6,9)]: m.add(brass(hz(n), d*e), t*e, .6, .45); m.add(reed(hz(n), d*e), t*e, .5, .6); m.add(brass(hz(up(n, -1)), d*e), t*e, .4, .3)
for t in (0, 3, 6, 9): m.add(kick(), t*e, .9); m.add(clap(), t*e, .5)
[m.add(brass(hz(n), 6*e), 9*e, .3, .5) for n in ('D3', 'A3', 'F#4')]; save('win', m.done(.25)[:, int(.25*SR):], .85, '64k')
m = Mix(4.4)
for i, (n, d) in enumerate([('D4',.42), ('C#4',.42), ('C4',.42), ('B3',1.7)]):
    t = T(d); f = hz(n)*(1-.03*np.exp(-t/.05))*(1+(.03*np.sin(2*np.pi*5*t) if i == 3 else 0)); ph = 2*np.pi*np.cumsum(f)/SR; x = sum(np.sin(ph*h)*np.exp(-h*(.28+.5*np.abs(np.sin(np.pi*t/d*(1 if i < 3 else 3))-.2)**1.0)) for h in range(1, 14)); m.add(np.tanh(x)*np.minimum(1, t/.03)*np.minimum(1, (d-t)/.08), i*.47, .7)
save('lose', m.done(.25)[:, int(.25*SR):], .8, '64k')

# ---- close work on the deck. These have their own random stream so that adding one never changes the sounds above.
R = np.random.default_rng(70)
def ring(fs, d, tau): t = T(d); return sum(np.sin(2*np.pi*f*t+i*1.7)*np.exp(-t*(1+i*.55)/tau)/(1+i*.5) for i, f in enumerate(fs))*np.minimum(1, t/.0006)
save('pot', fit(ring([587, 1395, 2350, 3420, 4710], .9, .16), f_(nz(.05), 2000, 9000)*ex(.05, .006, .0002)*1.2), .8, '56k', 1.2)
def link(f): return ring([f, f*2.31, f*3.87], .16, .028)+f_(nz(.16), 3000, 9000)*ex(.16, .008, .0002)*.5
chain = fit(*[at(link(R.uniform(1500, 3100))*R.uniform(.3, 1), k) for k in np.cumsum(R.uniform(.03, .11, 15))]); save('chain', chain, .6, '56k')
save('clang', fit(wood(.9), ring([311, 742, 1180, 1930, 2870], 1.3, .22)*1.1, f_(nz(.1), 1500, 8000)*ex(.1, .01, .0002)*1.4, at(chain*.5, .10)), .9, '64k', 1.4)
save('glass', fit(f_(nz(.5), 3500, 14000)*ex(.5, .035, .0003)*1.3, f_(nz(.2), 700, 3000)*ex(.2, .012, .0003)*.8, *[at(ring([R.uniform(2600, 8200)], .35, R.uniform(.03, .11))*R.uniform(.15, .5), abs(R.normal(0, .09))) for _ in range(26)]), .7, '64k')
t = T(1.5); save('pour', fit(f_(nz(1.5), 200, 1400)*(.35+.65*np.abs(np.sin(2*np.pi*4.2*t))**3)*np.minimum(1, t/.05)*np.minimum(1, (1.5-t)/.3), *[at(sweep(.14, 210+17*(k % 3), 430, 1)*ex(.14, .05, .01)*.9, .05+.21*k) for k in range(6)]), .7, '48k')
def chirp(f0, f1, d): t = T(d); f = f0+(f1-f0)*t/d+35*np.sin(2*np.pi*47*t); return np.sin(2*np.pi*np.cumsum(f)/SR)*np.hanning(len(t))**.6
save('squeak', fit(*[at(chirp(a, b, .22), k*.3) for k, (a, b) in enumerate([(1500, 2100), (1900, 1450), (1550, 2200), (1950, 1500)])]), .28, '48k')
t = T(1.15); save('swing', f_(nz(1.15), 300, 2200)*np.maximum(0, np.sin(2*np.pi*4.2*t))**2*(.3+.7*t/1.15)*np.minimum(1, (1.15-t)/.06), .6, '48k')
t = T(.6); f = 180+140*np.exp(-t/.2)+60*np.sin(2*np.pi*(24-14*t)*t)*np.exp(-t/.25); ph = 2*np.pi*np.cumsum(f)/SR; save('boing', (np.sin(ph)+.4*np.sin(2*ph)+.25*np.sin(3*ph))*np.exp(-t/.16)*np.minimum(1, t/.004), .6, '48k')
