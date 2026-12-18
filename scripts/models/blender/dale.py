"""The camp of men and elves among the ruins of Dale, a whole diorama tile (#281).

    blender --background --python scripts/models/blender/dale.py -- [--out out/models/dale-camp.glb] [--blend <path>]

Writes the raw export (default `out/models/dale-camp.glb`); `npm run model:pack` compresses it into
`assets/kits/dale/dale-camp.glb`, which `the-arkenstone` and `thorins-farewell` name as their `set:`.

Our own design, from The Hobbit, chapters 16 and 18, and the scene briefs at the top of those events'
`staging.yaml`: the broken walls of a town the Dragon burnt, the River Running in its loop round them,
the watch fires, the tents of Bard and the Elvenking (a stump to sit on by Bard's), the low stone the
Arkenstone is set down on, and
the tent where Thorin lies.

  * The same valley as the Front Gate's tile (`erebor_gate.py`, #280), whose palette, stone and river
    it takes. North is the Mountain (off the tile): the way in from it comes down from the north edge,
    and the way Bilbo is carried in, from the west.
  * The camera looks in from the south-east: the tall ruins and the two great tents stand on the far
    sides, and only low tents and footings toward the camera.
  * `cover-tent` is the roof and camera-side walls of Thorin's tent, lifted to see in.
  * `sink-after` is what is only there after the battle: Thorin's pallet, his dented armour and notched
    axe and two litters for the wounded. `sink-blanket` is the grey blanket folded on the sitting stone,
    which Bilbo takes up. `sink-arkenstone` is the white stone on the low stone, with its small light.
    All three start shown, so each staging keys them.

Everything shared with the other tiles is in `kit.py`.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy

sys.path.insert(0, str(Path(__file__).parent))
import kit  # noqa: E402
import lowpoly as lp  # noqa: E402
from kit import *  # noqa: E402,F403  (the shared tile pieces: see kit.py)
from kit import _hash  # noqa: E402
# The same valley: its stone, ground and water, and the helpers that draw with them.
from erebor_gate import (  # noqa: E402
    ASH, CRAG, CRAG_DARK, CRAG_WARM, DEAD_WOOD, FLAG, PATH_STONE, RIVER_WATER, RIVERBED, RUIN, SHAFT, STEEL,
    STONY, TURF, TURF_DRY, block, crag, level, painted_part, rock_strata, rod)
from mathutils import Euler  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

# --- the numbers a staging and the tests stand on (tests/daleCamp.test.ts, docs/MODELS.md) ----------

FIRE = (-1.4, 0.4)                    # the camp's great fire, the hearth
STONE, STONE_TOP = (-2.3, 1.7), 0.3   # the low stone the Arkenstone is set down on
SEAT, SEAT_TOP = (3.0, 1.4), 0.3      # the flat stone where Bilbo sits alone
TENT_SEAT, TENT_SEAT_TOP = (-0.35, -3.75), 0.32    # the stump by Bard's tent where an old man sits (#303)
TENT_X0, TENT_X1, TENT_Z0, TENT_Z1 = 3.1, 5.1, -4.1, -1.9      # Thorin's tent
TENT_WALL, TENT_RIDGE = 0.75, 1.5
PALLET, PALLET_HALF, PALLET_TOP = (4.25, -3.0), (0.36, 0.76), 0.16
ARMOUR = (4.75, -2.25)
# The axe's blade, seen from above: its edge to the east with the notch in it, which the camera reads.
AXE_HEAD = [(4.70, -3.58), (4.88, -3.70), (5.02, -3.56), (5.02, -3.52), (4.87, -3.45), (5.02, -3.38),
            (5.02, -3.34), (4.88, -3.20), (4.70, -3.32)]

RIVER = [(3.6, -7.0), (4.9, -5.6), (6.0, -3.6), (6.1, -0.8), (5.5, 1.8), (4.4, 3.8), (3.0, 5.2), (2.4, 7.0)]
RIVER_Y, BED_Y = -0.04, -0.14
# In from the Mountain at the far edge, and in from the west (ch. 18: carried down from Ravenhill).
MOUNTAIN_PATH = [(1.0, -7.0), (0.7, -5.2), (0.3, -3.2), (-0.4, -1.4), (-0.9, -0.5), (-0.98, -0.3)]
WEST_PATH = [(-7.0, -2.0), (-5.0, -1.8), (-2.8, -1.5), (-0.4, -1.4)]
TENT_PATH = [(0.2, -2.4), (1.6, -1.4), (3.3, -1.4)]
WATCH_FIRES = [(2.0, -3.9), (-4.9, 0.1), (-0.9, 4.1)]      # fx-lamp-0..2
LANTERN = (2.75, -1.55)                                     # fx-lamp-3, by Thorin's door

# --- colours ----------------------------------------------------------------------------------------

SOOTY = lp.material('dale_soot', '#6a625a', roughness=1.0)          # where the Dragon's fire blackened it
RUIN_PALE = lp.material('ruin_pale', '#b5ac9b', roughness=1.0)
LOG = lp.material('camp_log', '#5c4330', roughness=1.0)
# The lake-men's cloth is what their camp on the Long Lake has (`lake_town.py`); the elves' is green.
CANVAS = lp.material('camp_canvas', '#b3a27c', roughness=1.0)
CANVAS_BROWN = lp.material('camp_canvas_brown', '#8f7a58', roughness=1.0)
CANVAS_GREY = lp.material('camp_canvas_grey', '#7d8578', roughness=1.0)
ELF_CANVAS = lp.material('elf_canvas', '#5d7a5c', roughness=1.0)
ELF_TRIM = lp.material('elf_trim', '#cfd6c2', roughness=0.9)
TENT_CANVAS = lp.material('tent_canvas', '#a89a78', roughness=1.0)
TENT_SHADE = lp.material('tent_shade', '#8b7e62', roughness=1.0)
OPENING = lp.material('tent_opening', '#241d18', roughness=1.0)
# The hosts' own colours (content/factions): men of Lake-town blue, elves of Mirkwood green.
BANNER_MEN = lp.material('banner_men', '#3f6fb0', roughness=0.9)
BANNER_ELVES = lp.material('banner_elves', '#2f7a5c', roughness=0.9)
STRAW = lp.material('camp_straw', '#c4a866', roughness=1.0)
BLANKET = lp.material('camp_blanket', '#6e4a3c', roughness=1.0)
BLANKET_GREY = lp.material('camp_blanket_grey', '#70736f', roughness=1.0)
PILLOW = lp.material('camp_pillow', '#d8cdb2', roughness=1.0)
DENTED = lp.material('dented_steel', '#8d9196', roughness=0.45, metallic=0.6)
GOLD_TRIM = lp.material('camp_gold', '#c99a3a', roughness=0.4, metallic=0.6)
WITHERED = lp.material('leaf_withered', '#8f8252', roughness=1.0)     # 'leaf…': nobody stands "in" it
CAMP_FLOOR = lp.material('camp_floor', '#8a6a4a', roughness=1.0)
# The Arkenstone as the treasure hall has it (`erebor_hall.py`): a white stone that shines of itself.
STONE_LIGHT = glow('glow-stone', '#f4f8ff', 2.2)

# --- the ground -------------------------------------------------------------------------------------


def pole(a, b, r, mat, sides=5):
    """A straight round timber, the same thickness from end to end (`rod` comes to a point)."""
    add(lp.limb(P(*a), P(*b), (r, r), sides=sides), mat)


def river_x(z):
    """Where the river's middle is, east to west, at `z`."""
    for (ax, az), (bx_, bz) in zip(RIVER, RIVER[1:]):
        if z <= bz:
            return ax + (bx_ - ax) * max(0.0, (z - az) / (bz - az))
    return RIVER[-1][0]


def base_height(x, z):
    """The valley floor: nearly level where the camp is, with the river's bed cut into its east side,
    the far bank rising beyond it and the tower's own fallen stone grown over under its foot."""
    h = (noise(x * 1.1, z * 1.1, 5) - 0.5) * 0.04
    h += 0.24 * smooth(0.6, 1.6, x - river_x(z))
    h += 0.3 * (1 - smooth(0.7, 1.9, math.hypot(x + 6.0, z + 6.0)))
    river, _ = polyline_dist(RIVER, x, z)
    return BED_Y + (h - BED_Y) * smooth(0.3, 0.55, river)


kit.ground = kit.top = base_height
kit.DEPTH = 1.9
kit.strata = rock_strata

# The old square and streets of Dale, what is left of their paving in the turf: (x, z, half x, half z).
PAVED = [(-4.4, -0.9, 1.3, 0.8), (1.6, 2.6, 1.2, 1.0), (-2.2, -5.2, 0.9, 1.1), (-3.4, 3.2, 0.9, 0.7)]


def ground_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.09
    n = noise(x * 0.8, z * 0.8, 17)
    c = mix(TURF, TURF_DRY, smooth(0.35, 0.75, n))
    c = mix(c, ASH, smooth(0.55, 0.78, noise(x * 0.55, z * 0.55, 23)) * 0.85)     # the dragon's desolation
    c = mix(c, STONY, smooth(0.6, 0.8, noise(x * 0.9, z * 0.9, 29)) * 0.8)
    for px_, pz, hx, hz in PAVED:
        edge = max(abs(x - px_) / hx, abs(z - pz) / hz) + (noise(x * 2.2, z * 2.2, 41) - 0.5) * 0.5
        c = mix(c, STONY, (1 - smooth(0.8, 1.1, edge)) * (0.85 if _hash(x * 2.0, z * 2.0, 43) > 0.3 else 0.35))
    # trampled earth round the fire and before the tents
    c = mix(c, SOIL, (1 - smooth(0.7, 2.4, math.hypot(x - FIRE[0], z - FIRE[1]))) * 0.55)
    river, _ = polyline_dist(RIVER, x, z)
    c = mix(c, RIVERBED, 1 - smooth(0.4, 0.75, river))
    return clamp_colour(c, j)


def near_way(x, z, gap):
    """Whether (x, z) is within `gap` of a path, the fire's ring, the stones or a tent's floor."""
    if any(polyline_dist(p, x, z)[0] < gap for p in (MOUNTAIN_PATH, WEST_PATH, TENT_PATH)):
        return True
    if math.hypot(x - FIRE[0], z - FIRE[1]) < 1.9 or math.hypot(x - STONE[0], z - STONE[1]) < 0.8:
        return True
    if math.hypot(x - SEAT[0], z - SEAT[1]) < 1.0:
        return True
    return TENT_X0 - 0.4 < x < TENT_X1 + 0.4 and TENT_Z0 - 0.4 < z < TENT_Z1 + 1.2


# --- the ruins --------------------------------------------------------------------------------------

COURSE = 0.22
STONES = [RUIN, RUIN, CRAG_WARM, RUIN_PALE, RUIN, SOOTY]


def wall(a, b, low, high, seed, thick=0.3, windows=()):
    """A broken wall from a to b: courses of stones, its top ragged between `low` and `high`, soot
    on some stones, and gaps left at `windows` (fractions along it) for window openings."""
    rnd = lp.seeded(seed)
    (ax, az), (bx_, bz) = a, b
    length = math.dist(a, b)
    turn = -math.atan2(bz - az, bx_ - ax)
    n = max(1, round(length / 0.34))
    for k in range(n):
        t = (k + 0.5) / n
        x, z = ax + (bx_ - ax) * t, az + (bz - az) * t
        top_h = low + (high - low) * noise(k * 0.9, seed * 0.37, seed)
        y = base_height(x, z) - 0.03
        c = 0
        while c * COURSE < top_h:
            h = min(COURSE, top_h - c * COURSE + 0.03)
            if not any(abs(t - w) * length < 0.22 and 2 <= c < 4 for w in windows):
                off = (0.5 - (c % 2)) * 0.08
                bx((x + (bx_ - ax) / length * off, y + c * COURSE + h / 2, z + (bz - az) / length * off),
                   (length / n - 0.015, h - 0.012, thick - rnd.uniform(0.0, 0.04)), STONES[rnd.randrange(len(STONES))],
                   rot=turn)
            c += 1


def tower():
    """The stump of a round tower in the north-west corner, its top broken away toward the camera."""
    cx, cz, r = -6.0, -6.0, 0.72
    rnd = lp.seeded(5)
    n = 13
    y = base_height(cx, cz) - 0.04
    for k in range(n):
        a = 2 * math.pi * k / n
        south_east = max(0.0, math.cos(a - math.pi / 4))           # lower toward the camera
        top_h = 2.6 - 1.7 * south_east + 0.5 * (noise(k * 1.3, 2.0, 11) - 0.5)
        x, z = cx + math.cos(a) * r, cz + math.sin(a) * r
        c = 0
        while c * COURSE < top_h:
            if not (k in (2, 3) and 1 <= c < 4):                   # the dark doorway
                bx((x, y + c * COURSE + COURSE / 2, z), (0.3, COURSE - 0.012, 0.4), STONES[rnd.randrange(len(STONES))],
                   rot=-a - math.pi / 2)
            c += 1
    cyl((cx, y, cz), 0.45, 0.04, SOOT, sides=9)


def ruins():
    tower()
    # the town wall along the north, with the broken gate the way from the Mountain comes through
    wall((-5.1, -6.55), (-3.0, -6.6), 1.2, 2.1, 101, windows=(0.3, 0.75))
    wall((-2.75, -6.55), (-0.3, -6.5), 0.55, 1.5, 102, windows=(0.55,))
    for k, (x, h) in enumerate(((0.05, 1.75), (1.9, 1.15))):
        wall((x - 0.22, -6.6), (x + 0.22, -6.6), h - 0.12, h, 110 + k, thick=0.42)
    for k in range(3):                                            # what is left of the arch
        a = math.radians(20 + 22 * k)
        x, y = 0.98 - math.cos(a) * 0.92, 1.45 + math.sin(a) * 0.55
        bx((x, y, -6.6), (0.3, 0.2, 0.36), STONES[k + 1])
    wall((2.3, -6.55), (3.3, -6.55), 0.3, 0.9, 103)
    # the west wall, broken where the way from the west comes in
    wall((-6.65, -5.0), (-6.65, -3.2), 0.6, 1.5, 104, windows=(0.5,))
    wall((-6.65, -1.0), (-6.65, 0.4), 0.45, 1.1, 105)
    wall((-6.65, 0.9), (-6.65, 1.8), 0.25, 0.6, 106)
    # house shells: an L of wall each, inside the town wall
    wall((-3.9, -5.9), (-2.75, -5.9), 0.6, 1.25, 120, thick=0.24, windows=(0.5,))
    wall((-3.9, -5.75), (-3.9, -4.9), 0.3, 0.9, 121, thick=0.24)
    wall((-6.25, -0.9), (-5.3, -0.9), 0.35, 0.75, 122, thick=0.24)
    wall((2.4, -5.65), (3.3, -5.65), 0.45, 1.05, 123, thick=0.24, windows=(0.5,))
    wall((2.4, -5.5), (2.4, -4.7), 0.25, 0.7, 124, thick=0.24)
    # low footings toward the camera: the streets went on this way
    for k, (a, b) in enumerate((((-0.6, 5.9), (0.9, 5.9)), ((1.0, 6.0), (1.0, 6.7)), ((-4.3, 6.25), (-3.0, 6.3)),
                                ((-6.6, 4.9), (-6.6, 3.9)), ((1.9, 4.3), (2.7, 3.5)), ((-6.5, 6.35), (-5.4, 6.35)))):
        wall(a, b, 0.08, 0.32, 130 + k, thick=0.22)
    # an old well
    for k in range(9):
        a = 2 * math.pi * k / 9
        x, z = 0.5 + math.cos(a) * 0.34, 3.6 + math.sin(a) * 0.34
        bx((x, base_height(x, z) + 0.12, z), (0.24, 0.26, 0.15), STONES[k % 5], rot=-a - math.pi / 2)
    cyl((0.5, base_height(0.5, 3.6), 3.6), 0.27, 0.03, SOOT, sides=9)
    # two broken columns of a hall that stood here
    for k, (x, z, h) in enumerate(((-3.3, -0.1 - 0.6, 0.0), (1.5, 0.9, 0.34), (2.0, 0.1, 0.18))):
        if h:
            y = base_height(x, z)
            cyl((x, y - 0.02, z), 0.17, h, RUIN_PALE, sides=8)
            cyl((x, y - 0.02, z), 0.23, 0.07, RUIN, sides=8)


def rubble():
    """Fallen blocks along the foot of the walls and lying in the turf."""
    rnd = lp.seeded(61)
    heaps = [(-4.5, -6.15), (-1.6, -6.1), (-6.2, -4.2), (-6.25, -0.2), (-3.3, -5.5), (2.9, -5.2), (-5.0, -5.3),
             (0.2, 6.3), (-5.6, 5.9)]
    for k, (cx, cz) in enumerate(heaps):
        for i in range(5):
            x, z = cx + rnd.uniform(-0.35, 0.35), cz + rnd.uniform(-0.25, 0.25)
            if near_way(x, z, 0.55):
                continue
            s = rnd.uniform(0.1, 0.2)
            bx((x, base_height(x, z) + s * 0.25, z), (s * 1.4, s * 0.8, s), STONES[(k + i) % len(STONES)],
               rot=rnd.uniform(0, 3.1))


def waste():
    """Withered grass, stones and a few burnt stumps: low enough to walk among."""
    rnd = lp.seeded(71)
    placed = 0
    for k in range(700):
        x, z = rnd.uniform(-6.8, 6.8), rnd.uniform(-6.6, 6.8)
        if near_way(x, z, 0.6) or polyline_dist(RIVER, x, z)[0] < 0.75:
            continue
        y = base_height(x, z)
        if placed % 17 == 0 and (x < -4.0 or z > 4.5):            # a burnt stump, at the edges only
            rod((x, y - 0.04, z), (x + rnd.uniform(-0.06, 0.06), y + rnd.uniform(0.2, 0.38), z), 0.06, DEAD_WOOD, sides=5)
            rod((x, y + 0.14, z), (x + rnd.uniform(-0.18, 0.18), y + 0.28, z + rnd.uniform(-0.18, 0.18)), 0.022,
                DEAD_WOOD, sides=3)
        elif placed % 3 == 0:
            r = rnd.uniform(0.04, 0.08)
            rock((x, y + r * 0.1, z), r, 700 + k, mat=CRAG if k % 2 else CRAG_WARM, moss=False)
        else:
            for i in range(2):
                add(lp.cone(P(x + i * 0.07, y - 0.02, z),
                            P(x + i * 0.07 + rnd.uniform(-0.04, 0.04), y + rnd.uniform(0.07, 0.1), z), 0.035, sides=3),
                    WITHERED)
        placed += 1
        if placed >= 140:
            break


def banks():
    """Stones along the river's edge."""
    rnd = lp.seeded(53)
    pts = resample(RIVER, 0.45)
    for k, ((x, z), (x1, z1)) in enumerate(zip(pts, pts[1:])):
        dx, dz = x1 - x, z1 - z
        length = math.hypot(dx, dz) or 1.0
        for side in (-1, 1):
            off = rnd.uniform(0.48, 0.62)
            px_, pz = x - dz / length * off * side, z + dx / length * off * side
            r = rnd.uniform(0.05, 0.11)
            if rnd.random() < 0.55 and max(abs(px_), abs(pz)) < 6.85 and not near_way(px_, pz, 0.45):
                rock((px_, base_height(px_, pz) + r * 0.1, pz), r, 800 + 2 * k + side,
                     mat=CRAG if k % 3 else CRAG_DARK, moss=False, squash=0.6)


def water():
    """The River Running, in its loop round the ruins."""
    # past both edges, so the clamp leaves the strip's ends flush with the tile's sides
    pts = resample([(2.95, -7.7), *RIVER[1:-1], (2.1, 7.7)], 0.3)
    bm = bmesh.new()
    left, right = [], []
    for k, (x, z) in enumerate(pts):
        a, b = pts[max(0, k - 1)], pts[min(len(pts) - 1, k + 1)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dz) or 1.0
        for side, row in ((-1, left), (1, right)):
            px_, pz = x - dz / length * 0.52 * side, z + dx / length * 0.52 * side
            row.append(bm.verts.new(P(max(-kit.HALF, min(kit.HALF, px_)), RIVER_Y, max(-kit.HALF, min(kit.HALF, pz)))))
    for k in range(len(pts) - 1):
        bm.faces.new((left[k], left[k + 1], right[k + 1], right[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for face in bm.faces:
        if face.normal.z < 0:
            face.normal_flip()
    add(bm, RIVER_WATER)


def ways():
    """What is walked on: the two paths, the way to Thorin's door and the floor of his tent."""
    into(walk_parts)
    for k, path in enumerate((MOUNTAIN_PATH, WEST_PATH, TENT_PATH)):
        strip(resample(path, 0.2), 0.3 if k < 2 else 0.24, PATH_STONE, lift=0.02 + 0.002 * k, wobble=0.1)
    # old flags of the street still lying by the gate
    for k, (x, z) in enumerate(((0.5, -6.2), (1.35, -6.0), (0.55, -5.7), (1.2, -5.35))):
        level([(x - 0.24, z - 0.2), (x + 0.24, z - 0.18), (x + 0.22, z + 0.2), (x - 0.22, z + 0.19)],
              base_height(x, z) + 0.03 + 0.001 * k, FLAG)
    level([(TENT_X0 + 0.1, TENT_Z0 + 0.1), (TENT_X1 - 0.1, TENT_Z0 + 0.1), (TENT_X1 - 0.1, TENT_Z1 - 0.1),
           (TENT_X0 + 0.1, TENT_Z1 - 0.1)], 0.028, CAMP_FLOOR)
    out_of()


# --- the camp ---------------------------------------------------------------------------------------


def face(points, mat):
    """One flat face from site points (x, y, z), seen from both sides."""
    for order in (points, points[::-1]):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(P(*p)) for p in order])
        bm.normal_update()
        add(bm, mat)


def ridge_tent(cx, cz, w, d, wall_h, ridge_h, cloth, shade, trim=None):
    """A closed tent with its ridge north to south and its door on the south, toward the camera."""
    y = min(base_height(cx + sx * w / 2, cz + sz * d / 2) for sx in (-1, 1) for sz in (-1, 1)) - 0.02
    x0, x1, z0, z1 = cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2
    eave, top_h = y + wall_h, y + ridge_h
    for x, mat in ((x0, shade), (x1, cloth)):
        face([(x, y, z0), (x, y, z1), (x, eave, z1), (x, eave, z0)], mat)
        over = x0 - 0.08 if x == x0 else x1 + 0.08
        face([(over, eave - 0.05, z0 - 0.08), (over, eave - 0.05, z1 + 0.08), (cx, top_h, z1 + 0.08),
              (cx, top_h, z0 - 0.08)], mat)
        if trim:
            face([(over + (0.004 if x == x1 else -0.004), eave - 0.06, z0 - 0.09), (over + (0.004 if x == x1 else -0.004), eave - 0.06, z1 + 0.09),
                  (over, eave + 0.04, z1 + 0.09), (over, eave + 0.04, z0 - 0.09)], trim)
    for z, mat in ((z0, shade), (z1, shade)):
        face([(x0, y, z), (x1, y, z), (x1, eave, z), (cx, top_h - 0.02, z), (x0, eave, z)], mat)
    face([(cx - w * 0.2, y + 0.01, z1 + 0.012), (cx + w * 0.2, y + 0.01, z1 + 0.012), (cx, y + wall_h + (ridge_h - wall_h) * 0.35, z1 + 0.012)],
         OPENING)
    rod((cx, top_h - 0.02, z1 + 0.06), (cx, top_h + 0.16, z1 + 0.06), 0.03, LOG)


def banner(x, z, mat, h=1.9):
    """A pole with its banner hanging from a cross-piece, in the host's colour."""
    y = base_height(x, z)
    pole((x, y - 0.03, z), (x, y + h, z), 0.035, LOG, sides=5)
    pole((x - 0.05, y + h - 0.08, z + 0.01), (x + 0.46, y + h - 0.08, z + 0.01), 0.02, LOG)
    face([(x + 0.05, y + h - 0.1, z + 0.02), (x + 0.45, y + h - 0.1, z + 0.02), (x + 0.45, y + h - 0.72, z + 0.02),
          (x + 0.25, y + h - 0.6, z + 0.02), (x + 0.05, y + h - 0.72, z + 0.02)], mat)


def spears(x, z, seed):
    """Three spears stacked against one another, a shield at their foot."""
    y = base_height(x, z)
    for k in range(3):
        a = 2 * math.pi * k / 3 + seed
        foot = (x + math.cos(a) * 0.24, y, z + math.sin(a) * 0.24)
        tip = (x - math.cos(a) * 0.05, y + 1.05, z - math.sin(a) * 0.05)
        pole(foot, tip, 0.018, SHAFT)
        rod(tip, (tip[0] - math.cos(a) * 0.02, tip[1] + 0.13, tip[2] - math.sin(a) * 0.02), 0.035, STEEL)


def shield(x, z, mat, turn=0.6):
    y = base_height(x, z)
    bl((x, y + 0.17, z), (0.15, 0.17, 0.045), mat, rot=Euler((0, 0, turn)).to_matrix())
    bl((x + math.sin(turn) * 0.04, y + 0.17, z + math.cos(turn) * 0.04), (0.04, 0.04, 0.03), GOLD_TRIM, subdiv=0)


def stores(x, z, seed):
    """What was carried up from the Lake: a cask, a crate and sacks."""
    rnd = lp.seeded(seed)
    y = base_height(x, z)
    cyl((x, y - 0.02, z), 0.15, 0.36, WOOD, sides=8)
    cyl((x, y + 0.06, z), 0.158, 0.03, IRON, sides=8)
    cyl((x, y + 0.24, z), 0.158, 0.03, IRON, sides=8)
    bx((x + 0.34, y + 0.1, z + 0.05), (0.28, 0.22, 0.24), WOOD_LIGHT, rot=rnd.uniform(-0.4, 0.4))
    for k, (dx, dz) in enumerate(((0.1, 0.3), (0.34, 0.33))):
        bl((x + dx, y + 0.09, z + dz), (0.13, 0.11, 0.11), CANVAS if k else CANVAS_BROWN)


def camp():
    """The tents of the two hosts, their banners, arms and stores, and the seats round the fire."""
    # The Elvenking's, the greatest, and Bard's: on the far side, their doors to the camp.
    ridge_tent(-4.6, -3.4, 1.9, 1.9, 0.95, 1.85, ELF_CANVAS, ELF_CANVAS, trim=ELF_TRIM)
    banner(-3.45, -2.55, BANNER_ELVES, 2.1)
    ridge_tent(-1.65, -3.95, 1.7, 1.6, 0.8, 1.5, CANVAS, CANVAS_BROWN)
    banner(-0.65, -3.05, BANNER_MEN, 1.85)
    # smaller tents of the host, low on the camera's side
    ridge_tent(-5.6, 3.0, 1.2, 1.3, 0.4, 0.9, CANVAS_GREY, CANVAS_GREY)
    ridge_tent(-5.55, 5.15, 1.1, 1.2, 0.35, 0.82, ELF_CANVAS, ELF_CANVAS)
    ridge_tent(-2.3, 5.4, 1.3, 1.1, 0.38, 0.85, CANVAS_BROWN, CANVAS_BROWN)
    spears(-3.35, -2.0, 0.4)
    spears(-0.35, -4.75, 1.4)
    shield(-3.55, -2.3, BANNER_ELVES, 0.3)
    shield(-3.2, -2.35, BANNER_ELVES, 1.0)
    shield(-0.75, -2.95, BANNER_MEN, 0.8)
    stores(-3.2, -4.9, 3)
    stores(-4.4, 4.5, 4)
    # a stump by Bard's tent: where an old man sits the night the Arkenstone is brought
    tx, tz = TENT_SEAT
    ty = base_height(tx, tz)
    cyl((tx, ty - 0.03, tz), 0.14, TENT_SEAT_TOP + 0.01, LOG, sides=8)
    cyl((tx, ty + TENT_SEAT_TOP - 0.02, tz), 0.125, 0.02, WOOD_LIGHT, sides=8)
    # logs to sit on, on the far sides of the fire
    for a, b in (((-2.75, -0.3), (-2.8, 0.75)), ((-1.95, -0.85), (-1.15, -0.95))):
        pole((a[0], 0.09, a[1]), (b[0], 0.09, b[1]), 0.11, LOG, sides=6)
        cyl((a[0], 0.02, a[1]), 0.07, 0.04, LOG, sides=6)
    # Thorin's tent: the far walls and the back poles stand whether the roof is on or not
    for a, b in (((TENT_X0, TENT_Z0), (TENT_X1, TENT_Z0)), ((TENT_X0, TENT_Z1 - 0.35), (TENT_X0, TENT_Z0))):
        face([(a[0], -0.02, a[1]), (b[0], -0.02, b[1]), (b[0], TENT_WALL, b[1]), (a[0], TENT_WALL, a[1])], TENT_SHADE)
    for x, z in ((TENT_X0, TENT_Z0), (TENT_X1, TENT_Z0), (TENT_X0, TENT_Z1)):
        pole((x, -0.03, z), (x, TENT_WALL + 0.03, z), 0.035, LOG, sides=5)


def thorins_cover():
    """The roof of Thorin's tent with its gables and the wall on the camera's side: `cover-tent`."""
    bucket = []
    into(bucket)
    mid = (TENT_X0 + TENT_X1) / 2
    z0, z1 = TENT_Z0 - 0.08, TENT_Z1 + 0.08
    for x, mat in ((TENT_X0 - 0.08, TENT_SHADE), (TENT_X1 + 0.08, TENT_CANVAS)):
        face([(x, TENT_WALL - 0.04, z0), (x, TENT_WALL - 0.04, z1), (mid, TENT_RIDGE, z1), (mid, TENT_RIDGE, z0)], mat)
    for z in (TENT_Z0, TENT_Z1):                                              # gables
        face([(TENT_X0, TENT_WALL, z), (TENT_X1, TENT_WALL, z), (mid, TENT_RIDGE - 0.03, z)], TENT_SHADE)
    face([(TENT_X1, -0.02, TENT_Z0), (TENT_X1, -0.02, TENT_Z1), (TENT_X1, TENT_WALL, TENT_Z1), (TENT_X1, TENT_WALL, TENT_Z0)],
         TENT_CANVAS)
    for x0, x1 in ((TENT_X0, TENT_X0 + 0.45), (TENT_X1 - 0.45, TENT_X1)):    # the door's flaps, drawn back
        face([(x0, -0.02, TENT_Z1), (x1, -0.02, TENT_Z1), (x1, TENT_WALL, TENT_Z1), (x0, TENT_WALL, TENT_Z1)], TENT_CANVAS)
    pole((mid, TENT_RIDGE - 0.02, z0), (mid, TENT_RIDGE - 0.02, z1), 0.035, LOG, sides=5)
    pole((TENT_X1, -0.02, TENT_Z1), (TENT_X1, TENT_WALL + 0.02, TENT_Z1), 0.035, LOG, sides=5)
    out_of()
    return painted_part('cover-tent', bucket)


def litter(x, z, turn, blanket):
    y = base_height(x, z)
    bx((x, y + 0.04, z), (0.42, 0.06, 1.0), STRAW, rot=turn)
    bx((x + math.sin(turn) * 0.12, y + 0.08, z + math.cos(turn) * 0.12), (0.46, 0.04, 0.68), blanket, rot=turn)
    bl((x - math.sin(turn) * 0.38, y + 0.1, z - math.cos(turn) * 0.38), (0.13, 0.05, 0.1), PILLOW, rot=Euler((0, 0, turn)).to_matrix())


def slab(outline, y0, y1, mat):
    """A flat thing lying down: the (x, z) `outline`, which may be notched, from y0 up to y1."""
    bm = bmesh.new()
    low = [bm.verts.new(P(x, y0, z)) for x, z in outline]
    high = [bm.verts.new(P(x, y1, z)) for x, z in outline]
    bm.faces.new(low)
    bm.faces.new(high)
    for k in range(len(outline)):
        n = (k + 1) % len(outline)
        bm.faces.new((low[k], low[n], high[n], high[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, mat)


def mail(x, z, turn):
    """A coat of mail laid out: shoulders, short sleeves and a neck, dented over the breast."""
    c, s = math.cos(turn), math.sin(turn)

    def at(u, v):
        return x + u * c - v * s, z + u * s + v * c

    half = [(0.05, -0.17), (0.13, -0.14), (0.19, -0.03), (0.13, 0.02), (0.09, -0.04), (0.11, 0.19)]
    slab([at(u, v) for u, v in half] + [at(-u, v) for u, v in reversed(half)] + [at(0.0, -0.11)], 0.03, 0.08, DENTED)
    for u, v, r in ((-0.045, -0.04, 0.075), (0.05, -0.05, 0.05)):             # the breast, stove in on one side
        bl((at(u, v)[0], 0.08, at(u, v)[1]), (r, 0.035, r), DENTED)
    bx((at(0.0, 0.1)[0], 0.085, at(0.0, 0.1)[1]), (0.22, 0.02, 0.04), GOLD_TRIM, rot=turn)      # the belt


def axe():
    """Thorin's axe on the floor east of the pallet, its haft north and south and a bite out of its edge."""
    slab(AXE_HEAD, 0.03, 0.075, STEEL)
    x = AXE_HEAD[0][0] + 0.01
    pole((x, 0.055, -3.66), (x, 0.055, -2.75), 0.032, SHAFT, sides=6)
    bx((x, 0.065, -3.45), (0.08, 0.07, 0.24), DENTED)                          # the socket
    bl((x, 0.055, -2.75), (0.05, 0.045, 0.05), GOLD_TRIM)


def after():
    """What is there only after the battle: Thorin's pallet, arms and armour, litters."""
    bucket = []
    into(bucket)
    (px_, pz), (hx, hz) = PALLET, PALLET_HALF
    for x in (px_ - hx + 0.05, px_ + hx - 0.05):                 # a low frame of poles
        pole((x, 0.05, pz - hz - 0.04), (x, 0.05, pz + hz + 0.04), 0.035, LOG, sides=5)
    bx((px_, PALLET_TOP / 2, pz), (2 * hx, PALLET_TOP - 0.02, 2 * hz), STRAW)
    bx((px_, PALLET_TOP - 0.01, pz + 0.12), (2 * hx + 0.03, 0.04, 2 * hz - 0.3), BLANKET)
    bl((px_, PALLET_TOP + 0.02, pz - hz + 0.1), (0.22, 0.06, 0.11), PILLOW)
    # his dented mail and helm at the pallet's foot, and his notched axe along its open side (ch. 18)
    ax, az = ARMOUR
    mail(ax + 0.09, az - 0.11, 0.2)
    bl((ax - 0.2, 0.1, az + 0.2), (0.11, 0.1, 0.11), DENTED)                   # the helm, with its crest
    bx((ax - 0.2, 0.19, az + 0.2), (0.03, 0.04, 0.2), GOLD_TRIM, rot=0.9)
    axe()
    # litters for the wounded, by the west fire
    litter(-3.9, 0.9, 0.25, BLANKET)
    litter(-3.2, 2.9, -0.2, BLANKET_GREY)
    out_of()
    return painted_part('sink-after', bucket)


def blanket():
    """A blanket folded at the back of the sitting stone, hanging over it: `sink-blanket`, a part of
    its own, since Bilbo takes it up (#305)."""
    bucket = []
    into(bucket)
    sx, sz = SEAT
    bx((sx - 0.2, SEAT_TOP + 0.005, sz - 0.06), (0.26, 0.022, 0.42), BLANKET_GREY, rot=0.35)
    bx((sx - 0.34, SEAT_TOP - 0.1, sz - 0.09), (0.03, 0.22, 0.4), BLANKET_GREY, rot=0.35)
    out_of()
    return painted_part('sink-blanket', bucket)


def flat_stone(x, z, rx, rz, top_h, mat, seed):
    """A boulder with a level top `top_h` above the ground."""
    rnd = lp.seeded(seed)
    y = base_height(x, z)
    pts = [(math.cos(2 * math.pi * k / 8) * rx * rnd.uniform(0.92, 1.08),
            math.sin(2 * math.pi * k / 8) * rz * rnd.uniform(0.92, 1.08)) for k in range(8)]
    bm = bmesh.new()
    low = [bm.verts.new(P(x + a * 1.2, y - 0.08, z + b * 1.2)) for a, b in pts]
    high = [bm.verts.new(P(x + a, y + top_h, z + b)) for a, b in pts]
    bm.faces.new(high)
    for k in range(8):
        n = (k + 1) % 8
        bm.faces.new((low[k], low[n], high[n], high[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, mat)


def arkenstone():
    """The Heart of the Mountain on the low stone: `sink-arkenstone`, its light under it."""
    bucket = []
    into(bucket)
    x, z = STONE
    bm = lp.blob(P(x, 0, z), (0.11, 0.11, 0.135), subdiv=1, rotation=None)
    bmesh.ops.rotate(bm, cent=P(x, 0, z), matrix=Euler((0.3, 0.2, 0.4)).to_matrix(), verts=bm.verts)
    low = min(v.co.z for v in bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, base_height(x, z) + STONE_TOP - low), verts=bm.verts)
    add(bm, STONE_LIGHT)
    out_of()
    part = lp.finish('sink-arkenstone', bucket)
    mark = empty('fx-lamp-stone', (x, base_height(x, z) + STONE_TOP + 0.45, z))
    mark.parent = part
    mark.matrix_parent_inverse = part.matrix_world.inverted()
    return [part, mark]


def fire(x, z, size, seed):
    """A ring of stones, logs and flames. The flames are collected by the caller's bucket."""
    rnd = lp.seeded(seed)
    y = base_height(x, z)
    for k in range(8):
        a = k * math.pi / 4
        rock((x + math.cos(a) * 0.3 * size, y + 0.03, z + math.sin(a) * 0.3 * size), 0.075 * size, seed * 10 + k,
             mat=CRAG_DARK, moss=False)
    for a in (0.3, 1.5, 2.5):
        pole((x + math.cos(a) * 0.24 * size, y + 0.05, z + math.sin(a) * 0.24 * size),
            (x - math.cos(a) * 0.24 * size, y + 0.11, z - math.sin(a) * 0.24 * size), 0.04 * size, LOG, sides=5)


def flames(x, z, size, seed):
    rnd = lp.seeded(seed)
    y = base_height(x, z)
    for k in range(5):
        a, d = 2.4 * k, (0.0 if k == 0 else 0.11 * size)
        px_, pz = x + math.cos(a) * d, z + math.sin(a) * d
        h = (0.52 if k == 0 else rnd.uniform(0.24, 0.36)) * size
        add(lp.cone(P(px_, y + 0.06, pz), P(px_, y + h, pz), (0.1 if k == 0 else 0.075) * size, sides=4),
            GLOW_FIRE_CORE if k == 0 else GLOW_FIRE)


def fires():
    """The stones and logs of the fires (decor), and their flames apart (they glow)."""
    fire(*FIRE, 1.35, 7)
    for k, (x, z) in enumerate(WATCH_FIRES):
        fire(x, z, 0.85, 20 + k)
    # the lantern's post by Thorin's door
    lx, lz = LANTERN
    y = base_height(lx, lz)
    pole((lx, y - 0.03, lz), (lx, y + 0.95, lz), 0.035, LOG, sides=5)
    bx((lx, y + 1.12, lz), (0.2, 0.03, 0.2), IRON)


def lights():
    bucket = []
    into(bucket)
    flames(*FIRE, 1.35, 8)
    for k, (x, z) in enumerate(WATCH_FIRES):
        flames(x, z, 0.85, 30 + k)
    lx, lz = LANTERN
    bx((lx, base_height(lx, lz) + 1.03, lz), (0.13, 0.15, 0.13), GLOW_LAMP)
    out_of()
    return lp.finish('camp-lights', bucket)


def markers():
    out = [empty('fx-fire', (FIRE[0], base_height(*FIRE) + 0.5, FIRE[1]))]
    for k, (x, z) in enumerate(WATCH_FIRES):
        out.append(empty(f'fx-lamp-{k}', (x, base_height(x, z) + 0.55, z)))
    lx, lz = LANTERN
    out.append(empty(f'fx-lamp-{len(WATCH_FIRES)}', (lx, base_height(lx, lz) + 1.03, lz)))
    return out


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'dale-camp.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    objs = [terrain(ground_colour, tuned=False), plinth()]

    # everything that stands still, painted as one mesh at its stated colours: one draw call
    decor = []
    into(decor)
    ruins()
    rubble()
    camp()
    fires()
    banks()
    waste()
    flat_stone(*STONE, 0.34, 0.3, STONE_TOP, RUIN_PALE, 3)
    flat_stone(*SEAT, 0.46, 0.4, SEAT_TOP, CRAG_WARM, 4)
    for k, (x, z, r) in enumerate(((6.35, -6.35, 0.42), (6.7, -5.5, 0.22))):     # the Mountain's spur, far corner
        crag(x, z, r, r * 1.3, r, 200 + k, CRAG if k else CRAG_DARK)
    out_of()

    river = []
    into(river)
    water()
    out_of()
    ways()

    objs += [walk_object(), painted_part('dale', decor), lp.finish('river', river), lights(), thorins_cover(), after(), blanket()]
    tris = triangles(objs)
    stone_objs = arkenstone()
    tris += triangles(stone_objs[:1])
    objs += stone_objs + markers()

    print(f'dale-camp: {tris} triangles')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
