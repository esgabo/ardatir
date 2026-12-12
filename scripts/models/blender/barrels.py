"""The barrel, Bilbo riding astride, and the silk cocoon (#268): moving props that are models of the
figure who has them (`becomes`, #256), built by script in headless Blender.

    blender --background --python scripts/models/blender/barrels.py -- [--only barrel,bilbo-astride,cocoon] [--out out/models] [--blend <dir>]

Writes the raw exports `out/models/barrel.glb`, `bilbo-astride.glb` and `cocoon.glb`; `npm run
model:pack` then compresses them into assets/ (docs/MODELS.md):

    props/barrel/barrel.glb, characters/bilbo/bilbo-astride.glb, props/cocoon/cocoon.glb

No .blend is kept: the script is the source (`--blend <dir>` writes one for review renders). Each
model is as tall at rest as the figure it stands in for, because the site scales every model of a
character to the character's height (`instantiate`, src/scene/models.ts, from the rest pose): the
barrel is a wine butt as tall as a dwarf (bigger on a dwarf of scale 1.32 than on Bombur's 1.24, the
same shape on each), and Bilbo is Bilbo alone, astride: the barrel under him is a dwarf's own, on that
dwarf's track, and he is carried `sit` -> `sit` on it, so the Ring's veil (#251) never touches it.

From The Hobbit, chapter 9 (ours are the choices, the book's the facts): the barrels are empty
ones from the Elvenking's cellars, sent down to the river and on to Lake-town with the empty
wine and the butter; the dwarves are packed in them with straw, the lids put back, and they go
out through the water-gate in a row. Bilbo, who is not packed, is first rolled off one that keeps
turning, then gets on top of one and rides it astride like a round-bellied pony, wet and cold. In
the river they bob and jostle like corks, and lie on their sides. Our choices: oak staves in two
browns, four dark iron hoops, a lid darker than the sides with a bung, a plain barrel with no
brand or rune, the same one for every dwarf (they differ by where they float, not by paint).

From chapter 8: the spiders wind each dwarf in silk, round and round, until he is a bundle
hanging from a bough; Bilbo cuts them down. Our choices: a pale grey bundle, tapering to a knot
at the top and rounded at the foot, bound by crossing darker bands, with a hood's worth of
fold at the head end and only a boot toe showing at the foot (ch. 8 has bits of them poking out; nobody
could tell which is which); hung from its knot, so the knot is still and the foot swings widest, with
the least wriggle of someone inside.

Clips: the barrel has `idle` (upright, the cellar and the shore) and `walk` (afloat on its side,
carried by the current: rolling under its rider and turning, its top held still); Bilbo has `idle`
and `sit` (astride); the cocoon has `idle`. Every clip loops exactly and stays in place.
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
MODELS = ['barrel', 'bilbo-astride', 'cocoon']

# --- the barrel -------------------------------------------------------------------------------------

# Proportions of a wine butt: (height fraction, radius fraction of the belly). Narrower at the chimes.
PROFILE = [(0.0, 0.80), (0.035, 0.84), (0.2, 0.95), (0.5, 1.0), (0.8, 0.95), (0.965, 0.84), (1.0, 0.80)]
HOOPS = [0.07, 0.24, 0.76, 0.93]
GIRTH = 0.31            # the belly's radius as a fraction of the barrel's height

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


# --- clips of a barrel: upright on the shore, afloat on its side ------------------------------------

# Afloat, a cask lies on its side and rides low: its axis is a tenth of its radius above the water's
# surface (the model's origin, which a staging puts at the water's height: docs/MODELS.md, "Barrels"),
# so more than half of it is under the sheet. `SADDLE` is then the top of its side, in fractions of its
# height: what a rider sits on (tests/barrels.test.ts measures it).
AXIS = 0.1 * GIRTH       # the axis above the water, in barrel heights
SADDLE = AXIS + GIRTH    # the top of the cask lying on its side


def afloat_idle(p, height):
    """Standing upright (the cellar, the shore, the quay): the least rock, nothing a rider could follow."""
    return {'float': (0.8 * _s(p, 1, 0.7), 0.0, 1.2 * _s(p, 1, 2.1)), 'float_loc': (0, 0, 0.004 * _s(p, 2, 0.5))}


def afloat_walk(p, height):
    """Carried by the current, on its side: it rolls on its axis under whoever rides it and turns about
    as it goes, and the top of its side does not move, so a rider's keyframe stays on it."""
    drop = AXIS * height - height / 2              # the middle of the cask, brought down to the waterline
    return {'float': (90.0, 24.0 * _s(p, 1), 14.0 * _s(p, 1, 1.2)),
            'float_loc': (0, 0, drop + 0.006 * height * _s(p, 2, 1.7))}


def afloat_rest(p, height):
    """At rest in the water (`sit`): on its side, as low as when it travels, rocking a little and bobbing,
    not turning round. The top of its side is where `walk` holds it, so a rider need not move at a stop."""
    drop = AXIS * height - height / 2
    return {'float': (90.0, 3.0 * _s(p, 1), 4.0 * _s(p, 1, 0.9)),
            'float_loc': (0, 0, drop + 0.006 * height * _s(p, 2, 0.6))}


def barrel_model(out):
    lp.reset_scene()
    height = 1.37                 # as tall as a dwarf's own model: the site sets the height itself
    joints = {'float': Vector((0, 0, height / 2)), 'float_up': Vector((0, 0, height / 2 + 0.1))}
    arm = build_rig('barrel', joints, {'float': ('float', 'float_up', None)})
    mesh = lp.finish('barrel', barrel_parts(height, bone='float'))
    base.bind(mesh, arm)
    # The pivot is the middle of the barrel: it tips about that, and the move brings it to the water.
    table = {'idle': (3.2, lambda p, j: afloat_idle(p, height)), 'walk': (1.6, lambda p, j: afloat_walk(p, height)),
             'sit': (3.2, lambda p, j: afloat_rest(p, height))}
    made = make_clips(arm, table, joints, 'float')
    return arm, mesh, made


# --- Bilbo astride a barrel ---------------------------------------------------------------------------

# A model of Bilbo and nothing else: the barrel under him is the dwarf's own, on that dwarf's track,
# and he is carried `sit` -> `sit` on it (#252). So the Ring's veil (#251) touches only him.
# Rest: exactly bilbo-travel.glb, so the site scales it as it scales him and nothing jumps at the cut.

def bilbo_astride_pose(p, j, sway):
    """Astride, the thighs open round the cask, shins down its sides, both hands on the staves in front."""
    s = math.sin(base._tau(p))
    k = j['hips'].z / 0.47
    pose = {'spine': (9, 0, 0), 'chest': (7 + 1.2 * s, 0, 0), 'neck': (-9, 0, 0),
            'head': (-5 + 1.5 * math.sin(base._tau(p) + 1), 0, 5 * s), 'hips': (2, sway * s, 0)}
    pose['hips_loc'] = (0, 0, (base.SIT_HIP + base.THIGH_RADIUS) * k - j['hips'].z)
    for side, sgn in (('L', 1), ('R', -1)):
        base.reach(pose, j, f'thigh.{side}', f'shin.{side}', (sgn * 0.37 * k, 0.0, 0.07 * k), (sgn, -0.3, 0.6))
        base.hold(pose, j, f'foot.{side}', (35, 0, sgn * 22))
        base.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}',
                   (0.1 * sgn * k, -0.3 * k, (base.SIT_HIP + 0.05) * k), (sgn * 0.6, 0.2, -0.5))
        base.hold(pose, j, f'hand.{side}', (-70, 0, sgn * 20))
    return pose


def bilbo_astride_model(out):
    # no reset: bilbo.py made its materials at import, and a reset would delete them (so this goes first)
    j = bilbo_mesh.J
    arm = build_rig('bilbo', j, base.CLOAK_BONES)
    mesh = bilbo_mesh.build_mesh()
    base.bind(mesh, arm)
    table = base.with_cloak({'idle': (3.2, lambda p, jj: bilbo_astride_pose(p, jj, 1.0)),
                             'sit': (3.2, lambda p, jj: bilbo_astride_pose(p, jj, 0.4))})
    made = base.make_clips(arm, table, j)
    return arm, mesh, made


# --- the cocoon ---------------------------------------------------------------------------------------

SILK = '#c5c7c4'
SILK_DARK = '#9fa3a2'
SILK_PALE = '#dfe0dc'
COCOON_HEIGHT = 1.37         # a dwarf's own, as the site would draw it standing

# Hung from its knot: the chain is rooted at the top and swings down from it, so the knot stays
# where the bough holds it and the foot swings widest (#292 hangs a row of them from a branch).
COCOON_BONES = {
    'knot': ('tip', 'top', None),
    'chest': ('top', 'mid', 'knot'),
    'belly': ('mid', 'low', 'chest'),
    'foot': ('low', 'base', 'belly'),
}
COCOON_JOINTS = {k: Vector(v) for k, v in {
    'base': (0, 0, 0.0), 'low': (0, 0, 0.3), 'mid': (0, 0, 0.7), 'top': (0, 0, 1.05), 'tip': (0, 0, COCOON_HEIGHT)}.items()}


def cocoon_parts():
    silk = lp.material('silk', SILK, roughness=0.95)
    dark = lp.material('silk_dark', SILK_DARK, roughness=0.95)
    pale = lp.material('silk_pale', SILK_PALE, roughness=0.95)
    weights = lp.blend_weights([(0.15, 'foot'), (0.4, 'belly'), (0.75, 'chest'), (1.1, 'knot'), (1.3, 'knot')])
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
    # a boot toe pushed out at the foot: ch. 8 has bits of the dwarves showing from the silk
    boot = lp.material('boot', '#5a3f2b', roughness=0.95)
    parts.append(lp.Part('toe', lp.cone(Vector((0.0, -0.06, 0.1)), Vector((0.0, -0.26, 0.07)), 0.06, sides=5), boot, 'foot'))
    parts.append(lp.Part('loose', lp.cone(Vector((0.2, 0.05, 0.9)), Vector((0.33, 0.1, 0.55)), 0.035, sides=4), pale, 'mid'))
    return parts


def pose_cocoon_idle(p, j):
    """Hanging in the still air: a slow sway down its length, and now and then someone inside."""
    s = lambda n=1, a=0.0: math.sin(base._tau(n * p) + a)
    return {'chest': (0.8 * s(1, 0.9) + 0.3 * s(3, 0.4), 0.9 * s(1, 2.0) + 0.3 * s(2, 1.1), 2 * s(1, 1.3)),
            'belly': (1.4 * s(1, 0.5), 1.6 * s(1, 1.7), 2 * s(1, 0.9)),
            'foot': (1.6 * s(1, 0.2), 1.8 * s(1, 1.4), 2 * s(1, 0.6))}


def cocoon_model(out):
    lp.reset_scene()
    arm = build_rig('cocoon', COCOON_JOINTS, COCOON_BONES)
    mesh = lp.finish('cocoon', cocoon_parts())
    base.bind(mesh, arm)
    made = make_clips(arm, {'idle': (6.0, pose_cocoon_idle)}, COCOON_JOINTS, 'knot')
    return arm, mesh, made


# --- the lot ------------------------------------------------------------------------------------------

BUILD = {'barrel': barrel_model, 'bilbo-astride': bilbo_astride_model, 'cocoon': cocoon_model}


def main():
    only = ARGS[ARGS.index('--only') + 1].split(',') if '--only' in ARGS else MODELS
    only = sorted(only, key=lambda n: n != 'bilbo-astride')  # it builds on bilbo.py's materials, which a reset deletes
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
