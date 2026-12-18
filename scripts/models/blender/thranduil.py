"""Thranduil, the Elvenking of the wood: built, rigged, animated and exported (#258).

    blender --background --python scripts/models/blender/thranduil.py -- [--staff|--orcrist] [--out <glb>] [--blend <file>]

Without `--staff` it writes `assets/characters/thranduil/thranduil.blend` and the raw export
`out/models/thranduil.glb`, his usual model; with it, `out/models/thranduil-staff.glb`, the same
king holding his staff (its source is this script, and `--blend` saves a copy to render). The
bare-handed model has a sword that is seen only in `fight` (`held_only`, hobbit_rig.py).
`npm run model:pack` then compresses each into assets/ (docs/MODELS.md).

From The Hobbit, chapter 8: a woodland king, with a crown of berries and red leaves, for autumn
had come again (in spring it is one of woodland flowers, which no event of ours needs), upon his
golden hair, holding a carved staff of oak. The crown is a low wreath, soft on his head, with no
tall spikes. Everything else is our own: how the hair is worn, long and loose, the green and white
gems at his collar and belt, an olive-gold tunic to the knees, the deep green
cloak, the brown hose and boots, the sword, and how the leaves of the crown and the staff's carved
head are shaped. Beardless, as elves are. Nothing from the films or series.

The staff is a carried thing, so it is a variant of the model (#256), as Beorn's axe is: a
staging picks it per track. It is held upright beside him standing, speaking and enthroned,
carried on the move and swung in `fight`.

Low-poly and flat-shaded, and one finish throughout, so he is one draw call.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import carried  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402
import tallfolk_rig as rig  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
HEIGHT = 1.95   # to the top of the head
TOP = 1.96      # to the top of his hair, over the low crown: what the site scales him by
# What he sits on is the back of his tunic, which goes forward with his thighs and so lies under
# them: this far below the hip joint.
SEAT_RADIUS = 0.115

lp.reset_scene()  # before any material: a reset would delete them

SKIN = lp.material('skin', '#e6c6a8')
TUNIC = lp.material('tunic', '#8a7a3a')      # his colour in content: olive gold
TRIM = lp.material('trim', '#c9a44a')
CLOAK = lp.material('cloak', '#2f4a2c')      # the deep green of the forest
HOSE = lp.material('hose', '#4a3a28')
BOOT = lp.material('boot', '#5a3d27')
BELT = lp.material('belt', '#3a2a1c')
HAIR = lp.material('hair', '#dcbc6a')
EYE = lp.material('eye', '#4f6a52')
TWIG = lp.material('twig', '#5a3a24')
LEAF = lp.material('leaf', '#a8321f')
LEAF_2 = lp.material('leaf_orange', '#c0651c')
LEAF_3 = lp.material('leaf_dark', '#7c2418')
BERRY = lp.material('berry', '#d8231c')
GEM_G = lp.material('gem_green', '#7fd39a')
GEM_W = lp.material('gem_white', '#eef4ee')
OAK = lp.material('oak', '#9a7248')
OAK_CUT = lp.material('oak_carved', '#c39a66')  # paler, where the knife has been
STEEL = lp.material('steel', '#cdd6dc')

J = rig.joints_for(HEIGHT)
J['head_top'] = Vector((0, 0, TOP))  # the seat is worked from the height the site measures
HIPS_Z = J['hips'].z

# The tunic's cross-sections from the knees up: (z, centre y, half-width, half-depth). The skirt is
# close behind, since its back goes under his thighs when he sits, and not much further forward,
# or the hem would stand open round his lap.
TUNIC_PROFILE = [
    (0.66, -0.012, 0.188, 0.098),
    (0.80, -0.008, 0.184, 0.112),
    (1.00, 0.000, 0.172, 0.126),
    (1.13, 0.000, 0.155, 0.116),   # the belt
    (1.28, 0.000, 0.178, 0.130),
    (1.45, 0.006, 0.198, 0.136),
    (1.58, 0.016, 0.182, 0.118),
    (1.66, 0.020, 0.070, 0.066),
]
BELT_Z = 1.13


def tunic_at(z):
    return lp.profile_at(TUNIC_PROFILE, z)


def torso_weights(co):
    return lp.blend_weights([(HIPS_Z, 'hips'), (HIPS_Z + 0.17, 'spine'),
                             (HIPS_Z + 0.27, 'spine'), (HIPS_Z + 0.42, 'chest')])(co)


def tunic_weights(co):
    """Above the hips the torso bends; below, the skirt goes with the thighs, so that the hem
    walks with him and lies along his lap when he sits."""
    z = co.z
    if z >= HIPS_Z - 0.02:
        return torso_weights(co)
    a = min(1.0, (HIPS_Z - 0.02 - z) / 0.28)
    left = min(1.0, max(0.0, 0.5 + co.x / 0.14))
    return {'hips': 1 - a, 'thigh.L': a * left, 'thigh.R': a * (1 - left)}


def ring_at(z, grow=0.0, at=None):
    cy, rx, ry = tunic_at(z if at is None else at)
    return ((0, cy, z), rx + grow, ry + grow)


def tunic():
    rings = [ring_at(0.66 + (1.66 - 0.66) * i / 13) for i in range(14)]
    parts = [lp.Part('tunic', lp.loft(rings, sides=12, cap_start=False), TUNIC, tunic_weights)]
    # its underside, closed almost flush: seated it is the cloth over his knees, not a hollow
    c, rx, ry = rings[0]
    under = lp.loft([(c, rx, ry), ((c[0], c[1], c[2] + 0.04), rx * 0.5, ry * 0.5)], sides=12, cap_start=False)
    parts.append(lp.Part('under', under, TUNIC, tunic_weights))
    hem = lp.loft([ring_at(0.655, 0.006), ring_at(0.700, 0.006)], sides=12, cap_start=False, cap_end=False)
    parts.append(lp.Part('hem', hem, TRIM, tunic_weights))
    belt = lp.loft([ring_at(BELT_Z - 0.028, 0.012), ring_at(BELT_Z + 0.028, 0.012)], sides=12)
    parts.append(lp.Part('belt', belt, BELT, torso_weights))
    collar = lp.loft([ring_at(1.575, 0.008), ring_at(1.615, 0.008)], sides=12, cap_start=False, cap_end=False)
    lp.solidify(collar, 0.006)
    parts.append(lp.Part('collar', collar, TRIM, 'chest'))
    return parts + gems()


def gems():
    """Green and white stones on collar and belt, turn and turn about."""
    parts = []
    for z, grow, bone, size, spread in ((1.595, 0.016, 'chest', 0.018, (-0.9, -0.45, 0.0, 0.45, 0.9)),
                                        (BELT_Z, 0.016, 'hips', 0.022, (-0.5, 0.0, 0.5))):
        cy, rx, ry = tunic_at(z)
        for i, a in enumerate(spread):
            at = (math.sin(a) * (rx + grow), cy - math.cos(a) * (ry + grow), z)
            weights = bone if bone == 'chest' else torso_weights
            parts.append(lp.Part('gem', lp.blob(at, (size, size * 0.6, size), subdiv=1),
                                 GEM_G if i % 2 == 0 else GEM_W, weights))
    return parts


# --- the cloak: from the shoulders down the back to the calves -------------------------------

CLOAK_HEM = 0.30


def cloak_weights(co):
    return lp.blend_weights([(0.60, 'cloak_low'), (0.95, 'cloak'), (1.36, 'cloak'), (1.52, 'chest')])(co)


def cloak():
    """A cape over the back and shoulders, open at the front, widening as it falls."""
    rings = []
    n = 11
    for i in range(n):
        f = i / (n - 1)                                       # 0 at the hem, 1 at the shoulders
        z = CLOAK_HEM + (1.62 - CLOAK_HEM) * f
        cy, rx, ry = tunic_at(min(max(z, 0.66), 1.56))
        grow = 0.028 + 0.085 * (1 - f) ** 1.4
        wide = rx + grow + 0.045 * max(0.0, (f - 0.8) / 0.2)  # out over the shoulders
        rings.append(((0, cy, z), wide, ry + grow))
    # angle pi is straight behind: the front stands open
    bm = lp.loft(rings, sides=12, arc=lambda i: (math.pi - 1.75, math.pi + 1.75))
    parts = [lp.Part('cloak', lp.solidify(bm, 0.010), CLOAK, cloak_weights)]
    for sgn in (1, -1):
        cy, rx, ry = tunic_at(1.56)
        a = 1.25 * sgn
        parts.append(lp.Part('clasp', lp.blob((math.sin(a) * (rx + 0.03), cy - math.cos(a) * (ry + 0.05), 1.55),
                                              (0.028, 0.018, 0.028), subdiv=1), TRIM, 'chest'))
    return parts


# --- head, hair and crown --------------------------------------------------------------------

HC = Vector((0, 0.004, 1.838))   # the skull's centre


def head():
    parts = [
        lp.Part('neck', lp.limb((0, 0.020, 1.62), (0, 0.010, 1.77), [0.050, 0.048], sides=8), SKIN,
                lp.blend_weights([(J['neck'].z, 'neck'), (J['head'].z, 'head')])),
        lp.Part('skull', lp.blob(HC, (0.080, 0.092, 0.108), subdiv=2), SKIN, 'head'),
        lp.Part('jaw', lp.blob(HC + Vector((0, 0.004, -0.068)), (0.052, 0.058, 0.044), subdiv=1), SKIN, 'head'),
        lp.Part('nose', lp.blob(HC + Vector((0, -0.094, -0.012)), (0.014, 0.025, 0.031), subdiv=1,
                                rotation=Euler((0.26, 0, 0)).to_matrix()), SKIN, 'head'),
    ]
    for sgn in (1, -1):
        parts += [
            lp.Part('eye', lp.blob(HC + Vector((0.029 * sgn, -0.084, 0.006)), (0.009, 0.005, 0.0078), subdiv=1),
                    EYE, 'head'),
            lp.Part('brow', lp.box(HC + Vector((0.033 * sgn, -0.086, 0.031)), (0.044, 0.012, 0.009),
                                   rotation=Euler((0, -0.14 * sgn, 0.08 * sgn)).to_matrix()), HAIR, 'head'),
            lp.Part('ear', lp.blob(HC + Vector((0.080 * sgn, 0.006, 0.000)), (0.012, 0.020, 0.031), subdiv=1),
                    SKIN, 'head'),
            lp.Part('ear_tip', lp.cone(HC + Vector((0.082 * sgn, 0.010, 0.020)),
                                       HC + Vector((0.092 * sgn, 0.032, 0.066)), 0.012, sides=5), SKIN, 'head'),
        ]
    return parts


def hair():
    cap = lp.jitter(lp.blob(HC + Vector((0, 0.020, 0.012)), (0.092, 0.102, 0.110), subdiv=2), 0.004, 17)
    for v in cap.verts:  # cut away from the face
        if v.co.y < HC.y - 0.055 and v.co.z < HC.z + 0.055:
            v.co.y = HC.y - 0.055
    parts = [lp.Part('hair_cap', cap, HAIR, 'head')]
    sections = [  # (z, centre y, half-width, half-depth) down the back of the head and neck
        (1.885, 0.046, 0.096, 0.082),
        (1.795, 0.066, 0.108, 0.076),
        (1.710, 0.088, 0.112, 0.062),
        (1.600, 0.150, 0.110, 0.040),
        (1.480, 0.168, 0.092, 0.032),
        (1.360, 0.170, 0.064, 0.024),
    ]
    rings = [((0, y, z), rx, ry) for z, y, rx, ry in sections]
    parts.append(lp.Part('hair_fall', lp.jitter(lp.loft(rings, sides=8), 0.007, 23), HAIR,
                         lp.blend_weights([(1.40, 'hair_low'), (1.56, 'hair'), (1.68, 'hair'), (1.77, 'head')])))
    for sgn in (1, -1):  # two locks forward over the shoulders
        strand = [
            ((0.076 * sgn, -0.020, 1.825), 0.024, 0.024),
            ((0.092 * sgn, -0.036, 1.730), 0.022, 0.020),
            ((0.100 * sgn, -0.105, 1.610), 0.018, 0.016),
            ((0.098 * sgn, -0.135, 1.470), 0.009, 0.009),
        ]
        parts.append(lp.Part(f'hair_strand.{sgn}', lp.jitter(lp.loft(strand, sides=6), 0.004, 29 + sgn),
                             HAIR, lp.blend_weights([(1.56, 'chest'), (1.70, 'head')])))
    return parts


def crown():
    """A low wreath about the brow: autumn leaves lying one over another along a twig band, with
    berries in small clusters among them."""
    z = HC.z + 0.062
    rx, ry, cy = 0.094, 0.104, HC.y + 0.014

    def at(a, out=0.0, up=0.0):
        return Vector((math.sin(a) * (rx + out), cy - math.cos(a) * (ry + out), z + up))

    band = lp.loft([((0, cy, z - 0.008), rx, ry), ((0, cy, z + 0.008), rx, ry)], sides=12,
                   cap_start=False, cap_end=False)
    parts = [lp.Part('wreath', lp.solidify(band, 0.010), TWIG, 'head')]
    # each leaf lies round the head, its tip lifted a little, over the tail of the next
    count = 16
    for i in range(count):
        a = 2 * math.pi * i / count
        tilt = (Matrix.Rotation(a, 3, 'Z') @ Matrix.Rotation(0.30 - 0.20 * (i % 3), 3, 'X')
                @ Matrix.Rotation(-0.38 if i % 2 else -0.22, 3, 'Y'))
        leaf = lp.blob(at(a, out=0.012, up=0.006 + 0.008 * (i % 2)), (0.038, 0.013, 0.023), subdiv=1,
                       rotation=tilt)
        parts.append(lp.Part('leaf', leaf, (LEAF, LEAF_2, LEAF_3)[i % 3], 'head'))
    for i in range(0, count, 3):
        a = 2 * math.pi * (i + 0.5) / count
        for da, up in ((-0.09, -0.002), (0.09, -0.002), (0.0, 0.011)):
            parts.append(lp.Part('berry', lp.blob(at(a + da, out=0.020, up=up), (0.013, 0.013, 0.013),
                                                  subdiv=1), BERRY, 'head'))
    return parts


# --- arms, hands, legs, boots ----------------------------------------------------------------

def arms():
    parts = []
    for s in ('L', 'R'):
        sgn = 1 if s == 'L' else -1
        sh, el, wr, tip = J[f'shoulder.{s}'], J[f'elbow.{s}'], J[f'wrist.{s}'], J[f'hand_tip.{s}']
        parts.append(lp.Part(f'shoulder.{s}', lp.blob(sh + Vector((-0.010 * sgn, 0, -0.044)), (0.054, 0.060, 0.044),
                                                      subdiv=2), TUNIC,
                             lp.blend_weights([(sh.z - 0.10, f'upper_arm.{s}'), (sh.z + 0.02, 'chest')])))
        parts.append(lp.Part(f'upper_arm.{s}', lp.limb(sh, el, [0.062, 0.056, 0.052]), TUNIC, f'upper_arm.{s}'))
        parts.append(lp.Part(f'elbow.{s}', lp.blob(el, (0.052, 0.052, 0.052), subdiv=1), TUNIC, f'forearm.{s}'))
        d = (wr - el).normalized()
        parts.append(lp.Part(f'sleeve.{s}', lp.limb(el, wr + d * 0.012, [0.052, 0.052, 0.064]), TUNIC,
                             f'forearm.{s}'))
        parts.append(lp.Part(f'cuff.{s}', lp.limb(wr + d * 0.002, wr + d * 0.032, [0.065, 0.064], sides=8),
                             TRIM, f'forearm.{s}'))
        parts.append(lp.Part(f'hand.{s}', lp.blob(wr + (tip - wr) * 0.52, (0.029, 0.039, 0.052), subdiv=1),
                             SKIN, f'hand.{s}'))
    return parts


def legs():
    parts = []
    for s in ('L', 'R'):
        hip, knee, ankle = J[f'hip.{s}'], J[f'knee.{s}'], J[f'ankle.{s}']
        x, out = ankle.x, 0.012 * (1 if ankle.x > 0 else -1)
        # tunic-coloured while it is under the skirt, so that where a stride pushes it through, it
        # reads as a fold and not as a patch
        mid = hip.lerp(knee, 0.6)
        parts.append(lp.Part(f'thigh.{s}', lp.limb(hip, mid, [0.066, 0.066], sides=8), TUNIC, f'thigh.{s}'))
        parts.append(lp.Part(f'above_knee.{s}', lp.limb(mid, knee, [0.066, 0.056], sides=8), HOSE, f'thigh.{s}'))
        parts.append(lp.Part(f'knee.{s}', lp.blob(knee, (0.056, 0.058, 0.058), subdiv=1), HOSE, f'shin.{s}'))
        parts.append(lp.Part(f'shin.{s}', lp.limb(knee, ankle, [0.054, 0.058, 0.044], sides=8), HOSE, f'shin.{s}'))
        # tall boots, turned down at the top
        top = ankle.lerp(knee, 0.62)
        parts.append(lp.Part(f'shaft.{s}', lp.limb(ankle + Vector((0, 0, -0.02)), top, [0.054, 0.064, 0.064], sides=8),
                             BOOT, f'shin.{s}'))
        parts.append(lp.Part(f'turn.{s}', lp.limb(ankle.lerp(knee, 0.54), ankle.lerp(knee, 0.66), [0.073, 0.076],
                                                  sides=8), BELT, f'shin.{s}'))
        sections = [  # (y, centre z, half-width, half-height)
            (0.080, 0.048, 0.046, 0.048),
            (0.020, 0.066, 0.054, 0.066),
            (-0.065, 0.048, 0.056, 0.048),
            (-0.150, 0.033, 0.052, 0.033),
            (-0.215, 0.028, 0.040, 0.027),
            (-0.240, 0.024, 0.022, 0.018),
        ]
        rings = [((x + out * max(0.0, -y) / 0.24, y, zc), rw, rh) for y, zc, rw, rh in sections]
        parts.append(lp.Part(f'boot.{s}', lp.loft(rings, sides=8, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))),
                             BOOT, f'foot.{s}'))
    return parts


# --- the staff -------------------------------------------------------------------------------
#
# Modelled at rest lying forward from the right hand, so that its length never changes how tall he
# stands. Every clip of the variant turns the `staff` bone to where it is held.

def _hand(s):
    return J[f'wrist.{s}'] + (J[f'hand_tip.{s}'] - J[f'wrist.{s}']) * 0.52


GRIP = _hand('R')
UNDER = 1.00     # from the grip down to its foot: the height of the hand when it stands
OVER = 1.04      # from the grip to the top of its carved head

J['staff_grip'] = GRIP
J['staff_top'] = GRIP + Vector((0, -OVER, 0))
J['sword_tip'] = GRIP + Vector((0, -0.84, 0))


def staff():
    def at(along, x=0.0, z=0.0):
        return (GRIP.x + x, GRIP.y - along, GRIP.z + z)

    parts = [lp.Part('shaft', lp.limb(at(-UNDER), at(OVER - 0.11), [0.020, 0.026, 0.024, 0.030], sides=6),
                     OAK, 'staff')]
    # carved: pale rings below the head, then a great acorn in its cup among oak leaves
    for along in (OVER - 0.34, OVER - 0.27, OVER - 0.20):
        parts.append(lp.Part('carving', lp.limb(at(along - 0.014), at(along + 0.014), [0.036, 0.036], sides=8),
                             OAK_CUT, 'staff'))
    parts.append(lp.Part('cup', lp.limb(at(OVER - 0.13), at(OVER - 0.07), [0.030, 0.058], sides=8), OAK, 'staff'))
    parts.append(lp.Part('acorn', lp.blob(at(OVER - 0.045), (0.046, 0.058, 0.046), subdiv=1), OAK_CUT, 'staff'))
    for i, sgn in enumerate((1, -1)):
        turn = Euler((0, 0, 0.7 * sgn)).to_matrix()
        parts.append(lp.Part('oak_leaf', lp.blob(at(OVER - 0.15, x=0.055 * sgn, z=0.004 * i),
                                                 (0.026, 0.066, 0.009), subdiv=1, rotation=turn),
                             OAK_CUT, 'staff'))
    return parts


def sword():
    """A slender sword, lying forward from the grip at rest, as the staff is."""
    def at(along, x=0.0):
        return (GRIP.x + x, GRIP.y - along, GRIP.z)

    return [
        lp.Part('sword_grip', lp.limb(at(-0.09), at(0.07), [0.022, 0.022], sides=6), BELT, 'sword'),
        lp.Part('sword_pommel', lp.blob(at(-0.11), (0.030, 0.030, 0.030), subdiv=1), TRIM, 'sword'),
        lp.Part('sword_guard', lp.limb(at(0.08, x=-0.085), at(0.08, x=0.085), [0.018, 0.018], sides=6),
                TRIM, 'sword'),
        # flat and leaf-shaped: swelling past the middle, then to a point
        lp.Part('sword_blade', lp.loft([(at(y), w, 0.009) for y, w in
                                        ((0.09, 0.027), (0.34, 0.022), (0.62, 0.038), (0.84, 0.002))],
                                       sides=6, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))), STEEL, 'sword'),
    ]


UPRIGHT = (-90, 0, 0)      # the staff's turn: standing on its foot, its head up
# Where it stands: beside him on the right, a little forward. The grip's height is its UNDER.
PLANT = Vector((-0.36, -0.20, UNDER))


def _arm_to(pose, grip, pole, bones):
    """The right hand, hanging as at rest, closed on `grip`."""
    wrist = Vector(grip) - (_hand('R') - J['wrist.R'])
    base.reach(pose, J, 'upper_arm.R', 'forearm.R', wrist, pole, bones)
    base.hold(pose, J, 'hand.R', bones=bones)


def planted(fn, bones):
    """`fn`, a standing or seated pose, with the staff's foot on the floor and his hand on it."""
    def pose_fn(p, j):
        pose = fn(p, j)
        _arm_to(pose, PLANT, (-1, 0.5, -0.3), bones)
        base.hold(pose, j, 'staff', UPRIGHT, bones)
        return pose
    return pose_fn


def carrying(fn, bones, tilt):
    """`fn`, a pose on the move, with the staff held clear of the ground, leaning `tilt` forward."""
    def pose_fn(p, j):
        pose = fn(p, j)
        # held from the chest, so that it goes with him as he leans and stoops
        at, turn = base.placed(pose, j, 'chest', bones)
        grip = at + turn @ (Vector((-0.36, -0.24, UNDER + 0.16)) - j['chest'])
        grip.z = max(grip.z, UNDER + 0.07)   # its foot stays off the ground however low he stoops
        _arm_to(pose, grip, (-1, 0.5, -0.4), bones)
        base.hold(pose, j, 'staff', (UPRIGHT[0] + tilt, 0, 0), bones)
        return pose
    return pose_fn


def smiting(fn, bones, weapon):
    """A one-handed blow with the staff or the sword: raised back over the shoulder, brought down
    before him."""
    def pose_fn(p, j):
        pose = fn(p, j)
        stroke = max(0.0, math.sin(base._tau(p))) ** 2
        grip = Vector((-0.34, 0.02, 1.62)).lerp(Vector((-0.36, -0.46, 1.22)), stroke)
        _arm_to(pose, grip, (-1, 0.2, -0.5), bones)
        base.hold(pose, j, weapon, (-125 + 140 * stroke, 0, 0), bones)
        return pose
    return pose_fn


# --- sitting ---------------------------------------------------------------------------------

def enthroned(fn):
    """The tall folk's `sit`, with the cloak thrown back to fall behind the seat to the floor."""
    def pose_fn(p, j):
        pose = fn(p, j)
        pose['cloak'] = (30, 0, 0)
        pose['cloak_low'] = (30, 0, 0)
        return pose
    return pose_fn


# --- the character ---------------------------------------------------------------------------

ORCRIST = 0.9   # grip to point, metres: a little under the sword on the tomb, borne in the hands
BEARING = 0.52  # between his two hands


def build_mesh(with_staff, joints=None):
    parts = tunic() + cloak() + head() + hair() + crown() + arms() + legs()
    if joints:
        parts += carried.sword(joints, ORCRIST)
    else:
        parts += staff() if with_staff else sword()
    return lp.finish('thranduil', parts)


def orcrist_clips(joints, bones):
    """The variant at Thorin's tomb (#306): Orcrist borne across both hands, only the clips the
    scene plays."""
    table = rig.clips(HEIGHT, joints)
    return carried.clips(table, lambda fn: carried.bearing(fn, joints, bones, BEARING, 0.62, -0.46))


def clip_table(with_staff, bones):
    table = rig.clips(HEIGHT, J)
    seconds, sit = rig.rest_clips(SEAT_RADIUS)['sit']
    table['sit'] = (seconds, enthroned(sit))
    if not with_staff:
        seconds, fight = table['fight']
        table['fight'] = (seconds, smiting(fight, bones, 'sword'))
        return table
    held = {
        'idle': planted(table['idle'][1], bones),
        'talk': planted(table['talk'][1], bones),
        'sit': planted(table['sit'][1], bones),
        'walk': carrying(table['walk'][1], bones, 6),
        'run': carrying(table['run'][1], bones, 30),
        'hide': carrying(table['hide'][1], bones, 12),
        'fight': smiting(table['fight'][1], bones, 'staff'),
    }
    return {name: (seconds, held[name]) for name, (seconds, _) in table.items()}


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    with_staff = '--staff' in args
    with_orcrist = '--orcrist' in args
    name = 'thranduil-staff' if with_staff else 'thranduil-orcrist' if with_orcrist else 'thranduil'
    out = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models' / f'{name}.glb'
    blend = Path(args[args.index('--blend') + 1]) if '--blend' in args else (
        None if with_staff or with_orcrist else ROOT / 'assets' / 'characters' / 'thranduil' / 'thranduil.blend')
    out.parent.mkdir(parents=True, exist_ok=True)

    bones = dict(rig.BONES)
    joints = None
    if with_orcrist:
        joints, bones = carried.joints(J), carried.bones(bones)
    elif with_staff:
        bones['staff'] = ('staff_grip', 'staff_top', 'hand.R')
    else:
        bones['sword'] = ('staff_grip', 'sword_tip', 'hand.R')
    arm = base.build_armature('thranduil', joints or J, bones)
    mesh = build_mesh(with_staff, joints)
    base.bind(mesh, arm)
    table = orcrist_clips(joints, bones) if with_orcrist else clip_table(with_staff, bones)
    made = base.make_clips(arm, table, joints or J)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    if blend:
        blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out}' + (f' and {blend}' if blend else ''))


if __name__ == '__main__':
    main()
