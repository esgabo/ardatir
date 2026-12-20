"""The shared dwarf rig and its clips (#21), run inside Blender.

Thorin and the twelve, and later Dáin, Thrór, Thráin, Frerin and Náin: the hobbit's bones at a
dwarf's build (short and broad, thick-limbed, big hands), plus two for the beard, whose swing
is baked into the clips. Gaits are a dwarf's: a short, heavy, rolling stride.

Sitting and playing (#107): `sit`, and `play`, seated, with the hands on the dwarf's instrument
from The Hobbit, chapter 1: Thorin's golden harp; Fíli's and Kíli's fiddles; flutes for Dori,
Nori and Ori; Bombur's drum; clarinets for Bifur and Bofur; viols for Dwalin and Balin. The book
names none for Óin and Glóin, so they sing. instruments.py builds each one into its player's
mesh, on an `instrument` bone (a bow on `instrument.bow`, in the right hand) that every clip but
`play` scales to nothing. The places below are where things are while the dwarf sits, in metres
at 1.35 m: he faces -Y, his left is +X.

Lying down (#257): `sleep` and `lie`. From The Hobbit: the company sleeps on straw beds in
Beorn's hall (chapter 7), and Thorin lies wounded and is laid to rest (chapter 18). The book
gives no postures, so these are our own: asleep curled on the right side, a hand under the
cheek and the other over the beard; laid out flat on the back, hands folded over its end.

Angle conventions are the hobbit rig's (hobbit_rig.py): degrees about the armature's axes,
Z up, the figure facing -Y.
"""

import math

from mathutils import Euler, Vector

import hobbit_rig as base

# The underside of his seated hips and thighs above his soles, in metres at 1.35 m: what touches
# the seat. The site's copy, as a fraction of the figure's height, is SIT_HIP in src/scene/seats.ts.
SIT_HIP = 0.275
THIGH_RADIUS = 0.078  # from the hip joint down to that underside (dwarves.py's trousers)

# Seconds of one `play` loop, the same for all of them so that the company keeps time.
TUNE = 2.4

# id -> instrument; the rest of the company sing
INSTRUMENTS = {
    'thorin': 'harp', 'fili': 'fiddle', 'kili': 'fiddle', 'dori': 'flute', 'nori': 'flute', 'ori': 'flute',
    'bombur': 'drum', 'bifur': 'clarinet', 'bofur': 'clarinet', 'dwalin': 'viol', 'balin': 'viol',
}

# the bone each instrument rides on
HELD_BY = {'harp': 'hips', 'drum': 'hips', 'viol': 'hips', 'fiddle': 'chest', 'flute': 'head', 'clarinet': 'head'}
BOWED = ('fiddle', 'viol')


def joints_for(height=1.35, width=1.0):
    """Joint positions for a dwarf `height` metres to the top of the head; `width` broadens him."""
    k = height / 1.35
    j = {
        'hips': (0, 0, 0.62), 'spine': (0, 0, 0.75), 'chest': (0, 0.005, 0.91), 'neck': (0, 0.015, 1.08),
        'head': (0, 0.01, 1.12), 'head_top': (0, 0.0, 1.35),
        'shoulder.L': (0.2, 0.015, 1.04), 'elbow.L': (0.235, 0.025, 0.84), 'wrist.L': (0.25, 0.005, 0.655),
        'hand_tip.L': (0.255, -0.005, 0.57),
        'hip.L': (0.1, 0, 0.62), 'knee.L': (0.105, -0.01, 0.35), 'ankle.L': (0.105, 0.01, 0.085),
        'toe.L': (0.11, -0.17, 0.025),
        'beard': (0, -0.11, 1.11), 'beard_mid': (0, -0.165, 0.92), 'beard_tip': (0, -0.16, 0.70),
    }
    for name in [n for n in j if n.endswith('.L')]:
        x, y, z = j[name]
        j[name[:-2] + '.R'] = (-x, y, z)
    out = {}
    for n, (x, y, z) in j.items():
        out[n] = Vector((x * width, y, z)) * k
    return out


BONES = dict(base.BONES)
BONES.update({
    'beard': ('beard', 'beard_mid', 'head'),
    'beard_low': ('beard_mid', 'beard_tip', 'beard'),
    # the back of the tunic's hem: twins of the thighs on their feet (`clips`), spread out behind
    # him when he sits, where following the thighs would drag it down through the seat
    'skirt.L': ('hip.L', 'knee.L', 'hips'),
    'skirt.R': ('hip.R', 'knee.R', 'hips'),
})

SKIRT_SEATED = 75  # degrees back


def _beard(pose, p, back=0.0, sway=0.0, phase=0.0):
    s = math.sin(base._tau(p) + phase)
    pose['beard'] = (back + sway * s, 0, sway * 0.4 * s)
    pose['beard_low'] = (back * 0.5 + sway * 1.3 * math.sin(base._tau(p) + phase - 0.8), 0, 0)
    return pose


def pose_idle(p, j):
    """Standing square, thumbs in his belt, breathing; a dwarf waiting with patience, not much."""
    s = math.sin(base._tau(p))
    pose = {
        'spine': (-1, 0, 0), 'chest': (1.2 * s, 0, 0),
        'neck': (0, 0, 0), 'head': (-2 + 1.5 * math.sin(base._tau(p) + 1), 0, 5 * math.sin(base._tau(p))),
        'hips_loc': (0, 0, -0.002 * s),
    }
    base._leg(pose, 'L', 0, 0, spread=-4)
    base._leg(pose, 'R', 0, 0, spread=4)
    base._arm(pose, 'L', 8, 38, out=14, twist=-30, wrist=-10)
    base._arm(pose, 'R', 8, 38, out=14, twist=30, wrist=-10)
    return _beard(pose, p, sway=0.6)


def pose_walk(p, j):
    """A short, heavy stride with a roll of the shoulders."""
    pose = base._gait(p, j, amp=22, knee_swing=30, knee_stance=5, lean=4, arm_amp=16, elbow=20, bob=0.0)
    s = math.sin(base._tau(p))
    pose['spine'] = (4, 3 * s, -5 * s)
    return _beard(pose, p, back=3, sway=2.5, phase=0.4)


def pose_run(p, j):
    pose = base._gait(p, j, amp=34, knee_swing=70, knee_stance=14, lean=12, arm_amp=30, elbow=75,
                      bob=0.025, flight=0.012)
    return _beard(pose, p, back=14, sway=4, phase=0.4)


def pose_talk(p, j):
    pose = base.pose_talk(p, j)
    return _beard(pose, p, sway=2, phase=0.5)


def pose_hide(p, j):
    pose = base.pose_hide(p, j)
    return _beard(pose, p, back=-18, sway=0.5)


def pose_fight(p, j):
    """Feet planted, a heavy overhand blow with the right arm, and back."""
    blow = max(0.0, math.sin(base._tau(p))) ** 2
    raised = 1 - blow
    pose = {
        'hips_loc': (0, 0.01, -0.03 - 0.015 * blow),
        'hips': (0, 0, 14 - 8 * blow),
        'spine': (2 + 14 * blow, 0, -6 - 8 * blow), 'chest': (0 + 6 * blow, 0, -8 - 8 * blow),
        'neck': (-4, 0, 6 + 6 * blow), 'head': (-6 + 4 * blow, 0, 6 + 4 * blow),
    }
    base._leg(pose, 'L', -24, 30, spread=-8)
    base._leg(pose, 'R', 18, 18, spread=8)
    base._arm(pose, 'R', 40 + 100 * raised, 40 * raised + 10, out=12, twist=0, wrist=10 * blow)
    base._arm(pose, 'L', 30 + 10 * raised, 70, out=18, twist=-14)
    return _beard(pose, p, back=8 * blow, sway=2)


def bones_for(instrument):
    """The dwarf's bones, with those of the instrument he plays."""
    bones = dict(BONES)
    if instrument:
        bones['instrument'] = ('instrument', 'instrument_tip', HELD_BY[instrument])
        if instrument in BOWED:
            bones['instrument.bow'] = ('bow', 'bow_tip', 'hand.R')
    return bones


def instrument_joints(joints, instrument):
    """`joints` plus the instrument bones': inside him at rest, and gone there once they are scaled."""
    j = dict(joints)
    if instrument:
        j['instrument'] = joints[HELD_BY[instrument]].copy()
        j['instrument_tip'] = j['instrument'] + Vector((0, 0, 0.08))
        j['bow'] = joints['wrist.R'].copy()
        j['bow_tip'] = j['bow'] + Vector((0, -0.08, 0))
    return j


def _seated(p, j, spread=1.25):
    """The body of a dwarf on a seat, before his arms are given anything to do."""
    s = math.sin(base._tau(p))
    pose = {
        'spine': (0, 0, 0), 'chest': (1.2 * s, 0, 0),
        'neck': (0, 0, 0), 'head': (1.5 * math.sin(base._tau(p) + 1), 0, 4 * s),
    }
    base.seat(pose, j, SIT_HIP * j['hips'].z / 0.62, THIGH_RADIUS, spread=spread, bones=BONES)
    pose['skirt.L'] = pose['skirt.R'] = (SKIRT_SEATED, 0, 0)
    return _beard(pose, p, sway=0.6)


def _arm_to(pose, j, side, at, pole=None, hand=None):
    """Put the wrist at `at` (metres at 1.35 m), elbow towards `pole`; `hand` (degrees) holds the
    hand at that turn whatever the arm does, so that what it carries only moves, never swings."""
    sgn = 1 if side == 'L' else -1
    k = j['hips'].z / 0.62
    base.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', Vector(at) * k,
               pole or (sgn, 0.3, -0.5), BONES)
    if hand is not None:
        base.hold(pose, j, f'hand.{side}', Euler([math.radians(a) for a in hand], 'XYZ').to_quaternion(),
                  BONES)


def pose_sit(p, j):
    """On a seat, hands resting on his knees."""
    pose = _seated(p, j)
    for side, sgn in (('L', 1), ('R', -1)):
        _arm_to(pose, j, side, (0.14 * sgn, -0.17, 0.47))
    return pose


def pose_sleep(p, j):
    """Curled on his side, one hand under his cheek and the other over his beard."""
    pose = base.curled(p)
    _arm_to(pose, j, 'L', (0.02, -0.26, 0.82), pole=(1, 0.2, -0.6))
    _arm_to(pose, j, 'R', (-0.09, -0.19, 1.07), pole=(-1, 0.2, -0.6))
    pose['hips'] = base.ON_SIDE
    return _beard(pose, p)


def pose_lie(p, j):
    """On his back, hands folded over the end of his beard."""
    pose = base.straight()
    for side, sgn in (('L', 1), ('R', -1)):
        _arm_to(pose, j, side, (0.06 * sgn, -0.235, 0.80 + 0.015 * sgn), pole=(sgn, 0.1, -0.5))
    pose['hips'] = base.ON_BACK
    return _beard(pose, p)


# The fiddle lies from under his chin out to the front left; the bow crosses it level.
FIDDLE_AT = Vector((0.095, -0.17, 0.80))            # its body, where the bow crosses
FIDDLE_NECK = Vector((0.45, -0.89, 0.03)).normalized()
FIDDLE_BOW = Vector((0.89, 0.45, 0.0)).normalized()  # from the right hand across the strings
# The viol stands between his knees, its neck up past his left shoulder.
VIOL_FOOT = Vector((0.0, -0.31, 0.13))
VIOL_NECK_TOP = Vector((0.075, -0.2, 1.04))
VIOL_BOW_AT = Vector((0.0, -0.37, 0.53))             # where the bow crosses the strings


def _stroke(p):
    """The bow's travel along itself, -1 to 1: two long strokes and back in a loop."""
    return math.sin(base._tau(2 * p))


def pose_play(p, j, instrument=None):
    """Seated, playing his instrument; with none, singing."""
    pose = _seated(p, j, spread=1.75 if instrument == 'viol' else 1.25)
    t = base._tau
    if instrument == 'harp':
        # plucking, the two hands answering each other along the strings
        pose['head'] = (6, -6, -6 + 3 * math.sin(t(p)))
        _arm_to(pose, j, 'L', (0.115, -0.215, 0.62 + 0.045 * math.sin(t(2 * p))))
        _arm_to(pose, j, 'R', (-0.115 + 0.025 * math.sin(t(3 * p)), -0.205, 0.68 + 0.04 * math.sin(t(3 * p) + 1.4)))
        pose['hand.L'] = (14 * math.sin(t(6 * p)), 0, 0)
        pose['hand.R'] = (14 * math.sin(t(6 * p) + 2), 0, 0)
    elif instrument == 'fiddle':
        pose['head'] = (4, 9 + 2 * math.sin(t(p)), 14)
        _arm_to(pose, j, 'L', FIDDLE_AT + FIDDLE_NECK * 0.15 + Vector((0.02, 0.0, -0.045)), pole=(0.6, 0.2, -1))
        frog = FIDDLE_AT + Vector((0, 0, 0.03)) - FIDDLE_BOW * (0.12 + 0.07 * _stroke(p))
        _arm_to(pose, j, 'R', frog, pole=(-0.5, 0.2, -1), hand=(0, 0, 0))
        pose['hand.L'] = (8 * math.sin(t(8 * p)), 0, 0)  # fingers on the strings
    elif instrument == 'viol':
        pose['spine'] = (6, 2 * math.sin(t(p)), 0)
        pose['head'] = (4 + 3 * math.sin(t(2 * p)), -6, -8)
        neck = VIOL_FOOT.lerp(VIOL_NECK_TOP, 0.75 + 0.025 * math.sin(t(4 * p)))
        _arm_to(pose, j, 'L', neck + Vector((0.055, 0.025, -0.02)))
        frog = VIOL_BOW_AT + Vector((-0.135 - 0.065 * _stroke(p), 0.02, 0.0))
        _arm_to(pose, j, 'R', frog, pole=(-1, 0.5, -0.2), hand=(0, 0, 0))
    elif instrument == 'flute':
        # side-blown, both hands to it, swaying with the tune
        pose['head'] = (-2 + 2 * math.sin(t(2 * p)), 5 * math.sin(t(p)), -6)
        _arm_to(pose, j, 'L', (-0.035, -0.13, 0.855), pole=(0.3, -0.2, -1))
        _arm_to(pose, j, 'R', (-0.195, -0.135, 0.85), pole=(-1, 0.2, -0.8))
        pose['hand.L'] = (16 * math.sin(t(6 * p)), 0, 0)
        pose['hand.R'] = (16 * math.sin(t(6 * p) + math.pi), 0, 0)
    elif instrument == 'clarinet':
        pose['head'] = (4 + 4 * math.sin(t(p)), 4 * math.sin(t(2 * p)), 0)
        _arm_to(pose, j, 'L', (0.045, -0.215, 0.755))
        _arm_to(pose, j, 'R', (-0.045, -0.27, 0.665))
        pose['hand.L'] = (14 * math.sin(t(5 * p)), 0, 0)
        pose['hand.R'] = (14 * math.sin(t(7 * p)), 0, 0)
    elif instrument == 'drum':
        # one hand and then the other, four beats a loop each
        pose['spine'] = (9 + 2 * math.sin(t(4 * p)), 0, 0)
        pose['head'] = (3 + 5 * math.sin(t(4 * p)), 0, 6 * math.sin(t(p)))
        for side, sgn, phase in (('L', 1, 0.0), ('R', -1, 0.5)):
            lift = max(0.0, math.sin(t(4 * p + phase))) ** 2
            _arm_to(pose, j, side, (0.12 * sgn, -0.325, 0.615 + 0.09 * lift), pole=(sgn, 0.2, -0.3))
            pose[f'hand.{side}'] = (30 - 55 * lift, 0, 0)
    else:
        # singing, as dwarves do of deep places: the chest filling, the head thrown back and swaying
        breath = math.sin(t(p))
        pose['spine'] = (-3 - 2 * breath, 3 * math.sin(t(p) + 1), 0)
        pose['chest'] = (-4 - 5 * breath, 0, 3 * math.sin(t(p) + 2))
        pose['neck'] = (-6 - 3 * breath, 0, 0)
        pose['head'] = (-10 - 7 * breath, 7 * math.sin(t(p) + 1), 8 * math.sin(t(p) + 2))
        _arm_to(pose, j, 'L', (0.14, -0.17, 0.47))
        _arm_to(pose, j, 'R', (-0.035, -0.2, 0.67 + 0.02 * breath), pole=(-1, 0.1, -1))  # a hand on his chest
        # the beard hangs plumb from a head thrown back, rather than lifting off his chest
        lean = sum(pose[b][0] for b in ('spine', 'chest', 'neck', 'head'))
        return _beard(pose, p, back=-0.9 * lean, sway=2.5, phase=1.0)
    return _beard(pose, p, sway=1.2)


def _skirted(fn):
    """`fn` with the back hem going with the thighs wherever the pose says nothing else."""
    def pose(p, j):
        out = fn(p, j)
        for s in ('L', 'R'):
            out.setdefault(f'skirt.{s}', out.get(f'thigh.{s}'))
        return out
    return pose


# held up by the fists in an eagle's talons (#404): each wrist (the left's, metres at height 1.35, out
# past the hood) and the height of the fists, over its point
HANG_WRIST = (0.215, -0.02, 1.43)
HANG_GRIP = 1.49


def pose_hang(p, j):
    """The hobbit's hang with a dwarf's reach, and hardly a swing: somebody holds on to his boots."""
    k = j['head_top'].z / 1.35
    wrist = Vector(HANG_WRIST) * k
    wrist.x = j['shoulder.L'].x + 0.015 * k
    pose = base.pose_hang(p, j, wrist=wrist, grip_z=HANG_GRIP * k, k=1.0, sway=0.8)
    return _beard(pose, p, back=2, sway=0.8)


# riding (#339, hobbit_rig.py): knees out round a barrel a dwarf's width, hands on the reins past
# the widest belly of the company, the back hem spread behind him
RIDE_SKIRT = 60


def pose_ride(p, j, walking=False):
    s = math.sin(base._tau(p))
    k = j['hips'].z / 0.62
    up = base.rise(p, walking, 0.016 * k)
    rock = math.sin(base._tau(2 * p)) if walking else 0.0
    pose = {
        'spine': (2 + 1.5 * rock, 0, 0), 'chest': (1.0 * s, 0, 0),
        'neck': (-1.0 * rock, 0, 0), 'head': (-2 - 1.5 * rock, 0, (2 if walking else 5) * s),
        'hips_loc': (0, 0, (SIT_HIP + THIGH_RADIUS) * k + up - j['hips'].z),
    }
    base.astride(pose, j, Vector((0.34, -0.12, 0.23)) * k, Vector((0.34, -0.06, -0.02)) * k, up, bones=BONES)
    for side, sgn in (('L', 1), ('R', -1)):
        base.reach(pose, j, f'upper_arm.{side}', f'forearm.{side}',
                   Vector((0.085 * sgn, -0.27, 0.53)) * k + Vector((0, 0, up)), (sgn, 0.2, -0.6), BONES)
    pose['skirt.L'] = pose['skirt.R'] = (RIDE_SKIRT, 0, 0)
    return _beard(pose, p * 2 if walking else p, sway=1.6 if walking else 0.6)


def clips(height, joints, instrument=None):
    table = {
        'idle': (2.6, pose_idle),
        'walk': (base.gait_seconds(height, base.WALK_PACE, 22, joints), pose_walk),
        'run': (base.gait_seconds(height, base.RUN_PACE, 34, joints) * 1.08, pose_run),
        'talk': (2.0, pose_talk),
        'hide': (2.0, pose_hide),
        'fight': (1.2, pose_fight),
        'sit': (3.2, pose_sit),
        'play': (TUNE, lambda p, j: pose_play(p, j, instrument)),
        'sleep': (base.SLEEP_SECONDS, pose_sleep),
        'lie': (base.LIE_SECONDS, pose_lie),
    }
    return {name: (seconds, _skirted(fn)) for name, (seconds, fn) in table.items()}
