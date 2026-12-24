"""The pirates who shout "Hey!" and "Ho!" in the shanty. usage: crew.py <kokoro model dir> <out dir>"""
import sys, pathlib, numpy as np, soundfile as sf
here = pathlib.Path(__file__).resolve(); out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
exec(here.with_name('voices.py').read_text().split('SLOW = ')[0])  # borrow the voice set-up and filters
for name, word in (('hey', 'Hey!'), ('ho', 'Ho!')):
    mix = np.zeros(int(.9*SR))
    for i, (v, p) in enumerate([('bm_lewis', -3), ('bm_daniel', -1), ('bm_fable', -4), ('bm_george', -2), ('am_fenrir', -2.5), ('am_onyx', -1)]):
        x = norm(pitch(trim(np.asarray(tts.generate(word, sid=SID[v], speed=1.25).samples, float)), p), .2)[:int(.6*SR)]; n = i*61 % 700; mix[n:n+len(x)] += x[:len(mix)-n]*.4
    mix *= np.minimum(1, (len(mix)-np.arange(len(mix)))/(.2*SR)); sf.write(out/f'{name}.wav', norm(mix, .2), SR)
