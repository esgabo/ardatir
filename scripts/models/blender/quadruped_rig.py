"""The quadruped rig (#261): a spine, a head with a jaw, a tail and four legs, with `idle`, `walk`,
`run` and `fight`.

An animal gives its own joints (see `joint_names`); the bones and the poses are worked from them,
so a bear, a wolf or a pony of any proportions moves on the same rig. It faces -Y and stands on
z = 0, in metres, as every model does (docs/MODELS.md).

A paw on the ground is placed, not swung: each leg is bent to put its paw where the ground is
(`hobbit_rig.reach`), and while it is down it goes back under the body at exactly the pace the
site moves the figure (`GAIT_PACE` in src/scene/modelClips.ts), so it does not skate.
"""

import math

from mathutils import Vector

from hobbit_rig import RUN_PACE, WALK_PACE, hold, placed, reach

LEGS = ('fl', 'fr', 'hl', 'hr')   # fore and hind, left (+x) and right
FORE = ('fl', 'fr')
HIND = ('hl', 'hr')

# bone: (head joint, tail joint, parent). The root is `hips`, as on the other rigs, since it is the
# one bone whose place the clips key.
BONES = {
    'hips': ('hips', 'spine', None),
    'spine': ('spine', 'chest', 'hips'),
    'chest': ('chest', 'neck', 'spine'),
    'neck': ('neck', 'head', 'chest'),
    'head': ('head', 'nose', 'neck'),
    'jaw': ('jaw', 'chin', 'head'),
    'tail': ('tail', 'tail_tip', 'hips'),
}
for _leg in LEGS:
    BONES.update({
        f'upper.{_leg}': (f'top.{_leg}', f'mid.{_leg}', 'chest' if _leg in FORE else 'hips'),
        f'lower.{_leg}': (f'mid.{_leg}', f'low.{_leg}', f'upper.{_leg}'),
        f'paw.{_leg}': (f'low.{_leg}', f'toe.{_leg}', f'lower.{_leg}'),
    })


def joint_names():
    """Every joint an animal has to give."""
    return sorted({joint for head, tail, _ in BONES.values() for joint in (head, tail)})


# the elbow of a foreleg juts back, the knee of a hind leg forward
_POLE = {'fl': (0, 1, 0), 'fr': (0, 1, 0), 'hl': (0, -1, 0), 'hr': (0, -1, 0)}


def _tau(p):
    return 2 * math.pi * p


def _smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def _plant(pose, j, leg, ankle, tip=0.0):
    """Put the paw's wrist or ankle at `ankle`, the paw turned `tip` degrees toes-down from flat."""
    reach(pose, j, f'upper.{leg}', f'lower.{leg}', Vector(ankle), _POLE[leg], BONES)
    hold(pose, j, f'paw.{leg}', (tip, 0, 0), BONES)


def _stand(pose, j):
    for leg in LEGS:
        _plant(pose, j, leg, j[f'low.{leg}'])


def pose_idle(p, j):
    """Standing, breathing, the head swung slowly one way and the other."""
    s = math.sin(_tau(p))
    k = j['top.fl'].z
    pose = {
        'hips_loc': (0, 0, -0.006 * k * (1 - math.cos(_tau(2 * p)))),
        'chest': (1.2 * s, 0, 0),
        'neck': (3 * math.sin(_tau(p) + 1) - 3 * math.sin(1), 0, 7 * s),
        'head': (2 * math.sin(_tau(2 * p)), 0, 8 * s),
        'tail': (4 * s, 0, 6 * math.sin(_tau(2 * p))),
    }
    _stand(pose, j)
    return pose


def _gait(p, j, pace, height, seconds, beats, duty, lift, crouch):
    """A cycle of `seconds`: each paw down for `duty` of it from its beat, going back at `pace`
    heights a second, then lifted and carried forward."""
    k = j['top.fl'].z
    travel = pace * height * seconds * duty
    pose = {'hips_loc': (0, 0, -crouch * k)}

    def paws():
        for leg in LEGS:
            u = (p - beats[leg]) % 1.0
            rest = j[f'low.{leg}']
            if u < duty:
                along, up, tip = u / duty - 0.5, 0.0, 0.0
            else:
                s = (u - duty) / (1 - duty)
                along, up = 0.5 - _smooth(s), lift * k * math.sin(math.pi * s)
                tip = 22 * math.sin(math.pi * s)
            _plant(pose, j, leg, (rest.x, rest.y + travel * along, rest.z + up), tip)

    return pose, paws


# four beats, each leg a quarter of the cycle after the last
WALK_BEATS = {'hl': 0.0, 'fl': 0.25, 'hr': 0.5, 'fr': 0.75}
# a gallop: the hind pair, then the fore pair, each leading with the left
RUN_BEATS = {'hl': 0.0, 'hr': 0.1, 'fl': 0.5, 'fr': 0.6}
WALK_SECONDS = 1.0
RUN_SECONDS = 0.7


def pose_walk(height):
    """A heavy rolling walk, the head carried a little lower and nodding."""
    def pose_fn(p, j):
        pose, paws = _gait(p, j, WALK_PACE, height, WALK_SECONDS, WALK_BEATS, duty=0.62, lift=0.24, crouch=0.09)
        x, y, z = pose['hips_loc']
        pose['hips_loc'] = (x, y, z + 0.012 * j['top.fl'].z * math.sin(_tau(2 * p)))
        s = math.sin(_tau(p))
        pose['hips'] = (0, 2.5 * s, 2 * s)
        pose['spine'] = (0, -2 * s, -2 * s)
        pose['chest'] = (0, -2 * s, -2 * s)
        pose['neck'] = (11 + 3 * math.sin(_tau(2 * p)), 0, 3 * s)
        pose['head'] = (-5 - 3 * math.sin(_tau(2 * p) + 0.6), 0, 0)
        pose['tail'] = (6 * math.sin(_tau(2 * p)), 0, 0)
        paws()
        return pose
    return pose_fn


def pose_run(height):
    """A bounding gallop: the body rocks from the hind legs onto the fore and is thrown clear."""
    def pose_fn(p, j):
        pose, paws = _gait(p, j, RUN_PACE, height, RUN_SECONDS, RUN_BEATS, duty=0.28, lift=0.3, crouch=0.1)
        x, y, z = pose['hips_loc']
        rock = math.cos(_tau(p) - 0.5)
        pose['hips_loc'] = (x, y, z - 0.04 * j['top.fl'].z * math.cos(_tau(2 * p)))
        pose['hips'] = (-6 * rock, 0, 0)
        pose['spine'] = (3 * rock, 0, 0)
        pose['chest'] = (2 * rock, 0, 0)
        pose['neck'] = (14 - 5 * rock, 0, 0)
        pose['head'] = (-10 + 4 * rock, 0, 0)
        pose['jaw'] = (10, 0, 0)
        pose['tail'] = (-12 + 8 * rock, 0, 0)
        paws()
        return pose
    return pose_fn


FIGHT_SECONDS = 2.2
REARED = 52   # how far the body comes up off its forelegs, degrees


def pose_fight(p, j):
    """Up on the hind legs with a roar, a blow with each forepaw, and down again."""
    up = _smooth(p / 0.25) if p < 0.75 else 1 - _smooth((p - 0.75) / 0.25)
    k = j['top.fl'].z
    angle = math.radians(REARED * up)
    # the hips turn about their own joint, which stands above the hind hips: keep those where
    # they were, over the paws
    drop = j['hips'].z - j['top.hl'].z
    pose = {
        'hips_loc': (0, drop * math.sin(angle), -0.04 * k * up),
        'hips': (-REARED * up, 0, 0),
        'spine': (-4 * up, 0, 0),
        'chest': (-4 * up, 0, 0),
        'neck': (26 * up, 0, 0),
        'head': (20 * up, 0, 0),
        'jaw': (26 * up * (0.75 + 0.25 * math.sin(_tau(3 * p))), 0, 0),
        'tail': (10 * up, 0, 0),
    }
    for leg in HIND:
        _plant(pose, j, leg, j[f'low.{leg}'])
    blows = {'fr': (0.28, 0.52), 'fl': (0.50, 0.74)}
    at, turn = placed(pose, j, 'chest', BONES)
    for leg in FORE:
        side = 1 if leg == 'fl' else -1
        a, b = blows[leg]
        blow = math.sin(math.pi * (p - a) / (b - a)) ** 2 if a < p < b else 0.0
        shoulder = at + turn @ (j[f'top.{leg}'] - j['chest'])
        held = shoulder + Vector((0.12 * side * k, -0.42 * k, 0.02 * k))
        struck = shoulder + Vector((-0.12 * side * k, -0.56 * k, -0.46 * k))
        raised = held.lerp(struck, blow)
        wrist = j[f'low.{leg}'].lerp(raised, up)
        _plant(pose, j, leg, wrist, tip=55 * up - 25 * blow)
    return pose


def clips(height):
    """Clip name -> (seconds, pose function), for an animal `height` m tall as it stands."""
    return {
        'idle': (3.2, pose_idle),
        'walk': (WALK_SECONDS, pose_walk(height)),
        'run': (RUN_SECONDS, pose_run(height)),
        'fight': (FIGHT_SECONDS, pose_fight),
    }
