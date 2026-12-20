"""Bilbo Baggins, in two looks: built, rigged, animated and exported.

    blender --background --python scripts/models/blender/bilbo.py -- [--look travel] [--wear mithril] [--holds stone|cup|bag|gold|chair|sword] [--hang] [--held] [--grieving] [--out <glb>] [--blend <path>]

`home` (the default, the Unexpected Party) writes the source `assets/characters/bilbo/bilbo.blend`
and the raw export `out/models/bilbo.glb`; `travel` writes `out/models/bilbo-travel.glb` (the
script is its source). `npm run model:pack` then compresses either into assets/ (docs/MODELS.md).

Design, from The Hobbit, chapter 1 (our own, not the films'): a small, comfortable adult with
a round middle; brown curly hair; a simple, good-natured face; bright colours (hobbits favour
green and yellow): a mustard waistcoat with brass buttons, a green coat with short tails, a
white shirt, brown knee breeches; no shoes, big leathery feet with brown curly hair on top.
Low-poly and flat-shaded: detail only where it carries character (curls, feet, buttons, tails).

Travelling (chapter 2 on): he ran out of the door without a hat, a stick or a handkerchief, and
Dwalin lent him a dark-green hood and cloak, both too big for him. So: the same hobbit in shirt
sleeves and waistcoat (the coat stays at home), under a borrowed cloak that hangs nearly to his
ankles, the hood pushed back in folds behind his neck, a brass clasp at the throat. The plain
travelling model alone also has `hang` (hobbit_rig.py): Bilbo clinging on under the eagle. (Not
`--hang`, which is the sword just hung over the mantelpiece.)

Variants of the travelling look, for the treasure hall (#298, #297): `--holds stone` writes
`bilbo-stone.glb`, the Arkenstone held in both hands, `--holds cup` `bilbo-cup.glb`, the great
two-handled cup (ch. 12), and `--wear mithril` `bilbo-mithril.glb`, Thorin's shirt of mail over
his waistcoat (ch. 13).

`--holds chair` writes `bilbo-chair.glb`, for *The Auction at Bag End* (#308): one of his own kitchen
chairs, bought back, carried home upside down on his head (ch. 19). It is the chair the auction kit
stands on the lawn (shire.py, `chair`), in this figure's metres. `--holds sword` writes
`bilbo-sword.glb`, his own little sword borne across both hands, with a `fight` that lifts it on to the
pegs over the mantelpiece, and `--hang` `bilbo-hang.glb`, the same lift with nothing in his hands and a
`talk` that lowers them: the staging swaps one for the other as the kit's sword appears.

`--grieving` writes `bilbo-grieving.glb`, for *Thorin's Farewell* (#305): on his knees by the
pallet, weeping as he walks away, and sitting under the camp's grey blanket (ch. 18).
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import carried  # noqa: E402
import hobbit_rig as rig  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HOLDS = ARGS[ARGS.index('--holds') + 1] if '--holds' in ARGS else None   # stone, cup, two-bags, bag, gold, spade, chair, sword
WEAR = ARGS[ARGS.index('--wear') + 1] if '--wear' in ARGS else None      # mithril
HELD = '--held' in ARGS       # off his feet in Thorin's hands, kicking (#302)
HANG = '--hang' in ARGS       # the sword just hung, his empty hands still up to it (#308)
GRIEVING = '--grieving' in ARGS   # on his knees by the pallet, then alone under a blanket (#305)
assert HOLDS in (None, 'stone', 'cup', 'two-bags', 'bag', 'gold', 'spade', 'chair', 'sword') and WEAR in (None, 'mithril'), (HOLDS, WEAR)
LOOK = ARGS[ARGS.index('--look') + 1] if '--look' in ARGS else ('travel' if HOLDS or WEAR or HELD or HANG or GRIEVING else 'home')
assert LOOK in ('home', 'travel'), LOOK
HEIGHT = 1.05
HEAD_SCALE = 0.9

lp.reset_scene()  # before any material: a reset would delete them

# Colours (flat; sRGB hex)
SKIN = lp.material('skin', '#e2b48f')
HAIR = lp.material('hair', '#6b4527')
SHIRT = lp.material('shirt', '#efe8d8')
WAISTCOAT = lp.material('waistcoat', '#d9a62e')
BRASS = lp.material('brass', '#c99a3c', roughness=0.35, metallic=0.7)
COAT = lp.material('coat', '#3f6b3a')
BREECHES = lp.material('breeches', '#7a5a3a')
EYE = lp.material('eye', '#2b2018', roughness=0.4)
MOUTH = lp.material('mouth', '#a8664f')
CLOAK = lp.material('cloak', '#2f4b39')
HOOD_IN = lp.material('hood_lining', '#24392c')

J = rig.joints_for(HEIGHT)
if LOOK == 'travel':
    J = rig.cloak_joints(J)
SLEEVE = SHIRT if LOOK == 'travel' else COAT

# The torso's cross-sections from the hips up: (z, centre y, half-width, half-depth).
# Centre y goes negative (forward) round the middle: a comfortable belly.
TORSO = [
    (0.40, 0.000, 0.100, 0.082),
    (0.45, -0.004, 0.112, 0.094),
    (0.50, -0.012, 0.121, 0.110),
    (0.56, -0.024, 0.127, 0.126),
    (0.62, -0.024, 0.127, 0.123),
    (0.68, -0.014, 0.125, 0.104),
    (0.735, -0.004, 0.127, 0.090),
    (0.775, 0.004, 0.110, 0.076),
    (0.80, 0.006, 0.060, 0.050),
]


def torso_at(z):
    """(centre y, half-width, half-depth) at height z, between the TORSO sections."""
    if z <= TORSO[0][0]:
        return TORSO[0][1:]
    for a, b in zip(TORSO, TORSO[1:]):
        if z <= b[0]:
            f = (z - a[0]) / (b[0] - a[0])
            return tuple(a[i] + (b[i] - a[i]) * f for i in (1, 2, 3))
    return TORSO[-1][1:]


TORSO_WEIGHTS = lp.blend_weights([(0.52, 'hips'), (0.60, 'spine'), (0.66, 'spine'), (0.73, 'chest')])


def body_rings(z0, z1, grow=0.0, levels=6):
    rings = []
    for i in range(levels):
        z = z0 + (z1 - z0) * i / (levels - 1)
        cy, rx, ry = torso_at(z)
        rings.append(((0, cy, z), rx + grow, ry + grow))
    return rings


limb = lp.limb


def coat_shell():
    """The coat: an open shell round the torso, cut away at the front, with tails at the back."""
    bm = bmesh.new()
    sides, levels = 14, 9
    z_top = 0.785
    grid = []
    for i in range(levels):
        f = i / (levels - 1)
        row = []
        # the front opening: narrow lapels at the top, a wide cutaway over the belly
        gap = 0.55 + 0.85 * (1 - f) ** 1.6
        for k in range(sides + 1):
            a = gap + (2 * math.pi - 2 * gap) * k / sides
            back = (1 - math.cos(a)) / 2          # 0 at the front, 1 at the back
            z_bottom = 0.56 - 0.15 * back ** 1.5  # tails hang lower behind
            z = z_bottom + (z_top - z_bottom) * f
            cy, rx, ry = torso_at(max(z, 0.5))
            flare = 0.012 + max(0.0, 0.5 - z) * 0.25
            p = Vector((math.sin(a) * (rx + flare), cy - math.cos(a) * (ry + flare), z))
            row.append(bm.verts.new(p))
        grid.append(row)
    for r0, r1 in zip(grid, grid[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
    return lp.solidify(bm, 0.007)


def collar():
    rings = [((0, 0.012, 0.775), 0.072, 0.062), ((0, 0.018, 0.835), 0.07, 0.058)]
    shell = lp.loft(rings, sides=8, arc=(1.2, 2 * math.pi - 1.2))
    return lp.solidify(shell, 0.006)


def waistcoat():
    levels = 7
    rings = body_rings(0.50, 0.772, levels=levels)

    def arc(i):
        # a V neck in the top rings, closed below
        f = i / (levels - 1)
        gap = 0.0 if f < 0.55 else 0.6 * ((f - 0.55) / 0.45)
        return (gap, 2 * math.pi - gap)
    return lp.loft(rings, sides=12, arc=arc)


def buttons():
    out = []
    for z in (0.54, 0.585, 0.63, 0.675, 0.715):
        cy, rx, ry = torso_at(z)
        out.append(lp.blob((0, cy - ry - 0.002, z), (0.008, 0.005, 0.008), subdiv=1))
    return out


# Dwalin's cloak, from the hem up: (z, centre y, half-width, half-depth, front opening).
# The opening is the angle from the front (radians) where the cloth starts: over the shoulders
# it nearly meets at the clasp; lower down it falls behind the arms, wide enough to clear them.
CLOAK_PROFILE = [
    (0.10, 0.035, 0.205, 0.175, 1.95),
    (0.25, 0.030, 0.205, 0.165, 1.92),
    (0.40, 0.022, 0.205, 0.155, 1.88),
    (0.55, 0.012, 0.222, 0.150, 1.80),
    (0.66, 0.006, 0.226, 0.142, 1.55),
    (0.73, 0.006, 0.222, 0.134, 1.05),
    (0.775, 0.008, 0.214, 0.122, 0.72),
    (0.80, 0.012, 0.165, 0.098, 0.48),
    (0.825, 0.014, 0.084, 0.07, 0.3),
]


def _cloak_at(z):
    if z <= CLOAK_PROFILE[0][0]:
        return CLOAK_PROFILE[0][1:]
    for a, b in zip(CLOAK_PROFILE, CLOAK_PROFILE[1:]):
        if z <= b[0]:
            f = (z - a[0]) / (b[0] - a[0])
            return tuple(a[i] + (b[i] - a[i]) * f for i in range(1, 5))
    return CLOAK_PROFILE[-1][1:]


def cloak():
    """An open shell from the throat down the back and sides, flaring a little to the hem."""
    bm = bmesh.new()
    sides, levels = 14, 12
    z0, z1 = CLOAK_PROFILE[0][0], CLOAK_PROFILE[-1][0]
    grid = []
    for i in range(levels):
        f = i / (levels - 1)
        z_mid = z0 + (z1 - z0) * f ** 0.9
        cy, w, d, a0 = _cloak_at(z_mid)
        row = []
        for k in range(sides + 1):
            a = a0 + (2 * math.pi - 2 * a0) * k / sides
            back = (1 - math.cos(a)) / 2
            z = z_mid - 0.035 * back * (1 - f)       # the hem dips behind
            fold = 1 + 0.045 * (1 - f) ** 0.7 * math.cos(7 * a)   # soft folds, deepest at the hem
            row.append(bm.verts.new(Vector((math.sin(a) * w * fold, cy - math.cos(a) * d * fold, z))))
        grid.append(row)
    for r0, r1 in zip(grid, grid[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
    return lp.solidify(bm, 0.006)


CLOAK_WEIGHTS = lp.blend_weights([(0.3, 'cloak_low'), (0.5, 'cloak'), (0.68, 'cloak'), (0.76, 'chest')])


def hood():
    """The hood pushed back: a heap of folds on his shoulders behind the neck, its point down the back."""
    c = Vector((0, 0.138, 0.75))
    parts = [
        lp.Part('hood', lp.blob(c, (0.105, 0.036, 0.075), subdiv=1), CLOAK, 'chest'),
        # its opening, turned up behind the neck: the darker lining shows
        lp.Part('hood_fold', lp.blob(c + Vector((0, -0.006, 0.05)), (0.082, 0.032, 0.024), subdiv=1),
                HOOD_IN, 'chest'),
        lp.Part('hood_point', lp.cone(c + Vector((0, 0.0, -0.05)), Vector((0, 0.158, 0.56)), 0.045, sides=5),
                CLOAK, lp.blend_weights([(0.6, 'cloak'), (0.72, 'chest')])),
    ]
    parts.append(lp.Part('clasp', lp.blob((0, -0.064, 0.79), (0.014, 0.008, 0.012), subdiv=1), BRASS, 'chest'))
    return parts


def foot(side):
    """A big bare hobbit foot along -Y, flat underneath, toes and curly hair on top."""
    x = J[f'ankle.{side}'].x
    out = 0.012 * (1 if x > 0 else -1)   # toes point slightly outward
    sections = [  # (y, centre z, half-width, half-height)
        (0.045, 0.034, 0.036, 0.034),
        (0.015, 0.046, 0.044, 0.046),
        (-0.04, 0.040, 0.052, 0.040),
        (-0.095, 0.029, 0.060, 0.029),
        (-0.14, 0.022, 0.058, 0.022),
        (-0.165, 0.016, 0.046, 0.016),
    ]
    rings = []
    for y, zc, rw, rh in sections:
        t = max(0.0, -y) / 0.165
        rings.append(((x + out * t, y, zc), rw, rh))
    parts = [lp.Part(f'foot.{side}', lp.loft(rings, sides=8, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))),
                     SKIN, f'foot.{side}')]
    # toes: a row of little rounded bumps
    sgn = 1 if x > 0 else -1
    for i, (dx, r) in enumerate([(-0.034, 0.017), (-0.012, 0.015), (0.008, 0.014), (0.026, 0.013), (0.041, 0.012)]):
        tx = x + out + dx * sgn
        ty = -0.168 + abs(dx) * 0.35
        parts.append(lp.Part(f'toe{i}.{side}', lp.blob((tx, ty, r * 0.9), (r, r * 1.1, r * 0.95), subdiv=1),
                             SKIN, f'foot.{side}'))
    # brown curly hair on top of the foot
    rnd = lp.seeded(7 if side == 'L' else 11)
    for i in range(14):
        fy = -0.0 - 0.11 * i / 13
        sec = next(s for s in sections if s[0] <= fy + 0.03)
        fx = x + out * (-fy / 0.165) + rnd.uniform(-0.6, 0.6) * sec[2] * 0.6
        fz = sec[1] + sec[3] * 0.8
        r = rnd.uniform(0.014, 0.019)
        parts.append(lp.Part(f'foothair{i}.{side}', lp.blob((fx, fy, fz), (r, r, r * 0.8), subdiv=1,
                                                            rotation=Euler((rnd.uniform(0, 3), 0, rnd.uniform(0, 3))).to_matrix()),
                             HAIR, f'foot.{side}'))
    return parts


def hand(side):
    w, tip = J[f'wrist.{side}'], J[f'hand_tip.{side}']
    c = w + (tip - w) * 0.55
    sgn = 1 if w.x > 0 else -1
    parts = [
        lp.Part(f'palm.{side}', lp.blob(c, (0.020, 0.030, 0.042), subdiv=1), SKIN, f'hand.{side}'),
        lp.Part(f'thumb.{side}', lp.blob(c + Vector((-0.012 * sgn, -0.022, 0.012)), (0.011, 0.012, 0.02), subdiv=1),
                SKIN, f'hand.{side}'),
    ]
    return parts


def head():
    hc = Vector((0, -0.004, 0.928))
    parts = [
        lp.Part('skull', lp.blob(hc, (0.077, 0.084, 0.094), subdiv=2), SKIN, 'head'),
        lp.Part('cheeks', lp.blob(hc + Vector((0, -0.028, -0.042)), (0.066, 0.058, 0.05), subdiv=1), SKIN, 'head'),
        lp.Part('nose', lp.blob(hc + Vector((0, -0.088, -0.012)), (0.016, 0.02, 0.019), subdiv=1), SKIN, 'head'),
        lp.Part('mouth', lp.box(hc + Vector((0, -0.08, -0.05)), (0.026, 0.006, 0.006)), MOUTH, 'head'),
    ]
    for sgn in (1, -1):
        parts += [
            lp.Part('eye', lp.blob(hc + Vector((0.029 * sgn, -0.078, 0.004)), (0.009, 0.006, 0.009), subdiv=1), EYE, 'head'),
            lp.Part('brow', lp.box(hc + Vector((0.03 * sgn, -0.08, 0.022)), (0.03, 0.012, 0.009),
                                   rotation=Euler((0, 0.12 * sgn, 0)).to_matrix()), HAIR, 'head'),
            lp.Part('ear', lp.blob(hc + Vector((0.078 * sgn, 0.004, 0.0)), (0.012, 0.02, 0.028), subdiv=1), SKIN, 'head'),
            # only slightly pointed
            lp.Part('ear_tip', lp.cone(hc + Vector((0.08 * sgn, 0.008, 0.016)), hc + Vector((0.09 * sgn, 0.016, 0.046)),
                                       0.01, sides=4), SKIN, 'head'),
        ]
    # chunky faceted curls over the crown, the back and the sides, leaving the face clear
    rnd = lp.seeded(3)
    n = 90
    golden = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        r = math.sqrt(1 - z * z)
        a = golden * i
        d = Vector((math.cos(a) * r, math.sin(a) * r, z))
        if d.z < -0.15:
            continue                        # nothing under the jaw
        if d.y < -0.25 and d.z < 0.42:
            continue                        # the face
        if abs(d.x) > 0.7 and d.z < 0.15 and d.y > -0.2:
            continue                        # the ears show through
        if d.z < 0.05 and d.y < 0.1:
            continue                        # cheeks and jaw stay bare
        p = hc + Vector((d.x * 0.082, d.y * 0.09, d.z * 0.098)) + d * 0.008
        size = rnd.uniform(0.024, 0.032)
        rot = Euler((rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3))).to_matrix()
        parts.append(lp.Part(f'curl{i}', lp.blob(p, (size, size, size * 0.85), subdiv=1, rotation=rot), HAIR, 'head'))
    # film-like proportions: a head about a sixth of his height, not a toy's
    pivot = Matrix.Translation((0, 0, 0.85))
    shrink = pivot @ Matrix.Scale(HEAD_SCALE, 4) @ pivot.inverted()
    for p in parts:
        bmesh.ops.transform(p.bm, matrix=shrink, verts=p.bm.verts)
    return parts


def build_parts():
    """Every part of him, not yet joined: barrels.py rides him astride."""
    parts = []
    # breeches: seat and thighs, to just below the knee
    parts.append(lp.Part('seat', lp.loft(body_rings(0.415, 0.525, grow=-0.004, levels=4), sides=12),
                         BREECHES, lp.blend_weights([(0.5, 'hips'), (0.56, 'spine')])))
    for s in ('L', 'R'):
        hip, knee, ankle = J[f'hip.{s}'], J[f'knee.{s}'], J[f'ankle.{s}']
        top = hip + Vector((0, -0.005, 0.03))
        parts.append(lp.Part(f'thigh.{s}', limb(top, knee + Vector((0, 0, -0.012)), [0.058, 0.06, 0.054, 0.047]),
                             BREECHES, f'thigh.{s}'))
        parts.append(lp.Part(f'cuff.{s}', limb(knee + Vector((0, 0, 0.002)), knee + Vector((0, 0, -0.022)), [0.048, 0.048]),
                             BREECHES, f'shin.{s}'))
        parts.append(lp.Part(f'shin.{s}', limb(knee, ankle + Vector((0, 0, -0.01)), [0.04, 0.045, 0.038, 0.033]),
                             SKIN, f'shin.{s}'))
        parts += foot(s)
    # shirt (seen at the neck and the V of the waistcoat), waistcoat, buttons, coat
    parts.append(lp.Part('shirt', lp.loft(body_rings(0.66, 0.80, grow=-0.006, levels=4), sides=12), SHIRT, TORSO_WEIGHTS))
    parts.append(lp.Part('shirt_collar', limb((0, 0.004, 0.775), (0, 0.006, 0.81), [0.052, 0.047], sides=9),
                         SHIRT, lp.blend_weights([(0.78, 'chest'), (0.81, 'neck')])))
    parts.append(lp.Part('waistcoat', waistcoat(), WAISTCOAT, TORSO_WEIGHTS))
    parts += [lp.Part('button', bm, BRASS, TORSO_WEIGHTS) for bm in buttons()]
    if LOOK == 'home':
        parts.append(lp.Part('coat', coat_shell(), COAT, lp.blend_weights([(0.5, 'hips'), (0.58, 'spine'), (0.66, 'spine'), (0.73, 'chest')])))
        parts.append(lp.Part('coat_collar', collar(), COAT, lp.blend_weights([(0.79, 'chest'), (0.83, 'neck')])))
    else:
        parts.append(lp.Part('cloak', cloak(), CLOAK, CLOAK_WEIGHTS))
        parts += hood()
    # sleeves, shirt cuffs, hands
    for s in ('L', 'R'):
        sh, el, wr = J[f'shoulder.{s}'], J[f'elbow.{s}'], J[f'wrist.{s}']
        parts.append(lp.Part(f'shoulder.{s}', lp.blob(sh + Vector((0, 0.004, -0.004)), (0.038, 0.042, 0.036), subdiv=2),
                             SLEEVE, lp.blend_weights([(0.72, f'upper_arm.{s}'), (0.78, 'chest')])))
        parts.append(lp.Part(f'upper_arm.{s}', limb(sh, el, [0.042, 0.04, 0.036]), SLEEVE, f'upper_arm.{s}'))
        parts.append(lp.Part(f'elbow.{s}', lp.blob(el, (0.036, 0.036, 0.036), subdiv=1), SLEEVE, f'forearm.{s}'))
        parts.append(lp.Part(f'forearm.{s}', limb(el, wr + (wr - el).normalized() * 0.006, [0.035, 0.034, 0.038]),
                             SLEEVE, f'forearm.{s}'))
        parts.append(lp.Part(f'shirt_cuff.{s}', limb(wr - (wr - el).normalized() * 0.002, wr + (wr - el).normalized() * 0.016,
                                                      [0.03, 0.028]), SHIRT, f'forearm.{s}'))
        parts += hand(s)
    # neck and head
    parts.append(lp.Part('neck', limb((0, 0.006, 0.77), (0, 0.0, 0.87), [0.041, 0.04, 0.042], sides=8),
                         SKIN, lp.blend_weights([(0.8, 'neck'), (0.86, 'head')])))
    parts += head()
    return parts


def mail_parts():
    """The shirt of mail over his waistcoat: a body to the thighs, two darker bands that read as
    links and a gold collar, and sleeves to the wrists: he stands with his forearms across his chest,
    and in white shirt sleeves they read as a light on the mail."""
    silver = carried.mail_silver()
    dark = lp.material('mail_shade', '#a6afbb', roughness=0.35, metallic=0.7)
    gold = lp.material('mail_gold', '#d0a640', roughness=0.35, metallic=0.5)
    weights = lp.blend_weights([(0.5, 'hips'), (0.56, 'spine'), (0.66, 'spine'), (0.73, 'chest')])
    parts = [lp.Part('mail', lp.loft(body_rings(0.46, 0.79, grow=0.012, levels=8), sides=12), silver, weights),
             lp.Part('mail_hem', lp.loft(body_rings(0.45, 0.485, grow=0.018, levels=2), sides=12), dark, weights),
             lp.Part('mail_band', lp.loft(body_rings(0.6, 0.63, grow=0.017, levels=2), sides=12), dark, weights),
             lp.Part('mail_collar', limb((0, 0.004, 0.77), (0, 0.005, 0.805), [0.066, 0.056], sides=9), gold,
                     lp.blend_weights([(0.78, 'chest'), (0.81, 'neck')]))]
    for s in ('L', 'R'):
        sh, el, wr = J[f'shoulder.{s}'], J[f'elbow.{s}'], J[f'wrist.{s}']
        parts.append(lp.Part(f'mail_shoulder.{s}', lp.blob(sh + Vector((0, 0.004, -0.004)), (0.039, 0.043, 0.037), subdiv=2),
                             silver, lp.blend_weights([(0.72, f'upper_arm.{s}'), (0.78, 'chest')])))
        parts.append(lp.Part(f'mail_sleeve.{s}', limb(sh, el, [0.044, 0.043, 0.041]), silver, f'upper_arm.{s}'))
        parts.append(lp.Part(f'mail_elbow.{s}', lp.blob(el, (0.041, 0.041, 0.041), subdiv=1), silver, f'forearm.{s}'))
        parts.append(lp.Part(f'mail_forearm.{s}', limb(el, wr, [0.04, 0.039, 0.042]), silver, f'forearm.{s}'))
    return parts


def build_mesh():
    return lp.finish('bilbo', build_parts())


def pose_held(p, j):
    """Held up by the waist with nothing under him: legs kicking in turn, hands at the grip."""
    s = math.sin(2 * math.pi * p)
    pose = {'spine': (-6, 0, 4 * s), 'chest': (-4, 0, 3 * s), 'neck': (4, 0, 0), 'head': (2, 0, -10 * s)}
    for side, k, spread in (('L', s, -14), ('R', -s, 14)):
        rig._leg(pose, side, -24 - 30 * k, 46 + 30 * k, toe=30, spread=spread)
        rig._arm(pose, side, 8 + 10 * k, 84, out=30, twist=0, wrist=8)
    return pose


# --- after the battle (The Hobbit ch. 18): beside Thorin, and afterwards alone --------------------

BLANKET_GREY = lp.material('blanket', '#70736f')     # the camp's (dale.py), which he takes up
BLANKET_HEM = lp.material('blanket_hem', '#4c4f4b')   # its turned edge: where the two sides lap
BLANKET_FOLD = lp.material('blanket_fold', '#5f625e')  # the hollows between its pleats
# The blanket as it lies round him sitting, measured on the posed figure (metres at 1.05 m):
# (height, front y, back y, half-width, open, lap), from its hem on the stone up to the neck (-y is
# ahead of him). It is no wider than he is by more than a finger: over his sloping shoulders, down
# his sides and his hunched back, and brought across his chest. `open` is how far from straight
# ahead its inner side starts, in radians, so below it parts over his shins and feet; `lap` is how
# far the outer side is carried past the mirror of that, over the inner one.
BLANKET_PROFILE = [
    (0.225, -0.260, 0.165, 0.162, 0.72, 0.00),
    (0.300, -0.265, 0.142, 0.160, 0.56, 0.00),
    (0.385, -0.222, 0.138, 0.185, 0.32, 0.10),
    (0.465, -0.215, 0.152, 0.198, 0.12, 0.34),
    (0.545, -0.228, 0.152, 0.212, 0.12, 0.30),
    (0.610, -0.212, 0.132, 0.206, 0.14, 0.12),
    (0.660, -0.185, 0.104, 0.150, 0.18, -0.20),
    (0.700, -0.125, 0.046, 0.072, 0.30, -0.45),
    (0.716, -0.085, -0.035, 0.004, 0.30, -0.45),   # closed behind his neck, under his head
]
KNEE_UP = 0.05          # the knee joint over the ground he kneels on, metres at 1.05 m


def blanket_parts(joints, bones):
    """The blanket wrapped round him, on a bone of its own seen only as he sits: drawn here round
    the figure as he sits, then carried back through that pose to the rest it is bound in."""
    k = joints['hips'].z / 0.47
    at, turn = rig.placed(pose_weep(0.0, joints), joints, 'blanket', bones)
    back = turn.inverted()

    def rest(v):
        return joints['blanket'] + back @ (v * k - at)

    def point(i, a, out=0.0):
        z, front, behind, w = BLANKET_PROFILE[i][:4]
        cy, d = (front + behind) / 2, (behind - front) / 2
        # pleats that only ever stand out, deep at the hem and gone at the collar, and a hem that
        # lies unevenly on the stone: cloth, not a shell
        fold = 1 + (0.09, 0.08, 0.05, 0.035, 0.02, 0.01, 0.0, 0.0, 0.0)[i] * max(0.0, math.cos(6 * a + 0.6)) ** 0.6
        if i == 0:
            z += 0.03 * max(0.0, math.cos(5 * a + 1.3))
        return Vector((math.sin(a) * (w * fold + out), cy - math.cos(a) * (d * fold + out), z))

    # a = 0 is straight ahead: the inner side starts `open` past it, the outer one comes round
    def turn_at(i, n):
        _, _, _, _, gap, lap = BLANKET_PROFILE[i]
        return gap + (2 * math.pi - 2 * gap + lap) * n / sides

    def lies(i, n):
        """How far out the cloth stands at corner n: the lapping side lies over the other."""
        return 0.016 * n / sides

    sides = 30
    cloth, hem = bmesh.new(), bmesh.new()
    grid = [[cloth.verts.new(rest(point(i, turn_at(i, n), lies(i, n)))) for n in range(sides + 1)]
            for i in range(len(BLANKET_PROFILE))]
    hollows = bmesh.new()
    shade = [[hollows.verts.new(v.co) for v in row] for row in grid]
    for i in range(len(grid) - 1):
        for n in range(sides):
            a = turn_at(i, n + 0.5)
            r0, r1 = (shade if i < 5 and math.cos(6 * a + 0.6) < -0.3 else grid)[i:i + 2]
            (hollows if r0 is shade[i] else cloth).faces.new((r0[n], r0[n + 1], r1[n + 1], r1[n]))
    for bm in (cloth, hollows):
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    # its two turned edges: what shows it is a cloth held round him, and where it parts
    for side, lift in ((0, 0.010), (sides, 0.026)):
        rows = [(hem.verts.new(rest(point(i, turn_at(i, side) - (0.01 if side == 0 else 0.17), lift))),
                 hem.verts.new(rest(point(i, turn_at(i, side) + (0.17 if side == 0 else 0.01), lift))))
                for i in range(len(BLANKET_PROFILE))]
        for (a, b), (c, d) in zip(rows, rows[1:]):
            hem.faces.new((a, b, d, c))
    return [lp.Part('blanket', lp.solidify(cloth, 0.012), BLANKET_GREY, 'blanket'),
            lp.Part('blanket_folds', lp.solidify(hollows, 0.012), BLANKET_FOLD, 'blanket'),
            lp.Part('blanket_hem', lp.solidify(hem, 0.008), BLANKET_HEM, 'blanket')]


def kneeling(p, j, lean, bow, hands, turn=0.0):
    """On both knees, sat back a little, the shins along the ground behind. `hands` is where each
    wrist rests (metres at 1.05 m), `lean` the back's and `bow` the head's."""
    s = math.sin(2 * math.pi * p)
    k = j['hips'].z / 0.47
    thigh = 20
    pose = {
        'hips_loc': (0, 0, (KNEE_UP + 0.2 * math.cos(math.radians(thigh))) * k - j['hips'].z),
        'spine': (lean * 0.6, 0, 0), 'chest': (lean * 0.4 + 1.2 * s, 0, 0),
        'neck': (bow * 0.4, 0, 0), 'head': (bow * 0.6, turn, 0),
        # the travelling cloak falls behind him and lies on the ground over his heels
        'cloak': (20 - lean, 0, 0), 'cloak_low': (36, 0, 0),
    }
    for side, spread in (('L', -5), ('R', 5)):
        rig._leg(pose, side, -thigh, 90 + thigh, toe=165, spread=spread)
    for side, at in zip(('L', 'R'), hands):
        rig.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', Vector(at) * k,
                  (1 if side == 'L' else -1, 0.4, -0.4), rig.CLOAK_BONES)
    return pose


def pose_kneel(p, j):
    """Kneeling, hands clasped before him, his eyes on the pallet."""
    return kneeling(p, j, 8, 10, ((0.025, -0.15, 0.37), (-0.025, -0.15, 0.385)))


def pose_kneel_talk(p, j):
    """Speaking low from his knees: one hand comes out towards who he speaks to."""
    s = (1 - math.cos(2 * math.pi * p)) / 2
    return kneeling(p, j, 10, 6 - 8 * s, ((0.04, -0.14, 0.34), (-0.07, -0.17 - 0.05 * s, 0.37 + 0.03 * s)),
                    turn=4 * math.sin(2 * math.pi * p))


def to_eyes(pose, j, elbow=(-1, -0.4, -1)):
    """His right hand up to his eyes, wherever the pose has his head."""
    at, turn = rig.placed(pose, j, 'head', rig.CLOAK_BONES)
    face = at + turn @ (Vector((-0.035, -0.115, 0.035)) * (j['hips'].z / 0.47))
    rig.reach(pose, j, 'upper_arm.R', 'forearm.R', face, elbow, rig.CLOAK_BONES)


def pose_kneel_bowed(p, j):
    """Bowed right over, one hand on the edge of the pallet and one to his eyes, shaking."""
    sob = max(0.0, math.sin(2 * math.pi * 3 * p))
    pose = kneeling(p, j, 30 + 3 * sob, 26 + 2 * sob, ((0.075, -0.25, 0.25), (-0.075, -0.25, 0.25)))
    to_eyes(pose, j)
    return pose


def pose_weep_walk(p, j):
    """Walking away from the pallet, head down, a hand to his eyes."""
    pose = rig.pose_walk(p, j)
    pose.update({'spine': (9, 0, 0), 'chest': (6, 0, 0), 'neck': (8, 0, 0), 'head': (16, 0, 4),
                 'cloak': (-7, 0, 0), 'cloak_low': (4, 0, 0)})
    to_eyes(pose, j)
    return pose


def pose_weep(p, j):
    """Sitting alone under the blanket, his feet drawn up onto the stone, bowed over his knees,
    a hand to his eyes, his shoulders shaking."""
    k = j['hips'].z / 0.47
    sob = max(0.0, math.sin(2 * math.pi * 3 * p))
    pose = {
        'spine': (10, 0, 0), 'chest': (8 + 3.5 * sob, 0, 0),
        'neck': (8 + sob, 0, 0), 'head': (15 + 2 * sob, 0, 5),
        'put_away': ('cloak',),   # his own cloak is all under the blanket, and would show through it
        'hips_loc': (0, 0, (rig.SIT_HIP + rig.THIGH_RADIUS) * k - j['hips'].z),
    }
    for side in ('L', 'R'):
        ankle = j[f'ankle.{side}']
        rig.reach(pose, j, f'thigh.{side}', f'shin.{side}',
                  (ankle.x * 1.15, -0.165 * k, rig.SIT_HIP * k + ankle.z), (0, -0.3, 1), rig.CLOAK_BONES)
        rig.hold(pose, j, f'foot.{side}', bones=rig.CLOAK_BONES)
    to_eyes(pose, j, (-0.2, 0.3, -1))   # the elbow down by his side, under the cloth
    rig.reach(pose, j, 'upper_arm.L', 'forearm.L', Vector((0.05, -0.15, rig.SIT_HIP + 0.12)) * k,
              (1, 0.4, -0.2), rig.CLOAK_BONES)
    return pose


# --- his own chair, carried home (The Hobbit ch. 19) ----------------------------------------------

CHAIR_PIVOT = Vector((0, 0, 0.8))   # the prop bone, on his head: the chair turns about it
CHAIR_UP = (-90, 0, 0)              # what was modelled forward of the pivot stands above it
CHAIR_UNIT = 1.05 / 0.82            # metres of this figure to one unit of a tile


def chair_parts():
    """The kit's kitchen chair (shire.py, `chair`) upside down on his head: the seat on his curls,
    the legs in the air and the back hanging down behind him. Built where it is carried, then turned
    back to where the bone rests, hanging forward, so that it never changes how tall he stands."""
    wood, dark = lp.material('wood', '#7a5233'), lp.material('wood_dark', '#55382a')
    back = Matrix.Rotation(math.radians(90), 3, 'X')   # CHAIR_UP, undone
    u = CHAIR_UNIT
    seat_at = Vector((0, 0.03, 1.052 + 0.035 * u / 2))
    parts = []

    def part(name, centre, size, mat):
        bm = lp.box(centre, size)
        for v in bm.verts:
            v.co = CHAIR_PIVOT + back @ (v.co - CHAIR_PIVOT)
        parts.append(lp.Part(name, bm, mat, 'prop'))

    part('chair_seat', seat_at, (0.3 * u, 0.3 * u, 0.035 * u), wood)
    for x in (-0.12, 0.12):
        for y in (-0.12, 0.12):
            part('chair_leg', seat_at + Vector((x * u, y * u, 0.1 * u)), (0.035 * u, 0.035 * u, 0.17 * u), dark)
    for x in (-0.13, 0.13):
        part('chair_post', seat_at + Vector((x * u, 0.14 * u, -0.17 * u)), (0.035 * u, 0.035 * u, 0.34 * u), dark)
    part('chair_rail', seat_at + Vector((0, 0.14 * u, -0.29 * u)), (0.3 * u, 0.035 * u, 0.09 * u), wood)
    return parts


def chaired(fn, joints, bones):
    """`fn` with both hands up to the sides of the seat, and the chair level on his head."""
    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        for side, sgn in (('L', 1), ('R', -1)):
            rig.reach(pose, joints, f'upper_arm.{side}', f'forearm.{side}', (0.2 * sgn, -0.02, 1.02), (sgn, 0.1, -0.2), bones)
            rig.hold(pose, joints, f'hand.{side}', (180, 0, 0), bones=bones)
        rig.hold(pose, joints, 'prop', CHAIR_UP, bones)
        return pose
    return pose_fn


# Where the kit's sword hangs (shire.py, `SWORD_AT`) from where he stands on the footstool before it
# (`FOOTSTOOL`): ahead of him and above his soles, in this figure's metres.
PEGS = (0.20 * CHAIR_UNIT, 0.76 * CHAIR_UNIT)


def variant_clips(table, joints, bones):
    """A variant keeps only the clips its scene plays (carried.py: each is bytes downloaded)."""
    if GRIEVING:
        return {'idle': (3.2, pose_kneel), 'talk': (2.4, pose_kneel_talk), 'hide': (3.0, pose_kneel_bowed),
                'walk': (table['walk'][0], pose_weep_walk), 'sit': (3.6, pose_weep)}
    if HOLDS == 'two-bags':
        # both held out before him, and higher as he offers them up to a wizard; low at his sides as
        # he walks; down at the pit, resting on the earth, as he takes them up
        def both(clip, fn):
            at = {'walk': (0.12, 0.22, -0.82), 'hide': (0.1, 0.55, -0.84), 'talk': carried.OFFERED}.get(clip, (0.34, 0.8, -0.24))
            return carried.bagging(fn, joints, bones, {'L': at, 'R': at}, ('prop', 'prop2'))
        table = {c: (table[c][0], both(c, table[c][1])) for c in carried.TWO_BAG_CLIPS}
    elif HOLDS in ('bag', 'gold'):
        def one(clip, fn):
            at = {'walk': (0.12, 0.22, -0.82), 'talk': carried.OFFERED}.get(clip, (0.14, 0.74, -0.32))
            return carried.bagging(fn, joints, bones, {'L': at}, ('prop',))
        table = {c: (table[c][0], one(c, table[c][1])) for c in carried.BAG_CLIPS}
    elif HOLDS == 'chair':
        table = {c: (table[c][0], chaired(table[c][1], joints, bones)) for c in ('idle', 'walk')}
    elif HOLDS == 'sword' or HANG:
        held = {c: (table[c][0], carried.hanging(table[c][1], joints, bones, PEGS)) for c in ('idle', 'walk')}
        lift = carried.hanging(table['idle'][1], joints, bones, PEGS, carried.lift)
        held['fight'] = (carried.HANG_SECONDS, lift)
        table = held if HOLDS else {'idle': table['idle'], 'fight': held['fight'], 'talk': (
            carried.LOWER_SECONDS, carried.lowering(lift, table['idle'][1], joints, bones))}
    elif HOLDS == 'spade':
        dug = (0.24, 0.46, 30, 8), (0.2, 0.62, 34, 2), (0.3, 0.42, 64, 34), (0.26, 0.45, 48, 28), (0.32, 0.56, 4, 12)
        held = {c: (table[c][0], carried.spaded(table[c][1], joints, bones, 0.24, 0.47, 30, 0.2))
                for c in carried.SPADE_CLIPS}
        held['fight'] = (carried.DIG_SECONDS, carried.digging(table['idle'][1], joints, bones, dug, 0.2))
        table = held
    elif HOLDS == 'stone':
        # crouched, the hands are down and out where the stone lay; standing, it is before his chest
        def cupped(clip, fn):
            forward, up = (0.8, -0.55) if clip == 'hide' else (0.62, -0.38)
            return carried.holding(fn, joints, bones, carried.ARKENSTONE_WIDTH, forward, up)
        table = {c: (table[c][0], cupped(c, table[c][1])) for c in carried.ARKENSTONE_CLIPS}
    elif HOLDS == 'cup':
        # by its handles: crouched, down where it stood; standing and walking, before his middle
        def by_handles(clip, fn):
            forward, up = (0.85, -0.62) if clip == 'hide' else (0.66, -0.52)
            return carried.holding(fn, joints, bones, carried.CUP_WIDTH, forward, up)
        table = {c: (table[c][0], by_handles(c, table[c][1])) for c in carried.CUP_CLIPS}
    elif WEAR:
        table = {c: table[c] for c in carried.MAIL_CLIPS}
    elif HELD:
        # the same whether he speaks, keeps still or is being lifted (`hide`)
        table = rig.with_cloak({c: (0.9, pose_held) for c in ('idle', 'talk', 'hide')})
    return table


def main():
    name = 'bilbo' if LOOK == 'home' else 'bilbo-travel'
    if HOLDS:
        name = f'bilbo-{HOLDS}'
    elif WEAR:
        name = f'bilbo-{WEAR}'
    elif HELD:
        name = 'bilbo-held'
    elif HANG:
        name = 'bilbo-hang'
    elif GRIEVING:
        name = 'bilbo-grieving'
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / f'{name}.glb'
    out.parent.mkdir(parents=True, exist_ok=True)

    travel = LOOK == 'travel'
    joints, bones = J, rig.CLOAK_BONES if travel else None
    if HOLDS == 'two-bags':
        joints, bones = carried.two_bag_joints(J), carried.two_bag_bones(rig.CLOAK_BONES)
    elif HOLDS == 'chair':
        joints = dict(J, prop=CHAIR_PIVOT, prop_tip=CHAIR_PIVOT + Vector((0, -0.12, 0)))
        bones = dict(rig.CLOAK_BONES, prop=('prop', 'prop_tip', 'head'))
    elif HOLDS == 'sword':
        joints, bones = carried.joints(J, 'R'), carried.bones(rig.CLOAK_BONES, 'R')
    elif HOLDS:
        joints, bones = carried.joints(J), carried.bones(rig.CLOAK_BONES)
    if GRIEVING:
        joints = dict(J, blanket=Vector((0, 0, 0.78)), blanket_tip=Vector((0, 0, 0.7)))
        bones = dict(rig.CLOAK_BONES, blanket=('blanket', 'blanket_tip', 'chest'))
    arm = rig.build_armature('bilbo', joints, bones)
    parts = build_parts()
    if WEAR:
        parts += mail_parts()
    if HOLDS == 'two-bags':
        parts += carried.bag(joints, 1.3 * carried.GOLD) + carried.bag(joints, 1.3 * carried.GOLD, 'prop2')
    elif HOLDS in ('bag', 'gold'):   # `gold` is the troll gold's sack (carried.GOLD), `bag` the one he carries home
        parts += carried.bag(joints, 1.3 * (carried.GOLD if HOLDS == 'gold' else 1))
    elif HOLDS == 'chair':
        parts += chair_parts()
    elif HOLDS == 'sword':
        parts += carried.little_sword(joints, CHAIR_UNIT)
    elif HOLDS == 'spade':
        parts += carried.spade(joints, 0.56, 0.22, 0.14, 0.2)
    elif HOLDS:
        parts += carried.great_cup(joints) if HOLDS == 'cup' else carried.arkenstone(joints)
    if GRIEVING:
        parts += blanket_parts(joints, bones)
    mesh = lp.finish('bilbo', parts)
    rig.bind(mesh, arm)
    table = rig.clips(HEIGHT, joints)
    if name == 'bilbo-travel':   # he clings to Dori's legs under the eagle (ch. 6, #404)
        table['hang'] = (rig.HANG_SECONDS, rig.pose_hang)
    table = rig.with_cloak(table) if travel else table
    if HOLDS or WEAR or HELD or HANG or GRIEVING:
        table = variant_clips(table, joints, bones)
    made = rig.make_clips(arm, table, joints)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    # the travelling look's source is this script; `--blend <path>` saves a copy for review renders
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if not travel or blend:
        blend = blend or ROOT / 'assets' / 'characters' / 'bilbo' / 'bilbo.blend'
        blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    rig.export_glb(out, [arm, mesh])
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
