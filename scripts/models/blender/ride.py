"""The riding clips of each rig (#339): a file of bones and two clips, no mesh.

    blender --background --python scripts/models/blender/ride.py

Writes `out/models/<body>-ride.glb` for `hobbit`, `dwarf` and `wizard`; pack each into
`assets/props/riding/` (docs/MODELS.md, "Riding"; the packer drops a channel that never leaves
rest, and the site puts it back from the file's own nodes):

    npm run model:pack -- out/models/dwarf-ride.glb props/riding/dwarf-ride.glb

The site adds `ride` and `ride-walk` to the model of whoever rides a pony or a horse
(src/data/ride.ts), so no character's model carries them. Each rig is the one its models are built
on: the hobbit's with the travelling cloak (Bilbo rides in it), the dwarf's at width 1 (the others
differ only across), the wizard's.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import dwarf_rig  # noqa: E402
import hobbit_rig as base  # noqa: E402
import lowpoly as lp  # noqa: E402
import wizard_rig  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]


def table(pose):
    return {'ride': (base.RIDE_SECONDS, pose),
            'ride-walk': (base.RIDE_WALK_SECONDS, lambda p, j: pose(p, j, walking=True))}


def bodies():
    """body -> (joints, bones, clips)."""
    hobbit = base.cloak_joints(base.joints_for(1.05))
    return {
        'hobbit': (hobbit, base.CLOAK_BONES, base.with_cloak(table(base.pose_ride))),
        'dwarf': (dwarf_rig.joints_for(1.35), dwarf_rig.BONES, table(dwarf_rig.pose_ride)),
        'wizard': (wizard_rig.joints_for(1.75), wizard_rig.BONES, table(wizard_rig.pose_ride)),
    }


def main():
    for body in ('hobbit', 'dwarf', 'wizard'):
        lp.reset_scene()
        joints, bones, clips = bodies()[body]
        arm = base.build_armature(f'{body}-ride', joints, bones)
        made = base.make_clips(arm, clips, joints)
        out = ROOT / 'out' / 'models' / f'{body}-ride.glb'
        out.parent.mkdir(parents=True, exist_ok=True)
        base.export_glb(out, [arm])
        print(f'{body}-ride: {len(arm.data.bones)} bones, clips: ' + ', '.join(f'{n} ({f})' for n, f in made))


if __name__ == '__main__':
    main()
