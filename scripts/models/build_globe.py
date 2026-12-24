# The toy globe: the site's three floors as a thing you can stand on your own
# table (the site's /ar page, and the button on a phone). It's a planet on a
# racing track. Outside it's the City; it opens like a flower, and each petal
# turns out to be a room; and in the middle of the rooms is the Chip, with a
# heart on it. The seven creatures of the park (build_creatures.py) live on it,
# in their own colours for once: on the site they only ever show in greys.
#
# It loops, 28 seconds: shut, then the rocket on top takes off (Jerboost rides
# it) and the lid it stood on opens; everybody jumps in, the furniture folds
# out, the heart beats and they all dance to it; then in with the chairs, shut,
# and the rocket lands on top again. Under it two cars never stop racing.
#
# Built from the same models as the site, so run the other build scripts first
# (it reads their out/*-raw.glb). See README.md.
#
# Three files come of it: globe-ar.usdz for an iPhone and globe-ar.glb for an
# Android phone, plain, because their viewers can't unpack anything; and
# globe.glb, the same thing packed (build.sh), for the site's own page.
import math
import os
import random
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import modelkit as K  # noqa: E402  (imports bpy first)
import ar_kit as A  # noqa: E402
from ar_kit import Node, flat, moved, paint, raw  # noqa: E402
import bmesh  # noqa: E402
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Quaternion, Vector  # noqa: E402

TAU = math.pi * 2
R, THICK = 10.5, 0.6  # the globe and its shell
MID = 13.2  # how high its middle is off the table
N = 6  # petals
OPEN = 104  # degrees a petal swings out
SIZE = 0.0105  # metres to a unit: the globe is as big as a football
LOOP = 28.0
BEAT = 0.7  # the heart's, and the dance's
PHONE = 0.34  # how much of its round shapes is left on a phone
OUT_AT = 10.0  # when the one that doesn't move was caught: open, everybody out

T = Matrix.Translation
rad = math.radians


def RX(a): return Matrix.Rotation(rad(a), 4, 'X')
def RY(a): return Matrix.Rotation(rad(a), 4, 'Y')
def RZ(a): return Matrix.Rotation(rad(a), 4, 'Z')
def S(x, y=None, z=None): return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


# ---------------------------------------------------------------- easing


def clamp(x): return max(0.0, min(1.0, x))
def smooth(x): x = clamp(x); return x * x * (3 - 2 * x)
def out(x): return 1 - (1 - clamp(x)) ** 3
def back(x, k=1.7): x = clamp(x) - 1; return 1 + (k + 1) * x ** 3 + k * x * x
def between(t, a, b, fade=.3): return smooth((t - a) / fade) * (1 - smooth((t - b) / fade))
def wobble(t, at, size, every=.42, calm=3.2): t -= at; return size * math.exp(-calm * t) * math.sin(TAU * t / every) if t > 0 else 0.0


def pulse(t, lag=0.0):
    """The dance: 1 on every beat, gone by the next."""
    x = ((t - lag) / BEAT) % 1
    return math.exp(-5 * x) * min(1, x * 9)


# ---------------------------------------------------------------- places


def frame(up, south):
    side = up.cross(south)
    return Matrix((side, up, south)).transposed().to_4x4()


def compass(lat, az):
    la, a = rad(lat), rad(az)
    up = Vector((math.cos(la) * math.sin(a), math.sin(la), math.cos(la) * math.cos(a)))
    return up, Vector((math.sin(la) * math.sin(a), -math.cos(la), math.sin(la) * math.cos(a)))


def outside(lat, az, turn=0, s=1, lift=0):
    """Standing on the outside of the globe, its front to the south."""
    up, south = compass(lat, az)
    return T(up * (R + lift)) @ frame(up, south) @ RY(turn) @ S(s)


def inside(lat, az, turn=0, s=1, lift=0):
    """And on the inside, its head to the middle."""
    up, south = compass(lat, az)
    return T(up * (R - THICK - lift)) @ frame(-up, south) @ RY(turn) @ S(s)


def skin(name, lat0, lat1, az0, az1, r, nu=8, nv=6, inward=False):
    """A piece of a ball's skin (a road, a lawn; inward: a floor), just off the ground."""
    bm = bmesh.new()
    g = [[bm.verts.new(compass(lat0 + (lat1 - lat0) * v / nv, az0 + (az1 - az0) * u / nu)[0] * r) for u in range(nu + 1)] for v in range(nv + 1)]
    for v in range(nv):
        for u in range(nu):
            q = (g[v][u], g[v][u + 1], g[v + 1][u + 1], g[v + 1][u])
            bm.faces.new(q[::-1] if inward else q)
    return K.mk(name, bm)


def lawn(name, lat, az, size, r=R + .05, wave=.0, seed=1, seg=36):
    """A round patch on the ball, its edge a little wavy."""
    up, south = compass(lat, az)
    side = up.cross(south)
    bm = bmesh.new()
    rings = [[bm.verts.new(up * r)]]
    for q in (.4, .75, 1):
        ring = []
        for i in range(seg):
            a = TAU * i / seg
            w = q * size * (1 + wave * (math.sin(3 * a + seed) + .6 * math.sin(5 * a + seed * 2.3)) * q)
            ring.append(bm.verts.new((up * r + side * math.cos(a) * w - south * math.sin(a) * w).normalized() * r))
        rings.append(ring)
    for i in range(seg):
        bm.faces.new((rings[0][0], rings[1][i], rings[1][(i + 1) % seg]))
        for a, b in zip(rings[1:], rings[2:]):
            bm.faces.new((a[i], b[i], b[(i + 1) % seg], a[(i + 1) % seg]))
    return K.mk(name, bm)


# ---------------------------------------------------------------- the town


def quads(name, qs):
    bm = bmesh.new()
    for q in qs:
        bm.faces.new([bm.verts.new(p) for p in q])
    return K.mk(name, bm)


def panes(w, d, ys, cols, pw, ph, off=.04, faces=(0, 1, 2, 3)):
    """Rows of windows on a building's walls: flat, just off the wall."""
    qs = []
    for f in faces:
        ww, dd = (w, d) if f % 2 == 0 else (d, w)
        c = cols if f % 2 == 0 else max(1, round(cols * dd / w))
        for y in ys:
            for i in range(c):
                x = (i + .5) / c * ww * .86 - ww * .43
                q = [(x - pw / 2, y - ph / 2, dd / 2 + off), (x + pw / 2, y - ph / 2, dd / 2 + off), (x + pw / 2, y + ph / 2, dd / 2 + off), (x - pw / 2, y + ph / 2, dd / 2 + off)]
                m = RY(90 * f)
                qs.append([m @ Vector(p) for p in q])
    return quads('panes', qs)


GABLES = {
    # half a canal house's front, from the eaves up: across (of half the width), up (of the gable's height)
    'step': [(1, 0), (1, .22), (.72, .22), (.72, .48), (.46, .48), (.46, .74), (.22, .74), (.22, 1)],
    'neck': [(1, 0), (.98, .1), (.8, .24), (.6, .34), (.46, .5), (.44, .8), (.3, .84), (.16, .97), (0, 1.04)],
    'bell': [(1, 0), (1, .08), (.9, .2), (.66, .34), (.5, .56), (.44, .74), (.3, .92), (.12, 1), (0, 1.02)],
    'point': [(1, 0), (.16, .84), (.16, 1)],
}


def canal_house(w, h, gable, wall, trim='white', d=1.9, rows=3, door='navy'):
    """An Amsterdam house: a flat front with its gable, a pitched roof behind."""
    g = w * .62
    half = [(x * w / 2, h + y * g) for x, y in GABLES[gable]]
    pts = [(-w / 2, 0), (w / 2, 0)] + half + [(-x, y) for x, y in reversed(half) if x > 1e-6]
    front = K.prism_ax('front', pts, d / 2 - .28, d / 2, 'z')
    rim = K.prism_ax('rim', [(x * 1.0, y + .16) if y > h - .01 else (x, y) for x, y in pts], d / 2 - .24, d / 2 - .04, 'z')
    body = K.prism_ax('body', [(-w * .47, 0), (w * .47, 0), (w * .47, h * .97), (0, h + g * .72), (-w * .47, h * .97)], -d / 2, d / 2 - .26, 'z')
    slope = [(-w * .54, h * .93), (0, h + g * .72), (w * .54, h * .93), (w * .54, h * .93 + .2), (0, h + g * .72 + .24), (-w * .54, h * .93 + .2)]
    roof = K.prism_ax('roof', slope, -d / 2 - .08, d / 2 - .3, 'z')
    cols = 2 if w < 1.9 else 3
    ys = [h * (.36 + .6 * i / rows) for i in range(rows)]
    ph, pw = h * .15, w * .62 / cols
    lit = panes(w, d, ys, cols, pw, ph, .06, (0, 2))
    frames = panes(w, d, ys, cols, pw + .14, ph + .14, .03, (0,))
    sides = panes(d - .5, w * .94, ys[:2], 1, pw, ph, .03, (1, 3))
    attic = quads('attic', [[(-.16, h + g * .22, d / 2 + .05), (.16, h + g * .22, d / 2 + .05), (.16, h + g * .5, d / 2 + .05), (-.16, h + g * .5, d / 2 + .05)]])
    dw = w * .26
    dr = quads('door', [[(-w * .3 - dw / 2, 0, d / 2 + .05), (-w * .3 + dw / 2, 0, d / 2 + .05), (-w * .3 + dw / 2, h * .21, d / 2 + .05), (-w * .3 - dw / 2, h * .21, d / 2 + .05)]])
    hook = K.box('hook', (.1, .1, .5), (0, h + g * .66, d / 2 + .2))
    tiles = {'white': 'teal', 'pale': 'steel', 'cyan': 'white', 'navy': 'steel', 'teal': 'pale'}[wall]
    return [paint([front, body], wall), paint([rim, frames, hook], trim), paint(roof, tiles), paint([lit, sides, attic], 'window', 'glow'), paint(dr, door if wall != 'navy' else 'cyan')]


def office(w, h, d, wall, rows, cols, top='box'):
    body = K.rbox('office', (w, h, d), .22, (0, h / 2, 0), axis='y', seg=3, bev=.07)
    foot = K.rbox('foot', (w + .24, .3, d + .24), .26, (0, .15, 0), axis='y', seg=3)
    ys = [h * .16 + (h * .8) * (i + .5) / rows for i in range(rows)]
    lit = panes(w, d, ys, cols, w * .72 / cols, h * .5 / rows)
    o = [paint(body, wall), paint(foot, 'pale' if wall != 'pale' else 'white'), paint(lit, 'window', 'glow')]
    if top == 'pad':
        o += [paint(K.cyl('pad', w * .42, .12, (0, h + .06, 0), seg=20), 'navy'), paint(A.moved(_ring(w * .3, .05), T((0, h + .13, 0))), 'white')]
    elif top == 'tank':
        o += [paint(K.cyl('tank', w * .2, .7, (-w * .12, h + .55, 0), seg=14), 'white'), paint(K.cyl('hat', w * .23, .3, (-w * .12, h + 1.02, 0), seg=14, r2=.03), 'teal')] + [paint(K.cyl('leg', .04, .3, (-w * .12 + x, h + .12, z), seg=5), 'steel') for x in (-.16, .16) for z in (-.16, .16)]
    elif top == 'garden':
        o += [paint(K.sphere('bush', .3, (x, h + .12, z), 8, 6, (1, .8, 1)), 'mint') for x, z in ((-w * .2, .1), (w * .22, -w * .15), (.05, w * .22))]
    else:
        o += [paint(K.rbox('plant', (w * .46, .42, d * .46), .08, (w * .08, h + .2, 0), axis='y', seg=2), 'steel'), paint(K.cyl('mast', .035, 1.1, (-w * .26, h + .5, -d * .2), seg=5), 'white')]
    return o


def _ring(r, t, seg=28):
    return K.lathe('ring', [(r - t, 0), (r - t, .03), (r + t, .03), (r + t, 0)], seg, closed=True)


def pine(h=2.0):
    s = h / 2
    return [paint(K.cyl('trunk', .1 * s, .5 * s, (0, .2 * s, 0), seg=6), 'steel')] + [paint(K.cyl('tier', r * s, t * s, (0, y * s, 0), seg=10, r2=q * s), 'teal') for r, q, t, y in ((.62, .2, .75, .72), (.5, .12, .7, 1.16), (.36, 0, .7, 1.6))]


def tree(h=1.8, colour='mint'):
    s = h / 1.8
    return [paint(K.cyl('trunk', .1 * s, .8 * s, (0, .4 * s, 0), seg=6), 'steel'), paint(K.sphere('crown', .58 * s, (0, 1.18 * s, 0), 9, 6, (1, 1.06, 1)), colour)]


def lamp_post():
    return [paint(K.cyl('post', .05, 1.3, (0, .65, 0), seg=6), 'navy'), paint(K.sphere('light', .17, (0, 1.38, 0), 10, 6), 'lamp', 'glow')]


def exhibit(file, names, s, thin=None):
    """A model of the site's own, its parts painted: (piece, colour, look, triangles)."""
    return flat([moved(paint(raw(file, n, tr), c, look), S(s)) for n, c, look, tr in names])


def tower(h):
    return exhibit('tower', [('tower_body', 'white', 'matte', 1300), ('tower_ribs', 'pale', 'matte', 1300), ('tower_windows', 'window', 'glow', None), ('tower_spire', 'steel', 'matte', None), ('tower_lamp', 'lamp', 'glow', None)], h)


def mill(h):
    s = h / .74
    return exhibit('mill', [('mill_body', 'white', 'matte', None), ('mill_cap', 'teal', 'matte', None), ('mill_trim', 'steel', 'matte', None), ('mill_beard', 'pale', 'matte', None), ('mill_windows', 'window', 'glow', None)], s)


def sails(r):
    o = [paint(K.cyl('hub', .34, .5, (0, 0, .1), (math.pi / 2, 0, 0), seg=14), 'steel')]
    for i in range(4):
        o += [paint(moved(K.box('stock', (.16, r, .12), (0, r / 2, 0)), RZ(90 * i)), 'steel'), paint(moved(K.box('cloth', (.72, r * .74, .08), (.36, r * .61, .02), bev=.02, seg=1), RZ(90 * i)), 'white'), paint(moved(K.box('tip', (.72, r * .1, .1), (.36, r * .93, .02)), RZ(90 * i)), 'cyan')]
    return o


def viewer(h):
    """ARCam's viewfinder, on its post (the glTF is in no build script: read it with Blender)."""
    before = set(K.scene().objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(A.HERE, '../../public/models/binoculars.gltf'))
    new = [o for o in K.scene().objects if o not in before]
    ob = next(o for o in new if o.type == 'MESH')
    m = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1))) @ ob.matrix_world  # Blender's up, back to ours
    ob.parent = None
    ob.matrix_world = Matrix()
    ob.data.transform(m)
    for o in new:
        if o is not ob:
            bpy.data.objects.remove(o)
    ys = [v.co.y for v in ob.data.vertices]
    s = h / (max(ys) - min(ys))
    ob.modifiers.new('thin', 'DECIMATE').ratio = .5
    K.bake(ob)
    return moved(paint(ob, 'pale'), S(s) @ T((0, -min(ys), 0)))


# ---------------------------------------------------------------- the rooms


def soft(name, size, pos, r=.18, rot=(0, 0, 0)):
    return K.box(name, size, pos, rot, bev=r, seg=2)


def couch():
    o = [paint([soft('seat', (5.4, .6, 2.2), (0, .85, 0)), soft('back', (5.4, 1.9, .65), (0, 1.65, -.95), .26, (-.14, 0, 0))] + [soft('arm', (.7, 1.35, 2.3), (x, 1.15, 0), .28) for x in (-2.75, 2.75)], 'white')]
    o += [paint([soft('cushion', (2.35, .45, 1.75), (x, 1.32, .16), .16) for x in (-1.22, 1.22)], 'pale')]
    o += [paint(soft('pillow', (1.1, 1.0, .4), (-1.9, 2.05, -.3), .18, (-.3, .3, .1)), 'coral')]
    return o + [paint([K.cyl('foot', .12, .5, (x, .28, z), seg=8, r2=.16) for x in (-2.5, 2.5) for z in (-.8, .8)], 'navy')]


def desk():
    o = [paint(K.rbox('top', (5.4, .26, 2.5), .25, (0, 2.5, 0), axis='y', seg=3, bev=.05), 'white'), paint([K.box('leg', (.24, 2.4, .24), (x, 1.2, z)) for x in (-2.4, 2.4) for z in (-.95, .95)], 'steel')]
    o += [paint(soft('drawers', (1.3, 1.3, 2.0), (1.6, 1.7, 0), .06), 'pale'), paint([K.box('knob', (.4, .1, .1), (1.6, y, 1.04)) for y in (1.45, 1.95)], 'coral')]
    # the monitor: big, with a game on it
    o += [paint(soft('screen', (3.5, 2.1, .2), (-.35, 4.25, -.5), .08), 'navy', 'gloss'), paint(quads('game', [[(-1.95, 3.32, -.385), (1.25, 3.32, -.385), (1.25, 5.18, -.385), (-1.95, 5.18, -.385)]]), 'coral', 'glow')]
    o += [paint(quads('sun', [[(-.85 + .5 * math.cos(a), 4.45 + .5 * math.sin(a), -.375) for a in np.linspace(0, TAU, 17)[:-1]]]), 'spark', 'glow'), paint(quads('hills', [[(-1.95, 3.32, -.375), (1.25, 3.32, -.375), (1.25, 3.75, -.375), (.5, 4.15, -.375), (-.35, 3.7, -.375), (-1.1, 4.0, -.375), (-1.95, 3.62, -.375)]]), 'brick', 'glow')]
    o += [paint([K.box('neck', (.4, .8, .16), (-.35, 2.95, -.62)), K.rbox('stand', (1.5, .1, .8), .2, (-.35, 2.68, -.5), axis='y', seg=3)], 'steel'), paint(K.rbox('keys', (1.9, .12, .65), .1, (-.45, 2.69, .55), axis='y', seg=2), 'pale')]
    o += [paint(K.cyl('mug', .2, .42, (1.05, 2.84, .7), seg=14), 'coral')]
    hs = exhibit('headset', [('hs_shell', 'white', 'matte', 700), ('hs_pods', 'pale', 'matte', 400), ('hs_face', 'navy', 'matte', 250), ('hs_strap', 'steel', 'matte', 700)], 1)
    ys = [v.co for q in hs for v in q.data.vertices]
    w = max(v.x for v in ys) - min(v.x for v in ys)
    return o + moved(hs, T((1.95, 2.64, .1)) @ RY(-28) @ S(1.35 / w) @ T((0, -min(v.y for v in ys), 0)))


def shelf():
    o = [paint([soft('side', (.26, 5.4, 1.5), (x, 2.7, 0), .04) for x in (-2.3, 2.3)] + [soft('board', (4.6, .24, 1.5), (0, y, 0), .04) for y in (.3, 1.95, 3.6, 5.28)], 'white'), paint(K.box('back', (4.6, 5.2, .1), (0, 2.75, -.7)), 'rose')]
    rnd = random.Random(7)
    tints = ('coral', 'brick', 'peach', 'navy', 'pale', 'steel', 'white', 'coral')
    for y in (.42, 2.07, 3.72):
        x = -2.1
        while x < (1.0 if y < 2 else 1.75):
            w, h = rnd.uniform(.24, .46), rnd.uniform(.95, 1.32)
            b = K.box('book', (w * .94, h, 1.0), (x + w / 2, y + h / 2, .05))
            o.append(paint(b, rnd.choice(tints)))
            x += w
    o += [paint(K.sphere('vase', .36, (1.6, .8, .1), 14, 9, (1, 1.1, 1)), 'coral')]
    return o


def table():
    o = [paint(K.rbox('top', (5.2, .3, 3.0), .8, (0, 1.6, 0), axis='y', seg=4, bev=.07), 'white'), paint([K.cyl('leg', .13, 1.5, (x, .75, z), (z * -.08, 0, x * .06), seg=8, r2=.19) for x in (-2, 2) for z in (-1, 1)], 'steel')]
    for x, z, a, c in ((-1.3, .45, 65, 'coral'), (.75, -.45, 118, 'navy')):  # the race, on the table it was made for
        o += moved(car(c, .45), T((x, 1.76, z)) @ RY(a) @ S(.62))
    o += [paint(K.box('ramp', (.95, .12, 1.0), (1.95, 1.93, .45), (0, 0, .32)), 'peach'), paint(K.cyl('cup', .2, .45, (-.1, 1.98, 1.0), seg=12), 'peach')]
    return o


def chair():
    a = [paint([soft('seat', (2.5, .7, 2.3), (0, 1.0, 0), .24), soft('back', (2.5, 2.4, .7), (0, 2.1, -.95), .3, (-.2, 0, 0))] + [soft('arm', (.55, 1.0, 2.0), (x, 1.5, .05), .22) for x in (-1.4, 1.4)], 'peach'), paint([K.cyl('foot', .1, .7, (x, .35, z), seg=8) for x in (-1, 1) for z in (-.8, .8)], 'navy'), paint(soft('pillow', (1.2, 1.0, .4), (0, 1.85, -.35), .18, (-.3, 0, 0)), 'white')]
    lamp = [paint([K.cyl('foot', .75, .14, (0, .07, 0), seg=20), K.cyl('pole', .07, 4.6, (0, 2.4, 0), seg=8)], 'navy'), paint(K.cyl('shade', 1.05, 1.15, (0, 4.75, 0), seg=22, r2=.72), 'lamp', 'glow')]
    return moved(a, T((-.7, 0, 0)) @ RY(14)) + moved(lamp, T((1.95, 0, -.9)))


def phone_corner():
    """A phone as big as a door, a game on it, and a plant that's done well."""
    o = [paint(moved(K.rbox('phone', (2.7, 5.2, .32), .42, (0, 0, 0), axis='z', seg=5, bev=.08), T((0, 0, 0))), 'navy', 'gloss'), paint(moved(K.rbox('glass', (2.42, 4.92, .02), .34, (0, 0, .165), axis='z', seg=5), Matrix()), 'coral', 'glow')]
    rnd = random.Random(3)
    for r in range(6):  # a wall of balls to pop
        for c in range(4 - r % 2):
            if r < 2 and rnd.random() < .45:
                continue
            o.append(paint(K.cyl('ball', .25, .06, (-.84 + .56 * c + .28 * (r % 2), .35 + .5 * r - .55, .19), (math.pi / 2, 0, 0), seg=12), rnd.choice(('spark', 'brick', 'white', 'rose')), 'glow'))
    o.append(paint(K.cyl('ball', .27, .06, (.1, -1.85, .19), (math.pi / 2, 0, 0), seg=12), 'spark', 'glow'))
    moved(o, T((-1.0, 2.9, -.3)) @ RX(-9))
    o.append(paint(soft('dock', (2.0, .4, 1.4), (-1.0, .25, -.2), .12), 'white'))
    p = [paint(K.cyl('pot', .72, 1.35, (0, .68, 0), seg=20, r2=.95, bev=.05), 'white')]
    for i in range(9):
        a, tip, h = i * 137.5, 28 + 6 * (i % 4), 2.3 + .5 * (i % 3)
        bm = bmesh.new()
        rows = []
        for j in range(6):
            k = j / 5
            w = .34 * math.sin(math.pi * (.12 + .86 * k) ** .8)
            y, z = h * math.sin(k * 1.25) / 1.25 * 1.1, h * .62 * k * k
            rows.append([bm.verts.new((q * w, y, z + abs(q) * .07)) for q in (-1, 0, 1)])
        for m, n in zip(rows, rows[1:]):
            for q in range(2):
                bm.faces.new((m[q], m[q + 1], n[q + 1], n[q]))
                bm.faces.new([bm.verts.new(v.co - Vector((0, 0, .03))) for v in (n[q], n[q + 1], m[q + 1], m[q])])
        leaf = K.mk('leaf', bm)
        p.append(paint(moved(leaf, T((0, 1.2, 0)) @ RY(a) @ RX(tip * .5)), 'brick' if i % 3 else 'coral'))
    return o + moved(p, T((1.85, 0, .3)))


ROOMS = (couch, desk, shelf, table, chair, phone_corner)


def framed(w, h, bits, edge='white', ground='rose'):
    """A picture, or a window: a frame, flat, its middle at 0 and its face up;
    `bits` are the shapes in it, as (colour, look, outline) from the back on."""
    o = [paint(K.rbox('frame', (w, .22, h), .14, (0, .1, 0), axis='y', seg=3, bev=.04), edge), paint(K.box('ground', (w - .36, .02, h - .36), (0, .215, 0)), ground)]
    for i, (c, look, pts) in enumerate(bits):
        o.append(paint(quads('bit', [[(x, .235 + .012 * i, -y) for x, y in pts]]), c, look))
    return o


def disc(x, y, r, n=18):
    return [(x + r * math.cos(TAU * i / n), y + r * math.sin(TAU * i / n)) for i in range(n)]


def wall(k):
    """A petal's upper half is its room's back wall: what hangs there."""
    hang = lambda lat, az, things: moved(things, inside(lat, az))
    box = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    if k == 0:  # the city it's in, out of the window
        o = hang(65, 0, framed(3.0, 2.2, [('water', 'glow', box(-1.3, -.92, 1.3, .92)), ('spark', 'glow', disc(.75, .42, .28)), ('cyan', 'glow', box(-1.1, -.92, -.55, .2)), ('teal', 'matte', box(-.5, -.92, .0, .55)), ('cyan', 'glow', box(.08, -.92, .6, -.1)), ('teal', 'matte', box(.66, -.92, 1.15, .02)), ('white', 'matte', box(-.05, -.92, .05, .92)), ('white', 'matte', box(-1.3, -.05, 1.3, .05))]))
    elif k == 1:  # his mark
        mark = raw('chip', 'board_silk')
        vs = [v.co for v in mark.data.vertices]
        lo, hi = [min(v[i] for v in vs) for i in range(3)], [max(v[i] for v in vs) for i in range(3)]
        w = max(hi[0] - lo[0], hi[2] - lo[2])
        o = hang(66, 0, framed(2.9, 1.9, [], 'white', 'navy') + moved(paint(mark, 'white'), T((0, .25, 0)) @ S(1.9 / w, 1, 1.9 / w) @ T((-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2))))
    elif k == 2:  # a clock
        o = hang(66, 0, [paint(K.cyl('clock', 1.15, .24, (0, .1, 0), seg=32, bev=.05), 'white'), paint(K.cyl('face', .95, .03, (0, .23, 0), seg=32), 'rose')] + [paint(quads('hands', [[(x, .26, -y) for x, y in q] for q in ([(-.06, -.12), (.06, -.12), (.05, .72), (-.05, .72)], [(-.1, .07), (-.1, -.07), (.5, -.05), (.5, .05)])]), 'navy')])
    elif k == 3:  # two cups for the racing
        o = hang(63, 0, [paint(K.rbox('ledge', (3.0, .7, .24), .1, (0, .3, .6), axis='z', seg=2), 'white')])
        cup = lambda s: [paint(K.lathe('cup', [(0, .0), (.42, .0), (.4, .12), (.1, .2), (.1, .5), (.3, .66), (.5, 1.0), (.52, 1.35), (.42, 1.35), (.36, 1.0), (0, .8)], 18), 'gold', 'gloss')]
        for x, z in ((-.7, 1.0), (.75, .8)):
            o += hang(63, 0, moved(cup(1), T((x, .42, .48)) @ RX(-90) @ S(z)))
    elif k == 4:  # a landscape: the mill
        o = hang(65, 0, framed(2.9, 2.0, [('water', 'matte', box(-1.25, -.82, 1.25, .82)), ('mint', 'matte', box(-1.25, -.82, 1.25, -.3)), ('steel', 'matte', [(-.62, -.34), (-.1, -.34), (-.2, .36), (-.52, .36)]), ('white', 'matte', [(-.98, -.2), (-.9, -.28), (.24, .86 - .06), (.16, .82)]), ('white', 'matte', [(.24, -.2), (.16, -.28), (-.98, .82 - .02), (-.9, .82)])], 'brick'))
    else:  # a row of three, like everybody has
        o = []
        for x, c in ((-13, 'brick'), (0, 'peach'), (13, 'coral')):
            o += hang(60, x, framed(1.25, 1.5, [(c, 'matte', disc(0, .02, .32 if x else .38, 16 if x else 3))], 'white', 'rose'))
    # a string of lights along the top of every wall
    n = 7
    deep = R - THICK - .03
    o += [paint(skin('floor', 5, 47, -28.6, 28.6, deep, 12, 9, True), 'peach'), paint(skin('skirting', 47, 48.3, -28.6, 28.6, deep - .05, 12, 1, True), 'rose')]
    o += [paint([skin('stripe', 48.3, 84, a - .9, a + .9, deep, 1, 6, True) for a in range(-25, 26, 10)], 'peach')]
    return o + [paint(moved(K.sphere('bulb', .18, (0, .34, 0), 6, 4), inside(49 + 3.2 * abs((i - (n - 1) / 2) / ((n - 1) / 2)) ** 2, -17 + 34 * i / (n - 1))), 'lamp', 'glow') for i in range(n)]


# ---------------------------------------------------------------- the cars and the rocket


def car(colour, k=1.0):
    """A race car, 3 long, its nose along +X (k: how much of its detail)."""
    o = [paint(raw('car', 'car_tyres', int(700 * k)), 'navy'), paint(raw('car', 'car_rims', int(320 * k)), 'white'), paint(raw('car', 'car_body', int(700 * k)), colour, 'gloss'), paint(raw('car', 'car_cabin'), 'navy', 'gloss'), paint(raw('car', 'car_stripe'), 'white')]
    o = flat(o)
    vs = [v.co for q in o for v in q.data.vertices]
    lo, hi = [min(v[i] for v in vs) for i in range(3)], [max(v[i] for v in vs) for i in range(3)]
    long = 'xz'[hi[2] - lo[2] > hi[0] - lo[0]]
    s = 3.0 / max(hi[0] - lo[0], hi[2] - lo[2])
    return moved(o, (RY(90) if long == 'z' else Matrix()) @ S(s) @ T((-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2)))


def rocket():
    """A toy rocket, fat and happy; its nose along +Y, its feet at 0."""
    prof = [(0, .75), (.62, .75), (.98, 1.2), (1.2, 2.0), (1.22, 2.9), (1.05, 3.8), (.92, 4.2)]
    body = K.lathe('body', prof, 28)
    nose = K.lathe('nose', [(.96, 4.15), (.78, 4.65), (.48, 5.25), (.2, 5.62), (0, 5.72)], 28)
    band = K.lathe('band', [(1.215, 2.95), (1.24, 2.95), (1.18, 3.3), (1.155, 3.3)], 28, closed=True)
    lip = K.lathe('lip', [(.9, 4.08), (1.02, 4.08), (1.0, 4.26), (.88, 4.26)], 28, closed=True)
    bell = K.lathe('bell', [(.3, .8), (.42, .8), (.72, .12), (.6, .12)], 20, closed=True)
    o = [paint(body, 'white', 'gloss'), paint(nose, 'coral', 'gloss'), paint([band, lip], 'cyan'), paint(bell, 'steel')]
    for i in range(3):
        fin = K.prism_ax('fin', [(.9, 2.25), (1.55, 1.75), (2.1, .75), (2.15, 0), (1.72, .1), (1.4, .65), (.85, .95)], -.16, .16, 'z')
        K.bevel(fin, .07, 1)
        o.append(paint(moved(fin, RY(120 * i + 30)), 'coral', 'gloss'))
    for x in (-1, 1):
        o += [paint(moved(K.lathe('port', [(.4, 0), (.4, .12), (.27, .12), (.27, 0)], 20, closed=True), T((x * 1.13, 2.35, 0)) @ RZ(-90 * x)), 'cyan'), paint(moved(K.cyl('glass', .3, .06, (0, .04, 0), seg=18), T((x * 1.13, 2.35, 0)) @ RZ(-90 * x)), 'navy', 'gloss')]
    return o


def flame():
    drop = lambda r, h: [(0, 0), (r * .7, -.05), (r, -h * .2), (r * .82, -h * .45), (r * .4, -h * .75), (0, -h)]
    return [paint(K.lathe('fire', drop(.6, 2.6), 14), 'fire', 'glow'), paint(K.lathe('spark', [(r * 1.0, y) for r, y in drop(.62, 1.35)], 14), 'spark', 'glow')]


def heart():
    """A fat round heart, as on a playing card, blown up like a balloon."""
    bm = bmesh.new()
    nt, ns = 44, 9
    rows = []
    for j in range(-ns, ns + 1):
        e = j / ns * math.pi / 2
        k, z = math.cos(e) ** .75 if abs(j) < ns else 0, math.sin(e)
        ring = []
        for i in range(nt if k else 1):
            a = TAU * i / nt
            x = math.sin(a) ** 3
            y = (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a) + 2.5) / 16
            f = smooth((k - .25) / .75) ** .6  # the dent and the point fade out toward the middle
            x, y = x * f + math.sin(a) * .8 * (1 - f), y * f + math.cos(a) * .72 * (1 - f)
            ring.append(bm.verts.new((x * k * 2.4, y * k * 2.4, z * 1.25)))
        rows.append(ring)
    for a, b in zip(rows, rows[1:]):
        for i in range(nt):
            q = [a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]]
            q = [v for n, v in enumerate(q) if v not in q[:n]]
            bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return paint(K.mk('heart', bm), 'heart', 'gloss')


# ---------------------------------------------------------------- the track


TRACK, WIDE = 13.7, 3.5


def rail(a):
    """The track at an angle (radians) round the globe: its place, the way
    along, and its up. It rises and dips twice a lap, and leans in."""
    def at(q): return Vector((TRACK * math.sin(q), MID - 5.1 + 1.25 * math.sin(2 * q + .7), TRACK * math.cos(q)))
    p, along = at(a), (at(a + .01) - at(a - .01)).normalized()
    inn = Vector((-math.sin(a), 0, -math.cos(a)))
    up = (Vector((0, 1, 0)) + inn * .13).normalized()
    side = along.cross(up).normalized()
    return p, along, side.cross(along), side


def sweep(name, prof, seg=90, a0=0.0, a1=TAU):
    """A profile (across, up), swept along the track."""
    bm = bmesh.new()
    shut = abs(a1 - a0 - TAU) < 1e-6
    rows = []
    for i in range(seg if shut else seg + 1):
        p, _, up, side = rail(a0 + (a1 - a0) * i / seg)
        rows.append([bm.verts.new(p + side * x + up * y) for x, y in prof])
    m = len(prof)
    for i in range(seg):
        a, b = rows[i], rows[(i + 1) % len(rows)]
        for j in range(m):
            bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
    if not shut:
        bm.faces.new(rows[0][::-1]), bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.mk(name, bm)


def stand():
    w = WIDE / 2
    o = [paint(sweep('bed', [(-w - .3, -.35), (w + .3, -.35), (w + .3, .32), (w, .32), (w, 0), (-w, 0), (-w, .32), (-w - .3, .32)]), 'white')]
    o.append(paint(sweep('road', [(-w, .0), (w, .0), (w, .03), (-w, .03)]), 'road'))
    n = 24
    o.append(paint([sweep('dash', [(-.05, .03), (.05, .03), (.05, .05), (-.05, .05)], 1, TAU * i / n, TAU * (i + .5) / n) for i in range(n)], 'white'))
    chk = []  # the finish: a chequered line
    for i in range(3):
        for j in range(8):
            if (i + j) % 2 == 0:
                x0, x1 = -w + WIDE * j / 8, -w + WIDE * (j + 1) / 8
                chk.append(sweep('chk', [(x0, .03), (x1, .03), (x1, .06), (x0, .06)], 1, .1 + .03 * i, .1 + .03 * (i + 1)))
    o.append(paint(chk, 'white'))
    for i in range(8):
        a = TAU * (i + .5) / 8
        p, *_ = rail(a)
        h = p.y - .3
        o += [paint(K.cyl('leg', .24, h, (p.x, h / 2, p.z), seg=10), 'pale'), paint(K.cyl('foot', .85, .3, (p.x, .15, p.z), seg=20, r2=.7, bev=.05), 'cyan'), paint(K.cyl('cuff', .5, .3, (p.x, h - .1, p.z), seg=12, r2=.62), 'steel')]
    # the foot the globe turns on
    o.append(paint(K.lathe('base', [(0, 0), (4.3, 0), (4.5, .16), (4.4, .42), (3.4, .62), (1.5, .95), (.85, 1.5), (.8, 2.0), (1.5, 2.5), (2.6, 2.98), (2.5, 3.1), (0, 3.1)], 30), 'white'))
    return o


# ---------------------------------------------------------------- the planet


def petal_shell(k):
    """One of six slices of the northern half: city side, room side, and the
    white edge between them."""
    bm = bmesh.new()
    nu, nv, half, gap = 16, 24, math.pi / N, .045 / R

    def grid(r):
        rows = []
        for v in range(nv + 1):
            la = rad(90 * v / nv)
            hw = max(0, half - gap / max(.02, math.cos(la))) if v < nv else 0
            if hw < .001:
                rows.append([bm.verts.new((0, r, 0))])
            else:
                rows.append([bm.verts.new((r * math.cos(la) * math.sin(-hw + 2 * hw * u / nu), r * math.sin(la), r * math.cos(la) * math.cos(-hw + 2 * hw * u / nu))) for u in range(nu + 1)])
        return rows
    a, b = grid(R), grid(R - THICK)
    lists = ([], [], [])
    for rows, m in ((a, 0), (b, 1)):
        for p, q in zip(rows, rows[1:]):
            for u in range(nu):
                f = [p[u], p[u + 1]] + ([q[u + 1], q[u]] if len(q) > 1 else [q[0]])
                lists[m].append(bm.faces.new(f if m == 0 else f[::-1]))
    rim = lambda rows: [r[0] for r in rows] + [r[-1] for r in rows[::-1] if len(r) > 1]
    ra, rb = rim(a), rim(b)
    for i in range(len(ra) - 1):
        lists[2].append(bm.faces.new((ra[i], rb[i], rb[i + 1], ra[i + 1])))
    for u in range(nu):
        lists[2].append(bm.faces.new((a[0][u], b[0][u], b[0][u + 1], a[0][u + 1])[::-1]))
    for m, l in enumerate(lists):
        for f in l:
            f.material_index = m
    bm.verts.index_update()
    outp = []
    for m, colour in enumerate(('cyan', 'coral', 'white')):
        c = bm.copy()
        bmesh.ops.delete(c, geom=[f for f in c.faces if f.material_index != m], context='FACES')
        if m == 2:
            bmesh.ops.recalc_face_normals(c, faces=c.faces)
        outp.append(paint(K.mk(f'shell{m}', c), colour))
    bm.free()
    # which way the edge faces can't be told from the edge alone: outward is away from the slice's middle
    e = outp[2]
    mid = Vector((0, 5, 6))
    wrong = [p.index for p in e.data.polygons if (Vector(p.center) - mid).dot(p.normal) < 0]
    if len(wrong) > len(e.data.polygons) / 2:
        e.data.flip_normals()
    for q in outp:
        K.finish(q, 40)
        q['smooth'] = 1
    return outp


def town(k):
    """What stands on petal k, outside. The ring road goes round all six."""
    # you look down on a globe, so everything on it shows its front to the pole
    put = lambda lat, az, things, turn=180, s=1: moved(things, outside(lat, az, turn, s))
    o = [paint(skin('road', 30, 39, -30, 30, R + .04, 16, 3), 'road'), paint([skin('dash', 34.1, 34.9, a, a + 3.4, R + .07, 2, 1) for a in np.arange(-28.5, 27, 7.5)], 'white')]
    if k == 0:  # downtown: the tower, on its square
        o += [paint(lawn('square', 53, 0, 2.5), 'pale'), put(53, 0, tower(8.2))]
        o += [put(18, -16, canal_house(2.0, 2.9, 'step', 'cyan')), put(18, 0, canal_house(1.8, 3.3, 'bell', 'white')), put(18, 16, canal_house(2.0, 2.7, 'neck', 'teal'))]
        o += [put(42.5, -19, lamp_post()), put(42.5, 19, lamp_post()), put(68, -24, pine(1.5)), put(68, 24, pine(1.7))]
    if k == 1:  # the canal: water where the road would be, houses on both sides
        o = [paint(skin('water', 29, 40, -30, 30, R + .04, 16, 3), 'water'), paint([skin('quay', a, a + 1.1, -30, 30, R + .1, 16, 1) for a in (28, 39.9)], 'white')]
        o += [paint(moved(K.rbox('boat', (2.4, .5, .9), .4, (0, .3, 0), axis='y', seg=4), outside(34.5, 9)), 'coral'), paint(moved(K.box('deck', (1.0, .4, .6), (.1, .7, 0)), outside(34.5, 9)), 'white')]
        o += [put(51, a, canal_house(w, h, g, c)) for a, w, h, g, c in ((-18, 1.9, 3.2, 'neck', 'teal'), (0, 2.0, 3.8, 'step', 'white'), (18, 1.9, 3.1, 'bell', 'pale'))]
        o += [put(17, a, canal_house(w, h, g, c)) for a, w, h, g, c in ((-19, 1.8, 2.7, 'point', 'white'), (-6.5, 1.9, 3.1, 'step', 'cyan'), (6.5, 1.9, 2.8, 'neck', 'teal'), (19, 1.8, 3.2, 'bell', 'pale'))]
        o += [put(68, 0, tree(1.6)), put(43.5, -9, tree(1.2)), put(43.5, 9, tree(1.2))]
    if k == 2:  # the mill, in its meadow
        o += [paint(lawn('meadow', 57, 0, 3.6, wave=.05, seed=2), 'mint'), put(56, 0, mill(6.4))]
        o += [put(45, -20, tree(1.7)), put(44, 21, tree(1.4)), put(70, 24, tree(1.3))]
        o += [paint(lawn('field', 17, 2, 2.3, wave=.07, seed=5), 'mint'), put(17, -15, canal_house(2.1, 2.2, 'point', 'white', rows=2)), put(17, 3, tree(1.9)), put(20, 11, pine(1.8)), put(13, 14, pine(1.5))]
    if k == 5:  # the street's up: that's Moletage
        hill = raw('creatures', 'moletage_hill', 640)
        o += [put(34.5, 0, paint(hill, 'white', 'vinyl'), -90, 52)]
        trafo = exhibit('trafo', [('trafo_body', 'white', 'matte', 700), ('trafo_doors', 'teal', 'matte', None), ('trafo_trim', 'pale', 'matte', 400), ('trafo_power', 'gold', 'matte', None)], 1)
        w = max(v.co.x for q in trafo for v in q.data.vertices)
        o += [put(15, 14, moved(trafo, S(1.5 / w))), put(15, -13, office(2.2, 3.0, 2.0, 'steel', 4, 3, 'tank'))]
        o += [put(56, -13, office(2.3, 4.6, 2.2, 'white', 6, 3, 'garden')), put(55, 14, office(2.0, 3.4, 2.0, 'steel', 4, 3)), put(70, 6, tree(1.3))]
    if k == 4:  # the park: the pin's spot, the viewfinder, the pines
        o += [paint(lawn('park', 54, 0, 3.7, wave=.05, seed=4), 'mint'), paint(lawn('pond', 60, 10, 1.15, R + .08, .1, 3), 'water')]
        o += [put(52, -5, paint(raw('creatures', 'pinboo_dot'), 'white', 'vinyl'), -90, 44)]
        o += [put(66, -14, pine(2.2)), put(58, -26, pine(1.8)), put(46, 20, pine(2.0)), put(68, 26, pine(1.6)), put(44, -21, pine(1.7))]
        o += [paint(lawn('verge', 17, 0, 2.4, wave=.06, seed=8), 'mint'), put(18, 0, viewer(2.6), 0), put(15, -17, tree(1.8)), put(20, 17, tree(2.0)), put(12, 11, tree(1.3))]
    if k == 3:  # offices
        o += [put(54, -13, office(2.3, 5.4, 2.2, 'navy', 7, 3, 'pad')), put(52, 13, office(2.6, 3.8, 2.4, 'white', 5, 3)), put(71, 2, office(1.6, 2.4, 1.6, 'pale', 3, 2, 'garden'))]
        o += [put(17, -16, office(2.1, 2.6, 2.0, 'white', 3, 3, 'tank')), put(17, 0, canal_house(1.9, 3.0, 'bell', 'teal')), put(17, 15, office(2.2, 3.3, 2.0, 'pale', 4, 3, 'garden'))]
        o += [put(43, 0, lamp_post())]
    return o


def rug():
    return [paint(K.cyl('rug', 3.9, .16, (0, .52, 0), seg=44, bev=.04), 'rose'), paint(moved(_ring(3.3, .09, 40), T((0, .6, 0))), 'coral'), paint(moved(_ring(2.2, .05, 32), T((0, .6, 0))), 'coral')]


def under():
    """The southern half: more town, upside down, and in it the board."""
    lat = np.linspace(0, 90, 15)
    ball = K.lathe('south', [(R * math.cos(rad(a)), -R * math.sin(rad(a))) for a in lat], 48)
    o = [paint(ball, 'cyan'), paint(K.lathe('lip', [(R + .07, -.03), (R - THICK, -.03), (R - THICK, -.5), (R + .07, -.3)], 72, closed=True), 'white')]
    rnd = random.Random(11)
    kinds = [lambda: office(2.0, rnd.uniform(2, 2.8), 1.9, rnd.choice(('white', 'pale', 'teal')), 3, 3, 'none'), lambda: canal_house(1.8, rnd.uniform(1.9, 2.5), rnd.choice(('step', 'bell', 'neck')), rnd.choice(('white', 'cyan', 'teal', 'pale')), rows=2), lambda: tree(1.6)]
    for i in range(8):
        o.append(moved(kinds[i % 3](), outside(-48, i * 45 + 8, 0)))
    for i in range(9):
        o.append(moved(tree(1.3) if i % 2 else pine(1.5), outside(-19, i * 40 + rnd.uniform(-8, 8), 0)))
    # the board: a real one is green, so this one's lime all over
    o += [paint(K.cyl('board', R - THICK - .02, .4, (0, -.32, 0), seg=72), 'lime')]
    return o


def board():
    """The chip, and what it drives."""
    y = -.12
    o = moved(exhibit('chip', [('pkg_sub', 'moss', 'matte', None), ('pkg_frame', 'pale', 'matte', None), ('pkg_ip', 'navy', 'matte', None), ('pkg_hbm', 'steel', 'matte', 400), ('pkg_die', 'navy', 'gloss', None), ('pkg_tiles', 'leaf', 'glow', None)], 9.2), T((0, y, 0)))
    runs = [[(3.0, .8), (4.6, .8), (5.6, 1.8), (6.6, 1.8)], [(3.0, -.6), (5.2, -.6), (6.3, -1.7), (7.4, -1.7)], [(.8, 3.0), (.8, 4.4), (1.9, 5.5), (1.9, 6.9)], [(-.7, 3.0), (-.7, 5.0), (-2.2, 6.5), (-2.2, 7.8)],
            [(-3.0, .5), (-4.4, .5), (-5.6, 1.7), (-7.4, 1.7)], [(-3.0, -.9), (-5.0, -.9), (-6.2, -2.1), (-7.6, -2.1)], [(.6, -3.0), (.6, -4.6), (2.0, -6.0), (3.8, -6.0)], [(-.8, -3.0), (-.8, -5.2), (-1.9, -6.3), (-1.9, -8.2)], [(3.0, 2.0), (3.9, 2.0), (5.0, 3.1), (5.0, 5.2)], [(-2.0, -3.0), (-2.0, -4.2), (-3.4, -5.6), (-4.8, -5.6)]]
    o += [paint(K.strip('trace', r, .28, y, y + .05, 'y'), 'white') for r in runs]
    o += [paint(K.cyl('via', .24, .06, (r[-1][0], y + .03, r[-1][1]), seg=14), 'gold') for r in runs]
    fan = exhibit('chip', [('hs_chip', 'navy', 'matte', None), ('hs_sink', 'pale', 'matte', 520), ('hs_fan', 'white', 'matte', 620)], 17)
    o += moved(fan, FAN)
    for i, (x, z) in enumerate(((-7.0, 3.0), (-5.9, 4.6), (-7.9, .9))):
        c = exhibit('chip', [('cap_can', 'white', 'matte', 260), ('cap_stripe', 'cyan', 'matte', None), ('cap_bung', 'navy', 'matte', 120)], 21 - 2 * i)
        o += moved(c, T((x, y, z)) @ RY(40 * i))
    o += moved(exhibit('chip', [('ic_body', 'navy', 'matte', 200), ('ic_lands', 'gold', 'matte', None)], 17), T((-5.6, y, -4.9)) @ RY(20))
    o += moved(exhibit('chip', [('hdr_body', 'navy', 'matte', 300), ('hdr_pins', 'gold', 'matte', None)], 15), T((4.9, y, -5.6)) @ RY(38))
    o += [moved(paint(raw('creatures', 'moletage_hill', 640), 'white', 'vinyl'), HOLE @ S(52))]
    o += [paint([K.cyl('post', .13, 2.3, (7.4, 1.0, -1.7), seg=10), K.cyl('foot', .55, .2, (7.4, 0, -1.7), seg=16)], 'steel')]
    return o


FAN = T((1.9, -.12, 6.7)) @ RY(20)
HOLE = T((-2.1, -.12, -6.9)) @ RY(-60)


# ---------------------------------------------------------------- the show


GO = 3.9  # lift-off
SHUT = 22.0  # they start coming home
LAND = 25.3


def swing(k, t):
    """How far petal k is out, in degrees."""
    a = back((t - (GO + .25 + .09 * k)) / 1.15, 1.25)
    b = smooth((t - (SHUT + .35 + .08 * (N - 1 - k))) / 1.25)
    still = clamp((t - 6) / 1.2) * (1 - clamp((t - SHUT + .6) / .6))
    shut = SHUT + 1.62 + .08 * (N - 1 - k)
    return OPEN * a * (1 - b) + still * 2.4 * (pulse(t, .04 * (k % 2)) - .25) + max(0, wobble(t, shut, 5, .5, 5))


def fold(k, t):
    """How far petal k's furniture is out: 0 packed, 1 standing."""
    return .28 + .72 * back((t - (GO + .85 + .1 * k)) / .75, 2.2) * (1 - smooth((t - (SHUT - .35 + .05 * k)) / .55))


def globe_at(t):
    sq = -.022 * sum(math.exp(-((t - q) / .1) ** 2) for q in (3.1, 3.4, 3.7)) + wobble(t, GO + .15, .05) + wobble(t, SHUT + 2.0, -.045) + wobble(t, LAND, -.035)
    sq += .006 * math.sin(TAU * t / 3.5)
    return T((0, MID - R, 0)) @ RY(360 * t / LOOP) @ S(1 - sq * .5, 1 + sq, 1 - sq * .5) @ T((0, R, 0))


def hinge(k):
    return lambda t: RY(60 * k) @ T((0, 0, R - .3)) @ RX(swing(k, t)) @ T((0, 0, -(R - .3)))


def build():
    K.reset()
    Node.all.clear()
    n = {}
    n['Stand'] = Node('Stand').add(stand())
    g = n['Globe'] = Node('Planet', move=globe_at)
    n['South'] = Node('South', g).add(under(), board())
    n['Fan'] = Node('Fan', g, move=lambda t: FAN @ HUB @ RY(-360 * 28 * t / LOOP))
    rotor = exhibit('chip', [('hs_rotor', 'steel', 'matte', 500)], 17)
    vs = [v.co for v in rotor[0].data.vertices]
    mid = Vector([(min(v[i] for v in vs) + max(v[i] for v in vs)) / 2 for i in range(3)])
    HUB = T(mid)
    n['Fan'].add(moved(rotor, T(-mid)))
    cam = exhibit('camera', [('cam_body', 'white', 'matte', 500), ('cam_visor', 'pale', 'matte', 250), ('cam_front', 'navy', 'gloss', 200), ('cam_lens', 'window', 'glow', None)], 1)
    vs = [v.co for q in cam for v in q.data.vertices]
    c = Vector([(min(v[i] for v in vs) + max(v[i] for v in vs)) / 2 for i in range(3)])
    big = max(max(v[i] for v in vs) - min(v[i] for v in vs) for i in range(3))
    n['Camera'] = Node('Camera', g, move=lambda t: T((7.4, 2.35, -1.7)) @ RY(-60 + 55 * math.sin(TAU * t / 7)) @ RX(-8)).add(moved(cam, S(2.5 / big) @ T(-c)))

    def heart_at(t):
        up = back((t - GO - 1.0) / 1.0, 1.9) * (1 - smooth((t - SHUT + .2) / .8))
        b = .12 * pulse(t) + .06 * pulse(t, .16)
        return T((0, 1.3 + 3.3 * up + .16 * math.sin(TAU * t / 2.8), 0)) @ RY(-360 * t / LOOP * 2) @ S((.42 + .72 * up) * (1 + b))
    n['Heart'] = Node('Heart', g, move=heart_at).add(heart())
    for k in range(N):
        p = n[f'Petal{k}'] = Node(f'Petal{k}', g, move=hinge(k)).add(petal_shell(k), town(k), wall(k))
        # the launch pad: every petal has a slice of it on its tip, and shut they make it round
        cut = [(0, 0)] + [(2.0 * math.sin(a), 2.0 * math.cos(a)) for a in np.linspace(rad(-29), rad(29), 7)]
        ring = [(q * math.sin(a), q * math.cos(a)) for q, way in ((1.42, 1), (1.18, -1)) for a in np.linspace(rad(-29), rad(29), 6)[::way]]
        p.add(paint(K.prism_ax('pad', cut, R - .22, R + .26, 'y'), 'white'), paint(K.prism_ax('ring', ring, R + .26, R + .29, 'y'), 'coral'))
        n[f'Room{k}'] = Node(f'Room{k}', p, move=lambda t, k=k: inside(31, 0) @ T((0, .6, 0)) @ S(fold(k, t))).add(moved(rug(), T((0, -.6, 0))), moved(ROOMS[k](), S(1.12)))
    s = 6.4 / .74
    HUB2 = outside(56, 0) @ T((0, .7 * s, .205 * s)) @ RX(-7)
    n['Sails'] = Node('Sails', n['Petal2'], move=lambda t: HUB2 @ RZ(-360 * 5 * t / LOOP)).add(sails(3.7))
    n.update(creatures(n))
    n.update(flyers(n))
    n.update(race())
    return n


def pet(name, tris=None):
    """One of the park's creatures, at the toy's size (its feet at 0, facing +X)."""
    return moved(paint(raw('creatures', name, tris), 'white', 'vinyl'), S(50))


def creatures(n):
    """The four that live on the planet. Each has a spot outside and a spot
    inside, and jumps from the one to the other when the petals go."""
    g, m = n['Globe'], {}
    petal = lambda k, t: n[f'Petal{k}'].move(t)
    room = lambda k, t: petal(k, t) @ n[f'Room{k}'].move(t)

    def leap(t, t0, t1, a, b, high, spins=1):
        k = clamp((t - t0) / (t1 - t0))
        p, q = a(t), b(t)
        (pl, pr, ps), (ql, qr, qs) = p.decompose(), q.decompose()
        at = pl.lerp(ql, k)
        at.y += high * 4 * k * (1 - k)
        s = ps.lerp(qs, k) * (1 + .12 * math.sin(math.pi * k))
        return Matrix.LocRotScale(at, pr.slerp(qr, smooth(k)) @ Quaternion((0, 0, 1), -TAU * spins * smooth(k)), s)

    def hop(t, h=.5, lag=0.0):
        """In place, to the beat: up, and a bit flatter where it lands."""
        x = ((t - lag) / BEAT) % 1
        y = 4 * x * (1 - x)
        return T((0, h * y, 0)) @ S(1 + .07 * (1 - y), 1 - .1 * (1 - y), 1 + .07 * (1 - y))

    # Chatterkeet: on the tower, then on the monitor
    out_ = lambda t: petal(0, t) @ outside(53, 0) @ T((0, 8.35, 0)) @ RY(-90 + 25 * math.sin(TAU * t / 5.6)) @ S(1.24)
    in_ = lambda t: room(1, t) @ T((-.39, 5.91, -.56)) @ hop(t, .35) @ RY(-90) @ S(1.52)

    def chatter(t):
        if t < GO + .2 or t > SHUT + 1.4:
            return out_(t)
        if t < GO + 1.7:
            return leap(t, GO + .2, GO + 1.7, out_, in_, 5, 1)
        return in_(t) if t < SHUT - .4 else leap(t, SHUT - .4, SHUT + 1.4, in_, out_, 6, -1)
    m['Chatterkeet'] = Node('Chatterkeet', g, move=chatter).add(pet('chatterkeet', 2000))
    say = lambda t: max(.001, max(back((t - a) / .35) * (1 - smooth((t - b) / .2)) for a, b in ((.5, 2.8), (7.7, 10.4), (14.7, 18.1), (26.6, 28.2))))
    m['Bubble'] = Node('Bubble', m['Chatterkeet'], move=lambda t: T((0, 2.25, 0)) @ S(say(t) if t > .3 else max(.001, 1 - smooth(t / .2))) @ T((0, -2.25, 0))).add(pet('chatterkeet_bubble'))

    # Cameleon: in the park, then on the couch
    c_out = lambda t: petal(4, t) @ outside(50, 9) @ RY(-60 + 14 * math.sin(TAU * t / 4)) @ S(1.08)
    c_in = lambda t: room(0, t) @ T((.85, 1.74, .28)) @ hop(t, .28, .08) @ RY(-68) @ S(1.2)

    def camel(t):
        if t < GO + .3 or t > SHUT + 1.5:
            return c_out(t)
        if t < GO + 1.9:
            return leap(t, GO + .3, GO + 1.9, c_out, c_in, 7, 1)
        return c_in(t) if t < SHUT - .3 else leap(t, SHUT - .3, SHUT + 1.5, c_in, c_out, 7, -1)
    m['Cameleon'] = Node('Cameleon', g, move=camel).add(pet('cameleon', 2400))

    # Moletage: up through the street; and later up through the board, having dug straight on
    def mole(t):
        up = lambda a, b: back((t - a) / .32, 2.4) * (1 - smooth((t - b) / .22))
        st = max(up(.45, 1.5), up(1.95, 3.55), up(26.2, 27.5))
        bd = max(up(6.3, 8.6), up(9.4, 12.6), up(13.3, 16.4), up(17.1, 20.8))
        x, base = (bd, HOLE) if 5 < t < 24 else (st, petal(5, t) @ outside(34.5, 0, -90) @ RZ(26))
        if x <= .01:
            return base @ S(.01)
        dance = hop(t, .22) if 5 < t < 24 else Matrix()
        return base @ T((0, -2.8 * (1 - x), 0)) @ RY(30 * math.sin(TAU * t / 3.5)) @ dance @ S(1.04 * min(1, .25 + x))
    m['Moletage'] = Node('Moletage', g, move=mole).add(pet('moletage', 2400))

    # Pinboo: over its spot in the park, more or less; then it drifts, as a pin on a map does
    bob = lambda t: T((.25 * math.sin(TAU * t / 3.5), .35 * math.sin(TAU * t / 2.8), 0))
    p_out = lambda t: petal(4, t) @ outside(52, -5) @ T((0, .9, 0)) @ bob(t) @ RY(-90 + 20 * math.sin(TAU * t / 7)) 

    def p_in(t):
        a = rad(200 + 360 * (t - 5) / 17)
        return T((6.3 * math.sin(a), 4.6, 6.3 * math.cos(a))) @ bob(t) @ RY(math.degrees(a) - 90) @ RZ(6 * math.sin(TAU * t / 1.4)) @ S(1.04)

    def pin(t):
        if t < GO + .25 or t > SHUT + 1.7:
            return p_out(t)
        if t < GO + 2.0:
            return leap(t, GO + .25, GO + 2.0, p_out, p_in, 5, 0)
        return p_in(t) if t < SHUT - .2 else leap(t, SHUT - .2, SHUT + 1.7, p_in, p_out, 6, 0)
    m['Pinboo'] = Node('Pinboo', g, move=pin).add(pet('pinboo'))
    return m


# the rocket's way round, as places at times: straight up, a few rounds, and home tail first
def _flight():
    top = MID + R + .28
    keys = [(GO, (0, top, 0)), (GO + .55, (0, top + 1.6, 0)), (GO + 1.1, (.4, top + 6, .2)), (GO + 1.7, (4, top + 11, 2.5))]
    a0, w = .9, TAU * 2.5 / 16.0
    for i in range(21):
        t = 6.3 + i * .8
        a = a0 + w * (t - 6.3)
        keys.append((t, (17.5 * math.sin(a), MID + 17.5 + 2.6 * math.sin(a * 1.0 + 1), 17.5 * math.cos(a))))
    a = a0 + w * 16.6
    keys += [(23.3, (9 * math.sin(a + .35), top + 14, 9 * math.cos(a + .35))), (24.1, (.6, top + 12.5, .3)), (24.75, (0, top + 5.2, 0)), (LAND, (0, top, 0))]
    ts = np.array([k[0] for k in keys])
    ps = np.array([k[1] for k in keys])
    v = np.zeros_like(ps)
    v[1:-1] = (ps[2:] - ps[:-2]) / (ts[2:] - ts[:-2])[:, None]
    v[-1] = 0
    return ts, ps, v


FLIGHT = _flight()


def fly(t):
    ts, ps, v = FLIGHT
    i = int(np.clip(np.searchsorted(ts, t, 'right') - 1, 0, len(ts) - 2))
    h = ts[i + 1] - ts[i]
    x = clamp((t - ts[i]) / h)
    p = (2 * x ** 3 - 3 * x ** 2 + 1) * ps[i] + (x ** 3 - 2 * x ** 2 + x) * h * v[i] + (-2 * x ** 3 + 3 * x ** 2) * ps[i + 1] + (x ** 3 - x ** 2) * h * v[i + 1]
    return Vector(p)


def flyers(n):
    m = {}
    dock = lambda t: globe_at(t) @ T((0, R + .28, 0)) @ RY(35)

    def rocket_at(t):
        d = dock(t)
        if t <= GO or t >= LAND:
            q = .05 * smooth((t - 3.0) / .5) if t < GO else 0
            return d @ T((q * math.sin(t * 71), 0, q * math.sin(t * 93)))
        p = fly(t)
        go = (fly(t + .03) - fly(t - .03)).normalized() if GO + .1 < t < LAND - .1 else Vector((0, 1, 0))
        side_in = Vector((-p.x, 0, -p.z))
        up = Vector((0, 1, 0)) + (side_in.normalized() * .45 if side_in.length > .5 else Vector())
        back_ = (up - go * up.dot(go))
        back_ = back_.normalized() if back_.length > .05 else Vector((0, 0, 1))
        along = Matrix((go.cross(back_), go, back_)).transposed().to_quaternion()
        w = smooth((t - GO - .75) / 1.0) * (1 - smooth((t - 23.1) / 1.0))
        return Matrix.LocRotScale(p, d.to_quaternion().slerp(along, w), Vector((1, 1, 1)))
    m['Rocket'] = Node('Rocket', move=rocket_at).add(rocket())
    jerb = Matrix.LocRotScale(Vector((0, 1.7, 1.12)), Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0))).to_quaternion(), Vector((1.04, 1.04, 1.04)))
    m['Jerboost'] = Node('Jerboost', m['Rocket'], move=lambda t: jerb @ RZ(7 * math.sin(TAU * t / BEAT) * between(t, 5, 23)) ).add(pet('jerboost', 1800))

    def flame_at(t):
        on = 1.25 * between(t, 3.75, 5.6, .25) + .62 * between(t, 5.6, 23.9, .4) + 1.05 * between(t, 24.0, LAND - .05, .2)
        f = 1 + .16 * math.sin(t * 43) + .1 * math.sin(t * 71)
        return T((0, .3, 0)) @ S(max(.001, min(1, on) * .95), max(.001, on * f), max(.001, min(1, on) * .95))
    m['Flame'] = Node('Flame', m['Rocket'], move=flame_at).add(flame())
    rnd = random.Random(5)
    for i in range(9):
        a, far, big = TAU * i / 9 + rnd.uniform(-.2, .2), rnd.uniform(1.8, 3.1), rnd.uniform(.6, 1.05)

        def puff(t, a=a, far=far, big=big, lag=.05 * (i % 3)):
            s = Vector((.001, .001, .001))
            at = Vector((0, R + .5, 0))
            for t0, size in ((GO - .15, 1.0), (LAND - .3, .8)):
                x = (t - t0 - lag) / 1.15
                if 0 < x < 1:
                    k = out(x)
                    s = Vector((1, 1, 1)) * max(.001, big * size * math.sin(math.pi * min(1, x ** .6)))
                    at = Vector((math.sin(a) * (.8 + far * k), R + .35 + 1.0 * k * (i % 2) - .5 * k, math.cos(a) * (.8 + far * k)))
            return T(at) @ Matrix.Diagonal((*s, 1))
        m[f'Puff{i}'] = Node(f'Puff{i}', n['Globe'], move=puff).add(paint(K.sphere('puff', 1, seg=10, rings=7), 'smoke'))
    # confetti, in three handfuls
    for h in range(3):
        qs = {c: [] for c in ('cyan', 'coral', 'gold', 'white', 'heart', 'leaf')}
        for i in range(30):
            d = Vector((rnd.gauss(0, 1), rnd.uniform(.15, 1.5), rnd.gauss(0, 1))).normalized() * rnd.uniform(5, 11)
            u = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
            w = u.cross(Vector((.3, 1, .2))).normalized() * .22
            u = u * .4
            f = [d - u - w, d + u - w, d + u + w, d - u + w]
            qs[rnd.choice(list(qs))] += [f, f[::-1]]

        def party(t, h=h):
            x = (t - GO - .75 - .12 * h) / 2.6
            if not 0 < x < 1:
                return T((0, 2, 0)) @ S(.001)
            k = out(x ** .8) * (1 + .15 * h)
            return T((0, 2 + 7 * x - 13 * x * x, 0)) @ RY(70 * k * (1 if h % 2 else -1)) @ S(max(.001, k * (1 - smooth((x - .82) / .18))))
        m[f'Confetti{h}'] = Node(f'Confetti{h}', n['Globe'], move=party).add([paint(quads('bits', q), c) for c, q in qs.items() if q])

    # Driftnot has slipped its anchor, and hangs about like the weather
    def cloud(t):
        a = rad(-360 * t / LOOP + 130)
        k = smooth((t - GO + .5) / 1.6) * (1 - smooth((t - SHUT - .2) / 2.2))
        r, y = 17.5 + (13.5 - 17.5) * k, MID + 6.4 + 6.6 * k + .5 * math.sin(TAU * t / 5.6)
        return T((r * math.sin(a), y, r * math.cos(a))) @ RY(math.degrees(a) - 90) @ RZ(5 * math.sin(TAU * t / 4)) @ S(1.12)
    m['Driftnot'] = Node('Driftnot', move=cloud).add(pet('driftnot', 1800), pet('driftnot_anchor', 700))

    # Orbitot goes round, being a planet
    def moon(t):
        a = rad(360 * 3 * t / LOOP - 40)
        k = smooth((t - GO + .7) / 1.0) * (1 - smooth((t - SHUT - 1.0) / 1.8))
        r, y = 18.5 + (8.2 - 18.5) * k, MID + 2.5 + 8.6 * k + .4 * math.sin(TAU * t / 3.5)
        return T((r * math.sin(a), y, r * math.cos(a))) @ RY(math.degrees(a) - 90) @ RX(8) @ S(.92)
    m['Orbitot'] = Node('Orbitot', move=moon).add(pet('orbitot', 2300))
    return m


def race():
    """Two cars, seven laps a loop, never more than a length or two between
    them; the crown goes to whoever's in front."""
    laps = 7

    def lead(t): return .3 * math.sin(TAU * t / 14 + .4)
    def turn(t, who):
        a = TAU * laps * t / LOOP
        return a + .1 * math.sin(2 * a + 2.4) + (lead(t) if who else -lead(t)) / 2

    def on(a, lane, lift=0.0):
        p, along, up, side = rail(a)
        m = Matrix((along, up, side)).transposed().to_4x4()
        return T(p + side * lane + up * (.04 + lift)) @ m
    m = {}
    for who, (lane, c) in enumerate(((-.82, 'coral'), (.82, 'cyan'))):
        m[f'Car{who}'] = Node(f'Car{who}', move=lambda t, who=who, lane=lane: on(turn(t, who), lane) @ RZ(1.5 * math.sin(t * 19 + who))).add(car(c))

    def crown(t):
        k = smooth((lead(t) / .3) * 2.2 + .5)
        a, b = on(turn(t, 0), -.82, 1.55), on(turn(t, 1), .82, 1.55)
        p = a.translation.lerp(b.translation, k)
        p.y += 1.4 * 4 * k * (1 - k) + .12 * math.sin(TAU * t / 1.4)
        return Matrix.LocRotScale(p, Quaternion((0, 1, 0), TAU * t / 3.5), Vector((1, 1, 1)))
    cr = raw('car', 'crown')
    vs = [v.co for v in cr.data.vertices]
    c = Vector([(min(v[i] for v in vs) + max(v[i] for v in vs)) / 2 for i in range(3)])
    m['Crown'] = Node('Crown', move=crown).add(moved(paint(cr, 'gold', 'gloss'), S(1.0 / (max(v.x for v in vs) - min(v.x for v in vs))) @ T(-c)))
    return m


# ---------------------------------------------------------------- out with it


def count(nodes):
    return sum(len(q['i']) // 3 for n in nodes for q in n.prims.values())


def ready(ratio=None):
    """The whole toy, shaded, its triangles sorted; ratio: how much of it a phone gets."""
    n = build()
    nodes = Node.all
    if ratio:
        A.lighten([q for q in nodes if q is not n['Stand']], ratio)  # (the track's lines lie too close to it)
    alone = lambda *names: [n[q] for q in names]
    # a room's furniture isn't with its petal: it folds, and its shade would stay on the floor
    groups = [alone('Stand'), alone('South', 'Fan', 'Camera')] + [alone(f'Petal{k}') + (alone('Sails') if k == 2 else []) for k in range(N)]
    done = {q for g in groups for q in g}
    groups += [[q] for q in nodes if q not in done and q.parts]
    A.shade(groups, 12.0)
    base, pets = os.path.join(A.OUT, 'colours.png'), os.path.join(A.OUT, 'creatures.png')
    A.palette(base)
    A.gather(nodes, pets)
    points = sum(len(q['p']) for x in nodes for q in x.prims.values())
    print(f'  {len(nodes)} things, {count(nodes)} triangles, {points} points')
    return nodes, base, pets


def main():
    # the page's own, with everything on it
    nodes, base, pets = ready()
    tracks = {q: A.track(q, LOOP) for q in nodes if q.move}
    A.glb(os.path.join(A.OUT, 'globe-raw.glb'), nodes, tracks, SIZE, base, pets)  # what build.sh packs
    # and the phones': their viewers have the camera to see to as well, and shut
    # when it gets too much for them
    nodes, base, pets = ready(PHONE)
    tracks = {q: A.track(q, LOOP) for q in nodes if q.move}
    print(f'  {sum(len(v[0]) for t in tracks.values() for v in t.values())} keys')
    where = os.path.abspath(os.path.join(A.HERE, '../../public/models'))
    for name, some, t in (('globe-ar', tracks, 0), ('globe-ar-still', {}, OUT_AT)):
        mine = nodes if some else [q for q in nodes if min(q.local(t).to_scale()) > .05]
        print(f"  {name}.glb {A.glb(os.path.join(where, name + '.glb'), mine, some, SIZE, base, pets, t) / 1e6:.2f} MB")
        print(f"  {name}.usdz {A.usdz(os.path.join(where, name + '.usdz'), mine, some, SIZE, base, pets, LOOP, when=t) / 1e6:.2f} MB")


if __name__ == '__main__':
    main()
