"""Records every line in assets/lines.json with the open-source Kokoro voices (Apache 2.0) via sherpa-onnx.
usage: voices.py <kokoro model dir> <out dir> [only-id ...]"""
import json, sys, subprocess, pathlib, zlib
import numpy as np, sherpa_onnx
from scipy.signal import butter, sosfilt, resample_poly
root = pathlib.Path(__file__).resolve().parent.parent
mdl, out, only = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), set(sys.argv[3:])
out.mkdir(parents=True, exist_ok=True)
SID = dict(af_heart=3, af_kore=5, af_sarah=9, am_fenrir=14, am_liam=15, am_onyx=17, am_puck=18, am_santa=19,
           bm_daniel=24, bm_fable=25, bm_george=26, bm_lewis=27)
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=str(mdl/'model.onnx'), voices=str(mdl/'voices.bin'),
        tokens=str(mdl/'tokens.txt'), data_dir=str(mdl/'espeak-ng-data'), dict_dir=str(mdl/'dict'),
        lexicon=f"{root/'tools/lexicon-extra.txt'},{mdl/'lexicon-us-en.txt'},{mdl/'lexicon-zh.txt'}"), num_threads=2)))
SR = 24000
SAY = {  # pronunciation nudges; the subtitles stay as written
    "Show 'em yer balls, lads!": "Show them yer balls, lads!", "somethin'": "something",
}
def say(t):
    for a, b in SAY.items(): t = t.replace(a, b)
    return t
def bp(x, lo, hi, n=3): return sosfilt(butter(n, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, n=2): return sosfilt(butter(n, f, 'low', fs=SR, output='sos'), x)
def pitch(x, semis):  # tape-style: lower = bigger person
    r = 2 ** (-semis / 12); up = int(round(r * 200)); return resample_poly(x, up, 200)
def trim(x, th=.012):
    i = np.flatnonzero(np.abs(x) > th); return x[max(0, i[0]-400): i[-1]+1500] if len(i) else x
def norm(x, rms=.13, peak=.95):
    a = x[np.abs(x) > .01]; x = x * (rms / (np.sqrt(np.mean(a**2)) + 1e-9)); return np.tanh(x / peak * 1.05) * peak
def radio(x, rng):
    x = bp(norm(x, .22), 320, 3300, 3); x = np.tanh(x * 2.2) * .5
    pre, post = int(.09*SR), int(.13*SR)
    y = np.concatenate([np.zeros(pre), x, np.zeros(post)])
    hiss = bp(rng.standard_normal(len(y)), 900, 5200, 2)
    env = np.full(len(y), .010); env[:pre] = np.linspace(.12, .05, pre); env[-post:] = np.linspace(.13, .02, post)
    crack = np.zeros(len(y)); k = rng.integers(0, len(y), 1 + len(y)//9000); crack[k] = rng.uniform(-.25, .25, len(k))
    return norm(y + hiss * env + lp(crack, 4000), .15)
def echo(x, taps, tail=1.2, damp=2200):
    y = np.concatenate([x, np.zeros(int(tail*SR))]); w = lp(x, damp)
    for t, g in taps: i = int(t*SR); y[i:i+len(w)] += w[:len(y)-i] * g
    return y
SLOW = dict(f3=.92, l5=.95, m4=.95, v2=1.0, s3=.96, w1a=1.0, q2=.98, p11=1.0)
def fall(x, a, b):  # a scream that bends down as its owner does
    n = len(x); r = 2 ** (np.linspace(a, b, n) / 12); t = np.cumsum(r); return np.interp(np.arange(0, t[-1]), t, x) if False else np.interp(np.cumsum(2 ** (np.linspace(a, b, int(n*1.35)) / 12)), np.arange(n), x, right=0)
CAST = {'pirate': [('bm_lewis', -1.0), ('bm_daniel', 1.5), ('bm_fable', -2.0), ('bm_george', 0.5), ('am_fenrir', -.5)]}
lines = json.loads((root/'assets/lines.json').read_text())
for who, d in lines.items():
    for i, (k, text) in enumerate(d.items()):
        if only and k not in only: continue
        rng = np.random.default_rng(zlib.crc32(k.encode()))
        if who == 'barb': v, p, s = 'af_sarah', -1.6, 1.10
        elif who == 'captain': v, p, s = 'bm_george', -3.2, 1.06
        elif who == 'santa': v, p, s = 'am_santa', -1, 1.05
        elif who == 'bro': v, p, s = ('am_puck' if i else 'am_liam'), .6, 1.05
        elif k[:2] == 'sc': (v, p), s = CAST['pirate'][(i + 2) % 5], .5
        else: (v, p), s = CAST['pirate'][i % 5], 1.02
        s = SLOW.get(k, s)
        if k in ('pt1', 'pt2', 'pt3', 'rn1', 'rn2', 'rn3', 'ct1', 'gl1'): s *= .88
        a = tts.generate(say(text), sid=SID[v], speed=s); x = trim(np.asarray(a.samples, dtype=np.float64)); x = pitch(x, p)
        if k[:2] == 'sc': x = fall(x, 5, -5); x *= np.linspace(1, .55, len(x))
        if who == 'barb': x = radio(x, rng)
        elif who == 'captain':
            g = np.tanh(norm(x, .25) * 2.0) * .5; x = echo(norm(g*.35 + norm(x, .2), .18), [(.27, .20), (.58, .11), (.98, .06)], 1.2)
        elif k[:2] == 'pk': x = norm(x, .16)  # said right at your feet, so no canyon in it
        elif k[:2] in ('pt', 'rn', 'ct', 'gl', 'dm'): x = echo(norm(x, .17), [(.21, .10), (.47, .05)], .6)  # close by, on the way down
        else: x = echo(norm(x, .16), [(.19, .26), (.43, .15), (.8, .07)], 1.0)
        x = np.clip(x, -.98, .98)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame',
                        '-b:a', '40k', str(out/f'{k}.mp3')], input=x.astype('<f4').tobytes(), check=True)
        print(k, v, round(len(x)/SR, 2), flush=True)
