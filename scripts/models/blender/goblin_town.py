"""Goblin-town: the cave on the High Pass and the Great Goblin's hall, a whole diorama tile (#270).

    blender --background --python scripts/models/blender/goblin_town.py -- [--out out/models/goblin-town.glb] [--blend <path>]

Writes the raw export (default `out/models/goblin-town.glb`); `npm run model:pack` compresses it
into `assets/kits/goblin-town/goblin-town.glb`, which `captured-in-goblin-town` names as its `set:`.

Our own design, from The Hobbit, chapter 4, and the scene brief at the top of that event's
`staging.yaml`. The tile is a cut-away of the mountain: solid rock with three hollows in it.

  * The cave on the pass, at the south-east (the camera's corner), where the company shelters.
    It is dry, empty and closed all round but its mouth (it opens to the storm over a low lip at the
    corner) and one narrow gap in its back wall: the crack the goblins come through, filled by
    `sink-crack`, a plug of rock a staging takes out and puts back. The gap is the only way on.
  * The way down: the gap opens onto a wide gallery running north-west, the floor falling as it
    goes, and a second, narrower tunnel round the north of the rock from the east edge (Gandalf's
    way), which does not meet the cave.
  * The Great Goblin's cavern at the north-west, the lowest ground in the tile, with three fires
    in stone bowls, the flat stone he sits on, tunnel mouths in its walls and the rubbish of a
    town of goblins.

The rock is part of `terrain` (one height per x, z: the hollows are the floor, the rock is where
the height climbs), so nobody can stand in it by accident. Over each hollow lies a lid of rock,
`cover-cavern` and `cover-cave`, which the staging lifts away like the lid of a doll's house: the
walls at the back stay, the front is low, and the camera looks in from the south-east.

Underground, the light is the preset's and the fires': each fire's flame is a `burn-fire-<k>`
part with an `fx-fire-<k>` marker under it, so the staging lights it (amount 1) and puts it out
(0) and the one fire light follows; there is no plain hearth marker. `fx-lamp-*` are torches on
the gallery walls.

Everything shared with the other tiles is in `kit.py`.
"""

import math
import re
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
STAGING = ROOT / 'content' / 'events' / 'third-age' / '2941-07-1-captured-in-goblin-town' / 'staging.yaml'

# The rock and what is in it. The flat colours of everything here become one draw call (the site
# joins a node's colours as it loads), so the palette can be as rich as it likes.
GRANITE = lp.material('granite', '#8a8379', roughness=1.0)
GRANITE_DARK = lp.material('granite_dark', '#625c54', roughness=1.0)
GRANITE_WARM = lp.material('granite_warm', '#7d6c5c', roughness=1.0)
OPENING = lp.material('opening', '#171210')                # a tunnel mouth: black
BONE = lp.material('bone', '#d9ceb2')
SKULL = lp.material('skull', '#c9bd9f')
TIMBER = lp.material('timber', '#5e4a38')
TIMBER_DARK = lp.material('timber_dark', '#3f3126')
ROPE = lp.material('rope', '#9a8458')
CLOTH_RED = lp.material('cloth_red', '#7a2f26')
RUST = lp.material('rust', '#7a4a32', roughness=0.5, metallic=0.5)
SPEAR_STEEL = lp.material('spear_steel', '#6b6e72', roughness=0.4, metallic=0.5)
PUDDLE = lp.material('puddle', '#4a5a62', roughness=0.12, metallic=0.2)
PINE = lp.material('pine', '#2f4a36')
EMBER = lp.material('ember', '#b8441f')

# --- the plan ---------------------------------------------------------------------------------

DAIS = (-5.6, -5.6)       # the Great Goblin's place: ground raised a hand under him
SEAT = (-6.1, -6.1)      # his flat stone seat, behind it (a staging that sits him takes `y` from SEAT_TOP)
FIRES = [(-6.15, -2.3), (-2.4, -6.3), (-0.2, -5.7)]    # stone bowls: clear of everywhere anybody stands
FLOOR_LOW, FLOOR_HIGH = 0.0, 0.95        # the cavern's floor and the cave's
CEIL = 2.3                               # a lid's top above the floor under it
SEAT_TOP = 0.46

# The hollows, as (kind, ...) in the site's x, z. A point's `sd` is its signed distance to the
# nearest of them: negative inside, positive in the rock.
CAVERN = ('ellipse', -3.5, -3.9, 3.3, 3.2)
GALLERY = ('band', [(-2.6, -2.8), (-1.4, -1.4)], 2.8)       # the way down ends short of the cave
CAVE = ('ellipse', 4.2, 3.1, 2.8, 2.7)                      # closed all round but the mouth and one gap
MOUTH = ('band', [(5.0, 4.0), (7.8, 6.8)], 2.6)
PASS = ('band', [(-0.6, -0.6), (1.0, 0.7), (2.4, 1.6)], 0.8)  # the gap in the cave's back wall: the crack
NORTH_UP = ('band', [(7.6, -1.2), (6.3, -1.9), (6.0, -4.8)], 1.05)
NORTH_END = ('ellipse', 5.7, -4.9, 1.5, 1.4)
NORTH_WEST = ('band', [(5.5, -4.5), (2.5, -4.15), (0.0, -3.9), (-1.8, -3.7)], 1.05)
HOLLOWS = [CAVERN, GALLERY, CAVE, MOUTH, PASS, NORTH_UP, NORTH_END, NORTH_WEST]


def _sd(shape, x, z):
    if shape[0] == 'ellipse':
        _, cx, cz, rx, rz = shape
        return (math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * min(rx, rz)
    _, pts, hw = shape
    return polyline_dist(pts, x, z)[0] - hw


def sd(x, z):
    return min(_sd(s, x, z) for s in HOLLOWS)


def floor(x, z):
    """How high the floor stands where there is one: the cavern is the bottom of the way down."""
    u = (x + z) / 2
    f = FLOOR_LOW + (FLOOR_HIGH - FLOOR_LOW) * smooth(-2.0, 1.8, u)
    f -= 0.45 * smooth(6.0, 8.2, u)                                    # the lip outside the mouth falls away
    f += 0.32 * (1 - smooth(0.55, 1.15, math.dist((x, z), DAIS)))      # the Great Goblin's dais
    return f + (noise(x * 0.9, z * 0.9, 5) - 0.5) * 0.07


def rise(x, z):
    """How high the rock stands over the floor: a curb at the camera's corner, a wall at the back."""
    u = (x + z) / 2
    crag = 0.75 + 0.5 * noise(x * 0.55, z * 0.55, 11) + 0.3 * (noise(x * 1.5, z * 1.5, 13) - 0.5)
    return (0.45 + 2.35 * smooth(6.0, -4.0, u)) * crag


def base_height(x, z):
    """The ground, rock included: the hollows are the walkable floor."""
    s = sd(x, z)
    return floor(x, z) + rise(x, z) * smooth(0.0, 0.85, s)


def lid_height(x, z):
    """The top of a lid: flat-ish rock over the hollow, hugging the rock where that is higher."""
    flat = floor(x, z) + CEIL + (noise(x * 0.8, z * 0.8, 23) - 0.5) * 0.35
    return max(flat, base_height(x, z) + 0.05)


kit.ground = kit.top = base_height
kit.DEPTH = 1.9


def staged_points():
    """Every place the staging puts a figure: nothing is built on them."""
    text = STAGING.read_text() if STAGING.exists() else ''
    return [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', text)]


KEEP = staged_points()


def clear(x, z, r=0.8):
    return all(math.dist((x, z), p) > r for p in KEEP)


def in_cave_side(x, z):
    """On the cave's side of the plug, or in the gap itself: kept bare, a dry empty cave."""
    return x + z > 0.9 and _sd(CAVERN, x, z) > 0.5 and _sd(GALLERY, x, z) > -0.2 or min(_sd(CAVE, x, z), _sd(MOUTH, x, z), _sd(PASS, x, z)) < 0.6


def on_floor(x, z, margin=0.5):
    return sd(x, z) < -margin


# --- the ground, painted face by face ---------------------------------------------------------

DUST = hexc('#9a9184')           # the cave: dry pale dust
DUST_DARK = hexc('#7d7467')
CAVERN_C = hexc('#5f5248')       # the cavern: trodden dark earth
CAVERN_C2 = hexc('#6f5e50')
ROCK_A = hexc('#a39b8f')
ROCK_B = hexc('#7c756b')
ROCK_C = hexc('#917d69')
RED_GLOW = hexc('#8f4a30')
WET = hexc('#6c6a66')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.07
    s = sd(x, z)
    n = noise(x * 0.8, z * 0.8, 17)
    if s > 0.25:                                   # rock: banded, darker towards the back
        c = mix(ROCK_A, ROCK_B, smooth(0.3, 0.75, n))
        c = mix(c, ROCK_C, 0.5 * noise(x * 1.7, z * 1.7, 19))
        return clamp_colour(c, j)
    u = (x + z) / 2
    f = smooth(-2.0, 1.8, u)                       # 0 in the cavern, 1 in the cave
    c = mix(mix(CAVERN_C, CAVERN_C2, n), mix(DUST, DUST_DARK, n), f)
    for fx, fz in FIRES:                           # the red of the fires on the floor round them
        c = mix(c, RED_GLOW, 0.32 * (1 - smooth(0.6, 3.0, math.dist((x, z), (fx, fz)))))
    c = mix(c, WET, 0.45 * smooth(5.2, 7.0, u))    # the lip is rained on
    c = mix(c, ROCK_A, smooth(-0.35, 0.25, s))     # the foot of the walls
    return clamp_colour(c, j)


def rock_strata(y, surface, seed, x=0.0):
    """The cut face of the mountain: bands of grey and warm rock, never earth."""
    j = (_hash(x * 7.3 + y * 3.1, y * 5.7, seed) - 0.5) * 0.1
    n = noise(x * 0.9, y * 3.0, seed + 2)
    c = mix(mix(ROCK_A, ROCK_C, n), ROCK_B, smooth(0.2, 1.4, surface - y) * 0.7)
    if noise(x * 0.5, y * 6.0, seed + 4) > 0.72:
        c = mix(c, ROCK_B, 0.6)
    return clamp_colour(c, j)


kit.strata = rock_strata


# --- the lids -------------------------------------------------------------------------------

SNOW_C = hexc('#d4d8da')
LID_A = hexc('#a69f93')
LID_B = hexc('#867f75')


def lid_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.08
    c = mix(LID_A, LID_B, smooth(0.3, 0.75, noise(x * 0.9, z * 0.9, 31)))
    if noise(x * 0.6, z * 0.6, 37) > 0.62 and (x + z) > -6:           # a dusting of snow, high on the pass
        c = mix(c, SNOW_C, 0.7)
    return clamp_colour(c, j)


def lid(name, member):
    """A slab of rock over the cells where `member(x, z)` holds, with its cut sides down to the rock."""
    p = Painted(tuned=True)
    n = round(2 * HALF / STEP)
    xs = [-HALF + 2 * HALF * i / n for i in range(n + 1)]
    zs = [-HALF + 2 * HALF * j / n for j in range(n + 1)]
    H = [[lid_height(x, z) for z in zs] for x in xs]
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
            # the sides: down to the rock under the edge, wherever the next cell is not part of the lid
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


def in_cavern(x, z):
    return _sd(CAVERN, x, z) < 0.9


def in_cave(x, z):
    return not in_cavern(x, z) and min(_sd(s, x, z) for s in HOLLOWS if s is not CAVERN) < 0.9


# --- the cave on the pass -----------------------------------------------------------------------

CRACK = (1.0, 0.7)        # in the gap in the cave's back wall: the plug the goblins come through
crack_parts = []


def crack():
    """The gap in the cave's back wall, shut by a plug of rock a staging can take out and put back.
    The cave's own wall faces the camera; the plug fills the gap across it, a dark seam down its face."""
    x, z = CRACK
    y = base_height(x, z)
    ang = math.atan2(1.6 - -0.6, 2.4 - -0.6)                 # the gap runs this way, to the cave
    across = -(ang + math.pi / 2)
    into(crack_parts)
    bx((x, y + 0.95, z), (2.0, 1.9, 0.55), GRANITE_WARM, taper=0.85, rot=across)
    for k in range(5):                                       # ragged top and face blocks
        off = (k - 2) * 0.38
        ox, oz = math.cos(ang + math.pi / 2) * off, math.sin(ang + math.pi / 2) * off
        bx((x + ox, y + 1.7 + 0.12 * (k % 2), z + oz), (0.5, 0.45, 0.6), GRANITE_DARK if k % 2 else GRANITE,
           rot=across + 0.2 * (k - 2))
    # the seam: a thin dark line down the cave-side face, which is what the eye reads as a crack
    fx_, fz_ = x + math.cos(ang) * 0.3, z + math.sin(ang) * 0.3
    bx((fx_, y + 0.9, fz_), (0.1, 1.7, 0.05), OPENING, rot=across)
    bx((fx_ + math.cos(ang + math.pi / 2) * 0.12, y + 1.4, fz_ + math.sin(ang + math.pi / 2) * 0.12),
       (0.08, 0.7, 0.05), OPENING, rot=across + 0.4)
    out_of()


def cave_things():
    """Fallen rock, dust and the wet at the mouth."""
    rnd = lp.seeded(61)
    placed_rocks = 0
    for k in range(34):
        x, z = rnd.uniform(1.6, 7.0), rnd.uniform(0.6, 7.0)
        if sd(x, z) > -0.45 or not clear(x, z, 0.7) or math.dist((x, z), CRACK) < 1.6 or placed_rocks >= 9:
            continue
        r = rnd.uniform(0.07, 0.17)
        rock((x, base_height(x, z) + r * 0.2, z), r, 200 + k, mat=GRANITE_DARK if k % 2 else GRANITE, moss=False)
        placed_rocks += 1
    for k, (x, z, rx, rz) in enumerate(((6.6, 6.2, 0.5, 0.28), (7.1, 6.8, 0.4, 0.22))):   # wet only outside, on the lip
        y = base_height(x, z)
        bl((x, y - 0.012, z), (rx, 0.03, rz), PUDDLE, subdiv=1)
    # the jambs of the mouth, boulders each side of it
    for k, (x, z, r) in enumerate(((7.0, 3.0, 0.5), (7.1, 4.0, 0.38), (3.4, 6.9, 0.5), (4.2, 7.0, 0.38))):
        rock((x, base_height(x, z) + r * 0.3, z), r, 300 + k, mat=GRANITE_DARK, moss=False)
    # a pine bent by the storm, on the south rim of the lip (clear of the way in from the corner)
    px, pz = 5.3, 6.8
    py = base_height(px, pz)
    add(lp.cone(P(px, py - 0.05, pz), P(px - 0.35, py + 1.3, pz - 0.2), 0.1, sides=5), TIMBER_DARK)
    for k in range(4):
        bl((px - 0.38 - 0.1 * k, py + 0.7 + 0.28 * k, pz - 0.2 - 0.05 * k), (0.42 - 0.07 * k, 0.12, 0.34 - 0.05 * k), PINE)


# --- the way down and the cavern --------------------------------------------------------------


def wall_point(cx, cz, angle, start=0.5):
    """Where a ray from (cx, cz) first meets the rock, and the wall's outward direction there."""
    d = start
    while sd(cx + math.cos(angle) * d, cz + math.sin(angle) * d) < -0.05 and d < 12:
        d += 0.05
    return cx + math.cos(angle) * d, cz + math.sin(angle) * d


def tunnel_mouths():
    """Black arched openings in the cavern's walls, and the cavern's second tier of them."""
    for k, deg in enumerate((200, 235, 262, 300, 335, 160)):
        a = math.radians(deg)
        x, z = wall_point(-3.5, -3.9, a)
        if abs(x) > HALF - 0.4 or abs(z) > HALF - 0.4:
            continue
        y = base_height(x, z) - rise(x, z) * 0.82
        face = math.atan2(-(math.sin(a)), -(math.cos(a)))
        # the opening: a dark box set into the face, with a stone lintel
        bx((x, y + 0.5, z), (1.0, 1.0, 0.5), OPENING, taper=0.8, rot=-face + math.pi / 2)
        bx((x - math.cos(a) * 0.1, y + 1.06, z - math.sin(a) * 0.1), (1.3, 0.2, 0.55), GRANITE_DARK,
           rot=-face + math.pi / 2)


def fires():
    """Three fires in stone bowls. The bowls and embers are built; each flame is a `burn-fire-<k>` part
    of its own with an `fx-fire-<k>` marker under it, so the staging puts the fire out (and its light)
    by taking the part's amount down. Returns the parts and the markers' places."""
    flames, marks = [], []
    for n, (x, z) in enumerate(FIRES):
        y = base_height(x, z)
        cyl((x, y, z), 0.46, 0.5, GRANITE_DARK, sides=8)
        bl((x, y + 0.5, z), (0.44, 0.07, 0.44), EMBER, subdiv=0)
        for k in range(3):                                   # the cairn the bowl stands on
            a = 2.1 * k
            rock((x + math.cos(a) * 0.55, y + 0.1, z + math.sin(a) * 0.55), 0.2, 400 + k, mat=GRANITE, moss=False)
        bucket = []
        into(bucket)
        for k in range(6):
            a = 6.283 * k / 6 + 0.3
            add(lp.cone(P(x + math.cos(a) * 0.2, y + 0.5, z + math.sin(a) * 0.2),
                        P(x + math.cos(a) * 0.06, y + 1.0 + 0.2 * (k % 3), z + math.sin(a) * 0.06), 0.15, sides=4),
                GLOW_FIRE)
        add(lp.cone(P(x, y + 0.5, z), P(x, y + 1.35, z), 0.13, sides=5), GLOW_FIRE)
        out_of()
        flames.append((f'burn-fire-{"abc"[n]}', bucket))
        marks.append((f'fx-fire-{"abc"[n]}', (x, y + 1.0, z)))
    return flames, marks


def seat_and_dais():
    """The flat stone the Great Goblin sits on, with its back of rough rock, and the steps up to it."""
    x, z = SEAT
    y = base_height(x, z)
    rot = -math.pi / 4           # the stone's long side across the diagonal, facing the cavern
    bx((x, y + SEAT_TOP / 2, z), (1.35, SEAT_TOP, 0.95), GRANITE, rot=rot)                 # the flat stone
    bx((x - 0.25, y + 0.9, z - 0.25), (1.2, 1.8, 0.4), GRANITE_DARK, rot=rot, taper=0.8)   # its back
    for side in (-1, 1):                                                                     # a tusk-like post each side
        px, pz = x + side * 0.5 - 0.2, z - side * 0.5 - 0.2
        add(lp.cone(P(px, y + 0.1, pz), P(px - 0.05, y + 1.55, pz - 0.05), 0.09, sides=5), BONE)
    for k, (dx, dz) in enumerate(((0.9, 0.9), (1.2, 0.5), (0.5, 1.2))):                      # skulls at its foot
        bl((x + dx, base_height(x + dx, z + dz) + 0.1, z + dz), (0.09, 0.1, 0.09), SKULL, subdiv=0)


def stalagmites():
    rnd = lp.seeded(71)
    placed = 0
    for _ in range(300):
        if placed >= 16:
            break
        x, z = rnd.uniform(-HALF + 0.5, HALF - 0.5), rnd.uniform(-HALF + 0.5, HALF - 0.5)
        if not (-0.9 < sd(x, z) < -0.2) or not clear(x, z, 0.9):
            continue
        if any(math.dist((x, z), f) < 1.0 for f in FIRES) or in_cave_side(x, z):
            continue
        h = rnd.uniform(0.25, 0.7)
        y = base_height(x, z)
        add(lp.cone(P(x, y - 0.03, z), P(x + rnd.uniform(-0.04, 0.04), y + h, z), rnd.uniform(0.08, 0.15), sides=5),
            GRANITE if placed % 2 else GRANITE_DARK)
        placed += 1


def rubbish():
    """Bones, spear racks, barrels and crates: a town of goblins keeps its things where it drops them."""
    rnd = lp.seeded(81)
    bones = 0
    for _ in range(400):
        if bones >= 14:
            break
        x, z = rnd.uniform(-HALF + 0.5, 3.0), rnd.uniform(-HALF + 0.5, 1.0)
        if not on_floor(x, z, 0.35) or not clear(x, z, 0.7) or any(math.dist((x, z), f) < 1.0 for f in FIRES) or in_cave_side(x, z):
            continue
        y = base_height(x, z)
        a = rnd.uniform(0, 3.14)
        bx((x, y + 0.03, z), (rnd.uniform(0.2, 0.3), 0.04, 0.05), BONE, rot=a)
        if bones % 4 == 0:
            bl((x + 0.12, y + 0.06, z + 0.05), (0.07, 0.07, 0.07), SKULL, subdiv=0)
        bones += 1
    # barrels and crates stacked against the north-west wall
    for k, (x, z) in enumerate(((-6.3, -3.9), (-6.2, -4.7), (-5.9, -3.2), (-4.2, -6.4), (-3.5, -6.5))):
        if sd(x, z) > -0.3 or not clear(x, z, 0.6) or any(math.dist((x, z), f) < 0.9 for f in FIRES):
            continue
        y = base_height(x, z)
        if k % 2:
            cyl((x, y, z), 0.26, 0.55, TIMBER, sides=9)
            cyl((x, y + 0.12, z), 0.275, 0.04, RUST, sides=9)
            cyl((x, y + 0.4, z), 0.275, 0.04, RUST, sides=9)
        else:
            bx((x, y + 0.2, z), (0.5, 0.4, 0.5), TIMBER_DARK, rot=0.4 * k)
            bx((x + 0.04, y + 0.45, z), (0.4, 0.1, 0.4), TIMBER, rot=0.4 * k + 0.3)
    # a rack of spears at the foot of the north wall
    for rx, rz in ((-1.2, -6.2), (-5.9, -1.4)):
        if not on_floor(rx, rz, 0.3) or not clear(rx, rz, 0.8):
            continue
        y = base_height(rx, rz)
        for side in (-0.5, 0.5):
            cyl((rx + side, y, rz), 0.04, 0.9, TIMBER_DARK, sides=5)
        bx((rx, y + 0.5, rz), (1.2, 0.05, 0.05), TIMBER_DARK)
        for k in range(5):
            sx = rx - 0.4 + 0.2 * k
            add(lp.cone(P(sx, y + 0.1, rz), P(sx + 0.06, y + 1.4, rz + 0.06), 0.022, sides=4), TIMBER)
            add(lp.cone(P(sx + 0.058, y + 1.32, rz + 0.058), P(sx + 0.065, y + 1.55, rz + 0.065), 0.04, sides=4),
                SPEAR_STEEL)
    # banners of red cloth hung on the walls
    for deg in (215, 250, 285):
        a = math.radians(deg)
        x, z = wall_point(-3.5, -3.9, a)
        if abs(x) > HALF - 0.5 or abs(z) > HALF - 0.5:
            continue
        y = base_height(x, z) - rise(x, z) * 0.45
        bx((x - math.cos(a) * 0.12, y, z - math.sin(a) * 0.12), (0.5, 0.9, 0.05), CLOTH_RED,
           rot=-math.atan2(math.sin(a), math.cos(a)) + math.pi / 2)


def torches():
    """Torches on the gallery's walls: a post, a wrapped head, a flame the site lights at dusk. Returns light spots."""
    spots = []
    for deg, cx, cz in ((135, -1.6, -1.6), (-45, -1.6, -1.6), (100, -3.5, -3.9), (200, -0.4, -3.9)):
        a = math.radians(deg)
        x, z = wall_point(cx, cz, a)
        x, z = x - math.cos(a) * 0.12, z - math.sin(a) * 0.12
        if not clear(x, z, 0.5):
            continue
        y = base_height(x, z) - rise(x, z) * 0.45 + 0.1
        add(lp.cone(P(x, y, z), P(x - math.cos(a) * 0.1, y + 0.55, z - math.sin(a) * 0.1), 0.035, sides=5), TIMBER_DARK)
        bl((x, y + 0.6, z), (0.07, 0.08, 0.07), TIMBER_DARK, subdiv=0)
        add(lp.cone(P(x, y + 0.6, z), P(x, y + 0.86, z), 0.07, sides=4), GLOW_LAMP)
        spots.append((x, y + 0.75, z))
    return spots


def crest():
    """Boulders and snow on the rock itself, so the walls are a mountainside and not a block."""
    rnd = lp.seeded(91)
    placed = 0
    for _ in range(600):
        if placed >= 44:
            break
        x, z = rnd.uniform(-HALF + 0.3, HALF - 0.3), rnd.uniform(-HALF + 0.3, HALF - 0.3)
        if sd(x, z) < 1.3:
            continue
        y = base_height(x, z)
        r = rnd.uniform(0.18, 0.5)
        rock((x, y + r * 0.25, z), r, 500 + placed, mat=GRANITE_DARK if placed % 3 else GRANITE, moss=False)
        if placed % 4 == 0 and (x + z) > -8:          # snow lies on the high pass
            bl((x, y + r * 0.62, z), (r * 0.7, r * 0.2, r * 0.65), BONE, subdiv=0)
        placed += 1


def trodden_way():
    """The way worn down the gallery to the cavern, what the goblins' feet have beaten: it is walked on."""
    into(walk_parts)
    # Down the middle of the gap in the back wall (`PASS`), not beside it: a strip (its width is a half-width) wider than the gap
    # reached into the rock on either side and stood up to 0.85 above the cave floor in the middle of
    # the way, where a figure would have had to climb it (the review of PR 373, #288).
    way = [(4.2, 3.4), (3.2, 2.3), (2.4, 1.6), (1.0, 0.7), (-0.6, -0.6), (-1.4, -1.5), (-2.6, -2.9), (-4.0, -4.1)]
    strip(resample(way, 0.45), 0.55, TRODDEN, lift=0.02)
    out_of()


TRODDEN = lp.material('trodden', '#6b5d4f')


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'goblin-town.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    for x, z in KEEP:           # the staging is read as it stands: a figure on rock is a mistake in the plan
        if sd(x, z) > -0.35:
            print(f'warning: a figure is staged at ({x}, {z}), {sd(x, z):+.2f} from the open floor')

    objs = [terrain(ground_colour), plinth()]
    crack()
    cave_things()
    tunnel_mouths()
    flames, fire_marks = fires()
    seat_and_dais()
    stalagmites()
    rubbish()
    lamp_spots = torches()
    crest()
    trodden_way()

    decor = lp.finish('goblin-town', kit.parts)
    plug = painted_part('sink-crack', crack_parts)
    cavern_lid = lid('cover-cavern', in_cavern)
    cave_lid = lid('cover-cave', in_cave)
    objs += [walk_object(), decor, plug, cavern_lid, cave_lid]
    tris = triangles(objs)

    burn_objs = [lp.finish(name, bucket) for name, bucket in flames]
    objs += burn_objs
    empties = []
    for o, (name, at) in zip(burn_objs, fire_marks):
        m = empty(name, at)
        m.parent = o                       # a fire marker under a burn part is that part's own fire
        m.matrix_parent_inverse = o.matrix_world.inverted()
        empties.append(m)
    empties += [empty(f'fx-lamp-{k}', at) for k, at in enumerate(lamp_spots)]

    print(f'goblin-town: {tris} triangles, {len(kit.parts)} parts, {len(empties)} markers')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs + empties)
    print(f'wrote {out}')


def painted_part(name, parts):
    """Parts of many colours as one painted mesh: a part the site hides is drawn as exported, so
    each material of it would be a draw call of its own."""
    painted = Painted(tuned=True)
    for part in parts:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return finish_painted(name, painted)


if __name__ == '__main__':
    main()
