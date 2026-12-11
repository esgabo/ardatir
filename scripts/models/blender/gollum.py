"""Gollum, alone and in his boat: built, rigged, animated and exported (#264).

    blender --background --python scripts/models/blender/gollum.py -- [--boat] [--out out/models/gollum.glb]

Writes the source `assets/characters/gollum/gollum.blend` and the raw export (default
`out/models/gollum.glb`); `npm run model:pack` then compresses it into assets/ (docs/MODELS.md).
`--boat` writes `gollum-boat.glb` instead: him sitting in his little boat (its source is the
script).

From The Hobbit, chapter 5: a small slimy creature, dark as darkness but for two big round pale
eyes in a thin face; long fingers; large feet, which he dangles over the side of his little boat
to paddle it; six teeth; pockets, where he keeps fish-bones and other nasty things.

Our own choices: the exact skin, a cold grey-olive, lighter than the book's words would have it so
that he can be told from black water at night; eyes that give a faint light of their own; the rag of a tunic, one shoulder gone, to
carry the pocket (the book gives him no clothes); lank strings of hair, small pointed ears, ribs and a knobbed spine; and
the whole of the boat, a narrow dark plank skiff, pointed at both ends, with one board to sit on.
Nothing from the films or series.

Low-poly and flat-shaded: the detail goes to the eyes, the hands and the feet. All his colours
share one finish, and the eyes are a second, so he costs two draw calls.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import gollum_rig as rig  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]

lp.reset_scene()  # before any material: a reset would delete them

SKIN = lp.material('skin', '#757d6a')           # cold grey-olive
RAG = lp.material('rag', '#4a3b2c')
RAG_DARK = lp.material('rag_dark', '#352a21')
HAIR = lp.material('hair', '#22241f')
PUPIL = lp.material('pupil', '#141610')
MOUTH = lp.material('mouth', '#231a18')
TOOTH = lp.material('tooth', '#c9c3a0')
WOOD = lp.material('wood', '#4d3a2a')
WOOD_IN = lp.material('wood_in', '#362a20')


def _eye_material():
    """Pale, with a faint light of its own: in the dark of the lake they are what is seen first."""
    mat = lp.material('eye_lamp', '#e9efc4', roughness=0.4)
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Emission Color'].default_value = (*lp.srgb('#d6e6a4'), 1.0)
    bsdf.inputs['Emission Strength'].default_value = 1.0
    return mat


EYE = _eye_material()

J = rig.joints()
HC = Vector((0, -0.004, 0.905))   # the skull's centre


def torso():
    sections = [  # (z, centre y, half-width, half-depth)
        (0.425, 0.012, 0.052, 0.036),
        (0.475, 0.014, 0.047, 0.033),
        (0.530, 0.018, 0.043, 0.030),   # the pinched belly
        (0.590, 0.018, 0.058, 0.043),
        (0.665, 0.022, 0.074, 0.050),   # the ribs
        (0.725, 0.022, 0.080, 0.040),
        (0.757, 0.018, 0.034, 0.028),
    ]
    rings = [((0, y, z), rx, ry) for z, y, rx, ry in sections]
    weights = lp.blend_weights([(0.45, 'hips'), (0.52, 'spine'), (0.58, 'spine'), (0.66, 'chest')])
    parts = [lp.Part('torso', lp.loft(rings, sides=10), SKIN, weights)]
    # the knobs of his spine, and two sharp shoulder blades: what is seen of him from above
    for i, (z, y) in enumerate([(0.50, 0.047), (0.55, 0.050), (0.60, 0.058), (0.65, 0.069), (0.70, 0.070)]):
        parts.append(lp.Part(f'spine.{i}', lp.blob((0, y, z), (0.011, 0.012, 0.014), subdiv=1), SKIN, weights))
    for sgn in (1, -1):
        parts.append(lp.Part('blade', lp.blob((0.040 * sgn, 0.056, 0.690), (0.026, 0.014, 0.034), subdiv=1),
                             SKIN, 'chest'))
    return parts


def rags():
    """What is left of a tunic: one shoulder gone, torn at the hem, and a pocket still on it."""
    rnd = lp.seeded(31)
    sides = 12
    bm = bmesh.new()
    rows = []
    #            z, centre y, half-width, half-depth, torn
    for z, cy, rx, ry, torn in [(0.680, 0.022, 0.081, 0.056, 0.0), (0.600, 0.018, 0.059, 0.048, 0.0),
                                (0.530, 0.018, 0.049, 0.037, 0.0), (0.470, 0.014, 0.057, 0.043, 0.0),
                                (0.402, 0.014, 0.072, 0.049, 0.040)]:
        row = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            x = rx * math.sin(a)
            # the neckline slants: up over his right shoulder, torn away below his left arm
            slant = -0.62 * min(0.07, max(-0.07, x)) if z > 0.66 else 0.0
            # torn longer in front; behind it is short, so nothing hangs through what he sits on
            drop = rnd.uniform(0, torn) - max(0.0, -math.cos(a)) * torn * 0.6
            row.append(bm.verts.new((x, cy - ry * math.cos(a), z + slant - drop)))
        rows.append(row)
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    def weights(co):
        if co.z >= 0.455:
            return lp.blend_weights([(0.45, 'hips'), (0.52, 'spine'), (0.58, 'spine'), (0.66, 'chest')])(co)
        down = min(1.0, (0.455 - co.z) / 0.08) * 0.6
        left = min(1.0, max(0.0, 0.5 + co.x / 0.07))
        return {'hips': 1 - down, 'thigh.L': down * left, 'thigh.R': down * (1 - left)}

    # the one strap left, over his right shoulder and clear of his chin
    strap = [((-0.052, -0.022, 0.712), 0.011, 0.006), ((-0.075, 0.020, 0.752), 0.012, 0.006),
             ((-0.056, 0.064, 0.710), 0.011, 0.006)]
    return [
        lp.Part('tunic', lp.solidify(bm, 0.004), RAG, weights),
        lp.Part('strap', lp.loft(strap, sides=5), RAG, 'chest'),
        lp.Part('pocket', lp.box((0.050, -0.040, 0.440), (0.040, 0.014, 0.042), taper=1.15,
                                 rotation=Euler((0, 0, 0.55)).to_matrix()), RAG_DARK, 'hips'),
    ]


def head():
    parts = [
        lp.Part('skull', lp.blob(HC + Vector((0, 0.010, 0.012)), (0.066, 0.074, 0.080), subdiv=2), SKIN, 'head'),
        # a thin face: the cheeks fall straight to a narrow chin
        lp.Part('face', lp.blob(HC + Vector((0, -0.024, -0.030)), (0.040, 0.043, 0.046), subdiv=1), SKIN, 'head'),
        lp.Part('nose', lp.blob(HC + Vector((0, -0.070, -0.026)), (0.011, 0.014, 0.014), subdiv=1), SKIN, 'head'),
        lp.Part('mouth', lp.box(HC + Vector((0, -0.062, -0.050)), (0.044, 0.020, 0.007)), MOUTH, 'head'),
        lp.Part('jaw', lp.blob(HC + Vector((0, -0.030, -0.066)), (0.030, 0.037, 0.017), subdiv=1), SKIN, 'jaw'),
    ]
    # six teeth, three above and three below
    for x in (-0.013, 0.001, 0.014):
        at = HC + Vector((x, -0.070, -0.048))
        parts.append(lp.Part('tooth_up', lp.cone(at, at + Vector((0, -0.002, -0.011)), 0.004, sides=4),
                             TOOTH, 'head'))
        low = HC + Vector((-x, -0.064, -0.058))
        parts.append(lp.Part('tooth_down', lp.cone(low, low + Vector((0, -0.002, 0.010)), 0.004, sides=4),
                             TOOTH, 'jaw'))
    for sgn in (1, -1):
        eye = HC + Vector((0.033 * sgn, -0.058, 0.008))
        parts += [
            lp.Part('eye', lp.blob(eye, (0.028, 0.019, 0.027), subdiv=2), EYE, 'head'),
            lp.Part('pupil', lp.blob(eye + Vector((-0.002 * sgn, -0.0185, -0.002)), (0.0055, 0.003, 0.008),
                                     subdiv=1), PUPIL, 'head'),
            # a heavy lid of a brow, falling outward: the eyes peer from under it
            lp.Part('brow', lp.box(eye + Vector((0.002 * sgn, -0.004, 0.026)), (0.058, 0.034, 0.015),
                                   rotation=Euler((0, 0.10 * sgn, 0.06 * sgn)).to_matrix()), SKIN, 'head'),
            lp.Part('ear', lp.cone(HC + Vector((0.058 * sgn, 0.014, -0.008)),
                                   HC + Vector((0.090 * sgn, 0.032, 0.014)), 0.017, sides=5), SKIN, 'head'),
        ]
    # lank hair, thin on top and hanging in strings at the back and sides
    rnd = lp.seeded(7)
    for i in range(15):
        a = math.radians(-118 + 236 * i / 14 + rnd.uniform(-6, 6))   # 0 is straight behind
        x, y = 0.058 * math.sin(a), 0.010 + 0.066 * math.cos(a)
        root = HC + Vector((x, y, 0.062 + rnd.uniform(-0.006, 0.012)))
        mid = HC + Vector((x * 1.30, 0.010 + (y - 0.010) * 1.32, 0.004 + rnd.uniform(-0.012, 0.012)))
        end = mid + Vector((x * 0.10, (y - 0.010) * 0.10, -0.060 - rnd.uniform(0, 0.050)))
        parts.append(lp.Part(f'hair.{i}', lp.loft([(root, 0.009, 0.006), (mid, 0.007, 0.004),
                                                   (end, 0.0015, 0.0015)], sides=4), HAIR, 'head'))
    for i, (x, y) in enumerate([(-0.016, -0.020), (0.012, 0.008), (-0.004, 0.036)]):
        root = HC + Vector((x, y, 0.090))
        parts.append(lp.Part(f'wisp.{i}', lp.loft([(root, 0.005, 0.004), (root + Vector((x, 0.034, 0.002)), 0.003, 0.003),
                                                   (root + Vector((x * 2, 0.062, -0.028)), 0.001, 0.001)], sides=4),
                             HAIR, 'head'))
    return parts


def arms():
    parts = [lp.Part('neck', lp.limb((0, 0.016, 0.735), (0, 0.004, 0.860), [0.024, 0.022], sides=7), SKIN,
                     lp.blend_weights([(0.755, 'neck'), (0.825, 'head')]))]
    for s, sgn in (('L', 1), ('R', -1)):
        sh, el, wr, tip = J[f'shoulder.{s}'], J[f'elbow.{s}'], J[f'wrist.{s}'], J[f'hand_tip.{s}']
        parts += [
            lp.Part(f'shoulder.{s}', lp.blob(sh + Vector((-0.014 * sgn, 0, -0.008)), (0.030, 0.028, 0.028),
                                             subdiv=1), SKIN, f'upper_arm.{s}'),
            lp.Part(f'upper_arm.{s}', lp.limb(sh, el, [0.023, 0.017, 0.016]), SKIN, f'upper_arm.{s}'),
            lp.Part(f'elbow.{s}', lp.blob(el, (0.021, 0.021, 0.021), subdiv=1), SKIN, f'forearm.{s}'),
            lp.Part(f'forearm.{s}', lp.limb(el, wr, [0.019, 0.020, 0.013]), SKIN, f'forearm.{s}'),
        ]
        d = (tip - wr).normalized()
        palm = wr + d * 0.026
        parts.append(lp.Part(f'palm.{s}', lp.blob(palm, (0.028, 0.015, 0.032), subdiv=1), SKIN, f'hand.{s}'))
        # four long fingers, spread across the hand so that it lies flat where it is put down, and
        # a thumb
        for i, spread in enumerate((-0.036, -0.012, 0.012, 0.036)):
            root = palm + Vector((spread * 0.55, 0, -0.012))
            knuckle = palm + Vector((spread, -0.004, -0.062))
            end = palm + Vector((spread * 1.25, 0.002, -0.122 + abs(spread) * 0.5))
            parts.append(lp.Part(f'finger.{s}.{i}', lp.loft([(root, 0.0085, 0.0085), (knuckle, 0.0090, 0.0090),
                                                             (end, 0.0040, 0.0040)], sides=4),
                                 SKIN, f'hand.{s}'))
        root = palm + Vector((-0.016 * sgn, 0, 0.006))
        parts.append(lp.Part(f'thumb.{s}', lp.limb(root, root + Vector((-0.040 * sgn, 0.0, -0.048)),
                                                   [0.0095, 0.0045], sides=4), SKIN, f'hand.{s}'))
    return parts


def legs():
    parts = []
    for s, sgn in (('L', 1), ('R', -1)):
        hip, knee, ankle = J[f'hip.{s}'], J[f'knee.{s}'], J[f'ankle.{s}']
        parts += [
            lp.Part(f'thigh.{s}', lp.limb(hip, knee, [0.033, 0.027, 0.021]), SKIN, f'thigh.{s}'),
            lp.Part(f'knee.{s}', lp.blob(knee, (0.027, 0.027, 0.027), subdiv=1), SKIN, f'shin.{s}'),
            lp.Part(f'shin.{s}', lp.limb(knee, ankle, [0.024, 0.026, 0.016]), SKIN, f'shin.{s}'),
            lp.Part(f'ankle.{s}', lp.blob(ankle, (0.021, 0.022, 0.022), subdiv=1), SKIN, f'foot.{s}'),
        ]
        # the foot: long, broad and flat, splayed, with webbed toes
        x = ankle.x
        sections = [  # (y, x offset outward, centre z, half-width, half-height)
            (0.045, 0.000, 0.022, 0.018, 0.020),
            (0.000, 0.002, 0.030, 0.028, 0.028),
            (-0.070, 0.010, 0.017, 0.038, 0.016),
            (-0.135, 0.016, 0.012, 0.052, 0.010),
        ]
        rings = [((x + dx * sgn, y, zc), w, h) for y, dx, zc, w, h in sections]
        parts.append(lp.Part(f'foot.{s}', lp.loft(rings, sides=8, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))),
                             SKIN, f'foot.{s}'))
        for i, dx in enumerate((-0.038, -0.014, 0.012, 0.038)):
            root = Vector((x + (0.016 + dx) * sgn, -0.130, 0.012))
            end = root + Vector((dx * 0.5 * sgn, -0.058 - (0.012 if i == 1 else 0), -0.004))
            parts.append(lp.Part(f'toe.{s}.{i}', lp.limb(root, end, [0.013, 0.007], sides=4), SKIN, f'foot.{s}'))
    return parts


# --- his little boat --------------------------------------------------------------------------

#          y,     half-width, keel z, gunwale z      (bow first: he faces -y)
HULL = [(-0.520, 0.004, 0.075, 0.205),
        (-0.400, 0.092, 0.022, 0.162),
        (-0.220, 0.160, 0.002, 0.140),
        (0.000, 0.190, 0.000, 0.134),
        (0.220, 0.168, 0.002, 0.140),
        (0.380, 0.100, 0.020, 0.158),
        (0.470, 0.004, 0.064, 0.188)]


def _hull_section(y, w, keel, top, inset):
    """Five points from one gunwale under the keel to the other, drawn in by `inset`."""
    w = max(0.0, w - inset)
    return [(-w, y, top), (-w * 0.80, y, keel + (top - keel) * 0.28 + inset),
            (0, y, keel + inset),
            (w * 0.80, y, keel + (top - keel) * 0.28 + inset), (w, y, top)]


def _skin(inset):
    bm = bmesh.new()
    rows = [[bm.verts.new(p) for p in _hull_section(*s, inset=inset)] for s in HULL]
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(4):
            bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def boat():
    outer = _skin(0.0)
    inner = _skin(0.016)
    bmesh.ops.reverse_faces(inner, faces=inner.faces)
    parts = [lp.Part('hull', outer, WOOD, 'boat'), lp.Part('lining', inner, WOOD_IN, 'boat')]
    # the gunwales: a rail along each side, closing the two skins
    for side in (0, 4):
        rings = []
        for s in HULL:
            p = Vector(_hull_section(*s, inset=0.0)[side])
            q = Vector(_hull_section(*s, inset=0.016)[side])
            rings.append(((p + q) / 2, 0.015, 0.010))
        parts.append(lp.Part(f'rail.{side}', lp.loft(rings, sides=6, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))),
                             WOOD, 'boat'))
    for name, y in (('stem', -0.515), ('stern', 0.465)):
        s = HULL[0] if y < 0 else HULL[-1]
        parts.append(lp.Part(name, lp.limb((0, y, s[2] - 0.006), (0, y, s[3] + 0.022), [0.012, 0.010], sides=5),
                             WOOD, 'boat'))
    parts.append(lp.Part('thwart', lp.box((0, 0.068, rig.THWART - 0.009), (0.356, 0.090, 0.018)), WOOD, 'boat'))
    return parts


def build_mesh(afloat=False):
    parts = torso() + rags() + head() + arms() + legs() + (boat() if afloat else [])
    return lp.finish('gollum', parts)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    afloat = '--boat' in args
    name = 'gollum-boat' if afloat else 'gollum'
    out = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models' / f'{name}.glb'
    blend = ROOT / 'assets' / 'characters' / 'gollum' / 'gollum.blend'
    out.parent.mkdir(parents=True, exist_ok=True)
    blend.parent.mkdir(parents=True, exist_ok=True)

    j = rig.boat_joints() if afloat else J
    arm = base.build_armature('gollum', j, rig.BOAT_BONES if afloat else rig.BONES)
    mesh = build_mesh(afloat)
    base.bind(mesh, arm)
    made = base.make_clips(arm, rig.boat_clips() if afloat else rig.clips(), j)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    if not afloat:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    elif '--blend' in args:  # a copy to render
        bpy.ops.wm.save_as_mainfile(filepath=args[args.index('--blend') + 1], compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
