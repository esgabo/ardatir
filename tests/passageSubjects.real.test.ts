// The place a passage is about stays clear of the caption (#237): in every telling, at every passage, on a desktop
// (the sidebar open and shut) and a phone, in both languages. The cure is the telling's own camera, never the map.
//
// A passage may be about more than one place, listed in the order its words come to them. The first is in view from
// the start of the passage to its middle; the others are in view at its middle (the camera may still be on its way);
// none is under the caption at any moment. After the middle a place may leave the screen, as the camera travels on.
//
// Which place a passage is about is said here, not in content/: a new telling or a new passage fails until it has
// its row (an empty list for a passage about no place). The caption's height is worked from the passage's words,
// calibrated against Chromium so that it is never less than the page draws, and at most a line more.

import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { framingWidth, MAP_VIEW } from '../src/scene/framing.ts';
import { heightAt } from '../src/scene/mapTerrain.ts';
import { mapPoint } from '../src/scene/mapView.ts';
import type { Lang } from '../src/data/types.ts';
import { content, DESKTOP, PHONE, worldPage } from './helpers/worldPage.ts';

afterEach(() => vi.unstubAllGlobals());

const SUBJECTS: Record<string, Record<string, readonly string[]>> = {
  'the-fall-of-gondolin': {
    hidden: ['gondolin'], tuor: ['gondolin'], treason: ['angband'], assault: ['gondolin'], city: ['gondolin'],
    tower: ['gondolin'], secret: ['gondolin'], cleft: ['cirith-thoronath'], havens: ['havens-of-sirion'], after: ['havens-of-sirion'],
  },
  'the-quest-of-erebor': {
    bree: ['prancing-pony'], hobbit: ['bag-end'], road: ['trollshaws', 'rivendell'], mountains: ['goblin-town'],
    forest: ['beorns-house', 'forest-gate'], elvenking: ['elvenking-halls'], dragon: ['erebor', 'lake-town'],
    gathering: ['erebor'], armies: ['erebor'], home: ['erebor', 'bag-end'],
  },
};

/** The caption as style.css sets it in each window: its sides, its foot, the width of its words, a line's height, a letter's width. */
const SCREENS = {
  desktop: { size: DESKTOP, left: 70, right: 830, foot: 696, words: 724, line: 30.8, letter: 8.5, bar: 54 },
  'desktop, sidebar shut': { size: { w: 1204, h: 800 }, left: 222, right: 982, foot: 696, words: 724, line: 30.8, letter: 8.5, bar: 54 },
  phone: { size: PHONE, left: 12, right: 378, foot: 704, words: 330, line: 23.8, letter: 7, bar: 57 },
} as const;

/** The caption's top edge for these words. */
function captionTop(text: string, screen: (typeof SCREENS)[keyof typeof SCREENS]): number {
  let lines = 1, used = 0;
  for (const word of text.split(/\s+/)) {
    const w = word.length * screen.letter;
    if (used && used + screen.letter + w > screen.words) { lines++; used = w; } else used += (used ? screen.letter : 0) + w;
  }
  return screen.foot - (lines * screen.line + 20);
}

/** Half the side of a scene's diamond, with a little over. */
const MARK = 14;

describe('every passage of every telling says what it is about', () => {
  it('has a row for each, naming places on the telling\'s own map', () => {
    expect(Object.keys(SUBJECTS).sort()).toEqual(content.arcDetails.map((a) => a.id).sort());
    for (const arc of content.arcDetails) {
      expect(Object.keys(SUBJECTS[arc.id]), arc.id).toEqual(arc.narration.map((p) => p.id));
      for (const id of Object.values(SUBJECTS[arc.id]).flat()) {
        expect(mapPoint(content.index.places.find((p) => p.id === id)!, arc.map), `${arc.id}: ${id}`).toBeDefined();
      }
    }
  });
});

describe.each(Object.keys(SUBJECTS))('%s: what a passage is about is never under its words (#237)', (arcId) => {
  const arc = content.arcDetails.find((a) => a.id === arcId)!;
  const geo = content.geographies.find((g) => g.id === arc.map)!;

  it.each(Object.keys(SCREENS) as (keyof typeof SCREENS)[])('on a %s: what it opens on is in view to its middle, what it goes on to is in view there, and none is ever under the caption', (name) => {
    const screen = SCREENS[name], { size } = screen;
    const page = worldPage({ arc: arcId, size });
    const camera = page.stage.camera as THREE.OrthographicCamera;
    /** Where the place's diamond (or pin) falls at `t`. */
    const at = (id: string, t: number) => {
      const shot = page.stage.framing!(t)!;
      camera.position.set(shot.x, MAP_VIEW.y * 300, shot.z + MAP_VIEW.z * 300);
      camera.zoom = page.stage.zoomFor!(framingWidth(shot, size.w / size.h), size.w / size.h);
      camera.lookAt(shot.x, 0, shot.z);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const pt = page.scope!.diamonds.find((d) => d.place === id) ?? mapPoint(content.index.places.find((p) => p.id === id)!, arc.map)!;
      const v = new THREE.Vector3(pt.x, Math.max(0, heightAt(geo, pt.x, pt.z)) + 0.5, pt.z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.w, y: (-v.y * 0.5 + 0.5) * size.h };
    };
    const wrong: string[] = [];
    arc.narration.forEach((passage, i) => {
      const to = arc.narration[i + 1]?.t ?? 1;
      const top = Math.min(...(['en', 'es'] as Lang[]).map((lang) => captionTop(passage.text[lang]!, screen)));
      SUBJECTS[arcId][passage.id].forEach((id, n) => {
        const bad = new Map<string, number[]>();
        for (let k = 0; k <= 60; k++) {
          const t = passage.t + ((to - passage.t) * k) / 60.001;
          const p = at(id, t);
          const under = p.y + MARK > top && p.y - MARK < screen.foot && p.x + MARK > screen.left && p.x - MARK < screen.right;
          const seen = p.x >= MARK && p.x <= size.w - MARK && p.y - MARK >= screen.bar && p.y + MARK <= size.h;
          const due = n === 0 ? k <= 30 : k === 30;
          const why = under ? 'under the caption' : due && !seen ? 'out of view' : undefined;
          if (why) bad.set(why, [...(bad.get(why) ?? []), t]);
        }
        for (const [why, ts] of bad) wrong.push(`${passage.id}: ${id} ${why} from ${ts[0].toFixed(3)} to ${ts[ts.length - 1].toFixed(3)}`);
      });
    });
    expect(wrong).toEqual([]);
  });
});

describe('the Fall of Gondolin as the host comes over the mountains (#237)', () => {
  it.each([['desktop, sidebar shut', 'en'], ['desktop', 'en'], ['desktop', 'es'], ['phone', 'en'], ['phone', 'es']] as const)('on a %s (%s), t = 0.29: Gondolin\'s diamond is there and the city is named', (screen, lang) => {
    const { size } = SCREENS[screen];
    const page = worldPage({ arc: 'the-fall-of-gondolin', t: 0.29, lang, size });
    expect(page.name('Gondolin'), `named: ${page.names.map((n) => n.text)}`).toBeDefined();
    expect(page.name('Gondolin')!.b).toBeLessThan(captionTop(content.arcDetails.find((a) => a.id === 'the-fall-of-gondolin')!.narration.find((p) => p.id === 'assault')!.text[lang]!, SCREENS[screen]));
  });
});
