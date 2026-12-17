"""The secret door of the Lonely Mountain: the hidden bay on its western side, a whole diorama tile (#277).

    blender --background --python scripts/models/blender/erebor_door.py -- [--out out/models/secret-door.glb] [--blend <path>]

Writes the raw export (default `out/models/secret-door.glb`); `npm run model:pack` compresses it
into `assets/kits/erebor/secret-door.glb`, which `the-secret-door` names as its `set:`.

Our own design, from The Hobbit, chapter 11, and the scene brief at the top of that event's
`staging.yaml`: a bay of grass high on the Mountain's side, a smooth flat wall at its back with no
sign of a door, a grey stone in the grass where the thrush knocks, a narrow path in from the camp
below, and the mountain's burnt flanks falling away to the west and south.

  * Walls stand tall at the back (north) and the far (west) side; the camera looks in from the
    south-east, so those two sides have only low rocks.
  * The door is three feet by five (ch. 11): `sink-door-shut`, `-a1`, `-a2` and `-open` are the one
    leaf at 0, 18, 38 and 78 degrees inward. A staging shows one at a time, swapping them in an
    instant (two keys at one t), and the four parts all start shown, so it keys the other three away
    from t = 0. No node is named `door*`: the site swings those open for whoever walks up, and the
    company picks at this wall for days before the key turns.
  * A low step of rock off to the west, where Bilbo sits looking out while the others try the wall.
  * `sink-pick-<dwarf>` are the picks lying at the wall, one a striker, shown while he has none.
  * `sink-flake` covers the keyhole; `burn-ray` is the last light of Durin's Day: the ray on the
    wall and the ember rim round the keyhole (`glow-fire`), with `fx-fire-ray` in front of the wall.
    Key it 0 or 1 only: a flame grows from its foot, so a half-burnt ray would miss the keyhole.
  * Behind the leaf, a short dark tunnel.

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
STAGING = ROOT / 'content' / 'events' / 'third-age' / '2941-10-1-the-secret-door' / 'staging.yaml'

# --- the numbers a staging and the tests stand on (tests/secretDoor.test.ts, docs/MODELS.md) ------

WALL_Z = -4.8                  # the smooth wall's face
WALL_W, WALL_E = -3.2, 3.6     # where it ends and the crags take over
WALL_H = 3.0
DOOR_X0, DOOR_X1 = 0.05, 0.8   # hinge on the east jamb: the swung leaf turns its back on the camera
DOOR_H = 1.2
LEAF_T = 0.1
LAP = 0.03                     # how far the leaf reaches behind the doorway's edges, so no hairline shows round it
ANGLES = {'shut': 0, 'a1': 18, 'a2': 38, 'open': 78}
KEYHOLE = (0.23, 0.72)         # x, y on the face, by the free edge
STONE_AT = (-1.1, -2.9)
STONE_TOP = 0.32
STEP_AT = (-3.7, 0.9)          # Bilbo's step, off to the west of the door, long north to south
STEP_TOP = 0.2
# x, z and heading of each pick where it lies: in front of its striker, clear of the door and of the
# places where anybody stands
PICKS = {'thorin': (-0.62, -4.5, 0.12), 'dwalin': (-2.42, -4.5, -0.15), 'gloin': (1.97, -4.5, 0.15)}
PATH = [(5.3, 7.0), (5.0, 5.7), (4.2, 4.4), (3.0, 3.2)]

# --- colours -----------------------------------------------------------------------------------

SMOOTH = lp.material('smooth_rock', '#8f8a84', roughness=1.0)     # the wall, the flake and every leaf
CRAG = lp.material('crag', '#7b756d', roughness=1.0)
CRAG_DARK = lp.material('crag_dark', '#5d584f', roughness=1.0)
CRAG_WARM = lp.material('crag_warm', '#8a7a68', roughness=1.0)
DARK = lp.material('tunnel_dark', '#14100e', roughness=1.0)
KEY_DARK = lp.material('keyhole_dark', '#171210', roughness=1.0)
THRUSH_STONE = lp.material('thrush_stone', '#a9a7a1', roughness=1.0)
SCRUB = lp.material('scrub', '#6e5c3c', roughness=1.0)
HEATHER = lp.material('heather', '#7a6a55', roughness=1.0)
STEP_ROCK = lp.material('step_rock', '#948d82', roughness=1.0)
# The band of light, three see-through layers from a wide faint one to a narrow core: (name, colour,
# opacity, half-width at the high end, half-width at the keyhole).
RAY = [('glow-fire-ray-outer', '#e0301c', 0.14, 0.30, 0.17), ('glow-fire-ray-mid', '#e84026', 0.18, 0.19, 0.11),
       ('glow-fire-ray-core', '#f45a34', 0.26, 0.08, 0.05)]
RIM = glow('glow-fire-keyhole', '#ff4a26', 0.75)

# --- the ground ----------------------------------------------------------------------------------

BAY = (-5.0, 5.3, WALL_Z - 1.0, 4.4)   # x0, x1, z0, z1 of the level floor (the wall stands on its back)
LOW = -1.25                            # the slopes outside it


def outside(x, z):
    """How far (x, z) lies outside the bay, with its corners rounded."""
    x0, x1, z0, z1 = BAY
    dx = max(x0 - x, 0.0, x - x1)
    dz = max(z0 - z, 0.0, z - z1)
    return math.hypot(dx, dz)


def path_height(x, z):
    """The path climbs from the slope to the bay: its height at the nearest point along it."""
    _, along = polyline_dist(PATH, x, z)
    return LOW * 0.85 * (1 - smooth(0.0, 0.72, along))


def base_height(x, z):
    d = outside(x, z)
    flat = (noise(x * 1.1, z * 1.1, 5) - 0.5) * 0.05 * smooth(0.6, 1.4, math.dist((x, z), STONE_AT))
    h = flat + LOW * smooth(0.0, 1.1, d) + (noise(x * 1.7, z * 1.7, 7) - 0.5) * 0.35 * smooth(0.3, 1.2, d)
    pd, _ = polyline_dist(PATH, x, z)
    k = 1 - smooth(0.55, 1.15, pd)
    return h * (1 - k) + path_height(x, z) * k


kit.ground = kit.top = base_height
kit.DEPTH = 1.9


def staged_points():
    """Every place the staging puts a figure: nothing loose is strewn on them."""
    text = STAGING.read_text() if STAGING.exists() else ''
    return [(float(a), float(b)) for a, b in re.findall(r'x: (-?[\d.]+), z: (-?[\d.]+)', text)]


KEEP = staged_points()


def clear(x, z, r=0.6):
    return all(math.dist((x, z), p) > r for p in KEEP)


TURF = hexc('#93a862')
TURF_DRY = hexc('#aea46c')
STONY = hexc('#9d988c')
ROCK_A = hexc('#a7a093')
ROCK_B = hexc('#7f786e')
ASH = hexc('#6a5f55')
PATH_C = hexc('#b9a98a')


def ground_colour(x, z, seed):
    j = (_hash(x * 3.3, z * 2.9, seed) - 0.5) * 0.09
    n = noise(x * 0.8, z * 0.8, 17)
    d = outside(x, z)
    c = mix(TURF, TURF_DRY, smooth(0.35, 0.75, n))
    c = mix(c, STONY, smooth(0.62, 0.8, noise(x * 0.9, z * 0.9, 29)) * 0.8)
    c = mix(c, STONY, smooth(-3.2, -4.4, z))                      # bare under the wall
    c = mix(c, mix(ROCK_A, ROCK_B, n), smooth(0.0, 0.35, d))      # the lip is rock
    c = mix(c, ASH, smooth(0.45, 1.1, d))                         # and the slopes below are burnt
    pd, _ = polyline_dist(PATH, x, z)
    c = mix(c, PATH_C, (1 - smooth(0.35, 0.6, pd)) * smooth(0.1, 1.5, math.dist((x, z), PATH[-1])))
    return clamp_colour(c, j)


def rock_strata(y, surface, seed, x=0.0):
    """The cut face of the mountain: bands of grey and warm rock, never earth."""
    j = (_hash(x * 7.3 + y * 3.1, y * 5.7, seed) - 0.5) * 0.1
    n = noise(x * 0.9, y * 3.0, seed + 2)
    c = mix(mix(ROCK_A, STONY, n), ROCK_B, smooth(0.2, 1.4, surface - y) * 0.7)
    if noise(x * 0.5, y * 6.0, seed + 4) > 0.72:
        c = mix(c, ROCK_B, 0.6)
    return clamp_colour(c, j)


kit.strata = rock_strata


# --- the wall ------------------------------------------------------------------------------------


def block(x0, x1, y0, y1, z0, z1, mat):
    bx(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), mat)


# The top of the face, from the east end back to the west: broken rock, never a ruled line.
CREST = [(3.6, 2.75), (3.0, 3.15), (2.3, 2.85), (1.5, 3.25), (0.6, 2.95), (-0.3, 3.2), (-1.2, 2.9), (-2.0, 3.25),
         (-2.7, 3.05), (-3.2, 3.2)]


def wall():
    """The smooth face with its doorway, the rock behind it and the tunnel cut into that rock. The face is
    one bare face (the doorway a notch in its foot): slabs set side by side draw a line up the wall from
    each jamb, and a slab's own jamb shows through the shut leaf, either way a door for anyone to see."""
    face_back = WALL_Z - 0.03                        # the rock behind starts just short of the face
    in_w, in_e = DOOR_X0 - 0.1, DOOR_X1 + 0.15      # the tunnel is wider than the leaf it takes in
    deep, lintel = WALL_Z - 1.6, DOOR_H + 0.15
    low = -0.1
    sheet([(WALL_W, low), (DOOR_X0, low), (DOOR_X0, DOOR_H), (DOOR_X1, DOOR_H), (DOOR_X1, low), (WALL_E, low), *CREST],
          WALL_Z, SMOOTH)
    back = min(y for _, y in CREST) - 0.05
    block(WALL_W, in_w, low, back, -7.0, face_back, CRAG)
    block(in_e, WALL_E, low, back, -7.0, face_back, CRAG)
    block(in_w, in_e, lintel, back, -7.0, face_back, CRAG)
    block(in_w, in_e, low, lintel, -7.0, deep, DARK)
    for x0, x1 in ((in_w, in_w + 0.02), (in_e - 0.02, in_e)):     # the tunnel's sides and roof, unlit rock
        block(x0, x1, 0.0, lintel, deep, face_back, DARK)
    block(in_w, in_e, lintel - 0.02, lintel, deep, face_back, DARK)
    block(in_w, in_e, -0.02, 0.012, deep, face_back, DARK)


def prism(points, z_front, z_back, mat):
    """A closed slab whose face is the polygon `points` (x, y), from z_front back to z_back."""
    bm = bmesh.new()
    front = [bm.verts.new(P(x, y, z_front)) for x, y in points]
    back = [bm.verts.new(P(x, y, z_back)) for x, y in points]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    for k in range(len(points)):
        n = (k + 1) % len(points)
        bm.faces.new((front[k], back[k], back[n], front[n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, mat)


def turned(angle):
    """A point of the shut door, swung `angle` degrees inward about the east jamb."""
    a = math.radians(angle)

    def move(co):
        dx, dz = co.x - DOOR_X1, -co.y - WALL_Z
        x, z = DOOR_X1 + dx * math.cos(a) - dz * math.sin(a), WALL_Z + dx * math.sin(a) + dz * math.cos(a)
        return P(x, co.z, z)
    return move


def ring_points(cx, cy, r, n=10):
    return [(cx + math.cos(2 * math.pi * k / n) * r, cy + math.sin(2 * math.pi * k / n) * r) for k in range(n)]


def sheet(points, z, mat):
    """One face with no sides, looking south."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(P(x, y, z)) for x, y in points])
    bm.normal_update()
    if bm.faces[:][0].normal.y > 0:          # Blender's -y is the site's south
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    add(bm, mat)


def leaf(flush=False):
    """The door's own pieces: the wall's rock with a keyhole in it, built shut. `flush` is the shut door:
    a bare face a hair proud of the wall, lapping the doorway's edges. A slab's own sides, however thin,
    catch the light as a line round the door; the swung leaves are slabs, seen from their sides."""
    parts = []
    into(parts)
    edge = [(DOOR_X0 - LAP, 0.0), (DOOR_X1 + LAP, 0.0), (DOOR_X1 + LAP, DOOR_H + LAP), (DOOR_X0 - LAP, DOOR_H + LAP)]
    if flush:
        sheet(edge, WALL_Z + 0.008, SMOOTH)     # under 8 mm the jamb's edge showed through at the site's camera
    else:
        prism([(DOOR_X0, 0.0), (DOOR_X1, 0.0), (DOOR_X1, DOOR_H), (DOOR_X0, DOOR_H)], WALL_Z, WALL_Z - LEAF_T, SMOOTH)
    kx, ky = KEYHOLE
    prism(ring_points(kx, ky + 0.01, 0.04), WALL_Z + 0.012, WALL_Z - 0.01, KEY_DARK)
    prism([(kx - 0.012, ky), (kx + 0.012, ky), (kx + 0.028, ky - 0.085), (kx - 0.028, ky - 0.085)],
          WALL_Z + 0.012, WALL_Z - 0.01, KEY_DARK)
    out_of()
    return parts


def painted_part(name, parts, move=None):
    """Parts of many colours as one painted mesh at their stated colours (`tuned=False`, #410): a part
    the site hides is drawn as exported, so each material of it would be a draw call of its own."""
    painted = Painted(tuned=False)
    for part in parts:
        colour = tuple(part.mat.diffuse_color[:3])
        for face in part.bm.faces:
            painted.face([move(v.co) if move else v.co.copy() for v in face.verts], colour)
    return finish_painted(name, painted)


def flake():
    """A scale of the same rock over the keyhole, ragged at the edge."""
    kx, ky = KEYHOLE
    pts = [(-0.15, -0.14), (0.02, -0.19), (0.14, -0.1), (0.16, 0.06), (0.04, 0.16), (-0.11, 0.12), (-0.17, -0.02)]
    bucket = []
    into(bucket)
    sheet([(kx + x, ky + y) for x, y in pts], WALL_Z + 0.05, SMOOTH)     # well forward (depth is coarse here); no sides to dot its outline
    out_of()
    obj = painted_part('sink-flake', bucket)
    # One-sided: the shadow pass draws back faces, so the sun on the wall casts nothing of it round the keyhole.
    mat = obj.data.materials[0].copy()
    mat.use_backface_culling = True
    obj.data.materials[0] = mat
    return obj


def ray():
    """The last light: a soft see-through band across the wall from high in the west down to the keyhole,
    and the ember rim round the hole. Both are fire, so they are there only while the staging says."""
    kx, ky = KEYHOLE
    bucket = []
    into(bucket)
    z = WALL_Z + 0.014
    (x0, y0) = (-2.65, 2.65)
    short = 0.07 / math.hypot(kx - x0, ky - y0)            # it ends on the rim, and the hole stays dark
    (x1, y1) = (kx + (x0 - kx) * short, ky + (y0 - ky) * short)
    length = math.hypot(x1 - x0, y1 - y0)
    nx, ny = -(y1 - y0) / length, (x1 - x0) / length              # across the band
    for k, (name, colour, alpha, high, low) in enumerate(RAY):
        mat = glow(name, colour, 0.25)
        mat.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = alpha
        mat.surface_render_method = 'BLENDED'
        sheet([(x0 + nx * high, y0 + ny * high), (x0 - nx * high, y0 - ny * high),
               (x1 - nx * low, y1 - ny * low), (x1 + nx * low, y1 + ny * low)], z + 0.001 * k, mat)
    for k, (a, b) in enumerate(zip(ring_points(kx, ky - 0.015, 0.1), ring_points(kx, ky - 0.015, 0.1)[1:] + ring_points(kx, ky - 0.015, 0.1)[:1])):
        inner = ring_points(kx, ky - 0.015, 0.065)
        prism([inner[k], a, b, inner[(k + 1) % len(inner)]], WALL_Z + 0.017, WALL_Z + 0.013, RIM)
    out_of()
    return lp.finish('burn-ray', bucket)


# --- the crags, the stone and what lies about ------------------------------------------------------


def crag(x, z, rx, ry, rz, seed, mat=CRAG, lift=0.0):
    """One faceted mass of rock standing on the ground (or `lift` above it)."""
    rnd = lp.seeded(seed)
    rot = Euler((rnd.uniform(-0.25, 0.25), rnd.uniform(-0.25, 0.25), rnd.uniform(0, 3))).to_matrix()
    y = base_height(x, z) + lift
    bm = lp.blob(P(x, y + ry * 0.55, z), (rx, rz, ry), subdiv=1, rotation=rot)
    lp.jitter(bm, min(rx, ry, rz) * 0.22, seed)
    edge = kit.HALF - 0.02
    for v in bm.verts:                    # never past the tile's edge, nor below its cut sides
        v.co.x, v.co.y = max(-edge, min(edge, v.co.x)), max(-edge, min(edge, v.co.y))
        v.co.z = max(v.co.z, 0.02 - kit.DEPTH)
    add(bm, mat)


def crags():
    # the crown of the wall: jagged rock over the smooth face, kept back from its plane
    for k in range(13):
        x = -3.2 + 0.56 * k
        crag(x, -5.55 - 0.45 * (k % 2), 0.55, 0.45 + 0.35 * noise(k, 1, 3), 0.55, 40 + k,
             CRAG if k % 3 else CRAG_WARM, lift=WALL_H - 0.4)
    # the north-east shoulder, and the great north-west crag the bay is hidden behind
    for k, (x, z, rx, ry, rz) in enumerate((
            (4.3, -5.6, 0.95, 2.5, 1.0), (5.6, -5.9, 1.0, 2.0, 1.0), (6.2, -4.9, 0.7, 1.2, 0.9),
            (-3.9, -5.6, 1.1, 2.9, 1.1), (-5.3, -5.9, 1.2, 3.3, 1.0), (-6.0, -4.5, 0.85, 2.6, 1.0),
            (-5.9, -3.0, 0.8, 1.9, 0.9), (-5.7, -1.7, 0.6, 1.1, 0.8), (-6.1, -6.1, 0.7, 2.0, 0.7))):
        crag(x, z, rx, ry, rz, 60 + k, (CRAG, CRAG_DARK, CRAG_WARM)[k % 3])
    # the west lip: low rocks, so Bilbo looks out over them
    for k, (x, z) in enumerate(((-5.4, -0.3), (-5.5, 1.2), (-5.3, 2.8), (-5.0, 4.2), (-3.9, 4.8))):
        crag(x, z, 0.45, 0.35 + 0.12 * (k % 2), 0.5, 80 + k, CRAG if k % 2 else CRAG_DARK)
    # the camera's side: kerbstones only, with the gap the path comes through
    for k, (x, z) in enumerate(((-2.7, 4.8), (-1.5, 4.95), (-0.2, 4.8), (1.1, 4.9), (2.4, 4.75),
                                (5.5, 3.4), (5.7, 2.1), (5.6, 0.7), (5.75, -0.7), (5.6, -2.0), (5.8, -3.3))):
        crag(x, z, 0.4, 0.2 + 0.08 * (k % 2), 0.38, 100 + k, CRAG if k % 3 else CRAG_WARM)


def thrush_stone():
    """The grey stone in the grass: flat on top, where the thrush knocks its snail."""
    x, z = STONE_AT
    pts = [(math.cos(2 * math.pi * k / 7) * (0.46 + 0.07 * (k % 2)), math.sin(2 * math.pi * k / 7) * (0.38 + 0.05 * (k % 3)))
           for k in range(7)]
    bm = bmesh.new()
    low = [bm.verts.new(P(x + a, -0.08, z + b)) for a, b in pts]
    high = [bm.verts.new(P(x + a * 0.86, STONE_TOP, z + b * 0.86)) for a, b in pts]
    bm.faces.new(high)
    for k in range(7):
        n = (k + 1) % 7
        bm.faces.new((low[k], low[n], high[n], high[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, THRUSH_STONE)


def step():
    """A low sill of rock off to the west of the door, flat on top: where Bilbo sits looking out."""
    x, z = STEP_AT
    pts = [(-0.3, -0.62), (0.02, -0.72), (0.31, -0.55), (0.34, 0.1), (0.29, 0.6), (-0.04, 0.72), (-0.32, 0.52),
           (-0.36, -0.05)]
    bm = bmesh.new()
    low = [bm.verts.new(P(x + a * 1.15, -0.08, z + b * 1.08)) for a, b in pts]
    high = [bm.verts.new(P(x + a, STEP_TOP, z + b)) for a, b in pts]
    bm.faces.new(high)
    for k in range(len(pts)):
        n = (k + 1) % len(pts)
        bm.faces.new((low[k], low[n], high[n], high[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, STEP_ROCK)


def path():
    """The narrow way in from the camp below: it is walked on. It thins raggedly into the grass."""
    into(walk_parts)
    pts = resample(PATH, 0.25)
    bm = bmesh.new()
    left, right = [], []
    for k, (x, z) in enumerate(pts):
        a, b = pts[max(0, k - 1)], pts[min(len(pts) - 1, k + 1)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dz) or 1.0
        thin = 0.08 + 0.92 * smooth(0.0, 1.8, math.dist((x, z), PATH[-1]))
        for side, row in ((-1, left), (1, right)):
            w = 0.42 * thin * (1 + 0.15 * math.sin(k * 0.8) + (noise(k * 1.9, side * 3.0, 53) - 0.5) * 0.4)
            px_ = max(-kit.HALF, min(kit.HALF, x - dz / length * w * side))
            pz = max(-kit.HALF, min(kit.HALF, z + dx / length * w * side))
            row.append(bm.verts.new(P(px_, base_height(px_, pz) + 0.02, pz)))
    for k in range(len(pts) - 1):
        bm.faces.new((left[k], left[k + 1], right[k + 1], right[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for face in bm.faces:
        if face.normal.z < 0:
            face.normal_flip()
    add(bm, PATH_STONE)
    out_of()


PATH_STONE = lp.material('path_stone', '#a39478', roughness=1.0)


def picks():
    """The three strikers' picks, each lying between its dwarf's place and the wall: a part of its own,
    hidden while that dwarf has it in hand (the model variant swaps in the same instant)."""
    lying = []
    for name, (x, z, a) in PICKS.items():
        bucket = []
        into(bucket)
        y = base_height(x, z)
        dx, dz = math.cos(a) * 0.25, math.sin(a) * 0.25
        add(lp.cone(P(x - dx, y + 0.04, z - dz), P(x + dx, y + 0.06, z + dz), 0.022, sides=5), WOOD_DARK)
        bx((x + dx, y + 0.06, z + dz), (0.05, 0.05, 0.28), IRON, rot=-a)
        out_of()
        lying.append(painted_part(f'sink-pick-{name}', bucket))
        for part in bucket:
            part.bm.free()
    return lying


def scrub():
    """Loose stones, dead bushes and the last thin grass of an autumn that has been burnt."""
    rnd = lp.seeded(71)
    placed = 0
    for k in range(200):
        x, z = rnd.uniform(-6.4, 6.4), rnd.uniform(-4.5, 6.4)
        if placed >= 26 or not clear(x, z, 0.7) or math.dist((x, z), STEP_AT) < 0.9 or math.dist((x, z), STONE_AT) < 0.9 or polyline_dist(PATH, x, z)[0] < 0.8:
            continue
        d = outside(x, z)
        y = base_height(x, z)
        if d > 0.6 and placed % 3 == 0:                       # dead, black sticks on the burnt slope
            for i in range(3):
                add(lp.cone(P(x, y - 0.02, z), P(x + rnd.uniform(-0.2, 0.2), y + rnd.uniform(0.25, 0.5), z + rnd.uniform(-0.2, 0.2)),
                            0.025, sides=3), CRAG_DARK if i else SCRUB)
        elif abs(x) > 3.2 or z > 3.2:
            r = rnd.uniform(0.07, 0.15)
            rock((x, y + r * 0.2, z), r, 200 + k, mat=CRAG, moss=False)
        else:
            continue
        placed += 1
    for x, z in ((-4.3, -2.4), (-4.4, 3.4), (4.6, -3.6), (-4.5, 0.6)):   # heather in the lee of the walls
        if clear(x, z, 0.6):
            for i in range(3):
                bl((x + 0.2 * i - 0.2, base_height(x, z) + 0.08, z + 0.12 * (i % 2)), (0.17, 0.11, 0.15),
                   HEATHER if i % 2 else SCRUB)


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / 'secret-door.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    objs = [terrain(ground_colour), plinth()]
    wall()
    crags()
    thrush_stone()
    step()
    path()
    tufts(260, 9, lambda x, z: outside(x, z) < 0.1 and z > -3.6 and clear(x, z, 0.35)
          and math.dist((x, z), STONE_AT) > 0.7 and math.dist((x, z), STEP_AT) > 0.85 and polyline_dist(PATH, x, z)[0] > 0.6)
    scrub()

    decor = lp.finish('secret-door', kit.parts)
    shut, swung = leaf(flush=True), leaf()
    leaves = [painted_part(f'sink-door-{name}', swung if angle else shut, turned(angle)) for name, angle in ANGLES.items()]
    for part in shut + swung:
        part.bm.free()
    light = ray()
    objs += [walk_object(), decor, *leaves, flake(), *picks()]
    tris = triangles(objs + [light])

    mark = empty('fx-fire-ray', (*KEYHOLE, WALL_Z + 1.1))    # its glow on the keyhole, stood off so it does not burn the rock yellow
    mark.parent = light                       # a fire marker under a burn part is that part's own fire
    mark.matrix_parent_inverse = light.matrix_world.inverted()

    print(f'secret-door: {tris} triangles, {len(kit.parts)} parts')
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    export(out, objs + [light, mark])
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
