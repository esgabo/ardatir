"""What a figure shows in its hands: a sword, a map, a pick or a key. A carried thing is a variant of
the figure's model (#256), so a staging picks it with `becomes`; the figure's usual model is left as
it is.

The thing is skinned to one bone, `prop`, under one hand. It is modelled hanging forward from the
hand, so that however long, it never changes how tall the figure stands, and every clip of the
variant turns the bone to where it is shown. A variant keeps only the clips its scene plays (`CLIPS`
and what a pick or a key adds): each is bytes a visitor downloads.

A pick is swung two-handed in `fight`, and a key is put in a lock and turned in `fight` (#296).
"""

import math

import bmesh
from mathutils import Vector

import hobbit_rig as base
import lowpoly as lp

CLIPS = ('idle', 'walk', 'talk')


def _hand(j, s='L'):
    return j[f'wrist.{s}'] + (j[f'hand_tip.{s}'] - j[f'wrist.{s}']) * 0.52


def joints(j, side='L'):
    """`j` plus the prop bone's: at one hand (the left, unless said)."""
    grip = _hand(j, side)
    return {**j, 'prop': grip, 'prop_tip': grip + Vector((0, -0.12, 0))}


def bones(rig_bones, side='L'):
    return {**rig_bones, 'prop': ('prop', 'prop_tip', f'hand.{side}')}


def _box(centre, size, mat, name):
    return lp.Part(name, lp.box(centre, size), mat, 'prop')


def _shining(name, colour, light, strength):
    """A flat colour that shines by itself. A finish of its own, so it stays one draw call (not a
    `glow-*` material: those are a kit's, dimmed with its lamps)."""
    mat = lp.material(name, colour, roughness=0.95)
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Emission Color'].default_value = (*lp.srgb(light), 1.0)
    bsdf.inputs['Emission Strength'].default_value = strength
    return mat


# --- the sword ---------------------------------------------------------------------------------

def sword(j, length, scale=1.0, blaze=False):
    """An elven blade, long and leaf-shaped, lying forward (-Y) from the grip at rest. `blaze` makes
    it shine blue-white by itself, as it does when goblins are near (a finish of its own)."""
    steel = (_shining('blade_blaze', '#e8f4ff', '#a9d4ff', 3.0) if blaze
             else lp.material('elf_steel', '#e8eef6', roughness=0.2, metallic=0.5))
    gold = lp.material('hilt_gold', '#d0a640', roughness=0.35, metallic=0.5)
    wrap = lp.material('hilt_wrap', '#54332a', roughness=0.8)
    g = j['prop']
    s = scale

    def at(y, x=0.0, z=0.0):
        return (g.x + x, g.y - y, g.z + z)

    parts = [lp.Part('hilt', lp.limb(at(-0.09 * s), at(0.07 * s), [0.024 * s, 0.024 * s], sides=6), wrap, 'prop'),
             _box(at(-0.11 * s), (0.055 * s, 0.045 * s, 0.055 * s), gold, 'pommel'),
             _box(at(0.085 * s), (0.20 * s, 0.035 * s, 0.045 * s), gold, 'guard')]
    outline = [(-0.030, 0.10), (-0.046, length * 0.62), (-0.030, length * 0.88), (0.0, length),
               (0.030, length * 0.88), (0.046, length * 0.62), (0.030, 0.10)]
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new(at(y, x * s, -0.010)) for x, y in outline])
    top = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, 0, 0.020),
                        verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(lp.Part('blade', bm, steel, 'prop'))
    return parts


SHOWN = (-80, -12, 0)   # the blade turned up, leaning a little out from the body


def showing(fn, j, rig_bones):
    """`fn` with the sword held up in the left hand, out before the shoulder."""
    arm = (j['shoulder.L'] - j['elbow.L']).length + (j['elbow.L'] - j['wrist.L']).length

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        shoulder, _ = base.placed(pose, j, 'upper_arm.L', rig_bones)
        wrist = shoulder + Vector((0.30, -0.66, -0.30)) * arm
        base.reach(pose, j, 'upper_arm.L', 'forearm.L', wrist, (1, 0.2, -0.6), rig_bones)
        base.hold(pose, j, 'hand.L', bones=rig_bones)
        base.hold(pose, j, 'prop', SHOWN, rig_bones)
        return pose
    return pose_fn


# --- the map -----------------------------------------------------------------------------------

def parchment(j, width, height, runes=False):
    """Thrór's map between the two hands: a sheet standing upright, its mountain drawn on both faces,
    and in its lower half, where the moon is through it, the letters."""
    sheet = lp.material('parchment', '#e8d6a4', roughness=0.9)
    ink = lp.material('map_ink', '#6a4326', roughness=0.9)
    red = lp.material('map_red', '#9c3b2a', roughness=0.9)
    left, right = j['prop'], _hand(j, 'R')
    c = Vector(((left.x + right.x) / 2, left.y, left.z + height * 0.34))
    parts = [_box(c, (width, 0.012, height), sheet, 'sheet')]
    for face in (-1, 1):
        y = c.y + face * 0.010

        def mark(x, z, w, h, mat, name, y=y):
            return _box((c.x + x * width, y, c.z + z * height), (w * width, 0.006, h * height), mat, name)

        # the Lonely Mountain, a stepped peak, and the river from it
        parts += [mark(0.0, 0.16, 0.36, 0.07, ink, 'foot'), mark(0.0, 0.23, 0.22, 0.08, ink, 'slope'),
                  mark(0.0, 0.31, 0.08, 0.09, ink, 'peak'), mark(0.17, 0.06, 0.05, 0.14, ink, 'river'),
                  mark(-0.30, 0.24, 0.12, 0.05, red, 'hand_sign')]
        if runes:
            moon = _shining('moon_letters', '#e8f4ff', '#d6ecff', 2.2)
            for row, count in enumerate((5, 4)):
                for k in range(count):
                    x = (k - (count - 1) / 2) * 0.17
                    z = -0.13 - row * 0.19
                    parts += [mark(x, z, 0.035, 0.12, moon, 'rune', y=c.y + face * 0.014),
                              mark(x + 0.035, z + (0.03 if (k + row) % 2 else -0.02), 0.06, 0.03, moon, 'rune_bar',
                                   y=c.y + face * 0.014)]
    return parts


def holding(fn, j, rig_bones, width, forward, up):
    """`fn` with the map held by its two edges: `forward` and `up` in arm lengths from the shoulders."""
    arm = (j['shoulder.L'] - j['elbow.L']).length + (j['elbow.L'] - j['wrist.L']).length
    reach_down = j['wrist.L'] - _hand(j)

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        shoulder, _ = base.placed(pose, j, 'upper_arm.L', rig_bones)
        for side, sgn in (('L', 1), ('R', -1)):
            wrist = Vector((sgn * (width / 2 - 0.02), shoulder.y - forward * arm, shoulder.z + up * arm))
            wrist.z += reach_down.z * 0.2
            base.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', wrist, (sgn, 0.3, -0.5), rig_bones)
            base.hold(pose, j, f'hand.{side}', bones=rig_bones)
        base.hold(pose, j, 'prop', bones=rig_bones)
        return pose
    return pose_fn


def clips(table, wrap, keep=CLIPS):
    """The clips a figure with something in its hands plays."""
    return {name: (seconds, wrap(fn)) for name, (seconds, fn) in table.items() if name in keep}


# --- the pick ----------------------------------------------------------------------------------

PICK_CLIPS = ('idle', 'walk')   # and `fight`: the strike, which `picking` makes
PICK_SECONDS = 1.4              # one blow; the stone is struck at `STRIKE` of it
STRIKE = 0.7


def pick(j, length=0.62):
    """A miner's pick, its haft lying forward (-Y) from the grip at rest, the iron head crosswise at
    the far end with a point up and a point down."""
    wood = lp.material('pick_wood', '#6a4a2c')                       # the cloth's finish
    iron = lp.material('pick_iron', '#8d9096', **lp.METAL)          # and the metal's: two, as every dwarf
    g = j['prop']

    def at(y, z=0.0):
        return (g.x, g.y - y, g.z + z)

    parts = [lp.Part('haft', lp.limb(at(-0.10), at(length), [0.022, 0.024], sides=6), wood, 'prop'),
             _box(at(length), (0.075, 0.075, 0.085), iron, 'eye')]
    for name, sgn in (('point_up', 1), ('point_down', -1)):
        parts.append(lp.Part(name, lp.limb(at(length, sgn * 0.03), at(length - 0.07, sgn * 0.23), [0.034, 0.005], sides=5),
                             iron, 'prop'))
    return parts


def _smooth(x):
    return x * x * (3 - 2 * x)


def _grip(pose, j, rig_bones, side, at, pole):
    """Put the middle of `side`'s hand at `at`, the hand kept as it rests."""
    wrist = Vector(at) - (_hand(j, side) - j[f'wrist.{side}'])
    base.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', wrist, pole, rig_bones)
    base.hold(pose, j, f'hand.{side}', bones=rig_bones)


def picking(fn, j, rig_bones):
    """`fn` (the rig's blow, for its planted feet and leaning body) with both hands on the pick: lifted
    over the shoulder, brought down to the stone at `STRIKE` of the loop, and held there a beat."""
    arm = (j['shoulder.L'] - j['elbow.L']).length + (j['elbow.L'] - j['wrist.L']).length

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        u = p % 1.0
        if u < STRIKE - 0.2:
            k = _smooth(u / (STRIKE - 0.2))          # up
        elif u < STRIKE:
            k = 1 - ((u - (STRIKE - 0.2)) / 0.2) ** 2  # and down, faster at the end
        else:
            k = 0.0                                  # on the stone
        shoulder, _ = base.placed(pose, j, 'upper_arm.L', rig_bones)
        other, _ = base.placed(pose, j, 'upper_arm.R', rig_bones)
        mid = (shoulder + other) / 2
        low = Vector((0.03, mid.y - 0.78 * arm, mid.z - 0.28 * arm))
        high = Vector((0.06, mid.y - 0.18 * arm, mid.z + 0.62 * arm))
        grip = low.lerp(high, k)
        angle = math.radians(-4 + 112 * k)           # the haft above level
        along = Vector((0, -math.cos(angle), math.sin(angle)))
        _grip(pose, j, rig_bones, 'L', grip, (1, 0.3, -0.4))
        _grip(pose, j, rig_bones, 'R', grip + along * 0.17, (-1, 0.3, -0.4))
        base.hold(pose, j, 'prop', (-math.degrees(angle), 0, 0), rig_bones)
        return pose
    return pose_fn


# --- the push ----------------------------------------------------------------------------------

PUSH_CLIPS = ('idle', 'walk')   # and `fight`: the heave against the door
PUSH_SECONDS = 1.6


def pushing(fn, j, rig_bones, stance=True):
    """`fn` with both palms out ahead at chest height, against a door. `stance` leans the body in over
    one bent leg, heaving once a loop; without it (the walk) the legs are `fn`'s own."""
    arm = (j['shoulder.L'] - j['elbow.L']).length + (j['elbow.L'] - j['wrist.L']).length

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        heave = 0.5 - 0.5 * math.cos(2 * math.pi * p) if stance else 0.0
        if stance:
            pose['hips_loc'] = (0, -0.03 - 0.02 * heave, -0.05)
            pose['spine'] = (14 + 4 * heave, 0, 0)
            pose['chest'] = (8, 0, 0)
            pose['neck'] = (-8, 0, 0)
            pose['head'] = (-10, 0, 0)
            base._leg(pose, 'L', -30, 34, spread=-6)
            base._leg(pose, 'R', 22, 12, spread=6)
        for side, sgn in (('L', 1), ('R', -1)):
            shoulder, _ = base.placed(pose, j, f'upper_arm.{side}', rig_bones)
            _grip(pose, j, rig_bones, side, shoulder + Vector((-0.12 * sgn, -0.95, -0.08)) * arm, (sgn, 0.4, -0.6))
            base.hold(pose, j, f'hand.{side}', (-70, 0, 0), rig_bones)
        return pose
    return pose_fn


# --- the key -----------------------------------------------------------------------------------

KEY_CLIPS = ('idle', 'walk', 'run')   # and `fight`: the key turned in its lock, which `turning` makes
KEY_SECONDS = 2.4


def key(j, length=0.24):
    """Thror's key, drawn bigger than life so that it reads (as the thrush is): a ring in the hand, a
    shank forward (-Y) of it, two wards at its end."""
    gold = lp.material('key_gold', '#e8b640', **lp.METAL)
    g = j['prop']

    def at(y, x=0.0, z=0.0):
        return (g.x + x, g.y - y, g.z + z)

    parts = [lp.Part('shank', lp.limb(at(-0.01), at(length), [0.017, 0.017], sides=6), gold, 'prop'),
             _box(at(length - 0.012, z=-0.038), (0.02, 0.024, 0.06), gold, 'ward'),
             _box(at(length - 0.056, z=-0.030), (0.02, 0.02, 0.044), gold, 'ward_low')]
    ring = [(math.cos(a) * 0.05, math.sin(a) * 0.05) for a in (math.radians(60 * k) for k in range(6))]
    for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        parts.append(lp.Part(f'bow{k}', lp.limb(at(-0.04 + a[0], z=a[1]), at(-0.04 + b[0], z=b[1]), [0.016, 0.016], sides=5),
                             gold, 'prop'))
    return parts


def turning(fn, j, rig_bones, forward, up):
    """`fn` (standing) with the right hand holding the key out at the lock and turning it: `forward`
    and `up` are where its hand is, in metres, ahead of the body and above the ground."""
    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        _grip(pose, j, rig_bones, 'R', (0.0, -forward, up), (-1, 0.3, -0.6))
        base._arm(pose, 'L', 12, 25, out=12)
        base.hold(pose, j, 'prop', (0, 55 * math.sin(2 * math.pi * p), 0), rig_bones)
        return pose
    return pose_fn


def carrying(fn, j, rig_bones):
    """`fn` with the key held up before the right shoulder, to be seen."""
    arm = (j['shoulder.R'] - j['elbow.R']).length + (j['elbow.R'] - j['wrist.R']).length

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        shoulder, _ = base.placed(pose, j, 'upper_arm.R', rig_bones)
        _grip(pose, j, rig_bones, 'R', shoulder + Vector((-0.05, -0.75, -0.22)) * arm, (-1, 0.3, -0.6))
        base.hold(pose, j, 'prop', (-35, 0, 0), rig_bones)
        return pose
    return pose_fn
