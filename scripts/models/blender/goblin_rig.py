"""The goblin rig and its clips (#263), run inside Blender.

The hobbit's sixteen bones on a stooped body, plus a jaw: the head carried low and forward of the
hips, long arms that hang to the knees, short bent legs. Serves the Great Goblin and Bolg, each
with its own joints (`joints_for`), since one is squat and huge-headed and the other tall.

Clips: `idle`, `walk`, `run`, `talk`, `hide`, `fight` (an overhand hacking blow with the right
arm, mouth open), `lie` (slain: flat on their back, head behind) and `sit` (on a flat stone,
which is the kit's, not the model's). The feet and hands are placed, not swung (`hobbit_rig.reach`), and a foot that is down goes back at the pace
the site moves the figure (`GAIT_PACE` in src/scene/modelClips.ts), so it does not skate.

Every place is a fraction of the height the model is built at, which is what the site measures it
by: it stands, at rest, stooped as it is.

Angle conventions are the hobbit rig's (hobbit_rig.py).
"""

import math

from mathutils import Euler, Vector

import hobbit_rig as base
from hobbit_rig import RUN_PACE, WALK_PACE, hold, placed, reach, seat

# Sitting (docs/MODELS.md, "Seats"): the underside of his seated hips and thighs above his soles,
# as a fraction of his height. The site's copy is SIT_HIP.goblin in src/scene/seats.ts
# (tests/seats.test.ts holds them together).
SIT_HIP = 0.17
THIGH_RADIUS = 0.07   # from the hip joint down to that underside

BONES = dict(base.BONES)
BONES['jaw'] = ('jaw', 'chin', 'head')


def joints_for(height, table):
    """`table` (the left side and the middle, in fractions of `height`) as both sides, in metres."""
    j = dict(table)
    for name in [n for n in j if n.endswith('.L')]:
        x, y, z = j[name]
        j[name[:-2] + '.R'] = (-x, y, z)
    return {n: Vector(p) * height for n, p in j.items()}


def _tau(p):
    return 2 * math.pi * p


def _smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


# --- putting hands and feet where they go --------------------------------------------------------

def _foot(pose, j, side, ankle, tip=0.0, out=0.0):
    """Put the ankle at `ankle`, the knee forward, the foot `tip` degrees toes-down, turned `out`."""
    s = 1 if side == 'L' else -1
    reach(pose, j, f'thigh.{side}', f'shin.{side}', Vector(ankle), (0.35 * s, -1, 0.1), BONES)
    hold(pose, j, f'foot.{side}', (tip, 0, s * out), BONES)


def _hand(pose, j, side, wrist, turn=None, elbow=None):
    """Put the wrist at `wrist` and the hand at `turn` from how it hangs at rest."""
    s = 1 if side == 'L' else -1
    reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', Vector(wrist), elbow or (s, 0.5, 0.1), BONES)
    hold(pose, j, f'hand.{side}', turn, BONES)


def _at(pose, j, bone, joint):
    """Where `joint`, carried by `bone`, is as the pose leaves it."""
    head, turn = placed(pose, j, bone, BONES)
    return head + turn @ (j[joint] - j[BONES[bone][0]])


def _stand(pose, j, spread=1.0):
    """Both feet where they rest, `spread` widening the stance."""
    for side, sgn in (('L', 1), ('R', -1)):
        ankle = j[f'ankle.{side}']
        _foot(pose, j, side, (ankle.x * spread, ankle.y, ankle.z), out=8 * sgn * sgn)


def _hang(pose, j, side, h, dx=0.0, dy=0.0, dz=0.0, turn=None):
    """The arm hanging as at rest, moved by (outward, back, up) fractions of the height with the chest."""
    s = 1 if side == 'L' else -1
    moved = _at(pose, j, 'chest', f'shoulder.{side}') - j[f'shoulder.{side}']
    wrist = j[f'wrist.{side}'] + moved + Vector((dx * s, dy, dz)) * h
    _hand(pose, j, side, wrist, turn=turn)


# --- standing -------------------------------------------------------------------------------------

def pose_idle(p, j, h):
    """Stooped and breathing, the head turning this way and that, the jaw working a little."""
    s = math.sin(_tau(p))
    pose = {
        'spine': (1.5 * s, 0, 0), 'chest': (-1.5 * s, 0, 0),
        'neck': (0, 0, 4 * s), 'head': (2 * math.sin(_tau(2 * p)), 0, 9 * s),
        'jaw': (5 * max(0.0, math.sin(_tau(2 * p))) ** 2, 0, 0),
        'hips_loc': (0, 0, -0.003 * h * s),
    }
    _stand(pose, j)
    for side in ('L', 'R'):
        _hang(pose, j, side, h, dy=0.008 * s, turn=(4 * s, 0, 0))
    return pose


def pose_talk(p, j, h):
    """Head thrust out, shouting: one long arm jabbing at whoever it is, the mouth wide on a word."""
    s = math.sin(_tau(p))
    s2 = math.sin(_tau(2 * p) + 0.5)
    pose = {
        'spine': (4 + 2 * s, 0, 3 * s), 'chest': (2, 0, 4 * s),
        'neck': (3 * s2, 0, 0), 'head': (-6 + 4 * s2, 4 * s, 6 * s),
        'jaw': (20 * max(0.0, math.sin(_tau(3 * p))) ** 2, 0, 0),
    }
    _stand(pose, j)
    _hang(pose, j, 'L', h, dx=0.02, dy=0.01 * s)
    neck = _at(pose, j, 'chest', 'neck')
    _hand(pose, j, 'R', neck + Vector((-0.24 - 0.03 * s, -0.24 - 0.02 * s2, -0.11 + 0.03 * s2)) * h,
          turn=(-70 + 14 * s2, 0, 0), elbow=(-1, 0.2, -0.4))
    return pose


def pose_hide(p, j, h):
    """Sunk low on bent legs, the head down between the shoulders, peering up."""
    s = math.sin(_tau(2 * p))
    pose = {
        'hips_loc': (0, 0.03 * h, (-0.11 + 0.002 * s) * h),
        'hips': (14, 0, 0),
        'spine': (14, 0, 0), 'chest': (10 + s, 0, 0),
        'neck': (-8, 0, 0), 'head': (-20, 0, 8 * math.sin(_tau(p))),
    }
    _stand(pose, j, spread=1.25)
    for side, sgn in (('L', 1), ('R', -1)):
        _hand(pose, j, side, Vector((0.24 * sgn, -0.22, 0.12)) * h, turn=(-55, 0, 0))
    return pose


def pose_fight(p, j, h):
    """The right arm heaved up past the head, then hacked down across the front; the mouth open."""
    if p < 0.45:        # heaving it up
        up, chop = _smooth(p / 0.45), 0.0
    elif p < 0.62:      # the blow
        up, chop = 1.0, _smooth((p - 0.45) / 0.17)
    else:               # gathering himself
        up, chop = 1 - _smooth((p - 0.62) / 0.38), 1 - _smooth((p - 0.62) / 0.38)
    pose = {
        'hips_loc': (0, 0.03 * h * up - 0.07 * h * chop, -0.035 * h),
        'hips': (-6 * up + 14 * chop, 0, 10 * up - 14 * chop),
        'spine': (-6 * up + 16 * chop, 0, 8 * up - 12 * chop),
        'chest': (-4 * up + 8 * chop, 0, 6 * up - 12 * chop),
        'neck': (-4 * chop, 0, -4 * up), 'head': (4 * up - 10 * chop, 0, -4 * up + 6 * chop),
        'jaw': (6 + 28 * max(up, chop), 0, 0),
    }
    _foot(pose, j, 'L', j['ankle.L'] + Vector((0.02, -0.09, 0)) * h, out=14)
    _foot(pose, j, 'R', j['ankle.R'] + Vector((-0.02, 0.07, 0)) * h, out=-18)
    neck = _at(pose, j, 'chest', 'neck')
    ready = j['wrist.R'] + Vector((-0.02, -0.07, 0.07)) * h
    raised = neck + Vector((-0.27, 0.02, 0.33)) * h
    struck = neck + Vector((-0.10, -0.31, -0.24)) * h
    wrist = ready.lerp(raised, up).lerp(struck, chop)
    blade = (-130 * up) * (1 - chop) + 35 * chop
    _hand(pose, j, 'R', wrist, turn=(blade, 0, 0), elbow=(-1, 0.4, 0.3 * up - 0.3))
    _hang(pose, j, 'L', h, dx=0.05, dy=-0.08 * up + 0.06 * chop, dz=0.08 * up)
    return pose


# --- on the move ---------------------------------------------------------------------------------

WALK = dict(travel=0.30, duty=0.6, lift=0.06, lean=4, bob=0.012, drop=0.02, arm=0.10, jaw=3)
RUN = dict(travel=0.30, duty=0.35, lift=0.11, lean=16, bob=0.02, drop=0.045, arm=0.16, jaw=14)


def gait_seconds(pace, gait):
    """How long a cycle takes for a foot that is down to go back `pace` heights a second."""
    return gait['travel'] / (pace * gait['duty'])


def _gait(p, j, h, g):
    """Two bandy legs half a cycle apart, a roll from side to side, the long arms swinging low."""
    s = math.sin(_tau(p))
    pose = {
        'hips_loc': (0.015 * h * s, 0, (-g['drop'] + g['bob'] * math.cos(_tau(2 * p))) * h),
        'hips': (g['lean'] * 0.4, 3 * s, 6 * s),
        'spine': (g['lean'] * 0.6, -4 * s, -5 * s), 'chest': (0, -2 * s, -6 * s),
        'neck': (-g['lean'] * 0.4, 0, 2 * s), 'head': (-g['lean'] * 0.4, 0, 3 * s),
        'jaw': (g['jaw'], 0, 0),
    }
    for side, beat in (('L', 0.0), ('R', 0.5)):
        u = (p - beat) % 1.0
        sgn = 1 if side == 'L' else -1
        if u < g['duty']:
            along, up, tip = u / g['duty'] - 0.5, 0.0, 0.0
        else:
            f = (u - g['duty']) / (1 - g['duty'])
            along, up = 0.5 - _smooth(f), g['lift'] * math.sin(math.pi * f)
            tip = 14 * math.sin(_tau(f))
        ankle = j[f'ankle.{side}']
        _foot(pose, j, side, (ankle.x, ankle.y + (-0.02 + g['travel'] * along) * h, ankle.z + up * h),
              tip=tip, out=8 * sgn * sgn)
        # an arm goes forward as the leg of its own side goes back
        swing = math.cos(_tau(p - beat))
        _hang(pose, j, side, h, dx=0.02, dy=-g['arm'] * swing, dz=0.05 * max(0.0, swing),
              turn=(-18 * swing, 0, 0))
    return pose


def pose_walk(p, j, h):
    return _gait(p, j, h, WALK)


def pose_run(p, j, h):
    return _gait(p, j, h, RUN)


# --- on his stone ---------------------------------------------------------------------------------

def pose_sit(p, j, h):
    """Sprawled forward on a flat stone, knees wide, a hand on each, the jaw working."""
    s = math.sin(_tau(p))
    pose = {
        'spine': (2 + s, 0, 0), 'chest': (2, 0, 0),
        'neck': (-4, 0, 6 * s), 'head': (-4 + 2 * math.sin(_tau(2 * p)), 0, 10 * s),
        'jaw': (14 * max(0.0, math.sin(_tau(2 * p))) ** 6, 0, 0),
    }
    seat(pose, j, SIT_HIP * h, THIGH_RADIUS * h, spread=1.7, forward=-0.06 * h, bones=BONES)
    for side, sgn in (('L', 1), ('R', -1)):
        knee = _at(pose, j, f'thigh.{side}', f'knee.{side}')
        _hand(pose, j, side, knee + Vector((0.015 * sgn, 0.025, 0.105)) * h, turn=(-35, 0, -10 * sgn),
              elbow=(sgn, 0.2, 0.1))
    return pose


# --- struck down ----------------------------------------------------------------------------------

def _lean(j, bone):
    """How far forward `bone` leans at rest, in degrees: their stoop."""
    head, tail, _ = BONES[bone]
    along = j[tail] - j[head]
    return math.degrees(math.atan2(-along.y, along.z))


def pose_lie(p, j, h):
    """Struck down: flat on the back, the stoop and the bent knees gone, the arms flung out, the
    head rolled a little to one side and the mouth open. `make_clips` rests it on the ground."""
    pose = {'jaw': (16, 0, 0)}
    for bone, roll in (('spine', 0), ('chest', 0), ('neck', 0), ('head', 14)):
        hold(pose, j, bone, (-_lean(j, bone), 0, roll), BONES)
    leg = (j['knee.L'] - j['hip.L']).length + (j['ankle.L'] - j['knee.L']).length
    # the humped back is what touches: the limbs reach back (+Y) to its depth, or they float
    back = j['hips'].y
    # (outward, up) of each wrist from its shoulder: one arm further flung than the other
    for side, sgn, (out, up) in (('L', 1, (0.15, -0.26)), ('R', -1, (0.23, -0.18))):
        hip = _at(pose, j, 'hips', f'hip.{side}')
        _foot(pose, j, side, hip + Vector((0.04 * sgn * h, 0.09 * h, -0.995 * leg)), tip=12, out=20)
        shoulder = _at(pose, j, 'chest', f'shoulder.{side}')
        wrist = shoulder + Vector((out * sgn * h, 0, up * h))
        wrist.y = back + 0.13 * h
        # the right palm rolled outward, so what it holds (Bolg's scimitar) lies flat beside them
        along = Euler((0, -sgn * math.atan2(out, -up), 0)).to_quaternion()
        roll = Euler((0, 0, math.radians(-90 if side == 'R' else 0))).to_quaternion()
        _hand(pose, j, side, wrist, turn=along @ roll, elbow=(sgn, 0.3, 0.2))
    pose['hips'] = base.ON_BACK
    return pose


def clips(h, sit=False):
    """Clip name -> (seconds, pose function) for a goblin `h` metres tall."""
    table = {
        'idle': (3.0, pose_idle),
        'walk': (gait_seconds(WALK_PACE, WALK), pose_walk),
        'run': (gait_seconds(RUN_PACE, RUN), pose_run),
        'talk': (2.4, pose_talk),
        'hide': (2.4, pose_hide),
        'fight': (1.3, pose_fight),
        'lie': (base.LIE_SECONDS, pose_lie),
    }
    if sit:
        table['sit'] = (3.6, pose_sit)
    return {name: (seconds, lambda p, j, fn=fn: fn(p, j, h)) for name, (seconds, fn) in table.items()}
