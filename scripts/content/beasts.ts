// Beasts: the ponies and horses of an event's staging (`beasts`), and the riders they carry.
// Read and checked for build.ts, which lends it its report and its field readers.
//
// A rider's way is written once, on the beast: from the moment they mount, the build writes
// their keyframes from the beast's (`mounted`, astride or seated on its back), so the site, the tests and
// the crowding check all see an ordinary track.

import { RIDE_FILES } from '../../src/data/ride.ts';
import { type Beast, type Character, type Keyframe, type Track } from '../../src/data/types.ts';
import { seatBody, sitY } from '../../src/scene/seats.ts';
import { headingAt, samplePose } from '../../src/timeline.ts';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export interface BeastContext {
  error(msg: string): void;
  keys(o: Obj, allowed: string[], what: string): void;
  /** A `model:` value under assets/props/ or characters/, checked and copied; undefined after reporting why not. */
  model(v: unknown, what: string): string | undefined;
  /** A `becomes` list, read as a figure's is. */
  becomes(v: unknown, what: string): Track['becomes'];
  /** Who is in the event. */
  cast: readonly string[];
  character(id: string): Pick<Character, 'kind' | 'scale'> | undefined;
}

/** To a millimetre or so, and never -0 (which JSON and a reader would take for something else). */
const round = (n: number) => Math.round(n * 1000) / 1000 || 0;

/**
 * The staging's `beasts`, and `tracks` with each rider's way written into theirs (a rider with no
 * keyframes of their own gets a track).
 */
export function readBeasts(C: BeastContext, v: unknown, tracks: Track[]): { beasts?: Beast[]; tracks: Track[] } {
  if (v === undefined) return { tracks };
  if (!Array.isArray(v) || !v.length) { C.error('beasts: a list of { id, model, keyframes }'); return { tracks }; }
  const beasts: Beast[] = [];
  const out = [...tracks];
  const taken = new Set(C.cast);
  const ridden = new Map<string, string>();
  v.forEach((b, i) => {
    const at = `beasts[${i}]`;
    if (!isObj(b) || typeof b.id !== 'string' || !/^[a-z0-9-]+$/.test(b.id) || b.model === undefined || !Array.isArray(b.keyframes) || !b.keyframes.length) {
      C.error(`${at}: expected { id, model, keyframes }`);
      return;
    }
    C.keys(b, ['id', 'model', 'becomes', 'scale', 'saddle', 'rider', 'from', 'keyframes'], at);
    if (taken.has(b.id)) C.error(`${at}.id: "${b.id}" is taken`);
    taken.add(b.id);
    const model = C.model(b.model, `${at}.model`);
    if (b.scale !== undefined && !(typeof b.scale === 'number' && b.scale >= 0.5 && b.scale <= 2)) C.error(`${at}.scale: its height against the model's own, 0.5 to 2`);
    const kfs: Keyframe[] = [];
    let lt = -1;
    b.keyframes.forEach((k, j) => {
      const what = `${at}.keyframes[${j}]`;
      if (!isObj(k) || typeof k.t !== 'number' || typeof k.x !== 'number' || typeof k.z !== 'number') { C.error(`${what}: needs t, x, z`); return; }
      if (k.t < lt || k.t < 0 || k.t > 1) C.error(`${what}: t must rise from 0 to 1`);
      lt = k.t;
      C.keys(k, ['t', 'x', 'z', 'y', 'look', 'action'], what);
      // A beast walks or stands as its keyframes move it; the one thing it says is that it flies (#290).
      if (k.action !== undefined && k.action !== 'fly') { C.error(`${what}.action: only "fly" (a beast walks or stands as its keyframes move it)`); return; }
      if (k.y !== undefined && !(typeof k.y === 'number' && k.y >= -1 && k.y <= 4)) C.error(`${what}.y: expected a height in tile units, -1 to 4`);
      const l = k.look;
      const look = isObj(l) && typeof l.x === 'number' && typeof l.z === 'number' ? { x: l.x, z: l.z } : undefined;
      if (l !== undefined && !look) C.error(`${what}.look: expected a point on the ground, { x, z }`);
      // As for a character's track: only the keyframe a move goes to says it flies, so one that
      // leaves the air without saying so would walk down through it, across the ground or straight down.
      const from = kfs.at(-1);
      const toY = typeof k.y === 'number' ? k.y : 0;
      const goes = from ? Math.hypot(k.x - from.x, k.z - from.z) > 1e-3 || toY < (from.y ?? 0) - 1e-3 : false;
      if (from?.action === 'fly' && (from.y ?? 0) > 0 && k.action !== 'fly' && goes) {
        C.error(`${what}: walks down from the air; a move leaving a "fly" keyframe above the ground ends on "fly" (land with a "fly" keyframe where it comes down)`);
      }
      kfs.push({ t: k.t, x: k.x, z: k.z, ...typeof k.y === 'number' && k.y !== 0 ? { y: k.y } : {}, ...k.action ? { action: 'fly' as const } : {}, ...look ? { look } : {} });
    });
    if (!model || !kfs.length) return;
    const becomes = b.becomes === undefined ? undefined : C.becomes(b.becomes, `${at}.becomes`);
    const beast: Beast = { id: b.id, model, ...becomes ? { becomes } : {}, ...typeof b.scale === 'number' ? { scale: b.scale } : {}, keyframes: kfs };
    beasts.push(beast);

    if (b.rider === undefined) {
      if (b.from !== undefined || b.saddle !== undefined) C.error(`${at}: \`from\` and \`saddle\` are for a \`rider\``);
      return;
    }
    const rider = String(b.rider);
    if (!C.cast.includes(rider)) { C.error(`${at}.rider: "${rider}" is not in the event's characters`); return; }
    const other = ridden.get(rider);
    if (other) { C.error(`${at}.rider: "${rider}" already rides "${other}"`); return; }
    ridden.set(rider, beast.id);
    const who = C.character(rider);
    if (!who) return; // reported where the cast is read
    const body = seatBody(who.kind);
    if (!body) { C.error(`${at}.rider: "${rider}" is a ${who.kind}, and only hobbits, dwarves, men, elves, wizards, goblins, trolls and gollums have a seat`); return; }
    if (!(typeof b.saddle === 'number' && b.saddle > 0 && b.saddle <= 2)) { C.error(`${at}.saddle: how high its back is above the ground, in tile units`); return; }
    const from = b.from ?? 0;
    if (!(typeof from === 'number' && from >= 0 && from <= 1)) { C.error(`${at}.from: when they mount, 0 to 1`); return; }
    // Where a rider is the moment they mount is where the beast is; in the middle of a flight that is not on its line.
    if (kfs.some((k, j) => j > 0 && k.action === 'fly' && kfs[j - 1].t < from && from < k.t && (Math.hypot(k.x - kfs[j - 1].x, k.z - kfs[j - 1].z) > 1e-3 || (k.y ?? 0) !== (kfs[j - 1].y ?? 0)))) {
      C.error(`${at}.from: they mount at one of its keyframes, not in the middle of a flight`); return;
    }
    const i0 = out.findIndex((tr) => tr.characterId === rider);
    const own = i0 < 0 ? [] : out[i0].keyframes;
    if (own.some((k) => k.t >= from)) { C.error(`${at}.rider: "${rider}" mounts at t = ${from}, and from then the beast says where they are; remove their keyframes from then on`); return; }
    if (from > 0 && !own.length) { C.error(`${at}.from: a rider who mounts after t = 0 needs keyframes of their own before it`); return; }
    beast.rider = rider;
    const y = sitY(b.saddle, body, who.scale ?? 1);
    // Astride one that goes on foot, where their rig has the clips. An eagle's back is broad and
    // flat: its riders sit on it.
    const file = kfs.some((k) => k.action === 'fly') ? undefined : RIDE_FILES[who.kind];
    if (file) beast.ride = C.model(file, `${at}.rider`);
    const way = { characterId: beast.id, keyframes: kfs };
    const mount = (k: Keyframe): Keyframe => ({
      t: k.t, x: k.x, z: k.z, y: round(y + (k.y ?? 0)), action: beast.ride ? 'ride' : 'sit', mounted: true, ...k.action === 'fly' ? { flown: true } : {}, ...k.look ? { look: k.look } : {},
    });
    // Where the beast is as they mount, facing as it faces (a moment of no length: no turn left
    // over from their own steps once they are up).
    const p = samplePose(way, from);
    const h = headingAt(way, from, 1, 0);
    const first = mount({ t: from, x: round(p.x), z: round(p.z), y: p.y, look: { x: round(p.x + Math.sin(h)), z: round(p.z + Math.cos(h)) } });
    const track: Track = { ...(i0 < 0 ? { characterId: rider } : out[i0]), keyframes: [...own, first, ...kfs.filter((k) => k.t > from).map(mount)] };
    if (i0 < 0) out.push(track);
    else out[i0] = track;
  });
  return { ...beasts.length ? { beasts } : {}, tracks: out };
}
