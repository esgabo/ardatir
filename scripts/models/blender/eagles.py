"""The Lord of the Eagles (#265): built, rigged, animated and exported.

    blender --background --python scripts/models/blender/eagles.py -- [--out <glb>] [--blend <file>]

Writes `assets/characters/lord-of-the-eagles/lord-of-the-eagles.blend` and the raw export
`out/models/lord-of-the-eagles.glb`; `npm run model:pack` then compresses it into assets/
(docs/MODELS.md). The rig and its clips are `eagle_rig.py`.

From The Hobbit, chapter 6 (and 17): the great eagles of the Misty Mountains are far bigger and
fiercer than the eagles of other lands, proud and not kindly, and their Lord, whom Gandalf had once
healed of an arrow wound, is the greatest of them; he and his eagles pluck the company out of the
burning trees (Bilbo clinging to Dori's legs) and carry them off. Everything else is our own, and
chosen:

- **Brown and gold.** A dark brown body and wings; a golden head, hackle and shoulders, so that the
  head and the gold of a folded wing read at the default framing from a long way off (ART.md,
  "Silhouette first"); a pale tawny breast; a yellow beak with a darker hooked tip; yellow legs and
  black talons. No film or series eagle was looked at.
- **Perched and enormous.** He stands as the site measures him, wings folded, as tall as the site
  makes the character (`scale: 2.4`): some two and a third metres from the ground to the top of the
  head, the tail hanging behind him. Spread, his wings take two and a half of those heights tip to
  tip.
- **A back to ride.** The planner's brief for the scene (#242) puts a rider on his back, so the back
  is a platform: level, nearly a metre across, between the wing roots, at `SADDLE` of his height
  above his own origin while he flies (the rig lifts the body `FLY_RISE`, and the wingbeat moves it
  only a few centimetres). A staging gives a rider `y` = the eagle's own `y` + `SADDLE` × his height
  in tile units − the rider's seated hip height (docs/MODELS.md, "Riders").

Low-poly and flat-shaded, and one finish throughout (every feather is a colour, none a finish), so he
is one draw call.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import eagle_rig as rig  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]

# How high his back is while he flies, as a fraction of his height at rest: what a rider sits on.
# The site's tests measure the packed model against it (tests/eagles.test.ts).
SADDLE = 0.71

lp.reset_scene()  # before any material: a reset would delete them

PLUME = lp.material('plume', '#503420')        # the body: dark brown
PLUME2 = lp.material('plume2', '#704a2b')      # the leg feathers, a shade lighter
GOLD = lp.material('gold', '#c0893a')          # head, hackle, shoulders
BUFF = lp.material('buff', '#cc9f5c')          # the breast
COVERT = lp.material('covert', '#6e4827')      # the wing's coverts
FLIGHT = lp.material('flight', '#3d2b1c')      # flight feathers
FLIGHT2 = lp.material('flight2', '#4f3822')
TAIL = lp.material('tail', '#8a6234')
TAIL2 = lp.material('tail2', '#6f4c28')
BEAK = lp.material('beak', '#dcad3a')
HORN = lp.material('horn', '#6b5636')
EYE = lp.material('eye', '#f1b21c')
PUPIL = lp.material('pupil', '#1b130c')
BROW = lp.material('brow', '#3a2616')
LEG = lp.material('leg', '#cf9f38')
TALON = lp.material('talon', '#2a221c')

J = {n: Vector(p) for n, p in {
    'hips': (0, 0.40, 1.10), 'spine': (0, 0.14, 1.40), 'chest': (0, -0.10, 1.66),
    'neck': (0, -0.24, 1.88), 'head': (0, -0.34, 2.10), 'head_top': (0, -0.40, 2.52),
    'jaw': (0, -0.52, 2.19), 'chin': (0, -0.86, 2.10),
    'tail': (0, 0.52, 1.02), 'tail_tip': (0, 1.20, 0.22),
}.items()}
for _name, (_x, _y, _z) in {
    'shoulder': (0.34, 0.02, 1.80), 'elbow': (0.46, 0.58, 1.46), 'wrist': (0.50, -0.20, 1.52),
    'tip': (0.40, 1.30, 0.62),
    'hip': (0.22, 0.22, 1.08), 'heel': (0.24, 0.34, 0.38), 'ankle': (0.25, -0.06, 0.12),
    'toe': (0.25, -0.34, 0.03),
}.items():
    J[f'{_name}.L'] = Vector((_x, _y, _z))
    J[f'{_name}.R'] = Vector((-_x, _y, _z))
J['tail_tip'].z = 0.22

# A perched eagle's legs are short and thick under his feathers: the whole body above the legs and
# the tail is drawn a little lower than the numbers below say, so the legs are not stilts.
DZ = -0.14
BELOW = ('heel', 'ankle', 'toe', 'tail_tip')
for _name in J:
    if not _name.startswith(BELOW):
        J[_name].z += DZ

X = Vector((1, 0, 0))


# --- building blocks -------------------------------------------------------------------------------

def prism(origin, d, n, c, outline, thick=0.012, offset=0.0):
    """A flat plate: the convex `outline` of (s, w) points in the plane of d and c, `thick` either
    side of `offset` along n."""
    bm = bmesh.new()

    def at(s, w, t):
        return origin + d * s + c * w + n * t

    top = [bm.verts.new(at(s, w, offset + thick)) for s, w in outline]
    bottom = [bm.verts.new(at(s, w, offset - thick)) for s, w in outline]
    k = len(outline)
    bm.faces.new(top)
    bm.faces.new(list(reversed(bottom)))
    for i in range(k):
        bm.faces.new((top[i], top[(i + 1) % k], bottom[(i + 1) % k], bottom[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def feather_outline(root_s, root_w, length, width, angle):
    """A feather as a plate's outline: it starts at (root_s, root_w), runs `length` along a direction
    `angle` degrees from straight along the bone towards the trailing edge, and tapers to a point
    after a blunt shoulder."""
    a = math.radians(angle)
    e = (math.cos(a), -math.sin(a))     # along the feather, in (s, w)
    f = (math.sin(a), math.cos(a))      # across it

    def pt(along, across):
        return (root_s + e[0] * along + f[0] * across, root_w + e[1] * along + f[1] * across)

    h = width / 2
    return [pt(0, h), pt(0.78 * length, 0.8 * h), pt(length, 0), pt(0.78 * length, -0.8 * h), pt(0, -h)]


def wing_parts(side):
    """One wing's plates: for each of its three bones a patch of coverts and the flight feathers that
    trail behind it, all laid out flat in the plane the wing folds into (rig.wing_frame)."""
    tag = 'L' if side > 0 else 'R'
    parts = []

    def frame(bone):
        return rig.wing_frame(J, f'{bone}.{tag}', side)

    def length(bone):
        head, tail, _ = rig.BONES[f'{bone}.{tag}']
        return (J[tail] - J[head]).length

    def plate(name, bone, outline, mat, offset, thick=0.012):
        o, d, n, c = frame(bone)
        parts.append(lp.Part(f'{name}.{tag}', prism(o, d, n, c, outline, thick, offset), mat, f'{bone}.{tag}'))

    def feathers(name, bone, mats, count, s0, step, w_root, lengths, widths, angles, offset0, lift):
        for k in range(count):
            plate(f'{name}{k}', bone, feather_outline(s0 + step * k, w_root, lengths[k], widths, angles[k]),
                  mats[k % len(mats)], offset0 + lift * k)

    la, lf, lh = length('arm'), length('fore'), length('hand')
    # the upper arm: a gold patch of shoulder coverts, and the short tertials behind it
    plate('arm-covert', 'arm', [(-0.04, 0.20), (la * 0.5, 0.22), (la * 1.06, 0.18), (la * 1.06, -0.10), (la * 0.5, -0.10), (-0.04, -0.10)],
          GOLD, 0.030, 0.026)
    feathers('arm-f', 'arm', (FLIGHT, FLIGHT2), 5, 0.06, 0.13, -0.10, [0.44, 0.48, 0.50, 0.48, 0.44], 0.15,
             [90, 92, 94, 96, 98], 0.0, 0.0)
    # the forearm: coverts, and the secondaries, the longest of the wing's broad rear edge
    plate('fore-covert', 'fore', [(-0.04, 0.20), (lf * 0.5, 0.19), (lf * 1.06, 0.15), (lf * 1.06, -0.12), (lf * 0.5, -0.12), (-0.04, -0.12)],
          COVERT, 0.052, 0.024)
    feathers('fore-f', 'fore', (FLIGHT2, FLIGHT), 6, 0.07, 0.13, -0.10, [0.62, 0.66, 0.68, 0.66, 0.62, 0.56], 0.145,
             [90, 92, 94, 96, 98, 100], 0.004, 0.0)
    # the hand: coverts, and seven primaries fanned out like fingers: rooted along the hand, the
    # outermost at its tip, their tips on a trailing edge that slopes back to the wing's arm
    plate('hand-covert', 'hand', [(0, 0.19), (lh * 0.30, 0.16), (lh * 0.50, 0.06), (lh * 0.48, -0.22), (lh * 0.2, -0.26), (0, -0.20)],
          COVERT, 0.074, 0.024)
    for k in range(7):
        root = (0.30 + 0.115 * k, -0.08)
        tip = (0.88 + 0.123 * k, -0.64 + 0.092 * k)
        along = (tip[0] - root[0], tip[1] - root[1])
        angle = math.degrees(math.atan2(-along[1], along[0]))
        plate(f'hand-f{k}', 'hand',
              feather_outline(root[0], root[1], math.hypot(*along), 0.115 if k < 4 else 0.105, angle),
              (FLIGHT, FLIGHT2)[k % 2], 0.008 + 0.004 * (6 - k))
    return parts


# --- the body --------------------------------------------------------------------------------------

def body():
    forward, belly = rig._body_axis(J)
    back = -belly
    # (centre y, centre z, half-width, half-depth) from the rump to the base of the neck
    rings = [((0, y, z), rx, rv) for y, z, rx, rv in [
        (0.52, 0.98, 0.10, 0.10),
        (0.40, 1.10, 0.30, 0.27),
        (0.22, 1.30, 0.38, 0.34),
        (0.02, 1.52, 0.40, 0.36),
        (-0.14, 1.72, 0.36, 0.32),
        (-0.24, 1.86, 0.24, 0.22),
    ]]
    torso = lp.jitter(lp.loft(rings, sides=10, u=X, v=back), 0.012, 11)
    weights = lp.blend_weights([(1.02, 'hips'), (1.40, 'spine'), (1.66, 'chest'), (1.86, 'neck')])
    parts = [lp.Part('torso', torso, PLUME, weights)]
    # the pale tawny breast, lying on the belly side of the chest
    parts.append(lp.Part('breast', lp.jitter(lp.blob((0, -0.20, 1.60), (0.27, 0.19, 0.30), subdiv=2,
                                                      rotation=Euler((-math.radians(rig.lean_deg(J) - 90), 0, 0)).to_matrix()),
                                              0.012, 12), BUFF, lp.blend_weights([(1.40, 'spine'), (1.66, 'chest')])))
    # the shoulders: gold, where the wings root
    for sgn in (1, -1):
        parts.append(lp.Part(f'shoulder{sgn}', lp.jitter(lp.blob((0.30 * sgn, 0.02, 1.76), (0.20, 0.26, 0.20), subdiv=1), 0.012, 13 + sgn),
                             GOLD, 'chest'))
    return parts


def head():
    HC = Vector((0, -0.40, 2.28))
    parts = [
        # the neck, with a ruff of golden hackle over it
        lp.Part('neck', lp.jitter(lp.limb((0, -0.20, 1.82), (0, -0.36, 2.14), [0.26, 0.21, 0.17], sides=8), 0.01, 21),
                GOLD, lp.blend_weights([(1.80, 'chest'), (1.92, 'neck'), (2.10, 'head')])),
        lp.Part('skull', lp.jitter(lp.blob(HC, (0.215, 0.25, 0.215), subdiv=2), 0.01, 22), GOLD, 'head'),
        # the beak: a yellow cere and upper mandible, the hooked tip darker horn
        lp.Part('beak', lp.limb((0, -0.58, 2.28), (0, -0.80, 2.235), [0.12, 0.095, 0.062], sides=6), BEAK, 'head'),
        lp.Part('hook', lp.limb((0, -0.80, 2.235), (0, -0.91, 2.065), [0.062, 0.040, 0.012], sides=6), HORN, 'head'),
        lp.Part('jaw', lp.limb((0, -0.55, 2.17), (0, -0.79, 2.125), [0.085, 0.062, 0.034], sides=6), BEAK, 'jaw'),
        lp.Part('gape', lp.box((0, -0.67, 2.19), (0.10, 0.30, 0.025)), PUPIL, 'jaw'),
    ]
    for sgn in (1, -1):
        parts += [
            lp.Part(f'eye{sgn}', lp.blob(HC + Vector((0.155 * sgn, -0.145, 0.045)), (0.05, 0.042, 0.048), subdiv=1), EYE, 'head'),
            lp.Part(f'pupil{sgn}', lp.blob(HC + Vector((0.190 * sgn, -0.165, 0.045)), (0.022, 0.020, 0.024), subdiv=1), PUPIL, 'head'),
            # the heavy brow of a bird of prey, slanting down towards the beak
            lp.Part(f'brow{sgn}', lp.box(HC + Vector((0.15 * sgn, -0.135, 0.115)), (0.14, 0.17, 0.05),
                                         rotation=Euler((0.18, -0.12 * sgn, 0.35 * sgn)).to_matrix()), BROW, 'head'),
        ]
    # the hackle: gold feather points on the nape, lying back over the shoulders
    for k, (x, y, z) in enumerate([(0.0, -0.17, 2.04), (0.11, -0.19, 2.00), (-0.11, -0.19, 2.00),
                                   (0.19, -0.20, 1.94), (-0.19, -0.20, 1.94), (0.0, -0.15, 1.92)]):
        parts.append(lp.Part(f'hackle{k}', lp.cone((x, y, z), (x * 1.15, y + 0.22, z - 0.20), 0.075, sides=4), GOLD,
                             lp.blend_weights([(1.80, 'chest'), (1.95, 'neck'), (2.12, 'head')])))
    return parts


def legs():
    parts = []
    for sgn in (1, -1):
        s = 'L' if sgn > 0 else 'R'
        parts += [
            # the feathered thigh, a big leg-bag of feathers down to the heel
            lp.Part(f'thigh.{s}', lp.jitter(lp.blob((0.25 * sgn, 0.25, 0.68), (0.18, 0.21, 0.30), subdiv=2), 0.012, 31 + sgn),
                    PLUME2, lp.blend_weights([(0.50, f'upper.{s}'), (0.90, 'hips')])),
            lp.Part(f'cuff.{s}', lp.blob((0.245 * sgn, 0.30, 0.45), (0.13, 0.14, 0.10), subdiv=1), PLUME2, f'upper.{s}'),
            lp.Part(f'tarsus.{s}', lp.limb((0.245 * sgn, 0.31, 0.44), (0.25 * sgn, -0.05, 0.14), [0.10, 0.09, 0.092], sides=6),
                    LEG, f'lower.{s}'),
            lp.Part(f'pad.{s}', lp.blob((0.25 * sgn, -0.07, 0.10), (0.115, 0.12, 0.07), subdiv=1), LEG, f'foot.{s}'),
        ]
        # three toes forward, each with a black talon, and one back with the biggest
        ankle = J[f'ankle.{s}']
        for k, angle in enumerate((-26, 0, 26)):
            a = math.radians(angle)
            tip = ankle + Vector((math.sin(a) * 0.30 * sgn * 0.8, -math.cos(a) * 0.30, -0.085))
            parts.append(lp.Part(f'toe{k}.{s}', lp.limb(ankle + Vector((0, 0, -0.01)), tip, [0.055, 0.045, 0.04], sides=5), LEG, f'foot.{s}'))
            parts.append(lp.Part(f'talon{k}.{s}', lp.cone(tip, tip + Vector((math.sin(a) * 0.08 * sgn, -math.cos(a) * 0.11, -0.05)), 0.035, sides=4),
                                 TALON, f'foot.{s}'))
        back = ankle + Vector((0, 0.24, -0.075))
        parts.append(lp.Part(f'hallux.{s}', lp.limb(ankle + Vector((0, 0.02, -0.01)), back, [0.06, 0.048, 0.042], sides=5), LEG, f'foot.{s}'))
        parts.append(lp.Part(f'rear-talon.{s}', lp.cone(back, back + Vector((0, 0.09, -0.07)), 0.04, sides=4), TALON, f'foot.{s}'))
    return parts


def tail():
    """Seven broad feathers fanned from the rump, hanging down behind him."""
    origin = J['tail']
    d = (J['tail_tip'] - origin).normalized()
    n = Vector((0, -d.z, d.y))     # up and back: the dorsal face
    n = (n - d * d.dot(n)).normalized()
    c = d.cross(n)
    parts = []
    for k, angle in enumerate((-30, -20, -10, 0, 10, 20, 30)):
        length = 1.04 - 0.012 * abs(angle) / 10 * 3
        a = math.radians(angle)
        e, f = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        pts = [(0, 0.085), (0.80 * length, 0.07), (length, 0), (0.80 * length, -0.07), (0, -0.085)]
        outline = [(e[0] * s + f[0] * w, e[1] * s + f[1] * w) for s, w in pts]
        parts.append(lp.Part(f'tail{k}', prism(origin, d, n, c, outline, 0.014, 0.012 * (k % 2)),
                             TAIL if k % 2 == 0 else TAIL2, 'tail'))
    return parts


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models' / 'lord-of-the-eagles.glb'
    blend = Path(args[args.index('--blend') + 1]) if '--blend' in args else (
        ROOT / 'assets' / 'characters' / 'lord-of-the-eagles' / 'lord-of-the-eagles.blend')
    out.parent.mkdir(parents=True, exist_ok=True)

    upper = body() + head()
    for p in upper:
        bmesh.ops.translate(p.bm, vec=(0, 0, DZ), verts=p.bm.verts)
    parts = upper + legs() + tail() + wing_parts(1) + wing_parts(-1)
    # stand him on the ground: the lowest talon touches z = 0
    low = min(v.co.z for p in parts for v in p.bm.verts)
    for p in parts:
        bmesh.ops.translate(p.bm, vec=(0, 0, -low), verts=p.bm.verts)
    for name in J:
        J[name].z -= low

    arm = base.build_armature('lord-of-the-eagles', J, rig.BONES)
    mesh = lp.finish('lord-of-the-eagles', parts)
    base.bind(mesh, arm)
    zs = [v.co.z for v in mesh.data.vertices]
    height = max(zs) - min(zs)   # as the site measures it
    made = base.make_clips(arm, rig.clips(height), J)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'lord-of-the-eagles: {height:.2f} m, {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    if blend:
        blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out}' + (f' and {blend}' if blend else ''))


if __name__ == '__main__':
    main()
