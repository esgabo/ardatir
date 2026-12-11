"""Beorn in his man's shape (#260): built, rigged, animated and exported.

    blender --background --python scripts/models/blender/beorn_man.py -- [--axe] [--out <glb>] [--blend <file>]

Without `--axe` it writes `assets/characters/beorn/beorn.blend` and the raw export
`out/models/beorn.glb`, his usual model; with it, `out/models/beorn-axe.glb`, the same man leaning
on his axe (its source is this script, and `--blend` saves a copy to render). `npm run model:pack`
then compresses each into assets/ (docs/MODELS.md). `beorn.py` beside this is his house.

From The Hobbit, chapter 7: a very large man with a thick black beard and hair, great bare arms
and legs knotted with muscle, in a tunic of wool down to his knees, leaning on a large axe when
Gandalf and Bilbo come upon him; the tunic is brown. Everything else is our own: his height
(`scale: 2.2` in content, over twice a hobbit's), the russet shade of that brown and the darker
hem and belt, the heavy black brows, bare feet, and the shape of the axe. Nothing from the films or series.

The axe is a carried thing, so it is a variant of the model (#256) and not a part of his usual
one: a staging picks it for the meeting and swaps it away when he has put it down. In the variant
he leans on it standing and talking, shoulders it on the move and swings it two-handed.

Low-poly and flat-shaded, and one finish throughout, so he is one draw call.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402
import tallfolk_rig as rig  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
HEIGHT = 2.30      # to the top of the head
BROAD = 1.34       # how much wider than a tall man of that height his shoulders and hips are
# What he sits on is not the thigh but the back of his tunic, which goes forward with his thighs
# and so lies under them: this far below the hip joint.
SEAT_RADIUS = 0.200

lp.reset_scene()  # before any material: a reset would delete them

SKIN = lp.material('skin', '#c8946c')
TUNIC = lp.material('tunic', '#8a4a30')    # russet wool, to stand off the oak of his own walls
HEM = lp.material('hem', '#5e3322')
BELT = lp.material('belt', '#2f241c')
HAIR = lp.material('hair', '#1d1a1c')      # hair, beard and brows
EYE = lp.material('eye', '#2a1c12')
WOOD = lp.material('wood', '#a9825a')
IRON = lp.material('iron', '#8d949c')

J = rig.joints_for(HEIGHT)
for _name, _at in J.items():
    if _name.endswith(('.L', '.R')):
        _at.x *= BROAD

HIPS_Z = J['hips'].z

# The tunic's cross-sections from the knees up: (z, centre y, half-width, half-depth). The skirt
# stands forward of the legs and close behind them: its back goes under his thighs when he sits.
TUNIC_PROFILE = [
    (0.70, -0.100, 0.350, 0.195),
    (0.95, -0.062, 0.335, 0.205),
    (1.20, 0.000, 0.305, 0.195),
    (1.37, 0.000, 0.285, 0.185),   # the belt
    (1.55, 0.000, 0.335, 0.205),
    (1.74, 0.006, 0.405, 0.230),   # a great barrel of a chest
    (1.87, 0.014, 0.385, 0.195),
    (1.96, 0.020, 0.170, 0.125),
]


def tunic_at(z):
    return lp.profile_at(TUNIC_PROFILE, z)


def tunic_weights(co):
    """Above the hips the torso bends; below, the skirt goes with the thighs, so that the hem
    walks with him and lies along his lap when he sits."""
    z = co.z
    if z >= HIPS_Z - 0.02:
        return lp.blend_weights([(HIPS_Z, 'hips'), (HIPS_Z + 0.20, 'spine'),
                                 (HIPS_Z + 0.32, 'spine'), (HIPS_Z + 0.50, 'chest')])(co)
    a = min(1.0, (HIPS_Z - 0.02 - z) / 0.32)
    left = min(1.0, max(0.0, 0.5 + co.x / 0.18))
    return {'hips': 1 - a, 'thigh.L': a * left, 'thigh.R': a * (1 - left)}


def tunic():
    rings = []
    for i in range(14):
        z = 0.70 + (1.96 - 0.70) * i / 13
        cy, rx, ry = tunic_at(z)
        rings.append(((0, cy, z), rx, ry))
    parts = [lp.Part('tunic', lp.loft(rings, sides=12, cap_start=False), TUNIC, tunic_weights)]
    # its underside, in the darker wool: what shows of it (seated) reads as the inside of the skirt
    (c, rx, ry) = rings[0]
    under = lp.loft([(c, rx, ry), ((c[0], c[1], c[2] + 0.02), rx * 0.5, ry * 0.5)], sides=12, cap_start=False)
    parts.append(lp.Part('under', under, HEM, tunic_weights))
    hem = []
    for z in (0.69, 0.76):
        cy, rx, ry = tunic_at(max(z, 0.70))
        hem.append(((0, cy, z), rx + 0.008, ry + 0.008))
    parts.append(lp.Part('hem', lp.loft(hem, sides=12, cap_start=False, cap_end=False), HEM, tunic_weights))
    cy, rx, ry = tunic_at(1.37)
    belt = [((0, cy, 1.33), rx + 0.016, ry + 0.016), ((0, cy, 1.41), rx + 0.016, ry + 0.016)]
    parts.append(lp.Part('belt', lp.loft(belt, sides=12), BELT,
                         lp.blend_weights([(HIPS_Z, 'hips'), (HIPS_Z + 0.2, 'spine')])))
    parts.append(lp.Part('buckle', lp.box((0, cy - ry - 0.024, 1.37), (0.09, 0.025, 0.07)), IRON,
                         lp.blend_weights([(HIPS_Z, 'hips'), (HIPS_Z + 0.2, 'spine')])))
    return parts


# --- head, hair and beard -------------------------------------------------------------------

HC = Vector((0, 0.006, 2.145))   # the skull's centre


def head():
    parts = [
        lp.Part('neck', lp.limb((0, 0.024, 1.90), (0, 0.012, 2.08), [0.105, 0.095], sides=8), SKIN,
                lp.blend_weights([(J['neck'].z, 'neck'), (J['head'].z, 'head')])),
        # the heavy slope from his neck to his shoulders
        lp.Part('traps', lp.blob((0, 0.030, 1.925), (0.230, 0.110, 0.085), subdiv=2), SKIN, 'chest'),
        lp.Part('skull', lp.blob(HC, (0.105, 0.122, 0.135), subdiv=2), SKIN, 'head'),
        lp.Part('nose', lp.blob(HC + Vector((0, -0.125, -0.012)), (0.028, 0.036, 0.042), subdiv=1,
                                rotation=Euler((0.25, 0, 0)).to_matrix()), SKIN, 'head'),
    ]
    for sgn in (1, -1):
        parts += [
            lp.Part('eye', lp.blob(HC + Vector((0.040 * sgn, -0.113, 0.020)), (0.013, 0.008, 0.011),
                                   subdiv=1), EYE, 'head'),
            # brows that jut: the one thing in the face seen from across the court
            lp.Part('brow', lp.box(HC + Vector((0.046 * sgn, -0.120, 0.052)), (0.072, 0.034, 0.026),
                                   rotation=Euler((0, -0.18 * sgn, 0.14 * sgn)).to_matrix()),
                    HAIR, 'head'),
            lp.Part('ear', lp.blob(HC + Vector((0.103 * sgn, 0.010, 0.002)), (0.018, 0.030, 0.042),
                                   subdiv=1), SKIN, 'head'),
        ]
    return parts


def hair():
    """A thick black mane: a rough cap, then a shaggy mass down to the shoulder blades."""
    cap = lp.jitter(lp.blob(HC + Vector((0, 0.022, 0.022)), (0.135, 0.145, 0.142), subdiv=2), 0.012, 31)
    for v in cap.verts:  # cut away from the face
        if v.co.y < HC.y - 0.070 and v.co.z < HC.z + 0.078:
            v.co.y = HC.y - 0.070
    parts = [lp.Part('hair_cap', cap, HAIR, 'head')]
    sections = [  # (z, centre y, half-width, half-depth) down the back of the head and neck
        (2.22, 0.075, 0.150, 0.100),
        (2.09, 0.110, 0.200, 0.100),
        (1.97, 0.155, 0.225, 0.080),
        (1.86, 0.215, 0.200, 0.052),
        (1.74, 0.228, 0.120, 0.034),
    ]
    rings = [((0, y, z), rx, ry) for z, y, rx, ry in sections]
    parts.append(lp.Part('hair_fall', lp.jitter(lp.loft(rings, sides=9), 0.018, 37), HAIR,
                         lp.blend_weights([(1.80, 'hair_low'), (1.92, 'hair'), (2.02, 'hair'),
                                           (2.14, 'head')])))
    return parts


def beard():
    """Black, broad and thick, down onto the chest, with a heavy moustache over it."""
    rings = [((0, y, z), rx, ry) for z, y, rx, ry in [
        (2.115, -0.062, 0.115, 0.046),
        (2.045, -0.092, 0.170, 0.082),
        (1.945, -0.165, 0.215, 0.084),
        (1.830, -0.232, 0.185, 0.064),
        (1.735, -0.238, 0.095, 0.040),
    ]]
    parts = [lp.Part('beard', lp.jitter(lp.loft(rings, sides=10), 0.014, 41), HAIR,
                     lp.blend_weights([(1.82, 'chest'), (1.96, 'neck'), (2.06, 'head')]))]
    for sgn in (1, -1):
        moustache = lp.blob(HC + Vector((0.052 * sgn, -0.128, -0.056)), (0.062, 0.030, 0.026), subdiv=1,
                            rotation=Euler((0, 0.45 * sgn, 0)).to_matrix())
        parts.append(lp.Part(f'moustache.{sgn}', moustache, HAIR, 'head'))
    return parts


# --- bare arms and legs ---------------------------------------------------------------------

def arms():
    parts = []
    for s in ('L', 'R'):
        sgn = 1 if s == 'L' else -1
        sh, el, wr, tip = J[f'shoulder.{s}'], J[f'elbow.{s}'], J[f'wrist.{s}'], J[f'hand_tip.{s}']
        parts.append(lp.Part(f'shoulder.{s}', lp.blob(sh + Vector((-0.012 * sgn, 0, -0.062)),
                                                      (0.118, 0.128, 0.118), subdiv=2), SKIN,
                             lp.blend_weights([(sh.z - 0.15, f'upper_arm.{s}'), (sh.z + 0.02, 'chest')])))
        # knotted muscle: swollen in the middle of the upper arm and below the elbow
        parts.append(lp.Part(f'upper_arm.{s}', lp.limb(sh + Vector((0, 0, -0.06)), el,
                                                       [0.110, 0.130, 0.118, 0.082]), SKIN, f'upper_arm.{s}'))
        parts.append(lp.Part(f'elbow.{s}', lp.blob(el, (0.082, 0.082, 0.082), subdiv=1), SKIN, f'forearm.{s}'))
        parts.append(lp.Part(f'forearm.{s}', lp.limb(el, wr, [0.084, 0.108, 0.094, 0.062]), SKIN,
                             f'forearm.{s}'))
        c = wr + (tip - wr) * 0.52
        parts.append(lp.Part(f'hand.{s}', lp.blob(c, (0.060, 0.078, 0.096), subdiv=1), SKIN, f'hand.{s}'))
        parts.append(lp.Part(f'thumb.{s}', lp.blob(c + Vector((-0.040 * sgn, -0.040, 0.012)),
                                                   (0.022, 0.025, 0.042), subdiv=1), SKIN, f'hand.{s}'))
    return parts


def legs():
    parts = []
    for s in ('L', 'R'):
        sgn = 1 if s == 'L' else -1
        hip, knee, ankle = J[f'hip.{s}'], J[f'knee.{s}'], J[f'ankle.{s}']
        # tunic-coloured while it is under the skirt, so that where a stride pushes it through, it
        # reads as a fold and not as a hole
        mid = hip.lerp(knee, 0.7)
        parts.append(lp.Part(f'thigh.{s}', lp.limb(hip, mid, [0.100, 0.105, 0.100], sides=8), TUNIC,
                             f'thigh.{s}'))
        parts.append(lp.Part(f'above_knee.{s}', lp.limb(mid, knee, [0.100, 0.088], sides=8), SKIN,
                             f'thigh.{s}'))
        parts.append(lp.Part(f'knee.{s}', lp.blob(knee + Vector((0, -0.006, 0)), (0.094, 0.096, 0.095),
                                                  subdiv=1), SKIN, f'shin.{s}'))
        parts.append(lp.Part(f'shin.{s}', lp.limb(knee, ankle, [0.090, 0.118, 0.092, 0.064], sides=8), SKIN,
                             f'shin.{s}'))
        sections = [  # (y, centre z, half-width, half-height) from heel to toes
            (0.095, 0.058, 0.062, 0.058),
            (0.015, 0.082, 0.078, 0.082),
            (-0.085, 0.058, 0.088, 0.058),
            (-0.185, 0.040, 0.100, 0.040),
            (-0.262, 0.030, 0.082, 0.030),
        ]
        rings = [((ankle.x + 0.020 * sgn * max(0.0, -y) / 0.255, y, z), rw, rh) for y, z, rw, rh in sections]
        parts.append(lp.Part(f'foot.{s}', lp.loft(rings, sides=8, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))),
                             SKIN, f'foot.{s}'))
    return parts


# --- the axe --------------------------------------------------------------------------------
#
# Modelled at rest lying forward from the right hand, so that however long the haft, it never
# changes how tall he stands. Every clip of the variant turns the `axe` bone to where it is held.

def _hand(s):
    return J[f'wrist.{s}'] + (J[f'hand_tip.{s}'] - J[f'wrist.{s}']) * 0.52


GRIP = _hand('R')
HAFT = 1.36        # from the grip to the far side of the head: hands at his waist when it stands

J['axe_grip'] = GRIP
J['axe_foot'] = GRIP + Vector((0, -HAFT, 0))


def axe():
    def at(x, y):
        return (GRIP.x + x, GRIP.y - y, GRIP.z)

    parts = [lp.Part('haft', lp.limb(at(0, -0.07), at(0, HAFT - 0.04), [0.036, 0.030, 0.030, 0.034],
                                     sides=6), WOOD, 'axe')]
    # the head: a broad bearded blade to one side, a short poll to the other
    outline = [(0.07, HAFT - 0.17), (0.07, HAFT - 0.05), (-0.05, HAFT - 0.05), (-0.20, HAFT - 0.025),
               (-0.34, HAFT), (-0.37, HAFT - 0.17), (-0.31, HAFT - 0.33), (-0.17, HAFT - 0.24),
               (-0.05, HAFT - 0.18)]
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x + GRIP.x, GRIP.y - y, GRIP.z - 0.028)) for x, y in outline])
    top = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, 0, 0.056),
                        verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(lp.Part('axe_head', bm, IRON, 'axe'))
    return parts


DOWN = (90, 0, 0)        # the axe's turn: standing on its head
SHOULDERED = (-163, 0, 0)  # back and a little up, the haft lying on the shoulder
RAISED = (-124, 0, 0)    # up and back, before the blow
STRUCK = (35, 0, 0)      # driven forward and down

# Where the standing axe is held: in front of his middle, a little to its own side.
PLANT = Vector((-0.07, -0.43, HAFT))


def _wrist_for(grip, side='R'):
    """Where the wrist goes for the hand, hanging as at rest, to close on `grip`."""
    return Vector(grip) - (_hand(side) - J[f'wrist.{side}'])


def _arm_to(pose, side, wrist, pole, bones):
    base.reach(pose, J, f'upper_arm.{side}', f'forearm.{side}', Vector(wrist), pole, bones)
    base.hold(pose, J, f'hand.{side}', bones=bones)


def leaning(fn, bones, free_hand=False):
    """`fn`, a standing pose, with his weight forward on the axe. `free_hand` leaves the left."""
    def pose_fn(p, j):
        pose = fn(p, j)
        lean = pose.get('spine', (0, 0, 0))
        pose['spine'] = (7 + lean[0] * 0.5, 0, lean[2])
        chest = pose.get('chest', (0, 0, 0))
        pose['chest'] = (4 + chest[0], 0, chest[2])
        head_at = pose.get('head', (0, 0, 0))
        pose['head'] = (head_at[0] - 8, head_at[1], head_at[2])
        _arm_to(pose, 'R', _wrist_for(PLANT), (-1, 0.3, 0.1), bones)
        if not free_hand:
            _arm_to(pose, 'L', _wrist_for(PLANT + Vector((0.065, -0.01, 0.035)), 'L'), (1, 0.3, 0.1), bones)
        base.hold(pose, j, 'axe', DOWN, bones)
        return pose
    return pose_fn


def shouldering(fn, bones):
    """`fn`, a pose on the move, with the axe over his right shoulder."""
    def pose_fn(p, j):
        pose = fn(p, j)
        # held in front of the shoulder, going with the chest as it turns and leans
        at, turn = base.placed(pose, j, 'chest', bones)
        grip = at + turn @ (Vector((-0.36, -0.40, 1.84)) - j['chest'])
        _arm_to(pose, 'R', _wrist_for(grip), (-1, 0.1, -0.6), bones)
        base.hold(pose, j, 'axe', SHOULDERED, bones)
        return pose
    return pose_fn


def felling(fn, bones):
    """A two-handed blow: from over the shoulder, down and forward, and back up."""
    def pose_fn(p, j):
        pose = fn(p, j)
        stroke = max(0.0, math.sin(base._tau(p))) ** 2
        grip = Vector((-0.34, -0.20, 1.86)).lerp(Vector((-0.10, -0.62, 1.34)), stroke)
        _arm_to(pose, 'R', _wrist_for(grip), (-1, 0.2, -0.4), bones)
        _arm_to(pose, 'L', _wrist_for(grip + Vector((0.07, 0, 0.0)), 'L'), (1, 0.2, -0.4), bones)
        base.hold(pose, j, 'axe', (RAISED[0] + (STRUCK[0] - RAISED[0]) * stroke, 0, 0), bones)
        return pose
    return pose_fn


# --- the character --------------------------------------------------------------------------

# no cloak: his two bones are left out, and the poses' words for them fall on nothing
BONES = {name: bone for name, bone in rig.BONES.items() if not name.startswith('cloak')}


def build_mesh(with_axe):
    parts = tunic() + head() + hair() + beard() + arms() + legs()
    if with_axe:
        parts += axe()
    return lp.finish('beorn', parts)


def clip_table(with_axe, bones):
    table = rig.clips(HEIGHT, J)
    if not with_axe:
        return {**table, **rig.rest_clips(SEAT_RADIUS)}
    held = {
        'idle': leaning(rig.pose_idle, bones),
        'talk': leaning(rig.pose_talk, bones, free_hand=True),
        'walk': shouldering(rig.pose_walk, bones),
        'run': shouldering(rig.pose_run, bones),
        'hide': shouldering(rig.pose_hide, bones),
        'fight': felling(rig.pose_fight, bones),
    }
    return {name: (seconds, held[name]) for name, (seconds, _) in table.items()}


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    with_axe = '--axe' in args
    name = 'beorn-axe' if with_axe else 'beorn'
    out = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models' / f'{name}.glb'
    blend = Path(args[args.index('--blend') + 1]) if '--blend' in args else (
        None if with_axe else ROOT / 'assets' / 'characters' / 'beorn' / 'beorn.blend')
    out.parent.mkdir(parents=True, exist_ok=True)

    bones = dict(BONES)
    if with_axe:
        bones['axe'] = ('axe_grip', 'axe_foot', 'hand.R')
    arm = base.build_armature('beorn', J, bones)
    mesh = build_mesh(with_axe)
    base.bind(mesh, arm)
    made = base.make_clips(arm, clip_table(with_axe, bones), J)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    if blend:
        blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out}' + (f' and {blend}' if blend else ''))


if __name__ == '__main__':
    main()
