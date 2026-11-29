/**
 * The parentage graph: everything a family tree needs, derived from the one authored edge
 * `parents` (docs/DESIGN.md §3.6, §4.11). Pure and tested, like laneRows.ts and whereabouts.ts:
 * no files, no dates, no DOM — ids in, relations out.
 *
 * Nothing here is ever authored. Siblings, half-siblings, ancestors, descendants, cousins,
 * uncles, nephews, generation depth and the houses are all consequences of `parents`, and
 * authoring one of them would be writing the same fact twice (§4.11).
 */

/** Who each character's parents are: the authored edge, and the only input these functions need. */
export interface KinGraph {
  /** Parents of each character, 0–2 ids, order meaningless. */
  parents: Map<string, string[]>;
  /** Children of each character: derived from `parents`, in the order the parents were read. */
  children: Map<string, string[]>;
}

/** Build the graph from the authored parentage. Ids with no entry simply have no parents. */
export function kinGraph(parents: Iterable<readonly [string, readonly string[]]>): KinGraph {
  const p = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  for (const [id, ps] of parents) {
    const mine = [...new Set(ps)];
    p.set(id, mine);
    for (const parent of mine) {
      const kids = children.get(parent) ?? [];
      if (!kids.includes(id)) kids.push(id);
      children.set(parent, kids);
    }
  }
  return { parents: p, children };
}

const parentsOf = (g: KinGraph, id: string) => g.parents.get(id) ?? [];
const childrenOf = (g: KinGraph, id: string) => g.children.get(id) ?? [];

/** Everyone the graph knows anything about (a parent, a child, or both). */
export function peopleOf(g: KinGraph): string[] {
  const all = new Set<string>();
  for (const [id, ps] of g.parents) { all.add(id); for (const p of ps) all.add(p); }
  return [...all];
}

/**
 * A sibling: someone who shares at least one parent. `half` is true only when the sources are
 * clear about it — one shared parent while each has a second, different one (Fëanor and
 * Fingolfin). One known parent apiece says nothing either way, so it stays a plain sibling:
 * silence is silence (§4.11).
 */
export interface Sibling {
  id: string;
  half: boolean;
  /** The parents the two share. */
  shared: string[];
}

export function siblings(g: KinGraph, id: string): Sibling[] {
  const mine = parentsOf(g, id);
  const out: Sibling[] = [];
  for (const p of mine) for (const other of childrenOf(g, p)) {
    if (other === id || out.some((s) => s.id === other)) continue;
    const theirs = parentsOf(g, other);
    const shared = mine.filter((x) => theirs.includes(x));
    out.push({ id: other, half: shared.length === 1 && mine.length > 1 && theirs.length > 1, shared });
  }
  return out;
}

/** How far above `id` each ancestor stands (a parent is 1). Cycle-safe. */
export function ancestorDepths(g: KinGraph, id: string): Map<string, number> {
  const depth = new Map<string, number>();
  let front = [id];
  for (let up = 1; front.length; up++) {
    const next: string[] = [];
    for (const x of front) for (const p of parentsOf(g, x)) {
      if (p === id || depth.has(p)) continue;
      depth.set(p, up);
      next.push(p);
    }
    front = next;
  }
  return depth;
}

/** Every ancestor, nearest first. */
export const ancestors = (g: KinGraph, id: string): string[] =>
  [...ancestorDepths(g, id)].sort((a, b) => a[1] - b[1]).map(([x]) => x);

/** How far below `id` each descendant stands (a child is 1). Cycle-safe. */
export function descendantDepths(g: KinGraph, id: string): Map<string, number> {
  const depth = new Map<string, number>();
  let front = [id];
  for (let down = 1; front.length; down++) {
    const next: string[] = [];
    for (const x of front) for (const c of childrenOf(g, x)) {
      if (c === id || depth.has(c)) continue;
      depth.set(c, down);
      next.push(c);
    }
    front = next;
  }
  return depth;
}

/** Every descendant, nearest first. */
export const descendants = (g: KinGraph, id: string): string[] =>
  [...descendantDepths(g, id)].sort((a, b) => a[1] - b[1]).map(([x]) => x);

/**
 * The nearest ancestor two people share, and how far above each of them it stands. The sentence
 * §3.6 puts under two cards (*They share an ancestor: Finwë, four generations above Galadriel
 * and six above Gil-galad*) comes straight from this. A person counts as their own ancestor
 * here, so a parent and child share the parent, one generation up and zero.
 */
export function nearestCommonAncestor(
  g: KinGraph, a: string, b: string,
): { id: string; upA: number; upB: number } | undefined {
  const up = (x: string) => { const m = ancestorDepths(g, x); m.set(x, 0); return m; };
  const ua = up(a), ub = up(b);
  let best: { id: string; upA: number; upB: number } | undefined;
  for (const [id, da] of ua) {
    const db = ub.get(id);
    if (db === undefined) continue;
    const sum = da + db;
    if (!best || sum < best.upA + best.upB) best = { id, upA: da, upB: db };
  }
  return best;
}

/**
 * Generation depth: 0 for everyone the content gives no parents, and one more than the deepest
 * parent otherwise. It is a row in the tree, never a date — descent is not time (§3.6).
 * Cycle-safe: a character caught in a cycle is given the depth of its entry point.
 */
export function generations(g: KinGraph): Map<string, number> {
  const depth = new Map<string, number>();
  const open = new Set<string>();
  const walk = (id: string): number => {
    const seen = depth.get(id);
    if (seen !== undefined) return seen;
    if (open.has(id)) return 0;
    open.add(id);
    const ps = parentsOf(g, id);
    const d = ps.length ? Math.max(...ps.map(walk)) + 1 : 0;
    open.delete(id);
    depth.set(id, d);
    return d;
  };
  for (const id of peopleOf(g)) walk(id);
  return depth;
}

/** The ids on a parentage cycle, if there is one: nobody may be their own ancestor (§4.11). */
export function parentageCycle(g: KinGraph): string[] | undefined {
  const done = new Set<string>();
  const path: string[] = [];
  const open = new Set<string>();
  const walk = (id: string): string[] | undefined => {
    if (open.has(id)) return [...path.slice(path.indexOf(id)), id];
    if (done.has(id)) return undefined;
    open.add(id);
    path.push(id);
    for (const p of parentsOf(g, id)) {
      const found = walk(p);
      if (found) return found;
    }
    path.pop();
    open.delete(id);
    done.add(id);
    return undefined;
  };
  for (const id of peopleOf(g)) {
    const found = walk(id);
    if (found) return found;
  }
  return undefined;
}

/**
 * The houses: the connected parts of the parentage graph, each a list of ids. A house is the
 * graph, not a content kind (§4.11), so it is found here and named by the build.
 */
export function houses(g: KinGraph): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  for (const start of peopleOf(g)) {
    if (seen.has(start)) continue;
    const members: string[] = [];
    const queue = [start];
    seen.add(start);
    while (queue.length) {
      const x = queue.shift()!;
      members.push(x);
      for (const y of [...parentsOf(g, x), ...childrenOf(g, x)]) if (!seen.has(y)) { seen.add(y); queue.push(y); }
    }
    out.push(members.sort());
  }
  return out;
}

/**
 * What `other` is to `subject`, where the parentage can say it: the same direction the authored
 * `kin` words read in (on Frodo, `{ id: bilbo, as: cousin }` says *Bilbo, cousin of Frodo*).
 * Gender is never guessed, so the words are the gender-free ones i18n already keeps (§3.2).
 * This is what tells the build that a `kin` entry has become derivable (§4.11).
 */
export type DerivedRelation =
  | 'parent' | 'child' | 'sibling' | 'half-sibling'
  | 'grandparent' | 'grandchild' | 'ancestor' | 'descendant'
  | 'uncle' | 'nephew' | 'cousin';

export function derivedRelation(g: KinGraph, subject: string, other: string): DerivedRelation | undefined {
  if (subject === other) return undefined;
  if (parentsOf(g, subject).includes(other)) return 'parent';
  if (parentsOf(g, other).includes(subject)) return 'child';
  const sib = siblings(g, subject).find((s) => s.id === other);
  if (sib) return sib.half ? 'half-sibling' : 'sibling';
  const up = ancestorDepths(g, subject).get(other);
  if (up !== undefined) return up === 2 ? 'grandparent' : 'ancestor';
  const down = descendantDepths(g, subject).get(other);
  if (down !== undefined) return down === 2 ? 'grandchild' : 'descendant';
  // A sibling of a parent, or the child of a sibling: one word each way, no gender.
  if (parentsOf(g, subject).some((p) => siblings(g, p).some((s) => s.id === other))) return 'uncle';
  if (parentsOf(g, other).some((p) => siblings(g, p).some((s) => s.id === subject))) return 'nephew';
  const common = nearestCommonAncestor(g, subject, other);
  if (common && common.upA >= 2 && common.upB >= 2) return 'cousin';
  return undefined;
}

// ---------------------------------------------------------------------------
// The tree as data (docs/DESIGN.md §3.6). The view (src/kin.ts) draws what these
// return and nothing more: which people stand in which band, which of them stand as a
// couple, which bands are too wide to read, how far a single-child line runs, and the warm
// words for how two people are related. Rows are generations, never dates: descent is not
// time.
// ---------------------------------------------------------------------------

/** How many cards a band holds before it collapses to the people joined to the centre plus a chip. */
export const BAND_CAP = 10;

export interface TreeRequest {
  /** The person at the centre first, then the lines grafted in with `also=`. */
  centres: string[];
  /** Generations of ancestors and of descendants, or the whole line. */
  up: number | 'all';
  down: number | 'all';
  /**
   * Who stands beside whom: spouses (and betrothals), in the order they were married.
   * Marriage is not descent, so it is passed in rather than derived here.
   */
  spouses?: Map<string, readonly string[]>;
  /**
   * The authored `kin` ties (§4.11): a relation the parentage cannot reach. It is never a
   * generation, so these people stand in the same band as the person they are tied to, and the
   * view draws the tie dotted — which is how a kinsman with no parentage at all is in the
   * picture rather than silently absent.
   */
  kin?: Map<string, readonly string[]>;
  /** Cards per band before the band collapses (BAND_CAP by default). */
  cap?: number;
  /** Bands the visitor has opened in place, by level: drawn whole however wide they are. */
  opened?: Iterable<number>;
}

/** One or more people drawn side by side: a single person, a couple, or Finwë between two wives. */
export interface TreeUnit {
  people: string[];
}

export interface TreeBand {
  /** Generations from the centre: -1 the parents, 0 the centre's own band, +1 the children. */
  level: number;
  units: TreeUnit[];
  /** Left out by the collapse, in drawing order: the chip says how many and who they are. */
  hidden: string[];
}

export interface Tree {
  bands: TreeBand[];
  /** Everyone drawn, and the band they stand in. */
  level: Map<string, number>;
  /** Why each person is here, nearest reason first: it ranks them when a band must collapse. */
  rank: Map<string, number>;
}

/** Ranks, lowest kept first when a band is too wide (§3.6: "the people joined to the centre"). */
const R_CENTRE = 0, R_CENTRE_SPOUSE = 1, R_LINE = 2, R_LINE_SPOUSE = 3, R_SIBLING = 4, R_OTHER = 5;

const depthIn = (m: Map<string, number>, limit: number | 'all') =>
  [...m].filter(([, d]) => limit === 'all' || d <= limit);

/**
 * Who stands in the tree, and where. From the centre outwards, by the rules §3.6 states:
 * the centre's ancestors up to `up` and descendants down to `down`; their siblings (the
 * children of each ancestor, so a grandparent brings the aunts and uncles); the children of
 * those siblings; and the spouse of anybody already drawn, beside them. Nobody is invented:
 * a parent the sources never name is simply not there.
 */
export function familyTree(g: KinGraph, req: TreeRequest): Tree {
  const { centres, up, down } = req;
  const spouses = req.spouses ?? new Map<string, readonly string[]>();
  const cap = req.cap ?? BAND_CAP;
  const opened = new Set(req.opened ?? []);
  const level = new Map<string, number>();
  const rank = new Map<string, number>();

  const put = (id: string, lv: number, r: number) => {
    const had = level.get(id);
    if (had === undefined) { level.set(id, lv); rank.set(id, r); return true; }
    if (r < (rank.get(id) ?? R_OTHER)) rank.set(id, r);
    return false;
  };

  for (const c of centres) put(c, 0, R_CENTRE);
  // The lines up and down from every centre.
  for (const c of centres) {
    for (const [id, d] of depthIn(ancestorDepths(g, c), up)) put(id, -d, R_LINE);
    for (const [id, d] of depthIn(descendantDepths(g, c), down)) put(id, d, R_LINE);
  }
  // Siblings, aunts and uncles: the other children of each ancestor we drew.
  const lineal = [...level];
  for (const [id, lv] of lineal) {
    if (lv >= 0) continue;
    for (const kid of childrenOf(g, id)) put(kid, lv + 1, lv === -1 ? R_SIBLING : R_OTHER);
  }
  // The siblings' own children, which is what a reader means by "their family".
  if (down === 'all' || down >= 1) {
    for (const [id, r] of [...rank]) {
      if (r !== R_SIBLING || level.get(id) !== 0) continue;
      for (const kid of childrenOf(g, id)) put(kid, 1, R_OTHER);
    }
  }
  // A spouse stands beside the person they married, in the same band.
  for (const [id, lv] of [...level]) {
    const r = rank.get(id) ?? R_OTHER;
    for (const s of spouses.get(id) ?? []) put(s, lv, r === R_CENTRE ? R_CENTRE_SPOUSE : r === R_LINE ? R_LINE_SPOUSE : R_OTHER);
  }

  // The authored ties: beside the person they are tied to, never a generation of their own.
  for (const [id, lv] of [...level]) {
    for (const k of req.kin?.get(id) ?? []) put(k, lv, R_OTHER);
  }

  // ---- Bands, each collapsed to what can be read, then ordered so children sit under parents.
  const levels = [...new Set(level.values())].sort((a, b) => a - b);
  const bands: TreeBand[] = [];
  const order = new Map<string, number>(); // a person's place in their band, for the band below
  for (const lv of levels) {
    const all = [...level].filter(([, l]) => l === lv).map(([id]) => id);
    let shown = all, hidden: string[] = [];
    if (all.length > cap && !opened.has(lv)) {
      const keep = new Set(
        [...all].sort((a, b) => (rank.get(a) ?? R_OTHER) - (rank.get(b) ?? R_OTHER)).slice(0, cap),
      );
      // Nobody is taken out of a couple: whoever stays keeps the ones they married beside them.
      for (const id of [...keep]) for (const s of spouses.get(id) ?? []) if (level.get(s) === lv) keep.add(s);
      shown = all.filter((id) => keep.has(id));
      hidden = all.filter((id) => !keep.has(id));
    }
    const units = buildUnits(shown, spouses);
    // Children under their parents: a unit sits where its earliest parent stands above.
    const place = (u: TreeUnit) => {
      const ps = u.people.flatMap((p) => (g.parents.get(p) ?? []).map((x) => order.get(x)).filter((n) => n !== undefined));
      return ps.length ? Math.min(...ps as number[]) : Number.POSITIVE_INFINITY;
    };
    const keyed = units.map((u, i) => ({ u, i, k: place(u) }));
    keyed.sort((a, b) => a.k - b.k || a.i - b.i);
    const ordered = keyed.map((x) => x.u);
    ordered.forEach((u, i) => u.people.forEach((p, j) => order.set(p, i + j / 100)));
    bands.push({ level: lv, units: ordered, hidden });
  }
  return { bands, level, rank };
}

/**
 * Group a band's people into units: everyone they married who stands in the same band comes
 * with them, the one with the most marriages in the middle (Míriel, Finwë, Indis). No `=`
 * between them anywhere: the tie is drawn, not written (§3.6).
 */
export function buildUnits(people: readonly string[], spouses: Map<string, readonly string[]>): TreeUnit[] {
  const here = new Set(people);
  const used = new Set<string>();
  const units: TreeUnit[] = [];
  const mates = (id: string) => (spouses.get(id) ?? []).filter((s) => here.has(s));
  for (const id of people) {
    if (used.has(id)) continue;
    // The people this marriage connects, inside the band.
    const group: string[] = [];
    const queue = [id];
    const seen = new Set([id]);
    while (queue.length) {
      const x = queue.shift()!;
      group.push(x);
      for (const s of mates(x)) if (!seen.has(s)) { seen.add(s); queue.push(s); }
    }
    if (group.length === 1) { used.add(id); units.push({ people: [id] }); continue; }
    const pivot = group.reduce((best, x) => (mates(x).length > mates(best).length ? x : best), group[0]);
    const theirs = mates(pivot);
    // One marriage stands beside them; two or more stand either side, in the order married.
    const line = theirs.length > 1
      ? [theirs[0], pivot, ...theirs.slice(1), ...group.filter((x) => x !== pivot && !theirs.includes(x))]
      : [pivot, ...theirs, ...group.filter((x) => x !== pivot && !theirs.includes(x))];
    for (const x of line) used.add(x);
    units.push({ people: line });
  }
  return units;
}

/**
 * How far a single-child line runs from somebody, up or down: the generations where each step
 * has exactly one child, so Durin's line can be offered as one control instead of twenty taps
 * (§3.6). It stops where the line forks, or where more than one parent is named.
 */
export function lineLength(g: KinGraph, id: string, dir: 'up' | 'down'): number {
  let at = id, n = 0;
  const seen = new Set([id]);
  for (;;) {
    // Up, the line is single where each step has one named parent; down, where each has one
    // child. A fork is where it ends, and that is what the control offers to follow.
    const next = dir === 'up' ? (g.parents.get(at) ?? []) : childrenOf(g, at);
    if (next.length !== 1 || seen.has(next[0])) return n;
    at = next[0];
    seen.add(at);
    n++;
  }
}

/**
 * How two people are related, in the warmest true form: a term where one exists
 * (*Galadriel is Fingon's aunt*), otherwise the ancestor they share and how far above each of
 * them it stands. Cousin degrees are never printed (§3.6): beyond first cousins the sentence
 * is both truer and friendlier, so the term gives way to it.
 */
export type Relation =
  | { kind: 'term'; term: DerivedRelation }
  | { kind: 'common'; ancestor: string; upA: number; upB: number };

export function relationTo(g: KinGraph, subject: string, other: string): Relation | undefined {
  if (subject === other) return undefined;
  const term = derivedRelation(g, subject, other);
  const common = nearestCommonAncestor(g, subject, other);
  if (term === 'cousin') {
    // First cousins are cousins; anything further off is said as the ancestor they share.
    if (common && common.upA <= 2 && common.upB <= 2) return { kind: 'term', term };
    return common ? { kind: 'common', ancestor: common.id, upA: common.upA, upB: common.upB } : undefined;
  }
  if (term) return { kind: 'term', term };
  return common && common.upA > 0 && common.upB > 0
    ? { kind: 'common', ancestor: common.id, upA: common.upA, upB: common.upB }
    : undefined;
}
