"""Gandalf the Grey, as The Hobbit first shows him: built, rigged, animated and exported.

    blender --background --python scripts/models/blender/gandalf.py -- [--out out/models/gandalf.glb] [--sword | --blaze | --spade | --bag | --reach | --sling]

Writes the source `assets/characters/gandalf/gandalf.blend` and the raw export (default
`out/models/gandalf.glb`); `npm run model:pack` then compresses it into assets/ (docs/MODELS.md).

Design, from The Hobbit, chapter 1 (our own, not the films'): an old man, tall and lean with a
slight stoop; a tall pointed blue hat; a long grey cloak over a grey robe; a silver scarf, his
long white beard hanging over it below his waist; bushy eyebrows that stick out beyond the brim;
immense black boots; a tall staff. Low-poly and flat-shaded: detail goes to beard, brows and hat.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import carried  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402
import wizard_rig as rig  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
HEIGHT = 1.75  # to the top of the head; the hat adds about a quarter metre

lp.reset_scene()  # before any material: a reset would delete them

SKIN = lp.material('skin', '#dcb69b')
ROBE = lp.material('robe', '#8f939a')
CLOAK = lp.material('cloak', '#656a72')
BELT = lp.material('belt', '#4a4740')
SCARF = lp.material('scarf', '#e2e6ee', roughness=0.3, metallic=0.5)
BEARD = lp.material('beard', '#ebe8e0')
HAT = lp.material('hat', '#3d5f96')
HAT_BAND = lp.material('hat_band', '#2b4570')
BOOT = lp.material('boot', '#23211f', roughness=0.6)
STAFF = lp.material('staff', '#6b4a2e')
EYE = lp.material('eye', '#2b2621', roughness=0.4)
DRAB = lp.material('drab', '#565a62')                 # the cloak he is wrapped in at the parley
SLING = lp.material('sling', '#d8d0b8')               # linen, warmer than his beard, which it lies against
SHADOW = lp.material('shadowed_skin', '#8a6a58')

J = rig.joints_for(HEIGHT)

# The robe's cross-sections from the hem up: (z, centre y, half-width, half-depth).
ROBE_PROFILE = [
    (0.07, 0.010, 0.250, 0.215),
    (0.30, 0.010, 0.225, 0.190),
    (0.60, 0.005, 0.195, 0.160),
    (0.90, 0.000, 0.172, 0.135),
    (1.00, 0.000, 0.165, 0.126),
    (1.15, 0.000, 0.176, 0.130),
    (1.30, 0.006, 0.186, 0.130),
    (1.40, 0.016, 0.178, 0.116),
    (1.46, 0.020, 0.075, 0.070),
]


def robe_at(z):
    return lp.profile_at(ROBE_PROFILE, z)


def robe_weights(co):
    """Above the hips the torso bends; below, the skirt follows the legs a little."""
    z = co.z
    if z >= 0.95:
        return lp.blend_weights([(1.0, 'hips'), (1.12, 'spine'), (1.2, 'spine'), (1.32, 'chest')])(co)
    a = min(1.0, (0.95 - z) / 0.85) * 0.85
    left = min(1.0, max(0.0, 0.5 + co.x / 0.16))
    # Below the knee the skirt goes with the shin, so it falls with the legs of one sitting or
    # curled asleep: weighted to the thighs alone it ran straight on past a bent knee.
    s = min(1.0, max(0.0, (0.62 - z) / 0.22))
    return {'hips': 1 - a,
            'thigh.L': a * left * (1 - s), 'thigh.R': a * (1 - left) * (1 - s),
            'shin.L': a * left * s, 'shin.R': a * (1 - left) * s}


def robe():
    rings = []
    for i in range(16):
        z = 0.07 + (1.46 - 0.07) * i / 15
        cy, rx, ry = robe_at(z)
        rings.append(((0, cy, z), rx, ry))
    return lp.loft(rings, sides=12)


def cloak():
    """An open shell from the shoulders down the back and sides, flaring to the hem."""
    bm = bmesh.new()
    sides, levels = 12, 12
    z_top = 1.445
    grid = []
    for i in range(levels):
        f = i / (levels - 1)            # 0 at the hem, 1 at the shoulders
        a0 = 1.45 - 0.55 * f ** 2       # over the shoulders at the top, behind the arms below
        row = []
        for k in range(sides + 1):
            a = a0 + (2 * math.pi - 2 * a0) * k / sides
            back = (1 - math.cos(a)) / 2
            z_bottom = 0.15 - 0.05 * back
            z = z_bottom + (z_top - z_bottom) * f
            cy, rx, ry = robe_at(min(z, 1.40))
            grow = 0.028 + 0.05 * (1 - f) ** 1.5
            if f > 0.92:
                grow += 0.02                # the cape round the shoulders sits over the sleeves
            row.append(bm.verts.new(Vector((math.sin(a) * (rx + grow), cy - math.cos(a) * (ry + grow), z))))
        grid.append(row)
    for r0, r1 in zip(grid, grid[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
    return lp.solidify(bm, 0.008)


CLOAK_WEIGHTS = lp.blend_weights([(0.55, 'cloak_low'), (0.9, 'cloak'), (1.18, 'cloak'), (1.34, 'chest')])


def belt():
    cy, rx, ry = robe_at(1.0)
    rings = [((0, cy, 0.985), rx + 0.006, ry + 0.006), ((0, cy, 1.012), rx + 0.006, ry + 0.006)]
    return lp.loft(rings, sides=12)


def scarf():
    parts = [lp.Part('scarf', lp.limb((0, 0.02, 1.40), (0, 0.02, 1.475), [0.088, 0.08], sides=9),
                     SCARF, lp.blend_weights([(1.42, 'chest'), (1.47, 'neck')]))]
    for sgn in (1, -1):
        top = Vector((0.078 * sgn, -0.105, 1.41))
        parts.append(lp.Part('scarf_end', lp.box(top + Vector((0.006 * sgn, -0.012, -0.12)), (0.05, 0.012, 0.25),
                                                 rotation=Euler((0.1, 0, 0.08 * sgn)).to_matrix()),
                             SCARF, 'chest'))
    return parts


def beard():
    """Long, white, rough-cut, hanging over the scarf to below the belt."""
    sections = [  # (z, centre y, half-width, half-depth)
        (1.56, -0.088, 0.060, 0.040),
        (1.50, -0.118, 0.080, 0.048),
        (1.42, -0.145, 0.088, 0.045),
        (1.30, -0.160, 0.080, 0.036),
        (1.15, -0.168, 0.064, 0.030),
        (1.02, -0.160, 0.040, 0.024),
        (0.93, -0.150, 0.012, 0.010),
    ]
    rings = [((0, y, z), rx, ry) for z, y, rx, ry in sections]
    bm = lp.jitter(lp.loft(rings, sides=7), 0.007, seed=5)
    parts = [lp.Part('beard', bm, BEARD,
                     lp.blend_weights([(1.20, 'beard_low'), (1.36, 'beard'), (1.44, 'beard'), (1.53, 'head')]))]
    for sgn in (1, -1):
        parts.append(lp.Part('moustache', lp.blob((0.032 * sgn, -0.104, 1.555), (0.038, 0.02, 0.016), subdiv=1,
                                                  rotation=Euler((0, 0.35 * sgn, 0)).to_matrix()), BEARD, 'head'))
    return parts


def head():
    hc = Vector((0, 0.0, 1.605))
    parts = [
        lp.Part('skull', lp.blob(hc, (0.08, 0.092, 0.108), subdiv=2), SKIN, 'head'),
        lp.Part('nose', lp.blob(hc + Vector((0, -0.094, -0.022)), (0.017, 0.026, 0.03), subdiv=1,
                                rotation=Euler((0.3, 0, 0)).to_matrix()), SKIN, 'head'),
        # long white hair down the back of the head, under the hat
        lp.Part('hair', lp.jitter(lp.blob(hc + Vector((0, 0.038, -0.06)), (0.092, 0.075, 0.13), subdiv=1), 0.006, 9),
                BEARD, 'head'),
    ]
    for sgn in (1, -1):
        parts += [
            lp.Part('eye', lp.blob(hc + Vector((0.029 * sgn, -0.085, 0.002)), (0.008, 0.005, 0.007), subdiv=1), EYE, 'head'),
            # bushy brows that stick out: chunky, tilted up and outward
            lp.Part('brow', lp.jitter(lp.box(hc + Vector((0.047 * sgn, -0.092, 0.026)), (0.06, 0.03, 0.022),
                                             rotation=Euler((0.1, -0.3 * sgn, 0.25 * sgn)).to_matrix()), 0.004, 3),
                    BEARD, 'head'),
            lp.Part('ear', lp.blob(hc + Vector((0.08 * sgn, 0.005, -0.01)), (0.012, 0.02, 0.032), subdiv=1), SKIN, 'head'),
        ]
    return parts


def hat():
    """A tall pointed blue hat with a broad brim, its tip bent back a little."""
    base_z = 1.668
    brim = lp.loft([((0, 0, base_z - 0.006), 0.21, 0.205), ((0, 0, base_z + 0.006), 0.2, 0.195)], sides=12)
    # the brim's edge droops a touch
    for v in brim.verts:
        r = math.hypot(v.co.x, v.co.y)
        v.co.z -= max(0.0, r - 0.12) * 0.18
    cone = [((0, 0.0, base_z), 0.104, 0.104), ((0, 0.006, base_z + 0.09), 0.084, 0.084),
            ((0, 0.014, base_z + 0.18), 0.06, 0.06), ((0, 0.032, base_z + 0.26), 0.036, 0.036),
            ((0, 0.07, base_z + 0.315), 0.016, 0.016), ((0, 0.11, base_z + 0.33), 0.004, 0.004)]
    band = [((0, 0, base_z + 0.004), 0.107, 0.107), ((0, 0.002, base_z + 0.03), 0.1, 0.1)]
    return [
        lp.Part('brim', brim, HAT, 'head'),
        lp.Part('crown', lp.loft(cone, sides=10), HAT, 'head'),
        lp.Part('band', lp.loft(band, sides=10), HAT_BAND, 'head'),
    ]


def boots():
    parts = []
    for s in ('L', 'R'):
        x = J[f'ankle.{s}'].x
        out = 0.015 * (1 if x > 0 else -1)
        sections = [  # (y, centre z, half-width, half-height)
            (0.07, 0.05, 0.05, 0.05),
            (0.02, 0.07, 0.058, 0.07),
            (-0.06, 0.05, 0.06, 0.05),
            (-0.15, 0.035, 0.058, 0.035),
            (-0.22, 0.03, 0.05, 0.03),
            (-0.245, 0.026, 0.03, 0.022),
        ]
        rings = [((x + out * max(0.0, -y) / 0.245, y, zc), rw, rh) for y, zc, rw, rh in sections]
        parts.append(lp.Part(f'boot.{s}', lp.loft(rings, sides=8, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))),
                             BOOT, f'foot.{s}'))
        # (The shaft stops low: taller, it came out through the side of the robe at a bent knee.)
        parts.append(lp.Part(f'shaft.{s}', lp.limb(J[f'ankle.{s}'] + Vector((0, 0, -0.02)),
                                                   J[f'ankle.{s}'] + Vector((0, 0, 0.035)), [0.058, 0.056], sides=8),
                             BOOT, f'shin.{s}'))
    return parts


def arms(cloth=ROBE):
    parts = []
    for s in ('L', 'R'):
        sh, el, wr, tip = J[f'shoulder.{s}'], J[f'elbow.{s}'], J[f'wrist.{s}'], J[f'hand_tip.{s}']
        parts.append(lp.Part(f'shoulder.{s}', lp.blob(sh + Vector((0, 0.0, -0.01)), (0.058, 0.062, 0.055), subdiv=2),
                             cloth, lp.blend_weights([(1.36, f'upper_arm.{s}'), (1.44, 'chest')])))
        parts.append(lp.Part(f'upper_arm.{s}', lp.limb(sh, el, [0.054, 0.05, 0.048]), cloth, f'upper_arm.{s}'))
        parts.append(lp.Part(f'elbow.{s}', lp.blob(el, (0.048, 0.048, 0.048), subdiv=1), cloth, f'forearm.{s}'))
        d = (wr - el).normalized()
        # wide wizard's sleeves, open at the wrist
        parts.append(lp.Part(f'sleeve.{s}', lp.limb(el, wr + d * 0.01, [0.048, 0.058, 0.074]), cloth, f'forearm.{s}'))
        c = wr + (tip - wr) * 0.5
        parts.append(lp.Part(f'hand.{s}', lp.blob(c, (0.026, 0.036, 0.046) if s == 'L' else (0.034, 0.042, 0.036),
                                                  subdiv=1), SKIN, f'hand.{s}'))
    return parts


def staff():
    p = rig.staff_point(J)
    gnarl = lp.seeded(21)
    rings = []
    for i in range(9):
        z = 0.0 + 1.82 * i / 8
        r = 0.017 + 0.004 * (i / 8) + gnarl.uniform(-0.002, 0.002)
        rings.append(((p.x + gnarl.uniform(-0.004, 0.004), p.y + gnarl.uniform(-0.004, 0.004), z), r, r))
    parts = [lp.Part('staff', lp.loft(rings, sides=6), STAFF, 'hand.R'),
             lp.Part('staff_head', lp.jitter(lp.blob((p.x, p.y, 1.84), (0.032, 0.03, 0.045), subdiv=1), 0.006, 4),
                     STAFF, 'hand.R')]
    return parts


def hood():
    """A deep cowl up over the head and shoulders, its peak as high as the hat's tip, so that he stands
    as tall hooded as in the hat (the site scales a model by its height at rest)."""
    levels = [  # (z, centre y, half-width, half-depth, half-opening at the face, radians)
        (1.40, 0.022, 0.215, 0.160, 0.30), (1.49, 0.014, 0.140, 0.140, 0.70), (1.57, 0.004, 0.128, 0.138, 0.82),
        (1.67, 0.002, 0.128, 0.138, 0.78), (1.76, 0.012, 0.106, 0.122, 0.25), (1.84, 0.046, 0.068, 0.084, 0.0),
        (1.92, 0.090, 0.034, 0.044, 0.0), (1.998, 0.135, 0.004, 0.004, 0.0),
    ]
    bm = bmesh.new()
    sides = 12
    grid = []
    for z, cy, rx, ry, a0 in levels:
        row = []
        for k in range(sides + 1):
            a = a0 + (2 * math.pi - 2 * a0) * k / sides
            deep = 0.045 * max(0.0, math.cos(a)) if 1.53 < z < 1.8 else 0.0    # the brow overhangs
            row.append(bm.verts.new(Vector((math.sin(a) * rx, cy - math.cos(a) * ry - deep, z))))
        grid.append(row)
    for r0, r1 in zip(grid, grid[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    return lp.solidify(bm, 0.008)


def hooded_parts():
    """The old man at the parley (The Hobbit ch. 17): wrapped to the chin in a dark cloak, the hood
    drawn forward over a shadowed face; no hat, scarf, beard or staff to know him by."""
    hc = Vector((0, 0.0, 1.605))
    parts = [
        lp.Part('robe', robe(), DRAB, robe_weights),
        lp.Part('belt', belt(), BELT, lp.blend_weights([(1.0, 'hips'), (1.12, 'spine')])),
        lp.Part('cloak', cloak(), CLOAK, CLOAK_WEIGHTS),
        lp.Part('neck', lp.limb((0, 0.02, 1.42), (0, 0.01, 1.56), [0.07, 0.062], sides=8), DRAB,
                lp.blend_weights([(1.47, 'neck'), (1.53, 'head')])),
        lp.Part('skull', lp.blob(hc, (0.08, 0.092, 0.108), subdiv=2), SHADOW, 'head'),
        lp.Part('nose', lp.blob(hc + Vector((0, -0.094, -0.022)), (0.017, 0.026, 0.03), subdiv=1,
                                rotation=Euler((0.3, 0, 0)).to_matrix()), SHADOW, 'head'),
        lp.Part('hood', hood(), CLOAK, lp.blend_weights([(1.42, 'chest'), (1.53, 'head')])),
    ]
    for sgn in (1, -1):
        parts.append(lp.Part('eye', lp.blob(hc + Vector((0.029 * sgn, -0.088, 0.002)), (0.008, 0.005, 0.007), subdiv=1),
                             EYE, 'head'))
    return parts + boots() + arms(DRAB)


# The wounded arm (The Hobbit ch. 18: he meets Bilbo with it in a sling): where the left wrist rests,
# across his middle and just clear of the beard, in metres at 1.75 m.
SLUNG_WRIST = (-0.06, -0.23, 1.15)


def sling_parts():
    """The cloth round the forearm, which goes where the arm goes, and the two ends of it over his
    chest up to the shoulders, one each side of the beard."""
    el, wr = J['elbow.L'], J['wrist.L']
    parts = [lp.Part('sling', lp.limb(el + (wr - el) * 0.08, el + (wr - el) * 0.9, [0.06, 0.068, 0.08], sides=8),
                     SLING, 'forearm.L')]
    for low, high in (((-0.07, -0.21, 1.12), (-0.12, -0.115, 1.43)), ((0.17, -0.14, 1.13), (0.11, -0.105, 1.44))):
        low, high = Vector(low), Vector(high)
        mid = (low + high) / 2 + Vector((0, -0.035, 0))
        parts.append(lp.Part('sling_strap', lp.limb(low, mid, [0.022, 0.02], sides=4), SLING, 'chest'))
        parts.append(lp.Part('sling_strap', lp.limb(mid, high, [0.02, 0.018], sides=4), SLING, 'chest'))
    return parts


def slung(fn):
    """`fn` with the left arm held across the body instead of swinging, and the head a little bowed."""
    def pose(p, j):
        out = fn(p, j)
        x, y, z = out.get('head', (0, 0, 0))
        out['head'] = (x + 6, y, z)
        out.pop('hand.L', None)
        rig._reach(out, j, 'L', SLUNG_WRIST, (1, 0.1, -0.5))
        return out
    return pose


def build_mesh(held=(), hooded=False, staffed=True):
    if hooded:
        return lp.finish('gandalf', hooded_parts() + list(held))
    parts = [
        lp.Part('robe', robe(), ROBE, robe_weights),
        lp.Part('belt', belt(), BELT, lp.blend_weights([(1.0, 'hips'), (1.12, 'spine')])),
        lp.Part('cloak', cloak(), CLOAK, CLOAK_WEIGHTS),
        lp.Part('neck', lp.limb((0, 0.02, 1.42), (0, 0.01, 1.56), [0.05, 0.048], sides=8), SKIN,
                lp.blend_weights([(1.47, 'neck'), (1.53, 'head')])),
    ]
    parts += scarf() + beard() + head() + hat() + boots() + arms() + (staff() if staffed else []) + list(held)
    return lp.finish('gandalf', parts)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    blaze = '--blaze' in args       # the same sword shining by itself: Glamdring among goblins (#288)
    sword = '--sword' in args or blaze   # Glamdring in his free hand (carried.py, #285)
    hooded = '--hooded' in args     # cloaked and hooded, the casket in his hands (#302)
    cloaked = '--cloaked' in args   # the same old man with nothing in his hands, and every clip (#303)
    wounded = '--sling' in args     # his left arm in a sling, after the battle (#305)
    spade = '--spade' in args       # his staff put by, a spade in both hands (#307)
    bag = '--bag' in args           # a sack of gold hanging from his free hand (#307)
    reach = '--reach' in args       # the same with the hand still empty: he stoops for it, to a hobbit
    name = ('gandalf-sling' if wounded else 'gandalf-spade' if spade else 'gandalf-bag' if bag else 'gandalf-reach' if reach else
            'gandalf-hooded' if hooded else 'gandalf-cloaked' if cloaked else
            'gandalf-glamdring-blazing' if blaze else 'gandalf-glamdring' if sword else 'gandalf')
    out = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models' / f'{name}.glb'
    blend = ROOT / 'assets' / 'characters' / 'gandalf' / 'gandalf.blend'
    out.parent.mkdir(parents=True, exist_ok=True)
    blend.parent.mkdir(parents=True, exist_ok=True)

    j = carried.casket_joints(J) if hooded else carried.joints(J) if sword or spade or bag else J
    bones = (carried.casket_bones(rig.BONES) if hooded else
             carried.bones(rig.BONES) if sword or spade or bag else rig.BONES)
    stooped = 'hide'                # the clip in which `--bag` and `--reach` hold the same long reach
    arm = base.build_armature('gandalf', j, bones)
    held = (carried.casket(j) if hooded else
            carried.sword(j, 1.0, scale=1.1, blaze=blaze) if sword else sling_parts() if wounded else
            carried.spade(j, 0.85, 0.36, 0.2, 0.34) if spade else carried.bag(j, 1.4 * carried.GOLD) if bag else ())
    mesh = build_mesh(held, hooded or cloaked, staffed=not spade)
    base.bind(mesh, arm)
    table = rig.clips(HEIGHT, J)
    if cloaked:                     # no staff to plant as he sits: both hands in his lap
        seconds, sit = table['sit']

        def in_lap(p, j):
            pose = sit(p, j)
            rig._reach(pose, j, 'R', (-0.1, -0.3, rig.SIT_HIP + 0.16), (-1, 0.4, -0.2))
            base.hold(pose, j, 'hand.R', bones=rig.BONES)
            return pose
        table['sit'] = (seconds, in_lap)
    if sword:
        table = carried.clips(table, lambda fn: carried.showing(fn, j, bones))
    if wounded:                     # only what the camp asks of him
        table = {c: (table[c][0], slung(table[c][1])) for c in ('idle', 'walk', 'talk')}
    if spade:
        dug = (0.42, 0.95, 34, 8), (0.36, 1.2, 36, 2), (0.5, 0.78, 64, 36), (0.44, 0.84, 48, 30), (0.52, 1.08, 4, 12)
        held_still = carried.clips(table, lambda fn: carried.spaded(fn, j, bones, 0.42, 1.0, 30, 0.34), carried.SPADE_CLIPS)
        held_still['fight'] = (carried.DIG_SECONDS, carried.digging(table['idle'][1], j, bones, dug, 0.34))
        table = held_still
    if bag or reach:                # his own poses but one, the sack only hanging from his free
        held_bones = ('prop',) if bag else ()   # hand: the swaps between these three move nothing

        def sacked(fn, hands=None):
            return carried.bagging(fn, j, bones, hands or {}, held_bones)
        table = carried.clips(table, sacked, ('idle', 'walk', 'talk'))
        table[stooped] = (rig.clips(HEIGHT, J)[stooped][0],   # down and out to what a hobbit holds up
                          sacked(rig.clips(HEIGHT, J)[stooped][1], {'L': carried.TAKING}))
    if hooded:                      # shut at his waist as he comes; raised and open as he speaks
        def offered(forward, up):
            return lambda fn: carried.holding(fn, j, bones, carried.CASKET_WIDTH, forward, up)
        table = {**carried.clips(table, offered(0.55, -0.55), ('idle', 'walk')),
                 **carried.clips(table, offered(0.85, -0.12), ('talk',))}
    made = base.make_clips(arm, table, j)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    if not (sword or hooded or cloaked or wounded or spade or bag or reach):   # the variant's source is this script
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
