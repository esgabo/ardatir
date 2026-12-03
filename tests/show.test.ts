// `npm run content -- show <id>` (#96): run as the real CLI, so exit codes and writes are real,
// and the lookup itself against the fixture, so each kind can be said exactly.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent, describe as summarise } from '../scripts/content/build.ts';
import { closestIds, findThings, formatThing } from '../scripts/content/show.ts';

const root = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(root, 'public');
const fixture = buildContent(path.join(import.meta.dirname, 'fixtures/valid/content')).index;
const real = buildContent(path.join(root, 'content'));
const TIMEOUT = 30_000;

const cli = (...args: string[]) =>
  spawnSync(process.execPath, [path.join(root, 'scripts/content/cli.ts'), ...args], { encoding: 'utf8' });

/** Every file under public/ with when it was last written: any write, or rebuild, changes it. */
function publicState(): string[] {
  if (!fs.existsSync(publicDir)) return [];
  return fs.readdirSync(publicDir, { recursive: true, encoding: 'utf8' }).sort()
    .map((f) => {
      const s = fs.statSync(path.join(publicDir, f), { bigint: true });
      return `${f} ${s.ino} ${s.mtimeNs}`;
    });
}

describe('show: the command', () => {
  it('show bilbo prints kind, both names and event ids, exits 0 and writes nothing', () => {
    const before = publicState();
    const r = cli('show', 'bilbo');
    expect(r.status).toBe(0);
    expect(real.index.byCharacter.bilbo.length).toBeGreaterThan(0);
    expect(r.stdout).toBe([
      'bilbo',
      '  kind:    character',
      '  English: Bilbo Baggins',
      '  Spanish: Bilbo Bolsón',
      `  events:  ${real.index.byCharacter.bilbo.join(', ')}`,
      '',
    ].join('\n'));
    expect(publicState()).toEqual(before);
  }, TIMEOUT);

  it('show with no id prints a one-line usage message, exits 1 and writes nothing', () => {
    const before = publicState();
    const r = cli('show');
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr).toBe('usage: npm run content [-- show <id>]\n');
    expect(publicState()).toEqual(before);
  }, TIMEOUT);

  it('an unknown id prints the three closest known ids, exits 1 and writes nothing', () => {
    const before = publicState();
    const r = cli('show', 'bilbo-baginz');
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    const suggested = r.stderr.match(/^unknown id "bilbo-baginz"; closest: (.+)\n$/)![1].split(', ');
    expect(suggested).toHaveLength(3);
    expect(suggested).toContain('bilbo');
    expect(publicState()).toEqual(before);
  }, TIMEOUT);

  it('any other argument, or one too many, prints the usage line, exits 1 and writes nothing', () => {
    const before = publicState();
    for (const args of [['shwo', 'bilbo'], ['--help'], ['show', 'bilbo', 'gandalf']]) {
      const r = cli(...args);
      expect(r.status).toBe(1);
      expect(r.stderr).toBe('usage: npm run content [-- show <id>]\n');
    }
    expect(publicState()).toEqual(before);
  }, TIMEOUT);

  it('with no arguments prints the build summary and writes public/data as before', () => {
    const r = cli();
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`${summarise(real)}\n`);
    expect(fs.readFileSync(path.join(publicDir, 'data/index.json'), 'utf8')).toBe(JSON.stringify(real.index));
  }, TIMEOUT);
});

describe('show: the lookup', () => {
  const kinds = (id: string) => findThings(fixture, id).map((t) => t.kind);

  it('covers ages, characters, places, arcs, journeys, factions and events', () => {
    const one = {
      age: fixture.ages[0].id, character: 'bilbo', place: 'bag-end', arc: 'the-quest',
      journey: 'the-road', faction: 'bagginses', event: fixture.events[0].id,
    };
    for (const [kind, id] of Object.entries(one)) expect(kinds(id), id).toContain(kind);
  });

  it('gives each kind the events it appears in', () => {
    const events = (id: string) => findThings(fixture, id)[0].events;
    const age = fixture.events[0].age;
    expect(events(age)).toEqual(fixture.events.filter((e) => e.age === age).map((e) => e.id));
    expect(events('bilbo')).toEqual(fixture.byCharacter.bilbo);
    expect(events('bag-end')).toEqual(fixture.byPlace['bag-end']);
    expect(events('the-quest')).toEqual(fixture.arcs.find((a) => a.id === 'the-quest')!.events);
    expect(events('the-road')).toEqual(fixture.journeys.find((j) => j.id === 'the-road')!.events);
    expect(events('bagginses')).toEqual(fixture.byFaction.bagginses);
  });

  it('an event appears in its own id', () => {
    const id = fixture.events[0].id;
    expect(findThings(fixture, id)[0].events).toEqual([id]);
  });

  it('prints every match when an id names more than one thing', () => {
    expect(findThings(real.index, 'shelobs-lair').map((t) => t.kind)).toEqual(['place', 'event']);
    const r = cli('show', 'shelobs-lair');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('kind:    place');
    expect(r.stdout).toContain('kind:    event');
  }, TIMEOUT);

  it('says "no Spanish yet" and "none" when there is nothing', () => {
    expect(formatThing({ id: 'x', kind: 'place', name: { en: 'X' }, events: [] }))
      .toBe('x\n  kind:    place\n  English: X\n  Spanish: no Spanish yet\n  events:  none');
  });

  it('suggests at most three ids, nearest first, without repeats', () => {
    expect(closestIds(fixture, 'bilbp')[0]).toBe('bilbo');
    expect(closestIds(fixture, 'bag-ends')[0]).toBe('bag-end');
    const got = closestIds(real.index, 'shelobs-lai');
    expect(got).toHaveLength(3);
    expect(new Set(got).size).toBe(3);
    expect(got[0]).toBe('shelobs-lair');
  });
});
