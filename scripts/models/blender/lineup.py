"""Render characters side by side for review, run inside Blender.

    blender --background --python scripts/models/blender/lineup.py -- <out.png> [--spacing=0.62] [--elevation=14] [--pose] [--clip=play:0] [--turn=50] <a.glb> <b.glb> ...

`--at=-3,-2,1.5` places each file at its own x (one long figure among small ones) and frames them all.
`--clips=walk:12,sit:10` gives each file its own clip, `--lifts=0,0.2` raises each file (a rider on a barrel, with `--spacing=0`).
`--clip=<name>:<frame>` lines them all up at that frame of that clip. Raise `--elevation` for
figures lying down (`--clip=sleep:0`, `lie:0`), which are all but edge-on from the front.

Imports each export in a row, at its own size (so set heights with content `scale` in mind),
and renders the row from the front, a little above, in the diorama's light. `--turn` turns every
figure that many degrees about its own feet, for one that is long (a bear seen head-on). With
`--scales=2.2,1,…` (one `scale` from content a file) each is drawn as tall as the site draws it:
the model's rest height made `scale` times the first's `1.05 m` hobbit.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
out, files = Path(args[0]), args[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
spacing = float(next((a.split('=')[1] for a in args if a.startswith('--spacing=')), 0.62))
clip = next((a.split('=')[1] for a in args if a.startswith('--clip=')), None)
scales = next((a.split('=')[1].split(',') for a in args if a.startswith('--scales=')), None)
clips = next((a.split('=')[1].split(',') for a in args if a.startswith('--clips=')), None)
lifts = next((a.split('=')[1].split(',') for a in args if a.startswith('--lifts=')), None)
at = next((a.split('=')[1].split(',') for a in args if a.startswith('--at=')), None)
turn = float(next((a.split('=')[1] for a in args if a.startswith('--turn=')), 0))
files = [f for f in files if not f.startswith('--')]
for i, f in enumerate(files):
    before = set(scene.objects)
    actions_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=f)
    one = clips[i] if clips else clip
    if one:
        # each import brings its own actions, renamed play.001 and so on after the first
        name = one.split(':')[0]
        action = next(a for a in set(bpy.data.actions) - actions_before if a.name.split('.')[0] == name)
        for o in set(scene.objects) - before:
            if o.type == 'ARMATURE':
                o.animation_data_create()
                for track in o.animation_data.nla_tracks:
                    track.mute = True
                o.animation_data.action = action
                if hasattr(o.animation_data, 'action_slot') and action.slots:
                    o.animation_data.action_slot = action.slots[0]
    new = set(scene.objects) - before
    k = 1.0
    if scales:
        # the rest pose's height, as the site measures it, before any clip is on the armature
        # a rigged model is measured by its skinned meshes, since the importer adds a 2 m icosphere as
        # the bones' shape; a prop has no armature (and gets no icosphere), so all its meshes count
        meshes = [o for o in new if o.type == 'MESH']
        meshes = [o for o in meshes if o.find_armature()] or meshes
        zs = [(o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices]
        k = float(scales[i]) * 1.05 / (max(zs) - min(zs))
    for o in new:
        if o.parent is None:
            o.location.x += float(at[i]) if at else (i - (len(files) - 1) / 2) * spacing
            o.scale *= k
            if lifts:
                o.location.z += float(lifts[i])
            if turn:
                o.rotation_mode = 'XYZ'
                o.rotation_euler.z += math.radians(turn)
# the rest pose, not whichever clip the importer left playing (unless --pose: a model's own first frame)
for o in ([] if '--pose' in args or clip or clips else scene.objects):
    if o.type == 'ARMATURE':
        if o.animation_data:
            o.animation_data.action = None
        for pb in o.pose.bones:
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.location = (0, 0, 0)
            # a dwarf's instrument is only there in `play`, a dragon's fire in `fight`
            pb.scale = (0, 0, 0) if pb.name.startswith(('instrument', 'flame')) else (1, 1, 1)
scene.frame_set(int((clip or (clips[0] if clips else '')).split(':')[1]) if clip or clips else 0)

try:
    scene.render.engine = 'BLENDER_EEVEE'
except TypeError:
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.eevee.taa_render_samples = 16
scene.render.resolution_x = 1800
scene.render.resolution_y = 720
world = bpy.data.worlds.new('review')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.6, 0.62, 1)
scene.world = world
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.5
sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
scene.collection.objects.link(sun)

width = len(files) * spacing
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
tallest = max((o.matrix_world @ Vector(c)).z for o in scene.objects if o.type == 'MESH' for c in o.bound_box)
cam.data.ortho_scale = max(width * 1.02, tallest * 1.3 * 1800 / 720)
scene.collection.objects.link(cam)
scene.camera = cam
target = Vector((0, 0, tallest * 0.55))
if at:
    bpy.context.view_layer.update()
    xs = [(o.matrix_world @ Vector(c)).x for o in scene.objects if o.type == 'MESH' and o.find_armature()
          for c in o.bound_box]
    target.x = (min(xs) + max(xs)) / 2
    cam.data.ortho_scale = max((max(xs) - min(xs)) * 1.06, tallest * 1.3 * 1800 / 720)
az, el = math.radians(18), math.radians(float(next((a.split('=')[1] for a in args if a.startswith('--elevation=')), 14)))
d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
cam.location = target + d * 8
cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
scene.render.filepath = str(out)
bpy.ops.render.render(write_still=True)
