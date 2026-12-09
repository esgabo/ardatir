// When the world view fits its names again (#179, the review of PR 196): a playing telling moves its camera and
// its hosts nearly every frame, and fitting every one of those was most of a phone's frame. Names are fitted at the
// view snapped to a grid of a few pixels, so a smaller move costs nothing and the fit stays a function of `t` and
// the view.

import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { framingWidth, MAP_VIEW } from '../src/scene/framing.ts';
import { PHONE, worldPage, type View } from './helpers/worldPage.ts';

const seen = vi.hoisted(() => ({ fits: 0, soundings: 0, lines: 0 }));
vi.mock('../src/scene/mapView.ts', async (original) => {
  const m = await original<typeof import('../src/scene/mapView.ts')>();
  return {
    ...m,
    placeNames: (...a: Parameters<typeof m.placeNames>) => { seen.fits++; return m.placeNames(...a); },
    onWater: (...a: Parameters<typeof m.onWater>) => { seen.soundings++; return m.onWater(...a); },
  };
});
vi.mock('../src/scene/roads.ts', async (original) => {
  const m = await original<typeof import('../src/scene/roads.ts')>();
  return { ...m, thinLine: (...a: Parameters<typeof m.thinLine>) => { seen.lines++; return m.thinLine(...a); } };
});
afterEach(() => vi.unstubAllGlobals());

// The wide shot at the end, where a pixel is a good stretch of ground: the shot the old rule refitted most.
const VIEW: View = { arc: 'the-quest-of-erebor', t: 0.97 };

/** A view of the telling, and a way to draw it again with the camera moved east by so many pixels. */
function playing() {
  const page = worldPage(VIEW);
  const { stage } = page;
  const camera = stage.camera as THREE.OrthographicCamera;
  const shot = stage.framing!(VIEW.t!)!;
  const zoom = stage.zoomFor!(framingWidth(shot, PHONE.w / PHONE.h), PHONE.w / PHONE.h);
  const pixel = (2 * camera.top) / (zoom * PHONE.h);
  const moved = (px: number, t = VIEW.t!) => {
    camera.position.set(shot.x + px * pixel, MAP_VIEW.y * 300, shot.z + MAP_VIEW.z * 300);
    camera.updateMatrixWorld();
    const before = seen.fits;
    stage.update(t, 0);
    return seen.fits - before;
  };
  /** What the page shows: which names, and how each is set off from its point. */
  const shown = () => (stage.scene.children as unknown as { element?: { textContent: string; className: string; style: Record<string, string> }; visible: boolean }[])
    .filter((o) => o.visible && /^world-(label|host)/.test(o.element?.className ?? ''))
    .map((o) => `${o.element!.className}:${o.element!.textContent}:${o.element!.style.marginLeft},${o.element!.style.marginTop}`);
  /** The camera dragged so many pixels up the screen, as the controls pan it: in height as well as north. */
  const dragged = (px: number) => {
    camera.position.y += px * pixel * MAP_VIEW.z;
    camera.position.z -= px * pixel * MAP_VIEW.y;
    camera.updateMatrixWorld();
    const before = seen.fits;
    stage.update(VIEW.t!, 0);
    return seen.fits - before;
  };
  return { moved, dragged, shown, camera };
}

describe('the names of a playing telling are fitted again only when something moved (#179)', () => {
  it('not for the same view, nor for a camera that moved a pixel or so', () => {
    const { moved } = playing();
    moved(0);
    expect(moved(0)).toBe(0);
    // A hundred frames creeping an eighth of a pixel each: twelve pixels in all, so a fit every few pixels.
    let fits = 0;
    for (let i = 1; i <= 100; i++) fits += moved(i * 0.12);
    expect(fits).toBeGreaterThan(0);
    expect(fits).toBeLessThanOrEqual(4);
  });

  it('nor when the telling goes on by less than anything on screen can show', () => {
    const { moved } = playing();
    moved(0);
    expect(moved(0, VIEW.t! + 1e-7)).toBe(0);
  });

  it('again once the camera has moved a few pixels', () => {
    const { moved } = playing();
    moved(0);
    expect(moved(5)).toBe(1);
  });

  it('and after a drag up the screen', () => {
    const { moved, dragged } = playing();
    moved(0);
    expect(dragged(5)).toBe(1);
  });

  it('and whether a sea has room for its name is not asked again for every step of a zoom', () => {
    const { moved, camera } = playing();
    const zoomed = (by: number) => {
      camera.zoom *= by;
      camera.updateProjectionMatrix();
      return moved(0);
    };
    moved(0);
    seen.soundings = 0;
    zoomed(1.1); // far enough to ask afresh
    const once = seen.soundings;
    expect(once).toBeGreaterThan(0);
    let fits = 0;
    for (let i = 0; i < 8; i++) fits += zoomed(1.01); // eight per cent in all, a fit at every step
    expect(fits).toBe(8);
    expect(seen.soundings - once).toBeLessThanOrEqual(3 * once);
  });

  it('and a name fitted to the snapped view is still whole on the screen as it is drawn', () => {
    const cut: string[] = [];
    for (const view of [{ year: 'third-age/3019' }, { year: 'third-age/2941' }]) {
      const { stage } = worldPage(view);
      const camera = stage.camera as THREE.OrthographicCamera;
      const pixel = (2 * camera.top) / (camera.zoom * PHONE.h);
      const from = camera.position.x;
      for (let i = 0; i < 240; i++) {
        camera.position.x = from + i * 0.5 * pixel;
        camera.updateMatrixWorld();
        stage.update(0, 0);
        for (const o of stage.scene.children as unknown as { element?: { textContent: string; className: string; offsetWidth: number; style: Record<string, string> }; visible: boolean; position: THREE.Vector3 }[]) {
          if (!o.visible || !o.element?.className.startsWith('world-label')) continue;
          const x = (o.position.clone().project(camera).x * 0.5 + 0.5) * PHONE.w + parseFloat(o.element.style.marginLeft ?? '0');
          const half = o.element.offsetWidth / 2;
          // Half a pixel for the margin, which is set in whole ones.
          if (x - half < -0.5 || x + half > PHONE.w + 0.5) cut.push(`${view.year} +${i / 2}px: ${o.element.textContent}`);
        }
      }
    }
    expect(cut).toEqual([]);
  });

  it('nor on a camera turned elsewhere for a frame, as the controls leave it before their first update', () => {
    const turned = playing();
    turned.camera.lookAt(0, 0, 0);
    turned.moved(40 * 0.37);
    const steady = playing();
    steady.moved(40 * 0.37);
    expect(turned.shown()).toEqual(steady.shown());
  });

  it('and the fit does not depend on the way to the view', () => {
    const crept = playing();
    for (let i = 0; i <= 40; i++) crept.moved(i * 0.37);
    const jumped = playing();
    jumped.moved(40 * 0.37);
    expect(crept.shown()).toEqual(jumped.shown());
  });
});

// The review of PR 211: a road's line over the land is costly to build. One for each leg serves every name
// (since #237 places' names keep off the ribbons too, where before a coarser line of their own did).
describe('the road lines names keep off (#212)', () => {
  const built = (view: View) => {
    seen.lines = 0;
    const { scope } = worldPage(view);
    return { lines: seen.lines, legs: scope!.roads.reduce((n, r) => n + r.legs.length, 0) };
  };

  it('are built once for each leg on a map with no hosts', () => {
    const { lines, legs } = built({ year: 'third-age/3019' });
    expect(legs).toBeGreaterThan(0);
    expect(lines).toBe(legs);
  });

  it('and no more where there are hosts to name', () => {
    const { lines, legs } = built(VIEW);
    expect(lines).toBe(legs);
  });
});
