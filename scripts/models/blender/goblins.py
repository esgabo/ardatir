"""The Great Goblin and Bolg (#263), on the goblin rig.

    blender --background --python scripts/models/blender/goblins.py -- [--only bolg] [--out <dir>]

Writes `assets/characters/<id>/<id>.blend` and the raw export `out/models/<id>.glb`;
`npm run model:pack` then compresses each into assets/ (docs/MODELS.md).

From The Hobbit. Chapter 4: the Great Goblin is a tremendous goblin with a huge head, sitting on a
large flat stone, who jumps from it and rushes at Thorin with his mouth open; goblins make no
beautiful things. Chapter 17: Bolg of the North leads the goblins at the Five Armies, and his
bodyguard are of huge size, with scimitars of steel. The book says nothing else of either one's
looks, so the rest is our own choice: sallow skin, long ears, small yellow eyes; for the Great
Goblin a gross belly, ragged hides, a collar of teeth and a bald crown with a few bristles; for
Bolg black mail, a black iron cap with spikes, a dull red sash and a greyer hide. Nothing from a
film, a series or a published drawing. The flat stone is the kit's (#270), not the model's.

Draw calls (docs/MODELS.md): the Great Goblin is one finish, cloth; Bolg two, cloth and metal.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import goblin_rig as rig  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]


def _joints(h, **table):
    return rig.joints_for(h, {k.replace('_L', '.L'): v for k, v in table.items()})


class Goblin:
    """The parts both share, in fractions of the height `h` the figure is built at."""

    def __init__(self, h, joints):
        self.h = h
        self.j = joints

    def v(self, x, y, z):
        return Vector((x, y, z)) * self.h

    def r(self, *radii):
        return [x * self.h for x in radii] if len(radii) > 1 else radii[0] * self.h

    def blob(self, name, mat, weights, at, radii, subdiv=1, rough=0.0, seed=0, rotation=None):
        bm = lp.blob(self.v(*at), self.r(*radii), subdiv=subdiv, rotation=rotation)
        if rough:
            lp.jitter(bm, rough * self.h, seed)
        return lp.Part(name, bm, mat, weights)

    def loft(self, name, mat, weights, rings, sides=12, caps=(True, True), rough=0.0, seed=0):
        """`rings` of (z, y, half-width, half-depth), from the bottom up."""
        bm = lp.loft([(self.v(0, y, z), rx * self.h, ry * self.h) for z, y, rx, ry in rings],
                     sides=sides, cap_start=caps[0], cap_end=caps[1])
        if rough:
            lp.jitter(bm, rough * self.h, seed)
        return lp.Part(name, bm, mat, weights)

    def spike(self, name, mat, bone, base_at, tip, radius, sides=4):
        return lp.Part(name, lp.cone(self.v(*base_at), self.v(*tip), self.r(radius), sides=sides), mat, bone)

    def along(self, *bands):
        """Weights that pass from bone to bone up the trunk: (fraction of the height, bone)."""
        return lp.blend_weights([(z * self.h, bone) for z, bone in bands])

    def skirt_weights(self, top, hem, back):
        """Cloth that hangs from the hips to `hem`, going more with each thigh the lower it is;
        behind him it stays with the hips, where following the thighs would drag it down through
        the seat."""
        def weights(co):
            z = co.z / self.h
            if co.y > self.j['hip.L'].y + 0.02 * self.h:
                return {'hips': 1.0}
            a = min(1.0, max(0.0, (top - z) / (top - hem))) * 0.8
            left = min(1.0, max(0.0, 0.5 + co.x / (back * self.h)))
            return {'hips': 1 - a, 'thigh.L': a * left, 'thigh.R': a * (1 - left)}
        return weights

    def legs(self, skin, boot, thick):
        parts = []
        for s in ('L', 'R'):
            hip, knee, ankle, toe = (self.j[f'{n}.{s}'] for n in ('hip', 'knee', 'ankle', 'toe'))
            parts += [
                lp.Part(f'thigh.{s}', lp.limb(hip, knee, self.r(thick, thick * 0.9, thick * 0.75)), skin, f'thigh.{s}'),
                lp.Part(f'knee.{s}', lp.blob(knee, (self.r(thick * 0.75),) * 3, subdiv=1), skin, f'shin.{s}'),
                lp.Part(f'shin.{s}', lp.limb(knee, ankle, self.r(thick * 0.72, thick * 0.7, thick * 0.5)), skin, f'shin.{s}'),
                lp.Part(f'ankle.{s}', lp.blob(ankle, (self.r(thick * 0.55),) * 3, subdiv=1), boot, f'foot.{s}'),
                lp.Part(f'foot.{s}', lp.limb(ankle + self.v(0, 0.03, -0.022), toe + self.v(0, 0.02, 0.01),
                                             self.r(0.038, 0.044, 0.026)), boot, f'foot.{s}'),
            ]
        return parts

    def arms(self, skin, sleeve, claw, thick, hand):
        parts = []
        for s in ('L', 'R'):
            sh, el, wr, tip = (self.j[f'{n}.{s}'] for n in ('shoulder', 'elbow', 'wrist', 'hand_tip'))
            sgn = 1 if s == 'L' else -1
            parts += [
                lp.Part(f'shoulder.{s}', lp.blob(sh, (self.r(thick * 1.15),) * 3, subdiv=2), sleeve,
                        lp.blend_weights([(sh.z - 0.03 * self.h, f'upper_arm.{s}'), (sh.z + 0.04 * self.h, 'chest')])),
                lp.Part(f'upper_arm.{s}', lp.limb(sh, el, self.r(thick, thick * 0.9, thick * 0.7)), sleeve, f'upper_arm.{s}'),
                lp.Part(f'elbow.{s}', lp.blob(el, (self.r(thick * 0.72),) * 3, subdiv=1), skin, f'forearm.{s}'),
                # the forearm swells before the wrist
                lp.Part(f'forearm.{s}', lp.limb(el, wr, self.r(thick * 0.7, thick * 0.88, thick * 0.6)), skin, f'forearm.{s}'),
                lp.Part(f'palm.{s}', lp.blob(wr.lerp(tip, 0.4), (self.r(hand * 0.6), self.r(hand), self.r(hand * 1.15)),
                                             subdiv=1), skin, f'hand.{s}'),
            ]
            for i, dy in enumerate((-0.8, 0.0, 0.8)):
                at = wr.lerp(tip, 0.65) + self.v(0, hand * dy * 0.7, 0)
                end = tip + self.v(0.004 * sgn, hand * dy, -0.012 if i == 1 else 0.0)
                parts += [lp.Part('finger', lp.limb(at, end, self.r(hand * 0.35, hand * 0.28)), skin, f'hand.{s}'),
                          lp.Part('claw', lp.cone(end, end + self.v(0, -0.018, -0.022), self.r(hand * 0.24), sides=4),
                                  claw, f'hand.{s}')]
        return parts


class GreatGoblin(Goblin):
    H = 1.6

    def __init__(self):
        super().__init__(self.H, _joints(
            self.H,
            hips=(0, 0.06, 0.34), spine=(0, 0.05, 0.42), chest=(0, 0.02, 0.52), neck=(0, -0.06, 0.62),
            head=(0, -0.10, 0.67), head_top=(0, -0.13, 0.97), jaw=(0, -0.10, 0.725), chin=(0, -0.27, 0.685),
            shoulder_L=(0.215, -0.01, 0.585), elbow_L=(0.295, 0.0, 0.42), wrist_L=(0.305, -0.07, 0.25),
            hand_tip_L=(0.31, -0.11, 0.14), hip_L=(0.10, 0.06, 0.33), knee_L=(0.14, -0.07, 0.19),
            ankle_L=(0.125, 0.02, 0.055), toe_L=(0.16, -0.16, 0.02),
        ))
        m = lp.material
        self.skin = m('skin', '#8d9157')
        self.dark = m('dark_skin', '#6c7044')
        self.hide = m('hide', '#6a4a30')
        self.fur = m('fur', '#4a3526')
        self.leather = m('leather', '#3c2a1c')
        self.bone = m('bone', '#ded3b0')
        self.mouth = m('mouth', '#5a201c')
        self.eye = m('eye', '#f0b52a')
        self.pupil = m('pupil', '#1c120c')
        self.bristle = m('bristle', '#241f18')

    def body(self):
        w = self.along((0.35, 'hips'), (0.43, 'spine'), (0.47, 'spine'), (0.55, 'chest'))
        trunk = [(0.28, 0.06, 0.12, 0.10), (0.33, 0.04, 0.175, 0.15), (0.40, 0.00, 0.21, 0.19),
                 (0.47, 0.00, 0.215, 0.18), (0.54, 0.01, 0.22, 0.145), (0.60, 0.00, 0.20, 0.125),
                 (0.655, -0.05, 0.12, 0.10), (0.69, -0.09, 0.08, 0.075)]
        parts = [self.loft('trunk', self.skin, w, trunk),
                 self.blob('hump', self.dark, 'chest', (0, 0.07, 0.56), (0.17, 0.10, 0.10), subdiv=2),
                 self.blob('navel', self.dark, 'spine', (0, -0.186, 0.43), (0.012, 0.012, 0.016))]
        # a ragged kilt of hides under the belly, and the belt that holds it
        kilt = self.loft('kilt', self.hide, self.skirt_weights(0.34, 0.23, 0.24),
                         [(0.22, 0.03, 0.185, 0.145), (0.29, 0.04, 0.178, 0.15), (0.355, 0.035, 0.192, 0.168)],
                         sides=14, caps=(False, False), rough=0.007, seed=11)
        # shorter behind, so that it clears the stone he sits on
        for v in kilt.bm.verts:
            if v.co.y > self.j['hip.L'].y:
                v.co.z = max(v.co.z, 0.25 * self.h)
        parts += [
            kilt,
            self.loft('belt', self.leather, self.along((0.35, 'hips'), (0.42, 'spine')),
                      [(0.345, 0.025, 0.196, 0.172), (0.38, 0.01, 0.211, 0.186)], caps=(False, False)),
            self.blob('buckle', self.bone, 'hips', (0, -0.163, 0.362), (0.04, 0.018, 0.035)),
        ]
        weights = self.skirt_weights(0.34, 0.19, 0.24)
        for a in (-1.45, -0.87, -0.29, 0.29, 0.87, 1.45):   # the front and the sides
            at = (0.178 * math.sin(a), 0.035 - 0.14 * math.cos(a), 0.245)
            parts.append(lp.Part('rag', lp.cone(self.v(*at), self.v(at[0] * 1.03, at[1], 0.19), self.r(0.035), sides=4),
                                 self.hide, weights))
        # a thick short neck, rolled under the jaw
        neck = lp.blend_weights([(self.j['neck'].z + 0.01 * self.h, 'chest'), (self.j['head'].z, 'head')])
        parts += [lp.Part('neck', lp.limb(self.v(0, -0.01, 0.60), self.v(0, -0.095, 0.745), self.r(0.105, 0.09, 0.085),
                                          sides=10), self.skin, neck),
                  self.blob('jowl', self.skin, 'neck', (0, -0.115, 0.665), (0.085, 0.07, 0.04), subdiv=2)]
        # a mantle of fur over the shoulders and down the hump, leaving the belly bare
        for sgn in (1, -1):
            parts.append(self.blob('pelt', self.fur, 'chest', (0.14 * sgn, 0.025, 0.615), (0.10, 0.11, 0.055),
                                   rough=0.012, seed=3 + sgn))
        parts.append(self.blob('pelt_back', self.fur, 'chest', (0, 0.10, 0.57), (0.17, 0.07, 0.10), subdiv=2,
                               rough=0.012, seed=5))
        # a collar of teeth on a thong
        for i in range(9):
            a = (i - 4) / 4
            at = (0.13 * a, -0.135 + 0.055 * a * a, 0.595 + 0.035 * a * a)
            parts.append(self.spike('tooth', self.bone, 'chest', at, (at[0] * 1.05, at[1] - 0.025, at[2] - 0.055), 0.018))
        return parts

    def head(self):
        # the upper face: skull, brow, a squat nose, small eyes under it and long ears
        parts = [
            self.blob('skull', self.skin, 'head', (0, -0.105, 0.82), (0.15, 0.135, 0.125), subdiv=2),
            self.blob('muzzle', self.skin, 'head', (0, -0.19, 0.765), (0.115, 0.085, 0.045), subdiv=2),
            self.blob('brow', self.dark, 'head', (0, -0.215, 0.855), (0.12, 0.045, 0.032)),
            self.blob('nose', self.dark, 'head', (0, -0.27, 0.795), (0.045, 0.034, 0.034)),
            self.blob('palate', self.mouth, 'head', (0, -0.185, 0.735), (0.10, 0.082, 0.016)),
        ]
        for sgn in (1, -1):
            parts += [
                self.blob('eye', self.eye, 'head', (0.055 * sgn, -0.232, 0.823), (0.022, 0.014, 0.017)),
                self.blob('pupil', self.pupil, 'head', (0.055 * sgn, -0.246, 0.822), (0.008, 0.006, 0.01)),
                self.spike('ear', self.dark, 'head', (0.13 * sgn, -0.08, 0.80), (0.255 * sgn, -0.04, 0.875), 0.042, 5),
                self.blob('cheek', self.skin, 'head', (0.10 * sgn, -0.16, 0.775), (0.05, 0.05, 0.045)),
            ]
        for i, x in enumerate((-0.075, -0.03, 0.03, 0.075)):
            parts.append(self.spike('fang_up', self.bone, 'head', (x, -0.255 + 0.5 * x * x, 0.745),
                                    (x, -0.262 + 0.5 * x * x, 0.705 - 0.012 * (i in (0, 3))), 0.012))
        # the jaw: a great underslung shovel with its own fangs
        parts += [
            self.blob('jaw', self.skin, 'jaw', (0, -0.175, 0.69), (0.12, 0.105, 0.038), subdiv=2),
            self.blob('tongue', self.mouth, 'jaw', (0, -0.18, 0.715), (0.08, 0.08, 0.016)),
        ]
        for x in (-0.07, -0.022, 0.022, 0.07):
            parts.append(self.spike('fang_low', self.bone, 'jaw', (x, -0.255 + 0.8 * x * x, 0.712),
                                    (x * 1.05, -0.268 + 0.8 * x * x, 0.755 if abs(x) > 0.05 else 0.737), 0.013))
        # a few bristles on a bald crown
        for i, (x, y) in enumerate(((-0.05, -0.07), (0.0, -0.10), (0.055, -0.06), (0.01, -0.03), (-0.02, -0.14))):
            parts.append(self.spike('bristle', self.bristle, 'head', (x, y, 0.935), (x * 1.5, y + 0.02, 0.99), 0.011))
        return parts

    def build(self):
        parts = self.body() + self.head()
        parts += self.legs(self.skin, self.dark, 0.062)
        parts += self.arms(self.skin, self.skin, self.bone, 0.062, 0.046)
        for s, sgn in (('L', 1), ('R', -1)):
            wr, el = self.j[f'wrist.{s}'], self.j[f'elbow.{s}']
            d = (wr - el).normalized()
            parts.append(lp.Part('cuff', lp.limb(wr - d * 0.06 * self.h, wr - d * 0.005 * self.h, self.r(0.048, 0.046),
                                                 sides=8), self.leather, f'forearm.{s}'))
        return lp.finish('great-goblin', parts)


class Bolg(Goblin):
    H = 1.9

    def __init__(self):
        super().__init__(self.H, _joints(
            self.H,
            hips=(0, 0.04, 0.41), spine=(0, 0.035, 0.49), chest=(0, 0.01, 0.60), neck=(0, -0.045, 0.725),
            head=(0, -0.08, 0.77), head_top=(0, -0.10, 0.94), jaw=(0, -0.085, 0.805), chin=(0, -0.19, 0.785),
            shoulder_L=(0.17, -0.005, 0.695), elbow_L=(0.23, 0.01, 0.54), wrist_L=(0.24, -0.05, 0.385),
            hand_tip_L=(0.245, -0.075, 0.30), hip_L=(0.075, 0.04, 0.40), knee_L=(0.098, -0.05, 0.23),
            ankle_L=(0.092, 0.02, 0.048), toe_L=(0.11, -0.115, 0.018),
        ))
        m = lp.material
        self.skin = m('skin', '#767a5a')
        self.dark = m('dark_skin', '#585c42')
        self.leather = m('leather', '#3a2a1e')
        self.sash = m('sash', '#6e231c')
        self.bone = m('bone', '#d6cbaa')
        self.mouth = m('mouth', '#4a1a18')
        self.eye = m('eye', '#e8902a')
        # one metal for the mail, the iron and the steel; softer than lp.METAL, as Dáin's is,
        # so that so much black still catches the light
        metal = lambda n, c: m(n, c, roughness=0.55, metallic=0.45)  # noqa: E731
        self.mail = metal('black_mail', '#2a2d33')
        self.iron = metal('black_iron', '#3a3e46')
        self.steel = metal('steel', '#bcc4cd')

    def body(self):
        w = self.along((0.42, 'hips'), (0.50, 'spine'), (0.54, 'spine'), (0.63, 'chest'))
        trunk = [(0.39, 0.04, 0.095, 0.08), (0.47, 0.035, 0.10, 0.085), (0.54, 0.02, 0.12, 0.095),
                 (0.63, 0.01, 0.165, 0.11), (0.70, -0.005, 0.175, 0.105), (0.745, -0.035, 0.09, 0.075),
                 (0.775, -0.06, 0.055, 0.055)]
        parts = [
            self.loft('hauberk', self.mail, w, trunk),
            self.loft('mail_skirt', self.mail, self.skirt_weights(0.47, 0.30, 0.18),
                      [(0.30, 0.035, 0.150, 0.115), (0.37, 0.04, 0.128, 0.10), (0.455, 0.035, 0.108, 0.093)],
                      caps=(False, False)),
            self.loft('mail_hem', self.iron, self.skirt_weights(0.47, 0.30, 0.18),
                      [(0.298, 0.035, 0.153, 0.118), (0.322, 0.036, 0.147, 0.113)], caps=(False, False)),
            self.loft('sash', self.sash, self.along((0.43, 'hips'), (0.50, 'spine')),
                      [(0.425, 0.035, 0.11, 0.095), (0.47, 0.033, 0.112, 0.097)], caps=(False, False)),
            self.blob('sash_end', self.sash, 'hips', (0.045, -0.07, 0.385), (0.028, 0.012, 0.05)),
            self.blob('hunch', self.mail, 'chest', (0, 0.055, 0.665), (0.135, 0.085, 0.085), subdiv=2),
        ]
        for s, sgn in (('L', 1), ('R', -1)):
            parts += [
                self.blob('pauldron', self.iron, f'upper_arm.{s}', (0.185 * sgn, -0.005, 0.71), (0.068, 0.07, 0.045),
                          subdiv=1),
                self.spike('pauldron_spike', self.iron, f'upper_arm.{s}', (0.21 * sgn, 0.0, 0.73),
                           (0.265 * sgn, 0.01, 0.79), 0.022),
            ]
        return parts

    def head(self):
        parts = [
            self.blob('skull', self.skin, 'head', (0, -0.09, 0.84), (0.078, 0.082, 0.078), subdiv=2),
            self.blob('muzzle', self.skin, 'head', (0, -0.14, 0.815), (0.055, 0.048, 0.032), subdiv=1),
            self.blob('brow', self.dark, 'head', (0, -0.155, 0.862), (0.065, 0.026, 0.018)),
            self.blob('nose', self.dark, 'head', (0, -0.188, 0.835), (0.022, 0.018, 0.018)),
            self.blob('palate', self.mouth, 'head', (0, -0.14, 0.795), (0.05, 0.045, 0.01)),
            self.blob('jaw', self.skin, 'jaw', (0, -0.132, 0.775), (0.062, 0.058, 0.022), subdiv=1),
            self.blob('tongue', self.mouth, 'jaw', (0, -0.135, 0.79), (0.04, 0.042, 0.01)),
        ]
        for sgn in (1, -1):
            parts += [
                self.blob('eye', self.eye, 'head', (0.03 * sgn, -0.162, 0.848), (0.012, 0.008, 0.008)),
                self.spike('ear', self.dark, 'head', (0.07 * sgn, -0.075, 0.838), (0.14 * sgn, -0.045, 0.872), 0.022, 5),
                self.spike('tusk', self.bone, 'jaw', (0.034 * sgn, -0.175, 0.785), (0.04 * sgn, -0.188, 0.82), 0.009),
            ]
        # a black iron cap with a nasal and a crest of spikes
        centre = self.v(0, -0.082, 0.872)
        cap = lp.blob(centre, self.r(0.09, 0.096, 0.062), subdiv=2)
        bmesh.ops.delete(cap, geom=[v for v in cap.verts if v.co.z < centre.z - 0.008 * self.h], context='VERTS')
        lp.solidify(cap, 0.006 * self.h)
        parts += [lp.Part('cap', cap, self.iron, 'head'),
                  lp.Part('nasal', lp.box(self.v(0, -0.182, 0.862), self.r(0.014, 0.01, 0.05)), self.iron, 'head')]
        for y, z, up in ((-0.14, 0.915, 0.975), (-0.095, 0.93, 1.0), (-0.045, 0.918, 0.985), (0.0, 0.89, 0.945)):
            parts.append(self.spike('crest', self.iron, 'head', (0, y, z), (0, y + 0.012, up), 0.018))
        # all of it a little larger about the pivot of the neck, to read at the diorama's size
        pivot = self.j['head']
        for p in parts:
            for v in p.bm.verts:
                v.co = pivot + (v.co - pivot) * 1.14
        return parts

    def scimitar(self):
        """A long curved blade out of the right fist, lying forward at rest so that it never adds
        to his height; the clips turn the hand, and the blade with it."""
        grip = self.j['wrist.R'].lerp(self.j['hand_tip.R'], 0.45)
        h = self.h

        def at(fwd, up):
            return grip + Vector((0, -fwd, up)) * h

        # the edge's outline in the plane it swings in: broadening and curving up to the point
        outline = [(0.035, -0.014), (0.15, -0.022), (0.25, -0.012), (0.33, 0.022), (0.375, 0.095),
                   (0.31, 0.062), (0.23, 0.032), (0.14, 0.018), (0.035, 0.016)]
        bm = bmesh.new()
        face = bm.faces.new([bm.verts.new(at(f, u) + Vector((-0.007 * h, 0, 0))) for f, u in outline])
        top = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.translate(bm, vec=(0.014 * h, 0, 0),
                            verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return [
            lp.Part('blade', bm, self.steel, 'hand.R'),
            lp.Part('hilt', lp.limb(at(-0.055, 0), at(0.03, 0), self.r(0.012, 0.012), sides=6), self.leather, 'hand.R'),
            lp.Part('guard', lp.box(at(0.035, 0), self.r(0.028, 0.014, 0.065)), self.iron, 'hand.R'),
            lp.Part('pommel', lp.blob(at(-0.062, 0), (self.r(0.017),) * 3, subdiv=1), self.iron, 'hand.R'),
        ]

    def build(self):
        parts = self.body() + self.head()
        parts += self.legs(self.dark, self.leather, 0.048)
        parts += self.arms(self.skin, self.mail, self.bone, 0.05, 0.034)
        for s in ('L', 'R'):
            wr, el = self.j[f'wrist.{s}'], self.j[f'elbow.{s}']
            d = (wr - el).normalized()
            parts.append(lp.Part('vambrace', lp.limb(wr - d * 0.09 * self.h, wr - d * 0.005 * self.h,
                                                     self.r(0.045, 0.036), sides=8), self.iron, f'forearm.{s}'))
            knee, ankle = self.j[f'knee.{s}'], self.j[f'ankle.{s}']
            parts.append(lp.Part('greave', lp.limb(knee.lerp(ankle, 0.35), ankle + self.v(0, 0, 0.01),
                                                   self.r(0.043, 0.038), sides=8), self.leather, f'shin.{s}'))
        parts += self.scimitar()
        return lp.finish('bolg', parts)


FIGURES = {'great-goblin': (GreatGoblin, True), 'bolg': (Bolg, False)}


def make(gid, out):
    cls, sits = FIGURES[gid]
    lp.reset_scene()
    g = cls()
    arm = base.build_armature(gid, g.j, rig.BONES)
    mesh = g.build()
    base.bind(mesh, arm)
    made = base.make_clips(arm, rig.clips(g.H, sit=sits), g.j)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    blend = ROOT / 'assets' / 'characters' / gid / f'{gid}.blend'
    out.mkdir(parents=True, exist_ok=True)
    blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    base.export_glb(out / f'{gid}.glb', [arm, mesh])
    print(f'{gid}: {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models'
    only = args[args.index('--only') + 1].split(',') if '--only' in args else list(FIGURES)
    for gid in only:
        make(gid, out)


if __name__ == '__main__':
    main()
