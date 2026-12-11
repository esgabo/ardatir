"""The thirteen dwarves in the trolls' sacks (#284): a small model for each hood colour, linked per
event with `becomes`.

    blender --background --python scripts/models/blender/sacks.py -- [--only thorin,balin]

For each dwarf in SACKS writes the raw export `out/models/<id>-sack.glb`; `npm run model:pack`
then compresses it into `assets/characters/<id>/<id>-sack.glb` (docs/MODELS.md). Two dwarves whose
hoods can't be told apart share one: every model is bytes in the event's download. No .blend is kept:
the script is the source.

From The Hobbit, chapter 2: a sack goes over each dwarf's head, down to the toes, and what
Thorin sees of his friends is their legs sticking out. So a sack, tied, with the dwarf's own
boots below it, and (our choice, so a visitor can tell who is who) the point of the
hood poking through the top in its own colour (dwarves.py).

Clips: `idle`, the sack just popped over a standing dwarf, swaying; `sleep`, tipped over on its
back and kicking (the staging's word for a figure lying down that moves).
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import dwarf_rig  # noqa: E402
import dwarves  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
TOP = 1.368          # as tall as the dwarf's own model, so the site scales the two alike

# Kíli wears Fíli's, Nori Dori's, Bofur Bifur's: the same blue, purple and yellow.
SACKS = ['thorin', 'balin', 'dwalin', 'fili', 'dori', 'ori', 'oin', 'gloin', 'bifur', 'bombur']

# Pale against the trodden mud, so a heap of sacks reads by firelight.
BURLAP = '#c6ac7c'
BURLAP_DARK = '#a88e62'
ROPE = '#5b4430'
BOOT = '#4a3424'

# As few bones as will sway and kick: every bone and material is bytes thirteen times over.
BONES = {
    'hips': ('hips', 'chest', None),
    'chest': ('chest', 'top', 'hips'),
    'thigh.L': ('hip.L', 'ankle.L', 'hips'),
    'thigh.R': ('hip.R', 'ankle.R', 'hips'),
}

JOINTS = {
    'hips': (0, 0, 0.62), 'chest': (0, 0, 0.92), 'top': (0, 0, 1.28),
    'hip.L': (0.09, 0, 0.56), 'ankle.L': (0.1, 0, 0.09),
}


def joints():
    j = {n: Vector(p) for n, p in JOINTS.items()}
    for name in [n for n in j if n.endswith('.L')]:
        x, y, z = j[name]
        j[name[:-2] + '.R'] = Vector((-x, y, z))
    return j


def sack_parts(j, spec):
    width = spec['width'] * (1 + 0.12 * spec['belly'])
    burlap = lp.material('burlap', BURLAP, roughness=0.95)
    hood = lp.material('hood', spec['hood'])
    # trousers, boots and the cord at the mouth: the dwarves' trousers are all near enough this
    leather = lp.material('boot', BOOT)
    seed = sum(map(ord, spec['hood']))
    body = lp.blend_weights([(0.78, 'hips'), (1.0, 'chest')])
    rings = [((0, 0, z), rx * width, ry * width) for z, rx, ry in (
        (0.36, 0.17, 0.14), (0.45, 0.15, 0.12), (0.7, 0.22, 0.18), (1.04, 0.215, 0.165),
        (1.2, 0.185, 0.12), (1.28, 0.14, 0.06))]
    parts = [lp.Part('sack', lp.jitter(lp.loft(rings, sides=8), 0.012, seed), burlap, body)]
    # the two corners of the closed end, which is what makes it a sack and not a bag of meal
    for sgn in (1, -1):
        parts.append(lp.Part('corner', lp.cone(Vector((0.1 * sgn * width, 0, 1.23)),
                                               Vector((0.2 * sgn * width, 0, 1.35)), 0.07, sides=4), burlap, 'chest'))
    # the mouth, drawn tight about the knees
    tie = [((0, 0, z), 0.175 * width, 0.145 * width) for z in (0.43, 0.48)]
    parts.append(lp.Part('tie', lp.loft(tie, sides=8, cap_start=False, cap_end=False), leather, 'hips'))
    # the point of the hood through a rent at the top
    parts.append(lp.Part('hood_point', lp.cone(Vector((0.0, 0.01, 1.22)), Vector((0.03, 0.1, TOP)), 0.095, sides=6),
                         hood, 'chest'))
    for s in ('L', 'R'):
        hip, ankle = j[f'hip.{s}'], j[f'ankle.{s}']
        parts.append(lp.Part(f'leg.{s}', lp.limb(hip, ankle, [0.075, 0.066, 0.056], sides=6), leather, f'thigh.{s}'))
        parts.append(lp.Part(f'shaft.{s}', lp.limb(ankle + Vector((0, 0, -0.03)), ankle + Vector((0, 0, 0.15)),
                                                   [0.074, 0.084], sides=6), leather, f'thigh.{s}'))
        x = ankle.x
        sections = [(0.07, 0.05, 0.058, 0.05), (0.0, 0.065, 0.068, 0.065), (-0.2, 0.028, 0.045, 0.026)]
        foot = [((x, y, zc), rw, rh) for y, zc, rw, rh in sections]
        parts.append(lp.Part(f'boot.{s}', lp.loft(foot, sides=6, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))),
                             leather, f'thigh.{s}'))
    return parts


def pose_idle(p, j):
    """Just popped in: swaying, blind, feet shifting."""
    s = math.sin(base._tau(p))
    return {'hips': (0, 4 * s, 0), 'chest': (3 * s, 6 * s, 4 * s),
            'thigh.L': (-7 * max(0.0, s), -3, 0), 'thigh.R': (-7 * max(0.0, -s), 3, 0)}


def pose_sleep(p, j):
    """Over on its back, heaving and kicking."""
    s = math.sin(base._tau(p))
    return {'hips': (-90, -26 + 7 * s, 0), 'chest': (10 + 8 * s, 0, 5 * s),
            'thigh.L': (-26 - 24 * s, -8, 0), 'thigh.R': (-26 + 24 * s, 8, 0)}


def make(did, spec):
    lp.reset_scene()
    name = f'{did}-sack'
    j = joints()
    arm = base.build_armature(name, j, BONES)
    mesh = lp.finish(name, sack_parts(j, spec))
    base.bind(mesh, arm)
    made = base.make_clips(arm, {'idle': (1.2, pose_idle), 'sleep': (1.2, pose_sleep)}, j)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    out = ROOT / 'out' / 'models' / f'{name}.glb'
    out.parent.mkdir(parents=True, exist_ok=True)
    base.export_glb(out, [arm, mesh])
    print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: ' + ', '.join(f'{n} ({f})' for n, f in made))


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = args[args.index('--only') + 1].split(',') if '--only' in args else SACKS
    for did in only:
        make(did, dwarves.DWARVES[did])


if __name__ == '__main__':
    main()
