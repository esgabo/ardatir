// What a scene of the Quest of Erebor sounds like fits where it happens (#477): a scene inside the
// Mountain does not play its outdoor slopes, and one out of doors does not play a room with a fire.
// The place says so unless the staging names its own scape (`scape`, src/sound/scape.ts).

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build';
import type { EventDetail } from '../src/data/types';
import { SCAPES, scapeFor } from '../src/sound/scape';

const root = path.resolve(import.meta.dirname, '..');
const { details } = buildContent(path.join(root, 'content'));
const scene = (id: string) => details.find((d) => d.id === id) as EventDetail;

describe('the sound of a scene fits where it happens', () => {
  it.each([
    // inside the Mountain: the treasure hall and Thorin's tomb
    ['bilbo-meets-smaug', 'cave'],
    ['not-at-home', 'cave'],
    ['thorin-is-laid-to-rest', 'cave'],
    // out of doors, in places whose own sound is a room with a fire
    ['bilbo-runs-to-the-green-dragon', 'shire'],
    ['the-auction-at-bag-end', 'shire'],
  ])('%s sounds like %s', (id, scape) => {
    expect(scapeFor(scene(id).place, scene(id).scape)).toBe(SCAPES[scape]);
  });
});
