"""The Shire kit: Bag End under the Hill, a whole diorama tile (#24), built in headless Blender.

    blender --background --python scripts/models/blender/shire.py -- [--auction] [--out out/models/bag-end.glb] [--blend <path>]

Writes the raw export (default `out/models/bag-end.glb`); `npm run model:pack` compresses it
into `assets/kits/shire/bag-end.glb`, which an event's staging names as its `set:`.

`--auction` builds the same tile on the day Bilbo comes home (#282; ch. 19), as
`bag-end-auction.glb`: the round door stands open, the furniture and small goods are out on the lawn
and the garden path with a ticket on each, an auctioneer's stand is on the east lawn, a notice is
nailed on the gate, and the parlour under the Hill has the sword over its mantelpiece. It adds one
part, `sink-spoons`, for the spoons that are carried off. Without the flag the file is the party's,
built by the same code as before.

Our own design, from The Hobbit, chapter 1: a hobbit-hole dug into the Hill, a round green door
with a brass knob in the middle, round windows, a tunnel hall with pegs, a parlour with a fire
and a pantry's shelves along its back wall; a garden, a gate and the lane down towards Bywater. The Hill's east side
is cut away like a diorama so the rooms show; the tile itself is a plinth with cut earth sides
(soil, clay, rock), a stream running off its front edge as a little waterfall.

Coordinates are the site's, in its units (a hobbit is 0.82 tall): x east, z south (towards
the camera), y up; `P(x, y, z)` turns them into Blender's (x, -z, y). What the site needs
from the file, by name:
  terrain          the walkable ground (characters stand on it, raycast from above)
  glow-*           materials that light up at dusk (windows, lamps, the fire)
  fx-smoke         chimney top: rising smoke          fx-spray    the foot of the waterfall
  fx-fireflies-*   where fireflies hover at dusk     fx-lamp-*   warm point lights at dusk
  fx-fire          the hearth: a flickering light
  fx-fire-reach    the far corner of the fire's room: the hearth light goes no further (#108)
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
import carried  # noqa: E402
import kit  # noqa: E402
import lowpoly as lp  # noqa: E402
from kit import *  # noqa: E402,F403  (the shared tile pieces: see kit.py)
from kit import _hash  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
AUCTION = '--auction' in ARGS

FLOOR = 0.15         # the floor of Bag End (and the lawn terrace in front of it)
CUTX = 0.0           # the Hill is cut away east of this plane
ZF = -0.7            # the Hill's front bank, with the door, faces south along this line
HEARTH = (-3.7, -4.75)  # the parlour's fireplace (x, z), on the west wall
door_parts = []      # the door is its own object, hinged on its west edge, so the site can open it
vault_parts = []     # the rooms' ceilings: part of the lid, so an open hole shows its rooms


# --- the plan: lane, stream, path, garden ------------------------------------------------------

LANE = [(-0.6, 2.9), (0.6, 3.6), (2.2, 4.1), (3.6, 4.9), (4.8, 5.9), (6.0, 6.6), (7.6, 7.4)]
STREAM = [(-7.6, 4.3), (-6.2, 4.6), (-5.0, 5.3), (-4.0, 5.6), (-3.2, 6.3), (-2.7, 7.6)]
PATH = [(-1.1, ZF + 0.05), (-1.05, 0.4), (-0.85, 1.4), (-0.65, 2.3), (-0.6, 2.95)]
HEDGE_LINE = [(-6.9, 2.95), (-1.0, 2.95)], [(-0.15, 2.95), (0.6, 2.95), (1.6, 2.35), (2.6, 1.1)]
BEDS = [(-2.2, 1.0, 0.75, 0.42), (0.25, 1.15, 0.7, 0.4), (-2.6, 2.25, 0.85, 0.35), (0.55, 2.2, 0.55, 0.32),
        (-4.7, -0.15, 0.9, 0.28)]
VEG = (-4.6, 1.35, 1.0, 0.65)


def lane_d(x, z):
    return polyline_dist(LANE, x, z)[0]


def stream_d(x, z):
    return polyline_dist(STREAM, x, z)[0]


def path_d(x, z):
    return polyline_dist(PATH, x, z)[0]


def in_bed(x, z, beds=BEDS):
    for bx, bz, rx, rz in beds:
        if ((x - bx) / rx) ** 2 + ((z - bz) / rz) ** 2 < 1:
            return True
    return False


def base_height(x, z):
    """The walkable ground, without the Hill: a gentle meadow, falling towards the lane's end."""
    n = noise(x * 0.45, z * 0.45, 2) * 0.7 + noise(x * 1.1, z * 1.1, 5) * 0.3
    h = 0.12 + 0.42 * n - 0.035 * (x + z)
    # a terrace in front of Bag End and under it: the lawn and the floor
    terrace = 1 - smooth(1.6, 3.4, math.hypot(max(0.0, x - CUTX + 0.3) * 0.9, max(0.0, z - 2.6)) if x > -7 else 1)
    under = 1.0 if (x < CUTX + 0.2 and z < ZF + 0.2) else 0.0
    t = max(terrace, under)
    if x < -2.5 and z > ZF + 0.2:  # the west garden rises a little towards the hedge
        t *= 1 - smooth(-2.5, -5.0, x) * 0.6
    h = h + (FLOOR - h) * t
    # the lane is worn a little lower, the stream cuts a channel
    h -= 0.07 * (1 - smooth(0.25, 0.55, lane_d(x, z)))
    h -= 0.26 * (1 - smooth(0.25, 0.7, stream_d(x, z)))
    if under:
        h = FLOOR
    return h


# The rooms behind the cut: (name, x of the back wall, z from, z to, wall height, vault apex at the cut)
ROOMS = [
    ('hall', -2.0, -2.23, ZF - 0.12, 0.95, 1.35),
    ('parlour', -3.7, -6.55, -2.37, 1.05, 1.65),
]
PARTITIONS = [-2.3]           # z of the wall between the rooms (0.14 thick)
DOOR_C = (-1.1, FLOOR + 0.47)  # centre of the round door in the front bank (x, y)
DOOR_R = 0.47
WINDOWS = [(-2.75, FLOOR + 0.72, 0.27), (-3.75, FLOOR + 0.7, 0.24), (-0.4, FLOOR + 0.78, 0.17)]


def hill_height(x, z):
    """How high the Hill stands above the base ground at (x, z), or 0 off it."""
    if x > CUTX + 1e-6 or z > ZF + 1e-6:
        return 0.0
    dx, dz = (x + 3.0) / 6.4, (z + 4.4) / 4.7
    q = 1 - (dx * dx + dz * dz)
    dome = 3.05 * math.sqrt(q) if q > 0 else 0.0
    # always enough earth over the rooms (and the hall, right up to the front bank)
    over = 0.0
    for _, x0, z0, z1, _, apex in ROOMS:
        ox = max(0.0, (x0 - 0.3) - x)
        oz = max(0.0, z0 - z, z - z1 - 0.2)
        fall = 1 - smooth(0.0, 1.9, math.hypot(ox, oz))
        over = max(over, (apex + 0.55) * fall)
    h = max(dome, over)
    h += (noise(x * 0.9, z * 0.9, 11) - 0.5) * 0.22 * min(1.0, h)
    # soft terraces on the Hill's flanks
    if h > 0.3:
        h = h - 0.08 * math.sin(h * 4.2)
    return max(0.0, h)


def top_height(x, z):
    return base_height(x, z) + hill_height(x, z)


kit.ground, kit.top = base_height, top_height   # the decor helpers stand things on this tile


# --- the ground and the Hill, painted face by face ---------------------------------------------


def ground_colour(x, z, seed):
    j = (_hash(x * 3.1, z * 2.7, seed) - 0.5) * 0.07
    n = noise(x * 0.6, z * 0.6, 21)
    c = mix(GRASS_DEEP, GRASS_DRY, smooth(0.35, 0.8, n))
    if math.hypot(x + 1.0, z - 1.2) < 3.0:
        c = mix(LAWN, c, smooth(2.0, 3.0, math.hypot(x + 1.0, z - 1.2)))
    c = mix(c, LANE_EDGE, 0.6 * (1 - smooth(0.25, 0.7, lane_d(x, z))))
    sd = stream_d(x, z)
    if sd < 0.55:
        c = BANK if sd < 0.45 else mix(c, BANK, 0.5)
    return tuple(max(0.0, min(1.0, v * (1 + j))) for v in c)


def hill():
    """The Hill, in two objects: the turf lid over the rooms, and the bank and cut face that stay.

    Returns (hill, cover-hill). The grassy top is the whole reason a scene inside Bag End can't be
    seen: a sight line out of the parlour clears the vault and the partitions, then runs into three
    metres of meadow. So the top is its own object, named `cover-hill`, which the staging lifts away
    like the lid off a doll's house (`reveal`, src/scene/reveal.ts). What stays is the front bank
    with its round door and windows, and the cut east face with its earth strata: the two things
    that say *hobbit-hole*, and the diorama keeps them whether the lid is on or off.
    """
    p = Painted(tuned=True)
    lid = Painted(tuned=True)

    def hill_colour(x, z, seed):
        h = hill_height(x, z)
        c = ground_colour(x, z, seed)
        if h > 0.05:
            n = noise(x * 0.8, z * 0.8, 31)
            c = mix(GRASS, GRASS_DRY, smooth(0.4, 0.85, n))
            c = mix(c, GRASS_DEEP, smooth(1.2, 2.8, h) * 0.5)
        j = (_hash(x * 4.1, z * 3.3, seed) - 0.5) * 0.08
        return tuple(max(0.0, min(1.0, v * (1 + j))) for v in c)

    # the top: only where the Hill stands
    nx, nz = round((CUTX + HALF) / STEP), round((ZF + HALF) / STEP)
    xs = [-HALF + (CUTX + HALF) * i / nx for i in range(nx + 1)]
    zs = [-HALF + (ZF + HALF) * j / nz for j in range(nz + 1)]
    for i in range(nx):
        for j in range(nz):
            corners = [(xs[i], zs[j]), (xs[i + 1], zs[j]), (xs[i], zs[j + 1]), (xs[i + 1], zs[j + 1])]
            hs = [hill_height(x, z) for x, z in corners]
            if max(hs) < 1e-4:
                continue
            a, b, c, d = (P(x, top_height(x, z), z) for x, z in corners)
            tris = ((a, c, d), (a, d, b)) if (i + j) % 2 else ((a, c, b), (b, c, d))
            for k, tri in enumerate(tris):
                cx = sum(q.x for q in tri) / 3
                cz = -sum(q.y for q in tri) / 3
                lid.face(list(tri), hill_colour(cx, cz, 7 + k))

    # the front bank, facing south: dressed stone round the door, rough below the turf
    def front_hole(x, y):
        dx, dy = x - DOOR_C[0], y - DOOR_C[1]
        if y >= FLOOR - 0.01 and (math.hypot(dx, max(0.0, dy)) < DOOR_R):
            return True
        return any(math.hypot(x - wx, y - wy) < wr for wx, wy, wr in WINDOWS)

    stone_cols = [hexc(h) for h in ('#a39a8a', '#948b7c', '#b0a796', '#8a8274', '#9d9483')]
    sub, row_h = 3, 0.13
    for i in range(nx):
        for s in range(sub):
            xa = xs[i] + (xs[i + 1] - xs[i]) * s / sub
            xb = xs[i] + (xs[i + 1] - xs[i]) * (s + 1) / sub
            ta, tb = top_height(xa, ZF), top_height(xb, ZF)
            ba, bb = base_height(xa, ZF + 0.001), base_height(xb, ZF + 0.001)
            if max(ta - ba, tb - bb) < 0.01:
                continue
            y = min(ba, bb) - 0.05
            r = 0
            while y < max(ta, tb):
                y0, y1 = y, y + row_h
                ya0, yb0 = max(y0, ba - 0.05), max(y0, bb - 0.05)
                ya1, yb1 = min(y1, ta), min(y1, tb)
                if ya1 > ya0 + 1e-4 or yb1 > yb0 + 1e-4:
                    cx, cy = (xa + xb) / 2, (y0 + y1) / 2
                    if not front_hole(cx, cy):
                        turf = min(ta, tb) - cy
                        if turf < 0.09:
                            c = GRASS_DEEP
                        elif turf < 0.28:
                            c = TOPSOIL
                        else:
                            c = hexc('#5f574c')   # mortar; the stones sit in front of it
                        p.quad(P(xa, ya0, ZF), P(xb, yb0, ZF), P(xb, max(yb1, yb0), ZF), P(xa, max(ya1, ya0), ZF), c)
                y, r = y1, r + 1

    # the cut, facing east: earth in layers, with the rooms opening into it
    def cut_hole(z, y):
        for _, _, z0, z1, _, apex in ROOMS:
            if z0 < z < z1 and FLOOR - 0.01 < y < FLOOR + apex:
                return True
        return False

    for j in range(nz):
        for s in range(sub):
            za = zs[j] + (zs[j + 1] - zs[j]) * s / sub
            zb = zs[j] + (zs[j + 1] - zs[j]) * (s + 1) / sub
            ta, tb = top_height(CUTX, za), top_height(CUTX, zb)
            ba, bb = base_height(CUTX + 0.001, za), base_height(CUTX + 0.001, zb)
            if max(ta - ba, tb - bb) < 0.01:
                continue
            y = min(ba, bb) - 0.05
            while y < max(ta, tb):
                y0, y1 = y, y + 0.12
                ya0, yb0 = max(y0, ba - 0.05), max(y0, bb - 0.05)
                ya1, yb1 = min(y1, ta), min(y1, tb)
                cz, cy = (za + zb) / 2, (y0 + y1) / 2
                if (ya1 > ya0 + 1e-4 or yb1 > yb0 + 1e-4) and not cut_hole(cz, cy):
                    c = strata(cy - 0.9, (ta + tb) / 2 - 0.9, 13, cz)
                    p.quad(P(CUTX, ya0, zb), P(CUTX, yb0, za), P(CUTX, max(yb1, yb0), za), P(CUTX, max(ya1, ya0), zb), c)
                y = y1
    return finish_painted('hill', p), finish_painted('cover-hill', lid)


# --- Bag End itself ----------------------------------------------------------------------------


SEAT_DWARF = 0.21    # the top of a dwarf's seat above the floor: SIT_HIP * 0.82 * scale for scales 1.24-1.32
SEAT_HOBBIT = 0.164  # Bilbo's: SIT_HIP * 0.82 (src/scene/seats.ts, docs/MODELS.md "Seats")


def stool(x, z, top=SEAT_DWARF, r=0.17, mat=None):
    """A round stool with its top `top` above the floor."""
    mat = mat or WOOD
    cyl((x, FLOOR + top - 0.035, z), r, 0.035, mat, sides=10)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        bx((x + math.cos(a) * r * 0.62, FLOOR + (top - 0.035) / 2, z + math.sin(a) * r * 0.62), (0.035, top - 0.035, 0.035), WOOD_DARK)


def great_chair(x, z, face):
    """A carved chair for Thorin: a seat at dwarf height, arms and a tall back behind it."""
    fxn, fzn = face
    a = math.atan2(-fzn, -fxn)            # the way the back stands, away from where he faces
    ca, sa = math.cos(a), math.sin(a)
    bx((x, FLOOR + SEAT_DWARF - 0.03, z), (0.34, 0.06, 0.34), CHAIR, rot=-a)
    for ox, oz in ((-0.14, -0.14), (0.14, -0.14), (-0.14, 0.14), (0.14, 0.14)):
        bx((x + ox * ca - oz * sa, FLOOR + (SEAT_DWARF - 0.06) / 2, z + ox * sa + oz * ca), (0.04, SEAT_DWARF - 0.06, 0.04), WOOD_DARK)
    bx((x + ca * 0.16, FLOOR + SEAT_DWARF + 0.2, z + sa * 0.16), (0.05, 0.46, 0.36), WOOD, rot=-a)
    for side in (-1, 1):
        bx((x - sa * 0.16 * side, FLOOR + SEAT_DWARF + 0.1, z + ca * 0.16 * side), (0.3, 0.04, 0.04), WOOD_DARK, rot=-a)


def armchair(x, z, face):
    """Bilbo's armchair: low, deep and cushioned, its seat at hobbit height, its back behind him."""
    fxn, fzn = face
    a = math.atan2(-fzn, -fxn)
    ca, sa = math.cos(a), math.sin(a)
    bx((x, FLOOR + SEAT_HOBBIT / 2, z), (0.42, SEAT_HOBBIT, 0.42), CHAIR, rot=-a)
    bx((x + ca * 0.19, FLOOR + SEAT_HOBBIT + 0.2, z + sa * 0.19), (0.1, 0.44, 0.44), CHAIR, rot=-a)
    for side in (-1, 1):
        bx((x - sa * 0.2 * side, FLOOR + SEAT_HOBBIT + 0.06, z + ca * 0.2 * side), (0.42, 0.12, 0.08), CHAIR, rot=-a)


def parlour_party(fx, fz):
    """What the party laid out: the mantelpiece's things, the dresser for far too many, the seats of the song."""
    cyl((fx + 0.3, FLOOR + 0.89, fz - 0.4), 0.05, 0.14, BRASS, sides=6)   # a clock and candlesticks
    for dz in (0.25, 0.45):
        cyl((fx + 0.3, FLOOR + 0.89, fz + dz), 0.02, 0.12, BRASS, sides=5)
        bl((fx + 0.3, FLOOR + 1.04, fz + dz), (0.02, 0.035, 0.02), GLOW_LAMP, subdiv=0)
    # the dresser along the north wall: cloth, food, plates and mugs, laid for far too many, and
    # the pantry's shelves of jars and cheeses above it
    sx0, sx1, sz = -3.4, -0.5, -6.44
    cx_, clen = (sx0 + sx1) / 2, sx1 - sx0
    for lx in (sx0 + 0.1, sx1 - 0.1):
        for dz in (-0.08, 0.08):
            bx((lx, FLOOR + 0.17, sz + dz), (0.05, 0.34, 0.05), WOOD_DARK)
    bx((cx_, FLOOR + 0.36, sz), (clen, 0.04, 0.26), WOOD)
    bx((cx_, FLOOR + 0.385, sz), (clen + 0.02, 0.008, 0.28), CLOTH)
    top = FLOOR + 0.39
    cyl((cx_ - 0.5, top, sz), 0.12, 0.06, CAKE, sides=12)        # a seed-cake, iced
    cyl((cx_ - 0.5, top + 0.06, sz), 0.1, 0.05, CAKE, sides=12)
    cyl((cx_ - 0.5, top + 0.11, sz), 0.105, 0.015, ICING, sides=12)
    bl((cx_ - 0.5, top + 0.14, sz), (0.025, 0.02, 0.025), JAM, subdiv=0)
    for k in range(9):
        px_ = sx0 + 0.15 + k * (clen - 0.3) / 8
        if abs(px_ - (cx_ - 0.5)) < 0.18:
            continue
        cyl((px_, top, sz + 0.02), 0.06, 0.008, CLOTH, sides=8)          # plates
        if k % 2:
            cyl((px_ + 0.05, top, sz - 0.05), 0.028, 0.07, POT if k % 4 == 1 else BRASS, sides=6)   # mugs
        else:
            bl((px_, top + 0.02, sz + 0.02), (0.04, 0.025, 0.04), [BREAD, CHEESE, APPLE, HAM][k % 4], subdiv=0)
    cyl((cx_ + 0.5, top, sz), 0.07, 0.1, POT, sides=8)          # the teapot
    add(lp.cone(P(cx_ + 0.57, top + 0.06, sz), P(cx_ + 0.66, top + 0.1, sz), 0.015, sides=4), POT)
    for sy in (0.62, 0.86):                      # the pantry's shelves, up the north wall
        bx((cx_, FLOOR + sy, -6.48), (clen, 0.035, 0.12), WOOD)
        rnd = lp.seeded(int(sy * 100))
        x = sx0 + 0.1
        while x < sx1 - 0.1:
            kind = rnd.randrange(5)
            if kind == 0:
                cyl((x, FLOOR + sy + 0.02, -6.48), 0.045, 0.11, JAR, sides=6)
            elif kind == 1:
                cyl((x, FLOOR + sy + 0.02, -6.48), 0.07, 0.06, CHEESE, sides=8)
            elif kind == 2:
                bl((x, FLOOR + sy + 0.06, -6.48), (0.07, 0.05, 0.05), BREAD, subdiv=0)
            elif kind == 3:
                for d in (-0.03, 0.03):
                    bl((x + d, FLOOR + sy + 0.05, -6.46), (0.035, 0.035, 0.035), APPLE, subdiv=0)
            else:
                cyl((x, FLOOR + sy + 0.02, -6.48), 0.05, 0.09, POT, sides=6)
            x += 0.16
    for hx in (-3.0, -2.2, -1.4, -0.6):          # hams hung well above the heads of those who sit here
        bl((hx, FLOOR + 1.0, -6.45), (0.07, 0.14, 0.07), HAM)
        add(lp.cone(P(hx, FLOOR + 1.1, -6.45), P(hx, FLOOR + 1.3, -6.45), 0.01, sides=3), WOOD_DARK)
    # the seats of the song, each at the height a dwarf sits (and the armchair low enough for Bilbo):
    # a back row against the dresser, one before it, and three beside the lane
    for sx_ in (-2.95, -2.28, -1.61, -0.94, -0.27):
        stool(sx_, -6.2)
    for sx_ in (-2.6, -1.92, -1.24, -0.56):
        stool(sx_, -5.5)
    for sx_, sz_ in ((-1.7, -3.95), (-0.5, -3.95), (-0.5, -4.75)):
        stool(sx_, sz_)
    great_chair(-2.45, -3.95, (-1.0, -0.75))                              # Thorin's, at the south end of the hearth
    armchair(-3.45, -5.7, (0.8, 0.6))                                     # Bilbo's, by the hearth, facing the room


SWORD_AT = (-3.39, FLOOR + 1.0, -4.65)   # the middle of the blade as it hangs, near the mantelpiece's edge
FOOTSTOOL = (-3.19, -4.83, 0.24)         # (x, z, height): he is too short to reach over it from the floor


def parlour_auction(fx, fz):
    """The parlour as Bilbo sits in it at the end: his armchair by the hearth, a tea table, a few jars on
    the shelves (the rest went at the sale), and over the mantelpiece a chimney-breast with a dark board and two pegs, where
    his sword will hang (the part `sink-sword`, from `lots`; ch. 19). The breast brings the pegs to where
    he can reach them from the footstool before the hearth (bilbo.py, `PEGS`)."""
    sx, sy, sz = SWORD_AT
    bx((-3.57, FLOOR + 1.03, fz), (0.26, 0.28, 1.0), STONE)
    bx((-3.435, FLOOR + 1.03, sz - 0.09), (0.02, 0.24, 0.78), WOOD_DARK)      # a dark board, for steel to show on
    for dz in (-0.13, 0.12):
        bx((sx - 0.015, sy - 0.05, sz + dz), (0.07, 0.025, 0.025), WOOD_DARK)
    stool(FOOTSTOOL[0], FOOTSTOOL[1], FOOTSTOOL[2], r=0.14)
    armchair(-3.45, -5.7, (0.8, 0.6))
    for dx, dz in ((-0.14, -0.14), (0.14, -0.14), (-0.14, 0.14), (0.14, 0.14)):
        bx((-2.6 + dx, FLOOR + 0.13, -5.55 + dz), (0.04, 0.26, 0.04), WOOD_DARK)
    cyl((-2.6, FLOOR + 0.26, -5.55), 0.24, 0.035, WOOD, sides=10)
    cyl((-2.66, FLOOR + 0.295, -5.57), 0.065, 0.09, POT, sides=8)
    add(lp.cone(P(-2.6, FLOOR + 0.34, -5.57), P(-2.5, FLOOR + 0.38, -5.57), 0.014, sides=4), POT)
    cyl((-2.48, FLOOR + 0.295, -5.45), 0.03, 0.06, CLOTH, sides=6)
    for sy in (0.62, 0.86):                                  # the pantry's shelves, mostly bare
        bx((-1.95, FLOOR + sy, -6.48), (2.9, 0.035, 0.12), WOOD)
    for x, sy, kind in ((-3.1, 0.62, JAR), (-2.9, 0.62, JAR), (-1.3, 0.86, POT), (-0.8, 0.62, JAR)):
        cyl((x, FLOOR + sy + 0.02, -6.48), 0.045, 0.11, kind, sides=6)


def sword(x, y, z):
    """Bilbo's little blade, to hang level on the pegs: a leaf-shaped blade, our own, with a plain cross."""
    steel, brass, wrap = carried.little_sword_finishes()
    half = 0.5 / 2
    profile = [(-half, 0.022), (-half * 0.4, 0.034), (half * 0.35, 0.052), (half * 0.75, 0.034), (half, 0.0)]
    edge = [(a, -w) for a, w in profile] + [(a, w) for a, w in reversed(profile[:-1])]
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new(P(x - 0.009, y + w, z + a)) for a, w in edge])
    far = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0.018, 0, 0), verts=[v for v in far['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, steel)
    bx((x, y, z - half - 0.012), (0.04, 0.16, 0.03), brass)          # the crosspiece
    cyl((x, y, z - half - 0.09), 0.02, 0.13, wrap, sides=6, axis='z')
    bl((x, y, z - half - 0.165), (0.03, 0.03, 0.03), brass, subdiv=0)


def hung_sword():
    """The sword over the mantelpiece as a part: a staging hides it until Bilbo hangs it there."""
    items = []
    into(items)
    sword(*SWORD_AT)
    out_of()
    return lp.finish('sink-sword', items)      # the very finishes of the one in his hands (bilbo.py)


def bare_spot(x, z, w, d, turn, dropped=False):
    """Where a lot stood until it was sold: grass pressed pale, the dents of its four feet and, now and
    then, a price card somebody let fall."""
    ca, sa = math.cos(turn), math.sin(turn)
    at = lambda u, v: (x + u * ca - v * sa, z + u * sa + v * ca)
    strip([at(-w * 0.58, 0), at(-w * 0.34, 0.02), at(-w * 0.1, -0.02), at(w * 0.14, 0.01), at(w * 0.38, -0.02), at(w * 0.56, 0)],
          d * 0.48, lp.material('pressed_grass', '#94a453'), lift=0.012, height=base_height, wobble=0.3)
    for u, v in ((-0.4, -0.38), (0.4, -0.38), (-0.4, 0.38), (0.4, 0.38)):
        px_, pz = at(u * w, v * d)
        bx((px_, base_height(px_, pz) + 0.016, pz), (0.055, 0.006, 0.055), lp.material('dent', '#56642f'), rot=-turn)
    if dropped:
        px_, pz = at(0.1 * w, 0.05 * d)
        bx((px_, base_height(px_, pz) + 0.022, pz), (0.11, 0.006, 0.08), lp.material('dropped_ticket', '#f6e7c1'), rot=0.8)


def interior():
    """Bag End's rooms, open to the cut: floors, walls, vaults, furniture, food."""
    for name, x0, z0, z1, wall, apex in ROOMS:
        # floor boards, running east-west
        nb = max(1, round((z1 - z0) / 0.2))
        for k in range(nb):
            za, zb = z0 + (z1 - z0) * k / nb, z0 + (z1 - z0) * (k + 1) / nb
            bx(((x0 + CUTX) / 2, FLOOR + 0.004, (za + zb) / 2), (CUTX - x0, 0.008, zb - za - 0.012), PLANK_A if k % 2 else PLANK_B)
        # back wall: wainscot below, plaster above, facing east
        bx((x0 - 0.03, FLOOR + 0.2, (z0 + z1) / 2), (0.06, 0.4, z1 - z0), WOOD_DARK)
        bx((x0 - 0.04, FLOOR + 0.4 + (wall - 0.4) / 2, (z0 + z1) / 2), (0.06, wall - 0.4, z1 - z0), PLASTER)
        bx((x0 - 0.0, FLOOR + 0.41, (z0 + z1) / 2), (0.03, 0.03, z1 - z0), WOOD)
        # the vault: a quarter ellipse from the wall top up to the apex at the cut. It goes into
        # the lid with the turf above it — with the Hill off, a vault left behind would still roof
        # its room, and the company under it would still be out of sight.
        into(vault_parts)
        bm = bmesh.new()
        segs = 7
        rows = []
        for zz in (z0, z1):
            row = []
            for k in range(segs + 1):
                a = (math.pi / 2) * k / segs
                x = x0 + (CUTX - x0) * math.sin(a)
                y = FLOOR + wall + (apex - wall) * (1 - math.cos(a)) ** 0.8
                row.append(bm.verts.new(P(x, y, zz)))
            rows.append(row)
        for k in range(segs):
            bm.faces.new((rows[0][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]))
        add(lp.solidify(bm, 0.03), PLASTER)
        # ribs: dark beams across the vault
        nr = max(2, round((z1 - z0) / 0.75))
        for k in range(nr + 1):
            zz = z0 + 0.06 + (z1 - z0 - 0.12) * k / nr
            for s in range(segs):
                a0, a1 = (math.pi / 2) * s / segs, (math.pi / 2) * (s + 1) / segs
                p0 = (x0 + (CUTX - x0) * math.sin(a0), FLOOR + wall + (apex - wall) * (1 - math.cos(a0)) ** 0.8 - 0.03)
                p1 = (x0 + (CUTX - x0) * math.sin(a1), FLOOR + wall + (apex - wall) * (1 - math.cos(a1)) ** 0.8 - 0.03)
                c = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, zz)
                L = math.dist(p0, p1)
                ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
                bm2 = lp.box(P(*c), (L + 0.02, 0.07, 0.05))
                bmesh.ops.rotate(bm2, cent=P(*c), matrix=Matrix.Rotation(ang, 3, 'Y').inverted(), verts=bm2.verts)
                add(bm2, WOOD_DARK)
        out_of()
        # the far end wall of each room (its north wall, facing south into it), with an arched doorway
        # into the next room behind; the hall's north wall leads into the parlour, and so on
        zn = z0 - 0.07
        if name == 'hall':
            gap = (-1.45, -0.75)
            for xa, xb in ((x0 - 0.05, gap[0]), (gap[1], CUTX)):
                bx(((xa + xb) / 2, FLOOR + wall / 2 + 0.05, zn), (xb - xa, wall + 0.1, 0.14), PLASTER)
            bx(((gap[0] + gap[1]) / 2, FLOOR + 0.95 + (wall - 0.85) / 2, zn), (gap[1] - gap[0], wall - 0.85, 0.14), PLASTER)
            ring_z((gap[0] + gap[1]) / 2, FLOOR + 0.78, zn + 0.075, 0.33, 0.4, WOOD, depth=0.04, sides=10, start=0, end=math.pi)
            for xg in gap:
                bx((xg, FLOOR + 0.39, zn + 0.075), (0.07, 0.78, 0.04), WOOD)
            disc_z((gap[0] + gap[1]) / 2, FLOOR + 0.5, zn - 0.06, 0.6, SOOT, sides=10)  # the dark beyond
        else:
            bx(((x0 + CUTX) / 2, FLOOR + wall / 2 + 0.05, zn), (CUTX - x0 + 0.1, wall + 0.1, 0.14), PLASTER)
        # above the wall, fill up to the vault so nothing shows through — and lift away with it,
        # or it would be left standing as a slab of plaster over an open room
        into(vault_parts)
        bx(((x0 + CUTX) / 2, FLOOR + wall + (apex - wall) / 2 + 0.05, zn), (CUTX - x0 + 0.1, apex - wall + 0.1, 0.14), PLASTER)
        out_of()

    # --- the hall: pegs, a bench, a runner, a lamp
    for k in range(6):
        z = -0.95 - k * 0.22
        add(lp.cone(P(-1.98, FLOOR + 0.72, z), P(-1.84, FLOOR + 0.76, z), 0.018, sides=4), WOOD_LIGHT)
    for k, (z, m) in enumerate(((-1.17, CHAIR), (-1.61, RUG))):
        bl((-1.9, FLOOR + 0.6, z), (0.07, 0.15, 0.09), m)   # a coat and a scarf on their pegs
    bx((-1.75, FLOOR + 0.2, -1.85), (0.28, 0.06, 0.6), WOOD)
    for dz in (-0.25, 0.25):
        bx((-1.75, FLOOR + 0.09, -1.85 + dz), (0.24, 0.18, 0.05), WOOD_DARK)
    bx((-1.0, FLOOR + 0.012, -1.45), (0.55, 0.012, 1.4), RUG)
    bx((-1.0, FLOOR + 0.014, -1.45), (0.4, 0.012, 1.25), RUG_GOLD)
    bx((-1.0, FLOOR + 0.016, -1.45), (0.32, 0.012, 1.17), RUG)
    cyl((-0.3, FLOOR, -0.92), 0.07, 0.3, BRASS, sides=8)   # an umbrella stand, by the east door post
    add(lp.cone(P(-0.3, FLOOR + 0.2, -0.92), P(-0.27, FLOOR + 0.55, -0.94), 0.015, sides=4), WOOD_DARK)
    hall_lamp = (-0.9, FLOOR + 1.12, -1.5)
    bl(hall_lamp, (0.07, 0.09, 0.07), GLOW_LAMP)
    add(lp.cone(P(*hall_lamp), P(hall_lamp[0], hall_lamp[1] + 0.2, hall_lamp[2]), 0.012, sides=3), WOOD_DARK)

    # --- the parlour: the fire, the company's seats round it, a dresser laid for far too many (#108)
    # The parlour is the whole of the back of the house (the pantry's shelves are along its north
    # wall) and the room the song is sung in, so it is built for all fifteen: the hearth on the
    # west wall with a rug before it, a great chair at its south end, and two rows of stools
    # behind and a few beside the lane. The lane is the way in from the hall's doorway (x = -1.1)
    # and along z = -4.75 to the hearth, kept clear so whoever comes last can still reach the fire.
    # Everything sits where the hearth reaches (`reach`), and no seat is in the band of floor
    # that the hall's wall hides from the camera (z > -3.5).
    fx, fz = HEARTH
    bx((fx + 0.12, FLOOR + 0.42, fz), (0.26, 0.84, 1.0), STONE)
    bx((fx + 0.27, FLOOR + 0.86, fz), (0.2, 0.06, 1.15), WOOD)          # mantelpiece
    bx((fx + 0.2, FLOOR + 0.29, fz), (0.14, 0.5, 0.6), SOOT)              # the hearth's mouth
    for dz in (-0.12, 0.12):
        cyl((fx + 0.28, FLOOR + 0.06, fz + dz), 0.035, 0.36, BARK, sides=6, axis='z')
    for k, (dz, h, m) in enumerate(((0, 0.34, GLOW_FIRE), (-0.12, 0.24, GLOW_FIRE), (0.12, 0.26, GLOW_FIRE), (0.03, 0.18, GLOW_FIRE_CORE))):
        add(lp.cone(P(fx + 0.29, FLOOR + 0.06, fz + dz), P(fx + 0.3, FLOOR + 0.06 + h, fz + dz * 0.5), 0.07, sides=5), m)
    if AUCTION:
        parlour_auction(fx, fz)
    else:
        parlour_party(fx, fz)
    # a hearth rug, and the room's own rug in the lane
    add(lp.blob(P(-2.9, FLOOR + 0.01, -4.75), (1.2, 1.0, 0.01), subdiv=2), RUG)
    add(lp.blob(P(-2.9, FLOOR + 0.013, -4.75), (1.05, 0.85, 0.01), subdiv=2), RUG_GOLD)
    # plates on the wall above the hearth's south end
    for k in range(3):
        disc_z(fx + 0.06, FLOOR + 0.98, -4.05 + k * 0.17, 0.06, CLOTH, sides=8)
    for lx, lz in ((-2.0, -4.3), (-2.0, -5.9)):
        lamp = (lx, FLOOR + 1.35, lz)
        bl(lamp, (0.08, 0.1, 0.08), GLOW_LAMP)
        add(lp.cone(P(*lamp), P(lamp[0], lamp[1] + 0.35, lamp[2]), 0.012, sides=3), WOOD_DARK)
    fire_edge = (-0.25, FLOOR + 0.3, -6.4)      # the far corner of the room the fire lights (fx-fire-reach)
    pantry_lamp = (-0.9, FLOOR + 1.1, -6.0)
    bl((-1.0, FLOOR + 1.25, -6.05), (0.05, 0.07, 0.05), GLOW_LAMP)
    return {'hall': hall_lamp, 'parlour': (-1.6, FLOOR + 1.3, -4.75), 'pantry': pantry_lamp, 'fire': (fx + 0.4, FLOOR + 0.3, fz), 'reach': fire_edge}


def closed_door():
    """The round green door, a little back in its frame, the knob in the middle: the site swings it."""
    dz = ZF - 0.05
    into(door_parts)
    disc_z(DOOR_C[0], DOOR_C[1], dz, DOOR_R, DOOR, sides=20, flat_bottom=FLOOR)
    for k in range(5):   # boards
        x = DOOR_C[0] - DOOR_R + (2 * DOOR_R) * (k + 0.5) / 5
        hh = math.sqrt(max(0.0, DOOR_R ** 2 - (x - DOOR_C[0]) ** 2))
        bx((x, (FLOOR + DOOR_C[1] + hh) / 2, dz + 0.008), (0.012, DOOR_C[1] + hh - FLOOR - 0.04, 0.01), DOOR_DARK)
    bl((DOOR_C[0], DOOR_C[1], dz + 0.04), (0.045, 0.045, 0.03), BRASS)
    bx((DOOR_C[0], DOOR_C[1], dz - 0.02), (2 * DOOR_R - 0.04, 2 * DOOR_R - 0.1, 0.03), DOOR_DARK)  # its thickness
    out_of()


def gate_ajar(gx, gz):
    """The garden gate as the company leaves it: half open, its leaf across the way."""
    for gy in (0.18, 0.42):
        bx((gx - 0.18, base_height(gx, gz) + gy, gz - 0.08), (0.36, 0.05, 0.03), WOOD_LIGHT, rot=0.6)
    for k in range(4):
        bx((gx - 0.32 + k * 0.1, base_height(gx, gz) + 0.3, gz - 0.12 - k * 0.07), (0.03, 0.4, 0.03), WOOD_LIGHT)


def gate_open(gx, gz):
    """Flung back along the west side, so the crowd walks straight in."""
    x = gx - 0.37
    for gy in (0.18, 0.42):
        bx((x, base_height(gx, gz) + gy, gz - 0.22), (0.03, 0.05, 0.36), WOOD_LIGHT)
    for k in range(4):
        bx((x, base_height(gx, gz) + 0.3, gz - 0.08 - k * 0.095), (0.03, 0.4, 0.03), WOOD_LIGHT)
    # the notice, on a board raised over the gate post, turned to the lane
    nx, nz = gx + 0.6, gz + 0.02
    bx((gx + 0.4, base_height(gx + 0.4, gz) + 0.88, gz - 0.02), (0.06, 0.5, 0.05), WOOD)
    y0 = base_height(nx, nz) + 0.74
    bx((nx, y0 + 0.18, nz - 0.02), (0.5, 0.4, 0.03), WOOD)
    paper = lp.material('notice', '#efe0b4')
    ink = lp.material('ink', '#3a2c22')
    cols, rows, w, h = 4, 3, 0.44, 0.34
    bm = bmesh.new()
    for i in range(cols):
        for j in range(rows):
            x0, x1 = nx - w / 2 + w * i / cols, nx - w / 2 + w * (i + 1) / cols
            ya, yb = y0 + 0.01 + h * j / rows, y0 + 0.01 + h * (j + 1) / rows
            bm.faces.new([bm.verts.new(P(px, py, nz + 0.005)) for px, py in ((x0, ya), (x1, ya), (x1, yb), (x0, yb))])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.y > 0:
            f.normal_flip()
    add(bm, paper)
    for k, (yy, length) in enumerate(((0.30, 0.3), (0.24, 0.36), (0.19, 0.33), (0.14, 0.36), (0.09, 0.2))):
        bx((nx - (0.36 - length) / 2, y0 + yy, nz + 0.008), (length, 0.018 if k else 0.03, 0.004), ink)
    bl((nx + 0.15, y0 + 0.07, nz + 0.012), (0.03, 0.03, 0.008), lp.material('seal', '#a83a2c'), subdiv=0)


OPEN = 1.5   # how far the door stands open for the auction, radians, swung into the hall


def open_door():
    """The same door, standing open into the hall all day: no `door` node, or the site would swing it
    as visitors pass. Both faces are green, since the open leaf shows its inner one to the camera."""
    hinge = P(DOOR_C[0] - DOOR_R, FLOOR, ZF - 0.05)
    leaf = []
    into(leaf)
    dz = ZF - 0.05
    disc_z(DOOR_C[0], DOOR_C[1], dz + 0.015, DOOR_R, DOOR, sides=20, flat_bottom=FLOOR)
    disc_z(DOOR_C[0], DOOR_C[1], dz - 0.015, DOOR_R, DOOR, sides=20, flat_bottom=FLOOR)
    ring_z(DOOR_C[0], DOOR_C[1], dz, DOOR_R - 0.05, DOOR_R, DOOR_DARK, depth=0.036, sides=20,
           start=-0.5, end=math.pi + 0.5)
    for k in range(5):
        x = DOOR_C[0] - DOOR_R + (2 * DOOR_R) * (k + 0.5) / 5
        hh = math.sqrt(max(0.0, DOOR_R ** 2 - (x - DOOR_C[0]) ** 2))
        for side in (-0.022, 0.022):
            bx((x, (FLOOR + DOOR_C[1] + hh) / 2, dz + side), (0.012, DOOR_C[1] + hh - FLOOR - 0.04, 0.008), DOOR_DARK)
    for side in (-0.04, 0.04):
        bl((DOOR_C[0], DOOR_C[1], dz + side), (0.045, 0.045, 0.03), BRASS)
    out_of()
    turn = Matrix.Translation(hinge) @ Matrix.Rotation(OPEN, 4, 'Z') @ Matrix.Translation(-hinge)
    for part in leaf:
        bmesh.ops.transform(part.bm, matrix=turn, verts=part.bm.verts)
    kit.parts.extend(leaf)


def outside():
    """The door, windows, chimney; the garden, hedges, gate, lane, stream, rocks and trees."""
    if AUCTION:
        open_door()
    else:
        closed_door()
    ring_z(DOOR_C[0], DOOR_C[1], ZF + 0.03, DOOR_R - 0.02, DOOR_R + 0.1, WOOD, depth=0.07, sides=20,
           start=-0.05, end=math.pi + 0.05)
    for sx in (-1, 1):
        bx((DOOR_C[0] + sx * (DOOR_R + 0.04), (FLOOR + DOOR_C[1]) / 2, ZF + 0.03), (0.12, DOOR_C[1] - FLOOR, 0.08), WOOD)
    into(walk_parts)
    bx((DOOR_C[0], FLOOR + 0.03, ZF + 0.22), (1.0, 0.06, 0.4), STONE)          # the doorstep
    out_of()
    # the front bank's stones, laid in courses, a half-stone offset every other row
    rnd = lp.seeded(17)
    stones = [STONE, STONE_DARK, ROCK, STONE_WARM]
    x_west = -HALF
    for r in range(14):
        y0 = FLOOR - 0.02 + r * 0.155
        x = x_west + (0.16 if r % 2 else 0.0)
        while x < CUTX - 0.05:
            w = rnd.uniform(0.24, 0.36)
            cx_, cy_ = x + w / 2, y0 + 0.075
            x += w + 0.025
            top_here = min(top_height(cx_ - w / 2, ZF), top_height(cx_ + w / 2, ZF))
            if cy_ + 0.075 > top_here - 0.26 or cx_ + w / 2 > CUTX - 0.04 or cx_ - w / 2 < x_west + 0.02:
                continue
            dx, dy = cx_ - DOOR_C[0], cy_ - DOOR_C[1]
            if math.hypot(dx, max(0.0, dy)) < DOOR_R + 0.16 and cy_ > FLOOR - 0.1:
                continue
            if any(math.hypot(cx_ - wx, cy_ - wy) < wr + 0.12 for wx, wy, wr in WINDOWS):
                continue
            bm = lp.box(P(cx_, cy_, ZF + 0.03), (w, 0.06, 0.13))
            lp.jitter(bm, 0.012, r * 100 + int(x * 10))
            add(bm, stones[rnd.randrange(len(stones))])
    # Gandalf's mark is scratched later: no sign on the door
    # round windows: glass that glows at dusk, green frames, boxes of flowers
    for wx, wy, wr in WINDOWS:
        disc_z(wx, wy, ZF - 0.04, wr, GLOW_WINDOW, sides=14)
        ring_z(wx, wy, ZF + 0.02, wr - 0.02, wr + 0.06, DOOR, depth=0.05, sides=14)
        bx((wx, wy, ZF - 0.01), (0.03, wr * 2, 0.02), DOOR_DARK)
        bx((wx, wy, ZF - 0.01), (wr * 2, 0.03, 0.02), DOOR_DARK)
        if wr > 0.2:
            bx((wx, wy - wr - 0.06, ZF + 0.1), (wr * 2.1, 0.1, 0.16), WOOD)
            flowers(wx, ZF + 0.1, wr, 0.05, 7, int(wx * 10), ['red', 'yellow', 'pink'])
    # a lantern by the door, a bench, a boot-scraper
    lx, lz = 0.25, ZF + 0.35
    cyl((lx, base_height(lx, lz), lz), 0.03, 0.85, WOOD_DARK, sides=6)
    bx((lx, base_height(lx, lz) + 0.92, lz), (0.12, 0.14, 0.12), WOOD_DARK)
    bl((lx, base_height(lx, lz) + 0.92, lz), (0.05, 0.06, 0.05), GLOW_LAMP, subdiv=0)
    bx((-2.0, FLOOR + 0.2, ZF + 0.35), (0.7, 0.05, 0.22), WOOD)
    for sx in (-0.28, 0.28):
        bx((-2.0 + sx, FLOOR + 0.1, ZF + 0.35), (0.05, 0.2, 0.2), WOOD_DARK)

    # the chimney, out of the turf above the parlour fire
    chx, chz = -3.6, -4.75
    top = top_height(chx, chz)
    bx((chx, top + 0.15, chz), (0.3, 0.6, 0.3), STONE, taper=0.9)
    bx((chx, top + 0.47, chz), (0.36, 0.08, 0.36), STONE_DARK)
    cyl((chx, top + 0.5, chz), 0.08, 0.14, POT, sides=8)
    smoke = (chx, top + 0.7, chz)

    # the garden path: flat stones from the doorstep to the gate
    into(walk_parts)
    rnd = lp.seeded(5)
    t = 0.0
    while t <= 1.0:
        # walk the polyline at t
        L = [math.dist(a, b) for a, b in zip(PATH, PATH[1:])]
        s, acc = t * sum(L), 0.0
        for (ax, az), (bx_, bz), l in zip(PATH, PATH[1:], L):
            if acc + l >= s:
                f = (s - acc) / l
                x, z = ax + (bx_ - ax) * f, az + (bz - az) * f
                break
            acc += l
        for off in (-0.13, 0.13):
            px_, pz = x + off + rnd.uniform(-0.03, 0.03), z + rnd.uniform(-0.04, 0.04)
            add(lp.jitter(lp.blob(P(px_, base_height(px_, pz) + 0.01, pz), (0.13, 0.12, 0.025), subdiv=1), 0.01, int(t * 999)),
                STONE if rnd.random() < 0.6 else STONE_DARK)
        t += 0.075
    out_of()
    # the gate and its posts, in the hedge
    gx, gz = -0.6, 2.95
    for sx in (-0.4, 0.4):
        bx((gx + sx, base_height(gx + sx, gz) + 0.32, gz), (0.1, 0.64, 0.1), WOOD_LIGHT)
        bl((gx + sx, base_height(gx + sx, gz) + 0.67, gz), (0.06, 0.05, 0.06), WOOD_LIGHT, subdiv=0)
    if AUCTION:
        gate_open(gx, gz)
    else:
        gate_ajar(gx, gz)
    for line in HEDGE_LINE:
        hedge(line, len(line))
    # flower beds, the vegetable patch, a few cabbages and bean poles
    pal = [['pink', 'white', 'yellow'], ['red', 'orange', 'yellow'], ['blue', 'white', 'purple'], ['pink', 'red'],
           ['yellow', 'orange', 'white']]
    for k, (cx_, cz_, rx, rz) in enumerate(BEDS):
        flowers(cx_, cz_, rx * 0.9, rz * 0.9, int(28 * rx * rz / 0.3) + 6, 20 + k, pal[k % len(pal)])
    vx, vz, vrx, vrz = VEG
    for i in range(4):
        for j in range(3):
            x, z = vx - vrx * 0.6 + i * vrx * 0.4, vz - vrz * 0.5 + j * vrz * 0.5
            bl((x, base_height(x, z) + 0.07, z), (0.11, 0.09, 0.11), CABBAGE if (i + j) % 2 else LEAF_LIGHT)
    for i in range(3):
        x = vx + vrx * 0.75
        z = vz - 0.4 + i * 0.4
        add(lp.cone(P(x, base_height(x, z), z), P(x, base_height(x, z) + 0.7, z), 0.025, sides=3), WOOD_LIGHT)
        bl((x, base_height(x, z) + 0.4, z), (0.07, 0.22, 0.07), LEAF_LIGHT, subdiv=0)
    # flowers and tufts on the Hill and in the meadow
    flowers(-4.5, -2.2, 1.2, 0.6, 18, 61, ['yellow', 'white'])
    flowers(-1.2, -5.2, 0.9, 0.9, 12, 62, ['purple', 'white'])
    flowers(4.0, 1.5, 1.6, 1.0, 22, 63, ['yellow', 'white', 'blue'])
    flowers(2.0, -2.8, 1.2, 0.8, 12, 64, ['white', 'pink'])
    flowers(-5.6, 5.9, 0.7, 0.5, 10, 65, ['blue', 'yellow'])
    rnd = lp.seeded(77)
    for k in range(60):
        x, z = rnd.uniform(-6.8, 6.8), rnd.uniform(-6.8, 6.8)
        if lane_d(x, z) < 0.5 or stream_d(x, z) < 0.6 or path_d(x, z) < 0.4:
            continue
        if CUTX - 0.1 < x < CUTX + 0.6 and z < ZF:
            continue
        y = top_height(x, z)
        add(lp.cone(P(x, y - 0.02, z), P(x + rnd.uniform(-0.05, 0.05), y + rnd.uniform(0.12, 0.22), z), 0.06, sides=3),
            LEAF_LIGHT if k % 2 else GOLD_GRASS)

    # the lane: a worn strip of earth with a paler crown, from the gate towards Bywater
    into(walk_parts)
    for width, mat, lift in ((0.36, lp.material('lane', '#b89a6a'), 0.012), (0.2, lp.material('lane_crown', '#c9ae7f'), 0.02)):
        lane = bmesh.new()
        pts = resample(LANE, 0.25)
        left, right = [], []
        for k, (x, z) in enumerate(pts):
            a, b = pts[max(0, k - 1)], pts[min(len(pts) - 1, k + 1)]
            dx, dz = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dz) or 1.0
            w = width * (1 + 0.15 * math.sin(k * 1.3))
            for side, row in ((-1, left), (1, right)):
                px_, pz = x - dz / L * w * side, z + dx / L * w * side
                px_, pz = max(-HALF, min(HALF, px_)), max(-HALF, min(HALF, pz))
                row.append(lane.verts.new(P(px_, base_height(px_, pz) + lift, pz)))
        for k in range(len(pts) - 1):
            lane.faces.new((left[k], left[k + 1], right[k + 1], right[k]))
        bmesh.ops.recalc_face_normals(lane, faces=lane.faces)
        for f in lane.faces:
            if f.normal.z < 0:
                f.normal_flip()
        add(lane, mat)
    out_of()
    for bx0, bz0, rx, rz in BEDS + [VEG]:
        y = base_height(bx0, bz0)
        add(lp.blob(P(bx0, y + 0.0, bz0), (rx, rz, 0.06), subdiv=2), lp.material('bed', '#5e4029'))
        add(lp.blob(P(bx0, y - 0.005, bz0), (rx + 0.06, rz + 0.06, 0.05), subdiv=2), STONE_DARK)

    # the stream: water in its channel, stones, reeds; and over the edge, a waterfall
    water = bmesh.new()
    pts = STREAM
    for (ax, az), (bx_, bz) in zip(pts, pts[1:]):
        L = math.dist((ax, az), (bx_, bz))
        n = max(1, round(L / 0.35))
        nxv, nzv = -(bz - az) / L, (bx_ - ax) / L
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            q = []
            for t, side in ((t0, -1), (t1, -1), (t1, 1), (t0, 1)):
                x, z = ax + (bx_ - ax) * t, az + (bz - az) * t
                x, z = x + nxv * 0.42 * side, z + nzv * 0.42 * side
                x, z = max(-HALF, min(HALF, x)), max(-HALF, min(HALF, z))
                q.append(P(x, base_height(ax + (bx_ - ax) * t, az + (bz - az) * t) + 0.17, z))
            water.faces.new([water.verts.new(v) for v in q])
    bmesh.ops.recalc_face_normals(water, faces=water.faces)
    for f in water.faces:
        if f.normal.z < 0:
            f.normal_flip()
    add(water, WATER)
    mouth_x = -2.95
    surf = base_height(mouth_x, HALF - 0.05) + 0.17
    fall = bmesh.new()
    cols = 5
    rows = 8
    grid = []
    for r in range(rows + 1):
        y = surf - (surf + DEPTH + 0.3) * r / rows
        out = 0.05 + 0.25 * (r / rows) ** 0.5
        row = [fall.verts.new(P(mouth_x - 0.38 + 0.76 * c / cols + (0.03 if (r + c) % 2 else -0.03), y, HALF + out))
               for c in range(cols + 1)]
        grid.append(row)
    for r in range(rows):
        for c in range(cols):
            fall.faces.new((grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]))
    bmesh.ops.recalc_face_normals(fall, faces=fall.faces)
    add(fall, WATER)
    for k in range(7):   # foam where it tips over, and white streaks
        bl((mouth_x - 0.33 + k * 0.11, surf + 0.01, HALF + 0.02), (0.07, 0.03, 0.06), FOAM, subdiv=0)
    for k in range(5):
        x = mouth_x - 0.3 + k * 0.15
        bx((x, surf - 0.9 - (k % 2) * 0.3, HALF + 0.2 + 0.03), (0.025, 0.7, 0.01), FOAM)
    spray = (mouth_x, -DEPTH - 0.1, HALF + 0.35)
    for k in range(10):
        a = k * 0.9
        rock((STREAM[min(5, k // 2)][0] + math.cos(a) * 0.45, base_height(STREAM[min(5, k // 2)][0], STREAM[min(5, k // 2)][1]) + 0.08,
              min(HALF - 0.1, STREAM[min(5, k // 2)][1] + math.sin(a) * 0.45)), 0.12 + 0.05 * (k % 3), 300 + k, ROCK_DARK, moss=k % 2 == 0)
    for k in range(14):
        a = k * 1.7
        i = k % 5
        x = STREAM[i][0] + 0.5 * math.cos(a)
        z = STREAM[i][1] + 0.5 * math.sin(a)
        if abs(x) > HALF - 0.1 or abs(z) > HALF - 0.1:
            continue
        y = base_height(x, z)
        for d in (-0.04, 0.0, 0.05):
            add(lp.cone(P(x + d, y, z), P(x + d * 2, y + 0.35 + d, z + d), 0.02, sides=3), LEAF_GOLD)

    # rock outcrops breaking through the meadow, and on the Hill's flank
    for k, (x, z, r) in enumerate(((4.8, -4.6, 0.55), (5.4, -4.1, 0.38), (4.3, -4.0, 0.3), (2.6, -6.3, 0.42),
                                    (6.2, 0.4, 0.35), (6.5, 0.9, 0.22), (-6.4, -1.4, 0.4), (-6.0, 6.4, 0.3),
                                    (3.0, 2.1, 0.22), (1.2, -6.6, 0.25), (-5.3, -6.2, 0.5), (6.4, -6.4, 0.45))):
        rock((x, top_height(x, z) + r * 0.25, z), r, 100 + k, ROCK if k % 3 else ROCK_DARK)
    # boulders and roots in the cut sides (south and east, the sides the camera sees)
    for k, (x, y) in enumerate(((-5.5, -0.9), (-0.8, -1.25), (2.3, -0.7), (4.9, -1.4), (6.1, -0.5), (-4.2, -1.55))):
        rock((x, y, HALF + 0.02), 0.22 + 0.06 * (k % 3), 200 + k, ROCK_DARK, moss=False, squash=0.9)
    for k, (z, y) in enumerate(((-5.2, -1.2), (-2.4, -0.8), (0.6, -1.5), (3.4, -1.0), (5.6, -1.35))):
        rock((HALF + 0.02, y, z), 0.24 + 0.05 * (k % 3), 220 + k, ROCK_DARK, moss=False, squash=0.9)
    rnd = lp.seeded(9)
    for k in range(16):
        side = k % 2
        a = rnd.uniform(-6.5, 6.5)
        y0 = top_height(a, HALF) if side == 0 else top_height(HALF, a)
        y0 -= rnd.uniform(0.12, 0.3)
        if side == 0:
            add(lp.cone(P(a, y0, HALF - 0.02), P(a + rnd.uniform(-0.2, 0.2), y0 - rnd.uniform(0.25, 0.5), HALF + 0.06), 0.025, sides=3), BARK)
        else:
            add(lp.cone(P(HALF - 0.02, y0, a), P(HALF + 0.06, y0 - rnd.uniform(0.25, 0.5), a + rnd.uniform(-0.2, 0.2)), 0.025, sides=3), BARK)
    # the cut's own edge: a lip of turf and dangling roots over the rooms
    for k in range(24):
        z = -6.6 + k * 0.25
        if z > ZF:
            break
        y = top_height(CUTX, z)
        bl((CUTX + 0.02, y - 0.02, z), (0.08, 0.06, 0.14), LEAF_DARK, subdiv=0)
        if k % 3 == 1:
            add(lp.cone(P(CUTX + 0.01, y - 0.15, z), P(CUTX + 0.05, y - 0.45, z + 0.05), 0.018, sides=3), BARK)

    # trees: an old oak on the Hill, others round the meadow; an apple tree in the garden
    tree(-4.4, -4.9, 1.35, 'oak', 1)
    tree(-6.2, -6.0, 0.95, 'gold', 2)
    tree(5.6, -5.6, 1.1, 'oak', 3)
    tree(6.2, -2.4, 0.85, 'gold', 4)
    tree(2.2, -5.4, 0.8, 'oak', 5)
    tree(5.9, 3.4, 0.95, 'oak', 6)
    tree(-6.3, 3.3, 1.0, 'poplar', 7)
    tree(-5.6, 0.4, 0.75, 'apple', 8)
    tree(3.6, 6.3, 0.7, 'oak', 9)
    tree(-6.5, 1.9, 0.9, 'poplar', 10)
    # bushes
    for k, (x, z) in enumerate(((1.6, -0.8), (2.6, -1.3), (-6.6, 6.6), (6.6, 5.3), (4.6, -6.6), (1.4, 5.2))):
        bl((x, base_height(x, z) + 0.2, z), (0.32, 0.26, 0.3), LEAF if k % 2 else LEAF_DARK)
    # fence posts along the lane, towards Bywater
    for k in range(6):
        x, z = 3.4 + k * 0.62, 4.15 + k * 0.42
        if abs(x) > HALF - 0.2:
            break
        bx((x + 0.45, base_height(x + 0.45, z - 0.5) + 0.25, z - 0.5), (0.07, 0.5, 0.07), WOOD)
        if k:
            bx((x + 0.14, base_height(x, z - 0.5) + 0.36, z - 0.71), (0.62, 0.04, 0.03), WOOD, rot=-0.6)
    return {'smoke': smoke, 'spray': spray}


def ticket(x, y, z):
    """A price card lying on a lot."""
    bx((x, y + 0.008, z), (0.11, 0.008, 0.08), lp.material('ticket', '#f6e7c1'), rot=0.3)


def chair(x, z, face, top=SEAT_HOBBIT):
    """A plain kitchen chair on the grass, its back away from `face`."""
    y = base_height(x, z)
    a = math.atan2(-face[1], -face[0])
    ca, sa = math.cos(a), math.sin(a)
    bx((x, y + top, z), (0.3, 0.035, 0.3), WOOD, rot=-a)
    for ox, oz in ((-0.12, -0.12), (0.12, -0.12), (-0.12, 0.12), (0.12, 0.12)):
        bx((x + ox * ca - oz * sa, y + top / 2 - 0.01, z + ox * sa + oz * ca), (0.035, top + 0.01, 0.035), WOOD_DARK)
    for side in (-0.13, 0.13):
        bx((x + ca * 0.14 - sa * side, y + top + 0.17, z + sa * 0.14 + ca * side), (0.035, 0.34, 0.035), WOOD_DARK, rot=-a)
    bx((x + ca * 0.14, y + top + 0.29, z + sa * 0.14), (0.035, 0.09, 0.3), WOOD, rot=-a)
    return y + top + 0.02


def table(x, z, lx, lz, top=0.36):
    """A long table standing on the grass."""
    y = base_height(x, z)
    bx((x, y + top - 0.02, z), (lx, 0.04, lz), WOOD)
    for ox in (-lx / 2 + 0.07, lx / 2 - 0.07):
        for oz in (-lz / 2 + 0.06, lz / 2 - 0.06):
            bx((x + ox, y + (top - 0.04) / 2 - 0.02, z + oz), (0.05, top, 0.05), WOOD_DARK)
    return y + top


def lots():
    """The lots (ch. 19, our own things): the furniture and small goods out on the lawn beside the
    garden path, a ticket on each, and the auctioneer's stand. The ways between are kept clear; see
    tests/bagEndAuction.test.ts for the lines a crowd walks. Returns the parts the story drives."""
    # the long table of small goods on the west lawn: teapot, plates, mugs, candlesticks, the spoons
    top = table(-2.35, 1.62, 1.1, 0.36)
    cyl((-2.72, top, 1.6), 0.07, 0.1, POT, sides=8)
    add(lp.cone(P(-2.65, top + 0.06, 1.6), P(-2.55, top + 0.1, 1.6), 0.015, sides=4), POT)
    for x in (-2.46, -2.38):
        cyl((x, top, 1.68), 0.028, 0.07, BRASS, sides=6)
    for k in range(3):
        cyl((-2.55, top + k * 0.012, 1.52), 0.06, 0.01, CLOTH, sides=8)
    for dx in (0.0, 0.14):
        cyl((-2.4 + dx, top, 1.56), 0.016, 0.14, BRASS, sides=5)
        bl((-2.4 + dx, top + 0.16, 1.56), (0.018, 0.026, 0.018), CLOTH, subdiv=0)
    ticket(-2.8, top, 1.72)
    spoons = spoon_tray(-2.05, top, 1.62)

    # Thorin's carved chair from the party, on the grass by the front windows
    great_chair_at(-2.85, -0.25, (0.0, 1.0))
    ticket(-2.85, base_height(-2.85, -0.25) + SEAT_DWARF + 0.0, -0.25)
    # stools from the song, stacked two by two
    for k, (x, z) in enumerate(((-3.55, -0.15), (-3.62, 0.2))):
        y = base_height(x, z) - FLOOR
        stool(x, z, SEAT_DWARF + y)
        stool(x, z, SEAT_DWARF + y + 0.23 if k == 0 else SEAT_DWARF + y)
    ticket(-3.55, base_height(-3.55, -0.15) + SEAT_DWARF + 0.24, -0.15)
    # a kitchen chair
    seat = chair(-4.2, 0.4, (0.4, 1.0))
    ticket(-4.2, seat, 0.4)
    # the dresser, stood out on the grass by the poplars, plates on its shelves
    dresser(-4.3, 2.35)
    ticket(-4.3, base_height(-4.3, 2.35) + 0.9, 2.37)
    # a sea-chest with a flat lid
    y = base_height(2.3, -0.35)
    bx((2.3, y + 0.14, -0.35), (0.42, 0.28, 0.26), CHAIR, rot=-0.4)
    bx((2.3, y + 0.3, -0.35), (0.44, 0.05, 0.28), WOOD_DARK, rot=-0.4)
    bl((2.36, y + 0.19, -0.19), (0.03, 0.04, 0.02), BRASS, subdiv=0)
    ticket(2.3, y + 0.33, -0.35)
    # a round table with the parlour's clock and a candlestick, east of the cut
    y = base_height(0.42, -1.72)
    cyl((0.42, y + 0.3, -1.72), 0.22, 0.04, WOOD, sides=10)
    cyl((0.42, y - 0.02, -1.72), 0.035, 0.34, WOOD_DARK, sides=6)
    bx((0.34, y + 0.42, -1.78), (0.12, 0.16, 0.08), WOOD_DARK)
    disc_z(0.34, y + 0.43, -1.735, 0.042, CLOTH, sides=8)
    cyl((0.52, y + 0.34, -1.66), 0.016, 0.13, BRASS, sides=5)
    ticket(0.5, y + 0.34, -1.74)

    # pots and a hat box on the bench by the door
    y = FLOOR + 0.225
    cyl((-2.2, y, -0.35), 0.07, 0.11, POT, sides=8)
    cyl((-2.05, y, -0.33), 0.045, 0.09, JAR, sides=6)
    bx((-1.82, y + 0.07, -0.35), (0.18, 0.13, 0.17), RUG, rot=0.3)
    bx((-1.82, y + 0.14, -0.35), (0.19, 0.02, 0.18), RUG_GOLD, rot=0.3)
    ticket(-2.2, y + 0.11, -0.35)
    # a crate of pans and jars by the hedge, and a stack of boxes beside the long table
    y = base_height(1.45, 1.55)
    bx((1.45, y + 0.13, 1.55), (0.34, 0.24, 0.3), WOOD_LIGHT, rot=0.5)
    for dx, kind in ((-0.08, POT), (0.07, JAR)):
        cyl((1.45 + dx, y + 0.25, 1.48 + dx * 0.3), 0.05, 0.1, kind, sides=7)
    cyl((1.38, y + 0.25, 1.62), 0.06, 0.04, BRASS, sides=8)
    ticket(1.53, y + 0.25, 1.63)
    y = base_height(-1.62, 2.4)
    bx((-1.62, y + 0.1, 2.4), (0.28, 0.2, 0.26), WOOD)
    bx((-1.64, y + 0.29, 2.39), (0.22, 0.18, 0.2), WOOD_LIGHT, rot=0.6)
    ticket(-1.64, y + 0.38, 2.39)

    # most of it has gone already: bare places on the lawn where other lots stood
    bare_spot(1.9, 0.75, 0.6, 0.42, 0.3, dropped=True)
    bare_spot(-4.75, 0.3, 0.34, 0.32, -0.2)
    bare_spot(0.55, -3.0, 0.4, 0.36, 0.5, dropped=True)
    bare_spot(3.0, 1.25, 0.72, 0.4, -0.45)
    bare_spot(-3.1, 2.3, 0.5, 0.34, 0.15, dropped=True)

    # the auctioneer's stand: a low platform (walked on: the auctioneer stands on it) with a lectern
    sx, sz = 1.55, 0.05
    sy = base_height(sx, sz)
    into(walk_parts)
    bx((sx, sy + 0.09, sz), (0.5, 0.18, 0.52), lp.material('dais', '#b98e5e'))      # its own name: it is walked on
    out_of()
    for dz in (-0.24, 0.24):
        bx((sx, sy + 0.09, sz + dz), (0.52, 0.19, 0.03), WOOD_DARK)
    bx((sx - 0.2, sy + 0.18 + 0.19, sz), (0.09, 0.38, 0.09), WOOD_DARK)
    bx((sx - 0.21, sy + 0.18 + 0.4, sz), (0.2, 0.04, 0.34), WOOD)
    cyl((sx - 0.19, sy + 0.62, sz + 0.06), 0.028, 0.1, WOOD_DARK, sides=6, axis='z')
    bx((sx - 0.13, sy + 0.62, sz + 0.06), (0.1, 0.018, 0.018), WOOD_LIGHT)
    # the chair Bilbo buys back (#308): on the lawn with a ticket, and the same chair by his door. A
    # staging shows one or the other (the one by the door keyed away until he sets it down), and his
    # money on the lectern once he has paid.
    chairs = [lot_chair('sink-lot-chair', 0.75, -1.15, (0.35, 1.0), priced=True),
              lot_chair('sink-home-chair', -0.35, -0.42, (0.0, 1.0))]
    return [spoons, *chairs, payment(sx - 0.21, sy + 0.6, sz - 0.08), hung_sword()]


def painted_part(name, items):
    """Parts of several colours as one painted mesh: a part the site hides is drawn as exported, so
    each material of it would be a draw call of its own. New, so untuned: the stated colours (#410)."""
    painted = kit.Painted()
    for part in items:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return kit.finish_painted(name, painted)


def spoon_tray(x, top, z):
    """Silver spoons on a square of dark cloth. Some of them were never seen again (ch. 19): the cloth
    and the three to the west stay, the three to the east are the part `sink-spoons`."""
    silver = lp.material('silver', '#d5dbe2', roughness=0.3, metallic=0.5)
    bx((x, top + 0.008, z), (0.36, 0.016, 0.24), lp.material('velvet', '#5c2838'))

    def spoon(k):
        sx = x - 0.13 + k * 0.052
        bx((sx, top + 0.022, z + 0.01), (0.012, 0.01, 0.15), silver, rot=0.06 * (k % 3 - 1))
        bl((sx, top + 0.026, z - 0.085), (0.022, 0.01, 0.03), silver, subdiv=0)

    for k in range(3):
        spoon(k)
    going = []
    into(going)
    for k in range(3, 6):
        spoon(k)
    out_of()
    return painted_part('sink-spoons', going)


def lot_chair(name, x, z, face, priced=False):
    """A kitchen chair as a part: the one Bilbo buys back, on the lawn and then by his door."""
    items = []
    into(items)
    seat = chair(x, z, face)
    if priced:
        ticket(x, seat, z)
    out_of()
    return painted_part(name, items)


def payment(x, top, z):
    """Bilbo's sack of gold, set down on the desk: the one he holds out (bilbo.py, `--holds bag`)."""
    size = 1.0
    return painted_part('sink-payment', carried.hung_bag(P(x, top + 0.21 * size, z), size, 20))


def great_chair_at(x, z, face):
    """The party's great chair, standing on the grass instead of the parlour floor."""
    drop = base_height(x, z) - FLOOR
    moved = []
    into(moved)
    great_chair(x, z, face)
    out_of()
    shift = Matrix.Translation((0, 0, drop))
    for part in moved:
        bmesh.ops.transform(part.bm, matrix=shift, verts=part.bm.verts)
    kit.parts.extend(moved)


def dresser(x, z):
    y = base_height(x, z)
    for ox in (-0.42, 0.42):
        bx((x + ox, y + 0.43, z), (0.06, 0.88, 0.26), WOOD_DARK)
    bx((x, y + 0.42, z - 0.11), (0.86, 0.84, 0.03), WOOD)
    bx((x, y + 0.18, z), (0.88, 0.34, 0.26), WOOD)
    for ox in (-0.2, 0.2):
        bx((x + ox, y + 0.18, z + 0.135), (0.36, 0.27, 0.01), WOOD_LIGHT)
        bl((x + ox * 0.2, y + 0.2, z + 0.15), (0.018, 0.018, 0.012), BRASS, subdiv=0)
    for sy in (0.62, 0.86):
        bx((x, y + sy, z), (0.9, 0.04, 0.28), WOOD)
        for k in range(4):
            disc_z(x - 0.3 + k * 0.2, y + sy + 0.09, z - 0.02, 0.075, CLOTH, sides=8)


def main():
    name = 'bag-end-auction.glb' if AUCTION else 'bag-end.glb'
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / name
    out.parent.mkdir(parents=True, exist_ok=True)
    objs = [terrain(ground_colour), plinth(), *hill()]
    lamps = interior()
    fx = outside()
    story = lots() if AUCTION else []
    decor = lp.finish('bag-end', kit.parts)
    objs += [walk_object()]
    vaults = lp.finish('cover-vaults', vault_parts)
    objs += [decor, vaults, *story]
    if not AUCTION:                  # the auction's door stands open for good, part of the decor
        objs += [hinge_object('door', door_parts, (DOOR_C[0] - DOOR_R, FLOOR, ZF - 0.05))]
    tris = triangles(objs)
    empties = [empty('fx-smoke', fx['smoke']), empty('fx-spray', fx['spray']), empty('fx-fire', lamps['fire']), empty('fx-fire-reach', lamps['reach'])]
    empties += [empty(f'fx-lamp-{k}', lamps[k]) for k in ('hall', 'parlour', 'pantry')]
    empties += [empty('fx-lamp-door', (0.25, base_height(0.25, ZF + 0.35) + 0.92, ZF + 0.35))]
    empties += [empty(f'fx-fireflies-{k}', at) for k, at in enumerate(((-4.0, 0.6, 5.4), (-1.8, 0.6, 1.6), (3.5, 0.7, 2.2), (-3.5, 3.4, -3.0)))]
    print(f'bag-end: {tris} triangles, {len(kit.parts)} parts, {len(empties)} markers')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs + empties)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
