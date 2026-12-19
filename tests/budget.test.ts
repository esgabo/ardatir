// The download budgets (scripts/budget.ts), measured on a small made-up dist/.

import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { BUDGETS, measure, report } from '../scripts/budget.ts';
import { Narration } from '../src/narration.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ardatir-budget-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const FONTS = 'https://fonts.googleapis.com/css2?family=Inter&display=swap';
/** Compressible, so a file counted raw and one counted gzipped can't be confused. */
const text = (word: string) => `${word} `.repeat(200);

const MANIFEST = {
  'index.html': { file: 'assets/index.js', name: 'index', isEntry: true, imports: ['_three.js', '_shared.js'], dynamicImports: ['src/scene/cosmos.ts', 'src/scene/dioramaStage.ts', 'src/kin.ts'], css: ['assets/index.css'] },
  '_three.js': { file: 'assets/three.js', name: 'three' },
  '_shared.js': { file: 'assets/shared.js', name: 'shared' },
  '_util.js': { file: 'assets/util.js', name: 'util' },
  'src/scene/cosmos.ts': { file: 'assets/cosmos.js', name: 'cosmos', imports: ['_three.js'], dynamicImports: ['src/scene/cosmosTrees.ts'] },
  'src/scene/cosmosTrees.ts': { file: 'assets/trees.js', name: 'cosmosTrees', imports: ['_three.js', '_lands.js', 'src/scene/cosmos.ts'] },
  '_lands.js': { file: 'assets/lands.js', name: 'cosmosLands' },
  'src/scene/dioramaStage.ts': { file: 'assets/diorama.js', name: 'dioramaStage', imports: ['_three.js', '_util.js', 'index.html'] },
  'src/scene/armies.ts': { file: 'assets/armies.js', name: 'armies', imports: ['_three.js', '_util.js'] },
  'src/scene/models.ts': { file: 'assets/models.js', name: 'models', imports: ['_three.js'] },
  'src/scene/sets.ts': { file: 'assets/sets.js', name: 'sets', imports: ['src/scene/models.ts'] },
  'src/scene/worldStage.ts': { file: 'assets/world.js', name: 'worldStage', imports: ['_three.js', '_util.js'] },
  'src/kin.ts': { file: 'assets/kin.js', name: 'kin' },
};

/** A dist/ with two diorama events that share a model and one cosmos event. `extra` adds or replaces files. */
let n = 0;
function dist(extra: Record<string, string | Uint8Array> = {}): string {
  const dir = path.join(tmp, `dist-${n++}`);
  const model = (name: string, bytes: number) => ({ src: `data/models/${name}.glb`, bytes, kind: name === 'kit' ? 'set' : 'model' });
  const files: Record<string, string | Uint8Array> = {
    '.vite/manifest.json': JSON.stringify(MANIFEST),
    'index.html': `<link rel="preconnect" href="https://fonts.googleapis.com" /><link href="${FONTS}" rel="stylesheet" />${text('html')}`,
    ...Object.fromEntries(['index', 'three', 'shared', 'util', 'cosmos', 'diorama', 'models', 'sets', 'world', 'kin', 'trees', 'lands', 'armies'].map((f) => [`assets/${f}.js`, text(f)])),
    'assets/index.css': text('css'),
    'data/index.json': JSON.stringify({ events: [{ id: 'unstaged' }, { id: 'mutton', stage: 'diorama' }, { id: 'music', stage: 'cosmos' }], pad: text('index') }),
    'data/maps/small.json': '{}',
    'data/maps/large.json': text('mountains'),
    'data/models/kit.glb': 'k'.repeat(4000),
    'data/models/bilbo.glb': 'b'.repeat(3000),
    'data/models/troll.glb': 't'.repeat(2000),
    'data/audio/party/en.mp3': 'a'.repeat(9000),
    'data/events/party.json': JSON.stringify({ id: 'party', stage: 'diorama', payload: [model('kit', 4000), model('bilbo', 3000), { src: 'data/audio/party/en.mp3', bytes: 9000, kind: 'recording' }] }),
    'data/events/mutton.json': JSON.stringify({ id: 'mutton', stage: 'diorama', armies: [{ faction: 'goblins' }], payload: [model('bilbo', 3000), model('troll', 2000)] }),
    'data/events/music.json': JSON.stringify({ id: 'music', stage: 'cosmos', durationSeconds: 60, audioFiles: { en: { src: 'data/audio/music/en.mp3' }, es: { src: 'data/audio/music/es.mp3' } }, payload: [{ src: 'data/audio/music/en.mp3', bytes: 5000, kind: 'recording' }, { src: 'data/audio/music/es.mp3', bytes: 7000, kind: 'recording' }] }),
    'data/audio/music/en.mp3': 'e'.repeat(5000),
    'data/audio/music/es.mp3': 's'.repeat(7000),
    'data/arcs/quest.json': JSON.stringify({ id: 'quest', map: 'small', audioFiles: { en: { src: 'data/audio/arc/quest/en.mp3' } } }),
    'data/audio/arc/quest/en.mp3': 'q'.repeat(6000),
    ...extra,
  };
  for (const [f, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), content);
  }
  return dir;
}

const gz = (dir: string, f: string) => gzipSync(fs.readFileSync(path.join(dir, f))).length;
const item = (dir: string, name: string) => measure(dir).items.find((i) => i.name === name)!;
const paths = (i: { files: { path: string }[] }) => i.files.map((f) => f.path).sort();

describe('download budgets', () => {
  it("first load counts the entry chunk, its static imports, the CSS, three, the cosmos chunk, index.json and the front door's event, gzipped", () => {
    const d = dist();
    const wanted = ['index.html', 'assets/index.js', 'assets/shared.js', 'assets/index.css', 'assets/three.js', 'assets/cosmos.js', 'data/index.json', 'data/events/music.json'];
    const first = item(d, 'first load');
    expect(paths(first)).toEqual([...wanted].sort());
    expect(first.bytes).toBe(wanted.reduce((sum, f) => sum + gz(d, f), 0));
  });

  it('measures index.json on its own', () => {
    const d = dist();
    expect(item(d, 'index.json').bytes).toBe(gz(d, 'data/index.json'));
  });

  it('a cold event counts each model once, raw, and not its recording', () => {
    const d = dist();
    const party = item(d, 'party');
    expect(paths(party)).toEqual([
      'assets/diorama.js', 'assets/models.js', 'assets/sets.js', 'assets/util.js',
      'data/events/party.json', 'data/models/bilbo.glb', 'data/models/kit.glb',
    ]);
    const gzipped = ['assets/diorama.js', 'assets/models.js', 'assets/sets.js', 'assets/util.js', 'data/events/party.json'];
    expect(party.bytes).toBe(4000 + 3000 + gzipped.reduce((sum, f) => sum + gz(d, f), 0));
  });

  it('a model two events share is counted in each', () => {
    const d = dist();
    for (const id of ['party', 'mutton']) {
      expect(item(d, id).files).toContainEqual({ path: 'data/models/bilbo.glb', bytes: 3000 });
    }
  });

  it('counts the crowd code for an event with armies, and for no other', () => {
    const d = dist();
    expect(paths(item(d, 'mutton'))).toContain('assets/armies.js');
    expect(paths(item(d, 'party'))).not.toContain('assets/armies.js');
  });

  it('asks no diorama chunk of a cosmos event', () => {
    expect(paths(item(dist(), 'music'))).toEqual(['data/events/music.json']);
  });

  it('measures each recording on its own, raw', () => {
    expect(item(dist(), 'party (en)')).toMatchObject({ budget: 'recording', bytes: 9000 });
  });

  it('measures the world as its chunk and the largest map', () => {
    expect(paths(item(dist(), 'world'))).toEqual(['assets/util.js', 'assets/world.js', 'data/maps/large.json']);
  });

  it('passes what is within budget, and lists every staged event largest first', () => {
    const { ok, text: out } = report(measure(dist()));
    expect(ok).toBe(true);
    expect(out.indexOf('party')).toBeLessThan(out.indexOf('mutton'));
    expect(out.indexOf('mutton')).toBeLessThan(out.indexOf('music'));
  });

  it('an event over its budget fails and names its largest file', () => {
    // Random bytes, though a .glb is counted raw either way.
    const d = dist({ 'data/models/troll.glb': randomBytes(BUDGETS.coldEvent + 1) });
    const { ok, text: out } = report(measure(d));
    expect(ok).toBe(false);
    const failure = out.slice(out.indexOf('over budget'));
    expect(failure).toContain('mutton');
    expect(failure).not.toContain('party');
    const named = failure.split('\n').filter((l) => /^\s+\S+\s+\d/.test(l));
    expect(named).toHaveLength(3);
    expect(named[0]).toContain('data/models/troll.glb');
  });

  it('Google Fonts are listed, not counted', () => {
    const m = measure(dist());
    expect(m.thirdParty).toEqual([FONTS]);
    expect(m.items.flatMap((i) => i.files).some((f) => f.path.includes('fonts'))).toBe(false);
    expect(report(m).text).toContain(FONTS);
  });

  it('refuses to measure a dist/ that has lost a chunk it counts', () => {
    const { 'src/scene/cosmos.ts': _, ...rest } = MANIFEST;
    expect(() => measure(dist({ '.vite/manifest.json': JSON.stringify(rest) }))).toThrow(/no "cosmos" chunk/);
  });

  it("the front door's recording is not in the first load: the player asks for none", () => {
    expect(paths(item(dist(), 'first load')).filter((p) => p.endsWith('.mp3'))).toEqual([]);
  });

  it('counts in the first load any audio the front door does request, in the costlier language', () => {
    /** The old bug: fetch the recording as soon as the event opens. */
    class Eager extends Narration {
      constructor(...[event, lang, clock, open]: ConstructorParameters<typeof Narration>) {
        super(event, lang, clock, open);
        if (lang) open!(event.audioFiles[lang]!.src);
      }
    }
    const d = dist();
    const first = measure(d, Eager).items.find((i) => i.name === 'first load')!;
    expect(first.files).toContainEqual({ path: 'data/audio/music/es.mp3', bytes: 7000 });
    expect(paths(first).filter((p) => p.endsWith('.mp3'))).toEqual(['data/audio/music/es.mp3']);
    expect(first.bytes).toBe(item(d, 'first load').bytes + 7000);
  });

  it("measures an arc's telling: its JSON, its map and the world stage; its recording as a recording", () => {
    expect(item(dist(), 'telling quest')).toMatchObject({ budget: 'telling' });
    expect(paths(item(dist(), 'telling quest'))).toEqual(['assets/util.js', 'assets/world.js', 'data/arcs/quest.json', 'data/maps/small.json']);
    expect(item(dist(), 'arc/quest (en)')).toMatchObject({ budget: 'recording', bytes: 6000 });
  });

  it("measures each cosmos animation's own chunks, beyond the front door", () => {
    expect(item(dist(), 'cosmosTrees')).toMatchObject({ budget: 'cosmosAnimation' });
    expect(paths(item(dist(), 'cosmosTrees'))).toEqual(['assets/lands.js', 'assets/trees.js']);
  });

  it('a cosmos animation or a telling over its budget fails', () => {
    const d = dist({
      'assets/trees.js': randomBytes(BUDGETS.cosmosAnimation + 1),
      'data/arcs/quest.json': JSON.stringify({ id: 'quest', map: 'small', audioFiles: {}, pad: randomBytes(BUDGETS.telling).toString('base64') }),
    });
    const { ok, text: out } = report(measure(d));
    expect(ok).toBe(false);
    expect(out).toMatch(/over budget: cosmos animation "cosmosTrees"/);
    expect(out).toMatch(/over budget: telling "telling quest"/);
  });

  it('refuses to choose between two chunks of one name', () => {
    const twice = { ...MANIFEST, 'src/other/sets.ts': { file: 'assets/other.js', name: 'sets' } };
    expect(() => measure(dist({ '.vite/manifest.json': JSON.stringify(twice) }))).toThrow(/2 chunks named "sets"/);
  });
});
