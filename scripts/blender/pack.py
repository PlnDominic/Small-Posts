"""Packs the ten built players into public/players for the web game.
  python pack.py <first player's out dir> <dir holding one out dir per other player> <public/players>
The first player ships whole. Every other ships only what differs: how far each point of his face
sits from the first one's, and his own crop and lashes."""
import sys, os, json, gzip
import numpy as np
from PIL import Image

base_dir, mates_dir, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
OWN = ('eyes', 'hair', 'lash', 'skin')

def load(d, level):
    meta = json.load(open(os.path.join(d, level + '.json')))
    return meta, open(os.path.join(d, level + '.bin'), 'rb').read()
def floats(blob, at, n): return np.frombuffer(blob, np.float32, n, at)
def write(name, data):
    with open(os.path.join(out, name), 'wb') as f: f.write(gzip.compress(data, 9, mtime=0))
for level in ('near', 'far'):
    meta, blob = load(base_dir, level)
    json.dump(meta, open(os.path.join(out, level + '.json'), 'w'), separators=(',', ':'))
    write(level + '.bin.gz', blob)

base, bblob = load(base_dir, 'near')
SCALE = 0.1 / 32767      # deltas of at most ten centimetres, to 3 thousandths of a millimetre
people = sorted(os.listdir(mates_dir))
for who in people:
    d = os.path.join(mates_dir, who)
    blob, entry = bytearray(), {}
    def put(a):
        while len(blob) % 4: blob.append(0)
        at = len(blob); blob.extend(a.tobytes()); return at
    for level in ('near', 'far'):
        meta, src = load(d, level)
        for p in meta:
            k, n = p['kind'], p['verts']
            if k in ('hair', 'lash', 'stubble', 'beard'):      # their own, whole
                q = {key: p[key] for key in ('kind', 'verts', 'tris')}
                for key, size, typ in (('position', 3, np.float32), ('normal', 3, np.float32), ('skinIndex', 4, np.uint16), ('skinWeight', 4, np.float32)):
                    q[key] = put(np.frombuffer(src, typ, n * size, p[key]))
                if 'fade' in p: q['fade'] = put(np.frombuffer(src, np.float32, n, p['fade']))
                q['index'] = put(np.frombuffer(src, np.uint32, p['tris'] * 3, p['index']))
                entry[f'{level}:{k}'] = q
            elif level == 'near' and k in ('skin', 'eyes'):
                b = next(x for x in base if x['kind'] == k)
                assert b['verts'] == n, (who, k, b['verts'], n)
                q = {'kind': k, 'verts': n}
                for key, scale in (('position', SCALE), ('normal', 2 / 32767)):
                    diff = floats(src, p[key], n * 3) - floats(bblob, b[key], n * 3)
                    q[key] = put(np.clip(np.round(diff / scale), -32767, 32767).astype(np.int16))
                entry[f'{level}:{k}'] = q
    write(who + '.bin.gz', bytes(blob))
    json.dump(entry, open(os.path.join(out, who + '.json'), 'w'), separators=(',', ':'))

for name, size, quality in (('skin', 2048, 88), ('normal', 1024, 90), ('rough', 512, 85)):
    Image.open(os.path.join(base_dir, name + '.png')).convert('RGB').resize((size, size), Image.LANCZOS).save(os.path.join(out, name + '.jpg'), quality=quality)
total = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
print('players', len(people) + 1, 'bytes', total)
