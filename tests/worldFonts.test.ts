// A host's name is as wide as its font draws it, and the web font may come late (#219): the names measured in the
// fallback are measured again when it does, and the fit ends as it would have had the font been there from the start.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { webFonts, worldPage, type Widths } from './helpers/worldPage.ts';

afterEach(() => vi.unstubAllGlobals());

const HOSTS = ['Dwarves of the Iron Hills', 'Elves of Mirkwood', 'Men of Lake-town', "Thorin's Company", 'Goblins of the Misty Mountains', 'The Wargs', 'Eagles of the Misty Mountains', 'Beorn'];
/** As Chromium draws them in Cormorant Garamond at 390x844 (tests/worldNames.real.test.ts), and in a wider serif. */
const CORMORANT: Widths = Object.fromEntries(['Dale', 'The Lonely Mountain', ...HOSTS].map((name, i) => [name, [24, 117, 77, 63, 64, 59, 93, 62, 93, 42][i]]));
const FALLBACK: Widths = Object.fromEntries(Object.entries(CORMORANT).map(([name, w]) => [name, Math.round(w * 1.45)]));
const VIEW = { arc: 'the-quest-of-erebor', t: 0.862 };

/** Every name on show, with how it is set off from its point. */
const laid = (page: ReturnType<typeof worldPage>) => (page.stage.scene.children as unknown as { element?: { className: string; textContent: string; style: Record<string, string>; kids: { textContent: string }[] }; visible: boolean }[])
  .filter((o) => o.visible && /^world-(label|host)/.test(o.element?.className ?? ''))
  .map((o) => `${o.element!.className}:${o.element!.kids[1]?.textContent ?? o.element!.textContent}:${o.element!.style.marginLeft},${o.element!.style.marginTop}`)
  .sort();

/** The same moment drawn a few frames more, as a paused page goes on drawing it. */
const settle = (page: ReturnType<typeof worldPage>) => { for (let i = 0; i < 4; i++) page.stage.update(VIEW.t, 0); };

function fromTheStart(): string[] {
  const page = worldPage({ ...VIEW, widths: { ...CORMORANT } });
  settle(page);
  const names = laid(page);
  vi.unstubAllGlobals();
  return names;
}

describe('the web font comes after the names were measured (#219)', () => {
  it('the fallback fits the names differently, or there would be nothing to put right', () => {
    const page = worldPage({ ...VIEW, widths: { ...FALLBACK } });
    settle(page);
    expect(laid(page)).not.toEqual(fromTheStart());
  });

  it.each(['loadingdone', 'ready'] as const)('measured again on `%s`, and fitted as if it had been there', async (how) => {
    const wanted = fromTheStart();
    const widths = { ...FALLBACK }, fonts = webFonts();
    const page = worldPage({ ...VIEW, widths, fonts });
    settle(page);
    Object.assign(widths, CORMORANT); // the face is drawn now: every name on the page is its true width
    await fonts.arrive(how);
    settle(page);
    expect(laid(page)).toEqual(wanted);
  });

  it('stops listening once the stage is let go', () => {
    const fonts = webFonts();
    const page = worldPage({ ...VIEW, widths: { ...CORMORANT }, fonts });
    expect(fonts.listeners()).toBe(1);
    page.stage.dispose();
    expect(fonts.listeners()).toBe(0);
  });

  it('a name that is not on the page yet has no width to take: it is measured once it is there', () => {
    const wanted = fromTheStart();
    let onPage = false;
    const page = worldPage({ ...VIEW, widths: { ...CORMORANT }, onPage: () => onPage });
    settle(page); // as the warm-up and the first frame run, before the renderer has put a name on the page
    onPage = true;
    settle(page);
    expect(laid(page)).toEqual(wanted);
  });
});
