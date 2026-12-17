"""The old thrush and Roäc (#267): built, rigged, animated and exported.

    blender --background --python scripts/models/blender/birds.py -- [--only thrush|roac] [--out <dir>]

Writes `assets/characters/<id>/<id>.blend` and the raw exports `out/models/<id>.glb`;
`npm run model:pack` then compresses each into assets/ (docs/MODELS.md). The rig and its clips are
`bird_rig.py`, on the eagle rig's bones.

From The Hobbit: the thrush (chapters 11, 14 and 15) is a very big old bird, black, with dark
speckles on a yellow front; it cracks snails on the grey stone and follows the tongue of the men of
Dale. Roäc son of Carc (chapter 15) is a large raven far on in years: his sight and his wings are
failing and his crown has no feathers left. Everything else is our own, and chosen:

- **Thrush.** A round breast, a short dull-gold bill, a pale ring round a bright eye so the face
  reads on black, a few yellow flecks on the shoulders, brown legs, a square-ended tail.
- **Roäc.** Grown grey all over, with a paler ragged ruff; a bare pale crown; a heavy, hooked dark
  bill with a grey base and bristles over it; a milky eye under a brow; a gap-toothed wedge of a
  tail. He stands hunched, the head low and forward.

Both are drawn somewhat bigger than life so they read on a tile (Gabriel, #242): content gives the
thrush `scale: 0.32` and Roäc `scale: 0.5`. No film or series bird was looked at.

Low-poly and flat-shaded, one finish each (every feather a colour), so each is one draw call.

`--snail` writes `out/models/thrush-snail.glb` alone: the thrush with a snail in its bill, for the
secret door (#296): perched (`idle`), flying in (`fly`) and knocking the snail on its stone
(`fight`).
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import bird_rig  # noqa: E402
import eagle_rig as rig  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
X = Vector((1, 0, 0))

# Everything below is drawn for a bird one unit tall, then scaled to the height content gives it.
COMMON = {
    'hips': (0, 0.12, 0.42), 'spine': (0, 0.01, 0.52), 'chest': (0, -0.09, 0.61),
    'tail': (0, 0.24, 0.40),
}
LEFT = {
    'shoulder': (0.15, -0.07, 0.64), 'elbow': (0.175, 0.15, 0.51), 'wrist': (0.180, -0.07, 0.52),
    'hip': (0.09, 0.05, 0.36), 'heel': (0.10, 0.12, 0.21), 'ankle': (0.10, -0.01, 0.045), 'toe': (0.10, -0.15, 0.012),
}

BIRDS = {
    'thrush': {
        'height': 0.32 * 1.05,
        'joints': {
            'neck': (0, -0.16, 0.70), 'head': (0, -0.21, 0.79), 'head_top': (0, -0.23, 0.99),
            'jaw': (0, -0.34, 0.80), 'chin': (0, -0.50, 0.79),
            'tail_tip': (0, 0.78, 0.26), 'tip.L': (0.11, 0.52, 0.36),
        },
        'clips': dict(idle_seconds=3.2, talk_seconds=1.6, fly_seconds=0.5, quick=0.04),
        'colours': {
            'body': '#1d1b1f', 'body2': '#29262b', 'covert': '#242126', 'flight': '#151316', 'flight2': '#201d22',
            'breast': '#dcc36c', 'fleck': '#b79a4e', 'spot': '#2b2018', 'ruff': '#29262b', 'crown': '#1d1b1f',
            'bill': '#c29136', 'billtip': '#6a4a22', 'eye': '#e8d27a', 'pupil': '#0d0b0a', 'leg': '#8a6238',
            'tail': '#1a181b', 'tail2': '#262329',
        },
    },
    'roac': {
        'height': 0.5 * 1.05,
        'joints': {
            'neck': (0, -0.20, 0.68), 'head': (0, -0.28, 0.75), 'head_top': (0, -0.31, 0.98),
            'jaw': (0, -0.41, 0.76), 'chin': (0, -0.66, 0.70),
            'tail_tip': (0, 0.86, 0.17), 'tip.L': (0.11, 0.66, 0.26),
        },
        'clips': dict(idle_seconds=5.4, talk_seconds=3.0, fly_seconds=1.0, quick=0.10),
        'colours': {
            'body': '#585862', 'body2': '#696973', 'covert': '#63626c', 'flight': '#3f3e47', 'flight2': '#4d4c56',
            'breast': '#6a6a74', 'fleck': '#8b8a92', 'spot': '#4a4951', 'ruff': '#80808a', 'crown': '#bdab9b',
            'bill': '#8b8378', 'billtip': '#332e2c', 'eye': '#c6ccd2', 'pupil': '#59616b', 'leg': '#50463f',
            'tail': '#45444d', 'tail2': '#56555f',
        },
    },
}


def joints_of(spec):
    J = {**COMMON, **spec['joints']}
    J.pop('tip.L')
    J = {n: Vector(p) for n, p in J.items()}
    for name, (x, y, z) in {**LEFT, 'tip': spec['joints']['tip.L']}.items():
        J[f'{name}.L'] = Vector((x, y, z))
        J[f'{name}.R'] = Vector((-x, y, z))
    return J


def wing_parts(J, m, side, ragged):
    """One wing: on each bone a patch of coverts and the flight feathers behind it, flat in the plane
    the wing folds into (eagle_rig.wing_frame). `ragged` shortens every other primary."""
    tag = 'L' if side > 0 else 'R'
    parts = []

    def length(bone):
        head, tail, _ = rig.BONES[f'{bone}.{tag}']
        return (J[tail] - J[head]).length

    def plate(name, bone, outline, mat, offset, thick):
        o, d, n, c = rig.wing_frame(J, f'{bone}.{tag}', side)
        parts.append(lp.Part(f'{name}.{tag}', lp.prism(o, d, n, c, outline, thick, offset), mat, f'{bone}.{tag}'))

    la, lf, lh = length('arm'), length('fore'), length('hand')
    for bone, l, offset, wide in (('arm', la, 0.014, 0.085), ('fore', lf, 0.022, 0.08)):
        plate(f'{bone}-covert', bone, [(-0.02, wide), (l * 0.5, wide * 1.05), (l * 1.06, wide * 0.8),
                                       (l * 1.06, -0.05), (-0.02, -0.05)], m['covert'], offset, 0.010)
    for k in range(3):
        plate(f'arm-f{k}', 'arm', lp.feather_outline(0.02 + 0.09 * k, -0.04, 0.19, 0.11, 90 + 3 * k),
              (m['flight'], m['flight2'])[k % 2], 0.002, 0.005)
    for k in range(4):
        plate(f'fore-f{k}', 'fore', lp.feather_outline(0.02 + 0.06 * k, -0.04, 0.25 - 0.01 * k, 0.085, 90 + 3 * k),
              (m['flight2'], m['flight'])[k % 2], 0.006, 0.005)
    plate('hand-covert', 'hand', [(0, 0.08), (lh * 0.3, 0.065), (lh * 0.55, 0.01), (lh * 0.45, -0.09), (0, -0.08)],
          m['covert'], 0.030, 0.010)
    for k in range(5):
        root = (lh * (0.08 + 0.12 * k), -0.03)
        tip = (lh * (0.62 + 0.095 * k), -0.11 + 0.022 * k)
        along = (tip[0] - root[0], tip[1] - root[1])
        short = 0.86 if ragged and k % 2 else 1.0
        angle = math.degrees(math.atan2(-along[1], along[0]))
        plate(f'hand-f{k}', 'hand', lp.feather_outline(*root, math.hypot(*along) * short, 0.085, angle),
              (m['flight'], m['flight2'])[k % 2], 0.004 + 0.003 * (4 - k), 0.004)
    for k in range(3):   # flecks on the shoulder
        plate(f'fleck{k}', 'arm', lp.feather_outline(la * (0.2 + 0.28 * k), 0.035 - 0.03 * (k % 2), 0.055, 0.032, 70),
              m['fleck'], 0.028, 0.004)
    return parts


def body(J, m, roac):
    _, belly = rig._body_axis(J)
    rings = [((0, y, z), rx, rv) for y, z, rx, rv in [
        (0.27, 0.40, 0.045, 0.045),
        (0.17, 0.42, 0.125, 0.115),
        (0.05, 0.50, 0.170, 0.160),
        (-0.06, 0.58, 0.165, 0.155),
        (-0.14, 0.66, 0.125, 0.120),
        (-0.18, 0.72, 0.080, 0.080),
    ]]
    weights = lp.blend_weights([(0.45, 'hips'), (0.57, 'spine'), (0.65, 'chest'), (0.72, 'neck')])
    parts = [lp.Part('torso', lp.jitter(lp.loft(rings, sides=10, u=X, v=-belly), 0.006, 11), m['body'], weights)]
    centre = Vector((0, -0.105, 0.565))
    radii = Vector((0.135, 0.140, 0.150))
    chest = lp.blend_weights([(0.52, 'spine'), (0.60, 'chest')])
    parts.append(lp.Part('breast', lp.jitter(lp.blob(centre, radii, subdiv=2), 0.004, 12), m['breast'], chest))
    # the freckles (or, on an old bird, the loose pale feathers), scattered over the breast's face
    for k, (a, b) in enumerate([(-0.25, 0.35), (0.3, 0.28), (-0.62, 0.05), (0.02, 0.0), (0.64, 0.02),
                                (-0.32, -0.3), (0.36, -0.34), (-0.6, -0.55), (0.04, -0.62), (0.6, -0.62)]):
        d = Vector((a, -1.0, b)).normalized()
        at = centre + Vector((d.x * radii.x, d.y * radii.y, d.z * radii.z)) * 0.99
        parts.append(lp.Part(f'spot{k}', lp.blob(at, (0.021, 0.015, 0.027), subdiv=1), m['spot'], 'chest' if at.z > 0.56 else 'spine'))
    for sgn in (1, -1):
        parts.append(lp.Part(f'shoulder{sgn}', lp.blob((0.12 * sgn, -0.05, 0.62), (0.075, 0.12, 0.08), subdiv=1),
                             m['body2'], 'chest'))
    if roac:   # the ruff of an old bird's throat, ragged and pale
        for k, (x, y, z) in enumerate([(0.0, -0.23, 0.63), (0.07, -0.21, 0.65), (-0.07, -0.21, 0.65),
                                       (0.10, -0.15, 0.69), (-0.10, -0.15, 0.69), (0.0, -0.08, 0.75), (0.07, -0.09, 0.73)]):
            parts.append(lp.Part(f'ruff{k}', lp.cone((x, y, z), (x * 1.5, y + 0.03, z - 0.14 - 0.03 * (k % 2)), 0.038, sides=4),
                                 m['ruff'], 'neck' if z > 0.67 else 'chest'))
    return parts


def head(J, m, roac):
    HC = J['head'] + Vector((0, -0.04, 0.085))
    r = Vector((0.105, 0.130, 0.105))
    parts = [
        lp.Part('neck', lp.jitter(lp.limb(J['neck'] + Vector((0, 0.04, -0.03)), HC + Vector((0, 0.03, -0.02)),
                                          [0.115, 0.095, 0.082], sides=8), 0.004, 21),
                m['ruff'], lp.blend_weights([(0.68, 'chest'), (0.73, 'neck'), (0.82, 'head')])),
        lp.Part('skull', lp.jitter(lp.blob(HC, r, subdiv=2), 0.004, 22), m['body'], 'head'),
    ]
    if roac:   # bald: a bare pale crown, with a few wisps behind it
        parts.append(lp.Part('crown', lp.blob(HC + Vector((0, -0.01, 0.055)), (0.086, 0.108, 0.064), subdiv=2), m['crown'], 'head'))
        for k, x in enumerate((-0.05, 0.0, 0.05)):
            parts.append(lp.Part(f'wisp{k}', lp.cone(HC + Vector((x, 0.09, 0.04)), HC + Vector((x * 1.5, 0.19, 0.01)), 0.022, sides=3),
                                 m['ruff'], 'head'))
    front = HC + Vector((0, -r.y * 0.85, -0.005))
    long, deep = (0.26, 0.062) if roac else (0.16, 0.038)
    bend = front + Vector((0, -long * 0.72, -0.012))
    tip = front + Vector((0, -long, -0.075 if roac else -0.035))
    parts += [
        lp.Part('bill', lp.limb(front, bend, [deep, deep * 0.78, deep * 0.55], sides=6), m['bill'], 'head'),
        lp.Part('billtip', lp.limb(bend, tip, [deep * 0.55, deep * 0.32, 0.006], sides=6), m['billtip'], 'head'),
        lp.Part('jaw', lp.limb(front + Vector((0, 0.01, -deep * 0.9)), front + Vector((0, -long * 0.75, -deep * 0.95)),
                               [deep * 0.65, deep * 0.45, 0.010], sides=6), m['billtip' if roac else 'bill'], 'jaw'),
    ]
    if roac:
        parts.append(lp.Part('bristles', lp.cone(front + Vector((0, 0.02, 0.04)), front + Vector((0, -0.11, 0.045)), 0.040, sides=4),
                             m['flight'], 'head'))
    for sgn in (1, -1):
        at = HC + Vector((r.x * 0.86 * sgn, -0.055, 0.012))
        parts += [
            lp.Part(f'eye{sgn}', lp.blob(at, (0.022, 0.030, 0.030), subdiv=1), m['eye'], 'head'),
            lp.Part(f'pupil{sgn}', lp.blob(at + Vector((0.015 * sgn, -0.004, 0)), (0.012, 0.017, 0.018), subdiv=1), m['pupil'], 'head'),
        ]
        if roac:
            parts.append(lp.Part(f'brow{sgn}', lp.box(at + Vector((0.004 * sgn, 0, 0.038)), (0.035, 0.085, 0.022)), m['ruff'], 'head'))
    return parts


def legs(J, m):
    parts = []
    for sgn in (1, -1):
        s = 'L' if sgn > 0 else 'R'
        hip, heel, ankle = J[f'hip.{s}'], J[f'heel.{s}'], J[f'ankle.{s}']
        parts += [
            lp.Part(f'thigh.{s}', lp.blob((hip + heel) / 2 + Vector((0, 0, 0.02)), (0.058, 0.075, 0.105), subdiv=1),
                    m['body2'], lp.blend_weights([(0.22, f'upper.{s}'), (0.34, 'hips')])),
            lp.Part(f'tarsus.{s}', lp.limb(heel, ankle, [0.026, 0.022, 0.024], sides=5), m['leg'], f'lower.{s}'),
        ]
        for k, angle in enumerate((-30, 0, 30)):
            a = math.radians(angle)
            end = ankle + Vector((math.sin(a) * 0.12 * sgn, -math.cos(a) * 0.13, -0.032))
            parts.append(lp.Part(f'toe{k}.{s}', lp.limb(ankle, end, [0.020, 0.016, 0.007], sides=4), m['leg'], f'foot.{s}'))
        parts.append(lp.Part(f'hallux.{s}', lp.limb(ankle, ankle + Vector((0, 0.11, -0.032)), [0.020, 0.016, 0.007], sides=4),
                             m['leg'], f'foot.{s}'))
    return parts


def tail(J, m, roac):
    """Five feathers fanned from the rump: square-ended on the thrush, a ragged wedge on the raven."""
    origin = J['tail']
    d = (J['tail_tip'] - origin).normalized()
    n = Vector((0, -d.z, d.y))
    c = d.cross(n)
    full = (J['tail_tip'] - origin).length
    parts = []
    for k, angle in enumerate((-16, -8, 0, 8, 16)):
        short = (1 - abs(angle) / 16 * 0.14 - (0.09 if k % 2 else 0.0)) if roac else 1 - abs(angle) / 16 * 0.03
        a = math.radians(angle)
        e, f = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        l = full * short
        pts = [(0, 0.042), (0.82 * l, 0.042), (l, 0), (0.82 * l, -0.042), (0, -0.042)]
        outline = [(e[0] * s + f[0] * w, e[1] * s + f[1] * w) for s, w in pts]
        parts.append(lp.Part(f'tail{k}', lp.prism(origin, d, n, c, outline, 0.016, 0.012 * (k % 2)),
                             m['tail'] if k % 2 == 0 else m['tail2'], 'tail'))
    return parts


SNAIL_CLIPS = ('idle', 'fly')   # and `fight`, the knock


def snail_parts(J, m, roac):
    """A grey-brown snail held in the bill's tip: the shell's whorl, a smaller turn and its mouth."""
    at = J['snail']
    return [lp.Part('shell', lp.blob(at, (0.060, 0.060, 0.060), subdiv=1), m['shell'], 'snail'),
            lp.Part('whorl', lp.blob(at + Vector((0.040, 0.012, 0.012)), (0.038, 0.038, 0.038), subdiv=1), m['shell2'], 'snail'),
            lp.Part('spire', lp.cone(at + Vector((0.064, 0.012, 0.012)), at + Vector((0.100, 0.020, 0.030)), 0.020, sides=5),
                    m['shell2'], 'snail'),
            lp.Part('foot', lp.blob(at + Vector((-0.012, -0.010, -0.052)), (0.030, 0.050, 0.022), subdiv=1), m['flesh'], 'snail')]


def build(who, out_dir, snail=False):
    spec = BIRDS[who]
    lp.reset_scene()  # before any material: a reset would delete them
    m = {name: lp.material(f'{who}-{name}', colour) for name, colour in spec['colours'].items()}
    J = joints_of(spec)
    roac = who == 'roac'
    parts = (body(J, m, roac) + head(J, m, roac) + legs(J, m) + tail(J, m, roac)
             + wing_parts(J, m, 1, roac) + wing_parts(J, m, -1, roac))
    bones, stem = rig.BONES, who
    if snail:
        stem, bones = f'{who}-snail', dict(rig.BONES, snail=('snail', 'snail_tip', 'head'))
        tip = J['chin'] + Vector((0, -0.03, -0.012))
        J['snail'], J['snail_tip'] = tip, tip + Vector((0, -0.08, 0))
        m.update({k: lp.material(f'{who}-{k}', c) for k, c in (('shell', '#b0946a'), ('shell2', '#6f5538'), ('flesh', '#c9b98f'))})
        parts += snail_parts(J, m, roac)

    # stand it on the ground, then make it as tall as content draws it
    low = min(v.co.z for p in parts for v in p.bm.verts)
    high = max(v.co.z for p in parts for v in p.bm.verts)
    k = spec['height'] / (high - low)
    for p in parts:
        bmesh.ops.translate(p.bm, vec=(0, 0, -low), verts=p.bm.verts)
        bmesh.ops.scale(p.bm, vec=(k, k, k), verts=p.bm.verts)
    for name in J:
        J[name] = (J[name] - Vector((0, 0, low))) * k

    arm = base.build_armature(stem, J, bones)
    mesh = lp.finish(stem, parts)
    base.bind(mesh, arm)
    table = bird_rig.clips(spec['height'], **spec['clips'])
    if snail:
        table = {c: table[c] for c in SNAIL_CLIPS}
        table['fight'] = (bird_rig.KNOCK_SECONDS, bird_rig.pose_knock(spec['height']))
    made = base.make_clips(arm, table, J)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f'{who}: {spec["height"]:.2f} m, {tris} triangles, {len(arm.data.bones)} bones, clips: '
          + ', '.join(f'{n} ({f} frames)' for n, f in made))
    out = out_dir / f'{stem}.glb'
    if not snail:
        blend = ROOT / 'assets' / 'characters' / who / f'{who}.blend'
        blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    base.export_glb(out, [arm, mesh])
    print(f'wrote {out}')


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out_dir = Path(args[args.index('--out') + 1]) if '--out' in args else ROOT / 'out' / 'models'
    out_dir.mkdir(parents=True, exist_ok=True)
    if '--snail' in args:
        build('thrush', out_dir, snail=True)
        return
    for who in [args[args.index('--only') + 1]] if '--only' in args else BIRDS:
        build(who, out_dir)


if __name__ == '__main__':
    main()
