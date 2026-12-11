"""Dáin Ironfoot, lord of the Iron Hills: the shared dwarf body (dwarves.py) dressed for war.

    blender --background --python scripts/models/blender/dain.py -- [--out <glb>]

Writes `assets/characters/dain/dain.blend` and the raw export `out/models/dain.glb`;
`npm run model:pack` then compresses it into assets/ (docs/MODELS.md).

From The Hobbit, chapter 17, which describes the dwarves of the Iron Hills: a hauberk of steel
mail to the knees, hose of fine metal mesh, a cap of iron, a round shield on the back, a short
sword, shoes of iron, a mattock in the hands, and a forked beard plaited and thrust into the belt. The book gives
Dáin nothing of his own, so these are our own choices: the red-brown of his beard, the grey of
his brows and moustache (an old lord), the gilded band of his cap and buckle, and the shape of
the mattock. Nothing from the films or series. He plays no instrument.

The mattock is skinned to its own bone in the right hand. At rest it lies forward from the hand,
so that its haft never changes how tall the site makes him; every clip turns it to where it is
held: he rests on it in `idle` and `talk`, shoulders it on the move and swings it in `fight`.
"""

import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import dwarf_rig as rig  # noqa: E402
import dwarves  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
HEIGHT = dwarves.HEIGHT

SPEC = dict(hood='#8c939b', tunic='#8c939b', trousers='#5d636b', belt='#4a3020', beard='#8a3f22',
            width=1.08, belly=0.25)

J = rig.joints_for(HEIGHT, SPEC['width'])


def _hand(s):
    return J[f'wrist.{s}'] + (J[f'hand_tip.{s}'] - J[f'wrist.{s}']) * 0.52


GRIP = _hand('R')
HAFT = 0.72        # from the grip to the far side of the head: his hand by his belt when it stands

J['mattock_grip'] = GRIP
J['mattock_foot'] = GRIP + Vector((0, -HAFT, 0))


class Dain(dwarves.Dwarf):
    def __init__(self):
        super().__init__('dain', SPEC)
        self.j = J
        self.bones = dict(rig.BONES, mattock=('mattock_grip', 'mattock_foot', 'hand.R'))
        # two finishes in all, cloth and metal, so that he is two draw calls. `lp.material` is shared
        # by name, so a name the dwarf body has already made would keep that body's finish
        metal = lambda n, c: lp.material(n, c, roughness=0.55, metallic=0.45)  # noqa: E731
        self.tunic = metal('mail', SPEC['tunic'])
        self.trousers = metal('mesh_hose', SPEC['trousers'])
        self.belt = lp.material('dain_belt', SPEC['belt'])
        self.buckle = metal('gilt', '#c9a24a')
        self.iron = metal('iron', '#6f757d')
        self.eye = lp.material('dain_eye', '#2b2018')
        self.hoar = lp.material('hoar', '#b9b2a8')
        self.boot = self.iron  # "shod with iron"

    def hauberk(self):
        """Mail from the neck to the knees, flaring a little below the belt, its hem edged."""
        def ring(z, grow=0.0):
            cy, rx, ry = self.torso_at(z)
            flare = max(0.0, 0.60 - z) * 0.24
            return ((0, cy, z), rx + flare + grow, ry + flare + grow)

        levels = [0.33, 0.41, 0.50] + [0.62 + (1.09 - 0.62) * i / 7 for i in range(8)]
        return [lp.Part('hauberk', lp.loft([ring(z) for z in levels], sides=12), self.tunic, self.tunic_weights),
                lp.Part('hem', lp.loft([ring(0.33, 0.008), ring(0.36, 0.008)], sides=12), self.iron,
                        self.tunic_weights)]

    def face(self, hc):
        parts = super().face(hc)
        for p in parts:
            if p.name in ('brow', 'moustache'):
                p.mat = self.hoar
        hair = lp.material('hair', SPEC['beard'])
        parts.append(lp.Part('hair', lp.jitter(lp.blob(hc + Vector((0, 0.045, -0.035)), (0.098, 0.075, 0.10),
                                                       subdiv=2), 0.006, 11), hair, 'head'))
        return parts

    def beard_parts(self, hc):
        """Full over the chest, then forked into two plaits that are thrust into the belt."""
        weights = lp.blend_weights([(0.68, 'spine'), (0.86, 'beard'), (1.06, 'beard'), (1.12, 'head')])
        top = hc.z - 0.03
        rings = []
        for z, rx in ((top, 0.075), (1.10, 0.11), (1.02, 0.125), (0.93, 0.115), (0.85, 0.085), (0.80, 0.045)):
            ry = rx * 0.45
            y = -0.075 - (top - z) * 0.5 if z > 1.06 else self.front_y(z) - ry * 0.55
            rings.append(((0, y, z), rx, ry))
        parts = [lp.Part('beard', lp.jitter(lp.loft(rings, sides=8), 0.007, 7), self.beard, weights)]
        for sgn in (1, -1):
            # a plait: knots one over the other, running down and apart, the last inside the belt
            for i, z in enumerate((0.86, 0.805, 0.75, 0.695, 0.645, 0.60)):
                x = sgn * (0.062 + 0.012 * min(i, 3))
                y = self.front_y(z) - (0.026 if z > 0.65 else 0.002)
                r = 0.034 - 0.0022 * i
                parts.append(lp.Part('plait', lp.blob((x, y, z), (r, r * 0.8, 0.036), subdiv=1), self.beard, weights))
        return parts

    def cap(self, hc):
        """A round iron cap with a gilded band and a small point."""
        centre = hc + Vector((0, 0.006, 0.042))
        bm = lp.blob(centre, (0.106, 0.114, 0.090), subdiv=2)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < centre.z - 0.012], context='VERTS')
        lp.solidify(bm, 0.008)
        band = lp.loft([((0, centre.y, centre.z - 0.014), 0.109, 0.117),
                        ((0, centre.y, centre.z + 0.014), 0.108, 0.116)], sides=12, cap_start=False, cap_end=False)
        lp.solidify(band, 0.008)
        point = lp.cone(centre + Vector((0, 0, 0.078)), centre + Vector((0, 0, 0.135)), 0.025, sides=6)
        return [lp.Part('cap', bm, self.iron, 'head'), lp.Part('cap_band', band, self.buckle, 'head'),
                lp.Part('cap_point', point, self.iron, 'head')]

    def shield(self):
        """A round shield slung on his back, wood within an iron rim."""
        def disc(y, depth, radius, name, mat, z=0.84):
            return lp.Part(name, lp.limb((0, y, z), (0, y + depth, z), [radius, radius * 0.96], sides=12), mat, 'chest')

        wood = lp.material('shield_face', '#6e2b22')
        return [disc(0.140, 0.026, 0.215, 'shield_rim', self.iron), disc(0.158, 0.018, 0.185, 'shield', wood),
                lp.Part('boss', lp.blob((0, 0.182, 0.84), (0.05, 0.025, 0.05), subdiv=1), self.iron, 'chest')]

    def short_sword(self):
        """In its sheath at his left hip."""
        x = self.torso_at(0.58)[1] + 0.025
        sheath = lp.material('sheath', '#3a2a1e')
        top, foot = Vector((x, -0.02, 0.60)), Vector((x + 0.07, 0.08, 0.30))
        up = (top - foot).normalized()
        return [lp.Part('sheath', lp.limb(top, foot, [0.032, 0.020], sides=6), sheath, 'hips'),
                lp.Part('guard', lp.limb(top + up * 0.01 + Vector((0, -0.045, 0)), top + up * 0.01 + Vector((0, 0.045, 0)),
                                         [0.016, 0.016], sides=5), self.buckle, 'hips'),
                lp.Part('hilt', lp.limb(top, top + up * 0.11, [0.019, 0.019], sides=6), sheath, 'hips'),
                lp.Part('pommel', lp.blob(top + up * 0.12, (0.028, 0.028, 0.028), subdiv=1), self.buckle, 'hips')]

    def mattock(self):
        wood = lp.material('haft', '#8a6238')

        def at(x, y):
            return (GRIP.x + x, GRIP.y - y, GRIP.z)

        parts = [lp.Part('haft', lp.limb(at(0, -0.05), at(0, HAFT - 0.04), [0.020, 0.019, 0.022], sides=6),
                         wood, 'mattock')]
        # the head: a long curving pick to the outer side, a broad flat blade to the other
        outline = [(0.03, HAFT - 0.085), (0.15, HAFT - 0.11), (0.165, HAFT - 0.005), (0.03, HAFT),
                   (-0.05, HAFT), (-0.15, HAFT - 0.025), (-0.25, HAFT - 0.115), (-0.13, HAFT - 0.075),
                   (-0.04, HAFT - 0.085)]
        bm = bmesh.new()
        face = bm.faces.new([bm.verts.new((GRIP.x + x, GRIP.y - y, GRIP.z - 0.024)) for x, y in outline])
        top = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.translate(bm, vec=(0, 0, 0.048),
                            verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        parts.append(lp.Part('mattock_head', bm, self.iron, 'mattock'))
        return parts

    def build(self):
        hc = Vector((0, -0.005, 1.225))
        parts = self.hauberk() + self.belt_parts()
        parts.append(lp.Part('neck', lp.limb((0, 0.015, 1.05), (0, 0.01, 1.16), [0.06, 0.058], sides=8), self.skin,
                             lp.blend_weights([(1.08, 'neck'), (1.13, 'head')])))
        parts += self.face(hc) + self.cap(hc) + self.beard_parts(hc) + self.legs() + self.arms()
        parts += self.shield() + self.short_sword() + self.mattock()
        return lp.finish(self.id, parts)


# --- the mattock in his hands ---------------------------------------------------------------

DOWN = (90, 0, 0)          # its turn: standing on its head
SHOULDERED = (-168, 0, 24) # back, a little up and out, so the head stands clear of his cap
RAISED = (-124, 0, 0)      # up and back, before the blow
STRUCK = (35, 0, 0)        # driven forward and down

# Where the standing mattock is held: before him, to his right, clear of his beard and toes.
PLANT = Vector((-0.17, -0.25, HAFT))


def _arm_to(pose, side, grip, pole, bones):
    """The hand, hanging as at rest, closed on `grip`."""
    wrist = Vector(grip) - (_hand(side) - J[f'wrist.{side}'])
    base.reach(pose, J, f'upper_arm.{side}', f'forearm.{side}', wrist, pole, bones)
    base.hold(pose, J, f'hand.{side}', bones=bones)


def leaning(fn, bones):
    """`fn`, a standing pose, with his right hand resting over the haft of the planted mattock."""
    def pose_fn(p, j):
        pose = fn(p, j)
        _arm_to(pose, 'R', PLANT, (-1, 0.4, -0.2), bones)
        base.hold(pose, j, 'mattock', DOWN, bones)
        return pose
    return pose_fn


def shouldering(fn, bones):
    """`fn`, a pose on the move, with the mattock over his right shoulder."""
    def pose_fn(p, j):
        pose = fn(p, j)
        # held in front of the shoulder, going with the chest as it turns and leans
        at, turn = base.placed(pose, j, 'chest', bones)
        grip = at + turn @ (Vector((-0.24, -0.19, 1.06)) - j['chest'])
        _arm_to(pose, 'R', grip, (-1, 0.1, -0.6), bones)
        base.hold(pose, j, 'mattock', SHOULDERED, bones)
        return pose
    return pose_fn


def delving(fn, bones):
    """A two-handed blow: from over the shoulder, down and forward, and back up."""
    def pose_fn(p, j):
        pose = fn(p, j)
        stroke = max(0.0, base.math.sin(base._tau(p))) ** 2
        grip = Vector((-0.20, -0.08, 1.14)).lerp(Vector((-0.07, -0.34, 0.80)), stroke)
        _arm_to(pose, 'R', grip, (-1, 0.2, -0.4), bones)
        _arm_to(pose, 'L', grip + Vector((0.06, 0, 0)), (1, 0.2, -0.4), bones)
        base.hold(pose, j, 'mattock', (RAISED[0] + (STRUCK[0] - RAISED[0]) * stroke, 0, 0), bones)
        return pose
    return pose_fn


HELD = {'idle': leaning, 'talk': leaning, 'walk': shouldering, 'run': shouldering, 'hide': shouldering,
        'fight': delving}


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models' / 'dain.glb'
    blend = ROOT / 'assets' / 'characters' / 'dain' / 'dain.blend'
    lp.reset_scene()
    d = Dain()
    arm = base.build_armature('dain', J, d.bones)
    mesh = d.build()
    base.bind(mesh, arm)
    table = rig.clips(HEIGHT, J)
    made = base.make_clips(arm, {name: (table[name][0], wrap(table[name][1], d.bones)) for name, wrap in HELD.items()}, J)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'dain: {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    out.parent.mkdir(parents=True, exist_ok=True)
    blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out} and {blend}')


if __name__ == '__main__':
    main()
