// Content build: content/ (YAML, one file per thing) → public/data/ (JSON the site loads).
// Validates everything, places events on the shared time axis, adds reverse links,
// and derives the lookups the cross-views need. See docs/DESIGN.md §4 and §8.

import { GRADES } from '../../src/scene/grade.ts';
import { SCAPES } from '../../src/sound/scape.ts';
import { amountAt } from '../../src/scene/reveal.ts';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import YAML from 'yaml';
import { dateSpan, EPS, hasOverlithe, ONE_DAY, overlaps, whenSpan } from '../../src/data/calendar.ts';
import { distanceToLine } from '../../src/data/geometry.ts';
import {
  EXTRA_DAYS, LANGS, LIGHT_PRESETS, LINK_TYPES, PRECISIONS, SEASONS, STATUSES,
  type Age, type Arc, type ArcDetail, type AtReason, type Beat, type Character, type ContentIndex, type EventDetail, type EventLink,
  type Family, type House,
  AUTHORED_CUES, KIT_PART, LIGHTNING_GAP, TRACK_ACTIONS, type CameraKey, type CoverKey, type KitKey, type Patch, type Storm, type EventScript, type EventSummary, type Journey, type Keyframe, type Lang, type LaneEntry, type LightKey, type ScapeKey, type LightPreset, type LinkType, type LocalizedText, type SoundKey,
  MAP_IDS, type MapGeography, type MapId, type PlacePoint,
  type NarrationAudio, type NarrationSegment, type Narrator, type NarratorVoice, type Place, type Precision, type Span, type StageKind,
  type Status, type StoryDate, type Track, type When,
} from '../../src/data/types.ts';
import { narrationHash, passageHash, TEXT_HASH } from '../narration/text.ts';
import type { Lexicon } from '../narration/pronounce.ts';
import { pronounceProblem } from '../../src/data/pronounce.ts';
import { aloftDismounts, crowded, flownFight } from '../../src/timeline.ts';
import { factionsInArcs, readArcs, resolveArcTellings, type ArcContext } from './arcs.ts';
import { battlesByFaction, factionsInArmies, readArmies, readFactions, readSides } from './factions.ts';
import { deriveFamily, FAMILY_KEYS, type LifeDeclaration, readFamily, readLifeEvents, standsInParentage } from './kin.ts';
import { checkAnimated } from './animated.ts';
import { readBeasts } from './beasts.ts';
import { readGeographies } from './maps.ts';
import { checkSources, coverNames, partNames, readModel } from './models.ts';
import { eventPayload } from './payload.ts';
import { CROWD_FILE, crowdBody, isModelled } from '../../src/data/crowd.ts';

export interface BuildResult {
  index: ContentIndex;
  details: EventDetail[];
  /** The narration of every event that has one, for reading as text while it isn't staged. */
  scripts: EventScript[];
  errors: string[];
  warnings: string[];
  /**
   * What the build left out and why, for the author to read and never a failure: today, each
   * recording whose words are no longer the ones on screen (`textHash`), which isn't published
   * until `narration:render -- --changed` re-records it (#105).
   */
  notes: string[];
  /** Missing translations, counted per language. */
  missing: Record<string, number>;
  copies: { from: string; to: string }[];
  /** Every narrator, with the voices that validated (content/narrators/). */
  narrators: Narrator[];
  /** content/pronunciation.yaml: how unusual names are said, per language. */
  pronunciation: Lexicon;
  /** Each event's folder, by event id (for the narration pipeline). */
  eventDirs: Record<string, string>;
  /** Every arc that tells its own story over the map (docs/DESIGN.md §4.10). */
  arcDetails: ArcDetail[];
  /** Each telling arc's folder, by arc id (for the narration pipeline). */
  arcDirs: Record<string, string>;
  /** The land and water under each map's places (content/maps/, docs/MAP.md). */
  geographies: MapGeography[];
}

const REVERSE: Record<LinkType, LinkType> = {
  'caused-by': 'causes', causes: 'caused-by',
  'enabled-by': 'enables', enables: 'enabled-by',
  concurrent: 'concurrent', crossing: 'crossing',
};
const STATUS_RANK: Record<Status, number> = { outline: 0, scripted: 1, staged: 2, animated: 3 };
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const AUDIO_EXT = ['.mp3', '.ogg', '.m4a', '.wav'];
const STAGES: StageKind[] = ['cosmos', 'diorama'];
/** How finely the build samples the staging for figures standing inside each other: 200 missed a run through one another that lasts under half a second of an 80 s event (#165). */
export const CROWDING_STEPS = 4000;
/** No map we draw reaches further than this from its origin (units of ten miles): a typo guard. */
const MAP_LIMIT = 500;
/** How far, in units, a long place's anchor may sit off a line with little or no width: twenty miles. */
const ANCHOR_SLACK = 2;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Collects problems with the file they came from. */
class Report {
  errors: string[] = [];
  warnings: string[] = [];
  notes: string[] = [];
  missing: Record<string, number> = {};
  missingByFile = new Map<string, number>();
  private root: string;
  constructor(root: string) { this.root = root; }
  rel(file: string) { return path.relative(this.root, file) || file; }
  error(file: string, msg: string) { this.errors.push(`${this.rel(file)}: ${msg}`); }
  warn(file: string, msg: string) { this.warnings.push(`${this.rel(file)}: ${msg}`); }
  note(file: string, msg: string) { this.notes.push(`${this.rel(file)}: ${msg}`); }
}

export function buildContent(contentDir: string): BuildResult {
  const R = new Report(path.dirname(contentDir));
  // Models live beside content/, in assets/ (docs/MODELS.md); the build copies the ones in use.
  const assetsDir = path.join(path.dirname(contentDir), 'assets');
  const copies: BuildResult['copies'] = [];
  checkSources(R, assetsDir);

  // ---------- generic readers ----------
  const readYaml = (file: string): unknown => {
    try {
      const doc = YAML.parseDocument(fs.readFileSync(file, 'utf8'), { prettyErrors: true });
      for (const e of doc.errors) R.error(file, `YAML: ${e.message}`);
      return doc.toJS();
    } catch (e) {
      R.error(file, `cannot read: ${(e as Error).message}`);
      return undefined;
    }
  };
  const yamlFiles = (dir: string) =>
    fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort().map((f) => path.join(dir, f)) : [];

  const keys = (file: string, o: Obj, allowed: string[], what: string) => {
    for (const k of Object.keys(o)) if (!allowed.includes(k)) R.warn(file, `unknown field "${k}" in ${what} (typo?)`);
  };
  const text = (file: string, v: unknown, what: string, required = true): LocalizedText | undefined => {
    if (v === undefined && !required) return undefined;
    if (!isObj(v) || typeof v.en !== 'string' || !v.en.trim()) { R.error(file, `${what}: needs an English text (en)`); return undefined; }
    for (const [k, s] of Object.entries(v)) {
      if (!(LANGS as readonly string[]).includes(k)) R.warn(file, `${what}: unknown language "${k}"`);
      else if (typeof s !== 'string') R.error(file, `${what}.${k}: must be text`);
    }
    for (const l of LANGS) {
      if (l !== 'en' && !(typeof v[l] === 'string' && v[l])) {
        R.missing[l] = (R.missing[l] ?? 0) + 1;
        const k = `${R.rel(file)}|${l}`;
        R.missingByFile.set(k, (R.missingByFile.get(k) ?? 0) + 1);
      }
    }
    return v as LocalizedText;
  };
  /** How to say a hard name: `{ en, es }` respellings, each well formed (src/data/pronounce.ts). */
  const pronounce = (file: string, v: unknown): LocalizedText | undefined => {
    if (v === undefined) return undefined;
    const p = text(file, v, 'pronounce');
    if (!p) return undefined;
    for (const [k, s] of Object.entries(p)) {
      const why = typeof s === 'string' ? pronounceProblem(s) : undefined;
      if (why) R.error(file, `pronounce.${k}: ${why} (write it like AR-da: syllables joined by hyphens, the stressed one in CAPITALS)`);
    }
    return p;
  };
  const say = (p: LocalizedText | undefined) => (p ? { pronounce: p } : {});
  const strList = (file: string, v: unknown, what: string): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) { R.error(file, `${what}: must be a list of ids`); return []; }
    return v as string[];
  };
  const id = (file: string, v: unknown, seen: Set<string>, kind: string): string | undefined => {
    if (typeof v !== 'string' || !ID.test(v)) { R.error(file, `${kind} id must be kebab-case, got ${JSON.stringify(v)}`); return undefined; }
    if (seen.has(v)) R.error(file, `duplicate ${kind} id "${v}"`);
    seen.add(v);
    const base = path.basename(file, '.yaml');
    // `events/<key>-<id>/event.yaml` and `arcs/<id>/arc.yaml` are named after what they are;
    // their folder carries the id, and that is checked where they are read.
    if (base !== 'event' && base !== 'arc' && base !== v) R.warn(file, `file name should match its id "${v}"`);
    return v;
  };

  /**
   * narration.yaml: the passages of a script, in order, with their words in each language.
   * Shared by events and by an arc that tells its own story (docs/DESIGN.md §4.10), so the
   * recording pipeline sees exactly the same shape for both.
   */
  const readNarration = (nf: string): NarrationSegment[] | undefined => {
    if (!fs.existsSync(nf)) return undefined;
    const n = readYaml(nf);
    if (!Array.isArray(n)) { R.error(nf, 'expected a list of passages'); return undefined; }
    const seen = new Set<string>();
    const out: NarrationSegment[] = [];
    n.forEach((p, i) => {
      if (!isObj(p) || typeof p.id !== 'string') { R.error(nf, `[${i}]: expected { id, en, es }`); return; }
      if (seen.has(p.id)) R.error(nf, `duplicate passage id "${p.id}"`);
      seen.add(p.id);
      const { id: pid, ...txt } = p;
      out.push({ id: pid as string, t: 0, text: text(nf, txt, `passage "${pid}"`)! });
    });
    return out;
  };

  /** `narration:` in a staging: where each passage belongs in the animation, rising. */
  const passageTimes = (sf: string, s: Obj, narration: NarrationSegment[]) => {
    const nt = isObj(s.narration) ? s.narration : {};
    for (const k of Object.keys(nt)) if (!narration.some((p) => p.id === k)) R.error(sf, `narration: no passage "${k}" in narration.yaml`);
    let last = -1;
    for (const p of narration) {
      const t = nt[p.id];
      if (typeof t !== 'number' || t < 0 || t > 1) { R.error(sf, `narration.${p.id}: needs a time 0–1`); continue; }
      if (t < last) R.error(sf, `narration.${p.id}: starts before the passage before it`);
      p.t = last = t;
    }
  };

  /** `beats:` in a staging, against the beats declared beside it (an event.yaml or an arc.yaml). */
  const beatTimes = (sf: string, s: Obj, beatsRaw: { id: string; label: LocalizedText }[], declaredIn: string): Beat[] => {
    const bt = isObj(s.beats) ? s.beats : {};
    for (const k of Object.keys(bt)) if (!beatsRaw.some((b) => b.id === k)) R.error(sf, `beats: no beat "${k}" in ${declaredIn}`);
    const beats: Beat[] = [];
    for (const b of beatsRaw) {
      const t = bt[b.id];
      if (typeof t !== 'number' || t < 0 || t > 1) { R.error(sf, `beats.${b.id}: needs a time 0–1`); continue; }
      beats.push({ id: b.id, t, label: b.label });
    }
    return beats;
  };

  // ---------- narrators (content/narrators/README.md) ----------
  const narrators: Narrator[] = [];
  const narratorIds = new Set<string>();
  const narratorsDir = path.join(contentDir, 'narrators');
  for (const f of yamlFiles(narratorsDir)) {
    const o = readYaml(f);
    if (!isObj(o)) { R.error(f, 'expected a mapping'); continue; }
    keys(f, o, ['id', 'brief', 'voices'], 'narrator');
    const nid = id(f, o.id, narratorIds, 'narrator');
    if (!nid) continue;
    const voices: Narrator['voices'] = {};
    for (const [lang, v] of Object.entries(isObj(o.voices) ? o.voices : {})) {
      const what = `voices.${lang}`;
      if (!(LANGS as readonly string[]).includes(lang)) { R.error(f, `${what}: unknown language`); continue; }
      if (!isObj(v)) { R.error(f, `${what}: expected a mapping`); continue; }
      keys(f, v, ['engine', 'engineVersion', 'instruct', 'seed', 'speed', 'params', 'reference', 'referenceHash', 'refText', 'gap', 'version'], 'voice');
      let ok = true;
      for (const k of ['engine', 'engineVersion', 'instruct', 'reference', 'referenceHash', 'refText'] as const) {
        if (typeof v[k] !== 'string' || !(v[k] as string).trim()) { R.error(f, `${what}.${k}: required text`); ok = false; }
      }
      if (!Number.isInteger(v.seed)) { R.error(f, `${what}.seed: a whole number`); ok = false; }
      if (!(typeof v.speed === 'number' && v.speed > 0)) { R.error(f, `${what}.speed: a positive number`); ok = false; }
      if (!(Number.isInteger(v.version) && (v.version as number) >= 1)) { R.error(f, `${what}.version: a whole number ≥ 1`); ok = false; }
      if (v.gap !== undefined && !(typeof v.gap === 'number' && v.gap >= 0)) { R.error(f, `${what}.gap: seconds, ≥ 0`); ok = false; }
      if (v.params !== undefined && !isObj(v.params)) { R.error(f, `${what}.params: a mapping`); ok = false; }
      if (typeof v.reference === 'string') {
        const ref = path.join(narratorsDir, v.reference);
        if (!fs.existsSync(ref)) { R.error(f, `${what}.reference: no file "${v.reference}" next to this file`); ok = false; }
        else if (typeof v.referenceHash === 'string') {
          const actual = `sha256:${createHash('sha256').update(fs.readFileSync(ref)).digest('hex')}`;
          if (actual !== v.referenceHash) { R.error(f, `${what}.referenceHash: does not match ${v.reference} (now ${actual}); a changed voice needs a new version`); ok = false; }
        }
      }
      if (ok) voices[lang as Lang] = v as unknown as NarratorVoice;
    }
    narrators.push({ id: nid, brief: text(f, o.brief, 'brief')!, voices });
  }

  // ---------- pronunciation (content/pronunciation.yaml): name → respelling, per language ----------
  const pronunciation: Lexicon = {};
  const pf = path.join(contentDir, 'pronunciation.yaml');
  if (fs.existsSync(pf)) {
    const o = readYaml(pf) ?? {};
    if (!isObj(o)) R.error(pf, 'expected a mapping of languages');
    else for (const [lang, names] of Object.entries(o)) {
      if (!(LANGS as readonly string[]).includes(lang)) { R.error(pf, `pronunciation: unknown language "${lang}"`); continue; }
      if (!isObj(names)) { R.error(pf, `pronunciation.${lang}: expected name: respelling`); continue; }
      const m: Record<string, string> = {};
      for (const [name, say] of Object.entries(names)) {
        if (typeof say !== 'string' || !say.trim()) R.error(pf, `pronunciation.${lang}.${name}: must be text`);
        else m[name] = say;
      }
      pronunciation[lang as Lang] = m;
    }
  }

  // ---------- ages ----------
  const ages: Age[] = [];
  const ageIds = new Set<string>();
  const ageFile = new Map<string, string>();
  for (const f of yamlFiles(path.join(contentDir, 'ages'))) {
    const o = readYaml(f);
    if (!isObj(o)) { R.error(f, 'expected a mapping'); continue; }
    keys(f, o, ['id', 'order', 'name', 'abbr', 'summary', 'timeless', 'axis', 'foretold', 'pronounce', 'narrator'], 'age');
    const aid = id(f, o.id, ageIds, 'age');
    if (!aid) continue;
    if (typeof o.order !== 'number') R.error(f, 'order: must be a number');
    let axis: Age['axis'];
    if (o.timeless === true) {
      if (o.axis) R.error(f, 'a timeless age cannot have an axis');
    } else if (isObj(o.axis) && typeof o.axis.start === 'number') {
      const yl = o.axis.yearLength ?? 1;
      if (typeof yl !== 'number' || yl <= 0) R.error(f, 'axis.yearLength: must be a positive number');
      axis = { start: o.axis.start, yearLength: Number(yl) };
    } else R.error(f, 'needs either `timeless: true` or `axis: { start }`');
    let narrator: string | undefined;
    if (o.narrator !== undefined) {
      if (typeof o.narrator === 'string' && narratorIds.has(o.narrator)) narrator = o.narrator;
      else R.error(f, `narrator: unknown narrator ${JSON.stringify(o.narrator)}`);
    }
    // What is foretold (docs/DESIGN.md §4.8): prophecy, not history, so never on the dated axis.
    if (o.foretold !== undefined && typeof o.foretold !== 'boolean') R.error(f, 'foretold: true or false');
    const foretold = o.foretold === true;
    if (foretold && o.timeless !== true) R.error(f, 'a foretold age must be timeless: what is foretold has no dates');
    ages.push({
      id: aid, order: Number(o.order), name: text(f, o.name, 'name')!, abbr: text(f, o.abbr, 'abbr', false), summary: text(f, o.summary, 'summary')!,
      ...axis ? { axis } : {}, ...foretold ? { foretold } : {}, ...say(pronounce(f, o.pronounce)), ...narrator ? { narrator } : {},
    });
    ageFile.set(aid, f);
  }
  ages.sort((a, b) => a.order - b.order);
  const ageMap = new Map(ages.map((a) => [a.id, a]));
  // A foretold age comes after every dated age: the time cursor shows it past the end of the axis.
  const lastDated = Math.max(...ages.filter((a) => a.axis).map((a) => a.order));
  for (const a of ages) if (a.foretold && a.order < lastDated) R.error(ageFile.get(a.id)!, 'order: a foretold age comes after every dated age');

  // ---------- dates ----------
  const date = (file: string, v: unknown, what: string): StoryDate | undefined => {
    if (!isObj(v)) { R.error(file, `${what}: expected { age, year, ... }`); return undefined; }
    keys(file, v, ['age', 'year', 'month', 'day', 'season'], what);
    const age = ageMap.get(String(v.age));
    if (!age) { R.error(file, `${what}.age: unknown age "${v.age}"`); return undefined; }
    if (!age.axis) { R.error(file, `${what}: age "${age.id}" is timeless and has no dates`); return undefined; }
    if (!Number.isInteger(v.year) || (v.year as number) < 1) { R.error(file, `${what}.year: must be a whole number ≥ 1`); return undefined; }
    if (v.month !== undefined && !(Number.isInteger(v.month) && (v.month as number) >= 1 && (v.month as number) <= 12)) R.error(file, `${what}.month: 1–12`);
    if (typeof v.day === 'string') {
      // A day outside the months (2 Yule, 1 Lithe, Mid-year's Day, Overlithe, 2 Lithe, 1 Yule).
      if (!(EXTRA_DAYS as readonly string[]).includes(v.day)) R.error(file, `${what}.day: 1–30, or one of ${EXTRA_DAYS.join(', ')}`);
      else if (v.month !== undefined || v.season !== undefined) R.error(file, `${what}: "${v.day}" is outside the months; remove the month or season`);
      else if (v.day === 'overlithe' && !hasOverlithe(v.year as number)) R.error(file, `${what}: ${v.year} is not a leap year, so it has no Overlithe`);
    } else {
      if (v.day !== undefined && !(Number.isInteger(v.day) && (v.day as number) >= 1 && (v.day as number) <= 30)) R.error(file, `${what}.day: 1–30`);
      if (v.day !== undefined && v.month === undefined) R.error(file, `${what}: a day needs a month`);
    }
    if (v.season !== undefined && !(SEASONS as readonly string[]).includes(String(v.season))) R.error(file, `${what}.season: one of ${SEASONS.join(', ')}`);
    if (v.season !== undefined && v.month !== undefined) R.error(file, `${what}: give a month or a season, not both`);
    return v as unknown as StoryDate;
  };
  const precision = (file: string, v: unknown, d: StoryDate | undefined, what: string): Precision | undefined => {
    if (!(PRECISIONS as readonly string[]).includes(String(v))) { R.error(file, `${what}: precision must be one of ${PRECISIONS.join(', ')}`); return undefined; }
    const p = v as Precision;
    if (d) {
      if (p === 'day' && d.day === undefined) R.error(file, `${what}: precision "day" needs a day`);
      if (p === 'month' && d.month === undefined) R.error(file, `${what}: precision "month" needs a month`);
      if (p === 'season' && d.season === undefined) R.error(file, `${what}: precision "season" needs a season`);
    }
    return p;
  };

  /** Which passages a recording's words differ in, as ` (+added -removed ~reworded)`, when its files say. */
  const wordsChanged = (m: Obj, narration: NarrationSegment[], lang: Lang): string => {
    const ids = isObj(m.passages) ? m.passages : isObj(m.starts) ? m.starts : undefined;
    if (!ids) return '';
    const diff = [
      ...narration.filter((p) => !(p.id in ids)).map((p) => `+${p.id}`),
      ...Object.keys(ids).filter((id) => !narration.some((p) => p.id === id)).map((id) => `-${id}`),
      ...isObj(m.passages) ? narration.filter((p) => p.id in ids && ids[p.id] !== passageHash(p, lang)).map((p) => `~${p.id}`) : [],
    ];
    return diff.length ? ` (${diff.join(' ')})` : '';
  };

  /**
   * The recordings beside a script: `audio/<lang>.yaml` (duration, per-passage starts, the
   * hashes that tie a take to the words it read) and the recording itself. Shared by events and
   * by an arc that tells its own story, which records through the same pipeline (§4.10).
   * `narratorAge` is the age whose narrator should have read it; `outDir` where it is served from.
   */
  const readRecordings = (ad: string, narration: NarrationSegment[], narratorAge: string | undefined, outDir: string) => {
    const audioFiles: Partial<Record<Lang, NarrationAudio>> = {};
    const langs: Lang[] = [];
    // Recordings that no longer match their script, or can't be shown to (`animated` refuses them).
    const stale = new Set<Lang>();
    if (fs.existsSync(ad)) {
      for (const lang of LANGS) {
        const meta = path.join(ad, `${lang}.yaml`);
        const file = AUDIO_EXT.map((e) => path.join(ad, lang + e)).find((p) => fs.existsSync(p));
        if (!fs.existsSync(meta) && !file) continue;
        if (!file) { R.error(meta, 'timing file without a recording next to it'); continue; }
        if (!fs.existsSync(meta)) { R.error(file, `recording without ${lang}.yaml (duration and starts)`); continue; }
        const m = readYaml(meta);
        if (!isObj(m) || !(typeof m.duration === 'number' && m.duration > 0)) { R.error(meta, 'duration: seconds, a positive number'); continue; }
        const warnStale = (msg: string) => { stale.add(lang); R.warn(meta, msg); };
        // textHash ties the recording to the words it reads (content/README.md, "Recordings").
        const hash = narrationHash(narration, lang);
        if (m.textHash === undefined) warnStale(`textHash: missing, so the build can't tell if the recording still matches narration.yaml (text now ${hash})`);
        else if (typeof m.textHash !== 'string' || !TEXT_HASH.test(m.textHash)) R.error(meta, 'textHash: expected sha256: and 16 hex digits');
        // A recording that no longer reads the words on screen isn't played: text lands before its
        // recordings (the voice box can be down), and a voice that disagrees with the text is worse
        // than none. A note, not a warning, so the text can merge; the telling plays on the
        // staging's own duration until `narration:render -- --changed` catches up (#105, #122).
        if (typeof m.textHash === 'string' && TEXT_HASH.test(m.textHash) && m.textHash !== hash) {
          stale.add(lang); // `animated` needs a recording that is current, and this one is not played
          R.note(meta, `its words changed since it was recorded, so it is not played until it is re-recorded${wordsChanged(m, narration, lang)}; npm run narration:render -- --changed`);
          continue;
        }
        // Per passage: which ones changed since recording (the pipeline re-records only those).
        if (m.passages !== undefined) {
          if (!isObj(m.passages)) R.error(meta, 'passages: expected { <passage id>: <hash> }');
          else for (const p of narration) {
            const h = m.passages[p.id];
            const now = passageHash(p, lang);
            if (h === undefined) warnStale(`stale passage "${p.id}": not in this recording`);
            else if (h !== now) warnStale(`stale passage "${p.id}": its words changed since recording (now ${now})`);
          }
        }
        // Who read it: a changed voice (a new version) or another narrator makes it stale too.
        if (m.narrator !== undefined) {
          const nr = isObj(m.narrator) ? m.narrator : {};
          const ageNarrator = narratorAge ? ageMap.get(narratorAge)?.narrator : undefined;
          const current = narrators.find((n) => n.id === nr.id)?.voices[lang]?.version;
          if (typeof nr.id !== 'string' || !Number.isInteger(nr.version)) R.error(meta, 'narrator: expected { id, version }');
          else if (ageNarrator && nr.id !== ageNarrator) warnStale(`recorded by ${nr.id}, but the age's narrator is ${ageNarrator}; re-record`);
          else if (current !== undefined && current !== nr.version) warnStale(`stale recording: recorded with ${nr.id} v${nr.version}, now v${current}; re-record`);
        }
        let starts: number[] | undefined;
        if (m.starts !== undefined) {
          const st = isObj(m.starts) ? m.starts : {};
          starts = [];
          // Passages added or removed since recording: an ordinary script edit, so warn and fall
          // back to stretching the animation to the recording, rather than failing the build.
          const extra = Object.keys(st).filter((k) => !narration.some((p) => p.id === k));
          const missing = narration.filter((p) => st[p.id] === undefined).map((p) => p.id);
          if (extra.length || missing.length) {
            warnStale(`stale recording: passages were added or removed since it was recorded (${[...missing.map((x) => `+${x}`), ...extra.map((x) => `-${x}`)].join(', ')}); its timing is ignored until re-recorded with npm run narration:render -- --changed`);
            starts = undefined;
          }
          let prev = -1;
          for (const p of starts ? narration : []) {
            const v = st[p.id];
            if (typeof v !== 'number' || v < 0 || v > (m.duration as number)) { R.error(meta, `starts.${p.id}: needs a second within the recording`); starts = undefined; break; }
            if (v < prev) R.error(meta, `starts.${p.id}: earlier than the passage before it`);
            starts!.push(prev = v);
          }
        }
        const ext = path.extname(file);
        const out = `${outDir}/${lang}${ext}`;
        copies.push({ from: file, to: out });
        const rec: NarrationAudio = { src: out, duration: m.duration as number, ...starts ? { starts } : {} };
        audioFiles[lang as Lang] = rec;
        langs.push(lang as Lang);
      }
      for (const f of fs.readdirSync(ad)) {
        const base = path.basename(f, path.extname(f));
        if (!(LANGS as readonly string[]).includes(base)) R.warn(path.join(ad, f), 'unexpected file; name recordings <lang>.mp3 with <lang>.yaml');
      }
    }
    return { audioFiles, langs, stale };
  };

  // ---------- characters, places, arcs ----------
  // What the parentage reader borrows from this build (scripts/content/kin.ts).
  const KC = { error: R.error.bind(R), warn: R.warn.bind(R), keys, text, strList, date, precision, ages: ageMap };
  const lifeDeclarations: LifeDeclaration[] = [];
  const characters: Character[] = [];
  const charIds = new Set<string>();
  const charFile = new Map<string, string>();
  for (const f of yamlFiles(path.join(contentDir, 'characters'))) {
    const o = readYaml(f);
    if (!isObj(o)) { R.error(f, 'expected a mapping'); continue; }
    keys(f, o, ['id', 'name', 'kind', 'summary', 'color', 'scale', 'home', 'model', 'pronounce', ...FAMILY_KEYS], 'character');
    const cid = id(f, o.id, charIds, 'character');
    if (!cid) continue;
    if (typeof o.kind !== 'string') R.error(f, 'kind: required (hobbit, elf, man, ...)');
    if (o.color !== undefined && !/^#[0-9a-f]{6}$/i.test(String(o.color))) R.error(f, 'color: use #rrggbb');
    if (o.scale !== undefined && !(typeof o.scale === 'number' && o.scale > 0)) R.error(f, 'scale: a positive number');
    if (o.home !== undefined && typeof o.home !== 'string') R.error(f, 'home: a place id');
    const model = o.model === undefined ? undefined : readModel(R, f, o.model, 'model', assetsDir, copies, 'characters');
    characters.push({
      id: cid, name: text(f, o.name, 'name')!, kind: String(o.kind), summary: text(f, o.summary, 'summary')!,
      ...o.color ? { color: String(o.color) } : {}, ...o.scale ? { scale: Number(o.scale) } : {},
      ...typeof o.home === 'string' ? { home: o.home } : {}, ...model ? { model } : {}, ...say(pronounce(f, o.pronounce)),
      // Parentage and the keys beside it (scripts/content/kin.ts, docs/DESIGN.md §4.11).
      ...readFamily(KC, f, cid, o),
    });
    charFile.set(cid, f);
  }

  /**
   * `map:` on a place: where it sits on each of the maps the world view draws (docs/MAP.md).
   * One entry, a list of entries for a place on more than one map (the Blue Mountains), or
   * the word `nowhere` for a place that belongs to no frame we draw (the Door of Night).
   */
  const readMap = (f: string, v: unknown): PlacePoint[] | undefined => {
    if (v === undefined || v === 'nowhere') return undefined;
    if (v !== null && (isObj(v) || Array.isArray(v))) {
      const raw = Array.isArray(v) ? v : [v];
      if (!raw.length) { R.error(f, 'map: a list of positions must not be empty (use `map: nowhere`)'); return undefined; }
      const out: PlacePoint[] = [];
      raw.forEach((e, i) => {
        const what = `map${Array.isArray(v) ? `[${i}]` : ''}`;
        if (!isObj(e)) { R.error(f, `${what}: expected { on, x, z }`); return; }
        keys(f, e, ['on', 'x', 'z', 'radius', 'line', 'width'], what);
        const on = e.on === undefined ? 'middle-earth' : String(e.on);
        if (!(MAP_IDS as readonly string[]).includes(on)) { R.error(f, `${what}.on: one of ${MAP_IDS.join(', ')} (got "${on}")`); return; }
        const num = (k: 'x' | 'z' | 'radius', required: boolean): number | undefined => {
          const n = e[k];
          if (n === undefined) { if (required) R.error(f, `${what}.${k}: required (a number of units, one unit ten miles)`); return undefined; }
          if (typeof n !== 'number' || !Number.isFinite(n)) { R.error(f, `${what}.${k}: a finite number`); return undefined; }
          if (k === 'radius' ? !(n > 0) : Math.abs(n) > MAP_LIMIT) {
            R.error(f, k === 'radius' ? `${what}.radius: a positive number` : `${what}.${k}: ${n} is off every map (keep it within ±${MAP_LIMIT} units)`);
            return undefined;
          }
          return n;
        };
        const x = num('x', true), z = num('z', true), radius = num('radius', false);
        if (x === undefined || z === undefined) return;
        if (out.some((p) => p.on === on)) { R.error(f, `${what}.on: "${on}" twice (one position per map)`); return; }
        // A long place: a band along a line (docs/MAP.md). The anchor stays where a pin goes,
        // and must sit on the band, or a typo in either would draw a river nowhere near its name.
        let line: [number, number][] | undefined;
        if (e.line !== undefined) {
          const raw = e.line;
          const ok = Array.isArray(raw) && raw.length >= 2 && raw.every((q) => Array.isArray(q) && q.length === 2
            && q.every((n) => typeof n === 'number' && Number.isFinite(n)));
          if (!ok) { R.error(f, `${what}.line: a course of at least two [x, z] points, in order`); return; }
          line = (raw as number[][]).map(([lx, lz]) => [lx, lz] as [number, number]);
          const far = line.find(([lx, lz]) => Math.abs(lx) > MAP_LIMIT || Math.abs(lz) > MAP_LIMIT);
          if (far) { R.error(f, `${what}.line: [${far.join(', ')}] is off every map (keep it within ±${MAP_LIMIT} units)`); return; }
        }
        let width: number | undefined;
        if (e.width !== undefined) {
          if (!line) { R.error(f, `${what}.width: only with a \`line\` (a round region takes \`radius\`)`); return; }
          if (typeof e.width !== 'number' || !(e.width > 0)) { R.error(f, `${what}.width: a positive number of units, edge to edge`); return; }
          width = e.width;
        }
        if (line && radius !== undefined) { R.error(f, `${what}: \`radius\` or \`line\`, not both — a region is round or it runs along a line`); return; }
        if (line) {
          const off = distanceToLine(x, z, line), within = Math.max((width ?? 0) / 2, ANCHOR_SLACK);
          if (off > within) {
            R.error(f, `${what}: the anchor (${x}, ${z}) is ${(off * 10).toFixed(0)} miles from its own line; put it on the band, within ${(within * 10).toFixed(0)} miles`);
            return;
          }
        }
        out.push({ on: on as MapId, x, z, ...radius !== undefined ? { radius } : {}, ...line ? { line } : {}, ...width !== undefined ? { width } : {} });
      });
      return out.length ? out : undefined;
    }
    R.error(f, 'map: expected { on, x, z }, a list of those, or the word `nowhere`');
    return undefined;
  };

  const places: Place[] = [];
  const placeIds = new Set<string>();
  const placeFile = new Map<string, string>();
  /** Places with no `map:` at all: not `nowhere` on purpose, just not placed yet. */
  const placesOffMap = new Set<string>();
  for (const f of yamlFiles(path.join(contentDir, 'places'))) {
    const o = readYaml(f);
    if (!isObj(o)) { R.error(f, 'expected a mapping'); continue; }
    keys(f, o, ['id', 'name', 'summary', 'map', 'pronounce'], 'place');
    const pid = id(f, o.id, placeIds, 'place');
    if (!pid) continue;
    const map = readMap(f, o.map);
    if (o.map === undefined) placesOffMap.add(pid);
    places.push({ id: pid, name: text(f, o.name, 'name')!, summary: text(f, o.summary, 'summary')!, ...map ? { map } : {}, ...say(pronounce(f, o.pronounce)) });
    placeFile.set(pid, f);
  }
  // A character who stays in one place (Tom Bombadil): the time cursor shows them there between their events.
  for (const c of characters) if (c.home && !placeIds.has(c.home)) R.error(charFile.get(c.id)!, `home: unknown place "${c.home}"`);

  // The land and water under each map's places (scripts/content/maps.ts).
  const geographies = readGeographies({ error: R.error.bind(R), warn: R.warn.bind(R), readYaml, yamlFiles, keys, text }, contentDir, places);

  // Sides in battles (scripts/content/factions.ts).
  const FC = { error: R.error.bind(R), warn: R.warn.bind(R), readYaml, yamlFiles, keys, text, id };
  const factions = readFactions(FC, contentDir, charIds);
  const factionIds = new Set(factions.map((x) => x.id));

  // Arcs: a grouping (arcs/<id>.yaml), or an arc that tells its own story over the map of its age
  // (arcs/<id>/: scripts/content/arcs.ts, docs/DESIGN.md §4.10). The telling is resolved below,
  // once every event is known: its `scenes` are the arc's own events, in the arc's story order.
  const AC: ArcContext = {
    error: R.error.bind(R), warn: R.warn.bind(R), readYaml, yamlFiles, keys, text, id,
    readNarration, passageTimes, beatTimes, readRecordings,
  };
  const arcRaws = readArcs(AC, contentDir, ageIds);
  const arcs: Arc[] = arcRaws.map((a) => a.arc);
  const arcIds = new Set(arcs.map((a) => a.id));

  // ---------- journeys ----------
  const journeys: Journey[] = [];
  const journeyIds = new Set<string>();
  for (const f of yamlFiles(path.join(contentDir, 'journeys'))) {
    const o = readYaml(f);
    if (!isObj(o)) { R.error(f, 'expected a mapping'); continue; }
    keys(f, o, ['id', 'title', 'characters', 'waypoints'], 'journey');
    const jid = id(f, o.id, journeyIds, 'journey');
    if (!jid) continue;
    const chars = strList(f, o.characters, 'characters');
    for (const c of chars) if (!charIds.has(c)) R.error(f, `characters: unknown character "${c}"`);
    const waypoints: Journey['waypoints'] = [];
    (Array.isArray(o.waypoints) ? o.waypoints : []).forEach((w, i) => {
      const what = `waypoints[${i}]`;
      if (!isObj(w)) { R.error(f, `${what}: expected { place, date, precision }`); return; }
      keys(f, w, ['place', 'date', 'end', 'endPrecision', 'precision'], what);
      if (!placeIds.has(String(w.place))) R.error(f, `${what}.place: unknown place "${w.place}"`);
      const d = date(f, w.date, `${what}.date`);
      // `end`: a stay known only within bounds ("summer–autumn"). It has the precision of `date`
      // unless `endPrecision` says otherwise ("June, until 1 Lithe").
      const e = w.end !== undefined ? date(f, w.end, `${what}.end`) : undefined;
      if (w.end !== undefined && !e) return;
      if (w.endPrecision !== undefined && w.end === undefined) { R.error(f, `${what}.endPrecision: only with an end`); return; }
      const p = precision(f, w.precision, d, what);
      const ep = e && p ? precision(f, w.endPrecision ?? p, e, `${what}.end`) : undefined;
      if (e && !ep) return;
      const ownEp = ep && ep !== p ? { endPrecision: ep } : {};
      const span = d && p && whenSpan({ start: d, ...e ? { end: e } : {}, precision: p, ...ownEp }, ageMap);
      if (e && ep && d && p && span) {
        const s0 = dateSpan(d, p, ageMap.get(d.age)!)!, s1 = dateSpan(e, ep, ageMap.get(e.age)!)!;
        if (s1.from < s0.from) { R.error(f, `${what}.end is before its date`); return; }
        // A finer end inside a coarser date would claim nothing: the range would still be the whole date.
        if (s1.to < s0.to) { R.error(f, `${what}.end ends before its date does; narrow the date instead`); return; }
      }
      if (d && p && span) waypoints.push({ place: String(w.place), date: d, ...e ? { end: e } : {}, precision: p, ...ownEp, span, at: (span.from + span.to) / 2 });
    });
    if (waypoints.length < 2) R.error(f, 'a journey needs at least two waypoints');
    // Coarse dates may overlap their neighbours; only a waypoint that ends before the previous one starts is out of order.
    for (let i = 1; i < waypoints.length; i++) if (waypoints[i].span.to <= waypoints[i - 1].span.from + EPS) R.error(f, `waypoints[${i}]: earlier than the waypoint before it`);
    const span = waypoints.length ? { from: waypoints[0].span.from, to: waypoints.at(-1)!.span.to } : undefined;
    journeys.push({ id: jid, title: text(f, o.title, 'title')!, characters: chars, waypoints, ...span ? { span } : {}, events: [] });
  }

  // ---------- events ----------
  interface Raw { dir: string; file: string; summary: EventSummary; folder: string; ageOrder: number; staging?: Obj; narration?: NarrationSegment[]; beatsRaw: { id: string; label: LocalizedText }[] }
  const raws: Raw[] = [];
  const eventIds = new Set<string>();
  const eventsDir = path.join(contentDir, 'events');
  const eventDirs: string[] = [];
  const walk = (d: string) => {
    if (!fs.existsSync(d)) return;
    if (fs.existsSync(path.join(d, 'event.yaml'))) { eventDirs.push(d); return; }
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) if (e.isDirectory()) walk(path.join(d, e.name));
  };
  walk(eventsDir);

  for (const dir of eventDirs) {
    const f = path.join(dir, 'event.yaml');
    const o = readYaml(f);
    if (!isObj(o)) { R.error(f, 'expected a mapping'); continue; }
    keys(f, o, ['id', 'age', 'when', 'place', 'characters', 'arcs', 'journeys', 'tags', 'status', 'source', 'foretoldBy', 'title', 'pronounce', 'summary', 'note', 'links', 'beats', 'sides', 'born', 'died'], 'event');
    const eid = id(f, o.id, eventIds, 'event');
    if (!eid) continue;
    const folder = path.basename(dir);
    if (folder !== eid && !folder.endsWith(`-${eid}`)) R.warn(f, `folder "${folder}" should end with the event id "${eid}"`);

    const age = ageMap.get(String(o.age));
    if (!age) R.error(f, `age: unknown age "${o.age}"`);
    const ageFolder = path.basename(path.dirname(dir));
    if (age && ageFolder !== age.id) R.warn(f, `event of age "${age.id}" is filed under events/${ageFolder}/`);

    let when: When | undefined;
    let span: Span | undefined;
    if (o.when !== undefined) {
      if (age && !age.axis) R.error(f, `when: age "${age.id}" is timeless; remove the date`);
      else if (isObj(o.when)) {
        keys(f, o.when, ['start', 'end', 'precision'], 'when');
        const start = date(f, o.when.start, 'when.start');
        const end = o.when.end !== undefined ? date(f, o.when.end, 'when.end') : undefined;
        const p = precision(f, o.when.precision, start, 'when');
        if (start && p) {
          when = { start, ...end ? { end } : {}, precision: p };
          span = whenSpan(when, ageMap);
          if (end && span) {
            const s0 = dateSpan(start, p, ageMap.get(start.age)!)!, s1 = dateSpan(end, p, ageMap.get(end.age)!)!;
            if (s1.from < s0.from) R.error(f, 'when.end is before when.start');
          }
          if (age && start.age !== age.id) R.warn(f, `when.start is in "${start.age}" but the event's age is "${age.id}"`);
        }
      } else R.error(f, 'when: expected { start, precision }');
    } else if (age?.axis) R.warn(f, 'no `when`: this event will not appear on the time cursor');

    const place = o.place === undefined ? undefined : String(o.place);
    if (place && !placeIds.has(place)) R.error(f, `place: unknown place "${place}"`);
    const chars = strList(f, o.characters, 'characters');
    for (const c of chars) if (!charIds.has(c)) R.error(f, `characters: unknown character "${c}"`);
    // Whose life begins or ends in this scene (docs/DESIGN.md §4.11).
    const declared = readLifeEvents(KC, f, o, chars);
    if (declared.born.length || declared.died.length) lifeDeclarations.push({ event: eid, file: f, ...declared });
    const evArcs = strList(f, o.arcs, 'arcs');
    for (const a of evArcs) if (!arcIds.has(a)) R.error(f, `arcs: unknown arc "${a}"`);
    const evJourneys = strList(f, o.journeys, 'journeys');
    for (const j of evJourneys) if (!journeyIds.has(j)) R.error(f, `journeys: unknown journey "${j}"`);

    const status = String(o.status) as Status;
    if (!(STATUSES as readonly string[]).includes(status)) R.error(f, `status: one of ${STATUSES.join(', ')}`);

    const links: EventLink[] = [];
    (Array.isArray(o.links) ? o.links : []).forEach((l, i) => {
      if (!isObj(l)) { R.error(f, `links[${i}]: expected { to, type }`); return; }
      keys(f, l, ['to', 'type', 'note'], `links[${i}]`);
      if (!(LINK_TYPES as readonly string[]).includes(String(l.type))) { R.error(f, `links[${i}].type: one of ${LINK_TYPES.join(', ')}`); return; }
      if (l.to === eid) { R.error(f, `links[${i}]: an event cannot link to itself`); return; }
      links.push({ to: String(l.to), type: l.type as LinkType, ...l.note !== undefined ? { note: text(f, l.note, `links[${i}].note`) } : {} });
    });

    const beatsRaw: Raw['beatsRaw'] = [];
    const beatIds = new Set<string>();
    (Array.isArray(o.beats) ? o.beats : []).forEach((b, i) => {
      if (!isObj(b) || typeof b.id !== 'string') { R.error(f, `beats[${i}]: expected { id, label }`); return; }
      if (beatIds.has(b.id)) R.error(f, `beats: duplicate id "${b.id}"`);
      beatIds.add(b.id);
      beatsRaw.push({ id: b.id, label: text(f, b.label, `beats[${i}].label`)! });
    });

    const sides = readSides(FC, f, o.sides, factionIds);
    const source = isObj(o.source) ? { book: String(o.source.book), ...o.source.chapter !== undefined ? { chapter: o.source.chapter as string | number } : {} } : undefined;

    // Prophecy: the page must say where it comes from, and may say who foretells it.
    let foretoldBy: string | undefined;
    if (age?.foretold && !source) R.error(f, `source: required for what is foretold ("${age.id}"), so the page can say where the prophecy comes from`);
    if (o.foretoldBy !== undefined) {
      if (!age?.foretold) R.error(f, 'foretoldBy: only for events in a foretold age');
      else if (typeof o.foretoldBy !== 'string' || !charIds.has(o.foretoldBy)) R.error(f, `foretoldBy: unknown character "${o.foretoldBy}"`);
      else foretoldBy = o.foretoldBy;
    }

    // A note for readers: where the sources disagree or are silent (About this scene, the event's page).
    const note = o.note !== undefined ? text(f, o.note, 'note') : undefined;

    // narration.yaml
    const narration = readNarration(path.join(dir, 'narration.yaml'));

    // staging.yaml (read now, resolved after all events are known)
    const sf = path.join(dir, 'staging.yaml');
    const staging = fs.existsSync(sf) ? readYaml(sf) : undefined;

    // Status must match the files present.
    if (STATUS_RANK[status] >= STATUS_RANK.scripted && !narration) R.error(f, `status "${status}" needs a narration.yaml`);
    if (STATUS_RANK[status] >= STATUS_RANK.staged && !staging) R.error(f, `status "${status}" needs a staging.yaml`);
    if (staging && STATUS_RANK[status] < STATUS_RANK.staged) R.warn(f, `has a staging.yaml but status is "${status}"`);

    raws.push({
      dir, file: f, folder, ageOrder: age?.order ?? 99,
      staging: isObj(staging) ? staging : undefined, narration, beatsRaw,
      summary: {
        id: eid, age: String(o.age), ...when ? { when } : {}, ...span ? { span } : {}, ...place ? { place } : {},
        characters: chars, arcs: evArcs, journeys: evJourneys, tags: strList(f, o.tags, 'tags'), status,
        ...source ? { source } : {}, ...foretoldBy ? { foretoldBy } : {}, title: text(f, o.title, 'title')!, ...say(pronounce(f, o.pronounce)), summary: text(f, o.summary, 'summary')!, ...note ? { note } : {},
        links, ...sides ? { sides } : {}, audio: [],
      },
    });
  }

  // ---------- links: check targets, add reverses ----------
  const byId = new Map(raws.map((r) => [r.summary.id, r]));
  for (const r of raws) {
    r.summary.links = r.summary.links.filter((l) => {
      if (!byId.has(l.to)) { R.error(r.file, `links: unknown event "${l.to}"`); return false; }
      return true;
    });
  }
  for (const r of raws) {
    for (const l of r.summary.links.filter((x) => !x.reverse)) {
      const other = byId.get(l.to)!;
      const rev = REVERSE[l.type];
      if (!other.summary.links.some((x) => x.to === r.summary.id && x.type === rev)) {
        other.summary.links.push({ to: r.summary.id, type: rev, ...l.note ? { note: l.note } : {}, reverse: true });
      }
    }
  }

  // ---------- order ----------
  // Story order is authored, not inferred: by age, then by the folder's sort key.
  // Vague dates can't order events ("autumn" vs "November"), so the key decides,
  // and the build only checks that it doesn't contradict the dates.
  raws.sort((a, b) => a.ageOrder - b.ageOrder || a.folder.localeCompare(b.folder));
  for (let i = 1; i < raws.length; i++) {
    const prev = raws[i - 1].summary.span, cur = raws[i].summary.span;
    if (prev && cur && cur.to <= prev.from + EPS) R.warn(raws[i].file, `sorts after "${raws[i - 1].summary.id}" but its dates are earlier; check the folder sort key`);
  }

  // ---------- best-guess positions ----------
  estimatePositions(raws.map((r) => r.summary));
  estimateWaypoints(journeys, raws.map((r) => r.summary));
  for (let i = 1; i < raws.length; i++) {
    const a = raws[i - 1].summary.at, b = raws[i].summary.at;
    if (a !== undefined && b !== undefined && b < a - 1e-9 && raws[i].summary.characters.some((c) => raws[i - 1].summary.characters.includes(c))) {
      R.warn(raws[i].file, `its best-guess moment falls before "${raws[i - 1].summary.id}", which comes first in story order`);
    }
  }

  // ---------- staging, audio → details ----------
  // A character's height, for the crowding check: a dwarf takes less room than a troll.
  const charScale = new Map(characters.map((c) => [c.id, c.scale ?? 1]));
  const details: EventDetail[] = [];
  for (const r of raws) {
    const s = r.staging;
    if (!s) continue;
    const sf = path.join(r.dir, 'staging.yaml');
    keys(sf, s, ['stage', 'duration', 'narration', 'beats', 'tracks', 'beasts', 'armies', 'set', 'light', 'grade', 'scape', 'camera', 'reveal', 'kit', 'storm', 'sound'], 'staging');
    const stage = String(s.stage) as StageKind;
    if (!STAGES.includes(stage)) R.error(sf, `stage: one of ${STAGES.join(', ')}`);
    if (!(typeof s.duration === 'number' && s.duration > 0)) R.error(sf, 'duration: seconds, a positive number');

    // Narration and beat timings.
    const narration = (r.narration ?? []).map((p) => ({ ...p }));
    passageTimes(sf, s, narration);
    const beats = beatTimes(sf, s, r.beatsRaw, 'event.yaml');

    // Tracks.
    let tracks: Track[] = [];
    /** A `becomes` list (or one `{ t, model }`); in a list, an entry without a model goes back to the usual. */
    const readBecomes = (v: unknown, at: string): Track['becomes'] => {
      let becomes: Track['becomes'];
      const list = Array.isArray(v);
      const entries: unknown[] = Array.isArray(v) ? v : [v];
      if (!entries.length) R.error(sf, `${at}: a list of { t, model? }`);
      let before = -1;
      entries.forEach((b, j) => {
        const what = list ? `${at}[${j}]` : at;
        if (!isObj(b) || typeof b.t !== 'number' || b.t < 0 || b.t > 1 || (!list && b.model === undefined)) {
          R.error(sf, `${what}: expected { t: 0–1, ${list ? 'model?' : 'model'} }`);
          return;
        }
        if (b.t <= before) R.error(sf, `${what}.t: must rise`);
        before = b.t;
        keys(sf, b, ['t', 'model'], what);
        const m = b.model === undefined ? undefined : readModel(R, sf, b.model, `${what}.model`, assetsDir, copies, ['characters', 'props']);
        if (b.model === undefined || m) (becomes ??= []).push({ t: b.t, ...m ? { model: m } : {} });
      });
      return becomes;
    };
    (Array.isArray(s.tracks) ? s.tracks : []).forEach((tr, i) => {
      if (!isObj(tr) || typeof tr.characterId !== 'string' || !Array.isArray(tr.keyframes)) { R.error(sf, `tracks[${i}]: expected { characterId, keyframes }`); return; }
      if (!r.summary.characters.includes(tr.characterId)) R.error(sf, `tracks[${i}]: "${tr.characterId}" is not in the event's characters`);
      keys(sf, tr, ['characterId', 'keyframes', 'model', 'becomes'], `tracks[${i}]`);
      // This event's own model for the character (Bilbo in a barrel), instead of their usual one;
      // or `placeholder`, to draw them without it ('' in the built track).
      const model = tr.model === undefined ? undefined : tr.model === 'placeholder' ? '' : readModel(R, sf, tr.model, `tracks[${i}].model`, assetsDir, copies, 'characters');
      // Other models from a moment onwards: the trolls caught by the dawn, a dwarf in a barrel.
      const becomes = tr.becomes === undefined ? undefined : readBecomes(tr.becomes, `tracks[${i}].becomes`);
      const kfs: Keyframe[] = [];
      let lt = -1;
      tr.keyframes.forEach((k, j) => {
        const what = `tracks[${i}].keyframes[${j}]`;
        if (!isObj(k) || typeof k.t !== 'number' || typeof k.x !== 'number' || typeof k.z !== 'number') { R.error(sf, `${what}: needs t, x, z`); return; }
        if (k.t < lt || k.t < 0 || k.t > 1) R.error(sf, `${what}: t must rise from 0 to 1`);
        lt = k.t;
        keys(sf, k, ['t', 'x', 'z', 'y', 'bank', 'pitch', 'action', 'once', 'thought', 'look', 'unseen'], what);
        // How high above the ground they stand here: on a log, a bench, a doorstep (types.ts).
        // A tile is 14 units across and a hobbit about one tall, so anything past a few units is
        // a typo, not a balcony.
        let y: number | undefined;
        if (k.y !== undefined) {
          // A flier may dive further, out of sight under a lake (#299): the slab is not much deeper.
          // And a flier, breathing or not, may go well over the roofs.
          const low = k.action === 'fly' ? -6 : -1, high = k.action === 'fly' || k.action === 'fight' ? 8 : 4;
          if (typeof k.y !== 'number' || !(k.y >= low && k.y <= high)) R.error(sf, `${what}.y: expected a height in tile units, -1 to 4 (-6 to 8 where it flies)`);
          else if (k.y !== 0) y = k.y;
        }
        // How far a flier is tipped (types.ts). Level is left out, as `y` 0 is.
        const tipped: { bank?: number; pitch?: number } = {};
        for (const [key, most] of [['bank', 180], ['pitch', 80]] as const) {
          const v = k[key];
          if (v === undefined) continue;
          if (typeof v !== 'number' || !(Math.abs(v) <= most)) R.error(sf, `${what}.${key}: expected degrees, -${most} to ${most}`);
          else if (v !== 0) tipped[key] = v;
        }
        // Where they face from here on: a point on the tile, not an angle, so nobody has to know
        // which way the compass runs in a diorama.
        let look: Keyframe['look'];
        if (k.look !== undefined) {
          const l = k.look;
          if (!isObj(l) || typeof l.x !== 'number' || typeof l.z !== 'number' || Math.abs(l.x) > 7 || Math.abs(l.z) > 7) R.error(sf, `${what}.look: expected a point on the ground, { x, z }, on the tile (-7 to 7)`);
          else look = { x: l.x, z: l.z };
        }
        // The Ring: holds from here until a keyframe says otherwise.
        if (k.unseen !== undefined && typeof k.unseen !== 'boolean') R.error(sf, `${what}.unseen: expected true or false`);
        if (k.action !== undefined && !(TRACK_ACTIONS as readonly unknown[]).includes(k.action)) {
          R.error(sf, `${what}.action: unknown action ${JSON.stringify(k.action)}; one of ${TRACK_ACTIONS.join(', ')}`);
        }
        // Done once, the clip fits the time to the next keyframe: there has to be one, and nothing
        // of its own (a gait's ground, a flight, a bed) may be timing the figure meanwhile.
        if (k.once !== undefined && typeof k.once !== 'boolean') R.error(sf, `${what}.once: expected true or false`);
        else if (k.once) {
          const n: unknown = (tr.keyframes as unknown[])[j + 1];
          if (['walk', 'run', 'fly', 'sleep', 'lie'].includes(k.action as string)) R.error(sf, `${what}.once: not for "${k.action}"; for something done on the spot (fight, talk, idle, hide, sit, play)`);
          else if (!isObj(n) || !((n.t as number) > k.t) || n.x !== k.x || n.z !== k.z || (n.y ?? 0) !== (k.y ?? 0)) R.error(sf, `${what}.once: the figure does it standing still until the next keyframe, which must come later, at the same spot`);
        }
        kfs.push({ t: k.t, x: k.x, z: k.z, ...y !== undefined ? { y } : {}, ...tipped, ...k.action ? { action: k.action as Keyframe['action'] } : {}, ...k.once === true ? { once: true } : {}, ...look ? { look } : {}, ...typeof k.unseen === 'boolean' ? { unseen: k.unseen } : {}, ...k.thought ? { thought: text(sf, k.thought, `${what}.thought`) } : {} });
        // Only the keyframe a move goes to says it flies, so one that leaves the air without
        // saying so would walk, or run, down through it.
        const from = kfs.at(-2), to = kfs.at(-1)!;
        // A "fight" come to from a flight is up there too, breathing, and may be flown on to (#440).
        const up = (j: number) => kfs[j]?.action === 'fly' || flownFight(kfs, j);
        // Tipped over on the ground it would be through it.
        if ((to.bank || to.pitch) && !up(kfs.length - 1)) R.error(sf, `${what}: \`bank\` and \`pitch\` are for a figure in the air: a "fly" keyframe, or a "fight" one come to from it`);
        // One holding on (`hang`) is up there as surely as a flier, and lets go the same way.
        const held = (j: number) => up(j) || kfs[j]?.action === 'hang';
        if (held(kfs.length - 2) && (from!.y ?? 0) > 0 && !held(kfs.length - 1) && Math.hypot(to.x - from!.x, to.z - from!.z) > 1e-3) {
          R.error(sf, `${what}: walks or runs down from the air; a move leaving a "fly" keyframe (or a "fight" one in the air, or a "hang") above the ground ends on one (land with a "fly" keyframe where it comes down)`);
        }
        // A "fight" where a flight ended reads like a blow struck on a perch, but stays on the wing.
        if (from?.action === 'fly' && flownFight(kfs, kfs.length - 1) && Math.hypot(to.x - from.x, to.z - from.z, to.y! - (from.y ?? 0)) <= 1e-3) {
          R.warn(sf, `${what}: a "fight" where the "fly" before it ends hovers there on the wing; to fight from a perch, land with an "idle" between them (if it is meant to hover, move it a little)`);
        }
      });
      tracks.push({ characterId: tr.characterId, keyframes: kfs, ...model !== undefined ? { model } : {}, ...becomes ? { becomes } : {} });
    });

    // Ponies and horses, and the way of whoever rides them.
    const read = readBeasts({
      error: (msg) => R.error(sf, msg),
      keys: (o, allowed, what) => keys(sf, o, allowed, what),
      // A pony is a prop; an eagle that flies is a character's model, which is also its download (#290).
      model: (v, what) => {
        const kind = typeof v === 'string' ? v.split('/')[0] : undefined;
        if (kind !== 'props' && kind !== 'characters') { R.error(sf, `${what}: expected a model under props/ or characters/, got ${String(v)}`); return undefined; }
        return readModel(R, sf, v, what, assetsDir, copies, kind);
      },
      becomes: readBecomes,
      cast: r.summary.characters,
      character: (id) => characters.find((c) => c.id === id),
    }, s.beasts, tracks);
    const { beasts } = read;
    tracks = read.tracks;
    // A ride written by hand (the way in, before the beast's `from`) needs a pony or a horse under it.
    for (const [i, track] of tracks.entries()) {
      const j = track.keyframes.findIndex((k) => k.action === 'ride' && !k.mounted);
      if (j >= 0 && !beasts?.some((b) => b.rider === track.characterId && b.ride)) {
        R.error(sf, `tracks[${i}].keyframes[${j}].action: "${track.characterId}" has no pony or horse here to ride; \`ride\` is for the \`rider\` of a beast that goes on foot`);
      }
    }

    for (const d of aloftDismounts(tracks)) {
      R.error(sf, `${d.rider} gets down in mid-air at keyframes[${d.keyframe}]: "${d.carrier}", which carries them, is not down under them; land the flier first and keep it there until they are off`);
    }

    // Two figures standing inside each other. A warning, not an error: nothing pushes them apart
    // at render time (that would make a figure's place depend on the others instead of on `t`),
    // so the staging is where it gets fixed. See src/timeline.ts `crowding`.
    // Two figures brushing as they pass is not worth a line; two standing in each other, or one
    // walking through the middle of another, is. Only five, the standing ones first, so one crowded
    // scene can't bury the rest of the build.
    const overlaps = crowded(tracks, (id) => charScale.get(id) ?? 1, CROWDING_STEPS, undefined, beasts);
    for (const c of overlaps.slice(0, 5)) {
      const how = c.still ? 'stand inside each other' : 'walk through each other';
      R.warn(sf, `${c.a} and ${c.b} ${how} at t = ${c.t} (${c.gap} apart, needs ${c.needs}); move a keyframe, or stand one of them on something with "y"`);
    }
    if (overlaps.length > 5) R.warn(sf, `and ${overlaps.length - 5} more overlaps`);

    const kindOf = new Map(factions.map((x) => [x.id, x.kind]));
    const armies = readArmies(FC, sf, s.armies, r.summary, factionIds, kindOf);
    // People in a crowd are drawn from one model, which the event then downloads.
    const crowd = armies?.some((a) => isModelled(crowdBody(kindOf.get(a.faction))))
      ? readModel(R, sf, CROWD_FILE, 'armies', assetsDir, copies, 'props') : undefined;

    // The place built for this event (a kit), and how its light changes from t = 0 to 1.
    const set = s.set === undefined ? undefined : readModel(R, sf, s.set, 'set', assetsDir, copies, 'kits');
    let grade: string | undefined;
    if (s.grade !== undefined) {
      if (typeof s.grade !== 'string' || !(s.grade in GRADES)) R.error(sf, `grade: one of ${Object.keys(GRADES).join(', ')}`);
      else grade = s.grade;
    }
    let scape: EventDetail['scape'];
    if (s.scape !== undefined) {
      const known = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(SCAPES, v);
      const names = Object.keys(SCAPES).join(', ');
      if (typeof s.scape === 'string') {
        if (!known(s.scape)) R.error(sf, `scape: one of ${names}`);
        else scape = s.scape;
      } else if (!Array.isArray(s.scape) || !s.scape.length) R.error(sf, 'scape: a name, or a list of { t, scape }');
      else {
        const list: ScapeKey[] = [];
        let st = -1;
        s.scape.forEach((k, i) => {
          if (!isObj(k) || typeof k.t !== 'number' || k.t < 0 || k.t > 1) { R.error(sf, `scape[${i}]: needs a time t, 0–1`); return; }
          keys(sf, k, ['t', 'scape'], `scape[${i}]`);
          if (!known(k.scape)) { R.error(sf, `scape[${i}].scape: one of ${names}`); return; }
          if (k.t < st) R.error(sf, `scape[${i}]: t must rise`);
          st = k.t;
          list.push({ t: k.t, scape: k.scape });
        });
        scape = list;
      }
    }
    let light: LightKey[] | undefined;
    if (s.light !== undefined) {
      light = [];
      if (!Array.isArray(s.light) || !s.light.length) R.error(sf, 'light: a list of { t, preset }');
      else {
        let lt = -1;
        s.light.forEach((k, i) => {
          if (!isObj(k) || typeof k.t !== 'number' || k.t < 0 || k.t > 1) { R.error(sf, `light[${i}]: needs a time t, 0–1`); return; }
          if (!(LIGHT_PRESETS as readonly string[]).includes(String(k.preset))) { R.error(sf, `light[${i}].preset: one of ${LIGHT_PRESETS.join(', ')}`); return; }
          if (k.t < lt) R.error(sf, `light[${i}]: t must rise`);
          lt = k.t;
          light!.push({ t: k.t, preset: k.preset as LightPreset });
        });
      }
    }

    // How the view is framed through the event (types.ts `CameraKey`). A tile runs -7 to 7, so a
    // look-at point outside that is pointing the camera off the diorama; a width under 2 holds
    // less ground than one figure stands on, and over 30 the tile is a speck.
    let camera: CameraKey[] | undefined;
    if (s.camera !== undefined) {
      camera = [];
      if (!Array.isArray(s.camera) || !s.camera.length) R.error(sf, 'camera: a list of { t, x, z, width }');
      else {
        let ct = -1;
        s.camera.forEach((k, i) => {
          const at = `camera[${i}]`;
          if (!isObj(k) || typeof k.t !== 'number' || k.t < 0 || k.t > 1) { R.error(sf, `${at}: needs a time t, 0–1`); return; }
          if (typeof k.x !== 'number' || typeof k.z !== 'number' || Math.abs(k.x) > 7 || Math.abs(k.z) > 7) { R.error(sf, `${at}: x and z are a point on the tile, -7 to 7`); return; }
          if (typeof k.width !== 'number' || !(k.width >= 2 && k.width <= 30)) { R.error(sf, `${at}.width: how much ground to hold in frame, 2 to 30 tile units`); return; }
          // `portrait` is the width for a phone held upright: never wider than the monitor's, or the
          // phone would see more than the author asked for, and as least as wide as one figure.
          if (k.portrait !== undefined && (typeof k.portrait !== 'number' || !(k.portrait >= 2 && k.portrait <= k.width))) {
            R.error(sf, `${at}.portrait: the width of ground to hold on a phone held upright, 2 to the key's width (${k.width}) tile units`); return;
          }
          if (k.t < ct) R.error(sf, `${at}: t must rise`);
          ct = k.t;
          camera!.push(k.portrait === undefined ? { t: k.t, x: k.x, z: k.z, width: k.width } : { t: k.t, x: k.x, z: k.z, width: k.width, portrait: k.portrait });
        });
      }
    }

    // Covers the set lifts away (types.ts `CoverKey`). A cover belongs to the kit, so the name
    // is checked against the `cover-*` objects the .glb actually has: a typo here would fail
    // silently at render time, with the scene still under its hill and nothing to say why.
    let reveal: CoverKey[] | undefined;
    if (s.reveal !== undefined) {
      reveal = [];
      const have = s.set === undefined ? undefined : coverNames(assetsDir, String(s.set));
      if (s.set === undefined) R.error(sf, 'reveal: only a set has covers to lift; add set: <kit>.glb');
      else if (!Array.isArray(s.reveal) || !s.reveal.length) R.error(sf, 'reveal: a list of { t, cover, amount }');
      else {
        const last = new Map<string, number>();
        s.reveal.forEach((k, i) => {
          const at = `reveal[${i}]`;
          if (!isObj(k) || typeof k.t !== 'number' || k.t < 0 || k.t > 1) { R.error(sf, `${at}: needs a time t, 0–1`); return; }
          if (typeof k.cover !== 'string' || !/^[a-z0-9-]+$/.test(k.cover)) { R.error(sf, `${at}.cover: the name of a cover in the kit, like hill`); return; }
          if (typeof k.amount !== 'number' || !(k.amount >= 0 && k.amount <= 1)) { R.error(sf, `${at}.amount: 0 (closed) to 1 (lifted away)`); return; }
          if (have && !have.includes(k.cover)) { R.error(sf, `${at}.cover: the set has no cover "${k.cover}"${have.length ? ` (it has ${have.join(', ')})` : ' (it names none)'}`); return; }
          const prev = last.get(k.cover);
          if (prev !== undefined && k.t < prev) R.error(sf, `${at}: t must rise within a cover`);
          last.set(k.cover, k.t);
          reveal!.push({ t: k.t, cover: k.cover, amount: k.amount });
        });
      }
    }

    // Parts of the set that burn or sink (types.ts `KitKey`). Checked against the kit's own
    // `burn-*` and `sink-*` objects, as a cover is: a misspelt part would leave the town standing
    // and nothing to say why.
    let kit: KitKey[] | undefined;
    if (s.kit !== undefined) {
      kit = [];
      const have = s.set === undefined ? undefined : partNames(assetsDir, String(s.set));
      if (s.set === undefined) R.error(sf, 'kit: only a set has parts to burn or sink; add set: <kit>.glb');
      else if (!Array.isArray(s.kit) || !s.kit.length) R.error(sf, 'kit: a list of { t, part, amount }');
      else {
        const last = new Map<string, number>();
        s.kit.forEach((k, i) => {
          const at = `kit[${i}]`;
          if (!isObj(k) || typeof k.t !== 'number' || k.t < 0 || k.t > 1) { R.error(sf, `${at}: needs a time t, 0–1`); return; }
          keys(sf, k, ['t', 'part', 'amount'], at);
          if (typeof k.part !== 'string' || !KIT_PART.test(k.part)) { R.error(sf, `${at}.part: a burn-<name> or sink-<name> object of the kit`); return; }
          if (typeof k.amount !== 'number' || !(k.amount >= 0 && k.amount <= 1)) { R.error(sf, `${at}.amount: 0 (as built) to 1 (burnt out, or sunk)`); return; }
          if (have && !have.includes(k.part)) { R.error(sf, `${at}.part: the set has no part "${k.part}"${have.length ? ` (it has ${have.join(', ')})` : ' (it names none)'}`); return; }
          const prev = last.get(k.part);
          if (prev !== undefined && k.t < prev) R.error(sf, `${at}: t must rise within a part`);
          last.set(k.part, k.t);
          kit!.push({ t: k.t, part: k.part, amount: k.amount });
        });
      }
    }

    // Rain and lightning (types.ts `Storm`). Flashes are kept apart, from each other and from a
    // `flash` of the light, so nobody is shown them faster than is safe (src/scene/storm.ts).
    let storm: Storm | undefined;
    if (s.storm !== undefined) {
      const st = isObj(s.storm) ? s.storm : {};
      keys(sf, st, ['rain', 'dry', 'keys', 'lightning'], 'storm');
      const patches = (list: unknown, at: string): Patch[] => {
        if (!Array.isArray(list) || !list.length) { R.error(sf, `${at}: a list of { x, z, rx, rz }`); return []; }
        return list.flatMap((p, i) => {
          if (!isObj(p) || ![p.x, p.z, p.rx, p.rz].every((v) => typeof v === 'number') || !(Number(p.rx) > 0 && Number(p.rz) > 0)) {
            R.error(sf, `${at}[${i}]: needs x, z and a radius above 0 each way, rx and rz`); return [];
          }
          keys(sf, p, ['x', 'z', 'rx', 'rz'], `${at}[${i}]`);
          return [{ x: p.x, z: p.z, rx: p.rx, rz: p.rz } as Patch];
        });
      };
      const out: Storm = { rain: patches(st.rain, 'storm.rain'), keys: [] };
      if (st.dry !== undefined) out.dry = patches(st.dry, 'storm.dry');
      if (!Array.isArray(st.keys) || !st.keys.length) R.error(sf, 'storm.keys: a list of { t, amount }');
      else {
        let last = 0;
        st.keys.forEach((k, i) => {
          const at = `storm.keys[${i}]`;
          if (!isObj(k) || typeof k.t !== 'number' || k.t < 0 || k.t > 1) { R.error(sf, `${at}: needs a time t, 0–1`); return; }
          keys(sf, k, ['t', 'amount'], at);
          if (typeof k.amount !== 'number' || !(k.amount >= 0 && k.amount <= 1)) { R.error(sf, `${at}.amount: 0 (dry) to 1 (pouring)`); return; }
          if (k.t < last) R.error(sf, `${at}: t must rise`);
          last = k.t;
          out.keys.push({ t: k.t, amount: k.amount });
        });
      }
      if (st.lightning !== undefined) {
        if (!Array.isArray(st.lightning)) R.error(sf, 'storm.lightning: a list of times, 0–1');
        else {
          out.lightning = [];
          const duration = Number(s.duration);
          for (const [i, t] of st.lightning.entries()) {
            const at = `storm.lightning[${i}]`;
            if (typeof t !== 'number' || t < 0 || t > 1) { R.error(sf, `${at}: a time t, 0–1`); continue; }
            const before = out.lightning.at(-1);
            if (before !== undefined && t < before) R.error(sf, `${at}: t must rise`);
            else if (before !== undefined && (t - before) * duration < LIGHTNING_GAP) R.error(sf, `${at}: at least ${LIGHTNING_GAP} s after the strike before`);
            if (out.keys.length && !(amountAt(out.keys, t) > 0)) R.error(sf, `${at}: only while it rains`);
            const flash = (light ?? []).find((k) => k.preset === 'flash' && Math.abs(t - k.t) * duration < LIGHTNING_GAP);
            if (flash) R.error(sf, `${at}: at least ${LIGHTNING_GAP} s from the flash of light at t = ${flash.t}`);
            out.lightning.push(t);
          }
        }
      }
      storm = out;
    }

    // One-shot sounds at their moments (types.ts `SoundKey`). The ambience of an event is a
    // function of its place and the hour and needs nothing here (DESIGN §9.5); this is what the
    // story does. The vocabulary is closed, because a cue the engine cannot synthesize is a cue
    // that would simply be silent.
    let sound: SoundKey[] | undefined;
    if (s.sound !== undefined) {
      sound = [];
      if (!Array.isArray(s.sound) || !s.sound.length) R.error(sf, 'sound: a list of { t, cue }');
      else {
        let st = -1;
        s.sound.forEach((k, i) => {
          const at = `sound[${i}]`;
          if (!isObj(k) || typeof k.t !== 'number' || k.t < 0 || k.t > 1) { R.error(sf, `${at}: needs a time t, 0–1`); return; }
          const cue = AUTHORED_CUES.find((c) => c === k.cue);
          if (cue === undefined) { R.error(sf, `${at}.cue: one of ${AUTHORED_CUES.join(', ')}`); return; }
          if (k.gain !== undefined && (typeof k.gain !== 'number' || !(k.gain > 0 && k.gain <= 2))) { R.error(sf, `${at}.gain: louder or softer than the cue's own level, 0–2`); return; }
          if (k.t < st) R.error(sf, `${at}: t must rise`);
          st = k.t;
          sound!.push({ t: k.t, cue, ...k.gain !== undefined ? { gain: k.gain } : {} });
        });
      }
    }

    // Recordings: audio/<lang>.yaml + audio/<lang>.<ext>
    const rec = readRecordings(path.join(r.dir, 'audio'), narration, r.summary.age, `data/audio/${r.summary.id}`);
    const audioFiles = rec.audioFiles;
    r.summary.audio.push(...rec.langs);

    r.summary.stage = stage;
    const detail: EventDetail = { ...r.summary, stage, durationSeconds: Number(s.duration), narration, beats, tracks, ...beasts ? { beasts } : {}, ...armies ? { armies } : {}, ...crowd ? { crowd } : {}, ...set ? { set } : {}, ...light?.length ? { light } : {}, ...grade ? { grade } : {}, ...scape ? { scape } : {}, ...camera?.length ? { camera } : {}, ...reveal?.length ? { reveal } : {}, ...kit?.length ? { kit } : {}, ...storm ? { storm } : {}, ...sound?.length ? { sound } : {}, audioFiles, payload: [] };
    // Every URL in it was put on `copies` by the reader that returned it.
    detail.payload = eventPayload(detail, (c) => characters.find((x) => x.id === c)?.model, (src) => fs.statSync(copies.find((c) => c.to === src)!.from).size);
    if (r.summary.status === 'animated') {
      checkAnimated((m) => R.error(r.file, m), detail, (c) => characters.find((x) => x.id === c)?.model, rec.stale, assetsDir);
    }
    details.push(detail);
  }

  // A place a told event happens in needs somewhere on a map, so the world view can put the
  // event there. A place deliberately on no map says so (`map: nowhere`) and is not warned about.
  for (const pid of placesOffMap) {
    const told = raws.filter((r) => r.summary.place === pid && STATUS_RANK[r.summary.status] >= STATUS_RANK.scripted);
    if (told.length) R.warn(placeFile.get(pid)!, `has no map: position, but ${told.length} told event${told.length > 1 ? 's happen' : ' happens'} here (add \`map:\`, or \`map: nowhere\` with a comment saying why)`);
  }

  // Scripts: every narration as text, so a scripted event can be read before it is staged.
  const scripts: EventScript[] = raws.filter((r) => r.narration?.length)
    .map((r) => ({ id: r.summary.id, passages: r.narration!.map((p) => ({ id: p.id, text: p.text })) }));

  // ---------- derived lookups ----------
  const events = raws.map((r) => r.summary);
  const byCharacter: Record<string, string[]> = Object.fromEntries(characters.map((c) => [c.id, []]));
  const byPlace: Record<string, string[]> = Object.fromEntries(places.map((p) => [p.id, []]));
  const arcMap = new Map(arcs.map((a) => [a.id, a]));
  const journeyMap = new Map(journeys.map((j) => [j.id, j]));
  for (const e of events) {
    for (const c of e.characters) byCharacter[c]?.push(e.id);
    if (e.place) byPlace[e.place]?.push(e.id);
    for (const a of e.arcs) arcMap.get(a)?.events.push(e.id);
    for (const j of e.journeys) {
      const jr = journeyMap.get(j);
      if (!jr) continue;
      jr.events.push(e.id);
      for (const c of e.characters) if (jr.characters.includes(c) && e.span && jr.span && (e.span.to < jr.span.from - EPS || e.span.from > jr.span.to + EPS)) {
        R.warn(byId.get(e.id)!.file, `is part of journey "${j}" but falls outside its dates`);
        break;
      }
      // A stop on the journey whose dates miss every waypoint at its place: the waypoint can't take its moment.
      const here = jr.waypoints.filter((w) => w.place === e.place);
      if (e.span && here.length && !here.some((w) => overlaps(w.span, e.span!))) {
        R.warn(byId.get(e.id)!.file, `is at "${e.place}" on journey "${j}" but overlaps none of its waypoints there; widen the waypoint (an end?) or check the dates`);
      }
    }
  }
  const arcFile = new Map(arcRaws.map((a) => [a.arc.id, a.file]));
  for (const a of arcs) {
    const spans = a.events.map((id) => byId.get(id)!.summary.span).filter((s): s is Span => !!s);
    if (spans.length) a.span = { from: Math.min(...spans.map((s) => s.from)), to: Math.max(...spans.map((s) => s.to)) };
    if (!a.events.length) R.warn(arcFile.get(a.id)!, 'no events belong to this arc yet');
  }
  // An arc that tells: its map, its framing, its hosts and roads, and the checks that need the
  // rest of the content (§4.10). An arc's `t` is narration time, not history, so nothing of this
  // reaches the time axis or the lanes.
  const eventById = new Map(events.map((e) => [e.id, e]));
  const arcDetails = resolveArcTellings(AC, arcRaws, {
    events: eventById, places: new Map(places.map((p) => [p.id, p])), journeys: journeyMap, factionIds,
    ageOfEvent: (id) => eventById.get(id)?.age,
  });
  // The telling as text, under the arc's own namespace: an arc and an event can never record
  // over each other (`arc/<id>`, §4.10).
  for (const a of arcRaws) {
    if (a.narration?.length) scripts.push({ id: `arc/${a.arc.id}`, passages: a.narration.map((p) => ({ id: p.id, text: p.text })) });
  }
  // The family graph: children, siblings, half-siblings, generation depth, houses (kin.ts, §4.11).
  const { family, houses }: { family: Record<string, Family>; houses: House[] } = deriveFamily(KC, characters, charFile, events, lifeDeclarations);
  // A character who stands in the parentage graph may honestly have no scene: a grandparent
  // written to join two families is the whole point of the tree, not a loose end.
  for (const c of characters) {
    if (byCharacter[c.id].length || journeys.some((j) => j.characters.includes(c.id)) || standsInParentage(family[c.id])) continue;
    R.warn(charFile.get(c.id)!, 'appears in no event or journey');
  }

  const byFaction = battlesByFaction(factions, events);
  // Being named by an arc's `hosts` is a reason to exist, exactly as being on a battle's `sides`
  // is: the host of Angband marches across the map of the Fall of Gondolin without a battle of
  // its own in the content (§4.10). So is a crowd an event's `armies` draws: spiders fight no battle.
  const inArcs = factionsInArcs(arcDetails);
  const inArmies = factionsInArmies(details);
  for (const x of factions) {
    if (byFaction[x.id].length || inArcs.has(x.id) || inArmies.has(x.id)) continue;
    R.warn(path.join(contentDir, 'factions', `${x.id}.yaml`), 'fights in no battle yet (no event lists it in `sides` or draws it in `armies`, and no arc\'s telling names it in `hosts`)');
  }
  // Only ever a crowd: the search doesn't offer them as sides.
  const crowds = factions.map((x) => x.id).filter((id) => inArmies.has(id) && !byFaction[id].length && !inArcs.has(id));

  for (const [k, n] of R.missingByFile) {
    const [file, lang] = k.split('|');
    R.warnings.push(`${file}: ${n} text${n > 1 ? 's' : ''} missing "${lang}"`);
  }

  // Every age with something to watch should have someone to tell it.
  for (const a of ages) {
    if (a.narrator) continue;
    const staged = events.filter((e) => e.age === a.id && STATUS_RANK[e.status] >= STATUS_RANK.staged);
    if (staged.length) R.warn(ageFile.get(a.id)!, `has staged events but no narrator (${staged.map((e) => e.id).join(', ')}); add narrator: <id>`);
  }

  const lanes = characterLanes(characters.map((c) => c.id), events, journeys, new Set(ages.filter((a) => a.foretold).map((a) => a.id)));

  return {
    index: { ages, characters, places, arcs, journeys, events, byCharacter, byPlace, lanes, factions, byFaction, crowds, family, houses, maps: geographies.map((g) => g.id) },
    details, scripts, narrators, pronunciation, eventDirs: Object.fromEntries(raws.map((r) => [r.summary.id, r.dir])),
    arcDetails, arcDirs: Object.fromEntries(arcRaws.filter((a) => a.dir).map((a) => [a.arc.id, a.dir!])), geographies,
    copies, errors: R.errors, warnings: R.warnings, notes: R.notes, missing: R.missing,
  };
}

/** Spans narrower than this (in years of the Sun, about a month) count as exact anchors. */
const ANCHOR_WIDTH = 0.1;

/**
 * Give every dated event a best-guess moment `at` within its honest span.
 *
 * `events` arrive in story order (age, then folder sort key). Exact-dated
 * events (anchors) sit at their middle. Every other event gets a window: its own
 * span, narrowed by the nearest anchors before and after it in its characters'
 * lanes. Events sharing the same window are spaced evenly across it in story order,
 * so six "summer 2941" events become a sequence through that summer, not a pile-up.
 * Each event also gets `atReason`: which of these steps placed it, and the anchors (or the
 * event it must follow) that did, so the site can explain the guess in words.
 */
export function estimatePositions(events: EventSummary[]): void {
  const mid = (s: Span) => (s.from + s.to) / 2;
  const isAnchor = (e: EventSummary) => !!e.span && e.span.to - e.span.from <= ANCHOR_WIDTH;
  const order = new Map(events.map((e, i) => [e.id, i]));
  const lanes = new Map<string, EventSummary[]>();
  for (const e of events) if (e.span) for (const c of e.characters) {
    if (!lanes.has(c)) lanes.set(c, []);
    lanes.get(c)!.push(e);
  }
  const groups = new Map<string, { from: number; to: number; members: EventSummary[] }>();
  const round = (x: number) => Math.round(x * 1e4) / 1e4;
  for (const e of events) {
    delete e.atReason;
    if (!e.span) continue;
    if (isAnchor(e)) { e.at = mid(e.span); e.atReason = { kind: 'exact' }; continue; }
    let from = e.span.from, to = e.span.to;
    // The anchors that set each bound, and the lane (character) each was found in.
    let after: { id: string; lane: string } | undefined, before: { id: string; lane: string } | undefined;
    const me = order.get(e.id)!;
    for (const c of e.characters) for (const o of lanes.get(c)!) {
      if (!isAnchor(o)) continue;
      const m = mid(o.span!);
      if (order.get(o.id)! < me && m < to && m > from) { from = m; after = { id: o.id, lane: c }; }
      if (order.get(o.id)! > me && m > from && m < to) { to = m; before = { id: o.id, lane: c }; }
    }
    const lane = [...new Set([after?.lane, before?.lane].filter((x): x is string => !!x))];
    e.atReason = {
      kind: after && before ? 'between-anchors' : after ? 'after-anchor' : before ? 'before-anchor' : 'range-midpoint',
      ...after ? { after: after.id } : {}, ...before ? { before: before.id } : {}, ...lane.length ? { lane } : {},
      window: [round(from), round(to)],
    };
    const key = `${from.toFixed(4)}|${to.toFixed(4)}`;
    if (!groups.has(key)) groups.set(key, { from, to, members: [] });
    groups.get(key)!.members.push(e);
  }
  for (const g of groups.values()) {
    g.members.forEach((e, k) => {
      e.at = g.from + ((g.to - g.from) * (k + 1)) / (g.members.length + 1);
      if (g.members.length > 1) {
        e.atReason!.shared = g.members.length;
        if (e.atReason!.kind === 'range-midpoint') e.atReason!.kind = 'spaced-in-range';
      }
    });
  }

  // Forward pass in story order: nothing happens before what it follows, whether that's the
  // previous event in a shared character's lane or an event it is caused-by / enabled-by.
  const byId = new Map(events.map((e) => [e.id, e]));
  const lastInLane = new Map<string, { id: string; at: number }>();
  for (const e of events) {
    if (e.at === undefined || !e.span) continue;
    let floor = -Infinity;
    let follows: { id: string; via: NonNullable<AtReason['via']>; lane?: string } | undefined;
    for (const c of e.characters) {
      const last = lastInLane.get(c);
      if (last && last.at > floor) { floor = last.at; follows = { id: last.id, via: 'lane', lane: c }; }
    }
    for (const l of e.links) if (l.type === 'caused-by' || l.type === 'enabled-by') {
      const x = byId.get(l.to)?.at;
      if (x !== undefined && order.get(l.to)! < order.get(e.id)! && x > floor) { floor = x; follows = { id: l.to, via: l.type }; }
    }
    if (!isAnchor(e) && e.at <= floor && follows) {
      e.at = Math.min(floor + ONE_DAY, e.span.to);
      const r = e.atReason!;
      e.atReason = {
        kind: 'after-predecessor', follows: follows.id, via: follows.via,
        ...follows.lane ? { lane: [follows.lane] } : {}, ...r.window ? { window: r.window } : {},
      };
    }
    for (const c of e.characters) lastInLane.set(c, { id: e.id, at: e.at });
  }
}

/**
 * Best-guess moments for journey waypoints. A waypoint that matches an event on the
 * journey (same place, overlapping dates, and the event's `at` inside the waypoint's range)
 * takes that event's `at`; other exact-dated ones sit at their middle; the rest are spaced between
 * their neighbours. Every guess stays inside its waypoint's honest range (`date` to `end`)
 * and never before the waypoint before it, as far as that range allows.
 */
export function estimateWaypoints(journeys: Journey[], events: EventSummary[]): void {
  for (const j of journeys) {
    const known: (number | undefined)[] = [];
    let last = -Infinity;
    for (const w of j.waypoints) {
      delete w.event;
      // A matching event says more than the middle of a short range (a month-long stay in
      // Rivendell takes the moon-letters' 1 Lithe, not mid-June), so it comes first.
      const e = events.find((x) => x.journeys.includes(j.id) && x.place === w.place && x.span && x.at !== undefined
        && overlaps(x.span, w.span) && x.at >= last
        && x.at >= w.span.from - EPS && x.at <= w.span.to + EPS);
      let at = e?.at;
      if (e) w.event = e.id;
      if (at === undefined && w.span.to - w.span.from <= ANCHOR_WIDTH) at = (w.span.from + w.span.to) / 2;
      known.push(at);
      if (at !== undefined) last = at;
    }
    for (let i = 0; i < j.waypoints.length; i++) {
      if (known[i] !== undefined) { j.waypoints[i].at = known[i]!; continue; }
      let k = i;
      while (k < j.waypoints.length && known[k] === undefined) k++;
      const run = j.waypoints.slice(i, k);
      const lo = i > 0 ? j.waypoints[i - 1].at : run[0].span.from;
      const hi = k < j.waypoints.length ? known[k]! : run.at(-1)!.span.to;
      run.forEach((w, n) => {
        const g = lo + ((hi - lo) * (n + 1)) / (run.length + 1);
        w.at = Math.min(Math.max(g, w.span.from), w.span.to);
      });
      i = k - 1;
    }
    // Forward pass: a guess never falls before the previous waypoint's, unless its own range ends earlier.
    for (let i = 1; i < j.waypoints.length; i++) {
      const w = j.waypoints[i], prev = j.waypoints[i - 1].at;
      if (w.at < prev) w.at = Math.min(prev, w.span.to);
    }
  }
}

/**
 * Each character's lane (docs/DESIGN.md §3.2): their events in story order, and between them
 * the waypoints of their journeys that none of their events covers (a waypoint matched to an
 * event they are in is that event). Waypoints are placed by best guess: before the first of
 * the character's events whose guess comes later, so the lane keeps story order. `events`
 * arrive in story order, with `at` and the waypoints' `at` and `event` already estimated.
 * Events in a foretold age (`foretoldAges`) come after every leg: prophecy follows history.
 */
export function characterLanes(characterIds: string[], events: EventSummary[], journeys: Journey[], foretoldAges = new Set<string>()): Record<string, LaneEntry[]> {
  const chars = new Map(events.map((e) => [e.id, e.characters]));
  const story = new Map(events.map((e, i) => [e.id, i]));
  const lanes: Record<string, LaneEntry[]> = {};
  for (const c of characterIds) {
    const mine = events.filter((e) => e.characters.includes(c));
    const legs: { at: number; entry: LaneEntry; after?: number }[] = [];
    for (const j of journeys) {
      if (!j.characters.includes(c)) continue;
      j.waypoints.forEach((w, i) => {
        if (w.event && chars.get(w.event)?.includes(c)) return; // that event is in the lane already
        legs.push({ at: w.at, entry: { journey: j.id, waypoint: i }, after: w.event ? story.get(w.event) : undefined });
      });
    }
    legs.sort((a, b) => a.at - b.at); // stable: a journey's own order breaks ties
    const lane: LaneEntry[] = [];
    let k = 0;
    for (const e of mine) {
      // What is foretold comes after every journey: the lane's history ends before its prophecy.
      if (foretoldAges.has(e.age)) while (k < legs.length) lane.push(legs[k++].entry);
      // A leg guessed at the same moment as the event comes first when the event it is tied to
      // (the waypoint's `event`, one this character is not in) comes earlier in story order.
      const si = story.get(e.id)!;
      while (k < legs.length && e.at !== undefined && (legs[k].at < e.at || (legs[k].at === e.at && (legs[k].after ?? Infinity) < si))) lane.push(legs[k++].entry);
      lane.push({ event: e.id });
    }
    while (k < legs.length) lane.push(legs[k++].entry);
    lanes[c] = lane;
  }
  return lanes;
}

/** Write the build result into `<publicDir>/data/`, replacing what was there. */
export function writeContent(result: BuildResult, publicDir: string): void {
  const out = path.join(publicDir, 'data');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'events'), { recursive: true });
  fs.mkdirSync(path.join(out, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(out, 'arcs'), { recursive: true });
  fs.mkdirSync(path.join(out, 'maps'), { recursive: true });
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(result.index));
  for (const d of result.details) fs.writeFileSync(path.join(out, 'events', `${d.id}.json`), JSON.stringify(d));
  for (const d of result.arcDetails) fs.writeFileSync(path.join(out, 'arcs', `${d.id}.json`), JSON.stringify(d));
  for (const g of result.geographies) fs.writeFileSync(path.join(out, 'maps', `${g.id}.json`), JSON.stringify(g));
  // A script id may be namespaced (`arc/<id>`, §4.10), so it can name a folder of its own.
  for (const s of result.scripts) {
    const f = path.join(out, 'scripts', `${s.id}.json`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(s));
  }
  for (const c of result.copies) {
    const to = path.join(publicDir, c.to);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(c.from, to);
  }
}

/** One-paragraph summary for the console. */
export function describe(result: BuildResult): string {
  const ev = result.index.events;
  const by = (s: Status) => ev.filter((e) => e.status === s).length;
  const lines = [
    `content: ${ev.length} events (${by('outline')} outline, ${by('scripted')} scripted, ${by('staged')} staged, ${by('animated')} animated), ` +
    `${result.index.characters.length} characters, ${result.index.places.length} places, ${result.index.arcs.length} arcs (${result.arcDetails.length} told over the map), ${result.index.journeys.length} journeys, ${result.index.factions.length} factions, ${result.geographies.length} map geograph${result.geographies.length === 1 ? 'y' : 'ies'}`,
  ];
  for (const [l, n] of Object.entries(result.missing)) lines.push(`translations: ${n} texts missing "${l}"`);
  for (const w of result.warnings) lines.push(`  warning  ${w}`);
  for (const n of result.notes) lines.push(`  note     ${n}`);
  if (result.notes.length) lines.push(`recordings: ${result.notes.length} waiting to be re-recorded`);
  for (const e of result.errors) lines.push(`  ERROR    ${e}`);
  lines.push(result.errors.length ? `✗ ${result.errors.length} error(s)` : '✓ content is valid');
  return lines.join('\n');
}
