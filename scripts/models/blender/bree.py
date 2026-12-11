"""The Prancing Pony at Bree: the inn's front and its common room, the yard and the Road (#269), built in Blender.

    blender --background --python scripts/models/blender/bree.py -- [--out out/models/prancing-pony.glb] [--blend <path>]

Writes the raw export (default `out/models/prancing-pony.glb`); `npm run model:pack` compresses it
into `assets/kits/bree/prancing-pony.glb`, which an event's staging names as its `set:`.

Our own design, from the books' words (Unfinished Tales, "The Quest of Erebor"; The Fellowship of
the Ring, book I ch. 9): a stone inn with its front straight on the Great East Road, a wide arch
through the front (east of the door, which is reached by a few broad steps) into a flagged court
behind it, a lamp over the arch and the painted sign of a white pony rearing up hung over the Road
from it. The inn is the west wing; the stable is the east wing, with the court between them. The
Road runs along the front, with a hedge on its far side. Not the Green Dragon (`bywater.py`):
stone and shingle where that is timber and thatch, a front on a road where that is an inn at the
end of a lane. (The first kit had a brick front behind a fenced yard: the review of PR 374 sent it
back to the book, #287.)

One event plays here: Gandalf and Thorin meet on the Road and sit late in the common room (meeting-in-bree).
The room is the ground floor, under two covers the staging lifts like the lid off a doll's house
(DESIGN §9.4): `cover-roof` (the upper storey, the beams, the roof and the chimney above the
wall) and `cover-front` (the front wall with its door and windows, and the east wall), so
nothing stands between the camera and the table. The back and the west walls stay. The one fire is the
hearth in the north wall (`fx-fire`, its room ending at `fx-fire-reach`); a table stands apart from
the rest by it, with a high chair at its west end (seat 0.44) and a stool at its east (seat 0.36).

Everything shared with the other tiles — the coordinate map, the palette, the terrain, the
plinth, the decor helpers — is in `kit.py`; what the site reads by name is listed there.
"""

import math
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import kit  # noqa: E402
import lowpoly as lp  # noqa: E402
from kit import *  # noqa: E402,F403  (the shared tile pieces: see kit.py)
from kit import _hash  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

ASHLAR = lp.material('ashlar', '#a89f8c')
ASHLAR_DARK = lp.material('ashlar_dark', '#938a78')
SHINGLE = lp.material('shingle', '#7a6350')
SHINGLE_DARK = lp.material('shingle_dark', '#65503f')
ROAD_EARTH = lp.material('road_earth', '#b79e72')
FLAG = lp.material('flag', '#85796a')
SIGN_BOARD = lp.material('sign_board', '#2f4a5a')
PONY_WHITE = lp.material('pony_white', '#f1ece0')
PONY_MANE = lp.material('pony_mane', '#c9bfa8')
HAY = lp.material('hay', '#d0b765')
HAY_DARK = lp.material('hay_dark', '#b09848')
PIPE = lp.material('pipe', '#6a4a30')

# --- the plan ------------------------------------------------------------------------------------

FLOOR = 0.42                              # the level of the whole inn and its yard
INN = (-5.0, 1.6, -5.5, -1.7)             # x from, x to, z from (back), z to (the front wall)
WALL_H = 1.5                              # the ground floor, above FLOOR
UPPER_H = 0.85                            # the storey over it, in the same stone, flush with the front
EAVE = WALL_H + UPPER_H
RIDGE = EAVE + 1.0
DOOR_AT = (-1.5, 1.0)                        # the front door: centre x, width
ARCH_AT = (2.6, 1.5)                      # the arch into the court: centre x, width
ARCH_H = 1.05                             # up to where its head begins
BAY = (1.6, 3.6, -2.7, -1.7)              # the gatehouse over it: x from, x to, z from, z to
DOOR_H = 1.4
HEARTH = (-3.0, -5.1)                     # the fire in the north wall: x, z
TABLE = (-3.4, -1.9, -3.875, -3.125)      # the table by the fire: x from, x to, z from, z to
TABLE_H = 0.62
CHAIR = (-3.85, -3.5)                     # Gandalf's high chair at its west end, seat 0.44
CHAIR_SEAT = 0.44
STOOL = (-1.45, -3.5)                     # Thorin's stool at its east end, seat 0.36
STOOL_SEAT = 0.36
ROAD = [(-7.4, 0.3), (-4.5, 0.4), (-1.5, 0.25), (1.8, 0.15), (4.5, 0.25), (7.4, 0.05)]   # along the front
ROAD_W = 0.9                              # half its width
COURT = (1.7, 6.9, -5.6, -1.7)            # the flagged court behind the arch, between the inn and the stable
STABLE = (4.4, 6.8, -5.4, -3.2)           # the stable wing: x from, x to, z from, z to

roof_parts = []        # the upper storey, the beams, the roof, the chimney over the wall
front_parts = []       # the front wall and the east wall of the ground floor, with the door's leaf


# --- the ground ---------------------------------------------------------------------------------

def rect_f(r, soft=0.5):
    """1 inside the rectangle (x0, x1, z0, z1), falling to 0 `soft` outside it."""
    x0, x1, z0, z1 = r

    def f(x, z):
        return (smooth(-soft, soft, x - x0) * smooth(-soft, soft, x1 - x)
                * smooth(-soft, soft, z - z0) * smooth(-soft, soft, z1 - z))
    return f


platform_f = rect_f((INN[0] - 0.8, 7.5, INN[2] - 0.6, 0.9), soft=0.8)
court_f = rect_f(COURT, soft=0.2)
inn_f = rect_f(INN, soft=0.12)


def road_d(x, z):
    return polyline_dist(ROAD, x, z)[0]


def base_height(x, z):
    """A shelf of level ground for the inn and its yard, the hill of Bree rising behind."""
    n = noise(x * 0.33, z * 0.33, 7) * 0.7 + noise(x * 1.05, z * 1.05, 11) * 0.3
    h = 0.34 + 0.22 * n - 0.025 * z
    h += 0.7 * smooth(-5.9, -7.3, z)                       # the hill behind
    f = platform_f(x, z)
    h = h + (FLOOR - h) * f
    h -= 0.04 * (1 - smooth(0.35, 1.0, road_d(x, z)))      # the road is worn a little lower
    return h


kit.ground, kit.top = base_height, base_height   # nothing stands over the walkable ground here
kit.DEPTH = 1.8

GRASS_VERGE = hexc('#7fae56')
COBBLE = hexc('#a79d8c')
COBBLE_DARK = hexc('#8f8676')
ROAD_C = hexc('#bda47a')
ROAD_RUT = hexc('#a89066')
BOARD_C = hexc('#8c6a42')
BOARD_DARK = hexc('#75562f')
HILL_C = hexc('#6f9a48')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.1, z * 2.7, seed) - 0.5) * 0.055
    n = noise(x * 0.5, z * 0.5, 23)
    c = mix(GRASS, GRASS_VERGE, smooth(0.3, 0.8, n))
    c = mix(c, HILL_C, 0.6 * smooth(-5.8, -7.2, z))
    c = mix(c, ROAD_C, 0.95 * (1 - smooth(ROAD_W * 0.8, ROAD_W * 1.25, road_d(x, z))))
    c = mix(c, ROAD_RUT, 0.4 * noise(x * 3.0, z * 0.9, 31) * (1 - smooth(0.2, 0.9, road_d(x, z))))
    # the court is flagged, in loose stones of two greys
    stone = mix(COBBLE, COBBLE_DARK, smooth(0.4, 0.6, noise(x * 2.6, z * 2.6, 37)))
    c = mix(c, stone, 0.95 * court_f(x, z))
    f = inn_f(x, z)
    if f > 0.4:                                                          # boards inside the house
        c = mix(BOARD_C, BOARD_DARK, smooth(0.35, 0.65, noise(x * 1.1, z * 4.5, 41)))
    return clamp_colour(c, j)


# --- walls ----------------------------------------------------------------------------------------

def span(axis, lo, hi, c, y_lo, y_hi, thick, mat):
    """A box from `lo` to `hi` along the wall (axis 'x' at z = c, or 'z' at x = c), between two heights."""
    if hi - lo < 0.01 or y_hi - y_lo < 0.01:
        return
    y = FLOOR + (y_lo + y_hi) / 2
    if axis == 'x':
        bx(((lo + hi) / 2, y, c), (hi - lo, y_hi - y_lo, thick), mat)
    else:
        bx((c, y, (lo + hi) / 2), (thick, y_hi - y_lo, hi - lo), mat)


def stone_wall(axis, a0, a1, c, height, openings=(), thick=0.26, base=0.0):
    """A wall of dressed stone in courses of two tones, from `base` to `height`, with openings
    (centre, width, from height, to height) cut out."""
    cuts = sorted(openings)
    pieces, at = [], a0
    for k, (mid, w, lo, hi) in enumerate(cuts):
        pieces.append((at, mid - w / 2, base, height))                      # the pier before the opening
        pieces.append((mid - w / 2, mid + w / 2, base, lo))                 # the sill under it
        pieces.append((mid - w / 2, mid + w / 2, hi, height))               # the lintel over it
        at = mid + w / 2
    pieces.append((at, a1, base, height))
    for k, (lo_a, hi_a, lo_y, hi_y) in enumerate(pieces):
        if hi_a - lo_a < 0.01 or hi_y - lo_y < 0.01:
            continue
        n = max(1, round((hi_y - lo_y) / 0.375))
        for i in range(n):
            y0 = lo_y + (hi_y - lo_y) * i / n
            y1 = lo_y + (hi_y - lo_y) * (i + 1) / n
            span(axis, lo_a, hi_a, c, y0, y1, thick, ASHLAR if (i + k) % 2 else ASHLAR_DARK)


def window(axis, mid, c, y0, y1, w, lamp_side=1):
    """A window in a ground-floor wall: panes that glow, a frame, a mullion and a sill."""
    span(axis, mid - w / 2, mid + w / 2, c, y0, y1, 0.04, GLOW_WINDOW)
    off = 0.04 * lamp_side
    cc = c + off
    for yy in (y0, y1):
        span(axis, mid - w / 2 - 0.05, mid + w / 2 + 0.05, cc, yy - 0.04, yy + 0.04, 0.08, WOOD_DARK)
    for xx in (mid - w / 2, mid, mid + w / 2):
        span(axis, xx - 0.03, xx + 0.03, cc, y0, y1, 0.07, WOOD_DARK)
    span(axis, mid - w / 2 - 0.1, mid + w / 2 + 0.1, c + 0.09 * lamp_side, y0 - 0.1, y0 - 0.04, 0.14, STONE)


FRONT_WINDOWS = [(-3.5, 0.9), (0.4, 0.9)]
WIN_LO, WIN_HI = 0.6, 1.2


def ground_floor():
    """The ground floor: back and west walls that stay, the front and east walls in their own cover."""
    x0, x1, z0, z1 = INN
    stone_wall('x', x0, x1, z0, WALL_H)                                         # the back, blind
    stone_wall('z', z0, z1, x0, WALL_H, openings=[((z0 + z1) / 2, 0.8, WIN_LO, WIN_HI)])   # the west end
    window('z', (z0 + z1) / 2, x0, WIN_LO, WIN_HI, 0.8, lamp_side=-1)
    into(front_parts)
    stone_wall('x', x0, x1, z1, WALL_H,
               openings=[(DOOR_AT[0], DOOR_AT[1], 0.0, DOOR_H)] + [(m, w, WIN_LO, WIN_HI) for m, w in FRONT_WINDOWS])
    stone_wall('z', z0, z1, x1, WALL_H, openings=[((z0 + z1) / 2 + 0.5, 0.8, WIN_LO, WIN_HI)])
    window('z', (z0 + z1) / 2 + 0.5, x1, WIN_LO, WIN_HI, 0.8, lamp_side=1)
    for m, w in FRONT_WINDOWS:
        window('x', m, z1, WIN_LO, WIN_HI, w, lamp_side=1)
    # the door: a timber frame and a lintel, the leaf swung back against the wall
    dx, dw = DOOR_AT
    for sx in (-1, 1):
        span('x', dx + sx * (dw / 2 + 0.04) - 0.05, dx + sx * (dw / 2 + 0.04) + 0.05, z1 + 0.04, 0, DOOR_H + 0.08, 0.12, WOOD_DARK)
    span('x', dx - dw / 2 - 0.1, dx + dw / 2 + 0.1, z1 + 0.04, DOOR_H, DOOR_H + 0.14, 0.14, WOOD_DARK)
    span('x', dx + dw / 2 + 0.02, dx + dw / 2 + 0.88, z1 + 0.14, 0.04, DOOR_H - 0.04, 0.07, DOOR)
    for k in range(3):
        span('x', dx + dw / 2 + 0.02, dx + dw / 2 + 0.88, z1 + 0.18, 0.2 + 0.5 * k, 0.28 + 0.5 * k, 0.03, IRON)
    out_of()
    into(walk_parts)
    bx((dx, FLOOR + 0.035, z1 + 0.22), (dw + 0.7, 0.07, 0.44), STONE)          # the top step
    bx((dx, FLOOR + 0.017, z1 + 0.62), (dw + 1.0, 0.034, 0.36), STONE_DARK)     # the lower
    out_of()
    into(front_parts)                                       # a lantern over the door, on the wall that lifts
    bx((dx + 0.7, FLOOR + 1.35, z1 + 0.14), (0.13, 0.16, 0.13), WOOD_DARK)
    bl((dx + 0.7, FLOOR + 1.35, z1 + 0.14), (0.055, 0.07, 0.055), GLOW_LAMP, subdiv=0)
    bx((dx + 0.7, FLOOR + 1.5, z1 + 0.05), (0.05, 0.05, 0.2), IRON)
    out_of()
    bx(((x0 + x1) / 2, FLOOR - 0.04, (z0 + z1) / 2), (x1 - x0 + 0.12, 0.12, z1 - z0 + 0.12), STONE_DARK)   # the plinth course


def gatehouse():
    """The arch through the front, east of the door: a stepped round head over the way into the court,
    the gatehouse's storey and its roof over it, a lamp at its crown."""
    ax, aw = ARCH_AT
    x0, x1, z0, z1 = BAY
    rows = [(0.0, ARCH_H, aw / 2), (ARCH_H, ARCH_H + 0.2, aw / 2 - 0.2), (ARCH_H + 0.2, ARCH_H + 0.34, aw / 2 - 0.45),
            (ARCH_H + 0.34, WALL_H, 0.0)]
    into(front_parts)
    for zc in (z1, z0):                                         # the arch's two faces, the court's and the Road's
        for k, (lo, hi, half) in enumerate(rows):
            if half <= 0:
                span('x', x0, x1, zc, lo, hi, 0.26, ASHLAR_DARK)
            else:
                n = max(1, round((hi - lo) / 0.375))
                for i in range(n):
                    a, b = lo + (hi - lo) * i / n, lo + (hi - lo) * (i + 1) / n
                    m = ASHLAR if (i + k) % 2 else ASHLAR_DARK
                    span('x', x0, ax - half, zc, a, b, 0.26, m)
                    span('x', ax + half, x1, zc, a, b, 0.26, m)
    span('x', ax - 0.1, ax + 0.1, z1 + 0.04, ARCH_H + 0.1, ARCH_H + 0.36, 0.3, STONE)
    span('x', x0, x0 + 0.2, (z0 + z1) / 2, 0.0, WALL_H, z1 - z0, ASHLAR_DARK)               # the passage's sides
    span('x', x1 - 0.2, x1, (z0 + z1) / 2, 0.0, WALL_H, z1 - z0, ASHLAR_DARK)
    # the lamp over the arch, hung from an iron bracket
    bx((ax, FLOOR + WALL_H + 0.1, z1 + 0.28), (0.04, 0.04, 0.42), IRON)
    bx((ax, FLOOR + WALL_H - 0.04, z1 + 0.42), (0.13, 0.17, 0.13), WOOD_DARK)
    bl((ax, FLOOR + WALL_H - 0.04, z1 + 0.42), (0.055, 0.07, 0.055), GLOW_LAMP, subdiv=0)
    out_of()
    into(roof_parts)                                            # the storey over it and its roof
    y0, y1 = FLOOR + WALL_H, FLOOR + EAVE
    stone_wall('x', x0, x1, z1, EAVE, base=WALL_H)
    stone_wall('x', x0, x1, z0, EAVE, base=WALL_H)
    stone_wall('z', z0, z1, x1, EAVE, base=WALL_H)
    bx(((x0 + x1) / 2, y0 + 0.02, (z0 + z1) / 2), (x1 - x0, 0.1, z1 - z0), WOOD_DARK)        # the floor over the way
    gable_roof(x0 - 0.05, x1 + 0.05, z0 - 0.05, z1 + 0.05, y1, FLOOR + RIDGE - 0.2, SHINGLE, SHINGLE_DARK,
               over=0.2, axis='z', gable_mat=ASHLAR)
    out_of()


def upper_storey():
    """The storey over the inn, in the same stone as the ground floor with a course between, the beams
    of the ceiling that is not there, the roof and the chimneys: one cover."""
    x0, x1, z0, z1 = INN
    y0 = FLOOR + WALL_H
    y1 = FLOOR + EAVE
    into(roof_parts)
    wins = [(-3.9, 0.5), (-2.5, 0.5), (-1.1, 0.5), (0.3, 0.5)]
    lo, hi = WALL_H + 0.22, WALL_H + 0.64
    stone_wall('x', x0, x1, z1, EAVE, base=WALL_H, openings=[(wx, w, lo, hi) for wx, w in wins])
    for wx, w in wins:
        window('x', wx, z1, lo, hi, w, lamp_side=1)
    bx(((x0 + x1) / 2, y0 + 0.02, z1 + 0.03), (x1 - x0 + 0.1, 0.08, 0.34), STONE)          # a course between the storeys
    stone_wall('x', x0, x1, z0, EAVE, base=WALL_H)
    stone_wall('z', z0, z1, x0, EAVE, base=WALL_H, openings=[((z0 + z1) / 2, 0.5, lo, hi)])
    window('z', (z0 + z1) / 2, x0, lo, hi, 0.5, lamp_side=-1)
    stone_wall('z', z0, z1, x1, EAVE, base=WALL_H, openings=[((z0 + z1) / 2 + 0.2, 0.5, lo, hi)])
    window('z', (z0 + z1) / 2 + 0.2, x1, lo, hi, 0.5, lamp_side=1)
    # the beams of the ceiling that is not there, across the room
    for k in range(6):
        bx((x0 + (x1 - x0) * (k + 0.5) / 6, y0 + 0.02, (z0 + z1) / 2), (0.16, 0.2, z1 - z0), WOOD_DARK)
    gable_roof(x0 - 0.05, x1 + 0.05, z0 - 0.05, z1 + 0.05, y1, FLOOR + RIDGE, SHINGLE, SHINGLE_DARK,
               over=0.24, gable_mat=ASHLAR)
    # the chimney over the hearth, through the roof, and a lesser one at the east end
    hx, hz = HEARTH
    bx((hx, (y0 + FLOOR + RIDGE + 0.5) / 2, hz - 0.1), (0.8, FLOOR + RIDGE + 0.5 - y0, 0.7), STONE, taper=0.95)
    bx((hx, FLOOR + RIDGE + 0.52, hz - 0.1), (0.95, 0.1, 0.85), STONE_DARK)
    for k in range(2):
        cyl((hx - 0.16 + k * 0.32, FLOOR + RIDGE + 0.56, hz - 0.1), 0.07, 0.2, POT, sides=6)
    bx((0.9, (y0 + FLOOR + RIDGE + 0.3) / 2, -4.7), (0.5, FLOOR + RIDGE + 0.3 - y0, 0.5), STONE, taper=0.93)
    bx((0.9, FLOOR + RIDGE + 0.32, -4.7), (0.62, 0.09, 0.62), STONE_DARK)
    out_of()


# --- the room ---------------------------------------------------------------------------------------

def hearth():
    """The fire in the north wall: a stone breast with a real opening, logs and flame, a mantel shelf."""
    hx, hz = HEARTH
    y = FLOOR
    z0 = INN[2]
    front = hz + 0.6                                      # the breast's face, where the opening is
    deep = front - z0 - 0.1                               # how far it comes out of the wall
    mid = z0 + 0.1 + deep / 2
    half, high = 0.55, 0.95                               # the opening: half its width, its height
    for sx in (-1, 1):                                    # the piers either side of the opening
        px = hx + sx * (half + 0.3)
        bx((px, y + WALL_H / 2, mid), (0.6, WALL_H, deep), STONE_WARM)
    bx((hx, y + (high + WALL_H) / 2, mid), (2 * half, WALL_H - high, deep), STONE_WARM)   # over it
    bx((hx, y + WALL_H / 2, z0 + 0.15), (2 * half + 0.2, WALL_H, 0.1), SOOT)               # the black back
    bx((hx, y + 0.02, mid), (2 * half, 0.04, deep), SOOT)                                   # its floor
    for sx in (-1, 1):
        bx((hx + sx * (half + 0.03), y + high / 2, front - 0.04), (0.1, high, 0.1), STONE_DARK)   # jamb stones
    bx((hx, y + high + 0.04, front - 0.04), (2 * half + 0.3, 0.1, 0.14), STONE_DARK)             # the lintel
    bx((hx, y + 0.04, front + 0.2), (2 * half + 0.3, 0.08, 0.5), STONE_DARK)                     # the hearthstone
    cx, cz = hx, front - 0.38                                                                     # the fire sits well forward
    for k in range(4):                                                           # logs
        a = 6.283 * k / 4 + 0.4
        add(lp.cone(P(cx + math.cos(a) * 0.36, y + 0.1, cz + math.sin(a) * 0.1),
                    P(cx - math.cos(a) * 0.1, y + 0.22, cz - math.sin(a) * 0.04), 0.07, sides=5),
            WOOD_DARK if k % 2 else SOOT)
    for k in range(6):                                                           # flame
        a, d = 6.283 * k / 6 + 0.2, 0.08 + 0.1 * (k % 3)
        h = 0.4 + 0.18 * ((k * 5) % 3)
        add(lp.cone(P(cx + math.cos(a) * d * 1.4, y + 0.12, cz + math.sin(a) * d * 0.5),
                    P(cx + math.cos(a) * d * 0.3, y + h, cz), 0.12, sides=4), GLOW_FIRE)
    add(lp.cone(P(cx, y + 0.14, cz), P(cx, y + 0.72, cz), 0.1, sides=5), GLOW_FIRE_CORE)
    for sx in (-0.42, 0.42):                                                     # firedogs
        bx((cx + sx, y + 0.14, cz), (0.07, 0.22, 0.36), IRON)
    bx((hx, y + WALL_H + 0.02, mid), (1.9, 0.04, deep + 0.1), STONE_DARK)         # the breast's cap
    for k in range(3):                                                           # on the mantel: a pot, a candle, a jug
        cyl((hx - 0.4 + k * 0.4, y + high + 0.1, front - 0.04), 0.05, 0.1, (POT, BRASS, POT)[k], sides=6)


def table_and_seats():
    """The table apart by the fire, its high chair and stool, mugs and a pipe left on it."""
    x0, x1, z0, z1 = TABLE
    y = FLOOR
    top = y + TABLE_H
    bx(((x0 + x1) / 2, top - 0.04, (z0 + z1) / 2), (x1 - x0, 0.08, z1 - z0), PLANK_A)
    for sx in (x0 + 0.18, x1 - 0.18):
        for sz in (z0 + 0.14, z1 - 0.14):
            bx((sx, y + (TABLE_H - 0.08) / 2, sz), (0.1, TABLE_H - 0.08, 0.1), WOOD_DARK)
    bx(((x0 + x1) / 2, y + 0.22, (z0 + z1) / 2), (x1 - x0 - 0.3, 0.05, 0.08), WOOD_DARK)      # a stretcher
    # the high chair at its west end: a carved back and arms, seat at 0.44
    cx, cz = CHAIR
    bx((cx, y + CHAIR_SEAT - 0.04, cz), (0.46, 0.08, 0.5), WOOD)
    for sx in (-0.19, 0.19):
        for sz in (-0.2, 0.2):
            bx((cx + sx, y + (CHAIR_SEAT - 0.08) / 2, cz + sz), (0.06, CHAIR_SEAT - 0.08, 0.06), WOOD_DARK)
    bx((cx - 0.23, y + CHAIR_SEAT + 0.4, cz), (0.06, 0.8, 0.5), WOOD)                         # the back, to the west
    bx((cx - 0.2, y + CHAIR_SEAT + 0.82, cz), (0.1, 0.1, 0.56), WOOD_DARK)                   # the carved top rail; no arms,
    # so a man can come to it from the side and sit
    # the stool at its east end: round, three legs, seat at 0.36
    sx_, sz_ = STOOL
    cyl((sx_, y + STOOL_SEAT - 0.07, sz_), 0.19, 0.07, PLANK_B, sides=10)
    for k in range(3):
        a = 6.283 * k / 3
        add(lp.cone(P(sx_ + math.cos(a) * 0.13, y, sz_ + math.sin(a) * 0.13),
                    P(sx_ + math.cos(a) * 0.08, y + STOOL_SEAT - 0.07, sz_ + math.sin(a) * 0.08), 0.035, sides=4), WOOD_DARK)
    # what is on the board: two mugs, a candle in a dish, a pipe
    mid = (z0 + z1) / 2
    for k, (mx, mz, m) in enumerate(((x0 + 0.4, mid + 0.12, BRASS), (x1 - 0.4, mid - 0.1, POT))):
        cyl((mx, top, mz), 0.055, 0.12, m, sides=7)
        cyl((mx, top + 0.108, mz), 0.048, 0.012, ALE, sides=7)
    cyl(((x0 + x1) / 2, top, mid), 0.07, 0.025, BRASS, sides=8)
    cyl(((x0 + x1) / 2, top + 0.025, mid), 0.018, 0.1, CLOTH, sides=5)
    bl(((x0 + x1) / 2, top + 0.14, mid), (0.02, 0.03, 0.02), GLOW_LAMP, subdiv=0)
    bx((x1 - 0.7, top + 0.025, mid + 0.14), (0.2, 0.03, 0.03), PIPE)
    cyl((x1 - 0.58, top, mid + 0.14), 0.03, 0.07, PIPE, sides=5)


def rest_of_the_room():
    """The common room's other half: a bar with casks, a second table, shelves, pegs and a settle."""
    y = FLOOR
    x0, x1, z0, z1 = INN
    # the bar along the east wall, with a cask behind it and mugs on it
    bx((1.05, y + 0.5, -3.9), (0.5, 1.0, 2.4), WOOD_DARK)
    bx((1.05, y + 1.03, -3.9), (0.62, 0.07, 2.52), PLANK_A)
    for k, zz in enumerate((-4.6, -4.1, -3.6, -3.1)):
        cyl((1.08, y + 1.065, zz), 0.05, 0.11, BRASS if k % 2 else POT, sides=6)
    for k, zz in enumerate((-4.7, -3.9)):
        cyl((x1 - 0.5, y, zz), 0.28, 0.7, WOOD, sides=10)
        for by in (0.12, 0.54):
            cyl((x1 - 0.5, y + by, zz), 0.285, 0.04, IRON, sides=10)
    # shelves of pots and mugs on the north wall, east of the hearth
    for yy in (0.95, 1.3):
        bx((-0.5, y + yy, z0 + 0.14), (1.6, 0.05, 0.22), WOOD_DARK)
        for k in range(5):
            cyl((-1.1 + k * 0.3, y + yy + 0.025, z0 + 0.14), 0.05, 0.13, POT if k % 2 else BRASS, sides=6)
    # a second table with two stools, where the Bree-folk sit, and a settle against the west wall
    for tx, tz in ((-0.1, -2.7),):
        bx((tx, y + 0.56, tz), (1.0, 0.07, 0.6), PLANK_A)
        for sx in (-0.4, 0.4):
            for sz in (-0.22, 0.22):
                bx((tx + sx, y + 0.26, tz + sz), (0.08, 0.52, 0.08), WOOD_DARK)
        for k, sx in enumerate((-0.35, 0.35)):
            cyl((tx + sx, y + 0.31, tz + 0.55), 0.17, 0.07, PLANK_B, sides=8)
            cyl((tx + sx, y, tz + 0.55), 0.08, 0.31, WOOD_DARK, sides=5)
            cyl((tx + sx * 0.2, y + 0.575, tz + (0.06 if k else -0.06)), 0.05, 0.12, BRASS if k else POT, sides=6)
    bx((x0 + 0.4, y + 0.24, -2.7), (0.4, 0.07, 1.4), PLANK_B)                      # the settle's seat
    bx((x0 + 0.2, y + 0.55, -2.7), (0.07, 0.6, 1.4), WOOD)                         # and its back
    for zz in (-3.3, -2.1):
        bx((x0 + 0.4, y + 0.12, zz), (0.36, 0.24, 0.07), WOOD_DARK)
    # pegs by the door for cloaks, with a cloak on one: hung on the front wall, so they lift with it
    into(front_parts)
    for k in range(3):
        bx((-0.7 + k * 0.22, y + 1.25, z1 - 0.2), (0.05, 0.05, 0.12), WOOD_DARK)
    bx((-0.26, y + 1.0, z1 - 0.2), (0.2, 0.5, 0.05), lp.material('cloak_green', '#4a6a4a'))
    out_of()


def sign():
    """The sign: a white pony rearing up, painted on a board that hangs on two iron arms over the
    Road from the gatehouse, over the arch's east pier."""
    sx = BAY[1] - 0.3                         # off the arch's line, over its east pier, so the way in is seen
    pz = BAY[3] + 0.5
    y = FLOOR
    board_y = y + EAVE - 0.38
    for dx in (-0.3, 0.3):
        bx((sx + dx, y + EAVE - 0.05, (pz + BAY[3]) / 2), (0.04, 0.04, pz - BAY[3] + 0.1), IRON)
        cyl((sx + dx, board_y + 0.34, pz), 0.012, 0.12, IRON, sides=4)
    bx((sx, board_y, pz), (0.86, 0.66, 0.05), WOOD_DARK)
    for face, zz in ((1, pz - 0.04), (-1, pz + 0.04)):
        bx((sx, board_y, zz), (0.78, 0.58, 0.02), SIGN_BOARD)
        # the pony up on its hind legs: body, neck, head, mane, tail and four legs
        bl((sx - 0.02 * face, board_y - 0.02, zz), (0.1, 0.14, 0.012), PONY_WHITE, subdiv=1, rot=None)
        bl((sx + 0.07 * face, board_y + 0.16, zz), (0.045, 0.09, 0.012), PONY_WHITE, subdiv=0)
        bl((sx + 0.13 * face, board_y + 0.25, zz), (0.07, 0.04, 0.012), PONY_WHITE, subdiv=0)
        add(lp.cone(P(sx + 0.1 * face, board_y + 0.3, zz), P(sx + 0.03 * face, board_y + 0.12, zz), 0.03, sides=3), PONY_MANE)
        add(lp.cone(P(sx - 0.1 * face, board_y + 0.02, zz), P(sx - 0.24 * face, board_y - 0.12, zz), 0.04, sides=3), PONY_MANE)
        for lx, ly, tx_, ty_ in ((-0.05, -0.1, -0.1, -0.24), (0.04, -0.1, 0.06, -0.24),
                                 (0.08, 0.04, 0.2, 0.12), (0.04, 0.07, 0.17, 0.2)):
            add(lp.cone(P(sx + lx * face, board_y + ly, zz), P(sx + tx_ * face, board_y + ty_, zz), 0.022, sides=3), PONY_WHITE)
    return sx, board_y - 0.1, pz


# --- the yard and the Road ---------------------------------------------------------------------------

def court_wall(x0, x1, z, height=0.75):
    """A low coped stone wall along the Road in front of the court, east of the gatehouse."""
    n = max(1, round(height / 0.25))
    for i in range(n):
        span('x', x0, x1, z, i * height / n, (i + 1) * height / n, 0.3, ASHLAR if i % 2 else ASHLAR_DARK)
    bx(((x0 + x1) / 2, FLOOR + height + 0.03, z), (x1 - x0 + 0.06, 0.07, 0.38), STONE)


def court():
    """The Road along the front, its hedge on the far side, the court behind the arch and what stands in it."""
    # the way from the Road up to the door and under the arch, and the Road itself
    into(walk_parts)
    strip(resample([(-1.5, 0.2), (-1.5, -1.0)], 0.4), 0.55, FLAG, lift=0.02, wobble=0.02)
    strip(resample([(ARCH_AT[0], 0.15), (ARCH_AT[0], BAY[2] - 0.3)], 0.45), ARCH_AT[1] / 2 - 0.05, FLAG, lift=0.02, wobble=0.02)
    strip(resample(ROAD, 0.5), ROAD_W, ROAD_EARTH, lift=0.02, wobble=0.12)
    out_of()
    court_wall(BAY[1] - 0.1, COURT[1] + 0.3, INN[3])
    # the hedge on the far side of the Road, with a gap where the lane comes in
    hedge([(-7.0, 2.3), (-4.0, 2.5), (-1.4, 2.4)], 1)
    hedge([(1.8, 2.45), (4.5, 2.5), (7.0, 2.3)], 2)
    # a well in the court, in the arch's line of sight, with its little roof
    wx, wz = 3.7, -4.5
    cyl((wx, FLOOR, wz), 0.42, 0.5, STONE, sides=10)
    cyl((wx, FLOOR + 0.5, wz), 0.34, 0.03, WATER_DEEP, sides=10)
    for sx in (-0.4, 0.4):
        cyl((wx + sx, FLOOR, wz), 0.045, 1.25, WOOD_DARK, sides=5)
    bx((wx, FLOOR + 1.2, wz), (1.0, 0.06, 0.08), WOOD_DARK)
    add(lp.cone(P(wx, FLOOR + 1.62, wz), P(wx, FLOOR + 1.22, wz), 0.62, sides=4), SHINGLE)
    # barrels and a mounting block by the gatehouse's back; a cart against the court's west side
    for k, (bx_, bz_) in enumerate(((4.2, -2.3), (4.62, -2.35), (4.4, -2.6))):
        y = FLOOR + (0.4 if k == 2 else 0.0)
        cyl((bx_, y, bz_), 0.15, 0.4, WOOD, sides=10)
        for by in (0.07, 0.33):
            cyl((bx_, y + by, bz_), 0.155, 0.03, IRON, sides=10)
    cart()
    # hay and a water trough in front of the stable
    for hx, hz, r in ((5.4, -3.0, 0.28), (5.8, -2.9, 0.22)):
        bl((hx, FLOOR + r * 0.6, hz), (r, r * 0.6, r * 0.8), HAY, subdiv=0)
    bx((6.3, FLOOR + 0.13, -2.7), (0.9, 0.26, 0.3), WOOD)
    bx((6.3, FLOOR + 0.22, -2.7), (0.8, 0.07, 0.22), WATER_DEEP)


def cart():
    """A farm cart with its shafts down, left by the east edge of the yard."""
    cx, cz = 2.5, -5.0
    y = FLOOR
    bx((cx, y + 0.42, cz), (1.3, 0.07, 0.8), WOOD_LIGHT)
    for sz in (-0.4, 0.4):
        bx((cx, y + 0.58, cz + sz), (1.3, 0.28, 0.05), WOOD)
    for sx in (-0.65, 0.65):
        bx((cx + sx, y + 0.58, cz), (0.05, 0.28, 0.8), WOOD)
    for sz in (-0.46, 0.46):
        cyl((cx, y + 0.3, cz + sz), 0.3, 0.06, WOOD_DARK, sides=10, axis='z')
        cyl((cx, y + 0.3, cz + sz), 0.07, 0.1, IRON, sides=6, axis='z')
    bx((cx, y + 0.3, cz), (0.06, 0.06, 0.9), IRON)
    for k in range(2):
        add(lp.cone(P(cx - 0.6, y + 0.4, cz - 0.2 + k * 0.4), P(cx - 1.45, y + 0.12, cz - 0.2 + k * 0.4), 0.035, sides=4), WOOD_DARK)
    for k in range(3):
        bl((cx + 0.1 - k * 0.2, y + 0.62, cz + 0.05), (0.3, 0.14, 0.3), HAY if k % 2 else HAY_DARK, subdiv=0)


def stable():
    """The stable wing, the court's east side: posts, a lean-to roof, stalls and hay."""
    x0, x1, z0, z1 = STABLE
    y = FLOOR
    for sx in (x0, (x0 + x1) / 2, x1):
        for sz in (z0, z1):
            cyl((sx, y, sz), 0.07, 1.3, WOOD_DARK, sides=6)
    for sx in (x0, x1):
        bx((sx, y + 0.65, (z0 + z1) / 2), (0.1, 1.3, z1 - z0 - 0.1), WOOD)   # the sides, boarded
    bx(((x0 + x1) / 2, y + 0.65, z0), (x1 - x0, 1.3, 0.1), WOOD)              # the back
    bx(((x0 + x1) / 2, y + 0.3, (z0 + z1) / 2), (0.06, 0.6, z1 - z0 - 0.3), WOOD_DARK)   # the stall's partition
    gable_roof(x0 - 0.05, x1 + 0.05, z0 - 0.05, z1 + 0.05, y + 1.3, y + 1.9, SHINGLE, SHINGLE_DARK, over=0.2, gable_mat=WOOD)
    for k, sx in enumerate(((x0 + (x1 - x0) / 4), (x0 + 3 * (x1 - x0) / 4))):   # hay in each stall
        bl((sx, y + 0.18, z0 + 0.4), (0.4, 0.18, 0.3), HAY, subdiv=0)
        bl((sx + 0.2, y + 0.1, z0 + 0.9), (0.25, 0.1, 0.2), HAY_DARK, subdiv=0)
        bx((sx, y + 0.7, z0 + 0.15), (0.6, 0.05, 0.14), WOOD_DARK)               # and a manger rail


def trees():
    """Trees behind and at the corners: the hill of Bree, and a clear south edge so Road and yard are seen."""
    spots = ((-6.4, -6.2, 1.5, 'oak'), (-4.0, -6.5, 1.3, 'oak'), (-0.6, -6.6, 1.1, 'gold'), (2.8, -6.6, 1.4, 'oak'),
             (5.6, -6.3, 1.6, 'oak'), (6.7, -0.6, 1.1, 'gold'), (-6.6, -3.2, 1.2, 'oak'), (-6.5, 0.4, 1.0, 'oak'),
             (-6.4, 5.7, 1.2, 'oak'), (6.5, 5.9, 1.1, 'gold'))
    for k, (x, z, s, kind) in enumerate(spots):
        tree(x, z, size=s, kind=kind, seed=500 + k)


def verge():
    tufts(260, 9, lambda x, z: platform_f(x, z) < 0.2 and road_d(x, z) > 1.2)
    flowers(-5.7, 5.2, 0.6, 0.5, 6, 71, ('yellow', 'white', 'pink'))
    flowers(5.5, 5.4, 0.7, 0.4, 6, 73, ('white', 'blue', 'yellow'))
    for rx, rz, rr, seed in ((-3.0, 5.4, 0.28, 3), (3.2, 5.7, 0.24, 4), (6.3, 4.4, 0.2, 5)):
        rock((rx, base_height(rx, rz) + rr * 0.3, rz), rr, seed)
    # a milestone by the road
    bx((-6.0, base_height(-6.0, 4.5) + 0.3, 4.5), (0.26, 0.6, 0.14), STONE, taper=0.8)


# --- export ---------------------------------------------------------------------------------------

def main():
    out = (Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS
           else ROOT / 'out' / 'models' / 'prancing-pony.glb')
    out.parent.mkdir(parents=True, exist_ok=True)

    objs = [terrain(ground_colour), plinth()]
    ground_floor()
    gatehouse()
    upper_storey()
    hearth()
    table_and_seats()
    rest_of_the_room()
    into(roof_parts)                          # hung from the gatehouse, so it lifts with it
    pony = sign()
    out_of()
    court()
    stable()
    trees()
    verge()

    decor = lp.finish('prancing-pony', kit.parts)
    objs += [walk_object()]
    roof = lp.finish('cover-roof', roof_parts)
    front = lp.finish('cover-front', front_parts)
    objs += [decor, roof, front]
    tris = triangles(objs)

    hx, hz = HEARTH
    empties = [
        empty('fx-fire', (hx, FLOOR + 0.35, hz + 0.6 - 0.38)),
        empty('fx-fire-reach', (INN[1] - 0.2, FLOOR + 0.5, INN[3] - 0.2)),
        empty('fx-smoke-inn', (hx, FLOOR + RIDGE + 0.8, hz - 0.1)),
        empty('fx-smoke-inn-east', (0.9, FLOOR + RIDGE + 0.55, -4.7)),
        empty('fx-lamp-door', (DOOR_AT[0] + 0.7, FLOOR + 1.35, INN[3] + 0.2)),
        empty('fx-lamp-table', ((TABLE[0] + TABLE[1]) / 2, FLOOR + 0.95, (TABLE[2] + TABLE[3]) / 2)),
        empty('fx-lamp-bar', (0.3, FLOOR + 1.3, -3.6)),
        empty('fx-lamp-sign', pony),
        empty('fx-lamp-arch', (ARCH_AT[0], FLOOR + WALL_H - 0.04, BAY[3] + 0.42)),
    ]
    empties += [empty(f'fx-fireflies-{k}', at) for k, at in enumerate(
        ((-5.6, FLOOR + 0.5, 4.8), (4.5, FLOOR + 0.6, 4.9), (-3.0, FLOOR + 0.7, 0.4)))]

    print(f'prancing-pony: {tris} triangles, {len(kit.parts)} parts, '
          f'{len(roof_parts)} roof parts, {len(front_parts)} front parts, {len(empties)} markers')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs + empties)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
