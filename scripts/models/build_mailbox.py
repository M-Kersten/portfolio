# The mailbox in the contact section (src/scene/mailbox): a tin one with a round
# roof, on a post, with a flag on its side. It's there for my email address, so
# the @ on its door is that address's own, in the same letter. And the letter
# that goes in it, what grows round its foot, and the bubble over it when a
# reply's being typed.
# Exported as one glb of named pieces. See README.md to rebuild.
#
# Painted like the tools on the bench (build_workshop.py): the model's greys in
# vertex colours, and their alpha is how much a part glows. On top of that every
# corner's darkened by how much of the sky the parts around it take away
# (`shade`), so the box sits on its shelf and the rim on the box.
#
# A unit is about a tenth of the whole thing's height. Its door faces +Z, its
# flag's on the +X side, and the ground's y 0. Where the pieces go is in
# src/scene/mailbox/plan.ts (HINGE, FLAG, SHELF): each one's origin is where it
# turns, or the middle of what it stands on.
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import creature_kit as C  # noqa: E402  (imports modelkit, which imports bpy first)
from creature_kit import Flat, Matrix, Paint, Ramp, Vector, lin, mix, put, smooth, smoothstep, wire, xform  # noqa: E402
import modelkit as K  # noqa: E402
import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')

UP = dict(axis=(0, 1, 0), stops=(0.1, 0.9))
TIN = Ramp(('#b7c4cb', '#e9f0f3'), **UP)
RIM = Ramp(('#9fadb5', '#d8e1e5'), **UP)
STEEL = Ramp(('#74858f', '#b4c2ca'), **UP)
DARK = Ramp(('#1b252c', '#3b4a54'), **UP)
TIMBER = Ramp(('#3d4c56', '#667883'), **UP)
INK = Flat('#18222a')
PAPER = Flat('#f7f5ef')
# (cyan's the one colour in it: on this site that's what you can press, and this is where you press to write to me)
CYAN = '#27e8f2'
SEA = ('#0fa3ae', CYAN)

# the tin: half its width, where its wall turns into its roof, its corners, and its two ends
HALF, WALL, CORNER = 1.6, 1.75, 0.24
BACK, FRONT = -2.4, 2.4
SHELF = 3.6  # what it stands on is this high
HINGE = (0.0, 0.07, FRONT + 0.05)  # from the middle of the tin's floor
FLAG = (HALF + 0.2, 1.72, -0.95)


def crisp(ob, paint, sharp=40):
    return put(K.finish(ob, sharp), paint)


def round_(ob, paint):
    return put(smooth(ob), paint)


def move(obs, x=0.0, y=0.0, z=0.0, rx=0.0, ry=0.0, rz=0.0):
    return xform(obs, Matrix.Translation((x, y, z)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z'))


# ------------------------------------------------------------- the tin's shape

def arch(d=0.0, dy=0.0, n=44):
    """The outline of the tin's end, `d` further out all round: a flat floor, two
    walls, a round roof. The same number of points whatever `d` is."""
    r = CORNER + d
    cx, cy = HALF - CORNER, CORNER
    if r < 0.02:  # (further in than its corners are round)
        r = 0.02
        cx, cy = HALF + d - r, r - d
    pts = [(cx + r * math.cos(t), cy + r * math.sin(t)) for t in (math.pi * (k / 6 - 1) / 2 for k in range(7))]
    pts += [(HALF + d, cy + (WALL - cy) * k / 7) for k in range(1, 7)]
    pts += [((HALF + d) * math.cos(math.pi * k / n), WALL + (HALF + d) * math.sin(math.pi * k / n)) for k in range(n + 1)]
    pts += [(-HALF - d, cy + (WALL - cy) * k / 7) for k in range(6, 0, -1)]
    pts += [(-cx + r * math.cos(t), cy + r * math.sin(t)) for t in (math.pi * (1 + k / 12) for k in range(7))]
    pts += [(-cx + 2 * cx * k / 8, cy - r) for k in range(1, 8)]
    return [(x, y + dy) for x, y in pts]


def sweep(name, path, start=True, end=True, inward=False, dy=0.0):
    """That outline along Z: `path` is how far out it is at each z, [(d, z), …].
    Seen from outside, or from inside."""
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for x, y in arch(d, dy)] for d, z in path]
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if start:
        bm.faces.new(list(reversed(rings[0])))
    if end:
        bm.faces.new(rings[-1])
    if inward:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return K.mk(name, bm)


def bead(d, z, r, a0, a1, n=8):
    """A rolled edge: part of a circle in (d, z), its angles in degrees (0 is straight out, 90 to +z)."""
    return [(d + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)), z + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def rib(z, high=0.075, wide=0.2, n=8):
    """A pressed rib round it."""
    return [(high * math.sin(math.pi * k / n) ** 2, z - wide + 2 * wide * k / n) for k in range(n + 1)]


def flat_run(z0, z1, n):
    return [(0.0, z0 + (z1 - z0) * k / n) for k in range(1, n)]


# ---------------------------------------------------------------- lettering

def letters(name, outlines, holes, deep, paint, bev=0.016):
    """Flat lettering, raised `deep` off z 0 with its edges eased: outlines with holes cut in them."""
    parts = [K.prism_ax(f'{name}{k}', o, 0, deep, 'z') for k, o in enumerate(outlines)]
    for h in holes:
        for p in parts:
            K.cut(p, K.prism_ax('hole', h, -1, 1, 'z'))
    for p in parts:
        K.bevel(p, bev, 2)
    return [crisp(p, paint, 35) for p in parts]


# The @ of the page's email address: Oxanium's, the site's heading letter, at weight 600.
AT = ('M85 13V537Q85 690 237 690H720V60H463Q305 60 305 218V332Q305 490 463 490H614V598H240Q191 598 191 548V2Q191 -48 240 -48H700V-101L647 -140H237Q85 -140 85 13Z'
      'M422 208Q422 162 468 162H603V388H468Q422 388 422 342Z')


# ------------------------------------------------------------------ the pieces

def mailbox_body():
    """The tin: rolled at both ends, a rib round it near each, my mark on its side."""
    path = [(-0.13, BACK + 0.06), (-0.09, BACK + 0.04)] + bead(0.0, BACK + 0.11, 0.1, -120, 60) + [(0.0, BACK + 0.26)]
    path += rib(BACK + 0.62) + flat_run(BACK + 0.82, FRONT - 0.82, 9) + rib(FRONT - 0.62)
    path += [(0.0, FRONT - 0.28)] + bead(0.0, FRONT - 0.12, 0.115, -60, 125) + [(-0.09, FRONT - 0.05)]
    o = [crisp(sweep('tin', path, end=False), TIN, 60)]
    # the mark: M to the front, as it's read from that side
    s = 2.05 / 1073
    to = Matrix.Translation((HALF - 0.012, 0.88, 1.03)) @ Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 0, 1)))
    for k, d in enumerate((K.MK_MARK, K.MK_APERTURE)):
        o += xform(letters(f'mk{k}', [[(x * s, (259 - y) * s) for x, y in K.svg_polys(d)[0]]], [], 0.075, INK), to)
    # what the flag turns on: a plate riveted to the wall, and a pin
    x, y, z = FLAG
    o.append(crisp(K.cyl('plate', 0.3, 0.05, (HALF + 0.02, y, z), (0, 0, math.pi / 2), seg=36, bev=0.018), RIM))
    o.append(crisp(K.cyl('boss', 0.13, 0.24, (HALF + 0.1, y, z), (0, 0, math.pi / 2), seg=24), STEEL))
    for a in (0.6, 0.6 + math.tau / 3, 0.6 + 2 * math.tau / 3):
        o.append(round_(K.sphere('rivet', 1.0, (HALF + 0.045, y + 0.215 * math.sin(a), z + 0.215 * math.cos(a)), 10, 6, (0.028, 0.034, 0.034)), STEEL))
    # rivets along the foot of either wall, and the catch over the door
    for sx in (-1, 1):
        for k in range(9):
            z = BACK + 0.95 + (FRONT - BACK - 1.9) * k / 8
            o.append(round_(K.sphere('rivet', 1.0, (sx * HALF, 0.27, z), 10, 6, (0.035, 0.05, 0.05)), RIM))
    top = WALL + HALF
    o.append(crisp(K.strip('catch', [(top + 0.05, FRONT - 0.95), (top + 0.06, FRONT - 0.5), (top + 0.17, FRONT - 0.16), (top + 0.17, FRONT + 0.2), (top + 0.12, FRONT + 0.36)], 0.045, -0.17, 0.17, 'x'), STEEL))
    o.append(round_(K.sphere('rivet', 1.0, (0, top + 0.07, FRONT - 0.78), 10, 6, (0.06, 0.035, 0.06)), DARK))
    return o


class Deep(Paint):
    """The inside: darker the deeper it is."""

    def rgb(self, co, no, uv):
        return mix(lin('#41525d'), lin('#93a5af'), smoothstep(BACK, FRONT, co.z) ** 1.4)


def mailbox_inside():
    """Its inside, a piece of its own so there can be a light on in there."""
    n = 12
    z0, z1 = BACK + 0.12, FRONT - 0.05
    return [crisp(sweep('inside', [(-0.09, z0 + (z1 - z0) * k / n) for k in range(n + 1)], end=False, inward=True), Deep(), 60)]


def mailbox_door():
    """The door, shut. It turns about the pin along its foot."""
    dy = -HINGE[1]
    path = [(-0.42, 0.055), (-0.32, 0.055), (-0.22, 0.05), (-0.205, 0.0), (-0.205, -0.17), (-0.185, -0.19), (-0.165, -0.17), (-0.16, -0.01), (-0.12, 0.0)]  # its back, and the lip that goes in the tin
    path += [(0.02, 0.0)] + bead(0.03, 0.09, 0.085, -80, 90, 8) + [(-0.14, 0.175)]
    path += [(-0.2 - 0.09 * k / 6, 0.175 + 0.05 * math.sin(math.pi * k / 6)) for k in range(7)]  # a bead pressed in its face
    path += [(-0.32, 0.175), (-0.42, 0.175)]
    o = [crisp(sweep('door', path, dy=dy), TIN, 60)]
    o.append(crisp(K.cyl('pin', 0.075, 2.7, (0, 0, 0.0), (0, 0, math.pi / 2), seg=16, bev=0.02), STEEL))
    for x in (-0.85, 0.0, 0.85):
        o.append(crisp(K.cyl('knuckle', 0.105, 0.46, (x, 0, 0.0), (0, 0, math.pi / 2), seg=18, bev=0.02), RIM))
    knob = K.lathe('knob', [(0, 0), (0.15, 0), (0.15, 0.03), (0.075, 0.06), (0.07, 0.15), (0.13, 0.19), (0.19, 0.25), (0.2, 0.3), (0.17, 0.36), (0.1, 0.395), (0, 0.405)], 32)
    o += move([crisp(knob, STEEL, 60)], y=2.78 + dy, z=0.175, rx=math.pi / 2)
    return o


def mailbox_at():
    """The @ on the door."""
    s = 1.62 / 830
    outer, hole = K.svg_polys(AT)
    to = lambda pts: [((x - 402) * s, (y - 275) * s) for x, y in pts]  # noqa: E731
    return move(letters('at', [to(outer)], [to(hole)], 0.075, Flat(CYAN), 0.018), y=1.4 - HINGE[1], z=0.165)


def mailbox_flag():
    """The flag, up. Down is a quarter turn to the front."""
    long = 2.5
    arm = K.prism_ax('arm', [(-0.12, -0.05), (-0.12, 0.05), (0.0, 0.12), (long, 0.12), (long, -0.12), (0.0, -0.12)], -0.03, 0.03, 'x')
    K.bevel(arm, 0.014, 2)
    sea = Ramp(SEA, axis=(0.6, 0.8, 0), stops=(0.1, 0.8))
    sea.glow = 0.42  # (it's on the dark side)
    cloth = K.prism_ax('cloth', [(long - 1.0, -0.12), (long + 0.02, -0.12), (long + 0.02, -1.0), (long - 0.12, -1.14), (long - 0.86, -1.14), (long - 1.0, -1.0)], -0.045, 0.045, 'x')
    K.bevel(cloth, 0.03, 3)
    o = [crisp(arm, sea), crisp(cloth, sea)]
    o.append(crisp(K.cyl('pin', 0.12, 0.16, (0.03, 0, 0), (0, 0, math.pi / 2), seg=24, bev=0.03), STEEL))
    return o


def mailbox_post():
    """The post it's on: a shelf, a post, and a curved bracket either side."""
    o = [crisp(K.rbox('shelf', (2.7, 0.27, 4.0), 0.12, (0, SHELF - 0.135, 0), bev=0.045), TIMBER)]
    post = K.box('post', (0.86, SHELF + 0.4, 0.86), (0, (SHELF - 0.27) / 2 - 0.2, 0), bev=0.07, seg=3)
    o.append(crisp(post, TIMBER))
    y1, y0, z0, z1 = SHELF - 0.25, SHELF - 1.95, 0.4, 1.72
    for sz in (-1, 1):
        curve = [(y0 + 0.22 + (y1 - 0.2 - y0 - 0.22) * math.sin(t), z0 + 0.2 + (z1 - z0 - 0.2) * (1 - math.cos(t))) for t in (math.pi / 2 * k / 12 for k in range(13))]
        pts = [(y0, z0 - 0.1), (y0, z0 + 0.14)] + curve + [(y1, z1), (y1, z0 - 0.1)]
        b = K.prism_ax('bracket', [(y, sz * z) for y, z in pts], -0.17, 0.17, 'x')
        K.bevel(b, 0.03, 2, angle=35)
        o.append(crisp(b, TIMBER, 35))
    for y in (SHELF - 0.62, SHELF - 1.5):
        o.append(crisp(K.cyl('washer', 0.15, 0.03, (0.435, y, 0), (0, 0, math.pi / 2), seg=24, bev=0.008), STEEL))
        o.append(crisp(K.cyl('bolt', 0.095, 0.1, (0.47, y, 0), (0.3, 0, math.pi / 2), seg=6, bev=0.015), STEEL))
    return o


# ------------------------------------------------------------------- the letter

W, H = 1.86, 1.22


def bulge(x, y):
    """How far either side of a full envelope stands off its middle."""
    u, v = min(1.0, abs(x) / (W / 2)), min(1.0, abs(y) / (H / 2))
    return 0.012 + 0.05 * (1 - u ** 4) * (1 - v ** 4)


def lies_on(name, pts, off, side, paint, n=8):
    """Something flat stuck to one side of the envelope (+1 front, -1 back): the
    four corners `pts` (or three: a flap), over its bulge and `off` above it."""
    a, b, c, d = pts if len(pts) == 4 else (*pts, pts[2])
    bm = bmesh.new()
    rows = []
    for j in range(n + 1):
        row = []
        for i in range(n + 1):
            s, t = i / n, j / n
            x = (a[0] * (1 - s) + b[0] * s) * (1 - t) + (d[0] * (1 - s) + c[0] * s) * t
            y = (a[1] * (1 - s) + b[1] * s) * (1 - t) + (d[1] * (1 - s) + c[1] * s) * t
            row.append((x, y))
        rows.append(row)
    top = [[bm.verts.new((x, y, side * (bulge(x, y) + off))) for x, y in row] for row in rows]
    low = [[bm.verts.new((x, y, side * (bulge(x, y) - 0.01))) for x, y in row] for row in rows]
    for j in range(n):
        for i in range(n):
            bm.faces.new((top[j][i], top[j][i + 1], top[j + 1][i + 1], top[j + 1][i]))
    edge = [(0, i) for i in range(n)] + [(j, n) for j in range(n)] + [(n, i) for i in range(n, 0, -1)] + [(j, 0) for j in range(n, 0, -1)]
    for (j0, i0), (j1, i1) in zip(edge, edge[1:] + edge[:1]):
        f = [top[j0][i0], low[j0][i0], low[j1][i1], top[j1][i1]]
        bm.faces.new(f)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = K.mk(name, bm)
    # (an open shell's outside is a guess: its top has to face out)
    if sum(p.normal.z * p.area for p in ob.data.polygons) * side < 0:
        ob.data.flip_normals()
    return crisp(ob, paint, 50)


def letter():
    """A letter, stamped and sealed: its front to +Z, its flap at the back."""
    nx, ny = 26, 18
    bm = bmesh.new()
    sides = {}
    for side in (1, -1):
        for j in range(ny + 1):
            for i in range(nx + 1):
                x, y = W * (i / nx - 0.5), H * (j / ny - 0.5)
                sides[side, i, j] = bm.verts.new((x, y, side * bulge(x, y)))
        for j in range(ny):
            for i in range(nx):
                f = [sides[side, i, j], sides[side, i + 1, j], sides[side, i + 1, j + 1], sides[side, i, j + 1]]
                bm.faces.new(f if side > 0 else list(reversed(f)))
    rim = [(i, 0) for i in range(nx)] + [(nx, j) for j in range(ny)] + [(i, ny) for i in range(nx, 0, -1)] + [(0, j) for j in range(ny, 0, -1)]
    for a, b in zip(rim, rim[1:] + rim[:1]):
        bm.faces.new((sides[1, *a], sides[-1, *a], sides[-1, *b], sides[1, *b]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = [crisp(K.mk('paper', bm), PAPER, 60)]
    # the front: who it's for, and a stamp with a little of all three floors on it
    faint = Flat('#5d6d77')
    for y, x0, x1 in ((0.02, -0.34, 0.5), (-0.15, -0.34, 0.34), (-0.32, -0.34, 0.42)):
        o.append(lies_on('line', [(x0, y - 0.026), (x1, y - 0.026), (x1, y + 0.026), (x0, y + 0.026)], 0.004, 1, faint, 6))
    sx, sy, sw, sh = 0.67, 0.36, 0.17, 0.15
    o.append(lies_on('stamp', [(sx - sw, sy - sh), (sx + sw, sy - sh), (sx + sw, sy + sh), (sx - sw, sy + sh)], 0.008, 1, Flat('#ffffff'), 4))
    for k, col in enumerate(('#2a9aa6', '#ff8a5f', '#8fd84a')):
        x0 = sx - sw * 0.76 + k * sw * 0.52
        o.append(lies_on('bar', [(x0, sy - sh * 0.7), (x0 + sw * 0.48, sy - sh * 0.7), (x0 + sw * 0.48, sy + sh * (0.05 + 0.32 * k)), (x0, sy + sh * (0.05 + 0.32 * k))], 0.012, 1, Flat(col), 2))
    for k in range(3):  # the postmark over it
        x = 0.28
        o.append(lies_on('mark', [(x, sy - 0.08 + 0.07 * k), (x + 0.2, sy - 0.08 + 0.07 * k), (x + 0.2, sy - 0.062 + 0.07 * k), (x, sy - 0.062 + 0.07 * k)], 0.004, 1, faint, 4))
    # the back: the seams of the flaps below, the flap over them, and what it's shut with
    crease = Flat('#c9c6bc')
    for sx in (-1, 1):
        a, b, w = (sx * W / 2 * 0.985, -H / 2 * 0.97), (sx * 0.06, -0.03), 0.014
        o.append(lies_on('seam', [(a[0], a[1] - w), (b[0], b[1] - w), (b[0], b[1] + w), (a[0], a[1] + w)], 0.003, -1, crease, 8))
    flap = [(-W / 2 * 0.985, H / 2 * 0.985), (W / 2 * 0.985, H / 2 * 0.985), (0.09, -0.13), (-0.09, -0.13)]
    o.append(lies_on('fold', [(x * 1.0, y - 0.018) if y < 0 else (x, y) for x, y in flap], 0.006, -1, crease, 12))
    o.append(lies_on('flap', flap, 0.016, -1, Flat('#fffdf8'), 12))
    seal = K.lathe('seal', [(0, 0.06), (0.1, 0.06), (0.115, 0.075), (0.14, 0.078), (0.17, 0.06), (0.182, 0.03), (0.185, 0.0)], 30)
    o += move([crisp(seal, Ramp(SEA, axis=(0, 0.6, -0.8), stops=(0.2, 0.9)), 60)], y=-0.03, z=-(bulge(0, 0) + 0.004), rx=-math.pi / 2)
    return o


def mail():
    """What came in earlier: three letters on the floor of the tin."""
    o = []
    for x, y, z, ry, rz, col in ((-0.25, 0.17, -0.7, 0.35, 0.0, '#dfe7ea'), (0.3, 0.27, -0.95, -0.5, 0.04, '#f7f5ef'), (-0.1, 0.38, -0.8, 0.1, -0.05, '#cfe3e6')):
        o += move([crisp(K.rbox('old', (1.8, 0.07, 1.15), 0.04, (0, 0, 0), bev=0.02), Flat(col))], x=x, y=y, z=z, ry=ry, rz=rz)
    return o


# ---------------------------------------------------------- round its foot

class Blade(Paint):
    """A blade of grass: dark where it comes out of the ground, light at its tip."""

    def __init__(self, high):
        self.high = high
        self.lo, self.hi = lin('#24343a'), lin('#9db8b2')

    def rgb(self, co, no, uv):
        return mix(self.lo, self.hi, min(1.0, max(0.0, co.y / self.high)) ** 1.2)


def tuft(seed, n, high, spread):
    """A tuft of grass, its roots at the origin."""
    rnd = random.Random(seed)
    o = []
    for k in range(n):
        a = math.tau * (k + rnd.random() * 0.8) / n
        r = spread * math.sqrt(rnd.random())
        h = high * (0.55 + 0.45 * rnd.random()) * (1 - 0.35 * r / spread)
        lean = 0.16 + 0.5 * r / spread + 0.14 * rnd.random()
        w = 0.05 + 0.03 * rnd.random()
        out, side = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
        bm = bmesh.new()
        rings = []
        rows = 6
        for j in range(rows):
            t = j / rows
            c = out * (r + h * lean * t * t) + Vector((0, h * (t - 0.12 * t * t * lean * 2), 0))
            ww = w * (1 - t ** 1.6)
            rings.append([bm.verts.new(c + side * ww), bm.verts.new(c + out * ww * 0.35), bm.verts.new(c - side * ww), bm.verts.new(c - out * ww * 0.2)])
        tip = bm.verts.new(out * (r + h * lean) + Vector((0, h * (1 - 0.24 * lean), 0)))
        for p, q in zip(rings, rings[1:]):
            for i in range(4):
                bm.faces.new((p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]))
        for i in range(4):
            bm.faces.new((rings[-1][i], rings[-1][(i + 1) % 4], tip))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o.append(put(K.finish(K.mk('blade', bm), 70), Blade(high)))
    return o


def tuft_a():
    return tuft(3, 17, 1.15, 0.42)


def tuft_b():
    return tuft(11, 11, 0.78, 0.3)


def tuft_c():
    return tuft(29, 7, 0.5, 0.2)


def flower():
    top = Vector((0.1, 1.05, 0.05))
    o = [put(wire('stem', [(0, 0, 0), (0.0, 0.45, 0.0), (0.05, 0.8, 0.02), tuple(top)], 0.022, 3), Flat('#4f6a63'))]
    head = [round_(K.sphere('eye', 1.0, (0, 0.035, 0), 14, 8, (0.085, 0.06, 0.085)), Flat(CYAN, glow=0.4))]
    for k in range(6):
        a = math.tau * k / 6
        p = K.sphere('petal', 1.0, (0, 0, 0), 14, 8, (0.115, 0.03, 0.08))
        head += move([round_(p, Flat('#e9f0f2'))], x=0.15 * math.cos(a), y=0.02, z=-0.15 * math.sin(a), ry=a, rz=0.22)
    move(head, rx=0.75, rz=-0.1)
    move(head, x=top.x, y=top.y, z=top.z)
    return o + head


def stone(seed, size):
    rnd = random.Random(seed)
    off = Vector((rnd.random() * 9, rnd.random() * 9, rnd.random() * 9))
    ob = K.sphere('stone', 1.0, (0, 0, 0), 28, 18)
    from mathutils import noise
    for v in ob.data.vertices:
        k = 1 + 0.22 * noise.noise(v.co * 1.1 + off) + 0.06 * noise.noise(v.co * 2.7 + off)
        v.co = Vector((v.co.x * size[0] * k, max(-0.12, v.co.y * size[1] * k + size[1] * 0.55), v.co.z * size[2] * k))
    ob.data.update()
    return [round_(ob, Ramp(('#33414a', '#8a9aa3'), **UP))]


def stone_a():
    return stone(4, (0.42, 0.27, 0.34))


def stone_b():
    return stone(9, (0.24, 0.17, 0.28))


# ------------------------------------------------------------- a reply's coming

def bubble():
    """A speech bubble, facing +Z, the end of its tail at the origin. (Its three
    dots are the site's: they move.)"""
    w, h, r = 2.1, 1.12, 0.5
    pts = [(x, z + 0.42 + h / 2) for x, z in K.rrect_pts(w, h, r, 10)]
    body = K.prism_ax('bubble', pts, -0.13, 0.13, 'z')
    tail = K.prism_ax('tail', [(-0.62, 0.62), (0.0, 0.0), (-0.06, 0.62)], -0.13, 0.13, 'z')
    K.union(body, tail)
    K.bevel(body, 0.07, 4, angle=40)
    return [crisp(body, Flat('#ffffff'), 50)]


# ---------------------------------------------------------------------- shading

def tree_of(obs):
    vs, fs = [], []
    for o in obs:
        at = len(vs)
        vs += [v.co.copy() for v in o.data.vertices]
        fs += [[at + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(vs, fs)


def rays(n=72):
    """Directions over a half sphere, more of them straight up."""
    out = []
    for k in range(n):
        u, a = (k + 0.5) / n, k * math.pi * (3 - math.sqrt(5))
        r = math.sqrt(u)
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return out


RAYS = rays()


def shade(ob, tree, reach=2.2, most=0.62, floor=False):
    """Darken a piece's corner colours by what `tree` keeps the light off."""
    me = ob.data
    col = me.color_attributes.active_color.data
    normals = me.corner_normals
    seen = {}
    for li, loop in enumerate(me.loops):
        n = Vector(normals[li].vector)
        key = (loop.vertex_index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
        k = seen.get(key)
        if k is None:
            co = me.vertices[loop.vertex_index].co + n * 0.012
            t = n.orthogonal().normalized()
            b = n.cross(t)
            shut = 0.0
            for x, y, z in RAYS:
                d = t * x + b * y + n * z
                hit = tree.ray_cast(co, d, reach)
                if hit[0] is not None:
                    shut += 1 - (hit[3] / reach) ** 1.5
                elif floor and d.y < -0.05 and co.y / -d.y < reach:
                    shut += 1 - (max(0.0, co.y) / -d.y / reach) ** 1.5
            k = seen[key] = 1 - most * shut / len(RAYS)
        c = col[li].color
        col[li].color = (c[0] * k, c[1] * k, c[2] * k, c[3])


PIECES = (mailbox_body, mailbox_inside, mailbox_door, mailbox_at, mailbox_flag, mailbox_post, letter, mail, tuft_a, tuft_b, tuft_c, flower, stone_a, stone_b, bubble)


def main():
    K.reset()
    made = {}
    for fn in PIECES:
        C.PAINT.clear()
        parts = fn()
        for o in parts:
            K.bake(o)
            C.paint(o)
        made[fn.__name__] = K.join(fn.__name__, parts)
    # what's in whose light: the tin over its shelf, and the shelf over its post
    lift = Matrix.Translation((0, SHELF, 0))
    tin = [made['mailbox_body'], made['mailbox_inside'], made['mail']]
    for o in tin:
        o.data.transform(lift)
    all_ = tree_of(tin + [made['mailbox_post']])
    for name in ('mailbox_body', 'mail', 'mailbox_post'):
        shade(made[name], all_, floor=name == 'mailbox_post')
    shade(made['mailbox_inside'], all_, reach=3.2, most=0.5)
    for o in tin:
        o.data.transform(lift.inverted())
    door = tree_of([made['mailbox_door'], made['mailbox_at']])
    shade(made['mailbox_door'], door, reach=0.9)
    for name in ('mailbox_flag', 'letter', 'tuft_a', 'tuft_b', 'tuft_c', 'stone_a', 'stone_b', 'flower'):
        shade(made[name], tree_of([made[name]]), reach=0.5, floor=name[:4] in ('tuft', 'ston', 'flow'))
    for ob in made.values():
        lo = [min(v.co[i] for v in ob.data.vertices) for i in range(3)]
        hi = [max(v.co[i] for v in ob.data.vertices) for i in range(3)]
        print(f'  {ob.name:15s} {K.tris(ob):6d} tris  {hi[0] - lo[0]:.2f} × {hi[1] - lo[1]:.2f} × {hi[2] - lo[2]:.2f}  y {lo[1]:.2f}..{hi[1]:.2f}  z {lo[2]:.2f}..{hi[2]:.2f}')
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, 'mailbox-raw.glb')
    for o in K.scene().objects:
        o.select_set(False)
    for o in made.values():
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_yup=False,
        export_apply=True,
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_materials='NONE',
        export_vertex_color='ACTIVE',
        export_extras=False,
        use_mesh_edges=False,
        use_mesh_vertices=False,
    )
    print(f'mailbox: {len(made)} pieces, {sum(K.tris(o) for o in made.values())} tris, {os.path.getsize(path) / 1024:.0f} KB')


if __name__ == '__main__':
    main()
