"""Builds one Small Poles player in Blender from MakeHuman's CC0 base mesh and shape targets.
  python player.py <makehuman repo> <out dir> [--render]
Needs the `bpy` package. Writes player.blend, the game's two levels of detail (near.bin, far.bin and
their .json), skin, normal and roughness maps and, with --render, Cycles preview pictures."""
import sys, os, json, math, struct
import numpy as np
import bpy, bmesh
from mathutils import Vector, noise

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
SHAPE = [('macrodetails/african-male-young', 1), ('macrodetails/universal-male-young-maxmuscle-averageweight', 0.55)]
def lr(n, a): return [(n.replace('?', 'l'), a), (n.replace('?', 'r'), a)]
# An original face, no real person: calm and friendly at rest, a round skull, a small mouth.
FACE = [('head/head-oval', 0.55), ('head/head-round', 0.35), ('head/head-scale-vert-decr', 0.55), ('head/head-back-scale-depth-incr', 0.6),
        ('forehead/forehead-scale-vert-decr', 0.45), ('chin/chin-width-incr', 0.15),
        ('nose/nose-scale-horiz-incr', 0.55), ('nose/nose-point-up', 0.35), ('nose/nose-flaring-incr', 0.3),
        ('mouth/mouth-scale-depth-decr', 0.3), ('mouth/mouth-trans-backward', 0.55), ('mouth/mouth-upperlip-volume-decr', 0.7), ('mouth/mouth-scale-vert-decr', 0.2),
        ('mouth/mouth-lowerlip-volume-decr', 0.65), ('mouth/mouth-angles-up', 1.1), ('mouth/mouth-scale-horiz-incr', 0.5),
        ('eyebrows/eyebrows-trans-up', 0.75), ('eyebrows/eyebrows-angle-up', 0.15),
        *lr('eyes/?-eye-height2-incr', 0.55), *lr('eyes/?-eye-height1-incr', 0.3), *lr('cheek/?-cheek-bones-incr', 0.3)]
pos = verts.copy()
for name, a in SHAPE + [f for f in FACE if os.path.exists(os.path.join(data, 'targets', f[0] + '.target'))]: morph(pos, name, a)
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
    cut(shirt, a.lerp(b, 0.56), b - a, near=a.lerp(b, 0.7), radius=0.2)
cut(shirt, collar_co, collar_no, near=Vector((0, neck_base.y, neck_base.z + 0.03)), radius=0.15)
cut(shirt, (0, 0, waist - 0.075), (0, 0, -1))
islands_keep_largest(shirt)
apply_mod(shirt, 'SUBSURF', levels=1)
smooth_cloth(shirt, 22, lambda p: (0.012 + 0.012 * step(waist + 0.26, waist - 0.05, p.z)) * (1 - 0.72 * step(0.13, 0.075, math.hypot(p.x, p.y - neck_base.y)) * step(neck_base.z - 0.12, neck_base.z - 0.05, p.z)))
def shirt_folds(p):
    side = abs(p.x)
    low = step(waist + 0.2, waist + 0.02, p.z)                         # cloth gathering above the hem
    arm_fold = math.exp(-((side - 0.17) / 0.05) ** 2 - ((p.z - (neck_base.z - 0.13)) / 0.09) ** 2)
    n = noise.noise(Vector((p.x * 14, p.y * 14, p.z * 38)))
    m = noise.noise(Vector((p.x * 26 + p.z * 30, p.y * 20, p.z * 20 - p.x * 26)))
    return low * n * 0.012 + arm_fold * m * 0.012 + noise.noise(p * 13) * 0.0035
displace(shirt, shirt_folds)
up = Vector((0, 0, 1))
band(shirt, lambda c: c.z > neck_base.z - 0.09 and abs(c.x) < 0.12, 0.016, 0.002, lambda c: Vector((0, 0, 0.55)) + (Vector((0, neck_base.y, c.z)) - c).normalized() * 0.7, mat=1)
# the seam where the white sleeve meets the body of the shirt
for s_ in 'LR':
    a, b = arm[s_]
    bm = bmesh.new(); bm.from_mesh(shirt.data)
    mid = a.lerp(b, 0.22)
    fs = [f for f in bm.faces if (f.calc_center_median() - mid).length < 0.19 and (f.calc_center_median().x > 0) == (mid.x > 0)]
    bmesh.ops.bisect_plane(bm, geom=list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs, plane_co=mid, plane_no=(b - a).normalized(), dist=0.0004)
    bm.to_mesh(shirt.data); bm.free()

# ---- shorts ----
shorts, _ = make('shorts', of({0, 1, 11, 14, 12, 15}), pos, uvs=False)
cut(shorts, (0, 0, waist - 0.03), (0, 0, 1))
for s in 'LR':
    a, b = thigh[s]
    cut(shorts, a.lerp(b, 0.8), b - a, near=a.lerp(b, 1.0), radius=0.17)
islands_keep_largest(shorts)
apply_mod(shorts, 'SUBSURF', levels=1)
smooth_cloth(shorts, 12, lambda p: 0.008 + 0.012 * step(waist - 0.12, thigh['L'][1].z + 0.1, p.z))
displace(shorts, lambda p: noise.noise(Vector((p.x * 30, p.y * 18, p.z * 14))) * 0.005 * step(waist - 0.03, waist - 0.2, p.z))
band(shorts, lambda c: c.z < waist - 0.1, 0.012, 0.001, lambda c: -up)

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
for v in bm.verts:
    if v.co.z < 0.014: v.co.z = 0.0
bm.to_mesh(boots.data); bm.free()
apply_mod(boots, 'DECIMATE', ratio=0.3)
bm = bmesh.new(); bm.from_mesh(boots.data)
bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), plane_co=(0, 0, 0.016), plane_no=(0, 0, 1), dist=0.0004)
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
        if all(b == bi for b in bones): return along(c, arm[s]) < 0.45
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
    x, y, z = abs(p.x), p.z - eye_mid.z, -(p.y - eye_mid.y)   # sideways, up, forward from the eyes
    hairline = 0.066 + 0.01 * step(0.018, 0.05, x) - 0.012 * step(0.052, 0.066, x)
    # the edge falls from the forehead, past the temple, over the ear and down to the nape
    edge = np.interp(z, [-0.2, -0.15, -0.128, -0.11, -0.065, -0.03, -0.012, 0.1], [-0.046, -0.042, -0.008, 0.034, 0.034, 0.03, hairline, hairline])
    return step(edge - 0.004, edge + 0.004, y)
def reach(files):
    m = np.zeros(len(verts))
    for f in files:
        i, d = target(f); keep = i < len(verts); l = np.linalg.norm(d, axis=1); m[i[keep]] = np.maximum(m[i[keep]], l[keep] / l.max())
    return m
ears = np.array([B(pos[i]) for i in np.nonzero(np.maximum(reach(['ears/l-ear-scale-incr']), reach(['ears/r-ear-scale-incr'])) > 0.75)[0]])
hair, _ = make('hair', [(f, t) for f, t in body if all(main[i] in (3, 4) for i in f) and sum(B(pos[i]).z for i in f) / len(f) > eye_mid.z - 0.09], pos, uvs=False)
apply_mod(hair, 'SUBSURF', levels=3)
bm = bmesh.new(); bm.from_mesh(hair.data); bm.normal_update()
w = {v: scalp_weight(v.co) for v in bm.verts}
bmesh.ops.delete(bm, geom=[f for f in bm.faces if sum(w[v] for v in f.verts) / len(f.verts) < 0.5], context='FACES')
bm.normal_update()
moves = {v: v.normal * (0.0003 + 0.0015 * step(0.5, 1.0, scalp_weight(v.co)) + max(0, noise.noise(v.co * 420)) * 0.0018) for v in bm.verts}
for v, m in moves.items(): v.co += m
bm.to_mesh(hair.data); bm.free()
apply_mod(hair, 'DECIMATE', ratio=0.3)
for p in hair.data.polygons: p.use_smooth = True

# ---------------- skin textures, painted from where each texel is on the body ----------------
SIZE = 1024
def raster(ob):
    me = ob.data; me.calc_loop_triangles()
    uv = me.uv_layers.active.data
    where = np.zeros((SIZE, SIZE, 3)); hit = np.zeros((SIZE, SIZE), bool)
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
        where[yi + lo[1], xi + lo[0]] = pts[yi, xi]; hit[yi + lo[1], xi + lo[0]] = True
    return where, hit
where, hit = raster(skin)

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
lips = near(lip_pts, P, 0.006)
col = mix(col, hexc('#67392f'), lips * 0.95)
brow_line = 0.0215 + 0.0055 * np.sin(np.clip((X - 0.01) / 0.05, 0, 1) * math.pi)
brow = np.clip(1 - np.abs(Y - brow_line - 0.002) / 0.0052, 0, 1) * np.clip((X - 0.008) / 0.007, 0, 1) * np.clip((0.064 - X) / 0.014, 0, 1) * face
col = mix(col, hexc('#1c120d'), brow * (0.45 + 0.75 * vnoise(P, 900, 3)))
lid = np.maximum(near(np.array([eyes[0]]), P, 0.024), near(np.array([eyes[1]]), P, 0.024))
col = mix(col, hexc('#54342a'), np.clip(lid * 1.6, 0, 1) * 0.35)
# shadow of the cropped beard, very faint, and a darker hairline under the hair
jaw = face * np.clip((-0.062 - Y) / 0.02, 0, 1) * np.clip((Y + 0.135) / 0.02, 0, 1) * (1 - np.clip(lips * 3, 0, 1))
col = mix(col, hexc('#3a261b'), jaw * 0.08 * vnoise(P, 700, 4) * 2)
scalp = np.array([scalp_weight(Vector(p)) if p[2] > eye_mid.z - 0.1 else 0 for p in P])
col = mix(col, hexc('#1f140e'), scalp * 0.9)
rough = 0.68 + 0.1 * (vnoise(P, 300, 5) - 0.5) - 0.08 * lips - 0.08 * near(np.array([nose_tip]), P, 0.035)

def save(name, rgb, alpha=None):
    full = np.zeros((SIZE, SIZE, 4)); done = hit.copy()
    full[hit, :3] = rgb; full[..., 3] = 1
    for _ in range(8):   # bleed past the seams so no background shows along them
        for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
            take = ~done & np.roll(done, s, axis=ax)
            full[take, :3] = np.roll(full[..., :3], s, axis=ax)[take]; done |= take
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=True)
    img.pixels = full.astype(np.float32).ravel()
    img.filepath_raw = os.path.join(out, name + '.png'); img.file_format = 'PNG'; img.save()
    return img
skin_img = save('skin', col)
rough_img = save('rough', np.repeat(np.clip(rough, 0.2, 1)[:, None], 3, axis=1))

# ---- normal map, baked from a finer copy with pores, lip lines and soft creases ----
high = skin.copy(); high.data = skin.data.copy(); high.name = 'high'; scene.collection.objects.link(high)
active(high); bpy.ops.object.shape_key_remove(all=True)
apply_mod(high, 'SUBSURF', levels=2)
def pores(p):
    l = max(0, 1 - min((Vector(q) - p).length for q in lip_pts[::2]) / 0.006) if (p - nose_tip).length < 0.06 else 0
    return (noise.noise(p * 700) * 0.00016 + noise.noise(p * 260) * 0.00022) * (1 - l) + l * noise.noise(Vector((p.x * 1100, p.y * 200, p.z * 200))) * 0.0004
displace(high, pores)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 4
normal_img = bpy.data.images.new('normal', SIZE, SIZE); normal_img.colorspace_settings.name = 'Non-Color'
mat = bpy.data.materials.new('skin'); mat.use_nodes = True
skin.data.materials.clear(); skin.data.materials.append(mat)
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
def tex(img, data_=False):
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
    if data_: img.colorspace_settings.name = 'Non-Color'
    return n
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
bsdf.inputs['Specular IOR Level'].default_value = 0.3

# ---------------- plain materials for kit, hair and eyes ----------------
def lin(h): return tuple(((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in hexc(h)) + (1,)
def plain(ob, h, r, name=None):
    m = bpy.data.materials.new(name or ob.name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = r
    ob.data.materials.clear(); ob.data.materials.append(m); return m
collar_faces = [p.index for p in shirt.data.polygons if p.material_index == 1]
plain(shirt, '#1668d8', 0.85); plain(shorts, '#14213d', 0.88); plain(socks, '#14213d', 0.9); plain(boots, '#9bd01a', 0.45); plain(hair, '#100b08', 0.95)
hair.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.15
# white sleeves, as the Blue kit has, and a white collar
trim = bpy.data.materials.new('trim'); trim.use_nodes = True
tb = trim.node_tree.nodes['Principled BSDF']; tb.inputs['Base Color'].default_value = lin('#f4f4f0'); tb.inputs['Roughness'].default_value = 0.85
shirt.data.materials.append(trim)
for i in collar_faces: shirt.data.polygons[i].material_index = 1
for p in shirt.data.polygons:
    c = p.center
    for s_ in 'LR':
        a, b = arm[s_]
        if (c - a.lerp(b, 0.22)).dot(b - a) > 0 and (c.x > 0) == (a.x > 0) and (c - a - (b - a) * along(c, (a, b))).length < 0.082 and along(c, (a, b)) < 0.75: p.material_index = 1
boots.data.materials.append(bpy.data.materials['trim'])
for p in boots.data.polygons:
    if p.center.z < 0.016: p.material_index = 1
n_boot = len(boots.data.polygons)
# eyes: white, iris and pupil painted by where each point faces
vc = eyeballs.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
for v in eyeballs.data.vertices:
    e = eyes[0] if (v.co - eyes[0]).length < (v.co - eyes[1]).length else eyes[1]
    d = v.co - e
    vc.data[v.index].color = lin('#cfc6ba')
apply_mod(eyeballs, 'SUBSURF', levels=3)
vc = eyeballs.data.color_attributes['Col']
for v in eyeballs.data.vertices:
    e = eyes[0] if (v.co - eyes[0]).length < (v.co - eyes[1]).length else eyes[1]
    r = math.hypot(v.co.x - e.x, v.co.z - e.z); front = v.co.y < e.y
    vc.data[v.index].color = lin('#060403') if front and r < 0.0026 else lin('#2b170c') if front and r < 0.0064 else lin('#cfc6ba')
for p in eyeballs.data.polygons: p.use_smooth = True
em = bpy.data.materials.new('eyes'); em.use_nodes = True
a = em.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
eb = em.node_tree.nodes['Principled BSDF']; em.node_tree.links.new(a.outputs['Color'], eb.inputs['Base Color']); eb.inputs['Roughness'].default_value = 0.12
eyeballs.data.materials.clear(); eyeballs.data.materials.append(em)

# laces: short pale cords over the top of each boot
laces = []
top_of = lambda x, y: max((v.co.z for v in boots.data.vertices if abs(v.co.x - x) < 0.012 and abs(v.co.y - y) < 0.008), default=None)
for bi in (13, 16):
    mine = [v.co for v in boots.data.vertices if (v.co.x > 0) == (J[bi].x > 0)]
    cx = sum(c.x for c in mine) / len(mine); front = min(c.y for c in mine); back = max(c.y for c in mine)
    for k in range(4):
        y = front + (back - front) * (0.36 + k * 0.075)
        pts = [(cx + dx, y + (0.004 if dx < 0 else -0.004) * 1, top_of(cx + dx, y)) for dx in (-0.019, -0.007, 0.007, 0.019)]
        if any(q[2] is None for q in pts): continue
        cu = bpy.data.curves.new('lace', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0022; cu.bevel_resolution = 1; cu.resolution_u = 4
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for n, q in enumerate(pts): sp.points[n].co = (q[0], q[1], q[2] + 0.001, 1)
        o = bpy.data.objects.new('lace', cu); scene.collection.objects.link(o); active(o); bpy.ops.object.convert(target='MESH')
        o = bpy.context.view_layer.objects.active
        o.vertex_groups.new(name='foot_l' if bi == 13 else 'foot_r').add(range(len(o.data.vertices)), 1, 'REPLACE')
        laces.append(o)
if laces:
    active(boots)
    for o in laces: o.select_set(True)
    bpy.ops.object.join()
    boots.data.materials.clear(); boots.data.materials.append(bpy.data.materials['boots']); boots.data.materials.append(bpy.data.materials['trim'])
    for p in boots.data.polygons:
        p.material_index = 1 if p.center.z < 0.016 or p.index >= n_boot else 0

# ---------------- armature ----------------
arm_data = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('Armature', arm_data); scene.collection.objects.link(rig)
heads_ = [Vector((0, 0, 0)) if not src_ else B(joint(pos, src_)) for _, _, src_ in UE]
active(rig); bpy.ops.object.mode_set(mode='EDIT')
made = []
for i, (name, parent, src_) in enumerate(UE):
    b = arm_data.edit_bones.new(name); b.head = heads_[i]
    child = next((heads_[k] for k, u in enumerate(UE) if u[1] == name and (heads_[k] - heads_[i]).length > 0.01), None)
    tip = B(joint(pos, src_, 'tail')) if src_ else Vector((0, 0, 0.1))
    b.tail = child if child is not None and name not in ('pelvis', 'spine_04') and not name.startswith('hand') else tip
    if (b.tail - b.head).length < 0.005: b.tail = b.head + Vector((0, 0, 0.04))
    if parent: b.parent = made[NAMES.index(parent)]
    made.append(b)
bpy.ops.object.mode_set(mode='OBJECT')
parts = [skin, eyeballs, hair, shirt, shorts, socks, boots]
for ob in [hair, eyeballs]:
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
                entry['sleeves'] = [{'at': axes(arm[S][0].lerp(arm[S][1], 0.22)), 'along': axes((arm[S][1] - arm[S][0]).normalized())} for S in 'LR']
                entry['collar'] = [neck_base.z - 0.035, -neck_base.y]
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
kinds = [('eyes', eyeballs), ('hair', hair), ('shirt', shirt), ('shorts', shorts), ('socks', socks), ('boots', boots)]
for level, ratios, face in (('near', {'eyes': 0.08, 'hair': 0.22, 'shirt': 0.35, 'shorts': 0.3, 'socks': 0.5, 'boots': 0.5}, None),
                            ('far', {'eyes': 0.02, 'hair': 0.06, 'shirt': 0.1, 'shorts': 0.1, 'socks': 0.15, 'boots': 0.2}, 0.28)):
    made_ = [('skin', plain_skin if face is None else thinner(plain_skin, face))] + [(k, thinner(o, ratios[k])) for k, o in kinds]
    export(made_, level)
    for _, o in made_:
        if o != plain_skin: bpy.data.objects.remove(o)
bpy.data.objects.remove(plain_skin)

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'player.blend'))

# ---------------- preview pictures ----------------
if RENDER:
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 700, 900
    world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
    bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.6, 0.6, 0.6, 1); bg.inputs['Strength'].default_value = 0.75
    def light_(kind, loc, energy, colour, size=1.0):
        l = bpy.data.lights.new('l', kind); l.energy = energy; l.color = colour
        if kind == 'AREA': l.size = size
        o = bpy.data.objects.new('l', l); scene.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
    light_('AREA', (-1.6, -2.2, 2.6), 90, (1, 0.93, 0.84), 1.5); light_('AREA', (2.2, -1.0, 1.6), 35, (0.98, 0.96, 0.94), 2); light_('AREA', (0.8, 2.0, 2.4), 22, (1, 0.9, 0.8), 1)
    cam = bpy.data.cameras.new('c'); c = bpy.data.objects.new('c', cam); scene.collection.objects.link(c); scene.camera = c
    def shot(name, loc, look, lens, w=700, h=900):
        scene.render.resolution_x, scene.render.resolution_y = w, h
        c.location = loc; cam.lens = lens
        c.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True)
    shot('render_body', (1.2, -4.0, 1.25), (0, 0, 0.9), 70)
    shot('render_face', (0.28, eye_mid.y - 0.85, eye_mid.z + 0.02), (0, eye_mid.y + 0.05, eye_mid.z - 0.035), 85, 700, 800)
    shot('render_back', (-0.5, eye_mid.y + 1.25, eye_mid.z + 0.08), (0, eye_mid.y + 0.05, eye_mid.z - 0.12), 70, 700, 800)
    shot('render_side', (1.3, eye_mid.y + 0.02, eye_mid.z), (0, eye_mid.y + 0.04, eye_mid.z - 0.1), 85, 700, 800)
    shot('render_boots', (0.55, -1.0, 0.45), (0, 0, 0.12), 70, 800, 600)
