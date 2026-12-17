"""The bird rig and its clips (#267), run inside Blender.

The old thrush and Roäc move on the eagle rig's bones (eagle_rig.py: a body with a jaw and a tail,
three bones a wing and three a leg), and fly and talk as an eagle does. What a small bird does its
own way is here: it **hops**, both feet together, and at rest its head moves in quick jerks, held
between (an old bird's more slowly, and it blinks its weight from foot to foot no more than that).

A bird gives its own joints; every distance is a fraction of its height. The clips:

  idle   perched, breathing, the head turned by quick snaps and held
  walk   a hop: both feet leave the ground and land together, and while down they go back under the
         body at the pace the site moves the figure (`GAIT_PACE`)
  fly    the eagle's wingbeat, the body level (eagle_rig.pose_fly)
  talk   the beak working, the head nodding and a wing shrugged (eagle_rig.pose_talk)
"""

import math

import eagle_rig as eagle
from hobbit_rig import WALK_PACE

HOP_TRAVEL = 0.17    # how far back the feet go while they are down, in heights
HOP_DUTY = 0.5       # the part of a hop they are down


def hop_seconds(pace=WALK_PACE):
    """How long a hop takes for feet that are down to go back at `pace` heights a second."""
    return HOP_TRAVEL / (pace * HOP_DUTY)


def pose_hop(height):
    def pose_fn(p, j):
        u = p % 1.0
        if u < HOP_DUTY:
            f = u / HOP_DUTY
            along, up, tip, lift = f - 0.5, 0.0, 0.0, -0.025 * math.sin(math.pi * f)   # a crouch
            air = 0.0
        else:
            f = (u - HOP_DUTY) / (1 - HOP_DUTY)
            air = math.sin(math.pi * f)
            along, up, tip, lift = 0.5 - eagle._smooth(f), 0.14 * air, 12 * air, 0.09 * air
        pose = {
            'hips_loc': (0, 0, lift * height),
            'hips': (6 * air, 0, 0),
            'neck': (-4 * air, 0, 0),
            'head': (4 * math.sin(eagle._tau(p)), 0, 0),
            'jaw': (0, 0, 0),
            'tail': (10 * air - 3, 0, 0),
        }
        for sgn, s in eagle.SIDES:
            ankle = j[f'ankle.{s}']
            eagle._foot(pose, j, sgn, (ankle.x, ankle.y + HOP_TRAVEL * height * along, ankle.z + up * height), tip=tip)
        return pose
    return pose_fn


# where the head looks through an idle: (from, turn in degrees, cock in degrees)
LOOKS = ((0.00, 0, 0), (0.18, 34, 9), (0.40, 34, -4), (0.55, -28, -10), (0.78, -8, 5), (0.92, 0, 0))


def _look(p, quick):
    """The head's turn and cock at `p`: snapped from one look to the next over `quick` of the loop."""
    p %= 1.0
    i = max(k for k, (at, _, _) in enumerate(LOOKS) if at <= p)
    at, turn, cock = LOOKS[i]
    _, was_turn, was_cock = LOOKS[i - 1]
    f = eagle._smooth((p - at) / quick)
    return was_turn + (turn - was_turn) * f, was_cock + (cock - was_cock) * f


def pose_idle(quick):
    def pose_fn(p, j):
        s = math.sin(eagle._tau(p))
        turn, cock = _look(p, quick)
        pose = {
            'hips_loc': (0, 0, -0.008 * j['head_top'].z * (1 - math.cos(eagle._tau(2 * p)))),
            'chest': (1.5 * s, 0, 0),
            'neck': (0, 0, 0.4 * turn),
            'head': (2 * s, cock, 0.6 * turn),
            'jaw': (0, 0, 0),
            'tail': (4 * max(0.0, math.sin(eagle._tau(3 * p))) ** 4, 0, 0),
        }
        for _, tag in eagle.SIDES:
            pose[f'hand.{tag}'] = (0.8 * s, 0, 0)
        eagle._stand(pose, j)
        return pose
    return pose_fn


KNOCK_SECONDS = 0.8   # one knock of the thrush's snail on its stone; it strikes at `KNOCK_AT` of it
KNOCK_AT = 0.5


def pose_knock(height, depth=1.3):
    """The thrush at its snail (ch. 11): the head lifted, then brought down hard on the stone and
    held a beat. `depth` is how far down: at 1.3 the snail just meets the ground, and more lifts it
    again as the head tucks under."""
    def pose_fn(p, j):
        u = p % 1.0
        if u < 0.3:
            k = 0.0                                          # up, looking
        elif u < KNOCK_AT:
            k = ((u - 0.3) / (KNOCK_AT - 0.3)) ** 2          # down, faster at the end
        elif u < 0.62:
            k = 1.0                                          # on the stone
        else:
            k = 1 - eagle._smooth((u - 0.62) / 0.38)         # and up again
        d = k * depth
        pose = {
            'hips_loc': (0, 0, -0.07 * height * d),
            'hips': (30 * d, 0, 0),
            'neck': (34 * d - 10 * (1 - k), 0, 0),
            'head': (30 * d - 8 * (1 - k), 0, 0),
            'jaw': (0, 0, 0),
            'tail': (-20 * d, 0, 0),
        }
        eagle._stand(pose, j)
        return pose
    return pose_fn


def clips(height, idle_seconds, talk_seconds, fly_seconds, quick):
    """Clip name -> (seconds, pose function), for a bird `height` m tall as it stands perched. A
    small bird's clips are quick and an old one's slow: `quick` is how much of the idle loop a turn
    of the head takes."""
    return {
        'idle': (idle_seconds, pose_idle(quick)),
        'walk': (hop_seconds(), pose_hop(height)),
        'fly': (fly_seconds, eagle.pose_fly),
        'talk': (talk_seconds, eagle.pose_talk),
    }
