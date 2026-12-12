"""The barrel, Bilbo on his barrel, and the silk cocoon (#268): moving props that are models of the
figure who has them (`becomes`, #256), built by script in headless Blender.

    blender --background --python scripts/models/blender/barrels.py -- [--only barrel,bilbo-barrel,cocoon] [--out out/models] [--blend <dir>]

Writes the raw exports `out/models/barrel.glb`, `bilbo-barrel.glb` and `cocoon.glb`; `npm run
model:pack` then compresses them into assets/ (docs/MODELS.md):

    props/barrel/barrel.glb, characters/bilbo/bilbo-barrel.glb, props/cocoon/cocoon.glb

No .blend is kept: the script is the source (`--blend <dir>` writes one for review renders). Each model is as tall at rest as the figure it stands
in for, because the site scales every model of a character to the character's height
(`instantiate`, src/scene/models.ts), so none of them can be measured against another by metres
alone: the barrel is a wine butt as tall as a dwarf (it is bigger on a dwarf of scale 1.32 than
on Bombur's 1.24, and the same shape on each), and Bilbo's is the smaller cask he clings to.

From The Hobbit, chapter 9 (ours are the choices, the book's the facts): the barrels are empty
ones from the Elvenking's cellars, sent down to the river and on to Lake-town with the empty
wine and the butter; the dwarves are packed in them with straw, the lids put back, and they go
out through the water-gate in a row. Bilbo, who is not packed, rides the last, and is wet and
cold and clinging. In the river they bob and jostle like corks. Our choices: oak staves in two
browns, four dark iron hoops, a lid darker than the sides with a bung, a plain barrel with no
brand or rune, the same one for every dwarf (they differ by where they float, not by paint).

From chapter 8: the spiders wind each dwarf in silk, round and round, until he is a bundle
hanging from a bough; Bilbo cuts them down. Our choices: a pale grey bundle, tapering to a knot
at the top and rounded at the foot, bound by crossing darker bands, with a hood's worth of
fold at the head end and nothing of the dwarf showing (nobody could tell which is which, and
that is the horror of it); a slow sway, and the least wriggle of someone inside.

Clips: the barrel and Bilbo's have `idle` (floating, bobbing) and `walk` (carried by the current:
bobbing harder and turning); the cocoon has `idle`. Every clip loops exactly and stays in place.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Quaternion, Vector

sys.path.insert(0, str(Path(__file__).parent))
sys.argv += ['--look', 'travel'] if '--look' not in sys.argv and '--' in sys.argv else []
import bilbo as bilbo_mesh  # noqa: E402  (a script: it reads --look at import, and resets the scene)
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODELS = ['barrel', 'bilbo-barrel', 'cocoon']

# --- the barrel -------------------------------------------------------------------------------------

# Proportions of a wine butt: (height fraction, radius fraction of the belly). Narrower at the chimes.
PROFILE = [(0.0, 0.80), (0.035, 0.84), (0.2, 0.95), (0.5, 1.0), (0.8, 0.95), (0.965, 0.84), (1.0, 0.80)]
HOOPS = [0.07, 0.24, 0.76, 0.93]
GIRTH = 0.37            # the belly's radius as a fraction of the barrel's height

OAK = '#8e5d36'
OAK_DARK = '#6c4527'
OAK_LID = '#a77647'
IRON = '#3d3a3b'


def _radius_at(f, belly):
    for (f0, r0), (f1, r1) in zip(PROFILE, PROFILE[1:]):
        if f <= f1:
            return belly * (r0 + (r1 - r0) * (f - f0) / (f1 - f0))
    return belly * PROFILE[-1][1]


def barrel_parts(height, centre=(0.0, 0.0), base_z=0.0, bone='barrel', seed=4):
    """A closed oak barrel on its end: staves, four hoops, a lid with a bung."""
    belly = height * GIRTH
    cx, cy = centre
    wood = lp.material('oak', OAK)
    dark = lp.material('oak_dark', OAK_DARK)
    lid = lp.material('oak_lid', OAK_LID)
    iron = lp.material('iron', IRON)
    rings = [((cx, cy, base_z + f * height), _radius_at(f, belly), _radius_at(f, belly)) for f, _ in PROFILE]
    body = lp.jitter(lp.loft(rings, sides=12), height * 0.004, seed)
    parts = [lp.Part('staves', body, wood, bone)]
    # the chimes: the ends of the staves stand a little proud of the heads, in a darker wood
    for f, sgn in ((0.0, 1), (1.0, -1)):
        z = base_z + f * height
        r = _radius_at(f, belly)
        parts.append(lp.Part('chime', lp.loft(
            [((cx, cy, z), r * 1.01, r * 1.01), ((cx, cy, z + sgn * height * 0.025), r * 1.01, r * 1.01)],
            sides=12, cap_start=False, cap_end=False), dark, bone))
    for f in HOOPS:
        r = _radius_at(f, belly) + height * 0.012
        parts.append(lp.Part('hoop', lp.loft(
            [((cx, cy, base_z + (f - 0.025) * height), r, r), ((cx, cy, base_z + (f + 0.025) * height), r, r)],
            sides=12, cap_start=False, cap_end=False), iron, bone))
    top = base_z + height
    r = _radius_at(1.0, belly)
    parts.append(lp.Part('head', lp.loft(
        [((cx, cy, top + 0.001), r * 0.93, r * 0.93), ((cx, cy, top + height * 0.012), r * 0.86, r * 0.86)],
        sides=12), lid, bone))
    # the bung, off the middle as a bung-hole is, a little proud
    parts.append(lp.Part('bung', lp.box((cx + r * 0.35, cy - r * 0.15, top + height * 0.02),
                                        (height * 0.07, height * 0.07, height * 0.022)), dark, bone))
    return parts


# --- a rig that is not a person's: a root that floats, optionally with a chain above it ---------------

def build_rig(name, joints, bones):
    return base.build_armature(name, joints, bones)


def _set_pose(arm, pose, root):
    """base._apply, and a position for the `root` bone (`float_loc`), which `_apply` gives only to `hips`."""
    base._apply(arm, pose)
    for pb in arm.pose.bones:
        if pb.name == root:
            rest = pb.bone.matrix_local.to_3x3()
            pb.location = rest.inverted() @ Vector(pose.get('float_loc', (0, 0, 0)))


def make_clips(arm, table, joints, root):
    """`base.make_clips` for a model whose root bone also moves: every bone's turn, and the root's
    and the hips' positions, keyed on every frame of every clip, looping exactly."""
    arm.animation_data_create()
    made = []
    for name, (seconds, fn) in table.items():
        frames = max(2, round(seconds * base.FPS))
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        arm.animation_data.action = action
        for f in range(frames + 1):
            _set_pose(arm, fn(f / frames, joints), root)
            for pb in arm.pose.bones:
                pb.keyframe_insert('rotation_quaternion', frame=f)
                if pb.name in (root, 'hips'):
                    pb.keyframe_insert('location', frame=f)
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, action)
        strip.name = name
        track.mute = True
        made.append((name, frames))
    arm.animation_data.action = None
    base._apply(arm, {})
    return made


def _s(p, n=1, shift=0.0):
    return math.sin(base._tau(n * p) + shift)


# --- clips of a barrel afloat -------------------------------------------------------------------------

def afloat_idle(p):
    """Floating: bobbing on the swell, rolling a little about its middle."""
    return {'float': (1.6 * _s(p, 1, 0.7), 2.4 * _s(p, 1), 3.0 * _s(p, 1, 2.1)),
            'float_loc': (0, 0, 0.012 * _s(p, 2, 0.5))}


def afloat_walk(p):
    """Carried by the current: bobbing harder, rolled and pitched by it, and turned about as it goes."""
    return {'float': (3.5 * _s(p, 2, 0.4), 5.0 * _s(p, 1, 1.2), 14.0 * _s(p, 1)),
            'float_loc': (0, 0, 0.022 * _s(p, 2, 1.7))}


def barrel_model(out):
    lp.reset_scene()
    height = 1.37                 # as tall as a dwarf's own model: the site sets the height itself
    joints = {'float': Vector((0, 0, height / 2)), 'float_up': Vector((0, 0, height / 2 + 0.1))}
    arm = build_rig('barrel', joints, {'float': ('float', 'float_up', None)})
    mesh = lp.finish('barrel', barrel_parts(height, bone='float'))
    base.bind(mesh, arm)
    # The pivot is the middle of the barrel: its turn is about the waterline, its bob is a move.
    table = {'idle': (3.2, lambda p, j: afloat_idle(p)), 'walk': (1.6, lambda p, j: afloat_walk(p))}
    made = make_clips(arm, table, joints, 'float')
    return arm, mesh, made


# --- Bilbo on his barrel ------------------------------------------------------------------------------

BILBO_HEIGHT = 1.05
CASK = 0.78                  # the cask he clings to: smaller than a dwarf's, as he is
CASK_Y = -0.37               # its middle, in front of him


def cask_centre():
    return Vector((0.0, CASK_Y, CASK / 2))


def bilbo_barrel_joints():
    j = base.cloak_joints(base.joints_for(BILBO_HEIGHT))
    j['float'] = cask_centre()
    j['float_up'] = cask_centre() + Vector((0, 0, 0.1))
    return j


def bilbo_barrel_bones():
    bones = {'float': ('float', 'float_up', None)}
    for n, (h, t, parent) in base.CLOAK_BONES.items():
        bones[n] = (h, t, 'float' if parent is None else parent)
    return bones


def _rot(v):
    return base._turn(v)


def _clung(p, j, bones, roll, kick, chest_breath):
    """Lying forward on the cask, the chest on the lid's near edge and both arms round it, the legs
    hanging back in the water. `roll` rocks the cask; the whole figure goes with it."""
    pose = {'float': roll, 'hips': (50, 0, 0), 'spine': (6, 0, 0), 'chest': (4 + chest_breath, 0, 0),
            'neck': (-34, 0, 0), 'head': (-22, 0, 0)}
    pose['hips_loc'] = (0, -0.02, 0.09)
    # legs hang back and down from the tipped pelvis: counter-turn the thighs so they trail, knees bent
    for side, sgn in (('L', 1), ('R', -1)):
        k = kick[side]
        pose[f'thigh.{side}'] = (-46 + k[0], 4 * sgn, 0)
        pose[f'shin.{side}'] = (46 + k[1], 0, 0)
        pose[f'foot.{side}'] = (base._flat_foot(-46 + k[0], 46 + k[1], 50), 0, 0)
    # the arms go round the far side of the lid: the cask's turn carries the hands with it
    pivot = cask_centre()
    turn = _rot(roll)
    for side, sgn in (('L', 1), ('R', -1)):
        target = Vector((0.11 * sgn, CASK_Y - 0.17, CASK - 0.01))
        target = pivot + turn @ (target - pivot) + Vector(pose['hips_loc'])
        base.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', target, (sgn * 0.6, 0.2, -0.5), bones)
        base.hold(pose, j, f'hand.{side}', (-70, 0, sgn * 20), bones)
    return pose


def _no_kick():
    return {'L': (0, 0), 'R': (0, 0)}


def bb_idle(p, j, bones):
    pose = _clung(p, j, bones, (1.2 * _s(p, 1, 0.7), 2.2 * _s(p, 1), 2.6 * _s(p, 1, 2.1)), {
        'L': (4 * _s(p, 1, 0.3), 5 * _s(p, 1)), 'R': (4 * _s(p, 1, 2.6), 5 * _s(p, 1, 2.3))}, 1.2 * _s(p, 1, 0.5))
    pose['float_loc'] = (0, 0, 0.012 * _s(p, 2, 0.5))
    pose['head'] = (-22 + 2 * _s(p, 1, 1.0), 0, 5 * _s(p, 1))
    return pose


def bb_walk(p, j, bones):
    """Carried off by the current, kicking now and then to keep his chin up."""
    pose = _clung(p, j, bones, (3.0 * _s(p, 2, 0.4), 4.5 * _s(p, 1, 1.2), 12.0 * _s(p)), {
        'L': (16 * _s(p), 22 * max(0.0, _s(p, 1, 1.0))), 'R': (16 * _s(p, 1, math.pi), 22 * max(0.0, _s(p, 1, 1.0 + math.pi)))},
        2 * _s(p, 2))
    pose['float_loc'] = (0, 0, 0.022 * _s(p, 2, 1.7))
    pose['head'] = (-22 + 3 * _s(p, 2, 0.5), 0, 7 * _s(p, 1, 0.8))
    return pose


def bilbo_barrel_model(out):
    # no reset: bilbo.py made its materials at import, and a reset would delete them (so this one goes first)
    j = bilbo_barrel_joints()
    bones = bilbo_barrel_bones()
    arm = build_rig('bilbo', j, bones)
    parts = bilbo_mesh.build_parts()
    parts += barrel_parts(CASK, centre=(0.0, CASK_Y), bone='float', seed=9)
    mesh = lp.finish('bilbo-barrel', parts)
    base.bind(mesh, arm)
    table = base.with_cloak({'idle': (3.2, lambda p, jj: bb_idle(p, jj, bones)), 'walk': (1.6, lambda p, jj: bb_walk(p, jj, bones))})
    made = make_clips(arm, table, j, 'float')
    return arm, mesh, made


# --- the cocoon ---------------------------------------------------------------------------------------

SILK = '#c5c7c4'
SILK_DARK = '#9fa3a2'
SILK_PALE = '#dfe0dc'
COCOON_HEIGHT = 1.37         # a dwarf's own, as the site would draw it standing

COCOON_BONES = {
    'base': ('base', 'low', None),
    'low': ('low', 'mid', 'base'),
    'mid': ('mid', 'top', 'low'),
    'top': ('top', 'tip', 'mid'),
}
COCOON_JOINTS = {k: Vector(v) for k, v in {
    'base': (0, 0, 0.0), 'low': (0, 0, 0.3), 'mid': (0, 0, 0.7), 'top': (0, 0, 1.05), 'tip': (0, 0, COCOON_HEIGHT)}.items()}


def cocoon_parts():
    silk = lp.material('silk', SILK, roughness=0.95)
    dark = lp.material('silk_dark', SILK_DARK, roughness=0.95)
    pale = lp.material('silk_pale', SILK_PALE, roughness=0.95)
    weights = lp.blend_weights([(0.15, 'base'), (0.35, 'low'), (0.7, 'mid'), (1.05, 'top'), (1.3, 'top')])
    # a trussed dwarf stood on end: rounded at the feet, fullest at the belly and shoulders, drawn in
    # at the neck and the head's fold, then a knot at the top where the threads gather
    rings = [((0, 0, z), rx, ry) for z, rx, ry in (
        (0.0, 0.0, 0.0), (0.02, 0.1, 0.09), (0.12, 0.2, 0.17), (0.4, 0.27, 0.22), (0.62, 0.275, 0.235),
        (0.88, 0.25, 0.2), (1.05, 0.2, 0.17), (1.14, 0.15, 0.13), (1.2, 0.17, 0.15), (1.28, 0.09, 0.08), (1.34, 0.025, 0.025))]
    parts = [lp.Part('wrap', lp.jitter(lp.loft(rings, sides=9), 0.012, 3), silk, weights)]
    # the winding: bands crossing round the body, each a thin tilted ring a little proud of it
    for i, (z, r, tilt) in enumerate([(0.2, 0.2, 0.25), (0.34, 0.255, -0.3), (0.5, 0.282, 0.28), (0.66, 0.28, -0.26),
                                      (0.8, 0.262, 0.3), (0.95, 0.225, -0.28)]):
        n = Vector((math.sin(tilt), 0.0, math.cos(tilt)))
        u = Vector((math.cos(tilt), 0.0, -math.sin(tilt)))
        v = Vector((0.0, 1.0, 0.0))
        c = Vector((0, 0, z))
        band = lp.loft([(c - n * 0.018, r * 1.02 + 0.012, r * 0.83 + 0.012), (c + n * 0.018, r * 1.02 + 0.012, r * 0.83 + 0.012)],
                       sides=9, cap_start=False, cap_end=False, u=u, v=v)
        parts.append(lp.Part(f'band{i}', band, dark if i % 2 else pale, weights))
    # strands left trailing from the knot, and a loose end hanging down one side
    parts.append(lp.Part('knot', lp.blob((0, 0, 1.3), (0.07, 0.07, 0.085), subdiv=1), dark, 'top'))
    parts.append(lp.Part('strand', lp.cone(Vector((0.02, 0, 1.3)), Vector((0.0, 0.0, COCOON_HEIGHT)), 0.03, sides=4), pale, 'top'))
    parts.append(lp.Part('loose', lp.cone(Vector((0.2, 0.05, 0.9)), Vector((0.33, 0.1, 0.55)), 0.035, sides=4), pale, 'mid'))
    return parts


def pose_cocoon_idle(p, j):
    """Hanging in the still air: a slow sway down its length, and now and then someone inside."""
    s = lambda n=1, a=0.0: math.sin(base._tau(n * p) + a)
    return {'low': (1.2 * s(1, 0.2), 1.6 * s(1, 1.4), 2 * s(1, 0.6)),
            'mid': (1.6 * s(1, 0.5), 1.8 * s(1, 1.7), 3 * s(1, 0.9)),
            'top': (2.2 * s(1, 0.9) + 0.6 * s(3, 0.4), 2.0 * s(1, 2.0) + 0.5 * s(2, 1.1), 4 * s(1, 1.3))}


def cocoon_model(out):
    lp.reset_scene()
    arm = build_rig('cocoon', COCOON_JOINTS, COCOON_BONES)
    mesh = lp.finish('cocoon', cocoon_parts())
    base.bind(mesh, arm)
    made = make_clips(arm, {'idle': (6.0, pose_cocoon_idle)}, COCOON_JOINTS, 'base')
    return arm, mesh, made


# --- the lot ------------------------------------------------------------------------------------------

BUILD = {'barrel': barrel_model, 'bilbo-barrel': bilbo_barrel_model, 'cocoon': cocoon_model}


def main():
    only = ARGS[ARGS.index('--only') + 1].split(',') if '--only' in ARGS else MODELS
    only = sorted(only, key=lambda n: n != 'bilbo-barrel')  # it builds on bilbo.py's materials, which a reset deletes
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models'
    out.mkdir(parents=True, exist_ok=True)
    for name in only:
        arm, mesh, made = BUILD[name](out)
        tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
        print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: ' + ', '.join(f'{n} ({f} frames)' for n, f in made))
        if '--blend' in ARGS:  # a copy for review renders (turnaround.py); the script is the source
            blend = Path(ARGS[ARGS.index('--blend') + 1])
            blend.mkdir(parents=True, exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=str(blend / f'{name}.blend'), compress=True)
        base.export_glb(out / f'{name}.glb', [arm, mesh])
        print(f'wrote {out / (name + ".glb")}')


if __name__ == '__main__':
    main()
