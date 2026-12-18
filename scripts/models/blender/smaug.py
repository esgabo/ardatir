"""Smaug (#266): built, rigged, animated and exported.

    blender --background --python scripts/models/blender/smaug.py -- [--out <glb>] [--blend <file>] [--struck]

Writes `assets/characters/smaug/smaug.blend` and the raw export `out/models/smaug.glb`;
`npm run model:pack` then compresses it into assets/ (docs/MODELS.md). The rig and its clips are
`dragon_rig.py`.

`--struck` writes `out/models/smaug-struck.glb` instead: the same dragon with Bard's black arrow
standing in the bare patch (chapter 14, #299), which the staging swaps in with `becomes` as it
strikes. It has only the clips he is seen in from there (`STRUCK_CLIPS`), and its source is this script.

From The Hobbit, chapters 12 and 14, in our own words: a huge red-gold dragon with wings like an
immense bat's and a long tail; he has forelegs (chapter 14 speaks of one), so four legs and two
wings; lying long on the treasure has crusted the pale underside of him with gems and pieces of
gold, all but one bare patch in the hollow of the left side of his breast, which is where the black
arrow goes in; he breathes fire, and feigning sleep he lies with one eye open a slit. Everything
else is our own, and chosen:

- **His colours.** A deep red hide lighter and more golden along the flanks, a ridge of gold spines
  from neck to tail, dark wine-red wing membranes, ivory horns, a pale gold belly; rubies,
  emeralds, sapphires and white stones set among coins. The bare patch is a small ragged hollow of
  dull skin in the breast, the jewels close round it, so that it reads as a gap in all that glitter.
- **His shape.** A long narrow head with two swept-back horns and a frill of spines at the jaw, a
  long neck carried in an S, a low heavy body, a tail ending in a flat spearhead. No film, series
  or published drawing was looked at, and he is not the two-legged wyvern of the films.
- **His size.** He cannot be true to size on a tile 14 units across, so he is made to **fill about
  a third of the scene** (Gabriel, #242): the tile is seen corner on, so that is about half its
  width nose to tail. He is some two and a quarter times as long as he stands tall, and drawn by
  content at `scale: 3.5`, between six and seven units from nose to tail and about eight from wing
  tip to wing tip.

Low-poly and flat-shaded. Cloth-like hide and one metal (the gold) as every figure; his eyes shine
by themselves, and his fire is two `glow-fire` materials on bones scaled to nothing in every clip
but `fight` and `fly-fire`.
"""

import json
import math
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import dragon_rig as rig  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]

lp.reset_scene()  # before any material: a reset would delete them

HIDE = lp.material('hide', '#a4301c')          # deep red
FLANK = lp.material('flank', '#bf4a1e')        # towards gold
RIDGE = lp.material('ridge', '#dc942c')        # the spines along his back
BELLY = lp.material('belly', '#e4c493')        # his long pale belly
BELLY2 = lp.material('belly2', '#d3ac76')
MEMBRANE = lp.material('membrane', '#70201a')
MEMBRANE2 = lp.material('membrane2', '#8a2a1c')
HORN = lp.material('horn', '#e6d2a4')
CLAW = lp.material('claw', '#2b1d18')
MOUTH = lp.material('mouth', '#4a1410')
TOOTH = lp.material('tooth', '#efe6cf')
BARE = lp.material('bare', '#7d5a50')          # the bare patch: naked skin, dull beside the gems
SHAFT = lp.material('shaft', '#17130f')        # the black arrow's, and its fletching (`--struck`)
FLETCH = lp.material('fletch', '#e9e2cf')
RUBY = lp.material('ruby', '#c0203a')
EMERALD = lp.material('emerald', '#1f9e5a')
SAPPHIRE = lp.material('sapphire', '#2f5fd0')
DIAMOND = lp.material('diamond', '#eaf4ff')
GOLD = lp.material('gold', '#e8b530', **lp.METAL)


def shining(name, colour, strength):
    """A colour that shines by itself. A `glow-*` one is left out of the joining (bake.ts), and a
    `glow-fire*` one casts no shadow (models.ts)."""
    mat = lp.material(name, colour, roughness=0.95)
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Emission Color'].default_value = (*lp.srgb(colour), 1.0)
    bsdf.inputs['Emission Strength'].default_value = strength
    return mat


EYE = shining('eye', '#ff8418', 1.0)
FIRE = shining('glow-fire-outer', '#ff5a10', 1.0)
FIRE_CORE = shining('glow-fire-core', '#ffc52a', 1.0)

X = Vector((1, 0, 0))
Z = Vector((0, 0, 1))

J = {name: Vector((0, *at)) for name, at in {
    'hips': (0.75, 1.14), 'mid': (0.22, 1.18), 'chest': (-0.32, 1.25), 'neck': (-0.72, 1.42),
    'neck_b': (-1.04, 1.82), 'neck_c': (-1.22, 2.24), 'head': (-1.46, 2.52), 'nose': (-2.38, 2.47),
    'jaw': (-1.56, 2.40), 'chin': (-2.26, 2.31),
    'mouth': (-2.24, 2.40), 'flame_mid': (-3.45, 2.40), 'flame_end': (-4.95, 2.40),
    't1': (1.28, 0.93), 't2': (1.79, 0.68), 't3': (2.31, 0.47), 't4': (2.85, 0.32),
    't5': (3.42, 0.22), 't6': (4.10, 0.17),
}.items()}
for _side, _s in rig.SIDES:
    for _name, (_x, _y, _z) in {
        'eye': (0.232, -1.76, 2.66), 'eye_up': (0.232, -1.76, 2.76),
        'shoulder': (0.34, -0.26, 1.62), 'elbow': (0.60, 0.52, 2.18), 'wrist': (0.68, -0.40, 2.40),
        'wingfinger1_tip': (0.80, 1.50, 2.10), 'wingfinger2_tip': (0.86, 1.34, 1.55),
        'wingfinger3_tip': (0.82, 0.80, 1.18),
    }.items():
        J[f'{_name}.{_s}'] = Vector((_x * _side, _y, _z))
    _leg = _s.lower()
    J[f'top.f{_leg}'] = Vector((0.42 * _side, -0.36, 1.20))
    J[f'mid.f{_leg}'] = Vector((0.66 * _side, -0.08, 0.68))
    J[f'low.f{_leg}'] = Vector((0.64 * _side, -0.44, 0.17))
    J[f'toe.f{_leg}'] = Vector((0.66 * _side, -0.80, 0.05))
    J[f'top.h{_leg}'] = Vector((0.44 * _side, 0.76, 1.10))
    J[f'mid.h{_leg}'] = Vector((0.72 * _side, 0.38, 0.68))
    J[f'low.h{_leg}'] = Vector((0.66 * _side, 0.86, 0.20))
    J[f'toe.h{_leg}'] = Vector((0.68 * _side, 0.46, 0.05))


# --- the long body: tail, trunk and neck as one tube along the bones ------------------------------

# (y, z, half-width, half-depth) from the tail's tip to the base of the skull
SPINE = [
    (4.10, 0.17, 0.035, 0.035),
    (3.42, 0.22, 0.10, 0.10),
    (2.85, 0.32, 0.15, 0.15),
    (2.31, 0.47, 0.20, 0.20),
    (1.79, 0.68, 0.26, 0.26),
    (1.28, 0.93, 0.35, 0.35),
    (0.88, 1.10, 0.49, 0.45),
    (0.45, 1.16, 0.53, 0.50),
    (0.05, 1.18, 0.54, 0.52),
    (-0.34, 1.25, 0.60, 0.58),
    (-0.68, 1.40, 0.45, 0.46),
    (-0.90, 1.63, 0.33, 0.35),
    (-1.06, 1.86, 0.27, 0.28),
    (-1.15, 2.08, 0.235, 0.24),
    (-1.26, 2.29, 0.215, 0.22),
    (-1.46, 2.51, 0.21, 0.21),
]
CHAIN_JOINTS = ['t6', 't5', 't4', 't3', 't2', 't1', 'hips', 'mid', 'chest', 'neck', 'neck_b', 'neck_c', 'head']
CHAIN_BONES = [*reversed(rig.TAIL), 'body', 'spine', 'chest', *rig.NECK]


def chain_weights(co, blend=0.4):
    """Weights along the backbone: the bone of the nearest stretch, shared with its neighbour within
    `blend` of the joint between them."""
    points = [J[n] for n in CHAIN_JOINTS]
    best, s = 1e9, 0.0
    for i, (a, b) in enumerate(zip(points, points[1:])):
        ab = b - a
        t = min(1.0, max(0.0, (co - a).dot(ab) / ab.length_squared))
        d = (co - (a + ab * t)).length
        if d < best:
            best, s = d, i + t
    k = round(s)
    if 0 < k < len(CHAIN_BONES) and abs(s - k) < blend:
        f = (s - k + blend) / (2 * blend)
        return {CHAIN_BONES[k - 1]: 1 - f, CHAIN_BONES[k]: f}
    return {CHAIN_BONES[min(len(CHAIN_BONES) - 1, int(s))]: 1.0}


def ring_frame(i):
    """(centre, side, dorsal, rx, rz) of ring `i` of the backbone."""
    y, z, rx, rz = SPINE[i]
    before, after = SPINE[max(0, i - 1)], SPINE[min(len(SPINE) - 1, i + 1)]
    tangent = Vector((0, after[0] - before[0], after[1] - before[1])).normalized()
    return Vector((0, y, z)), X, tangent.cross(X), rx, rz


def frame_at(s):
    """The same between rings: `s` is a ring's number and a share of the way to the next."""
    i = min(len(SPINE) - 2, int(s))
    f = s - i
    (c0, _, v0, rx0, rz0), (c1, _, v1, rx1, rz1) = ring_frame(i), ring_frame(i + 1)
    return c0.lerp(c1, f), X, v0.lerp(v1, f).normalized(), rx0 + (rx1 - rx0) * f, rz0 + (rz1 - rz0) * f


def surface(s, a, out=1.0):
    """The point of the backbone's skin at `s`, `a` radians round from the middle of the belly towards
    his left, and the way out from it there."""
    c, u, v, rx, rz = frame_at(s)
    p = c + u * (rx * out * math.sin(a)) - v * (rz * out * math.cos(a))
    n = (u * (math.sin(a) / rx) - v * (math.cos(a) / rz)).normalized()
    return p, n


def strip(s_values, a_values, out, pick, hole=None, warp=None):
    """A skin over the backbone, one bmesh per material: `pick(s, a)`, at the middle of a face, says
    which. `hole` (s0, s1, a0, a1) is left open; `warp` moves some corners elsewhere on the skin."""
    meshes = {}
    for s0, s1 in zip(s_values, s_values[1:]):
        for a0, a1 in zip(a_values, a_values[1:]):
            s_mid, a_mid = (s0 + s1) / 2, (a0 + a1) / 2
            if hole and hole[0] < s_mid < hole[1] and hole[2] < a_mid < hole[3]:
                continue
            mat = pick(s_mid, a_mid)
            bm, seen = meshes.setdefault(mat.name, (bmesh.new(), {}))

            def vert(s, a):
                key = (round(s, 4), round(a, 4))
                if key not in seen:
                    seen[key] = bm.verts.new(surface(*(warp or {}).get((s, a), (s, a)), out)[0])
                return seen[key]

            bm.faces.new((vert(s0, a0), vert(s0, a1), vert(s1, a1), vert(s1, a0)))
    return meshes


def steps(first, last, n):
    return [first + (last - first) * i / n for i in range(n + 1)]


def with_lines(values, lines):
    """`values` and `lines` in order, a value that nearly repeats a line giving way to it."""
    return sorted([v for v in values if all(abs(v - line) > 0.02 for line in lines)] + list(lines))


def backbone():
    """The tube itself: deep red above, a lighter band along the flanks."""
    sides = 12
    # open behind the bare hollow, well clear of its rim: the belly covers the edge of the opening
    hole = (BARE_S[0] - 0.15, BARE_S[1] + 0.15, BARE_A[0] - math.radians(4), BARE_A[1] + math.radians(4))
    a = with_lines(steps(0, 2 * math.pi, sides), hole[2:])
    s = with_lines(steps(0, len(SPINE) - 1, 2 * (len(SPINE) - 1)), hole[:2])
    mats = {HIDE.name: HIDE, FLANK.name: FLANK}
    meshes = strip(s, a, 1.0, lambda _, a: FLANK if int(a / (2 * math.pi / sides)) in (2, 3, 8, 9) else HIDE, hole)
    parts = []
    for name, (bm, _) in meshes.items():
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        parts.append(lp.Part(f'back.{name}', lp.jitter(bm, 0.012, 3), mats[name], chain_weights))
    return parts


# The bare patch: a hollow on the front of his left breast, ahead of the foreleg. The belly is left
# open there, from BARE_S[0] to BARE_S[1] along him and BARE_A[0] to BARE_A[1] round, and a shallow
# cup of naked skin closes the opening.
BARE_S = (10.0, 10.95)
BARE_A = (math.radians(24), math.radians(62))
BARE_MID = (sum(BARE_S) / 2, sum(BARE_A) / 2)
BELLY_OUT = 1.045
BELLY_S = with_lines(steps(5.0, 14.0, 22), BARE_S)
BELLY_A = with_lines(steps(-math.radians(72), math.radians(72), 6), BARE_A)


def from_middle(s, a, k):
    """(s, a) moved to `k` times as far from the middle of the patch."""
    return BARE_MID[0] + (s - BARE_MID[0]) * k, BARE_MID[1] + (a - BARE_MID[1]) * k


def bare_rim():
    """The corners of the belly round the opening, in order, and where each is moved to: corners cut
    and edges uneven, so that the gap is ragged and not a window."""
    ss = [s for s in BELLY_S if BARE_S[0] <= s <= BARE_S[1]]
    aa = [a for a in BELLY_A if BARE_A[0] <= a <= BARE_A[1]]
    loop = ([(ss[0], a) for a in aa[:-1]] + [(s, aa[-1]) for s in ss[:-1]] +
            [(ss[-1], a) for a in aa[:0:-1]] + [(s, aa[0]) for s in ss[:0:-1]])
    ragged = lp.seeded(8)
    warp = {}
    for s, a in loop:
        corner = s in BARE_S and a in BARE_A
        warp[(s, a)] = from_middle(s, a, 0.76 if corner else ragged.uniform(0.9, 1.1))
    return loop, warp


def belly():
    """The pale underside, in bands, from under the hips to the throat, open at the bare hollow."""
    def band(s, _):
        return BELLY if int((s - 5.0) / (9.0 / 22)) % 2 == 0 else BELLY2

    hole = (*BARE_S, *BARE_A)
    meshes = strip(BELLY_S, BELLY_A, BELLY_OUT, band, hole, bare_rim()[1])
    mats = {BELLY.name: BELLY, BELLY2.name: BELLY2}
    return [lp.Part(f'belly.{name}', bm, mats[name], chain_weights) for name, (bm, _) in meshes.items()]


def patch():
    """Bare skin in the hollow: a cup from the belly's opening down to a floor under the scales."""
    loop, warp = bare_rim()
    bm = bmesh.new()
    rim = [bm.verts.new(surface(*warp[at], BELLY_OUT)[0]) for at in loop]
    floor = [bm.verts.new(surface(*from_middle(*warp[at], 0.55), 0.86)[0]) for at in loop]
    centre = bm.verts.new(surface(*BARE_MID, 0.82)[0])
    for i in range(len(loop)):
        j = (i + 1) % len(loop)
        bm.faces.new((rim[i], rim[j], floor[j], floor[i]))
        bm.faces.new((floor[i], floor[j], centre))
    # an open cup: see that it faces out of him
    bm.normal_update()
    out = surface(*BARE_MID)[1]
    if sum(f.normal.dot(out) for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return [lp.Part('bare', bm, BARE, chain_weights)]


ARROW_LEAN = (-0.4, 0, -0.29)   # from straight out of the breast towards the bow below him
ARROW_OUT = 0.92   # how much of the arrow stands out of him, in metres of his own


def black_arrow():
    """Bard's black arrow, sunk in the bare patch: a black shaft and pale fletching, as on his string
    (lakemen.py), and half as big again as it is there, so that it reads on a phone."""
    root, out = surface(*BARE_MID, 0.80)
    out = (out + Vector(ARROW_LEAN)).normalized()
    end = root + out * ARROW_OUT
    on_chest = chain_weights(root)
    rigid = lambda _: on_chest
    u = out.orthogonal().normalized()
    w = out.cross(u)
    parts = [lp.Part('arrow.shaft', lp.limb(root, end, [0.034, 0.034], sides=6), SHAFT, rigid)]
    for k in range(3):
        a = 2 * math.pi * k / 3
        side = u * math.cos(a) + w * math.sin(a)
        across = out.cross(side)
        parts.append(lp.Part(f'arrow.vane{k}', lp.prism(end - out * 0.32, out, across, side,
                                                        [(0.0, 0.0), (0.07, 0.12), (0.31, 0.12), (0.27, 0.0)], 0.013),
                             FLETCH, rigid))
    return parts


def gem(p, out, r, squash):
    """A cut stone, or (flat) a coin, lying on the skin at `p` facing `out`."""
    u = out.orthogonal().normalized()
    w = out.cross(u)
    bm = bmesh.new()
    top = bm.verts.new(p + out * r * squash)
    bottom = bm.verts.new(p - out * r * 0.4)
    ring = [bm.verts.new(p + u * r * math.cos(a) + w * r * math.sin(a)) for a in (math.pi * k / 2 for k in range(4))]
    for k in range(4):
        bm.faces.new((ring[k], ring[(k + 1) % 4], top))
        bm.faces.new((ring[(k + 1) % 4], ring[k], bottom))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def treasure():
    """Gems and coins stuck over his underside, close round the bare patch and never in it."""
    rnd = lp.seeded(21)
    stones = (RUBY, EMERALD, SAPPHIRE, DIAMOND)
    parts, placed = [], []

    def lay(p, out):
        placed.append(p)
        k = len(placed)
        if k % 2:
            parts.append(lp.Part(f'coin{k}', gem(p, out, rnd.uniform(0.060, 0.085), 0.45), GOLD, chain_weights))
        else:
            parts.append(lp.Part(f'gem{k}', gem(p, out, rnd.uniform(0.055, 0.092), 1.0), stones[(k // 2) % 4],
                                 chain_weights))

    # the crust stands close round the gap, so that it shows as one
    loop, warp = bare_rim()
    for at in loop:
        lay(*surface(*from_middle(*warp[at], 1.4), 1.055))
    clear_s, clear_a = 0.3, math.radians(11)
    for _ in range(4000):
        if len(placed) == 150:
            break
        s, a = rnd.uniform(5.3, 11.6), rnd.uniform(-math.radians(70), math.radians(70))
        p, out = surface(s, a, 1.055)
        in_gap = BARE_S[0] - clear_s < s < BARE_S[1] + clear_s and BARE_A[0] - clear_a < a < BARE_A[1] + clear_a
        if in_gap or any((p - q).length < 0.095 for q in placed):
            continue
        lay(p, out)
    return parts


def spines():
    """A ridge of gold blades down the back of the neck, the trunk and the tail."""
    parts = []
    for i in range(1, 29):
        s = 0.5 * i
        if s >= len(SPINE) - 1:
            break
        p, out = surface(s, math.pi, 0.98)
        back = -(frame_at(min(s + 0.3, len(SPINE) - 1))[0] - frame_at(s - 0.3)[0]).normalized()
        size = min(0.27, 0.05 + frame_at(s)[3] * 0.42)
        tip = p + (out * 0.85 + back * 0.6).normalized() * size
        bm = lp.cone(p, tip, size * 0.42, sides=4)
        bmesh.ops.scale(bm, vec=(0.35, 1, 1), verts=bm.verts)
        parts.append(lp.Part(f'spine{i}', bm, RIDGE, chain_weights))
    # the spearhead at the tail's end
    tip = J['t6']
    d = (tip - J['t5']).normalized()
    parts.append(lp.Part('spear', lp.prism(tip - d * 0.16, d, d.cross(X), X,
                                           [(0, 0.05), (0.20, 0.17), (0.56, 0.0), (0.20, -0.17), (0, -0.05)], 0.018),
                         RIDGE, rig.TAIL[-1]))
    return parts


# --- the head ------------------------------------------------------------------------------------

def tube(rings, sides=8):
    """A faceted tube along (y, z, half-width, half-height) rings, rear to front."""
    return lp.loft([((0, y, z), rx, rz) for y, z, rx, rz in rings], sides=sides, u=X, v=Z)


def head():
    parts = [
        lp.Part('skull', tube([(-1.36, 2.50, 0.18, 0.18), (-1.56, 2.58, 0.27, 0.22), (-1.78, 2.59, 0.25, 0.20),
                               (-2.00, 2.53, 0.165, 0.125), (-2.22, 2.50, 0.135, 0.105),
                               (-2.38, 2.49, 0.085, 0.075)], 9), HIDE, 'head'),
        lp.Part('jawbone', tube([(-1.50, 2.40, 0.17, 0.085), (-1.84, 2.35, 0.13, 0.060),
                                 (-2.26, 2.33, 0.065, 0.040)], 7), BELLY2, 'jaw'),
        lp.Part('gape', lp.box((0, -1.88, 2.405), (0.17, 0.66, 0.028)), MOUTH, 'jaw'),
        lp.Part('palate', lp.box((0, -1.88, 2.430), (0.16, 0.62, 0.020)), MOUTH, 'head'),
    ]
    for sgn, s in rig.SIDES:
        eye = J[f'eye.{s}']
        parts += [
            lp.Part(f'eye{sgn}', lp.blob(eye, (0.050, 0.068, 0.060), subdiv=1), EYE, 'head'),
            lp.Part(f'slit{sgn}', lp.box(eye + Vector((0.049 * sgn, -0.004, 0)), (0.014, 0.020, 0.092)), CLAW, 'head'),
            # the eyelid: rests over the top of the eye, and comes down the outer side to shut it
            lp.Part(f'lid{sgn}', lp.blob(eye + Vector((0, 0, 0.070)), (0.088, 0.096, 0.028), subdiv=1), HIDE,
                    f'lid.{s}'),
            # the brow: a ridge rooted in the skull before the eye, sweeping back over it
            lp.Part(f'brow{sgn}', lp.limb(eye + Vector((-0.060 * sgn, -0.10, 0.065)),
                                          eye + Vector((0.015 * sgn, 0.20, 0.140)), [0.065, 0.024], sides=4),
                    RIDGE, 'head'),
            lp.Part(f'nostril{sgn}', lp.blob((0.062 * sgn, -2.31, 2.556), (0.036, 0.048, 0.028), subdiv=1), CLAW,
                    'head'),
            # two long horns swept back
            lp.Part(f'horn{sgn}.0', lp.limb((0.14 * sgn, -1.55, 2.74), (0.25 * sgn, -1.16, 2.90),
                                            [0.075, 0.048], sides=6), HORN, 'head'),
            lp.Part(f'horn{sgn}.1', lp.cone((0.25 * sgn, -1.17, 2.90), (0.33 * sgn, -0.74, 2.90), 0.048, sides=6),
                    HORN, 'head'),
        ]
        # the frill at the hinge of the jaw
        for k, (x, dz, long) in enumerate(((0.20, 0.12, 0.40), (0.20, -0.02, 0.36), (0.13, -0.13, 0.28))):
            root = Vector((x * sgn, -1.52, 2.50 + dz))
            parts.append(lp.Part(f'frill{sgn}.{k}', lp.cone(root, root + Vector((0.20 * sgn, long, dz * 0.8)), 0.058,
                                                            sides=4), RIDGE, 'head'))
        for k in range(6):
            y = -2.24 + 0.115 * k
            x = (0.060 + 0.013 * k) * sgn
            long = 0.075 if k == 1 else 0.048
            parts.append(lp.Part(f'fang{sgn}.{k}', lp.cone((x, y, 2.45), (x, y - 0.008, 2.45 - long), 0.018, sides=4),
                                 TOOTH, 'head'))
            parts.append(lp.Part(f'tooth{sgn}.{k}', lp.cone((x * 0.86, y + 0.05, 2.375), (x * 0.86, y + 0.045, 2.425),
                                                            0.014, sides=4), TOOTH, 'jaw'))
    return parts


# --- the legs ------------------------------------------------------------------------------------

def paw(leg, wide):
    """A broad foot on the ground with three long claws ahead of it."""
    at = J[f'low.{leg}']
    rings = [((at.x, y, z), rx, rz) for y, z, rx, rz in [
        (at.y + 0.12, 0.10, wide * 0.70, 0.075), (at.y - 0.05, 0.12, wide, 0.11),
        (at.y - 0.24, 0.075, wide * 1.05, 0.070), (at.y - 0.34, 0.052, wide * 0.90, 0.048)]]
    parts = [lp.Part(f'paw.{leg}', lp.loft(rings, sides=7, u=X, v=Z), FLANK, f'paw.{leg}')]
    for k in range(3):
        x = at.x + (k - 1) * wide * 0.72
        y = at.y - 0.30
        parts.append(lp.Part(f'claw.{leg}.{k}', lp.cone((x, y, 0.075), (x + (k - 1) * 0.03, y - 0.20, 0.0), 0.035,
                                                        sides=4), CLAW, f'paw.{leg}'))
    return parts


def legs():
    parts = []
    for leg in rig.LEGS:
        fore = leg in rig.FORE
        top, mid, low = J[f'top.{leg}'], J[f'mid.{leg}'], J[f'low.{leg}']
        parent = 'chest' if fore else 'body'
        side = 1 if leg.endswith('l') else -1
        mass = (0.19, 0.27, 0.31) if fore else (0.23, 0.38, 0.38)
        parts.append(lp.Part(f'mass.{leg}', lp.jitter(lp.blob(top + Vector((0.03 * side, 0.02, -0.06)), mass, subdiv=2),
                                                      0.012, 31),
                             FLANK, lp.blend_weights([(top.z - 0.34, f'upper.{leg}'), (top.z + 0.12, parent)])))
        upper = [0.20, 0.17, 0.125] if fore else [0.26, 0.20, 0.135]
        lower = [0.125, 0.105, 0.095]
        parts += [
            lp.Part(f'upper.{leg}', lp.limb(top, mid, upper, sides=8), HIDE, f'upper.{leg}'),
            lp.Part(f'joint.{leg}', lp.blob(mid, (upper[-1],) * 3, subdiv=1), HIDE, f'lower.{leg}'),
            lp.Part(f'spur.{leg}', lp.cone(mid, mid + Vector((0.10 * side, 0.26 if fore else -0.24, 0.07)), 0.07,
                                           sides=4), RIDGE, f'lower.{leg}'),
            lp.Part(f'lower.{leg}', lp.limb(mid, low, lower, sides=8), HIDE, f'lower.{leg}'),
        ]
        parts += paw(leg, 0.14 if fore else 0.15)
    return parts


# --- the wings -----------------------------------------------------------------------------------

def membrane(name, mat, points):
    """A fan of skin from the first of `points`, each (where, {bone: weight})."""
    bm = bmesh.new()
    verts = [bm.verts.new(p) for p, _ in points]
    for a, b in zip(verts[1:], verts[2:]):
        bm.faces.new((verts[0], a, b))
    weights = {tuple(round(c, 5) for c in p): w for p, w in points}
    return lp.Part(name, bm, mat, lambda co: weights[tuple(round(c, 5) for c in co)])


def wing(side, s):
    bone = lambda name: f'{name}.{s}'
    shoulder, elbow, wrist = J[f'shoulder.{s}'], J[f'elbow.{s}'], J[f'wrist.{s}']
    tips = [J[f'{f}_tip.{s}'] for f in rig.FINGERS]
    fingers = [bone(f) for f in rig.FINGERS]
    fore = bone('wingfore')
    parts = [
        lp.Part(f'rod.arm{side}', lp.limb(shoulder, elbow, [0.135, 0.100, 0.080], sides=6), HIDE, bone('wingarm')),
        lp.Part(f'rod.elbow{side}', lp.blob(elbow, (0.085,) * 3, subdiv=1), HIDE, fore),
        lp.Part(f'rod.fore{side}', lp.limb(elbow, wrist, [0.080, 0.062], sides=6), HIDE, fore),
        lp.Part(f'thumb{side}', lp.cone(wrist, wrist + Vector((0.06 * side, -0.20, 0.10)), 0.055, sides=4), CLAW, fore),
    ]
    for f, tip in zip(fingers, tips):
        parts.append(lp.Part(f'rod.{f}', lp.limb(wrist, tip, [0.052, 0.034, 0.014], sides=5), FLANK, f))
        d = (tip - wrist).normalized()
        parts.append(lp.Part(f'nail.{f}', lp.cone(tip - d * 0.02, tip + d * 0.13, 0.022, sides=4), CLAW, f))

    def along(i, share):
        return wrist.lerp(tips[i], share), {fingers[i]: 1.0}

    def scallop(a, wa, b, wb):
        """A point of the trailing edge, drawn in towards the wrist, carried by both its ends."""
        p = a.lerp(b, 0.5).lerp(wrist, 0.18)
        return p, {wa: 0.5, wb: 0.5}

    hip = Vector((0.44 * side, 0.92, 1.42))
    flank = (hip, {'body': 1.0})
    root = (Vector((0.40 * side, 0.05, 1.66)), {'chest': 1.0})
    start = (wrist, {fore: 1.0})
    for i, mat in ((0, MEMBRANE), (1, MEMBRANE2)):
        parts.append(membrane(f'web{i}{side}', mat, [
            start, along(i, 0.55), along(i, 1.0), scallop(tips[i], fingers[i], tips[i + 1], fingers[i + 1]),
            along(i + 1, 1.0), along(i + 1, 0.55),
        ]))
    parts.append(membrane(f'web2{side}', MEMBRANE, [
        start, along(2, 0.55), along(2, 1.0), scallop(tips[2], fingers[2], hip, 'body'), flank, (elbow, {fore: 1.0}),
    ]))
    parts.append(membrane(f'web3{side}', MEMBRANE2, [
        (elbow, {fore: 1.0}), flank, root, (shoulder, {bone('wingarm'): 1.0}),
    ]))
    return parts


# --- the fire ------------------------------------------------------------------------------------

def fire_weights(co):
    f = min(1.0, max(0.0, (-co.y - 2.9) / 1.1))
    return {'flame': 1 - f, 'flame2': f}


def fire():
    """A bright core pouring from the mouth, and ragged tongues of orange round it."""
    mouth = J['mouth']
    core = [((0, y, mouth.z), r, r) for y, r in ((-1.92, 0.030), (-2.40, 0.11), (-3.00, 0.19), (-3.55, 0.155),
                                                  (-4.15, 0.035))]
    parts = [lp.Part('fire.core', lp.jitter(lp.loft(core, sides=8, u=X, v=Z), 0.025, 41), FIRE_CORE, fire_weights)]
    rnd = lp.seeded(5)
    for i in range(12):
        a = 2 * math.pi * (i / 12) + rnd.uniform(-0.15, 0.15)
        start = -2.45 - (i % 3) * 0.42
        end = start - rnd.uniform(1.0, 1.55)
        here = Vector((0.07 * math.cos(a), start, mouth.z + 0.07 * math.sin(a)))
        spread = 0.22 + 0.10 * (i % 2)
        there = Vector((spread * math.cos(a), end, mouth.z + spread * math.sin(a)))
        belly_at = here.lerp(there, 0.35)
        out = Vector((math.cos(a), 0, math.sin(a)))
        bm = bmesh.new()
        u = (there - here).normalized().orthogonal().normalized()
        v = (there - here).normalized().cross(u)
        ring = [bm.verts.new(belly_at + out * 0.05 + (u * math.cos(t) + v * math.sin(t)) * 0.085)
                for t in (2 * math.pi * k / 4 for k in range(4))]
        ends = bm.verts.new(here), bm.verts.new(there)
        for k in range(4):
            bm.faces.new((ring[k], ring[(k + 1) % 4], ends[1]))
            bm.faces.new((ring[(k + 1) % 4], ring[k], ends[0]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        parts.append(lp.Part(f'fire.tongue{i}', bm, FIRE, fire_weights))
    parts.append(lp.Part('fire.tip', lp.cone((0, -3.7, mouth.z), (0, -5.05, mouth.z), 0.16, sides=5), FIRE,
                         fire_weights))
    return parts


def hold_at_rest(glb, bone):
    """Write every key of `bone`'s position in the raw export as its rest position. The tip of the
    fire (`flame2`) never moves from there, but its parent is scaled to nothing wherever there is no
    fire, and the exporter cannot recover a place under a scale of 0: it wrote junk, unseen until a
    cross-fade blended it in and drew the fire out of the back of his head (#440)."""
    data = bytearray(glb.read_bytes())
    length = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + length])
    node = next(i for i, n in enumerate(doc['nodes']) if n.get('name') == bone)
    rest = doc['nodes'][node].get('translation', (0, 0, 0))
    channels = [(a['samplers'][c['sampler']]['output'], c['target'] == {'node': node, 'path': 'translation'})
                for a in doc['animations'] for c in a['channels']]
    held = {out for out, ours in channels if ours}
    assert held and not held & {out for out, ours in channels if not ours}, 'keys shared with another channel'
    for i in held:
        keys = doc['accessors'][i]
        view = doc['bufferViews'][keys['bufferView']]
        assert keys['componentType'] == 5126 and view.get('byteStride', 12) == 12, 'not packed floats'
        start = 20 + length + 8 + view.get('byteOffset', 0) + keys.get('byteOffset', 0)
        for k in range(keys['count']):
            struct.pack_into('<3f', data, start + 12 * k, *rest)
    glb.write_bytes(data)


STRUCK_CLIPS = ('idle', 'fly', 'fly-fire')


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    struck = '--struck' in args
    out = Path(args[args.index('--out') + 1]) if '--out' in args else (
        ROOT / 'out' / 'models' / f"smaug{'-struck' if struck else ''}.glb")
    blend = Path(args[args.index('--blend') + 1]) if '--blend' in args else (
        None if struck else ROOT / 'assets' / 'characters' / 'smaug' / 'smaug.blend')
    out.parent.mkdir(parents=True, exist_ok=True)

    arm = base.build_armature('smaug', J, rig.BONES)
    parts = backbone() + belly() + patch() + treasure() + spines() + head() + legs()
    for side, s in rig.SIDES:
        parts += wing(side, s)
    if struck:
        parts += black_arrow()
    flames = fire()
    top = max(v.co.z for p in parts for v in p.bm.verts)
    low = min(v.co.z for p in parts for v in p.bm.verts)
    reach = [v.co.z for p in flames for v in p.bm.verts]
    # the site measures him at rest, fire and all: it must lie within him
    assert low > -0.01 and min(reach) > low and max(reach) < top, (low, top, min(reach), max(reach))
    mesh = lp.finish('smaug', parts + flames)
    base.bind(mesh, arm)
    ys = [v.co.y for v in mesh.data.vertices]
    zs = [v.co.z for v in mesh.data.vertices]
    height = max(zs) - min(zs)   # as the site measures it
    table = rig.clips(height)
    if struck:
        table = {name: table[name] for name in STRUCK_CLIPS}
    made = base.make_clips(arm, table, J, trunk_extra=('body', 'tail'))
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'smaug: {height:.2f} m, rest y {min(ys):.2f}..{max(ys):.2f}, {tris} triangles, '
          f'{len(arm.data.bones)} bones, clips: ' + ', '.join(f'{n} ({f} frames)' for n, f in made))
    if blend:
        blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
    base.export_glb(out, [arm, mesh])
    hold_at_rest(out, 'flame2')
    print(f'wrote {out}' + (f' and {blend}' if blend else ''))


if __name__ == '__main__':
    main()
