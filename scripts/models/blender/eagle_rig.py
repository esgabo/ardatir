"""The eagle rig and its clips (#265), run inside Blender.

A great bird gives its own joints (`joint_names`); the bones and the poses are worked from them, so
the Lord of the Eagles, Gwaihir or any other eagle of any proportions moves on the same rig. It
faces -Y and stands on z = 0, in metres, as every model does (docs/MODELS.md).

Thirteen bones on the body (hips as the root, spine, chest, neck, head, a jaw for the beak, a
tail), three on each wing (the arm, the forearm and the hand with its primaries: a wing folded
against the flank is a Z, so two segments cannot be both folded and spread to a bird's span) and
three on each leg (thigh, shin, foot).

Rest is **perched**, wings folded: that is how the site measures the height. The clips:

  idle   perched, breathing, the head swivelling
  walk   a bird's walk: each foot lifted and set down in turn, the head thrust forward on each step
  fly    a wingbeat loop, the body level, the neck out, the legs drawn up behind; the back is the
         platform a rider sits on (`SADDLE_RISE`, eagles.py)
  fight  the body thrown back, the feet struck up and forward with the talons spread, the wings
         out for balance, the beak open
  talk   idle, but the beak working and a wing shrugged

A foot on the ground is placed, not swung (`hobbit_rig.reach`), and goes back under the body at
exactly the pace the site moves the figure (`GAIT_PACE` in src/scene/modelClips.ts), so it does not
skate. The wings are turned by `orient`: a bone's direction and the way its flat plate faces, so
that a wing folded with its dorsal face outward is spread with it facing up.

Angle conventions are the hobbit rig's (hobbit_rig.py).
"""

import math

from mathutils import Matrix, Quaternion, Vector

import hobbit_rig as base
from hobbit_rig import WALK_PACE, hold, placed, reach

SIDES = ((1, 'L'), (-1, 'R'))   # (sign of x, tag)

# bone: (head joint, tail joint, parent). The root is `hips`, as on the other rigs, since it is the
# one bone whose place the clips key.
BONES = {
    'hips': ('hips', 'spine', None),
    'spine': ('spine', 'chest', 'hips'),
    'chest': ('chest', 'neck', 'spine'),
    'neck': ('neck', 'head', 'chest'),
    'head': ('head', 'head_top', 'neck'),
    'jaw': ('jaw', 'chin', 'head'),
    'tail': ('tail', 'tail_tip', 'hips'),
}
for _, _s in SIDES:
    BONES.update({
        f'arm.{_s}': (f'shoulder.{_s}', f'elbow.{_s}', 'chest'),
        f'fore.{_s}': (f'elbow.{_s}', f'wrist.{_s}', f'arm.{_s}'),
        f'hand.{_s}': (f'wrist.{_s}', f'tip.{_s}', f'fore.{_s}'),
        f'upper.{_s}': (f'hip.{_s}', f'heel.{_s}', 'hips'),
        f'lower.{_s}': (f'heel.{_s}', f'ankle.{_s}', f'upper.{_s}'),
        f'foot.{_s}': (f'ankle.{_s}', f'toe.{_s}', f'lower.{_s}'),
    })

WING = ('arm', 'fore', 'hand')


def joint_names():
    """Every joint a bird has to give."""
    return sorted({joint for head, tail, _ in BONES.values() for joint in (head, tail)})


def _tau(p):
    return 2 * math.pi * p


def _smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def _on(pose, j, bone, rest_point):
    """Where a point fixed to `bone` (given where it is at rest) is as the pose leaves it."""
    head, turn = placed(pose, j, bone, BONES)
    return head + turn @ (Vector(rest_point) - j[BONES[bone][0]])


def _body_axis(j):
    """(forward, belly) unit vectors of the perched body at rest: tail to head, and across it to
    the belly. Tipping the body forward by `lean_deg(j)` about the hips makes it level."""
    forward = (j['neck'] - j['hips']).normalized()
    belly = Vector((0, -forward.z, forward.y))   # forward turned a quarter towards the ground
    return forward, belly.normalized()


def lean_deg(j):
    """How far the perched body is tipped up from level, in degrees."""
    forward, _ = _body_axis(j)
    return math.degrees(math.atan2(forward.z, -forward.y))


# --- wings -----------------------------------------------------------------------------------------

# A wing plate is flat and the same on both faces, so which way round it lies against the flank is
# ours to choose: the leading edge up or down. A folded wing's upper arm points down and back, and
# its feathers should hang down the flank, so the arm is turned over (leading edge up).
FLIP = {'arm': True, 'fore': False, 'hand': False}


def wing_frame(j, bone, side):
    """(origin, d, n, c) of a wing bone at rest: its head, the way it points, the way its flat plate
    faces (towards or away from the flank, as `FLIP` says) and the way its leading edge lies when
    the wing is spread (the frame turned about to be consistent on both sides)."""
    head, tail, _ = BONES[bone]
    d = (j[tail] - j[head]).normalized()
    n = Vector((side, 0, 0))
    n = (n - d * d.dot(n)).normalized()
    if FLIP[bone.split('.')[0]]:
        n = -n
    return j[head], d, n, side * d.cross(n)


def _frame(d, n, c):
    return Matrix(((d.x, n.x, c.x), (d.y, n.y, c.y), (d.z, n.z, c.z)))


def orient(pose, j, bone, side, direction, up=(0, 0, 1), amount=1.0):
    """Turn a wing bone so that it points along `direction` with its dorsal face towards `up` (as
    near as the direction allows), `amount` of the way from folded: 0 leaves it as at rest."""
    _, d0, n0, c0 = wing_frame(j, bone, side)
    d1 = Vector(direction).normalized()
    n1 = Vector(up) - d1 * d1.dot(Vector(up))
    n1 = n1.normalized()
    c1 = side * d1.cross(n1)
    turn = (_frame(d1, n1, c1) @ _frame(d0, n0, c0).transposed()).to_quaternion()
    hold(pose, j, bone, Quaternion().slerp(turn, amount), BONES)


def _dir(side, sweep, lift):
    """A direction out along the wing: `sweep` degrees back from straight out, `lift` degrees up."""
    s, l = math.radians(sweep), math.radians(lift)
    return Vector((side * math.cos(s) * math.cos(l), math.sin(s) * math.cos(l), math.sin(l)))


def spread(pose, j, side, arm, fore, hand, amount=1.0, bank=0.0):
    """Open the wing on `side` into flight. Each of `arm`, `fore` and `hand` is (sweep, lift) in
    degrees (see `_dir`); `bank` rolls the plates about their own bones, positive raising the leading
    edge. Arm first: each bone is turned in the armature's space, whatever its parent does."""
    for bone, (sweep, lift) in zip(WING, (arm, fore, hand)):
        d = _dir(side, sweep, lift)
        up = Vector((0, 0, 1))
        if bank:
            # the leading edge is -Y at the root and swings round with the sweep
            lead = Vector((0, -1, 0))
            up = (up * math.cos(math.radians(bank)) + lead * math.sin(math.radians(bank))).normalized()
        orient(pose, j, f'{bone}.{"L" if side > 0 else "R"}', side, d, up, amount)


# --- legs ------------------------------------------------------------------------------------------

def _foot(pose, j, side, ankle, tip=0.0, out=0.0):
    """Put the ankle (the toes' base) at `ankle`, the heel behind, the foot `tip` degrees toes-down
    from flat and turned `out` degrees."""
    s = 'L' if side > 0 else 'R'
    reach(pose, j, f'upper.{s}', f'lower.{s}', Vector(ankle), (0.15 * side, 1, 0.1), BONES)
    hold(pose, j, f'foot.{s}', (tip, 0, side * out), BONES)


def _stand(pose, j, spread_out=1.0):
    """Both feet where they rest."""
    for sgn, tag in SIDES:
        ankle = j[f'ankle.{tag}']
        _foot(pose, j, sgn, (ankle.x * spread_out, ankle.y, ankle.z))


# --- perched ---------------------------------------------------------------------------------------

def pose_idle(p, j):
    """Perched and breathing, the head swivelling to look, a feather of the tail shifting."""
    s = math.sin(_tau(p))
    look = math.sin(_tau(p)) * (0.55 + 0.45 * math.sin(_tau(2 * p) + 1))
    pose = {
        'hips_loc': (0, 0, -0.004 * j['head_top'].z * (1 - math.cos(_tau(2 * p)))),
        'chest': (1.2 * s, 0, 0),
        'neck': (2 * math.sin(_tau(2 * p)), 0, 22 * look),
        'head': (3 * math.sin(_tau(2 * p) + 1), 3 * look, 30 * look),
        'jaw': (0, 0, 0),
        'tail': (3 * s, 0, 4 * math.sin(_tau(2 * p))),
    }
    for _, tag in SIDES:
        # the folded wing settles a little with the breath
        pose[f'hand.{tag}'] = (0.8 * s, 0, 0)
    _stand(pose, j)
    return pose


def pose_talk(p, j):
    """Perched, the beak working on each word, the head nodding, and a wing shrugged out and in."""
    s = math.sin(_tau(p))
    word = max(0.0, math.sin(_tau(3 * p) + 0.4)) ** 2
    shrug = _smooth(math.sin(_tau(p)) * 1.4) if math.sin(_tau(p)) > 0 else 0.0
    pose = {
        'hips_loc': (0, 0, 0),
        'spine': (2 * s, 0, 0),
        'chest': (-2 + 2 * s, 0, 0),
        'neck': (4 + 3 * math.sin(_tau(3 * p)), 0, 10 * s),
        'head': (-4 + 6 * word, 4 * s, 14 * s),
        'jaw': (4 + 20 * word, 0, 0),
        'tail': (3 * s, 0, 0),
    }
    # one wing opens a hand's breadth from the flank and closes again, the other holds still
    pose['arm.L'] = (0, 0, -8 * shrug)
    pose['fore.L'] = (-4 * shrug, 0, -4 * shrug)
    pose['hand.L'] = (-6 * shrug, 0, -10 * shrug)
    pose['hand.R'] = (0.8 * s, 0, 0)
    _stand(pose, j)
    return pose


# --- on the ground ---------------------------------------------------------------------------------

WALK_TRAVEL = 0.26   # how far back a foot that is down goes, in heights
WALK_DUTY = 0.58


def walk_seconds(pace=WALK_PACE):
    """How long a cycle takes for a foot that is down to go back at `pace` heights a second."""
    return WALK_TRAVEL / (pace * WALK_DUTY)


def pose_walk(height):
    """A bird's walk: each foot set down in turn, the body rolling over it, the head thrust forward
    as a foot comes down and drawn back as it passes."""
    def pose_fn(p, j):
        s = math.sin(_tau(p))
        travel = WALK_TRAVEL * height
        pose = {
            'hips_loc': (0.012 * height * s, 0, (-0.02 + 0.008 * math.cos(_tau(2 * p))) * height),
            'hips': (4, 0, 5 * s),
            'chest': (2, 0, -4 * s),
            'neck': (8 * math.sin(_tau(2 * p) + 0.6) - 2, 0, 3 * s),
            'head': (-6 * math.sin(_tau(2 * p) + 0.6), 0, -3 * s),
            'tail': (4 * math.sin(_tau(2 * p)), 5 * s, 0),
        }
        for side, beat in (('L', 0.0), ('R', 0.5)):
            sgn = 1 if side == 'L' else -1
            u = (p - beat) % 1.0
            if u < WALK_DUTY:
                along, up, tip = u / WALK_DUTY - 0.5, 0.0, 0.0
            else:
                f = (u - WALK_DUTY) / (1 - WALK_DUTY)
                along, up = 0.5 - _smooth(f), 0.075 * height * math.sin(math.pi * f)
                tip = -26 * math.sin(math.pi * f)       # the toes curled up as it is carried
            ankle = j[f'ankle.{side}']
            _foot(pose, j, sgn, (ankle.x, ankle.y + travel * along, ankle.z + up), tip=tip)
        return pose
    return pose_fn


# --- the fight -------------------------------------------------------------------------------------

FIGHT_SECONDS = 1.7


def pose_fight(p, j):
    """The body thrown back and the wings flared for balance; the feet driven up and forward with
    the toes spread, held, and brought down; the beak open all the while."""
    if p < 0.28:
        coil, strike = _smooth(p / 0.28), 0.0
    elif p < 0.48:
        coil, strike = 1.0, _smooth((p - 0.28) / 0.20)
    elif p < 0.62:
        coil, strike = 1.0, 1.0
    else:
        coil = strike = 1 - _smooth((p - 0.62) / 0.38)
    flare = max(coil, strike)
    beat = math.sin(_tau(3 * p)) * flare
    pose = {
        'hips_loc': (0, -0.10 * strike, 0.16 * strike),
        'hips': (-22 * strike, 0, 0),
        'spine': (-4 * strike, 0, 0),
        'chest': (-6 * strike + 6 * coil, 0, 0),
        'neck': (10 * coil + 6 * strike, 0, 0),
        'head': (4 * strike, 0, 5 * math.sin(_tau(2 * p))),
        'jaw': (10 + 30 * flare * (0.8 + 0.2 * math.sin(_tau(4 * p))), 0, 0),
        'tail': (-14 * strike, 0, 0),
    }
    for sgn, _ in SIDES:
        spread(pose, j, sgn, (6, 30 + 8 * beat), (14, 24 + 12 * beat), (26, 8 + 16 * beat), amount=0.62 * flare)
    # the feet: planted while he coils, then thrown up in front of the chest
    chest = _on(pose, j, 'chest', j['chest'])
    for sgn, s in SIDES:
        rest = j[f'ankle.{s}']
        struck = chest + Vector((0.22 * sgn, -0.60, -0.15))
        target = rest.lerp(struck, strike)
        # the toes open as the foot goes out and snap shut as it comes in
        _foot(pose, j, sgn, target, tip=-40 * strike, out=8 * strike)
    return pose


# --- flight ----------------------------------------------------------------------------------------

FLY_SECONDS = 1.2
FLY_RISE = 0.165     # how far the body is lifted off the ground in the air, in heights of the bird


def pose_fly(p, j):
    """The body level, the neck out ahead, the legs drawn up under the tail; the wings beat, each
    segment a little behind the one before it."""
    k = j['head_top'].z
    ph = _tau(p)
    stroke = math.sin(ph)                       # +1 at the top, -1 at the bottom
    pose = {
        'hips_loc': (0, 0, FLY_RISE * k - 0.012 * k * stroke),
        'hips': (lean_deg(j), 0, 0),
        'spine': (0, 0, 0), 'chest': (-2 * stroke, 0, 0),
        # the neck and head come back up from the body's line: he looks where he is going
        'neck': (-lean_deg(j) * 0.34 + 4 * stroke, 0, 0),
        'head': (-lean_deg(j) * 0.34 - 2, 0, 0),
        'jaw': (0, 0, 0),
        'tail': (-3 + 5 * stroke, 0, 0),
    }
    for side, _ in SIDES:
        a = 6 + 29 * math.sin(ph)
        f = 5 + 33 * math.sin(ph - 0.45)
        # the hand trails and flexes: bent up in the downstroke's last part, swept back on the up
        h = 2 + 42 * math.sin(ph - 1.05)
        sweep_hand = 14 + 10 * (1 - math.sin(ph - 0.5)) / 2
        spread(pose, j, side, (-6, a), (4, f), (sweep_hand, h), bank=-6 * math.cos(ph))
    # the legs drawn up behind, the feet one under each side of the tail
    forward, belly = _body_axis(j)
    for sgn, s in SIDES:
        rest = j['hips'] - forward * 0.30 * k + belly * 0.18 * k + Vector((0.11 * sgn * k, 0, 0))
        _foot(pose, j, sgn, _on(pose, j, 'hips', rest), tip=34)
    return pose


def clips(height):
    """Clip name -> (seconds, pose function), for a bird `height` m tall as it stands perched."""
    return {
        'idle': (3.6, pose_idle),
        'walk': (walk_seconds(), pose_walk(height)),
        'fly': (FLY_SECONDS, pose_fly),
        'fight': (FIGHT_SECONDS, pose_fight),
        'talk': (2.4, pose_talk),
    }
