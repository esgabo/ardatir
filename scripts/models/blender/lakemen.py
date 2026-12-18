"""Bard the Bowman, the Master of Lake-town (#259) and Bard's herald (#301): one man's body, three looks.

    blender --background --python scripts/models/blender/lakemen.py -- [--only bard] [--out-dir out/models]

The herald (ch. 15) is also written as `herald-of-lake-town-arrow.glb`, the same man with Thorin's
arrow standing in his shield, for `becomes` in the-gathering-of-the-clouds.

For each writes `out/models/bard-black-arrow.glb` too (Bard with the black arrow nocked and an empty
quiver, for the scene of the dragon's death), and for each `assets/characters/<id>/<id>.blend` and the raw export `out/models/<id>.glb`;
`npm run model:pack` then compresses each into assets/ (docs/MODELS.md). Both are built at
1.85 m on the tall-folk rig; how tall each stands is the character's `scale` in content.

From The Hobbit, and our own where it is silent (nothing from a film, series or published drawing):

* Bard (chs. 14 and 15) is a grim-voiced, grim-faced man of Dale's old line, and an archer, who
  shoots the dragon with his great yew bow from the Lake-town bridge. The book gives neither his
  hair nor his clothes, so those are ours: dark hair to the collar, a short dark beard, a weathered
  face with a heavy brow, a green-grey wool tunic to mid-thigh over dark hose, under a leather jerkin, a belt and
  knife, high boots, and a quiver of long arrows on his back. The bow is yew, as tall as he is,
  strung; it is in his hand only in `fight`, where he draws it to the cheek, and on no other clip.
* The Master (ch. 10) is comfortable, well-fed and well-dressed, the head of a town of traders:
  the book says the town chose him for his money and gives him rich robes. Ours is a stout old man,
  bald on top with a white fringe, jowled, in a knee-length dark-green gown trimmed with brown fur
  over a gold under-gown (both skirts stop above the knee or at it, so that sat down they lie on the
  thighs and hang through nothing: `tests/seats.test.ts`), a heavy gold chain of office and a sash of cloth of gold (not a black belt and white fur on red: that is somebody else's costume).

* Bard's herald (ch. 15) comes with a trumpet to repeat his demand, and takes Thorin's arrow in his
  shield. The book gives no more than that, so the rest is ours: a young clean-shaven man in a blue
  surcoat of Lake-town's colour with a pale band, a soft cap, a round shield on his left arm and a
  brass trumpet in his right hand. Both are drawn large so they read on a tile.

Low-poly and flat-shaded. Colours cost nothing, so each is two finishes: cloth, and `lp.METAL`
(the Master's chain, Bard's knife and buckle, every arrowhead and the bow's tips). Two finishes are two draw
calls (#356); don't give either a third.

Clips: the base six and `sit`; Bard's `fight` draws the bow instead of a sword stroke (it is
the only clip the bow is seen in: `HELD_ONLY` in hobbit_rig.py). No `sleep` or `lie`: no scene
of the quest puts either of them down. The herald has `idle`, `walk`, `talk` and `play` (the trumpet
blown), the variant with the arrow all but `play`: the scene never blows it after he is shot.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).parent))
import carried  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402
import tallfolk_rig as rig  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
HEIGHT = 1.85

# id: look. Colours are hexes; `belly` widens the Master's middle.
MEN = {
    'bard': dict(skin='#c49676', hair='#241c18', tunic='#4d5b52', hem='#3a4640', jerkin='#6b4c33',
                 hose='#3a342e', boot='#2d2520', belt='#3a2a20', build=1.06, belly=0.0),
    'herald-of-lake-town': dict(skin='#d2a282', hair='#6a4a2c', tunic='#4670a8', hem='#d8d0bc',
                                 jerkin='#4670a8', hose='#3a3a42', boot='#3a2c22', belt='#4a3424',
                                 build=0.98, belly=0.0),
    'the-master': dict(skin='#e0b49a', hair='#d9d6d0', tunic='#2f4a3c', hem='#6d4a30', jerkin='#c2a050',
                       hose='#3a2c26', boot='#4a3426', belt='#b08a40', build=1.0, belly=1.0),
}

SEAT_RADIUS = {'bard': 0.115, 'the-master': 0.170, 'herald-of-lake-town': 0.115}
HERALD = 'herald-of-lake-town'
SHIELD_R = 0.30       # his shield's radius (m): larger than life, so the arrow in it is seen
MOUTH = Vector((0, -0.095, 1.69))  # hip joint to what he sits on (the thigh)

J_BASE = rig.joints_for(HEIGHT)
HIPS_Z = J_BASE['hips'].z
HC = Vector((0, 0.004, 1.745))   # the skull's centre


class Man:
    def __init__(self, mid, look, black_arrow=False, arrow_in_shield=False, stone=False):
        self.id, self.s = mid, look
        self.black_arrow = black_arrow
        self.arrow_in_shield = arrow_in_shield
        self.stone = stone
        self.master = mid == 'the-master'
        self.herald = mid == HERALD
        self.bard = mid == 'bard'
        m = lambda name, key_or_hex, **kw: lp.material(f'{mid}.{name}', look.get(key_or_hex, key_or_hex), **kw)
        self.skin = m('skin', 'skin')
        self.hair = m('hair', 'hair')
        self.tunic = m('tunic', 'tunic')
        self.hem = m('hem', 'hem')
        self.jerkin = m('jerkin', 'jerkin')
        self.hosem = m('hose', 'hose')
        self.boot = m('boot', 'boot')
        self.belt = m('belt', 'belt')
        self.eye = m('eye', '#1c1816')
        self.gold = m('gold', '#d2a640', **lp.METAL)
        self.steel = m('steel', '#a6adb4', **lp.METAL)
        self.wood = m('wood', '#a8763c')           # yew: warm, yellow-red
        self.cord = m('cord', '#d8d0bc')
        self.leather = m('leather', '#5a3b26')
        self.fletch = m('fletch', '#d6d0c0')
        self.black = m('black', '#1c1b1e')          # the black arrow's shaft
        self.pale = m('pale', '#ece8dc')            # its fletching: it must read on a moonlit night
        self.j = dict(J_BASE)
        self.bones = dict(rig.BONES)
        if self.herald:
            grip = self._hand('L')
            self.j['shield'], self.j['shield_top'] = grip.copy(), grip + Vector((0, 0, 0.2))
            trumpet = self._hand('R')
            self.j['prop'], self.j['prop_tip'] = trumpet, trumpet + Vector((0, -0.12, 0))
            self.bones['shield'] = ('shield', 'shield_top', 'forearm.L')
            self.bones['prop'] = ('prop', 'prop_tip', 'hand.R')
        if stone:
            # the Arkenstone in both hands, and no bow: he brought it to the tomb, not to war (#306)
            self.j, self.bones = carried.joints(self.j), carried.bones(self.bones)
        elif self.bard:
            # the bow rides the left hand and the string the right, each seen only in `fight`:
            # rest pose, the bow stands in the hand and the string runs from its tips to the right
            # hand, which is where a drawn string is. Nowhere else is either drawn.
            self.j['bow'] = self._hand('L')
            self.j['bow_top'] = self._hand('L') + Vector((0, 0, 0.30))
            self.j['bow_nock'] = self._hand('R')
            self.j['bow_nock_tip'] = self._hand('R') + Vector((0, 0.10, 0))
            self.bones['bow'] = ('bow', 'bow_top', 'hand.L')
            self.bones['bow_string'] = ('bow_nock', 'bow_nock_tip', 'hand.R')
            # the arrow on the string: its own bone on the right hand, so it goes where the hand goes
            self.bones['bow_arrow'] = ('bow_nock', 'bow_nock_tip', 'hand.R')

    def _hand(self, s):
        wr, tip = self.j[f'wrist.{s}'], self.j[f'hand_tip.{s}']
        return wr + (tip - wr) * 0.52

    # --- the body's cross-sections, from the hem up: (z, centre y, half-width, half-depth) ---

    def profile(self):
        b, w = self.s['build'], self.s['belly']
        belly = lambda f: 1 + w * f
        if self.master:
            return [
                (0.74, 0.010, 0.215, 0.130),       # to the knee, narrowing: he sits in it
                (0.84, 0.006, 0.250, 0.210),
                (0.96, 0.000, 0.272, 0.262),
                (1.12, -0.030, 0.298, 0.300),      # a good table's worth of belly
                (1.28, -0.032, 0.300, 0.298),
                (1.44, 0.000, 0.250, 0.205),
                (1.55, 0.010, 0.200, 0.140),
                (1.62, 0.016, 0.075, 0.072),
            ]
        return [
            (0.80, 0.000, 0.200 * b, 0.130 * b),   # to mid-thigh: a skirt to the knee hangs through a seat
            (0.90, 0.000, 0.196 * b, 0.145 * b),
            (1.02, 0.000, 0.190 * b, 0.150 * b),
            (1.10, 0.000, 0.184 * b, 0.146 * b),   # the belt
            (1.28, 0.000, 0.200 * b, 0.150 * b),
            (1.44, 0.004, 0.215 * b, 0.148 * b),
            (1.55, 0.014, 0.196 * b, 0.124 * b),
            (1.62, 0.020, 0.075, 0.072),
        ]

    def at(self, z):
        return lp.profile_at(self.profile(), z)

    def hem_z(self):
        return self.profile()[0][0]

    def skirt_weights(self, co):
        """Above the hips the torso bends; below, the skirt goes with the thighs."""
        z = co.z
        if z >= HIPS_Z - 0.02:
            return lp.blend_weights([(HIPS_Z, 'hips'), (HIPS_Z + 0.16, 'spine'),
                                     (HIPS_Z + 0.26, 'spine'), (HIPS_Z + 0.40, 'chest')])(co)
        a = min(1.0, (HIPS_Z - 0.02 - z) / (0.26 if self.master else 0.22)) 
        left = min(1.0, max(0.0, 0.5 + co.x / 0.16))
        return {'hips': 1 - a, 'thigh.L': a * left, 'thigh.R': a * (1 - left)}

    def body(self):
        z0 = self.hem_z()
        rings = []
        for i in range(15):
            z = z0 + (1.62 - z0) * i / 14
            cy, rx, ry = self.at(z)
            rings.append(((0, cy, z), rx, ry))
        parts = [lp.Part('tunic', lp.loft(rings, sides=12, cap_start=False), self.tunic, self.skirt_weights)]
        cy, rx, ry = self.at(z0)
        under = lp.loft([((0, cy, z0), rx, ry), ((0, cy, z0 + 0.02), rx * 0.5, ry * 0.5)], sides=12,
                        cap_start=False)
        parts.append(lp.Part('under', under, self.hem, self.skirt_weights))
        hem = []
        for z in (z0 - 0.012, z0 + 0.07):
            cy, rx, ry = self.at(max(z, z0))
            hem.append(((0, cy, z), rx + 0.008, ry + 0.008))
        parts.append(lp.Part('hem', lp.loft(hem, sides=12, cap_start=False, cap_end=False), self.hem,
                             self.skirt_weights))
        waist = 1.10
        cy, rx, ry = self.at(waist)
        belt = [((0, cy, waist - 0.035), rx + 0.014, ry + 0.014), ((0, cy, waist + 0.035), rx + 0.014, ry + 0.014)]
        torso = lp.blend_weights([(HIPS_Z, 'hips'), (HIPS_Z + 0.2, 'spine')])
        parts.append(lp.Part('belt', lp.loft(belt, sides=12), self.belt, torso))
        if not self.master:  # the Master's sash, cloth of gold, has no buckle to catch the eye
            parts.append(lp.Part('buckle', lp.box((0, cy - ry - 0.022, waist), (0.06, 0.02, 0.05)),
                                 self.steel, torso))
        return parts

    # --- clothing that tells them apart ----------------------------------------------------

    def bard_gear(self):
        """A leather jerkin over the tunic, a knife, a baldric and a quiver."""
        parts = []
        top = lp.blend_weights([(HIPS_Z + 0.1, 'spine'), (HIPS_Z + 0.34, 'chest')])
        rings = []
        for z in (0.98, 1.20, 1.40, 1.53):
            cy, rx, ry = self.at(z)
            rings.append(((0, cy, z), rx + 0.016, ry + 0.016))
        # open at the front a little, like a jerkin: the tunic's colour shows in a stripe
        parts.append(lp.Part('jerkin', lp.loft(rings, sides=12, cap_start=False, cap_end=False),
                             self.jerkin, top))
        cy, rx, ry = self.at(1.10)
        parts.append(lp.Part('knife', lp.box((0.17, cy - ry - 0.012, 1.02), (0.034, 0.03, 0.17)), self.steel,
                             lp.blend_weights([(HIPS_Z, 'hips'), (HIPS_Z + 0.2, 'spine')])))
        parts.append(lp.Part('knife_hilt', lp.box((0.17, cy - ry - 0.012, 1.13), (0.04, 0.034, 0.06)),
                             self.leather, 'hips'))
        # a leather strap from the left shoulder down to the right hip, for the quiver at his back
        a, b = Vector((0.13, -0.098, 1.54)), Vector((-0.17, 0.075, 1.04))
        parts.append(lp.Part('strap', lp.limb(a, b, [0.018, 0.018, 0.018], sides=4), self.leather,
                             lp.blend_weights([(1.0, 'spine'), (1.3, 'chest')])))
        # the quiver, slung across the back, leaning to the left shoulder, with arrows in its mouth
        lo, hi = Vector((-0.12, 0.17, 0.98)), Vector((0.09, 0.20, 1.56))
        parts.append(lp.Part('quiver', lp.limb(lo, hi, [0.052, 0.062, 0.066], sides=7), self.leather, 'chest'))
        parts.append(lp.Part('quiver_band', lp.limb(lo.lerp(hi, 0.55), lo.lerp(hi, 0.62), [0.070, 0.070], sides=7),
                             self.belt, 'chest'))
        along = (hi - lo).normalized()
        for k, off in enumerate(() if self.black_arrow else (-0.025, 0.0, 0.025)):
            tip = hi + along * (0.15 + 0.03 * k) + Vector((off, 0.0, 0))
            parts.append(lp.Part(f'arrow.{k}', lp.limb(hi + Vector((off, 0, 0)), tip, [0.007, 0.007], sides=4),
                                 self.wood, 'chest'))
            parts.append(lp.Part(f'fletch.{k}', lp.limb(tip - along * 0.08, tip, [0.017, 0.004], sides=4),
                                 self.fletch, 'chest'))
        return parts

    def master_gear(self):
        """Fur at the collar, down the front and round the hem; a gold under-gown; the chain."""
        parts = []
        top = lp.blend_weights([(HIPS_Z + 0.1, 'spine'), (HIPS_Z + 0.34, 'chest')])
        fur = self.hem
        rings = []
        for z in (1.47, 1.54, 1.585):
            cy, rx, ry = self.at(z)
            rings.append(((0, cy, z), rx + 0.030, ry + 0.034))
        parts.append(lp.Part('collar', lp.loft(rings, sides=12, cap_start=False, cap_end=False), fur,
                             lp.blend_weights([(1.4, 'chest'), (1.6, 'chest')])))
        # a broad band of fur down the front, either side of the opening
        for sgn in (1, -1):
            pts = []
            for z in (0.74, 0.88, 1.00, 1.20, 1.40, 1.52):
                cy, rx, ry = self.at(z)
                pts.append(((0.045 * sgn, cy - ry - 0.012, z), 0.034, 0.020))
            parts.append(lp.Part(f'front_fur.{sgn}', lp.jitter(lp.loft(pts, sides=5, u=Vector((1, 0, 0)),
                                                                       v=Vector((0, 1, 0))), 0.004, 5 + sgn),
                                 fur, self.skirt_weights))
        # the gold under-gown shows down the opening
        pts = []
        for z in (0.74, 0.88, 1.00, 1.20, 1.40, 1.52):
            cy, rx, ry = self.at(z)
            pts.append(((0, cy - ry - 0.004, z), 0.040, 0.012))
        parts.append(lp.Part('underfront', lp.loft(pts, sides=4), self.jerkin, self.skirt_weights))
        # the chain of office: a heavy loop over the shoulders, a medallion at the breast
        cy, rx, ry = self.at(1.46)
        ring = []
        for k in range(14):
            a = 2 * math.pi * k / 14
            ring.append(Vector((math.sin(a) * (rx + 0.022), cy - math.cos(a) * (ry + 0.026), 1.50 - 0.09 * (1 + math.cos(a)) / 2)))
        for k in range(14):
            p, q = ring[k], ring[(k + 1) % 14]
            parts.append(lp.Part(f'chain.{k}', lp.limb(p, q, [0.013, 0.013], sides=4), self.gold, 'chest'))
        parts.append(lp.Part('medallion', lp.blob((0, cy - ry - 0.060, 1.37), (0.042, 0.012, 0.042), subdiv=1),
                             self.gold, 'chest'))
        return parts

    # --- head ---------------------------------------------------------------------------------

    def head(self):
        m = self.master
        parts = [
            lp.Part('neck', lp.limb((0, 0.018, 1.560), (0, 0.010, 1.700), [0.062 if m else 0.050, 0.058 if m else 0.047],
                                    sides=8), self.skin,
                    lp.blend_weights([(self.j['neck'].z, 'neck'), (self.j['head'].z, 'head')])),
            lp.Part('skull', lp.blob(HC, (0.085, 0.094, 0.103) if m else (0.080, 0.092, 0.104), subdiv=2),
                    self.skin, 'head'),
            lp.Part('jaw', lp.blob(HC + Vector((0, -0.002, -0.066)),
                                   (0.068, 0.062, 0.048) if m else (0.062, 0.058, 0.045), subdiv=1), self.skin, 'head'),
            lp.Part('nose', lp.blob(HC + Vector((0, -0.092, -0.014)),
                                    (0.020, 0.028, 0.032) if m else (0.017, 0.027, 0.034), subdiv=1,
                                    rotation=Euler((0.30 if not m else 0.1, 0, 0)).to_matrix()), self.skin, 'head'),
        ]
        if m:  # the jowls and a second chin
            for sgn in (1, -1):
                parts.append(lp.Part(f'jowl.{sgn}', lp.blob(HC + Vector((0.050 * sgn, -0.040, -0.075)),
                                                           (0.040, 0.040, 0.036), subdiv=1), self.skin, 'head'))
            parts.append(lp.Part('chin', lp.blob(HC + Vector((0, -0.045, -0.100)), (0.050, 0.044, 0.030), subdiv=1),
                                 self.skin, 'head'))
        for sgn in (1, -1):
            parts.append(lp.Part(f'eye.{sgn}', lp.blob(HC + Vector((0.030 * sgn, -0.083, 0.008)), (0.009, 0.005, 0.0075),
                                                      subdiv=1), self.eye, 'head'))
            # Bard: heavy and low, a frown he never quite loses. The Master: soft and arched.
            brow_rot = Euler((0, 0.20 * sgn, -0.16 * sgn)) if not m else Euler((0, -0.10 * sgn, 0.10 * sgn))
            parts.append(lp.Part(f'brow.{sgn}', lp.box(HC + Vector((0.033 * sgn, -0.085, 0.027 if not m else 0.034)),
                                                      (0.050, 0.016, 0.014 if not m else 0.011),
                                                      rotation=brow_rot.to_matrix()), self.hair, 'head'))
            parts.append(lp.Part(f'ear.{sgn}', lp.blob(HC + Vector((0.080 * sgn, 0.006, -0.002)), (0.012, 0.020, 0.028),
                                                      subdiv=1), self.skin, 'head'))
        return parts

    def hair_parts(self):
        if self.master:
            # bald on top; a white fringe from ear to ear round the back, and whiskers
            parts = []
            for sgn in (1, -1):
                parts.append(lp.Part(f'fringe.{sgn}', lp.jitter(
                    lp.blob(HC + Vector((0.076 * sgn, 0.030, -0.030)), (0.016, 0.048, 0.040), subdiv=1), 0.003, 3),
                    self.hair, 'head'))
            back = lp.loft([((0, 0.056, HC.z + 0.02), 0.080, 0.050), ((0, 0.064, HC.z - 0.03), 0.078, 0.048),
                            ((0, 0.056, HC.z - 0.07), 0.060, 0.040)], sides=9)
            parts.append(lp.Part('fringe_back', lp.jitter(back, 0.004, 7), self.hair, 'head'))
            for sgn in (1, -1):
                parts.append(lp.Part(f'whisker.{sgn}', lp.blob(HC + Vector((0.030 * sgn, -0.088, -0.050)),
                                                              (0.034, 0.014, 0.014), subdiv=1,
                                                              rotation=Euler((0, 0.3 * sgn, 0)).to_matrix()),
                                     self.hair, 'head'))
            return parts
        cap = lp.jitter(lp.blob(HC + Vector((0, 0.018, 0.012)), (0.088, 0.098, 0.108), subdiv=2), 0.005, 17)
        for v in cap.verts:  # cut away from the face
            if v.co.y < HC.y - 0.050 and v.co.z < HC.z + 0.046:
                v.co.y = HC.y - 0.050
        parts = [lp.Part('hair_cap', cap, self.hair, 'head')]
        sections = [(1.82, 0.045, 0.094, 0.082), (1.74, 0.066, 0.100, 0.076), (1.66, 0.082, 0.098, 0.060),
                    (1.58, 0.090, 0.090, 0.046)]
        parts.append(lp.Part('hair_fall', lp.jitter(lp.loft([((0, y, z), rx, ry) for z, y, rx, ry in sections], sides=8),
                                                    0.007, 23), self.hair,
                             lp.blend_weights([(1.50, 'hair'), (1.66, 'hair'), (1.74, 'head')])))
        if self.herald:
            return parts
        # a short, dark, close beard: jaw and chin only, and a moustache
        beard = lp.loft([((0, -0.050, 1.715), 0.072, 0.046), ((0, -0.066, 1.670), 0.078, 0.052),
                         ((0, -0.074, 1.628), 0.052, 0.042), ((0, -0.066, 1.604), 0.028, 0.026)], sides=8)
        parts.append(lp.Part('beard', lp.jitter(beard, 0.006, 41), self.hair, 'head'))
        for sgn in (1, -1):
            parts.append(lp.Part(f'moustache.{sgn}', lp.blob(HC + Vector((0.022 * sgn, -0.086, -0.050)),
                                                            (0.030, 0.014, 0.012), subdiv=1,
                                                            rotation=Euler((0, 0.3 * sgn, 0)).to_matrix()),
                                 self.hair, 'head'))
        return parts

    # --- arms and legs ------------------------------------------------------------------------

    def arms(self):
        parts = []
        sleeve = self.tunic
        b = self.s['build']
        fat = 1.2 if self.master else 1.0
        for s in ('L', 'R'):
            sgn = 1 if s == 'L' else -1
            sh, el, wr, tip = (self.j[f'shoulder.{s}'], self.j[f'elbow.{s}'], self.j[f'wrist.{s}'],
                               self.j[f'hand_tip.{s}'])
            parts.append(lp.Part(f'shoulder.{s}', lp.blob(sh + Vector((-0.010 * sgn, 0, -0.045)),
                                                          (0.062 * fat * b, 0.066 * fat, 0.050), subdiv=2), sleeve,
                                 lp.blend_weights([(sh.z - 0.10, f'upper_arm.{s}'), (sh.z + 0.02, 'chest')])))
            parts.append(lp.Part(f'upper_arm.{s}', lp.limb(sh + Vector((0, 0, -0.03)), el,
                                                           [0.066 * fat * b, 0.062 * fat * b, 0.056 * fat]), sleeve,
                                 f'upper_arm.{s}'))
            parts.append(lp.Part(f'elbow.{s}', lp.blob(el, (0.056 * fat, 0.056 * fat, 0.056 * fat), subdiv=1), sleeve,
                                 f'forearm.{s}'))
            d = (wr - el).normalized()
            if self.master:  # a wide, fur-cuffed sleeve
                parts.append(lp.Part(f'sleeve.{s}', lp.limb(el, wr + d * 0.02, [0.060, 0.068, 0.082]), sleeve,
                                     f'forearm.{s}'))
                parts.append(lp.Part(f'cuff.{s}', lp.limb(wr + d * 0.004, wr + d * 0.05, [0.088, 0.088], sides=8),
                                     self.hem, f'forearm.{s}'))
            else:  # a close wool sleeve, and a leather bracer on the bow arm's forearm
                parts.append(lp.Part(f'sleeve.{s}', lp.limb(el, wr, [0.056, 0.054, 0.046]), sleeve, f'forearm.{s}'))
                if s == 'L':
                    parts.append(lp.Part('bracer', lp.limb(el.lerp(wr, 0.45), wr + d * 0.01, [0.056, 0.050], sides=7),
                                         self.leather, 'forearm.L'))
            c = wr + (tip - wr) * 0.52
            parts.append(lp.Part(f'hand.{s}', lp.blob(c, (0.030 * fat, 0.040 * fat, 0.052), subdiv=1), self.skin,
                                 f'hand.{s}'))
        return parts

    def legs(self):
        parts = []
        r = 0.088 if self.master else 0.080
        for s in ('L', 'R'):
            hip, knee, ankle = self.j[f'hip.{s}'], self.j[f'knee.{s}'], self.j[f'ankle.{s}']
            parts.append(lp.Part(f'thigh.{s}', lp.limb(hip, knee, [r, r, r * 0.88], sides=8), self.tunic if self.master else self.hosem,
                                 f'thigh.{s}'))
            parts.append(lp.Part(f'knee.{s}', lp.blob(knee, (r * 0.9,) * 3, subdiv=1), self.hosem, f'shin.{s}'))
            parts.append(lp.Part(f'shin.{s}', lp.limb(knee, ankle, [r * 0.86, r * 0.80, r * 0.60], sides=8),
                                 self.hosem, f'shin.{s}'))
            x = ankle.x
            out = 0.012 * (1 if x > 0 else -1)
            sections = [(0.075, 0.046, 0.046, 0.048), (0.02, 0.064, 0.054, 0.064), (-0.06, 0.048, 0.056, 0.048),
                        (-0.14, 0.034, 0.052, 0.034), (-0.20, 0.030, 0.044, 0.028), (-0.225, 0.026, 0.026, 0.019)]
            rings = [((x + out * max(0.0, -y) / 0.225, y, zc), rw, rh) for y, zc, rw, rh in sections]
            parts.append(lp.Part(f'boot.{s}', lp.loft(rings, sides=8, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))),
                                 self.boot, f'foot.{s}'))
            if not self.master:  # high boots, to the calf
                parts.append(lp.Part(f'shaft.{s}', lp.limb(ankle + Vector((0, 0, -0.02)), ankle + Vector((0, 0, 0.26)),
                                                           [0.056, 0.060, 0.066], sides=8), self.boot, f'shin.{s}'))
            else:
                parts.append(lp.Part(f'shaft.{s}', lp.limb(ankle + Vector((0, 0, -0.02)), ankle + Vector((0, 0, 0.10)),
                                                           [0.056, 0.056], sides=8), self.boot, f'shin.{s}'))
        return parts

    # --- the herald's cap, surcoat band, shield and trumpet -------------------------------------

    def herald_gear(self):
        parts = []
        top = lp.blend_weights([(HIPS_Z + 0.1, 'spine'), (HIPS_Z + 0.34, 'chest')])
        rings = []                                     # a pale band across the surcoat
        for z in (1.30, 1.38):
            cy, rx, ry = self.at(z)
            rings.append(((0, cy, z), rx + 0.010, ry + 0.012))
        parts.append(lp.Part('band', lp.loft(rings, sides=12, cap_start=False, cap_end=False), self.hem, top))
        cap = lp.loft([((0, 0.012, HC.z + 0.062), 0.100, 0.104), ((0, 0.022, HC.z + 0.13), 0.078, 0.082),
                       ((0, 0.040, HC.z + 0.165), 0.028, 0.030)], sides=8)
        parts.append(lp.Part('cap', cap, self.tunic, 'head'))
        parts.append(lp.Part('cap_feather', lp.cone(HC + Vector((0.05, 0.02, 0.13)), HC + Vector((0.14, 0.12, 0.25)),
                                                    0.018, sides=4), self.pale, 'head'))
        return parts + self.shield() + self.trumpet() + (self.stuck_arrow() if self.arrow_in_shield else [])

    def shield(self):
        """A round shield facing forward (-Y): a pale field, a rim of Lake-town blue, a metal boss."""
        g = self.j['shield']
        centre = g + Vector((0, -0.075, 0.03))

        def disc(name, y0, y1, r, mat, x=0.0, z=0.0):
            rings = [((centre.x + x, centre.y + y0, centre.z + z), r, r), ((centre.x + x, centre.y + y1, centre.z + z), r, r)]
            return lp.Part(name, lp.loft(rings, sides=12, u=Vector((1, 0, 0)), v=Vector((0, 0, 1))), mat, 'shield')

        return [disc('shield_rim', 0.020, -0.006, SHIELD_R, self.tunic),
                disc('shield_field', 0.000, -0.016, SHIELD_R * 0.80, self.fletch),
                disc('shield_boss', -0.014, -0.050, SHIELD_R * 0.20, self.steel)]

    def trumpet(self):
        """A long brass trumpet, lying forward (-Y) from the grip at rest, its bell at the far end."""
        g = self.j['prop']
        a, b = g + Vector((0, 0.10, 0)), g + Vector((0, -0.46, 0))
        return [lp.Part('trumpet', lp.limb(a, b, [0.016, 0.018], sides=6), self.gold, 'prop'),
                lp.Part('trumpet_bell', lp.cone(b + Vector((0, -0.16, 0)), b + Vector((0, 0.04, 0)), 0.082, sides=8),
                        self.gold, 'prop'),
                lp.Part('trumpet_mouth', lp.limb(a, a + Vector((0, 0.03, 0)), [0.026, 0.026], sides=6), self.gold, 'prop')]

    def stuck_arrow(self):
        """Thorin's arrow, its head in the field above the boss, the shaft standing out and up."""
        g = self.j['shield']
        head = g + Vector((0.07, -0.090, 0.13))
        along = Vector((0.40, -0.62, 0.66)).normalized()
        tail = head + along * 0.62
        parts = [lp.Part('stuck_shaft', lp.limb(head - along * 0.03, tail, [0.022, 0.022], sides=5), self.black, 'shield')]
        side = along.cross(Vector((0, 0, 1))).normalized()
        for k, off in enumerate((side, -side, along.cross(side).normalized())):
            parts.append(lp.Part(f'stuck_fletch.{k}',
                                 lp.limb(tail - along * 0.02 + off * 0.045, tail - along * 0.20 + off * 0.012,
                                         [0.034, 0.008], sides=4), self.pale, 'shield'))
        return parts

    # --- the yew bow (Bard only; seen only in `fight`) -----------------------------------------

    BOW_HALF = 0.84       # half its length: as tall as he is, near enough, strung
    BOW_CURVE = 0.19      # how far its tips come back towards the archer from the grip

    def bow_point(self, t):
        g = self.j['bow']
        return Vector((g.x, g.y + self.BOW_CURVE * t * t, g.z + self.BOW_HALF * t))

    def bow(self):
        g = self.j['bow']
        pts = [self.bow_point(t) for t in (-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1)]
        rings = []
        for k, p in enumerate(pts):
            f = abs(k - 4) / 4
            rings.append(((p.x, p.y, p.z), 0.024 - 0.015 * f, 0.026 - 0.016 * f))
        parts = [lp.Part('bow_stave', lp.loft(rings, sides=6, cap_start=True, cap_end=True), self.wood, 'bow'),
                 lp.Part('bow_grip', lp.limb(g + Vector((0, 0, -0.10)), g + Vector((0, 0, 0.10)), [0.034] * 2, sides=6),
                         self.leather, 'bow')]
        for sgn in (-1, 1):  # a nock of horn at each tip
            tip = self.bow_point(sgn)
            parts.append(lp.Part(f'bow_nock.{sgn}', lp.blob(tip, (0.016, 0.016, 0.022), subdiv=1), self.steel, 'bow'))
        # the string: tip to the right hand, and the hand to the other tip. Weighted along its length
        # so the drawn string is a V and the unstrung rest pose never shows.
        hand = self.j['bow_nock']
        for sgn in (-1, 1):
            tip = self.bow_point(sgn)

            def w(co, tip=tip):
                t = min(1.0, max(0.0, (co - hand).length / max(1e-6, (tip - hand).length)))
                return {'bow_string': 1 - t, 'bow': t}
            parts.append(lp.Part(f'string.{sgn}', lp.limb(tip, hand, [0.0065] * 2, sides=4), self.cord, w))
        return parts

    ARROW = 0.98   # nock to point: the string hand reaches a draw's length from the grip, and a hand more

    def arrow(self):
        """The arrow on the string, lying along the line of the shot from the string hand forward.
        Ordinary: yew shaft, steel head, white fletching. The black arrow (ch. 14, Bard's last):
        a black shaft, a broad steel head and pale fletching, so it reads at night."""
        n = self.j['bow_nock'] + Vector((0, 0.02, 0.0))
        tip = n + Vector((0, -self.ARROW, 0))
        black = self.black_arrow
        shaft = self.black if black else self.wood
        r = 0.013 if black else 0.009
        parts = [lp.Part('arrow_shaft', lp.limb(n, tip, [r, r], sides=5), shaft, 'bow_arrow'),
                 lp.Part('arrow_head', lp.cone(tip + Vector((0, 0.01, 0)), tip + Vector((0, -0.085 if black else 0.06, 0)),
                                               0.030 if black else 0.016, sides=5), self.steel, 'bow_arrow')]
        for k in range(3):
            a = 2 * math.pi * k / 3
            off = Vector((math.cos(a), 0, math.sin(a))) * 0.016
            parts.append(lp.Part(f'arrow_fletch.{k}', lp.limb(n + off + Vector((0, -0.03, 0)), n + off * 0.3 + Vector((0, -0.17, 0)),
                                                           [0.012, 0.003], sides=4),
                                 self.pale if black else self.fletch, 'bow_arrow'))
        return parts

    # --- put together ---------------------------------------------------------------------------

    def parts(self):
        parts = self.body() + self.head() + self.hair_parts() + self.arms() + self.legs()
        if self.master:
            # a stout man's head is no smaller for it, and at this body's width it must not be
            for p in parts:
                if p.weights == 'head':
                    for v in p.bm.verts:
                        v.co = HC + (v.co - HC) * 1.16
        if self.master:
            parts += self.master_gear()
        elif self.herald:
            parts += self.herald_gear()
        else:
            parts += self.bard_gear() + (carried.arkenstone(self.j) if self.stone else self.bow() + self.arrow())
        return parts


def hold(pose, bone, bones, j, turn=None):
    base.hold(pose, j, bone, turn, bones)


def bard_fight(man):
    """Drawing the bow: he stands side-on to what he shoots at, the bow out in his left hand and
    the right drawn to the cheek, holds, looses and eases off. The string follows the right hand
    (`bow_string`), the bow stays upright in the left (`bow`), the arrow goes with the right hand
    (`bow_arrow`) and is gone from the loose until he nocks the next."""
    j, bones = man.j, man.bones
    grip_off = man._hand('L') - j['wrist.L']            # wrist to the middle of the hand
    nock_off = man._hand('R') - j['wrist.R']

    def pose_fn(p, jn):
        # 0 → 0.50 draw, 0.50 → 0.78 hold, 0.78 → 0.84 loose, then ease back to the ready
        if p < 0.50:
            d = p / 0.50
            d = d * d * (3 - 2 * d)
        elif p < 0.78:
            d = 1.0
        elif p < 0.84:
            d = 1.0 - (p - 0.78) / 0.06
        else:
            d = 0.0
        shake = max(0.0, 1 - abs(p - 0.86) / 0.07) * math.sin(base._tau(p * 9))   # the bow's kick
        # the arrow is gone from the loose until he nocks the next; there is no next black arrow
        gone = 0.0 if 0.79 <= p and (man.black_arrow or p < 0.90) else 1.0
        # the chest comes further round than the hips, so the rear shoulder is drawn back behind him
        pose = {
            'hips_loc': (0, 0, -0.012 - 0.01 * d),
            'hips': (0, 0, -62), 'spine': (0, 0, -16), 'chest': (2 * d, 0, -22),
            'neck': (0, 0, 28), 'head': (-1, 0, 34),
            'held_scale': {'bow_arrow': gone},
        }
        base._leg(pose, 'L', -6, 6, spread=-7)
        base._leg(pose, 'R', 8, 12, spread=7)
        ls = Vector((0.047, -0.20, 1.52))
        # the bow arm out, the grip level with the arrow (which lies on the line of the shot);
        # the string hand from the brace at the grip to the cheek
        grip = ls + Vector((-0.07, -0.64 - 0.02 * d, 0.08 + 0.01 * d + 0.012 * shake))
        brace = grip + Vector((0, 0.15, 0.02))
        anchor = Vector((-0.035, -0.04, 1.60))
        hand_at = brace.lerp(anchor, d)
        base.reach(pose, j, 'upper_arm.L', 'forearm.L', grip - grip_off, (0.3, 0.2, 1), bones)
        hold(pose, 'hand.L', bones, j)
        # the drawing elbow goes out to the side and back at the height of the shoulder: not up
        base.reach(pose, j, 'upper_arm.R', 'forearm.R', hand_at - nock_off, (-1.0, 0.5, -0.5), bones)
        hold(pose, 'hand.R', bones, j)
        for bone in ('bow', 'bow_string', 'bow_arrow'):
            hold(pose, bone, bones, j)
        return rig._hangs(pose, p, cloak_back=0, cloak_sway=0, hair_sway=0.8)
    return pose_fn


def herald_pose(man, fn, blowing=False):
    """`fn` with the shield carried before his left breast and the trumpet in his right hand, held low,
    or put to his lips (`blowing`)."""
    j, bones = man.j, man.bones
    grip = man._hand('R') - j['wrist.R']

    def pose_fn(p, jn):
        pose = fn(p, jn)
        ls, _ = base.placed(pose, j, 'upper_arm.L', bones)
        base.reach(pose, j, 'upper_arm.L', 'forearm.L', ls + Vector((-0.03, -0.27, -0.30)), (1.0, 0.5, -0.4), bones)
        hold(pose, 'hand.L', bones, j)
        hold(pose, 'shield', bones, j, (0, 0, -8))
        if blowing:
            pose['neck'] = (-4, 0, 0)
            pose['head'] = (-8, 0, 0)
            mouth, _ = base.placed(pose, j, 'head', bones)
            at = mouth + Vector((0, MOUTH.y - j['head'].y - 0.10, MOUTH.z - j['head'].z + 0.01))
            base.reach(pose, j, 'upper_arm.R', 'forearm.R', at - grip, (-1.0, 0.2, -0.6), bones)
            hold(pose, 'hand.R', bones, j)
            hold(pose, 'prop', bones, j, (-12 - 3 * math.sin(base._tau(2 * p)), 0, 0))
        else:
            hold(pose, 'prop', bones, j, (38, 0, 0))
        return pose
    return pose_fn


def build(mid, out_dir, black_arrow=False, arrow_in_shield=False, stone=False):
    look = MEN[mid]
    man = Man(mid, look, black_arrow, arrow_in_shield, stone)
    name = f'{mid}-black-arrow' if black_arrow else f'{mid}-arrow' if arrow_in_shield else f'{mid}-stone' if stone else mid
    out = out_dir / f'{name}.glb'
    blend = ROOT / 'assets' / 'characters' / mid / f'{mid}.blend'
    out_dir.mkdir(parents=True, exist_ok=True)
    blend.parent.mkdir(parents=True, exist_ok=True)
    arm = base.build_armature(mid, man.j, man.bones)
    mesh = lp.finish(mid, man.parts())
    base.bind(mesh, arm)
    table = rig.clips(HEIGHT, man.j)
    table['sit'] = rig.rest_clips(SEAT_RADIUS[mid])['sit']
    if man.stone:
        # only what the scene plays; the stone before his chest
        table = carried.clips(table, lambda fn: carried.holding(fn, man.j, man.bones, carried.ARKENSTONE_WIDTH, 0.62, -0.38))
    elif man.bard:
        table['fight'] = (2.4, bard_fight(man))
    if man.herald:
        # only what the scene plays: each clip is bytes a visitor downloads
        walk = herald_pose(man, table['walk'][1])
        idle = herald_pose(man, table['idle'][1])
        talk = herald_pose(man, table['talk'][1])
        made_clips = {'idle': (table['idle'][0], idle), 'walk': (table['walk'][0], walk), 'talk': (table['talk'][0], talk)}
        if not man.arrow_in_shield:
            made_clips['play'] = (2.0, herald_pose(man, table['idle'][1], blowing=True))
        table = made_clips
    made = base.make_clips(arm, table, man.j)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'{name}: {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    if not black_arrow and not arrow_in_shield and not stone:  # a variant's source is this script
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out}')


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = args[args.index('--only') + 1].split(',') if '--only' in args else list(MEN)
    out_dir = Path(args[args.index('--out-dir') + 1]) if '--out-dir' in args else ROOT / 'out' / 'models'
    for mid in only:
        lp.reset_scene()
        build(mid, out_dir)
        if mid == 'bard':   # the black arrow (ch. 14) is a second model of him, for #299's `becomes`
            lp.reset_scene()
            build(mid, out_dir, black_arrow=True)
            lp.reset_scene()
            build(mid, out_dir, stone=True)   # with the Arkenstone for Thorin's tomb (#306)
        if mid == HERALD:   # with Thorin's arrow in his shield (ch. 15)
            lp.reset_scene()
            build(mid, out_dir, arrow_in_shield=True)


if __name__ == '__main__':
    main()
