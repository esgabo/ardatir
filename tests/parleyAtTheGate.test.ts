// The parley at the Front Gate (#248, goal #242): ch. 17 opens at the Gate, not in the valley, so it
// is a scene of its own, out of the battle's first passage.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { passageText } from '../scripts/narration/text.ts';

const root = path.resolve(import.meta.dirname, '..');
const real = buildContent(path.join(root, 'content'));
const ID = 'the-parley-at-the-gate';
const parley = real.details.find((d) => d.id === ID)!;
const battle = real.details.find((d) => d.id === 'battle-of-five-armies')!;
/** The fastest a muted passage may run, in words a minute. */
const PACE = { en: 160, es: 165 } as const;

describe('the parley at the Front Gate', () => {
  it('is a staged scene of the Quest, at the Mountain, between the Arkenstone and the battle', () => {
    expect(parley.status).toBe('staged');
    expect(parley.place).toBe('erebor');
    expect(parley.arcs).toContain('the-quest-of-erebor');
    const ids = real.index.events.map((e) => e.id);
    const at = ids.indexOf(ID);
    expect([ids[at - 1], ids[at + 1]]).toEqual(['the-arkenstone', 'battle-of-five-armies']);
  });

  it('tells four to six passages, each read slowly enough on the muted clock', () => {
    expect(parley.narration.length).toBeGreaterThanOrEqual(4);
    expect(parley.narration.length).toBeLessThanOrEqual(6);
    parley.narration.forEach((n, i) => {
      const seconds = ((parley.narration[i + 1]?.t ?? 1) - n.t) * parley.durationSeconds;
      for (const lang of ['en', 'es'] as const) {
        const words = passageText(n, lang).split(/\s+/).length;
        expect((words / seconds) * 60, `${n.id} (${lang})`).toBeLessThan(PACE[lang]);
      }
    });
  });

  it('is what the battle follows from, and the battle no longer tells it', () => {
    expect(battle.narration.map((n) => n.id)).not.toContain('wrath');
    expect(battle.narration[0]).toMatchObject({ id: 'brink', t: 0 });
    for (const n of battle.narration) expect(n.text.en).not.toContain('Arkenstone');
    expect(battle.links).toContainEqual(expect.objectContaining({ to: ID, type: 'enabled-by' }));
  });

  it('is reached by the arc’s telling, between the Arkenstone and the battle', () => {
    const scenes = real.arcDetails.find((a) => a.id === 'the-quest-of-erebor')!.scenes;
    const t = (id: string) => scenes.find((s) => s.event === id)!.t;
    expect(t(ID)).toBeGreaterThan(t('the-arkenstone'));
    expect(t(ID)).toBeLessThan(t('battle-of-five-armies'));
  });
});
