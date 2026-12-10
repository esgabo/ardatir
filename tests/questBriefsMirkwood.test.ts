// The text of the Quest of Erebor is settled before anything is animated (goal #242): each event
// named here has a scene brief at the top of its staging.yaml, which the kit and staging issues
// build from, passages of at most three sentences, and every passage and thought in both languages.
// This file holds #245's events; #244's are in questBriefs.test.ts (PR #315), under the same checks.
// The two were written side by side, so they can be joined into one list once both are merged.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { passageText } from '../scripts/narration/text.ts';
import { LANGS } from '../src/data/types.ts';

const root = path.resolve(import.meta.dirname, '..');
const real = buildContent(path.join(root, 'content'));
const eventsDir = path.join(root, 'content/events/third-age');

const BRIEFED = [
  // #245: Beorn to the secret door
  'guests-of-beorn',
  'gandalf-leaves-the-company',
  'spiders-of-mirkwood',
  'prisoners-of-the-elvenking',
  'barrels-out-of-bond',
  'welcome-at-lake-town',
  'the-secret-door',
];

const HEADINGS = ['Tile', 'Off the tile', 'Order', 'Hour', 'Cast'];

/** The comment lines before the staging's first key. */
function header(id: string): string[] {
  const folder = fs.readdirSync(eventsDir).find((d) => d.endsWith(`-${id}`))!;
  const lines = fs.readFileSync(path.join(eventsDir, folder, 'staging.yaml'), 'utf8').split('\n');
  return lines.slice(0, lines.findIndex((l) => !l.startsWith('#')));
}

const sentences = (text: string) => text.split(/[.!?…]+["»”')]*(?=\s|$)/).filter((s) => s.trim()).length;

describe.each(BRIEFED)('the text of %s', (id) => {
  const event = real.details.find((d) => d.id === id)!;

  it('has a scene brief with the five headings, in order, at the top of its staging', () => {
    const found = header(id).map((l) => /^# ([A-Z][A-Za-z ]+):/.exec(l)?.[1]).filter((h) => h && HEADINGS.includes(h));
    expect(found).toEqual(HEADINGS);
  });

  it('says every passage and thought in each language', () => {
    const texts = [...event.narration.map((n) => n.text), ...event.tracks.flatMap((k) => k.keyframes.flatMap((f) => (f.thought ? [f.thought] : [])))];
    for (const text of texts) for (const lang of LANGS) expect(text[lang]?.trim(), `${lang}: ${text.en}`).toBeTruthy();
  });

  it('keeps each passage to three sentences', () => {
    for (const n of event.narration) {
      for (const lang of LANGS) expect(sentences(passageText(n, lang)), `${n.id} (${lang})`).toBeLessThanOrEqual(3);
    }
  });
});
