"""The treasure hall under the Lonely Mountain: the lower end of the tunnel, the hoard and the stair
toward the Front Gate, a whole diorama tile (#278); with `--tomb`, the deep chamber where Thorin is
laid, a second tile in the same stone (#279, below).

    blender --background --python scripts/models/blender/erebor_hall.py -- [--out out/models/treasure-hall.glb] [--blend <path>]
    blender --background --python scripts/models/blender/erebor_hall.py -- --tomb [--out out/models/thorins-tomb.glb] [--blend <path>]

Writes the raw export (default `out/models/treasure-hall.glb`); `npm run model:pack` compresses it
into `assets/kits/erebor/treasure-hall.glb`, which `bilbo-meets-smaug` and `not-at-home` name as
their `set:`.

Our own design, from The Hobbit, chapters 12 and 13, and the scene briefs at the top of those two
events' `staging.yaml`. The tile is a cut-away of the roots of the Mountain: solid rock with one
great hollow, tall at the back (north and west), low on the camera's side (south and east).

  * The hall: a floor of dark stone, and on it the hoard. A broad flat-topped mound of gold where
    Smaug lies (`NEST`), heaps round it and against the walls, one tall heap near the camera where the
    Arkenstone shines; helms, axes, spears, shields and coats of mail among them and on the walls.
  * The tunnel's lower end at the north-east corner: a widening passage that climbs away, with a
    rough jamb each side where it opens on the hall. Bilbo stands at its foot (`MOUTH`).
  * The stair at the south-west, climbing to an arch at the west edge with daylight in it.
  * The rock is part of `terrain` (one height per x, z), and so are the mound and the heaps, so a
    figure stands on the gold. The stair's steps are `walk`. Over the whole hollow lies one lid,
    `cover-hall`, which the staging lifts.

What the two scenes change, each a part (they start shown, and a `burn-` part unlit):
  `burn-glow` (the red glints in the gold and the fire light of the dragon, `fx-fire-glow`),
  `sink-smoke` (the wisp at the sleeper's nostrils, `fx-smoke-nose`), `burn-torches` (the torches
  on the walls, `fx-fire-torches`), `sink-cup` (the great two-handled cup), `sink-arkenstone`
  (the white stone), `sink-stonelight` (its small lamp, `fx-lamp-stone`, with nothing drawn),
  `sink-mithril` (the mail shirt, not the stake it hangs on), and
  `sink-daylight` (the pale day at the head of the stair).

The tomb (`--tomb`, packed into `assets/kits/erebor/thorins-tomb.glb`, the `set:` of
`thorin-is-laid-to-rest`) is our own design from The Hobbit, chapter 18, and that event's scene brief:
a chamber cut in the same rock, tall at the back and low on the camera's side, with no lid, since the
whole scene is inside it. A chest tomb on a low two-step dais (`TOMB`), its flat top where Thorin lies
and a strip of dark stone along its camera side for the sword; a way in climbing out through an arch in
the north wall; eight-sided pillars against the walls, torches, two iron torch stands toward the back, a few chests of
treasure, and open floor for the mourners. What the scene changes, each a part (they start shown):
`sink-arkenstone` (on his breast), `sink-stonelight` (its small lamp, `fx-lamp-stone`) and
`sink-orcrist` (the sword on the tomb).

Everything shared with the other tiles is in `kit.py`.
"""

import math
import re
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import kit  # noqa: E402
import lowpoly as lp  # noqa: E402
from kit import *  # noqa: E402,F403  (the shared tile pieces: see kit.py)
from kit import _hash  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
EVENTS = ROOT / 'content' / 'events' / 'third-age'
STAGINGS = [EVENTS / '2941-11-1-bilbo-meets-smaug' / 'staging.yaml',
            EVENTS / '2941-11-2-not-at-home' / 'staging.yaml']

# --- the numbers a staging and the tests stand on (tests/treasureHall.test.ts, docs/MODELS.md) -----

NEST = (-1.6, 0.2)                 # where Smaug lies, on the mound's flat top; facing south-east
NEST_Y = 0.45
NEST_FLAT, NEST_EDGE = 2.7, 3.8    # flat within the first radius, down to the floor at the second
NOSE = (-0.6, 1.4, 1.36)           # his nostrils as he sleeps: where the smoke rises
MOUTH = (3.6, -3.6)                # the foot of the tunnel
STONE = (1.0, 3.2)                 # the Arkenstone, on its own heap
STONE_Y = 1.0
CUP = (1.3, -1.7)
MAIL = (-0.55, 2.95)
STAIR_Z = 4.6
STAIR_FOOT, STAIR_STEP, STAIR_RISE, STEPS = -4.4, 0.37, 0.23, 7

# (x, z, height, radius of the flat top, radius at the floor)
HEAPS = [
    (STONE[0], STONE[1], STONE_Y, 0.35, 1.2),
    (-4.9, -4.5, 0.95, 0.3, 1.3),
    (-1.3, -4.9, 0.75, 0.25, 1.15),
    (-5.1, 1.8, 0.8, 0.25, 1.1),
    (1.7, -4.7, 0.45, 0.2, 0.9),
    (3.2, 1.6, 0.4, 0.2, 0.9),
    (2.9, 4.8, 0.5, 0.2, 1.0),
    (-3.2, 2.9, 0.55, 0.3, 1.1),
]

# --- colours -----------------------------------------------------------------------------------

GOLD = lp.material('hoard_gold', '#e3af3a', roughness=0.35, metallic=0.7)
SILVER = lp.material('hoard_silver', '#c3c9cf', roughness=0.35, metallic=0.7)
IRON_OLD = lp.material('old_iron', '#6d6a68', roughness=0.5, metallic=0.5)
RUBY = lp.material('hoard_ruby', '#b3263c', roughness=0.3, metallic=0.2)
EMERALD = lp.material('hoard_emerald', '#1f8a57', roughness=0.3, metallic=0.2)
SAPPHIRE = lp.material('hoard_sapphire', '#2f5ab8', roughness=0.3, metallic=0.2)
GEMS = (RUBY, EMERALD, SAPPHIRE)
ROCK_1 = lp.material('hall_rock', '#77707a', roughness=1.0)
ROCK_2 = lp.material('hall_rock_dark', '#55505a', roughness=1.0)
CARVED = lp.material('hall_carved', '#948a8c', roughness=1.0)
SHAFT = lp.material('spear_shaft', '#6e4c34')
LEATHER = lp.material('shield_leather', '#7a3a30')
DAY = lp.material('daylight', '#e8f0fa', roughness=1.0)
_day = DAY.node_tree.nodes.get('Principled BSDF')
_day.inputs['Emission Color'].default_value = (*lp.srgb('#dfeaf8'), 1.0)
_day.inputs['Emission Strength'].default_value = 0.85
STONE_LIGHT = glow('glow-stone', '#f4f8ff', 2.2)
GLINT = glow('glow-fire-hoard', '#ff5a22', 1.6)
FLAME = glow('glow-fire-torch', '#ff9a3a', 2.2)

# --- the plan -------------------------------------------------------------------------------------

TUNNEL = [(3.0, -3.0), (7.6, -7.6)]
STAIRS = [(-4.5, STAIR_Z), (-7.6, STAIR_Z)]


def _box_sd(x, z, x0, x1, z0, z1):
    cx, cz, hx, hz = (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2
    qx, qz = abs(x - cx) - hx, abs(z - cz) - hz
    return math.hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0)


def sd(x, z):
    """Signed distance to the hollow: negative inside, positive in the rock."""
    hall = max(_box_sd(x, z, -5.8, 4.4, -5.6, 6.2), (x - z - 7.2) / math.sqrt(2))
    tunnel = polyline_dist(TUNNEL, x, z)[0] - 1.55
    stair = polyline_dist(STAIRS, x, z)[0] - 0.95
    return min(hall, tunnel, stair)


def floor(x, z):
    """The bare floor: level in the hall, climbing away up the tunnel."""
    return 0.55 * smooth(4.2, 6.9, (x - z) / 2) + (noise(x * 0.9, z * 0.9, 5) - 0.5) * 0.04


def hoard(x, z):
    """How high the gold stands over the floor: the mound and the heaps."""
    d = math.dist((x, z), NEST)
    h = NEST_Y * (1 - smooth(NEST_FLAT, NEST_EDGE, d))
    for hx, hz, top_, flat, edge in HEAPS:
        dd = math.dist((x, z), (hx, hz))
        if dd >= edge:
            continue
        lumps = 0.0 if dd < flat else (noise(x * 3.1, z * 3.1, 11) - 0.5) * 0.14
        h = max(h, top_ * (1 - smooth(flat, edge, dd)) + lumps * (1 - smooth(flat, edge, dd) * 0.5))
    return h


def rise(x, z):
    """How high the rock stands over the floor: a curb on the camera's side, a cliff at the back."""
    front = max(smooth(-1.2, 1.2, x + z), smooth(5.4, 6.1, z))
    crag = (noise(x * 0.55, z * 0.55, 13) - 0.5) * 0.9 + 0.35 * (noise(x * 1.5, z * 1.5, 17) - 0.5)
    return (0.45 + 0.08 * crag) * front + (3.5 + crag) * (1 - front)


def base_height(x, z):
    """The ground, rock and hoard included: what a figure stands on."""
    s = sd(x, z)
    return floor(x, z) + max(0.0, hoard(x, z)) * (1 - smooth(-0.35, 0.05, s)) + rise(x, z) * smooth(0.0, 0.85, s)


CEIL = 3.9                        # the lid's height over the floor: Smaug rears to 3.3


def lid_height(x, z):
    flat = floor(x, z) + CEIL + (noise(x * 0.8, z * 0.8, 23) - 0.5) * 0.35
    return max(flat, base_height(x, z) + 0.05)


kit.ground = kit.top = base_height
kit.DEPTH = 1.9


def staged_points():
    out = []
    for s in STAGINGS:
        if s.exists():
            out += [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', s.read_text())]
    return out


KEEP = staged_points() + [MOUTH, STONE, CUP, MAIL]


def clear(x, z, r=0.55):
    return all(math.dist((x, z), p) > r for p in KEEP)


# --- the ground, painted face by face ---------------------------------------------------------------

FLAG_A = hexc('#564f5a')
FLAG_B = hexc('#645c66')
GOLD_A = hexc('#d9a42f')
GOLD_B = hexc('#a9761c')
GOLD_C = hexc('#f2c955')
ROCK_A = hexc('#6f6874')
ROCK_B = hexc('#4f4a55')
ROCK_C = hexc('#7d6f68')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.1
    s = sd(x, z)
    n = noise(x * 0.8, z * 0.8, 17)
    if s > 0.3:                                            # rock, banded
        c = mix(ROCK_A, ROCK_B, smooth(0.3, 0.75, n))
        c = mix(c, ROCK_C, 0.45 * noise(x * 1.7, z * 1.7, 19))
        return clamp_colour(c, j * 0.8)
    c = mix(FLAG_A, FLAG_B, n)
    h = hoard(x, z)
    # the gold: the mound and heaps, and coins spilled ragged about their feet
    d_nest = math.dist((x, z), NEST)
    spill = smooth(5.4, 3.2, d_nest) * noise(x * 1.6, z * 1.6, 29)
    k = max(smooth(0.01, 0.1, h), smooth(0.45, 0.62, spill))
    if k > 0:
        gold = mix(GOLD_B, GOLD_A, smooth(0.25, 0.7, noise(x * 2.4, z * 2.4, 31)))
        gold = mix(gold, GOLD_C, smooth(0.62, 0.8, _hash(x * 5.7, z * 4.9, seed)))
        c = mix(c, gold, k)
    c = mix(c, ROCK_A, smooth(-0.35, 0.3, s))             # the foot of the walls
    return clamp_colour(c, j)


def rock_strata(y, surface, seed, x=0.0):
    j = (_hash(x * 7.3 + y * 3.1, y * 5.7, seed) - 0.5) * 0.1
    n = noise(x * 0.9, y * 3.0, seed + 2)
    c = mix(mix(hexc('#8f8a80'), hexc('#857a68'), n), hexc('#6f6a62'), smooth(0.2, 1.4, surface - y) * 0.7)
    if noise(x * 0.5, y * 6.0, seed + 4) > 0.72:
        c = mix(c, hexc('#6f6a62'), 0.6)
    return clamp_colour(c, j)


kit.strata = rock_strata


# --- the lid ----------------------------------------------------------------------------------------

def lid_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.08
    c = mix(hexc('#928d83'), hexc('#757067'), smooth(0.3, 0.75, noise(x * 0.9, z * 0.9, 31)))
    return clamp_colour(c, j)


def lid(name, member):
    """A slab of the Mountain over the cells where `member(x, z)` holds, with its cut sides down to the rock."""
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
            for k, tri in enumerate(((a, c, d), (a, d, b)) if (i + j) % 2 else ((a, c, b), (b, c, d))):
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
                       clamp_colour(hexc('#6f6a62'), (_hash(cx, cz, 5) - 0.5) * 0.1))
    return finish_painted(name, p)


def painted_part(name, parts):
    """Parts of many colours as one painted mesh at their stated colours (`tuned=False`, #410): a part
    the site hides is drawn as exported, so each material of it would be a draw call of its own."""
    painted = Painted(tuned=False)
    for part in parts:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return finish_painted(name, painted)


def bucket_of(build):
    bucket = []
    into(bucket)
    build()
    out_of()
    return bucket


# --- the hoard's things ---------------------------------------------------------------------------

def coin(x, z, r, mat, seed):
    y = kit.ground(x, z)
    cyl((x, y - 0.006, z), r, 0.022 + 0.012 * _hash(x, z, seed), mat, sides=6)


def gem(x, y, z, r, mat):
    bl((x, y, z), (r, r * 0.8, r), mat, subdiv=0)


def goblet(x, y, z, s=1.0, mat=GOLD):
    cyl((x, y, z), 0.07 * s, 0.025 * s, mat, sides=8)
    cyl((x, y + 0.02 * s, z), 0.02 * s, 0.08 * s, mat, sides=6)
    add(lp.cone(P(x, y + 0.2 * s, z), P(x, y + 0.08 * s, z), 0.09 * s, sides=8), mat)


def helm(x, y, z, a, mat=GOLD):
    bl((x, y + 0.08, z), (0.14, 0.12, 0.14), mat, subdiv=1)
    bx((x, y + 0.04, z), (0.3, 0.04, 0.3), IRON_OLD, rot=a)
    add(lp.cone(P(x, y + 0.17, z), P(x, y + 0.3, z), 0.04, sides=4), mat)


def axe(x, y, z, lean, mat=IRON_OLD):
    """An axe stuck head up: a shaft leaning a little and a crescent blade."""
    tip = (x + math.sin(lean) * 0.15, y + 0.75, z)
    add(lp.cone(P(x, y, z), P(*tip), 0.035, sides=5), SHAFT)
    bx((tip[0], tip[1] - 0.04, z), (0.26, 0.2, 0.05), mat, rot=lean)
    bx((tip[0] + 0.08, tip[1] - 0.04, z), (0.1, 0.3, 0.05), mat)


def spear(x, y, z, lean, h=1.6):
    tip = (x + lean, y + h, z + lean * 0.3)
    add(lp.cone(P(x, y, z), P(*tip), 0.028, sides=4), SHAFT)
    add(lp.cone(P(*tip), P(tip[0] + lean * 0.12, tip[1] + 0.22, tip[2]), 0.055, sides=4), SILVER)


def chest(x, z, a, mat=SHAFT):
    y = kit.ground(x, z)
    bx((x, y + 0.17, z), (0.6, 0.3, 0.38), mat, rot=a)
    bx((x, y + 0.34, z), (0.64, 0.06, 0.42), GOLD, rot=a)
    bl((x, y + 0.4, z), (0.24, 0.1, 0.14), GOLD, subdiv=0)


def hoard_scatter():
    """Coins, cups, jewels, helms and weapons heaped about, clear of the places figures stand."""
    rnd = lp.seeded(91)
    for k in range(520):                                    # coins everywhere gold lies
        x, z = rnd.uniform(-6.0, 4.6), rnd.uniform(-5.8, 6.2)
        if sd(x, z) > -0.3 or not clear(x, z, 0.32):
            continue
        near = math.dist((x, z), NEST)
        if hoard(x, z) < 0.03 and (near > 4.8 or rnd.random() < 0.5):
            continue
        coin(x, z, rnd.uniform(0.05, 0.085), GOLD if k % 7 else SILVER, k)
    n = 0
    for k in range(600):                                    # jewels
        x, z = rnd.uniform(-5.8, 4.2), rnd.uniform(-5.6, 6.0)
        if n >= 34:
            break
        if sd(x, z) > -0.4 or hoard(x, z) < 0.08 or not clear(x, z, 0.4) or math.dist((x, z), NEST) < NEST_FLAT:
            continue
        gem(x, base_height(x, z) + 0.035, z, rnd.uniform(0.045, 0.07), GEMS[n % 3])
        n += 1
    placed = 0
    for k in range(600):                                    # great cups and helms on the heaps
        x, z = rnd.uniform(-5.7, 4.0), rnd.uniform(-5.5, 6.0)
        if placed >= 24:
            break
        if sd(x, z) > -0.45 or hoard(x, z) < 0.12 or not clear(x, z, 0.7) or math.dist((x, z), NEST) < NEST_FLAT + 0.3:
            continue
        y = base_height(x, z) - 0.02
        if placed % 3 == 0:
            helm(x, y, z, rnd.uniform(0, 3), mat=GOLD if placed % 2 else SILVER)
        else:
            goblet(x, y, z, rnd.uniform(0.8, 1.3), mat=GOLD if placed % 4 else SILVER)
        placed += 1
    for x, z, lean in ((-4.6, -4.1, 0.25), (-5.3, 1.2, -0.3), (-4.5, 2.3, 0.2), (-0.7, -5.2, -0.2), (-5.4, -3.6, 0.3)):
        axe(x, base_height(x, z) - 0.1, z, lean)
    for x, z, lean in ((-5.5, -4.7, 0.2), (-5.0, -5.1, -0.15), (-5.5, 0.6, 0.12), (-1.9, -5.3, 0.1)):
        spear(x, base_height(x, z) - 0.1, z, lean)
    for x, z, a in ((-3.9, -5.0, 0.2), (-5.2, 2.6, 1.3), (2.6, -4.9, -0.4), (2.6, 4.9, 0.7)):
        if clear(x, z, 0.6):
            chest(x, z, a)


def wall_face(x0, z0, dx, dz):
    """Walk from (x0, z0) towards (dx, dz) until the rock: the wall's face there."""
    x, z = x0, z0
    while sd(x, z) < 0.06:
        x, z = x + dx * 0.05, z + dz * 0.05
    return x, z


def mail_coat(x, y, z, mat, a=0.0):
    """A shirt of mail: a body flaring to the hem, two short sleeves and a collar."""
    bx((x, y, z), (0.34, 0.46, 0.14), mat, taper=0.8, rot=a)
    for s in (-1, 1):
        bx((x + s * 0.23 * math.cos(a), y + 0.12, z - s * 0.23 * math.sin(a)), (0.14, 0.2, 0.12), mat, rot=a)
    bx((x, y + 0.26, z), (0.16, 0.07, 0.15), GOLD, rot=a)


def wall_things():
    """Arms and mail hung on the two back walls, where the camera looks."""
    for k, x in enumerate((-4.4, -2.9, -1.4, 0.1, 1.6)):     # the north wall
        _, z = wall_face(x, -3.0, 0.0, -1.0)
        z += 0.12
        y = 1.55 + 0.35 * (k % 2)
        if k % 3 == 0:
            disc_z(x, y, z, 0.3, GOLD, sides=10)
            disc_z(x, y, z + 0.03, 0.11, RUBY, sides=8)
        elif k % 3 == 1:
            mail_coat(x, y, z + 0.04, SILVER)
        else:
            disc_z(x, y, z, 0.28, LEATHER, sides=8)
            add(lp.cone(P(x - 0.45, y - 0.4, z + 0.05), P(x + 0.45, y + 0.45, z + 0.05), 0.03, sides=4), SHAFT)
            add(lp.cone(P(x + 0.45, y - 0.4, z + 0.06), P(x - 0.45, y + 0.45, z + 0.06), 0.03, sides=4), SHAFT)
            for s in (-1, 1):
                bx((x + s * 0.42, y + 0.4, z + 0.06), (0.2, 0.2, 0.04), SILVER)
    for k, z in enumerate((-3.4, -1.7, 0.1, 1.7)):           # the west wall
        x, _ = wall_face(-3.0, z, -1.0, 0.0)
        x += 0.12
        y = 1.6 + 0.3 * (k % 2)
        if k % 2:
            add(lp.cone(P(x, y - 0.5, z - 0.3), P(x + 0.02, y + 0.55, z + 0.3), 0.03, sides=4), SHAFT)
            bx((x + 0.03, y + 0.5, z + 0.28), (0.05, 0.3, 0.24), IRON_OLD)
        else:
            cyl((x + 0.02, y, z), 0.3, 0.06, GOLD, sides=10, axis='x')
            cyl((x + 0.06, y, z), 0.1, 0.05, EMERALD, sides=8, axis='x')


def jambs():
    """Rough pillars of rock where the tunnel opens on the hall, and crags along the camera's lip."""
    for (x, z, h, r) in ((4.85, -2.7, 0.9, 0.42), (2.55, -5.15, 2.6, 0.5)):
        y = base_height(x, z) - rise(x, z) * smooth(0.0, 0.85, sd(x, z))
        rock((x, y + h * 0.35, z), r, 7, mat=ROCK_1, moss=False, squash=1.0)
        rock((x, y + h * 0.75, z), r * 0.8, 8, mat=ROCK_2, moss=False, squash=1.0)
    rnd = lp.seeded(61)
    n = 0
    for k in range(80):                                      # boulders on the camera's curbs
        x, z = rnd.uniform(-6.6, 6.6), rnd.uniform(-2.0, 6.6)
        if n >= 14 or not (0.55 < sd(x, z) < 1.5) or x + z < 1.0:
            continue
        r = rnd.uniform(0.14, 0.28)
        rock((x, base_height(x, z) + r * 0.15, z), r, 300 + k, mat=ROCK_1 if k % 2 else ROCK_2, moss=False)
        n += 1


def stair():
    """Steps of cut stone climbing west to the arch; walked on."""
    into(walk_parts)
    for k in range(STEPS):
        x1 = STAIR_FOOT - STAIR_STEP * k
        x0 = max(-HALF, x1 - STAIR_STEP)
        h = STAIR_RISE * (k + 1)
        bx(((x0 + x1) / 2, h / 2 - 0.05, STAIR_Z), (x1 - x0, h + 0.1, 1.8), CARVED)
    out_of()


def arch():
    """The stair's arch at the west edge: two jambs and a lintel over the head of the stair."""
    y = STAIR_RISE * STEPS
    for s in (-1, 1):
        bx((-6.8, y + 0.8, STAIR_Z + s * 0.98), (0.34, 1.75, 0.28), CARVED)
    bx((-6.8, y + 1.76, STAIR_Z), (0.34, 0.3, 2.3), CARVED)
    bx((-6.8, y + 1.98, STAIR_Z), (0.3, 0.16, 1.7), ROCK_1)


def daylight():
    y = STAIR_RISE * STEPS
    return lp.finish('sink-daylight', bucket_of(lambda: bx((-6.93, y + 0.8, STAIR_Z), (0.08, 1.6, 1.68), DAY)))


def cup():
    """The great cup Bilbo takes: a two-handled goblet, gold, standing at the hoard's edge."""
    x, z = CUP
    y = base_height(x, z) - 0.02

    def build():
        cyl((x, y, z), 0.12, 0.035, GOLD, sides=10)
        cyl((x, y + 0.03, z), 0.035, 0.12, GOLD, sides=8)
        add(lp.cone(P(x, y + 0.4, z), P(x, y + 0.13, z), 0.17, sides=10), GOLD)
        cyl((x, y + 0.35, z), 0.175, 0.03, SILVER, sides=10)
        for s in (-1, 1):                                    # the handles, one each side
            ring_z(x + s * 0.2, y + 0.29, z, 0.05, 0.09, GOLD, depth=0.035, sides=10)
        for k in range(5):
            a = 1.25 * k
            gem(x + math.cos(a) * 0.14, y + 0.3, z + math.sin(a) * 0.14, 0.025, GEMS[k % 3])

    return painted_part('sink-cup', bucket_of(build))


def arkenstone():
    """The Heart of the Mountain: a faceted white stone that shines of itself. Its small lamp is a part
    of its own, so that the light stays while the stone is in Bilbo's hands (#298)."""
    x, z = STONE
    y = base_height(x, z)

    def build():
        add(lp.blob(P(x, y + 0.11, z), (0.11, 0.11, 0.135), subdiv=1, rotation=Euler((0.3, 0.2, 0.4)).to_matrix()),
            STONE_LIGHT)

    return lp.finish('sink-arkenstone', bucket_of(build))


def mail_stake():
    """The stake by the heap the shirt of mail hangs on: it stays when the shirt is taken (#298)."""
    x, z = MAIL
    y = base_height(x, z) - 0.02
    add(lp.cone(P(x, y, z), P(x, y + 0.55, z), 0.035, sides=5), SHAFT)


def mithril():
    """The shirt of mail on its stake, for Thorin to take."""
    x, z = MAIL
    y = base_height(x, z) - 0.02

    def build():
        mail_coat(x, y + 0.6, z + 0.03, SILVER, a=0.5)

    return painted_part('sink-mithril', bucket_of(build))


def glow_glints():
    """The red glow of the dragon in the gold: little embers of light over the mound, clear of his bulk."""
    rnd = lp.seeded(33)

    def build():
        n = 0
        for k in range(400):
            a, r = rnd.uniform(0, math.tau), rnd.uniform(1.8, 3.6)
            x, z = NEST[0] + math.cos(a) * r, NEST[1] + math.sin(a) * r
            if n >= 46 or sd(x, z) > -0.4:
                continue
            bl((x, base_height(x, z) + 0.02, z), (0.045, 0.025, 0.045), GLINT, subdiv=0)
            n += 1

    return lp.finish('burn-glow', bucket_of(build))


def nose_smoke():
    def build():
        x, y, z = NOSE
        bl((x, y, z), (0.03, 0.02, 0.03), GLINT, subdiv=0)

    return lp.finish('sink-smoke', bucket_of(build))


TORCHES = [(-2.3, 'n'), (0.9, 'n'), (-2.6, 'w'), (1.0, 'w')]


def torches():
    """Torches in brackets on the back walls: the brackets built, the flames a part the staging lights."""
    spots = []
    for v, side in TORCHES:
        if side == 'n':
            wx, wz = wall_face(v, -3.0, 0.0, -1.0)
            x, z = v, wz + 0.3
        else:
            wx, wz = wall_face(-3.0, v, -1.0, 0.0)
            x, z = wx + 0.3, v
        y = 1.6
        # pale enough to be read against the rock: an arm from the wall, a thick shaft, an iron cup
        add(lp.cone(P(wx, y - 0.34, wz), P(x, y - 0.08, z), 0.05, sides=4), IRON_OLD)
        add(lp.cone(P(x, y - 0.46, z), P(x, y + 0.16, z), 0.07, sides=5), SHAFT)
        bl((x, y + 0.18, z), (0.14, 0.08, 0.14), IRON_OLD, subdiv=0)
        spots.append((x, y + 0.24, z))

    def build():
        for x, y, z in spots:
            add(lp.cone(P(x, y, z), P(x, y + 0.36, z), 0.085, sides=5), FLAME)
            add(lp.cone(P(x + 0.04, y, z + 0.03), P(x + 0.06, y + 0.23, z + 0.05), 0.055, sides=4), FLAME)

    return lp.finish('burn-torches', bucket_of(build))


def child(name, at, parent):
    """A marker parented under a part, so that it lives and dies with it."""
    m = empty(name, at)
    m.parent = parent
    m.matrix_parent_inverse = parent.matrix_world.inverted()
    return m


# =================================================================================================
# Thorin's tomb (--tomb, #279)
# =================================================================================================

# --- the numbers a staging and the tests stand on (tests/thorinsTomb.test.ts, docs/MODELS.md) ------

TOMB = (0.0, -1.55)                # the middle of the tomb chest
TOMB_TOP = 0.56                    # its flat top over the chamber floor: where Thorin lies
TOMB_HALF = (0.95, 0.525)          # half the top slab, along x and z
LAID = (0.0, -1.75)                # where the staging lays his middle, head to the west
BREAST = (-0.055, -1.75)            # the Arkenstone, on his breast, on top of his folded hands: clear of his face
BREAST_Y = TOMB_TOP + 0.5          # its middle, resting on his hands as the `lie` clip folds them
SWORD_Z = -1.2                     # Orcrist, on its strip along the camera side of the top
STRIP_TOP = TOMB_TOP + 0.05
DOOR_X, DOOR_Z = 2.6, -5.2         # the arched way in, in the north wall
PASSAGE = [(DOOR_X, -4.6), (DOOR_X, -8.0)]
DAIS = ((3.6, 2.6, 0.1), (2.8, 1.9, 0.2))   # (width, depth, top) of its two steps, round the tomb
PILLARS = [(-4.3, -4.95), (-2.2, -4.95), (-0.1, -4.95), (4.55, -4.95), (-4.95, -3.0), (-4.95, -0.6),
           (-4.95, 1.8)]

TOMB_DARK = lp.material('tomb_dark', '#3a3640', roughness=1.0)
ELF_STEEL = lp.material('elf_steel', '#e8eef6', roughness=0.3, metallic=0.2)
_steel = ELF_STEEL.node_tree.nodes.get('Principled BSDF')     # a little light of its own, to read on the dark stone
_steel.inputs['Emission Color'].default_value = (*lp.srgb('#aebfd4'), 1.0)
_steel.inputs['Emission Strength'].default_value = 0.08
HILT_GOLD = lp.material('hilt_gold', '#d0a640', roughness=0.35, metallic=0.5)
HILT_WRAP = lp.material('hilt_wrap', '#54332a', roughness=0.8)


def tomb_sd(x, z):
    """Signed distance to the chamber and its way in: negative inside, positive in the rock."""
    return min(_box_sd(x, z, -5.2, 5.2, DOOR_Z, 5.4), polyline_dist(PASSAGE, x, z)[0] - 0.75)


def tomb_floor(x, z):
    return (noise(x * 0.9, z * 0.9, 5) - 0.5) * 0.02


def tomb_height(x, z):
    """The ground, rock included: a cliff at the back, a curb on the camera's side."""
    return tomb_floor(x, z) + rise(x, z) * smooth(0.0, 0.85, tomb_sd(x, z))


def tomb_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.08
    s = tomb_sd(x, z)
    n = noise(x * 0.8, z * 0.8, 17)
    if s > 0.3:
        c = mix(ROCK_A, ROCK_B, smooth(0.3, 0.75, n))
        c = mix(c, ROCK_C, 0.45 * noise(x * 1.7, z * 1.7, 19))
        return clamp_colour(c, j)
    # dressed flags, laid square: two facets to a slab
    square = (math.floor(x / 0.7) + math.floor(z / 0.7)) % 2
    c = mix(FLAG_A, FLAG_B, 0.2 + 0.6 * square + 0.2 * n)
    # a paler way from the arch to the dais
    way = polyline_dist([(DOOR_X, DOOR_Z), (DOOR_X, -1.6), (1.8, -1.6)], x, z)[0]
    c = mix(c, hexc('#8a7f80'), smooth(0.62, 0.42, way))
    c = mix(c, ROCK_A, smooth(-0.35, 0.3, s))
    return clamp_colour(c, j)


def dais():
    """Two low steps of cut stone round the tomb: walked on."""
    into(walk_parts)
    for (w, d, h), mat in zip(DAIS, (ROCK_1, CARVED)):
        bx((TOMB[0], (h - 0.04) / 2, -1.6), (w, h + 0.04, d), mat)
    out_of()


def passage_steps():
    """The way in: steps climbing north out of the chamber; walked on."""
    into(walk_parts)
    for k in range(4):
        z1 = DOOR_Z - 0.1 - 0.35 * k
        z0 = -HALF if k == 3 else z1 - 0.35
        h = 0.18 * (k + 1)
        bx((DOOR_X, h / 2 - 0.05, (z0 + z1) / 2), (1.5, h + 0.1, z1 - z0), CARVED)
    out_of()


def door_arch():
    """The arch over the way in: two jambs, a stepped lintel and the rock it holds up."""
    for s in (-1, 1):
        x = DOOR_X + s * 0.92
        bx((x, 1.1, DOOR_Z + 0.02), (0.36, 2.2, 0.42), CARVED)
        bx((x, 0.12, DOOR_Z + 0.04), (0.46, 0.24, 0.52), ROCK_2)
        bx((DOOR_X + s * 0.6, 2.05, DOOR_Z + 0.02), (0.3, 0.2, 0.38), CARVED)
    bx((DOOR_X, 2.32, DOOR_Z + 0.02), (2.3, 0.34, 0.46), CARVED)
    disc_z(DOOR_X, 2.32, DOOR_Z + 0.27, 0.15, HILT_GOLD, sides=4)
    # the rock the arch holds up: boulders running into the cliff either side
    for k, (dx, y, r) in enumerate(((-1.15, 2.55, 0.55), (-0.45, 2.8, 0.55), (0.3, 2.75, 0.6), (1.05, 2.6, 0.55),
                                    (-0.8, 3.15, 0.45), (0.0, 3.2, 0.5), (0.8, 3.1, 0.45))):
        rock((DOOR_X + dx, y, DOOR_Z - 0.45), r, 70 + k, mat=ROCK_2 if k % 3 == 1 else ROCK_1, moss=False, squash=0.85)


def pillars():
    """Eight-sided pillars against the walls, a square foot and head no wider than need be."""
    for x, z in PILLARS:
        bx((x, 0.1, z), (0.62, 0.24, 0.62), ROCK_2)
        cyl((x, 0.2, z), 0.24, 2.55, CARVED, sides=8)
        cyl((x, 0.62, z), 0.265, 0.1, ROCK_1, sides=8)
        cyl((x, 2.3, z), 0.265, 0.1, ROCK_1, sides=8)
        bx((x, 2.85, z), (0.58, 0.22, 0.58), ROCK_2)


def flame(x, y, z, s=1.0):
    add(lp.cone(P(x, y, z), P(x, y + 0.36 * s, z), 0.085 * s, sides=5), FLAME)
    add(lp.cone(P(x + 0.04 * s, y, z + 0.03 * s), P(x + 0.06 * s, y + 0.23 * s, z + 0.05 * s), 0.055 * s, sides=4), FLAME)


def wall_torches():
    """Torches in brackets on the two back walls, between the pillars: the hall's own iron."""
    for x, z, wx, wz in [(v, DOOR_Z + 0.28, v, DOOR_Z) for v in (-3.25, -1.15, 1.0)] + \
                        [(-4.92, v, -5.2, v) for v in (-1.8, 0.6, 3.1)]:
        y = 1.6
        add(lp.cone(P(wx, y - 0.34, wz), P(x, y - 0.08, z), 0.05, sides=4), IRON_OLD)
        add(lp.cone(P(x, y - 0.46, z), P(x, y + 0.16, z), 0.07, sides=5), SHAFT)
        bl((x, y + 0.18, z), (0.14, 0.08, 0.14), IRON_OLD, subdiv=0)
        flame(x, y + 0.24, z)


def torch_stands():
    """Two iron stands toward the back of the chamber, wide of the bier's way, so that no flame
    stands between him and whoever watches him carried (#306)."""
    for x, z, y in ((-3.4, -4.2, 0.0), (3.4, -4.2, 0.0)):
        for k in range(3):
            a = math.tau * k / 3 + 0.5
            add(lp.cone(P(x + math.cos(a) * 0.17, y, z + math.sin(a) * 0.17), P(x, y + 0.45, z), 0.035, sides=4), IRON_OLD)
        cyl((x, y + 0.36, z), 0.035, 0.85, IRON_OLD, sides=6)
        cyl((x, y + 1.18, z), 0.13, 0.09, IRON_OLD, sides=8)
        flame(x, y + 1.26, z, 1.15)


def panel(x, y, z, face):
    """A lozenge of gilt set in a face of the tomb: plain geometry, no device of anybody's."""
    if face == 's':
        disc_z(x, y, z, 0.085, HILT_GOLD, sides=4)
    else:
        cyl((x, y, z), 0.085, 0.03, HILT_GOLD, sides=4, axis='x')


def tomb_chest():
    """The tomb itself: a moulded foot, a carved chest, a flat slab on top, and the dark strip the
    sword lies on along the side the camera sees."""
    x, z = TOMB
    base = DAIS[1][2]
    bx((x, base + 0.03, z), (2.0, 0.06, 1.12), TOMB_DARK)
    bx((x, base + 0.17, z), (1.76, 0.24, 0.9), CARVED)
    bx((x, TOMB_TOP - 0.035, z), (2 * TOMB_HALF[0], 0.07, 2 * TOMB_HALF[1]), CARVED)
    for k in range(-2, 3):
        panel(x + k * 0.36, base + 0.17, z + 0.45, 's')
    for k in (-1, 0, 1):
        bx((x + 0.89, base + 0.17, z + k * 0.3), (0.03, 0.24, 0.07), ROCK_2)
    panel(x + 0.89, base + 0.17, z - 0.15, 'e')
    panel(x + 0.89, base + 0.17, z + 0.15, 'e')
    for dx in (-1, 1):                                       # corner posts
        for dz in (-1, 1):
            bx((x + dx * 0.88, base + 0.17, z + dz * 0.45), (0.1, 0.26, 0.1), ROCK_2)
    bx((x, (TOMB_TOP + STRIP_TOP) / 2 - 0.005, SWORD_Z), (1.62, STRIP_TOP - TOMB_TOP + 0.01, 0.34), TOMB_DARK)


def orcrist():
    """The elven sword, as Thorin has it in his hand at Rivendell (`carried.py`), lying flat on the
    tomb: long and leaf-shaped, hilt to the head end. A little larger than in the hand, to be read."""
    y, z = STRIP_TOP, SWORD_Z

    def build():
        cyl((-0.455, y + 0.028, z), 0.028, 0.17, HILT_WRAP, sides=6, axis='x')
        bx((-0.57, y + 0.031, z), (0.07, 0.06, 0.08), HILT_GOLD)
        bx((-0.34, y + 0.029, z), (0.06, 0.055, 0.3), HILT_GOLD)
        outline = [(-0.31, -0.042), (0.22, -0.075), (0.45, -0.05), (0.59, 0.0), (0.45, 0.05), (0.22, 0.075),
                   (-0.31, 0.042)]
        bm = bmesh.new()
        face = bm.faces.new([bm.verts.new(P(dx, y + 0.002, z + dz)) for dx, dz in outline])
        top = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.translate(bm, vec=(0, 0, 0.03),
                            verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        add(bm, ELF_STEEL)

    return lp.finish('sink-orcrist', bucket_of(build))


def breast_stone():
    """The Arkenstone on his breast, as the hall and the camp have it: faceted, white, shining."""
    def build():
        add(lp.blob(P(BREAST[0], BREAST_Y, BREAST[1]), (0.105, 0.105, 0.115), subdiv=1,
                    rotation=Euler((0.3, 0.2, 0.4)).to_matrix()), STONE_LIGHT)

    return lp.finish('sink-arkenstone', bucket_of(build))


def open_chest(x, z, a):
    """A chest standing open, heaped with gold: Bard's share."""
    y = kit.ground(x, z)
    bx((x, y + 0.16, z), (0.66, 0.3, 0.42), SHAFT, rot=a)
    bx((x, y + 0.3, z), (0.7, 0.05, 0.46), HILT_GOLD, rot=a)
    bl((x, y + 0.33, z), (0.27, 0.13, 0.16), GOLD, subdiv=1)
    bx((x - math.sin(a) * 0.3, y + 0.48, z - math.cos(a) * 0.3), (0.66, 0.34, 0.07), SHAFT, rot=a)
    for k, (dx, dz) in enumerate(((-0.14, 0.02), (0.1, -0.05), (0.17, 0.07))):
        gem(x + dx, y + 0.45, z + dz, 0.05, GEMS[k])


def tomb_treasure():
    open_chest(4.45, -0.7, -0.35)
    chest(4.55, -1.9, 0.3)
    chest(-4.5, 4.1, 1.2)
    rnd = lp.seeded(47)
    for (cx, cz, r, n) in ((4.45, -1.3, 0.75, 40), (4.3, -3.6, 0.7, 34), (-4.4, 3.5, 0.55, 18)):
        for k in range(n):
            a, d = rnd.uniform(0, math.tau), rnd.uniform(0, r) ** 1.0
            x, z = cx + math.cos(a) * d, cz + math.sin(a) * d
            if tomb_sd(x, z) > -0.2:
                continue
            coin(x, z, rnd.uniform(0.05, 0.08), GOLD if k % 6 else SILVER, k)
    for k, (x, z) in enumerate(((4.3, -3.7), (4.65, -3.3), (4.05, -3.5))):
        goblet(x, kit.ground(x, z) - 0.02, z, 1.2 - 0.15 * k, mat=GOLD if k != 1 else SILVER)
    helm(4.6, kit.ground(4.6, -3.95) - 0.02, -3.95, 0.4, mat=SILVER)


def curb_rocks():
    """Boulders along the camera's curbs, as in the hall."""
    rnd = lp.seeded(61)
    n = 0
    for k in range(200):
        x, z = rnd.uniform(-6.6, 6.6), rnd.uniform(-2.0, 6.6)
        if n >= 16 or not (0.55 < tomb_sd(x, z) < 1.5) or x + z < 1.0:
            continue
        r = rnd.uniform(0.14, 0.28)
        rock((x, tomb_height(x, z) + r * 0.15, z), r, 300 + k, mat=ROCK_1 if k % 2 else ROCK_2, moss=False)
        n += 1


def tomb_main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'thorins-tomb.glb'
    out.parent.mkdir(parents=True, exist_ok=True)
    kit.ground = kit.top = tomb_height

    objs = [terrain(tomb_colour, tuned=False), plinth()]
    dais()
    passage_steps()
    door_arch()
    pillars()
    wall_torches()
    torch_stands()
    tomb_chest()
    tomb_treasure()
    curb_rocks()
    parts = [breast_stone(), orcrist()]
    decor = lp.finish('thorins-tomb', kit.parts)
    objs += [walk_object(), decor, *parts]
    tris = triangles(objs)

    stonelight = empty('sink-stonelight', (BREAST[0], BREAST_Y, BREAST[1]))
    bpy.context.view_layer.update()
    marks = [stonelight, child('fx-lamp-stone', (BREAST[0], BREAST_Y + 0.4, BREAST[1] + 0.1), stonelight),
             empty('fx-lamp-tomb', (0.7, 1.9, -0.5)),        # over the tomb, on the camera's side of the faces
             empty('fx-fire', (0.0, 2.0, -3.3))]             # one warm light among the torches at the back

    print(f'thorins-tomb: {tris} triangles, {len(kit.parts)} parts')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs + marks)
    print(f'wrote {out}')


def main():
    if '--tomb' in ARGS:
        tomb_main()
        return
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'treasure-hall.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    objs = [terrain(ground_colour, tuned=False), plinth()]
    hoard_scatter()
    wall_things()
    jambs()
    mail_stake()
    stair()
    arch()
    parts = [cup(), arkenstone(), mithril(), daylight(), glow_glints(), nose_smoke(), torches()]
    decor = lp.finish('treasure-hall', kit.parts)
    lid_obj = lid('cover-hall', lambda x, z: sd(x, z) < 0.9)
    objs += [walk_object(), decor, lid_obj, *parts]
    tris = triangles(objs)

    by = {o.name: o for o in parts}
    stonelight = empty('sink-stonelight', (STONE[0], STONE_Y, STONE[1]))
    bpy.context.view_layer.update()
    marks = [stonelight, child('fx-lamp-stone', (STONE[0], STONE_Y + 0.45, STONE[1]), stonelight),
             child('fx-fire-glow', (NEST[0] + 0.4, 1.9, NEST[1] + 0.4), by['burn-glow']),
             child('fx-smoke-nose', NOSE, by['sink-smoke']),
             # one light for the four torches: out from the corner they stand round, not over the mound
             child('fx-fire-torches', (-2.9, 2.0, -2.9), by['burn-torches'])]

    print(f'treasure-hall: {tris} triangles, {len(kit.parts)} parts')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs + marks)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
