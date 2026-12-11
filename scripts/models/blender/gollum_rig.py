"""Gollum's own rig and his clips (#264), run inside Blender.

The hobbit's sixteen bones at his build, since a river-hobbit is what he was, plus a jaw: long
thin arms that reach as far as his legs do, and large flat feet. He faces -Y and stands upright at
rest, 1 m tall, which is what the site measures him by; no clip stands him up.

Clips: `idle` (squatting, peering), `walk` and `run` (on all fours), `talk`, `hide`, `fight`
(both hands for the throat) and `sit` (on a rock or a stone seat); in his boat, `idle` and `walk`
(paddling with his feet). A hand or foot on the ground is placed, not swung (`hobbit_rig.reach`),
and while it is down it goes back at the pace the site moves him (`GAIT_PACE` in
src/scene/modelClips.ts), so it does not skate.

Angle conventions are the hobbit rig's (hobbit_rig.py).
"""

import math

from mathutils import Vector

import hobbit_rig as base
from hobbit_rig import RUN_PACE, WALK_PACE, hold, placed, reach, seat

HEIGHT = 1.0   # to the top of the head at rest

# Sitting (docs/MODELS.md, "Seats"): the underside of his seated hips and thighs above his soles,
# in metres. The site's copy, as a fraction of his height, is SIT_HIP.gollum in
# src/scene/seats.ts (tests/seats.test.ts).
SIT_HIP = 0.2
THIGH_RADIUS = 0.030   # from the hip joint down to that underside


def _tau(p):
    return 2 * math.pi * p


def _smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def joints():
    j = {
        'hips': (0, 0.01, 0.45), 'spine': (0, 0.012, 0.52), 'chest': (0, 0.02, 0.64),
        'neck': (0, 0.012, 0.755), 'head': (0, 0, 0.82), 'head_top': (0, -0.005, HEIGHT),
        'jaw': (0, -0.015, 0.855), 'chin': (0, -0.075, 0.828),
        'shoulder.L': (0.105, 0.012, 0.725), 'elbow.L': (0.138, 0.028, 0.515),
        'wrist.L': (0.152, 0.002, 0.320), 'hand_tip.L': (0.158, -0.014, 0.175),
        'hip.L': (0.056, 0.008, 0.45), 'knee.L': (0.062, -0.012, 0.255), 'ankle.L': (0.064, 0.012, 0.052),
        'toe.L': (0.082, -0.190, 0.014),
    }
    for name in [n for n in j if n.endswith('.L')]:
        x, y, z = j[name]
        j[name[:-2] + '.R'] = (-x, y, z)
    return {n: Vector(p) for n, p in j.items()}


BONES = dict(base.BONES)
BONES['jaw'] = ('jaw', 'chin', 'head')


# --- putting hands and feet where they go --------------------------------------------------------

def _foot(pose, j, side, ankle, tip=0.0, out=0.0, knee=None, bones=BONES):
    """Put the ankle at `ankle`, the foot turned `tip` degrees toes-down and `out` degrees outward."""
    s = 1 if side == 'L' else -1
    reach(pose, j, f'thigh.{side}', f'shin.{side}', Vector(ankle), knee or (0.7 * s, -1, 0.2), bones)
    hold(pose, j, f'foot.{side}', (tip, 0, s * out), bones)


def _hand(pose, j, side, wrist, turn=(-82, 0, 0), elbow=None, bones=BONES):
    """Put the wrist at `wrist` and turn the hand `turn` from hanging: by default flat, fingers on."""
    s = 1 if side == 'L' else -1
    reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', Vector(wrist), elbow or (0.8 * s, 0.6, 0.3), bones)
    hold(pose, j, f'hand.{side}', turn, bones)


def _at(pose, j, bone, joint, bones=BONES):
    """Where `joint`, carried by `bone`, is as the pose leaves it."""
    head, turn = placed(pose, j, bone, bones)
    return head + turn @ (j[joint] - j[bones[bone][0]])


# --- on the ground -------------------------------------------------------------------------------

WRIST_Z = 0.026   # a wrist with the palm flat on the ground
ANKLE_Z = 0.052


def _squat_trunk(p, hips_z, lean, back, head_up):
    """Folded forward over the knees, the head lifted again to look ahead."""
    s = math.sin(_tau(p))
    return {
        'hips_loc': (0, back, hips_z - 0.45),
        'hips': (lean, 0, 0),
        'spine': (16, 0, 0), 'chest': (14 + 1.5 * s, 0, 0),
        'neck': (-head_up * 0.55, 0, 0), 'head': (-head_up * 0.45, 0, 0),
    }


def pose_idle(p, j):
    """Squatting on his heels with his knuckles down between his feet, peering this way and that."""
    s = math.sin(_tau(p))
    pose = _squat_trunk(p, 0.215, 30, 0.07, 58)
    pose['neck'] = (-30, 0, 8 * s)
    pose['head'] = (-24 + 3 * math.sin(_tau(2 * p)), 4 * math.sin(_tau(p) + 1), 16 * s)
    # the swallow that is his name, twice a loop
    pose['jaw'] = (9 * max(0.0, math.sin(_tau(2 * p))) ** 6, 0, 0)
    for side, sgn in (('L', 1), ('R', -1)):
        _foot(pose, j, side, (0.105 * sgn, 0.035, ANKLE_Z), out=18)
        _hand(pose, j, side, (0.062 * sgn, -0.150, WRIST_Z), turn=(-80, 0, 6 * sgn))
    return pose


# --- on all fours --------------------------------------------------------------------------------

LIMBS = ('hl', 'fl', 'hr', 'fr')
# where each rests under him: hands under the shoulders, feet wide of the hips
_REST = {'fl': (0.145, -0.255), 'fr': (-0.145, -0.255), 'hl': (0.135, 0.130), 'hr': (-0.135, 0.130)}
_ELBOW = {'fl': (1, 0.5, 0.35), 'fr': (-1, 0.5, 0.35)}
_KNEE = {'hl': (1, -0.7, 0.35), 'hr': (-1, -0.7, 0.35)}


def _crawl(p, j, pace, seconds, beats, duty, lift, pose):
    """A cycle of `seconds`: each hand or foot down for `duty` of it from its beat, going back at
    `pace` heights a second, then lifted and carried forward."""
    travel = pace * HEIGHT * seconds * duty
    for limb in LIMBS:
        u = (p - beats[limb]) % 1.0
        if u < duty:
            along, up, carried = u / duty - 0.5, 0.0, 0.0
        else:
            s = (u - duty) / (1 - duty)
            along, up = 0.5 - _smooth(s), lift * math.sin(math.pi * s)
            carried = math.sin(math.pi * s)
        x, y = _REST[limb]
        side = 'L' if limb.endswith('l') else 'R'
        sgn = 1 if side == 'L' else -1
        if limb.startswith('f'):
            _hand(pose, j, side, (x, y + travel * along, WRIST_Z + up),
                  turn=(-82 + 16 * carried, 0, 8 * sgn), elbow=_ELBOW[limb])
        else:
            _foot(pose, j, side, (x, y + travel * along, ANKLE_Z + up), tip=2 * carried,
                  out=14, knee=_KNEE[limb])
    return pose


WALK_SECONDS = 0.72
RUN_SECONDS = 0.46
# one limb at a time, hind before fore, as a beast goes
WALK_BEATS = {'hl': 0.0, 'fl': 0.25, 'hr': 0.5, 'fr': 0.75}
# bounding: the hands together, then the feet
RUN_BEATS = {'hl': 0.0, 'hr': 0.08, 'fl': 0.5, 'fr': 0.58}


def pose_walk(p, j):
    """Creeping on hands and feet, belly near the ground, the shoulders rolling, eyes ahead."""
    s = math.sin(_tau(p))
    pose = {
        'hips_loc': (0, 0.10, 0.285 - 0.45 + 0.008 * math.sin(_tau(2 * p))),
        'hips': (62, 4 * s, 5 * s),
        'spine': (14, 0, -5 * s), 'chest': (4, -3 * s, -6 * s),
        'neck': (-44, 0, 3 * s), 'head': (-34, 0, 7 * s),
    }
    return _crawl(p, j, WALK_PACE, WALK_SECONDS, WALK_BEATS, duty=0.6, lift=0.075, pose=pose)


def pose_run(p, j):
    """A scuttling bound: hands thrown out together, the feet gathered up behind them."""
    rock = math.cos(_tau(p) - 0.5)
    pose = {
        'hips_loc': (0, 0.10, 0.285 - 0.45 - 0.028 * math.cos(_tau(2 * p))),
        'hips': (68 - 9 * rock, 0, 0),
        'spine': (10 + 6 * rock, 0, 0), 'chest': (4 + 4 * rock, 0, 0),
        'neck': (-46, 0, 0), 'head': (-32, 0, 0),
        'jaw': (10, 0, 0),
    }
    return _crawl(p, j, RUN_PACE, RUN_SECONDS, RUN_BEATS, duty=0.3, lift=0.10, pose=pose)


# --- talking, hiding, fighting, sitting ----------------------------------------------------------

def pose_talk(p, j):
    """Squatting still, one hand up with its long fingers working, the head tilting as he hisses."""
    s = math.sin(_tau(p))
    s2 = math.sin(_tau(2 * p) + 0.5)
    pose = _squat_trunk(p, 0.225, 24, 0.07, 52)
    pose['neck'] = (-26 + 3 * s2, 0, 5 * s)
    pose['head'] = (-20 + 5 * s2, 12 * s, 9 * s)
    pose['jaw'] = (16 * max(0.0, math.sin(_tau(4 * p))), 0, 0)
    for side, sgn in (('L', 1), ('R', -1)):
        _foot(pose, j, side, (0.105 * sgn, 0.035, ANKLE_Z), out=18)
    _hand(pose, j, 'L', (0.070, -0.150, WRIST_Z), turn=(-80, 0, 6))
    chest = _at(pose, j, 'chest', 'neck')
    _hand(pose, j, 'R', chest + Vector((-0.17 - 0.02 * s, -0.19 - 0.025 * s2, -0.07 + 0.02 * s)),
          turn=(-125 + 18 * s2, 0, -20 * s), elbow=(-1, 0.2, -0.4))
    return pose


def pose_hide(p, j):
    """Pressed flat to the stone, chin almost on it, only the eyes moving."""
    s = math.sin(_tau(2 * p))
    pose = {
        'hips_loc': (0, 0.13, 0.135 - 0.45 + 0.002 * s),
        'hips': (72, 0, 0),
        'spine': (12, 0, 0), 'chest': (4 + s, 0, 0),
        'neck': (-40, 0, 0), 'head': (-44, 0, 14 * math.sin(_tau(p))),
    }
    for side, sgn in (('L', 1), ('R', -1)):
        _foot(pose, j, side, (0.17 * sgn, 0.15, ANKLE_Z), out=40, knee=(sgn, -0.5, 0.15))
        _hand(pose, j, side, (0.095 * sgn, -0.33, WRIST_Z), turn=(-82, 0, 10 * sgn), elbow=(sgn, 0.5, 0.1))
    return pose


def pose_fight(p, j):
    """Reared up on his feet, both long hands flung forward for the throat, wrung, and drawn back."""
    lunge = _smooth(p / 0.3) if p < 0.65 else 1 - _smooth((p - 0.65) / 0.35)
    wring = math.sin(_tau(6 * p)) * (1 if 0.3 < p < 0.65 else 0)
    pose = {
        'hips_loc': (0, 0.06 - 0.12 * lunge, 0.27 - 0.45 + 0.09 * lunge),
        'hips': (26 + 12 * lunge, 0, 0),
        'spine': (14, 0, 0), 'chest': (12 - 8 * lunge, 0, 3 * wring),
        'neck': (-24 - 6 * lunge, 0, 0), 'head': (-24 - 6 * lunge, 0, 0),
        'jaw': (22 * lunge, 0, 0),
    }
    _foot(pose, j, 'L', (0.095, -0.07 - 0.03 * lunge, ANKLE_Z), out=14)
    _foot(pose, j, 'R', (-0.105, 0.12, ANKLE_Z), out=20)
    chest = _at(pose, j, 'chest', 'neck')
    for side, sgn in (('L', 1), ('R', -1)):
        back = chest + Vector((0.15 * sgn, -0.12, -0.12))
        out = chest + Vector(((0.045 + 0.012 * wring) * sgn, -0.38, -0.01))
        _hand(pose, j, side, back.lerp(out, lunge), turn=(-95, 0, -22 * sgn * lunge), elbow=(sgn, 0.1, -0.2))
    return pose


def pose_sit(p, j):
    """Hunched on a seat, knees wide and high, his hands clasped between them, rocking."""
    s = math.sin(_tau(p))
    pose = {
        'spine': (20 + 2 * s, 0, 0), 'chest': (16 + 1.5 * s, 0, 0),
        'neck': (-18, 0, 0), 'head': (-18 + 2 * math.sin(_tau(2 * p)), 0, 12 * math.sin(_tau(p) + 0.7)),
        'jaw': (7 * max(0.0, math.sin(_tau(2 * p))) ** 6, 0, 0),
    }
    seat(pose, j, SIT_HIP, THIGH_RADIUS, spread=2.1, bones=BONES)
    for side, sgn in (('L', 1), ('R', -1)):
        _hand(pose, j, side, (0.035 * sgn, -0.185, SIT_HIP + 0.115), turn=(-50, 0, -28 * sgn),
              elbow=(sgn, 0.4, -0.1))
    return pose


def clips():
    """Clip name -> (seconds, pose function)."""
    return {
        'idle': (3.6, pose_idle),
        'walk': (WALK_SECONDS, pose_walk),
        'run': (RUN_SECONDS, pose_run),
        'talk': (2.4, pose_talk),
        'hide': (2.4, pose_hide),
        'fight': (1.4, pose_fight),
        'sit': (3.2, pose_sit),
    }


# --- in his boat ---------------------------------------------------------------------------------
#
# The boat is the root: the hips hang from it, so he rocks with it. Its keel is on the ground
# (z = 0) and he stands in it at rest, so that the model is exactly as tall as he is out of it
# (the site scales every model of a character to the character's height).

BOAT_BONES = dict(BONES)
BOAT_BONES['boat'] = ('keel', 'keel_up', None)
BOAT_BONES['hips'] = ('hips', 'spine', 'boat')
# Blender wants a parent made before its children
BOAT_BONES = {n: BOAT_BONES[n] for n in ['boat', *BONES]}

THWART = 0.115          # the top of the board he sits on


def boat_joints():
    j = joints()
    j['keel'] = Vector((0, 0, 0.0))
    j['keel_up'] = Vector((0, 0, 0.1))
    return j


def _afloat(p, j, roll):
    """Sat on the thwart, bent forward, his hands on the sides of the boat."""
    pose = {
        'boat': (0, roll, 0),
        'hips_loc': (0, 0.06, THWART + THIGH_RADIUS - 0.45),
        'hips': (10, 0, 0),
        'spine': (14, 0, 0), 'chest': (12, 0, 0),
    }
    return pose


def _gunwales(pose, j, give=0.0):
    for side, sgn in (('L', 1), ('R', -1)):
        _hand(pose, j, side, (0.168 * sgn, -0.045 + give * sgn, 0.185), turn=(-30, 28 * sgn, 0),
              elbow=(sgn, 0.7, 0.1), bones=BOAT_BONES)


def _dangle(pose, j, side, y, z, tip):
    sgn = 1 if side == 'L' else -1
    _foot(pose, j, side, (0.285 * sgn, y, z), tip=tip, out=16, knee=(0.5 * sgn, -0.4, 1), bones=BOAT_BONES)


def pose_boat_idle(p, j):
    """Drifting: his feet trailing in the water, the boat rocking, his eyes going over the lake."""
    s = math.sin(_tau(p))
    pose = _afloat(p, j, 1.6 * s)
    pose['chest'] = (12 + 1.5 * math.sin(_tau(2 * p)), 0, 0)
    pose['neck'] = (-16, 0, 9 * s)
    pose['head'] = (-14, 3 * math.sin(_tau(p) + 1), 17 * s)
    pose['jaw'] = (8 * max(0.0, math.sin(_tau(2 * p))) ** 6, 0, 0)
    for side, sgn in (('L', 1), ('R', -1)):
        _dangle(pose, j, side, -0.12 + 0.012 * math.sin(_tau(p) + sgn), 0.108 + 0.008 * s * sgn, 15)
    _gunwales(pose, j)
    return pose


def pose_boat_walk(p, j):
    """Paddling: each broad foot in turn drawn back through the water and lifted forward over it."""
    s = math.sin(_tau(p))
    pose = _afloat(p, j, 3.0 * s)
    pose['chest'] = (13 + 2 * math.sin(_tau(2 * p)), 0, 4 * s)
    pose['neck'] = (-17, 0, -3 * s)
    pose['head'] = (-14, 0, -4 * s)
    for side, phase in (('L', 0.0), ('R', 0.5)):
        u = (p + phase) % 1.0
        if u < 0.55:                       # the stroke: drawn back, toes down into the water
            f = u / 0.55
            dip = math.sin(math.pi * f)
            y, z, tip = -0.19 + 0.22 * f, 0.132 - 0.012 * dip, 8 + 15 * dip
        else:                              # the way back, lifted flat and clear of it
            f = (u - 0.55) / 0.45
            carried = math.sin(math.pi * f)
            y, z, tip = 0.03 - 0.22 * _smooth(f), 0.132 + 0.055 * carried, 12 - 12 * carried
        _dangle(pose, j, side, y, z, tip)
    _gunwales(pose, j, give=0.014 * s)
    return pose


def boat_clips():
    return {
        'idle': (3.6, pose_boat_idle),
        'walk': (1.3, pose_boat_walk),
    }
