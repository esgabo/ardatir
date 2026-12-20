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
import { armyHeadings, armyHeight, sampleArmy, type Armies } from '../src/scene/armies';
import { TAG, worn } from '../src/scene/crowdRig';
import { bodies, dressedArmies as createArmies, maskOf, ownCorners, placed } from './helpers/crowd.ts';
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

// Walking eases in and out; a fighting stance, its spear and its bow arm did not (review of PR 483).
describe('sampleArmy going into a fight', () => {
  const clash: Army = { faction: 'goblins', size: 'small', keyframes: [
    { t: 0, x: 0, z: 0 },
    { t: 0.2, x: 0, z: 4, action: 'walk' },
    { t: 0.4, x: 0, z: 4, action: 'fight' },
    { t: 0.5, x: 0, z: 4, action: 'fight' },
    { t: 0.7, x: 0, z: 4, action: 'idle' },
  ] };
  const stance = (a: Army, t: number) => sampleArmy(a, t).stance;

  it('eases into its stance and out of it again, and holds it from one fight into the next', () => {
    expect(stance(clash, 0.1)).toBe(0);
    expect(stance(clash, 0.21)).toBeCloseTo(0.5);
    for (const t of [0.25, 0.39, 0.4, 0.41, 0.47]) expect(stance(clash, t), `at ${t}`).toBe(1);
    expect(stance(clash, 0.49)).toBeCloseTo(0.5);
    expect(stance(clash, 0.55)).toBe(0);
    for (let t = 0; t < 1; t += 0.001) expect(Math.abs(stance(clash, t + 0.001) - stance(clash, t)), `from ${t}`).toBeLessThan(0.1);
  });

  it('goes on fighting after its last keyframe', () => {
    const ambush: Army = { faction: 'wargs', size: 'small', keyframes: [{ t: 0.2, x: 1, z: 1 }, { t: 0.4, x: 1, z: 1, action: 'fight' }] };
    for (const t of [0.3, 0.4, 0.8]) expect(stance(ambush, t), `at ${t}`).toBe(1);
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
/** Everybody in army `n`, drawn at `t`. */
const drawnAt = (made: Armies, t = 0, n = 0) => { made.update(t, 0); return made.figures(n); };
const boxOf = (points: THREE.Vector3[]) => new THREE.Box3().setFromPoints(points).getSize(new THREE.Vector3());

describe('a crowd that bears no arms (#286)', () => {
  const made = (extra: Partial<Army>, size: Army['size'] = 'small', seed = 1) =>
    createArmies([{ ...still('woodmen', 0, 0, size), ...extra }], factions, new THREE.Group(), seed, { banners: false });
  const ARMS = [TAG.spear, TAG.bow, TAG.mattock, TAG.axe];

  it('carries no weapon, and nobody is helmed, though it is as many', () => {
    const armed = drawnAt(made({})), unarmed = drawnAt(made({ unarmed: true }));
    for (const f of armed) expect(ARMS.filter((tag) => worn(maskOf(f), tag))).toHaveLength(1);
    for (const f of unarmed) expect([...ARMS, TAG.helm].filter((tag) => worn(maskOf(f), tag))).toEqual([]);
    expect(unarmed).toHaveLength(armed.length);
  });

  it('is drawn as people in one draw call: a coat in its colour, a skin of its own, arms and legs', () => {
    const crowd = made({ unarmed: true });
    const figures = drawnAt(crowd);
    expect(meshesOf(crowd.group).figures).toHaveLength(1);
    expect(new Set(figures.map((f) => maskOf(f))).size, 'not one copy').toBeGreaterThan(1);
    const size = boxOf(ownCorners(figures[0]));
    // Taller than wide, and standing on the ground.
    expect(size.y).toBeGreaterThan(size.x * 1.4);
    expect(Math.min(...ownCorners(figures[0]).map((p) => p.y))).toBeCloseTo(0, 2);
  });

  // A gathering all in one green read as a uniform (review of PR 483: the Yule guests).
  it('gives each guest a coat of their own shade, where soldiers keep close to their colour', () => {
    const shades = (extra: Partial<Army>) => drawnAt(made(extra)).map((f) => {
      const c = new THREE.Color();
      f.mesh.getColorAt(f.index, c);
      return c.getHSL({ h: 0, s: 0, l: 0 }).l;
    });
    const spread = (l: number[]) => Math.max(...l) - Math.min(...l);
    expect(spread(shades({ unarmed: true }))).toBeGreaterThan(0.12);
    expect(spread(shades({}))).toBeLessThan(0.1);
  });

  it('stands uneven in height, and each its own way when still', () => {
    const sizes = new Set<string>(), yaws = new Set<string>();
    const figures = drawnAt(made({ unarmed: true }));
    for (const f of figures) {
      const { quaternion: q, scale: s } = placed(f);
      sizes.add(s.y.toFixed(3)); yaws.add((2 * Math.atan2(q.y, q.w)).toFixed(2));
    }
    expect(sizes.size).toBeGreaterThan(figures.length / 2);
    expect(yaws.size).toBeGreaterThan(figures.length / 2);
  });

  it('keeps every guest clear of the next: no two shoulders overlap', () => {
    for (const size of ['small', 'medium', 'large'] as const) {
      const figures = drawnAt(made({ unarmed: true }, size, 41));
      const at = figures.map((f) => placed(f).position);
      const half = Math.max(...figures.flatMap((f) => ownCorners(f).map((p) => Math.abs(p.x))));
      let near = Infinity;
      for (let a = 0; a < at.length; a++) for (let b = a + 1; b < at.length; b++) near = Math.min(near, Math.hypot(at[a].x - at[b].x, at[a].z - at[b].z));
      expect(near, size).toBeGreaterThanOrEqual(2 * half);
    }
  });

  it('turns each guest to their own way gradually after a stop, and back before the march', () => {
    const walk: Army = { faction: 'woodmen', size: 'small', unarmed: true, keyframes: [
      { t: 0, x: 0, z: -3, action: 'idle' }, { t: 0.2, x: 0, z: -3, action: 'idle' }, { t: 0.4, x: 0, z: 0, action: 'walk' },
      { t: 0.7, x: 0, z: 0, action: 'idle' }, { t: 0.9, x: 0, z: -3, action: 'walk' }] };
    const crowd = createArmies([walk], factions, new THREE.Group(), 1, { banners: false });
    const yawOf = (t: number) => { const { quaternion: q } = placed(drawnAt(crowd, t)[0]); return 2 * Math.atan2(q.y, q.w); };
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
    const at = drawnAt(made).map((f) => placed(f).position);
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
  const built = (id: string) => createArmies([still(id)], factions, new THREE.Group(), 1, { banners: true });

  it('is a few low, wide figures: legs out to the sides and no taller than a wolf pack', () => {
    const spiders = built('spiders');
    const { figures, banners } = meshesOf(spiders.group);
    // One draw call, and no banner even in a battle.
    expect(figures.map((m) => m.count)).toEqual([6]);
    expect(banners).toEqual([]);
    const body = boxOf(ownCorners(drawnAt(spiders)[0])), wolf = boxOf(ownCorners(drawnAt(built('wargs'))[0]));
    expect(body.y).toBeLessThan(wolf.y);
    expect(body.x).toBeGreaterThan(0.45);
    expect(body.x).toBeGreaterThan(body.y * 2);
  });

  it('stands with its feet on the ground', () => {
    for (const f of drawnAt(built('spiders'))) expect(Math.min(...ownCorners(f).map((p) => p.y))).toBeGreaterThanOrEqual(-0.01);
  });
});

// #502: a host in contact gives ground and takes it without turning its back or standing down.
describe('a fight that moves (#502)', () => {
  const look = { x: 0, z: 8 };
  const melee: Army = { faction: 'goblins', size: 'small', keyframes: [
    { t: 0, x: 0, z: 0 },
    { t: 0.2, x: 0, z: 4, action: 'walk' },
    { t: 0.4, x: 0, z: 4, action: 'fight' },
    { t: 0.5, x: 0, z: 3.4, action: 'fight', look },
    { t: 0.6, x: 0, z: 4.2, action: 'fight', look },
    { t: 0.8, x: 0, z: 4.2, action: 'fight' },
  ] };

  it('stays in the fight while it gives ground: stance, facing and all', () => {
    expect(sampleArmy(melee, 0.45)).toMatchObject({ x: 0, action: 'fight', moving: true, stance: 1 });
    expect(sampleArmy(melee, 0.45).z).toBeCloseTo(3.7);
    for (let t = 0.35; t < 0.75; t += 0.001) {
      const s = sampleArmy(melee, t);
      expect(Math.abs(s.heading), `faces the foe at ${t}`).toBeLessThan(1e-6);
      expect(s.stance, `still fighting at ${t}`).toBe(1);
      expect(s.action, `at ${t}`).toBe('fight');
    }
  });

  it('turns toward what it looks at as it goes, not where it is going', () => {
    const aside: Army = { faction: 'goblins', size: 'small', keyframes: [
      { t: 0, x: 0, z: 0, action: 'idle' },
      { t: 0.5, x: 2, z: 0, action: 'fight', look: { x: 2, z: 5 } },
    ] };
    expect(sampleArmy(aside, 0.25).heading).toBeCloseTo(Math.atan2(1, 5));
    expect(sampleArmy(aside, 0.5).heading).toBeCloseTo(0);
    expect(sampleArmy(aside, 0.6).heading).toBeCloseTo(0);
  });

  it('is a walk as before where no `look` says it is fighting', () => {
    const plain: Army = { faction: 'goblins', size: 'small', keyframes: [{ t: 0, x: 0, z: 0 }, { t: 0.5, x: 2, z: 0, action: 'fight' }] };
    expect(sampleArmy(plain, 0.25)).toMatchObject({ action: 'walk', moving: true, stance: 0 });
    expect(sampleArmy(plain, 0.25).heading).toBeCloseTo(Math.PI / 2);
  });
});

// #502: the front rank of a battle strikes and recoils on the event's clock, so that a paused
// scene and a test see the same as a playing one.
describe('the front rank of a battle (#502)', () => {
  const host: Army = { faction: 'goblins', size: 'small', keyframes: [{ t: 0, x: 0, z: -3, action: 'idle' }, { t: 0.1, x: 0, z: -3, action: 'fight' }] };
  /** How far each figure ranges along the way the host faces (+z) over a stretch of the scene. */
  const ranges = (banners: boolean) => {
    const made = createArmies([host], factions, new THREE.Group(), 1, { banners, seconds: 60 });
    const at = Array.from({ length: 40 }, (_, i) => 0.5 + i * 0.001).map((t) => {
      made.update(t, 0);
      return made.figures(0).map((f) => placed(f).position.z);
    });
    return at[0]!.map((z, k) => ({ z, range: Math.max(...at.map((a) => a[k]!)) - Math.min(...at.map((a) => a[k]!)) }));
  };

  it('lunges and recoils as the scene plays, the ranks behind holding', () => {
    const all = ranges(true);
    const front = Math.max(...all.map((f) => f.z));
    const first = all.filter((f) => f.z > front - 0.2), behind = all.filter((f) => f.z <= front - 0.3);
    expect(first.length).toBeGreaterThan(2);
    expect(behind.length).toBeGreaterThan(2);
    for (const f of first) expect(f.range).toBeGreaterThan(0.1);
    for (const f of first) expect(f.range).toBeLessThan(0.2);
    for (const f of behind) expect(f.range).toBeLessThan(1e-6);
  });

  it('is only a battle’s: a crowd scuffling elsewhere is as it was', () => {
    for (const f of ranges(false)) expect(f.range).toBeLessThan(1e-6);
  });
});

describe('banners', () => {
  const event = (sides?: string[][]) => ({
    id: 'x', place: 'mirkwood', tracks: [], audioFiles: {}, armies: [still('goblins')], ...sides ? { sides } : {},
  }) as unknown as EventDetail;
  const banners = async (e: EventDetail) => {
    const stage = createDioramaStage(e, new Map(), 'en', factions, { ...QUALITY.low, contactShadows: false }); // no canvas here
    await stage.ready; // the crowds' code is a chunk of its own
    return meshesOf(stage.scene.getObjectByName('armies')!).banners.length;
  };

  it('fly in a battle', async () => expect(await banners(event([['goblins'], ['wargs']]))).toBe(1));

  it('are not borne by one alone (#502)', () => {
    const made = createArmies([still('goblins', 0, 0, 'one')], factions, new THREE.Group(), 1, { banners: true });
    expect(meshesOf(made.group).banners).toEqual([]);
  });

  it('go ahead of a march and behind the ranks of a fight, clear of the other side (#502)', () => {
    const march: Army = { faction: 'goblins', size: 'small', keyframes: [
      { t: 0, x: 0, z: -4 }, { t: 0.3, x: 0, z: 0, action: 'walk' }, { t: 0.6, x: 0, z: 0, action: 'fight' },
    ] };
    const made = createArmies([march], factions, new THREE.Group(), 1, { banners: true });
    const at = (t: number) => {
      made.update(t, 0);
      const figures = made.figures(0).map((f) => placed(f).position.z);
      const banner = meshesOf(made.group).banners[0]!.position.z;
      return { banner, front: Math.max(...figures), back: Math.min(...figures) };
    };
    expect(at(0.15).banner).toBeGreaterThan(at(0.15).front);
    expect(at(0.5).banner).toBeLessThan(at(0.5).back);
  });
  it('do not fly over a crowd outside one', async () => expect(await banners(event())).toBe(0));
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

    const heights: number[] = [];
    for (const f of [...armies.figures(0), ...armies.figures(1)]) {
      const at = placed(f).position;
      expect(at.y, `(${at.x.toFixed(2)}, ${at.z.toFixed(2)})`).toBeCloseTo(groundHeight(tile, at.x, at.z), 4);
      heights.push(at.y);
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
    for (const f of drawnAt(armies, 0.8)) expect(placed(f).position.y).toBeCloseTo(-0.9);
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
    const made = createArmies([one([{ t: 0, x: 0, z: 0 }])], factions, new THREE.Group(), 1, { banners: false });
    const figures = drawnAt(made);
    expect(figures).toHaveLength(1);
    expect(placed(figures[0]).scale.y).toBeGreaterThan(2);
    expect(createArmies([still('spiders')], factions, new THREE.Group(), 1, { banners: false }).figures(0).length).toBeGreaterThan(1);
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
      const { position: p, quaternion: q } = placed(drawnAt(createArmies([fell], factions, new THREE.Group(), 1, { banners: false }), t)[0]);
      return { y: p.y, flipped: new THREE.Vector3(0, 1, 0).applyQuaternion(q).y };
    };
    expect(up(0.3).flipped).toBeGreaterThan(0.99);
    expect(up(0.6).flipped).toBeLessThan(-0.99);
    expect(up(0.6).y).toBeGreaterThan(up(0.3).y);
  });
});

// #305: the wounded in the camp. A person who falls lies on their back; only a creature rolls legs up.
// #308: a crowd at a sale watches the auctioneer, and then looks round at who has come home.
describe('a standing crowd told where to `look` (#308)', () => {
  const one = (keyframes: Army['keyframes']): Army => ({ faction: 'woodmen', size: 'one', unarmed: true, keyframes });
  const EAST = { x: 4, z: 0 }, WEST = { x: -4, z: 0.01 };
  const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const east = Math.PI / 2, west = -Math.PI / 2;
  const turns = one([{ t: 0, x: 0, z: 0, look: EAST }, { t: 0.5, x: 0, z: 0, look: WEST }]);
  /** The largest change of heading between two samples over a stretch. */
  const worst = (a: Army, from: number, to: number) => {
    let most = 0;
    for (let t = from; t < to; t += 0.0005) most = Math.max(most, off(sampleArmy(a, t + 0.0005).heading, sampleArmy(a, t).heading));
    return most;
  };

  it('faces the point from that keyframe on, and is not turned its own way as well', () => {
    for (const t of [0, 0.2, 0.499]) expect(off(sampleArmy(turns, t).heading, east), `at ${t}`).toBeLessThan(0.01);
    for (const t of [0.52, 0.8, 1]) expect(off(sampleArmy(turns, t).heading, west), `at ${t}`).toBeLessThan(0.01);
    expect(sampleArmy(turns, 0.2).settle).toBe(0);
    expect(sampleArmy(turns, 0.8).settle).toBe(0);
  });

  it('turns round to it smoothly, not in a snap', () => {
    expect(off(sampleArmy(turns, 0.5).heading, east)).toBeLessThan(0.01);
    expect(worst(turns, 0.49, 0.53)).toBeLessThan(0.25);
  });

  it('gives up its own turn gradually when it first looks', () => {
    const late = one([{ t: 0, x: 0, z: 0 }, { t: 0.5, x: 0, z: 0, look: EAST }]);
    expect(sampleArmy(late, 0.4).settle).toBe(1);
    expect(sampleArmy(late, 0.52).settle).toBe(0);
    const drawn = createArmies([late], factions, new THREE.Group(), 3, { banners: false });
    const yaw = (t: number) => { const { quaternion: q } = placed(drawnAt(drawn, t)[0]); return 2 * Math.atan2(q.y, q.w); };
    let most = 0;
    for (let t = 0.49; t < 0.53; t += 0.0005) most = Math.max(most, off(yaw(t + 0.0005), yaw(t)));
    expect(most).toBeLessThan(0.25);
  });

  it('arrives and then looks, and forgets the look when it moves off again, without a snap', () => {
    const goes = one([
      { t: 0, x: 0, z: 0 }, { t: 0.2, x: 0, z: 4, action: 'walk', look: { x: -4, z: 4 } },
      { t: 0.5, x: 0, z: 4 }, { t: 0.7, x: 4, z: 4, action: 'walk' }, { t: 0.9, x: 4, z: 4 },
    ]);
    expect(off(sampleArmy(goes, 0.1).heading, 0)).toBeLessThan(0.01);
    expect(off(sampleArmy(goes, 0.4).heading, west)).toBeLessThan(0.01);
    for (const t of [0.6, 0.8]) expect(off(sampleArmy(goes, t).heading, east), `at ${t}`).toBeLessThan(0.01);
    expect(worst(goes, 0.19, 0.25)).toBeLessThan(0.25);
    expect(worst(goes, 0.49, 0.55)).toBeLessThan(0.25);
  });
});

describe('a person down: the wounded (#305)', () => {
  const wounded = (keyframes: Army['keyframes']): Army => ({ faction: 'woodmen', size: 'one', unarmed: true, scale: 0.7, keyframes });
  const made = (a: Army, t = 0) => drawnAt(createArmies([a], factions, new THREE.Group(), 1, { banners: false }), t);
  const pose = (figures: ReturnType<typeof made>) => placed(figures[0]);
  /** Every corner of the figure as drawn. */
  const drawn = (figures: ReturnType<typeof made>) => figures.flatMap((f) => f.corners());
  // Lying east to west with the head toward the look, as a character's `lie` has it.
  const down = wounded([{ t: 0, x: 1, z: 2, action: 'fall', look: { x: 5, z: 2 } }]);

  it('lies face up from the first moment, its head toward its look', () => {
    const { quaternion: q, scale: s } = pose(made(down));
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
      const { quaternion } = pose(drawnAt(createArmies([down], factions, new THREE.Group(), seed, { banners: false }), 0.5));
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).x, `seed ${seed}`).toBeGreaterThan(0.99);
    }
  });

  it('goes over backwards where it falls during the scene', () => {
    const falls = wounded([{ t: 0, x: 0, z: 0, look: { x: 4, z: 0 } }, { t: 0.5, x: 0, z: 0, action: 'fall' }]);
    const up = (t: number) => new THREE.Vector3(0, 1, 0).applyQuaternion(pose(made(falls, t)).quaternion);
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
    const p = placed(drawnAt(a)[0]).position;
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
    const light = many.map((_, n) => { const [f] = a.figures(n); f.mesh.getColorAt(f.index, c); return c.getHSL({ h: 0, s: 0, l: 0 }).l; });
    expect(light).toHaveLength(10);
    expect(Math.max(...light) - Math.min(...light)).toBeGreaterThan(0.1);
  });
});

// #295: a crowd figure of a man is 0.74 tall, shorter than a dwarf; a town's people and its guards
// stand as tall as the named men in them.
describe('a scaled army (#295)', () => {
  const made = (extra: Partial<Army>, size: Army['size'] = 'small') => {
    const a = createArmies([{ ...still('woodmen', 0, 0, size), ...extra }], factions, new THREE.Group(), 1, { banners: false });
    const figures = drawnAt(a).map(placed);
    const at = figures.map((f) => f.position), sizes = figures.map((f) => f.scale.y / unit);
    const near = Math.min(...at.flatMap((a, i) => at.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z))), Infinity);
    return { sizes, near, at };
  };
  /** What a man of the plain size is scaled by: a crowd figure's height over the model's. */
  const unit = 0.74 / bodies.get('man')!.height;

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
