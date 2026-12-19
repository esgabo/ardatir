// What every kit's painted parts read as, packed (#410). `kit.Painted` used to write already-linear colours
// into a byte colour layer, which Blender keeps as sRGB and the exporter converts to linear again, so every
// painted part (a tile's terrain and earth sides, the lids, the burnable and sinking parts) was drawn about
// ten times darker than its script says. The layer is float now (#412) and `kit.tuned` carries the old tone
// on purpose for the parts whose colours were tuned against it (terrain, earth sides, lids and the rest), so
// the packed colours are what they were before #410. This table is those colours, measured on the kits as
// they stood before the fix (the mean linear colour of each part's vertices), and a part that drifts from
// it, brighter or darker, fails. It is the look as it stood, not a record of what was signed off: only the
// Unexpected Party and the first look batch were.
// The parts built at their stated colours instead (`tuned=False`) are the exceptions, each with its reason:
//   * Mirkwood's crowns, canopy, feast and ground: the corrected colours of #292 (the canopy was black blocks);
//     only its earth sides are in the old tone, so they match every other tile's.
//   * the fir glade's burning firs and its heaps of wood: the rim firs beside them are flat materials of the
//     same greens, and the ring was a tenth as bright (review of PR 414).
//   * the Elvenking's cell doors (#293): barred leaves of the kit's own flat oak and iron, shown beside flat
//     oak and iron posts, so they are the colours their script states.
//   * Lake-town's quarters, hall, bridge planks and loose stores (#276, the hall rebuilt with its feast in #295,
//     the stores a part since #300): houses, barrels and racks whose walls, posts and wood are painted in
//     the same palette as the flat piles, decks and boats round them, so they are the colours their script states.
//   * the treasure hall's ground (#278): its gold lies beside flat gold coins and cups, so it is the colours
//     its script states (its earth sides and lid are in the old tone, like every other tile's).
//   * the secret door's leaves and the flake over its keyhole (#277): flush in a flat wall of the same colour;
//     and its three lying picks (#296), flat wood and iron.
//   * the Front Gate's ground, wall, fallen stones, arms and rope (#280): beside flat rock, so they are the
//     colours their script states (its earth sides are in the old tone, like every other tile's).
//   * the Dale camp's ground, ruins and tents, Thorin's tent cover and pallet (#281): the Front Gate's
//     valley again, so they are the colours their script states (its earth sides are in the old tone).
//   * Gollum's two moored boats: they swap with `gollum-boat.glb`, so they are the model's own hull colours.
//   * the auction's silver spoons and Bilbo's sword (#282, #308): new, so the colours their script states.
//   * the trolls' camp's hiding place (#307, `trolls-camp-return.glb`): stones, pit, gold and spades
//     beside flat stone and the figures' own spades and sacks, so they are the colours their script
//     states (the clearing round them is *Roast Mutton*'s, in the old tone).
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');

type Rgb = [number, number, number];

/** Mean linear colour of the vertices of each painted part, by the node the part is named for. */
async function painted(file: string): Promise<Record<string, Rgb>> {
  const bytes = fs.readFileSync(path.join(root, file));
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
  const sums: Record<string, { sum: Rgb; n: number }> = {};
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const c = mesh.isMesh ? mesh.geometry.getAttribute('color') : undefined;
    if (!c) return;
    let part = mesh as THREE.Object3D;
    while (part.parent && part.parent !== gltf.scene) part = part.parent;
    const s = (sums[part.name] ??= { sum: [0, 0, 0], n: 0 });
    for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) s.sum[k] += c.getComponent(i, k);
    s.n += c.count;
  });
  return Object.fromEntries(Object.entries(sums).map(([k, s]) => [k, s.sum.map((v) => v / s.n) as Rgb]));
}

const BEFORE_410: Record<string, Record<string, Rgb>> = {
  'assets/kits/dale/dale-camp.glb': {
    'cover-tent': [0.1769, 0.1223, 0.0710],
    dale: [0.2646, 0.2244, 0.1639],
    plinth: [0.0536, 0.0426, 0.0292],
    'sink-after': [0.3975, 0.3325, 0.2488],
    // taken out of `sink-after` as it was (#305): the one grey, `#70736f`
    'sink-blanket': [0.1620, 0.1714, 0.1590],
    terrain: [0.2778, 0.2497, 0.1501],
  },
  'assets/kits/erebor/front-gate.glb': {
    plinth: [0.0530, 0.0422, 0.0289],
    'sink-breach-low': [0.4000, 0.3472, 0.2706],
    'sink-breach-up': [0.4140, 0.3600, 0.2803],
    'sink-rope': [0.5451, 0.3922, 0.1765],
    'sink-rubble': [0.4130, 0.3584, 0.2787],
    'sink-wall-crown': [0.4101, 0.3567, 0.2787],
    'sink-wall-lower': [0.3670, 0.3175, 0.2462],
    'sink-weapons': [0.3951, 0.3043, 0.2206],
    terrain: [0.2705, 0.2436, 0.1566],
  },
  'assets/kits/erebor/secret-door.glb': {
    plinth: [0.0953, 0.0799, 0.0552],
    // The leaves are untuned, their wall's own colour; the low means are the keyhole's many dark corners
    // (most of all on the shut leaf, which is a bare face of four).
    'sink-door-shut': [0.0200, 0.0191, 0.0143],
    'sink-door-a1': [0.0671, 0.0627, 0.0545],
    'sink-door-a2': [0.0671, 0.0627, 0.0545],
    'sink-door-open': [0.0671, 0.0627, 0.0545],
    'sink-flake': [0.2745, 0.2549, 0.2314],
    'sink-pick-dwalin': [0.0774, 0.0520, 0.0406],
    'sink-pick-gloin': [0.0774, 0.0520, 0.0406],
    'sink-pick-thorin': [0.0774, 0.0520, 0.0406],
    terrain: [0.0732, 0.0754, 0.0237],
  },
  'assets/kits/shire/bag-end.glb': {
    'cover-hill': [0.0439, 0.1311, 0.0080],
    hill: [0.0645, 0.0329, 0.0063],
    plinth: [0.0842, 0.0339, 0.0116],
    terrain: [0.0603, 0.1365, 0.0081],
  },
  // the day of the auction (#282): the party's ground, Hill and lid, and what #308 moves about, at
  // their stated colours
  'assets/kits/shire/bag-end-auction.glb': {
    'cover-hill': [0.0439, 0.1311, 0.0080],
    hill: [0.0645, 0.0329, 0.0063],
    plinth: [0.0842, 0.0339, 0.0116],
    'sink-home-chair': [0.1167, 0.0510, 0.0255],
    'sink-lot-chair': [0.2061, 0.1342, 0.0819],
    'sink-payment': [0.8634, 0.5907, 0.1762],
    'sink-spoons': [0.6667, 0.7098, 0.7608],
    'sink-sword': [0.5398, 0.4338, 0.3166],
    terrain: [0.0603, 0.1365, 0.0081],
  },
  'assets/kits/beorn/beorns-house.glb': {
    plinth: [0.0821, 0.0318, 0.0124],
    'sink-flowers': [0.3157, 0.1964, 0.1605],
    terrain: [0.0375, 0.0882, 0.0081],
  },
  'assets/kits/elvenking-halls/elvenkings-halls.glb': {
    'cover-cellar': [0.0416, 0.0381, 0.0242],
    'cover-cells': [0.0368, 0.0379, 0.0190],
    'cover-hall': [0.0429, 0.0403, 0.0244],
    plinth: [0.0354, 0.0284, 0.0194],
    'sink-keys': [0.0039, 0.0039, 0.0000],
    'sink-door-n0': [0.0614, 0.0405, 0.0301],
    'sink-door-n1': [0.0614, 0.0405, 0.0301],
    'sink-door-n2': [0.0614, 0.0405, 0.0301],
    'sink-door-n3': [0.0614, 0.0405, 0.0301],
    'sink-door-n4': [0.0614, 0.0405, 0.0301],
    'sink-door-n5': [0.0614, 0.0405, 0.0301],
    'sink-door-s0': [0.0614, 0.0405, 0.0301],
    'sink-door-s1': [0.0614, 0.0405, 0.0301],
    'sink-door-s2': [0.0614, 0.0405, 0.0301],
    'sink-door-s3': [0.0614, 0.0405, 0.0301],
    'sink-door-s4': [0.0614, 0.0405, 0.0301],
    'sink-door-s5': [0.0614, 0.0405, 0.0301],
    'sink-door-thorin': [0.0569, 0.0461, 0.0392],
    terrain: [0.0269, 0.0241, 0.0163],
  },
  'assets/kits/eyrie/fir-glade.glb': {
    'burn-firs-1': [0.0538, 0.1240, 0.0457],
    'burn-firs-2': [0.0604, 0.1333, 0.0482],
    'burn-firs-3': [0.0582, 0.1344, 0.0479],
    'burn-firs-4': [0.0573, 0.1261, 0.0471],
    'burn-firs-5': [0.0568, 0.1311, 0.0468],
    'burn-firs-6': [0.0617, 0.1365, 0.0493],
    'burn-firs-7': [0.0538, 0.1240, 0.0457],
    'burn-firs-8': [0.0604, 0.1333, 0.0482],
    plinth: [0.0792, 0.0314, 0.0128],
    'sink-wood': [0.1395, 0.0706, 0.0280],
    terrain: [0.0307, 0.0237, 0.0101],
  },
  'assets/kits/mirkwood/forest-gate.glb': {
    plinth: [0.0914, 0.0329, 0.0114],
    'sink-packs': [0.0517, 0.0141, 0.0039],
    'sink-watcher': [0.0000, 0.0000, 0.0000],
    terrain: [0.0598, 0.1205, 0.0089],
  },
  'assets/kits/goblin-town/goblin-town.glb': {
    'cover-cave': [0.1433, 0.1381, 0.1253],
    'cover-cavern': [0.0958, 0.0820, 0.0632],
    plinth: [0.0541, 0.0391, 0.0259],
    'sink-crack': [0.0265, 0.0216, 0.0152],
    terrain: [0.0562, 0.0403, 0.0267],
  },
  'assets/kits/gollums-lake/gollums-lake.glb': {
    plinth: [0.0233, 0.0187, 0.0152],
    'sink-boat-islet': [0.0553, 0.0335, 0.0197],
    'sink-boat-landing': [0.0553, 0.0335, 0.0197],
    'sink-daylight': [0.0942, 0.1090, 0.1167],
    terrain: [0.0232, 0.0201, 0.0171],
  },
  'assets/kits/shire/green-dragon.glb': {
    banks: [0.0589, 0.1453, 0.0092],
    plinth: [0.0914, 0.0350, 0.0100],
    terrain: [0.0881, 0.1095, 0.0127],
    water: [0.0039, 0.0450, 0.1363],
  },
  'assets/kits/rivendell/last-homely-house.glb': {
    cliff: [0.1056, 0.0862, 0.0545],
    plinth: [0.0800, 0.0320, 0.0124],
    terrain: [0.0983, 0.1430, 0.0443],
    water: [0.0062, 0.0659, 0.1667],
  },
  'assets/kits/mirkwood/mirkwood.glb': {
    'cover-canopy': [0.0165, 0.0392, 0.0173],
    crowns: [0.0165, 0.0392, 0.0173],
    plinth: [0.0923, 0.0337, 0.0117],
    'sink-feast': [0.4479, 0.3607, 0.2326],
    terrain: [0.0655, 0.0567, 0.0249],
  },
  'assets/kits/bree/prancing-pony.glb': {
    plinth: [0.0858, 0.0323, 0.0120],
    terrain: [0.0684, 0.1269, 0.0144],
  },
  // the tomb (#279), packed as built: the flags untuned as the hall's ground is, the plinth tuned
  'assets/kits/erebor/thorins-tomb.glb': {
    plinth: [0.0350, 0.0283, 0.0196],
    terrain: [0.1307, 0.1102, 0.1330],
  },
  'assets/kits/erebor/treasure-hall.glb': {
    'cover-hall': [0.0470, 0.0402, 0.0292],
    plinth: [0.0353, 0.0286, 0.0197],
    // untuned: the cup and the mail are their flat metals' colours, the ground the stated gold and stone
    // (the mail's mean is the coat alone since #298: its stake is no longer part of it)
    'sink-cup': [0.5592, 0.3380, 0.1188],
    'sink-mithril': [0.6010, 0.5451, 0.4784],
    terrain: [0.2858, 0.1853, 0.1011],
  },
  'assets/kits/lake-town/lake-town.glb': {
    plinth: [0.0865, 0.0396, 0.0394],
    'sink-bridge-planks': [0.1692, 0.0894, 0.0384],
    // the camp holds the ruin's charred beams and stumps and two boats since #300, which darken its mean
    'sink-camp': [0.2492, 0.2061, 0.1299],
    'sink-e': [0.1809, 0.1270, 0.0696],
    'sink-hall': [0.1976, 0.1250, 0.0668],
    'sink-lanterns': [0.0588, 0.0314, 0.0235],
    'sink-n': [0.1658, 0.1150, 0.0660],
    'sink-ne': [0.1541, 0.1087, 0.0640],
    'sink-nw': [0.1573, 0.1114, 0.0644],
    'sink-shelters': [0.3403, 0.2572, 0.1356],
    'sink-stores': [0.0979, 0.0687, 0.0486],
    'sink-w': [0.1351, 0.0912, 0.0495],
    terrain: [0.0413, 0.0395, 0.0145],
  },
  'assets/kits/trollshaws/trolls-camp.glb': {
    crag: [0.0522, 0.0406, 0.0275],
    plinth: [0.0801, 0.0331, 0.0121],
    terrain: [0.0619, 0.0336, 0.0097],
  },
  'assets/kits/trollshaws/trolls-camp-return.glb': {
    crag: [0.0525, 0.0409, 0.0277],
    plinth: [0.0800, 0.0333, 0.0123],
    'sink-cache-gold': [0.8634, 0.5907, 0.1762],
    'sink-cache-pit': [0.1867, 0.1581, 0.1269],
    'sink-cache-spades': [0.1988, 0.1412, 0.1130],
    'sink-cache-stones': [0.2887, 0.2652, 0.2247],
    terrain: [0.0620, 0.0336, 0.0097],
  },
};

// One code of an 8-bit colour is 0.0039: the packer keeps colours in bytes, so that is the least a part
// can move without anything having changed. A part that was drawn through a second conversion, or
// through none, is out by a factor of ten.
const within = (got: number, want: number) => Math.abs(got - want) <= 0.004 + 0.03 * want;

describe('the painted parts of every kit keep the look that was signed off', () => {
  for (const [file, parts] of Object.entries(BEFORE_410)) {
    it(`${file}: every painted part is listed, and its colours are the signed-off ones`, async () => {
      const got = await painted(file);
      expect(Object.keys(got).sort(), 'a painted part with no row here, or a row with no part').toEqual(Object.keys(parts).sort());
      for (const [name, want] of Object.entries(parts)) {
        for (let k = 0; k < 3; k++) {
          expect(within(got[name][k], want[k]), `${file} ${name} channel ${'rgb'[k]}: ${got[name][k].toFixed(4)}, signed off ${want[k]}`).toBe(true);
        }
      }
    });
  }

  it('the fir glade ring burns firs as green as the rim firs beside it, which are flat #3b6440', async () => {
    // linear green of #3b6440 is 0.125; an untuned part keeps it, a tuned one comes out a tenth of it
    const got = await painted('assets/kits/eyrie/fir-glade.glb');
    for (let n = 1; n <= 8; n++) expect(got[`burn-firs-${n}`][1], `burn-firs-${n} green`).toBeGreaterThan(0.1);
  });

  it('Gollum’s moored boats are the colour of the boat model they swap with', async () => {
    const bytes = fs.readFileSync(path.join(root, 'assets/characters/gollum/gollum-boat.glb'));
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
    let wood: THREE.Color | undefined;
    gltf.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && m.name === 'wood') wood = m.color;
    });
    expect(wood, 'the boat model has a `wood` finish').toBeDefined();
    const got = (await painted('assets/kits/gollums-lake/gollums-lake.glb'))['sink-boat-islet'];
    // the hull's outside and its darker lining: between the lining's colour and the wood's
    for (let k = 0; k < 3; k++) {
      const w = [wood!.r, wood!.g, wood!.b][k];
      expect(got[k], `channel ${'rgb'[k]}`).toBeGreaterThan(w * 0.5);
      expect(got[k], `channel ${'rgb'[k]}`).toBeLessThanOrEqual(w * 1.05);
    }
  });

  it('every kit in assets/ is in the table', () => {
    const kits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        if (e.isDirectory()) walk(`${dir}/${e.name}`);
        else if (e.name.endsWith('.glb')) kits.push(`${dir}/${e.name}`);
      }
    };
    walk('assets/kits');
    expect(kits.sort()).toEqual(Object.keys(BEFORE_410).sort());
  });

  it('kit.py writes a float colour layer, as the exporter reads one as linear', () => {
    const kit = fs.readFileSync(path.join(root, 'scripts/models/blender/kit.py'), 'utf8');
    expect(kit).toMatch(/layers\.float_color\.new\(/);
    expect(kit).not.toMatch(/layers\.color\.new\(/);
  });
});
