"""The glade of fir-trees on the Misty Mountains' eastern slope, a whole diorama tile (#272), built in Blender.

    blender --background --python scripts/models/blender/fir_glade.py -- [--out out/models/fir-glade.glb] [--blend <path>]

Writes the raw export (default `out/models/fir-glade.glb`); `npm run model:pack` compresses it
into `assets/kits/eyrie/fir-glade.glb`, which `rescued-by-the-eagles` names as its `set:`.

Our own design, from The Hobbit, chapter 6, and the scene brief at the top of that event's
`staging.yaml`. The camera looks at the tile from the south-east:

  * The slope: the ground climbs to the west and north-west (the way the company comes down) and
    levels into an open glade in the middle, big enough for two armies, the wargs and the goblins.
    A trodden way (`walk`) runs down the slope into it.
  * The ring of firs the company climbs: eight tall firs round the glade, each one a part the
    staging can burn, `burn-firs-<n>`: one painted mesh (vertex colours, so one draw call) with its
    flames as one `glow-fire` object under it and an `fx-fire-firs-<n>` marker for the light, so a tree
    costs two draw calls and not one a colour (#254, the decision on #272). The lowest boughs
    start about a metre up, where a dwarf can sit. One `fx-smoke-firs` marker sends up the smoke.
  * The heaps of wood the goblins pile at the firs' feet: `sink-wood`, one painted mesh, hidden (amount 1) by the
    staging until the piling (a part is there as built until a staging says otherwise).
  * The high rock edge at the north-east: a flat shelf of rock above the glade with a cliff face
    towards it, where the Lord of the Eagles stands and the eagles come in.
  * More firs close the north and west rims and the slope above the ring; the south-east, down
    the slope, is open, as the company is carried out that way.

Evening to night: nothing here is a lamp, the burning firs are the light. The place's grade is
`mountain` (`eagles-eyrie` in `PLACE_GRADES`, `src/scene/grade.ts`).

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
STAGING = ROOT / 'content' / 'events' / 'third-age' / '2941-07-3-rescued-by-the-eagles' / 'staging.yaml'

FIR = lp.material('fir', '#3b6440')
FIR_DARK = lp.material('fir_dark', '#2c4f35')
FIR_LIT = lp.material('fir_lit', '#528348')
FIR_BARK = lp.material('fir_bark', '#4b3a2c')
FIR_BARK_PALE = lp.material('fir_bark_pale', '#65503c')
SCREE = lp.material('scree', '#8b867c', roughness=1.0)
CONE_BROWN = lp.material('pine_cone', '#6b4a2e')
WOOD_PILE = lp.material('wood_pile', '#7c5a38')
WOOD_PILE_DARK = lp.material('wood_pile_dark', '#573d28')
FLAME = glow('glow-fire-tongue', '#ff6418', 1.3)    # orange tongues, not the pale yellow of a lit window
NEEDLE_PATH = lp.material('needle_path', '#7a6040')

# --- the plan -------------------------------------------------------------------------------------

RING_CENTRE = (0.3, 0.2)
RING_R = 3.5
PATH = [(-7.4, 3.6), (-5.8, 2.9), (-4.2, 2.2), (-2.6, 1.6), (-1.2, 1.1), (0.4, 0.8), (2.2, 0.9)]
LEDGE_TOP = 2.35
LEDGE_X, LEDGE_Z = 3.2, -3.3        # the shelf: east of this and north of that


def staged_points():
    text = STAGING.read_text() if STAGING.exists() else ''
    return [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', text)]


KEEP = staged_points()         # where the staging stands people: nothing is built on them


def path_d(x, z):
    return polyline_dist(PATH, x, z)[0]


def ledge_f(x, z):
    """1 on the shelf of rock at the north-east, 0 below it, a steep face between."""
    return min(smooth(LEDGE_X, LEDGE_X + 0.9, x), smooth(LEDGE_Z, LEDGE_Z - 0.9, z))


def up_f(x, z):
    """0 in the glade and below, 1 on the slope above it."""
    return smooth(0.6, 6.5, -x * 0.88 - z * 0.47)


def base_height(x, z):
    """The walkable ground: a slope falling to a flat glade, the shelf of rock standing over it."""
    n = noise(x * 0.45, z * 0.45, 7) * 0.6 + noise(x * 1.3, z * 1.3, 11) * 0.4
    u = -x * 0.88 - z * 0.47                     # how far up the slope
    slope = 1.7 * smooth(0.5, 6.8, u)
    flat = 1 - smooth(1.0, 3.8, math.hypot(x - RING_CENTRE[0], z - RING_CENTRE[1]))   # the glade stays level
    h = 0.28 + slope + (0.13 * n) * (1 - 0.7 * flat)
    h -= 0.04 * (1 - smooth(0.2, 0.7, path_d(x, z)))
    L = ledge_f(x, z)
    return h + (LEDGE_TOP + 0.06 * n - h) * L


kit.ground = base_height
kit.top = base_height
kit.DEPTH = 1.8


def slope_at(x, z):
    d = 0.22
    return math.hypot(base_height(x + d, z) - base_height(x - d, z), base_height(x, z + d) - base_height(x, z - d)) / (2 * d)


# --- the ground, painted face by face -------------------------------------------------------------

NEEDLES = hexc('#7a6840')
NEEDLES_DARK = hexc('#5d5a38')
GRASS_TUFT = hexc('#6f8a47')
GRASS_COLD = hexc('#7c8f55')
SCREE_C = hexc('#8d887e')
ROCK_FACE = hexc('#8a8378')
ROCK_FACE_DARK = hexc('#6b655c')
LEDGE_TOP_C = hexc('#9a9488')
PATH_C = hexc('#8a6f48')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.1, z * 2.7, seed) - 0.5) * 0.07
    n = noise(x * 0.7, z * 0.7, 21)
    c = mix(NEEDLES_DARK, NEEDLES, smooth(0.3, 0.7, n))
    c = mix(c, GRASS_COLD, 0.55 * smooth(0.55, 0.85, noise(x * 0.5, z * 0.5, 33)) * (1 - up_f(x, z)))
    c = mix(c, SCREE_C, 0.75 * smooth(0.25, 0.95, -x * 0.88 - z * 0.47) * smooth(0.45, 0.62, noise(x * 1.1, z * 1.1, 41)))
    L = ledge_f(x, z)
    c = mix(c, LEDGE_TOP_C, L)
    s = slope_at(x, z)
    c = mix(c, mix(ROCK_FACE, ROCK_FACE_DARK, smooth(0.3, 0.8, noise(x * 1.9, z * 1.9, 5))), smooth(0.7, 1.3, s))
    c = mix(c, PATH_C, 0.7 * (1 - smooth(0.2, 0.6, path_d(x, z))))
    return clamp_colour(c, j)


# --- painted parts -------------------------------------------------------------------------------------


def painted_part(name, items):
    """Parts of many colours as one painted mesh: a part the site tints and fades is drawn as
    exported, so each finish would be a draw call of its own. Built at the colours the materials state
    (`tuned=False`, kit.py): the rim firs are flat materials of the same three greens, so a ring fir that
    went through `tuned` was a tenth as bright as its neighbour (#410, review of PR 414)."""
    painted = kit.Painted(tuned=False)
    for part in items:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return kit.finish_painted(name, painted)


TIERS = 6


def fir_into(bucket, x, z, size, seed, flames=None):
    """A tall fir in tiers of needles on a bare trunk, into `bucket`; with `flames`, the tongues
    of fire that stand on its tiers go there too."""
    rnd = lp.seeded(seed)
    y = base_height(x, z)
    kit.into(bucket)
    h = 3.9 * size
    add(lp.cone(P(x, y - 0.1, z), P(x, y + h, z), 0.2 * size, sides=6), FIR_BARK if seed % 2 else FIR_BARK_PALE)
    for k in range(3):                                   # root flare
        a = 2.1 * k + rnd.uniform(0, 1)
        add(lp.cone(P(x, y + 0.2, z), P(x + math.cos(a) * 0.4 * size, y - 0.02, z + math.sin(a) * 0.4 * size), 0.07, sides=4),
            FIR_BARK)
    mats = (FIR, FIR_DARK, FIR_LIT)
    for k in range(TIERS):
        f = k / (TIERS - 1)
        base = y + (0.95 + 0.52 * k) * size
        r = (1.15 - 0.78 * f) * size
        top = base + (1.15 - 0.2 * f) * size
        cx = x + rnd.uniform(-0.04, 0.04)
        cz = z + rnd.uniform(-0.04, 0.04)
        add(lp.cone(P(cx, base, cz), P(cx, top, cz), r, sides=7), mats[(k + seed) % 3])
        if k < TIERS - 1:                                # a second, fuller ring of needles under it
            add(lp.cone(P(cx, base - 0.1, cz), P(cx, base + 0.5 * size, cz), r * 1.12, sides=7), mats[(k + seed + 1) % 3])
    add(lp.cone(P(x, y + (0.95 + 0.52 * TIERS) * size, z), P(x, y + h + 0.5 * size, z), 0.1 * size, sides=5), FIR_LIT)
    kit.out_of()
    if flames is not None:
        kit.into(flames)
        for k in range(1, TIERS - 1):
            for j in range(3):
                a = 2.1 * j + 0.9 * k + rnd.uniform(0, 0.6)
                r = (1.15 - 0.78 * k / (TIERS - 1)) * size * 0.62
                fy = y + (0.95 + 0.52 * k) * size + 0.1
                fx, fz = x + math.cos(a) * r, z + math.sin(a) * r
                add(lp.cone(P(fx, fy, fz), P(fx + rnd.uniform(-0.06, 0.06), fy + (0.75 + 0.15 * (k % 2)) * size,
                                             fz + rnd.uniform(-0.06, 0.06)), 0.21 * size, sides=4), FLAME)
        add(lp.cone(P(x, y + (0.95 + 0.52 * 4) * size, z), P(x, y + (0.95 + 0.52 * 4 + 1.2) * size, z), 0.22 * size, sides=5), FLAME)
        kit.out_of()


def clear_of_keep(x, z, r):
    return all(math.dist((x, z), p) > r for p in KEEP)


def ring_spots():
    """Eight places round the glade for the firs the company climbs: as even in angle as they can
    be, each the nearest ring place to its angle that is clear of every point the staging stands
    somebody on (the lowest tier of needles is over a metre wide) and of the trees before it."""
    spots = []
    for k in range(8):
        base = 0.35 + 2 * math.pi * k / 8
        best = None
        for da in (0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.55, -0.55, 0.7, -0.7):
            for r in (3.5, 3.9, 3.1, 4.3, 2.8, 4.7):
                a = base + da
                x, z = RING_CENTRE[0] + math.cos(a) * r, RING_CENTRE[1] + math.sin(a) * r * 0.9
                if abs(x) > HALF - 1.1 or abs(z) > HALF - 1.1:
                    continue
                if clear_of_keep(x, z, 1.3) and path_d(x, z) > 0.9 and ledge_f(x, z) < 0.02 \
                        and ledge_f(x + 1.0, z - 1.0) < 0.3 and slope_at(x, z) < 0.55 \
                        and all(math.dist((x, z), q) > 1.9 for q in spots):
                    best = (x, z)
                    break
            if best:
                break
        if not best:
            print(f'warning: no clear place for the fir at {base:.2f} rad')
            a = base
            best = (RING_CENTRE[0] + math.cos(a) * 3.5, RING_CENTRE[1] + math.sin(a) * 3.15)
        spots.append(best)
    return spots


def burning_firs(spots):
    """The ring's firs as parts: a painted mesh each, its flames and its fire marker under it."""
    parts, marks = [], []
    for n, (x, z) in enumerate(spots, start=1):
        size = 1.0 + 0.1 * ((n * 7) % 3) / 2
        body, flames = [], []
        fir_into(body, x, z, size, 100 + n, flames)
        part = painted_part(f'burn-firs-{n}', body)
        flame = lp.finish(f'flames-firs-{n}', flames)
        flame.parent = part
        flame.matrix_parent_inverse = part.matrix_world.inverted()
        parts.append((part, flame))
        y = base_height(x, z)
        marks.append((f'fx-fire-firs-{n}', (x, y + 2.3 * size, z), part))
    return parts, marks


def rim_firs(ring):
    """The forest the glade is cut out of: firs closing the north and west rims and standing up the
    slope behind the ring, clear of the ring, the path and every point of the staging."""
    rnd = lp.seeded(61)
    placed = []
    for _ in range(5000):
        if len(placed) >= 34:
            break
        x, z = rnd.uniform(-HALF + 0.7, HALF - 0.7), rnd.uniform(-HALF + 0.7, HALF - 0.7)
        up = -x * 0.88 - z * 0.47
        north = smooth(-4.6, -6.4, z) * smooth(4.0, 1.5, x)
        want = max(smooth(3.2, 5.6, up) * 0.95, north)
        if rnd.random() > want ** 0.7 or ledge_f(x, z) > 0.0 or ledge_f(x + 1.0, z - 1.0) > 0.4:
            continue
        if path_d(x, z) < 1.0 or not clear_of_keep(x, z, 0.9):
            continue
        if any(math.dist((x, z), p) < 1.15 for p in placed + ring):
            continue
        placed.append((x, z))
        size = rnd.uniform(0.8, 1.15)
        fir_into(kit.parts, x, z, size, 200 + len(placed))
    return placed


def wood_heaps(spots):
    """The wood the goblins pile at the firs' feet, one painted part: a heap of split logs and
    branches at the foot of each tree on its side towards the glade's middle."""
    items = []
    kit.into(items)
    rnd = lp.seeded(91)
    for n, (x, z) in enumerate(spots):
        a = math.atan2(RING_CENTRE[1] - z, RING_CENTRE[0] - x)
        for k in range(7):
            d = 0.38 + rnd.uniform(0, 0.28)
            b = a + rnd.uniform(-0.9, 0.9)
            px_, pz = x + math.cos(b) * d, z + math.sin(b) * d
            if abs(px_) > HALF - 0.3 or abs(pz) > HALF - 0.3:
                continue
            gy = base_height(px_, pz)
            ang = rnd.uniform(0, 3.14)
            L = rnd.uniform(0.45, 0.8)
            tilt = 0.25 + 0.45 * (k % 3) / 2
            a2 = (px_ - math.cos(ang) * L / 2, gy + 0.07 + 0.1 * (k % 3), pz - math.sin(ang) * L / 2)
            b2 = (px_ + math.cos(ang) * L / 2, gy + 0.07 + 0.1 * (k % 3) + tilt * 0.3, pz + math.sin(ang) * L / 2)
            add(lp.cone(P(*a2), P(*b2), 0.075, sides=5), WOOD_PILE if k % 2 else WOOD_PILE_DARK)
    kit.out_of()
    return painted_part('sink-wood', items)


# --- the rest of the tile ----------------------------------------------------------------------------


def boulders():
    rnd = lp.seeded(17)
    placed = 0
    for _ in range(600):
        if placed >= 16:
            break
        x, z = rnd.uniform(-HALF + 0.5, HALF - 0.5), rnd.uniform(-HALF + 0.5, HALF - 0.5)
        L = ledge_f(x, z)
        foot = 0.05 < L < 0.9 or (L < 0.02 and ledge_f(x + 1.0, z - 1.0) > 0.3)       # on and below the cliff
        up = -x * 0.88 - z * 0.47
        if not (foot or up > 4.0) or not clear_of_keep(x, z, 0.8) or path_d(x, z) < 0.9:
            continue
        r = rnd.uniform(0.18, 0.42)
        rock((x, base_height(x, z) + r * 0.3, z), r, 300 + placed, mat=SCREE if placed % 2 else ROCK_DARK,
             moss=placed % 3 == 0, squash=0.7)
        placed += 1


def cones_and_litter():
    """Fallen cones and a few logs on the glade floor, so it reads as the floor of a fir wood."""
    rnd = lp.seeded(23)
    for k in range(70):
        x, z = rnd.uniform(-HALF + 0.4, HALF - 0.4), rnd.uniform(-HALF + 0.4, HALF - 0.4)
        if ledge_f(x, z) > 0.02 or not clear_of_keep(x, z, 0.4):
            continue
        bl((x, base_height(x, z) + 0.04, z), (0.05, 0.04, 0.05), CONE_BROWN, subdiv=0)
    for k, (lx, lz, ang) in enumerate(((-4.6, -1.8, 0.4), (3.4, 4.6, 1.2), (-1.0, 4.4, 2.3))):
        if not clear_of_keep(lx, lz, 0.9):
            continue
        L = 1.4
        a = (lx - math.cos(ang) * L / 2, base_height(lx, lz) + 0.17, lz - math.sin(ang) * L / 2)
        b = (lx + math.cos(ang) * L / 2, base_height(lx, lz) + 0.17, lz + math.sin(ang) * L / 2)
        add(lp.cone(P(*a), P(*b), 0.2, sides=6), FIR_BARK_PALE)
    tufts(260, 6, lambda x, z: ledge_f(x, z) < 0.02 and slope_at(x, z) < 0.5 and path_d(x, z) > 0.6
          and clear_of_keep(x, z, 0.35))


def ways():
    """The trodden way down the slope into the glade, laid over the terrain so figures stand on it."""
    into(walk_parts)
    strip(resample(PATH, 0.5), 0.9, NEEDLE_PATH, lift=0.018, wobble=0.1)
    out_of()


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'fir-glade.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    spots = ring_spots()
    objs = [terrain(ground_colour), plinth()]
    burning, marks = burning_firs(spots)
    trees = rim_firs(spots)
    boulders()
    cones_and_litter()
    ways()
    heaps = wood_heaps(spots)

    decor = lp.finish('fir-glade', kit.parts)
    objs += [walk_object(), decor, heaps]
    tris = triangles(objs)
    for part, flame in burning:
        objs += [part, flame]
    empties = []
    for name, at, part in marks:
        m = empty(name, at)
        m.parent = part                   # a marker under a burn part is that part's own fire
        m.matrix_parent_inverse = part.matrix_world.inverted()
        empties.append(m)
    top = marks[0][1]
    smoke = empty('fx-smoke-firs', (top[0], top[1] + 0.9, top[2]))
    smoke.parent = marks[0][2]
    smoke.matrix_parent_inverse = marks[0][2].matrix_world.inverted()
    empties.append(smoke)

    print('ring', [(round(a, 2), round(b, 2)) for a, b in spots])
    print(f'fir-glade: {tris} triangles, {len(kit.parts)} parts, {len(burning)} burning firs, {len(trees)} in the rim')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    export(out, objs + empties)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
