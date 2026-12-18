"""The Front Gate of the Lonely Mountain and the valley before it, a whole diorama tile (#280).

    blender --background --python scripts/models/blender/erebor_gate.py -- [--out out/models/front-gate.glb] [--blend <path>]

Writes the raw export (default `out/models/front-gate.glb`); `npm run model:pack` compresses it
into `assets/kits/erebor/front-gate.glb`, which `the-gathering-of-the-clouds`,
`the-parley-at-the-gate` and `battle-of-five-armies` name as their `set:`.

Our own design, from The Hobbit, chapters 15 and 17, and the scene briefs at the top of those events'
`staging.yaml`: the great door in its porch at the Mountain's foot, the River Running out of it, the
wall the dwarves raise across the porch with the river under it and a pool before it, a narrow way up
the west bank to the wall, Ravenhill with its guard post on the western spur, the root of the eastern
spur, and open valley floor for the hosts.

  * The camera looks in from the south-east: the porch is at the north-east, the hills stay low on the
    camera's side, and the far mouth of the valley (north-west) is open for the goblins.
  * The wall is four parts, built course on course: `sink-wall-lower` and `-crown` either side, and
    `sink-breach-low` and `-up` in the middle, which the company throws down. `sink-rubble` is what
    lies in the pool once it has. `sink-pool` is the dammed water. `sink-weapons` are the arms laid
    down by the path, `sink-rope` the rope Bilbo goes down by. All start shown, so each staging keys
    away what is not there yet.
  * The river is shallow and waded: it is not walked on, so a figure in it stands on its bed.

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
from mathutils import Euler  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
EVENTS = ROOT / 'content' / 'events' / 'third-age'
STAGINGS = [EVENTS / name / 'staging.yaml' for name in (
    '2941-11-5-the-gathering-of-the-clouds', '2941-11-7-0-the-parley-at-the-gate', '2941-11-7-battle-of-five-armies')]

# --- the numbers a staging and the tests stand on (tests/frontGate.test.ts, docs/MODELS.md) -------

PORCH_X0, PORCH_X1 = 1.05, 5.6
BACK_Z = -6.92                  # the Mountain's face at the back of the porch
DOOR_X0, DOOR_X1 = 2.1, 4.5
DOOR_SPRING, DOOR_TOP = 1.7, 2.6
WALL_X0, WALL_X1 = 1.0, 5.6
WALL_Z0, WALL_Z1 = -4.95, -4.1
CROWN = 1.35                    # the top of the wall: a figure on it has this as its `y`
BREACH_X0, BREACH_X1 = 2.6, 4.4
CULVERT_X, CULVERT_HALF, CULVERT_H = 1.8, 0.38, 0.45
COURSE = CROWN / 6              # three courses to a part
RIVER = [(2.35, -7.0), (2.0, -6.0), (1.8, -5.0), (1.8, -4.0), (2.9, -2.7), (2.4, -1.2), (1.5, 0.5), (-0.3, 2.4),
         (-1.4, 4.4), (-1.4, 7.0)]
RIVER_Y, BED_Y = -0.04, -0.14
SILL_Y = -0.05                  # the bed under the wall: a figure on the crown stands on this plus its `y`
POOL_Y = -0.012
POOL = [(1.55, -4.12), (5.75, -4.12), (5.8, -3.4), (5.2, -2.75), (4.0, -2.5), (2.9, -2.55), (1.9, -3.0), (1.5, -3.6)]
# The way up the west bank and along the foot of the western cliff to the wall's end (ch. 15).
LEDGE = [(-3.4, 7.0), (-2.9, 4.0), (-2.2, 1.2), (-0.9, -0.8), (0.2, -2.0), (0.85, -2.9), (1.05, -3.6), (1.2, -4.05)]
RAVEN_Y = 1.5                   # the flat top of Ravenhill, where the old guard post stands
RAMP = [(-3.6, 1.35), (-2.9, 0.45), (-1.5, -0.6)]
ROAC_AT, ROAC_STONE = (-4.2, 1.0), 0.3
ARMS_AT = (-0.6, -2.3)
# The level crest of the eastern spur: x from SHELF_X to the edge, broad enough for two hosts.
SHELF_X, SHELF_Z0, SHELF_Z1, SHELF_Y = 4.9, -1.75, 1.4, 1.35
TORCHES = (1.72, 4.88)

# --- colours -----------------------------------------------------------------------------------

CRAG = lp.material('crag', '#7e776c', roughness=1.0)
CRAG_DARK = lp.material('crag_dark', '#605a50', roughness=1.0)
CRAG_WARM = lp.material('crag_warm', '#8d7c69', roughness=1.0)
FACE = lp.material('gate_face', '#958c7f', roughness=1.0)
FRAME = lp.material('gate_frame', '#b7ab97', roughness=1.0)
FRAME_DARK = lp.material('gate_frame_dark', '#6f675b', roughness=1.0)
DARK = lp.material('gate_dark', '#14100e', roughness=1.0)
PATH_STONE = lp.material('gate_path', '#b0a084', roughness=1.0)
FLAG = lp.material('gate_flag', '#9b9489', roughness=1.0)
WALL_CORE = lp.material('wall_core', '#6d655a', roughness=1.0)
WALL_STONES = [lp.material(f'wall_stone_{k}', h, roughness=1.0)
               for k, h in enumerate(('#b0a695', '#9d9384', '#bdb29f', '#a59a86'))]
RUIN = lp.material('ruin_stone', '#a39b8c', roughness=1.0)
DEAD_WOOD = lp.material('dead_wood', '#4a4038', roughness=1.0)
WITHERED = lp.material('withered', '#8f8252', roughness=1.0)
ROPE = lp.material('rope', '#c3a874', roughness=1.0)
SHAFT = lp.material('shaft', '#8a6440', roughness=0.9)
RIVER_WATER = lp.material('water_gate', '#4a7486', roughness=0.15, metallic=0.1)   # cold, under the Mountain
STEEL = lp.material('steel', '#b9bcc0', roughness=0.4, metallic=0.6)

TURF = hexc('#8d8a63')
TURF_DRY = hexc('#a59972')
STONY = hexc('#979186')
ASH = hexc('#71675d')
RIVERBED = hexc('#5f625c')
SLOPE_A = hexc('#9b9285')
SLOPE_B = hexc('#746d62')

# --- the ground ----------------------------------------------------------------------------------


def signed(poly, x, z):
    """How far (x, z) lies inside the polygon (negative outside it)."""
    inside, best = False, 1e9
    for (ax, az), (bx_, bz) in zip(poly, poly[1:] + poly[:1]):
        if (az > z) != (bz > z) and x < ax + (z - az) / (bz - az) * (bx_ - ax):
            inside = not inside
        best = min(best, polyline_dist([(ax, az), (bx_, bz)], x, z)[0])
    return best if inside else -best


def ravenhill(x, z):
    """The western spur's end: a flat top for the guard post, and the ridge running back to the edge."""
    off = math.hypot(max(-6.4 - x, 0.0, x + 3.75), max(0.75 - z, 0.0, z - 3.15))
    top_ = RAVEN_Y * (1 - smooth(0.0, 1.15, off))
    d, along = polyline_dist([(-7.2, -2.6), (-5.6, 0.9)], x, z)
    ridge = (1.9 - 0.4 * along) * (1 - smooth(0.45, 1.5, d))
    return max(top_, ridge)


def east_spur(x, z):
    """The root of the eastern spur: a low shoulder by the wall, a ridge further south."""
    d, _ = polyline_dist([(7.1, -5.8), (6.8, -2.6), (6.7, 0.0), (6.7, 2.0)], x, z)
    crest = 0.55 + 0.8 * smooth(-3.0, -1.0, z) - 1.05 * smooth(0.6, 2.2, z)
    off = math.hypot(max(SHELF_X - x, 0.0), max(SHELF_Z0 - z, 0.0, z - SHELF_Z1))
    return max(crest * (1 - smooth(0.2, 1.5, d)), SHELF_Y * (1 - smooth(0.0, 0.9, off)))


def base_height(x, z):
    hill = max(ravenhill(x, z), east_spur(x, z))
    rough = smooth(0.05, 0.4, hill) * (1 - smooth(1.2, 1.4, hill))       # broken slopes, level tops
    h = hill + (noise(x * 1.7, z * 1.7, 7) - 0.5) * 0.22 * rough
    h += (noise(x * 1.1, z * 1.1, 5) - 0.5) * 0.04
    d, along = polyline_dist(RAMP, x, z)
    k = 1 - smooth(0.35, 0.75, d)
    h = h * (1 - k) + RAVEN_Y * (1 - along) * k
    river, _ = polyline_dist(RIVER, x, z)
    bed = BED_Y + (h - BED_Y) * smooth(0.3, 0.55, river)
    pool = -0.1 * smooth(-0.05, 0.3, signed(POOL, x, z))
    low = min(h, bed, h + pool)
    # Under the wall the river's bed stands just below the water, where nobody sees it: the grid row
    # south of the wall a little lower, so the water before it still has its depth.
    if WALL_X0 - kit.STEP < x < WALL_X1 + kit.STEP and WALL_Z0 - kit.STEP < z < WALL_Z1 + kit.STEP:
        low = max(low, SILL_Y if z < WALL_Z1 else SILL_Y - 0.02)
    return low


kit.ground = kit.top = base_height
kit.DEPTH = 1.9


def staged_points():
    """Every place the stagings put a figure or a host: nothing loose is strewn on them."""
    out = []
    for path in STAGINGS:
        text = path.read_text() if path.exists() else ''
        out += [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', text)]
    return out


KEEP = staged_points()


def clear(x, z, r=0.6):
    return all(math.dist((x, z), p) > r for p in KEEP)


def ground_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.09
    n = noise(x * 0.8, z * 0.8, 17)
    h = base_height(x, z)
    c = mix(TURF, TURF_DRY, smooth(0.35, 0.75, n))
    c = mix(c, ASH, smooth(0.55, 0.78, noise(x * 0.55, z * 0.55, 23)) * 0.85)     # the dragon's desolation
    c = mix(c, STONY, smooth(0.6, 0.8, noise(x * 0.9, z * 0.9, 29)) * 0.8)
    c = mix(c, STONY, smooth(-3.6, -5.0, z) * smooth(0.0, 1.2, x))                 # the porch is bare rock
    c = mix(c, mix(SLOPE_A, SLOPE_B, noise(x * 1.4, z * 1.4, 31)), smooth(0.12, 0.6, h))
    river, _ = polyline_dist(RIVER, x, z)
    c = mix(c, RIVERBED, 1 - smooth(0.4, 0.75, river))
    c = mix(c, RIVERBED, smooth(-0.1, 0.25, signed(POOL, x, z)) * 0.6)
    return clamp_colour(c, j)


def rock_strata(y, surface, seed, x=0.0):
    """The cut face of the mountain's foot: bands of grey and warm rock."""
    j = (_hash(x * 7.3 + y * 3.1, y * 5.7, seed) - 0.5) * 0.1
    n = noise(x * 0.9, y * 3.0, seed + 2)
    c = mix(mix(SLOPE_A, STONY, n), SLOPE_B, smooth(0.2, 1.4, surface - y) * 0.7)
    if noise(x * 0.5, y * 6.0, seed + 4) > 0.72:
        c = mix(c, SLOPE_B, 0.6)
    return clamp_colour(c, j)


kit.strata = rock_strata


# --- small pieces ----------------------------------------------------------------------------------


def block(x0, x1, y0, y1, z0, z1, mat):
    bx(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), mat)


def rod(a, b, r, mat, sides=4):
    add(lp.cone(P(*a), P(*b), r, sides=sides), mat)


def sheet(points, z, mat):
    """One face with no sides, looking south."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(P(x, y, z)) for x, y in points])
    bm.normal_update()
    if bm.faces[:][0].normal.y > 0:          # Blender's -y is the site's south
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    add(bm, mat)


def level(points, y, mat):
    """One flat face at height y, from points (x, z), looking up."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(P(x, y, z)) for x, z in points])
    bm.normal_update()
    if bm.faces[:][0].normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    add(bm, mat)


def painted_part(name, bucket):
    """Pieces of many colours as one painted mesh at their stated colours (`tuned=False`, #410): a part
    the site hides is drawn as exported, so each material of it would be a draw call of its own."""
    painted = Painted(tuned=False)
    for part in bucket:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([v.co.copy() for v in face.verts], colour)
        part.bm.free()
    return finish_painted(name, painted)


# --- the Mountain ----------------------------------------------------------------------------------


def crag(x, z, rx, ry, rz, seed, mat=CRAG, lift=0.0, west=None, east=None):
    """One faceted mass of rock on the ground (or `lift` above it), its top about 1.5 `ry` over that,
    never past the tile's edge nor past `west` / `east` where it flanks the porch."""
    rnd = lp.seeded(seed)
    rot = Euler((rnd.uniform(-0.18, 0.18), rnd.uniform(-0.18, 0.18), rnd.uniform(0, 3))).to_matrix()
    bm = lp.blob(P(x, lift + ry * 0.5, z), (rx, rz, ry), subdiv=1, rotation=rot)
    lp.jitter(bm, min(rx, ry, rz) * 0.18, seed)
    edge = kit.HALF - 0.01
    lo, hi = west if west is not None else -edge, east if east is not None else edge
    for v in bm.verts:
        v.co.x, v.co.y = max(lo, min(hi, v.co.x)), max(-edge, min(edge, v.co.y))
        v.co.z = max(v.co.z, -0.2)
    add(bm, mat)


def mountain():
    """The face behind the porch with the great door in it, and the crags that close it in."""
    arch = [(DOOR_X0, DOOR_SPRING)]
    mid, half = (DOOR_X0 + DOOR_X1) / 2, (DOOR_X1 - DOOR_X0) / 2
    arch += [(mid - half * math.cos(math.pi * k / 10), DOOR_SPRING + (DOOR_TOP - DOOR_SPRING) * math.sin(math.pi * k / 10))
             for k in range(1, 10)]
    arch += [(DOOR_X1, DOOR_SPRING)]
    crest = [(6.1, 2.9), (5.3, 3.35), (4.4, 3.15), (3.4, 3.55), (2.4, 3.2), (1.6, 3.45), (0.5, 3.0), (-0.4, 2.7)]
    sheet([(-0.4, -0.2), (DOOR_X0, -0.2), *arch, (DOOR_X1, -0.2), (6.1, -0.2), *crest], BACK_Z, FACE)
    sheet([(DOOR_X0, -0.2), (DOOR_X1, -0.2), (DOOR_X1, DOOR_TOP), (DOOR_X0, DOOR_TOP)], BACK_Z - 0.06, DARK)
    # the carved frame: two jambs and a ring of voussoirs, a keystone at the crown
    for x in (DOOR_X0 - 0.13, DOOR_X1 + 0.13):
        for k in range(6):
            y = DOOR_SPRING * k / 6
            block(x - 0.14, x + 0.14, y + 0.01, y + DOOR_SPRING / 6, BACK_Z - 0.05, BACK_Z + 0.08,
                  FRAME if k % 2 else FRAME_DARK)
        block(x - 0.18, x + 0.18, DOOR_SPRING, DOOR_SPRING + 0.12, BACK_Z - 0.05, BACK_Z + 0.1, FRAME)
    for k, ((ax, ay), (bx_, by)) in enumerate(zip(arch, arch[1:])):
        def out(x, y):
            dx, dy = x - mid, (y - DOOR_SPRING) * 1.6
            d = math.hypot(dx, dy) or 1.0
            return x + dx / d * 0.26, y + dy / d * 0.26
        pts = [(ax, ay), (bx_, by), out(bx_, by), out(ax, ay)]
        bm = bmesh.new()
        front = [bm.verts.new(P(x, y, BACK_Z + 0.07)) for x, y in pts]
        back = [bm.verts.new(P(x, y, BACK_Z - 0.03)) for x, y in pts]
        bm.faces.new(front)
        for i in range(4):
            n = (i + 1) % 4
            bm.faces.new((front[i], back[i], back[n], front[n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        add(bm, FRAME if k % 2 else FRAME_DARK)
    bx((mid, DOOR_TOP + 0.2, BACK_Z + 0.06), (0.3, 0.42, 0.1), FRAME, taper=1.25)
    # the rock over the door, kept back from the face
    for k in range(11):
        x = 0.7 + 0.52 * k
        crag(x, -6.95, 0.48, 0.3 + 0.18 * noise(k, 2, 5), 0.18, 40 + k, CRAG if k % 3 else CRAG_WARM, lift=2.95)
    # the Mountain going on up behind: tall masses on the far edge, where nothing is hidden by them
    for k, (x, ry, lift) in enumerate(((0.75, 1.3, 2.6), (2.2, 0.95, 3.6), (3.4, 1.35, 3.8), (4.6, 1.0, 3.6),
                                       (5.8, 1.4, 2.5))):
        crag(x, -6.85, 0.95, ry, 0.3, 50 + k, (CRAG_DARK, CRAG, CRAG_WARM)[k % 3], lift=lift)
    # the western cliff: high at the back, stepping down to the wall's end
    for k, (x, z, rx, ry, rz) in enumerate((
            (-1.2, -6.8, 0.8, 1.5, 0.5), (-0.1, -6.5, 0.9, 2.0, 0.8), (0.4, -5.6, 0.7, 1.7, 0.8),
            (0.5, -4.8, 0.55, 1.2, 0.55), (0.55, -4.35, 0.48, 0.95, 0.35), (-0.3, -5.5, 0.6, 1.0, 0.7))):
        crag(x, z, rx, ry, rz, 60 + k, (CRAG, CRAG_WARM, CRAG_DARK)[k % 3], east=1.02)
    # the eastern side: lower by the wall, so the valley and the porch are seen
    for k, (x, z, rx, ry, rz) in enumerate((
            (6.35, -6.4, 0.75, 1.8, 0.7), (6.3, -5.4, 0.7, 1.35, 0.65), (6.1, -4.65, 0.55, 1.0, 0.5),
            (6.05, -4.25, 0.5, 0.75, 0.3), (6.8, -5.9, 0.4, 1.0, 0.8))):
        crag(x, z, rx, ry, rz, 80 + k, (CRAG, CRAG_DARK, CRAG_WARM)[k % 3], west=5.6)


def torches():
    """Two torches either side of the door: the lamps a scene's evening lights."""
    for x in TORCHES:
        rod((x, 1.35, BACK_Z), (x, 1.62, BACK_Z + 0.14), 0.035, IRON)
        bl((x, 1.66, BACK_Z + 0.15), (0.065, 0.11, 0.065), GLOW_LAMP, subdiv=0)


# --- the water, the ways and the porch floor -----------------------------------------------------


def water():
    """The River Running, still: from inside the door, under the wall and away down the valley."""
    pts = resample(RIVER, 0.3)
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
    """What is walked on: the path up the west bank, the ramp to Ravenhill and the porch's paving."""
    into(walk_parts)
    strip(resample(LEDGE, 0.2), 0.3, PATH_STONE, lift=0.02, wobble=0.12)
    strip(resample(RAMP + [(-0.95, -0.75)], 0.2), 0.3, PATH_STONE, lift=0.03, wobble=0.1)
    level([(2.85, -6.9), (PORCH_X1, -6.9), (PORCH_X1, WALL_Z0), (2.85, WALL_Z0)], 0.012, FLAG)
    out_of()


# --- the wall ------------------------------------------------------------------------------------


def courses(x0, x1, first, count, seed):
    """The face stones of `count` courses between x0 and x1, from course `first` up, over a dark core."""
    rnd = lp.seeded(seed)
    for c in range(first, first + count):
        y0, y1 = c * COURSE, (c + 1) * COURSE
        x = x0
        while x < x1 - 1e-6:
            w = rnd.uniform(0.3, 0.52) * (0.55 if x == x0 and c % 2 else 1.0)
            end = x1 if x1 - (x + w) < 0.18 else x + w
            open_ = c < 2 and x < CULVERT_X + CULVERT_HALF - 0.01 and end > CULVERT_X - CULVERT_HALF + 0.01
            for a, b in ([(x, CULVERT_X - CULVERT_HALF), (CULVERT_X + CULVERT_HALF, end)] if open_ else [(x, end)]):
                if b - a > 0.06:
                    block(a + 0.008, b - 0.008, max(y0, 0.0) + 0.006, y1 - 0.006, WALL_Z1 - 0.12,
                          WALL_Z1 - rnd.uniform(0.0, 0.03), WALL_STONES[rnd.randrange(4)])
            x = end


def core(x0, x1, y0, y1):
    block(x0, x1, y0, y1, WALL_Z0 + 0.02, WALL_Z1 - 0.04, WALL_CORE)


def caps(x0, x1, seed):
    rnd = lp.seeded(seed)
    x = x0
    while x < x1 - 1e-6:
        w = rnd.uniform(0.36, 0.55)
        end = x1 if x1 - (x + w) < 0.2 else x + w
        block(x + 0.008, end - 0.008, CROWN - 0.1, CROWN, WALL_Z0, WALL_Z1, WALL_STONES[rnd.randrange(4)])
        x = end


def wall():
    """The wall in four parts. The west flank has the culvert: a low arch the river runs out of."""
    a, b = CULVERT_X - CULVERT_HALF, CULVERT_X + CULVERT_HALF
    mid = 3 * COURSE

    lower = []
    into(lower)
    core(WALL_X0, a, -0.18, mid)
    core(b, BREACH_X0, -0.18, mid)
    core(a, b, CULVERT_H, mid)
    for x, sign in ((a, 1), (b, -1)):               # the shoulders of the arch
        sheet([(x, CULVERT_H - 0.2), (x + sign * 0.2, CULVERT_H), (x, CULVERT_H)], WALL_Z1 - 0.02, WALL_CORE)
    core(BREACH_X1, WALL_X1, -0.18, mid)
    courses(WALL_X0, BREACH_X0, 0, 3, 11)
    courses(BREACH_X1, WALL_X1, 0, 3, 12)
    out_of()

    upper = []
    into(upper)
    for x0, x1, seed in ((WALL_X0, BREACH_X0, 13), (BREACH_X1, WALL_X1, 14)):
        core(x0, x1, mid, CROWN - 0.04)
        courses(x0, x1, 3, 3, seed)
        caps(x0, x1, seed + 10)
    out_of()

    low = []
    into(low)
    core(BREACH_X0, BREACH_X1, -0.18, mid)
    courses(BREACH_X0, BREACH_X1, 0, 3, 15)
    out_of()

    up = []
    into(up)
    core(BREACH_X0, BREACH_X1, mid, CROWN - 0.04)
    courses(BREACH_X0, BREACH_X1, 3, 3, 16)
    caps(BREACH_X0, BREACH_X1, 26)
    out_of()

    return [painted_part('sink-wall-lower', lower), painted_part('sink-wall-crown', upper),
            painted_part('sink-breach-low', low), painted_part('sink-breach-up', up)]


def rubble():
    """The stones of the middle thrown down into the pool."""
    fallen = []
    into(fallen)
    rnd = lp.seeded(91)
    heart = [(x, z) for x in (3.15, 3.42, 3.68, 3.92) for z in (-3.86, -3.66, -3.48)]
    for k in range(34):
        if k < len(heart):                                  # the middle of the heap, stone by stone
            x, z = (c + rnd.uniform(-0.04, 0.04) for c in heart[k])
            y, r, squash = rnd.uniform(0.02, 0.09), rnd.uniform(0.17, 0.19), 0.8   # round: no gaps between
        else:                                               # and what rolled out of it
            x, z = rnd.uniform(BREACH_X0 + 0.1, BREACH_X1 - 0.1), rnd.uniform(WALL_Z1 + 0.22, -3.25)
            near = 1 - (z - WALL_Z1) / 0.9                  # heaped against the foot of the wall
            r = rnd.uniform(0.1, 0.17)
            y = -0.02 + 0.14 * max(0.0, near) * rnd.random()
            squash = 0.55
        rock((x, y, z), r, 500 + k, mat=WALL_STONES[k % 4], moss=False, squash=squash)
    out_of()
    return painted_part('sink-rubble', fallen)


def pool():
    """The river dammed against the wall."""
    bucket = []
    into(bucket)
    level(POOL, POOL_Y, RIVER_WATER)
    out_of()
    return lp.finish('sink-pool', bucket)


def weapons():
    """The arms the parley's party lays down at the foot of the way: spears, swords and bows."""
    bucket = []
    into(bucket)
    rnd = lp.seeded(33)
    ax, az = ARMS_AT

    def lay(length, turn):
        x, z = ax + rnd.uniform(-0.25, 0.25), az + rnd.uniform(-0.3, 0.3)
        dx, dz = math.cos(turn) * length / 2, math.sin(turn) * length / 2
        return (x - dx, base_height(x - dx, z - dz) + 0.035, z - dz), (x + dx, base_height(x + dx, z + dz) + 0.045, z + dz)

    for k in range(5):                                      # spears
        a, b = lay(1.25, 2.3 + rnd.uniform(-0.2, 0.2))       # along the way, not across it
        rod(a, b, 0.02, SHAFT)
        rod(b, (b[0] + (b[0] - a[0]) * 0.13, b[1], b[2] + (b[2] - a[2]) * 0.13), 0.04, STEEL)
    for k in range(4):                                      # swords
        a, b = lay(0.6, -0.6 + rnd.uniform(-0.5, 0.5))
        rod(b, a, 0.028, STEEL)
        rod(a, (a[0] - (b[0] - a[0]) * 0.22, a[1], a[2] - (b[2] - a[2]) * 0.22), 0.028, WOOD_DARK)
        bx((a[0], a[1], a[2]), (0.04, 0.035, 0.18), BRASS, rot=-math.atan2(b[2] - a[2], b[0] - a[0]))
    for k in range(2):                                      # bows
        a, b = lay(0.8, 2.3 + 0.4 * k)
        mid = ((a[0] + b[0]) / 2 + 0.14, a[1], (a[2] + b[2]) / 2 + 0.1)
        rod(a, mid, 0.022, WOOD_DARK)
        rod(mid, b, 0.022, WOOD_DARK)
        rod(a, b, 0.006, CLOTH, sides=3)
    out_of()
    return painted_part('sink-weapons', bucket)


def rope():
    """The knotted rope down the wall by the ledge."""
    bucket = []
    into(bucket)
    x, z = 1.15, WALL_Z1 + 0.035
    rod((x, CROWN - 0.02, WALL_Z1 - 0.1), (x, CROWN + 0.02, z), 0.022, ROPE)
    rod((x, CROWN + 0.02, z), (x, 0.08, z + 0.02), 0.022, ROPE)
    for k in range(1, 6):
        bl((x, CROWN - k * 0.23, z + 0.01), (0.045, 0.04, 0.045), ROPE, subdiv=0)
    out_of()
    return painted_part('sink-rope', bucket)


# --- Ravenhill, the spurs and what is left of the valley -------------------------------------------


def guard_post():
    """The old watch post: broken walls on the far sides of the hill's top, and a flat stone for Roäc."""
    rnd = lp.seeded(47)
    for (ax, az), (bx_, bz) in (((-6.35, 0.7), (-4.9, 0.6)), ((-6.45, 0.85), (-6.45, 2.6))):
        n = max(1, round(math.dist((ax, az), (bx_, bz)) / 0.3))
        turn = -math.atan2(bz - az, bx_ - ax)
        for k in range(n):
            t = (k + 0.5) / n
            x, z = ax + (bx_ - ax) * t, az + (bz - az) * t
            h = 0.22 + 0.45 * noise(k * 1.7, az * 3.0, 61) + (0.25 if k in (0, 1) else 0.0)
            y = base_height(x, z)
            bx((x, y + h / 2 - 0.05, z), (0.3, h + 0.1, 0.24), RUIN if k % 3 else CRAG_WARM, rot=turn)
    x, z = ROAC_AT
    pts = [(math.cos(2 * math.pi * k / 7) * (0.3 + 0.05 * (k % 2)), math.sin(2 * math.pi * k / 7) * (0.25 + 0.03 * (k % 3)))
           for k in range(7)]
    bm = bmesh.new()
    y = base_height(x, z)
    low = [bm.verts.new(P(x + a * 1.15, y - 0.12, z + b * 1.15)) for a, b in pts]
    high = [bm.verts.new(P(x + a, RAVEN_Y + ROAC_STONE, z + b)) for a, b in pts]
    bm.faces.new(high)
    for k in range(7):
        n_ = (k + 1) % 7
        bm.faces.new((low[k], low[n_], high[n_], high[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, RUIN)
    for k in range(9):                                        # fallen blocks on the slope below
        x, z = rnd.uniform(-6.7, -4.0), rnd.uniform(3.45, 4.2)
        if clear(x, z, 0.5):
            rock((x, base_height(x, z) + 0.05, z), rnd.uniform(0.09, 0.17), 600 + k, mat=RUIN, moss=False)


def outcrops():
    """Rock breaking out of the two spurs."""
    for k, (x, z, r) in enumerate((
            (-6.75, -2.0, 0.3), (-6.7, -0.6, 0.35), (-6.0, -0.8, 0.22), (-5.0, -0.1, 0.2), (-6.7, 3.6, 0.3),
            (-4.6, 3.75, 0.24), (6.75, -2.3, 0.28), (6.55, 1.7, 0.22), (6.75, -3.4, 0.25), (-6.6, -5.9, 0.35),
            (-6.3, -6.7, 0.45))):
        if clear(x, z, 0.5):
            edge = kit.HALF - 1.35 * r                   # a jittered rock reaches past its radius
            x, z = max(-edge, min(edge, x)), max(-edge, min(edge, z))
            rock((x, base_height(x, z) + r * 0.2, z), r, 300 + k, mat=CRAG if k % 3 else CRAG_DARK, moss=False)


def ruins():
    """Broken footings at the valley's mouth toward Dale."""
    for x, z, w, turn in ((-5.9, 5.5, 1.1, 0.3), (-5.4, 6.2, 0.8, 1.85), (-4.7, 5.6, 0.5, 0.35), (-6.4, 6.4, 0.6, 0.2)):
        for k in range(3):
            t = (k - 1) * w / 3
            px_, pz = x + math.cos(turn) * t, z + math.sin(turn) * t
            h = 0.12 + 0.22 * noise(k * 2.1, x * 3.0, 67)
            bx((px_, base_height(px_, pz) + h / 2 - 0.04, pz), (w / 3 - 0.02, h + 0.08, 0.2), RUIN, rot=-turn)


def banks():
    """Stones along the water's edge, so the river's banks are not two ruled lines."""
    rnd = lp.seeded(53)
    pts = resample(RIVER, 0.42)
    for k, ((x, z), (x1, z1)) in enumerate(zip(pts, pts[1:])):
        if z < -2.4:                                             # the porch and the pool have their own edges
            continue
        dx, dz = x1 - x, z1 - z
        length = math.hypot(dx, dz) or 1.0
        for side in (-1, 1):
            off = rnd.uniform(0.44, 0.58)
            px_, pz = x - dz / length * off * side, z + dx / length * off * side
            r = rnd.uniform(0.05, 0.11)
            if rnd.random() < 0.6 and clear(px_, pz, 0.5) and abs(pz) < 6.85 and polyline_dist(LEDGE, px_, pz)[0] > 0.5:
                rock((px_, base_height(px_, pz) + r * 0.1, pz), r, 800 + 2 * k + side, mat=CRAG if k % 3 else CRAG_DARK,
                     moss=False, squash=0.6)


def waste():
    """Dead stumps, stones and the last withered grass: nothing tall where the hosts stand."""
    rnd = lp.seeded(71)
    placed = 0
    for k in range(600):
        x, z = rnd.uniform(-6.6, 6.6), rnd.uniform(-4.5, 6.6)
        if (not clear(x, z, 0.7) or polyline_dist(RIVER, x, z)[0] < 0.75 or polyline_dist(LEDGE, x, z)[0] < 0.55
                or polyline_dist(RAMP, x, z)[0] < 0.6 or signed(POOL, x, z) > -0.4 or math.dist((x, z), ARMS_AT) < 0.9
                or base_height(x, z) > 1.2):
            continue
        y = base_height(x, z)
        if placed % 6 == 0 and (abs(x) > 4.0 or z > 4.0):        # a burnt stump, at the edges only
            rod((x, y - 0.04, z), (x + rnd.uniform(-0.06, 0.06), y + rnd.uniform(0.2, 0.42), z), 0.06, DEAD_WOOD, sides=5)
            rod((x, y + 0.14, z), (x + rnd.uniform(-0.18, 0.18), y + 0.3, z + rnd.uniform(-0.18, 0.18)), 0.022,
                DEAD_WOOD, sides=3)
        elif placed % 3 == 0:
            r = rnd.uniform(0.05, 0.1)
            rock((x, y + r * 0.1, z), r, 700 + k, mat=CRAG if k % 2 else CRAG_WARM, moss=False)
        else:
            for i in range(2):
                add(lp.cone(P(x + i * 0.07, y - 0.02, z), P(x + i * 0.07 + rnd.uniform(-0.05, 0.05), y + rnd.uniform(0.08, 0.15), z),
                            0.04, sides=3), WITHERED)
        placed += 1
        if placed >= 90:
            break


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'front-gate.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    objs = [terrain(ground_colour, tuned=False), plinth()]
    mountain()
    torches()
    water()
    ways()
    guard_post()
    outcrops()
    ruins()
    banks()
    waste()

    decor = lp.finish('front-gate', kit.parts)
    switched = [*wall(), rubble(), pool(), weapons(), rope()]
    objs += [walk_object(), decor, *switched]
    tris = triangles(objs)
    objs += [empty(f'fx-lamp-{k}', (x, 1.68, BACK_Z + 0.35)) for k, x in enumerate(TORCHES)]

    print(f'front-gate: {tris} triangles')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
