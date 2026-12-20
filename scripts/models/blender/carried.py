"""What a figure shows in its hands: a sword, a map, a pick or a key. A carried thing is a variant of
the figure's model (#256), so a staging picks it with `becomes`; the figure's usual model is left as
it is.

The thing is skinned to one bone, `prop`, under one hand. It is modelled hanging forward from the
hand, so that however long, it never changes how tall the figure stands, and every clip of the
variant turns the bone to where it is shown. A variant keeps only the clips its scene plays (`CLIPS`
and what a pick or a key adds): each is bytes a visitor downloads.

A pick is swung two-handed in `fight`, and a key is put in a lock and turned in `fight` (#296).
A bow is held at the side and drawn and loosed in `fight` (#301, Thorin at the Gate).
A torch and an axe are held up in the left hand (`showing`); a shirt of mail and the Arkenstone are
held in both hands (`holding`), for the treasure hall (#298), as is the great two-handled cup Bilbo
takes from under Smaug's nose (#297).
At the parley (#302) Gandalf carries the Arkenstone in an iron-bound casket (`casket`, its lid and the
stone seen only as he talks), and Thorin takes Bilbo by the waist with nothing in his hands (`seizing`).
At the trolls' cache (#307) Bilbo and Gandalf dig with spades (`digging`) and hold the gold in sacks
that hang from their hands (`bagging`).
Home from the auction (#308) Bilbo bears his own little sword across both hands and hangs it over the
mantelpiece (`hanging`).
"""

import math

import bmesh
from mathutils import Euler, Vector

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


def mail_silver():
    """The mail's silver, with a faint light of its own: it gleams on the side turned from the sun,
    in the warm light of the hoard too. One finish, so still one draw call."""
    mat = lp.material('mail_silver', '#d5dbe3', roughness=0.5, metallic=0.5)   # even: no facet glares alone
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Emission Color'].default_value = (*lp.srgb('#b9c8e0'), 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.22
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


# --- Bilbo's sword, hung over his mantelpiece --------------------------------------------------

SWORD_CLIPS = ('idle', 'walk', 'fight')   # stood with, carried in, and lifted on to the pegs
HANG_SECONDS = 1.3
LOWER_SECONDS = 0.7
SWORD_HANDS = 0.2                         # each hand's distance from his middle: hilt and blade


def little_sword_finishes():
    """(blade, brass, grip) of Bilbo's sword, in his hands and on the kit's wall alike (shire.py, `sword`):
    nothing may change but whose it is as it goes from one to the other. The steel has a faint light of
    its own, as the mail has, or it takes the fire's colour and is lost against the wall."""
    steel = lp.material('sword_steel', '#dbe3ec', roughness=0.5)
    bsdf = steel.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Emission Color'].default_value = (*lp.srgb('#b9c8e0'), 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.3
    return steel, lp.material('sword_brass', '#c99a3c', **lp.METAL), lp.material('sword_wrap', '#55382a')


def little_sword(j, u):
    """The blade the auction kit hangs (shire.py, `sword`), `u` metres of this figure to one unit of the
    tile, lying forward (-Y) from the right hand at rest with its flat to the side."""
    steel, brass, wrap = little_sword_finishes()
    g = j['prop']
    half = 0.25
    from_grip = half + 0.09               # the grip's middle to the blade's, as in the kit

    def at(along, across=0.0, out=0.0):
        return (g.x + out * u, g.y - (along + from_grip) * u, g.z + across * u)

    profile = [(-half, 0.022), (-half * 0.4, 0.034), (half * 0.35, 0.052), (half * 0.75, 0.034), (half, 0.0)]
    edge = [(a, -w) for a, w in profile] + [(a, w) for a, w in reversed(profile[:-1])]
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new(at(a, w, -0.009)) for a, w in edge])
    top = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0.018 * u, 0, 0), verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return [lp.Part('blade', bm, steel, 'prop'),
            _box(at(-half - 0.012), (0.04 * u, 0.03 * u, 0.16 * u), brass, 'crosspiece'),
            lp.Part('grip', lp.limb(at(-half - 0.155), at(-half - 0.025), [0.02 * u, 0.02 * u], sides=6), wrap, 'prop'),
            lp.Part('pommel', lp.blob(at(-half - 0.165), (0.03 * u,) * 3, subdiv=0), brass, 'prop')]


def hanging(fn, j, rig_bones, pegs, p_of=None):
    """`fn` with the sword level across both hands, its hilt in the right. With `p_of` (the clip's
    phase to how far the lift has gone, 0..1) he raises it close to him, then reaches out over the
    mantelpiece on his toes until it lies at `pegs` (ahead, up; metres)."""
    near, carry = (0.195, 0.69), (0.195, pegs[1] + 0.03)

    def mix(a, b, k):
        return tuple(x + (y - x) * k for x, y in zip(a, b))

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        k = p_of(p) if p_of else 0.0
        up, out = _smooth(min(1.0, k / 0.6)), _smooth(max(0.0, (k - 0.5) / 0.5))
        ahead, high = mix(mix(near, carry, up), pegs, out)
        if k:
            rise = 0.035 * up
            x, y, z = pose.get('hips_loc', (0, 0, 0))
            pose['hips_loc'] = (x, y - 0.02 * out, z + rise)
            pose['spine'], pose['chest'] = (9 * out, 0, 0), (9 * out, 0, 0)
            pose['neck'], pose['head'] = (-8 * up, 0, 0), (-12 * up, 0, 0)
            for side in ('L', 'R'):
                ankle = j[f'ankle.{side}']
                base.reach(pose, j, f'thigh.{side}', f'shin.{side}', ankle + Vector((0, 0, rise)), (0, -1, 0), rig_bones)
                base.hold(pose, j, f'foot.{side}', (14 * up, 0, 0), rig_bones)
            # the cloak hangs straight down behind him as he leans, as it did when he stood
            x, y, z = pose.get('cloak', (0, 0, 0))
            pose['cloak'] = (x - 16 * out, y, z)
        turn = (-75 - 75 * up, 0, 0)      # palms under it, then up behind it
        for side, sgn in (('L', 1), ('R', -1)):
            middle = Euler([math.radians(a) for a in turn]).to_matrix() @ (_hand(j, side) - j[f'wrist.{side}'])
            wrist = Vector((sgn * SWORD_HANDS, -ahead, high - 0.02)) - middle
            base.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', wrist, (sgn, 0.3, -0.7), rig_bones)
            base.hold(pose, j, f'hand.{side}', turn, rig_bones)
        if 'prop' in rig_bones:
            base.hold(pose, j, 'prop', (0, 0, 90), rig_bones)
        return pose
    return pose_fn


def lift(p):
    """Up and out by four fifths of the clip, then still: the sword is on the pegs before he lets go."""
    return min(1.0, p / 0.8)


def lowering(lifted, rest, j, rig_bones):
    """From the pegs, with nothing in his hands, back to how he stands (`rest`)."""
    def pose_fn(p, joints_):
        a, b = lifted(0.8 * (1 - 0.5 * min(1.0, p / 0.45)), joints_), rest(0.0, joints_)
        k = _smooth(max(0.0, (p - 0.3) / 0.7))
        pose = {bone: base._turn(a.get(bone)).to_quaternion().slerp(base._turn(b.get(bone)).to_quaternion(), k) for bone in rig_bones}
        pose['hips_loc'] = tuple(x + (y - x) * k for x, y in zip(a.get('hips_loc', (0, 0, 0)), b.get('hips_loc', (0, 0, 0))))
        return pose
    return pose_fn


# --- the torch and the axe ---------------------------------------------------------------------

HAND_CLIPS = ('idle', 'walk', 'hide')   # a torch or an axe is carried, stood with, and stooped with


def torch(j, length=0.42):
    """A torch: a dark haft lying forward (-Y) from the grip at rest, a bound head and the flame
    beyond it. The flame is a `glow-fire*` finish, which throws no shadow (scene/models.ts)."""
    wood = lp.material('torch_wood', '#6a4a2c')
    binding = lp.material('torch_binding', '#3d2a1c', roughness=0.9)
    flame = _shining('glow-fire-torch', '#ff9a3a', '#ffb050', 2.6)
    core = _shining('glow-fire-core', '#ffe08a', '#ffe9a0', 3.0)
    g = j['prop']

    def at(y, x=0.0, z=0.0):
        return (g.x + x, g.y - y, g.z + z)

    return [lp.Part('haft', lp.limb(at(-0.10), at(length), [0.022, 0.028], sides=6), wood, 'prop'),
            lp.Part('binding', lp.limb(at(length - 0.06), at(length + 0.02), [0.05, 0.055], sides=7), binding, 'prop'),
            lp.Part('flame', lp.cone(at(length + 0.01), at(length + 0.24), 0.07, sides=6), flame, 'prop'),
            lp.Part('flame_core', lp.cone(at(length + 0.02), at(length + 0.15, z=0.0), 0.042, sides=5), core, 'prop')]


def axe(j, length=0.6):
    """A dwarf's war axe out of the hoard: a long haft lying forward (-Y) from the grip at rest, a
    broad crescent blade at its far end, a little brighter than the pick's iron so it reads as treasure."""
    wood = lp.material('axe_wood', '#5a3a24')
    steel = lp.material('axe_steel', '#cfd6df', roughness=0.3, metallic=0.6)
    gold = lp.material('axe_gold', '#d0a640', roughness=0.35, metallic=0.5)
    g = j['prop']

    def at(y, x=0.0, z=0.0):
        return (g.x + x, g.y - y, g.z + z)

    parts = [lp.Part('haft', lp.limb(at(-0.12), at(length + 0.05), [0.022, 0.022], sides=6), wood, 'prop'),
             _box(at(length - 0.02), (0.06, 0.09, 0.06), gold, 'axe_collar'),
             _box(at(-0.11), (0.05, 0.05, 0.05), gold, 'axe_butt')]
    outline = [(length - 0.05, 0.02), (length - 0.14, 0.17), (length - 0.02, 0.24), (length + 0.10, 0.17), (length + 0.01, 0.02)]
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new(at(y, -0.012, z)) for y, z in outline])
    top = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0.024, 0, 0), verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(lp.Part('axe_blade', bm, steel, 'prop'))
    return parts


def war_axe(j, wood, steel, gold, length=0.52):
    """A shorter axe for the battle, in the given finishes, lying forward (-Y) from the grip."""
    g = j['prop']

    def at(y, x=0.0, z=0.0):
        return (g.x + x, g.y - y, g.z + z)

    parts = [lp.Part('haft', lp.limb(at(-0.10), at(length), [0.022, 0.022], sides=5), wood, 'prop'),
             _box(at(length - 0.02), (0.06, 0.09, 0.06), gold, 'axe_collar')]
    outline = [(length - 0.05, 0.02), (length - 0.13, 0.15), (length - 0.01, 0.21), (length + 0.09, 0.15), (length + 0.01, 0.02)]
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new(at(y, -0.012, z)) for y, z in outline])
    top = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0.024, 0, 0), verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(lp.Part('axe_blade', bm, steel, 'prop'))
    return parts


def armed(fn, j, rig_bones, clip):
    """`fn` with the war axe in the right hand: shouldered to stand and go, and in a fight raised
    and brought down with the rig's own overhand blow. Kneeling or laid out, it is put away: the hands fold on
    the breast, so it would stand straight up out of him like a marker."""
    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        if clip in ('lie', 'hide'):
            pose['put_away'] = ('prop',)
            return pose
        if clip == 'fight':
            raised = 1 - max(0.0, math.sin(base._tau(p))) ** 2
            angle = -15 - 95 * raised          # forward at the blow, up and back at the top
        else:
            angle = -62                        # held up before the shoulder, clear of the ground
        base.hold(pose, j, 'prop', (angle, 0, 0), rig_bones)
        return pose
    return pose_fn


# --- the mail and the Arkenstone -----------------------------------------------------------------

MAIL_CLIPS = ('idle', 'walk', 'talk')
MAIL_WIDTH = 0.34                    # between the two hands that hold the shoulders of the shirt


def mail_shirt(j, width=MAIL_WIDTH, height=0.46):
    """A shirt of mail held up by its shoulders between the two hands and hanging below them: a
    body flaring to the hem, short sleeves, a gold collar, and two darker bands that read as links."""
    silver = mail_silver()
    dark = lp.material('mail_shade', '#a6afbb', roughness=0.35, metallic=0.7)
    gold = lp.material('mail_gold', '#d0a640', roughness=0.35, metallic=0.5)
    g = j['prop']                                    # the left hand, which the prop bone follows
    c = Vector((g.x - (width / 2 - 0.02), g.y - 0.02, g.z - height / 2 + 0.03))   # between the posed hands

    def slab(name, z0, z1, w0, w1, mat, depth=0.06, x=0.0, y=0.0):
        bm = lp.loft([((c.x + x, c.y + y, c.z + z0), w0 / 2, depth / 2), ((c.x + x, c.y + y, c.z + z1), w1 / 2, depth / 2)], sides=8)
        return lp.Part(name, bm, mat, 'prop')

    half = height / 2
    parts = [slab('body', -half, half - 0.07, width + 0.02, width * 0.8, silver),
             slab('shoulders', half - 0.07, half, width * 0.8, width * 0.68, silver),
             slab('hem_band', -half + 0.02, -half + 0.08, width + 0.02, width + 0.01, dark, depth=0.072),
             slab('chest_band', 0.0, 0.05, width * 0.9, width * 0.88, dark, depth=0.072),
             slab('collar', half - 0.012, half + 0.02, 0.15, 0.12, gold, depth=0.075)]
    for sgn in (1, -1):
        parts.append(slab('sleeve', half - 0.2, half - 0.01, 0.1, 0.12, silver, x=sgn * (width / 2 - 0.01)))
    return parts


ARKENSTONE_CLIPS = ('idle', 'hide')     # stood with, and taken up in a crouch
ARKENSTONE_WIDTH = 0.26                 # between the hands that cup it


def arkenstone(j, width=ARKENSTONE_WIDTH, radius=0.12):
    """The Arkenstone between Bilbo's two hands: a faceted white stone that shines of itself. Built
    where the hands will bring it: at the middle between them when `holding` poses them `width`
    apart, measured from the left hand, which the prop bone follows."""
    light = _shining('arkenstone_light', '#f4f8ff', '#e4f0ff', 2.8)
    g = j['prop']
    centre = (g.x - (width / 2 - 0.02), g.y - 0.01, g.z + 0.015)
    stone = lp.blob(centre, (radius, radius * 0.92, radius * 1.1), subdiv=1, rotation=Euler((0.3, 0.2, 0.4)).to_matrix())
    return [lp.Part('arkenstone', stone, light, 'prop')]


# --- the casket and the seizing -----------------------------------------------------------------

CASKET_WIDTH = 0.34                     # between the hands on its two ends
CASKET_BONES = ('casket_shut', 'casket_open', 'casket_stone')   # seen by clip: hobbit_rig.HELD_EXACT


def casket_joints(j):
    """`j` plus the casket's: the chest on `prop` at the left hand, its lid and the stone under it."""
    out = joints(j)
    grip = _hand(j)
    for n in CASKET_BONES:
        out[n], out[f'{n}_tip'] = grip, grip + Vector((0, -0.1, 0))
    return out


def casket_bones(rig_bones):
    return {**bones(rig_bones), **{n: (n, f'{n}_tip', 'prop') for n in CASKET_BONES}}


def casket(j, width=CASKET_WIDTH):
    """A small iron-bound casket between the two hands: shut, or with its lid stood up at the back and
    the Arkenstone shining in it."""
    wood = lp.material('casket_wood', '#6b4426')
    iron = lp.material('casket_iron', '#4a4d55', **lp.METAL)
    light = _shining('arkenstone_light', '#f4f8ff', '#e4f0ff', 2.8)
    g = j['prop']                                       # the left hand
    c = Vector((g.x - (width / 2 - 0.02), g.y - 0.04, g.z))
    w = width * 0.92

    def box(x, y, z, size, mat, name, bone):
        return lp.Part(name, lp.box((c.x + x, c.y + y, c.z + z), size), mat, bone)

    parts = [box(0, 0, 0, (w, 0.17, 0.11), wood, 'casket', 'prop'),
             box(0, 0, 0.082, (w + 0.01, 0.18, 0.05), wood, 'lid', 'casket_shut'),
             box(0, 0.1, 0.14, (w + 0.01, 0.045, 0.18), wood, 'lid_up', 'casket_open')]
    for sgn in (1, -1):
        x = sgn * w * 0.3
        parts += [box(x, 0, 0, (0.03, 0.18, 0.118), iron, 'band', 'prop'),
                  box(x, 0, 0.082, (0.032, 0.192, 0.056), iron, 'lid_band', 'casket_shut'),
                  box(x, 0.1, 0.14, (0.032, 0.055, 0.19), iron, 'lid_up_band', 'casket_open')]
    stone = lp.blob((c.x, c.y - 0.01, c.z + 0.11), (0.085, 0.075, 0.09), subdiv=1,
                    rotation=Euler((0.3, 0.2, 0.4)).to_matrix())
    parts.append(lp.Part('arkenstone', stone, light, 'casket_stone'))
    return parts


def seizing(fn, j, rig_bones, width, forward, up):
    """`fn` with both hands closed on somebody held out before him: `width` between them, `forward`
    and `up` in arm lengths from the shoulders."""
    arm = (j['shoulder.L'] - j['elbow.L']).length + (j['elbow.L'] - j['wrist.L']).length

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        shoulder, _ = base.placed(pose, j, 'upper_arm.L', rig_bones)
        for side, sgn in (('L', 1), ('R', -1)):
            at = Vector((sgn * width / 2, shoulder.y - forward * arm, shoulder.z + up * arm))
            _grip(pose, j, rig_bones, side, at, (sgn, 0.3, -0.5))
        return pose
    return pose_fn


# --- the cup -----------------------------------------------------------------------------------

CUP_CLIPS = ('idle', 'walk', 'run', 'hide')    # stooped to, stood with, carried up the tunnel
CUP_WIDTH = 0.46                        # between the hands on its two handles
CUP_SCALE = 1.15                        # model metres for each of the kit cup's tile units
CUP_HANDLE = 0.29 * CUP_SCALE           # how high above its foot the handles are


def great_cup(j, width=CUP_WIDTH, s=CUP_SCALE):
    """The great two-handled cup of the treasure hall (`cup` in erebor_hall.py, in its own measures
    of tile units, `s` model metres to one), held by a hand on each handle: a foot, a stem, a wide
    bowl with a silver rim set with stones, a ring handle each side. One finish, the brass of his
    buttons, so it costs no draw call of its own."""
    def metal(name, colour):
        return lp.material(name, colour, roughness=0.35, metallic=0.7)

    gold, silver = metal('cup_gold', '#e3af3a'), metal('cup_silver', '#c3c9cf')
    gems = (metal('cup_ruby', '#b3263c'), metal('cup_emerald', '#1f8a57'), metal('cup_sapphire', '#2f5ab8'))
    g = j['prop']                                       # the left hand, on the left handle
    c = Vector((g.x - (width / 2 - 0.02), g.y - 0.01, g.z - CUP_HANDLE))    # its foot

    def round_(name, z0, z1, r0, r1, mat, sides=10):
        bm = lp.loft([((c.x, c.y, c.z + z0 * s), r0 * s, r0 * s), ((c.x, c.y, c.z + z1 * s), r1 * s, r1 * s)], sides=sides)
        return lp.Part(name, bm, mat, 'prop')

    parts = [round_('foot', 0.0, 0.035, 0.12, 0.11, gold),
             round_('stem', 0.03, 0.15, 0.036, 0.036, gold, sides=8),
             round_('bowl', 0.13, 0.40, 0.04, 0.17, gold),
             round_('rim', 0.35, 0.38, 0.176, 0.176, silver)]
    for side in (-1, 1):
        ring = [(c.x + side * 0.2 * s + math.cos(a) * 0.072 * s, c.z + 0.29 * s + math.sin(a) * 0.072 * s)
                for a in (math.radians(45 * k) for k in range(8))]
        for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
            parts.append(lp.Part(f'handle{side}_{k}', lp.limb((a[0], c.y, a[1]), (b[0], c.y, b[1]), [0.022 * s, 0.022 * s], sides=5),
                                 gold, 'prop'))
    for k in range(5):
        a = math.radians(-90 + 72 * k)                   # one at the front, to the camera
        at = (c.x + math.cos(a) * 0.14 * s, c.y + math.sin(a) * 0.14 * s, c.z + 0.3 * s)
        parts.append(lp.Part(f'gem{k}', lp.blob(at, (0.028 * s,) * 3, subdiv=0), gems[k % 3], 'prop'))
    return parts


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


def bearing(fn, j, rig_bones, width, forward, up, turn=(0, 0, -90)):
    """`fn` with a sword borne across both hands, its hilt in the left and its blade lying over the
    right: an offering, not a weapon (#306, the Elvenking with Orcrist). `width`, `forward` and `up`
    as for `holding`."""
    held = holding(fn, j, rig_bones, width, forward, up)

    def pose_fn(p, joints_):
        pose = held(p, joints_)
        base.hold(pose, j, 'prop', turn, rig_bones)
        return pose
    return pose_fn


# --- the bier ----------------------------------------------------------------------------------

# Thorin borne to his tomb (#306): under his back a board in a blue pall, on two poles that run well
# past his head and his feet for the bearers' hands. The poles are modelled inside his height and
# stretched by their own bone in his clip, since the site sizes a model by its rest pose.
BIER_CLIPS = ('lie',)
BIER_MIDDLE = 0.675          # up his rest pose (m)
BIER_POLE = 0.6              # half a pole as modelled
BIER_STRETCH = 2.15          # and in the clip
BIER_SIDE = 0.29             # out from his middle to each pole
# A bearer's hand on a pole's end, from their own middle (m): inward, ahead, up; and set down.
GRIP = (0.30, 0.20, 0.64)
GRIP_LOW = 0.49
BEARER_CLIPS = ('idle', 'walk', 'hide')


def bier_joints(j, back):
    head = Vector((0, back, BIER_MIDDLE))
    return {**j, 'bier': head, 'bier_tip': head + Vector((0, 0, 0.3))}


def bier_bones(rig_bones):
    return {**rig_bones, 'bier': ('bier', 'bier_tip', 'hips'), 'bier_poles': ('bier', 'bier_tip', 'hips')}


def bier(j):
    back = j['bier'].y
    wood = lp.material('bier_wood', '#b08a5c')
    pall = lp.material('bier_pall', '#31508e')
    edge = lp.material('bier_edge', '#c9ccd2', roughness=0.35, metallic=0.7)

    def slab(name, z, depth, length, width, mat):
        return lp.Part(name, lp.box((0, back + depth, z), (width, 0.03, length)), mat, 'bier')

    parts = [slab('bier_board', BIER_MIDDLE, 0.012, 1.2, 2 * BIER_SIDE - 0.02, pall)]
    parts += [slab(f'bier_edge{i}', z, 0.008, 0.035, 2 * BIER_SIDE + 0.02, edge)
              for i, z in enumerate((BIER_MIDDLE - 0.6, BIER_MIDDLE + 0.6))]
    for side, sgn in (('L', 1), ('R', -1)):
        ends = [(sgn * BIER_SIDE, back + 0.012, BIER_MIDDLE + u * BIER_POLE) for u in (-1, 1)]
        parts.append(lp.Part(f'bier_pole{side}', lp.limb(*ends, [0.03, 0.03], sides=6), wood, 'bier_poles'))
    return parts


def lain_on(fn):
    """`fn` (lying) with the poles run out to their length."""
    return lambda p, j: {**fn(p, j), 'stretch': {'bier_poles': BIER_STRETCH}}


def gripping(fn, j, rig_bones, side, up):
    """`fn` with `side`'s hand down at the end of a bier's pole, `up` above the ground."""
    sgn = 1 if side == 'L' else -1
    inward, ahead, _ = GRIP

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        _grip(pose, j, rig_bones, side, Vector((sgn * inward, -ahead, up)), (sgn, 0.3, -0.3))
        return pose
    return pose_fn


def stooping(fn, j):
    """`fn` (standing) let down on bent knees with the back kept straight, so that what is held at
    arm's length goes down with them and nothing of theirs leans out over it."""
    drop, shift = base._crouch_hips(j, 50, 100)

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        pose['hips_loc'] = (0, shift, -drop)
        for side, sgn in (('L', 1), ('R', -1)):
            base._leg(pose, side, -50, 100, spread=-6 * sgn)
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


# --- the bow -----------------------------------------------------------------------------------

BOW_CLIPS = ('idle', 'talk')   # and `fight`: the draw and loose, which `shooting` makes
BOW_SECONDS = 2.4              # one shot; loosed at `LOOSE` of it (a staging times the arrow's strike to it)
LOOSE = 0.78
BOW_HALF = 0.50                # half its length (m), a short stout bow a dwarf can draw
BOW_CURVE = 0.14               # how far its tips come back towards the archer from the grip


def bow_joints(j):
    """`j` plus the bow's: the stave in the left hand (`prop`), the drawn string and the arrow on the
    right hand (`bow_string`, `bow_arrow`, seen only in `fight`) and the straight string at rest
    (`prop_string`, seen only in `idle` and `talk`)."""
    out = joints(j, 'L')
    grip, nock = _hand(j, 'L'), _hand(j, 'R')
    out['bow'], out['bow_top'] = grip, grip + Vector((0, 0, 0.30))
    out['bow_nock'], out['bow_nock_tip'] = nock, nock + Vector((0, 0.10, 0))
    out['prop_string'], out['prop_string_tip'] = grip, grip + Vector((0, 0.10, 0))
    return out


def bow_bones(rig_bones):
    return {**bones(rig_bones, 'L'), 'bow': ('bow', 'bow_top', 'hand.L'), 'bow_string': ('bow_nock', 'bow_nock_tip', 'hand.R'),
            'bow_arrow': ('bow_nock', 'bow_nock_tip', 'hand.R'), 'prop_string': ('prop_string', 'prop_string_tip', 'hand.L')}


def bow(j):
    """A plain yew bow, strung, standing in the hand, with an arrow on the string (seen as it is drawn)."""
    wood = lp.material('bow_yew', '#8a6238')
    cord = lp.material('bow_cord', '#d8d0bc')
    steel = lp.material('bow_steel', '#a6adb4', **lp.METAL)
    g = j['prop']

    def point(t):
        return Vector((g.x, g.y + BOW_CURVE * t * t, g.z + BOW_HALF * t))

    pts = [point(t) for t in (-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1)]
    rings = [((p.x, p.y, p.z), 0.022 - 0.012 * abs(k - 4) / 4, 0.024 - 0.013 * abs(k - 4) / 4) for k, p in enumerate(pts)]
    parts = [lp.Part('bow_stave', lp.loft(rings, sides=6), wood, 'prop'),
             lp.Part('bow_grip', lp.limb(g + Vector((0, 0, -0.08)), g + Vector((0, 0, 0.08)), [0.032] * 2, sides=6),
                     lp.material('bow_wrap', '#4a3424'), 'prop')]
    parts.append(lp.Part('string_rest', lp.limb(point(-1), point(1), [0.0065] * 2, sides=4), cord, 'prop_string'))
    hand = j['bow_nock']
    # The drawn string: from each tip to the right hand, weighted along its length. Both ends are on
    # bones seen only in `fight` (`bow`, `bow_string`): scaled to nothing, each ring of vertices closes
    # to a point and nothing of it is left in the other clips.
    for sgn in (-1, 1):
        tip = point(sgn)

        def w(co, tip=tip):
            t = min(1.0, max(0.0, (co - hand).length / max(1e-6, (tip - hand).length)))
            return {'bow_string': 1 - t, 'bow': t}
        parts.append(lp.Part(f'string_drawn.{sgn}', lp.limb(tip, hand, [0.0065] * 2, sides=4), cord, w))
    n = hand + Vector((0, 0.02, 0))
    tip = n + Vector((0, -0.72, 0))
    parts += [lp.Part('arrow_shaft', lp.limb(n, tip, [0.011] * 2, sides=5), wood, 'bow_arrow'),
              lp.Part('arrow_head', lp.cone(tip + Vector((0, 0.01, 0)), tip + Vector((0, -0.08, 0)), 0.024, sides=5),
                      steel, 'bow_arrow')]
    for k in range(3):
        a = 2 * math.pi * k / 3
        off = Vector((math.cos(a), 0, math.sin(a))) * 0.018
        parts.append(lp.Part(f'arrow_fletch.{k}', lp.limb(n + off + Vector((0, -0.02, 0)), n + off * 0.3 + Vector((0, -0.15, 0)),
                                                          [0.014, 0.003], sides=4), cord, 'bow_arrow'))
    return parts


def shooting(fn, j, rig_bones):
    """Drawing and loosing: he stands side-on to what he shoots at, the bow out in his left hand and
    the right drawn to the cheek, holds, looses at `LOOSE` of the loop and eases off. The arrow is gone
    from the loose until the next. `fn` is the rig's blow, for its planted feet."""
    arm = (j['shoulder.L'] - j['elbow.L']).length + (j['elbow.L'] - j['wrist.L']).length
    grip_off = _hand(j, 'L') - j['wrist.L']
    nock_off = _hand(j, 'R') - j['wrist.R']

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        if p < 0.50:
            d = _smooth(p / 0.50)
        elif p < LOOSE:
            d = 1.0
        elif p < LOOSE + 0.06:
            d = 1.0 - (p - LOOSE) / 0.06
        else:
            d = 0.0
        pose['hips'] = (0, 0, -55)
        pose['spine'] = (0, 0, -14)
        pose['chest'] = (2 * d, 0, -20)
        pose['neck'] = (0, 0, 24)
        pose['head'] = (-1, 0, 30)
        pose['hips_loc'] = (0, 0, -0.012 - 0.008 * d)
        pose['held_scale'] = {'bow_arrow': 0.0 if LOOSE <= p < 0.92 else 1.0}
        ls, _ = base.placed(pose, j, 'upper_arm.L', rig_bones)
        grip = ls + Vector((-0.06, -0.93 * arm, 0.06 * arm))
        brace = grip + Vector((0, 0.13, 0.02))
        rs, _ = base.placed(pose, j, 'upper_arm.R', rig_bones)
        anchor = Vector((rs.x * 0.35, rs.y - 0.14, rs.z + 0.14))
        hand_at = brace.lerp(anchor, d)
        base.reach(pose, j, 'upper_arm.L', 'forearm.L', grip - grip_off, (0.3, 0.2, 1), rig_bones)
        base.hold(pose, j, 'hand.L', bones=rig_bones)
        base.reach(pose, j, 'upper_arm.R', 'forearm.R', hand_at - nock_off, (-1.0, 0.5, -0.4), rig_bones)
        base.hold(pose, j, 'hand.R', bones=rig_bones)
        for bone in ('prop', 'bow', 'bow_string', 'bow_arrow'):
            base.hold(pose, j, bone, bones=rig_bones)
        return pose
    return pose_fn


def bowed(fn, j, rig_bones):
    """`fn` with the bow held upright in the left hand, a little out from the body."""
    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        base._arm(pose, 'L', 14, 30, out=16)
        base.hold(pose, j, 'hand.L', bones=rig_bones)
        base.hold(pose, j, 'prop', bones=rig_bones)
        base.hold(pose, j, 'prop_string', bones=rig_bones)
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


# --- the spade ---------------------------------------------------------------------------------

SPADE_CLIPS = ('idle', 'walk')   # and `fight`: the dig, which `digging` makes
DIG_SECONDS = 1.6                # one spit; the blade is in the ground at `DIG` of it
DIG = 0.5


def spade(j, front, back, width, apart):
    """A spade, its haft lying forward (-Y) from the grip at rest: a cross handle `back` behind the
    grip and the flat blade's point `front` ahead of it. Its grips are bound where the hands are: at
    the grip and `apart` behind it."""
    wood = lp.material('spade_wood', '#9a7248')
    iron = lp.material('spade_iron', '#aeb2b8', **lp.METAL)
    g = j['prop']

    def at(y, x=0.0, z=0.0):
        return (g.x + x, g.y - y, g.z + z)

    neck = front - width * 1.35
    parts = [lp.Part('haft', lp.limb(at(-back), at(neck + 0.03), [0.022, 0.022], sides=6), wood, 'prop'),
             _box(at(-back), (width * 0.75, 0.04, 0.04), wood, 'cross')]
    bind = lp.material('spade_bind', '#5a3a24')
    parts += [lp.Part(f'grip{k}', lp.limb(at(y - 0.035), at(y + 0.035), [0.029, 0.029], sides=6), bind, 'prop')
              for k, y in enumerate((0.0, -apart))]
    outline = [(neck, -width / 2), (front - width * 0.35, -width * 0.47), (front, 0.0),
               (front - width * 0.35, width * 0.47), (neck, width / 2)]
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new(at(y, x, -0.011)) for y, x in outline])
    top = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, 0, 0.022), verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(lp.Part('spade_blade', bm, iron, 'prop'))
    return parts


def _spaded(pose, j, rig_bones, forward, up, down, off):
    """Both hands on the spade: the left at `(forward, up)` metres ahead of the body and above the
    ground, the right `off` back along the haft, which points `down` degrees below level."""
    a = math.radians(down)
    along = Vector((0, -math.cos(a), -math.sin(a)))
    grip = Vector((0.02, -forward, up))
    _grip(pose, j, rig_bones, 'L', grip, (1, 0.4, -0.3))
    _grip(pose, j, rig_bones, 'R', grip - along * off, (-1, 0.4, -0.3))
    base.hold(pose, j, 'prop', (down, 0, 0), rig_bones)


def spaded(fn, j, rig_bones, forward, up, down, off):
    """`fn` (standing or walking) with the spade held before him, its blade clear of the ground."""
    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        _spaded(pose, j, rig_bones, forward, up, down, off)
        return pose
    return pose_fn


def digging(fn, j, rig_bones, stroke, off):
    """`fn` (standing) digging: the spade raised, driven into the ground at `DIG` of the loop, levered
    and lifted with its earth. `stroke` is (forward, up, down, lean) at ready, raised, in the ground,
    levered and lifted: metres ahead and above the ground for the left hand, degrees of the haft below
    level and of the back's bend."""
    ready, raised, sunk, levered, lifted = stroke
    at = ((0.0, ready), (0.28, raised), (DIG, sunk), (0.64, levered), (0.82, lifted), (1.0, ready))

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        u = p % 1.0
        for (p0, a), (p1, b) in zip(at, at[1:]):
            if p0 <= u <= p1:
                k = _smooth((u - p0) / (p1 - p0))
                forward, up, down, lean = (x + (y - x) * k for x, y in zip(a, b))
                break
        hips = j['hips'].z
        pose['hips_loc'] = (0, 0, -0.1 * hips * min(1.0, lean / 30))
        pose['hips'] = (0, 0, 0)
        pose['spine'] = (lean * 0.6, 0, 0)
        pose['chest'] = (lean * 0.4, 0, 0)
        pose['neck'] = (-lean * 0.25, 0, 0)
        pose['head'] = (-lean * 0.2, 0, 0)
        if 'cloak' in pose:                       # it hangs plumb from the bent back
            pose['cloak'], pose['cloak_low'] = (-lean * 0.6, 0, 0), (0, 0, 0)
        for side, ahead in (('L', 0.22), ('R', -0.2)):
            ankle = j[f'ankle.{side}']
            base.reach(pose, j, f'thigh.{side}', f'shin.{side}', (ankle.x * 1.3, -ahead * hips, ankle.z),
                       (0, -1, 0.2), rig_bones)
            base.hold(pose, j, f'foot.{side}', bones=rig_bones)
        _spaded(pose, j, rig_bones, forward, up, down, off)
        return pose
    return pose_fn


# --- the bags of gold ----------------------------------------------------------------------------

BAG_CLIPS = ('idle', 'walk', 'talk')
TWO_BAG_CLIPS = ('idle', 'walk', 'talk', 'hide')   # `hide`: crouched, lifting them out of the pit
# Where a hand holds a sack up (`bagging`'s out, forward, up): to Gandalf as he offers it, and so the
# hand that keeps the other one does not move as the wizard takes his.
OFFERED = (0.3, 0.85, -0.05)
# And where the wizard's hand goes for it (`bagging`, stooped): far enough that the two stand clear.
TAKING = (0.1, 0.88, -0.45)


def two_bag_joints(j):
    """`j` plus both bags': `prop` at the right hand, `prop2` at the left, so that the bag held out to
    somebody facing him is the one across from their left hand."""
    out = joints(j, 'R')
    grip = _hand(j, 'L')
    out['prop2'], out['prop2_tip'] = grip, grip + Vector((0, -0.12, 0))
    return out


def two_bag_bones(rig_bones):
    return {**bones(rig_bones, 'R'), 'prop2': ('prop2', 'prop2_tip', 'hand.L')}


def bag(j, size, bone='prop'):
    """A sack of gold lying forward (-Y) from the hand that holds it by the neck: tied, its mouth
    open above the tie with coins showing."""
    sack = lp.material('sack_cloth', '#e6d5ad')       # pale linen, to stand out from his coat
    cord = lp.material('sack_cord', '#7a2f24')
    coin = _shining('sack_gold', '#ffcf3f', '#b07a10', 0.6)
    g = j[bone]
    s = size

    def at(y, x=0.0, z=0.0):
        return (g.x + x * s, g.y - y * s, g.z + z * s)

    parts = [lp.Part('sack', lp.loft([(at(0.035), 0.028 * s, 0.028 * s), (at(0.09), 0.078 * s, 0.07 * s),
                                      (at(0.16), 0.09 * s, 0.082 * s), (at(0.21), 0.066 * s, 0.06 * s)],
                                     sides=8, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))), sack, bone),  # rings across it
             lp.Part('sack_neck', lp.limb(at(0.04), at(-0.012), [0.028 * s, 0.028 * s], sides=7), sack, bone),
             lp.Part('sack_tie', lp.limb(at(0.028), at(0.048), [0.04 * s, 0.04 * s], sides=7), cord, bone),
             lp.Part('sack_mouth', lp.cone(at(-0.045), at(-0.005), 0.065 * s, sides=7), sack, bone)]
    for k, (x, y, z) in enumerate(((0.0, -0.068, 0.0), (0.045, -0.05, 0.02), (-0.045, -0.05, -0.02),
                                   (0.015, -0.05, -0.048), (-0.015, -0.05, 0.048))):
        parts.append(lp.Part(f'coin{k}', lp.blob(at(y, x, z), (0.034 * s, 0.022 * s, 0.034 * s), subdiv=1), coin, bone))
    return parts


# How much bigger *The Troll Gold*'s sacks are than the one he is seen with at home (#503): the two in the pit, in the hands and
# on the ponies, so that they read on a phone and nothing changes size as it is handed over.
GOLD = 1.5
HANGING = (90, 0, 0)     # the bag turned down from the hand


def hung_bag(at, size, yaw=0.0, bone='prop'):
    """The same sack where no hand is on it: lying in the trolls' pit (trollshaws.py) or on a
    pony's back (ponies.py), hanging from its neck at `at` as `bagging` holds it, turned `yaw`
    degrees about the upright."""
    g = Vector(at)
    turn = Euler((0, 0, math.radians(yaw))).to_matrix() @ Euler([math.radians(a) for a in HANGING]).to_matrix()
    parts = bag({bone: g}, size, bone)
    for part in parts:
        for v in part.bm.verts:
            v.co = g + turn @ (v.co - g)
    return parts


def bagging(fn, j, rig_bones, hands, held, lean=0):
    """`fn` with sacks hanging from the hands: `hands` {side: (out, forward, up)} in arm lengths from
    that shoulder, `held` the bones the sacks are on, `lean` degrees of the back bent forward."""
    arm = (j['shoulder.L'] - j['elbow.L']).length + (j['elbow.L'] - j['wrist.L']).length

    def pose_fn(p, joints_):
        pose = fn(p, joints_)
        if lean:                                  # down to somebody shorter
            pose['spine'], pose['chest'] = (lean * 0.6, 0, 0), (lean * 0.4, 0, 0)
            pose['neck'], pose['head'] = (-lean * 0.2, 0, 0), (-lean * 0.1, 0, 0)
        for side, (out, forward, up) in hands.items():
            sgn = 1 if side == 'L' else -1
            shoulder, _ = base.placed(pose, j, f'upper_arm.{side}', rig_bones)
            _grip(pose, j, rig_bones, side, shoulder + Vector((sgn * out, -forward, up)) * arm, (sgn, 0.4, -0.5))
        for bone in held:
            base.hold(pose, j, bone, HANGING, rig_bones)
        return pose
    return pose_fn
