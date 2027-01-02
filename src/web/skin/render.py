# Offline renderer for the skin test scene: runs the very same GLSL as the viewer page, on
# software OpenGL, for review pictures.  python render.py <repo> <jobs.json> <outdir>
import json, sys, math, os
import numpy as np, moderngl
from PIL import Image

repo, jobs_file, out = sys.argv[1:4]
G = os.path.join(repo, 'src/web/skin/glsl')
read = lambda n: open(os.path.join(G, n)).read()
scene = json.load(open(os.path.join(repo, 'src/web/skin/scene.json')))
meta = json.load(open(os.path.join(repo, 'public/skin/people.json')))
import gzip
blob = gzip.decompress(open(os.path.join(repo, 'public/skin/people.bin.gz'), 'rb').read())
arr = lambda e, t: np.frombuffer(blob, t, e[1], e[0])
people = {p['id']: p for p in meta['people']}
looks = {p['id']: p for p in scene['people']}

ctx = moderngl.create_context(standalone=True, require=330, backend='egl')
ctx.gc_mode = 'auto'
def program(vs, fs, lit=False):
    head = '#version 330\n' + read('noise.glsl') + '\n'
    return ctx.program(vertex_shader=head + read(vs), fragment_shader=head + (read('light.glsl') if lit else '') + read(fs))
P = {'skin': program('mesh.vert', 'skin.frag', True), 'hair': program('mesh.vert', 'hair.frag', True), 'depth': program('mesh.vert', 'depth.frag'),
     'bake': program('mesh.vert', 'bake.frag'), 'strand': program('strand.vert', 'strand.frag', True), 'sdepth': program('strand.vert', 'depth.frag'),
     'dilate': program('dilate.vert', 'dilate.frag')}

def put(prog, **u):
    for k, v in u.items():
        if k not in prog: continue
        m = prog[k]
        if isinstance(v, (int, float)): m.value = v
        else:
            v = np.asarray(v, 'f4')
            if v.size == 16: m.write(v.T.tobytes())
            else: m.value = tuple(float(x) for x in v.ravel())

def with_face(pos, normal, face, index):
    """One of the game's faces on the close-up player's smoothed head (public/skin/faces.*), normals redone."""
    info = json.load(open(os.path.join(repo, 'public/skin/faces.json')))
    raw = gzip.decompress(open(os.path.join(repo, 'public/skin/faces.bin.gz'), 'rb').read())
    n = info['moving']
    moving = np.frombuffer(raw, 'u4', n)
    pos[moving] += np.frombuffer(raw, 'i2', n * 3, n * 4 + face * n * 6).reshape(n, 3) * meta['scale']
    _, same = np.unique(np.round(pos, 4), axis=0, return_inverse=True)
    t = same.reshape(-1)[index.reshape(-1, 3)]
    f = np.cross(pos[index[1::3]] - pos[index[0::3]], pos[index[2::3]] - pos[index[0::3]])
    total = np.zeros((same.max() + 1, 3))
    for k in range(3): np.add.at(total, t[:, k], f)
    fresh = total[same.reshape(-1)]; fresh /= np.maximum(np.linalg.norm(fresh, axis=1, keepdims=True), 1e-12)
    ok = moving[np.linalg.norm(total[same.reshape(-1)[moving]], axis=1) > 0]
    normal[ok] = fresh[ok]
    return [[e[k] + info['eyes'][face][i][k] for k in range(3)] for i, e in enumerate([x['c'] for x in people['nii']['eyes']])]

class Person:
    def __init__(self, pid, lod, face=None, change=None):
        self.meta, self.look = people[pid], dict(looks[pid], **(change or {}))
        L, m = meta['lods'][lod], self.meta[lod]
        n = L['count']
        f32 = lambda a: ctx.buffer(np.ascontiguousarray(a, 'f4').tobytes())
        masks = arr(m.get('masks', L['masks']), 'u1').reshape(n, 16) / 255
        position = arr(m['position'], 'i2').reshape(n, 3) * meta['scale']
        normal = arr(m['normal'], 'i1').reshape(n, 4)[:, :3] / 127
        if face is not None:
            eyes = with_face(position, normal, face, arr(L['body'], 'u4'))
            self.meta = dict(self.meta, eyes=[dict(e, c=c) for e, c in zip(self.meta['eyes'], eyes)])
        self.parts = [(f32(position), '3f', 'position'),
                      (f32(normal), '3f', 'normal'),
                      (f32(arr(L['uv'], 'f4').reshape(n, 2)), '2f', 'uv'), (f32(arr(m['ao'], 'u1') / 255), '1f', 'ao'),
                      *[(f32(masks[:, i * 4:i * 4 + 4]), '4f', f'm{i}') for i in range(4)]]
        self.ibo = {k: ctx.buffer(arr(L[k], 'u4').tobytes()) for k in ('body', 'eyes', 'lashes')}
        self.strands = None
        if 'strands' in self.meta and face is None:
            s = self.meta['strands']
            self.strands = ([(ctx.buffer(arr(s['position'], 'f4').tobytes()), '3f', 'position'), (ctx.buffer(arr(s['normal'], 'f4').tobytes()), '3f', 'normal'),
                             (ctx.buffer(arr(s['along'], 'f4').tobytes()), '1f', 'along')], ctx.buffer(arr(s['index'], 'u4').tobytes()))
        self.cache = {}
    def va(self, prog, ib='body', parts=None):
        parts = parts or self.parts
        key = (id(prog), ib)
        if key not in self.cache:
            use = [p for p in parts if p[2] in prog]
            self.cache[key] = ctx.vertex_array(prog, use, index_buffer=self.strands[1] if ib == 'strands' else self.ibo[ib])
        return self.cache[key]

def hexc(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]

quad = ctx.buffer(np.array([-1, -1, 0, 3, -1, 0, -1, 3, 0], 'f4').tobytes())
def bake(person, size, painted=0.0):
    lk, pm = person.look, person.meta
    maps = []
    for which in (1, 0):
        tex = ctx.texture((size, size), 4); fbo = ctx.framebuffer([tex]); fbo.use(); ctx.disable(moderngl.DEPTH_TEST | moderngl.CULL_FACE)
        fbo.clear(0, 0, 0, 0)
        p = P['bake']
        put(p, uBake=1.0, uPart=0.0, uShell=0.0, uPlace=(0, 0, 0, 0), uViewProj=np.eye(4), uLightViewProj=np.eye(4), uMap=which,
            uTone=hexc(lk['tone']), uLipTone=hexc(lk['lip']), uThin=float(person.look.get('thin', 0)), uMarks=lk['marks'], uSeed=lk['seed'], uEyeL=pm['eyes'][0]['c'], uLip=pm['lip'], uNose=pm['nose'], uCut=lk['cut'], uPainted=painted)
        person.va(p).render()
        maps.append(tex)
    data, albedo = maps
    done = []
    for tex in (albedo, data):
        t2 = ctx.texture((size, size), 4); fbo = ctx.framebuffer([t2]); fbo.use()
        d = P['dilate']
        tex.use(0); data.use(1); put(d, uImage=0, uCover=1, uTexel=1 / size)
        ctx.vertex_array(d, [(quad, '3f', 'position')]).render()
        t2.build_mipmaps(); t2.filter = (moderngl.LINEAR_MIPMAP_LINEAR, moderngl.LINEAR); t2.anisotropy = 8.0
        done.append(t2)
    return done

def look_at(eye, at):
    eye, at = np.array(eye, 'f8'), np.array(at, 'f8')
    f = at - eye; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    m = np.eye(4); m[0, :3], m[1, :3], m[2, :3] = r, u, -f; m[:3, 3] = -m[:3, :3] @ eye
    return m
def perspective(fov, aspect, near=0.05, far=60):
    t = 1 / math.tan(math.radians(fov) / 2)
    return np.array([[t / aspect, 0, 0, 0], [0, t, 0, 0], [0, 0, (far + near) / (near - far), 2 * far * near / (near - far)], [0, 0, -1, 0]])
def ortho(r, near, far):
    return np.array([[1 / r, 0, 0, 0], [0, 1 / r, 0, 0], [0, 0, -2 / (far - near), -(far + near) / (far - near)], [0, 0, 0, 1]])

baked = {}
def render(job):
    Q = scene['quality'][job.get('quality', 'high')]
    W, H = job['size']
    lt = scene['lights'][job['light']]
    sweat = job.get('sweat', 0.0)
    sun = np.array(lt['sun'], 'f8'); sun /= np.linalg.norm(sun)
    center = np.array(job['target'], 'f8')
    radius = job.get('radius', 1.2)
    light_vp = ortho(radius, 0.1, 12) @ look_at(center + sun * 5, center)
    view = perspective(job.get('fov', 24), W / H) @ look_at(job['eye'], job['target'])
    actors = []
    for a in job['people']:
        lod, size = Q['lod'], Q['map']
        key = (a['id'], lod, size, a.get('face'), json.dumps(a.get('look')))
        if key not in baked:
            person = Person(a['id'], lod, a.get('face'), a.get('look')); baked[key] = (person, bake(person, size))
        actors.append((a, *baked[key]))
    ssize = Q['shadow'] or 4
    stex = ctx.depth_texture((ssize, ssize)); stex.compare_func = ''; stex.filter = (moderngl.NEAREST, moderngl.NEAREST)
    sfbo = ctx.framebuffer(depth_attachment=stex); sfbo.use(); ctx.enable(moderngl.DEPTH_TEST); ctx.disable(moderngl.CULL_FACE); sfbo.clear(depth=1.0)
    def place(a): return (a.get('x', 0), 0, a.get('z', 0), a.get('yaw', 0))
    if Q['shadow']:
        for a, person, maps in actors:
            put(P['depth'], uViewProj=light_vp, uLightViewProj=light_vp, uPlace=place(a), uPart=0.0, uBake=0.0, uShell=0.0, uEyeL=person.meta['eyes'][0]['c'])
            person.va(P['depth']).render(); 
            if person.strands:
                put(P['sdepth'], uViewProj=light_vp, uLightViewProj=light_vp, uPlace=place(a))
                person.va(P['sdepth'], 'strands', person.strands[0]).render()
    color = ctx.renderbuffer((W, H), 4, samples=4); depth = ctx.depth_renderbuffer((W, H), samples=4)
    msaa = ctx.framebuffer([color], depth); plain = ctx.framebuffer([ctx.renderbuffer((W, H), 4)])
    msaa.use(); msaa.clear(*lt['back'], 0.0 if job.get('alpha') else 1.0, depth=1.0)
    ctx.enable(moderngl.DEPTH_TEST)
    common = dict(uViewProj=view, uLightViewProj=light_vp, uCam=job['eye'], uSunDir=sun, uSunColor=lt['sunColor'], uSky=lt['sky'], uGround=lt['ground'],
                  uFill1Dir=np.array(lt['fill1'][0]) / np.linalg.norm(lt['fill1'][0]), uFill1Color=lt['fill1'][1], uFill2Dir=np.array(lt['fill2'][0]) / np.linalg.norm(lt['fill2'][0]), uFill2Color=lt['fill2'][1],
                  uExposure=lt['exposure'], uShadowMap=2, uShadowTexel=1 / ssize, uShadows=1.0 if Q['shadow'] else 0.0, uHigh=float(Q['high']), uBake=0.0)
    s = scene['sss']
    for a, person, (albedo, data) in actors:
        lk, pm = person.look, person.meta
        stex.use(2); albedo.use(0); data.use(1)
        sw = a.get('sweat', sweat)
        kit = lk.get('kit', scene['kit'])
        u = dict(common, uPlace=place(a), uEyeL=pm['eyes'][0]['c'], uEyeR=pm['eyes'][1]['c'])
        p = P['skin']
        put(p, **u, uShell=0.0, uAlbedo=0, uData=1, uSss=(s['radius'], s['intensity'], s['transmission'], s['specular']), uSssColor=s['colour'], uThickness=s['thickness'],
            uSweat=sw, uTime=job.get('time', 3.0), uKit1=hexc(kit[0]), uKit2=hexc(kit[1]), uKit3=hexc(kit[2]), uKit4=hexc(kit[3]), uTri1=hexc(kit[2]), uTri2=hexc(kit[3]), uIris=hexc(lk['iris']),
            uStyle=float(lk.get('style', 0)), uNumber=float(lk.get('number', 0)), uNumberY=pm['neck'][1] - 0.19, uGloss=float(lk.get('gloss', 0)))
        for part, ib in ((0.0, 'body'), (1.0, 'eyes'), (2.0, 'lashes')):
            put(p, uPart=part); person.va(p, ib).render()
        p = P['hair']
        put(p, **u, uNoBrow=float(lk.get('style', 0)), uPart=3.0, uHair=lk['cut'], uFade=lk['fade'], uCurl=lk['curl'], uHairColor=hexc(lk['hair']))
        ctx.enable(moderngl.BLEND); ctx.blend_func = (moderngl.SRC_ALPHA, moderngl.ONE_MINUS_SRC_ALPHA, moderngl.ONE, moderngl.ONE_MINUS_SRC_ALPHA)
        for i in range(1, Q['shells'] + 1):
            put(p, uShell=i / Q['shells']); person.va(p).render()
        ctx.disable(moderngl.BLEND)
        if person.strands:
            put(P['strand'], **u, uHairColor=hexc(lk['hair']))
            person.va(P['strand'], 'strands', person.strands[0]).render()
    ctx.copy_framebuffer(plain, msaa)
    mode = 'RGBA' if job.get('alpha') else 'RGB'
    img = Image.frombytes(mode, (W, H), plain.read(components=len(mode))).transpose(Image.FLIP_TOP_BOTTOM)
    return img

from PIL import ImageDraw, ImageFont
def font(n):
    try: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
    except OSError: return ImageFont.load_default(n)

for sheet in json.load(open(jobs_file)):
    if 'game' in sheet:          # the colour maps the game's close-up heads wear
        for pid in sheet['game']:
            albedo = bake(Person(pid, 'hi'), 1024, 1.0)[0]
            Image.frombytes('RGBA', (1024, 1024), albedo.read()).transpose(Image.FLIP_TOP_BOTTOM).convert('RGB').save(os.path.join(repo, 'public', 'faces', pid + '.jpg'), quality=82)
        continue
    if 'athlete' in sheet:       # the skin everyone plays in: the close-up player's, bare of beard, tinted in the game
        person = Person('nii', 'lo')
        person.look = dict(person.look, cut=[0, 0, 0, 0], thin=0.0, marks=[person.look['marks'][0], 0.0, 0.0, person.look['marks'][3]])
        albedo = bake(person, 2048, 1.0)[0]
        Image.frombytes('RGBA', (2048, 2048), albedo.read()).transpose(Image.FLIP_TOP_BOTTOM).convert('RGB').save(os.path.join(repo, 'src/web/three/athlete/skin.jpg'), quality=86)
        continue
    if 'maps' in sheet:          # write one player's texture maps out as pictures
        for pid in sheet['maps']:
            person = Person(pid, 'hi')
            for name, tex in zip(('albedo-roughness', 'specular-thickness-height'), bake(person, 1024)):
                Image.frombytes('RGBA', (1024, 1024), tex.read()).transpose(Image.FLIP_TOP_BOTTOM).save(os.path.join(out, f'{pid}-{name}.png'), optimize=True)
        continue
    tiles = []
    for job in sheet['tiles']:
        im = render(job)
        if job.get('label'):
            d = ImageDraw.Draw(im); f = font(max(14, im.width // 30))
            box = d.textbbox((12, 10), job['label'], font=f); d.rectangle((box[0] - 6, box[1] - 4, box[2] + 6, box[3] + 4), fill=(0, 0, 0)); d.text((12, 10), job['label'], font=f, fill=(255, 255, 255))
        tiles.append(im)
    cols = sheet.get('cols', len(tiles))
    w, h = tiles[0].size; rows = (len(tiles) + cols - 1) // cols
    page = Image.new('RGB', (w * cols, h * rows), (12, 12, 14))
    for i, t in enumerate(tiles): page.paste(t, ((i % cols) * w, (i // cols) * h))
    if tiles[0].mode == 'RGBA': page = tiles[0]
    page.save(os.path.join(out, sheet['name']), quality=92)
    print('wrote', sheet['name'], flush=True)
