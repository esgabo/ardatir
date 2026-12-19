// `npm run budget`: what a visitor downloads, measured on the built site (dist/, after
// `npm run build`) and held to the budgets below. Over one, it exits 1 and names the largest
// files. JS, CSS, HTML and JSON are counted gzipped, as GitHub Pages sends them; .mp3 and .glb as
// they are on disk. Pages gzips a .glb too, so a visitor gets less than is counted: the ceiling is
// held on the unpacked model on purpose (docs/ART.md, "Downloads").

import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { LANGS, type ArcDetail, type ContentIndex, type EventDetail, type Lang } from '../src/data/types.ts';
import { pickAudio } from '../src/audioChoice.ts';
import { Narration } from '../src/narration.ts';

/** In bytes (1 kB = 1000, as for models). One place to change them. */
export const BUDGETS = {
  /** The front door, `#/`, to the cosmos' first frame. */
  firstLoad: 500_000,
  /** data/index.json alone: the part that grows with the content. */
  indexJson: 250_000,
  /** One staged event reached by a link, over the first load, muted. */
  coldEvent: 2_500_000,
  /** One event's recording in one language. */
  recording: 1_000_000,
  /** A map: the world stage and the largest geography. */
  world: 100_000,
  /** One arc's telling over its map, over the first load, muted. */
  telling: 100_000,
  /** The chunks one cosmos animation adds to the front door's code. */
  cosmosAnimation: 50_000,
};
export type Budget = keyof typeof BUDGETS;

export interface Download {
  name: string;
  budget: Budget;
  bytes: number;
  /** What it is made of: paths under dist/, with the bytes each costs on the wire. */
  files: { path: string; bytes: number }[];
}

export interface Measurement {
  items: Download[];
  /** Stylesheets from elsewhere (Google Fonts): listed, never counted. */
  thirdParty: string[];
}

/** One entry of Vite's manifest (`build.manifest`). */
interface Chunk { file: string; name?: string; isEntry?: boolean; imports?: string[]; dynamicImports?: string[]; css?: string[] }

const GZIPPED = /\.(js|css|html|json)$/;
/** Always in kB, to a tenth: rounded to MB, a download just over would read "2.5 MB, over 2.5 MB". */
const kB = (n: number) => `${(n / 1000).toFixed(1)} kB`;

/**
 * The recordings the player requests on the front door, where nobody has pressed anything: the
 * event opened paused, then playing by itself behind the opening (src/opening.ts).
 */
function frontDoorAudio(event: EventDetail, lang: Lang, Player: typeof Narration): string[] {
  const asked: string[] = [];
  const player = new Player(event, pickAudio(Object.keys(event.audioFiles ?? {}) as Lang[], lang), { duration: event.durationSeconds }, (src) => {
    asked.push(src);
    return { paused: true, seeking: false, ended: false, readyState: 0, currentTime: 0, play: async () => {}, pause: () => {}, load: () => {}, removeAttribute: () => {}, addEventListener: () => {} };
  });
  for (const playing of [false, true]) {
    player.holds(0);
    player.sync(playing ? 1 : 0, playing);
  }
  return asked;
}

/** `Player` is the site's own recording player, replaceable in tests. */
export function measure(dist: string, Player: typeof Narration = Narration): Measurement {
  const read = (f: string) => fs.readFileSync(path.join(dist, f));
  const manifest = JSON.parse(read('.vite/manifest.json').toString()) as Record<string, Chunk>;

  const sizes = new Map<string, number>();
  const size = (f: string) => {
    if (!sizes.has(f)) sizes.set(f, GZIPPED.test(f) ? gzipSync(read(f)).length : fs.statSync(path.join(dist, f)).size);
    return sizes.get(f)!;
  };
  const download = (name: string, budget: Budget, files: Iterable<string>): Download => {
    const list = [...new Set(files)].map((f) => ({ path: f, bytes: size(f) })).sort((a, b) => b.bytes - a.bytes);
    return { name, budget, files: list, bytes: list.reduce((sum, f) => sum + f.bytes, 0) };
  };

  // A chunk by the name Rollup gave it. Missing is an error: a renamed or inlined module would
  // otherwise drop out of its budget without a word. So are two of one name: which is meant?
  const key = (name: string) => {
    const found = Object.keys(manifest).filter((k) => manifest[k].name === name);
    if (!found.length) throw new Error(`budget: no "${name}" chunk in dist/.vite/manifest.json; update scripts/budget.ts`);
    if (found.length > 1) throw new Error(`budget: ${found.length} chunks named "${name}" in dist/.vite/manifest.json (${found.join(', ')}); rename a module`);
    return found[0];
  };
  /** The files those chunks need to run: each with its static imports and their CSS. */
  const filesOf = (keys: string[]) => {
    const seen = new Set<string>(), files = new Set<string>();
    const visit = (k: string) => {
      if (seen.has(k)) return;
      seen.add(k);
      files.add(manifest[k].file);
      for (const css of manifest[k].css ?? []) files.add(css);
      for (const i of manifest[k].imports ?? []) visit(i);
    };
    keys.forEach(visit);
    return files;
  };

  const entry = Object.keys(manifest).find((k) => manifest[k].isEntry);
  if (!entry) throw new Error('budget: no entry chunk in dist/.vite/manifest.json');
  const first = filesOf([entry, key('three'), key('cosmos')]);
  /** What some chunks add to the front door's code. */
  const added = (keys: string[]) => [...filesOf(keys)].filter((f) => !first.has(f));
  const beyondFirst = (...names: string[]) => added(names.map(key));

  // The front door's event, as main.ts picks it (`homeId`), and what its player asks for. A
  // visitor reads one language, so the costliest one counts.
  const { events } = JSON.parse(read('data/index.json').toString()) as ContentIndex;
  const playable = events.filter((e) => e.stage);
  const home = (playable.find((e) => e.stage === 'cosmos') ?? playable[0])?.id;
  const homeFile = `data/events/${home}.json`;
  const homeEvent = JSON.parse(read(homeFile).toString()) as EventDetail;
  const [audio = []] = LANGS.map((lang) => frontDoorAudio(homeEvent, lang, Player))
    .sort((a, b) => b.reduce((s, f) => s + size(f), 0) - a.reduce((s, f) => s + size(f), 0));

  const items = [
    download('first load', 'firstLoad', ['index.html', ...first, 'data/index.json', homeFile, ...audio]),
    download('index.json', 'indexJson', ['data/index.json']),
  ];

  const maps = fs.readdirSync(path.join(dist, 'data/maps')).map((f) => `data/maps/${f}`).sort((a, b) => size(b) - size(a));
  items.push(download('world', 'world', [...beyondFirst('worldStage'), ...maps.slice(0, 1)]));

  // Which animation is which event's is scene/cosmos.ts's business: each is measured by its chunk.
  const animations = manifest[key('cosmos')].dynamicImports ?? [];
  if (!animations.length) throw new Error('budget: the "cosmos" chunk loads no animation chunk; update scripts/budget.ts');
  for (const k of animations) items.push(download(manifest[k].name ?? k, 'cosmosAnimation', added([k])));

  const diorama = beyondFirst('dioramaStage', 'models', 'sets');
  // The crowds' code (scene/dioramaStage.ts loads it only for an event with `armies`).
  const crowds = beyondFirst('armies');
  // A storm's rain (the same): only for an event with a `storm`, so only asked for where there is one.
  const rain = () => beyondFirst('rain');
  const recordings: Download[] = [];
  const recording = (of: string, src: string) =>
    recordings.push(download(`${of} (${path.basename(src, path.extname(src))})`, 'recording', [src]));

  const arcs = path.join(dist, 'data/arcs');
  for (const f of fs.existsSync(arcs) ? fs.readdirSync(arcs).sort() : []) {
    const arc = JSON.parse(read(`data/arcs/${f}`).toString()) as Pick<ArcDetail, 'id' | 'map' | 'audioFiles'>;
    items.push(download(`telling ${arc.id}`, 'telling', [`data/arcs/${f}`, `data/maps/${arc.map}.json`, ...beyondFirst('worldStage')]));
    for (const rec of Object.values(arc.audioFiles)) recording(`arc/${arc.id}`, rec.src);
  }

  for (const f of fs.readdirSync(path.join(dist, 'data/events')).sort()) {
    const event = JSON.parse(read(`data/events/${f}`).toString()) as Pick<EventDetail, 'id' | 'stage' | 'payload' | 'armies' | 'storm'>;
    // A cold event is a muted one: a recording is fetched only when it is played.
    items.push(download(event.id, 'coldEvent', [
      `data/events/${f}`,
      ...event.stage === 'diorama' ? diorama : [],
      ...event.armies?.length ? crowds : [],
      ...event.storm ? rain() : [],
      ...event.payload.filter((p) => p.kind !== 'recording').map((p) => p.src),
    ]));
    for (const p of event.payload) {
      if (p.kind === 'recording') recording(event.id, p.src);
    }
  }

  const thirdParty = [...read('index.html').toString().matchAll(/<link\b[^>]*>/g)]
    .map(([tag]) => (/rel="stylesheet"/.test(tag) ? /href="(https?:\/\/[^"]+)"/.exec(tag)?.[1] : undefined))
    .filter((href): href is string => !!href);

  return { items: [...items, ...recordings], thirdParty };
}

const LABEL: Record<Budget, string> = {
  firstLoad: 'first load', indexJson: 'index.json', coldEvent: 'cold event', recording: 'recording', world: 'world',
  telling: 'telling', cosmosAnimation: 'cosmos animation',
};

/** The table, and whether everything fits. Events and recordings are listed largest first. */
export function report({ items, thirdParty }: Measurement): { ok: boolean; text: string } {
  const row = (i: Download) => `  ${i.name.padEnd(52)} ${kB(i.bytes).padStart(10)}  of ${kB(BUDGETS[i.budget]).padStart(10)}  ${i.bytes > BUDGETS[i.budget] ? 'OVER' : 'ok'}`;
  const of = (...budgets: Budget[]) => items.filter((i) => budgets.includes(i.budget));
  const largest = (budget: Budget) => of(budget).sort((a, b) => b.bytes - a.bytes);
  const lines = [
    'downloads (JS, CSS, HTML, JSON gzipped; .glb, .mp3 unpacked: Pages sends models smaller)',
    ...of('firstLoad', 'indexJson', 'world').map(row),
    `cold events (${of('coldEvent').length} staged, largest first)`,
    ...largest('coldEvent').map(row),
    `tellings (${of('telling').length}, largest first)`,
    ...largest('telling').map(row),
    `cosmos animations (${of('cosmosAnimation').length}, largest first)`,
    ...largest('cosmosAnimation').map(row),
    `recordings (${of('recording').length}, largest first)`,
    ...largest('recording').map(row),
    ...thirdParty.length ? ['third party, not counted', ...thirdParty.map((url) => `  ${url}`)] : [],
  ];
  const over = items.filter((i) => i.bytes > BUDGETS[i.budget]);
  for (const i of over) {
    lines.push(`✗ over budget: ${LABEL[i.budget]} "${i.name}" is ${kB(i.bytes)}, over ${kB(BUDGETS[i.budget])}. Its largest files:`);
    for (const f of i.files.slice(0, 3)) lines.push(`    ${f.path}  ${kB(f.bytes)}`);
  }
  lines.push(over.length ? `✗ ${over.length} over budget` : '✓ every download is within budget');
  return { ok: !over.length, text: lines.join('\n') };
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  const dist = path.resolve(import.meta.dirname, '../dist');
  if (!fs.existsSync(path.join(dist, '.vite/manifest.json'))) {
    console.error('budget: no built site in dist/; run npm run build first');
    process.exit(1);
  }
  const result = report(measure(dist));
  console.log(result.text);
  if (!result.ok) process.exitCode = 1;
}
