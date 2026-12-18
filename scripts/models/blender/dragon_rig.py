"""The dragon rig and its clips (#266), run inside Blender.

A dragon gives its own joints (`joint_names`): a body on four legs, a long neck, a head with a jaw
and two eyelids, a long tail, two wings like a bat's (the arm, the forearm and three long fingers)
and the bones of its fire. It faces -Y and stands on z = 0, in metres, as every model does
(docs/MODELS.md).

Rest is **standing**, neck raised, wings folded along the back: that is how the site measures the
height. The clips:

  idle   standing, breathing, the head turned slowly one way and the other
  sleep  coiled on his belly, the neck curled back and the tail curled forward to meet it, one eye
         shut and the other a slit, breathing slowly
  talk   the head lifted on the raised neck, the chest out, the jaw working
  walk   a crawl: low on spread legs, each foot set down in turn, the spine and tail snaking
  fly    a wingbeat loop, the body level, the neck out, the legs drawn up
  fight  the head drawn back, then thrust out with the jaw wide and the fire pouring from it
  fly-fire  `fly`, the same wingbeat stroke for stroke, with the neck stretched out and down, the
         jaw wide and the fire pouring all the clip through (#440)

The root is `body`, not `hips`: the site carries a figure with a bone called `hips` round its feet
as it lies down (src/scene/sleep.ts), which is how a person topples and not how a dragon curls up.
A turn about the armature's axes is given as for the other rigs; `aim` gives a bone a heading and
an elevation instead, which is how a coil is written.

The fire's bones are named `flame…`, held only in `fight` and `fly-fire` (`hobbit_rig.HELD_ONLY`):
every other clip scales them to nothing.

A paw on the ground is placed, not swung (`hobbit_rig.reach`), and goes back under the body at
exactly the pace the site moves the figure (`GAIT_PACE` in src/scene/modelClips.ts).
"""

import math

from mathutils import Quaternion, Vector

from hobbit_rig import WALK_PACE, hold, placed, reach

SIDES = ((1, 'L'), (-1, 'R'))   # (sign of x, tag)
LEGS = ('fl', 'fr', 'hl', 'hr')   # fore and hind, his left (+x) and right
FORE = ('fl', 'fr')
NECK = ('neck1', 'neck2', 'neck3')
TAIL = tuple(f'tail{i}' for i in range(1, 7))
FINGERS = ('wingfinger1', 'wingfinger2', 'wingfinger3')

# bone: (head joint, tail joint, parent), parents before children
BONES = {
    'body': ('hips', 'mid', None),
    'spine': ('mid', 'chest', 'body'),
    'chest': ('chest', 'neck', 'spine'),
    'neck1': ('neck', 'neck_b', 'chest'),
    'neck2': ('neck_b', 'neck_c', 'neck1'),
    'neck3': ('neck_c', 'head', 'neck2'),
    'head': ('head', 'nose', 'neck3'),
    'jaw': ('jaw', 'chin', 'head'),
    'flame': ('mouth', 'flame_mid', 'head'),
    'flame2': ('flame_mid', 'flame_end', 'flame'),
}
for _side, _ in SIDES:
    _s = 'L' if _side > 0 else 'R'
    BONES[f'lid.{_s}'] = (f'eye.{_s}', f'eye_up.{_s}', 'head')
for _i, _bone in enumerate(TAIL):
    BONES[_bone] = ('hips' if _i == 0 else f't{_i}', f't{_i + 1}', 'body' if _i == 0 else TAIL[_i - 1])
for _leg in LEGS:
    BONES.update({
        f'upper.{_leg}': (f'top.{_leg}', f'mid.{_leg}', 'chest' if _leg in FORE else 'body'),
        f'lower.{_leg}': (f'mid.{_leg}', f'low.{_leg}', f'upper.{_leg}'),
        f'paw.{_leg}': (f'low.{_leg}', f'toe.{_leg}', f'lower.{_leg}'),
    })
for _, _s in SIDES:
    BONES.update({
        f'wingarm.{_s}': (f'shoulder.{_s}', f'elbow.{_s}', 'chest'),
        f'wingfore.{_s}': (f'elbow.{_s}', f'wrist.{_s}', f'wingarm.{_s}'),
    })
    for _f in FINGERS:
        BONES[f'{_f}.{_s}'] = (f'wrist.{_s}', f'{_f}_tip.{_s}', f'wingfore.{_s}')


def joint_names():
    """Every joint a dragon has to give."""
    return sorted({joint for head, tail, _ in BONES.values() for joint in (head, tail)})


def _tau(p):
    return 2 * math.pi * p


def _smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def rest_elevation(j, bone):
    head, tail, _ = BONES[bone]
    return math.degrees(math.asin((j[tail] - j[head]).normalized().z))


def aim(pose, j, bone, yaw=0.0, elev=None, roll=0.0):
    """Turn `bone` to a heading `yaw` degrees from its rest one (positive towards his left for a bone
    that points forward) and `elev` degrees above level (none: as at rest), whatever its parents do;
    `roll` turns it about its own length."""
    head, tail, _ = BONES[bone]
    d = (j[tail] - j[head]).normalized()
    e0 = rest_elevation(j, bone)
    e = e0 if elev is None else elev
    pitch = -(e - e0) if d.y < 0 else e - e0
    turn = Quaternion((0, 0, 1), math.radians(yaw)) @ Quaternion((1, 0, 0), math.radians(pitch))
    if roll:
        turn = turn @ Quaternion(d, math.radians(roll))
    hold(pose, j, bone, turn, BONES)


def point(pose, j, bone, direction):
    """Turn `bone` so that it points along `direction`, by the shortest way from rest."""
    head, tail, _ = BONES[bone]
    hold(pose, j, bone, (j[tail] - j[head]).rotation_difference(Vector(direction)), BONES)


def tail(pose, j, yaws, heights=None):
    """The tail turned `yaws` degrees bone by bone, each joint brought to `heights` metres above the
    ground (none: as at rest), however high or low the body is. Set the body's bones first."""
    for i, (bone, yaw) in enumerate(zip(TAIL, yaws)):
        head, end, _ = BONES[bone]
        start = placed(pose, j, bone, BONES)[0]
        z = j[end].z if heights is None else heights[i]
        rise = max(-1.0, min(1.0, (z - start.z) / (j[end] - j[head]).length))
        aim(pose, j, bone, yaw, math.degrees(math.asin(rise)))


def at(pose, j, bone, rest_point):
    """Where a point fixed to `bone` (given where it is at rest) is as the pose leaves it."""
    head, turn = placed(pose, j, bone, BONES)
    return head + turn @ (Vector(rest_point) - j[BONES[bone][0]])


# the elbow of a foreleg juts back, the knee of a hind leg forward, both outwards
def _pole(leg):
    side = 1 if leg.endswith('l') else -1
    return (0.7 * side, 1 if leg in FORE else -1, 0.4)


def plant(pose, j, leg, ankle, tip=0.0, out=0.0):
    """Put the paw's wrist or ankle at `ankle`, the paw `tip` degrees toes-down from flat and turned
    `out` degrees."""
    reach(pose, j, f'upper.{leg}', f'lower.{leg}', Vector(ankle), _pole(leg), BONES)
    hold(pose, j, f'paw.{leg}', (tip, 0, out), BONES)


def stand(pose, j):
    for leg in LEGS:
        plant(pose, j, leg, j[f'low.{leg}'])


def lids(pose, j, left, right):
    """Shut each eyelid by so many degrees: 0 open, 90 shut."""
    pose['lid.L'] = (0, left, 0)    # turns relative to the head, so they go where it goes
    pose['lid.R'] = (0, -right, 0)


def wings(pose, j, arm, fore, fingers):
    """Point each wing bone along a direction given for his left wing; the right is its mirror."""
    for side, s in SIDES:
        for bone, d in zip(('wingarm', 'wingfore', *FINGERS), (arm, fore, *fingers)):
            point(pose, j, f'{bone}.{s}', (side * d[0], d[1], d[2]))


def wings_shift(pose, j, lift, settle=0.0):
    """The folded wings lifted `lift` degrees about the shoulders, the fingers laid lower by `settle`."""
    for side, s in SIDES:
        pose[f'wingarm.{s}'] = (0, -side * lift, 0)
        for f in FINGERS:
            pose[f'{f}.{s}'] = (-settle, 0, 0)


# --- standing --------------------------------------------------------------------------------------

def _neck(pose, j, elevs, yaws, head_elev, head_yaw, head_roll=0.0):
    for bone, elev, yaw in zip(NECK, elevs, yaws):
        aim(pose, j, bone, yaw, elev)
    aim(pose, j, 'head', head_yaw, head_elev, head_roll)


def _rest_neck(j):
    return [rest_elevation(j, b) for b in NECK], rest_elevation(j, 'head')


def pose_idle(p, j):
    """Standing, breathing, the head swung slowly one way and the other, the tail stirring."""
    s = math.sin(_tau(p))
    pose = {
        'hips_loc': (0, 0, -0.012 * (1 - math.cos(_tau(p)))),
        'spine': (0.8 * s, 0, 0),
        'chest': (1.6 * s, 0, 0),
    }
    elevs, head = _rest_neck(j)
    _neck(pose, j, [elevs[0] + 2 * s, elevs[1] + s, elevs[2]], [4 * s, 9 * s, 14 * s], head - 3 * s, 20 * s)
    tail(pose, j, [(3 + 2.5 * i) * math.sin(_tau(p) - 0.6 * i) for i in range(len(TAIL))])
    wings_shift(pose, j, 2 * s)
    stand(pose, j)
    return pose


def pose_talk(p, j):
    """The head lifted high on the neck and drawn back, the chest out, the jaw working, the head
    weaving as he speaks; his left forefoot shifted wide, so that side of his breast is open."""
    s = math.sin(_tau(p))
    word = max(0.0, math.sin(_tau(3 * p) + 0.4)) ** 2
    pose = {
        'hips_loc': (0, 0.04, -0.05),
        'body': (-4, 0, 0),
        'spine': (-7, 0, 0),
        'chest': (-9 + s, 0, 0),
    }
    _neck(pose, j, [68 + 3 * s, 86, 62 + 4 * s], [5 * s, 8 * s, 6 * s], -8 + 7 * word, 16 * s, 6 * s)
    pose['jaw'] = (5 + 24 * word, 0, 0)
    tail(pose, j, [(4 + 3 * i) * math.sin(_tau(p) - 0.5 * i) for i in range(len(TAIL))])
    wings_shift(pose, j, 6 + 3 * s)
    for leg in LEGS:
        rest = j[f'low.{leg}']
        wide = Vector((0.14, -0.10, 0)) if leg == 'fl' else Vector((0, 0, 0))
        plant(pose, j, leg, rest + wide)
    return pose


# --- asleep ----------------------------------------------------------------------------------------

SLEEP_SECONDS = 4.0


def pose_sleep(p, j):
    """Coiled on his belly: the neck bent round to his right and back, the head laid along the
    ground, the tail curled forward on the same side to meet it; the wings slack on his back, one
    eye shut and the other a slit. He lies facing as he stands, so that dozing off and waking never
    spin him round (the head is not laid behind, as a person's is; docs/MODELS.md)."""
    b = (1 - math.cos(_tau(p))) / 2
    pose = {
        'hips_loc': (0, 0, -0.66 + 0.055 * b),
        'body': (0, 0, 10),
        'spine': (-1.5 * b, 0, -10),
        'chest': (-3.0 * b, 0, -18),
    }
    # neck: round to his right (negative yaw), going down to the ground; the head ends pointing back
    aim(pose, j, 'neck1', -60, -4)
    aim(pose, j, 'neck2', -104, -30)
    aim(pose, j, 'neck3', -142, -20 + 2 * b)
    aim(pose, j, 'head', -164, -3 + 1.5 * b, 30)
    # tail: round the same side and forward (positive yaw, since it points back at rest)
    tail(pose, j, [yaw + 0.6 * b for yaw in (30, 56, 82, 110, 140, 172)], (0.42, 0.31, 0.24, 0.19, 0.15, 0.14))
    lids(pose, j, 62, 94)
    wings_shift(pose, j, -7 - 1.5 * b, settle=3)
    # legs folded: the forepaws out ahead under his neck, the hind tucked alongside
    for leg in LEGS:
        fore = leg in FORE
        side = 1 if leg.endswith('l') else -1
        top = at(pose, j, 'chest' if fore else 'body', j[f'top.{leg}'])
        ankle = Vector((top.x + 0.30 * side, top.y - (0.86 if fore else 0.52), 0.14))
        plant(pose, j, leg, ankle, out=12 * side)
    return pose


# --- on the move -----------------------------------------------------------------------------------

WALK_SECONDS = 0.84
WALK_DUTY = 0.64
CROUCH = 0.30   # metres the body is lowered to crawl
# a lateral sequence: each leg a quarter of the cycle after the last
WALK_BEATS = {'hl': 0.0, 'fl': 0.25, 'hr': 0.5, 'fr': 0.75}


def pose_walk(height):
    """A crawl: low on spread legs, the spine bending one way as the tail bends the other, the neck
    carried low and level with the head forward."""
    def pose_fn(p, j):
        s, c = math.sin(_tau(p)), math.cos(_tau(p))
        pose = {
            'hips_loc': (0.03 * s, 0, -CROUCH + 0.015 * math.cos(_tau(2 * p))),
            'body': (0, 2.5 * s, 5 * s),
            'spine': (0, -2 * s, -5 * s),
            'chest': (0, -1.5 * s, -5 * s),
        }
        _neck(pose, j, [14, 30, 18], [3 * c, 6 * c, 6 * s], -6 + 2 * math.cos(_tau(2 * p)), 4 * s)
        tail(pose, j, [(6 + 3 * i) * math.sin(_tau(p) - 0.9 * i) for i in range(len(TAIL))],
             (0.66, 0.48, 0.36, 0.28, 0.22, 0.20))
        wings_shift(pose, j, -3 + 1.5 * math.cos(_tau(2 * p)))
        travel = WALK_PACE * height * WALK_SECONDS * WALK_DUTY
        for leg in LEGS:
            u = (p - WALK_BEATS[leg]) % 1.0
            rest = j[f'low.{leg}']
            side = 1 if leg.endswith('l') else -1
            if u < WALK_DUTY:
                along, up, tip = u / WALK_DUTY - 0.5, 0.0, 0.0
            else:
                f = (u - WALK_DUTY) / (1 - WALK_DUTY)
                along, up = 0.5 - _smooth(f), 0.34 * math.sin(math.pi * f)
                tip = 24 * math.sin(math.pi * f)
            plant(pose, j, leg, (rest.x + 0.08 * side, rest.y + travel * along, rest.z + up), tip)
        return pose
    return pose_fn


FLY_SECONDS = 1.9
FLY_RISE = 0.55   # metres the body is lifted in the air, so the downstroke clears the ground


def pose_fly(p, j):
    """The body level, the neck out ahead, the legs drawn up and the tail streaming; the wings beat,
    the fingers a little behind the arm."""
    ph = _tau(p)
    stroke = math.sin(ph)   # +1 at the top of the beat, -1 at the bottom
    pose = {
        'hips_loc': (0, 0, FLY_RISE - 0.08 * stroke),
        'spine': (0, 0, 0),
        'chest': (-2 * stroke, 0, 0),
    }
    _neck(pose, j, [14 + 3 * stroke, 16, 2], [0, 0, 0], -12, 0)
    for i, bone in enumerate(TAIL):
        aim(pose, j, bone, 1.5 * i * math.sin(ph - 0.7 * i), 1 - 3.0 * i + 7 * math.sin(ph - 1.1 - 0.7 * i))

    def beat(direction, lag, reach_deg, base_deg):
        """A direction out along the left wing, raised by the stroke."""
        angle = math.radians(base_deg + reach_deg * math.sin(ph - lag))
        d = Vector(direction).normalized()
        flat = math.hypot(d.x, d.z)
        return (flat * math.cos(angle), d.y, flat * math.sin(angle))

    wings(pose, j,
          beat((0.90, 0.30, 0.0), 0.0, 30, 10),
          beat((0.93, -0.36, 0.0), 0.35, 34, 6),
          (beat((0.96, 0.22, 0.0), 0.85, 36, 2),
           beat((0.76, 0.66, 0.0), 1.05, 32, -2),
           beat((0.46, 0.89, 0.0), 1.25, 26, -4)))
    for leg in LEGS:
        fore = leg in FORE
        side = 1 if leg.endswith('l') else -1
        top = at(pose, j, 'chest' if fore else 'body', j[f'top.{leg}'])
        if fore:
            ankle = top + Vector((0.08 * side, -0.05, -0.62))
        else:
            ankle = top + Vector((0.06 * side, 0.82, -0.52))
        plant(pose, j, leg, ankle, tip=48)
    return pose


# --- fire ------------------------------------------------------------------------------------------

FIGHT_SECONDS = 2.6


def fire_at(p):
    """How much of the fire is out, 0 → 1, at phase `p` of `fight`."""
    if p < 0.24 or p > 0.86:
        return 0.0
    if p < 0.40:
        return _smooth((p - 0.24) / 0.16)
    if p > 0.72:
        return 1 - _smooth((p - 0.72) / 0.14)
    return 1.0


def pose_fight(p, j):
    """The head drawn back and up, then thrust out low with the jaw wide, and the fire pouring."""
    back = _smooth(p / 0.20) if p < 0.20 else 1 - _smooth((p - 0.20) / 0.16)
    out = _smooth((p - 0.20) / 0.16) if p < 0.80 else 1 - _smooth((p - 0.80) / 0.20)
    fire = fire_at(p)
    elevs, head = _rest_neck(j)
    mix = lambda rest, drawn, thrust: rest + (drawn - rest) * back + (thrust - rest) * out
    pose = {
        'hips_loc': (0, 0.10 * back - 0.14 * out, -0.04 * back - 0.14 * out),
        'body': (-3 * back, 0, 0),
        'spine': (-6 * back + 3 * out, 0, 0),
        'chest': (-9 * back + 5 * out, 0, 0),
    }
    sway = 6 * math.sin(_tau(1.5 * p)) * out
    _neck(pose, j,
          [mix(elevs[0], 70, 30), mix(elevs[1], 98, 28), mix(elevs[2], 80, 8)],
          [sway * 0.4, sway * 0.8, sway],
          mix(head, -4, -9), sway)
    pose['jaw'] = (10 * back + 38 * out, 0, 0)
    tail(pose, j, [(4 + 3 * i) * math.sin(_tau(p) - 0.6 * i) * out for i in range(len(TAIL))])
    wings_shift(pose, j, 16 * max(back, out))
    pose['held_scale'] = {'flame': fire, 'flame2': 1.0}
    pose['flame'] = (0, 0, 0)
    pose['flame2'] = (7 * math.sin(_tau(11 * p)) * fire, 0, 6 * math.sin(_tau(7 * p)) * fire)
    stand(pose, j)
    return pose


# --- fire in the air -------------------------------------------------------------------------------

def pose_fly_fire(p, j):
    """`pose_fly`, but the neck stretched out and down, the jaws wide and the fire pouring on what
    lies below. The fire is out the whole time, so a staging says when by its keyframes; the clip is
    as long as `fly`, so the wings keep their stroke as one fades into the other."""
    pose = pose_fly(p, j)
    stroke = math.sin(_tau(p))
    sway = 5 * stroke
    _neck(pose, j, [10 + 2 * stroke, -2, -14], [sway * 0.3, sway * 0.6, sway], -22, sway)
    pose['jaw'] = (42 + 3 * math.sin(_tau(3 * p)), 0, 0)
    pose['held_scale'] = {'flame': 0.93 + 0.07 * math.sin(_tau(6 * p)), 'flame2': 1.0}
    pose['flame'] = (0, 0, 0)
    pose['flame2'] = (7 * math.sin(_tau(8 * p)), 0, 6 * math.sin(_tau(5 * p)))
    return pose


def clips(height):
    """Clip name -> (seconds, pose function), for a dragon `height` m tall as it stands."""
    return {
        'idle': (3.6, pose_idle),
        'walk': (WALK_SECONDS, pose_walk(height)),
        'fly': (FLY_SECONDS, pose_fly),
        'talk': (2.6, pose_talk),
        'fight': (FIGHT_SECONDS, pose_fight),
        'fly-fire': (FLY_SECONDS, pose_fly_fire),
        'sleep': (SLEEP_SECONDS, pose_sleep),
    }
