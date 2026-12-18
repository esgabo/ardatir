"""The Elvenking's halls, cellars and water-gate: a whole diorama tile (#275).

    blender --background --python scripts/models/blender/elvenking.py -- [--out out/models/elvenking.glb] [--blend <path>]

Writes the raw export (default `out/models/elvenking.glb`); `npm run model:pack` compresses it into
`assets/kits/elvenking-halls/elvenkings-halls.glb`, which `prisoners-of-the-elvenking` and
`barrels-out-of-bond` name as their `set:`.

Our own design, from The Hobbit, chapters 8 and 9, and the scene briefs at the top of those two
events' `staging.yaml`. The tile is a cut-away of the hill the king's halls are dug into: solid rock
with hollows, the front (south-east) low and the back (north-west) high, so the camera looks in.

  * The great hall at the north-west: a long hall of pillars, the king's carved wooden chair on a
    dais at its north wall, two braziers, a rug down the middle (the row of pillars nearer the camera is only pier-high, so the audience is seen over it), and the great stone doors in its
    south wall (one leaf, `door-great`, that swings while somebody is near).
  * Outside the doors, a bank of leaf-litter and moss between the hill and the Forest River, with a
    small stone bridge over it to the south bank (the line of prisoners crosses it).
  * East of the hall, a passage with the cells either side: twelve small ones and, at its end behind
    a heavier door, Thorin's, deeper than the rest. Their doors are shut and barred, each a part
    (`sink-door-n0..n5`, `sink-door-s0..s5`, `sink-door-thorin`) that starts shown: a staging in
    which somebody is still to be locked in hides it until they are (*Prisoners*), one in which
    the doors are opened keys it away (*Barrels Out of Bond*).
  * The cellars, south of the hall and the cells: racks of wine, rows of barrels, straw, the butler's
    table with a ring of keys (`sink-keys`, a part the staging takes down when Bilbo takes them), the
    great trapdoor standing open over the dark stream, and the water-gate, an arch with its
    portcullis raised, where the stream goes out under the wall into the river.
  * The river is a flat `walk` sheet at `WATER` (the level a barrel floats at), the same sheet under
    the trapdoor, in the channel, and past the water-gate; a shallow bay of it on the far bank is
    where the elves make the raft.

The rock is part of `terrain` (one height per x, z), so nobody can stand in it by accident. Over
each hollow lies a lid of rock (`cover-hall`, `cover-cells`, `cover-cellar`), which the staging
lifts like the lid of a doll's house (the two south-east of the hall are low beside it, so that,
still shut, they don't stand in front of it: `near_lid_height`). Light: the hall's two braziers are `burn-brazier-a/b` parts
with an `fx-fire-*` marker under each, the cellar's is `burn-brazier-c`, so the staging lights
them (amount 1) as `goblin_town.py`'s fires are lit; `fx-lamp-*` are the torches and lanterns.

Everything shared with the other tiles is in `kit.py`.
"""

import math
import re
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix

sys.path.insert(0, str(Path(__file__).parent))
import kit  # noqa: E402
import lowpoly as lp  # noqa: E402
from kit import *  # noqa: E402,F403  (the shared tile pieces: see kit.py)
from kit import _hash  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
EVENTS = ROOT / 'content' / 'events' / 'third-age'
STAGINGS = [EVENTS / '2941-08-3-prisoners-of-the-elvenking' / 'staging.yaml',
            EVENTS / '2941-09-1-barrels-out-of-bond' / 'staging.yaml']

# The halls: stone cut and carved, kept pale and cool so the fires read warm against it. One finish
# for all (the site joins a node's colours into a draw call a finish), the palette as rich as it likes.
HALL_STONE = lp.material('hall_stone', '#8f9aa0')
HALL_STONE_DARK = lp.material('hall_stone_dark', '#68737c')
HALL_STONE_WARM = lp.material('hall_stone_warm', '#a49a86')
PILLAR = lp.material('pillar', '#a9b1a5')
PILLAR_BAND = lp.material('pillar_band', '#7f9a6a')
GOLD_LEAF = lp.material('gold_leaf', '#c9a644')
RED_LEAF = lp.material('red_leaf', '#a8402f')
BERRY = lp.material('berry', '#9a2a3a')
OAK_CARVED = lp.material('oak_carved', '#6e4a2c')
OAK_DARK = lp.material('oak_dark', '#4a3220')
HANGING = lp.material('hanging', '#3d6a4a')
HANGING_GOLD = lp.material('hanging_gold', '#b89a3c')
CELL_STONE = lp.material('cell_stone', '#6a6e70')
STRAW = lp.material('straw', '#c8a85a')
STRAW_DARK = lp.material('straw_dark', '#a8884a')
WINE_RED = lp.material('wine_red', '#5a1a2a')
GLASS = lp.material('glass', '#2d4a38')
CASK = lp.material('cask', '#7a5a38')
CASK_DARK = lp.material('cask_dark', '#5a4028')
CELLAR_FLAG = lp.material('cellar_flag', '#7d7468')
PEWTER = lp.material('pewter', '#9a9ea0')
LAMP_IRON = lp.material('lamp_iron', '#3b3a38', roughness=0.5, metallic=0.5)
KEY_IRON = lp.material('key_iron', '#2f2e2c', roughness=0.5, metallic=0.5)
BELT = lp.material('belt', '#4a3626')
GRATE = lp.material('grate', '#44423f', roughness=0.5, metallic=0.5)
EMBER = lp.material('ember', '#b8441f')
STREAM = lp.material('stream', '#1c3a46', roughness=0.08, metallic=0.3)
LITTER = lp.material('litter', '#8b6a30')
OPENING = lp.material('opening', '#101012')

# --- the plan ---------------------------------------------------------------------------------

FLOOR = 0.5          # every floor indoors
BANK = 0.1           # the bank outside the doors, and the far bank
WATER = -0.3         # the river, the channel and the pool under the trapdoor: what a barrel floats at
BED = -0.9           # the bottom of them
BAY_BED = -0.55      # the shallows where the raft is made
SEAT_TOP = 0.46      # the chair's seat above its floor (the dais) for a staging that sits the king
DAIS = 0.3           # the dais he stands on (it is `walk`: the ground there is its top)
CEIL = 2.5           # a lid's top above the floor under it

# (kind, ...) hollows in the site's x, z: negative `sd` inside, positive in the rock.
HALL = ('box', -6.3, -0.7, -6.3, -0.3)
HALL_DOOR = ('band', [(-5.2, -0.5), (-5.2, 1.2)], 0.8)
HALL_CELLAR = ('band', [(-1.25, -0.6), (-1.25, 1.2)], 0.55)
PASSAGE = ('band', [(-0.9, -3.4), (5.3, -3.4)], 0.6)
CELLS_N = ('box', 0.3, 5.1, -5.4, -4.0)
CELLS_S = ('box', 0.3, 5.1, -2.8, -1.4)
THORIN = ('box', 5.0, 6.7, -4.7, -2.1)
CELLAR = ('box', -1.9, 6.4, 0.6, 3.15)
POOL = ('box', 3.1, 4.7, 1.0, 2.2)                    # under the trapdoor
CHANNEL = ('band', [(3.9, 2.1), (3.9, 3.9)], 0.6)    # the stream out to the river, through the water-gate
BANK_W = ('box', -7.1, -2.3, 0.3, 4.0)               # between the hill and the river, west
BANK_S = ('box', -7.1, 7.1, 5.6, 7.1)                # the far bank
RIVER_PTS = [(-7.6, 4.85), (-4.5, 4.75), (-2.0, 4.3), (0.5, 4.6), (3.5, 4.4), (6.0, 4.8), (7.6, 4.6)]
RIVER = ('band', RIVER_PTS, 0.95)
BAY = ('ellipse', 2.9, 5.75, 1.5, 0.75)
BRIDGE_X = -3.5
TOW = [(7.9, 6.85), (-0.6, 6.85)]                    # the far bank's path: the raft elves come along it, two abreast

INDOORS = [HALL, HALL_DOOR, HALL_CELLAR, PASSAGE, CELLS_N, CELLS_S, THORIN, CELLAR]
WET = [POOL, CHANNEL, RIVER, BAY]
OUTSIDE = [BANK_W, BANK_S]
HOLLOWS = INDOORS + WET + OUTSIDE


def _sd(shape, x, z):
    if shape[0] == 'box':
        _, x0, x1, z0, z1 = shape
        cx, cz, hx, hz = (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2
        qx, qz = abs(x - cx) - hx, abs(z - cz) - hz
        return math.hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0)
    if shape[0] == 'ellipse':
        _, cx, cz, rx, rz = shape
        return (math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * min(rx, rz)
    _, pts, hw = shape
    return polyline_dist(pts, x, z)[0] - hw


def sd(x, z):
    return min(_sd(s, x, z) for s in HOLLOWS)


def group_sd(group, x, z):
    return min(_sd(s, x, z) for s in group)


def floor(x, z):
    """The level of the floor where there is one: indoors, the bank outside the doors and the ramp between."""
    wo = 1 - smooth(-0.3, 0.3, group_sd(OUTSIDE, x, z))
    f = FLOOR * (1 - wo) + BANK * wo
    wd = 1 - smooth(-0.3, 0.3, _sd(HALL_DOOR, x, z))
    ramp = BANK + (FLOOR - BANK) * smooth(0.9, -0.2, z)
    f = f * (1 - wd) + ramp * wd
    f += (noise(x * 0.9, z * 0.9, 5) - 0.5) * 0.05
    wr = smooth(0.1, 0.6, -group_sd([RIVER], x, z))                       # the river's bed
    f = f * (1 - wr) + (BED + 0.1 * (noise(x * 1.1, z * 1.1, 7) - 0.5)) * wr
    wc = smooth(0.1, 0.5, -group_sd([POOL, CHANNEL], x, z))              # the pool and the channel
    f = f * (1 - wc) + (BED + 0.06 * (noise(x * 1.3, z * 1.3, 9) - 0.5)) * wc
    wb = smooth(0.05, 0.5, -_sd(BAY, x, z))                               # the shallows
    f = f * (1 - wb) + BAY_BED * wb
    return f


def rise(x, z):
    """How high the rock stands over the floor: a curb at the camera's corner, a wall at the back."""
    u = (x + z) / 2
    crag = 0.75 + 0.5 * noise(x * 0.55, z * 0.55, 11) + 0.3 * (noise(x * 1.5, z * 1.5, 13) - 0.5)
    return (0.4 + 1.9 * smooth(-0.5, -5.0, u)) * crag


def base_height(x, z):
    """The ground, rock included: the hollows are the walkable floor."""
    s = sd(x, z)
    return floor(x, z) + rise(x, z) * smooth(0.0, 0.8, s)


def lid_height(x, z):
    flat = floor(x, z) + CEIL + (noise(x * 0.8, z * 0.8, 23) - 0.5) * 0.3
    return max(flat, base_height(x, z) + 0.05)


# The cellar's and the cells' lids are still shut through the gates and the audience, south-east of the
# hall, where the camera looks from: at the hall's height they were a dark mass in front of it (#461).
# So they are low beside the hall, clear of the cells' jambs (1.4) and the captain's chair, and rise to
# the hall's height further off, over the lamp-posts and torches. Measured from the floor indoors, not
# from the ground: over the water the ground drops, and the water-gate's arch stood through the lid.
LID_LOW = 1.5


def near_lid_height(x, z):
    d = _sd(HALL, x - 1.2, z - 1.2)                    # how far out of the hall's shadow, along the view
    far = smooth(0.8, 1.9, d)
    flat = FLOOR + LID_LOW + (CEIL - LID_LOW) * far + (noise(x * 0.8, z * 0.8, 23) - 0.5) * (0.08 + 0.22 * far)
    return max(flat, base_height(x, z) + 0.05)


kit.ground = kit.top = base_height
kit.DEPTH = 1.9


def staged_points():
    """Every place the staging puts a figure: scattered things are kept off them."""
    out = []
    for s in STAGINGS:
        if s.exists():
            out += [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', s.read_text())]
    return out


KEEP = staged_points()


def clear(x, z, r=0.8):
    return all(math.dist((x, z), p) > r for p in KEEP)


def on_floor(x, z, margin=0.4):
    return sd(x, z) < -margin


# --- the ground, painted face by face ---------------------------------------------------------

SLATE = hexc('#5f666d')
SLATE_B = hexc('#6d747b')
FLAG = hexc('#6f685e')
FLAG_B = hexc('#7e766a')
CELL_C = hexc('#5b5a57')
LEAFLITTER = hexc('#8d7237')
LEAFLITTER_B = hexc('#6f7a3a')
MOSSY = hexc('#5f7f3a')
GRAVEL = hexc('#8a8478')
BED_C = hexc('#1c2a30')
WETSTONE = hexc('#4a5358')
ROCK_A = hexc('#8f8a80')
ROCK_B = hexc('#6f6a62')
ROCK_C = hexc('#857a68')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.06
    s = sd(x, z)
    n = noise(x * 0.8, z * 0.8, 17)
    if s > 0.25:                                       # rock: banded, darker towards the back
        c = mix(ROCK_A, ROCK_B, smooth(0.3, 0.75, n))
        c = mix(c, ROCK_C, 0.45 * noise(x * 1.7, z * 1.7, 19))
        return clamp_colour(c, j)
    if group_sd([RIVER, BAY, POOL, CHANNEL], x, z) < 0.15:       # under the water
        return clamp_colour(mix(BED_C, WETSTONE, 0.5 * n), j)
    if group_sd(OUTSIDE, x, z) < 0.25:                           # leaf litter, moss, a gravel shore
        c = mix(LEAFLITTER, LEAFLITTER_B, smooth(0.35, 0.65, n))
        c = mix(c, MOSSY, 0.4 * noise(x * 1.9, z * 1.9, 23))
        c = mix(c, GRAVEL, smooth(1.2, 0.0, group_sd([RIVER, BAY], x, z)) * 0.7)
        return clamp_colour(c, j)
    c = mix(SLATE, SLATE_B, n)                                   # the hall: dark polished slate
    if _sd(CELLAR, x, z) < 0.3 or _sd(HALL_CELLAR, x, z) < 0.3:
        c = mix(FLAG, FLAG_B, n)                                 # the cellar: flags and straw dust
    if group_sd([CELLS_N, CELLS_S, THORIN, PASSAGE], x, z) < 0.3:
        c = mix(CELL_C, FLAG, 0.3 + 0.3 * n)
    if _sd(HALL_DOOR, x, z) < 0.3:
        c = mix(c, MOSSY, 0.3 * smooth(0.0, 1.2, z))
    c = mix(c, WETSTONE, 0.55 * smooth(0.4, 0.0, group_sd([POOL, CHANNEL], x, z)))   # wet at the water
    c = mix(c, ROCK_A, smooth(-0.35, 0.25, s))                   # the foot of the walls
    return clamp_colour(c, j)


def rock_strata(y, surface, seed, x=0.0):
    """The cut face of the hill: bands of grey and warm rock."""
    j = (_hash(x * 7.3 + y * 3.1, y * 5.7, seed) - 0.5) * 0.1
    n = noise(x * 0.9, y * 3.0, seed + 2)
    c = mix(mix(ROCK_A, ROCK_C, n), ROCK_B, smooth(0.2, 1.4, surface - y) * 0.7)
    if noise(x * 0.5, y * 6.0, seed + 4) > 0.72:
        c = mix(c, ROCK_B, 0.6)
    return clamp_colour(c, j)


kit.strata = rock_strata


# --- the water: `walk`, one sheet ---------------------------------------------------------------

def water():
    """A flat dark sheet over the cells that are lower than it: the river, the channel, the pool."""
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
            add(bm, STREAM)
    out_of()


# --- the lids ----------------------------------------------------------------------------------------

LID_A = hexc('#928d83')
LID_B = hexc('#757067')
LID_MOSS = hexc('#6f7f45')


def lid_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.08
    c = mix(LID_A, LID_B, smooth(0.3, 0.75, noise(x * 0.9, z * 0.9, 31)))
    if noise(x * 0.6, z * 0.6, 37) > 0.6:             # the hill is grassed over
        c = mix(c, LID_MOSS, 0.55)
    return clamp_colour(c, j)


def lid(name, member, height=lid_height):
    """A slab of the hill over the cells where `member(x, z)` holds, with its cut sides down to the rock."""
    p = Painted(tuned=True)
    n = round(2 * HALF / STEP)
    xs = [-HALF + 2 * HALF * i / n for i in range(n + 1)]
    zs = [-HALF + 2 * HALF * j / n for j in range(n + 1)]
    H = [[height(x, z) for z in zs] for x in xs]
    inside = [[member((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2) for j in range(n)] for i in range(n)]

    def has(i, j):
        return 0 <= i < n and 0 <= j < n and inside[i][j]

    for i in range(n):
        for j in range(n):
            if not inside[i][j]:
                continue
            a = P(xs[i], H[i][j], zs[j])
            b = P(xs[i + 1], H[i + 1][j], zs[j])
            c = P(xs[i], H[i][j + 1], zs[j + 1])
            d = P(xs[i + 1], H[i + 1][j + 1], zs[j + 1])
            tris = ((a, c, d), (a, d, b)) if (i + j) % 2 else ((a, c, b), (b, c, d))
            for k, tri in enumerate(tris):
                cx = sum(q.x for q in tri) / 3
                cz = -sum(q.y for q in tri) / 3
                p.face(list(tri), lid_colour(cx, cz, 41 + k))
            for di, dj, e0, e1 in ((0, -1, (i, j), (i + 1, j)), (0, 1, (i + 1, j + 1), (i, j + 1)),
                                   (-1, 0, (i, j + 1), (i, j)), (1, 0, (i + 1, j), (i + 1, j + 1))):
                if has(i + di, j + dj):
                    continue
                (ia, ja), (ib, jb) = e0, e1
                ya, yb = H[ia][ja], H[ib][jb]
                ga = min(ya, base_height(xs[ia], zs[ja]) - 0.05)
                gb = min(yb, base_height(xs[ib], zs[jb]) - 0.05)
                if ya - ga < 0.02 and yb - gb < 0.02:
                    continue
                cx, cz = (xs[ia] + xs[ib]) / 2, (zs[ja] + zs[jb]) / 2
                p.quad(P(xs[ia], ya, zs[ja]), P(xs[ib], yb, zs[jb]), P(xs[ib], gb, zs[jb]), P(xs[ia], ga, zs[ja]),
                       clamp_colour(mix(LID_B, ROCK_B, 0.5), (_hash(cx, cz, 5) - 0.5) * 0.1))
    return finish_painted(name, p)


def in_hall(x, z):
    return _sd(HALL, x, z) < 0.9 and x < -0.4 and z < 0.05


def in_cells(x, z):
    return group_sd([PASSAGE, CELLS_N, CELLS_S, THORIN], x, z) < 0.9 and x >= -0.4 and z < -0.9


def in_cellar(x, z):
    return z >= 0.05 and group_sd([CELLAR, HALL_CELLAR], x, z) < 0.9 and group_sd(OUTSIDE + [RIVER, BAY], x, z) > 0.2


def painted_part(name, parts, tuned=True):
    """Parts of many colours as one painted mesh: a part the site hides is drawn as exported, so
    each material of it would be a draw call of its own."""
    painted = Painted(tuned=tuned)       # `tuned=False` for a composite of flat materials that stands beside flat ones (#410)
    for part in parts:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return finish_painted(name, painted)


# --- small helpers -----------------------------------------------------------------------------------

def tilt_box(c, size, rotx=0.0, roty=0.0, mat=None):
    """A box turned about the site's x axis (`rotx`) and then y (`roty`): leaning planks and a lifted flap."""
    add(lp.box(P(*c), (size[0], size[2], size[1]),
               rotation=Euler((rotx, 0, roty)).to_matrix() if (rotx or roty) else None), mat)


def wall_point(cx, cz, angle, start=0.4):
    d = start
    while sd(cx + math.cos(angle) * d, cz + math.sin(angle) * d) < -0.05 and d < 12:
        d += 0.05
    return cx + math.cos(angle) * d, cz + math.sin(angle) * d


def flush(x, z):
    return base_height(x, z)


# --- the great hall ---------------------------------------------------------------------------------

THRONE = (-3.6, -5.35)                          # the king's chair, against the north wall
BRAZIERS = [(-5.35, -4.7), (-1.85, -4.7), (4.95, 2.55)]      # two in the hall, one in the cellars (east of the stream, off the floor where the barrels are packed)
PILLARS = [(x, z) for x in (-5.5, -1.9) for z in (-4.1, -2.5, -0.9)]


PIER_H = 0.95         # the camera-side row stands this high: a pier, not a column the camera must look past


def pillars():
    for k, (x, z) in enumerate(PILLARS):
        y = base_height(x, z)
        if x > -3.0:      # the camera's side: its capitals stood between the lens and the king's audience (#293)
            bx((x, y + 0.08, z), (0.62, 0.16, 0.62), HALL_STONE_DARK)                # plinth
            add(lp.cone(P(x, y + 0.14, z), P(x, y + PIER_H - 0.1, z), 0.2, sides=8), PILLAR)
            cyl((x, y + 0.5, z), 0.235, 0.1, PILLAR_BAND, sides=8)
            cyl((x, y + PIER_H - 0.06, z), 0.3, 0.12, PILLAR_BAND, sides=8)           # a flat cap
            continue
        bx((x, y + 0.08, z), (0.62, 0.16, 0.62), HALL_STONE_DARK)                    # plinth
        add(lp.cone(P(x, y + 0.14, z), P(x, y + CEIL - 0.1, z), 0.2, sides=8), PILLAR)  # a tapered shaft
        cyl((x, y + 0.7, z), 0.235, 0.12, PILLAR_BAND, sides=8)
        cyl((x, y + 1.5, z), 0.215, 0.1, PILLAR_BAND, sides=8)
        add(lp.cone(P(x, y + CEIL - 0.06, z), P(x, y + CEIL - 0.55, z), 0.4, sides=8), PILLAR)     # a cup of a capital
        cyl((x, y + CEIL - 0.1, z), 0.42, 0.1, PILLAR_BAND, sides=8)
        for q in range(6):                                                                         # with leaves over its rim
            a = 1.05 * q + 0.5 * (k % 2)
            add(lp.cone(P(x + math.cos(a) * 0.3, y + CEIL - 0.3, z + math.sin(a) * 0.3),
                        P(x + math.cos(a) * 0.5, y + CEIL - 0.02, z + math.sin(a) * 0.5), 0.08, sides=4),
                GOLD_LEAF if (q + k) % 2 else RED_LEAF)


def throne():
    """The dais and the king's chair: carved oak, a high back worked with branches, a crown's worth of berries."""
    x, z = THRONE
    y = base_height(x, z)
    into(walk_parts)                     # the dais is stood on
    bx((x, y + DAIS / 2, z - 0.1), (2.7, DAIS, 1.5), HALL_STONE_WARM)
    bx((x, y + 0.15, z + 0.95), (1.9, 0.3, 0.45), HALL_STONE_WARM)
    out_of()
    d = y + DAIS
    bx((x, d + SEAT_TOP / 2 - 0.02, z), (0.78, SEAT_TOP, 0.62), OAK_CARVED)         # seat block
    bx((x, d + 1.05, z - 0.3), (0.74, 1.5, 0.12), OAK_CARVED)                         # back
    for s in (-1, 1):
        bx((x + s * 0.4, d + 0.7, z - 0.02), (0.1, 0.1, 0.55), OAK_DARK)             # armrests
        add(lp.cone(P(x + s * 0.4, d + 0.45, z + 0.2), P(x + s * 0.4, d + 0.75, z + 0.22), 0.05, sides=4), OAK_DARK)
    for k in range(7):                                                               # branches over the back
        a = -1.1 + 0.37 * k
        add(lp.cone(P(x + math.sin(a) * 0.28, d + 1.7, z - 0.32),
                    P(x + math.sin(a) * 0.75, d + 2.15 + 0.15 * math.cos(a * 3), z - 0.34), 0.04, sides=4), OAK_DARK)
        bl((x + math.sin(a) * 0.74, d + 2.15 + 0.15 * math.cos(a * 3), z - 0.34), (0.07, 0.04, 0.07),
           RED_LEAF if k % 2 else GOLD_LEAF, subdiv=0)
    for k in range(5):
        bl((x - 0.25 + 0.12 * k, d + 1.82, z - 0.28), (0.04, 0.04, 0.04), BERRY, subdiv=0)
    for s in (-1, 1):                                                                # hangings behind the king
        bx((x + s * 1.1, d + 1.5, z - 0.8), (0.55, 2.2, 0.05), HANGING)
        bx((x + s * 1.1, d + 2.45, z - 0.8), (0.55, 0.1, 0.07), HANGING_GOLD)


def braziers():
    """Stone bowls on pedestals; the flame is a `burn-brazier-<k>` part with an `fx-fire-<k>` marker. Returns both."""
    flames, marks = [], []
    for n, (x, z) in enumerate(BRAZIERS):
        y = base_height(x, z)
        cyl((x, y, z), 0.2, 0.55, HALL_STONE_DARK, sides=7)
        cyl((x, y + 0.5, z), 0.36, 0.14, HALL_STONE, sides=8)
        bl((x, y + 0.66, z), (0.3, 0.06, 0.3), EMBER, subdiv=0)
        bucket = []
        into(bucket)
        for k in range(5):
            a = 6.283 * k / 5 + 0.3
            add(lp.cone(P(x + math.cos(a) * 0.15, y + 0.65, z + math.sin(a) * 0.15),
                        P(x + math.cos(a) * 0.05, y + 1.05 + 0.15 * (k % 3), z + math.sin(a) * 0.05), 0.12, sides=4),
                GLOW_FIRE)
        add(lp.cone(P(x, y + 0.65, z), P(x, y + 1.3, z), 0.1, sides=5), GLOW_FIRE)
        out_of()
        name = f'burn-brazier-{"abc"[n]}'
        flames.append((name, bucket))
        marks.append((f'fx-fire-brazier-{"abc"[n]}', (x, y + 0.95, z)))
    return flames, marks


def rug():
    """A long rug from the doors to the dais: walked on, so the feet stand on it."""
    into(walk_parts)
    way = [(-5.2, 0.4), (-5.0, -1.2), (-4.2, -2.6), (-3.7, -3.8), (-3.6, -4.6)]
    strip(resample(way, 0.4), 0.42, RUG, lift=0.02, wobble=0.0)
    strip(resample(way, 0.4), 0.2, RUG_GOLD, lift=0.025, wobble=0.0)
    out_of()


def great_doors():
    """The great stone doors in the hall's south wall: a frame of dressed stone and one leaf, hinged
    at its west edge, that swings inward while somebody is near. Returns the leaf."""
    x = -5.2
    z = -0.3
    y = base_height(x, z - 0.2)
    for s in (-1, 1):                                    # jambs
        bx((x + s * 0.88, y + 1.2, z), (0.38, 2.4, 0.5), HALL_STONE)
        bx((x + s * 0.88, y + 0.1, z), (0.5, 0.2, 0.62), HALL_STONE_DARK)
    bx((x, y + 2.5, z), (2.4, 0.38, 0.5), HALL_STONE)                                # lintel
    bx((x, y + 2.82, z), (1.9, 0.3, 0.46), HALL_STONE_WARM)                          # a course above it
    for k in range(5):                                                               # a carved leaf-and-berry frieze
        bl((x - 0.7 + 0.35 * k, y + 2.52, z + 0.27), (0.1, 0.05, 0.05), GOLD_LEAF if k % 2 else RED_LEAF, subdiv=0)
    bucket = []
    into(bucket)
    hinge = x - 0.7
    bx((x - 0.345, y + 1.1, z), (0.69, 2.2, 0.12), HALL_STONE_DARK)                  # the west leaf, along +x
    for k in range(3):
        bx((x - 0.345, y + 0.45 + 0.7 * k, z + 0.07), (0.65, 0.08, 0.04), LAMP_IRON)  # iron straps
    bl((x - 0.1, y + 1.05, z + 0.1), (0.07, 0.07, 0.04), PEWTER, subdiv=0)
    out_of()
    # the east leaf stands open for good against its jamb (the door system swings one leaf along +x)
    ex = x + 0.69
    bx((ex, y + 1.1, z - 0.36), (0.12, 2.2, 0.69), HALL_STONE_DARK)
    for k in range(3):
        bx((ex + 0.07, y + 0.45 + 0.7 * k, z - 0.36), (0.04, 0.08, 0.65), LAMP_IRON)
    bl((ex + 0.1, y + 1.05, z - 0.1), (0.04, 0.07, 0.07), PEWTER, subdiv=0)
    return hinge_object('door-great', bucket, (hinge, y, z))


def torches(spots):
    """Torches on walls: a bracket, a wrapped head, a flame lit at dusk. Returns light spots (x, y, z)."""
    lights = []
    for x, z, a_deg in spots:
        a = math.radians(a_deg)
        wx, wz = x - math.cos(a) * 0.1, z - math.sin(a) * 0.1
        y = base_height(x, z) + 1.35
        add(lp.cone(P(wx, y, wz), P(wx - math.cos(a) * 0.12, y + 0.5, wz - math.sin(a) * 0.12), 0.035, sides=5), LAMP_IRON)
        bl((wx, y + 0.55, wz), (0.07, 0.08, 0.07), OAK_DARK, subdiv=0)
        add(lp.cone(P(wx, y + 0.55, wz), P(wx, y + 0.85, wz), 0.07, sides=4), GLOW_FIRE)
        lights.append((wx, y + 0.75, wz))
    return lights


def lanterns(spots):
    """Lanterns on an iron lamp-post with an arm, so they hang from something that stays when the lid lifts.
    `spots` are (x, z) of the post's foot; the arm reaches 0.45 to the west. The flame is a fire (lit by
    the hearth), like the torches'."""
    lights = []
    for x, z in spots:
        y0 = base_height(x, z)
        top = y0 + 1.7
        add(lp.cone(P(x, y0, z), P(x, top, z), 0.04, sides=5), LAMP_IRON)
        bx((x, y0 + 0.08, z), (0.2, 0.16, 0.2), HALL_STONE_DARK)
        bx((x - 0.22, top, z), (0.5, 0.04, 0.04), LAMP_IRON)                         # the arm
        lx = x - 0.45
        add(lp.cone(P(lx, top, z), P(lx, top - 0.18, z), 0.012, sides=3), LAMP_IRON)  # the chain
        bx((lx, top - 0.18, z), (0.22, 0.04, 0.22), LAMP_IRON)                      # the cap
        bx((lx, top - 0.46, z), (0.22, 0.04, 0.22), LAMP_IRON)                      # the base
        for sx in (-1, 1):
            for sz in (-1, 1):
                bx((lx + sx * 0.1, top - 0.32, z + sz * 0.1), (0.03, 0.28, 0.03), LAMP_IRON)
        bl((lx, top - 0.32, z), (0.16, 0.22, 0.16), GLOW_FIRE, subdiv=0)           # the flame, seen between the posts
        lights.append((lx, top - 0.32, z))
    return lights


def hall_things():
    """Hangings down the north wall, a long bench or two along the pillars, a carved screen."""
    for k, x in enumerate((-5.6, -1.6)):                       # banners between the pillars and the wall
        y = base_height(x, -6.0) + 0.9
        bx((x, y + 0.6, -5.95), (0.6, 1.8, 0.05), HANGING)
        bx((x, y + 1.55, -5.93), (0.7, 0.1, 0.07), HANGING_GOLD)
        bl((x, y + 0.7, -5.9), (0.14, 0.2, 0.03), GOLD_LEAF if k % 2 else RED_LEAF, subdiv=0)
    for z in (-3.3, -1.7):                                     # benches along the west aisle; the east one is the way
        for x in (-6.0,):                                      # from the cells to the cellar (barrels-out-of-bond, #294)
            y = base_height(x, z)
            bx((x, y + 0.2, z), (0.35, 0.4, 1.0), OAK_CARVED)


# --- the cells ---------------------------------------------------------------------------------------

CELL_W = 0.8
CELL_XS = [0.3 + CELL_W * k for k in range(7)]                          # the partitions' x
CURB = 0.4                                                                # what the camera looks over, in front
JAMB = 0.1                                                                # a partition and its jamb: the rest of CELL_W is the way in
SIDES = ((-4.0, -5.4, 1), (-2.8, -1.4, -1))                              # (passage edge z, cell back z, dir)


def cells():
    """Partitions between the cells, a shut barred door each (a part), straw and a bucket. The door is the
    whole front, between a thin jamb on each partition line, so the open way is wider than any dwarf (#445)."""
    doors = []
    n = 0
    for edge, back, dirn in SIDES:
        for k in range(6):
            x0, x1 = CELL_XS[k], CELL_XS[k + 1]
            xc = (x0 + x1) / 2
            y = base_height(xc, (edge + back) / 2)
            for xp in (x0,) + ((x1,) if k == 5 else ()):                  # partitions: a curb the camera sees over
                # a little thinner than its jamb: iron and stone on one plane flicker as the camera moves
                bx((xp, y + CURB / 2, (edge + back) / 2), (JAMB - 0.02, CURB, abs(edge - back)), CELL_STONE)
                if xp < CELL_XS[-1] - 0.01:                                          # (Thorin's stone post is the last jamb)
                    bx((xp, y + 0.7, edge), (JAMB, 1.4, 0.12), LAMP_IRON)              # the jamb the door hangs from
            # the back wall: tall behind the north row, a curb on the camera's side (the south row)
            wall_h = CURB if dirn < 0 else 1.3
            bx((xc, y + wall_h / 2, back + 0.04 * dirn * -1), (CELL_W, wall_h, 0.12), CELL_STONE)
            # the door, shut: a barred leaf from jamb to jamb, a part the staging shows (`sink-door-*`)
            # once its dwarf is in; as built it stands shut, as the second event starts them
            shut = []
            into(shut)
            half = (CELL_W - JAMB) / 2
            for sx in (-half + 0.025, half - 0.025):
                bx((xc + sx, y + 0.65, edge), (0.05, 1.3, 0.06), OAK_DARK)
            for q in range(4):
                bx((xc + (q - 1.5) * 0.13, y + 0.65, edge), (0.03, 1.2, 0.03), GRATE)
            for ry in (0.08, 0.7, 1.28):
                bx((xc, y + ry, edge), (2 * half, 0.06, 0.06), OAK_DARK)
            bx((xc + half - 0.09, y + 0.62, edge + 0.04), (0.08, 0.1, 0.03), LAMP_IRON)     # the lock
            out_of()
            doors.append(painted_part(f"sink-door-{'n' if dirn > 0 else 's'}{k}", shut, tuned=False))
            bx((xc, y + 0.04, (edge + back) / 2 + 0.15 * dirn), (0.5, 0.08, 0.5), STRAW if n % 2 else STRAW_DARK)
            if n % 3 == 0:
                cyl((xc + 0.2, y, back + 0.3 * dirn), 0.07, 0.14, OAK_DARK, sides=6)
            n += 1
    # Thorin's cell: deeper, behind a heavier door at the passage's end, on the last partition's line so
    # its posts stand in nobody's doorway
    y = base_height(5.9, -3.4)
    xf = CELL_XS[-1]
    for s in (-1, 1):
        bx((xf, y + 0.65, -3.4 + s * 0.62), (JAMB, 1.3, 0.26), HALL_STONE_DARK)     # the posts
    bx((xf, y + 1.3, -3.4), (JAMB, 0.12, 1.5), HALL_STONE_DARK)                      # a bar across, over their heads
    for q in range(4):
        bx((xf, y + 0.62, -3.0 + 0.1 * q - 0.15), (0.03, 1.24, 0.03), GRATE)
    shut = []                                                                          # the door, shut across the gap between the post and the grate: `sink-door-thorin`
    into(shut)
    bx((xf, y + 0.61, -3.52), (0.08, 1.22, 0.74), OAK_DARK)
    for ry in (0.3, 0.85):
        bx((xf - 0.03, y + ry, -3.52), (0.04, 0.07, 0.72), GRATE)                    # (inside the leaf's ends)
    bx((xf - 0.05, y + 0.6, -3.3), (0.03, 0.12, 0.1), LAMP_IRON)                     # the lock
    out_of()
    doors.append(painted_part('sink-door-thorin', shut, tuned=False))
    bx((6.0, y + 0.03, -3.4), (1.1, 0.06, 1.2), STRAW)
    bx((6.55, y + CURB / 2, -3.4), (0.12, CURB, 2.6), CELL_STONE)                  # the east wall, camera's side: a curb
    return doors


# --- the cellars ------------------------------------------------------------------------------------

TABLE = (-1.05, 2.35)           # at the cellar's south-west, so the way in from the hall (z about 1) stays open
TRAPDOOR = (3.9, 1.6)         # the middle of the opening; it is 1.6 x 1.2
GATE_Z = 3.35


def cask(x, z, upright=True, rot=0.0, seed=0):
    y = base_height(x, z)
    if upright:
        cyl((x, y, z), 0.27, 0.78, CASK if seed % 2 else CASK_DARK, sides=9)
        for q in (0.12, 0.62):
            cyl((x, y + q, z), 0.285, 0.04, LAMP_IRON, sides=9)
        cyl((x, y + 0.78, z), 0.24, 0.03, CASK_DARK, sides=9)
    else:
        cyl((x, y + 0.27, z), 0.27, 0.78, CASK if seed % 2 else CASK_DARK, sides=9, axis='x' if rot == 0 else 'z')
        for q in (-0.25, 0.25):
            if rot == 0:
                cyl((x + q, y + 0.27, z), 0.285, 0.04, LAMP_IRON, sides=9, axis='x')
            else:
                cyl((x, y + 0.27, z + q), 0.285, 0.04, LAMP_IRON, sides=9, axis='z')
        bx((x, y + 0.04, z), (0.9 if rot == 0 else 0.3, 0.08, 0.3 if rot == 0 else 0.9), OAK_DARK)


def barrels_and_racks():
    # The floor west of the pool is where the dwarves are packed into their barrels (barrels-out-of-bond, #294):
    # the casks stand in the east alcove instead, beyond the stream, where nobody walks.
    for k, (x, z) in enumerate(((5.75, 2.85), (5.6, 2.3))):
        cask(x, z, upright=True, seed=k)
    cask(5.4, 1.45, upright=False, rot=0, seed=1)
    # racks of wine along the east wall and the north wall east of the pool
    for rx, rz, along in ((5.7, 0.85, 'x'), (6.15, 1.9, 'z')):
        y = base_height(rx, rz)
        for q in range(2):
            if along == 'x':
                bx((rx, y + 0.5 + 0.55 * q, rz), (1.2, 0.05, 0.4), OAK_DARK)
            else:
                bx((rx, y + 0.5 + 0.55 * q, rz), (0.4, 0.05, 1.5), OAK_DARK)
        for post in (-0.55, 0.55) if along == 'x' else (-0.7, 0.7):
            bx((rx + (post if along == 'x' else 0), y + 0.6, rz + (post if along != 'x' else 0)),
               (0.06, 1.2, 0.06), OAK_DARK)
        for q in range(2):
            for b in range(5):
                bx_ = rx + (-0.45 + 0.22 * b if along == 'x' else 0.0)
                bz_ = rz + (-0.55 + 0.28 * b if along != 'x' else 0.0)
                bl((bx_, y + 0.6 + 0.55 * q, bz_), (0.07, 0.07, 0.07), GLASS if (b + q) % 2 else WINE_RED, subdiv=0)
    # straw, where the barrels are packed
    rnd = lp.seeded(91)
    for _ in range(12):
        x, z = rnd.uniform(-1.7, 2.9), rnd.uniform(1.4, 2.9)
        if not clear(x, z, 0.5) or _sd(CELLAR, x, z) > -0.3:
            continue
        bl((x, base_height(x, z) + 0.02, z), (rnd.uniform(0.2, 0.4), 0.03, rnd.uniform(0.18, 0.3)), STRAW_DARK, subdiv=0)


def table_and_keys():
    """The butler's table: a jug, cups, the captain's chair with his belt and, on it, the ring of keys
    (`sink-keys`, a part the staging takes down)."""
    x, z = TABLE
    y = base_height(x, z)
    bx((x, y + 0.5, z), (1.5, 0.08, 0.75), OAK_CARVED)
    for sx in (-0.6, 0.6):
        for sz in (-0.28, 0.28):
            bx((x + sx, y + 0.25, z + sz), (0.08, 0.5, 0.08), OAK_DARK)
    for sx in (-0.45, 0.45):
        for sz in (-0.7, 0.7):
            cyl((x + sx, y, z + sz), 0.17, 0.32, OAK_CARVED, sides=6)
    cyl((x - 0.35, y + 0.54, z + 0.05), 0.1, 0.24, CASK_DARK, sides=7)               # the jug
    for k in range(3):
        cyl((x + 0.1 + 0.18 * k, y + 0.54, z - 0.15 + 0.1 * (k % 2)), 0.05, 0.08, PEWTER, sides=6)
    bl((x + 0.55, y + 0.56, z + 0.2), (0.15, 0.05, 0.1), BREAD, subdiv=0)
    # the captain's chair at the table's east end, his belt hung over its back, and on the belt the ring of
    # keys (`sink-keys`: ch. 9 has Bilbo slip them from the captain's belt)
    cx = x + 1.0
    bx((cx, y + 0.42, z), (0.42, 0.05, 0.42), OAK_CARVED)
    for sx in (-0.17, 0.17):
        for sz in (-0.17, 0.17):
            bx((cx + sx, y + 0.2, z + sz), (0.05, 0.4, 0.05), OAK_DARK)
    bx((cx + 0.19, y + 0.82, z), (0.05, 0.74, 0.44), OAK_CARVED)                    # the high back
    bx((cx + 0.19, y + 1.22, z), (0.07, 0.08, 0.5), OAK_DARK)
    bx((cx + 0.15, y + 0.78, z), (0.05, 0.14, 0.4), BELT)                           # the belt over the back
    bx((cx + 0.15, y + 0.5, z - 0.1), (0.05, 0.34, 0.07), BELT)                     # its tail
    bl((cx + 0.14, y + 0.7, z + 0.0), (0.03, 0.08, 0.1), PEWTER, subdiv=0)          # the buckle
    keys = []
    into(keys)
    ring_z = z + 0.12
    ring_x = cx + 0.11
    ring_y = y + 0.64
    cyl((ring_x, ring_y, ring_z), 0.07, 0.02, KEY_IRON, sides=8, axis='x')           # the ring, edge on
    for k in range(4):
        kz = ring_z + (k - 1.5) * 0.045
        bx((ring_x + 0.01, ring_y - 0.15 - 0.02 * (k % 2), kz), (0.015, 0.22, 0.025), KEY_IRON)
        bl((ring_x + 0.01, ring_y - 0.27 - 0.02 * (k % 2), kz), (0.02, 0.05, 0.05), KEY_IRON, subdiv=0)
    out_of()
    return painted_part('sink-keys', keys)


def trapdoor():
    """The great trapdoor stands open over the pool: a coping of stone round it, the flap leaning back on
    the north edge, a ring and a hasp."""
    x, z = TRAPDOOR
    y = FLOOR
    for s in (-1, 1):
        bx((x + s * 0.88, y + 0.06, z), (0.16, 0.12, 1.3), HALL_STONE_DARK)
        bx((x, y + 0.06, z + s * 0.68), (1.9, 0.12, 0.16), HALL_STONE_DARK)
    # the flap: a plank leaf hinged on the north edge and tipped up, resting back against the stone
    tilt_box((x, y + 0.5, z - 0.78), (1.6, 0.08, 1.2), rotx=-1.2, mat=OAK_CARVED)
    for q in (-0.5, 0.0, 0.5):
        tilt_box((x + q, y + 0.5 + 0.0, z - 0.8 - 0.03), (0.08, 0.1, 1.25), rotx=-1.2, mat=OAK_DARK)
    bl((x, y + 0.9, z - 0.43), (0.08, 0.08, 0.03), PEWTER, subdiv=0)
    # a chain's worth of iron at the hinge
    for s in (-0.6, 0.6):
        cyl((x + s, y + 0.07, z - 0.68), 0.05, 0.1, LAMP_IRON, sides=5, axis='x')


def water_gate():
    """The arch the stream goes out by, in the cellars' south wall, with its portcullis raised."""
    x, z = 3.9, GATE_Z
    for s in (-1, 1):
        bx((x + s * 0.88, 0.55, z), (0.42, 1.9, 0.6), HALL_STONE)
        bx((x + s * 0.88, -0.28, z), (0.5, 0.6, 0.7), HALL_STONE_DARK)
    for k in range(5):                                                   # the arch, in stones
        a = math.pi * (k + 0.5) / 5
        bx((x - math.cos(a) * 0.82, 1.5 + math.sin(a) * 0.38, z), (0.3, 0.3, 0.6), HALL_STONE_WARM, rot=0)
    bx((x, 2.0, z), (2.2, 0.3, 0.62), HALL_STONE)
    for x0, x1 in ((-1.9, 3.0), (4.8, 6.4)):                              # the wall it stands in
        for k in range(int((x1 - x0) / 0.45)):
            xx = x0 + 0.45 * (k + 0.5)
            h = 0.3 + 0.05 * ((k * 7) % 3)                                   # a curb: the camera looks over it
            bx((xx, base_height(xx, z) + h / 2 - 0.05, z), (0.46, h, 0.55), HALL_STONE_DARK if k % 2 else HALL_STONE)
    # the portcullis: drawn up into the arch's head, its points clear of the water
    for k in range(7):
        bx((x - 0.54 + 0.18 * k, 1.38, z - 0.1), (0.04, 0.55, 0.05), GRATE)
        add(lp.cone(P(x - 0.54 + 0.18 * k, 1.1, z - 0.1), P(x - 0.54 + 0.18 * k, 1.0, z - 0.1), 0.03, sides=3), GRATE)
    for q in (1.2, 1.55):
        bx((x, q, z - 0.1), (1.2, 0.04, 0.05), GRATE)
    for s in (-1, 1):                                                    # the winch's chain
        add(lp.cone(P(x + s * 0.6, 1.62, z - 0.1), P(x + s * 0.6, 2.3, z - 0.1), 0.02, sides=3), LAMP_IRON)


def bridge():
    """A small stone bridge over the river, near the doors: the deck is walked on, and the river runs under it."""
    x = BRIDGE_X
    z0, z1 = 2.8, 6.2
    top_ = BANK + 0.16
    into(walk_parts)
    strip([(x, z0), (x, (z0 + z1) / 2), (x, z1)], 0.62, HALL_STONE_WARM, lift=top_ - BANK, height=lambda a, b: BANK, wobble=0.0)
    out_of()
    # open between its two abutments: the barrels go under, two abreast, the tops of them at about 0.05
    for a, b in ((3.45, 3.78), (5.34, 6.05)):
        bx((x, BANK - 0.24, (a + b) / 2), (1.3, 0.78, b - a), HALL_STONE_DARK)
    bx((x, BANK + 0.08, 4.75), (1.3, 0.12, 2.9), HALL_STONE)
    for s in (-1, 1):
        # (it stops short of the south bank: the prisoners turn onto the bridge there, and a last stone stood in them, #445)
        for z in (3.7, 4.2, 4.75, 5.3):
            bx((x + s * 0.62, top_ + 0.14, z), (0.14, 0.32, 0.4), HALL_STONE_DARK if int(z * 10) % 2 else HALL_STONE)


def trees_and_banks():
    """Beeches on the hill and the far bank, mossy stones, a drift of fallen leaves on the bank, reeds."""
    rnd = lp.seeded(51)
    n = 0
    for _ in range(300):
        if n >= 14:
            break
        x, z = rnd.uniform(-HALF + 0.4, HALF - 0.4), rnd.uniform(-HALF + 0.4, HALF - 0.4)
        s = sd(x, z)
        if s < 1.4 or not clear(x, z, 0.8) or math.dist((x, z), (BRIDGE_X, 4.8)) < 1.5:
            continue
        if (x + z) > 0 and rnd.random() < 0.8:
            continue
        tree(x, z, size=rnd.uniform(0.9, 1.35), kind='gold' if n % 2 else 'oak', seed=100 + n)
        n += 1
    for x in (-6.6, -5.8, -2.0, 0.4, 6.4):                        # the far bank (none at the bay: it would stand before the raft)
        if clear(x, 6.45, 0.8):
            tree(x, 6.5, size=0.95, kind='oak', seed=200 + int(x * 10))
    for k in range(18):                                            # stones on the banks, wet at the water
        x, z = rnd.uniform(-6.8, 6.8), rnd.uniform(0.4, 6.9)
        if not (0.05 < group_sd([RIVER, BAY], x, z) < 1.1) or not clear(x, z, 0.5) or group_sd([CELLAR], x, z) < 0.5:
            continue
        if abs(x - BRIDGE_X) < 0.9 or polyline_dist(TOW, x, z)[0] < 0.5:
            continue
        r = rnd.uniform(0.07, 0.17)
        rock((x, base_height(x, z) + r * 0.25, z), r, 300 + k, mat=HALL_STONE_DARK if k % 2 else HALL_STONE_WARM, moss=k % 3 == 0)
    for k in range(10):                                            # reeds in the bay and at the gate's mouth
        x, z = rnd.uniform(1.3, 4.5), rnd.uniform(6.2, 6.8)
        if _sd(BAY, x, z) > 0.4 or not clear(x, z, 0.4) or polyline_dist(TOW, x, z)[0] < 0.4:
            continue
        for q in range(3):
            add(lp.cone(P(x + 0.04 * q, base_height(x, z), z), P(x + 0.04 * q + 0.03, base_height(x, z) + 0.55, z + 0.03), 0.02, sides=3), MOSSY_MAT)


MOSSY_MAT = lp.material('reed', '#6a7f3c')


def leaves():
    """A drift of gold and red leaves on the bank and the doorstep: autumn (the king's crown is made of them)."""
    rnd = lp.seeded(71)
    for _ in range(40):
        x, z = rnd.uniform(-6.8, -2.4), rnd.uniform(0.4, 3.9)
        if group_sd([RIVER], x, z) < 0.3 or not clear(x, z, 0.3):
            continue
        bl((x, base_height(x, z) + 0.015, z), (0.1, 0.012, 0.07), GOLD_LEAF if rnd.random() < 0.55 else RED_LEAF, subdiv=0)


def crest():
    """Boulders on the rock itself, so the walls are a hillside and not a block."""
    rnd = lp.seeded(91)
    placed = 0
    for _ in range(500):
        if placed >= 20:
            break
        x, z = rnd.uniform(-HALF + 0.3, HALF - 0.3), rnd.uniform(-HALF + 0.3, HALF - 0.3)
        if sd(x, z) < 1.3:
            continue
        y = base_height(x, z)
        r = rnd.uniform(0.18, 0.45)
        rock((x, y + r * 0.25, z), r, 500 + placed, mat=HALL_STONE_DARK, moss=placed % 3 == 0)
        placed += 1


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'elvenking.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    objs = [terrain(ground_colour), plinth()]
    pillars()
    throne()
    flames, fire_marks = braziers()
    rug()
    leaves()
    hall_things()
    cell_doors = cells()
    barrels_and_racks()
    keys = table_and_keys()
    trapdoor()
    water_gate()
    bridge()
    trees_and_banks()
    crest()
    door = great_doors()
    hall_lamps = torches([(-6.15, -3.3, 180), (-6.15, -1.3, 180), (-3.6, -6.2, 270), (-0.9, -5.6, 0)])
    cell_lamps = torches([(2.7, -5.45, 270), (2.7, -1.3, 90)])
    cellar_lamps = lanterns([(0.0, 3.0), (5.6, 1.0)])
    lamp_spots = hall_lamps + cell_lamps + cellar_lamps
    water()

    decor = lp.finish('elvenkings-halls', kit.parts)
    objs += [walk_object(), decor, door, keys, *cell_doors,
             lid('cover-hall', in_hall),
             lid('cover-cells', in_cells, near_lid_height), lid('cover-cellar', in_cellar, near_lid_height)]
    tris = triangles(objs)

    burn_objs = [lp.finish(name, bucket) for name, bucket in flames]
    objs += burn_objs
    empties = []
    for o, (name, at) in zip(burn_objs, fire_marks):
        m = empty(name, at)
        m.parent = o
        m.matrix_parent_inverse = o.matrix_world.inverted()
        empties.append(m)
    empties += [empty(f'fx-lamp-{k}', at) for k, at in enumerate(lamp_spots)]

    print(f'elvenking: {tris} triangles, {len(kit.parts)} parts, {len(empties)} markers')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs + empties)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
