"""Gollum's lake: the black lake under the mountains, a whole diorama tile (#271).

    blender --background --python scripts/models/blender/gollums_lake.py -- [--out out/models/gollums-lake.glb] [--blend <path>]

Writes the raw export (default `out/models/gollums-lake.glb`); `npm run model:pack` compresses it
into `assets/kits/gollums-lake/gollums-lake.glb`, which `riddles-in-the-dark` names as its `set:`.

Our own design, from The Hobbit, chapter 5, and the scene brief at the top of that event's
`staging.yaml`. The tile is a cut-away of the mountain: a cavern whose floor is mostly black water.

  * The lake, at the south-west: cold, black and deep, with Gollum's islet of slimy rock in it. The
    lake bed is `terrain`; the water is `walk` (one flat sheet at `WATER`, the level a boat floats
    at), so a figure on the lake stands on the water and a boat's `y` is `WATER - 0.05` above it.
  * The shore: a bank of wet gravel where Bilbo sits, to the lake's north-east.
  * The passage: from the shore up to the north-east corner, where the back door lies past the tile's
    edge (a pale patch on the floor there is the daylight getting in), with the end of Bilbo's tunnel
    in its north wall and the spot where the ring lies.
  * Gollum's boat, moored. His boat is a second model of him (`gollum-boat.glb`, swapped in with
    `becomes`), and a model of a figure vanishes with the figure: when he steps out of it the
    boat has to stay. So the kit moors one at each of its two ends of the crossing, `sink-boat-islet`
    and `sink-boat-landing`, each a painted part (one draw call) that the staging hides (amount 1)
    in the instant the boat model takes over and shows again when he steps out.

The rock is part of `terrain` (one height per x, z), a curb at the camera's corner and a wall at the
back, so nobody can stand in it by accident. There is no light of its own: the dark is the scene.

Everything shared with the other tiles is in `kit.py`.
"""

import math
import re
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import kit  # noqa: E402
import lowpoly as lp  # noqa: E402
from kit import *  # noqa: E402,F403  (the shared tile pieces: see kit.py)
from kit import _hash  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
STAGING = ROOT / 'content' / 'events' / 'third-age' / '2941-07-2-riddles-in-the-dark' / 'staging.yaml'

GRANITE = lp.material('granite', '#55524f', roughness=1.0)
GRANITE_DARK = lp.material('granite_dark', '#3f3d3c', roughness=1.0)
SLIME = lp.material('slime', '#4a5a48', roughness=0.5)
SLIME_DARK = lp.material('slime_dark', '#33402f', roughness=0.5)
OPENING = lp.material('opening', '#0a0a0d')
BONE = lp.material('bone', '#cfc7b0')
PEBBLE = lp.material('pebble', '#5d5a56', roughness=1.0)
LAKE = lp.material('lake', '#22414f', roughness=0.08, metallic=0.3)
DRIP = lp.material('drip', '#aab4b8')

# --- the plan ---------------------------------------------------------------------------------

WATER = 0.0                                   # the surface of the lake: what a boat floats at
BED = -0.85                                   # the bottom of it
SHORE_H = 0.2                                 # the bank, at the water's edge
LAKE_AT = (-4.0, 3.5)                         # its middle, and how far it reaches
LAKE_R = (2.8, 3.0)
ISLET = (-4.6, 4.0, 0.75)                     # Gollum's islet: x, z, radius
ISLET_TOP = 0.42                              # how far it rises out of the water
SHORE = ('ellipse', 0.5, -0.5, 3.2, 3.0)      # the bank where Bilbo sits
PASSAGE = [(6.95, -6.95), (4.2, -4.0), (2.0, -1.8), (0.4, 0.0)]       # up to the back door
PASSAGE_W = 1.3
BOAT_S = 0.779                                # the model's rig is 1.0 tall; the site makes him 0.82 * 0.95
LANDING_BOAT = (-2.55, 2.25, 2.28)          # the boat's mooring by the shore: x, z, heading (where its bow points)
ISLET_BOAT = (-3.87, 3.38, -0.86)          # the boat's mooring by the islet: its bow touches the islet's slope (#289)


def lake_radius(x, z):
    a = math.atan2(z - LAKE_AT[1], x - LAKE_AT[0])
    return 1 + 0.06 * math.sin(3 * a + 0.6) + 0.04 * math.sin(5 * a + 2.0)


def lake_sd(x, z):
    """Negative inside the lake: how far in, as a distance (the unit ellipse, scaled)."""
    d = math.hypot((x - LAKE_AT[0]) / LAKE_R[0], (z - LAKE_AT[1]) / LAKE_R[1])
    return (d / lake_radius(x, z) - 1) * min(LAKE_R)


def shore_sd(x, z):
    _, cx, cz, rx, rz = SHORE
    return (math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * min(rx, rz)


def passage_sd(x, z):
    return polyline_dist(PASSAGE, x, z)[0] - PASSAGE_W


def open_sd(x, z):
    """Negative where there is floor (or water): the rest is the cavern's wall."""
    return min(lake_sd(x, z), shore_sd(x, z), passage_sd(x, z))


def islet_d(x, z):
    return math.hypot(x - ISLET[0], z - ISLET[1])


def floor(x, z):
    """The walkable level before the lake is dug: the bank, and the passage rising to the back door."""
    f = SHORE_H + (noise(x * 0.9, z * 0.9, 5) - 0.5) * 0.08
    d, along = polyline_dist(PASSAGE, x, z)
    f += 0.8 * (1 - along) ** 1.2 * (1 - smooth(PASSAGE_W - 0.4, PASSAGE_W + 0.9, d))
    return f


def rise(x, z):
    """How high the rock stands over the floor: a curb at the camera's corner, a wall at the back."""
    u = (x + z) / 2
    crag = 0.75 + 0.5 * noise(x * 0.55, z * 0.55, 11) + 0.3 * (noise(x * 1.5, z * 1.5, 13) - 0.5)
    return (0.4 + 2.3 * smooth(1.2, -1.6, u)) * crag


def base_height(x, z):
    """The ground: the lake bed under the water, the islet standing out of it, bank and rock."""
    f = floor(x, z)
    inside = -lake_sd(x, z)                                   # > 0 in the lake
    k = smooth(0.0, 0.9, inside)
    f = f * (1 - k) + (BED + 0.12 * (noise(x * 1.1, z * 1.1, 7) - 0.5)) * k
    d = islet_d(x, z) / ISLET[2]
    if d < 1.2:                                                # the islet: a lump of slimy rock out of the water
        f = max(f, WATER + ISLET_TOP * (1 - smooth(0.55, 1.15, d)) + (noise(x * 2.2, z * 2.2, 3) - 0.5) * 0.06 * (1 - smooth(0.7, 1.15, d)))
    s = open_sd(x, z)
    return f + rise(x, z) * smooth(0.0, 0.85, s)


kit.ground = kit.top = base_height
kit.DEPTH = 1.9


def staged_points():
    """Every place the staging puts a figure: nothing is built on them."""
    text = STAGING.read_text() if STAGING.exists() else ''
    return [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', text)]


KEEP = staged_points()


def clear(x, z, r=0.8):
    return all(math.dist((x, z), p) > r for p in KEEP)


def dry(x, z, margin=0.4):
    """On open floor that is not under the water."""
    return open_sd(x, z) < -margin and lake_sd(x, z) > 0.1 and islet_d(x, z) > ISLET[2] * 1.2


# --- the ground, painted face by face ---------------------------------------------------------

GRAVEL = hexc('#8a8179')
GRAVEL_B = hexc('#a09789')
WET = hexc('#566063')
SLIME_C = hexc('#46563f')
ISLET_C = hexc('#3d4a3b')
BED_C = hexc('#25292b')
ROCK_A = hexc('#847f7a')
ROCK_B = hexc('#625e5b')
ROCK_C = hexc('#766a5d')
DAY = hexc('#aab6bd')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.06
    s = open_sd(x, z)
    n = noise(x * 0.8, z * 0.8, 17)
    if s > 0.25:                                       # rock: banded, darker towards the back
        c = mix(ROCK_A, ROCK_B, smooth(0.3, 0.75, n))
        c = mix(c, ROCK_C, 0.45 * noise(x * 1.7, z * 1.7, 19))
        return clamp_colour(c, j)
    ins = -lake_sd(x, z)
    if ins > 0.05:                                     # under the water: the bed, and the islet's slimy rock
        d = islet_d(x, z)
        if d < ISLET[2] * 1.1:
            return clamp_colour(mix(ISLET_C, SLIME_C, n), j)
        return clamp_colour(mix(BED_C, WET, smooth(0.0, 0.6, 0.6 - ins)), j)
    c = mix(GRAVEL, GRAVEL_B, n)
    c = mix(c, WET, 0.7 * (1 - smooth(0.0, 1.2, -lake_sd(x, z))))   # the bank is wet at the water
    c = mix(c, ROCK_A, smooth(-0.35, 0.25, s))                        # the foot of the walls
    return clamp_colour(c, j)


def rock_strata(y, surface, seed, x=0.0):
    """The cut face of the mountain: bands of cold grey and warm rock, never earth."""
    j = (_hash(x * 7.3 + y * 3.1, y * 5.7, seed) - 0.5) * 0.1
    n = noise(x * 0.9, y * 3.0, seed + 2)
    c = mix(mix(ROCK_A, ROCK_C, n), ROCK_B, smooth(0.2, 1.4, surface - y) * 0.7)
    if noise(x * 0.5, y * 6.0, seed + 4) > 0.72:
        c = mix(c, ROCK_B, 0.6)
    return clamp_colour(c, j)


kit.strata = rock_strata


# --- the water: `walk`, one sheet ---------------------------------------------------------------

def water():
    """A flat dark sheet over the cells that are lower than it; under bank and rock it is hidden by them."""
    into(walk_parts)
    n = round(2 * HALF / STEP)
    xs = [-HALF + 2 * HALF * i / n for i in range(n + 1)]
    zs = [-HALF + 2 * HALF * j / n for j in range(n + 1)]
    for i in range(n):
        for j in range(n):
            cs = [(xs[i], zs[j]), (xs[i + 1], zs[j]), (xs[i], zs[j + 1]), (xs[i + 1], zs[j + 1])]
            if not any(base_height(x, z) < WATER + 0.01 for x, z in cs):
                continue
            bm = bmesh.new()
            vs = [bm.verts.new(P(x, WATER, z)) for x, z in (cs[0], cs[2], cs[3], cs[1])]
            bm.faces.new(vs)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            for f in bm.faces:
                if f.normal.z < 0:
                    f.normal_flip()
            add(bm, LAKE)
    out_of()


# --- his boat, moored -----------------------------------------------------------------------------

#          along (bow +), half-width, keel, gunwale   (gollum.py's HULL, bow first: the rig faces -y)
HULL = [(0.520, 0.004, 0.075, 0.205),
        (0.400, 0.092, 0.022, 0.162),
        (0.220, 0.160, 0.002, 0.140),
        (0.000, 0.190, 0.000, 0.134),
        (-0.220, 0.168, 0.002, 0.140),
        (-0.380, 0.100, 0.020, 0.158),
        (-0.470, 0.004, 0.064, 0.188)]
# The model's own hull colours (`wood` and `wood_in` in gollum.py): the moored boat is what `gollum-boat.glb`
# swaps with, so it is built at them, untuned, and the swap shows no change of colour (#410).
BOAT_WOOD = hexc('#4d3a2a')
BOAT_LINING = hexc('#362a20')


def boat_part(name, at):
    """The boat at rest, as the model has it (`gollum-boat.glb`): keel at WATER - 0.05, bow towards the
    heading, a thwart across. A painted mesh, so the part is one draw call."""
    cx, cz, heading = at
    sin, cos = math.sin(heading), math.cos(heading)

    def site(u, v, w):
        return P(cx + u * cos + v * sin, WATER - 0.05 + w, cz - u * sin + v * cos)

    def section(v, w, keel, top, inset):
        w = max(0.0, (w - inset) * BOAT_S)
        keel, top = keel * BOAT_S + inset, top * BOAT_S
        return [(-w, v, top), (-w * 0.8, v, keel + (top - keel) * 0.28), (0, v, keel + inset),
                (w * 0.8, v, keel + (top - keel) * 0.28), (w, v, top)]

    p = Painted(tuned=False)
    for inset, colour, flip in ((0.0, BOAT_WOOD, False), (0.016, BOAT_LINING, True)):
        rows = [[site(u, v * BOAT_S, w) for u, v, w in section(s[0], s[1], s[2], s[3], inset)] for s in HULL]
        for r0, r1 in zip(rows, rows[1:]):
            for k in range(4):
                quad = (r0[k], r1[k], r1[k + 1], r0[k + 1])
                p.quad(*(quad[::-1] if flip else quad), colour)
    # the thwart across the middle, and the gunwales' ends
    t = BOAT_S
    p.quad(site(-0.178 * t, 0.113 * t, 0.115 * t), site(0.178 * t, 0.113 * t, 0.115 * t),
           site(0.178 * t, 0.023 * t, 0.115 * t), site(-0.178 * t, 0.023 * t, 0.115 * t), BOAT_WOOD)
    return finish_painted(name, p)


# --- what stands in it -------------------------------------------------------------------------------

def wall_point(cx, cz, angle, start=0.4):
    d = start
    while open_sd(cx + math.cos(angle) * d, cz + math.sin(angle) * d) < -0.05 and d < 12:
        d += 0.05
    return cx + math.cos(angle) * d, cz + math.sin(angle) * d


def tunnel_mouth():
    """The end of the tunnel Bilbo came down: a black arched opening in the passage's north wall, behind
    the spot where the ring lies, and a few pebbles round that spot."""
    x, z = wall_point(5.0, -4.5, math.radians(240))
    a = math.radians(240)
    y = base_height(x, z) - rise(x, z) * 0.82
    face = -(a) + math.pi / 2
    bx((x, y + 0.55, z), (1.0, 1.1, 0.5), OPENING, taper=0.8, rot=face)
    bx((x - math.cos(a) * 0.1, y + 1.17, z - math.sin(a) * 0.1), (1.3, 0.2, 0.55), GRANITE_DARK, rot=face)
    rnd = lp.seeded(23)
    for k in range(6):                                   # the loose stones a ring lies among
        px, pz = 5.15 + rnd.uniform(-0.4, 0.4), -4.7 + rnd.uniform(-0.35, 0.35)
        if clear(px, pz, 0.12):
            continue
        r = rnd.uniform(0.03, 0.06)
        rock((px, base_height(px, pz) + r * 0.3, pz), r, 700 + k, mat=PEBBLE, moss=False)


def daylight():
    """The daylight that gets in at the back door, lying on the floor of the passage's end: a painted
    part (`sink-daylight`) the staging shows for the last passage only. Cells of the floor, lifted a hair."""
    p = Painted(tuned=True)
    n = round(2 * HALF / STEP)
    for i in range(n):
        for j in range(n):
            x0, z0 = -HALF + 2 * HALF * i / n, -HALF + 2 * HALF * j / n
            cx, cz = x0 + HALF / n, z0 + HALF / n
            d = math.dist((cx, cz), PASSAGE[0])
            if d > 2.6 or open_sd(cx, cz) > -0.15:
                continue
            f = 1 - smooth(0.6, 2.6, d)
            x1, z1 = x0 + 2 * HALF / n, z0 + 2 * HALF / n
            quad = [P(x, base_height(x, z) + 0.02, z) for x, z in ((x0, z0), (x0, z1), (x1, z1), (x1, z0))]
            c = mix(GRAVEL, DAY, 0.35 + 0.45 * f)
            p.face(quad[::-1], c)
    return finish_painted('sink-daylight', p)


def stalagmites():
    rnd = lp.seeded(71)
    placed = 0
    for _ in range(400):
        if placed >= 12:
            break
        x, z = rnd.uniform(-HALF + 0.5, HALF - 0.5), rnd.uniform(-HALF + 0.5, HALF - 0.5)
        if not (-1.0 < open_sd(x, z) < -0.25) or lake_sd(x, z) < 0.25 or not clear(x, z, 0.9):
            continue
        h = rnd.uniform(0.3, 0.8)
        y = base_height(x, z)
        add(lp.cone(P(x, y - 0.03, z), P(x + rnd.uniform(-0.04, 0.04), y + h, z), rnd.uniform(0.08, 0.15), sides=5),
            GRANITE_DARK)
        placed += 1


def shore_things():
    """Wet stones along the bank, a drowned boulder or two, and a bone or two where the goblins' leavings wash up."""
    rnd = lp.seeded(61)
    n = 0
    for k in range(120):
        if n >= 16:
            break
        x, z = rnd.uniform(-2.8, 3.0), rnd.uniform(-2.4, 2.4)
        if not (0.15 < lake_sd(x, z) < 0.9) or not clear(x, z, 0.7) or passage_sd(x, z) < 0.2:
            continue
        r = rnd.uniform(0.05, 0.14)
        rock((x, base_height(x, z) + r * 0.2, z), r, 200 + k, mat=GRANITE_DARK if n % 2 else GRANITE, moss=False)
        n += 1
    for k in range(5):
        x, z = rnd.uniform(-2.4, 1.8), rnd.uniform(-1.2, 1.9)
        if not (0.3 < lake_sd(x, z) < 1.0) or not clear(x, z, 0.6):
            continue
        bx((x, base_height(x, z) + 0.03, z), (rnd.uniform(0.2, 0.32), 0.04, 0.05), BONE, rot=rnd.uniform(0, 3.14))


def islet_things():
    """Slimy lumps on the islet, a heap of fish bones and a goblin's skull: what he has eaten."""
    x0, z0, r0 = ISLET
    rnd = lp.seeded(31)
    for k in range(7):
        a = 6.283 * k / 7 + 0.3
        d = r0 * rnd.uniform(0.35, 0.75)
        x, z = x0 + math.cos(a) * d, z0 + math.sin(a) * d
        if not clear(x, z, 0.45):
            continue
        r = rnd.uniform(0.07, 0.15)
        rock((x, base_height(x, z) + r * 0.2, z), r, 400 + k, mat=SLIME if k % 2 else SLIME_DARK, moss=False)
    for k in range(9):
        a = 6.283 * k / 9 + 1.1
        d = r0 * rnd.uniform(0.2, 0.7)
        x, z = x0 + math.cos(a) * d, z0 + math.sin(a) * d
        if not clear(x, z, 0.4):
            continue
        bx((x, base_height(x, z) + 0.025, z), (rnd.uniform(0.12, 0.24), 0.025, 0.035), BONE, rot=rnd.uniform(0, 3.14))
    bl((x0 - 0.35, base_height(x0 - 0.35, z0 + 0.3) + 0.06, z0 + 0.3), (0.08, 0.07, 0.08), BONE, subdiv=0)


def crest():
    """Boulders on the rock itself, so the walls are a mountainside and not a block."""
    rnd = lp.seeded(91)
    placed = 0
    for _ in range(600):
        if placed >= 20:
            break
        x, z = rnd.uniform(-HALF + 0.3, HALF - 0.3), rnd.uniform(-HALF + 0.3, HALF - 0.3)
        if open_sd(x, z) < 1.3:
            continue
        y = base_height(x, z)
        r = rnd.uniform(0.18, 0.5)
        rock((x, y + r * 0.25, z), r, 500 + placed, mat=GRANITE_DARK, moss=False)
        placed += 1


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'gollums-lake.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    for x, z in KEEP:           # the staging is read as it stands: a figure in rock is a mistake in the plan
        if open_sd(x, z) > -0.3:
            print(f'warning: a figure is staged at ({x}, {z}), {open_sd(x, z):+.2f} from the open floor')

    for k in range(24):         # a true island: open water all round it, 0.5 beyond its slope
        a = 6.283 * k / 24
        for dd in (ISLET[2] * 1.15 + 0.5, ISLET[2] * 1.15 + 0.7):
            x, z = ISLET[0] + math.cos(a) * dd, ISLET[1] + math.sin(a) * dd
            if base_height(x, z) > WATER - 0.1:
                print(f'warning: the islet is joined to the shore at ({x:.2f}, {z:.2f})')
    objs = [terrain(ground_colour), plinth()]
    tunnel_mouth()
    stalagmites()
    shore_things()
    islet_things()
    crest()
    water()

    decor = lp.finish('gollums-lake', kit.parts)
    objs += [walk_object(), decor, boat_part('sink-boat-landing', LANDING_BOAT), boat_part('sink-boat-islet', ISLET_BOAT), daylight()]
    tris = triangles(objs)
    print(f'gollums-lake: {tris} triangles, {len(kit.parts)} parts')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    export(out, objs)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
