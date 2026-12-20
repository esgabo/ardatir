import * as THREE from 'three';
import type { Character, EventDetail, Faction, Lang } from '../data/types';
import type { Armies } from './armies';
import { turnTo } from './attitude';
import { createBeasts } from './beastFigures';
import { t as ui, tr, type UiKey } from '../i18n';
import { attitudeAt, glintAt, headingAt, inFlight, modelAt, onTile, poseHeight, samplePose, strideSeconds, unseenAt } from '../timeline';
import { createGlint, createVeil, UNSEEN, type Veil } from './unseen';
import { beastLayers, beastTrack } from './beastGait';
import { clipLayers, GAIT_PACE, lowered, rideLayers } from './modelClips';
import { createDiorama, groundHeight } from './diorama';
import { framingAt, SET_LOOK } from './framing';
import { createContactShadows, type Spot } from './contact';
import { GRADES, gradeFor, graded } from './grade';
import { cuesBetween, type Walker } from '../sound/cues';
import { heard, scapeAt } from '../sound/scape';
import { dimness, FILL_FROM, fogRange, lightAt } from './lighting';
import { QUALITY, type QualitySettings } from './quality';
import { whenSettled } from './ready';
import { kitAt } from './kitState';
import { revealAt } from './reveal';
import type { createRain } from './rain';
import { lightningAt, rainAt, reducedMotion, stormLit } from './storm';
import { lieDown, lyingAt, lyingMix } from './sleep';
import { createFigure, FIGURE_HEIGHT, setSelected, useModel } from './figure';
import type { ModelInstance } from './models';
import type { SetInstance } from './sets';
import type { Stage } from './stage';
import { disposeTree } from './util';

/**
 * How much wider the view gets per share of the viewport the event card covers. Tuned so the
 * whole tile clears the card, right corner uncropped, at 1280×720, 1440×900 and 1920×1080 with
 * the sidebar open or collapsed (the tightest: 1280×720 open, a 560 px wide free space).
 */

/** An event staged on an isometric low-poly diorama tile with animated characters. */
export function createDioramaStage(
  event: EventDetail,
  characters: Map<string, Character>,
  lang: Lang,
  factions = new Map<string, Faction>(),
  quality: QualitySettings = QUALITY.high,
): Stage {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1b1e26');

  // The air of this place (grade.ts), on top of whatever light `t` asks for.
  const grade = event.grade ? GRADES[event.grade] ?? gradeFor(event.place) : gradeFor(event.place);
  const fog = new THREE.Fog('#1b1e26', 1, 2);
  scene.fog = fog;

  // True isometric: orthographic camera on the (1, 1, 1) diagonal.
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
  camera.position.set(20, 20, 20);
  camera.zoom = 1.1;
  const target = new THREE.Vector3(0, 0, 0);

  // The light follows t (staging.yaml `light`; a fixed day without it): set each frame in update.
  const hemi = new THREE.HemisphereLight('#fff4e0', '#3a3040', 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d0', 2.2);
  sun.position.set(8, 14, 5);
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
  // Wrapped close around the tile: every texel the map spends outside it is softness lost.
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 60 });
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  // The soft second light that keeps a night scene readable (lighting.ts `fill`). It casts no
  // shadow: one shadow map is all a phone should pay for, and a second set of shadows crossing
  // the sun's would read as two suns rather than as a lamp beside the case.
  const fill = new THREE.DirectionalLight('#dfe8ff', 0);
  fill.position.set(...FILL_FROM);
  scene.add(fill);

  // Soft darkness where a figure meets the ground (contact.ts): what tells the eye the scale.
  const contact = quality.contactShadows ? createContactShadows() : undefined;
  if (contact) scene.add(contact.group);
  const spots: Spot[] = [];
  /** Where the figures at ground level are, for the set's doors. */
  const atGround: THREE.Vector3[] = [];

  const seed = [...event.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
  // The place: its own set when the event has one (built for it, docs/MODELS.md), else the
  // generic tile. Characters stand on whichever `terrain` the ground group holds.
  const diorama = event.set ? new THREE.Group() : createDiorama({ seed });
  if (event.set) { target.y = SET_LOOK; camera.position.y += SET_LOOK; camera.zoom = 1.0; }
  scene.add(diorama);
  let set: SetInstance | undefined;

  // Armies and crowds: small figures in their factions' colours (named characters keep their
  // tracks), in a chunk of their own that only an event with some downloads (below).
  let armies: Armies | undefined;

  // A storm's rain (staging `storm`): in a chunk of its own, as the crowds are.
  let rain: ReturnType<typeof createRain> | undefined;

  // Ponies and horses (staging `beasts`).
  const beasts = event.beasts?.length ? createBeasts(event.beasts, import.meta.env.BASE_URL) : undefined;
  if (beasts) scene.add(beasts.group);

  const figures = new Map<string, THREE.Group>();
  for (const track of event.tracks) {
    const ch = characters.get(track.characterId);
    if (!ch) continue;
    const fig = createFigure(ch);
    figures.set(ch.id, fig);
    scene.add(fig);
  }

  // Who can be heard walking (DESIGN §9.5): the same tracks and the same heights the models use
  // to pace their gaits, so a footstep lands when a foot does.
  const walkers: Walker[] = event.tracks.map((track) => ({
    track,
    height: FIGURE_HEIGHT * (characters.get(track.characterId)?.scale ?? 1),
  }));

  // glTF models (docs/MODELS.md): the placeholder stands until a character's model has loaded,
  // and stays if it can't load. The loader is its own chunk, fetched only when a model is used.
  // Keyed by character for their usual model, and by `<id>#<url>` for each model of a `becomes`
  // list (the trolls' stone). All of a figure's models hang on it; update shows the one t calls for.
  const models = new Map<string, ModelInstance>();
  const variant = (id: string, url: string) => `${id}#${url}`;
  const modelsOf = (id: string) => [...models].filter(([key]) => key === id || key.startsWith(`${id}#`)).map(([, m]) => m);
  let disposed = false;
  // The Ring (#251): a veil for each body that has worn it, and a glint for each who puts it on.
  // Made when first needed, so a scene without it makes nothing.
  const veils = new Map<THREE.Object3D, Veil>();
  const glints = new Map<string, THREE.Sprite>();
  const veilOf = (body: THREE.Object3D): Veil => {
    let veil = veils.get(body);
    if (!veil) veils.set(body, veil = createVeil(body));
    return veil;
  };
  const glintOf = (id: string): THREE.Sprite => {
    let sprite = glints.get(id);
    if (!sprite) {
      sprite = createGlint();
      glints.set(id, sprite);
      scene.add(sprite);
    }
    return sprite;
  };
  // Whose veil and glint are compiled behind the loading card, so the first fade doesn't hitch.
  const wearers = event.tracks.filter((tr) => figures.has(tr.characterId) && tr.keyframes.some((k) => k.unseen));
  const rehearse = (): (() => void) => {
    const worn = wearers.flatMap((tr) => {
      glintOf(tr.characterId).visible = false;
      const mine = modelsOf(tr.characterId).map((m) => m.object);
      // No model: the placeholder is what will fade (as it does between the variants of a figure
      // that has no usual model).
      const placeholder = figures.get(tr.characterId)!.getObjectByName('placeholder');
      const bodies = placeholder ? [...mine, placeholder] : mine;
      return bodies.map((body) => {
        const veil = veilOf(body);
        const was = veil.amount;
        veil.set(1);
        return { veil, was };
      });
    });
    return () => { for (const { veil, was } of worn) veil.set(was); };
  };
  const wanted = event.tracks
    .flatMap((tr) => [
      { ch: characters.get(tr.characterId), key: tr.characterId, url: tr.model ?? characters.get(tr.characterId)?.model },
      ...[...new Set((tr.becomes ?? []).flatMap((b) => b.model ?? []))]
        .map((url) => ({ ch: characters.get(tr.characterId), key: variant(tr.characterId, url), url })),
    ])
    .filter((w): w is { ch: Character; key: string; url: string } => !!w.ch && !!w.url);
  // Who rides a beast on foot: their models take their rig's riding clips (src/data/ride.ts),
  // and the walk in them follows the beast's.
  const mounts = new Map((event.beasts ?? []).filter((b) => b.ride && b.rider).map((b) => [b.rider!, { beast: b, track: beastTrack(b) }]));
  // What is fetched behind the first frame: the stage's `ready` waits for all of it, and `loads`
  // names each file for the loading card.
  const pending: Promise<unknown>[] = [];
  const loads = new Map<string, Promise<void>>();
  for (const [src, loaded] of beasts?.loads ?? []) {
    pending.push(loaded);
    loads.set(src, loaded);
  }
  if (event.armies?.length) {
    // Only a battle flies banners. Creatures are drawn as soon as the code is here, people once
    // their file is too.
    const code = import('./armies').then((A) => {
      if (disposed) return;
      armies = A.createArmies(event.armies!, factions, diorama, seed, { banners: !!event.sides, seconds: event.durationSeconds });
      scene.add(armies.group);
    }).catch((e) => console.warn('the crowd code did not load; the crowds are not drawn', e));
    pending.push(code);
    if (event.crowd) {
      const url = import.meta.env.BASE_URL + event.crowd;
      const loaded = Promise.all([import('./models'), import('./crowd'), code])
        .then(async ([M, C]) => { const root = await M.loadScene(url); if (!disposed) armies?.dress(C.parseCrowd(root)); })
        .catch((e) => { console.warn(`the crowd figures (${url}) did not load; the crowds are not drawn`, e); });
      pending.push(loaded);
      loads.set(event.crowd, whenSettled([loaded]));
    }
  }
  if (event.set) {
    const url = import.meta.env.BASE_URL + event.set;
    const loaded = import('./sets').then((S) => S.loadSet(url, quality)).then((inst) => {
      if (disposed) { inst.dispose(); return; }
      set = inst;
      diorama.add(inst.object);
    }).catch((e) => {
      console.warn(`set ${url} did not load; using the generic tile`, e);
      if (!disposed) diorama.add(createDiorama({ seed }));
    });
    pending.push(loaded);
    loads.set(event.set, whenSettled([loaded]));
  }
  if (event.storm) {
    const { storm } = event;
    // The streaks land on the ground, so they are laid once the tile is there.
    pending.push(Promise.all([import('./rain'), whenSettled([...pending])]).then(([R]) => {
      if (disposed) return;
      rain = R.createRain(storm, quality.rainStreaks, (x, z) => groundHeight(diorama, x, z));
      scene.add(rain.object);
    }).catch((e) => console.warn('the rain did not load; the storm is dry', e)));
  }
  if (wanted.length) {
    const loader = import('./models');
    // The loader keeps one promise per URL, so this asks for nothing twice.
    for (const url of [...wanted.map((w) => w.url), ...[...mounts.values()].map((m) => m.beast.ride!)]) {
      loads.set(url, whenSettled([loader.then((M) => M.loadModel(import.meta.env.BASE_URL + url))]));
    }
    pending.push(loader.then((M) => Promise.all(wanted.map(async ({ ch, key, url }) => {
      try {
        const rides = mounts.get(ch.id)?.beast.ride;
        const [own, ride] = await Promise.all([
          M.loadModel(import.meta.env.BASE_URL + url),
          // Without them the rider sits.
          rides ? M.loadModel(import.meta.env.BASE_URL + rides).catch((e) => { console.warn(`riding clips ${rides} did not load`, e); return undefined; }) : undefined,
        ]);
        const model = ride ? { ...own, clips: [...own.clips, ...M.rideClips(own, ride)] } : own;
        const fig = figures.get(ch.id);
        if (disposed || !fig || models.has(key)) return;
        const inst = M.instantiate(model, FIGURE_HEIGHT * (ch.scale ?? 1));
        if (key !== ch.id) inst.object.visible = false;
        // A variant never takes the placeholder's place: a figure with no usual model wears it
        // between its variants.
        if (key === ch.id) useModel(fig, inst.object);
        else fig.add(inst.object);
        models.set(key, inst);
      } catch (e) {
        console.warn(`model for ${ch.id} (${url}) did not load; keeping the placeholder`, e);
      }
    }))).catch((e) => { console.warn('the model loader did not load; keeping the placeholders', e); }));
  }

  return {
    scene, camera, target,
    ready: whenSettled(pending),
    loads,
    ...wearers.length ? { rehearse } : {},

    update(t, ambient, eventSeconds = event.durationSeconds, secondsAt = (u: number) => u * eventSeconds) {
      // Reduced motion damps a flash and keeps the lightning away (scene/storm.ts).
      const calm = reducedMotion();
      const light = stormLit(graded(lightAt(event.light, t, calm), grade), event.storm, t, secondsAt, calm);
      rain?.update(rainAt(event.storm, t), ambient, calm ? 0 : lightningAt(event.storm, t, secondsAt), calm);
      sun.color.set(light.sun);
      sun.intensity = light.sunIntensity;
      sun.position.set(...light.sunFrom);
      hemi.color.set(light.sky);
      hemi.groundColor.set(light.ground);
      hemi.intensity = light.hemiIntensity;
      fill.color.set(light.fill);
      fill.intensity = light.fillIntensity;
      (scene.background as THREE.Color).set(light.background);
      fog.color.set(light.fog);
      [fog.near, fog.far] = fogRange(light.fogDepth);
      armies?.update(t, ambient, dimness(light));
      spots.length = 0;
      atGround.length = 0;
      const ground = (x: number, z: number) => groundHeight(diorama, x, z);
      for (const track of event.tracks) {
        const fig = figures.get(track.characterId);
        if (!fig) continue;
        const pose = samplePose(track, t);
        fig.visible = onTile(pose);
        // `becomes` says which model stands for them at t (a troll caught by the dawn). A variant
        // that didn't load leaves the usual one on rather than nothing showing.
        const url = modelAt(track, t);
        const shown = (url ? models.get(variant(track.characterId, url)) : undefined) ?? models.get(track.characterId);
        const placeholder = fig.getObjectByName('placeholder');
        if (track.becomes) {
          for (const m of modelsOf(track.characterId)) m.object.visible = m === shown;
          if (placeholder) placeholder.visible = !shown;
        }
        // A model with clips plays them from t (cross-faded at changes, feet paced by the ground
        // covered); without, the placeholder's bob and crouch stand in.
        const model = fig.visible ? shown : undefined;
        let clip: string | undefined;
        if (model) {
          const height = FIGURE_HEIGHT * (characters.get(track.characterId)?.scale ?? 1);
          const strides = strideSeconds(track, t, eventSeconds, (a) => (GAIT_PACE[a] ?? 0) * height);
          const layers = clipLayers(lyingMix(track, t, eventSeconds), eventSeconds, t, strides);
          // Whoever is riding takes the walk from their beast, however the ride was written.
          const mount = layers.some((l) => l.action === 'ride') ? mounts.get(track.characterId) : undefined;
          clip = model.play(mount ? rideLayers(layers, beastLayers(mount.beast, t, eventSeconds, mount.track).gait) : layers);
        }
        const bob = pose.moving && !pose.aloft && !clip ? Math.abs(Math.sin(ambient * (pose.action === 'run' ? 14 : 8))) * 0.05 : 0;
        // The ground under the figure, plus whatever the staging says they are standing on: a log
        // by the fire, a bench, a doorstep (`Keyframe.y`). The terrain runs under those, so
        // without it a seated troll is buried in his log to the waist. In the air it is a
        // straight line instead (`poseHeight`).
        const feet = poseHeight(pose, ground);
        fig.position.set(pose.x, feet + bob, pose.z);
        turnTo(fig, headingAt(track, t, eventSeconds), attitudeAt(track, t), FIGURE_HEIGHT * (characters.get(track.characterId)?.scale ?? 1));
        fig.scale.y = lowered(pose.action, model?.clips) ? 0.75 : 1;
        // Whatever stands for the figure lies down (asleep, or laid out), unless a model's own clip does it.
        const body = shown?.object ?? placeholder;
        if (body) {
          lieDown(body, lyingAt(track, t, eventSeconds, shown?.clips), FIGURE_HEIGHT * (characters.get(track.characterId)?.scale ?? 1));
        }
        const unseen = unseenAt(track, t, eventSeconds);
        if (body && (unseen > 0 || veils.has(body))) veilOf(body).set(unseen);
        const glint = fig.visible ? glintAt(track, t, eventSeconds) : 0;
        const sprite = glint > 0 ? glintOf(track.characterId) : glints.get(track.characterId);
        if (sprite) {
          sprite.visible = glint > 0; // costs a draw only while it shines
          if (glint > 0 && body) sprite.userData.shine(glint, body, FIGURE_HEIGHT * (characters.get(track.characterId)?.scale ?? 1));
        }
        // Flying, or riding one who is: nothing of theirs touches the ground or a door.
        if (fig.visible) {
          const strength = 1 - (1 - UNSEEN.contact) * unseen;
          const height = FIGURE_HEIGHT * (characters.get(track.characterId)?.scale ?? 1);
          if (!pose.aloft) {
            atGround.push(fig.position);
            spots.push({ x: pose.x, y: feet, z: pose.z, radius: height * 0.38, strength });
          } else if (inFlight(pose.action)) {
            // A flier's dark stays on the ground and shrinks to nothing a figure's height up:
            // higher than that the sun's shadow alone says where it is.
            const below = ground(pose.x, pose.z);
            const near = 1 - Math.max(0, feet - below) / height;
            if (near > 0) spots.push({ x: pose.x, y: below, z: pose.z, radius: height * 0.38 * near, strength });
          }
        }
      }
      beasts?.update(t, eventSeconds, ground, spots, atGround);
      // Dark under the feet whatever the hour: strongest in full sun, never gone at night.
      contact?.update(spots, 0.3 + 0.32 * Math.min(1, light.sunIntensity / 2.3));
      set?.update(light, ambient, atGround, revealAt(event.reveal, t), kitAt(event.kit, t));
    },

    sound(from, to, eventSeconds) {
      // The scape wants the hour, and the hour is `lamps` in the light the staging asks for; the
      // grade tints light and does not touch it, so the ungraded light is the honest input.
      return {
        layers: heard(scapeAt(event.place, event.scape, to), lightAt(event.light, to)),
        cues: cuesBetween(event.sound, walkers, from, to, eventSeconds, (a, h) => (GAIT_PACE[a] ?? 0) * h),
      };
    },

    pick(ray) {
      const hit = ray.intersectObjects([...figures.values()], true)[0];
      let o: THREE.Object3D | null = hit?.object ?? null;
      while (o && !o.userData.characterId) o = o.parent;
      return (o?.userData.characterId as string | undefined) ?? null;
    },

    select(id) {
      for (const [cid, fig] of figures) setSelected(fig, cid === id);
    },

    focus(id) {
      const fig = figures.get(id);
      return fig?.visible ? fig.position.clone().setY(fig.position.y + FIGURE_HEIGHT * 0.5) : null;
    },

    framing(t) {
      return framingAt(event.camera, t);
    },

    info(id, t) {
      const ch = characters.get(id);
      const track = event.tracks.find((k) => k.characterId === id);
      if (!ch || !track) return null;
      return {
        title: tr(ch.name, lang),
        subtitle: ui(`kind_${ch.kind}` as UiKey, lang) || ch.kind,
        body: tr(ch.summary, lang),
        thought: tr(samplePose(track, t).thought, lang) || undefined,
      };
    },

    resize(w, h) {
      const aspect = w / h;
      Object.assign(camera, { left: -9 * aspect, right: 9 * aspect, top: 9, bottom: -9 });
      camera.updateProjectionMatrix();
    },

    dispose() {
      disposed = true;
      contact?.dispose();
      beasts?.dispose();
      rain?.dispose();
      rain?.object.removeFromParent();
      set?.dispose(); // shares geometry with the loader's cache: out before the scene is freed
      for (const veil of veils.values()) veil.dispose();
      for (const glint of glints.values()) glint.material.map?.dispose();
      // Models share geometry with the loader's cache: take them out so the next visit reuses it.
      for (const m of models.values()) { m.dispose(); m.object.removeFromParent(); }
      disposeTree(scene);
    },
  };
}
