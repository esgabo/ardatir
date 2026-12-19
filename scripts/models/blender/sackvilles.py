"""Lobelia and Otho Sackville-Baggins: built, rigged on the hobbit's skeleton, animated and exported.

    blender --background --python scripts/models/blender/sackvilles.py -- --who lobelia|otho [--out <glb>] [--blend <path>]

writes `out/models/<id>.glb`; `npm run model:pack` compresses it into assets/ (docs/MODELS.md). The
script is the models' source.

From The Hobbit, chapter 19 (our own design, after no film or drawing): Bilbo's cousins, who had
been measuring his rooms to move in and were not pleased to see him alive. The book says no more
than that of how they look, so these are ours: Lobelia in a long plum gown with a cream shawl, a
hat with one upright feather and a capacious bag on her arm that she never puts down; Otho in a
long mustard-brown coat, a measuring rule held level before him.

Clips: `idle`, `walk`, `talk`, and for Lobelia `hide`, which is her stoop over a table (#308).
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hobbit_rig as rig  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
WHO = ARGS[ARGS.index('--who') + 1] if '--who' in ARGS else 'lobelia'
assert WHO in ('lobelia', 'otho'), WHO

import bilbo  # noqa: E402  (resets the scene: before any material of ours)

HEIGHT = 1.05
J = rig.joints_for(HEIGHT)
bilbo.J = J

SKIN = bilbo.SKIN
SHOE = lp.material('breeches', '#7a5a3a')
CREAM = lp.material('shawl', '#e6dcc0')
PLUM = lp.material('gown', '#7b3f68')
PLUM_DARK = lp.material('gown_dark', '#57294a')
BAG = lp.material('handbag', '#2f4a3a')
CLASP = lp.material('clasp', '#c99a3c', roughness=0.35, metallic=0.7)
COAT = lp.material('ochre_coat', '#9a6a2c')
COAT_DARK = lp.material('ochre_dark', '#6d4a1f')
RED = lp.material('red_waistcoat', '#8c3a2e')
RULE = lp.material('rule', '#f0d98a')
TICK = lp.material('rule_tick', '#4a3520')

# her hair is a young woman's brown, drawn up (she is in her twenties here); his is thinner and darker than Bilbo's
bilbo.HAIR = lp.material(f'hair_{WHO}', '#7a4620' if WHO == 'lobelia' else '#3f2c1e')

BAG_AT = J['elbow.R'].lerp(J['wrist.R'], 0.75)     # where the handle goes over her arm
BAG_JOINTS = dict(J, prop=BAG_AT, prop_tip=BAG_AT + Vector((0, 0, -0.1)))
BAG_BONES = dict(rig.BONES, prop=('prop', 'prop_tip', 'forearm.R'))

WAIST = lp.blend_weights([(0.52, 'hips'), (0.6, 'spine'), (0.66, 'spine'), (0.73, 'chest')])


def arms(sleeve, cuff):
    parts = []
    for s in ('L', 'R'):
        sh, el, wr = J[f'shoulder.{s}'], J[f'elbow.{s}'], J[f'wrist.{s}']
        parts.append(lp.Part(f'shoulder.{s}', lp.blob(sh + Vector((0, 0.004, -0.004)), (0.038, 0.042, 0.036), subdiv=2),
                             sleeve, lp.blend_weights([(0.72, f'upper_arm.{s}'), (0.78, 'chest')])))
        parts.append(lp.Part(f'upper_arm.{s}', lp.limb(sh, el, [0.042, 0.04, 0.035]), sleeve, f'upper_arm.{s}'))
        parts.append(lp.Part(f'elbow.{s}', lp.blob(el, (0.035, 0.035, 0.035), subdiv=1), sleeve, f'forearm.{s}'))
        parts.append(lp.Part(f'forearm.{s}', lp.limb(el, wr, [0.035, 0.033, 0.036]), sleeve, f'forearm.{s}'))
        parts.append(lp.Part(f'cuff.{s}', lp.limb(wr - (wr - el).normalized() * 0.004, wr + (wr - el).normalized() * 0.018,
                                                  [0.032, 0.03]), cuff, f'forearm.{s}'))
        parts += bilbo.hand(s)
    return parts


def legs(cloth):
    parts = []
    for s in ('L', 'R'):
        hip, knee, ankle = J[f'hip.{s}'], J[f'knee.{s}'], J[f'ankle.{s}']
        parts.append(lp.Part(f'thigh.{s}', lp.limb(hip + Vector((0, 0, 0.02)), knee, [0.052, 0.05, 0.044]), cloth, f'thigh.{s}'))
        parts.append(lp.Part(f'shin.{s}', lp.limb(knee, ankle + Vector((0, 0, -0.01)), [0.04, 0.043, 0.033]), SKIN, f'shin.{s}'))
        parts += bilbo.foot(s)
    return parts


def neck():
    return lp.Part('neck', lp.limb((0, 0.006, 0.77), (0, 0.0, 0.87), [0.038, 0.037, 0.04], sides=8),
                   SKIN, lp.blend_weights([(0.8, 'neck'), (0.86, 'head')]))


# --- Lobelia ----------------------------------------------------------------------------------

def lobelia_parts():
    parts = legs(PLUM_DARK)
    # the skirt hangs from the hips alone, so a stride moves her feet under it and a stoop tips
    # only what is above it
    parts.append(lp.Part('skirt', lp.loft([((0, 0.008, 0.1), 0.215, 0.19), ((0, 0.004, 0.24), 0.19, 0.166),
                                           ((0, 0.0, 0.42), 0.147, 0.128), ((0, -0.006, 0.55), 0.112, 0.102)],
                                          sides=14, cap_start=False), PLUM, 'hips'))
    parts.append(lp.Part('hem', lp.loft([((0, 0.008, 0.098), 0.222, 0.197), ((0, 0.007, 0.135), 0.214, 0.19)],
                                        sides=14, cap_start=False, cap_end=False), PLUM_DARK, 'hips'))
    parts.append(lp.Part('bodice', lp.loft([((0, -0.008, 0.53), 0.116, 0.104), ((0, -0.014, 0.62), 0.108, 0.098),
                                            ((0, -0.004, 0.71), 0.122, 0.094), ((0, 0.004, 0.775), 0.104, 0.074),
                                            ((0, 0.006, 0.80), 0.056, 0.048)], sides=12), PLUM, WAIST))
    parts.append(lp.Part('sash', lp.loft([((0, -0.008, 0.525), 0.121, 0.11), ((0, -0.009, 0.565), 0.117, 0.107)],
                                         sides=12), PLUM_DARK, WAIST))
    parts.append(lp.Part('shawl', lp.loft([((0, 0.01, 0.67), 0.19, 0.128), ((0, 0.01, 0.74), 0.152, 0.11),
                                           ((0, 0.008, 0.815), 0.052, 0.048)], sides=10, cap_start=False), CREAM,
                         lp.blend_weights([(0.78, 'chest'), (0.82, 'neck')])))
    parts.append(lp.Part('brooch', lp.blob((0, -0.106, 0.725), (0.018, 0.01, 0.018), subdiv=1), CLASP, 'chest'))
    parts += arms(PLUM, CREAM)
    parts.append(neck())
    parts += bilbo.head()
    # her hair in a knot behind, a hat tipped forward and its one feather bolt upright
    parts.append(lp.Part('bun', lp.blob((0, 0.085, 0.92), (0.045, 0.04, 0.042), subdiv=1), bilbo.HAIR, 'head'))
    parts.append(lp.Part('brim', lp.loft([((0, -0.006, 0.992), 0.128, 0.128), ((0, -0.006, 1.004), 0.122, 0.122)],
                                         sides=12), PLUM_DARK, 'head'))
    parts.append(lp.Part('crown', lp.loft([((0, 0.0, 1.0), 0.068, 0.068), ((0, 0.004, 1.06), 0.056, 0.056)],
                                          sides=10), PLUM_DARK, 'head'))
    parts.append(lp.Part('band', lp.loft([((0, 0.0, 1.006), 0.072, 0.072), ((0, 0.001, 1.024), 0.068, 0.068)],
                                         sides=10), CREAM, 'head'))
    parts.append(lp.Part('feather', lp.cone(Vector((0.055, 0.02, 1.01)), Vector((0.09, 0.05, 1.17)), 0.022, sides=4),
                         CREAM, 'head'))
    # the bag, hung from her right forearm on a bone of its own, so that it hangs whatever the arm does
    on = BAG_AT
    parts.append(lp.Part('bag_body', lp.loft([((on.x, on.y, on.z - 0.23), 0.07, 0.09),
                                              ((on.x, on.y, on.z - 0.17), 0.085, 0.115),
                                              ((on.x, on.y, on.z - 0.09), 0.048, 0.095)], sides=8), BAG, 'prop'))
    parts.append(lp.Part('bag_frame', lp.box((on.x, on.y, on.z - 0.085), (0.05, 0.2, 0.022)), CLASP, 'prop'))
    for dy in (-0.05, 0.05):
        parts.append(lp.Part('bag_handle', lp.limb((on.x, on.y + dy, on.z - 0.085), (on.x, on.y + dy * 0.25, on.z + 0.02),
                                                   [0.011, 0.011], sides=5), BAG, 'prop'))
    return parts


def lobelia_clips(table):
    def with_bag(fn, level=True, out=10):
        """Her forearm held level with the bag hanging from it."""
        def pose_fn(p, j):
            pose = fn(p, j)
            if level:
                rig._arm(pose, 'R', 6, 80, out=out, twist=6)
            rig.hold(pose, j, 'prop', bones=BAG_BONES)
            return pose
        return pose_fn

    def talk(p, j):
        """Scolding: the free hand up, pointing, shaking."""
        s = math.sin(2 * math.pi * p)
        s2 = math.sin(4 * math.pi * p)
        pose = rig.pose_idle(p, j)
        pose['spine'], pose['chest'] = (4, 0, 0), (3, 0, 4 * s)
        pose['head'] = (6 + 3 * s2, 0, 5 * s)
        rig._arm(pose, 'L', 58 + 8 * s2, 46 - 14 * s2, out=10, twist=-6, wrist=-4)
        return pose

    def stoop(p, j):
        """Bent over a table, the free hand in among what lies on it."""
        s = math.sin(2 * math.pi * p)
        pose = rig.pose_idle(p, j)
        pose['spine'], pose['chest'] = (26, 0, 0), (16 + s, 0, -6)
        pose['neck'], pose['head'] = (-8, 0, 0), (-4, 0, 4 * s)
        rig.reach(pose, j, 'upper_arm.L', 'forearm.L', (0.08 + 0.02 * s, -0.38, 0.53), (1, 0.2, -0.2))
        rig.hold(pose, j, 'hand.L', (70, 0, 0))
        return pose

    return {'idle': (table['idle'][0], with_bag(rig.pose_idle)), 'walk': (table['walk'][0], with_bag(rig.pose_walk, out=12)),
            'talk': (1.6, with_bag(talk)), 'hide': (2.0, with_bag(stoop, out=16))}


# --- Otho -------------------------------------------------------------------------------------

RULE_AT = Vector((0, -0.215, 0.645))      # where the rule is held, before his middle
RULE_LENGTH = 0.56


def otho_parts():
    parts = legs(SHOE)
    parts.append(lp.Part('seat', lp.loft(bilbo.body_rings(0.415, 0.525, grow=-0.004, levels=4), sides=12), SHOE,
                         lp.blend_weights([(0.5, 'hips'), (0.56, 'spine')])))
    parts.append(lp.Part('torso', lp.loft(bilbo.body_rings(0.5, 0.795, grow=0.004, levels=7), sides=12), RED, bilbo.TORSO_WEIGHTS))
    parts.append(lp.Part('buttons', lp.blob((0, -0.138, 0.6), (0.012, 0.008, 0.012), subdiv=1), CLASP, bilbo.TORSO_WEIGHTS))
    parts.append(lp.Part('coat', bilbo.coat_shell(), COAT, lp.blend_weights([(0.5, 'hips'), (0.58, 'spine'), (0.66, 'spine'), (0.73, 'chest')])))
    # his coat is long: a second skirt to the knee, open at the front
    parts.append(lp.Part('coat_skirt', lp.solidify(lp.loft([((0, 0.012, 0.3), 0.17, 0.148), ((0, 0.004, 0.52), 0.134, 0.126)],
                                                            sides=12, arc=(0.6, 2 * math.pi - 0.6)), 0.008), COAT, 'hips'))
    parts.append(lp.Part('coat_collar', bilbo.collar(), COAT_DARK, lp.blend_weights([(0.79, 'chest'), (0.83, 'neck')])))
    parts += arms(COAT, CREAM)
    parts.append(neck())
    parts += bilbo.head()
    # the rule: a long pale lath with its marks, its own length level before him
    part = lambda name, c, size, mat: lp.Part(name, lp.box(c, size), mat, 'chest')
    parts.append(part('rule', RULE_AT, (RULE_LENGTH, 0.022, 0.05), RULE))
    for k in range(9):
        x = -RULE_LENGTH / 2 + 0.035 + k * (RULE_LENGTH - 0.07) / 8
        parts.append(part(f'tick{k}', RULE_AT + Vector((x, -0.012, 0.012 if k % 2 else 0.004)),
                          (0.01, 0.006, 0.026 if k % 2 else 0.042), TICK))
    return parts


def otho_clips(table):
    def holding(fn, lift=0.0):
        def pose_fn(p, j):
            pose = fn(p, j)
            pose.pop('chest', None)
            pose['spine'] = (-1, 0, 0)
            for side, sgn in (('L', 1), ('R', -1)):
                rig.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}',
                          RULE_AT + Vector((sgn * 0.19, 0.045, -0.03 + lift)), (sgn, 0.3, -0.5))
            return pose
        return pose_fn

    def talk(p, j):
        s = math.sin(2 * math.pi * p)
        pose = holding(rig.pose_idle)(p, j)
        pose['head'] = (4 * math.sin(4 * math.pi * p), 0, 14 * s)
        pose['hips'] = (0, 0, 4 * s)
        return pose

    return {'idle': (table['idle'][0], holding(rig.pose_idle)), 'walk': (table['walk'][0], holding(rig.pose_walk)),
            'talk': (2.0, talk)}


def main():
    name = f'{WHO}-sackville-baggins'
    out = Path(ARGS[ARGS.index('--out') + 1]) if '--out' in ARGS else ROOT / 'out' / 'models' / f'{name}.glb'
    out.parent.mkdir(parents=True, exist_ok=True)
    joints = BAG_JOINTS if WHO == 'lobelia' else J
    arm = rig.build_armature(name, joints, BAG_BONES if WHO == 'lobelia' else None)
    mesh = lp.finish(name, lobelia_parts() if WHO == 'lobelia' else otho_parts())
    rig.bind(mesh, arm)
    table = (lobelia_clips if WHO == 'lobelia' else otho_clips)(rig.clips(HEIGHT, joints))
    made = rig.make_clips(arm, table, joints)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: ' + ', '.join(f'{n} ({f} frames)' for n, f in made))
    blend = Path(ARGS[ARGS.index('--blend') + 1]) if '--blend' in ARGS else None
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
        print(f'wrote {blend}')
    rig.export_glb(out, [arm, mesh])
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
