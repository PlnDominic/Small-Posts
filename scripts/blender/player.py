"""Builds one Small Poles player in Blender from MakeHuman's CC0 base mesh and shape targets.
  python player.py <makehuman repo> <out dir> [--render]
Needs the `bpy` package. Writes player.blend, the game's two levels of detail (near.bin, far.bin and
their .json), skin, normal and roughness maps and, with --render, Cycles preview pictures."""
import sys, os, json, math, struct
import numpy as np
import bpy, bmesh
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

src, out = sys.argv[1], sys.argv[2]
RENDER = '--render' in sys.argv
data = os.path.join(src, 'makehuman/data')
os.makedirs(out, exist_ok=True)
read = lambda p: open(os.path.join(data, p)).read()

# ---------------- base mesh and shape ----------------
verts, vts, groups, g = [], [], {}, ''
for line in read('3dobjs/base.obj').split('\n'):
    t = line.split()
    if not t: continue
    if t[0] == 'v': verts.append([float(x) for x in t[1:4]])
    elif t[0] == 'vt': vts.append([float(t[1]), float(t[2])])
    elif t[0] == 'g': g = t[1]
    elif t[0] == 'f':
        c = [s.split('/') for s in t[1:]]
        groups.setdefault(g, []).append(([int(a[0]) - 1 for a in c], [int(a[1]) - 1 for a in c]))
verts = np.array(verts); vts = np.array(vts)
skel = json.loads(read('rigs/default.mhskel'))
weights = json.loads(read('rigs/default_weights.mhw'))['weights']

def target(name):
    rows = [l.split() for l in read('targets/' + name + '.target').split('\n') if l and l[0] != '#']
    return np.array([int(r[0]) for r in rows]), np.array([[float(x) for x in r[1:4]] for r in rows])
def morph(p, name, amount):
    i, d = target(name); keep = i < len(p); p[i[keep]] += d[keep] * amount

# The same body as the game's players: builds do not change.
SHAPE = [('macrodetails/african-male-young', 1), ('macrodetails/universal-male-young-maxmuscle-averageweight', 0.55),
         ('measure/measure-calf-circ-incr', 0.55), ('measure/measure-thigh-circ-incr', 0.4), ('measure/measure-knee-circ-decr', 0.25),
         ('measure/measure-upperarm-circ-incr', 0.35), ('torso/torso-vshape-incr', 0.35), ('torso/torso-muscle-pectoral-incr', 0.3), ('torso/torso-muscle-dorsi-incr', 0.3)]
def lr(n, a): return [(n.replace('?', 'l'), a), (n.replace('?', 'r'), a)]
# An original face, no real person: calm and friendly at rest, a round skull, a small mouth.
FACE = [('head/head-oval', 0.35), ('head/head-round', 0.25), ('head/head-square', 0.25), ('head/head-scale-vert-decr', 0.65), ('neck/neck-scale-vert-decr', 0.45), ('neck/neck-scale-horiz-incr', 0.2), ('head/head-scale-horiz-incr', 0.2), ('head/head-back-scale-depth-incr', 0.55),
        ('forehead/forehead-scale-vert-decr', 0.75), ('forehead/forehead-temple-incr', 0.3),
        ('chin/chin-width-incr', 0.5), ('chin/chin-height-decr', 0.6), ('chin/chin-bones-incr', 0.25),
        ('nose/nose-scale-horiz-incr', 0.45), ('nose/nose-point-up', 0.15), ('nose/nose-scale-vert-decr', 0.2), ('nose/nose-flaring-incr', 0.25),
        ('mouth/mouth-scale-depth-decr', 0.45), ('mouth/mouth-trans-backward', 0.6), ('mouth/mouth-upperlip-volume-decr', 0.45),
        ('mouth/mouth-lowerlip-volume-decr', 0.45), ('mouth/mouth-angles-up', 0.6), ('mouth/mouth-scale-horiz-incr', 0.3), ('mouth/mouth-lowerlip-ext-up', 0.35), ('mouth/mouth-upperlip-ext-down', 0.15), ('mouth/mouth-trans-up', 0.15),
        ('eyebrows/eyebrows-trans-up', 0.6),
        *lr('eyes/?-eye-height2-incr', 0.75), *lr('eyes/?-eye-height1-incr', 0.2), *lr('eyes/?-eye-scale-incr', 0.15), 
        *lr('cheek/?-cheek-bones-incr', 0.3), *lr('cheek/?-cheek-volume-incr', 0.3)]
# The ten of the squad list, home side then away. None is a real person. The skull is left alone,
# so all of them wear the same hair mesh and textures; only the face under it changes.
def both(n, a): return lr(n, a)
def eyes_(n, a): return lr('eyes/?-' + n, a)
def ears_(n, a): return lr('ears/?-' + n, a)
def cheek(n, a): return lr('cheek/?-' + n, a)
# face: shapes added to the common face. age: 0 as young as the base body, 1 an old man (head only).
# crop: the Blender hair (the game may draw a taller style over it). beard: what grows on the face.
# tone, hair: preview colours; the game takes its own from the squad list.
PEOPLE = {
    'kudom': dict(crop='hightop', beard='none', age=0, tone='#6b3f27', face=[]),
    'kwesismith': dict(crop='crop', beard='tash', age=0, tone='#8b5a38', face=[('head/head-scale-horiz-decr', 0.8), ('head/head-invertedtriangular', 0.8), ('chin/chin-width-decr', 1), ('chin/chin-prominent-incr', 0.6), ('nose/nose-scale-horiz-decr', 0.8), ('nose/nose-point-up', 0.7), ('mouth/mouth-scale-horiz-decr', 0.6), *cheek('cheek-volume-decr', 1), *eyes_('eye-scale-incr', 0.5), *ears_('ear-scale-incr', 0.9), *ears_('ear-wing-incr', 0.8)]),
    'lidin': dict(crop='shaved', beard='full', age=0.35, tone='#43260f', face=[('head/head-square', 0.6), ('neck/neck-scale-horiz-incr', 0.7), ('chin/chin-width-incr', 1), ('chin/chin-bones-incr', 0.9), ('nose/nose-scale-horiz-incr', 0.9), ('nose/nose-width3-incr', 0.6), ('mouth/mouth-lowerlip-volume-incr', 0.7), ('mouth/mouth-scale-horiz-incr', 0.5), ('eyebrows/eyebrows-trans-down', 0.8), *eyes_('eye-scale-decr', 0.5), *ears_('ear-scale-decr', 0.5)]),
    'farbeng': dict(crop='crop', beard='goatee', age=0.1, tone='#7c4a2d', face=[('head/head-diamond', 1), ('head/head-scale-vert-incr', 0.7), ('nose/nose-scale-vert-incr', 0.55), ('nose/nose-hump-incr', 0.5), ('nose/nose-point-down', 0.5), ('chin/chin-prominent-incr', 0.8), *cheek('cheek-bones-incr', 1.1), *cheek('cheek-volume-decr', 0.6), *eyes_('eye-height2-decr', 0.4), *ears_('ear-shape-pointed', 0.7)]),
    'mawuli': dict(crop='receding', beard='stubble', age=0.65, tone='#56321f', face=[('head/head-triangular', 0.4), ('forehead/forehead-scale-vert-incr', 0.3), ('forehead/forehead-nubian-incr', 0.4), ('mouth/mouth-upperlip-volume-incr', 0.7), ('mouth/mouth-lowerlip-volume-incr', 0.9), ('chin/chin-height-decr', 0.3), *eyes_('eye-bag-incr', 0.9), *eyes_('eye-push1-in', 0.5), *ears_('ear-lobe-incr', 0.9)]),
    'ben': dict(crop='mohawk', beard='none', age=0, tone='#63391f', face=[('head/head-rectangular', 1), ('chin/chin-height-incr', 1), ('chin/chin-jaw-drop-decr', 0.4), ('nose/nose-volume-incr', 0.9), ('mouth/mouth-scale-horiz-incr', 1), ('eyebrows/eyebrows-angle-down', 0.6), *eyes_('eye-trans-in', 0.6), *ears_('ear-rot-backward', 0.6)]),
    'cyrus': dict(crop='crop', beard='none', age=0, tone='#8b5a38', face=[('head/head-round', 0.7), ('head/head-age-decr', 0.7), ('chin/chin-prominent-decr', 0.6), ('chin/chin-height-decr', 0.6), ('nose/nose-point-up', 1), ('nose/nose-scale-vert-decr', 0.6), ('mouth/mouth-upperlip-volume-incr', 0.8), ('mouth/mouth-scale-horiz-decr', 0.4), *eyes_('eye-scale-incr', 0.8), *eyes_('eye-trans-out', 0.5), *cheek('cheek-volume-incr', 0.5), *ears_('ear-shape-round', 0.8)]),
    'suncity': dict(crop='crop', beard='full', age=0.2, tone='#432616', face=[('head/head-round', 0.9), ('head/head-fat-incr', 0.9), ('neck/neck-scale-horiz-incr', 0.8), ('nose/nose-width1-incr', 0.9), ('nose/nose-flaring-incr', 0.8), ('mouth/mouth-scale-horiz-incr', 0.4), *cheek('cheek-volume-incr', 0.9), *eyes_('eye-height2-decr', 0.8)]),
    'richie': dict(crop='crop', beard='circle', age=0.15, tone='#6b3f27', face=[('head/head-scale-vert-incr', 1), ('head/head-scale-horiz-decr', 0.7), ('chin/chin-cleft-incr', 1), ('chin/chin-height-incr', 0.5), ('nose/nose-scale-depth-incr', 0.8), ('nose/nose-scale-horiz-decr', 0.6), ('mouth/mouth-angles-up', 0.5), *cheek('cheek-inner-decr', 1), *ears_('ear-scale-vert-incr', 0.8)]),
    'anokye': dict(crop='receding', beard='full', age=0.9, tone='#7c4a2d', hair='#6a645f', face=[('head/head-fat-decr', 0.9), ('head/head-scale-horiz-incr', 0.5), ('chin/chin-triangle', 0.6), ('nose/nose-compression-compress', 0.6), ('nose/nose-scale-horiz-incr', 0.4), ('mouth/mouth-trans-down', 0.4), ('mouth/mouth-upperlip-volume-decr', 0.5), *eyes_('eye-scale-decr', 0.6), *eyes_('eye-bag-incr', 1), *cheek('cheek-bones-incr', 1.1), *ears_('ear-scale-incr', 0.6)]),
    'speezy': dict(crop='shaved', beard='tash', age=0, tone='#9a6844', face=[('head/head-oval', 1), ('head/head-scale-horiz-decr', 0.5), ('neck/neck-scale-horiz-decr', 0.5), ('chin/chin-height-incr', 0.5), ('nose/nose-scale-horiz-decr', 0.4), ('mouth/mouth-scale-horiz-incr', 0.7), ('mouth/mouth-angles-up', 0.5), *eyes_('eye-scale-incr', 0.4), *cheek('cheek-bones-incr', 0.8), *ears_('ear-wing-incr', 1)]),
    'damptey': dict(crop='crop', beard='strap', age=0.25, tone='#5b351d', face=[('head/head-square', 0.5), ('head/head-scale-horiz-incr', 0.3), ('chin/chin-width-incr', 0.8), ('chin/chin-cleft-incr', 0.6), ('nose/nose-width2-incr', 0.6), ('nose/nose-point-down', 0.4), ('mouth/mouth-upperlip-volume-incr', 0.4), ('eyebrows/eyebrows-angle-up', 0.5), *eyes_('eye-trans-out', 0.4), *cheek('cheek-bones-incr', 0.4), *ears_('ear-shape-square', 0.6)]),
}
WHO = os.environ.get('WHO', 'kudom')
ME = PEOPLE[WHO]
FACE = FACE + [(n, a * (0.75 if n.startswith(('head/', 'neck/', 'ears/')) else 0.55)) for n, a in ME['face']]
MATE = WHO != 'kudom'      # everyone but the first reuses his textures and writes only what differs
pos = verts.copy()
for name, a in SHAPE + [f for f in FACE if os.path.exists(os.path.join(data, 'targets', f[0] + '.target'))]: morph(pos, name, a)
morph(pos, 'expression/units/african/mouth-compression', 0.08)
morph(pos, 'expression/units/african/mouth-open', -0.18)
def enlarge_head(by):
    neck = pos[skel['joints'][skel['bones']['neck01']['head']]].mean(axis=0); head = pos[skel['joints'][skel['bones']['head']['head']]].mean(axis=0)
    t = np.clip((pos[:, 1] - (neck[1] + head[1]) / 2) / (head[1] - (neck[1] + head[1]) / 2 + 0.2), 0, 1)
    t = (t * t * (3 - 2 * t)) * (np.abs(pos[:, 0]) < 1.5)
    pos[:] = pos + (pos - head) * (by - 1) * t[:, None]
def head_only():
    neck = pos[skel['joints'][skel['bones']['neck01']['head']]].mean(axis=0); head = pos[skel['joints'][skel['bones']['head']['head']]].mean(axis=0)
    t = np.clip((pos[:, 1] - (neck[1] + head[1]) / 2) / (head[1] - (neck[1] + head[1]) / 2 + 0.2), 0, 1)
    return (t * t * (3 - 2 * t)) * (np.abs(pos[:, 0]) < 1.5)
if ME['age']:
    older = np.zeros_like(pos); morph(older, 'macrodetails/african-male-old', 1); morph(older, 'macrodetails/african-male-young', -1)
    pos[:] = pos + older * (head_only() * ME['age'])[:, None]
enlarge_head(1.05)
EXPRESSIONS = {
    'blink': [('eye-left-closure', 1), ('eye-right-closure', 1)],
    'shout': [('mouth-open', 0.35), ('eyebrows-left-up', 0.4), ('eyebrows-right-up', 0.4)],
    'grin': [('mouth-corner-puller', 1), ('mouth-elevation', 0.35), ('mouth-open', 0.35), ('eye-left-slit', 0.9), ('eye-right-slit', 0.9)],
    'dismay': [('eyebrows-left-inner-up', 1), ('eyebrows-right-inner-up', 1), ('mouth-depression', 0.8)],
}
moved = {}
for key, parts in EXPRESSIONS.items():
    p = np.zeros_like(pos)
    for name, a in parts: morph(p, 'expression/units/african/' + name, a)
    moved[key] = p

def joint(p, bone, end='head'):
    return p[skel['joints'][skel['bones'][bone][end]]].mean(axis=0)
floor = min(pos[i][1] for f, _ in groups['body'] for i in f)
def B(p):  # MakeHuman (decimetres, y up) to Blender (metres, z up)
    return Vector((p[0] / 10, -p[2] / 10, (p[1] - floor) / 10))
def D(p):
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], axis=-1) / 10

# ---------------- the game's seventeen bones ----------------
BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15]
SOURCE = ['spine05', 'spine04', 'spine02', 'neck01', 'head', 'upperarm01.L', 'lowerarm01.L', 'wrist.L', 'upperarm01.R', 'lowerarm01.R', 'wrist.R', 'upperleg01.L', 'lowerleg01.L', 'foot.L', 'upperleg01.R', 'lowerleg01.R', 'foot.R']
anchor = {'root': 0, 'spine03': 1, 'spine01': 2, **{n: i for i, n in enumerate(SOURCE)}}
def bone_of(name):
    while name and name not in anchor: name = skel['bones'].get(name, {}).get('parent')
    return anchor.get(name, 0)
W = np.zeros((len(verts), 17))
for name, lst in weights.items():
    b = bone_of(name)
    for v, w in lst: W[v, b] += w
W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-9)
main = W.argmax(axis=1)

# Unreal's names, with fingers and toes, so its animations retarget onto him. (The list above is
# only used to say which part of the body is where.)
UE = [('root', None, None), ('pelvis', 'root', 'spine05'), ('spine_01', 'pelvis', 'spine04'), ('spine_02', 'spine_01', 'spine03'),
      ('spine_03', 'spine_02', 'spine02'), ('spine_04', 'spine_03', 'spine01'), ('neck_01', 'spine_04', 'neck01'), ('head', 'neck_01', 'head')]
for side, S in (('l', 'L'), ('r', 'R')):
    UE += [(f'clavicle_{side}', 'spine_04', f'clavicle.{S}'), (f'upperarm_{side}', f'clavicle_{side}', f'upperarm01.{S}'),
           (f'lowerarm_{side}', f'upperarm_{side}', f'lowerarm01.{S}'), (f'hand_{side}', f'lowerarm_{side}', f'wrist.{S}')]
    for n, finger in enumerate(('thumb', 'index', 'middle', 'ring', 'pinky')):
        for k in (1, 2, 3):
            UE.append((f'{finger}_0{k}_{side}', f'hand_{side}' if k == 1 else f'{finger}_0{k - 1}_{side}', f'finger{n + 1}-{k}.{S}'))
    UE += [(f'thigh_{side}', 'pelvis', f'upperleg01.{S}'), (f'calf_{side}', f'thigh_{side}', f'lowerleg01.{S}'),
           (f'foot_{side}', f'calf_{side}', f'foot.{S}'), (f'ball_{side}', f'foot_{side}', f'toe1-1.{S}')]
NAMES = [u[0] for u in UE]
owner = {u[2]: i for i, u in enumerate(UE) if u[2]}
for S, side in (('L', 'l'), ('R', 'r')):
    for n in range(2, 6): owner[f'toe{n}-1.{S}'] = NAMES.index(f'ball_{side}')
owner['root'] = NAMES.index('pelvis')
U = np.zeros((len(verts), len(UE)))
for name, lst in weights.items():
    b = name
    while b and b not in owner: b = skel['bones'].get(b, {}).get('parent')
    i = owner.get(b, 1)
    for v, w in lst: U[v, i] += w
U /= np.maximum(U.sum(axis=1, keepdims=True), 1e-9)
def rotation(axis, angle):
    x, y, z = axis / np.linalg.norm(axis); c, sn = math.cos(angle), math.sin(angle)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + sn * K + (1 - c) * K @ K
RELAX = {}      # finger bone -> (matrix, offset) that moves its rest pose
for S in 'LR':
    wrist = joint(pos, f'wrist.{S}')
    fore = wrist - joint(pos, f'lowerarm01.{S}'); fore /= np.linalg.norm(fore)
    palm = np.array([0.0, -1.0, 0.0]) + fore * fore[1]; palm /= np.linalg.norm(palm)
    way = lambda f: (lambda d: d / np.linalg.norm(d))(joint(pos, f'finger{f}-3.{S}', 'tail') - joint(pos, f'finger{f}-1.{S}'))
    middle = way(3)
    held = pos.copy()
    for f, together, curls in ((1, 0.3, (0.05, 0.1, 0.1)), (2, 0.65, (0.12, 0.28, 0.22)), (3, 0.0, (0.16, 0.32, 0.24)), (4, 0.65, (0.2, 0.34, 0.24)), (5, 0.7, (0.24, 0.34, 0.24))):
        M, t = np.eye(3), np.zeros(3)
        d = way(f)
        to = d * (1 - together) + middle * together; to /= np.linalg.norm(to)
        for k in (1, 2, 3):
            name = f'finger{f}-{k}.{S}'
            at = M @ joint(pos, name) + t
            R = rotation(np.cross(to, palm), curls[k - 1])
            if k == 1 and np.linalg.norm(np.cross(d, to)) > 1e-6: R = R @ rotation(np.cross(d, to), math.acos(float(np.clip(d @ to, -1, 1))))
            M, t = R @ M, R @ (t - at) + at
            RELAX[name] = (M, t)
            for v, w in weights.get(name, []):
                held[v] += w * (M @ pos[v] + t - pos[v])
    pos[:] = held
def relaxed(p, bone):
    m = RELAX.get(bone)
    return m[0] @ p + m[1] if m else p
J = [B(joint(pos, n)) for n in SOURCE]
eyes = [B(joint(pos, 'eye.L')), B(joint(pos, 'eye.R'))]
eye_mid = (eyes[0] + eyes[1]) / 2

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def make(name, faces, coords, uvs=True, vmap=None):
    """A mesh object from base faces. Keeps, per vertex, which base vertex it came from."""
    ids = sorted({i for f, _ in faces for i in f}); at = {v: k for k, v in enumerate(ids)}
    me = bpy.data.meshes.new(name)
    me.from_pydata([B(coords[i]) for i in ids], [], [[at[i] for i in f] for f, _ in faces])
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    if uvs:
        layer = me.uv_layers.new(name='UVMap')
        loop = 0
        for f, t in faces:
            for k in range(len(f)): layer.data[loop].uv = vts[t[k]]; loop += 1
    for bi, bn in enumerate(NAMES):
        if not U[ids, bi].max() > 0.001: continue
        vg = ob.vertex_groups.new(name=bn)
        for k, v in enumerate(ids):
            if U[v, bi] > 0.001: vg.add([k], float(U[v, bi]), 'REPLACE')
    for p in me.polygons: p.use_smooth = True
    return ob, ids

def active(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
def apply_mod(ob, kind, **kw):
    active(ob); m = ob.modifiers.new('m', kind)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)
def cut(ob, co, no, near=None, radius=None):
    """Delete everything on the far side of a plane, leaving a straight edge there."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    co, no = Vector(co), Vector(no).normalized()
    fs = [f for f in bm.faces if near is None or (f.calc_center_median() - Vector(near)).length < radius]
    geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True, dist=0.0004)
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
def islands_keep_largest(ob, count=1):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
    seen, parts = set(), []
    for f in bm.faces:
        if f in seen: continue
        stack, part = [f], []; seen.add(f)
        while stack:
            x = stack.pop(); part.append(x)
            for e in x.edges:
                for y in e.link_faces:
                    if y not in seen: seen.add(y); stack.append(y)
        parts.append(part)
    parts.sort(key=len, reverse=True)
    drop = [f for p in parts[count:] for f in p]
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bm.to_mesh(ob.data); bm.free()
def smooth_cloth(ob, passes, lift, keep_edges=True):
    """Let cloth hang over the muscles instead of following them, then stand off the skin."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    edge = {v for e in bm.edges if e.is_boundary for v in e.verts}
    for _ in range(passes):
        new = {}
        for v in bm.verts:
            if v in edge:
                n = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            else: n = [e.other_vert(v) for e in v.link_edges]
            if n: new[v] = v.co.lerp(sum((x.co for x in n), Vector()) / len(n), 0.5)
        for v, c in new.items(): v.co = c
    bm.normal_update()
    moves = {v: v.normal * lift(v.co) for v in bm.verts}
    for v, m in moves.items(): v.co += m
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
def displace(ob, fn):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    moves = {v: v.normal * fn(v.co) for v in bm.verts}
    for v, m in moves.items(): v.co += m
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
def band(ob, pick, width, out_by, up, mat=None):
    """A sewn band along one opening: a narrow raised strip that hides the edge of the cloth."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    edges = [e for e in bm.edges if e.is_boundary and pick((e.verts[0].co + e.verts[1].co) / 2)]
    normals = {v: v.normal.copy() for e in edges for v in e.verts}
    r = bmesh.ops.extrude_edge_only(bm, edges=edges)
    new = [x for x in r['geom'] if isinstance(x, bmesh.types.BMVert)]
    for v in new:
        old = next((e.other_vert(v) for e in v.link_edges if e.other_vert(v) in normals), None)
        n = normals[old] if old else Vector()
        v.co += n * out_by + up(v.co) * width
    for f in bm.faces: f.smooth = True
    if mat is not None:
        for f in [x for x in r['geom'] if isinstance(x, bmesh.types.BMFace)]: f.material_index = mat
    bm.to_mesh(ob.data); bm.free(); ob.data.update()

def smooth_edges(ob, passes, pick=lambda c: True):
    """Draw an opening as one clean curve: each edge point moves towards its two neighbours along it."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    ring = {}
    for e in bm.edges:
        if e.is_boundary and pick((e.verts[0].co + e.verts[1].co) / 2):
            for v in e.verts: ring.setdefault(v, []).append(e.other_vert(v))
    for _ in range(passes):
        new = {v: v.co.lerp((n[0].co + n[1].co) / 2, 0.5) for v, n in ring.items() if len(n) == 2}
        for v, c in new.items(): v.co = c
    bm.to_mesh(ob.data); bm.free(); ob.data.update()

def step(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

# ---------------- regions of the body ----------------
body = groups['body']
of = lambda bones: [(f, t) for f, t in body if sum(main[i] in bones for i in f) >= 2]
neck_base, head_joint = J[3], J[4]
waist = J[0].z + 0.085
arm = {s: (J[5 if s == 'L' else 8], J[6 if s == 'L' else 9]) for s in 'LR'}
thigh = {s: (J[11 if s == 'L' else 14], J[12 if s == 'L' else 15]) for s in 'LR'}
shin = {s: (J[12 if s == 'L' else 15], J[13 if s == 'L' else 16]) for s in 'LR'}
def along(p, ab): a, b = ab; d = b - a; return (p - a).dot(d) / d.dot(d)

collar_front, collar_back = neck_base.z - 0.042, neck_base.z + 0.008
collar_no = Vector((0, collar_front - collar_back, 0.13)).normalized()   # higher at the back
collar_co = Vector((0, neck_base.y, (collar_front + collar_back) / 2))

# ---- shirt ----
shirt, _ = make('shirt', of({0, 1, 2, 3, 5, 8, 6, 9}), pos, uvs=False)
for s in 'LR':
    a, b = arm[s]
    cut(shirt, a.lerp(b, 0.58), b - a, near=a.lerp(b, 0.72), radius=0.2)
cut(shirt, collar_co, collar_no, near=Vector((0, neck_base.y, neck_base.z + 0.03)), radius=0.15)
cut(shirt, (0, 0, waist - 0.075), (0, 0, -1))
islands_keep_largest(shirt)
apply_mod(shirt, 'SUBSURF', levels=1)
def shoulder(p):   # 1 on the point of the shoulder, where cloth lies on the body
    return step(0.14, 0.05, min((p - arm[s_][0].lerp(arm[s_][1], 0.08)).length for s_ in 'LR'))
smooth_cloth(shirt, 22, lambda p: (0.012 + 0.012 * step(waist + 0.26, waist - 0.05, p.z)) * (1 - 0.72 * step(0.13, 0.075, math.hypot(p.x, p.y - neck_base.y)) * step(neck_base.z - 0.12, neck_base.z - 0.05, p.z)) * (1 - 0.55 * shoulder(p)))
def drape(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    armed = {g_.index for g_ in ob.vertex_groups if g_.name.startswith(('upperarm', 'lowerarm'))}
    deform = bm.verts.layers.deform.verify()
    torso = [v for v in bm.verts if sum(w for i, w in v[deform].items() if i in armed) < 0.3]
    top, bottom = neck_base.z - 0.21, waist - 0.075
    ys = [v.co.y for v in torso if abs(v.co.z - top) < 0.03]; yc = (min(ys) + max(ys)) / 2
    N = 32; R = np.zeros(N)
    at = lambda co: (math.atan2(co.y - yc, co.x) / (2 * math.pi) * N) % N
    for v in torso:
        if abs(v.co.z - top) < 0.04:
            i = int(at(v.co)); R[i] = max(R[i], math.hypot(v.co.x, v.co.y - yc))
    have = np.nonzero(R)[0]; R = np.interp(np.arange(N), have, R[have], period=N)
    R = (np.roll(R, 1) + 2 * R + np.roll(R, -1)) / 4
    for v in torso:
        if v.co.z >= top: continue
        a_ = at(v.co); want = np.interp(a_, np.arange(N), R, period=N)
        k = min(1, (top - v.co.z) / (top - bottom))
        want = want * (1 - 0.075 * math.sin(math.pi * min(1, k * 1.15))) + 0.004
        r = math.hypot(v.co.x, v.co.y - yc)
        if r < want:
            f_ = 1 + (want / r - 1) * step(0.0, 0.25, k)
            v.co.x *= f_; v.co.y = yc + (v.co.y - yc) * f_
    edge = {v for e in bm.edges if e.is_boundary for v in e.verts}
    for _ in range(4):
        new = {v: v.co.lerp(sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges), 0.5) for v in bm.verts if v not in edge and v.co.z < top + 0.04}
        for v, c in new.items(): v.co = c
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
drape(shirt)
def shirt_folds(p):
    side = abs(p.x)
    low = step(waist + 0.2, waist + 0.02, p.z)                         # cloth gathering above the hem
    arm_fold = math.exp(-((side - 0.17) / 0.05) ** 2 - ((p.z - (neck_base.z - 0.13)) / 0.09) ** 2)
    n = noise.noise(Vector((p.x * 14, p.y * 14, p.z * 38)))
    m = noise.noise(Vector((p.x * 26 + p.z * 30, p.y * 20, p.z * 20 - p.x * 26)))
    return (low * n * 0.007 + arm_fold * m * 0.012 + noise.noise(p * 13) * 0.0035) * (1 - shoulder(p))
displace(shirt, shirt_folds)
full = BVHTree.FromPolygons([B(pos[i]) for i in range(len(pos))], [f for f, _ in body])
def clear_of_body(ob, room):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for v in bm.verts:
        hit, n, _, far = full.find_nearest(v.co)
        if far < 0.03 and (v.co - hit).dot(n) < room: v.co = hit + n * room
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
clear_of_body(shirt, 0.007)
up = Vector((0, 0, 1))
smooth_edges(shirt, 40)
# the seam where the white sleeve meets the body of the shirt, far enough down the arm to be a plain tube
SEAM = 0.5
for s_ in 'LR':
    a, b = arm[s_]
    bm = bmesh.new(); bm.from_mesh(shirt.data)
    mid = a.lerp(b, SEAM)
    fs = [f for f in bm.faces if (f.calc_center_median() - mid).length < 0.13 and (f.calc_center_median().x > 0) == (mid.x > 0)]
    bmesh.ops.bisect_plane(bm, geom=list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs, plane_co=mid, plane_no=(b - a).normalized(), dist=0.0004)
    bm.to_mesh(shirt.data); bm.free()

# the collar: a band of its own round the neck opening, lying against the neck so no gap shows
def collar_band():
    bm = bmesh.new(); bm.from_mesh(shirt.data); bm.normal_update()
    edges = [e for e in bm.edges if e.is_boundary and ((e.verts[0].co + e.verts[1].co) / 2).z > neck_base.z - 0.1 and abs((e.verts[0].co.x + e.verts[1].co.x) / 2) < 0.12]
    near_ = {}
    for e in edges:
        for v in e.verts: near_.setdefault(v, []).append(e.other_vert(v))
    start = next(iter(near_)); loop, last = [start], None
    while True:
        here = loop[-1]; step_ = next((n for n in near_[here] if n != last and n != start), None)
        if step_ is None or step_ in loop: break
        last = here; loop.append(step_)
    outer, mid_, inner, vids = [], [], [], [v.index for v in loop]
    for v in loop:
        at = v.co.copy(); n = v.normal.copy()
        hit, hn, _, dist_ = full.find_nearest(at)
        to = (hit + hn * 0.0025) - at
        if to.length > 0.022: to *= 0.022 / to.length
        inward = Vector((-at.x, neck_base.y - at.y, 0)).normalized()
        outer.append(at - inward * 0.004 - up * 0.008 + n * 0.0035)
        mid_.append(at + n * 0.005 + up * 0.002)
        inner.append(at + to + up * 0.006)
    bm.free()
    n = len(loop); rows = outer + mid_ + inner; faces = []
    for r in range(2):
        for k in range(n): faces.append([r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k])
    me = bpy.data.meshes.new('collar'); me.from_pydata(rows, [], faces)
    ob = bpy.data.objects.new('collar', me); scene.collection.objects.link(ob)
    # it moves with the cloth it is sewn to
    for g_ in shirt.vertex_groups: ob.vertex_groups.new(name=g_.name)
    for k, i in enumerate(vids):
        for g_ in shirt.data.vertices[i].groups:
            ob.vertex_groups[g_.group].add([k, n + k, 2 * n + k], g_.weight, 'REPLACE')
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum((f.normal.dot(f.calc_center_median() - Vector((0, neck_base.y, neck_base.z - 0.1))) for f in bm.faces)) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    for p_ in me.polygons: p_.use_smooth = True
    return ob
collar = collar_band()

# ---- shorts ----
shorts, _ = make('shorts', of({0, 1, 11, 14, 12, 15}), pos, uvs=False)
cut(shorts, (0, 0, waist - 0.03), (0, 0, 1))
for s in 'LR':
    a, b = thigh[s]
    cut(shorts, a.lerp(b, 0.8), b - a, near=a.lerp(b, 1.0), radius=0.17)
islands_keep_largest(shorts)
apply_mod(shorts, 'SUBSURF', levels=1)
smooth_cloth(shorts, 14, lambda p: 0.01)
def hang(ob):
    """Cloth below the crotch stands off each thigh as a tube, a little wider at the hem."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    hips = max(abs(v.co.x) for v in bm.verts if waist - 0.16 < v.co.z < waist - 0.06)
    for s_ in 'LR':
        a, b = thigh[s_]; axis = (b - a).normalized()
        mine = [v for v in bm.verts if (v.co.x > 0) == (a.x > 0)]
        def radial(v): d = v.co - a; return d - axis * d.dot(axis)
        ring = sorted(radial(v).length for v in mine if 0.3 < along(v.co, (a, b)) < 0.5)
        wide = ring[int(len(ring) * 0.7)]
        for v in mine:
            t = along(v.co, (a, b)); w = step(0.05, 0.4, t)
            if w <= 0: continue
            r = radial(v); length = r.length
            want = wide + 0.004 - 0.003 * step(0.4, 0.8, t)      # a touch narrower at the knee end
            grow = r.normalized() * (want - length) * w
            if grow.x * a.x < 0:   # towards the other leg there is little room
                room = max(0.0, abs(v.co.x) - 0.006)
                grow.x = math.copysign(min(abs(grow.x), room), grow.x)
            v.co += grow
    for v in bm.verts:
        most = hips + 0.004 + 0.03 * step(waist - 0.12, waist - 0.34, v.co.z)
        if abs(v.co.x) > most: v.co.x = math.copysign(most, v.co.x)
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
smooth_edges(shorts, 12)
hang(shorts)
def straighten(ob):
    """Cloth hangs taut from whatever sticks out: no notches in the outline, seen from any side."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    edge = {v for e in bm.edges if e.is_boundary for v in e.verts}
    for _ in range(6):
        sm = {v: v.co.lerp(sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges), 0.5) for v in bm.verts if v not in edge}
        for v, c in sm.items(): v.co = c
    top, low = max(v.co.z for v in bm.verts) - 0.04, min(v.co.z for v in bm.verts)
    zs = np.linspace(low, top, 30)
    ys = [v.co.y for v in bm.verts if v.co.z > top - 0.03]; yc = (min(ys) + max(ys)) / 2
    for axis, sign in ((0, 1), (0, -1), (1, 1), (1, -1)):
        out = lambda co: sign * (co.x if axis == 0 else co.y - yc)
        M = np.array([max((out(v.co) for v in bm.verts if abs(v.co.z - z) < 0.012), default=0.0) for z in zs])
        hull = []
        for z, m in zip(zs, M):
            while len(hull) > 1 and (hull[-1][0] - hull[-2][0]) * (m - hull[-2][1]) - (hull[-1][1] - hull[-2][1]) * (z - hull[-2][0]) >= 0: hull.pop()
            hull.append((z, m))
        H = np.interp(zs, [h[0] for h in hull], [h[1] for h in hull])
        for v in bm.verts:
            d = out(v.co)
            if d <= 0 or v.co.z > top: continue
            m, h = float(np.interp(v.co.z, zs, M)), float(np.interp(v.co.z, zs, H))
            if m <= 0.02: continue
            d *= 1 + (h / m - 1) * step(0.35, 1.0, d / m)
            if axis == 0: v.co.x = sign * d
            else: v.co.y = yc + sign * d
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
straighten(shorts)
clear_of_body(shorts, 0.005)
def shorts_folds(p):
    low = step(waist - 0.04, waist - 0.2, p.z)
    hanging = noise.noise(Vector((p.x * 34, p.y * 34, p.z * 7)))                    # long creases down the leg
    crotch = noise.noise(Vector(((abs(p.x) + p.z) * 40, p.y * 12, (abs(p.x) - p.z) * 8)))  # pulled from between the legs
    return low * (hanging * 0.0055 + crotch * 0.006 * step(waist - 0.34, waist - 0.14, p.z))
displace(shorts, shorts_folds)
band(shorts, lambda c: c.z < waist - 0.1, 0.014, 0.002, lambda c: -up)

# ---- socks ----
socks, _ = make('socks', of({12, 15, 13, 16}), pos, uvs=False)
for s in 'LR':
    a, b = shin[s]
    cut(socks, a.lerp(b, 0.48), a - b, near=a.lerp(b, 0.4), radius=0.14)
cut(socks, (0, 0, 0.085), (0, 0, -1))
islands_keep_largest(socks, 2)
apply_mod(socks, 'SUBSURF', levels=1)
smooth_cloth(socks, 3, lambda p: 0.001 + 0.0025 * step(0.11, 0.17, p.z))
band(socks, lambda c: c.z > 0.2, 0.014, 0.0022, lambda c: -up)

# ---- boots: the foot wrapped in one smooth shell with a flat sole ----
boots, _ = make('boots', of({13, 16}), pos, uvs=False)
cut(boots, (0, 0, 0.11), (0, 0, 1))
active(boots)
bm = bmesh.new(); bm.from_mesh(boots.data)
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=200); bm.to_mesh(boots.data); bm.free()
apply_mod(boots, 'REMESH', mode='VOXEL', voxel_size=0.006, use_smooth_shade=True)
apply_mod(boots, 'SMOOTH', factor=0.8, iterations=14)
displace(boots, lambda p: 0.009)
bm = bmesh.new(); bm.from_mesh(boots.data)
sides = {}
for side, bi in (('l', 13), ('r', 16)):
    mine = [v for v in bm.verts if (v.co.x > 0) == (J[bi].x > 0)]
    cx = sum(v.co.x for v in mine) / len(mine); front = min(v.co.y for v in mine); back = max(v.co.y for v in mine)
    for v in mine:
        k = (v.co.y - front) / (back - front)      # 0 at the toe
        v.co.x = cx + (v.co.x - cx) * (0.8 + 0.2 * step(0.0, 0.38, k))
        if v.co.z > 0.03: v.co.z = 0.03 + (v.co.z - 0.03) * (0.8 + 0.2 * step(0.1, 0.45, k))
    sides[side] = (cx, front, back)
for v in bm.verts:
    if v.co.z < 0.018: v.co.z = 0.007       # the sole plate stands on its studs
bm.to_mesh(boots.data); bm.free()
apply_mod(boots, 'DECIMATE', ratio=0.3)
bm = bmesh.new(); bm.from_mesh(boots.data)
bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), plane_co=(0, 0, 0.02), plane_no=(0, 0, 1), dist=0.0004)
bm.to_mesh(boots.data); bm.free()
for p in boots.data.polygons: p.use_smooth = True
boots.vertex_groups.clear()
for side in ('l', 'r'):
    x = J[13].x if side == 'l' else J[16].x
    mine = [v.index for v in boots.data.vertices if (v.co.x > 0) == (x > 0)]
    boots.vertex_groups.new(name=f'foot_{side}').add(mine, 1.0, 'REPLACE')

# ---- skin: what the kit leaves showing ----
def covered(f):
    c = sum((B(pos[i]) for i in f), Vector()) / len(f)
    bones = [main[i] for i in f]
    if all(b in (13, 16) for b in bones): return c.z < 0.09
    if all(b in (0, 1, 2) for b in bones): return c.z < neck_base.z - 0.06
    for s, (bi, th, sh) in {'L': (5, 11, 12), 'R': (8, 14, 15)}.items():
        if all(b in (2, bi) for b in bones): return along(c, arm[s]) < 0.47 and c.z < neck_base.z - 0.02
        if all(b == bi for b in bones): return along(c, arm[s]) < 0.47
        if all(b in (th, 0) for b in bones): return along(c, thigh[s]) < 0.68
        if all(b == sh for b in bones): return along(c, shin[s]) > 0.58
    return False
skin_faces = [(f, t) for f, t in body if not covered(f)]
skin, skin_ids = make('skin', skin_faces, pos)
skin.shape_key_add(name='Basis', from_mix=False)
for key in EXPRESSIONS:
    k = skin.shape_key_add(name=key, from_mix=False)
    for n, v in enumerate(skin_ids): k.data[n].co = B(pos[v] + moved[key][v])
# one level of smoothing, carried through the expressions
def subdivided(ob, keys):
    states = {}
    for key in ['Basis'] + keys:
        dup = ob.copy(); dup.data = ob.data.copy(); scene.collection.objects.link(dup)
        for k in dup.data.shape_keys.key_blocks: k.value = 1.0 if k.name == key else 0.0
        active(dup); bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        apply_mod(dup, 'SUBSURF', levels=1, uv_smooth='PRESERVE_BOUNDARIES')
        states[key] = dup
    base = states.pop('Basis'); base.shape_key_add(name='Basis', from_mix=False)
    for key, dup in states.items():
        k = base.shape_key_add(name=key, from_mix=False)
        for n, v in enumerate(dup.data.vertices): k.data[n].co = v.co
        bpy.data.objects.remove(dup)
    name = ob.name; bpy.data.objects.remove(ob); base.name = name
    for p in base.data.polygons: p.use_smooth = True
    return base
plain_skin = skin.copy(); plain_skin.data = skin.data.copy(); scene.collection.objects.link(plain_skin); plain_skin.hide_render = True; plain_skin.hide_set(True)
skin = subdivided(skin, list(EXPRESSIONS))
for k in skin.data.shape_keys.key_blocks: k.value = 0.0

# ---- eyes ----
eyeballs, _ = make('eyes', [(f, t) for n in ('helper-l-eye', 'helper-r-eye') for f, t in groups[n]], pos)

# ---- hair: a close crop with a clean, curved hairline ----
def scalp_weight(p):
    """How much hair grows here: 1 on top, fading away down the sides and back, sharp on the forehead."""
    x, y, z = abs(p.x), p.z - eye_mid.z, -(p.y - eye_mid.y)   # sideways, up, forward from the eyes
    hairline = 0.064 + 0.01 * step(0.018, 0.05, x) - 0.012 * step(0.052, 0.066, x)
    if ME['crop'] == 'receding': hairline += 0.026 + 0.03 * step(0.012, 0.045, x)     # bare temples, high brow
    edge = np.interp(z, [-0.2, -0.15, -0.128, -0.11, -0.065, -0.03, -0.012, 0.1], [-0.046, -0.042, -0.008, 0.03, 0.03, 0.028, hairline, hairline])
    front = step(-0.04, -0.008, z) * step(0.04, 0.055, y)     # the barber's line: no fade there
    soft = step(edge - 0.014, edge + 0.034, y)
    return soft * (1 - front) + step(edge - 0.004, edge + 0.004, y) * front
def reach(files):
    m = np.zeros(len(verts))
    for f in files:
        i, d = target(f); keep = i < len(verts); l = np.linalg.norm(d, axis=1); m[i[keep]] = np.maximum(m[i[keep]], l[keep] / l.max())
    return m
ears = np.array([B(pos[i]) for i in np.nonzero(np.maximum(reach(['ears/l-ear-scale-incr']), reach(['ears/r-ear-scale-incr'])) > 0.75)[0]])
hair, _ = make('hair', [(f, t) for f, t in body if all(main[i] in (3, 4) for i in f) and sum(B(pos[i]).z for i in f) / len(f) > eye_mid.z - 0.09], pos, uvs=False)
apply_mod(hair, 'SUBSURF', levels=3)
bm = bmesh.new(); bm.from_mesh(hair.data); bm.normal_update()
w = {v: scalp_weight(v.co) + noise.noise(v.co * 260) * 0.14 for v in bm.verts}
bmesh.ops.delete(bm, geom=[f for f in bm.faces if sum(w[v] for v in f.verts) / len(f.verts) < 0.8], context='FACES')
bm.normal_update()
# nothing stands up at the edge: the length grows from the skin, with a short curl on top
def grown(v):
    full = step(0.78, 1.0, scalp_weight(v.co)); curl = 0.0012 + max(0, noise.noise(v.co * 380)) * 0.0022
    kind = ME['crop']; up_ = v.co.z - eye_mid.z
    m = v.normal * (0.0002 + full * curl * (0.12 if kind == 'shaved' else 0.6 if kind == 'receding' else 1.5 if kind == 'crop' else 1))
    if kind == 'hightop': m += Vector((0, 0, max(0.0, min(0.034, 0.142 - up_)))) * full * step(0.05, 0.08, up_)   # cut flat on top
    if kind == 'shaved': m = v.normal * (0.0002 + 0.0015 * full)     # clear of the skin, or the two flicker through each other
    if kind == 'mohawk':
        strip = full * step(0.03, 0.012, abs(v.co.x)) * step(0.04, 0.08, up_)
        m += v.normal * strip * (0.022 + noise.noise(v.co * 160) * 0.008)
        if abs(v.co.x) > 0.026: m = v.normal * 0.0003
    return m
moves = {v: grown(v) for v in bm.verts}
for v, m in moves.items(): v.co += m
bm.to_mesh(hair.data); bm.free()
apply_mod(hair, 'DECIMATE', ratio=0.3)
for p in hair.data.polygons: p.use_smooth = True

# ---- facial hair: how thickly it grows at a point, by the kind he wears ----
lip_w = np.maximum(reach(['mouth/mouth-upperlip-volume-incr', 'mouth/mouth-upperlip-height-incr']), reach(['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-lowerlip-height-incr']))
lips_ = [B(pos[i]) for i in np.nonzero(lip_w > 0.35)[0] if main[i] == 4]
lip_top, lip_low = max(q.z for q in lips_), min(q.z for q in lips_)
lip_y = sum(q.y for q in lips_) / len(lips_)
def chin_z(): return min(B(pos[i]).z for f, _ in body for i in f if abs(B(pos[i]).x) < 0.02 and main[i] == 4 and B(pos[i]).y < lip_y + 0.025)
chin_low = chin_z()
def jaw_region(p):
    x = abs(p.x); front = lip_y + 0.075 - p.y          # how far forward of the ears
    lip = min((q - p).length for q in lips_) < 0.0045
    under = lip_low - 0.001 - p.z
    top = lip_low - 0.004 + 0.05 * step(0.028, 0.068, x)     # the cheek line rises to the ears
    jaw = step(top + 0.012, top - 0.008, p.z) * step(chin_low - 0.026, chin_low - 0.006, p.z) * step(-0.006, 0.03, front)
    tash = step(0.033, 0.016, x) * step(lip_top - 0.007, lip_top - 0.001, p.z) * step(lip_top + 0.009, lip_top + 0.002, p.z) * step(0.045, 0.068, front)
    chin = step(0.033, 0.014, x) * step(-0.002, 0.008, under) * step(chin_low - 0.024, chin_low - 0.004, p.z) * step(0.045, 0.068, front)
    burn = step(0.052, 0.068, x) * step(lip_top + 0.062, lip_top + 0.03, p.z) * step(lip_low - 0.02, lip_low + 0.004, p.z) * step(-0.004, 0.012, front) * step(0.056, 0.03, front)
    if lip: return 0, 0, 0, 0
    return jaw, tash, chin, burn
def beard_weight(p, kind):
    if p.z > eye_mid.z - 0.02 or p.z < chin_low - 0.03: return 0
    jaw, tash, chin, burn = jaw_region(p)
    if kind == 'full': return max(jaw, tash, burn)
    if kind == 'tash': return tash
    if kind == 'goatee': return chin
    if kind == 'circle': return max(chin, tash, step(0.034, 0.028, abs(p.x)) * jaw)
    if kind == 'strap': return max(jaw * step(chin_low + 0.022, chin_low + 0.012, p.z), burn)
    return 0
face_faces = [(f, t) for f, t in body if all(main[i] in (3, 4) for i in f) and sum(B(pos[i]).z for i in f) / len(f) < eye_mid.z]
def patch(name, faces, levels, weight, threshold, lift, keep):   # keep: share of triangles left
    ob, _ = make(name, faces, pos, uvs=False)
    apply_mod(ob, 'SUBSURF', levels=levels)
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    w = {v: weight(v.co) for v in bm.verts}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if sum(w[v] for v in f.verts) / len(f.verts) < threshold], context='FACES')
    bm.normal_update()
    moves = {v: v.normal * lift(v.co) for v in bm.verts}
    for v, m in moves.items(): v.co += m
    bm.to_mesh(ob.data); bm.free()
    if keep < 1: apply_mod(ob, 'DECIMATE', ratio=keep)
    for p_ in ob.data.polygons: p_.use_smooth = True
    ob.vertex_groups.clear()
    return ob
kind = ME['beard']
solid = kind in ('full', 'goatee', 'circle', 'strap', 'tash')
def strands(name, per_m2, wide, seed):
    """Short separate hairs rooted where the beard grows, lying down and a little out from the skin."""
    ob = patch('roots', face_faces, 2, lambda p: beard_weight(p, kind), 0.2, lambda p: 0.0002, 1)
    me = ob.data; me.calc_loop_triangles()
    rng = np.random.default_rng(seed); vs, fs, owed = [], [], 0.0
    co = [v.co.copy() for v in me.vertices]; no = [v.normal.copy() for v in me.vertices]
    length = {'full': 0.0062, 'goatee': 0.0058, 'circle': 0.005, 'strap': 0.004, 'tash': 0.0052}.get(kind, 0.004)
    for t in me.loop_triangles:
        a_, b_, c_ = (co[i] for i in t.vertices)
        owed += (b_ - a_).cross(c_ - a_).length / 2 * per_m2
        while owed >= 1:
            owed -= 1
            u, v = rng.random(2)
            if u + v > 1: u, v = 1 - u, 1 - v
            root = a_ + (b_ - a_) * u + (c_ - a_) * v
            w_ = beard_weight(root, kind)
            if rng.random() > w_: continue
            n = (no[t.vertices[0]] * (1 - u - v) + no[t.vertices[1]] * u + no[t.vertices[2]] * v).normalized()
            comb = Vector((math.copysign(1.0, root.x), 0, -0.55)) if root.z > lip_top - 0.001 else Vector((0, 0, -1))   # a moustache parts in the middle
            comb = (comb - n * comb.dot(n)).normalized()
            d = (comb + n * 0.42 + Vector(rng.normal(0, 0.33, 3))).normalized()
            L = length * (0.55 + 0.9 * rng.random()) * (0.45 + 0.55 * w_)
            side = d.cross(n).normalized() * wide / 2
            k = len(vs); vs += [root - side, root + side, root + d * L]; fs.append([k, k + 1, k + 2])
    bpy.data.objects.remove(ob)
    m_ = bpy.data.meshes.new(name); m_.from_pydata(vs, [], fs); o = bpy.data.objects.new(name, m_); scene.collection.objects.link(o)
    return o
def speck(name):   # nothing to show: a speck under the chin, out of sight, so every face has the same parts
    me_ = bpy.data.meshes.new(name); c_ = Vector((0, lip_y + 0.05, chin_low + 0.02))
    me_.from_pydata([c_, c_ + Vector((0.0004, 0, 0)), c_ + Vector((0, 0.0004, 0))], [], [[0, 1, 2]]); o = bpy.data.objects.new(name, me_); scene.collection.objects.link(o)
    return o
if solid:
    thick = {'full': 2.8e5, 'tash': 5e5}.get(kind, 4e5)
    beard = strands('beard', thick, 0.00066, 3)
    beard_far = strands('beard_far', thick / 6, 0.0014, 4)
else:
    beard, beard_far = speck('beard'), speck('beard_far')
def shade(p):     # how dark the skin shows the hair that is cut too short to stand
    if p.z > eye_mid.z - 0.04: head_ = scalp_weight(p) * {'mohawk': 0.62, 'shaved': 0.55, 'receding': 0.85}.get(ME['crop'], 0.9)
    else: head_ = 0
    face_ = beard_weight(p, kind if solid else 'full') * {'stubble': 0.55, 'none': 0.0}.get(kind, 0.35 if solid else 0)
    return min(1, max(head_, face_))
stubble = patch('stubble', [(f, t) for f, t in body if all(main[i] in (3, 4) for i in f) and sum(B(pos[i]).z for i in f) / len(f) > chin_low - 0.02], 2,
                shade, 0.08, lambda p: 0.0011, 0.22)
fade = stubble.data.color_attributes.new('Fade', 'FLOAT_COLOR', 'POINT')
for v in stubble.data.vertices:
    g_ = max(0.0, min(1.0, shade(v.co) * (0.94 + 0.12 * noise.noise(v.co * 700))))
    fade.data[v.index].color = (g_, g_, g_, 1)
bm = bmesh.new(); bm.from_mesh(stubble.data); lay = bm.verts.layers.float_color['Fade']
for _ in range(2):   # even it out, or the thinned mesh shows it as blotches
    new = {v: (Vector(v[lay]) * 2 + sum((Vector(e.other_vert(v)[lay]) for e in v.link_edges), Vector((0, 0, 0, 0))) * (2 / max(1, len(v.link_edges)))) / 4 for v in bm.verts}
    for v, c in new.items(): v[lay] = c
bm.to_mesh(stubble.data); bm.free()

# ---------------- skin textures, painted from where each texel is on the body ----------------
SIZE = 2048
def raster(ob):
    me = ob.data; me.calc_loop_triangles()
    uv = me.uv_layers.active.data
    where = np.zeros((SIZE, SIZE, 3)); hit = np.zeros((SIZE, SIZE), bool); normals_ = np.zeros((SIZE, SIZE, 3))
    no = np.array([v.normal for v in me.vertices])
    co = np.array([v.co for v in me.vertices])
    for t in me.loop_triangles:
        p = np.array([uv[l].uv for l in t.loops]) * SIZE
        lo = np.maximum(np.floor(p.min(axis=0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(p.max(axis=0)).astype(int) + 1, SIZE - 1)
        xs, ys = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
        d = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1])
        if abs(d) < 1e-12: continue
        a = ((p[1][1] - p[2][1]) * (xs - p[2][0]) + (p[2][0] - p[1][0]) * (ys - p[2][1])) / d
        b = ((p[2][1] - p[0][1]) * (xs - p[2][0]) + (p[0][0] - p[2][0]) * (ys - p[2][1])) / d
        c = 1 - a - b
        inside = (a >= -0.02) & (b >= -0.02) & (c >= -0.02)
        pts = a[..., None] * co[t.vertices[0]] + b[..., None] * co[t.vertices[1]] + c[..., None] * co[t.vertices[2]]
        yi, xi = np.nonzero(inside)
        ns = a[..., None] * no[t.vertices[0]] + b[..., None] * no[t.vertices[1]] + c[..., None] * no[t.vertices[2]]
        normals_[yi + lo[1], xi + lo[0]] = ns[yi, xi]
        where[yi + lo[1], xi + lo[0]] = pts[yi, xi]; hit[yi + lo[1], xi + lo[0]] = True
    return where, hit, normals_
where, hit, nrm = raster(skin)

lip_w = np.maximum(reach(['mouth/mouth-upperlip-volume-incr', 'mouth/mouth-upperlip-height-incr']), reach(['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-lowerlip-height-incr']))
lip_pts = np.array([B(pos[i]) for i in np.nonzero(lip_w > 0.35)[0] if main[i] == 4])
nose_tip = max((B(pos[i]) for f, _ in body for i in f if abs(pos[i][0]) < 0.05 and B(pos[i]).z < eye_mid.z - 0.02 and B(pos[i]).z > lip_pts[:, 2].max()), key=lambda p: -p.y)

def near(points, P, r):
    """1 on the given points, fading to 0 at distance r."""
    d = np.full(len(P), 1e9)
    for q in points: d = np.minimum(d, ((P - q) ** 2).sum(axis=1))
    return np.clip(1 - np.sqrt(d) / r, 0, 1)
def vnoise(P, scale, seed=0):
    q = P * scale + seed * 17.3; i = np.floor(q); f = q - i; f = f * f * (3 - 2 * f)
    def h(a): n = np.sin(a[:, 0] * 127.1 + a[:, 1] * 311.7 + a[:, 2] * 74.7) * 43758.5453; return n - np.floor(n)
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                r = r + w * h(i + np.array([dx, dy, dz]))
    return r
P = where[hit]
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def mix(c, colour, amount): return c + (colour - c) * np.clip(amount, 0, 1)[:, None]
col = np.tile(hexc('#70472f'), (len(P), 1))                       # a warm brown, not a red one
col *= (0.95 + 0.07 * vnoise(P, 55) + 0.035 * vnoise(P, 190, 1))[:, None]
col = mix(col, hexc('#5c3a28'), 0.5 * vnoise(P, 22, 2) - 0.18)     # uneven tone, as skin has
X, Y, Z = np.abs(P[:, 0]), P[:, 2] - eye_mid.z, -(P[:, 1] - eye_mid.y)
face = (Z > -0.02).astype(float)
col = mix(col, hexc('#7c4a34'), 0.55 * near(np.array([nose_tip]), P, 0.03) + 0.4 * near(ears, P, 0.012))
# palms paler than the backs of the hands, knees and elbows a shade deeper
Nm = nrm[hit]
for S_ in 'LR':
    hand = J[7 if S_ == 'L' else 10]; a_, b_ = arm[S_]; d_ = np.array((b_ - a_).normalized())
    palm_side = np.array((0.0, 0.0, -1.0)) - d_ * -d_[2]
    palm_side = palm_side / np.linalg.norm(palm_side)
    reach_ = np.clip(1 - (np.linalg.norm(P - np.array(hand + (hand - a_).normalized() * 0.07), axis=1) - 0.07) / 0.03, 0, 1)
    col = mix(col, hexc('#a5745a'), reach_ * np.clip(Nm @ palm_side * 1.6, 0, 1) * 0.55)
    col = mix(col, hexc('#4a2f20'), near(np.array([b_]), P, 0.045) * 0.3)
    col = mix(col, hexc('#4a2f20'), near(np.array([thigh[S_][1]]), P, 0.065) * 0.3)
lips = near(lip_pts, P, 0.006)
col = mix(col, hexc('#5b352a'), lips * 0.85)
brow_line = 0.0215 + 0.0055 * np.sin(np.clip((X - 0.01) / 0.05, 0, 1) * math.pi)
brow = np.clip(1 - np.abs(Y - brow_line - 0.002) / 0.0052, 0, 1) * np.clip((X - 0.008) / 0.007, 0, 1) * np.clip((0.064 - X) / 0.014, 0, 1) * face
col = mix(col, hexc('#1c120d'), brow * (0.45 + 0.75 * vnoise(P, 900, 3)))
lid = np.maximum(near(np.array([eyes[0]]), P, 0.024), near(np.array([eyes[1]]), P, 0.024))
col = mix(col, hexc('#54342a'), np.clip(lid * 1.6, 0, 1) * 0.2)
# darker under the eyes, beside the nose and under the lower lip; lashes along the upper lid
ball = np.array([(B(pos[i]) - eyes[0]).length for f, _ in groups['helper-l-eye'] for i in f]).mean()
for e_ in eyes:
    d_ = np.linalg.norm(P - np.array(e_), axis=1); wide_ = np.clip(1 - (np.abs(P[:, 0] - e_.x) - 0.012) / 0.006, 0, 1)
    lash = np.clip(1 - np.abs(d_ - ball - 0.0012) / 0.0022, 0, 1) * wide_ * face
    col = mix(col, hexc('#120b08'), lash * np.where(Y > 0.0005, 0.95, 0.3))
    col = mix(col, hexc('#4f3022'), near(np.array([e_ + Vector((0, -0.012, -0.017))]), P, 0.017) * 0.1)
for side_ in (-1, 1):
    col = mix(col, hexc('#4c2f22'), near(np.array([nose_tip + Vector((side_ * 0.02, 0.014, 0.002))]), P, 0.014) * 0.35)
col = mix(col, hexc('#4c2f22'), near(np.array([Vector((0, lip_pts[:, 1].min() + 0.008, lip_pts[:, 2].min() - 0.008))]), P, 0.016) * 0.3)
col = mix(col, hexc('#8a5638'), near(np.array([Vector((0, eyes[0].y - 0.012, eye_mid.z + 0.052))]), P, 0.045) * 0.3)
col *= (0.985 + 0.03 * vnoise(P, 420, 8))[:, None]
# shadow of the cropped beard, very faint, and a darker hairline under the hair
jaw = face * np.clip((-0.062 - Y) / 0.02, 0, 1) * np.clip((Y + 0.135) / 0.02, 0, 1) * (1 - np.clip(lips * 3, 0, 1))
scalp = np.array([scalp_weight(Vector(p)) if p[2] > eye_mid.z - 0.1 else 0 for p in P])
rough = 0.62 + 0.1 * (vnoise(P, 300, 5) - 0.5) - 0.12 * lips - 0.1 * near(np.array([nose_tip]), P, 0.035) - 0.08 * near(np.array([Vector((0, eyes[0].y - 0.012, eye_mid.z + 0.052))]), P, 0.045)

def save(name, rgb, alpha=None):
    full = np.zeros((SIZE, SIZE, 4)); done = hit.copy()
    full[hit, :3] = rgb; full[..., 3] = 1
    for _ in range(12):   # bleed past the seams so no background shows along them
        for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
            take = ~done & np.roll(done, s, axis=ax)
            full[take, :3] = np.roll(full[..., :3], s, axis=ax)[take]; done |= take
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=True)
    img.pixels = full.astype(np.float32).ravel()
    img.filepath_raw = os.path.join(out, name + '.png'); img.file_format = 'PNG'; img.save()
    return img
def load(name, plain_=True):
    img = bpy.data.images.load(os.path.join(os.environ['BASE'], name + '.png'))
    if plain_: img.colorspace_settings.name = 'Non-Color'
    return img
if MATE:
    skin_img, rough_img, spec_img = load('skin', False), load('rough'), load('spec')
else:
    skin_img = save('skin', col)
    spec_img = save('spec', np.repeat((0.22 * np.clip((Z + 0.012) / 0.02, 0, 1) * np.clip((0.075 - Y) / 0.02, 0, 1))[:, None], 3, axis=1))
    rough_img = save('rough', np.repeat(np.clip(rough, 0.2, 1)[:, None], 3, axis=1))
mat = bpy.data.materials.new('skin'); mat.use_nodes = True
skin.data.materials.clear(); skin.data.materials.append(mat)
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
def tex(img, data_=False):
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
    if data_: img.colorspace_settings.name = 'Non-Color'
    return n
if MATE:
    nn = tex(load('normal'), True)
else:
    # ---- normal map, baked from a finer copy with pores, lip lines and soft creases ----
    high = skin.copy(); high.data = skin.data.copy(); high.name = 'high'; scene.collection.objects.link(high)
    active(high); bpy.ops.object.shape_key_remove(all=True)
    apply_mod(high, 'SUBSURF', levels=2)
    def pores(p):
        l = max(0, 1 - min((Vector(q) - p).length for q in lip_pts[::2]) / 0.006) if (p - nose_tip).length < 0.06 else 0
        return (noise.noise(p * 700) * 0.00017 + noise.noise(p * 260) * 0.00016) * (1 - l) + l * noise.noise(Vector((p.x * 1100, p.y * 200, p.z * 200))) * 0.0004
    displace(high, pores)
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 4
    normal_img = bpy.data.images.new('normal', SIZE, SIZE); normal_img.colorspace_settings.name = 'Non-Color'
    nn = tex(normal_img, True)
    nt.nodes.active = nn
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = 0.002; scene.render.bake.max_ray_distance = 0.004; scene.render.bake.margin = 8
    bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); skin.select_set(True); bpy.context.view_layer.objects.active = skin
    bpy.ops.object.bake(type='NORMAL')
    normal_img.filepath_raw = os.path.join(out, 'normal.png'); normal_img.file_format = 'PNG'; normal_img.save()
    bpy.data.objects.remove(high)
nt.links.new(tex(skin_img).outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(tex(rough_img, True).outputs['Color'], bsdf.inputs['Roughness'])
nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(nn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
bsdf.inputs['Subsurface Weight'].default_value = 0.15; bsdf.inputs['Subsurface Scale'].default_value = 0.004
nt.links.new(tex(spec_img, True).outputs['Color'], bsdf.inputs['Specular IOR Level'])   # none on the scalp: the crop's sides glare

# ---------------- plain materials for kit, hair and eyes ----------------
def lin(h): return tuple(((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in hexc(h)) + (1,)
def plain(ob, h, r, name=None):
    m = bpy.data.materials.new(name or ob.name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = r
    ob.data.materials.clear(); ob.data.materials.append(m); return m
def see_through(ob, colour):
    m = bpy.data.materials.new('stubble'); m.use_nodes = True
    b_ = m.node_tree.nodes['Principled BSDF']; b_.inputs['Base Color'].default_value = lin(colour); b_.inputs['Roughness'].default_value = 0.95; b_.inputs['Specular IOR Level'].default_value = 0.0
    a_ = m.node_tree.nodes.new('ShaderNodeVertexColor'); a_.layer_name = 'Fade'
    m.node_tree.links.new(a_.outputs['Color'], b_.inputs['Alpha'])
    ob.data.materials.clear(); ob.data.materials.append(m)
hair_colour = ME.get('hair', '#100b08')
see_through(stubble, hair_colour)
plain(beard, hair_colour, 0.85); beard.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.2
# this player's skin tone, over the shared painting (the game tints it the same way)
tone_ = [a_ / b_ for a_, b_ in zip(lin(ME['tone'])[:3], lin('#70472f')[:3])]
tint_ = nt.nodes.new('ShaderNodeMix'); tint_.data_type = 'RGBA'; tint_.blend_type = 'MULTIPLY'; tint_.clamp_result = False; tint_.inputs['Factor'].default_value = 1
base_link = bsdf.inputs['Base Color'].links[0].from_socket
nt.links.new(base_link, tint_.inputs[6]); tint_.inputs[7].default_value = (*tone_, 1); nt.links.new(tint_.outputs[2], bsdf.inputs['Base Color'])
plain(shirt, '#1668d8', 0.85); plain(shorts, '#14213d', 0.88); plain(socks, '#14213d', 0.9); plain(boots, '#9bd01a', 0.45); plain(hair, hair_colour, 0.95)
hair.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.15
# white sleeves, as the Blue kit has, and a white collar
trim = bpy.data.materials.new('trim'); trim.use_nodes = True
tb = trim.node_tree.nodes['Principled BSDF']; tb.inputs['Base Color'].default_value = lin('#f4f4f0'); tb.inputs['Roughness'].default_value = 0.85
shirt.data.materials.append(trim)
for p in shirt.data.polygons:
    c = p.center
    for s_ in 'LR':
        a, b = arm[s_]
        t = along(c, (a, b))
        if t > SEAM and t < 0.75 and (c.x > 0) == (a.x > 0) and (c - a - (b - a) * t).length < 0.095: p.material_index = 1
collar.data.materials.clear(); collar.data.materials.append(trim)
boots.data.materials.append(bpy.data.materials['trim'])
for p in boots.data.polygons:
    if p.center.z < 0.02: p.material_index = 1
n_boot = len(boots.data.polygons)
# eyes: white, iris and pupil painted by where each point faces
vc = eyeballs.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
for v in eyeballs.data.vertices:
    e = eyes[0] if (v.co - eyes[0]).length < (v.co - eyes[1]).length else eyes[1]
    d = v.co - e
    vc.data[v.index].color = lin('#ab9d91')
apply_mod(eyeballs, 'SUBSURF', levels=4)
vc = eyeballs.data.color_attributes['Col']
for v in eyeballs.data.vertices:
    e = eyes[0] if (v.co - eyes[0]).length < (v.co - eyes[1]).length else eyes[1]
    r = math.hypot(v.co.x - e.x, v.co.z - e.z); front = v.co.y < e.y
    dz = v.co.z - e.z
    if front and r < 0.0024: c = lin('#050302')
    elif front and r < 0.0064:
        k = 0.75 + 0.5 * max(0, noise.noise(v.co * 1400)) + (0.35 if r < 0.0042 else 0) - (0.45 if r > 0.0054 else 0)
        c = tuple(x * k for x in lin('#2e1a0e')[:3]) + (1,)
    else: c = tuple(x * (1 - 0.5 * step(0.0005, 0.0055, dz) - 0.2 * step(0.009, 0.014, abs(v.co.x - e.x))) for x in lin('#b3a599')[:3]) + (1,)
    vc.data[v.index].color = c
for p in eyeballs.data.polygons: p.use_smooth = True
em = bpy.data.materials.new('eyes'); em.use_nodes = True
a = em.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
eb = em.node_tree.nodes['Principled BSDF']; em.node_tree.links.new(a.outputs['Color'], eb.inputs['Base Color']); eb.inputs['Roughness'].default_value = 0.12
eyeballs.data.materials.clear(); eyeballs.data.materials.append(em)

def lashes():
    at_skin = BVHTree.FromPolygons([v.co.copy() for v in skin.data.vertices], [list(p.vertices) for p in skin.data.polygons])
    at_eyes = BVHTree.FromPolygons([v.co.copy() for v in eyeballs.data.vertices], [list(p.vertices) for p in eyeballs.data.polygons])
    vs, fs = [], []
    for e in eyes:
        edge_ = []
        for dx in np.linspace(-0.015, 0.015, 41):
            seen = False
            for k in range(160):
                o = Vector((e.x + dx, e.y - 0.08, e.z - 0.006 + k * 0.0001)); d = Vector((0, 1, 0))
                hs, he = at_skin.ray_cast(o, d)[0], at_eyes.ray_cast(o, d)[0]
                opening = he is not None and (hs is None or he.y < hs.y)
                if opening: seen = True
                elif seen:
                    if hs is not None: edge_.append((float(dx), hs))
                    break
        if len(edge_) < 6: continue
        start = len(vs)
        for n, (dx, p) in enumerate(edge_):
            outer = (dx * e.x > 0)
            long_ = 0.0013 + (0.0012 if outer else 0.0004) * min(1, abs(dx) / 0.008)
            long_ *= 0.85 + 0.3 * ((n * 7) % 5) / 4
            vs.append(p + Vector((0, -0.0004, 0.0003))); vs.append(p + Vector((0, -long_, -long_ * 0.25)))
        for n in range(len(edge_) - 1): fs.append([start + 2 * n, start + 2 * n + 2, start + 2 * n + 3, start + 2 * n + 1])
    print('lash points', len(vs))
    me = bpy.data.meshes.new('lashes'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('lashes', me); scene.collection.objects.link(o)
    return o
fringe = lashes()
fringe.data.materials.append(bpy.data.materials['hair'])

# laces: short pale cords over the top of each boot
laces = []
surface = BVHTree.FromPolygons([v.co.copy() for v in boots.data.vertices], [list(p.vertices) for p in boots.data.polygons])
def top_of(x, y):
    hit = surface.ray_cast(Vector((x, y, 0.3)), Vector((0, 0, -1)))[0]
    return hit.z if hit else None
for bi in (13, 16):
    mine = [v.co for v in boots.data.vertices if (v.co.x > 0) == (J[bi].x > 0)]
    cx = sum(c.x for c in mine) / len(mine); front = min(c.y for c in mine); back = max(c.y for c in mine)
    for k in range(4):
        y = front + (back - front) * (0.36 + k * 0.075)
        pts = [(cx + dx, y + 0.004 - 0.008 * j / 8, top_of(cx + dx, y + 0.004 - 0.008 * j / 8)) for j, dx in enumerate(np.linspace(-0.019, 0.019, 9))]
        if any(q[2] is None for q in pts): continue
        cu = bpy.data.curves.new('lace', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0018; cu.bevel_resolution = 1; cu.resolution_u = 4
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for n, q in enumerate(pts): sp.points[n].co = (q[0], q[1], q[2] + 0.0002, 1)
        o = bpy.data.objects.new('lace', cu); scene.collection.objects.link(o); active(o); bpy.ops.object.convert(target='MESH')
        o = bpy.context.view_layer.objects.active
        o.vertex_groups.new(name='foot_l' if bi == 13 else 'foot_r').add(range(len(o.data.vertices)), 1, 'REPLACE')
        laces.append(o)
def piece(name, verts_, faces_, foot):
    me = bpy.data.meshes.new(name); me.from_pydata(verts_, [], faces_); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    o.vertex_groups.new(name=foot).add(range(len(verts_)), 1, 'REPLACE')
    for p_ in me.polygons: p_.use_smooth = True
    return o
def tube(points, radius, foot, sides_=8, closed=True):
    n = len(points); vs, fs = [], []
    for k, c in enumerate(points):
        ahead = (points[(k + 1) % n] - points[(k - 1) % n]).normalized(); u = ahead.orthogonal().normalized(); w_ = ahead.cross(u)
        vs += [c + (u * math.cos(2 * math.pi * j / sides_) + w_ * math.sin(2 * math.pi * j / sides_)) * radius for j in range(sides_)]
    for k in range(n if closed else n - 1):
        for j in range(sides_): fs.append([k * sides_ + j, k * sides_ + (j + 1) % sides_, (k + 1) % n * sides_ + (j + 1) % sides_, (k + 1) % n * sides_ + j])
    return piece('ring', vs, fs, foot)
studs = []
for side, (cx, front, back) in sides.items():
    for k, off in ((0.14, 0.017), (0.3, 0.028), (0.46, 0.026), (0.78, 0.02), (0.92, 0.018)):
        for dx in (-off, off):
            y = front + (back - front) * k
            vs = [Vector((cx + dx + r * math.cos(j * math.pi / 4), y + r * math.sin(j * math.pi / 4), z)) for z, r in ((0.0, 0.0042), (0.008, 0.0062)) for j in range(8)]
            fs = [[j, (j + 1) % 8, (j + 1) % 8 + 8, j + 8] for j in range(8)] + [list(range(7, -1, -1))]
            studs.append(piece('stud', vs, fs, f'foot_{side}'))
pads = []
for side, bi in (('l', 13), ('r', 16)):
    mine = [v.co for v in socks.data.vertices if (v.co.x > 0) == (J[bi].x > 0) and 0.095 < v.co.z < 0.125]
    lo_x, hi_x = min(c.x for c in mine), max(c.x for c in mine); lo_y, hi_y = min(c.y for c in mine), max(c.y for c in mine)
    ring_ = [Vector(((lo_x + hi_x) / 2 + math.cos(k * math.pi / 12) * ((hi_x - lo_x) / 2 + 0.005),
                     (lo_y + hi_y) / 2 + math.sin(k * math.pi / 12) * ((hi_y - lo_y) / 2 + 0.005),
                     0.108 + 0.009 * math.sin(k * math.pi / 12))) for k in range(24)]   # higher at the heel
    pads.append(tube(ring_, 0.0062, f'foot_{side}'))
if laces:
    n_lace = sum(len(o.data.polygons) for o in laces)
    laces += pads + studs
    active(boots)
    for o in laces: o.select_set(True)
    bpy.ops.object.join()
    boots.data.materials.clear(); boots.data.materials.append(bpy.data.materials['boots']); boots.data.materials.append(bpy.data.materials['trim'])
    for p in boots.data.polygons:
        p.material_index = 1 if p.center.z < 0.02 or (n_boot <= p.index < n_boot + n_lace) else 0

# ---------------- armature ----------------
arm_data = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('Armature', arm_data); scene.collection.objects.link(rig)
heads_ = [Vector((0, 0, 0)) if not src_ else B(relaxed(joint(pos, src_), src_)) for _, _, src_ in UE]
active(rig); bpy.ops.object.mode_set(mode='EDIT')
made = []
for i, (name, parent, src_) in enumerate(UE):
    b = arm_data.edit_bones.new(name); b.head = heads_[i]
    child = next((heads_[k] for k, u in enumerate(UE) if u[1] == name and (heads_[k] - heads_[i]).length > 0.01), None)
    tip = B(relaxed(joint(pos, src_, 'tail'), src_)) if src_ else Vector((0, 0, 0.1))
    b.tail = child if child is not None and name not in ('pelvis', 'spine_04') and not name.startswith('hand') else tip
    if (b.tail - b.head).length < 0.005: b.tail = b.head + Vector((0, 0, 0.04))
    if parent: b.parent = made[NAMES.index(parent)]
    made.append(b)
bpy.ops.object.mode_set(mode='OBJECT')
parts = [skin, eyeballs, hair, fringe, stubble, beard, shirt, collar, shorts, socks, boots]
beard_far.hide_render = True
for ob in [hair, fringe, stubble, beard, beard_far, eyeballs]:
    ob.vertex_groups.clear(); ob.vertex_groups.new(name='head').add(range(len(ob.data.vertices)), 1, 'REPLACE')
for ob in parts:
    ob.parent = rig; m = ob.modifiers.new('rig', 'ARMATURE'); m.object = rig
    ob.data.calc_loop_triangles()
print('player triangles', sum(len(o.data.loop_triangles) for o in parts), 'bones', len(UE))

# ---------------- two lighter copies for the web game, on the game's seventeen bones ----------------
def web_bone(n):
    for k, names in enumerate((('pelvis',), ('spine_01', 'spine_02'), ('spine_03', 'spine_04', 'clavicle'), ('neck',), ('head',),
                               ('upperarm_l',), ('lowerarm_l',), ('hand_l',), ('upperarm_r',), ('lowerarm_r',), ('hand_r',),
                               ('thigh_l',), ('calf_l',), ('foot_l', 'ball_l'), ('thigh_r',), ('calf_r',), ('foot_r', 'ball_r'))):
        if any(n.startswith(x) for x in names): return k
    return 7 if n.endswith('_l') else 10   # fingers go with the hand
def export(objects, name):
    blob, meta = bytearray(), []
    def put(a):
        off = len(blob); blob.extend(a.tobytes()); return off
    swap = lambda a: a[:, [0, 2, 1]] * np.array([1, 1, -1], np.float32)   # back to the game's axes
    for kind, ob in objects:
        me = ob.data; me.calc_loop_triangles()
        names = [g_.name for g_ in ob.vertex_groups]
        keys = me.shape_keys.key_blocks[1:] if me.shape_keys else []
        uv = me.uv_layers.active.data if kind == 'skin' else None
        cols = me.color_attributes.get('Col')
        # the shirt goes whole: the game colours sleeves and collar per pixel, so thinning cannot tear them
        for mi in ([None] if kind == 'shirt' else sorted({t.material_index for t in me.loop_triangles})):
            seen, order, index = {}, [], []
            for t in me.loop_triangles:
                if mi is not None and t.material_index != mi: continue
                for li, v in zip(t.loops, t.vertices):
                    key = (v, tuple(round(x, 5) for x in uv[li].uv)) if uv else (v,)
                    if key not in seen: seen[key] = len(order); order.append((v, li))
                    index.append(seen[key])
            bi = np.zeros((len(order), 4), np.uint16); bw = np.zeros((len(order), 4), np.float32)
            for n, (v, _) in enumerate(order):
                both = {}
                for g_ in me.vertices[v].groups:
                    b_ = web_bone(names[g_.group]); both[b_] = both.get(b_, 0) + g_.weight
                gs = sorted(both.items(), key=lambda x: -x[1])[:4] or [(4, 1)]
                total = sum(w for _, w in gs) or 1
                for k, (b_, w_) in enumerate(gs): bi[n, k] = b_; bw[n, k] = w_ / total
            what = 'sole' if kind == 'boots' and mi == 1 else kind
            entry = {'kind': what, 'verts': len(order), 'tris': len(index) // 3,
                     'position': put(swap(np.array([me.vertices[v].co for v, _ in order], np.float32))),
                     'normal': put(swap(np.array([me.vertices[v].normal for v, _ in order], np.float32))),
                     'skinIndex': put(bi), 'skinWeight': put(bw), 'index': put(np.array(index, np.uint32))}
            if kind == 'shirt':
                axes = lambda v: [v.x, v.z, -v.y]
                entry['print'] = {'side': 1 if arm['L'][0].x > 0 else -1, 'chest': arm['L'][0].z - 0.062, 'back': neck_base.z - 0.2}
                entry['sleeves'] = [{'at': axes(arm[S][0].lerp(arm[S][1], SEAM)), 'along': axes((arm[S][1] - arm[S][0]).normalized())} for S in 'LR']
            if kind == 'stubble': entry['fade'] = put(np.array([me.color_attributes['Fade'].data[v].color[0] for v, _ in order], np.float32))
            if uv: entry['uv'] = put(np.array([uv[li].uv for _, li in order], np.float32))
            if cols: entry['color'] = put(np.array([cols.data[v].color[:3] for v, _ in order], np.float32))
            if keys:
                rest = me.shape_keys.key_blocks[0].data
                entry['morphs'] = [put(swap(np.array([Vector(k.data[v].co) - Vector(rest[v].co) for v, _ in order], np.float32))) for k in keys]
            meta.append(entry)
    open(os.path.join(out, name + '.bin'), 'wb').write(blob)
    json.dump(meta, open(os.path.join(out, name + '.json'), 'w'))
    print(name, 'triangles', sum(e['tris'] for e in meta), 'bytes', len(blob), {e['kind']: e['tris'] for e in meta})

plain_skin.hide_set(False)
def thinner(ob, ratio):
    dup = ob.copy(); dup.data = ob.data.copy(); scene.collection.objects.link(dup); dup.modifiers.clear()
    if dup.data.shape_keys: active(dup); bpy.ops.object.shape_key_remove(all=True)
    if ratio < 1: apply_mod(dup, 'DECIMATE', ratio=ratio, use_collapse_triangulate=True)
    for p in dup.data.polygons: p.use_smooth = True
    return dup
kinds = [('eyes', eyeballs), ('hair', hair), ('lash', fringe), ('stubble', stubble), ('beard', beard), ('shirt', shirt), ('trim', collar), ('shorts', shorts), ('socks', socks), ('boots', boots)]
for level, ratios, face in (('near', {'eyes': 0.04, 'hair': 0.22, 'lash': 1, 'stubble': 1, 'beard': 1, 'shirt': 0.35, 'trim': 1, 'shorts': 0.32, 'socks': 0.5, 'boots': 0.8}, None),
                            ('far', {'eyes': 0.01, 'hair': 0.06, 'lash': 0.5, 'stubble': 0.25, 'beard': 0.3, 'shirt': 0.1, 'trim': 0.35, 'shorts': 0.12, 'socks': 0.15, 'boots': 0.3}, 0.28)):
    made_ = [('skin', plain_skin if face is None else thinner(plain_skin, face))] + [(k, thinner(beard_far if k == 'beard' and face else o, 1 if k == 'beard' else ratios[k])) for k, o in kinds]
    export(made_, level)
    for _, o in made_:
        if o != plain_skin: bpy.data.objects.remove(o)
bpy.data.objects.remove(plain_skin)

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'player.blend'))

# ---------------- preview pictures ----------------
if RENDER and MATE:
    RENDER = False; PORTRAIT = True
else: PORTRAIT = False
if RENDER or PORTRAIT:
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.cycles.transparent_max_bounces = 24; scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 700, 900
    world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
    bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.6, 0.6, 0.6, 1); bg.inputs['Strength'].default_value = 0.55
    def light_(kind, loc, energy, colour, size=1.0):
        l = bpy.data.lights.new('l', kind); l.energy = energy; l.color = colour
        if kind == 'AREA': l.size = size
        o = bpy.data.objects.new('l', l); scene.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
    light_('AREA', (-2.0, -1.8, 2.5), 125, (1, 0.92, 0.82), 0.9); light_('AREA', (1.0, -2.6, 1.5), 22, (0.98, 0.96, 0.94), 2); light_('AREA', (1.4, 1.4, 2.4), 55, (1, 0.93, 0.86), 0.8)
    cam = bpy.data.cameras.new('c'); c = bpy.data.objects.new('c', cam); scene.collection.objects.link(c); scene.camera = c
    def shot(name, loc, look, lens, w=700, h=900):
        scene.render.resolution_x, scene.render.resolution_y = w, h
        c.location = loc; cam.lens = lens
        c.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True)
    shot('render_face', (0.28, eye_mid.y - 0.85, eye_mid.z + 0.02), (0, eye_mid.y + 0.05, eye_mid.z - 0.035), 85, 700, 800)
if RENDER:
    shot('render_body', (1.2, -4.0, 1.25), (0, 0, 0.9), 70)
    shot('render_front', (0, -4.2, 1.0), (0, 0, 0.9), 70, 700, 900)
    shot('render_profile', (4.2, 0, 1.0), (0, 0, 0.9), 70, 500, 900)
    shot('render_back', (-0.5, eye_mid.y + 1.25, eye_mid.z + 0.08), (0, eye_mid.y + 0.05, eye_mid.z - 0.12), 70, 700, 800)
    shot('render_side', (1.3, eye_mid.y + 0.02, eye_mid.z), (0, eye_mid.y + 0.04, eye_mid.z - 0.1), 85, 700, 800)
    shot('render_boots', (0.55, -1.0, 0.45), (0, 0, 0.12), 70, 800, 600)
