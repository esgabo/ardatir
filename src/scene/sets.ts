// A place built for an event (staging.yaml `set`, a kit .glb from assets/kits/): the whole
// diorama tile in place of the generic one, with what makes it alive: lamps and windows that
// light up as the light fades, chimney smoke, waterfall spray, fireflies at dusk. Loaded with
// a dynamic import() from dioramaStage.ts, so it shares the models chunk.
//
// What the kit names (scripts/models/blender/shire.py): `terrain` and `walk` (walkable ground), materials
// `glow-*` (lit by `Light.lamps`; `glow-fire*` by `Light.hearth`), objects `cover-*` (lifted away by `reveal`, scene/reveal.ts),
// `burn-*` and `sink-*` (charred or gone under by `kit`, scene/kitState.ts; docs/DESIGN.md §9.7),
// the tongues of fire `glow-fire-tongue` (scene/flames.ts) and a way out's `daylight` (scene/daylight.ts)
// and empty markers `fx-smoke`, `fx-spray`, `fx-fireflies-*`, `fx-lamp-*`, `fx-fire`. Story state
// comes from the light, the reveal and the kit's state (all functions of t); `ambient` seconds
// only move the smoke, spray, flames and fireflies.

import * as THREE from 'three';
import { KIT_PART } from '../data/types';
import { DAYLIGHT, daylit, daySpill, glowPanel } from './daylight';
import { embers, emberTexture, lickingFire, roofSmoke, TONGUE, tongueGeometry } from './flames';
import { fireLightAt, rnd, sinkFade, sinkMatrix } from './kitState';
import { fireAt, type Light } from './lighting';
import { heightField } from './ground';
import { loadModel } from './models';
import { QUALITY, type QualitySettings } from './quality';
import { SHUT, type Reveal, liftOf } from './reveal';

/** How far a door stands open, 0 shut → 1 wide, with the nearest figure this far from it. */
export function doorOpen(near: number): number {
  const open = 1 - Math.min(1, Math.max(0, (near - 0.55) / 0.6));
  return open * open * (3 - 2 * open);
}

export interface SetInstance {
  object: THREE.Object3D;
  /**
   * `figures`: where the characters stand at this t (a door opens while one is near it).
   * `reveal`: how far each `cover-*` has lifted at this t (scene/reveal.ts).
   * `kit`: how far each `burn-*` has burnt and each `sink-*` gone under (scene/kitState.ts).
   */
  update(light: Light, ambient: number, figures: readonly THREE.Vector3[], reveal?: Reveal, kit?: ReadonlyMap<string, number>): void;
  dispose(): void;
}

/**
 * How far a cover rises when it is fully lifted, as a multiple of its own height: enough to be
 * clear of the rooms and read as taken off, not so much that it leaves the frame and the place
 * loses its shape. It fades as it goes, so what is left is a hint of the Hill over the scene.
 */
const LIFT = 0.55;

/** What a burnt thing's colour goes towards, and how far towards it when burnt out. */
const CHAR = new THREE.Color('#241c18');
const CHARRED = 0.85;
/** A burning part's own light on its flames, against the hearth's full 2 (`fireAt`). */
const BLAZE = 2;

/**
 * How big a burning part's flames stand at an amount. They rise from their foot but keep their
 * footprint, so a part half-burnt has tongues on its lower boughs and not a smaller copy of the
 * whole shrunk towards its trunk (#290: a tree half-burnt must still be seen to burn).
 */
export function flameSize(burn: number): { across: number; up: number } {
  return { across: 0.8 + 0.2 * burn, up: 0.8 + 0.2 * burn };
}
/** How much of a flame's glow a part has at an amount: a half-burnt part already shines. */
export function flameGlow(burn: number): number {
  return burn > 0 ? 0.55 + 0.45 * burn : 0;
}

/** The parts a thing of the kit belongs to, itself counted: the names that burn it and sink it. */
interface Parted { burn: string[]; sink: string[] }

// Steam leaps higher and swells wider than a chimney's or a burning house's smoke (#299).
const STEAM_RISE = 3;
const STEAM_SIZE = 3.4;

export async function loadSet(url: string, quality: QualitySettings = QUALITY.high): Promise<SetInstance> {
  // How many small moving things this device can afford. They are decoration: fewer puffs of
  // smoke is a cheaper picture of the same chimney, never a different moment in the story.
  const SMOKE_PUFFS = quality.smokePuffs;
  const FIREFLIES = quality.fireflies;
  const model = await loadModel(url);
  const object = model.scene.clone(true);
  object.name = 'set';
  const owned: { dispose(): void }[] = [];

  // The ground is `terrain`, and `walk` over it, with everything under them: gltfpack leaves the
  // name on a node and puts the mesh below it.
  const ground = new Set<THREE.Object3D>();
  for (const name of ['terrain', 'walk']) object.getObjectByName(name)?.traverse((o) => ground.add(o));

  // What each thing of the kit belongs to: a part is named once, and everything under it goes with it.
  const partsOver = (o: THREE.Object3D): Parted => {
    const over: Parted = { burn: [], sink: [] };
    for (let p: THREE.Object3D | null = o; p && p !== object; p = p.parent) {
      const kind = KIT_PART.exec(p.name)?.[1];
      if (kind === 'burn' || kind === 'sink') over[kind].push(p.name);
    }
    return over;
  };
  const parted = (o: THREE.Object3D) => { const over = partsOver(o); return over.burn.length + over.sink.length > 0; };

  // Glowing materials: their own copies, so the cached model stays untouched.
  const glows: { mat: THREE.MeshStandardMaterial; base: number; fire: boolean }[] = [];
  const copies = new Map<THREE.Material, THREE.Material>();
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = !ground.has(mesh);
    mesh.receiveShadow = true;
    const swap = (m: THREE.Material) => {
      if (!m.name.startsWith('glow-') || parted(mesh)) return m; // a part's are lit with the part
      let c = copies.get(m);
      if (!c) {
        const mat = (m as THREE.MeshStandardMaterial).clone();
        copies.set(m, mat);
        owned.push(mat);
        glows.push({ mat, base: mat.emissiveIntensity || 1, fire: m.name.startsWith('glow-fire') });
        c = mat;
      }
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    if (!ground.has(mesh)) mesh.raycast = () => {}; // only the ground is picked or stood on
  });

  const marker = (prefix: string) => {
    const out: THREE.Object3D[] = [];
    object.traverse((o) => { if (o.name.startsWith(prefix)) out.push(o); });
    return out;
  };

  // Warm lights at the lamps. One on a part goes out as the part burns or founders; it is never
  // hidden, since a light more or less on screen compiles every material again.
  const lamps = marker('fx-lamp-').map((m) => {
    const light = new THREE.PointLight('#ffbe70', 0, 3.6, 1.6);
    m.add(light);
    return { light, over: partsOver(m) };
  });

  // One fire light for the whole set, if it has a hearth or anything that burns with a fire
  // marker: flickering, at the hearth, or among the fires (`fireLightAt`).
  const fireMarks = marker('fx-fire').filter((o) => !o.name.startsWith('fx-fire-reach'));
  const hearthMark = fireMarks.find((o) => o.name === 'fx-fire' && !parted(o));
  const blazes = fireMarks.map((mark) => ({ mark, over: partsOver(mark) })).filter((f) => f.over.burn.length);
  const fireLight = hearthMark || blazes.length ? new THREE.PointLight('#ff8a3a', 0, 3.2, 1.6) : undefined;
  // It moves only where something burns; otherwise it hangs on the hearth's marker.
  if (fireLight) (blazes.length ? object : hearthMark!).add(fireLight);
  const at = (o: THREE.Object3D) => object.worldToLocal(o.getWorldPosition(new THREE.Vector3()));

  // How far the fire's own room goes: the kit puts `fx-fire-reach` at its farthest corner, and
  // the fire's light is not let past it (a point light does not stop at a wall). Without the
  // marker the fire reaches as far as it likes.
  let room: number | undefined;
  const edge = marker('fx-fire-reach')[0];
  object.updateMatrixWorld(true); // where everything stands as built
  if (hearthMark && edge) {
    room = hearthMark.getWorldPosition(new THREE.Vector3()).distanceTo(edge.getWorldPosition(new THREE.Vector3()));
  }

  // Smoke: faceted puffs rising from the chimney, drifting, growing and fading.
  const smokeMat = new THREE.MeshStandardMaterial({ color: '#d8d4cc', flatShading: true, transparent: true, depthWrite: false, roughness: 1 });
  const reekMat = smokeMat.clone(); // what rises from a part on fire: darker than a chimney's
  reekMat.color.set('#7a716a');
  const steamMat = smokeMat.clone(); // white even by firelight, which would tan it
  steamMat.color.set('#eef3f6');
  steamMat.emissive.set('#5b6873');
  const puffGeo = new THREE.IcosahedronGeometry(0.12, 0);
  owned.push(smokeMat, reekMat, steamMat, puffGeo);
  const smoke = marker('fx-smoke').map((m) => {
    const over = partsOver(m);
    // Steam (`fx-smoke-steam*`, water on what was on fire): pale, though under a burning part, and it leaps.
    const steam = m.name.startsWith('fx-smoke-steam');
    const group = new THREE.Group();
    const puffs = Array.from({ length: SMOKE_PUFFS }, (_, i) => {
      const puff = new THREE.Mesh(puffGeo, (steam ? steamMat : over.burn.length ? reekMat : smokeMat).clone());
      owned.push(puff.material as THREE.Material);
      puff.rotation.set(rnd(i, 1) * 6, rnd(i, 2) * 6, 0);
      group.add(puff);
      return puff;
    });
    m.add(group);
    return { puffs, over, steam };
  });

  // Spray at the foot of the waterfall, and fireflies: soft points.
  const dotGeo = (n: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    owned.push(g);
    return g;
  };
  const sprayMat = new THREE.PointsMaterial({ color: '#eef8fb', size: 0.07, transparent: true, opacity: 0.85, depthWrite: false });
  const flyMat = new THREE.PointsMaterial({ color: '#f4ff9a', size: 0.08, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  owned.push(sprayMat, flyMat);
  const spray = marker('fx-spray').map((m) => {
    const pts = new THREE.Points(dotGeo(quality.sprayPoints), sprayMat);
    m.add(pts);
    return pts;
  });
  const flies = marker('fx-fireflies').map((m) => {
    const pts = new THREE.Points(dotGeo(FIREFLIES), flyMat);
    m.add(pts);
    return pts;
  });

  // Doors: objects named `door*`, hinged at their origin, the leaf along +x; they swing inward
  // (towards -z) while anyone is within reach, so nobody walks through a closed door.
  const doors = marker('door').map((d) => {
    const box = new THREE.Box3().setFromObject(d);
    return { d, centre: box.getCenter(new THREE.Vector3()), rest: d.rotation.y };
  });

  // Covers: what the kit puts over an indoor scene (`cover-hill` is the earth over Bag End). Each
  // gets its own copies of its materials, because a cover's earth and grass are the same materials
  // the open ground uses — fading the shared ones would fade the whole tile with it.
  const covers = marker('cover-').map((c) => {
    const box = new THREE.Box3().setFromObject(c);
    const height = Math.max(0.5, box.max.y - box.min.y);
    const mats: THREE.Material[] = [];
    c.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mine = (m: THREE.Material) => {
        const mat = m.clone();
        mat.transparent = true;
        mat.depthWrite = true;
        owned.push(mat);
        mats.push(mat);
        return mat;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(mine) : mine(mesh.material);
    });
    return { c, name: c.name.slice('cover-'.length), rest: c.position.y, height, mats, shown: true };
  });

  // The parts' own surfaces (after the covers: a mesh under one already has its copy, which the
  // cover fades). Each gets materials of its own, tinted and faded with its part alone. Under a
  // `burn-` part a `glow-fire*` surface is the fire itself: not there until the part catches, and
  // grown from the foot of its object, so a flame rises where it was modelled.
  const surfaces: {
    mesh: THREE.Mesh; over: Parted; covered: boolean; shadow: boolean;
    mats: {
      mat: THREE.MeshStandardMaterial; color: THREE.Color; glow: number; kind?: 'fire' | 'lamp';
      day?: boolean; licks?: { value: number }; glowing?: { heat: { value: number }; ambient: { value: number } };
    }[];
    flame: boolean;
  }[] = [];
  // Burning parts with something standing round their flames: a fir's needles. A camp fire or a
  // roof's flames part has only fire in it, and a house that burns also sinks.
  const fuelled = new Set<string>();
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const over = partsOver(mesh);
    const fire = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some((m) => m.name.startsWith('glow-'));
    if (mesh.geometry !== puffGeo && !over.sink.length && !fire) over.burn.forEach((name) => fuelled.add(name));
  });
  let field: THREE.Texture | undefined;
  const fieldOf = () => {
    if (!field) owned.push(field = emberTexture());
    return field;
  };
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const over = partsOver(mesh);
    if (!over.burn.length && !over.sink.length) return;
    const among = !over.sink.length && over.burn.some((name) => fuelled.has(name));
    let covered = false;
    for (let p: THREE.Object3D | null = mesh; p && p !== object; p = p.parent) covered ||= p.name.startsWith('cover-');
    const own = (m: THREE.Material) => {
      const mat = (covered ? m : m.clone()) as THREE.MeshStandardMaterial;
      if (!covered) owned.push(mat);
      // Transparent from the start, as a cover is: no shader is compiled when it begins to fade.
      if (over.sink.length) mat.transparent = true;
      const kind = mat.name.startsWith('glow-fire') ? 'fire' as const : mat.name.startsWith('glow-') ? 'lamp' as const : undefined;
      // Fire on a burning part that a kit draws as tongues (scene/flames.ts).
      const licks = mat.name === TONGUE && over.burn.length ? lickingFire(mat) : undefined;
      // What glows as it burns: a roof (a part that sinks too) and a fir's boughs.
      const glowing = !kind && mesh.geometry !== puffGeo && over.burn.length && (over.sink.length || among) ? embers(mat, fieldOf(), among ? 'boughs' : 'roof') : undefined;
      // A way out's daylight, drawn as a graded glow (scene/daylight.ts).
      const day = mat.name === DAYLIGHT && over.sink.length > 0;
      if (day) daylit(mat);
      return { mat, color: mat.color.clone(), glow: mat.emissiveIntensity || 1, kind, day, licks, glowing };
    };
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(own);
    if (mats.every((m) => m.licks)) owned.push(mesh.geometry = tongueGeometry(mesh.geometry, among ? 'boughs' : undefined));
    if (mats.every((m) => m.day)) {
      const panel = glowPanel(new THREE.Box3().setFromObject(mesh));
      owned.push(mesh.geometry = panel.applyMatrix4(mesh.matrixWorld.clone().invert()));
    }
    mesh.material = Array.isArray(mesh.material) ? mats.map((m) => m.mat) : mats[0].mat;
    const flame = over.burn.length > 0 && mats.every((m) => m.kind === 'fire');
    if (flame) mesh.castShadow = false;
    // A see-through flame writes no depth, so it is drawn after the see-through parts (a part that
    // can sink is one): drawn first, a part behind it painted over it (the secret door's ray, #296).
    if (flame && mats.every((m) => m.mat.transparent)) mesh.renderOrder = 1;
    surfaces.push({ mesh, over, covered, shadow: mesh.castShadow, mats, flame });
  });

  // Moving a thing of the kit about a point of the set, from where it was built: its matrix is
  // written whole, since a packed mesh carries its own scale and offset.
  const mover = (o: THREE.Object3D, pivot: THREE.Vector3) => {
    const built = o.matrixWorld.clone();
    const toParent = o.parent!.matrixWorld.clone().invert();
    o.matrixAutoUpdate = false;
    const about = new THREE.Matrix4(), back = new THREE.Matrix4().makeTranslation(pivot.clone().negate());
    const size = new THREE.Vector3();
    return (turn: THREE.Quaternion, scale: number | { across: number; up: number }, drop: number) => {
      if (typeof scale === 'number') size.setScalar(scale); else size.set(scale.across, scale.up, scale.across);
      about.compose(new THREE.Vector3(pivot.x, pivot.y - drop, pivot.z), turn, size);
      o.matrix.multiplyMatrices(toParent, about).multiply(back).multiply(built);
      o.matrixWorldNeedsUpdate = true;
    };
  };
  const foot = (box: THREE.Box3) => box.getCenter(new THREE.Vector3()).setY(box.min.y);
  const upright = new THREE.Quaternion();

  // Each object's flames grow from their one foot.
  const clusters = new Map<THREE.Object3D, THREE.Box3>();
  for (const { mesh, flame } of surfaces) {
    if (!flame) continue;
    const box = clusters.get(mesh.parent!) ?? new THREE.Box3();
    clusters.set(mesh.parent!, box.expandByObject(mesh));
  }
  const flames = surfaces.filter((s) => s.flame)
    .map(({ mesh, over }) => ({ move: mover(mesh, foot(clusters.get(mesh.parent!)!)), over }));

  // Smoke off the burning roofs, one plume a part, from its high flame farthest from the camera (which
  // looks from the south-east), so that none rises between it and what stands in front (#480).
  let amounts: ReadonlyMap<string, number> | undefined;
  const gone = (name: string) => amounts?.get(name) ?? 0;
  const burnt = (over: Parted) => Math.max(0, ...over.burn.map(gone));
  const left = (over: Parted) => over.sink.reduce((seen, name) => seen * sinkFade(gone(name)), 1);
  const roofs = new Map<string, { tip: THREE.Vector3; over: Parted }>();
  for (const { mesh, over, flame } of surfaces) {
    if (!flame || !over.sink.length) continue;
    const high = new THREE.Box3().setFromObject(mesh).max.y - 0.5;
    const position = mesh.geometry.getAttribute('position'), v = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      if (v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).y < high) continue;
      const known = roofs.get(over.burn[0]);
      if (!known || v.x + v.z < known.tip.x + known.tip.z) roofs.set(over.burn[0], { tip: v.clone(), over });
    }
  }
  const plume = roofs.size
    ? roofSmoke([...roofs.values()].map(({ tip, over }) => ({ tip, much: () => burnt(over) * left(over) })))
    : undefined;
  if (plume) {
    object.add(plume.object);
    owned.push(plume);
  }

  // The light that falls from a way out's daylight (scene/daylight.ts), going with its doorway.
  const doorways = surfaces.filter((s) => s.mats.every((m) => m.day));
  const spills = doorways.length ? (() => {
    const under = heightField(...['terrain', 'walk'].flatMap((name) => object.getObjectByName(name) ?? []));
    return doorways.map(({ mesh, over }) => {
      const spill = daySpill(new THREE.Box3().setFromObject(mesh), under);
      object.add(spill.object);
      owned.push(spill);
      return { spill, over };
    });
  })() : [];

  // What sinks: down by its own height, leaning the way its name says (`sinkMatrix`).
  const sinking = marker('sink-').filter((o) => KIT_PART.test(o.name)).map((o) => {
    const box = new THREE.Box3().setFromObject(o);
    // A part with nothing drawn (a lamp alone) has no height to go down by: it only goes out.
    const height = box.isEmpty() ? 0 : box.max.y - box.min.y;
    const pivot = box.isEmpty() ? at(o) : foot(box);
    const built = o.matrixWorld.clone();
    const toParent = o.parent!.matrixWorld.clone().invert();
    o.matrixAutoUpdate = false;
    return {
      name: o.name,
      place(amount: number) {
        o.matrix.multiplyMatrices(toParent, sinkMatrix(o.name, pivot, height, amount)).multiply(built);
        o.matrixWorldNeedsUpdate = true;
      },
    };
  });

  return {
    object,
    update(light, ambient, figures, reveal = SHUT, kit) {
      amounts = kit;
      for (const cover of covers) {
        const lift = liftOf(reveal, cover.name);
        // Gone once it is all but lifted: a fully faded mesh still costs a draw call and still
        // sorts against everything behind it.
        const shown = lift < 0.995;
        if (shown !== cover.shown) {
          cover.c.visible = shown;
          cover.shown = shown;
        }
        if (!shown) continue;
        cover.c.position.y = cover.rest + lift * LIFT * cover.height;
        for (const m of cover.mats) m.opacity = 1 - lift;
        // A lid on its way up must stop laying its shadow over the rooms it is uncovering.
        cover.c.traverse((o) => { (o as THREE.Mesh).castShadow = lift < 0.02; });
      }
      for (const { d, centre, rest } of doors) {
        let near = Infinity;
        for (const f of figures) near = Math.min(near, Math.hypot(f.x - centre.x, f.z - centre.z));
        d.rotation.y = rest + 1.7 * doorOpen(near);
      }
      for (const s of sinking) s.place(gone(s.name));
      const hearth = fireAt(light, room);
      for (const f of flames) {
        const burn = burnt(f.over);
        f.move(upright, flameSize(burn), 0);
      }
      const flare = 0.85 + 0.15 * Math.sin(ambient * 9.1) * Math.sin(ambient * 5.3 + 1);
      for (const { mesh, over, covered, shadow, mats, flame } of surfaces) {
        const burn = burnt(over), fade = left(over);
        // Switched off by its materials, never by `mesh.visible`: that would take with it any lamp
        // hung under the mesh, and a light more or less compiles every material again.
        const seen = fade > 0.005 && (!flame || burn > 0.005);
        // A cover has just set its own opacity and shadow; the part only takes away from them.
        if (over.sink.length) mesh.castShadow = (covered ? mesh.castShadow : shadow) && fade >= 1;
        if (flame) mesh.castShadow = false;
        for (const { mat, color, glow, kind, licks, glowing } of mats) {
          mat.visible = seen;
          if (licks) licks.value = ambient;
          if (glowing) {
            glowing.heat.value = burn;
            glowing.ambient.value = ambient;
          }
          if (over.sink.length) mat.opacity = (covered ? mat.opacity : 1) * fade;
          const blazing = kind === 'fire' && over.burn.length > 0;
          if (over.burn.length && !blazing) mat.color.copy(color).lerp(CHAR, CHARRED * burn);
          if (blazing) mat.emissiveIntensity = glow * BLAZE * flameGlow(burn) * flare;
          else if (kind === 'fire') mat.emissiveIntensity = glow * hearth.emissive * flare;
          else if (kind === 'lamp') mat.emissiveIntensity = glow * light.lamps * 1.6 * (1 - burn);
        }
      }
      for (const g of glows) {
        const flicker = g.fire ? 0.85 + 0.15 * Math.sin(ambient * 9.1) * Math.sin(ambient * 5.3 + 1) : 1;
        // fires always glow a little; windows and lamps only as the light goes
        g.mat.emissiveIntensity = g.base * (g.fire ? hearth.emissive : light.lamps * 1.6) * flicker;
      }
      for (const l of lamps) l.light.intensity = 5 * light.lamps * (1 - burnt(l.over)) * left(l.over);
      if (fireLight) {
        const fire = fireLightAt(
          hearthMark && { intensity: hearth.intensity, reach: hearth.reach, at: at(hearthMark) },
          blazes.map((f) => ({ amount: burnt(f.over) * left(f.over), at: at(f.mark) })),
        );
        const flicker = 0.8 + 0.2 * Math.sin(ambient * 11.3) * Math.sin(ambient * 6.7 + 2);
        fireLight.intensity = (fire?.intensity ?? 0) * flicker;
        if (fire) fireLight.distance = fire.reach;
        if (blazes.length) fireLight.position.copy(fire?.at ?? at(blazes[0].mark));
      }
      plume?.update(ambient);
      for (const { spill, over } of spills) spill.update(left(over));
      for (const { puffs, over, steam } of smoke) {
        // Smoke from a burning part is as much as the part burns; a chimney's goes with its house.
        const burn = over.burn.length ? burnt(over) : 1;
        const much = burn * left(over);
        puffs.forEach((p, i) => {
          const age = (ambient * 0.18 + i / SMOKE_PUFFS) % 1;
          p.visible = much > 0.005;
          p.position.set(Math.sin(i * 2.1 + ambient * 0.5) * 0.08 + age * 0.9, age * (steam ? STEAM_RISE : 1.8), Math.cos(i * 1.7) * 0.08 + age * 0.35);
          p.scale.setScalar((0.6 + age * 2.2) * (over.burn.length ? 0.6 + 0.8 * burn : 1) * (steam ? STEAM_SIZE : 1));
          (p.material as THREE.MeshStandardMaterial).opacity = 0.55 * much * Math.sin(Math.PI * Math.min(1, age * 1.15));
        });
      }
      for (const pts of spray) {
        const a = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) {
          const age = (ambient * 0.9 + rnd(i, 3)) % 1;
          const ang = rnd(i, 4) * Math.PI * 2;
          const r = 0.1 + age * 0.45;
          a.setXYZ(i, Math.cos(ang) * r, age * 0.5 - age * age * 0.6, Math.sin(ang) * r * 0.6);
        }
        a.needsUpdate = true;
      }
      flyMat.opacity = light.fireflies;
      for (const [k, pts] of flies.entries()) {
        pts.visible = light.fireflies > 0.01;
        if (!pts.visible) continue;
        const a = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) {
          const s = ambient * (0.25 + rnd(i, k) * 0.3);
          a.setXYZ(i, Math.sin(s + i * 2.3) * (0.6 + rnd(i, 7)), Math.sin(s * 1.7 + i) * 0.25, Math.cos(s * 0.8 + i * 1.1) * (0.6 + rnd(i, 8)));
        }
        a.needsUpdate = true;
      }
    },
    dispose() {
      object.removeFromParent();
      for (const d of owned) d.dispose();
    },
  };
}
