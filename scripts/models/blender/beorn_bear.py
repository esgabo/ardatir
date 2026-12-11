"""Beorn in the shape of a bear (#261): built, rigged, animated and exported.

    blender --background --python scripts/models/blender/beorn_bear.py -- [--out <glb>] [--blend <file>]

Writes `assets/characters/beorn/beorn-bear.blend` and the raw export `out/models/beorn-bear.glb`;
`npm run model:pack` then compresses it into assets/ (docs/MODELS.md). It is a second model of
him, picked per track (`model:`) by the battle; `beorn_man.py` is the man.

From The Hobbit, chapters 7 and 17: he is sometimes a great black bear, and at the Battle of Five
Armies he comes in that shape, grown in his wrath to almost a giant's size. Everything else is our
own: the brown cast of the black coat, so that its facets still read at night; the tan muzzle, the
russet blaze on the chest and the heavy black brows, which are the man's skin, tunic and brows, so
that the change reads; the pale claws; and the shoulder hump. Nothing from the films or series.

The site makes every model of a character as tall at rest as the character is (`scale: 2.2`), so it
stands with its head up: the hump comes to about five sixths of that height, and the body is some
two and a half tile units long.

Low-poly and flat-shaded, and one finish throughout, so it is one draw call.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402
import quadruped_rig as rig  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]

lp.reset_scene()  # before any material: a reset would delete them

COAT = lp.material('coat', '#33251f')     # black, with enough brown in it to shade
SKIN = lp.material('skin', '#c8946c')     # the man's: the muzzle
TUNIC = lp.material('tunic', '#8a4a30')   # the man's russet: the blaze on the chest
HAIR = lp.material('hair', '#1d1a1c')     # the man's black: brows, nose, the inside of the ears
EYE = lp.material('eye', '#2a1c12')
CLAW = lp.material('claw', '#cbbfa8')

J = {name: Vector(at) for name, at in {
    'hips': (0, 0.74, 1.42), 'spine': (0, 0.30, 1.46), 'chest': (0, -0.18, 1.50),
    'neck': (0, -0.66, 1.60), 'head': (0, -1.02, 1.90), 'nose': (0, -1.60, 1.84),
    'jaw': (0, -1.12, 1.80), 'chin': (0, -1.52, 1.72),
    'tail': (0, 1.08, 1.42), 'tail_tip': (0, 1.26, 1.24),
}.items()}
for _leg, _x in (('fl', 1), ('fr', -1)):
    J[f'top.{_leg}'] = Vector((0.34 * _x, -0.48, 1.34))
    J[f'mid.{_leg}'] = Vector((0.40 * _x, -0.29, 0.77))
    J[f'low.{_leg}'] = Vector((0.40 * _x, -0.52, 0.20))
    J[f'toe.{_leg}'] = Vector((0.40 * _x, -0.82, 0.05))
for _leg, _x in (('hl', 1), ('hr', -1)):
    J[f'top.{_leg}'] = Vector((0.34 * _x, 0.74, 1.22))
    J[f'mid.{_leg}'] = Vector((0.40 * _x, 0.50, 0.70))
    J[f'low.{_leg}'] = Vector((0.39 * _x, 0.80, 0.19))
    J[f'toe.{_leg}'] = Vector((0.40 * _x, 0.42, 0.04))

X, Z = Vector((1, 0, 0)), Vector((0, 0, 1))


def along_y(bands):
    """`lp.blend_weights`, from the tail forward instead of from the ground up."""
    weights = lp.blend_weights(bands)
    return lambda co: weights(Vector((0, 0, -co.y)))


# (y, centre z, half-width, half-height) from the rump to the breast
BODY = [
    (1.14, 1.27, 0.27, 0.27),
    (0.96, 1.28, 0.52, 0.51),
    (0.62, 1.27, 0.57, 0.59),
    (0.20, 1.23, 0.54, 0.56),
    (-0.24, 1.30, 0.61, 0.63),
    (-0.60, 1.38, 0.52, 0.55),
    (-0.80, 1.45, 0.31, 0.35),
]


def body():
    rings = [((0, y, z), rx, rz) for y, z, rx, rz in BODY]
    torso = lp.jitter(lp.loft(rings, sides=11, u=X, v=Z), 0.022, 51)
    spine = along_y([(-0.62, 'hips'), (-0.32, 'spine'), (-0.14, 'spine'), (0.18, 'chest')])
    return [
        lp.Part('torso', torso, COAT, spine),
        # the hump over the shoulders: what says bear from across the field
        lp.Part('hump', lp.jitter(lp.blob((0, -0.30, 1.70), (0.37, 0.46, 0.23), subdiv=2), 0.016, 53),
                COAT, 'chest'),
        # the man's russet, as a blaze down the breast
        lp.Part('blaze', blaze(), TUNIC, 'chest'),
        lp.Part('tail', lp.blob((0, 1.16, 1.36), (0.11, 0.13, 0.11), subdiv=1), COAT, 'tail'),
    ]


def blaze():
    """A shield of russet lying on the breast: broad at the top, running to a point."""
    rings = [((0, y, z), rx, ry) for z, y, rx, ry in [
        (0.90, -0.70, 0.030, 0.030),
        (1.10, -0.80, 0.150, 0.065),
        (1.33, -0.855, 0.270, 0.075),
        (1.50, -0.850, 0.300, 0.070),
        (1.60, -0.800, 0.160, 0.045),
    ]]
    return lp.jitter(lp.loft(rings, sides=9), 0.014, 57)


HC = Vector((0, -1.12, 1.97))   # the skull's centre


def head():
    ruff = along_y([(0.60, 'chest'), (0.80, 'neck'), (0.96, 'neck'), (1.10, 'head')])
    parts = [
        lp.Part('neck', lp.jitter(lp.limb((0, -0.58, 1.50), (0, -1.07, 1.93), [0.43, 0.34, 0.24], sides=9),
                                  0.018, 59), COAT, ruff),
        lp.Part('skull', lp.blob(HC, (0.235, 0.245, 0.215), subdiv=2), COAT, 'head'),
        lp.Part('muzzle', lp.limb((0, -1.28, 1.93), (0, -1.60, 1.87), [0.140, 0.112, 0.094], sides=8),
                SKIN, 'head'),
        lp.Part('nose', lp.blob((0, -1.62, 1.90), (0.062, 0.046, 0.048), subdiv=1), HAIR, 'head'),
        lp.Part('jaw', lp.limb((0, -1.20, 1.82), (0, -1.52, 1.77), [0.095, 0.068, 0.050], sides=7),
                SKIN, 'jaw'),
        # the dark of the mouth, seen when it opens
        lp.Part('tongue', lp.box((0, -1.37, 1.825), (0.10, 0.28, 0.02)), TUNIC, 'jaw'),
    ]
    for sgn in (1, -1):
        parts += [
            lp.Part(f'eye{sgn}', lp.blob(HC + Vector((0.098 * sgn, -0.212, 0.050)), (0.026, 0.018, 0.022),
                                         subdiv=1), EYE, 'head'),
            lp.Part(f'brow{sgn}', lp.box(HC + Vector((0.105 * sgn, -0.205, 0.098)), (0.12, 0.07, 0.045),
                                         rotation=Euler((0, -0.22 * sgn, 0.34 * sgn)).to_matrix()),
                    HAIR, 'head'),
            # round ears, wide apart
            lp.Part(f'ear{sgn}', lp.blob(HC + Vector((0.185 * sgn, 0.030, 0.228)), (0.092, 0.052, 0.105),
                                         subdiv=1), COAT, 'head'),
            lp.Part(f'inner{sgn}', lp.blob(HC + Vector((0.185 * sgn, -0.012, 0.228)), (0.050, 0.020, 0.060),
                                           subdiv=1), HAIR, 'head'),
        ]
        for k, drop in enumerate((0.0, 0.02)):
            x = (0.050 + 0.022 * k) * sgn
            parts.append(lp.Part(f'fang{sgn}.{k}', lp.cone((x, -1.50 + 0.07 * k, 1.84 - drop),
                                                           (x, -1.51 + 0.07 * k, 1.79 - drop), 0.016, sides=4),
                                 CLAW, 'head'))
    return parts


def paw(leg, wide, heel, toes):
    """A broad flat paw on the ground under the wrist or ankle, with four claws."""
    at = J[f'low.{leg}']
    sections = [  # (y, centre z, half-width, half-height) from heel to toes
        (at.y + heel, 0.085, wide * 0.70, 0.085),
        (at.y, 0.130, wide * 0.92, 0.130),
        (at.y - toes * 0.62, 0.085, wide, 0.085),
        (at.y - toes, 0.050, wide * 0.84, 0.050),
    ]
    rings = [((at.x, y, z), rx, rz) for y, z, rx, rz in sections]
    parts = [lp.Part(f'paw.{leg}', lp.loft(rings, sides=8, u=X, v=Z), COAT, f'paw.{leg}')]
    for k in range(4):
        x = at.x + (k - 1.5) * wide * 0.44
        y = at.y - toes + 0.015
        parts.append(lp.Part(f'claw.{leg}.{k}', lp.cone((x, y, 0.065), (x, y - 0.095, 0.022), 0.024, sides=4),
                             CLAW, f'paw.{leg}'))
    return parts


def legs():
    parts = []
    for leg in rig.LEGS:
        fore = leg in rig.FORE
        top, mid, low = J[f'top.{leg}'], J[f'mid.{leg}'], J[f'low.{leg}']
        parent = 'chest' if fore else 'hips'
        side = 1 if leg.endswith('l') else -1
        mass = (0.27, 0.34, 0.34) if fore else (0.28, 0.41, 0.37)
        parts.append(lp.Part(f'mass.{leg}',
                             lp.jitter(lp.blob(top + Vector((-0.02 * side, 0, -0.07)), mass, subdiv=2), 0.014, 61),
                             COAT, lp.blend_weights([(top.z - 0.38, f'upper.{leg}'), (top.z + 0.05, parent)])))
        upper = [0.270, 0.250, 0.205] if fore else [0.305, 0.265, 0.195]
        lower = [0.210, 0.200, 0.178] if fore else [0.200, 0.180, 0.162]
        parts.append(lp.Part(f'upper.{leg}', lp.limb(top + (mid - top) * 0.12, mid, upper, sides=8), COAT,
                             f'upper.{leg}'))
        parts.append(lp.Part(f'joint.{leg}', lp.blob(mid, (upper[-1],) * 3, subdiv=1), COAT, f'lower.{leg}'))
        parts.append(lp.Part(f'lower.{leg}', lp.limb(mid, low + Vector((0, 0, -0.04)), lower, sides=8), COAT,
                             f'lower.{leg}'))
        parts += paw(leg, 0.202 if fore else 0.192, 0.13 if fore else 0.12, 0.28 if fore else 0.36)
    return parts


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models' / 'beorn-bear.glb'
    blend = Path(args[args.index('--blend') + 1]) if '--blend' in args else (
        ROOT / 'assets' / 'characters' / 'beorn' / 'beorn-bear.blend')
    out.parent.mkdir(parents=True, exist_ok=True)

    arm = base.build_armature('beorn-bear', J, rig.BONES)
    mesh = lp.finish('beorn-bear', body() + head() + legs())
    base.bind(mesh, arm)
    zs = [v.co.z for v in mesh.data.vertices]
    height = max(zs) - min(zs)   # as the site measures it
    made = base.make_clips(arm, rig.clips(height), J)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'beorn-bear: {height:.2f} m, {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    if blend:
        blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out}' + (f' and {blend}' if blend else ''))


if __name__ == '__main__':
    main()
