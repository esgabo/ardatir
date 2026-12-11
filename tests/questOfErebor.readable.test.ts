// A muted visitor can keep up with every scene of the Quest of Erebor (#242, #250) that has no kit
// yet. The kit scenes are paced by their own staging issues, which add them to
// questOfErebor.finished.test.ts; a scene given a `set` leaves this list by itself.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { expectReadable } from './helpers/scene.ts';

const built = buildContent(path.resolve(import.meta.dirname, '../content'));
const arc = built.details.filter((d) => d.arcs.includes('the-quest-of-erebor'));
const unkitted = arc.filter((d) => !d.set);

it('finds the scenes of the arc', () => {
  expect(arc.length).toBeGreaterThanOrEqual(29);
});

describe.each(unkitted.map((d) => [d.id, d] as const))('%s', (_id, detail) => {
  it('can be read muted', () => expectReadable(detail));
});
