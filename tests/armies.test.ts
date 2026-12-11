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
import { armyHeadings, createArmies, sampleArmy } from '../src/scene/armies';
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

  it('stands loose and uneven, no two the same height or facing', () => {
    const made = createArmies([{ ...still('woodmen'), unarmed: true }], factions, new THREE.Group(), 1, { banners: false });
    made.update(0, 0);
    const [body] = meshesOf(made.group).figures;
    const m = new THREE.Matrix4(), s = new THREE.Vector3(), sizes = new Set<string>();
    for (let k = 0; k < body.count; k++) { body.getMatrixAt(k, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s); sizes.add(s.y.toFixed(3)); }
    expect(sizes.size).toBeGreaterThan(body.count / 2);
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
