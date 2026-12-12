"""The forest gate of Mirkwood: the west edge of the forest, a whole diorama tile (#273), built in Blender.

    blender --background --python scripts/models/blender/forest_gate.py -- [--out out/models/forest-gate.glb] [--blend <path>]

Writes the raw export (default `out/models/forest-gate.glb`); `npm run model:pack` compresses it
into `assets/kits/mirkwood/forest-gate.glb`, which `gandalf-leaves-the-company` names as its `set:`.

Our own design, from The Hobbit, chapter 7, and the scene brief at the top of that event's
`staging.yaml`. The camera looks at the tile from the south-east, so the forest stands in the far
(north-west) corner and the gate faces the viewer along the tile's diagonal:

  * The gate: two great trees, one on each side of the path, leaning in until their boughs
    cross overhead, bare but for a few blackened leaves, strangled in ivy and lichen (`ARCH`, ch. 7). The opening is wide enough for two
    dwarves abreast and tall enough that no figure is ever near a bough.
  * The path: a narrow trodden way from the south-east corner across the meadow, under the arch
    and into the gloom, painted on the terrain and laid over it as `walk` (earth and leaf mould).
  * The forest's dark begins at the gate: the ground is meadow grass on the open side, going
    grey-green and then black under the first trees, and the wall of Mirkwood (tall, close,
    dark-crowned trees, their trunks hung with ivy) closes the north-west triangle and runs along
    the north and west rims, so the tile is framed by it. The east and south stay open: Gandalf
    rides out that way.
  * The halt: a trampled patch of earth on the meadow where the ponies were unloaded, with a
    heap of packs and water-skins (`sink-packs`, a painted part the staging shows from the
    unloading until the company takes them up again).
  * The watcher: a great dark shape at the forest's edge on the north rim, Beorn following to
    see his ponies safe (`sink-watcher`, one dark finish, shown for the unloading only).

The ponies and Gandalf's horse are not in the kit: they are the staging's `beasts` (#283), which
can be sent home. There is no lamp, fire or door: this is morning and day. The place's grade is
`mirkwood` (`src/scene/grade.ts`), which is what makes the trees dark.

Everything shared with the other tiles is in `kit.py`.
"""

import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import kit  # noqa: E402
import lowpoly as lp  # noqa: E402
from kit import *  # noqa: E402,F403  (the shared tile pieces: see kit.py)
from kit import _hash  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
STAGING = ROOT / 'content' / 'events' / 'third-age' / '2941-08-1-gandalf-leaves-the-company' / 'staging.yaml'

# Mirkwood's own few materials; the rest come from kit.py.
MIRK_BARK = lp.material('mirk_bark', '#3b3128')            # old, black-brown, wet
MIRK_BARK_PALE = lp.material('mirk_bark_pale', '#54483a')
MIRK_LEAF = lp.material('mirk_leaf', '#2a4126')            # the canopy: nearly black-green
MIRK_LEAF_DEEP = lp.material('mirk_leaf_deep', '#1f3220')
MIRK_LEAF_LIT = lp.material('mirk_leaf_lit', '#3a5a2e')    # where the sun gets in at the gate
IVY = lp.material('ivy', '#2f5a30')
IVY_DARK = lp.material('ivy_dark', '#244a28')
LICHEN = lp.material('lichen', '#9fae8a')                  # pale grey-green on the boughs
MUSHROOM = lp.material('mushroom', '#c9b89a')
FERN = lp.material('fern', '#5a7a38')
FERN_DARK = lp.material('fern_dark', '#46662f')
TRAMPLE = lp.material('trample', '#7f6a46')
LEAF_MOULD = lp.material('leaf_mould', '#6a5238')
PACK_CLOTH = lp.material('pack_cloth', '#8a6c46')
PACK_DARK = lp.material('pack_dark', '#5e4a30')
PACK_GREEN = lp.material('pack_green', '#4e6a42')
SKIN = lp.material('water_skin', '#a8724a')
SHADOW = lp.material('shadow_beast', '#1b1917')

# --- the plan -------------------------------------------------------------------------------------

DIR = (-math.sqrt(0.5), -math.sqrt(0.5))        # into the forest, along the tile's diagonal
SIDE = (math.sqrt(0.5), -math.sqrt(0.5))        # across the path, at the arch
ARCH = (-4.3, -4.2)                              # the middle of the gate, on the ground
ARCH_HALF = 1.45                                 # each great tree stands this far from the middle
ARCH_H = 3.4                                     # where the two crowns meet
# The path in from the south-east: out of the meadow, under the arch, into the dark.
PATH = [(7.6, 6.4), (5.2, 4.3), (3.0, 2.4), (0.8, 0.3), (-1.4, -1.9), (-3.0, -3.2), ARCH,
        (-5.5, -5.4), (-7.6, -7.4)]
HALT = (2.0, 1.9, 2.6, 1.9)                      # the trampled ground (cx, cz, rx, rz)
PACKS = (4.5, 1.4)                               # the heap of packs and water-skins
WATCHER = (1.6, -6.1)                            # Beorn's dark shape on the north rim


def staged_points():
    text = STAGING.read_text() if STAGING.exists() else ''
    return [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', text)]


KEEP = staged_points()         # where the staging stands people: nothing is built on them


def path_d(x, z):
    return polyline_dist(PATH, x, z)[0]


def forest_f(x, z):
    """0 on the open meadow, 1 under the wall of the forest."""
    diag = smooth(-5.8, -8.4, x + z)
    north = 0.95 * smooth(-5.0, -6.4, z) * smooth(4.2, 1.2, x)
    west = 0.95 * smooth(-5.0, -6.4, x) * smooth(4.2, 1.2, z)
    return max(diag, north, west)


def dark_f(x, z):
    """How black the ground is: the gate is where the dark begins, so it climbs from the arch."""
    d = ((x - ARCH[0]) * -DIR[0] + (z - ARCH[1]) * -DIR[1])      # metres towards the viewer from the gate
    return max(smooth(2.2, -1.0, d) * 0.9, forest_f(x, z) * 0.55)


def base_height(x, z):
    """The walkable ground: a low meadow rising into the forest floor, with the path worn lower."""
    n = noise(x * 0.4, z * 0.4, 5) * 0.65 + noise(x * 1.2, z * 1.2, 9) * 0.35
    h = 0.32 + 0.12 * n
    h += 0.14 * forest_f(x, z) * (0.5 + noise(x * 0.9, z * 0.9, 13))      # roots and humps
    h -= 0.03 * (1 - smooth(0.2, 0.7, path_d(x, z)))
    # level where people stand: the halt is flat, so figures do not tilt on a bump
    hx, hz, rx, rz = HALT
    flat = 1 - smooth(0.7, 1.2, math.hypot((x - hx) / rx, (z - hz) / rz))
    return h + (0.34 - h) * flat * 0.8


kit.ground = base_height
kit.top = base_height
kit.DEPTH = 1.7


# --- the ground, painted face by face -------------------------------------------------------------

MEADOW = hexc('#86ae58')
MEADOW_DRY = hexc('#a2b25e')
GLOOM = hexc('#3f5230')
BLACK_FLOOR = hexc('#2b3324')
MOULD_C = hexc('#5d4a32')
EARTH_C = hexc('#8a7352')
HALT_C = hexc('#8a7650')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.1, z * 2.7, seed) - 0.5) * 0.07
    n = noise(x * 0.6, z * 0.6, 21)
    c = mix(MEADOW, MEADOW_DRY, smooth(0.35, 0.8, n))
    d = dark_f(x, z)
    c = mix(c, GLOOM, min(1.0, d * 1.3))
    c = mix(c, BLACK_FLOOR, smooth(0.55, 1.0, d) * 0.9)
    c = mix(c, MOULD_C, 0.4 * forest_f(x, z) * noise(x * 1.6, z * 1.6, 27))
    hx, hz, rx, rz = HALT
    c = mix(c, HALT_C, 0.85 * (1 - smooth(0.6, 1.1, math.hypot((x - hx) / rx, (z - hz) / rz))))
    c = mix(c, EARTH_C, 0.7 * (1 - smooth(0.2, 0.62, path_d(x, z))))
    return clamp_colour(c, j)


# --- the gate ----------------------------------------------------------------------------------------


def arch_point(side, t):
    """A point on one of the great trees' leaning trunks, `t` from its root (0) to the crown (1)."""
    rx = ARCH[0] + SIDE[0] * ARCH_HALF * side
    rz = ARCH[1] + SIDE[1] * ARCH_HALF * side
    lean = 0.8 * t * t + 0.1 * t               # 0..0.9 of the way to the middle, bending at the top
    x = rx - SIDE[0] * ARCH_HALF * side * lean
    z = rz - SIDE[1] * ARCH_HALF * side * lean
    y = base_height(rx, rz) + ARCH_H * t - 0.18 * t * t
    return (x, y, z)


def great_tree(side, seed):
    """One of the two great trees: a leaning trunk in segments, roots and bare boughs strangled in ivy
    and lichen. Ch. 7: they are so old and so choked that they bear only a few blackened leaves, so
    there is no crown: the trunks and boughs show, and cross over the path to make the arch."""
    rnd = lp.seeded(seed)
    segs = 10
    pts = [arch_point(side, k / segs) for k in range(segs + 1)]
    for k in range(segs):
        r0 = 0.6 * (1 - 0.5 * k / segs)
        add(lp.cone(P(*pts[k]), P(*pts[k + 1]), r0, sides=7), MIRK_BARK if k % 2 else MIRK_BARK_PALE)
    # roots splayed over the ground, and a swell at the foot
    rx, ry, rz = pts[0]
    bl((rx, ry + 0.14, rz), (0.7, 0.34, 0.7), MIRK_BARK)
    for k in range(6):
        a = 6.283 * k / 6 + 0.5 * side
        add(lp.cone(P(rx + math.cos(a) * 0.35, ry + 0.22, rz + math.sin(a) * 0.35),
                    P(rx + math.cos(a) * 0.95, ry + 0.0, rz + math.sin(a) * 0.95), 0.13, sides=4), MIRK_BARK)
    # bare boughs, reaching up and across the path to meet the other tree's
    top = pts[-1]
    for k in range(4):
        base = pts[6 + k]
        tip = (base[0] - SIDE[0] * side * (0.7 + 0.2 * k) + DIR[0] * 0.25 * (k - 1.5),
               base[1] + 0.35 + 0.1 * k,
               base[2] - SIDE[1] * side * (0.7 + 0.2 * k) + DIR[1] * 0.25 * (k - 1.5))
        add(lp.cone(P(*base), P(*tip), 0.15 - 0.02 * k, sides=5), MIRK_BARK)       # dark to the tips: pale ones read as birds on the sky (#291)
        for j in range(2):          # twigs off each bough
            a = rnd.uniform(0, 6.28)
            add(lp.cone(P(*tip), P(tip[0] + math.cos(a) * 0.35, tip[1] + 0.28, tip[2] + math.sin(a) * 0.35),
                        0.05, sides=4), MIRK_BARK)
    # a few blackened leaves, and no more
    for k in range(3):
        px_, py, pz = arch_point(side, 0.8 + 0.07 * k)
        bl((px_ + rnd.uniform(-0.2, 0.2), py + 0.15, pz + rnd.uniform(-0.2, 0.2)), (0.12, 0.07, 0.12),
           MIRK_LEAF_DEEP, subdiv=0)
    # ivy: clumps up the trunk and long swags hanging from the boughs, never into the opening
    for k in range(14):
        t = 0.08 + 0.85 * (k + rnd.uniform(0, 0.8)) / 14
        px_, py, pz = arch_point(side, t)
        a = rnd.uniform(0, 6.28)
        r = 0.6 * (1 - 0.5 * t) + 0.04
        bl((px_ + math.cos(a) * r, py, pz + math.sin(a) * r), (0.17, 0.22, 0.17),
           IVY if k % 2 else IVY_DARK, subdiv=0)
    for k in range(8):
        t = 0.62 + 0.35 * rnd.random()
        px_, py, pz = arch_point(side, t)
        a = rnd.uniform(0, 6.28)
        L = rnd.uniform(0.5, 1.0)
        ox, oz = px_ + SIDE[0] * side * 0.5, pz + SIDE[1] * side * 0.5
        add(lp.cone(P(ox, py, oz), P(ox + math.cos(a) * 0.08, py - L, oz + math.sin(a) * 0.08), 0.07, sides=3),
            IVY if k % 2 else IVY_DARK)
    # lichen: pale scabs on the bark, so the trunks stand out of the dark wall behind
    for k in range(16):
        t = 0.05 + 0.85 * rnd.random()
        px_, py, pz = arch_point(side, t)
        a = rnd.uniform(0, 6.28)
        r = 0.6 * (1 - 0.5 * t)
        bl((px_ + math.cos(a) * r, py, pz + math.sin(a) * r), (0.14, 0.09, 0.14), LICHEN, subdiv=0)
    return pts


def gate():
    great_tree(-1, 301)
    great_tree(1, 302)
    # a bar of dead branches fallen across the foot of the right-hand tree, and toadstools in its roots
    rx, rz = ARCH[0] + SIDE[0] * ARCH_HALF + 0.5, ARCH[1] + SIDE[1] * ARCH_HALF + 0.5
    for k in range(5):
        a = 0.7 * k + 0.4
        x, z = rx + math.cos(a) * 0.55, rz + math.sin(a) * 0.55
        y = base_height(x, z)
        add(lp.cone(P(x, y, z), P(x, y + 0.1, z), 0.05, sides=4), MUSHROOM)
        bl((x, y + 0.11, z), (0.09, 0.04, 0.09), MUSHROOM if k % 2 else LICHEN, subdiv=0)


# --- the wall of the forest ----------------------------------------------------------------------------


def mirk_tree(x, z, size, seed):
    """A tall, dark tree: a bole ivied half way up, the crown held high in stacked dark masses."""
    rnd = lp.seeded(seed)
    y = base_height(x, z)
    h = rnd.uniform(1.9, 2.7) * size
    lean = (rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12))
    segs = 4
    for k in range(segs):
        f0, f1 = k / segs, (k + 1) / segs
        add(lp.cone(P(x + lean[0] * f0 * h, y + h * f0 - 0.04, z + lean[1] * f0 * h),
                    P(x + lean[0] * f1 * h, y + h * f1, z + lean[1] * f1 * h),
                    0.2 * size * (1 - 0.55 * f0), sides=6), MIRK_BARK if k % 2 else MIRK_BARK_PALE)
    for k in range(3):                        # root flare
        a = 2.1 * k + rnd.uniform(0, 1)
        add(lp.cone(P(x, y + 0.14, z), P(x + math.cos(a) * 0.5, y - 0.02, z + math.sin(a) * 0.5), 0.09, sides=4),
            MIRK_BARK)
    tx, tz = x + lean[0] * h, z + lean[1] * h
    for k in range(5):
        a = 1.3 * k + rnd.uniform(0, 1)
        d = 0.0 if k == 0 else rnd.uniform(0.3, 0.6) * size
        r = (0.78 if k == 0 else rnd.uniform(0.45, 0.62)) * size
        bl((tx + math.cos(a) * d, y + h + (0.05 if k == 0 else rnd.uniform(-0.25, 0.3)), tz + math.sin(a) * d),
           (r, r * 0.7, r), MIRK_LEAF if k % 2 else MIRK_LEAF_DEEP)
    for k in range(3):                        # ivy clumps up the bole
        f = 0.15 + 0.3 * k + rnd.uniform(0, 0.1)
        a = rnd.uniform(0, 6.28)
        bl((x + lean[0] * f * h + math.cos(a) * 0.17 * size, y + h * f, z + lean[1] * f * h + math.sin(a) * 0.17 * size),
           (0.1, 0.19, 0.1), IVY if k % 2 else IVY_DARK, subdiv=0)


def wall():
    """Close, tall trees where the forest is, none in the way of the path, the gate or the staging."""
    rnd = lp.seeded(71)
    placed = []
    for _ in range(4000):
        if len(placed) >= 70:
            break
        x, z = rnd.uniform(-HALF + 1.2, HALF - 1.2), rnd.uniform(-HALF + 1.2, HALF - 1.2)
        f = forest_f(x, z)
        if f < 0.3 or rnd.random() > f ** 0.5:
            continue
        if path_d(x, z) < 0.95:
            continue
        if math.dist((x, z), ARCH) < 2.7 and abs((x - ARCH[0]) * SIDE[0] + (z - ARCH[1]) * SIDE[1]) < ARCH_HALF + 0.9 \
                and ((x - ARCH[0]) * -DIR[0] + (z - ARCH[1]) * -DIR[1]) > -0.4:
            continue                        # keep the great trees' own footing
        if any(math.dist((x, z), p) < 0.8 for p in KEEP) or math.dist((x, z), WATCHER) < 1.1:
            continue
        if any(math.dist((x, z), p) < 0.74 for p in placed):
            continue
        placed.append((x, z))
        mirk_tree(x, z, rnd.uniform(0.85, 1.3), 500 + len(placed))
    return placed


def ferns_and_litter(trees):
    """Ferns and a litter of moulding leaves under the first trees; grass in the open."""
    rnd = lp.seeded(33)
    for k in range(120):
        x, z = rnd.uniform(-HALF + 1.2, HALF - 1.2), rnd.uniform(-HALF + 1.2, HALF - 1.2)
        f = forest_f(x, z)
        if f < 0.25 or path_d(x, z) < 0.75 or any(math.dist((x, z), p) < 0.4 for p in trees):
            continue
        if any(math.dist((x, z), p) < 0.7 for p in KEEP):
            continue
        y = base_height(x, z)
        for j in range(3):
            a = 2.1 * j + rnd.uniform(0, 1)
            d = rnd.uniform(0.1, 0.22)
            bl((x + math.cos(a) * d, y + 0.08, z + math.sin(a) * d), (0.22, 0.08, 0.14),
               FERN if (k + j) % 3 else FERN_DARK, subdiv=0, rot=None)
    for k in range(80):
        x, z = rnd.uniform(-HALF + 1.2, HALF - 1.2), rnd.uniform(-HALF + 1.2, HALF - 1.2)
        if forest_f(x, z) < 0.3 or path_d(x, z) < 0.5:
            continue
        y = base_height(x, z)
        bl((x, y + 0.012, z), (rnd.uniform(0.1, 0.2), 0.012, rnd.uniform(0.09, 0.17)), LEAF_MOULD, subdiv=0)
    tufts(210, 6, lambda x, z: forest_f(x, z) < 0.3 and path_d(x, z) > 0.7
          and all(math.dist((x, z), p) > 0.5 for p in KEEP))
    # a fallen log along the forest's edge
    lx, lz = -1.2, -5.6
    ly = base_height(lx, lz)
    add(lp.cone(P(lx, ly + 0.2, lz), P(lx + 1.5, base_height(lx + 1.5, lz + 0.3) + 0.18, lz + 0.3), 0.22, sides=7), MIRK_BARK)
    for k in range(3):
        bl((lx + 0.4 + 0.4 * k, ly + 0.42, lz + 0.08 * k), (0.2, 0.07, 0.17), MOSS)


# --- the halt ------------------------------------------------------------------------------------------


def packs_part():
    """The heap of packs and water-skins at the halt, one painted mesh (a part the site hides is
    drawn as exported, so each finish would be a draw call of its own)."""
    x, z = PACKS
    y = base_height(x, z)
    kit.into(heap := [])
    for k, (dx, dz, r, m) in enumerate(((0, 0, 0.3, PACK_CLOTH), (0.46, 0.12, 0.25, PACK_GREEN),
                                         (0.2, -0.4, 0.26, PACK_DARK), (-0.4, 0.22, 0.24, PACK_CLOTH),
                                         (-0.1, 0.52, 0.2, PACK_DARK))):
        bl((x + dx, y + r * 0.8, z + dz), (r, r * 0.85, r * 0.9), m)
        bx((x + dx, y + r * 1.55, z + dz), (r * 0.9, 0.05, 0.05), PACK_DARK)     # the strap across
    for k in range(3):                       # water-skins flopped beside them
        a = 1.3 * k + 0.4
        bl((x + math.cos(a) * 0.75, y + 0.1, z + math.sin(a) * 0.75), (0.17, 0.09, 0.1), SKIN,
           rot=Euler((0, 0, a)).to_matrix())
    bx((x + 0.1, y + 0.75, z + 0.1), (0.1, 0.02, 0.1), PACK_DARK)
    kit.out_of()
    return painted_part('sink-packs', heap)


def painted_part(name, items):
    painted = kit.Painted(tuned=True)
    for part in items:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return kit.finish_painted(name, painted)


def watcher_part():
    """A great dark shape at the forest's edge, bear-like, at most seen: one finish so one draw call."""
    x, z = WATCHER
    y = base_height(x, z)
    kit.into(shape := [])
    bl((x, y + 0.5, z), (0.95, 0.52, 0.55), SHADOW, rot=Euler((0, 0, 0.3)).to_matrix())      # the hump of him
    bl((x - 0.62, y + 0.62, z + 0.28), (0.34, 0.3, 0.3), SHADOW)                        # the head, lowered towards the camp
    for sx in (-0.2, 0.3):
        bl((x + sx, y + 0.18, z + 0.32), (0.2, 0.22, 0.17), SHADOW)
        bl((x + sx + 0.1, y + 0.18, z - 0.3), (0.2, 0.22, 0.17), SHADOW)
    for sx in (-0.78, -0.5):
        bl((x - 0.52 + (sx + 0.64) * 0.4, y + 0.92, z + 0.42 + (sx + 0.64) * 0.3), (0.09, 0.09, 0.07), SHADOW, subdiv=0)
    kit.out_of()
    return painted_part('sink-watcher', shape)


def ways():
    """The path under the arch, laid over the terrain so figures stand on it."""
    into(walk_parts)
    strip(resample(PATH, 0.5), 0.5, LEAF_MOULD, lift=0.018, wobble=0.1)
    out_of()
    rnd = lp.seeded(47)
    for k in range(22):                      # stones and roots turned up along it
        x, z = at_along(PATH, (k + 0.5) / 22)
        o = rnd.uniform(0.62, 0.95) * (1 if k % 2 else -1)
        x, z = x + o * SIDE[0], z + o * SIDE[1]
        if any(math.dist((x, z), p) < 0.5 for p in KEEP) or abs(x) > HALF - 0.4 or abs(z) > HALF - 0.4:
            continue
        rock((x, base_height(x, z) + 0.02, z), 0.09 + 0.04 * (k % 3), 120 + k, mat=ROCK_DARK, moss=bool(k % 2),
             squash=0.6)


def halt_ground():
    """Hoof-trodden earth and a few dropped things where the ponies stood."""
    rnd = lp.seeded(88)
    hx, hz, rx, rz = HALT
    for k in range(18):
        a, d = rnd.uniform(0, 6.28), math.sqrt(rnd.uniform(0.2, 1)) * 0.9
        x, z = hx + math.cos(a) * rx * d, hz + math.sin(a) * rz * d
        if any(math.dist((x, z), p) < 0.5 for p in KEEP) or math.dist((x, z), PACKS) < 1.0:
            continue
        bl((x, base_height(x, z) + 0.01, z), (0.09, 0.012, 0.07), TRAMPLE, subdiv=0)


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'forest-gate.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    for x, z in KEEP:           # the staging is read as it stands: report what it puts in a tree
        if forest_f(x, z) > 0.6:
            print(f'note: a figure is staged at ({x}, {z}), in the forest ({forest_f(x, z):.2f})')

    objs = [terrain(ground_colour), plinth()]
    gate()
    trees = wall()
    ferns_and_litter(trees)
    ways()
    halt_ground()

    decor = lp.finish('forest-gate', kit.parts)
    objs += [walk_object(), decor, packs_part(), watcher_part()]
    tris = triangles(objs)
    print(f'forest-gate: {tris} triangles, {len(kit.parts)} parts, {len(trees)} trees in the wall')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    export(out, objs)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
