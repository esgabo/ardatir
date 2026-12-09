// The world stage (docs/DESIGN.md §2, World): a map of one age's lands, read from above and from
// the south, north at the top. The land is built in code from the geography (mapTerrain.ts) and
// the places stand on it as pins at their coordinates (docs/MAP.md); nothing here is a model.
//
// An atlas year has no clock: the stage is the same at every `t`, and the only things that move are
// the camera the visitor pans and zooms (the app's, never ours) and the pulse of the place the view
// was framed on. An arc's telling (`telling`, #140) is the same stage on the event machinery: its
// roads paint themselves between their `from` and `to`, its scenes light at their `t`, and the view
// is the arc's authored camera, all pure functions of `t`. Regions are named whatever the zoom; single places only once
// the view has come in (mapView.ts), so a hundred names are never a wall of text.

import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { tr } from '../i18n';
import type { ArcScene, CameraKey, EventSummary, HostMark, Lang, MapGeography, Place, Road as ArcRoad } from '../data/types';
import { scopeBounds, strandOf, strands, strandSlot, type Scope } from '../worldScope';
import { diamondLit, legPaint, litScenes, roadPaint, type HostDraw } from '../telling';
import { framingAt, framingWidth, MAP_HALF_HEIGHT, MAP_VIEW, mapZoomFor, type Framing } from './framing';
import { buildMark, hostLook, hostTrail, markRadiusPx, trailLength, trailWidth, SWARM_REACH } from './hostMarks';
import type { PlaceXZ } from './hosts';
import { albedoFor, LIGHT, MAP_PALETTE, PALETTES, type PaletteId } from './mapPalette';
import { boundsOf, buildTerrain, forestTrees, heightAt, terrainSteps, type Terrain } from './mapTerrain';
import type { LinePoint } from '../data/geometry';
import { alongCourse, behindAny, breakName, clusterMarks, courseOutline, clearSpots, crossesRoad, focusFraming, furtherSpots, isRegion, listPlace, mapPoint, namesShown, nameSpots, offRoads, onScreen, onScreenRuns, onWater, orderSpots, placeNames, regionNamed, regionWeight, pinScale, riverPx, ROAD_DASHES, roadStyles, scopeFraming, seaSpots, slideOntoMap, spreadMarks, tagSpots, wholeMapFraming, type NameBox, type ScreenRect, type Stroke } from './mapView';
import { QUALITY, type QualitySettings } from './quality';
import { roadStrip, samplePath, smoothPath, thinLine } from './roads';
import { onceInSlices } from './slices';
import type { Stage } from './stage';
import { disposeTree } from './util';

/** The terrain does not change with the language or the focus, so a stage rebuilt for either reuses it. */
const terrains = new Map<string, Terrain>();

const terrainKey = (geo: MapGeography, cell: number, palette: PaletteId) => `${geo.id}:${cell}:${palette}`;

/** Terrains being built a slice at a time. */
const building = new Map<string, Promise<Terrain | undefined>>();

/** The terrain for a map at a cell in a palette (built once per visit: it is the one slow thing here). */
function terrainFor(geo: MapGeography, cell: number, palette: PaletteId): Terrain {
  const key = terrainKey(geo, cell, palette);
  let t = terrains.get(key);
  if (!t) { t = buildTerrain(geo, { cell, palette: PALETTES[palette] }); terrains.set(key, t); }
  return t;
}

/**
 * Build a map's terrain ahead of its stage, a slice at a time, so the loading card can come up and
 * draw meanwhile (docs/DESIGN.md §3.7). False when it was dropped before it was done. `unwanted`
 * says that no load wants this map any more: until then a build is kept, and a load that overtakes
 * another for the same map (a language change) waits for it rather than starting again.
 */
export async function prepareTerrain(geo: MapGeography, quality: QualitySettings, unwanted: () => boolean, palette: PaletteId = MAP_PALETTE): Promise<boolean> {
  const key = terrainKey(geo, quality.mapCell, palette);
  if (terrains.has(key)) return true;
  const built = await onceInSlices(building, key, () => terrainSteps(geo, { cell: quality.mapCell, palette: PALETTES[palette] }), { cancelled: unwanted });
  if (built) terrains.set(key, built);
  return !!built;
}

export interface WorldOptions {
  places: readonly Place[];
  lang: Lang;
  /** A place to frame the view on and to mark: a region or a single place. */
  focus?: string;
  quality?: QualitySettings;
  /** The colours it is drawn in; the site's own (mapPalette.ts) when absent. */
  palette?: PaletteId;
  /** What the year puts on the map: roads and the diamonds of its scenes (worldScope.ts). Nothing, when there is no year. */
  scope?: Scope;
  /** The scenes the diamonds stand for, to say their titles and whether they can be watched. */
  events?: readonly Pick<EventSummary, 'id' | 'title' | 'stage' | 'place'>[];
  /** Where a scene opens: a plain in-site link, so Back returns to the map. */
  href?: (eventId: string) => string;
  /** How far down the screen the card's foot reaches now (px), so the year's markers are framed below it; absent, a card's usual size. */
  cardBottom?: () => number;
  /** Parts of the screen that cover the map (a telling's caption and transport), in viewport pixels: a name drawn behind one waits. */
  keepClear?: () => readonly ScreenRect[];
  /**
   * An arc's telling: when each road paints (`scope.roads` are drawn only as far as `roadPaint` says),
   * when each scene lights, and the shot the author framed at each `t`. Without it the stage is an atlas year.
   */
  telling?: { roads: readonly ArcRoad[]; scenes: readonly ArcScene[]; camera?: readonly CameraKey[] };
  /** A visitor pressed a diamond (to open a scene, or its list): a telling pauses. */
  onOpen?: () => void;
  /** The hosts of an arc's telling, each drawn as its mark where `hostAt` says it is (#141). */
  hosts?: readonly HostDraw[];
}

/** The small print at the foot of the page, in pixels: the map is centred above it. */
const FOOT_PX = 40;
/** The room kept between the card's foot and the northernmost marker when a view slides: a diamond and its name, in pixels. */
const CARD_GAP = 56;
/** How much taller than itself a name counts when kept off roads, in pixels: strands lie side by side beyond a road's own line. */
const ROAD_ROOM = 14;
/** When roads leave a place's name fewer usual spots than this, it is offered further ones (`furtherSpots`). */
const FEW_SPOTS = 6;
/** How much further than its drawn width a place's name keeps off a road's ribbon, in pixels: the view is fitted on a grid. */
const NAME_SLACK = 2;
/** Trees are drawn once a map unit is this many pixels across: any further out they are a shimmer, not a wood. */
const TREES_FROM_PX = 6;
/** How much a sea's name matters: less than a place the year is about, more than a place it only passes. */
const SEA_RANK = 5;
/** What a diamond of several scenes says it holds (the number goes before it). */
const SCENES = { en: 'scenes', es: 'escenas' };
/** What a mark that gathers several places says it holds. */
const CLUSTER = { en: '{n} scenes in {m} places', es: '{n} escenas en {m} lugares' };
/** How near (px) a place's diamond is to another with more scenes before the two, and any third, are drawn as one. */
const CLUSTER_REACH = 26;
/** The grid the view is snapped to before the names are fitted, in pixels: half of it each, panned and zoomed, is the most a name can be out. */
const FIT_STEP_PX = 4;
/** The step in scale, as a logarithm (about a twentieth), within which a sea's room for its name is not asked again. */
const WET_STEP = 0.05;
/** How far off the screen a pin, a mark or a stretch of road can still bear on a name on it, in pixels. */
const NEAR_PX = 120;
/** How far from its own point a long place's name may slide along its course, in pixels. */
const COURSE_REACH = 240;
/** A list's width before it has been laid out, in pixels. */
const LIST_WIDTH = 220;

/** A road's ribbon and a strand's gap, in screen pixels: constant whatever the zoom. */
const ROAD_PX = { told: 4.5, untold: 2.5, strand: 6, casing: 1.5 };
/** How finely a road's ribbon follows the land, and how far above it it lies, in map units. */
const ROAD_STEP = 1.2, ROAD_LIFT = 0.15;
/** How far a road's line may be straightened for the names to keep off, in map units: two pixels on a battle's close shot. */
const ROAD_THIN = 0.02;
/** How far the foot of a name stands above its place's diamond centre, in pixels: the diamond's half, the gap names keep, and a little over. */
const DIAMOND_LIFT = 17;
/** How high above the ground a diamond stands, in map units; a name lifted off its diamond stands there too. */
const DIAMOND_UP = 0.5;
/** Diamonds nearer than this (px) are parted: about the width of one, so a mouse can aim at either. */
const DIAMOND_APART = 24;
/** The most vertices one host's mark may have (a swarm of 21 specks and their halos is some 760): a mark is cut off, never overruns its buffer. */
const MARK_VERTICES = 1500;
/** How high a flight floats above its shadow, in screen pixels, whatever the zoom. */
const FLIGHT_LIFT_PX = 16;
/** Host names are shown only while the view holds less ground than this across, in map units. */
const HOST_NAMES_BELOW = 70;
/** How far a host moves on the screen before the names are fitted again, in pixels. */
const TAG_STEP_PX = 8;
/** About how wide a host's name draws before it has been measured: its chip, and the serif's average letter. */
const tagWidthGuess = (lines: readonly string[]): number => 14 + Math.max(...lines.map((l) => l.length)) * 5.4;
/** How tall a host's name draws, in one line and in two, in pixels. */
const TAG_HEIGHT = [18, 30];
/**
 * How much further than their drawn width a host's name keeps off every road and tail, in pixels: the hosts are
 * fitted on a grid (`TAG_STEP_PX`), so a name and what it clears can be that far out until the next fit.
 */
const TAG_SLACK = TAG_STEP_PX / 2;
/** Further from a host than this, in pixels, nothing can lie under its name: its mark, the furthest spot and half its width. */
const TAG_REACH_PX = 280;
/** How many pieces a leg of a host's tail is cut into, so the width it keeps off thins with the band. */
const TAIL_PIECES = 4;

export function createWorldStage(geo: MapGeography, opts: WorldOptions): Stage {
  const { places, lang, quality = QUALITY.high, palette: paletteId = MAP_PALETTE } = opts;
  const palette = PALETTES[paletteId];
  /** The rim under every host's mark, so it reads on any ground. */
  const haloColour = new THREE.Color(palette.hostHalo);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.background);

  // Orthographic, north-up, from the south and above (framing.ts): never rotated.
  const camera = new THREE.OrthographicCamera(-MAP_HALF_HEIGHT, MAP_HALF_HEIGHT, MAP_HALF_HEIGHT, -MAP_HALF_HEIGHT, 1, 900);
  const DISTANCE = 300;
  const focusPlace = opts.focus ? places.find((x) => x.id === opts.focus) : undefined;
  const focusAt = focusPlace && mapPoint(focusPlace, geo.id);
  // A place is framed the same on every screen. Otherwise the year's own road and scenes, kept clear
  // of the card; with none to tell, the whole map, which leaves the card room on a wide screen.
  const bounds = opts.scope && scopeBounds(opts.scope);
  const authored = opts.telling?.camera?.length ? opts.telling.camera : undefined;
  const slab = boundsOf(geo);
  const shotAt = (aspect: number, view: { w: number; h: number }, t = 0): Framing => {
    // A tall screen holds more ground north of a shot than the map has: each kind of shot slides over it,
    // as far as what it is about stays clear of the card (slideOntoMap).
    const card = opts.cardBottom?.() ?? 0.18 * view.h;
    const fit = (shot: Framing, keep: { z: number; top: number }) => slideOntoMap(shot, view, slab, { card, foot: FOOT_PX, ...keep });
    if (authored) {
      const shot = framingAt(authored, t)!;
      // A telling's card folds as it plays, so a fixed share of the screen is kept for it: the view must not jump.
      // The promise ends where the map does: a shot reaching north of its edge slides until the edge is under the card.
      const north = Math.max(slab.z0, shot.z - framingWidth(shot, view.w / view.h) / 2);
      return slideOntoMap(shot, view, slab, { z: north, top: 0.18 * view.h, card: 0.18 * view.h, foot: FOOT_PX });
    }
    const top = card + CARD_GAP;
    if (focusAt) return fit(focusFraming(focusAt), { z: focusAt.z - (focusAt.radius ?? 3), top });
    if (bounds) return fit(scopeFraming(bounds, view, opts.cardBottom?.()), { z: bounds.z0, top });
    const whole = wholeMapFraming(geo, aspect);
    // A wide screen's whole map is already composed round its card.
    return view.w < view.h ? fit(whole, { z: slab.z0, top: card }) : whole;
  };
  const shot = shotAt(1.6, { w: 1280, h: 800 });
  const target = new THREE.Vector3(shot.x, 0, shot.z);
  camera.position.set(target.x, MAP_VIEW.y * DISTANCE, target.z + MAP_VIEW.z * DISTANCE);
  camera.zoom = mapZoomFor(shot.width, 1.6);
  camera.lookAt(target);

  // Light from the north-west, as a hillshaded map is lit: the faces that look away from it go dark.
  scene.add(new THREE.HemisphereLight(palette.sky, palette.bounce, LIGHT.hemisphere));
  const sun = new THREE.DirectionalLight(palette.sun, LIGHT.sun);
  sun.position.set(...LIGHT.sunAt);
  scene.add(sun);

  // The land.
  const terrain = terrainFor(geo, quality.mapCell, paletteId);
  const land = new THREE.BufferGeometry();
  land.setAttribute('position', new THREE.BufferAttribute(terrain.positions, 3));
  land.setAttribute('color', new THREE.BufferAttribute(terrain.colors, 3));
  land.computeVertexNormals(); // not indexed: one normal a face, so the faces stay flat
  scene.add(new THREE.Mesh(land, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))); // both sides: a face pulled onto a coast may turn over

  // Trees on the woods: one instanced cone, scattered the same way every time (mapTerrain.ts, forestTrees),
  // painted to show as the palette says under the stage's own lights. Shown once a tree is more than a speck.
  const wood = forestTrees(geo, { max: quality.mapTrees, clear: places.flatMap((p) => { const pt = mapPoint(p, geo.id); return pt && !isRegion(pt) ? [pt] : []; }) });
  let trees: THREE.InstancedMesh | undefined;
  if (wood.length) {
    const cone = new THREE.ConeGeometry(0.32, 0.65, 5, 1, true).translate(0, 0.32, 0);
    const bark = new THREE.MeshLambertMaterial({ flatShading: true });
    bark.color.setRGB(...albedoFor(palette.tree, palette));
    trees = new THREE.InstancedMesh(cone, bark, wood.length);
    trees.name = 'trees';
    trees.frustumCulled = false; // they span the map; the base geometry's sphere is one tree's
    const m = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3(), still = new THREE.Quaternion();
    wood.forEach((t, i) => trees!.setMatrixAt(i, m.compose(at.set(t.x, t.y, t.z), still, size.setScalar(t.size))));
    scene.add(trees);
  }

  // The places: one pin each (a region is named, not pinned), on the ground at its point.
  interface Pin { id: string; x: number; y: number; z: number }
  const pins: Pin[] = [];
  /** A name on the map: `rank` is how much it matters when two want the same room (the focus, then the regions where most happens, then places). */
  const names: { id: string; label: CSS2DObject; region: boolean; reach: number; rank: number; lift: number; marked: boolean; course?: readonly THREE.Vector3[]; width?: number }[] = [];
  const nameOf = (p: Place) => tr(p.name, lang);
  const diamondAt = new Map((opts.scope?.diamonds ?? []).map((d) => [d.place, d]));
  // What the year tells is named whatever the zoom (room permitting): a road of nameless stops tells nobody where it went.
  const named = new Set([...diamondAt.keys(), ...(opts.scope?.roads ?? []).flatMap((r) => r.legs.flatMap((l) => [l.from, l.to]))]);
  for (const p of places) {
    const pt = mapPoint(p, geo.id);
    if (!pt) continue;
    const region = isRegion(pt);
    const y = Math.max(0, heightAt(geo, pt.x, pt.z));
    // A place with scenes is marked by its diamond instead of a pin.
    if (!region && !diamondAt.has(p.id)) pins.push({ id: p.id, x: pt.x, y, z: pt.z });
    const el = document.createElement('div');
    el.className = `world-label${region ? ' region' : ''}${p.id === opts.focus ? ' focus' : ''}`;
    el.textContent = nameOf(p);
    const label = new CSS2DObject(el);
    // A name with a diamond is lifted clear of it, in screen pixels (the diamond is as big at every zoom).
    const lift = diamondAt.has(p.id) ? DIAMOND_LIFT + (region ? 12 : 9) : 0;
    if (lift) el.style.marginTop = `${-lift}px`;
    // A name lifted off a diamond stands at the diamond's own height, so its pixels of lift are the
    // same at every zoom: a tenth of a unit apart came to 6 px on the cleft's close shot, the name
    // touched the diamond and gave way to it, and no name was drawn there (review of #177).
    label.position.set(pt.x, y + (lift ? DIAMOND_UP : region ? 0.4 : 1.9), pt.z);
    label.visible = region || p.id === opts.focus;
    scene.add(label);
    const reach = pt.radius ?? (pt.line ? Math.hypot(pt.line[pt.line.length - 1][0] - pt.line[0][0], pt.line[pt.line.length - 1][1] - pt.line[0][1]) / 2 : 0);
    const rank = p.id === opts.focus ? 1e6 : region ? 100 + regionWeight(pt, places, opts.events ?? [], geo.id) + Math.min(reach, 99) / 100 : named.has(p.id) ? 10 : 0;
    names.push({ id: p.id, label, region, reach, rank, lift, marked: named.has(p.id),
      // A long place's course laid on the land once: asking the ground its height at every fit is what costs.
      course: pt.line?.map(([x, z]) => new THREE.Vector3(x, Math.max(0, heightAt(geo, x, z)) + (lift ? DIAMOND_UP : 0.4), z)) });
  }

  // The seas, by the geography's own names: each is written wherever on its water the view has room for it.
  const seas = geo.seas.filter((f) => f.name && f.points).map((f) => {
    const el = document.createElement('div');
    el.className = 'world-label sea';
    el.textContent = tr(f.name!, lang);
    const label = new CSS2DObject(el);
    const xs = f.points!.map((p) => p[0]), zs = f.points!.map((p) => p[1]);
    const spots = seaSpots(f.points!, Math.max(1, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 40));
    label.visible = false;
    scene.add(label);
    // Which spots hold the whole name on water depends on the zoom and not on where the view looks, so it is kept.
    return { id: `sea:${f.id}`, outline: f.points!, label, spots, width: undefined as number | undefined, wet: { at: '', spots: new Map<number, boolean>() } };
  });

  // A small faceted stud, not a spike: a map's town is a dot.
  const pinGeo = new THREE.CylinderGeometry(0.32, 0.46, 0.5, 6);
  pinGeo.translate(0, 0.25, 0); // its foot on the ground
  const pinMesh = new THREE.InstancedMesh(pinGeo, new THREE.MeshLambertMaterial({ color: palette.pin, flatShading: true }), Math.max(pins.length, 1));
  pinMesh.name = 'pins';
  pinMesh.renderOrder = 0.7; // over the rivers
  pinMesh.count = pins.length;
  pinMesh.frustumCulled = false; // the instances span the map; the base geometry's sphere is one pin's
  scene.add(pinMesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
  let pinsAt = NaN;
  const placePins = (scale: number) => {
    if (scale === pinsAt) return;
    pinsAt = scale;
    s.setScalar(scale);
    pins.forEach((p, i) => pinMesh.setMatrixAt(i, m.compose(pos.set(p.x, p.y, p.z), q, s)));
    pinMesh.instanceMatrix.needsUpdate = true;
  };

  // The place the view was framed on: a gold ring that breathes, on the ground at its centre.
  const focusPoint = focusAt;
  const ringGeometry = (thickness: number) => new THREE.RingGeometry(1 - thickness, 1, 48).rotateX(-Math.PI / 2);
  let ringThickness = 0.1;
  const ring = new THREE.Mesh(
    ringGeometry(ringThickness),
    new THREE.MeshBasicMaterial({ color: palette.names.focus, transparent: true, opacity: 0.9, depthTest: false }),
  );
  ring.renderOrder = 2;
  // A long place is outlined along its course instead, so the line clears its own name.
  const outline = focusPoint?.line ? courseOutline(focusPoint.line, Math.max((focusPoint.width ?? 0) / 2, 1.5)) : undefined;
  ring.visible = !!focusPoint && !outline;
  if (focusPoint) ring.position.set(focusPoint.x, Math.max(0, heightAt(geo, focusPoint.x, focusPoint.z)) + 0.1, focusPoint.z);
  scene.add(ring);
  // The outline as a ribbon a few pixels wide lying on the ground, rebuilt when the zoom changes its width.
  const ribbon = (thickness: number): THREE.BufferGeometry => {
    const pts = outline!, pos: number[] = [];
    const at = (x: number, z: number) => Math.max(0, heightAt(geo, x, z)) + 0.1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = (-(b[1] - a[1]) / len) * thickness / 2, nz = ((b[0] - a[0]) / len) * thickness / 2;
      const q = [[a[0] - nx, a[1] - nz], [a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz]];
      for (const k of [0, 1, 2, 0, 2, 3]) pos.push(q[k][0], at(q[k][0], q[k][1]), q[k][1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  };
  const course = outline && new THREE.Mesh(ribbon(0.3), new THREE.MeshBasicMaterial({ color: palette.names.focus, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
  if (course) { course.renderOrder = 2; scene.add(course); }
  let courseThickness = 0.3;

  // The rivers, from the geography: one ribbon of them all, a few pixels wide however far in the view
  // is, over the land and under the roads. Drawn without the depth test, as a map's rivers are read.
  const courses = geo.rivers.filter((r) => (r.points?.length ?? 0) >= 2).map((r) => {
    const path = smoothPath(r.points!, 6);
    return { path, length: path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0) };
  });
  const rivers = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: palette.river, depthTest: false, side: THREE.DoubleSide }));
  rivers.name = 'rivers';
  rivers.renderOrder = 0.5;
  rivers.frustumCulled = false;
  scene.add(rivers);
  let riversAt = NaN;
  const layRivers = (pxPerUnit: number) => {
    const step = Math.round(Math.log2(pxPerUnit) * 4);
    if (step === riversAt) return;
    riversAt = step;
    const at = Math.pow(2, step / 4);
    const positions = courses.flatMap(({ path, length }) => roadStrip(path, { width: riverPx(length, at) / at, offset: 0, step: 1.2, heightAt: (x, z) => heightAt(geo, x, z) }));
    rivers.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    rivers.geometry = g;
  };

  // The roads of the year: one colour a journey, a told leg full and a plain one thin, strands side
  // by side where roads share a leg. Ribbons a few pixels wide however far in the view is, so they
  // are rebuilt when the zoom has moved a step (the same way the focus outline is).
  const roads = opts.scope?.roads ?? [];
  const styles = roadStyles(roads, palette.roads);
  const shared = new Map(strands(roads).map((x) => [x.key, x]));
  const roadMeshes = roads.map((road, i) => {
    const mat = (opacity: number) => new THREE.MeshBasicMaterial({ color: styles[i].colour, transparent: true, opacity, depthTest: false, side: THREE.DoubleSide });
    const make = (told: boolean) => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat(told ? 0.95 : 0.6));
      mesh.name = 'road';
      mesh.renderOrder = 1;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    return { road, told: make(true), untold: make(false) };
  });
  // The casing under them, all roads' together and laid before any fill, so strands side by side are parted by it and none covers another.
  const casing = (told: boolean) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: palette.casing, transparent: true, opacity: told ? 0.9 : 0.5, depthTest: false, side: THREE.DoubleSide }));
    mesh.name = 'road-casing';
    mesh.renderOrder = 0.9;
    mesh.frustumCulled = false;
    if (roads.length) scene.add(mesh);
    return mesh;
  };
  const casings = { told: casing(true), untold: casing(false) };
  const relay = (mesh: THREE.Mesh, positions: number[]) => {
    mesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    mesh.geometry = g;
  };
  let roadsAt = '';
  const windows = new Map((opts.telling?.roads ?? []).map((r) => [r.journey, r]));
  const layRoads = (pxPerUnit: number, t: number) => {
    const step = Math.round(Math.log2(pxPerUnit) * 4); // a step is about a fifth: a road's width is within a tenth of what it should be
    // How far each road is painted: a telling's roads are drawn as far as they have got, the atlas's whole. A six-hundredth of a road is under a pixel.
    const paints = roadMeshes.map(({ road }) => { const w = windows.get(road.id); return w ? Math.round(roadPaint(w, t) * 600) / 600 : 1; });
    const key = `${step}|${paints.join(',')}`;
    if (key === roadsAt) return;
    roadsAt = key;
    const px = 1 / Math.pow(2, step / 4);
    const ground = (x: number, z: number) => heightAt(geo, x, z);
    const under = { told: [] as number[], untold: [] as number[] };
    roadMeshes.forEach(({ road, told, untold }, r) => {
      const lay = { told: [] as number[], untold: [] as number[] };
      const done = legPaint(road.legs, paints[r]);
      // A patterned road is dashed in its own colour; the casing under it runs on unbroken.
      const { pattern } = styles[r];
      const dashes = pattern === 'solid' ? undefined : { on: ROAD_DASHES[pattern].on * px, off: ROAD_DASHES[pattern].off * px };
      for (const [i, leg] of road.legs.entries()) {
        if (done[i] <= 0) continue;
        const strand = shared.get(strandOf(leg))!;
        // A strand's slots are counted from one way of walking it, so a leg walked the other way is turned over to land on the same side.
        const flip = leg.from < leg.to ? 1 : -1;
        const slot = strandSlot(strand.journeys.length, strand.journeys.indexOf(road.id)) * flip;
        const key = leg.told ? 'told' : 'untold';
        const strip = { offset: slot * ROAD_PX.strand * px, step: ROAD_STEP, lift: ROAD_LIFT, heightAt: ground, until: done[i] };
        lay[key].push(...roadStrip(leg.path, { ...strip, width: ROAD_PX[key] * px, dashes }));
        under[key].push(...roadStrip(leg.path, { ...strip, width: (ROAD_PX[key] + 2 * ROAD_PX.casing) * px }));
      }
      relay(told, lay.told);
      relay(untold, lay.untold);
    });
    relay(casings.told, under.told);
    relay(casings.untold, under.untold);
  };

  // Each leg exactly where its ribbon runs, for the names to keep off (the same samples and lift as the ribbon:
  // a road over a range is drawn a long way up the screen from the straight line between its stops, and a close
  // shot of a battle is a hundred pixels to the unit), with half the width it is drawn with, its casing and its
  // strand's step aside: no name, a place's, a sea's or a host's, stands on that. Only projected at each fit.
  const laid = roads.flatMap((r) => r.legs.map((l) => {
    const strand = shared.get(strandOf(l))!;
    const aside = Math.abs(strandSlot(strand.journeys.length, strand.journeys.indexOf(r.id))) * ROAD_PX.strand;
    return {
      points: thinLine(samplePath(l.path, ROAD_STEP).map(({ x, z }) => new THREE.Vector3(x, Math.max(0, heightAt(geo, x, z)) + ROAD_LIFT, z)), ROAD_THIN),
      half: aside + ROAD_PX[l.told ? 'told' : 'untold'] / 2 + ROAD_PX.casing,
    };
  }));
  /** The ribbons that reach into a part of the screen, as `lens` sees them, each `slack` pixels wider to a side. */
  const ribbonsIn = (x0: number, x1: number, y0: number, y1: number, slack: number): Stroke[] => {
    const strokes: Stroke[] = [];
    for (const { points, half } of laid) {
      let a = onto(points[0]);
      for (let k = 1; k < points.length; k++) {
        const b = onto(points[k]);
        const wide = half + slack;
        if (!((a.x < x0 - wide && b.x < x0 - wide) || (a.x > x1 + wide && b.x > x1 + wide) || (a.y < y0 - wide && b.y < y0 - wide) || (a.y > y1 + wide && b.y > y1 + wide))) strokes.push({ a, b, half: wide });
        a = b;
      }
    }
    return strokes;
  };

  // The scenes of the year: a diamond where they stand, filled when one can be watched and hollow
  // when it is only a page. Each is a real link (so Back comes home to the map, and a keyboard or a
  // screen reader can reach it); several at one place are a button that opens their list.
  const titleOf = new Map((opts.events ?? []).map((e) => [e.id, e]));
  const diamonds: CSS2DObject[] = [];
  const diamondPlaces: string[] = [];
  /** Whether each diamond is lit now (a telling), so its class is only touched when that changes. */
  const diamondsLit: boolean[] = [];
  let openList: { list: HTMLElement; button: HTMLElement; wrap: HTMLElement } | undefined;
  const closeList = () => {
    if (!openList) return;
    openList.list.hidden = true;
    openList.button.setAttribute('aria-expanded', 'false');
    openList.wrap.className = openList.wrap.className.replace(' open', '').replace(' up', '');
    openList = undefined;
  };
  /** Where each mark was last drawn on the screen, for its list to open from. */
  const markAt = new Map<HTMLElement, { x: number; y: number }>();
  const onPointerDown = (e: Event) => { if (openList && !openList.wrap.contains(e.target as Node)) closeList(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeList(); };
  if (diamondAt.size) {
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
  }
  const link = (id: string, cls: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.className = cls;
    a.href = opts.href?.(id) ?? '#';
    // Opening a scene pauses the telling; a click that opens it in another tab (ctrl, shift, the middle button) leaves this one playing.
    a.addEventListener('click', (e) => { if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) opts.onOpen?.(); });
    return a;
  };
  const title = (id: string) => { const e = titleOf.get(id); return e ? tr(e.title, lang) : id; };
  const watchable = (id: string) => !!titleOf.get(id)?.stage;
  /** A button that opens a list of scenes, under the name of each place they stand in. */
  const listMark = (wrap: HTMLElement, cls: string, label: string, tip: string, groups: readonly { place: string; events: readonly string[] }[]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-expanded', 'false');
    btn.title = tip;
    btn.append(document.createElement('span'));
    const list = document.createElement('ul');
    list.className = 'wd-list';
    list.hidden = true;
    for (const g of groups) {
      const head = document.createElement('li');
      head.className = 'wd-head';
      head.textContent = g.place;
      list.append(head);
      for (const id of g.events) {
        const li = document.createElement('li');
        const a = link(id, watchable(id) ? 'filled' : 'hollow');
        a.textContent = title(id);
        li.append(a);
        list.append(li);
      }
    }
    btn.addEventListener('click', () => {
      const wasOpen = openList?.list === list;
      closeList();
      if (wasOpen) return;
      list.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      // Above its neighbours while it is open: the renderer orders the diamonds by depth, and a list under the next diamond is unreadable.
      wrap.className += ' open';
      openList = { list, button: btn, wrap };
      const at = markAt.get(wrap);
      if (!at) return;
      const { up, dx } = listPlace(at, list.offsetWidth || LIST_WIDTH, px);
      if (up) wrap.className += ' up';
      list.style.marginLeft = `${Math.round(dx)}px`;
    });
    wrap.append(btn, list);
    return btn;
  };
  const placeName = (id: string) => nameOf(places.find((x) => x.id === id)!);
  for (const d of diamondAt.values()) {
    const wrap = document.createElement('div');
    wrap.className = opts.telling ? 'world-diamond telling' : 'world-diamond';
    // Filled means something there can be watched, here as in the atlas and the sidebar. A telling says whether it has
    // reached a scene another way: dim until its `t`, then full strength with a pulse (CSS, `.telling` / `.lit`).
    const fill = d.watchable ? 'filled' : 'hollow';
    const name = placeName(d.place);
    if (d.events.length === 1) {
      const a = link(d.events[0], `wd-mark ${fill}`);
      a.setAttribute('aria-label', `${name}: ${title(d.events[0])}`);
      a.title = `${name}: ${title(d.events[0])}`;
      a.append(document.createElement('span'));
      wrap.append(a);
    } else {
      listMark(wrap, `wd-mark multi ${fill}`, `${name}: ${d.events.length} ${tr(SCENES, lang)}`, name, [{ place: name, events: d.events }]);
    }
    const o = new CSS2DObject(wrap);
    o.position.set(d.x, Math.max(0, heightAt(geo, d.x, d.z)) + DIAMOND_UP, d.z);
    scene.add(o);
    diamonds.push(o);
    diamondPlaces.push(d.place);
    diamondsLit.push(false);
  }

  // Where diamonds crowd one another, several places are drawn as one mark with the count of their scenes
  // (clusterMarks): made when a view first asks for it, and thrown away by the first view that no longer does.
  const gathered = new Map<string, CSS2DObject>();
  const clusterMark = (members: readonly number[]): CSS2DObject => {
    const key = members.map((i) => diamondPlaces[i]).join(' ');
    let o = gathered.get(key);
    if (o) return o;
    const held = members.map((i) => diamondAt.get(diamondPlaces[i])!);
    const count = held.reduce((n, d) => n + d.events.length, 0);
    const wrap = document.createElement('div');
    wrap.className = 'world-diamond cluster';
    const label = tr(CLUSTER, lang).replace('{n}', String(count)).replace('{m}', String(held.length));
    const btn = listMark(wrap, `wd-mark cluster ${held.some((d) => d.watchable) ? 'filled' : 'hollow'}`, label,
      `${placeName(held[0].place)}: ${label}`, held.map((d) => ({ place: placeName(d.place), events: d.events })));
    const badge = document.createElement('b');
    badge.textContent = String(count);
    btn.append(badge);
    o = new CSS2DObject(wrap);
    o.position.copy(diamonds[members[0]].position); // the seed's own point: a centre between them could be in the sea
    o.visible = false;
    scene.add(o);
    gathered.set(key, o);
    return o;
  };

  // The hosts of a telling: a mark each, rebuilt from `hostLook` every frame into buffers made once (a telling's
  // `t` moves every frame, and a host is a few hundred triangles). Drawn over the roads and the land with the
  // depth test off, like the roads: a map is read, so a host behind a range must still be seen.
  const placeXZ: PlaceXZ = (id) => {
    const p = places.find((x) => x.id === id);
    const pt = p && mapPoint(p, geo.id);
    return pt && { x: pt.x, z: pt.z };
  };
  const ground = (x: number, z: number) => Math.max(0, heightAt(geo, x, z));
  interface MarkMeshRig { mesh: THREE.Mesh; position: THREE.BufferAttribute; shade: THREE.BufferAttribute; material: THREE.MeshBasicMaterial }
  interface HostRig { draw: HostDraw; colour: THREE.Color; seed: number; marks: Map<HostMark, MarkMeshRig>; tag: CSS2DObject; lines: string[]; tagWidth?: number; measured?: boolean; look?: { x: number; z: number; radiusPx: number; lift: number; tail: readonly LinePoint[]; tailed: HostMark[]; named: boolean; swarm: boolean } }
  const rigs: HostRig[] = (opts.hosts ?? []).map((draw, i) => {
    const used = new Set<HostMark>([draw.host.mark, ...draw.host.keyframes.flatMap((k) => (k.mark ? [k.mark] : []))]);
    const marks = new Map<HostMark, MarkMeshRig>();
    for (const mark of used) {
      const geometry = new THREE.BufferGeometry();
      const position = new THREE.BufferAttribute(new Float32Array(MARK_VERTICES * 3), 3);
      const shade = new THREE.BufferAttribute(new Float32Array(MARK_VERTICES * 3), 3);
      position.setUsage(THREE.DynamicDrawUsage);
      shade.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('position', position);
      geometry.setAttribute('color', shade);
      geometry.setDrawRange(0, 0);
      // The colour is in the vertices (the host's, shaded, and the pale halo under it), so the material adds none of its own.
      const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `host:${i}:${mark}`;
      mesh.renderOrder = 3;
      mesh.frustumCulled = false; // the buffer is rewritten every frame, and its bounds are not kept
      mesh.visible = false;
      scene.add(mesh);
      marks.set(mark, { mesh, position, shade, material });
    }
    // Its name, so the reader can tell the goblins from the men: the colours are their banners'.
    const el = document.createElement('div');
    el.className = 'world-host';
    const chip = document.createElement('span');
    chip.className = 'wh-chip';
    chip.style.background = draw.color;
    const text = document.createElement('span');
    const lines = breakName(tr(draw.name, lang));
    text.className = 'wh-name';
    text.textContent = lines.join('\n');
    el.append(chip, text);
    const tag = new CSS2DObject(el);
    tag.visible = false;
    scene.add(tag);
    return { draw, colour: new THREE.Color(draw.color), seed: i + 1, marks, tag, lines };
  });

  /**
   * Lays every host's mark for this `t` at this zoom; says which names want room, with a key that changes only when
   * a name appears or goes, or its mark has moved `TAG_STEP_PX` on the screen. The places the names are fitted at are
   * snapped to that step, so the fit does not depend on which frame first crossed it.
   */
  const layHosts = (t: number, ambient: number, pxPerUnit: number, fitPxPerUnit: number): string => {
    let key = '';
    const step = TAG_STEP_PX / fitPxPerUnit;
    const snap = (v: number) => Math.round(v / step) * step;
    for (const rig of rigs) {
      const look = hostLook(rig.draw.host, t, placeXZ);
      const shown = new Set<HostMark>();
      if (look.on) {
        const radiusPx = markRadiusPx(look.weight, pxPerUnit);
        const radius = radiusPx / pxPerUnit;
        for (const { mark, opacity } of look.marks) {
          const m = rig.marks.get(mark);
          const alpha = opacity * look.fade;
          if (!m || alpha < 0.004) continue;
          const built = buildMark(mark, {
            x: look.x, z: look.z, heading: look.heading, weight: look.weight, radius, px: 1 / pxPerUnit,
            trail: hostTrail(rig.draw.host, t, placeXZ, trailLength(mark, radius)),
            seed: rig.seed, ambient, lift: mark === 'flight' ? FLIGHT_LIFT_PX / (MAP_VIEW.z * pxPerUnit) : 0, ground,
          });
          const n = Math.min(built.shades.length, MARK_VERTICES);
          m.position.array.set(built.positions.slice(0, n * 3));
          for (let v = 0; v < n; v++) {
            const halo = v < built.haloVertices, k = halo ? 1 : built.shades[v], c = halo ? haloColour : rig.colour;
            m.shade.array[v * 3] = c.r * k; m.shade.array[v * 3 + 1] = c.g * k; m.shade.array[v * 3 + 2] = c.b * k;
          }
          m.position.needsUpdate = true;
          m.shade.needsUpdate = true;
          m.mesh.geometry.setDrawRange(0, n);
          m.material.opacity = alpha;
          shown.add(mark);
        }
        // On the ground itself, so the pixels its name is set off by are the pixels from its mark at any zoom.
        rig.tag.position.set(look.x, ground(look.x, look.z), look.z);
        (rig.tag.element as HTMLElement).style.opacity = String(Math.round(look.fade * 20) / 20);
      }
      for (const [mark, m] of rig.marks) m.mesh.visible = shown.has(mark);
      // A host that has thinned past half is no longer named.
      rig.look = undefined;
      if (look.on && look.fade > 0.5) {
        const radiusPx = Math.round(markRadiusPx(look.weight, fitPxPerUnit));
        // The tail it draws, which the names of hosts keep off: snapped as its place is, so it is in the key.
        const tailed = look.marks.map((m) => m.mark).filter((m) => trailLength(m, 1) > 0);
        const length = Math.max(0, ...tailed.map((m) => trailLength(m, radiusPx / fitPxPerUnit)));
        const tail = length > 0 ? hostTrail(rig.draw.host, t, placeXZ, length).map(([x, z]): LinePoint => [snap(x), snap(z)]) : [];
        rig.look = { x: snap(look.x), z: snap(look.z), radiusPx, lift: look.marks.some((m) => m.mark === 'flight') ? FLIGHT_LIFT_PX : 0, tail, tailed, named: look.named, swarm: look.marks.some((m) => m.mark === 'swarm') };
      }
      key += `${rig.look ? `${rig.look.named},${rig.look.x.toFixed(3)},${rig.look.z.toFixed(3)},${rig.look.radiusPx},${rig.look.lift},${rig.look.tailed},${rig.look.tail.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join()}` : '-'};`;
    }
    return key;
  };

  let aspect = 1.6;
  let px = { w: 1280, h: 800 };
  let fitted = '';
  const here = new THREE.Vector3();
  /**
   * The camera the names are fitted with: at the map's one angle, whatever the page's camera is turned to this
   * frame (the controls point it at the origin until their first update), and moved to the snapped view.
   */
  const lens = camera.clone();
  /** Where a point of the map falls on the screen, in pixels. */
  const onto = (p: THREE.Vector3): { x: number; y: number } => {
    if (p !== here) here.copy(p);
    here.project(lens);
    return { x: (here.x * 0.5 + 0.5) * px.w, y: (-here.y * 0.5 + 0.5) * px.h };
  };

  /** How far up the screen the page's camera stands, in ground units: a drag moves it in height as well as south. */
  const upScreen = (): number => camera.position.y * MAP_VIEW.z - camera.position.z * MAP_VIEW.y;
  /**
   * The view as the names are fitted to it: on a grid `FIT_STEP_PX` wide, and the zoom in steps that move the
   * screen's edge by as much. A smaller move is no reason to fit anything again.
   */
  const snapped = (): { x: number; up: number; zoom: number } => {
    const step = (2 * FIT_STEP_PX) / Math.max(px.w, px.h);
    const zoom = Math.exp(Math.round(Math.log(camera.zoom) / step) * step);
    const unit = (FIT_STEP_PX * 2 * MAP_HALF_HEIGHT) / (zoom * px.h); // the grid's width in ground
    const grid = (v: number) => Math.round(v / unit) * unit;
    return { zoom, x: grid(camera.position.x), up: grid(upScreen()) };
  };
  const aim = (v: { x: number; up: number; zoom: number }): void => {
    const by = v.up - upScreen();
    lens.position.set(v.x, camera.position.y + by * MAP_VIEW.z, camera.position.z - by * MAP_VIEW.y);
    Object.assign(lens, { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom, zoom: v.zoom });
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
  };

  /** Whole on the screen however the camera stands within the grid: by as much to spare as it can be out. */
  const whole = (b: NameBox): boolean => onScreen(b, px, FIT_STEP_PX);

  /** Which names are on show and where, with the diamonds parted or gathered, as `lens` sees the map. */
  const fitNames = (zoom: number, clear: readonly ScreenRect[]): void => {
    const across = (2 * MAP_HALF_HEIGHT * aspect) / zoom;
    const single = namesShown(across);
    // Diamonds that would lie on one another are parted a little in screen space, so each can be aimed at
    // (Erebor under Dale); the name of a place goes with its diamond.
    const points = diamonds.map((d) => onto(d.position));
    // A crowd of them is one mark with a count (an atlas only: a telling's scenes light one by one), standing
    // where the one with the most scenes does; the others, and their names, wait for the view to come in.
    const groups = opts.telling ? [] : clusterMarks(points.map((p, i) => {
      const id = diamondPlaces[i];
      return { id, ...p, weight: diamondAt.get(id)!.events.length, keep: id === opts.focus };
    }), CLUSTER_REACH);
    const seeds = new Map(groups.map((g) => [g[0], g]));
    const within = new Set(groups.flatMap((g) => g.slice(1)));
    const drawn = diamonds.map((_, i) => i).filter((i) => !within.has(i));
    const shift = spreadMarks(drawn.map((i) => points[i]), DIAMOND_APART);
    const shifted = new Map<string, { dx: number; dy: number }>();
    /** Every mark on the screen, where it is drawn and how much room it takes. */
    const marks: { place: string; x: number; y: number; w: number; h: number; scenes: number }[] = [];
    const shown = new Set<CSS2DObject>(), wanted = new Set<CSS2DObject>();
    for (const d of diamonds) d.visible = false;
    drawn.forEach((i, k) => {
      const group = seeds.get(i);
      const o = group ? clusterMark(group) : diamonds[i];
      if (group) wanted.add(o);
      const el = o.element as HTMLElement;
      el.style.marginLeft = `${Math.round(shift[k].dx)}px`;
      el.style.marginTop = `${Math.round(shift[k].dy)}px`;
      shifted.set(diamondPlaces[i], shift[k]);
      const scenes = (group ?? [i]).reduce((n, j) => n + diamondAt.get(diamondPlaces[j])!.events.length, 0);
      const mark = { place: diamondPlaces[i], x: points[i].x + shift[k].dx, y: points[i].y + shift[k].dy, w: group ? 30 : 22, h: 22, scenes };
      o.visible = !behindAny({ ...mark, id: '', priority: 0, w: 18, h: 18 }, clear.filter((r) => r.marks));
      if (o.visible) { marks.push(mark); shown.add(o); markAt.set(el, mark); }
    });
    for (const o of gathered.values()) if (!shown.has(o)) o.visible = false;
    // A list whose mark has gone from the view goes with it.
    if (openList && [...diamonds, ...gathered.values()].some((o) => o.element === openList!.wrap && !o.visible)) closeList();
    for (const [key, o] of gathered) {
      if (wanted.has(o)) continue;
      scene.remove(o);
      o.element.remove();
      markAt.delete(o.element as HTMLElement);
      gathered.delete(key);
    }
    const absorbed = new Set([...within].map((i) => diamondPlaces[i]));
    const boxes: NameBox[] = [];
    /** Where each name's own point falls on the screen, to set it off from there once its place is chosen. */
    const anchors = new Map<string, { x: number; y: number }>();
    // The roads as they fall on the screen, so a name can stand off them. A telling keeps off the whole of each
    // road from the start, painted or not: a name that moved when the pen reached it would hop as the story plays.
    // Only what is on the screen is looked at, here and below: a name is whole on the screen or not shown at all.
    const lines = onScreenRuns(laid.map((leg) => leg.points.map((p) => onto(p))), px, NEAR_PX);
    const ribbons = ribbonsIn(0, px.w, 0, px.h, NAME_SLACK);
    const studUp = 0.25 * (Math.round(pinScale(zoom) * 20) / 20);
    const studs = pins.map((p) => ({ id: p.id, ...onto(here.set(p.x, p.y + studUp, p.z)) }));
    const near = studs.filter((p) => p.x > -NEAR_PX && p.x < px.w + NEAR_PX && p.y > -NEAR_PX && p.y < px.h + NEAR_PX);
    const pxPerUnitNow = (zoom * px.h) / (2 * MAP_HALF_HEIGHT);
    for (const n of names) {
      const by = shifted.get(n.id) ?? { dx: 0, dy: 0 };
      if (absorbed.has(n.id)) continue;
      if (!(n.region || single || n.marked || n.id === opts.focus)) continue;
      if (n.region && !n.marked && n.id !== opts.focus && !regionNamed(n.reach, across)) continue;
      // A hidden label has no width to measure: take the last one seen, else a guess from its letters.
      const el = n.label.element as HTMLElement;
      if (el.offsetWidth) n.width = el.offsetWidth;
      const w = n.width ?? (el.textContent?.length ?? 8) * (n.region ? 15 : 8);
      const at = onto(n.label.position);
      anchors.set(n.id, at);
      // Between places, the one where more of the year happens is named first (a cluster counts for its seed).
      const scenes = marks.find((m) => m.place === n.id)?.scenes ?? 0;
      const box = { id: n.id, w, h: n.region ? 24 : 18, priority: n.region || n.id === opts.focus ? n.rank : n.rank + Math.min(scenes, 99) / 100 };
      // Its mark is its diamond, else its pin; a region without either is named on its own ground.
      const stud = studs.find((p) => p.id === n.id);
      const mark = n.lift ? { x: at.x + by.dx, y: at.y + by.dy } : stud ?? at;
      const home = n.lift ? { x: mark.x, y: mark.y - n.lift } : at;
      // A name whose every spot would be off the screen is not worked out: a long place's may slide a way along
      // its course, any other stays by its mark.
      const slack = w + (n.course ? COURSE_REACH : NEAR_PX);
      if (mark.x < -slack || mark.x > px.w + slack || mark.y < -slack || mark.y > px.h + slack) continue;
      // The first spot that is whole on the screen, clear of the page and of every road's ribbon, one with room
      // to the roads and other pins before one without (nameSpots, clearSpots, offRoads). A name cut by the
      // edge reads as a mistake, so with none it waits.
      const elsewhere = near.filter((p) => p.id !== n.id);
      const request = {
        kind: n.course ? 'long' as const : n.region ? 'region' as const : 'point' as const, mark, home, size: box, view: px,
        others: marks.filter((m) => m.place !== n.id), studs: elsewhere,
        more: n.id === opts.focus,
        spare: FIT_STEP_PX,
        room: (marks.find((m) => m.place === n.id)?.w ?? 22) / 2,
        reach: n.reach * pxPerUnitNow * MAP_VIEW.y,
      };
      const along = (reach: number) => (n.course ? alongCourse(n.course.map((p) => onto(p)), at, 12, reach) : undefined);
      const seen = (spot: { x: number; y: number }) => whole({ ...box, ...spot }) && !behindAny({ ...box, ...spot }, clear);
      const usable = (spots: readonly { x: number; y: number }[]) => clearSpots(spots.filter(seen), box, ribbons);
      // A place the year only happens to hold (no scene, no stop) is not worth looking far for, nor a name close
      // by a road.
      const incidental = !n.region && !n.marked && n.id !== opts.focus;
      const usual = nameSpots({ ...request, along: along(COURSE_REACH) }).filter(seen);
      // No road may run through a name, so when roads take all but a few of its usual spots it is tried further
      // off too (the few may be taken by weightier names), and with none anywhere it waits.
      let open = clearSpots(usual, box, ribbons);
      if (!incidental && open.length < usual.length && open.length < FEW_SPOTS) open = [...open, ...usable(n.course ? along(2 * COURSE_REACH)! : furtherSpots(request))];
      // But the place the view was framed on is what the view is for: with nowhere clear it stands where it
      // would, on a plate of the map's paper, and the road passes under it.
      const plated = n.id === opts.focus && !open.length;
      if (plated) open = usual;
      if (n.id === opts.focus) {
        const cls = `world-label${n.region ? ' region' : ''} focus${plated ? ' plated' : ''}`;
        if (el.className !== cls) el.className = cls;
      }
      const room = { w: box.w, h: box.h + ROAD_ROOM };
      const spots = incidental
        ? offRoads(room, open.filter((spot) => !crossesRoad(room, spot, lines)), [], elsewhere, box)
        : offRoads(room, open, lines, elsewhere, box);
      if (!spots.length) continue;
      boxes.push({ ...box, ...spots[0], elsewhere: spots.slice(1), always: n.id === opts.focus });
    }
    // A sea's name: on water with the whole of it, and giving way to every place the year is about. It has
    // room to move, so it is offered a few spots well apart, the farthest from any shore first.
    const seaAt = new Map<string, Map<string, readonly [number, number]>>();
    // The sea is level and the camera orthographic, so where a point of it falls is two multiplications.
    const nought = onto(here.set(0, 0, 0)), east = onto(here.set(1, 0, 0)).x - nought.x, south = onto(here.set(0, 0, 1)).y - nought.y;
    // Whether a name has water all round it is asked at a scale in steps (`WET_STEP`), rounded down so the ground
    // asked about is never less than the name's, and remembered while a zoom stays within the step.
    const wetScale = Math.exp(Math.floor(Math.log(pxPerUnitNow) / WET_STEP) * WET_STEP);
    for (const sea of seas) {
      const el = sea.label.element as HTMLElement;
      if (el.offsetWidth) sea.width = el.offsetWidth;
      const w = sea.width ?? (el.textContent?.length ?? 8) * 9;
      const box = { id: sea.id, w, h: 20, priority: SEA_RANK };
      const found: { x: number; y: number }[] = [];
      const grounds = new Map<string, readonly [number, number]>();
      const size = `${wetScale.toFixed(3)}|${w}`;
      if (sea.wet.at !== size) sea.wet = { at: size, spots: new Map() };
      for (const [i, [x, z]] of sea.spots.entries()) {
        const at = { x: nought.x + x * east, y: nought.y + z * south };
        if (!whole({ ...box, ...at }) || behindAny({ ...box, ...at }, clear) || found.some((f) => Math.hypot(f.x - at.x, f.y - at.y) < w / 2)) continue;
        let wet = sea.wet.spots.get(i);
        if (wet === undefined) sea.wet.spots.set(i, wet = onWater(sea.outline, x, z, w / 2 / wetScale, box.h / 2 / (wetScale * MAP_VIEW.y)));
        if (!wet) continue;
        found.push(at);
        grounds.set(`${at.x} ${at.y}`, [x, z]);
        if (found.length === 12) break;
      }
      const spots = offRoads({ w, h: box.h + ROAD_ROOM }, clearSpots(found, box, ribbons), lines, near, box);
      if (!spots.length) continue;
      seaAt.set(sea.id, grounds);
      boxes.push({ ...box, ...spots[0], elsewhere: spots.slice(1) });
    }
    // A diamond is drawn whatever else is: every one takes its room, also beside a neighbour's, and no name is let to lie across it.
    marks.forEach((m, i) => boxes.push({ id: `diamond:${i}`, x: m.x, y: m.y, w: m.w, h: m.h, priority: 1e9, always: true }));
    // A host's name says whose mark it is, which the telling needs more than the name of a place it merely passes: it ranks above every such name, the heavier host first, and below only the place the view was framed on and a region.
    const roomForHosts = across < HOST_NAMES_BELOW;
    // Where each host stands on the screen, and its mark there: a name goes by its own, and off the places' names
    // where it can (which it still outranks when there is nowhere else to go).
    const asked = new Map<number, { x: number; y: number }>();
    const discs = new Map<number, { x: number; y: number; r: number }>();
    rigs.forEach((rig, i) => {
      if (!rig.look || !roomForHosts) return;
      const at = onto(here.set(rig.look.x, ground(rig.look.x, rig.look.z), rig.look.z));
      asked.set(i, at);
      // A quiet host has no name to say whose its specks are, so the others keep off all of what it draws.
      const reach = !rig.look.named && rig.look.swarm ? SWARM_REACH : 1;
      discs.set(i, { x: at.x, y: at.y - rig.look.lift, r: rig.look.radiusPx * reach });
    });
    // A host further off the screen than its name reaches has none to place; one the staging keeps quiet has none
    // either, though its mark stays in `discs` for the other names to keep off.
    const naming = [...asked].filter(([i, p]) => rigs[i].look!.named && p.x > -TAG_REACH_PX && p.x < px.w + TAG_REACH_PX && p.y > -TAG_REACH_PX && p.y < px.h + TAG_REACH_PX);
    // The roads and every host's tail as wide as they are drawn, for the hosts' names to keep off.
    const strokes: Stroke[] = [];
    if (naming.length) {
      // Only the stretches within a name's reach of some host, and on the screen, where a name has to be.
      const xs = naming.map(([, p]) => p.x), ys = naming.map(([, p]) => p.y);
      const x0 = Math.max(0, Math.min(...xs) - TAG_REACH_PX), x1 = Math.min(px.w, Math.max(...xs) + TAG_REACH_PX);
      const y0 = Math.max(0, Math.min(...ys) - TAG_REACH_PX), y1 = Math.min(px.h, Math.max(...ys) + TAG_REACH_PX);
      strokes.push(...ribbonsIn(x0, x1, y0, y1, TAG_SLACK));
      for (const rig of rigs) {
        if (!rig.look || rig.look.tail.length < 2) continue;
        const { tail, tailed, radiusPx } = rig.look;
        const lengths = tail.slice(1).map((p, k) => Math.hypot(p[0] - tail[k][0], p[1] - tail[k][1]));
        const total = lengths.reduce((sum, d) => sum + d, 0) || 1;
        let done = 0;
        // Only its corners are put on the ground: the band runs straight between them, and the land is slow to ask.
        const corners = tail.map(([x, z]) => onto(here.set(x, ground(x, z), z)));
        lengths.forEach((d, k) => {
          const from = corners[k], to = corners[k + 1];
          const along = (f: number) => ({ x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f });
          for (let n = 0; n < TAIL_PIECES; n++) {
            const wide = Math.max(0, ...tailed.map((m) => trailWidth(m, radiusPx, 1, (done + (d * n) / TAIL_PIECES) / total)));
            strokes.push({ a: along(n / TAIL_PIECES), b: along((n + 1) / TAIL_PIECES), half: wide / 2 + TAG_SLACK });
          }
          done += d;
        });
      }
    }
    const placeRects = boxes.filter((b) => b.priority < 1e9).map((b) => ({ x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h }));
    for (const [i, at] of naming) {
      const rig = rigs[i];
      const w = rig.tagWidth ?? tagWidthGuess(rig.lines);
      const name = { id: `host:${i}`, w, h: TAG_HEIGHT[rig.lines.length - 1], priority: 20 + rig.draw.host.weight };
      // One box moved from spot to spot: a host has a hundred of them, at every fit.
      const box = { ...name, x: 0, y: 0 };
      const spots = orderSpots(
        tagSpots(at, rig.look!.radiusPx, w, rig.look!.lift, name.h), name, discs.get(i)!, [...discs].filter(([j]) => j !== i).map(([, d]) => d), placeRects, strokes,
        (c) => { box.x = c.x; box.y = c.y; return whole(box) && !behindAny(box, clear); },
      );
      if (spots.length) boxes.push({ ...name, ...spots[0], elsewhere: spots.slice(1) });
    }
    const placed = placeNames(boxes);
    for (const sea of seas) {
      const spot = placed.get(sea.id);
      sea.label.visible = !!spot;
      if (!spot) continue;
      const [x, z] = seaAt.get(sea.id)!.get(`${spot.x} ${spot.y}`)!;
      sea.label.position.set(x, 0, z);
    }
    for (const n of names) {
      const spot = placed.get(n.id), at = anchors.get(n.id);
      n.label.visible = !!spot;
      if (!spot || !at) continue;
      const el = n.label.element as HTMLElement;
      el.style.marginLeft = `${Math.round(spot.x - at.x)}px`;
      el.style.marginTop = `${Math.round(spot.y - at.y)}px`;
    }
    rigs.forEach((rig, i) => {
      const spot = placed.get(`host:${i}`), at = asked.get(i);
      rig.tag.visible = !!spot;
      if (!spot || !at) return;
      const el = rig.tag.element as HTMLElement;
      el.style.marginLeft = `${Math.round(spot.x - at.x)}px`;
      el.style.marginTop = `${Math.round(spot.y - at.y)}px`;
      // A name standing to the left of its mark ends in its colour chip, so the chip is against the mark.
      const side = spot.x + (rig.tagWidth ?? tagWidthGuess(rig.lines)) / 2 <= at.x + 1 ? 'world-host before' : 'world-host';
      if (el.className !== side) el.className = side;
    });
  };

  /** Forget every width read off the page, and fit the names again. */
  const remeasure = (): void => {
    for (const rig of rigs) { rig.tagWidth = undefined; rig.measured = false; }
    for (const n of [...names, ...seas]) n.width = undefined;
    fitted = '';
  };
  // A name is as wide as its font draws it, and the web font may arrive after the first names were measured in the
  // fallback: they are measured again whenever a face finishes loading (`ready` for one already on its way).
  const fonts = document.fonts;
  let gone = false;
  fonts?.addEventListener('loadingdone', remeasure);
  void fonts?.ready.then(() => { if (!gone) remeasure(); });

  return {
    scene, camera, target,
    // The geography came in as an argument and the terrain is built above: nothing is still on its way.
    ready: Promise.resolve(),

    update(t, ambient) {
      const zoom = camera.zoom;
      placePins(Math.round(pinScale(zoom) * 20) / 20);
      if (trees) trees.visible = (zoom * px.h) / (2 * MAP_HALF_HEIGHT) >= TREES_FROM_PX;
      layRivers((zoom * px.h) / (2 * MAP_HALF_HEIGHT));
      layRoads((zoom * px.h) / (2 * MAP_HALF_HEIGHT), t);
      const seen = snapped();
      const hostsKey = rigs.length ? layHosts(t, ambient, (zoom * px.h) / (2 * MAP_HALF_HEIGHT), (seen.zoom * px.h) / (2 * MAP_HALF_HEIGHT)) : '';
      if (opts.telling) {
        // A scene lights at its `t` and stays lit; the class is only touched when it changes.
        const lit = litScenes(opts.telling.scenes, t);
        diamondsLit.forEach((was, i) => {
          const now = diamondLit(diamondAt.get(diamondPlaces[i])!, lit);
          if (now === was) return;
          diamondsLit[i] = now;
          (diamonds[i].element as HTMLElement).classList.toggle('lit', now);
        });
      }
      // The ring is a few pins wide on a point, and a region's own extent on a region.
      const size = (focusPoint?.radius ?? 1.1) * (focusPoint?.radius === undefined ? pinScale(zoom) * 1.6 : 1);
      ring.scale.setScalar(size * (1 + 0.06 * Math.sin(ambient * 2.2)));
      // A line the same few pixels thick whatever the zoom, not a band that thickens with the region.
      const pxPerUnit = (zoom * px.h) / (2 * MAP_HALF_HEIGHT);
      const thickness = Math.round(Math.min(0.2, Math.max(0.015, 3 / (pxPerUnit * size))) * 200) / 200;
      if (thickness !== ringThickness) {
        ringThickness = thickness;
        ring.geometry.dispose();
        ring.geometry = ringGeometry(thickness);
      }
      if (course) {
        // The same few pixels, in ground units.
        const t = Math.round((3 / pxPerUnit) * 20) / 20;
        if (t !== courseThickness) { courseThickness = t; course.geometry.dispose(); course.geometry = ribbon(t); }
      }
      // Which names are on show: regions always, single places once the view has come in, the
      // focus whatever happens, and none on another's toes. Only worked out when the view moved.
      const clear = opts.keepClear?.() ?? [];
      // A name not on the page has no width, so a host's is guessed until it has been there: then it is measured, once
      // (until the screen or a font changes it), and the names fitted again with the true width. The renderer puts a
      // name on the page when it first draws it, which is after the update that first shows it.
      for (const rig of rigs) {
        const el = rig.tag.element as HTMLElement;
        if (rig.measured || !rig.tag.visible || !el.parentNode) continue;
        rig.measured = true;
        const w = el.offsetWidth;
        if (w) { rig.tagWidth = w; fitted = ''; }
      }
      const view = `${seen.zoom}|${seen.x}|${seen.up}|${px.w}x${px.h}|${hostsKey}|${clear.map((r) => [r.x, r.y, r.w, r.h].map(Math.round).join(',')).join(';')}`;
      if (view === fitted) return;
      fitted = view;
      // Fitted as the snapped view sees it: names keep their places by their own points meanwhile, and what is
      // fitted depends on `t` and the view and never on the way here.
      aim(seen);
      fitNames(seen.zoom, clear);
    },

    resize(w, h) {
      aspect = w / h;
      px = { w, h };
      remeasure(); // the type is smaller on a phone, and names fitted before the stage was on the page (warmUp.ts) are fitted again
      Object.assign(camera, { left: -MAP_HALF_HEIGHT * aspect, right: MAP_HALF_HEIGHT * aspect, top: MAP_HALF_HEIGHT, bottom: -MAP_HALF_HEIGHT });
      camera.updateProjectionMatrix();
    },

    framing: (t): Framing => shotAt(aspect, px, t),
    zoomFor: mapZoomFor,

    dispose() {
      gone = true;
      fonts?.removeEventListener('loadingdone', remeasure);
      // A name is an element of the CSS2D layer, not of the scene: it stays on the page, where the
      // renderer last put it, unless it is taken away (the cosmos stages do the same).
      for (const n of [...names, ...seas]) n.label.element.remove();
      for (const d of [...diamonds, ...gathered.values()]) d.element.remove();
      for (const r of rigs) r.tag.element.remove();
      if (diamondAt.size) {
        document.removeEventListener('pointerdown', onPointerDown);
        document.removeEventListener('keydown', onKey);
      }
      disposeTree(scene);
    },
  };
}
