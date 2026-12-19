// Factions: the sides in battles (content/factions/<id>.yaml), a battle's `sides` in its
// event.yaml, and an event's `armies` in staging.yaml (a battle's hosts, or any crowd). Kept apart from build.ts, which calls these
// with its own readers and report. See docs/DESIGN.md §2 (battles) and §4.9.

import path from 'node:path';
import {
  ARMY_ACTIONS, ARMY_KINDS, ARMY_SIZES,
  type Army, type ArmyAction, type ArmyKeyframe, type ArmySize, type EventDetail, type EventSummary, type Faction, type LocalizedText,
} from '../../src/data/types.ts';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const KIND = /^[a-z]+(-[a-z]+)*$/;

/** What build.ts lends these readers: its report and its field readers. */
export interface FactionContext {
  error(file: string, msg: string): void;
  warn(file: string, msg: string): void;
  readYaml(file: string): unknown;
  yamlFiles(dir: string): string[];
  keys(file: string, o: Obj, allowed: string[], what: string): void;
  text(file: string, v: unknown, what: string, required?: boolean): LocalizedText | undefined;
  id(file: string, v: unknown, seen: Set<string>, kind: string): string | undefined;
}

/** Read and check content/factions/: names, banner colour, kind, summary, leaders (known characters). */
export function readFactions(C: FactionContext, contentDir: string, charIds: Set<string>): Faction[] {
  const factions: Faction[] = [];
  const seen = new Set<string>();
  for (const f of C.yamlFiles(path.join(contentDir, 'factions'))) {
    const o = C.readYaml(f);
    if (!isObj(o)) { C.error(f, 'expected a mapping'); continue; }
    C.keys(f, o, ['id', 'name', 'color', 'kind', 'summary', 'leaders'], 'faction');
    const fid = C.id(f, o.id, seen, 'faction');
    if (!fid) continue;
    if (!/^#[0-9a-f]{6}$/i.test(String(o.color ?? ''))) C.error(f, 'color: the banner colour, as #rrggbb');
    if (typeof o.kind !== 'string' || !KIND.test(o.kind)) C.error(f, 'kind: required, a character kind (elf, man, dwarf, orc, wolf, eagle, ...)');
    else if (!(ARMY_KINDS as readonly string[]).includes(o.kind)) C.warn(f, `kind: "${o.kind}" has no army look yet (${ARMY_KINDS.join(', ')}): its armies would be drawn as men`);
    let leaders: string[] = [];
    if (o.leaders !== undefined) {
      if (!Array.isArray(o.leaders) || o.leaders.some((x) => typeof x !== 'string')) C.error(f, 'leaders: must be a list of character ids');
      else leaders = o.leaders as string[];
    }
    for (const c of leaders) if (!charIds.has(c)) C.error(f, `leaders: unknown character "${c}"`);
    factions.push({
      id: fid, name: C.text(f, o.name, 'name')!, color: String(o.color ?? '').toLowerCase(), kind: String(o.kind ?? ''),
      summary: C.text(f, o.summary, 'summary')!, leaders,
    });
  }
  return factions;
}

/**
 * A battle's `sides`: a list of at least two groups of allied faction ids, each group
 * against the others. Every id known, and no faction on two sides or twice on one.
 */
export function readSides(C: FactionContext, file: string, v: unknown, factionIds: Set<string>): string[][] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length < 2 || v.some((s) => !Array.isArray(s) || !s.length || s.some((x: unknown) => typeof x !== 'string'))) {
    C.error(file, 'sides: a list of at least two sides, each a list of faction ids ([ [ elves, men ], [ goblins ] ])');
    return undefined;
  }
  const sides = v as string[][];
  const where = new Set<string>();
  for (const side of sides) for (const fid of side) {
    if (!factionIds.has(fid)) C.error(file, `sides: unknown faction "${fid}"`);
    else if (where.has(fid)) C.error(file, `sides: "${fid}" is listed twice`);
    where.add(fid);
  }
  return sides;
}

/**
 * An event's `armies` in staging.yaml: each a faction as a block of figures,
 * `{ faction, size, keyframes: [{ t, x, z, action? }] }`. In a battle (an event with `sides`) the
 * faction must be on one of them; in any other event it is a crowd, of any known faction.
 */
export function readArmies(C: FactionContext, file: string, v: unknown, ev: EventSummary, factionIds: Set<string>, kinds: Map<string, string> = new Map()): Army[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) { C.error(file, 'armies: a list of { faction, size, keyframes }'); return undefined; }
  const onSides = ev.sides && new Set(ev.sides.flat());
  const armies: Army[] = [];
  v.forEach((a, i) => {
    const what = `armies[${i}]`;
    if (!isObj(a) || typeof a.faction !== 'string' || !Array.isArray(a.keyframes)) { C.error(file, `${what}: expected { faction, size, keyframes }`); return; }
    C.keys(file, a, ['faction', 'size', 'unarmed', 'weapon', 'abreast', 'scale', 'keyframes'], what);
    if (onSides && !onSides.has(a.faction)) C.error(file, `${what}: "${a.faction}" is not on the event's sides (event.yaml \`sides\`)`);
    else if (!factionIds.has(a.faction)) C.error(file, `${what}: unknown faction "${a.faction}"`);
    if (!(ARMY_SIZES as readonly string[]).includes(String(a.size))) C.error(file, `${what}.size: one of ${ARMY_SIZES.join(', ')}`);
    const kfs: ArmyKeyframe[] = [];
    let lt = -1;
    a.keyframes.forEach((k, j) => {
      const kw = `${what}.keyframes[${j}]`;
      if (!isObj(k) || typeof k.t !== 'number' || typeof k.x !== 'number' || typeof k.z !== 'number') { C.error(file, `${kw}: needs t, x, z`); return; }
      C.keys(file, k, ['t', 'x', 'z', 'y', 'action', 'look', 'seat', 'table'], kw);
      // A crowd stands on the ground; `y` only takes it down into water (`sleeping` sits, and says its `seat`).
      if (k.y !== undefined && (typeof k.y !== 'number' || k.y > 0 || k.action === 'sleeping')) C.error(file, `${kw}.y: a number, 0 or less (how deep the figures wade), and not for \`sleeping\``);
      if (k.t < lt || k.t < 0 || k.t > 1) C.error(file, `${kw}: t must rise from 0 to 1`);
      lt = k.t;
      if (k.action !== undefined && !(ARMY_ACTIONS as readonly string[]).includes(String(k.action))) C.error(file, `${kw}.action: one of ${ARMY_ACTIONS.join(', ')}`);
      // A sleeper at a table says where it is facing and how high its seat and table stand.
      let asleep: Pick<ArmyKeyframe, 'look' | 'seat' | 'table'> = {};
      if (k.action === 'sleeping') {
        const look = k.look;
        if (!isObj(look) || typeof look.x !== 'number' || typeof look.z !== 'number' || typeof k.seat !== 'number' || typeof k.table !== 'number') C.error(file, `${kw}: \`sleeping\` needs \`look: { x, z }\`, \`seat\` and \`table\``);
        else {
          if (!(k.table > k.seat)) C.error(file, `${kw}: \`table\` is above \`seat\``);
          asleep = { look: { x: look.x, z: look.z }, seat: k.seat, table: k.table };
        }
      } else {
        // Somebody down from the start lies with their head toward `look`.
        const look = k.look;
        const downFromStart = j === 0 && k.action === 'fall';
        for (const key of ['seat', 'table']) if (k[key] !== undefined) C.error(file, `${kw}.${key}: only for \`sleeping\``);
        if (look !== undefined) {
          if (!downFromStart) C.error(file, `${kw}.look: only for \`sleeping\`, or an army down from its first keyframe`);
          else if (!isObj(look) || typeof look.x !== 'number' || typeof look.z !== 'number') C.error(file, `${kw}.look: { x, z }`);
          else asleep = { look: { x: look.x, z: look.z } };
        }
      }
      kfs.push({ t: k.t, x: k.x, z: k.z, ...typeof k.y === 'number' ? { y: k.y } : {}, ...k.action ? { action: k.action as ArmyAction } : {}, ...asleep });
    });
    if (!kfs.length) C.error(file, `${what}: needs at least one keyframe`);
    // `fall` is where it goes down: on the spot it stood at the keyframe before, and nothing follows it.
    kfs.forEach((k, j) => {
      if (k.action !== 'fall') return;
      if (j !== kfs.length - 1) C.error(file, `${what}.keyframes[${j}]: nothing may follow a \`fall\` keyframe (the army stays down)`);
      if (j > 0 && Math.hypot(k.x - kfs[j - 1].x, k.z - kfs[j - 1].z) > 0.05) C.error(file, `${what}.keyframes[${j}]: \`fall\` goes down where the army stood (same x, z as the keyframe before)`);
    });
    if (a.unarmed !== undefined && typeof a.unarmed !== 'boolean') C.error(file, `${what}.unarmed: true or false`);
    const weapon = a.weapon === 'bow' || a.weapon === 'axe' ? a.weapon : undefined;
    if (a.weapon !== undefined && weapon === undefined) C.error(file, `${what}.weapon: bow or axe (without it soldiers carry spears, dwarves mattocks)`);
    if (weapon && a.unarmed === true) C.error(file, `${what}.weapon: an \`unarmed\` gathering carries nothing`);
    if (weapon && ['wolf', 'warg', 'eagle', 'spider'].includes(kinds.get(a.faction as string) ?? '')) C.warn(file, `${what}.weapon: does nothing on a creature`);
    const abreast = Number.isInteger(a.abreast) && (a.abreast as number) >= 1 && (a.abreast as number) <= 12 ? (a.abreast as number) : undefined;
    if (a.abreast !== undefined && abreast === undefined) C.error(file, `${what}.abreast: a whole number from 1 to 12`);
    const scale = typeof a.scale === 'number' && a.scale >= 0.5 && a.scale <= 3 ? a.scale : undefined;
    if (a.scale !== undefined && scale === undefined) C.error(file, `${what}.scale: a number from 0.5 to 3`);
    // Ranks are a foot soldier's: a pack (wolves, wargs), a flight (eagles) and spiders are scattered, not drawn up.
    const kind = kinds.get(a.faction as string);
    if (kfs.some((k) => k.action === 'sleeping')) {
      if (a.size !== 'one' || a.unarmed !== true || (kind !== undefined && ['wolf', 'warg', 'eagle', 'spider'].includes(kind))) C.error(file, `${what}: a \`sleeping\` army is one unarmed person (\`size: one\`, \`unarmed: true\`)`);
      if (kfs.length !== 1) C.error(file, `${what}: a \`sleeping\` army has exactly one keyframe (it stays asleep where it sits)`);
    }
    const loose = kind !== undefined && ['wolf', 'warg', 'eagle', 'spider'].includes(kind);
    if (abreast !== undefined && (a.unarmed === true || a.size === 'one' || loose)) C.warn(file, `${what}.abreast: does nothing on ${a.unarmed === true ? 'an unarmed gathering' : a.size === 'one' ? 'a single creature' : kind === 'eagle' ? 'a flight' : 'a pack'}, which has no ranks`);
    armies.push({
      faction: a.faction, size: String(a.size) as ArmySize, ...(a.unarmed === true ? { unarmed: true } : {}), ...(weapon ? { weapon } : {}),
      ...(abreast !== undefined ? { abreast } : {}), ...(scale !== undefined ? { scale } : {}), keyframes: kfs,
    });
  });
  return armies;
}

/** The factions an event's `armies` draws: in use, whether or not they ever fight a battle. */
export function factionsInArmies(details: EventDetail[]): Set<string> {
  return new Set(details.flatMap((d) => (d.armies ?? []).map((a) => a.faction)));
}

/** Each faction's battles, in story order (`events` arrive in it). */
export function battlesByFaction(factions: Faction[], events: EventSummary[]): Record<string, string[]> {
  const by: Record<string, string[]> = Object.fromEntries(factions.map((f) => [f.id, []]));
  for (const e of events) for (const fid of (e.sides ?? []).flat()) by[fid]?.push(e.id);
  return by;
}
