// `npm run content -- show <id>` (#96): run as the real CLI, so exit codes and writes are real,
// and the lookup itself against the fixture, so each kind can be said exactly.
// Every CLI run gets its own copy of the repo with no public/, so no test writes the working
// tree and none depends on another having run first.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildContent, describe as summarise } from '../scripts/content/build.ts';
import { closestIds, findThings, formatThing } from '../scripts/content/show.ts';

const root = path.resolve(import.meta.dirname, '..');
const fixture = buildContent(path.join(import.meta.dirname, 'fixtures/valid/content')).index;
const real = buildContent(path.join(root, 'content'));
const TIMEOUT = 30_000;

const sandboxes: string[] = [];
afterAll(() => sandboxes.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/**
 * Runs the CLI in a fresh copy of the repo, which it takes as its root. The code is copied, since
 * a link would resolve back to the working tree; what it only reads is linked.
 */
function cli(...args: string[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ardatir-show-'));
  sandboxes.push(dir);
  for (const f of ['package.json', 'scripts', 'src']) fs.cpSync(path.join(root, f), path.join(dir, f), { recursive: true });
  for (const f of ['content', 'assets', 'node_modules']) fs.symlinkSync(path.join(root, f), path.join(dir, f));
  const r = spawnSync(process.execPath, [path.join(dir, 'scripts/content/cli.ts'), ...args], { encoding: 'utf8' });
  const publicDir = path.join(dir, 'public');
  return { ...r, publicDir, wrote: fs.existsSync(publicDir) };
}

describe('show: the command', () => {
  it('show bilbo prints kind, both names and event ids, exits 0 and writes nothing', () => {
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
    expect(r.wrote).toBe(false);
  }, TIMEOUT);

  it('show BILBO finds bilbo whatever the letter case, prints its id as stored, exits 0 and writes nothing', () => {
    const upper = cli('show', 'BILBO');
    const lower = cli('show', 'bilbo');
    expect(upper.status).toBe(0);
    expect(upper.stdout).toBe(lower.stdout);
    expect(upper.stdout.startsWith('bilbo\n')).toBe(true);
    expect(upper.wrote).toBe(false);
  }, TIMEOUT);

  it('show with no id prints a one-line usage message, exits 1 and writes nothing', () => {
    const r = cli('show');
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr).toBe('usage: npm run content [-- show <id>]\n');
    expect(r.wrote).toBe(false);
  }, TIMEOUT);

  it('an unknown id prints the three closest known ids, exits 1 and writes nothing', () => {
    const r = cli('show', 'bilbo-baginz');
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    const suggested = r.stderr.match(/^unknown id "bilbo-baginz"; closest: (.+)\n$/)![1].split(', ');
    expect(suggested).toHaveLength(3);
    expect(suggested).toContain('bilbo');
    expect(r.wrote).toBe(false);
  }, TIMEOUT);

  it('show Bilbo-Baginz suggests bilbo first, exits 1 and writes nothing', () => {
    const r = cli('show', 'Bilbo-Baginz');
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr).toMatch(/^unknown id "Bilbo-Baginz"; closest: bilbo, /);
    expect(r.wrote).toBe(false);
  }, TIMEOUT);

  it('any other argument, or one too many, prints the usage line, exits 1 and writes nothing', () => {
    for (const args of [['shwo', 'bilbo'], ['--help'], ['show', 'bilbo', 'gandalf']]) {
      const r = cli(...args);
      expect(r.status).toBe(1);
      expect(r.stderr).toBe('usage: npm run content [-- show <id>]\n');
      expect(r.wrote).toBe(false);
    }
  }, TIMEOUT);

  it('with no arguments prints the build summary and writes public/data as before', () => {
    const r = cli();
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`${summarise(real)}\n`);
    expect(fs.readFileSync(path.join(r.publicDir, 'data/index.json'), 'utf8')).toBe(JSON.stringify(real.index));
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

  it('says an arc\'s and an event\'s status, and no other kind\'s (the telling\'s own, as staged)', () => {
    const arc = real.index.arcs.find((a) => a.id === 'the-quest-of-erebor')!;
    expect(arc.status).toBe('staged');
    expect(formatThing(findThings(real.index, 'the-quest-of-erebor')[0])).toContain('\n  status:  staged\n');
    const event = real.index.events.find((e) => e.id === 'unexpected-party')!;
    expect(formatThing(findThings(real.index, 'unexpected-party').find((t) => t.kind === 'event')!))
      .toContain(`\n  status:  ${event.status}\n`);
    expect(formatThing(findThings(real.index, 'bilbo')[0])).not.toContain('status:');
    expect(formatThing({ id: 'x', kind: 'arc', name: { en: 'X' }, events: [], status: 'outline' }))
      .toBe('x\n  kind:    arc\n  status:  outline\n  English: X\n  Spanish: no Spanish yet\n  events:  none');
  });

  it('says "no Spanish yet" and "none" when there is nothing', () => {
    expect(formatThing({ id: 'x', kind: 'place', name: { en: 'X' }, events: [] }))
      .toBe('x\n  kind:    place\n  English: X\n  Spanish: no Spanish yet\n  events:  none');
  });

  it('the lookup and the suggestions ignore letter case', () => {
    expect(findThings(real.index, 'BILBO')).toEqual(findThings(real.index, 'bilbo'));
    expect(findThings(real.index, 'Shelobs-Lair').map((t) => t.kind)).toEqual(['place', 'event']);
    expect(closestIds(real.index, 'BILBO')[0]).toBe('bilbo');
    expect(closestIds(real.index, 'Bilbo-Baginz')).toEqual(closestIds(real.index, 'bilbo-baginz'));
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
