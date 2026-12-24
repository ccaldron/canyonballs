"""Packs generated binaries into JSON the page can fetch anywhere. usage: pack-assets.py <canyon.bin> <sky.jpg> <sfx dir> <voice dir>"""
import sys, json, base64, zlib, pathlib, shutil
root = pathlib.Path(__file__).resolve().parent.parent; A = root/'assets'; b = lambda x: base64.b64encode(x).decode()
c = zlib.compressobj(9, zlib.DEFLATED, -15); d = pathlib.Path(sys.argv[1]).read_bytes(); (A/'canyon.json').write_text(json.dumps({'deflate': b(c.compress(d)+c.flush())}))
shutil.copy(sys.argv[2], A/'sky.jpg')
def pack(src, name, ids=None): f = {p.stem: b(p.read_bytes()) for p in sorted(pathlib.Path(src).glob('*.mp3')) if ids is None or p.stem in ids}; (A/name).write_text('{\n'+',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in f.items())+'\n}\n'); return f
pack(sys.argv[3], 'sound.json'); ids = {k for v in json.loads((A/'lines.json').read_text()).values() for k in v}; got = pack(sys.argv[4], 'voice.json', ids); print('missing voices:', ids-set(got))
for p in sorted(A.iterdir()): print(f'{p.stat().st_size/1e6:6.2f} MB  {p.name}')
