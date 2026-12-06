"""The dwarves' instruments (#107), run inside Blender: our own plain low-poly designs.

Each is built where it is held while its player sits (dwarf_rig.py's places, metres at 1.35 m),
then carried back to the rest pose through the bone it rides on, so it joins the dwarf's own mesh
and is weighted to one bone: `instrument`, or `instrument.bow` for what the right hand draws.
Those bones are scaled to nothing in every clip but `play`. At rest an instrument must stay
between his soles and the top of his hood: the site sizes a model from its rest pose.
"""

import math

import bmesh
from mathutils import Matrix, Vector

import dwarf_rig as rig
import lowpoly as lp

V = Vector


def _materials():
    return {
        'gold': lp.material('harp_gold', '#d8aa3a', roughness=0.3, metallic=0.75),
        'string': lp.material('string', '#ece2c4', roughness=0.5),
        'wood': lp.material('instrument_wood', '#a4602a', roughness=0.45),
        'deep': lp.material('instrument_deep', '#6e3418', roughness=0.45),
        'black': lp.material('instrument_black', '#1e1714', roughness=0.4),
        'pale': lp.material('instrument_pale', '#d8b878', roughness=0.5),
        'skin': lp.material('drum_skin', '#e6d6b4'),
        'cord': lp.material('drum_cord', '#4a3424'),
        'silver': lp.material('instrument_silver', '#cfd4dc', roughness=0.3, metallic=0.7),
    }


def _rod(a, b, r, r2=None, sides=6):
    return lp.limb(a, b, [r, r if r2 is None else r2], sides=sides)


def _chain(points, r, sides=6):
    return [_rod(a, b, r, sides=sides) for a, b in zip(points, points[1:])]


def harp(m):
    """A golden lap harp: a soundbox rising to his right shoulder, a pillar, a curved neck."""
    foot = V((0.03, -0.28, 0.43))
    shoulder = V((-0.17, -0.25, 0.80))
    head = V((0.19, -0.28, 0.87))
    neck = [shoulder, V((-0.08, -0.265, 0.775)), V((0.03, -0.275, 0.80)), V((0.12, -0.28, 0.865)), head]
    parts = [(_rod(foot, shoulder, 0.03, 0.02), 'gold'), (_rod(foot, head, 0.017), 'gold')]
    parts += [(bm, 'gold') for bm in _chain(neck, 0.02)]
    parts += [(lp.blob(head, (0.03, 0.026, 0.03), subdiv=1), 'gold'), (lp.blob(foot, (0.035, 0.032, 0.026), subdiv=1), 'gold')]
    for i in range(1, 7):
        f = i / 7
        low = foot.lerp(shoulder, f)
        x = low.x
        a, b = next((a, b) for a, b in zip(neck, neck[1:]) if a.x <= x <= b.x)
        high = a.lerp(b, (x - a.x) / (b.x - a.x))
        parts.append((_rod(low, high, 0.0035, sides=4), 'string'))
    return parts, []


def _body(centre, axis, across, length, half_width, depth, waist=0.62):
    """A fiddle or viol body: a flat figure-of-eight along `axis`, `across` its width."""
    axis, across = V(axis).normalized(), V(across).normalized()
    across = (across - axis * across.dot(axis)).normalized()
    thick = axis.cross(across)
    shape = [(-0.5, 0.45), (-0.40, 0.92), (-0.24, 1.0), (-0.08, waist), (0.05, waist * 0.98), (0.2, 0.8),
             (0.36, 0.74), (0.5, 0.34)]
    rings = [(V(centre) + axis * (s * length), half_width * w, depth / 2) for s, w in shape]
    return lp.loft(rings, sides=10, u=across, v=thick)


def fiddle(m):
    n = rig.FIDDLE_NECK
    at = rig.FIDDLE_AT
    across = n.cross(V((0, 0, 1))).normalized()
    body = at - n * 0.015
    top = at + V((0, 0, 0.022))
    parts = [(_body(body, n, across, 0.2, 0.058, 0.034), 'wood'),
             (_rod(body + n * 0.095, body + n * 0.215, 0.013, 0.011), 'deep'),
             (lp.blob(body + n * 0.232, (0.018, 0.018, 0.018), subdiv=1), 'deep'),
             (_rod(top - n * 0.05, top + n * 0.16, 0.006, sides=4), 'black'),
             (_rod(body - n * 0.1 + V((0, 0, 0.02)), body - n * 0.045 + V((0, 0, 0.022)), 0.015, 0.01), 'black')]
    bow_at = at + V((0, 0, 0.032))
    b = rig.FIDDLE_BOW
    frog = bow_at - b * 0.12
    bow = [(_rod(frog - b * 0.015, frog + b * 0.27, 0.007, 0.005, sides=5), 'deep'),
           (_rod(frog + V((0, 0, -0.014)), frog + b * 0.265 + V((0, 0, -0.006)), 0.0035, sides=4), 'string'),
           (lp.box(frog + V((0, 0, -0.006)), (0.022, 0.022, 0.022)), 'black')]
    return parts, bow


def viol(m):
    """As big as its player, near enough: it stands on its pin between his knees."""
    foot, top = rig.VIOL_FOOT, rig.VIOL_NECK_TOP
    axis = (top - foot).normalized()
    body = foot + axis * 0.27
    front = V((0, -1, 0)) - axis * axis.dot(V((0, -1, 0)))
    front.normalize()
    parts = [(_body(body, axis, (1, 0, 0), 0.50, 0.135, 0.085), 'wood'),
             (_rod(body + axis * 0.24, top, 0.024, 0.019), 'deep'),
             (lp.blob(top + axis * 0.025, (0.034, 0.03, 0.036), subdiv=1), 'deep'),
             (_rod(foot - axis * 0.1, foot + axis * 0.03, 0.008, 0.011), 'black'),
             (_rod(body - axis * 0.17 + front * 0.047, top + front * 0.018, 0.009, sides=4), 'string'),
             (lp.box(body - axis * 0.05 + front * 0.05, (0.08, 0.018, 0.018)), 'pale'),
             (_rod(body - axis * 0.23 + front * 0.04, body - axis * 0.12 + front * 0.052, 0.022, 0.014), 'black')]
    for sgn in (1, -1):
        parts.append((lp.box(body + V((0.065 * sgn, 0, 0.0)) + front * 0.044, (0.012, 0.008, 0.09)), 'black'))
        parts.append((_rod(top - axis * 0.02, top - axis * 0.02 + V((0.05 * sgn, 0, 0)), 0.008, sides=5), 'black'))
    frog = rig.VIOL_BOW_AT + V((-0.135, 0, 0))
    bow = [(_rod(frog + V((-0.02, 0, 0.012)), frog + V((0.31, 0, 0.006)), 0.008, 0.006, sides=5), 'deep'),
           (_rod(frog + V((0, 0, -0.01)), frog + V((0.305, 0, -0.004)), 0.0045, sides=4), 'string'),
           (lp.box(frog, (0.026, 0.024, 0.028)), 'black')]
    return parts, bow


def flute(m):
    """Side-blown, out to his right."""
    mouth, end = V((0.04, -0.138, 0.907)), V((-0.31, -0.175, 0.89))
    parts = [(_rod(mouth, end, 0.014), 'pale'), (_rod(mouth, mouth.lerp(end, 0.04), 0.017), 'silver'),
             (_rod(end.lerp(mouth, 0.05), end, 0.018), 'silver')]
    for i in range(5):
        parts.append((lp.blob(mouth.lerp(end, 0.4 + 0.1 * i) + V((0, -0.002, 0.012)), (0.006, 0.006, 0.004), subdiv=1),
                      'black'))
    return parts, []


def clarinet(m):
    mouth, bell = V((0.0, -0.128, 0.90)), V((0.0, -0.395, 0.60))
    axis = (bell - mouth).normalized()
    parts = [(_rod(mouth, mouth + axis * 0.05, 0.008, 0.015), 'black'),
             (_rod(mouth + axis * 0.05, bell - axis * 0.07, 0.019), 'black'),
             (lp.limb(bell - axis * 0.07, bell, [0.019, 0.026, 0.046], sides=8), 'black')]
    for f in (0.17, 0.52, 0.8):
        parts.append((_rod(mouth.lerp(bell, f), mouth.lerp(bell, f + 0.025), 0.022), 'silver'))
    for i in range(5):
        parts.append((lp.blob(mouth.lerp(bell, 0.27 + 0.12 * i) + V((0, -0.017, 0.012)), (0.008, 0.008, 0.008),
                              subdiv=1), 'silver'))
    return parts, []


def drum(m):
    """A round drum on his knees, its head tipped towards him."""
    c = V((0.0, -0.385, 0.50))
    up = V((0, 0.2, 1)).normalized()
    low, high = c - up * 0.085, c + up * 0.07
    parts = [(lp.limb(low, high, [0.15, 0.175, 0.175, 0.16], sides=12), 'deep'),
             (_rod(high - up * 0.006, high + up * 0.01, 0.168, sides=12), 'cord'),
             (_rod(low - up * 0.008, low + up * 0.006, 0.158, sides=12), 'cord'),
             (_rod(high + up * 0.009, high + up * 0.015, 0.152, sides=12), 'skin')]
    side = V((1, 0, 0))
    over = up.cross(side).normalized()
    for k in range(10):
        a, b = 2 * math.pi * k / 10, 2 * math.pi * (k + 0.5) / 10
        parts.append((_rod(high + (side * math.cos(a) + over * math.sin(a)) * 0.172,
                           low + (side * math.cos(b) + over * math.sin(b)) * 0.164, 0.005, sides=4), 'pale'))
    return parts, []


MAKE = {'harp': harp, 'fiddle': fiddle, 'viol': viol, 'flute': flute, 'clarinet': clarinet, 'drum': drum}


def parts_for(instrument, joints, bones):
    """The instrument's parts (lowpoly.Part), at rest, each weighted wholly to its bone."""
    m = _materials()
    k = joints['hips'].z / 0.62
    body, bow = MAKE[instrument](m)
    # as it is held when the `play` loop starts
    pose = rig.pose_play(0.0, joints, instrument)
    out = []
    for bone, pieces in (('instrument', body), ('instrument.bow', bow)):
        if not pieces:
            continue
        head = joints[bones[bone][0]]
        # where the bone it rides on has taken it by then, to be undone
        at, turn = rig.base.placed(pose, joints, bones[bone][2], bones)
        held = at + turn @ (head - joints[bones[bones[bone][2]][0]])
        back = Matrix.Translation(head) @ turn.inverted().to_4x4() @ Matrix.Translation(-held) @ Matrix.Scale(k, 4)
        for i, (bm, mat) in enumerate(pieces):
            bmesh.ops.transform(bm, matrix=back, verts=bm.verts)
            out.append(lp.Part(f'{bone}{i}', bm, m[mat], bone))
    return out
