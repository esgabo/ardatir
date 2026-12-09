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
import { hostLook, hostTrail, markRadiusPx, trailLength, trailWidth } from '../../src/scene/hostMarks.ts';
import { heightAt } from '../../src/scene/mapTerrain.ts';
import { samplePath } from '../../src/scene/roads.ts';
import type { Lang, MapId } from '../../src/data/types.ts';

export const content = buildContent(path.resolve(import.meta.dirname, '..', '..', 'content'));
export const PHONE = { w: 390, h: 844 };
/** The map's own room in a 1280x800 window with the sidebar open, as measured in a browser. */
export const DESKTOP = { w: 900, h: 800 };
/** A telling's card on that view, open as a paused deep link shows it, in the view's own pixels (the same in both languages). */
export const DESKTOP_CARD = { x: 20, y: 68, w: 320, h: 216 };

interface El { className: string; textContent: string; style: Record<string, string>; offsetWidth: number; kids: El[] }
export interface Box { text: string; l: number; r: number; t: number; b: number; plated?: boolean }

/** Names' widths as a page measured them, in pixels, by the name as one line; a name not in it is guessed. */
export type Widths = Readonly<Record<string, number>>;

/** The page's web fonts: `arrive` is a face finishing its load, as `document.fonts` reports one. */
export interface Fonts {
  set: { ready: Promise<unknown>; addEventListener(type: string, fn: () => void): void; removeEventListener(type: string, fn: () => void): void };
  arrive(how: 'loadingdone' | 'ready'): Promise<void>;
  listeners(): number;
}
export function webFonts(): Fonts {
  const heard = new Set<() => void>();
  let resolve = () => {};
  const ready = new Promise<void>((r) => { resolve = r; });
  return {
    set: { ready, addEventListener: (type, fn) => { if (type === 'loadingdone') heard.add(fn); }, removeEventListener: (_type, fn) => { heard.delete(fn); } },
    async arrive(how) {
      if (how === 'ready') resolve(); else for (const fn of heard) fn();
      await new Promise((r) => setTimeout(r, 0)); // whatever was waiting on `ready` has run by now
    },
    listeners: () => heard.size,
  };
}

/** A stand-in document whose elements have a width once their text is set, and are on the page once `onPage` says so. */
function stubDocument(widths: Widths = {}, fonts?: Fonts, onPage: () => boolean = () => true): void {
  vi.stubGlobal('document', {
    fonts: fonts?.set,
    createElement: () => {
      const kids: unknown[] = [];
      const el = {
        className: '', textContent: '', style: {} as Record<string, string>, hidden: false, title: '', href: '', type: '',
        // As the renderer attaches a label when it first draws it: until then it has no parent and no width.
        get parentNode(): object | null { return onPage() ? {} : null; },
        get offsetWidth(): number {
          if (!onPage()) return 0;
          const text = el.className.startsWith('world-host') ? (kids[1] as { textContent: string }).textContent.replace('\n', ' ') : el.textContent;
          return widths[text] ?? Math.round(el.textContent.length * (el.className.includes('region') ? 13 : el.className.startsWith('world-label') ? 7 : 0));
        },
        kids, setAttribute() {}, append(...k: unknown[]) { kids.push(...k); }, addEventListener() {}, contains: () => false, remove() {},
        classList: { toggle() {} }, ownerDocument: { defaultView: { Element: class {} } },
      };
      return el;
    },
    addEventListener() {}, removeEventListener() {},
  });
}

export interface View {
  year?: string; arc?: string; t?: number; focus?: string; lang?: Lang; size?: { w: number; h: number }; widths?: Widths;
  /** The page's web fonts, and whether its names are on the page yet (the renderer puts them there after a first update). */
  fonts?: Fonts; onPage?: () => boolean;
  /** The map drawn, and the page's chrome over it, when it is not what is worked out here (a measured one). */
  map?: MapId; chrome?: { card: number; clear: readonly { x: number; y: number; w: number; h: number; marks?: boolean }[] };
}

/** What shows on the screen: names, the marks over them, and the roads as lines of screen points. */
export function worldPage({ year, arc: arcId, t = 0, focus, lang = 'en', size = PHONE, widths, fonts, onPage, map: asked, chrome }: View) {
  stubDocument(widths, fonts, onPage);
  const { index } = content;
  const arc = arcId ? content.arcDetails.find((a) => a.id === arcId)! : undefined;
  const map = arc?.map ?? asked ?? 'middle-earth';
  const geo = content.geographies.find((m) => m.id === map)!;
  const scope = arc ? tellingScope(arc, index) : year ? scopeAt(index, map, momentSpan(parseMoment(year, index.ages)!, index.ages)!) : undefined;
  // A phone's chrome: the title bar and card at the top, the small print at the foot, and a telling's caption and transport.
  // The card's foot as measured in a browser: a telling's (in Spanish its key takes a third line), a crowded
  // year's (its key folded), any other year's.
  const card = chrome?.card ?? (arc ? (lang === 'es' ? 159 : 141) : year?.endsWith('3019') ? 122 : 159);
  const desktopTelling = !!arc && size.w === DESKTOP.w;
  const clear = chrome ? chrome.clear : desktopTelling ? [{ x: 0, y: 0, w: size.w, h: 54, marks: true }, DESKTOP_CARD, { x: 0, y: 553, w: size.w, h: 247 }] : [{ x: 0, y: 0, w: size.w, h: 64, marks: true }, { x: 8, y: 64, w: size.w - 16, h: card - 64 }, { x: 0, y: size.h - (arc ? 303 : 40), w: size.w, h: arc ? 303 : 40 }];
  const stage = createWorldStage(geo, {
    places: index.places, lang, focus, scope, events: index.events, cardBottom: () => card, keepClear: () => clear,
    telling: arc && { roads: arc.roads, scenes: arc.scenes, camera: arc.camera },
    hosts: arc && hostDraws(arc.hosts, index.factions),
  });
  stage.resize(size.w, size.h);
  const camera = stage.camera as THREE.OrthographicCamera;
  /** The view and the stage as they are at another moment, as playing there leaves them. */
  const seek = (at: number): void => {
    const shot = stage.framing!(at)!;
    camera.position.set(shot.x, MAP_VIEW.y * 300, shot.z + MAP_VIEW.z * 300);
    camera.zoom = stage.zoomFor!(framingWidth(shot, size.w / size.h), size.w / size.h);
    camera.lookAt(shot.x, 0, shot.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    stage.update(at, 0);
    stage.update(at, 0);
  };
  seek(t);
  const objects = stage.scene.children as unknown as { element?: El; visible: boolean; position: THREE.Vector3 }[];
  const onto = (p: THREE.Vector3) => { const v = p.clone().project(camera); return { x: (v.x * 0.5 + 0.5) * size.w, y: (-v.y * 0.5 + 0.5) * size.h }; };
  const boxes = (match: (c: string) => boolean, w: (el: El) => number, h: (el: El) => number): Box[] =>
    objects.filter((o) => o.visible && o.element && match(o.element.className)).map((o) => {
      const el = o.element!, at = onto(o.position);
      const x = at.x + parseFloat(el.style.marginLeft ?? '0'), y = at.y + parseFloat(el.style.marginTop ?? '0');
      return { text: el.textContent, l: x - w(el) / 2, r: x + w(el) / 2, t: y - h(el) / 2, b: y + h(el) / 2, ...(/\bplated\b/.test(el.className) ? { plated: true } : {}) };
    });
  const names = boxes((c) => c.startsWith('world-label'), (el) => el.offsetWidth, (el) => (el.className.includes('region') ? 20 : 16));
  const marks = boxes((c) => c.startsWith('world-diamond'), () => 18, () => 18);
  /** The diamonds now, as big as a browser draws them. */
  const diamonds = (): Box[] => boxes((c) => c.startsWith('world-diamond'), () => 24, () => 24);
  // Draped over the land, as the roads are drawn.
  const roads = (scope?.roads ?? []).flatMap((r) => r.legs.map((l) => samplePath(l.path, 2).map(({ x, z }) => onto(new THREE.Vector3(x, Math.max(0, heightAt(geo, x, z)), z)))));
  // The hosts' names, as wide as the page measured them (else as the stage guesses them before it has), and the tails
  // drawn behind the hosts that march in a column, a thread or a fleet.
  const hostNames = (): Box[] => objects.filter((o) => o.visible && o.element?.className.startsWith('world-host')).map((o) => {
    const el = o.element!, text = el.kids[1].textContent, at = onto(o.position), lines = text.split('\n');
    const w = widths?.[lines.join(' ')] ?? 14 + Math.max(...lines.map((l) => l.length)) * 5.4, h = lines.length > 1 ? 30 : 18;
    const x = at.x + parseFloat(el.style.marginLeft ?? '0'), y = at.y + parseFloat(el.style.marginTop ?? '0');
    return { text: lines.join(' '), l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 };
  });
  const hosts = hostNames();
  const placeXZ = (id: string) => { const p = index.places.find((x) => x.id === id)?.map; const on = Array.isArray(p) ? p.find((m) => m.on === map) : p; return typeof on === 'object' ? { x: on.x, z: on.z } : undefined; };
  const pxPerUnit = (camera.zoom * size.h) / (2 * camera.top);
  // The tails as wide as they are drawn, in pieces: each with half the width of the band there.
  const bands: { a: { x: number; y: number }; b: { x: number; y: number }; half: number }[] = [];
  const trails = (arc?.hosts ?? []).flatMap((host) => {
    const look = hostLook(host, t, placeXZ);
    if (!look.on) return [];
    const len = Math.max(0, ...look.marks.map((m) => trailLength(m.mark, markRadiusPx(look.weight, pxPerUnit) / pxPerUnit)));
    const path = hostTrail(host, t, placeXZ, len);
    const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
    const total = lengths.reduce((a, b) => a + b, 0);
    for (const { mark } of look.marks) {
      const radius = markRadiusPx(look.weight, pxPerUnit) / pxPerUnit;
      let done = 0;
      lengths.forEach((d, i) => {
        for (let k = 0; k < 8; k++) {
          const at = (f: number) => { const x = path[i][0] + (path[i + 1][0] - path[i][0]) * f, z = path[i][1] + (path[i + 1][1] - path[i][1]) * f; return onto(new THREE.Vector3(x, Math.max(0, heightAt(geo, x, z)), z)); };
          const half = (trailWidth(mark, radius, 1 / pxPerUnit, (done + (d * k) / 8) / total) * pxPerUnit) / 2;
          if (half > 0) bands.push({ a: at(k / 8), b: at((k + 1) / 8), half });
        }
        done += d;
      });
    }
    return path.length > 1 ? [path.map(([x, z]) => onto(new THREE.Vector3(x, Math.max(0, heightAt(geo, x, z)), z)))] : [];
  });
  // The roads as the stage has drawn them: the casing's own triangles, on the screen.
  const ribbons = (stage.scene.children as unknown as THREE.Mesh[]).filter((o) => o.name === 'road-casing').flatMap((o) => {
    const p = o.geometry.getAttribute('position');
    return Array.from({ length: (p?.count ?? 0) / 3 }, (_, i) => [0, 1, 2].map((k) => onto(new THREE.Vector3().fromBufferAttribute(p, 3 * i + k))));
  });
  /** Which names are on show now: places' as they read, hosts' as one line. */
  const shown = (): string[] => objects.filter((o) => o.visible && /^world-(label|host)/.test(o.element?.className ?? ''))
    .map((o) => (o.element!.className.startsWith('world-host') ? o.element!.kids[1].textContent.replace('\n', ' ') : o.element!.textContent));
  return { names, marks, roads, hosts, trails, ribbons, bands, name: (text: string) => names.find((n) => n.text === text), scope, stage, seek, shown, hostNames, diamonds };
}

export const overlap = (a: Box, b: Box): boolean => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Whether a line of the roads runs through a box (sampled along each leg). */
export const roadThrough = (box: Box, roads: readonly (readonly { x: number; y: number }[])[]): boolean =>
  roads.some((line) => line.some((p, i) => i > 0 && Array.from({ length: 201 }, (_, k) => k / 200).some((f) => {
    const x = line[i - 1].x + (p.x - line[i - 1].x) * f, y = line[i - 1].y + (p.y - line[i - 1].y) * f;
    return x > box.l && x < box.r && y > box.t && y < box.b;
  })));

/** Whether a triangle of the screen and a box share any ground (no axis parts them). */
export const triangleOn = (box: Box, tri: readonly { x: number; y: number }[]): boolean => {
  const corners = [{ x: box.l, y: box.t }, { x: box.r, y: box.t }, { x: box.r, y: box.b }, { x: box.l, y: box.b }];
  const axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, ...tri.map((p, i) => ({ x: p.y - tri[(i + 1) % 3].y, y: tri[(i + 1) % 3].x - p.x }))];
  return axes.every((n) => {
    const on = (ps: readonly { x: number; y: number }[]) => ps.map((p) => p.x * n.x + p.y * n.y);
    const a = on(corners), b = on(tri);
    return Math.max(...a) > Math.min(...b) && Math.max(...b) > Math.min(...a);
  });
};

/** Whether a band of a tail reaches into a box (sampled along it, its width about the line). */
export const bandOn = (box: Box, bands: readonly { a: { x: number; y: number }; b: { x: number; y: number }; half: number }[]): boolean =>
  bands.some(({ a, b, half }) => roadThrough({ ...box, l: box.l - half, r: box.r + half, t: box.t - half, b: box.b + half }, [[a, b]]));
