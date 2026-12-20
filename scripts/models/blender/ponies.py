"""The company's ponies (#283), built in Blender: a small rig on four legs with `idle` and `walk`.

    blender --background --python scripts/models/blender/ponies.py -- [--out out/models] [--blend <path>]

Writes `pony-<coat>.glb` for each coat (and `pony-<coat>-sack.glb` for those in `LOADED`) into `--out` (default `out/models/`); `npm run model:pack`
compresses one into `assets/props/pony/pony-<coat>.glb`, which a staging's `beasts` names.

A shaggy little pony with its baggage, from The Hobbit ch. 2 (each slung about with bundles and
parcels); the coats, the pack and the blanket are ours.
`pony-dun-chests` carries Bilbo's two small chests home instead of bundles (ch. 18). Everything is one finish, so the site
draws a pony in one call (src/scene/bake.ts), and a coat is its own file rather than a tint.

In Blender it faces -Y and stands on z = 0, 1.2 to the tips of its ears; the site scales it
(`BEAST_HEIGHT`, src/scene/beastFigures.ts). The saddle is 0.72 of that height.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import carried  # noqa: E402  (the sack of gold)
import hobbit_rig as rig  # noqa: E402  (its glTF export settings)
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FPS = 30

# coat: (hide, mane and tail, muzzle and hooves, blanket)
COATS = {
    'bay': ('#7c4a2a', '#2e1f16', '#3a2a20', '#3f6b3a'),
    'grey': ('#b4aea3', '#6f6a62', '#4a443e', '#a8402f'),
    'dun': ('#b08a56', '#5e4228', '#453222', '#3a5f8a'),
    # the pony that carries Bilbo's two small chests home (ch. 18)
    'dun-chests': ('#b08a56', '#5e4228', '#453222', '#3a5f8a'),
}
CHESTS = {'dun-chests'}
# The ponies that take a sack of the trolls' gold home (ch. 19), as `pony-<coat>-sack.glb`: where its
# neck is, strapped on the near hindquarter, and its size. It is where the hands that hang it there
# hold it (tests/the-troll-gold.test.ts).
LOADED = {'grey': ((0.25, 0.38, 0.71), 0.946 * carried.GOLD), 'bay': ((0.25, 0.45, 0.59), 1.46 * carried.GOLD)}

# bone: (head, tail, parent). Legs hang from the body; l/r by x, f/h fore and hind (-Y is forward).
LEGS = {'fl': (0.11, -0.25), 'fr': (-0.11, -0.25), 'hl': (0.11, 0.25), 'hr': (-0.11, 0.25)}
HIP, KNEE = 0.40, 0.20
BONES = {
    'body': ((0, 0.18, 0.52), (0, -0.22, 0.52), None),
    'neck': ((0, -0.28, 0.6), (0, -0.45, 0.78), 'body'),
    'head': ((0, -0.45, 0.82), (0, -0.69, 0.74), 'neck'),
    'tail': ((0, 0.4, 0.6), (0, 0.52, 0.24), 'body'),
}
for leg, (x, y) in LEGS.items():
    BONES[f'upper_{leg}'] = ((x, y, HIP), (x, y, KNEE), 'body')
    BONES[f'lower_{leg}'] = ((x, y, KNEE), (x, y, 0.0), f'upper_{leg}')


def build_armature():
    data = bpy.data.armatures.new('pony-rig')
    arm = bpy.data.objects.new('pony-rig', data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (head, tail, parent) in BONES.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail, bone.roll = head, tail, 0
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def chest(add, side):
    """A small chest slung at the flank: oak, banded with brass, under a rounded lid."""
    wood = lp.material('chest', '#8a5a33')
    lid = lp.material('chest_lid', '#6b4326')
    brass = lp.material('chest_brass', '#d4a640')
    x = 0.255 * side
    add(f'chest{side}', lp.box((x, 0.17, 0.57), (0.13, 0.24, 0.13)), wood, 'body')
    add(f'lid{side}', lp.box((x, 0.17, 0.66), (0.14, 0.25, 0.06), taper=0.75), lid, 'body')
    for k, y in enumerate((0.09, 0.25)):
        add(f'band{side}-{k}', lp.box((x, y, 0.59), (0.145, 0.025, 0.17)), brass, 'body')


def build_mesh(coat, loaded=False):
    hide_c, hair_c, dark_c, cloth_c = COATS[coat]
    hide = lp.material('hide', hide_c)
    hair = lp.material('hair', hair_c)
    dark = lp.material('muzzle', dark_c)
    cloth = lp.material('blanket', cloth_c)
    pack = lp.material('pack', '#d9b77c')
    roll = lp.material('bedroll', '#7d6a4c')
    strap = lp.material('strap', '#4c3322')
    parts = []

    def add(name, bm, mat, bone):
        parts.append(lp.Part(name, bm, mat, bone))

    # the barrel, the chest and the round quarters
    add('barrel', lp.blob((0, 0.0, 0.52), (0.2, 0.36, 0.2), subdiv=2), hide, 'body')
    add('chest', lp.blob((0, -0.22, 0.54), (0.185, 0.18, 0.2), subdiv=1), hide, 'body')
    add('quarters', lp.blob((0, 0.24, 0.55), (0.205, 0.2, 0.2), subdiv=1), hide, 'body')
    # short legs: a thick forearm, a sturdy cannon, a dark hoof
    for leg, (x, y) in LEGS.items():
        add(f'thigh_{leg}', lp.limb((x, y, 0.5), (x, y, KNEE), [0.092, 0.064, 0.05]), hide, f'upper_{leg}')
        add(f'cannon_{leg}', lp.limb((x, y, KNEE + 0.01), (x, y - 0.005, 0.06), [0.05, 0.043]), hide, f'lower_{leg}')
        add(f'hoof_{leg}', lp.limb((x, y - 0.015, 0.07), (x, y - 0.02, 0.0), [0.05, 0.062]), dark, f'lower_{leg}')
    # a short thick neck, a big head, muzzle, small ears, eyes
    add('neck', lp.limb((0, -0.27, 0.55), (0, -0.45, 0.8), [0.14, 0.115, 0.09]), hide, 'neck')
    tilt = Euler((math.radians(28), 0, 0)).to_matrix()
    add('skull', lp.blob((0, -0.51, 0.83), (0.105, 0.14, 0.11), rotation=tilt), hide, 'head')
    add('jaw', lp.limb((0, -0.54, 0.81), (0, -0.69, 0.7), [0.088, 0.064]), hide, 'head')
    add('muzzle', lp.blob((0, -0.7, 0.69), (0.07, 0.07, 0.065)), dark, 'head')
    for side in (1, -1):
        add(f'ear{side}', lp.cone((0.06 * side, -0.46, 0.91), (0.085 * side, -0.45, 1.03), 0.035, sides=4), hide, 'head')
        add(f'eye{side}', lp.blob((0.096 * side, -0.55, 0.84), (0.012, 0.018, 0.018), subdiv=0), dark, 'head')
    # the mane in shaggy tufts, a forelock falling over the face, and a full tail
    for k in range(5):
        f = k / 4
        at = (0, -0.24 - 0.2 * f, 0.72 + 0.19 * f)
        add(f'mane{k}', lp.jitter(lp.blob(at, (0.056, 0.074, 0.074), subdiv=0), 0.012, 30 + k), hair, 'neck')
    add('forelock', lp.cone((0, -0.48, 0.95), (0, -0.62, 0.86), 0.055, sides=4), hair, 'head')
    add('tail', lp.jitter(lp.limb((0, 0.4, 0.63), (0, 0.52, 0.15), [0.055, 0.095, 0.03]), 0.012, 7), hair, 'tail')
    # a blanket under the saddle, bundles behind it and at the flanks (ch. 2), and a girth
    add('blanket', lp.blob((0, 0.0, 0.69), (0.185, 0.19, 0.055), subdiv=1), cloth, 'body')
    add('girth', lp.loft([((0, -0.045, 0.52), 0.208, 0.208), ((0, 0.015, 0.52), 0.21, 0.21)], sides=10,
                         u=Vector((1, 0, 0)), v=Vector((0, 0, 1)), cap_start=False, cap_end=False), strap, 'body')
    add('bedroll', lp.limb((-0.17, 0.26, 0.76), (0.17, 0.26, 0.76), [0.058, 0.066, 0.058], sides=7), roll, 'body')
    for side in (1, -1):
        if coat in CHESTS:
            chest(add, side)
        else:
            add(f'bag{side}', lp.blob((0.22 * side, 0.2, 0.57), (0.064, 0.105, 0.1)), pack, 'body')
            add(f'flap{side}', lp.blob((0.23 * side, 0.2, 0.625), (0.066, 0.1, 0.032)), strap, 'body')
    if loaded:
        neck, size = LOADED[coat]
        add('sack_strap', lp.limb((0.15, 0.26, 0.76), neck, [0.016, 0.016], sides=5), strap, 'body')
        parts += carried.hung_bag(neck, size, bone='body')
    return lp.finish('pony', parts)


# --- clips ---------------------------------------------------------------------------------

def apply(arm, pose):
    """Set the bones from a dict: bone -> pitch in degrees about the pony's left-right axis (positive
    swings a hanging bone back, and dips the head); 'lift' -> the body up, in metres."""
    for bone in arm.pose.bones:
        rest = bone.bone.matrix_local.to_3x3()
        turn = Matrix.Rotation(math.radians(pose.get(bone.name, 0)), 3, 'X')
        bone.rotation_mode = 'QUATERNION'
        bone.rotation_quaternion = (rest.inverted() @ turn @ rest).to_quaternion()
        bone.location = rest.inverted() @ Vector((0, 0, pose.get('lift', 0) if bone.name == 'body' else 0))


def wave(p, phase=0.0, times=1):
    return math.sin(2 * math.pi * (times * p + phase))


# a walk, four beats: each leg a quarter cycle after the last
BEAT = {'hl': 0.0, 'fl': 0.25, 'hr': 0.5, 'fr': 0.75}


def walk(p):
    pose = {'neck': 4 * wave(p, 0.1, 2), 'head': -2 * wave(p, 0.2, 2), 'tail': 7 * wave(p), 'lift': 0.012 * wave(p, 0.25, 2)}
    for leg, beat in BEAT.items():
        swing = wave(p, -beat)                                   # + back, - forward
        flex = max(0.0, -math.cos(2 * math.pi * (p - beat)))     # the knee folds as the leg comes forward
        pose[f'upper_{leg}'] = 22 * swing
        pose[f'lower_{leg}'] = (38 if leg[0] == 'h' else 46) * flex
    return pose


def idle(p):
    graze = max(0.0, wave(p, -0.1)) ** 3     # now and then the head goes down a little
    return {'neck': 3 * wave(p) + 14 * graze, 'head': 2 * wave(p, 0.15) + 8 * graze,
            'tail': 9 * wave(p, 0.3, 2), 'lift': 0.004 * wave(p, 0, 2)}


CLIPS = {'idle': (4.0, idle), 'walk': (1.0, walk)}


def make_clips(arm):
    arm.animation_data_create()
    for name, (seconds, fn) in CLIPS.items():
        frames = round(seconds * FPS)
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        arm.animation_data.action = action
        for f in range(frames + 1):
            apply(arm, fn(f / frames))
            for bone in arm.pose.bones:
                bone.keyframe_insert('rotation_quaternion', frame=f)
                if bone.name == 'body':
                    bone.keyframe_insert('location', frame=f)
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, action).name = name
        track.mute = True
    arm.animation_data.action = None
    apply(arm, {})


def main():
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models'
    out.mkdir(parents=True, exist_ok=True)
    for coat, loaded in [(coat, False) for coat in COATS] + [(coat, True) for coat in LOADED]:
        name = f'pony-{coat}-sack' if loaded else f'pony-{coat}'
        scene = lp.reset_scene()
        scene.render.fps = FPS
        arm = build_armature()
        mesh = build_mesh(coat, loaded)
        rig.bind(mesh, arm)
        make_clips(arm)
        tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
        print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones')
        if '--blend' in ARGS and coat == 'bay':
            bpy.ops.wm.save_as_mainfile(filepath=ARGS[ARGS.index('--blend') + 1], compress=True)
        rig.export_glb(out / f'{name}.glb', [arm, mesh])


if __name__ == '__main__':
    main()
