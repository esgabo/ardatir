"""Deep Mirkwood, the spiders' glade: a whole diorama tile (#274), built in Blender.

    blender --background --python scripts/models/blender/mirkwood.py -- [--out out/models/mirkwood.glb] [--blend <path>]

Writes the raw export (default `out/models/mirkwood.glb`); `npm run model:pack` compresses it
into `assets/kits/mirkwood/mirkwood.glb`, which `spiders-of-mirkwood` names as its `set:`.

Our own design, from The Hobbit, chapter 8, and the scene brief at the top of that event's
`staging.yaml`. The camera looks at the tile from the south-east:

  * The wood: huge black trunks closing the north and west, scattered thinner through the middle
    and along the east and south rims (never so near the camera that one stands in front of the
    company), crowns held high in stacked dark masses, ferns and a litter of leaf mould, and
    almost no sky. The company comes in from the near corner along the elf-path (`walk`), a faint
    trodden way that ends at the clearing's edge, and leaves it there.
  * The clearing of the feast: a round floor of trodden earth on the north-west side, where the
    elves' board and benches show and vanish: one part, `sink-feast` (a painted mesh), which the
    staging takes under at amount 1. The three fire-pits' stones and logs stay (they are ground);
    each fire is a `burn-fire-<a|b|c>` part of its own, flames only, with its `fx-fire-<k>` marker
    under it, as in Goblin-town. The staging lights them (amount 1) and puts them out with the
    feast, so the one fire light goes out with them and the clearing is dark. There is no plain
    hearth marker.
  * The great limbs: two limbs of the tree at the clearing's west reach over the clearing, one at
    about two and a half metres and one a little lower and turned thirty degrees to the south, with
    twelve hanging points marked `fx-hang-<n>`, six on each, never closer than 0.7 to each other,
    so twelve cocoons hang without touching (nothing is built under them: the cocoons are the
    figures' own `becomes`, #268). A silk roof is strung above each limb.
  * The webs: pale silk hung vertically between trunks along the north rim and the east (the
    spiders' side), clear of every place the staging stands anybody.
  * The spiders' ground: a level patch of dry leaves along the north-east with no trunk on it,
    where a small army stands below the bundles and comes in from the east (#253).
  * The tree Bilbo dozes against: a great trunk off the path beside the way in.
  * `cover-canopy`: the crowns of the trees that stand between the camera and any place the staging
    stands anybody from t = 0.3 on (the fight, the cuts, the ring), as one painted part the staging
    lifts like the lid off a doll's house (`reveal`, DESIGN §9.4): the trunks stay, the crowns rise
    and fade, and nobody is hidden under a tree (#292, ART.md lesson 4).

No lamp and no door: this is the dark, and the feast's fires are the only light. The place's grade is
`mirkwood` (`src/scene/grade.ts`), which is what makes the trees dark.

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
STAGING = ROOT / 'content' / 'events' / 'third-age' / '2941-08-2-spiders-of-mirkwood' / 'staging.yaml'

BARK = lp.material('mirk_bark', '#352c24')            # old, black-brown, wet
BARK_PALE = lp.material('mirk_bark_pale', '#4c4136')
LEAF = lp.material('mirk_leaf', '#2a4126')
LEAF_DEEP = lp.material('mirk_leaf_deep', '#1f3220')
IVY = lp.material('ivy', '#2f5a30')
IVY_DARK = lp.material('ivy_dark', '#244a28')
LICHEN = lp.material('lichen', '#9fae8a')
MUSHROOM = lp.material('mushroom', '#c9b89a')
FERN = lp.material('fern', '#5a7a38')
FERN_DARK = lp.material('fern_dark', '#46662f')
LEAF_MOULD = lp.material('leaf_mould', '#5c4630')
SILK = lp.material('silk', '#d6dacb')                  # pale: webs read against the dark trunks
SILK_DIM = lp.material('silk_dim', '#aab0a2')
CLOTH = lp.material('feast_cloth', '#e9dfc4')
TABLE_WOOD = lp.material('feast_table_wood', '#8a6a44')
TABLE_DARK = lp.material('feast_table_dark', '#5e4630')
PLATTER = lp.material('feast_platter', '#d8b45c')
GOBLET = lp.material('feast_goblet', '#c9c2b2')
STONE_C = lp.material('feast_stone_c', '#8a857a')
LOG_C = lp.material('feast_log_c', '#5a4332')
FLAME = glow('glow-fire-tongue', '#ff6418', 1.3)

# --- the plan -------------------------------------------------------------------------------------

CLEARING = (-2.3, -2.4, 2.7)                      # centre x, z and radius of the feast's floor
BOUGH_TREE = (-5.3, -4.2)                         # the great tree whose limb reaches over the clearing
BILBO_TREE = (2.9, 0.3)                           # the trunk Bilbo dozes against: beside the way in, clear of it (#292)
SPIDERS = (3.2, -4.3, 3.7, 1.7)                   # the level ground the spiders stand on (cx, cz, rx, rz)
PATH = [(7.8, 7.6), (5.7, 5.5), (3.9, 3.5), (2.1, 1.6), (0.6, 0.0)]
FIRES = [(-4.5, -2.4), (-0.1, -2.4), (-0.3, -3.6)]   # the fire-pits' places: none under a hanging point (#292)
TABLE = (-2.3, -2.4)                              # the middle of the long table


def staged_points(after=0.0):
    """Where the staging stands anybody from `after` on, and every stretch it walks between two of
    those places (sampled every 0.4), so no trunk grows on a way a figure or a host takes (#292).
    Read as text: a keyframe line is `- { t: .., x: .., z: .. }`, and a new track or army starts a
    new walk."""
    text = STAGING.read_text() if STAGING.exists() else ''
    out, prev = [], None
    for line in text.splitlines():
        if re.match(r'\s*- (characterId|faction):', line):
            prev = None
            continue
        m = re.search(r'\bt: ([\d.]+), x: (-?[\d.]+), z: (-?[\d.]+)', line)
        if not m or 'width:' in line:
            continue
        here = (float(m.group(2)), float(m.group(3)))
        if float(m.group(1)) < after:
            prev = here
            continue
        if prev is not None:
            n = max(1, int(math.dist(prev, here) / 0.4))
            out += [(prev[0] + (here[0] - prev[0]) * k / n, prev[1] + (here[1] - prev[1]) * k / n) for k in range(1, n)]
        out.append(here)
        prev = here
    return [p for p in out if abs(p[0]) < 9 and abs(p[1]) < 9]


KEEP = staged_points()      # where the staging stands people: nothing is built on them
# Where it stands them once the dark has gone (the fight, the cuts, the ring): the crowns between the
# camera and these are `cover-canopy`, which the staging lifts, since a crown hides what is under it
# from the staged angle however well the figures are framed (#292, ART.md lesson 4).
SEEN = staged_points(after=0.255)
CROWNS = []                 # the crowns that stay up, a part of their own so a test can look through them
CANOPY = []                 # the painted crowns of those trees, the part `cover-canopy` is made of


def clear_of_keep(x, z, r):
    return all(math.dist((x, z), p) > r for p in KEEP)


def path_d(x, z):
    return polyline_dist(PATH, x, z)[0]


def clearing_f(x, z):
    """1 on the feast's floor, 0 outside it."""
    return 1 - smooth(CLEARING[2] - 0.5, CLEARING[2] + 0.2, math.hypot(x - CLEARING[0], z - CLEARING[1]))


def spiders_f(x, z):
    cx, cz, rx, rz = SPIDERS
    return 1 - smooth(0.75, 1.0, math.hypot((x - cx) / rx, (z - cz) / rz))


def base_height(x, z):
    """The walkable ground: a low forest floor with roots, flat where people and spiders stand."""
    n = noise(x * 0.45, z * 0.45, 5) * 0.65 + noise(x * 1.3, z * 1.3, 9) * 0.35
    h = 0.34 + 0.14 * n
    h += 0.12 * (0.5 + noise(x * 0.9, z * 0.9, 13)) * (1 - clearing_f(x, z)) * smooth(0.0, 4.0, -(x + z) + 4.0)
    h -= 0.025 * (1 - smooth(0.2, 0.7, path_d(x, z)))
    flat = max(clearing_f(x, z), spiders_f(x, z))
    return h + (0.36 - h) * flat * 0.85


kit.ground = base_height
kit.top = base_height
kit.DEPTH = 1.7

# --- the ground, painted face by face ---------------------------------------------------------------

FLOOR = hexc('#35422b')
FLOOR_DARK = hexc('#27301f')
MOULD_C = hexc('#54402b')
EARTH_C = hexc('#76603f')
TRODDEN = hexc('#7d6845')
DRY_LEAVES = hexc('#6d5733')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.1, z * 2.7, seed) - 0.5) * 0.07
    n = noise(x * 0.6, z * 0.6, 21)
    c = mix(FLOOR, FLOOR_DARK, smooth(0.3, 0.8, n))
    c = mix(c, MOULD_C, 0.5 * noise(x * 1.6, z * 1.6, 27))
    c = mix(c, DRY_LEAVES, 0.7 * spiders_f(x, z))
    c = mix(c, TRODDEN, 0.85 * clearing_f(x, z))
    c = mix(c, EARTH_C, 0.6 * (1 - smooth(0.2, 0.62, path_d(x, z))))
    return clamp_colour(c, j)


# --- trees ------------------------------------------------------------------------------------------


def mirk_tree(x, z, size, seed, girth=1.0, height=1.0, lid=True):
    """A huge dark tree: a thick bole ivied half way up, the crown held high in stacked dark masses."""
    rnd = lp.seeded(seed)
    y = base_height(x, z)
    h = rnd.uniform(2.9, 3.8) * size * height
    lean = (rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1))
    r0 = 0.36 * size * girth
    segs = 5
    for k in range(segs):
        f0, f1 = k / segs, (k + 1) / segs
        add(lp.cone(P(x + lean[0] * f0 * h, y + h * f0 - 0.04, z + lean[1] * f0 * h),
                    P(x + lean[0] * f1 * h, y + h * f1, z + lean[1] * f1 * h),
                    r0 * (1 - 0.5 * f0), sides=7), BARK if k % 2 else BARK_PALE)
    for k in range(4):                         # root flare
        a = 1.6 * k + rnd.uniform(0, 1)
        add(lp.cone(P(x, y + 0.2, z), P(x + math.cos(a) * 0.8 * size, y - 0.02, z + math.sin(a) * 0.8 * size),
                    0.13 * size, sides=4), BARK)
    tx, tz = x + lean[0] * h, z + lean[1] * h
    # The camera looks down the diagonal (1, 1, 1), so a crown hides the ground a crown's height away
    # towards the far corner: where it hides a place the staging stands anybody, it is the lid's.
    shade = (tx - (y + h - 0.6), tz - (y + h - 0.6))
    under = lid and any(math.dist(shade, p) < 1.25 * size + 1.2 for p in SEEN)
    kit.into(CANOPY if under else CROWNS)
    for k in range(5):
        a = 1.3 * k + rnd.uniform(0, 1)
        d = 0.0 if k == 0 else rnd.uniform(0.35, 0.7) * size
        r = (0.95 if k == 0 else rnd.uniform(0.55, 0.78)) * size
        bl((tx + math.cos(a) * d, y + h + (0.05 if k == 0 else rnd.uniform(-0.3, 0.35)), tz + math.sin(a) * d),
           (r, r * 0.7, r), LEAF if k % 2 else LEAF_DEEP)
    kit.out_of()
    for k in range(3):                         # ivy clumps up the bole
        f = 0.12 + 0.28 * k + rnd.uniform(0, 0.1)
        a = rnd.uniform(0, 6.28)
        bl((x + lean[0] * f * h + math.cos(a) * r0 * (1 - 0.5 * f), y + h * f,
            z + lean[1] * f * h + math.sin(a) * r0 * (1 - 0.5 * f)), (0.11, 0.2, 0.11), IVY if k % 2 else IVY_DARK, subdiv=0)
    return r0


LIMBS = [(-5.0, 2.55, 0.12), (32.0, 2.3, -0.1)]   # heading in degrees from +x, height over the ground, a sag's sign
LIMB_LEN = 6.4
HANG_R = [1.4 + 0.95 * k for k in range(6)]        # where along each limb a bundle hangs


def limb_point(limb, t):
    """A point `t` (0..1) along one of the great limbs: out of the bough tree, over the clearing,
    sagging a little."""
    bx, bz = BOUGH_TREE
    heading, height, bend = LIMBS[limb]
    h = math.radians(heading)
    r = 0.35 + LIMB_LEN * t
    x = bx + r * math.cos(h)
    z = bz + r * math.sin(h) + 0.25 * math.sin(3.1 * t)
    y = base_height(bx, bz) + height + bend * math.sin(3.1 * t) - 0.2 * t * t
    return (x, y, z)


def bough():
    """The great tree and the two limbs the bundles hang from, with twelve marked hanging points."""
    bx, bz = BOUGH_TREE
    r0 = mirk_tree(bx, bz, 0.85, 700, girth=1.7, lid=False)
    rnd = lp.seeded(55)
    segs = 12
    marks = []
    for limb in range(len(LIMBS)):
        pts = [limb_point(limb, k / segs) for k in range(segs + 1)]
        for k in range(segs):
            add(lp.cone(P(*pts[k]), P(*pts[k + 1]), 0.2 * (1 - 0.65 * k / segs), sides=6), BARK if k % 2 else BARK_PALE)
        for k in range(4):                         # twigs and a few black leaves along it
            px_, py, pz = limb_point(limb, 0.55 + 0.1 * k + 0.05 * limb)
            a = rnd.uniform(0, 6.28)
            add(lp.cone(P(px_, py, pz), P(px_ + math.cos(a) * 0.5, py + 0.35, pz + math.sin(a) * 0.5), 0.05, sides=4), BARK)
            bl((px_ + math.cos(a) * 0.5, py + 0.4, pz + math.sin(a) * 0.5), (0.14, 0.08, 0.14), LEAF_DEEP, subdiv=0)
        for k, r in enumerate(HANG_R):
            px_, py, pz = limb_point(limb, (r - 0.35) / LIMB_LEN)
            bl((px_, py - 0.2, pz), (0.07, 0.07, 0.07), SILK_DIM, subdiv=0)      # a knot of silk where each hangs
            marks.append((f'fx-hang-{limb * len(HANG_R) + k + 1}', (px_, py - 0.22, pz)))
    for i, (_, a) in enumerate(marks):
        for _, b in marks[i + 1:]:
            assert math.hypot(a[0] - b[0], a[2] - b[2]) >= 0.7, 'two hanging points are closer than 0.7'
    return [(bx, bz, r0)], marks


def limb_webs():
    """A roof of silk strung above each limb, over the bundles: web between two points of the limb's
    track, up where no figure stands."""
    n = 0
    for limb in range(len(LIMBS)):
        for r0, r1 in ((1.8, 3.6), (3.9, 5.8)):
            a, b = limb_point(limb, (r0 - 0.35) / LIMB_LEN), limb_point(limb, (r1 - 0.35) / LIMB_LEN)
            web((a[0], a[2]), (b[0], b[2]), a[1] + 0.45, a[1] + 1.55, 800 + 10 * limb + n)
            n += 1
    return n


def bilbos_tree():
    x, z = BILBO_TREE
    r0 = mirk_tree(x, z, 1.1, 710, girth=1.2)
    return [(x, z, r0)]


def wall(fixed):
    """Close black trunks where the forest is thick (north, west, the middle strip), none on the
    feast's floor, the spiders' ground, the way in, or anywhere the staging stands anybody."""
    rnd = lp.seeded(71)
    placed = list(fixed)
    for _ in range(12000):
        if len(placed) >= len(fixed) + 60:
            break
        x, z = rnd.uniform(-HALF + 1.65, HALF - 1.65), rnd.uniform(-HALF + 1.65, HALF - 1.65)   # every crown stays on the tile
        # thick to the north-west, thin to the south-east, where the camera is
        want = 0.2 + 0.8 * smooth(1.0, -5.0, x + z)
        if x + z > 5.0 and not (abs(x) > 4.8 or z > 4.8):
            want = 0.0
        if rnd.random() > want:
            continue
        size = rnd.uniform(0.85, 1.25)
        r = 0.36 * size
        if clearing_f(x, z) > 0.0 or spiders_f(x, z) > 0.0 or path_d(x, z) < 0.9 + r:
            continue
        if not clear_of_keep(x, z, r + 0.5):
            continue
        if any(math.dist((x, z), (px_, pz)) < 0.7 + r for px_, pz, *_ in placed):
            continue
        # the limb's span and the clearing's rim are open air: nothing grows under the great limb
        if min(math.dist((x, z), limb_point(l, t)[::2]) for l in range(len(LIMBS)) for t in (0.1, 0.3, 0.5, 0.7, 0.9)) < 0.9:
            continue
        placed.append((x, z, r))
        mirk_tree(x, z, size, 500 + len(placed))
    return placed


# --- webs --------------------------------------------------------------------------------------------


def web(p0, p1, y0, y1, seed):
    """A web hung upright between two trunks: radial strands from its hub and a spiral of rings, in
    thin three-sided rods. `p0`, `p1` are the ground points of its two anchors."""
    rnd = lp.seeded(seed)
    cx, cz = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    hub_y = (y0 + y1) / 2 + rnd.uniform(-0.1, 0.1)
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dx, dz)
    ux, uz = dx / L, dz / L
    rw, rh = L / 2, (y1 - y0) / 2
    def pt(a, f):
        s = math.cos(a) * rw * f
        return (cx + ux * s, hub_y + math.sin(a) * rh * f, cz + uz * s)
    n = 9
    for k in range(n):
        a = 6.283 * k / n + rnd.uniform(-0.1, 0.1)
        add(lp.cone(P(*pt(a, 0.03)), P(*pt(a, 1.0)), 0.02, sides=3), SILK)
    for ring in (0.35, 0.62, 0.88):
        for k in range(n):
            a0, a1 = 6.283 * k / n, 6.283 * (k + 1) / n
            sag = 0.03 * rnd.random()
            q0, q1 = pt(a0, ring), pt(a1, ring)
            add(lp.cone(P(q0[0], q0[1] - sag, q0[2]), P(q1[0], q1[1] - sag, q1[2]), 0.016, sides=3), SILK_DIM)
    # guy lines to the anchors, so it hangs from something
    for a in (0.0, math.pi):
        e = pt(a, 1.0)
        add(lp.cone(P(*e), P(e[0] + ux * (0.35 if a == 0 else -0.35), e[1] + 0.25, e[2] + uz * (0.35 if a == 0 else -0.35)),
                    0.02, sides=3), SILK)


def webs(trees):
    """Webs between neighbouring trunks on the north rim and the east, where a clear line runs
    between the two and no figure stands within its width of it."""
    rnd = lp.seeded(19)
    cands = []
    for i, (ax, az, ar) in enumerate(trees):
        for bx_, bz, br in trees[i + 1:]:
            d = math.dist((ax, az), (bx_, bz))
            if not 1.8 < d < 4.4:
                continue
            mx, mz = (ax + bx_) / 2, (az + bz) / 2
            if clearing_f(mx, mz) > 0 or spiders_f(mx, mz) > 0.2 or path_d(mx, mz) < 1.3:
                continue
            # the north rim and the east are the spiders'
            if not (mz < -2.2 or mx > 3.5 or mx < -4.0):
                continue
            # no one stands against the web: its whole length is clear of every staged point
            steps = 8
            if not all(clear_of_keep(ax + (bx_ - ax) * s / steps, az + (bz - az) * s / steps, 0.45) for s in range(steps + 1)):
                continue
            cands.append((ax, az, bx_, bz))
    rnd.shuffle(cands)
    used = []
    for ax, az, bx_, bz in cands:
        mid = ((ax + bx_) / 2, (az + bz) / 2)
        if any(math.dist(mid, u) < 1.6 for u in used):
            continue
        used.append(mid)
        y = base_height(*mid)
        web((ax, az), (bx_, bz), y + 1.0, y + 2.7, 300 + len(used))
        if len(used) >= 7:
            break
    return len(used)


# --- the feast ---------------------------------------------------------------------------------------


def feast_part():
    """The elves' board, benches and fire-pits as one painted part, `sink-feast`, with its flames as
    one object under it (a part the site fades is drawn as exported, so each finish would be a draw
    call of its own, twice with shadows)."""
    items = []
    kit.into(items)
    tx, tz = TABLE
    gy = base_height(tx, tz)
    L, W = 3.0, 0.62
    bx((tx, gy + 0.7, tz), (L, 0.05, W), TABLE_WOOD)
    bx((tx, gy + 0.74, tz), (L + 0.1, 0.012, W + 0.1), CLOTH)                # the white cloth
    for sx in (-1, 1):
        for sz in (-1, 1):
            bx((tx + sx * (L / 2 - 0.15), gy + 0.35, tz + sz * (W / 2 - 0.08)), (0.09, 0.7, 0.09), TABLE_DARK)
    for sz in (-1, 1):                                                        # benches along both sides
        bx((tx, gy + 0.38, tz + sz * (W / 2 + 0.34)), (L - 0.2, 0.05, 0.26), TABLE_DARK)
        for sx in (-1, 0, 1):
            bx((tx + sx * (L / 2 - 0.3), gy + 0.19, tz + sz * (W / 2 + 0.34)), (0.07, 0.38, 0.2), TABLE_DARK)
    rnd = lp.seeded(14)
    for k in range(9):                                                        # platters and goblets
        px_ = tx - L / 2 + 0.3 + k * (L - 0.6) / 8
        pz = tz + rnd.uniform(-0.12, 0.12)
        if k % 3 == 1:
            bl((px_, gy + 0.8, pz), (0.12, 0.05, 0.12), PLATTER)
        else:
            bl((px_, gy + 0.8, pz), (0.045, 0.06, 0.045), GOBLET, subdiv=0)
    kit.out_of()
    return painted_part('sink-feast', items)


def fires():
    """The three fire-pits: stones and logs are ground, and each flame is a `burn-fire-<k>` part of its
    own (the staging lights it at 1), with an `fx-fire-<k>` marker under it for the light."""
    out, marks = [], []
    for n, (fx, fz) in enumerate(FIRES):
        fy = base_height(fx, fz)
        for k in range(8):
            a = 6.283 * k / 8
            bl((fx + math.cos(a) * 0.4, fy + 0.1, fz + math.sin(a) * 0.4), (0.13, 0.1, 0.12), STONE_C, subdiv=0)
        for k in range(3):
            a = 2.1 * k + n
            add(lp.cone(P(fx + math.cos(a) * 0.3, fy + 0.18, fz + math.sin(a) * 0.3),
                        P(fx - math.cos(a) * 0.3, fy + 0.22, fz - math.sin(a) * 0.3), 0.07, sides=5), LOG_C)
        bucket = []
        kit.into(bucket)
        for k in range(4):                                                    # tongues of fire
            a = 1.6 * k
            bx0, bz0 = fx + math.cos(a) * 0.1, fz + math.sin(a) * 0.1
            add(lp.cone(P(bx0, fy + 0.2, bz0), P(bx0 + math.cos(a) * 0.04, fy + 0.7 + 0.12 * (k % 2), bz0), 0.11, sides=4), FLAME)
        kit.out_of()
        out.append((f'burn-fire-{"abc"[n]}', bucket))
        marks.append((f'fx-fire-{"abc"[n]}', (fx, fy + 0.5, fz)))
    return out, marks


def painted_part(name, items):
    """The colours here are the ones the script states (`tuned=False`, kit.py): the crowns were black
    blocks under the old tone (#292), and the feast and the ground were corrected with them. Only the
    tile's earth sides keep the tone every tile's have (#410)."""
    painted = kit.Painted(tuned=False)
    for part in items:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return kit.finish_painted(name, painted)


# --- the floor ---------------------------------------------------------------------------------------


def floor_litter(trees):
    """Ferns, toadstools, moulding leaves and a few roots and logs on the floor; dry leaves on the
    spiders' ground."""
    rnd = lp.seeded(33)
    ok = lambda x, z, r: clear_of_keep(x, z, 0.5) and all(math.dist((x, z), (a, b)) > c + r for a, b, c in trees)
    for k in range(130):
        x, z = rnd.uniform(-HALF + 0.8, HALF - 0.8), rnd.uniform(-HALF + 0.8, HALF - 0.8)
        if clearing_f(x, z) > 0.1 or path_d(x, z) < 0.7 or not ok(x, z, 0.2):
            continue
        y = base_height(x, z)
        for j in range(3):
            a = 2.1 * j + rnd.uniform(0, 1)
            d = rnd.uniform(0.1, 0.22)
            bl((x + math.cos(a) * d, y + 0.08, z + math.sin(a) * d), (0.22, 0.08, 0.14),
               FERN if (k + j) % 3 else FERN_DARK, subdiv=0, rot=None)
    for k in range(110):
        x, z = rnd.uniform(-HALF + 0.5, HALF - 0.5), rnd.uniform(-HALF + 0.5, HALF - 0.5)
        if path_d(x, z) < 0.5 or not clear_of_keep(x, z, 0.3):
            continue
        bl((x, base_height(x, z) + 0.012, z), (rnd.uniform(0.1, 0.2), 0.012, rnd.uniform(0.09, 0.17)), LEAF_MOULD, subdiv=0)
    for k in range(14):                                                       # toadstools ringing the clearing
        a = 6.283 * k / 14 + 0.2
        x, z = CLEARING[0] + math.cos(a) * (CLEARING[2] + 0.1), CLEARING[1] + math.sin(a) * (CLEARING[2] + 0.1)
        if abs(x) > HALF - 0.4 or abs(z) > HALF - 0.4 or not ok(x, z, 0.1):
            continue
        y = base_height(x, z)
        add(lp.cone(P(x, y, z), P(x, y + 0.1, z), 0.04, sides=4), MUSHROOM)
        bl((x, y + 0.11, z), (0.08, 0.035, 0.08), MUSHROOM if k % 2 else LICHEN, subdiv=0)
    for k, (lx, lz, ang) in enumerate(((1.6, 5.2, 0.5), (-4.6, 4.4, 2.0), (5.9, -1.6, 1.3))):
        if not ok(lx, lz, 0.8):
            continue
        a = (lx - math.cos(ang) * 0.7, base_height(lx, lz) + 0.2, lz - math.sin(ang) * 0.7)
        b = (lx + math.cos(ang) * 0.7, base_height(lx, lz) + 0.2, lz + math.sin(ang) * 0.7)
        add(lp.cone(P(*a), P(*b), 0.2, sides=6), BARK_PALE)
    tufts(120, 6, lambda x, z: clearing_f(x, z) < 0.3 and path_d(x, z) > 0.7 and clear_of_keep(x, z, 0.5))


def ways():
    """The elf-path: a faint trodden way from the near corner to the clearing's edge, over the terrain."""
    into(walk_parts)
    strip(resample(PATH, 0.5), 0.5, LEAF_MOULD, lift=0.018, wobble=0.1)
    out_of()
    rnd = lp.seeded(47)
    for k in range(14):                                                       # roots and stones along it
        x, z = at_along(PATH, (k + 0.5) / 14)
        o = rnd.uniform(0.6, 0.9) * (1 if k % 2 else -1)
        x, z = x + o * 0.7, z - o * 0.7
        if not clear_of_keep(x, z, 0.5) or abs(x) > HALF - 0.4 or abs(z) > HALF - 0.4:
            continue
        rock((x, base_height(x, z) + 0.02, z), 0.09 + 0.04 * (k % 3), 120 + k, mat=ROCK_DARK, moss=bool(k % 2), squash=0.6)


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'mirkwood.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    objs = [terrain(ground_colour, tuned=False), plinth()]
    fixed, hangs = bough()
    fixed += bilbos_tree()
    trees = wall(fixed)
    n_webs = webs(trees) + limb_webs()
    floor_litter(trees)
    ways()
    burning, fire_marks = fires()
    feast = feast_part()

    canopy = painted_part('cover-canopy', CANOPY)
    crowns = painted_part('crowns', CROWNS)
    decor = lp.finish('mirkwood', kit.parts)
    objs += [walk_object(), decor, feast, canopy, crowns]
    tris = triangles(objs)
    burn_objs = [lp.finish(name, bucket) for name, bucket in burning]
    objs += burn_objs
    marks = [empty(name, at) for name, at in hangs]
    for o, (name, at) in zip(burn_objs, fire_marks):
        m = empty(name, at)
        m.parent = o                       # a fire marker under a burn part is that part's own fire
        m.matrix_parent_inverse = o.matrix_world.inverted()
        marks.append(m)

    # what the staging stands people in the way of, as built
    for x, z in KEEP:
        for a, b, r in trees:
            if math.dist((x, z), (a, b)) < r + 0.3:
                print(f'note: ({x}, {z}) is inside a trunk at ({a:.1f}, {b:.1f})')
    print(f'mirkwood: {tris} triangles, {len(kit.parts)} parts, {len(trees)} trunks, {n_webs} webs, {len(CANOPY)} crown blobs lifted with the canopy')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    export(out, objs + marks)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
