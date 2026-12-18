"""Lake-town (Esgaroth) on the Long Lake: a whole diorama tile (#276), built in Blender.

    blender --background --python scripts/models/blender/lake_town.py -- [--out out/models/lake-town.glb] [--blend <path>]

Writes the raw export (default `out/models/lake-town.glb`); `npm run model:pack` compresses it into
`assets/kits/lake-town/lake-town.glb`, which `welcome-at-lake-town`, `death-of-smaug` and
`after-the-fire` name as their `set:`.

Our own design, from The Hobbit, chapters 10 and 14, and the scene briefs at the top of those three
events' `staging.yaml`. The camera looks at the tile from the south-east, so the town stands at the
back and its camera side is kept low:

  * The lake fills the tile. Its bed is `terrain`; the water is `walk`, one flat sheet at `WATER`
    (the level a barrel floats at), so a figure, a boat or a barrel on it stands on the water, and a
    cut face of water shows round the tile's edge.
  * The western bank (shingle, then grass, with a few trees) and a strip of the southern shore at
    the near edge, where the people stand after the fire. The raft's barrels lie by a landing at the
    shingle, where the company is let out in ch. 10.
  * The long bridge, from the bank to the town (`walk`, stringers on piles), a guard-house at its
    shore end and lanterns along it. Its planks and rails are a `sink-bridge-planks` part the staging
    takes down when the bridge is cut; the stringers under them stay.
  * The town on its piles: streets and quays are planks (`walk`) round the market pool, which is open
    water, and the houses stand on their own floors. Six quarters each burn and founder as one:
    `sink-<q>` holds `burn-<q>`, and under that the quarter's houses as ONE painted mesh (vertex
    colours, so a quarter is a draw call and not one a colour), its lit windows (`glow-window`, one
    mesh), its flames (`glow-fire-tongue`, one mesh) and its `fx-fire-<q>` marker. The staging keys
    `burn-<q>` 0 to 1 as it catches and `sink-<q>` 0 to 1 as it falls into the lake, which puts out
    its flames, light, smoke and windows together (the fire light is burn x what is left), so what
    is left after the fire is the piles and the streets (decision on #276).
  * The Master's great hall (`sink-hall` > `burn-hall`), open on the camera's side (a low
    balustrade, so the feast can be seen over it) and under a roof that is `cover-roof`, which the
    staging lifts to see the feast. Its floor is `walk`; its door is in the north wall, open
    (`DOORWAY`: nothing to swing, so nobody can be staged through a shut leaf, #295); inside are the
    Master's chair and high table and two long tables running down the hall, a bench each side, with
    aisles to walk between. The stone hearth at the back wall stays when the hall is gone.
  * Boats: the Master's gilded one at a landing at the town's west end, fishing boats at its edges.

Light: the windows are `glow-window` (they follow the lamps), the lanterns on the bridge and at the
market `fx-lamp-*` under the part that carries them. The place's grade is `laketown`
(`lake-town` in `PLACE_GRADES`, `src/scene/grade.ts`).

Everything shared with the other tiles is in `kit.py`.
"""

import math
import re
import sys
from pathlib import Path

import bmesh
import bpy

sys.path.insert(0, str(Path(__file__).parent))
import kit  # noqa: E402
import lowpoly as lp  # noqa: E402
from kit import *  # noqa: E402,F403  (the shared tile pieces: see kit.py)
from kit import _hash  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
EVENTS = ROOT / 'content' / 'events' / 'third-age'
STAGINGS = [EVENTS / '2941-09-22-welcome-at-lake-town' / 'staging.yaml',
            EVENTS / '2941-11-3-death-of-smaug' / 'staging.yaml',
            EVENTS / '2941-11-4-after-the-fire' / 'staging.yaml']

DECK_A = lp.material('deck_a', '#8d7451')
DECK_B = lp.material('deck_b', '#7d6646')
BEAM = lp.material('beam', '#4b3a2c')
PILE = lp.material('pile', '#3f3328')
STEEL = lp.material('steel_blue', '#5b7482')
SHELL_WALL = [hexc(c) for c in ('#8d7757', '#7f6b4f', '#9b8665', '#73624a', '#887a62')]
SHUTTER = [hexc(c) for c in ('#4f6b75', '#7a4b3b', '#5d7a52', '#8a6a3a')]
ROOF_C = [hexc('#6a5a4a'), hexc('#5a4c3d'), hexc('#76624c')]
REED = hexc('#b3a064')
WALL_DARK = hexc('#5a4a38')
DOOR_C = hexc('#3d2c20')
GOLD = hexc('#d1a74a')
HALL_WALL = hexc('#8f7452')
HALL_TRIM = hexc('#5b4332')
TABLE_C = hexc('#6d4f33')
BENCH_C = hexc('#7e5d3c')
CLOTH_C = hexc('#e3d8bd')
RED_C = hexc('#a3402f')
GILDED = lp.material('gilded', '#d1a74a', roughness=0.4, metallic=0.2)
BOAT_HULL = lp.material('boat_hull', '#6b4f36')
BOAT_HULL_B = lp.material('boat_hull_b', '#4f6b75')
BOAT_IN = lp.material('boat_in', '#a88a5c')
SHINGLE_C = lp.material('shingle_stone', '#9b9488')
SHINGLE_D = lp.material('shingle_dark', '#6f6a62')
BARREL_W = lp.material('barrel_wood', '#7b5a38')
BARREL_H = lp.material('barrel_hoop', '#3d3a36')
LOG = lp.material('log', '#6a4e34')
HEARTH_STONE = lp.material('hearth_stone', '#8e877a')
HEARTH_DARK = lp.material('hearth_dark', '#5d574e')
LANTERN = lp.material('lantern_iron', '#2f2c29')
FLAME = glow('glow-fire-tongue', '#ff6418', 1.3)
WIN = glow('glow-window', '#ffd38a', 1.0)

# --- the plan --------------------------------------------------------------------------------------

WATER = 0.0
BED = -1.0
DECK = 0.5                       # the top of every street, quay and floor of the town
CELL = 0.5
TOWN = (-0.7, 6.8, -6.8, 1.15)   # x0, x1, z0, z1 of the streets' platform (the hall has its own below)
POOL = (1.0, 3.4, -4.0, -1.9)    # the market pool: open water inside the town
HALL = (1.2, 6.6, 1.45, 5.6)     # the Master's great hall: the floor and its walls
DOORWAY = (1.45, 2.55)           # x of the hall's door, at the west end of its north wall: open, its leaf swung out
BRIDGE = (-3.4, -0.7, 0.3)       # x0, x1 and the line z of the long bridge
BRIDGE_W = 0.8

# The houses, by quarter: centre x, z, size x, z, wall height, ridge direction. A quarter is about
# two to three units across, so its flames (grown from the foot of their box) slide only a little.
QUARTERS = {
    'nw': [(0.0, -6.0, 1.5, 1.3, 1.35, 'x'), (0.0, -4.35, 1.5, 1.4, 1.25, 'x'), (0.0, -2.75, 1.5, 1.3, 1.15, 'x')],
    'n': [(2.15, -6.0, 1.4, 1.3, 1.4, 'z'), (3.7, -6.0, 1.5, 1.3, 1.3, 'x'),
          (1.95, -4.85, 1.5, 0.9, 1.0, 'x'), (3.75, -4.85, 1.5, 0.9, 1.0, 'x')],
    'ne': [(5.35, -6.0, 1.5, 1.3, 1.5, 'z'), (5.45, -4.45, 1.5, 1.4, 1.35, 'x'), (5.5, -3.0, 1.2, 1.1, 1.15, 'z')],
    'w': [(0.0, 3.7, 1.3, 1.2, 1.0, 'x')],
    'e': [(6.2, -0.55, 0.9, 1.0, 0.85, 'z'), (6.25, 0.55, 0.9, 0.9, 0.75, 'x')],
}
HALL_WALL_H = 1.5
HALL_CURB = 0.45                 # the camera's side of the hall, which the feast is seen over
HEARTH_AT = (6.0, 1.75)            # the stone hearth at the hall's back (north) wall, clear of the high table's end
CHAIR_X = 4.85                     # the great chair, under the north window
HIGH_STOOLS = ((3.35, 1.8), (4.1, 1.8), (2.75, 2.25), (5.8, 2.25))   # behind the high table, and at its ends
PLACES = {'lanterns': [(-3.05, -0.35), (-1.2, -0.35), (5.95, -2.3), (4.2, 0.95)]}
# A street that leaves the town eastward and runs off the tile's edge: the townsfolk come in along it (#295).
EAST_STREET = (6.8, 7.25, -2.3, -1.05)
QUAY = (-1.7, -0.7, -1.75, -0.75)   # x0, x1, z0, z1 of the landing at the town's west end, where the boats lie


def staged_points():
    out = []
    for path in STAGINGS:
        text = path.read_text() if path.exists() else ''
        out += [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', text)]
    return out


KEEP = staged_points()
STEAM_AT = ((1.7, -3.1), (2.9, -2.6))  # in the market pool: open water


def wb(z):
    return -3.3 + 0.35 * math.sin(0.75 * z + 1.0)


def sb(x):
    return 4.95 + 0.35 * math.sin(0.9 * x + 0.5) + 2.6 * smooth(2.8, 6.0, x)


def land_sd(x, z):
    """Negative on the shore (the west bank, the southern strip), positive in the lake: roughly how far."""
    return min(x - wb(z), sb(x) - z)


def land_h(x, z):
    dd = max(0.0, -land_sd(x, z))
    return 0.12 + 0.3 * smooth(0, 3.0, dd) + (noise(x * 0.8, z * 0.8, 5) - 0.5) * 0.08


def base_height(x, z):
    """The ground: shingle and grass above the water, the lake bed below it."""
    sd = land_sd(x, z)
    k = smooth(-0.15, 0.85, sd)
    bed = BED + (noise(x * 0.9, z * 0.9, 3) - 0.5) * 0.12
    return land_h(x, z) * (1 - k) + bed * k


kit.ground = base_height
kit.top = lambda x, z: max(base_height(x, z), WATER)
kit.DEPTH = 1.9

SHINGLE_COL = [hexc('#a39d90'), hexc('#9a9487'), hexc('#a89f8e'), hexc('#928c80')]
GRASS_BANK = hexc('#7d9c58')
GRASS_BANK_DRY = hexc('#9aa65a')
WET_C = hexc('#5f5a52')
MUD_C = hexc('#6f6048')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.1, z * 2.7, seed) - 0.5) * 0.06
    dd = max(0.0, -land_sd(x, z))
    if base_height(x, z) < WATER:
        return clamp_colour(mix(MUD_C, WET_C, smooth(-0.9, 0.0, base_height(x, z))), j)
    shingle = SHINGLE_COL[int(_hash(x * 5.3, z * 4.1, seed) * 4) % 4]
    c = mix(WET_C, shingle, smooth(0.0, 0.45, dd))
    grass = mix(GRASS_BANK, GRASS_BANK_DRY, noise(x * 0.9, z * 0.9, 9))
    c = mix(c, grass, smooth(1.3, 2.3, dd + (noise(x * 1.1, z * 1.1, 4) - 0.5) * 0.8))
    return clamp_colour(c, j)


WATER_TOP = hexc('#5aa6cc')
WATER_DEEP = hexc('#2f6f94')
_land_strata = kit.strata


def lake_strata(y, surface, seed, x=0.0):
    """A cut face of the lake is a column of water over the bed; the land keeps the usual earth."""
    if surface <= WATER + 0.02:
        d = surface - y
        if d < 0.95:
            return mix(WATER_TOP, WATER_DEEP, smooth(0.0, 0.95, d))
        return _land_strata(y, surface - 0.95 + 0.12, seed, x)
    return _land_strata(y, surface, seed, x)


kit.strata = lake_strata


# --- helpers ------------------------------------------------------------------------------------

def painted_part(name, items):
    """The parts of many colours as one painted mesh at the colours their materials state (`tuned=False`,
    kit.py): the flat decor beside it is the same palette. A part the site tints and fades is drawn as
    exported, so each finish would be a call of its own."""
    painted = kit.Painted(tuned=False)
    for part in items:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return kit.finish_painted(name, painted)


def wood(hexcolour):
    key = 'p_' + hexcolour
    return lp.material(key, hexcolour)


def pm(rgb):
    """A flat material at a linear colour already in hand (the painted parts read colour off the material)."""
    h = '#%02x%02x%02x' % tuple(round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)) for c in rgb)
    return lp.material('p_' + h, h)


def inside(x, z, rect, m=0.0):
    x0, x1, z0, z1 = rect
    return x0 - m <= x <= x1 + m and z0 - m <= z <= z1 + m


def house_rects():
    return [(cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2)
            for q in QUARTERS.values() for cx, cz, sx, sz, _, _ in q]


def in_hall(x, z, m=0.0):
    return inside(x, z, HALL, m)


def deck_cell(x, z):
    """Is the cell centred on (x, z) a street, quay or floor to walk on?"""
    if inside(x, z, HALL):
        return True
    if not inside(x, z, TOWN) or inside(x, z, POOL):
        return False
    return not any(inside(x, z, r, 0.0) for r in house_rects())


def bridge_d(x, z):
    x0, x1, zz = BRIDGE
    return abs(z - zz)


# --- the piles and the platform ----------------------------------------------------------------

def piles_and_decks():
    # planks: one sheet per cell, alternate colours by row
    into(walk_parts)
    nx = round((TOWN[1] - TOWN[0]) / CELL)
    nz = round((HALL[3] - TOWN[2]) / CELL)
    xs0, zs0 = TOWN[0], TOWN[2]
    cells = set()
    for i in range(nx):
        for j in range(nz + 1):
            x0, z0 = xs0 + i * CELL, zs0 + j * CELL
            cx, cz = x0 + CELL / 2, z0 + CELL / 2
            if cz > HALL[3] or not deck_cell(cx, cz):
                continue
            cells.add((i, j))
            bm = bmesh.new()
            vs = [bm.verts.new(P(x, DECK, z)) for x, z in ((x0, z0), (x0, z0 + CELL), (x0 + CELL, z0 + CELL), (x0 + CELL, z0))]
            bm.faces.new(vs)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            for f in bm.faces:
                if f.normal.z < 0:
                    f.normal_flip()
            add(bm, DECK_A if (j + i // 3) % 2 else DECK_B)
    # the east street's planks, out past the tile's edge
    x0, x1, z0, z1 = EAST_STREET
    for k in range(5):
        a, b = z0 + (z1 - z0) * k / 5, z0 + (z1 - z0) * (k + 1) / 5
        bm = bmesh.new()
        vs = [bm.verts.new(P(x, DECK, z)) for x, z in ((x0, a), (x0, b), (x1, b), (x1, a))]
        bm.faces.new(vs)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            if f.normal.z < 0:
                f.normal_flip()
        add(bm, DECK_A if k % 2 else DECK_B)
    out_of()
    for z in (z0 + 0.1, z1 - 0.1):
        add(lp.cone(P(x1 - 0.3, base_height(x1 - 0.3, z) - 0.05, z), P(x1 - 0.3, DECK, z), 0.075, sides=6), PILE)
    # the fascia under the edge of every cell that has water or a house beside it, and the piles
    def has(i, j):
        return (i, j) in cells
    for i, j in cells:
        x0, z0 = xs0 + i * CELL, zs0 + j * CELL
        if not has(i, j + 1):
            bx((x0 + CELL / 2, DECK - 0.1, z0 + CELL), (CELL, 0.2, 0.06), BEAM)
        if not has(i + 1, j):
            bx((x0 + CELL, DECK - 0.1, z0 + CELL / 2), (0.06, 0.2, CELL), BEAM)
        if not has(i, j - 1):
            bx((x0 + CELL / 2, DECK - 0.1, z0), (CELL, 0.2, 0.06), BEAM)
        if not has(i - 1, j):
            bx((x0, DECK - 0.1, z0 + CELL / 2), (0.06, 0.2, CELL), BEAM)
    # piles every metre under the platform and under the houses, down into the bed
    for gx in range(-1, 8):
        for gz in range(-7, 7):
            x, z = gx - 0.2, gz - 0.2
            if (inside(x, z, TOWN, 0.3) and not inside(x, z, POOL, -0.1)) or inside(x, z, HALL, 0.3):
                if inside(x, z, (HALL[0], HALL[1], HALL[2], HALL[3]), 0.3) or True:
                    h = DECK + 0.08
                    low = base_height(x, z) - 0.05
                    add(lp.cone(P(x, low, z), P(x, h, z), 0.075, sides=6), PILE)
                    if inside(x, z, TOWN, -0.2):
                        bx((x, DECK - 0.22, z), (0.2, 0.06, 0.2), BEAM)


# --- the long bridge --------------------------------------------------------------------------------

def bridge():
    x0, x1, zz = BRIDGE
    into(walk_parts)
    n = round((x1 - x0) / 0.5)
    for k in range(n):                       # the stringers' bed: walked on when the planks have gone
        a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        ya, yb = bridge_y(a), bridge_y(b)
        bm = bmesh.new()
        vs = [bm.verts.new(P(*p)) for p in ((a, ya - 0.05, zz - BRIDGE_W / 2), (a, ya - 0.05, zz + BRIDGE_W / 2),
                                              (b, yb - 0.05, zz + BRIDGE_W / 2), (b, yb - 0.05, zz - BRIDGE_W / 2))]
        bm.faces.new(vs)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            if f.normal.z < 0:
                f.normal_flip()
        add(bm, BEAM)
    out_of()
    for xp in [x0 + (x1 - x0) * k / 5 for k in range(6)]:         # piles with a cross-beam
        for s in (-1, 1):
            add(lp.cone(P(xp, base_height(xp, zz + s * 0.45) - 0.05, zz + s * 0.45), P(xp, bridge_y(xp), zz + s * 0.45),
                        0.07, sides=6), PILE)
        bx((xp, bridge_y(xp) - 0.18, zz), (0.14, 0.1, 1.0), BEAM)
    # planks and rails: the part the staging sinks when the bridge is cut
    items = []
    kit.into(items)
    for k in range(int((x1 - x0) / 0.2)):
        a = x0 + 0.1 + 0.2 * k
        ya = bridge_y(a)
        bx((a, ya - 0.025, zz), (0.17, 0.05, BRIDGE_W + 0.1), DECK_A if k % 2 else DECK_B)
    for s in (-1, 1):
        for xp in [x0 + 0.15 + (x1 - x0 - 0.3) * k / 7 for k in range(8)]:
            bx((xp, bridge_y(xp) + 0.3, zz + s * (BRIDGE_W / 2 + 0.03)), (0.08, 0.6, 0.08), BEAM)
        for k in range(14):
            a, b = x0 + 0.15 + (x1 - x0 - 0.3) * k / 14, x0 + 0.15 + (x1 - x0 - 0.3) * (k + 1) / 14
            m = (a + b) / 2
            bx((m, bridge_y(m) + 0.5, zz + s * (BRIDGE_W / 2 + 0.03)), (b - a + 0.01, 0.06, 0.06), WOOD)
    kit.out_of()
    return painted_part('sink-bridge-planks', items)


def bridge_y(x):
    """The bridge's deck: it rises from the shore's shingle to the town's streets."""
    x0, x1, _ = BRIDGE
    return 0.3 + (DECK - 0.3) * smooth(x0 + 0.1, x0 + 1.6, x)


# --- the houses ----------------------------------------------------------------------------------

def house(bucket, wins, flames, cx, cz, sx, sz, wall, axis, seed):
    rnd = lp.seeded(seed)
    kit.into(bucket)
    wc = SHELL_WALL[seed % len(SHELL_WALL)]
    wmat = pm(wc)
    bx((cx, DECK - 0.06, cz), (sx, 0.12, sz), BEAM)                                  # its own floor over the piles
    bx((cx, DECK + wall / 2, cz), (sx - 0.12, wall, sz - 0.12), wmat)
    for dx in (-1, 1):                                                               # corner posts
        for dz in (-1, 1):
            bx((cx + dx * (sx / 2 - 0.05), DECK + wall / 2, cz + dz * (sz / 2 - 0.05)), (0.1, wall + 0.04, 0.1), pm(WALL_DARK))
    ridge = DECK + wall + (0.5 + 0.1 * (seed % 3)) * min(sx, sz) / 1.3
    roof = pm(ROOF_C[seed % 3])
    gable_roof(cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2, DECK + wall, ridge, roof, pm(tuple(c * 0.8 for c in ROOF_C[seed % 3])),
               over=0.16, axis=axis, gable_mat=wmat)
    # the south and east faces are the camera's: a door on the south, a shutter pair each side
    dz = cz + sz / 2
    bx((cx, DECK + 0.4, dz + 0.01), (0.34, 0.8, 0.04), pm(DOOR_C))
    bx((cx, DECK + 0.07, dz + 0.1), (0.5, 0.08, 0.2), BEAM)                         # a step up to it
    sh = pm(SHUTTER[seed % 4])
    for s in (-1, 1):
        px_ = cx + s * (sx / 2 - 0.3)
        bx((px_, DECK + wall * 0.62, dz + 0.01), (0.2, 0.26, 0.04), WIN)         # lit window (a glow-window mesh below)
        bx((px_ + s * 0.14, DECK + wall * 0.62, dz + 0.02), (0.08, 0.3, 0.03), sh)
        bx((px_ - s * 0.14, DECK + wall * 0.62, dz + 0.02), (0.08, 0.3, 0.03), sh)
    ex = cx + sx / 2
    bx((ex + 0.01, DECK + wall * 0.62, cz), (0.04, 0.26, 0.2), WIN)
    bx((ex + 0.02, DECK + wall * 0.62, cz + 0.14), (0.03, 0.3, 0.08), sh)
    bx((ex + 0.02, DECK + wall * 0.62, cz - 0.14), (0.03, 0.3, 0.08), sh)
    if seed % 2:                                                                     # a chimney of grey stone
        bx((cx - sx * 0.25, ridge + 0.05, cz - sz * 0.1), (0.2, 0.55, 0.2), pm(hexc('#8e877a')))
    bx((cx + sx / 2 + 0.2, DECK + 0.3, cz + sz / 2 - 0.2), (0.3, 0.5, 0.3), pm(hexc('#6f5a42'))) if seed % 3 == 0 else None
    kit.out_of()
    # the same windows as their own glowing mesh, since the lamps light them
    kit.into(wins)
    for s in (-1, 1):
        px_ = cx + s * (sx / 2 - 0.3)
        bx((px_, DECK + wall * 0.62, dz + 0.025), (0.17, 0.22, 0.02), WIN)
    bx((ex + 0.025, DECK + wall * 0.62, cz), (0.02, 0.22, 0.17), WIN)
    kit.out_of()
    kit.into(flames)
    for k in range(3):
        a = 2.1 * k + rnd.uniform(0, 1)
        fx_, fz_ = cx + math.cos(a) * sx * 0.22, cz + math.sin(a) * sz * 0.2
        fy = ridge - 0.12
        add(lp.cone(P(fx_, fy, fz_), P(fx_ + rnd.uniform(-0.05, 0.05), fy + 0.7 + 0.2 * (k % 2), fz_ + rnd.uniform(-0.05, 0.05)),
                    0.26, sides=4), FLAME)
    kit.out_of()
    return ridge


def link(child, parent):
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def quarter(name, houses, seed0, extra=None):
    """A quarter: sink-<q> > burn-<q> > (windows, flames, marker). Returns the objects and its centroid."""
    body, wins, flames = [], [], []
    top = 0.0
    for k, (cx, cz, sx, sz, wall, axis) in enumerate(houses):
        top = max(top, house(body, wins, flames, cx, cz, sx, sz, wall, axis, seed0 + k))
    if extra:
        extra(body, wins, flames)
    part = painted_part(f'burn-{name}', body)
    win = lp.finish(f'windows-{name}', wins)
    flame = lp.finish(f'flames-{name}', flames)
    link(win, part)
    link(flame, part)
    cx = sum(h[0] for h in houses) / len(houses)
    cz = sum(h[1] for h in houses) / len(houses)
    sink = bpy.data.objects.new(f'sink-{name}', None)
    bpy.context.collection.objects.link(sink)
    link(part, sink)
    mark = empty(f'fx-fire-{name}', (cx, top - 0.1, cz))
    link(mark, part)
    return [sink, part, win, flame, mark], (cx, top, cz)


# --- the Master's great hall --------------------------------------------------------------------------

def hall():
    x0, x1, z0, z1 = HALL
    body, wins, flames, roofs = [], [], [], []
    wc = pm(HALL_WALL)
    trim = pm(HALL_TRIM)
    kit.into(body)
    bx(((x0 + x1) / 2, DECK - 0.06, (z0 + z1) / 2), (x1 - x0 + 0.1, 0.12, z1 - z0 + 0.1), BEAM)
    # north and west walls: tall, with lit windows; the camera's side (south, east) a balustrade
    d0, d1 = DOORWAY
    for a, b in ((x0, d0), (d1, x1)):
        bx(((a + b) / 2, DECK + HALL_WALL_H / 2, z0 + 0.06), (b - a, HALL_WALL_H, 0.12), wc)
    for px_ in (d0 - 0.05, d1 + 0.05):                                                # the door's posts and lintel
        bx((px_, DECK + 0.78, z0 + 0.06), (0.1, 1.56, 0.18), trim)
    bx(((d0 + d1) / 2, DECK + 1.57, z0 + 0.06), (d1 - d0 + 0.2, 0.1, 0.18), trim)
    bx((x0 + 0.06, DECK + HALL_WALL_H / 2, (z0 + z1) / 2), (0.12, HALL_WALL_H, z1 - z0), wc)
    for cxp in (3.1, 4.9):
        bx((cxp, DECK + 0.9, z0 + 0.13), (0.34, 0.5, 0.04), WIN)
        bx((cxp - 0.22, DECK + 0.9, z0 + 0.14), (0.08, 0.56, 0.03), trim)
        bx((cxp + 0.22, DECK + 0.9, z0 + 0.14), (0.08, 0.56, 0.03), trim)
    for cz_ in (2.4, 3.6, 4.8):
        bx((x0 + 0.13, DECK + 0.9, cz_), (0.04, 0.5, 0.34), WIN)
    # the camera's side (south and east) is open: a low rail on short balusters, and a few tall posts that carry the roof
    for px_ in [x0 + k * (x1 - x0) / 3 for k in range(4)]:
        bx((px_, DECK + HALL_WALL_H / 2, z1 - 0.06), (0.14, HALL_WALL_H, 0.14), trim)
    for pz in [z0 + k * (z1 - z0) / 2 for k in range(1, 3)]:
        bx((x1 - 0.06, DECK + HALL_WALL_H / 2, pz), (0.14, HALL_WALL_H, 0.14), trim)
    bx(((x0 + x1) / 2, DECK + HALL_CURB, z1 - 0.06), (x1 - x0, 0.08, 0.08), trim)
    bx((x1 - 0.06, DECK + HALL_CURB, (z0 + z1) / 2), (0.08, 0.08, z1 - z0), trim)
    for px_ in [x0 + 0.3 + k * 0.4 for k in range(int((x1 - x0 - 0.3) / 0.4) + 1)]:
        bx((px_, DECK + HALL_CURB / 2, z1 - 0.06), (0.06, HALL_CURB, 0.06), trim)
    for pz in [z0 + 0.3 + k * 0.4 for k in range(int((z1 - z0 - 0.3) / 0.4))]:
        bx((x1 - 0.06, DECK + HALL_CURB / 2, pz), (0.06, HALL_CURB, 0.06), trim)
    # the feast (ch. 10): the Master's chair and high table under the north wall, two long tables running
    # down the hall with a bench each side, and the food; the aisles between are wide enough to walk
    def table(cx, cz, sx, sz):
        bx((cx, DECK + 0.46, cz), (sx, 0.08, sz), pm(TABLE_C))
        bx((cx, DECK + 0.51, cz), (sx - 0.08, 0.02, sz - 0.08), pm(CLOTH_C))
        bx((cx, DECK + 0.515, cz), (sx - 0.08, 0.02, 0.08) if sx > sz else (0.08, 0.02, sz - 0.08), pm(RED_C))
        for dx in (-1, 1):
            for dz in (-1, 1):
                bx((cx + dx * (sx / 2 - 0.08), DECK + 0.22, cz + dz * (sz / 2 - 0.08)), (0.08, 0.44, 0.08), trim)

    def plate(px_, pz, k):
        cyl((px_, DECK + 0.52, pz), 0.07, 0.015, pm(GOLD) if k % 5 == 0 else wood('#b9a27c'), sides=7)
        cyl((px_, DECK + 0.535, pz), 0.04, 0.03, wood('#c98a3f') if k % 2 else wood('#9b5a34'), sides=6)   # bread, meat
        cyl((px_ + 0.02, DECK + 0.52, pz + 0.13), 0.028, 0.08, wood('#6f5a42'), sides=6)                  # a mug

    cx_ = CHAIR_X
    bx((cx_, DECK + 0.27, 1.8), (0.8, 0.55, 0.45), pm(BENCH_C))                          # the Master's great chair
    bx((cx_, DECK + 0.62, 1.6), (0.8, 0.75, 0.1), pm(BENCH_C))
    bx((cx_, DECK + 0.98, 1.6), (0.8, 0.1, 0.12), pm(GOLD))
    # the high table in two parts, so the great chair is come to and left from the front, and its other
    # places (ch. 10: the Master gives up the chair and seats the young ones and the hobbit with their
    # king): two stools on the chair's door side and one at each end
    table(3.7, 2.25, 1.5, 0.35)
    table(5.4, 2.25, 0.3, 0.35)
    for sx_, sz_ in HIGH_STOOLS:
        bx((sx_, DECK + 0.27, sz_), (0.26, 0.06, 0.26), pm(BENCH_C))
        bx((sx_, DECK + 0.12, sz_), (0.16, 0.24, 0.16), trim)
    for px_, k in ((3.1, 3), (3.4, 1), (4.1, 2), (5.42, 4)):
        plate(px_, 2.2, k)
    cyl((3.75, DECK + 0.52, 2.3), 0.07, 0.2, pm(GOLD), sides=7)                          # the king's jug
    cyl((4.32, DECK + 0.52, 2.3), 0.11, 0.05, wood('#7d9c58'), sides=8)
    n = 0
    for tx in (3.1, 5.2):
        table(tx, 4.225, 0.4, 2.45)
        for cz_ in (3.25, 3.9, 4.55, 5.2):
            for side in (-1, 1):
                plate(tx + side * 0.09, cz_ - 0.05, n)
                n += 1
        for cz_ in (3.57, 4.87):
            cyl((tx, DECK + 0.52, cz_), 0.06, 0.16, wood('#8a5a3c'), sides=7)            # jugs
    for bench_x in (2.65, 3.55, 4.75, 5.65):
        bx((bench_x, DECK + 0.27, 4.225), (0.24, 0.06, 2.45), pm(BENCH_C))
        for dz in (-1.1, 0, 1.1):
            bx((bench_x, DECK + 0.13, 4.225 + dz), (0.2, 0.26, 0.08), trim)
    kit.out_of()
    # lit windows as their own mesh
    kit.into(wins)
    for cxp in (3.1, 4.9):
        bx((cxp, DECK + 0.9, z0 + 0.15), (0.3, 0.44, 0.02), WIN)
    for cz_ in (2.4, 3.6, 4.8):
        bx((x0 + 0.15, DECK + 0.9, cz_), (0.02, 0.44, 0.3), WIN)
    kit.out_of()
    # tongues along the hall's ridge and over its roof
    kit.into(flames)
    rnd = lp.seeded(5)
    ridge = DECK + HALL_WALL_H + 1.0
    for k in range(7):
        fx_ = x0 + 0.5 + (x1 - x0 - 1.0) * k / 6
        fz_ = (z0 + z1) / 2 + rnd.uniform(-0.45, 0.45)
        fy = ridge - 0.25 - 0.1 * abs(fz_ - (z0 + z1) / 2)
        add(lp.cone(P(fx_, fy, fz_), P(fx_ + rnd.uniform(-0.05, 0.05), fy + 0.8 + 0.25 * (k % 2), fz_), 0.3, sides=4), FLAME)
    kit.out_of()
    part = painted_part('burn-hall', body)
    win = lp.finish('windows-hall', wins)
    flame = lp.finish('flames-hall', flames)
    link(win, part)
    link(flame, part)
    # the roof: a cover, painted, nested under the part so that it burns with the hall
    kit.into(roofs)
    gable_roof(x0, x1, z0, z1, DECK + HALL_WALL_H, ridge, pm(ROOF_C[0]), pm(tuple(c * 0.8 for c in ROOF_C[0])), over=0.28,
               axis='x', gable_mat=wc)
    bx(((x0 + x1) / 2, ridge + 0.1, (z0 + z1) / 2), (x1 - x0 + 0.5, 0.12, 0.2), pm(HALL_TRIM))
    for gx in (x0 + 1.4, x0 + 3.4):                                                   # tie-beams, up under the roof
        bx((gx, DECK + HALL_WALL_H + 0.08, (z0 + z1) / 2), (0.14, 0.14, z1 - z0), pm(HALL_TRIM))
    kit.out_of()
    roof = painted_part('cover-roof', roofs)
    link(roof, part)
    sink = bpy.data.objects.new('sink-hall', None)
    bpy.context.collection.objects.link(sink)
    link(part, sink)
    mark = empty('fx-fire-hall', ((x0 + x1) / 2, ridge, (z0 + z1) / 2))
    link(mark, part)
    lamp = empty('fx-lamp-hall', (4.15, DECK + 1.25, 3.9))
    link(lamp, part)
    return [sink, part, win, flame, roof, mark, lamp]


# --- the rest: hearth, shore, boats, trees ---------------------------------------------------------------

def hearth():
    """The stone hearth and chimney in the hall's north wall: stone stands when the timber is gone. Its
    fire is a part of its own (`burn-hearth`, flames only, its `fx-fire-hearth` marker under it), not a
    plain hearth marker, so that nothing glows in the drowned hall (the staging lights it for the feast)."""
    x, z = HEARTH_AT
    bx((x, DECK + 0.25, z - 0.1), (1.1, 0.5, 0.45), HEARTH_STONE)
    bx((x, DECK + 0.95, z - 0.2), (0.9, 1.0, 0.25), HEARTH_STONE)
    bx((x, DECK + 1.9, z - 0.2), (0.5, 1.0, 0.25), HEARTH_STONE)
    bx((x - 0.4, DECK + 0.6, z - 0.08), (0.14, 0.9, 0.3), HEARTH_DARK)
    bx((x + 0.4, DECK + 0.6, z - 0.08), (0.14, 0.9, 0.3), HEARTH_DARK)
    bx((x, DECK + 0.58, z - 0.02), (0.66, 0.8, 0.08), SOOT)
    bx((x, DECK + 0.1, z + 0.05), (0.6, 0.06, 0.1), SOOT)
    flames = []
    kit.into(flames)
    for k in range(3):
        add(lp.cone(P(x - 0.18 + 0.18 * k, DECK + 0.14, z + 0.0), P(x - 0.2 + 0.2 * k, DECK + 0.4 + 0.08 * (k % 2), z - 0.02), 0.1, sides=4), GLOW_FIRE)
    kit.out_of()
    part = lp.finish('burn-hearth', flames)
    mark = empty('fx-fire-hearth', (x, DECK + 0.45, z + 0.25))
    link(mark, part)
    return [part, mark]


def pool_rails():
    x0, x1, z0, z1 = POOL
    for xp in [x0 + (x1 - x0) * k / 5 for k in range(6)]:
        for zz in (z0 - 0.06, z1 + 0.06):
            if abs(zz - (z1 + 0.06)) < 1e-6 and 1.4 < xp < 2.2:
                continue
            bx((xp, DECK + 0.25, zz), (0.08, 0.5, 0.08), WOOD_DARK)
    bx(((x0 + x1) / 2, DECK + 0.5, z0 - 0.06), (x1 - x0, 0.06, 0.06), WOOD_DARK)


def barrel_up(x, y, z, r=0.14, h=0.34):
    cyl((x, y, z), r, h, BARREL_W, sides=8)
    cyl((x, y + 0.09, z), r * 1.02, 0.03, BARREL_H, sides=8)
    cyl((x, y + h - 0.12, z), r * 1.02, 0.03, BARREL_H, sides=8)


def barrel_lying(x, y, z, rot=0.0, r=0.14, h=0.34):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=r, radius2=r, depth=h)
    from mathutils import Euler, Matrix
    m = Matrix.Translation(P(x, y + r, z)) @ Euler((math.pi / 2, 0, rot)).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    add(bm, BARREL_W)


def boat(cx, cz, heading, length, width, hull, trim=None, keel_y=WATER - 0.05):
    """A small open boat: a bottom, two flared sides and two pointed ends, its keel at `keel_y` (afloat by
    default; drawn up on the shore at the ground's height)."""
    sin, cos = math.sin(heading), math.cos(heading)

    def site(u, v, w):
        return P(cx + u * cos + v * sin, keel_y + w, cz - u * sin + v * cos)

    bm = bmesh.new()
    L, W = length / 2, width / 2
    # stations along the hull: (u, half-width, keel height, gunwale height)
    stations = [(-L, 0.0, 0.14, 0.3), (-L * 0.6, W * 0.7, 0.04, 0.26), (0.0, W, 0.0, 0.24), (L * 0.6, W * 0.7, 0.04, 0.26), (L, 0.0, 0.14, 0.34)]
    rows = [[bm.verts.new(site(u, -w, top)) for _ in [0]] + [bm.verts.new(site(u, -w * 0.8, keel + (top - keel) * 0.3)),
            bm.verts.new(site(u, 0, keel)), bm.verts.new(site(u, w * 0.8, keel + (top - keel) * 0.3)), bm.verts.new(site(u, w, top))]
            for u, w, keel, top in stations]
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(4):
            try:
                bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
            except ValueError:
                pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, hull)
    if trim:
        for s in (-1, 1):
            for k in range(4):
                u0, w0, _, t0 = stations[k]
                u1, w1, _, t1 = stations[k + 1]
                add(lp.cone(site(u0, s * w0, t0 + 0.02), site(u1, s * w1, t1 + 0.02), 0.025, sides=4), trim)
    bx((cx, keel_y + 0.15, cz), (min(width, 0.2), 0.04, width * 0.7), BOAT_IN, rot=-heading)


def raft_and_landing():
    """The raft at the shingle, where the company is let out (ch. 10): logs lashed, the barrels on it, a jetty beside."""
    for k in range(5):
        z = 3.35 + k * 0.2
        add(lp.cone(P(-2.0, WATER + 0.02, z), P(-3.15, WATER + 0.03, z + 0.03), 0.11, sides=6), LOG)
    for k, (x, z) in enumerate(((-2.35, 3.55), (-2.7, 3.45), (-2.5, 3.9), (-2.9, 3.75), (-2.15, 3.75), (-3.0, 4.0))):
        if k % 2:
            barrel_lying(x, WATER + 0.1, z, rot=0.3 * k)
        else:
            barrel_up(x, WATER + 0.1, z)
    # a jetty of planks beside it, walked on: a few steps out from the shingle
    into(walk_parts)
    for k in range(4):
        x0 = -3.55 + 0.5 * k
        bm = bmesh.new()
        vs = [bm.verts.new(P(x, 0.26, z)) for x, z in ((x0, 2.55), (x0, 3.05), (x0 + 0.5, 3.05), (x0 + 0.5, 2.55))]
        bm.faces.new(vs)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            if f.normal.z < 0:
                f.normal_flip()
        add(bm, DECK_A if k % 2 else DECK_B)
    out_of()
    for x in (-3.3, -2.8, -2.3, -1.8):
        for z in (2.55, 3.05):
            add(lp.cone(P(x, -0.9, z), P(x, 0.3, z), 0.06, sides=5), PILE)


def guard_house():
    """A timber guard-house on the shingle at the bridge's shore end, with its door to the bridge."""
    cx, cz, sx, sz, wall = -4.35, -0.95, 1.3, 1.1, 1.25
    y = base_height(cx, cz)
    bx((cx, y + wall / 2, cz), (sx, wall, sz), pm(SHELL_WALL[1]))
    for dx in (-1, 1):
        for dz in (-1, 1):
            bx((cx + dx * (sx / 2), y + wall / 2, cz + dz * (sz / 2)), (0.1, wall + 0.04, 0.1), WOOD_DARK)
    gable_roof(cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2, y + wall, y + wall + 0.65, pm(ROOF_C[1]), pm(tuple(c * 0.8 for c in ROOF_C[1])),
               over=0.16, axis='x', gable_mat=pm(SHELL_WALL[1]))
    bx((cx + sx / 2 + 0.01, y + 0.4, cz + 0.1), (0.04, 0.8, 0.4), pm(DOOR_C))
    bx((cx, y + wall * 0.62, cz + sz / 2 + 0.01), (0.22, 0.26, 0.04), GLOW_WINDOW)
    bx((cx + sx / 2 + 0.1, y + 0.06, cz + 0.1), (0.2, 0.12, 0.5), STONE_DARK)


def lanterns():
    """The lamp posts, their glass and their lights are one part, `sink-lanterns`, so the burnt town's
    lanterns are out (After the Fire keys it under)."""
    posts, glass = [], []
    spots = []
    for x, z in PLACES['lanterns']:
        y = bridge_y(x) if x < BRIDGE[1] else DECK
        kit.into(posts)
        bx((x, y + 0.7, z), (0.07, 1.4, 0.07), WOOD_DARK)
        bx((x, y + 1.45, z), (0.26, 0.04, 0.26), LANTERN)
        kit.out_of()
        kit.into(glass)
        bx((x, y + 1.35, z), (0.18, 0.18, 0.18), GLOW_LAMP)
        kit.out_of()
        spots.append((x, y + 1.35, z))
    part = painted_part('sink-lanterns', posts)
    panes = lp.finish('windows-lanterns', glass)
    link(panes, part)
    marks = [empty(f'fx-lamp-{k}', at) for k, at in enumerate(spots)]
    for m in marks:
        link(m, part)
    return [part, panes, *marks]


# The survivors' camp of ch. 14, on the western bank, clear of the trees and of the ways the figures
# walk: (x, z, ridge direction, canvas). The first stand from the first morning along the bank's back;
# the rest are put up during the march, east of where the hosts turn and march north. None stands so
# near the tile's edge that its lean, as it rises, shows past the cut side (#300).
CAMP = [(-6.36, 1.0, 'z', '#b3a27c'), (-6.36, 3.1, 'z', '#8f7a58'), (-6.36, 5.1, 'z', '#7d8578')]
SHELTERS = [(-4.2, -2.75, 'z', '#b3a27c'), (-4.2, -4.55, 'x', '#8f7a58')]
CAMP_FIRES = [(-4.75, 1.7), (-4.75, 4.1)]
# Boats drawn up on the shingle by the camp: (x, z, heading along the shore).
DRAWN_UP = [(-3.95, 5.75, math.pi / 2 + 0.12), (-3.95, -6.1, math.pi / 2 - 0.2)]
# What the fire left in the water: charred beams adrift near the shore and the burnt piles (x, z, turn)
# and the stumps of house posts that stand up where a quarter went down (x, z, height over the water).
DRIFT = [(-2.5, -2.4, 0.5), (-2.9, -4.2, 2.1), (-1.6, 1.4, 1.2), (-2.6, 5.6, 0.2), (-1.0, -5.6, 2.6),
         (0.4, 0.7, 1.7), (2.2, 6.4, 0.9)]
STUMPS = [(0.25, -5.7, 0.62), (0.45, -4.3, 0.4), (-0.2, -2.55, 0.5), (2.35, -5.9, 0.7), (3.8, -5.75, 0.45),
          (5.5, -5.8, 0.66), (5.2, -4.3, 0.38), (6.25, -0.35, 0.55), (0.35, 3.7, 0.5)]
CHAR_WOOD = lp.material('char_wood', '#2b241f')


def shelter(x, z, axis, canvas):
    """A rough ridge tent of cloth or hide over a pole, its end toward the camera dark and open."""
    y = base_height(x, z)
    w, d = (1.1, 0.85) if axis == 'x' else (0.85, 1.1)
    cloth = lp.material('p_' + canvas, canvas)
    gable_roof(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y, y + 0.62, cloth, cloth, over=0.04, axis=axis, gable_mat=pm(DOOR_C))
    for end in (-1, 1):
        px_, pz = (x + end * (w / 2 + 0.06), z) if axis == 'x' else (x, z + end * (d / 2 + 0.06))
        bx((px_, y + 0.36, pz), (0.06, 0.76, 0.06), WOOD_DARK)


def camp():
    """`sink-camp` (the first tents, the fires' stones and logs, bundles saved from the town), `sink-shelters`
    (put up later) and `burn-camp` (the flames, with their `fx-fire-camp` light). The kit has them built,
    so the two events before the fire key them away (as they do not light the camp's fires)."""
    first, later, flames = [], [], []
    kit.into(first)
    for spot in CAMP:
        shelter(*spot)
    for n, (fx, fz) in enumerate(CAMP_FIRES):
        y = base_height(fx, fz)
        for k in range(6):
            a = k * math.pi / 3
            rock((fx + math.cos(a) * 0.24, y + 0.03, fz + math.sin(a) * 0.24), 0.08, 300 + 10 * n + k, mat=SHINGLE_D, moss=False)
        for a in (0.4, 2.0):
            add(lp.cone(P(fx + math.cos(a) * 0.2, y + 0.05, fz + math.sin(a) * 0.2),
                        P(fx - math.cos(a) * 0.2, y + 0.08, fz - math.sin(a) * 0.2), 0.05, sides=5), LOG)
    for k, (x, z) in enumerate(((-6.3, 2.05), (-6.1, 4.15), (-4.05, 6.35))):
        bx((x, base_height(x, z) + 0.1, z), (0.3, 0.2, 0.22), pm((RED_C, CLOTH_C, BENCH_C)[k]), rot=0.5 * k)
    for x, z, heading in DRAWN_UP:
        boat(x, z, heading, 1.25, 0.5, BOAT_HULL, BOAT_HULL, keel_y=base_height(x, z) - 0.04)
    for k, (x, z, turn) in enumerate(DRIFT):
        dx, dz = math.cos(turn) * 0.32, math.sin(turn) * 0.32
        add(lp.cone(P(x - dx, WATER + 0.02, z - dz), P(x + dx, WATER + 0.05 + 0.03 * (k % 2), z + dz), 0.055, sides=5), CHAR_WOOD)
    for k, (x, z, h) in enumerate(STUMPS):
        lean = (_hash(x, z, 7) - 0.5) * 0.14
        add(lp.cone(P(x, BED, z), P(x + lean, WATER + h, z - lean), 0.09, sides=5), CHAR_WOOD)
    kit.out_of()
    kit.into(later)
    for spot in SHELTERS:
        shelter(*spot)
    kit.out_of()
    kit.into(flames)
    for fx, fz in CAMP_FIRES:
        y = base_height(fx, fz)
        for k in range(3):
            x = fx - 0.09 + 0.09 * k
            add(lp.cone(P(x, y + 0.06, fz), P(x, y + 0.34 + 0.08 * (k % 2), fz), 0.09, sides=4), FLAME)
    kit.out_of()
    fire = lp.finish('burn-camp', flames)
    # one light for both: over the northern fire, the one the people crowd round, not the ground between
    x, z = CAMP_FIRES[0]
    mark = empty('fx-fire-camp', (x, base_height(x, z) + 0.45, z))
    link(mark, fire)
    return [painted_part('sink-camp', first), painted_part('sink-shelters', later), fire, mark]


def shore_things():
    rnd = lp.seeded(13)
    n = 0
    for _ in range(200):
        if n >= 40:
            break
        x, z = rnd.uniform(-HALF + 0.3, -2.6), rnd.uniform(-HALF + 0.3, HALF - 0.3)
        if rnd.random() < 0.3:
            x, z = rnd.uniform(-3.5, 5.0), rnd.uniform(5.0, HALF - 0.3)
        d = land_sd(x, z)
        if not (-1.4 < d < 0.0) or any(math.dist((x, z), p) < 0.35 for p in KEEP):
            continue
        r = rnd.uniform(0.05, 0.16)
        rock((x, base_height(x, z) + r * 0.15, z), r, 100 + n, mat=SHINGLE_C if n % 2 else SHINGLE_D, moss=False)
        n += 1
    for k, (x, z) in enumerate(((-6.4, -5.6), (-5.6, -3.8), (-6.2, -1.2), (-5.9, 6.1), (-6.6, 4.4), (-1.0, 6.2))):
        camp_spots = [c[:2] for c in CAMP + SHELTERS]
        if land_sd(x, z) < -0.8 and not any(math.dist((x, z), p) < 0.9 for p in KEEP + camp_spots):
            tree(x, z, size=1.1 - 0.1 * (k % 3), kind='willow' if k % 2 else 'poplar', seed=k)
    # one left out: from the camera it stood right behind Bard's head by the fire, a spike on their hair (#312)
    tufts(120, 6, lambda x, z: land_sd(x, z) < -1.3 and not any(math.dist((x, z), p) < 0.3 for p in KEEP),
          bare=((-5.65, 1.6),))
    # reeds standing in the shallows along the shore
    for k in range(30):
        x, z = rnd.uniform(-HALF + 0.2, 5.5), rnd.uniform(-HALF + 0.2, HALF - 0.2)
        d = land_sd(x, z)
        if not (0.15 < d < 0.55) or any(math.dist((x, z), p) < 0.5 for p in KEEP) or inside(x, z, (-3.6, -2.0, 2.4, 4.3)):
            continue
        add(lp.cone(P(x, WATER - 0.1, z), P(x + 0.04, WATER + 0.55, z), 0.03, sides=3), LEAF_GOLD if k % 2 else LEAF)


def landing():
    """A few steps of planking out from the town's west end, down to the boats: walked on."""
    x0, x1, z0, z1 = QUAY
    into(walk_parts)
    for k in range(4):
        a, b = z0 + (z1 - z0) * k / 4, z0 + (z1 - z0) * (k + 1) / 4
        bm = bmesh.new()
        vs = [bm.verts.new(P(x, DECK, z)) for x, z in ((x0, a), (x0, b), (x1, b), (x1, a))]
        bm.faces.new(vs)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            if f.normal.z < 0:
                f.normal_flip()
        add(bm, DECK_A if k % 2 else DECK_B)
    out_of()
    for x in (x0 + 0.06, (x0 + x1) / 2):
        for z in (z0 + 0.06, z1 - 0.06):
            add(lp.cone(P(x, base_height(x, z) - 0.05, z), P(x, DECK - 0.01, z), 0.07, sides=6), PILE)


def boats():
    boat(-2.05, -1.3, math.pi / 2, 1.7, 0.62, GILDED, GILDED)             # the Master's gilded boat, at the landing
    boat(6.4, 6.4, 1.9, 1.5, 0.55, BOAT_HULL_B)
    boat(-1.0, -2.4, 0.4, 1.4, 0.55, BOAT_HULL)
    boat(0.6, 3.9, 0.0, 1.3, 0.5, BOAT_HULL)


def stores():
    """What stands loose in the town: the barrels by the pool and at the market, the hoist, the fish rack.
    One painted part, `sink-stores`, which After the Fire keys under: none of it came through the fire."""
    items = []
    kit.into(items)
    for bxp, bzp in ((3.75, -2.6), (3.75, -2.95), (3.75, -3.3), (4.05, -2.8), (4.05, -3.15)):
        barrel_up(bxp, DECK, bzp)
    bx((2.45, DECK + 0.6, -4.12), (0.1, 1.2, 0.1), WOOD_DARK)              # a hoist at the pool's south edge
    bx((2.2, DECK + 1.15, -4.12), (0.6, 0.08, 0.08), WOOD_DARK)
    for z in (-0.95, 1.2):                                     # fish racks, south of the east street
        bx((6.2, DECK + 0.45, z), (0.08, 0.9, 0.08), WOOD_DARK)
    bx((6.2, DECK + 0.85, 0.125), (0.08, 0.08, 2.2), WOOD_DARK)
    for k in range(4):
        bx((6.2, DECK + 0.62, -0.7 + 0.5 * k), (0.04, 0.4, 0.08), STEEL)
    for x, z in ((4.55, 0.85), (4.8, 0.9), (4.65, 1.05)):
        barrel_up(x, DECK, z)
    kit.out_of()
    return painted_part('sink-stores', items)


# --- the water: `walk`, one sheet --------------------------------------------------------------------------

def water():
    """A flat sheet at the level a barrel floats at, over the cells that have lake in them; the town and the shore stand over it."""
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
            add(bm, WATER_MAT)
    out_of()


WATER_MAT = lp.material('lake_water', '#4e8fb4', roughness=0.15, metallic=0.1)


def check_plan():
    rects = house_rects()
    for x, z in KEEP:
        if any(inside(x, z, r, 0.2) for r in rects):
            print(f'warning: a figure is staged at ({x}, {z}), inside a house')
        if inside(x, z, POOL, 0.0):
            print(f'warning: a figure is staged at ({x}, {z}), over the market pool')


def steam():
    """Where the dragon goes into the market pool (#299): a part with nothing in it but the two places
    steam leaps from, so only the staging that keys `burn-steam` has any."""
    part = empty('burn-steam', (STEAM_AT[0][0], 0.05, STEAM_AT[0][1]))
    bpy.context.view_layer.update()
    marks = []
    for name, (x, z) in zip('ab', STEAM_AT):
        mark = empty(f'fx-smoke-steam-{name}', (x, 0.05, z))
        link(mark, part)
        marks.append(mark)
    return [part, *marks]


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'lake-town.glb'
    out.parent.mkdir(parents=True, exist_ok=True)
    check_plan()

    objs = [terrain(ground_colour), plinth()]
    piles_and_decks()
    planks = bridge()
    hearth_fire = hearth()
    pool_rails()
    raft_and_landing()
    guard_house()
    shore_things()
    landing()
    boats()
    loose = stores()
    water()
    lamps = lanterns()

    parts = []
    centroids = {}
    seed = 10
    for name, houses in QUARTERS.items():
        objs_q, c = quarter(name, houses, seed)
        parts += objs_q
        centroids[name] = c
        seed += 7
    parts += hall()
    parts += hearth_fire
    parts += camp()
    # the one smoke marker: on the largest quarter
    smoke = empty('fx-smoke-town', (centroids['n'][0], centroids['n'][2] + 0.0, centroids['n'][1]))
    smoke.location = P(centroids['n'][0], centroids['n'][1] + 0.4, centroids['n'][2])
    n_part = next(o for o in parts if o.name == 'burn-n')
    link(smoke, n_part)
    parts.append(smoke)
    parts += steam()

    decor = lp.finish('lake-town', kit.parts)
    objs += [walk_object(), decor, planks, loose]
    tris = triangles([o for o in objs] + [o for o in parts if o.type == 'MESH'])
    print(f'lake-town: {tris} triangles, {len(kit.parts)} parts')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    export(out, objs + parts + lamps)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
