// An army's place on the diorama is a pure function of t: position along its keyframes,
// heading from its travel (kept through pauses), and a smooth wheel when it turns. Outside a
// battle it is a crowd (#253): no banner; spiders have a look of their own; and it stands on a
// kit's ground as the figures do.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Army, EventDetail, Faction } from '../src/data/types';
import { armyHeadings, armyHeight, createArmies, sampleArmy } from '../src/scene/armies';
import { readArmies } from '../scripts/content/factions';
import { groundHeight } from '../src/scene/diorama';
import { createDioramaStage } from '../src/scene/dioramaStage';
import { parseModel } from '../src/scene/models';
import { QUALITY } from '../src/scene/quality';
import { sideFactions } from '../src/sides';

const army: Army = {
  faction: 'goblins', size: 'large', keyframes: [
    { t: 0, x: -13, z: -13, action: 'idle' },
    { t: 0.2, x: -13, z: -13, action: 'idle' },
    { t: 0.4, x: -3, z: -3, action: 'run' },
    { t: 0.6, x: -3, z: -3, action: 'fight' },
    { t: 0.8, x: -13, z: -13, action: 'run' },
  ],
};

describe('sampleArmy', () => {
  it('moves between keyframes and runs when the next keyframe says so', () => {
    expect(sampleArmy(army, 0.3)).toMatchObject({ x: -8, z: -8, action: 'run', moving: true });
    expect(sampleArmy(army, 0.5)).toMatchObject({ x: -3, z: -3, action: 'fight', moving: false });
  });

  it('faces its first march while it waits offstage, and keeps facing that way when it stops', () => {
    const ahead = Math.atan2(1, 1);
    expect(sampleArmy(army, 0).heading).toBeCloseTo(ahead);
    expect(sampleArmy(army, 0.5).heading).toBeCloseTo(ahead);
  });

  it('wheels round smoothly when it turns back, then faces the way it flees', () => {
    const back = Math.atan2(-1, -1);
    const start = sampleArmy(army, 0.6).heading, mid = sampleArmy(army, 0.6125).heading, end = sampleArmy(army, 0.7).heading;
    expect(start).toBeCloseTo(Math.atan2(1, 1));
    expect(Math.abs(Math.atan2(Math.sin(mid - start), Math.cos(mid - start)))).toBeGreaterThan(0.1);
    expect(Math.atan2(Math.sin(end - back), Math.cos(end - back))).toBeCloseTo(0);
  });

  it('gives the same answer every time (scrubbing and deep links)', () => {
    expect(sampleArmy(army, 0.37)).toEqual(sampleArmy(army, 0.37));
  });
});

describe('sampleArmy past its last keyframe (#302)', () => {
  const turned: Army = {
    faction: 'goblins', size: 'small', keyframes: [
      { t: 0, x: 0, z: 0, action: 'idle' },
      { t: 0.4, x: 0, z: 4, action: 'walk' },
      { t: 0.41, x: 4, z: 4, action: 'walk' },
    ],
  };

  it('keeps the way it turned to, however short the last march', () => {
    const east = Math.PI / 2;
    for (const t of [0.41, 0.4101, 0.42, 0.6, 1]) expect(sampleArmy(turned, t).heading, `at ${t}`).toBeCloseTo(east);
  });
});

describe('sampleArmy before its first keyframe', () => {
  const late: Army = { faction: 'eagles', size: 'medium', keyframes: [
    { t: 0.3, x: -13, z: -6, action: 'idle' },
    { t: 0.5, x: -3, z: -4, action: 'fight' },
    { t: 0.7, x: 2, z: -4, action: 'walk' },
  ] };

  it('stands at the first keyframe, idle and not marching, until it begins', () => {
    expect(sampleArmy(late, 0.1)).toMatchObject({ x: -13, z: -6, action: 'idle', moving: false });
    const mid = sampleArmy(late, 0.4);
    expect(mid).toMatchObject({ moving: true, action: 'walk' });
    expect(mid.x).toBeCloseTo(-8);
    expect(sampleArmy(late, 0.5)).toMatchObject({ x: -3, z: -4, moving: true });
    // Waiting to fight before it has begun is still waiting: no fight before the first keyframe.
    const ambush: Army = { faction: 'wargs', size: 'small', keyframes: [{ t: 0.2, x: 1, z: 1 }, { t: 0.4, x: 1, z: 1, action: 'fight' }] };
    expect(sampleArmy(ambush, 0.1)).toMatchObject({ action: 'idle', moving: false });
    expect(sampleArmy(ambush, 0.3)).toMatchObject({ action: 'fight', moving: false });
  });

  it('takes the same answer from precomputed headings', () => {
    const h = armyHeadings(late);
    for (const t of [0, 0.3, 0.45, 0.62, 1]) expect(sampleArmy(late, t, h)).toEqual(sampleArmy(late, t));
  });
});

const faction = (id: string, kind: string): [string, Faction] =>
  [id, { id, kind, color: '#43334a', name: { en: id }, summary: { en: id }, leaders: [] }];
const factions = new Map([faction('spiders', 'spider'), faction('goblins', 'goblin'), faction('wargs', 'wolf'), faction('woodmen', 'man')]);
const still = (id: string, x = 0, z = 0, size: Army['size'] = 'small'): Army => ({ faction: id, size, keyframes: [{ t: 0, x, z }] });
const meshesOf = (group: THREE.Object3D) => {
  const all: THREE.Mesh[] = [];
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh); });
  return {
    figures: all.filter((m): m is THREE.InstancedMesh => (m as THREE.InstancedMesh).isInstancedMesh),
    banners: all.filter((m) => !(m as THREE.InstancedMesh).isInstancedMesh),
  };
};
const sizeOf = (m: THREE.Mesh) => {
  m.geometry.computeBoundingBox();
  return m.geometry.boundingBox!.getSize(new THREE.Vector3());
};

describe('a crowd that bears no arms (#286)', () => {
  const built = (extra: Partial<Army>) => meshesOf(createArmies([{ ...still('woodmen'), ...extra }], factions, new THREE.Group(), 1, { banners: false }).group).figures;
  const head = (figures: THREE.InstancedMesh[]) => (figures[1].material as THREE.MeshStandardMaterial).color.getHexString();

  it('is drawn without spears, and bare-headed rather than helmed', () => {
    const armed = built({}), unarmed = built({ unarmed: true });
    expect(armed).toHaveLength(3); // bodies, helms, spears
    expect(unarmed).toHaveLength(2);
    expect(head(unarmed)).not.toBe(head(armed));
    expect(unarmed[0].count).toBe(armed[0].count);
  });

  it('is drawn as people, not posts: a cloak, shoulders, a hood darker than it and a head, in the two draw calls', () => {
    const [body, headMesh] = built({ unarmed: true });
    const tones = new Set<string>();
    const col = body.geometry.getAttribute('color');
    expect(col, 'the body carries its tones in its corners').toBeDefined();
    for (let i = 0; i < col.count; i++) tones.add(col.getX(i).toFixed(2));
    expect(tones.size).toBeGreaterThanOrEqual(3); // legs, hood, cloak
    const b = sizeOf(body), h = sizeOf(headMesh);
    // Shoulders are broader than the head, and the head stands above the cloak's neck.
    expect(b.x).toBeGreaterThan(h.x * 1.8);
    body.geometry.computeBoundingBox(); headMesh.geometry.computeBoundingBox();
    expect(headMesh.geometry.boundingBox!.max.y).toBeGreaterThan(body.geometry.boundingBox!.max.y);
    expect(body.geometry.boundingBox!.min.y).toBeCloseTo(0, 5);
  });

  it('stands uneven in height, and each its own way when still', () => {
    const made = createArmies([{ ...still('woodmen'), unarmed: true }], factions, new THREE.Group(), 1, { banners: false });
    made.update(0, 0);
    const [body] = meshesOf(made.group).figures;
    const m = new THREE.Matrix4(), s = new THREE.Vector3(), q = new THREE.Quaternion(), sizes = new Set<string>(), yaws = new Set<string>();
    for (let k = 0; k < body.count; k++) {
      body.getMatrixAt(k, m); m.decompose(new THREE.Vector3(), q, s);
      sizes.add(s.y.toFixed(3)); yaws.add((2 * Math.atan2(q.y, q.w)).toFixed(2));
    }
    expect(sizes.size).toBeGreaterThan(body.count / 2);
    expect(yaws.size).toBeGreaterThan(body.count / 2);
  });

  it('keeps every guest clear of the next: no two cloaks and shoulders overlap', () => {
    for (const size of ['small', 'medium', 'large'] as const) {
      const made = createArmies([{ ...still('woodmen', 0, 0, size), unarmed: true }], factions, new THREE.Group(), 41, { banners: false });
      made.update(0, 0);
      const [, headMesh] = meshesOf(made.group).figures;
      const at: THREE.Vector3[] = [], m = new THREE.Matrix4();
      for (let k = 0; k < headMesh.count; k++) { headMesh.getMatrixAt(k, m); at.push(new THREE.Vector3().setFromMatrixPosition(m)); }
      let near = Infinity;
      for (let a = 0; a < at.length; a++) for (let b = a + 1; b < at.length; b++) near = Math.min(near, Math.hypot(at[a].x - at[b].x, at[a].z - at[b].z));
      // A man's shoulders reach 1.82 × 0.09 each side at the tallest size (1.08).
      expect(near, size).toBeGreaterThanOrEqual(2 * 1.82 * 0.09 * 1.08);
    }
  });

  it('turns each guest to their own way gradually after a stop, and back before the march', () => {
    const walk: Army = { faction: 'woodmen', size: 'small', unarmed: true, keyframes: [
      { t: 0, x: 0, z: -3, action: 'idle' }, { t: 0.2, x: 0, z: -3, action: 'idle' }, { t: 0.4, x: 0, z: 0, action: 'walk' },
      { t: 0.7, x: 0, z: 0, action: 'idle' }, { t: 0.9, x: 0, z: -3, action: 'walk' }] };
    const made = createArmies([walk], factions, new THREE.Group(), 1, { banners: false });
    const [body] = meshesOf(made.group).figures;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    const yawOf = (t: number) => { made.update(t, 0); body.getMatrixAt(0, m); m.decompose(new THREE.Vector3(), q, new THREE.Vector3()); return 2 * Math.atan2(q.y, q.w); };
    const wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
    let worst = 0, prev = yawOf(0.38);
    for (let t = 0.381; t <= 0.7; t += 0.001) { const y = yawOf(t); worst = Math.max(worst, Math.abs(wrap(y - prev))); prev = y; }
    // Over a stop the heading is still, so any step is the guest turning: a snap would be up to 0.65 rad at once.
    expect(worst).toBeLessThan(0.05);
    expect(Math.abs(wrap(yawOf(0.6) - yawOf(0.4)))).toBeGreaterThan(0); // and they do turn
  });
});

describe('a file of foot soldiers, `abreast` (#293)', () => {
  const spread = (extra: Partial<Army>, size: Army['size'] = 'small') => {
    const made = createArmies([{ ...still('woodmen', 0, 0, size), ...extra }], factions, new THREE.Group(), 1, { banners: false });
    made.update(0, 0);
    const [, headMesh] = meshesOf(made.group).figures;
    const m = new THREE.Matrix4(), at: THREE.Vector3[] = [];
    for (let k = 0; k < headMesh.count; k++) { headMesh.getMatrixAt(k, m); at.push(new THREE.Vector3().setFromMatrixPosition(m)); }
    const range = (f: (v: THREE.Vector3) => number) => Math.max(...at.map(f)) - Math.min(...at.map(f));
    return { count: at.length, across: range((v) => v.x), deep: range((v) => v.z) };
  };

  it('stands in ranks of that many, the same figures drawn longer than wide', () => {
    const wide = spread({}), file = spread({ abreast: 2 });
    expect(file.count).toBe(wide.count);
    // Two abreast is one spacing (0.36) across, give or take the ragged jitter; six ranks are about two units long.
    expect(file.across).toBeLessThan(0.36 + 0.36 * 0.35 + 1e-6);
    expect(file.deep).toBeGreaterThan(1.5);
    expect(wide.across).toBeGreaterThan(1.8);
    expect(wide.deep).toBeLessThan(0.6);
  });

  it('is capped by the figures there are, and a single file is one abreast', () => {
    expect(spread({ abreast: 40 }).deep).toBeLessThan(0.36 * 0.35 + 1e-6); // one rank: only the jitter
    expect(spread({ abreast: 1 }).across).toBeLessThan(0.36 * 0.35 + 1e-6);
  });

  it('is left alone where figures are not in ranks: a gathering, a pack', () => {
    expect(spread({ unarmed: true, abreast: 2 })).toEqual(spread({ unarmed: true }));
  });
});

describe('a spider army', () => {
  const built = (id: string) => meshesOf(createArmies([still(id)], factions, new THREE.Group(), 1, { banners: true }).group);

  it('is a few low, wide figures: legs out to the sides and no taller than a wolf pack', () => {
    const { figures, banners } = built('spiders');
    // Body and head only: the draw calls of a pack, and no banner even in a battle.
    expect(figures.map((m) => m.count)).toEqual([6, 6]);
    expect(banners).toEqual([]);
    const body = sizeOf(figures[0]), wolf = sizeOf(built('wargs').figures[0]);
    expect(body.y).toBeLessThan(wolf.y);
    expect(body.x).toBeGreaterThan(0.45);
    expect(body.x).toBeGreaterThan(body.y * 2);
  });

  it('stands with its feet on the ground', () => {
    for (const mesh of built('spiders').figures) {
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    }
  });
});

describe('banners', () => {
  const event = (sides?: string[][]) => ({
    id: 'x', place: 'mirkwood', tracks: [], audioFiles: {}, armies: [still('goblins')], ...sides ? { sides } : {},
  }) as unknown as EventDetail;
  const banners = (e: EventDetail) => {
    const stage = createDioramaStage(e, new Map(), 'en', factions, { ...QUALITY.low, contactShadows: false }); // no canvas here
    return meshesOf(stage.scene.getObjectByName('armies')!).banners.length;
  };

  it('fly in a battle', () => expect(banners(event([['goblins'], ['wargs']]))).toBe(1));
  it('do not fly over a crowd outside one', () => expect(banners(event())).toBe(0));
});

describe("an army on a kit", () => {
  it("stands on that kit's ground, as it is under each figure's feet", async () => {
    const tile = new THREE.Group();
    // The stage builds its armies before the kit has arrived: the group is empty then.
    const armies = createArmies([still('goblins', -2, 1, 'large'), still('spiders', 3, 2, 'large')], factions, tile, 1, { banners: false });
    armies.update(0, 0);
    const b = fs.readFileSync(path.join(import.meta.dirname, '../assets/kits/rivendell/last-homely-house.glb'));
    tile.add((await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).scene);
    tile.updateMatrixWorld(true);
    armies.update(0, 0);

    const m = new THREE.Matrix4(), at = new THREE.Vector3();
    const heights: number[] = [];
    for (const mesh of meshesOf(armies.group).figures) {
      for (let k = 0; k < mesh.count; k++) {
        mesh.getMatrixAt(k, m);
        at.setFromMatrixPosition(m);
        expect(at.y, `(${at.x.toFixed(2)}, ${at.z.toFixed(2)})`).toBeCloseTo(groundHeight(tile, at.x, at.z), 4);
        heights.push(at.y);
      }
    }
    // The tile is not level there, or this would prove nothing.
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
  });
});

// A crowd can stand lower than the ground under it: in the lake, up to the shoulders (#299).
describe('an army keyframe\'s `y`', () => {
  const wading: Army = { faction: 'goblins', size: 'one', unarmed: true, keyframes: [
    { t: 0, x: 0, z: 0 }, { t: 0.4, x: 0, z: 0 }, { t: 0.6, x: 2, z: 0, y: -0.9 },
  ] };

  it('is eased along the move, and is the ground where it says nothing', () => {
    expect(sampleArmy(wading, 0.4).y).toBe(0);
    expect(sampleArmy(wading, 0.5).y).toBeCloseTo(-0.45);
    expect(sampleArmy(wading, 0.8).y).toBeCloseTo(-0.9);
  });

  it('is reached in a straight line, so nobody drops where a quay stops', () => {
    const quay = (x: number) => (x <= 1 ? 0.5 : 0);
    const off: Army = { ...wading, keyframes: [{ t: 0, x: 1, z: 0 }, { t: 1, x: 2, z: 0, y: -0.9 }] };
    expect(armyHeight(off, 0.5, quay)).toBeCloseTo(-0.2);
    expect(armyHeight(off, 1, quay)).toBeCloseTo(-0.9);
    // on a move that stays on the ground, it is the ground under its feet
    expect(armyHeight({ ...wading, keyframes: [{ t: 0, x: 1, z: 0 }, { t: 1, x: 2, z: 0 }] }, 0.5, quay)).toBeUndefined();
  });

  it('stands the figure that far under the ground', () => {
    const armies = createArmies([wading], factions, new THREE.Group(), 1, { banners: false });
    armies.update(0.8, 0);
    const m = new THREE.Matrix4(), at = new THREE.Vector3();
    for (const mesh of meshesOf(armies.group).figures) {
      mesh.getMatrixAt(0, m);
      expect(at.setFromMatrixPosition(m).y).toBeCloseTo(-0.9);
    }
  });

  it('is read by the build, which only lets a crowd go down', () => {
    const errors: string[] = [];
    const C = { error: (_f: string, m: string) => errors.push(m), warn: () => {}, keys: () => {} };
    const read = (y: unknown) => readArmies(C as never, 'x', [{ faction: 'goblins', size: 'one', keyframes: [{ t: 0, x: 0, z: 0, y }] }], {} as never, new Set(['goblins']));
    expect(read(-0.9)![0].keyframes[0].y).toBe(-0.9);
    expect(errors).toEqual([]);
    read(0.5);
    read('deep');
    expect(errors).toHaveLength(2);
  });
});

// The sidebar's search lists factions under "Sides in battles".
describe("the search's sides", () => {
  it('leave out a faction that is only ever a crowd, and keep a side that only a telling has', () => {
    const { index } = buildContent(path.join(import.meta.dirname, '../content'));
    const listed = sideFactions(index.factions, index.crowds).map((f) => f.id);
    expect(listed).not.toContain('spiders-of-mirkwood');
    // Marches on Gondolin in the telling's `hosts`; has no battle of its own yet.
    expect(listed).toContain('host-of-angband');
    expect(listed).toContain('goblins-of-the-misty-mountains');
  });
});

describe('a single creature, and its fall (#292)', () => {
  const one = (keyframes: Army['keyframes']): Army => ({ faction: 'spiders', size: 'one', keyframes });
  const fell = one([{ t: 0, x: 3, z: 1 }, { t: 0.4, x: 3, z: 1, action: 'fight' }, { t: 0.5, x: 3, z: 1, action: 'fall' }]);

  it('is one figure, a giant of its kind', () => {
    const [body] = meshesOf(createArmies([one([{ t: 0, x: 0, z: 0 }])], factions, new THREE.Group(), 1, { banners: false }).group).figures;
    const crowd = meshesOf(createArmies([still('spiders')], factions, new THREE.Group(), 1, { banners: false }).group).figures[0];
    expect(body.count).toBe(1);
    const s = new THREE.Vector3(), m = new THREE.Matrix4();
    const made = createArmies([one([{ t: 0, x: 0, z: 0 }])], factions, new THREE.Group(), 1, { banners: false });
    made.update(0, 0);
    meshesOf(made.group).figures[0].getMatrixAt(0, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
    expect(s.y).toBeGreaterThan(2);
    expect(crowd.count).toBeGreaterThan(1);
  });

  it('goes down over the segment that ends at `fall`, and stays down', () => {
    expect(sampleArmy(fell, 0.3).down).toBe(0);
    expect(sampleArmy(fell, 0.4).down).toBe(0);
    const mid = sampleArmy(fell, 0.45).down;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(sampleArmy(fell, 0.5).down).toBe(1);
    expect(sampleArmy(fell, 1).down).toBe(1);
    expect(sampleArmy(fell, 1)).toMatchObject({ x: 3, z: 1, moving: false });
  });

  it('is on its back, legs up, once it has fallen: rolled over, and lifted clear of the ground', () => {
    const up = (t: number) => {
      const made = createArmies([fell], factions, new THREE.Group(), 1, { banners: false });
      made.update(t, 0);
      const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      meshesOf(made.group).figures[0].getMatrixAt(0, m); m.decompose(p, q, s);
      return { y: p.y, flipped: new THREE.Vector3(0, 1, 0).applyQuaternion(q).y };
    };
    expect(up(0.3).flipped).toBeGreaterThan(0.99);
    expect(up(0.6).flipped).toBeLessThan(-0.99);
    expect(up(0.6).y).toBeGreaterThan(up(0.3).y);
  });
});

// #305: the wounded in the camp. A person who falls lies on their back; only a creature rolls legs up.
describe('a person down: the wounded (#305)', () => {
  const wounded = (keyframes: Army['keyframes']): Army => ({ faction: 'woodmen', size: 'one', unarmed: true, scale: 0.7, keyframes });
  const made = (a: Army, t = 0) => {
    const armies = createArmies([a], factions, new THREE.Group(), 1, { banners: false });
    armies.update(t, 0);
    return meshesOf(armies.group).figures;
  };
  const pose = (mesh: THREE.InstancedMesh) => {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    mesh.getMatrixAt(0, m);
    m.decompose(p, q, s);
    return { p, q, s };
  };
  /** Every corner of the figure as drawn. */
  const drawn = (figures: THREE.InstancedMesh[]) => figures.flatMap((mesh) => {
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    const at = mesh.geometry.getAttribute('position');
    return Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m));
  });
  // Lying east to west with the head toward the look, as a character's `lie` has it.
  const down = wounded([{ t: 0, x: 1, z: 2, action: 'fall', look: { x: 5, z: 2 } }]);

  it('lies face up from the first moment, its head toward its look', () => {
    const { q, s } = pose(made(down)[0]);
    expect(s.x).toBeGreaterThan(0);
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(q).y, 'the face is up').toBeGreaterThan(0.99);
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(q).x, 'the head is east').toBeGreaterThan(0.99);
  });

  it('rests on the ground, neither sunk in it nor hovering, and stays as long as a person is tall', () => {
    const at = drawn(made(down));
    const box = new THREE.Box3().setFromPoints(at);
    expect(box.min.y).toBeGreaterThan(-0.03);
    expect(box.min.y).toBeLessThan(0.05);
    expect(box.max.y, 'lying, not standing').toBeLessThan(0.55);
    expect(box.max.x - box.min.x).toBeGreaterThan(0.8);
    expect(box.min.x, 'the feet are at its keyframe').toBeGreaterThan(0.85);
  });

  it('is not turned about as a standing guest is', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const armies = createArmies([down], factions, new THREE.Group(), seed, { banners: false });
      armies.update(0.5, 0);
      const { q } = pose(meshesOf(armies.group).figures[0]);
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(q).x, `seed ${seed}`).toBeGreaterThan(0.99);
    }
  });

  it('goes over backwards where it falls during the scene', () => {
    const falls = wounded([{ t: 0, x: 0, z: 0, look: { x: 4, z: 0 } }, { t: 0.5, x: 0, z: 0, action: 'fall' }]);
    const up = (t: number) => new THREE.Vector3(0, 1, 0).applyQuaternion(pose(made(falls, t)[0]).q);
    expect(up(0).y).toBeGreaterThan(0.99);
    expect(up(0.25).x).toBeLessThan(0);
    expect(up(0.25).y).toBeGreaterThan(0);
    expect(up(0.6).x).toBeLessThan(-0.99);
  });
});

// #295: a town's guard is one person, drawn as one.
describe('a single guest (#295)', () => {
  it('stands where its keyframes say, not off to one side as the first of a cluster would', () => {
    const a = createArmies([{ ...still('woodmen', 0, 0, 'one'), unarmed: true }], factions, new THREE.Group(), 1, { banners: false });
    a.update(0, 0);
    const [body] = meshesOf(a.group).figures;
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    body.getMatrixAt(0, m);
    p.setFromMatrixPosition(m);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(1e-6);
  });
});

// #295: a town's folk, each an army of one, don't wear one uniform.
describe('single guests of one people (#295)', () => {
  it('wear coats of clearly different shades', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ ...still('woodmen', i, 0, 'one'), unarmed: true }));
    const a = createArmies(many, factions, new THREE.Group(), 1, { banners: false });
    a.update(0, 0);
    const c = new THREE.Color();
    const light = meshesOf(a.group).figures.filter((_, i) => i % 2 === 0).map((body) => { body.getColorAt(0, c); return c.getHSL({ h: 0, s: 0, l: 0 }).l; });
    expect(light).toHaveLength(10);
    expect(Math.max(...light) - Math.min(...light)).toBeGreaterThan(0.1);
  });
});

// #295: a crowd figure of a man is 0.74 tall, shorter than a dwarf; a town's people and its guards
// stand as tall as the named men in them.
describe('a scaled army (#295)', () => {
  const made = (extra: Partial<Army>, size: Army['size'] = 'small') => {
    const a = createArmies([{ ...still('woodmen', 0, 0, size), ...extra }], factions, new THREE.Group(), 1, { banners: false });
    a.update(0, 0);
    const [, headMesh] = meshesOf(a.group).figures;
    const m = new THREE.Matrix4(), s = new THREE.Vector3(), at: THREE.Vector3[] = [], sizes: number[] = [];
    for (let k = 0; k < headMesh.count; k++) {
      headMesh.getMatrixAt(k, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
      at.push(new THREE.Vector3().setFromMatrixPosition(m)); sizes.push(s.y);
    }
    const near = Math.min(...at.flatMap((a, i) => at.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z))), Infinity);
    return { sizes, near, at };
  };

  it('draws every figure that much bigger, and stands them that much further apart', () => {
    for (const extra of [{}, { unarmed: true }]) {
      const plain = made(extra), big = made({ ...extra, scale: 1.6 });
      plain.sizes.forEach((v, k) => expect(big.sizes[k]).toBeCloseTo(v * 1.6, 5));
      expect(big.near).toBeCloseTo(plain.near * 1.6, 4);
    }
  });

  it('makes a single figure a man of that size, not a giant', () => {
    expect(made({ scale: 0.8 }, 'one').sizes).toEqual([expect.closeTo(2.4 * 0.8, 5)]);
  });

  it('stands a scaled figure on the ground', () => {
    for (const p of made({ scale: 2 }).at) expect(p.y).toBeGreaterThanOrEqual(0);
  });
});

describe('a spider army', () => {
  const built = (id: string) => meshesOf(createArmies([still(id)], factions, new THREE.Group(), 1, { banners: true }).group);

  it('is a few low, wide figures: legs out to the sides and no taller than a wolf pack', () => {
    const { figures, banners } = built('spiders');
    // Body and head only: the draw calls of a pack, and no banner even in a battle.
    expect(figures.map((m) => m.count)).toEqual([6, 6]);
    expect(banners).toEqual([]);
    const body = sizeOf(figures[0]), wolf = sizeOf(built('wargs').figures[0]);
    expect(body.y).toBeLessThan(wolf.y);
    expect(body.x).toBeGreaterThan(0.45);
    expect(body.x).toBeGreaterThan(body.y * 2);
  });

  it('stands with its feet on the ground', () => {
    for (const mesh of built('spiders').figures) {
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    }
  });
});

describe('banners', () => {
  const event = (sides?: string[][]) => ({
    id: 'x', place: 'mirkwood', tracks: [], audioFiles: {}, armies: [still('goblins')], ...sides ? { sides } : {},
  }) as unknown as EventDetail;
  const banners = (e: EventDetail) => {
    const stage = createDioramaStage(e, new Map(), 'en', factions, { ...QUALITY.low, contactShadows: false }); // no canvas here
    return meshesOf(stage.scene.getObjectByName('armies')!).banners.length;
  };

  it('fly in a battle', () => expect(banners(event([['goblins'], ['wargs']]))).toBe(1));
  it('do not fly over a crowd outside one', () => expect(banners(event())).toBe(0));
});

describe("an army on a kit", () => {
  it("stands on that kit's ground, as it is under each figure's feet", async () => {
    const tile = new THREE.Group();
    // The stage builds its armies before the kit has arrived: the group is empty then.
    const armies = createArmies([still('goblins', -2, 1, 'large'), still('spiders', 3, 2, 'large')], factions, tile, 1, { banners: false });
    armies.update(0, 0);
    const b = fs.readFileSync(path.join(import.meta.dirname, '../assets/kits/rivendell/last-homely-house.glb'));
    tile.add((await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).scene);
    tile.updateMatrixWorld(true);
    armies.update(0, 0);

    const m = new THREE.Matrix4(), at = new THREE.Vector3();
    const heights: number[] = [];
    for (const mesh of meshesOf(armies.group).figures) {
      for (let k = 0; k < mesh.count; k++) {
        mesh.getMatrixAt(k, m);
        at.setFromMatrixPosition(m);
        expect(at.y, `(${at.x.toFixed(2)}, ${at.z.toFixed(2)})`).toBeCloseTo(groundHeight(tile, at.x, at.z), 4);
        heights.push(at.y);
      }
    }
    // The tile is not level there, or this would prove nothing.
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
  });
});

// The sidebar's search lists factions under "Sides in battles".
describe("the search's sides", () => {
  it('leave out a faction that is only ever a crowd, and keep a side that only a telling has', () => {
    const { index } = buildContent(path.join(import.meta.dirname, '../content'));
    const listed = sideFactions(index.factions, index.crowds).map((f) => f.id);
    expect(listed).not.toContain('spiders-of-mirkwood');
    // Marches on Gondolin in the telling's `hosts`; has no battle of its own yet.
    expect(listed).toContain('host-of-angband');
    expect(listed).toContain('goblins-of-the-misty-mountains');
  });
});

describe('a single creature, and its fall (#292)', () => {
  const one = (keyframes: Army['keyframes']): Army => ({ faction: 'spiders', size: 'one', keyframes });
  const fell = one([{ t: 0, x: 3, z: 1 }, { t: 0.4, x: 3, z: 1, action: 'fight' }, { t: 0.5, x: 3, z: 1, action: 'fall' }]);

  it('is one figure, a giant of its kind', () => {
    const [body] = meshesOf(createArmies([one([{ t: 0, x: 0, z: 0 }])], factions, new THREE.Group(), 1, { banners: false }).group).figures;
    const crowd = meshesOf(createArmies([still('spiders')], factions, new THREE.Group(), 1, { banners: false }).group).figures[0];
    expect(body.count).toBe(1);
    const s = new THREE.Vector3(), m = new THREE.Matrix4();
    const made = createArmies([one([{ t: 0, x: 0, z: 0 }])], factions, new THREE.Group(), 1, { banners: false });
    made.update(0, 0);
    meshesOf(made.group).figures[0].getMatrixAt(0, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
    expect(s.y).toBeGreaterThan(2);
    expect(crowd.count).toBeGreaterThan(1);
  });

  it('goes down over the segment that ends at `fall`, and stays down', () => {
    expect(sampleArmy(fell, 0.3).down).toBe(0);
    expect(sampleArmy(fell, 0.4).down).toBe(0);
    const mid = sampleArmy(fell, 0.45).down;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(sampleArmy(fell, 0.5).down).toBe(1);
    expect(sampleArmy(fell, 1).down).toBe(1);
    expect(sampleArmy(fell, 1)).toMatchObject({ x: 3, z: 1, moving: false });
  });

  it('is on its back, legs up, once it has fallen: rolled over, and lifted clear of the ground', () => {
    const up = (t: number) => {
      const made = createArmies([fell], factions, new THREE.Group(), 1, { banners: false });
      made.update(t, 0);
      const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      meshesOf(made.group).figures[0].getMatrixAt(0, m); m.decompose(p, q, s);
      return { y: p.y, flipped: new THREE.Vector3(0, 1, 0).applyQuaternion(q).y };
    };
    expect(up(0.3).flipped).toBeGreaterThan(0.99);
    expect(up(0.6).flipped).toBeLessThan(-0.99);
    expect(up(0.6).y).toBeGreaterThan(up(0.3).y);
  });
});

// Asleep at a table (#425): a figure seated on a stool, its head on its folded arms, breathing on
// the event's clock.
describe('an army asleep at a table', () => {
  const SEAT = 0.32, TABLE = 0.54, SECONDS = 76;
  const dozing: Army = {
    faction: 'goblins', size: 'one', unarmed: true, scale: 0.8,
    keyframes: [{ t: 0, x: 1, z: 1, action: 'sleeping', look: { x: 1, z: 3 }, seat: SEAT, table: TABLE }],
  };
  const factions = new Map<string, Faction>([['goblins', { id: 'goblins', name: { en: 'Goblins' }, color: '#4a6a3a', kind: 'elf', summary: { en: '.' }, leaders: [] }]]);
  const made = () => createArmies([dozing], factions, new THREE.Group(), 1, { banners: false, seconds: SECONDS });
  /** Every vertex of every mesh, in the world, after drawing `t`. */
  const drawn = (a: ReturnType<typeof made>, t: number, ambient = 0) => {
    a.update(t, ambient);
    const out: THREE.Vector3[] = [];
    for (const mesh of a.group.children as THREE.InstancedMesh[]) {
      const m = new THREE.Matrix4(); mesh.getMatrixAt(0, m);
      const at = mesh.geometry.getAttribute('position');
      for (let k = 0; k < at.count; k++) out.push(new THREE.Vector3().fromBufferAttribute(at, k).applyMatrix4(m));
    }
    return out;
  };

  it('sleeps at every moment, facing what it is told to', () => {
    for (const t of [0, 0.3, 1]) {
      expect(sampleArmy(dozing, t)).toMatchObject({ x: 1, z: 1, action: 'sleeping', moving: false });
      expect(sampleArmy(dozing, t).heading).toBeCloseTo(0);
    }
  });

  it('sits on its stool with its head and folded arms on the table, ahead of it', () => {
    const points = drawn(made(), 0);
    expect(Math.min(...points.map((p) => p.y))).toBeGreaterThan(-0.01);           // feet on the floor
    expect(Math.max(...points.map((p) => p.y))).toBeLessThan(TABLE + 0.45);       // slumped, not upright (a standing figure is 1.5)
    // what reaches out over the table (more than 0.34 ahead) rests on its top and never sinks into it
    const over = points.filter((p) => p.z - 1 > 0.34);
    expect(over.length).toBeGreaterThan(20);
    expect(Math.min(...over.map((p) => p.y))).toBeGreaterThan(TABLE - 0.005);
    expect(Math.min(...over.map((p) => p.y))).toBeLessThan(TABLE + 0.02);
    // the seat carries the hips
    const hips = points.filter((p) => Math.abs(p.z - 1) < 0.08 && p.y < TABLE);
    expect(Math.min(...hips.filter((p) => p.y > SEAT - 0.05).map((p) => p.y))).toBeLessThan(SEAT + 0.03);
  });

  it('shows no skin through its hood: every corner of the skull above the brow is inside it, breathing too', () => {
    const made1 = made();
    const [body, head] = made1.group.children as THREE.InstancedMesh[];
    // The head's first twenty faces are the skull, the body's last twenty the hood (icosahedra).
    const corners = (m: THREE.InstancedMesh, from: number) => Array.from({ length: 60 }, (_, k) => new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position, from + k));
    const plain = new THREE.IcosahedronGeometry(1, 0).attributes.position;
    for (const t of [0, 1 / SECONDS, 2 / SECONDS]) {
      made1.update(t, 0);
      const skull = corners(head, 0), hood = corners(body, body.geometry.attributes.position.count - 60);
      const faces = Array.from({ length: 20 }, (_, f) => new THREE.Plane().setFromCoplanarPoints(hood[f * 3], hood[f * 3 + 1], hood[f * 3 + 2]));
      // Above the brow is the upper part of the skull as it lies, however the head is turned.
      const crown = skull.filter((_, k) => plain.getY(k) > 0.3);
      expect(crown.length).toBeGreaterThan(10);
      expect(Math.max(...crown.map((p) => Math.max(...faces.map((f) => f.distanceToPoint(p)))))).toBeLessThan(-0.003);
      // and the face below it is there to see
      expect(skull.some((p) => faces.some((f) => f.distanceToPoint(p) > 0.02))).toBe(true);
    }
  });

  it('has legs as long as its height: a hobbit\'s reach less far than an elf\'s, and dangle', () => {
    const legs = (kind: string) => {
      const a = createArmies([dozing], new Map([['goblins', { ...factions.get('goblins')!, kind }]]), new THREE.Group(), 1, { banners: false, seconds: SECONDS });
      const low = drawn(a, 0).filter((p) => p.y < SEAT - 0.03);
      return { reach: Math.max(...low.map((p) => p.z - 1)), foot: Math.min(...low.map((p) => p.y)) };
    };
    const elf = legs('elf'), hobbit = legs('hobbit');
    expect(elf.foot).toBeLessThan(0.02);
    expect(hobbit.reach).toBeLessThan(elf.reach * 0.75);
    expect(hobbit.foot).toBeGreaterThan(0.08);
  });

  it('breathes on the event\'s clock: the back and head rise and fall, the legs and arms stay put', () => {
    const a = made();
    const start = drawn(a, 0), half = drawn(a, 2 / SECONDS), again = drawn(a, 0, 7.3);
    start.forEach((p, i) => expect(again[i].distanceTo(p)).toBeLessThan(1e-9));   // t alone, never `ambient`
    const moved = start.map((p, i) => half[i].y - p.y);
    expect(Math.max(...moved)).toBeGreaterThan(0.008);
    expect(Math.max(...moved)).toBeLessThan(0.04);
    start.forEach((p, i) => { if (p.z - 1 > 0.34 && p.y < TABLE + 0.06) expect(half[i].y).toBeCloseTo(p.y); });
    start.forEach((p, i) => { if (p.y < 0.2) expect(half[i].y).toBeCloseTo(p.y); });
  });
});
