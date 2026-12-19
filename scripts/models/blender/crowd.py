"""The crowd figures (#479): men, elves, dwarves, goblins and hobbits, all in one small file.

    blender --background --python scripts/models/blender/crowd.py -- --out out/models
    npm run model:pack -- out/models/crowd.glb props/crowd/crowd.glb

A crowd is drawn instanced (src/scene/crowd.ts), one mesh a kind, so a figure is not rigged: each
corner of its mesh says which **part** it belongs to and which optional **piece** it is, in the
alpha of its colour (`code / 255`, `code = part + 15 * tag`; the lists are crowdRig.ts's PARTS
and TAG), and each joint is an empty named `crowd-<kind>-pivot-<part>` (`top` is the crown of the
head, which the site measures a figure by). The site turns the parts about the joints and folds
away the pieces a figure does not wear. There are two finishes: `tint`, whose colour is a shade of
the army's faction colour, and `fixed`, drawn as it is.

Everything is at real height in metres, facing -Y (the figure's left is +X), standing on z = 0.
No likeness to any film or published design: the colours and cuts are this project's own.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lowpoly import blob, box, cone, limb, loft, mirror_x, reset_scene, srgb  # noqa: E402

PARTS = ['root', 'spine', 'head', 'thigh-l', 'shin-l', 'thigh-r', 'shin-r',
         'arm-l', 'fore-l', 'arm-r', 'fore-r', 'grip-l', 'weapon-l', 'grip-r', 'weapon-r']
TAG = {None: 0, 'helm': 1, 'hood': 2, 'hair': 3, 'cap': 4, 'beard': 5, 'skirt': 6, 'cloak': 7, 'spear': 8,
       'bow': 9, 'mattock': 10, 'axe': 11, 'hang-l': 12, 'hang-r': 13, 'grip-l': 14, 'grip-r': 15, 'long': 16}

# Shades of the faction colour (linear multipliers) and fixed colours (sRGB).
MAIN, SHADE, DARK = 1.0, 0.62, 0.34
LEATHER, TROUSERS, BOOT = '#6b4a30', '#4f4236', '#35291f'
STEEL, IRON, WOOD, BLADE = '#aab2b8', '#5b5e62', '#6e5136', '#c9ced2'
SKIN_MAN, SKIN_ELF, SKIN_DWARF, SKIN_GOBLIN, SKIN_HOBBIT = '#d3a57c', '#e2bd96', '#c99670', '#7d8a52', '#d9a57e'
HAIR_BROWN, HAIR_FAIR, HAIR_DARK, HAIR_GREY, HAIR_AUBURN = '#5a3b24', '#d9bd77', '#3a2a1e', '#c9c4bb', '#7a4226'
EYE = '#1c1612'


class Figure:
    """The pieces of one kind, gathered and written as a single mesh with two finishes."""

    def __init__(self, kind):
        self.kind = kind
        self.pieces = []

    def add(self, bm, color, part, tag=None):
        """A piece in one colour: a float is a shade of the faction colour, a string a fixed colour."""
        self.pieces.append((bm, color, part, tag))

    def both(self, make, color, part, tag=None):
        """A piece on the figure's left (+x) and its mirror: parts named `...-l` become `...-r`."""
        left = make()
        right = mirror_x(left)
        self.add(left, color, f'{part}-l', None if tag is None else (f'{tag}-l' if tag in ('hang', 'grip') else tag))
        self.add(right, color, f'{part}-r', None if tag is None else (f'{tag}-r' if tag in ('hang', 'grip') else tag))

    def pivot(self, part, co):
        e = bpy.data.objects.new(f'crowd-{self.kind}-pivot-{part}', None)
        e.location = co
        bpy.context.collection.objects.link(e)

    def build(self, mats):
        verts, faces, colors, finish = [], [], [], []
        for bm, color, part, tag in self.pieces:
            code = PARTS.index(part) + 15 * TAG[tag]
            tint = not isinstance(color, str)
            rgb = (color, color, color) if tint else srgb(color)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            base = len(verts)
            bm.verts.index_update()
            verts.extend(v.co.copy() for v in bm.verts)
            for f in bm.faces:
                faces.append([base + v.index for v in f.verts])
                colors.append((*rgb, code / 255))
                finish.append(0 if tint else 1)
            bm.free()
        mesh = bpy.data.meshes.new(f'crowd-{self.kind}')
        mesh.from_pydata(verts, [], faces)
        for m in mats:
            mesh.materials.append(m)
        col = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        for poly, c, fin in zip(mesh.polygons, colors, finish):
            poly.material_index = fin
            poly.use_smooth = False
            for li in poly.loop_indices:
                col.data[li].color = c
        mesh.color_attributes.active_color = col
        obj = bpy.data.objects.new(f'crowd-{self.kind}', mesh)
        bpy.context.collection.objects.link(obj)
        tris = len(mesh.polygons)
        print(f'crowd-{self.kind}: {tris} triangles')


def tube(a, b, ra, rb, sides=4):
    """A limb. Its ends are left open: each is buried in the joint, boot or hand beside it."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    u = Vector((1, 0, 0)) if abs(axis.x) < 0.9 else Vector((0, 1, 0))
    u = (u - axis * u.dot(axis)).normalized()
    return loft([(a, ra, ra), (b, rb, rb)], sides=sides, u=u, v=axis.cross(u), cap_start=False, cap_end=False)


def ring(z, rx, ry, y=0.0, x=0.0):
    return (Vector((x, y, z)), rx, ry)


def nub(c, r):
    """A hand: a squat double pyramid, eight faces."""
    c = Vector(c)
    bm = bmesh.new()
    v = [bm.verts.new(c + Vector(d) * r) for d in ((1, 0, 0), (0, 1.15, 0), (-1, 0, 0), (0, -1.15, 0), (0, 0, 1.2), (0, 0, -1.2))]
    for i in range(4):
        bm.faces.new((v[i], v[(i + 1) % 4], v[4]))
        bm.faces.new((v[(i + 1) % 4], v[i], v[5]))
    return bm


def shell(rings, sides=6, **kw):
    return loft(rings, sides=sides, **kw)


def spear(f, x, y, z0, z1, part='weapon-r', tag='spear'):
    f.add(box((x, y, (z0 + z1) / 2), (0.032, 0.032, z1 - z0)), WOOD, part, tag)
    f.add(cone((x, y, z1), (x, y, z1 + 0.2), 0.05, sides=3), BLADE, part, tag)


def bent_arms(f, sx, sz, ex, ez, hx, hy, hz, r_top, r_low, sleeve, skin):
    """The upper arms, and the two ways a forearm is carried: hanging (`hang`), or bent forward,
    holding (`grip`)."""
    f.both(lambda: tube((sx, 0, sz), (ex + 0.01, 0, ez - 0.01), r_top, r_low * 1.12), sleeve, 'arm')
    f.both(lambda: tube((ex + 0.01, 0, ez + 0.01), (ex + 0.03, -0.01, hz + 0.02), r_low, r_low * 0.82), sleeve, 'fore', 'hang')
    f.both(lambda: nub((ex + 0.032, -0.012, hz - 0.035), r_low), skin, 'fore', 'hang')
    for side, name in ((1, 'l'), (-1, 'r')):
        f.add(tube((side * (ex + 0.01), 0, ez), (side * hx, hy + 0.04, hz), r_low, r_low * 0.82), sleeve, f'grip-{name}', f'grip-{name}')
        f.add(nub((side * hx, hy, hz), r_low), skin, f'grip-{name}', f'grip-{name}')


def bow(f, x, y, z, length):
    h = length / 2
    for a, b, r in (((x, y + 0.11, z + h), (x, y - 0.02, z + h * 0.55), 0.015),
                    ((x, y - 0.02, z + h * 0.55), (x, y - 0.04, z), 0.022),
                    ((x, y - 0.04, z), (x, y - 0.02, z - h * 0.55), 0.022),
                    ((x, y - 0.02, z - h * 0.55), (x, y + 0.11, z - h), 0.015)):
        f.add(tube(a, b, r, r, sides=3), WOOD, 'weapon-l', 'bow')
    f.add(box((x, y + 0.11, z), (0.006, 0.006, length)), '#e8e0c8', 'weapon-l', 'bow')


def quiver(f, x, y, z0, z1):
    f.add(limb((x - 0.1, y, z0), (x + 0.04, y + 0.02, z1), [0.05, 0.06], sides=4), LEATHER, 'spine', 'bow')
    for k in (-0.02, 0.02):
        f.add(box((x + 0.05 + k, y + 0.02, z1 + 0.07), (0.015, 0.015, 0.14)), '#e8e0c8', 'spine', 'bow')


def mattock(f, x, y, z0, z1):
    f.add(box((x, y, (z0 + z1) / 2), (0.045, 0.045, z1 - z0)), WOOD, 'weapon-r', 'mattock')
    f.add(box((x, y, z1), (0.09, 0.13, 0.09)), IRON, 'weapon-r', 'mattock')
    f.add(cone((x, y - 0.06, z1), (x, y - 0.26, z1 - 0.06), 0.045, sides=4), STEEL, 'weapon-r', 'mattock')
    f.add(box((x, y + 0.14, z1 - 0.01), (0.09, 0.15, 0.03)), STEEL, 'weapon-r', 'mattock')


def axe(f, x, y, z0, z1):
    f.add(box((x, y, (z0 + z1) / 2), (0.035, 0.035, z1 - z0)), WOOD, 'weapon-r', 'axe')
    f.add(box((x, y - 0.1, z1 - 0.06), (0.025, 0.18, 0.18), taper=0.75), STEEL, 'weapon-r', 'axe')


def eyes(f, x, y, z):
    for side in (1, -1):
        f.add(box((side * x, y, z), (0.022, 0.016, 0.018)), EYE, 'head')


def face(f, y, z, skin):
    f.add(cone((0, y + 0.015, z), (0, y - 0.035, z - 0.012), 0.024, sides=3), skin, 'head')
    eyes(f, 0.036, y - 0.004, z + 0.01)


def legs(f, hipx, hip, knee, ankle, r_thigh, r_knee, r_ankle, trousers, foot, foot_color):
    f.both(lambda: tube((hipx, 0, hip + 0.02), (hipx + 0.005, 0, knee - 0.01), r_thigh, r_knee), trousers, 'thigh')
    f.both(lambda: tube((hipx + 0.005, 0, knee + 0.01), (hipx + 0.005, 0, ankle), r_knee, r_ankle), trousers, 'shin')
    fx, fy, fz = foot
    f.both(lambda: box((hipx + 0.005, -fy / 2 + 0.05, fz / 2), (fx, fy, fz), taper=0.8), foot_color, 'shin')


def joints(f, hip, knee, hipx, neck, sx, sz, ex, ez, hx, hy, hz, spine, top):
    f.pivot('spine', (0, 0, spine))
    f.pivot('head', (0, 0, neck))
    for side, name in ((1, 'l'), (-1, 'r')):
        f.pivot(f'thigh-{name}', (side * hipx, 0, hip))
        f.pivot(f'shin-{name}', (side * hipx, 0, knee))
        f.pivot(f'arm-{name}', (side * sx, 0, sz))
        f.pivot(f'fore-{name}', (side * (ex + 0.01), 0, ez))
        f.pivot(f'grip-{name}', (side * (ex + 0.01), 0, ez))
        f.pivot(f'weapon-{name}', (side * hx, hy, hz))
    f.pivot('top', (0, 0, top))


def man():
    f = Figure('man')
    hip, knee, ankle, hipx = 0.92, 0.5, 0.09, 0.095
    sx, sz, ex, ez, hx, hy, hz = 0.235, 1.43, 0.285, 1.12, 0.27, -0.27, 1.08
    legs(f, hipx, hip, knee, ankle, 0.086, 0.063, 0.047, TROUSERS, (0.11, 0.2, 0.095), BOOT)
    f.add(shell([ring(0.72, 0.2, 0.14), ring(0.93, 0.165, 0.115), ring(1.01, 0.165, 0.11)]), SHADE, 'root')
    f.add(shell([ring(0.99, 0.178, 0.122), ring(1.05, 0.175, 0.12)], cap_start=False, cap_end=False), LEATHER, 'root')
    f.add(shell([ring(1.0, 0.165, 0.11), ring(1.25, 0.215, 0.14), ring(1.43, 0.24, 0.14), ring(1.49, 0.11, 0.09)]), MAIN, 'spine')
    f.add(tube((0, 0, 1.46), (0, 0, 1.55), 0.052, 0.05), SKIN_MAN, 'spine')
    f.add(blob((0, -0.005, 1.63), (0.1, 0.105, 0.115), 1), SKIN_MAN, 'head')
    face(f, -0.105, 1.64, SKIN_MAN)
    bent_arms(f, sx, sz, ex, ez, hx, hy, hz, 0.064, 0.047, SHADE, SKIN_MAN)
    # A helm: a steel dome, a brim and a nasal. A hood with a short mantle. Hair, a felt cap, long hair, a beard.
    f.add(blob((0, 0.004, 1.685), (0.118, 0.122, 0.085), 1), STEEL, 'head', 'helm')
    f.add(shell([ring(1.66, 0.126, 0.13), ring(1.69, 0.122, 0.126)], cap_start=False, cap_end=False), IRON, 'head', 'helm')
    f.add(box((0, -0.116, 1.645), (0.018, 0.016, 0.075)), STEEL, 'head', 'helm')
    f.add(blob((0, 0.045, 1.655), (0.135, 0.13, 0.14), 1), SHADE, 'head', 'hood')
    f.add(shell([ring(1.4, 0.23, 0.15), ring(1.52, 0.085, 0.085)], cap_start=False, cap_end=False), SHADE, 'spine', 'hood')
    f.add(blob((0, 0.02, 1.69), (0.11, 0.115, 0.08), 1), HAIR_BROWN, 'head', 'hair')
    f.add(shell([ring(1.685, 0.125, 0.13), ring(1.74, 0.095, 0.1), ring(1.755, 0.03, 0.03)]), LEATHER, 'head', 'cap')
    f.add(blob((0, 0.022, 1.688), (0.112, 0.117, 0.083), 1), HAIR_AUBURN, 'head', 'long')
    f.add(box((0, 0.1, 1.53), (0.19, 0.06, 0.28), taper=0.8), HAIR_AUBURN, 'head', 'long')
    f.add(shell([ring(1.57, 0.075, 0.05, -0.07), ring(1.47, 0.045, 0.035, -0.095), ring(1.44, 0.008, 0.008, -0.1)], sides=4), HAIR_DARK, 'head', 'beard')
    # A long skirt and apron, a cloak.
    f.add(shell([ring(0.13, 0.255, 0.22), ring(0.55, 0.215, 0.18), ring(1.0, 0.17, 0.115)], sides=6, cap_start=False, cap_end=False), SHADE, 'root', 'skirt')
    f.add(box((0, -0.19, 0.6), (0.17, 0.02, 0.62), taper=0.75, rotation=Matrix.Rotation(math.radians(-6), 4, 'X')), '#d8d0bc', 'root', 'skirt')
    f.add(box((0, 0.15, 1.04), (0.42, 0.035, 0.84), taper=0.7), DARK, 'spine', 'cloak')
    spear(f, -hx, hy, 0.12, 2.3)
    axe(f, -hx, hy, 0.82, 1.62)
    bow(f, hx, hy, 1.15, 1.45)
    quiver(f, -0.03, 0.17, 0.98, 1.45)
    joints(f, hip, knee, hipx, 1.54, sx, sz, ex, ez, hx, hy, hz, 0.95, 1.75)
    return f


def elf():
    f = Figure('elf')
    hip, knee, ankle, hipx = 1.01, 0.55, 0.09, 0.085
    sx, sz, ex, ez, hx, hy, hz = 0.195, 1.52, 0.245, 1.19, 0.23, -0.29, 1.15
    legs(f, hipx, hip, knee, ankle, 0.074, 0.055, 0.04, TROUSERS, (0.095, 0.19, 0.095), '#4a3b28')
    f.add(shell([ring(0.74, 0.19, 0.13), ring(1.02, 0.142, 0.098), ring(1.1, 0.142, 0.096)]), SHADE, 'root')
    f.add(shell([ring(1.08, 0.155, 0.108), ring(1.14, 0.152, 0.106)], cap_start=False, cap_end=False), LEATHER, 'root')
    f.add(shell([ring(1.1, 0.142, 0.096), ring(1.34, 0.175, 0.115), ring(1.51, 0.188, 0.108), ring(1.58, 0.075, 0.07)]), MAIN, 'spine')
    f.add(tube((0, 0, 1.55), (0, 0, 1.65), 0.045, 0.043), SKIN_ELF, 'spine')
    f.add(blob((0, -0.005, 1.72), (0.09, 0.097, 0.112), 1), SKIN_ELF, 'head')
    face(f, -0.098, 1.73, SKIN_ELF)
    for side in (1, -1):
        f.add(cone((side * 0.082, 0, 1.73), (side * 0.14, 0.02, 1.795), 0.025, sides=4), SKIN_ELF, 'head')
    bent_arms(f, sx, sz, ex, ez, hx, hy, hz, 0.054, 0.04, SHADE, SKIN_ELF)
    # A tall leaf-shaped helm, long fair hair, or a pointed hood.
    f.add(blob((0, 0.004, 1.778), (0.104, 0.11, 0.075), 1), '#b9a86a', 'head', 'helm')
    f.add(cone((0, 0.01, 1.82), (0, 0.075, 1.99), 0.05, sides=4), '#b9a86a', 'head', 'helm')
    f.add(box((0, 0.105, 1.63), (0.17, 0.035, 0.24), taper=0.8), HAIR_FAIR, 'head', 'helm')
    f.add(blob((0, 0.02, 1.785), (0.102, 0.108, 0.072), 1), HAIR_FAIR, 'head', 'long')
    f.add(box((0, 0.095, 1.57), (0.19, 0.055, 0.42), taper=0.75), HAIR_FAIR, 'head', 'long')
    f.add(blob((0, 0.045, 1.742), (0.125, 0.122, 0.135), 1), SHADE, 'head', 'hood')
    f.add(cone((0, 0.09, 1.8), (0, 0.19, 1.93), 0.06, sides=5), SHADE, 'head', 'hood')
    f.add(shell([ring(1.49, 0.2, 0.13), ring(1.62, 0.07, 0.07)], cap_start=False, cap_end=False), SHADE, 'spine', 'hood')
    f.add(shell([ring(0.14, 0.215, 0.18), ring(0.6, 0.18, 0.15), ring(1.09, 0.146, 0.1)], sides=6, cap_start=False, cap_end=False), SHADE, 'root', 'skirt')
    f.add(box((0, 0.135, 1.08), (0.36, 0.03, 0.9), taper=0.68), DARK, 'spine', 'cloak')
    spear(f, -hx, hy, 0.1, 2.4)
    axe(f, -hx, hy, 0.88, 1.7)
    bow(f, hx, hy, 1.22, 1.65)
    quiver(f, -0.03, 0.155, 1.06, 1.55)
    joints(f, hip, knee, hipx, 1.63, sx, sz, ex, ez, hx, hy, hz, 1.05, 1.85)
    return f


def dwarf():
    f = Figure('dwarf')
    hip, knee, ankle, hipx = 0.54, 0.3, 0.09, 0.12
    sx, sz, ex, ez, hx, hy, hz = 0.285, 0.99, 0.345, 0.74, 0.3, -0.28, 0.72
    legs(f, hipx, hip, knee, ankle, 0.11, 0.09, 0.075, TROUSERS, (0.15, 0.24, 0.11), BOOT)
    f.add(shell([ring(0.4, 0.27, 0.19), ring(0.58, 0.25, 0.17), ring(0.66, 0.245, 0.165)]), SHADE, 'root')
    f.add(shell([ring(0.62, 0.265, 0.185), ring(0.7, 0.26, 0.18)], cap_start=False, cap_end=False), '#8a6a2c', 'root')
    f.add(shell([ring(0.64, 0.245, 0.165), ring(0.85, 0.295, 0.19), ring(0.99, 0.285, 0.175), ring(1.07, 0.12, 0.1)]), MAIN, 'spine')
    f.add(blob((0, -0.01, 1.18), (0.12, 0.125, 0.125), 1), SKIN_DWARF, 'head')
    f.add(cone((0, -0.115, 1.205), (0, -0.175, 1.17), 0.038, sides=4), SKIN_DWARF, 'head')
    eyes(f, 0.046, -0.128, 1.2)
    bent_arms(f, sx, sz, ex, ez, hx, hy, hz, 0.092, 0.07, SHADE, SKIN_DWARF)
    for side in (1, -1):
        f.add(box((side * 0.062, -0.127, 1.145), (0.1, 0.035, 0.032), rotation=Matrix.Rotation(math.radians(side * -16), 4, 'Y')), HAIR_AUBURN, 'head')
    # Every dwarf is bearded; some are grey.
    beard = lambda dy, k, z_low: shell([ring(1.16, 0.11 * k, 0.05 * k, -0.095 - dy), ring(1.02, 0.155 * k, 0.07 * k, -0.13 - dy),
                                         ring(0.86, 0.1 * k, 0.05 * k, -0.19 - dy), ring(z_low, 0.012, 0.012, -0.2 - dy)], sides=5)
    f.add(beard(0, 1.0, 0.74), HAIR_AUBURN, 'head', 'beard')
    f.add(beard(0.012, 1.06, 0.72), HAIR_GREY, 'head', 'hair')
    f.add(blob((0, -0.005, 1.255), (0.145, 0.15, 0.1), 1), STEEL, 'head', 'helm')
    f.add(shell([ring(1.22, 0.155, 0.16), ring(1.265, 0.15, 0.155)], cap_start=False, cap_end=False), '#8a6a2c', 'head', 'helm')
    f.add(box((0, 0, 1.355), (0.035, 0.27, 0.035)), '#8a6a2c', 'head', 'helm')
    f.add(blob((0, 0.05, 1.21), (0.16, 0.155, 0.155), 1), SHADE, 'head', 'hood')
    f.add(cone((0, 0.09, 1.3), (0, 0.2, 1.46), 0.085, sides=5), SHADE, 'head', 'hood')
    f.add(shell([ring(0.96, 0.31, 0.2), ring(1.1, 0.12, 0.11)], cap_start=False, cap_end=False), SHADE, 'spine', 'hood')
    f.add(shell([ring(1.24, 0.14, 0.145), ring(1.33, 0.1, 0.105), ring(1.35, 0.03, 0.03)]), LEATHER, 'head', 'cap')
    f.add(box((0, 0.2, 0.72), (0.56, 0.04, 0.62), taper=0.72), DARK, 'spine', 'cloak')
    mattock(f, -hx, hy, 0.46, 1.42)
    axe(f, -hx, hy, 0.5, 1.28)
    bow(f, hx, hy, 0.75, 0.95)
    quiver(f, -0.03, 0.21, 0.66, 1.02)
    joints(f, hip, knee, hipx, 1.07, sx, sz, ex, ez, hx, hy, hz, 0.6, 1.32)
    return f


def goblin():
    f = Figure('goblin')
    hip, knee, ankle, hipx = 0.58, 0.33, 0.08, 0.11
    sx, sz, ex, ez, hx, hy, hz = 0.215, 0.99, 0.3, 0.72, 0.27, -0.34, 0.66
    legs(f, hipx, hip, knee, ankle, 0.068, 0.047, 0.037, SKIN_GOBLIN, (0.11, 0.22, 0.07), '#3b3f2a')
    f.add(shell([ring(0.42, 0.175, 0.13), ring(0.6, 0.145, 0.105), ring(0.66, 0.14, 0.1)]), SHADE, 'root')
    # Hunched: the back leans forward as it rises, and the head hangs out ahead of it.
    f.add(shell([ring(0.62, 0.14, 0.1), ring(0.82, 0.19, 0.135, -0.015), ring(0.98, 0.215, 0.14, -0.065),
                 ring(1.07, 0.1, 0.09, -0.11)]), MAIN, 'spine')
    f.add(blob((0, -0.17, 1.14), (0.13, 0.13, 0.12), 1), SKIN_GOBLIN, 'head')
    f.add(cone((0, -0.28, 1.15), (0, -0.37, 1.1), 0.042, sides=4), SKIN_GOBLIN, 'head')
    for side in (1, -1):
        f.add(cone((side * 0.11, -0.15, 1.15), (side * 0.3, -0.08, 1.25), 0.048, sides=4), SKIN_GOBLIN, 'head')
        f.add(box((side * 0.05, -0.285, 1.17), (0.04, 0.02, 0.028)), '#e6d36a', 'head')
    bent_arms(f, sx, sz, ex, ez, hx, hy, hz, 0.058, 0.047, SKIN_GOBLIN, SKIN_GOBLIN)
    f.add(blob((0, -0.16, 1.215), (0.14, 0.14, 0.075), 1), IRON, 'head', 'helm')
    f.add(cone((0, -0.14, 1.27), (0, -0.08, 1.38), 0.035, sides=4), IRON, 'head', 'helm')
    f.add(blob((0, -0.11, 1.16), (0.155, 0.14, 0.14), 1), DARK, 'head', 'hood')
    f.add(box((0, 0.11, 0.86), (0.36, 0.035, 0.5), taper=0.8, rotation=Matrix.Rotation(math.radians(14), 4, 'X')), DARK, 'spine', 'cloak')
    f.add(box((-hx, hy, 0.95), (0.033, 0.033, 1.3)), WOOD, 'weapon-r', 'spear')
    f.add(cone((-hx, hy, 1.6), (-hx + 0.05, hy, 1.82), 0.055, sides=3), IRON, 'weapon-r', 'spear')
    f.add(cone((-hx, hy - 0.02, 1.62), (-hx, hy - 0.11, 1.55), 0.028, sides=3), IRON, 'weapon-r', 'spear')
    mattock(f, -hx, hy, 0.4, 1.15)
    axe(f, -hx, hy, 0.45, 1.15)
    bow(f, hx, hy, 0.72, 0.9)
    quiver(f, -0.03, 0.12, 0.7, 1.02)
    joints(f, hip, knee, hipx, 1.05, sx, sz, ex, ez, hx, hy, hz, 0.63, 1.27)
    return f


def hobbit():
    f = Figure('hobbit')
    hip, knee, ankle, hipx = 0.4, 0.23, 0.065, 0.085
    sx, sz, ex, ez, hx, hy, hz = 0.165, 0.73, 0.215, 0.55, 0.2, -0.19, 0.53
    legs(f, hipx, hip, knee, ankle, 0.075, 0.055, 0.042, '#5d4a33', (0.11, 0.21, 0.065), SKIN_HOBBIT)
    f.add(shell([ring(0.36, 0.14, 0.11), ring(0.47, 0.155, 0.125)]), '#5d4a33', 'root')
    f.add(shell([ring(0.45, 0.16, 0.135), ring(0.58, 0.17, 0.145, -0.01), ring(0.74, 0.155, 0.1), ring(0.79, 0.07, 0.065)]), MAIN, 'spine')
    f.add(shell([ring(0.45, 0.168, 0.142), ring(0.49, 0.172, 0.146)], cap_start=False, cap_end=False), LEATHER, 'spine')
    f.add(blob((0, -0.008, 0.905), (0.11, 0.112, 0.115), 1), SKIN_HOBBIT, 'head')
    face(f, -0.112, 0.905, SKIN_HOBBIT)
    bent_arms(f, sx, sz, ex, ez, hx, hy, hz, 0.052, 0.04, '#e6dcc3', SKIN_HOBBIT)
    f.add(blob((0, 0.012, 0.975), (0.128, 0.132, 0.09), 1), HAIR_BROWN, 'head', 'hair')
    f.add(blob((0, 0.085, 0.905), (0.12, 0.07, 0.09), 1), HAIR_BROWN, 'head', 'hair')
    # A straw hat.
    f.add(shell([ring(0.975, 0.2, 0.205), ring(0.99, 0.195, 0.2)], cap_start=False, cap_end=False), '#cfae62', 'head', 'cap')
    f.add(shell([ring(0.985, 0.115, 0.118), ring(1.06, 0.095, 0.098), ring(1.075, 0.02, 0.02)]), '#cfae62', 'head', 'cap')
    # A bonnet's long hair, a skirt and apron.
    f.add(blob((0, 0.015, 0.972), (0.122, 0.128, 0.09), 1), HAIR_AUBURN, 'head', 'long')
    f.add(box((0, 0.1, 0.83), (0.2, 0.065, 0.22), taper=0.85), HAIR_AUBURN, 'head', 'long')
    f.add(blob((0, 0.11, 1.0), (0.065, 0.065, 0.06), 1), HAIR_AUBURN, 'head', 'long')
    f.add(shell([ring(0.09, 0.215, 0.19), ring(0.3, 0.19, 0.165), ring(0.47, 0.165, 0.14)], sides=6, cap_start=False, cap_end=False), SHADE, 'root', 'skirt')
    f.add(box((0, -0.175, 0.31), (0.16, 0.018, 0.32), taper=0.72, rotation=Matrix.Rotation(math.radians(-8), 4, 'X')), '#d8d0bc', 'root', 'skirt')
    spear(f, -hx, hy, 0.06, 1.2)
    axe(f, -hx, hy, 0.38, 0.88)
    bow(f, hx, hy, 0.56, 0.75)
    quiver(f, -0.02, 0.13, 0.5, 0.75)
    joints(f, hip, knee, hipx, 0.8, sx, sz, ex, ez, hx, hy, hz, 0.45, 1.02)
    return f


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = argv[argv.index('--out') + 1] if '--out' in argv else 'out/models'
    os.makedirs(out, exist_ok=True)
    reset_scene()
    mats = []
    for name in ('tint', 'fixed'):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)
        bsdf.inputs['Roughness'].default_value = 0.85
        bsdf.inputs['Metallic'].default_value = 0.0
        mats.append(m)
    for build in (man, elf, dwarf, goblin, hobbit):
        build().build(mats)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(out, 'crowd.glb'), export_format='GLB', export_normals=False, export_texcoords=False,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
        export_yup=True, export_animations=False)


main()
