// The world stage (docs/DESIGN.md §2, World): a map of one age's lands, read from above and from
// the south, north at the top. The land is built in code from the geography (mapTerrain.ts) and
// the places stand on it as pins at their coordinates (docs/MAP.md); nothing here is a model.
//
// There is no clock at this scale yet: the stage is the same at every `t`, and the only things
// that move are the camera the visitor pans and zooms (the app's, never ours) and the pulse of
// the place the view was framed on. Regions are named whatever the zoom; single places only once
// the view has come in (mapView.ts), so a hundred names are never a wall of text.

import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { tr } from '../i18n';
import type { Lang, MapGeography, Place } from '../data/types';
import { MAP_HALF_HEIGHT, MAP_VIEW, mapZoomFor, type Framing } from './framing';
import { buildTerrain, heightAt, type Terrain } from './mapTerrain';
import { courseOutline, fitNames, focusFraming, isRegion, mapPoint, namesShown, onScreen, pinScale, wholeMapFraming, type NameBox } from './mapView';
import { QUALITY, type QualitySettings } from './quality';
import type { Stage } from './stage';
import { disposeTree } from './util';

const PIN_COLOUR = '#e9dfc4';
const FOCUS_COLOUR = '#e8c77a';
/** The terrain does not change with the language or the focus, so a stage rebuilt for either reuses it. */
const terrains = new Map<string, Terrain>();

/** The terrain for a map at a cell (built once per visit: it is the one slow thing here). */
function terrainFor(geo: MapGeography, cell: number): Terrain {
  const key = `${geo.id}:${cell}`;
  let t = terrains.get(key);
  if (!t) { t = buildTerrain(geo, { cell }); terrains.set(key, t); }
  return t;
}

export interface WorldOptions {
  places: readonly Place[];
  lang: Lang;
  /** A place to frame the view on and to mark: a region or a single place. */
  focus?: string;
  quality?: QualitySettings;
}

export function createWorldStage(geo: MapGeography, opts: WorldOptions): Stage {
  const { places, lang, quality = QUALITY.high } = opts;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#14171f');

  // Orthographic, north-up, from the south and above (framing.ts): never rotated.
  const camera = new THREE.OrthographicCamera(-MAP_HALF_HEIGHT, MAP_HALF_HEIGHT, MAP_HALF_HEIGHT, -MAP_HALF_HEIGHT, 1, 900);
  const DISTANCE = 300;
  const focusPlace = opts.focus ? places.find((x) => x.id === opts.focus) : undefined;
  const focusAt = focusPlace && mapPoint(focusPlace, geo.id);
  // A place is framed the same on every screen; the whole map leaves the card room on a wide one, so it follows the aspect.
  const shotAt = (aspect: number): Framing => (focusAt ? focusFraming(focusAt) : wholeMapFraming(geo, aspect));
  const shot = shotAt(1.6);
  const target = new THREE.Vector3(shot.x, 0, shot.z);
  camera.position.set(target.x, MAP_VIEW.y * DISTANCE, target.z + MAP_VIEW.z * DISTANCE);
  camera.zoom = mapZoomFor(shot.width, 1.6);
  camera.lookAt(target);

  // Light from the north-west, as a hillshaded map is lit: the faces that look away from it go dark.
  scene.add(new THREE.HemisphereLight('#f4ecd8', '#3b3f4d', 1.15));
  const sun = new THREE.DirectionalLight('#fff3dc', 1.9);
  sun.position.set(-60, 110, -40);
  scene.add(sun);

  // The land.
  const terrain = terrainFor(geo, quality.mapCell);
  const land = new THREE.BufferGeometry();
  land.setAttribute('position', new THREE.BufferAttribute(terrain.positions, 3));
  land.setAttribute('color', new THREE.BufferAttribute(terrain.colors, 3));
  land.computeVertexNormals(); // not indexed: one normal a face, so the faces stay flat
  scene.add(new THREE.Mesh(land, new THREE.MeshLambertMaterial({ vertexColors: true })));

  // The places: one pin each (a region is named, not pinned), on the ground at its point.
  interface Pin { id: string; x: number; y: number; z: number }
  const pins: Pin[] = [];
  /** A name on the map: `rank` is how much it matters when two want the same room (the focus, then the biggest regions). */
  const names: { id: string; label: CSS2DObject; region: boolean; rank: number; width?: number }[] = [];
  const nameOf = (p: Place) => tr(p.name, lang);
  for (const p of places) {
    const pt = mapPoint(p, geo.id);
    if (!pt) continue;
    const region = isRegion(pt);
    const y = Math.max(0, heightAt(geo, pt.x, pt.z));
    if (!region) pins.push({ id: p.id, x: pt.x, y, z: pt.z });
    const el = document.createElement('div');
    el.className = `world-label${region ? ' region' : ''}${p.id === opts.focus ? ' focus' : ''}`;
    el.textContent = nameOf(p);
    const label = new CSS2DObject(el);
    label.position.set(pt.x, y + (region ? 0.4 : 1.9), pt.z);
    label.visible = region || p.id === opts.focus;
    scene.add(label);
    const reach = pt.radius ?? (pt.line ? Math.hypot(pt.line[pt.line.length - 1][0] - pt.line[0][0], pt.line[pt.line.length - 1][1] - pt.line[0][1]) / 2 : 0);
    names.push({ id: p.id, label, region, rank: p.id === opts.focus ? 1e6 : region ? 100 + reach : 0 });
  }

  const pinGeo = new THREE.ConeGeometry(0.5, 1.5, 4);
  pinGeo.translate(0, 0.75, 0); // the tip up, the foot on the ground
  const pinMesh = new THREE.InstancedMesh(pinGeo, new THREE.MeshLambertMaterial({ color: PIN_COLOUR, flatShading: true }), Math.max(pins.length, 1));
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
    new THREE.MeshBasicMaterial({ color: FOCUS_COLOUR, transparent: true, opacity: 0.9, depthTest: false }),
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
  const course = outline && new THREE.Mesh(ribbon(0.3), new THREE.MeshBasicMaterial({ color: FOCUS_COLOUR, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
  if (course) { course.renderOrder = 2; scene.add(course); }
  let courseThickness = 0.3;

  let aspect = 1.6;
  let px = { w: 1280, h: 800 };
  let fitted = '';
  const here = new THREE.Vector3();

  return {
    scene, camera, target,

    update(_t, ambient) {
      const zoom = camera.zoom;
      placePins(Math.round(pinScale(zoom) * 20) / 20);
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
      const view = `${zoom.toFixed(3)}|${camera.position.x.toFixed(2)}|${camera.position.z.toFixed(2)}|${px.w}x${px.h}`;
      if (view === fitted) return;
      fitted = view;
      const across = (2 * MAP_HALF_HEIGHT * aspect) / zoom;
      const single = namesShown(across);
      const boxes: NameBox[] = [];
      for (const n of names) {
        if (!(n.region || single || n.id === opts.focus)) continue;
        // A hidden label has no width to measure: take the last one seen, else a guess from its letters.
        const el = n.label.element as HTMLElement;
        if (el.offsetWidth) n.width = el.offsetWidth;
        const w = n.width ?? (el.textContent?.length ?? 8) * (n.region ? 15 : 8);
        here.copy(n.label.position).project(camera);
        const x = (here.x * 0.5 + 0.5) * px.w, y = (-here.y * 0.5 + 0.5) * px.h;
        const box: NameBox = { id: n.id, x, y, w, h: n.region ? 24 : 18, priority: n.rank };
        // Whole or not at all: a name cut by the edge reads as a mistake.
        if (!onScreen(box, px)) { n.label.visible = false; continue; }
        boxes.push(box);
      }
      const fit = fitNames(boxes);
      for (const n of names) n.label.visible = fit.has(n.id);
    },

    resize(w, h) {
      aspect = w / h;
      px = { w, h };
      Object.assign(camera, { left: -MAP_HALF_HEIGHT * aspect, right: MAP_HALF_HEIGHT * aspect, top: MAP_HALF_HEIGHT, bottom: -MAP_HALF_HEIGHT });
      camera.updateProjectionMatrix();
    },

    framing: (): Framing => shotAt(aspect),
    zoomFor: mapZoomFor,

    dispose() {
      // A name is an element of the CSS2D layer, not of the scene: it stays on the page, where the
      // renderer last put it, unless it is taken away (the cosmos stages do the same).
      for (const n of names) n.label.element.remove();
      disposeTree(scene);
    },
  };
}
