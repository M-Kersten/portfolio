# What lies about on the workbench at the foot of the page (the site's footer,
# src/scene/workshop), where you draw the next project: a drawing board with a
# clip, a lamp that watches what you do, three pencils and the odds and ends of
# somebody who makes models. All of it is in the model's own greys; only the
# pencils have a colour, and they're its three floors' own.
# Exported as one glb of named pieces. See README.md to rebuild.
#
# Painted in vertex colours with the creatures' kit (creature_kit.py; their alpha
# is how much a part glows). A unit is a tenth of the sheet of paper's width; the
# paper itself is the site's. Everything stands on y 0 with its middle over the
# origin and its front to +Z, except:
#   board         stands on its lower edge, its face on z 0
#   lamp_base     and the three that hang from each other: each turns about its
#   lamp_low      own origin. The two arms run up from it (ARM long), and the
#   lamp_high     head shines down from it.
#   lamp_head
#   pencil_*      balances on its point, which is the origin
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import creature_kit as C  # noqa: E402  (imports modelkit, which imports bpy first)
from creature_kit import Flat, Matrix, Ramp, put, smooth, wire, xform  # noqa: E402
import modelkit as K  # noqa: E402
import bpy  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')

UP = dict(axis=(0, 1, 0), stops=(0.1, 0.9))
PALE = Ramp(('#b9c6cd', '#eef3f5'), **UP)
STEEL = Ramp(('#74858f', '#b4c2ca'), **UP)
DARK = Ramp(('#1b252c', '#3b4a54'), **UP)
INK = Flat('#141c22')
CARD = Ramp(('#8f9ca3', '#c6d0d5'), **UP)
WOOD = Flat('#d8cdbd')
WHITE = Flat('#f4f7f8')
GLOW = Flat('#fffaf0', glow=1.0)
PEN = {'city': ('#0fa3ae', '#27e8f2'), 'room': ('#d9633c', '#ff9068'), 'chip': ('#6fae35', '#a9f75c')}
ARM = (5.1, 4.7)  # the lamp's lower arm and its upper one (the site bends them: scene/workshop/Tools.tsx)


def crisp(ob, paint, sharp=40):
    return put(K.finish(ob, sharp), paint)


def round_(ob, paint):
    return put(smooth(ob), paint)


def move(obs, x=0.0, y=0.0, z=0.0, rx=0.0, ry=0.0, rz=0.0):
    return xform(obs, Matrix.Translation((x, y, z)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z'))


def board():
    """What the sheet's clipped to: 10 × 7 of paper, and a margin."""
    o = [crisp(K.rbox('ply', (10.7, 7.75, 0.16), 0.22, (0, 7.75 / 2, -0.08), axis='z', bev=0.03), CARD)]
    # the clip: a spring bar over the top edge, and its two wires
    y = 7.62
    o.append(crisp(K.prism_ax('clip', [(-0.24, 0.13), (0.2, 0.1), (0.24, 0.0), (0.2, -0.22), (-0.24, -0.27)], -0.8, 0.8, 'x'), DARK))
    xform([o[-1]], Matrix.Translation((0, y, 0)))
    for z in (0.12, -0.3):
        o.append(put(wire('wire', [(-0.42, y + 0.18, z), (-0.4, y + 0.5, z * 1.2), (-0.16, y + 0.92, z * 1.4), (0, y + 1.0, z * 1.4), (0.16, y + 0.92, z * 1.4), (0.4, y + 0.5, z * 1.2), (0.42, y + 0.18, z)], 0.035), STEEL))
    return o


def lamp_base():
    return [
        crisp(K.lathe('foot', K.rounded_profile([(0, 0), (1.05, 0), (1.05, 0.2), (0.3, 0.3), (0.2, 0.62), (0, 0.62)], [0, 0.04, 0.09, 0.12, 0.05, 0]), 48), PALE),
        crisp(K.cyl('pin', 0.19, 0.5, (0, 0.72, 0), (math.pi / 2, 0, 0), seg=24, bev=0.03), DARK),
    ]


def arm(long):
    """Two rods, a joint at either end, and the spring that holds it up."""
    o = [crisp(K.cyl('rod', 0.045, long, (x, long / 2, 0), seg=10), PALE) for x in (-0.13, 0.13)]
    o += [crisp(K.cyl('joint', 0.17, 0.4, (0, y, 0), (math.pi / 2, 0, 0), seg=22, bev=0.03), DARK) for y in (0, long)]
    o.append(crisp(K.box('tie', (0.36, 0.09, 0.09), (0, long * 0.47, 0), bev=0.015, seg=1), DARK))
    turns = 15
    o.append(put(wire('spring', [(0.07 * math.cos(t * math.pi / 2), long * (0.1 + 0.36 * t / (turns * 4)), 0.07 * math.sin(t * math.pi / 2)) for t in range(turns * 4 + 1)], 0.017, 2), STEEL))
    return o


def lamp_low():
    return arm(ARM[0])


def lamp_high():
    return arm(ARM[1])


def lamp_head():
    shade = K.lathe('shade', [(0.0, 0.2), (0.17, 0.2), (0.24, 0.13), (0.28, -0.12), (0.4, -0.3), (0.62, -0.62), (0.8, -1.02), (0.82, -1.05), (0.785, -1.04), (0.6, -0.65), (0.38, -0.34), (0.0, -0.3)], 48)
    o = [crisp(shade, PALE, 60), crisp(K.cyl('neck', 0.13, 0.42, (0, 0, 0), (math.pi / 2, 0, 0), seg=20, bev=0.02), DARK)]
    o.append(round_(K.lathe('bulb', [(0.0, -0.3), (0.14, -0.34), (0.3, -0.56), (0.33, -0.72), (0.26, -0.9), (0.12, -0.98), (0, -1.0)], 28), GLOW))
    return o


def pencil(pen):
    lo, hi = PEN[pen]
    col = Ramp((lo, hi), axis=(1, 0.2, 0.6), stops=(0.05, 0.95))
    r = 0.23
    return [
        round_(K.lathe('lead', [(0, 0), (0.06, 0.02), (0.092, 0.07), (0.118, 0.2), (0, 0.2)], 18), Flat(hi)),
        crisp(K.cyl('wood', 0.118, 0.42, (0, 0.41, 0), r2=r * 0.99, seg=24), WOOD),
        crisp(K.cyl('body', r, 2.5, (0, 0.62 + 1.25, 0), seg=6), col, 20),
        crisp(K.cyl('band', r * 1.02, 0.28, (0, 3.26, 0), seg=24, bev=0.02), STEEL),
        crisp(K.cyl('rubber', r * 0.94, 0.3, (0, 3.54, 0), seg=24, bev=0.08), WHITE),
    ]


def pencil_city():
    return pencil('city')


def pencil_room():
    return pencil('room')


def pencil_chip():
    return pencil('chip')


def pot():
    """A tin for the pencils you're not using; a brush and a stick live in it."""
    wall = [(0, 0), (0.62, 0), (0.64, 0.03), (0.6, 0.06)] + [(0.6 + 0.022 * (k % 2), 0.2 + 0.09 * k) for k in range(11)] + [(0.6, 1.24), (0.64, 1.28), (0.64, 1.32), (0.59, 1.33), (0.575, 1.26), (0.57, 0.1), (0, 0.1)]
    o = [crisp(K.lathe('tin', wall, 44), STEEL)]
    b = [crisp(K.cyl('handle', 0.06, 2.6, (0, 1.4, 0), r2=0.04, seg=10), DARK), crisp(K.cyl('ferrule', 0.075, 0.34, (0, 2.8, 0), seg=14), STEEL)]
    b.append(crisp(K.lathe('hair', [(0.075, 2.95), (0.115, 3.15), (0.08, 3.4), (0.0, 3.6)], 14), PALE))
    move(b, x=-0.2, y=0.1, z=-0.12, rx=-0.12, rz=0.17)
    s = [crisp(K.box('stick', (0.16, 2.3, 0.05), (0, 1.25, 0), bev=0.012, seg=1), CARD)]
    move(s, x=0.05, y=0.1, z=-0.28, rx=-0.09, rz=-0.05)
    return o + b + s


def tape():
    return [
        crisp(K.lathe('roll', [(0.52, 0), (0.9, 0), (0.92, 0.02), (0.92, 0.4), (0.9, 0.42), (0.52, 0.42)], 48, closed=True), PALE),
        crisp(K.lathe('core', [(0.46, -0.0), (0.54, 0.0), (0.54, 0.43), (0.46, 0.43)], 48, closed=True), CARD),
    ]


def rubber():
    # (an rbox about x takes its size as long, deep, high)
    return [crisp(K.rbox('rubber', (1.0, 0.52, 0.32), 0.1, (0, 0.165, 0), axis='x', bev=0.04), WHITE), crisp(K.rbox('sleeve', (0.62, 0.545, 0.345), 0.09, (0.17, 0.1725, 0), axis='x', bev=0.01), DARK)]


def ruler():
    o = [crisp(K.rbox('steel', (6.2, 0.045, 0.62), 0.06, (0, 0.0225, 0), bev=0.008), STEEL)]
    for k in range(59):
        long = 0.26 if k % 10 == 0 else 0.19 if k % 5 == 0 else 0.11
        o.append(crisp(K.box('tick', (0.018, 0.004, long), (-2.9 + k * 0.1, 0.046, 0.31 - long / 2 - 0.01)), INK))
    return o


def knife():
    o = [crisp(K.rbox('handle', (1.9, 0.28, 0.2), 0.09, (-0.3, 0.1, 0), axis='x', bev=0.03), DARK), crisp(K.rbox('collar', (0.24, 0.22, 0.16), 0.05, (0.72, 0.1, 0), axis='x', bev=0.02), STEEL)]
    o.append(crisp(K.prism_ax('blade', [(0.82, 0.09), (1.45, 0.09), (1.18, -0.09), (0.82, -0.09)], 0.09, 0.11, 'y'), PALE))
    return o


def mug():
    wall = [(0, 0), (0.5, 0), (0.56, 0.05), (0.58, 0.2), (0.58, 1.12), (0.56, 1.17), (0.53, 1.17), (0.51, 1.12), (0.5, 0.92)]
    o = [crisp(K.lathe('mug', wall, 48), PALE, 50), crisp(K.cyl('coffee', 0.505, 0.02, (0, 0.92, 0), seg=40), Flat('#241d18'))]
    o.append(round_(C.torus('ear', 0.29, 0.075, (0.62, 0.6, 0), (0, 0, 0), seg=26, ring=10, scale=(0.82, 1.0, 1.0)), PALE))
    return o


def offcuts():
    """What's left of the last one: bits of card, cut out and not swept up."""
    o = []
    for x, z, ry, pts, h in (
        (-0.7, 0.1, 0.4, [(-0.6, -0.35), (0.5, -0.4), (0.62, 0.1), (0.1, 0.16), (0.02, 0.42), (-0.55, 0.38)], 0.05),
        (0.55, -0.22, -0.7, [(-0.42, -0.3), (0.45, -0.3), (0.0, 0.42)], 0.05),
        (0.38, 0.46, 0.2, [(-0.2, -0.07), (0.24, -0.09), (0.22, 0.07), (-0.2, 0.09)], 0.05),
        (-0.15, 0.62, 1.1, [(-0.28, -0.05), (0.26, -0.05), (0.26, 0.06), (-0.28, 0.05)], 0.05),
    ):
        b = [crisp(K.prism_ax('cut', pts, 0, h, 'y'), CARD)]
        o += move(b, x=x, z=z, ry=ry)
    return o


PIECES = (board, lamp_base, lamp_low, lamp_high, lamp_head, pencil_city, pencil_room, pencil_chip, pot, tape, rubber, ruler, knife, mug, offcuts)


def main():
    K.reset()
    made = []
    for fn in PIECES:
        C.PAINT.clear()
        parts = fn()
        for o in parts:
            K.bake(o)
            C.paint(o)
        ob = K.join(fn.__name__, parts)
        made.append(ob)
        lo = [min(v.co[i] for v in ob.data.vertices) for i in range(3)]
        hi = [max(v.co[i] for v in ob.data.vertices) for i in range(3)]
        print(f'  {ob.name:12s} {K.tris(ob):6d} tris  {hi[0] - lo[0]:.2f} × {hi[1] - lo[1]:.2f} × {hi[2] - lo[2]:.2f}  y {lo[1]:.2f}..{hi[1]:.2f}  z {lo[2]:.2f}..{hi[2]:.2f}')
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, 'workshop-raw.glb')
    for o in K.scene().objects:
        o.select_set(False)
    for o in made:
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
    print(f'workshop: {len(made)} pieces, {sum(K.tris(o) for o in made)} tris, {os.path.getsize(path) / 1024:.0f} KB')


if __name__ == '__main__':
    main()
