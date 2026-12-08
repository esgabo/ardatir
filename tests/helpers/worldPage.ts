// A world view as a page shows it, without a browser: the real content's map, framed and drawn as main.ts does
// it, on a screen of a given size with the page's chrome over it, and where every name and mark then falls.
// Letters are measured by a guess (a serif's average width), which is near enough to hold the placing rules.

import path from 'node:path';
import * as THREE from 'three';
import { vi } from 'vitest';
import { buildContent } from '../../scripts/content/build.ts';
import { momentSpan, parseMoment } from '../../src/moment.ts';
import { hostDraws, tellingScope } from '../../src/telling.ts';
import { scopeAt } from '../../src/worldScope.ts';
import { framingWidth, MAP_VIEW } from '../../src/scene/framing.ts';
import { createWorldStage } from '../../src/scene/worldStage.ts';
import { hostLook, hostTrail, markRadiusPx, trailLength } from '../../src/scene/hostMarks.ts';
import { heightAt } from '../../src/scene/mapTerrain.ts';
import { samplePath } from '../../src/scene/roads.ts';
import type { Lang } from '../../src/data/types.ts';

const content = buildContent(path.resolve(import.meta.dirname, '..', '..', 'content'));
export const PHONE = { w: 390, h: 844 };

interface El { className: string; textContent: string; style: Record<string, string>; offsetWidth: number; kids: El[] }
export interface Box { text: string; l: number; r: number; t: number; b: number }

/** A stand-in document whose elements have a width once their text is set. */
function stubDocument(): void {
  vi.stubGlobal('document', {
    createElement: () => {
      const kids: unknown[] = [];
      const el = {
        className: '', textContent: '', style: {} as Record<string, string>, hidden: false, title: '', href: '', type: '',
        get offsetWidth(): number { return Math.round(el.textContent.length * (el.className.includes('region') ? 13 : el.className.startsWith('world-label') ? 7 : 0)); },
        kids, setAttribute() {}, append(...k: unknown[]) { kids.push(...k); }, addEventListener() {}, contains: () => false, remove() {},
        classList: { toggle() {} }, ownerDocument: { defaultView: { Element: class {} } },
      };
      return el;
    },
    addEventListener() {}, removeEventListener() {},
  });
}

export interface View { year?: string; arc?: string; t?: number; focus?: string; lang?: Lang; size?: { w: number; h: number } }

/** What shows on the screen: names, the marks over them, and the roads as lines of screen points. */
export function worldPage({ year, arc: arcId, t = 0, focus, lang = 'en', size = PHONE }: View) {
  stubDocument();
  const { index } = content;
  const arc = arcId ? content.arcDetails.find((a) => a.id === arcId)! : undefined;
  const map = arc?.map ?? 'middle-earth';
  const geo = content.geographies.find((m) => m.id === map)!;
  const scope = arc ? tellingScope(arc, index) : year ? scopeAt(index, map, momentSpan(parseMoment(year, index.ages)!, index.ages)!) : undefined;
  // A phone's chrome: the title bar and card at the top, the small print at the foot, and a telling's caption and transport.
  // The card's foot as measured in a browser: a telling's (in Spanish its key takes a third line), a crowded
  // year's (its key folded), any other year's.
  const card = arc ? (lang === 'es' ? 159 : 141) : year?.endsWith('3019') ? 122 : 159;
  const clear = [{ x: 0, y: 0, w: size.w, h: 64, marks: true }, { x: 8, y: 64, w: size.w - 16, h: card - 64 }, { x: 0, y: size.h - (arc ? 303 : 40), w: size.w, h: arc ? 303 : 40 }];
  const stage = createWorldStage(geo, {
    places: index.places, lang, focus, scope, events: index.events, cardBottom: () => card, keepClear: () => clear,
    telling: arc && { roads: arc.roads, scenes: arc.scenes, camera: arc.camera },
    hosts: arc && hostDraws(arc.hosts, index.factions),
  });
  stage.resize(size.w, size.h);
  const camera = stage.camera as THREE.OrthographicCamera;
  const shot = stage.framing!(t)!;
  camera.position.set(shot.x, MAP_VIEW.y * 300, shot.z + MAP_VIEW.z * 300);
  camera.zoom = stage.zoomFor!(framingWidth(shot, size.w / size.h), size.w / size.h);
  camera.lookAt(shot.x, 0, shot.z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  stage.update(t, 0);
  stage.update(t, 0);
  const objects = stage.scene.children as unknown as { element?: El; visible: boolean; position: THREE.Vector3 }[];
  const onto = (p: THREE.Vector3) => { const v = p.clone().project(camera); return { x: (v.x * 0.5 + 0.5) * size.w, y: (-v.y * 0.5 + 0.5) * size.h }; };
  const boxes = (match: (c: string) => boolean, w: (el: El) => number, h: (el: El) => number): Box[] =>
    objects.filter((o) => o.visible && o.element && match(o.element.className)).map((o) => {
      const el = o.element!, at = onto(o.position);
      const x = at.x + parseFloat(el.style.marginLeft ?? '0'), y = at.y + parseFloat(el.style.marginTop ?? '0');
      return { text: el.textContent, l: x - w(el) / 2, r: x + w(el) / 2, t: y - h(el) / 2, b: y + h(el) / 2 };
    });
  const names = boxes((c) => c.startsWith('world-label'), (el) => el.offsetWidth, (el) => (el.className.includes('region') ? 20 : 16));
  const marks = boxes((c) => c.startsWith('world-diamond'), () => 18, () => 18);
  // Draped over the land, as the roads are drawn.
  const roads = (scope?.roads ?? []).flatMap((r) => r.legs.map((l) => samplePath(l.path, 2).map(({ x, z }) => onto(new THREE.Vector3(x, Math.max(0, heightAt(geo, x, z)), z)))));
  // The hosts' names, as wide as the stage guesses them before the page has measured one, and the tails drawn
  // behind the hosts that march in a column, a thread or a fleet.
  const hosts = objects.filter((o) => o.visible && o.element?.className.startsWith('world-host')).map((o) => {
    const el = o.element!, text = el.kids[1].textContent, at = onto(o.position), w = 14 + text.length * 5.4;
    const x = at.x + parseFloat(el.style.marginLeft ?? '0'), y = at.y + parseFloat(el.style.marginTop ?? '0');
    return { text, l: x - w / 2, r: x + w / 2, t: y - 9, b: y + 9 };
  });
  const placeXZ = (id: string) => { const p = index.places.find((x) => x.id === id)?.map; const on = Array.isArray(p) ? p.find((m) => m.on === map) : p; return typeof on === 'object' ? { x: on.x, z: on.z } : undefined; };
  const pxPerUnit = (camera.zoom * size.h) / (2 * camera.top);
  const trails = (arc?.hosts ?? []).flatMap((host) => {
    const look = hostLook(host, t, placeXZ);
    if (!look.on) return [];
    const len = Math.max(0, ...look.marks.map((m) => trailLength(m.mark, markRadiusPx(look.weight, pxPerUnit) / pxPerUnit)));
    const path = hostTrail(host, t, placeXZ, len);
    return path.length > 1 ? [path.map(([x, z]) => onto(new THREE.Vector3(x, Math.max(0, heightAt(geo, x, z)), z)))] : [];
  });
  return { names, marks, roads, hosts, trails, name: (text: string) => names.find((n) => n.text === text), scope, stage };
}

export const overlap = (a: Box, b: Box): boolean => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Whether a line of the roads runs through a box (sampled along each leg). */
export const roadThrough = (box: Box, roads: readonly (readonly { x: number; y: number }[])[]): boolean =>
  roads.some((line) => line.some((p, i) => i > 0 && Array.from({ length: 201 }, (_, k) => k / 200).some((f) => {
    const x = line[i - 1].x + (p.x - line[i - 1].x) * f, y = line[i - 1].y + (p.y - line[i - 1].y) * f;
    return x > box.l && x < box.r && y > box.t && y < box.b;
  })));
