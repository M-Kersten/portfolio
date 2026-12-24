# What the toy globe (build_globe.py) needs and the site's own models don't. On
# the site a model is bare shape: my shaders give it its colour, its light and
# its movement. On somebody's kitchen table there's none of that. A phone's own
# viewer opens the file, so everything has to be in it: the colours, the soft
# shade in the corners, the moves, and all of it twice, because an iPhone wants
# a .usdz and an Android phone a .glb.
#
# The colours all come from one small picture, 32 colours wide: across is which
# colour, down is how much shade it's in. Every corner of the model points into
# it, so the whole city is one material and a phone draws it in a few goes. The
# creatures keep the colours they were painted in (build_creatures.py); those go
# in a second picture, a two by two patch for each of their triangles.
#
# Units are the toy's own (the globe's radius is 10.5), +Y is up, and a node's
# move is a function: the time in seconds in, its place in its parent out.
import json
import math
import os
import struct

import modelkit as K  # noqa: E402  (imports bpy first)
import bpy  # noqa: E402
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
TAU = math.pi * 2


def lin(h):
    """A '#rrggbb' as linear light, 0 to 1."""
    c = [int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return np.array([x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c])


def srgb(a):
    a = np.clip(np.asarray(a, float), 0, 1)
    return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)


# ---------------------------------------------------------------- the colours

# Each colour, and what it turns to in a corner the light doesn't reach. Not a
# grey: a deeper version of itself, the way plastic does it.
COLOURS = {
    'cyan': ('#2fd3e2', '#0a6f92'),  # the city's ground
    'mint': ('#a6eedd', '#3f9fa0'),  # its parks
    'water': ('#d6f6fb', '#6fb7cf'),
    'road': ('#1d3f5a', '#0c2036'),
    'white': ('#f7f8fc', '#93a5c4'),
    'pale': ('#d5e0ef', '#7489ad'),
    'steel': ('#9fb3cd', '#50668c'),
    'teal': ('#157f9c', '#0a3f5c'),
    'navy': ('#22344f', '#0f1a2e'),
    'window': ('#8df1f7', '#48c4d8'),
    'coral': ('#ff9068', '#c0452f'),  # the room's walls
    'peach': ('#ffb596', '#dd7050'),
    'rose': ('#ffd9c7', '#e79a80'),
    'brick': ('#e2603c', '#94301f'),
    'lamp': ('#fff0c9', '#ffc98d'),
    'lime': ('#9fe94f', '#4c9a26'),  # the chip's board
    'leaf': ('#c9fb8f', '#7cc944'),
    'moss': ('#5fae2f', '#2f6a1c'),
    'heart': ('#ff4f57', '#b3182f'),
    'gold': ('#ffcf4a', '#c98712'),
    'fire': ('#ffb03a', '#ff7a2a'),
    'spark': ('#fff3c4', '#ffd76a'),
    'smoke': ('#ffffff', '#c3d0e2'),
}
ORDER = list(COLOURS)
STEP, TALL = 8, 64  # a colour's column in pixels, and how finely its shade runs

# How a surface takes the light: its roughness, and how much it glows by itself.
LOOKS = {'matte': (.62, 0.0), 'gloss': (.16, 0.0), 'glow': (.5, .55), 'vinyl': (.42, 0.0)}


def palette(path):
    im = np.zeros((TALL, 32 * STEP, 3))
    for i, name in enumerate(ORDER):
        lit, dim = (lin(c) for c in COLOURS[name])
        for y in range(TALL):
            k = y / (TALL - 1)  # the top row is in full light
            im[y, i * STEP:(i + 1) * STEP] = lit * (1 - k) + dim * k
    Image.fromarray((srgb(im) * 255 + .5).astype(np.uint8)).save(path, optimize=True)


def flat(obs):
    """Parts come one at a time, in lists, and in lists of lists: all of them, in a row."""
    return [q for o in obs for q in flat(o)] if isinstance(obs, (list, tuple)) else [obs]


def paint(obs, colour, look='matte'):
    """Give a part (or a few) its colour and its look."""
    for o in flat(obs):
        o['colour'], o['look'] = colour, look
    return obs


# ---------------------------------------------------------------- the parts

_glb = {}


def raw(file, name, tris=None):
    """One named piece of a model of the site's, from out/<file>-raw.glb (run
    its build script first), thinned to about `tris` triangles."""
    if file not in _glb:
        b = open(os.path.join(OUT, f'{file}-raw.glb'), 'rb').read()
        n = struct.unpack('<I', b[12:16])[0]
        _glb[file] = (json.loads(b[20:20 + n]), b[28 + n:])
    j, buf = _glb[file]
    kind = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}

    def acc(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t = kind[a['componentType']]
        k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        step = v.get('byteStride') or np.dtype(t).itemsize * k
        return np.ndarray((a['count'], k), t, buf, v.get('byteOffset', 0) + a.get('byteOffset', 0), (step, np.dtype(t).itemsize)).copy(), a

    nd = next(n for n in j['nodes'] if n.get('name') == name)
    at = Matrix.LocRotScale(Vector(nd.get('translation', (0, 0, 0))), Quaternion([nd.get('rotation', (0, 0, 0, 1))[q] for q in (3, 0, 1, 2)]), Vector(nd.get('scale', (1, 1, 1))))
    p = j['meshes'][nd['mesh']]['primitives'][0]
    v = acc(p['attributes']['POSITION'])[0]
    f = acc(p['indices'])[0].reshape(-1, 3)
    tint = p['attributes'].get('COLOR_0')
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], f.tolist())
    if tint is not None:
        c, a = acc(tint)
        c = c.astype(float) / (1 if a['componentType'] == 5126 else np.iinfo(kind[a['componentType']]).max)
        if c.shape[1] == 3:
            c = np.concatenate([c, np.ones((len(c), 1))], 1)
        me.color_attributes.new('Own', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    K.scene().collection.objects.link(ob)
    # the exporter split it at every hard edge: weld it, so thinning keeps it whole
    if tint is None:
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(me)
        bm.free()
    if tris and len(f) > tris:
        ob.modifiers.new('thin', 'DECIMATE').ratio = tris / len(f)
        K.bake(ob)
    ob.data.transform(at)
    return K.finish(ob, 38)


def moved(obs, m):
    """The parts, moved (their shape itself, not just where they stand)."""
    obs = flat(obs)
    for o in obs:
        K.bake(o)
        o.data.transform(m)
        if m.determinant() < 0:
            o.data.flip_normals()
        o.data.update()
    return obs


class Node:
    """A thing that moves as one: its parts in its own space, and its place in
    its parent, still (`at`) or as a function of the time (`move`)."""
    all = []

    def __init__(self, name, parent=None, at=None, move=None):
        self.name, self.parent, self.at, self.move = name, parent, at or Matrix(), move
        self.parts, self.prims = [], {}
        Node.all.append(self)

    def add(self, *things):
        self.parts += flat(things)
        return self

    def local(self, t):
        return self.move(t) if self.move else self.at

    def world(self, t):
        return (self.parent.world(t) if self.parent else Matrix()) @ self.local(t)


# ---------------------------------------------------------------- weight


def lighten(nodes, ratio, small=60):
    """Take a share of the triangles out, for a phone. Only out of the bigger
    round shapes: a window or a box has none to spare, and a floor or a wall
    keeps its corners, because that's where its shade is. (Before shade().)"""
    for o in {q for n in nodes for q in n.parts}:
        K.bake(o)
        f = len(o.data.polygons)
        o.data.calc_loop_triangles()
        if len(o.data.loop_triangles) < small or o['look'] == 'glow' or f < small // 2 or max(o.dimensions) > 6 or 'hill' in o.name:
            continue
        o.modifiers.new('light', 'DECIMATE').ratio = ratio
        K.bake(o)
        K.finish(o, 40)


# ---------------------------------------------------------------- shade


def _join(node, t):
    """A node's parts as one mesh, in the world, each face knowing its colour."""
    sc = K.scene()
    keys, obs = [], []
    for o in node.parts:
        K.bake(o)
        if 'smooth' not in o:
            K.finish(o, 40)
        own = 'Own' in o.data.color_attributes
        key = ('own' if own else o['colour'], o['look'])
        if key not in keys:
            keys.append(key)
        o.data.materials.clear()
        o.data.materials.append(slot(keys.index(key)))
        for p in o.data.polygons:
            p.material_index = 0
        obs.append(o)
    # joining keeps each part's own slot, so afterwards a face's slot name is its colour
    for o in sc.objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = node.name
    node.keys = [keys[int(m.name.split('_')[1])] for m in ob.data.materials]
    ob.matrix_world = node.world(t)
    node.parts, node.ob = [ob], ob
    return ob


def slot(i):
    name = f'slot_{i}'
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
    return m


def shade(groups, t, reach=6.0, samples=48):
    """Bake how much of the sky each corner sees, for every node, with only its
    own group round it (a petal shouldn't be dark because its neighbour is near:
    a moment later it isn't). `t` is when: the toy open, everything out."""
    sc = K.scene()
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    w = sc.world or bpy.data.worlds.new('w')
    sc.world = w
    w.light_settings.distance = reach
    for g in groups:
        for n in g:
            if n.parts:
                _join(n, t)
    every = [n.ob for g in groups for n in g if n.parts]
    for g in groups:
        mine = [n.ob for n in g if n.parts]
        for o in every:
            o.hide_render = o not in mine
        for o in mine:
            a = o.data.color_attributes.new('Shade', 'FLOAT_COLOR', 'CORNER')
            o.data.color_attributes.active_color = a
            for q in every:
                q.select_set(q is o)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o in every:
        o.hide_render = False


# ---------------------------------------------------------------- the pictures' corners


def gather(nodes, tex):
    """Every node's triangles, sorted by look, each corner with its place, its
    way out and its spot in a picture. Writes the creatures' picture to `tex`."""
    owned = []
    for n in nodes:
        if not n.parts:
            continue
        me = n.ob.data
        me.calc_loop_triangles()
        L = len(me.loops)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        vi = np.empty(L, np.int32)
        me.loops.foreach_get('vertex_index', vi)
        no = np.empty(L * 3, np.float32)
        me.corner_normals.foreach_get('vector', no)
        no = no.reshape(-1, 3)
        T = len(me.loop_triangles)
        tl = np.empty(T * 3, np.int32)
        me.loop_triangles.foreach_get('loops', tl)
        tl = tl.reshape(-1, 3)
        tm = np.empty(T, np.int32)
        me.loop_triangles.foreach_get('material_index', tm)
        ao = np.empty(L * 4, np.float32)
        me.color_attributes['Shade'].data.foreach_get('color', ao)
        ao = ao.reshape(-1, 4)[:, 0]
        # one shade for all the corners that meet in a point and face the same way
        key = np.concatenate([vi[:, None], np.round(no * 8).astype(np.int32)], 1)
        _, inv = np.unique(key, axis=0, return_inverse=True)
        inv = inv.ravel()
        ao = (np.bincount(inv, ao) / np.bincount(inv))[inv]
        ao = np.clip((ao - .12) / .80, 0, 1) ** .8  # the open sky is white, a deep corner isn't black
        # nothing with no size: a sliver has no way out, and a phone can choke on it
        p = co[vi[tl]]
        big = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) > 1e-7
        tl, tm = tl[big], tm[big]
        own = me.color_attributes.get('Own')
        if own:
            c = np.empty(len(me.vertices) * 4, np.float32)
            own.data.foreach_get('color', c)
            c = c.reshape(-1, 4)[:, :3]
        for m, (colour, look) in enumerate(n.keys):
            t = tl[tm == m]
            if not len(t):
                continue
            if colour == 'own':
                tint = c[vi[t]] * (.42 + .58 * ao[t])[..., None]
                owned.append((n, look, co[vi[t]], no[t], tint))
                continue
            u = np.full(len(t) * 3, (ORDER.index(colour) + .5) * STEP / (32 * STEP), np.float32)
            v = (.5 + (TALL - 1) * ao[t].ravel()) / TALL
            _put(n, look, co[vi[t]].reshape(-1, 3), no[t].reshape(-1, 3), np.stack([u, v], 1))
    # the creatures: a patch of two by two for each triangle, patches of like
    # colour side by side, so seen from afar they run into their own kind
    patches = np.concatenate([np.round(srgb(o[4]) * 255).reshape(len(o[4]), -1) for o in owned]).astype(np.uint8)
    uniq, where = np.unique(patches, axis=0, return_inverse=True)
    where = where.ravel()
    lum = uniq.reshape(-1, 3, 3).mean(1)
    hue = np.lexsort((lum @ [.3, .59, .11], np.round(lum[:, 2] / 40), np.round(lum[:, 0] / 40)))
    spot = np.empty(len(uniq), int)
    spot[hue] = np.arange(len(uniq))
    side = 1 << math.ceil(math.log2(math.sqrt(len(uniq)) * 2))
    cells = side // 2
    im = np.zeros((side, side, 3))
    P = uniq.reshape(-1, 3, 3).astype(float)
    cx, cy = spot % cells, spot // cells
    im[cy * 2, cx * 2] = P[:, 0]
    im[cy * 2, cx * 2 + 1] = P[:, 1]
    im[cy * 2 + 1, cx * 2] = P[:, 2]
    im[cy * 2 + 1, cx * 2 + 1] = np.clip(P[:, 1] + P[:, 2] - P[:, 0], 0, 255)
    Image.fromarray(im.astype(np.uint8)).save(tex, optimize=True)
    at = 0
    for n, look, p, no, tint in owned:
        s = spot[where[at:at + len(p)]]
        at += len(p)
        x, y = (s % cells) * 2 + .5, (s // cells) * 2 + .5
        uv = np.stack([np.stack([x, y], 1), np.stack([x + 1, y], 1), np.stack([x, y + 1], 1)], 1) / side
        uv[..., 1] = 1 - uv[..., 1]
        _put(n, 'vinyl', p.reshape(-1, 3), no.reshape(-1, 3), uv.reshape(-1, 2).astype(np.float32))
    print(f'  creatures: {len(uniq)} patches in a {side} x {side} picture')


def _put(n, look, p, no, uv):
    """Corners into shared points: the same place, way and spot is one point."""
    if look in n.prims:
        q = n.prims[look]
        p = np.concatenate([q['p'][q['i']], p])
        no = np.concatenate([q['n'][q['i']], no])
        uv = np.concatenate([q['uv'][q['i']], uv])
    key = np.concatenate([np.round(p, 4), np.round(no, 2), np.round(uv, 4)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    n.prims[look] = dict(p=p[first].astype(np.float32), n=no[first].astype(np.float32), uv=uv[first].astype(np.float32), i=inv.ravel().astype(np.uint32))


# ---------------------------------------------------------------- moves


LEAST = .02  # what's waiting its turn is this small, and never nothing: a phone's viewer can't place that


def rest(node, t):
    """Where a node is at a time, as place, turn and size."""
    p, r, s = node.local(t).decompose()
    return p, r, Vector([max(q, LEAST) for q in s])


def track(node, length, fps=24):
    """A node's move as keys of place, turn and size: only the ones that matter
    (what a straight run between its neighbours would give anyway is left out)."""
    if not node.move:
        return None
    ts = np.arange(round(length * fps) + 1) / fps
    T, R, S = [], [], []
    for t in ts:
        t_, r, s = node.move(float(t)).decompose()
        if R and r.dot(R[-1]) < 0:
            r.negate()
        T.append(tuple(t_)), R.append(r), S.append(tuple(max(q, LEAST) for q in s))
    r4 = np.array([(q.w, q.x, q.y, q.z) for q in R])

    def keep(a, eps, turn=False, gap=fps):
        """The keys to keep: go as far as a straight run stays within eps."""
        out, i, n = [0], 0, len(a)
        while i < n - 1:
            j, best = i + 1, i + 1
            while j < n and j - i <= gap:
                k = np.linspace(0, 1, j - i + 1)[:, None]
                line = a[i] * (1 - k) + a[j] * k
                if turn:
                    line /= np.linalg.norm(line, axis=1, keepdims=True)
                    off = 2 * np.arccos(np.clip(np.abs((line * a[i:j + 1]).sum(1)), 0, 1)).max()
                else:
                    off = np.abs(line - a[i:j + 1]).max()
                if off > eps:
                    break
                best, j = j, j + 1
            out.append(best)
            i = best
        return out

    res = {}
    for name, a, eps, turn in (('t', np.array(T), .012, False), ('r', r4, .008, True), ('s', np.array(S), .004, False)):
        k = keep(a, eps, turn)
        if np.abs(a - a[0]).max() < 1e-5:
            k = [0]
        res[name] = (ts[k], a[k])
    return res


# ---------------------------------------------------------------- the two files


def glb(path, nodes, tracks, scale, base, pets, when=0):
    """For Android: one plain .glb, nothing squeezed (its viewer can't unpack)."""
    blob, views, accs = bytearray(), [], []

    def view(b, target=None):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': target} if target else {})})
        blob.extend(b)
        return len(views) - 1

    def acc(a, kind, target=None, minmax=False):
        a = np.ascontiguousarray(a)
        d = {'bufferView': view(a.tobytes(), target), 'componentType': {np.dtype('f4'): 5126, np.dtype('u4'): 5125, np.dtype('u2'): 5123}[a.dtype], 'count': len(a), 'type': kind}
        if minmax:
            d['min'], d['max'] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
        accs.append(d)
        return len(accs) - 1

    looks = list(LOOKS)
    mats = []
    for k in looks:
        rough, glow = LOOKS[k]
        m = {'name': k, 'pbrMetallicRoughness': {'baseColorTexture': {'index': int(k == 'vinyl')}, 'metallicFactor': 0, 'roughnessFactor': rough}}
        if glow:
            m['emissiveTexture'], m['emissiveFactor'] = {'index': 0}, [glow] * 3
        mats.append(m)
    out, meshes, chans, samps = [], [], [], []
    ids = {n: i + 1 for i, n in enumerate(nodes)}
    for n in nodes:
        d = {'name': n.name}
        t, r, s = rest(n, when)
        d['translation'], d['rotation'], d['scale'] = list(t), [r.x, r.y, r.z, r.w], list(s)
        if n.prims:
            prims = []
            for look, q in n.prims.items():
                i = q['i'].astype(np.uint16 if len(q['p']) < 65535 else np.uint32)
                uv = q['uv'].copy()
                uv[:, 1] = 1 - uv[:, 1]
                prims.append({'attributes': {'POSITION': acc(q['p'], 'VEC3', 34962, True), 'NORMAL': acc(q['n'], 'VEC3', 34962), 'TEXCOORD_0': acc(uv, 'VEC2', 34962)}, 'indices': acc(i, 'SCALAR', 34963), 'material': looks.index(look)})
            meshes.append({'name': n.name, 'primitives': prims})
            d['mesh'] = len(meshes) - 1
        kids = [ids[c] for c in nodes if c.parent is n]
        if kids:
            d['children'] = kids
        out.append(d)
        if n in tracks:
            for key, what in (('t', 'translation'), ('r', 'rotation'), ('s', 'scale')):
                ts, a = tracks[n][key]
                if len(ts) < 2:
                    continue
                a = a[:, [1, 2, 3, 0]] if key == 'r' else a
                samps.append({'input': acc(ts.astype(np.float32), 'SCALAR', None, True), 'output': acc(a.astype(np.float32), 'VEC4' if key == 'r' else 'VEC3'), 'interpolation': 'LINEAR'})
                chans.append({'sampler': len(samps) - 1, 'target': {'node': ids[n], 'path': what}})
    images = [{'bufferView': view(open(p, 'rb').read()), 'mimeType': 'image/png'} for p in (base, pets)]
    root = {'name': 'Globe', 'scale': [scale] * 3, 'children': [ids[n] for n in nodes if not n.parent]}
    j = {'asset': {'version': '2.0', 'generator': 'scripts/models/build_globe.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [root] + out, 'meshes': meshes, 'materials': mats,
         'textures': [{'source': 0, 'sampler': 0}, {'source': 1, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'images': images,
         **({'animations': [{'name': 'open', 'channels': chans, 'samplers': samps}]} if chans else {}), 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    while len(blob) % 4:
        blob.append(0)
    j['buffers'][0]['byteLength'] = len(blob)
    s = json.dumps(j, separators=(',', ':')).encode()
    s += b' ' * (-len(s) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(s) + len(blob)) + struct.pack('<I4s', len(s), b'JSON') + s + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    return os.path.getsize(path)


def usdz(path, nodes, tracks, scale, base, pets, length, fps=24, when=0):
    """For the iPhone: the same thing as a .usdz, the way Apple's viewer reads it."""
    import shutil
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, UsdUtils, Vt
    work = os.path.join(OUT, 'usd')
    shutil.rmtree(work, ignore_errors=True)
    os.makedirs(work)
    shutil.copy(base, os.path.join(work, 'colours.png'))
    shutil.copy(pets, os.path.join(work, 'creatures.png'))
    st = Usd.Stage.CreateNew(os.path.join(work, 'globe.usdc'))
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    if tracks:
        st.SetStartTimeCode(0), st.SetEndTimeCode(length * fps)
        st.SetTimeCodesPerSecond(fps), st.SetFramesPerSecond(fps)
    root = UsdGeom.Xform.Define(st, '/Globe')
    st.SetDefaultPrim(root.GetPrim())
    Usd.ModelAPI(root.GetPrim()).SetKind('component')
    root.AddScaleOp().Set(Gf.Vec3f(scale, scale, scale))
    F, N = Sdf.ValueTypeNames, {}
    mats = {}
    for look, (rough, glow) in LOOKS.items():
        m = UsdShade.Material.Define(st, f'/Globe/Materials/{look}')
        s = UsdShade.Shader.Define(st, m.GetPath().AppendChild('surface'))
        s.CreateIdAttr('UsdPreviewSurface')
        s.CreateInput('roughness', F.Float).Set(rough)
        s.CreateInput('metallic', F.Float).Set(0.0)
        r = UsdShade.Shader.Define(st, m.GetPath().AppendChild('uv'))
        r.CreateIdAttr('UsdPrimvarReader_float2')
        r.CreateInput('varname', F.String).Set('st')
        x = UsdShade.Shader.Define(st, m.GetPath().AppendChild('colour'))
        x.CreateIdAttr('UsdUVTexture')
        x.CreateInput('file', F.Asset).Set('./creatures.png' if look == 'vinyl' else './colours.png')
        x.CreateInput('st', F.Float2).ConnectToSource(r.CreateOutput('result', F.Float2))
        x.CreateInput('sourceColorSpace', F.Token).Set('sRGB')
        x.CreateInput('wrapS', F.Token).Set('clamp'), x.CreateInput('wrapT', F.Token).Set('clamp')
        rgb = x.CreateOutput('rgb', F.Float3)
        s.CreateInput('diffuseColor', F.Color3f).ConnectToSource(rgb)
        if glow:
            y = UsdShade.Shader.Define(st, m.GetPath().AppendChild('glow'))
            y.CreateIdAttr('UsdUVTexture')
            y.CreateInput('file', F.Asset).Set('./colours.png')
            y.CreateInput('st', F.Float2).ConnectToSource(r.GetOutput('result'))
            y.CreateInput('sourceColorSpace', F.Token).Set('sRGB')
            y.CreateInput('wrapS', F.Token).Set('clamp'), y.CreateInput('wrapT', F.Token).Set('clamp')
            y.CreateInput('scale', F.Float4).Set(Gf.Vec4f(glow, glow, glow, 1))
            s.CreateInput('emissiveColor', F.Color3f).ConnectToSource(y.CreateOutput('rgb', F.Float3))
        m.CreateSurfaceOutput().ConnectToSource(s.CreateOutput('surface', F.Token))
        mats[look] = m
    for n in nodes:
        N[n] = (N[n.parent] if n.parent else '/Globe') + '/' + n.name
        x = UsdGeom.Xform.Define(st, N[n])
        t, r, s = rest(n, when)
        ops = (x.AddTranslateOp(), x.AddOrientOp(), x.AddScaleOp())
        make = (lambda a: Gf.Vec3d(*map(float, a)), lambda a: Gf.Quatf(*map(float, a)), lambda a: Gf.Vec3f(*map(float, a)))
        still = (tuple(t), (r.w, r.x, r.y, r.z), tuple(s))
        for i, key in enumerate('trs'):
            ts, a = tracks[n][key] if n in tracks else ([0], None)
            # (its place at rest too, moving or not: the viewer measures it up from that)
            ops[i].Set(make[i](still[i] if a is None else a[0]))
            if len(ts) > 1:
                for q, v in zip(ts, a):
                    ops[i].Set(make[i](v), round(float(q) * fps))
        for look, q in n.prims.items():
            m = UsdGeom.Mesh.Define(st, f'{N[n]}/{look}')
            m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(q['p']))
            m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(q['i']) // 3, 3, np.int32)))
            m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(q['i'].astype(np.int32)))
            m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(q['n']))
            m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
            m.CreateSubdivisionSchemeAttr('none')
            m.CreateDoubleSidedAttr(False)
            m.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, q['p'].min(0))), Gf.Vec3f(*map(float, q['p'].max(0)))]))
            UsdGeom.PrimvarsAPI(m).CreatePrimvar('st', F.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(q['uv']))
            UsdShade.MaterialBindingAPI.Apply(m.GetPrim()).Bind(mats[look])
    st.GetRootLayer().Save()
    if os.path.exists(path):
        os.remove(path)
    here = os.getcwd()
    os.chdir(work)  # the pictures' names in the file are read from here
    try:
        ok = UsdUtils.CreateNewARKitUsdzPackage('globe.usdc', path)
    finally:
        os.chdir(here)
    if not ok:
        raise RuntimeError('the .usdz could not be packed')
    return os.path.getsize(path)
