"""The shared hobbit rig and its clips (#21), run inside Blender.

One skeleton for every hobbit (Bilbo, Déagol, young Sméagol): sixteen bones, placed from a
character's joints, and the base clip set the diorama plays (docs/MODELS.md, "Clips"):
idle, walk, run, talk, hide, fight, sit, sleep, lie (and `hang`, which a model adds where its scene
needs it). Every clip is made from a pose function of the cycle's
phase (0 -> 1), keyed on every frame, so it loops exactly and stays in place (no root motion).

Lying down (#257): `sleep` and `lie`. From The Hobbit: Bilbo sleeps on a straw bed with the
company in Beorn's hall (chapter 7). The book gives no posture, so these are our own: asleep
curled on the right side, knees drawn up, breathing slowly; laid out flat on the back.

Angles are degrees about the armature's own axes (Z up, the figure facing -Y):
  rx > 0  tips an upward bone (spine, head) forward, and swings a downward bone (leg, arm)
          backward; a foot (pointing forward) turns its toes down
  ry      rolls sideways: rx/ry/rz are applied in that order
  rz > 0  turns towards the figure's left (+X)
"""

import math

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

FPS = 30

# Walk and run are made at the gait pace the site expects (GAIT_PACE in src/scene/modelClips.ts):
# 0.8 and 2.0 figure heights per second. A hobbit's short legs take quick steps to get there.
WALK_PACE = 0.8
RUN_PACE = 2.0

# Sitting (docs/MODELS.md, "Seats"): the height of the underside of his seated hips and thighs
# above his soles, in metres at 1.05 m: what touches the seat. The site's copy, as a fraction of
# the figure's height, is SIT_HIP in src/scene/seats.ts (tests/seats.test.ts holds them together).
SIT_HIP = 0.207
THIGH_RADIUS = 0.058  # from the hip joint down to that underside (bilbo.py's breeches)


def joints_for(height=1.05):
    """Joint positions for a hobbit of `height` metres (Bilbo's proportions, scaled)."""
    k = height / 1.05
    j = {
        'hips': (0, 0, 0.47), 'spine': (0, 0, 0.56), 'chest': (0, 0, 0.68), 'neck': (0, 0, 0.79),
        'head': (0, 0, 0.845), 'head_top': (0, 0, 1.02),
        'shoulder.L': (0.145, 0, 0.755), 'elbow.L': (0.17, 0.005, 0.60), 'wrist.L': (0.185, -0.005, 0.475),
        'hand_tip.L': (0.19, -0.01, 0.40),
        'hip.L': (0.065, 0, 0.47), 'knee.L': (0.065, -0.005, 0.27), 'ankle.L': (0.065, 0.005, 0.065),
        'toe.L': (0.07, -0.135, 0.02),
    }
    for name in [n for n in j if n.endswith('.L')]:
        x, y, z = j[name]
        j[name[:-2] + '.R'] = (-x, y, z)
    return {n: Vector(p) * k for n, p in j.items()}


# bone: (head joint, tail joint, parent)
BONES = {
    'hips': ('hips', 'spine', None),
    'spine': ('spine', 'chest', 'hips'),
    'chest': ('chest', 'neck', 'spine'),
    'neck': ('neck', 'head', 'chest'),
    'head': ('head', 'head_top', 'neck'),
}
for _s in ('L', 'R'):
    BONES.update({
        f'upper_arm.{_s}': (f'shoulder.{_s}', f'elbow.{_s}', 'chest'),
        f'forearm.{_s}': (f'elbow.{_s}', f'wrist.{_s}', f'upper_arm.{_s}'),
        f'hand.{_s}': (f'wrist.{_s}', f'hand_tip.{_s}', f'forearm.{_s}'),
        f'thigh.{_s}': (f'hip.{_s}', f'knee.{_s}', 'hips'),
        f'shin.{_s}': (f'knee.{_s}', f'ankle.{_s}', f'thigh.{_s}'),
        f'foot.{_s}': (f'ankle.{_s}', f'toe.{_s}', f'shin.{_s}'),
    })


def build_armature(name, joints, bones=None):
    """The armature object, from `bones` (default: the hobbit's BONES) at `joints`."""
    bones = BONES if bones is None else bones
    data = bpy.data.armatures.new(name + '-rig')
    arm = bpy.data.objects.new(name + '-rig', data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for bone, (h, t, parent) in bones.items():
        eb = data.edit_bones.new(bone)
        eb.head = joints[h]
        eb.tail = joints[t]
        eb.roll = 0
        if parent:
            eb.parent = data.edit_bones[parent]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def bind(mesh_obj, arm):
    """Skin the mesh to the armature with the vertex groups it already has."""
    mesh_obj.parent = arm
    mod = mesh_obj.modifiers.new('rig', 'ARMATURE')
    mod.object = arm


# --- poses -------------------------------------------------------------------------------

def _turn(v):
    """A pose value as a rotation about the armature's axes: (rx, ry, rz) degrees, a Quaternion, or none."""
    if v is None:
        return Matrix.Identity(3)
    if isinstance(v, Quaternion):
        return v.to_matrix()
    return Euler([math.radians(a) for a in v], 'XYZ').to_matrix()


# the bones whose place a clip keys (by `hips_loc`): a figure's hips, and the dragon's root (#266)
ROOTS = ('hips', 'body')


def _apply(arm, pose):
    """Set every pose bone from a pose dict: bone -> a turn (see `_turn`); 'hips_loc' -> (x, y, z) m."""
    for pb in arm.pose.bones:
        rest = pb.bone.matrix_local.to_3x3()
        r = _turn(pose.get(pb.name))
        local = rest.inverted() @ r @ rest
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = local.to_quaternion()
        if pb.name in ROOTS:
            pb.location = rest.inverted() @ Vector(pose.get('hips_loc', (0, 0, 0)))
        else:
            pb.location = (0, 0, 0)


def _flat_foot(thigh, shin, toe=0.0):
    """The foot's own angle that keeps it at `toe` degrees from flat, given the leg above it."""
    return -(thigh + shin) + toe


def _leg(pose, side, thigh, knee, toe=0.0, spread=0.0):
    pose[f'thigh.{side}'] = (thigh, spread, 0)
    pose[f'shin.{side}'] = (knee, 0, 0)
    pose[f'foot.{side}'] = (_flat_foot(thigh, knee, toe), 0, 0)


def _arm(pose, side, swing, elbow, out=0.0, twist=0.0, wrist=0.0):
    """Arm forward by `swing` degrees, elbow bent forward by `elbow`, `out` away from the body."""
    sign = -1 if side == 'L' else 1
    pose[f'upper_arm.{side}'] = (-swing, sign * out, twist)
    pose[f'forearm.{side}'] = (-elbow, 0, 0)
    pose[f'hand.{side}'] = (-wrist, 0, 0)


def _tau(p):
    return 2 * math.pi * p


def leg_length(joints):
    return (joints['hip.L'] - joints['knee.L']).length + (joints['knee.L'] - joints['ankle.L']).length


def pose_idle(p, j):
    """Standing at ease, hands folded on a comfortable middle, breathing."""
    s = math.sin(_tau(p))
    pose = {
        'spine': (-1.5, 0, 0), 'chest': (1.2 * s, 0, 0),
        'neck': (0, 0, 0), 'head': (-2 + 1.5 * math.sin(_tau(p) + 1), 0, 4 * math.sin(_tau(p) * 1)),
        'hips_loc': (0, 0, -0.002 * s),
    }
    _leg(pose, 'L', 0, 0, spread=-2)
    _leg(pose, 'R', 0, 0, spread=2)
    _arm(pose, 'L', 24 + s, 72, out=6, twist=-42, wrist=10)
    _arm(pose, 'R', 24 + s, 72, out=6, twist=42, wrist=10)
    return pose


def _gait(p, j, amp, knee_swing, knee_stance, lean, arm_amp, elbow, bob, flight=0.0):
    s, c = math.sin(_tau(p)), math.cos(_tau(p))
    pose = {}
    for side, ph in (('L', 0.0), ('R', 0.5)):
        ss = math.sin(_tau(p + ph))
        cc = math.cos(_tau(p + ph))
        thigh = -amp * ss                       # forward at ss = 1
        knee = knee_stance + knee_swing * max(0.0, cc) ** 1.5   # bent most mid-swing
        toe = -12 * ss if ss > 0 else 14 * -ss  # heel strike toes up, push-off toes down
        _leg(pose, side, thigh, knee, toe=toe if abs(cc) < 0.9 else toe * 0.3)
        # arms swing against the legs
        _arm(pose, side, -arm_amp * ss, elbow + 0.25 * elbow * max(0.0, -ss), out=5)
    ll = leg_length(j)
    drop = ll * (1 - math.cos(math.radians(amp))) * 0.8
    pose['hips_loc'] = (0, 0, -drop * 0.5 + drop * 0.5 * math.cos(_tau(2 * p)) - bob + flight * abs(math.cos(_tau(2 * p))))
    pose['hips'] = (0, 0, 5 * s)
    pose['spine'] = (lean, 0, -3 * s)
    pose['chest'] = (0, 0, -4 * s)
    pose['head'] = (-lean * 0.6, 0, 2 * s)
    return pose


def pose_walk(p, j):
    return _gait(p, j, amp=21, knee_swing=32, knee_stance=4, lean=3, arm_amp=14, elbow=14, bob=0.0)


def pose_run(p, j):
    return _gait(p, j, amp=36, knee_swing=75, knee_stance=14, lean=12, arm_amp=32, elbow=80,
                 bob=0.02, flight=0.012)


def pose_talk(p, j):
    """Talking with one hand: a nod, a gesture, the other hand on the waistcoat."""
    s = math.sin(_tau(p))
    s2 = math.sin(_tau(2 * p) + 0.6)
    pose = {
        'spine': (-1, 0, 3 * s), 'chest': (0, 0, 4 * s),
        'neck': (2 * s2, 0, 0), 'head': (3 * s2, 2 * s, 6 * s),
    }
    _leg(pose, 'L', 0, 0, spread=-3)
    _leg(pose, 'R', 4, 6, spread=3)
    _arm(pose, 'L', 24, 72, out=6, twist=-42, wrist=10)
    _arm(pose, 'R', 28 + 10 * s2, 70 + 15 * s, out=12 + 4 * s, twist=-20 * s, wrist=-15 + 10 * s2)
    return pose


def _crouch_hips(j, thigh_fwd, knee):
    a = math.radians(thigh_fwd)
    b = math.radians(knee - thigh_fwd)  # the shin's angle back from vertical
    l1 = (j['hip.L'] - j['knee.L']).length
    l2 = (j['knee.L'] - j['ankle.L']).length
    drop = (l1 + l2) - (l1 * math.cos(a) + l2 * math.cos(b))
    shift = l1 * math.sin(a) - l2 * math.sin(b)  # how far forward the ankle ends up
    return drop, shift


def pose_hide(p, j):
    """Crouched low, small and still, peering ahead, breathing quickly."""
    s = math.sin(_tau(2 * p))
    drop, shift = _crouch_hips(j, 62, 112)
    pose = {
        'hips_loc': (0, shift, -drop + 0.002 * s),
        'hips': (10, 0, 0),
        'spine': (22, 0, 0), 'chest': (10 + s, 0, 0),
        'neck': (-14, 0, 0), 'head': (-16, 0, 6 * math.sin(_tau(p))),
    }
    # thigh angles are relative to the hips, tipped 10 degrees; the feet make up for it too
    _leg(pose, 'L', -62 - 10, 112, toe=-10, spread=-6)
    _leg(pose, 'R', -62 - 10, 112, toe=-10, spread=6)
    _arm(pose, 'L', 30, 70, out=8, twist=-10, wrist=10)
    _arm(pose, 'R', 30, 70, out=8, twist=10, wrist=10)
    return pose


def pose_fight(p, j):
    """Braced, then a quick jab forward with the right hand, and back."""
    jab = max(0.0, math.sin(_tau(p))) ** 2
    s = math.sin(_tau(p))
    pose = {
        'hips_loc': (0, 0.01, -0.035 - 0.01 * jab),
        'hips': (0, 0, 18 - 8 * jab),
        'spine': (8 + 6 * jab, 0, -6 - 10 * jab), 'chest': (2, 0, -8 - 10 * jab),
        'neck': (-4, 0, 6 + 8 * jab), 'head': (-6, 0, 6 + 6 * jab),
    }
    _leg(pose, 'L', -26, 34, spread=-6)
    _leg(pose, 'R', 18, 20, spread=6)
    _arm(pose, 'R', 35 + 50 * jab, 85 - 70 * jab, out=10, twist=0, wrist=10 * jab)
    _arm(pose, 'L', 30 + 4 * s, 80, out=14, twist=-10)
    return pose


# --- reaching: where a pose puts a bone, and the turns that put a hand or foot somewhere -----

def placed(pose, joints, bone, bones=BONES):
    """(head position, turn from rest) of `bone` as `pose` leaves it, in the armature's space."""
    head, _, parent = bones[bone]
    if parent is None:
        return joints[head] + Vector(pose.get('hips_loc', (0, 0, 0))), _turn(pose.get(bone))
    at, turn = placed(pose, joints, parent, bones)
    return at + turn @ (joints[head] - joints[bones[parent][0]]), turn @ _turn(pose.get(bone))


def reach(pose, joints, upper, lower, target, pole, bones=BONES):
    """Bend the two bones `upper` and `lower` so `lower` ends at `target`, the joint between them
    bulging towards `pole`. Out of reach, they point straight at it."""
    root, _ = placed(pose, joints, upper, bones)
    _, above = placed(pose, joints, bones[upper][2], bones)
    a = joints[bones[upper][1]] - joints[bones[upper][0]]
    b = joints[bones[lower][1]] - joints[bones[lower][0]]
    to = Vector(target) - root
    d = max(abs(a.length - b.length) + 1e-4, min(to.length, a.length + b.length - 1e-4))
    u = to.normalized()
    along = (a.length ** 2 - b.length ** 2 + d ** 2) / (2 * d)
    out = Vector(pole) - u * Vector(pole).dot(u)
    joint = root + u * along + out.normalized() * math.sqrt(max(0.0, a.length ** 2 - along ** 2))
    pose[upper] = a.rotation_difference(above.inverted() @ (joint - root))
    _, turn = placed(pose, joints, upper, bones)
    pose[lower] = b.rotation_difference(turn.inverted() @ (root + u * d - joint))


def hold(pose, joints, bone, turn=None, bones=BONES):
    """Turn `bone` so that it stands `turn` from its rest in the armature's space (none: as at rest)."""
    _, above = placed(pose, joints, bones[bone][2], bones)
    pose[bone] = (above.inverted() @ (_turn(turn))).to_quaternion()


def seat(pose, joints, height, radius, spread=1.0, forward=0.0, bones=BONES):
    """Sit: the underside of the hips `height` above the soles and over the origin, feet flat on
    the floor a thigh's length in front. `spread` widens the knees, `forward` moves the feet on."""
    pose['hips_loc'] = (0, 0, height + radius - joints['hips'].z)
    thigh = (joints['hip.L'] - joints['knee.L']).length
    for side, sgn in (('L', 1), ('R', -1)):
        ankle = joints[f'ankle.{side}']
        reach(pose, joints, f'thigh.{side}', f'shin.{side}', (ankle.x * spread, -thigh - forward, ankle.z),
              (sgn * (spread - 1), -1, 1), bones)
        hold(pose, joints, f'foot.{side}', bones=bones)


def pose_sit(p, j):
    """Sitting, hands folded in his lap, breathing, looking about him."""
    s = math.sin(_tau(p))
    k = j['hips'].z / 0.47
    pose = {
        'spine': (-2, 0, 0), 'chest': (1.2 * s, 0, 0),
        'neck': (0, 0, 0), 'head': (-1 + 1.5 * math.sin(_tau(p) + 1), 0, 6 * s),
    }
    seat(pose, j, SIT_HIP * k, THIGH_RADIUS * k)
    for side, sgn in (('L', 1), ('R', -1)):
        reach(pose, j, f'upper_arm.{side}', f'forearm.{side}',
              (0.045 * sgn * k, -0.13 * k, (SIT_HIP + 0.14) * k), (sgn, 0.4, -0.2))
    return pose


# --- lying down: asleep, or laid out (docs/MODELS.md, "Clips") -------------------------------
#
# Arms and legs are posed on the upright body and the whole of it is then tipped over at the
# hips, head behind (+Y). `settle` (in `make_clips`) puts what touches the bed at the ground and
# the middle of the trunk over the origin.

SLEEP_SECONDS = 2.0      # one breath
LIE_SECONDS = 2 / FPS    # one pose
ON_BACK = (-90, 0, 0)
ON_SIDE = (-90, -80, 0)  # rolled onto the right side


def breath(p):
    """In and out once a loop, empty at its start: 0 -> 1 -> 0."""
    return (1 - math.cos(_tau(p))) / 2


def curled(p):
    """The trunk and legs of one asleep on the side, knees drawn up and chin down; arms to follow."""
    b = breath(p)
    pose = {
        'spine': (10 - 1.5 * b, 0, 0), 'chest': (10 - 4 * b, 0, 0),
        'neck': (6 + b, 0, 0), 'head': (8 + b, 0, 0),
    }
    _leg(pose, 'L', -62, 88, toe=-12, spread=-1)   # the upper knee drawn further
    _leg(pose, 'R', -46, 70, toe=-12, spread=1)
    return pose


def straight():
    """The trunk and legs of one laid out: straight, heels together; arms to follow."""
    pose = {'spine': (0, 0, 0), 'chest': (0, 0, 0), 'neck': (4, 0, 0), 'head': (8, 0, 0)}
    _leg(pose, 'L', 0, 0, toe=-8, spread=-1)
    _leg(pose, 'R', 0, 0, toe=-8, spread=1)
    return pose


def pose_sleep(p, j):
    """Curled on the side, both hands drawn up before the face."""
    pose = curled(p)
    k = j['hips'].z / 0.47
    for side, sgn, at in (('L', 1, (0.03, -0.17, 0.70)), ('R', -1, (-0.06, -0.15, 0.78))):
        reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', Vector(at) * k, (sgn, 0.2, -0.6))
    pose['hips'] = ON_SIDE
    return pose


def pose_lie(p, j):
    """On the back, hands folded on the breast."""
    pose = straight()
    k = j['hips'].z / 0.47
    for side, sgn in (('L', 1), ('R', -1)):
        reach(pose, j, f'upper_arm.{side}', f'forearm.{side}',
              Vector((0.035 * sgn, -0.145, 0.64 + 0.012 * sgn)) * k, (sgn, 0.1, -0.5))
    pose['hips'] = ON_BACK
    return pose


# --- hanging on (#404): `hang` ------------------------------------------------------------------
#
# From The Hobbit, chapter 6: Bilbo catches Dori's legs as the eagle lifts them, and is borne off
# dangling. Both fists are over his head, his weight hangs straight under them, his legs loose.
# The whole of him swings a little about the line through his fists, so the fists stay where the
# staging puts them. Not in `clips`: `table['hang'] = (HANG_SECONDS, pose_hang)` for a model that
# needs it (bilbo.py).

HANG_SECONDS = 2.4
HANG_WRIST = (0.135, -0.01, 1.03)   # each wrist, the left's (metres at 1.05 m): just over his head
HANG_GRIP = 1.065                   # the height of the fists, which he swings about


def pose_hang(p, j, wrist=HANG_WRIST, grip_z=HANG_GRIP, k=None, sway=3.5):
    """Hanging from both hands, head tipped up, legs trailing, swaying. Another body says where its
    own wrists and fists go (`wrist`, `grip_z`, in its metres with `k` 1) and how far it swings."""
    k = j['hips'].z / 0.47 if k is None else k
    lag = math.sin(_tau(p) - 1.0) * (sway / 3.5)   # the legs follow the body
    pose = {'spine': (-2, 0, 0), 'chest': (-2, 0, 0), 'neck': (-4, 0, 0), 'head': (-9, 0, 0)}
    for side, sgn in (('L', 1), ('R', -1)):
        x, y, z = wrist
        reach(pose, j, f'upper_arm.{side}', f'forearm.{side}', Vector((x * sgn, y, z)) * k, (sgn, -0.3, 0))
    _leg(pose, 'L', -16 + 4 * lag, 34 + 5 * lag, toe=30, spread=-3)
    _leg(pose, 'R', 2 + 3 * lag, 18 + 3 * lag, toe=34, spread=3)
    swing = sway * math.sin(_tau(p))
    grip = Vector((0, wrist[1], grip_z)) * k
    pose['hips'] = (swing, 0, 0)
    pose['hips_loc'] = grip + _turn(pose['hips']) @ (j['hips'] - grip) - j['hips']
    return pose


# --- riding (#339): `ride` and `ride-walk` --------------------------------------------------------
#
# Astride a pony or a horse: the seat where `sit` puts it (so a saddle's `y` is the same), a leg
# down each flank, knees out round the barrel, the hands low in front on the reins. `ride` breathes
# at a halt; `ride-walk` is one cycle of the pony's own walk (ponies.py), the rider rising and
# settling with its back. No model of a figure carries them: ride.py writes them into a file of
# their own for each rig, and the site adds them to the rider's.

RIDE_SECONDS = 3.0
RIDE_WALK_SECONDS = 1.0     # the pony's walk, to the frame


def rise(p, walking, lift):
    """How high the seat is above its place at `p`: with the pony's back when it walks."""
    return lift * math.sin(_tau(2 * p + 0.25)) if walking else 0.0


def astride(pose, joints, knee, ankle, up=0.0, toe=8.0, bones=BONES):
    """A leg down each side: each knee towards `knee` and each ankle at `ankle` (the left's, in
    the rig's metres), `up` higher with the seat; the toes a little down."""
    for side, sgn in (('L', 1), ('R', -1)):
        hip = joints[f'hip.{side}'] + Vector(pose.get('hips_loc', (0, 0, 0)))
        bend = Vector((knee[0] * sgn, knee[1], knee[2] + up)) - hip
        reach(pose, joints, f'thigh.{side}', f'shin.{side}', (ankle[0] * sgn, ankle[1], ankle[2] + up), bend, bones)
        hold(pose, joints, f'foot.{side}', turn=(toe, 0, 0), bones=bones)


def pose_ride(p, j, walking=False):
    s = math.sin(_tau(p))
    k = j['hips'].z / 0.47
    up = rise(p, walking, 0.014 * k)
    rock = math.sin(_tau(2 * p)) if walking else 0.0
    pose = {
        'spine': (3 + 1.5 * rock, 0, 0), 'chest': (1.0 * s, 0, 0),
        'neck': (-1.0 * rock, 0, 0), 'head': (-2 - 1.5 * rock, 0, (2 if walking else 6) * s),
        'hips_loc': (0, 0, (SIT_HIP + THIGH_RADIUS) * k + up - j['hips'].z),
    }
    astride(pose, j, Vector((0.25, -0.11, 0.18)) * k, Vector((0.255, -0.05, -0.03)) * k, up)
    for side, sgn in (('L', 1), ('R', -1)):
        reach(pose, j, f'upper_arm.{side}', f'forearm.{side}',
              Vector((0.06 * sgn, -0.19, SIT_HIP + 0.16)) * k + Vector((0, 0, up)), (sgn, 0.3, -0.3))
    return pose


# a bone whose name starts so is there only in that one clip: scaled to nothing in every other
HELD_ONLY = {'instrument': 'play', 'branch': 'fight', 'sword': 'fight', 'flame': ('fight', 'fly-fire')}
# bones named whole, for a name too short to match by prefix (Bard's bow, its string and its arrow)
HELD_EXACT = {'bow': 'fight', 'bow_string': 'fight', 'bow_arrow': 'fight',
              'prop_string': ('idle', 'talk'),   # Thorin's bow at rest: its string is straight (#301)
              # Gandalf's casket at the parley: shut, then open on the stone as he talks (#302)
              'casket_shut': ('idle', 'walk'), 'casket_open': 'talk', 'casket_stone': 'talk',
              'blanket': 'sit'}   # round Bilbo where he sits alone (#305)


def held_only(bone):
    """The clips a held thing's bone is seen in (one, or a tuple of them), or none for the body."""
    clips = HELD_EXACT.get(bone) or next((c for prefix, c in HELD_ONLY.items() if bone.startswith(prefix)), ())
    return (clips,) if isinstance(clips, str) else clips


# what `settle` takes the middle of: not the arms, nor what hangs or is carried
_TRUNK = ('hips', 'spine', 'chest', 'neck', 'head', 'thigh', 'shin', 'foot')


def settle(arm, fn, joints, trunk_bones=_TRUNK):
    """`fn`, a lying pose, moved so that its first frame rests on the ground with the middle of
    the trunk over the origin. One move for the whole clip, so a breath stays a breath."""
    mesh = next(o for o in arm.children if o.type == 'MESH')
    _apply(arm, fn(0.0, joints))
    for pb in arm.pose.bones:
        pb.scale = (0, 0, 0) if held_only(pb.name) else (1, fn(0.0, joints).get('stretch', {}).get(pb.name, 1), 1)
    bpy.context.view_layer.update()
    seen = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    to_rig = arm.matrix_world.inverted() @ seen.matrix_world
    posed = seen.to_mesh()
    names = [g.name for g in mesh.vertex_groups]
    low, trunk = [], []
    for v in posed.vertices:
        groups = mesh.data.vertices[v.index].groups
        bone = names[max(groups, key=lambda g: g.weight).group]
        if held_only(bone):
            continue
        co = to_rig @ v.co
        low.append(co.z)
        if bone.startswith(trunk_bones):
            trunk.append(co)
    seen.to_mesh_clear()
    move = Vector((-(min(c.x for c in trunk) + max(c.x for c in trunk)) / 2,
                   -(min(c.y for c in trunk) + max(c.y for c in trunk)) / 2,
                   -min(low)))

    def settled(p, j):
        pose = fn(p, j)
        pose['hips_loc'] = Vector(pose.get('hips_loc', (0, 0, 0))) + move
        return pose
    return settled


def gait_seconds(height, pace, amp_deg, joints):  # used by every body type
    """How long one cycle (two steps) takes for the feet to keep up at `pace` heights per second."""
    stride = 2 * leg_length(joints) * math.sin(math.radians(amp_deg))  # one step, front foot to back
    return 2 * stride / (pace * height)


def clips(height, joints):
    """Clip name -> (seconds, pose function)."""
    return {
        'idle': (2.4, pose_idle),
        'walk': (gait_seconds(height, WALK_PACE, 21, joints), pose_walk),
        'run': (gait_seconds(height, RUN_PACE, 36, joints) * 1.08, pose_run),
        'talk': (2.0, pose_talk),
        'hide': (2.0, pose_hide),
        'fight': (1.2, pose_fight),
        'sit': (3.2, pose_sit),
        'sleep': (SLEEP_SECONDS, pose_sleep),
        'lie': (LIE_SECONDS, pose_lie),
    }


# --- a cloak (Bilbo travelling): two bones down the back, its swing baked into every clip ----

def cloak_joints(joints, length=1.0):
    """`joints` plus the cloak's: from between the shoulders down the back to the hem."""
    j = dict(joints)
    top, hips = joints['neck'], joints['hips']
    j['cloak'] = Vector((0, 0.09, top.z - 0.03))
    j['cloak_mid'] = Vector((0, 0.12, hips.z - 0.02))
    j['cloak_hem'] = Vector((0, 0.15, 0.1 * length))
    return j


CLOAK_BONES = dict(BONES)
CLOAK_BONES.update({
    'cloak': ('cloak', 'cloak_mid', 'chest'),
    'cloak_low': ('cloak_mid', 'cloak_hem', 'cloak'),
})

# per clip: (lean back, sway, flaps per cycle, plumb); rx > 0 swings the hanging bones back
# (billow); `plumb` is how much of the body's forward lean the cloak undoes to hang straight down
# (none in a crouch: there it lies over his back like a blanket)
_CLOAK_MOTION = {
    'idle': (0, 0.8, 1, 0.6), 'walk': (8, 3, 2, 0.6), 'run': (26, 6, 2, 0.3), 'talk': (0, 1.2, 1, 0.6),
    'hide': (0, 0.5, 1, 0.0), 'fight': (6, 2, 1, 0.6), 'sit': (0, 0.3, 1, 0.0),
    'hang': (10, 3, 1, 1.0),   # plumb from his shoulders, blown back a little by the flight
    'ride': (49, 0.8, 1, 1.0), 'ride-walk': (53, 2.5, 2, 1.0),   # over the pony's packs and rump
    # lying, it goes where his back goes: drawn round the curled legs, or flat under him
    'sleep': (-30, 0, 1, 0.0), 'lie': (-5, 0, 1, 0.0),
}


# The lower half swings half as far as the upper, except over a pony, where it turns down
# again behind the bedroll and is drawn flat and a little short (across, along, through), so it
# lies over the rump (tests/ride.test.ts measures the cloak against the pony).
_CLOAK_LOW = {'ride': -4, 'ride-walk': -2}
_CLOAK_SHORT = {'ride': (1.0, 0.85, 0.3), 'ride-walk': (1.0, 0.85, 0.3)}


def with_cloak(table):
    """The clip table with the cloak's swing added: billowing behind a run, lagging the body."""
    out = {}
    for name, (seconds, fn) in table.items():
        back, sway, flaps, plumb = _CLOAK_MOTION.get(name, (0, 1, 1, 0.6))

        low = _CLOAK_LOW.get(name, back * 0.5)

        short = _CLOAK_SHORT.get(name)

        def pose(p, j, fn=fn, back=back, sway=sway, flaps=flaps, plumb=plumb, low=low, short=short):
            pose = fn(p, j)
            # the cloak hangs from the chest: undo the body's lean so it falls plumb
            lean = sum(pose.get(b, (0, 0, 0))[0] for b in ('hips', 'spine', 'chest'))
            s = math.sin(_tau(flaps * p) + 0.4)
            pose['cloak'] = (back - lean * plumb + sway * s, 0, 0)
            pose['cloak_low'] = (low + sway * 1.4 * math.sin(_tau(flaps * p) - 0.3), 0, 0)
            if short:
                pose['stretch'] = {'cloak_low': short}
            return pose
        out[name] = (seconds, pose)
    return out


def make_clips(arm, table, joints, trunk_extra=()):
    """One action per clip in `table` (name -> (seconds, pose function)), keyed on every frame, looping exactly."""
    arm.animation_data_create()
    # lying down is settled onto the ground first, while no action is on the armature
    # `trunk_extra`: the bones a rig also has in its trunk (a dragon's body and tail)
    table = {name: (seconds, settle(arm, fn, joints, _TRUNK + tuple(trunk_extra)) if name in ('sleep', 'lie') else fn)
             for name, (seconds, fn) in table.items()}
    made = []
    for name, (seconds, fn) in table.items():
        frames = max(2, round(seconds * FPS))
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        arm.animation_data.action = action
        for f in range(frames + 1):
            pose = fn(f / frames, joints)
            _apply(arm, pose)
            for pb in arm.pose.bones:
                if pb.name in pose.get('stretch', {}):
                    # a thing made short at rest, so it never changes how big its figure is drawn,
                    # and longer along its bone in the clip that shows it (the bier's poles, #306);
                    # three numbers shape it (a cloak gathered short over a pony, #339)
                    k = pose['stretch'][pb.name]
                    pb.scale = k if isinstance(k, tuple) else (1, k, 1)
                    pb.keyframe_insert('scale', frame=f)
                pb.keyframe_insert('rotation_quaternion', frame=f)
                if pb.name in ROOTS:
                    pb.keyframe_insert('location', frame=f)
                if held_only(pb.name):
                    # an instrument is there only while it is played (Thorin's branch only while
                    # he fights with it): keyed in every clip, since a clip without the key would
                    # blend back to the rest pose's full size
                    # a pose may take a held thing away for a moment: `held_scale` {bone: 0..1}
                    k = (1 if name in held_only(pb.name) else 0) * pose.get('held_scale', {}).get(pb.name, 1)
                    pb.scale = (k, k, k)
                    pb.keyframe_insert('scale', frame=f)
                elif pb.name in pose.get('put_away', ()):
                    # the other way round: what a pose hides of the figure itself, keyed in that
                    # clip alone, so the rest pose's full size is what every other clip has.
                    # Small, not nothing: a bone on one scaled to nothing has no place of its
                    # own to be exported with, and blends into a spike
                    pb.scale = (0.05, 0.05, 0.05)
                    pb.keyframe_insert('scale', frame=f)
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, action)
        strip.name = name
        track.mute = True
        made.append((name, frames))
        for pb in arm.pose.bones:
            pb.scale = (1, 1, 1)
    arm.animation_data.action = None
    _apply(arm, {})
    for pb in arm.pose.bones:
        pb.scale = (1, 1, 1)
    return made


def export_glb(path, objects):
    """Export the character as glTF binary with the settings in docs/MODELS.md."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        use_selection=True,
        export_extras=False,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials='EXPORT',
        export_cameras=False,
        export_lights=False,
        export_skins=True,
        export_all_influences=False,
        export_def_bones=True,
        export_rest_position_armature=True,
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_force_sampling=True,
        export_frame_step=1,
        export_optimize_animation_size=True,
        export_draco_mesh_compression_enable=False,
    )
