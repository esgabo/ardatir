// The riding clips (docs/MODELS.md, "Riding", #339): one small file per rig, the rig's bones and
// two clips, `ride` (at a halt) and `ride-walk` (with the beast's walk), no mesh. Shared by every
// rider of that rig, so only an event with a rider downloads it, and no character model carries
// it. Made by scripts/models/blender/ride.py. Used by the build and by tests.

/** `model:` paths under assets/. A rider of a kind with none goes on sitting. */
export const RIDE_FILES: Partial<Record<string, string>> = {
  hobbit: 'props/riding/hobbit-ride.glb',
  dwarf: 'props/riding/dwarf-ride.glb',
  wizard: 'props/riding/wizard-ride.glb',
};
