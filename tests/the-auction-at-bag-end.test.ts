// "The Auction at Bag End" (#308; The Hobbit ch. 19), read as the site reads it: Bilbo and Gandalf
// come up the lane, find the sale going on, Bilbo pays to get his own chair back, some of his spoons
// go, his cousins are put out to see him alive, the neighbours look at him askance, and he sits down
// content under his sword. Read from the real staging, the packed kit
// (scripts/models/blender/shire.py -- --auction) and the packed models.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import YAML from 'yaml';
import { buildContent } from '../scripts/content/build.ts';
import { LANGS, type Army, type EventDetail, type Track } from '../src/data/types.ts';
import { sampleArmy } from '../src/scene/armies.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { clipLayers, layerTime } from '../src/scene/modelClips.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { revealAt } from '../src/scene/reveal.ts';
import { lyingMix } from '../src/scene/sleep.ts';
import { facingAt, modelAt, onTile, poseHeight, samplePose, strideSeconds } from '../src/timeline.ts';
import { expectCrowdsApart } from './helpers/apart.ts';
import { dressedArmies, placed, shapeOf } from './helpers/crowd.ts';
import { expectCrowdHeights } from './helpers/heights.ts';
import { faces, loadCharacter, posedBy, type Vertex } from './helpers/model.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'the-auction-at-bag-end') as EventDetail;
const factions = new Map(built.index.factions.map((f) => [f.id, f]));

// The tile's own places (scripts/models/blender/shire.py).
const DOOR = { x: -1.1, z: -0.7 };
const NOTICE = { x: 0.0, z: 2.97 };
const DESK = { x: 1.34, z: -0.03 };           // the auctioneer's lectern
const DAIS = { x: 1.55, z: 0.05 };
const SPOONS = { x: -2.05, z: 1.62 };
const MANTEL = { x: -3.7, z: -4.75 };
const FLOOR = 0.15;
const ARMCHAIR = { x: -3.45, z: -5.7 };

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const usual = (id: string) => track(id).model ?? built.index.characters.find((c) => c.id === id)!.model!;
const wears = (id: string, t: number) => modelAt(track(id), t) ?? usual(id);
const named = (id: string, t: number) => path.basename(wears(id, t), '.glb');
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const sunk = (part: string, t: number) => kitAt(scene.kit, t).get(part) ?? 0;
const lifted = (cover: string, t: number) => revealAt(scene.reveal, t)[cover] ?? 0;
const degrees = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI;
const offLook = (id: string, t: number, to: { x: number; z: number }) => {
  const p = at(id, t);
  return degrees(Math.atan2(to.x - p.x, to.z - p.z) - facingAt(track(id), t, scene.durationSeconds).heading);
};
const thought = (id: string, words: string) => {
  const k = track(id).keyframes.find((f) => f.thought?.en.includes(words));
  if (!k) throw new Error(`${id} never thinks "${words}"`);
  return k.t;
};
const indoors = (p: { x: number; z: number }) => p.x < 0 && p.z < -2.4;   // the parlour

let tile: THREE.Group;
const ground = (x: number, z: number) => groundHeight(tile, x, z);
const under = (o: THREE.Object3D, name: string | RegExp): boolean =>
  (typeof name === 'string' ? o.name === name : name.test(o.name)) || (!!o.parent && under(o.parent, name));
const sinkOf = (o: THREE.Object3D | null): string | undefined => (o && (o.name.startsWith('sink-') ? o.name : sinkOf(o.parent))) ?? undefined;
const coverOf = (o: THREE.Object3D | null): string | undefined => (o && (o.name.startsWith('cover-') ? o.name.slice(6) : coverOf(o.parent))) ?? undefined;
/** Everything built on the tile that is not walked on. */
let solid: THREE.Mesh[] = [];
/** Whatever of it stands at t: not a part that has gone, nor a lid that has lifted. */
const standing = (t: number) => solid.filter((m) => sunk(sinkOf(m) ?? '', t) < 0.5 && lifted(coverOf(m) ?? '', t) < 0.5);
const figures = new Map<string, Model>();
const bytesOf = (file: string) => {
  const b = fs.readFileSync(path.join(root, file));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const fileOf = (model: string) => /characters\/([^/]+)\/(.+)\.glb$/.exec(model)!;

beforeAll(async () => {
  tile = new THREE.Group();
  tile.add((await parseModel(bytesOf(path.join('assets', scene.set!.replace(/^data\/models\//, ''))))).scene);
  tile.updateMatrixWorld(true);
  tile.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !['terrain', 'walk', 'plinth'].some((n) => under(o, n))) solid.push(mesh);
  });
  for (const k of scene.tracks) {
    const models = [usual(k.characterId), ...(k.becomes ?? []).map((b) => b.model)].filter((m): m is string => !!m);
    for (const m of models) if (!figures.has(m)) figures.set(m, await loadCharacter(fileOf(m)[1]!, fileOf(m)[2]!));
  }
});

/** A named figure as the site draws it at t on the muted clock. */
function drawn(id: string, t: number) {
  const file = wears(id, t), pose = at(id, t), model = figures.get(file)!, seconds = scene.durationSeconds;
  const layers = clipLayers(lyingMix(track(id), t, seconds), seconds, t, strideSeconds(track(id), t, seconds, () => 1));
  const layer = layers.reduce((a, b) => (b.w > a.w ? b : a));
  const clip = model.clips.find((c) => c.name === layer.action) ?? model.clips.find((c) => c.name === 'idle')!;
  const f = ((layerTime(layer, clip.duration) / clip.duration) % 1 + 1) % 1;
  const origin = new THREE.Vector3(pose.x, poseHeight(pose, ground), pose.z);
  const all: Vertex[] = posedBy(model, clip.name, Math.min(f, 0.999)).all.map((v) => ({
    ...v, p: v.p.clone().multiplyScalar(FIGURE_HEIGHT * scaleOf(id))
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), facingAt(track(id), t, seconds).heading).add(origin),
  }));
  return { all, model };
}
const meshOf = (d: ReturnType<typeof drawn>) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(d.all.flatMap((v) => v.p.toArray()), 3));
  geometry.setIndex(faces(d.model).flat());
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  return mesh;
};

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
const hidden = (p: THREE.Vector3, meshes: THREE.Object3D[]) =>
  new THREE.Raycaster(p.clone().addScaledVector(TO_CAMERA, 0.02), TO_CAMERA, 0, 40).intersectObjects(meshes, false).length > 0;
/** How much of a figure's upper half the camera sees past the tile and whoever else is on it, 0 to 1. */
function seen(id: string, t: number): number {
  const me = drawn(id, t);
  const low = Math.min(...me.all.map((v) => v.p.y)), high = Math.max(...me.all.map((v) => v.p.y));
  const upper = me.all.filter((v, i) => v.p.y > (low + high) / 2 && i % 7 === 0);
  const others = [...standing(t), ...scene.tracks.filter((k) => k.characterId !== id && onTile(samplePose(k, t))).map((k) => meshOf(drawn(k.characterId, t)))];
  return upper.filter((v) => !hidden(v.p, others)).length / upper.length;
}

/** A kit part's vertices where they are on the tile. */
const partPoints = (name: string) => {
  const part = tile.getObjectByName(name);
  expect(part, name).toBeDefined();
  const out: THREE.Vector3[] = [];
  part!.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
  });
  return out;
};
const centreOf = (name: string) => new THREE.Box3().setFromPoints(partPoints(name)).getCenter(new THREE.Vector3());

/** The moments the deeds happen, read off the staging. */
const deeds = () => ({
  paid: first((t) => sunk('sink-payment', t) === 0),
  taken: first((t) => sunk('sink-lot-chair', t) === 1),
  down: first((t) => sunk('sink-home-chair', t) === 0),
  spoons: first((t) => sunk('sink-spoons', t) === 1),
});

// The crowd as the site draws it: armies of one, the auctioneer the one on the dais.
const armies = () => scene.armies ?? [];
const onDais = (a: Army, t: number) => apart(sampleArmy(a, t), DAIS) < 0.3;
const auctioneer = () => armies().find((a) => onDais(a, 0))!;
const neighbours = () => armies().filter((a) => a !== auctioneer());

describe('the order of the scene', () => {
  it('hill: the two come up the lane together, and in sight of the Hill Gandalf looks at him', () => {
    const t = thought('gandalf', 'He has changed');
    for (const id of ['bilbo', 'gandalf']) {
      expect(at(id, 0).z, `${id} starts down the lane`).toBeGreaterThan(4.5);
      expect(at(id, t).moving, `${id} has stopped`).toBe(false);
      expect(at(id, t).z, `${id} is still on the lane`).toBeGreaterThan(3);
    }
    expect(apart(at('bilbo', t), at('gandalf', t))).toBeLessThan(1.6);
    expect(offLook('bilbo', t, DOOR), 'Bilbo looks at his Hill').toBeLessThan(40);
    expect(offLook('gandalf', t, at('bilbo', t)), 'Gandalf looks at him').toBeLessThan(30);
    const stopped = first((s) => !at('bilbo', s).moving);
    expect(thought('bilbo', 'My own Hill')).toBeGreaterThanOrEqual(stopped);
    expect(thought('gandalf', 'He has changed')).toBeGreaterThanOrEqual(stopped);
    expect(thought('gandalf', 'He has changed')).toBeLessThan(passage('auction'));
  });

  it('auction: the crowd is there with the auctioneer on his stand, and Bilbo reads the notice on his gate', () => {
    expect(neighbours().length, 'a crowd').toBeGreaterThanOrEqual(9);
    expect(auctioneer(), 'somebody on the dais').toBeDefined();
    for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(onDais(auctioneer(), t), `the auctioneer at ${t}`).toBe(true);
    for (const a of armies()) {
      expect(built.index.factions.find((f) => f.id === a.faction)!.kind).toBe('hobbit');
      expect(a.unarmed, a.faction).toBe(true);
    }
    const reads = first((t) => !at('bilbo', t).moving && apart(at('bilbo', t), NOTICE) < 1 && offLook('bilbo', t, NOTICE) < 30, passage('auction') - 0.04);
    expect(reads, 'Bilbo stops at the notice').toBeLessThan(passage('auction') + 0.05);
    expect(thought('bilbo', 'What has happened')).toBeGreaterThanOrEqual(reads);
    expect(thought('bilbo', 'What has happened')).toBeLessThan(passage('buy'));
  });

  it('buy: his money goes down on the desk, out of his own hand', () => {
    const { paid } = deeds();
    expect(sunk('sink-payment', 0), 'no money on the desk before').toBe(1);
    expect(paid).toBeGreaterThan(passage('buy'));
    expect(paid).toBeLessThan(passage('cousins'));
    expect(named('bilbo', paid - 0.001), 'he holds the sack').toBe('bilbo-bag');
    expect(named('bilbo', paid), 'and no longer').toBe('bilbo-travel');
    expect(named('bilbo', 0), 'it comes home with him').toBe('bilbo-bag');
    expect(apart(at('bilbo', paid), DESK)).toBeLessThan(0.75);
    expect(offLook('bilbo', paid, DESK)).toBeLessThan(25);
    const held = drawn('bilbo', paid - 0.001).all.filter((v) => v.bone === 'prop');
    const [mine, his] = [new THREE.Box3().setFromPoints(held.map((v) => v.p)), new THREE.Box3().setFromPoints(partPoints('sink-payment'))];
    expect(mine.distanceToPoint(his.getCenter(new THREE.Vector3())), 'set down where he holds it out').toBeLessThan(0.4);
    const size = (b: THREE.Box3) => b.getSize(new THREE.Vector3()).y;
    expect(size(his) / size(mine), 'the same sack').toBeGreaterThan(0.75);
    expect(size(his) / size(mine), 'the same sack').toBeLessThan(1.3);
  });

  it('buy: he takes up his own chair from the lawn and carries it to his door', () => {
    const { paid, taken, down } = deeds();
    expect([sunk('sink-lot-chair', 0), sunk('sink-home-chair', 0)]).toEqual([0, 1]);
    expect(taken).toBeGreaterThan(paid);
    expect(down).toBeGreaterThan(taken);
    expect(down).toBeLessThan(passage('cousins'));
    for (const [t, part] of [[taken, 'sink-lot-chair'], [down, 'sink-home-chair']] as const) {
      expect(at('bilbo', t).moving, part).toBe(false);
      expect(apart(at('bilbo', t), centreOf(part)), `he is at the chair (${part})`).toBeLessThan(0.6);
      expect(offLook('bilbo', t, centreOf(part)), `and faces it (${part})`).toBeLessThan(40);
    }
    expect(named('bilbo', taken), 'the chair is in his hands').toBe('bilbo-chair');
    expect(named('bilbo', down - 0.001)).toBe('bilbo-chair');
    expect(named('bilbo', down), 'and set down').toBe('bilbo-travel');
    expect(apart(at('bilbo', taken), at('bilbo', down))).toBeGreaterThan(0.8);
    expect(thought('bilbo', 'my own chairs')).toBeLessThan(taken);
    expect(thought('bilbo', 'my own chairs')).toBeGreaterThanOrEqual(passage('buy') - 0.05);
  });

  it('buy: some of the spoons go as Lobelia stoops over the table, and Bilbo misses them', () => {
    const { spoons } = deeds();
    expect(sunk('sink-spoons', 0)).toBe(0);
    expect(spoons).toBeGreaterThan(passage('buy') + 0.08);
    expect(spoons).toBeLessThan(passage('cousins'));
    const p = at('lobelia-sackville-baggins', spoons);
    expect(p.moving).toBe(false);
    expect(p.action, 'stooped').toBe('hide');
    expect(offLook('lobelia-sackville-baggins', spoons, SPOONS)).toBeLessThan(30);
    const hands = drawn('lobelia-sackville-baggins', spoons).all.filter((v) => v.bone.startsWith('hand'));
    const gone = partPoints('sink-spoons');
    const reach = Math.min(...hands.flatMap((v) => gone.map((q) => v.p.distanceTo(q))));
    expect(reach, 'her hand is at them').toBeLessThan(0.3);
    expect(thought('bilbo', 'spoons')).toBeGreaterThan(spoons);
    expect(thought('bilbo', 'spoons')).toBeLessThan(passage('cousins') + 0.02);
  });

  it('cousins: Otho has been measuring in the parlour, the Hill lifts, and they are put out to see Bilbo', () => {
    const { spoons } = deeds();
    for (const cover of ['hill', 'vaults']) {
      expect(lifted(cover, spoons), `${cover} is on while the spoons go`).toBe(0);
      expect(lifted(cover, passage('cousins') + 0.04), cover).toBe(1);
      expect(lifted(cover, 1), `${cover} stays off`).toBe(1);
    }
    expect(named('otho-sackville-baggins', 0)).toBe('otho-sackville-baggins');
    for (const t of during(0, passage('cousins') + 0.08)) expect(indoors(at('otho-sackville-baggins', t)), `Otho at ${t}`).toBe(true);
    const meet = first((t) => ['bilbo', 'lobelia-sackville-baggins', 'otho-sackville-baggins'].every((id) => indoors(at(id, t)) && !at(id, t).moving), passage('cousins'));
    expect(meet).toBeLessThan(passage('cousins') + 0.08);
    for (const id of ['lobelia-sackville-baggins', 'otho-sackville-baggins']) {
      const t = meet + 0.015;
      expect(offLook(id, t, at('bilbo', t)), `${id} sees him`).toBeLessThan(30);
      expect(at(id, t).action, `${id} has something to say`).toBe('talk');
      expect(thought('lobelia-sackville-baggins', 'Alive')).toBeGreaterThanOrEqual(meet);
      // and they are gone, out of his door and through his gate, still on the tile
      const end = at(id, 1);
      expect(end.z, `${id} has left`).toBeGreaterThan(3);
      expect(onTile(end), id).toBe(true);
    }
    expect(thought('bilbo', 'How sorry')).toBeGreaterThanOrEqual(meet);
  });

  it('reputation: he steps out to his door and the neighbours turn to look at him', () => {
    const t = thought('bilbo', 'Odd');
    expect(t).toBeGreaterThan(passage('reputation'));
    expect(t).toBeLessThan(passage('content'));
    const b = at('bilbo', t);
    expect(b.moving).toBe(false);
    expect(b.z, 'outside').toBeGreaterThan(DOOR.z);
    expect(apart(b, DOOR)).toBeLessThan(1.3);
    const made = dressedArmies(armies(), factions, new THREE.Group(), 1, { banners: false });
    made.update(t, 0);
    let turned = 0, near = 0;
    armies().forEach((a, k) => {
      if (a === auctioneer()) return;
      const f = made.figures(k)[0]!, p = shapeOf(f)!;
      if (apart(p, b) > 4) return;
      near++;
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(placed(f).quaternion);
      if (degrees(Math.atan2(b.x - p.x, b.z - p.z) - Math.atan2(forward.x, forward.z)) < 60) turned++;
    });
    expect(near, 'neighbours about').toBeGreaterThanOrEqual(5);
    expect(turned / near).toBeGreaterThanOrEqual(0.8);
  });

  it('content: the sword over the mantelpiece, Bilbo in his armchair and a wizard come to tea', () => {
    const sits = first((t) => at('bilbo', t).action === 'sit', passage('content'));
    expect(sits).toBeLessThan(passage('content') + 0.08);
    expectSeated(scene, ['bilbo'], sits, 1, { body: 'hobbit', height: 0.164 });
    for (const t of during(sits, 1)) expect(indoors(at('bilbo', t))).toBe(true);
    expect(thought('bilbo', 'My sword')).toBeGreaterThanOrEqual(sits);
    expect(indoors(at('gandalf', 0.99))).toBe(true);
    expect(at('gandalf', 0.99).moving).toBe(false);
    expect(apart(at('gandalf', 0.99), at('bilbo', 0.99))).toBeLessThan(2.2);
    expect(lightAt(scene.light, passage('reputation'))).toEqual(LIGHTS.day);
    expect(lightAt(scene.light, 1)).toEqual(LIGHTS.firelight);
    const blade = new THREE.Vector3(MANTEL.x + 0.1, FLOOR + 1.02, MANTEL.z);
    expect(hidden(blade, [...standing(1), ...['bilbo', 'gandalf'].map((id) => meshOf(drawn(id, 1)))]), 'the sword is seen').toBe(false);
  });
});

describe('what the passages name is seen', () => {
  const NAMED: [string, number, string[]][] = [
    ['hill', 0, ['bilbo', 'gandalf']],
    ['auction', 0.02, ['bilbo']],
    ['buy', 0.05, ['bilbo']],
    ['cousins', 0.05, ['bilbo', 'lobelia-sackville-baggins', 'otho-sackville-baggins']],
    ['reputation', 0.05, ['bilbo']],
    ['content', 0.08, ['bilbo', 'gandalf']],
  ];
  const moments = () => {
    const d = deeds();
    return [
      ...NAMED.map(([id, later, who]) => [`${id}`, passage(id) + later, who] as const),
      ['the hill seen', thought('gandalf', 'He has changed'), ['bilbo', 'gandalf']] as const,
      ['the money', d.paid, ['bilbo']] as const,
      ['the chair taken', d.taken, ['bilbo']] as const,
      ['the chair down', d.down, ['bilbo']] as const,
      ['the spoons', d.spoons, ['lobelia-sackville-baggins']] as const,
      ['odd', thought('bilbo', 'Odd'), ['bilbo']] as const,
      ['the end', 1, ['bilbo', 'gandalf']] as const,
    ];
  };

  it('in frame on a monitor and whole on a phone', () => {
    for (const [what, t, who] of moments()) {
      try {
        expectInFrame(scene, t, who);
        expectOnPhone(scene, t, who);
      } catch (e) {
        throw new Error(`${what}: ${(e as Error).message}`);
      }
    }
  });

  it('not behind a wall, a lot or somebody else', () => {
    const covered: string[] = [];
    for (const [what, t, who] of moments()) {
      for (const id of who) {
        const share = seen(id, t);
        if (share < 0.6) covered.push(`${what}: ${id} at ${t.toFixed(3)} is ${Math.round(share * 100)}% seen`);
      }
    }
    expect(covered).toEqual([]);
  });

  it('can be read muted', () => expectReadable(scene));
});

describe('nobody stands in anything', () => {
  it('no named figure in another', () => expectNoCrowding(scene));
  it('the crowd is the height of its people beside Bilbo and Gandalf', () => expectCrowdHeights(scene, factions));
  it('no neighbour in another', () => expectCrowdsApart(scene, factions));

  const HALF = 0.14;
  /** What of the tile, standing at t, a figure's middle at (x, z) would be inside. */
  const inside = (x: number, z: number, t: number, over = 0.12) => {
    const y = ground(x, z);
    const column = new THREE.Box3(new THREE.Vector3(x - HALF, y + over, z - HALF), new THREE.Vector3(x + HALF, y + 0.6, z + HALF));
    for (const m of standing(t)) {
      const p = m.geometry.getAttribute('position'), index = m.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, index.getX(i + k)).applyMatrix4(m.matrixWorld));
        if (column.intersectsTriangle(new THREE.Triangle(a, b, c))) return (m.material as THREE.Material).name;
      }
    }
    return undefined;
  };

  it('no neighbour stands in a lot, a flower bed, the Hill or somebody we know', () => {
    const wrong: string[] = [];
    for (const [k, a] of neighbours().entries()) {
      for (const t of [0, 0.3, 0.6, 0.75, 1]) {
        const p = sampleArmy(a, t);
        const what = inside(p.x, p.z, t);
        if (what) wrong.push(`neighbour ${k} at ${t} (${p.x}, ${p.z}) is in ${what}`);
      }
      for (const t of during(0, 1)) {
        const p = sampleArmy(a, t);
        for (const id of scene.tracks.map((n) => n.characterId)) {
          const q = at(id, t);
          if (onTile(q) && apart(p, q) < 0.34) wrong.push(`neighbour ${k} and ${id} at ${t.toFixed(3)}`);
        }
      }
    }
    expect(wrong.slice(0, 12), wrong.slice(0, 12).join('\n')).toEqual([]);
  });

  it('nobody walks through a lot, a flower bed or a wall', () => {
    const wrong = new Map<string, string>();
    for (const k of scene.tracks) {
      const id = k.characterId;
      for (let i = 0; i <= 500; i++) {
        const t = i / 500, p = at(id, t);
        if (!onTile(p) || !p.moving) continue;
        // the parts he takes up and sets down are beside him, not under his feet
        const what = inside(p.x, p.z, t, 0.14);
        // `soot` is the painted dark beyond the hall's inner doorway, which the party walks through
        // too; and the last step into the armchair is how one sits down.
        if (what && what !== 'soot' && !(apart(p, ARMCHAIR) < 0.5) && !wrong.has(`${id} ${what}`)) wrong.set(`${id} ${what}`, `${id} at ${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) walks through ${what}`);
      }
    }
    expect([...wrong.values()], [...wrong.values()].join('\n')).toEqual([]);
  });
});

describe('the story as written', () => {
  const header = () => {
    const dir = path.join(root, 'content/events/third-age/2942-06-22-the-auction-at-bag-end');
    return fs.readFileSync(path.join(dir, 'staging.yaml'), 'utf8').split('\nstage:')[0]!;
  };

  it('heard only where it is seen: the chair set down', () => {
    const { down } = deeds();
    expect((scene.sound ?? []).map((s) => s.cue)).toEqual(['thud']);
    expect(scene.sound![0]!.t).toBeGreaterThanOrEqual(down);
    expect(scene.sound![0]!.t - down).toBeLessThan(0.01);
  });

  it('is staged, with both languages for every thought, and a header that names who is in it', () => {
    for (const k of scene.tracks) {
      for (const f of k.keyframes) if (f.thought) for (const l of LANGS) expect(f.thought[l], `${k.characterId} at ${f.t}`).toBeTruthy();
    }
    for (const word of ['Lobelia', 'Otho', 'auctioneer', 'chair', 'spoons', 'sword']) expect(header()).toContain(word);
    const event = YAML.parse(fs.readFileSync(path.join(root, 'content/events/third-age/2942-06-22-the-auction-at-bag-end/event.yaml'), 'utf8')) as { characters: string[] };
    expect(event.characters).toEqual(expect.arrayContaining(['bilbo', 'gandalf', 'lobelia-sackville-baggins', 'otho-sackville-baggins']));
  });
});
